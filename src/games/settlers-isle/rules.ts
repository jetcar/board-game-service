export const RESOURCES = ["wood", "brick", "grain", "wool", "ore"] as const;
export type Resource = typeof RESOURCES[number];
export type Stock = Record<Resource, number>;
export type Building = { owner: string; level: 1 | 2 };
export type Hex = { id: string; q: number; r: number; terrain: Resource | "desert"; number: number; vertices: string[]; edges: string[] };
export type Vertex = { id: string; x: number; y: number; hexes: string[]; edges: string[]; neighbors: string[] };
export type Edge = { id: string; ends: [string, string] };
export type Port = { id: string; edge: string; vertices: [string, string]; rate: 2 | 3; resource: Resource | null };
export type Board = { hexes: Hex[]; vertices: Record<string, Vertex>; edges: Record<string, Edge>; ports: Port[] };
export type Build = "road" | "settlement" | "city";
export type State = {
  board: Board; order: string[]; names: Record<string, string>; stock: Record<string, Stock>;
  buildings: Record<string, Building>; roads: Record<string, string>; turn: number;
  phase: "lobby" | "roll" | "harvest" | "build" | "finished";
  dice: [number, number] | null; winner: string | null; message: string;
  notices: Record<string, string>; menu: Build | "trade" | null; page: number; tradeFrom: Resource | null;
};
export const COSTS: Record<Build, Partial<Stock>> = {
  road: { wood: 1, brick: 1 }, settlement: { wood: 1, brick: 1, grain: 1, wool: 1 }, city: { grain: 2, ore: 3 },
};
export const emptyStock = (): Stock => ({ wood: 0, brick: 0, grain: 0, wool: 0, ore: 0 });

// Integer corner coordinates make neighboring axial hexes share exact vertices.
export function createBoard(): Board {
  const vertices: Board["vertices"] = {}, edges: Board["edges"] = {}, hexes: Hex[] = [];
  const coords = new Map<string, string>(), pairs = new Map<string, string>();
  const offsets = [[1, 1], [0, 2], [-1, 1], [-1, -1], [0, -2], [1, -1]];
  const terrain: Resource[] = ["wood", "grain", "wool", "brick", "ore", "wood", "wool", "grain", "brick", "ore", "wood", "grain", "wool", "ore", "brick", "grain", "wood", "wool"];
  const numbers = [5, 2, 6, 3, 8, 10, 9, 12, 11, 4, 8, 10, 9, 4, 5, 6, 3, 11];
  let producing = 0;
  for (let r = -2; r <= 2; r++) for (let q = -2; q <= 2; q++) {
    if (Math.abs(q + r) > 2) continue;
    const id = `${q},${r}`, desert = q === 0 && r === 0;
    const hex: Hex = { id, q, r, terrain: desert ? "desert" : terrain[producing], number: desert ? 0 : numbers[producing++], vertices: [], edges: [] };
    for (const [dx, dy] of offsets) {
      const x = 2 * q + r + dx, y = 3 * r + dy, key = `${x},${y}`;
      let vid = coords.get(key);
      if (!vid) { vid = `V${coords.size + 1}`; coords.set(key, vid); vertices[vid] = { id: vid, x, y, hexes: [], edges: [], neighbors: [] }; }
      vertices[vid].hexes.push(id); hex.vertices.push(vid);
    }
    for (let i = 0; i < 6; i++) {
      const a = hex.vertices[i], b = hex.vertices[(i + 1) % 6], key = [a, b].sort().join(":");
      let eid = pairs.get(key);
      if (!eid) {
        eid = `E${pairs.size + 1}`; pairs.set(key, eid); edges[eid] = { id: eid, ends: [a, b] };
        vertices[a].edges.push(eid); vertices[b].edges.push(eid);
        vertices[a].neighbors.push(b); vertices[b].neighbors.push(a);
      }
      hex.edges.push(eid);
    }
    hexes.push(hex);
  }
  const coastEdges = Object.values(edges)
    .filter(e => hexes.filter(h => h.edges.includes(e.id)).length === 1)
    .sort((a, b) => {
      const angle = (e: Edge) => {
        const va = vertices[e.ends[0]], vb = vertices[e.ends[1]];
        return Math.atan2((va.y + vb.y) / 2, ((va.x + vb.x) / 2) * Math.sqrt(3) / 2);
      };
      return angle(a) - angle(b);
    });
  const portSpecs: { rate: 2 | 3; resource: Resource | null }[] = [
    { rate: 3, resource: null }, { rate: 2, resource: "grain" }, { rate: 2, resource: "ore" },
    { rate: 3, resource: null }, { rate: 2, resource: "wool" }, { rate: 3, resource: null },
    { rate: 2, resource: "brick" }, { rate: 2, resource: "wood" }, { rate: 3, resource: null },
  ];
  const portIndices = [0, 3, 6, 10, 13, 16, 20, 23, 26];
  const ports: Port[] = portIndices.map((idx, i) => {
    const edge = coastEdges[idx];
    return { id: `P${i + 1}`, edge: edge.id, vertices: edge.ends, ...portSpecs[i] };
  });
  return { hexes, vertices, edges, ports };
}

export function tradeRate(s: State, pid: string, resource: Resource): number {
  let best = 4;
  for (const port of s.board.ports) {
    if (!port.vertices.some(v => s.buildings[v]?.owner === pid)) continue;
    if (port.rate === 3) best = Math.min(best, 3);
    if (port.rate === 2 && port.resource === resource) best = Math.min(best, 2);
  }
  return best;
}

export function points(s: State, pid: string): number {
  return Object.values(s.buildings).reduce((sum, b) => sum + (b.owner === pid ? b.level : 0), 0);
}
export function canAfford(s: State, pid: string, kind: Build): boolean {
  return !!s.stock[pid] && RESOURCES.every(r => s.stock[pid][r] >= (COSTS[kind][r] ?? 0));
}
export function clearSite(s: State, id: string): boolean {
  const vertex = s.board.vertices[id];
  return !!vertex && !s.buildings[id] && vertex.neighbors.every(n => !s.buildings[n]);
}
export function legalBuild(s: State, pid: string, kind: Build, id: string): boolean {
  if (kind === "city") return s.buildings[id]?.owner === pid && s.buildings[id]?.level === 1;
  if (kind === "settlement") return clearSite(s, id) && s.board.vertices[id].edges.some(e => s.roads[e] === pid);
  const edge = Object.hasOwn(s.board.edges, id) ? s.board.edges[id] : undefined;
  return !!edge && !s.roads[id] && edge.ends.some(v => {
    const building = s.buildings[v];
    if (building) return building.owner === pid;
    return s.board.vertices[v].edges.some(e => s.roads[e] === pid);
  });
}
export function legalTargets(s: State, pid: string, kind: Build): string[] {
  return Object.keys(kind === "road" ? s.board.edges : s.board.vertices).filter(id => legalBuild(s, pid, kind, id));
}
export function construct(s: State, pid: string, kind: Build, id: string): boolean {
  if (!legalBuild(s, pid, kind, id) || !canAfford(s, pid, kind)) return false;
  for (const resource of RESOURCES) s.stock[pid][resource] -= COSTS[kind][resource] ?? 0;
  if (kind === "road") s.roads[id] = pid;
  else s.buildings[id] = { owner: pid, level: kind === "city" ? 2 : 1 };
  if (points(s, pid) >= 10) { s.winner = pid; s.phase = "finished"; }
  return true;
}
export function produce(s: State, roll: number): void {
  for (const hex of s.board.hexes) {
    if (hex.terrain === "desert" || hex.number !== roll) continue;
    for (const vid of hex.vertices) {
      const building = s.buildings[vid];
      if (building && s.stock[building.owner]) s.stock[building.owner][hex.terrain] += building.level;
    }
  }
}
export function startIsland(s: State): void {
  for (const pid of s.order) s.stock[pid] = { wood: 2, brick: 2, grain: 1, wool: 1, ore: 0 };
  // Two separated arcs per player keep every starting network away from its partner.
  for (let round = 0; round < 2; round++) for (let seat = 0; seat < s.order.length; seat++) {
    const pid = s.order[seat], angle = (seat / s.order.length + round / (2 * s.order.length)) * 2 * Math.PI;
    const tx = Math.cos(angle) * 3.3, ty = Math.sin(angle) * 3.3;
    const candidates = Object.values(s.board.vertices).filter(v => clearSite(s, v.id));
    candidates.sort((a, b) => {
      const rank = (v: Vertex) => Math.hypot(v.x * Math.sqrt(3) / 2 - tx, v.y / 2 - ty) - v.hexes.length * .18;
      return rank(a) - rank(b);
    });
    const vertex = candidates[0];
    s.buildings[vertex.id] = { owner: pid, level: 1 };
    const roads = vertex.edges.filter(e => !s.roads[e]);
    roads.sort((a, b) => {
      const rank = (e: string) => {
        const other = s.board.vertices[s.board.edges[e].ends.find(v => v !== vertex.id)!];
        return Math.hypot(other.x * Math.sqrt(3) / 2, other.y / 2);
      };
      return rank(a) - rank(b);
    });
    s.roads[roads[0]] = pid;
    if (round === 1) for (const id of vertex.hexes) {
      const hex = s.board.hexes.find(h => h.id === id)!;
      if (hex.terrain !== "desert") s.stock[pid][hex.terrain]++;
    }
  }
  s.phase = "roll"; s.message = "Остров заселён. Бросьте два кубика.";
}
