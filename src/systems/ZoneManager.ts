import type { DifficultyDefinition, SaveData, ZoneDefinition } from '../core/types';

export const ZONES: ZoneDefinition[] = [
  {
    id: 1,
    key: 'zone_1',
    groundColor: 0x1c1d24,
    fogColor: 0x101118,
    accentColor: 0xc28a3d,
    arenaRadius: 42,
    requiredRelicLevel: 0,
    debuffType: 'none',
    debuffStrength: 0,
  },
  {
    id: 2,
    key: 'zone_2',
    groundColor: 0x18221b,
    fogColor: 0x0d140f,
    accentColor: 0x62b85a,
    arenaRadius: 44,
    requiredRelicLevel: 1,
    debuffType: 'miasma',
    debuffStrength: 2.5,
  },
  {
    id: 3,
    key: 'zone_3',
    groundColor: 0x221b1d,
    fogColor: 0x130e10,
    accentColor: 0xd9663c,
    arenaRadius: 44,
    requiredRelicLevel: 1,
    debuffType: 'curse',
    debuffStrength: 0.25,
  },
  {
    id: 4,
    key: 'zone_4',
    groundColor: 0x1a1726,
    fogColor: 0x0e0c16,
    accentColor: 0x9b6dff,
    arenaRadius: 46,
    requiredRelicLevel: 1,
    debuffType: 'corrosion',
    debuffStrength: 0.3,
  },
  {
    id: 5,
    key: 'zone_5',
    groundColor: 0x140d18,
    fogColor: 0x09050c,
    accentColor: 0xe63956,
    arenaRadius: 48,
    requiredRelicLevel: 1,
    debuffType: 'void_one_hit',
    debuffStrength: 1.0,
  },
];

export const DIFFICULTIES: DifficultyDefinition[] = [
  { level: 1, key: 'diff_1', enemyHpMult: 1.0, enemyDmgMult: 1.0, enemySpeedMult: 1.0, spawnRateMult: 1.0, bulletHellIntensity: 1.0, goldMult: 1.0 },
  { level: 2, key: 'diff_2', enemyHpMult: 1.45, enemyDmgMult: 1.35, enemySpeedMult: 1.08, spawnRateMult: 1.2, bulletHellIntensity: 1.25, goldMult: 1.3 },
  { level: 3, key: 'diff_3', enemyHpMult: 2.0, enemyDmgMult: 1.75, enemySpeedMult: 1.15, spawnRateMult: 1.4, bulletHellIntensity: 1.5, goldMult: 1.7 },
  { level: 4, key: 'diff_4', enemyHpMult: 2.8, enemyDmgMult: 2.25, enemySpeedMult: 1.22, spawnRateMult: 1.65, bulletHellIntensity: 1.85, goldMult: 2.2 },
  { level: 5, key: 'diff_5', enemyHpMult: 3.6, enemyDmgMult: 3.2, enemySpeedMult: 1.3, spawnRateMult: 1.9, bulletHellIntensity: 2.3, goldMult: 3.0 },
];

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
