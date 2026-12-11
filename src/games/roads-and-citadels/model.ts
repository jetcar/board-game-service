import type { Kind } from "./edges.js";

export type Feature = "road" | "city" | "abbey" | "field";
export type Meeple = { player: string; feature: Feature; segment: number };
export type Tile = { kind: Kind; rot: number; meeples: Meeple[] };
export type Segment = { edges: readonly number[]; feature: "road" | "city"; shields?: number };
export type Spec = { segments: readonly Segment[]; abbey: boolean; farms: readonly (readonly number[])[]; farmCities?: readonly (readonly number[])[] };
export type Claim = { feature: Feature; segment: number; label: string };
export type TurnDraft = {
  x: number;
  y: number;
  rot: number;
  step: "place" | "claim";
  claim: { feature: Feature; segment: number } | "skip" | null;
};
export type State = {
  language?: "ru" | "en";
  board: Record<string, Tile>; deck: Kind[]; order: string[]; scores: Record<string, number>;
  names: Record<string, string>; turn: number; current: Kind | null;
  phase: "lobby" | "place" | "princess" | "claim" | "dragon";
  pending: { x: number; y: number; kind: Kind; rot: number } | null;
  page: number; done: boolean;
  previewRot?: number;
  draft?: TurnDraft | null;
  expansion: boolean; deferredDragons: Kind[];
  dragon: string | null;
  dragonRun: { visited: string[]; remaining: number; playerIndex: number } | null;
  fairy: { tile: string; player: string | null; feature: Feature; segment: number } | null;
  portalPage: number | null;
  event: string;
};
