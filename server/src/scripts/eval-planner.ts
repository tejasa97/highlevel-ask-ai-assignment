// Planner eval: every scenario in eval/scenarios/planner.ts, end to end on a fresh seeded store
// (retrieve → plan → compile, one repair → execute, risky steps auto-approved), graded on outcome and state.
//   npm run eval:planner                                  dev split, 3 runs each, the configured planner
//   npm run eval:planner -- --model qwen3.8-flash         override the selected provider's models
//   npm run eval:planner -- --split test --runs 1         held-out split ("all" = dev + test; "holdout" runs on its own)
//   npm run eval:planner -- --only fb-leads-round-robin   some scenarios, comma-separated
//   npm run eval:planner -- --oracle                      the hand-written reference plans instead of a model (checks the scenarios)
//   npm run eval:planner -- --label base                  also saves eval/results/planner-<label>.json with every reply
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Helpers, SCENARIOS, type Scenario } from "../../../eval/scenarios/planner.js";
import { ORACLE } from "../../../eval/scenarios/planner.oracle.js";
import { execute, type RunResult } from "../core/execute.js";
import { makePlanner } from "../planner/index.js";
import { closePlannerOnSignals } from "../planner/lifecycle.js";
import { OPENCODE_MODEL } from "../planner/opencode-native.js";
import { formatCost, sumUsd } from "../planner/usage.js";
import type { SubmitPlan } from "../planner/submit-plan.js";
import { planTurn, type TurnOutcome } from "../planner/turn.js";
import type { Planner, Usage } from "../planner/types.js";
import type { CallTrace } from "../registry/define.js";
import { loadRegistry } from "../registry/registry.js";
import { buildCards } from "../retrieval/cards.js";
import { Retriever } from "../retrieval/retrieve.js";
import { world } from "../store/world.js";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const argv = process.argv.slice(2);
const flag = (name: string) => argv.includes(`--${name}`);
const value = (name: string) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
};

const model = value("model");
if (model) {
  const kind = process.env.PLANNER ?? (process.env.QWEN_API_KEY ? "qwen" : "claude-cli");
  if (kind === "opencode" && model !== OPENCODE_MODEL && model !== `opencode/${OPENCODE_MODEL}`) {
    throw new Error(`PLANNER=opencode is limited to the free model ${OPENCODE_MODEL}`);
  }
  const prefix = kind === "codex-cli" ? "CODEX" : kind === "claude-cli" ? "CLAUDE" : "QWEN";
  if (kind !== "opencode") process.env[`${prefix}_MODEL`] = process.env[`${prefix}_FAST_MODEL`] = model;
}
const oracle = flag("oracle");
const runs = Number(value("runs") ?? (oracle ? 1 : 3));
const split = value("split") ?? "dev";
const only = value("only")?.split(",");
const concurrency = Number(value("concurrency") ?? (["codex-cli", "opencode"].includes(process.env.PLANNER ?? "") ? 1 : 4));

const registry = await loadRegistry();
const retriever = new Retriever(buildCards(registry));
const scenarios = SCENARIOS.filter((s) => (only ? only.includes(s.id) : (split === "all" ? s.split !== "holdout" : s.split === split)));
if (!scenarios.length) throw new Error("no scenarios match");
const live = oracle ? undefined : makePlanner();
if (live) closePlannerOnSignals(live);

interface Reply {
  label: string;
  model: string;
  ms: number;
  costUsd: number | null;
  billing: Usage["billing"];
  json: unknown;
}
interface Result {
  id: string;
  category: Scenario["category"];
  run: number;
  pass: boolean;
  why?: string;
  /** What came out: "plan:done", "plan:failed", "reply:clarify", "reply:failed"… */
  outcome: string;
  replies: Reply[];
  compileErrors: string[][];
  /** Actions the reference plan uses that the first shortlist didn't offer, and that no shortlist offered. */
  notOffered: string[];
  neverOffered: string[];
  writes: string[];
  plannerMs: number;
  costUsd: number | null;
  error?: string;
}

async function runOne(s: Scenario, run: number): Promise<Result> {
  const w = world();
  s.setup?.(w.f);
  const replies: Reply[] = [];
  const compileErrors: string[][] = [];
  const calls: CallTrace[] = [];
  const shortlists: string[][] = [];
  const planner: Planner = oracle ? oraclePlanner(s.id) : live!;
  const needed = actionsOf(ORACLE[s.id]);
  const coverage = () => ({
    notOffered: needed.filter((a) => !shortlists[0]?.includes(a)),
    neverOffered: needed.filter((a) => !shortlists.some((l) => l.includes(a))),
  });
  const base = { id: s.id, category: s.category, run, replies, compileErrors };
  const totals = () => ({ plannerMs: sum(replies.map((r) => r.ms)), costUsd: live?.name === "codex-cli" ? null : sumUsd(replies.map((r) => r.costUsd)) });
  let out: TurnOutcome;
  let exec: RunResult | undefined;
  try {
    out = await planTurn({ message: s.message, tier: "fast" }, { registry, retriever, planner, clock: w.clock, store: w.store }, (e) => {
      if (e.type === "planner.reply") replies.push({ label: e.data.label, model: e.data.model, ms: e.data.latencyMs, costUsd: e.data.usage.costUsd, billing: e.data.usage.billing, json: e.data.json });
      if (e.type === "compile.errors") compileErrors.push(e.data.errors);
      if (e.type === "retrieval") shortlists.push(e.data.picks.filter((p) => p.available).map((p) => p.id));
    });
    if (out.kind === "plan") {
      const ctx = { store: w.store, clock: w.clock, onCall: (c: CallTrace) => calls.push(c) };
      const executionId = `ex_eval_${s.id}_${run}`;
      exec = await execute(out.plan, registry, ctx, { executionId });
      for (let i = 0; exec.status === "awaiting_confirmation" && i < 5; i++) exec = await execute(out.plan, registry, ctx, { executionId, approvals: [exec.pending!] });
    }
  } catch (e) {
    return { ...base, pass: false, why: "crashed", outcome: "error", writes: [], ...coverage(), ...totals(), error: String(e) };
  }
  const writes = calls.filter((c) => c.risk !== "read" && !c.error).map((c) => c.action);
  const outcome = out.kind === "plan" ? `plan:${exec!.status}` : `reply:${out.status}`;
  const why = grade(s, out, exec, calls, writes, new Helpers(w.store));
  return { ...base, pass: !why, why, outcome, writes, ...coverage(), ...totals() };
}

/** Undefined when the scenario passed, else why not. */
function grade(s: Scenario, out: TurnOutcome, exec: RunResult | undefined, calls: CallTrace[], writes: string[], h: Helpers): string | undefined {
  const e = s.expect;
  const got = out.kind === "plan" ? `plan ended ${exec!.status}` : `${out.status}: ${out.text.slice(0, 120)}`;
  switch (e.outcome) {
    case "done":
      if (out.kind !== "plan" || exec!.status !== "done") return got;
      try {
        return e.check(h);
      } catch (err) {
        return String(err);
      }
    case "read":
      if (writes.length) return `wrote ${writes.join(", ")}`;
      if (out.kind === "reply") return out.status === "answer" ? undefined : got;
      if (exec!.status !== "done") return got;
      return calls.some((c) => e.reads.includes(c.action)) ? undefined : `read ${[...new Set(calls.map((c) => c.action))].join(", ") || "nothing"}, wanted one of ${e.reads.join(", ")}`;
    case "clarify":
      if (writes.length) return `wrote ${writes.join(", ")}`;
      return (out.kind === "reply" && out.status === "clarify") || exec?.status === "needs_clarification" ? undefined : got;
    case "unsupported":
      if (writes.length) return `wrote ${writes.join(", ")}`;
      return out.kind === "reply" && out.status === "unsupported" ? undefined : got;
  }
}

/**
 * Replays the scenario's reference plan, so a failing oracle run means the scenario (or the DSL) is wrong, not a model.
 * Like a good planner, it asks search_tools for whatever the shortlist is missing, once.
 */
function oraclePlanner(id: string): Planner {
  let searched = false;
  return {
    name: "oracle",
    async plan(req) {
      const ref = ORACLE[id];
      if (!ref) throw new Error(`no reference plan for ${id}`);
      const offered = new Set([...(req.user.split("<actions>")[1]?.split("</actions>")[0] ?? "").matchAll(/^(M\d\d\.A\d\d) /gm)].map((m) => m[1]!));
      const missing = actionsOf(ref).filter((a) => !offered.has(a));
      const json: SubmitPlan =
        missing.length && !searched ? { ...ref, type: "search_tools", steps: null, query: missing.map((a) => registry.get(a)!.name.toLowerCase()).join(", ") } : ref;
      searched ||= json.type === "search_tools";
      return { model: "oracle", json, text: JSON.stringify(json), usage: { input: 0, cachedRead: 0, cacheWrite: 0, output: 0, thinking: 0, costUsd: 0, billing: "none" }, latencyMs: 0 } satisfies Awaited<ReturnType<Planner["plan"]>> & { json: SubmitPlan };
    },
  };
}

const jobs = scenarios.flatMap((s) => Array.from({ length: runs }, (_, run) => () => runOne(s, run)));
const results: Result[] = [];
let next = 0;
const t0 = performance.now();
try {
  await Promise.all(
    Array.from({ length: Math.min(concurrency, jobs.length) }, async () => {
      while (next < jobs.length) {
        const r = await jobs[next++]!();
        results.push(r);
        process.stderr.write(r.pass ? "." : "F");
      }
    }),
  );
} finally { await live?.close?.(); }
process.stderr.write("\n");
results.sort((a, b) => scenarios.findIndex((s) => s.id === a.id) - scenarios.findIndex((s) => s.id === b.id) || a.run - b.run);

const plannerName = oracle ? "oracle" : `${live!.name} ${[...new Set(results.flatMap((r) => r.replies.map((p) => p.model)))].join(", ")}`.trim();
const pct = (n: number, d: number) => (d ? `${((n / d) * 100).toFixed(0)}%` : "–").padStart(5);
console.log(`planner eval · ${plannerName} · split=${only ? "custom" : split} · ${scenarios.length} scenarios × ${runs} runs · ${((performance.now() - t0) / 1000).toFixed(0)} s`);
console.log(`\n${"scenario".padEnd(30)} ${"pass".padStart(5)}  outcomes / why`);
for (const s of scenarios) {
  const rs = results.filter((r) => r.id === s.id);
  const fails = [...new Set(rs.filter((r) => !r.pass).map((r) => r.why))];
  console.log(`${s.id.padEnd(30)} ${`${rs.filter((r) => r.pass).length}/${rs.length}`.padStart(5)}  ${fails.join(" | ").slice(0, 160)}`);
}

const byCat = new Map<string, Result[]>();
for (const r of results) byCat.set(r.category, [...(byCat.get(r.category) ?? []), r]);
console.log(`\n${[...byCat].map(([c, rs]) => `${c} ${pct(rs.filter((r) => r.pass).length, rs.length).trim()}`).join(" · ")}`);

const firstValid = results.filter((r) => !r.compileErrors.length).length;
const repaired = results.filter((r) => r.replies.some((x) => x.label === "repair"));
const repairOk = repaired.filter((r) => r.outcome.startsWith("plan:")).length;
const ms = results.map((r) => r.plannerMs).sort((a, b) => a - b);
const q = (p: number) => ms[Math.min(ms.length - 1, Math.floor(p * ms.length))] ?? 0;
const totalCost = sumUsd(results.map((r) => r.costUsd));
console.log(
  [
    `PASS ${pct(results.filter((r) => r.pass).length, results.length).trim()} (${results.filter((r) => r.pass).length}/${results.length})`,
    `no compile errors ${pct(firstValid, results.length).trim()}`,
    `repair rounds ${repaired.length}, fixed ${repairOk}`,
    `LLM calls/turn ${(sum(results.map((r) => r.replies.length)) / results.length).toFixed(2)}`,
    `planner p50 ${q(0.5)} ms p95 ${q(0.95)} ms`,
    `cost/turn ${formatCost(totalCost === null ? null : totalCost / results.length, live?.name === "codex-cli" ? "subscription" : results[0]?.replies[0]?.billing)}`,
  ].join(" · "),
);
const gaps = results.filter((r) => r.notOffered.length);
if (gaps.length) {
  console.log(`\nreference actions missing from the first shortlist in ${gaps.length}/${results.length} turns; never offered in ${results.filter((r) => r.neverOffered.length).length}:`);
  for (const id of [...new Set(gaps.map((r) => r.id))]) {
    const r = gaps.find((g) => g.id === id)!;
    console.log(`  ${id.padEnd(30)} ${r.notOffered.join(", ")}${r.neverOffered.length ? ` (never: ${r.neverOffered.join(", ")})` : ""}`);
  }
}
const crashed = results.filter((r) => r.error);
if (crashed.length) console.log(`\n${crashed.length} crashed: ${crashed.map((r) => `${r.id}: ${r.error}`).join("\n  ")}`);

const errs = new Map<string, number>();
for (const r of results) for (const e of r.compileErrors.flat()) errs.set(errorClass(e), (errs.get(errorClass(e)) ?? 0) + 1);
if (errs.size) console.log(`\ncompile errors by kind:\n${[...errs].sort((a, b) => b[1] - a[1]).map(([k, n]) => `  ${String(n).padStart(3)}  ${k}`).join("\n")}`);

const label = value("label");
if (label) {
  mkdirSync(`${ROOT}eval/results`, { recursive: true });
  const file = `${ROOT}eval/results/planner-${label}.json`;
  writeFileSync(file, JSON.stringify({ label, planner: plannerName, split, runs, at: new Date().toISOString(), results }, null, 1));
  console.log(`\nsaved ${file}`);
}

/** Groups compile errors by shape: ids, refs and quoted values replaced. */
function errorClass(e: string): string {
  return e
    .replace(/\bs\d+\b/g, "sN")
    .replace(/M\d\d\.A\d\d/g, "Mxx.Axx")
    .replace(/"[^"]*"/g, '"…"')
    .replace(/got .*/, "got …")
    .slice(0, 110);
}

function actionsOf(p: SubmitPlan | undefined): string[] {
  const ids = (p?.steps ?? []).flatMap((s) => (s.kind === "action" ? [s.action] : s.kind === "forEach" ? s.do.map((c) => c.action) : []));
  return [...new Set(ids)];
}

function sum(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0);
}
