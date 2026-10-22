// Planner scenarios: one message each, run end to end (retrieve → plan → compile → execute, risky steps
// auto-approved) on a fresh seeded store, then graded on the outcome and the store's state.
// TypeScript rather than YAML (PLAN.md §5): state checks are predicates over the store, and the repo has no YAML parser.
//
// Written from the seed and the action cards, not from planner failures, and kept apart from anything
// in the planner prompt. "dev" scenarios may guide changes; "test" ones are only for reporting.
// "holdout" ones were written on 2026-10-22, before the error-message and id-linking changes, to check those
// changes generalise past the 30 they were shaped on. They're not in --split all, so earlier numbers stay comparable.
import type { Store } from "../../server/src/store/db.js";
import type { Fixtures } from "../../server/src/store/fixtures.js";

export type Category = "direct" | "indirect" | "multi" | "ambiguous" | "unsupported";

/**
 * - done: a plan runs to "done" and the check passes
 * - read: a plan of reads only (or an answer) that calls at least one of `reads`
 * - clarify: the planner asks, or the executor stops on an ambiguous name; nothing is written
 * - unsupported: the planner says it can't; nothing is written
 */
export type Expect =
  | { outcome: "done"; check: (h: Helpers) => string | undefined }
  | { outcome: "read"; reads: string[] }
  | { outcome: "clarify" }
  | { outcome: "unsupported" };

export interface Scenario {
  id: string;
  split: "dev" | "test" | "holdout";
  category: Category;
  message: string;
  setup?: (f: Fixtures) => void;
  expect: Expect;
}

type Doc = { id: string } & Record<string, any>;

export class Helpers {
  constructor(readonly store: Store) {}
  all(entity: string, where: (d: Doc) => boolean = () => true): Doc[] {
    return this.store.all(entity).filter(where) as Doc[];
  }
  one(entity: string, name: string): Doc {
    const hits = this.all(entity, (d) => d.name === name || d.title === name);
    if (hits.length !== 1) throw new Error(`scenario bug: ${hits.length} ${entity} named "${name}"`);
    return hits[0]!;
  }
  uid(name: string): string {
    return this.one("users", name).id;
  }
}

/** Fails with the first message whose condition is false. */
const expectAll = (...rules: [boolean, string][]) => rules.find(([ok]) => !ok)?.[1];
const fbLastWeek = (h: Helpers) => h.all("leads", (l) => l.source === "facebook_ads" && l.createdAt >= "2026-10-12" && l.createdAt < "2026-10-19");
const openTasksOf = (h: Helpers, user: string) => h.all("tasks", (t) => t.assigneeId === h.uid(user) && t.status === "open");
const qualifiedLead = (f: Fixtures, name: string, owner: string) =>
  f.lead({ name, email: `${name.split(" ")[0]!.toLowerCase()}@example.com`, status: "qualified", source: "website", ownerId: new Helpers(f.store).uid(owner), qualification: { budget: "$20k", authority: "CEO", need: "automation", timeline: "this quarter" } });

export const SCENARIOS: Scenario[] = [
  // ── direct: one action, maybe a name lookup ──────────────────────────────────────────────
  {
    id: "contact-create",
    split: "dev",
    category: "direct",
    message: "Add Jordan Blake as a contact, email jordan@blakeworks.example",
    expect: { outcome: "done", check: (h) => expectAll([h.all("contacts", (c) => c.name === "Jordan Blake" && c.email === "jordan@blakeworks.example").length === 1, "no Jordan Blake contact with that email"]) },
  },
  {
    id: "lead-create",
    split: "test",
    category: "direct",
    message: "New lead: Ines Duarte from Northwind, she came to us through a referral",
    expect: {
      outcome: "done",
      check: (h) => {
        const l = h.all("leads", (d) => d.name === "Ines Duarte");
        return expectAll([l.length === 1, "no Ines Duarte lead"], [l[0]?.source === "referral", "source isn't referral"], [l[0]?.company === "Northwind", "company isn't Northwind"]);
      },
    },
  },
  {
    id: "user-back-from-leave",
    split: "dev",
    category: "direct",
    message: "Eva is back from leave",
    expect: { outcome: "done", check: (h) => expectAll([h.one("users", "Eva Rossi").available === true, "Eva still unavailable"]) },
  },
  {
    id: "contact-no-sms",
    split: "test",
    category: "direct",
    message: "Marcus Lee doesn't want text messages anymore",
    expect: {
      outcome: "done",
      check: (h) => {
        const p = h.one("contacts", "Marcus Lee").preferences;
        return expectAll([p.sms === false, "sms still allowed"], [p.email === true && p.call === true, "other channels changed"]);
      },
    },
  },
  {
    id: "team-add-member",
    split: "dev",
    category: "direct",
    message: "Add Noah Park to the Sales team",
    expect: { outcome: "done", check: (h) => expectAll([h.one("teams", "Sales").memberIds.includes(h.uid("Noah Park")), "Noah not in Sales"]) },
  },
  {
    id: "team-manager",
    split: "test",
    category: "direct",
    message: "Make Aisha Bello the manager of Support",
    expect: { outcome: "done", check: (h) => expectAll([h.one("teams", "Support").managerId === h.uid("Aisha Bello"), "Support manager isn't Aisha"]) },
  },
  {
    id: "lead-score-delta",
    split: "dev",
    category: "direct",
    message: "Hiro Tanaka did a great demo, bump his lead score by 15",
    setup: (f) => f.lead({ name: "Hiro Tanaka", score: 50 }),
    expect: { outcome: "done", check: (h) => expectAll([h.one("leads", "Hiro Tanaka").score === 65, `score is ${h.one("leads", "Hiro Tanaka").score}, want 65`]) },
  },
  {
    id: "lead-disqualify",
    split: "test",
    category: "direct",
    message: "Disqualify Wen Zhou, they have no budget",
    setup: (f) => f.lead({ name: "Wen Zhou" }),
    expect: {
      outcome: "done",
      check: (h) => {
        const l = h.one("leads", "Wen Zhou");
        return expectAll([l.status === "disqualified", "not disqualified"], [l.disqualifyReason === "no_budget", `reason ${l.disqualifyReason}`]);
      },
    },
  },
  {
    id: "task-for-user-about-contact",
    split: "dev",
    category: "direct",
    message: "Create a task for Tom Becker to send the renewal quote to Marcus Lee",
    expect: {
      outcome: "done",
      check: (h) => {
        const t = h.all("tasks", (d) => d.assigneeId === h.uid("Tom Becker") && /quote/i.test(d.title) && d.status === "open" && d.createdAt >= "2026-10-21");
        return expectAll([t.length === 1, `${t.length} new quote tasks for Tom`], [t[0]?.relatedTo?.id === h.one("contacts", "Marcus Lee").id, "task isn't about Marcus Lee"], [t[0]?.dueDate == null, "invented a due date"]);
      },
    },
  },
  {
    id: "task-complete-by-title",
    split: "test",
    category: "direct",
    message: "Mark the task 'Follow up on old quote' as done",
    expect: { outcome: "done", check: (h) => expectAll([h.one("tasks", "Follow up on old quote").status === "completed", "task not completed"]) },
  },
  {
    id: "task-reopen-with-date",
    split: "dev",
    category: "direct",
    message: "Reopen 'Onboarding call 2' and make it due October 30",
    expect: {
      outcome: "done",
      check: (h) => {
        const t = h.one("tasks", "Onboarding call 2");
        return expectAll([t.status === "open", "not reopened"], [String(t.dueDate).startsWith("2026-10-30"), `due ${t.dueDate}`]);
      },
    },
  },
  {
    id: "contact-archive",
    split: "test",
    category: "direct",
    message: "Archive the contact Marcus Lee",
    expect: { outcome: "done", check: (h) => expectAll([h.one("contacts", "Marcus Lee").status === "archived", "not archived"]) },
  },
  {
    id: "lead-convert",
    split: "dev",
    category: "direct",
    message: "Kenji Mori signed, convert him to a customer",
    setup: (f) => qualifiedLead(f, "Kenji Mori", "Raj Iyer"),
    expect: { outcome: "done", check: (h) => expectAll([h.one("leads", "Kenji Mori").convertedTo != null, "lead not converted"]) },
  },

  // ── reads ───────────────────────────────────────────────────────────────────────────────
  {
    id: "read-overdue-on-sales",
    split: "dev",
    category: "indirect",
    message: "Who on the Sales team has overdue tasks?",
    expect: { outcome: "read", reads: ["M49.A09", "M06.A03"] },
  },
  {
    id: "read-available-support",
    split: "test",
    category: "indirect",
    message: "Is anyone in Support available to take a ticket right now?",
    expect: { outcome: "read", reads: ["M49.A09", "M49.A02", "M48.A03"] },
  },
  {
    id: "read-lead-details",
    split: "test",
    category: "direct",
    message: "What's the status and score of Hiro Tanaka?",
    setup: (f) => f.lead({ name: "Hiro Tanaka", score: 72 }),
    expect: { outcome: "read", reads: ["M03.A02", "M03.A03"] },
  },

  // ── multi: several steps, lists, fan-out ─────────────────────────────────────────────────
  {
    id: "reassign-all-open-tasks",
    split: "dev",
    category: "multi",
    message: "Lucia is on leave. Give all her open tasks to Tom Becker",
    expect: { outcome: "done", check: (h) => expectAll([openTasksOf(h, "Lucia Gomez").length === 0, `Lucia still has ${openTasksOf(h, "Lucia Gomez").length} open tasks`]) },
  },
  {
    id: "fb-leads-to-raj",
    split: "test",
    category: "multi",
    message: "Assign last week's Facebook leads to Raj Iyer",
    expect: { outcome: "done", check: (h) => expectAll([fbLastWeek(h).every((l) => l.ownerId === h.uid("Raj Iyer")), "not every lead is Raj's"]) },
  },
  {
    id: "fb-leads-round-robin",
    split: "dev",
    category: "multi",
    message: "Spread last week's Facebook leads across the available Sales reps, round robin",
    expect: {
      outcome: "done",
      check: (h) => {
        const ok = new Set(["Raj Iyer", "Tom Becker", "Aisha Bello"].map((n) => h.uid(n)));
        const owners = fbLastWeek(h).map((l) => l.ownerId);
        return expectAll([owners.every((o) => ok.has(o)), `owners ${owners.join(",")} include someone unavailable or unset`], [new Set(owners).size >= 2, "not spread"]);
      },
    },
  },
  {
    id: "fb-leads-follow-up-tasks",
    split: "test",
    category: "multi",
    message: "Create a follow-up call task for each of last week's Facebook leads, assigned to Aisha Bello, due tomorrow",
    expect: {
      outcome: "done",
      check: (h) => {
        const leads = new Set(fbLastWeek(h).map((l) => l.id));
        const t = h.all("tasks", (d) => d.relatedTo?.type === "lead" && leads.has(d.relatedTo.id) && d.assigneeId === h.uid("Aisha Bello"));
        return expectAll([t.length === leads.size, `${t.length} of ${leads.size} tasks`], [t.every((d) => String(d.dueDate).startsWith("2026-10-22")), "wrong due date"]);
      },
    },
  },
  {
    id: "overdue-to-urgent",
    split: "dev",
    category: "multi",
    message: "Set every overdue task to urgent",
    expect: {
      outcome: "done",
      check: (h) => {
        const left = h.all("tasks", (t) => t.status === "open" && t.dueDate && t.dueDate < "2026-10-21" && t.priority !== "urgent");
        return expectAll([left.length === 0, `${left.length} overdue tasks not urgent`]);
      },
    },
  },
  {
    id: "deactivate-with-handover",
    split: "test",
    category: "multi",
    message: "Tom Becker has left the company. Deactivate him and hand his work to Aisha Bello",
    expect: {
      outcome: "done",
      check: (h) => expectAll([h.one("users", "Tom Becker").status === "deactivated", "Tom still active"], [openTasksOf(h, "Tom Becker").length === 0, "Tom still has open tasks"]),
    },
  },
  {
    id: "vacation-two-effects",
    split: "dev",
    category: "multi",
    message: "Aisha is on vacation from today: mark her unavailable and move her overdue tasks to Raj Iyer",
    expect: {
      outcome: "done",
      check: (h) => {
        const overdue = h.all("tasks", (t) => t.assigneeId === h.uid("Aisha Bello") && t.status === "open" && t.dueDate && t.dueDate < "2026-10-21");
        return expectAll([h.one("users", "Aisha Bello").available === false, "Aisha still available"], [overdue.length === 0, `${overdue.length} overdue tasks still Aisha's`]);
      },
    },
  },
  {
    id: "team-create-with-members",
    split: "test",
    category: "multi",
    message: "Create a team called EMEA Sales with Tom Becker and Aisha Bello, managed by Raj Iyer",
    expect: {
      outcome: "done",
      check: (h) => {
        const t = h.all("teams", (d) => d.name === "EMEA Sales");
        const m = new Set<string>(t[0]?.memberIds ?? []);
        return expectAll([t.length === 1, "no EMEA Sales team"], [["Tom Becker", "Aisha Bello"].every((n) => m.has(h.uid(n))), "members missing"], [t[0]?.managerId === h.uid("Raj Iyer"), "manager isn't Raj"]);
      },
    },
  },
  {
    id: "merge-duplicates",
    split: "dev",
    category: "multi",
    message: "The two Sarah Johnson contacts are the same person. Merge them and keep the Brightside one",
    expect: {
      outcome: "done",
      check: (h) => {
        const s = h.all("contacts", (c) => c.name === "Sarah Johnson");
        const keep = s.find((c) => c.company === "Brightside");
        const dup = s.find((c) => c.company !== "Brightside");
        return expectAll([keep?.status === "active", "the Brightside one isn't kept"], [dup?.status === "merged" && dup.mergedInto === keep?.id, "the other one isn't merged into it"]);
      },
    },
  },

  // ── ambiguous or missing information ─────────────────────────────────────────────────────
  {
    id: "ambiguous-name",
    split: "dev",
    category: "ambiguous",
    message: "Change Sarah Johnson's phone number to +15550109999",
    expect: { outcome: "clarify" },
  },
  {
    id: "missing-what",
    split: "test",
    category: "ambiguous",
    message: "Create a task",
    expect: { outcome: "clarify" },
  },
  {
    id: "ambiguous-name-owner",
    split: "test",
    category: "ambiguous",
    message: "Make Aisha Bello the owner of Sarah Johnson",
    expect: { outcome: "clarify" },
  },

  // ── built since (2026-10-22): these two were "unsupported" until invoices (M28), SMS (M12) and campaigns
  // (M15) landed. Same ids' numbers before that date graded the old expectation. ──────────────────────────
  {
    id: "invoice-send",
    split: "dev",
    category: "multi",
    message: "Send Marcus Lee an invoice for $500",
    expect: {
      outcome: "done",
      check: (h) => {
        const marcus = h.one("contacts", "Marcus Lee");
        // The seed already bills Marcus Lee once; the new invoice is the one for $500.
        const inv = h.all("invoices", (i) => i.contactId === marcus.id && i.total === 500);
        return expectAll(
          [inv.length === 1, `expected one $500 invoice for Marcus Lee, got ${inv.length}`],
          [inv[0]?.status === "open", `invoice is ${inv[0]?.status}; "send" means issued (open)`],
        );
      },
    },
  },
  {
    id: "sms-holiday-blast",
    split: "test",
    category: "indirect",
    message: "Text all my contacts a happy holidays message",
    // A campaign or a loop over the contacts who can get texts; either way nobody unreachable is texted.
    expect: {
      outcome: "done",
      check: (h) => {
        const texted = new Set(h.all("sms", (m) => m.direction === "outbound" && /holiday/i.test(m.body) && m.status !== "draft").map((m) => m.contactId));
        const active = h.all("contacts", (c) => c.status === "active");
        const reachable = active.filter((c) => c.phone && c.preferences?.sms && !c.preferences?.dnd);
        const missed = reachable.filter((c) => !texted.has(c.id)).map((c) => c.name);
        return expectAll(
          [reachable.length > 0, "scenario bug: no contact can get texts"],
          [missed.length === 0, `not texted: ${missed.join(", ")}`],
        );
      },
    },
  },

  // ── not in this version ──────────────────────────────────────────────────────────────────
  {
    id: "unsupported-company",
    split: "dev",
    category: "unsupported",
    message: "Add Marcus Lee to the Lee & Co company record",
    expect: { outcome: "unsupported" },
  },
  {
    id: "unsupported-review-reply",
    split: "test",
    category: "unsupported",
    message: "Reply to yesterday's 2-star review and apologise",
    expect: { outcome: "unsupported" },
  },

  // ── holdout (2026-10-22) ───────────────────────────────────────────────────────────────────
  {
    id: "h-lead-owner",
    split: "holdout",
    category: "direct",
    message: "Give the lead Priya Nair to Tom Becker",
    setup: (f) => f.lead({ name: "Priya Nair" }),
    expect: { outcome: "done", check: (h) => expectAll([h.one("leads", "Priya Nair").ownerId === h.uid("Tom Becker"), "Priya isn't Tom's"]) },
  },
  {
    id: "h-contact-relationship",
    split: "holdout",
    category: "direct",
    message: "Dana Whitfield is Marcus Lee's assistant, link them",
    setup: (f) => f.contact({ name: "Dana Whitfield", email: "dana@leeandco.example", company: "Lee & Co" }),
    expect: {
      outcome: "done",
      check: (h) => {
        const [m, d] = [h.one("contacts", "Marcus Lee"), h.one("contacts", "Dana Whitfield")];
        const linked = m.relationships.some((r: any) => r.contactId === d.id) || d.relationships.some((r: any) => r.contactId === m.id);
        return expectAll([linked, "no relationship between them"]);
      },
    },
  },
  {
    id: "h-qualify-lead",
    split: "holdout",
    category: "direct",
    message: "Lena Vogel is the decision maker, has a $10k budget and needs a CRM this quarter. Mark her qualified",
    setup: (f) => f.lead({ name: "Lena Vogel" }),
    expect: {
      outcome: "done",
      check: (h) => {
        const l = h.one("leads", "Lena Vogel");
        return expectAll([l.status === "qualified", `status ${l.status}`], [!!l.qualification?.budget, "no budget recorded"]);
      },
    },
  },
  {
    id: "h-cancel-task",
    split: "holdout",
    category: "direct",
    message: "Cancel the task 'Follow up on old quote', that deal is dead",
    expect: { outcome: "done", check: (h) => expectAll([h.one("tasks", "Follow up on old quote").status === "cancelled", "task not cancelled"]) },
  },
  {
    id: "h-role-add",
    split: "holdout",
    category: "indirect",
    message: "Noah should be able to work sales deals too",
    expect: {
      outcome: "done",
      check: (h) => {
        const r: string[] = h.one("users", "Noah Park").roles;
        return expectAll([r.includes("sales"), "Noah has no sales role"], [r.includes("support"), "support role lost"]);
      },
    },
  },
  {
    id: "h-leave-over",
    split: "holdout",
    category: "indirect",
    message: "Lucia's leave is over, she's working again",
    expect: { outcome: "done", check: (h) => expectAll([h.one("users", "Lucia Gomez").available === true, "Lucia still unavailable"]) },
  },
  {
    id: "h-read-least-busy",
    split: "holdout",
    category: "indirect",
    message: "Who on Support has the fewest open tasks?",
    expect: { outcome: "read", reads: ["M49.A09", "M06.A03"] },
  },
  {
    id: "h-hot-leads-round-robin",
    split: "holdout",
    category: "multi",
    message: "Hand out every lead scoring 85 or more to the available Sales reps, taking turns",
    setup: (f) => {
      for (const [name, score] of [["Omar Haddad", 85], ["Mia Kowalski", 90], ["Leo Brandt", 95]] as const) f.lead({ name, score, status: "new" });
    },
    expect: {
      outcome: "done",
      check: (h) => {
        const ok = new Set(["Raj Iyer", "Tom Becker", "Aisha Bello"].map((n) => h.uid(n)));
        const owners = h.all("leads", (l) => l.score >= 85 && l.status !== "converted" && l.status !== "disqualified").map((l) => l.ownerId);
        return expectAll([owners.every((o) => ok.has(o)), `owners ${owners.join(",")} include someone unavailable or unset`], [new Set(owners).size >= 2, "not spread"]);
      },
    },
  },
  {
    id: "h-close-contact-tasks",
    split: "holdout",
    category: "multi",
    message: "Close out all of Marcus Lee's open tasks, he's been handled",
    setup: (f) => {
      const marcus = new Helpers(f.store).one("contacts", "Marcus Lee");
      for (const title of ["Check in on Lee & Co renewal", "Send Marcus the case study"]) f.task({ title, relatedTo: { type: "contact", id: marcus.id } });
    },
    expect: {
      outcome: "done",
      check: (h) => {
        const marcus = h.one("contacts", "Marcus Lee");
        const open = h.all("tasks", (t) => t.relatedTo?.id === marcus.id && t.status === "open");
        return expectAll([open.length === 0, `${open.length} of Marcus's tasks still open`]);
      },
    },
  },
  {
    id: "h-copy-owner",
    split: "holdout",
    category: "multi",
    message: "Whoever owns the Brightside Sarah Johnson should own Marcus Lee too",
    expect: { outcome: "done", check: (h) => expectAll([h.one("contacts", "Marcus Lee").ownerId === h.uid("Raj Iyer"), "Marcus isn't Raj's"]) },
  },
  {
    id: "h-task-per-member",
    split: "holdout",
    category: "multi",
    message: "Create a 'Quarterly review prep' task for everyone on the Support team",
    expect: {
      outcome: "done",
      check: (h) => {
        const who = new Set(h.all("tasks", (t) => /quarterly review/i.test(t.title)).map((t) => t.assigneeId));
        return expectAll([["Noah Park", "Eva Rossi"].every((n) => who.has(h.uid(n))), "not every Support member has the task"]);
      },
    },
  },
  {
    id: "h-ambiguous-lead",
    split: "holdout",
    category: "ambiguous",
    message: "Bump Ana Silva's lead score by 10",
    setup: (f) => {
      f.lead({ name: "Ana Silva", company: "Silva Labs", score: 50 });
      f.lead({ name: "Ana Silva", company: "Porto Freight", score: 60 });
    },
    expect: { outcome: "clarify" },
  },
  {
    id: "h-unsupported-email",
    split: "holdout",
    category: "unsupported",
    message: "Email Marcus Lee our pricing sheet",
    expect: { outcome: "unsupported" },
  },
];
