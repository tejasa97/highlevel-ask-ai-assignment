import type { Planner } from "./types.js";

/** CLI entrypoints own persistent adapters; release them on Ctrl-C/termination too. */
export function closePlannerOnSignals(planner: Planner): void {
  if (!planner.close) return;
  for (const [signal, code] of [["SIGINT", 130], ["SIGTERM", 143]] as const) {
    process.once(signal, () => {
      void planner.close!().then(() => process.exit(code), error => {
        console.error(`Could not stop ${planner.name}: ${(error as Error).message}`);
        process.exit(1);
      });
    });
  }
}
