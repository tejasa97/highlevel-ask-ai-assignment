import { startNative, freeModel, type NativeOptions } from "./opencode-native.js";
import { PlannerError, type Planner, type PlanRequest, type PlanResult } from "./types.js";

/** Experimental free-model planner. Uses OpenCode's native API directly, without a compatibility shim. */
export class OpenCodePlanner implements Planner {
  readonly name = "opencode";
  private runtime?: ReturnType<typeof startNative>;
  private readonly stopping = new AbortController();

  constructor(private readonly options: NativeOptions & { timeoutMs?: number } = {}) {
    freeModel(options.model);
  }

  async plan(req: PlanRequest): Promise<PlanResult> {
    const started = performance.now();
    const signal = AbortSignal.any([this.stopping.signal, AbortSignal.timeout(this.options.timeoutMs ?? 120_000), ...(req.signal ? [req.signal] : [])]);
    try {
      signal.throwIfAborted();
      this.runtime ??= startNative(this.options).catch(error => { this.runtime = undefined; throw error; });
      const runtime = await untilAborted(this.runtime, signal);
      if (runtime.closed) { await runtime.close(); this.runtime = undefined; throw new PlannerError("OpenCode server exited; retry to restart it", "provider"); }
      const { json, usage } = await runtime.plan(req, signal);
      return { model: `opencode/${runtime.model}`, json, text: JSON.stringify(json), usage, latencyMs: performance.now() - started };
    } catch (error) {
      if (signal.aborted) throw new PlannerError("OpenCode request cancelled or timed out", "timeout");
      if (error instanceof PlannerError) throw error;
      throw new PlannerError(`OpenCode request failed: ${(error as Error).message}`, "provider");
    }
  }

  async close(): Promise<void> {
    this.stopping.abort();
    const runtime = await this.runtime?.catch(() => undefined);
    await runtime?.close();
  }
}

async function untilAborted<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  let abort: () => void = () => {};
  const cancelled = new Promise<never>((_, reject) => { abort = () => reject(signal.reason); signal.addEventListener("abort", abort, { once: true }); });
  try { signal.throwIfAborted(); return await Promise.race([work, cancelled]); }
  finally { signal.removeEventListener("abort", abort); }
}
