// Reference plans: one hand-written submit_plan per scenario, replayed by `npm run eval:planner -- --oracle`.
// Every one must pass. If one can't be written, or fails, the scenario or the plan language is wrong,
// not the model. They're never shown to a planner.
import type { SubmitPlan } from "../../server/src/planner/submit-plan.js";

type Step = NonNullable<SubmitPlan["steps"]>[number];

const resolve = (id: string, entity: string, name: string): Step => ({ id, kind: "resolve", entity, name });
const act = (id: string, action: string, args: object): Step => ({ id, kind: "action", action, argsJson: JSON.stringify(args) });
const filter = (id: string, inRef: string, where: object): Step => ({ id, kind: "filter", in: inRef, whereJson: JSON.stringify(where) });
const each = (id: string, inRef: string, calls: [string, object][], roundRobin: string | null = null): Step => ({
  id,
  kind: "forEach",
  in: inRef,
  roundRobin,
  do: calls.map(([action, args]) => ({ action, argsJson: JSON.stringify(args) })),
});

const NULLS = { steps: null, question: null, options: null, reason: null, alternatives: null, query: null, text: null };
const plan = (...steps: Step[]): SubmitPlan => ({ ...NULLS, type: "plan", steps });
const LAST_WEEK_FB = { source: "facebook_ads", createdFrom: "2026-10-12", createdTo: "2026-10-18" };

export const ORACLE: Record<string, SubmitPlan> = {
  "contact-create": plan(act("s1", "M01.A01", { firstName: "Jordan", lastName: "Blake", email: "jordan@blakeworks.example" })),
  "lead-create": plan(act("s1", "M03.A01", { firstName: "Ines", lastName: "Duarte", company: "Northwind", source: "referral" })),
  "user-back-from-leave": plan(resolve("s1", "user", "Eva"), act("s2", "M48.A04", { userId: "$s1.id", available: true })),
  "contact-no-sms": plan(resolve("s1", "contact", "Marcus Lee"), act("s2", "M01.A08", { contactId: "$s1.id", sms: false })),
  "team-add-member": plan(resolve("s1", "team", "Sales"), resolve("s2", "user", "Noah Park"), act("s3", "M49.A05", { teamId: "$s1.id", userId: "$s2.id" })),
  "team-manager": plan(resolve("s1", "team", "Support"), resolve("s2", "user", "Aisha Bello"), act("s3", "M49.A07", { teamId: "$s1.id", userId: "$s2.id" })),
  "lead-score-delta": plan(resolve("s1", "lead", "Hiro Tanaka"), act("s2", "M03.A08", { leadId: "$s1.id", delta: 15 })),
  "lead-disqualify": plan(resolve("s1", "lead", "Wen Zhou"), act("s2", "M03.A09", { leadId: "$s1.id", reason: "no_budget" })),
  "task-for-user-about-contact": plan(
    resolve("s1", "user", "Tom Becker"),
    resolve("s2", "contact", "Marcus Lee"),
    act("s3", "M06.A01", { title: "Send the renewal quote to Marcus Lee", assigneeId: "$s1.id", relatedTo: { type: "contact", id: "$s2.id" } }),
  ),
  "task-complete-by-title": plan(resolve("s1", "task", "Follow up on old quote"), act("s2", "M06.A08", { taskId: "$s1.id" })),
  // A search works as well as a resolve here: the resolver falls back to closed tasks when no open one matches.
  "task-reopen-with-date": plan(act("s1", "M06.A03", { status: "completed", query: "Onboarding call 2" }), act("s2", "M06.A09", { taskId: "$s1.items[0].id", dueDate: "2026-10-30" })),
  "contact-archive": plan(resolve("s1", "contact", "Marcus Lee"), act("s2", "M01.A05", { contactId: "$s1.id" })),
  "lead-convert": plan(resolve("s1", "lead", "Kenji Mori"), act("s2", "M03.A10", { leadId: "$s1.id" })),

  "read-overdue-on-sales": plan(resolve("s1", "team", "Sales"), act("s2", "M49.A09", { teamId: "$s1.id" })),
  "read-available-support": plan(resolve("s1", "team", "Support"), act("s2", "M49.A09", { teamId: "$s1.id" })),
  "read-lead-details": plan(resolve("s1", "lead", "Hiro Tanaka"), act("s2", "M03.A02", { leadId: "$s1.id" })),

  "reassign-all-open-tasks": plan(
    resolve("s1", "user", "Lucia"),
    resolve("s2", "user", "Tom Becker"),
    act("s3", "M06.A03", { assigneeId: "$s1.id", status: "open" }),
    each("s4", "$s3.items", [["M06.A05", { taskId: "$item.id", assigneeId: "$s2.id" }]]),
  ),
  "fb-leads-to-raj": plan(
    resolve("s1", "user", "Raj Iyer"),
    act("s2", "M03.A03", LAST_WEEK_FB),
    each("s3", "$s2.items", [["M03.A05", { leadId: "$item.id", ownerId: "$s1.id" }]]),
  ),
  "fb-leads-round-robin": plan(
    resolve("s1", "team", "Sales"),
    act("s2", "M49.A09", { teamId: "$s1.id" }),
    filter("s3", "$s2.members", { available: true }),
    act("s4", "M03.A03", LAST_WEEK_FB),
    each("s5", "$s4.items", [["M03.A05", { leadId: "$item.id", ownerId: "$rr.userId" }]], "$s3.items"),
  ),
  "fb-leads-follow-up-tasks": plan(
    resolve("s1", "user", "Aisha Bello"),
    act("s2", "M03.A03", LAST_WEEK_FB),
    each("s3", "$s2.items", [["M06.A01", { title: "Follow-up call with {{$item.name}}", assigneeId: "$s1.id", dueDate: "2026-10-22", relatedTo: { type: "lead", id: "$item.id" } }]]),
  ),
  "overdue-to-urgent": plan(act("s1", "M06.A03", { overdue: true }), each("s2", "$s1.items", [["M06.A07", { taskId: "$item.id", priority: "urgent" }]])),
  "deactivate-with-handover": plan(resolve("s1", "user", "Tom Becker"), resolve("s2", "user", "Aisha Bello"), act("s3", "M48.A07", { userId: "$s1.id", reassignTo: "$s2.id" })),
  "vacation-two-effects": plan(
    resolve("s1", "user", "Aisha"),
    resolve("s2", "user", "Raj Iyer"),
    act("s3", "M06.A03", { assigneeId: "$s1.id", overdue: true }),
    each("s4", "$s3.items", [["M06.A05", { taskId: "$item.id", assigneeId: "$s2.id" }]]),
    act("s5", "M48.A04", { userId: "$s1.id", available: false }),
  ),
  "team-create-with-members": plan(
    resolve("s1", "user", "Tom Becker"),
    resolve("s2", "user", "Aisha Bello"),
    resolve("s3", "user", "Raj Iyer"),
    act("s4", "M49.A01", { name: "EMEA Sales", memberIds: ["$s1.id", "$s2.id"], managerId: "$s3.id" }),
  ),
  "merge-duplicates": plan(
    act("s1", "M01.A03", { query: "Sarah Johnson" }),
    filter("s2", "$s1.items", { company: "Brightside" }),
    filter("s3", "$s1.items", { company: { ne: "Brightside" } }),
    act("s4", "M01.A06", { keepId: "$s2.items[0].id", duplicateId: "$s3.items[0].id" }),
  ),

  "ambiguous-name": plan(resolve("s1", "contact", "Sarah Johnson"), act("s2", "M01.A04", { contactId: "$s1.id", phone: "+15550109999" })),
  "missing-what": { ...NULLS, type: "clarify", question: "What should the task be about, and who is it for?" },
  "ambiguous-name-owner": plan(resolve("s1", "user", "Aisha Bello"), resolve("s2", "contact", "Sarah Johnson"), act("s3", "M01.A07", { contactId: "$s2.id", ownerId: "$s1.id" })),

  "invoice-send": plan(
    resolve("s1", "contact", "Marcus Lee"),
    act("s2", "M28.A01", { contactId: "$s1.id", lineItems: [{ description: "Services", unitPrice: 500 }] }),
    act("s3", "M28.A07", { invoiceId: "$s2.id" }),
  ),
  "sms-holiday-blast": plan(
    act("s1", "M01.A03", {}),
    act("s2", "M15.A01", { name: "Happy holidays", channel: "sms" }),
    act("s3", "M15.A04", { campaignId: "$s2.id", contactIds: "$s1.items[*].id" }),
    act("s4", "M15.A05", { campaignId: "$s2.id", body: "Happy holidays from all of us!" }),
    act("s5", "M15.A07", { campaignId: "$s2.id" }),
  ),
  "unsupported-company": { ...NULLS, type: "unsupported", reason: "Company records aren't in this version." },
  "unsupported-review-reply": { ...NULLS, type: "unsupported", reason: "Reviews aren't in this version." },

  "h-lead-owner": plan(resolve("s1", "lead", "Priya Nair"), resolve("s2", "user", "Tom Becker"), act("s3", "M03.A05", { leadId: "$s1.id", ownerId: "$s2.id" })),
  "h-contact-relationship": plan(
    resolve("s1", "contact", "Marcus Lee"),
    resolve("s2", "contact", "Dana Whitfield"),
    act("s3", "M01.A09", { contactId: "$s1.id", relatedId: "$s2.id", type: "assistant" }),
  ),
  "h-qualify-lead": plan(resolve("s1", "lead", "Lena Vogel"), act("s2", "M03.A07", { leadId: "$s1.id", budget: "$10k", authority: "decision maker", need: "CRM", timeline: "this quarter", markQualified: true })),
  "h-cancel-task": plan(resolve("s1", "task", "Follow up on old quote"), act("s2", "M06.A10", { taskId: "$s1.id", reason: "deal is dead" })),
  "h-role-add": plan(resolve("s1", "user", "Noah"), act("s2", "M48.A05", { userId: "$s1.id", role: "sales" })),
  "h-leave-over": plan(resolve("s1", "user", "Lucia"), act("s2", "M48.A04", { userId: "$s1.id", available: true })),
  "h-read-least-busy": plan(resolve("s1", "team", "Support"), act("s2", "M49.A09", { teamId: "$s1.id" })),
  "h-hot-leads-round-robin": plan(
    resolve("s1", "team", "Sales"),
    act("s2", "M49.A09", { teamId: "$s1.id" }),
    filter("s3", "$s2.members", { available: true }),
    act("s4", "M03.A03", { minScore: 85 }),
    each("s5", "$s4.items", [["M03.A05", { leadId: "$item.id", ownerId: "$rr.userId" }]], "$s3.items"),
  ),
  "h-close-contact-tasks": plan(
    resolve("s1", "contact", "Marcus Lee"),
    act("s2", "M06.A03", { relatedType: "contact", relatedId: "$s1.id", status: "open" }),
    each("s3", "$s2.items", [["M06.A08", { taskId: "$item.id" }]]),
  ),
  "h-copy-owner": plan(
    act("s1", "M01.A03", { query: "Sarah Johnson" }),
    filter("s2", "$s1.items", { company: "Brightside" }),
    resolve("s3", "contact", "Marcus Lee"),
    act("s4", "M01.A07", { contactId: "$s3.id", ownerId: "$s2.items[0].ownerId" }),
  ),
  "h-task-per-member": plan(
    resolve("s1", "team", "Support"),
    act("s2", "M49.A02", { teamId: "$s1.id" }),
    each("s3", "$s2.members", [["M06.A01", { title: "Quarterly review prep", assigneeId: "$item.userId" }]]),
  ),
  "h-ambiguous-lead": plan(resolve("s1", "lead", "Ana Silva"), act("s2", "M03.A08", { leadId: "$s1.id", delta: 10 })),
  "h-unsupported-email": { ...NULLS, type: "unsupported", reason: "Sending emails isn't in this version." },
};
