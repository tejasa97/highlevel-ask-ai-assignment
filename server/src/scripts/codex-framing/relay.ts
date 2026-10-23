// Transparent request recorder. CLI owns authentication; headers stay in memory.
// Never rewrites model input. Only disables WS compression negotiation for inspection.
import { createServer } from "node:http";
import { request as httpsRequest } from "node:https";
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";

export function frames(onMessage: (value: any) => void) {
  let pending = Buffer.alloc(0), parts: Buffer[] = [];
  return (chunk: Buffer) => {
    pending = Buffer.concat([pending, chunk]);
    while (pending.length >= 2) {
      const opcode = pending[0]! & 15, fin = !!(pending[0]! & 0x80), masked = !!(pending[1]! & 0x80);
      if (pending[0]! & 0x70) throw Error("Expected uncompressed WebSocket frames");
      let length = pending[1]! & 127, offset = 2;
      if (length === 126) { if (pending.length < 4) return; length = pending.readUInt16BE(2); offset = 4; }
      else if (length === 127) { if (pending.length < 10) return; length = Number(pending.readBigUInt64BE(2)); offset = 10; }
      if (length > 4 * 1024 * 1024) throw Error("Capture frame exceeds limit");
      if (pending.length < offset + (masked ? 4 : 0) + length) return;
      const mask = masked ? pending.subarray(offset, offset + 4) : null;
      if (masked) offset += 4;
      const payload = Buffer.from(pending.subarray(offset, offset + length));
      if (mask) for (let i = 0; i < payload.length; i++) payload[i] = payload[i]! ^ mask[i % 4]!;
      pending = pending.subarray(offset + length);
      if (opcode === 1 || opcode === 0) {
        parts.push(payload);
        if (fin) { onMessage(JSON.parse(Buffer.concat(parts).toString("utf8"))); parts = []; }
      }
    }
  };
}

export async function relay(out: string) {
  await mkdir(out, { recursive: true });
  let context: Record<string, unknown> = {}, n = 0;
  const captures: any[] = [], writes: Promise<unknown>[] = [], sockets = new Set<any>();
  const save = (body: any, transport: string) => {
    const text = JSON.stringify(body);
    const item = { ...context, index: ++n, at: Date.now(), transport, generate: body.generate !== false,
      file: `request-${n}.json`, bytes: Buffer.byteLength(text), sha256: createHash("sha256").update(text).digest("hex"), body };
    captures.push(item);
    writes.push(writeFile(join(out, item.file), JSON.stringify(body, null, 2), { mode: 0o600 }));
  };
  const server = createServer(async (req, res) => {
    try {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(Buffer.from(c));
      const raw = Buffer.concat(chunks);
      if (raw.length) save(JSON.parse(raw.toString()), "http");
      const upstream = httpsRequest({ hostname: "chatgpt.com", path: "/backend-api/codex/responses", method: req.method,
        headers: { ...req.headers, host: "chatgpt.com" } }, response => {
        res.writeHead(response.statusCode ?? 502, { "content-type": response.headers["content-type"] ?? "text/event-stream" });
        response.pipe(res);
      });
      upstream.on("error", () => { res.destroy(); });
      res.on("close", () => upstream.destroy());
      upstream.end(raw);
    } catch { res.writeHead(502); res.end("Capture failed"); }
  });
  server.on("upgrade", (req, socket, head) => {
    sockets.add(socket); socket.on("close", () => sockets.delete(socket)); socket.on("error", () => {});
    const headers = { ...req.headers, host: "chatgpt.com" };
    delete headers["sec-websocket-extensions"];
    const upstream = httpsRequest({ hostname: "chatgpt.com", path: "/backend-api/codex/responses", method: "GET", headers, timeout: 30000 });
    upstream.on("error", () => socket.destroy()); upstream.on("timeout", () => upstream.destroy());
    upstream.on("response", response => { socket.end(`HTTP/1.1 ${response.statusCode} Upstream failed\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); response.resume(); });
    const consume = frames(body => save(body, "websocket"));
    upstream.on("upgrade", (response, peer, peerHead) => {
      sockets.add(peer); peer.on("close", () => sockets.delete(peer)); peer.on("error", () => socket.destroy());
      const hs = Object.entries(response.headers).flatMap(([k,v]) => (Array.isArray(v) ? v : [v]).filter(v => v !== undefined).map(v => `${k}: ${v}`));
      socket.write(`HTTP/1.1 101 Switching Protocols\r\n${hs.join("\r\n")}\r\n\r\n`);
      if (peerHead.length) socket.write(peerHead);
      if (head.length) { consume(head); peer.write(head); }
      socket.on("data", (data: Buffer) => { try { consume(data); } catch { socket.destroy(); peer.destroy(); } });
      socket.pipe(peer); peer.pipe(socket);
    });
    upstream.end();
  });
  server.listen(0, "127.0.0.1"); await once(server, "listening");
  return { baseURL: `http://127.0.0.1:${(server.address() as any).port}/v1`, captures,
    context(value: Record<string, unknown>) { context = value; },
    async close() { for (const s of sockets) s.destroy(); server.closeAllConnections(); await new Promise<void>(r => server.close(() => r())); await Promise.all(writes); } };
}
