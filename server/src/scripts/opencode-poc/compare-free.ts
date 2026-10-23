// Small live CRM pilot. Never turns quota failures into a model-quality ranking.
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { fingerprint, gitState } from "../../eval/history.js";
import { loadScenarios, runScenario, type ScenarioRun } from "../../eval/scenario.js";
import { OPENCODE_FREE_MODELS, freeModel } from "../../planner/opencode-native.js";
import { OpenCodePlanner } from "../../planner/opencode.js";
import { closePlannerOnSignals } from "../../planner/lifecycle.js";
import { loadRegistry } from "../../registry/registry.js";
import { buildCards } from "../../retrieval/cards.js";
import { loadDense } from "../../retrieval/embed.js";
import { Retriever } from "../../retrieval/retrieve.js";

const root = fileURLToPath(new URL("../../../../", import.meta.url));
const ids = ["direct-campaign-pause", "ambiguous-two-sarahs", "multi-email-and-task"];
const all = loadScenarios(resolve(root, "eval/scenarios"));
const scenarios = ids.map(id => { const s = all.find(s => s.id === id); if (!s) throw Error(id); return s; });
// This is a scheduling order, not a strength claim. --models allows reproducible subsets.
const arg = process.argv.indexOf("--models");
const models = arg < 0 ? [...OPENCODE_FREE_MODELS] : process.argv[arg + 1]!.split(",").map(freeModel);
const outArg = process.argv.indexOf("--out");
const out = resolve(root, outArg < 0 ? `eval/results/opencode-free-pilot-${new Date().toISOString().replace(/[:.]/g, "-")}.json` : process.argv[outArg + 1]!);
const registry = await loadRegistry();
const cards = buildCards(registry);
const retriever = new Retriever(cards, {}, await loadDense(cards, () => {}));
const results: { model: string; started: string; finished?: string; runs: ScenarioRun[]; events: object[] }[] = [];
const report = {
  started: new Date().toISOString(), finished: undefined as string | undefined,
  git: gitState(root), set: fingerprint(JSON.stringify(scenarios)), scenarioIds: ids,
  models, repeat: 1, tier: "strong", timeoutMs: 120000,
  method: "Sequential, same existing prompts/schema/guards and seeded scenarios; one warm isolated CLI per model. Stop that model on quota. No paid fallback. A successful attempt requires pass=true AND no infra. Three cases are exploratory, not a universal strength benchmark.",
  catalogSource: "https://dev.opencode.ai/v2/docs/console/models/", results,
};
mkdirSync(resolve(out, ".."), { recursive: true });
const save = () => writeFileSync(out, JSON.stringify(report, null, 2) + "\n");
save();
let active: OpenCodePlanner | undefined;
closePlannerOnSignals({ name: "opencode-pilot", plan: async () => { throw Error("not used"); }, close: async () => { await active?.close(); } });
for (const model of models) {
  const entry = { model, started: new Date().toISOString(), finished: undefined as string | undefined, runs: [] as ScenarioRun[], events: [] as object[] };
  results.push(entry);
  const seen = new Set<string>();
  const planner = new OpenCodePlanner({ model, executable: process.env.OPENCODE_BIN, onDiagnostic: event => {
    const key = `${event.stage}:${event.type ?? ""}:${event.sessionStatus ?? ""}:${event.tool ?? ""}:${event.state ?? ""}`;
    if (!seen.has(key) && entry.events.length < 100) { seen.add(key); entry.events.push(event); }
  } });
  active = planner;
  try {
    console.log(`\n${model}`);
    for (const scenario of scenarios) {
      const run = await runScenario(scenario, { registry, retriever, planner, tier: "strong" });
      entry.runs.push(run);
      save();
      console.log(`${run.infra ?? (run.pass ? "PASS" : "FAIL")} ${run.id} ${run.metrics.ms}ms ${run.failures.map(f => f.detail).join("; ").slice(0, 300)}`);
      if (run.infra === "rate_limited") break;
    }
  } finally { await planner.close(); active = undefined; entry.finished = new Date().toISOString(); save(); }
}
report.finished = new Date().toISOString();
save();
console.log(`\nWrote ${out}`);
