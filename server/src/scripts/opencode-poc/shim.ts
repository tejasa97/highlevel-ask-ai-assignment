import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { MODEL, complete, listen, type Runtime, type Json, type ApiRequest } from "./runtime.js";

const requestSchema = z.strictObject({
  model: z.literal(MODEL),
  messages: z.tuple([
    z.strictObject({ role: z.literal("system"), content: z.string().min(1) }),
    z.strictObject({ role: z.literal("user"), content: z.string().min(1) }),
  ]),
  temperature: z.number().min(0).max(2).optional(),
  top_p: z.number().min(0).max(1).optional(),
  max_tokens: z.number().int().positive().max(32000).optional(),
  response_format: z.strictObject({
    type: z.literal("json_schema"),
    json_schema: z.strictObject({ name: z.string(), strict: z.boolean(), schema: z.record(z.string(), z.unknown()) }),
  }).optional(),
  stream: z.boolean().optional(),
  stream_options: z.strictObject({ include_usage: z.boolean().optional() }).optional(),
});

export function usage(result: Json) {
  const u = result.info.tokens;
  // OpenCode separates cached input and reasoning output from its input/output fields.
  const prompt = u.input + u.cache.read + u.cache.write;
  const completion = u.output + u.reasoning;
  return { prompt_tokens: prompt, completion_tokens: completion, total_tokens: prompt + completion,
    prompt_tokens_details: { cached_tokens: u.cache.read }, completion_tokens_details: { reasoning_tokens: u.reasoning } };
}

export async function startShim(runtime: Runtime, port = 0) {
  const server = createServer(async (req, res) => {
    if (req.method === "GET" && req.url === "/health") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ provider: "opencode", model: MODEL, billing: "none", costUsd: 0, schemaMode: runtime.nativeSchema ? "native_tool" : "api" }));
      return;
    }
    if (req.method !== "POST" || req.url !== "/v1/chat/completions") { res.writeHead(404).end(); return; }
    const controller = new AbortController();
    res.on("close", () => { if (!res.writableEnded) controller.abort(); });
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(120_000)]);
    const send = (value: unknown) => res.write(`data: ${JSON.stringify(value)}\n\n`);
    try {
      let body = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        body += chunk.toString();
        if (Buffer.byteLength(body) > 2 * 1024 * 1024) throw Object.assign(new Error("Request exceeds 2 MiB"), { status: 413 });
      }
      let parsed: unknown;
      try { parsed = JSON.parse(body); } catch { throw Object.assign(new Error("Invalid JSON body"), { status: 400 }); }
      const validated = requestSchema.safeParse(parsed);
      if (!validated.success) throw Object.assign(new Error(`Unsupported request: ${z.prettifyError(validated.error)}`), { status: 400 });
      const request: ApiRequest = validated.data;
      if (runtime.nativeSchema && request.stream) throw Object.assign(new Error("Native StructuredOutput bridge supports non-streaming replies only"), { status: 400 });
      const base = { id: `chatcmpl-${randomUUID()}`, created: Math.floor(Date.now() / 1000), model: MODEL };
      let streamed = "";
      if (request.stream) {
        res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", "x-ask-ai-billing": "none" });
        send({ ...base, object: "chat.completion.chunk", choices: [{ index: 0, delta: { role: "assistant" }, finish_reason: null }] });
      }
      const result = await complete(runtime, request, signal, request.stream ? delta => {
        streamed += delta;
        send({ ...base, object: "chat.completion.chunk", choices: [{ index: 0, delta: { content: delta }, finish_reason: null }] });
      } : undefined);
      const text = runtime.nativeSchema && result.info.structured !== undefined
        ? JSON.stringify(result.info.structured)
        : result.parts.filter((p: Json) => p.type === "text").map((p: Json) => p.text).join("");
      const finish = runtime.nativeSchema && result.info.structured !== undefined ? "stop"
        : result.info.finish === "content-filter" ? "content_filter" : result.info.finish ?? "stop";
      if (!["stop", "length", "content_filter"].includes(finish)) throw new Error(`Unsupported OpenCode finish reason: ${finish}`);
      if (request.stream) {
        // Detect a truncated event stream instead of silently appending duplicate text.
        if (streamed !== text) throw new Error("OpenCode event text differs from final text");
        send({ ...base, object: "chat.completion.chunk", choices: [{ index: 0, delta: {}, finish_reason: finish }] });
        if (request.stream_options?.include_usage) send({ ...base, object: "chat.completion.chunk", choices: [], usage: usage(result) });
        res.end("data: [DONE]\n\n");
      } else {
        res.writeHead(200, { "content-type": "application/json", "x-ask-ai-billing": "none", "x-ask-ai-schema-mode": runtime.nativeSchema ? "native_tool" : "api" });
        res.end(JSON.stringify({ ...base, object: "chat.completion", choices: [{ index: 0, message: { role: "assistant", content: text }, finish_reason: finish }], usage: usage(result) }));
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      const e = error as Error & { status?: number };
      const payload = { error: { message: e.message, type: "opencode_poc_error", code: e.status ?? (signal.aborted ? 504 : 502) } };
      if (res.headersSent) { send(payload); res.end("data: [DONE]\n\n"); }
      else { res.writeHead(payload.error.code, { "content-type": "application/json" }); res.end(JSON.stringify(payload)); }
    }
  });
  const url = await listen(server, port);
  return { server, url };
}
