import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { SubmitPlan, badArgs } from "../../planner/submit-plan.js";
import { fixture } from "./fixture.js";
import { closeServer, startRuntime } from "./runtime.js";
import { startShim } from "./shim.js";

const request = await fixture();
const runtime = await startRuntime({ exact: true, live: true, stock: true, nativeSchema: true });
const out = resolve("../eval/results/opencode-poc/live-http-native-schema");
await mkdir(out, { recursive: true });
let shim;
try {
  shim = await startShim(runtime);
  const started = performance.now();
  const response = await fetch(`${shim.url}/v1/chat/completions`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(request), signal: AbortSignal.timeout(120_000),
  });
  const completion = await response.json();
  await writeFile(resolve(out, "completion.json"), JSON.stringify(completion, null, 2));
  assert.equal(response.status, 200, JSON.stringify(completion));
  assert.equal(completion.choices[0].finish_reason, "stop");
  assert.equal(response.headers.get("x-ask-ai-schema-mode"), "native_tool");
  const plan = SubmitPlan.parse(JSON.parse(completion.choices[0].message.content));
  assert.deepEqual(badArgs(plan), []);
  assert.equal(runtime.captures.length, 1);
  const body = runtime.captures[0]!.body;
  assert.deepEqual(body.messages, request.messages);
  assert.equal(body.response_format, undefined);
  const tool = body.tools.find((tool: any) => tool.function?.name === "StructuredOutput");
  assert.deepEqual(tool.function.parameters, request.response_format!.json_schema.schema);
  const summary = { opencodeVersion: runtime.version, model: request.model, elapsedMs: Math.round(performance.now() - started),
    httpStatus: response.status, callCount: runtime.captures.length, messagesExact: true, schemaExactInsideNativeTool: true,
    apiResponseFormatForwarded: false, nativeToolCount: body.tools.length, validPlan: true, plan,
    billing: response.headers.get("x-ask-ai-billing"), costUsd: 0, usage: completion.usage };
  await writeFile(resolve(out, "summary.json"), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
} finally {
  await writeFile(resolve(out, "captures.json"), JSON.stringify(runtime.captures, null, 2));
  if (shim) await closeServer(shim.server);
  await runtime.stop();
}
