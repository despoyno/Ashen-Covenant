import type { ArenaObstacle } from '../core/types';

export interface CircleBody {
  x: number;
  z: number;
  radius: number;
}

/**
 * Resolves solid circle-vs-obstacle collisions and arena perimeter boundary.
 * Ensures player, enemies, and bosses cannot walk through pillars, obelisks, braziers, crates, or pumpkins.
 */
export function resolveActorCollisions(
  body: CircleBody,
  obstacles: ArenaObstacle[],
  arenaRadius: number
): boolean {
  let collided = false;

  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    if (obs.destroyed) continue;
    const dx = body.x - obs.x;
    const dz = body.z - obs.z;
    const minDist = body.radius + obs.radius;
    const distSq = dx * dx + dz * dz;

    if (distSq < minDist * minDist) {
      collided = true;
      const dist = Math.sqrt(distSq);
      if (dist > 0.0001) {
        const push = minDist - dist;
        body.x += (dx / dist) * push;
        body.z += (dz / dist) * push;
      } else {
        body.x += minDist;
      }
    }
  }

  // Clamp inside circular arena only if finite arenaRadius is specified
  if (Number.isFinite(arenaRadius)) {
    const maxR = Math.max(2, arenaRadius - body.radius);
    const rSq = body.x * body.x + body.z * body.z;
    if (rSq > maxR * maxR) {
      const r = Math.sqrt(rSq);
      body.x = (body.x / r) * maxR;
      body.z = (body.z / r) * maxR;
      collided = true;
    }
  }

  return collided;
}

/**
 * Checks whether a projectile hits a solid blocking obstacle.
 * Returns the hit obstacle or null.
 */
export function checkProjectileObstacleHit(
  x: number,
  z: number,
  projRadius: number,
  obstacles: ArenaObstacle[]
): ArenaObstacle | null {
  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    if (obs.destroyed || !obs.blocksProjectiles) continue;
    const dx = x - obs.x;
    const dz = z - obs.z;
    const minDist = projRadius + obs.radius;
    if (dx * dx + dz * dz <= minDist * minDist) {
      return obs;
    }
  }
  return null;
}

/**
 * Reflects velocity (vx, vz) off a circular obstacle normal or arena perimeter.
 */
export function reflectOffCircle(
  x: number,
  z: number,
  cx: number,
  cz: number,
  vx: number,
  vz: number,
  inward = false
): [number, number] {
  let nx = x - cx;
  let nz = z - cz;
  if (inward) {
    nx = -nx;
    nz = -nz;
  }
  const len = Math.hypot(nx, nz) || 1;
  nx /= len;
  nz /= len;
  const dot = vx * nx + vz * nz;
  if (dot < 0) {
    return [vx - 2 * dot * nx, vz - 2 * dot * nz];
  }
  return [vx, vz];
}
