import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BESTIARY_BY_ID,
  recordEncounterInMap,
  recordKillInMap,
  recordTraitInMap,
  resolveBestiaryEntryView,
} from './BestiaryCatalog';

test('Bestiary entries conceal lore and abilities with ??? until encountered and witnessed', () => {
  const treant = BESTIARY_BY_ID.sahur!;
  assert.ok(treant, 'Elder Treant entry should exist under sahur key');

  const hidden = resolveBestiaryEntryView(treant, undefined, 'ru');
  assert.equal(hidden.discovered, false);
  assert.equal(hidden.kills, 0);
  assert.equal(hidden.lore, '???');
  assert.ok(hidden.traits.every((tr) => !tr.unlocked && tr.title === '???' && tr.desc === '???'));

  const enc = recordEncounterInMap({}, 'sahur');
  assert.equal(enc.changed, true);
  const discoveredOnly = resolveBestiaryEntryView(treant, enc.next.sahur, 'ru');
  assert.equal(discoveredOnly.discovered, true);
  assert.notEqual(discoveredOnly.lore, '???');
  assert.equal(discoveredOnly.unlockedTraitCount, 0);
  assert.ok(discoveredOnly.traits.every((tr) => !tr.unlocked && tr.desc === '???'));

  const afterDash = recordTraitInMap(enc.next, 'sahur', 'treant_dash');
  assert.equal(afterDash.changed, true);
  const afterPhase2 = recordTraitInMap(afterDash.next, 'sahur', 'treant_phase2');
  const killed = recordKillInMap(afterPhase2.next, 'sahur');

  const partialView = resolveBestiaryEntryView(treant, killed.next.sahur, 'ru');
  assert.equal(partialView.kills, 1);
  assert.equal(partialView.unlockedTraitCount, 2);

  const dashTrait = partialView.traits.find((tr) => tr.id === 'treant_dash')!;
  const logTrait = partialView.traits.find((tr) => tr.id === 'treant_log')!;
  const p2Trait = partialView.traits.find((tr) => tr.id === 'treant_phase2')!;

  assert.equal(dashTrait.unlocked, true);
  assert.notEqual(dashTrait.desc, '???');
  assert.equal(p2Trait.unlocked, true);
  assert.equal(p2Trait.phase, 'phase2');
  assert.equal(logTrait.unlocked, false);
  assert.equal(logTrait.title, '???');
  assert.equal(logTrait.desc, '???');
});

test('Bestiary trait recording is idempotent when already witnessed', () => {
  const first = recordTraitInMap({}, 'plague_knight', 'knight_front_shield');
  assert.equal(first.changed, true);
  const second = recordTraitInMap(first.next, 'plague_knight', 'knight_front_shield');
  assert.equal(second.changed, false);
});

test('All Zone 2-5 bosses define radial, fan, dash, and phase2 traits', () => {
  for (const bossId of ['blight_matriarch', 'ashen_behemoth', 'blight_archon', 'void_sovereign'] as const) {
    const entry = BESTIARY_BY_ID[bossId]!;
    assert.ok(entry, `Missing bestiary entry for ${bossId}`);
    assert.equal(entry.traits.length, 4, `${bossId} should have 4 traits`);
    assert.ok(entry.traits.some((tr) => tr.phase === 'phase2'), `${bossId} should have phase2 trait`);
  }
});
