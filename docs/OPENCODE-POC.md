# OpenCode API POC

**App integration:** `PLANNER=opencode` now uses the native server directly, without
this shim. See [OpenCode planner](OPENCODE-PLANNER.md) for setup and current status.
The successful live observations below are historical POC results: a later
post-merge full-catalog test emitted empty helper arguments, and live app smoke
tests have requested blocked native tools. The free route remains experimental.

Tested on 2026-10-23 with the installed **OpenCode 1.19.3** and
**`opencode/deepseek-v4.1-flash-free`**. No paid model fallback or API key is used.

**Result: exact custom prompt messages are possible. A fully equivalent, tool-free,
strict JSON Schema API call did not work on this free-model path.** There is a working
HTTP bridge that preserves our prompt strings and schema contents, but it uses
OpenCode's native `StructuredOutput` tool and retains its native tool definitions.

## What was actually tested

The fixture imports the application's real `SYSTEM`, `userBlock`, action cards,
resolvers, and `submitPlanSchema`. It asks `create a task` using the frozen app clock
and the full registered action catalog. No CRM actions are executed.

A loopback recorder sits between the actual OpenCode process and its configured
provider endpoint. It forwards the outbound request body unchanged. It saves only
an allowlist of non-secret request headers, plus the body and provider response.
Mock runs use the same actual OpenCode binary against this recorder's local SSE
provider. Live capture runs forward to OpenCode's published inference endpoint.
Direct live controls omit the recorder entirely.

| Configuration | Exact system/user strings? | Native tool definitions | Result |
| --- | --- | --- | --- |
| Custom agent, ordinary configuration, local provider | System changed; user exact | None | OpenCode appends model/environment instructions and omits API `response_format`. |
| Exact-prompt plugin, local provider | Both exact | None | One call; API `response_format`, `temperature`, `top_p`, and `max_tokens` match. OpenCode adds `stream: true` and `stream_options.include_usage`. |
| Exact-prompt plugin, live free model, tools disabled | Both exact in captured request | None | HTTP **403 FreeTierError**. Direct native connection also rejects it, including without `response_format`. |
| Exact-prompt plugin, live free model, native tools available, API `response_format` | Both exact | 12 | HTTP **400** for the tested full JSON Schema request. |
| Same live configuration without any output schema | Both exact | 12 | HTTP **200**, but the returned fenced JSON fails our planner schema. |
| Exact-prompt plugin, live free model, native structured-output format | Both exact | 13, including `StructuredOutput` | HTTP **200**, one model call, zero reported cost, schema-valid planner result. The tool's parameter schema equals our original schema. |
| Stock native agent, direct live connection, simple `OK` smoke test | Stock agent prompt retained | Native tools available | Returns `OK`, zero reported cost. |

The first 403 message was:

> OpenCode's free tier can only be used from within OpenCode.

These observations do not establish how the endpoint's admission check is implemented.
The working bridge keeps real native tool definitions and permissions, rather than
inventing tool definitions or changing client identity. Non-`StructuredOutput` tool
requests cause the POC to abort the turn and return 422; it never approves permissions.

The successful end-to-end HTTP verification checks:

- The client sends our original system/user messages and API-style schema request.
- The recorded provider request's messages equal the originals, without environment
  instructions, wrappers, repair messages, or conversation history.
- `StructuredOutput.function.parameters` equals the original `submit_plan` schema.
- Exactly one provider request occurs and the HTTP response contains a planner object
  accepted by the app's Zod schema and `badArgs` check.
- The OpenAI-shaped reply has `finish_reason: "stop"`, real reported token counts,
  and `x-ask-ai-billing: none` / `x-ask-ai-schema-mode: native_tool`.

This verifies one clarification case and request fidelity, not planner quality or a
vendor API performance baseline. Token counts include native tool definitions.

## Run it

From the repository root:

```sh
cd server
npm run poc:opencode:test
npm run poc:opencode:test:live
```

The first command tests actual OpenCode against a deterministic local provider. It
covers prompt/schema equality, generation controls, streaming before generation
finishes, usage, session isolation, unsupported fields, split UTF-8 input, provider
errors, cancellation reaching the upstream request, and the native-tool guard.
It does not require a model account or API credentials.

The second command makes **one real free-model call through the HTTP shim**, records
the outgoing request, and asserts the successful native-tool bridge behavior above.
It fails if the free model becomes unavailable or a request/response check fails.

### Start the working free-model HTTP bridge

```sh
npm run poc:opencode:serve -- --live --native-schema
```

This prints `http://127.0.0.1:4097/v1/chat/completions`. Choose another local port
with `--port 4100`. The process keeps one OpenCode server warm and creates a new
session for every HTTP request. Ctrl-C stops the servers and removes their temporary
configuration, data, sessions, and request manifests. The POC uses isolated XDG
directories and a clean environment instead of the user's provider credentials.

Generate the original CRM request fixture and send it:

```sh
npm run poc:opencode
curl -sS http://127.0.0.1:4097/v1/chat/completions \
  -H 'Content-Type: application/json' \
  --data-binary @../eval/results/opencode-poc/mock-exact/expected.json
```

Supported request subset: the selected free model; exactly one text system message
followed by one text user message; optional `temperature`, `top_p`, `max_tokens`, and
`response_format` containing the JSON Schema. Unknown fields return 400.

**The native-schema bridge returns non-streaming JSON only.** It rejects `stream: true`
with 400 rather than presenting a completed native tool result as token streaming.
OpenCode produces the object through its own structured-output mechanism; the API
`strict` flag is not passed through as vendor-enforced strict JSON decoding. The
schema is supplied as tool parameters and consumers should validate the result.

The app's current OpenAI-compatible planner sends this request shape, but this POC
does not change the app's production provider selection. Its existing adapter also
hardcodes `billing: "api"`; it needs a provenance change before using this bridge for
app benchmark accounting. The bridge itself reports free usage as `none`.

### Test forwarding and SSE with the local provider

```sh
npm run poc:opencode:serve
```

Without `--live`, the shim uses a deterministic local SSE provider. In this mode the
schema stays in API `response_format`, native tools are absent, and incremental
OpenAI-shaped SSE is supported. `npm run poc:opencode:test` exercises that path.

`--live` without `--native-schema` requests the tool-free forwarding mode, which
received 403 from this free endpoint during testing. It is retained as an honest
comparison, not presented as a working free inference configuration.

### Reproduce the comparisons

```sh
npm run poc:opencode -- --baseline
npm run poc:opencode
npm run poc:opencode -- --live --direct
npm run poc:opencode -- --live --stock
npm run poc:opencode -- --live --stock --no-schema
npm run poc:opencode -- --live --stock --native-schema --no-schema
npm run poc:opencode -- --live --direct --baseline --stock --smoke
```

The 403, 400, and invalid-plan comparisons intentionally exit nonzero. `--stock`
retains the built-in Build agent and its real tools; without `--baseline`, the exact
system-prompt hook still runs. `--native-schema --no-schema` puts the schema into
OpenCode's native output format rather than API `response_format`.

Artifacts are written under **`eval/results/opencode-poc/`**, already gitignored:

- Each comparison: `expected.json`, `captures.json`, `result.json`, `summary.json`,
  and the bounded OpenCode startup log.
- `live-http-native-schema/`: successful HTTP `completion.json`, `captures.json`,
  and `summary.json` from `poc:opencode:test:live`.

The experimental prompt/parameter hooks and native event mapping are version
sensitive. Re-run the fidelity checks after upgrading OpenCode. The POC has no
shim-level retry policy; OpenCode/provider SDK retries and error semantics still
apply underneath it. Timings exclude server startup and are diagnostic observations.

Official references: [headless server](https://docs.opencode.ai/docs/server/),
[agent configuration](https://docs.opencode.ai/docs/agents/), and
[free-model endpoints and pricing](https://dev.opencode.ai/v2/docs/console/models/).
OpenCode documents that free-tier chat models require OpenCode; free availability is
time limited.
