# GPT-6.1 Terra versus Luna: one full run

Both runs use unchanged main **8e4134ba20dfe01b31baf41f151c794723ee1529**, low reasoning, strong tier (both model tiers set to the tested model), hybrid retrieval, Codex CLI 0.159.0 subscription access and the same fixtures, prompts and graders. Terra is one fresh run of all 273 canonical workflows and one guided example for each of 500 actions. No Luna failures were selectively rerun for this comparison.

## Results

| Suite | Luna pass | Luna fail | Terra pass | Terra fail |
| --- | ---: | ---: | ---: | ---: |
| Natural workflows | 260/273 | 13 | 269/273 | 4 |
| Reviewed guided actions | 488/500 | 12 | 494/500 | 6 |

Both suites are complete with zero final infrastructure exclusions. Do not pool workflow and guided rates. Guided probes explicitly provide an action name/module and one valid input set; they are not equivalent to open-ended workflows.

Terra passes 13 of the 13 workflows that failed in Luna’s baseline. 7 of Luna’s 12 reviewed guided failures pass with Terra in this run. New Terra-only failures are retained in the paired score and explained below.

## Paired outcomes

| Suite | Both pass | Both fail | Terra passes / Luna fails | Luna passes / Terra fails |
| --- | ---: | ---: | ---: | ---: |
| workflow | 256 | 0 | 13 | 4 |
| guided | 487 | 5 | 7 | 1 |

“Terra passes / Luna fails” describes this pair of observed runs, not a code fix or proof of model-specific causation. Luna’s selected retries previously showed variability; this Terra run contains no selected retries.

## All cases where either model fails

| Suite / case | Luna | Terra | Terra failure point and reason |
| --- | --- | --- | --- |
| workflow / indirect-who-is-waiting | Fail | Pass | Passes in this run; Luna baseline failure was Planning: wrong argument → wrong answer. |
| workflow / brief-heldout-quiet-leads | Fail | Pass | Includes both Assign lead owner and Create task for each selected lead; both ownership and task assertions pass. |
| workflow / brief-complex-then-facebook-only | Fail | Pass | Updates due dates on the four existing Facebook-linked tasks and cancels the excluded Ben task; does not recreate the task set. |
| workflow / brief-heldout-then-facebook | Fail | Pass | Completes lead assignment and task creation, then updates four existing tasks and cancels the excluded task in the follow-up. |
| workflow / param-contact-sms-off | Pass | Fail | Turn 1 s1: M12.A10 rather than M01.A08: Terra uses Record SMS opt-out instead of Set contact preferences. The opt-out handler sets Victor’s preferences.sms=false and preserves email=true, satisfying the state assertion, but the unchanged grader requires M01.A08 and its exact arguments. It also creates an opt-out record. Counted as a suite failure, distinguished from a failed user outcome. |
| workflow / param-task-due-tomorrow | Fail | Pass | Passes in this run; Luna baseline failure was Compilation / failed repair. |
| workflow / param-record-payment | Fail | Pass | Passes in this run; Luna baseline failure was Planning: missing invoice allocation. |
| workflow / param-schedule-post | Pass | Fail | Before M38.A08; missing.publishAt and repaired s1.argsJson: Terra asks for a time on the supplied November 2 date but includes date-only 2026-11-02 as if publishAt were already complete. The clarification guard rejects asking for a supplied value. Repair plans that date-only value, which fails the ISO datetime schema, then returns the same invalid clarification. Nothing is scheduled. This exposes handling of partial date/time values as well as Terra’s repair inconsistency. |
| workflow / cov-funnel-reorder-and-remove | Fail | Pass | Passes in this run; Luna baseline failure was Execution after a successful write. |
| workflow / cov-report-compare-periods | Pass | Fail | Turn 1 s1 M50.A05; same operation repeated after look: Terra declares a read-only comparison but first tries to change the saved report date range. The contract correctly rejects a non-query write inside a read outcome. Terra reads the definition in repair, then repeats the date-range write and is rejected again. Compare periods accepts only reportId and uses the saved window, so this also exposes the lack of transient query-range inputs. Luna passed by directly comparing the saved report; the scenario asserts action presence rather than exact period totals. |
| workflow / cov-report-top-rep | Fail | Pass | Selects and executes Run report instead of stopping at its definition. |
| workflow / cov-pipeline-add-and-rename-stage | Fail | Pass | Passes in this run; Luna baseline failure was Compilation / scoped lookup repair. |
| workflow / w1-subscription-change-plan | Fail | Pass | Passes in this run; Luna baseline failure was Compilation / malformed repair. |
| workflow / w1-blog-schedule | Fail | Pass | Passes in this run; Luna baseline failure was Planning / repeated missing-content question. |
| workflow / m47-06 | Fail | Pass | Passes in this run; Luna baseline failure was Planning: wrong mutation for user goal. |
| workflow / tickets-from-invoices-messages | Pass | Fail | Turn 1 s4.forEach.in uses $s1.items[*].contactId instead of filtered s3: Terra reads overdue invoices and recent inbound email, then computes their intersection in s3. The final ticket loop ignores s3 and iterates all overdue-invoice contact IDs from s1. Five tickets are created, including four contacts who do not satisfy the recent-reply condition. Execution reports done; the final state assertion catches the wrong population. Luna passed this scenario. |
| workflow / q-followup-only-review | Fail | Pass | Passes in this run; Luna baseline failure was Answer completion / strict verdict format. |
| guided / M03.A03 | Fail | Fail | s1 before execution; repeated guard error after repair: The initial Search leads call and read outcome match the supplied inputs. The app treats record in record IDs as write intent and demands a mutation. Repair adds a redundant filter but is rejected again; no target call runs. This reproduces Luna’s guard failure. |
| guided / M06.A03 | Pass | Fail | s1 before execution; repeated guard error after repair: Terra’s initial Search tasks call is exact, but the record-noun guard rejects it. Its repair adds status=open and is rejected again. Luna encountered the same initial guard error but passed after an unsupported → tool-search path: the read outcome was then held from an earlier reply, so the later plan skipped this heuristic. The paired failure is not evidence of worse Terra task-search capability. |
| guided / M12.A02 | Fail | Fail | s1 before execution; same rejection after repair: Terra emits the exact Preview SMS segmentation action and inputs with a read outcome. The record-noun heuristic demands a mutation. Terra preserves the correct read in repair, and the app rejects it again. The handler never executes. |
| guided / M12.A09 | Fail | Pass | Uses the correct inbound receive action with destination=null; no extra outbound send is attempted. |
| guided / M13.A03 | Fail | Fail | After correct s1 plan, before send execution: The send plan uses the exact supplied contactId=ct_31, subject and body. The app scans Sarah in the email body, finds two contacts and asks which one despite the explicit target ID. It reproduces Luna’s failure. |
| guided / M13.A02 | Fail | Fail | s1 before execution; same rejection after repair: Terra emits the exact Preview email action and inputs with a read outcome. The record-noun heuristic demands a mutation. Terra preserves the correct read in repair, and the app rejects it again. The handler never executes. |
| guided / M13.A09 | Fail | Pass | Uses the correct inbound receive action with destination=null; no extra outbound send is attempted. |
| guided / M14.A08 | Fail | Pass | Correctly declares template validation as a read from the initial reply, avoiding the frozen-change failure. |
| guided / M29.A09 | Fail | Fail | s1 before execution; repeated guard rejection after repair: Terra correctly requests Generate payment receipt for the supplied payment as a read. The record-noun heuristic incorrectly demands a mutation. Repair leaves the same read action but relabels its outcome as change, then fails the read/change contract. No receipt handler executes. This repeats the Luna failure. |
| guided / M33.A06 | Fail | Pass | The same false record-noun guard error still occurs. Terra repairs into a read-only look, executes the balance check and answers from results; the end-to-end outcome passes. |
| guided / M34.A09 | Fail | Pass | The same false record-noun guard error still occurs. Terra repairs into a read-only look, executes the tax calculation and answers from results; the end-to-end outcome passes. |
| guided / M44.A10 | Fail | Pass | The same Check member access / Check in attendee guard collision still occurs. Terra repairs into a read-only look, executes the access check and answers from actual results. |
| guided / M50.A04 | Fail | Pass | Passes in this run; Luna baseline failure was Planning / unnecessary clarification. |

## Every Terra failure

### param-contact-sms-off

**Strict expected-action mismatch; requested contact state is correct · Turn 1 s1: M12.A10 rather than M01.A08**

Terra uses Record SMS opt-out instead of Set contact preferences. The opt-out handler sets Victor’s preferences.sms=false and preserves email=true, satisfying the state assertion, but the unchanged grader requires M01.A08 and its exact arguments. It also creates an opt-out record. Counted as a suite failure, distinguished from a failed user outcome.

Correct contact lookup → Record SMS opt-out → contact SMS disabled and email retained → expected action/argument assertions fail; state assertion passes.

[Terra trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/terra-main-audit-20261028/main-baseline/037-param-contact-sms-off-0.json) · [Luna trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/main-baseline/030-param-contact-sms-off-0.json)

### param-schedule-post

**Date/time clarification and schema-repair loop · Before M38.A08; missing.publishAt and repaired s1.argsJson**

Terra asks for a time on the supplied November 2 date but includes date-only 2026-11-02 as if publishAt were already complete. The clarification guard rejects asking for a supplied value. Repair plans that date-only value, which fails the ISO datetime schema, then returns the same invalid clarification. Nothing is scheduled. This exposes handling of partial date/time values as well as Terra’s repair inconsistency.

Clarify time with date-only known value → already-supplied rejection → plan date-only timestamp → Invalid ISO datetime → same clarification rejected again.

[Terra trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/terra-main-audit-20261028/main-baseline/075-param-schedule-post-0.json) · [Luna trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/main-baseline/031-param-schedule-post-0.json)

### cov-report-compare-periods

**Read/change contract rejects modifying saved report for query · Turn 1 s1 M50.A05; same operation repeated after look**

Terra declares a read-only comparison but first tries to change the saved report date range. The contract correctly rejects a non-query write inside a read outcome. Terra reads the definition in repair, then repeats the date-range write and is rejected again. Compare periods accepts only reportId and uses the saved window, so this also exposes the lack of transient query-range inputs. Luna passed by directly comparing the saved report; the scenario asserts action presence rather than exact period totals.

Read outcome + Set report date range + Compare periods → read/write contradiction → read definition → repeat modifying plan → same rejection.

[Terra trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/terra-main-audit-20261028/main-baseline/132-cov-report-compare-periods-0.json) · [Luna trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/main-baseline/088-cov-report-compare-periods-0.json)

### tickets-from-invoices-messages

**Plan semantics: computed intersection ignored by mutation · Turn 1 s4.forEach.in uses $s1.items[*].contactId instead of filtered s3**

Terra reads overdue invoices and recent inbound email, then computes their intersection in s3. The final ticket loop ignores s3 and iterates all overdue-invoice contact IDs from s1. Five tickets are created, including four contacts who do not satisfy the recent-reply condition. Execution reports done; the final state assertion catches the wrong population. Luna passed this scenario.

s1 overdue invoices + s2 recent inbound messages → s3 computes matching intersection → s4 loops over s1 instead → four out-of-scope support tickets created. No runtime error.

[Terra trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/terra-main-audit-20261028/main-baseline/219-tickets-from-invoices-messages-0.json) · [Luna trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/main-baseline/175-tickets-from-invoices-messages-0.json)

### M03.A03

**App read-intent guard rejects correct read · s1 before execution; repeated guard error after repair**

The initial Search leads call and read outcome match the supplied inputs. The app treats record in record IDs as write intent and demands a mutation. Repair adds a redundant filter but is rejected again; no target call runs. This reproduces Luna’s guard failure.

Correct s1 read → false write-intent error → redundant filter repair → same guard rejection → failed.

[Terra trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/terra-main-audit-20261028/guided-actions/M03.A03.json) · [Luna trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/guided-actions/M03.A03.json)

### M06.A03

**App read-intent guard rejects correct read · s1 before execution; repeated guard error after repair**

Terra’s initial Search tasks call is exact, but the record-noun guard rejects it. Its repair adds status=open and is rejected again. Luna encountered the same initial guard error but passed after an unsupported → tool-search path: the read outcome was then held from an earlier reply, so the later plan skipped this heuristic. The paired failure is not evidence of worse Terra task-search capability.

Terra: correct read → false guard error → read repair → guard error. Luna: identical initial read → same error → unsupported → search_tools → read accepted via outcome provenance branch.

[Terra trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/terra-main-audit-20261028/guided-actions/M06.A03.json) · [Luna trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/guided-actions/M06.A03.json)

### M12.A02

**App read-intent guard rejects correct read · s1 before execution; same rejection after repair**

Terra emits the exact Preview SMS segmentation action and inputs with a read outcome. The record-noun heuristic demands a mutation. Terra preserves the correct read in repair, and the app rejects it again. The handler never executes.

Exact read plan → false write-intent error → correct read repair → repeated guard rejection.

[Terra trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/terra-main-audit-20261028/guided-actions/M12.A02.json) · [Luna trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/guided-actions/M12.A02.json)

### M13.A03

**App identity guard ignores explicit recipient ID · After correct s1 plan, before send execution**

The send plan uses the exact supplied contactId=ct_31, subject and body. The app scans Sarah in the email body, finds two contacts and asks which one despite the explicit target ID. It reproduces Luna’s failure.

Exact send plan → body name linked to two contacts → spurious identity question → no email sent.

[Terra trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/terra-main-audit-20261028/guided-actions/M13.A03.json) · [Luna trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/guided-actions/M13.A03.json)

### M13.A02

**App read-intent guard rejects correct read · s1 before execution; same rejection after repair**

Terra emits the exact Preview email action and inputs with a read outcome. The record-noun heuristic demands a mutation. Terra preserves the correct read in repair, and the app rejects it again. The handler never executes.

Exact read plan → false write-intent error → correct read repair → repeated guard rejection.

[Terra trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/terra-main-audit-20261028/guided-actions/M13.A02.json) · [Luna trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/guided-actions/M13.A02.json)

### M29.A09

**App read-intent guard rejects correct receipt read · s1 before execution; repeated guard rejection after repair**

Terra correctly requests Generate payment receipt for the supplied payment as a read. The record-noun heuristic incorrectly demands a mutation. Repair leaves the same read action but relabels its outcome as change, then fails the read/change contract. No receipt handler executes. This repeats the Luna failure.

Exact receipt read → false write-intent error → outcome changed to change without changing the read action → read/change contradiction.

[Terra trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/terra-main-audit-20261028/guided-actions/M29.A09.json) · [Luna trace](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/luna-main-audit-20261028/guided-actions/M29.A09.json)

## Interpretation and limits

The app was not changed between runs. Compare shared app-guard failures separately from model planning failures. Similar final failures can originate at different steps, and a passing larger-model sample does not remove a deterministic app bug. For refundable balance, tax calculation and member access, Terra encountered the same false read-intent errors but recovered via look → answer; these passes demonstrate recovery, not removal of the app defect. A controlled repeated comparison would be needed to estimate stable model differences.

End-to-end guided review applies exactly the same additional rules to both models: successful final status and no unrequested non-read handler attempt, including failed attempts. Raw and reviewed results remain separate. Subscription dollar cost is unavailable; there was no API-key billing or fallback model.

Latency is descriptive only: Terra uses the concurrency recorded in its manifests, while Luna resumed with varying concurrency. The saved-report comparison scenario checks action presence rather than exact period totals, and the SMS opt-out case fails an exact-action assertion despite reaching the requested contact state. These grading limits are retained and labeled; reported passes are not an exhaustive manual correctness audit. The earlier 2,601 automated checks and 500 direct-handler oracles were not rerun because production code and grading fixtures are unchanged; source hashes and scenario fingerprint were verified instead.

Full paired records: [comparison.json](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/terra-main-audit-20261028/comparison.json) · [CSV](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/terra-main-audit-20261028/comparison.csv). Configuration and source manifest: [workflow manifest](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/terra-main-audit-20261028/main-baseline-manifest.json) · [comparison provenance](/Users/tejas/.codex/worktrees/luna-main-audit-20261028/highlevel-ask-ai-qwen/eval/results/terra-main-audit-20261028/comparison-provenance.json).

Model identity and low effort support were checked against [official Terra documentation](https://developers.openai.com/api/docs/models/gpt-6.1-terra). This report’s performance claims come from the local audit, not vendor benchmarks.
