import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Harness } from '../agent/harness.ts';
import { Memory } from '../agent/memory.ts';
import { config } from '../agent/config.ts';
import { exposed, reflex, skills } from '../agent/strategy.ts';
const fixture = JSON.parse(
  readFileSync(new URL('../fixtures/observation.json', import.meta.url), 'utf8'),
).observation;
const obs = (tick = 400) => ({ ...structuredClone(fixture), tick });
const ids = (o: any, settings = config) => skills(o, new Memory(), settings, null).map((s) => s.id);
const careful = { ...structuredClone(config), collector: { ...config.collector, evadeWhenExposed: true } };

test('the Collector never offers an attack, even beside a carrier', () => {
  const o = obs();
  o.opponent.x = o.self.x + 2;
  o.opponent.z = o.self.z;
  o.opponent.cargo = 3;
  for (const cargo of [0, 1, 2]) {
    o.self.cargo = cargo;
    assert.ok(!ids(o).some((id) => /intercept|raid|disrupt/.test(id)));
  }
});

test('two crystals mean bank: no third-crystal detour is offered', () => {
  const o = obs();
  o.self.cargo = 2;
  o.self.x = 4;
  o.self.z = 5;
  assert.deepEqual(ids(o), ['bank']);
});

test('prefers the flank source the opponent is not using', () => {
  const o = obs();
  // Both bots stand in the middle of the west edge; the opponent is already beside (4,4).
  o.self.x = 4;
  o.self.z = 12;
  o.opponent.x = 5;
  o.opponent.z = 4;
  assert.equal(ids(o)[0], 'source:4:20');
});

test('the north cache is taken only with empty hands and a head start', () => {
  const o = obs(600);
  o.self.x = 12;
  o.self.z = 6;
  assert.ok(ids(o).includes('source:12:4'));
  o.opponent.x = 12;
  o.opponent.z = 5;
  assert.ok(!ids(o).includes('source:12:4'));
  o.opponent.x = 22;
  o.opponent.z = 12;
  o.self.cargo = 1;
  assert.ok(!ids(o).includes('source:12:4'));
});

test('the plain Collector banks regardless; the experiment switch is off by default', () => {
  const o = obs();
  o.self.cargo = 2;
  o.self.x = 12;
  o.self.z = 16;
  o.opponent.x = 12;
  o.opponent.z = 19;
  o.self.cooldowns[2] = 50;
  assert.equal(config.collector.evadeWhenExposed, false);
  assert.deepEqual(ids(o), ['bank']);
});

test('evadeWhenExposed: Ward down with the opponent in reach, evade or cover outranks banking', () => {
  const o = obs();
  o.self.cargo = 2;
  o.self.x = 12;
  o.self.z = 16;
  o.opponent.x = 12;
  o.opponent.z = 19;
  o.self.cooldowns[2] = 50; // Ward used 2.5 seconds ago.
  assert.ok(exposed(o, careful));
  const offered = skills(o, new Memory(), careful, null);
  assert.ok(['cover', 'evade'].includes(offered[0]!.id));
  assert.ok(offered[0]!.interrupt);
  assert.ok(offered.some((s) => s.id === 'bank'));
  // Ward ready again: no longer exposed, bank first.
  o.self.cooldowns[2] = 0;
  assert.ok(!exposed(o, careful));
  assert.equal(ids(o, careful)[0], 'bank');
});

test('evadeWhenExposed: an exposed carrier drops its route at once and ignores older model advice', () => {
  const h = new Harness({ ...structuredClone(careful), mode: 'jev' }, () => 0);
  const o = obs();
  o.self.cargo = 1;
  o.self.x = 10;
  o.self.z = 16;
  const first = h.step(o);
  const request = first.requests[0] as any;
  h.respond({ requestId: request.requestId, result: { answers: { skill: { choice: 'bank' } } } });
  const danger = structuredClone(o);
  danger.tick = o.tick + 4;
  danger.opponent.x = 10;
  danger.opponent.z = 19;
  danger.self.cooldowns[2] = 40;
  h.step(danger);
  assert.match(h.memory.selected, /cover|evade/);
});

test('reflex saves Ward for Disrupt: walks out of a hazard, shields an incoming pulse', () => {
  const o = obs();
  o.self.cargo = 2;
  o.hazard = { x: o.self.x, warnUntil: o.tick + 6, activeUntil: o.tick + 36 };
  assert.equal(reflex(o)?.reason, 'escape');
  const p = obs();
  p.self.cargo = 2;
  p.opponent.x = p.self.x + 3;
  p.opponent.z = p.self.z;
  p.opponent.pulseUntil = p.tick + 8;
  assert.equal(reflex(p)?.reason, 'shield');
  p.self.cooldowns[2] = 70;
  assert.match(reflex(p)!.reason, /cover|escape/);
});
