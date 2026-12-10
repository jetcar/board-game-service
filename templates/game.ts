import type { Ctx, Game, PlayerAction, PlayerInfo, RenderResult, SceneNode } from "../../sdk/types.js";
import { button, column, text } from "../../sdk/scene.js";

// Заготовка игры. Скопируй и заполни (или: npm run new-game -- <id> <title>).

interface State {
  clicks: Record<string, number>;
}

export const game: Game<State> = {
  id: "GAME_ID",
  title: "GAME_TITLE",
  description: "Опиши игру одной строкой.",
  icon: "🎲",
  minPlayers: 1,
  maxPlayers: 8,

  setup(): State {
    return { clicks: {} };
  },

  onJoin(ctx, player: PlayerInfo) {
    ctx.state.clicks[player.id] = 0;
  },

  onAction(ctx, action: PlayerAction) {
    if (action.type === "click") {
      ctx.state.clicks[action.playerId] = (ctx.state.clicks[action.playerId] ?? 0) + 1;
    }
  },

  render(ctx): RenderResult {
    const players: Record<string, SceneNode> = {};
    for (const p of ctx.players) players[p.id] = renderPhone(ctx, p.id);
    return { public: renderPublic(ctx), players };
  },
};

function renderPublic(ctx: Ctx<State>): SceneNode {
  return column(
    [
      text("GAME_TITLE", { size: "xl", weight: "bold" }),
      ...ctx.players.map((p) => text(`${p.name}: ${ctx.state.clicks[p.id] ?? 0}`)),
    ],
    { gap: 12 },
  );
}

function renderPhone(ctx: Ctx<State>, id: string): SceneNode {
  return column(
    [
      text(ctx.players.find((p) => p.id === id)?.name ?? id, { weight: "bold" }),
      text(`Кликов: ${ctx.state.clicks[id] ?? 0}`),
      button("Клик!", "click", { variant: "primary" }),
    ],
    { gap: 12 },
  );
}
