import { SYSTEM, userBlock } from "../../planner/prompt.js";
import { submitPlanSchema } from "../../planner/submit-plan.js";
import { loadRegistry } from "../../registry/registry.js";
import { frozenClock } from "../../store/clock.js";
import { MODEL, type ApiRequest } from "./runtime.js";

export async function fixture(): Promise<ApiRequest> {
  const registry = await loadRegistry();
  return {
    model: MODEL, temperature: 0,
    messages: [
      { role: "system", content: SYSTEM },
      { role: "user", content: userBlock({ clock: frozenClock(), actions: registry.list(), resolvable: registry.resolverEntities(), message: "create a task" }) },
    ],
    response_format: { type: "json_schema", json_schema: { name: "submit_plan", strict: true, schema: submitPlanSchema(registry.resolverEntities()) } },
  };
}
