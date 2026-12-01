import * as THREE from 'three/webgpu';
import { buildChestModel } from '../models/PropModels';
import type { ProceduralTexturePack } from '../models/Materials';

interface DropItem {
  active: boolean;
  kind: 'xp' | 'gold';
  x: number;
  z: number;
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

export class DropManager {
  private scene: THREE.Scene;
  private textures: ProceduralTexturePack;
  private drops: DropItem[] = [];
  private chests: ArenaChest[] = [];
  private gemMesh: THREE.InstancedMesh;
  private candyMesh: THREE.InstancedMesh;
  private goldMesh: THREE.InstancedMesh;
  private isHalloween = false;

  constructor(scene: THREE.Scene, textures: ProceduralTexturePack, isHalloween: boolean) {
    this.scene = scene;
    this.textures = textures;
    this.isHalloween = isHalloween;

    // XP Crystal mesh
    const gemGeo = new THREE.OctahedronGeometry(0.24, 0);
    const gemMat = new THREE.MeshStandardMaterial({
      color: 0x56d8ff,
      emissive: 0x1680c9,
      emissiveIntensity: 0.9,
      roughness: 0.15,
      metalness: 0.4,
    });
    this.gemMesh = new THREE.InstancedMesh(gemGeo, gemMat, MAX_GEMS);
    this.gemMesh.frustumCulled = false;
    this.gemMesh.count = 0;

    // Halloween Candy mesh (striped wrapped candy)
    const candyGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.34, 8);
    candyGeo.rotateZ(Math.PI / 2);
    const candyMat = new THREE.MeshStandardMaterial({
      color: 0xff8c24,
      emissive: 0xd9480f,
      emissiveIntensity: 0.75,
      roughness: 0.35,
    });
    this.candyMesh = new THREE.InstancedMesh(candyGeo, candyMat, MAX_GEMS);
    this.candyMesh.frustumCulled = false;
    this.candyMesh.count = 0;

    // Gold coin mesh
    const coinGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.07, 12);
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

    this.scene.add(this.gemMesh, this.candyMesh, this.goldMesh);
  }

  setHalloween(val: boolean): void {
    this.isHalloween = val;
  }

  setVisible(visible: boolean): void {
    this.gemMesh.visible = visible;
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
    this.drops.push({
      active: true,
      kind: 'xp',
      x: x + (Math.random() - 0.5) * 0.6,
      z: z + (Math.random() - 0.5) * 0.6,
      value,
      magnetized: false,
      phase: Math.random() * Math.PI * 2,
    });
  }

  spawnGold(x: number, z: number, value: number): void {
    if (this.drops.length >= MAX_GEMS) {
      this.drops.shift();
    }
    this.drops.push({
      active: true,
      kind: 'gold',
      x: x + (Math.random() - 0.5) * 0.6,
      z: z + (Math.random() - 0.5) * 0.6,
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
    let goldCount = 0;

    const activeXpMesh = this.isHalloween ? this.candyMesh : this.gemMesh;
    const inactiveXpMesh = this.isHalloween ? this.gemMesh : this.candyMesh;
    inactiveXpMesh.count = 0;

    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      const dx = playerX - d.x;
      const dz = playerZ - d.z;
      const distSq = dx * dx + dz * dz;

      if (distSq <= pickupRadius * pickupRadius) {
        d.magnetized = true;
      }

      if (d.magnetized) {
        const dist = Math.sqrt(distSq) || 0.001;
        const pullSpeed = 16.5;
        d.x += (dx / dist) * pullSpeed * dt;
        d.z += (dz / dist) * pullSpeed * dt;

        if (dist < 0.75) {
          if (d.kind === 'xp') onCollectXp(d.value);
          else onCollectGold(d.value);
          this.drops.splice(i, 1);
          continue;
        }
      }

      // Levitation & spin
      _dummy.position.set(d.x, 0.42 + Math.sin(time * 3.8 + d.phase) * 0.14, d.z);
      _dummy.rotation.set(0, time * 2.4 + d.phase, d.kind === 'xp' ? 0.25 : 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();

      if (d.kind === 'xp') {
        activeXpMesh.setMatrixAt(xpCount, _dummy.matrix);
        if (this.isHalloween) {
          _color.setHex(i % 2 === 0 ? 0xff7b1c : 0x9b4dff);
        } else {
          _color.setHex(d.value >= 20 ? 0x6bffb8 : 0x45d2ff);
        }
        activeXpMesh.setColorAt(xpCount, _color);
        xpCount++;
      } else {
        this.goldMesh.setMatrixAt(goldCount, _dummy.matrix);
        goldCount++;
      }
    }

    activeXpMesh.count = xpCount;
    activeXpMesh.instanceMatrix.needsUpdate = true;
    if (activeXpMesh.instanceColor) activeXpMesh.instanceColor.needsUpdate = true;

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
    this.candyMesh.count = 0;
    this.goldMesh.count = 0;
    for (const c of this.chests) {
      this.scene.remove(c.group);
    }
    this.chests.length = 0;
  }

  dispose(): void {
    this.clear();
    this.scene.remove(this.gemMesh, this.candyMesh, this.goldMesh);
    this.gemMesh.geometry.dispose();
    (this.gemMesh.material as THREE.Material).dispose();
    this.candyMesh.geometry.dispose();
    (this.candyMesh.material as THREE.Material).dispose();
    this.goldMesh.geometry.dispose();
    (this.goldMesh.material as THREE.Material).dispose();
  }
}
