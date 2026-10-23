import assert from "node:assert/strict";
import { test } from "node:test";
import { request as httpRequest } from "node:http";
import { closeServer, startRuntime } from "./runtime.js";
import { fixture } from "./fixture.js";
import { startShim } from "./shim.js";

const until = async (predicate: () => boolean) => {
  const deadline = Date.now() + 8000;
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error("Timed out waiting for cancellation/capture");
    await new Promise(resolve => setTimeout(resolve, 20));
  }
};

test("OpenCode API POC: actual wire requests and HTTP behavior", { timeout: 120_000 }, async t => {
  const request = await fixture();
  await t.test("a custom agent alone changes the system prompt and omits API response_format", async () => {
    const runtime = await startRuntime();
    try {
      await runtime.prompt(await runtime.session(request), request);
      assert.equal(runtime.captures.length, 1);
      const body = runtime.captures[0]!.body;
      assert.notEqual(body.messages[0].content, request.messages[0]!.content);
      assert.equal(body.messages[1].content, request.messages[1]!.content);
      assert.equal(body.response_format, undefined);
    } finally { await runtime.stop(); }
  });

  const runtime = await startRuntime({ exact: true });
  const shim = await startShim(runtime);
  const post = (body: unknown, signal?: AbortSignal) => fetch(`${shim.url}/v1/chat/completions`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal,
  });
  try {
    await t.test("exact CRM prompt + schema + generation parameters reach the provider in one call", async () => {
      const response = await post({ ...request, top_p: 0.8, max_tokens: 512 });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("x-ask-ai-billing"), "none");
      const result = await response.json();
      assert.equal(JSON.parse(result.choices[0].message.content).type, "clarify");
      assert.deepEqual(result.usage, { prompt_tokens: 123, completion_tokens: 45, total_tokens: 168,
        prompt_tokens_details: { cached_tokens: 10 }, completion_tokens_details: { reasoning_tokens: 5 } });
      assert.equal(runtime.captures.length, 1);
      const body = runtime.captures[0]!.body;
      assert.deepEqual(body, { ...request, top_p: 0.8, max_tokens: 512, stream: true, stream_options: { include_usage: true } });
      assert.equal("tools" in body, false);
    });
    await t.test("SSE text and usage match the final response; requests use distinct sessions", async () => {
      const response = await post({ ...request, stream: true, stream_options: { include_usage: true } });
      assert.equal(response.status, 200);
      const reader = response.body!.getReader();
      const decoder = new TextDecoder();
      let text = "";
      let earlyDelta = false;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        text += decoder.decode(value, { stream: true });
        if (text.includes('"content":') && runtime.captures[1]?.completed !== true) earlyDelta = true;
      }
      assert.equal(earlyDelta, true, "text must stream before the provider finishes");
      const frames = text.split("\n\n").filter(frame => frame.startsWith("data: ")).map(frame => frame.slice(6));
      assert.equal(frames.at(-1), "[DONE]");
      const events = frames.slice(0, -1).map(frame => JSON.parse(frame));
      assert.ok(events.every(e => !e.error), `${text}\n${JSON.stringify(runtime.eventLog.map(e => ({type:e.type,properties:e.properties}))).slice(-5000)}`);
      const deltas = events.flatMap(e => e.choices).map(c => c.delta.content ?? "").join("");
      assert.equal(JSON.parse(deltas).type, "clarify");
      assert.equal(events.at(-1).usage.total_tokens, 168);
      assert.equal(runtime.captures.length, 2);
      assert.notEqual(runtime.captures[0]!.headers["x-opencode-session-id"], runtime.captures[1]!.headers["x-opencode-session-id"]);
      assert.deepEqual(runtime.captures[1]!.body.messages, request.messages);
    });
    await t.test("unknown controls are rejected, never silently dropped", async () => {
      const before = runtime.captures.length;
      const response = await post({ ...request, tools: [] });
      assert.equal(response.status, 400);
      assert.match((await response.json()).error.message, /tools/);
      assert.equal(runtime.captures.length, before);
    });
    await t.test("Unicode prompt bytes survive a split inside a UTF-8 character", async () => {
      const unicodeRequest = structuredClone(request);
      unicodeRequest.messages[1]!.content = unicodeRequest.messages[1]!.content.replace("create a task", "create a task for ज्योति 👋");
      const raw = Buffer.from(JSON.stringify(unicodeRequest));
      const split = raw.indexOf(Buffer.from("ज्योति")) + 1;
      const status = await new Promise<number | undefined>((resolve, reject) => {
        const req = httpRequest(`${shim.url}/v1/chat/completions`, { method: "POST", headers: { "content-type": "application/json" } }, response => {
          response.resume(); response.on("end", () => resolve(response.statusCode));
        });
        req.on("error", reject);
        req.write(raw.subarray(0, split));
        setTimeout(() => req.end(raw.subarray(split)), 20);
      });
      assert.equal(status, 200);
      assert.deepEqual(runtime.captures.at(-1)!.body.messages, unicodeRequest.messages);
    });
    await t.test("provider HTTP status is preserved instead of returning a successful empty completion", async () => {
      runtime.setMockStatus(403);
      const response = await post(request);
      assert.equal(response.status, 403);
      assert.match((await response.json()).error.message, /POC mock provider rejection/);
      runtime.setMockStatus(200);
    });
    await t.test("client cancellation aborts the OpenCode turn and its upstream request", async () => {
      runtime.setDelay(30_000);
      const before = runtime.captures.length;
      const controller = new AbortController();
      const pending = post(request, controller.signal).then(() => false, () => true);
      await until(() => runtime.captures.length > before);
      controller.abort();
      assert.equal(await pending, true);
      await until(() => runtime.captures[before]!.aborted === true);
      runtime.setDelay(0);
    });
  } finally { await closeServer(shim.server); await runtime.stop(); }

  await t.test("native schema bridge rejects streaming and stops native tool execution", async () => {
    const runtime = await startRuntime({ exact: true, stock: true, nativeSchema: true, mockTool: "bash" });
    const shim = await startShim(runtime);
    const post = (body: unknown) => fetch(`${shim.url}/v1/chat/completions`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    try {
      const streaming = await post({ ...request, stream: true });
      assert.equal(streaming.status, 400);
      assert.equal(runtime.captures.length, 0);
      const toolCall = await post(request);
      assert.equal(toolCall.status, 422);
      assert.match((await toolCall.json()).error.message, /requested a native tool/);
      assert.equal(runtime.captures.length, 1);
    } finally { await closeServer(shim.server); await runtime.stop(); }
  });
});
