import type { ArenaObstacle, WallRect } from '../core/types';

export interface CircleBody {
  x: number;
  z: number;
  radius: number;
}

export interface ZoneBoundsConfig {
  boundedX: boolean;
  hallHalfWidth: number;
  corridorHalfWidth: number;
  bayLength: number;
  hallSpan: number; // local |z| < hallSpan is wide hall; otherwise narrow corridor
  outerWallExtent: number;
}

export function getZoneBoundsConfig(zoneId: number): ZoneBoundsConfig {
  if (zoneId === 4) {
    // Храм предков: bounded left/right nave corridor extending along Z
    return {
      boundedX: true,
      hallHalfWidth: 13.5,
      corridorHalfWidth: 13.5,
      bayLength: 44,
      hallSpan: 22,
      outerWallExtent: 17.5,
    };
  }
  if (zoneId === 5) {
    // Тронный зал Чумы: alternating wide grand halls (29m wide) and narrow corridors (10m wide)
    return {
      boundedX: true,
      hallHalfWidth: 14.5,
      corridorHalfWidth: 5.0,
      bayLength: 44,
      hallSpan: 13.0,
      outerWallExtent: 18.5,
    };
  }
  return {
    boundedX: false,
    hallHalfWidth: Number.POSITIVE_INFINITY,
    corridorHalfWidth: Number.POSITIVE_INFINITY,
    bayLength: 44,
    hallSpan: 22,
    outerWallExtent: 0,
  };
}

export function getZoneHalfWidthAt(zoneId: number, z: number): number {
  const cfg = getZoneBoundsConfig(zoneId);
  if (!cfg.boundedX) return Number.POSITIVE_INFINITY;
  if (zoneId === 4) return cfg.hallHalfWidth;
  const bay = cfg.bayLength;
  const halfBay = bay * 0.5;
  const localZ = ((((z + halfBay) % bay) + bay) % bay) - halfBay;
  return Math.abs(localZ) < cfg.hallSpan ? cfg.hallHalfWidth : cfg.corridorHalfWidth;
}

export function getZoneWallRects(zoneId: number, minZ: number, maxZ: number): WallRect[] {
  const cfg = getZoneBoundsConfig(zoneId);
  if (!cfg.boundedX) return [];

  const walls: WallRect[] = [];
  if (zoneId === 4) {
    walls.push(
      { minX: -cfg.outerWallExtent, maxX: -cfg.hallHalfWidth, minZ, maxZ },
      { minX: cfg.hallHalfWidth, maxX: cfg.outerWallExtent, minZ, maxZ }
    );
    return walls;
  }

  // Zone 5 alternating wide hall + narrow corridor slabs per 44m bay
  const bay = cfg.bayLength;
  const halfBay = bay * 0.5;
  const startBay = Math.floor((minZ + halfBay) / bay) - 1;
  const endBay = Math.floor((maxZ + halfBay) / bay) + 1;

  for (let b = startBay; b <= endBay; b++) {
    const cz = b * bay;
    const bayMinZ = cz - halfBay;
    const bayMaxZ = cz + halfBay;
    if (bayMaxZ < minZ || bayMinZ > maxZ) continue;

    const hallMinZ = cz - cfg.hallSpan;
    const hallMaxZ = cz + cfg.hallSpan;

    // Wide hall side walls: |x| in [14.5 .. 18.5]
    walls.push(
      { minX: -cfg.outerWallExtent, maxX: -cfg.hallHalfWidth, minZ: hallMinZ, maxZ: hallMaxZ },
      { minX: cfg.hallHalfWidth, maxX: cfg.outerWallExtent, minZ: hallMinZ, maxZ: hallMaxZ }
    );

    // South narrow corridor throat walls: z in [cz - 22, cz - 13], |x| in [5.0 .. 18.5]
    walls.push(
      { minX: -cfg.outerWallExtent, maxX: -cfg.corridorHalfWidth, minZ: bayMinZ, maxZ: hallMinZ },
      { minX: cfg.corridorHalfWidth, maxX: cfg.outerWallExtent, minZ: bayMinZ, maxZ: hallMinZ }
    );

    // North narrow corridor throat walls: z in [cz + 13, cz + 22], |x| in [5.0 .. 18.5]
    walls.push(
      { minX: -cfg.outerWallExtent, maxX: -cfg.corridorHalfWidth, minZ: hallMaxZ, maxZ: bayMaxZ },
      { minX: cfg.corridorHalfWidth, maxX: cfg.outerWallExtent, minZ: hallMaxZ, maxZ: bayMaxZ }
    );
  }

  return walls;
}

export function resolveActorWallCollisions(body: CircleBody, walls: WallRect[]): boolean {
  if (walls.length === 0) return false;
  let collided = false;
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    const closestX = Math.max(w.minX, Math.min(w.maxX, body.x));
    const closestZ = Math.max(w.minZ, Math.min(w.maxZ, body.z));
    const dx = body.x - closestX;
    const dz = body.z - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < body.radius * body.radius) {
      collided = true;
      if (distSq > 1e-8) {
        const dist = Math.sqrt(distSq);
        const push = body.radius - dist;
        body.x += (dx / dist) * push;
        body.z += (dz / dist) * push;
      } else {
        // Center is inside the wall rectangle; push out along shortest axis
        const penLeft = Math.abs(body.x - w.minX);
        const penRight = Math.abs(w.maxX - body.x);
        const penBot = Math.abs(body.z - w.minZ);
        const penTop = Math.abs(w.maxZ - body.z);
        const minPen = Math.min(penLeft, penRight, penBot, penTop);
        if (minPen === penLeft) body.x = w.minX - body.radius;
        else if (minPen === penRight) body.x = w.maxX + body.radius;
        else if (minPen === penBot) body.z = w.minZ - body.radius;
        else body.z = w.maxZ + body.radius;
      }
    }
  }
  return collided;
}

export function checkProjectileWallHit(
  x: number,
  z: number,
  projRadius: number,
  walls: WallRect[]
): WallRect | null {
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    const closestX = Math.max(w.minX, Math.min(w.maxX, x));
    const closestZ = Math.max(w.minZ, Math.min(w.maxZ, z));
    const dx = x - closestX;
    const dz = z - closestZ;
    if (dx * dx + dz * dz <= projRadius * projRadius) {
      return w;
    }
  }
  return null;
}

export function clampPointInsideZone(
  x: number,
  z: number,
  radius: number,
  zoneId: number,
  obstacles: ArenaObstacle[] = []
): { x: number; z: number } {
  const body: CircleBody = { x, z, radius };
  const halfW = getZoneHalfWidthAt(zoneId, body.z);
  if (Number.isFinite(halfW)) {
    const limitX = Math.max(1.2, halfW - radius - 0.35);
    body.x = Math.max(-limitX, Math.min(limitX, body.x));
  }
  const walls = getZoneWallRects(zoneId, body.z - 24, body.z + 24);
  resolveActorWallCollisions(body, walls);
  if (obstacles.length > 0) {
    resolveActorCollisions(body, obstacles, Number.POSITIVE_INFINITY);
  }
  if (Number.isFinite(halfW)) {
    const limitX = Math.max(1.2, getZoneHalfWidthAt(zoneId, body.z) - radius - 0.35);
    body.x = Math.max(-limitX, Math.min(limitX, body.x));
  }
  return { x: body.x, z: body.z };
}

/**
 * Computes normalized enemy pursuit direction with corridor funneling in Zone 5
 * so enemies and bosses smoothly route through narrow 10m doorways instead of catching on |localZ|=13 walls.
 */
export function computeZoneSteerDir(
  zoneId: number,
  ex: number,
  ez: number,
  px: number,
  pz: number
): { dirX: number; dirZ: number } {
  const dx = px - ex;
  const dz = pz - ez;
  const dist = Math.hypot(dx, dz) || 0.001;
  if (zoneId !== 5) {
    return { dirX: dx / dist, dirZ: dz / dist };
  }

  const cfg = getZoneBoundsConfig(5);
  const bay = cfg.bayLength;
  const eBay = Math.round(ez / bay);
  const pBay = Math.round(pz / bay);
  const eLocalZ = ez - eBay * bay;
  const pLocalZ = pz - pBay * bay;
  const throatThreshold = cfg.hallSpan - 0.6;
  const crossingThroat =
    eBay !== pBay ||
    (Math.abs(dz) > 1.5 && (Math.abs(eLocalZ) >= throatThreshold || Math.abs(pLocalZ) >= throatThreshold));

  if (crossingThroat && Math.abs(ex) > cfg.corridorHalfWidth - 1.4) {
    // Steer diagonally toward center doorway x=0 before crossing |localZ| = 13 threshold
    const throatZ =
      eBay !== pBay
        ? eBay * bay + Math.sign(dz) * cfg.hallSpan
        : Math.abs(eLocalZ) < throatThreshold
        ? eBay * bay + Math.sign(dz) * cfg.hallSpan
        : pz;
    const tx = -ex;
    const tz = throatZ - ez;
    const td = Math.hypot(tx, tz) || 0.001;
    return { dirX: tx / td, dirZ: tz / td };
  }

  return { dirX: dx / dist, dirZ: dz / dist };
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
    if (obs.destroyed || obs.kind === 'swamp_pool') continue;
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
