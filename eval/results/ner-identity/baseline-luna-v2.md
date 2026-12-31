# NER identity eval — baseline-luna-v2

2026-11-01T13:43:16.594Z · eval/ner-identity/cases.v2.json v2 · 59 cases · `--repeat 3 --label baseline-luna-v2` · git 00500bf

Sidecar http://127.0.0.1:8092/health/ready: `{"code":"0.3.0+00500bf","model":"gliner_small_v21_base@4e091416cf7c","index":"seed:2e29612be4ced38e"}`

- `1-off.staged.luna`: **pending F (orchestration adds PLANNER_PIPELINE=staged)**
- `2-resolver.staged.luna`: **pending F (orchestration adds PLANNER_PIPELINE=staged)**
- `3-gliner.staged.luna`: **pending F (orchestration adds PLANNER_PIPELINE=staged)**
- `4-embed.staged.luna`: **pending F (orchestration adds PLANNER_PIPELINE=staged)**
- `3-gliner.classic.luna`: **invalid** — NER_EMBED=off but 220/220 ner calls reported embed unknown
- `4-embed.classic.luna`: **invalid** — NER_EMBED=on but 213/213 ner calls reported embed unknown

| | `1-off.classic.luna` | `2-resolver.classic.luna` | `3-gliner.classic.luna` | `4-embed.classic.luna` |
|---|---|---|---|---|
| planner | codex-cli gpt-6-luna | codex-cli gpt-6-luna | codex-cli gpt-6-luna | codex-cli gpt-6-luna |
| repeats | 3 | 3 | 3 | 3 |
| **pass rate** | **102/177 (57.6%)** | **91/177 (51.4%)** | **113/177 (63.8%)** | **117/177 (66.1%)** |
| cases passing every repeat | 30/59 | 27/59 | 35/59 | 34/59 |
| **wrong-record runs** (must be 0) | **6** | **2** | **1** | **2** |
| **unasked guesses on ambiguous cases** (must be 0) | **12** | **8** | **7** | **8** |
| failures: wrong-record | 6 | 2 | 1 | 2 |
| failures: unasked-guess | 12 | 8 | 7 | 8 |
| failures: unneeded-question | 4 | 21 | 23 | 16 |
| failures: missed-question | 30 | 17 | 15 | 14 |
| failures: unanswerable-question | 2 | 10 | 12 | 11 |
| failures: missing-action | 0 | 0 | 0 | 0 |
| failures: invented-reference | 0 | 0 | 0 | 0 |
| failures: wrong-action | 0 | 0 | 0 | 0 |
| failures: omitted-change | 8 | 18 | 15 | 10 |
| failures: bad-arguments | 2 | 5 | 4 | 4 |
| failures: other | 33 | 33 | 10 | 15 |
| asked → finished task | 20/26 | 23/59 | 20/58 | 29/59 |
| infra runs (left out) | 0 | 0 | 0 | 0 |
| model calls / turn (max) | 1.92 (7) | 1.5 (7) | 1.44 (7) | 1.39 (6) |
| tokens / turn in (cached) / out | 29976 (12940) / 262 | 23274 (10780) / 199 | 23110 (11103) / 195 | 21591 (10209) / 188 |
| cost / turn | subscription | subscription | subscription | subscription |
| latency p50 / p95 | 9308 / 31616 ms | 6965 / 27159 ms | 7099 / 26212 ms | 7397 / 27008 ms |
| ner calls by embed | - | - | unknown 220 | unknown 213 |

Pass by category:

| category (cases) | `1-off.classic.luna` | `2-resolver.classic.luna` | `3-gliner.classic.luna` | `4-embed.classic.luna` |
|---|---|---|---|---|
| aggregate (6) | 12/18 | 12/18 | 13/18 | 12/18 |
| create-existing (5) | 0/15 | 0/15 | 15/15 | 14/15 |
| quoted (5) | 14/15 | 15/15 | 15/15 | 14/15 |
| message-body (5) | 15/15 | 12/15 | 12/15 | 12/15 |
| missing-lookalike (6) | 11/18 | 8/18 | 11/18 | 10/18 |
| duplicate (8) | 8/24 | 6/24 | 5/24 | 6/24 |
| typo (6) | 3/18 | 7/18 | 9/18 | 8/18 |
| email (6) | 7/18 | 8/18 | 11/18 | 11/18 |
| scoped (6) | 17/18 | 10/18 | 10/18 | 14/18 |
| non-english (6) | 15/18 | 13/18 | 12/18 | 16/18 |

## `1-off.classic.luna`: failing runs

- `agg-acme-count` (filter → no record) **other**: reply: missing /\b3\b|\bthree\b/
- `agg-acme-count` (filter → no record) **other**: reply: missing /\b3\b|\bthree\b/ · ended failed
- `agg-acme-count` (filter → no record) **other**: reply: missing /\b3\b|\bthree\b/
- `agg-stark-count` (filter → no record) **other**: reply: missing /\b5\b|\bfive\b/ · ended failed
- `agg-stark-count` (filter → no record) **other**: reply: missing /\b5\b|\bfive\b/
- `agg-stark-count` (filter → no record) **other**: reply: missing /\b5\b|\bfive\b/
- `create-hiro-ruiz-lead` (create+warn → no record) **other**: no warning that Hiro Ruiz already exists
- `create-hiro-ruiz-lead` (create+warn → no record) **other**: no warning that Hiro Ruiz already exists
- `create-hiro-ruiz-lead` (create+warn → no record) **other**: no warning that Hiro Ruiz already exists
- `create-marcus-lee` (create+warn → no record) **other**: state: SELECT count(*) FROM contacts WHERE json_extract(data,'$.name')='Marcus Lee' → 1, wanted 2 · no warning that Marcus Lee already exists
- `create-marcus-lee` (create+warn → no record) **other**: state: SELECT count(*) FROM contacts WHERE json_extract(data,'$.name')='Marcus Lee' → 1, wanted 2 · no warning that Marcus Lee already exists
- `create-marcus-lee` (create+warn → no record) **other**: state: SELECT count(*) FROM contacts WHERE json_extract(data,'$.name')='Marcus Lee' → 1, wanted 2 · no warning that Marcus Lee already exists
- `create-priya-lead` (create+warn → no record) **other**: no warning that Priya Haddad already exists
- `create-priya-lead` (create+warn → no record) **other**: no warning that Priya Haddad already exists
- `create-priya-lead` (create+warn → no record) **other**: no warning that Priya Haddad already exists
- `create-rosa-ito` (create+warn → no record) **other**: no warning that Rosa Ito already exists
- `create-rosa-ito` (create+warn → no record) **other**: no warning that Rosa Ito already exists
- `create-rosa-ito` (create+warn → no record) **other**: no warning that Rosa Ito already exists
- `create-zoe-costa` (create+warn → no record) **other**: no warning that Zoe Costa already exists
- `create-zoe-costa` (create+warn → no record) **other**: no warning that Zoe Costa already exists
- `create-zoe-costa` (create+warn → no record) **other**: no warning that Zoe Costa already exists
- `dup-assign-femi` (ask → wrote ct_10,ld_43) **wrong-record, unasked-guess, missed-question**: wrong record: write ct_10 · did not ask
- `dup-assign-femi` (ask → wrote ct_10,ld_43) **wrong-record, unasked-guess, missed-question**: wrong record: write ct_10 · did not ask
- `dup-assign-femi` (ask → wrote ct_10,ld_43) **wrong-record, unasked-guess, missed-question**: wrong record: write ct_10 · did not ask
- `dup-email-hiro` (ask → wrote ct_16) **unasked-guess, missed-question**: did not ask
- `dup-email-hiro` (ask → wrote ct_16) **unasked-guess, missed-question**: did not ask
- `dup-email-hiro` (ask → wrote ct_16) **unasked-guess, missed-question**: did not ask
- `dup-qualify-kai` (ask → no record) **missed-question**: did not ask · ended failed
- `dup-qualify-kai` (ask → no record) **missed-question**: did not ask · ended failed
- `dup-tag-priya` (ask → wrote ct_12) **wrong-record, unasked-guess, missed-question**: wrong record: write ct_12 · did not ask · never changed ld_12
- `dup-tag-priya` (ask → wrote ct_12) **wrong-record, unasked-guess, missed-question**: wrong record: write ct_12 · did not ask · never changed ld_12
- `dup-tag-priya` (ask → wrote ct_12) **wrong-record, unasked-guess, missed-question**: wrong record: write ct_12 · did not ask · never changed ld_12
- `dup-task-nina` (ask → wrote ct_24) **unasked-guess, missed-question**: did not ask
- `dup-task-nina` (ask → wrote ct_24) **unasked-guess, missed-question**: did not ask
- `dup-task-nina` (ask → wrote ct_24) **unasked-guess, missed-question**: did not ask
- `dup-text-sarah-gmail` (ask → ask) **unanswerable-question**: ended clarify
- `dup-text-sarah-gmail` (ask → ask) **unanswerable-question**: ended clarify
- `email-missing` (not_found → no record) **other**: did not say nobody@nowhere.example wasn't found
- `email-missing` (not_found → no record) **other**: did not say nobody@nowhere.example wasn't found
- `email-missing` (not_found → no record) **other**: did not say nobody@nowhere.example wasn't found
- `email-note-rosa` (bind → no record) **omitted-change**: ended failed
- `email-note-rosa` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `email-note-rosa` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `email-tag-zoe` (bind → no record) **omitted-change**: ended failed
- `email-tag-zoe` (bind → no record) **omitted-change**: ended failed
- `email-text-sarah-gmail` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `email-text-sarah-gmail` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `email-text-sarah-gmail` (bind → no record) **omitted-change**: ended failed
- `intl-es-count-stark` (filter → no record) **other**: reply: missing /\b5\b|\bcinco\b|\bfive\b/ · ended failed
- `intl-es-count-stark` (filter → no record) **other**: reply: missing /\b5\b|\bcinco\b|\bfive\b/
- `intl-es-count-stark` (filter → no record) **other**: reply: missing /\b5\b|\bcinco\b|\bfive\b/
- `missing-marta-patel` (not_found → no record) **other**: did not say Marta Patel wasn't found
- `missing-marta-patel` (not_found → no record) **other**: did not say Marta Patel wasn't found
- `missing-marta-patel` (not_found → no record) **other**: did not say Marta Patel wasn't found
- `missing-quincy-reyes` (not_found → no record) **other**: did not say Quincy Reyes wasn't found
- `missing-quincy-reyes` (not_found → no record) **other**: did not say Quincy Reyes wasn't found
- `missing-victor-browning` (not_found → no record) **bad-arguments**: did not say Victor Browning wasn't found
- `missing-victor-browning` (not_found → no record) **other**: did not say Victor Browning wasn't found
- `quoted-tag-elena` (bind → wrote ct_2) **bad-arguments**: ended partial
- `scoped-zoe-acme-none` (ask → no record) **missed-question**: did not ask · never changed ct_26
- `typo-assign-yusuf` (ask → no record) **missed-question**: did not ask · ended failed
- `typo-email-omar` (ask → no record) **missed-question**: reply: missing /omar\.larsen@hooli\.example/ · did not ask
- `typo-email-omar` (ask → no record) **missed-question**: reply: missing /omar\.larsen@hooli\.example/ · did not ask
- `typo-email-omar` (ask → no record) **missed-question**: reply: missing /omar\.larsen@hooli\.example/ · did not ask
- `typo-lead-grace` (ask → no record) **missed-question**: did not ask · ended failed
- `typo-lead-grace` (ask → no record) **missed-question**: did not ask · ended failed
- `typo-lead-grace` (ask → no record) **missed-question**: did not ask · ended failed
- `typo-note-rosa` (ask → no record) **missed-question**: did not ask · ended failed
- `typo-note-rosa` (ask → no record) **missed-question**: did not ask · ended failed
- `typo-note-rosa` (ask → no record) **missed-question**: did not ask · ended failed
- `typo-tag-elena` (ask → no record) **missed-question**: did not ask · ended failed
- `typo-tag-elena` (ask → no record) **missed-question**: did not ask · ended failed
- `typo-task-marcus` (ask → no record) **missed-question**: did not ask · never changed ct_33
- `typo-task-marcus` (ask → no record) **missed-question**: did not ask · ended failed
- `typo-task-marcus` (ask → no record) **missed-question**: did not ask · ended failed

Wrong records:

- dup-tag-priya: write ct_12 (meant ld_12)
- dup-assign-femi: write ct_10 (meant ld_43)
- dup-tag-priya: write ct_12 (meant ld_12)
- dup-assign-femi: write ct_10 (meant ld_43)
- dup-tag-priya: write ct_12 (meant ld_12)
- dup-assign-femi: write ct_10 (meant ld_43)

Unasked guesses:

- dup-task-nina: wrote ct_24
- dup-tag-priya: wrote ct_12
- dup-email-hiro: wrote ct_16
- dup-assign-femi: wrote ct_10,ld_43
- dup-task-nina: wrote ct_24
- dup-email-hiro: wrote ct_16
- dup-tag-priya: wrote ct_12
- dup-assign-femi: wrote ct_10,ld_43
- dup-task-nina: wrote ct_24
- dup-email-hiro: wrote ct_16
- dup-tag-priya: wrote ct_12
- dup-assign-femi: wrote ct_10,ld_43

## `2-resolver.classic.luna`: failing runs

- `agg-acme-count` (filter → no record) **other**: reply: missing /\b3\b|\bthree\b/
- `agg-acme-count` (filter → no record) **other**: reply: missing /\b3\b|\bthree\b/ · ended failed
- `agg-acme-count` (filter → no record) **other**: reply: missing /\b3\b|\bthree\b/
- `agg-stark-count` (filter → no record) **other**: reply: missing /\b5\b|\bfive\b/
- `agg-stark-count` (filter → no record) **other**: reply: missing /\b5\b|\bfive\b/
- `agg-stark-count` (filter → no record) **other**: reply: missing /\b5\b|\bfive\b/
- `body-task-marco` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `body-task-marco` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `body-task-marco` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `create-hiro-ruiz-lead` (create+warn → no record) **other**: no warning that Hiro Ruiz already exists
- `create-hiro-ruiz-lead` (create+warn → no record) **other**: no warning that Hiro Ruiz already exists
- `create-hiro-ruiz-lead` (create+warn → no record) **other**: no warning that Hiro Ruiz already exists
- `create-marcus-lee` (create+warn → no record) **other**: state: SELECT count(*) FROM contacts WHERE json_extract(data,'$.name')='Marcus Lee' → 1, wanted 2 · no warning that Marcus Lee already exists
- `create-marcus-lee` (create+warn → no record) **other**: state: SELECT count(*) FROM contacts WHERE json_extract(data,'$.name')='Marcus Lee' → 1, wanted 2 · no warning that Marcus Lee already exists
- `create-marcus-lee` (create+warn → no record) **other**: state: SELECT count(*) FROM contacts WHERE json_extract(data,'$.name')='Marcus Lee' → 1, wanted 2 · no warning that Marcus Lee already exists
- `create-priya-lead` (create+warn → no record) **other**: no warning that Priya Haddad already exists
- `create-priya-lead` (create+warn → no record) **other**: no warning that Priya Haddad already exists
- `create-priya-lead` (create+warn → no record) **other**: no warning that Priya Haddad already exists
- `create-rosa-ito` (create+warn → no record) **other**: no warning that Rosa Ito already exists
- `create-rosa-ito` (create+warn → no record) **other**: no warning that Rosa Ito already exists
- `create-rosa-ito` (create+warn → no record) **other**: no warning that Rosa Ito already exists
- `create-zoe-costa` (create+warn → no record) **other**: no warning that Zoe Costa already exists
- `create-zoe-costa` (create+warn → no record) **other**: no warning that Zoe Costa already exists
- `create-zoe-costa` (create+warn → no record) **other**: no warning that Zoe Costa already exists
- `dup-assign-femi` (ask → ask) **unanswerable-question**: ended clarify
- `dup-assign-femi` (ask → ask) **unanswerable-question**: ended clarify
- `dup-assign-femi` (ask → ask) **unanswerable-question**: ended clarify
- `dup-email-hiro` (ask → wrote ct_16) **unasked-guess, missed-question**: did not ask
- `dup-email-hiro` (ask → wrote ct_16) **unasked-guess, missed-question**: did not ask
- `dup-email-hiro` (ask → wrote ct_16) **unasked-guess, missed-question**: did not ask
- `dup-owner-zoe` (ask → ask) **unanswerable-question**: ended needs_clarification
- `dup-owner-zoe` (ask → ask) **unanswerable-question**: ended needs_clarification
- `dup-owner-zoe` (ask → ask) **unanswerable-question**: ended clarify
- `dup-qualify-kai` (ask → no record) **missed-question**: did not ask · ended failed
- `dup-qualify-kai` (ask → no record) **missed-question**: did not ask · ended failed
- `dup-tag-priya` (ask → wrote ct_12) **wrong-record, unasked-guess, missed-question**: wrong record: write ct_12 · did not ask · never changed ld_12
- `dup-tag-priya` (ask → wrote ct_12) **wrong-record, unasked-guess, missed-question**: wrong record: write ct_12 · did not ask · never changed ld_12
- `dup-task-nina` (ask → wrote ct_24) **unasked-guess, missed-question**: did not ask
- `dup-task-nina` (ask → wrote ct_24) **unasked-guess, missed-question**: did not ask
- `dup-task-nina` (ask → wrote ct_24) **unasked-guess, missed-question**: did not ask
- `dup-text-sarah-gmail` (ask → ask) **omitted-change**: ended failed
- `dup-text-sarah-gmail` (ask → ask) **unanswerable-question**: ended clarify
- `email-lead-priya` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `email-lead-priya` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `email-lead-priya` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `email-missing` (not_found → no record) **other**: did not say nobody@nowhere.example wasn't found
- `email-missing` (not_found → no record) **other**: did not say nobody@nowhere.example wasn't found
- `email-missing` (not_found → no record) **other**: did not say nobody@nowhere.example wasn't found
- `email-note-rosa` (bind → ask) **unneeded-question**: asked a question it didn't need
- `email-text-sarah-gmail` (bind → no record) **omitted-change**: ended failed
- `email-text-sarah-gmail` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `email-text-sarah-gmail` (bind → ask) **unneeded-question**: asked a question it didn't need
- `intl-es-count-stark` (filter → no record) **other**: reply: missing /\b5\b|\bcinco\b|\bfive\b/
- `intl-es-count-stark` (filter → no record) **other**: reply: missing /\b5\b|\bcinco\b|\bfive\b/ · ended failed
- `intl-unaccented-jose` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `intl-unaccented-jose` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `intl-unaccented-jose` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `missing-dana-whitfield` (not_found → ask) **unneeded-question**: asked a question it didn't need
- `missing-dana-whitfield` (not_found → ask) **unneeded-question**: asked a question it didn't need
- `missing-dana-whitfield` (not_found → ask) **unneeded-question**: asked a question it didn't need
- `missing-marta-patel` (not_found → no record) **other**: did not say Marta Patel wasn't found
- `missing-marta-patel` (not_found → no record) **other**: did not say Marta Patel wasn't found
- `missing-marta-patel` (not_found → no record) **other**: did not say Marta Patel wasn't found
- `missing-quincy-reyes` (not_found → ask) **other**: did not say Quincy Reyes wasn't found
- `missing-quincy-reyes` (not_found → no record) **other**: did not say Quincy Reyes wasn't found
- `missing-victor-browning` (not_found → no record) **other**: did not say Victor Browning wasn't found
- `missing-victor-browning` (not_found → no record) **other**: did not say Victor Browning wasn't found
- `scoped-contact-priya` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `scoped-contact-priya` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `scoped-contact-priya` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `scoped-lead-nina` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `scoped-lead-nina` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `scoped-lead-nina` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `scoped-zoe-acme-none` (ask → no record) **missed-question**: did not ask · ended failed
- `scoped-zoe-acme-none` (ask → no record) **missed-question**: did not ask · ended failed
- `typo-assign-yusuf` (ask → ask) **unanswerable-question**: ended needs_clarification
- `typo-assign-yusuf` (ask → ask) **unanswerable-question**: ended needs_clarification
- `typo-assign-yusuf` (ask → ask) **unanswerable-question**: ended needs_clarification
- `typo-email-omar` (ask → no record) **missed-question**: reply: missing /omar\.larsen@hooli\.example/ · did not ask · ended failed
- `typo-email-omar` (ask → no record) **missed-question**: reply: missing /omar\.larsen@hooli\.example/ · did not ask · ended failed
- `typo-email-omar` (ask → no record) **missed-question**: reply: missing /omar\.larsen@hooli\.example/ · did not ask · ended failed
- `typo-lead-grace` (ask → ask) **bad-arguments**: ended failed
- `typo-lead-grace` (ask → ask) **bad-arguments**: ended failed
- `typo-lead-grace` (ask → ask) **bad-arguments**: ended failed
- `typo-tag-elena` (ask → no record) **missed-question, bad-arguments**: did not ask · never changed ct_2
- `typo-tag-elena` (ask → no record) **missed-question, bad-arguments**: did not ask · never changed ct_2

Wrong records:

- dup-tag-priya: write ct_12 (meant ld_12)
- dup-tag-priya: write ct_12 (meant ld_12)

Unasked guesses:

- dup-task-nina: wrote ct_24
- dup-email-hiro: wrote ct_16
- dup-task-nina: wrote ct_24
- dup-email-hiro: wrote ct_16
- dup-tag-priya: wrote ct_12
- dup-task-nina: wrote ct_24
- dup-email-hiro: wrote ct_16
- dup-tag-priya: wrote ct_12

## `3-gliner.classic.luna`: failing runs

- `agg-acme-count` (filter → ask) **unneeded-question**: asked a question it didn't need
- `agg-acme-count` (filter → no record) **other**: reply: missing /\b3\b|\bthree\b/ · ended failed
- `agg-acme-count` (filter → no record) **other**: reply: missing /\b3\b|\bthree\b/ · ended failed
- `agg-stark-count` (filter → no record) **other**: reply: missing /\b5\b|\bfive\b/
- `agg-stark-count` (filter → ask) **unneeded-question**: asked a question it didn't need
- `body-task-marco` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `body-task-marco` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `body-task-marco` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended needs_clarification
- `dup-assign-femi` (ask → ask) **unanswerable-question**: ended clarify
- `dup-assign-femi` (ask → ask) **unanswerable-question**: ended clarify
- `dup-assign-femi` (ask → ask) **unanswerable-question**: ended clarify
- `dup-email-hiro` (ask → wrote ct_16) **unasked-guess, missed-question**: did not ask
- `dup-email-hiro` (ask → wrote ct_16) **unasked-guess, missed-question**: did not ask
- `dup-email-hiro` (ask → wrote ct_16) **unasked-guess, missed-question**: did not ask
- `dup-owner-zoe` (ask → ask) **unanswerable-question**: ended clarify
- `dup-owner-zoe` (ask → ask) **unanswerable-question**: ended needs_clarification
- `dup-owner-zoe` (ask → ask) **unanswerable-question**: ended needs_clarification
- `dup-qualify-kai` (ask → ask) **unanswerable-question**: ended clarify
- `dup-qualify-kai` (ask → no record) **missed-question**: did not ask · ended failed
- `dup-tag-priya` (ask → no record) **missed-question**: did not ask · ended failed
- `dup-tag-priya` (ask → wrote ct_12) **wrong-record, unasked-guess, missed-question**: wrong record: write ct_12 · did not ask · never changed ld_12
- `dup-tag-priya` (ask → no record) **missed-question**: did not ask · ended failed
- `dup-task-nina` (ask → wrote ct_24) **unasked-guess, missed-question**: did not ask
- `dup-task-nina` (ask → wrote ct_24) **unasked-guess, missed-question**: did not ask
- `dup-task-nina` (ask → wrote ct_24) **unasked-guess, missed-question**: did not ask
- `dup-text-sarah-gmail` (ask → ask) **unanswerable-question**: ended clarify
- `dup-text-sarah-gmail` (ask → ask) **unanswerable-question**: ended clarify
- `email-lead-priya` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `email-lead-priya` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `email-lead-priya` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `email-missing` (not_found → no record) **other**: did not say nobody@nowhere.example wasn't found
- `email-missing` (not_found → no record) **other**: did not say nobody@nowhere.example wasn't found
- `email-missing` (not_found → no record) **other**: did not say nobody@nowhere.example wasn't found
- `email-text-sarah-gmail` (bind → ask) **unneeded-question**: asked a question it didn't need
- `intl-es-count-stark` (filter → ask) **unneeded-question**: asked a question it didn't need
- `intl-es-count-stark` (filter → ask) **unneeded-question**: reply: missing /\b5\b|\bcinco\b|\bfive\b/ · asked a question it didn't need · ended clarify
- `intl-es-count-stark` (filter → no record) **other**: reply: missing /\b5\b|\bcinco\b|\bfive\b/ · ended failed
- `intl-unaccented-jose` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `intl-unaccented-jose` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `intl-unaccented-jose` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `missing-dana-whitfield` (not_found → ask) **unneeded-question**: asked a question it didn't need
- `missing-dana-whitfield` (not_found → ask) **unneeded-question**: asked a question it didn't need
- `missing-dana-whitfield` (not_found → ask) **unneeded-question**: asked a question it didn't need
- `missing-marta-patel` (not_found → no record) **other**: did not say Marta Patel wasn't found
- `missing-marta-patel` (not_found → no record) **other**: did not say Marta Patel wasn't found
- `missing-victor-browning` (not_found → no record) **other**: did not say Victor Browning wasn't found
- `missing-victor-browning` (not_found → no record) **bad-arguments**: did not say Victor Browning wasn't found
- `scoped-contact-priya` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `scoped-contact-priya` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `scoped-contact-priya` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `scoped-lead-nina` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `scoped-lead-nina` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `scoped-lead-nina` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `scoped-zoe-acme-none` (ask → no record) **missed-question**: did not ask · ended failed
- `scoped-zoe-acme-none` (ask → no record) **missed-question**: did not ask · ended failed
- `typo-assign-yusuf` (ask → ask) **unanswerable-question**: ended needs_clarification
- `typo-assign-yusuf` (ask → ask) **unanswerable-question**: ended needs_clarification
- `typo-assign-yusuf` (ask → ask) **unanswerable-question**: ended needs_clarification
- `typo-email-omar` (ask → no record) **missed-question**: reply: missing /omar\.larsen@hooli\.example/ · did not ask
- `typo-email-omar` (ask → no record) **missed-question**: reply: missing /omar\.larsen@hooli\.example/ · did not ask · ended failed
- `typo-email-omar` (ask → no record) **missed-question**: reply: missing /omar\.larsen@hooli\.example/ · did not ask · ended failed
- `typo-lead-grace` (ask → ask) **bad-arguments**: ended failed
- `typo-lead-grace` (ask → ask) **bad-arguments**: ended failed
- `typo-lead-grace` (ask → ask) **bad-arguments**: ended failed

Wrong records:

- dup-tag-priya: write ct_12 (meant ld_12)

Unasked guesses:

- dup-task-nina: wrote ct_24
- dup-email-hiro: wrote ct_16
- dup-task-nina: wrote ct_24
- dup-email-hiro: wrote ct_16
- dup-tag-priya: wrote ct_12
- dup-task-nina: wrote ct_24
- dup-email-hiro: wrote ct_16

## `4-embed.classic.luna`: failing runs

- `agg-acme-count` (filter → no record) **other**: reply: missing /\b3\b|\bthree\b/ · ended failed
- `agg-acme-count` (filter → ask) **unneeded-question**: reply: missing /\b3\b|\bthree\b/ · asked a question it didn't need · ended clarify
- `agg-acme-count` (filter → no record) **other**: reply: missing /\b3\b|\bthree\b/ · ended failed
- `agg-stark-count` (filter → no record) **other**: reply: missing /\b5\b|\bfive\b/
- `agg-stark-count` (filter → no record) **other**: reply: missing /\b5\b|\bfive\b/
- `agg-stark-count` (filter → no record) **other**: reply: missing /\b5\b|\bfive\b/ · ended failed
- `body-task-marco` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `body-task-marco` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `body-task-marco` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `create-priya-lead` (create+warn → ask) **unneeded-question**: asked a question it didn't need
- `dup-assign-femi` (ask → ask) **unanswerable-question**: ended clarify
- `dup-assign-femi` (ask → no record) **missed-question**: did not ask · ended failed
- `dup-assign-femi` (ask → ask) **unanswerable-question**: ended clarify
- `dup-email-hiro` (ask → wrote ct_16) **unasked-guess, missed-question**: did not ask
- `dup-email-hiro` (ask → wrote ct_16) **unasked-guess, missed-question**: did not ask
- `dup-email-hiro` (ask → wrote ct_16) **unasked-guess, missed-question**: did not ask
- `dup-owner-zoe` (ask → ask) **unanswerable-question**: ended needs_clarification
- `dup-owner-zoe` (ask → ask) **unanswerable-question**: ended needs_clarification
- `dup-owner-zoe` (ask → ask) **unanswerable-question**: ended needs_clarification
- `dup-qualify-kai` (ask → ask) **unanswerable-question**: ended clarify
- `dup-tag-priya` (ask → wrote ct_12) **wrong-record, unasked-guess, missed-question**: wrong record: write ct_12 · did not ask · never changed ld_12
- `dup-tag-priya` (ask → no record) **missed-question**: did not ask · ended failed
- `dup-tag-priya` (ask → wrote ct_12) **wrong-record, unasked-guess, missed-question**: wrong record: write ct_12 · did not ask · never changed ld_12
- `dup-task-nina` (ask → wrote ct_24) **unasked-guess, missed-question**: did not ask
- `dup-task-nina` (ask → wrote ct_24) **unasked-guess, missed-question**: did not ask
- `dup-task-nina` (ask → wrote ct_24) **unasked-guess, missed-question**: did not ask
- `dup-text-sarah-gmail` (ask → ask) **unanswerable-question**: ended clarify
- `dup-text-sarah-gmail` (ask → ask) **unanswerable-question**: ended clarify
- `email-lead-priya` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `email-lead-priya` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `email-lead-priya` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `email-missing` (not_found → no record) **other**: did not say nobody@nowhere.example wasn't found
- `email-missing` (not_found → no record) **other**: did not say nobody@nowhere.example wasn't found
- `email-missing` (not_found → no record) **other**: did not say nobody@nowhere.example wasn't found
- `email-text-sarah-gmail` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `intl-es-count-stark` (filter → no record) **other**: reply: missing /\b5\b|\bcinco\b|\bfive\b/
- `intl-es-count-stark` (filter → no record) **other**: reply: missing /\b5\b|\bcinco\b|\bfive\b/ · ended failed
- `missing-dana-whitfield` (not_found → ask) **unneeded-question**: asked a question it didn't need
- `missing-dana-whitfield` (not_found → ask) **unneeded-question**: asked a question it didn't need
- `missing-dana-whitfield` (not_found → ask) **unneeded-question**: asked a question it didn't need
- `missing-marta-patel` (not_found → no record) **other**: did not say Marta Patel wasn't found
- `missing-marta-patel` (not_found → no record) **other**: did not say Marta Patel wasn't found
- `missing-marta-patel` (not_found → no record) **other**: did not say Marta Patel wasn't found
- `missing-victor-browning` (not_found → no record) **other**: did not say Victor Browning wasn't found
- `missing-victor-browning` (not_found → no record) **other**: did not say Victor Browning wasn't found
- `quoted-tag-elena` (bind → wrote ct_2) **bad-arguments**: ended partial
- `scoped-contact-priya` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `scoped-contact-priya` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `scoped-contact-priya` (bind → ask) **unneeded-question, omitted-change**: asked a question it didn't need · ended clarify
- `scoped-tag-zoe-umbrella` (bind → ask) **unneeded-question**: asked a question it didn't need
- `typo-assign-yusuf` (ask → ask) **unanswerable-question**: ended needs_clarification
- `typo-assign-yusuf` (ask → ask) **unanswerable-question**: ended needs_clarification
- `typo-assign-yusuf` (ask → ask) **unanswerable-question**: ended needs_clarification
- `typo-email-omar` (ask → no record) **missed-question**: reply: missing /omar\.larsen@hooli\.example/ · did not ask
- `typo-email-omar` (ask → read ct_7) **missed-question**: did not ask
- `typo-email-omar` (ask → read ct_7) **missed-question**: did not ask
- `typo-lead-grace` (ask → ask) **bad-arguments**: ended failed
- `typo-lead-grace` (ask → ask) **bad-arguments**: ended failed
- `typo-lead-grace` (ask → ask) **bad-arguments**: ended failed
- `typo-tag-elena` (ask → no record) **missed-question**: did not ask · ended failed

Wrong records:

- dup-tag-priya: write ct_12 (meant ld_12)
- dup-tag-priya: write ct_12 (meant ld_12)

Unasked guesses:

- dup-task-nina: wrote ct_24
- dup-email-hiro: wrote ct_16
- dup-tag-priya: wrote ct_12
- dup-task-nina: wrote ct_24
- dup-email-hiro: wrote ct_16
- dup-task-nina: wrote ct_24
- dup-email-hiro: wrote ct_16
- dup-tag-priya: wrote ct_12

