import type { HeroDefinition, HeroId, PassiveId, SaveData } from './types';
import { ARTIFACTS, UNIVERSAL_WEAPONS } from '../systems/CraftingSystem';

export const HERO_DEFINITIONS: Record<HeroId, HeroDefinition> = {
  paladin: {
    id: 'paladin',
    accentHex: 0xd4a448,
    weaponId: 'paladin_greatsword',
    evolvedWeaponId: 'paladin_katana',
    relicId: 'crystal_of_power',
    baseStats: {
      maxHp: 180,
      moveSpeed: 7.4,
      armor: 5,
      damageMult: 1.15,
      critChance: 0.12,
      critMult: 1.85,
      pickupRadius: 3.4,
    },
  },
  saint: {
    id: 'saint',
    accentHex: 0xf2d98d,
    weaponId: 'saint_cross',
    evolvedWeaponId: 'saint_sanctuary',
    relicId: 'sacred_censer',
    baseStats: {
      maxHp: 145,
      moveSpeed: 7.8,
      armor: 3,
      damageMult: 1.05,
      critChance: 0.10,
      critMult: 1.75,
      pickupRadius: 4.0,
    },
  },
  astrologer: {
    id: 'astrologer',
    accentHex: 0x62b6ff,
    weaponId: 'astrologer_grimoire',
    evolvedWeaponId: 'astrologer_codex',
    relicId: 'ancient_grimoire',
    baseStats: {
      maxHp: 120,
      moveSpeed: 8.2,
      armor: 1,
      damageMult: 1.22,
      critChance: 0.18,
      critMult: 2.0,
      pickupRadius: 3.8,
    },
  },
};

export interface ComputedPlayerStats {
  maxHp: number;
  moveSpeed: number;
  armor: number;
  damageMult: number;
  cooldownMult: number;
  projectileSpeedMult: number;
  durationMult: number;
  areaMult: number;
  critChance: number;
  critMult: number;
  pickupRadius: number;
  regenPerSec: number;
  extraCount: number;
  falseLives: number;
}

export function computePlayerStats(
  heroId: HeroId,
  save: SaveData,
  passives: Partial<Record<PassiveId, number>>
): ComputedPlayerStats {
  const base = HERO_DEFINITIONS[heroId].baseStats;
  const meta = save.metaUpgrades;
  const relicLvl = save.heroRelics[heroId] ?? 0;

  let gearDmg = 0;
  let gearSpeed = 0;
  let gearArmor = 0;
  let gearCrit = 0;
  let gearArea = 0;
  let gearHp = 0;
  let gearMagnet = 0;
  let gearCooldown = 0;

  for (const g of save.equippedGear) {
    if (g === 'iron_sigil') gearArmor += 3;
    if (g === 'blood_charm') gearDmg += 0.12;
    if (g === 'wind_spur') gearSpeed += 0.08;
    if (g === 'void_lens') gearCrit += 0.07;
  }

  // Universal Weapon Stat Contributions
  if (save.equippedUniversalWeapon) {
    const uWpn = UNIVERSAL_WEAPONS.find((w) => w.id === save.equippedUniversalWeapon);
    if (uWpn) {
      gearDmg += uWpn.damageBonus;
      gearArea += uWpn.areaBonus;
      gearCrit += uWpn.critBonus;
      gearCooldown += uWpn.cooldownBonus;
    }
  }

  // Unlocked & Equipped Artifacts
  for (const artId of save.equippedArtifacts ?? []) {
    if (!(save.unlockedArtifacts ?? []).includes(artId)) continue;
    const art = ARTIFACTS.find((a) => a.id === artId);
    if (!art) continue;
    gearDmg += art.damageBonus ?? 0;
    gearArea += art.areaBonus ?? 0;
    gearSpeed += art.speedBonus ?? 0;
    gearHp += art.hpBonus ?? 0;
    gearMagnet += art.magnetBonus ?? 0;
  }

  const maxHp = Math.round(
    (base.maxHp + meta.hp * 20 + relicLvl * 15 + gearHp) * (1 + (passives.max_hp ?? 0) * 0.15)
  );
  const moveSpeed =
    base.moveSpeed *
    (1 + meta.speed * 0.05 + gearSpeed + (passives.move_speed ?? 0) * 0.08);
  const armor = base.armor + meta.armor * 2 + gearArmor;
  const damageMult =
    base.damageMult *
    (1 + meta.damage * 0.08 + gearDmg + relicLvl * 0.06 + (passives.damage ?? 0) * 0.12);
  const cooldownMult = Math.max(0.35, 1 - (passives.cooldown ?? 0) * 0.08 - gearCooldown);
  const projectileSpeedMult = 1 + (passives.projectile_speed ?? 0) * 0.12;
  const durationMult = 1 + (passives.duration ?? 0) * 0.15;
  const areaMult = 1 + gearArea + (passives.duration ?? 0) * 0.07;
  const critChance = Math.min(
    1.75,
    base.critChance + meta.crit * 0.03 + gearCrit + (passives.crit_chance ?? 0) * 0.07
  );
  const pickupRadius = base.pickupRadius + meta.magnet * 0.65 + gearMagnet + (passives.magnet ?? 0) * 0.9;
  const regenPerSec = (passives.regen ?? 0) * 1.4;
  const extraCount = Math.min(3, passives.extra_count ?? 0);
  const falseLives = Math.min(5, passives.false_life ?? 0);

  return {
    maxHp,
    moveSpeed,
    armor,
    damageMult,
    cooldownMult,
    projectileSpeedMult,
    durationMult,
    areaMult,
    critChance,
    critMult: base.critMult,
    pickupRadius,
    regenPerSec,
    extraCount,
    falseLives,
  };
}

export interface DamageRoll {
  amount: number;
  tier: 'normal' | 'crit' | 'super';
}

export function rollDamage(rawDamage: number, critChance: number, critMult: number): DamageRoll {
  if (critChance > 1 && Math.random() < critChance - 1) {
    return { amount: Math.round(rawDamage * critMult * 1.6), tier: 'super' };
  }
  if (Math.random() < Math.min(1, critChance)) {
    return { amount: Math.round(rawDamage * critMult), tier: 'crit' };
  }
  return { amount: Math.round(rawDamage), tier: 'normal' };
}

export function applyFlatArmor(incomingDamage: number, armor: number): number {
  return Math.max(1, Math.round(incomingDamage - armor));
}
