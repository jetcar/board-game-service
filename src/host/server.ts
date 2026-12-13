import http from "node:http";
import { networkInterfaces } from "node:os";
import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { readdir, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { basename, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocket, WebSocketServer } from "ws";
import { getAiStatus } from "../ai/gemini.js";
import { generateGame } from "../ai/game-generator.js";
import { generateContentPack, generateTvCommentary, type ContentPackKind } from "../ai/game-master.js";
import { applyPublicShowcase } from "./public-catalog.js";

// This process publishes game files and forwards opaque multiplayer envelopes when
// a TV cannot be reached directly. It never interprets game state or runs games.
const rootDir = fileURLToPath(new URL("../../", import.meta.url));
const staticDir = fileURLToPath(new URL("./static/", import.meta.url));
const landingDir = join(rootDir, "landing");
const docsDir = join(rootDir, "docs");
const PUBLIC_SHOWCASE_DEFAULT = process.env.PUBLIC_SHOWCASE === "1" || process.env.PUBLIC_SHOWCASE === "true";
const PORT = Number(process.env.PORT ?? 8080);
const DATA_DIR = resolve(process.env.GAME_CATALOG_DIR ?? join(rootDir, "game-catalog-data"));
const STORE_FILE = join(DATA_DIR, "catalog.json");
const MAX_FILE_BYTES = 15 * 1024 * 1024;
const MAX_GAME_BYTES = 30 * 1024 * 1024;
const ID_RE = /^[a-z0-9][a-z0-9-]{0,47}$/;
const NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/;
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || randomBytes(24).toString("base64url");
// Asset envelopes carry embedded images. Keep a finite frame limit large enough
// for a complete game asset set, including JSON/base64 overhead.
const RELAY_MAX_PAYLOAD = 16 * 1024 * 1024;
const RELAY_MAX_PHONES = 32;
const RELAY_ROOM_RE = /^[A-Za-z0-9_-]{1,64}$/;

type StoredFile = { name: string; sizeBytes: number; sha256: string };
type PublishedGame = {
  id: string; title: string; description: string; icon: string;
  minPlayers: number; maxPlayers: number; files: StoredFile[];
};
type GameMetadata = Pick<PublishedGame, "id" | "title" | "description" | "icon" | "minPlayers" | "maxPlayers">;
const builtins = new Map<string, { metadata: GameMetadata; bundlePath: string; iconPath?: string }>();

for (const id of await readdir(join(rootDir, "src/games"))) {
  const bundlePath = join(rootDir, "android/app/src/main/assets/games", id, "bundle.js");
  const iconCandidate = join(rootDir, "android/app/src/main/assets/games", id, "icon.png");
  try {
    const source = await readFile(bundlePath, "utf8");
    const marker = source.match(/\/\*!__GAME_META__:([A-Za-z0-9+/=]+)__\*\//);
    if (!marker) continue;
    const metadata = validMetadata(JSON.parse(Buffer.from(marker[1], "base64").toString("utf8")) as unknown);
    if (!metadata || metadata.id !== id) continue;
    const hasIcon = await readFile(iconCandidate).then(() => true, () => false);
    builtins.set(id, { metadata, bundlePath, ...(hasIcon ? { iconPath: iconCandidate } : {}) });
  } catch { continue; }
}

await mkdir(DATA_DIR, { recursive: true });
let published: PublishedGame[] = [];
try {
  const parsed = JSON.parse(await readFile(STORE_FILE, "utf8")) as unknown;
  if (Array.isArray(parsed)) published = parsed.filter(isPublishedGame);
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
}

function isPublishedGame(value: unknown): value is PublishedGame {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<PublishedGame>;
  return typeof item.id === "string" && ID_RE.test(item.id) && typeof item.title === "string" &&
    typeof item.description === "string" && typeof item.icon === "string" &&
    Number.isInteger(item.minPlayers) && Number.isInteger(item.maxPlayers) && Array.isArray(item.files) &&
    item.files.every((file) => !!file && typeof file === "object" && NAME_RE.test(file.name) &&
      Number.isInteger(file.sizeBytes) && file.sizeBytes > 0 && typeof file.sha256 === "string" && /^[a-f0-9]{64}$/.test(file.sha256));
}

function json(res: http.ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

function authorized(req: http.IncomingMessage): boolean {
  const supplied = req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7) : "";
  const left = Buffer.from(supplied);
  const right = Buffer.from(ADMIN_TOKEN);
  return left.length === right.length && timingSafeEqual(left, right);
}

async function readJson(req: http.IncomingMessage, maxBytes = 64 * 1024): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const bytes = Buffer.from(chunk);
    size += bytes.length;
    if (size > maxBytes) throw Object.assign(new Error("Слишком большой запрос"), { status: 413 });
    chunks.push(bytes);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw Object.assign(new Error("Некорректный JSON"), { status: 400 }); }
}

async function readBytes(req: http.IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const bytes = Buffer.from(chunk);
    size += bytes.length;
    if (size > MAX_FILE_BYTES) throw Object.assign(new Error("Файл превышает лимит 15 МиБ"), { status: 413 });
    chunks.push(bytes);
  }
  if (size === 0) throw Object.assign(new Error("Файл пуст"), { status: 400 });
  return Buffer.concat(chunks);
}

async function saveCatalog(): Promise<void> {
  const temp = `${STORE_FILE}.${process.pid}.tmp`;
  await writeFile(temp, JSON.stringify(published, null, 2), "utf8");
  await rename(temp, STORE_FILE);
}

function validMetadata(body: unknown): GameMetadata | null {
  if (!body || typeof body !== "object") return null;
  const item = body as Record<string, unknown>;
  if (typeof item.id !== "string" || !ID_RE.test(item.id) || typeof item.title !== "string" ||
      !item.title.trim() || item.title.length > 100 || typeof item.description !== "string" ||
      item.description.length > 500 || typeof item.icon !== "string" || item.icon.length > 16 ||
      !Number.isInteger(item.minPlayers) || !Number.isInteger(item.maxPlayers) ||
      Number(item.minPlayers) < 1 || Number(item.maxPlayers) < Number(item.minPlayers) || Number(item.maxPlayers) > 32) return null;
  return { id: item.id, title: item.title.trim(), description: item.description, icon: item.icon || "🎲", minPlayers: Number(item.minPlayers), maxPlayers: Number(item.maxPlayers) };
}

function sha256(bytes: Buffer): string { return createHash("sha256").update(bytes).digest("hex"); }

function bundleMetadata(bytes: Buffer): GameMetadata | null {
  const source = bytes.toString("utf8");
  const matches = [...source.matchAll(/\/\*!__GAME_META__:([A-Za-z0-9+/=]+)__\*\//g)];
  if (matches.length !== 1) return null;
  try { return validMetadata(JSON.parse(Buffer.from(matches[0][1], "base64").toString("utf8"))); }
  catch { return null; }
}

async function fileInfo(filePath: string, name: string): Promise<StoredFile> {
  const bytes = await readFile(filePath);
  return { name, sizeBytes: bytes.byteLength, sha256: sha256(bytes) };
}

async function catalogEntry(metadata: GameMetadata, files: StoredFile[], downloadRoot: string, iconUrl?: string) {
  const bundle = files.find((file) => file.name === "bundle.js");
  if (!bundle) return null;
  return {
    ...metadata,
    ...(iconUrl ? { iconUrl } : {}),
    version: bundle.sha256.slice(0, 16), sha256: bundle.sha256, sizeBytes: bundle.sizeBytes,
    downloadUrl: `${downloadRoot}/bundle`,
    files: files.map((file) => ({ ...file, downloadUrl: `${downloadRoot}/files/${encodeURIComponent(file.name)}` })),
  };
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://localhost");
    const path = url.pathname;

    if (req.method === "GET" && path === "/api/games") {
      const useShowcase = PUBLIC_SHOWCASE_DEFAULT || url.searchParams.get("showcase") === "public";
      const entries = [];
      for (const [id, { metadata, bundlePath, iconPath }] of builtins) {
        const bundle = await fileInfo(bundlePath, "bundle.js").catch(() => null);
        if (!bundle) continue;
        const displayMeta = useShowcase ? applyPublicShowcase(metadata) : metadata;
        const entry = await catalogEntry(displayMeta, [bundle], `/api/games/${id}`, iconPath ? `/api/games/${id}/icon` : undefined);
        if (entry) entries.push(entry);
      }
      for (const game of published) {
        const gameDir = join(DATA_DIR, "games", game.id);
        const files = await Promise.all(game.files.map((file) => fileInfo(join(gameDir, file.name), file.name).catch(() => null)));
        if (files.some((file) => !file)) continue;
        const entry = await catalogEntry(game, files as StoredFile[], `/api/games/${game.id}`);
        if (entry) entries.push(entry);
      }
      return json(res, 200, entries);
    }

    if (req.method === "GET" && path === "/api/host-info") {
      const nets = networkInterfaces();
      const lanIps: string[] = [];
      for (const addrs of Object.values(nets)) {
        for (const a of addrs ?? []) {
          if (a.family === "IPv4" && !a.internal) lanIps.push(a.address);
        }
      }
      return json(res, 200, { lanIps });
    }

    if (req.method === "GET" && path === "/api/ai/status") {
      return json(res, 200, getAiStatus());
    }

    if (req.method === "POST" && path === "/api/ai/generate-game") {
      if (!authorized(req)) return json(res, 401, { error: "Нужен ключ администратора" });
      const body = (await readJson(req)) as Record<string, unknown>;
      const prompt = typeof body.prompt === "string" ? body.prompt : "";
      const playersMatch = typeof body.players === "string" ? body.players.match(/\d+/g)?.map(Number) : null;
      const minPlayers = typeof body.minPlayers === "number" ? body.minPlayers : (playersMatch?.[0] ?? 2);
      const maxPlayers = typeof body.maxPlayers === "number" ? body.maxPlayers : (playersMatch?.[1] ?? playersMatch?.[0] ?? 4);
      const generated = await generateGame({
        prompt,
        id: typeof body.id === "string" ? body.id.trim() || undefined : undefined,
        title: typeof body.title === "string" ? body.title.trim() || undefined : undefined,
        icon: typeof body.icon === "string" ? body.icon.trim() || undefined : undefined,
        minPlayers,
        maxPlayers,
        language: body.language === "en" ? "en" : "ru",
      });
      const meta = generated.metadata;
      if (builtins.has(meta.id)) {
        return json(res, 409, { error: `Идентификатор ${meta.id} уже занят встроенной игрой` });
      }
      const dir = join(DATA_DIR, "games", meta.id);
      await mkdir(dir, { recursive: true });
      const temp = join(dir, `bundle.js.${process.pid}.tmp`);
      await writeFile(temp, generated.bundleBuffer);
      await rename(temp, join(dir, "bundle.js"));
      const bundleFile: StoredFile = {
        name: "bundle.js",
        sizeBytes: generated.bundleBuffer.byteLength,
        sha256: sha256(generated.bundleBuffer),
      };
      const entry: PublishedGame = { ...meta, files: [bundleFile] };
      published = [...published.filter((item) => item.id !== meta.id), entry];
      await saveCatalog();
      return json(res, 201, {
        mode: generated.mode,
        model: generated.model,
        attempts: generated.attempts,
        game: entry,
        downloadUrl: `/api/games/${meta.id}/bundle`,
        smokeReport: generated.smokeReport,
      });
    }

    if (req.method === "POST" && path === "/api/ai/content-pack") {
      const body = (await readJson(req)) as Record<string, unknown>;
      const kind = (typeof body.kind === "string" ? body.kind : "explain-words") as ContentPackKind;
      const pack = await generateContentPack({
        topic: typeof body.topic === "string" ? body.topic : "",
        kind,
        count: typeof body.count === "number" ? body.count : 6,
        language: body.language === "en" ? "en" : "ru",
      });
      return json(res, 200, pack);
    }

    if (req.method === "POST" && path === "/api/ai/commentary") {
      const body = (await readJson(req)) as Record<string, unknown>;
      const result = await generateTvCommentary({
        gameTitle: typeof body.gameTitle === "string" ? body.gameTitle : "Туманы цитадели",
        event: typeof body.event === "string" ? body.event : "",
        scoreboard: typeof body.scoreboard === "string" ? body.scoreboard : undefined,
        language: body.language === "en" ? "en" : "ru",
      });
      return json(res, 200, result);
    }

    if (req.method === "GET" && path === "/api/sdk") {
      return json(res, 200, {
        contract: "/downloads/sdk-contract", guide: "/downloads/game-authoring",
        template: "/downloads/game-template", files: "JavaScript bundle named bundle.js plus optional assets",
      });
    }
    if (req.method === "GET" && path.startsWith("/downloads/")) {
      const docs: Record<string, [string, string]> = {
        "/downloads/sdk-contract": [join(docsDir, "03-sdk-contract.md"), "Контракт SDK"],
        "/downloads/game-authoring": [join(docsDir, "05-game-distribution.md"), "Руководство публикации"],
        "/downloads/game-template": [join(rootDir, "templates/game.ts"), "Шаблон игры"],
      };
      const selected = docs[path];
      if (!selected) return json(res, 404, { error: "Файл не найден" });
      const body = await readFile(selected[0]);
      res.writeHead(200, { "Content-Type": "text/markdown; charset=utf-8", "Content-Disposition": `attachment; filename="${basename(selected[0])}"` });
      return res.end(body);
    }

    if (path === "/api/admin/games" && req.method === "POST") {
      if (!authorized(req)) return json(res, 401, { error: "Нужен ключ администратора" });
      const metadata = validMetadata(await readJson(req));
      if (!metadata) return json(res, 400, { error: "Проверьте поля игры" });
      if (builtins.has(metadata.id)) return json(res, 409, { error: "Этот id уже занят" });
      const prior = published.find((item) => item.id === metadata.id);
      if (prior) {
        const same = (Object.keys(metadata) as (keyof GameMetadata)[]).every((key) => prior[key] === metadata[key]);
        if (same) return json(res, 200, { game: prior, uploadUrl: `/api/admin/games/${prior.id}/files/{filename}` });
        return json(res, 409, { error: "Этот id уже занят другими метаданными" });
      }
      const game: PublishedGame = { ...metadata, files: [] };
      published = [...published, game];
      await mkdir(join(DATA_DIR, "games", game.id), { recursive: true });
      await saveCatalog();
      return json(res, 201, { game, uploadUrl: `/api/admin/games/${game.id}/files/{filename}` });
    }

    const upload = path.match(/^\/api\/admin\/games\/([a-z0-9][a-z0-9-]{0,47})\/files\/([^/]+)$/);
    if (upload && req.method === "PUT") {
      if (!authorized(req)) return json(res, 401, { error: "Нужен ключ администратора" });
      const [, id, encodedName] = upload;
      const name = decodeURIComponent(encodedName);
      if (!NAME_RE.test(name) || name === "." || name === "..") return json(res, 400, { error: "Недопустимое имя файла" });
      const game = published.find((item) => item.id === id);
      if (!game) return json(res, 404, { error: "Игра не зарегистрирована" });
      const bytes = await readBytes(req);
      if (name === "bundle.js") {
        const metadata = bundleMetadata(bytes);
        if (!metadata) return json(res, 400, { error: "Некорректный bundle.js. Соберите игру через npm run bundle-games" });
        if (metadata.id !== id) return json(res, 400, { error: `id в bundle.js (${metadata.id}) не совпадает с зарегистрированным id (${id})` });
      }
      const dir = join(DATA_DIR, "games", id);
      const existingTotal = game.files.reduce((sum, item) => sum + item.sizeBytes, 0);
      const old = game.files.find((item) => item.name === name)?.sizeBytes ?? 0;
      if (existingTotal - old + bytes.byteLength > MAX_GAME_BYTES) return json(res, 413, { error: "Все файлы игры превышают лимит 30 МиБ" });
      const temp = join(dir, `${name}.${process.pid}.tmp`);
      await writeFile(temp, bytes);
      await rename(temp, join(dir, name));
      const item: StoredFile = { name, sizeBytes: bytes.byteLength, sha256: sha256(bytes) };
      game.files = [...game.files.filter((file) => file.name !== name), item];
      await saveCatalog();
      return json(res, 200, { file: item, published: game.files.some((file) => file.name === "bundle.js") });
    }

    const iconReq = path.match(/^\/api\/games\/([a-z0-9][a-z0-9-]{0,47})\/icon$/);
    if (iconReq && req.method === "GET") {
      const builtin = builtins.get(iconReq[1]);
      if (!builtin?.iconPath) return json(res, 404, { error: "Иконка не найдена" });
      const bytes = await readFile(builtin.iconPath);
      res.writeHead(200, { "Content-Type": "image/png", "Content-Length": bytes.byteLength, "Cache-Control": "public, max-age=3600" });
      return res.end(bytes);
    }

    const download = path.match(/^\/api\/games\/([a-z0-9][a-z0-9-]{0,47})\/(bundle|files\/(.+))$/);
    if (download && req.method === "GET") {
      const [, id, kind, rawName] = download;
      const builtin = builtins.get(id);
      let name = kind === "bundle" ? "bundle.js" : decodeURIComponent(rawName!);
      let filePath: string | undefined;
      let version: string | undefined;
      if (builtin && name === "bundle.js") {
        filePath = builtin.bundlePath;
      } else {
        const game = published.find((item) => item.id === id);
        if (!game || !game.files.some((file) => file.name === name)) return json(res, 404, { error: "Игра или файл не найдены" });
        filePath = join(DATA_DIR, "games", id, name);
      }
      const details = await fileInfo(filePath, name);
      version = details.sha256.slice(0, 16);
      const requestedVersion = url.searchParams.get("version");
      if (requestedVersion && requestedVersion !== version) return json(res, 409, { error: "Версия изменилась; обновите каталог" });
      const body = await readFile(filePath);
      res.writeHead(200, {
        "Content-Type": name.endsWith(".js") ? "text/javascript; charset=utf-8" : "application/octet-stream",
        "Content-Length": body.byteLength,
        "Content-Disposition": `attachment; filename="${name}"`,
        "Cache-Control": "no-cache", ETag: `"${details.sha256}"`,
      });
      return res.end(body);
    }

    if (req.method === "GET" && path === "/tv") {
      const body = await readFile(join(staticDir, "tv.html"));
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" });
      return res.end(body);
    }
    if (req.method === "GET" && path === "/play") {
      const body = await readFile(join(staticDir, "play.html"));
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" });
      return res.end(body);
    }
    if (req.method === "GET" && path === "/landing") {
      const body = await readFile(join(landingDir, "index.html"));
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(body);
    }
    if (req.method === "GET" && path === "/") {
      const body = await readFile(join(staticDir, "index.html"));
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(body);
    }
    if (req.method === "GET" && ["/app.js", "/style.css"].includes(path)) {
      const body = await readFile(join(staticDir, path.slice(1)));
      res.writeHead(200, { "Content-Type": path.endsWith(".js") ? "text/javascript; charset=utf-8" : "text/css; charset=utf-8" });
      return res.end(body);
    }
    return json(res, 404, { error: "Не найдено" });
  } catch (error) {
    const status = Number((error as { status?: number }).status ?? 500);
    return json(res, status, { error: status === 500 ? "Внутренняя ошибка сервера" : (error as Error).message });
  }
});

type RelayRoom = { tv: WebSocket | null; phones: Map<string, WebSocket> };
const relayRooms = new Map<string, RelayRoom>();
const relayServer = new WebSocketServer({ noServer: true, maxPayload: RELAY_MAX_PAYLOAD, perMessageDeflate: false });

function sendRelay(socket: WebSocket | null, message: unknown): void {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

function cleanupRelayRoom(roomName: string, room: RelayRoom): void {
  if (!room.tv && room.phones.size === 0 && relayRooms.get(roomName) === room) relayRooms.delete(roomName);
}

server.on("upgrade", (req, socket, head) => {
  let pathname: string;
  try { pathname = new URL(req.url ?? "/", "http://localhost").pathname; }
  catch { socket.destroy(); return; }
  if (pathname !== "/relay") { socket.destroy(); return; }
  relayServer.handleUpgrade(req, socket, head, (ws) => relayServer.emit("connection", ws, req));
});

relayServer.on("connection", (ws) => {
  // Oversized frames emit an error before closing with 1009. Handle it so an
  // invalid client frame cannot terminate the relay process.
  ws.on("error", () => {});
  let joined: { roomName: string; room: RelayRoom; role: "tv" | "phone"; clientId?: string } | undefined;
  const joinTimeout = setTimeout(() => ws.close(1008, "relay-join required"), 10_000);

  ws.on("message", (raw, isBinary) => {
    if (isBinary) { ws.close(1003, "Text messages only"); return; }
    let message: unknown;
    try { message = JSON.parse(raw.toString("utf8")); }
    catch { ws.close(1007, "Invalid JSON"); return; }
    if (!message || typeof message !== "object") { ws.close(1008, "Invalid message"); return; }
    const item = message as Record<string, unknown>;

    if (!joined) {
      if (item.type !== "relay-join" || (item.role !== "tv" && item.role !== "phone") ||
          typeof item.room !== "string" || !RELAY_ROOM_RE.test(item.room)) {
        ws.close(1008, "Invalid relay-join"); return;
      }
      const role = item.role;
      const roomName = item.room;
      const room = relayRooms.get(roomName) ?? { tv: null, phones: new Map<string, WebSocket>() };
      if (role === "phone" && room.tv?.readyState !== WebSocket.OPEN) {
        sendRelay(ws, { type: "error", message: "Телевизор не подключён к комнате. Подключитесь напрямую или повторите позже." });
        ws.close(1008, "TV not connected"); return;
      }
      if (role === "tv" && room.tv) { ws.close(1008, "TV already joined"); return; }
      if (role === "phone" && room.phones.size >= RELAY_MAX_PHONES) { ws.close(1008, "Room is full"); return; }
      relayRooms.set(roomName, room);
      joined = role === "tv" ? { roomName, room, role } : { roomName, room, role, clientId: randomUUID() };
      if (role === "tv") room.tv = ws;
      else room.phones.set(joined.clientId!, ws);
      clearTimeout(joinTimeout);
      sendRelay(ws, joined.clientId ? { type: "relay-ready", clientId: joined.clientId } : { type: "relay-ready" });
      return;
    }

    if (item.type === "relay-ping") {
      sendRelay(ws, { type: "relay-pong" });
      return;
    }

    if (item.type !== "relay-message" || typeof item.data !== "string" || Buffer.byteLength(item.data, "utf8") > RELAY_MAX_PAYLOAD) {
      ws.close(1008, "Invalid relay-message"); return;
    }
    if (joined.role === "phone") {
      sendRelay(joined.room.tv, { type: "relay-message", clientId: joined.clientId, data: item.data });
      return;
    }
    if (typeof item.clientId === "string") {
      const target = joined.room.phones.get(item.clientId);
      if (target) sendRelay(target, { type: "relay-message", data: item.data });
    } else {
      for (const phone of joined.room.phones.values()) sendRelay(phone, { type: "relay-message", data: item.data });
    }
  });

  ws.on("close", () => {
    clearTimeout(joinTimeout);
    if (!joined) return;
    if (joined.role === "tv") {
      if (joined.room.tv === ws) joined.room.tv = null;
      for (const phone of joined.room.phones.values()) phone.close(1012, "TV disconnected");
      joined.room.phones.clear();
    } else {
      joined.room.phones.delete(joined.clientId!);
      sendRelay(joined.room.tv, { type: "relay-left", clientId: joined.clientId });
    }
    cleanupRelayRoom(joined.roomName, joined.room);
  });
});

server.listen(PORT, "0.0.0.0", () => {
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : PORT;
  console.log(`Game catalog: http://localhost:${port}`);
  console.log(`  Games API: http://localhost:${port}/api/games`);
  console.log(`  Admin token: ${ADMIN_TOKEN}`);
  console.log("  Multiplayer sessions run locally on each TV.");
});
