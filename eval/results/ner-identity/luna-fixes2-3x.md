# NER identity eval — luna-fixes2-3x

2026-11-01T17:10:51.849Z · eval/ner-identity/cases.v2.json v2 · 59 cases · `--setups 4 --pipelines classic --repeat 3 --label luna-fixes2-3x` · git ba4b44d

Sidecar http://127.0.0.1:8092/health/ready: `{"code":"0.3.0+00500bf","model":"gliner_small_v21_base@4e091416cf7c","index":"seed:2e29612be4ced38e"}`


| | `4-embed.classic.luna` |
|---|---|
| planner | codex-cli gpt-6-luna |
| repeats | 3 |
| **pass rate** | **170/176 (96.6%)** |
| cases passing every repeat | 54/59 |
| **wrong-record runs** (must be 0) | **0** |
| **unasked guesses on ambiguous cases** (must be 0) | **0** |
| failures: wrong-record | 0 |
| failures: unasked-guess | 0 |
| failures: unneeded-question | 0 |
| failures: missed-question | 1 |
| failures: unanswerable-question | 1 |
| failures: missing-action | 0 |
| failures: invented-reference | 0 |
| failures: wrong-action | 0 |
| failures: omitted-change | 0 |
| failures: bad-arguments | 2 |
| failures: other | 3 |
| asked → finished task | 56/59 |
| infra runs (left out) | 1 |
| model calls / turn (max) | 1.18 (5) |
| tokens / turn in (cached) / out | 18680 (9035) / 158 |
| cost / turn | subscription |
| latency p50 / p95 | 5418 / 18881 ms |
| ner calls by embed | on 209 |

Pass by category:

| category (cases) | `4-embed.classic.luna` |
|---|---|
| aggregate (6) | 17/18 |
| create-existing (5) | 14/14 |
| quoted (5) | 15/15 |
| message-body (5) | 15/15 |
| missing-lookalike (6) | 16/18 |
| duplicate (8) | 22/24 |
| typo (6) | 17/18 |
| email (6) | 18/18 |
| scoped (6) | 18/18 |
| non-english (6) | 18/18 |

## `4-embed.classic.luna`: failing runs

- `agg-acme-count` (filter → no record) **other**: reply: missing /\b3\b|\bthree\b/ · ended failed
- `create-rosa-ito` (create+warn → no record) **infra provider**: state: SELECT count(*) FROM contacts WHERE json_extract(data,'$.name')='Rosa Ito' → 1, wanted 2 · no warning that Rosa Ito already exists
- `dup-qualify-kai` (ask → ask) **bad-arguments**: ended failed
- `dup-qualify-kai` (ask → ask) **unanswerable-question, bad-arguments**: ended needs_clarification
- `missing-marta-patel` (not_found → ask) **other**: did not say Marta Patel wasn't found
- `missing-victor-browning` (not_found → no record) **other**: did not say Victor Browning wasn't found
- `typo-tag-elena` (ask → no record) **missed-question**: did not ask · ended failed

