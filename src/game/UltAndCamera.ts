export interface PolarOrbitStepResult {
  angle: number;
  dist: number;
}

function dampValue(current: number, target: number, lambda: number, dt: number): number {
  const factor = 1 - Math.exp(-lambda * Math.max(0, dt));
  return current + (target - current) * factor;
}

/**
 * Damps camera orbit in polar coordinates (angle + radius) instead of Cartesian X/Z.
 * Rapid pointer dragging therefore glides smoothly around a fixed-radius arc
 * and NEVER cuts a chord toward the character/origin.
 */
export function stepPolarOrbit(
  currentAngle: number,
  targetAngle: number,
  currentDist: number,
  targetDist: number,
  dampRate: number,
  dt: number
): PolarOrbitStepResult {
  const safeCurrentAngle = Number.isFinite(currentAngle) ? currentAngle : 0;
  const safeTargetAngle = Number.isFinite(targetAngle) ? targetAngle : 0;
  const safeCurrentDist = Number.isFinite(currentDist) && currentDist > 0.1 ? currentDist : targetDist;
  const safeTargetDist = Number.isFinite(targetDist) && targetDist > 0.1 ? targetDist : 3.0;

  return {
    angle: dampValue(safeCurrentAngle, safeTargetAngle, dampRate, dt),
    dist: dampValue(safeCurrentDist, safeTargetDist, dampRate, dt),
  };
}

export function computePolarCameraPosition(
  centerX: number,
  centerZ: number,
  angle: number,
  dist: number
): { x: number; z: number } {
  const r = Math.max(0.5, Number.isFinite(dist) ? dist : 3.0);
  const a = Number.isFinite(angle) ? angle : 0;
  return {
    x: centerX + Math.sin(a) * r,
    z: centerZ + Math.cos(a) * r,
  };
}

export const STELLARIS_OMEN_DMG_MULT = 1.55;
export const STELLARIS_DOMAIN_RADIUS = 13.5;
export const STELLARIS_STASIS_DURATION = 4.5;
export const STELLARIS_OMEN_DURATION = 7.0;
export const STELLARIS_BUBBLE_POP_RADIUS = 4.5;

export function computeStellarisOmenDamage(rawDmg: number, omenTimer: number): number {
  const safeDmg = Number.isFinite(rawDmg) ? Math.max(0, rawDmg) : 0;
  return omenTimer > 0 ? safeDmg * STELLARIS_OMEN_DMG_MULT : safeDmg;
}

export function shouldTriggerBubblePop(stasisTimer: number, fromBubbleShatter: boolean): boolean {
  return stasisTimer > 0 && !fromBubbleShatter;
}
