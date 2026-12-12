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

  // src/games/explain-it/words-en.ts
  var ENGLISH_WORDS = [
    "backpack",
    "pancake",
    "lighthouse",
    "astronaut",
    "snowflake",
    "treehouse",
    "popcorn",
    "rainbow",
    "skateboard",
    "waterfall",
    "campfire",
    "detective",
    "headphones",
    "sandcastle",
    "jellyfish",
    "telescope",
    "birthday",
    "treasure",
    "suitcase",
    "penguin",
    "dragon",
    "umbrella",
    "firefighter",
    "library",
    "volcano",
    "whisper",
    "toothbrush",
    "pirate",
    "roller coaster",
    "hammock",
    "puzzle",
    "cupcake",
    "spaceship",
    "magnet",
    "blanket",
    "butterfly",
    "submarine",
    "snowman",
    "trampoline",
    "sunglasses",
    "giraffe",
    "mailbox",
    "thunder",
    "footprint",
    "keyboard",
    "mermaid",
    "elevator",
    "sleepwalker",
    "picnic",
    "carousel",
    "kangaroo",
    "microphone",
    "fountain",
    "robot",
    "coconut",
    "parachute",
    "windmill",
    "beehive",
    "watermelon",
    "squirrel",
    "drummer",
    "skeleton",
    "fireworks",
    "mirror",
    "flashlight",
    "mountain",
    "sailboat",
    "castle",
    "airport",
    "ice cream",
    "sweater",
    "octopus",
    "scooter",
    "maze",
    "camera",
    "pillow",
    "lobster",
    "scarecrow",
    "raincoat",
    "galaxy",
    "safari",
    "compass",
    "ladder",
    "lemonade",
    "juggler",
    "candle",
    "dinosaur",
    "trumpet",
    "binoculars",
    "avalanche",
    "chess",
    "helmet",
    "caterpillar",
    "bouquet",
    "envelope",
    "pretzel",
    "pyramid",
    "tornado",
    "island",
    "gardener",
    "trophy",
    "orchestra",
    "tent",
    "swan",
    "sunscreen",
    "time machine",
    "traffic light",
    "hot air balloon",
    "shopping cart",
    "magic wand",
    "washing machine",
    "alarm clock",
    "bubble",
    "zipper",
    "fossil",
    "peacock",
    "acorn",
    "snowboard",
    "honey",
    "medal",
    "dentist",
    "trumpeter",
    "cactus",
    "ferry",
    "hedgehog",
    "puppet",
    "satellite",
    "water slide"
  ];

  // src/games/explain-it/words.ts
  var WORDS = [
    "\u0430\u0432\u0442\u043E\u0431\u0443\u0441",
    "\u0430\u043A\u0432\u0430\u0440\u0438\u0443\u043C",
    "\u0430\u043F\u0435\u043B\u044C\u0441\u0438\u043D",
    "\u0430\u044D\u0440\u043E\u043F\u043E\u0440\u0442",
    "\u0431\u0430\u0431\u043E\u0447\u043A\u0430",
    "\u0431\u0430\u0440\u0430\u0431\u0430\u043D",
    "\u0431\u0438\u0431\u043B\u0438\u043E\u0442\u0435\u043A\u0430",
    "\u0431\u0443\u0434\u0438\u043B\u044C\u043D\u0438\u043A",
    "\u0431\u0443\u0442\u0435\u0440\u0431\u0440\u043E\u0434",
    "\u0432\u0435\u043B\u043E\u0441\u0438\u043F\u0435\u0434",
    "\u0432\u0435\u0440\u0442\u043E\u043B\u0451\u0442",
    "\u0432\u043E\u0434\u043E\u043F\u0430\u0434",
    "\u0432\u043E\u043A\u0437\u0430\u043B",
    "\u0432\u043E\u0440\u043E\u0431\u0435\u0439",
    "\u0433\u0430\u0437\u0435\u0442\u0430",
    "\u0433\u0438\u0442\u0430\u0440\u0430",
    "\u0433\u043B\u043E\u0431\u0443\u0441",
    "\u0433\u0440\u0430\u0434\u0443\u0441\u043D\u0438\u043A",
    "\u0434\u0435\u043B\u044C\u0444\u0438\u043D",
    "\u0434\u0438\u0432\u0430\u043D",
    "\u0434\u0438\u0440\u0438\u0436\u0451\u0440",
    "\u0434\u043E\u0436\u0434\u0435\u0432\u0438\u043A",
    "\u0434\u0440\u0430\u043A\u043E\u043D",
    "\u0435\u0436\u0435\u0432\u0438\u043A\u0430",
    "\u0436\u0438\u0440\u0430\u0444",
    "\u0437\u0430\u0432\u0442\u0440\u0430\u043A",
    "\u0437\u0435\u0440\u043A\u0430\u043B\u043E",
    "\u0437\u043E\u043D\u0442\u0438\u043A",
    "\u043A\u0430\u043B\u0435\u043D\u0434\u0430\u0440\u044C",
    "\u043A\u0430\u043A\u0442\u0443\u0441",
    "\u043A\u0430\u0440\u0430\u043D\u0434\u0430\u0448",
    "\u043A\u0430\u0440\u043D\u0430\u0432\u0430\u043B",
    "\u043A\u0430\u0441\u0442\u0440\u044E\u043B\u044F",
    "\u043A\u0435\u043D\u0433\u0443\u0440\u0443",
    "\u043A\u043B\u0430\u0432\u0438\u0430\u0442\u0443\u0440\u0430",
    "\u043A\u043E\u043C\u043F\u0430\u0441",
    "\u043A\u043E\u043D\u0432\u0435\u0440\u0442",
    "\u043A\u043E\u043D\u0444\u0435\u0442\u0430",
    "\u043A\u043E\u0440\u0430\u0431\u043B\u044C",
    "\u043A\u043E\u0440\u043E\u043D\u0430",
    "\u043A\u043E\u0441\u043C\u043E\u043D\u0430\u0432\u0442",
    "\u043A\u043E\u0441\u0442\u0451\u0440",
    "\u043A\u0440\u043E\u043A\u043E\u0434\u0438\u043B",
    "\u043A\u0443\u043A\u0443\u0440\u0443\u0437\u0430",
    "\u043B\u0430\u043C\u043F\u043E\u0447\u043A\u0430",
    "\u043B\u0435\u0441\u0442\u043D\u0438\u0446\u0430",
    "\u043B\u0438\u043C\u043E\u043D\u0430\u0434",
    "\u043C\u0430\u0433\u043D\u0438\u0442",
    "\u043C\u0430\u044F\u043A",
    "\u043C\u0435\u0434\u0430\u043B\u044C",
    "\u043C\u0438\u043A\u0440\u043E\u0444\u043E\u043D",
    "\u043C\u043E\u0440\u043E\u0436\u0435\u043D\u043E\u0435",
    "\u043C\u0443\u0440\u0430\u0432\u0435\u0439",
    "\u043D\u0430\u0443\u0448\u043D\u0438\u043A\u0438",
    "\u043E\u0431\u043B\u0430\u043A\u043E",
    "\u043E\u0434\u0435\u044F\u043B\u043E",
    "\u043E\u043A\u0435\u0430\u043D",
    "\u043E\u0441\u0442\u0440\u043E\u0432",
    "\u043F\u0430\u0432\u043B\u0438\u043D",
    "\u043F\u0430\u0440\u0430\u0448\u044E\u0442",
    "\u043F\u0438\u043D\u0433\u0432\u0438\u043D",
    "\u043F\u0438\u0430\u043D\u0438\u043D\u043E",
    "\u043F\u043E\u0434\u0430\u0440\u043E\u043A",
    "\u043F\u043E\u0434\u0443\u0448\u043A\u0430",
    "\u043F\u043E\u0436\u0430\u0440\u043D\u044B\u0439",
    "\u043F\u043E\u043C\u0438\u0434\u043E\u0440",
    "\u043F\u043E\u0440\u0442\u0444\u0435\u043B\u044C",
    "\u043F\u043E\u0447\u0442\u0430\u043B\u044C\u043E\u043D",
    "\u043F\u0440\u0438\u0432\u0438\u0434\u0435\u043D\u0438\u0435",
    "\u043F\u044B\u043B\u0435\u0441\u043E\u0441",
    "\u0440\u0430\u0434\u0443\u0433\u0430",
    "\u0440\u0430\u043A\u0435\u0442\u0430",
    "\u0440\u044E\u043A\u0437\u0430\u043A",
    "\u0441\u0430\u043C\u043E\u043A\u0430\u0442",
    "\u0441\u0430\u043C\u043E\u043B\u0451\u0442",
    "\u0441\u0432\u0435\u0442\u043E\u0444\u043E\u0440",
    "\u0441\u043A\u043E\u0432\u043E\u0440\u043E\u0434\u0430",
    "\u0441\u043A\u0440\u0438\u043F\u043A\u0430",
    "\u0441\u043D\u0435\u0433\u043E\u0432\u0438\u043A",
    "\u0441\u043E\u043A\u0440\u043E\u0432\u0438\u0449\u0435",
    "\u0442\u0435\u043B\u0435\u0441\u043A\u043E\u043F",
    "\u0442\u0435\u043B\u0435\u0444\u043E\u043D",
    "\u0442\u0435\u0440\u043C\u043E\u043C\u0435\u0442\u0440",
    "\u0442\u043E\u0440\u043D\u0430\u0434\u043E",
    "\u0442\u0440\u0430\u043C\u0432\u0430\u0439",
    "\u0442\u0440\u0435\u0443\u0433\u043E\u043B\u044C\u043D\u0438\u043A",
    "\u0442\u0443\u0440\u0438\u0441\u0442",
    "\u0443\u043B\u0438\u0442\u043A\u0430",
    "\u0444\u043E\u043D\u0430\u0440\u0438\u043A",
    "\u0444\u043E\u0442\u043E\u0433\u0440\u0430\u0444",
    "\u0445\u043E\u043B\u043E\u0434\u0438\u043B\u044C\u043D\u0438\u043A",
    "\u0445\u043E\u043C\u044F\u043A",
    "\u0447\u0435\u0440\u0435\u043F\u0430\u0445\u0430",
    "\u0447\u0435\u043C\u043E\u0434\u0430\u043D",
    "\u0448\u0430\u0445\u043C\u0430\u0442\u044B",
    "\u0448\u043E\u043A\u043E\u043B\u0430\u0434",
    "\u044D\u043A\u0441\u043A\u0430\u0432\u0430\u0442\u043E\u0440",
    "\u044D\u0441\u043A\u0430\u043B\u0430\u0442\u043E\u0440",
    "\u044F\u043A\u043E\u0440\u044C",
    "\u044F\u0449\u0435\u0440\u0438\u0446\u0430",
    "\u0431\u0430\u043B\u043A\u043E\u043D",
    "\u0431\u0430\u0442\u0430\u0440\u0435\u0439\u043A\u0430",
    "\u0431\u0438\u043B\u0435\u0442",
    "\u0431\u043B\u0438\u0437\u043D\u0435\u0446\u044B",
    "\u0432\u0430\u0440\u0435\u0436\u043A\u0430",
    "\u0432\u0435\u0442\u0440\u044F\u043A",
    "\u0432\u043E\u0434\u043E\u043B\u0430\u0437",
    "\u0433\u0430\u043B\u0430\u043A\u0442\u0438\u043A\u0430",
    "\u0433\u043D\u0435\u0437\u0434\u043E",
    "\u0433\u0440\u043E\u043C",
    "\u0434\u0435\u0442\u0435\u043A\u0442\u0438\u0432",
    "\u0434\u0436\u0443\u043D\u0433\u043B\u0438",
    "\u0437\u0430\u043F\u044F\u0442\u0430\u044F",
    "\u0438\u0437\u043E\u0431\u0440\u0435\u0442\u0430\u0442\u0435\u043B\u044C",
    "\u043A\u0430\u043F\u0438\u0442\u0430\u043D",
    "\u043A\u0430\u0440\u0443\u0441\u0435\u043B\u044C",
    "\u043A\u0440\u0435\u043F\u043E\u0441\u0442\u044C",
    "\u043B\u0430\u0431\u0438\u0440\u0438\u043D\u0442",
    "\u043C\u0435\u0442\u0435\u043E\u0440\u0438\u0442",
    "\u043E\u0440\u043A\u0435\u0441\u0442\u0440",
    "\u043F\u0438\u0440\u0430\u043C\u0438\u0434\u0430",
    "\u043F\u043B\u0430\u043D\u0435\u0442\u0430",
    "\u043F\u043E\u0434\u0432\u043E\u0434\u043D\u0430\u044F \u043B\u043E\u0434\u043A\u0430",
    "\u0440\u043E\u0431\u043E\u0442",
    "\u0441\u0435\u043A\u0440\u0435\u0442",
    "\u0441\u043F\u0443\u0442\u043D\u0438\u043A",
    "\u0444\u043E\u043A\u0443\u0441\u043D\u0438\u043A",
    "\u044D\u043A\u0441\u043F\u0435\u0434\u0438\u0446\u0438\u044F"
  ];

  // src/games/explain-it/index.ts
  var tr = (s, ru, en) => s.language === "en" ? en : ru;
  var teamName = (s, team) => (s.language === "en" ? ["Blue", "Orange"] : ["\u0421\u0438\u043D\u0438\u0435", "\u041E\u0440\u0430\u043D\u0436\u0435\u0432\u044B\u0435"])[team];
  var TEAM_COLORS = ["#2F80ED", "#F2994A"];
  var TURN_SECONDS = 60;
  var TARGET_SCORE = 60;
  var OPEN_CELLS = Array.from({ length: 11 }, (_, i) => (i + 1) * 5);
  var everyone = (s) => s.openTurn || s.phase === "last-word";
  function teamOf(s, playerId) {
    return s.teams[playerId] ?? 0;
  }
  function presenter(s) {
    return s.order[s.presenterIndex % Math.max(1, s.order.length)];
  }
  function currentWord(s) {
    return s.wordDeck[s.wordIndex % Math.max(1, s.wordDeck.length)] ?? "\u0441\u043B\u043E\u0432\u043E";
  }
  function shuffle(ctx) {
    const result = [...ctx.state.language === "en" ? ENGLISH_WORDS : WORDS];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(ctx.rng() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }
  function assignTeams(s) {
    s.teams = {};
    s.order.forEach((id, index) => {
      s.teams[id] = index % 2;
    });
  }
  function cancelTimer(ctx) {
    if (ctx.state.timerId !== null) ctx.clearTimer(ctx.state.timerId);
    ctx.state.timerId = null;
  }
  function scheduleSecond(ctx) {
    const s = ctx.state;
    cancelTimer(ctx);
    s.timerId = ctx.setTimer(() => {
      s.timerId = null;
      if (s.phase !== "playing") return;
      scheduleSecond(ctx);
    }, 1e3);
  }
  function beginTurn(ctx) {
    const s = ctx.state;
    s.phase = "playing";
    s.remaining = TURN_SECONDS;
    s.remainingMs = TURN_SECONDS * 1e3;
    s.turnWords = [];
    s.correctThisTurn = 0;
    s.skippedThisTurn = 0;
    const id = presenter(s);
    const team = id ? teamOf(s, id) : 0;
    s.openTurn = OPEN_CELLS.includes(s.scores[team]);
    s.message = tr(s, `${s.names[id ?? ""] ?? "\u0412\u0435\u0434\u0443\u0449\u0438\u0439"} \u043E\u0431\u044A\u044F\u0441\u043D\u044F\u0435\u0442 \u0434\u043B\u044F \u043A\u043E\u043C\u0430\u043D\u0434\u044B \xAB${teamName(s, team)}\xBB.`, `${s.names[id ?? ""] ?? "Clue giver"} gives clues for ${teamName(s, team)}.`);
    scheduleSecond(ctx);
  }
  function recordWord(s, team) {
    s.turnWords.push({ id: s.wordIndex, word: currentWord(s), team, open: everyone(s) });
  }
  function reviewTurn(ctx) {
    cancelTimer(ctx);
    ctx.state.phase = "review";
  }
  function reviewScene(s, editable) {
    const activeTeam = teamOf(s, presenter(s) ?? "");
    return column([
      text(tr(s, "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \u0441\u043B\u043E\u0432", "Review words"), { size: "l", weight: "bold" }),
      text(editable ? tr(s, "\u041D\u0430\u0436\u043C\u0438 \u043D\u0430 \u0441\u043B\u043E\u0432\u043E, \u0447\u0442\u043E\u0431\u044B \u043F\u0435\u0440\u0435\u043D\u0435\u0441\u0442\u0438 \u0435\u0433\u043E \u0432 \u0434\u0440\u0443\u0433\u0443\u044E \u043A\u043E\u043B\u043E\u043D\u043A\u0443.", "Tap a word to move it to the other column.") : tr(s, "\u0412\u0435\u0434\u0443\u0449\u0438\u0439 \u043F\u0440\u043E\u0432\u0435\u0440\u044F\u0435\u0442 \u0440\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442\u044B \u0445\u043E\u0434\u0430.", "The clue giver is reviewing the turn."), { size: "s" }),
      row([true, false].map((correct) => column([
        text(correct ? tr(s, "\u0423\u0433\u0430\u0434\u0430\u043D\u043E", "Correct") : tr(s, "\u041F\u0440\u043E\u043F\u0443\u0449\u0435\u043D\u043E", "Skipped"), { weight: "bold" }),
        ...s.turnWords.filter((w) => w.team !== null === correct).map((w) => column([
          button(w.word + (correct ? " \u2192" : " \u2190"), "correct-result", { disabled: !editable, payload: { id: w.id, team: correct ? null : activeTeam }, variant: correct ? "primary" : "ghost" }),
          ...w.team !== null && w.open ? [button(teamName(s, w.team) + " \u21C4", "correct-result", { disabled: !editable, payload: { id: w.id, team: w.team === 0 ? 1 : 0 }, variant: "ghost" })] : []
        ], { gap: 4 }))
      ], { gap: 16 })), { gap: 20, align: "stretch" }),
      spacer(24),
      ...editable ? [button(tr(s, "\u041F\u043E\u0434\u0442\u0432\u0435\u0440\u0434\u0438\u0442\u044C \u0440\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442\u044B", "Confirm results"), "confirm-results", { payload: s.wordIndex, variant: "primary" })] : []
    ], { gap: 16 });
  }
  function finishTurn(ctx) {
    const s = ctx.state;
    cancelTimer(ctx);
    const id = presenter(s);
    const team = id ? teamOf(s, id) : 0;
    s.teamTurns[team] += 1;
    s.phase = "between";
    s.message = tr(s, `\u0425\u043E\u0434 \u043E\u043A\u043E\u043D\u0447\u0435\u043D: +${s.correctThisTurn}, \u043F\u0440\u043E\u043F\u0443\u0449\u0435\u043D\u043E ${s.skippedThisTurn}.`, `Turn complete: +${s.correctThisTurn}, skipped ${s.skippedThisTurn}.`);
    const equalTurns = s.teamTurns[0] === s.teamTurns[1];
    if (equalTurns && (s.scores[0] >= TARGET_SCORE || s.scores[1] >= TARGET_SCORE) && s.scores[0] !== s.scores[1]) {
      s.phase = "finished";
      s.message = tr(s, `\u041F\u043E\u0431\u0435\u0434\u0438\u043B\u0430 \u043A\u043E\u043C\u0430\u043D\u0434\u0430 \xAB${teamName(s, s.scores[0] > s.scores[1] ? 0 : 1)}\xBB!`, `${teamName(s, s.scores[0] > s.scores[1] ? 0 : 1)} wins!`);
      return;
    }
    const nextTeam = team === 0 ? 1 : 0;
    const members = s.order.filter((id2) => teamOf(s, id2) === nextTeam);
    s.presenterIndex = s.order.indexOf(members[s.teamTurns[nextTeam] % members.length]);
    s.wordIndex += 1;
  }
  function startGame(ctx) {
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
  function scorePanel(s) {
    return row([0, 1].map((team) => column([
      text(teamName(s, team), { size: "l", weight: "bold", color: TEAM_COLORS[team] }),
      text(String(s.scores[team]), { size: "xl", weight: "bold", color: TEAM_COLORS[team] }),
      text(tr(s, `\u0445\u043E\u0434\u043E\u0432: ${s.teamTurns[team]}`, `turns: ${s.teamTurns[team]}`), { size: "s" })
    ], { gap: 4, align: "center" })), { gap: 36, align: "center" });
  }
  function board(s) {
    return column([
      ...Array.from({ length: 6 }, (_, r) => row(Array.from({ length: 10 }, (_2, c) => {
        const cell = r * 10 + (r % 2 ? 9 - c : c) + 1;
        return column([
          text(String(cell), { size: "m", weight: "bold", color: OPEN_CELLS.includes(cell) ? "#FFD166" : "#F5F1E8" }),
          row([0, 1].map((t) => text(Math.min(TARGET_SCORE, s.scores[t]) === cell ? "\u25CF" : " ", { size: "s", color: TEAM_COLORS[t] })), { gap: 4 })
        ], { gap: 0, align: "center" });
      }), { gap: 8, align: "stretch" })),
      text(tr(s, "\u0421\u0442\u0430\u0440\u0442: 0  \u2022  \u2605 \u041A\u0430\u0436\u0434\u0430\u044F 5-\u044F \u043A\u043B\u0435\u0442\u043A\u0430 \u2014 \u043E\u0431\u0449\u0438\u0439 \u0445\u043E\u0434  \u2022  60 \u2014 \u0444\u0438\u043D\u0438\u0448", "Start: 0  \u2022  Gold spaces: everyone guesses  \u2022  Finish: 60"), { size: "s", color: "#FFD166" })
    ], { gap: 2, align: "center" });
  }
  function lobbyPublic(ctx) {
    const s = ctx.state;
    const players = ctx.state.order.map(
      (id, index) => text(`${index % 2 === 0 ? "\u{1F535}" : "\u{1F7E0}"} ${ctx.state.names[id]}`, { size: "m" })
    );
    return column([
      text(tr(s, "\u041E\u0431\u044A\u044F\u0441\u043D\u0438!", "Explain It!"), { size: "xl", weight: "bold" }),
      text(tr(s, "\u041A\u043E\u043C\u0430\u043D\u0434\u043D\u0430\u044F \u0438\u0433\u0440\u0430 \u0432 \u0441\u043B\u043E\u0432\u0430", "A team word game"), { size: "l", color: "#AAB6C8" }),
      spacer(8),
      text(tr(s, `\u0418\u0433\u0440\u043E\u043A\u0438: ${ctx.playerCount}/12 \xB7 \u043C\u0438\u043D\u0438\u043C\u0443\u043C 4`, `Players: ${ctx.playerCount}/12 \xB7 minimum 4`), { size: "m" }),
      ...players,
      spacer(8),
      text(tr(s, "\u041F\u0435\u0440\u0432\u044B\u0439 \u0438\u0433\u0440\u043E\u043A \u0437\u0430\u043F\u0443\u0441\u043A\u0430\u0435\u0442 \u043F\u0430\u0440\u0442\u0438\u044E \u0441 \u0442\u0435\u043B\u0435\u0444\u043E\u043D\u0430.", "The first player starts the game from their phone."), { size: "m" }),
      text(tr(s, "\u0414\u043E 60 \u043E\u0447\u043A\u043E\u0432 \xB7 60 \u0441\u0435\u043A\u0443\u043D\u0434 \xB7 \u043F\u043E\u0441\u043B\u0435\u0434\u043D\u0435\u0435 \u0441\u043B\u043E\u0432\u043E \u0443\u0433\u0430\u0434\u044B\u0432\u0430\u044E\u0442 \u0432\u0441\u0435", "60 points to win \xB7 60 seconds \xB7 everyone can guess the last word"), { size: "s" }),
      text(tr(s, "\u0421\u0442\u0430\u0440\u0442 \u043D\u0430 \u2605 5, 10, \u2026, 55 \u2014 \u0432\u0435\u0441\u044C \u0445\u043E\u0434 \u0443\u0433\u0430\u0434\u044B\u0432\u0430\u044E\u0442 \u043E\u0431\u0435 \u043A\u043E\u043C\u0430\u043D\u0434\u044B", "Start on 5, 10, \u2026, 55: both teams guess for the whole turn"), { size: "s" })
    ], { gap: 8, align: "center" });
  }
  function publicScene(ctx) {
    const s = ctx.state;
    if (s.phase === "lobby") return lobbyPublic(ctx);
    const id = presenter(s);
    const team = id ? teamOf(s, id) : 0;
    return column([
      row([
        text(tr(s, "\u041E\u0431\u044A\u044F\u0441\u043D\u0438!", "Explain It!"), { size: "l", weight: "bold" }),
        ...[0, 1].map((t) => text(`${teamName(s, t)}: ${s.scores[t]}`, { size: "l", weight: "bold", color: TEAM_COLORS[t] }))
      ], { gap: 28, align: "center" }),
      board(s),
      divider(),
      ...s.phase === "finished" ? [text(s.message, { size: "l", weight: "bold" })] : [
        text(`${s.names[id ?? ""] ?? "\u2014"} \xB7 ${teamName(s, team)}`, { size: "m", color: TEAM_COLORS[team] }),
        text(s.phase === "review" ? tr(s, "\u041F\u0440\u043E\u0432\u0435\u0440\u044F\u0435\u043C \u0441\u043B\u043E\u0432\u0430 \u043D\u0430 \u0442\u0435\u043B\u0435\u0444\u043E\u043D\u0435 \u0432\u0435\u0434\u0443\u0449\u0435\u0433\u043E", "Review words on the clue giver\u2019s phone") : s.phase === "between" ? s.message : s.phase === "last-word" ? tr(s, "\u041F\u043E\u0441\u043B\u0435\u0434\u043D\u0435\u0435 \u0441\u043B\u043E\u0432\u043E \u2014 \u0443\u0433\u0430\u0434\u044B\u0432\u0430\u044E\u0442 \u0432\u0441\u0435", "Last word \u2014 everyone guesses") : `${s.remaining} ${tr(s, "\u0441\u0435\u043A", "sec")}`, { size: "l", weight: "bold" }),
        text(s.phase === "review" || s.phase === "between" ? tr(s, "\u0421\u043B\u0435\u0434\u0443\u044E\u0449\u0438\u0439 \u0445\u043E\u0434 \u2014 \u043F\u043E\u0441\u043B\u0435 \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043D\u0438\u044F \u0440\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442\u043E\u0432", "Confirm the results before the next turn") : everyone(s) ? tr(s, "\u0423\u0433\u0430\u0434\u044B\u0432\u0430\u044E\u0442 \u043E\u0431\u0435 \u043A\u043E\u043C\u0430\u043D\u0434\u044B", "Both teams can guess") : tr(s, "\u0423\u0433\u0430\u0434\u044B\u0432\u0430\u0435\u0442 \u043A\u043E\u043C\u0430\u043D\u0434\u0430 \u0432\u0435\u0434\u0443\u0449\u0435\u0433\u043E", "Only the clue giver\u2019s team can guess"), { size: "s", color: "#FFD166" })
      ]
    ], { gap: 14, align: "center" });
  }
  function phoneScene(ctx, playerId) {
    const s = ctx.state;
    if (!s.order.includes(playerId)) return column([text(tr(s, "\u0412\u044B \u0437\u0440\u0438\u0442\u0435\u043B\u044C. \u0421\u043B\u043E\u0432\u0430 \u0432\u0435\u0434\u0443\u0449\u0435\u0433\u043E \u0441\u043A\u0440\u044B\u0442\u044B.", "You are watching. Secret words are hidden.")), scorePanel(s)]);
    const host = s.order[0] === playerId;
    if (s.phase === "lobby") return column([
      text(tr(s, "\u041E\u0431\u044A\u044F\u0441\u043D\u0438!", "Explain It!"), { size: "xl", weight: "bold" }),
      text(tr(s, `\u0418\u0433\u0440\u043E\u043A\u043E\u0432: ${ctx.playerCount}/12`, `Players: ${ctx.playerCount}/12`), { size: "l" }),
      text(tr(s, `\u0422\u044B \u0432 \u043A\u043E\u043C\u0430\u043D\u0434\u0435 \xAB${teamName(s, teamOf(s, playerId))}\xBB`, `Your team: ${teamName(s, teamOf(s, playerId))}`), { color: TEAM_COLORS[teamOf(s, playerId)], weight: "bold" }),
      ...host ? [row([
        button("\u0420\u0443\u0441\u0441\u043A\u0438\u0439", "language", { payload: "ru", disabled: s.language === "ru" }),
        button("English", "language", { payload: "en", disabled: s.language === "en" })
      ], { gap: 24 }), button(tr(s, "\u041D\u0430\u0447\u0430\u0442\u044C \u0438\u0433\u0440\u0443", "Start game"), "start", { variant: "primary", disabled: ctx.playerCount < 4 })] : [text(tr(s, "\u0416\u0434\u0451\u043C \u0437\u0430\u043F\u0443\u0441\u043A\u0430 \u043E\u0442 \u043F\u0435\u0440\u0432\u043E\u0433\u043E \u0438\u0433\u0440\u043E\u043A\u0430.", "Waiting for the first player to start."))]
    ], { gap: 12 });
    if (s.phase === "finished") return column([
      text(s.message, { size: "xl", weight: "bold" }),
      scorePanel(s),
      ...host ? [button(tr(s, "\u041D\u043E\u0432\u0430\u044F \u043F\u0430\u0440\u0442\u0438\u044F", "New game"), "restart", { variant: "primary", disabled: ctx.playerCount < 4 })] : []
    ], { gap: 12 });
    const activePresenter = presenter(s);
    const activeTeam = activePresenter ? teamOf(s, activePresenter) : 0;
    const mine = activePresenter === playerId;
    if (s.phase === "review") return reviewScene(s, mine);
    if (s.phase === "between") return column([
      text(s.message, { size: "l", weight: "bold" }),
      scorePanel(s),
      ...mine ? [button(tr(s, "\u041D\u0430\u0447\u0430\u0442\u044C \u043C\u043E\u0439 \u0445\u043E\u0434", "Start my turn"), "next", { variant: "primary" })] : [text(tr(s, `\u0421\u043B\u0435\u0434\u0443\u044E\u0449\u0438\u0439 \u0432\u0435\u0434\u0443\u0449\u0438\u0439: ${s.names[activePresenter ?? ""] ?? "\u2014"}`, `Next clue giver: ${s.names[activePresenter ?? ""] ?? "\u2014"}`))]
    ], { gap: 12 });
    if (mine) return column([
      text(tr(s, `\u041A\u043E\u043C\u0430\u043D\u0434\u0430 \xAB${teamName(s, activeTeam)}\xBB`, `Team ${teamName(s, activeTeam)}`), { color: TEAM_COLORS[activeTeam], weight: "bold" }),
      text(s.phase === "last-word" ? tr(s, "\u041F\u043E\u0441\u043B\u0435\u0434\u043D\u0435\u0435 \u0441\u043B\u043E\u0432\u043E \xB7 \u0443\u0433\u0430\u0434\u044B\u0432\u0430\u044E\u0442 \u0432\u0441\u0435", "Last word \xB7 everyone guesses") : `${s.remaining} ${tr(s, "\u0441\u0435\u043A", "sec")}${s.openTurn ? tr(s, " \xB7 \u0443\u0433\u0430\u0434\u044B\u0432\u0430\u044E\u0442 \u0432\u0441\u0435", " \xB7 everyone guesses") : ""}`, { size: "l", weight: "bold" }),
      spacer(4),
      text(currentWord(s), { size: "xl", weight: "bold" }),
      text(tr(s, "\u041E\u0431\u044A\u044F\u0441\u043D\u044F\u0439, \u043D\u0435 \u043D\u0430\u0437\u044B\u0432\u0430\u044F \u043E\u0434\u043D\u043E\u043A\u043E\u0440\u0435\u043D\u043D\u044B\u0435 \u0441\u043B\u043E\u0432\u0430.", "Give clues without saying the word or parts of it."), { size: "s", color: "#AAB6C8" }),
      ...everyone(s) ? [0, 1].map((team) => button(tr(s, `${teamName(s, team)} \u0443\u0433\u0430\u0434\u0430\u043B\u0438 \xB7 +1`, `${teamName(s, team)} guessed \xB7 +1`), "award", { variant: "primary", payload: { word: s.wordIndex, team, phase: s.phase } })) : [button(tr(s, "\u0423\u0433\u0430\u0434\u0430\u043D\u043E \xB7 +1", "Correct \xB7 +1"), "correct", { variant: "primary", payload: s.wordIndex })],
      spacer(64),
      button(s.phase === "last-word" ? tr(s, "\u041D\u0438\u043A\u0442\u043E \u043D\u0435 \u0443\u0433\u0430\u0434\u0430\u043B \xB7 \u0437\u0430\u0432\u0435\u0440\u0448\u0438\u0442\u044C \u0445\u043E\u0434", "Nobody guessed \xB7 end turn") : tr(s, "\u041F\u0440\u043E\u043F\u0443\u0441\u0442\u0438\u0442\u044C", "Skip"), s.phase === "last-word" ? "unanswered" : "skip", { variant: "ghost", payload: s.wordIndex })
    ], { gap: 12, align: "center" });
    const sameTeam = teamOf(s, playerId) === activeTeam;
    return column([
      text(tr(s, `\u041A\u043E\u043C\u0430\u043D\u0434\u0430 \xAB${teamName(s, teamOf(s, playerId))}\xBB`, `Team ${teamName(s, teamOf(s, playerId))}`), { color: TEAM_COLORS[teamOf(s, playerId)], weight: "bold" }),
      text(s.phase === "last-word" ? tr(s, "\u041F\u043E\u0441\u043B\u0435\u0434\u043D\u0435\u0435 \u0441\u043B\u043E\u0432\u043E!", "Last word!") : `${s.remaining} ${tr(s, "\u0441\u0435\u043A", "sec")}`, { size: "xl", weight: "bold" }),
      text(everyone(s) ? tr(s, "\u0423\u0433\u0430\u0434\u044B\u0432\u0430\u044E\u0442 \u0432\u0441\u0435! \u041E\u0442\u0432\u0435\u0447\u0430\u0439 \u0432\u0441\u043B\u0443\u0445 \u2014 \u0432\u0435\u0434\u0443\u0449\u0438\u0439 \u043E\u0442\u043C\u0435\u0442\u0438\u0442 \u043A\u043E\u043C\u0430\u043D\u0434\u0443.", "Everyone can guess! Answer aloud; the clue giver awards the point.") : sameTeam ? tr(s, "\u0421\u043B\u0443\u0448\u0430\u0439 \u0432\u0435\u0434\u0443\u0449\u0435\u0433\u043E \u0438 \u0443\u0433\u0430\u0434\u044B\u0432\u0430\u0439 \u0441\u043B\u043E\u0432\u043E \u0432\u0441\u043B\u0443\u0445!", "Listen to the clues and guess aloud!") : tr(s, "\u0421\u0435\u0439\u0447\u0430\u0441 \u0438\u0433\u0440\u0430\u0435\u0442 \u0434\u0440\u0443\u0433\u0430\u044F \u043A\u043E\u043C\u0430\u043D\u0434\u0430.", "It is the other team\u2019s turn."), { size: "l" }),
      text(tr(s, "\u0421\u043B\u043E\u0432\u043E \u0441\u043A\u0440\u044B\u0442\u043E \u043D\u0430 \u0442\u0435\u043B\u0435\u0444\u043E\u043D\u0435 \u0432\u0435\u0434\u0443\u0449\u0435\u0433\u043E.", "The secret word is on the clue giver\u2019s phone."), { size: "s", color: "#AAB6C8" })
    ], { gap: 12, align: "center" });
  }
  var game = {
    id: "explain-it",
    title: "\u041E\u0431\u044A\u044F\u0441\u043D\u0438! / Explain It!",
    description: "\u041A\u043E\u043C\u0430\u043D\u0434\u043D\u0430\u044F \u0438\u0433\u0440\u0430: \u043E\u0431\u044A\u044F\u0441\u043D\u044F\u0439 \u0441\u043B\u043E\u0432\u0430, \u0430 \u0442\u0435\u043B\u0435\u0432\u0438\u0437\u043E\u0440 \u0432\u0435\u0434\u0451\u0442 \u0432\u0440\u0435\u043C\u044F \u0438 \u0441\u0447\u0451\u0442.",
    icon: "\u{1F4AC}",
    minPlayers: 4,
    maxPlayers: 12,
    setup: () => ({
      phase: "lobby",
      language: "ru",
      order: [],
      names: {},
      teams: {},
      scores: [0, 0],
      teamTurns: [0, 0],
      presenterIndex: 0,
      wordDeck: [...WORDS],
      wordIndex: 0,
      remaining: TURN_SECONDS,
      remainingMs: TURN_SECONDS * 1e3,
      timerId: null,
      correctThisTurn: 0,
      skippedThisTurn: 0,
      message: "\u0421\u043E\u0431\u0435\u0440\u0438\u0442\u0435 \u0434\u0432\u0435 \u043A\u043E\u043C\u0430\u043D\u0434\u044B.",
      openTurn: false,
      turnWords: []
    }),
    onJoin(ctx, player) {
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
        s.message = tr(s, "\u0418\u0433\u0440\u043E\u043A \u0432\u044B\u0448\u0435\u043B. \u0421\u043E\u0431\u0435\u0440\u0438\u0442\u0435 \u043A\u043E\u043C\u0430\u043D\u0434\u044B \u0438 \u043D\u0430\u0447\u043D\u0438\u0442\u0435 \u043D\u043E\u0432\u0443\u044E \u043F\u0430\u0440\u0442\u0438\u044E.", "A player left. Gather your teams and start a new game.");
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
      s.remaining = Math.ceil(s.remainingMs / 1e3);
      if (s.remainingMs === 0) {
        cancelTimer(ctx);
        s.phase = "last-word";
      }
    },
    onAction(ctx, action) {
      const s = ctx.state;
      if (action.type === "language" && s.phase === "lobby" && (action.payload === "ru" || action.payload === "en")) {
        s.language = action.payload;
        s.wordDeck = action.payload === "en" ? [...ENGLISH_WORDS] : [...WORDS];
        s.message = tr(s, "\u0421\u043E\u0431\u0435\u0440\u0438\u0442\u0435 \u0434\u0432\u0435 \u043A\u043E\u043C\u0430\u043D\u0434\u044B.", "Gather two teams.");
        return;
      }
      if (!ctx.playerIds.includes(action.playerId)) return;
      const host = s.order[0] === action.playerId;
      if (action.type === "start" && s.phase === "lobby" && host && s.order.length >= game.minPlayers) {
        startGame(ctx);
        return;
      }
      if (action.type === "restart" && s.phase === "finished" && host && ctx.playerCount >= game.minPlayers) {
        s.order = ctx.playerIds.slice(0, game.maxPlayers);
        for (const p of ctx.players) s.names[p.id] = p.name;
        startGame(ctx);
        return;
      }
      const activePresenter = presenter(s);
      if (s.phase === "review" && action.playerId === activePresenter) {
        if (action.type === "confirm-results" && action.payload === s.wordIndex) {
          finishTurn(ctx);
          return;
        }
        if (action.type === "correct-result") {
          const p = action.payload;
          if (!p || p.team !== null && p.team !== 0 && p.team !== 1) return;
          const word = s.turnWords.find((w) => w.id === p.id);
          if (!word || !word.open && p.team !== null && p.team !== teamOf(s, activePresenter)) return;
          if (word.team !== null) s.scores[word.team] -= 1;
          word.team = p.team;
          if (word.team !== null) s.scores[word.team] += 1;
          s.correctThisTurn = s.turnWords.filter((w) => w.team !== null).length;
          s.skippedThisTurn = s.turnWords.length - s.correctThisTurn;
        }
        return;
      }
      if (action.type === "next" && s.phase === "between" && action.playerId === activePresenter) {
        beginTurn(ctx);
        return;
      }
      if (s.phase !== "playing" && s.phase !== "last-word" || action.playerId !== activePresenter) return;
      if (action.type === "award" && everyone(s)) {
        const payload = action.payload;
        if (!payload || payload.word !== s.wordIndex || payload.phase !== s.phase || payload.team !== 0 && payload.team !== 1) return;
        recordWord(s, payload.team);
        s.scores[payload.team] += 1;
        s.correctThisTurn += 1;
        if (s.phase === "last-word") reviewTurn(ctx);
        else s.wordIndex += 1;
        return;
      }
      if (action.payload !== s.wordIndex) return;
      if (s.phase === "last-word") {
        if (action.type === "unanswered") {
          recordWord(s, null);
          s.skippedThisTurn += 1;
          reviewTurn(ctx);
        }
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
  globalThis.__gameMeta = { "id": "explain-it", "title": "\u041E\u0431\u044A\u044F\u0441\u043D\u0438! / Explain It!", "description": "\u041A\u043E\u043C\u0430\u043D\u0434\u043D\u0430\u044F \u0438\u0433\u0440\u0430: \u043E\u0431\u044A\u044F\u0441\u043D\u044F\u0439 \u0441\u043B\u043E\u0432\u0430, \u0430 \u0442\u0435\u043B\u0435\u0432\u0438\u0437\u043E\u0440 \u0432\u0435\u0434\u0451\u0442 \u0432\u0440\u0435\u043C\u044F \u0438 \u0441\u0447\u0451\u0442.", "icon": "\u{1F4AC}", "minPlayers": 4, "maxPlayers": 12 };
  globalThis.__gameAssets = game.assets || {};
  globalThis.__createRuntime = function(seed) {
    return new GameRuntime(game, { seed });
  };
})();
/*!__GAME_META__:eyJpZCI6ImV4cGxhaW4taXQiLCJ0aXRsZSI6ItCe0LHRitGP0YHQvdC4ISAvIEV4cGxhaW4gSXQhIiwiZGVzY3JpcHRpb24iOiLQmtC+0LzQsNC90LTQvdCw0Y8g0LjQs9GA0LA6INC+0LHRitGP0YHQvdGP0Lkg0YHQu9C+0LLQsCwg0LAg0YLQtdC70LXQstC40LfQvtGAINCy0LXQtNGR0YIg0LLRgNC10LzRjyDQuCDRgdGH0ZHRgi4iLCJpY29uIjoi8J+SrCIsIm1pblBsYXllcnMiOjQsIm1heFBsYXllcnMiOjEyfQ==__*/
