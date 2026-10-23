import { readFileSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { createHash } from "node:crypto";

const dir=resolve(process.argv[2]??"../eval/results/codex-framing-cohort-20261023");
const d=JSON.parse(readFileSync(join(dir,"report.json"),"utf8"));
const q=(xs:number[],p:number)=>{const a=[...xs].sort((a,b)=>a-b);return a.length?a[Math.min(a.length-1,Math.floor(p*a.length))]!:null;};
const mean=(xs:number[])=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:null;
const dist=(xs:number[])=>({n:xs.length,mean:mean(xs),p50:q(xs,.5),p95:q(xs,.95)});
const arms=d.arms as string[];
const summary:any={started:d.started,finished:d.finished,git:d.git,model:d.model,reasoning:d.reasoning,set:d.set,scheduled:d.scenarioIds.length*d.repeat*arms.length,completed:d.runs.length,arms:{},paired:{},fidelity:{},inputs:JSON.parse(readFileSync(join(dir,"inputs.json"),"utf8"))};
summary.dirtyStateNote="The recorded dirty flag includes a generated server/eval sidecar that was removed after startup. Tracked source hashes in inputs.json identify the exact frozen implementation; the analysis program was added later without changing the running planner/eval code.";
for(const arm of arms){
 const runs=d.runs.filter((r:any)=>r.arm===arm),clean=runs.filter((r:any)=>!r.infra),calls=d.calls.filter((c:any)=>c.arm===arm),good=calls.filter((c:any)=>c.result);
 const steady=good.filter((c:any)=>arm==="exec"||c!==calls[0]);
 const cases=d.scenarioIds.map((id:string)=>{const rs=runs.filter((r:any)=>r.id===id);return {id,n:rs.length,pass:rs.filter((r:any)=>r.verifiedPass).length,checkerPass:rs.filter((r:any)=>r.pass).length,infra:rs.filter((r:any)=>r.infra).length,failures:rs.filter((r:any)=>!r.verifiedPass).map((r:any)=>({repeat:r.repeat,infra:r.infra,failures:r.failures,providerFaultObserved:r.providerFaultObserved}))};});
 summary.arms[arm]={attempted:runs.length,clean:clean.length,passed:runs.filter((r:any)=>r.verifiedPass).length,checkerPassed:runs.filter((r:any)=>r.pass).length,infra:runs.length-clean.length,allRepeatsPass:cases.filter((r:any)=>r.n===d.repeat&&r.pass===d.repeat).length,
  totalReportedInput:runs.reduce((n:number,r:any)=>n+r.metrics.usage.input,0),totalReportedCachedRead:runs.reduce((n:number,r:any)=>n+r.metrics.usage.cachedRead,0),totalPlannerCalls:calls.length,scenarioMs:dist(clean.map((r:any)=>r.metrics.ms)),firstReplyMs:dist(clean.map((r:any)=>r.metrics.firstReplyMs)),plannerCallMs:dist(good.map((c:any)=>c.ms)),steadyPlannerCallMs:dist(steady.map((c:any)=>c.ms)),steadyDispatchMs:dist(steady.map((c:any)=>c.dispatchMs).filter((x:any)=>typeof x==="number")),steadyAfterDispatchMs:dist(steady.map((c:any)=>c.ms-c.dispatchMs).filter((x:any)=>Number.isFinite(x))),
  uncachedCallMs:dist(steady.filter((c:any)=>c.result.usage.cachedRead===0).map((c:any)=>c.ms)),cachedCallMs:dist(steady.filter((c:any)=>c.result.usage.cachedRead>0).map((c:any)=>c.ms)),coldCall:calls[0]?{ms:calls[0].ms,dispatchMs:calls[0].dispatchMs}:null,input:dist(good.map((c:any)=>c.result.usage.input)),cachedRead:dist(good.map((c:any)=>c.result.usage.cachedRead)),thinking:dist(good.map((c:any)=>c.result.usage.thinking)),costUsd:null,billing:"subscription",cases};
 const checks=calls.flatMap((c:any)=>c.checks);
 const rawChecks=calls.flatMap((call:any)=>call.checks.map((c:any)=>({check:c,expected:JSON.parse(readFileSync(join(dir,call.expectedFile),"utf8")),body:JSON.parse(readFileSync(join(dir,"captures",c.capture),"utf8"))})));
 const initialBodies=rawChecks.filter((x:any)=>!x.body.previous_response_id).map((x:any)=>x.body);
 const initial=rawChecks.filter((x:any)=>!x.body.previous_response_id).map((x:any)=>x.check);
 const toolAttemptCalls=calls.filter((c:any)=>c.checks.some((x:any)=>JSON.parse(readFileSync(join(dir,"captures",x.capture),"utf8")).input?.some((i:any)=>["custom_tool_call_output","function_call_output"].includes(i.type))));
 summary.arms[arm].nativeContinuationCalls=toolAttemptCalls.length;
 summary.arms[arm].toolCleanPassed=runs.filter((r:any)=>r.verifiedPass&&!toolAttemptCalls.some((c:any)=>c.case===r.id&&c.repeat===r.repeat)).length;
 summary.fidelity[arm]={calls:calls.length,uniqueInitialContextKeys:new Set(initialBodies.map((b:any)=>b.prompt_cache_key)).size,initialAssistantHistoryItems:initialBodies.reduce((n:number,b:any)=>n+(b.input??[]).filter((i:any)=>i.role==="assistant"||["custom_tool_call_output","function_call_output"].includes(i.type)).length,0),nestedToolDeclarations:[...new Set(initialBodies.flatMap((b:any)=>(b.input??[]).filter((i:any)=>i.type==="additional_tools").flatMap((i:any)=>i.tools??[]).flatMap((g:any)=>g.tools??[]).flatMap((t:any)=>[...String(t.description??"").matchAll(/declare const tools: \{\s*(\w+)/g)].map(m=>m[1]))))],capturedGeneratingRequests:checks.length,missingCaptures:calls.filter((c:any)=>!c.checks.length).length,initialRequests:initial.length,continuations:rawChecks.length-initial.length,customInstructionRoles:[...new Set(rawChecks.filter((x:any)=>!x.body.previous_response_id).flatMap((x:any)=>(x.body.input??[]).filter((i:any)=>(i.content??[]).some((c:any)=>c.text===x.expected.system)).map((i:any)=>i.role)))],customUserRoles:[...new Set(rawChecks.filter((x:any)=>!x.body.previous_response_id).flatMap((x:any)=>(x.body.input??[]).filter((i:any)=>(i.content??[]).some((c:any)=>c.text===x.expected.user)).map((i:any)=>i.role)))],strictJsonSchema:rawChecks.every((x:any)=>x.body.text?.format?.type==="json_schema"&&x.body.text.format.strict===true),exactSystem:initial.every((c:any)=>c.exactSystem),exactUser:initial.every((c:any)=>c.exactUser),exactSchema:checks.every((c:any)=>c.exactSchema),expectedModel:checks.every((c:any)=>c.model==="gpt-6-luna"),lowReasoning:checks.every((c:any)=>c.reasoning?.effort==="low"),initialToolCounts:[...new Set(initial.map((c:any)=>c.tools.length))],toolCounts:[...new Set(checks.map((c:any)=>c.tools.length))],extraBlocks:[...new Set(checks.flatMap((c:any)=>c.extraText.map((t:any)=>t.preview.split("\n")[0])))],bytes:dist(checks.map((c:any)=>c.bytes))};
}
// Exact two-sided binomial McNemar test on discordant paired observations.
const mcnemar=(b:number,c:number)=>{const n=b+c;if(!n)return 1;let term=2**(-n),sum=term;for(let k=1;k<=Math.min(b,c);k++){term*=((n-k+1)/k);sum+=term;}return Math.min(1,2*sum);};
let rng=196523;
const rand=()=>{rng=(1664525*rng+1013904223)>>>0;return rng/4294967296;};
for(let i=0;i<arms.length;i++)for(let j=i+1;j<arms.length;j++){
 const a=arms[i]!,b=arms[j]!;
 const pairs=d.runs.filter((r:any)=>r.arm===a).map((r:any)=>({a:r,b:d.runs.find((t:any)=>t.arm===b&&t.id===r.id&&t.repeat===r.repeat)})).filter((p:any)=>p.b);
 const aOnly=pairs.filter((p:any)=>p.a.verifiedPass&&!p.b.verifiedPass).length,bOnly=pairs.filter((p:any)=>!p.a.verifiedPass&&p.b.verifiedPass).length;
 const caseDiffs=d.scenarioIds.map((id:string)=>pairs.filter((p:any)=>p.a.id===id)).filter((p:any)=>p.length===d.repeat).map((ps:any)=>ps.reduce((n:number,p:any)=>n+Number(p.b.verifiedPass)-Number(p.a.verifiedPass),0)/ps.length);
 const boots=Array.from({length:10000},()=>caseDiffs.reduce((n:number)=>n+caseDiffs[Math.floor(rand()*caseDiffs.length)]!,0)/caseDiffs.length*100);
 const aCases=summary.arms[a].cases,bCases=summary.arms[b].cases;
 const caseAOnly=aCases.filter((x:any,k:number)=>x.pass===d.repeat&&bCases[k].pass!==d.repeat).length,caseBOnly=aCases.filter((x:any,k:number)=>x.pass!==d.repeat&&bCases[k].pass===d.repeat).length;
 const matchedInputs:any[]=[],matchedLatency:any[]=[];
 for(const id of d.scenarioIds)for(let rep=0;rep<d.repeat;rep++){
  const ca=d.calls.find((c:any)=>c.arm===a&&c.case===id&&c.repeat===rep),cb=d.calls.find((c:any)=>c.arm===b&&c.case===id&&c.repeat===rep);
  if(!ca?.result||!cb?.result)continue;
  const ea=JSON.parse(readFileSync(join(dir,ca.expectedFile),"utf8")),eb=JSON.parse(readFileSync(join(dir,cb.expectedFile),"utf8"));
  if(JSON.stringify(ea)!==JSON.stringify(eb))continue;
  matchedInputs.push({id,repeat:rep,a:ca.result.usage.input,b:cb.result.usage.input,saved:ca.result.usage.input-cb.result.usage.input,singleRequest:ca.checks.length===1&&cb.checks.length===1});
  matchedLatency.push({id,repeat:rep,a:ca.ms,b:cb.ms,saved:ca.ms-cb.ms,dispatchSaved:ca.dispatchMs-cb.dispatchMs,aCache:ca.result.usage.cachedRead,bCache:cb.result.usage.cachedRead});
 }
 summary.paired[`${a} vs ${b}`]={pairs:pairs.length,aOnly,bOnly,bMinusAPercentagePoints:pairs.length?100*(bOnly-aOnly)/pairs.length:null,runLevelMcnemarP:mcnemar(aOnly,bOnly),caseLevelAllPass:{aOnly:caseAOnly,bOnly:caseBOnly,p:mcnemar(caseAOnly,caseBOnly)},clusterBootstrap95PctPoints:[q(boots,.025),q(boots,.975)],matchedFirstInputs:{n:matchedInputs.length,aMean:mean(matchedInputs.map(x=>x.a)),bMean:mean(matchedInputs.map(x=>x.b)),saved:dist(matchedInputs.map(x=>x.saved))},matchedInputs,singleRequestInputs:{n:matchedInputs.filter(x=>x.singleRequest).length,aMean:mean(matchedInputs.filter(x=>x.singleRequest).map(x=>x.a)),bMean:mean(matchedInputs.filter(x=>x.singleRequest).map(x=>x.b)),saved:dist(matchedInputs.filter(x=>x.singleRequest).map(x=>x.saved))},matchedFirstLatency:{n:matchedLatency.length,saved:dist(matchedLatency.map(x=>x.saved)),dispatchSaved:dist(matchedLatency.map(x=>x.dispatchSaved)),bothUncached:dist(matchedLatency.filter(x=>x.aCache===0&&x.bCache===0).map(x=>x.saved))},matchedLatency};
}
summary.analysis="Primary verified pass requires no infra and observed injected email fault. Run-level repeats are dependent; case-level all-pass and case-cluster bootstrap are also reported. Exploratory comparisons, no multiplicity adjustment. Initial-request prompt equality is checked directly; native continuations reference previous_response_id and may contain only tool output. Native continuation counts and post-hoc tool-clean pass counts expose hidden retries. Token totals include those extra rounds; single-request paired inputs are reported separately. Missing evidence is never a success. Request dispatch is client overhead plus connection/prewarm before the first generating request, not pure process startup. Remaining latency is not pure model compute.";
summary.sourceHash=createHash("sha256").update(readFileSync(join(dir,"report.json"))).digest("hex");
writeFileSync(join(dir,"summary.json"),JSON.stringify(summary,null,2)+"\n");
console.log(JSON.stringify({completed:summary.completed,arms:Object.fromEntries(arms.map(a=>[a,{passed:summary.arms[a].passed,attempted:summary.arms[a].attempted,infra:summary.arms[a].infra,allPass:summary.arms[a].allRepeatsPass,dispatch:summary.arms[a].steadyDispatchMs,latency:summary.arms[a].steadyPlannerCallMs}]))},null,2));
