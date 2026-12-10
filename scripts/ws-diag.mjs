import { WebSocket } from "ws";

const host = process.argv[2] ?? "192.168.0.230";
const port = process.argv[3] ?? "8081";
const room = process.argv[4] ?? "SS73";
const ws = new WebSocket(`ws://${host}:${port}`);
ws.on("open", () => {
  console.log("OPEN");
  ws.send(JSON.stringify({ type: "hello", role: "phone", room, name: "Диагноз" }));
});
ws.on("message", (d) => {
  console.log("MSG", String(d));
  process.exit(0);
});
ws.on("error", (e) => {
  console.log("ERR", e.message);
  process.exit(1);
});
ws.on("close", (c, r) => {
  console.log("CLOSE", c, r.toString());
  process.exit(1);
});
setTimeout(() => {
  console.log("TIMEOUT (no open within 6s)");
  process.exit(1);
}, 6000);
