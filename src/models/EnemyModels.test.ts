import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import type { EnemyType } from '../core/types';
import type { ProceduralTexturePack } from './Materials';
import { buildEnemyModel } from './EnemyModels';

const MOCK_TEXTURES = {} as unknown as ProceduralTexturePack;

const ALL_ENEMY_TYPES: EnemyType[] = [
  'rat',
  'skeleton',
  'fanatic',
  'plague_knight',
  'mire_crawler',
  'ash_wraith',
  'cinder_imp',
  'gargoyle',
  'void_stalker',
  'astral_sentinel',
  'mini_boss_1',
  'mini_boss_2',
  'plague_doctor',
  'blight_matriarch',
  'ashen_behemoth',
  'blight_archon',
  'void_sovereign',
  'sahur',
];

test('buildEnemyModel builds sculpted high-detail meshes with valid bounds and hitMeshes for all 18 enemy types', () => {
  for (const type of ALL_ENEMY_TYPES) {
    const built = buildEnemyModel(type, MOCK_TEXTURES);
    assert.ok(built.group instanceof THREE.Group, `${type} group should be THREE.Group`);
    assert.ok(built.radius > 0, `${type} radius should be positive`);
    assert.ok(built.rig.hitMeshes.length >= 3, `${type} should expose multiple hitMeshes`);

    let meshCount = 0;
    built.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        meshCount++;
        const geo = (obj as THREE.Mesh).geometry;
        geo.computeBoundingBox();
        assert.ok(geo.boundingBox, `${type} mesh missing boundingBox`);
        assert.ok(
          Number.isFinite(geo.boundingBox.min.x) && Number.isFinite(geo.boundingBox.max.y),
          `${type} mesh has non-finite vertices`
        );
      }
    });
    assert.ok(meshCount >= 6, `${type} should contain rich multi-part geometry (found ${meshCount})`);
  }
});

test('buildEnemyModel preserves specialized rig pivots for plague_knight, astral_sentinel, and bosses', () => {
  const knight = buildEnemyModel('plague_knight', MOCK_TEXTURES);
  assert.ok(knight.rig.shieldMesh, 'plague_knight missing shieldMesh');
  assert.ok(knight.rig.auraRing, 'plague_knight missing auraRing');
  assert.ok(knight.rig.rightArm, 'plague_knight missing rightArm');

  const sentinel = buildEnemyModel('astral_sentinel', MOCK_TEXTURES);
  assert.ok(sentinel.rig.orbitGroup, 'astral_sentinel missing orbitGroup');

  for (const bossType of [
    'plague_doctor',
    'blight_matriarch',
    'ashen_behemoth',
    'blight_archon',
    'void_sovereign',
    'sahur',
  ] as const) {
    const boss = buildEnemyModel(bossType, MOCK_TEXTURES);
    assert.ok(boss.rig.rightArm || boss.rig.weaponPivot || boss.rig.orbitGroup, `${bossType} missing arm/weapon/orbit rig`);
  }
});
