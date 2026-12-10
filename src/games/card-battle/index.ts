import type { Ctx, Game, PlayerAction, PlayerInfo, RenderResult, SceneNode } from "../../sdk/types.js";
import { button, column, row, spacer, text } from "../../sdk/scene.js";

const SUITS = ["♠", "♥", "♦", "♣"] as const;
const RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14] as const;

interface Card {
  rank: number;
  suit: string;
  label: string;
}

interface PlayerState {
  card: Card | null;
  revealed: boolean;
  score: number;
}

interface State {
  round: number;
  players: Record<string, PlayerState>;
  order: string[];
  phase: "playing" | "revealed";
  roundWinner: string | null;
}

function rankLabel(rank: number): string {
  if (rank === 14) return "A";
  if (rank === 13) return "K";
  if (rank === 12) return "Q";
  if (rank === 11) return "J";
  return String(rank);
}

function deal(rng: () => number): Card {
  const rank = RANKS[Math.floor(rng() * RANKS.length)];
  const suit = SUITS[Math.floor(rng() * SUITS.length)];
  return { rank, suit, label: rankLabel(rank) };
}

function playerName(ctx: Ctx<State>, id: string): string {
  return ctx.players.find((p) => p.id === id)?.name ?? id;
}

export const game: Game<State> = {
  id: "card-battle",
  title: "Больше карта",
  description: "Каждый тайно получает карту — у кого выше, тот забирает раунд.",
  icon: "🃏",
  minPlayers: 2,
  maxPlayers: 8,

  setup() {
    return { round: 0, players: {}, order: [], phase: "playing", roundWinner: null };
  },

  onJoin(ctx, player: PlayerInfo) {
    const s = ctx.state;
    if (!s.players[player.id]) {
      s.players[player.id] = { card: null, revealed: false, score: 0 };
      s.order.push(player.id);
    }
    const p = s.players[player.id];
    if (s.phase === "playing" && !p.card) p.card = deal(ctx.rng);
  },

  onAction(ctx, action: PlayerAction) {
    const s = ctx.state;
    if (s.phase !== "playing") return;
    if (ctx.playerCount < 2) return;
    if (action.type !== "reveal") return;

    const p = s.players[action.playerId];
    if (!p || p.revealed || !p.card) return;
    p.revealed = true;

    const allRevealed = s.order.every((id) => s.players[id]?.revealed === true);
    if (!allRevealed) return;

    s.phase = "revealed";
    let winner: string | null = null;
    let best = -1;
    for (const id of s.order) {
      const pp = s.players[id];
      if (pp?.card && pp.card.rank > best) {
        best = pp.card.rank;
        winner = id;
      }
    }
    if (winner) s.players[winner].score += 1;
    s.roundWinner = winner;

    ctx.setTimer(() => {
      s.round += 1;
      s.phase = "playing";
      s.roundWinner = null;
      for (const id of s.order) {
        const pp = s.players[id];
        pp.card = deal(ctx.rng);
        pp.revealed = false;
      }
    }, 3000);
  },

  render(ctx): RenderResult {
    const s = ctx.state;
    const players: Record<string, SceneNode> = {};
    for (const id of s.order) players[id] = renderPhone(ctx, id);
    return { public: renderPublic(ctx), players };
  },
};

function renderPublic(ctx: Ctx<State>): SceneNode {
  const s = ctx.state;
  const children: SceneNode[] = [
    text("Больше карта", { size: "xl", weight: "bold" }),
    text(
      s.phase === "playing" ? `Раунд ${s.round + 1} — вскрывайте карты` : `Раунд ${s.round + 1} — результат`,
      { size: "l" },
    ),
    spacer(8),
  ];

  for (const id of s.order) {
    const p = s.players[id];
    if (!p) continue;
    const shown = p.revealed && p.card ? `${p.card.label}${p.card.suit}` : "🂠";
    const trophy = s.phase === "revealed" && s.roundWinner === id ? " 🏆" : "";
    children.push(
      row(
        [text(playerName(ctx, id), { weight: "bold" }), text(shown + trophy, { size: "l" }), text(`очки: ${p.score}`)],
        { gap: 20 },
      ),
    );
  }

  if (s.phase === "playing") {
    children.push(spacer(12));
    children.push(text("Нажмите «Вскрыть карту» на телефоне", { size: "s", color: "#8b98b8" }));
  }

  return column(children, { gap: 12 });
}

function renderPhone(ctx: Ctx<State>, id: string): SceneNode {
  const s = ctx.state;
  const p = s.players[id];
  const children: SceneNode[] = [
    text(playerName(ctx, id), { size: "l", weight: "bold" }),
    text(`Очки: ${p.score}`),
  ];

  if (s.phase === "playing") {
    if (!p.revealed) {
      children.push(text(`Твоя карта: ${p.card?.label ?? "?"}${p.card?.suit ?? ""}`, { size: "xl", weight: "bold" }));
      children.push(button("Вскрыть карту", "reveal", { variant: "primary" }));
    } else {
      children.push(text("Карта открыта. Ждём остальных…"));
    }
  } else {
    children.push(text(p.card ? `Твоя карта: ${p.card.label}${p.card.suit}` : "—"));
    children.push(
      text(
        s.roundWinner === id
          ? "Ты выиграл раунд! 🏆"
          : s.roundWinner
            ? `Выиграл: ${playerName(ctx, s.roundWinner)}`
            : "Ничья",
      ),
    );
    children.push(text("Следующий раунд через мгновение…"));
  }

  return column(children, { gap: 12 });
}
