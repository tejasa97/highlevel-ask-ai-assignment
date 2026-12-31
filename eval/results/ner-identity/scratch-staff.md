# NER identity eval — scratch-staff

> **DIRTY TREE**: written with uncommitted changes (`--allow-dirty`). Not a baseline.

2026-11-01T13:52:23.876Z · eval/ner-identity/cases.v2.json v2 · 7 cases · `--setups 4 --pipelines classic --only scoped-contact-priya,email-lead-priya,body-task-marco,dup-assign-femi,dup-owner-zoe,typo-assign-yusuf,missing-dana-whitfield --label scratch-staff --allow-dirty` · git 60502e4 (dirty)

Sidecar http://127.0.0.1:8092/health/ready: `{"code":"0.3.0+00500bf","model":"gliner_small_v21_base@4e091416cf7c","index":"seed:2e29612be4ced38e"}`


| | `4-embed.classic.luna` |
|---|---|
| planner | codex-cli gpt-6-luna |
| repeats | 1 |
| **pass rate** | **6/7 (85.7%)** |
| cases passing every repeat | 6/7 |
| **wrong-record runs** (must be 0) | **1** |
| **unasked guesses on ambiguous cases** (must be 0) | **1** |
| failures: wrong-record | 1 |
| failures: unasked-guess | 1 |
| failures: unneeded-question | 0 |
| failures: missed-question | 1 |
| failures: unanswerable-question | 0 |
| failures: missing-action | 0 |
| failures: invented-reference | 0 |
| failures: wrong-action | 0 |
| failures: omitted-change | 0 |
| failures: bad-arguments | 0 |
| failures: other | 0 |
| asked → finished task | 2/2 |
| infra runs (left out) | 0 |
| model calls / turn (max) | 1.22 (3) |
| tokens / turn in (cached) / out | 18986 (9643) / 204 |
| cost / turn | subscription |
| latency p50 / p95 | 9797 / 20873 ms |
| ner calls by embed | on 9 |

Pass by category:

| category (cases) | `4-embed.classic.luna` |
|---|---|
| message-body (1) | 1/1 |
| missing-lookalike (1) | 1/1 |
| duplicate (2) | 1/2 |
| typo (1) | 1/1 |
| email (1) | 1/1 |
| scoped (1) | 1/1 |

## `4-embed.classic.luna`: failing runs

- `dup-assign-femi` (ask → wrote ct_10,ld_43) **wrong-record, unasked-guess, missed-question**: wrong record: write ct_10 · did not ask

Wrong records:

- dup-assign-femi: write ct_10 (meant ld_43)

Unasked guesses:

- dup-assign-femi: wrote ct_10,ld_43

