import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { fingerprint, gitState } from "../../eval/history.js";
import { loadScenarios, runScenario } from "../../eval/scenario.js";
import { CodexCliPlanner } from "../../planner/codex-cli.js";
import { SYSTEM, userBlock } from "../../planner/prompt.js";
import { submitPlanSchema } from "../../planner/submit-plan.js";
import type { Planner, PlanRequest } from "../../planner/types.js";
import { loadRegistry } from "../../registry/registry.js";
import { buildCards } from "../../retrieval/cards.js";
import { loadDense } from "../../retrieval/embed.js";
import { Retriever } from "../../retrieval/retrieve.js";
import { frozenClock } from "../../store/clock.js";
import { AppServerPlanner, isolatedHome } from "./app-server.js";
import { relay } from "./relay.js";

const root=fileURLToPath(new URL("../../../../",import.meta.url));
const args=process.argv.slice(2), opt=(k:string)=>{const i=args.indexOf(`--${k}`);return i<0?undefined:args[i+1];};
const mode=opt("mode")??"probe";
const out=resolve(root,opt("out")??`eval/results/codex-framing-${mode}-20261023`);
await mkdir(out,{recursive:true});
const registry=await loadRegistry();
const schema=submitPlanSchema(registry.resolverEntities());
const recorder=await relay(join(out,"captures"));
const isolation=await isolatedHome();
const oldHome=process.env.CODEX_HOME;
process.env.CODEX_HOME=isolation.home;
const quote=(s:string)=>"'"+s.replaceAll("'","'\\''")+"'";
const executable=join(isolation.root,"capture-codex.sh");
const config=[`openai_base_url=${JSON.stringify(recorder.baseURL)}`,"features.enable_request_compression=false"];
await writeFile(executable,`#!/bin/sh\nif [ "$1" = "exec" ]; then\n shift\n exec ${quote(execFileSync("which",["codex"],{encoding:"utf8"}).trim())} exec ${config.flatMap(c=>["-c",quote(c)]).join(" ")} "$@"\nfi\nexec codex "$@"\n`,{mode:0o700});
const arms=["exec","warm-equivalent","warm-minimal"] as const;
type Arm=typeof arms[number];
const chosen=(opt("arms")?.split(",")??arms) as Arm[];
if(chosen.some(a=>!arms.includes(a)))throw Error("unknown arm");
const cwd=join(isolation.root,"work");await mkdir(cwd);
const planners:Record<Arm,Planner>={
 exec:new CodexCliPlanner({fast:"gpt-6-luna",strong:"gpt-6-luna"},{executable,reasoning:{fast:"low",strong:"low"}}),
 "warm-equivalent":new AppServerPlanner({home:isolation.home,cwd,baseURL:recorder.baseURL,minimal:false}),
 "warm-minimal":new AppServerPlanner({home:isolation.home,cwd,baseURL:recorder.baseURL,minimal:true}),
};
let active:Planner|undefined;
for(const [signal,code] of [["SIGINT",130],["SIGTERM",143]] as const)process.once(signal,()=>{void active?.close?.().finally(()=>process.exit(code));});
const report:any={started:new Date().toISOString(),mode,git:gitState(root),cliVersion:execFileSync("codex",["--version"],{encoding:"utf8"}).trim(),model:"gpt-6-luna",reasoning:"low",arms:chosen,
 credentials:"Existing CLI credential file referenced by symlink in temporary CODEX_HOME; never parsed or saved. No API tokens, API-key fallback, shared config edits, or request-body rewrites.",
 method:"Sequential balanced arm order; identical scenario definitions, seed/code, prompts, schema, low reasoning. Separate ephemeral native thread per planner call. Isolated CLI home shared by all arms. Relay forwards unchanged bodies for all arms, with request compression disabled. First call per warm arm is cold; later calls warm. No extra model retries beyond existing app repair/search rounds and native transport behavior.",runs:[],requests:[]};
const save=async()=>{
 report.requests=recorder.captures.map(({body,...meta})=>meta);
 for(const a of chosen)if(planners[a] instanceof AppServerPlanner)report[`${a}Stages`]=(planners[a] as AppServerPlanner).stages;
 await writeFile(join(out,"report.json"),JSON.stringify(report,null,2));
};
const wrap=(arm:Arm,context:object):Planner=>({name:"codex-cli",plan:async req=>{
 recorder.context({arm,...context,request:fingerprint(req.system+"\n"+req.user+"\n"+JSON.stringify(req.schema))});
 const start=recorder.captures.length,began=performance.now(),startedAt=Date.now();
 const expectedFile=`expected-${report.requests.length}-${arm}-${Date.now()}.json`;
 await writeFile(join(out,expectedFile),JSON.stringify({system:req.system,user:req.user,schema:req.schema},null,2));
 let result:any,error:any;
 try {return result=await planners[arm].plan(req);}catch(e){error={message:(e as Error).message,kind:(e as any).kind};throw e;}
 finally {
   const captures=recorder.captures.slice(start).filter(c=>c.generate);
   const checks=captures.map(c=>{
     const b=c.body,contents=(b.input??[]).flatMap((i:any)=>i.content??[]).filter((x:any)=>typeof x.text==="string").map((x:any)=>x.text);
     const additional=(b.input??[]).filter((i:any)=>i.type==="additional_tools").flatMap((i:any)=>i.tools??[]).flatMap((g:any)=>(g.tools??[]).map((t:any)=>`${g.name}.${t.name}`));
     return {capture:c.file,model:b.model,exactSystem:contents.includes(req.system)||b.instructions===req.system,exactUser:contents.includes(req.user),exactSchema:JSON.stringify(b.text?.format?.schema)===JSON.stringify(req.schema),tools:[...(b.tools??[]).map((t:any)=>t.name??t.type),...additional],
       bytes:c.bytes,instructionsChars:b.instructions?.length??0,inputTextChars:contents.reduce((n:number,s:string)=>n+s.length,0),extraText:contents.filter((s:string)=>s!==req.system&&s!==req.user).map((s:string)=>({chars:s.length,sha:fingerprint(s),preview:s.slice(0,150)})),toolChoice:b.tool_choice,reasoning:b.reasoning};
   });
   report.requests=recorder.captures.map(({body,...meta})=>meta);
   (report.calls??=[]).push({arm,...context,expectedFile,startedAt,ms:performance.now()-began,dispatchMs:captures[0]?captures[0].at-startedAt:undefined,result,error,checks});await save();
 }
}});
try {
 if(mode==="probe"){
  const req:PlanRequest={tier:"strong",system:SYSTEM,user:userBlock({clock:frozenClock(),actions:[registry.get("M01.A01")!],resolvable:registry.resolverEntities(),message:"Add Jo Park, jo.park@example.com, to my contacts."}),schema};
  for(const arm of chosen){active=planners[arm];try {const result=await wrap(arm,{case:"identical-fixture",repeat:0}).plan(req);report.runs.push({arm,result});console.log(arm,JSON.stringify({json:result.json,usage:result.usage,ms:result.latencyMs}));}catch(e){console.log(arm,(e as Error).message);report.runs.push({arm,error:(e as Error).message});}await save();}
 }else{
  const scenarios=loadScenarios(join(root,"eval/scenarios"));
  const only=opt("only")?.split(",");
  const selected=scenarios.filter(s=>!only||only.includes(s.id));
  if(!selected.length)throw Error("No matching scenarios");
  const repeat=Number(opt("repeat")??3);
  report.scenarioIds=selected.map(s=>s.id);report.set=fingerprint(JSON.stringify(selected));report.repeat=repeat;
  const cards=buildCards(registry),retriever=new Retriever(cards,{},await loadDense(cards,()=>{}));
  let position=0;
  for(let rep=0;rep<repeat;rep++)for(const s of selected){
   const order=chosen.map((_,i)=>chosen[(i+position)%chosen.length]!);position++;
   for(const arm of order){
    active=planners[arm];
    const r=await runScenario(s,{registry,retriever,planner:wrap(arm,{case:s.id,repeat:rep}),tier:"strong"});
    const providerFaultObserved=r.id!=="failure-email-provider-down"||r.turns.some(t=>t.calls.some(c=>c.action==="M13.A03"&&c.error?.includes("UNAVAILABLE")));
    report.runs.push({arm,repeat:rep,...r,verifiedPass:r.pass&&!r.infra&&providerFaultObserved,providerFaultObserved});await save();
    console.log(`${arm} ${rep+1}/${repeat} ${s.id}: ${r.infra??(r.pass?"PASS":"FAIL")} ${r.metrics.ms}ms ${r.failures.map(f=>f.detail).join("; ").slice(0,160)}`);
    if(r.infra==="rate_limited")throw Error("Quota reached: stop the entire comparison");
   }
  }
 }
}finally{
 for(const p of Object.values(planners))await p.close?.();
 await recorder.close();await isolation.close();
 if(oldHome===undefined)delete process.env.CODEX_HOME;else process.env.CODEX_HOME=oldHome;
 report.finished=new Date().toISOString();await save();
 console.log(`Saved ${out}/report.json`);
}
