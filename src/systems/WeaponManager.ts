import * as THREE from 'three';
import type {
  ArenaObstacle,
  EnemyType,
  HeroId,
  SecondaryWeaponId,
  UniversalWeaponId,
  WallRect,
} from '../core/types';
import type { ComputedPlayerStats } from '../core/Stats';
import { rollDamage } from '../core/Stats';
import { checkProjectileObstacleHit, checkProjectileWallHit } from '../physics/CollisionSystem';
import type { SpatialGrid } from '../physics/SpatialGrid';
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
  stasisTimer?: number;
  omenTimer?: number;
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

type ProjectileVisualKind = 'bolt' | 'shuriken' | 'needle' | 'universal';

interface PlayerProjectile {
  active: boolean;
  kind: ProjectileVisualKind;
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  scale: number;
  colorHex: number;
  damage: number;
  pierce: number;
  age: number;
  maxAge: number;
  spinSpeed: number;
  spinAngle: number;
  hitIds: Set<number>;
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
  active: boolean;
  line: THREE.Line;
  posAttr: THREE.BufferAttribute;
  age: number;
}

interface SlashEffect {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  baseRadius: number;
  age: number;
  maxAge: number;
}

const MAX_PROJ_POOL = 220;
const MAX_ARC_POOL = 18;
const MAX_SLASH_POOL = 16;
const _dummy = new THREE.Object3D();
const _instColor = new THREE.Color();
const _queryBuf: CombatEnemy[] = [];
const _visitedStorm = new Set<number>();

export class WeaponManager {
  private scene: THREE.Scene;
  private audio: AudioSystem;
  private projPool: PlayerProjectile[] = [];
  private flasks: FlaskLob[] = [];
  private zones: DoTZone[] = [];
  private arcPool: LightningArc[] = [];
  private slashPool: SlashEffect[] = [];

  private orbitalTomeGroup = new THREE.Group();
  private scytheGroup = new THREE.Group();
  private aegisGroup = new THREE.Group();
  private saintCircleMesh: THREE.Mesh;

  // Instanced projectile renderers (zero per-projectile Mesh allocations)
  private boltInstanced: THREE.InstancedMesh;
  private shurikenInstanced: THREE.InstancedMesh;
  private needleInstanced: THREE.InstancedMesh;
  private universalInstanced: THREE.InstancedMesh;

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
  private needleGeo = new THREE.ConeGeometry(0.24, 1.1, 6);
  private needleMat = new THREE.MeshStandardMaterial({
    color: 0x8dff72,
    emissive: 0x35d628,
    emissiveIntensity: 1.45,
  });
  private universalGeo = new THREE.OctahedronGeometry(0.3, 0);
  private universalMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xd9b574,
    emissiveIntensity: 1.15,
    metalness: 0.55,
    roughness: 0.2,
  });
  private flaskGeo = new THREE.SphereGeometry(0.36, 12, 12);
  private flaskMat = new THREE.MeshStandardMaterial({
    color: 0xffe57f,
    emissive: 0xffaa18,
    emissiveIntensity: 1.45,
    metalness: 0.25,
    roughness: 0.18,
  });

  constructor(scene: THREE.Scene, audio: AudioSystem) {
    this.scene = scene;
    this.audio = audio;
    this.boltGeo.rotateX(Math.PI / 2);
    this.needleGeo.rotateX(Math.PI / 2);
    this.shurikenGeo.scale(1.25, 0.22, 1.25);
    this.universalGeo.scale(0.9, 0.35, 1.65);

    this.boltInstanced = new THREE.InstancedMesh(this.boltGeo, this.boltMat, MAX_PROJ_POOL);
    this.boltInstanced.frustumCulled = false;
    this.boltInstanced.count = 0;

    this.shurikenInstanced = new THREE.InstancedMesh(this.shurikenGeo, this.shurikenMat, MAX_PROJ_POOL);
    this.shurikenInstanced.frustumCulled = false;
    this.shurikenInstanced.count = 0;

    this.needleInstanced = new THREE.InstancedMesh(this.needleGeo, this.needleMat, MAX_PROJ_POOL);
    this.needleInstanced.frustumCulled = false;
    this.needleInstanced.count = 0;

    this.universalInstanced = new THREE.InstancedMesh(this.universalGeo, this.universalMat, MAX_PROJ_POOL);
    this.universalInstanced.frustumCulled = false;
    this.universalInstanced.count = 0;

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

    this.scene.add(
      this.orbitalTomeGroup,
      this.scytheGroup,
      this.aegisGroup,
      this.saintCircleMesh,
      this.boltInstanced,
      this.shurikenInstanced,
      this.needleInstanced,
      this.universalInstanced
    );

    // Pre-allocate projectile pool
    for (let i = 0; i < MAX_PROJ_POOL; i++) {
      this.projPool.push({
        active: false,
        kind: 'bolt',
        x: 0,
        z: 0,
        vx: 0,
        vz: 0,
        radius: 0.35,
        scale: 1,
        colorHex: 0xffffff,
        damage: 0,
        pierce: 1,
        age: 0,
        maxAge: 1,
        spinSpeed: 0,
        spinAngle: 0,
        hitIds: new Set<number>(),
      });
    }

    // Pre-allocate lightning arc pool
    const arcMat = new THREE.LineBasicMaterial({ color: 0x80e8ff });
    for (let i = 0; i < MAX_ARC_POOL; i++) {
      const positions = new Float32Array(6 * 3);
      const geo = new THREE.BufferGeometry();
      const attr = new THREE.BufferAttribute(positions, 3);
      geo.setAttribute('position', attr);
      const line = new THREE.Line(geo, arcMat);
      line.visible = false;
      line.frustumCulled = false;
      this.scene.add(line);
      this.arcPool.push({ active: false, line, posAttr: attr, age: 0 });
    }

    // Pre-allocate slash arc pool
    const slashGeo = new THREE.RingGeometry(0.45, 1.0, 22, 1, -Math.PI * 0.55, Math.PI * 1.1);
    for (let i = 0; i < MAX_SLASH_POOL; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffe082,
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(slashGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.scene.add(mesh);
      this.slashPool.push({ active: false, mesh, mat, baseRadius: 3.1, age: 0, maxAge: 0.22 });
    }
  }

  setCombatVisualsVisible(visible: boolean, showSaintCircle = false): void {
    this.orbitalTomeGroup.visible = visible;
    this.scytheGroup.visible = visible;
    this.aegisGroup.visible = visible;
    this.saintCircleMesh.visible = visible && showSaintCircle;
    this.boltInstanced.visible = visible;
    this.shurikenInstanced.visible = visible;
    this.needleInstanced.visible = visible;
    this.universalInstanced.visible = visible;
    for (const f of this.flasks) f.mesh.visible = visible;
    for (const z of this.zones) z.mesh.visible = visible;
    for (const a of this.arcPool) a.line.visible = visible && a.active;
    for (const s of this.slashPool) s.mesh.visible = visible && s.active;
  }

  getAegisState(): { charges: number; max: number } {
    return { charges: this.aegisCharges, max: this.aegisMaxCharges };
  }

  consumeAegisCharge(
    playerX?: number,
    playerZ?: number,
    enemies?: CombatEnemy[],
    onDamageEnemy?: (enemy: CombatEnemy, rawDmg: number, knockX: number, knockZ: number) => void,
    enemyGrid?: SpatialGrid<CombatEnemy>
  ): boolean {
    if (this.aegisCharges > 0) {
      this.aegisCharges--;
      this.aegisRegenTimer = 6.2;
      if (playerX !== undefined && playerZ !== undefined && enemies && onDamageEnemy) {
        this.spawnSlashArc(playerX, playerZ, 0, 4.4, 0x6ce0ff);
        this.spawnSlashArc(playerX, playerZ, Math.PI, 4.4, 0x6ce0ff);
        const cand = this.queryEnemies(playerX, playerZ, 5.2, enemies, enemyGrid);
        for (let i = 0; i < cand.length; i++) {
          const e = cand[i];
          const dx = e.x - playerX;
          const dz = e.z - playerZ;
          const d = Math.hypot(dx, dz) || 0.001;
          if (d <= 4.6 + e.radius) {
            onDamageEnemy(e, 48, (dx / d) * 4.5, (dz / d) * 4.5);
          }
        }
      }
      return true;
    }
    return false;
  }

  getCooldownRatio(id: SecondaryWeaponId): number {
    const maxMap: Record<SecondaryWeaponId, number> = {
      shurikens: 1.4,
      aegis: 6.2,
      holy_flask: 2.2,
      death_scythe: 0.1,
      storm_orb: 1.75,
      toxic_needles: 0.88,
      caltrops: 1.75,
      orbital_tome: 0.1,
    };
    if (id === 'aegis') return this.aegisCharges > 0 ? 0 : Math.min(1, this.aegisRegenTimer / 6.2);
    return Math.max(0, Math.min(1, (this.secondaryCds[id] ?? 0) / maxMap[id]));
  }

  private createScytheMesh(): THREE.Group {
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 1.45, 8),
      new THREE.MeshStandardMaterial({ color: 0x554466, roughness: 0.45, metalness: 0.5 })
    );
    shaft.rotation.z = Math.PI / 2;
    const blade = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.085, 8, 16, Math.PI * 0.92),
      new THREE.MeshStandardMaterial({
        color: 0xe3a8ff,
        emissive: 0xaa3dff,
        emissiveIntensity: 1.05,
        metalness: 0.85,
        roughness: 0.18,
      })
    );
    blade.rotation.x = Math.PI / 2;
    blade.position.x = 0.62;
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
      const tomeGrp = new THREE.Group();
      const cover = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.46, 0.12),
        new THREE.MeshStandardMaterial({
          color: 0x2c1b3d,
          emissive: 0xa21caf,
          emissiveIntensity: 0.65,
          roughness: 0.35,
          metalness: 0.45,
        })
      );
      const seal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.16, 0),
        new THREE.MeshStandardMaterial({
          color: 0xff80cc,
          emissive: 0xf43f96,
          emissiveIntensity: 1.35,
          roughness: 0.15,
        })
      );
      seal.position.z = 0.08;
      tomeGrp.add(cover, seal);
      this.orbitalTomeGroup.add(tomeGrp);
    }
    while (this.orbitalTomeGroup.children.length > tomeCount) {
      this.orbitalTomeGroup.remove(
        this.orbitalTomeGroup.children[this.orbitalTomeGroup.children.length - 1]
      );
    }

    while (this.aegisGroup.children.length < aegisMax) {
      const plate = new THREE.Mesh(
        new THREE.BoxGeometry(0.76, 0.92, 0.12),
        new THREE.MeshStandardMaterial({
          color: 0x62deff,
          emissive: 0x22a6e8,
          emissiveIntensity: 1.0,
          transparent: true,
          opacity: 0.78,
        })
      );
      this.aegisGroup.add(plate);
    }
    while (this.aegisGroup.children.length > aegisMax) {
      this.aegisGroup.remove(this.aegisGroup.children[this.aegisGroup.children.length - 1]);
    }
  }

  private getEvolvedBonusMult(level: number, evolved: boolean): number {
    // Tiered scaling: Level * 1.15 power curve + qualitative tier-5/10 jumps + evolution spike
    const baseCurve = Math.pow(1.15, Math.max(0, level - 1));
    const tier5Jump = level >= 5 ? 1.18 : 1.0;
    const tier10Jump = level >= 10 ? 1.25 : 1.0;
    return baseCurve * tier5Jump * tier10Jump * (evolved ? 1.38 : 1.0);
  }

  private queryEnemies(
    x: number,
    z: number,
    radius: number,
    enemies: CombatEnemy[],
    grid?: SpatialGrid<CombatEnemy>
  ): CombatEnemy[] {
    if (grid) {
      return grid.queryRadius(x, z, radius, _queryBuf);
    }
    return enemies;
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
    _arenaRadius: number,
    onDamageEnemy: (enemy: CombatEnemy, rawDmg: number, knockX: number, knockZ: number) => void,
    onHeroAttackPulse: () => void,
    onHitObstacle?: (obs: ArenaObstacle) => void,
    walls: WallRect[] = [],
    enemyGrid?: SpatialGrid<CombatEnemy>,
    equippedUniversalWeapon: UniversalWeaponId | null = null,
    lowVfx = false
  ): void {
    const areaScale = stats.areaMult || 1;

    // 1. Primary Hero Weapon OR Equipped Universal Craftable Weapon
    this.primaryCd -= dt * (manualFire ? 1.22 : 1.0);
    const primMult = this.getEvolvedBonusMult(primaryLevel, primaryEvolved);

    if (equippedUniversalWeapon) {
      this.saintCircleMesh.visible = false;
      if (this.primaryCd <= 0) {
        this.fireUniversalWeapon(
          equippedUniversalWeapon,
          playerX,
          playerZ,
          aimX,
          aimZ,
          stats,
          primMult,
          primaryLevel,
          primaryEvolved,
          areaScale,
          enemies,
          obstacles,
          onDamageEnemy,
          onHeroAttackPulse,
          onHitObstacle,
          enemyGrid
        );
      }
    } else if (heroId === 'saint') {
      this.saintCircleMesh.visible = true;
      const radius = (3.2 + (primaryLevel - 1) * 0.42 + (primaryLevel >= 5 ? 0.65 : 0) + (primaryEvolved ? 1.4 : 0)) * areaScale;
      this.saintCircleMesh.position.set(playerX, 0.05, playerZ);
      this.saintCircleMesh.scale.setScalar(radius / 3.2);
      this.saintCircleMesh.rotation.z = time * 1.2;

      this.saintTick -= dt;
      if (this.saintTick <= 0) {
        this.saintTick = 0.48 * stats.cooldownMult;
        const baseDmg = 18 * primMult * stats.damageMult;
        const candidates = this.queryEnemies(playerX, playerZ, radius + 2.2, enemies, enemyGrid);
        for (let i = 0; i < candidates.length; i++) {
          const e = candidates[i];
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
          const slashRadius = (3.1 + (primaryLevel >= 5 ? 0.75 : 0) + (primaryEvolved ? 1.15 : 0)) * areaScale;
          const dmg = 34 * primMult * stats.damageMult;
          const baseAng = Math.atan2(aimZ, aimX);
          this.spawnSlashArc(playerX, playerZ, baseAng, slashRadius, primaryEvolved ? 0xffb347 : 0xffe082);
          this.audio.playSlash();
          onHeroAttackPulse();

          const candidates = this.queryEnemies(playerX, playerZ, slashRadius + 2.2, enemies, enemyGrid);
          for (let i = 0; i < candidates.length; i++) {
            const e = candidates[i];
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
          const boltCount = 1 + stats.extraCount + (primaryLevel >= 5 ? 1 : 0) + (primaryEvolved ? 2 : 0);
          const dmg = 26 * primMult * stats.damageMult;
          const baseAng = Math.atan2(aimZ, aimX);
          this.audio.playShoot(620);
          onHeroAttackPulse();

          for (let b = 0; b < boltCount; b++) {
            const spread = (b - (boltCount - 1) / 2) * 0.16;
            const ang = baseAng + spread;
            this.spawnProjectile(
              'bolt',
              playerX,
              playerZ,
              Math.cos(ang) * 20 * stats.projectileSpeedMult,
              Math.sin(ang) * 20 * stats.projectileSpeedMult,
              0.38 * areaScale,
              areaScale,
              primaryEvolved ? 0x99d9ff : 0x70c4ff,
              dmg,
              primaryEvolved ? 99 : 4 + (primaryLevel >= 5 ? 2 : 0),
              1.6,
              0
            );
          }
        }
      }
    }

    // 2. Sync orbital meshes (Scythe, Tome, Aegis)
    const scytheLvl = secondaryLevels.death_scythe ?? 0;
    const tomeLvl = secondaryLevels.orbital_tome ?? 0;
    const aegisLvl = secondaryLevels.aegis ?? 0;

    const scytheCount = scytheLvl > 0 ? Math.min(7, 1 + Math.floor(scytheLvl / 2) + (scytheLvl >= 5 ? 1 : 0) + stats.extraCount) : 0;
    const tomeCount = tomeLvl > 0 ? Math.min(8, 3 + Math.floor(tomeLvl / 2) + stats.extraCount) : 0;
    const nextAegisMax = aegisLvl > 0 ? 1 + Math.floor(aegisLvl / 3) + stats.extraCount : 0;
    if (nextAegisMax > this.aegisMaxCharges) {
      this.aegisCharges += nextAegisMax - this.aegisMaxCharges;
    }
    this.aegisMaxCharges = nextAegisMax;

    this.syncOrbitMeshes(scytheCount, tomeCount, this.aegisMaxCharges);

    if (this.aegisMaxCharges > 0) {
      if (this.aegisCharges < this.aegisMaxCharges) {
        this.aegisRegenTimer -= dt * (1 / stats.cooldownMult);
        if (this.aegisRegenTimer <= 0) {
          this.aegisCharges++;
          this.aegisRegenTimer = Math.max(3.2, 6.8 - aegisLvl * 0.45);
        }
      }
      this.aegisGroup.position.set(playerX, 1.05, playerZ);
      this.aegisGroup.rotation.y = time * 2.1;
      for (let i = 0; i < this.aegisGroup.children.length; i++) {
        const ch = this.aegisGroup.children[i];
        ch.visible = i < this.aegisCharges;
        const ang = (i * Math.PI * 2) / Math.max(1, this.aegisMaxCharges);
        ch.position.set(Math.cos(ang) * 1.25 * areaScale, 0, Math.sin(ang) * 1.25 * areaScale);
        ch.rotation.y = -ang + Math.PI / 2;
      }
    }

    if (scytheCount > 0) {
      this.scytheGroup.position.set(playerX, 0.95, playerZ);
      this.scytheGroup.rotation.y = time * 4.8;
      const orbitR = 3.25 * areaScale;
      const scytheDmg =
        28 * this.getEvolvedBonusMult(scytheLvl, !!secondaryEvolved.death_scythe) * stats.damageMult * dt * 5;
      for (let i = 0; i < scytheCount; i++) {
        const ang = (i * Math.PI * 2) / scytheCount + this.scytheGroup.rotation.y;
        const localAng = (i * Math.PI * 2) / scytheCount;
        const m = this.scytheGroup.children[i];
        m.position.set(Math.cos(localAng) * orbitR, 0, Math.sin(localAng) * orbitR);
        m.rotation.y = -localAng;
        m.scale.setScalar(areaScale * 1.15);

        const wx = playerX + Math.cos(ang) * orbitR;
        const wz = playerZ + Math.sin(ang) * orbitR;
        const hitR = 1.05 * areaScale;
        const cand = this.queryEnemies(wx, wz, hitR + 2.0, enemies, enemyGrid);
        for (let eIdx = 0; eIdx < cand.length; eIdx++) {
          const e = cand[eIdx];
          if (Math.hypot(e.x - wx, e.z - wz) < e.radius + hitR) {
            onDamageEnemy(e, scytheDmg, 0, 0);
            e.bleedTimer = Math.max(e.bleedTimer, 1.6);
            e.bleedDps = Math.max(e.bleedDps, scytheDmg * 1.4);
          }
        }
      }
    }

    if (tomeCount > 0) {
      this.orbitalTomeGroup.position.set(playerX, 1.05, playerZ);
      this.orbitalTomeGroup.rotation.y = -time * 3.4;
      const tomeR = 2.25 * areaScale;
      const tomeDmg =
        24 * this.getEvolvedBonusMult(tomeLvl, !!secondaryEvolved.orbital_tome) * stats.damageMult * dt * 4.5;
      for (let i = 0; i < tomeCount; i++) {
        const localAng = (i * Math.PI * 2) / tomeCount;
        const ang = localAng + this.orbitalTomeGroup.rotation.y;
        const orb = this.orbitalTomeGroup.children[i];
        orb.position.set(Math.cos(localAng) * tomeR, Math.sin(time * 3 + i) * 0.14, Math.sin(localAng) * tomeR);
        orb.rotation.y = -localAng + time * 1.2;

        const wx = playerX + Math.cos(ang) * tomeR;
        const wz = playerZ + Math.sin(ang) * tomeR;
        for (let bIdx = enemyBullets.length - 1; bIdx >= 0; bIdx--) {
          const b = enemyBullets[bIdx];
          if (b.isRollingLog) continue;
          if (Math.hypot(b.x - wx, b.z - wz) < b.radius + 0.72 * areaScale) {
            this.scene.remove(b.mesh);
            enemyBullets.splice(bIdx, 1);
          }
        }
        const cand = this.queryEnemies(wx, wz, 1.6 * areaScale, enemies, enemyGrid);
        for (let eIdx = 0; eIdx < cand.length; eIdx++) {
          const e = cand[eIdx];
          if (Math.hypot(e.x - wx, e.z - wz) < e.radius + 0.72 * areaScale) {
            onDamageEnemy(e, tomeDmg, 0, 0);
          }
        }
      }
    }

    // 3. Cooldown-based Secondary Weapons
    const shurLvl = secondaryLevels.shurikens ?? 0;
    if (shurLvl > 0) {
      this.secondaryCds.shurikens -= dt;
      if (this.secondaryCds.shurikens <= 0) {
        this.secondaryCds.shurikens = 1.35 * stats.cooldownMult;
        const count = 2 + Math.floor(shurLvl / 2) + (shurLvl >= 5 ? 1 : 0) + stats.extraCount;
        const dmg = 18 * this.getEvolvedBonusMult(shurLvl, !!secondaryEvolved.shurikens) * stats.damageMult;
        this.audio.playShoot(740);
        for (let i = 0; i < count; i++) {
          const ang = time * 1.4 + (i * Math.PI * 2) / count;
          this.spawnProjectile(
            'shuriken',
            playerX,
            playerZ,
            Math.cos(ang) * 16 * stats.projectileSpeedMult,
            Math.sin(ang) * 16 * stats.projectileSpeedMult,
            0.42 * areaScale,
            areaScale,
            secondaryEvolved.shurikens ? 0x62f2ff : 0xd0e6ff,
            dmg,
            5 + shurLvl,
            2.1,
            12
          );
        }
      }
    }

    const flaskLvl = secondaryLevels.holy_flask ?? 0;
    if (flaskLvl > 0) {
      this.secondaryCds.holy_flask -= dt;
      if (this.secondaryCds.holy_flask <= 0 && enemies.length > 0) {
        this.secondaryCds.holy_flask = 2.1 * stats.cooldownMult;
        const count = 1 + (flaskLvl >= 4 ? 1 : 0) + stats.extraCount;
        const dmg = 26 * this.getEvolvedBonusMult(flaskLvl, !!secondaryEvolved.holy_flask) * stats.damageMult;
        const nearby = this.queryEnemies(playerX, playerZ, 22, enemies, enemyGrid);
        const targetPool = nearby.length > 0 ? nearby : enemies;
        for (let i = 0; i < count; i++) {
          const target = targetPool[(i * 3 + Math.floor(Math.random() * targetPool.length)) % targetPool.length];
          const flaskMesh = new THREE.Mesh(this.flaskGeo, this.flaskMat);
          flaskMesh.position.set(playerX, 1.0, playerZ);
          this.scene.add(flaskMesh);
          this.flasks.push({
            startX: playerX,
            startZ: playerZ,
            targetX: target.x,
            targetZ: target.z,
            progress: 0,
            damage: dmg,
            duration: (3.6 + flaskLvl * 0.3) * stats.durationMult,
            radius: (3.1 + flaskLvl * 0.24) * areaScale,
            mesh: flaskMesh,
          });
        }
      }
    }

    const stormLvl = secondaryLevels.storm_orb ?? 0;
    if (stormLvl > 0) {
      this.secondaryCds.storm_orb -= dt;
      if (this.secondaryCds.storm_orb <= 0 && enemies.length > 0) {
        this.secondaryCds.storm_orb = 1.75 * stats.cooldownMult;
        const chains = 3 + Math.floor(stormLvl / 2) + (stormLvl >= 5 ? 2 : 0) + stats.extraCount;
        const dmg = 44 * this.getEvolvedBonusMult(stormLvl, !!secondaryEvolved.storm_orb) * stats.damageMult;
        const searchList = this.queryEnemies(playerX, playerZ, 20.5, enemies, enemyGrid);
        let best: CombatEnemy | null = null;
        let bestD = Infinity;
        for (let i = 0; i < searchList.length; i++) {
          const e = searchList[i];
          const d = Math.hypot(e.x - playerX, e.z - playerZ);
          if (d < 20 && d < bestD) {
            bestD = d;
            best = e;
          }
        }
        if (best) {
          this.audio.playShoot(980);
          this.spawnSlashArc(best.x, best.z, 0, 2.4 * areaScale, 0x70e8ff);
          let prevX = playerX;
          let prevZ = playerZ;
          _visitedStorm.clear();
          let cur: CombatEnemy | null = best;
          for (let c = 0; c < chains && cur; c++) {
            _visitedStorm.add(cur.id);
            this.spawnLightningArc(prevX, prevZ, cur.x, cur.z);
            onDamageEnemy(cur, dmg, 0, 0);
            prevX = cur.x;
            prevZ = cur.z;
            let next: CombatEnemy | null = null;
            let nextD = 12.0 * areaScale;
            const chainCand = this.queryEnemies(prevX, prevZ, nextD + 1.5, enemies, enemyGrid);
            for (let j = 0; j < chainCand.length; j++) {
              const cand = chainCand[j];
              if (_visitedStorm.has(cand.id)) continue;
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

    const needleLvl = secondaryLevels.toxic_needles ?? 0;
    if (needleLvl > 0) {
      this.secondaryCds.toxic_needles -= dt;
      if (this.secondaryCds.toxic_needles <= 0 && enemies.length > 0) {
        this.secondaryCds.toxic_needles = 0.88 * stats.cooldownMult;
        let toughest = enemies[0];
        for (let i = 1; i < enemies.length; i++) {
          if (enemies[i].hp > toughest.hp) toughest = enemies[i];
        }
        const count = 2 + Math.floor(needleLvl / 2) + (needleLvl >= 5 ? 1 : 0) + stats.extraCount;
        const dmg = 34 * this.getEvolvedBonusMult(needleLvl, !!secondaryEvolved.toxic_needles) * stats.damageMult;
        const baseAng = Math.atan2(toughest.z - playerZ, toughest.x - playerX);
        this.audio.playShoot(860);
        for (let i = 0; i < count; i++) {
          const ang = baseAng + (i - (count - 1) / 2) * 0.11;
          this.spawnProjectile(
            'needle',
            playerX,
            playerZ,
            Math.cos(ang) * 28 * stats.projectileSpeedMult,
            Math.sin(ang) * 28 * stats.projectileSpeedMult,
            0.34 * areaScale,
            areaScale * 1.18,
            secondaryEvolved.toxic_needles ? 0xb4ff6e : 0x7bff6b,
            dmg,
            secondaryEvolved.toxic_needles ? 5 : 2,
            1.6,
            0
          );
        }
      }
    }

    const caltLvl = secondaryLevels.caltrops ?? 0;
    if (caltLvl > 0) {
      this.secondaryCds.caltrops -= dt;
      if (this.secondaryCds.caltrops <= 0) {
        this.secondaryCds.caltrops = 1.7 * stats.cooldownMult;
        const dmg = 22 * this.getEvolvedBonusMult(caltLvl, !!secondaryEvolved.caltrops) * stats.damageMult;
        const trapCount = 1 + (caltLvl >= 4 ? 1 : 0) + Math.min(1, stats.extraCount);
        for (let t = 0; t < trapCount; t++) {
          const offsetAngle = Math.atan2(aimZ, aimX) + Math.PI + (t - (trapCount - 1) / 2) * 0.9;
          this.spawnDoTZone(
            playerX + Math.cos(offsetAngle) * (1.4 + t * 0.9),
            playerZ + Math.sin(offsetAngle) * (1.4 + t * 0.9),
            (2.35 + caltLvl * 0.18) * areaScale,
            dmg,
            (5.8 + caltLvl * 0.5) * stats.durationMult,
            'caltrop'
          );
        }
      }
    }

    // 4. Update Instanced Projectile Pool (with SpatialGrid + Obstacle + Wall collision)
    let boltCount = 0;
    let shurCount = 0;
    let needleCount = 0;
    let univCount = 0;

    for (let i = 0; i < MAX_PROJ_POOL; i++) {
      const p = this.projPool[i];
      if (!p.active) continue;

      p.age += dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      if (p.spinSpeed !== 0) p.spinAngle += p.spinSpeed * dt;

      if (walls.length > 0 && checkProjectileWallHit(p.x, p.z, p.radius, walls)) {
        p.active = false;
        continue;
      }
      const hitObs = checkProjectileObstacleHit(p.x, p.z, p.radius, obstacles);
      if (hitObs) {
        onHitObstacle?.(hitObs);
        p.active = false;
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
          p.active = false;
          continue;
        }
      }

      const pdx = p.x - playerX;
      const pdz = p.z - playerZ;
      if (p.age >= p.maxAge || pdx * pdx + pdz * pdz > 52 * 52) {
        p.active = false;
        continue;
      }

      // Enemy hit check via SpatialGrid
      const hitCandidates = this.queryEnemies(p.x, p.z, p.radius + 2.2, enemies, enemyGrid);
      for (let eIdx = 0; eIdx < hitCandidates.length; eIdx++) {
        const e = hitCandidates[eIdx];
        if (p.hitIds.has(e.id)) continue;
        const dx = e.x - p.x;
        const dz = e.z - p.z;
        const minR = e.radius + p.radius;
        if (dx * dx + dz * dz <= minR * minR) {
          p.hitIds.add(e.id);
          p.pierce--;
          onDamageEnemy(e, p.damage, (p.vx / 20) * 0.9, (p.vz / 20) * 0.9);
          if (p.kind === 'needle') {
            e.bleedTimer = Math.max(e.bleedTimer, 2.8);
            e.bleedDps = Math.max(e.bleedDps, p.damage * 0.42);
            e.slowTimer = Math.max(e.slowTimer, 0.85);
          }
          if (p.pierce <= 0) {
            p.active = false;
            break;
          }
        }
      }

      if (!p.active) continue;

      _dummy.position.set(p.x, 0.85, p.z);
      _dummy.rotation.set(0, p.spinSpeed !== 0 ? p.spinAngle : Math.atan2(p.vx, p.vz), 0);
      _dummy.scale.setScalar(p.scale);
      _dummy.updateMatrix();
      _instColor.setHex(p.colorHex);

      if (p.kind === 'bolt') {
        this.boltInstanced.setMatrixAt(boltCount, _dummy.matrix);
        this.boltInstanced.setColorAt(boltCount, _instColor);
        boltCount++;
      } else if (p.kind === 'shuriken') {
        this.shurikenInstanced.setMatrixAt(shurCount, _dummy.matrix);
        this.shurikenInstanced.setColorAt(shurCount, _instColor);
        shurCount++;
      } else if (p.kind === 'needle') {
        this.needleInstanced.setMatrixAt(needleCount, _dummy.matrix);
        this.needleInstanced.setColorAt(needleCount, _instColor);
        needleCount++;
      } else {
        this.universalInstanced.setMatrixAt(univCount, _dummy.matrix);
        this.universalInstanced.setColorAt(univCount, _instColor);
        univCount++;
      }
    }

    this.boltInstanced.count = boltCount;
    this.boltInstanced.instanceMatrix.needsUpdate = true;
    if (this.boltInstanced.instanceColor) this.boltInstanced.instanceColor.needsUpdate = true;

    this.shurikenInstanced.count = shurCount;
    this.shurikenInstanced.instanceMatrix.needsUpdate = true;
    if (this.shurikenInstanced.instanceColor) this.shurikenInstanced.instanceColor.needsUpdate = true;

    this.needleInstanced.count = needleCount;
    this.needleInstanced.instanceMatrix.needsUpdate = true;
    if (this.needleInstanced.instanceColor) this.needleInstanced.instanceColor.needsUpdate = true;

    this.universalInstanced.count = univCount;
    this.universalInstanced.instanceMatrix.needsUpdate = true;
    if (this.universalInstanced.instanceColor) this.universalInstanced.instanceColor.needsUpdate = true;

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

    // 6. Update DoT zones (Holy Flask & Caltrops) via SpatialGrid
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
        z.tickTimer = z.kind === 'flask' ? 0.36 : 0.42;
        const cand = this.queryEnemies(z.x, z.z, z.radius + 2.0, enemies, enemyGrid);
        for (let k = 0; k < cand.length; k++) {
          const e = cand[k];
          if (Math.hypot(e.x - z.x, e.z - z.z) <= z.radius + e.radius) {
            onDamageEnemy(e, z.dps, 0, 0);
            if (z.kind === 'caltrop') {
              e.slowTimer = Math.max(e.slowTimer, 1.8);
              e.bleedTimer = Math.max(e.bleedTimer, 2.5);
              e.bleedDps = Math.max(e.bleedDps, z.dps * 0.95);
            }
          }
        }
      }
    }

    // 7. Fade pooled lightning arcs & slash arcs
    for (let i = 0; i < this.arcPool.length; i++) {
      const a = this.arcPool[i];
      if (!a.active) continue;
      a.age += dt;
      if (a.age >= (lowVfx ? 0.1 : 0.16)) {
        a.active = false;
        a.line.visible = false;
      }
    }
    for (let i = 0; i < this.slashPool.length; i++) {
      const s = this.slashPool[i];
      if (!s.active) continue;
      s.age += dt;
      const t = s.age / s.maxAge;
      s.mat.opacity = Math.max(0, 0.72 * (1 - t));
      s.mesh.scale.setScalar(s.baseRadius * (1 + t * 0.25));
      if (s.age >= s.maxAge) {
        s.active = false;
        s.mesh.visible = false;
      }
    }
  }

  private fireUniversalWeapon(
    id: UniversalWeaponId,
    playerX: number,
    playerZ: number,
    aimX: number,
    aimZ: number,
    stats: ComputedPlayerStats,
    primMult: number,
    primaryLevel: number,
    primaryEvolved: boolean,
    areaScale: number,
    enemies: CombatEnemy[],
    obstacles: ArenaObstacle[],
    onDamageEnemy: (enemy: CombatEnemy, rawDmg: number, knockX: number, knockZ: number) => void,
    onHeroAttackPulse: () => void,
    onHitObstacle?: (obs: ArenaObstacle) => void,
    enemyGrid?: SpatialGrid<CombatEnemy>
  ): void {
    const baseAng = Math.atan2(aimZ, aimX);
    onHeroAttackPulse();

    if (id === 'oath_halberd') {
      this.primaryCd = 0.85 * stats.cooldownMult;
      const radius = (3.7 + (primaryLevel >= 5 ? 0.65 : 0) + (primaryEvolved ? 1.1 : 0)) * areaScale;
      const dmg = 38 * primMult * stats.damageMult;
      this.spawnSlashArc(playerX, playerZ, baseAng, radius, 0xe8bc66);
      this.audio.playSlash();
      const cand = this.queryEnemies(playerX, playerZ, radius + 2.2, enemies, enemyGrid);
      for (let i = 0; i < cand.length; i++) {
        const e = cand[i];
        const dx = e.x - playerX;
        const dz = e.z - playerZ;
        const d = Math.hypot(dx, dz) || 0.001;
        if (d <= radius + e.radius) {
          const dot = (dx / d) * aimX + (dz / d) * aimZ;
          if (dot > -0.35 || primaryEvolved) {
            onDamageEnemy(e, dmg, (dx / d) * 3.0, (dz / d) * 3.0);
          }
        }
      }
    } else if (id === 'mire_trident') {
      this.primaryCd = 0.78 * stats.cooldownMult;
      const count = 3 + stats.extraCount + (primaryLevel >= 5 ? 1 : 0);
      const dmg = 32 * primMult * stats.damageMult;
      this.audio.playShoot(540);
      this.spawnSlashArc(playerX, playerZ, baseAng, 2.8 * areaScale, 0x5fd962);
      for (let b = 0; b < count; b++) {
        const ang = baseAng + (b - (count - 1) / 2) * 0.18;
        this.spawnProjectile(
          'universal',
          playerX,
          playerZ,
          Math.cos(ang) * 21 * stats.projectileSpeedMult,
          Math.sin(ang) * 21 * stats.projectileSpeedMult,
          0.44 * areaScale,
          areaScale * 1.15,
          0x5fd962,
          dmg,
          6,
          1.5,
          0
        );
      }
    } else if (id === 'grave_scythe') {
      this.primaryCd = 0.82 * stats.cooldownMult;
      const radius = (3.8 + (primaryLevel >= 5 ? 0.8 : 0)) * areaScale;
      const dmg = 36 * primMult * stats.damageMult;
      this.spawnSlashArc(playerX, playerZ, baseAng, radius, 0x7fd6b8);
      this.spawnSlashArc(playerX, playerZ, baseAng + Math.PI, radius * 0.9, 0x7fd6b8);
      this.audio.playSlash();
      const cand = this.queryEnemies(playerX, playerZ, radius + 2.2, enemies, enemyGrid);
      for (let i = 0; i < cand.length; i++) {
        const e = cand[i];
        const dx = e.x - playerX;
        const dz = e.z - playerZ;
        const d = Math.hypot(dx, dz) || 0.001;
        if (d <= radius + e.radius) {
          onDamageEnemy(e, dmg, (dx / d) * 2.2, (dz / d) * 2.2);
        }
      }
    } else if (id === 'ancestral_sunlance') {
      this.primaryCd = 0.65 * stats.cooldownMult;
      const count = 2 + stats.extraCount + (primaryLevel >= 5 ? 1 : 0) + (primaryEvolved ? 1 : 0);
      const dmg = 35 * primMult * stats.damageMult;
      this.audio.playShoot(720);
      for (let b = 0; b < count; b++) {
        const ang = baseAng + (b - (count - 1) / 2) * 0.11;
        this.spawnProjectile(
          'universal',
          playerX,
          playerZ,
          Math.cos(ang) * 26 * stats.projectileSpeedMult,
          Math.sin(ang) * 26 * stats.projectileSpeedMult,
          0.45 * areaScale,
          areaScale * 1.25,
          0xf4cf6b,
          dmg,
          99,
          1.6,
          0
        );
      }
    } else {
      // void_scepter
      this.primaryCd = 0.68 * stats.cooldownMult;
      const count = 3 + stats.extraCount + (primaryLevel >= 5 ? 2 : 0);
      const dmg = 40 * primMult * stats.damageMult;
      this.audio.playShoot(640);
      this.spawnSlashArc(playerX, playerZ, baseAng, 3.4 * areaScale, 0xe23b5a);
      for (let b = 0; b < count; b++) {
        const ang = baseAng + (b - (count - 1) / 2) * 0.22;
        this.spawnProjectile(
          'universal',
          playerX,
          playerZ,
          Math.cos(ang) * 20 * stats.projectileSpeedMult,
          Math.sin(ang) * 20 * stats.projectileSpeedMult,
          0.5 * areaScale,
          areaScale * 1.3,
          0xe23b5a,
          dmg,
          8,
          1.7,
          6
        );
      }
    }

    if (onHitObstacle) {
      const hitRad = 3.5 * areaScale;
      for (let i = 0; i < obstacles.length; i++) {
        const obs = obstacles[i];
        if (obs.destroyed) continue;
        const dx = obs.x - playerX;
        const dz = obs.z - playerZ;
        if (dx * dx + dz * dz <= (hitRad + obs.radius) * (hitRad + obs.radius)) {
          onHitObstacle(obs);
        }
      }
    }
  }

  private spawnProjectile(
    kind: ProjectileVisualKind,
    x: number,
    z: number,
    vx: number,
    vz: number,
    radius: number,
    scale: number,
    colorHex: number,
    damage: number,
    pierce: number,
    maxAge: number,
    spinSpeed: number
  ): void {
    for (let i = 0; i < MAX_PROJ_POOL; i++) {
      const slot = this.projPool[i];
      if (!slot.active) {
        slot.active = true;
        slot.kind = kind;
        slot.x = x;
        slot.z = z;
        slot.vx = vx;
        slot.vz = vz;
        slot.radius = radius;
        slot.scale = scale;
        slot.colorHex = colorHex;
        slot.damage = damage;
        slot.pierce = pierce;
        slot.age = 0;
        slot.maxAge = maxAge;
        slot.spinSpeed = spinSpeed;
        slot.spinAngle = 0;
        slot.hitIds.clear();
        return;
      }
    }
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
      new THREE.CircleGeometry(radius, 24),
      new THREE.MeshBasicMaterial({
        color: kind === 'flask' ? 0xffc642 : 0xb57a45,
        transparent: true,
        opacity: kind === 'flask' ? 0.36 : 0.24,
        depthWrite: false,
      })
    );
    disc.rotation.x = -Math.PI / 2;
    g.add(disc);
    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(Math.max(0.1, radius * 0.88), radius, 28),
      new THREE.MeshBasicMaterial({
        color: kind === 'flask' ? 0xffe488 : 0xe08f4f,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.01;
    g.add(outerRing);
    if (kind === 'caltrop') {
      for (let i = 0; i < 9; i++) {
        const spike = new THREE.Mesh(
          new THREE.TetrahedronGeometry(0.24, 0),
          new THREE.MeshStandardMaterial({
            color: 0xb7c2d0,
            emissive: 0x3b2616,
            emissiveIntensity: 0.35,
            metalness: 0.85,
            roughness: 0.25,
          })
        );
        const a = (i * Math.PI * 2) / 9;
        const r = i % 2 === 0 ? radius * 0.6 : radius * 0.32;
        spike.position.set(Math.cos(a) * r, 0.16, Math.sin(a) * r);
        g.add(spike);
      }
    }
    this.scene.add(g);
    this.zones.push({ x, z, radius, dps, age: 0, maxAge, tickTimer: 0, kind, mesh: g });
  }

  private spawnLightningArc(x1: number, z1: number, x2: number, z2: number): void {
    let slot: LightningArc | null = null;
    for (let i = 0; i < this.arcPool.length; i++) {
      if (!this.arcPool[i].active) {
        slot = this.arcPool[i];
        break;
      }
    }
    if (!slot) slot = this.arcPool[0];
    slot.active = true;
    slot.age = 0;
    const arr = slot.posAttr.array as Float32Array;
    const steps = 5;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const jx = i === 0 || i === steps ? 0 : (Math.random() - 0.5) * 0.8;
      const jz = i === 0 || i === steps ? 0 : (Math.random() - 0.5) * 0.8;
      arr[i * 3] = THREE.MathUtils.lerp(x1, x2, t) + jx;
      arr[i * 3 + 1] = 1.0;
      arr[i * 3 + 2] = THREE.MathUtils.lerp(z1, z2, t) + jz;
    }
    slot.posAttr.needsUpdate = true;
    slot.line.visible = true;
  }

  private spawnSlashArc(x: number, z: number, angle: number, radius: number, color: number): void {
    let slot: SlashEffect | null = null;
    for (let i = 0; i < this.slashPool.length; i++) {
      if (!this.slashPool[i].active) {
        slot = this.slashPool[i];
        break;
      }
    }
    if (!slot) slot = this.slashPool[0];
    slot.active = true;
    slot.age = 0;
    slot.baseRadius = radius;
    slot.mat.color.setHex(color);
    slot.mat.opacity = 0.75;
    slot.mesh.rotation.z = -angle;
    slot.mesh.position.set(x, 0.75, z);
    slot.mesh.scale.setScalar(radius);
    slot.mesh.visible = true;
  }

  rollCritAndDamage(raw: number, stats: ComputedPlayerStats) {
    return rollDamage(raw, stats.critChance, stats.critMult);
  }

  clear(): void {
    for (let i = 0; i < MAX_PROJ_POOL; i++) this.projPool[i].active = false;
    this.boltInstanced.count = 0;
    this.shurikenInstanced.count = 0;
    this.needleInstanced.count = 0;
    this.universalInstanced.count = 0;
    for (const f of this.flasks) this.scene.remove(f.mesh);
    this.flasks.length = 0;
    for (const z of this.zones) this.scene.remove(z.mesh);
    this.zones.length = 0;
    for (const a of this.arcPool) {
      a.active = false;
      a.line.visible = false;
    }
    for (const s of this.slashPool) {
      s.active = false;
      s.mesh.visible = false;
    }
    this.syncOrbitMeshes(0, 0, 0);
    this.saintCircleMesh.visible = false;
    this.aegisCharges = 0;
    this.aegisMaxCharges = 0;
  }

  dispose(): void {
    this.clear();
    this.scene.remove(
      this.orbitalTomeGroup,
      this.scytheGroup,
      this.aegisGroup,
      this.saintCircleMesh,
      this.boltInstanced,
      this.shurikenInstanced,
      this.needleInstanced,
      this.universalInstanced
    );
    for (const a of this.arcPool) {
      this.scene.remove(a.line);
      a.line.geometry.dispose();
    }
    for (const s of this.slashPool) {
      this.scene.remove(s.mesh);
      s.mat.dispose();
    }
    this.slashPool[0]?.mesh.geometry.dispose();
    this.shurikenGeo.dispose();
    this.shurikenMat.dispose();
    this.boltGeo.dispose();
    this.boltMat.dispose();
    this.needleGeo.dispose();
    this.needleMat.dispose();
    this.universalGeo.dispose();
    this.universalMat.dispose();
    this.flaskGeo.dispose();
    this.flaskMat.dispose();
  }
}
