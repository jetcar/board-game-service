import type { Align, ButtonVariant, InputType, SceneNode, TextSize } from "./types.js";

export function column(
  children: SceneNode[] = [],
  opts: { gap?: number; align?: Align; key?: string } = {},
): SceneNode {
  return { kind: "column", children, ...opts };
}

export function row(
  children: SceneNode[] = [],
  opts: { gap?: number; align?: Align; key?: string } = {},
): SceneNode {
  return { kind: "row", children, ...opts };
}

export function stack(children: SceneNode[] = [], opts: { action?: string; payload?: unknown; key?: string } = {}): SceneNode {
  return { kind: "stack", children, ...opts };
}

export function zoomView(
  child: SceneNode,
  opts: { height?: number; minScale?: number; maxScale?: number; key?: string } = {},
): SceneNode {
  return { kind: "zoom-view", child, ...opts };
}

/** Local swipe navigation; does not dispatch a gameplay action. */
export function cardDeck(children: SceneNode[], key: string): SceneNode {
  return { kind: "card-deck", children, key };
}

export function meeple(color: string, opts: { role?: "builder" | "robber" | "farmer"; offsetX?: number; offsetY?: number } = {}): SceneNode {
  return { kind: "meeple", color, ...opts };
}

export function settlersBoard(
  asset: string,
  hexes: Extract<SceneNode, { kind: "settlers-board" }>["hexes"],
  buildings: Extract<SceneNode, { kind: "settlers-board" }>["buildings"],
  roads: Extract<SceneNode, { kind: "settlers-board" }>["roads"],
  ports: NonNullable<Extract<SceneNode, { kind: "settlers-board" }>["ports"]> = [],
  opts: {
    robber?: string;
    targets?: NonNullable<Extract<SceneNode, { kind: "settlers-board" }>["targets"]>;
    width?: number;
    height?: number;
    language?: "ru" | "en";
  } = {},
): SceneNode {
  return { kind: "settlers-board", asset, hexes, buildings, roads, ports, ...opts };
}

export function text(
  text: string,
  opts: { size?: TextSize; color?: string; weight?: "normal" | "bold"; key?: string } = {},
): SceneNode {
  return { kind: "text", text, ...opts };
}

export function button(
  label: string,
  action: string,
  opts: { disabled?: boolean; variant?: ButtonVariant; payload?: unknown; key?: string } = {},
): SceneNode {
  return { kind: "button", label, action, ...opts };
}

export function input(
  action: string,
  opts: { inputType?: InputType; placeholder?: string; value?: string; submitLabel?: string; key?: string } = {},
): SceneNode {
  return { kind: "input", action, ...opts };
}

export function spacer(size = 16): SceneNode {
  return { kind: "spacer", size };
}

export function divider(): SceneNode {
  return { kind: "divider" };
}

export function image(asset: string, opts: { width: number; height: number; fit?: "contain" | "fill"; rotation?: number; crop?: { x: number; y: number; width: number; height: number }; key?: string; borderColor?: string; borderWidth?: number; action?: string; payload?: unknown }): SceneNode {
  return { kind: "image", asset, ...opts };
}
