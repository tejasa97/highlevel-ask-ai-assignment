import {readFileSync, writeFileSync, readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {loadRegistry} from '../../../server/src/registry/registry.ts';
import {compile} from '../../../server/src/core/compile.ts';
import {outcomeErrors} from '../../../server/src/planner/contracts.ts';
import {readOnlyIntentError} from '../../../server/src/planner/completion.ts';
import {oneOfSameNamed} from '../../../server/src/planner/turn.ts';
import {assessClarification} from '../../../server/src/planner/clarification.ts';
import {mentions} from '../../../server/src/retrieval/mentions.ts';
import {world} from '../../../server/src/store/world.ts';

// Offline component experiments using the original saved Luna replies. No model,
// prompt, production source, execution, or grading changes.
const dir=fileURLToPath(new URL('./',import.meta.url));
const reg=await loadRegistry();
const read=(p:string)=>JSON.parse(readFileSync(dir+p,'utf8'));
const first=(d:any)=>d.events.find((e:any)=>e.event==='planner.reply').data.json;
const offered=(d:any)=>d.events.find((e:any)=>e.event==='planner.request').data.actions;
const compiled=(d:any,reply=first(d))=>{
 const c=compile(reply,reg,new Set(offered(d)));
 if(!c.ok)throw Error(c.errors.join('\n'));
 return c.plan;
};
const findings:any={sha:'8e4134ba20dfe01b31baf41f151c794723ee1529',method:'Offline component counterfactuals; same recorded plans, fresh seeded stores; no new live-model runs',readGuards:[],delivery:[],uncheckedIntent:[]};
for(const id of ['M03.A03','M12.A02','M13.A02','M29.A09','M33.A06','M34.A09','M14.A08','M44.A10']){
 const d=read('guided-actions/'+id+'.json'),p=compiled(d),a=offered(d).map((id:string)=>reg.get(id)!);
 findings.readGuards.push({id,original:readOnlyIntentError(d.message,p,a,reg),withoutRecordNoun:readOnlyIntentError(d.message.replace('record IDs','IDs'),p,a,reg),bareWithoutCheckInAttendee:readOnlyIntentError(d.message.split('. Input arguments:')[0],p,a.filter((x:any)=>x.id!=='M24.A10'),reg)});
}
for(const id of ['M12.A09','M13.A09']){
 const d=read('reviewed/'+id+'.json'),reply=first(d),p=compiled(d),a=offered(d).map((id:string)=>reg.get(id)!);
 findings.delivery.push({id,originalOutcome:reply.outcome,originalErrors:outcomeErrors(p,reply.outcome,{message:d.message,offered:a}),destinationNullErrors:outcomeErrors(p,{...reply.outcome,destination:null},{message:d.message,offered:a}),requestHasSendWord:/\bsend\b/i.test(d.message)});
}
{
 const d=read('guided-actions/M13.A03.json'),w=world();
 const p=compiled(d),m=mentions(d.message,reg,w.store);
 findings.identity={mentions:m,explicitContactId:d.args.contactId,original:oneOfSameNamed(p,m,reg,w.store,d.message),bodyNameRemoved:oneOfSameNamed(p,mentions(d.message.replace('Sarah','friend'),reg,w.store),reg,w.store,d.message.replace('Sarah','friend'))??null};
 w.store.close();
}
{
 const d=read('guided-actions/M50.A04.json'),w=world(),reply=first(d);
 reg.get('M50.A04')!.example(w.f);
 let restored:string|undefined;
 try{assessClarification({...reply,missing:{...reply.missing,argsJson:JSON.stringify(d.args)}},reg,new Set(offered(d)),d.message,w.store);}catch(e){restored=String(e);}
 findings.clarification={original:assessClarification(reply,reg,new Set(offered(d)),d.message,w.store),knownArgsFromModel:JSON.parse(reply.missing.argsJson),actualSuppliedArgs:d.args,restoringSuppliedArgs:restored};
 w.store.close();
}
for(const id of ['brief-heldout-quiet-leads','param-record-payment','cov-report-top-rep','m47-06']){
 const file=readdirSync(dir+'main-baseline').find(p=>p.endsWith('-'+id+'-0.json'))!,d=read('main-baseline/'+file),t=d.turns[0];
 const e=t.events.filter((e:any)=>e.event==='planner.reply').at(-1).data.json;
 const all=t.events.filter((e:any)=>e.event==='planner.request').at(-1).data.actions;
 const c=compile(e,reg,new Set(all));if(!c.ok)throw Error(id+': '+c.errors.join('\n'));
 findings.uncheckedIntent.push({id,declaredOutcome:e.outcome,contractErrors:outcomeErrors(c.plan,e.outcome,{message:t.user,offered:all.map((id:string)=>reg.get(id)!)}),assertionFailures:d.failures,expectedActions:d.scenario.expect.actions.includes,expectedActionsOffered:d.scenario.expect.actions.includes.map((id:string)=>({id,offered:all.includes(id)}))});
}
{
 const file=readdirSync(dir+'main-baseline').find(p=>p.endsWith('-brief-heldout-then-facebook-0.json'))!,d=read('main-baseline/'+file),t=d.turns[0];
 const p=compiled(t);
 findings.listToScalar={compiledSuccessfully:true,step:p.steps.find((s:any)=>s.id==='s5'),explanation:'Compiler intentionally accepts projected scalar lists for oneOf; runtime asks which when several values exist, despite a plural user request.'};
}
writeFileSync(dir+'deep-diagnostics.json',JSON.stringify(findings,(k,v)=>k==='action'&&v?.id?{id:v.id,name:v.name}:v,2));
console.log(JSON.stringify(findings,(k,v)=>k==='step'?{id:v.id,one:v.call?.one,args:v.call?.args}:v,2));
