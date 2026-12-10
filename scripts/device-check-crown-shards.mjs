import assert from "node:assert/strict";
import { WebSocket } from "ws";

const host = process.argv[2] ?? "127.0.0.1";
const port = process.argv[3] ?? "18081";
const room = process.argv[4] ?? "XXXX";

function connect(name) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://${host}:${port}`);
    const messages = [];
    ws.on("open", () => ws.send(JSON.stringify({ type: "hello", role: "phone", room, name })));
    ws.on("message", (raw) => {
      const message = JSON.parse(String(raw));
      messages.push(message);
      if (message.type === "welcome") resolve({ ws, messages });
    });
    ws.on("error", reject);
  });
}

function waitFor(messages, predicate, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const timer = setInterval(() => {
      const result = messages.find(predicate);
      if (result) { clearInterval(timer); resolve(result); }
      else if (Date.now() - started > timeoutMs) { clearInterval(timer); reject(new Error("snapshot timeout")); }
    }, 25);
  });
}

function buttons(node, result = []) {
  if (!node || typeof node !== "object") return result;
  if (node.kind === "button") result.push(node);
  for (const child of node.children ?? []) buttons(child, result);
  return result;
}

async function main() {
  const alice = await connect("Алиса");
  const bob = await connect("Боб");
  const firstTurn = await waitFor(alice.messages, (m) => m.type === "snapshot" && buttons(m.scene).some((b) => b.action === "play-card"));
  const scout = buttons(firstTurn.scene).find((b) => b.action === "play-card" && b.label.includes("Разведка"));
  assert.ok(scout, "active player sees a private scout card");
  alice.ws.send(JSON.stringify({ type: "action", action: { type: "play-card", payload: scout.payload } }));
  const moveScene = await waitFor(alice.messages, (m) => m.type === "snapshot" && buttons(m.scene).some((b) => b.action === "move"));
  const destination = buttons(moveScene.scene).find((b) => b.action === "move" && b.payload === "1,0");
  assert.ok(destination, "the legal forest destination is offered");
  alice.ws.send(JSON.stringify({ type: "action", action: { type: "move", payload: destination.payload } }));
  await waitFor(alice.messages, (m) => m.type === "snapshot" && JSON.stringify(m.scene).includes("Ход игрока Боб"));
  console.log("device-check-crown-shards: private card → legal move → next player's turn OK");
  alice.ws.close();
  bob.ws.close();
}

main().catch((error) => { console.error("device-check-crown-shards FAILED:", error.message); process.exit(1); });
