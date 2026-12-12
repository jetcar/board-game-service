import atlas from "./assets/terrain-atlas.png";
import seaFrame from "./assets/sea-frame.png";
import type { Game, SceneNode } from "../../sdk/types.js";
import { button, column, divider, row, settlersBoard, spacer, text, zoomView } from "../../sdk/scene.js";
import { COSTS, RESOURCES, canAfford, construct, createBoard, emptyStock, legalTargets, points, produce, startIsland, tradeRate } from "./rules.js";
import type { Build, Hex, Resource, State } from "./rules.js";

const LABEL: Record<Resource | "desert", string> = { wood: "🌲 Дерево", brick: "🧱 Кирпич", grain: "🌾 Зерно", wool: "🐑 Шерсть", ore: "⛰ Руда", desert: "🏜 Пустыня" };
const ICON: Record<Resource | "desert", string> = { wood: "🌲", brick: "🧱", grain: "🌾", wool: "🐑", ore: "⛰", desert: "🏜" };
const COLORS = ["#FFB454", "#67D5FF", "#DC91FF", "#8BDC86"];
const MARKS = ["🟠", "🔵", "🟣", "🟢"];
const BUILDS: Build[] = ["road", "settlement", "city"];
const BUILD_LABEL: Record<Build, string> = { road: "Дорога", settlement: "Поселение", city: "Город" };
const VERTEX_DIRS = ["ЮВ", "Ю", "ЮЗ", "СЗ", "С", "СВ"];
const EDGE_DIRS = ["ЮВ", "ЮЗ", "З", "СЗ", "СВ", "В"];
const active = (s: State) => s.order[s.turn % s.order.length] ?? "";
const playerName = (s: State, pid: string) => s.names[pid] ?? pid;
const mark = (s: State, pid: string) => MARKS[s.order.indexOf(pid)] ?? "○";
const color = (s: State, pid: string) => COLORS[s.order.indexOf(pid)] ?? "#FFFFFF";
const costLabel = (kind: Build) => RESOURCES.filter(r => COSTS[kind][r]).map(r => `${ICON[r]}${COSTS[kind][r]}`).join(" ");
const hexName = (s: State, id: string) => String.fromCharCode(65 + s.board.hexes.findIndex(h => h.id === id));
const hexById = (s: State, id: string) => s.board.hexes.find(h => h.id === id);
const totalCards = (s: State, pid: string) => RESOURCES.reduce((sum, r) => sum + (s.stock[pid]?.[r] ?? 0), 0);

function vertexLabel(s: State, id: string, withResources = false): string {
  const vertex = s.board.vertices[id];
  if (!vertex) return id;
  const hexes = vertex.hexes.map(hid => hexById(s, hid)).filter((h): h is Hex => !!h);
  const names = hexes.map(h => hexName(s, h.id)).join("·");
  const dir = hexes.length < 3 && hexes[0] ? ` [${VERTEX_DIRS[hexes[0].vertices.indexOf(id)] ?? ""}]` : "";
  if (!withResources) return `${names}${dir}`;
  const yieldInfo = hexes.map(h => `${ICON[h.terrain]}${h.number || ""}`).join(" ");
  const port = s.board.ports.find(p => p.vertices.includes(id));
  const portTag = port ? ` · ⚓${port.rate}:1${port.resource ? ICON[port.resource] : ""}` : "";
  return `${names}${dir} (${yieldInfo})${portTag}`;
}

function edgeLabel(s: State, id: string, pid?: string): string {
  const edge = s.board.edges[id];
  if (!edge) return id;
  const adj = s.board.hexes.filter(h => h.edges.includes(id));
  const base = adj.length === 2
    ? `${hexName(s, adj[0].id)}/${hexName(s, adj[1].id)} (${ICON[adj[0].terrain]}/${ICON[adj[1].terrain]})`
    : adj[0]
      ? `Край ${hexName(s, adj[0].id)} [${EDGE_DIRS[adj[0].edges.indexOf(id)] ?? ""}]`
      : id;
  if (!pid) return adj.length === 2 ? `${hexName(s, adj[0].id)}/${hexName(s, adj[1].id)}` : base;
  const atBuilding = edge.ends.some(v => s.buildings[v]?.owner === pid);
  return atBuilding ? `${base} · у ⌂` : base;
}

function targetLabel(s: State, kind: Build, id: string, pid: string): string {
  return kind === "road" ? edgeLabel(s, id, pid) : vertexLabel(s, id, true);
}

function diceLabel(s: State): string {
  return s.dice ? `🎲 ${s.dice[0]} + ${s.dice[1]} = ${s.dice[0] + s.dice[1]}` : "🎲 Бросьте кубики";
}

function islandBoard(
  s: State,
  opts: {
    targets?: { kind: Build; id: string; action: string; payload?: unknown }[];
    width?: number;
    height?: number;
  } = {},
): SceneNode {
  return settlersBoard(
    "atlas",
    s.board.hexes.map(h => ({
      id: h.id, label: hexName(s, h.id), q: h.q, r: h.r, terrain: h.terrain, number: h.number, vertices: h.vertices, edges: h.edges,
    })),
    Object.entries(s.buildings).map(([vertex, b]) => ({ vertex, color: color(s, b.owner), level: b.level })),
    Object.entries(s.roads).map(([edge, owner]) => ({ edge, color: color(s, owner) })),
    s.board.ports.map(p => ({ edge: p.edge, rate: p.rate, resource: p.resource })),
    opts,
  );
}

function phone(s: State, pid: string, connected: Set<string>): SceneNode {
  const current = active(s), mine = current === pid, playing = s.phase !== "lobby", enough = s.order.filter(id => connected.has(id)).length >= 3;
  const nodes: SceneNode[] = [text(`${mark(s, pid)} ${playerName(s, pid)}`, { size: "l", weight: "bold", color: color(s, pid) })];
  if (!s.order.includes(pid)) return column([text("Партия уже началась", { size: "l" }), text("Можно наблюдать за островом на ТВ.")]);
  if (!playing) {
    nodes.push(
      text(`Игроки: ${s.order.length}/4 · нужно минимум 3`, { weight: "bold" }),
      text("Как играть:", { weight: "bold" }),
      text("1. На старте каждый получает 2 поселения и 2 дороги.", { size: "s" }),
      text("2. Бросок кубиков даёт ресурсы с гексов с выпавшим числом. На 7 — выберите 1 любой ресурс.", { size: "s" }),
      text("3. Стройте дороги, поселения (1 ПО) и города (2 ПО). Побеждает первый с 10 ПО.", { size: "s" }),
    );
    if (pid === s.order[0]) nodes.push(button("Начать заселение", "start", { disabled: s.order.length < 3 }));
    else nodes.push(text("Ждём, пока первый игрок начнёт партию."));
    return column(nodes, { gap: 10 });
  }
  nodes.push(text(`Счёт: ${points(s, pid)} / 10 ПО`, { weight: "bold" }));
  nodes.push(row(RESOURCES.map(r => text(`${ICON[r]} ${s.stock[pid]?.[r] ?? 0}`, { weight: "bold" })), { gap: 10, align: "center" }));
  if (s.notices[pid]) nodes.push(text(s.notices[pid], { color: "#FFD18B" }));
  if (s.winner) { nodes.push(text(`🏆 Победитель: ${playerName(s, s.winner)}!`, { size: "l", weight: "bold" })); return column(nodes, { gap: 8 }); }
  if (!enough) { nodes.push(text("Пауза: для продолжения нужны 3 участника.")); return column(nodes, { gap: 8 }); }
  if (!mine) {
    const phaseHint = s.phase === "roll" ? "бросает кубики..." : s.phase === "harvest" ? "выбирает ресурс за семёрку..." : "строит и торгует...";
    nodes.push(divider(), text(`Сейчас ходит: ${mark(s, current)} ${playerName(s, current)}`, { weight: "bold" }), text(phaseHint), text(diceLabel(s)));
    return column(nodes, { gap: 8 });
  }
  nodes.push(divider(), text("Ваш ход", { size: "l", weight: "bold" }), text(diceLabel(s)));
  if (s.phase === "roll") nodes.push(button("🎲 Бросить два кубика", "roll"));
  if (s.phase === "harvest") {
    nodes.push(text("Выпала семёрка! Выберите 1 любой ресурс:", { weight: "bold" }));
    nodes.push(...RESOURCES.map(r => button(LABEL[r], "harvest", { payload: r })));
  }
  if (s.phase === "build") {
    if (!s.menu) {
      nodes.push(...BUILDS.map(kind => button(`${BUILD_LABEL[kind]} · ${costLabel(kind)}`, "menu", {
        payload: kind, disabled: !canAfford(s, pid, kind) || legalTargets(s, pid, kind).length === 0,
      })));
      nodes.push(button("Обмен (порт / 4→1)", "menu", { payload: "trade", disabled: !RESOURCES.some(r => s.stock[pid][r] >= tradeRate(s, pid, r)) }));
    } else if (s.menu !== "trade") {
      const kind = s.menu, targets = legalTargets(s, pid, kind);
      nodes.push(row([
        button("← Назад", "menu-close", { variant: "ghost" }),
        text(`${BUILD_LABEL[kind]} · ${costLabel(kind)}`, { weight: "bold" }),
      ], { gap: 8, align: "center" }));
      if (targets.length === 0) {
        nodes.push(text("Нет доступных мест."));
      } else {
        nodes.push(text("Нажмите на подсвеченное место на поле:", { size: "s", color: "#51E0C2" }));
        nodes.push(zoomView(
          islandBoard(s, {
            width: 360,
            height: 320,
            targets: targets.map(id => ({ kind, id, action: "build", payload: { kind, id } })),
          }),
          { height: 340, minScale: 0.7, maxScale: 2.5, key: `settlers-build-${kind}` },
        ));
      }
    } else {
      nodes.push(row([
        button("← Назад", "menu-close", { variant: "ghost" }),
        text("Обмен ресурсов", { weight: "bold" }),
      ], { gap: 8, align: "center" }));
      nodes.push(text("Отдать по курсу:"));
      nodes.push(...RESOURCES.map(r => {
        const rate = tradeRate(s, pid, r);
        return button(`${LABEL[r]} (${s.stock[pid][r]} · ${rate}→1)${s.tradeFrom === r ? " ✓" : ""}`, "trade-from", { payload: r, disabled: s.stock[pid][r] < rate });
      }));
      if (s.tradeFrom) { nodes.push(text("Получить 1:")); nodes.push(...RESOURCES.filter(r => r !== s.tradeFrom).map(r => button(LABEL[r], "trade", { payload: r }))); }
    }
    nodes.push(spacer(4), button("Завершить ход →", "end", { variant: "ghost" }));
  }
  nodes.push(text("Буквы A–S — гексы на ТВ. Угол — поселение (1 ПО) или город (2 ПО).", { size: "s", color: "#B3C8CB" }));
  return column(nodes, { gap: 8 });
}

export const game: Game<State> = {
  id: "settlers-isle", title: "Остров поселенцев", description: "Стройте дороги, поселения и города на острове. Кубики приносят ресурсы, первый с 10 очками побеждает.", icon: "🏝️",
  minPlayers: 3, maxPlayers: 4, assets: { atlas, seaFrame },
  setup() {
    return { board: createBoard(), order: [], names: {}, stock: {}, buildings: {}, roads: {}, turn: 0, phase: "lobby", dice: null, winner: null, message: "Соберите 3–4 игроков и начните заселение.", notices: {}, menu: null, page: 0, tradeFrom: null };
  },
  onJoin(ctx, player) {
    const s = ctx.state;
    if (s.order.includes(player.id)) { s.names[player.id] = player.name; return; }
    if (s.phase === "lobby" && s.order.length < 4) { s.order.push(player.id); s.names[player.id] = player.name; s.stock[player.id] = emptyStock(); return; }
    // A replacement inherits the departed seat, preserving the board and supplies.
    const absent = s.order.find(id => !ctx.playerIds.includes(id));
    if (absent && s.phase !== "finished") {
      s.order[s.order.indexOf(absent)] = player.id; s.names[player.id] = player.name; s.stock[player.id] = s.stock[absent];
      for (const building of Object.values(s.buildings)) if (building.owner === absent) building.owner = player.id;
      for (const id of Object.keys(s.roads)) if (s.roads[id] === absent) s.roads[id] = player.id;
      s.notices[player.id] = "Вы заняли свободное место и унаследовали поселения и ресурсы.";
    }
  },
  onLeave(ctx, pid) {
    const s = ctx.state;
    if (s.phase === "lobby") s.order = s.order.filter(id => id !== pid);
    else if (!s.winner && active(s) === pid && s.order.filter(id => ctx.playerIds.includes(id)).length >= 3) {
      do { s.turn++; } while (!ctx.playerIds.includes(active(s)));
      s.phase = "roll"; s.dice = null; s.menu = null; s.page = 0; s.tradeFrom = null;
      s.message = `Игрок вышел. Ход: ${playerName(s, active(s))}.`;
    }
  },
  onAction(ctx, action) {
    const s = ctx.state, pid = action.playerId;
    if (!ctx.playerIds.includes(pid) || s.winner) return;
    if (action.type === "start") {
      if (s.phase === "lobby" && s.order.length >= 3 && pid === s.order[0]) startIsland(s);
      return;
    }
    if (s.phase === "lobby" || active(s) !== pid || s.order.filter(id => ctx.playerIds.includes(id)).length < 3) return;
    const payload = action.payload;
    if (action.type === "roll" && s.phase === "roll") {
      s.dice = [Math.floor(ctx.rng() * 6) + 1, Math.floor(ctx.rng() * 6) + 1];
      const total = s.dice[0] + s.dice[1]; produce(s, total);
      s.phase = total === 7 ? "harvest" : "build"; s.message = `${playerName(s, pid)}: ${diceLabel(s)}`; s.notices[pid] = "";
      return;
    }
    if (action.type === "harvest" && s.phase === "harvest" && RESOURCES.includes(payload as Resource)) {
      const res = payload as Resource;
      s.stock[pid][res]++;
      s.phase = "build";
      s.message = `${playerName(s, pid)} взял ${LABEL[res]} (семёрка)`;
      s.notices[pid] = `Получен ресурс: ${LABEL[res]}`;
      return;
    }
    if (s.phase !== "build") return;
    if (action.type === "menu-close") { s.menu = null; s.page = 0; s.tradeFrom = null; return; }
    if (action.type === "menu" && (BUILDS.includes(payload as Build) || payload === "trade")) { s.menu = payload as Build | "trade"; s.page = 0; s.tradeFrom = null; return; }
    if (action.type === "page" && typeof payload === "number" && Number.isInteger(payload) && payload >= 0 && payload < 20) { s.page = payload; return; }
    if (action.type === "trade-from" && RESOURCES.includes(payload as Resource) && s.stock[pid][payload as Resource] >= tradeRate(s, pid, payload as Resource)) { s.tradeFrom = payload as Resource; return; }
    if (action.type === "trade" && s.tradeFrom && RESOURCES.includes(payload as Resource) && payload !== s.tradeFrom) {
      const rate = tradeRate(s, pid, s.tradeFrom);
      if (s.stock[pid][s.tradeFrom] < rate) return;
      s.stock[pid][s.tradeFrom] -= rate; s.stock[pid][payload as Resource]++; s.notices[pid] = `Обмен: ${rate} ${LABEL[s.tradeFrom]} → 1 ${LABEL[payload as Resource]}`; s.tradeFrom = null;
      if (!RESOURCES.some(r => s.stock[pid][r] >= tradeRate(s, pid, r))) s.menu = null;
      return;
    }
    if (action.type === "build" && payload && typeof payload === "object") {
      const { kind, id } = payload as { kind?: unknown; id?: unknown };
      if (typeof id !== "string" || !BUILDS.includes(kind as Build)) return;
      const buildKind = kind as Build;
      if (!construct(s, pid, buildKind, id)) { s.notices[pid] = "Постройка недоступна: проверьте ресурсы, дорогу и расстояние."; return; }
      const place = buildKind === "road" ? edgeLabel(s, id) : vertexLabel(s, id);
      s.message = `${playerName(s, pid)}: ${BUILD_LABEL[buildKind]} (${place})`;
      s.notices[pid] = `Построено: ${BUILD_LABEL[buildKind]} (${place})`;
      s.page = 0;
      if (!canAfford(s, pid, buildKind) || legalTargets(s, pid, buildKind).length === 0) s.menu = null;
      return;
    }
    if (action.type === "end") {
      do { s.turn++; } while (!ctx.playerIds.includes(active(s)));
      s.phase = "roll"; s.dice = null; s.menu = null; s.page = 0; s.tradeFrom = null;
      s.message = `Ход: ${playerName(s, active(s))}. Бросьте кубики.`;
    }
  },
  render(ctx) {
    const s = ctx.state, current = active(s), players: Record<string, SceneNode> = {}, connected = new Set(ctx.playerIds);
    const board = islandBoard(s);
    const scores = s.order.map(pid => column([
      text(`${mark(s, pid)} ${playerName(s, pid)}${pid === current ? " ◀" : ""}`, { weight: "bold", color: color(s, pid) }),
      text(`${points(s, pid)} / 10 очков`, { size: "l" }),
      text(Object.entries(s.buildings).filter(([, b]) => b.owner === pid).map(([v, b]) => `${b.level === 2 ? "▣" : "⌂"} ${vertexLabel(s, v)}`).join(" · ") || "Ожидание", { size: "s" }),
      text(`Дороги: ${Object.entries(s.roads).filter(([, owner]) => owner === pid).map(([e]) => edgeLabel(s, e)).join(", ") || "—"}`, { size: "s", color: "#B3C8CB" }),
    ], { gap: 2 }));
    for (const player of ctx.players) players[player.id] = phone(s, player.id, connected);
    return {
      lobby: s.phase === 'lobby',
      public: column([
        text("ОСТРОВ ПОСЕЛЕНЦЕВ", { size: "xl", weight: "bold" }),
        text(s.winner ? `🏆 ${playerName(s, s.winner)} побеждает с ${points(s, s.winner)} очками!` : s.message, { size: "l", color: "#FFD18B" }),
        row([board, column(scores, { gap: 12 })], { gap: 20, align: "start" }),
        text("Буква — участок · жетон — бросок кубиков для добычи · домик на углу — поселение (1 ПО) · башня — город (2 ПО). На 7 — выбор 1 ресурса.", { size: "s", color: "#B3C8CB" }),
      ], { gap: 6 }), players,
    };
  },
};
