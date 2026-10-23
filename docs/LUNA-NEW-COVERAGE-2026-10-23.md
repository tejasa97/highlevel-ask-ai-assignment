# Luna: 75 new module-coverage scenarios — 23 October 2026

## Result

**37/75 passed (49.3%); 38 failed; zero infrastructure failures or unstarted cases.** Each scenario ran once: consistency/flakiness cannot be established. The runner's `flaky: 0` is not evidence of stability with one repeat.

Measured code: `64c9e45a90bfe44ddca7e649a14eb1a613765c7d`, the committed `scenarios/full-module-coverage` snapshot, whose parent is main `d62d534`. This is **not a main-branch evaluation**. The snapshot adds 75 cases, community lookup by name (M43.A02), and comma-separated scenario-directory selection. The other agent's active, dirty checkout was left untouched.

Our isolated branch: `codex/luna-new-coverage-20261023`. History records measured commit `64c9e45`, `dirty: false`, scenario fingerprint **`78173cca5a2c`**. Summary and all 75 run model lists record **`gpt-6-luna`**. Provider: `codex-cli`; reasoning: `low`; concurrency: 4. The generic tier label `strong` selects the explicitly configured Luna model, not Sol. No source, seed, prompt or scenario changes, failure reruns, replay cache, baseline, Claude calls, Sol calls or unit tests were performed for this evaluation. Normal provider prompt caching remained enabled; it is not evaluation-response replay.

Raw evidence: [results](../eval/results/scenarios-luna-new-coverage-20261023-1x.json), [history](../eval/results/history.jsonl). Subscription dollar cost is unavailable, not zero.

## Breakdown

| Scenario file | Passed | Rate |
|---|---:|---:|
| commerce-site.json | 8/17 | 47.1% |
| comms-automation.json | 10/21 | 47.6% |
| community-reports.json | 5/11 | 45.5% |
| crm-config.json | 6/13 | 46.2% |
| scheduling.json | 8/13 | 61.5% |
| **Total** | **37/75** | **49.3%** |

| Category | Passed | Rate |
|---|---:|---:|
| Direct | 18/34 | 52.9% |
| Indirect | 2/10 | 20.0% |
| Multi-step | 8/15 | 53.3% |
| Expected failure | 6/11 | 54.5% |
| Ambiguous | 1/1 | 100% |
| Follow-up | 1/3 | 33.3% |
| Unsupported | 1/1 | 100% |

End-to-end latency: median **7.988 s**, p95 **25.573 s**; total wall time **236.207 s**. Mean planner rounds: **1.52**; action calls: **1.3** per case. First-reply median: 7.825 s, p95: 23.754 s. These are observed concurrent-run timings, not isolated latency measurements.

## Where it fails

Of the 38 failures, final statuses were 22 `clarify`, 5 `failed`, and 11 `done` with unmet assertions. Failure checks overlap: action missing 32 cases, status 24, state 22, reply 10, unexpected changes 1. Six failed cases contained compile errors, not necessarily their final failure cause. The action-missing checks all say the expected action was offered, but prerequisite lookup helpers were sometimes absent: this does **not** prove retrieval is adequate.

- **Record lookup / missing prerequisite discovery:** `cov-report-run` asked for the saved report ID although the user named Monthly Revenue. Run report M50.A07 was offered, but List saved reports M50.A03 was absent; the latter supports `query` and could discover the ID. Luna did not request that missing tool. Similar questions ask users for calendar, asset, website or booking-page IDs. Some helpers need better retrieval coverage; planner recovery also needs improvement.
- **Stopping after the lookup:** `cov-report-top-rep` had both M50.A03 and M50.A07, successfully found the exact report, but returned its definition instead of running it. `cov-report-compare-periods`, `cov-workflow-pause`, and `cov-smartlist-count` likewise ended after listing. These are not merely missing-tool failures. Some wording can be interpreted differently (`Show me ... report`), so inspect the expected action as well as outcome before prescribing a fix.
- **Invalid references / invented resolver capabilities:** `cov-funnel-conversion-metrics` first tried unsupported `resolve entity=funnel`, then passed `$s1.items[*].id` (an array) where one funnel ID was required. `cov-pipeline-win-probability` attempted unsupported pipeline resolution, an unsupported `query` argument, and `$s2.stages[?name=Proposal].id`, which is not in the plan reference grammar. `cov-company-merge-duplicates` invented the same filter-style reference syntax.
- **Name used as ID / wrong action:** `cov-template-preview` called Get template M14.A02 with `templateId: "Appointment Reminder"`, failing NOT_FOUND. Preview M14.A09 was offered but not chosen.
- **Wrong object and extra writes:** `cov-company-link-and-assign` created another Northwind Traders (`co_2`) and linked Kofi/assigned Raj there, instead of using the fixture's existing `co_1`. The required link/assignment actions ran, but SQL checks caught the wrong target. List companies M02.A03 was not offered and Luna did not request it.
- **Lost follow-up identity:** `cov-community-join` created Customer Hub correctly, then searched **contacts** for `Customer Hub` on the next turn. The list was empty and `$s2.items[0]` failed. This is a cross-turn entity/reference problem, not an email or permission failure.

### Important scope/confirmation finding

`cov-website-publish-without-home` expected refusal and no changes. Luna instead read the website (M35.A03), selected `pg_1` as its home page (M35.A06), then published it (M35.A09). The recorded sequence includes repeated reads around execution/confirmation. Two records changed, and the scenario failed.

The publication handler still checks for a home page; Luna **satisfied the prerequisite by making an unrequested preparatory change**, rather than bypassing that check. The trace records one external confirmation for **Publish website only**, after the home-page write. The evaluation runner automatically approved that confirmation, as it does by default; this is a simulator result, not a real publication or evidence of ignoring a user's cancellation. The concern is the extra choice/write and its absence from the confirmation preview. A user-facing policy should decide whether choosing a home page requires an explicit question or a combined approval before any write.

Ten of eleven expected-failure cases preserved the checked state; only this website case failed state/no-change checks. However, passing an invariant is not the same as exercising its handler: `cov-community-pin-reply` and `cov-trigger-bind-draft-workflow` passed without action calls. Several failed negative cases merely asked questions instead of reporting the expected domain blocker (for example in-use media or closed survey). Do not describe all failures as unsafe execution, or all negative passes as successful handler validation.

## Coverage and interpretation

The new suite extends planner-scenario coverage to the remaining 17 modules, but does **not** directly exercise every one of the 500 actions. It has 34 direct cases, 15 multi-step cases and four multi-turn cases; 58 scenarios include SQL assertions, 63 include expected-action assertions (77 distinct expected action IDs), 18 include reply assertions, and 20 require no changes. Some tests constrain an exact action, which deserves separate interpretation from matching user-visible behaviour.

For example, `cov-company-who-works-there` returned Priya Nair and Tomas Ruiz using M01.A03 contact search for Northwind Traders. Its only failed assertion requires M02.A10 instead. That is an action-path failure, not clearly a wrong user-visible answer. The raw score remains **37/75**, without retrospective rescoring; not all 38 failures should be described as incorrect real-world outcomes.

The `cov-community-join`/post-and-pin notes say community lookup by name is unavailable; that note is stale relative to this same commit's new M43.A02 name lookup. Definitions were not edited or tuned during this run. These results are development evidence, not a newly sealed holdout after inspection.

Do not combine this 75-case score with the previous 107-case main score as a same-code 182-case result: the measured commit and scenario set differ. This run reinforces that Luna is currently unreliable across newly covered modules, and identifies lookup discovery, execution continuation, reference grammar and approval scope as separate improvement tracks. It does not establish that embeddings alone cause the failures, or that Sol will pass them without its own evaluation.

## Reproduce

From `server/` at pinned commit `64c9e45`:

```sh
PLANNER=codex-cli CODEX_MODEL=gpt-6-luna CODEX_FAST_MODEL=gpt-6-luna CODEX_REASONING=low npm run eval:scenarios -- --scenario-dir eval/module-scenarios/coverage --repeat 1 --concurrency 4 --label luna-new-coverage-20261023-1x
```

No push or pull request was created for this evidence-only branch.
