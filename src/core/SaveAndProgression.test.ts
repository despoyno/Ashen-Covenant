import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultSave,
  getAutosaveMeta,
  loadAutosave,
  loadSlotEntry,
  saveToSlot,
  writeAutosave,
} from './SaveManager';
import type { ActiveRunSnapshot } from './types';
import {
  getDifficultyRequirement,
  getZoneCurseTier,
  isDifficultyUnlocked,
} from '../systems/ZoneManager';
import { getHeroIdleCatalog } from '../models/HeroAnimConfig';

function ensureMemoryLocalStorage(): void {
  const store = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

test('SaveManager roundtrips post-run autosave and active-run manual slots cleanly', () => {
  ensureMemoryLocalStorage();

  const save = createDefaultSave();
  save.gold = 920;
  save.visitedZones = [1, 2, 3];
  save.defeatedBosses = ['sahur'];

  writeAutosave(save, { heroId: 'saint', zoneId: 2, runTime: 615, runLevel: 18 });
  const autoMeta = getAutosaveMeta();
  assert.equal(autoMeta.empty, false);
  assert.equal(autoMeta.isAutosave, true);
  assert.equal(autoMeta.heroId, 'saint');
  assert.equal(autoMeta.zoneId, 2);
  assert.equal(autoMeta.runTime, 615);
  assert.equal(autoMeta.runLevel, 18);

  const loadedAuto = loadAutosave();
  assert.ok(loadedAuto);
  assert.equal(loadedAuto.gold, 920);
  assert.deepEqual(loadedAuto.defeatedBosses, ['sahur']);

  const activeRun: ActiveRunSnapshot = {
    savedAt: Date.now(),
    heroId: 'astrologer',
    zoneId: 3,
    difficulty: 2,
    runTime: 245,
    runLevel: 9,
    xp: 14,
    xpToNext: 45,
    hp: 88,
    kills: 175,
    runGold: 310,
    ultCharge: 64,
    flowMult: 2.25,
    flowProgress: 0.55,
    falseLivesUsed: 0,
    storyRelicClaimed: true,
    playerX: -4.5,
    playerZ: 7.25,
    primaryWeaponLevel: 4,
    primaryEvolved: false,
    secondaryWeapons: { shurikens: 3, storm_orb: 2 },
    secondaryEvolved: {},
    passives: { cooldown: 2, crit_chance: 1 },
    runMaterials: { plague_bone: 1, void_shard: 0, cursed_iron: 2, astral_dust: 1 },
  };

  saveToSlot(2, save, activeRun);
  const slotEntry = loadSlotEntry(2);
  assert.ok(slotEntry);
  assert.ok(slotEntry.activeRun);
  assert.equal(slotEntry.activeRun.heroId, 'astrologer');
  assert.equal(slotEntry.activeRun.zoneId, 3);
  assert.equal(slotEntry.activeRun.runLevel, 9);
  assert.equal(slotEntry.activeRun.secondaryWeapons.shurikens, 3);
  assert.equal(slotEntry.activeRun.playerX, -4.5);

  save.gold = 1450;
  saveToSlot(3, save, null);
  const postRunEntry = loadSlotEntry(3);
  assert.ok(postRunEntry);
  assert.equal(postRunEntry.activeRun, null);
  assert.equal(postRunEntry.save.gold, 1450);
  assert.deepEqual(postRunEntry.save.defeatedBosses, ['sahur']);
});

test('ZoneManager gates Hardmode difficulties 4 & 5 behind Shop progression and computes Curse tiers', () => {
  const base = createDefaultSave();
  assert.equal(isDifficultyUnlocked(base, 1), true);
  assert.equal(isDifficultyUnlocked(base, 2), true);
  assert.equal(isDifficultyUnlocked(base, 3), true);
  assert.equal(isDifficultyUnlocked(base, 4), false);
  assert.equal(isDifficultyUnlocked(base, 5), false);

  const midShop = createDefaultSave();
  midShop.metaUpgrades.hp = 2;
  midShop.metaUpgrades.damage = 2;
  midShop.metaUpgrades.crit = 1;
  midShop.zoneRelics[2] = 1;
  assert.equal(isDifficultyUnlocked(midShop, 4), true);
  assert.equal(isDifficultyUnlocked(midShop, 5), false);

  const highShop = createDefaultSave();
  highShop.metaUpgrades.hp = 4;
  highShop.metaUpgrades.damage = 4;
  highShop.zoneRelics[2] = 2;
  highShop.craftedGear = ['iron_buckler', 'astral_locket'];
  const req5 = getDifficultyRequirement(highShop, 5);
  assert.equal(req5.unlocked, true);

  // Curse archive tiers
  assert.equal(getZoneCurseTier(base, 1), 0);
  assert.equal(getZoneCurseTier(base, 2), 0);
  base.zoneRelics[2] = 1;
  assert.equal(getZoneCurseTier(base, 2), 1);
  base.zoneRelics[2] = 3;
  assert.equal(getZoneCurseTier(base, 2), 2);
  base.zoneRelics[2] = 4;
  assert.equal(getZoneCurseTier(base, 2), 3);
});

test('Every hero maintains a 6-pose showcase catalog', () => {
  for (const heroId of ['paladin', 'saint', 'astrologer'] as const) {
    const poses = getHeroIdleCatalog(heroId);
    assert.equal(poses.length, 6);
  }
});
