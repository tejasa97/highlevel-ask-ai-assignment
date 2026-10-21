import { ClaudeCliPlanner } from "./claude-cli.js";
import { OpenAiCompatiblePlanner, type Price } from "./openai-compatible.js";
import type { Planner } from "./types.js";

// Model Studio international list prices, USD per 1M tokens, input ≤32K tokens per request (checked 2026-10-21).
// Implicit cache hits bill at 20% of input for most models; qwen3.8-* are exceptions, so they aren't listed.
const QWEN_PRICES: Record<string, Price> = {
  "qwen3.7-flash": { input: 0.03, output: 0.13, cachedRead: 0.2 },
  // Cached-token rates for qwen3.8-* differ from the 20% default and aren't in the price sheet; 1 = no discount,
  // so reported cost is an upper bound for them.
  "qwen3.8-flash": { input: 0.15, output: 0.47, cachedRead: 1 },
  "qwen3.8-max": { input: 2, output: 6, cachedRead: 1 },
};

/**
 * PLANNER=qwen: Qwen on Alibaba Model Studio through its OpenAI-compatible endpoint. The default when QWEN_API_KEY is set.
 * PLANNER=claude-cli: dev only, plans through `claude -p` on the Claude subscription. The default otherwise.
 */
export function makePlanner(kind = process.env.PLANNER ?? (process.env.QWEN_API_KEY ? "qwen" : "claude-cli")): Planner {
  if (kind === "qwen") {
    const apiKey = process.env.QWEN_API_KEY;
    const baseURL = process.env.QWEN_BASE_URL;
    if (!apiKey || !baseURL) throw new Error("PLANNER=qwen needs QWEN_API_KEY and QWEN_BASE_URL in .env (see .env.example)");
    return new OpenAiCompatiblePlanner({
      name: "qwen",
      baseURL,
      apiKey,
      models: {
        strong: process.env.QWEN_MODEL ?? "qwen3.7-flash",
        fast: process.env.QWEN_FAST_MODEL ?? "qwen3.7-flash",
      },
      prices: QWEN_PRICES,
      // Hybrid-thinking models: planning runs without thinking, for latency and cost.
      extraBody: { enable_thinking: false },
    });
  }
  if (kind === "claude-cli") {
    return new ClaudeCliPlanner({
      strong: process.env.CLAUDE_MODEL ?? "claude-sonnet-5-5",
      // Sonnet for both tiers: through claude -p, Haiku 5.5 always thinks (~1k tokens; MAX_THINKING_TOKENS=0
      // and --effort low only trim it), so it is ~2x slower than Sonnet here. Set CLAUDE_FAST_MODEL to compare.
      fast: process.env.CLAUDE_FAST_MODEL ?? "claude-sonnet-5-5",
    });
  }
  throw new Error(`unknown PLANNER "${kind}"; supported: qwen, claude-cli`);
}
