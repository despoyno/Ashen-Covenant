import type { HeroId, PauseEmoteKind } from '../core/types';

export interface HeroIdleDef {
  id: PauseEmoteKind;
  index: number; // 1..6
  usesWeapon: boolean;
  labelRu: string;
  labelEn: string;
}

const PALADIN_IDLES: HeroIdleDef[] = [
  {
    id: 'paladin_bastion_idle',
    index: 1,
    usesWeapon: false,
    labelRu: '1. Стойка бастиона',
    labelEn: '1. Bastion Stance',
  },
  {
    id: 'paladin_visor_watch',
    index: 2,
    usesWeapon: false,
    labelRu: '2. Дозор сквозь забрало',
    labelEn: '2. Visored Watch',
  },
  {
    id: 'paladin_gauntlet_flex',
    index: 3,
    usesWeapon: false,
    labelRu: '3. Сжатие латной перчатки',
    labelEn: '3. Gauntlet Flex',
  },
  {
    id: 'paladin_cape_settle',
    index: 4,
    usesWeapon: false,
    labelRu: '4. Поправка наплечника',
    labelEn: '4. Pauldron Shift',
  },
  {
    id: 'paladin_blade_salute',
    index: 5,
    usesWeapon: true,
    labelRu: '5. Салют клинком',
    labelEn: '5. Greatsword Salute',
  },
  {
    id: 'paladin_shield_brace',
    index: 6,
    usesWeapon: true,
    labelRu: '6. Оплот щита и меча',
    labelEn: '6. Shield & Blade Guard',
  },
];

const SAINT_IDLES: HeroIdleDef[] = [
  {
    id: 'saint_serene_vigil',
    index: 1,
    usesWeapon: false,
    labelRu: '1. Тихое бдение',
    labelEn: '1. Serene Vigil',
  },
  {
    id: 'saint_prayer_clasp',
    index: 2,
    usesWeapon: false,
    labelRu: '2. Молитвенный жест',
    labelEn: '2. Silent Prayer',
  },
  {
    id: 'saint_grimoire_study',
    index: 3,
    usesWeapon: false,
    labelRu: '3. Чтение гримуара',
    labelEn: '3. Grimoire Study',
  },
  {
    id: 'saint_capelet_smooth',
    index: 4,
    usesWeapon: false,
    labelRu: '4. Осмотр пелерины',
    labelEn: '4. Mantle Poise',
  },
  {
    id: 'saint_crosier_blessing',
    index: 5,
    usesWeapon: true,
    labelRu: '5. Благословение жезлом',
    labelEn: '5. Crosier Blessing',
  },
  {
    id: 'saint_staff_ward',
    index: 6,
    usesWeapon: true,
    labelRu: '6. Стойка освящения',
    labelEn: '6. Consecrated Ward',
  },
];

const ASTRO_IDLES: HeroIdleDef[] = [
  {
    id: 'astro_stargaze',
    index: 1,
    usesWeapon: false,
    labelRu: '1. Взгляд к звёздам',
    labelEn: '1. Stargaze',
  },
  {
    id: 'astro_brim_adjust',
    index: 2,
    usesWeapon: false,
    labelRu: '2. Поправка шляпы',
    labelEn: '2. Brim Touch',
  },
  {
    id: 'astro_tome_float',
    index: 3,
    usesWeapon: false,
    labelRu: '3. Звёздный фолиант',
    labelEn: '3. Floating Tome',
  },
  {
    id: 'astro_ether_trace',
    index: 4,
    usesWeapon: false,
    labelRu: '4. Плетение эфира',
    labelEn: '4. Aether Trace',
  },
  {
    id: 'astro_orb_conjur',
    index: 5,
    usesWeapon: true,
    labelRu: '5. Настройка астролябии',
    labelEn: '5. Astrolabe Alignment',
  },
  {
    id: 'astro_staff_channel',
    index: 6,
    usesWeapon: true,
    labelRu: '6. Высвобождение сферы',
    labelEn: '6. Orb Channeling',
  },
];

export function getHeroIdleCatalog(heroId: HeroId): HeroIdleDef[] {
  if (heroId === 'paladin') return PALADIN_IDLES;
  if (heroId === 'saint') return SAINT_IDLES;
  return ASTRO_IDLES;
}

export function getDefaultPauseIdle(heroId: HeroId): PauseEmoteKind {
  return getHeroIdleCatalog(heroId)[0].id;
}

export function getHeroIdleDef(heroId: HeroId, poseId: PauseEmoteKind): HeroIdleDef {
  const list = getHeroIdleCatalog(heroId);
  return list.find((d) => d.id === poseId) ?? list[0];
}

export function getNextHeroIdle(
  heroId: HeroId,
  currentPose: PauseEmoteKind,
  step = 1
): HeroIdleDef {
  const list = getHeroIdleCatalog(heroId);
  const idx = Math.max(0, list.findIndex((d) => d.id === currentPose));
  const nextIdx = (idx + step + list.length * 4) % list.length;
  return list[nextIdx];
}

export function heroUsesWeaponInPose(heroId: HeroId, poseId: PauseEmoteKind): boolean {
  return getHeroIdleDef(heroId, poseId).usesWeapon;
}

export type PaladinUltPhase = 'none' | 'charge' | 'shield_bash';

export function computePaladinUltPhase(ultTimer: number): PaladinUltPhase {
  if (ultTimer <= 0) return 'none';
  if (ultTimer > 1.05) return 'charge';
  return 'shield_bash';
}

export function computeSaintUltStage(
  age: number,
  chargeDur = 0.55,
  explodeDur = 0.75
): { stage: 'charge' | 'explode' | 'done'; chargeProgress: number; explodeProgress: number } {
  if (age < chargeDur) {
    return {
      stage: 'charge',
      chargeProgress: Math.max(0, Math.min(1, age / Math.max(0.001, chargeDur))),
      explodeProgress: 0,
    };
  }
  if (age < chargeDur + explodeDur) {
    return {
      stage: 'explode',
      chargeProgress: 1,
      explodeProgress: Math.max(0, Math.min(1, (age - chargeDur) / Math.max(0.001, explodeDur))),
    };
  }
  return { stage: 'done', chargeProgress: 1, explodeProgress: 1 };
}

export function stepNierDissolve(
  current: number,
  target: number,
  dt: number
): { value: number; ringActive: boolean; ringIntensity: number } {
  const speed = target > current ? 4.2 : 4.8;
  const delta = target - current;
  const step = Math.sign(delta) * Math.min(Math.abs(delta), dt * speed);
  const value = Math.max(0, Math.min(1, current + step));
  const ringActive = value > 0.02 && value < 0.98;
  const ringIntensity = ringActive ? Math.sin(value * Math.PI) : 0;
  return { value, ringActive, ringIntensity };
}

export function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

export function computePoseEnvelope(poseElapsed: number, fadeInSec = 0.58): number {
  if (poseElapsed <= 0) return 0;
  return smoothstep01(poseElapsed / Math.max(0.05, fadeInSec));
}

export interface PirouettePoseSample {
  spinning: boolean;
  bodySpinY: number;
  torsoTwistY: number;
  hipDrop: number;
  armLiftX: number;
  armSweepZ: number;
  elbowFlex: number;
  weaponPitch: number;
  weaponRoll: number;
  cloakBillow: number;
}

/**
 * 4.6s graceful martial pirouette + vertical blade salute loop:
 * 0.00..0.30s: smooth windup prep coil (zero jerk)
 * 0.30..1.85s: fluid 360-degree spin with extended greatsword arc & billowing cloak
 * 1.85..2.35s: balanced step settle into vertical salute (staying at 2*PI to prevent unwind)
 * 2.35..4.60s: calm noble salute before gently looping
 */
export function computePirouetteCycle(poseElapsed: number): PirouettePoseSample {
  const period = 4.6;
  const t = Math.max(0, poseElapsed) % period;

  if (t < 0.3) {
    const u = smoothstep01(t / 0.3);
    return {
      spinning: false,
      bodySpinY: u === 0 ? 0 : -0.24 * u,
      torsoTwistY: u === 0 ? 0 : -0.2 * u,
      hipDrop: 0.028 * u,
      armLiftX: u === 0 ? 0 : -0.42 * u,
      armSweepZ: 0.24 * u,
      elbowFlex: u === 0 ? 0 : -0.52 * u,
      weaponPitch: 0.24 * u,
      weaponRoll: 0.16 * u,
      cloakBillow: 0.1 * u,
    };
  }

  if (t < 1.85) {
    const u = smoothstep01((t - 0.3) / 1.55);
    const spinBell = Math.sin(u * Math.PI);
    return {
      spinning: true,
      bodySpinY: -0.24 + u * (Math.PI * 2 + 0.24),
      torsoTwistY: -0.2 + u * 0.38 - spinBell * 0.14,
      hipDrop: 0.028 + spinBell * 0.04,
      armLiftX: -0.42 - spinBell * 0.72,
      armSweepZ: 0.24 + spinBell * 0.56,
      elbowFlex: -0.52 + spinBell * 0.26,
      weaponPitch: 0.24 + spinBell * 0.85,
      weaponRoll: 0.16 + spinBell * 0.92,
      cloakBillow: 0.1 + spinBell * 0.62,
    };
  }

  if (t < 2.35) {
    const u = smoothstep01((t - 1.85) / 0.5);
    const inv = 1 - u;
    return {
      spinning: false,
      bodySpinY: Math.PI * 2,
      torsoTwistY: 0.18 * inv - 0.14 * u,
      hipDrop: 0.028 * inv,
      armLiftX: -0.42 * inv - 0.82 * u,
      armSweepZ: 0.24 * inv + 0.22 * u,
      elbowFlex: -0.52 * inv - 0.72 * u,
      weaponPitch: 0.24 * inv + 0.12 * u,
      weaponRoll: 0.16 * inv,
      cloakBillow: 0.1 * inv,
    };
  }

  const holdWave = Math.sin((t - 2.35) * 1.5) * 0.03;
  return {
    spinning: false,
    bodySpinY: Math.PI * 2,
    torsoTwistY: -0.14 + holdWave * 0.5,
    hipDrop: 0,
    armLiftX: -0.82 + holdWave,
    armSweepZ: 0.22,
    elbowFlex: -0.72,
    weaponPitch: 0.12 + holdWave * 0.4,
    weaponRoll: 0,
    cloakBillow: 0.04 + Math.abs(holdWave) * 0.5,
  };
}

