// Real OpenCode process + local deterministic provider. No API shim and no inference credits.
import assert from "node:assert/strict";
import { test } from "node:test";
import { OpenCodePlanner } from "../../planner/opencode.js";
import { PlannerError } from "../../planner/types.js";
import { fixture } from "./fixture.js";
import { nativeProvider } from "./native-provider.js";

for (const model of ["deepseek-v4.1-flash-free", "glm-5.3-flash-free"]) test(`native OpenCode ${model} preserves the real prompt/schema and reports helper usage`, async () => {
  const request = await fixture();
  const output = { type: "clarify", steps: null, question: "What should the task be called?", options: null, reason: null, alternatives: null, query: null, text: null };
  const provider = await nativeProvider({ output, model });
  const planner = new OpenCodePlanner({ providerBaseURL: provider.baseURL, executable: process.env.OPENCODE_BIN, model });
  try {
    for (let i = 0; i < 2; i++) {
      const reply = await planner.plan({ tier: "fast", system: request.messages[0]!.content, user: request.messages[1]!.content, schema: request.response_format!.json_schema.schema });
      assert.deepEqual(reply.json, output);
      assert.equal(reply.model, `opencode/${model}`);
      assert.deepEqual(reply.usage, { input: 123, cachedRead: 10, cacheWrite: 0, output: 40, thinking: 5, billing: "none", costUsd: 0 });
      const capture = provider.captures[i]!;
      assert.deepEqual(capture.body.messages, request.messages);
      assert.equal(capture.body.response_format, undefined);
      assert.equal(capture.body.temperature, 0);
      const helper = capture.body.tools.find((t: any) => t.function.name === "StructuredOutput");
      assert.deepEqual(helper.function.parameters, request.response_format!.json_schema.schema);
    }
    assert.equal(provider.captures.length, 2);
  } finally { await planner.close(); await provider.close(); }
});

test("native OpenCode planner stops ordinary tools before accepting a reply", async () => {
  const provider = await nativeProvider({ tool: "bash", output: { command: "pwd", description: "Blocked native-tool test" } });
  const planner = new OpenCodePlanner({ providerBaseURL: provider.baseURL, executable: process.env.OPENCODE_BIN });
  try {
    await assert.rejects(planner.plan({ tier: "fast", system: "Return a JSON answer.", user: "Hello", schema: { type: "object", properties: { answer: { type: "string" } }, required: ["answer"] } }),
      e => e instanceof PlannerError && /native tool|permission|invalid structured/i.test(e.message));
    assert.ok(provider.captures.length > 0);
  } finally { await planner.close(); await provider.close(); }
});

test("native OpenCode planner cancellation reaches the provider request", async () => {
  const provider = await nativeProvider({ delayMs: 30_000 });
  const planner = new OpenCodePlanner({ providerBaseURL: provider.baseURL, executable: process.env.OPENCODE_BIN });
  const controller = new AbortController();
  try {
    const stopped = assert.rejects(planner.plan({ tier: "fast", system: "Return a JSON answer.", user: "Hello", schema: { type: "object" }, signal: controller.signal }),
      e => e instanceof PlannerError && e.kind === "timeout");
    for (let i = 0; i < 300 && !provider.captures.length; i++) await new Promise(r => setTimeout(r, 50));
    assert.equal(provider.captures.length, 1);
    controller.abort();
    await stopped;
    for (let i = 0; i < 100 && !provider.captures[0]!.aborted; i++) await new Promise(r => setTimeout(r, 20));
    assert.equal(provider.captures[0]!.aborted, true);
  } finally { controller.abort(); await planner.close(); await provider.close(); }
});

test("native OpenCode retry status exposes free-usage exhaustion immediately", async () => {
  const provider = await nativeProvider({ httpStatus: 429 });
  const planner = new OpenCodePlanner({ providerBaseURL: provider.baseURL, executable: process.env.OPENCODE_BIN, timeoutMs: 15_000 });
  try {
    await assert.rejects(planner.plan({ tier: "fast", system: "Return a JSON answer.", user: "Hello", schema: { type: "object" } }),
      e => e instanceof PlannerError && e.kind === "rate_limited" && /Free usage (exceeded|limit reached)/i.test(e.message));
    assert.equal(provider.captures.length, 1, "quota retry is aborted before another provider request");
  } finally { await planner.close(); await provider.close(); }
});
