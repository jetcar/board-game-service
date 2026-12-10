import tilesAtlas from "./assets/mists-tiles-atlas.png";
import tokensAtlas from "./assets/mists-tokens.png";
import type { Ctx, Game, PlayerAction, PlayerInfo, RenderResult, SceneNode } from "../../sdk/types.js";
import { button, column, image, meeple, row, stack, text } from "../../sdk/scene.js";
import { ATLAS_COLS, ATLAS_ROWS, TILES, type TileKind } from "./tiles.js";
import {
  DIRS,
  GRID_SIZE,
  LEVELS,
  PLAYER_COLORS,
  START_ORIGIN,
  applyPlacement,
  coordLabel,
  createInitialState,
  finishClaimPhase,
  legalClaims,
  legalOptions,
  maxMeeplesFor,
  meeplesAvailable,
  parseKey,
  resolveScoreChoice,
  setDeckMultiplier,
  setLevel,
  startGame,
  tileAt,
  totalGhostsOnBoard,
  tr,
  type BoardTile,
  type Meeple,
  type State,
} from "./rules.js";

const EMPTY_TILE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABpfZFQAAAAABJRU5ErkJggg==";

function tileNode(kind: TileKind, size: number, rot = 0): SceneNode {
  const [col, rowIdx] = TILES[kind].atlas;
  return image("tiles", {
    crop: { x: col / ATLAS_COLS, y: rowIdx / ATLAS_ROWS, width: 1 / ATLAS_COLS, height: 1 / ATLAS_ROWS },
    width: size,
    height: size,
    rotation: rot * 90,
    borderColor: "#111827",
    borderWidth: 1,
  });
}

function tokenNode(which: "ghost" | "hound" | "emblem" | "seal", size: number): SceneNode {
  const coords: Record<typeof which, [number, number]> = {
    ghost: [0, 0],
    hound: [1, 0],
    emblem: [0, 1],
    seal: [1, 1],
  };
  const [cx, cy] = coords[which];
  return image("tokens", {
    crop: { x: cx * 0.5, y: cy * 0.5, width: 0.5, height: 0.5 },
    width: size,
    height: size,
  });
}

function meepleRole(feature: Meeple["feature"]): "builder" | "robber" | "farmer" {
  if (feature === "road") return "robber";
  if (feature === "cemetery") return "farmer";
  return "builder";
}

function meepleOffset(tile: BoardTile, m: Meeple, cellSize: number): { offsetX: number; offsetY: number } {
  if (m.feature === "castle" || m.feature === "cemetery") return { offsetX: 0, offsetY: 0 };
  const seg = TILES[tile.kind].segments[m.segment];
  if (!seg || !seg.edges.length) return { offsetX: 0, offsetY: 0 };
  let x = 0;
  let y = 0;
  for (const ld of seg.edges) {
    const wd = (ld + tile.rot) % 4;
    x += DIRS[wd][0];
    y += DIRS[wd][1];
  }
  const len = Math.hypot(x, y);
  const scale = Math.round(cellSize * 0.25);
  return len ? { offsetX: Math.round((x / len) * scale), offsetY: Math.round((y / len) * scale) } : { offsetX: 0, offsetY: 0 };
}

function boardBounds(s: State): { minX: number; maxX: number; minY: number; maxY: number; cellSize: number } {
  let minX = START_ORIGIN, maxX = START_ORIGIN + 1, minY = START_ORIGIN, maxY = START_ORIGIN + 1;
  for (const k of Object.keys(s.board)) {
    const [x, y] = parseKey(k);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  // Keep 1 empty ring around placed tiles so legal frontier is visible on TV
  minX = Math.max(0, minX - 1);
  maxX = Math.min(GRID_SIZE - 1, maxX + 1);
  minY = Math.max(0, minY - 1);
  maxY = Math.min(GRID_SIZE - 1, maxY + 1);
  // Ensure at least 7x7 so the TV layout feels balanced from turn 1
  while (maxX - minX + 1 < 7 && (minX > 0 || maxX < GRID_SIZE - 1)) {
    if (minX > 0) minX--;
    if (maxX - minX + 1 < 7 && maxX < GRID_SIZE - 1) maxX++;
  }
  while (maxY - minY + 1 < 7 && (minY > 0 || maxY < GRID_SIZE - 1)) {
    if (minY > 0) minY--;
    if (maxY - minY + 1 < 7 && maxY < GRID_SIZE - 1) maxY++;
  }
  const span = Math.max(maxX - minX + 1, maxY - minY + 1);
  const cellSize = span <= 7 ? 68 : span <= 9 ? 58 : span <= 11 ? 50 : span <= 13 ? 44 : span <= 15 ? 38 : span <= 17 ? 34 : 30;
  return { minX, maxX, minY, maxY, cellSize };
}

function playerName(s: State, id: string): string {
  return s.names[id] ?? id;
}

function renderBoard(s: State): SceneNode {
  const { minX, maxX, minY, maxY, cellSize } = boardBounds(s);
  const rows: SceneNode[] = [];
  for (let y = minY; y <= maxY; y++) {
    const cells: SceneNode[] = [];
    for (let x = minX; x <= maxX; x++) {
      const tile = tileAt(s, x, y);
      if (!tile) {
        cells.push(image("empty", { width: cellSize, height: cellSize, borderColor: "#1E293B", borderWidth: 1 }));
        continue;
      }
      const layers: SceneNode[] = [tileNode(tile.kind, cellSize, tile.rot)];
      for (const m of tile.meeples) {
        const idx = s.order.indexOf(m.player);
        const color = PLAYER_COLORS[(idx >= 0 ? idx : 0) % PLAYER_COLORS.length];
        layers.push(meeple(color, { role: meepleRole(m.feature), ...meepleOffset(tile, m, cellSize) }));
        if (m.hound) {
          layers.push(tokenNode("hound", Math.round(cellSize * 0.44)));
        }
      }
      if (tile.sealed) {
        layers.push(tokenNode("seal", Math.round(cellSize * 0.56)));
      }
      if (tile.ghosts > 0) {
        const ghostSize = Math.round(cellSize * 0.48);
        const ghostOverlay =
          tile.ghosts === 1
            ? tokenNode("ghost", ghostSize)
            : row([tokenNode("ghost", Math.round(ghostSize * 0.85)), text(`×${tile.ghosts}`, { size: "s", weight: "bold", color: "#E0F2FE" })], { gap: 1, align: "center" });
        layers.push(ghostOverlay);
      }
      cells.push(layers.length === 1 ? layers[0] : stack(layers));
    }
    rows.push(row(cells, { gap: 0, align: "center" }));
  }
  return column(rows, { gap: 0, align: "center" });
}

export const game: Game<State> = {
  id: "carcassonne-mists",
  title: "Туманы над Каркассоном",
  description: "Кооперативный Каркассон (уровни 1–6): сдерживайте туман и призраков, запечатывайте кладбища и наберите командные очки вместе.",
  icon: "👻",
  minPlayers: 1,
  maxPlayers: 5,
  assets: {
    tiles: tilesAtlas,
    tokens: tokensAtlas,
    empty: EMPTY_TILE,
  },

  setup(): State {
    return createInitialState();
  },

  onJoin(ctx: Ctx<State>, p: PlayerInfo): void {
    const s = ctx.state;
    if (s.phase !== "lobby" || s.order.length >= 5 || s.order.includes(p.id)) return;
    s.order.push(p.id);
    s.names[p.id] = p.name;
    s.buried[p.id] = 0;
  },

  onLeave(ctx: Ctx<State>, pid: string): void {
    const s = ctx.state;
    if (s.phase === "finished") return;
    const idx = s.order.indexOf(pid);
    if (idx < 0) return;
    const active = s.order[s.turn % s.order.length];
    s.order.splice(idx, 1);
    if (!s.order.length) return;
    s.turn = active === pid ? idx % s.order.length : Math.max(0, s.order.indexOf(active));
  },

  onAction(ctx: Ctx<State>, a: PlayerAction): void {
    const s = ctx.state;
    const isHost = s.order[0] === a.playerId;

    if (s.phase === "lobby") {
      if (!isHost) return;
      if (a.type === "language" && (a.payload === "ru" || a.payload === "en")) {
        s.language = a.payload;
        return;
      }
      if (a.type === "level") {
        const lvl = Number(a.payload);
        if (LEVELS[lvl]) setLevel(s, lvl);
        return;
      }
      if (a.type === "deck-size") {
        const mult = Number(a.payload);
        if (mult === 1 || mult === 2 || mult === 3) setDeckMultiplier(s, mult);
        return;
      }
      if (a.type === "start" && s.order.length >= game.minPlayers) {
        startGame(s, ctx.rng);
        return;
      }
      return;
    }

    if (s.phase === "finished" || !s.order.length) return;
    const active = s.order[s.turn % s.order.length];
    if (a.playerId !== active) return;

    if (s.phase === "place") {
      if (a.type === "page") {
        const opts = legalOptions(s);
        const page = Number(a.payload);
        if (Number.isInteger(page) && page >= 0 && page < Math.ceil(opts.length / 5)) {
          s.page = page;
        }
        return;
      }
      if (a.type === "place") {
        const m = String(a.payload ?? "").match(/^(\d+),(\d+),(\d+)$/);
        if (!m) return;
        applyPlacement(s, Number(m[1]), Number(m[2]), Number(m[3]));
        return;
      }
      return;
    }

    if (s.phase === "claim" && s.pending) {
      if (a.type === "claim") {
        const [feature, segStr, houndFlag] = String(a.payload ?? "").split(":");
        const seg = Number(segStr);
        const choice = legalClaims(s, s.pending.x, s.pending.y).find((c) => c.feature === feature && c.segment === seg);
        if (!choice || meeplesAvailable(s, a.playerId) <= 0) return;
        const useHound = houndFlag === "hound" && s.houndPool > 0;
        if (useHound) s.houndPool--;
        tileAt(s, s.pending.x, s.pending.y)!.meeples.push({
          player: a.playerId,
          feature: choice.feature,
          segment: choice.segment,
          ...(useHound ? { hound: true } : {}),
        });
        finishClaimPhase(s, a.playerId);
        return;
      }
      if (a.type === "skip") {
        finishClaimPhase(s, a.playerId);
        return;
      }
      return;
    }

    if (s.phase === "score-choice") {
      if (a.type === "score-points") {
        resolveScoreChoice(s, "points");
        return;
      }
      if (a.type === "banish-ghosts") {
        resolveScoreChoice(s, "banish");
        return;
      }
    }
  },

  render(ctx: Ctx<State>): RenderResult {
    const s = ctx.state;
    const cfg = LEVELS[s.level] ?? LEVELS[2];

    if (s.phase === "lobby") {
      const joined = s.order.map((id, i) =>
        text(`${i + 1}. ${playerName(s, id)}`, { size: "l", color: PLAYER_COLORS[i % PLAYER_COLORS.length] }),
      );
      const levelButtons = (enabled: boolean) =>
        row(
          [1, 2, 3, 4, 5, 6].map((lvl) =>
            button(`${lvl}`, "level", {
              payload: String(lvl),
              disabled: !enabled,
              variant: s.level === lvl ? "primary" : "ghost",
            }),
          ),
          { gap: 6, align: "center" },
        );
      const deckButtons = (enabled: boolean) =>
        row(
          ([1, 2, 3] as const).map((m) =>
            button(`${(cfg.useSpecials ? 60 : 50) * m}`, "deck-size", {
              payload: String(m),
              disabled: !enabled,
              variant: s.deckMultiplier === m ? "primary" : "ghost",
            }),
          ),
          { gap: 8, align: "center" },
        );
      const langRow = (enabled: boolean) =>
        row(
          [
            button("RU", "language", { payload: "ru", disabled: !enabled, variant: s.language === "ru" ? "primary" : "ghost" }),
            button("EN", "language", { payload: "en", disabled: !enabled, variant: s.language === "en" ? "primary" : "ghost" }),
          ],
          { gap: 8, align: "center" },
        );

      const deckTotal = (cfg.useSpecials ? 60 : 50) * s.deckMultiplier;
      const tvLobby = column(
        [
          row([tokenNode("ghost", 48), text(tr(s, "Туманы над Каркассоном", "Mists over Carcassonne"), { size: "xl", weight: "bold" }), tokenNode("hound", 48)], { gap: 14, align: "center" }),
          text(tr(s, "Кооперативная игра · до последнего тайла колоды", "Cooperative game · play until the last tile"), { size: "m", color: "#94A3B8" }),
          text(tr(s, `${cfg.ru.replace(/\(\d+ оч\.\)/, `(${s.targetScore} оч.)`)} · Колода: ${deckTotal} тайлов`, `${cfg.en.replace(/\(\d+ pts\)/, `(${s.targetScore} pts)`)} · Deck: ${deckTotal} tiles`), { size: "l", weight: "bold", color: "#7DD3FC" }),
          text(tr(s, `Игроки: ${s.order.length}/${game.maxPlayers}`, `Players: ${s.order.length}/${game.maxPlayers}`), { size: "m" }),
          ...joined,
          ...(s.order.length < game.minPlayers
            ? [text(tr(s, "Подключитесь по QR-коду с телефона", "Scan the QR code from your phone"), { size: "m", color: "#94A3B8" })]
            : []),
        ],
        { gap: 12, align: "center" },
      );

      const players: Record<string, SceneNode> = {};
      for (const p of ctx.players) {
        const isHost = p.id === s.order[0];
        players[p.id] = column(
          [
            text(tr(s, "Туманы над Каркассоном", "Mists over Carcassonne"), { size: "xl", weight: "bold" }),
            text(tr(s, `Ур.${s.level} · цель ${s.targetScore} оч. · ${deckTotal} тайлов`, `Lv.${s.level} · goal ${s.targetScore} pts · ${deckTotal} tiles`), { size: "m", color: "#7DD3FC", weight: "bold" }),
            levelButtons(isHost),
            deckButtons(isHost),
            langRow(isHost),
            ...joined,
            isHost
              ? button(tr(s, "Начать игру", "Start game"), "start", { disabled: s.order.length < game.minPlayers })
              : text(tr(s, "Ожидайте старта от ведущего", "Waiting for host to start"), { size: "m", color: "#94A3B8" }),
          ],
          { gap: 12, align: "center" },
        );
      }
      return { lobby: true, public: tvLobby, players };
    }

    const active = s.order.length ? s.order[s.turn % s.order.length] : "";
    const boardView = renderBoard(s);
    const ghostsOnBoard = totalGhostsOnBoard(s);
    const ghostColor = s.ghostSupply <= 3 ? "#F87171" : s.ghostSupply <= 6 ? "#FBBF24" : "#7DD3FC";
    const maxM = maxMeeplesFor(s.order.length || 4);

    // Cooperative TV Header
    const headerTop = row(
      [
        row([tokenNode("ghost", 30), text(tr(s, `Туманы · Ур.${s.level}`, `Mists · Lv.${s.level}`), { size: "l", weight: "bold" })], { gap: 6, align: "center" }),
        text(tr(s, `Очки: ${s.teamScore}/${s.targetScore}`, `Score: ${s.teamScore}/${s.targetScore}`), { size: "l", weight: "bold", color: "#4ADE80" }),
        text(tr(s, `Призраки: ${s.ghostSupply}/${s.maxGhosts} (на поле ${ghostsOnBoard})`, `Ghosts: ${s.ghostSupply}/${s.maxGhosts} (board ${ghostsOnBoard})`), { size: "m", weight: "bold", color: ghostColor }),
        text(tr(s, `Колода: ${s.deck.length + (s.current ? 1 : 0)}`, `Deck: ${s.deck.length + (s.current ? 1 : 0)}`), { size: "m", color: "#CBD5E1" }),
        ...(s.houndPool > 0 ? [row([tokenNode("hound", 24), text(`×${s.houndPool}`, { size: "m", weight: "bold", color: "#FBBF24" })], { gap: 4, align: "center" })] : []),
      ],
      { gap: 18, align: "center" },
    );

    const roster = row(
      s.order.map((id, i) =>
        row(
          [
            text(id === active && s.phase !== "finished" ? "▶ " : "", { size: "s", color: "#FDE047" }),
            text(playerName(s, id), { size: "m", weight: id === active ? "bold" : "normal", color: PLAYER_COLORS[i % PLAYER_COLORS.length] }),
            text(` ${meeplesAvailable(s, id)}/${maxM}`, { size: "s", color: "#94A3B8" }),
          ],
          { gap: 2, align: "center" },
        ),
      ),
      { gap: 16, align: "center" },
    );

    // Side panel on TV showing current tile & live event log
    const sidePanel = column(
      [
        ...(s.phase === "finished"
          ? [
              text(
                s.outcome === "win" ? tr(s, "🏆 ПОБЕДА КОМАНДЫ!", "🏆 TEAM VICTORY!") : tr(s, "👻 ПОРАЖЕНИЕ", "👻 DEFEAT"),
                { size: "xl", weight: "bold", color: s.outcome === "win" ? "#4ADE80" : "#F87171" },
              ),
              text(tr(s, `Итоговый счёт: ${s.teamScore} / ${s.targetScore}`, `Final score: ${s.teamScore} / ${s.targetScore}`), { size: "l", weight: "bold" }),
              text(tr(s, `Ходов: ${s.turnsPlayed} · Туманов закрыто: ${s.mistsClosed}`, `Turns: ${s.turnsPlayed} · Mists sealed: ${s.mistsClosed}`), { size: "m", color: "#CBD5E1" }),
              text(tr(s, `Изгнано призраков: ${s.ghostsCleared}`, `Ghosts banished: ${s.ghostsCleared}`), { size: "m", color: "#7DD3FC" }),
              text(tr(s, "Игра завершена", "Game over"), { size: "m", color: "#94A3B8" }),
            ]
          : [
              text(tr(s, `Ход: ${playerName(s, active)}`, `Turn: ${playerName(s, active)}`), { size: "l", weight: "bold", color: "#FDE047" }),
              ...(s.current
                ? [
                    tileNode(s.current, 116, 0),
                    text(tr(s, TILES[s.current].ru, TILES[s.current].en), { size: "m", weight: "bold" }),
                  ]
                : s.pending
                  ? [
                      tileNode(s.pending.kind, 100, s.pending.rot),
                      text(tr(s, `Выложен на ${coordLabel(s.pending.x, s.pending.y)}`, `Placed at ${coordLabel(s.pending.x, s.pending.y)}`), { size: "s", color: "#94A3B8" }),
                    ]
                  : []),
              text(s.event || " ", { size: "s", color: "#BAE6FD" }),
              row([tokenNode("ghost", 22), text(tr(s, "призрак", "ghost"), { size: "s", color: "#94A3B8" }), tokenNode("seal", 22), text(tr(s, "запечатано", "sealed"), { size: "s", color: "#94A3B8" })], { gap: 6, align: "center" }),
            ]),
      ],
      { gap: 8, align: "center" },
    );

    const tvScene = column(
      [
        headerTop,
        roster,
        row([boardView, sidePanel], { gap: 20, align: "center" }),
      ],
      { gap: 6, align: "center" },
    );

    // Phone scenes
    const players: Record<string, SceneNode> = {};
    const opts = s.phase === "place" ? legalOptions(s) : [];
    const shown = opts.slice(s.page * 5, s.page * 5 + 5);

    for (const p of ctx.players) {
      if (s.phase === "finished") {
        players[p.id] = column(
          [
            text(s.outcome === "win" ? tr(s, "🏆 Победа команды!", "🏆 Team Victory!") : tr(s, "👻 Поражение", "👻 Defeat"), { size: "xl", weight: "bold", color: s.outcome === "win" ? "#4ADE80" : "#F87171" }),
            text(tr(s, `Игра завершена · счёт ${s.teamScore}/${s.targetScore}`, `Game over · score ${s.teamScore}/${s.targetScore}`), { size: "l" }),
            text(s.event, { size: "m", color: "#CBD5E1" }),
          ],
          { gap: 12, align: "center" },
        );
        continue;
      }

      if (p.id !== active) {
        players[p.id] = column(
          [
            text(tr(s, `Ход игрока ${playerName(s, active)}`, `${playerName(s, active)}'s turn`), { size: "l", weight: "bold" }),
            text(tr(s, `Очки команды: ${s.teamScore}/${s.targetScore} · 👻 в запасе: ${s.ghostSupply}/${s.maxGhosts}`, `Team score: ${s.teamScore}/${s.targetScore} · 👻 supply: ${s.ghostSupply}/${s.maxGhosts}`), { size: "m", color: "#94A3B8" }),
            text(tr(s, `Твои стражи: ${meeplesAvailable(s, p.id)}/${maxM}`, `Your guards: ${meeplesAvailable(s, p.id)}/${maxM}`), { size: "m" }),
            ...(s.event ? [text(s.event, { size: "s", color: "#7DD3FC" })] : []),
          ],
          { gap: 10, align: "center" },
        );
        continue;
      }

      // Active player phone UI
      const children: SceneNode[] = [
        text(tr(s, "Твой ход", "Your turn"), { size: "l", weight: "bold", color: "#FDE047" }),
        text(tr(s, `Очки: ${s.teamScore}/${s.targetScore} · 👻 запас: ${s.ghostSupply}/${s.maxGhosts} · стражи: ${meeplesAvailable(s, p.id)}/${maxM}`, `Score: ${s.teamScore}/${s.targetScore} · 👻 supply: ${s.ghostSupply}/${s.maxGhosts} · guards: ${meeplesAvailable(s, p.id)}/${maxM}`), { size: "s", color: "#94A3B8" }),
      ];

      if (s.phase === "place" && s.current) {
        children.push(tileNode(s.current, 120, 0));
        children.push(text(tr(s, TILES[s.current].ru, TILES[s.current].en), { size: "m", weight: "bold" }));
        for (const o of shown) {
          const tags: string[] = [];
          if (o.closesMist) tags.push(tr(s, "✨ закроет туман", "✨ closes mist"));
          else if (o.ghostsAdded > 0) tags.push(`👻+${o.ghostsAdded}`);
          if (o.scoreHint > 0) tags.push(`+${o.scoreHint} оч.`);
          const suffix = tags.length ? ` · ${tags.join(" ")}` : "";
          children.push(
            button(`${coordLabel(o.x, o.y)} · ${o.rot * 90}°${suffix}`, "place", {
              payload: `${o.x},${o.y},${o.rot}`,
            }),
          );
        }
        if (opts.length > 5) {
          children.push(
            row(
              [
                button("←", "page", { payload: String(Math.max(0, s.page - 1)), disabled: s.page === 0 }),
                text(`${s.page + 1}/${Math.ceil(opts.length / 5)}`),
                button("→", "page", { payload: String(s.page + 1), disabled: (s.page + 1) * 5 >= opts.length }),
              ],
              { gap: 10, align: "center" },
            ),
          );
        }
      } else if (s.phase === "claim" && s.pending) {
        children.push(text(tr(s, `Выставить стража на ${coordLabel(s.pending.x, s.pending.y)}?`, `Place a guard at ${coordLabel(s.pending.x, s.pending.y)}?`), { size: "m", weight: "bold" }));
        if (meeplesAvailable(s, p.id) > 0) {
          for (const c of legalClaims(s, s.pending.x, s.pending.y)) {
            children.push(button(tr(s, `Занять: ${c.labelRu}`, `Claim: ${c.labelEn}`), "claim", { payload: `${c.feature}:${c.segment}` }));
            if (s.houndPool > 0) {
              children.push(button(tr(s, `Занять + 🐕 Гончая: ${c.labelRu}`, `Claim + 🐕 Hound: ${c.labelEn}`), "claim", { payload: `${c.feature}:${c.segment}:hound` }));
            }
          }
        }
        children.push(button(tr(s, "Не ставить стража", "Skip guard"), "skip", { variant: "ghost" }));
      } else if (s.phase === "score-choice" && s.pendingScores.length > 0) {
        const item = s.pendingScores[0];
        children.push(text(tr(s, `Завершено: ${item.labelRu}`, `Completed: ${item.labelEn}`), { size: "m", weight: "bold", color: "#4ADE80" }));
        children.push(button(tr(s, `Взять +${item.points} очков команде`, `Take +${item.points} team points`), "score-points"));
        children.push(button(tr(s, `Изгнать до 3 призраков (на поле ${ghostsOnBoard})`, `Banish up to 3 ghosts (${ghostsOnBoard} on board)`), "banish-ghosts", { variant: "ghost" }));
      }

      players[p.id] = column(children, { gap: 10, align: "center" });
    }

    return { lobby: false, public: tvScene, players };
  },
};
