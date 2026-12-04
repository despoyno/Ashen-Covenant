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
    usesWeapon: true,
    labelRu: '3. Стук по башенному щиту',
    labelEn: '3. Shield Knock',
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
    labelRu: '5. Осмотр клинка',
    labelEn: '5. Blade Inspection',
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
    id: 'saint_benediction_gaze',
    index: 3,
    usesWeapon: false,
    labelRu: '3. Безмолвное благословение',
    labelEn: '3. Silent Benediction',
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
  if (ultTimer > 1.25) return 'charge';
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
  const speed = target > current ? 2.6 : 2.9;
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

export function computePoseEnvelope(poseElapsed: number, fadeInSec = 0.9): number {
  if (poseElapsed <= 0) return 0;
  return smoothstep01(poseElapsed / Math.max(0.05, fadeInSec));
}

export interface PaladinBladeInspectSample {
  armRaise: number; // 0..1 sword lifted toward visor
  bladeTilt: number; // subtle wrist turn while examining fuller rune
  headInspectPitch: number;
  headInspectYaw: number;
  torsoTwistY: number;
  runeFlare: number; // 0..1 crimson blade rune glow intensification
  sheatheBlend: number; // 0 = weapon held, 1 = dissolved onto 2B back mount ring
}

/**
 * Slow 9.6s mini-story: calm stance -> summon & raise greatsword before visor ->
 * inspect crimson fuller rune intently -> lower blade -> dissolve cleanly onto back ring.
 */
export function computePaladinBladeInspectCycle(poseElapsed: number): PaladinBladeInspectSample {
  const period = 9.6;
  const t = Math.max(0, poseElapsed) % period;

  let armRaise = 0;
  let bladeTilt = 0;
  let headInspectPitch = 0;
  let headInspectYaw = 0;
  let torsoTwistY = 0;
  let runeFlare = 0;
  let sheatheBlend = 0;

  if (t < 1.3) {
    // Grounded calm opening
    const u = smoothstep01(t / 1.3);
    torsoTwistY = -0.04 * u;
  } else if (t < 3.1) {
    // Smoothly lift blade toward visor height
    const u = smoothstep01((t - 1.3) / 1.8);
    armRaise = u;
    torsoTwistY = -0.04 - 0.14 * u;
    headInspectPitch = 0.08 * u;
    headInspectYaw = 0.12 * u;
    bladeTilt = -0.18 * u;
    runeFlare = 0.35 * u;
  } else if (t < 6.4) {
    // Slow deliberate inspection scan along the crimson rune fuller
    const u = (t - 3.1) / 3.3;
    const scan = Math.sin(u * Math.PI * 1.5);
    armRaise = 1;
    torsoTwistY = -0.18 + scan * 0.04;
    bladeTilt = -0.18 + Math.sin(u * Math.PI) * 0.34;
    headInspectPitch = 0.08 + Math.sin(u * Math.PI) * 0.10;
    headInspectYaw = 0.12 - scan * 0.08;
    runeFlare = 0.35 + Math.sin(u * Math.PI) * 0.65;
  } else if (t < 7.9) {
    // Smoothly lower greatsword back down
    const u = smoothstep01((t - 6.4) / 1.5);
    const inv = 1 - u;
    armRaise = inv;
    torsoTwistY = -0.18 * inv;
    headInspectPitch = 0.08 * inv;
    headInspectYaw = 0.12 * inv;
    bladeTilt = -0.18 * inv;
    runeFlare = 0.35 * inv;
  } else {
    // Calmly dissolve greatsword into contour particles onto the 2B back mount ring
    const u = smoothstep01((t - 7.9) / 0.85);
    sheatheBlend = t < 9.25 ? u : 1 - smoothstep01((t - 9.25) / 0.35);
  }

  return {
    armRaise,
    bladeTilt,
    headInspectPitch,
    headInspectYaw,
    torsoTwistY,
    runeFlare,
    sheatheBlend,
  };
}

export interface PaladinShieldKnockSample {
  shieldBringBlend: number;
  armRaiseBlend: number;
  knockPulse: number; // 0..1 strike curve peaking at each knock
  knockNumber: 0 | 1 | 2 | 3;
}

/**
 * Slow 7.4s mini-story: Knight steadies tower shield, raises armored gauntlet,
 * knocks 3 deliberate times against the shield face, then relaxes calmly.
 */
export function computePaladinShieldKnockCycle(poseElapsed: number): PaladinShieldKnockSample {
  const period = 7.4;
  const t = Math.max(0, poseElapsed) % period;

  let shieldBringBlend = 0;
  let armRaiseBlend = 0;
  let knockPulse = 0;
  let knockNumber: 0 | 1 | 2 | 3 = 0;

  if (t < 1.2) {
    shieldBringBlend = smoothstep01(t / 1.2);
  } else if (t < 2.1) {
    shieldBringBlend = 1;
    armRaiseBlend = smoothstep01((t - 1.2) / 0.9);
  } else if (t < 5.5) {
    shieldBringBlend = 1;
    armRaiseBlend = 1;
    const knockTimes = [2.45, 3.55, 4.65];
    for (let i = 0; i < knockTimes.length; i++) {
      const dt = Math.abs(t - knockTimes[i]);
      if (dt < 0.34) {
        const bell = Math.cos((dt / 0.34) * (Math.PI * 0.5));
        knockPulse = Math.max(knockPulse, bell * bell);
      }
      if (t >= knockTimes[i] && t < knockTimes[i] + 0.25) {
        knockNumber = (i + 1) as 1 | 2 | 3;
      }
    }
  } else {
    const u = smoothstep01((t - 5.5) / 1.9);
    const inv = 1 - u;
    shieldBringBlend = inv;
    armRaiseBlend = inv;
  }

  return { shieldBringBlend, armRaiseBlend, knockPulse, knockNumber };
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

export interface SaintPrayerSample {
  claspBlend: number; // 0..1 smooth raise -> clasp -> hold -> lower
  bowPitch: number; // head & chest bow during prayer peak
  pulseWave: number; // subtle breathing pulse while palms are clasped
  haloBlend: number; // 0..1 gentle sacred ring shimmer at peak prayer
}

/**
 * Calm 8.2s mini-story for Saint Pose 2:
 * poised start -> raise arms wide of capelets -> clasp hands clearly in front of chest ->
 * serene prayer bow & gentle breathing pulse -> lower hands gracefully.
 */
export function computeSaintPrayerCycle(poseElapsed: number): SaintPrayerSample {
  const period = 7.6;
  const t = Math.max(0, poseElapsed) % period;

  let claspBlend = 0;
  let bowPitch = 0;
  let pulseWave = 0;
  let haloBlend = 0;

  if (t < 0.45) {
    const u = smoothstep01(t / 0.45);
    claspBlend = u;
    bowPitch = u * 0.18;
    haloBlend = smoothstep01((t - 0.12) / 0.33) * 0.75;
  } else if (t < 5.6) {
    const u = (t - 0.45) / 5.15;
    claspBlend = 1;
    pulseWave = Math.sin(u * Math.PI * 2) * 0.035;
    bowPitch = 0.18 + Math.sin(u * Math.PI) * 0.06;
    haloBlend = 0.70 + Math.sin(u * Math.PI) * 0.30;
  } else if (t < 7.0) {
    const u = smoothstep01((t - 5.6) / 1.4);
    const inv = 1 - u;
    claspBlend = inv;
    bowPitch = 0.18 * inv;
    haloBlend = 0.70 * inv;
  }

  return { claspBlend, bowPitch, pulseWave, haloBlend };
}

export interface SaintBenedictionSample {
  blessingBlend: number; // 0..1 gentle open-palm benediction lift
  headTiltY: number; // calm serene glance left/right
  breathWave: number; // subtle breathing poise
}

/**
 * Calm 8.2s mini-story for Saint Pose 3 (unarmed, zero grimoire, zero runes):
 * serene posture -> lift right hand softly in open-palm benediction -> slow tranquil gaze -> lower.
 */
export function computeSaintBenedictionCycle(poseElapsed: number): SaintBenedictionSample {
  const period = 8.2;
  const t = Math.max(0, poseElapsed) % period;

  let blessingBlend = 0;
  let headTiltY = 0;
  let breathWave = 0;

  if (t < 0.50) {
    blessingBlend = smoothstep01(t / 0.50);
  } else if (t < 6.4) {
    blessingBlend = 1;
    const u = (t - 0.50) / 5.90;
    headTiltY = Math.sin(u * Math.PI * 2) * 0.16;
    breathWave = Math.sin(u * Math.PI * 2) * 0.04;
  } else {
    blessingBlend = 1 - smoothstep01((t - 6.4) / 1.8);
  }

  return { blessingBlend, headTiltY, breathWave };
}

export interface AstroTomeSample {
  openBlend: number; // 0..1 summon astral tome & blue runes
  traceWave: number; // right-hand constellation trace wave
  headScan: number; // gaze scanning floating runes
}

/**
 * Smooth 8.4s story for Astrologer Pose 3 (the ONLY pause pose where blue runes rise from her grimoire).
 */
export function computeAstroTomeCycle(poseElapsed: number): AstroTomeSample {
  const period = 8.4;
  const t = Math.max(0, poseElapsed) % period;

  let openBlend = 0;
  let traceWave = 0;
  let headScan = 0;

  if (t < 0.45) {
    openBlend = smoothstep01(t / 0.45);
  } else if (t < 6.8) {
    openBlend = 1;
    const u = (t - 0.45) / 6.35;
    traceWave = Math.sin(u * Math.PI * 2) * 0.22;
    headScan = Math.sin(u * Math.PI * 2) * 0.12;
  } else {
    openBlend = 1 - smoothstep01((t - 6.8) / 1.6);
  }

  return { openBlend, traceWave, headScan };
}

export interface SaintCrosierSample {
  raiseBlend: number; // 0..1 lift crosier cleanly into benediction arc
  sweepWave: number; // gentle blessing arc sway
}

/**
 * Calm 8.0s mini-story for Saint Pose 5:
 * materialize crosier -> lift staff smoothly forward in radiant blessing -> serene hold -> lower.
 */
export function computeSaintCrosierCycle(poseElapsed: number): SaintCrosierSample {
  const period = 8.0;
  const t = Math.max(0, poseElapsed) % period;

  let raiseBlend = 0;
  let sweepWave = 0;

  if (t < 1.15) {
    raiseBlend = smoothstep01(t / 1.15);
  } else if (t < 6.0) {
    raiseBlend = 1;
    sweepWave = Math.sin(((t - 1.15) / 4.85) * Math.PI * 2) * 0.14;
  } else if (t < 7.4) {
    raiseBlend = 1 - smoothstep01((t - 6.0) / 1.4);
  }

  return { raiseBlend, sweepWave };
}
