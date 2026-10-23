# Scenario coverage of the 500-action catalog

The registry contains 500 actions in 50 modules. Deterministic smoke tests call every action example and check schema rejection; required ID fields also receive unknown-ID checks. These checks do not establish model selection or end-to-end workflow reliability.

| Active JSON scenario suite | Cases | Distinct required action references |
|---|---:|---:|
| eval/scenarios | 23 | 17 |
| eval/module-scenarios/m45-m47/development | 45 | 33 |
| eval/module-scenarios/m45-m47/reporting | 12 | 11 |
| eval/module-scenarios/wave1 | 25 | 33 |
| eval/policy-scenarios/partial-confirmation | 2 | 0 |

Across all active JSON suites there are **107 cases** and **78/500 actions explicitly required** by action-presence or call-argument assertions. Counts overlap across suites.
The separate TypeScript planner suite has 45 cases and oracle references to 37 actions. The union with JSON assertions is 110/500 actions (22%). These suites overlap and are not 152 independent workflows.

The recorded Haiku baseline of 23 scenarios called 27 distinct actions. The four representative Haiku scenario suites listed in the JSON audit called 101 distinct actions altogether, including calls that returned domain errors. These are observed action calls rather than complete coverage guarantees.

State/response-only scenarios can exercise actions without explicitly naming them in expectations. Missing explicit references are a coverage-audit gap, not proof that an action can never execute. Even an action being called does not cover its argument variants, permissions, confirmations, error paths or multi-action interactions.

We do not yet have full AI scenario coverage for all 500 actions. A coverage target should require at least one graded natural-language happy path per action, then risk/state/permission edge cases and representative cross-module workflows.

Machine-readable audit and action gaps: [scenario-action-coverage-20261023.json](scenario-action-coverage-20261023.json).
