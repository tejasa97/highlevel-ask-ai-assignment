# Luna framing verification — 2026-10-23

**Less initial input is verified. A general quality or overall token-use gain is not established.**

Completed 207 live scenario runs with **zero infrastructure failures**: the same 23 scenarios × three repeats × three arms, using `gpt-6-luna`, low reasoning and Codex CLI 0.159.0. The primary score requires the original checks to pass, no infrastructure error, and an observed injected email-provider fault for the outage case. This is a local subscription experiment, not a vendor API benchmark.

| Configuration | Verified passes | Cases passing all 3 | Planner call p50 / p95 |
|---|---:|---:|---:|
| Current CLI | 38/69 (55.1%) | 6/23 | 8.46s / 11.74s |
| Warm, same framing | 39/69 (56.5%) | 10/23 | 6.30s / 8.73s |
| Warm, partial cleanup | 45/69 (65.2%) | 9/23 | 6.24s / 9.53s |

Warm steady-state excludes each server's first call. CLI measurements include its normal repeated process creation and shutdown. Model calls, search/repair rounds, and native continuations are counted, not hidden. All arms used the same transparent recorder and sequential rotating order.

## Input and isolation: verified, partial

On 61 matched first planner calls that each needed only one provider request, partial cleanup saved a mean **689.0 input tokens** (7.1%), from 9714.1 to 9025.1. The narrow setup fixture saved about 12%; the real scenarios have longer prompts, so their percentage saving is smaller. **Across all 69 workflows, however, total reported input increased 5.0% versus the warm equivalent** (1,034,233 versus 984,732), because native continuations and app repair/search rounds also consume input.

Removed through native controls: the five-skill catalog/instructions; cwd, shell and filesystem-root context; and the nested `apply_patch` declaration. Retained: our exact custom instruction and user strings and schema; read-only policy; current date/timezone; generic permissions/collaboration/multi-agent instructions; ten outer native tool definitions with automatic tool choice. Empty mode instructions and disabled feature flags did not remove all of that framing. A clean tool-free API call was not achieved.

Every captured initial request preserves the model, low reasoning, custom strings and schema. Custom instructions are a developer message, as in the existing CLI; user text is a user message. All arms retain native strict JSON-schema output. Every planner invocation has a distinct native context key and no preceding assistant/tool-output history in its initial request. Our app's own follow-up context remains exactly in its original user string. Native continuations legitimately reference previous responses rather than resending the initial prompt; equality checks apply to the initial request.

## Quality: compare cleanup against the warm equivalent

Partial cleanup changed the primary success rate by **+8.7 percentage points** versus the warm equivalent. The 95% bootstrap interval, resampling whole scenario types, is **[-4.3, +23.2] points**. Paired run wins: 12 for cleanup versus 6 for the equivalent configuration. Exact run-level McNemar p=0.2379, but repeats of one scenario are dependent. The case-level all-repeats-pass comparison has p=1.0000. Comparisons are exploratory, without multiplicity adjustment. No scenario tuning followed the cohort.

The interval includes zero: the observed lift is inconclusive, not proof that cleanup improves planning.

The post-hoc audit finds **38/69 successful runs without observed native-tool attempts in each warm arm**. Thus the headline outcome lift does not establish cleaner instruction following. Fewer tokens in an initial request are not sufficient evidence of better instruction following. Native tool attempts and continuations occurred below ordinary adapter item events. In the cleaned arm the host was disabled and returned an explicit rejection, after which Luna could continue. Original final-outcome scores stay intact; the additional tool-clean scores below are a post-hoc audit, not a replacement primary metric.

| Configuration | Native continuation requests | Native tool-attempt calls | Passes with no observed native tool attempt | Total reported input tokens |
|---|---:|---:|---:|---:|
| Current CLI | 4 | 4 | 34/69 | 1,009,515 |
| Warm, same framing | 2 | 2 | 38/69 | 984,732 |
| Warm, partial cleanup | 12 | 11 | 38/69 | 1,034,233 |

Token totals include app search/repair and native helper rounds. They are CLI-reported work, not a subscription invoice or a dollar saving. Dollar cost is unknown (`subscription`, null), not zero.

## Performance: measured benefit, limited attribution

- Current CLI → Warm, same framing: median paired first-call saving 2.31s; mean 2.30s, over 69 identical custom requests. For pairs where both calls were uncached, median saving 2.87s (3 pairs). Median dispatch-time saving 0.01s.
- Warm, same framing → Warm, partial cleanup: median paired first-call saving 0.16s; mean 0.11s, over 69 identical custom requests. For pairs where both calls were uncached, median saving 0.08s (7 pairs). Median dispatch-time saving 0.14s.

Request dispatch is invocation to the first generating request observed at the relay. Remaining time includes provider/network work, response handling and local teardown; it is not pure generation. Thus the total latency difference must not be described entirely as saved startup or faster model inference. Output lengths, native continuations, shared provider load and cache hits vary. The two native interfaces also have different client metadata. The warm equivalent is the useful transport control; cleanup must be assessed separately against it.

## Every scenario: verified passes out of 3

| Scenario | Current CLI | Warm equivalent | Warm cleanup |
|---|---:|---:|---:|
| ambiguous-two-sarahs | 2/3 | 3/3 | 3/3 |
| ambiguous-zoe-then-answer | 1/3 | 0/3 | 1/3 |
| direct-task-create | 2/3 | 3/3 | 3/3 |
| direct-opportunity-stage | 3/3 | 3/3 | 3/3 |
| direct-campaign-pause | 0/3 | 0/3 | 2/3 |
| direct-tag-rename | 1/3 | 2/3 | 2/3 |
| direct-payment-request | 2/3 | 3/3 | 2/3 |
| direct-card-refund-request | 2/3 | 1/3 | 1/3 |
| direct-appointment-reschedule | 2/3 | 1/3 | 1/3 |
| failure-dnd-contact | 0/3 | 0/3 | 3/3 |
| failure-email-provider-down | 2/3 | 3/3 | 2/3 |
| failure-deactivated-assignee | 3/3 | 3/3 | 3/3 |
| followup-task-amend | 1/3 | 0/3 | 2/3 |
| followup-void-draft-invoice | 1/3 | 2/3 | 1/3 |
| indirect-cover-for-lucia | 2/3 | 1/3 | 3/3 |
| indirect-chase-late-payers | 0/3 | 0/3 | 0/3 |
| indirect-who-is-waiting | 3/3 | 3/3 | 3/3 |
| indirect-noah-helps-sales | 0/3 | 0/3 | 0/3 |
| multi-facebook-leads | 3/3 | 3/3 | 2/3 |
| multi-email-and-task | 0/3 | 0/3 | 0/3 |
| multi-lost-deal-with-note | 3/3 | 3/3 | 3/3 |
| multi-bulk-archive-declined | 2/3 | 2/3 | 2/3 |
| unsupported-linkedin-post | 3/3 | 3/3 | 3/3 |

## Evidence and scope

The protocol was committed before the cohort in [the frozen plan](../../docs/CODEX-FRAMING-EXPERIMENT.md), at `ba2280d`. Tracked source/seed/scenario hashes are included in the JSON evidence. The recorded dirty flag was a generated sidecar, not a change to the frozen planner implementation. Calibration/protocol probes are retained separately and are not included in the 207 outcomes. Initial calibration corrected handling of a user-message notification before the protocol was frozen.

[Structured summary](codex-framing-verification-20261023.json) · [full request/reply evidence archive](codex-framing-evidence-20261023.tar.gz). The archive contains the full cohort report, expected prompt/schema fixtures, raw client request bodies, source hashes and preflight captures. It contains no authentication headers or credential files. Captures show client-side requests; server-side additions cannot be inspected.

The experiment used native [Codex app-server controls](https://learn.chatgpt.com/docs/app-server), fresh ephemeral threads, normal CLI-managed login and per-thread skill settings. No raw OAuth API client, API-key fallback, production provider change, or default model change was made. The optional OpenAI-shaped HTTP shim was not used: its presence cannot explain these results.

Recommendation: keep the warm adapter as a transport candidate. Partial cleanup is verified initial-input hygiene; these results do not support shipping it as a quality or total-token optimization. Do not promise API equivalence from it. Any production adapter needs a deliberate policy for native tool attempts and regression coverage beyond these 23 workflow types.

Offline verification: 2,299 tests pass with no skips/failures, including four capture-parser checks for large/split/fragmented Unicode frames and compression rejection. TypeScript typecheck passes. All 304 frozen tracked input hashes match after the cohort. These offline checks are separate from the live model outcomes above.
