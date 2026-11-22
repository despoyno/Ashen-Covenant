import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  ArenaObstacle,
  EnemyType,
  GamePhase,
  HeroId,
  HudSnapshot,
  PassiveId,
  SaveData,
  SecondaryWeaponId,
  UpgradeChoice,
} from '../core/types';
import { applyFlatArmor, computePlayerStats, HERO_DEFINITIONS, type ComputedPlayerStats } from '../core/Stats';
import { persistSave } from '../core/SaveManager';
import { createProceduralTextures, type ProceduralTexturePack } from '../models/Materials';
import { animateHeroRig, attachPaladinKatana, buildHeroRig, type HeroRig } from '../models/HeroModels';
import { animateEnemyRig, buildEnemyModel, type EnemyRig } from '../models/EnemyModels';
import {
  buildObstacleMesh,
  generateArenaObstacles,
  type AnimatedProp,
} from '../models/PropModels';
import { resolveActorCollisions, checkProjectileObstacleHit, reflectOffCircle } from '../physics/CollisionSystem';
import { SpatialGrid } from '../physics/SpatialGrid';
import { AudioSystem } from '../systems/AudioSystem';
import { InputManager } from '../systems/InputManager';
import { DamageNumbers } from '../systems/DamageNumbers';
import { DropManager } from '../systems/DropManager';
import { WeaponManager, type CombatEnemy, type EnemyBullet } from '../systems/WeaponManager';
import {
  getDifficultyDefinition,
  getZoneDebuffFactor,
  getZoneDefinition,
  isHalloweenActive,
} from '../systems/ZoneManager';
import { generateDraftChoices, SECONDARY_WEAPONS } from '../systems/UpgradeSystem';

interface ActiveEnemy extends CombatEnemy {
  vx: number;
  vz: number;
  speed: number;
  damage: number;
  isElite: boolean;
  isBoss: boolean;
  phase: number;
  maxPhases: number;
  attackTimer: number;
  actionState: 'chase' | 'windup' | 'strike' | 'spin' | 'point';
  actionTimer: number;
  comboLeft: number;
  patternIndex: number;
  group: THREE.Group;
  rig: EnemyRig;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  maxScale: number;
}

const _tmpQuery: ActiveEnemy[] = [];

export class GameEngine {
  private mountEl: HTMLDivElement;
  private damageContainer: HTMLDivElement;
  private renderer: THREE.WebGLRenderer;
  private isSoftwareGl: boolean;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTexturePack;
  private audio = new AudioSystem();
  private input = new InputManager();
  private damageNumbers: DamageNumbers;
  private dropManager: DropManager;
  private weaponManager: WeaponManager;
  private enemyGrid = new SpatialGrid<ActiveEnemy>(4.5);

  private save: SaveData;
  private onSnapshot: (snap: HudSnapshot) => void;

  private phase: GamePhase = 'HUB';
  private frameId = 0;
  private disposed = false;
  private lastTime = performance.now();
  private elapsedTotal = 0;
  private fps = 60;
  private snapshotTimer = 0;

  // Lighting & Arena
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private arenaGroup = new THREE.Group();
  private floorMesh!: THREE.Mesh;
  private perimeterGroup = new THREE.Group();
  private obstacles: ArenaObstacle[] = [];
  private animProps: AnimatedProp[] = [];
  private arenaRadius = 42;

  // Player state
  private heroRig!: HeroRig;
  private playerX = 0;
  private playerZ = 0;
  private playerFacingAngle = 0;
  private aimX = 0;
  private aimZ = 1;
  private attackPulse = 0;
  private hp = 180;
  private stats!: ComputedPlayerStats;
  private runTime = 0;
  private runLevel = 1;
  private xp = 0;
  private xpToNext = 25;
  private ultCharge = 0;
  private ultTimer = 0;
  private ultCutsceneTimer = 0;
  private kills = 0;
  private runGold = 0;
  private falseLivesRemaining = 0;
  private undeadState = false;
  private screenShake = 0;

  private primaryLevel = 1;
  private primaryEvolved = false;
  private secondaryLevels: Partial<Record<SecondaryWeaponId, number>> = {};
  private secondaryEvolved: Partial<Record<SecondaryWeaponId, boolean>> = {};
  private passiveLevels: Partial<Record<PassiveId, number>> = {};

  // Spawning & Boss state
  private nextEnemyId = 1;
  private enemies: ActiveEnemy[] = [];
  private enemyBullets: EnemyBullet[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private spawnTimer = 0;
  private miniBoss1Spawned = false;
  private miniBoss2Spawned = false;
  private finalBossTriggered = false;
  private sahurIntroTimer = 0;
  private plagueDoctorRef: ActiveEnemy | null = null;
  private sahurSkyDropY = 26;
  private activeBoss: ActiveEnemy | null = null;

  // Modals
  private draftChoices: UpgradeChoice[] = [];
  private chestReward: HudSnapshot['chestReward'] = null;
  private cutsceneTextKey: string | null = null;
  private debuffTimer = 0;

  constructor(
    mountEl: HTMLDivElement,
    damageContainer: HTMLDivElement,
    save: SaveData,
    onSnapshot: (snap: HudSnapshot) => void
  ) {
    this.mountEl = mountEl;
    this.damageContainer = damageContainer;
    this.save = save;
    this.onSnapshot = onSnapshot;
    this.audio.setVolume(save.soundVolume);

    // Software WebGL guard
    this.isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param) ?? '');
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      this.renderer = new THREE.WebGLRenderer({ antialias: false });
    }
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(mountEl.clientWidth || window.innerWidth, mountEl.clientHeight || window.innerHeight);

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());
    mountEl.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      48,
      (mountEl.clientWidth || window.innerWidth) / (mountEl.clientHeight || window.innerHeight),
      0.1,
      180
    );
    this.camera.position.set(0, 14, 15);
    this.camera.lookAt(0, 1, 0);

    // Mandatory studio environment map (safe fallback if float textures unavailable)
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();
    } catch {
      // ignore if environment map generation fails on restricted driver
    }

    // 3-point warm/cool lighting
    this.hemiLight = new THREE.HemisphereLight(0x8aa8d8, 0x261c18, 0.75);
    this.keyLight = new THREE.DirectionalLight(0xffe6c4, 1.85);
    this.keyLight.position.set(18, 28, 16);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    const d = 26;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;

    this.rimLight = new THREE.DirectionalLight(0x7098ff, 0.65);
    this.rimLight.position.set(-16, 12, -18);

    this.scene.add(this.hemiLight, this.keyLight, this.keyLight.target, this.rimLight);
    this.scene.add(this.arenaGroup);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.damageNumbers = new DamageNumbers(damageContainer);
    this.dropManager = new DropManager(
      this.scene,
      this.textures,
      isHalloweenActive(save.halloweenOverride)
    );
    this.weaponManager = new WeaponManager(this.scene, this.audio);

    this.rebuildArenaEnvironment();
    this.rebuildHeroMesh();
    this.recomputeStats(true);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    this.emitSnapshot();
    this.scheduleNextFrame();
  }

  private handleResize = () => {
    const w = this.mountEl.clientWidth || window.innerWidth;
    const h = this.mountEl.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  syncSave(newSave: SaveData): void {
    const heroChanged =
      newSave.selectedHero !== this.save.selectedHero ||
      newSave.selectedSkin !== this.save.selectedSkin;
    const zoneOrHwChanged =
      newSave.selectedZone !== this.save.selectedZone ||
      newSave.halloweenOverride !== this.save.halloweenOverride;

    this.save = newSave;
    this.audio.setVolume(newSave.soundVolume);
    this.dropManager.setHalloween(isHalloweenActive(newSave.halloweenOverride));

    if (this.phase === 'HUB') {
      if (zoneOrHwChanged) this.rebuildArenaEnvironment();
      if (heroChanged) this.rebuildHeroMesh();
      this.recomputeStats(true);
    }
    this.emitSnapshot();
  }

  private rebuildHeroMesh(): void {
    if (this.heroRig) {
      this.scene.remove(this.heroRig.root);
    }
    const isHw = isHalloweenActive(this.save.halloweenOverride);
    const skin = isHw ? 'halloween' : this.save.selectedSkin;
    this.heroRig = buildHeroRig(this.save.selectedHero, skin, this.textures);
    this.heroRig.root.position.set(this.playerX, 0, this.playerZ);
    this.scene.add(this.heroRig.root);
    if (this.primaryEvolved && this.save.selectedHero === 'paladin') {
      attachPaladinKatana(this.heroRig);
    }
  }

  private rebuildArenaEnvironment(): void {
    while (this.arenaGroup.children.length > 0) {
      this.arenaGroup.remove(this.arenaGroup.children[0]);
    }
    this.animProps.length = 0;

    const zone = getZoneDefinition(this.save.selectedZone);
    const isHw = isHalloweenActive(this.save.halloweenOverride);
    this.arenaRadius = zone.arenaRadius;

    const fogColor = isHw ? 0x24130b : zone.fogColor;
    const groundColor = isHw ? 0x211917 : zone.groundColor;
    const accentColor = isHw ? 0xff7b29 : zone.accentColor;

    this.scene.background = new THREE.Color(fogColor);
    this.scene.fog = new THREE.FogExp2(fogColor, isHw ? 0.015 : 0.012);

    // Extended outer terrain floor (no floating box in void)
    const floorMat = new THREE.MeshStandardMaterial({
      color: groundColor,
      map: this.textures.stoneFloor,
      roughness: 0.88,
      metalness: 0.08,
    });
    this.floorMesh = new THREE.Mesh(new THREE.CircleGeometry(this.arenaRadius + 55, 48), floorMat);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.receiveShadow = true;
    this.arenaGroup.add(this.floorMesh);

    // Glowing arena boundary ritual ring
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(this.arenaRadius - 0.35, this.arenaRadius + 0.15, 72),
      new THREE.MeshBasicMaterial({
        color: accentColor,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    this.arenaGroup.add(ring);

    // Outer perimeter gothic ruined arches & rocks outside playable radius
    this.perimeterGroup = new THREE.Group();
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x30323c,
      map: this.textures.carvedStone,
      roughness: 0.9,
      metalness: 0.05,
    });
    const wallSegments = 28;
    for (let i = 0; i < wallSegments; i++) {
      const ang = (i * Math.PI * 2) / wallSegments;
      const dist = this.arenaRadius + 2.2;
      const h = 3.2 + (i % 3) * 1.4;
      const block = new THREE.Mesh(new THREE.BoxGeometry(3.8, h, 2.2), wallMat);
      block.position.set(Math.cos(ang) * dist, h / 2, Math.sin(ang) * dist);
      block.rotation.y = -ang + Math.PI / 2;
      block.castShadow = true;
      block.receiveShadow = true;
      this.perimeterGroup.add(block);
    }
    this.arenaGroup.add(this.perimeterGroup);

    // Physical interactive obstacles inside the arena!
    this.obstacles = generateArenaObstacles(this.arenaRadius, isHw);
    for (const obs of this.obstacles) {
      const built = buildObstacleMesh(obs, this.textures, accentColor);
      this.arenaGroup.add(built.group);
      if (built.animProp) this.animProps.push(built.animProp);
    }
  }

  private recomputeStats(healFull = false): void {
    const prevMax = this.stats?.maxHp ?? 180;
    this.stats = computePlayerStats(this.save.selectedHero, this.save, this.passiveLevels);
    if (healFull) {
      this.hp = this.stats.maxHp;
    } else if (this.stats.maxHp > prevMax) {
      this.hp += this.stats.maxHp - prevMax;
    }
    this.falseLivesRemaining = Math.max(this.falseLivesRemaining, this.stats.falseLives);
  }

  startRun(): void {
    this.clearRunEntities();
    this.rebuildArenaEnvironment();
    this.playerX = 0;
    this.playerZ = 0;
    this.playerFacingAngle = 0;
    this.runTime = 0;
    this.runLevel = 1;
    this.xp = 0;
    this.xpToNext = 24;
    this.ultCharge = 35; // Start partially charged so player can test quickly
    this.ultTimer = 0;
    this.ultCutsceneTimer = 0;
    this.kills = 0;
    this.runGold = 0;
    this.undeadState = false;
    this.primaryLevel = 1;
    this.primaryEvolved = false;
    this.secondaryLevels = {};
    this.secondaryEvolved = {};
    this.passiveLevels = {};
    this.falseLivesRemaining = 0;
    this.miniBoss1Spawned = false;
    this.miniBoss2Spawned = false;
    this.finalBossTriggered = false;
    this.sahurIntroTimer = 0;
    this.plagueDoctorRef = null;
    this.activeBoss = null;
    this.draftChoices = [];
    this.chestReward = null;
    this.cutsceneTextKey = null;

    this.rebuildHeroMesh();
    this.recomputeStats(true);
    this.phase = 'PLAYING';
    this.input.clearTransient();
    this.emitSnapshot();
  }

  returnToHub(): void {
    this.clearRunEntities();
    this.playerX = 0;
    this.playerZ = 0;
    this.phase = 'HUB';
    this.rebuildHeroMesh();
    this.emitSnapshot();
  }

  togglePause(): void {
    if (this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
    } else if (this.phase === 'PAUSED') {
      this.phase = 'PLAYING';
    }
    this.emitSnapshot();
  }

  jumpToWaveTime(seconds: number): void {
    if (this.phase !== 'PLAYING' && this.phase !== 'PAUSED') return;
    this.phase = 'PLAYING';
    this.runTime = seconds;
    if (seconds >= 180 && !this.miniBoss1Spawned && seconds < 360) {
      this.miniBoss1Spawned = true;
      this.spawnEnemy('mini_boss_1', true, true);
    } else if (seconds >= 360 && !this.miniBoss2Spawned && seconds < 600) {
      this.miniBoss1Spawned = true;
      this.miniBoss2Spawned = true;
      this.spawnEnemy('mini_boss_2', true, true);
    } else if (seconds >= 600 && !this.finalBossTriggered) {
      this.miniBoss1Spawned = true;
      this.miniBoss2Spawned = true;
      this.triggerFinalBossSequence();
    }
    this.emitSnapshot();
  }

  selectDraftChoice(choice: UpgradeChoice): void {
    if (this.phase !== 'LEVEL_UP') return;
    if (choice.kind === 'primary') {
      this.primaryLevel = choice.nextLevel;
    } else if (choice.kind === 'secondary') {
      const id = choice.id as SecondaryWeaponId;
      this.secondaryLevels[id] = choice.nextLevel;
    } else if (choice.kind === 'passive') {
      const id = choice.id as PassiveId;
      const prev = this.passiveLevels[id] ?? 0;
      this.passiveLevels[id] = choice.nextLevel;
      if (id === 'false_life') {
        this.falseLivesRemaining += choice.nextLevel - prev;
      }
      this.recomputeStats(false);
    }
    this.draftChoices = [];
    this.phase = 'PLAYING';
    this.emitSnapshot();
  }

  claimChestReward(): void {
    if (this.phase !== 'CHEST') return;
    this.chestReward = null;
    this.phase = 'PLAYING';
    this.emitSnapshot();
  }

  private clearRunEntities(): void {
    for (const e of this.enemies) {
      this.scene.remove(e.group);
    }
    this.enemies.length = 0;
    for (const b of this.enemyBullets) {
      this.scene.remove(b.mesh);
    }
    this.enemyBullets.length = 0;
    for (const sw of this.shockwaves) {
      this.scene.remove(sw.mesh);
      sw.mesh.geometry.dispose();
    }
    this.shockwaves.length = 0;
    this.dropManager.clear();
    this.weaponManager.clear();
    this.damageNumbers.clear();
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    this.frameId = requestAnimationFrame(this.tick);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext | null;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsedTotal += rawDt;
    this.fps = Math.round(1 / rawDt);

    // Animate environment props (braziers & pumpkins)
    for (let i = 0; i < this.animProps.length; i++) {
      const p = this.animProps[i];
      if (p.flame) {
        const s = 0.88 + Math.sin(this.elapsedTotal * 14 + i * 1.7) * 0.16;
        p.flame.scale.set(1, s, 1);
      }
    }

    if (this.phase === 'HUB') {
      this.updateHubCameraAndPreview(rawDt);
    } else if (this.phase === 'PLAYING') {
      this.updateGameplay(rawDt);
    } else if (this.phase === 'CUTSCENE') {
      this.updateSahurIntroCutscene(rawDt);
    }

    this.updateShockwaves(rawDt);
    this.damageNumbers.update(
      rawDt,
      this.camera,
      this.mountEl.clientWidth || window.innerWidth,
      this.mountEl.clientHeight || window.innerHeight
    );

    this.renderer.render(this.scene, this.camera);

    this.snapshotTimer += rawDt;
    if (this.snapshotTimer >= 0.08) {
      this.snapshotTimer = 0;
      this.emitSnapshot();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.scheduleNextFrame();
    }
  };

  private updateHubCameraAndPreview(dt: number): void {
    const camAngle = this.elapsedTotal * 0.28;
    const camX = Math.sin(camAngle) * 7.2;
    const camZ = Math.cos(camAngle) * 7.2;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, camX, 4, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 3.6, 4, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, camZ, 4, dt);
    this.camera.lookAt(0, 1.15, 0);

    this.heroRig.root.position.set(0, 0, 0);
    this.heroRig.root.rotation.y = Math.sin(this.elapsedTotal * 0.4) * 0.35;
    animateHeroRig(this.heroRig, {
      time: this.elapsedTotal,
      speedRatio: 0,
      attackPulse: 0,
      ultTimer: 0,
      heroId: this.save.selectedHero,
    });
  }

  private updateGameplay(rawDt: number): void {
    const inp = this.input.poll(this.camera, this.playerX, this.playerZ);
    if (inp.pausePressed) {
      this.togglePause();
      return;
    }

    // Genshin-style Ultimate Burst activation
    if (inp.ultPressed && this.ultCharge >= 100 && this.ultTimer <= 0) {
      this.triggerUltimate();
    }

    // World time slowdown during Ult Cut-in
    const worldScale = this.ultCutsceneTimer > 0 ? 0.05 : 1.0;
    const dt = rawDt * worldScale;

    if (this.ultCutsceneTimer > 0) {
      this.ultCutsceneTimer -= rawDt;
      if (this.ultCutsceneTimer <= 0) {
        this.executeUltimateImpact();
      }
    }
    if (this.ultTimer > 0) {
      this.ultTimer -= rawDt;
    }

    // Run timeline progression (stops at 10:00 for final boss)
    if (!this.finalBossTriggered) {
      this.runTime += dt;
      if (this.runTime >= 180 && !this.miniBoss1Spawned) {
        this.miniBoss1Spawned = true;
        this.spawnEnemy('mini_boss_1', true, true);
      }
      if (this.runTime >= 360 && !this.miniBoss2Spawned) {
        this.miniBoss2Spawned = true;
        this.spawnEnemy('mini_boss_2', true, true);
      }
      if (this.runTime >= 600) {
        this.runTime = 600;
        this.triggerFinalBossSequence();
        return;
      }
    }

    // Zone debuffs (Miasma DoT / Curse / Corrosion)
    const debuffFactor = getZoneDebuffFactor(this.save.selectedZone, this.save);
    const zone = getZoneDefinition(this.save.selectedZone);
    if (debuffFactor > 0 && zone.debuffType === 'miasma') {
      this.debuffTimer += dt;
      if (this.debuffTimer >= 1.5) {
        this.debuffTimer = 0;
        if (!this.save.invulnerable && this.ultTimer <= 0) {
          this.damagePlayer(zone.debuffStrength * debuffFactor);
        }
      }
    }

    // Passive HP Regen
    if (this.stats.regenPerSec > 0 && this.hp < this.stats.maxHp) {
      this.hp = Math.min(this.stats.maxHp, this.hp + this.stats.regenPerSec * dt);
    }

    // Player movement & solid obstacle collision!
    const moveMag = Math.hypot(inp.moveX, inp.moveZ);
    const moveSpeed = this.stats.moveSpeed * (this.ultTimer > 0 && this.save.selectedHero === 'paladin' ? 1.85 : 1.0);
    if (moveMag > 0.01) {
      this.playerX += inp.moveX * moveSpeed * rawDt;
      this.playerZ += inp.moveZ * moveSpeed * rawDt;
    }

    // Resolve player vs Pillars, Obelisks, Braziers, Crates, Pumpkins, and Arena Perimeter!
    const pBody = { x: this.playerX, z: this.playerZ, radius: 0.68 };
    resolveActorCollisions(pBody, this.obstacles, this.arenaRadius);
    this.playerX = pBody.x;
    this.playerZ = pBody.z;

    if (inp.hasAim) {
      this.aimX = inp.aimX;
      this.aimZ = inp.aimZ;
    } else if (moveMag > 0.1) {
      this.aimX = inp.moveX / moveMag;
      this.aimZ = inp.moveZ / moveMag;
    }

    const targetAngle = Math.atan2(this.aimX, this.aimZ);
    let diff = targetAngle - this.playerFacingAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.playerFacingAngle += diff * Math.min(1, rawDt * 14);

    if (this.attackPulse > 0) {
      this.attackPulse = Math.max(0, this.attackPulse - rawDt * 4.5);
    }

    this.heroRig.root.position.set(this.playerX, 0, this.playerZ);
    this.heroRig.root.rotation.y = this.playerFacingAngle;
    animateHeroRig(this.heroRig, {
      time: this.elapsedTotal,
      speedRatio: Math.min(1, moveMag),
      attackPulse: this.attackPulse,
      ultTimer: this.ultTimer,
      heroId: this.save.selectedHero,
    });

    // Camera follow (or dramatic Genshin Ult close-up!)
    if (this.ultCutsceneTimer > 0 && this.save.ultCutsceneEnabled) {
      const zoomX = this.playerX + Math.sin(this.playerFacingAngle + 0.5) * 4.2;
      const zoomZ = this.playerZ + Math.cos(this.playerFacingAngle + 0.5) * 4.2;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, zoomX, 12, rawDt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 2.3, 12, rawDt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, zoomZ, 12, rawDt);
      this.camera.lookAt(this.playerX, 1.2, this.playerZ);
    } else {
      const shakeX = this.screenShake > 0 ? (Math.random() - 0.5) * this.screenShake : 0;
      const shakeZ = this.screenShake > 0 ? (Math.random() - 0.5) * this.screenShake : 0;
      this.screenShake = Math.max(0, this.screenShake - rawDt * 2.8);

      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.playerX + shakeX, 8, rawDt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 18.5, 8, rawDt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.playerZ + 14.5 + shakeZ, 8, rawDt);
      this.camera.lookAt(this.playerX, 0.7, this.playerZ);
    }

    this.keyLight.position.set(this.playerX + 18, 28, this.playerZ + 16);
    this.keyLight.target.position.set(this.playerX, 0, this.playerZ);

    // Spawn enemy waves
    this.updateEnemySpawner(dt);

    // Build spatial hash for fast neighbor separation
    this.enemyGrid.clear();
    for (let i = 0; i < this.enemies.length; i++) {
      this.enemyGrid.insert(this.enemies[i]);
    }

    // Weapons update
    this.weaponManager.update(
      dt,
      this.elapsedTotal,
      this.save.selectedHero,
      this.playerX,
      this.playerZ,
      this.aimX,
      this.aimZ,
      inp.fireHeld,
      this.stats,
      this.primaryLevel,
      this.primaryEvolved,
      this.secondaryLevels,
      this.secondaryEvolved,
      this.enemies,
      this.enemyBullets,
      this.obstacles,
      this.arenaRadius,
      (enemy, rawDmg, kx, kz) => this.applyDamageToEnemy(enemy as ActiveEnemy, rawDmg, kx, kz, false),
      () => {
        this.attackPulse = 1.0;
      }
    );

    // Enemies AI, animations, obstacle collisions, and boss patterns
    this.updateEnemies(dt);

    // Enemy bullets update (with obstacle collisions & Sahur rolling log ricochet!)
    this.updateEnemyBullets(dt);

    // Drops, XP crystals / Halloween candies, Gold & Chests
    this.dropManager.update(
      dt,
      this.elapsedTotal,
      this.playerX,
      this.playerZ,
      this.stats.pickupRadius,
      (xpVal) => {
        this.audio.playPickup();
        this.gainXp(xpVal);
      },
      (goldVal) => {
        this.audio.playPickup();
        this.runGold += goldVal;
      },
      () => this.openChestModal()
    );
  }

  private triggerUltimate(): void {
    this.ultCharge = 0;
    this.ultTimer = 2.4;
    this.audio.playHeavyImpact();
    if (this.save.ultCutsceneEnabled) {
      this.ultCutsceneTimer = 0.75;
    } else {
      this.executeUltimateImpact();
    }
  }

  private executeUltimateImpact(): void {
    this.screenShake = 1.1;
    this.audio.playHeavyImpact();
    const hero = this.save.selectedHero;
    const radius = hero === 'saint' ? 16 : hero === 'astrologer' ? 12 : 9;
    const baseDmg = (hero === 'astrologer' ? 280 : hero === 'saint' ? 230 : 210) * this.stats.damageMult;
    const color = hero === 'saint' ? 0xffe484 : hero === 'astrologer' ? 0x62b6ff : 0xff9e3d;
    this.spawnShockwave(this.playerX, this.playerZ, radius, color);

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const dx = e.x - this.playerX;
      const dz = e.z - this.playerZ;
      const d = Math.hypot(dx, dz);
      if (d <= radius + e.radius) {
        this.applyDamageToEnemy(e, baseDmg, (dx / (d || 1)) * 5, (dz / (d || 1)) * 5, false);
      }
    }
  }

  private triggerFinalBossSequence(): void {
    this.finalBossTriggered = true;
    this.phase = 'CUTSCENE';
    this.cutsceneTextKey = 'cutscene_sahur';
    this.sahurIntroTimer = 3.2;
    this.sahurSkyDropY = 26;

    // Spawn Plague Doctor directly in front of player, then Sahur crushes him!
    const pdx = THREE.MathUtils.clamp(this.playerX + 7, -this.arenaRadius + 6, this.arenaRadius - 6);
    const pdz = THREE.MathUtils.clamp(this.playerZ - 5, -this.arenaRadius + 6, this.arenaRadius - 6);
    this.plagueDoctorRef = this.spawnEnemyAt('plague_doctor', pdx, pdz, true, true);
    this.activeBoss = this.spawnEnemyAt('sahur', pdx, pdz, true, true);
    this.activeBoss.group.position.y = this.sahurSkyDropY;
    this.emitSnapshot();
  }

  private updateSahurIntroCutscene(dt: number): void {
    this.sahurIntroTimer -= dt;
    // Focus camera on Plague Doctor & falling Sahur
    if (this.plagueDoctorRef && this.activeBoss) {
      const tx = this.plagueDoctorRef.x;
      const tz = this.plagueDoctorRef.z;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, tx + 4, 6, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 9.5, 6, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, tz + 12, 6, dt);
      this.camera.lookAt(tx, 1.5, tz);

      if (this.sahurIntroTimer < 2.2 && this.sahurSkyDropY > 0) {
        this.sahurSkyDropY = Math.max(0, this.sahurSkyDropY - dt * 36);
        this.activeBoss.group.position.y = this.sahurSkyDropY;
        if (this.sahurSkyDropY === 0) {
          this.audio.playSahurThud();
          this.screenShake = 1.6;
          this.spawnShockwave(tx, tz, 9, 0xd98032);
          // Flatten Plague Doctor!
          this.plagueDoctorRef.group.scale.set(1.8, 0.08, 1.8);
          this.damageNumbers.spawn(tx, 2.2, tz, 'SMASHED!', 'super');
        }
      }
    }

    if (this.sahurIntroTimer <= 0) {
      if (this.plagueDoctorRef) {
        this.scene.remove(this.plagueDoctorRef.group);
        const idx = this.enemies.indexOf(this.plagueDoctorRef);
        if (idx >= 0) this.enemies.splice(idx, 1);
        this.plagueDoctorRef = null;
      }
      this.cutsceneTextKey = null;
      this.phase = 'PLAYING';
      this.emitSnapshot();
    }
  }

  private updateEnemySpawner(dt: number): void {
    const diff = getDifficultyDefinition(this.save.selectedDifficulty);
    const maxEnemies = this.finalBossTriggered ? 36 : 95;
    if (this.enemies.length >= maxEnemies) return;

    const progress = Math.min(1, this.runTime / 600);
    const interval = Math.max(0.18, (1.15 - progress * 0.85) / diff.spawnRateMult);
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = interval;
      const batch = this.runTime > 420 ? 3 : this.runTime > 180 ? 2 : 1;
      for (let i = 0; i < batch; i++) {
        let type: EnemyType = 'rat';
        const r = Math.random();
        if (this.runTime < 120) {
          type = r < 0.65 ? 'rat' : 'skeleton';
        } else if (this.runTime < 300) {
          type = r < 0.35 ? 'rat' : r < 0.72 ? 'skeleton' : 'fanatic';
        } else {
          type = r < 0.2 ? 'rat' : r < 0.48 ? 'skeleton' : r < 0.78 ? 'fanatic' : 'plague_knight';
        }
        const isElite = this.runTime > 120 && Math.random() < 0.08;
        this.spawnEnemy(type, isElite, false);
      }
    }
  }

  private spawnEnemy(type: EnemyType, isElite: boolean, isBoss: boolean): ActiveEnemy {
    const ang = Math.random() * Math.PI * 2;
    const dist = 19 + Math.random() * 6;
    const x = THREE.MathUtils.clamp(this.playerX + Math.cos(ang) * dist, -this.arenaRadius + 3, this.arenaRadius - 3);
    const z = THREE.MathUtils.clamp(this.playerZ + Math.sin(ang) * dist, -this.arenaRadius + 3, this.arenaRadius - 3);
    return this.spawnEnemyAt(type, x, z, isElite, isBoss);
  }

  private spawnEnemyAt(
    type: EnemyType,
    x: number,
    z: number,
    isElite: boolean,
    isBoss: boolean
  ): ActiveEnemy {
    const diff = getDifficultyDefinition(this.save.selectedDifficulty);
    const waveScale = 1 + (this.runTime / 600) * 2.4;
    const built = buildEnemyModel(type, this.textures);
    built.group.position.set(x, 0, z);
    if (isElite && !isBoss) {
      built.group.scale.setScalar(1.28);
    }
    this.scene.add(built.group);

    const baseHpMap: Record<EnemyType, number> = {
      rat: 24,
      skeleton: 46,
      fanatic: 64,
      plague_knight: 145,
      mini_boss_1: 1400,
      mini_boss_2: 2400,
      plague_doctor: 9999,
      sahur: 5200,
    };
    const baseSpeedMap: Record<EnemyType, number> = {
      rat: 4.9,
      skeleton: 3.4,
      fanatic: 3.1,
      plague_knight: 2.5,
      mini_boss_1: 3.0,
      mini_boss_2: 2.9,
      plague_doctor: 0,
      sahur: 4.1,
    };
    const baseDmgMap: Record<EnemyType, number> = {
      rat: 8,
      skeleton: 12,
      fanatic: 15,
      plague_knight: 22,
      mini_boss_1: 32,
      mini_boss_2: 38,
      plague_doctor: 20,
      sahur: 46,
    };

    const hp = Math.round(
      baseHpMap[type] * waveScale * diff.enemyHpMult * (isElite && !isBoss ? 2.4 : 1)
    );
    const enemy: ActiveEnemy = {
      id: this.nextEnemyId++,
      x,
      z,
      vx: 0,
      vz: 0,
      radius: built.radius * (isElite && !isBoss ? 1.25 : 1),
      hp,
      maxHp: hp,
      speed: baseSpeedMap[type] * diff.enemySpeedMult,
      damage: baseDmgMap[type] * diff.enemyDmgMult,
      type,
      isElite,
      isBoss,
      phase: 1,
      maxPhases: type === 'sahur' ? 2 : 1,
      attackTimer: 1.5,
      actionState: 'chase',
      actionTimer: 0,
      comboLeft: 0,
      patternIndex: 0,
      bleedTimer: 0,
      bleedDps: 0,
      slowTimer: 0,
      hitFlash: 0,
      shieldDirX: 0,
      shieldDirZ: 1,
      group: built.group,
      rig: built.rig,
    };
    this.enemies.push(enemy);
    if (isBoss && type !== 'plague_doctor') {
      this.activeBoss = enemy;
    }
    return enemy;
  }

  private updateEnemies(dt: number): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.type === 'plague_doctor') continue;

      // Bleed & Slow timers
      if (e.bleedTimer > 0) {
        e.bleedTimer -= dt;
        e.hp -= e.bleedDps * dt;
        if (e.hp <= 0) {
          this.handleEnemyDeath(e, i, false);
          continue;
        }
      }
      if (e.slowTimer > 0) e.slowTimer -= dt;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt * 5);

      const dx = this.playerX - e.x;
      const dz = this.playerZ - e.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      const dirX = dx / dist;
      const dirZ = dz / dist;

      // Face player smoothly
      e.shieldDirX = dirX;
      e.shieldDirZ = dirZ;
      e.group.rotation.y = Math.atan2(dirX, dirZ);

      // Boss AI patterns (Sahur & Mini-Bosses)
      if (e.type === 'sahur') {
        this.updateSahurBoss(e, dt, dirX, dirZ, dist);
      } else if (e.type === 'mini_boss_1' || e.type === 'mini_boss_2') {
        this.updateMiniBoss(e, dt, dirX, dirZ, dist);
      } else if (e.type === 'fanatic') {
        // Fanatic pauses at range to shoot dark orb
        e.attackTimer -= dt;
        if (dist > 8.5) {
          const spd = e.speed * (e.slowTimer > 0 ? 0.55 : 1);
          e.x += dirX * spd * dt;
          e.z += dirZ * spd * dt;
        } else if (e.attackTimer <= 0) {
          e.attackTimer = 2.6;
          this.spawnEnemyBullet(e.x, e.z, dirX * 8.5, dirZ * 8.5, 0.34, e.damage, 0xff4d6d);
        }
      } else {
        const spd = e.speed * (e.slowTimer > 0 ? 0.55 : 1);
        e.x += dirX * spd * dt;
        e.z += dirZ * spd * dt;
      }

      // Neighbor soft separation via SpatialGrid
      this.enemyGrid.queryRadius(e.x, e.z, e.radius * 2.2, _tmpQuery);
      for (let j = 0; j < _tmpQuery.length; j++) {
        const o = _tmpQuery[j];
        if (o.id === e.id) continue;
        const sx = e.x - o.x;
        const sz = e.z - o.z;
        const minD = e.radius + o.radius;
        const dSq = sx * sx + sz * sz;
        if (dSq > 0.0001 && dSq < minD * minD) {
          const d = Math.sqrt(dSq);
          const push = (minD - d) * 0.45;
          e.x += (sx / d) * push;
          e.z += (sz / d) * push;
        }
      }

      // Solid obstacle collision for every enemy & boss!
      const eBody = { x: e.x, z: e.z, radius: e.radius };
      resolveActorCollisions(eBody, this.obstacles, this.arenaRadius);
      e.x = eBody.x;
      e.z = eBody.z;

      e.group.position.x = e.x;
      e.group.position.z = e.z;

      // Animate every enemy rig continuously!
      animateEnemyRig(e.rig, e.type, this.elapsedTotal + e.id * 0.37, e.speed, e.actionState);

      // Melee contact damage with player
      if (dist < e.radius + 0.72) {
        this.damagePlayer(e.damage * dt * 1.5);
      }
    }
  }

  private updateMiniBoss(
    e: ActiveEnemy,
    dt: number,
    dirX: number,
    dirZ: number,
    dist: number
  ): void {
    const spd = e.speed * (e.slowTimer > 0 ? 0.6 : 1);
    e.x += dirX * spd * dt;
    e.z += dirZ * spd * dt;
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.attackTimer = e.type === 'mini_boss_2' ? 2.2 : 2.8;
      const count = e.type === 'mini_boss_2' ? 14 : 8;
      for (let k = 0; k < count; k++) {
        const ang = this.elapsedTotal + (k * Math.PI * 2) / count;
        this.spawnEnemyBullet(
          e.x,
          e.z,
          Math.cos(ang) * 9.5,
          Math.sin(ang) * 9.5,
          0.38,
          e.damage * 0.85,
          e.type === 'mini_boss_2' ? 0xb76eff : 0xff5a2b
        );
      }
    }
  }

  private updateSahurBoss(
    e: ActiveEnemy,
    dt: number,
    dirX: number,
    dirZ: number,
    dist: number
  ): void {
    // Phase 2 transition at 50% HP
    if (e.phase === 1 && e.hp <= e.maxHp * 0.5) {
      e.phase = 2;
      e.speed *= 1.25;
      this.audio.playSahurThud();
      this.spawnShockwave(e.x, e.z, 10, 0xff385c);
      // Summon reinforced minions
      for (let m = 0; m < 6; m++) {
        this.spawnEnemy('plague_knight', true, false);
      }
    }

    if (e.actionTimer > 0) {
      e.actionTimer -= dt;
      if (e.actionState === 'spin') {
        // Spin cleave moves toward player and splashes both player & nearby mobs (no drop!)
        e.x += dirX * e.speed * 1.15 * dt;
        e.z += dirZ * e.speed * 1.15 * dt;
        if (dist < 4.2) this.damagePlayer(e.damage * dt * 2.4);
        this.applySahurSplashToMobs(e.x, e.z, 4.2, e.damage * dt * 5);
      }
      if (e.actionTimer <= 0) {
        if (e.actionState === 'windup') {
          e.actionState = 'strike';
          e.actionTimer = 0.25;
          this.audio.playSahurThud();
          this.screenShake = 0.65;
          // Execute chosen pattern
          if (e.patternIndex === 0) {
            // Melee lunge thrust
            e.x += dirX * 4.2;
            e.z += dirZ * 4.2;
            this.spawnShockwave(e.x, e.z, 3.8, 0xd98032);
            if (Math.hypot(this.playerX - e.x, this.playerZ - e.z) < 3.8) {
              this.damagePlayer(e.damage);
            }
            this.applySahurSplashToMobs(e.x, e.z, 4.0, e.damage * 2.5);
          } else if (e.patternIndex === 1) {
            // Overhead slam
            this.spawnShockwave(e.x + dirX * 2, e.z + dirZ * 2, 4.8, 0xff7b29);
            if (Math.hypot(this.playerX - (e.x + dirX * 2), this.playerZ - (e.z + dirZ * 2)) < 4.8) {
              this.damagePlayer(e.damage * 1.15);
            }
            this.applySahurSplashToMobs(e.x + dirX * 2, e.z + dirZ * 2, 4.8, e.damage * 3);
          } else if (e.patternIndex === 2) {
            // Spin cleave burst
            e.actionState = 'spin';
            e.actionTimer = 1.1;
          } else if (e.patternIndex === 3) {
            // Ranged stick throw (piercing straight shot hurting mobs too!)
            this.spawnEnemyBullet(e.x, e.z, dirX * 15, dirZ * 15, 0.52, e.damage, 0xc27c42);
          } else if (e.patternIndex === 4) {
            // Rolling Log bouncing 3-7 times off arena & obstacles!
            this.spawnEnemyBullet(e.x, e.z, dirX * 13, dirZ * 13, 0.95, e.damage * 1.2, 0x8f5326, true, 5);
          } else {
            // Stick Rain while pointing at player
            e.actionState = 'point';
            e.actionTimer = 0.9;
            for (let k = 0; k < 10; k++) {
              const ang = (k * Math.PI * 2) / 10 + this.elapsedTotal;
              this.spawnEnemyBullet(
                this.playerX + Math.cos(ang) * 7,
                this.playerZ + Math.sin(ang) * 7,
                -Math.cos(ang) * 7.5,
                -Math.sin(ang) * 7.5,
                0.42,
                e.damage * 0.75,
                0xffa94d
              );
            }
          }
        } else {
          if (e.comboLeft > 0) {
            e.comboLeft--;
            e.actionState = 'windup';
            e.actionTimer = e.phase === 2 ? 0.3 : 0.45;
          } else {
            e.actionState = 'chase';
            e.attackTimer = e.phase === 2 ? 1.1 : 1.7;
          }
        }
      }
      return;
    }

    // Chase between patterns
    e.x += dirX * e.speed * dt;
    e.z += dirZ * e.speed * dt;
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.patternIndex = Math.floor(Math.random() * 6);
      e.comboLeft = e.patternIndex === 0 ? 2 : 2 + Math.floor(Math.random() * 4); // 3-6 hits
      e.actionState = 'windup';
      e.actionTimer = 0.48;
    }
  }

  private applySahurSplashToMobs(sx: number, sz: number, radius: number, dmg: number): void {
    // Anti-exploit: Sahur's splash kills surrounding mobs with ZERO XP/Gold drop!
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const m = this.enemies[i];
      if (m.isBoss) continue;
      if (Math.hypot(m.x - sx, m.z - sz) <= radius + m.radius) {
        this.applyDamageToEnemy(m, dmg, 0, 0, true);
      }
    }
  }

  private spawnEnemyBullet(
    x: number,
    z: number,
    vx: number,
    vz: number,
    radius: number,
    damage: number,
    color: number,
    isRollingLog = false,
    bouncesLeft = 0
  ): void {
    const geo = isRollingLog
      ? new THREE.CylinderGeometry(0.45, 0.45, 2.2, 10)
      : new THREE.SphereGeometry(radius, 8, 8);
    if (isRollingLog) geo.rotateZ(Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      color,
      emissive: new THREE.Color(color),
      emissiveIntensity: isRollingLog ? 0.35 : 1.35,
      roughness: 0.4,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, isRollingLog ? 0.55 : 0.95, z);
    this.scene.add(mesh);
    this.enemyBullets.push({
      x,
      z,
      vx,
      vz,
      radius,
      damage,
      age: 0,
      maxAge: isRollingLog ? 9 : 5,
      isRollingLog,
      bouncesLeft,
      mesh,
    });
  }

  private updateEnemyBullets(dt: number): void {
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const b = this.enemyBullets[i];
      b.age += dt;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.mesh.position.x = b.x;
      b.mesh.position.z = b.z;
      if (b.isRollingLog) {
        b.mesh.rotation.x += dt * 10;
        b.mesh.rotation.y = Math.atan2(b.vx, b.vz);
        // Rolling log hurts surrounding mobs with no drops!
        this.applySahurSplashToMobs(b.x, b.z, b.radius + 0.6, b.damage * dt * 8);
      }

      // Check solid obstacle collision
      const obsHit = checkProjectileObstacleHit(b.x, b.z, b.radius, this.obstacles);
      if (obsHit) {
        if (b.isRollingLog && (b.bouncesLeft ?? 0) > 0) {
          const [nvx, nvz] = reflectOffCircle(b.x, b.z, obsHit.x, obsHit.z, b.vx, b.vz, false);
          b.vx = nvx;
          b.vz = nvz;
          b.bouncesLeft = (b.bouncesLeft ?? 1) - 1;
          this.audio.playHeavyImpact();
        } else {
          this.scene.remove(b.mesh);
          this.enemyBullets.splice(i, 1);
          continue;
        }
      }

      // Arena perimeter bounce or expire
      const distFromCenter = Math.hypot(b.x, b.z);
      if (distFromCenter >= this.arenaRadius - b.radius) {
        if (b.isRollingLog && (b.bouncesLeft ?? 0) > 0) {
          const [nvx, nvz] = reflectOffCircle(b.x, b.z, 0, 0, b.vx, b.vz, true);
          b.vx = nvx;
          b.vz = nvz;
          b.bouncesLeft = (b.bouncesLeft ?? 1) - 1;
          this.audio.playHeavyImpact();
        } else {
          this.scene.remove(b.mesh);
          this.enemyBullets.splice(i, 1);
          continue;
        }
      }

      if (b.age >= b.maxAge) {
        this.scene.remove(b.mesh);
        this.enemyBullets.splice(i, 1);
        continue;
      }

      // Hit player check
      if (Math.hypot(b.x - this.playerX, b.z - this.playerZ) <= b.radius + 0.65) {
        this.damagePlayer(b.damage);
        if (!b.isRollingLog) {
          this.scene.remove(b.mesh);
          this.enemyBullets.splice(i, 1);
        }
      }
    }
  }

  private applyDamageToEnemy(
    enemy: ActiveEnemy,
    rawDmg: number,
    knockX: number,
    knockZ: number,
    killedByBoss: boolean
  ): void {
    // Plague Knight frontal shield deflection!
    if (enemy.type === 'plague_knight' && !killedByBoss && (knockX !== 0 || knockZ !== 0)) {
      const toPlayerX = this.playerX - enemy.x;
      const toPlayerZ = this.playerZ - enemy.z;
      const d = Math.hypot(toPlayerX, toPlayerZ) || 1;
      const dot = (toPlayerX / d) * enemy.shieldDirX + (toPlayerZ / d) * enemy.shieldDirZ;
      if (dot > 0.65 && Math.random() < 0.4) {
        this.damageNumbers.spawn(enemy.x, 1.8, enemy.z, 'BLOCK', 'block');
        return;
      }
    }

    const roll = killedByBoss
      ? { amount: Math.round(rawDmg), tier: 'normal' as const }
      : this.weaponManager.rollCritAndDamage(rawDmg, this.stats);

    enemy.hp -= roll.amount;
    enemy.hitFlash = 1;
    if (!enemy.isBoss) {
      enemy.x += knockX * 0.35;
      enemy.z += knockZ * 0.35;
    }

    if (!killedByBoss) {
      this.audio.playHit(roll.tier !== 'normal');
      this.ultCharge = Math.min(100, this.ultCharge + 1.1);
      this.damageNumbers.spawn(enemy.x, enemy.isBoss ? 3.1 : 1.6, enemy.z, roll.amount, roll.tier);
    }

    if (enemy.hp <= 0) {
      const idx = this.enemies.indexOf(enemy);
      if (idx >= 0) {
        this.handleEnemyDeath(enemy, idx, killedByBoss);
      }
    }
  }

  private handleEnemyDeath(e: ActiveEnemy, idx: number, killedByBoss: boolean): void {
    this.scene.remove(e.group);
    this.enemies.splice(idx, 1);

    if (killedByBoss) {
      // Anti-exploit: zero XP and zero gold when killed by Sahur!
      return;
    }

    this.kills++;
    this.ultCharge = Math.min(100, this.ultCharge + 2.5);

    if (e.type === 'sahur') {
      // Victory!
      this.activeBoss = null;
      const diff = getDifficultyDefinition(this.save.selectedDifficulty);
      const bonusGold = Math.round(180 * diff.goldMult);
      this.runGold += bonusGold;

      // Zone 5 False Life Undead ending rule
      if (this.save.selectedZone === 5 && this.undeadState) {
        this.finishRun('GAMEOVER');
      } else {
        if (this.save.selectedDifficulty === 5 && !this.save.clearedZonesBulletHell.includes(this.save.selectedZone)) {
          this.save.clearedZonesBulletHell.push(this.save.selectedZone);
        }
        this.finishRun('VICTORY');
      }
      return;
    }

    if (e.isBoss) {
      if (this.activeBoss === e) this.activeBoss = null;
      this.dropManager.spawnChest(e.x, e.z);
      this.dropManager.spawnGold(e.x, e.z, 25);
    } else {
      this.dropManager.spawnXp(e.x, e.z, e.isElite ? 22 : 8);
      if (e.isElite || Math.random() < 0.14) {
        this.dropManager.spawnGold(e.x, e.z, e.isElite ? 8 : 2);
      }
    }
  }

  private damagePlayer(rawDmg: number): void {
    // Invulnerability toggle ("Пока оставь неуязвимость") + Ult invulnerability
    if (this.save.invulnerable || this.ultTimer > 0) return;

    if (this.weaponManager.consumeAegisCharge()) {
      this.damageNumbers.spawn(this.playerX, 2.2, this.playerZ, 'AEGIS!', 'block');
      this.audio.playHeavyImpact();
      return;
    }

    const finalDmg =
      this.save.selectedZone === 5
        ? Math.max(this.stats.maxHp * 0.55, applyFlatArmor(rawDmg, this.stats.armor))
        : applyFlatArmor(rawDmg, this.stats.armor);

    this.hp -= finalDmg;
    this.screenShake = Math.max(this.screenShake, 0.35);

    if (this.hp <= 0) {
      if (this.falseLivesRemaining > 0) {
        this.falseLivesRemaining--;
        this.undeadState = true;
        this.hp = this.stats.maxHp * 0.7;
        this.spawnShockwave(this.playerX, this.playerZ, 8, 0xc874ff);
        this.damageNumbers.spawn(this.playerX, 2.4, this.playerZ, 'REVIVED!', 'heal');
        return;
      }
      this.hp = 0;
      this.finishRun('GAMEOVER');
    }
  }

  private finishRun(outcome: 'VICTORY' | 'GAMEOVER'): void {
    this.phase = outcome;
    this.save.gold += this.runGold;
    persistSave(this.save);
    this.emitSnapshot();
  }

  private gainXp(val: number): void {
    this.xp += val;
    this.ultCharge = Math.min(100, this.ultCharge + 1.5);
    if (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.runLevel++;
      this.xpToNext = Math.round(this.xpToNext * 1.28 + 12);
      this.audio.playLevelUp();

      const heroRelic = this.save.heroRelics[this.save.selectedHero] ?? 0;
      const primaryMax = heroRelic >= 1 ? 10 : 8;
      this.draftChoices = generateDraftChoices(
        this.save.selectedHero,
        this.primaryLevel,
        primaryMax,
        this.secondaryLevels,
        this.passiveLevels
      );
      if (this.draftChoices.length > 0) {
        this.phase = 'LEVEL_UP';
        this.emitSnapshot();
      }
    }
  }

  private openChestModal(): void {
    this.audio.playLevelUp();
    const diff = getDifficultyDefinition(this.save.selectedDifficulty);
    const goldGain = Math.round((35 + Math.random() * 35) * diff.goldMult);
    this.runGold += goldGain;

    // Materials & Blueprints
    const matKeys: Array<keyof SaveData['materials']> = [
      'plague_bone',
      'void_shard',
      'cursed_iron',
      'astral_dust',
    ];
    const matPicked = matKeys[Math.floor(Math.random() * matKeys.length)];
    const matAmt = 1 + Math.floor(Math.random() * 3);
    this.save.materials[matPicked] = (this.save.materials[matPicked] ?? 0) + matAmt;

    // Check evolutions (Weapon Lv 8 + Paired Passive Lv 1+)
    const evolvedWeapons: string[] = [];
    if (this.primaryLevel >= 8 && !this.primaryEvolved && (this.save.heroRelics[this.save.selectedHero] ?? 0) >= 1) {
      this.primaryEvolved = true;
      evolvedWeapons.push(`hero_${this.save.selectedHero}`);
      if (this.save.selectedHero === 'paladin') {
        attachPaladinKatana(this.heroRig);
      }
    }

    for (const meta of SECONDARY_WEAPONS) {
      const wLvl = this.secondaryLevels[meta.id] ?? 0;
      const pLvl = this.passiveLevels[meta.pairedPassive] ?? 0;
      if (wLvl >= 8 && pLvl >= 1 && !this.secondaryEvolved[meta.id]) {
        this.secondaryEvolved[meta.id] = true;
        evolvedWeapons.push(meta.id);
      }
    }

    persistSave(this.save);
    this.chestReward = {
      gold: goldGain,
      materials: [{ id: matPicked, amount: matAmt }],
      blueprint: Math.random() < 0.35 ? 'blueprint_relic' : null,
      evolvedWeapons,
    };
    this.phase = 'CHEST';
    this.emitSnapshot();
  }

  private spawnShockwave(x: number, z: number, maxScale: number, color: number): void {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.4, 0.85, 32),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.08, z);
    this.scene.add(mesh);
    this.shockwaves.push({ mesh, age: 0, maxAge: 0.45, maxScale });
  }

  private updateShockwaves(dt: number): void {
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.age += dt;
      const t = sw.age / sw.maxAge;
      sw.mesh.scale.setScalar(1 + t * sw.maxScale);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.85 * (1 - t));
      if (sw.age >= sw.maxAge) {
        this.scene.remove(sw.mesh);
        sw.mesh.geometry.dispose();
        (sw.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
      }
    }
  }

  private emitSnapshot(): void {
    const aegis = this.weaponManager.getAegisState();
    const inp = this.input.poll(this.camera, this.playerX, this.playerZ);
    const zone = getZoneDefinition(this.save.selectedZone);
    const debuffFactor = getZoneDebuffFactor(this.save.selectedZone, this.save);

    const secondaryList = (Object.keys(this.secondaryLevels) as SecondaryWeaponId[]).map((id) => ({
      id,
      level: this.secondaryLevels[id] ?? 1,
      evolved: !!this.secondaryEvolved[id],
      cooldownRatio: this.weaponManager.getCooldownRatio(id),
    }));

    const passiveList = (Object.keys(this.passiveLevels) as PassiveId[]).map((id) => ({
      id,
      level: this.passiveLevels[id] ?? 1,
    }));

    this.onSnapshot({
      phase: this.phase,
      runTime: this.runTime,
      runLevel: this.runLevel,
      xp: this.xp,
      xpToNext: this.xpToNext,
      hp: Math.max(0, Math.round(this.hp)),
      maxHp: this.stats.maxHp,
      aegisCharges: aegis.charges,
      aegisMaxCharges: aegis.max,
      falseLivesRemaining: this.falseLivesRemaining,
      undeadState: this.undeadState,
      ultCharge: Math.round(this.ultCharge),
      kills: this.kills,
      runGold: this.runGold,
      activeInput: inp.activeInput,
      invulnerable: this.save.invulnerable,
      isHalloween: isHalloweenActive(this.save.halloweenOverride),
      zoneId: this.save.selectedZone,
      difficulty: this.save.selectedDifficulty,
      heroId: this.save.selectedHero,
      primaryWeaponLevel: this.primaryLevel,
      primaryEvolved: this.primaryEvolved,
      secondaryWeapons: secondaryList,
      passives: passiveList,
      bossInfo: this.activeBoss
        ? {
            active: true,
            nameKey:
              this.activeBoss.type === 'sahur'
                ? 'boss_sahur'
                : this.activeBoss.type === 'mini_boss_1'
                ? 'boss_mini_1'
                : 'boss_mini_2',
            hp: Math.max(0, Math.round(this.activeBoss.hp)),
            maxHp: this.activeBoss.maxHp,
            phase: this.activeBoss.phase,
            maxPhases: this.activeBoss.maxPhases,
            isSahur: this.activeBoss.type === 'sahur',
          }
        : null,
      draftChoices: this.draftChoices,
      chestReward: this.chestReward,
      cutsceneTextKey: this.cutsceneTextKey,
      activeDebuffWarning:
        debuffFactor > 0 && zone.debuffType !== 'none'
          ? `${zone.debuffType} (${Math.round(debuffFactor * 100)}%)`
          : null,
      fps: this.fps,
    });
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.input.dispose();
    this.dropManager.dispose();
    this.weaponManager.dispose();
    this.damageNumbers.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.mountEl) {
      this.mountEl.removeChild(this.renderer.domElement);
    }
  }
}
