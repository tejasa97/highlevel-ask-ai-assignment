import { readFileSync,writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { loadRegistry } from '../../../server/src/registry/registry.ts';
import { selectScenarios } from '../../../server/src/eval/selection.ts';
import { world } from '../../../server/src/store/world.ts';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../../../',import.meta.url));
const out=fileURLToPath(new URL('./',import.meta.url));
const manifest=JSON.parse(readFileSync(out+'main-baseline-manifest.json','utf8'));
const reg=await loadRegistry();
const scenarios=selectScenarios(root,manifest.scenarioDir).scenarios;
const errors=[];
for(const s of scenarios){const w=world();try{for(const step of s.setup){if('fault' in step)w.f.fault(step.fault,{code:step.code,message:step.message,match:step.match,times:step.times});else (w.f as any)[step.fixture](step.with);}}catch(e){errors.push({id:s.id,error:String(e)});}finally{w.store.close();}}
const validation={sha:manifest.sha,scenarios:scenarios.length,setupPassed:scenarios.length-errors.length,errors,implementedActions:reg.list().length,implementedModules:new Set(reg.list().map(a=>a.moduleId)).size,productionScenarioSha256:createHash('sha256').update(readFileSync(root+'server/src/eval/scenario.ts')).digest('hex'),traceModuleFormat:'ESM .mts'};
writeFileSync(out+'harness-validation.json',JSON.stringify(validation,null,2));
console.log(JSON.stringify(validation,null,2));
if(errors.length)process.exitCode=1;
