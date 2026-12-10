import type { Ctx, Game, PlayerAction, PlayerInfo, RenderResult, SceneNode } from "../../sdk/types.js";
import { button, column, row, spacer, text } from "../../sdk/scene.js";

type Option = "A" | "B";

interface Question {
  prompt: string;
  a: string;
  b: string;
}

interface State {
  phase: "voting" | "revealed" | "finished";
  round: number;
  scores: Record<string, number>;
  votes: Partial<Record<string, Option>>;
  majority: Option | null;
  counts: { A: number; B: number };
  questions: Question[];
}

const TOTAL_ROUNDS = 3;
const REVEAL_MS = 2500;

const QUESTIONS: Question[] = [
  { prompt: "Кошки или собаки?", a: "Кошки", b: "Собаки" },
  { prompt: "Чай или кофе?", a: "Чай", b: "Кофе" },
  { prompt: "Пицца или суши?", a: "Пицца", b: "Суши" },
  { prompt: "Лето или зима?", a: "Лето", b: "Зима" },
  { prompt: "Море или горы?", a: "Море", b: "Горы" },
  { prompt: "Утро или вечер?", a: "Утро", b: "Вечер" },
];

function isOption(v: unknown): v is Option {
  return v === "A" || v === "B";
}

function questionFor(s: State): Question {
  return s.questions[s.round] ?? s.questions[0];
}

function playerName(ctx: Ctx<State>, id: string): string {
  return ctx.players.find((p) => p.id === id)?.name ?? id;
}

export const game: Game<State> = {
  id: "majority",
  title: "Угадай большинство",
  description: "Голосуй за вариант, который выберет большинство.",
  icon: "🗳️",
  minPlayers: 3,
  maxPlayers: 8,

  setup(): State {
    return {
      phase: "voting",
      round: 0,
      scores: {},
      votes: {},
      majority: null,
      counts: { A: 0, B: 0 },
      questions: QUESTIONS,
    };
  },

  onJoin(ctx, player: PlayerInfo) {
    const s = ctx.state;
    if (s.scores[player.id] === undefined) s.scores[player.id] = 0;
  },

  onAction(ctx, action: PlayerAction) {
    const s = ctx.state;
    if (s.phase !== "voting") return;
    if (action.type !== "vote") return;
    if (!isOption(action.payload)) return;
    if (!ctx.playerIds.includes(action.playerId)) return;
    if (s.votes[action.playerId] !== undefined) return;

    s.votes[action.playerId] = action.payload;

    const allVoted = ctx.playerIds.every((id) => s.votes[id] !== undefined);
    if (!allVoted) return;

    const counts = { A: 0, B: 0 };
    for (const id of ctx.playerIds) {
      const v = s.votes[id];
      if (v === "A") counts.A += 1;
      else if (v === "B") counts.B += 1;
    }
    s.counts = counts;

    let majority: Option | null;
    if (counts.A > counts.B) majority = "A";
    else if (counts.B > counts.A) majority = "B";
    else majority = null;
    s.majority = majority;

    if (majority !== null) {
      for (const id of ctx.playerIds) {
        if (s.votes[id] === majority) s.scores[id] = (s.scores[id] ?? 0) + 1;
      }
    }

    s.phase = "revealed";

    ctx.setTimer(() => {
      if (s.round + 1 >= TOTAL_ROUNDS) {
        s.phase = "finished";
      } else {
        s.round += 1;
        s.votes = {};
        s.majority = null;
        s.counts = { A: 0, B: 0 };
        s.phase = "voting";
      }
    }, REVEAL_MS);
  },

  render(ctx): RenderResult {
    const s = ctx.state;
    const players: Record<string, SceneNode> = {};
    for (const id of ctx.playerIds) players[id] = renderPhone(ctx, id);
    return { public: renderPublic(ctx), players };
  },
};

function renderPublic(ctx: Ctx<State>): SceneNode {
  const s = ctx.state;
  if (s.phase === "finished") return renderFinished(ctx);

  const q = questionFor(s);
  const roundLabel = `Раунд ${s.round + 1} из ${TOTAL_ROUNDS}`;

  if (s.phase === "voting") {
    const voted = ctx.playerIds.filter((id) => s.votes[id] !== undefined).length;
    return column(
      [
        text("Угадай большинство", { size: "xl", weight: "bold" }),
        text(roundLabel, { size: "l" }),
        spacer(8),
        text(q.prompt, { size: "l", weight: "bold" }),
        text(`A: ${q.a}`, { size: "m" }),
        text(`B: ${q.b}`, { size: "m" }),
        spacer(12),
        text(`голосуют: ${voted}/${ctx.playerCount}`, { size: "m" }),
      ],
      { gap: 12 },
    );
  }

  const winnerLabel =
    s.majority === null ? "Ничья" : `Победило: ${s.majority === "A" ? q.a : q.b}`;
  return column(
    [
      text("Угадай большинство", { size: "xl", weight: "bold" }),
      text(`${roundLabel} — результат`, { size: "l" }),
      spacer(8),
      text(q.prompt, { size: "l", weight: "bold" }),
      row([text(`A: ${q.a}`, { size: "m" }), text(String(s.counts.A), { size: "xl", weight: "bold" })], { gap: 12 }),
      row([text(`B: ${q.b}`, { size: "m" }), text(String(s.counts.B), { size: "xl", weight: "bold" })], { gap: 12 }),
      spacer(8),
      text(winnerLabel, { size: "l", weight: "bold" }),
    ],
    { gap: 12 },
  );
}

function renderFinished(ctx: Ctx<State>): SceneNode {
  const s = ctx.state;
  const sorted = [...ctx.players].sort((x, y) => (s.scores[y.id] ?? 0) - (s.scores[x.id] ?? 0));
  const rows = sorted.map((p) =>
    row([text(p.name, { weight: "bold" }), text(`очки: ${s.scores[p.id] ?? 0}`, { size: "l" })], { gap: 12 }),
  );
  return column(
    [
      text("Угадай большинство", { size: "xl", weight: "bold" }),
      text("Итоги", { size: "l", weight: "bold" }),
      ...rows,
      spacer(12),
      text("Игра окончена", { size: "l", weight: "bold" }),
    ],
    { gap: 12 },
  );
}

function renderPhone(ctx: Ctx<State>, id: string): SceneNode {
  const s = ctx.state;
  if (s.phase === "finished") return renderPhoneFinished(ctx, id);

  const q = questionFor(s);
  const myVote = s.votes[id];
  const children: SceneNode[] = [
    text(playerName(ctx, id), { size: "l", weight: "bold" }),
    text(`Очки: ${s.scores[id] ?? 0}`, { size: "m" }),
    spacer(4),
    text(q.prompt, { size: "l", weight: "bold" }),
  ];

  if (s.phase === "voting") {
    if (myVote === undefined) {
      children.push(button(`A: ${q.a}`, "vote", { variant: "primary", payload: "A" }));
      children.push(button(`B: ${q.b}`, "vote", { variant: "primary", payload: "B" }));
    } else {
      children.push(text(`Твой выбор: ${myVote === "A" ? q.a : q.b}`, { weight: "bold" }));
      children.push(button(`A: ${q.a}`, "vote", { variant: "ghost", payload: "A", disabled: true }));
      children.push(button(`B: ${q.b}`, "vote", { variant: "ghost", payload: "B", disabled: true }));
    }
  } else {
    children.push(text(`A: ${q.a} — ${s.counts.A}`, { size: "m" }));
    children.push(text(`B: ${q.b} — ${s.counts.B}`, { size: "m" }));
    if (s.majority === null) {
      children.push(text("Ничья — никто не получает очко"));
    } else if (myVote === s.majority) {
      children.push(text("Ты угадал большинство! +1", { weight: "bold" }));
    } else {
      children.push(text("Ты не угадал большинство"));
    }
  }

  return column(children, { gap: 12 });
}

function renderPhoneFinished(ctx: Ctx<State>, id: string): SceneNode {
  const s = ctx.state;
  const sorted = [...ctx.players].sort((x, y) => (s.scores[y.id] ?? 0) - (s.scores[x.id] ?? 0));
  const rows = sorted.map((p) =>
    row(
      [text(p.name, { weight: p.id === id ? "bold" : "normal" }), text(`очки: ${s.scores[p.id] ?? 0}`)],
      { gap: 12 },
    ),
  );
  return column(
    [
      text(playerName(ctx, id), { size: "l", weight: "bold" }),
      text(`Твой итог: ${s.scores[id] ?? 0} очков`, { size: "l" }),
      spacer(4),
      text("Итоги", { size: "l", weight: "bold" }),
      ...rows,
      spacer(8),
      text("Игра окончена", { weight: "bold" }),
    ],
    { gap: 12 },
  );
}
