import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { PlannerError, type PlanRequest, type Usage } from "./types.js";

// Explicit free chat routes, checked against OpenCode's catalog before inference.
// No credentials, paid models, or fallback.
export const OPENCODE_MODEL = "deepseek-v4.1-flash-free";
export const OPENCODE_FREE_MODELS = [
  "beam-free", "big-pickle", OPENCODE_MODEL, "flint-40b-free", "glm-5.3-flash-free",
  "mimo-v2.6-flash-free", "nemotron-3-ultra-free", "nemotron-3.5-lightning-free", "nemotron-3.5-super-vl-free",
] as const;

export function freeModel(value = OPENCODE_MODEL): string {
  const model = value.replace(/^opencode\//, "");
  if (!(OPENCODE_FREE_MODELS as readonly string[]).includes(model)) {
    throw new Error(`Unsupported free OpenCode model "${value}"; supported: ${OPENCODE_FREE_MODELS.join(", ")}`);
  }
  return model;
}
const MAX_BYTES = 4 * 1024 * 1024;
type Json = Record<string, any>;

export interface NativeOptions {
  executable?: string;
  model?: string;
  /** Loopback provider fixture/recorder for integration tests; never an alternate paid provider. */
  providerBaseURL?: string;
  /** Opt-in stage tracing for local diagnostics; never includes prompt text or credentials. */
  onDiagnostic?: (event: { stage: string; ms: number; [key: string]: unknown }) => void;
}

// Only supported preparation hooks change the prompt; no intercepted provider body is rewritten.
const plugin = `import { readFile } from "node:fs/promises";
export const PlannerIsolation = async () => {
  const load = async id => id ? JSON.parse(await readFile(process.env.ASK_AI_OPENCODE_REQUESTS + "/" + id + ".json", "utf8")) : undefined;
  return {
    "experimental.chat.system.transform": async ({sessionID}, output) => {
      const req = await load(sessionID);
      if (req) output.system.splice(0, output.system.length, req.system);
    },
    "chat.params": async ({sessionID}, output) => {
      if (!await load(sessionID)) return;
      output.temperature = 0;
      output.topP = undefined;
      output.topK = undefined;
      output.options = {};
    },
    "tool.execute.before": async (input) => {
      if (input.tool !== "StructuredOutput") throw new Error("Ask AI planner disallows native tool execution: " + input.tool);
    },
  };
};
`;

function isRateLimit(message: string): boolean {
  return /429|rate.?limit|quota|insufficient.?credit|free.?usage.?(?:limit|exceeded)|too many requests/i.test(message);
}

function failure(message: string, kind: PlannerError["kind"] = "provider") {
  return new PlannerError(`OpenCode: ${message.slice(0, 1000)}`, isRateLimit(message) ? "rate_limited" : kind);
}

async function jsonResponse(response: Response): Promise<any> {
  const reader = response.body?.getReader();
  let text = "", bytes = 0;
  const decoder = new TextDecoder();
  if (reader) {
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > MAX_BYTES) throw failure("native response exceeds 4 MiB");
        text += decoder.decode(value, { stream: true });
      }
      text += decoder.decode();
    } catch (error) { await reader.cancel().catch(() => {}); throw error; }
    finally { reader.releaseLock(); }
  }
  if (!response.ok) {
    const error = failure(`HTTP ${response.status}: ${text.slice(0, 350)}${text.length > 700 ? ` … ${text.slice(-350)}` : text.slice(350)}`);
    throw new PlannerError(error.message, error.kind, text);
  }
  try { return text ? JSON.parse(text) : undefined; }
  catch { throw failure("native server returned invalid JSON"); }
}

/** Owns an isolated OpenCode process and uses only its native HTTP API. */
export async function startNative(options: NativeOptions = {}) {
  const model = freeModel(options.model);
  const began = performance.now();
  const trace = (stage: string, data: Record<string, unknown> = {}) => {
    try { options.onDiagnostic?.({ stage, ms: Math.round(performance.now() - began), ...data }); } catch { /* diagnostics cannot affect requests */ }
  };
  if (options.providerBaseURL && !/^http:\/\/127\.0\.0\.1:\d+\/v1$/.test(options.providerBaseURL)) {
    throw failure("provider test override must be a loopback /v1 endpoint");
  }
  const root = await mkdtemp(join(tmpdir(), "ask-ai-opencode-"));
  const work = join(root, "work"), manifests = join(root, "requests");
  await Promise.all([mkdir(work), mkdir(manifests)]);
  const pluginPath = join(root, "planner.mjs");
  await writeFile(pluginPath, plugin, { mode: 0o600 });
  const password = randomBytes(24).toString("hex");
  const authorization = `Basic ${Buffer.from(`opencode:${password}`).toString("base64")}`;
  const config = {
    enabled_providers: ["opencode"], model: `opencode/${model}`, default_agent: "build",
    ...(options.providerBaseURL ? { provider: { opencode: { options: { baseURL: options.providerBaseURL } } } } : {}),
    plugin: [pathToFileURL(pluginPath).href], compaction: { auto: false, prune: false },
    // Keep the free endpoint's native framing, but never grant ordinary tool permissions.
    permission: { "*": "ask" },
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
    OPENCODE_SERVER_PASSWORD: password, ASK_AI_OPENCODE_REQUESTS: manifests,
  });
  const child = spawn(options.executable ?? "opencode", ["serve", "--hostname", "127.0.0.1", "--port", "0"], {
    cwd: work, env, stdio: ["ignore", "pipe", "pipe"], detached: process.platform !== "win32",
  });
  let logs = "", closed = false, spawnError: Error | undefined, base = "";
  child.on("error", error => { spawnError = error; });
  const exited = new Promise<void>(resolve => child.once("close", () => { closed = true; resolve(); }));
  const kill = (signal: NodeJS.Signals) => {
    try {
      if (process.platform !== "win32" && child.pid) process.kill(-child.pid, signal);
      else child.kill(signal);
    } catch { /* already exited */ }
  };
  const onExit = () => { kill("SIGKILL"); rmSync(root, { recursive: true, force: true }); };
  process.once("exit", onExit);
  child.stdout.on("data", d => { logs = (logs + d).slice(-20000); });
  child.stderr.on("data", d => { logs = (logs + d).slice(-20000); });
  let stopPromise: Promise<void> | undefined;
  const close = () => stopPromise ??= (async () => {
    try {
      if (!closed) {
        kill("SIGTERM");
        const timer = setTimeout(() => kill("SIGKILL"), 500);
        try { await exited; } finally { clearTimeout(timer); }
      }
    } finally { process.removeListener("exit", onExit); await rm(root, { recursive: true, force: true }); }
  })();
  const api = async (path: string, signal: AbortSignal, body?: unknown, method = body === undefined ? "GET" : "POST") => {
    if (closed) throw failure("native server exited; retry to start a new process");
    trace("native.request", { path, method });
    const response = await fetch(base + path, { method, signal, headers: { authorization, "content-type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    trace("native.headers", { path, status: response.status });
    const result = await jsonResponse(response);
    trace("native.body", { path });
    return result;
  };
  try {
    for (let i = 0; i < 300; i++) {
      base = logs.match(/opencode server listening on (http:\/\/127\.0\.0\.1:\d+)/)?.[1] ?? "";
      if (base) break;
      if (closed || spawnError) throw failure(`could not start native server: ${spawnError?.message ?? "process exited"}`);
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    if (!base) throw failure("native server did not start within 30 seconds");
    const health = await api("/global/health", AbortSignal.timeout(5000));
    if (health?.healthy !== true || typeof health.version !== "string") throw failure("invalid native server health response");
    const providers = await api("/provider", AbortSignal.timeout(15000));
    const entry = providers?.all?.find((p: Json) => p.id === "opencode")?.models?.[model];
    if (!entry || entry.status === "deprecated" || entry.capabilities?.toolcall !== true) {
      throw failure(`model ${model} is unavailable or lacks tool calling in this OpenCode catalog`);
    }
    if (entry.cost?.input !== 0 || entry.cost?.output !== 0 || entry.cost?.cache?.read !== 0 || entry.cost?.cache?.write !== 0) {
      throw failure(`model ${model} is not currently zero-priced; inference was not started`);
    }
    trace("native.ready", { version: health.version });
  } catch (error) { await close(); throw error; }

  return {
    close,
    model,
    get closed() { return closed; },
    async plan(req: PlanRequest, signal: AbortSignal) {
      signal.throwIfAborted();
      const session = await api("/session", signal, { title: "Ask AI planner (isolated request)" });
      if (typeof session?.id !== "string" || !/^[\w-]+$/.test(session.id)) throw failure("invalid native session ID");
      const id = session.id as string;
      const manifest = join(manifests, `${id}.json`);
      const events = new AbortController();
      let pump: Promise<void> | undefined, aborting: Promise<unknown> | undefined;
      const abort = () => aborting ??= api(`/session/${id}/abort`, AbortSignal.timeout(5000), {}).catch(() => {});
      const onAbort = () => { void abort(); };
      signal.addEventListener("abort", onAbort, { once: true });
      if (signal.aborted) void abort();
      let rejectEvents: (error: unknown) => void = () => {};
      const eventFailure = new Promise<never>((_, reject) => { rejectEvents = reject; });
      void eventFailure.catch(() => {});
      const completed = new Set<string>();
      const assistantIDs = new Set<string>();
      let completedID: string | undefined;
      let resolveCompleted = () => {};
      const completion = new Promise<void>(resolve => { resolveCompleted = resolve; });
      try {
        await writeFile(manifest, JSON.stringify({ system: req.system }), { mode: 0o600 });
        trace("events.connect", { sessionID: id });
        const response = await fetch(base + "/event", { headers: { authorization }, signal: AbortSignal.any([signal, events.signal]) });
        if (!response.ok || !response.body) throw failure("native event stream unavailable");
        trace("events.connected", { sessionID: id });
        pump = (async () => {
          const decoder = new TextDecoder();
          let pending = "";
          for await (const chunk of response.body!) {
            pending = (pending + decoder.decode(chunk, { stream: true })).replace(/\r\n/g, "\n");
            if (pending.length > MAX_BYTES) throw failure("native event exceeds 4 MiB");
            let boundary: number;
            while ((boundary = pending.indexOf("\n\n")) >= 0) {
              const frame = pending.slice(0, boundary); pending = pending.slice(boundary + 2);
              const data = frame.split("\n").filter(l => l.startsWith("data:")).map(l => l.slice(5).trimStart()).join("\n");
              if (!data) continue;
              const event = JSON.parse(data);
              const properties = event.properties;
              if ((properties?.sessionID ?? properties?.info?.sessionID ?? properties?.part?.sessionID) !== id) continue;
              trace("native.event", { type: event.type, sessionID: id, messageID: properties?.info?.id ?? properties?.part?.messageID,
                role: properties?.info?.role, completed: properties?.info?.time?.completed,
                partType: properties?.part?.type, tool: properties?.part?.tool, state: properties?.part?.state?.status,
                field: properties?.field, deltaChars: properties?.delta?.length,
                error: properties?.error?.name, sessionStatus: properties?.status?.type,
                retryMessage: properties?.status?.type === "retry" ? properties.status.message : undefined });
              // OpenCode retries provider 429s internally. Exhausted free usage must reach the
              // caller now, rather than spending the whole deadline retrying and becoming a timeout.
              if (event.type === "session.status" && properties?.status?.type === "retry"
                && typeof properties.status.message === "string" && isRateLimit(properties.status.message)) {
                throw failure(properties.status.message, "rate_limited");
              }
              if (event.type === "permission.asked") throw failure("native tool permission requested; execution blocked");
              if (event.type === "message.part.updated") checkPart(event.properties.part);
              if (event.type === "session.error") throw nativeError(event.properties.error);
              if (event.type === "message.updated" && event.properties.info?.time?.completed) {
                if (event.properties.info.role === "assistant") assistantIDs.add(event.properties.info.id);
                completed.add(event.properties.info.id);
                if (completedID && completed.has(completedID)) resolveCompleted();
              }
            }
          }
          if (!events.signal.aborted) throw failure("native event stream disconnected during request");
        })().catch(error => { if (!events.signal.aborted) { rejectEvents(error); void abort(); } });
        const result = await Promise.race([api(`/session/${id}/message`, signal, {
          model: { providerID: "opencode", modelID: model }, agent: "build", system: req.system,
          parts: [{ type: "text", text: req.user }], format: { type: "json_schema", schema: req.schema, retryCount: 0 },
        }), eventFailure]);
        signal.throwIfAborted();
        trace("message.returned", { sessionID: id, hasStructured: result?.info?.structured !== undefined });
        if (result?.info?.error) throw nativeError(result.info.error);
        completedID = result?.info?.id;
        if (typeof completedID !== "string") throw failure("native result has no message ID");
        // Flush the independent event stream before accepting the HTTP result: tool/permission
        // events may arrive after its response. Match the final message, not an earlier helper round.
        if (!completed.has(completedID)) {
          const timer = setTimeout(() => rejectEvents(failure("native completion event timed out")), 5000);
          const cancel = () => rejectEvents(signal.reason);
          signal.addEventListener("abort", cancel, { once: true });
          try { signal.throwIfAborted(); await Promise.race([completion, eventFailure]); }
          finally { clearTimeout(timer); signal.removeEventListener("abort", cancel); }
        }
        // Include every assistant message, including structured-output helper rounds.
        assistantIDs.add(completedID);
        // Read assistant messages individually. OpenCode 1.19.3's full-history endpoint can
        // reject the user message's zero-retry output format while encoding its response.
        const messages = await Promise.race([Promise.all([...assistantIDs].map(messageID =>
          api(`/session/${id}/message/${encodeURIComponent(messageID)}`, signal))), eventFailure]);
        for (const message of messages) for (const part of message.parts ?? []) checkPart(part);
        const usage = nativeUsage(messages, model);
        if (result?.info?.structured === undefined) throw failure("no native StructuredOutput result", "bad_json");
        return { json: result.info.structured as unknown, usage };
      } catch (error) { await abort(); throw error; }
      finally {
        signal.removeEventListener("abort", onAbort);
        events.abort();
        await pump;
        await aborting;
        await api(`/session/${id}`, AbortSignal.timeout(5000), undefined, "DELETE").catch(() => {});
        await rm(manifest, { force: true });
      }
    },
  };
}

function checkPart(part: Json | undefined) {
  if (part?.type !== "tool" || part.tool === "StructuredOutput") return;
  if (part.tool === "invalid") throw failure("model emitted invalid structured-output arguments", "bad_json");
  throw failure(`native tool ${part.tool ?? "unknown"} requested; execution blocked`);
}

function nativeError(error: Json): PlannerError {
  return failure(error?.data?.message ?? error?.name ?? "native generation failed",
    /StructuredOutput|JSON|schema/i.test(error?.name ?? "") ? "bad_json" : "provider");
}

function nativeUsage(messages: Json[], model: string): Usage {
  const usage: Usage = { input: 0, cachedRead: 0, cacheWrite: 0, output: 0, thinking: 0, billing: "none", costUsd: 0 };
  const replies = messages.filter(m => m.info?.role === "assistant");
  if (!replies.length) throw failure("native response has no assistant usage");
  const count = (n: unknown): number => {
    if (typeof n !== "number" || !Number.isSafeInteger(n) || n < 0) throw failure("invalid native token usage");
    return n;
  };
  for (const { info } of replies) {
    if (info.modelID !== model || info.providerID !== "opencode") throw failure("unexpected provider/model; no paid fallback is allowed");
    if (info.cost !== 0) throw failure("free model did not report zero cost");
    const t = info.tokens;
    const read = count(t?.cache?.read), write = count(t?.cache?.write);
    usage.input += count(t?.input) + read + write;
    usage.cachedRead += read; usage.cacheWrite += write;
    usage.output += count(t?.output); usage.thinking += count(t?.reasoning);
  }
  return usage;
}
