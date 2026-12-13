(() => {
  var __defProp = Object.defineProperty;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

  // src/sdk/scene.ts
  function column(children = [], opts = {}) {
    return { kind: "column", children, ...opts };
  }
  function row(children = [], opts = {}) {
    return { kind: "row", children, ...opts };
  }
  function text(text2, opts = {}) {
    return { kind: "text", text: text2, ...opts };
  }
  function button(label, action, opts = {}) {
    return { kind: "button", label, action, ...opts };
  }
  function spacer(size = 16) {
    return { kind: "spacer", size };
  }
  function divider() {
    return { kind: "divider" };
  }

  // src/games/coup/rules.ts
  var ALL_ROLES = ["duke", "assassin", "captain", "ambassador", "contessa"];
  var ROLE_INFO = {
    duke: {
      ru: "\u0413\u0435\u0440\u0446\u043E\u0433",
      en: "Duke",
      descRu: "\u041D\u0430\u043B\u043E\u0433 +3 \u{1FA99} \u2022 \u0411\u043B\u043E\u043A \u043F\u043E\u043C\u043E\u0449\u0438",
      descEn: "Tax +3 \u{1FA99} \u2022 Block Aid"
    },
    assassin: {
      ru: "\u0423\u0431\u0438\u0439\u0446\u0430",
      en: "Assassin",
      descRu: "\u0423\u0431\u0438\u0439\u0441\u0442\u0432\u043E \u0437\u0430 3 \u{1FA99}",
      descEn: "Assassinate for 3 \u{1FA99}"
    },
    captain: {
      ru: "\u041A\u0430\u043F\u0438\u0442\u0430\u043D",
      en: "Captain",
      descRu: "\u041A\u0440\u0430\u0436\u0430 2 \u{1FA99} \u2022 \u0411\u043B\u043E\u043A \u043A\u0440\u0430\u0436\u0438",
      descEn: "Steal 2 \u{1FA99} \u2022 Block Steal"
    },
    ambassador: {
      ru: "\u041F\u043E\u0441\u043E\u043B",
      en: "Ambassador",
      descRu: "\u041E\u0431\u043C\u0435\u043D 2\u{1F0CF} \u2022 \u0411\u043B\u043E\u043A \u043A\u0440\u0430\u0436\u0438",
      descEn: "Exchange 2\u{1F0CF} \u2022 Block Steal"
    },
    contessa: {
      ru: "\u0413\u0440\u0430\u0444\u0438\u043D\u044F",
      en: "Contessa",
      descRu: "\u0411\u043B\u043E\u043A \u0443\u0431\u0438\u0439\u0441\u0442\u0432\u0430",
      descEn: "Block Assassinate"
    }
  };
  function tr(s, ru, en) {
    return s.language === "en" ? en : ru;
  }
  function roleName(s, role) {
    return s.language === "en" ? ROLE_INFO[role].en : ROLE_INFO[role].ru;
  }
  function playerName(ctx, id) {
    return ctx.players.find((p) => p.id === id)?.name ?? id;
  }
  function isAlive(s, id) {
    const p = s.players[id];
    return Boolean(p && p.hand.length > 0);
  }
  function aliveIds(s) {
    return s.order.filter((id) => isAlive(s, id));
  }
  function currentTurnId(s) {
    return s.order[s.turnIndex] ?? s.order[0] ?? "";
  }
  function shuffle(items, rng) {
    const arr = [...items];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  function buildDeck(rng) {
    const cards = [];
    for (const r of ALL_ROLES) {
      cards.push(r, r, r);
    }
    return shuffle(cards, rng);
  }
  function drawCard(s, rng) {
    if (s.deck.length === 0) {
      s.deck = buildDeck(rng);
    }
    return s.deck.pop();
  }
  function pushLog(s, ru, en) {
    s.logs.unshift({ ru, en });
    if (s.logs.length > 5) s.logs.length = 5;
  }
  function setBanner(s, ru, en) {
    s.banner = { ru, en };
  }
  function createInitialState() {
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
        ru: "\u041E\u0436\u0438\u0434\u0430\u043D\u0438\u0435 \u0438\u0433\u0440\u043E\u043A\u043E\u0432 \u0432 \u043B\u043E\u0431\u0431\u0438",
        en: "Waiting for players in lobby"
      },
      logs: [],
      winnerId: null
    };
  }
  function ensurePlayer(s, id) {
    if (!s.players[id]) {
      s.players[id] = { hand: [], lost: [], coins: 0, hideCards: false };
    }
    if (!s.order.includes(id)) {
      s.order.push(id);
    }
  }
  function startGame(ctx) {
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
        hideCards: false
      };
    }
    s.phase = "turn";
    const first = playerName(ctx, currentTurnId(s));
    setBanner(
      s,
      `\u041F\u0430\u0440\u0442\u0438\u044F \u043D\u0430\u0447\u0430\u043B\u0430\u0441\u044C! \u0425\u043E\u0434\u0438\u0442 ${first}`,
      `Match started! ${first}'s turn`
    );
    pushLog(s, "\u041A\u0430\u0440\u0442\u044B \u0440\u043E\u0437\u0434\u0430\u043D\u044B (\u043F\u043E 2 \u{1FA99} \u043A\u0430\u0436\u0434\u043E\u043C\u0443)", "Cards dealt (2 \u{1FA99} each)");
  }
  function takeFromTreasury(s, amount) {
    const actual = Math.min(amount, s.treasury);
    s.treasury -= actual;
    return actual;
  }
  function returnToTreasury(s, amount) {
    s.treasury += amount;
  }
  function checkWinner(ctx) {
    const s = ctx.state;
    const alive = aliveIds(s);
    if (alive.length <= 1) {
      s.phase = "finished";
      s.winnerId = alive[0] ?? null;
      const w = s.winnerId ? playerName(ctx, s.winnerId) : "\u2014";
      setBanner(s, `\u041F\u043E\u0431\u0435\u0434\u0438\u0442\u0435\u043B\u044C: ${w}!`, `Winner: ${w}!`);
      return true;
    }
    return false;
  }
  function advanceTurn(ctx) {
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
    setBanner(s, `\u0425\u043E\u0434\u0438\u0442 ${actor}`, `${actor}'s turn`);
  }
  function queueLoss(ctx, losses, afterLoss) {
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
      `${victim} \u0434\u043E\u043B\u0436\u0435\u043D \u0441\u0431\u0440\u043E\u0441\u0438\u0442\u044C 1 \u043A\u0430\u0440\u0442\u0443 \u0432\u043B\u0438\u044F\u043D\u0438\u044F`,
      `${victim} must lose 1 influence card`
    );
  }
  function continueAfterLoss(ctx, afterLoss) {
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
      if (pending.targetId && !isAlive(s, pending.targetId)) {
        advanceTurn(ctx);
        return;
      }
      if (pending.kind === "assassinate" || pending.kind === "steal") {
        pending.passedIds = [];
        s.phase = "reaction";
        const actor = playerName(ctx, pending.actorId);
        const target = playerName(ctx, pending.targetId);
        setBanner(
          s,
          `${actor} \u043F\u0440\u043E\u0434\u043E\u043B\u0436\u0430\u0435\u0442 \u0430\u0442\u0430\u043A\u0443 \u043D\u0430 ${target}. \u041C\u043E\u0436\u043D\u043E \u0431\u043B\u043E\u043A\u0438\u0440\u043E\u0432\u0430\u0442\u044C?`,
          `${actor} presses the action on ${target}. Block?`
        );
        return;
      }
    }
    resolvePendingAction(ctx);
  }
  function resolvePendingAction(ctx) {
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
        pushLog(s, `${actorName} \u0432\u0437\u044F\u043B \u0414\u043E\u0445\u043E\u0434 (+${gained} \u{1FA99})`, `${actorName} took Income (+${gained} \u{1FA99})`);
        advanceTurn(ctx);
        return;
      }
      case "aid": {
        const gained = takeFromTreasury(s, 2);
        actor.coins += gained;
        pushLog(
          s,
          `${actorName} \u043F\u043E\u043B\u0443\u0447\u0438\u043B \u0418\u043D\u043E\u0441\u0442\u0440\u0430\u043D\u043D\u0443\u044E \u043F\u043E\u043C\u043E\u0449\u044C (+${gained} \u{1FA99})`,
          `${actorName} took Foreign Aid (+${gained} \u{1FA99})`
        );
        advanceTurn(ctx);
        return;
      }
      case "tax": {
        const gained = takeFromTreasury(s, 3);
        actor.coins += gained;
        pushLog(s, `${actorName} \u0441\u043E\u0431\u0440\u0430\u043B \u041D\u0430\u043B\u043E\u0433 (+${gained} \u{1FA99})`, `${actorName} collected Tax (+${gained} \u{1FA99})`);
        advanceTurn(ctx);
        return;
      }
      case "steal": {
        const target = pending.targetId ? s.players[pending.targetId] : null;
        const targetName = pending.targetId ? playerName(ctx, pending.targetId) : "";
        if (target && isAlive(s, pending.targetId)) {
          const stolen = Math.min(2, target.coins);
          target.coins -= stolen;
          actor.coins += stolen;
          pushLog(
            s,
            `${actorName} \u0443\u043A\u0440\u0430\u043B ${stolen} \u{1FA99} \u0443 ${targetName}`,
            `${actorName} stole ${stolen} \u{1FA99} from ${targetName}`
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
            `${actorName} \u0441\u043E\u0432\u0435\u0440\u0448\u0438\u043B \u043F\u043E\u043A\u0443\u0448\u0435\u043D\u0438\u0435 \u043D\u0430 ${targetName}`,
            `${actorName} assassinated ${targetName}`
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
            `${actorName} \u0443\u0441\u0442\u0440\u043E\u0438\u043B \u041F\u0435\u0440\u0435\u0432\u043E\u0440\u043E\u0442 \u043F\u0440\u043E\u0442\u0438\u0432 ${targetName}`,
            `${actorName} launched a Coup against ${targetName}`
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
          `${actorName} \u0432\u044B\u0431\u0438\u0440\u0430\u0435\u0442 \u043A\u0430\u0440\u0442\u044B \u0434\u043B\u044F \u043E\u0431\u043C\u0435\u043D\u0430 (\u041F\u043E\u0441\u043E\u043B)`,
          `${actorName} is exchanging cards (Ambassador)`
        );
        return;
      }
    }
  }
  function blockOptionsFor(kind) {
    if (kind === "aid") return ["duke"];
    if (kind === "assassinate") return ["contessa"];
    if (kind === "steal") return ["captain", "ambassador"];
    return [];
  }
  function canPlayerBlock(s, playerId) {
    const pending = s.pending;
    if (!pending || s.phase !== "reaction") return false;
    if (!isAlive(s, playerId) || playerId === pending.actorId) return false;
    if (pending.kind === "aid") return true;
    if (pending.kind === "assassinate" || pending.kind === "steal") {
      return pending.targetId === playerId;
    }
    return false;
  }
  function canPlayerChallengeAction(s, playerId) {
    const pending = s.pending;
    if (!pending || s.phase !== "reaction") return false;
    if (!isAlive(s, playerId) || playerId === pending.actorId) return false;
    return pending.claimedRole !== null;
  }
  function canPlayerChallengeBlock(s, playerId) {
    const pending = s.pending;
    if (!pending || s.phase !== "blockReaction") return false;
    if (!isAlive(s, playerId) || playerId === pending.blockerId) return false;
    return true;
  }
  function startActionWithTarget(ctx, actorId, kind, targetId) {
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
        passedIds: []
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
    const roleMap = {
      tax: "duke",
      assassinate: "assassin",
      steal: "captain",
      exchange: "ambassador"
    };
    const claimedRole = roleMap[kind] ?? null;
    s.pending = {
      actorId,
      kind,
      claimedRole,
      targetId,
      passedIds: []
    };
    s.phase = "reaction";
    const actorName = playerName(ctx, actorId);
    const targetTextRu = targetId ? ` \u2192 ${playerName(ctx, targetId)}` : "";
    const targetTextEn = targetId ? ` \u2192 ${playerName(ctx, targetId)}` : "";
    const actionLabels = {
      income: { ru: "\u0414\u043E\u0445\u043E\u0434 (+1 \u{1FA99})", en: "Income (+1 \u{1FA99})" },
      aid: { ru: "\u0418\u043D\u043E\u0441\u0442\u0440\u0430\u043D\u043D\u0443\u044E \u043F\u043E\u043C\u043E\u0449\u044C (+2 \u{1FA99})", en: "Foreign Aid (+2 \u{1FA99})" },
      tax: { ru: "\u041D\u0430\u043B\u043E\u0433 (+3 \u{1FA99}) \u043A\u0430\u043A \u0413\u0435\u0440\u0446\u043E\u0433", en: "Tax (+3 \u{1FA99}) as Duke" },
      assassinate: { ru: "\u0423\u0431\u0438\u0439\u0441\u0442\u0432\u043E (-3 \u{1FA99}) \u043A\u0430\u043A \u0423\u0431\u0438\u0439\u0446\u0430", en: "Assassinate (-3 \u{1FA99}) as Assassin" },
      steal: { ru: "\u041A\u0440\u0430\u0436\u0443 (+2 \u{1FA99}) \u043A\u0430\u043A \u041A\u0430\u043F\u0438\u0442\u0430\u043D", en: "Steal (+2 \u{1FA99}) as Captain" },
      exchange: { ru: "\u041E\u0431\u043C\u0435\u043D \u043A\u0430\u0440\u0442 \u043A\u0430\u043A \u041F\u043E\u0441\u043E\u043B", en: "Exchange as Ambassador" },
      coup: { ru: "\u041F\u0435\u0440\u0435\u0432\u043E\u0440\u043E\u0442 (-7 \u{1FA99})", en: "Coup (-7 \u{1FA99})" }
    };
    setBanner(
      s,
      `${actorName} \u0437\u0430\u044F\u0432\u043B\u044F\u0435\u0442: ${actionLabels[kind].ru}${targetTextRu}`,
      `${actorName} declares: ${actionLabels[kind].en}${targetTextEn}`
    );
  }
  function handlePass(ctx, playerId) {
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
      if (needed.every((id) => pending.blockPassedIds.includes(id))) {
        const blockerName = playerName(ctx, pending.blockerId);
        const bRole = pending.blockRole;
        pushLog(
          s,
          `${blockerName} \u0437\u0430\u0431\u043B\u043E\u043A\u0438\u0440\u043E\u0432\u0430\u043B \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0435 (${ROLE_INFO[bRole].ru})`,
          `${blockerName} blocked the action (${ROLE_INFO[bRole].en})`
        );
        advanceTurn(ctx);
      }
    }
  }
  function handleChallenge(ctx, challengerId) {
    const s = ctx.state;
    const pending = s.pending;
    if (!pending || !isAlive(s, challengerId)) return;
    if (s.phase === "reaction" && canPlayerChallengeAction(s, challengerId)) {
      const claimed = pending.claimedRole;
      const actor = s.players[pending.actorId];
      const actorName = playerName(ctx, pending.actorId);
      const challName = playerName(ctx, challengerId);
      const idx = actor.hand.indexOf(claimed);
      if (idx !== -1) {
        actor.hand.splice(idx, 1);
        s.deck.push(claimed);
        s.deck = shuffle(s.deck, ctx.rng);
        actor.hand.push(drawCard(s, ctx.rng));
        pushLog(
          s,
          `${challName} \u043D\u0435 \u043F\u043E\u0432\u0435\u0440\u0438\u043B ${actorName} \u0438 \u043F\u0440\u043E\u0438\u0433\u0440\u0430\u043B \u043F\u0440\u043E\u0432\u0435\u0440\u043A\u0443 (${ROLE_INFO[claimed].ru})`,
          `${challName} challenged ${actorName} and lost (${ROLE_INFO[claimed].en})`
        );
        const canStillBeBlocked = pending.kind === "assassinate" || pending.kind === "steal";
        queueLoss(
          ctx,
          [{ playerId: challengerId, reason: "challenge_failed" }],
          canStillBeBlocked ? "check_block_or_resolve" : "resolve_action"
        );
      } else {
        pushLog(
          s,
          `${challName} \u043F\u043E\u0439\u043C\u0430\u043B ${actorName} \u043D\u0430 \u0431\u043B\u0435\u0444\u0435!`,
          `${challName} caught ${actorName} bluffing!`
        );
        queueLoss(ctx, [{ playerId: pending.actorId, reason: "bluff_caught" }], "next_turn");
      }
      return;
    }
    if (s.phase === "blockReaction" && canPlayerChallengeBlock(s, challengerId)) {
      const blockerId = pending.blockerId;
      const blockRole = pending.blockRole;
      const blocker = s.players[blockerId];
      const blockerName = playerName(ctx, blockerId);
      const challName = playerName(ctx, challengerId);
      const idx = blocker.hand.indexOf(blockRole);
      if (idx !== -1) {
        blocker.hand.splice(idx, 1);
        s.deck.push(blockRole);
        s.deck = shuffle(s.deck, ctx.rng);
        blocker.hand.push(drawCard(s, ctx.rng));
        pushLog(
          s,
          `${challName} \u043D\u0435 \u043F\u043E\u0432\u0435\u0440\u0438\u043B \u0431\u043B\u043E\u043A\u0443 ${blockerName} \u0438 \u043F\u0440\u043E\u0438\u0433\u0440\u0430\u043B (${ROLE_INFO[blockRole].ru})`,
          `${challName} challenged ${blockerName}'s block and lost (${ROLE_INFO[blockRole].en})`
        );
        queueLoss(ctx, [{ playerId: challengerId, reason: "challenge_failed" }], "next_turn");
      } else {
        pushLog(
          s,
          `${challName} \u043F\u043E\u0439\u043C\u0430\u043B ${blockerName} \u043D\u0430 \u0431\u043B\u0435\u0444\u0435 \u0431\u043B\u043E\u043A\u0430!`,
          `${challName} caught ${blockerName}'s bluff block!`
        );
        queueLoss(ctx, [{ playerId: blockerId, reason: "bluff_caught" }], "resolve_action");
      }
    }
  }
  function handleBlock(ctx, blockerId, role) {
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
      `${blockerName} \u0431\u043B\u043E\u043A\u0438\u0440\u0443\u0435\u0442 \u043A\u0430\u0440\u0442\u043E\u0439 ${ROLE_INFO[role].ru}! \u041F\u0440\u043E\u043F\u0443\u0441\u0442\u0438\u0442\u044C \u0438\u043B\u0438 \xAB\u041D\u0435 \u0432\u0435\u0440\u044E\xBB?`,
      `${blockerName} blocks with ${ROLE_INFO[role].en}! Pass or Challenge?`
    );
  }
  function handleLoseCard(ctx, playerId, cardIndex) {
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
      `${name} \u043F\u043E\u0442\u0435\u0440\u044F\u043B \u043A\u0430\u0440\u0442\u0443: ${ROLE_INFO[removed].ru}`,
      `${name} lost influence: ${ROLE_INFO[removed].en}`
    );
    s.lossQueue.shift();
    if (s.lossQueue.length > 0) {
      const nextVictim = playerName(ctx, s.lossQueue[0].playerId);
      setBanner(
        s,
        `${nextVictim} \u0434\u043E\u043B\u0436\u0435\u043D \u0441\u0431\u0440\u043E\u0441\u0438\u0442\u044C 1 \u043A\u0430\u0440\u0442\u0443 \u0432\u043B\u0438\u044F\u043D\u0438\u044F`,
        `${nextVictim} must lose 1 influence card`
      );
      return;
    }
    continueAfterLoss(ctx, s.afterLoss);
  }
  function handleExchangePick(ctx, playerId, poolIndex) {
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
  function handleExchangeConfirm(ctx, playerId) {
    const s = ctx.state;
    if (s.phase !== "exchange" || s.pending?.actorId !== playerId) return;
    if (s.exchangePickedIndices.length !== s.exchangeKeepCount) return;
    const actor = s.players[playerId];
    const kept = [];
    const returned = [];
    s.exchangePool.forEach((role, idx) => {
      if (s.exchangePickedIndices.includes(idx)) kept.push(role);
      else returned.push(role);
    });
    actor.hand = kept;
    s.deck.push(...returned);
    s.deck = shuffle(s.deck, ctx.rng);
    const actorName = playerName(ctx, playerId);
    pushLog(s, `${actorName} \u0437\u0430\u0432\u0435\u0440\u0448\u0438\u043B \u043E\u0431\u043C\u0435\u043D \u043A\u0430\u0440\u0442`, `${actorName} finished exchanging cards`);
    advanceTurn(ctx);
  }

  // src/games/coup/index.ts
  var ACTION_KINDS = [
    "income",
    "aid",
    "tax",
    "assassinate",
    "steal",
    "exchange",
    "coup"
  ];
  function isActionKind(v) {
    return typeof v === "string" && ACTION_KINDS.includes(v);
  }
  function isRole(v) {
    return typeof v === "string" && ALL_ROLES.includes(v);
  }
  function renderTvPlayerCard(ctx, id) {
    const s = ctx.state;
    const p = s.players[id];
    const name = playerName(ctx, id);
    const alive = isAlive(s, id);
    const isTurn = s.phase !== "finished" && currentTurnId(s) === id;
    const badge = !alive ? tr(s, " [\u0412\u042B\u0411\u042B\u041B]", " [OUT]") : isTurn ? tr(s, " [\u0425\u041E\u0414\u0418\u0422]", " [TURN]") : "";
    const headerColor = !alive ? "#f87171" : isTurn ? "#fbbf24" : "#f8fafc";
    const cardLabels = [];
    for (let i = 0; i < (p?.hand.length ?? 0); i++) {
      cardLabels.push(text("\u{1F0A0}", { size: "m", color: "#a5b4fc", weight: "bold" }));
    }
    for (const lostRole of p?.lost ?? []) {
      cardLabels.push(text(`\u2715 ${roleName(s, lostRole)}`, { size: "s", color: "#f87171" }));
    }
    return column(
      [
        text(`${name}${badge}`, { size: "m", weight: "bold", color: headerColor }),
        text(`${p?.coins ?? 0} \u{1FA99}`, { size: "s", color: "#fcd34d", weight: "bold" }),
        row(cardLabels, { gap: 8 })
      ],
      { gap: 4 }
    );
  }
  function renderPhoneSecretCards(s, pid) {
    const p = s.players[pid];
    if (!p) return text("\u2014", { size: "s" });
    const hideBtn = button(
      p.hideCards ? tr(s, "\u{1F441} \u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u043A\u0430\u0440\u0442\u044B", "\u{1F441} Show cards") : tr(s, "\u{1F648} \u0421\u043A\u0440\u044B\u0442\u044C \u043A\u0430\u0440\u0442\u044B", "\u{1F648} Hide cards"),
      "toggle_peek",
      { variant: "ghost" }
    );
    if (p.hand.length === 0) {
      return column(
        [
          text(tr(s, "\u0412\u044B \u0432\u044B\u0431\u044B\u043B\u0438 \u0438\u0437 \u043F\u0430\u0440\u0442\u0438\u0438", "You are eliminated"), { size: "m", weight: "bold", color: "#f87171" }),
          text(
            `${tr(s, "\u041F\u043E\u0442\u0435\u0440\u044F\u043D\u044B:", "Lost:")} ${p.lost.map((r) => roleName(s, r)).join(", ")}`,
            { size: "s", color: "#94a3b8" }
          )
        ],
        { gap: 6 }
      );
    }
    const cardNodes = p.hand.map((role, idx) => {
      if (p.hideCards) {
        return text(`\u{1F0A0} ${tr(s, "\u0421\u043A\u0440\u044B\u0442\u043E", "Hidden")} #${idx + 1}`, { size: "m", color: "#94a3b8" });
      }
      const info = ROLE_INFO[role];
      return column(
        [
          text(tr(s, info.ru, info.en), { size: "m", weight: "bold", color: "#e2e8f0" }),
          text(tr(s, info.descRu, info.descEn), { size: "s", color: "#94a3b8" })
        ],
        { gap: 2 }
      );
    });
    const lostNote = p.lost.length > 0 ? [
      text(
        `${tr(s, "\u0421\u0431\u0440\u043E\u0448\u0435\u043D\u044B:", "Lost:")} ${p.lost.map((r) => roleName(s, r)).join(", ")}`,
        { size: "s", color: "#f87171" }
      )
    ] : [];
    return column(
      [
        row([text(tr(s, "\u0422\u0430\u0439\u043D\u044B\u0435 \u043A\u0430\u0440\u0442\u044B:", "Secret cards:"), { size: "s", color: "#94a3b8" }), hideBtn], {
          gap: 8,
          align: "center"
        }),
        row(cardNodes, { gap: 12 }),
        ...lostNote
      ],
      { gap: 6 }
    );
  }
  function renderPhoneControls(ctx, pid) {
    const s = ctx.state;
    const p = s.players[pid];
    if (!p) return text("...", { size: "s" });
    if (s.phase === "finished") {
      const wName = s.winnerId ? playerName(ctx, s.winnerId) : "\u2014";
      return column(
        [
          text(
            s.winnerId === pid ? tr(s, "\u{1F3C6} \u0412\u044B \u043F\u043E\u0431\u0435\u0434\u0438\u043B\u0438!", "\u{1F3C6} You won!") : tr(s, `\u{1F3C6} \u041F\u043E\u0431\u0435\u0434\u0438\u0442\u0435\u043B\u044C: ${wName}`, `\u{1F3C6} Winner: ${wName}`),
            { size: "l", weight: "bold", color: "#fbbf24" }
          ),
          button(tr(s, "\u0421\u044B\u0433\u0440\u0430\u0442\u044C \u0435\u0449\u0451 \u0440\u0430\u0437", "Play Again"), "restart", { variant: "primary" })
        ],
        { gap: 10 }
      );
    }
    if (!isAlive(s, pid)) {
      return text(tr(s, "\u041D\u0430\u0431\u043B\u044E\u0434\u0430\u0439\u0442\u0435 \u0437\u0430 \u043F\u0430\u0440\u0442\u0438\u0435\u0439 \u043D\u0430 \u0422\u0412.", "Watch the rest of the match on TV."), {
        size: "s",
        color: "#94a3b8"
      });
    }
    if (s.phase === "loseInfluence") {
      const victimId = s.lossQueue[0]?.playerId;
      if (victimId === pid) {
        return column(
          [
            text(
              tr(s, "\u0412\u044B \u043F\u043E\u0442\u0435\u0440\u044F\u043B\u0438 \u0432\u043B\u0438\u044F\u043D\u0438\u0435! \u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u043A\u0430\u0440\u0442\u0443 \u0434\u043B\u044F \u0441\u0431\u0440\u043E\u0441\u0430:", "You lost influence! Choose a card to reveal:"),
              { size: "m", weight: "bold", color: "#f87171" }
            ),
            row(
              p.hand.map(
                (role, idx) => button(
                  `${tr(s, "\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C:", "Reveal:")} ${roleName(s, role)}`,
                  "lose_card",
                  { payload: idx, variant: "danger" }
                )
              ),
              { gap: 8 }
            )
          ],
          { gap: 8 }
        );
      }
      const vName = victimId ? playerName(ctx, victimId) : "\u2014";
      return text(tr(s, `${vName} \u0432\u044B\u0431\u0438\u0440\u0430\u0435\u0442 \u043A\u0430\u0440\u0442\u0443 \u0434\u043B\u044F \u0441\u0431\u0440\u043E\u0441\u0430...`, `${vName} is choosing a card to lose...`), {
        size: "s",
        color: "#94a3b8"
      });
    }
    if (s.phase === "exchange") {
      if (s.pending?.actorId === pid) {
        const picked = s.exchangePickedIndices;
        const cards = s.exchangePool.map((role, idx) => {
          const isPicked = picked.includes(idx);
          return button(
            `${isPicked ? "\u2713 " : ""}${roleName(s, role)}`,
            "exchange_pick",
            { payload: idx, variant: isPicked ? "primary" : "ghost" }
          );
        });
        return column(
          [
            text(
              tr(
                s,
                `\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 ${s.exchangeKeepCount} \u043A\u0430\u0440\u0442(\u044B), \u043A\u043E\u0442\u043E\u0440\u044B\u0435 \u043E\u0441\u0442\u0430\u043D\u0443\u0442\u0441\u044F \u0443 \u0432\u0430\u0441:`,
                `Pick ${s.exchangeKeepCount} card(s) to keep:`
              ),
              { size: "m", weight: "bold" }
            ),
            row(cards, { gap: 8 }),
            button(
              tr(
                s,
                `\u041F\u043E\u0434\u0442\u0432\u0435\u0440\u0434\u0438\u0442\u044C (${picked.length}/${s.exchangeKeepCount})`,
                `Confirm (${picked.length}/${s.exchangeKeepCount})`
              ),
              "exchange_confirm",
              { disabled: picked.length !== s.exchangeKeepCount, variant: "primary" }
            )
          ],
          { gap: 8 }
        );
      }
      return text(
        tr(s, `${playerName(ctx, s.pending?.actorId ?? "")} \u043C\u0435\u043D\u044F\u0435\u0442 \u043A\u0430\u0440\u0442\u044B...`, `${playerName(ctx, s.pending?.actorId ?? "")} is exchanging cards...`),
        { size: "s", color: "#94a3b8" }
      );
    }
    if (s.phase === "reaction" && s.pending) {
      if (s.pending.actorId === pid) {
        return text(tr(s, "\u041E\u0436\u0438\u0434\u0430\u0435\u043C \u0440\u0435\u0430\u043A\u0446\u0438\u044E \u0434\u0440\u0443\u0433\u0438\u0445 \u0438\u0433\u0440\u043E\u043A\u043E\u0432...", "Waiting for other players' responses..."), {
          size: "s",
          color: "#94a3b8"
        });
      }
      const alreadyPassed = s.pending.passedIds.includes(pid);
      if (alreadyPassed) {
        return text(tr(s, "\u0412\u044B \u043F\u0440\u043E\u043F\u0443\u0441\u0442\u0438\u043B\u0438. \u0416\u0434\u0451\u043C \u043E\u0441\u0442\u0430\u043B\u044C\u043D\u044B\u0445...", "You passed. Waiting for others..."), {
          size: "s",
          color: "#94a3b8"
        });
      }
      const buttons = [
        button(tr(s, "\u2713 \u041F\u0440\u043E\u043F\u0443\u0441\u0442\u0438\u0442\u044C", "\u2713 Pass"), "pass", { variant: "primary" })
      ];
      if (canPlayerChallengeAction(s, pid)) {
        buttons.push(button(tr(s, "\u26A1 \u041D\u0435 \u0432\u0435\u0440\u044E!", "\u26A1 Challenge!"), "challenge", { variant: "danger" }));
      }
      if (canPlayerBlock(s, pid)) {
        for (const bRole of blockOptionsFor(s.pending.kind)) {
          buttons.push(
            button(
              tr(s, `\u{1F6E1} \u0411\u043B\u043E\u043A (${ROLE_INFO[bRole].ru})`, `\u{1F6E1} Block (${ROLE_INFO[bRole].en})`),
              "block",
              { payload: bRole, variant: "ghost" }
            )
          );
        }
      }
      return column(
        [
          text(tr(s, s.banner.ru, s.banner.en), { size: "m", weight: "bold", color: "#fbbf24" }),
          row(buttons, { gap: 8 })
        ],
        { gap: 8 }
      );
    }
    if (s.phase === "blockReaction" && s.pending) {
      if (s.pending.blockerId === pid) {
        return text(tr(s, "\u0412\u044B \u043F\u043E\u0441\u0442\u0430\u0432\u0438\u043B\u0438 \u0431\u043B\u043E\u043A. \u0416\u0434\u0451\u043C \u0440\u0435\u0430\u043A\u0446\u0438\u044E...", "You blocked. Waiting for responses..."), {
          size: "s",
          color: "#94a3b8"
        });
      }
      const alreadyPassed = s.pending.blockPassedIds?.includes(pid);
      if (alreadyPassed) {
        return text(tr(s, "\u0412\u044B \u043F\u0440\u043E\u043F\u0443\u0441\u0442\u0438\u043B\u0438. \u0416\u0434\u0451\u043C \u043E\u0441\u0442\u0430\u043B\u044C\u043D\u044B\u0445...", "You passed. Waiting for others..."), {
          size: "s",
          color: "#94a3b8"
        });
      }
      return column(
        [
          text(tr(s, s.banner.ru, s.banner.en), { size: "m", weight: "bold", color: "#fbbf24" }),
          row(
            [
              button(tr(s, "\u2713 \u041F\u0440\u043E\u043F\u0443\u0441\u0442\u0438\u0442\u044C", "\u2713 Pass"), "pass", { variant: "primary" }),
              button(tr(s, "\u26A1 \u041D\u0435 \u0432\u0435\u0440\u044E!", "\u26A1 Challenge!"), "challenge", { variant: "danger" })
            ],
            { gap: 8 }
          )
        ],
        { gap: 8 }
      );
    }
    if (s.phase === "chooseTarget" && currentTurnId(s) === pid) {
      const targets = aliveIds(s).filter((id) => id !== pid);
      return column(
        [
          text(tr(s, "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0446\u0435\u043B\u044C:", "Choose a target:"), { size: "m", weight: "bold" }),
          ...targets.map((tid) => {
            const tp = s.players[tid];
            return button(
              `${playerName(ctx, tid)} \u2022 ${tp.coins} \u{1FA99} \u2022 ${tp.hand.length} \u{1F0CF}`,
              "target",
              { payload: tid, variant: "danger" }
            );
          }),
          button(tr(s, "\u2190 \u041D\u0430\u0437\u0430\u0434", "\u2190 Back"), "cancel_target", { variant: "ghost" })
        ],
        { gap: 8 }
      );
    }
    if (currentTurnId(s) !== pid) {
      const actor = playerName(ctx, currentTurnId(s));
      return text(tr(s, `\u0421\u0435\u0439\u0447\u0430\u0441 \u0445\u043E\u0434\u0438\u0442 ${actor}...`, `${actor} is taking their turn...`), {
        size: "s",
        color: "#94a3b8"
      });
    }
    const mustCoup = p.coins >= 10;
    return column(
      [
        text(
          mustCoup ? tr(s, "\u0423 \u0432\u0430\u0441 10+ \u{1FA99} \u2014 \u043E\u0431\u044F\u0437\u0430\u0442\u0435\u043B\u0435\u043D \u041F\u0435\u0440\u0435\u0432\u043E\u0440\u043E\u0442!", "You have 10+ \u{1FA99} \u2014 Coup is mandatory!") : tr(s, "\u0412\u0430\u0448 \u0445\u043E\u0434! \u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0435 (\u043C\u043E\u0436\u043D\u043E \u0431\u043B\u0435\u0444\u043E\u0432\u0430\u0442\u044C):", "Your turn! Pick an action (bluffing allowed):"),
          { size: "m", weight: "bold", color: mustCoup ? "#f87171" : "#f8fafc" }
        ),
        row(
          [
            button(tr(s, "\u0414\u043E\u0445\u043E\u0434 (+1 \u{1FA99})", "Income (+1 \u{1FA99})"), "act", {
              payload: "income",
              disabled: mustCoup,
              variant: "ghost"
            }),
            button(tr(s, "\u041F\u043E\u043C\u043E\u0449\u044C (+2 \u{1FA99})", "Foreign Aid (+2 \u{1FA99})"), "act", {
              payload: "aid",
              disabled: mustCoup,
              variant: "ghost"
            })
          ],
          { gap: 8 }
        ),
        row(
          [
            button(tr(s, "\u041D\u0430\u043B\u043E\u0433 +3 (\u0413\u0435\u0440\u0446\u043E\u0433)", "Tax +3 (Duke)"), "act", {
              payload: "tax",
              disabled: mustCoup,
              variant: "primary"
            }),
            button(tr(s, "\u0423\u0431\u0438\u0439\u0441\u0442\u0432\u043E -3 (\u0423\u0431\u0438\u0439\u0446\u0430)", "Assassinate -3 (Assassin)"), "act", {
              payload: "assassinate",
              disabled: mustCoup || p.coins < 3,
              variant: "danger"
            })
          ],
          { gap: 8 }
        ),
        row(
          [
            button(tr(s, "\u041A\u0440\u0430\u0436\u0430 +2 (\u041A\u0430\u043F\u0438\u0442\u0430\u043D)", "Steal +2 (Captain)"), "act", {
              payload: "steal",
              disabled: mustCoup,
              variant: "primary"
            }),
            button(tr(s, "\u041E\u0431\u043C\u0435\u043D 2\u{1F0CF} (\u041F\u043E\u0441\u043E\u043B)", "Exchange 2\u{1F0CF} (Ambassador)"), "act", {
              payload: "exchange",
              disabled: mustCoup,
              variant: "primary"
            })
          ],
          { gap: 8 }
        ),
        button(tr(s, "\u041F\u0435\u0440\u0435\u0432\u043E\u0440\u043E\u0442 (-7 \u{1FA99})", "Coup (-7 \u{1FA99})"), "act", {
          payload: "coup",
          disabled: p.coins < 7,
          variant: "danger"
        })
      ],
      { gap: 8 }
    );
  }
  var game = {
    id: "coup",
    title: "\u041F\u0435\u0440\u0435\u0432\u043E\u0440\u043E\u0442",
    description: "\u0411\u043B\u0435\u0444, \u0442\u0430\u0439\u043D\u044B\u0435 \u0440\u043E\u043B\u0438 \u0438 \u0434\u0432\u043E\u0440\u0446\u043E\u0432\u044B\u0435 \u0438\u043D\u0442\u0440\u0438\u0433\u0438. \u041E\u0441\u0442\u0430\u043D\u044C\u0441\u044F \u043F\u043E\u0441\u043B\u0435\u0434\u043D\u0438\u043C \u0432\u043B\u0438\u044F\u0442\u0435\u043B\u044C\u043D\u044B\u043C \u0438\u0433\u0440\u043E\u043A\u043E\u043C.",
    icon: "\u{1F451}",
    minPlayers: 2,
    maxPlayers: 6,
    setup() {
      return createInitialState();
    },
    onJoin(ctx, player) {
      ensurePlayer(ctx.state, player.id);
    },
    onAction(ctx, action) {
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
        if (action.type === "target" && typeof action.payload === "string" && action.payload !== action.playerId && isAlive(s, action.payload) && s.pendingActionKind) {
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
    render(ctx) {
      const s = ctx.state;
      const players = {};
      if (s.phase === "lobby") {
        const canStart = ctx.playerIds.length >= 2;
        const langRow = row(
          [
            button("\u0420\u0443\u0441\u0441\u043A\u0438\u0439", "language", {
              payload: "ru",
              variant: s.language === "ru" ? "primary" : "ghost",
              key: `language:${s.language}`
            }),
            button("English", "language", {
              payload: "en",
              variant: s.language === "en" ? "primary" : "ghost",
              key: `language:${s.language}:en`
            })
          ],
          { gap: 8, key: `language:${s.language}` }
        );
        for (const pid of ctx.playerIds) {
          players[pid] = column(
            [
              text(tr(s, "\u{1F451} \u041F\u0435\u0440\u0435\u0432\u043E\u0440\u043E\u0442", "\u{1F451} Coup"), { size: "l", weight: "bold" }),
              text(
                tr(
                  s,
                  `\u0418\u0433\u0440\u043E\u043A\u043E\u0432 \u0432 \u043A\u043E\u043C\u043D\u0430\u0442\u0435: ${ctx.playerIds.length}/6`,
                  `Players in room: ${ctx.playerIds.length}/6`
                ),
                { size: "m", color: "#94a3b8" }
              ),
              langRow,
              button(tr(s, "\u041D\u0430\u0447\u0430\u0442\u044C \u0438\u0433\u0440\u0443", "Start Game"), "start", {
                disabled: !canStart,
                variant: "primary"
              })
            ],
            { gap: 12 }
          );
        }
        return {
          lobby: true,
          public: column(
            [
              text(tr(s, "\u{1F451} \u041F\u0415\u0420\u0415\u0412\u041E\u0420\u041E\u0422", "\u{1F451} COUP: COURT INTRIGUE"), { size: "xl", weight: "bold" }),
              text(
                tr(
                  s,
                  "\u0411\u043B\u0435\u0444 \u0438 \u0442\u0430\u0439\u043D\u044B\u0435 \u0440\u043E\u043B\u0438. \u041A\u0430\u0436\u0434\u044B\u0439 \u043F\u043E\u043B\u0443\u0447\u0430\u0435\u0442 2 \u043A\u0430\u0440\u0442\u044B \u0432\u043B\u0438\u044F\u043D\u0438\u044F \u0438 2 \u043C\u043E\u043D\u0435\u0442\u044B.",
                  "Bluff & hidden roles. Each player starts with 2 influence cards and 2 coins."
                ),
                { size: "m", color: "#94a3b8" }
              ),
              spacer(8),
              text(
                `${tr(s, "\u0418\u0433\u0440\u043E\u043A\u0438:", "Players:")} ${ctx.players.map((p) => p.name).join(", ") || "\u2014"}`,
                { size: "m" }
              ),
              langRow,
              button(tr(s, "\u041D\u0430\u0447\u0430\u0442\u044C \u0438\u0433\u0440\u0443", "Start Game"), "start", {
                disabled: !canStart,
                variant: "primary"
              })
            ],
            { gap: 12 }
          ),
          players
        };
      }
      for (const pid of ctx.playerIds) {
        const p = s.players[pid];
        players[pid] = column(
          [
            row(
              [
                text(playerName(ctx, pid), { size: "l", weight: "bold" }),
                text(`${p?.coins ?? 0} \u{1FA99}`, { size: "l", weight: "bold", color: "#fcd34d" })
              ],
              { gap: 12, align: "center" }
            ),
            divider(),
            renderPhoneSecretCards(s, pid),
            divider(),
            renderPhoneControls(ctx, pid)
          ],
          { gap: 10 }
        );
      }
      const logNodes = s.logs.map(
        (entry) => text(`\u2022 ${tr(s, entry.ru, entry.en)}`, { size: "s", color: "#94a3b8" })
      );
      const roleRefNodes = ALL_ROLES.map((r) => {
        const info = ROLE_INFO[r];
        return text(`${tr(s, info.ru, info.en)}: ${tr(s, info.descRu, info.descEn)}`, {
          size: "s",
          color: "#cbd5e1"
        });
      });
      const tvPublic = column(
        [
          row(
            [
              text(
                `${tr(s, "\u{1F451} \u041F\u0415\u0420\u0415\u0412\u041E\u0420\u041E\u0422", "\u{1F451} COUP")} \u2022 ${tr(s, "\u0420\u0430\u0443\u043D\u0434", "Round")} ${s.round}`,
                { size: "xl", weight: "bold", color: "#fbbf24" }
              ),
              text(`${tr(s, "\u041A\u0430\u0437\u043D\u0430:", "Treasury:")} ${s.treasury} \u{1FA99}`, {
                size: "m",
                weight: "bold",
                color: "#fcd34d"
              }),
              text(`${tr(s, "\u041A\u043E\u043B\u043E\u0434\u0430:", "Deck:")} ${s.deck.length} \u{1F0CF}`, {
                size: "m",
                weight: "bold",
                color: "#a5b4fc"
              })
            ],
            { gap: 16, align: "center" }
          ),
          divider(),
          row(
            s.order.map((id) => renderTvPlayerCard(ctx, id)),
            { gap: 16 }
          ),
          divider(),
          text(tr(s, s.banner.ru, s.banner.en), { size: "l", weight: "bold", color: "#ffffff" }),
          ...s.phase === "finished" ? [button(tr(s, "\u0421\u044B\u0433\u0440\u0430\u0442\u044C \u0435\u0449\u0451 \u0440\u0430\u0437", "Play Again"), "restart", { variant: "primary" })] : [],
          divider(),
          row(
            [
              column(
                [
                  text(tr(s, "\u041F\u043E\u0441\u043B\u0435\u0434\u043D\u0438\u0435 \u0441\u043E\u0431\u044B\u0442\u0438\u044F:", "Recent Events:"), { size: "s", weight: "bold" }),
                  ...logNodes.length > 0 ? logNodes : [text("\u2014", { size: "s", color: "#64748b" })]
                ],
                { gap: 4 }
              ),
              column(
                [
                  text(tr(s, "\u041F\u0430\u043C\u044F\u0442\u043A\u0430 \u0440\u043E\u043B\u0435\u0439:", "Role Reference:"), { size: "s", weight: "bold" }),
                  ...roleRefNodes
                ],
                { gap: 4 }
              )
            ],
            { gap: 24 }
          )
        ],
        { gap: 12 }
      );
      return { public: tvPublic, players };
    }
  };

  // src/sdk/runtime.ts
  var GameRuntime = class {
    constructor(game2, opts = {}) {
      __publicField(this, "game");
      __publicField(this, "state");
      __publicField(this, "players", /* @__PURE__ */ new Map());
      __publicField(this, "timers", /* @__PURE__ */ new Map());
      __publicField(this, "nextTimerId", 1);
      __publicField(this, "nextPlayerId", 1);
      __publicField(this, "seed");
      __publicField(this, "now", 0);
      __publicField(this, "onEvent");
      this.game = game2;
      this.seed = (opts.seed ?? Math.floor(Math.random() * 2147483647)) >>> 0;
      this.onEvent = opts.onEvent ?? (() => {
      });
      this.state = game2.setup();
    }
    getState() {
      return this.state;
    }
    listPlayers() {
      return [...this.players.values()];
    }
    getPlayer(id) {
      return this.players.get(id);
    }
    addPlayer(name) {
      const id = `p${this.nextPlayerId++}`;
      const info = { id, name: (name ?? "").trim() || id, connected: true };
      this.players.set(id, info);
      this.game.onJoin?.(this.makeCtx(), info);
      this.emit({ kind: "playerJoined", player: info });
      this.emit({ kind: "render" });
      return id;
    }
    removePlayer(id) {
      if (!this.players.has(id)) return;
      this.players.delete(id);
      this.game.onLeave?.(this.makeCtx(), id);
      this.emit({ kind: "playerLeft", playerId: id });
      this.emit({ kind: "render" });
    }
    dispatch(action) {
      this.game.onAction(this.makeCtx(), action);
      this.emit({ kind: "render" });
    }
    /** Advance the clock; fires due timers, then calls game.tick. */
    tick(dtMs) {
      this.now += dtMs;
      const due = [];
      for (const [id, t] of this.timers) {
        if (t.at <= this.now) due.push(id);
      }
      let fired = false;
      for (const id of due) {
        const t = this.timers.get(id);
        if (!t) continue;
        this.timers.delete(id);
        t.fn();
        fired = true;
      }
      this.game.tick?.(this.makeCtx(), dtMs);
      if (fired) this.emit({ kind: "render" });
    }
    snapshot() {
      return this.game.render(this.makeCtx());
    }
    emit(e) {
      this.onEvent(e);
    }
    setTimer(fn, ms) {
      const id = this.nextTimerId++;
      this.timers.set(id, { id, fn, at: this.now + ms });
      return id;
    }
    makeCtx() {
      const players = [...this.players.values()];
      return {
        state: this.state,
        players,
        playerIds: players.map((p) => p.id),
        playerCount: players.length,
        rng: () => {
          let x = this.seed;
          x ^= x << 13;
          x >>>= 0;
          x ^= x >> 17;
          x ^= x << 5;
          x >>>= 0;
          this.seed = x;
          return x / 4294967296;
        },
        setTimer: (fn, ms) => this.setTimer(fn, ms),
        clearTimer: (id) => {
          this.timers.delete(id);
        },
        sendTo: (pid, payload) => this.emit({ kind: "message", playerId: pid, payload }),
        broadcast: (payload) => this.emit({ kind: "broadcast", payload }),
        log: (...args) => console.log(`[${this.game.id}]`, ...args)
      };
    }
  };

  // <stdin>
  globalThis.console = globalThis.console || { log: function() {
  }, error: function() {
  }, warn: function() {
  } };
  globalThis.__gameMeta = { "id": "coup", "title": "\u041F\u0435\u0440\u0435\u0432\u043E\u0440\u043E\u0442", "description": "\u0411\u043B\u0435\u0444, \u0442\u0430\u0439\u043D\u044B\u0435 \u0440\u043E\u043B\u0438 \u0438 \u0434\u0432\u043E\u0440\u0446\u043E\u0432\u044B\u0435 \u0438\u043D\u0442\u0440\u0438\u0433\u0438. \u041E\u0441\u0442\u0430\u043D\u044C\u0441\u044F \u043F\u043E\u0441\u043B\u0435\u0434\u043D\u0438\u043C \u0432\u043B\u0438\u044F\u0442\u0435\u043B\u044C\u043D\u044B\u043C \u0438\u0433\u0440\u043E\u043A\u043E\u043C.", "icon": "\u{1F451}", "minPlayers": 2, "maxPlayers": 6 };
  globalThis.__gameAssets = game.assets || {};
  globalThis.__createRuntime = function(seed) {
    return new GameRuntime(game, { seed });
  };
})();
/*!__GAME_META__:eyJpZCI6ImNvdXAiLCJ0aXRsZSI6ItCf0LXRgNC10LLQvtGA0L7RgiIsImRlc2NyaXB0aW9uIjoi0JHQu9C10YQsINGC0LDQudC90YvQtSDRgNC+0LvQuCDQuCDQtNCy0L7RgNGG0L7QstGL0LUg0LjQvdGC0YDQuNCz0LguINCe0YHRgtCw0L3RjNGB0Y8g0L/QvtGB0LvQtdC00L3QuNC8INCy0LvQuNGP0YLQtdC70YzQvdGL0Lwg0LjQs9GA0L7QutC+0LwuIiwiaWNvbiI6IvCfkZEiLCJtaW5QbGF5ZXJzIjoyLCJtYXhQbGF5ZXJzIjo2fQ==__*/
