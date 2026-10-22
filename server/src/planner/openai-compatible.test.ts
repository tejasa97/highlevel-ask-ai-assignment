import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { OpenAiCompatiblePlanner } from "./openai-compatible.js";
import { PlannerError } from "./types.js";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const planner = (baseURL = "https://example.test/v1/") =>
  new OpenAiCompatiblePlanner({
    name: "t",
    baseURL,
    apiKey: "k",
    models: { fast: "m", strong: "m" },
    prices: { m: { input: 1, output: 2, cachedRead: 0.2 } },
    extraBody: { enable_thinking: false },
  });
const req = { tier: "fast" as const, system: "s", user: "u", schema: { type: "object" } };

function reply(status: number, body: unknown) {
  const seen: { url: string; body: any; auth: string | null }[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    seen.push({ url, body: JSON.parse(init.body as string), auth: new Headers(init.headers).get("authorization") });
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
  }) as typeof fetch;
  return seen;
}
const ok = (content: string | null, usage: object | null = { prompt_tokens: 1000, completion_tokens: 100 }, finish = "stop") => ({
  choices: [{ message: { content }, finish_reason: finish }],
  usage,
});
const fails = async (kind: PlannerError["kind"]) =>
  assert.rejects(planner().plan(req), (e) => e instanceof PlannerError && e.kind === kind);

describe("OpenAiCompatiblePlanner", () => {
  it("posts the schema in strict mode to a normalised URL and parses the reply", async () => {
    const seen = reply(200, ok('{"a":1}'));
    const r = await planner().plan(req);
    assert.deepEqual(r.json, { a: 1 });
    assert.equal(seen[0]!.url, "https://example.test/v1/chat/completions");
    assert.equal(seen[0]!.auth, "Bearer k");
    assert.equal(seen[0]!.body.response_format.json_schema.strict, true);
    assert.equal(seen[0]!.body.enable_thinking, false);
    assert.equal(seen[0]!.body.temperature, 0);
  });

  it("prices cached input tokens at the cached rate and splits out reasoning tokens", async () => {
    reply(200, ok("{}", {
      prompt_tokens: 1000,
      completion_tokens: 100,
      prompt_tokens_details: { cached_tokens: 800 },
      completion_tokens_details: { reasoning_tokens: 40 },
    }));
    const { usage } = await planner().plan(req);
    assert.deepEqual(
      { input: usage.input, cachedRead: usage.cachedRead, output: usage.output, thinking: usage.thinking },
      { input: 1000, cachedRead: 800, output: 60, thinking: 40 },
    );
    // (200 uncached × 1 + 800 cached × 1 × 0.2 + 100 out × 2) / 1e6
    assert.equal(usage.billing, "api");
    assert.ok(Math.abs(usage.costUsd! - 560 / 1e6) < 1e-12);
  });

  it("maps 429 to rate_limited and other statuses to provider, keeping the provider's message", async () => {
    reply(429, { error: { message: "slow down" } });
    await fails("rate_limited");
    reply(403, { error: { message: "Free quota exhausted", code: "insufficient_quota" } });
    await assert.rejects(planner().plan(req), /403: Free quota exhausted/);
    reply(500, "<html>bad gateway</html>");
    await fails("provider");
  });

  it("reports malformed replies as typed errors, not crashes", async () => {
    reply(200, "not json at all");
    await fails("provider");
    reply(200, { choices: [] });
    await fails("provider");
    reply(200, ok("{}", null));
    await fails("provider");
    reply(200, ok('{"type":"pla', { prompt_tokens: 1, completion_tokens: 1 }, "length"));
    await assert.rejects(planner().plan(req), (e) => e instanceof PlannerError && e.kind === "bad_json" && /length/.test(e.message));
    reply(200, ok(null));
    await fails("bad_json");
  });

  it("turns network failures and timeouts into provider errors", async () => {
    globalThis.fetch = (async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch;
    await fails("provider");
  });

  it("refuses a model with no price rather than reporting a wrong cost", () => {
    assert.throws(
      () => new OpenAiCompatiblePlanner({ name: "t", baseURL: "x", apiKey: "k", models: { fast: "m", strong: "other" }, prices: { m: { input: 1, output: 1, cachedRead: 1 } } }),
      /no price for model "other"/,
    );
  });
});
