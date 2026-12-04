import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildChestModel } from '../models/PropModels';
import type { ProceduralTexturePack } from '../models/Materials';

export type XpCrystalTier = 'shard' | 'prism' | 'royal' | 'boss';

interface DropItem {
  active: boolean;
  kind: 'xp' | 'gold';
  tier: XpCrystalTier;
  x: number;
  z: number;
  vx: number;
  vz: number;
  bounceTimer: number;
  pullSpeed: number;
  value: number;
  magnetized: boolean;
  phase: number;
}

export interface ArenaChest {
  x: number;
  z: number;
  radius: number;
  group: THREE.Group;
  lidPivot: THREE.Group;
  glowRing: THREE.Mesh;
  opened: boolean;
  openProgress: number;
  removeTimer: number;
}

const MAX_GEMS = 600;
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

function makeCrystalShardGeo(radius: number, height: number, sides = 6): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, -height * 0.45),
      new THREE.Vector2(radius * 0.85, -height * 0.14),
      new THREE.Vector2(radius, height * 0.14),
      new THREE.Vector2(0, height * 0.55),
    ],
    sides
  );
  const nonIdx = g.toNonIndexed();
  g.dispose();
  nonIdx.computeVertexNormals();
  return nonIdx;
}

export class DropManager {
  private scene: THREE.Scene;
  private textures: ProceduralTexturePack;
  private drops: DropItem[] = [];
  private chests: ArenaChest[] = [];
  private gemMesh: THREE.InstancedMesh;
  private royalGemMesh: THREE.InstancedMesh;
  private candyMesh: THREE.InstancedMesh;
  private goldMesh: THREE.InstancedMesh;
  private isHalloween = false;

  constructor(scene: THREE.Scene, textures: ProceduralTexturePack, isHalloween: boolean) {
    this.scene = scene;
    this.textures = textures;
    this.isHalloween = isHalloween;

    // Small & Medium XP Shards / Prisms (faceted double-terminated 6-sided crystal)
    const gemGeo = makeCrystalShardGeo(0.2, 0.5, 6);
    const gemMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x2080c8,
      emissiveIntensity: 0.9,
      roughness: 0.14,
      metalness: 0.48,
      flatShading: true,
    });
    this.gemMesh = new THREE.InstancedMesh(gemGeo, gemMat, MAX_GEMS);
    this.gemMesh.frustumCulled = false;
    this.gemMesh.count = 0;

    // Large & Boss Royal XP Crystals (5-shard lotus crystal cluster)
    const shardParts: THREE.BufferGeometry[] = [makeCrystalShardGeo(0.22, 0.72, 6)];
    for (let k = 0; k < 4; k++) {
      const ang = (k * Math.PI) / 2 + 0.4;
      const sub = makeCrystalShardGeo(0.13, 0.46, 6);
      sub.rotateZ(0.42);
      sub.rotateY(ang);
      sub.translate(Math.cos(ang) * 0.14, -0.06, Math.sin(ang) * 0.14);
      shardParts.push(sub);
    }
    const royalGeo = mergeGeometries(shardParts, false) ?? makeCrystalShardGeo(0.28, 0.7, 6);
    for (const sp of shardParts) sp.dispose();

    const royalMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x8a38d9,
      emissiveIntensity: 1.05,
      roughness: 0.12,
      metalness: 0.62,
      flatShading: true,
    });
    this.royalGemMesh = new THREE.InstancedMesh(royalGeo, royalMat, 220);
    this.royalGemMesh.frustumCulled = false;
    this.royalGemMesh.count = 0;

    // Halloween Candy mesh (fluted pinched twisted wrapper via LatheGeometry)
    const candyGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0, -0.27),
        new THREE.Vector2(0.13, -0.25),
        new THREE.Vector2(0.04, -0.14),
        new THREE.Vector2(0.18, -0.07),
        new THREE.Vector2(0.18, 0.07),
        new THREE.Vector2(0.04, 0.14),
        new THREE.Vector2(0.13, 0.25),
        new THREE.Vector2(0, 0.27),
      ],
      12
    );
    candyGeo.rotateZ(Math.PI / 2);
    const candyMat = new THREE.MeshStandardMaterial({
      color: 0xff8c24,
      emissive: 0xd9480f,
      emissiveIntensity: 0.75,
      roughness: 0.34,
    });
    this.candyMesh = new THREE.InstancedMesh(candyGeo, candyMat, MAX_GEMS);
    this.candyMesh.frustumCulled = false;
    this.candyMesh.count = 0;

    // Gold coin mesh (milled raised-rim embossed coin)
    const coinGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0, -0.024),
        new THREE.Vector2(0.16, -0.024),
        new THREE.Vector2(0.18, -0.038),
        new THREE.Vector2(0.23, -0.038),
        new THREE.Vector2(0.23, 0.038),
        new THREE.Vector2(0.18, 0.038),
        new THREE.Vector2(0.16, 0.024),
        new THREE.Vector2(0, 0.024),
      ],
      20
    );
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xffcf48,
      emissive: 0x9c6b08,
      emissiveIntensity: 0.55,
      metalness: 0.9,
      roughness: 0.2,
    });
    this.goldMesh = new THREE.InstancedMesh(coinGeo, coinMat, MAX_GEMS);
    this.goldMesh.frustumCulled = false;
    this.goldMesh.count = 0;

    this.scene.add(this.gemMesh, this.royalGemMesh, this.candyMesh, this.goldMesh);
  }

  setHalloween(val: boolean): void {
    this.isHalloween = val;
  }

  setVisible(visible: boolean): void {
    this.gemMesh.visible = visible;
    this.royalGemMesh.visible = visible;
    this.candyMesh.visible = visible;
    this.goldMesh.visible = visible;
    for (const c of this.chests) {
      c.group.visible = visible;
    }
  }

  getChests(): ArenaChest[] {
    return this.chests;
  }

  spawnXp(x: number, z: number, value: number): void {
    if (this.drops.length >= MAX_GEMS) {
      this.drops.shift();
    }
    const tier: XpCrystalTier =
      value >= 85 ? 'boss' : value >= 34 ? 'royal' : value >= 14 ? 'prism' : 'shard';
    const popAng = Math.random() * Math.PI * 2;
    const popSpd = tier === 'boss' ? 5.2 : 3.4;
    this.drops.push({
      active: true,
      kind: 'xp',
      tier,
      x: x + (Math.random() - 0.5) * 0.45,
      z: z + (Math.random() - 0.5) * 0.45,
      vx: Math.cos(popAng) * popSpd,
      vz: Math.sin(popAng) * popSpd,
      bounceTimer: 0.08,
      pullSpeed: 0,
      value,
      magnetized: false,
      phase: Math.random() * Math.PI * 2,
    });
  }

  spawnGold(x: number, z: number, value: number): void {
    if (this.drops.length >= MAX_GEMS) {
      this.drops.shift();
    }
    const popAng = Math.random() * Math.PI * 2;
    this.drops.push({
      active: true,
      kind: 'gold',
      tier: 'shard',
      x: x + (Math.random() - 0.5) * 0.45,
      z: z + (Math.random() - 0.5) * 0.45,
      vx: Math.cos(popAng) * 3.1,
      vz: Math.sin(popAng) * 3.1,
      bounceTimer: 0.08,
      pullSpeed: 0,
      value,
      magnetized: false,
      phase: Math.random() * Math.PI * 2,
    });
  }

  spawnChest(x: number, z: number): void {
    const built = buildChestModel(this.textures);
    built.group.position.set(x, 0, z);
    this.scene.add(built.group);
    this.chests.push({
      x,
      z,
      radius: 1.0,
      group: built.group,
      lidPivot: built.lidPivot,
      glowRing: built.glowRing,
      opened: false,
      openProgress: 0,
      removeTimer: 0,
    });
  }

  update(
    dt: number,
    time: number,
    playerX: number,
    playerZ: number,
    pickupRadius: number,
    onCollectXp: (val: number) => void,
    onCollectGold: (val: number) => void,
    onOpenChest: () => void
  ): void {
    let xpCount = 0;
    let royalCount = 0;
    let goldCount = 0;

    if (this.isHalloween) {
      this.gemMesh.count = 0;
      this.royalGemMesh.count = 0;
    } else {
      this.candyMesh.count = 0;
    }

    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      const dx = playerX - d.x;
      const dz = playerZ - d.z;
      const distSq = dx * dx + dz * dz;

      // Initial spawn scatter impulse
      if (d.bounceTimer > 0 && !d.magnetized) {
        d.bounceTimer = Math.max(0, d.bounceTimer - dt);
        d.x += d.vx * dt;
        d.z += d.vz * dt;
      }

      if (!d.magnetized && distSq <= pickupRadius * pickupRadius) {
        d.magnetized = true;
        // 0.08s outward kick anticipation away from player before smooth curve pull
        const dist = Math.sqrt(distSq) || 0.001;
        d.vx = -(dx / dist) * 5.8;
        d.vz = -(dz / dist) * 5.8;
        d.bounceTimer = 0.08;
        d.pullSpeed = 2.0;
      }

      if (d.magnetized) {
        if (d.bounceTimer > 0) {
          d.bounceTimer = Math.max(0, d.bounceTimer - dt);
          d.x += d.vx * dt;
          d.z += d.vz * dt;
        } else {
          const dist = Math.sqrt(distSq) || 0.001;
          d.pullSpeed = Math.min(24.0, d.pullSpeed + dt * 52.0);
          d.x += (dx / dist) * d.pullSpeed * dt;
          d.z += (dz / dist) * d.pullSpeed * dt;

          if (dist < 0.78) {
            if (d.kind === 'xp') onCollectXp(d.value);
            else onCollectGold(d.value);
            this.drops.splice(i, 1);
            continue;
          }
        }
      }

      const bounceArc = d.bounceTimer > 0 ? Math.sin((1 - d.bounceTimer / 0.08) * Math.PI) * 0.38 : 0;
      _dummy.position.set(d.x, 0.42 + bounceArc + Math.sin(time * 3.8 + d.phase) * 0.14, d.z);
      _dummy.rotation.set(0, time * 2.4 + d.phase, d.kind === 'xp' ? 0.25 : 0);

      if (d.kind === 'xp') {
        if (this.isHalloween) {
          _dummy.scale.setScalar(d.tier === 'boss' ? 1.55 : d.tier === 'royal' ? 1.25 : 1);
          _dummy.updateMatrix();
          this.candyMesh.setMatrixAt(xpCount, _dummy.matrix);
          _color.setHex(i % 2 === 0 ? 0xff7b1c : 0x9b4dff);
          this.candyMesh.setColorAt(xpCount, _color);
          xpCount++;
        } else if (d.tier === 'royal' || d.tier === 'boss') {
          if (royalCount < 220) {
            const s = d.tier === 'boss' ? 1.48 : 1.05;
            _dummy.scale.set(s * 0.95, s * 1.28, s * 0.95);
            _dummy.updateMatrix();
            this.royalGemMesh.setMatrixAt(royalCount, _dummy.matrix);
            _color.setHex(d.tier === 'boss' ? 0xffc145 : 0xc77dff);
            this.royalGemMesh.setColorAt(royalCount, _color);
            royalCount++;
          }
        } else {
          const isPrism = d.tier === 'prism';
          _dummy.scale.set(isPrism ? 1.05 : 0.78, isPrism ? 1.32 : 1.22, isPrism ? 1.05 : 0.78);
          _dummy.updateMatrix();
          this.gemMesh.setMatrixAt(xpCount, _dummy.matrix);
          _color.setHex(isPrism ? 0x52ffb8 : 0x45d2ff);
          this.gemMesh.setColorAt(xpCount, _color);
          xpCount++;
        }
      } else {
        _dummy.scale.setScalar(1);
        _dummy.updateMatrix();
        this.goldMesh.setMatrixAt(goldCount, _dummy.matrix);
        goldCount++;
      }
    }

    if (this.isHalloween) {
      this.candyMesh.count = xpCount;
      this.candyMesh.instanceMatrix.needsUpdate = true;
      if (this.candyMesh.instanceColor) this.candyMesh.instanceColor.needsUpdate = true;
    } else {
      this.gemMesh.count = xpCount;
      this.gemMesh.instanceMatrix.needsUpdate = true;
      if (this.gemMesh.instanceColor) this.gemMesh.instanceColor.needsUpdate = true;

      this.royalGemMesh.count = royalCount;
      this.royalGemMesh.instanceMatrix.needsUpdate = true;
      if (this.royalGemMesh.instanceColor) this.royalGemMesh.instanceColor.needsUpdate = true;
    }

    this.goldMesh.count = goldCount;
    this.goldMesh.instanceMatrix.needsUpdate = true;

    // Update chests (pickup + lid open animation!)
    for (let i = this.chests.length - 1; i >= 0; i--) {
      const c = this.chests[i];
      c.glowRing.rotation.z = time * 1.8;
      if (!c.opened) {
        const dist = Math.hypot(playerX - c.x, playerZ - c.z);
        if (dist < 1.75) {
          c.opened = true;
          onOpenChest();
        }
      } else {
        c.openProgress = Math.min(1, c.openProgress + dt * 3.5);
        c.lidPivot.rotation.x = -c.openProgress * 1.45;
        c.removeTimer += dt;
        if (c.removeTimer > 1.8) {
          this.scene.remove(c.group);
          this.chests.splice(i, 1);
        }
      }
    }
  }

  clear(): void {
    this.drops.length = 0;
    this.gemMesh.count = 0;
    this.royalGemMesh.count = 0;
    this.candyMesh.count = 0;
    this.goldMesh.count = 0;
    for (const c of this.chests) {
      this.scene.remove(c.group);
    }
    this.chests.length = 0;
  }

  dispose(): void {
    this.clear();
    this.scene.remove(this.gemMesh, this.royalGemMesh, this.candyMesh, this.goldMesh);
    this.gemMesh.geometry.dispose();
    (this.gemMesh.material as THREE.Material).dispose();
    this.royalGemMesh.geometry.dispose();
    (this.royalGemMesh.material as THREE.Material).dispose();
    this.candyMesh.geometry.dispose();
    (this.candyMesh.material as THREE.Material).dispose();
    this.goldMesh.geometry.dispose();
    (this.goldMesh.material as THREE.Material).dispose();
  }
}
