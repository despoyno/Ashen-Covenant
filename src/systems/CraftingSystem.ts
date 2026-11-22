import type { HeroId, SaveData } from '../core/types';

export interface CraftGearRecipe {
  id: string;
  nameRu: string;
  nameEn: string;
  descRu: string;
  descEn: string;
  goldCost: number;
  materials: Partial<Record<keyof SaveData['materials'], number>>;
}

export const GEAR_RECIPES: CraftGearRecipe[] = [
  {
    id: 'iron_sigil',
    nameRu: 'Железная печать',
    nameEn: 'Iron Sigil',
    descRu: '+3 плоской брони во всех вылазках',
    descEn: '+3 flat armor in all runs',
    goldCost: 120,
    materials: { cursed_iron: 3 },
  },
  {
    id: 'blood_charm',
    nameRu: 'Кровавый оберег',
    nameEn: 'Blood Charm',
    descRu: '+12% урона ко всему арсеналу',
    descEn: '+12% damage across all weapons',
    goldCost: 160,
    materials: { plague_bone: 4, cursed_iron: 2 },
  },
  {
    id: 'wind_spur',
    nameRu: 'Шпора ветра',
    nameEn: 'Wind Spur',
    descRu: '+8% скорости передвижения',
    descEn: '+8% movement speed',
    goldCost: 140,
    materials: { astral_dust: 3 },
  },
  {
    id: 'void_lens',
    nameRu: 'Линза Небытия',
    nameEn: 'Void Lens',
    descRu: '+7% шанса критического удара',
    descEn: '+7% critical hit chance',
    goldCost: 220,
    materials: { void_shard: 3, astral_dust: 2 },
  },
];

// Cost doubles on each upgrade level (1..5): 100, 200, 400, 800, 1600
export function getDoublingCost(baseCost: number, currentLevel: number): number {
  return baseCost * Math.pow(2, currentLevel);
}

export function getZoneRelicMaterial(zoneId: number): keyof SaveData['materials'] {
  if (zoneId === 2) return 'plague_bone';
  if (zoneId === 3) return 'cursed_iron';
  if (zoneId === 4) return 'astral_dust';
  return 'void_shard';
}

export function canUpgradeZoneRelic(save: SaveData, zoneId: number): boolean {
  const lvl = save.zoneRelics[zoneId] ?? 0;
  if (lvl >= 5) return false;
  const goldCost = getDoublingCost(80, lvl);
  const matKey = getZoneRelicMaterial(zoneId);
  const matCost = lvl + 1;
  return save.gold >= goldCost && (save.materials[matKey] ?? 0) >= matCost;
}

export function canUpgradeHeroRelic(save: SaveData, heroId: HeroId): boolean {
  const lvl = save.heroRelics[heroId] ?? 0;
  if (lvl >= 5) return false;
  const goldCost = getDoublingCost(100, lvl);
  return save.gold >= goldCost;
}
