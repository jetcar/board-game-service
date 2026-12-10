import atlas1 from "./assets/expansion-atlas-1.png";
import atlas3 from "./assets/expansion-atlas-3.png";
import monastery3Roads from "./assets/expansion-monastery-3-roads.png";
import cityMonastery from "./assets/expansion-city-monastery-v2.png";
import cityShield from "./assets/expansion-city-shield.png";
import cityGate from "./assets/expansion-city-gate.png";
import twoCities from "./assets/expansion-two-cities.png";
import { image } from "../../sdk/scene.js";
import type { SceneNode } from "../../sdk/types.js";

export const expansionAssets = {
  pdAtlas1: atlas1, pdAtlas3: atlas3,
  pdMonastery3Roads: monastery3Roads, pdCityMonastery: cityMonastery,
  pdCityShield: cityShield, pdCityGate: cityGate, pdTwoCities: twoCities,
};

type TileArt = { asset: keyof typeof expansionAssets; x?: number; y?: number };
const TILE_ART: Record<string, TileArt> = {
  pdPrincessBA: { asset: "pdAtlas1", x: 0, y: 0 },
  pdPrincessBD: { asset: "pdAtlas1", x: 1, y: 0 },
  pdPrincessBF: { asset: "pdTwoCities" },
  pdDragonBI: { asset: "pdAtlas1", x: 0, y: 1 },
  pdPortalBR: { asset: "pdAtlas1", x: 0, y: 1 },
  pdDragonBM: { asset: "pdAtlas1", x: 1, y: 1 },
  pdDragonBN: { asset: "pdCityShield" },
  pdPortalBU: { asset: "pdAtlas1", x: 1, y: 1 },
  pdDragonBO: { asset: "pdCityMonastery" },
  pdDragonBP: { asset: "pdMonastery3Roads" },
  pdDragonBQ: { asset: "pdCityGate" },
  pdPortalBV: { asset: "pdAtlas1", x: 0, y: 0 },
  pdPortalBW: { asset: "pdAtlas3", x: 0, y: 1 },
  pdVolcanoB1: { asset: "pdAtlas3", x: 1, y: 1 },
};

export function expansionImage(kind: string, width: number, height: number, rotation: number): SceneNode | undefined {
  const art = TILE_ART[kind];
  if (!art) return undefined;
  return image(art.asset, {
    ...(art.x === undefined || art.y === undefined ? {} : { crop: { x: art.x / 2, y: art.y / 2, width: 0.5, height: 0.5 } }),
    width, height, rotation, borderColor: "#000000", borderWidth: 1,
  });
}
