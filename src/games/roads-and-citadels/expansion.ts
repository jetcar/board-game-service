import { tr } from "./language.js";
import type { Ctx, SceneNode } from "../../sdk/types.js";
import { button, column, row, text } from "../../sdk/scene.js";
import type { Kind } from "./edges.js";
import type { Claim, Meeple, State } from "./model.js";
import { EXPANSION_TILES } from "./expansion-tiles.js";

export function special(kind: Kind) {
  return (EXPANSION_TILES as Partial<Record<Kind, { symbol: "volcano" | "dragon" | "princess" | "portal"; princessSegment?: number }>>)[kind];
}
export const SYMBOLS = { volcano: "🌋", dragon: "🐲", princess: "♛", portal: "✦" };
export const SYMBOL_NAMES = { volcano: "Вулкан", dragon: "Дракон", princess: "Принцесса", portal: "Портал" };
export const symbolName = (s: State, symbol: keyof typeof SYMBOL_NAMES) => tr(s, SYMBOL_NAMES[symbol], { volcano: "Volcano", dragon: "Dragon", princess: "Princess", portal: "Portal" }[symbol]);
export const coordinate = (k: string) => {
  const [x, y] = k.split(",").map(Number);
  return x >= 0 && x < 26 && y >= 0 ? `${String.fromCharCode(65 + x)}${y + 1}` : `(${x},${y})`;
};

export function fairyMeeple(s: State): Meeple | undefined {
  const f = s.fairy;
  return f?.player ? s.board[f.tile]?.meeples.find(m => m.player === f.player && m.feature === f.feature && m.segment === f.segment) : undefined;
}
export function detachFairy(s: State, tile: string, removed: Meeple): void {
  const f = s.fairy;
  if (f?.tile === tile && f.player === removed.player && f.feature === removed.feature && f.segment === removed.segment) f.player = null;
}
export function startTurnBonus(s: State): void {
  const m = fairyMeeple(s), active = s.order[s.turn % s.order.length];
  if (m?.player === active) {
    s.scores[active] = (s.scores[active] ?? 0) + 1;
    s.event = tr(s, `Фея: ${s.names[active]} +1 очко`, `Fairy: ${s.names[active]} +1 point`);
  }
}

export function dragonMoves(s: State): string[] {
  if (!s.dragon || !s.dragonRun) return [];
  const [x, y] = s.dragon.split(",").map(Number);
  return [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy]) => `${x + dx},${y + dy}`)
    .filter(k => s.board[k] && !s.dragonRun!.visited.includes(k) && s.fairy?.tile !== k);
}
export function dragonPlayer(s: State): string {
  return s.order[(s.dragonRun?.playerIndex ?? s.turn) % s.order.length] ?? "";
}
export function afterMeeple(ctx: Ctx<State>, finish: (ctx: Ctx<State>, state: State) => void): void {
  const s = ctx.state;
  if (s.expansion && s.pending && special(s.pending.kind)?.symbol === "dragon" && s.dragon) {
    s.phase = "dragon";
    s.dragonRun = { visited: [s.dragon], remaining: 6, playerIndex: s.turn % s.order.length };
    s.portalPage = null;
    if (dragonMoves(s).length) return;
  }
  s.dragonRun = null;
  finish(ctx, s);
}
export function moveDragon(ctx: Ctx<State>, destination: unknown, finish: (ctx: Ctx<State>, state: State) => void): void {
  const s = ctx.state, run = s.dragonRun;
  if (!run || typeof destination !== "string" || !dragonMoves(s).includes(destination)) return;
  s.dragon = destination;
  run.visited.push(destination);
  const eaten = s.board[destination].meeples.length;
  for (const m of s.board[destination].meeples) detachFairy(s, destination, m);
  s.board[destination].meeples = [];
  s.event = tr(s, `Дракон → ${coordinate(destination)}${eaten ? ` · возвращено миплов: ${eaten}` : ""}`, `Dragon → ${coordinate(destination)}${eaten ? ` · meeples returned: ${eaten}` : ""}`);
  run.remaining--;
  run.playerIndex = (run.playerIndex + 1) % s.order.length;
  if (!run.remaining || !dragonMoves(s).length) {
    s.dragonRun = null;
    finish(ctx, s);
  }
}

type City = { nodes: Set<string>; tiles: Set<string>; meeples: Meeple[] };
export function princessTargets(s: State, city: (s: State, key: string, feature: "city", segment: number) => City) {
  const p = s.pending, spec = p && special(p.kind);
  if (!p || spec?.symbol !== "princess") return [];
  const c = city(s, `${p.x},${p.y}`, "city", spec.princessSegment ?? 0);
  const targets: { tile: string; meeple: Meeple; payload: string }[] = [];
  for (const k of c.tiles) for (const m of s.board[k].meeples) {
    if (m.feature === "city" && c.nodes.has(`${k}#${m.segment}`)) targets.push({ tile: k, meeple: m, payload: `${k}|${m.segment}|${m.player}` });
  }
  return targets;
}
export function fairyTargets(s: State, player: string) {
  return Object.entries(s.board).flatMap(([tile, t]) => t.meeples.filter(m => m.player === player).map(m => ({
    tile, meeple: m, payload: `${tile}|${m.feature}|${m.segment}`,
  })));
}
export function moveFairy(s: State, player: string, payload: unknown): boolean {
  if (!s.expansion || s.phase !== "claim" || typeof payload !== "string") return false;
  const target = fairyTargets(s, player).find(t => t.payload === payload);
  if (!target || target.tile === s.dragon) return false;
  s.fairy = { tile: target.tile, player, feature: target.meeple.feature, segment: target.meeple.segment };
  s.event = tr(s, `Фея защищает ${coordinate(target.tile)} · ${s.names[player]}`, `Fairy protects ${coordinate(target.tile)} · ${s.names[player]}`);
  return true;
}

export type PortalTarget = Claim & { tile: string; payload: string };
export function portalTargets(s: State, claims: (s: State, x: number, y: number, remote?: boolean) => Claim[]): PortalTarget[] {
  if (!s.pending || special(s.pending.kind)?.symbol !== "portal") return [];
  const pending = `${s.pending.x},${s.pending.y}`;
  return Object.keys(s.board).filter(k => k !== pending && k !== s.dragon).flatMap(tile => {
    const [x, y] = tile.split(",").map(Number);
    return claims(s, x, y, true).map(c => ({ ...c, tile, payload: `${tile}|${c.feature}|${c.segment}` }));
  });
}
export function expansionLobby(s: State, canToggle: boolean): SceneNode[] {
  return [text(tr(s, `Принцесса и дракон: ${s.expansion ? "включено · +30 тайлов" : "выключено"}`, `The Princess and the Dragon: ${s.expansion ? "enabled · +30 tiles" : "disabled"}`), { size: "m", color: "#D8B4FE" }),
    ...(canToggle ? [button(s.expansion ? tr(s, "Выключить дополнение", "Disable expansion") : tr(s, "Включить принцессу и дракона", "Enable the Princess and the Dragon"), "expansion", { payload: s.expansion ? "off" : "on" })] : [])];
}
const featureName = (s: State, f: Meeple["feature"]) => ({ city: tr(s, "город", "city"), road: tr(s, "дорога", "road"), field: tr(s, "поле", "field"), abbey: tr(s, "монастырь", "monastery") })[f];
export function fairyButtons(s: State, active: string): SceneNode[] {
  if (!s.expansion || s.phase !== "claim") return [];
  return fairyTargets(s, active).filter(t => t.tile !== s.dragon).map(t => button(
    tr(s, `Фея → ${coordinate(t.tile)} · ${featureName(s,t.meeple.feature)} ${t.meeple.segment + 1}`, `Fairy → ${coordinate(t.tile)} · ${featureName(s,t.meeple.feature)} ${t.meeple.segment + 1}`), "fairy", { payload: t.payload },
  ));
}
export function portalButtons(s: State, targets: PortalTarget[]): SceneNode[] {
  if (!targets.length) return [];
  if (s.portalPage === null) return [button(tr(s, "Портал: выбрать другой тайл", "Portal: choose another tile"), "portal-page", { payload: 0 })];
  const page = Math.min(s.portalPage, Math.floor((targets.length - 1) / 6));
  return [text(tr(s, "Портал · незанятые незавершённые объекты", "Portal · unoccupied, incomplete features"), { size: "s" }),
    ...targets.slice(page * 6, page * 6 + 6).map(t => button(`${coordinate(t.tile)} · ${featureName(s,t.feature)} ${t.segment + 1}`, "portal", { payload: t.payload })),
    row([button(tr(s, "← портал", "← portal"), "portal-page", { payload: Math.max(0, page - 1), disabled: page === 0 }),
      text(`${page + 1}/${Math.ceil(targets.length / 6)}`),
      button(tr(s, "портал →", "portal →"), "portal-page", { payload: page + 1, disabled: (page + 1) * 6 >= targets.length })]),
    button(tr(s, "Вернуться к своему тайлу", "Return to your tile"), "portal-page", { payload: "close" })];
}
export function dragonPhone(s: State): SceneNode {
  const current = dragonPlayer(s);
  const direction = (destination: string) => {
    const [x,y] = (s.dragon ?? "0,0").split(",").map(Number), [nx,ny] = destination.split(",").map(Number);
    return nx > x ? tr(s, "→ вправо", "→ right") : nx < x ? tr(s, "← влево", "← left") : ny > y ? tr(s, "↓ вниз", "↓ down") : tr(s, "↑ вверх", "↑ up");
  };
  return column([text(tr(s, "Ход дракона", "Dragon’s turn"), { size: "l", weight: "bold" }),
    text(tr(s, `${s.names[current]} · осталось шагов: ${s.dragonRun?.remaining ?? 0}`, `${s.names[current]} · steps left: ${s.dragonRun?.remaining ?? 0}`)),
    text(tr(s, `Дракон: ${s.dragon ? coordinate(s.dragon) : "—"} · фея: ${s.fairy ? coordinate(s.fairy.tile) : "—"}`, `Dragon: ${s.dragon ? coordinate(s.dragon) : "—"} · fairy: ${s.fairy ? coordinate(s.fairy.tile) : "—"}`), { size: "s" }),
    ...dragonMoves(s).map(k => button(tr(s, `${direction(k)} · ${coordinate(k)} · миплов: ${s.board[k].meeples.length}`, `${direction(k)} · ${coordinate(k)} · meeples: ${s.board[k].meeples.length}`), "dragon-move", { payload: k })),
    text(tr(s, "6 шагов по соседним тайлам. Нельзя возвращаться и заходить к фее.", "Move up to 6 steps onto adjacent tiles. No revisiting tiles or entering the fairy’s tile."), { size: "s" }),
  ], { gap: 10 });
}
