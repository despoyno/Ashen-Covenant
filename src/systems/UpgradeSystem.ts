import type { HeroId, PassiveId, SecondaryWeaponId, UpgradeChoice } from '../core/types';

export interface SecondaryWeaponMeta {
  id: SecondaryWeaponId;
  maxLevel: number;
  pairedPassive: PassiveId;
  color: number;
}

export const SECONDARY_WEAPONS: SecondaryWeaponMeta[] = [
  { id: 'shurikens', maxLevel: 8, pairedPassive: 'projectile_speed', color: 0xb8d4f0 },
  { id: 'aegis', maxLevel: 8, pairedPassive: 'max_hp', color: 0x4fc3f7 },
  { id: 'holy_flask', maxLevel: 8, pairedPassive: 'duration', color: 0xffe066 },
  { id: 'death_scythe', maxLevel: 8, pairedPassive: 'false_life', color: 0xc874ff },
  { id: 'storm_orb', maxLevel: 8, pairedPassive: 'cooldown', color: 0x70e4ff },
  { id: 'toxic_needles', maxLevel: 8, pairedPassive: 'crit_chance', color: 0x74e364 },
  { id: 'caltrops', maxLevel: 8, pairedPassive: 'damage', color: 0xd99b52 },
  { id: 'orbital_tome', maxLevel: 8, pairedPassive: 'extra_count', color: 0xe665a5 },
];

export interface PassiveMeta {
  id: PassiveId;
  maxLevel: number;
}

export const PASSIVES: PassiveMeta[] = [
  { id: 'cooldown', maxLevel: 5 },
  { id: 'projectile_speed', maxLevel: 5 },
  { id: 'damage', maxLevel: 5 },
  { id: 'duration', maxLevel: 5 },
  { id: 'max_hp', maxLevel: 5 },
  { id: 'regen', maxLevel: 5 },
  { id: 'false_life', maxLevel: 5 },
  { id: 'extra_count', maxLevel: 3 },
  { id: 'move_speed', maxLevel: 5 },
  { id: 'crit_chance', maxLevel: 5 },
  { id: 'magnet', maxLevel: 5 },
];

export function generateDraftChoices(
  heroId: HeroId,
  primaryLevel: number,
  primaryMaxLevel: number,
  secondaryLevels: Partial<Record<SecondaryWeaponId, number>>,
  passiveLevels: Partial<Record<PassiveId, number>>
): UpgradeChoice[] {
  const pool: UpgradeChoice[] = [];

  if (primaryLevel < primaryMaxLevel) {
    const nextLvl = primaryLevel + 1;
    pool.push({
      kind: 'primary',
      id: `hero_${heroId}`,
      nextLevel: nextLvl,
      maxLevel: primaryMaxLevel,
      rarity: nextLvl >= 8 ? 'epic' : nextLvl >= 5 ? 'rare' : 'common',
    });
  }

  const ownedSecondaryCount = Object.keys(secondaryLevels).length;
  for (const w of SECONDARY_WEAPONS) {
    const cur = secondaryLevels[w.id] ?? 0;
    if (cur === 0 && ownedSecondaryCount >= 5) continue;
    if (cur < w.maxLevel) {
      const nextLvl = cur + 1;
      const hasPairedPassive = (passiveLevels[w.pairedPassive] ?? 0) >= 1;
      pool.push({
        kind: 'secondary',
        id: w.id,
        nextLevel: nextLvl,
        maxLevel: w.maxLevel,
        canEvolve: nextLvl >= w.maxLevel && hasPairedPassive,
        rarity:
          nextLvl >= w.maxLevel && hasPairedPassive
            ? 'evolved'
            : hasPairedPassive || nextLvl >= 5
            ? 'rare'
            : 'common',
      });
    }
  }

  const ownedPassiveCount = Object.keys(passiveLevels).length;
  for (const p of PASSIVES) {
    const cur = passiveLevels[p.id] ?? 0;
    if (cur === 0 && ownedPassiveCount >= 6) continue;
    if (cur < p.maxLevel) {
      const nextLvl = cur + 1;
      pool.push({
        kind: 'passive',
        id: p.id,
        nextLevel: nextLvl,
        maxLevel: p.maxLevel,
        rarity: p.id === 'extra_count' || p.id === 'false_life' ? 'epic' : nextLvl >= 4 ? 'rare' : 'common',
      });
    }
  }

  // Fisher-Yates shuffle
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 3);
}
