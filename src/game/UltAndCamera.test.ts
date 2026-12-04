import assert from 'node:assert/strict';
import test from 'node:test';
import {
  STELLARIS_OMEN_DMG_MULT,
  computePolarCameraPosition,
  computeStellarisOmenDamage,
  shouldTriggerBubblePop,
  stepPolarOrbit,
} from './UltAndCamera.ts';

test('stepPolarOrbit keeps orbit radius invariant during rapid angle swings', () => {
  let angle = 0;
  let dist = 3.2;
  const targetAngle = Math.PI * 2.5;
  const targetDist = 3.2;

  for (let i = 0; i < 40; i++) {
    const next = stepPolarOrbit(angle, targetAngle, dist, targetDist, 12, 0.016);
    angle = next.angle;
    dist = next.dist;
    const pos = computePolarCameraPosition(0, 0, angle, dist);
    const radius = Math.hypot(pos.x, pos.z);
    assert.ok(
      Math.abs(radius - 3.2) < 1e-6,
      `Expected constant radius 3.2 during fast drag, got ${radius}`
    );
  }
});

test('computePolarCameraPosition preserves exact centered coordinates and radius', () => {
  const pos = computePolarCameraPosition(0, 0, Math.PI / 2, 4.5);
  assert.ok(Math.abs(pos.x - 4.5) < 1e-6);
  assert.ok(Math.abs(pos.z) < 1e-6);
});

test('computeStellarisOmenDamage applies +55% Omen vulnerability only while active', () => {
  assert.equal(computeStellarisOmenDamage(100, 0), 100);
  assert.equal(computeStellarisOmenDamage(100, -1), 100);
  assert.ok(Math.abs(computeStellarisOmenDamage(100, 3.5) - 100 * STELLARIS_OMEN_DMG_MULT) < 1e-6);
});

test('shouldTriggerBubblePop triggers once for trapped mobs without shatter recursion', () => {
  assert.equal(shouldTriggerBubblePop(2.0, false), true);
  assert.equal(shouldTriggerBubblePop(2.0, true), false);
  assert.equal(shouldTriggerBubblePop(0, false), false);
});
