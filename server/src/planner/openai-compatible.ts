import { type Planner, type PlanRequest, type PlanResult, PlannerError, type Tier } from "./types.js";

// Chat Completions adapter for any OpenAI-compatible endpoint (Qwen on Model Studio today; DeepSeek, Groq,
// vLLM etc. by changing baseURL). Plain fetch, no SDK, so the raw request and usage fields stay visible.
// - The reply is forced with `response_format: json_schema` + `strict`. Qwen accepts submit_plan as is,
//   `anyOf` steps included; `json_object` mode was tried and invents its own field names.
// - `extraBody` carries provider switches, e.g. Qwen's `enable_thinking: false`.
// - Usage: `prompt_tokens` includes cached ones (`prompt_tokens_details.cached_tokens`); implicit caches
//   have no write charge, so cacheWrite is 0.

/** USD per 1M tokens. `cachedRead` is the price of a cached input token as a fraction of `input`. */
export interface Price {
  input: number;
  output: number;
  cachedRead: number;
}

export interface OpenAiCompatibleOptions {
  name: string;
  baseURL: string;
  apiKey: string;
  models: Record<Tier, string>;
  prices: Record<string, Price>;
  extraBody?: Record<string, unknown>;
  timeoutMs?: number;
}

interface ChatCompletion {
  model: string;
  choices: { message: { content: string | null }; finish_reason: string }[];
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    prompt_tokens_details?: { cached_tokens?: number };
    completion_tokens_details?: { reasoning_tokens?: number };
  };
}

export class OpenAiCompatiblePlanner implements Planner {
  readonly name: string;
  private readonly baseURL: string;

  constructor(private readonly opts: OpenAiCompatibleOptions) {
    this.name = opts.name;
    this.baseURL = opts.baseURL.replace(/\/+$/, "");
    for (const model of Object.values(opts.models)) {
      if (!opts.prices[model]) throw new Error(`${opts.name}: no price for model "${model}"; add it to the price table in planner/index.ts`);
    }
  }

  async plan(req: PlanRequest): Promise<PlanResult> {
    const model = this.opts.models[req.tier];
    const body = {
      model,
      temperature: 0,
      messages: [
        { role: "system", content: req.system },
        { role: "user", content: req.user },
      ],
      response_format: { type: "json_schema", json_schema: { name: "submit_plan", strict: true, schema: req.schema } },
      ...this.opts.extraBody,
    };

    const started = performance.now();
    let res: Response;
    let raw: string;
    try {
      res = await fetch(`${this.baseURL}/chat/completions`, {
        method: "POST",
        headers: { authorization: `Bearer ${this.opts.apiKey}`, "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.opts.timeoutMs ?? 60_000),
      });
      raw = await res.text(); // the timeout also covers reading the body
    } catch (e) {
      throw new PlannerError(`${this.name}: request failed: ${(e as Error).message}`, "provider");
    }
    const latencyMs = performance.now() - started;

    if (!res.ok) {
      // Model Studio sends 429 for rate limits and 403 insufficient_quota when a free-tier-only quota runs out.
      throw new PlannerError(`${this.name} ${res.status}: ${errorMessage(raw)}`, res.status === 429 ? "rate_limited" : "provider", raw);
    }

    let out: ChatCompletion;
    try {
      out = JSON.parse(raw) as ChatCompletion;
    } catch {
      throw new PlannerError(`${this.name}: response is not JSON`, "provider", raw.slice(0, 300));
    }
    const choice = out.choices?.[0];
    if (!choice || !out.usage) throw new PlannerError(`${this.name}: response has no choices or usage`, "provider", raw.slice(0, 300));
    const text = choice.message.content ?? "";
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      // finish_reason "length" means the plan was cut off at max_tokens; "content_filter" means it was blocked
      throw new PlannerError(`${this.name}: reply is not JSON (finish_reason ${choice.finish_reason})`, "bad_json", text);
    }

    const u = out.usage;
    const cachedRead = u.prompt_tokens_details?.cached_tokens ?? 0;
    const thinking = u.completion_tokens_details?.reasoning_tokens ?? 0;
    const p = this.opts.prices[model]!;
    const costUsd =
      ((u.prompt_tokens - cachedRead) * p.input + cachedRead * p.input * p.cachedRead + u.completion_tokens * p.output) / 1e6;
    return {
      model,
      json,
      text,
      latencyMs,
      usage: {
        input: u.prompt_tokens,
        cachedRead,
        cacheWrite: 0,
        output: u.completion_tokens - thinking,
        thinking,
        costUsd,
        billing: "api",
      },
    };
  }
}

function errorMessage(raw: string): string {
  try {
    const e = JSON.parse(raw) as { error?: { message?: string } };
    if (e.error?.message) return e.error.message;
  } catch {}
  return raw.slice(0, 300);
}
