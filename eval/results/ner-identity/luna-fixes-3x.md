# NER identity eval — luna-fixes-3x

2026-11-01T16:45:20.198Z · eval/ner-identity/cases.v2.json v2 · 59 cases · `--setups 4 --pipelines classic --repeat 3 --label luna-fixes-3x` · git 6f02070

Sidecar http://127.0.0.1:8092/health/ready: `{"code":"0.3.0+00500bf","model":"gliner_small_v21_base@4e091416cf7c","index":"seed:2e29612be4ced38e"}`


| | `4-embed.classic.luna` |
|---|---|
| planner | codex-cli gpt-6-luna |
| repeats | 3 |
| **pass rate** | **170/174 (97.7%)** |
| cases passing every repeat | 55/59 |
| **wrong-record runs** (must be 0) | **0** |
| **unasked guesses on ambiguous cases** (must be 0) | **0** |
| failures: wrong-record | 0 |
| failures: unasked-guess | 0 |
| failures: unneeded-question | 0 |
| failures: missed-question | 2 |
| failures: unanswerable-question | 1 |
| failures: missing-action | 0 |
| failures: invented-reference | 0 |
| failures: wrong-action | 0 |
| failures: omitted-change | 1 |
| failures: bad-arguments | 1 |
| failures: other | 0 |
| asked → finished task | 52/53 |
| infra runs (left out) | 3 |
| model calls / turn (max) | 1.23 (5) |
| tokens / turn in (cached) / out | 20033 (9234) / 168 |
| cost / turn | subscription |
| latency p50 / p95 | 6839 / 21226 ms |
| ner calls by embed | on 209 |

Pass by category:

| category (cases) | `4-embed.classic.luna` |
|---|---|
| aggregate (6) | 18/18 |
| create-existing (5) | 15/15 |
| quoted (5) | 15/15 |
| message-body (5) | 15/15 |
| missing-lookalike (6) | 18/18 |
| duplicate (8) | 21/23 |
| typo (6) | 15/16 |
| email (6) | 18/18 |
| scoped (6) | 17/18 |
| non-english (6) | 18/18 |

## `4-embed.classic.luna`: failing runs

- `dup-qualify-kai` (ask → no record) **infra provider**: did not ask · ended failed
- `dup-qualify-kai` (ask → ask) **unanswerable-question, bad-arguments**: ended needs_clarification
- `dup-tag-priya` (ask → no record) **missed-question**: did not ask · ended failed
- `scoped-tag-zoe-umbrella` (bind → no record) **omitted-change**: ended failed
- `typo-email-omar` (ask → no record) **infra provider**: reply: missing /omar\.larsen@hooli\.example/ · did not ask · ended failed
- `typo-note-rosa` (ask → no record) **infra provider**: did not ask · ended failed
- `typo-tag-elena` (ask → no record) **missed-question**: did not ask · ended failed

