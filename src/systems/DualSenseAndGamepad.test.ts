import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeBtCrc32, encodeTriggerEffect } from './DualSenseHid.ts';
import {
  HAPTIC_PROFILES,
  canTriggerHapticWithCooldown,
  computeContextLightbar,
  computeContextTriggers,
  type HapticEventType,
} from './TauriBridge.ts';
import { findBestSpatialCandidate, stepRangeValue, type SpatialRect } from './GamepadUiNavigator.ts';

describe('DualSense HID Protocol & Adaptive Triggers', () => {
  it('computes deterministic DualSense Bluetooth CRC-32 seeded with 0xA2 prefix', () => {
    const frame = new Uint8Array(78);
    frame[0] = 0x31;
    frame[1] = 0x02;
    frame[2] = 0x0f;
    frame[4] = 0x80; // weak
    frame[5] = 0xff; // strong

    const crcA = computeBtCrc32(frame, 74);
    const crcB = computeBtCrc32(frame, 74);
    assert.equal(crcA, crcB);
    assert.ok(crcA >= 0 && crcA <= 0xffffffff);

    // Changing any payload byte changes the Bluetooth CRC-32
    frame[5] = 0x40;
    const crcC = computeBtCrc32(frame, 74);
    assert.notEqual(crcA, crcC);
  });

  it('encodes all 5 DualSense trigger effect opcodes accurately', () => {
    const buf = new Uint8Array(11);

    encodeTriggerEffect(buf, 0, { kind: 'off' });
    assert.equal(buf[0], 0x05);

    encodeTriggerEffect(buf, 0, { kind: 'continuous', param1: 40, param2: 180 });
    assert.equal(buf[0], 0x01);
    assert.equal(buf[1], 40);
    assert.equal(buf[2], 180);

    encodeTriggerEffect(buf, 0, { kind: 'weapon', param1: 60, param2: 170, param3: 210 });
    assert.equal(buf[0], 0x25);
    assert.ok((buf[1] | (buf[2] << 8)) !== 0);
    assert.ok(buf[3] >= 1 && buf[3] <= 7);

    encodeTriggerEffect(buf, 0, { kind: 'feedback', param1: 72, param2: 132 });
    assert.equal(buf[0], 0x21);
    assert.ok((buf[1] | (buf[2] << 8)) !== 0);

    encodeTriggerEffect(buf, 0, { kind: 'vibration', param1: 58, param2: 112, param3: 148 });
    assert.equal(buf[0], 0x26);
    assert.ok(buf[9] >= 5 && buf[9] <= 60);
  });
});

describe('Distinct Haptic Profiles, Cooldowns, Lightbar & Context Triggers', () => {
  it('defines distinct multi-motor signatures across UI, combat, curses, and impacts', () => {
    const allTypes: HapticEventType[] = [
      'damage',
      'ult',
      'poison',
      'cold',
      'void',
      'boss_slam',
      'dash',
      'interact',
      'attack_swing',
      'hit_light',
      'hit_crit',
      'kill_elite',
      'shield_block',
      'level_up',
      'chest',
      'heal',
      'ui_move',
      'ui_confirm',
      'ui_back',
      'ui_error',
    ];

    const signatures = new Set<string>();
    for (const type of allTypes) {
      const p = HAPTIC_PROFILES[type];
      assert.ok(p, `Missing profile for ${type}`);
      assert.ok(p.steps.length >= 1);
      signatures.add(JSON.stringify(p.steps));
    }
    assert.equal(signatures.size, allTypes.length);

    // Ensure UI move uses high-freq motor gently without heavy bass shake
    assert.equal(HAPTIC_PROFILES.ui_move.steps[0].strong, 0);
    assert.ok(HAPTIC_PROFILES.ui_move.steps[0].weak > 0);
    // Boss slam hits heavier on left low-frequency motor than cold shiver
    assert.ok(HAPTIC_PROFILES.boss_slam.steps[0].strong > HAPTIC_PROFILES.cold.steps[0].strong);
    // Cold shiver pulses weakly 3 times rapidly
    assert.equal(HAPTIC_PROFILES.cold.steps.length, 3);
  });

  it('throttles duplicate haptics within cooldownMs window', () => {
    const map = new Map<HapticEventType, number>();
    assert.equal(canTriggerHapticWithCooldown(map, 'damage', 1000), true);
    assert.equal(canTriggerHapticWithCooldown(map, 'damage', 1050), false);
    assert.equal(canTriggerHapticWithCooldown(map, 'damage', 1200), true);
  });

  it('switches adaptive triggers off in menus and varies per hero & zone curse during combat', () => {
    const hubTriggers = computeContextTriggers({
      heroId: 'paladin',
      phase: 'HUB',
      debuffType: 'none',
      hpRatio: 1,
      ultReady: false,
      hapticsEnabled: true,
    });
    assert.equal(hubTriggers.l2.kind, 'off');
    assert.equal(hubTriggers.r2.kind, 'off');

    const paladinTriggers = computeContextTriggers({
      heroId: 'paladin',
      phase: 'PLAYING',
      debuffType: 'none',
      hpRatio: 0.9,
      ultReady: true,
      hapticsEnabled: true,
    });
    assert.equal(paladinTriggers.r2.kind, 'weapon');
    assert.equal(paladinTriggers.l2.kind, 'weapon');

    const astroTriggers = computeContextTriggers({
      heroId: 'astrologer',
      phase: 'PLAYING',
      debuffType: 'none',
      hpRatio: 0.9,
      ultReady: false,
      hapticsEnabled: true,
    });
    assert.equal(astroTriggers.r2.kind, 'vibration');
    assert.equal(astroTriggers.l2.kind, 'feedback');

    const lowHpLed = computeContextLightbar({
      heroId: 'saint',
      phase: 'PLAYING',
      debuffType: 'none',
      hpRatio: 0.15,
      ultReady: false,
      hapticsEnabled: true,
    });
    assert.equal(lowHpLed[0] > 200 && lowHpLed[1] < 60, true);
  });
});

describe('Gamepad UI Spatial Navigation & Slider Stepping', () => {
  const mkRect = (left: number, top: number, width = 120, height = 40): SpatialRect => ({
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
  });

  it('prefers aligned column/row candidates in all 4 directions', () => {
    const rects = [
      mkRect(40, 40),   // 0: top-left
      mkRect(220, 40),  // 1: top-right
      mkRect(40, 120),  // 2: bottom-left
      mkRect(220, 120), // 3: bottom-right
    ];

    assert.equal(findBestSpatialCandidate(rects[0], rects, 'right', 0), 1);
    assert.equal(findBestSpatialCandidate(rects[0], rects, 'down', 0), 2);
    assert.equal(findBestSpatialCandidate(rects[3], rects, 'left', 3), 2);
    assert.equal(findBestSpatialCandidate(rects[3], rects, 'up', 3), 1);
  });

  it('clamps range slider adjustments cleanly within min..max bounds', () => {
    assert.equal(stepRangeValue(50, 0, 100, 5, 1), 55);
    assert.equal(stepRangeValue(98, 0, 100, 5, 1), 100);
    assert.equal(stepRangeValue(2, 0, 100, 5, -1), 0);
  });
});
