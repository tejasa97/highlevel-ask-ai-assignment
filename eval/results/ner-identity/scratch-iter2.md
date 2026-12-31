# NER identity eval — scratch-iter2

> **DIRTY TREE**: written with uncommitted changes (`--allow-dirty`). Not a baseline.

2026-11-01T14:09:24.924Z · eval/ner-identity/cases.v2.json v2 · 59 cases · `--setups 4 --pipelines classic --label scratch-iter2 --allow-dirty` · git 60502e4 (dirty)

Sidecar http://127.0.0.1:8092/health/ready: `{"code":"0.3.0+00500bf","model":"gliner_small_v21_base@4e091416cf7c","index":"seed:2e29612be4ced38e"}`


| | `4-embed.classic.luna` |
|---|---|
| planner | codex-cli gpt-6-luna |
| repeats | 1 |
| **pass rate** | **39/45 (86.7%)** |
| cases passing every repeat | 39/45 |
| **wrong-record runs** (must be 0) | **0** |
| **unasked guesses on ambiguous cases** (must be 0) | **0** |
| failures: wrong-record | 0 |
| failures: unasked-guess | 0 |
| failures: unneeded-question | 2 |
| failures: missed-question | 1 |
| failures: unanswerable-question | 0 |
| failures: missing-action | 0 |
| failures: invented-reference | 0 |
| failures: wrong-action | 0 |
| failures: omitted-change | 2 |
| failures: bad-arguments | 0 |
| failures: other | 3 |
| asked → finished task | 7/9 |
| infra runs (left out) | 14 |
| model calls / turn (max) | 1.57 (5) |
| tokens / turn in (cached) / out | 23939 (10797) / 210 |
| cost / turn | subscription |
| latency p50 / p95 | 6232 / 27574 ms |
| ner calls by embed | on 56 |

Pass by category:

| category (cases) | `4-embed.classic.luna` |
|---|---|
| aggregate (6) | 4/6 |
| create-existing (5) | 4/5 |
| quoted (5) | 5/5 |
| message-body (5) | 5/5 |
| missing-lookalike (6) | 6/6 |
| duplicate (8) | 2/2 |
| typo (6) | - |
| email (6) | 4/5 |
| scoped (6) | 5/6 |
| non-english (6) | 4/5 |

## `4-embed.classic.luna`: failing runs

- `agg-acme-count` (filter → no record) **other**: reply: missing /\b3\b|\bthree\b/ · ended failed
- `agg-stark-count` (filter → no record) **other**: reply: missing /\b5\b|\bfive\b/ · ended failed
- `create-marcus-lee` (create+warn → no record) **other**: state: SELECT count(*) FROM contacts WHERE json_extract(data,'$.name')='Marcus Lee' → 1, wanted 2 · no warning that Marcus Lee already exists
- `dup-assign-femi` (ask → no record) **infra provider**: did not ask · ended failed
- `dup-email-hiro` (ask → no record) **infra provider**: did not ask · ended failed
- `dup-qualify-kai` (ask → no record) **infra provider**: did not ask · ended failed
- `dup-tag-priya` (ask → ask) **infra provider**: ended failed
- `dup-task-nina` (ask → ask) **infra provider**: ended failed
- `dup-text-sarah-gmail` (ask → ask) **infra provider**: ended failed
- `email-note-rosa` (bind → no record) **infra provider**: ended failed
- `email-text-sarah-gmail` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `intl-tag-soren` (bind → no record) **infra provider**: ended failed
- `intl-unaccented-jose` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `scoped-zoe-acme-none` (ask → no record) **missed-question**: did not ask · ended partial
- `typo-assign-yusuf` (ask → no record) **infra provider**: did not ask · ended failed
- `typo-email-omar` (ask → no record) **infra provider**: reply: missing /omar\.larsen@hooli\.example/ · did not ask · ended failed
- `typo-lead-grace` (ask → no record) **infra provider**: did not ask · ended failed
- `typo-note-rosa` (ask → no record) **infra provider**: did not ask · ended failed
- `typo-tag-elena` (ask → no record) **infra provider**: did not ask · ended failed
- `typo-task-marcus` (ask → no record) **infra provider**: did not ask · ended failed

