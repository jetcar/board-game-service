import atlas from "./assets/terrain-atlas.png";
import type { Game, SceneNode } from "../../sdk/types.js";
import { button, column, image, row, text } from "../../sdk/scene.js";
import { COSTS, RESOURCES, canAfford, construct, createBoard, emptyStock, legalTargets, points, produce, startIsland } from "./rules.js";
import type { Build, Hex, Resource, State } from "./rules.js";

const LABEL: Record<Resource | "desert", string> = { wood: "🌲 Дерево", brick: "🧱 Кирпич", grain: "🌾 Зерно", wool: "🐑 Шерсть", ore: "⛰ Руда", desert: "🏜 Пустыня" };
const CROP = { wood: [0, 0], grain: [1 / 3, 0], wool: [2 / 3, 0], brick: [0, .5], ore: [1 / 3, .5], desert: [2 / 3, .5] };
const COLORS = ["#FFB454", "#67D5FF", "#DC91FF", "#8BDC86"];
const MARKS = ["🟠", "🔵", "🟣", "🟢"];
const BUILDS: Build[] = ["road", "settlement", "city"];
const BUILD_LABEL: Record<Build, string> = { road: "Дорога", settlement: "Поселение", city: "Город" };
const active = (s: State) => s.order[s.turn % s.order.length] ?? "";
const playerName = (s: State, pid: string) => s.names[pid] ?? pid;
const mark = (s: State, pid: string) => MARKS[s.order.indexOf(pid)] ?? "○";
const color = (s: State, pid: string) => COLORS[s.order.indexOf(pid)] ?? "#FFFFFF";
const costLabel = (kind: Build) => RESOURCES.filter(r => COSTS[kind][r]).map(r => `${LABEL[r].split(" ")[0]}${COSTS[kind][r]}`).join(" ");
const hexName = (s: State, id: string) => String.fromCharCode(65 + s.board.hexes.findIndex(h => h.id === id));
function vertexLabel(s: State, id: string): string {
  return `${id} (${s.board.vertices[id].hexes.map(h => hexName(s, h)).join("·")})`;
}
function targetLabel(s: State, kind: Build, id: string): string {
  return kind === "road" ? `${id}: ${s.board.edges[id].ends.join(" — ")}` : vertexLabel(s, id);
}
function diceLabel(s: State): string { return s.dice ? `🎲 ${s.dice[0]} + ${s.dice[1]} = ${s.dice[0] + s.dice[1]}` : "🎲 Кубики ещё не брошены"; }

function tile(s: State, hex: Hex): SceneNode {
  const [x, y] = CROP[hex.terrain];
  const owners = hex.vertices.flatMap(v => s.buildings[v] ? [`${mark(s, s.buildings[v].owner)}${s.buildings[v].level === 2 ? "▣" : "⌂"}${v.slice(1)}`] : []);
  const paths = hex.edges.filter(e => s.roads[e]);
  return column([
    text(`${hexName(s, hex.id)} · ${hex.number || "—"}`, { weight: "bold", color: hex.number === 6 || hex.number === 8 ? "#FFB454" : "#E8F4EE" }),
    image("atlas", { width: 94, height: 98, crop: { x, y, width: 1 / 3, height: .5 } }),
    text(owners.join(" ") || "·", { size: "s" }),
    text(paths.map(e => `${mark(s, s.roads[e])}${e}`).join(" ") || "·", { size: "s", color: "#B3C8CB" }),
  ], { gap: 0, align: "center" });
}

function phone(s: State, pid: string, connected: Set<string>): SceneNode {
  const current = active(s), mine = current === pid, playing = s.phase !== "lobby", enough = s.order.filter(id => connected.has(id)).length >= 3;
  const nodes: SceneNode[] = [text(`${mark(s, pid)} ${playerName(s, pid)}`, { size: "l", weight: "bold", color: color(s, pid) })];
  if (!s.order.includes(pid)) return column([text("Партия уже началась", { size: "l" }), text("Можно наблюдать за островом на ТВ.")]);
  if (!playing) {
    nodes.push(text(`Игроки: ${s.order.length}/4 · нужно минимум 3`), text("Первые два поселения и дороги размещаются автоматически."));
    if (pid === s.order[0]) nodes.push(button("Начать заселение", "start", { disabled: s.order.length < 3 }));
    else nodes.push(text("Первый игрок начнёт партию, когда все присоединятся."));
    return column(nodes, { gap: 12 });
  }
  nodes.push(text(`Ваш счёт: ${points(s, pid)} / 10`, { weight: "bold" }));
  nodes.push(...RESOURCES.map(r => text(`${LABEL[r]}: ${s.stock[pid]?.[r] ?? 0}`)));
  if (s.notices[pid]) nodes.push(text(s.notices[pid], { color: "#FFD18B" }));
  if (s.winner) { nodes.push(text(`Победитель: ${playerName(s, s.winner)}!`, { size: "l" })); return column(nodes, { gap: 8 }); }
  if (!enough) { nodes.push(text("Пауза: для продолжения нужны 3 участника.")); return column(nodes, { gap: 8 }); }
  if (!mine) { nodes.push(text(`Ход: ${playerName(s, current)}`), text(diceLabel(s))); return column(nodes, { gap: 8 }); }
  nodes.push(text("Ваш ход", { size: "l", weight: "bold" }), text(diceLabel(s)));
  if (s.phase === "roll") nodes.push(button("Бросить два кубика", "roll"));
  if (s.phase === "harvest") {
    nodes.push(text("Семёрка: выберите один ресурс из общего запаса."));
    nodes.push(...RESOURCES.map(r => button(LABEL[r], "harvest", { payload: r })));
  }
  if (s.phase === "build") {
    nodes.push(...BUILDS.map(kind => button(`${BUILD_LABEL[kind]} · ${costLabel(kind)}`, "menu", {
      payload: kind, disabled: !canAfford(s, pid, kind) || legalTargets(s, pid, kind).length === 0,
    })));
    nodes.push(button("Обмен в порту · 4 одинаковых → 1 любой", "menu", { payload: "trade", disabled: !RESOURCES.some(r => s.stock[pid][r] >= 4) }));
    if (s.menu && s.menu !== "trade") {
      const kind = s.menu, targets = legalTargets(s, pid, kind), pages = Math.max(1, Math.ceil(targets.length / 6));
      const page = Math.min(s.page, pages - 1);
      nodes.push(text(`Выберите место: ${BUILD_LABEL[kind]}`, { weight: "bold" }));
      nodes.push(...targets.slice(page * 6, page * 6 + 6).map(id => button(targetLabel(s, kind, id), "build", { payload: { kind, id }, disabled: !canAfford(s, pid, kind) })));
      if (pages > 1) nodes.push(row([button("←", "page", { payload: page - 1, disabled: page === 0 }), text(`${page + 1}/${pages}`), button("→", "page", { payload: page + 1, disabled: page === pages - 1 })]));
    }
    if (s.menu === "trade") {
      nodes.push(text("Отдать 4:", { weight: "bold" }));
      nodes.push(...RESOURCES.map(r => button(`${LABEL[r]}${s.tradeFrom === r ? " ✓" : ""}`, "trade-from", { payload: r, disabled: s.stock[pid][r] < 4 })));
      if (s.tradeFrom) { nodes.push(text("Получить 1:")); nodes.push(...RESOURCES.filter(r => r !== s.tradeFrom).map(r => button(LABEL[r], "trade", { payload: r }))); }
    }
    nodes.push(button("Завершить ход →", "end", { variant: "ghost" }));
  }
  nodes.push(text("⌂ Поселение: 1 очко, 1 ресурс. ▣ Город: 2 очка, 2 ресурса. Между поселениями должна оставаться свободная вершина. До 10 очков.", { size: "s", color: "#B3C8CB" }));
  return column(nodes, { gap: 8 });
}

export const game: Game<State> = {
  id: "settlers-isle", title: "Остров поселенцев", description: "Стройте дороги, поселения и города на острове. Кубики приносят ресурсы, первый с 10 очками побеждает.", icon: "🏝️",
  minPlayers: 3, maxPlayers: 4, assets: { atlas },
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
    if (action.type === "harvest" && s.phase === "harvest" && RESOURCES.includes(payload as Resource)) { s.stock[pid][payload as Resource]++; s.phase = "build"; return; }
    if (s.phase !== "build") return;
    if (action.type === "menu" && (BUILDS.includes(payload as Build) || payload === "trade")) { s.menu = payload as Build | "trade"; s.page = 0; s.tradeFrom = null; return; }
    if (action.type === "page" && typeof payload === "number" && Number.isInteger(payload) && payload >= 0 && payload < 20) { s.page = payload; return; }
    if (action.type === "trade-from" && RESOURCES.includes(payload as Resource) && s.stock[pid][payload as Resource] >= 4) { s.tradeFrom = payload as Resource; return; }
    if (action.type === "trade" && s.tradeFrom && RESOURCES.includes(payload as Resource) && payload !== s.tradeFrom && s.stock[pid][s.tradeFrom] >= 4) {
      s.stock[pid][s.tradeFrom] -= 4; s.stock[pid][payload as Resource]++; s.notices[pid] = `Обмен: 4 ${LABEL[s.tradeFrom]} → 1 ${LABEL[payload as Resource]}`; s.tradeFrom = null; return;
    }
    if (action.type === "build" && payload && typeof payload === "object") {
      const { kind, id } = payload as { kind?: unknown; id?: unknown };
      if (typeof id !== "string" || !BUILDS.includes(kind as Build)) return;
      if (!construct(s, pid, kind as Build, id)) { s.notices[pid] = "Постройка недоступна: проверьте ресурсы, дорогу и расстояние."; return; }
      s.message = `${playerName(s, pid)}: ${BUILD_LABEL[kind as Build]} ${id}`; s.notices[pid] = "Постройка готова."; s.page = 0;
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
    const board: SceneNode[] = [];
    for (let r = -2; r <= 2; r++) board.push(row(s.board.hexes.filter(h => h.r === r).map(h => tile(s, h)), { gap: 4, align: "center" }));
    const scores = s.order.map(pid => column([
      text(`${mark(s, pid)} ${playerName(s, pid)}${pid === current ? " ◀" : ""}`, { weight: "bold", color: color(s, pid) }),
      text(`${points(s, pid)} / 10 очков`, { size: "l" }),
      text(Object.entries(s.buildings).filter(([, b]) => b.owner === pid).map(([v, b]) => `${b.level === 2 ? "▣" : "⌂"} ${vertexLabel(s, v)}`).join(" · ") || "Ожидание", { size: "s" }),
      text(`Дороги: ${Object.entries(s.roads).filter(([, owner]) => owner === pid).map(([e]) => e).join(", ") || "—"}`, { size: "s" }),
    ], { gap: 3 }));
    for (const player of ctx.players) players[player.id] = phone(s, player.id, connected);
    return {
      lobby: s.phase === 'lobby',
      public: column([
        text("ОСТРОВ ПОСЕЛЕНЦЕВ", { size: "xl", weight: "bold" }),
        text(s.winner ? `🏆 ${playerName(s, s.winner)} побеждает с ${points(s, s.winner)} очками!` : s.message, { size: "l", color: "#FFD18B" }),
        row([column(board, { gap: 3, align: "center" }), column(scores, { gap: 14 })], { gap: 20, align: "start" }),
        text("Буква — участок · число — производство · ⌂ поселение · ▣ город · E — дорога · V — вершина. Семёрка: один ресурс на выбор.", { size: "s", color: "#B3C8CB" }),
      ], { gap: 8 }), players,
    };
  },
};
