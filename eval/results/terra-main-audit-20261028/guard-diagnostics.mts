import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {loadRegistry} from '../../../server/src/registry/registry.ts';
import {compile} from '../../../server/src/core/compile.ts';
import {readOnlyIntentError} from '../../../server/src/planner/completion.ts';
const out=fileURLToPath(new URL('./',import.meta.url));
const reg=await loadRegistry();const rows=[];
for(const file of readdirSync(out+'guided-actions').filter(p=>p.endsWith('.json'))){
 const d=JSON.parse(readFileSync(out+'guided-actions/'+file,'utf8'));if(d.pass||d.infra)continue;
 const req=d.events.find((e:any)=>e.event==='planner.request')?.data;
 const reply=d.events.find((e:any)=>e.event==='planner.reply')?.data.json;
 if(!req||!reply)continue;
 const c=compile(reply,reg,new Set(req.actions));if(!c.ok)continue;
 const a=req.actions.map((id:string)=>reg.get(id)!);
 const original=readOnlyIntentError(d.message,c.plan,a,reg);
 if(!original.length)continue;
 rows.push({id:d.id,original,recordNounRemoved:readOnlyIntentError(d.message.replace('record IDs','IDs'),c.plan,a,reg),bareCommandWithoutCheckIn:readOnlyIntentError(d.message.split('. Input arguments:')[0],c.plan,a.filter((x:any)=>x.id!=='M24.A10'),reg),initialOutcome:reply.outcome,initialSteps:reply.steps});
}
writeFileSync(out+'guard-diagnostics.json',JSON.stringify({method:'Offline exact-first-plan component checks; does not rerun model or claim post-fix end-to-end passes',cases:rows},null,2));
console.log(rows.map(r=>({id:r.id,recordNounTrigger:!r.recordNounRemoved.length,checkCollision:r.recordNounRemoved.length>0&&!r.bareCommandWithoutCheckIn.length})));
