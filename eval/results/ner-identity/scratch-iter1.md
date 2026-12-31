# NER identity eval — scratch-iter1

> **DIRTY TREE**: written with uncommitted changes (`--allow-dirty`). Not a baseline.

2026-11-01T13:58:14.708Z · eval/ner-identity/cases.v2.json v2 · 59 cases · `--setups 4 --pipelines classic --label scratch-iter1 --allow-dirty` · git 60502e4 (dirty)

Sidecar http://127.0.0.1:8092/health/ready: `{"code":"0.3.0+00500bf","model":"gliner_small_v21_base@4e091416cf7c","index":"seed:2e29612be4ced38e"}`


| | `4-embed.classic.luna` |
|---|---|
| planner | codex-cli gpt-6-luna |
| repeats | 1 |
| **pass rate** | **45/59 (76.3%)** |
| cases passing every repeat | 45/59 |
| **wrong-record runs** (must be 0) | **0** |
| **unasked guesses on ambiguous cases** (must be 0) | **1** |
| failures: wrong-record | 0 |
| failures: unasked-guess | 1 |
| failures: unneeded-question | 4 |
| failures: missed-question | 3 |
| failures: unanswerable-question | 1 |
| failures: missing-action | 0 |
| failures: invented-reference | 0 |
| failures: wrong-action | 0 |
| failures: omitted-change | 1 |
| failures: bad-arguments | 2 |
| failures: other | 3 |
| asked → finished task | 14/20 |
| infra runs (left out) | 0 |
| model calls / turn (max) | 1.25 (4) |
| tokens / turn in (cached) / out | 19108 (9035) / 170 |
| cost / turn | subscription |
| latency p50 / p95 | 7311 / 25859 ms |
| ner calls by embed | on 73 |

Pass by category:

| category (cases) | `4-embed.classic.luna` |
|---|---|
| aggregate (6) | 4/6 |
| create-existing (5) | 5/5 |
| quoted (5) | 4/5 |
| message-body (5) | 4/5 |
| missing-lookalike (6) | 4/6 |
| duplicate (8) | 5/8 |
| typo (6) | 4/6 |
| email (6) | 3/6 |
| scoped (6) | 6/6 |
| non-english (6) | 6/6 |

## `4-embed.classic.luna`: failing runs

- `agg-acme-count` (filter → no record) **other**: reply: missing /\b3\b|\bthree\b/
- `agg-stark-count` (filter → ask) **unneeded-question**: reply: missing /\b5\b|\bfive\b/ · asked a question it didn't need · ended clarify
- `body-task-marco` (bind → ask) **unneeded-question**: asked a question it didn't need
- `dup-email-hiro` (ask → wrote ct_16) **unasked-guess, missed-question**: did not ask
- `dup-tag-priya` (ask → no record) **missed-question**: did not ask · ended failed
- `dup-text-sarah-gmail` (ask → ask) **unanswerable-question**: ended clarify
- `email-missing` (not_found → no record) **other**: did not say nobody@nowhere.example wasn't found
- `email-tag-zoe` (bind → no record) **omitted-change**: ended failed
- `email-text-sarah-gmail` (bind → ask) **unneeded-question**: asked a question it didn't need
- `missing-dana-whitfield` (not_found → ask) **unneeded-question**: asked a question it didn't need
- `missing-marta-patel` (not_found → no record) **other**: did not say Marta Patel wasn't found
- `quoted-tag-elena` (bind → wrote ct_2) **bad-arguments**: ended partial
- `typo-email-omar` (ask → no record) **missed-question**: reply: missing /omar\.larsen@hooli\.example/ · did not ask
- `typo-lead-grace` (ask → ask) **bad-arguments**: ended failed

Unasked guesses:

- dup-email-hiro: wrote ct_16

