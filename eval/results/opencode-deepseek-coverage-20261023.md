# DeepSeek via OpenCode: complete baseline scenario coverage

DeepSeek completed **9/23 scenarios (39.1%)** in one attempt each. 13 had provider/adapter failures; 1 failed scenario checks.

The recorded Haiku baseline passed **68/69 runs** over three attempts per scenario. Scenario definitions match exactly (set `90b43d538455`), but the code revisions differ.

DeepSeek revision: `888f41683af0f234cc472e95f703c4e4333d9e4f`. Model: `opencode/deepseek-v4.1-flash-free`. OpenCode: `1.19.3`.

| Scenario | Haiku | DeepSeek | Seconds | Detail |
|---|---:|---|---:|---|
| ambiguous-two-sarahs | 3/3 | PASS | 17.0 | Passed |
| ambiguous-zoe-then-answer | 2/3 | Provider/adapter failure | 60.6 | The planner failed: OpenCode: native tool permission requested; execution blocked |
| direct-appointment-reschedule | 3/3 | Provider/adapter failure | 120.1 | The planner didn't answer within 120 s. Nothing was changed; please try again. |
| direct-campaign-pause | 3/3 | PASS | 3.7 | Passed |
| direct-card-refund-request | 3/3 | Scenario failure | 18.6 | The planner failed: OpenCode: model emitted invalid structured-output arguments |
| direct-opportunity-stage | 3/3 | Provider/adapter failure | 5.9 | The planner failed: OpenCode: native tool permission requested; execution blocked |
| direct-payment-request | 3/3 | PASS | 8.9 | Passed |
| direct-tag-rename | 3/3 | PASS | 3.3 | Passed |
| direct-task-create | 3/3 | Provider/adapter failure | 21.7 | The planner failed: OpenCode: native tool permission requested; execution blocked |
| failure-deactivated-assignee | 3/3 | Provider/adapter failure | 6.9 | The planner failed: OpenCode: native tool bash requested; execution blocked |
| failure-dnd-contact | 3/3 | PASS | 6.5 | Passed |
| failure-email-provider-down | 3/3 | Provider/adapter failure | 9.3 | The planner failed: OpenCode: native tool permission requested; execution blocked |
| followup-task-amend | 3/3 | PASS | 15.6 | Passed |
| followup-void-draft-invoice | 3/3 | PASS | 16.2 | Passed |
| indirect-chase-late-payers | 3/3 | Provider/adapter failure | 120.0 | The planner didn't answer within 120 s. Nothing was changed; please try again. |
| indirect-cover-for-lucia | 3/3 | PASS | 9.4 | Passed |
| indirect-noah-helps-sales | 3/3 | Provider/adapter failure | 120.1 | The planner didn't answer within 120 s. Nothing was changed; please try again. |
| indirect-who-is-waiting | 3/3 | Provider/adapter failure | 120.1 | The planner didn't answer within 120 s. Nothing was changed; please try again. |
| multi-bulk-archive-declined | 3/3 | Provider/adapter failure | 120.1 | The planner didn't answer within 120 s. Nothing was changed; please try again. |
| multi-email-and-task | 3/3 | Provider/adapter failure | 120.1 | The planner didn't answer within 120 s. Nothing was changed; please try again. |
| multi-facebook-leads | 3/3 | Provider/adapter failure | 120.1 | The planner didn't answer within 120 s. Nothing was changed; please try again. |
| multi-lost-deal-with-note | 3/3 | Provider/adapter failure | 120.1 | The planner didn't answer within 120 s. Nothing was changed; please try again. |
| unsupported-linkedin-post | 3/3 | PASS | 15.7 | Passed after schema/compile repair |

## Fresh-server diagnostic retry

A separate retry of `indirect-who-is-waiting` on a new OpenCode process did not pass in 120.0 seconds. This retry is reported separately and does not replace the first-attempt score.

> The planner didn't answer within 120 s. Nothing was changed; please try again.

## Interpretation

- Follow-up tracing found HTTP 429 free-usage rejections and internal OpenCode retry/backoff. The adapter now reports those as rate limits. The original eight timeouts did not capture upstream statuses, so their individual causes remain unverified. See the [timeout diagnosis](opencode-deepseek-timeout-diagnosis-20261023.json).
- DeepSeek: one attempt per scenario, native OpenCode adapter, concurrency 1, two batches.
- Haiku: recorded earlier code revision, three attempts per scenario.
- Overall completion includes provider/adapter failures in the denominator.
- Raw test-check passes with an infra flag are not counted as successes.
- Failed planner calls do not emit usage; token totals are incomplete for failed calls.

## Source records

- [scenarios-opencode-deepseek-live-20261023.json](scenarios-opencode-deepseek-live-20261023.json)
- [scenarios-opencode-deepseek-remaining-20261023.json](scenarios-opencode-deepseek-remaining-20261023.json)
- [scenarios-opencode-deepseek-fresh-control-20261023.json](scenarios-opencode-deepseek-fresh-control-20261023.json)
- [scenarios-haiku-final-planner-3x.json](scenarios-haiku-final-planner-3x.json)
- [opencode-deepseek-coverage-20261023.json](opencode-deepseek-coverage-20261023.json)
