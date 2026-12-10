import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createContext, runInContext } from "node:vm";

const tempDir = await mkdtemp(join(tmpdir(), "bg-ai-smoke-"));
const adminToken = "ai-smoke-secret-token";
const port = 18940 + Math.floor(Math.random() * 400);
const baseUrl = `http://127.0.0.1:${port}`;

const child = spawn(process.execPath, ["--import", "tsx", "src/host/server.ts"], {
  env: {
    ...process.env,
    PORT: String(port),
    ADMIN_TOKEN: adminToken,
    GAME_CATALOG_DIR: tempDir,
  },
  stdio: ["ignore", "pipe", "pipe"],
});

async function waitReady(): Promise<void> {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/api/ai/status`);
      if (res.ok) return;
    } catch {
      // server starting
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error("Host server did not start in time");
}

try {
  await waitReady();

  // 1. Check /api/ai/status
  const statusRes = await fetch(`${baseUrl}/api/ai/status`);
  assert.equal(statusRes.status, 200);
  const status = (await statusRes.json()) as { mode: string; capabilities: string[] };
  assert.ok(status.mode === "gemini" || status.mode === "demo");
  assert.ok(status.capabilities.includes("game-generator"));
  assert.ok(status.capabilities.includes("content-pack"));
  assert.ok(status.capabilities.includes("tv-commentary"));

  // 2. Reject unauthorized game generation
  const unauthRes = await fetch(`${baseUrl}/api/ai/generate-game`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: "Space duel" }),
  });
  assert.equal(unauthRes.status, 401);

  // 3. Generate, bundle, smoke-verify, and publish a brand-new AI game into live TV catalog!
  const genRes = await fetch(`${baseUrl}/api/ai/generate-game`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      prompt: "Космическая дуэль на 2–4 игрока с тайными картами манёвров и щитов",
      title: "Космическая дуэль",
      icon: "🚀",
      players: "2–4",
      language: "ru",
    }),
  });
  assert.equal(genRes.status, 201, `generate-game failed: ${await genRes.clone().text()}`);
  const gen = (await genRes.json()) as {
    mode: string;
    game: { id: string; title: string };
    downloadUrl: string;
    smokeReport: { actionsDispatched: number; bundleBytes: number; reachedLobby: boolean };
  };
  assert.equal(gen.game.title, "Космическая дуэль");
  assert.ok(gen.smokeReport.bundleBytes > 1000, "compiled bundle.js has content");
  assert.ok(gen.smokeReport.actionsDispatched >= 4, "sandbox smoke played actions");

  // 4. Verify the AI-generated game is immediately downloadable from /api/games and runnable!
  const catalogRes = await fetch(`${baseUrl}/api/games`);
  const catalog = (await catalogRes.json()) as { id: string; downloadUrl: string }[];
  assert.ok(catalog.some((g) => g.id === gen.game.id), "AI game appears in live TV catalog");

  const bundleRes = await fetch(`${baseUrl}${gen.downloadUrl}`);
  assert.equal(bundleRes.status, 200);
  const bundleCode = await bundleRes.text();
  const sandbox: Record<string, unknown> = { console: { log() {}, warn() {}, error() {} } };
  runInContext(bundleCode, createContext(sandbox), { timeout: 2000 });
  assert.equal((sandbox.__gameMeta as { id: string }).id, gen.game.id);

  // 5. Verify AI Game Master content-pack (Explain It words + Mists events) & TV commentary
  const packRes = await fetch(`${baseUrl}/api/ai/content-pack`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ topic: "Киберпанк", kind: "explain-words", count: 5, language: "ru" }),
  });
  assert.equal(packRes.status, 200);
  const pack = (await packRes.json()) as { items: unknown[] };
  assert.equal(pack.items.length, 5);

  const commRes = await fetch(`${baseUrl}/api/ai/commentary`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      gameTitle: "Туманы над Каркассоном",
      event: "Бот-А закрыл полосу тумана и изгнал 4 призраков!",
      scoreboard: "Очки 48/65 · Призраки 11/15",
      language: "ru",
    }),
  });
  assert.equal(commRes.status, 200);
  const comm = (await commRes.json()) as { commentary: string };
  assert.ok(comm.commentary.length > 10);

  // 6. Verify trademark-clean public showcase catalog & startup landing page
  const showcaseRes = await fetch(`${baseUrl}/api/games?showcase=public`);
  assert.equal(showcaseRes.status, 200);
  const showcase = (await showcaseRes.json()) as { id: string; title: string }[];
  const mistsShowcase = showcase.find((g) => g.id === "carcassonne-mists");
  assert.equal(mistsShowcase?.title, "Туманы цитадели", "public showcase uses trademark-clean title");
  assert.ok(!showcase.some((g) => /carcassonne|catan|colt express|farms race/i.test(g.title)), "public showcase titles contain no third-party brands");

  const landingRes = await fetch(`${baseUrl}/landing`);
  assert.equal(landingRes.status, 200);
  const landingHtml = await landingRes.text();
  assert.ok(landingHtml.includes("TableCast AI") && landingHtml.includes("Google Gemini"), "landing page renders cleanly");

  // 7. Verify universal web phone client (/play) with Android intent:// deep link + browser fallback
  const playRes = await fetch(`${baseUrl}/play?room=TEST&host=127.0.0.1&port=8081`);
  assert.equal(playRes.status, 200);
  const playHtml = await playRes.text();
  assert.ok(playHtml.includes("intent://join?"), "web client includes Android app deep-link intent");
  assert.ok(playHtml.includes("S.browser_fallback_url="), "web client falls back seamlessly to browser if app is not installed");
  assert.ok(playHtml.includes("WebSocket"), "web client connects over WebSocket");

  console.log(
    `ai.smoke: OK (mode=${gen.mode}, generated=${gen.game.id}, bundle=${gen.smokeReport.bundleBytes}B, actions=${gen.smokeReport.actionsDispatched})`,
  );
} finally {
  child.kill();
  await rm(tempDir, { recursive: true, force: true });
}
