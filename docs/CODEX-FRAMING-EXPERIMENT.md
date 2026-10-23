# Luna framing verification: frozen experiment plan

Recorded before the scenario cohort on 2026-10-23. This experiment tests the claim that controlling CLI framing can reduce irrelevant input and improve instruction following. It does not presume either quality or latency will improve. Production provider selection is unchanged.

## Arms

- `exec`: existing CodexCliPlanner, fresh `codex exec` per planner call, low reasoning, fixed `gpt-6-luna`.
- `warm-equivalent`: persistent app-server, same instruction file, isolation flags, schema, read-only sandbox and low reasoning; new ephemeral thread for every planner call. This isolates process reuse as closely as the two native interfaces allow.
- `warm-minimal`: same app-server plus explicit empty dynamic tools, environment/capability roots, custom base instructions, empty developer/mode instructions, disabled discovered skills through per-thread `skills.config`, disabled code-mode-host/browser/recommended-plugin feature flags. Capture establishes what these controls actually remove, rather than trusting the flags.

All use temporary CLI HOME configuration, the existing CLI-managed login referenced by symlink (never parsed), no user/project settings, unchanged app system/user text and output schema, no paid/API fallback. Native code runs read-only. A transparent loopback relay captures unchanged outbound bodies and forwards to the normal ChatGPT Codex endpoint. Headers are never saved. Request/WS compression is disabled equally for inspection. The native server authenticates normally; subscription credentials are not extracted into an API client.

Protocol/capture probes found a partial reduction: disabling skill discovery results per thread and removing environment roots remove the skill list and cwd/shell/filesystem context. The generic permission/collaboration/multi-agent instructions, current date/timezone and ten native tool definitions remain. Empty mode developer instructions and disabled code-mode-host did not remove them in CLI 0.159.0. These configuration decisions were based on request fidelity, not on scenario outcomes.

## Frozen cohort and analysis

All 23 current baseline JSON scenarios, three repeats, three arms = **207 scheduled scenario runs**. Sequential generation; arm order rotates per scenario/repeat to reduce order effects. Fresh deterministic seeded CRM world per run. Same code, retrieval, prompt/schema and expected outcomes throughout. Existing app search/repair rounds remain; no experiment-level retries. Stop the entire experiment if quota is reached, report all unstarted work, and never reset/bypass quota.

Primary outcome: `verifiedPass` = existing scenario checker passes, no infrastructure error, and (for `failure-email-provider-down`) an actual `M13.A03` call encountered the injected `UNAVAILABLE` fault. This additional observation prevents the known weak outage checker from crediting a generic planner failure. Original checker results are retained separately. Other assertions are unchanged.

Report per arm: passes/attempted and passes/clean, infrastructure errors, all-repeats-passing scenarios, paired discordances and exact McNemar p-values. The same scenario repeated three times is not three independent workflow types; also report case-level results and do not infer broad quality superiority from a few run differences. No tuning follows the measured cohort.

Latency: total scenario and planner-call p50/p95; request-dispatch time (planner invocation to the first generating provider request captured), and remaining time after dispatch. Exclude each warm process's first call from warm steady-state metrics; show cold starts separately. The remainder includes network/provider generation and adapter work, not pure model compute. Startup and generation are not interchangeable. Shared external service load, prompt caching, incidental cwd paths and relay inspection limit causal precision.

Request fidelity: exact model, reasoning, custom instruction/user/schema equality, actual tool list, extra-context hashes, bytes and native reported input/cached/reasoning tokens. Bytes are not token estimates. Compare first planner calls per matched scenario/repeat when prompts match; later repair/search calls may diverge due to model behavior.

Synthetic CRM data only. Save full bodies and replies locally; publish compact summaries and an evidence archive with no credentials or auth headers. Record git state, scenario fingerprint, CLI version and source/seed hashes. No production adapter changes are implied by this experiment.

Reproduce from `server/`:

```sh
npx tsx src/scripts/codex-framing/experiment.ts --mode scenarios --repeat 3 --out eval/results/codex-framing-cohort-20261023
```

Official protocol reference: https://learn.chatgpt.com/docs/app-server

## Completed evidence

The cohort finished all 207 runs with zero infrastructure failures. See [the final verification report](../eval/results/codex-framing-verification-20261023.md), including uncertainty, native-tool continuations, total input work and every scenario. Use a fresh `--out` directory when rerunning; the original raw evidence is preserved in the named archive.
