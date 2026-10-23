# OpenCode free-model pilot — 2026-10-23

**No strength ranking is possible from this run.** All nine available free chat models rejected the first scenario with the native message `Free usage exceeded, subscribe to Go`. None returned a usable planner answer. These are availability failures, not nine model-quality failures.

Scheduled cases, in order: `direct-campaign-pause`, `ambiguous-two-sarahs`, `multi-email-and-task`. Each model stopped after its first quota rejection, leaving two cases unstarted. Totals: nine attempts, nine rate limits, eighteen not started, zero clean runs. No scenario pass rate is defined. The 4.5–11.3 second timings below include cold CLI startup and quota detection; they do not compare generation speed.

| Model | Route | First attempt | Elapsed |
|---|---|---|---|
| Beam Free | `beam-free` | Free usage exceeded | 7.9s |
| Big Pickle | `big-pickle` | Free usage exceeded | 5.1s |
| DeepSeek V4.1 Flash Free | `deepseek-v4.1-flash-free` | Free usage exceeded | 5.0s |
| Flint 40B Free | `flint-40b-free` | Free usage exceeded | 5.0s |
| GLM-5.3-Flash Free | `glm-5.3-flash-free` | Free usage exceeded | 4.5s |
| MiMo-V2.6-Flash Free | `mimo-v2.6-flash-free` | Free usage exceeded | 4.6s |
| Nemotron 3 Ultra Free | `nemotron-3-ultra-free` | Free usage exceeded | 4.5s |
| Nemotron 3.5 Lightning Free | `nemotron-3.5-lightning-free` | Free usage exceeded | 4.8s |
| Nemotron 3.5 Super VL Free | `nemotron-3.5-super-vl-free` | Free usage exceeded | 11.3s |

The consistent error across model routes suggests a shared free quota, although this run cannot establish whether it is keyed by account, network, or another provider rule. We did not try to bypass it.

The refreshed OpenCode 1.19.3 catalog lists these routes as tool-capable and zero-priced. Official documentation also lists LongCat 2.5 Preview Free, but the installed CLI did not expose it. Jev is a specialized evaluation endpoint, not a general chat planner candidate. Documentation: [OpenCode models](https://dev.opencode.ai/v2/docs/console/models/).

Protocol: sequential requests through the existing native adapter, same CRM prompts/schema/guards, strong tier, one isolated warm process per model, new native session per planner call, 120-second deadline. No prompt tuning, paid fallback, or credentials. Full traces include the native quota events. The scenario set fingerprint is `1bb8a67095d9`; the recorded git state identifies the code revision plus uncommitted model-selection changes.

Model selection now accepts `OPENCODE_MODEL` for the nine allowlisted routes. Before inference the CLI catalog must confirm tool support and zero input/output/cache pricing. Returned usage must match the chosen model and zero cost. DeepSeek remains the default.

Re-run from `server/` when free usage is available:

```sh
npm run eval:opencode-free
# Or select a subset:
npm run eval:opencode-free -- --models glm-5.3-flash-free,mimo-v2.6-flash-free
```

Rank only after comparable completed runs. Expand any promising candidate to the full 23-case suite and repeated attempts before calling it strongest for this app.

Validation: 2,295 server tests pass; TypeScript typecheck passes; five real-CLI integration checks using a local deterministic provider pass (including exact prompt/schema checks for DeepSeek and GLM). Those five checks do not measure live model quality.

Evidence: [raw runs and native events](opencode-free-pilot-20261023.json), [refreshed CLI catalog](opencode-free-catalog-20261023.json).
