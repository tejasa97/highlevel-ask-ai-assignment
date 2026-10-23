# Experimental OpenCode planner

Select `PLANNER=opencode` to use the app's normal planner interface through a local,
isolated `opencode serve` process. It calls OpenCode's **native HTTP API directly**;
the OpenAI-compatible POC shim is optional and is not started by this adapter.
The default planner selection is unchanged.

This option is experimental. Transport and prompt-fidelity checks pass, but the
default DeepSeek free model has not proved reliable yet: the live two-scenario app smoke
test failed when it requested native tools, which the adapter blocked. A separate
`ask -- "create a task"` check also failed on invalid structured-output arguments.
Do not use the integration checks as a model-quality score.

## Run

Install OpenCode separately and make `opencode` available on PATH. Tested with
OpenCode **1.19.3**. No provider login or API key is required for this route.

```sh
cd server
PLANNER=opencode npm run serve
PLANNER=opencode npm run ask -- "create a task" --fast --debug
PLANNER=opencode npm run eval:planner -- --runs 1 --only contact-create,task-for-user-about-contact
```

Set `OPENCODE_BIN=/absolute/path/to/opencode` if needed. Both planner tiers use
**`opencode/deepseek-v4.1-flash-free`** by default. Select a different supported free
model using `OPENCODE_MODEL` (with or without the `opencode/` prefix):

```sh
PLANNER=opencode OPENCODE_MODEL=glm-5.3-flash-free npm run eval:scenarios -- --only direct-campaign-pause --label glm-pause
PLANNER=opencode npm run eval:planner -- --model beam-free --runs 1 --only contact-create
npm run eval:opencode-free
```

The explicit allowlist is Beam, Big Pickle, DeepSeek V4.1 Flash, Flint 40B,
GLM 5.3 Flash, MiMo V2.6 Flash, Nemotron 3 Ultra, Nemotron 3.5 Lightning,
and Nemotron 3.5 Super VL (all free routes). Before inference, the native catalog
must confirm tool support and zero input/output/cache prices. Unexpected usage
model IDs or nonzero costs also fail. There is no alternate-model or paid fallback.
Free-model availability and limits are controlled by OpenCode.

`eval:opencode-free` runs the same three existing CRM scenarios sequentially per
model, with a warm process and unchanged prompts/schema. It checkpoints full
traces after each case and stops that model on a quota rejection. `--models` accepts
comma-separated free route IDs; `--out` selects the output JSON. Its default output
uses a timestamped filename under `eval/results/`. Three cases with one attempt
are a pilot, not a universal model-strength ranking.
Evals default to concurrency 1 for this adapter; `--concurrency` can override it.

## What happens per call

1. Lazily start one warm OpenCode server per planner instance on a random loopback
   port, with generated HTTP authentication and private temporary config/data/work directories.
2. Create a new titled session, avoiding conversation carryover and automatic title generation.
3. Use a local plugin to replace OpenCode's system scaffolding with `PlanRequest.system`
   and set temperature 0. Send `PlanRequest.user` as one text part and the original
   schema as native `format: { type: "json_schema", schema, retryCount: 0 }`.
4. Watch native SSE events for tool attempts, permission requests and provider errors.
   Quota/rate-limit retry statuses stop the turn immediately as `rate_limited`,
   rather than allowing OpenCode's backoff loop to consume the planner deadline.
   Only the `StructuredOutput` helper is permitted. Ordinary tool execution is also
   blocked by a `tool.execute.before` hook; the adapter never grants permissions.
5. Wait for the final message's completion event, collect assistant messages by ID,
   and return the native structured object as `PlanResult.json`. The app's existing
   schema validation, compilation and one repair round remain responsible for plans.
6. Abort failed/cancelled turns, then delete the session and prompt manifest.

The process has a clean environment, isolated XDG paths, and disabled external
plugins, project configuration, skills and auto-compaction. It never reads provider
OAuth tokens into an API client. CLI entrypoints and the web server close the
provider on shutdown. Embedders should call optional `planner.close()` in `finally`.

Usage sums all assistant/helper messages from the native turn. Cached input is
included in total input, and reasoning is separate from visible output. The known
free route reports `billing: "none"`, `costUsd: 0`; unexpected models, nonzero cost,
or missing/invalid usage fail rather than being silently reported as free.

## API fidelity and remaining limits

- The system/user strings and schema contents are preserved. The integration test
  captures OpenCode's actual outbound provider request to check this.
- The native server is already HTTP. No extra `/v1/chat/completions` facade is
  needed to register a planner or keep the process warm.
- The tested free route retains OpenCode's native tool definitions and uses
  `StructuredOutput`. It is not a tool-free vendor API request or a claim of vendor
  strict JSON decoding. The earlier tool-free free-model comparison received 403.
- The adapter returns final structured JSON. Native SSE is used internally for
  lifecycle/errors; no token-streaming interface is added to `Planner`.
- Invalid structured-output arguments and ordinary tool attempts fail closed.
  There is no extra adapter retry or alternate-model fallback. OpenCode/provider
  SDK retries for other transient transport failures may still occur internally.
- Startup counts in the first call's latency. Later calls reuse the process.
- OpenCode 1.19.3 can reject the user message's zero-retry output format when
  encoding the full-history response. The adapter reads assistant messages
  individually to avoid that endpoint bug while retaining complete token usage.

Keep these results separate from vendor API baseline benchmarks, for the same
reason the existing subscription CLI adapters carry provenance caveats.

## Verification

```sh
cd server
npm test
npm run typecheck
npm run test:opencode
```

`npm test` includes fake-process native-protocol tests for warm reuse, isolated
prompts, usage across helper rounds, cancellation, concurrent sessions, tool guards,
provider errors, process startup failures, explicit shutdown and CLI signal cleanup.

`test:opencode` requires the installed CLI but uses a deterministic local provider,
so it makes no paid or live-model requests. It verifies the real OpenCode process,
exact outgoing prompts/schema for DeepSeek and GLM, usage, warm reuse, native-tool rejection and
upstream cancellation. The loopback provider is a diagnostic fixture, not the API
compatibility shim, and does not rewrite requests.

The [recorded live app smoke](../eval/results/planner-opencode-native-smoke.json)
contains **0/2 passing scenarios** (`contact-create` and
`task-for-user-about-contact`). Neither reached CRM execution. Failed calls do not
emit `planner.reply`, so that older eval's zero reply latency/call totals are not
measurements of provider latency or provider work; read the failures themselves.

The separate [API POC](OPENCODE-POC.md) remains available for OpenAI-compatible
client experiments. Its earlier successful free reply and the later live failure
are diagnostic observations, not reliability guarantees.

### Full baseline scenario coverage (2026-10-23)

All 23 scenarios from the recorded Haiku baseline have now been attempted once
with the native DeepSeek adapter, across two batches: **9/23 completed (39.1%)**.
The 14 unsuccessful attempts comprise eight 120-second timeouts, five blocked
native-tool requests, and one invalid structured-output response. A fresh-server
retry of `indirect-who-is-waiting` also timed out; the cause is not established.

The scenario definitions exactly match Haiku's recorded set (`90b43d538455`).
Haiku passed 68/69 runs over three repeats on an earlier code revision, so these
numbers compare observed integration results with different repetition counts
and code revisions. Provider/adapter failures count as unsuccessful attempts in
the 9/23 total, including an email-outage case whose weak status checks matched
even though the model never reached the simulated email provider.

See the [complete scenario matrix](../eval/results/opencode-deepseek-coverage-20261023.md)
for every result, raw source reports, and the separate fresh-server retry.

### Timeout diagnosis

Tracing a later live replay of `indirect-who-is-waiting` exposed **HTTP 429
`FreeUsageLimitError`** responses from the free endpoint, with the message
"Free usage limit reached". OpenCode retried internally; the first two attempts
were rejected, and a third returned HTTP 200 before requesting a blocked native tool.
Our adapter previously ignored native `session.status` retry events, so repeated
quota rejections/backoff could consume the entire 120-second deadline and look
like slow generation. OpenCode normalizes this error to "Free usage exceeded,
subscribe to Go" in its retry status.

The adapter now recognizes those statuses, aborts the turn and reports
`rate_limited`; the existing eval runner stops further scenarios on that result.
The original eight timeout attempts did not capture upstream HTTP status, so this
does not prove that every original timeout was quota-related. The historical
9/23 figure remains an integration-completion result, not a clean model-quality
comparison. See the [captured diagnosis](../eval/results/opencode-deepseek-timeout-diagnosis-20261023.json).

To diagnose one scenario using unchanged provider requests and native stage tracing:

```sh
cd server
npx tsx src/scripts/opencode-poc/diagnose-native.ts indirect-who-is-waiting
```

This makes live free-model requests and writes bounded native stage events and
provider captures under the ignored `eval/results/opencode-poc/timeout-diagnostic/`.

### Other free models (2026-10-23)

A fresh pilot tried all nine available free chat models on the campaign-pause
control. All nine returned `Free usage exceeded, subscribe to Go`; two remaining
cases per model were not started. No model-quality ranking or clean pass rate
is available from this run. See [the results and rerun instructions](../eval/results/opencode-free-pilot-20261023.md).
