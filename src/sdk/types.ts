// Minimal SDK contract. This is the surface a game author (human or AI) writes against.

export type PlayerId = string;

export interface PlayerInfo {
  id: PlayerId;
  name: string;
  connected: boolean;
}

export interface PlayerAction {
  playerId: PlayerId;
  type: string;
  payload?: unknown;
}

export type Align = "start" | "center" | "end" | "stretch";

export type TextSize = "s" | "m" | "l" | "xl";
export type ButtonVariant = "primary" | "danger" | "ghost";
export type InputType = "text" | "number";

export type SceneNode =
  | { kind: "column"; key?: string; children?: SceneNode[]; gap?: number; align?: Align }
  | { kind: "row"; key?: string; children?: SceneNode[]; gap?: number; align?: Align }
  | { kind: "stack"; key?: string; children?: SceneNode[]; action?: string; payload?: unknown }
  | { kind: "zoom-view"; key?: string; child: SceneNode; height?: number; minScale?: number; maxScale?: number }
  | { kind: "card-deck"; key?: string; children?: SceneNode[] }
  | { kind: "bandit-status"; name: string; color: string; ammo: number; purses: number; jewels: number; strongboxes: number }
  | { kind: "train"; cars: { kind: "locomotive" | "wagon"; label: string; marshal: boolean; bandits: { color: string; level: "inside" | "roof" }[]; loot: { kind: "purse" | "jewel" | "strongbox"; level: "inside" | "roof"; count: number }[] }[] }
  | { kind: "settlers-board"; asset: string; hexes: { id: string; label: string; q: number; r: number; terrain: "wood" | "brick" | "grain" | "wool" | "ore" | "desert"; number: number; vertices: string[]; edges: string[] }[]; buildings: { vertex: string; color: string; level: 1 | 2 }[]; roads: { edge: string; color: string }[]; ports?: { edge: string; rate: 2 | 3; resource: string | null }[]; robber?: string; targets?: { kind: "road" | "settlement" | "city" | "hex"; id: string; action: string; payload?: unknown }[]; width?: number; height?: number; language?: "ru" | "en" }
  | { kind: "meeple"; color: string; role?: "builder" | "robber" | "farmer"; offsetX?: number; offsetY?: number }
  | { kind: "text"; key?: string; text: string; size?: TextSize; color?: string; weight?: "normal" | "bold" }
  | { kind: "button"; key?: string; label: string; action: string; payload?: unknown; disabled?: boolean; variant?: ButtonVariant }
  | { kind: "input"; key?: string; action: string; inputType?: InputType; placeholder?: string; value?: string; submitLabel?: string }
  | { kind: "spacer"; key?: string; size?: number }
  | { kind: "divider"; key?: string }
  | { kind: "image"; key?: string; asset: string; width: number; height: number; fit?: "contain" | "fill"; rotation?: number; crop?: { x: number; y: number; width: number; height: number }; borderColor?: string; borderWidth?: number; action?: string; payload?: unknown };

export interface RenderResult {
  /** True while gathering players; TV keeps the join QR visible. Omitted: QR remains manual. */
  lobby?: boolean;
  /** Scene shown on the shared screen (TV). */
  public: SceneNode;
  /** Per-player private scenes. Phones only receive their own entry. */
  players?: Partial<Record<PlayerId, SceneNode>>;
}

export interface Ctx<S = unknown> {
  /** Mutable authoritative state. Mutate it directly. */
  state: S;
  players: PlayerInfo[];
  playerIds: PlayerId[];
  playerCount: number;
  /** Deterministic random in [0,1). */
  rng: () => number;
  setTimer: (fn: () => void, ms: number) => number;
  clearTimer: (id: number) => void;
  sendTo: (playerId: PlayerId, payload: unknown) => void;
  broadcast: (payload: unknown) => void;
  log: (...args: unknown[]) => void;
}

export interface Game<S = unknown> {
  id: string;
  title: string;
  /** One-line description shown in the catalog. */
  description?: string;
  /** Emoji icon shown in the catalog. */
  icon?: string;
  /** Data URLs embedded in the game bundle and shared with players. */
  assets?: Record<string, string>;
  minPlayers: number;
  maxPlayers: number;
  setup(): S;
  onAction(ctx: Ctx<S>, action: PlayerAction): void;
  onJoin?(ctx: Ctx<S>, player: PlayerInfo): void;
  onLeave?(ctx: Ctx<S>, playerId: PlayerId): void;
  tick?(ctx: Ctx<S>, dtMs: number): void;
  render(ctx: Ctx<S>): RenderResult;
}
