/**
 * COLLECTOR. Steady income, no fights.
 *
 * 1. Harvest a two-crystal flank source the opponent is not using.
 * 2. Carry it straight to the shrine and bank it (20 points).
 * 3. Never use Disrupt. Save Ward for the opponent's Disrupt.
 *
 * Known weakness: Ward returns after five seconds and Disrupt after three, so a second Disrupt
 * can land. `collector.evadeWhenExposed` in config.ts adds a wall-or-step-away answer to that.
 *
 * Jev picks among the options this file offers. The file never offers an attack.
 */
import type { Action, Observation } from '../types.ts';
import { distance, execute, options, pulseClear, threatened } from '../tactical.ts';
import type { Config } from './config.ts';
import type { Memory } from './memory.ts';

export type Plan = {
  goal: 'score' | 'deny' | 'recover';
  stance: 'safe' | 'balanced' | 'aggressive';
  bankAt: number;
};
export type Skill = {
  id: string;
  description: string;
  value: number;
  /** Replaces a committed route at once. Used for danger, not for ordinary preferences. */
  interrupt?: boolean;
  run: (o: Observation) => Action;
};

// Grid ticks per cell. Native movement is slower; this only ranks routes against each other.
const CELL = 4;
const up = (b: Observation['self'], tick: number) => (b.respawnUntil ?? 0) <= tick;

/** Ward blocks one Disrupt. It needs flux, has a five-second cooldown, and cannot start during recovery. */
export function wardReady(o: Observation) {
  return o.self.flux > 0 && o.self.cooldowns[2] === 0 && (o.self.recoveryUntil ?? 0) <= o.tick;
}
/** The opponent can hit us soon: alive, within reach, no wall between us, Disrupt charging or nearly ready. */
export function hunted(o: Observation, reach: number) {
  const foe = o.opponent;
  return (
    up(foe, o.tick) &&
    distance(o.self, foe) <= reach &&
    pulseClear(o) &&
    (foe.cooldowns[4] <= 12 || (foe.pulseUntil ?? 0) > o.tick)
  );
}
/** Carrying crystals, not yet banking, the opponent can strike and Ward cannot answer. */
export function exposed(o: Observation, settings: Config) {
  return (
    o.self.cargo > 0 &&
    !o.self.depositUntil &&
    o.self.wardUntil <= o.tick &&
    !wardReady(o) &&
    hunted(o, settings.collector.exposedCells)
  );
}

/** Immediate reactions run before model advice. Keep channels stationary unless danger requires escape. */
export function reflex(o: Observation): { action: Action; reason: string } | null {
  const legal = options(o);
  const channeling = (o.self.depositUntil ?? 0) > o.tick;
  const incoming = (o.opponent.pulseUntil ?? 0) > o.tick && distance(o.self, o.opponent) <= 3;
  if (o.self.wardUntil <= o.tick && incoming) {
    // Ward first. Without Ward, a wall on the pulse line keeps the delivery alive. Otherwise step out of range.
    const tactic = legal.includes('shield') ? 'shield' : legal.includes('cover') ? 'cover' : 'escape';
    return { action: execute(o, tactic), reason: tactic };
  }
  if (o.self.wardUntil <= o.tick && threatened(o)) {
    // Walk out of a hazard column. Spend Ward on it only to protect a delivery in progress.
    const tactic = channeling && legal.includes('shield') ? 'shield' : 'escape';
    return { action: execute(o, tactic), reason: tactic };
  }
  if ((o.self.respawnUntil ?? 0) > o.tick) return { action: execute(o, 'bank'), reason: 'respawning' };
  if (channeling) return { action: execute(o, 'bank'), reason: 'finish delivery' };
  if (o.self.cargo > 0 && (o.self.cargo === 3 || o.duration - o.tick < distance(o.self, o.beacon) * 20 + 100))
    return { action: execute(o, 'bank'), reason: 'bank before timeout' };
  return null;
}

/** The options offered to Jev, best first. The first one is also the fallback when no model answer is usable. */
export function skills(o: Observation, memory: Memory, settings: Config, plan: Plan | null): Skill[] {
  const result: Skill[] = [];
  const legal = options(o),
    me = o.self,
    foe = o.opponent,
    rules = settings.collector;
  const bankAt = plan?.bankAt ?? settings.bankAt;
  const urgent = o.duration - o.tick < distance(me, o.beacon) * 5 + 80;
  const mustBank = me.cargo >= bankAt || (me.cargo > 0 && (urgent || me.health === 1));
  const foeUp = up(foe, o.tick);

  if (me.cargo > 0) {
    result.push({
      id: 'bank',
      description: `Bank ${me.cargo} crystals for ${me.cargo * 10 + (me.cargo === 3 ? (o.beacon.fullLoadBonus ?? 0) : 0)} points. Shrine is ${distance(me, o.beacon)} cells away.`,
      value: mustBank ? 100 : 30,
      run: (o) => execute(o, 'bank'),
    });
    if (rules.evadeWhenExposed && exposed(o, settings)) {
      // One Disrupt would spill a crystal and Ward cannot answer it. Do not start a delivery here.
      if (legal.includes('cover'))
        result.push({
          id: 'cover',
          description: `Ward is down. Wall off the opponent's line of fire (${distance(me, foe)} cells away), then bank behind it.`,
          value: 120,
          interrupt: true,
          run: (o) => execute(o, 'cover'),
        });
      if (me.flux > 0 && me.cooldowns[2] <= rules.maxWardWaitTicks)
        result.push({
          id: 'evade',
          description: `Ward returns in ${(me.cooldowns[2] / 20).toFixed(1)} s. Step away from the opponent until then; Disrupt reaches 3 cells.`,
          value: 110,
          interrupt: true,
          run: (o) => execute(o, 'escape'),
        });
    } else if (legal.includes('cover') && distance(me, o.beacon) <= 2 && hunted(o, 5))
      result.push({
        id: 'cover',
        description: 'Ward is ready, but a wall also blocks the next Disrupt. Costs one flux.',
        value: 40,
        run: (o) => execute(o, 'cover'),
      });
  }

  if (me.cargo < 3 && !mustBank && !urgent) {
    for (const n of o.nodes) {
      const travel = distance(me, n) * CELL;
      const wait = Math.max(0, (n.readyAt ?? 0) - o.tick - travel);
      if (wait > 40) continue; // Do not camp an empty source.
      const amount = Math.min(n.yield ?? 1, 3 - me.cargo);
      const cache = (n.yield ?? 1) >= 3;
      const foeTravel = distance(foe, n) * CELL;
      const racing = foeUp && foe.cargo < 3;
      const contested = racing && foeTravel < travel + rules.cacheLeadTicks;
      const crowded = foeUp && distance(foe, n) <= rules.crowdedCells;
      // The cache is worth 35 only as a clean full load. Otherwise it is a meeting place.
      if (cache && (contested || me.cargo > 0)) continue;
      const cost = travel + wait + distance(n, o.beacon) * CELL + (o.beacon.depositTicks ?? 24);
      const reward = 10 * amount + (me.cargo + amount === 3 ? (o.beacon.fullLoadBonus ?? 0) : 0);
      const id = `source:${n.x}:${n.z}`;
      // Abandon a route that made no physical progress.
      const stuck = memory.selected === id && o.tick - memory.stationarySince > 40 && distance(me, n) > 1;
      result.push({
        id,
        description: `Harvest ${cache ? 'the north cache' : 'flank source'} (${n.x},${n.z}): ${amount} crystals, ${distance(me, n)} cells from us, ${distance(foe, n)} from the opponent${wait ? `, ready in ${Math.round(wait / 20)} s` : ''}.`,
        value:
          (reward * 120) / Math.max(1, cost) - (contested ? 25 : 0) - (crowded ? 15 : 0) - (stuck ? 50 : 0),
        run: (o) => execute(o, cache ? 'contest' : 'collect', n),
      });
    }
    for (const l of o.loot ?? []) {
      if (l.until <= o.tick || (l.lockedSeat === me.seat && (l.unlockAt ?? 0) > o.tick)) continue;
      // Pick up dropped crystals only when we reach them first. Never race the opponent for them.
      if (distance(me, l) > 6 || (foeUp && distance(foe, l) < distance(me, l))) continue;
      result.push({
        id: `loot:${l.x}:${l.z}`,
        description: `Pick up ${l.amount} dropped crystals ${distance(me, l)} cells away; the opponent is ${distance(foe, l)} away.`,
        value: 60 / (1 + distance(me, l)),
        run: (o) => execute(o, 'collect', l, 0),
      });
    }
  }
  if (!result.length)
    result.push({
      id: 'reposition',
      description: 'Move toward the shrine while supplies recover.',
      value: 0,
      run: (o) => execute(o, 'bank'),
    });
  return result.sort((a, b) => b.value - a.value || a.id.localeCompare(b.id));
}
