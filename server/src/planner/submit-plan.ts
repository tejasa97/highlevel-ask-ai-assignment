import { z } from "zod";

// The planner's reply. One wire schema per registry (it lists the resolvable record types), the same for
// every request, so it stays cacheable.
// - Root is an object; every field is required and unused ones are null (strict-mode rules).
// - Action args differ per action, so they travel as a JSON string (`argsJson`) and are
//   checked against the action's own Zod schema after the reply.
// - No recursion and no $defs: forEach.do is a flat list of action calls.
// - One object shape per step kind, so a step can only carry its own fields (a filter can't hold a "do").

const nullable = (t: string) => ({ type: [t, "null"] });
const strings = { type: ["array", "null"], items: { type: "string" } };

const actionCall = {
  type: "object",
  additionalProperties: false,
  required: ["action", "argsJson"],
  properties: {
    action: { type: "string", description: "Catalog id, e.g. M01.A01" },
    argsJson: { type: "string", description: "JSON object of args; values may be $refs" },
  },
};

const step = (resolvable: readonly string[]) => ({
  anyOf: [
    {
      type: "object",
      additionalProperties: false,
      required: ["id", "kind", "action", "argsJson"],
      properties: { id: { type: "string" }, kind: { enum: ["action"] }, ...actionCall.properties },
    },
    {
      type: "object",
      additionalProperties: false,
      required: ["id", "kind", "entity", "name"],
      properties: {
        id: { type: "string" },
        kind: { enum: ["resolve"] },
        entity: { enum: [...resolvable] },
        name: { type: "string" },
      },
    },
    {
      type: "object",
      additionalProperties: false,
      required: ["id", "kind", "in", "whereJson"],
      properties: {
        id: { type: "string" },
        kind: { enum: ["filter"] },
        in: { type: "string", description: "$ref to a list" },
        whereJson: { type: "string", description: "JSON object of field conditions" },
      },
    },
    {
      type: "object",
      additionalProperties: false,
      required: ["id", "kind", "in", "by", "set"],
      properties: {
        id: { type: "string" },
        kind: { enum: ["exclude"] },
        in: { type: "string", description: "$ref to a list" },
        by: { type: "string", description: "field of each item" },
        set: { type: "string", description: "$ref to a list of values" },
      },
    },
    {
      type: "object",
      additionalProperties: false,
      required: ["id", "kind", "in", "do", "roundRobin"],
      properties: {
        id: { type: "string" },
        kind: { enum: ["forEach"] },
        in: { type: "string", description: "$ref to a list" },
        do: { type: "array", items: actionCall },
        roundRobin: nullable("string"),
      },
    },
  ],
});

export const submitPlanSchema = (resolvable: readonly string[]) => ({
  type: "object",
  additionalProperties: false,
  required: ["type", "steps", "question", "options", "reason", "alternatives", "query", "text"],
  properties: {
    type: { enum: ["plan", "look", "clarify", "unsupported", "answer", "search_tools"] },
    steps: { type: ["array", "null"], items: step(resolvable) },
    question: nullable("string"),
    options: strings,
    reason: nullable("string"),
    alternatives: strings,
    query: nullable("string"),
    text: nullable("string"),
  },
});

// Canonical type: what the rest of the app sees after parsing.
// Strict like the wire schema: a field that belongs to another step kind is an error, never silently dropped.
const ActionCall = z.strictObject({ action: z.string(), argsJson: z.string() });
const Step = z.discriminatedUnion("kind", [
  z.strictObject({ id: z.string(), kind: z.literal("action"), ...ActionCall.shape }),
  z.strictObject({ id: z.string(), kind: z.literal("resolve"), entity: z.string(), name: z.string() }),
  z.strictObject({ id: z.string(), kind: z.literal("filter"), in: z.string(), whereJson: z.string() }),
  z.strictObject({ id: z.string(), kind: z.literal("exclude"), in: z.string(), by: z.string(), set: z.string() }),
  z.strictObject({ id: z.string(), kind: z.literal("forEach"), in: z.string(), do: z.array(ActionCall), roundRobin: z.string().nullable() }),
]);

export const SubmitPlan = z.object({
  type: z.enum(["plan", "look", "clarify", "unsupported", "answer", "search_tools"]),
  steps: z.array(Step).nullable(),
  question: z.string().nullable(),
  options: z.array(z.string()).nullable(),
  reason: z.string().nullable(),
  alternatives: z.array(z.string()).nullable(),
  query: z.string().nullable(),
  text: z.string().nullable(),
});
export type SubmitPlan = z.infer<typeof SubmitPlan>;
export type Step = z.infer<typeof Step>;

/** Parses every argsJson/whereJson string; returns the ones that aren't JSON objects. */
export function badArgs(plan: SubmitPlan): { path: string; value: string }[] {
  const bad: { path: string; value: string }[] = [];
  const check = (path: string, s: string | null) => {
    if (s === null) return;
    try {
      const v = JSON.parse(s);
      if (typeof v !== "object" || v === null || Array.isArray(v)) bad.push({ path, value: s });
    } catch {
      bad.push({ path, value: s });
    }
  };
  for (const s of plan.steps ?? []) {
    if (s.kind === "action") check(`${s.id}.argsJson`, s.argsJson);
    if (s.kind === "filter") check(`${s.id}.whereJson`, s.whereJson);
    if (s.kind === "forEach") {
      s.do.forEach((c, i) => check(`${s.id}.do[${i}].argsJson`, c.argsJson));
    }
  }
  return bad;
}
