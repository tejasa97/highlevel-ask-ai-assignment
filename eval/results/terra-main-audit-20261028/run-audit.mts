import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { selectScenarios } from "../../../server/src/eval/selection.ts";
import { runScenario } from "./scenario-traced.mts";
import { makePlanner } from "../../../server/src/planner/index.ts";
import { loadRegistry } from "../../../server/src/registry/registry.ts";
import { buildCards } from "../../../server/src/retrieval/cards.ts";
import { loadDense } from "../../../server/src/retrieval/embed.ts";
import { world } from "../../../server/src/store/world.ts";
import { Retriever } from "../../../server/src/retrieval/retrieve.ts";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const out = fileURLToPath(new URL("./", import.meta.url));
const args = process.argv.slice(2);
const opt = (key: string, fallback: string) => { const i=args.indexOf("--"+key); return i<0?fallback:args[i+1]!; };
const mode=opt("mode","baseline");
const repeat=Number(opt("repeat","1"));
const concurrency=Number(opt("concurrency","4"));
const dirs=[
 "eval/scenarios", "eval/brief-scenarios", "eval/param-scenarios",
 "eval/module-scenarios/coverage", "eval/module-scenarios/wave1",
 "eval/module-scenarios/m45-m47/development", "eval/module-scenarios/m45-m47/reporting",
 "eval/module-scenarios/m45-m47/trails", "eval/module-scenarios/questions",
 "eval/module-scenarios/role-ids", "eval/policy-scenarios/partial-confirmation",
].join(",");
const selected=selectScenarios(root,dirs);
let scenarios=selected.scenarios;
if(mode==="repeats") {
 const baseline=JSON.parse(readFileSync(out+"main-baseline.json","utf8"));
 const failures=new Set(baseline.runs.filter((r:any)=>!r.pass&&!r.infra).map((r:any)=>r.id));
 scenarios=scenarios.filter(s=>failures.has(s.id));
}
if(!scenarios.length) throw new Error("No audit scenarios selected");
const registry=await loadRegistry();
const probeWorld=world();
const fixtureMissing=selected.scenarios.flatMap(s=>s.setup.flatMap(x=>"fixture" in x && typeof (probeWorld.f as any)[x.fixture]!=="function"?[s.id+": "+x.fixture]:[]));
probeWorld.store.close();
if(fixtureMissing.length)throw new Error("Audit fixture preflight failed: "+fixtureMissing.join(", "));
console.log("Fixture preflight passed for all "+selected.scenarios.length+" scenarios");
const cards=buildCards(registry);
const dense=await loadDense(cards,console.log);
if(!dense) throw new Error("Audit requires hybrid retrieval; refusing a silent BM25 fallback");
const retriever=new Retriever(cards,{},dense);
const planner=makePlanner();
if(planner.name!=="codex-cli"||planner.models?.strong!=="gpt-6.1-terra") throw new Error("Audit must use Codex GPT-6.1 Terra");
const git=(...argv:string[])=>execFileSync("git",["-C",root,...argv],{encoding:"utf8"}).trim();
const hash=(s:string)=>createHash("sha256").update(s).digest("hex");
const started=new Date().toISOString();
const manifest={
 started,mode,sha:git("rev-parse","HEAD"),branch:git("branch","--show-current"),remote:git("remote","get-url","origin"),
 codexVersion:execFileSync(process.env.CODEX_BIN||"codex",["--version"],{encoding:"utf8"}).trim(),
 productionDirty:git("status","--porcelain","--",".",":!eval/results",":!.lavish").length>0,
 fullSuiteFingerprint:hash(JSON.stringify(selected.scenarios)).slice(0,12),fullSuiteCount:selected.scenarios.length,
 selected:scenarios.length,repeat,concurrency,scenarioDir:dirs,
 planner:planner.name,model:planner.models.strong,reasoning:process.env.CODEX_REASONING||"low",
 fastReasoning:process.env.CODEX_FAST_REASONING||process.env.CODEX_REASONING||"low",tier:"strong",
 retrieval:"hybrid",cacheReplay:false,implementedActions:registry.list().length,
 implementedModules:new Set(registry.list().map(a=>a.id.slice(0,3))).size,
 scenarioModules:[...new Set(scenarios.flatMap(s=>s.modules))].sort(),
 inputHashes:Object.fromEntries(["server/src/planner/prompt.ts","server/src/planner/turn.ts","server/src/core/compile.ts","server/src/core/execute.ts","server/src/server/conversation.ts"].map(p=>[p,hash(readFileSync(root+p,"utf8"))])),
};
const lunaManifest=JSON.parse(readFileSync(root+"eval/results/luna-main-audit-20261028/main-baseline-manifest.json","utf8"));
if(manifest.sha!==lunaManifest.sha||manifest.fullSuiteFingerprint!==lunaManifest.fullSuiteFingerprint||JSON.stringify(manifest.inputHashes)!==JSON.stringify(lunaManifest.inputHashes))throw new Error("Uncontrolled comparison: source/scenarios differ from Luna");
if(planner.models.fast!=="gpt-6.1-terra")throw new Error("Fast model must also be Terra");
if(manifest.productionDirty) throw new Error("Production checkout has edits; refusing to label it latest-main baseline");
mkdirSync(out+mode,{recursive:true});
writeFileSync(out+mode+"-manifest.json",JSON.stringify(manifest,null,2));
writeFileSync(out+"scenarios.json",JSON.stringify(selected.scenarios,null,2));
const prior=args.includes("--resume")&&existsSync(out+mode+".json")?JSON.parse(readFileSync(out+mode+".json","utf8")):undefined;
const runs:any[]=prior?prior.runs.filter((r:any)=>!r.infra):[];
const done=new Set(runs.map((r:any)=>r.id+":"+r.iteration));
const jobs=scenarios.flatMap(s=>Array.from({length:repeat},(_,iteration)=>({s,iteration}))).filter(j=>!done.has(j.s.id+":"+j.iteration));
let next=0,quotaHit=false;
const t0=performance.now()-(prior?.summary.wallMs||0);
let consecutiveInfra=0,stopRequested=false;
process.on("SIGTERM",()=>{stopRequested=true;});
process.on("SIGINT",()=>{stopRequested=true;});
function save(final=false) {
 const clean=runs.filter(r=>!r.infra);
 const failed=clean.filter(r=>!r.pass);
 const sum=(key:string)=>clean.reduce((n,r)=>n+(r.metrics?.[key]||0),0);
 const summary={
  ...manifest,finished:final?new Date().toISOString():null,runs:runs.length,
  cleanRuns:clean.length,passed:clean.length-failed.length,failed:failed.length,
  failureRate:clean.length?failed.length/clean.length:null,
  infraRuns:runs.length-clean.length,stopRequested,consecutiveInfra,notRun:scenarios.length*repeat-runs.length,quotaHit,
  failedScenarioIds:[...new Set(failed.map(r=>r.id))].sort(),
  totalPlannerRounds:sum("plannerRounds"),totalModelCalls:sum("modelCalls"),wallMs:Math.round(performance.now()-t0),
 };
 writeFileSync(out+mode+".json",JSON.stringify({summary,runs},null,1));
}
console.log(JSON.stringify({sha:manifest.sha,scenarios:scenarios.length,repeat,concurrency,model:manifest.model,effort:manifest.reasoning,fullSuiteFingerprint:manifest.fullSuiteFingerprint}));
save();
await Promise.all(Array.from({length:Math.min(concurrency,jobs.length)},async()=>{
 while(next<jobs.length&&!quotaHit&&!stopRequested) {
  const index=next++;const {s,iteration}=jobs[index]!;
  let r:any;
  try {r=await runScenario(s,{registry,planner,retriever,tier:"strong",agent:"planner"});}
  catch(e){r={id:s.id,category:s.category,pass:false,infra:"audit-harness",failures:[{kind:"error",detail:String(e)}],turns:[],metrics:{ms:0}};}
  const file=mode+"/"+String(index).padStart(3,"0")+"-"+s.id+"-"+iteration+".json";
  writeFileSync(out+file,JSON.stringify({...r,iteration,modules:s.modules,scenario:s},null,1));
  // Full step events are in the per-run file; aggregate retains the standard runner's trace shape.
  const compact={...r,iteration,modules:s.modules,traceFile:file,turns:r.turns.map((t:any)=>{const {events,...rest}=t;return rest;})};
  runs.push(compact);
  if(r.infra==="rate_limited")quotaHit=true;
  consecutiveInfra=r.infra?consecutiveInfra+1:0;
  if(consecutiveInfra>=3){stopRequested=true;console.log("Infrastructure circuit breaker: three consecutive infra outcomes; stopping new requests");}
  save();
  console.log((r.infra?"INFRA":r.pass?"pass":"FAIL")+" "+runs.length+"/"+jobs.length+" "+s.id+" ["+iteration+"] "+r.metrics.ms+"ms "+(r.pass?"":JSON.stringify(r.failures)));
 }
}));
save(true);
console.log(JSON.stringify(JSON.parse(readFileSync(out+mode+".json","utf8")).summary,null,2));
