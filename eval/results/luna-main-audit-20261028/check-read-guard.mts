import { readFileSync,writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadRegistry } from '../../../server/src/registry/registry.ts';
import { compile } from '../../../server/src/core/compile.ts';
import { readOnlyIntentError } from '../../../server/src/planner/completion.ts';
const out=fileURLToPath(new URL('./',import.meta.url));
const registry=await loadRegistry();
const findings=[];
for(const id of ['M03.A03','M12.A02','M13.A02','M29.A09','M33.A06','M34.A09','M14.A08','M44.A10']){
 const d=JSON.parse(readFileSync(out+'guided-actions/'+id+'.json','utf8'));
 const offered=d.events.find((e:any)=>e.event==='planner.request').data.actions;
 const reply=d.events.find((e:any)=>e.event==='planner.reply').data.json;
 const c=compile(reply,registry,new Set(offered));
 if(!c.ok)throw Error(id+' first plan does not compile: '+c.errors.join(';'));
 const actions=offered.map((a:string)=>registry.get(a)).filter(Boolean);
 findings.push({id,fullMessage:d.message,fullMessageErrors:readOnlyIntentError(d.message,c.plan,actions,registry),recordNounRemovedErrors:readOnlyIntentError(d.message.replace('record IDs','IDs'),c.plan,actions,registry),bareActionInstruction:d.message.split('. Input arguments:')[0],bareActionErrors:readOnlyIntentError(d.message.split('. Input arguments:')[0],c.plan,actions,registry)});
}
writeFileSync(out+'read-guard-isolation.json',JSON.stringify(findings,null,2));
console.log(JSON.stringify(findings,null,2));
