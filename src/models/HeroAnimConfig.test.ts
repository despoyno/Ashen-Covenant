import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAstroTomeCycle,
  computePaladinBladeInspectCycle,
  computePaladinShieldKnockCycle,
  computePaladinUltPhase,
  computePirouetteCycle,
  computePoseEnvelope,
  computeSaintBenedictionCycle,
  computeSaintCrosierCycle,
  computeSaintPrayerCycle,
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
    assert.ok(unarmedPoses.length >= 3, `${hero} should have unarmed idle animations`);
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
  for (let i = 0; i < 50; i++) {
    const step = stepNierDissolve(val, 1, 0.02);
    val = step.value;
    if (step.ringActive && step.ringIntensity > 0.7) sawRing = true;
  }
  assert.equal(val, 1);
  assert.equal(sawRing, true);

  for (let i = 0; i < 50; i++) {
    val = stepNierDissolve(val, 0, 0.02).value;
  }
  assert.equal(val, 0);
});

test('Paladin ultimate transitions cleanly from sword charge to shield bash', () => {
  assert.equal(computePaladinUltPhase(3.8), 'charge');
  assert.equal(computePaladinUltPhase(1.5), 'charge');
  assert.equal(computePaladinUltPhase(1.1), 'shield_bash');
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
  assert.equal(computePoseEnvelope(0, 0.9), 0);
  const early = computePoseEnvelope(0.03, 0.9);
  assert.ok(early > 0 && early < 0.01, `expected gentle start, got ${early}`);
  assert.equal(computePoseEnvelope(0.9, 0.9), 1);
  assert.equal(computePoseEnvelope(3.0, 0.9), 1);
});

test('computePaladinBladeInspectCycle raises sword smoothly, flares crimson rune, then dissolves onto back ring', () => {
  const start = computePaladinBladeInspectCycle(0);
  assert.equal(start.armRaise, 0);
  assert.equal(start.sheatheBlend, 0);

  const mid = computePaladinBladeInspectCycle(4.75);
  assert.equal(mid.armRaise, 1);
  assert.ok(mid.runeFlare > 0.8, `expected crimson rune flare during inspection, got ${mid.runeFlare}`);
  assert.equal(mid.sheatheBlend, 0);

  const stow = computePaladinBladeInspectCycle(8.9);
  assert.equal(stow.sheatheBlend, 1);
});

test('computePaladinShieldKnockCycle delivers 3 distinct shield knocks across slow cycle', () => {
  const seenKnocks = new Set<number>();
  for (let t = 0; t < 7.4; t += 0.05) {
    const s = computePaladinShieldKnockCycle(t);
    if (s.knockNumber > 0) seenKnocks.add(s.knockNumber);
  }
  assert.deepEqual([...seenKnocks].sort(), [1, 2, 3]);
  assert.equal(computePaladinShieldKnockCycle(0).armRaiseBlend, 0);
});

test('computePirouetteCycle performs smooth 360 turn and returns to calm salute', () => {
  const start = computePirouetteCycle(0);
  assert.equal(start.bodySpinY, 0);
  assert.equal(start.spinning, false);

  const mid = computePirouetteCycle(1.08);
  assert.equal(mid.spinning, true);
  assert.ok(mid.bodySpinY > 2.4 && mid.bodySpinY < 3.8);
  assert.ok(mid.cloakBillow > 0.5);

  const settleStart = computePirouetteCycle(1.85);
  assert.ok(Math.abs(settleStart.bodySpinY - Math.PI * 2) < 0.001);
});

test('Saint & Astrologer pause cycles animate smoothly over 5-10s stories', () => {
  const p0 = computeSaintPrayerCycle(0);
  assert.equal(p0.claspBlend, 0);
  const pPeak = computeSaintPrayerCycle(4.1);
  assert.equal(pPeak.claspBlend, 1);
  assert.ok(pPeak.haloBlend > 0.8);

  const b0 = computeSaintBenedictionCycle(0);
  assert.equal(b0.blessingBlend, 0);
  const bPeak = computeSaintBenedictionCycle(3.6);
  assert.equal(bPeak.blessingBlend, 1);

  const a0 = computeAstroTomeCycle(0);
  assert.equal(a0.openBlend, 0);
  const aPeak = computeAstroTomeCycle(3.8);
  assert.equal(aPeak.openBlend, 1);

  const c0 = computeSaintCrosierCycle(0);
  assert.equal(c0.raiseBlend, 0);
  const cMid = computeSaintCrosierCycle(3.8);
  assert.equal(cMid.raiseBlend, 1);
});
