// Experimental measurement adapter, intentionally separate from production selection.
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";
import { PlannerError, type Planner, type PlanRequest, type PlanResult } from "../../planner/types.js";

export const DISABLED = ["shell_tool", "unified_exec", "apps", "plugins", "remote_plugin", "hooks", "memories",
  "multi_agent", "multi_agent_v2", "view_image", "image_generation", "browser_use", "browser_use_external",
  "computer_use", "workspace_dependencies", "skill_search", "skill_mcp_dependency_install", "tool_suggest", "sleep_tool", "goals"];

export async function isolatedHome() {
  const root = await mkdtemp(join(tmpdir(), "ask-ai-luna-framing-"));
  const home = join(root, "codex"); await mkdir(home);
  // Reuse the CLI's own login through its normal credential file, never parse it.
  await symlink(join(process.env.CODEX_HOME ?? join(homedir(), ".codex"), "auth.json"), join(home, "auth.json"));
  return { root, home, close: () => rm(root, { recursive: true, force: true }) };
}

export class AppServerPlanner implements Planner {
  readonly name = "codex-app-server-experiment";
  private child?: ChildProcessWithoutNullStreams;
  private next = 0;
  private pending = new Map<number, { resolve: (x:any)=>void; reject:(e:any)=>void }>();
  private listeners = new Set<(x:any)=>void>();
  private ready?: Promise<void>;
  private stderr = "";
  readonly stages: object[] = [];
  constructor(private options: { home: string; cwd: string; baseURL: string; minimal: boolean }) {}
  private rpc(method: string, params: any): Promise<any> {
    const id = ++this.next;
    return new Promise((resolve,reject) => { this.pending.set(id,{resolve,reject}); this.child!.stdin.write(JSON.stringify({id,method,params})+"\n"); });
  }
  private start() { return this.ready ??= (async () => {
    const began = performance.now();
    const config = [
      'forced_login_method="chatgpt"', 'cli_auth_credentials_store="auto"', 'web_search="disabled"',
      'model_reasoning_effort="low"', "project_doc_max_bytes=0", "suppress_unstable_features_warning=true",
      "features.skip_host_skill_discovery=true", "features.enable_request_compression=false",
      `openai_base_url=${JSON.stringify(this.options.baseURL)}`,
      ...DISABLED.map(f=>`features.${f}=false`),
      ...(this.options.minimal ? ["features.code_mode_host=false", "features.in_app_browser=false", "features.recommended_plugins=false"] : []),
    ];
    const env = Object.fromEntries(["HOME","PATH","USER","LANG","TMPDIR"].flatMap(k=>process.env[k]?[[k,process.env[k]!]]:[]));
    env.CODEX_HOME=this.options.home;
    this.child=spawn("codex",["app-server","--listen","stdio://",...config.flatMap(c=>["-c",c])],{cwd:this.options.cwd,env,stdio:"pipe"});
    const lines=createInterface({input:this.child.stdout});
    this.child.stderr.on("data",d=>{this.stderr=(this.stderr+d).slice(-4000);});
    const failed=(error: Error)=>{for(const p of this.pending.values())p.reject(error); this.pending.clear(); for(const f of this.listeners)f({method:"process/error",params:{message:error.message}});};
    this.child.on("error",failed);
    this.child.on("exit",code=>failed(new Error(`app-server exited ${code}: ${this.stderr.slice(-1000)}`)));
    lines.on("line",s=>{try {
      const e=JSON.parse(s);
      if(e.id!==undefined && !e.method){const p=this.pending.get(e.id);this.pending.delete(e.id); e.error?p?.reject(new Error(JSON.stringify(e.error))):p?.resolve(e.result);}
      else if(e.id!==undefined && e.method){
        // No dynamic tools, approvals, user input, or auth changes in a planner request.
        this.child!.stdin.write(JSON.stringify({id:e.id,error:{code:-32601,message:"Planner does not permit native tools or approvals"}})+"\n");
        for(const f of this.listeners)f({method:"guard/blocked",params:{method:e.method}});
      } else for(const f of this.listeners)f(e);
    }catch{failed(new Error("Malformed app-server JSON"));}});
    await Promise.race([this.rpc("initialize",{clientInfo:{name:"ask_ai_framing_eval",title:"Ask AI framing evaluation",version:"1"},capabilities:{experimentalApi:true}}),new Promise((_,reject)=>setTimeout(()=>reject(Error("app-server initialization timed out")),15000).unref())]);
    this.child.stdin.write(JSON.stringify({method:"initialized"})+"\n");
    this.stages.push({stage:"initialize",ms:performance.now()-began});
  })(); }
  async plan(req:PlanRequest):Promise<PlanResult> {
    const began=performance.now();
    const signal=AbortSignal.any([AbortSignal.timeout(120000),...(req.signal?[req.signal]:[])]);
    let threadId:string|undefined,turnId:string|undefined;
    const instructionFile=join(this.options.cwd,"instructions.txt");
    let usage:any, final="", firstDeltaMs:number|undefined;
    let done!:(e:any)=>void, fail!:(e:any)=>void;
    const completion=new Promise<any>((resolve,reject)=>{done=resolve;fail=reject;});
    void completion.catch(()=>{});
    const listener=(e:any)=>{
      if(e.method==="process/error")return fail(Error(e.params.message));
      if(e.params?.threadId!==threadId && e.method!=="guard/blocked")return;
      if(e.method==="thread/tokenUsage/updated") usage=e.params.tokenUsage.total;
      if(e.method==="item/agentMessage/delta" && firstDeltaMs===undefined)firstDeltaMs=performance.now()-began;
      if(e.method==="item/completed"){
        const item=e.params.item;
        if(item.type==="agentMessage") final=item.text;
        else if(!["reasoning","userMessage"].includes(item.type))fail(new PlannerError(`Unexpected native item ${item.type}`,"provider"));
      }
      if(e.method==="guard/blocked")fail(new PlannerError(`Native request blocked: ${e.params.method}`,"provider"));
      if(e.method==="turn/completed")done(e.params.turn);
      if(e.method==="error" && !e.params.willRetry)fail(new PlannerError(e.params.error?.message??"app-server error", /quota|limit|429/i.test(e.params.error?.message??"")?"rate_limited":"provider"));
    };
    const abort=()=>{fail(new PlannerError("app-server cancelled or timed out","timeout"));if(threadId && turnId)void this.rpc("turn/interrupt",{threadId,turnId}).catch(()=>{});};
    this.listeners.add(listener);signal.addEventListener("abort",abort,{once:true});
    try {
      signal.throwIfAborted(); await Promise.race([this.start(),completion]);
      await writeFile(instructionFile,req.system);
      const params:any={model:"gpt-6-luna",cwd:this.options.cwd,ephemeral:true,sandbox:"read-only",approvalPolicy:"never",
        config:this.options.minimal?{}:{model_instructions_file:instructionFile}};
      if(this.options.minimal){
        params.baseInstructions=req.system;params.developerInstructions="";params.dynamicTools=[];params.environments=[];params.selectedCapabilityRoots=[];
        const listed=await this.rpc("skills/list",{cwds:[this.options.cwd],forceReload:true});
        const skills=(listed.data??[]).flatMap((entry:any)=>entry.skills??[]);
        params.config["skills.config"]=skills.map((skill:any)=>({path:skill.path,enabled:false}));
        this.stages.push({stage:"disabled-skills",names:skills.map((s:any)=>s.name)});
      }
      const thread=await Promise.race([this.rpc("thread/start",params),completion]);
      threadId=thread.thread.id;
      const started=await Promise.race([this.rpc("turn/start",{threadId,model:"gpt-6-luna",effort:"low",...(this.options.minimal?{collaborationMode:{mode:"default",settings:{model:"gpt-6-luna",reasoning_effort:"low",developer_instructions:""}}}:{}),input:[{type:"text",text:req.user}],outputSchema:req.schema}),completion]);
      turnId=started.turn.id;
      const turn=await completion;
      if(turn.status!=="completed")throw new PlannerError(turn.error?.message??`Turn ${turn.status}`,/quota|limit|429/i.test(turn.error?.message??"")?"rate_limited":"provider");
      if(!usage)throw Error("No token usage received");
      for(const k of ["inputTokens","cachedInputTokens","outputTokens","reasoningOutputTokens"])if(!Number.isSafeInteger(usage[k])||usage[k]<0)throw Error(`Invalid usage ${k}`);
      const json=JSON.parse(final);
      this.stages.push({stage:"plan",ms:performance.now()-began,firstDeltaMs});
      return {model:"gpt-6-luna",json,text:final,latencyMs:performance.now()-began,
        usage:{input:usage.inputTokens,cachedRead:usage.cachedInputTokens,cacheWrite:usage.cacheWriteInputTokens??0,output:usage.outputTokens-usage.reasoningOutputTokens,thinking:usage.reasoningOutputTokens,billing:"subscription",costUsd:null}};
    }catch(e){if(threadId&&turnId)await this.rpc("turn/interrupt",{threadId,turnId}).catch(()=>{});if(e instanceof PlannerError)throw e;throw new PlannerError((e as Error).message,"provider");}
    finally {signal.removeEventListener("abort",abort);this.listeners.delete(listener);if(threadId)await this.rpc("thread/unsubscribe",{threadId}).catch(()=>{});}
  }
  async close(){if(!this.child)return;const child=this.child;const exited=once(child,"exit");child.kill("SIGTERM");const timer=setTimeout(()=>child.kill("SIGKILL"),1000);try{await exited;}finally{clearTimeout(timer);this.child=undefined;}}
}
