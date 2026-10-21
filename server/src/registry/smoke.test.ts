import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { z } from "zod";
import { entityOf } from "../core/refs.js";
import { call, failure, registry } from "../testkit.js";
import { card } from "./card.js";
import type { JsonSchema } from "./registry.js";
import { world } from "../store/world.js";

// Every registered action, twice: its example must succeed, and two broken versions of it must fail
// with the right code (a made-up param → INVALID; an unknown id in a required id field → NOT_FOUND).

const V1_MODULES = ["M01", "M03", "M04", "M06", "M07", "M08", "M11", "M12", "M13", "M15", "M21", "M28", "M29", "M48", "M49"];
const reg = await registry();

test("v1 modules have all 10 actions", () => {
  for (const m of V1_MODULES) assert.equal(reg.list().filter((a) => a.moduleId === m).length, 10, m);
});

test("every record-id arg names its record type, and the card shows it", () => {
  // relatedId per relatedType; recordId per recordType (a note's or tag's record); an attendee of any kind.
  const POLYMORPHIC = new Set(["relatedId", "recordId", "attendeeId"]);
  for (const a of reg.list()) {
    for (const [k, v] of Object.entries((a.inputSchema.properties ?? {}) as Record<string, JsonSchema>)) {
      if (/(^id|Ids?)$/.test(k) && !POLYMORPHIC.has(k)) assert.ok(entityOf(v), `${a.id} ${k} has no record type (use idOf)`);
    }
  }
  assert.match(card(reg.get("M01.A07")!), /args \{ contactId: contact id, ownerId: user id \}/);
});

for (const action of reg.list()) {
  describe(`${action.id} ${action.name}`, () => {
    test("example succeeds", () => {
      const w = world();
      const args = action.example(w.f) as Record<string, unknown>;
      const before = w.store.audit().length;
      call(reg, w, action.id, args);
      assert.equal(w.store.audit().length - before, action.risk === "read" ? 0 : 1, "writes are audited, reads aren't");
    });

    test("made-up param is INVALID", () => {
      const w = world();
      const args = { ...(action.example(w.f) as Record<string, unknown>), madeUpParam: 1 };
      assert.equal(failure(() => call(reg, w, action.id, args)).code, "INVALID");
    });

    const shape = (action.input as z.ZodObject).shape;
    const idKey = Object.keys(shape).find((k) => /Id$/.test(k) && !shape[k]!.safeParse(undefined).success);
    if (idKey) {
      test(`unknown ${idKey} is NOT_FOUND`, () => {
        const w = world();
        const args = action.example(w.f) as Record<string, unknown>;
        const unknown = String(args[idKey]).replace(/_\d+$/, "_99999");
        const err = failure(() => call(reg, w, action.id, { ...args, [idKey]: unknown }));
        assert.equal(err.code, "NOT_FOUND", err.message);
      });
    }
  });
}
