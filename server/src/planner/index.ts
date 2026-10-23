import { ClaudeCliPlanner } from "./claude-cli.js";
import { CodexCliPlanner, type Reasoning } from "./codex-cli.js";
import { OpenAiCompatiblePlanner, type Price } from "./openai-compatible.js";
import { OpenCodePlanner } from "./opencode.js";
import type { Planner } from "./types.js";

// Model Studio international list prices, USD per 1M tokens, input ≤32K tokens per request (checked 2026-10-21).
// Implicit cache hits bill at 20% of input for most models; qwen3.8-* are exceptions (see below).
const QWEN_PRICES: Record<string, Price> = {
  "qwen3.7-flash": { input: 0.03, output: 0.13, cachedRead: 0.2 },
  // Cached-token rates for qwen3.8-* differ from the 20% default and aren't in the price sheet; 1 = no discount,
  // so reported cost is an upper bound for them.
  "qwen3.8-flash": { input: 0.15, output: 0.47, cachedRead: 1 },
  "qwen3.8-max": { input: 2, output: 6, cachedRead: 1 },
  // Dated snapshots and other vendors' models on the same endpoint, each with its own free quota. Snapshots bill as
  // their base model; the rest are third-party list prices (not in Model Studio's sheet as checked 2026-10-21), so
  // treat their cost as approximate. deepseek-v4.1-flash is left out: it rejects json_schema output.
  "qwen3.7-flash-2026-07-15": { input: 0.03, output: 0.13, cachedRead: 0.2 },
  "qwen3.8-max-0902": { input: 2, output: 6, cachedRead: 1 },
  "deepseek-v4-flash-0731": { input: 0.352, output: 1.06, cachedRead: 1 },
  "qwen3.8-27b": { input: 0.45, output: 3.2, cachedRead: 1 },
  "kimi-k3": { input: 3, output: 15, cachedRead: 1 },
};

/**
 * PLANNER=qwen: Qwen on Alibaba Model Studio through its OpenAI-compatible endpoint. The default when QWEN_API_KEY is set.
 * PLANNER=claude-cli: dev only, plans through `claude -p` on the Claude subscription. The default otherwise.
 * PLANNER=codex-cli: opt-in local development, through `codex exec` on a ChatGPT subscription.
 * PLANNER=opencode: experimental selected free model through an isolated, persistent native OpenCode server.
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
        strong: process.env.QWEN_MODEL ?? "qwen3.8-flash",
        fast: process.env.QWEN_FAST_MODEL ?? "qwen3.8-flash",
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
  if (kind === "codex-cli") {
    return new CodexCliPlanner({
      strong: process.env.CODEX_MODEL ?? "gpt-6.1-sol",
      fast: process.env.CODEX_FAST_MODEL ?? process.env.CODEX_MODEL ?? "gpt-6.1-sol",
    }, {
      executable: process.env.CODEX_BIN,
      reasoning: {
        strong: (process.env.CODEX_REASONING ?? "low") as Reasoning,
        fast: (process.env.CODEX_FAST_REASONING ?? process.env.CODEX_REASONING ?? "low") as Reasoning,
      },
    });
  }
  if (kind === "opencode") return new OpenCodePlanner({ executable: process.env.OPENCODE_BIN, model: process.env.OPENCODE_MODEL });
  throw new Error(`unknown PLANNER "${kind}"; supported: qwen, claude-cli, codex-cli, opencode`);
}
