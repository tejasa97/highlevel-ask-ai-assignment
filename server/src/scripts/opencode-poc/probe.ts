import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { SubmitPlan, badArgs } from "../../planner/submit-plan.js";
import { MODEL, startRuntime } from "./runtime.js";
import { fixture } from "./fixture.js";

const live = process.argv.includes("--live");
const exact = !process.argv.includes("--baseline");
const nativeSchema = process.argv.includes("--native-schema");
const direct = process.argv.includes("--direct");
const stock = process.argv.includes("--stock");
const noSchema = process.argv.includes("--no-schema");
const smoke = process.argv.includes("--smoke");
if (direct && !live) throw new Error("--direct requires --live");
const request = await fixture();
const schema = request.response_format!.json_schema.schema;
if (noSchema) delete request.response_format;
if (smoke) {
  request.messages = [{ role: "system", content: "Respond directly to the user." }, { role: "user", content: "Reply with exactly OK. Do not use tools." }];
  delete request.response_format;
}
const label = `${live ? "live" : "mock"}-${exact ? "exact" : "baseline"}${nativeSchema ? "-native-schema" : ""}${direct ? "-direct" : ""}${stock ? "-stock" : ""}${noSchema ? "-no-schema" : ""}${smoke ? "-smoke" : ""}`;
const out = resolve("../eval/results/opencode-poc", label);
await mkdir(out, { recursive: true });
await writeFile(resolve(out, "expected.json"), JSON.stringify(request, null, 2));
const runtime = await startRuntime({ live, exact, direct, stock });
try {
  console.log(`Running ${label}: opencode/${MODEL}`);
  const session = await runtime.session(request);
  const started = performance.now();
  const result = await runtime.prompt(session, request, nativeSchema ? { type: "json_schema", schema, retryCount: 0 } : undefined);
  const elapsedMs = Math.round(performance.now() - started);
  await writeFile(resolve(out, "result.json"), JSON.stringify(result, null, 2));
  const text = result.parts?.filter((p: any) => p.type === "text").map((p: any) => p.text).join("") ?? "";
  let parsed;
  try { parsed = JSON.parse(text); } catch { /* reported below */ }
  if (nativeSchema && result.info?.structured !== undefined) parsed = result.info.structured;
  const valid = SubmitPlan.safeParse(parsed);
  const summaries = runtime.captures.map(c => ({
    path: c.path, status: c.status,
    messagesExact: JSON.stringify(c.body.messages) === JSON.stringify(request.messages),
    systemExact: c.body.messages?.[0]?.content === request.messages[0]!.content,
    userExact: c.body.messages?.[1]?.content === request.messages[1]!.content,
    messageRoles: c.body.messages?.map((m: any) => m.role),
    systemPrefix: c.body.messages?.[0]?.content?.slice(0, 160),
    toolNames: c.body.tools?.map((t: any) => t.function?.name) ?? [],
    responseFormatExact: JSON.stringify(c.body.response_format) === JSON.stringify(request.response_format),
    temperature: c.body.temperature, extraBodyKeys: Object.keys(c.body).filter(k => !(k in request)),
  }));
  const summary = { label, opencodeVersion: runtime.version, elapsedMs, captureEnabled: !direct, callCount: direct ? null : runtime.captures.length, calls: summaries,
    error: result.info?.error, validPlan: smoke ? undefined : !result.info?.error && valid.success && badArgs(valid.data).length === 0,
    responseValid: !result.info?.error && (smoke ? text.trim() === "OK" : valid.success && badArgs(valid.data).length === 0),
    text, ...(nativeSchema ? { structured: result.info?.structured } : {}), usage: result.info?.tokens, cost: result.info?.cost };
  await writeFile(resolve(out, "summary.json"), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
  if (!summary.responseValid) process.exitCode = 1;
} finally {
  await writeFile(resolve(out, "captures.json"), JSON.stringify(runtime.captures, null, 2));
  await writeFile(resolve(out, "opencode.log"), runtime.getLogs());
  await runtime.stop();
}
