import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import type { ObstacleKind } from '../core/types';
import type { ProceduralTexturePack } from './Materials';
import {
  buildChestModel,
  buildObstacleMesh,
  buildStoryAltarModel,
  generateChunkObstacles,
} from './PropModels';

const MOCK_TEXTURES = {} as unknown as ProceduralTexturePack;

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

test('buildObstacleMesh, buildChestModel, and buildStoryAltarModel produce finite multi-part meshes', () => {
  const allKinds: ObstacleKind[] = [
    'pillar',
    'archway',
    'dead_tree',
    'gravestone',
    'iron_fence',
    'cart',
    'barrel',
    'obelisk',
    'brazier',
    'pumpkin',
    'swamp_pool',
    'crypt',
    'temple_column',
    'throne_dais',
    'crate',
  ];

  for (const kind of allKinds) {
    const zoneId = kind === 'throne_dais' ? 5 : kind === 'temple_column' ? 4 : kind === 'swamp_pool' ? 2 : 1;
    const { group } = buildObstacleMesh(
      { id: 1, kind, x: 0, z: 0, radius: 0.9, destructible: kind === 'crate' || kind === 'pumpkin' },
      MOCK_TEXTURES,
      0xd4b67d,
      zoneId
    );
    let meshCount = 0;
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        meshCount++;
        (obj as THREE.Mesh).geometry.computeBoundingBox();
        assert.ok((obj as THREE.Mesh).geometry.boundingBox, `${kind} mesh missing boundingBox`);
      }
    });
    assert.ok(meshCount >= 2, `${kind} expected multi-part meshes, got ${meshCount}`);
  }

  const chest = buildChestModel(MOCK_TEXTURES);
  assert.ok(chest.lidPivot instanceof THREE.Group, 'chest missing lidPivot');
  assert.ok(chest.glowRing instanceof THREE.Mesh, 'chest missing glowRing');

  const altar = buildStoryAltarModel();
  assert.ok(altar.crystal instanceof THREE.Mesh, 'altar missing crystal');
  assert.ok(altar.ring instanceof THREE.Mesh, 'altar missing ring');
});

