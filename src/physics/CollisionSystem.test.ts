import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkProjectileWallHit,
  clampPointInsideZone,
  computeZoneSteerDir,
  getZoneBoundsConfig,
  getZoneHalfWidthAt,
  getZoneWallRects,
  resolveActorCollisions,
  resolveActorWallCollisions,
} from './CollisionSystem';
import type { ArenaObstacle } from '../core/types';

test('Zone 4 Temple of the Ancestors has bounded left-right nave (halfWidth = 13.5)', () => {
  const cfg = getZoneBoundsConfig(4);
  assert.equal(cfg.boundedX, true);
  assert.equal(cfg.hallHalfWidth, 13.5);
  assert.equal(getZoneHalfWidthAt(4, 0), 13.5);
  assert.equal(getZoneHalfWidthAt(4, 100), 13.5);

  const walls = getZoneWallRects(4, -32, 32);
  assert.equal(walls.length, 2);

  const player = { x: 13.4, z: 0, radius: 0.7 };
  const hit = resolveActorWallCollisions(player, walls);
  assert.equal(hit, true);
  assert.ok(player.x <= 13.5 - 0.7 + 1e-6, `Player pushed inside wall boundary, got x=${player.x}`);
});

test('Zone 5 Throne Hall alternates wide halls (14.5m) and narrow corridors (5.0m)', () => {
  assert.equal(getZoneHalfWidthAt(5, 0), 14.5);
  assert.equal(getZoneHalfWidthAt(5, 10), 14.5);
  assert.equal(getZoneHalfWidthAt(5, 16), 5.0);
  assert.equal(getZoneHalfWidthAt(5, -18), 5.0);
  assert.equal(getZoneHalfWidthAt(5, 44), 14.5);

  const walls = getZoneWallRects(5, -24, 24);
  const narrowPlayer = { x: 5.1, z: 17, radius: 0.68 };
  const hitNarrow = resolveActorWallCollisions(narrowPlayer, walls);
  assert.equal(hitNarrow, true);
  assert.ok(narrowPlayer.x <= 5.0 - 0.68 + 1e-6, `Expected narrow corridor push-out, got ${narrowPlayer.x}`);

  // Player walking against |localZ|=13 shoulder wall at x=10 slides along Z=13 instead of snapping X inward
  const shoulderPlayer = { x: 10.0, z: 12.8, radius: 0.68 };
  const hitShoulder = resolveActorWallCollisions(shoulderPlayer, walls);
  assert.equal(hitShoulder, true);
  assert.equal(shoulderPlayer.x, 10.0);
  assert.ok(shoulderPlayer.z <= 13.0 - 0.68 + 1e-6, `Expected Z stop at shoulder wall, got z=${shoulderPlayer.z}`);

  const projHit = checkProjectileWallHit(5.2, 17, 0.25, walls);
  assert.ok(projHit !== null, 'Expected projectile to hit narrow corridor wall');

  const wideProjHit = checkProjectileWallHit(10.0, 0, 0.25, walls);
  assert.equal(wideProjHit, null, 'Wide hall interior should not block projectiles at x=10, z=0');
});

test('computeZoneSteerDir funnels Zone 5 enemies toward doorway x=0 when crossing corridor throats', () => {
  // Enemy behind wide-hall shoulder (x=10, z=4) chasing player in narrow corridor (x=0, z=17)
  const steer = computeZoneSteerDir(5, 10, 4, 0, 17);
  assert.ok(steer.dirX < -0.5, `Expected strong inward steer toward x=0 doorway, got dirX=${steer.dirX}`);
  assert.ok(steer.dirZ > 0.3, `Expected forward steer toward throat, got dirZ=${steer.dirZ}`);

  // Same wide hall: direct pursuit
  const direct = computeZoneSteerDir(5, 10, 0, -4, 0);
  assert.ok(Math.abs(direct.dirX + 1) < 1e-6 && Math.abs(direct.dirZ) < 1e-6);
});

test('clampPointInsideZone keeps spawns inside bounded Zone 4/5 corridors', () => {
  const z4 = clampPointInsideZone(24, 5, 1.0, 4, []);
  assert.ok(Math.abs(z4.x) <= 13.5 - 1.0, `Zone 4 spawn out of bounds: ${z4.x}`);

  const z5Narrow = clampPointInsideZone(-15, 17, 1.0, 5, []);
  assert.ok(Math.abs(z5Narrow.x) <= 5.0 - 1.0, `Zone 5 narrow spawn out of bounds: ${z5Narrow.x}`);
});

test('resolveActorCollisions skips non-blocking swamp_pool obstacles', () => {
  const pool: ArenaObstacle = {
    id: 99,
    kind: 'swamp_pool',
    x: 2,
    z: 2,
    radius: 1.9,
    height: 0.15,
    blocksProjectiles: false,
  };
  const body = { x: 2.1, z: 2.0, radius: 0.68 };
  const collided = resolveActorCollisions(body, [pool], Infinity);
  assert.equal(collided, false);
  assert.equal(body.x, 2.1);
});
