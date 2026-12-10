import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { WebSocket } from "ws";

const root = fileURLToPath(new URL("../", import.meta.url));
const dataDir = await mkdtemp(join(tmpdir(), "board-game-relay-smoke-"));
const child = spawn(process.execPath, ["--import", "tsx", "src/host/server.ts"], {
  cwd: root,
  env: { ...process.env, PORT: "0", ADMIN_TOKEN: "relay-smoke-key", GAME_CATALOG_DIR: dataDir },
  stdio: ["ignore", "pipe", "pipe"],
});

let logs = "";
child.stdout.setEncoding("utf8").on("data", (chunk: string) => { logs += chunk; });
child.stderr.setEncoding("utf8").on("data", (chunk: string) => { logs += chunk; });

async function serverUrl(): Promise<string> {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const match = logs.match(/Game catalog: http:\/\/localhost:(\d+)/);
    if (match) return `ws://127.0.0.1:${match[1]}/relay`;
    if (child.exitCode !== null) throw new Error(`Relay server exited early:\n${logs}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Relay server did not start:\n${logs}`);
}

function connect(url: string): { ws: WebSocket; next: () => Promise<Record<string, unknown>> } {
  const ws = new WebSocket(url);
  const pending: Array<Record<string, unknown>> = [];
  const waiters: Array<(value: Record<string, unknown>) => void> = [];
  ws.on("message", (raw) => {
    const value = JSON.parse(raw.toString()) as Record<string, unknown>;
    const waiter = waiters.shift();
    if (waiter) waiter(value); else pending.push(value);
  });
  return {
    ws,
    next: () => new Promise((resolve, reject) => {
      if (pending.length) { resolve(pending.shift()!); return; }
      const timeout = setTimeout(() => reject(new Error("Timed out waiting for relay message")), 10_000);
      waiters.push((value) => { clearTimeout(timeout); resolve(value); });
    }),
  };
}

async function open(client: ReturnType<typeof connect>): Promise<void> {
  if (client.ws.readyState === WebSocket.OPEN) return;
  await new Promise<void>((resolve, reject) => {
    client.ws.once("open", resolve);
    client.ws.once("error", reject);
  });
}

function sendJoin(client: ReturnType<typeof connect>, role: "tv" | "phone", room: string): void {
  client.ws.send(JSON.stringify({ type: "relay-join", role, room }));
}

try {
  const url = await serverUrl();
  const missingTv = connect(url);
  await open(missingTv);
  const missingClose = new Promise<number>((resolve) => missingTv.ws.once("close", (code) => resolve(code)));
  sendJoin(missingTv, "phone", "MISSING");
  assert.equal((await missingTv.next()).type, "error");
  assert.equal(await missingClose, 1008);
  const tv = connect(url);
  await open(tv);
  sendJoin(tv, "tv", "SMOKE1");
  assert.deepEqual(await tv.next(), { type: "relay-ready" });
  tv.ws.send(JSON.stringify({ type: "relay-ping" }));
  assert.deepEqual(await tv.next(), { type: "relay-pong" });

  const duplicateTv = connect(url);
  await open(duplicateTv);
  sendJoin(duplicateTv, "tv", "SMOKE1");
  await new Promise<void>((resolve) => duplicateTv.ws.once("close", () => resolve()));

  const phone1 = connect(url);
  const phone2 = connect(url);
  await Promise.all([open(phone1), open(phone2)]);
  sendJoin(phone1, "phone", "SMOKE1");
  sendJoin(phone2, "phone", "SMOKE1");
  const ready1 = await phone1.next();
  const ready2 = await phone2.next();
  assert.equal(ready1.type, "relay-ready");
  assert.equal(ready2.type, "relay-ready");
  assert.equal(typeof ready1.clientId, "string");
  assert.equal(typeof ready2.clientId, "string");
  assert.notEqual(ready1.clientId, ready2.clientId);
  phone1.ws.send(JSON.stringify({ type: "relay-ping" }));
  assert.deepEqual(await phone1.next(), { type: "relay-pong" });

  const phonePayload = JSON.stringify({ type: "hello", name: "Phone" });
  phone1.ws.send(JSON.stringify({ type: "relay-message", clientId: "spoof", data: phonePayload }));
  assert.deepEqual(await tv.next(), { type: "relay-message", clientId: ready1.clientId, data: phonePayload });

  const broadcast = JSON.stringify({ type: "snapshot", value: 1 });
  tv.ws.send(JSON.stringify({ type: "relay-message", data: broadcast }));
  assert.deepEqual(await phone1.next(), { type: "relay-message", data: broadcast });
  assert.deepEqual(await phone2.next(), { type: "relay-message", data: broadcast });

  const targeted = JSON.stringify({ type: "private-scene", value: 2 });
  tv.ws.send(JSON.stringify({ type: "relay-message", clientId: ready2.clientId, data: targeted }));
  assert.deepEqual(await phone2.next(), { type: "relay-message", data: targeted });

  // Exercise the actual Farms Race images, not a tiny placeholder. The old
  // 64 KiB frame limit disconnected the TV while sending this envelope.
  const assets = Object.fromEntries(await Promise.all(["cards", "illustrations", "surfaces"].map(async (name) => [
    name, `data:image/png;base64,${(await readFile(join(root, "src/games/farms-race/assets", `${name}.png`))).toString("base64")}`,
  ])));
  const assetsPayload = JSON.stringify({ type: "assets", assets });
  const assetsFrame = JSON.stringify({ type: "relay-message", clientId: ready2.clientId, data: assetsPayload });
  assert.ok(Buffer.byteLength(assetsFrame) > 64 * 1024);
  assert.ok(Buffer.byteLength(assetsFrame) < 16 * 1024 * 1024);
  tv.ws.send(assetsFrame);
  assert.deepEqual(await phone2.next(), { type: "relay-message", data: assetsPayload });

  const oversized = connect(url);
  await open(oversized);
  sendJoin(oversized, "phone", "SMOKE1");
  const oversizedReady = await oversized.next();
  const oversizedClose = new Promise<number>((resolve) => oversized.ws.once("close", (code) => resolve(code)));
  oversized.ws.send(JSON.stringify({ type: "relay-message", data: "x".repeat(16 * 1024 * 1024) }));
  assert.equal(await oversizedClose, 1009);
  assert.deepEqual(await tv.next(), { type: "relay-left", clientId: oversizedReady.clientId });
  // A rejected oversized frame must not crash the process or evict other peers.
  tv.ws.send(JSON.stringify({ type: "relay-ping" }));
  assert.deepEqual(await tv.next(), { type: "relay-pong" });

  const departed = tv.next();
  phone1.ws.close();
  assert.deepEqual(await departed, { type: "relay-left", clientId: ready1.clientId });

  const phoneClose = new Promise<number>((resolve) => phone2.ws.once("close", (code) => resolve(code)));
  tv.ws.close();
  assert.equal(await phoneClose, 1012);

  const invalid = connect(url);
  await open(invalid);
  sendJoin(invalid, "phone", "bad room");
  await new Promise<void>((resolve) => invalid.ws.once("close", () => resolve()));
  console.log(`relay-smoke: OK (join, missing TV, role limits, broadcast, targeted delivery, ${Buffer.byteLength(assetsFrame)}-byte assets, oversize rejection, identity, disconnect cleanup, validation)`);
} finally {
  if (child.exitCode === null) {
    child.kill();
    await new Promise<void>((resolve) => child.once("exit", () => resolve()));
  }
  // Preserve the temporary test catalog; workspace instructions prohibit deletion.
}
