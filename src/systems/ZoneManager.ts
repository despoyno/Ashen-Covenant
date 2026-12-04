import type { DifficultyDefinition, SaveData, ZoneDefinition } from '../core/types';

export const ZONES: ZoneDefinition[] = [
  {
    id: 1,
    key: 'zone_1',
    groundColor: 0x201e1c,
    fogColor: 0x111014,
    accentColor: 0xc89548,
    arenaRadius: 42,
    requiredRelicLevel: 0,
    debuffType: 'none',
    debuffStrength: 0,
    mobPool: ['rat', 'skeleton', 'fanatic'],
    miniBoss1: 'mini_boss_1',
    miniBoss2: 'plague_knight',
    finalBoss: 'sahur',
  },
  {
    id: 2,
    key: 'zone_2',
    groundColor: 0x132217,
    fogColor: 0x09150d,
    accentColor: 0x6cd458,
    arenaRadius: 44,
    requiredRelicLevel: 1,
    debuffType: 'miasma',
    debuffStrength: 2.5,
    mobPool: ['mire_crawler', 'fanatic', 'plague_knight'],
    miniBoss1: 'plague_knight',
    miniBoss2: 'mini_boss_1',
    finalBoss: 'blight_matriarch',
  },
  {
    id: 3,
    key: 'zone_3',
    groundColor: 0x1e1d24,
    fogColor: 0x101016,
    accentColor: 0x7fd6b8,
    arenaRadius: 44,
    requiredRelicLevel: 1,
    debuffType: 'curse',
    debuffStrength: 0.25,
    mobPool: ['skeleton', 'ash_wraith', 'gargoyle'],
    miniBoss1: 'mini_boss_1',
    miniBoss2: 'mini_boss_2',
    finalBoss: 'ashen_behemoth',
  },
  {
    id: 4,
    key: 'zone_4',
    groundColor: 0x26212c,
    fogColor: 0x120f18,
    accentColor: 0xc99c58,
    arenaRadius: 46,
    requiredRelicLevel: 1,
    debuffType: 'corrosion',
    debuffStrength: 0.35,
    mobPool: ['gargoyle', 'plague_knight', 'fanatic'],
    miniBoss1: 'mini_boss_2',
    miniBoss2: 'plague_knight',
    finalBoss: 'blight_archon',
  },
  {
    id: 5,
    key: 'zone_5',
    groundColor: 0x160c18,
    fogColor: 0x09040b,
    accentColor: 0xe23b5a,
    arenaRadius: 48,
    requiredRelicLevel: 1,
    debuffType: 'void_one_hit',
    debuffStrength: 1.0,
    mobPool: ['void_stalker', 'astral_sentinel', 'ash_wraith'],
    miniBoss1: 'mini_boss_2',
    miniBoss2: 'gargoyle',
    finalBoss: 'void_sovereign',
  },
];

export const DIFFICULTIES: DifficultyDefinition[] = [
  { level: 1, key: 'diff_1', enemyHpMult: 1.0, enemyDmgMult: 1.0, enemySpeedMult: 1.0, spawnRateMult: 1.0, bulletHellIntensity: 1.0, goldMult: 1.0, xpMult: 1.0, matMult: 1.0 },
  { level: 2, key: 'diff_2', enemyHpMult: 1.55, enemyDmgMult: 1.45, enemySpeedMult: 1.1, spawnRateMult: 1.25, bulletHellIntensity: 1.35, goldMult: 1.45, xpMult: 1.3, matMult: 1.35 },
  { level: 3, key: 'diff_3', enemyHpMult: 2.3, enemyDmgMult: 2.0, enemySpeedMult: 1.18, spawnRateMult: 1.5, bulletHellIntensity: 1.7, goldMult: 2.0, xpMult: 1.7, matMult: 1.75 },
  { level: 4, key: 'diff_4', enemyHpMult: 3.4, enemyDmgMult: 2.85, enemySpeedMult: 1.28, spawnRateMult: 1.8, bulletHellIntensity: 2.25, goldMult: 2.9, xpMult: 2.25, matMult: 2.4 },
  { level: 5, key: 'diff_5', enemyHpMult: 4.8, enemyDmgMult: 4.0, enemySpeedMult: 1.38, spawnRateMult: 2.15, bulletHellIntensity: 2.9, goldMult: 4.0, xpMult: 3.0, matMult: 3.5 },
];

export interface ShopProgressionSummary {
  metaCount: number;
  wardTotal: number;
  heroRelicTotal: number;
  gearCount: number;
  shopPurchases: number;
  powerScore: number;
}

export interface DifficultyRequirement {
  level: number;
  requiredScore: number;
  minMeta: number;
  minWard: number;
  minGearOrWard: number;
  unlocked: boolean;
  summary: ShopProgressionSummary;
}

export function getShopProgressionSummary(save: SaveData): ShopProgressionSummary {
  const metaCount = Object.values(save.metaUpgrades).reduce((acc, v) => acc + Math.max(0, v), 0);
  const wardTotal = Object.values(save.zoneRelics).reduce((acc, v) => acc + Math.max(0, v), 0);
  const heroRelicTotal = Object.values(save.heroRelics).reduce((acc, v) => acc + Math.max(0, v), 0);
  const gearCount =
    save.craftedGear.length + save.craftedUniversalWeapons.length + save.unlockedArtifacts.length;
  const shopPurchases = save.shopPurchasedIds.length;
  const powerScore =
    metaCount * 2 + wardTotal * 3 + heroRelicTotal * 3 + gearCount * 4 + shopPurchases * 2;
  return { metaCount, wardTotal, heroRelicTotal, gearCount, shopPurchases, powerScore };
}

export function getDifficultyRequirement(save: SaveData, level: number): DifficultyRequirement {
  const summary = getShopProgressionSummary(save);
  if (level <= 3) {
    return {
      level,
      requiredScore: 0,
      minMeta: 0,
      minWard: 0,
      minGearOrWard: 0,
      unlocked: true,
      summary,
    };
  }
  if (level === 4) {
    const unlocked =
      summary.powerScore >= 12 &&
      summary.metaCount >= 4 &&
      summary.gearCount + summary.wardTotal >= 1;
    return {
      level,
      requiredScore: 12,
      minMeta: 4,
      minWard: 0,
      minGearOrWard: 1,
      unlocked,
      summary,
    };
  }
  const unlocked =
    summary.powerScore >= 28 &&
    summary.metaCount >= 8 &&
    summary.wardTotal >= 2 &&
    summary.gearCount >= 2;
  return {
    level,
    requiredScore: 28,
    minMeta: 8,
    minWard: 2,
    minGearOrWard: 2,
    unlocked,
    summary,
  };
}

export function isDifficultyUnlocked(save: SaveData, level: number): boolean {
  return getDifficultyRequirement(save, level).unlocked;
}

export function getZoneCurseTier(save: SaveData, zoneId: number): 0 | 1 | 2 | 3 {
  const zone = getZoneDefinition(zoneId);
  if (zone.debuffType === 'none') return 0;
  const lvl = save.zoneRelics[zoneId] ?? 0;
  if (lvl < 1) return 0;
  if (lvl === 1) return 1;
  if (lvl <= 3) return 2;
  return 3;
}

export function isHalloweenActive(override: SaveData['halloweenOverride']): boolean {
  if (override === 'on') return true;
  if (override === 'off') return false;
  const now = new Date(Date.now());
  const month = now.getMonth(); // 0-indexed: 9 = Oct, 10 = Nov
  const day = now.getDate();
  return (month === 9 && day >= 24) || (month === 10 && day <= 7);
}

export function getZoneDefinition(id: number): ZoneDefinition {
  return ZONES.find((z) => z.id === id) ?? ZONES[0];
}

export function getDifficultyDefinition(level: number): DifficultyDefinition {
  return DIFFICULTIES.find((d) => d.level === level) ?? DIFFICULTIES[0];
}

export function getZoneDebuffFactor(zoneId: number, save: SaveData): number {
  if (zoneId <= 1) return 0;
  const relicLvl = save.zoneRelics[zoneId] ?? 0;
  return Math.max(0, 1 - relicLvl * 0.2); // Lv 5 = 100% immune to zone debuff
}

