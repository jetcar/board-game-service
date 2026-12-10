// The Princess & the Dragon (C2): C2-BA through C2-B3 in the tile inventory.
// Source: https://www.tehill.net/carcassonne/fun/LISTE.pdf, page 14.
// Directions and farm corners are N/E/S/W and NW/NE/SE/SW respectively.
type Edge = "field" | "road" | "city";
type Symbol = "volcano" | "dragon" | "princess" | "portal";
type BaseArt = "start" | "city" | "cityCorner" | "cityStraight" | "cityThree" | "cityFour" | "field" | "cityRoadCurve" | "cityRoadBypass" | "cityRoadGate" | "bend" | "straight" | "roadT" | "roadCross" | "abbey" | "abbeyPlain";
type ExpansionTile = {
  edges: readonly [Edge, Edge, Edge, Edge];
  segments: readonly { feature: "road" | "city"; edges: readonly number[]; shields?: number }[];
  abbey: boolean;
  farms: readonly (readonly number[])[];
  symbol: Symbol;
  count: number;
  princessSegment?: number;
  baseArt?: BaseArt;
  baseRotation?: number;
  farmCities?: readonly (readonly number[])[];
};

export const EXPANSION_TILES = {
  pdPrincessBA: { edges:["city","road","road","city"], segments:[{feature:"city",edges:[0,3]},{feature:"road",edges:[1,2]}], abbey:false, farms:[[0,1,3],[2]], farmCities:[[0],[]], symbol:"princess", count:1, princessSegment:0 },
  pdPrincessBB: { edges:["city","field","field","city"], segments:[{feature:"city",edges:[0,3]}], abbey:false, farms:[[1,2,3]], symbol:"princess", count:1, princessSegment:0, baseArt:"cityCorner", baseRotation:270 },
  pdPrincessBC: { edges:["city","city","field","city"], segments:[{feature:"city",edges:[0,1,3]}], abbey:false, farms:[[2,3]], symbol:"princess", count:1, princessSegment:0, baseArt:"cityThree", baseRotation:270 },
  pdPrincessBD: { edges:["city","road","road","road"], segments:[{feature:"city",edges:[0]},{feature:"road",edges:[1]},{feature:"road",edges:[2]},{feature:"road",edges:[3]}], abbey:false, farms:[[0,1],[2],[3]], symbol:"princess", count:1, princessSegment:0 },
  pdPrincessBE: { edges:["city","city","field","city"], segments:[{feature:"city",edges:[0,1,3]}], abbey:false, farms:[[2,3]], symbol:"princess", count:1, princessSegment:0, baseArt:"cityThree", baseRotation:270 },
  pdPrincessBF: { edges:["city","city","city","city"], segments:[{feature:"city",edges:[0,3]},{feature:"city",edges:[1,2],shields:1}], abbey:false, farms:[[1,3]], farmCities:[[0,1]], symbol:"princess", count:1, princessSegment:0 },

  pdDragonBG: { edges:["field","field","road","road"], segments:[{feature:"road",edges:[2,3]}], abbey:false, farms:[[0,1,2],[3]], symbol:"dragon", count:2, baseArt:"bend", baseRotation:180 },
  pdDragonBH: { edges:["road","field","road","field"], segments:[{feature:"road",edges:[0,2]}], abbey:false, farms:[[0,3],[1,2]], symbol:"dragon", count:1, baseArt:"straight" },
  pdDragonBI: { edges:["field","road","road","road"], segments:[{feature:"road",edges:[1]},{feature:"road",edges:[2]},{feature:"road",edges:[3]}], abbey:false, farms:[[0,1],[2],[3]], symbol:"dragon", count:1 },
  pdDragonBJ: { edges:["city","field","field","field"], segments:[{feature:"city",edges:[0]}], abbey:false, farms:[[0,1,2,3]], symbol:"dragon", count:1, baseArt:"city" },
  pdDragonBK: { edges:["city","field","field","city"], segments:[{feature:"city",edges:[0,3]}], abbey:false, farms:[[1,2,3]], symbol:"dragon", count:1, baseArt:"cityCorner", baseRotation:270 },
  pdDragonBL: { edges:["city","field","road","road"], segments:[{feature:"city",edges:[0]},{feature:"road",edges:[2,3]}], abbey:false, farms:[[0,1,2],[3]], symbol:"dragon", count:1, baseArt:"cityRoadCurve" },
  pdDragonBM: { edges:["city","road","road","field"], segments:[{feature:"city",edges:[0]},{feature:"road",edges:[1,2]}], abbey:false, farms:[[0,1,3],[2]], symbol:"dragon", count:1 },
  pdDragonBN: { edges:["field","city","field","city"], segments:[{feature:"city",edges:[1,3],shields:1}], abbey:false, farms:[[0,1],[2,3]], symbol:"dragon", count:1, baseArt:"cityStraight", baseRotation:90 },
  pdDragonBO: { edges:["city","city","field","city"], segments:[{feature:"city",edges:[0,1,3]}], abbey:true, farms:[[2,3]], symbol:"dragon", count:1 },
  pdDragonBP: { edges:["field","road","road","road"], segments:[{feature:"road",edges:[1]},{feature:"road",edges:[2]},{feature:"road",edges:[3]}], abbey:true, farms:[[0,1],[2],[3]], symbol:"dragon", count:1 },
  pdDragonBQ: { edges:["field","city","road","city"], segments:[{feature:"city",edges:[1,3]},{feature:"road",edges:[2]}], abbey:false, farms:[[0,1],[2],[3]], farmCities:[[0],[0],[0]], symbol:"dragon", count:1 },

  pdPortalBR: { edges:["field","road","road","road"], segments:[{feature:"road",edges:[1]},{feature:"road",edges:[2]},{feature:"road",edges:[3]}], abbey:false, farms:[[0,1],[2],[3]], symbol:"portal", count:1 },
  pdPortalBS: { edges:["city","city","field","city"], segments:[{feature:"city",edges:[0,1,3]}], abbey:false, farms:[[2,3]], symbol:"portal", count:1, baseArt:"cityThree", baseRotation:270 },
  pdPortalBT: { edges:["city","field","road","road"], segments:[{feature:"city",edges:[0]},{feature:"road",edges:[2,3]}], abbey:false, farms:[[0,1,2],[3]], symbol:"portal", count:1, baseArt:"cityRoadCurve" },
  pdPortalBU: { edges:["city","road","road","field"], segments:[{feature:"city",edges:[0]},{feature:"road",edges:[1,2]}], abbey:false, farms:[[0,1,3],[2]], symbol:"portal", count:1 },
  pdPortalBV: { edges:["city","road","road","city"], segments:[{feature:"city",edges:[0,3]},{feature:"road",edges:[1,2]}], abbey:false, farms:[[0,1,3],[2]], farmCities:[[0],[]], symbol:"portal", count:1 },
  pdPortalBW: { edges:["road","road","road","road"], segments:[{feature:"road",edges:[0,3]},{feature:"road",edges:[1,2]}], abbey:false, farms:[[0],[1,3],[2]], symbol:"portal", count:1 },

  pdVolcanoBX: { edges:["field","field","road","road"], segments:[{feature:"road",edges:[2,3]}], abbey:false, farms:[[0,1,2],[3]], symbol:"volcano", count:1, baseArt:"bend", baseRotation:180 },
  pdVolcanoBY: { edges:["city","field","field","city"], segments:[{feature:"city",edges:[0,3]}], abbey:false, farms:[[1,2,3]], symbol:"volcano", count:1, baseArt:"cityCorner", baseRotation:270 },
  pdVolcanoBZ: { edges:["city","field","field","field"], segments:[{feature:"city",edges:[0]}], abbey:false, farms:[[0,1,2,3]], symbol:"volcano", count:1, baseArt:"city" },
  pdVolcanoB1: { edges:["field","field","road","field"], segments:[{feature:"road",edges:[2]}], abbey:false, farms:[[0,1,2,3]], symbol:"volcano", count:1 },
  pdVolcanoB2: { edges:["field","field","field","field"], segments:[], abbey:false, farms:[[0,1,2,3]], symbol:"volcano", count:1, baseArt:"field" },
  pdVolcanoB3: { edges:["road","field","road","field"], segments:[{feature:"road",edges:[0,2]}], abbey:false, farms:[[0,3],[1,2]], symbol:"volcano", count:1, baseArt:"straight" },
} as const satisfies Record<string, ExpansionTile>;

export const EXPANSION_DECK = Object.entries(EXPANSION_TILES).flatMap(([id, tile]) =>
  Array(tile.count).fill(id)
) as (keyof typeof EXPANSION_TILES)[];
