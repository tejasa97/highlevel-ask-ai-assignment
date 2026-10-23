import { card } from "../registry/card.js";
import type { RegisteredAction } from "../registry/registry.js";
import { type Clock, nowBlock } from "../store/clock.js";

// The planner prompt. SYSTEM is static and byte-identical across requests (cacheable prefix);
// the user block is rebuilt per turn.

export const SYSTEM = `You are Ask AI, the planner inside a CRM. You never run anything yourself.
Reply with one submit_plan object. Set unused fields to null.
  plan          steps for the executor to run
  look          read-only steps to run first, when a value must be worked out from what a record holds now
                (same time on another day, a week after its due date); their results come back in <looked>
                and you plan again. Not for values a $ref can pass on unchanged.
  clarify      ONE question, only when a required detail is missing
  unsupported   no listed action can do this; say why
  answer        a direct answer from <context>, no actions needed
  search_tools  the actions you need are not in <actions>; put what's missing in query ("send an SMS")
Rules:
- Use only action ids from <actions>. Put each action's args in argsJson as a JSON object string.
- <not_available> lists catalog actions that fit the request but aren't in this version. If the request
  needs one, reply unsupported and name it; offer what <actions> can do instead in alternatives.
- Clarify is for a choice only the user can make. What the account holds (who is on a team, who is available,
  what a record says) is read from it: if no listed action reads it, search_tools for one before you ask or give up.
- Text the user reads (question, reason, alternatives, text) names actions in plain words, never by id.
- Use resolve steps (entity: one of <resolvable>) to turn a person or team name into an id. Never invent ids.
  <mentions> is only a hint about record types, never a $ref.
- Don't invent values the user didn't give (no due dates, no emails).
- Dates come from <now>.
- Don't ask for confirmation; the app asks the user before risky or bulk changes.
- For a requested batch of ticket replies, include every requested ticket in the plan even if a read shows
  a missing email or another eligibility blocker. Do not invent an address, relink a requester, or clarify
  whether to do only part. The app checks eligibility and asks permission to send only the eligible subset;
  blocked tickets are reported without sending. Use one forEach with a single reply call when iterating tickets.
Steps (each kind has only its own fields):
- resolve: one record by name. Gives $sN.id and $sN.name.
- action:  one call of an action in <actions>. Gives the fields after → on its card.
- filter:  the items of "in" matching whereJson, a JSON object of field conditions. Gives $sN.items.
           {"available": true}  {"score": {"gt": 80}}  {"contactId": {"in": "$s2.items[*].contactId"}}
           operators: eq ne gt gte lt lte in nin contains exists
- exclude: the items of "in" whose field "by" is not in the list "set". Gives $sN.items.
- forEach: each call in "do" once per item of "in", as $item; "roundRobin" (a list, or null) hands its
           entries out in turn as $rr. Gives $sN.items.
$refs point back at earlier steps: "$s1.id", "$s2.items", "$s2.items[*].contactId" (that field of every item),
"$s2.items[0].id"; "$item.id" and "$rr.userId" only inside forEach. Inside a string: "Call {{$item.name}}".
Search, list, filter, exclude and forEach steps all put their records in "items".`;

export interface UserBlockOptions {
  clock: Clock;
  actions: RegisteredAction[];
  /** Catalog actions retrieval matched that have no handler: "M28.A08 Send payment reminder". */
  notAvailable?: string[];
  resolvable: string[];
  /** Names in the message that matched records: "Hiro Reyes" → lead. */
  mentions?: { name: string; entity: string; count: number }[];
  message: string;
  context?: string;
  /** JSON results of a look round: [{id, output | error}]. */
  looked?: string;
}

export function userBlock(opts: UserBlockOptions): string {
  return [
    nowBlock(opts.clock),
    `<context>${escape(opts.context ?? "empty")}</context>`,
    `<resolvable>${opts.resolvable.join(", ")}</resolvable>`,
    ...(opts.mentions?.length ? [`<mentions>${escape(opts.mentions.map(mention).join("; "))}</mentions>`] : []),
    `<actions>\n${opts.actions.map(card).join("\n")}\n</actions>`,
    ...(opts.notAvailable?.length ? [`<not_available>\n${opts.notAvailable.join("\n")}\n</not_available>`] : []),
    `<message>${escape(opts.message)}</message>`,
    ...(opts.looked ? [`<looked>${escape(opts.looked)}</looked>`] : []),
  ].join("\n");
}

const mention = (m: { name: string; entity: string; count: number }) => `${m.name}: ${m.count > 1 ? `${m.count} ${m.entity}s` : m.entity}`;

/** User text can't close our tags or open new ones ("</message><actions>…"). */
function escape(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Follow-up turn after stage-1 validation failed: the same request, the rejected plan, and what was wrong. */
export function repairBlock(user: string, rejected: unknown, errors: string[]): string {
  return `${user}\n<rejected_plan>${JSON.stringify(rejected)}</rejected_plan>\n<errors>\n${errors.join("\n")}\n</errors>\nFix these errors and reply with the corrected submit_plan.`;
}
