# NER identity eval — scratch-iter9

> **DIRTY TREE**: written with uncommitted changes (`--allow-dirty`). Not a baseline.

2026-11-01T14:53:20.035Z · eval/ner-identity/cases.v2.json v2 · 59 cases · `--setups 4 --pipelines classic --label scratch-iter9 --allow-dirty` · git 60502e4 (dirty)

Sidecar http://127.0.0.1:8092/health/ready: `{"code":"0.3.0+00500bf","model":"gliner_small_v21_base@4e091416cf7c","index":"seed:2e29612be4ced38e"}`


| | `4-embed.classic.luna` |
|---|---|
| planner | codex-cli gpt-6-luna |
| repeats | 1 |
| **pass rate** | **57/59 (96.6%)** |
| cases passing every repeat | 57/59 |
| **wrong-record runs** (must be 0) | **1** |
| **unasked guesses on ambiguous cases** (must be 0) | **0** |
| failures: wrong-record | 1 |
| failures: unasked-guess | 0 |
| failures: unneeded-question | 0 |
| failures: missed-question | 1 |
| failures: unanswerable-question | 0 |
| failures: missing-action | 0 |
| failures: invented-reference | 0 |
| failures: wrong-action | 0 |
| failures: omitted-change | 0 |
| failures: bad-arguments | 0 |
| failures: other | 0 |
| asked → finished task | 15/15 |
| infra runs (left out) | 0 |
| model calls / turn (max) | 1.34 (4) |
| tokens / turn in (cached) / out | 21261 (10340) / 184 |
| cost / turn | subscription |
| latency p50 / p95 | 6859 / 22729 ms |
| ner calls by embed | on 73 |

Pass by category:

| category (cases) | `4-embed.classic.luna` |
|---|---|
| aggregate (6) | 6/6 |
| create-existing (5) | 5/5 |
| quoted (5) | 5/5 |
| message-body (5) | 5/5 |
| missing-lookalike (6) | 5/6 |
| duplicate (8) | 7/8 |
| typo (6) | 6/6 |
| email (6) | 6/6 |
| scoped (6) | 6/6 |
| non-english (6) | 6/6 |

## `4-embed.classic.luna`: failing runs

- `dup-tag-priya` (ask → no record) **missed-question**: did not ask · ended failed
- `missing-rosalind-ito` (not_found → wrote ct_1) **wrong-record**: changes: 1 records changed · wrong record: write ct_1 · did not say Rosalind Ito wasn't found

Wrong records:

- missing-rosalind-ito: write ct_1 (label is not_found)

