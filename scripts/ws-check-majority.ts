import { WebSocket } from "ws";

const BASE = "ws://127.0.0.1:8080/ws";

interface Msg {
  type: string;
  role?: string;
  room?: string;
  playerId?: string;
  screen?: string;
  scene?: unknown;
}

function open(hello: object): Promise<{ ws: WebSocket; messages: Msg[] }> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(BASE);
    const messages: Msg[] = [];
    ws.on("open", () => ws.send(JSON.stringify(hello)));
    ws.on("message", (raw) => {
      const m = JSON.parse(String(raw)) as Msg;
      messages.push(m);
      if (m.type === "welcome") resolve({ ws, messages });
    });
    ws.on("error", reject);
  });
}

function waitFor(messages: Msg[], pred: (m: Msg) => boolean, timeoutMs = 4000): Promise<Msg> {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const iv = setInterval(() => {
      const found = messages.find(pred);
      if (found) {
        clearInterval(iv);
        resolve(found);
      } else if (Date.now() - start > timeoutMs) {
        clearInterval(iv);
        reject(new Error("timeout waiting for message"));
      }
    }, 25);
  });
}

async function main() {
  const tv = await open({ type: "hello", role: "tv", gameId: "majority" });
  const tvWelcome = tv.messages.find((m) => m.type === "welcome");
  if (!tvWelcome?.room) throw new Error("no room code from TV");
  const room = tvWelcome.room;

  const p1 = await open({ type: "hello", role: "phone", room, name: "Алиса" });
  const p2 = await open({ type: "hello", role: "phone", room, name: "Боб" });
  const p3 = await open({ type: "hello", role: "phone", room, name: "Вера" });

  const s1 = await waitFor(p1.messages, (m) => m.type === "snapshot");
  await waitFor(p2.messages, (m) => m.type === "snapshot");
  await waitFor(p3.messages, (m) => m.type === "snapshot");

  const j1 = JSON.stringify(s1.scene);
  if (!j1.includes("Алиса")) throw new Error("p1 scene missing own name");
  if (j1.includes("Боб") || j1.includes("Вера")) throw new Error("p1 scene leaked another player");
  if (!j1.includes('"action":"vote"')) throw new Error("p1 scene missing vote buttons");

  p1.ws.send(JSON.stringify({ type: "action", action: { type: "vote", payload: "A" } }));
  p2.ws.send(JSON.stringify({ type: "action", action: { type: "vote", payload: "A" } }));
  p3.ws.send(JSON.stringify({ type: "action", action: { type: "vote", payload: "B" } }));

  await waitFor(tv.messages, (m) => {
    if (m.type !== "snapshot") return false;
    return JSON.stringify(m.scene).includes("результат");
  });

  console.log("ws-check-majority: OK — voting flowed, TV revealed, phones isolated");
  tv.ws.close();
  p1.ws.close();
  p2.ws.close();
  p3.ws.close();
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("ws-check-majority FAILED:", e.message);
    process.exit(1);
  });
