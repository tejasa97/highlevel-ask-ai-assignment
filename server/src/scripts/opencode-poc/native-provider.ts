// Diagnostic provider recorder, downstream of OpenCode. It never changes the request body.
import { createServer } from "node:http";
import { freeModel } from "../../planner/opencode-native.js";
import { closeServer, listen, UPSTREAM, type Capture } from "./runtime.js";

export async function nativeProvider(options: { live?: boolean; output?: object; tool?: string; delayMs?: number;
  model?: string;
  httpStatus?: number;
  onDiagnostic?: (event: Record<string, unknown>) => void } = {}) {
  const captures: Capture[] = [];
  const model = freeModel(options.model);
  const server = createServer(async (req, res) => {
    const controller = new AbortController();
    res.on("close", () => { if (!res.writableEnded) controller.abort(); });
    let capture: Capture | undefined;
    try {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      const raw = Buffer.concat(chunks);
      capture = { path: req.url ?? "", headers: {}, body: JSON.parse(raw.toString()) };
      captures.push(capture);
      options.onDiagnostic?.({ stage: "provider.request", time: Date.now(), model: capture.body.model,
        promptChars: capture.body.messages?.reduce((n: number, m: any) => n + String(m.content).length, 0), toolCount: capture.body.tools?.length });
      if (capture.path !== "/v1/chat/completions" || capture.body.model !== model) throw new Error("Only the selected free model is allowed");
      if (options.live) {
        const headers = new Headers();
        for (const [name, value] of Object.entries(req.headers)) {
          if (!["host", "connection", "content-length", "transfer-encoding"].includes(name) && typeof value === "string") headers.set(name, value);
        }
        const upstream = await fetch(`${UPSTREAM}/chat/completions`, { method: "POST", headers, body: raw, signal: controller.signal });
        capture.status = upstream.status;
        options.onDiagnostic?.({ stage: "provider.headers", time: Date.now(), status: upstream.status });
        capture.response = "";
        const decoder = new TextDecoder();
        res.writeHead(upstream.status, { "content-type": upstream.headers.get("content-type") ?? "application/json" });
        let bytes = 0;
        if (upstream.body) for await (const chunk of upstream.body) {
          if (!bytes) options.onDiagnostic?.({ stage: "provider.first_byte", time: Date.now() });
          bytes += chunk.byteLength;
          capture.response += decoder.decode(chunk, { stream: true }); res.write(chunk);
        }
        capture.response += decoder.decode();
        options.onDiagnostic?.({ stage: "provider.complete", time: Date.now(), bytes });
      } else {
        if (options.httpStatus && options.httpStatus !== 200) {
          capture.status = options.httpStatus;
          res.writeHead(options.httpStatus, { "content-type": "application/json" });
          res.end(JSON.stringify({ type: "error", error: { type: "FreeUsageLimitError", message: "Free usage limit reached" } }));
          return;
        }
        if (options.delayMs) await new Promise<void>(resolve => {
          const timer = setTimeout(resolve, options.delayMs);
          controller.signal.addEventListener("abort", () => { clearTimeout(timer); resolve(); }, { once: true });
        });
        if (controller.signal.aborted) { capture.aborted = true; return; }
        capture.status = 200;
        res.writeHead(200, { "content-type": "text/event-stream" });
        const base = { id: "chatcmpl-native-test", object: "chat.completion.chunk", created: 1, model };
        const tool = options.tool ?? "StructuredOutput";
        const args = JSON.stringify(options.output ?? { answer: "yes" });
        res.write(`data: ${JSON.stringify({ ...base, choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: "call_native_test", type: "function", function: { name: tool, arguments: args } }] }, finish_reason: null }] })}\n\n`);
        res.write(`data: ${JSON.stringify({ ...base, choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }], usage: { prompt_tokens: 123, completion_tokens: 45, total_tokens: 168, prompt_tokens_details: { cached_tokens: 10 }, completion_tokens_details: { reasoning_tokens: 5 } } })}\n\ndata: [DONE]\n\n`);
      }
      capture.completed = true;
      res.end();
    } catch (error) {
      if (capture && controller.signal.aborted) capture.aborted = true;
      if (!res.headersSent) res.writeHead(502, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: { message: String(error) } }));
    }
  });
  const url = await listen(server);
  return { captures, baseURL: `${url}/v1`, close: () => closeServer(server) };
}
