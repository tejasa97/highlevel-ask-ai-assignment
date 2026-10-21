import { z } from "zod";

// Record ids. Each carries the record type it points at as "x-entity" in the JSON Schema, so an action card
// reads `ownerId: user id`, and compile can check that a $ref holds the kind of id an arg takes.

export type Entity = "contact" | "lead" | "opportunity" | "pipeline" | "stage" | "task" | "team" | "user" | "campaign";

export const idOf = (entity: Entity) => z.string().meta({ "x-entity": entity });
