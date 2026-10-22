import { z } from "zod";
import type { ENTITY_TYPES } from "../retrieval/cards.js";

// Record ids. Each carries the record type it points at as "x-entity" in the JSON Schema, so an action card
// reads `ownerId: user id`, and compile can check that a $ref holds the kind of id an arg takes.

/** A record type the catalog knows (see ENTITY_TYPES). */
export type Entity = (typeof ENTITY_TYPES)[number];

export const idOf = (entity: Entity) => z.string().meta({ "x-entity": entity });
