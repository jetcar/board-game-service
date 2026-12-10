import { mkdir, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import WebSocket from "ws";

const room = (process.argv[2] ?? "").trim().toUpperCase();
if (!/^[A-Z0-9]{4}$/.test(room)) throw new Error("Usage: node scripts/roads-and-citadels-playthrough.mjs ROOM");
const botCount = Number.parseInt(process.env.BOARDGAME_BOT_COUNT ?? "2", 10);
if (!Number.isInteger(botCount) || botCount < 2 || botCount > 5) throw new Error("BOARDGAME_BOT_COUNT must be between 2 and 5");
const endpoint = process.env.BOARDGAME_WS ?? "ws://127.0.0.1:18081";
const expansionEnabled = process.env.BOARDGAME_EXPANSION === "princess-dragon";
const actionDelayMs = Number(process.env.BOARDGAME_ACTION_DELAY_MS ?? "0");
if (!Number.isFinite(actionDelayMs) || actionDelayMs < 0) throw new Error("BOARDGAME_ACTION_DELAY_MS must be non-negative");
const adb = process.env.ANDROID_ADB ?? "C:\\Users\\user\\AppData\\Local\\Android\\Sdk\\platform-tools\\adb.exe";
const output = resolve(process.env.BOARDGAME_OUTPUT ?? "artifacts/roads-and-citadels-playthrough");
await mkdir(output, { recursive: true });

const stats = { room, endpoint, players: botCount, expansion: expansionEnabled, placements: 0, skips: 0, claims: 0, discards: 0, dragonMoves: 0, fairyMoves: 0, portalClaims: 0, princessRemovals: 0, screenshots: [], log: [] };
const bots = [];
let paused = false;
let readyToPlay = false;
let ended = false;
let finishing = false;
let failed;
let finishResolve;
const finished = new Promise((resolvePromise) => { finishResolve = resolvePromise; });
const delay = (ms) => new Promise((resolvePromise) => setTimeout(resolvePromise, ms));

function nodes(node, out = []) {
  if (!node || typeof node !== "object") return out;
  if (node.kind === "button") out.push(node);
  if (Array.isArray(node.children)) for (const child of node.children) nodes(child, out);
  return out;
}
function texts(node, out = []) {
  if (!node || typeof node !== "object") return out;
  if (node.kind === "text") out.push(node.text ?? "");
  if (Array.isArray(node.children)) for (const child of node.children) texts(child, out);
  return out;
}
function screenshot(name) {
  const path = resolve(output, name);
  const png = execFileSync(adb, ["exec-out", "screencap", "-p"], { maxBuffer: 16 * 1024 * 1024 });
  return writeFile(path, png).then(() => {
    stats.screenshots.push(name);
    console.log(`screenshot ${name}`);
  });
}
async function snapshotScreenshot(name, finish = false) {
  paused = true;
  await delay(700);
  await screenshot(name);
  if (finish) {
    ended = true;
    finishResolve();
  } else {
    paused = false;
    for (const bot of bots) if (bot.latestScene) maybeAct(bot);
  }
}
function sendAction(bot, button) {
  if (paused || bot.busy || ended || finishing) return;
  bot.busy = true;
  bot.socket.send(JSON.stringify({ type: "action", action: { type: button.action, payload: button.payload } }));
  const item = { bot: bot.name, action: button.action, payload: button.payload };
  stats.log.push(item);
  if (button.action === "place") {
    stats.placements++;
    if (stats.placements % 10 === 0) void snapshotScreenshot(`turn-${String(stats.placements).padStart(3, "0")}.png`);
  } else if (button.action === "claim") stats.claims++;
  else if (button.action === "skip") stats.skips++;
  else if (button.action === "discard") stats.discards++;
  const specialCounters = { "dragon-move": "dragonMoves", fairy: "fairyMoves", portal: "portalClaims", "princess-remove": "princessRemovals" };
  const counter = specialCounters[button.action];
  if (counter && ++stats[counter] === 1) void snapshotScreenshot(`first-${button.action}.png`);
  console.log(`${stats.log.length}: ${bot.name} ${button.action}${button.payload == null ? "" : ` ${JSON.stringify(button.payload)}`}`);
}
function maybeAct(bot) {
  if (paused || bot.busy || bot.actionTimer || ended || !bot.latestScene) return;
  const available = nodes(bot.latestScene).filter((button) => !button.disabled);
  const action = (expansionEnabled ? available.find((button) => button.action === "expansion" && button.payload === "on") : undefined)
    ?? available.find((button) => button.action === "start")
    ?? available.find((button) => button.action === "dragon-move")
    ?? available.find((button) => button.action === "princess-remove")
    ?? available.find((button) => button.action === "princess-keep")
    ?? available.find((button) => button.action === "place")
    ?? available.find((button) => button.action === "portal")
    ?? available.find((button) => button.action === "portal-page" && button.label === "Портал: выбрать другой тайл")
    ?? (stats.placements % 3 === 0 ? available.find((button) => button.action === "fairy") : undefined)
    ?? available.find((button) => button.action === "claim")
    ?? available.find((button) => button.action === "fairy")
    ?? available.find((button) => button.action === "discard")
    ?? available.find((button) => button.action === "skip");
  if (action) {
    const signature = bot.lastSignature;
    bot.actionTimer = setTimeout(() => {
      bot.actionTimer = null;
      if (bot.lastSignature === signature) sendAction(bot, action);
      else maybeAct(bot);
    }, actionDelayMs);
  }
}
function connectBot(name) {
  return new Promise((resolvePromise, rejectPromise) => {
    const bot = { name, socket: new WebSocket(endpoint), lastSignature: "", latestScene: null, busy: false };
    bots.push(bot);
    const timeout = setTimeout(() => rejectPromise(new Error(`${name}: connection timed out`)), 20_000);
    bot.socket.once("open", () => {
      bot.socket.send(JSON.stringify({ type: "hello", role: "phone", room, name }));
    });
    bot.socket.on("message", (bytes) => {
      let message;
      try { message = JSON.parse(bytes.toString()); } catch { return; }
      if (message.type === "error") { clearTimeout(timeout); rejectPromise(new Error(`${name}: ${message.message}`)); return; }
      if (message.type !== "snapshot" || !message.scene) return;
      clearTimeout(timeout);
      resolvePromise(bot);
      bot.latestScene = message.scene;
      const signature = JSON.stringify(message.scene);
      if (signature === bot.lastSignature) return;
      bot.lastSignature = signature;
      bot.busy = false;
      const renderedText = texts(message.scene).join(" ");
      if (/Игра завершена/.test(renderedText) && !finishing) {
        finishing = true;
        stats.finalText = renderedText;
        console.log(`game complete: ${renderedText}`);
        void snapshotScreenshot("final.png", true);
        return;
      }
      if (readyToPlay) maybeAct(bot);
    });
    bot.socket.once("error", (error) => { clearTimeout(timeout); rejectPromise(error); });
  });
}

try {
  await screenshot("00-before-players.png");
  for (let index = 0; index < botCount; index++) await connectBot(`Бот-${String.fromCharCode(0x410 + index)}`);
  console.log(`connected ${botCount} API bots to ${room}`);
  readyToPlay = true;
  for (const bot of bots) maybeAct(bot);
  const timeout = setTimeout(() => { failed = new Error("Game did not finish within 10 minutes"); finishResolve(); }, 10 * 60_000);
  await finished;
  clearTimeout(timeout);
  if (!ended) throw failed ?? new Error("Game stopped before completion");
  await delay(100);
  await writeFile(resolve(output, "result.json"), JSON.stringify(stats, null, 2), "utf8");
  console.log(`finished: ${stats.placements} placements, ${stats.claims} claims, ${stats.skips} skips, ${stats.discards} discards`);
} finally {
  for (const bot of bots) { clearTimeout(bot.actionTimer); bot.socket.close(); }
}
