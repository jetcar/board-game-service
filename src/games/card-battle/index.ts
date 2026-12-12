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
  language: "ru" | "en";
}

const tr = (s: State, ru: string, en: string) => (s.language === "en" ? en : ru);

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
    return { round: 0, players: {}, order: [], phase: "playing", roundWinner: null, language: "ru" };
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
    if (action.type === "language" && (action.payload === "ru" || action.payload === "en")) {
      s.language = action.payload;
      return;
    }
    if (!ctx.playerIds.includes(action.playerId)) return;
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
    text(tr(s, "Больше карта", "High Card"), { size: "xl", weight: "bold" }),
    text(
      s.phase === "playing"
        ? tr(s, `Раунд ${s.round + 1} — вскрывайте карты`, `Round ${s.round + 1} — reveal your cards`)
        : tr(s, `Раунд ${s.round + 1} — результат`, `Round ${s.round + 1} — result`),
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
        [
          text(playerName(ctx, id), { weight: "bold" }),
          text(shown + trophy, { size: "l" }),
          text(tr(s, `очки: ${p.score}`, `score: ${p.score}`)),
        ],
        { gap: 20 },
      ),
    );
  }

  if (s.phase === "playing") {
    children.push(spacer(12));
    children.push(
      text(tr(s, "Нажмите «Вскрыть карту» на телефоне", "Tap \"Reveal card\" on your phone"), {
        size: "s",
        color: "#8b98b8",
      }),
    );
  }

  return column(children, { gap: 12, key: `language:${s.language}` });
}

function renderPhone(ctx: Ctx<State>, id: string): SceneNode {
  const s = ctx.state;
  const p = s.players[id];
  const children: SceneNode[] = [
    row(
      [
        button("Русский", "language", { payload: "ru", disabled: s.language === "ru" }),
        button("English", "language", { payload: "en", disabled: s.language === "en" }),
      ],
      { gap: 8 },
    ),
    text(playerName(ctx, id), { size: "l", weight: "bold" }),
    text(tr(s, `Очки: ${p.score}`, `Score: ${p.score}`)),
  ];

  if (s.phase === "playing") {
    if (!p.revealed) {
      children.push(
        text(
          tr(
            s,
            `Твоя карта: ${p.card?.label ?? "?"}${p.card?.suit ?? ""}`,
            `Your card: ${p.card?.label ?? "?"}${p.card?.suit ?? ""}`,
          ),
          { size: "xl", weight: "bold" },
        ),
      );
      children.push(button(tr(s, "Вскрыть карту", "Reveal card"), "reveal", { variant: "primary" }));
    } else {
      children.push(text(tr(s, "Карта открыта. Ждём остальных…", "Card revealed. Waiting for others…")));
    }
  } else {
    children.push(
      text(
        p.card
          ? tr(s, `Твоя карта: ${p.card.label}${p.card.suit}`, `Your card: ${p.card.label}${p.card.suit}`)
          : "—",
      ),
    );
    children.push(
      text(
        s.roundWinner === id
          ? tr(s, "Ты выиграл раунд! 🏆", "You won the round! 🏆")
          : s.roundWinner
            ? tr(s, `Выиграл: ${playerName(ctx, s.roundWinner)}`, `Winner: ${playerName(ctx, s.roundWinner)}`)
            : tr(s, "Ничья", "Draw"),
      ),
    );
    children.push(text(tr(s, "Следующий раунд через мгновение…", "Next round in a moment…")));
  }

  return column(children, { gap: 12, key: `language:${s.language}` });
}
