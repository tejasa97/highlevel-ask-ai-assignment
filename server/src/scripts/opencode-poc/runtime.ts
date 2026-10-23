import { spawn } from "node:child_process";
import { createServer, type Server } from "node:http";
import { once } from "node:events";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const MODEL = "deepseek-v4.1-flash-free";
export const UPSTREAM = "https://opencode.ai/inference/openai/v1";
export type Json = Record<string, any>;
export interface Capture { path: string; headers: Record<string, string>; body: Json; status?: number; response?: string; aborted?: boolean; completed?: boolean }
export interface ApiRequest {
  model: string;
  messages: { role: "system" | "user"; content: string }[];
  temperature?: number;
  top_p?: number;
  max_tokens?: number;
  response_format?: Json;
  stream?: boolean;
  stream_options?: { include_usage?: boolean };
}

export async function listen(server: Server, port = 0): Promise<string> {
  server.listen(port, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No server address");
  return `http://127.0.0.1:${address.port}`;
}

export async function closeServer(server: Server) {
  server.closeAllConnections();
  await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
}

// This hook changes OpenCode's supported request-preparation inputs, not the captured HTTP body.
// The recorder below never rewrites a provider request.
const pluginSource = `import { readFile } from "node:fs/promises";
export const ExactPrompt = async () => {
  const load = async sessionID => sessionID
    ? JSON.parse(await readFile(process.env.ASK_AI_POC_REQUESTS + "/" + sessionID + ".json", "utf8"))
    : undefined;
  return {
    "experimental.chat.system.transform": async ({ sessionID }, output) => {
      const request = await load(sessionID);
      if (request) output.system.splice(0, output.system.length, request.messages[0].content);
    },
    "chat.params": async ({ sessionID }, output) => {
      const request = await load(sessionID);
      if (!request) return;
      output.temperature = request.temperature;
      output.topP = request.top_p;
      output.topK = undefined;
      output.maxOutputTokens = request.max_tokens;
      output.options = request.response_format && process.env.ASK_AI_POC_NATIVE_SCHEMA !== "true"
        ? { response_format: request.response_format } : {};
    },
  };
};
`;

export async function startRuntime(options: { live?: boolean; exact?: boolean; direct?: boolean; stock?: boolean; nativeSchema?: boolean; mockText?: string; mockTool?: string; delayMs?: number } = {}) {
  const root = await mkdtemp(join(tmpdir(), "ask-ai-opencode-poc-"));
  const work = join(root, "work");
  const requests = join(root, "requests");
  await Promise.all([mkdir(work), mkdir(requests)]);
  const captures: Capture[] = [];
  const eventLog: Json[] = [];
  let delayMs = options.delayMs ?? 0;
  let mockStatus = 200;
  const recorder = createServer(async (req, res) => {
    const controller = new AbortController();
    res.on("close", () => { if (!res.writableEnded) controller.abort(); });
    let capture: Capture | undefined;
    try {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      capture = { path: req.url ?? "", headers: {}, body: JSON.parse(Buffer.concat(chunks).toString()) };
      for (const name of ["content-type", "user-agent", "x-opencode-session-id", "x-opencode-client"]) {
        if (typeof req.headers[name] === "string") capture.headers[name] = req.headers[name];
      }
      captures.push(capture);
      if (capture.body.model !== MODEL || capture.path !== "/v1/chat/completions") {
        throw new Error("POC permits only the selected free model and Chat Completions endpoint");
      }
      if (options.live) {
        const headers = new Headers();
        for (const [name, value] of Object.entries(req.headers)) {
          if (["host", "connection", "content-length", "transfer-encoding"].includes(name)) continue;
          if (typeof value === "string") headers.set(name, value);
        }
        const upstream = await fetch(`${UPSTREAM}/chat/completions`, {
          method: "POST", headers, body: Buffer.concat(chunks), signal: controller.signal,
        });
        capture.status = upstream.status;
        res.writeHead(upstream.status, { "content-type": upstream.headers.get("content-type") ?? "application/json" });
        capture.response = "";
        const decoder = new TextDecoder();
        if (upstream.body) for await (const chunk of upstream.body) {
          capture.response += decoder.decode(chunk, { stream: true });
          res.write(chunk);
        }
        capture.response += decoder.decode();
        res.end();
      } else {
        if (mockStatus !== 200) {
          capture.status = mockStatus;
          res.writeHead(mockStatus, { "content-type": "application/json" });
          res.end(JSON.stringify({ error: { message: "POC mock provider rejection" } }));
          return;
        }
        if (delayMs) await new Promise<void>(resolve => {
          const timer = setTimeout(resolve, delayMs);
          controller.signal.addEventListener("abort", () => { clearTimeout(timer); resolve(); }, { once: true });
        });
        if (controller.signal.aborted) { capture.aborted = true; return; }
        res.writeHead(200, { "content-type": "text/event-stream" });
        const base = { id: "chatcmpl-poc-mock", object: "chat.completion.chunk", created: 1, model: MODEL };
        if (options.mockTool) {
          res.end(`data: ${JSON.stringify({ ...base, choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: "call_poc", type: "function", function: { name: options.mockTool, arguments: JSON.stringify({ command: "pwd", description: "POC native-tool guard test" }) } }] }, finish_reason: null }] })}\n\ndata: ${JSON.stringify({ ...base, choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }], usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 } })}\n\ndata: [DONE]\n\n`);
          return;
        }
        const text = options.mockText ?? '{"type":"clarify","steps":null,"question":"What task should I create?","options":null,"reason":null,"alternatives":null,"query":null,"text":null}';
        capture.status = 200;
        for (const [index, part] of [text.slice(0, 20), text.slice(20)].entries()) {
          res.write(`data: ${JSON.stringify({ ...base, choices: [{ index: 0, delta: { content: part }, finish_reason: null }] })}\n\n`);
          if (index === 0) await new Promise(resolve => setTimeout(resolve, 200));
        }
        res.write(`data: ${JSON.stringify({ ...base, choices: [{ index: 0, delta: {}, finish_reason: "stop" }], usage: {
          prompt_tokens: 123, completion_tokens: 45, total_tokens: 168,
          prompt_tokens_details: { cached_tokens: 10 }, completion_tokens_details: { reasoning_tokens: 5 },
        } })}\n\ndata: [DONE]\n\n`);
        capture.completed = true;
        res.end();
      }
    } catch (error) {
      if (capture && controller.signal.aborted) capture.aborted = true;
      if (!res.headersSent) res.writeHead(502, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: { message: String(error) } }));
    }
  });
  const recorderUrl = await listen(recorder);
  const pluginPath = join(root, "exact-prompt.mjs");
  await writeFile(pluginPath, pluginSource);
  const config = {
    enabled_providers: ["opencode"], model: `opencode/${MODEL}`, default_agent: options.stock ? "build" : "api",
    ...(!options.direct ? { provider: { opencode: { options: { baseURL: `${recorderUrl}/v1` } } } } : {}),
    plugin: options.exact ? [pathToFileURL(pluginPath).href] : [],
    compaction: { auto: false, prune: false }, permission: { "*": options.stock ? "ask" : "deny" },
    ...(!options.stock ? { agent: { api: { mode: "primary", prompt: "Use the caller's system instructions.", permission: { "*": "deny" }, temperature: 0 } } } : {}),
  };
  const env = Object.fromEntries(["HOME", "PATH", "USER", "LANG", "TMPDIR"].flatMap(k => process.env[k] ? [[k, process.env[k]]] : []));
  Object.assign(env, {
    XDG_CONFIG_HOME: join(root, "config"), XDG_DATA_HOME: join(root, "data"),
    XDG_STATE_HOME: join(root, "state"), XDG_CACHE_HOME: join(root, "cache"),
    OPENCODE_TEST_HOME: root, OPENCODE_TEST_MANAGED_CONFIG_DIR: join(root, "managed"),
    OPENCODE_DISABLE_AUTOUPDATE: "true", OPENCODE_DISABLE_CLAUDE_CODE: "true",
    OPENCODE_DISABLE_EXTERNAL_SKILLS: "true", OPENCODE_DISABLE_PROJECT_CONFIG: "true",
    OPENCODE_DISABLE_DEFAULT_PLUGINS: "true", OPENCODE_DISABLE_AUTOCOMPACT: "true",
    OPENCODE_DISABLE_LSP_DOWNLOAD: "true", OPENCODE_CONFIG_CONTENT: JSON.stringify(config),
    ASK_AI_POC_REQUESTS: requests,
    ASK_AI_POC_NATIVE_SCHEMA: String(options.nativeSchema ?? false),
  });
  // --pure disables the one explicit local hook too, so use it only for the no-hook baseline.
  const child = spawn("opencode", ["serve", ...(!options.exact ? ["--pure"] : []), "--hostname", "127.0.0.1", "--port", "0"], {
    cwd: work, env, stdio: ["ignore", "pipe", "pipe"],
  });
  let logs = "";
  let closed = false;
  let spawnError: Error | undefined;
  child.on("error", error => { spawnError = error; });
  const closedPromise = new Promise<void>(resolve => child.once("close", () => { closed = true; resolve(); }));
  child.stdout.on("data", d => { logs = (logs + d).slice(-20000); });
  child.stderr.on("data", d => { logs = (logs + d).slice(-20000); });
  const api = async (path: string, body?: unknown, signal?: AbortSignal): Promise<any> => {
    const response = await fetch(base + path, {
      method: body === undefined ? "GET" : "POST",
      headers: { "content-type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: signal ?? AbortSignal.timeout(120_000),
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`OpenCode ${response.status}: ${text.slice(0, 1000)}`);
    return text ? JSON.parse(text) : undefined;
  };
  const stop = async () => {
    if (!closed) {
      child.kill("SIGTERM");
      const timer = setTimeout(() => child.kill("SIGKILL"), 2000);
      await closedPromise;
      clearTimeout(timer);
    }
    await closeServer(recorder);
    await rm(root, { recursive: true, force: true });
  };
  let base = "";
  let version = "";
  try {
    for (let i = 0; i < 300; i++) {
      base = logs.match(/opencode server listening on (http:\/\/127\.0\.0\.1:\d+)/)?.[1] ?? "";
      if (base) break;
      if (closed || spawnError) throw new Error(`OpenCode exited: ${spawnError?.message ?? logs}`);
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    if (!base) throw new Error(`OpenCode did not start: ${logs}`);
    version = (await api("/global/health")).version;
  } catch (error) { await stop(); throw error; }
  return {
    base, root, version, nativeSchema: options.nativeSchema ?? false, captures, eventLog, api, stop, getLogs: () => logs,
    setDelay: (value: number) => { delayMs = value; },
    setMockStatus: (value: number) => { mockStatus = value; },
    async session(request: ApiRequest) {
      const session = await api("/session", { title: "Ask AI API POC (no auto title)", agent: options.stock ? "build" : "api" });
      await writeFile(join(requests, `${session.id}.json`), JSON.stringify(request));
      return session.id as string;
    },
    async prompt(sessionID: string, request: ApiRequest, format?: Json, signal?: AbortSignal) {
      const outputFormat = format ?? (options.nativeSchema && request.response_format
        ? { type: "json_schema", schema: request.response_format.json_schema.schema, retryCount: 0 } : undefined);
      return api(`/session/${sessionID}/message`, {
        model: { providerID: "opencode", modelID: MODEL }, agent: options.stock ? "build" : "api",
        system: request.messages[0]!.content,
        parts: [{ type: "text", text: request.messages[1]!.content }], ...(outputFormat ? { format: outputFormat } : {}),
      }, signal);
    },
  };
}

export type Runtime = Awaited<ReturnType<typeof startRuntime>>;

export async function complete(runtime: Runtime, request: ApiRequest, signal: AbortSignal, onText?: (text: string) => void) {
  signal.throwIfAborted();
  const sessionID = await runtime.session(request);
  const events = new AbortController();
  let abortPromise: Promise<unknown> | undefined;
  const abort = () => {
    abortPromise ??= runtime.api(`/session/${sessionID}/abort`, {}, AbortSignal.timeout(5000)).catch(() => {});
  };
  signal.addEventListener("abort", abort, { once: true });
  if (signal.aborted) abort();
  let pump: Promise<void> | undefined;
  let finishEvents: (() => void) | undefined;
  let failEvents: ((error: unknown) => void) | undefined;
  const finished = new Promise<void>((resolve, reject) => { finishEvents = resolve; failEvents = reject; });
  void finished.catch(() => {});
  let rejectTool: (error: Error) => void = () => {};
  const toolFailure = new Promise<never>((_, reject) => { rejectTool = reject; });
  void toolFailure.catch(() => {});
  try {
    {
      const response = await fetch(`${runtime.base}/event`, { signal: AbortSignal.any([signal, events.signal]) });
      if (!response.ok || !response.body) throw new Error("OpenCode event stream unavailable");
      pump = (async () => {
        const decoder = new TextDecoder();
        let pending = "";
        for await (const chunk of response.body!) {
          pending += decoder.decode(chunk, { stream: true });
          let index;
          while ((index = pending.indexOf("\n\n")) >= 0) {
            const frame = pending.slice(0, index); pending = pending.slice(index + 2);
            const data = frame.split("\n").filter(line => line.startsWith("data:")).map(line => line.slice(5).trimStart()).join("\n");
            if (!data) continue;
            const event = JSON.parse(data);
            runtime.eventLog.push({ type: event.type });
            if (runtime.eventLog.length > 512) runtime.eventLog.shift();
            if (event.type === "message.part.delta" && event.properties?.sessionID === sessionID && event.properties.field === "text") {
              onText?.(event.properties.delta);
            }
            if (event.properties?.sessionID === sessionID && (event.type === "permission.asked"
              || (event.type === "message.part.updated" && event.properties.part?.type === "tool" && event.properties.part.tool !== "StructuredOutput"))) {
              abort();
              rejectTool(Object.assign(new Error("OpenCode requested a native tool; the API POC stopped this turn"), { status: 422 }));
            }
            if (event.properties?.sessionID === sessionID && (event.type === "session.idle"
              || (event.type === "message.updated" && event.properties.info?.role === "assistant" && event.properties.info.time?.completed))) finishEvents?.();
          }
        }
      })().catch(error => {
        failEvents?.(error);
        if (!events.signal.aborted && !signal.aborted) throw error;
      });
      // Attach a handler now; await the original promise below to preserve errors.
      void pump.catch(() => {});
    }
    const result = await Promise.race([runtime.prompt(sessionID, request, undefined, signal), toolFailure]);
    signal.throwIfAborted();
    if (result.info?.error) {
      const error = new Error(result.info.error.data?.message ?? result.info.error.name);
      Object.assign(error, { status: result.info.error.data?.statusCode ?? 502 });
      throw error;
    }
    {
      // The HTTP result can arrive before the independent SSE connection flushes its final deltas.
      const timer = setTimeout(() => failEvents?.(new Error("OpenCode SSE completion event timed out")), 5000);
      try { await finished; } finally { clearTimeout(timer); }
    }
    return result;
  } finally {
    signal.removeEventListener("abort", abort);
    events.abort();
    await pump;
    if (signal.aborted) abort();
    await abortPromise;
    // Every request owns a separate ephemeral session and manifest.
    await fetch(`${runtime.base}/session/${sessionID}`, { method: "DELETE", signal: AbortSignal.timeout(5000) }).catch(() => {});
    await rm(join(runtime.root, "requests", `${sessionID}.json`), { force: true });
  }
}
