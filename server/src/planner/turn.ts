import { compile, type CompiledPlan } from "../core/compile.js";
import { card } from "../registry/card.js";
import type { RegisteredAction, Registry } from "../registry/registry.js";
import { type Mention, mentions } from "../retrieval/mentions.js";
import type { Retrieval, Retriever } from "../retrieval/retrieve.js";
import type { Clock } from "../store/clock.js";
import type { Store } from "../store/db.js";
import { repairBlock, SYSTEM, userBlock } from "./prompt.js";
import { submitPlanSchema, SubmitPlan } from "./submit-plan.js";
import { type PlanResult, type Planner, PlannerError, type Tier } from "./types.js";

// The planning half of a turn, shared by the dev server and the CLI:
//   retrieve a shortlist → prompt → plan, with at most one search_tools round (a second retrieval for what the
//   planner says is missing, also run unasked before an unsupported reply) and at most one repair round (compile errors fed back), in either order
//   → a compiled plan or a reply. At most three planner calls. The plan may only use actions the planner was shown.

/** How long one planner call may take before the turn gives up on it. */
export const PLANNER_TIMEOUT_MS = 120_000;

export interface TurnDeps {
  registry: Registry;
  retriever: Retriever;
  planner: Planner;
  clock: Clock;
  /** Records to link names in the message against (see mentions.ts). Without it, names aren't linked. */
  store?: Store;
  /** Per planner call; defaults to PLANNER_TIMEOUT_MS. */
  plannerTimeoutMs?: number;
}

export interface TurnInput {
  message: string;
  tier: Tier;
  /** Recent conversation, for the <context> block. */
  context?: string;
  /** The previous turn's actions and the record types they returned, so a follow-up keeps its tools. */
  carry?: Carry;
  /** Set when the last reply was a question: the message it asked about, so retrieval sees both. */
  answering?: string;
}

export interface Carry {
  prev: string[];
  entities: string[];
}

export type TurnEvent =
  | { type: "retrieval"; data: RetrievalTrace }
  | { type: "planner.request"; data: { label: string; tier: Tier; system: string; user: string; actions: string[] } }
  | { type: "planner.reply"; data: { label: string; model: string; latencyMs: number; usage: PlanResult["usage"]; json: unknown } }
  | { type: "compile.errors"; data: { errors: string[] } };

export type TurnOutcome =
  | { kind: "plan"; plan: CompiledPlan; carry: Carry }
  | { kind: "reply"; status: "clarify" | "unsupported" | "answer" | "failed"; text: string; options?: string[] };

export interface RetrievalTrace {
  label: string;
  query: string;
  clauses: string[];
  terms: string[];
  noMatch: boolean;
  mentions: Mention[];
  topScore: number;
  ms: number;
  /** Time spent embedding the question, with the embedding model loaded. */
  embedMs?: number;
  picks: (Retrieval["picks"][number] & { name: string; module: string; available: boolean })[];
  /** Characters of action cards in the prompt: what was sent vs. every implemented action. */
  promptChars: { sent: number; allImplemented: number };
}

export async function planTurn(input: TurnInput, deps: TurnDeps, emit: (e: TurnEvent) => void = () => {}): Promise<TurnOutcome> {
  try {
    return await planTurnUnguarded(input, deps, emit);
  } catch (err) {
    // A provider failure or a call that never returned ends the turn with a reply; anything else is a bug and surfaces.
    if (!(err instanceof PlannerError)) throw err;
    return failed(err.kind === "timeout" ? `${err.message}. Nothing was changed; please try again.` : `The planner failed: ${err.message}`);
  }
}

async function planTurnUnguarded(input: TurnInput, deps: TurnDeps, emit: (e: TurnEvent) => void): Promise<TurnOutcome> {
  const { registry, retriever, planner, clock, store } = deps;
  const resolvable = registry.resolverEntities();
  const schema = submitPlanSchema(resolvable);
  const named: Mention[] = store ? mentions(input.answering ? `${input.answering}\n${input.message}` : input.message, registry, store) : [];
  const allChars = registry.list().map(card).join("\n").length;

  const offered: RegisteredAction[] = [];
  const notAvailable: string[] = [];
  const seen = new Set<string>();
  const shortlist = async (label: string, message: string, context?: Carry, linked: Mention[] = []) => {
    const started = performance.now();
    const asked = await retriever.prepare({ message, context, resolvable, mentions: linked });
    const r = retriever.retrieve({ ...asked, exclude: [...seen] });
    const embedMs = retriever.hybrid ? Math.round(performance.now() - started - r.ms) : undefined;
    for (const p of r.picks) {
      seen.add(p.id);
      const impl = registry.get(p.id);
      if (impl) offered.push(impl);
      else if (p.why === "bm25" || p.why === "dense") notAvailable.push(`${p.id} ${retriever.card(p.id)!.name}`);
    }
    emit({
      type: "retrieval",
      data: {
        label,
        query: r.query,
        clauses: r.clauses,
        terms: r.terms,
        noMatch: r.noMatch,
        mentions: linked,
        topScore: r.topScore,
        ms: r.ms,
        embedMs,
        picks: r.picks.map((p) => {
          const c = retriever.card(p.id)!;
          return { ...p, name: c.name, module: c.module, available: c.available };
        }),
        promptChars: { sent: offered.map(card).join("\n").length, allImplemented: allChars },
      },
    });
    return asked;
  };
  const prompt = () => userBlock({ clock, actions: offered, notAvailable, resolvable, mentions: named, message: input.message, context: input.context });
  const call = async (user: string, label: string) => {
    emit({ type: "planner.request", data: { label, tier: input.tier, system: SYSTEM, user, actions: offered.map((a) => a.id) } });
    const r = await withDeadline(deps.plannerTimeoutMs ?? PLANNER_TIMEOUT_MS, (signal) => planner.plan({ tier: input.tier, system: SYSTEM, user, schema, signal }));
    emit({ type: "planner.reply", data: { label, model: r.model, latencyMs: Math.round(r.latencyMs), usage: r.usage, json: r.json } });
    return r;
  };

  await shortlist("retrieve", input.answering ? `${input.answering}\n${input.message}` : input.message, input.carry, named);
  let user = prompt();
  let reply = await call(user, "plan");
  let searched = false;
  let repaired = false;
  // Each reply is one of: search_tools (retrieve once more, re-plan), a plan (compile; repair once if invalid),
  // or a reply for the user (an unsupported one first gets the same one extra retrieval). The repair prompt may itself say "reply search_tools" or "reply unsupported".
  for (;;) {
    const parsed = SubmitPlan.safeParse(reply.json);
    if (!parsed.success) {
      // Strict-mode providers can't get here; one without it (or a step carrying another kind's fields) gets one repair.
      const errors = parsed.error.issues.map((i) => `${i.path.join(".") || "(reply)"}: ${i.message}`);
      emit({ type: "compile.errors", data: { errors } });
      if (repaired) return failed(`The planner's reply didn't match submit_plan:\n${errors.join("\n")}`);
      repaired = true;
      reply = await call(repairBlock(user, reply.json, errors), "repair");
      continue;
    }
    const d = parsed.data;

    if (d.type === "search_tools") {
      if (searched) return { kind: "reply", status: "unsupported", text: `I couldn't find an action for that${d.query ? ` (${d.query})` : ""}.` };
      searched = true;
      // Retrieve again on the planner's own description of what's missing; the new cards join the old ones.
      await shortlist("search_tools", d.query || input.message);
      user = prompt();
      reply = await call(user, "plan after search_tools");
      continue;
    }

    if (d.type === "unsupported" && !searched) {
      // Before saying no, retrieve once on the planner's own account of what's missing (the reason, not the
      // alternatives, which are what it can already do): the first shortlist can miss an action the message
      // words differently. It gets another look only when the reason's best match, over the whole catalog less
      // what the planner was already shown, is an action this build runs. When an unbuilt action matches better,
      // "not in this version" is the planner's account and stands, with no extra call.
      searched = true;
      const shown = new Set(offered.map((a) => a.id));
      const whole = retriever.retrieve(await shortlist("verify unsupported", d.reason || input.message));
      const best = whole.noMatch ? undefined : whole.ranking.find((x) => !shown.has(x.id));
      if (best && registry.get(best.id)) {
        user = prompt();
        reply = await call(user, "plan after unsupported");
        continue;
      }
    }

    if (d.type !== "plan") {
      const text = [d.question || d.reason || d.text || "", d.alternatives?.length ? `Alternatives: ${d.alternatives.join("; ")}` : ""].filter(Boolean).join("\n");
      return { kind: "reply", status: d.type, text, options: d.options ?? undefined };
    }

    const compiled = compile(d, registry, new Set(offered.map((a) => a.id)));
    if (compiled.ok) return { kind: "plan", plan: compiled.plan, carry: carryOf(compiled.plan, registry) };
    emit({ type: "compile.errors", data: { errors: compiled.errors } });
    if (repaired) return failed(`The plan was still invalid after one repair:\n${compiled.errors.join("\n")}`);
    repaired = true;
    reply = await call(repairBlock(user, reply.json, compiled.errors), "repair");
  }
}

/** What a follow-up turn inherits: the actions this plan used and the record types they return. */
export function carryOf(plan: CompiledPlan, registry: Registry): Carry {
  const prev = [
    ...new Set(plan.steps.flatMap((s) => (s.kind === "action" ? [s.call.action.id] : s.kind === "forEach" ? s.calls.map((c) => c.action.id) : []))),
  ];
  const entities = [...new Set(prev.map((id) => registry.get(id)?.entities?.produces).filter((e): e is string => !!e))];
  return { prev, entities };
}

/** Runs `fn`, aborting its signal and rejecting if it hasn't settled after `ms`. */
async function withDeadline<T>(ms: number, fn: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const ctl = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      ctl.abort();
      reject(new PlannerError(`The planner didn't answer within ${Math.round(ms / 1000)} s`, "timeout"));
    }, ms);
  });
  try {
    return await Promise.race([fn(ctl.signal), expired]);
  } finally {
    clearTimeout(timer);
  }
}

const failed = (text: string): TurnOutcome => ({ kind: "reply", status: "failed", text });
