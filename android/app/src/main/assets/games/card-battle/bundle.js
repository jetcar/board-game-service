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

  // src/games/card-battle/index.ts
  var SUITS = ["\u2660", "\u2665", "\u2666", "\u2663"];
  var RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
  var tr = (s, ru, en) => s.language === "en" ? en : ru;
  function rankLabel(rank) {
    if (rank === 14) return "A";
    if (rank === 13) return "K";
    if (rank === 12) return "Q";
    if (rank === 11) return "J";
    return String(rank);
  }
  function deal(rng) {
    const rank = RANKS[Math.floor(rng() * RANKS.length)];
    const suit = SUITS[Math.floor(rng() * SUITS.length)];
    return { rank, suit, label: rankLabel(rank) };
  }
  function playerName(ctx, id) {
    return ctx.players.find((p) => p.id === id)?.name ?? id;
  }
  var game = {
    id: "card-battle",
    title: "\u0411\u043E\u043B\u044C\u0448\u0435 \u043A\u0430\u0440\u0442\u0430",
    description: "\u041A\u0430\u0436\u0434\u044B\u0439 \u0442\u0430\u0439\u043D\u043E \u043F\u043E\u043B\u0443\u0447\u0430\u0435\u0442 \u043A\u0430\u0440\u0442\u0443 \u2014 \u0443 \u043A\u043E\u0433\u043E \u0432\u044B\u0448\u0435, \u0442\u043E\u0442 \u0437\u0430\u0431\u0438\u0440\u0430\u0435\u0442 \u0440\u0430\u0443\u043D\u0434.",
    icon: "\u{1F0CF}",
    minPlayers: 2,
    maxPlayers: 8,
    setup() {
      return { round: 0, players: {}, order: [], phase: "playing", roundWinner: null, language: "ru" };
    },
    onJoin(ctx, player) {
      const s = ctx.state;
      if (!s.players[player.id]) {
        s.players[player.id] = { card: null, revealed: false, score: 0 };
        s.order.push(player.id);
      }
      const p = s.players[player.id];
      if (s.phase === "playing" && !p.card) p.card = deal(ctx.rng);
    },
    onAction(ctx, action) {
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
      let winner = null;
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
      }, 3e3);
    },
    render(ctx) {
      const s = ctx.state;
      const players = {};
      for (const id of s.order) players[id] = renderPhone(ctx, id);
      return { public: renderPublic(ctx), players };
    }
  };
  function renderPublic(ctx) {
    const s = ctx.state;
    const children = [
      text(tr(s, "\u0411\u043E\u043B\u044C\u0448\u0435 \u043A\u0430\u0440\u0442\u0430", "High Card"), { size: "xl", weight: "bold" }),
      text(
        s.phase === "playing" ? tr(s, `\u0420\u0430\u0443\u043D\u0434 ${s.round + 1} \u2014 \u0432\u0441\u043A\u0440\u044B\u0432\u0430\u0439\u0442\u0435 \u043A\u0430\u0440\u0442\u044B`, `Round ${s.round + 1} \u2014 reveal your cards`) : tr(s, `\u0420\u0430\u0443\u043D\u0434 ${s.round + 1} \u2014 \u0440\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442`, `Round ${s.round + 1} \u2014 result`),
        { size: "l" }
      ),
      spacer(8)
    ];
    for (const id of s.order) {
      const p = s.players[id];
      if (!p) continue;
      const shown = p.revealed && p.card ? `${p.card.label}${p.card.suit}` : "\u{1F0A0}";
      const trophy = s.phase === "revealed" && s.roundWinner === id ? " \u{1F3C6}" : "";
      children.push(
        row(
          [
            text(playerName(ctx, id), { weight: "bold" }),
            text(shown + trophy, { size: "l" }),
            text(tr(s, `\u043E\u0447\u043A\u0438: ${p.score}`, `score: ${p.score}`))
          ],
          { gap: 20 }
        )
      );
    }
    if (s.phase === "playing") {
      children.push(spacer(12));
      children.push(
        text(tr(s, "\u041D\u0430\u0436\u043C\u0438\u0442\u0435 \xAB\u0412\u0441\u043A\u0440\u044B\u0442\u044C \u043A\u0430\u0440\u0442\u0443\xBB \u043D\u0430 \u0442\u0435\u043B\u0435\u0444\u043E\u043D\u0435", 'Tap "Reveal card" on your phone'), {
          size: "s",
          color: "#8b98b8"
        })
      );
    }
    return column(children, { gap: 12, key: `language:${s.language}` });
  }
  function renderPhone(ctx, id) {
    const s = ctx.state;
    const p = s.players[id];
    const children = [
      row(
        [
          button("\u0420\u0443\u0441\u0441\u043A\u0438\u0439", "language", { payload: "ru", disabled: s.language === "ru" }),
          button("English", "language", { payload: "en", disabled: s.language === "en" })
        ],
        { gap: 8 }
      ),
      text(playerName(ctx, id), { size: "l", weight: "bold" }),
      text(tr(s, `\u041E\u0447\u043A\u0438: ${p.score}`, `Score: ${p.score}`))
    ];
    if (s.phase === "playing") {
      if (!p.revealed) {
        children.push(
          text(
            tr(
              s,
              `\u0422\u0432\u043E\u044F \u043A\u0430\u0440\u0442\u0430: ${p.card?.label ?? "?"}${p.card?.suit ?? ""}`,
              `Your card: ${p.card?.label ?? "?"}${p.card?.suit ?? ""}`
            ),
            { size: "xl", weight: "bold" }
          )
        );
        children.push(button(tr(s, "\u0412\u0441\u043A\u0440\u044B\u0442\u044C \u043A\u0430\u0440\u0442\u0443", "Reveal card"), "reveal", { variant: "primary" }));
      } else {
        children.push(text(tr(s, "\u041A\u0430\u0440\u0442\u0430 \u043E\u0442\u043A\u0440\u044B\u0442\u0430. \u0416\u0434\u0451\u043C \u043E\u0441\u0442\u0430\u043B\u044C\u043D\u044B\u0445\u2026", "Card revealed. Waiting for others\u2026")));
      }
    } else {
      children.push(
        text(
          p.card ? tr(s, `\u0422\u0432\u043E\u044F \u043A\u0430\u0440\u0442\u0430: ${p.card.label}${p.card.suit}`, `Your card: ${p.card.label}${p.card.suit}`) : "\u2014"
        )
      );
      children.push(
        text(
          s.roundWinner === id ? tr(s, "\u0422\u044B \u0432\u044B\u0438\u0433\u0440\u0430\u043B \u0440\u0430\u0443\u043D\u0434! \u{1F3C6}", "You won the round! \u{1F3C6}") : s.roundWinner ? tr(s, `\u0412\u044B\u0438\u0433\u0440\u0430\u043B: ${playerName(ctx, s.roundWinner)}`, `Winner: ${playerName(ctx, s.roundWinner)}`) : tr(s, "\u041D\u0438\u0447\u044C\u044F", "Draw")
        )
      );
      children.push(text(tr(s, "\u0421\u043B\u0435\u0434\u0443\u044E\u0449\u0438\u0439 \u0440\u0430\u0443\u043D\u0434 \u0447\u0435\u0440\u0435\u0437 \u043C\u0433\u043D\u043E\u0432\u0435\u043D\u0438\u0435\u2026", "Next round in a moment\u2026")));
    }
    return column(children, { gap: 12, key: `language:${s.language}` });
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
  globalThis.__gameMeta = { "id": "card-battle", "title": "\u0411\u043E\u043B\u044C\u0448\u0435 \u043A\u0430\u0440\u0442\u0430", "description": "\u041A\u0430\u0436\u0434\u044B\u0439 \u0442\u0430\u0439\u043D\u043E \u043F\u043E\u043B\u0443\u0447\u0430\u0435\u0442 \u043A\u0430\u0440\u0442\u0443 \u2014 \u0443 \u043A\u043E\u0433\u043E \u0432\u044B\u0448\u0435, \u0442\u043E\u0442 \u0437\u0430\u0431\u0438\u0440\u0430\u0435\u0442 \u0440\u0430\u0443\u043D\u0434.", "icon": "\u{1F0CF}", "minPlayers": 2, "maxPlayers": 8 };
  globalThis.__gameAssets = game.assets || {};
  globalThis.__createRuntime = function(seed) {
    return new GameRuntime(game, { seed });
  };
})();
/*!__GAME_META__:eyJpZCI6ImNhcmQtYmF0dGxlIiwidGl0bGUiOiLQkdC+0LvRjNGI0LUg0LrQsNGA0YLQsCIsImRlc2NyaXB0aW9uIjoi0JrQsNC20LTRi9C5INGC0LDQudC90L4g0L/QvtC70YPRh9Cw0LXRgiDQutCw0YDRgtGDIOKAlCDRgyDQutC+0LPQviDQstGL0YjQtSwg0YLQvtGCINC30LDQsdC40YDQsNC10YIg0YDQsNGD0L3QtC4iLCJpY29uIjoi8J+DjyIsIm1pblBsYXllcnMiOjIsIm1heFBsYXllcnMiOjh9__*/
