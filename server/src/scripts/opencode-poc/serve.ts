import { once } from "node:events";
import { closeServer, startRuntime } from "./runtime.js";
import { startShim } from "./shim.js";

const live = process.argv.includes("--live");
const nativeSchema = process.argv.includes("--native-schema");
const portFlag = process.argv.indexOf("--port");
const port = portFlag < 0 ? 4097 : Number(process.argv[portFlag + 1]);
if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error("--port must be 0..65535");
const runtime = await startRuntime({ exact: true, live, direct: live, stock: nativeSchema, nativeSchema });
let shim;
try {
  shim = await startShim(runtime, port);
  console.log(`${live ? "LIVE FREE MODEL" : "MOCK PROVIDER"}: ${shim.url}/v1/chat/completions`);
  console.log(nativeSchema ? "Native StructuredOutput bridge: exact prompts, native tools present, non-streaming only." : "Exact API request mode: one system + one user message, JSON Schema, temperature/top_p/max_tokens, JSON or SSE output.");
  console.log("No personal credentials loaded. Ctrl-C stops both servers and removes temporary sessions.");
  await Promise.race([once(process, "SIGINT"), once(process, "SIGTERM")]);
} finally { if (shim) await closeServer(shim.server); await runtime.stop(); }
