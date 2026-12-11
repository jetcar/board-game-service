import { TILES, buildDeck, type Edge, type FeatureKind, type TileKind } from "./tiles.js";

export const GRID_SIZE = 19;
export const START_ORIGIN = 8; // 2x2 starting tile sits at (8,8)..(9,9) in the center of 19x19
export const DIRS: readonly [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
export const PLAYER_COLORS = ["#EF4444", "#3B82F6", "#FACC15", "#22C55E", "#C084FC"];

export interface LevelConfig {
  readonly level: number;
  readonly targetScore: number;
  readonly ghostSupply: number;
  readonly useSpecials: boolean;
  readonly useHounds: boolean;
  readonly hauntedCemeteries: boolean;
  readonly cemeteryFull8: boolean;
  readonly ru: string;
  readonly en: string;
}

export const LEVELS: Record<number, LevelConfig> = {
  1: { level: 1, targetScore: 50, ghostSupply: 15, useSpecials: false, useHounds: false, hauntedCemeteries: false, cemeteryFull8: false, ru: "Ур. 1 · Туман и призраки (50 оч.)", en: "Lv.1 · Mist & Ghosts (50 pts)" },
  2: { level: 2, targetScore: 65, ghostSupply: 15, useSpecials: true, useHounds: false, hauntedCemeteries: false, cemeteryFull8: false, ru: "Ур. 2 · Замки и кладбища (65 оч.)", en: "Lv.2 · Castles & Cemeteries (65 pts)" },
  3: { level: 3, targetScore: 80, ghostSupply: 15, useSpecials: true, useHounds: true, hauntedCemeteries: false, cemeteryFull8: false, ru: "Ур. 3 · Сторожевые гончие (80 оч.)", en: "Lv.3 · Watch-Hounds (80 pts)" },
  4: { level: 4, targetScore: 95, ghostSupply: 12, useSpecials: true, useHounds: true, hauntedCemeteries: false, cemeteryFull8: false, ru: "Ур. 4 · Меньше призраков (95 оч.)", en: "Lv.4 · Tighter Supply (95 pts)" },
  5: { level: 5, targetScore: 110, ghostSupply: 12, useSpecials: true, useHounds: true, hauntedCemeteries: true, cemeteryFull8: false, ru: "Ур. 5 · Проклятые кладбища (110 оч.)", en: "Lv.5 · Haunted Cemeteries (110 pts)" },
  6: { level: 6, targetScore: 125, ghostSupply: 12, useSpecials: true, useHounds: true, hauntedCemeteries: true, cemeteryFull8: true, ru: "Ур. 6 · Полный кошмар (125 оч.)", en: "Lv.6 · Ultimate Test (125 pts)" },
};

export interface Meeple {
  player: string;
  feature: FeatureKind;
  segment: number;
  hound?: boolean;
}

export interface BoardTile {
  kind: TileKind;
  rot: number; // 0..3 clockwise 90deg steps
  meeples: Meeple[];
  ghosts: number;
  sealed?: boolean; // sealed cemetery
}

export interface PendingScore {
  feature: "road" | "city" | "castle";
  points: number;
  labelRu: string;
  labelEn: string;
  houndBonus: number;
}

export interface TurnDraft {
  x: number;
  y: number;
  rot: number;
  step: "place" | "claim";
  claim: { feature: FeatureKind; segment: number; hound?: boolean } | "skip" | null;
}

export interface State {
  language: "ru" | "en";
  level: number;
  deckMultiplier: 1 | 2 | 3;
  board: Record<string, BoardTile>;
  deck: TileKind[];
  order: string[];
  names: Record<string, string>;
  buried: Record<string, number>;
  turn: number;
  current: TileKind | null;
  phase: "lobby" | "place" | "claim" | "score-choice" | "finished";
  pending: { x: number; y: number; kind: TileKind; rot: number } | null;
  pendingScores: PendingScore[];
  page: number;
  previewRot: number;
  draft: TurnDraft | null;
  teamScore: number;
  targetScore: number;
  ghostSupply: number;
  maxGhosts: number;
  houndPool: number;
  nextHoundScore: number;
  outcome: "playing" | "win" | "loss";
  lossReason: "" | "ghosts" | "deck";
  event: string;
  turnsPlayed: number;
  ghostsCleared: number;
  mistsClosed: number;
}

export const key = (x: number, y: number): string => `${x},${y}`;
export const parseKey = (k: string): [number, number] => k.split(",").map(Number) as [number, number];
export const coordLabel = (x: number, y: number): string => `${String.fromCharCode(65 + x)}${y + 1}`;
export const tr = (s: Pick<State, "language">, ru: string, en: string): string => (s.language === "en" ? en : ru);

export function localDir(worldDir: number, rot: number): number {
  return (worldDir - rot + 4) % 4;
}

export function worldEdge(kind: TileKind, rot: number, dir: number): Edge {
  return TILES[kind].edges[localDir(dir, rot)];
}

export function hasMistEdge(kind: TileKind, rot: number, dir: number): boolean {
  return (TILES[kind].mistEdges as readonly number[]).includes(localDir(dir, rot));
}

export function tileAt(s: State, x: number, y: number): BoardTile | undefined {
  return s.board[key(x, y)];
}

export function maxMeeplesFor(playerCount: number): number {
  return playerCount <= 3 ? 6 : 5;
}

export function meeplesOnBoard(s: State, pid: string): number {
  let count = 0;
  for (const t of Object.values(s.board)) {
    for (const m of t.meeples) if (m.player === pid) count++;
  }
  return count;
}

export function meeplesAvailable(s: State, pid: string): number {
  const max = maxMeeplesFor(s.order.length || 4);
  return Math.max(0, max - meeplesOnBoard(s, pid) - (s.buried[pid] ?? 0));
}

export function totalGhostsOnBoard(s: State): number {
  let total = 0;
  for (const t of Object.values(s.board)) total += t.ghosts;
  return total;
}

export function shuffle<T>(items: T[], rng: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function createInitialBoard(): Record<string, BoardTile> {
  // 2x2 Starting Tile placed at center (8,8)..(9,9) on the 19x19 grid.
  // Per official rules, 3 initial ghosts start on the mist of the starting tile (S3).
  const board: Record<string, BoardTile> = {};
  board[key(START_ORIGIN, START_ORIGIN)] = { kind: "S1", rot: 0, meeples: [], ghosts: 0 };
  board[key(START_ORIGIN + 1, START_ORIGIN)] = { kind: "S2", rot: 0, meeples: [], ghosts: 0 };
  board[key(START_ORIGIN, START_ORIGIN + 1)] = { kind: "S3", rot: 0, meeples: [], ghosts: 3 };
  board[key(START_ORIGIN + 1, START_ORIGIN + 1)] = { kind: "S4", rot: 0, meeples: [], ghosts: 0 };
  return board;
}

export function createInitialState(): State {
  const cfg = LEVELS[2];
  const mult: 1 | 2 | 3 = 2;
  const maxGhosts = cfg.ghostSupply + (mult - 1) * 3;
  return {
    language: "ru",
    level: cfg.level,
    deckMultiplier: mult,
    board: createInitialBoard(),
    deck: [],
    order: [],
    names: {},
    buried: {},
    turn: 0,
    current: null,
    phase: "lobby",
    pending: null,
    pendingScores: [],
    page: 0,
    previewRot: 0,
    draft: null,
    teamScore: 0,
    targetScore: cfg.targetScore * mult,
    ghostSupply: maxGhosts - 3,
    maxGhosts,
    houndPool: 0,
    nextHoundScore: 20,
    outcome: "playing",
    lossReason: "",
    event: "",
    turnsPlayed: 0,
    ghostsCleared: 0,
    mistsClosed: 0,
  };
}

export function setLevel(s: State, level: number): void {
  const cfg = LEVELS[level];
  if (!cfg) return;
  s.level = cfg.level;
  s.targetScore = cfg.targetScore * s.deckMultiplier;
  s.maxGhosts = cfg.ghostSupply + (s.deckMultiplier - 1) * 3;
  s.ghostSupply = s.maxGhosts - 3;
}

export function setDeckMultiplier(s: State, mult: 1 | 2 | 3): void {
  const cfg = LEVELS[s.level] ?? LEVELS[2];
  s.deckMultiplier = mult;
  s.targetScore = cfg.targetScore * mult;
  s.maxGhosts = cfg.ghostSupply + (mult - 1) * 3;
  s.ghostSupply = s.maxGhosts - 3;
}

export function startGame(s: State, rng: () => number): void {
  const cfg = LEVELS[s.level] ?? LEVELS[2];
  s.board = createInitialBoard();
  s.deck = shuffle(buildDeck(cfg.useSpecials, s.deckMultiplier), rng);
  s.buried = Object.fromEntries(s.order.map((id) => [id, 0]));
  s.turn = 0;
  s.teamScore = 0;
  s.targetScore = cfg.targetScore * s.deckMultiplier;
  s.maxGhosts = cfg.ghostSupply + (s.deckMultiplier - 1) * 3;
  s.ghostSupply = s.maxGhosts - 3; // 3 ghosts placed on S3
  s.houndPool = 0;
  s.nextHoundScore = 20;
  s.outcome = "playing";
  s.lossReason = "";
  s.pending = null;
  s.pendingScores = [];
  s.turnsPlayed = 0;
  s.ghostsCleared = 0;
  s.mistsClosed = 0;
  s.event = tr(s, `Партия началась! Колода: ${s.deck.length} тайлов · 3 призрака в тумане.`, `Game started! Deck: ${s.deck.length} tiles · 3 ghosts in mist.`);
  drawNextTile(s);
}

export function isLegalPlacement(s: State, x: number, y: number, kind: TileKind, rot: number): boolean {
  if (!Number.isInteger(rot) || rot < 0 || rot > 3) return false;
  if (x < 0 || y < 0 || x >= GRID_SIZE || y >= GRID_SIZE) return false;
  if (tileAt(s, x, y)) return false;
  let touches = false;
  for (let d = 0; d < 4; d++) {
    const [dx, dy] = DIRS[d];
    const neighbor = tileAt(s, x + dx, y + dy);
    if (!neighbor) continue;
    touches = true;
    // Standard terrain matching: roads match roads, cities match cities, fields match fields.
    // Mist is ignored for placement legality!
    if (worldEdge(kind, rot, d) !== worldEdge(neighbor.kind, neighbor.rot, (d + 2) % 4)) {
      return false;
    }
  }
  return touches;
}

interface MistBank {
  tiles: Set<string>;
  openMistEdges: number;
  ghosts: number;
}

export function mistBankAt(s: State, startKey: string): MistBank {
  const tiles = new Set<string>();
  const stack = [startKey];
  let openMistEdges = 0;
  let ghosts = 0;
  while (stack.length) {
    const k = stack.pop()!;
    if (tiles.has(k)) continue;
    const t = s.board[k];
    if (!t || TILES[t.kind].mistEdges.length === 0) continue;
    tiles.add(k);
    ghosts += t.ghosts;
    const [x, y] = parseKey(k);
    for (let d = 0; d < 4; d++) {
      if (!hasMistEdge(t.kind, t.rot, d)) continue;
      const [dx, dy] = DIRS[d];
      const nk = key(x + dx, y + dy);
      const neighbor = s.board[nk];
      if (!neighbor) {
        openMistEdges++;
      } else if (hasMistEdge(neighbor.kind, neighbor.rot, (d + 2) % 4)) {
        stack.push(nk);
      }
      // If neighbor exists and has NO mist on the opposite edge, this mist edge is sealed!
    }
  }
  return { tiles, openMistEdges, ghosts };
}

export interface PlacementOption {
  x: number;
  y: number;
  rot: number;
  closesMist: boolean;
  connectsMist: boolean;
  ghostsAdded: number;
  completesFeature: boolean;
  scoreHint: number;
}

function segmentAt(tile: BoardTile, feature: "road" | "city", worldDir: number): number {
  const ld = localDir(worldDir, tile.rot);
  return TILES[tile.kind].segments.findIndex((seg) => seg.feature === feature && seg.edges.includes(ld));
}

export interface FeatureComponent {
  feature: "road" | "city";
  tiles: Set<string>;
  open: number;
  meeples: { tileKey: string; meeple: Meeple }[];
}

export function featureComponent(s: State, startKey: string, feature: "road" | "city", segIdx: number): FeatureComponent {
  const visited = new Set<string>();
  const tiles = new Set<string>();
  const meeples: { tileKey: string; meeple: Meeple }[] = [];
  const stack = [`${startKey}#${segIdx}`];
  let open = 0;
  while (stack.length) {
    const node = stack.pop()!;
    if (visited.has(node)) continue;
    visited.add(node);
    const hash = node.lastIndexOf("#");
    const k = node.slice(0, hash);
    const seg = Number(node.slice(hash + 1));
    const t = s.board[k];
    if (!t) continue;
    const def = TILES[t.kind].segments[seg];
    if (!def || def.feature !== feature) continue;
    tiles.add(k);
    for (const m of t.meeples) {
      if (m.feature === feature && m.segment === seg) meeples.push({ tileKey: k, meeple: m });
    }
    const [x, y] = parseKey(k);
    for (const ld of def.edges) {
      const wd = (ld + t.rot) % 4;
      const [dx, dy] = DIRS[wd];
      const nk = key(x + dx, y + dy);
      const neighbor = s.board[nk];
      if (!neighbor || worldEdge(neighbor.kind, neighbor.rot, (wd + 2) % 4) !== feature) {
        open++;
        continue;
      }
      const otherSeg = segmentAt(neighbor, feature, (wd + 2) % 4);
      if (otherSeg >= 0) stack.push(`${nk}#${otherSeg}`);
      else open++;
    }
  }
  return { feature, tiles, open, meeples };
}

export function legalOptions(s: State): PlacementOption[] {
  if (!s.current) return [];
  const kind = s.current;
  const spec = TILES[kind];
  const candidates = new Set<string>();
  for (const k of Object.keys(s.board)) {
    const [x, y] = parseKey(k);
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < GRID_SIZE && ny < GRID_SIZE && !tileAt(s, nx, ny)) {
        candidates.add(key(nx, ny));
      }
    }
  }
  const out: PlacementOption[] = [];
  for (const ck of candidates) {
    const [x, y] = parseKey(ck);
    for (let rot = 0; rot < 4; rot++) {
      if (!isLegalPlacement(s, x, y, kind, rot)) continue;
      // Evaluate tactical hints without mutating persistent state
      s.board[ck] = { kind, rot, meeples: [], ghosts: 0 };
      let closesMist = false;
      let connectsMist = false;
      let ghostsAdded = 0;
      if (spec.mistEdges.length > 0) {
        const bank = mistBankAt(s, ck);
        connectsMist = bank.tiles.size > 1;
        if (bank.openMistEdges === 0) {
          closesMist = true;
          ghostsAdded = 0;
        } else {
          ghostsAdded = connectsMist ? Math.max(0, spec.ghosts - 1) : spec.ghosts;
        }
      } else {
        // Non-mist tile can still close an adjacent mist bank!
        for (let d = 0; d < 4; d++) {
          const [dx, dy] = DIRS[d];
          const nk = key(x + dx, y + dy);
          const n = s.board[nk];
          if (n && hasMistEdge(n.kind, n.rot, (d + 2) % 4)) {
            if (mistBankAt(s, nk).openMistEdges === 0) closesMist = true;
          }
        }
      }
      let completesFeature = false;
      let scoreHint = 0;
      for (let i = 0; i < spec.segments.length; i++) {
        const seg = spec.segments[i];
        const comp = featureComponent(s, ck, seg.feature, i);
        if (comp.open === 0) {
          completesFeature = true;
          scoreHint += comp.tiles.size * (seg.feature === "city" ? 2 : 1);
        }
      }
      delete s.board[ck];
      out.push({ x, y, rot, closesMist, connectsMist, ghostsAdded, completesFeature, scoreHint });
    }
  }
  // Sort best cooperative moves first: closes mist -> completes feature -> fewest ghosts -> central!
  const center = START_ORIGIN + 0.5;
  out.sort((a, b) =>
    Number(b.closesMist) - Number(a.closesMist) ||
    b.scoreHint - a.scoreHint ||
    a.ghostsAdded - b.ghostsAdded ||
    (Math.abs(a.x - center) + Math.abs(a.y - center)) - (Math.abs(b.x - center) + Math.abs(b.y - center)),
  );
  return out;
}

function scoreIncompleteFinal(s: State): number {
  let bonus = 0;
  const seen = new Set<string>();
  for (const [k, tile] of Object.entries(s.board)) {
    for (const m of tile.meeples) {
      if (m.feature === "road" || m.feature === "city") {
        const comp = featureComponent(s, k, m.feature, m.segment);
        const sig = `${m.feature}:${[...comp.tiles].sort().join("|")}`;
        if (seen.has(sig)) continue;
        seen.add(sig);
        bonus += comp.tiles.size;
      } else if (m.feature === "castle") {
        const [x, y] = parseKey(k);
        let misty = TILES[tile.kind].mistEdges.length > 0 ? 1 : 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const n = tileAt(s, x + dx, y + dy);
            if (n && TILES[n.kind].mistEdges.length > 0) misty++;
          }
        }
        bonus += Math.max(1, misty);
      }
    }
  }
  return bonus;
}

export function drawNextTile(s: State): void {
  s.page = 0;
  s.previewRot = 0;
  s.draft = null;
  s.pending = null;
  while (s.deck.length > 0) {
    s.current = s.deck.pop()!;
    if (legalOptions(s).length > 0) {
      s.phase = "place";
      return;
    }
    // Unplaceable tile is discarded per Roads & Citadels rules
  }
  // Entire deck played to the very last tile! Score remaining incomplete features.
  s.current = null;
  const endBonus = scoreIncompleteFinal(s);
  s.teamScore += endBonus;
  if (s.teamScore >= s.targetScore) {
    s.outcome = "win";
    s.event = tr(s, `Колода доиграна! +${endBonus} за незавершённые · Итог ${s.teamScore}/${s.targetScore}!`, `Full deck played! +${endBonus} final bonus · Total ${s.teamScore}/${s.targetScore}!`);
  } else {
    s.outcome = "loss";
    s.lossReason = "deck";
    s.event = tr(s, `Колода доиграна (+${endBonus} финал), но не хватило до цели ${s.targetScore}.`, `Deck finished (+${endBonus} bonus), short of goal ${s.targetScore}.`);
  }
  s.phase = "finished";
}

export function applyPlacement(s: State, x: number, y: number, rot: number): boolean {
  if (s.phase !== "place" || !s.current || !isLegalPlacement(s, x, y, s.current, rot)) return false;
  const kind = s.current;
  const spec = TILES[kind];
  const cfg = LEVELS[s.level] ?? LEVELS[2];
  const k = key(x, y);
  s.board[k] = { kind, rot, meeples: [], ghosts: 0 };
  s.pending = { x, y, kind, rot };
  s.current = null;
  s.turnsPlayed++;

  const events: string[] = [];

  // 1. Check if placing this tile closed any mist banks (either its own or neighboring ones)!
  const checkedBanks = new Set<string>();
  const bankSeeds: string[] = [];
  if (spec.mistEdges.length > 0) bankSeeds.push(k);
  for (let d = 0; d < 4; d++) {
    const [dx, dy] = DIRS[d];
    const nk = key(x + dx, y + dy);
    const n = s.board[nk];
    if (n && hasMistEdge(n.kind, n.rot, (d + 2) % 4)) bankSeeds.push(nk);
  }
  let ownBankClosed = false;
  for (const seed of bankSeeds) {
    if (checkedBanks.has(seed)) continue;
    const bank = mistBankAt(s, seed);
    for (const tk of bank.tiles) checkedBanks.add(tk);
    if (bank.openMistEdges === 0) {
      if (bank.tiles.has(k)) ownBankClosed = true;
      let cleared = 0;
      for (const tk of bank.tiles) {
        cleared += s.board[tk].ghosts;
        s.board[tk].ghosts = 0;
      }
      s.ghostSupply = Math.min(s.maxGhosts, s.ghostSupply + cleared);
      s.ghostsCleared += cleared;
      s.mistsClosed++;
      events.push(tr(s, `Туман закрыт! Изгнано призраков: ${cleared}`, `Mist sealed! Cleared ${cleared} ghosts`));
    }
  }

  // 2. If this tile has mist and did NOT close its own mist bank, spawn ghosts!
  if (spec.mistEdges.length > 0 && !ownBankClosed && spec.ghosts > 0) {
    const bank = mistBankAt(s, k);
    const expanded = bank.tiles.size > 1;
    const needed = expanded ? Math.max(0, spec.ghosts - 1) : spec.ghosts;
    if (needed > 0) {
      if (s.ghostSupply < needed) {
        s.board[k].ghosts += s.ghostSupply;
        s.ghostSupply = 0;
        s.outcome = "loss";
        s.lossReason = "ghosts";
        s.phase = "finished";
        s.event = tr(s, "Призраки захватили цитадель — запас иссяк!", "Ghosts overwhelmed the citadel — supply exhausted!");
        return true;
      }
      s.board[k].ghosts += needed;
      s.ghostSupply -= needed;
      events.push(
        expanded
          ? tr(s, `Туман расширен (${coordLabel(x, y)}): +${needed} 👻`, `Mist expanded (${coordLabel(x, y)}): +${needed} 👻`)
          : tr(s, `Новый очаг тумана (${coordLabel(x, y)}): +${needed} 👻`, `New mist bank (${coordLabel(x, y)}): +${needed} 👻`),
      );
    }
  }

  // 3. Level 5+ Haunted Cemeteries: placing a cemetery spawns 1 ghost on each adjacent mist tile!
  if (cfg.hauntedCemeteries && spec.cemetery) {
    for (const [dx, dy] of DIRS) {
      const n = tileAt(s, x + dx, y + dy);
      if (n && TILES[n.kind].mistEdges.length > 0) {
        if (s.ghostSupply < 1) {
          s.outcome = "loss";
          s.lossReason = "ghosts";
          s.phase = "finished";
          s.event = tr(s, "Проклятое кладбище призвало последнего призрака!", "Haunted cemetery summoned the last ghost!");
          return true;
        }
        n.ghosts += 1;
        s.ghostSupply -= 1;
      }
    }
  }

  if (events.length) s.event = events.join(" · ");
  else s.event = tr(s, `Тайл выложен на ${coordLabel(x, y)}`, `Placed tile at ${coordLabel(x, y)}`);

  s.phase = "claim";
  return true;
}

export interface ClaimOption {
  feature: FeatureKind;
  segment: number;
  labelRu: string;
  labelEn: string;
}

export function legalClaims(s: State, x: number, y: number): ClaimOption[] {
  const tile = tileAt(s, x, y);
  if (!tile) return [];
  const spec = TILES[tile.kind];
  if (spec.start) return [];
  const out: ClaimOption[] = [];
  for (let i = 0; i < spec.segments.length; i++) {
    const seg = spec.segments[i];
    const comp = featureComponent(s, key(x, y), seg.feature, i);
    if (comp.meeples.length === 0) {
      out.push({
        feature: seg.feature,
        segment: i,
        labelRu: seg.feature === "city" ? `Город (${i + 1})` : `Дорогу (${i + 1})`,
        labelEn: seg.feature === "city" ? `City (${i + 1})` : `Road (${i + 1})`,
      });
    }
  }
  if (spec.castle) {
    out.push({ feature: "castle", segment: 0, labelRu: "Замок-усадьбу", labelEn: "Haunted Castle" });
  }
  if (spec.cemetery) {
    out.push({ feature: "cemetery", segment: 0, labelRu: "Кладбище", labelEn: "Cemetery" });
  }
  return out;
}

export function legalClaimsForDraft(s: State, x: number, y: number, kind: TileKind, rot: number): ClaimOption[] {
  const draftState: State = {
    ...s,
    board: {
      ...s.board,
      [key(x, y)]: { kind, rot, meeples: [], ghosts: 0 },
    },
  };
  return legalClaims(draftState, x, y);
}

function banishFromBoard(s: State, count: number): number {
  let removed = 0;
  while (removed < count) {
    // Pick tile with the most ghosts (prioritizing cemeteries/castles then highest ghost stack)
    let bestKey: string | null = null;
    let bestScore = 0;
    for (const [k, t] of Object.entries(s.board)) {
      if (t.ghosts <= 0) continue;
      const priority = t.ghosts * 10 + (TILES[t.kind].cemetery ? 3 : 0);
      if (priority > bestScore) {
        bestScore = priority;
        bestKey = k;
      }
    }
    if (!bestKey) break;
    s.board[bestKey].ghosts -= 1;
    s.ghostSupply = Math.min(s.maxGhosts, s.ghostSupply + 1);
    s.ghostsCleared++;
    removed++;
  }
  return removed;
}

function awardTeamPoints(s: State, pts: number): void {
  const cfg = LEVELS[s.level] ?? LEVELS[2];
  s.teamScore += pts;
  if (cfg.useHounds) {
    while (s.teamScore >= s.nextHoundScore) {
      s.houndPool++;
      s.nextHoundScore += 20;
    }
  }
}

function resolveSurroundings(s: State, activePid: string): PendingScore[] {
  const cfg = LEVELS[s.level] ?? LEVELS[2];
  const pending: PendingScore[] = [];
  const scoredKeys = new Set<string>();

  // 1. Check completed roads & cities touching the newly placed tile (or all tiles on board)
  if (s.pending) {
    const pk = key(s.pending.x, s.pending.y);
    const tile = s.board[pk];
    if (tile) {
      const spec = TILES[tile.kind];
      for (let i = 0; i < spec.segments.length; i++) {
        const seg = spec.segments[i];
        const comp = featureComponent(s, pk, seg.feature, i);
        const sig = `${seg.feature}:${[...comp.tiles].sort().join("|")}`;
        if (scoredKeys.has(sig)) continue;
        scoredKeys.add(sig);
        if (comp.open === 0 && comp.meeples.length > 0) {
          let houndBonus = 0;
          for (const entry of comp.meeples) {
            if (entry.meeple.hound) houndBonus += 2;
            const bt = s.board[entry.tileKey];
            bt.meeples = bt.meeples.filter((m) => m !== entry.meeple);
          }
          const pts = comp.tiles.size * (seg.feature === "city" ? 2 : 1);
          pending.push({
            feature: seg.feature,
            points: pts,
            labelRu: seg.feature === "city" ? `Город (${comp.tiles.size} тайл., ${pts} оч.)` : `Дорога (${comp.tiles.size} тайл., ${pts} оч.)`,
            labelEn: seg.feature === "city" ? `City (${comp.tiles.size} tiles, ${pts} pts)` : `Road (${comp.tiles.size} tiles, ${pts} pts)`,
            houndBonus,
          });
        }
      }
    }
  }

  // 2. Check all Castles (surrounded by all 8 neighbors) & Cemeteries (4 ortho in L2-L5, 8 in L6)
  for (const [k, tile] of Object.entries(s.board)) {
    const spec = TILES[tile.kind];
    const [x, y] = parseKey(k);
    if (spec.castle) {
      const castleMeeple = tile.meeples.find((m) => m.feature === "castle");
      if (castleMeeple) {
        let neighbors = 0;
        let mistyCount = TILES[tile.kind].mistEdges.length > 0 ? 1 : 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const n = tileAt(s, x + dx, y + dy);
            if (n) {
              neighbors++;
              if (TILES[n.kind].mistEdges.length > 0) mistyCount++;
            }
          }
        }
        if (neighbors === 8) {
          const houndBonus = castleMeeple.hound ? 2 : 0;
          tile.meeples = tile.meeples.filter((m) => m !== castleMeeple);
          const pts = Math.max(2, mistyCount * 2);
          pending.push({
            feature: "castle",
            points: pts,
            labelRu: `Замок-усадьба (${pts} оч.)`,
            labelEn: `Haunted Castle (${pts} pts)`,
            houndBonus,
          });
        }
      }
    }
    if (spec.cemetery && !tile.sealed) {
      let surrounded = true;
      if (cfg.cemeteryFull8) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if ((dx !== 0 || dy !== 0) && !tileAt(s, x + dx, y + dy)) surrounded = false;
          }
        }
      } else {
        for (const [dx, dy] of DIRS) {
          if (!tileAt(s, x + dx, y + dy)) surrounded = false;
        }
      }
      if (surrounded) {
        tile.sealed = true;
        const cleared = tile.ghosts;
        tile.ghosts = 0;
        s.ghostSupply = Math.min(s.maxGhosts, s.ghostSupply + cleared);
        s.ghostsCleared += cleared;
        const cemMeeple = tile.meeples.find((m) => m.feature === "cemetery");
        if (cemMeeple) {
          s.buried[cemMeeple.player] = (s.buried[cemMeeple.player] ?? 0) + 1;
          tile.meeples = tile.meeples.filter((m) => m !== cemMeeple);
        } else if (meeplesAvailable(s, activePid) > 0) {
          s.buried[activePid] = (s.buried[activePid] ?? 0) + 1;
        }
        s.event = tr(s, `Кладбище на ${coordLabel(x, y)} запечатано!`, `Cemetery at ${coordLabel(x, y)} sealed!`);
      }
    }
  }

  return pending;
}

export function finishClaimPhase(s: State, activePid: string): void {
  const pending = resolveSurroundings(s, activePid);
  // Process any automatic scores (when 0 ghosts on board) immediately; pause for player choice when ghosts exist!
  const remaining: PendingScore[] = [];
  for (const item of pending) {
    if (item.houndBonus > 0) {
      banishFromBoard(s, item.houndBonus);
    }
    if (totalGhostsOnBoard(s) === 0) {
      awardTeamPoints(s, item.points);
    } else {
      remaining.push(item);
    }
  }
  if (remaining.length > 0) {
    s.pendingScores = remaining;
    s.phase = "score-choice";
    return;
  }
  s.turn++;
  drawNextTile(s);
}

export function resolveScoreChoice(s: State, choice: "points" | "banish"): boolean {
  if (s.phase !== "score-choice" || s.pendingScores.length === 0) return false;
  const item = s.pendingScores.shift()!;
  if (choice === "points") {
    awardTeamPoints(s, item.points);
    s.event = tr(s, `${item.labelRu}: +${item.points} оч. команде`, `${item.labelEn}: +${item.points} team pts`);
  } else {
    const removed = banishFromBoard(s, 3);
    s.event = tr(s, `${item.labelRu}: изгнано ${removed} 👻 вместо очков`, `${item.labelEn}: banished ${removed} 👻 instead of points`);
  }
  // Auto-resolve remaining items if board now has 0 ghosts
  while (s.pendingScores.length > 0 && totalGhostsOnBoard(s) === 0) {
    const next = s.pendingScores.shift()!;
    awardTeamPoints(s, next.points);
  }
  if (s.pendingScores.length === 0) {
    s.turn++;
    drawNextTile(s);
  }
  return true;
}
