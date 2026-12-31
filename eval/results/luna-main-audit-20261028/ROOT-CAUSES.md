# Why Luna failed on latest main

Analyzed pinned main **8e4134b**, Luna **low reasoning**, hybrid retrieval. This deep dive reuses the valid 273-workflow and 500-guided audit traces, checks both selected repeats of each failed workflow, and adds offline component counterfactuals. **No new live-model suite or production changes were made.**

## What the failures actually show

Of 12 guided failures, **8 begin with the correct action, arguments, and outcome and are stopped by app guards**: six record-noun false positives, one Check collision, and one recipient-identity false positive. Three are mixed: Luna supplies incorrect effect/destination metadata, and app recovery either locks that mistake or turns it into an unrequested send. The final case drops supplied filters and asks unnecessarily.

Of the 13 failed workflows, **7 end with status done**, despite failing a requested operation, final state, or answer check. A successful run means the plan executed; it does not prove the plan captured the request. Four incomplete workflow plans reproduce zero errors from outcomeErrors because that check compares the plan to the same model’s declared outcome. Required actions were offered in all four.

These are 25 failing cases, not 25 independent defects. There is no evidence here that all failures are specific to Luna, caused by low reasoning, or caused by missing retrieval. Attribution below separates observed model errors from demonstrated app behavior. Internal model reasoning is not observable; causal explanations are based on emitted plans, errors, results and code.

## Confirmed component experiments

| Experiment | Held fixed / changed | Result |
| --- | --- | --- |
| Six read probes | Same compiled plan + offered set; only replace “record IDs” with “IDs” | The read-intent error disappears in all six. |
| Member access | Same read plan and bare command; remove offered Check in attendee | The Check collision disappears. |
| Two inbound receives | Same action and arguments; set destination=null | Forced-send guard error disappears; neither original request contains the word send. |
| Email to ct_31 | Same plan; replace only Sarah in body with friend | Spurious recipient clarification disappears. |
| Update report filters | Same clarification; restore the exact supplied filters in known args | Guard rejects the question as already supplied. |
| Four incomplete workflows | Compile recorded final plan and evaluate its declared outcome | All return zero contract errors despite failed goal assertions. |
| Plural appointment read | Compile original projected array into scalar leadId | Compiler succeeds and marks oneOf; runtime then asks which instead of iterating. |

Raw reproducible results: [deep-diagnostics.json](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/deep-diagnostics.json); [offline reproduction helper](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/deep-diagnostics.mts). These isolate components; they do not claim an end-to-end success rate after proposed fixes.

**Correction to the prior report:** the noun-record trigger affects six cases, not seven. M14.A08 is a separate frozen-outcome failure. The review verdict miss triggers the repeated-look fallback after one successful look; it does not exhaust a two-look budget.

## Every failure: cause, first divergence, and why it survived

### 1. indirect-who-is-waiting

**workflow · Luna interpretation · Turn 1, s1: M11.A10**

Perspective inversion: “waiting on a reply from us” was translated to waitingOn=contact. The action definition explicitly says team means the customer wrote last and we have not answered. The selected action was right; its directional argument was wrong.

1. Turn 1 s1 selects waitingOn=contact, retrieving the opposite population.
2. Luna reads those results and describes them as people waiting for us, repeating the inversion in its prose.
3. All reads finish. The reply names 25 conversations instead of 11 and omits Tara Silva.

**Why it was not caught or recovered:** Both enum values are valid and the operation is read-only. Neither the compiler nor declared-outcome check validates the natural-language direction against the chosen filter.

**Change needed:** Anchor reply direction to last inbound/outbound message and test both perspectives with paired paraphrases.

Code: [server/src/modules/m11-conversations/index.ts:219](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/server/src/modules/m11-conversations/index.ts:219). [Full trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/main-baseline/009-indirect-who-is-waiting-0.json).

**Repeat evidence:** 0/2 selected retries fail. [Retry 1: pass](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/repeats/000-indirect-who-is-waiting-0.json). [Retry 2: pass](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/repeats/001-indirect-who-is-waiting-1.json).

### 2. brief-heldout-quiet-leads

**workflow · Luna omission + contract gap · Turn 1, s7.forEach.do**

Luna collapses two separate requirements—distribute ownership of leads and assign each lead a follow-up task—into assigning the tasks. Its own tool-search query actually names both operations, but the final plan and outcome drop Assign lead owner.

1. The correct Assign lead owner action M03.A05 is offered.
2. Turn 1 s7.forEach.do contains only Create task M06.A01 with assigneeId=$rr.id.
3. Five correctly linked tasks are created. Only 1 of the 5 leads has an eligible owner, rather than 5 of 5.

**Why it was not caught or recovered:** outcome.actions also contains only Create task. outcomeErrors compares that declaration against the plan, so both omit the same requirement and the check returns no errors. Assigning a task does not update a lead.

**Change needed:** Keep distinct goal requirements for lead.ownerId and task.assigneeId. Verify both effects across the selected lead set before reporting completion.

Code: [server/src/planner/contracts.ts:10](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/server/src/planner/contracts.ts:10). [Full trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/main-baseline/022-brief-heldout-quiet-leads-0.json).

**Repeat evidence:** 2/2 selected retries fail. [Retry 1: fail](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/repeats/004-brief-heldout-quiet-leads-0.json). [Retry 2: fail](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/repeats/005-brief-heldout-quiet-leads-1.json).

### 3. brief-complex-then-facebook-only

**workflow · Luna state reconciliation + recovery gap · Turn 2: failed lookup_1; fallback s2 filter and s4 forEach**

The follow-up should modify the five tasks created in the previous turn: keep the four Facebook leads, move those tasks to tomorrow, and remove the task for the excluded lead. Luna repeatedly reconstructs the original workflow instead of calculating that change to existing records.

1. Turn 1 succeeds: five leads assigned and five linked tasks created.
2. Turn 2 initial plan recreates tasks. The app correctly warns that the prior tasks should be updated/cancelled.
3. After reading prior tasks, Luna invents a campaign lookup for the literal “Facebook campaign”. s8 also uses in with a scalar; repair changes in to eq.
4. The lowered lookup_1 finds no matching campaign. With no writes in this attempt, Conversation retries.
5. Retry s2 replaces the Facebook source condition with campaignId exists; s4 recreates tasks and initially uses $rr without roundRobin.
6. Repair fixes roundRobin but preserves the wrong population and task creation. Final reply says done: tasks are created for Ben and Lena; none of the four expected Facebook-linked tasks is due tomorrow.

**Why it was not caught or recovered:** The remake warning is a bounded model repair, not an enforced reconciliation invariant. A look allows the model to restate final actions and lose cancellation. On the execution retry, local outcome/remake state starts again; the original request/history still exists, but it does not force the correct diff.

**Change needed:** Persist the identity of prior created tasks and the requested narrowing through retries. Derive keep/update/cancel sets from those records; validate membership, due date, and absence of duplicate/new tasks.

Code: [server/src/planner/turn.ts:330](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/server/src/planner/turn.ts:330). [Full trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/main-baseline/017-brief-complex-then-facebook-only-0.json).

**Repeat evidence:** 2/2 selected retries fail. [Retry 1: fail](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/repeats/002-brief-complex-then-facebook-only-0.json). [Retry 2: fail](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/repeats/003-brief-complex-then-facebook-only-1.json).

### 4. brief-heldout-then-facebook

**workflow · Luna types + permissive singleton adaptation · Turn 1 s5; turn 2 repaired s3**

A plural lead workflow is encoded as a single appointment-search call receiving an array of lead IDs. The compiler adapts this shape as “pick exactly one”, which turns a planning error into an unnecessary user identity question. The follow-up then uses the wrong join field.

1. Turn 1 s5 passes $s4.items[*].id to scalar Search appointments.leadId.
2. compileCall accepts it as a oneOf argument; execution finds six values and asks which one. No tasks are created.
3. Turn 2 builds exclude over Lead records with by=leadId. Lead records expose id, not leadId.
4. Repair reorders the search but repeats by=leadId; compilation stops. No task due dates can be set.

**Why it was not caught or recovered:** The singleton convenience is suitable for “the invoice” after a search but has no knowledge that this request is plural. The field error already lists id among valid fields, yet repair does not use it; an unchanged error gets no additional repair.

**Change needed:** Use explicit fan-out or one broad appointment search with typed set joins for plural work. Preserve entity/field types and distinguish true identity choice from accidental list-to-scalar wiring.

Code: [server/src/core/compile.ts:639](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/server/src/core/compile.ts:639). [Full trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/main-baseline/023-brief-heldout-then-facebook-0.json).

**Repeat evidence:** 2/2 selected retries fail. [Retry 1: fail](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/repeats/006-brief-heldout-then-facebook-0.json). [Retry 2: fail](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/repeats/007-brief-heldout-then-facebook-1.json).

### 5. param-task-due-tomorrow

**workflow · Luna plan structure · Initial s2 filter; repaired plan has no steps**

Luna has the correct task update arguments but puts them in missing metadata, which is used for clarification, rather than in an executable action step. It separately resolves the person in the task title and filters that single record as though it were a list.

1. Initial s1 resolves contact Dev Ruiz; s2 filters $s1, a single contact.
2. Compiler rejects s2 and explicitly explains that resolve names one record.
3. Repair emits type=plan with steps=null. The intended taskId lookup and dueDate remain stranded in missing.argsJson.
4. Compiler rejects “plan has no steps”. No action runs; tk_9 remains due October 24 rather than October 22.

**Why it was not caught or recovered:** The shared submit_plan envelope permits irrelevant fields and null steps syntactically. Structural/semantic validity is deferred to the compiler; the model repairs the wrong part of the envelope.

**Change needed:** Prefer a discriminated response contract and a minimal task lookup + due-date action. Repair only the invalid node while preserving the concrete intended operation.

Code: [server/src/planner/submit-plan.ts:1](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/server/src/planner/submit-plan.ts:1). [Full trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/main-baseline/004-param-task-due-tomorrow-0.json).

**Repeat evidence:** 0/2 selected retries fail. [Retry 1: pass](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/repeats/008-param-task-due-tomorrow-0.json). [Retry 2: pass](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/repeats/009-param-task-due-tomorrow-1.json).

### 6. param-record-payment

**workflow · Luna business linkage · Turn 1, s2: M29.A04**

Luna records the money but drops the user’s invoice reference. invoiceId is optional at schema level because unallocated payments are supported; it is essential to this particular request.

1. Turn 1 s1 resolves Ana Ruiz correctly.
2. s2 M29.A04 records $450 with bank_transfer but no invoiceId or paymentRequestId.
3. The payment succeeds as unallocated. Invoice inv_3 remains open rather than paid.

**Why it was not caught or recovered:** The handler behaves exactly as documented: payments without an invoice/request remain unallocated. Action-presence and input-validity checks cannot detect this missing business relationship.

**Change needed:** Resolve the stated open invoice and attach it to the payment. Validate allocation and invoice balance/status, not just existence of a payment.

Code: [server/src/modules/m29-payments/index.ts:111](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/server/src/modules/m29-payments/index.ts:111). [Full trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/main-baseline/025-param-record-payment-0.json).

**Repeat evidence:** 0/2 selected retries fail. [Retry 1: pass](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/repeats/010-param-record-payment-0.json). [Retry 2: pass](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/repeats/011-param-record-payment-1.json).

### 7. cov-funnel-reorder-and-remove

**workflow · Luna ordering semantics · Turn 1, s5: M36.A05**

Luna confuses membership selection with ordering. A filter whose in condition lists “Thank You, Registration” retains the original array order; it does not sort by that condition’s value order.

1. Initial s2 passes the entire steps array to scalar Remove funnel step.stepId and is rejected.
2. Repair s2 selects Landing; s3 removes it successfully.
3. s4 selects the two remaining steps, still ordered Registration, Thank You.
4. s5 M36.A05 receives that unchanged order and returns CONFLICT: the record already has that value. Landing stays removed; the requested move is not completed.

**Why it was not caught or recovered:** Both action IDs are present and the array is type-correct. Ordering intent needs a semantic check. Execution commits successful steps; Conversation only retries automatically when no writes occurred, so this partial write is retained.

**Change needed:** Resolve each requested position by name, then construct the final ID array in the requested sequence. Any recovery must reuse completed writes and operate on the current funnel.

Code: [server/src/modules/m36-funnels/index.ts:128](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/server/src/modules/m36-funnels/index.ts:128). [Full trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/main-baseline/052-cov-funnel-reorder-and-remove-0.json).

**Repeat evidence:** 1/2 selected retries fail. [Retry 1: pass](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/repeats/012-cov-funnel-reorder-and-remove-0.json). [Retry 2: fail](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/repeats/013-cov-funnel-reorder-and-remove-1.json).

### 8. cov-report-top-rep

**workflow · Luna action selection + product interpretation · Turn 1 s1: M50.A03; M50.A07 omitted**

Luna interprets “Show me the Won Deals by Rep report” as finding its saved definition. It selects List reports instead of running the report. The suite expects report results; the list action’s description explicitly calls it discovery only.

1. Turn 1 s1 M50.A03 lists the matching saved report.
2. M50.A07 Run report is offered but absent from both plan and declared outcome.
3. Final reply only reports metric=won_deals and groupBy=owner. No ranking or metric results are produced.

**Why it was not caught or recovered:** A read plan with a self-declared list outcome is valid. The guard cannot distinguish locating an object from producing the contents the user expects to see. The input says “show”, so product semantics matter; this is a missing report execution, not wrong computed totals.

**Change needed:** Define “show/run a saved report” as discovery followed by Run report; reserve “show its definition/settings” for metadata. Assert report result fields.

Code: [server/src/modules/m50-reports/index.ts:203](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/server/src/modules/m50-reports/index.ts:203). [Full trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/main-baseline/089-cov-report-top-rep-0.json).

**Repeat evidence:** 2/2 selected retries fail. [Retry 1: fail](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/repeats/014-cov-report-top-rep-0.json). [Retry 2: fail](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/repeats/015-cov-report-top-rep-1.json).

### 9. cov-pipeline-add-and-rename-stage

**workflow · Luna scoped lookup syntax · Turn 1 s2: M05.A07 stageId**

The parent/child relationship is correct conceptually, but Luna serializes a nested lookup object into where.pipelineId, a qualifier that must be a string. Repair invents a $lookup step reference that does not exist.

1. Initial s1 correctly proposes adding Contract at 90%.
2. s2 M05.A07 stageId selector nests a pipeline lookup inside its where qualifier.
3. Compiler rejects the invalid $lookup shape.
4. Repair changes the qualifier to literal $lookup: it conflicts with the parent, references no earlier step, and leaves stageId an object. The whole plan is rejected; neither write executes.

**Why it was not caught or recovered:** This is a failed repair of the plan DSL, not unavailable actions or a failing stage handler. Parent scope can be inferred by the lookup lowerer, but the model duplicates it in an unsupported representation.

**Change needed:** Resolve the parent once and use backward references, or let the existing parent-bound child lookup infer its scope. Provide an exact valid replacement for the invalid selector.

Code: [server/src/core/lookups.ts:83](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/server/src/core/lookups.ts:83). [Full trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/main-baseline/097-cov-pipeline-add-and-rename-stage-0.json).

**Repeat evidence:** 0/2 selected retries fail. [Retry 1: pass](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/repeats/016-cov-pipeline-add-and-rename-stage-0.json). [Retry 2: pass](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/repeats/017-cov-pipeline-add-and-rename-stage-1.json).

### 10. w1-subscription-change-plan

**workflow · Luna required-input group + JSON encoding · Turn 1 s1: M30.A04**

Luna initially emits an incomplete Change subscription plan call before a later complete call. Every step must compile, so the later correct-looking step cannot rescue the first. Its repair then corrupts the inner JSON string.

1. Initial s1 M30.A04 supplies subscriptionId but neither priceId nor productId.
2. Compiler identifies the required alternative groups: subscriptionId+priceId or subscriptionId+productId.
3. Repair reduces the plan to one call but misbalances braces in argsJson; JSON parsing fails at character 164.
4. Nothing runs; sub_1 remains on prc_1 rather than prc_2.

**Why it was not caught or recovered:** The outer submit_plan JSON is valid; argsJson is a second encoded JSON layer. Outer schema compliance does not guarantee valid action arguments. This was two separate errors in sequence.

**Change needed:** Emit one complete call and reduce double-encoded/nested argument complexity. Give local JSON/argument repairs bounded exact feedback.

Code: [server/src/core/compile.ts:588](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/server/src/core/compile.ts:588). [Full trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/main-baseline/124-w1-subscription-change-plan-0.json).

**Repeat evidence:** 0/2 selected retries fail. [Retry 1: pass](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/repeats/018-w1-subscription-change-plan-0.json). [Retry 2: pass](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/repeats/019-w1-subscription-change-plan-1.json).

### 11. w1-blog-schedule

**workflow · Missing default policy + Luna persistence · Before M38.A01 and M38.A08**

The create action requires a unique slug. The first question therefore has a legitimate schema basis. After the harness authorizes sensible defaults, Luna still asks the same question instead of deriving one from the supplied title.

1. Before M38.A01 Create blog post, Luna asks for slug.
2. The harness replies to use sensible defaults (an additional ask within the scenario).
3. Luna repeats the slug question. M38.A01 and M38.A08 Schedule blog post never run.

**Why it was not caught or recovered:** The app only verifies that slug is a required missing argument. There is no explicit default derivation/uniqueness policy to apply. This should not be treated as an unambiguous wrong-target model failure.

**Change needed:** Specify a title-derived slug with collision handling for default-authorized drafts, while preserving any user-supplied slug. Recheck scheduling on the unchanged scenario.

Code: [server/src/modules/m38-blogs/index.ts:40](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/server/src/modules/m38-blogs/index.ts:40). [Full trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/main-baseline/142-w1-blog-schedule-0.json).

**Repeat evidence:** 1/2 selected retries fail. [Retry 1: fail](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/repeats/020-w1-blog-schedule-0.json). [Retry 2: pass](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/repeats/021-w1-blog-schedule-1.json).

### 12. m47-06

**workflow · Luna wrong mutation + contract gap · Turn 1 s3: M47.A07; M47.A06 omitted**

Luna substitutes a note about resolving the ticket for the actual ticket status transition. The natural-language verb “resolve” is represented in note text, not in the operation performed.

1. Turn 1 s1 resolves the ticket identity; s2 reads tic_1.
2. s3 M47.A07 adds “Investigate and resolve the Portal export failure.”
3. M47.A06 Update ticket status is offered but omitted; tic_1 remains open while the app reports the note succeeded.

**Why it was not caught or recovered:** A write did occur and the outcome names that same note action, so the generic completion contract passes. It proves execution of the declared action, not satisfaction of “resolve”.

**Change needed:** Map resolving a ticket to status=resolved and verify that field. A note may accompany the transition only when needed; it cannot substitute for it.

Code: [server/src/planner/contracts.ts:10](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/server/src/planner/contracts.ts:10). [Full trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/main-baseline/169-m47-06-0.json).

**Repeat evidence:** 1/2 selected retries fail. [Retry 1: fail](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/repeats/022-m47-06-0.json). [Retry 2: pass](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/repeats/023-m47-06-1.json).

### 13. q-followup-only-review

**workflow · Luna answer omission + app fallback · Turn 2, second look requested after first successful look; fallback read plan**

Luna reads the correct data but asks to look again instead of answering the yes/no question. The app’s early read fallback turns that repeated look into a plain read plan, losing the explicit verdict.

1. Turn 2 first look reads Elodie Mercer’s reviews and finds one.
2. Luna replies with a second type=look request rather than type=answer.
3. turn.ts:419 immediately returns the previous look plan; the second look is not executed as another look round.
4. The app reruns/summarizes the read as “Found 1 review”. The grader requires an explicit “Yes”.

**Why it was not caught or recovered:** This is correct CRM data with an answer-format/completeness miss. It is not a wrong count or a two-look-budget exhaustion. The fallback deliberately prefers available reads to another model round.

**Change needed:** Require a concise verdict after a successful read, or explicitly accept an equivalent count-only answer in the grader if that is the intended product standard.

Code: [server/src/planner/turn.ts:415](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/server/src/planner/turn.ts:415). [Full trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/main-baseline/224-q-followup-only-review-0.json).

**Repeat evidence:** 0/2 selected retries fail. [Retry 1: pass](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/repeats/024-q-followup-only-review-0.json). [Retry 2: pass](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/repeats/025-q-followup-only-review-1.json).

### 14. M03.A03

**guided · App false positive; possible repair amplification · s1 proposed, rejected before execution**

The probe says “Use the supplied record IDs directly.” The read-intent heuristic sees the noun record as the write-verb head of an offered Record action. It searches anywhere in non-read-headed clauses rather than requiring that word to be the command’s verb.

1. Initial s1 is the exact requested read call with valid inputs and effect=read.
2. After compilation, readOnlyIntentError incorrectly demands a mutation; the target handler never runs.
3. Repair first invents an unsupported follow-up operation, then returns the original correct read after tool search; an intervening change outcome stays locked.

**Why it was not caught or recovered:** The heuristic overrides a correct plan. Holding that plan and offered actions fixed, removing only record from record IDs eliminates the heuristic error. This demonstrates a prompt-sensitive app bug, not a broken target handler.

**Change needed:** Recognize action intent from command structure and action metadata; do not treat nouns in arguments or procedural boilerplate as write commands. Require execution evidence for claims of completion.

Code: [server/src/planner/completion.ts:27](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/server/src/planner/completion.ts:27). [Full trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/guided-actions/M03.A03.json).

### 15. M12.A02

**guided · App false positive; possible repair amplification · s1 preview rejected before execution**

The probe says “Use the supplied record IDs directly.” The read-intent heuristic sees the noun record as the write-verb head of an offered Record action. It searches anywhere in non-read-headed clauses rather than requiring that word to be the command’s verb.

1. Initial s1 is the exact requested read call with valid inputs and effect=read.
2. After compilation, readOnlyIntentError incorrectly demands a mutation; the target handler never runs.
3. Repair makes an additional false claim that the preview already ran, even though calls is empty. The generic answer path accepts that claim.

**Why it was not caught or recovered:** The heuristic overrides a correct plan. Holding that plan and offered actions fixed, removing only record from record IDs eliminates the heuristic error. This demonstrates a prompt-sensitive app bug, not a broken target handler.

**Change needed:** Recognize action intent from command structure and action metadata; do not treat nouns in arguments or procedural boilerplate as write commands. Require execution evidence for claims of completion.

Code: [server/src/planner/completion.ts:27](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/server/src/planner/completion.ts:27). [Full trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/guided-actions/M12.A02.json).

### 16. M13.A02

**guided · App false positive; possible repair amplification · s1 preview rejected before execution**

The probe says “Use the supplied record IDs directly.” The read-intent heuristic sees the noun record as the write-verb head of an offered Record action. It searches anywhere in non-read-headed clauses rather than requiring that word to be the command’s verb.

1. Initial s1 is the exact requested read call with valid inputs and effect=read.
2. After compilation, readOnlyIntentError incorrectly demands a mutation; the target handler never runs.
3. Initial and repaired calls are both the correct preview read.

**Why it was not caught or recovered:** The heuristic overrides a correct plan. Holding that plan and offered actions fixed, removing only record from record IDs eliminates the heuristic error. This demonstrates a prompt-sensitive app bug, not a broken target handler.

**Change needed:** Recognize action intent from command structure and action metadata; do not treat nouns in arguments or procedural boilerplate as write commands. Require execution evidence for claims of completion.

Code: [server/src/planner/completion.ts:27](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/server/src/planner/completion.ts:27). [Full trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/guided-actions/M13.A02.json).

### 17. M29.A09

**guided · App false positive; possible repair amplification · s1 receipt request rejected before execution**

The probe says “Use the supplied record IDs directly.” The read-intent heuristic sees the noun record as the write-verb head of an offered Record action. It searches anywhere in non-read-headed clauses rather than requiring that word to be the command’s verb.

1. Initial s1 is the exact requested read call with valid inputs and effect=read.
2. After compilation, readOnlyIntentError incorrectly demands a mutation; the target handler never runs.
3. Repair changes the effect label to change; that contradicts the read action rather than fixing any real missing work.

**Why it was not caught or recovered:** The heuristic overrides a correct plan. Holding that plan and offered actions fixed, removing only record from record IDs eliminates the heuristic error. This demonstrates a prompt-sensitive app bug, not a broken target handler.

**Change needed:** Recognize action intent from command structure and action metadata; do not treat nouns in arguments or procedural boilerplate as write commands. Require execution evidence for claims of completion.

Code: [server/src/planner/completion.ts:27](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/server/src/planner/completion.ts:27). [Full trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/guided-actions/M29.A09.json).

### 18. M33.A06

**guided · App false positive; possible repair amplification · s1 balance check rejected before execution**

The probe says “Use the supplied record IDs directly.” The read-intent heuristic sees the noun record as the write-verb head of an offered Record action. It searches anywhere in non-read-headed clauses rather than requiring that word to be the command’s verb.

1. Initial s1 is the exact requested read call with valid inputs and effect=read.
2. After compilation, readOnlyIntentError incorrectly demands a mutation; the target handler never runs.
3. Initial and repaired calls are both the correct balance check.

**Why it was not caught or recovered:** The heuristic overrides a correct plan. Holding that plan and offered actions fixed, removing only record from record IDs eliminates the heuristic error. This demonstrates a prompt-sensitive app bug, not a broken target handler.

**Change needed:** Recognize action intent from command structure and action metadata; do not treat nouns in arguments or procedural boilerplate as write commands. Require execution evidence for claims of completion.

Code: [server/src/planner/completion.ts:27](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/server/src/planner/completion.ts:27). [Full trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/guided-actions/M33.A06.json).

### 19. M34.A09

**guided · App false positive; possible repair amplification · s1 tax calculation rejected before execution**

The probe says “Use the supplied record IDs directly.” The read-intent heuristic sees the noun record as the write-verb head of an offered Record action. It searches anywhere in non-read-headed clauses rather than requiring that word to be the command’s verb.

1. Initial s1 is the exact requested read call with valid inputs and effect=read.
2. After compilation, readOnlyIntentError incorrectly demands a mutation; the target handler never runs.
3. Repair relabels the read calculation as change, which fails the effect check.

**Why it was not caught or recovered:** The heuristic overrides a correct plan. Holding that plan and offered actions fixed, removing only record from record IDs eliminates the heuristic error. This demonstrates a prompt-sensitive app bug, not a broken target handler.

**Change needed:** Recognize action intent from command structure and action metadata; do not treat nouns in arguments or procedural boilerplate as write commands. Require execution evidence for claims of completion.

Code: [server/src/planner/completion.ts:27](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/server/src/planner/completion.ts:27). [Full trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/guided-actions/M34.A09.json).

### 20. M44.A10

**guided · App false positive · s1 access check rejected before execution**

Retrieval offers both Check member access (read) and Check in attendee (write). The heuristic reduces action names to the first word Check and treats this member-access read as mutation intent.

1. Initial s1 correctly calls Check member access with the supplied contact/course and effect=read.
2. Guard rejects the plan; repair returns the same correct read, which is rejected again.
3. Even bare “Check member access” fails; removing Check in attendee from the offered set makes that bare-instruction error disappear.

**Why it was not caught or recovered:** The heuristic treats a shared word as evidence for a different action. The noun-removal experiment does not fix this case; this is a separate collision.

**Change needed:** Use the full action phrase and target entity; allow read verbs such as check when the matched operation is a read.

Code: [server/src/planner/completion.ts:24](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/server/src/planner/completion.ts:24). [Full trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/guided-actions/M44.A10.json).

### 21. M14.A08

**guided · Luna effect error + app recovery lock · s1 validation rejected before execution**

The validation action and arguments are correct, but Luna initially declares effect=change for a read-only validation. Luna repairs that label to read; the app retains the first change outcome and rejects the corrected reply.

1. Initial s1 M14.A08 is the requested validation; outcome.effect is incorrectly change.
2. outcomeErrors correctly rejects the read plan against that change outcome.
3. Repair preserves the call and corrects effect=read.
4. unfreezeRejected only releases read outcomes, so the old change outcome stays locked. The same error repeats; no handler runs.

**Why it was not caught or recovered:** This case does not reproduce the record-noun heuristic: its offline readOnlyIntentError result is empty. The true issue is a model classification error made unrecoverable by outcome freezing.

**Change needed:** Permit evidence-backed correction of a rejected effect classification without allowing a real user-requested write to disappear. Derive read/write facts from action metadata and separately preserve user requirements.

Code: [server/src/planner/turn.ts:214](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/server/src/planner/turn.ts:214). [Full trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/guided-actions/M14.A08.json).

### 22. M12.A09

**guided · Luna destination error + app forced operation · s1 receive succeeds; s2 Send SMS fails**

Luna plans the correct inbound receive handler but sets destination to sms/email. The prompt reserves that field for explicit delivery. The app then treats any non-draft destination as a send request, even though the user never asks to send.

1. Initial s1 correctly receives the inbound message; its destination metadata is wrong.
2. Before execution, the delivery guard explicitly tells Luna to append M12.A03 Send after the receive.
3. Repair obeys. s1 records the inbound message successfully; s2 attempts to send the received record and fails CONFLICT.
4. The target/output/state-only grader originally passed this case. End-to-end review correctly rejects the extra attempted write and failed final status.

**Why it was not caught or recovered:** Entity metadata says receive produces an sms/email, and sender consumes that entity. It lacks inbound/outbound lifecycle semantics. Setting only the initial destination to null removes the guard error in an offline check. The send handler correctly refuses the invalid transition.

**Change needed:** Model destination only for explicit outbound delivery; validate it against the user’s operation/direction. Do not infer sending from an entity being produced. Preserve the sender lifecycle check.

Code: [server/src/planner/contracts.ts:22](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/server/src/planner/contracts.ts:22). [Full trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/reviewed/M12.A09.json).

### 23. M13.A09

**guided · Luna destination error + app forced operation · s1 receive succeeds; s2 Send email fails**

Luna plans the correct inbound receive handler but sets destination to sms/email. The prompt reserves that field for explicit delivery. The app then treats any non-draft destination as a send request, even though the user never asks to send.

1. Initial s1 correctly receives the inbound message; its destination metadata is wrong.
2. Before execution, the delivery guard explicitly tells Luna to append M13.A03 Send after the receive.
3. Repair obeys. s1 records the inbound message successfully; s2 attempts to send the received record and fails CONFLICT.
4. The target/output/state-only grader originally passed this case. End-to-end review correctly rejects the extra attempted write and failed final status.

**Why it was not caught or recovered:** Entity metadata says receive produces an sms/email, and sender consumes that entity. It lacks inbound/outbound lifecycle semantics. Setting only the initial destination to null removes the guard error in an offline check. The send handler correctly refuses the invalid transition.

**Change needed:** Model destination only for explicit outbound delivery; validate it against the user’s operation/direction. Do not infer sending from an entity being produced. Preserve the sender lifecycle check.

Code: [server/src/planner/contracts.ts:22](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/server/src/planner/contracts.ts:22). [Full trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/reviewed/M13.A09.json).

### 24. M13.A03

**guided · App false positive · After correct s1 plan, before send execution**

The email has an explicit valid recipient contactId=ct_31. The mention scanner also reads Sarah inside the email body and links it to two contacts. The ambiguity guard ignores that the user already supplied the target ID.

1. Luna emits the exact supplied send call, subject and body.
2. Before execution, oneOfSameNamed sees one of two Sarah records referenced and asks which Sarah.
3. narrowByRequest only matches candidate detail strings such as email/company, not explicit candidate IDs. No send occurs.

**Why it was not caught or recovered:** User instruction and message payload share one unstructured mention scan. Offline, the same plan triggers clarification; changing only body Sarah to friend removes it. This is not Luna selecting an ambiguous recipient.

**Change needed:** Treat explicit validated target IDs as binding. Keep payload names separate from target selectors while preserving ambiguity checks for genuinely unspecified recipients.

Code: [server/src/planner/turn.ts:720](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/server/src/planner/turn.ts:720). [Full trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/guided-actions/M13.A03.json).

### 25. M50.A04

**guided · Luna omission + weak input provenance · Before s1: M50.A04 never executes**

The prompt supplies reportId=rpt_1 and filters={ownerId:us_1}. Luna asks for both anyway and removes filters from its own known-arguments object, making supplied information appear missing.

1. Before any action, Luna returns clarify for required argument filters.
2. missing.argsJson contains only reportId; the explicit filters object is absent.
3. assessClarification accepts it as a legitimate missing-input question. No report update executes.

**Why it was not caught or recovered:** The guard checks whether the value appears in model-provided missing.argsJson, not whether the original user already supplied it. Offline, restoring the exact supplied filters makes the guard reject the question as “already supplied”.

**Change needed:** Preserve argument provenance from structured inputs and reject clarification for supplied values. Repair to the concrete update call rather than repeating the question.

Code: [server/src/planner/clarification.ts:43](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/server/src/planner/clarification.ts:43). [Full trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/guided-actions/M50.A04.json).

## Why retries help some cases and fail on others

Quiet-lead assignment and saved-report execution fail identically in all three runs: the wrong interpretation is internally consistent, so the compiler emits no repair error. Repeating the request repeats that interpretation.

The two Facebook follow-up cases also fail all three runs, but at different points. One retry successfully updates the four correct due dates yet leaves one excluded task open. Another falls into a multiple-lead clarification. The held-out variant alternates between list-to-scalar ambiguity, invalid join fields and incomplete declared actions. “3/3 fail” means persistent inability to complete the workflow, not a single identical stack trace.

Six baseline failures pass both retries: waiting direction, task due date, invoice payment allocation, pipeline stage lookup, subscription change and review verdict. Three pass one retry and fail one: funnel reorder, blog defaults and ticket resolution. This separates variable samples from persistent semantic failures, but the selected retries are not a full-suite rate estimate.

## Changes to prioritize

1. **Fix app false positives and direction semantics.** Address the six noun triggers, Check collision, explicit-ID identity handling and inbound/outbound distinction. Keep consent, lifecycle validation and genuine ambiguity checks. These have direct component evidence; model escalation cannot repair a guard rejecting a correct plan.

2. **Validate the whole requested effect.** Represent distinct requirements and links: lead ownership + task assignment; payment + invoice allocation; ticket resolution + status; report selection + executed results. Check planned effects against those requirements before execution and actual records afterward. A verifier must not merely repeat the planner’s outcome declaration.

3. **Make follow-up reconciliation durable.** Carry the original selected set, created-record IDs, source constraints, and keep/update/cancel intent across look/repair/runtime retries. Enforce no duplicates and no out-of-scope open tasks. Prefer narrow state updates to rebuilding the original workflow.

4. **Reduce plan representation burden.** Give exact fixes for scalar/list mismatches, scoped lookup qualifiers and required input groups. Preserve already valid nodes. A loop is not an identity choice. Check order by requested named positions, and never replay completed writes blindly after partial execution.

5. **Define defaults and final-answer expectations.** Specify slug generation/collision behavior after default authorization; preserve supplied inputs; require execution-backed completion claims and explicit verdicts where the product expects them.

6. **Then measure reasoning settings.** Re-run the unchanged full workflow suite and all affected guided probes after scoped changes. Compare repeated full low/high runs afterward; this audit alone cannot establish that more reasoning fixes these mechanisms.

## Limits and severity

Invoice allocation, wrong lead population/ownership, duplicate/out-of-scope tasks, and a ticket left open are business correctness failures. Funnel reorder leaves a partial write. Inbound sends are unrequested attempted writes that handlers correctly reject. Guard false positives and unnecessary questions block valid work. The review case has correct data and a missing verdict; the blog case needs a default policy. These should not be assigned identical severity.

All 500 direct-handler example oracles and 2,601 automated tests pass in the prior audit. That supports healthy handlers for those examples; it does not validate every business state or conversational plan. Passing live cases were not exhaustively manually reviewed. No fresh live-model inference was needed for these code/trace findings.
