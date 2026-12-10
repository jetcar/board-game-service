import illustrations from './assets/illustrations.png';
import surfaces from './assets/surfaces.png';
import cards from './assets/cards.png';
import type { SceneNode } from '../../sdk/types.js';
import { image, stack } from '../../sdk/scene.js';
import type { Resource } from './cards.js';

export const assets = { illustrations, surfaces, cards };
export const INK = '#352416';
export const PAPER = '#f4e4c7';
export const MUTED = '#73583d';
const TERRAIN: Record<Resource, number> = { wheat: 0, wood: 1, brick: 2, plutonium: 3, weapons: 4 };
const RESOURCE: Record<Resource, number> = { wheat: 5, wood: 6, brick: 7, plutonium: 8, weapons: 9 };
const PORTRAIT: Record<string, number> = { chickens: 10, cows: 11, sheep: 12, pigs: 13 };

export function illustration(cell: number, width: number, height = width, borderColor?: string): SceneNode {
  return image('illustrations', { width, height, crop: { x: (cell % 4) / 4, y: Math.floor(cell / 4) / 4, width: .25, height: .25 }, borderColor, borderWidth: borderColor ? 2 : undefined });
}
export const terrainArt = (r: Resource, size: number, border?: string) => illustration(TERRAIN[r], size, size, border);
export const resourceArt = (r: Resource, size: number) => illustration(RESOURCE[r], size);
export const portraitArt = (species: string, size: number) => illustration(PORTRAIT[species] ?? 10, size);
export const spyArt = (size: number) => illustration(14, size);
export const mutationArt = (size: number) => illustration(15, size);
const SPY_CELLS = ['blackmail', 'doubleAgent', 'hospital', 'hacking', 'pocket', 'propaganda', 'thievery', 'capitalism', 'carnivorous', 'domestication', 'plumbing'];
const MUTATION_CELLS = ['adorable', 'blueBlooded', 'deranged', 'flying', 'intelligent', 'insecure', 'lucky', 'radioactive', 'regenerative', 'parasitic', 'zombie'];
export function cardArt(kind: 'spy' | 'mutation', key: string, size: number): SceneNode {
  const index = (kind === 'spy' ? SPY_CELLS : MUTATION_CELLS).indexOf(key);
  const cell = index < 0 ? (kind === 'spy' ? 22 : 23) : index + (kind === 'mutation' ? 11 : 0);
  return image('cards', { width: size, height: size, crop: { x: cell % 5 / 5, y: Math.floor(cell / 5) / 5, width: .2, height: .2 } });
}
export function surface(cell: number, width: number, height: number): SceneNode {
  return image('surfaces', { width, height, fit: 'fill', crop: { x: cell % 2 / 2, y: Math.floor(cell / 2) / 2, width: .5, height: .5 } });
}
export const paperPanel = (content: SceneNode, width: number, height: number) => stack([surface(1, width, height), content]);
