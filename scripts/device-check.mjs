import { WebSocket } from "ws";

const host = process.argv[2] ?? "192.168.0.230";
const port = process.argv[3] ?? "8081";
const room = process.argv[4] ?? "SS73";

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

  await waitFor(a.messages, (m) => m.type === "snapshot" && JSON.stringify(m.scene).includes("Вскрыть карту"));
  await waitFor(b.messages, (m) => m.type === "snapshot" && JSON.stringify(m.scene).includes("Вскрыть карту"));
  console.log("1) both phones got private snapshot with reveal button");

  a.ws.send(JSON.stringify({ type: "action", action: { type: "reveal" } }));
  b.ws.send(JSON.stringify({ type: "action", action: { type: "reveal" } }));

  await waitFor(a.messages, (m) => m.type === "snapshot" && JSON.stringify(m.scene).includes("Следующий раунд"));
  await waitFor(b.messages, (m) => m.type === "snapshot" && JSON.stringify(m.scene).includes("Следующий раунд"));
  console.log("2) reveal round-trip OK — result pushed to both phones");

  a.ws.close();
  b.ws.close();
  process.exit(0);
}

main().catch((e) => {
  console.error("FAILED:", e.message);
  process.exit(1);
});
