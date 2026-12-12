import type { Ctx, Game, PlayerAction, PlayerInfo, SceneNode } from "../../sdk/types.js";
import { button, column, divider, row, spacer, text } from "../../sdk/scene.js";
import { ENGLISH_WORDS } from "./words-en.js";
import { WORDS } from "./words.js";

type Phase = "lobby" | "playing" | "last-word" | "review" | "between" | "finished";
type Team = 0 | 1;

interface State {
  phase: Phase;
  language: "ru" | "en";
  order: string[];
  names: Record<string, string>;
  teams: Record<string, Team>;
  scores: [number, number];
  teamTurns: [number, number];
  presenterIndex: number;
  wordDeck: string[];
  wordIndex: number;
  remaining: number;
  remainingMs: number;
  timerId: number | null;
  correctThisTurn: number;
  skippedThisTurn: number;
  message: string;
  openTurn: boolean;
  turnWords: { id: number; word: string; team: Team | null; open: boolean }[];
}

const tr = (s: State, ru: string, en: string) => s.language === "en" ? en : ru;
const teamName = (s: State, team: number) => (s.language === "en" ? ["Blue", "Orange"] : ["Синие", "Оранжевые"])[team];
const TEAM_COLORS = ["#2F80ED", "#F2994A"] as const;
const TURN_SECONDS = 60;
const TARGET_SCORE = 60;
const OPEN_CELLS = Array.from({ length: 11 }, (_, i) => (i + 1) * 5);
const everyone = (s: State) => s.openTurn || s.phase === "last-word";

function teamOf(s: State, playerId: string): Team {
  return s.teams[playerId] ?? 0;
}

function presenter(s: State): string | undefined {
  return s.order[s.presenterIndex % Math.max(1, s.order.length)];
}

function currentWord(s: State): string {
  return s.wordDeck[s.wordIndex % Math.max(1, s.wordDeck.length)] ?? "слово";
}

function shuffle(ctx: Ctx<State>): string[] {
  const result: string[] = [...(ctx.state.language === "en" ? ENGLISH_WORDS : WORDS)];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(ctx.rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function assignTeams(s: State): void {
  s.teams = {};
  s.order.forEach((id, index) => { s.teams[id] = (index % 2) as Team; });
}

function cancelTimer(ctx: Ctx<State>): void {
  if (ctx.state.timerId !== null) ctx.clearTimer(ctx.state.timerId);
  ctx.state.timerId = null;
}

function scheduleSecond(ctx: Ctx<State>): void {
  const s = ctx.state;
  cancelTimer(ctx);
  s.timerId = ctx.setTimer(() => {
    s.timerId = null;
    if (s.phase !== "playing") return;
    scheduleSecond(ctx);
  }, 1000);
}

function beginTurn(ctx: Ctx<State>): void {
  const s = ctx.state;
  s.phase = "playing";
  s.remaining = TURN_SECONDS;
  s.remainingMs = TURN_SECONDS * 1000;
  s.turnWords = [];
  s.correctThisTurn = 0;
  s.skippedThisTurn = 0;
  const id = presenter(s);
  const team = id ? teamOf(s, id) : 0;
  s.openTurn = OPEN_CELLS.includes(s.scores[team]);
  s.message = tr(s, `${s.names[id ?? ""] ?? "Ведущий"} объясняет для команды «${teamName(s, team)}».`, `${s.names[id ?? ""] ?? "Clue giver"} gives clues for ${teamName(s, team)}.`);
  scheduleSecond(ctx);
}

function recordWord(s: State, team: Team | null): void {
  s.turnWords.push({ id: s.wordIndex, word: currentWord(s), team, open: everyone(s) });
}

function reviewTurn(ctx: Ctx<State>): void {
  cancelTimer(ctx);
  ctx.state.phase = "review";
}

function reviewScene(s: State, editable: boolean): SceneNode {
  const activeTeam = teamOf(s, presenter(s) ?? "");
  return column([
    text(tr(s, "Проверка слов", "Review words"), { size: "l", weight: "bold" }),
    text(editable ? tr(s, "Нажми на слово, чтобы перенести его в другую колонку.", "Tap a word to move it to the other column.") : tr(s, "Ведущий проверяет результаты хода.", "The clue giver is reviewing the turn."), { size: "s" }),
    row([true, false].map(correct => column([
      text(correct ? tr(s, "Угадано", "Correct") : tr(s, "Пропущено", "Skipped"), { weight: "bold" }),
      ...s.turnWords.filter(w => (w.team !== null) === correct).map(w => column([
        button(w.word + (correct ? " →" : " ←"), "correct-result", { disabled: !editable, payload: { id: w.id, team: correct ? null : activeTeam }, variant: correct ? "primary" : "ghost" }),
        ...(w.team !== null && w.open ? [button(teamName(s, w.team) + " ⇄", "correct-result", { disabled: !editable, payload: { id: w.id, team: w.team === 0 ? 1 : 0 }, variant: "ghost" })] : []),
      ], { gap: 4 })),
    ], { gap: 16 })), { gap: 20, align: "stretch" }),
    spacer(24),
    ...(editable ? [button(tr(s, "Подтвердить результаты", "Confirm results"), "confirm-results", { payload: s.wordIndex, variant: "primary" })] : []),
  ], { gap: 16 });
}

function finishTurn(ctx: Ctx<State>): void {
  const s = ctx.state;
  cancelTimer(ctx);
  const id = presenter(s);
  const team = id ? teamOf(s, id) : 0;
  s.teamTurns[team] += 1;
  s.phase = "between";
  s.message = tr(s, `Ход окончен: +${s.correctThisTurn}, пропущено ${s.skippedThisTurn}.`, `Turn complete: +${s.correctThisTurn}, skipped ${s.skippedThisTurn}.`);

  const equalTurns = s.teamTurns[0] === s.teamTurns[1];
  if (equalTurns && (s.scores[0] >= TARGET_SCORE || s.scores[1] >= TARGET_SCORE) && s.scores[0] !== s.scores[1]) {
    s.phase = "finished";
    s.message = tr(s, `Победила команда «${teamName(s, s.scores[0] > s.scores[1] ? 0 : 1)}»!`, `${teamName(s, s.scores[0] > s.scores[1] ? 0 : 1)} wins!`);
    return;
  }
  const nextTeam: Team = team === 0 ? 1 : 0;
  const members = s.order.filter(id => teamOf(s, id) === nextTeam);
  s.presenterIndex = s.order.indexOf(members[s.teamTurns[nextTeam] % members.length]);
  s.wordIndex += 1;
}

function startGame(ctx: Ctx<State>): void {
  const s = ctx.state;
  cancelTimer(ctx);
  assignTeams(s);
  s.scores = [0, 0];
  s.teamTurns = [0, 0];
  s.presenterIndex = 0;
  s.wordDeck = shuffle(ctx);
  s.wordIndex = 0;
  beginTurn(ctx);
}

function scorePanel(s: State): SceneNode {
  return row([0, 1].map((team) => column([
    text(teamName(s, team), { size: "l", weight: "bold", color: TEAM_COLORS[team] }),
    text(String(s.scores[team]), { size: "xl", weight: "bold", color: TEAM_COLORS[team] }),
    text(tr(s, `ходов: ${s.teamTurns[team]}`, `turns: ${s.teamTurns[team]}`), { size: "s" }),
  ], { gap: 4, align: "center" })), { gap: 36, align: "center" });
}

function board(s: State): SceneNode {
  return column([
    ...Array.from({ length: 6 }, (_, r) => row(Array.from({ length: 10 }, (_, c) => {
      const cell = r * 10 + (r % 2 ? 9 - c : c) + 1;
      return column([
        text(String(cell), { size: "m", weight: "bold", color: OPEN_CELLS.includes(cell) ? "#FFD166" : "#F5F1E8" }),
        row([0, 1].map(t => text(Math.min(TARGET_SCORE, s.scores[t]) === cell ? "●" : " ", { size: "s", color: TEAM_COLORS[t] })), { gap: 4 }),
      ], { gap: 0, align: "center" });
    }), { gap: 8, align: "stretch" })),
    text(tr(s, "Старт: 0  •  ★ Каждая 5-я клетка — общий ход  •  60 — финиш", "Start: 0  •  Gold spaces: everyone guesses  •  Finish: 60"), { size: "s", color: "#FFD166" }),
  ], { gap: 2, align: "center" });
}

function lobbyPublic(ctx: Ctx<State>): SceneNode {
  const s = ctx.state;
  const players = ctx.state.order.map((id, index) =>
    text(`${index % 2 === 0 ? "🔵" : "🟠"} ${ctx.state.names[id]}`, { size: "m" }),
  );
  return column([
    text(tr(s, "Объясни!", "Explain It!"), { size: "xl", weight: "bold" }),
    text(tr(s, "Командная игра в слова", "A team word game"), { size: "l", color: "#AAB6C8" }),
    spacer(8),
    text(tr(s, `Игроки: ${ctx.playerCount}/12 · минимум 4`, `Players: ${ctx.playerCount}/12 · minimum 4`), { size: "m" }),
    ...players,
    spacer(8),
    text(tr(s, "Первый игрок запускает партию с телефона.", "The first player starts the game from their phone."), { size: "m" }),
    text(tr(s, "До 60 очков · 60 секунд · последнее слово угадывают все", "60 points to win · 60 seconds · everyone can guess the last word"), { size: "s" }),
    text(tr(s, "Старт на ★ 5, 10, …, 55 — весь ход угадывают обе команды", "Start on 5, 10, …, 55: both teams guess for the whole turn"), { size: "s" }),
  ], { gap: 8, align: "center" });
}

function publicScene(ctx: Ctx<State>): SceneNode {
  const s = ctx.state;
  if (s.phase === "lobby") return lobbyPublic(ctx);
  const id = presenter(s);
  const team = id ? teamOf(s, id) : 0;
  return column([
    row([text(tr(s, "Объясни!", "Explain It!"), { size: "l", weight: "bold" }),
      ...[0, 1].map(t => text(`${teamName(s, t)}: ${s.scores[t]}`, { size: "l", weight: "bold", color: TEAM_COLORS[t] })),
    ], { gap: 28, align: "center" }),
    board(s), divider(),
    ...(s.phase === "finished" ? [text(s.message, { size: "l", weight: "bold" })] : [
      text(`${s.names[id ?? ""] ?? "—"} · ${teamName(s, team)}`, { size: "m", color: TEAM_COLORS[team] }),
      text(s.phase === "review" ? tr(s, "Проверяем слова на телефоне ведущего", "Review words on the clue giver’s phone") : s.phase === "between" ? s.message : s.phase === "last-word" ? tr(s, "Последнее слово — угадывают все", "Last word — everyone guesses") : `${s.remaining} ${tr(s, "сек", "sec")}`, { size: "l", weight: "bold" }),
      text(s.phase === "review" || s.phase === "between" ? tr(s, "Следующий ход — после подтверждения результатов", "Confirm the results before the next turn") : everyone(s) ? tr(s, "Угадывают обе команды", "Both teams can guess") : tr(s, "Угадывает команда ведущего", "Only the clue giver’s team can guess"), { size: "s", color: "#FFD166" }),
    ]),
  ], { gap: 14, align: "center" });
}

function phoneScene(ctx: Ctx<State>, playerId: string): SceneNode {
  const s = ctx.state;
  if (!s.order.includes(playerId)) return column([text(tr(s, "Вы зритель. Слова ведущего скрыты.", "You are watching. Secret words are hidden.")), scorePanel(s)]);
  const host = s.order[0] === playerId;
  if (s.phase === "lobby") return column([
    text(tr(s, "Объясни!", "Explain It!"), { size: "xl", weight: "bold" }),
    text(tr(s, `Игроков: ${ctx.playerCount}/12`, `Players: ${ctx.playerCount}/12`), { size: "l" }),
    text(tr(s, `Ты в команде «${teamName(s, teamOf(s, playerId))}»`, `Your team: ${teamName(s, teamOf(s, playerId))}`), { color: TEAM_COLORS[teamOf(s, playerId)], weight: "bold" }),
    ...(host ? [row([
      button("Русский", "language", { payload: "ru", disabled: s.language === "ru" }),
      button("English", "language", { payload: "en", disabled: s.language === "en" }),
    ], { gap: 24 }), button(tr(s, "Начать игру", "Start game"), "start", { variant: "primary", disabled: ctx.playerCount < 4 })]
      : [text(tr(s, "Ждём запуска от первого игрока.", "Waiting for the first player to start."))]),
  ], { gap: 12 });

  if (s.phase === "finished") return column([
    text(s.message, { size: "xl", weight: "bold" }), scorePanel(s),
    ...(host ? [button(tr(s, "Новая партия", "New game"), "restart", { variant: "primary", disabled: ctx.playerCount < 4 })] : []),
  ], { gap: 12 });

  const activePresenter = presenter(s);
  const activeTeam = activePresenter ? teamOf(s, activePresenter) : 0;
  const mine = activePresenter === playerId;
  if (s.phase === "review") return reviewScene(s, mine);
  if (s.phase === "between") return column([
    text(s.message, { size: "l", weight: "bold" }), scorePanel(s),
    ...(mine ? [button(tr(s, "Начать мой ход", "Start my turn"), "next", { variant: "primary" })]
      : [text(tr(s, `Следующий ведущий: ${s.names[activePresenter ?? ""] ?? "—"}`, `Next clue giver: ${s.names[activePresenter ?? ""] ?? "—"}`))]),
  ], { gap: 12 });

  if (mine) return column([
    text(tr(s, `Команда «${teamName(s, activeTeam)}»`, `Team ${teamName(s, activeTeam)}`), { color: TEAM_COLORS[activeTeam], weight: "bold" }),
    text(s.phase === "last-word" ? tr(s, "Последнее слово · угадывают все", "Last word · everyone guesses") : `${s.remaining} ${tr(s, "сек", "sec")}${s.openTurn ? tr(s, " · угадывают все", " · everyone guesses") : ""}`, { size: "l", weight: "bold" }),
    spacer(4),
    text(currentWord(s), { size: "xl", weight: "bold" }),
    text(tr(s, "Объясняй, не называя однокоренные слова.", "Give clues without saying the word or parts of it."), { size: "s", color: "#AAB6C8" }),
    ...(everyone(s) ? [0, 1].map(team => button(tr(s, `${teamName(s, team)} угадали · +1`, `${teamName(s, team)} guessed · +1`), "award", { variant: "primary", payload: { word: s.wordIndex, team, phase: s.phase } }))
      : [button(tr(s, "Угадано · +1", "Correct · +1"), "correct", { variant: "primary", payload: s.wordIndex })]),
    spacer(64),
    button(s.phase === "last-word" ? tr(s, "Никто не угадал · завершить ход", "Nobody guessed · end turn") : tr(s, "Пропустить", "Skip"), s.phase === "last-word" ? "unanswered" : "skip", { variant: "ghost", payload: s.wordIndex }),
  ], { gap: 12, align: "center" });

  const sameTeam = teamOf(s, playerId) === activeTeam;
  return column([
    text(tr(s, `Команда «${teamName(s, teamOf(s, playerId))}»`, `Team ${teamName(s, teamOf(s, playerId))}`), { color: TEAM_COLORS[teamOf(s, playerId)], weight: "bold" }),
    text(s.phase === "last-word" ? tr(s, "Последнее слово!", "Last word!") : `${s.remaining} ${tr(s, "сек", "sec")}`, { size: "xl", weight: "bold" }),
    text(everyone(s) ? tr(s, "Угадывают все! Отвечай вслух — ведущий отметит команду.", "Everyone can guess! Answer aloud; the clue giver awards the point.") : sameTeam ? tr(s, "Слушай ведущего и угадывай слово вслух!", "Listen to the clues and guess aloud!") : tr(s, "Сейчас играет другая команда.", "It is the other team’s turn."), { size: "l" }),
    text(tr(s, "Слово скрыто на телефоне ведущего.", "The secret word is on the clue giver’s phone."), { size: "s", color: "#AAB6C8" }),
  ], { gap: 12, align: "center" });
}

export const game: Game<State> = {
  id: "explain-it",
  title: "Объясни! / Explain It!",
  description: "Командная игра: объясняй слова, а телевизор ведёт время и счёт.",
  icon: "💬",
  minPlayers: 4,
  maxPlayers: 12,

  setup: () => ({
    phase: "lobby", language: "ru", order: [], names: {}, teams: {}, scores: [0, 0], teamTurns: [0, 0],
    presenterIndex: 0, wordDeck: [...WORDS], wordIndex: 0, remaining: TURN_SECONDS, remainingMs: TURN_SECONDS * 1000, timerId: null,
    correctThisTurn: 0, skippedThisTurn: 0, message: "Соберите две команды.", openTurn: false, turnWords: [],
  }),

  onJoin(ctx, player: PlayerInfo) {
    const s = ctx.state;
    if (s.phase !== "lobby" || s.order.includes(player.id) || s.order.length >= game.maxPlayers) return;
    s.order.push(player.id);
    s.names[player.id] = player.name;
    assignTeams(s);
  },

  onLeave(ctx, playerId) {
    const s = ctx.state;
    if (!s.order.includes(playerId)) return;
    if (s.phase !== "lobby") {
      cancelTimer(ctx);
      s.phase = "lobby";
      s.message = tr(s, "Игрок вышел. Соберите команды и начните новую партию.", "A player left. Gather your teams and start a new game.");
    }
    s.order = s.order.filter((id) => id !== playerId);
    delete s.names[playerId];
    delete s.teams[playerId];
    assignTeams(s);
  },

  tick(ctx, dtMs) {
    const s = ctx.state;
    if (s.phase !== "playing" || !Number.isFinite(dtMs) || dtMs <= 0) return;
    s.remainingMs = Math.max(0, s.remainingMs - dtMs);
    s.remaining = Math.ceil(s.remainingMs / 1000);
    if (s.remainingMs === 0) {
      cancelTimer(ctx);
      s.phase = "last-word";
    }
  },

  onAction(ctx, action: PlayerAction) {
    const s = ctx.state;
    if (action.type === "language" && s.phase === "lobby" && (action.payload === "ru" || action.payload === "en")) {
      s.language = action.payload;
      s.wordDeck = action.payload === "en" ? [...ENGLISH_WORDS] : [...WORDS];
      s.message = tr(s, "Соберите две команды.", "Gather two teams.");
      return;
    }
    if (!ctx.playerIds.includes(action.playerId)) return;
    const host = s.order[0] === action.playerId;
    if (action.type === "start" && s.phase === "lobby" && host && s.order.length >= game.minPlayers) {
      startGame(ctx); return;
    }
    if (action.type === "restart" && s.phase === "finished" && host && ctx.playerCount >= game.minPlayers) {
      s.order = ctx.playerIds.slice(0, game.maxPlayers);
      for (const p of ctx.players) s.names[p.id] = p.name;
      startGame(ctx); return;
    }
    const activePresenter = presenter(s);
    if (s.phase === "review" && action.playerId === activePresenter) {
      if (action.type === "confirm-results" && action.payload === s.wordIndex) { finishTurn(ctx); return; }
      if (action.type === "correct-result") {
        const p = action.payload as { id?: number; team?: unknown } | null;
        if (!p || (p.team !== null && p.team !== 0 && p.team !== 1)) return;
        const word = s.turnWords.find(w => w.id === p.id);
        if (!word || (!word.open && p.team !== null && p.team !== teamOf(s, activePresenter))) return;
        if (word.team !== null) s.scores[word.team] -= 1;
        word.team = p.team;
        if (word.team !== null) s.scores[word.team] += 1;
        s.correctThisTurn = s.turnWords.filter(w => w.team !== null).length;
        s.skippedThisTurn = s.turnWords.length - s.correctThisTurn;
      }
      return;
    }
    if (action.type === "next" && s.phase === "between" && action.playerId === activePresenter) {
      beginTurn(ctx); return;
    }
    if ((s.phase !== "playing" && s.phase !== "last-word") || action.playerId !== activePresenter) return;
    if (action.type === "award" && everyone(s)) {
      const payload = action.payload as { word?: unknown; team?: unknown; phase?: unknown } | null;
      if (!payload || payload.word !== s.wordIndex || payload.phase !== s.phase || (payload.team !== 0 && payload.team !== 1)) return;
      recordWord(s, payload.team);
      s.scores[payload.team] += 1;
      s.correctThisTurn += 1;
      if (s.phase === "last-word") reviewTurn(ctx);
      else s.wordIndex += 1;
      return;
    }
    if (action.payload !== s.wordIndex) return;
    if (s.phase === "last-word") {
      if (action.type === "unanswered") { recordWord(s, null); s.skippedThisTurn += 1; reviewTurn(ctx); }
      return;
    }
    const team = teamOf(s, action.playerId);
    if (action.type === "correct" && !s.openTurn) {
      recordWord(s, team);
      s.scores[team] += 1;
      s.correctThisTurn += 1;
      s.wordIndex += 1;
    } else if (action.type === "skip") {
      recordWord(s, null);
      s.skippedThisTurn += 1;
      s.wordIndex += 1;
    }
  },

  render(ctx) {
    const players = Object.fromEntries(ctx.playerIds.map((id) => [id, { ...phoneScene(ctx, id), key: `language:${ctx.state.language}` }]));
    return { lobby: ctx.state.phase === "lobby", public: publicScene(ctx), players };
  },
};
