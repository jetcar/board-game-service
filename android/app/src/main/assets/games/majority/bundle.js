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

  // src/games/majority/index.ts
  var tr = (s, ru, en) => s.language === "en" ? en : ru;
  var TOTAL_ROUNDS = 3;
  var REVEAL_MS = 2500;
  var QUESTIONS = [
    { prompt: "\u041A\u043E\u0448\u043A\u0438 \u0438\u043B\u0438 \u0441\u043E\u0431\u0430\u043A\u0438?", a: "\u041A\u043E\u0448\u043A\u0438", b: "\u0421\u043E\u0431\u0430\u043A\u0438" },
    { prompt: "\u0427\u0430\u0439 \u0438\u043B\u0438 \u043A\u043E\u0444\u0435?", a: "\u0427\u0430\u0439", b: "\u041A\u043E\u0444\u0435" },
    { prompt: "\u041F\u0438\u0446\u0446\u0430 \u0438\u043B\u0438 \u0441\u0443\u0448\u0438?", a: "\u041F\u0438\u0446\u0446\u0430", b: "\u0421\u0443\u0448\u0438" },
    { prompt: "\u041B\u0435\u0442\u043E \u0438\u043B\u0438 \u0437\u0438\u043C\u0430?", a: "\u041B\u0435\u0442\u043E", b: "\u0417\u0438\u043C\u0430" },
    { prompt: "\u041C\u043E\u0440\u0435 \u0438\u043B\u0438 \u0433\u043E\u0440\u044B?", a: "\u041C\u043E\u0440\u0435", b: "\u0413\u043E\u0440\u044B" },
    { prompt: "\u0423\u0442\u0440\u043E \u0438\u043B\u0438 \u0432\u0435\u0447\u0435\u0440?", a: "\u0423\u0442\u0440\u043E", b: "\u0412\u0435\u0447\u0435\u0440" }
  ];
  var QUESTIONS_EN = [
    { prompt: "Cats or dogs?", a: "Cats", b: "Dogs" },
    { prompt: "Tea or coffee?", a: "Tea", b: "Coffee" },
    { prompt: "Pizza or sushi?", a: "Pizza", b: "Sushi" },
    { prompt: "Summer or winter?", a: "Summer", b: "Winter" },
    { prompt: "Sea or mountains?", a: "Sea", b: "Mountains" },
    { prompt: "Morning or evening?", a: "Morning", b: "Evening" }
  ];
  function isOption(v) {
    return v === "A" || v === "B";
  }
  function questionFor(s) {
    return s.questions[s.round] ?? s.questions[0];
  }
  function playerName(ctx, id) {
    return ctx.players.find((p) => p.id === id)?.name ?? id;
  }
  var game = {
    id: "majority",
    title: "\u0423\u0433\u0430\u0434\u0430\u0439 \u0431\u043E\u043B\u044C\u0448\u0438\u043D\u0441\u0442\u0432\u043E",
    description: "\u0413\u043E\u043B\u043E\u0441\u0443\u0439 \u0437\u0430 \u0432\u0430\u0440\u0438\u0430\u043D\u0442, \u043A\u043E\u0442\u043E\u0440\u044B\u0439 \u0432\u044B\u0431\u0435\u0440\u0435\u0442 \u0431\u043E\u043B\u044C\u0448\u0438\u043D\u0441\u0442\u0432\u043E.",
    icon: "\u{1F5F3}\uFE0F",
    minPlayers: 3,
    maxPlayers: 8,
    setup() {
      return {
        phase: "voting",
        language: "ru",
        round: 0,
        scores: {},
        votes: {},
        majority: null,
        counts: { A: 0, B: 0 },
        questions: QUESTIONS
      };
    },
    onJoin(ctx, player) {
      const s = ctx.state;
      if (s.scores[player.id] === void 0) s.scores[player.id] = 0;
    },
    onAction(ctx, action) {
      const s = ctx.state;
      if (action.type === "language" && (action.payload === "ru" || action.payload === "en")) {
        s.language = action.payload;
        s.questions = action.payload === "en" ? QUESTIONS_EN : QUESTIONS;
        return;
      }
      if (s.phase !== "voting") return;
      if (action.type !== "vote") return;
      if (!isOption(action.payload)) return;
      if (!ctx.playerIds.includes(action.playerId)) return;
      if (s.votes[action.playerId] !== void 0) return;
      s.votes[action.playerId] = action.payload;
      const allVoted = ctx.playerIds.every((id) => s.votes[id] !== void 0);
      if (!allVoted) return;
      const counts = { A: 0, B: 0 };
      for (const id of ctx.playerIds) {
        const v = s.votes[id];
        if (v === "A") counts.A += 1;
        else if (v === "B") counts.B += 1;
      }
      s.counts = counts;
      let majority;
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
    render(ctx) {
      const s = ctx.state;
      const players = {};
      for (const id of ctx.playerIds) players[id] = renderPhone(ctx, id);
      return { public: renderPublic(ctx), players };
    }
  };
  function renderPublic(ctx) {
    const s = ctx.state;
    if (s.phase === "finished") return renderFinished(ctx);
    const q = questionFor(s);
    const roundLabel = tr(s, `\u0420\u0430\u0443\u043D\u0434 ${s.round + 1} \u0438\u0437 ${TOTAL_ROUNDS}`, `Round ${s.round + 1} of ${TOTAL_ROUNDS}`);
    if (s.phase === "voting") {
      const voted = ctx.playerIds.filter((id) => s.votes[id] !== void 0).length;
      return column(
        [
          text(tr(s, "\u0423\u0433\u0430\u0434\u0430\u0439 \u0431\u043E\u043B\u044C\u0448\u0438\u043D\u0441\u0442\u0432\u043E", "Guess the Majority"), { size: "xl", weight: "bold" }),
          text(roundLabel, { size: "l" }),
          spacer(8),
          text(q.prompt, { size: "l", weight: "bold" }),
          text(`A: ${q.a}`, { size: "m" }),
          text(`B: ${q.b}`, { size: "m" }),
          spacer(12),
          text(tr(s, `\u0433\u043E\u043B\u043E\u0441\u0443\u044E\u0442: ${voted}/${ctx.playerCount}`, `voted: ${voted}/${ctx.playerCount}`), { size: "m" })
        ],
        { gap: 12 }
      );
    }
    const winnerLabel = s.majority === null ? tr(s, "\u041D\u0438\u0447\u044C\u044F", "Draw") : tr(s, `\u041F\u043E\u0431\u0435\u0434\u0438\u043B\u043E: ${s.majority === "A" ? q.a : q.b}`, `Winner: ${s.majority === "A" ? q.a : q.b}`);
    return column(
      [
        text(tr(s, "\u0423\u0433\u0430\u0434\u0430\u0439 \u0431\u043E\u043B\u044C\u0448\u0438\u043D\u0441\u0442\u0432\u043E", "Guess the Majority"), { size: "xl", weight: "bold" }),
        text(tr(s, `${roundLabel} \u2014 \u0440\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442`, `${roundLabel} \u2014 result`), { size: "l" }),
        spacer(8),
        text(q.prompt, { size: "l", weight: "bold" }),
        row([text(`A: ${q.a}`, { size: "m" }), text(String(s.counts.A), { size: "xl", weight: "bold" })], { gap: 12 }),
        row([text(`B: ${q.b}`, { size: "m" }), text(String(s.counts.B), { size: "xl", weight: "bold" })], { gap: 12 }),
        spacer(8),
        text(winnerLabel, { size: "l", weight: "bold" })
      ],
      { gap: 12 }
    );
  }
  function renderFinished(ctx) {
    const s = ctx.state;
    const sorted = [...ctx.players].sort((x, y) => (s.scores[y.id] ?? 0) - (s.scores[x.id] ?? 0));
    const rows = sorted.map(
      (p) => row(
        [
          text(p.name, { weight: "bold" }),
          text(tr(s, `\u043E\u0447\u043A\u0438: ${s.scores[p.id] ?? 0}`, `score: ${s.scores[p.id] ?? 0}`), { size: "l" })
        ],
        { gap: 12 }
      )
    );
    return column(
      [
        text(tr(s, "\u0423\u0433\u0430\u0434\u0430\u0439 \u0431\u043E\u043B\u044C\u0448\u0438\u043D\u0441\u0442\u0432\u043E", "Guess the Majority"), { size: "xl", weight: "bold" }),
        text(tr(s, "\u0418\u0442\u043E\u0433\u0438", "Results"), { size: "l", weight: "bold" }),
        ...rows,
        spacer(12),
        text(tr(s, "\u0418\u0433\u0440\u0430 \u043E\u043A\u043E\u043D\u0447\u0435\u043D\u0430", "Game over"), { size: "l", weight: "bold" })
      ],
      { gap: 12 }
    );
  }
  function renderPhone(ctx, id) {
    const s = ctx.state;
    if (s.phase === "finished") return renderPhoneFinished(ctx, id);
    const q = questionFor(s);
    const myVote = s.votes[id];
    const children = [
      row(
        [
          button("\u0420\u0443\u0441\u0441\u043A\u0438\u0439", "language", { payload: "ru", disabled: s.language === "ru" }),
          button("English", "language", { payload: "en", disabled: s.language === "en" })
        ],
        { gap: 8 }
      ),
      text(playerName(ctx, id), { size: "l", weight: "bold" }),
      text(tr(s, `\u041E\u0447\u043A\u0438: ${s.scores[id] ?? 0}`, `Score: ${s.scores[id] ?? 0}`), { size: "m" }),
      spacer(4),
      text(q.prompt, { size: "l", weight: "bold" })
    ];
    if (s.phase === "voting") {
      if (myVote === void 0) {
        children.push(button(`A: ${q.a}`, "vote", { variant: "primary", payload: "A" }));
        children.push(button(`B: ${q.b}`, "vote", { variant: "primary", payload: "B" }));
      } else {
        children.push(
          text(tr(s, `\u0422\u0432\u043E\u0439 \u0432\u044B\u0431\u043E\u0440: ${myVote === "A" ? q.a : q.b}`, `Your pick: ${myVote === "A" ? q.a : q.b}`), {
            weight: "bold"
          })
        );
        children.push(button(`A: ${q.a}`, "vote", { variant: "ghost", payload: "A", disabled: true }));
        children.push(button(`B: ${q.b}`, "vote", { variant: "ghost", payload: "B", disabled: true }));
      }
    } else {
      children.push(text(`A: ${q.a} \u2014 ${s.counts.A}`, { size: "m" }));
      children.push(text(`B: ${q.b} \u2014 ${s.counts.B}`, { size: "m" }));
      if (s.majority === null) {
        children.push(text(tr(s, "\u041D\u0438\u0447\u044C\u044F \u2014 \u043D\u0438\u043A\u0442\u043E \u043D\u0435 \u043F\u043E\u043B\u0443\u0447\u0430\u0435\u0442 \u043E\u0447\u043A\u043E", "Draw \u2014 nobody scores")));
      } else if (myVote === s.majority) {
        children.push(text(tr(s, "\u0422\u044B \u0443\u0433\u0430\u0434\u0430\u043B \u0431\u043E\u043B\u044C\u0448\u0438\u043D\u0441\u0442\u0432\u043E! +1", "You guessed the majority! +1"), { weight: "bold" }));
      } else {
        children.push(text(tr(s, "\u0422\u044B \u043D\u0435 \u0443\u0433\u0430\u0434\u0430\u043B \u0431\u043E\u043B\u044C\u0448\u0438\u043D\u0441\u0442\u0432\u043E", "You missed the majority")));
      }
    }
    return column(children, { gap: 12, key: `language:${s.language}` });
  }
  function renderPhoneFinished(ctx, id) {
    const s = ctx.state;
    const sorted = [...ctx.players].sort((x, y) => (s.scores[y.id] ?? 0) - (s.scores[x.id] ?? 0));
    const rows = sorted.map(
      (p) => row(
        [
          text(p.name, { weight: p.id === id ? "bold" : "normal" }),
          text(tr(s, `\u043E\u0447\u043A\u0438: ${s.scores[p.id] ?? 0}`, `score: ${s.scores[p.id] ?? 0}`))
        ],
        { gap: 12 }
      )
    );
    return column(
      [
        text(playerName(ctx, id), { size: "l", weight: "bold" }),
        text(tr(s, `\u0422\u0432\u043E\u0439 \u0438\u0442\u043E\u0433: ${s.scores[id] ?? 0} \u043E\u0447\u043A\u043E\u0432`, `Your total: ${s.scores[id] ?? 0} points`), { size: "l" }),
        spacer(4),
        text(tr(s, "\u0418\u0442\u043E\u0433\u0438", "Results"), { size: "l", weight: "bold" }),
        ...rows,
        spacer(8),
        text(tr(s, "\u0418\u0433\u0440\u0430 \u043E\u043A\u043E\u043D\u0447\u0435\u043D\u0430", "Game over"), { weight: "bold" })
      ],
      { gap: 12, key: `language:${s.language}` }
    );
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
  globalThis.__gameMeta = { "id": "majority", "title": "\u0423\u0433\u0430\u0434\u0430\u0439 \u0431\u043E\u043B\u044C\u0448\u0438\u043D\u0441\u0442\u0432\u043E", "description": "\u0413\u043E\u043B\u043E\u0441\u0443\u0439 \u0437\u0430 \u0432\u0430\u0440\u0438\u0430\u043D\u0442, \u043A\u043E\u0442\u043E\u0440\u044B\u0439 \u0432\u044B\u0431\u0435\u0440\u0435\u0442 \u0431\u043E\u043B\u044C\u0448\u0438\u043D\u0441\u0442\u0432\u043E.", "icon": "\u{1F5F3}\uFE0F", "minPlayers": 3, "maxPlayers": 8 };
  globalThis.__gameAssets = game.assets || {};
  globalThis.__createRuntime = function(seed) {
    return new GameRuntime(game, { seed });
  };
})();
/*!__GAME_META__:eyJpZCI6Im1ham9yaXR5IiwidGl0bGUiOiLQo9Cz0LDQtNCw0Lkg0LHQvtC70YzRiNC40L3RgdGC0LLQviIsImRlc2NyaXB0aW9uIjoi0JPQvtC70L7RgdGD0Lkg0LfQsCDQstCw0YDQuNCw0L3Rgiwg0LrQvtGC0L7RgNGL0Lkg0LLRi9Cx0LXRgNC10YIg0LHQvtC70YzRiNC40L3RgdGC0LLQvi4iLCJpY29uIjoi8J+Xs++4jyIsIm1pblBsYXllcnMiOjMsIm1heFBsYXllcnMiOjh9__*/
