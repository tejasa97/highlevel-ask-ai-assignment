import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { makePlanner } from "../../../server/src/planner/index.ts";
import { loadRegistry } from "../../../server/src/registry/registry.ts";
import { invoke } from "../../../server/src/registry/invoke.ts";
import { buildCards } from "../../../server/src/retrieval/cards.ts";
import { loadDense } from "../../../server/src/retrieval/embed.ts";
import { Retriever } from "../../../server/src/retrieval/retrieve.ts";
import { Conversation } from "../../../server/src/server/conversation.ts";
import { world } from "../../../server/src/store/world.ts";
import { Store } from "../../../server/src/store/db.ts";

// Deliberately easier than the natural-language suite: the action name, module and
// valid example inputs are supplied. This tests all 500 action paths without
// claiming to exhaust every action's edge cases or conversational intent.
const root=fileURLToPath(new URL("../../../",import.meta.url));
const out=fileURLToPath(new URL("./",import.meta.url));
const argv=process.argv.slice(2);
const value=(key:string,fallback:string)=>{const i=argv.indexOf("--"+key);return i<0?fallback:argv[i+1]!;};
const concurrency=Number(value("concurrency","4"));
const oracleOnly=argv.includes("--oracle-only");
const mode=oracleOnly?"action-oracle":value("mode","guided-actions");
const registry=await loadRegistry();
const stable=(v:any):string=>JSON.stringify(normal(v));
const normal=(v:any):any=>Array.isArray(v)?v.map(normal):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,normal(v[k])])):v;
const hash=(s:string)=>createHash("sha256").update(s).digest("hex");
const domain=(s:Store)=>Object.fromEntries(s.tables().map(t=>[t,s.all(t).sort((a,b)=>a.id.localeCompare(b.id))]));
const records=(v:any)=>Object.fromEntries(Object.entries(v).map(([t,rows]:any)=>[t,new Map(rows.map((r:any)=>[r.id,r]))]));
function stateDiff(expected:any,actual:any) {
 const e=records(expected),a=records(actual);const differences:any[]=[];
 for(const table of new Set([...Object.keys(e),...Object.keys(a)])){
  const et:any=e[table]||new Map(),at:any=a[table]||new Map();
  for(const id of new Set([...et.keys(),...at.keys()]))if(stable(et.get(id))!==stable(at.get(id)))differences.push({table,id,expected:et.get(id),actual:at.get(id)});
 }
 return differences;
}
const git=(...args:string[])=>execFileSync("git",["-C",root,...args],{encoding:"utf8"}).trim();
const manifest={
 started:new Date().toISOString(),sha:git("rev-parse","HEAD"),mode,concurrency,
 model:oracleOnly?null:"gpt-6.1-terra",reasoning:oracleOnly?null:process.env.CODEX_REASONING||"low",
 retrieval:oracleOnly?null:"hybrid",actions:registry.list().length,
 method:"Action name, module and valid example arguments supplied; compare exact target handler output, full domain state, and write audit count against direct invocation in an identical cloned world.",
 productionDirty:git("status","--porcelain","--",".",":!eval/results",":!.lavish").length>0,
};
const lunaManifest=JSON.parse(readFileSync(root+"eval/results/luna-main-audit-20261028/main-baseline-manifest.json","utf8"));
if(manifest.sha!==lunaManifest.sha)throw new Error("Comparison SHA differs from Luna");
if(manifest.productionDirty)throw new Error("Production sources must be clean");
let planner:any,retriever:any;
if(!oracleOnly){
 const cards=buildCards(registry),dense=await loadDense(cards,console.log);
 if(!dense)throw new Error("Hybrid retrieval required");
 retriever=new Retriever(cards,{},dense);planner=makePlanner();
 if(planner.name!=="codex-cli"||(planner.models.strong!=="gpt-6.1-terra"||planner.models.fast!=="gpt-6.1-terra"))throw new Error("Terra required");
}
mkdirSync(out+mode,{recursive:true});
writeFileSync(out+mode+"-manifest.json",JSON.stringify(manifest,null,2));
const prior=argv.includes("--resume")&&existsSync(out+mode+".json")?JSON.parse(readFileSync(out+mode+".json","utf8")):undefined;
const runs:any[]=prior?prior.runs.filter((r:any)=>!r.infra):[];
const completed=new Set(runs.map((r:any)=>r.id));
const started=performance.now()-(prior?.summary.wallMs||0);let next=0,quotaHit=false,stopRequested=false,consecutiveInfra=0;
process.on("SIGTERM",()=>{stopRequested=true;});process.on("SIGINT",()=>{stopRequested=true;});
function save(final=false){
 const clean=runs.filter(r=>!r.infra),fails=clean.filter(r=>!r.pass);
 const summary={...manifest,finished:final?new Date().toISOString():null,runs:runs.length,cleanRuns:clean.length,passed:clean.length-fails.length,failed:fails.length,infraRuns:runs.length-clean.length,notRun:registry.list().length-runs.length,quotaHit,wallMs:Math.round(performance.now()-started)};
 writeFileSync(out+mode+".json",JSON.stringify({summary,runs},null,1));
}
save();
const actions=registry.list().filter(a=>!completed.has(a.id));
await Promise.all(Array.from({length:Math.min(concurrency,actions.length)},async()=>{
 while(next<actions.length&&!quotaHit&&!stopRequested){
  const action=actions[next++]!,w=world();
  let expectedStore:Store|undefined,result:any;
  const began=performance.now();
  try {
   const args=action.example(w.f) as Record<string,unknown>;
   expectedStore=Store.fromSnapshot(w.store.snapshot());
   const beforeAudit=expectedStore.audit().length;
   const expectedOutput=expectedStore.tx(()=>invoke(action,action.input.parse(args) as Record<string,unknown>,{store:expectedStore!,clock:w.clock,actorId:"us_1"}));
   const expectedState=domain(expectedStore),expectedWrites=expectedStore.audit().length-beforeAudit;
   if(oracleOnly)result={id:action.id,name:action.name,module:action.moduleId,pass:true,expectedWrites,args};
   else {
    const message=action.name+' in '+action.module+'. Input arguments: '+JSON.stringify(args)+'. Use the supplied record IDs directly. Perform this action with these inputs.';
    const events:any[]=[],calls:any[]=[],replies:any[]=[],errors:any[]=[];
    let pending:string|undefined;
    const emit=(event:string,data:any)=>{
     try{events.push({event,data:structuredClone(data)});}catch{events.push({event,data:{captureError:true}});}
     if(event==="call")calls.push(data);
     if(event==="reply")replies.push(data);
     if(event==="confirm")pending=data.turnId;
    };
    const chat=new Conversation({registry,planner,retriever},w);
    try {
     await chat.ask(message,"strong","us_1",emit);
     for(let n=0;pending&&n<8;n++){const id=pending;pending=undefined;await chat.confirm(id,true,"us_1",emit);}
    }catch(e){errors.push(String(e));}
    const target=calls.filter(c=>c.action===action.id&&!c.error);
    const outputMatches=target.some(c=>stable(c.result)===stable(expectedOutput));
    const differences=stateDiff(expectedState,domain(w.store));
    const actualWrites=w.store.audit().length-beforeAudit;
    const finalReply=replies.at(-1);
    const failures:any[]=[];
    if(!target.length)failures.push({kind:"target-action-not-executed",detail:action.id});
    else if(!outputMatches)failures.push({kind:"target-output-different",detail:"No successful target call returned the direct-handler output"});
    if(differences.length)failures.push({kind:"domain-state-different",detail:differences.length+" records differ"});
    if(actualWrites!==expectedWrites)failures.push({kind:"write-count-different",detail:actualWrites+" writes, expected "+expectedWrites});
    if(!finalReply?.text?.trim())failures.push({kind:"empty-final-reply",detail:"No nonempty final reply"});
    if(pending)failures.push({kind:"confirmation-unfinished",detail:pending});
    for(const e of errors)failures.push({kind:"error",detail:e});
    const infra=replies.find(r=>r.infra)?.infra;
    result={id:action.id,name:action.name,module:action.moduleId,pass:!failures.length,...(infra?{infra}:{}),failures,args,message,expectedOutput,expectedWrites,actualWrites,outputMatches,stateDifferences:differences,expectedDomainHash:hash(stable(expectedState)),actualDomainHash:hash(stable(domain(w.store))),finalReply,calls,events};
   }
  }catch(e){result={id:action.id,name:action.name,module:action.moduleId,pass:false,infra:"audit-oracle",failures:[{kind:"error",detail:String(e)}]};}
  finally{expectedStore?.close();w.store.close();}
  result.ms=Math.round(performance.now()-began);
  const file=mode+"/"+action.id+".json";
  writeFileSync(out+file,JSON.stringify(result,null,1));
  const {events,expectedOutput,calls,stateDifferences,...compact}=result;
  runs.push({...compact,traceFile:file,stateDifferenceCount:stateDifferences?.length});
  if(result.infra==="rate_limited")quotaHit=true;
  consecutiveInfra=result.infra?consecutiveInfra+1:0;
  if(consecutiveInfra>=3){stopRequested=true;console.log("Infrastructure circuit breaker: stopping new requests");}
  save();
  console.log((result.infra?"INFRA":result.pass?"pass":"FAIL")+" "+runs.length+"/"+actions.length+" "+action.id+" "+action.name+" "+result.ms+"ms "+(result.pass?"":JSON.stringify(result.failures)));
 }
}));
save(true);
console.log(JSON.stringify(JSON.parse(readFileSync(out+mode+".json","utf8")).summary,null,2));
