import type { Ctx, Game, PlayerAction, PlayerId, PlayerInfo, RenderResult } from "./types.js";

export type RuntimeEvent =
  | { kind: "render" }
  | { kind: "message"; playerId: PlayerId; payload: unknown }
  | { kind: "broadcast"; payload: unknown }
  | { kind: "playerJoined"; player: PlayerInfo }
  | { kind: "playerLeft"; playerId: PlayerId };

interface TimerEntry {
  id: number;
  fn: () => void;
  at: number;
}

/**
 * Host-side orchestrator. In the spike it runs in Node; in production this is
 * the same code running inside the TV's sandboxed engine.
 *
 * The runtime is deliberately headless: rendering is driven by `game.render()`
 * returning a scene tree, and the host decides how to paint/route it.
 */
export class GameRuntime<S = unknown> {
  private game: Game<S>;
  private state: S;
  private players = new Map<PlayerId, PlayerInfo>();
  private timers = new Map<number, TimerEntry>();
  private nextTimerId = 1;
  private nextPlayerId = 1;
  private seed: number;
  private now = 0;
  private onEvent: (e: RuntimeEvent) => void;

  constructor(game: Game<S>, opts: { seed?: number; onEvent?: (e: RuntimeEvent) => void } = {}) {
    this.game = game;
    this.seed = (opts.seed ?? Math.floor(Math.random() * 0x7fffffff)) >>> 0;
    this.onEvent = opts.onEvent ?? (() => {});
    this.state = game.setup();
  }

  getState(): S {
    return this.state;
  }

  listPlayers(): PlayerInfo[] {
    return [...this.players.values()];
  }

  getPlayer(id: PlayerId): PlayerInfo | undefined {
    return this.players.get(id);
  }

  addPlayer(name?: string): PlayerId {
    const id = `p${this.nextPlayerId++}`;
    const info: PlayerInfo = { id, name: (name ?? "").trim() || id, connected: true };
    this.players.set(id, info);
    this.game.onJoin?.(this.makeCtx(), info);
    this.emit({ kind: "playerJoined", player: info });
    this.emit({ kind: "render" });
    return id;
  }

  removePlayer(id: PlayerId): void {
    if (!this.players.has(id)) return;
    this.players.delete(id);
    this.game.onLeave?.(this.makeCtx(), id);
    this.emit({ kind: "playerLeft", playerId: id });
    this.emit({ kind: "render" });
  }

  dispatch(action: PlayerAction): void {
    this.game.onAction(this.makeCtx(), action);
    this.emit({ kind: "render" });
  }

  /** Advance the clock; fires due timers, then calls game.tick. */
  tick(dtMs: number): void {
    this.now += dtMs;
    const due: number[] = [];
    for (const [id, t] of this.timers) {
      if (t.at <= this.now) due.push(id);
    }
    let fired = false;
    for (const id of due) {
      const t = this.timers.get(id);
      if (!t) continue;
      this.timers.delete(id);
      t.fn();
      fired = true;
    }
    this.game.tick?.(this.makeCtx(), dtMs);
    if (fired) this.emit({ kind: "render" });
  }

  snapshot(): RenderResult {
    return this.game.render(this.makeCtx());
  }

  private emit(e: RuntimeEvent): void {
    this.onEvent(e);
  }

  private setTimer(fn: () => void, ms: number): number {
    const id = this.nextTimerId++;
    this.timers.set(id, { id, fn, at: this.now + ms });
    return id;
  }

  private makeCtx(): Ctx<S> {
    const players = [...this.players.values()];
    return {
      state: this.state,
      players,
      playerIds: players.map((p) => p.id),
      playerCount: players.length,
      rng: () => {
        let x = this.seed;
        x ^= x << 13;
        x >>>= 0;
        x ^= x >> 17;
        x ^= x << 5;
        x >>>= 0;
        this.seed = x;
        return x / 4294967296;
      },
      setTimer: (fn, ms) => this.setTimer(fn, ms),
      clearTimer: (id) => {
        this.timers.delete(id);
      },
      sendTo: (pid, payload) => this.emit({ kind: "message", playerId: pid, payload }),
      broadcast: (payload) => this.emit({ kind: "broadcast", payload }),
      log: (...args) => console.log(`[${this.game.id}]`, ...args),
    };
  }
}
