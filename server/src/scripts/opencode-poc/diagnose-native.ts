// Live free-model diagnosis. Records native stages and the unchanged outbound provider stream.
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { runScenario, loadScenarios } from "../../eval/scenario.js";
import { OpenCodePlanner } from "../../planner/opencode.js";
import { loadRegistry } from "../../registry/registry.js";
import { buildCards } from "../../retrieval/cards.js";
import { loadDense } from "../../retrieval/embed.js";
import { Retriever } from "../../retrieval/retrieve.js";
import { nativeProvider } from "./native-provider.js";

const id = process.argv[2] ?? "indirect-who-is-waiting";
const scenario = loadScenarios(resolve("../eval/scenarios")).find(s => s.id === id);
if (!scenario) throw new Error(`Unknown scenario ${id}`);
const out = resolve(`../eval/results/opencode-poc/timeout-diagnostic/${id}`);
await mkdir(out, { recursive: true });
const began = Date.now();
const events: Record<string, unknown>[] = [];
const seen = new Set<string>();
const trace = (event: Record<string, unknown>) => {
  const entry = { elapsedMs: Date.now() - began, ...event };
  if (events.length < 10000) events.push(entry);
  const key = event.stage === "native.event" ? `${event.stage}:${event.type}:${event.partType}:${event.field}:${event.state}` : undefined;
  if (!key || !seen.has(key)) { console.log(JSON.stringify(entry)); if (key) seen.add(key); }
};
const registry = await loadRegistry();
const cards = buildCards(registry);
const retriever = new Retriever(cards, {}, await loadDense(cards, () => {}));
const provider = await nativeProvider({ live: true, model: process.env.OPENCODE_MODEL, onDiagnostic: trace });
const planner = new OpenCodePlanner({ executable: process.env.OPENCODE_BIN, model: process.env.OPENCODE_MODEL, providerBaseURL: provider.baseURL, onDiagnostic: trace });
try {
  const result = await runScenario(scenario, { registry, retriever, planner, tier: "strong" });
  await writeFile(resolve(out, "result.json"), JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ passed: result.pass, infra: result.infra, replies: result.turns.map(t => t.reply), captures: provider.captures.length }));
} finally {
  await planner.close();
  await provider.close();
  await writeFile(resolve(out, "events.json"), JSON.stringify(events, null, 2));
  await writeFile(resolve(out, "captures.json"), JSON.stringify(provider.captures, null, 2));
}
