import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const dataDir = await mkdtemp(join(tmpdir(), "board-game-catalog-smoke-"));
const child = spawn(process.execPath, ["--import", "tsx", "src/host/server.ts"], {
  cwd: root,
  env: { ...process.env, PORT: "0", ADMIN_TOKEN: "catalog-smoke-key", GAME_CATALOG_DIR: dataDir },
  stdio: ["ignore", "pipe", "pipe"],
});

let logs = "";
child.stdout.setEncoding("utf8").on("data", (chunk: string) => { logs += chunk; });
child.stderr.setEncoding("utf8").on("data", (chunk: string) => { logs += chunk; });

async function serverUrl(): Promise<string> {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const match = logs.match(/Game catalog: http:\/\/localhost:(\d+)/);
    if (match) return `http://127.0.0.1:${match[1]}`;
    if (child.exitCode !== null) throw new Error(`Catalog server exited early:\n${logs}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Catalog server did not start:\n${logs}`);
}

try {
  const baseUrl = await serverUrl();
  const catalogResponse = await fetch(`${baseUrl}/api/games`);
  assert.equal(catalogResponse.status, 200);
  const games = await catalogResponse.json() as Array<{
    id: string; version: string; sha256: string; sizeBytes: number; downloadUrl: string;
  }>;
  assert.ok(games.length >= 1, "catalog contains built-in games");

  for (const game of games) {
    assert.match(game.sha256, /^[a-f0-9]{64}$/);
    assert.equal(game.version, game.sha256.slice(0, 16));
    assert.ok(game.sizeBytes > 0);
    const response = await fetch(new URL(`${game.downloadUrl}?version=${game.version}`, baseUrl));
    assert.equal(response.status, 200);
    const bundle = Buffer.from(await response.arrayBuffer());
    assert.equal(bundle.byteLength, game.sizeBytes);
    assert.equal(createHash("sha256").update(bundle).digest("hex"), game.sha256);
  }

  const denied = await fetch(`${baseUrl}/api/admin/games`, { method: "POST", body: "{}" });
  assert.equal(denied.status, 401, "publishing requires an admin token");
  const registered = await fetch(`${baseUrl}/api/admin/games`, {
    method: "POST", headers: { Authorization: "Bearer catalog-smoke-key", "Content-Type": "application/json" },
    body: JSON.stringify({ id: "smoke-upload", title: "Smoke upload", description: "test", icon: "🎲", minPlayers: 1, maxPlayers: 2 }),
  });
  assert.equal(registered.status, 201);
  const originalBundle = await readFile(join(root, "android/app/src/main/assets/games", games[0].id, "bundle.js"));
  const bundleSource = originalBundle.toString("utf8");
  const marker = bundleSource.match(/\/\*!__GAME_META__:([A-Za-z0-9+/=]+)__\*\//);
  assert.ok(marker, "built bundle contains static catalog metadata");
  const gameMetadata = JSON.parse(Buffer.from(marker[1], "base64").toString("utf8")) as { id: string };
  gameMetadata.id = "smoke-upload";
  const updatedMarker = `/*!__GAME_META__:${Buffer.from(JSON.stringify(gameMetadata)).toString("base64")}__*/`;
  const bundleBytes = Buffer.from(bundleSource
    .replace(marker[0], updatedMarker)
    .replace(`"id": "${games[0].id}"`, `"id": "smoke-upload"`));
  const mismatched = await fetch(`${baseUrl}/api/admin/games/smoke-upload/files/bundle.js`, {
    method: "PUT", headers: { Authorization: "Bearer catalog-smoke-key", "Content-Type": "application/octet-stream" }, body: originalBundle,
  });
  assert.equal(mismatched.status, 400, "bundle id must match the registered game id");
  for (const [name, bytes] of [["bundle.js", bundleBytes], ["board.dat", Buffer.from("resource bytes")]] as const) {
    const uploaded = await fetch(`${baseUrl}/api/admin/games/smoke-upload/files/${name}`, {
      method: "PUT", headers: { Authorization: "Bearer catalog-smoke-key", "Content-Type": "application/octet-stream" }, body: bytes,
    });
    assert.equal(uploaded.status, 200);
  }

  const published = await (await fetch(`${baseUrl}/api/games`)).json() as Array<{ id: string; files: Array<{ name: string; sha256: string; sizeBytes: number; downloadUrl: string }> }>;
  const uploadGame = published.find((game) => game.id === "smoke-upload");
  assert.ok(uploadGame, "uploaded game appears in public catalog");
  assert.equal(uploadGame.files.length, 2);
  for (const file of uploadGame.files) {
    const response = await fetch(new URL(`${file.downloadUrl}?version=${file.sha256.slice(0, 16)}`, baseUrl));
    assert.equal(response.status, 200);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(bytes.length, file.sizeBytes);
    assert.equal(createHash("sha256").update(bytes).digest("hex"), file.sha256);
  }
  assert.equal((await fetch(`${baseUrl}/api/games/not-a-game/bundle`)).status, 404);
  assert.equal((await fetch(`${baseUrl}/api/sdk`)).status, 200);
  assert.equal((await fetch(`${baseUrl}/downloads/sdk-contract`)).status, 200);
  assert.equal((await fetch(`${baseUrl}/ws`)).status, 404, "central server has no gameplay websocket");
  assert.match(await (await fetch(baseUrl)).text(), /Каталог игр/);
  console.log(`catalog-smoke: OK (${games.length} built-in; registration, upload, downloads, SDK; no gameplay socket)`);
} finally {
  if (child.exitCode === null) {
    child.kill();
    await new Promise<void>((resolve) => child.once("exit", () => resolve()));
  }
  await rm(dataDir, { recursive: true, force: true });
}
