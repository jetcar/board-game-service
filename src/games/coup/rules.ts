import type { Ctx } from "../../sdk/types.js";

export type Language = "ru" | "en";
export type Role = "duke" | "assassin" | "captain" | "ambassador" | "contessa";
export type ActionKind = "income" | "aid" | "tax" | "assassinate" | "steal" | "exchange" | "coup";
export type Phase =
  | "lobby"
  | "turn"
  | "chooseTarget"
  | "reaction"
  | "blockReaction"
  | "exchange"
  | "loseInfluence"
  | "finished";

export interface PlayerState {
  hand: Role[];
  lost: Role[];
  coins: number;
  hideCards: boolean;
}

export interface PendingAction {
  actorId: string;
  kind: ActionKind;
  claimedRole: Role | null;
  targetId: string | null;
  passedIds: string[];
  blockerId?: string;
  blockRole?: Role;
  blockPassedIds?: string[];
}

export interface PendingLoss {
  playerId: string;
  reason: "challenge_failed" | "bluff_caught" | "coup" | "assassinate";
}

export interface LogEntry {
  ru: string;
  en: string;
}

export interface State {
  language: Language;
  phase: Phase;
  round: number;
  order: string[];
  turnIndex: number;
  treasury: number;
  deck: Role[];
  players: Record<string, PlayerState>;
  pending: PendingAction | null;
  pendingActionKind: ActionKind | null;
  lossQueue: PendingLoss[];
  afterLoss: "next_turn" | "check_block_or_resolve" | "resolve_action";
  exchangePool: Role[];
  exchangeKeepCount: number;
  exchangePickedIndices: number[];
  banner: LogEntry;
  logs: LogEntry[];
  winnerId: string | null;
}

export const ALL_ROLES: Role[] = ["duke", "assassin", "captain", "ambassador", "contessa"];

export const ROLE_INFO: Record<
  Role,
  { ru: string; en: string; descRu: string; descEn: string }
> = {
  duke: {
    ru: "Герцог",
    en: "Duke",
    descRu: "Налог +3 🪙 • Блок помощи",
    descEn: "Tax +3 🪙 • Block Aid",
  },
  assassin: {
    ru: "Убийца",
    en: "Assassin",
    descRu: "Убийство за 3 🪙",
    descEn: "Assassinate for 3 🪙",
  },
  captain: {
    ru: "Капитан",
    en: "Captain",
    descRu: "Кража 2 🪙 • Блок кражи",
    descEn: "Steal 2 🪙 • Block Steal",
  },
  ambassador: {
    ru: "Посол",
    en: "Ambassador",
    descRu: "Обмен 2🃏 • Блок кражи",
    descEn: "Exchange 2🃏 • Block Steal",
  },
  contessa: {
    ru: "Графиня",
    en: "Contessa",
    descRu: "Блок убийства",
    descEn: "Block Assassinate",
  },
};

export function tr(s: State, ru: string, en: string): string {
  return s.language === "en" ? en : ru;
}

export function roleName(s: State, role: Role): string {
  return s.language === "en" ? ROLE_INFO[role].en : ROLE_INFO[role].ru;
}

export function playerName(ctx: Ctx<State>, id: string): string {
  return ctx.players.find((p) => p.id === id)?.name ?? id;
}

export function isAlive(s: State, id: string): boolean {
  const p = s.players[id];
  return Boolean(p && p.hand.length > 0);
}

export function aliveIds(s: State): string[] {
  return s.order.filter((id) => isAlive(s, id));
}

export function currentTurnId(s: State): string {
  return s.order[s.turnIndex] ?? s.order[0] ?? "";
}

function shuffle<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildDeck(rng: () => number): Role[] {
  const cards: Role[] = [];
  for (const r of ALL_ROLES) {
    cards.push(r, r, r);
  }
  return shuffle(cards, rng);
}

function drawCard(s: State, rng: () => number): Role {
  if (s.deck.length === 0) {
    s.deck = buildDeck(rng);
  }
  return s.deck.pop()!;
}

function pushLog(s: State, ru: string, en: string): void {
  s.logs.unshift({ ru, en });
  if (s.logs.length > 5) s.logs.length = 5;
}

function setBanner(s: State, ru: string, en: string): void {
  s.banner = { ru, en };
}

export function createInitialState(): State {
  return {
    language: "ru",
    phase: "lobby",
    round: 1,
    order: [],
    turnIndex: 0,
    treasury: 50,
    deck: [],
    players: {},
    pending: null,
    pendingActionKind: null,
    lossQueue: [],
    afterLoss: "next_turn",
    exchangePool: [],
    exchangeKeepCount: 0,
    exchangePickedIndices: [],
    banner: {
      ru: "Ожидание игроков в лобби",
      en: "Waiting for players in lobby",
    },
    logs: [],
    winnerId: null,
  };
}

export function ensurePlayer(s: State, id: string): void {
  if (!s.players[id]) {
    s.players[id] = { hand: [], lost: [], coins: 0, hideCards: false };
  }
  if (!s.order.includes(id)) {
    s.order.push(id);
  }
}

export function startGame(ctx: Ctx<State>): void {
  const s = ctx.state;
  const activePlayers = ctx.playerIds.slice(0, 6);
  if (activePlayers.length < 2) return;

  s.order = [...activePlayers];
  s.deck = buildDeck(ctx.rng);
  s.treasury = 50 - activePlayers.length * 2;
  s.round = 1;
  s.turnIndex = 0;
  s.pending = null;
  s.pendingActionKind = null;
  s.lossQueue = [];
  s.afterLoss = "next_turn";
  s.exchangePool = [];
  s.exchangeKeepCount = 0;
  s.exchangePickedIndices = [];
  s.winnerId = null;
  s.logs = [];

  for (const id of s.order) {
    s.players[id] = {
      hand: [drawCard(s, ctx.rng), drawCard(s, ctx.rng)],
      lost: [],
      coins: 2,
      hideCards: false,
    };
  }

  s.phase = "turn";
  const first = playerName(ctx, currentTurnId(s));
  setBanner(
    s,
    `Партия началась! Ходит ${first}`,
    `Match started! ${first}'s turn`,
  );
  pushLog(s, "Карты розданы (по 2 🪙 каждому)", "Cards dealt (2 🪙 each)");
}

function takeFromTreasury(s: State, amount: number): number {
  const actual = Math.min(amount, s.treasury);
  s.treasury -= actual;
  return actual;
}

function returnToTreasury(s: State, amount: number): void {
  s.treasury += amount;
}

function checkWinner(ctx: Ctx<State>): boolean {
  const s = ctx.state;
  const alive = aliveIds(s);
  if (alive.length <= 1) {
    s.phase = "finished";
    s.winnerId = alive[0] ?? null;
    const w = s.winnerId ? playerName(ctx, s.winnerId) : "—";
    setBanner(s, `Победитель: ${w}!`, `Winner: ${w}!`);
    return true;
  }
  return false;
}

function advanceTurn(ctx: Ctx<State>): void {
  const s = ctx.state;
  if (checkWinner(ctx)) return;
  s.pending = null;
  s.pendingActionKind = null;
  s.exchangePool = [];
  s.exchangePickedIndices = [];

  const total = s.order.length;
  for (let step = 1; step <= total; step++) {
    const idx = (s.turnIndex + step) % total;
    if (idx <= s.turnIndex) s.round += 1;
    if (isAlive(s, s.order[idx])) {
      s.turnIndex = idx;
      break;
    }
  }
  s.phase = "turn";
  const actor = playerName(ctx, currentTurnId(s));
  setBanner(s, `Ходит ${actor}`, `${actor}'s turn`);
}

function queueLoss(
  ctx: Ctx<State>,
  losses: PendingLoss[],
  afterLoss: State["afterLoss"],
): void {
  const s = ctx.state;
  const valid = losses.filter((l) => isAlive(s, l.playerId));
  if (valid.length === 0) {
    continueAfterLoss(ctx, afterLoss);
    return;
  }
  s.lossQueue = valid;
  s.afterLoss = afterLoss;
  s.phase = "loseInfluence";
  const victim = playerName(ctx, valid[0].playerId);
  setBanner(
    s,
    `${victim} должен сбросить 1 карту влияния`,
    `${victim} must lose 1 influence card`,
  );
}

function continueAfterLoss(
  ctx: Ctx<State>,
  afterLoss: State["afterLoss"],
): void {
  const s = ctx.state;
  if (checkWinner(ctx)) return;

  if (afterLoss === "next_turn") {
    advanceTurn(ctx);
    return;
  }

  const pending = s.pending;
  if (!pending) {
    advanceTurn(ctx);
    return;
  }

  if (afterLoss === "check_block_or_resolve") {
    // Only reached after a failed challenge against an actor whose action can still be blocked
    if (pending.targetId && !isAlive(s, pending.targetId)) {
      advanceTurn(ctx);
      return;
    }
    if (pending.kind === "assassinate" || pending.kind === "steal") {
      pending.passedIds = [];
      s.phase = "reaction";
      const actor = playerName(ctx, pending.actorId);
      const target = playerName(ctx, pending.targetId!);
      setBanner(
        s,
        `${actor} продолжает атаку на ${target}. Можно блокировать?`,
        `${actor} presses the action on ${target}. Block?`,
      );
      return;
    }
  }

  resolvePendingAction(ctx);
}

function resolvePendingAction(ctx: Ctx<State>): void {
  const s = ctx.state;
  const pending = s.pending;
  if (!pending) {
    advanceTurn(ctx);
    return;
  }
  const actor = s.players[pending.actorId];
  const actorName = playerName(ctx, pending.actorId);
  if (!actor || !isAlive(s, pending.actorId)) {
    advanceTurn(ctx);
    return;
  }

  switch (pending.kind) {
    case "income": {
      const gained = takeFromTreasury(s, 1);
      actor.coins += gained;
      pushLog(s, `${actorName} взял Доход (+${gained} 🪙)`, `${actorName} took Income (+${gained} 🪙)`);
      advanceTurn(ctx);
      return;
    }
    case "aid": {
      const gained = takeFromTreasury(s, 2);
      actor.coins += gained;
      pushLog(
        s,
        `${actorName} получил Иностранную помощь (+${gained} 🪙)`,
        `${actorName} took Foreign Aid (+${gained} 🪙)`,
      );
      advanceTurn(ctx);
      return;
    }
    case "tax": {
      const gained = takeFromTreasury(s, 3);
      actor.coins += gained;
      pushLog(s, `${actorName} собрал Налог (+${gained} 🪙)`, `${actorName} collected Tax (+${gained} 🪙)`);
      advanceTurn(ctx);
      return;
    }
    case "steal": {
      const target = pending.targetId ? s.players[pending.targetId] : null;
      const targetName = pending.targetId ? playerName(ctx, pending.targetId) : "";
      if (target && isAlive(s, pending.targetId!)) {
        const stolen = Math.min(2, target.coins);
        target.coins -= stolen;
        actor.coins += stolen;
        pushLog(
          s,
          `${actorName} украл ${stolen} 🪙 у ${targetName}`,
          `${actorName} stole ${stolen} 🪙 from ${targetName}`,
        );
      }
      advanceTurn(ctx);
      return;
    }
    case "assassinate": {
      const targetId = pending.targetId;
      if (targetId && isAlive(s, targetId)) {
        const targetName = playerName(ctx, targetId);
        pushLog(
          s,
          `${actorName} совершил покушение на ${targetName}`,
          `${actorName} assassinated ${targetName}`,
        );
        queueLoss(ctx, [{ playerId: targetId, reason: "assassinate" }], "next_turn");
        return;
      }
      advanceTurn(ctx);
      return;
    }
    case "coup": {
      const targetId = pending.targetId;
      if (targetId && isAlive(s, targetId)) {
        const targetName = playerName(ctx, targetId);
        pushLog(
          s,
          `${actorName} устроил Переворот против ${targetName}`,
          `${actorName} launched a Coup against ${targetName}`,
        );
        queueLoss(ctx, [{ playerId: targetId, reason: "coup" }], "next_turn");
        return;
      }
      advanceTurn(ctx);
      return;
    }
    case "exchange": {
      const c1 = drawCard(s, ctx.rng);
      const c2 = drawCard(s, ctx.rng);
      s.exchangeKeepCount = actor.hand.length;
      s.exchangePool = [...actor.hand, c1, c2];
      s.exchangePickedIndices = [];
      s.phase = "exchange";
      setBanner(
        s,
        `${actorName} выбирает карты для обмена (Посол)`,
        `${actorName} is exchanging cards (Ambassador)`,
      );
      return;
    }
  }
}

export function blockOptionsFor(kind: ActionKind): Role[] {
  if (kind === "aid") return ["duke"];
  if (kind === "assassinate") return ["contessa"];
  if (kind === "steal") return ["captain", "ambassador"];
  return [];
}

export function canPlayerBlock(s: State, playerId: string): boolean {
  const pending = s.pending;
  if (!pending || s.phase !== "reaction") return false;
  if (!isAlive(s, playerId) || playerId === pending.actorId) return false;
  if (pending.kind === "aid") return true;
  if (pending.kind === "assassinate" || pending.kind === "steal") {
    return pending.targetId === playerId;
  }
  return false;
}

export function canPlayerChallengeAction(s: State, playerId: string): boolean {
  const pending = s.pending;
  if (!pending || s.phase !== "reaction") return false;
  if (!isAlive(s, playerId) || playerId === pending.actorId) return false;
  return pending.claimedRole !== null;
}

export function canPlayerChallengeBlock(s: State, playerId: string): boolean {
  const pending = s.pending;
  if (!pending || s.phase !== "blockReaction") return false;
  if (!isAlive(s, playerId) || playerId === pending.blockerId) return false;
  return true;
}

export function startActionWithTarget(
  ctx: Ctx<State>,
  actorId: string,
  kind: ActionKind,
  targetId: string | null,
): void {
  const s = ctx.state;
  const actor = s.players[actorId];
  if (!actor) return;

  if (kind === "coup") {
    if (actor.coins < 7 || !targetId || !isAlive(s, targetId)) return;
    actor.coins -= 7;
    returnToTreasury(s, 7);
    s.pending = {
      actorId,
      kind: "coup",
      claimedRole: null,
      targetId,
      passedIds: [],
    };
    resolvePendingAction(ctx);
    return;
  }

  if (kind === "income") {
    s.pending = { actorId, kind: "income", claimedRole: null, targetId: null, passedIds: [] };
    resolvePendingAction(ctx);
    return;
  }

  if (kind === "assassinate") {
    if (actor.coins < 3 || !targetId || !isAlive(s, targetId)) return;
    actor.coins -= 3;
    returnToTreasury(s, 3);
  }

  const roleMap: Partial<Record<ActionKind, Role>> = {
    tax: "duke",
    assassinate: "assassin",
    steal: "captain",
    exchange: "ambassador",
  };
  const claimedRole = roleMap[kind] ?? null;

  s.pending = {
    actorId,
    kind,
    claimedRole,
    targetId,
    passedIds: [],
  };
  s.phase = "reaction";

  const actorName = playerName(ctx, actorId);
  const targetTextRu = targetId ? ` → ${playerName(ctx, targetId)}` : "";
  const targetTextEn = targetId ? ` → ${playerName(ctx, targetId)}` : "";
  const actionLabels: Record<ActionKind, { ru: string; en: string }> = {
    income: { ru: "Доход (+1 🪙)", en: "Income (+1 🪙)" },
    aid: { ru: "Иностранную помощь (+2 🪙)", en: "Foreign Aid (+2 🪙)" },
    tax: { ru: "Налог (+3 🪙) как Герцог", en: "Tax (+3 🪙) as Duke" },
    assassinate: { ru: "Убийство (-3 🪙) как Убийца", en: "Assassinate (-3 🪙) as Assassin" },
    steal: { ru: "Кражу (+2 🪙) как Капитан", en: "Steal (+2 🪙) as Captain" },
    exchange: { ru: "Обмен карт как Посол", en: "Exchange as Ambassador" },
    coup: { ru: "Переворот (-7 🪙)", en: "Coup (-7 🪙)" },
  };
  setBanner(
    s,
    `${actorName} заявляет: ${actionLabels[kind].ru}${targetTextRu}`,
    `${actorName} declares: ${actionLabels[kind].en}${targetTextEn}`,
  );
}

export function handlePass(ctx: Ctx<State>, playerId: string): void {
  const s = ctx.state;
  const pending = s.pending;
  if (!pending || !isAlive(s, playerId)) return;

  if (s.phase === "reaction") {
    if (playerId === pending.actorId) return;
    if (!pending.passedIds.includes(playerId)) pending.passedIds.push(playerId);

    const needed = aliveIds(s).filter((id) => id !== pending.actorId);
    if (needed.every((id) => pending.passedIds.includes(id))) {
      resolvePendingAction(ctx);
    }
    return;
  }

  if (s.phase === "blockReaction") {
    if (playerId === pending.blockerId) return;
    if (!pending.blockPassedIds) pending.blockPassedIds = [];
    if (!pending.blockPassedIds.includes(playerId)) pending.blockPassedIds.push(playerId);

    const needed = aliveIds(s).filter((id) => id !== pending.blockerId);
    if (needed.every((id) => pending.blockPassedIds!.includes(id))) {
      const blockerName = playerName(ctx, pending.blockerId!);
      const bRole = pending.blockRole!;
      pushLog(
        s,
        `${blockerName} заблокировал действие (${ROLE_INFO[bRole].ru})`,
        `${blockerName} blocked the action (${ROLE_INFO[bRole].en})`,
      );
      advanceTurn(ctx);
    }
  }
}

export function handleChallenge(ctx: Ctx<State>, challengerId: string): void {
  const s = ctx.state;
  const pending = s.pending;
  if (!pending || !isAlive(s, challengerId)) return;

  if (s.phase === "reaction" && canPlayerChallengeAction(s, challengerId)) {
    const claimed = pending.claimedRole!;
    const actor = s.players[pending.actorId];
    const actorName = playerName(ctx, pending.actorId);
    const challName = playerName(ctx, challengerId);
    const idx = actor.hand.indexOf(claimed);

    if (idx !== -1) {
      // Actor had the card! Swap it and challenger loses influence.
      actor.hand.splice(idx, 1);
      s.deck.push(claimed);
      s.deck = shuffle(s.deck, ctx.rng);
      actor.hand.push(drawCard(s, ctx.rng));

      pushLog(
        s,
        `${challName} не поверил ${actorName} и проиграл проверку (${ROLE_INFO[claimed].ru})`,
        `${challName} challenged ${actorName} and lost (${ROLE_INFO[claimed].en})`,
      );
      const canStillBeBlocked = pending.kind === "assassinate" || pending.kind === "steal";
      queueLoss(
        ctx,
        [{ playerId: challengerId, reason: "challenge_failed" }],
        canStillBeBlocked ? "check_block_or_resolve" : "resolve_action",
      );
    } else {
      // Actor bluffed! Actor loses influence and action fails.
      pushLog(
        s,
        `${challName} поймал ${actorName} на блефе!`,
        `${challName} caught ${actorName} bluffing!`,
      );
      queueLoss(ctx, [{ playerId: pending.actorId, reason: "bluff_caught" }], "next_turn");
    }
    return;
  }

  if (s.phase === "blockReaction" && canPlayerChallengeBlock(s, challengerId)) {
    const blockerId = pending.blockerId!;
    const blockRole = pending.blockRole!;
    const blocker = s.players[blockerId];
    const blockerName = playerName(ctx, blockerId);
    const challName = playerName(ctx, challengerId);
    const idx = blocker.hand.indexOf(blockRole);

    if (idx !== -1) {
      // Blocker actually had the block role! Challenger loses influence, block succeeds.
      blocker.hand.splice(idx, 1);
      s.deck.push(blockRole);
      s.deck = shuffle(s.deck, ctx.rng);
      blocker.hand.push(drawCard(s, ctx.rng));

      pushLog(
        s,
        `${challName} не поверил блоку ${blockerName} и проиграл (${ROLE_INFO[blockRole].ru})`,
        `${challName} challenged ${blockerName}'s block and lost (${ROLE_INFO[blockRole].en})`,
      );
      queueLoss(ctx, [{ playerId: challengerId, reason: "challenge_failed" }], "next_turn");
    } else {
      // Blocker bluffed the block! Blocker loses 1 card for bluffing, AND action resolves!
      pushLog(
        s,
        `${challName} поймал ${blockerName} на блефе блока!`,
        `${challName} caught ${blockerName}'s bluff block!`,
      );
      queueLoss(ctx, [{ playerId: blockerId, reason: "bluff_caught" }], "resolve_action");
    }
  }
}

export function handleBlock(ctx: Ctx<State>, blockerId: string, role: Role): void {
  const s = ctx.state;
  const pending = s.pending;
  if (!pending || !canPlayerBlock(s, blockerId)) return;
  if (!blockOptionsFor(pending.kind).includes(role)) return;

  pending.blockerId = blockerId;
  pending.blockRole = role;
  pending.blockPassedIds = [];
  s.phase = "blockReaction";

  const blockerName = playerName(ctx, blockerId);
  setBanner(
    s,
    `${blockerName} блокирует картой ${ROLE_INFO[role].ru}! Пропустить или «Не верю»?`,
    `${blockerName} blocks with ${ROLE_INFO[role].en}! Pass or Challenge?`,
  );
}

export function handleLoseCard(ctx: Ctx<State>, playerId: string, cardIndex: number): void {
  const s = ctx.state;
  if (s.phase !== "loseInfluence") return;
  const currentLoss = s.lossQueue[0];
  if (!currentLoss || currentLoss.playerId !== playerId) return;

  const p = s.players[playerId];
  if (!p || cardIndex < 0 || cardIndex >= p.hand.length) return;

  const [removed] = p.hand.splice(cardIndex, 1);
  p.lost.push(removed);
  const name = playerName(ctx, playerId);
  pushLog(
    s,
    `${name} потерял карту: ${ROLE_INFO[removed].ru}`,
    `${name} lost influence: ${ROLE_INFO[removed].en}`,
  );

  s.lossQueue.shift();
  if (s.lossQueue.length > 0) {
    const nextVictim = playerName(ctx, s.lossQueue[0].playerId);
    setBanner(
      s,
      `${nextVictim} должен сбросить 1 карту влияния`,
      `${nextVictim} must lose 1 influence card`,
    );
    return;
  }

  continueAfterLoss(ctx, s.afterLoss);
}

export function handleExchangePick(ctx: Ctx<State>, playerId: string, poolIndex: number): void {
  const s = ctx.state;
  if (s.phase !== "exchange" || s.pending?.actorId !== playerId) return;
  if (poolIndex < 0 || poolIndex >= s.exchangePool.length) return;

  const existing = s.exchangePickedIndices.indexOf(poolIndex);
  if (existing !== -1) {
    s.exchangePickedIndices.splice(existing, 1);
  } else if (s.exchangePickedIndices.length < s.exchangeKeepCount) {
    s.exchangePickedIndices.push(poolIndex);
  }
}

export function handleExchangeConfirm(ctx: Ctx<State>, playerId: string): void {
  const s = ctx.state;
  if (s.phase !== "exchange" || s.pending?.actorId !== playerId) return;
  if (s.exchangePickedIndices.length !== s.exchangeKeepCount) return;

  const actor = s.players[playerId];
  const kept: Role[] = [];
  const returned: Role[] = [];
  s.exchangePool.forEach((role, idx) => {
    if (s.exchangePickedIndices.includes(idx)) kept.push(role);
    else returned.push(role);
  });

  actor.hand = kept;
  s.deck.push(...returned);
  s.deck = shuffle(s.deck, ctx.rng);

  const actorName = playerName(ctx, playerId);
  pushLog(s, `${actorName} завершил обмен карт`, `${actorName} finished exchanging cards`);
  advanceTurn(ctx);
}
