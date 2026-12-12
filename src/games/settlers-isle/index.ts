import atlas from "./assets/terrain-atlas.png";
import seaFrame from "./assets/sea-frame.png";
import type { Game, SceneNode } from "../../sdk/types.js";
import { button, column, divider, row, settlersBoard, spacer, text, zoomView } from "../../sdk/scene.js";
import { COSTS, RESOURCES, buyDevCard, canAfford, canBuyDev, construct, createBoard, discardOverSeven, emptyStock, legalTargets, longestRoad, moveRobber, playDevCard, points, produce, startIsland, tradeRate } from "./rules.js";
import type { Build, DevCard, Hex, Resource, State, Stock } from "./rules.js";

const LABEL_RU: Record<Resource | "desert", string> = { wood: "🌲 Дерево", brick: "🧱 Кирпич", grain: "🌾 Зерно", wool: "🐑 Шерсть", ore: "⛰ Руда", desert: "🏜 Пустыня" };
const LABEL_EN: Record<Resource | "desert", string> = { wood: "🌲 Wood", brick: "🧱 Brick", grain: "🌾 Grain", wool: "🐑 Wool", ore: "⛰ Ore", desert: "🏜 Desert" };
const resLabel = (s: State, r: Resource | "desert") => (s.language === "en" ? LABEL_EN[r] : LABEL_RU[r]);
const tr = (s: State, ru: string, en: string) => (s.language === "en" ? en : ru);
const ICON: Record<Resource | "desert", string> = { wood: "🌲", brick: "🧱", grain: "🌾", wool: "🐑", ore: "⛰", desert: "🏜" };
const COLORS = ["#FFB454", "#67D5FF", "#DC91FF", "#8BDC86"];
const MARKS = ["🟠", "🔵", "🟣", "🟢"];
const BUILDS: Build[] = ["road", "settlement", "city"];
const buildLabel = (s: State, kind: Build) => s.language === "en"
  ? ({ road: "Road", settlement: "Settlement", city: "City" }[kind])
  : ({ road: "Дорога", settlement: "Поселение", city: "Город" }[kind]);
const devLabel = (s: State, card: DevCard) => s.language === "en"
  ? ({
    vp: "🏛 Monument (+1 VP)",
    roads: "🛣 Road Building (2 free)",
    plenty: "🌾 Year of Plenty (+2 res)",
    monopoly: "💰 Monopoly (take from all)",
  }[card])
  : ({
    vp: "🏛 Памятник (+1 ПО)",
    roads: "🛣 Дороги (2 бесплатно)",
    plenty: "🌾 Урожай (+2 ресурса)",
    monopoly: "💰 Монополия (забрать у всех)",
  }[card]);
const VERTEX_DIRS_RU = ["ЮВ", "Ю", "ЮЗ", "СЗ", "С", "СВ"];
const VERTEX_DIRS_EN = ["SE", "S", "SW", "NW", "N", "NE"];
const EDGE_DIRS_RU = ["ЮВ", "ЮЗ", "З", "СЗ", "СВ", "В"];
const EDGE_DIRS_EN = ["SE", "SW", "W", "NW", "NE", "E"];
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
  const dirs = s.language === "en" ? VERTEX_DIRS_EN : VERTEX_DIRS_RU;
  const dir = hexes.length < 3 && hexes[0] ? ` [${dirs[hexes[0].vertices.indexOf(id)] ?? ""}]` : "";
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
  const dirs = s.language === "en" ? EDGE_DIRS_EN : EDGE_DIRS_RU;
  const base = adj.length === 2
    ? `${hexName(s, adj[0].id)}/${hexName(s, adj[1].id)} (${ICON[adj[0].terrain]}/${ICON[adj[1].terrain]})`
    : adj[0]
      ? `${tr(s, "Край", "Edge")} ${hexName(s, adj[0].id)} [${dirs[adj[0].edges.indexOf(id)] ?? ""}]`
      : id;
  if (!pid) return adj.length === 2 ? `${hexName(s, adj[0].id)}/${hexName(s, adj[1].id)}` : base;
  const atBuilding = edge.ends.some(v => s.buildings[v]?.owner === pid);
  return atBuilding ? `${base} · ${tr(s, "у ⌂", "at ⌂")}` : base;
}

function targetLabel(s: State, kind: Build, id: string, pid: string): string {
  return kind === "road" ? edgeLabel(s, id, pid) : vertexLabel(s, id, true);
}

function diceLabel(s: State): string {
  return s.dice ? `🎲 ${s.dice[0]} + ${s.dice[1]} = ${s.dice[0] + s.dice[1]}` : tr(s, "🎲 Бросьте кубики", "🎲 Roll the dice");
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
    { robber: s.robber, language: s.language, ...opts },
  );
}

function phone(s: State, pid: string, connected: Set<string>): SceneNode {
  const current = active(s), mine = current === pid, playing = s.phase !== "lobby", enough = s.order.filter(id => connected.has(id)).length >= 3;
  const nodes: SceneNode[] = [text(`${mark(s, pid)} ${playerName(s, pid)}`, { size: "l", weight: "bold", color: color(s, pid) })];
  if (!s.order.includes(pid)) return column([text(tr(s, "Партия уже началась", "Game already in progress"), { size: "l" }), text(tr(s, "Можно наблюдать за островом на ТВ.", "Watch the island on TV."))], { key: `language:${s.language}` });
  if (!playing) {
    nodes.push(
      row([
        button("Русский", "language", { payload: "ru", variant: s.language === "ru" ? "primary" : "ghost" }),
        button("English", "language", { payload: "en", variant: s.language === "en" ? "primary" : "ghost" }),
      ], { gap: 8, align: "center" }),
      text(tr(s, `Игроки: ${s.order.length}/4 · нужно минимум 3`, `Players: ${s.order.length}/4 · min 3 required`), { weight: "bold" }),
      text(tr(s, "Как играть:", "How to play:"), { weight: "bold" }),
      text(tr(s, "1. На старте каждый получает 2 поселения и 2 дороги.", "1. Everyone starts with 2 settlements and 2 roads."), { size: "s" }),
      text(tr(s, "2. Бросок кубиков даёт ресурсы с гексов. На 7 — сброс (>7) и перестановка разбойников.", "2. Dice rolls produce resources. On 7: discard half (>7) and move the robber."), { size: "s" }),
      text(tr(s, "3. Стройте дороги, поселения (1 ПО) и города (2 ПО). Побеждает первый с 10 ПО.", "3. Build roads, settlements (1 VP) and cities (2 VP). First to 10 VP wins."), { size: "s" }),
    );
    if (pid === s.order[0]) nodes.push(button(tr(s, "Начать заселение", "Start game"), "start", { disabled: s.order.length < 3 }));
    else nodes.push(text(tr(s, "Ждём, пока первый игрок начнёт партию.", "Waiting for host player to start.")));
    return column(nodes, { gap: 10, key: `language:${s.language}` });
  }
  nodes.push(text(`${tr(s, "Счёт", "Score")}: ${points(s, pid)} / 10 ${tr(s, "ПО", "VP")}`, { weight: "bold" }));
  nodes.push(row(RESOURCES.map(r => text(`${ICON[r]} ${s.stock[pid]?.[r] ?? 0}`, { weight: "bold" })), { gap: 10, align: "center" }));
  if (s.dice) {
    const g = gainLabel(s.lastGain?.[pid]);
    nodes.push(text(
      g ? `${tr(s, "Добыча за бросок", "Roll gain")}: ${g}` : tr(s, "Добыча за бросок: нет", "Roll gain: none"),
      { weight: g ? "bold" : "normal", color: g ? "#51E0C2" : "#AAB6C8" },
    ));
  }
  if (s.notices[pid]) nodes.push(text(s.notices[pid], { color: "#FFD18B" }));
  if (s.winner) { nodes.push(text(`🏆 ${tr(s, "Победитель", "Winner")}: ${playerName(s, s.winner)}!`, { size: "l", weight: "bold" })); return column(nodes, { gap: 8, key: `language:${s.language}` }); }
  if (!enough) { nodes.push(text(tr(s, "Пауза: для продолжения нужны 3 участника.", "Paused: 3 connected players required."))); return column(nodes, { gap: 8, key: `language:${s.language}` }); }
  if (!mine) {
    const phaseHint = s.phase === "roll"
      ? tr(s, "бросает кубики...", "rolling dice...")
      : s.phase === "robber"
        ? tr(s, "переставляет разбойников...", "moving the robber...")
        : tr(s, "строит и торгует...", "building and trading...");
    nodes.push(divider(), text(`${tr(s, "Сейчас ходит", "Turn")}: ${mark(s, current)} ${playerName(s, current)}`, { weight: "bold" }), text(phaseHint), text(diceLabel(s)));
    return column(nodes, { gap: 8, key: `language:${s.language}` });
  }
  nodes.push(divider(), text(tr(s, "Ваш ход", "Your turn"), { size: "l", weight: "bold" }), text(diceLabel(s)));
  if (s.phase === "roll") nodes.push(button(tr(s, "🎲 Бросить два кубика", "🎲 Roll two dice"), "roll"));
  if (s.phase === "robber") {
    nodes.push(text(tr(s, "Семёрка! Выберите участок на карте для разбойников:", "Seven! Tap a hex on the map to move the robber:"), { weight: "bold", color: "#FF7B83" }));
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
      nodes.push(text(tr(s, `🌾 Урожай: выберите ресурс (осталось ${s.plentyLeft}):`, `🌾 Year of Plenty: pick a resource (${s.plentyLeft} left):`), { weight: "bold", color: "#51E0C2" }));
      nodes.push(...RESOURCES.map(r => button(resLabel(s, r), "dev-pick", { payload: r })));
    } else if (s.pendingCard === "monopoly") {
      nodes.push(text(tr(s, "💰 Монополия: выберите ресурс, чтобы забрать его у всех:", "💰 Monopoly: pick a resource to take from everyone:"), { weight: "bold", color: "#51E0C2" }));
      nodes.push(...RESOURCES.map(r => button(resLabel(s, r), "dev-pick", { payload: r })));
    } else if (!s.menu) {
      nodes.push(...BUILDS.map(kind => button(
        kind === "road" && s.freeRoads > 0 ? tr(s, `🛣 Бесплатная дорога (${s.freeRoads})`, `🛣 Free road (${s.freeRoads})`) : `${buildLabel(s, kind)} · ${costLabel(kind)}`,
        "menu",
        { payload: kind, disabled: !canAfford(s, pid, kind) || legalTargets(s, pid, kind).length === 0 },
      )));
      if (canAfford(s, pid, "settlement") && legalTargets(s, pid, "settlement").length === 0) {
        nodes.push(text(tr(s, "Для нового поселения сначала продлите дорогу (нужна свободная вершина в 2 шагах от поселений).", "To build a settlement, extend your road first (2 steps from any settlement)."), { size: "s", color: "#FFD18B" }));
      }
      nodes.push(button(tr(s, `🎁 Сюрприз · 🌾1 🐑1 ⛰1 (${s.devDeck.length})`, `🎁 Surprise · 🌾1 🐑1 ⛰1 (${s.devDeck.length})`), "buy-dev", { disabled: !canBuyDev(s, pid) }));
      const hand = s.devCards[pid] ?? [];
      if (hand.length > 0) {
        nodes.push(button(tr(s, `🃏 Сыграть карту (${hand.length})`, `🃏 Play card (${hand.length})`), "menu", { payload: "dev" }));
      }
      nodes.push(button(tr(s, "Обмен (порт / 4→1)", "Trade (port / 4→1)"), "menu", { payload: "trade", disabled: !RESOURCES.some(r => s.stock[pid][r] >= tradeRate(s, pid, r)) }));
    } else if (s.menu === "dev") {
      const hand = s.devCards[pid] ?? [];
      nodes.push(row([
        button(tr(s, "← Назад", "← Back"), "menu-close", { variant: "ghost" }),
        text(tr(s, "Карты сюрприза", "Surprise cards"), { weight: "bold" }),
      ], { gap: 8, align: "center" }));
      if (hand.length === 0) nodes.push(text(tr(s, "На руке нет карт.", "No cards in hand.")));
      nodes.push(...hand.map((card, idx) => button(devLabel(s, card), "play-dev", { payload: idx })));
    } else if (s.menu !== "trade") {
      const kind = s.menu, targets = legalTargets(s, pid, kind);
      nodes.push(row([
        button(tr(s, "← Назад", "← Back"), "menu-close", { variant: "ghost" }),
        text(kind === "road" && s.freeRoads > 0 ? tr(s, `🛣 Бесплатная дорога (осталось: ${s.freeRoads})`, `🛣 Free road (${s.freeRoads} left)`) : `${buildLabel(s, kind)} · ${costLabel(kind)}`, { weight: "bold" }),
      ], { gap: 8, align: "center" }));
      if (targets.length === 0) {
        nodes.push(text(tr(s, "Нет доступных мест.", "No legal spots.")));
      } else {
        nodes.push(text(tr(s, "Нажмите на подсвеченное место на поле:", "Tap a highlighted spot on the map:"), { size: "s", color: "#51E0C2" }));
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
        button(tr(s, "← Назад", "← Back"), "menu-close", { variant: "ghost" }),
        text(tr(s, "Обмен ресурсов", "Trade resources"), { weight: "bold" }),
      ], { gap: 8, align: "center" }));
      nodes.push(text(tr(s, "Отдать по курсу:", "Give:")));
      nodes.push(...RESOURCES.map(r => {
        const rate = tradeRate(s, pid, r);
        return button(`${resLabel(s, r)} (${s.stock[pid][r]} · ${rate}→1)${s.tradeFrom === r ? " ✓" : ""}`, "trade-from", { payload: r, disabled: s.stock[pid][r] < rate });
      }));
      if (s.tradeFrom) { nodes.push(text(tr(s, "Получить 1:", "Receive 1:"))); nodes.push(...RESOURCES.filter(r => r !== s.tradeFrom).map(r => button(resLabel(s, r), "trade", { payload: r }))); }
    }
    nodes.push(spacer(4), button(tr(s, "Завершить ход →", "End turn →"), "end", { variant: "ghost" }));
  }
  nodes.push(text(tr(s, "Буквы A–S — гексы на ТВ. Угол — поселение (1 ПО) или город (2 ПО).", "Letters A–S match hexes on TV. Corner: settlement (1 VP) or city (2 VP)."), { size: "s", color: "#B3C8CB" }));
  return column(nodes, { gap: 8, key: `language:${s.language}` });
}

export const game: Game<State> = {
  id: "settlers-isle", title: "Остров поселенцев", description: "Стройте дороги, поселения и города на острове. Кубики приносят ресурсы, первый с 10 очками побеждает.", icon: "🏝️",
  minPlayers: 3, maxPlayers: 4, assets: { atlas, seaFrame },
  setup() {
    return { board: createBoard(), order: [], names: {}, stock: {}, buildings: {}, roads: {}, turn: 0, phase: "lobby", dice: null, winner: null, message: "Соберите 3–4 игроков и начните заселение.", notices: {}, lastGain: {}, menu: null, page: 0, tradeFrom: null, devDeck: [], devCards: {}, vpCards: {}, freeRoads: 0, pendingCard: null, plentyLeft: 0, robber: "0,0", language: "ru" };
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
      s.notices[player.id] = tr(s, "Вы заняли свободное место и унаследовали поселения и ресурсы.", "You took the open seat and inherited settlements and resources.");
    }
  },
  onLeave(ctx, pid) {
    const s = ctx.state;
    if (s.phase === "lobby") s.order = s.order.filter(id => id !== pid);
    else if (!s.winner && active(s) === pid && s.order.filter(id => ctx.playerIds.includes(id)).length >= 3) {
      do { s.turn++; } while (!ctx.playerIds.includes(active(s)));
      s.phase = "roll"; s.dice = null; s.lastGain = {}; s.notices = {}; s.menu = null; s.page = 0; s.tradeFrom = null;
      s.freeRoads = 0; s.pendingCard = null; s.plentyLeft = 0;
      s.message = tr(s, `Игрок вышел. Ход: ${playerName(s, active(s))}.`, `Player left. Turn: ${playerName(s, active(s))}.`);
    }
  },
  onAction(ctx, action) {
    const s = ctx.state, pid = action.playerId;
    if (action.type === "language" && s.phase === "lobby" && (action.payload === "ru" || action.payload === "en")) {
      s.language = action.payload;
      s.message = tr(s, "Соберите 3–4 игроков и начните заселение.", "Gather 3–4 players and start the game.");
      return;
    }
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
        s.message = droppedList
          ? tr(s, `${playerName(s, pid)}: 🎲 7! Сброс (>7): ${droppedList}. Переставьте разбойников.`, `${playerName(s, pid)}: 🎲 7! Discarded (>7): ${droppedList}. Move the robber.`)
          : tr(s, `${playerName(s, pid)}: 🎲 7! Переставьте разбойников.`, `${playerName(s, pid)}: 🎲 7! Move the robber.`);
        for (const id of s.order) s.notices[id] = dropped[id] ? tr(s, `Семёрка: сброшено ${dropped[id]} карт (было > 7).`, `Seven: discarded ${dropped[id]} cards (> 7).`) : "";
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
        s.message = tr(s, `${playerName(s, pid)}: разбойники на ${hName}, украден ресурс у ${playerName(s, stolen.stolenFrom)}`, `${playerName(s, pid)}: robber on ${hName}, stole a card from ${playerName(s, stolen.stolenFrom)}`);
        s.notices[pid] = tr(s, `Разбойники на ${hName}: вы забрали ${resLabel(s, stolen.resource)} у ${playerName(s, stolen.stolenFrom)}`, `Robber on ${hName}: stole ${resLabel(s, stolen.resource)} from ${playerName(s, stolen.stolenFrom)}`);
        s.notices[stolen.stolenFrom] = tr(s, `Разбойники на ${hName}: ${playerName(s, pid)} забрал ${resLabel(s, stolen.resource)}`, `Robber on ${hName}: ${playerName(s, pid)} took ${resLabel(s, stolen.resource)}`);
      } else {
        s.message = tr(s, `${playerName(s, pid)}: разбойники на ${hName}`, `${playerName(s, pid)}: robber on ${hName}`);
        s.notices[pid] = tr(s, `Разбойники переставлены на участок ${hName}.`, `Robber moved to hex ${hName}.`);
      }
      return;
    }
    if (s.phase !== "build") return;
    if (action.type === "dev-pick" && s.pendingCard && RESOURCES.includes(payload as Resource)) {
      const res = payload as Resource;
      if (s.pendingCard === "plenty") {
        s.stock[pid][res]++;
        s.plentyLeft--;
        if (s.plentyLeft <= 0) { s.pendingCard = null; s.notices[pid] = tr(s, "Урожай получен!", "Resources received!"); }
      } else if (s.pendingCard === "monopoly") {
        let totalTaken = 0;
        for (const other of s.order) {
          if (other === pid) continue;
          const n = s.stock[other]?.[res] ?? 0;
          if (n > 0) { s.stock[other][res] = 0; s.stock[pid][res] += n; totalTaken += n; }
        }
        s.pendingCard = null;
        s.message = tr(s, `${playerName(s, pid)} сыграл Монополию (${resLabel(s, res)}: +${totalTaken})`, `${playerName(s, pid)} played Monopoly (${resLabel(s, res)}: +${totalTaken})`);
        s.notices[pid] = tr(s, `Монополия: получено ${totalTaken} ${resLabel(s, res)}`, `Monopoly: took ${totalTaken} ${resLabel(s, res)}`);
      }
      return;
    }
    if (s.pendingCard) return;
    if (action.type === "buy-dev") {
      const card = buyDevCard(s, pid);
      if (!card) { s.notices[pid] = tr(s, "Недостаточно ресурсов (🌾1 🐑1 ⛰1) или колода пуста.", "Need 🌾1 🐑1 ⛰1 or deck is empty."); return; }
      s.message = tr(s, `${playerName(s, pid)} купил карту сюрприза`, `${playerName(s, pid)} bought a surprise card`);
      s.notices[pid] = `🎁 ${tr(s, "Сюрприз", "Surprise")}: ${devLabel(s, card)}`;
      return;
    }
    if (action.type === "play-dev" && typeof payload === "number" && Number.isInteger(payload)) {
      const card = playDevCard(s, pid, payload);
      if (!card) return;
      s.message = tr(s, `${playerName(s, pid)} сыграл карту: ${devLabel(s, card)}`, `${playerName(s, pid)} played: ${devLabel(s, card)}`);
      s.notices[pid] = `${tr(s, "Сыграно", "Played")}: ${devLabel(s, card)}`;
      return;
    }
    if (action.type === "menu-close") { s.menu = null; s.page = 0; s.tradeFrom = null; return; }
    if (action.type === "menu" && (BUILDS.includes(payload as Build) || payload === "trade" || payload === "dev")) { s.menu = payload as Build | "trade" | "dev"; s.page = 0; s.tradeFrom = null; return; }
    if (action.type === "page" && typeof payload === "number" && Number.isInteger(payload) && payload >= 0 && payload < 20) { s.page = payload; return; }
    if (action.type === "trade-from" && RESOURCES.includes(payload as Resource) && s.stock[pid][payload as Resource] >= tradeRate(s, pid, payload as Resource)) { s.tradeFrom = payload as Resource; return; }
    if (action.type === "trade" && s.tradeFrom && RESOURCES.includes(payload as Resource) && payload !== s.tradeFrom) {
      const rate = tradeRate(s, pid, s.tradeFrom);
      if (s.stock[pid][s.tradeFrom] < rate) return;
      s.stock[pid][s.tradeFrom] -= rate; s.stock[pid][payload as Resource]++; s.notices[pid] = `${tr(s, "Обмен", "Trade")}: ${rate} ${resLabel(s, s.tradeFrom)} → 1 ${resLabel(s, payload as Resource)}`; s.tradeFrom = null;
      s.menu = null;
      return;
    }
    if (action.type === "build" && payload && typeof payload === "object") {
      const { kind, id } = payload as { kind?: unknown; id?: unknown };
      if (typeof id !== "string" || !BUILDS.includes(kind as Build)) return;
      const buildKind = kind as Build;
      if (!construct(s, pid, buildKind, id)) { s.notices[pid] = tr(s, "Постройка недоступна: проверьте ресурсы, дорогу и расстояние.", "Cannot build: check resources, road, and distance."); return; }
      const place = buildKind === "road" ? edgeLabel(s, id) : vertexLabel(s, id);
      s.message = `${playerName(s, pid)}: ${buildLabel(s, buildKind)} (${place})`;
      s.notices[pid] = `${tr(s, "Построено", "Built")}: ${buildLabel(s, buildKind)} (${place})`;
      s.page = 0;
      if (!canAfford(s, pid, buildKind) || legalTargets(s, pid, buildKind).length === 0) s.menu = null;
      return;
    }
    if (action.type === "end") {
      do { s.turn++; } while (!ctx.playerIds.includes(active(s)));
      s.phase = "roll"; s.dice = null; s.lastGain = {}; s.notices = {}; s.menu = null; s.page = 0; s.tradeFrom = null;
      s.freeRoads = 0; s.pendingCard = null; s.plentyLeft = 0;
      s.message = tr(s, `Ход: ${playerName(s, active(s))}. Бросьте кубики.`, `Turn: ${playerName(s, active(s))}. Roll the dice.`);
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
        text(`${points(s, pid)} / 10 ${tr(s, "очков", "VP")}`, { size: "l" }),
        ...(s.dice ? [text(gained ? `${tr(s, "Добыча", "Gain")}: ${gained}` : `${tr(s, "Добыча", "Gain")}: —`, { size: "s", weight: gained ? "bold" : "normal", color: gained ? "#51E0C2" : "#AAB6C8" })] : []),
        text(`⌂ ${tr(s, "Деревни", "Villages")}: ${settlements} · ▣ ${tr(s, "Города", "Cities")}: ${cities}`, { size: "s" }),
        text(`🛤 ${tr(s, "Макс. дорога", "Longest road")}: ${longestRoad(s, pid)}`, { size: "s", color: "#B3C8CB" }),
      ], { gap: 2 });
    });
    for (const player of ctx.players) players[player.id] = phone(s, player.id, connected);
    return {
      lobby: s.phase === 'lobby',
      public: column([
        text(tr(s, "ОСТРОВ ПОСЕЛЕНЦЕВ", "SETTLERS ISLE"), { size: "xl", weight: "bold" }),
        text(s.winner ? `🏆 ${playerName(s, s.winner)} ${tr(s, "побеждает с", "wins with")} ${points(s, s.winner)} ${tr(s, "очками", "VP")}!` : s.message, { size: "l", color: "#FFD18B" }),
        row([board, column(scores, { gap: 12 })], { gap: 20, align: "start" }),
        text(tr(s,
          `Буква — участок · жетон — добыча · 🎁 Сюрприз в колоде: ${s.devDeck.length} · домик — поселение (1 ПО) · башня — город (2 ПО).`,
          `Letter — hex · chit — roll · 🎁 Surprise deck: ${s.devDeck.length} · house — settlement (1 VP) · tower — city (2 VP).`,
        ), { size: "s", color: "#B3C8CB" }),
      ], { gap: 6 }), players,
    };
  },
};
