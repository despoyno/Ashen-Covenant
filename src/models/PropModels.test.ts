import test from 'node:test';
import assert from 'node:assert/strict';
import { generateChunkObstacles } from './PropModels';

test('generateChunkObstacles keeps spawn radius >= 6.5m and road corridors clear', () => {
  const originObs = generateChunkObstacles(0, 0, 32, false, 1);
  for (const o of originObs) {
    assert.ok(Math.hypot(o.x, o.z) >= 6.5, `Obstacle too close to spawn: ${o.x}, ${o.z}`);
    assert.ok(Math.abs(o.x) >= 2.9 && Math.abs(o.z) >= 2.9, `Obstacle blocks crossroads at (${o.x}, ${o.z})`);
  }
});

test('generateChunkObstacles guarantees >= 2.8m walkable edge-to-edge clearance and Zone 1 prop variety', () => {
  const kinds = new Set<string>();
  for (let cx = -2; cx <= 2; cx++) {
    for (let cz = -2; cz <= 2; cz++) {
      const obs = generateChunkObstacles(cx, cz, 32, false, 1);
      for (let i = 0; i < obs.length; i++) {
        kinds.add(obs[i].kind);
        for (let j = i + 1; j < obs.length; j++) {
          const dist = Math.hypot(obs[i].x - obs[j].x, obs[i].z - obs[j].z);
          const minAllowed = obs[i].radius + obs[j].radius + 2.8 - 1e-6;
          assert.ok(
            dist >= minAllowed,
            `Chunk (${cx},${cz}) obstacles ${i} and ${j} gap too tight: ${dist.toFixed(2)} < ${minAllowed.toFixed(2)}`
          );
        }
      }
    }
  }
  assert.ok(kinds.has('archway'));
  assert.ok(kinds.has('dead_tree'));
  assert.ok(kinds.has('gravestone'));
  assert.ok(kinds.has('iron_fence'));
  assert.ok(kinds.has('cart'));
  assert.ok(kinds.has('barrel'));
});
