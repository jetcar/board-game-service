import type { Ctx } from '../../sdk/types.js';
import { COSTS, RESOURCES, type Resource } from './cards.js';
import { active, adjacent, onAction, possibleActions, type ActionDescriptor, type State } from './rules.js';

export interface BotMemory { epoch: string; visits: Record<string, number> }
export const createBotMemory = (): BotMemory => ({ epoch: '', visits: {} });

/** One paced, legal decision. Waiting for a human reaction never advances their turn. */
export function stepBots(ctx: Ctx<State>, botIds: string[], memory: BotMemory): void {
  const s = ctx.state;
  if (s.phase === 'lobby' || s.phase === 'finished') return;
  const epoch = `${s.turnNumber}:${s.turn}:${s.phase}`;
  if (epoch !== memory.epoch) { memory.epoch = epoch; memory.visits = {}; }
  const bots = new Set(botIds);
  const immediate = s.blackmail?.pid ?? (s.nuke ? s.nuke.defender ?? s.nuke.attacker : null);
  const reaction = s.retaliation.at(-1)?.pid ?? s.insecure[0];
  // Combat exposes optional menus to the attacker even when only the defender may proceed.
  const candidates = immediate ? [immediate] : s.combat ? [s.combat.defender, s.combat.attacker] : [reaction ?? active(s)];
  for (const pid of candidates) {
    if (!pid || !bots.has(pid)) continue;
    let actions = possibleActions(s, pid).filter(a => !a.disabled);
    if (s.combat && !s.blackmail && !s.nuke) actions = actions.filter(a => ['combatRoll', 'combatDamage', 'combatEnd', 'combatContinue', 'retreat', 'zombie', 'regenerate'].includes(a.type));
    if (!actions.length) continue;
    const p = s.players[pid], u = s.ui[pid];
    const own = s.regions.filter(r => r.owner === pid);
    const goal = own.some(r => !r.building) && own.filter(r => r.building === 'barn').length < 3 ? COSTS.barn
      : own.some(r => r.building === 'barn') && own.filter(r => r.building === 'armory').length < 2 ? COSTS.armory : COSTS.spy;
    const need = (res: Resource): number => ((goal[res] ?? 0) - p.resources[res]) * 3 - p.resources[res] * .1;
    const targetScore = (id: string): number => {
      const r = s.regions.find(r => r.id === id)!;
      return r.owner === pid ? -100 : (r.owner ? 30 : 10) + r.herds.length * 2 + (r.building ? 5 : 0);
    };
    const score = (a: ActionDescriptor): number => {
      const value = a.payload as string, data = a.payload as Record<string, string>;
      switch (a.type) {
        case 'menu': {
          if (value === 'main') return -10;
          const times = memory.visits[`${pid}:menu:${value}`] ?? 0;
          const priorities: Record<string, number> = { build: 60, spies: 50, moveTarget: 40, nuke: 20, bank: 15 };
          return (priorities[value] ?? -100) - times * 12;
        }
        case 'mutation': return ({ adorable: 9, lucky: 8, blueBlooded: 7, regenerative: 6, parasitic: 5 } as Record<string, number>)[value] ?? 1;
        case 'bonus': case 'blackmailTake': case 'resourceSpy': return 40 + need((data?.resource ?? value) as Resource);
        case 'resourceChoice': return 10 + own.filter(r => r.resource === value).length * 4 + need(value as Resource);
        case 'paymentAdd': return 50 + p.resources[value as Resource] - (u.payment?.[value as Resource] ?? 0);
        case 'paymentCommit': return 100;
        case 'paymentWild': return 60 + p.resources[value as Resource];
        case 'prepared': return 100;
        case 'buy': return ({ barn: 100, armory: 95, spy: 65, nuke: 20 } as Record<string, number>)[data.what];
        case 'bank': return need(data.want as Resource) - need(data.give as Resource) - 5;
        case 'heal': return 55;
        case 'moveTarget': {
          const r = s.regions.find(r => r.id === value)!;
          const strength = s.regions.filter(from => adjacent(from, r)).flatMap(from => from.herds.filter(h => h.owner === pid && !h.acted)).reduce((sum, h) => sum + h.hp / 2, 0);
          // Unrevealed neutral defenders use an estimate, never their hidden count.
          const defense = r.herds.filter(h => h.owner !== pid).length + (r.humanRevealed ? r.humans : r.owner ? 0 : p.mutation === 'adorable' ? 0 : 2);
          if (r.owner === pid) return -20;
          return 20 + (strength - defense) * 8 + (r.owner ? 8 : 0) + (r.building ? 5 : 0);
        }
        case 'selectHerd': return u.selected.includes(value) ? -100 : 90;
        case 'moveCommit': return 80;
        case 'regenerate': case 'blockNuke': case 'zombie': return 200;
        case 'combatDamage': case 'pocketDamage': return value === 'human' ? 150 : 100 + (s.regions.flatMap(r => r.herds).find(h => h.id === value)?.hp ?? 0);
        case 'retreat': {
          const r = s.regions.find(r => r.id === s.combat?.region)!;
          const mine = r.herds.filter(h => h.owner === pid).reduce((sum, h) => sum + h.hp, 0);
          const theirs = r.herds.filter(h => h.owner !== pid).reduce((sum, h) => sum + h.hp, 0) + r.humans * 2;
          return theirs > mine * 2 ? 150 : -20;
        }
        case 'freeNuke': case 'launch': return targetScore(value);
        case 'pocket': return targetScore(data.region);
        case 'discard': return 5 - need(value as Resource);
        case 'endTurn': return 10;
        case 'resources': return 0;
        case 'retaliationEnd': return 0;
        case 'blackmailEnd': return -50;
        default: return 30;
      }
    };
    const chosen = actions.map(a => ({ a, score: score(a) })).sort((a, b) => b.score - a.score)[0].a;
    const key = `${pid}:${chosen.type}:${String(chosen.payload)}`;
    memory.visits[key] = (memory.visits[key] ?? 0) + 1;
    onAction(ctx, { playerId: pid, type: chosen.type, payload: chosen.payload });
    return;
  }
}
