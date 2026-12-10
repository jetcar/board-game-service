// Complete 41-tile inventory for Mists over Carcassonne (4 start quadrants + 37 land types = 60 land tiles).
// Directions: 0 = N, 1 = E, 2 = S, 3 = W.
export type Edge = "field" | "road" | "city";
export type FeatureKind = "road" | "city" | "castle" | "cemetery";

export interface SegmentSpec {
  readonly feature: "road" | "city";
  readonly edges: readonly number[];
}

export interface TileSpec {
  readonly edges: readonly [Edge, Edge, Edge, Edge];
  readonly segments: readonly SegmentSpec[];
  readonly mistEdges: readonly number[];
  readonly ghosts: number;
  readonly castle?: boolean;
  readonly cemetery?: boolean;
  readonly start?: boolean;
  readonly count: number;
  readonly atlas: readonly [number, number];
  readonly ru: string;
  readonly en: string;
}

export const ATLAS_COLS = 7;
export const ATLAS_ROWS = 6;

export const TILES_DATA = {
  // 2x2 Starting Tile (4 fixed quadrants)
  S1: { edges: ["city", "road", "field", "road"], segments: [{ feature: "city", edges: [0] }, { feature: "road", edges: [1, 3] }], mistEdges: [], ghosts: 0, start: true, count: 0, atlas: [0, 0], ru: "Старт СЗ: город и дорога", en: "Start NW: city & road" },
  S2: { edges: ["city", "road", "road", "road"], segments: [{ feature: "city", edges: [0] }, { feature: "road", edges: [1] }, { feature: "road", edges: [2] }, { feature: "road", edges: [3] }], mistEdges: [], ghosts: 0, start: true, count: 0, atlas: [1, 0], ru: "Старт СВ: город и Т-дорога", en: "Start NE: city & T-road" },
  S3: { edges: ["field", "field", "field", "field"], segments: [], mistEdges: [2, 3], ghosts: 3, start: true, count: 0, atlas: [2, 0], ru: "Старт ЮЗ: очаг тумана", en: "Start SW: starting mist" },
  S4: { edges: ["road", "city", "road", "field"], segments: [{ feature: "road", edges: [0, 2] }, { feature: "city", edges: [1] }], mistEdges: [], ghosts: 0, start: true, count: 0, atlas: [3, 0], ru: "Старт ЮВ: дорога и город", en: "Start SE: road & city" },

  // Clear Roads & Cities (22 tiles)
  T01: { edges: ["field", "road", "field", "road"], segments: [{ feature: "road", edges: [1, 3] }], mistEdges: [], ghosts: 0, count: 3, atlas: [4, 0], ru: "Прямая дорога", en: "Straight road" },
  T02: { edges: ["field", "field", "road", "road"], segments: [{ feature: "road", edges: [2, 3] }], mistEdges: [], ghosts: 0, count: 3, atlas: [5, 0], ru: "Поворот дороги", en: "Road curve" },
  T03: { edges: ["field", "road", "road", "road"], segments: [{ feature: "road", edges: [1] }, { feature: "road", edges: [2] }, { feature: "road", edges: [3] }], mistEdges: [], ghosts: 0, count: 2, atlas: [6, 0], ru: "Т-перекрёсток с фонарём", en: "Lantern T-junction" },
  T04: { edges: ["road", "road", "road", "road"], segments: [{ feature: "road", edges: [0] }, { feature: "road", edges: [1] }, { feature: "road", edges: [2] }, { feature: "road", edges: [3] }], mistEdges: [], ghosts: 0, count: 1, atlas: [0, 1], ru: "Перекрёсток 4 дорог", en: "Crossroads" },
  T05: { edges: ["city", "field", "field", "field"], segments: [{ feature: "city", edges: [0] }], mistEdges: [], ghosts: 0, count: 3, atlas: [1, 1], ru: "Одиночный город", en: "City cap" },
  T06: { edges: ["city", "field", "field", "city"], segments: [{ feature: "city", edges: [0, 3] }], mistEdges: [], ghosts: 0, count: 2, atlas: [2, 1], ru: "Угловой город", en: "Corner city" },
  T07: { edges: ["city", "field", "city", "field"], segments: [{ feature: "city", edges: [0, 2] }], mistEdges: [], ghosts: 0, count: 1, atlas: [3, 1], ru: "Город-мост", en: "City bridge" },
  T08: { edges: ["city", "city", "field", "city"], segments: [{ feature: "city", edges: [0, 1, 3] }], mistEdges: [], ghosts: 0, count: 1, atlas: [4, 1], ru: "Тройной город", en: "Three-sided city" },
  T09: { edges: ["city", "road", "field", "road"], segments: [{ feature: "city", edges: [0] }, { feature: "road", edges: [1, 3] }], mistEdges: [], ghosts: 0, count: 2, atlas: [5, 1], ru: "Город и прямая дорога", en: "City & straight road" },
  T10: { edges: ["city", "field", "road", "road"], segments: [{ feature: "city", edges: [0] }, { feature: "road", edges: [2, 3] }], mistEdges: [], ghosts: 0, count: 2, atlas: [6, 1], ru: "Город и левый поворот", en: "City & left bend" },
  T11: { edges: ["city", "road", "road", "field"], segments: [{ feature: "city", edges: [0] }, { feature: "road", edges: [1, 2] }], mistEdges: [], ghosts: 0, count: 1, atlas: [0, 2], ru: "Город и правый поворот", en: "City & right bend" },
  T12: { edges: ["city", "field", "road", "field"], segments: [{ feature: "city", edges: [0] }, { feature: "road", edges: [2] }], mistEdges: [], ghosts: 0, count: 1, atlas: [1, 2], ru: "Городские ворота с дорогой", en: "City gate & road" },

  // Mist Tiles (28 tiles)
  T13: { edges: ["field", "field", "field", "field"], segments: [], mistEdges: [2], ghosts: 1, count: 3, atlas: [2, 2], ru: "Очаг тумана (👻1)", en: "Mist cap (👻1)" },
  T14: { edges: ["field", "field", "field", "field"], segments: [], mistEdges: [0, 1], ghosts: 2, count: 3, atlas: [3, 2], ru: "Поворот тумана (👻2)", en: "Mist corner (👻2)" },
  T15: { edges: ["field", "field", "field", "field"], segments: [], mistEdges: [0, 2], ghosts: 2, count: 2, atlas: [4, 2], ru: "Полоса тумана (👻2)", en: "Mist stream (👻2)" },
  T16: { edges: ["field", "field", "field", "field"], segments: [], mistEdges: [0, 1, 2], ghosts: 3, count: 2, atlas: [5, 2], ru: "Разветвление тумана (👻3)", en: "3-way mist (👻3)" },
  T17: { edges: ["field", "field", "field", "field"], segments: [], mistEdges: [0, 1, 2, 3], ghosts: 3, count: 1, atlas: [6, 2], ru: "Перекрёсток тумана (👻3)", en: "4-way mist (👻3)" },
  T18: { edges: ["field", "road", "field", "road"], segments: [{ feature: "road", edges: [1, 3] }], mistEdges: [0], ghosts: 1, count: 3, atlas: [0, 3], ru: "Дорога и очаг тумана (👻1)", en: "Road & mist cap (👻1)" },
  T19: { edges: ["field", "road", "field", "road"], segments: [{ feature: "road", edges: [1, 3] }], mistEdges: [0, 2], ghosts: 2, count: 3, atlas: [1, 3], ru: "Дорога сквозь туман (👻2)", en: "Road through mist (👻2)" },
  T20: { edges: ["field", "field", "road", "road"], segments: [{ feature: "road", edges: [2, 3] }], mistEdges: [0, 1], ghosts: 2, count: 2, atlas: [2, 3], ru: "Поворот дороги в тумане (👻2)", en: "Road bend & mist (👻2)" },
  T21: { edges: ["field", "road", "road", "road"], segments: [{ feature: "road", edges: [1] }, { feature: "road", edges: [2] }, { feature: "road", edges: [3] }], mistEdges: [0], ghosts: 2, count: 2, atlas: [3, 3], ru: "Т-перекрёсток в тумане (👻2)", en: "T-junction & mist (👻2)" },
  T22: { edges: ["city", "field", "field", "field"], segments: [{ feature: "city", edges: [0] }], mistEdges: [2], ghosts: 1, count: 1, atlas: [4, 3], ru: "Город и туман напротив (👻1)", en: "City & opposite mist (👻1)" },
  T23: { edges: ["city", "field", "field", "field"], segments: [{ feature: "city", edges: [0] }], mistEdges: [1, 2], ghosts: 2, count: 2, atlas: [5, 3], ru: "Город и туман (👻2)", en: "City & mist corner (👻2)" },
  T24: { edges: ["city", "field", "road", "field"], segments: [{ feature: "city", edges: [0] }, { feature: "road", edges: [2] }], mistEdges: [1], ghosts: 1, count: 1, atlas: [6, 3], ru: "Ворота и туман справа (👻1)", en: "City gate & east mist (👻1)" },
  T25: { edges: ["city", "field", "road", "field"], segments: [{ feature: "city", edges: [0] }, { feature: "road", edges: [2] }], mistEdges: [3], ghosts: 1, count: 1, atlas: [0, 4], ru: "Ворота и туман слева (👻1)", en: "City gate & west mist (👻1)" },
  T26: { edges: ["city", "field", "field", "city"], segments: [{ feature: "city", edges: [0, 3] }], mistEdges: [1, 2], ghosts: 2, count: 1, atlas: [1, 4], ru: "Угловой город и туман (👻2)", en: "Corner city & mist (👻2)" },
  T27: { edges: ["city", "field", "field", "field"], segments: [{ feature: "city", edges: [0] }], mistEdges: [2, 3], ghosts: 2, count: 1, atlas: [2, 4], ru: "Готическая цитадель (👻2)", en: "Gothic citadel (👻2)" },

  // 5 Castles / Manors (Level 2+)
  C1: { edges: ["field", "field", "field", "field"], segments: [], mistEdges: [], ghosts: 0, castle: true, count: 1, atlas: [3, 4], ru: "Замок-усадьба в поле", en: "Haunted castle" },
  C2: { edges: ["field", "field", "road", "field"], segments: [{ feature: "road", edges: [2] }], mistEdges: [], ghosts: 0, castle: true, count: 1, atlas: [4, 4], ru: "Замок-усадьба с дорогой", en: "Castle & road" },
  C3: { edges: ["field", "field", "field", "field"], segments: [], mistEdges: [0], ghosts: 1, castle: true, count: 1, atlas: [5, 4], ru: "Замок-усадьба с туманом (👻1)", en: "Castle & mist (👻1)" },
  C4: { edges: ["field", "field", "road", "field"], segments: [{ feature: "road", edges: [2] }], mistEdges: [1], ghosts: 1, castle: true, count: 1, atlas: [6, 4], ru: "Замок с дорогой и туманом (👻1)", en: "Castle, road & mist (👻1)" },
  C5: { edges: ["field", "field", "field", "field"], segments: [], mistEdges: [0, 3], ghosts: 2, castle: true, count: 1, atlas: [0, 5], ru: "Замок в двойном тумане (👻2)", en: "Castle in thick mist (👻2)" },

  // 5 Cemeteries (Level 2+)
  G1: { edges: ["field", "field", "field", "field"], segments: [], mistEdges: [], ghosts: 0, cemetery: true, count: 1, atlas: [1, 5], ru: "Старое кладбище", en: "Old cemetery" },
  G2: { edges: ["field", "field", "road", "field"], segments: [{ feature: "road", edges: [2] }], mistEdges: [], ghosts: 0, cemetery: true, count: 1, atlas: [2, 5], ru: "Кладбище с дорогой", en: "Cemetery & road" },
  G3: { edges: ["field", "field", "field", "field"], segments: [], mistEdges: [0], ghosts: 1, cemetery: true, count: 1, atlas: [3, 5], ru: "Кладбище с туманом (👻1)", en: "Cemetery & mist (👻1)" },
  G4: { edges: ["field", "road", "field", "road"], segments: [{ feature: "road", edges: [1, 3] }], mistEdges: [2], ghosts: 1, cemetery: true, count: 1, atlas: [4, 5], ru: "Кладбище у дороги (👻1)", en: "Roadside cemetery (👻1)" },
  G5: { edges: ["field", "field", "field", "field"], segments: [], mistEdges: [0, 3], ghosts: 2, cemetery: true, count: 1, atlas: [5, 5], ru: "Кладбище в двойном тумане (👻2)", en: "Cemetery in mist (👻2)" },
} as const satisfies Record<string, TileSpec>;

export type TileKind = keyof typeof TILES_DATA;
export const TILES: Record<TileKind, TileSpec> = TILES_DATA;

// Verify edge-segment consistency at load time.
for (const [id, spec] of Object.entries(TILES) as [TileKind, TileSpec][]) {
  for (let side = 0; side < 4; side++) {
    const edge = spec.edges[side];
    const owners = spec.segments.filter((seg) => seg.edges.includes(side));
    if (edge === "field" && owners.length !== 0) {
      throw new Error(`carcassonne-mists: ${id} side ${side} is field but in segment`);
    }
    if (edge !== "field" && (owners.length !== 1 || owners[0].feature !== edge)) {
      throw new Error(`carcassonne-mists: ${id} side ${side} (${edge}) mismatches segment`);
    }
  }
}

export function buildDeck(includeSpecials: boolean, multiplier = 1): TileKind[] {
  const deck: TileKind[] = [];
  const mult = Math.max(1, Math.min(3, Math.floor(multiplier)));
  for (const [id, spec] of Object.entries(TILES) as [TileKind, TileSpec][]) {
    if (spec.start || spec.count <= 0) continue;
    if (!includeSpecials && (spec.castle || spec.cemetery)) continue;
    for (let i = 0; i < spec.count * mult; i++) deck.push(id);
  }
  return deck;
}
