import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePaladinUltPhase,
  computePirouetteCycle,
  computePoseEnvelope,
  computeSaintUltStage,
  getDefaultPauseIdle,
  getHeroIdleCatalog,
  getNextHeroIdle,
  heroUsesWeaponInPose,
  stepNierDissolve,
} from './HeroAnimConfig';

test('each hero has exactly 6 distinct idle animations and starts unarmed', () => {
  for (const hero of ['paladin', 'saint', 'astrologer'] as const) {
    const list = getHeroIdleCatalog(hero);
    assert.equal(list.length, 6, `${hero} should have 6 idles`);
    const ids = new Set(list.map((i) => i.id));
    assert.equal(ids.size, 6, `${hero} idle IDs must be unique`);

    const def = getDefaultPauseIdle(hero);
    assert.equal(heroUsesWeaponInPose(hero, def), false, `${hero} default pause idle must be unarmed`);

    const weaponPoses = list.filter((i) => i.usesWeapon);
    const unarmedPoses = list.filter((i) => !i.usesWeapon);
    assert.ok(weaponPoses.length >= 2, `${hero} should have weapon-using idle animations`);
    assert.ok(unarmedPoses.length >= 4, `${hero} should have unarmed idle animations`);
  }
});

test('getNextHeroIdle wraps cleanly across all 6 animations', () => {
  let cur = getDefaultPauseIdle('saint');
  const visited: string[] = [cur];
  for (let i = 0; i < 5; i++) {
    const next = getNextHeroIdle('saint', cur, 1);
    visited.push(next.id);
    cur = next.id;
  }
  assert.equal(new Set(visited).size, 6);
  const wrapped = getNextHeroIdle('saint', cur, 1);
  assert.equal(wrapped.id, visited[0]);
});

test('NieR weapon dissolve smoothly transitions and peaks ring at midpoint', () => {
  let val = 0;
  let sawRing = false;
  for (let i = 0; i < 30; i++) {
    const step = stepNierDissolve(val, 1, 0.02);
    val = step.value;
    if (step.ringActive && step.ringIntensity > 0.7) sawRing = true;
  }
  assert.equal(val, 1);
  assert.equal(sawRing, true);

  for (let i = 0; i < 30; i++) {
    val = stepNierDissolve(val, 0, 0.02).value;
  }
  assert.equal(val, 0);
});

test('Paladin ultimate transitions cleanly from sword charge to shield bash', () => {
  assert.equal(computePaladinUltPhase(2.2), 'charge');
  assert.equal(computePaladinUltPhase(1.2), 'charge');
  assert.equal(computePaladinUltPhase(0.9), 'shield_bash');
  assert.equal(computePaladinUltPhase(0.05), 'shield_bash');
  assert.equal(computePaladinUltPhase(0), 'none');
});

test('Saint ultimate circle tracks charge, explosion, and completion', () => {
  const c = computeSaintUltStage(0.25, 0.55, 0.75);
  assert.equal(c.stage, 'charge');
  assert.ok(c.chargeProgress > 0.4 && c.chargeProgress < 0.5);

  const e = computeSaintUltStage(0.85, 0.55, 0.75);
  assert.equal(e.stage, 'explode');
  assert.equal(e.chargeProgress, 1);
  assert.ok(e.explodeProgress > 0.3 && e.explodeProgress < 0.5);

  const d = computeSaintUltStage(1.5, 0.55, 0.75);
  assert.equal(d.stage, 'done');
});

test('computePoseEnvelope starts at 0 with zero initial velocity and settles at 1', () => {
  assert.equal(computePoseEnvelope(0, 0.6), 0);
  const early = computePoseEnvelope(0.03, 0.6);
  assert.ok(early > 0 && early < 0.01, `expected gentle start, got ${early}`);
  assert.equal(computePoseEnvelope(0.6, 0.6), 1);
  assert.equal(computePoseEnvelope(3.0, 0.6), 1);
});

test('computePirouetteCycle performs smooth 360 turn and returns to calm salute', () => {
  const start = computePirouetteCycle(0);
  assert.equal(start.bodySpinY, 0);
  assert.equal(start.spinning, false);

  const mid = computePirouetteCycle(1.08);
  assert.equal(mid.spinning, true);
  assert.ok(mid.bodySpinY > 2.4 && mid.bodySpinY < 3.8);
  assert.ok(mid.cloakBillow > 0.5);

  const endSpin = computePirouetteCycle(1.849);
  assert.ok(Math.abs(endSpin.bodySpinY - Math.PI * 2) < 0.05);

  const settleStart = computePirouetteCycle(1.85);
  assert.ok(Math.abs(settleStart.bodySpinY - Math.PI * 2) < 0.001);

  const hold = computePirouetteCycle(3.2);
  assert.equal(hold.spinning, false);
  assert.ok(Math.abs(hold.bodySpinY - Math.PI * 2) < 0.001);
});

