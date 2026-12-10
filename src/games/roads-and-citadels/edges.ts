import { EXPANSION_TILES } from "./expansion-tiles.js";

export type Edge = "field" | "road" | "city";
export type BaseKind = "start" | "abbey" | "abbeyPlain" | "city" | "cityCorner" | "cityStraight" | "cityThree" | "cityFour" | "field" | "bend" | "straight" | "roadT" | "roadCross" | "cityRoadCurve" | "cityRoadBypass" | "cityRoadGate";
export type Kind = BaseKind | keyof typeof EXPANSION_TILES;

// N/E/S/W, before rotation. Keep this as the single source for edge matching.
export const TILE_EDGES: Record<Kind, Edge[]> = {
  ...Object.fromEntries(Object.entries(EXPANSION_TILES).map(([kind,tile])=>[kind,[...tile.edges]])) as Record<keyof typeof EXPANSION_TILES,Edge[]>,
  start:["city","road","field","road"], city:["city","field","field","field"],
  cityCorner:["city","city","field","field"], cityStraight:["city","field","city","field"],
  cityThree:["city","city","city","field"], cityFour:["field","field","field","field"],
  field:["field","field","field","field"], cityRoadCurve:["city","field","road","road"],
  cityRoadBypass:["city","road","field","road"], cityRoadGate:["city","field","road","field"],
  bend:["road","road","field","field"], straight:["road","field","road","field"],
  roadT:["road","road","field","road"], roadCross:["road","road","road","road"],
  abbey:["field","field","road","field"], abbeyPlain:["field","field","field","field"],
};

export function edgeAt(kind:Kind, rotation:number, worldSide:number):Edge {
  if(!Number.isInteger(rotation)||rotation<0||rotation>3)throw new RangeError(`Invalid tile rotation: ${rotation}`);
  if(!Number.isInteger(worldSide)||worldSide<0||worldSide>3)throw new RangeError(`Invalid world side: ${worldSide}`);
  return TILE_EDGES[kind][(worldSide-rotation+4)%4];
}

export function edgesMatch(a:Kind,aRotation:number,b:Kind,bRotation:number,worldSide:number):boolean {
  return edgeAt(a,aRotation,worldSide)===edgeAt(b,bRotation,(worldSide+2)%4);
}
