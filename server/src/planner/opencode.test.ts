import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { access, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { pathToFileURL } from "node:url";
import { makePlanner } from "./index.js";
import { OpenCodePlanner } from "./opencode.js";
import { OPENCODE_FREE_MODELS } from "./opencode-native.js";
import { PlannerError, type PlanRequest } from "./types.js";

let dir: string, executable: string;
before(async () => {
  dir = await mkdtemp(join(tmpdir(), "opencode-adapter-test-"));
  executable = join(dir, "fake-opencode.mjs");
  await writeFile(executable, `#!/usr/bin/env node
import {createServer} from 'node:http';
import {writeFileSync,readFileSync} from 'node:fs';
const root=process.env.OPENCODE_TEST_HOME;
const config=JSON.parse(process.env.OPENCODE_CONFIG_CONTENT);
const streams=new Set(),sessions=new Map(); let counter=0;
const marker=new URL('state.json',import.meta.url);
const state={pid:process.pid,root,cwd:process.cwd(),env:Object.keys(process.env),args:process.argv.slice(2),config,requests:[],aborted:[],deleted:[]};
function save(){writeFileSync(marker,JSON.stringify(state));}
function event(value){for(const res of streams)res.write('data: '+JSON.stringify(value)+'\\n\\n');}
const server=createServer(async(req,res)=>{
 if(req.headers.authorization!=='Basic '+Buffer.from('opencode:'+process.env.OPENCODE_SERVER_PASSWORD).toString('base64')){res.writeHead(401).end();return;}
 let body='';for await(const part of req)body+=part;const parsed=body?JSON.parse(body):undefined;
 const json=(value,status=200)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(value));};
 if(req.url==='/global/health')return json({healthy:true,version:'test'});
 if(req.url==='/provider'){
  const model=config.model.split('/')[1];
  const paid=(()=>{try{return readFileSync(new URL('catalog-mode',import.meta.url),'utf8')==='paid';}catch{return false;}})();
  return json({all:[{id:'opencode',models:{[model]:{status:'active',capabilities:{toolcall:true},cost:{input:paid?1:0,output:0,cache:{read:0,write:0}}}}}]});
 }
 if(req.url==='/session'&&req.method==='POST'){const id='ses_'+(++counter);sessions.set(id,{});return json({id});}
 if(req.url==='/event'){res.writeHead(200,{'content-type':'text/event-stream'});res.write(': connected\\n\\n');streams.add(res);res.on('close',()=>streams.delete(res));return;}
 const id=req.url.split('/')[2],s=sessions.get(id);
 if(req.url.endsWith('/abort')){state.aborted.push(id);save();return json(true);}
 if(req.method==='DELETE'){state.deleted.push(id);sessions.delete(id);save();return json(true);}
 if(req.url.includes('/message/')&&req.method==='GET')return json(s?.messages?.find(m=>m.info.id===req.url.split('/')[4]));
 if(req.url.endsWith('/message')&&req.method==='POST'){
  const mode=JSON.parse(parsed.parts[0].text).mode;
  const manifest=JSON.parse(readFileSync(root+'/requests/'+id+'.json','utf8'));
  state.requests.push({id,body:parsed,manifest,plugin:readFileSync(root+'/planner.mjs','utf8')});save();
  if(mode==='hang')return;
  if(mode==='rate')return json({error:{message:'rate limit reached'}},429);
  if(mode==='disconnect'){for(const stream of streams)stream.end();return;}
  const info={role:'assistant',providerID:'opencode',modelID:config.model.split('/')[1],cost:0,tokens:{input:100,output:20,reasoning:5,cache:{read:30,write:4}},structured:{answer:parsed.system},id:'msg_'+id};
  if(mode==='bad_usage')info.tokens.input=-1;
  if(mode==='paid')info.cost=0.1;
  if(mode==='wrong_model')info.modelID='paid-model';
  if(mode==='missing')delete info.structured;
  if(mode==='native_error')info.error={name:'StructuredOutputError',data:{message:'invalid schema output'}};
  const parts=mode==='tool'||mode==='history_tool'?[{type:'tool',tool:'bash'}]:mode==='invalid'?[{type:'tool',tool:'invalid'}]:[{type:'tool',tool:'StructuredOutput'}];
  s.messages=[{info,parts}];
  if(mode==='helper_rounds'){
    s.messages.push({info:{...info,id:'other',tokens:{input:50,output:3,reasoning:2,cache:{read:10,write:0}}},parts:[]});
    event({type:'message.updated',properties:{info:{id:'other',role:'assistant',sessionID:id,time:{completed:Date.now()}}}});
  }
  if(mode==='permission')event({type:'permission.asked',properties:{sessionID:id}});
  if(mode==='tool'||mode==='invalid')event({type:'message.part.updated',properties:{part:{...parts[0],sessionID:id}}});
  if(mode==='event_error'){event({type:'session.error',properties:{sessionID:id,error:{name:'APIError',data:{message:'quota exhausted'}}}});return;}
  if(mode.startsWith('quota_retry')){event({type:'session.status',properties:{sessionID:id,status:{type:'retry',attempt:1,message:mode==='quota_retry_rewritten'?'Free usage exceeded, subscribe to Go':'Free usage limit reached',next:Date.now()+2000}}});return;}
  if(mode==='transient_retry')event({type:'session.status',properties:{sessionID:id,status:{type:'retry',attempt:1,message:'Service unavailable',next:Date.now()+2000}}});
  if(mode==='unrelated')event({type:'permission.asked',properties:{sessionID:'another_session'}});
  event({type:'message.updated',properties:{info:{id:info.id,role:'assistant',sessionID:id,time:{completed:Date.now()}}}});
  return json({info,parts});
 }
 json({error:'unknown native route'},404);
});
server.listen(0,'127.0.0.1',()=>{save();console.log('opencode server listening on http://127.0.0.1:'+server.address().port);});
`, { mode: 0o700 });
});
after(async () => { await rm(dir, { recursive: true, force: true }); });

const req = (mode = "ok", extra: Partial<PlanRequest> = {}): PlanRequest => ({
  tier: "fast", system: "Exact custom system\n<policy>ज्योति 👋</policy>", user: JSON.stringify({ mode }),
  schema: { type: "object", properties: { answer: { type: "string" } }, required: ["answer"], additionalProperties: false }, ...extra,
});
const state = async () => JSON.parse(await readFile(join(dir, "state.json"), "utf8"));
const kind = (name: PlannerError["kind"]) => (e: unknown) => e instanceof PlannerError && e.kind === name;
async function until(predicate: () => Promise<boolean>) {
  for (let i = 0; i < 300; i++) { if (await predicate()) return; await new Promise(r => setTimeout(r, 10)); }
  throw new Error("Timed out waiting for fake native server");
}

describe("OpenCodePlanner native adapter", () => {
  it("registers an opt-in planner without starting a process", async () => {
    const p = makePlanner("opencode");
    assert.equal(p.name, "opencode");
    await p.close?.();
  });

  it("selects each allowlisted free model without a paid fallback", async () => {
    for (const model of OPENCODE_FREE_MODELS) {
      const p = new OpenCodePlanner({ executable, model: `opencode/${model}` });
      try {
        const reply = await p.plan(req());
        assert.equal(reply.model, `opencode/${model}`);
        assert.equal(reply.usage.costUsd, 0);
        const s = await state();
        assert.equal(s.requests[0].body.model.modelID, model);
      } finally { await p.close(); }
    }
    assert.throws(() => new OpenCodePlanner({ model: "gpt-6-astra" }), /Unsupported free/);
  });

  it("refuses inference if the catalog no longer prices the model at zero", async () => {
    const mode = join(dir, "catalog-mode");
    await writeFile(mode, "paid");
    const p = new OpenCodePlanner({ executable, model: "glm-5.3-flash-free" });
    try {
      await assert.rejects(p.plan(req()), /not currently zero-priced/);
      assert.equal((await state()).requests.length, 0);
    } finally { await p.close(); await rm(mode, { force: true }); }
  });

  it("preserves prompt/schema, isolates credentials, reuses a server and cleans separate sessions", async () => {
    const prior = process.env.OPENCODE_API_KEY;
    process.env.OPENCODE_API_KEY = "should-not-be-inherited";
    const p = new OpenCodePlanner({ executable });
    try {
      const first = await p.plan(req());
      const a = await state();
      const second = await p.plan(req("ok", { tier: "strong", system: "Second system" }));
      const b = await state();
      assert.equal(a.pid, b.pid);
      assert.notEqual(b.requests[0].id, b.requests[1].id);
      assert.equal(first.model, "opencode/deepseek-v4.1-flash-free");
      assert.equal((first.json as any).answer, req().system);
      assert.equal((second.json as any).answer, "Second system");
      assert.deepEqual(first.usage, { input: 134, cachedRead: 30, cacheWrite: 4, output: 20, thinking: 5, billing: "none", costUsd: 0 });
      assert.equal(b.requests[0].body.system, req().system);
      assert.equal(b.requests[0].body.parts[0].text, req().user);
      assert.equal(b.requests[0].manifest.system, req().system);
      assert.deepEqual(b.requests[0].body.format, { type: "json_schema", schema: req().schema, retryCount: 0 });
      assert.ok(b.requests[0].plugin.includes('input.tool !== "StructuredOutput"'));
      assert.ok(!b.env.includes("OPENCODE_API_KEY"));
      assert.ok(!b.env.includes("OPENAI_API_KEY"));
      assert.ok(!b.env.includes("NODE_OPTIONS"));
      assert.equal(b.config.permission["*"], "ask");
      assert.equal(await realpath(b.cwd), await realpath(join(b.root, "work")));
      assert.deepEqual(b.deleted, b.requests.map((r: any) => r.id));
      for (const request of b.requests) await assert.rejects(access(join(b.root, "requests", `${request.id}.json`)));
      await p.close();
      await assert.rejects(access(b.root));
      assert.throws(() => process.kill(b.pid, 0), /ESRCH/);
    } finally {
      await p.close();
      if (prior === undefined) delete process.env.OPENCODE_API_KEY; else process.env.OPENCODE_API_KEY = prior;
    }
  });

  it("counts all native assistant/helper messages without double-counting reasoning", async () => {
    const p = new OpenCodePlanner({ executable });
    try {
      const result = await p.plan(req("helper_rounds"));
      assert.deepEqual(result.usage, { input: 194, cachedRead: 40, cacheWrite: 4, output: 23, thinking: 7, billing: "none", costUsd: 0 });
      await p.plan(req("unrelated"));
    } finally { await p.close(); }
  });

  it("surfaces exhausted free usage from native retry events before the deadline", async () => {
    const p = new OpenCodePlanner({ executable, timeoutMs: 1000 });
    try {
      for (const mode of ["quota_retry", "quota_retry_rewritten"]) {
        await assert.rejects(p.plan(req(mode)), e => kind("rate_limited")(e) && /Free usage/.test((e as Error).message));
      }
    }
    finally { await p.close(); }
  });

  it("leaves transient non-quota retries to OpenCode", async () => {
    const p = new OpenCodePlanner({ executable });
    try { assert.equal((await p.plan(req("transient_retry"))).usage.billing, "none"); }
    finally { await p.close(); }
  });

  for (const [mode, expected] of [
    ["rate", "rate_limited"], ["missing", "bad_json"], ["native_error", "bad_json"], ["invalid", "bad_json"],
    ["permission", "provider"], ["tool", "provider"], ["history_tool", "provider"], ["disconnect", "provider"],
    ["bad_usage", "provider"], ["paid", "provider"], ["wrong_model", "provider"], ["event_error", "rate_limited"],
  ] as const) {
    it(`rejects ${mode}, aborts the native turn and deletes its manifest/session`, async () => {
      const p = new OpenCodePlanner({ executable });
      try {
        await assert.rejects(p.plan(req(mode)), kind(expected));
        const s = await state();
        const id = s.requests[0].id;
        assert.ok(s.aborted.includes(id));
        assert.ok(s.deleted.includes(id));
        await assert.rejects(access(join(s.root, "requests", `${id}.json`)));
      } finally { await p.close(); }
    });
  }

  it("cancels one request without disrupting a concurrent session", async () => {
    await rm(join(dir, "state.json"), { force: true });
    const p = new OpenCodePlanner({ executable });
    const controller = new AbortController();
    try {
      const stopped = assert.rejects(p.plan(req("hang", { signal: controller.signal })), kind("timeout"));
      await until(async () => { try { return (await state()).requests.length > 0; } catch { return false; } });
      const success = p.plan(req("ok"));
      controller.abort();
      await stopped;
      assert.equal((await success).usage.billing, "none");
      assert.equal((await state()).deleted.length, 2);
    } finally { await p.close(); }
  });

  it("times out, supports idempotent shutdown, and refuses calls after closing", async () => {
    const p = new OpenCodePlanner({ executable, timeoutMs: 600 });
    try { await assert.rejects(p.plan(req("hang")), kind("timeout")); }
    finally { await p.close(); await p.close(); }
    await assert.rejects(p.plan(req()), kind("timeout"));
  });

  it("shutdown cancels an active request and removes its server process", async () => {
    await rm(join(dir, "state.json"), { force: true });
    const p = new OpenCodePlanner({ executable });
    const stopped = assert.rejects(p.plan(req("hang")), kind("timeout"));
    await until(async () => { try { return (await state()).requests.length > 0; } catch { return false; } });
    const s = await state();
    await p.close();
    await stopped;
    await assert.rejects(access(s.root));
    assert.throws(() => process.kill(s.pid, 0), /ESRCH/);
  });

  it("CLI signal handling stops the warm process before the parent exits", async () => {
    const runner = join(dir, "signal-runner.mjs");
    const plannerModule = new URL("./opencode.ts", import.meta.url).href;
    const lifecycleModule = new URL("./lifecycle.ts", import.meta.url).href;
    await writeFile(runner, `import {OpenCodePlanner} from ${JSON.stringify(plannerModule)};
import {closePlannerOnSignals} from ${JSON.stringify(lifecycleModule)};
const p=new OpenCodePlanner({executable:${JSON.stringify(executable)}});
closePlannerOnSignals(p);
await p.plan(${JSON.stringify(req())});
console.log('ready');
`);
    const child = spawn(process.execPath, [...process.execArgv, pathToFileURL(runner).pathname], { stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    child.stdout.on("data", d => { output += d; });
    child.stderr.on("data", d => { output += d; });
    const exited = new Promise<number | null>(resolve => child.once("exit", resolve));
    try {
      await until(async () => output.includes("ready"));
      const s = await state();
      child.kill("SIGTERM");
      assert.equal(await exited, 143);
      await assert.rejects(access(s.root));
      assert.throws(() => process.kill(s.pid, 0), /ESRCH/);
    } finally { child.kill("SIGKILL"); await exited; }
  });

  it("handles failed startup, invalid provider overrides, and pre-aborted requests", async () => {
    const p = new OpenCodePlanner({ executable: join(dir, "absent") });
    await assert.rejects(p.plan(req()), kind("provider"));
    await p.close();
    const invalid = new OpenCodePlanner({ providerBaseURL: "https://paid.example/v1" });
    await assert.rejects(invalid.plan(req()), kind("provider"));
    await invalid.close();
    const aborted = new OpenCodePlanner({ executable });
    await assert.rejects(aborted.plan(req("ok", { signal: AbortSignal.abort() })), kind("timeout"));
    await aborted.close();
  });
});
