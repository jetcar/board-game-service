(() => {
  var __defProp = Object.defineProperty;
  var __defNormalProp = (obj, key2, value) => key2 in obj ? __defProp(obj, key2, { enumerable: true, configurable: true, writable: true, value }) : obj[key2] = value;
  var __publicField = (obj, key2, value) => __defNormalProp(obj, typeof key2 !== "symbol" ? key2 + "" : key2, value);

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

  // src/games/crown-shards/index.ts
  var tr = (s, ru, en) => s.language === "en" ? en : ru;
  var WIDTH = 5;
  var MAX_ROUNDS = 6;
  var GOAL = 3;
  var TERRAIN = [
    ["plain", "forest", "mountain", "plain", "ruins"],
    ["water", "plain", "plain", "forest", "plain"],
    ["forest", "plain", "ruins", "plain", "forest"],
    ["plain", "plain", "water", "plain", "plain"],
    ["mountain", "plain", "forest", "plain", "plain"]
  ];
  var CRYSTALS = /* @__PURE__ */ new Set(["2,1", "0,3", "4,3", "2,4"]);
  var SPAWNS = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 1, y: 4 }, { x: 4, y: 4 }];
  var TOKENS = ["\u{1F7E3}", "\u{1F535}", "\u{1F7E0}", "\u{1F7E2}"];
  var CARD_INFO = {
    scout: { titleRu: "\u0420\u0430\u0437\u0432\u0435\u0434\u043A\u0430", titleEn: "Scout", hintRu: "1 \u043A\u043B\u0435\u0442\u043A\u0430 \u043F\u043E \u043F\u0440\u044F\u043C\u043E\u0439", hintEn: "1 orthogonal step", icon: "\u{1F9ED}" },
    charge: { titleRu: "\u0420\u044B\u0432\u043E\u043A", titleEn: "Charge", hintRu: "2 \u043A\u043B\u0435\u0442\u043A\u0438 \u043F\u043E \u043F\u0440\u044F\u043C\u043E\u0439", hintEn: "2 orthogonal steps", icon: "\u26A1" },
    shadow: { titleRu: "\u0422\u0435\u043D\u044C", titleEn: "Shadow", hintRu: "1 \u043A\u043B\u0435\u0442\u043A\u0430 \u043F\u043E \u0434\u0438\u0430\u0433\u043E\u043D\u0430\u043B\u0438 \u0438\u043B\u0438 \u043F\u0440\u044F\u043C\u043E", hintEn: "1 diagonal or orthogonal step", icon: "\u{1F312}" }
  };
  function cardInfo(s, card) {
    const info = CARD_INFO[card];
    return { title: tr(s, info.titleRu, info.titleEn), hint: tr(s, info.hintRu, info.hintEn), icon: info.icon };
  }
  function shuffledDeck(rng) {
    const deck = ["scout", "charge", "shadow", "scout", "charge", "shadow", "scout", "charge", "shadow"];
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }
  function drawCard(player, rng) {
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
  function key(cell) {
    return `${cell.x},${cell.y}`;
  }
  function hasCrystal(ctx, cell) {
    return ctx.state.crystals.includes(key(cell));
  }
  function inBounds(cell) {
    return cell.x >= 0 && cell.x < WIDTH && cell.y >= 0 && cell.y < WIDTH;
  }
  function blocked(cell) {
    const terrain = TERRAIN[cell.y]?.[cell.x];
    return terrain === "water" || terrain === "mountain";
  }
  function occupied(ctx, cell, exceptId) {
    return ctx.state.order.some((id) => id !== exceptId && ctx.state.players[id]?.x === cell.x && ctx.state.players[id]?.y === cell.y);
  }
  function validMoves(ctx, playerId, card) {
    const player = ctx.state.players[playerId];
    if (!player) return [];
    const candidates = [];
    const directions = card === "shadow" ? [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] : [[0, -1], [-1, 0], [1, 0], [0, 1]];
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
  function activePlayer(ctx) {
    return ctx.state.order[ctx.state.activeIndex];
  }
  function playerName(ctx, id) {
    return ctx.players.find((p) => p.id === id)?.name ?? ctx.state.players[id]?.name ?? tr(ctx.state, "\u0418\u0433\u0440\u043E\u043A", "Player");
  }
  function advanceTurn(ctx) {
    const s = ctx.state;
    if (s.order.length < 2) {
      s.phase = "waiting";
      s.selectedIndex = null;
      return;
    }
    s.activeIndex = (s.activeIndex + 1) % s.order.length;
    if (s.activeIndex === 0) s.round += 1;
    s.selectedIndex = null;
    s.phase = s.round > MAX_ROUNDS ? "finished" : "choose-card";
  }
  var game = {
    id: "crown-shards",
    title: "\u041E\u0441\u043A\u043E\u043B\u043A\u0438 \u043A\u043E\u0440\u043E\u043D\u044B",
    description: "\u0422\u0430\u043A\u0442\u0438\u043A\u0430 \u043D\u0430 \u043F\u043E\u043B\u0435 5\xD75: \u0440\u0430\u0437\u044B\u0433\u0440\u044B\u0432\u0430\u0439 \u043A\u0430\u0440\u0442\u044B \u043F\u0435\u0440\u0435\u043C\u0435\u0449\u0435\u043D\u0438\u044F \u0438 \u0441\u043E\u0431\u0438\u0440\u0430\u0439 \u043A\u0440\u0438\u0441\u0442\u0430\u043B\u043B\u044B.",
    icon: "\u{1F48E}",
    minPlayers: 2,
    maxPlayers: 4,
    setup() {
      return { language: "ru", players: {}, crystals: [...CRYSTALS], order: [], activeIndex: 0, round: 1, phase: "waiting", selectedIndex: null };
    },
    onJoin(ctx, player) {
      const s = ctx.state;
      if (s.phase === "finished") return;
      if (s.order.length >= 4) return;
      const spawn = SPAWNS.find((cell) => !s.order.some((id) => s.players[id]?.x === cell.x && s.players[id]?.y === cell.y));
      if (!spawn) return;
      const deck = shuffledDeck(ctx.rng);
      const hand = ["scout", "charge", "shadow"].map((card) => {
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
      if (s.order.length === 0) {
        s.activeIndex = 0;
        s.phase = "waiting";
        return;
      }
      if (index < s.activeIndex) s.activeIndex -= 1;
      if (wasActive) {
        if (s.activeIndex >= s.order.length) {
          s.activeIndex = 0;
          s.round += 1;
        }
        s.selectedIndex = null;
        s.phase = s.order.length < 2 ? "waiting" : s.round > MAX_ROUNDS ? "finished" : "choose-card";
      } else if (s.order.length < 2) {
        s.phase = "waiting";
        s.selectedIndex = null;
      }
    },
    onAction(ctx, action) {
      const s = ctx.state;
      if (action.type === "language" && s.phase === "waiting" && (action.payload === "ru" || action.payload === "en")) {
        s.language = action.payload;
        return;
      }
      if (!ctx.playerIds.includes(action.playerId) || activePlayer(ctx) !== action.playerId) return;
      if (s.phase === "choose-card" && action.type === "play-card") {
        const index = Number(action.payload);
        const player2 = s.players[action.playerId];
        if (!player2 || !Number.isInteger(index) || index < 0 || index >= player2.hand.length) return;
        s.selectedIndex = index;
        s.phase = "choose-move";
        if (validMoves(ctx, action.playerId, player2.hand[index]).length === 0) {
          player2.discard.push(player2.hand.splice(index, 1)[0]);
          drawCard(player2, ctx.rng);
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
      if (crystalIndex >= 0) {
        s.crystals.splice(crystalIndex, 1);
        player.score += 1;
      }
      player.discard.push(player.hand.splice(s.selectedIndex, 1)[0]);
      drawCard(player, ctx.rng);
      if (player.score >= GOAL) {
        s.phase = "finished";
        s.selectedIndex = null;
        return;
      }
      advanceTurn(ctx);
    },
    render(ctx) {
      const players = {};
      for (const p of ctx.players) {
        players[p.id] = { ...renderPhone(ctx, p.id), key: `language:${ctx.state.language}` };
      }
      return { public: renderTv(ctx), players };
    }
  };
  function terrainIcon(terrain) {
    if (terrain === "forest") return "\u{1F332}";
    if (terrain === "water") return "\u{1F30A}";
    if (terrain === "mountain") return "\u26F0\uFE0F";
    if (terrain === "ruins") return "\u{1F3DB}\uFE0F";
    return "\u{1F33F}";
  }
  function boardRows(ctx) {
    const rows = [row([text(" "), ...["A", "B", "C", "D", "E"].map((v) => text(v, { size: "s", color: "#AAB6C8" }))], { gap: 16 })];
    for (let y = 0; y < WIDTH; y++) {
      const cells = [text(String(y + 1), { size: "s", color: "#AAB6C8" })];
      for (let x = 0; x < WIDTH; x++) {
        const id = ctx.state.order.find((pid) => ctx.state.players[pid]?.x === x && ctx.state.players[pid]?.y === y);
        const playerIndex = id ? ctx.state.order.indexOf(id) : -1;
        const icon = id ? TOKENS[playerIndex] : hasCrystal(ctx, { x, y }) ? "\u{1F48E}" : terrainIcon(TERRAIN[y][x]);
        cells.push(text(icon, { size: "l" }));
      }
      rows.push(row(cells, { gap: 12 }));
    }
    return rows;
  }
  function renderTv(ctx) {
    const s = ctx.state;
    const current = activePlayer(ctx);
    const currentName = current ? playerName(ctx, current) : "\u2014";
    const score = s.order.map((id, i) => row([
      text(`${TOKENS[i]} ${playerName(ctx, id)}`, { weight: id === current ? "bold" : "normal" }),
      text(`\u{1F48E} ${s.players[id]?.score ?? 0}`, { color: "#F5C451", weight: "bold" })
    ], { gap: 6 }));
    const headline = s.phase === "finished" ? tr(s, "\u041A\u043E\u0440\u043E\u043D\u0430 \u043D\u0430\u0439\u0434\u0435\u043D\u0430!", "Crown found!") : s.phase === "waiting" ? tr(s, "\u0416\u0434\u0451\u043C \u0438\u0433\u0440\u043E\u043A\u043E\u0432", "Waiting for players") : tr(s, `\u0425\u043E\u0434: ${currentName}`, `Turn: ${currentName}`);
    const nodes = [
      text(tr(s, "\u041E\u0441\u043A\u043E\u043B\u043A\u0438 \u043A\u043E\u0440\u043E\u043D\u044B", "Crown Shards"), { size: "xl", weight: "bold" }),
      text(tr(s, `${headline} \xB7 \u043A\u0440\u0443\u0433 ${Math.min(s.round, MAX_ROUNDS)} / ${MAX_ROUNDS}`, `${headline} \xB7 round ${Math.min(s.round, MAX_ROUNDS)} / ${MAX_ROUNDS}`), { size: "l" }),
      ...score,
      spacer(8),
      ...boardRows(ctx)
    ];
    nodes.push(text(tr(s, "\u{1F33F} \u0440\u0430\u0432\u043D\u0438\u043D\u0430   \u{1F332} \u043B\u0435\u0441   \u{1F30A} \u0432\u043E\u0434\u0430   \u26F0\uFE0F \u0433\u043E\u0440\u044B   \u{1F3DB}\uFE0F \u0440\u0443\u0438\u043D\u044B   \u{1F48E} \u043A\u0440\u0438\u0441\u0442\u0430\u043B\u043B", "\u{1F33F} plain   \u{1F332} forest   \u{1F30A} water   \u26F0\uFE0F mountain   \u{1F3DB}\uFE0F ruins   \u{1F48E} crystal"), { size: "s", color: "#AAB6C8" }));
    nodes.push(text(s.phase === "finished" ? winnerText(ctx) : tr(s, "\u0421\u043E\u0431\u0435\u0440\u0438 3 \u043A\u0440\u0438\u0441\u0442\u0430\u043B\u043B\u0430. \u0412\u043E\u0434\u0430 \u0438 \u0433\u043E\u0440\u044B \u0437\u0430\u043A\u0440\u044B\u0432\u0430\u044E\u0442 \u043F\u0443\u0442\u044C.", "Collect 3 crystals. Water and mountains block the path."), { size: "m", color: "#AAB6C8" }));
    return column(nodes, { gap: 8 });
  }
  function winnerText(ctx) {
    const s = ctx.state;
    const max = Math.max(0, ...s.order.map((id) => s.players[id]?.score ?? 0));
    const winners = s.order.filter((id) => s.players[id]?.score === max);
    const names = winners.map((id) => playerName(ctx, id));
    if (s.language === "en") {
      const crystalWord2 = max === 1 ? "crystal" : "crystals";
      return `${names.join(" and ")} \u2014 ${max} ${crystalWord2}!`;
    }
    const crystalWord = max === 1 ? "\u043A\u0440\u0438\u0441\u0442\u0430\u043B\u043B" : max > 1 && max < 5 ? "\u043A\u0440\u0438\u0441\u0442\u0430\u043B\u043B\u0430" : "\u043A\u0440\u0438\u0441\u0442\u0430\u043B\u043B\u043E\u0432";
    return `${names.join(" \u0438 ")} \u2014 ${max} ${crystalWord}!`;
  }
  function renderPhone(ctx, id) {
    const s = ctx.state;
    const player = s.players[id];
    if (!player) return column([text(tr(s, "\u0418\u0433\u0440\u0430\u044E\u0442 4 \u0443\u0447\u0430\u0441\u0442\u043D\u0438\u043A\u0430", "4 players are in the match")), text(tr(s, "\u0422\u044B \u043C\u043E\u0436\u0435\u0448\u044C \u043F\u0440\u0438\u0441\u043E\u0435\u0434\u0438\u043D\u0438\u0442\u044C\u0441\u044F \u043A \u0441\u043B\u0435\u0434\u0443\u044E\u0449\u0435\u0439 \u043F\u0430\u0440\u0442\u0438\u0438.", "You can join the next match."))], { gap: 12 });
    if (s.phase === "finished") return column([text(tr(s, "\u041F\u0430\u0440\u0442\u0438\u044F \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043D\u0430", "Game over"), { size: "l", weight: "bold" }), text(winnerText(ctx))], { gap: 12 });
    if (s.phase === "waiting") {
      return column([
        text(tr(s, "\u041E\u0441\u043A\u043E\u043B\u043A\u0438 \u043A\u043E\u0440\u043E\u043D\u044B", "Crown Shards"), { size: "xl", weight: "bold" }),
        text(tr(s, "\u041D\u0443\u0436\u0435\u043D \u0435\u0449\u0451 \u043E\u0434\u0438\u043D \u0438\u0433\u0440\u043E\u043A", "Waiting for another player"), { color: "#AAB6C8" }),
        text(tr(s, "\u041A\u0430\u0440\u0442\u044B \u0443\u0436\u0435 \u0433\u043E\u0442\u043E\u0432\u044B. \u0418\u0433\u0440\u0430 \u043D\u0430\u0447\u043D\u0451\u0442\u0441\u044F, \u043A\u043E\u0433\u0434\u0430 \u043F\u0440\u0438\u0441\u043E\u0435\u0434\u0438\u043D\u0438\u0442\u0441\u044F \u0432\u0442\u043E\u0440\u043E\u0439 \u0443\u0447\u0430\u0441\u0442\u043D\u0438\u043A.", "Your cards are ready. The game starts when a second player joins."), { size: "s" }),
        row([
          button("\u0420\u0443\u0441\u0441\u043A\u0438\u0439", "language", { payload: "ru", variant: s.language === "ru" ? "primary" : "ghost", disabled: s.language === "ru" }),
          button("English", "language", { payload: "en", variant: s.language === "en" ? "primary" : "ghost", disabled: s.language === "en" })
        ], { gap: 8 })
      ], { gap: 12 });
    }
    const isMyTurn = activePlayer(ctx) === id;
    const children = [text(tr(s, `\u0422\u0432\u043E\u0439 \u0441\u0447\u0451\u0442: ${player.score} \u{1F48E}`, `Your score: ${player.score} \u{1F48E}`), { size: "l", weight: "bold" })];
    if (!isMyTurn) {
      children.push(text(tr(s, `\u0425\u043E\u0434 \u0438\u0433\u0440\u043E\u043A\u0430 ${playerName(ctx, activePlayer(ctx) ?? "")}`, `${playerName(ctx, activePlayer(ctx) ?? "")}'s turn`), { color: "#AAB6C8" }));
      children.push(text(tr(s, "\u041A\u0430\u0440\u0442\u044B \u043E\u0441\u0442\u0430\u044E\u0442\u0441\u044F \u0443 \u0442\u0435\u0431\u044F \u0434\u043E \u0441\u043B\u0435\u0434\u0443\u044E\u0449\u0435\u0433\u043E \u0445\u043E\u0434\u0430.", "Your cards stay in hand until your next turn."), { size: "s" }));
      return column(children, { gap: 12 });
    }
    if (s.phase === "choose-move" && s.selectedIndex !== null) {
      const info = cardInfo(s, player.hand[s.selectedIndex]);
      children.push(text(tr(s, `${info.icon} ${info.title}: \u0432\u044B\u0431\u0435\u0440\u0438 \u043A\u043B\u0435\u0442\u043A\u0443`, `${info.icon} ${info.title}: choose a cell`), { size: "l", weight: "bold" }));
      const options = validMoves(ctx, id, player.hand[s.selectedIndex]);
      for (const cell of options) children.push(button(`${"ABCDE"[cell.x]}${cell.y + 1}  \xB7  ${terrainIcon(TERRAIN[cell.y][cell.x])}${hasCrystal(ctx, cell) ? " \u{1F48E}" : ""}`, "move", { payload: key(cell), variant: "primary" }));
      return column(children, { gap: 10 });
    }
    children.push(text(tr(s, "\u0412\u044B\u0431\u0435\u0440\u0438 \u043A\u0430\u0440\u0442\u0443 \u0434\u043B\u044F \u0445\u043E\u0434\u0430", "Choose a card to play"), { size: "l", weight: "bold" }));
    player.hand.forEach((card, index) => {
      const info = cardInfo(s, card);
      children.push(button(`${info.icon}  ${info.title} \xB7 ${info.hint}`, "play-card", { payload: String(index), variant: "primary" }));
    });
    return column(children, { gap: 12 });
  }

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
  globalThis.__gameMeta = { "id": "crown-shards", "title": "\u041E\u0441\u043A\u043E\u043B\u043A\u0438 \u043A\u043E\u0440\u043E\u043D\u044B", "description": "\u0422\u0430\u043A\u0442\u0438\u043A\u0430 \u043D\u0430 \u043F\u043E\u043B\u0435 5\xD75: \u0440\u0430\u0437\u044B\u0433\u0440\u044B\u0432\u0430\u0439 \u043A\u0430\u0440\u0442\u044B \u043F\u0435\u0440\u0435\u043C\u0435\u0449\u0435\u043D\u0438\u044F \u0438 \u0441\u043E\u0431\u0438\u0440\u0430\u0439 \u043A\u0440\u0438\u0441\u0442\u0430\u043B\u043B\u044B.", "icon": "\u{1F48E}", "minPlayers": 2, "maxPlayers": 4 };
  globalThis.__gameAssets = game.assets || {};
  globalThis.__createRuntime = function(seed) {
    return new GameRuntime(game, { seed });
  };
})();
/*!__GAME_META__:eyJpZCI6ImNyb3duLXNoYXJkcyIsInRpdGxlIjoi0J7RgdC60L7Qu9C60Lgg0LrQvtGA0L7QvdGLIiwiZGVzY3JpcHRpb24iOiLQotCw0LrRgtC40LrQsCDQvdCwINC/0L7Qu9C1IDXDlzU6INGA0LDQt9GL0LPRgNGL0LLQsNC5INC60LDRgNGC0Ysg0L/QtdGA0LXQvNC10YnQtdC90LjRjyDQuCDRgdC+0LHQuNGA0LDQuSDQutGA0LjRgdGC0LDQu9C70YsuIiwiaWNvbiI6IvCfko4iLCJtaW5QbGF5ZXJzIjoyLCJtYXhQbGF5ZXJzIjo0fQ==__*/
