import atlas from "./assets/terrain-atlas.png";
import seaFrame from "./assets/sea-frame.png";
import type { Game, SceneNode } from "../../sdk/types.js";
import { button, column, divider, row, settlersBoard, spacer, text, zoomView } from "../../sdk/scene.js";
import { COSTS, RESOURCES, buyDevCard, canAfford, canBuyDev, construct, createBoard, discardOverSeven, emptyStock, legalTargets, longestRoad, moveRobber, playDevCard, points, produce, startIsland, tradeRate } from "./rules.js";
import type { Build, DevCard, Hex, Resource, State, Stock } from "./rules.js";

const LABEL: Record<Resource | "desert", string> = { wood: "🌲 Дерево", brick: "🧱 Кирпич", grain: "🌾 Зерно", wool: "🐑 Шерсть", ore: "⛰ Руда", desert: "🏜 Пустыня" };
const ICON: Record<Resource | "desert", string> = { wood: "🌲", brick: "🧱", grain: "🌾", wool: "🐑", ore: "⛰", desert: "🏜" };
const COLORS = ["#FFB454", "#67D5FF", "#DC91FF", "#8BDC86"];
const MARKS = ["🟠", "🔵", "🟣", "🟢"];
const BUILDS: Build[] = ["road", "settlement", "city"];
const BUILD_LABEL: Record<Build, string> = { road: "Дорога", settlement: "Поселение", city: "Город" };
const DEV_LABEL: Record<DevCard, string> = {
  vp: "🏛 Памятник (+1 ПО)",
  roads: "🛣 Дороги (2 бесплатно)",
  plenty: "🌾 Урожай (+2 ресурса)",
  monopoly: "💰 Монополия (забрать у всех)",
};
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
const gainLabel = (gain?: Partial<Stock>) => gain ? RESOURCES.filter(r => (gain[r] ?? 0) > 0).map(r => `+${ICON[r]}${gain[r]}`).join(" ") : "";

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
    targets?: { kind: Build | "hex"; id: string; action: string; payload?: unknown }[];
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
    { robber: s.robber, ...opts },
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
  if (s.dice) {
    const g = gainLabel(s.lastGain?.[pid]);
    nodes.push(text(g ? `Добыча за бросок: ${g}` : "Добыча за бросок: нет", { weight: g ? "bold" : "normal", color: g ? "#51E0C2" : "#AAB6C8" }));
  }
  if (s.notices[pid]) nodes.push(text(s.notices[pid], { color: "#FFD18B" }));
  if (s.winner) { nodes.push(text(`🏆 Победитель: ${playerName(s, s.winner)}!`, { size: "l", weight: "bold" })); return column(nodes, { gap: 8 }); }
  if (!enough) { nodes.push(text("Пауза: для продолжения нужны 3 участника.")); return column(nodes, { gap: 8 }); }
  if (!mine) {
    const phaseHint = s.phase === "roll" ? "бросает кубики..." : s.phase === "robber" ? "переставляет разбойников..." : "строит и торгует...";
    nodes.push(divider(), text(`Сейчас ходит: ${mark(s, current)} ${playerName(s, current)}`, { weight: "bold" }), text(phaseHint), text(diceLabel(s)));
    return column(nodes, { gap: 8 });
  }
  nodes.push(divider(), text("Ваш ход", { size: "l", weight: "bold" }), text(diceLabel(s)));
  if (s.phase === "roll") nodes.push(button("🎲 Бросить два кубика", "roll"));
  if (s.phase === "robber") {
    nodes.push(text("Семёрка! Выберите участок на карте для разбойников:", { weight: "bold", color: "#FF7B83" }));
    nodes.push(zoomView(
      islandBoard(s, {
        width: 360,
        height: 320,
        targets: s.board.hexes.filter(h => h.id !== s.robber).map(h => ({ kind: "hex", id: h.id, action: "robber", payload: h.id })),
      }),
      { height: 340, minScale: 0.7, maxScale: 2.5, key: "settlers-robber" },
    ));
  }
  if (s.phase === "build") {
    if (s.pendingCard === "plenty") {
      nodes.push(text(`🌾 Урожай: выберите ресурс (осталось ${s.plentyLeft}):`, { weight: "bold", color: "#51E0C2" }));
      nodes.push(...RESOURCES.map(r => button(LABEL[r], "dev-pick", { payload: r })));
    } else if (s.pendingCard === "monopoly") {
      nodes.push(text("💰 Монополия: выберите ресурс, чтобы забрать его у всех:", { weight: "bold", color: "#51E0C2" }));
      nodes.push(...RESOURCES.map(r => button(LABEL[r], "dev-pick", { payload: r })));
    } else if (!s.menu) {
      nodes.push(...BUILDS.map(kind => button(
        kind === "road" && s.freeRoads > 0 ? `🛣 Бесплатная дорога (${s.freeRoads})` : `${BUILD_LABEL[kind]} · ${costLabel(kind)}`,
        "menu",
        { payload: kind, disabled: !canAfford(s, pid, kind) || legalTargets(s, pid, kind).length === 0 },
      )));
      if (canAfford(s, pid, "settlement") && legalTargets(s, pid, "settlement").length === 0) {
        nodes.push(text("Для нового поселения сначала продлите дорогу (нужна свободная вершина в 2 шагах от поселений).", { size: "s", color: "#FFD18B" }));
      }
      nodes.push(button(`🎁 Сюрприз · 🌾1 🐑1 ⛰1 (${s.devDeck.length})`, "buy-dev", { disabled: !canBuyDev(s, pid) }));
      const hand = s.devCards[pid] ?? [];
      if (hand.length > 0) {
        nodes.push(button(`🃏 Сыграть карту (${hand.length})`, "menu", { payload: "dev" }));
      }
      nodes.push(button("Обмен (порт / 4→1)", "menu", { payload: "trade", disabled: !RESOURCES.some(r => s.stock[pid][r] >= tradeRate(s, pid, r)) }));
    } else if (s.menu === "dev") {
      const hand = s.devCards[pid] ?? [];
      nodes.push(row([
        button("← Назад", "menu-close", { variant: "ghost" }),
        text("Карты сюрприза", { weight: "bold" }),
      ], { gap: 8, align: "center" }));
      if (hand.length === 0) nodes.push(text("На руке нет карт."));
      nodes.push(...hand.map((card, idx) => button(DEV_LABEL[card], "play-dev", { payload: idx })));
    } else if (s.menu !== "trade") {
      const kind = s.menu, targets = legalTargets(s, pid, kind);
      nodes.push(row([
        button("← Назад", "menu-close", { variant: "ghost" }),
        text(kind === "road" && s.freeRoads > 0 ? `🛣 Бесплатная дорога (осталось: ${s.freeRoads})` : `${BUILD_LABEL[kind]} · ${costLabel(kind)}`, { weight: "bold" }),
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
    return { board: createBoard(), order: [], names: {}, stock: {}, buildings: {}, roads: {}, turn: 0, phase: "lobby", dice: null, winner: null, message: "Соберите 3–4 игроков и начните заселение.", notices: {}, lastGain: {}, menu: null, page: 0, tradeFrom: null, devDeck: [], devCards: {}, vpCards: {}, freeRoads: 0, pendingCard: null, plentyLeft: 0, robber: "0,0" };
  },
  onJoin(ctx, player) {
    const s = ctx.state;
    if (s.order.includes(player.id)) { s.names[player.id] = player.name; return; }
    if (s.phase === "lobby" && s.order.length < 4) { s.order.push(player.id); s.names[player.id] = player.name; s.stock[player.id] = emptyStock(); s.devCards[player.id] = []; s.vpCards[player.id] = 0; return; }
    // A replacement inherits the departed seat, preserving the board and supplies.
    const absent = s.order.find(id => !ctx.playerIds.includes(id));
    if (absent && s.phase !== "finished") {
      s.order[s.order.indexOf(absent)] = player.id; s.names[player.id] = player.name; s.stock[player.id] = s.stock[absent];
      s.devCards[player.id] = s.devCards[absent] ?? []; s.vpCards[player.id] = s.vpCards[absent] ?? 0;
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
      s.phase = "roll"; s.dice = null; s.lastGain = {}; s.notices = {}; s.menu = null; s.page = 0; s.tradeFrom = null;
      s.freeRoads = 0; s.pendingCard = null; s.plentyLeft = 0;
      s.message = `Игрок вышел. Ход: ${playerName(s, active(s))}.`;
    }
  },
  onAction(ctx, action) {
    const s = ctx.state, pid = action.playerId;
    if (!ctx.playerIds.includes(pid) || s.winner) return;
    if (action.type === "start") {
      if (s.phase === "lobby" && s.order.length >= 3 && pid === s.order[0]) startIsland(s, ctx.rng);
      return;
    }
    if (s.phase === "lobby" || active(s) !== pid || s.order.filter(id => ctx.playerIds.includes(id)).length < 3) return;
    const payload = action.payload;
    if (action.type === "roll" && s.phase === "roll") {
      s.dice = [Math.floor(ctx.rng() * 6) + 1, Math.floor(ctx.rng() * 6) + 1];
      const total = s.dice[0] + s.dice[1];
      if (total === 7) {
        s.lastGain = {};
        const dropped = discardOverSeven(s, ctx.rng);
        s.phase = "robber";
        const droppedList = Object.entries(dropped).map(([id, n]) => `${playerName(s, id)} −${n}`).join(", ");
        s.message = droppedList ? `${playerName(s, pid)}: 🎲 7! Сброс (>7): ${droppedList}. Переставьте разбойников.` : `${playerName(s, pid)}: 🎲 7! Переставьте разбойников.`;
        for (const id of s.order) s.notices[id] = dropped[id] ? `Семёрка: сброшено ${dropped[id]} карт (было > 7).` : "";
      } else {
        s.lastGain = produce(s, total);
        s.phase = "build";
        s.message = `${playerName(s, pid)}: ${diceLabel(s)}`;
        for (const id of s.order) s.notices[id] = "";
      }
      return;
    }
    if (action.type === "robber" && s.phase === "robber" && typeof payload === "string" && payload !== s.robber) {
      const targetHex = s.board.hexes.find(h => h.id === payload);
      if (!targetHex) return;
      const stolen = moveRobber(s, pid, payload, ctx.rng);
      s.phase = "build";
      const hName = hexName(s, payload);
      if (stolen) {
        s.message = `${playerName(s, pid)}: разбойники на ${hName}, украден ресурс у ${playerName(s, stolen.stolenFrom)}`;
        s.notices[pid] = `Разбойники на ${hName}: вы забрали ${LABEL[stolen.resource]} у ${playerName(s, stolen.stolenFrom)}`;
        s.notices[stolen.stolenFrom] = `Разбойники на ${hName}: ${playerName(s, pid)} забрал ${LABEL[stolen.resource]}`;
      } else {
        s.message = `${playerName(s, pid)}: разбойники на ${hName}`;
        s.notices[pid] = `Разбойники переставлены на участок ${hName}.`;
      }
      return;
    }
    if (s.phase !== "build") return;
    if (action.type === "dev-pick" && s.pendingCard && RESOURCES.includes(payload as Resource)) {
      const res = payload as Resource;
      if (s.pendingCard === "plenty") {
        s.stock[pid][res]++;
        s.plentyLeft--;
        if (s.plentyLeft <= 0) { s.pendingCard = null; s.notices[pid] = "Урожай получен!"; }
      } else if (s.pendingCard === "monopoly") {
        let totalTaken = 0;
        for (const other of s.order) {
          if (other === pid) continue;
          const n = s.stock[other]?.[res] ?? 0;
          if (n > 0) { s.stock[other][res] = 0; s.stock[pid][res] += n; totalTaken += n; }
        }
        s.pendingCard = null;
        s.message = `${playerName(s, pid)} сыграл Монополию (${LABEL[res]}: +${totalTaken})`;
        s.notices[pid] = `Монополия: получено ${totalTaken} ${LABEL[res]}`;
      }
      return;
    }
    if (s.pendingCard) return;
    if (action.type === "buy-dev") {
      const card = buyDevCard(s, pid);
      if (!card) { s.notices[pid] = "Недостаточно ресурсов (🌾1 🐑1 ⛰1) или колода пуста."; return; }
      s.message = `${playerName(s, pid)} купил карту сюрприза`;
      s.notices[pid] = `🎁 Сюрприз: ${DEV_LABEL[card]}`;
      return;
    }
    if (action.type === "play-dev" && typeof payload === "number" && Number.isInteger(payload)) {
      const card = playDevCard(s, pid, payload);
      if (!card) return;
      s.message = `${playerName(s, pid)} сыграл карту: ${DEV_LABEL[card]}`;
      s.notices[pid] = `Сыграно: ${DEV_LABEL[card]}`;
      return;
    }
    if (action.type === "menu-close") { s.menu = null; s.page = 0; s.tradeFrom = null; return; }
    if (action.type === "menu" && (BUILDS.includes(payload as Build) || payload === "trade" || payload === "dev")) { s.menu = payload as Build | "trade" | "dev"; s.page = 0; s.tradeFrom = null; return; }
    if (action.type === "page" && typeof payload === "number" && Number.isInteger(payload) && payload >= 0 && payload < 20) { s.page = payload; return; }
    if (action.type === "trade-from" && RESOURCES.includes(payload as Resource) && s.stock[pid][payload as Resource] >= tradeRate(s, pid, payload as Resource)) { s.tradeFrom = payload as Resource; return; }
    if (action.type === "trade" && s.tradeFrom && RESOURCES.includes(payload as Resource) && payload !== s.tradeFrom) {
      const rate = tradeRate(s, pid, s.tradeFrom);
      if (s.stock[pid][s.tradeFrom] < rate) return;
      s.stock[pid][s.tradeFrom] -= rate; s.stock[pid][payload as Resource]++; s.notices[pid] = `Обмен: ${rate} ${LABEL[s.tradeFrom]} → 1 ${LABEL[payload as Resource]}`; s.tradeFrom = null;
      s.menu = null;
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
      s.phase = "roll"; s.dice = null; s.lastGain = {}; s.notices = {}; s.menu = null; s.page = 0; s.tradeFrom = null;
      s.freeRoads = 0; s.pendingCard = null; s.plentyLeft = 0;
      s.message = `Ход: ${playerName(s, active(s))}. Бросьте кубики.`;
    }
  },
  render(ctx) {
    const s = ctx.state, current = active(s), players: Record<string, SceneNode> = {}, connected = new Set(ctx.playerIds);
    const board = islandBoard(s);
    const scores = s.order.map(pid => {
      const gained = s.dice ? gainLabel(s.lastGain?.[pid]) : "";
      let settlements = 0, cities = 0;
      for (const b of Object.values(s.buildings)) {
        if (b.owner !== pid) continue;
        if (b.level >= 2) cities++; else settlements++;
      }
      return column([
        text(`${mark(s, pid)} ${playerName(s, pid)}${pid === current ? " ◀" : ""}`, { weight: "bold", color: color(s, pid) }),
        text(`${points(s, pid)} / 10 очков`, { size: "l" }),
        ...(s.dice ? [text(gained ? `Добыча: ${gained}` : "Добыча: —", { size: "s", weight: gained ? "bold" : "normal", color: gained ? "#51E0C2" : "#AAB6C8" })] : []),
        text(`⌂ Деревни: ${settlements} · ▣ Города: ${cities}`, { size: "s" }),
        text(`🛤 Макс. дорога: ${longestRoad(s, pid)}`, { size: "s", color: "#B3C8CB" }),
      ], { gap: 2 });
    });
    for (const player of ctx.players) players[player.id] = phone(s, player.id, connected);
    return {
      lobby: s.phase === 'lobby',
      public: column([
        text("ОСТРОВ ПОСЕЛЕНЦЕВ", { size: "xl", weight: "bold" }),
        text(s.winner ? `🏆 ${playerName(s, s.winner)} побеждает с ${points(s, s.winner)} очками!` : s.message, { size: "l", color: "#FFD18B" }),
        row([board, column(scores, { gap: 12 })], { gap: 20, align: "start" }),
        text(`Буква — участок · жетон — добыча · 🎁 Сюрприз в колоде: ${s.devDeck.length} · домик — поселение (1 ПО) · башня — город (2 ПО).`, { size: "s", color: "#B3C8CB" }),
      ], { gap: 6 }), players,
    };
  },
};
