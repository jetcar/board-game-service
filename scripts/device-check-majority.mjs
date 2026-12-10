import { WebSocket } from "ws";

const host = process.argv[2] ?? "192.168.0.230";
const port = process.argv[3] ?? "8081";
const room = process.argv[4] ?? "XXXX";

function connect(name) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://${host}:${port}`);
    const messages = [];
    ws.on("open", () => ws.send(JSON.stringify({ type: "hello", role: "phone", room, name })));
    ws.on("message", (d) => {
      const m = JSON.parse(String(d));
      messages.push(m);
      if (m.type === "welcome") resolve({ ws, messages, pid: m.playerId });
    });
    ws.on("error", reject);
  });
}

function waitFor(messages, pred, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const iv = setInterval(() => {
      const found = messages.find(pred);
      if (found) {
        clearInterval(iv);
        resolve(found);
      } else if (Date.now() - start > timeoutMs) {
        clearInterval(iv);
        reject(new Error("timeout"));
      }
    }, 25);
  });
}

async function main() {
  const a = await connect("Алиса");
  const b = await connect("Боб");
  const c = await connect("Вера");

  for (const p of [a, b, c]) {
    await waitFor(p.messages, (m) => m.type === "snapshot" && JSON.stringify(m.scene).includes('"action":"vote"'));
  }
  console.log("1) three phones got private vote buttons");

  a.ws.send(JSON.stringify({ type: "action", action: { type: "vote", payload: "A" } }));
  b.ws.send(JSON.stringify({ type: "action", action: { type: "vote", payload: "A" } }));
  c.ws.send(JSON.stringify({ type: "action", action: { type: "vote", payload: "B" } }));

  for (const p of [a, b, c]) {
    await waitFor(p.messages, (m) => m.type === "snapshot" && JSON.stringify(m.scene).includes("угадал"));
  }
  console.log("2) majority vote round-trip OK (result pushed to all phones)");

  a.ws.close();
  b.ws.close();
  c.ws.close();
  process.exit(0);
}

main().catch((e) => {
  console.error("FAILED:", e.message);
  process.exit(1);
});
