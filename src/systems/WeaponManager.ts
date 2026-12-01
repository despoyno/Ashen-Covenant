import * as THREE from 'three/webgpu';
import type { ArenaObstacle, EnemyType, HeroId, SecondaryWeaponId, WallRect } from '../core/types';
import type { ComputedPlayerStats } from '../core/Stats';
import { rollDamage } from '../core/Stats';
import { checkProjectileObstacleHit, checkProjectileWallHit } from '../physics/CollisionSystem';
import type { AudioSystem } from './AudioSystem';

export interface CombatEnemy {
  id: number;
  x: number;
  z: number;
  radius: number;
  hp: number;
  maxHp: number;
  type: EnemyType;
  bleedTimer: number;
  bleedDps: number;
  slowTimer: number;
  hitFlash: number;
  shieldDirX: number;
  shieldDirZ: number;
}

export interface EnemyBullet {
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  damage: number;
  age: number;
  maxAge: number;
  isRollingLog?: boolean;
  bouncesLeft?: number;
  mesh: THREE.Mesh;
}

interface PlayerProjectile {
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  damage: number;
  pierce: number;
  age: number;
  maxAge: number;
  spinSpeed: number;
  hitIds: Set<number>;
  mesh: THREE.Object3D;
}

interface FlaskLob {
  startX: number;
  startZ: number;
  targetX: number;
  targetZ: number;
  progress: number;
  damage: number;
  duration: number;
  radius: number;
  mesh: THREE.Mesh;
}

interface DoTZone {
  x: number;
  z: number;
  radius: number;
  dps: number;
  age: number;
  maxAge: number;
  tickTimer: number;
  kind: 'flask' | 'caltrop';
  mesh: THREE.Group;
}

interface LightningArc {
  line: THREE.Line;
  age: number;
}

interface SlashEffect {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
}

export class WeaponManager {
  private scene: THREE.Scene;
  private audio: AudioSystem;
  private projectiles: PlayerProjectile[] = [];
  private flasks: FlaskLob[] = [];
  private zones: DoTZone[] = [];
  private arcs: LightningArc[] = [];
  private slashes: SlashEffect[] = [];

  private orbitalTomeGroup = new THREE.Group();
  private scytheGroup = new THREE.Group();
  private aegisGroup = new THREE.Group();
  private saintCircleMesh: THREE.Mesh;

  private primaryCd = 0;
  private saintTick = 0;
  private secondaryCds: Record<SecondaryWeaponId, number> = {
    shurikens: 0,
    aegis: 0,
    holy_flask: 0,
    death_scythe: 0,
    storm_orb: 0,
    toxic_needles: 0,
    caltrops: 0,
    orbital_tome: 0,
  };
  private aegisCharges = 0;
  private aegisMaxCharges = 0;
  private aegisRegenTimer = 0;

  // Shared geometries & materials
  private shurikenGeo = new THREE.OctahedronGeometry(0.32, 0);
  private shurikenMat = new THREE.MeshStandardMaterial({
    color: 0xd0e6ff,
    emissive: 0x3b82f6,
    emissiveIntensity: 0.7,
    metalness: 0.9,
    roughness: 0.15,
  });
  private boltGeo = new THREE.ConeGeometry(0.18, 0.75, 6);
  private boltMat = new THREE.MeshStandardMaterial({
    color: 0x70c4ff,
    emissive: 0x3a9bff,
    emissiveIntensity: 1.4,
  });
  private needleMat = new THREE.MeshStandardMaterial({
    color: 0x7bff6b,
    emissive: 0x2ec420,
    emissiveIntensity: 1.3,
  });

  constructor(scene: THREE.Scene, audio: AudioSystem) {
    this.scene = scene;
    this.audio = audio;
    this.boltGeo.rotateX(Math.PI / 2);
    this.shurikenGeo.scale(1.25, 0.22, 1.25);

    this.saintCircleMesh = new THREE.Mesh(
      new THREE.RingGeometry(2.86, 3.2, 48),
      new THREE.MeshBasicMaterial({
        color: 0xf4cf6b,
        transparent: true,
        opacity: 0.36,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.saintCircleMesh.rotation.x = -Math.PI / 2;
    this.saintCircleMesh.position.y = 0.04;
    this.saintCircleMesh.visible = false;

    this.scene.add(this.orbitalTomeGroup, this.scytheGroup, this.aegisGroup, this.saintCircleMesh);
  }

  setCombatVisualsVisible(visible: boolean, showSaintCircle = false): void {
    this.orbitalTomeGroup.visible = visible;
    this.scytheGroup.visible = visible;
    this.aegisGroup.visible = visible;
    this.saintCircleMesh.visible = visible && showSaintCircle;
    for (const p of this.projectiles) p.mesh.visible = visible;
    for (const f of this.flasks) f.mesh.visible = visible;
    for (const z of this.zones) z.mesh.visible = visible;
    for (const a of this.arcs) a.line.visible = visible;
    for (const s of this.slashes) s.mesh.visible = visible;
  }

  getAegisState(): { charges: number; max: number } {
    return { charges: this.aegisCharges, max: this.aegisMaxCharges };
  }

  consumeAegisCharge(): boolean {
    if (this.aegisCharges > 0) {
      this.aegisCharges--;
      this.aegisRegenTimer = 9.0;
      return true;
    }
    return false;
  }

  getCooldownRatio(id: SecondaryWeaponId): number {
    const maxMap: Record<SecondaryWeaponId, number> = {
      shurikens: 1.4,
      aegis: 9.0,
      holy_flask: 2.6,
      death_scythe: 0.1,
      storm_orb: 2.2,
      toxic_needles: 1.1,
      caltrops: 2.0,
      orbital_tome: 0.1,
    };
    if (id === 'aegis') return this.aegisCharges > 0 ? 0 : Math.min(1, this.aegisRegenTimer / 9.0);
    return Math.max(0, Math.min(1, (this.secondaryCds[id] ?? 0) / maxMap[id]));
  }

  private createScytheMesh(): THREE.Group {
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 1.2, 6),
      new THREE.MeshStandardMaterial({ color: 0x554466, roughness: 0.5 })
    );
    shaft.rotation.z = Math.PI / 2;
    const blade = new THREE.Mesh(
      new THREE.TorusGeometry(0.45, 0.06, 6, 12, Math.PI * 0.85),
      new THREE.MeshStandardMaterial({
        color: 0xd99cff,
        emissive: 0x9933ff,
        emissiveIntensity: 0.9,
        metalness: 0.85,
        roughness: 0.2,
      })
    );
    blade.rotation.x = Math.PI / 2;
    blade.position.x = 0.5;
    g.add(shaft, blade);
    return g;
  }

  private syncOrbitMeshes(
    scytheCount: number,
    tomeCount: number,
    aegisMax: number
  ): void {
    while (this.scytheGroup.children.length < scytheCount) {
      this.scytheGroup.add(this.createScytheMesh());
    }
    while (this.scytheGroup.children.length > scytheCount) {
      this.scytheGroup.remove(this.scytheGroup.children[this.scytheGroup.children.length - 1]);
    }

    while (this.orbitalTomeGroup.children.length < tomeCount) {
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 10, 10),
        new THREE.MeshStandardMaterial({
          color: 0xff70c2,
          emissive: 0xd9268a,
          emissiveIntensity: 1.2,
          roughness: 0.2,
        })
      );
      this.orbitalTomeGroup.add(orb);
    }
    while (this.orbitalTomeGroup.children.length > tomeCount) {
      this.orbitalTomeGroup.remove(
        this.orbitalTomeGroup.children[this.orbitalTomeGroup.children.length - 1]
      );
    }

    while (this.aegisGroup.children.length < aegisMax) {
      const plate = new THREE.Mesh(
        new THREE.BoxGeometry(0.6, 0.75, 0.08),
        new THREE.MeshStandardMaterial({
          color: 0x52d6ff,
          emissive: 0x1a96d9,
          emissiveIntensity: 0.85,
          transparent: true,
          opacity: 0.72,
        })
      );
      this.aegisGroup.add(plate);
    }
    while (this.aegisGroup.children.length > aegisMax) {
      this.aegisGroup.remove(this.aegisGroup.children[this.aegisGroup.children.length - 1]);
    }
  }

  private getEvolvedBonusMult(level: number, evolved: boolean): number {
    // Evolved weapons add +2% additive per level (after evolution)
    return evolved ? 1 + level * 0.02 + 0.35 : 1 + (level - 1) * 0.16;
  }

  update(
    dt: number,
    time: number,
    heroId: HeroId,
    playerX: number,
    playerZ: number,
    aimX: number,
    aimZ: number,
    manualFire: boolean,
    stats: ComputedPlayerStats,
    primaryLevel: number,
    primaryEvolved: boolean,
    secondaryLevels: Partial<Record<SecondaryWeaponId, number>>,
    secondaryEvolved: Partial<Record<SecondaryWeaponId, boolean>>,
    enemies: CombatEnemy[],
    enemyBullets: EnemyBullet[],
    obstacles: ArenaObstacle[],
    arenaRadius: number,
    onDamageEnemy: (enemy: CombatEnemy, rawDmg: number, knockX: number, knockZ: number) => void,
    onHeroAttackPulse: () => void,
    onHitObstacle?: (obs: ArenaObstacle) => void,
    walls: WallRect[] = []
  ): void {
    // 1. Primary Hero Weapon
    this.primaryCd -= dt * (manualFire ? 1.22 : 1.0);
    const primMult = this.getEvolvedBonusMult(primaryLevel, primaryEvolved);

    if (heroId === 'saint') {
      this.saintCircleMesh.visible = true;
      const radius = 3.2 + (primaryLevel - 1) * 0.42 + (primaryEvolved ? 1.4 : 0);
      this.saintCircleMesh.position.set(playerX, 0.05, playerZ);
      this.saintCircleMesh.scale.setScalar(radius / 3.2);
      this.saintCircleMesh.rotation.z = time * 1.2;

      this.saintTick -= dt;
      if (this.saintTick <= 0) {
        this.saintTick = 0.48 * stats.cooldownMult;
        const baseDmg = 18 * primMult * stats.damageMult;
        for (let i = 0; i < enemies.length; i++) {
          const e = enemies[i];
          const dx = e.x - playerX;
          const dz = e.z - playerZ;
          if (dx * dx + dz * dz <= (radius + e.radius) * (radius + e.radius)) {
            onDamageEnemy(e, baseDmg, dx * 0.25, dz * 0.25);
          }
        }
        if (manualFire) onHeroAttackPulse();
      }
    } else {
      this.saintCircleMesh.visible = false;
      if (this.primaryCd <= 0) {
        if (heroId === 'paladin') {
          this.primaryCd = 0.92 * stats.cooldownMult;
          const slashRadius = 3.1 + (primaryEvolved ? 1.1 : 0);
          const dmg = 34 * primMult * stats.damageMult;
          const baseAng = Math.atan2(aimZ, aimX);
          this.spawnSlashArc(playerX, playerZ, baseAng, slashRadius, primaryEvolved ? 0xffb347 : 0xffe082);
          this.audio.playSlash();
          onHeroAttackPulse();

          for (let i = 0; i < enemies.length; i++) {
            const e = enemies[i];
            const dx = e.x - playerX;
            const dz = e.z - playerZ;
            const d = Math.hypot(dx, dz);
            if (d <= slashRadius + e.radius) {
              const dot = (dx / (d || 1)) * aimX + (dz / (d || 1)) * aimZ;
              if (dot > -0.15 || primaryEvolved) {
                onDamageEnemy(e, dmg, (dx / (d || 1)) * 2.4, (dz / (d || 1)) * 2.4);
              }
            }
          }
          if (onHitObstacle) {
            for (let i = 0; i < obstacles.length; i++) {
              const obs = obstacles[i];
              if (obs.destroyed) continue;
              const dx = obs.x - playerX;
              const dz = obs.z - playerZ;
              const d = Math.hypot(dx, dz);
              if (d <= slashRadius + obs.radius) {
                const dot = (dx / (d || 1)) * aimX + (dz / (d || 1)) * aimZ;
                if (dot > -0.1 || primaryEvolved) {
                  onHitObstacle(obs);
                }
              }
            }
          }
        } else {
          // Astrologer piercing astral bolts
          this.primaryCd = 0.72 * stats.cooldownMult;
          const boltCount = 1 + stats.extraCount + (primaryEvolved ? 2 : 0);
          const dmg = 26 * primMult * stats.damageMult;
          const baseAng = Math.atan2(aimZ, aimX);
          this.audio.playShoot(620);
          onHeroAttackPulse();

          for (let b = 0; b < boltCount; b++) {
            const spread = (b - (boltCount - 1) / 2) * 0.16;
            const ang = baseAng + spread;
            this.spawnProjectile(
              playerX,
              playerZ,
              Math.cos(ang) * 20 * stats.projectileSpeedMult,
              Math.sin(ang) * 20 * stats.projectileSpeedMult,
              0.38,
              dmg,
              primaryEvolved ? 99 : 4,
              1.6,
              0,
              new THREE.Mesh(this.boltGeo, this.boltMat)
            );
          }
        }
      }
    }

    // 2. Sync orbital meshes (Scythe, Tome, Aegis)
    const scytheLvl = secondaryLevels.death_scythe ?? 0;
    const tomeLvl = secondaryLevels.orbital_tome ?? 0;
    const aegisLvl = secondaryLevels.aegis ?? 0;

    const scytheCount = scytheLvl > 0 ? Math.min(6, 1 + Math.floor(scytheLvl / 2) + stats.extraCount) : 0;
    const tomeCount = tomeLvl > 0 ? Math.min(8, 3 + Math.floor(tomeLvl / 2) + stats.extraCount) : 0;
    const nextAegisMax = aegisLvl > 0 ? 1 + Math.floor(aegisLvl / 3) + stats.extraCount : 0;
    if (nextAegisMax > this.aegisMaxCharges) {
      this.aegisCharges += nextAegisMax - this.aegisMaxCharges;
    }
    this.aegisMaxCharges = nextAegisMax;

    this.syncOrbitMeshes(scytheCount, tomeCount, this.aegisMaxCharges);

    // Aegis recharge & visual
    if (this.aegisMaxCharges > 0) {
      if (this.aegisCharges < this.aegisMaxCharges) {
        this.aegisRegenTimer -= dt * (1 / stats.cooldownMult);
        if (this.aegisRegenTimer <= 0) {
          this.aegisCharges++;
          this.aegisRegenTimer = Math.max(4.5, 9.5 - aegisLvl * 0.5);
        }
      }
      this.aegisGroup.position.set(playerX, 1.05, playerZ);
      this.aegisGroup.rotation.y = time * 2.1;
      for (let i = 0; i < this.aegisGroup.children.length; i++) {
        const ch = this.aegisGroup.children[i];
        ch.visible = i < this.aegisCharges;
        const ang = (i * Math.PI * 2) / Math.max(1, this.aegisMaxCharges);
        ch.position.set(Math.cos(ang) * 1.15, 0, Math.sin(ang) * 1.15);
        ch.rotation.y = -ang + Math.PI / 2;
      }
    }

    // Death Guard Scythe orbit & collision
    if (scytheCount > 0) {
      this.scytheGroup.position.set(playerX, 0.95, playerZ);
      this.scytheGroup.rotation.y = time * 4.4;
      const orbitR = 2.9;
      const scytheDmg =
        16 * this.getEvolvedBonusMult(scytheLvl, !!secondaryEvolved.death_scythe) * stats.damageMult * dt * 5;
      for (let i = 0; i < scytheCount; i++) {
        const ang = (i * Math.PI * 2) / scytheCount + this.scytheGroup.rotation.y;
        const localAng = (i * Math.PI * 2) / scytheCount;
        const m = this.scytheGroup.children[i];
        m.position.set(Math.cos(localAng) * orbitR, 0, Math.sin(localAng) * orbitR);
        m.rotation.y = -localAng;

        const wx = playerX + Math.cos(ang) * orbitR;
        const wz = playerZ + Math.sin(ang) * orbitR;
        for (let eIdx = 0; eIdx < enemies.length; eIdx++) {
          const e = enemies[eIdx];
          if (Math.hypot(e.x - wx, e.z - wz) < e.radius + 0.85) {
            onDamageEnemy(e, scytheDmg, 0, 0);
          }
        }
      }
    }

    // Orbital Tome spheres + BULLET CANCELLATION
    if (tomeCount > 0) {
      this.orbitalTomeGroup.position.set(playerX, 1.0, playerZ);
      this.orbitalTomeGroup.rotation.y = -time * 3.1;
      const tomeR = 2.15;
      for (let i = 0; i < tomeCount; i++) {
        const localAng = (i * Math.PI * 2) / tomeCount;
        const ang = localAng + this.orbitalTomeGroup.rotation.y;
        const orb = this.orbitalTomeGroup.children[i];
        orb.position.set(Math.cos(localAng) * tomeR, 0, Math.sin(localAng) * tomeR);

        const wx = playerX + Math.cos(ang) * tomeR;
        const wz = playerZ + Math.sin(ang) * tomeR;
        // Cancel incoming enemy bullets!
        for (let bIdx = enemyBullets.length - 1; bIdx >= 0; bIdx--) {
          const b = enemyBullets[bIdx];
          if (b.isRollingLog) continue;
          if (Math.hypot(b.x - wx, b.z - wz) < b.radius + 0.52) {
            this.scene.remove(b.mesh);
            enemyBullets.splice(bIdx, 1);
          }
        }
      }
    }

    // 3. Cooldown-based Secondary Weapons
    // Shurikens
    const shurLvl = secondaryLevels.shurikens ?? 0;
    if (shurLvl > 0) {
      this.secondaryCds.shurikens -= dt;
      if (this.secondaryCds.shurikens <= 0) {
        this.secondaryCds.shurikens = 1.35 * stats.cooldownMult;
        const count = 2 + Math.floor(shurLvl / 2) + stats.extraCount;
        const dmg = 18 * this.getEvolvedBonusMult(shurLvl, !!secondaryEvolved.shurikens) * stats.damageMult;
        this.audio.playShoot(740);
        for (let i = 0; i < count; i++) {
          const ang = time * 1.4 + (i * Math.PI * 2) / count;
          this.spawnProjectile(
            playerX,
            playerZ,
            Math.cos(ang) * 16 * stats.projectileSpeedMult,
            Math.sin(ang) * 16 * stats.projectileSpeedMult,
            0.42,
            dmg,
            5 + shurLvl,
            2.1,
            12,
            new THREE.Mesh(this.shurikenGeo, this.shurikenMat)
          );
        }
      }
    }

    // Holy Flask
    const flaskLvl = secondaryLevels.holy_flask ?? 0;
    if (flaskLvl > 0) {
      this.secondaryCds.holy_flask -= dt;
      if (this.secondaryCds.holy_flask <= 0 && enemies.length > 0) {
        this.secondaryCds.holy_flask = 2.5 * stats.cooldownMult;
        const count = 1 + (flaskLvl >= 5 ? 1 : 0) + stats.extraCount;
        const dmg = 14 * this.getEvolvedBonusMult(flaskLvl, !!secondaryEvolved.holy_flask) * stats.damageMult;
        for (let i = 0; i < count; i++) {
          const target = enemies[Math.floor(Math.random() * enemies.length)];
          const flaskMesh = new THREE.Mesh(
            new THREE.SphereGeometry(0.26, 8, 8),
            new THREE.MeshStandardMaterial({
              color: 0xffe066,
              emissive: 0xffaa00,
              emissiveIntensity: 1.3,
            })
          );
          flaskMesh.position.set(playerX, 1.0, playerZ);
          this.scene.add(flaskMesh);
          this.flasks.push({
            startX: playerX,
            startZ: playerZ,
            targetX: target.x,
            targetZ: target.z,
            progress: 0,
            damage: dmg,
            duration: (2.8 + flaskLvl * 0.25) * stats.durationMult,
            radius: 2.3 + flaskLvl * 0.16,
            mesh: flaskMesh,
          });
        }
      }
    }

    // Storm Orb (Chain Lightning)
    const stormLvl = secondaryLevels.storm_orb ?? 0;
    if (stormLvl > 0) {
      this.secondaryCds.storm_orb -= dt;
      if (this.secondaryCds.storm_orb <= 0 && enemies.length > 0) {
        this.secondaryCds.storm_orb = 2.1 * stats.cooldownMult;
        const chains = 2 + Math.floor(stormLvl / 2) + stats.extraCount;
        const dmg = 28 * this.getEvolvedBonusMult(stormLvl, !!secondaryEvolved.storm_orb) * stats.damageMult;
        // Pick closest enemy
        let best: CombatEnemy | null = null;
        let bestD = Infinity;
        for (const e of enemies) {
          const d = Math.hypot(e.x - playerX, e.z - playerZ);
          if (d < 18 && d < bestD) {
            bestD = d;
            best = e;
          }
        }
        if (best) {
          this.audio.playShoot(980);
          let prevX = playerX;
          let prevZ = playerZ;
          const visited = new Set<number>();
          let cur: CombatEnemy | null = best;
          for (let c = 0; c < chains && cur; c++) {
            visited.add(cur.id);
            this.spawnLightningArc(prevX, prevZ, cur.x, cur.z);
            onDamageEnemy(cur, dmg, 0, 0);
            prevX = cur.x;
            prevZ = cur.z;
            let next: CombatEnemy | null = null;
            let nextD = 9.5;
            for (const cand of enemies) {
              if (visited.has(cand.id)) continue;
              const d = Math.hypot(cand.x - prevX, cand.z - prevZ);
              if (d < nextD) {
                nextD = d;
                next = cand;
              }
            }
            cur = next;
          }
        }
      }
    }

    // Toxic Needles (targets highest HP enemy)
    const needleLvl = secondaryLevels.toxic_needles ?? 0;
    if (needleLvl > 0) {
      this.secondaryCds.toxic_needles -= dt;
      if (this.secondaryCds.toxic_needles <= 0 && enemies.length > 0) {
        this.secondaryCds.toxic_needles = 1.05 * stats.cooldownMult;
        let toughest = enemies[0];
        for (const e of enemies) {
          if (e.hp > toughest.hp) toughest = e;
        }
        const count = 1 + Math.floor(needleLvl / 3) + stats.extraCount;
        const dmg = 22 * this.getEvolvedBonusMult(needleLvl, !!secondaryEvolved.toxic_needles) * stats.damageMult;
        const baseAng = Math.atan2(toughest.z - playerZ, toughest.x - playerX);
        this.audio.playShoot(860);
        for (let i = 0; i < count; i++) {
          const ang = baseAng + (i - (count - 1) / 2) * 0.1;
          this.spawnProjectile(
            playerX,
            playerZ,
            Math.cos(ang) * 24 * stats.projectileSpeedMult,
            Math.sin(ang) * 24 * stats.projectileSpeedMult,
            0.25,
            dmg,
            1,
            1.4,
            0,
            new THREE.Mesh(this.boltGeo, this.needleMat)
          );
        }
      }
    }

    // Caltrops (dropped behind player)
    const caltLvl = secondaryLevels.caltrops ?? 0;
    if (caltLvl > 0) {
      this.secondaryCds.caltrops -= dt;
      if (this.secondaryCds.caltrops <= 0) {
        this.secondaryCds.caltrops = 1.9 * stats.cooldownMult;
        const dmg = 11 * this.getEvolvedBonusMult(caltLvl, !!secondaryEvolved.caltrops) * stats.damageMult;
        this.spawnDoTZone(
          playerX - aimX * 1.4,
          playerZ - aimZ * 1.4,
          1.7 + caltLvl * 0.12,
          dmg,
          (4.5 + caltLvl * 0.4) * stats.durationMult,
          'caltrop'
        );
      }
    }

    // 4. Update active projectiles (with solid obstacle collision!)
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, 0.85, p.z);
      if (p.spinSpeed !== 0) {
        p.mesh.rotation.y += p.spinSpeed * dt;
      } else {
        p.mesh.rotation.y = Math.atan2(p.vx, p.vz);
      }

      // Solid wall or obstacle collision check
      if (walls.length > 0 && checkProjectileWallHit(p.x, p.z, p.radius, walls)) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }
      const hitObs = checkProjectileObstacleHit(p.x, p.z, p.radius, obstacles);
      if (hitObs) {
        onHitObstacle?.(hitObs);
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }
      if (onHitObstacle) {
        let hitDestructible = false;
        for (let oi = 0; oi < obstacles.length; oi++) {
          const obs = obstacles[oi];
          if (obs.destroyed || obs.blocksProjectiles) continue;
          if (obs.kind !== 'crate' && obs.kind !== 'pumpkin' && obs.kind !== 'brazier' && obs.kind !== 'barrel') continue;
          const odx = p.x - obs.x;
          const odz = p.z - obs.z;
          const minR = p.radius + obs.radius;
          if (odx * odx + odz * odz <= minR * minR) {
            onHitObstacle(obs);
            hitDestructible = true;
            break;
          }
        }
        if (hitDestructible) {
          this.scene.remove(p.mesh);
          this.projectiles.splice(i, 1);
          continue;
        }
      }
      const pdx = p.x - playerX;
      const pdz = p.z - playerZ;
      if (
        p.age >= p.maxAge ||
        pdx * pdx + pdz * pdz > 52 * 52
      ) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }

      // Enemy hit check
      for (let eIdx = 0; eIdx < enemies.length; eIdx++) {
        const e = enemies[eIdx];
        if (p.hitIds.has(e.id)) continue;
        const dx = e.x - p.x;
        const dz = e.z - p.z;
        const minR = e.radius + p.radius;
        if (dx * dx + dz * dz <= minR * minR) {
          p.hitIds.add(e.id);
          p.pierce--;
          onDamageEnemy(e, p.damage, (p.vx / 20) * 0.9, (p.vz / 20) * 0.9);
          if (p.pierce <= 0) {
            this.scene.remove(p.mesh);
            this.projectiles.splice(i, 1);
            break;
          }
        }
      }
    }

    // 5. Update lobbed Holy Flasks
    for (let i = this.flasks.length - 1; i >= 0; i--) {
      const f = this.flasks[i];
      f.progress += dt * 1.9;
      if (f.progress >= 1) {
        this.scene.remove(f.mesh);
        this.spawnDoTZone(f.targetX, f.targetZ, f.radius, f.damage, f.duration, 'flask');
        this.flasks.splice(i, 1);
      } else {
        const t = f.progress;
        const x = THREE.MathUtils.lerp(f.startX, f.targetX, t);
        const z = THREE.MathUtils.lerp(f.startZ, f.targetZ, t);
        const y = 0.8 + Math.sin(t * Math.PI) * 3.8;
        f.mesh.position.set(x, y, z);
      }
    }

    // 6. Update DoT zones (Holy Flask & Caltrops)
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.age += dt;
      z.tickTimer -= dt;
      if (z.age >= z.maxAge) {
        this.scene.remove(z.mesh);
        this.zones.splice(i, 1);
        continue;
      }
      if (z.tickTimer <= 0) {
        z.tickTimer = 0.45;
        for (const e of enemies) {
          if (Math.hypot(e.x - z.x, e.z - z.z) <= z.radius + e.radius) {
            onDamageEnemy(e, z.dps, 0, 0);
            if (z.kind === 'caltrop') {
              e.slowTimer = 1.2;
              e.bleedTimer = 2.0;
              e.bleedDps = z.dps * 0.65;
            }
          }
        }
      }
    }

    // 7. Fade lightning arcs & slash arcs
    for (let i = this.arcs.length - 1; i >= 0; i--) {
      this.arcs[i].age += dt;
      if (this.arcs[i].age >= 0.16) {
        this.scene.remove(this.arcs[i].line);
        this.arcs[i].line.geometry.dispose();
        this.arcs.splice(i, 1);
      }
    }
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      s.age += dt;
      const t = s.age / s.maxAge;
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.72 * (1 - t));
      s.mesh.scale.setScalar(1 + t * 0.25);
      if (s.age >= s.maxAge) {
        this.scene.remove(s.mesh);
        s.mesh.geometry.dispose();
        (s.mesh.material as THREE.Material).dispose();
        this.slashes.splice(i, 1);
      }
    }
  }

  private spawnProjectile(
    x: number,
    z: number,
    vx: number,
    vz: number,
    radius: number,
    damage: number,
    pierce: number,
    maxAge: number,
    spinSpeed: number,
    mesh: THREE.Object3D
  ): void {
    mesh.position.set(x, 0.85, z);
    this.scene.add(mesh);
    this.projectiles.push({
      x,
      z,
      vx,
      vz,
      radius,
      damage,
      pierce,
      age: 0,
      maxAge,
      spinSpeed,
      hitIds: new Set(),
      mesh,
    });
  }

  private spawnDoTZone(
    x: number,
    z: number,
    radius: number,
    dps: number,
    maxAge: number,
    kind: 'flask' | 'caltrop'
  ): void {
    const g = new THREE.Group();
    g.position.set(x, 0.03, z);
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 20),
      new THREE.MeshBasicMaterial({
        color: kind === 'flask' ? 0xffbb33 : 0xb57a45,
        transparent: true,
        opacity: kind === 'flask' ? 0.32 : 0.2,
        depthWrite: false,
      })
    );
    disc.rotation.x = -Math.PI / 2;
    g.add(disc);
    if (kind === 'caltrop') {
      for (let i = 0; i < 6; i++) {
        const spike = new THREE.Mesh(
          new THREE.TetrahedronGeometry(0.18, 0),
          new THREE.MeshStandardMaterial({ color: 0x9aa4b2, metalness: 0.8, roughness: 0.3 })
        );
        const a = (i * Math.PI * 2) / 6;
        spike.position.set(Math.cos(a) * radius * 0.55, 0.14, Math.sin(a) * radius * 0.55);
        g.add(spike);
      }
    }
    this.scene.add(g);
    this.zones.push({ x, z, radius, dps, age: 0, maxAge, tickTimer: 0, kind, mesh: g });
  }

  private spawnLightningArc(x1: number, z1: number, x2: number, z2: number): void {
    const pts: THREE.Vector3[] = [];
    const steps = 5;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const jx = i === 0 || i === steps ? 0 : (Math.random() - 0.5) * 0.8;
      const jz = i === 0 || i === steps ? 0 : (Math.random() - 0.5) * 0.8;
      pts.push(new THREE.Vector3(THREE.MathUtils.lerp(x1, x2, t) + jx, 1.0, THREE.MathUtils.lerp(z1, z2, t) + jz));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x80e8ff }));
    this.scene.add(line);
    this.arcs.push({ line, age: 0 });
  }

  private spawnSlashArc(x: number, z: number, angle: number, radius: number, color: number): void {
    const geo = new THREE.RingGeometry(radius * 0.45, radius, 18, 1, -Math.PI * 0.55, Math.PI * 1.1);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = -angle;
    mesh.position.set(x, 0.75, z);
    this.scene.add(mesh);
    this.slashes.push({ mesh, age: 0, maxAge: 0.22 });
  }

  rollCritAndDamage(raw: number, stats: ComputedPlayerStats) {
    return rollDamage(raw, stats.critChance, stats.critMult);
  }

  clear(): void {
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    this.projectiles.length = 0;
    for (const f of this.flasks) this.scene.remove(f.mesh);
    this.flasks.length = 0;
    for (const z of this.zones) this.scene.remove(z.mesh);
    this.zones.length = 0;
    for (const a of this.arcs) {
      this.scene.remove(a.line);
      a.line.geometry.dispose();
    }
    this.arcs.length = 0;
    for (const s of this.slashes) {
      this.scene.remove(s.mesh);
      s.mesh.geometry.dispose();
    }
    this.slashes.length = 0;
    this.syncOrbitMeshes(0, 0, 0);
    this.saintCircleMesh.visible = false;
    this.aegisCharges = 0;
    this.aegisMaxCharges = 0;
  }

  dispose(): void {
    this.clear();
    this.scene.remove(this.orbitalTomeGroup, this.scytheGroup, this.aegisGroup, this.saintCircleMesh);
    this.shurikenGeo.dispose();
    this.shurikenMat.dispose();
    this.boltGeo.dispose();
    this.boltMat.dispose();
    this.needleMat.dispose();
  }
}
