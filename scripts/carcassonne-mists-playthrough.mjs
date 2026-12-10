import { mkdir, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import WebSocket from "ws";

const room = (process.argv[2] ?? "").trim().toUpperCase();
if (!/^[A-Z0-9]{4}$/.test(room)) throw new Error("Usage: node scripts/carcassonne-mists-playthrough.mjs ROOM");
const botCount = Number.parseInt(process.env.BOARDGAME_BOT_COUNT ?? "4", 10);
const targetLevel = String(process.env.BOARDGAME_LEVEL ?? "2");
const endpoint = process.env.BOARDGAME_WS ?? "ws://127.0.0.1:18081";
const serial = process.env.ANDROID_SERIAL ?? "";
const adb = process.env.ANDROID_ADB ?? "C:\\Users\\user\\AppData\\Local\\Android\\Sdk\\platform-tools\\adb.exe";
const output = resolve(process.env.BOARDGAME_OUTPUT ?? "artifacts/carcassonne-mists-playthrough");
await mkdir(output, { recursive: true });

const stats = { room, endpoint, players: botCount, level: targetLevel, placements: 0, claims: 0, skips: 0, pointsTaken: 0, ghostsBanished: 0, screenshots: [], finalText: "" };
const bots = [];
let paused = false;
let readyToPlay = false;
let ended = false;
let finishing = false;
let levelSelected = false;
let failed;
let finishResolve;
const finished = new Promise((res) => { finishResolve = res; });
const delay = (ms) => new Promise((res) => setTimeout(res, ms));

function buttonsOf(node, out = []) {
  if (!node || typeof node !== "object") return out;
  if (node.kind === "button" && !node.disabled) out.push(node);
  if (Array.isArray(node.children)) for (const c of node.children) buttonsOf(c, out);
  return out;
}
function textsOf(node, out = []) {
  if (!node || typeof node !== "object") return out;
  if (node.kind === "text") out.push(node.text ?? "");
  if (Array.isArray(node.children)) for (const c of node.children) textsOf(c, out);
  return out;
}
function screenshot(name) {
  const path = resolve(output, name);
  const args = serial ? ["-s", serial, "exec-out", "screencap", "-p"] : ["exec-out", "screencap", "-p"];
  const png = execFileSync(adb, args, { maxBuffer: 16 * 1024 * 1024 });
  return writeFile(path, png).then(() => {
    stats.screenshots.push(name);
    console.log(`screenshot ${name}`);
  });
}
async function snapshotScreenshot(name, finish = false) {
  paused = true;
  await delay(650);
  await screenshot(name);
  if (finish) {
    ended = true;
    finishResolve();
  } else {
    paused = false;
    for (const bot of bots) if (bot.latestScene) maybeAct(bot);
  }
}
function sendAction(bot, btn) {
  if (paused || bot.busy || ended || finishing) return;
  bot.busy = true;
  bot.socket.send(JSON.stringify({ type: "action", action: { type: btn.action, payload: btn.payload } }));
  if (btn.action === "place") {
    stats.placements++;
    if (stats.placements === 60 || stats.placements === 100) {
      void snapshotScreenshot(`turn-${String(stats.placements).padStart(3, "0")}.png`);
    }
  } else if (btn.action === "claim") stats.claims++;
  else if (btn.action === "skip") stats.skips++;
  else if (btn.action === "score-points") stats.pointsTaken++;
  else if (btn.action === "banish-ghosts") stats.ghostsBanished++;
  console.log(`${bot.name}: ${btn.action}${btn.payload == null ? "" : ` ${btn.payload}`}`);
}
function maybeAct(bot) {
  if (paused || bot.busy || ended || !bot.latestScene) return;
  const avail = buttonsOf(bot.latestScene);
  const fullText = textsOf(bot.latestScene).join(" ");

  if (!levelSelected) {
    const lvlBtn = avail.find((b) => b.action === "level" && String(b.payload) === targetLevel && b.variant !== "primary");
    if (lvlBtn) {
      levelSelected = true;
      sendAction(bot, lvlBtn);
      return;
    }
  }
  const startBtn = avail.find((b) => b.action === "start");
  if (startBtn) {
    levelSelected = true;
    sendAction(bot, startBtn);
    return;
  }

  // Score-choice: banish ghosts if supply is <= 7 (keep team alive through all 120 tiles!), else take team points!
  const banishBtn = avail.find((b) => b.action === "banish-ghosts");
  const pointsBtn = avail.find((b) => b.action === "score-points");
  if (banishBtn || pointsBtn) {
    const supplyMatch = fullText.match(/запас:\s*(\d+)/);
    const lowSupply = supplyMatch ? Number(supplyMatch[1]) <= 7 : false;
    sendAction(bot, lowSupply && banishBtn ? banishBtn : (pointsBtn ?? banishBtn));
    return;
  }

  // Place tile: pick first (engine already sorts best cooperative moves first!)
  const placeBtn = avail.find((b) => b.action === "place");
  if (placeBtn) {
    sendAction(bot, placeBtn);
    return;
  }

  // Claim: prefer hound-claim or castle/city/road claim, else skip
  const claimBtn = avail.find((b) => b.action === "claim" && String(b.payload).endsWith(":hound"))
    ?? avail.find((b) => b.action === "claim");
  if (claimBtn) {
    sendAction(bot, claimBtn);
    return;
  }
  const skipBtn = avail.find((b) => b.action === "skip");
  if (skipBtn) sendAction(bot, skipBtn);
}
function connectBot(name) {
  return new Promise((res, rej) => {
    const bot = { name, socket: new WebSocket(endpoint), lastSignature: "", latestScene: null, busy: false };
    bots.push(bot);
    const timeout = setTimeout(() => rej(new Error(`${name}: connection timed out`)), 20_000);
    bot.socket.once("open", () => {
      bot.socket.send(JSON.stringify({ type: "hello", role: "phone", room, name }));
    });
    bot.socket.on("message", (bytes) => {
      let msg;
      try { msg = JSON.parse(bytes.toString()); } catch { return; }
      if (msg.type === "error") { clearTimeout(timeout); rej(new Error(`${name}: ${msg.message}`)); return; }
      if (msg.type !== "snapshot" || !msg.scene) return;
      clearTimeout(timeout);
      res(bot);
      bot.latestScene = msg.scene;
      const sig = JSON.stringify(msg.scene);
      if (sig === bot.lastSignature) return;
      bot.lastSignature = sig;
      bot.busy = false;
      const renderedText = textsOf(msg.scene).join(" ");
      if (/Игра завершена|Game over/.test(renderedText) && !finishing) {
        finishing = true;
        stats.finalText = renderedText;
        console.log(`GAME COMPLETE: ${renderedText}`);
        setTimeout(() => { void snapshotScreenshot("final-victory.png", true); }, 600);
        return;
      }
      if (readyToPlay) maybeAct(bot);
    });
    bot.socket.once("error", (err) => { clearTimeout(timeout); rej(err); });
  });
}

try {
  await screenshot("00-lobby.png");
  for (let i = 0; i < botCount; i++) {
    await connectBot(`Бот-${String.fromCharCode(0x410 + i)}`);
  }
  console.log(`connected ${botCount} bots to room ${room}`);
  await delay(400);
  await screenshot("01-lobby-4-bots.png");
  readyToPlay = true;
  for (const bot of bots) maybeAct(bot);
  const timeout = setTimeout(() => { failed = new Error("Game did not finish within 4 minutes"); finishResolve(); }, 4 * 60_000);
  await finished;
  clearTimeout(timeout);
  if (!ended) throw failed ?? new Error("Game stopped early");
  await writeFile(resolve(output, "result.json"), JSON.stringify(stats, null, 2), "utf8");
  console.log(`finished: placements=${stats.placements}, claims=${stats.claims}, points=${stats.pointsTaken}, banished=${stats.ghostsBanished}`);
} finally {
  for (const bot of bots) bot.socket.close();
}
