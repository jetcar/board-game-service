import type { Ctx, Game, PlayerAction, PlayerInfo, RenderResult, SceneNode } from "../../sdk/types.js";
import { button, column, divider, row, spacer, text } from "../../sdk/scene.js";
import {
  ALL_ROLES,
  ROLE_INFO,
  aliveIds,
  blockOptionsFor,
  canPlayerBlock,
  canPlayerChallengeAction,
  canPlayerChallengeBlock,
  createInitialState,
  currentTurnId,
  ensurePlayer,
  handleBlock,
  handleChallenge,
  handleExchangeConfirm,
  handleExchangePick,
  handleLoseCard,
  handlePass,
  isAlive,
  playerName,
  roleName,
  startActionWithTarget,
  startGame,
  tr,
  type ActionKind,
  type Role,
  type State,
} from "./rules.js";

const ACTION_KINDS: ActionKind[] = [
  "income",
  "aid",
  "tax",
  "assassinate",
  "steal",
  "exchange",
  "coup",
];

function isActionKind(v: unknown): v is ActionKind {
  return typeof v === "string" && ACTION_KINDS.includes(v as ActionKind);
}

function isRole(v: unknown): v is Role {
  return typeof v === "string" && ALL_ROLES.includes(v as Role);
}

function renderTvPlayerCard(ctx: Ctx<State>, id: string): SceneNode {
  const s = ctx.state;
  const p = s.players[id];
  const name = playerName(ctx, id);
  const alive = isAlive(s, id);
  const isTurn = s.phase !== "finished" && currentTurnId(s) === id;

  const badge = !alive
    ? tr(s, " [ВЫБЫЛ]", " [OUT]")
    : isTurn
      ? tr(s, " [ХОДИТ]", " [TURN]")
      : "";
  const headerColor = !alive ? "#f87171" : isTurn ? "#fbbf24" : "#f8fafc";

  const cardLabels: SceneNode[] = [];
  for (let i = 0; i < (p?.hand.length ?? 0); i++) {
    cardLabels.push(text("🂠", { size: "m", color: "#a5b4fc", weight: "bold" }));
  }
  for (const lostRole of p?.lost ?? []) {
    cardLabels.push(text(`✕ ${roleName(s, lostRole)}`, { size: "s", color: "#f87171" }));
  }

  return column(
    [
      text(`${name}${badge}`, { size: "m", weight: "bold", color: headerColor }),
      text(`${p?.coins ?? 0} 🪙`, { size: "s", color: "#fcd34d", weight: "bold" }),
      row(cardLabels, { gap: 8 }),
    ],
    { gap: 4 },
  );
}

function renderPhoneSecretCards(s: State, pid: string): SceneNode {
  const p = s.players[pid];
  if (!p) return text("—", { size: "s" });

  const hideBtn = button(
    p.hideCards ? tr(s, "👁 Показать карты", "👁 Show cards") : tr(s, "🙈 Скрыть карты", "🙈 Hide cards"),
    "toggle_peek",
    { variant: "ghost" },
  );

  if (p.hand.length === 0) {
    return column(
      [
        text(tr(s, "Вы выбыли из партии", "You are eliminated"), { size: "m", weight: "bold", color: "#f87171" }),
        text(
          `${tr(s, "Потеряны:", "Lost:")} ${p.lost.map((r) => roleName(s, r)).join(", ")}`,
          { size: "s", color: "#94a3b8" },
        ),
      ],
      { gap: 6 },
    );
  }

  const cardNodes: SceneNode[] = p.hand.map((role, idx) => {
    if (p.hideCards) {
      return text(`🂠 ${tr(s, "Скрыто", "Hidden")} #${idx + 1}`, { size: "m", color: "#94a3b8" });
    }
    const info = ROLE_INFO[role];
    return column(
      [
        text(tr(s, info.ru, info.en), { size: "m", weight: "bold", color: "#e2e8f0" }),
        text(tr(s, info.descRu, info.descEn), { size: "s", color: "#94a3b8" }),
      ],
      { gap: 2 },
    );
  });

  const lostNote =
    p.lost.length > 0
      ? [
          text(
            `${tr(s, "Сброшены:", "Lost:")} ${p.lost.map((r) => roleName(s, r)).join(", ")}`,
            { size: "s", color: "#f87171" },
          ),
        ]
      : [];

  return column(
    [
      row([text(tr(s, "Тайные карты:", "Secret cards:"), { size: "s", color: "#94a3b8" }), hideBtn], {
        gap: 8,
        align: "center",
      }),
      row(cardNodes, { gap: 12 }),
      ...lostNote,
    ],
    { gap: 6 },
  );
}

function renderPhoneControls(ctx: Ctx<State>, pid: string): SceneNode {
  const s = ctx.state;
  const p = s.players[pid];
  if (!p) return text("...", { size: "s" });

  if (s.phase === "finished") {
    const wName = s.winnerId ? playerName(ctx, s.winnerId) : "—";
    return column(
      [
        text(
          s.winnerId === pid
            ? tr(s, "🏆 Вы победили!", "🏆 You won!")
            : tr(s, `🏆 Победитель: ${wName}`, `🏆 Winner: ${wName}`),
          { size: "l", weight: "bold", color: "#fbbf24" },
        ),
        button(tr(s, "Сыграть ещё раз", "Play Again"), "restart", { variant: "primary" }),
      ],
      { gap: 10 },
    );
  }

  if (!isAlive(s, pid)) {
    return text(tr(s, "Наблюдайте за партией на ТВ.", "Watch the rest of the match on TV."), {
      size: "s",
      color: "#94a3b8",
    });
  }

  if (s.phase === "loseInfluence") {
    const victimId = s.lossQueue[0]?.playerId;
    if (victimId === pid) {
      return column(
        [
          text(
            tr(s, "Вы потеряли влияние! Выберите карту для сброса:", "You lost influence! Choose a card to reveal:"),
            { size: "m", weight: "bold", color: "#f87171" },
          ),
          row(
            p.hand.map((role, idx) =>
              button(
                `${tr(s, "Сбросить:", "Reveal:")} ${roleName(s, role)}`,
                "lose_card",
                { payload: idx, variant: "danger" },
              ),
            ),
            { gap: 8 },
          ),
        ],
        { gap: 8 },
      );
    }
    const vName = victimId ? playerName(ctx, victimId) : "—";
    return text(tr(s, `${vName} выбирает карту для сброса...`, `${vName} is choosing a card to lose...`), {
      size: "s",
      color: "#94a3b8",
    });
  }

  if (s.phase === "exchange") {
    if (s.pending?.actorId === pid) {
      const picked = s.exchangePickedIndices;
      const cards = s.exchangePool.map((role, idx) => {
        const isPicked = picked.includes(idx);
        return button(
          `${isPicked ? "✓ " : ""}${roleName(s, role)}`,
          "exchange_pick",
          { payload: idx, variant: isPicked ? "primary" : "ghost" },
        );
      });
      return column(
        [
          text(
            tr(
              s,
              `Выберите ${s.exchangeKeepCount} карт(ы), которые останутся у вас:`,
              `Pick ${s.exchangeKeepCount} card(s) to keep:`,
            ),
            { size: "m", weight: "bold" },
          ),
          row(cards, { gap: 8 }),
          button(
            tr(
              s,
              `Подтвердить (${picked.length}/${s.exchangeKeepCount})`,
              `Confirm (${picked.length}/${s.exchangeKeepCount})`,
            ),
            "exchange_confirm",
            { disabled: picked.length !== s.exchangeKeepCount, variant: "primary" },
          ),
        ],
        { gap: 8 },
      );
    }
    return text(
      tr(s, `${playerName(ctx, s.pending?.actorId ?? "")} меняет карты...`, `${playerName(ctx, s.pending?.actorId ?? "")} is exchanging cards...`),
      { size: "s", color: "#94a3b8" },
    );
  }

  if (s.phase === "reaction" && s.pending) {
    if (s.pending.actorId === pid) {
      return text(tr(s, "Ожидаем реакцию других игроков...", "Waiting for other players' responses..."), {
        size: "s",
        color: "#94a3b8",
      });
    }
    const alreadyPassed = s.pending.passedIds.includes(pid);
    if (alreadyPassed) {
      return text(tr(s, "Вы пропустили. Ждём остальных...", "You passed. Waiting for others..."), {
        size: "s",
        color: "#94a3b8",
      });
    }
    const buttons: SceneNode[] = [
      button(tr(s, "✓ Пропустить", "✓ Pass"), "pass", { variant: "primary" }),
    ];
    if (canPlayerChallengeAction(s, pid)) {
      buttons.push(button(tr(s, "⚡ Не верю!", "⚡ Challenge!"), "challenge", { variant: "danger" }));
    }
    if (canPlayerBlock(s, pid)) {
      for (const bRole of blockOptionsFor(s.pending.kind)) {
        buttons.push(
          button(
            tr(s, `🛡 Блок (${ROLE_INFO[bRole].ru})`, `🛡 Block (${ROLE_INFO[bRole].en})`),
            "block",
            { payload: bRole, variant: "ghost" },
          ),
        );
      }
    }
    return column(
      [
        text(tr(s, s.banner.ru, s.banner.en), { size: "m", weight: "bold", color: "#fbbf24" }),
        row(buttons, { gap: 8 }),
      ],
      { gap: 8 },
    );
  }

  if (s.phase === "blockReaction" && s.pending) {
    if (s.pending.blockerId === pid) {
      return text(tr(s, "Вы поставили блок. Ждём реакцию...", "You blocked. Waiting for responses..."), {
        size: "s",
        color: "#94a3b8",
      });
    }
    const alreadyPassed = s.pending.blockPassedIds?.includes(pid);
    if (alreadyPassed) {
      return text(tr(s, "Вы пропустили. Ждём остальных...", "You passed. Waiting for others..."), {
        size: "s",
        color: "#94a3b8",
      });
    }
    return column(
      [
        text(tr(s, s.banner.ru, s.banner.en), { size: "m", weight: "bold", color: "#fbbf24" }),
        row(
          [
            button(tr(s, "✓ Пропустить", "✓ Pass"), "pass", { variant: "primary" }),
            button(tr(s, "⚡ Не верю!", "⚡ Challenge!"), "challenge", { variant: "danger" }),
          ],
          { gap: 8 },
        ),
      ],
      { gap: 8 },
    );
  }

  if (s.phase === "chooseTarget" && currentTurnId(s) === pid) {
    const targets = aliveIds(s).filter((id) => id !== pid);
    return column(
      [
        text(tr(s, "Выберите цель:", "Choose a target:"), { size: "m", weight: "bold" }),
        ...targets.map((tid) => {
          const tp = s.players[tid];
          return button(
            `${playerName(ctx, tid)} • ${tp.coins} 🪙 • ${tp.hand.length} 🃏`,
            "target",
            { payload: tid, variant: "danger" },
          );
        }),
        button(tr(s, "← Назад", "← Back"), "cancel_target", { variant: "ghost" }),
      ],
      { gap: 8 },
    );
  }

  // Turn phase
  if (currentTurnId(s) !== pid) {
    const actor = playerName(ctx, currentTurnId(s));
    return text(tr(s, `Сейчас ходит ${actor}...`, `${actor} is taking their turn...`), {
      size: "s",
      color: "#94a3b8",
    });
  }

  const mustCoup = p.coins >= 10;
  return column(
    [
      text(
        mustCoup
          ? tr(s, "У вас 10+ 🪙 — обязателен Переворот!", "You have 10+ 🪙 — Coup is mandatory!")
          : tr(s, "Ваш ход! Выберите действие (можно блефовать):", "Your turn! Pick an action (bluffing allowed):"),
        { size: "m", weight: "bold", color: mustCoup ? "#f87171" : "#f8fafc" },
      ),
      row(
        [
          button(tr(s, "Доход (+1 🪙)", "Income (+1 🪙)"), "act", {
            payload: "income",
            disabled: mustCoup,
            variant: "ghost",
          }),
          button(tr(s, "Помощь (+2 🪙)", "Foreign Aid (+2 🪙)"), "act", {
            payload: "aid",
            disabled: mustCoup,
            variant: "ghost",
          }),
        ],
        { gap: 8 },
      ),
      row(
        [
          button(tr(s, "Налог +3 (Герцог)", "Tax +3 (Duke)"), "act", {
            payload: "tax",
            disabled: mustCoup,
            variant: "primary",
          }),
          button(tr(s, "Убийство -3 (Убийца)", "Assassinate -3 (Assassin)"), "act", {
            payload: "assassinate",
            disabled: mustCoup || p.coins < 3,
            variant: "danger",
          }),
        ],
        { gap: 8 },
      ),
      row(
        [
          button(tr(s, "Кража +2 (Капитан)", "Steal +2 (Captain)"), "act", {
            payload: "steal",
            disabled: mustCoup,
            variant: "primary",
          }),
          button(tr(s, "Обмен 2🃏 (Посол)", "Exchange 2🃏 (Ambassador)"), "act", {
            payload: "exchange",
            disabled: mustCoup,
            variant: "primary",
          }),
        ],
        { gap: 8 },
      ),
      button(tr(s, "Переворот (-7 🪙)", "Coup (-7 🪙)"), "act", {
        payload: "coup",
        disabled: p.coins < 7,
        variant: "danger",
      }),
    ],
    { gap: 8 },
  );
}

export const game: Game<State> = {
  id: "coup",
  title: "Переворот",
  description: "Блеф, тайные роли и дворцовые интриги. Останься последним влиятельным игроком.",
  icon: "👑",
  minPlayers: 2,
  maxPlayers: 6,

  setup(): State {
    return createInitialState();
  },

  onJoin(ctx, player: PlayerInfo) {
    ensurePlayer(ctx.state, player.id);
  },

  onAction(ctx, action: PlayerAction) {
    const s = ctx.state;

    if (action.type === "language" && (action.payload === "ru" || action.payload === "en")) {
      s.language = action.payload;
      return;
    }

    if (!ctx.playerIds.includes(action.playerId)) return;

    if (s.phase === "lobby") {
      if (action.type === "start" && ctx.playerIds.length >= 2) {
        startGame(ctx);
      }
      return;
    }

    if (s.phase === "finished") {
      if (action.type === "restart" && ctx.playerIds.length >= 2) {
        startGame(ctx);
      }
      return;
    }

    if (action.type === "toggle_peek") {
      const p = s.players[action.playerId];
      if (p) p.hideCards = !p.hideCards;
      return;
    }

    if (!isAlive(s, action.playerId)) return;

    if (s.phase === "turn") {
      if (action.playerId !== currentTurnId(s)) return;
      if (action.type !== "act" || !isActionKind(action.payload)) return;

      const kind = action.payload;
      const actor = s.players[action.playerId];
      if (!actor) return;
      if (actor.coins >= 10 && kind !== "coup") return;
      if (kind === "coup" && actor.coins < 7) return;
      if (kind === "assassinate" && actor.coins < 3) return;

      if (kind === "coup" || kind === "assassinate" || kind === "steal") {
        const targets = aliveIds(s).filter((id) => id !== action.playerId);
        if (targets.length === 1) {
          startActionWithTarget(ctx, action.playerId, kind, targets[0]);
        } else if (targets.length > 1) {
          s.pendingActionKind = kind;
          s.phase = "chooseTarget";
        }
        return;
      }

      startActionWithTarget(ctx, action.playerId, kind, null);
      return;
    }

    if (s.phase === "chooseTarget") {
      if (action.playerId !== currentTurnId(s)) return;
      if (action.type === "cancel_target") {
        s.pendingActionKind = null;
        s.phase = "turn";
        return;
      }
      if (
        action.type === "target" &&
        typeof action.payload === "string" &&
        action.payload !== action.playerId &&
        isAlive(s, action.payload) &&
        s.pendingActionKind
      ) {
        const kind = s.pendingActionKind;
        s.pendingActionKind = null;
        startActionWithTarget(ctx, action.playerId, kind, action.payload);
      }
      return;
    }

    if (s.phase === "reaction" || s.phase === "blockReaction") {
      if (action.type === "pass") {
        handlePass(ctx, action.playerId);
        return;
      }
      if (action.type === "challenge") {
        handleChallenge(ctx, action.playerId);
        return;
      }
      if (action.type === "block" && isRole(action.payload)) {
        handleBlock(ctx, action.playerId, action.payload);
        return;
      }
    }

    if (s.phase === "loseInfluence" && action.type === "lose_card" && typeof action.payload === "number") {
      handleLoseCard(ctx, action.playerId, action.payload);
      return;
    }

    if (s.phase === "exchange") {
      if (action.type === "exchange_pick" && typeof action.payload === "number") {
        handleExchangePick(ctx, action.playerId, action.payload);
        return;
      }
      if (action.type === "exchange_confirm") {
        handleExchangeConfirm(ctx, action.playerId);
      }
    }
  },

  render(ctx): RenderResult {
    const s = ctx.state;
    const players: Record<string, SceneNode> = {};

    if (s.phase === "lobby") {
      const canStart = ctx.playerIds.length >= 2;
      const langRow = row(
        [
          button("Русский", "language", {
            payload: "ru",
            variant: s.language === "ru" ? "primary" : "ghost",
            key: `language:${s.language}`,
          }),
          button("English", "language", {
            payload: "en",
            variant: s.language === "en" ? "primary" : "ghost",
            key: `language:${s.language}:en`,
          }),
        ],
        { gap: 8, key: `language:${s.language}` },
      );

      for (const pid of ctx.playerIds) {
        players[pid] = column(
          [
            text(tr(s, "👑 Переворот", "👑 Coup"), { size: "l", weight: "bold" }),
            text(
              tr(
                s,
                `Игроков в комнате: ${ctx.playerIds.length}/6`,
                `Players in room: ${ctx.playerIds.length}/6`,
              ),
              { size: "m", color: "#94a3b8" },
            ),
            langRow,
            button(tr(s, "Начать игру", "Start Game"), "start", {
              disabled: !canStart,
              variant: "primary",
            }),
          ],
          { gap: 12 },
        );
      }

      return {
        lobby: true,
        public: column(
          [
            text(tr(s, "👑 ПЕРЕВОРОТ", "👑 COUP: COURT INTRIGUE"), { size: "xl", weight: "bold" }),
            text(
              tr(
                s,
                "Блеф и тайные роли. Каждый получает 2 карты влияния и 2 монеты.",
                "Bluff & hidden roles. Each player starts with 2 influence cards and 2 coins.",
              ),
              { size: "m", color: "#94a3b8" },
            ),
            spacer(8),
            text(
              `${tr(s, "Игроки:", "Players:")} ${ctx.players.map((p) => p.name).join(", ") || "—"}`,
              { size: "m" },
            ),
            langRow,
            button(tr(s, "Начать игру", "Start Game"), "start", {
              disabled: !canStart,
              variant: "primary",
            }),
          ],
          { gap: 12 },
        ),
        players,
      };
    }

    for (const pid of ctx.playerIds) {
      const p = s.players[pid];
      players[pid] = column(
        [
          row(
            [
              text(playerName(ctx, pid), { size: "l", weight: "bold" }),
              text(`${p?.coins ?? 0} 🪙`, { size: "l", weight: "bold", color: "#fcd34d" }),
            ],
            { gap: 12, align: "center" },
          ),
          divider(),
          renderPhoneSecretCards(s, pid),
          divider(),
          renderPhoneControls(ctx, pid),
        ],
        { gap: 10 },
      );
    }

    const logNodes: SceneNode[] = s.logs.map((entry) =>
      text(`• ${tr(s, entry.ru, entry.en)}`, { size: "s", color: "#94a3b8" }),
    );
    const roleRefNodes: SceneNode[] = ALL_ROLES.map((r) => {
      const info = ROLE_INFO[r];
      return text(`${tr(s, info.ru, info.en)}: ${tr(s, info.descRu, info.descEn)}`, {
        size: "s",
        color: "#cbd5e1",
      });
    });

    const tvPublic = column(
      [
        row(
          [
            text(
              `${tr(s, "👑 ПЕРЕВОРОТ", "👑 COUP")} • ${tr(s, "Раунд", "Round")} ${s.round}`,
              { size: "xl", weight: "bold", color: "#fbbf24" },
            ),
            text(`${tr(s, "Казна:", "Treasury:")} ${s.treasury} 🪙`, {
              size: "m",
              weight: "bold",
              color: "#fcd34d",
            }),
            text(`${tr(s, "Колода:", "Deck:")} ${s.deck.length} 🃏`, {
              size: "m",
              weight: "bold",
              color: "#a5b4fc",
            }),
          ],
          { gap: 16, align: "center" },
        ),
        divider(),
        row(
          s.order.map((id) => renderTvPlayerCard(ctx, id)),
          { gap: 16 },
        ),
        divider(),
        text(tr(s, s.banner.ru, s.banner.en), { size: "l", weight: "bold", color: "#ffffff" }),
        ...(s.phase === "finished"
          ? [button(tr(s, "Сыграть ещё раз", "Play Again"), "restart", { variant: "primary" })]
          : []),
        divider(),
        row(
          [
            column(
              [
                text(tr(s, "Последние события:", "Recent Events:"), { size: "s", weight: "bold" }),
                ...(logNodes.length > 0 ? logNodes : [text("—", { size: "s", color: "#64748b" })]),
              ],
              { gap: 4 },
            ),
            column(
              [
                text(tr(s, "Памятка ролей:", "Role Reference:"), { size: "s", weight: "bold" }),
                ...roleRefNodes,
              ],
              { gap: 4 },
            ),
          ],
          { gap: 24 },
        ),
      ],
      { gap: 12 },
    );

    return { public: tvPublic, players };
  },
};

export default game;
