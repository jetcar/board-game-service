import type { Ctx, Game, PlayerAction, PlayerInfo, RenderResult, SceneNode } from "../../sdk/types.js";
import { button, column, row, spacer, text } from "../../sdk/scene.js";

type CardId = "scout" | "charge" | "shadow";
type Phase = "waiting" | "choose-card" | "choose-move" | "finished";
interface Cell { x: number; y: number }
interface PlayerState extends Cell {
  name: string;
  score: number;
  hand: CardId[];
  deck: CardId[];
  discard: CardId[];
}
interface State {
  players: Record<string, PlayerState>;
  crystals: string[];
  order: string[];
  activeIndex: number;
  round: number;
  phase: Phase;
  selectedIndex: number | null;
}

const WIDTH = 5;
const MAX_ROUNDS = 6;
const GOAL = 3;
const TERRAIN = [
  ["plain", "forest", "mountain", "plain", "ruins"],
  ["water", "plain", "plain", "forest", "plain"],
  ["forest", "plain", "ruins", "plain", "forest"],
  ["plain", "plain", "water", "plain", "plain"],
  ["mountain", "plain", "forest", "plain", "plain"],
] as const;
const CRYSTALS = new Set(["2,1", "0,3", "4,3", "2,4"]);
const SPAWNS: Cell[] = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 1, y: 4 }, { x: 4, y: 4 }];
const TOKENS = ["🟣", "🔵", "🟠", "🟢"];
const CARD_INFO: Record<CardId, { title: string; hint: string; icon: string }> = {
  scout: { title: "Разведка", hint: "1 клетка по прямой", icon: "🧭" },
  charge: { title: "Рывок", hint: "2 клетки по прямой", icon: "⚡" },
  shadow: { title: "Тень", hint: "1 клетка по диагонали или прямо", icon: "🌒" },
};

function shuffledDeck(rng: () => number): CardId[] {
  const deck: CardId[] = ["scout", "charge", "shadow", "scout", "charge", "shadow", "scout", "charge", "shadow"];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function drawCard(player: PlayerState, rng: () => number): void {
  if (player.deck.length === 0 && player.discard.length > 0) {
    player.deck = player.discard;
    player.discard = [];
    for (let i = player.deck.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [player.deck[i], player.deck[j]] = [player.deck[j], player.deck[i]];
    }
  }
  const card = player.deck.shift();
  if (card) player.hand.push(card);
}

function key(cell: Cell): string { return `${cell.x},${cell.y}`; }
function hasCrystal(ctx: Ctx<State>, cell: Cell): boolean { return ctx.state.crystals.includes(key(cell)); }
function inBounds(cell: Cell): boolean { return cell.x >= 0 && cell.x < WIDTH && cell.y >= 0 && cell.y < WIDTH; }
function blocked(cell: Cell): boolean {
  const terrain = TERRAIN[cell.y]?.[cell.x];
  return terrain === "water" || terrain === "mountain";
}
function occupied(ctx: Ctx<State>, cell: Cell, exceptId: string): boolean {
  return ctx.state.order.some((id) => id !== exceptId && ctx.state.players[id]?.x === cell.x && ctx.state.players[id]?.y === cell.y);
}

function validMoves(ctx: Ctx<State>, playerId: string, card: CardId): Cell[] {
  const player = ctx.state.players[playerId];
  if (!player) return [];
  const candidates: Cell[] = [];
  const directions = card === "shadow"
    ? [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]
    : [[0, -1], [-1, 0], [1, 0], [0, 1]];
  for (const [dx, dy] of directions) {
    const steps = card === "charge" ? 2 : 1;
    const middle = { x: player.x + dx, y: player.y + dy };
    const target = { x: player.x + dx * steps, y: player.y + dy * steps };
    if (!inBounds(target) || blocked(target) || occupied(ctx, target, playerId)) continue;
    if (card === "charge" && (!inBounds(middle) || blocked(middle) || occupied(ctx, middle, playerId))) continue;
    candidates.push(target);
  }
  return candidates;
}

function activePlayer(ctx: Ctx<State>): string | undefined { return ctx.state.order[ctx.state.activeIndex]; }
function playerName(ctx: Ctx<State>, id: string): string {
  return ctx.players.find((p) => p.id === id)?.name ?? ctx.state.players[id]?.name ?? "Игрок";
}

function advanceTurn(ctx: Ctx<State>): void {
  const s = ctx.state;
  if (s.order.length < 2) { s.phase = "waiting"; s.selectedIndex = null; return; }
  s.activeIndex = (s.activeIndex + 1) % s.order.length;
  if (s.activeIndex === 0) s.round += 1;
  s.selectedIndex = null;
  s.phase = s.round > MAX_ROUNDS ? "finished" : "choose-card";
}

export const game: Game<State> = {
  id: "crown-shards",
  title: "Осколки короны",
  description: "Тактика на поле 5×5: разыгрывай карты перемещения и собирай кристаллы.",
  icon: "💎",
  minPlayers: 2,
  maxPlayers: 4,

  setup(): State {
    return { players: {}, crystals: [...CRYSTALS], order: [], activeIndex: 0, round: 1, phase: "waiting", selectedIndex: null };
  },

  onJoin(ctx, player: PlayerInfo) {
    const s = ctx.state;
    if (s.phase === "finished") return;
    if (s.order.length >= 4) return;
    const spawn = SPAWNS.find((cell) => !s.order.some((id) => s.players[id]?.x === cell.x && s.players[id]?.y === cell.y));
    if (!spawn) return;
    const deck = shuffledDeck(ctx.rng);
    const hand = (["scout", "charge", "shadow"] as CardId[]).map((card) => {
      const cardIndex = deck.indexOf(card);
      return deck.splice(cardIndex, 1)[0];
    });
    for (let i = hand.length - 1; i > 0; i--) {
      const j = Math.floor(ctx.rng() * (i + 1));
      [hand[i], hand[j]] = [hand[j], hand[i]];
    }
    s.players[player.id] = { ...spawn, name: player.name, score: 0, hand, deck, discard: [] };
    s.order.push(player.id);
    if (s.order.length >= 2 && s.phase === "waiting") s.phase = s.round > MAX_ROUNDS ? "finished" : "choose-card";
  },

  onLeave(ctx, playerId) {
    const s = ctx.state;
    if (s.phase === "finished") return;
    const index = s.order.indexOf(playerId);
    if (index < 0) return;
    const wasActive = index === s.activeIndex;
    s.order.splice(index, 1);
    delete s.players[playerId];
    if (s.order.length === 0) { s.activeIndex = 0; s.phase = "waiting"; return; }
    if (index < s.activeIndex) s.activeIndex -= 1;
    if (wasActive) {
      if (s.activeIndex >= s.order.length) { s.activeIndex = 0; s.round += 1; }
      s.selectedIndex = null;
      s.phase = s.order.length < 2 ? "waiting" : s.round > MAX_ROUNDS ? "finished" : "choose-card";
    } else if (s.order.length < 2) {
      s.phase = "waiting";
      s.selectedIndex = null;
    }
  },

  onAction(ctx, action: PlayerAction) {
    const s = ctx.state;
    if (!ctx.playerIds.includes(action.playerId) || activePlayer(ctx) !== action.playerId) return;
    if (s.phase === "choose-card" && action.type === "play-card") {
      const index = Number(action.payload);
      const player = s.players[action.playerId];
      if (!player || !Number.isInteger(index) || index < 0 || index >= player.hand.length) return;
      s.selectedIndex = index;
      s.phase = "choose-move";
      if (validMoves(ctx, action.playerId, player.hand[index]).length === 0) {
        player.discard.push(player.hand.splice(index, 1)[0]);
        drawCard(player, ctx.rng);
        advanceTurn(ctx);
      }
      return;
    }
    if (s.phase !== "choose-move" || action.type !== "move" || s.selectedIndex === null) return;
    const player = s.players[action.playerId];
    if (!player) return;
    const match = String(action.payload ?? "").match(/^([0-4]),([0-4])$/);
    if (!match) return;
    const destination = { x: Number(match[1]), y: Number(match[2]) };
    const card = player.hand[s.selectedIndex];
    if (!card || !validMoves(ctx, action.playerId, card).some((cell) => cell.x === destination.x && cell.y === destination.y)) return;

    player.x = destination.x;
    player.y = destination.y;
    const crystalIndex = s.crystals.indexOf(key(destination));
    if (crystalIndex >= 0) { s.crystals.splice(crystalIndex, 1); player.score += 1; }
    player.discard.push(player.hand.splice(s.selectedIndex, 1)[0]);
    drawCard(player, ctx.rng);
    if (player.score >= GOAL) { s.phase = "finished"; s.selectedIndex = null; return; }
    advanceTurn(ctx);
  },

  render(ctx): RenderResult {
    const players: Record<string, SceneNode> = {};
    for (const p of ctx.players) players[p.id] = renderPhone(ctx, p.id);
    return { public: renderTv(ctx), players };
  },
};

function terrainIcon(terrain: string): string {
  if (terrain === "forest") return "🌲";
  if (terrain === "water") return "🌊";
  if (terrain === "mountain") return "⛰️";
  if (terrain === "ruins") return "🏛️";
  return "🌿";
}

function boardRows(ctx: Ctx<State>): SceneNode[] {
  const rows: SceneNode[] = [row([text(" "), ...["A", "B", "C", "D", "E"].map((v) => text(v, { size: "s", color: "#AAB6C8" }))], { gap: 16 })];
  for (let y = 0; y < WIDTH; y++) {
    const cells = [text(String(y + 1), { size: "s", color: "#AAB6C8" })];
    for (let x = 0; x < WIDTH; x++) {
      const id = ctx.state.order.find((pid) => ctx.state.players[pid]?.x === x && ctx.state.players[pid]?.y === y);
      const playerIndex = id ? ctx.state.order.indexOf(id) : -1;
      const icon = id ? TOKENS[playerIndex] : hasCrystal(ctx, { x, y }) ? "💎" : terrainIcon(TERRAIN[y][x]);
      cells.push(text(icon, { size: "l" }));
    }
    rows.push(row(cells, { gap: 12 }));
  }
  return rows;
}

function renderTv(ctx: Ctx<State>): SceneNode {
  const s = ctx.state;
  const current = activePlayer(ctx);
  const currentName = current ? playerName(ctx, current) : "—";
  const score = s.order.map((id, i) => row([
    text(`${TOKENS[i]} ${playerName(ctx, id)}`, { weight: id === current ? "bold" : "normal" }),
    text(`💎 ${s.players[id]?.score ?? 0}`, { color: "#F5C451", weight: "bold" }),
  ], { gap: 6 }));
  const headline = s.phase === "finished" ? "Корона найдена!" : s.phase === "waiting" ? "Ждём игроков" : `Ход: ${currentName}`;
  const nodes: SceneNode[] = [text("Осколки короны", { size: "xl", weight: "bold" }), text(`${headline} · круг ${Math.min(s.round, MAX_ROUNDS)} / ${MAX_ROUNDS}`, { size: "l" }), ...score, spacer(8), ...boardRows(ctx)];
  nodes.push(text("🌿 равнина   🌲 лес   🌊 вода   ⛰️ горы   🏛️ руины   💎 кристалл", { size: "s", color: "#AAB6C8" }));
  nodes.push(text(s.phase === "finished" ? winnerText(ctx) : "Собери 3 кристалла. Вода и горы закрывают путь.", { size: "m", color: "#AAB6C8" }));
  return column(nodes, { gap: 8 });
}

function winnerText(ctx: Ctx<State>): string {
  const max = Math.max(0, ...ctx.state.order.map((id) => ctx.state.players[id]?.score ?? 0));
  const winners = ctx.state.order.filter((id) => ctx.state.players[id]?.score === max);
  const names = winners.map((id) => playerName(ctx, id));
  const crystalWord = max === 1 ? "кристалл" : max > 1 && max < 5 ? "кристалла" : "кристаллов";
  return `${names.join(" и ")} — ${max} ${crystalWord}!`;
}

function renderPhone(ctx: Ctx<State>, id: string): SceneNode {
  const s = ctx.state;
  const player = s.players[id];
  if (!player) return column([text("Играют 4 участника"), text("Ты можешь присоединиться к следующей партии.")], { gap: 12 });
  if (s.phase === "finished") return column([text("Партия завершена", { size: "l", weight: "bold" }), text(winnerText(ctx))], { gap: 12 });
  const isMyTurn = activePlayer(ctx) === id;
  const children: SceneNode[] = [text(`Твой счёт: ${player.score} 💎`, { size: "l", weight: "bold" })];
  if (!isMyTurn) {
    children.push(text(s.phase === "waiting" ? "Нужен ещё один игрок" : `Ход игрока ${playerName(ctx, activePlayer(ctx) ?? "")}`, { color: "#AAB6C8" }));
    children.push(text("Карты остаются у тебя до следующего хода.", { size: "s" }));
    return column(children, { gap: 12 });
  }
  if (s.phase === "choose-move" && s.selectedIndex !== null) {
    const card = player.hand[s.selectedIndex];
    children.push(text(`${CARD_INFO[card].icon} ${CARD_INFO[card].title}: выбери клетку`, { size: "l", weight: "bold" }));
    const options = validMoves(ctx, id, card);
    for (const cell of options) children.push(button(`${"ABCDE"[cell.x]}${cell.y + 1}  ·  ${terrainIcon(TERRAIN[cell.y][cell.x])}${hasCrystal(ctx, cell) ? " 💎" : ""}`, "move", { payload: key(cell), variant: "primary" }));
    return column(children, { gap: 10 });
  }
  children.push(text("Выбери карту для хода", { size: "l", weight: "bold" }));
  player.hand.forEach((card, index) => {
    const info = CARD_INFO[card];
    children.push(button(`${info.icon}  ${info.title} · ${info.hint}`, "play-card", { payload: String(index), variant: "primary" }));
  });
  return column(children, { gap: 12 });
}
