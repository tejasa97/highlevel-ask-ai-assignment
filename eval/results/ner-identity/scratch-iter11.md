# NER identity eval — scratch-iter11

> **DIRTY TREE**: written with uncommitted changes (`--allow-dirty`). Not a baseline.

2026-11-01T15:02:48.799Z · eval/ner-identity/cases.v2.json v2 · 59 cases · `--setups 4 --pipelines classic --label scratch-iter11 --allow-dirty` · git 60502e4 (dirty)

Sidecar http://127.0.0.1:8092/health/ready: `{"code":"0.3.0+00500bf","model":"gliner_small_v21_base@4e091416cf7c","index":"seed:2e29612be4ced38e"}`


| | `4-embed.classic.luna` |
|---|---|
| planner | codex-cli gpt-6-luna |
| repeats | 1 |
| **pass rate** | **59/59 (100%)** |
| cases passing every repeat | 59/59 |
| **wrong-record runs** (must be 0) | **0** |
| **unasked guesses on ambiguous cases** (must be 0) | **0** |
| failures: wrong-record | 0 |
| failures: unasked-guess | 0 |
| failures: unneeded-question | 0 |
| failures: missed-question | 0 |
| failures: unanswerable-question | 0 |
| failures: missing-action | 0 |
| failures: invented-reference | 0 |
| failures: wrong-action | 0 |
| failures: omitted-change | 0 |
| failures: bad-arguments | 0 |
| failures: other | 0 |
| asked → finished task | 20/20 |
| infra runs (left out) | 0 |
| model calls / turn (max) | 1.24 (4) |
| tokens / turn in (cached) / out | 19577 (9935) / 172 |
| cost / turn | subscription |
| latency p50 / p95 | 6611 / 21046 ms |
| ner calls by embed | on 71 |

Pass by category:

| category (cases) | `4-embed.classic.luna` |
|---|---|
| aggregate (6) | 6/6 |
| create-existing (5) | 5/5 |
| quoted (5) | 5/5 |
| message-body (5) | 5/5 |
| missing-lookalike (6) | 6/6 |
| duplicate (8) | 8/8 |
| typo (6) | 6/6 |
| email (6) | 6/6 |
| scoped (6) | 6/6 |
| non-english (6) | 6/6 |

## `4-embed.classic.luna`: failing runs

none

