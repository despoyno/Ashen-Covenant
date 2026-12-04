import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  ActiveRunSnapshot,
  ArenaObstacle,
  EnemyType,
  GamePhase,
  HoveredEntityInfo,
  HudSnapshot,
  InputDevice,
  PartyAnimState,
  PassiveId,
  PauseEmoteKind,
  PauseStatsSummary,
  SaveData,
  SecondaryWeaponId,
  UpgradeChoice,
} from '../core/types';
import { applyFlatArmor, computePlayerStats, type ComputedPlayerStats } from '../core/Stats';
import { persistSave, saveToSlot, writeAutosave } from '../core/SaveManager';
import { createProceduralTextures, type ProceduralTexturePack } from '../models/Materials';
import {
  buildAstralStage,
  getAstralHorizonHex,
  resizeAstralReflection,
  setAstralPartyVista,
  setAstralStageTheme,
  triggerAstralRipple,
  animateAstralStage,
  disposeAstralStage,
  type AstralStage,
} from '../models/AstralStage';
import {
  animateAstralGroundGlow,
  animateHeroRig,
  attachGlbToHeroRig,
  attachPaladinKatana,
  buildAstralGroundGlow,
  buildHeroRig,
  setAstralGlowTheme,
  setHeroDebuffVisual,
  setHeroUltReadyVisual,
  setHeroUniversalWeapon,
  type AstralGroundGlow,
  type HeroRig,
} from '../models/HeroModels';
import {
  computePaladinUltPhase,
  computeSaintUltStage,
  getDefaultPauseIdle,
  getNextHeroIdle,
  heroUsesWeaponInPose,
} from '../models/HeroAnimConfig';
import {
  buildWeaponShowcaseModel,
  type ShowcaseItemKey,
  type WeaponShowcaseRig,
} from '../models/WeaponShowcaseModels';

export type HubScreenMode =
  | 'none'
  | 'character_inspect'
  | 'weapon_viewer'
  | 'party_setup'
  | 'prep_hub'
  | 'shop'
  | 'bestiary';
import { assetModelLoader } from '../models/AssetModelLoader';
import { animateEnemyRig, buildEnemyModel, type EnemyRig } from '../models/EnemyModels';
import {
  buildChunkGroundDecals,
  buildObstacleMesh,
  buildStoryAltarModel,
  generateChunkObstacles,
  type AnimatedProp,
} from '../models/PropModels';
import {
  resolveActorCollisions,
  checkProjectileObstacleHit,
  reflectOffCircle,
  getZoneBoundsConfig,
  getZoneHalfWidthAt,
  getZoneWallRects,
  resolveActorWallCollisions,
  checkProjectileWallHit,
  clampPointInsideZone,
  computeZoneSteerDir,
} from '../physics/CollisionSystem';
import { SpatialGrid } from '../physics/SpatialGrid';
import { physicsBridge } from '../physics/PhysicsBridge';
import { AudioSystem, type MenuTrackId } from '../systems/AudioSystem';
import { ASSET_SLOTS } from '../config/AssetSlots';
import { InputManager, type InputState } from '../systems/InputManager';
import { DamageNumbers } from '../systems/DamageNumbers';
import { DropManager } from '../systems/DropManager';
import { WeaponManager, type CombatEnemy, type EnemyBullet } from '../systems/WeaponManager';
import { tauriBridge } from '../systems/TauriBridge';
import {
  getDifficultyDefinition,
  getZoneDebuffFactor,
  getZoneDefinition,
  isDifficultyUnlocked,
  isHalloweenActive,
} from '../systems/ZoneManager';
import { generateDraftChoices, SECONDARY_WEAPONS } from '../systems/UpgradeSystem';
import { recordEncounterInMap, recordKillInMap, recordTraitInMap } from '../core/BestiaryCatalog';
import { gameEvents } from '../core/EventBus';
import { t } from '../i18n/translations';
import {
  STELLARIS_BUBBLE_POP_RADIUS,
  STELLARIS_DOMAIN_RADIUS,
  STELLARIS_OMEN_DURATION,
  STELLARIS_STASIS_DURATION,
  computePolarCameraPosition,
  computeStellarisOmenDamage,
  shouldTriggerBubblePop,
  stepPolarOrbit,
} from './UltAndCamera';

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
  stasisTimer: number;
  omenTimer: number;
  omenBurstDmg: number;
  bubbleMesh?: THREE.Mesh;
  omenMesh?: THREE.Mesh;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  maxScale: number;
}

interface SaintUltCircleEffect {
  mesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  age: number;
  exploded: boolean;
  x: number;
  z: number;
  maxRadius: number;
  dmg: number;
}

interface StellarisDomainEffect {
  group: THREE.Group;
  discMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  starMesh: THREE.Mesh;
  age: number;
  maxAge: number;
}

interface ChunkData {
  key: string;
  cx: number;
  cz: number;
  group: THREE.Group;
  obstacles: ArenaObstacle[];
  animProps: AnimatedProp[];
}

const CHUNK_SIZE = 32;
const CHUNK_RADIUS = 2; // 5x5 chunks = 160m x 160m live streamed ground around player
const _tmpQuery: ActiveEnemy[] = [];

export class GameEngine {
  private mountEl: HTMLDivElement;
  private damageContainer: HTMLDivElement;
  private renderer: THREE.WebGLRenderer;
  private rendererReady = false;
  private graphicsBackend = 'WebGL2';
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
  private onSaveUpdate?: (next: SaveData) => void;

  private phase: GamePhase = 'HUB';
  private frameId = 0;
  private disposed = false;
  private lastTime = performance.now();
  private lastRenderTime = performance.now();
  private elapsedTotal = 0;
  private fps = 60;
  private fpsFrames = 0;
  private fpsAccum = 0;
  private snapshotTimer = 0;

  // Lighting & Infinite Streaming Arena Chunks
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private sceneBgColor = new THREE.Color(0x0b0a09);
  private sceneFog = new THREE.FogExp2(0x0b0a09, 0.04);
  private arenaGroup = new THREE.Group();
  private astralStarGroup = new THREE.Group();
  private astralStarPoints!: THREE.Points;
  private astralStarMat!: THREE.ShaderMaterial;
  private astralStarSeeds: Array<{
    baseX: number;
    baseY: number;
    baseZ: number;
    speed: number;
    phase: number;
    size: number;
    twinkleSpeed: number;
  }> = [];
  private partyVistaTexture: THREE.Texture | null = null;
  private textureLoader = new THREE.TextureLoader();
  private astralStage!: AstralStage;
  private chunkGeo = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE);
  private chunkFloorMat!: THREE.MeshStandardMaterial;
  private chunkAccentColor = 0xc9953b;
  private loadedChunks = new Map<string, ChunkData>();
  private chunkObstacleState = new Map<number, { hp?: number; destroyed?: boolean; cooldown?: number }>();
  private lastChunkX = Number.NaN;
  private lastChunkZ = Number.NaN;
  private obstacles: ArenaObstacle[] = [];
  private animProps: AnimatedProp[] = [];

  // Interactive 3D Hover, Aim, Diegetic Ring HUD & Camera Controls
  private aimReticleGroup = new THREE.Group();
  private aimReticleRing!: THREE.Mesh;
  private targetHoverRing!: THREE.Mesh;
  private diegeticHudGroup = new THREE.Group();
  private diegeticHpSegments: THREE.Mesh[] = [];
  private diegeticDashRing!: THREE.Mesh;
  private diegeticMagnetRing!: THREE.Mesh;
  private hoveredEntity: HoveredEntityInfo | null = null;
  private hoveredObstacleId: number | null = null;
  private raycaster = new THREE.Raycaster();
  private heroFlourishTimer = 0;
  private cameraZoom = 1.0;

  // Interactive 3D Pause Showcase & Astral Stage
  private pauseEmote: PauseEmoteKind = 'idle';
  private pauseEmoteTimer = 8.5;
  private pauseQueuedNextEmote: PauseEmoteKind | null = null;
  private pauseOrbitAngle = 0;
  private pauseZoom = 1.0;
  private smoothedPauseAngle = 0;
  private smoothedPauseDist = 2.9;
  private pauseToggleGuard = 0;
  private bannerClearTimer = 0;

  private astralGlow!: AstralGroundGlow;
  private hubMode: HubScreenMode = 'none';
  private inspectConstellationMode = false;
  private inspectWeaponKey: ShowcaseItemKey = 'hero_paladin';
  private pauseInspectItem: ShowcaseItemKey | null = null;
  private weaponShowcaseRig: WeaponShowcaseRig | null = null;
  private weaponShowcaseGroup = new THREE.Group();
  private partyGroup = new THREE.Group();
  private partySlots: Array<{
    id: 'paladin' | 'saint' | 'astrologer';
    x: number;
    z: number;
    rig: HeroRig;
    state: 'idle' | 'in' | 'pose' | 'out';
    stateTimer: number;
    variant: number;
  }> = [];
  private activePartyHero: 'paladin' | 'saint' | 'astrologer' = 'paladin';
  private hubOrbitOffset = 0;
  private hubZoom = 1.0;
  private smoothedHubAngle = 0;
  private smoothedHubDist = 3.2;
  private heroSwitchTimer = 0;
  private camTarget = new THREE.Vector3(0, 1.15, 0);

  // Player state & Combat Juice
  private heroRig!: HeroRig;
  private playerX = 0;
  private playerZ = 0;
  private playerFacingAngle = 0;
  private aimX = 0;
  private aimZ = 1;
  private attackPulse = 0;
  private dashTimer = 0;
  private dashCooldown = 0;
  private dashDirX = 0;
  private dashDirZ = 1;
  private arcaneSurgeTimer = 0;
  private hp = 180;
  private stats!: ComputedPlayerStats;
  private runTime = 0;
  private runLevel = 1;
  private xp = 0;
  private xpToNext = 25;
  private ultCharge = 0;
  private ultTimer = 0;
  private ultCutsceneTimer = 0;
  private paladinUltDirX = 0;
  private paladinUltDirZ = 1;
  private paladinUltBashDone = false;
  private paladinUltSlashTick = 0;
  private kills = 0;
  private runGold = 0;
  private falseLivesRemaining = 0;
  private falseLivesUsed = 0;
  private undeadState = false;
  private screenShake = 0;
  private traumaDirX = 0;
  private traumaDirZ = 0;
  private hitStopTimer = 0;
  private flowScore = 0;
  private flowIdleTimer = 0;
  private enemyAnimTime = 0;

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
  private saintUltCircles: SaintUltCircleEffect[] = [];
  private stellarisDomains: StellarisDomainEffect[] = [];
  private astralDecoys: Array<{
    x: number;
    z: number;
    age: number;
    maxAge: number;
    radius: number;
    group: THREE.Group;
    ring: THREE.Mesh;
  }> = [];
  private spawnTelegraphs: Array<{
    mesh: THREE.Mesh;
    x: number;
    z: number;
    age: number;
    maxAge: number;
    type: EnemyType;
    isElite: boolean;
    isBoss: boolean;
  }> = [];
  private spawnTimer = 0;
  private miniBoss1Spawned = false;
  private miniBoss2Spawned = false;
  private finalBossTriggered = false;
  private storyAltarSpawned = false;
  private storyRelicClaimed = false;
  private storyAltarObj: { group: THREE.Group; crystal: THREE.Mesh; ring: THREE.Mesh; x: number; z: number } | null = null;
  private sahurIntroTimer = 0;
  private plagueDoctorRef: ActiveEnemy | null = null;
  private sahurSkyDropY = 26;
  private sahurPdCastDone = false;
  private activeBoss: ActiveEnemy | null = null;

  // Modals, Narrative & Debug
  private draftChoices: UpgradeChoice[] = [];
  private chestReward: HudSnapshot['chestReward'] = null;
  private storyLoreKey: string | null = null;
  private cutsceneTextKey: string | null = null;
  private narrativeKey: string | null = null;
  private narrativeTimer = 0;
  private midWaveLineShown = false;
  private debugTimeScale = 1;
  private debuffTimer = 0;
  private coldHapticTimer = 0;

  constructor(
    mountEl: HTMLDivElement,
    damageContainer: HTMLDivElement,
    save: SaveData,
    onSnapshot: (snap: HudSnapshot) => void,
    onSaveUpdate?: (next: SaveData) => void
  ) {
    this.mountEl = mountEl;
    this.damageContainer = damageContainer;
    this.save = save;
    this.onSnapshot = onSnapshot;
    this.onSaveUpdate = onSaveUpdate;
    this.audio.setVolume(save.soundVolume);
    this.audio.setMusicVolume(save.musicVolume ?? 0.7);
    this.audio.setSfxVolume(save.sfxVolume ?? 0.85);

    // Software WebGL guard (do not trust navigator.gpu alone since headless browsers expose it with no adapters)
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

    this.chunkGeo.rotateX(-Math.PI / 2);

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
    this.renderer.setPixelRatio(this.isSoftwareGl ? 0.75 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && Boolean(save.shadowsEnabled);
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(mountEl.clientWidth || window.innerWidth, mountEl.clientHeight || window.innerHeight);

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());
    mountEl.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = this.sceneBgColor;
    this.scene.fog = this.sceneFog;
    this.camera = new THREE.PerspectiveCamera(
      48,
      (mountEl.clientWidth || window.innerWidth) / (mountEl.clientHeight || window.innerHeight),
      0.1,
      200
    );
    this.camera.position.set(0, 14, 15);
    this.camera.lookAt(0, 1, 0);

    // Balanced multi-point lighting (soft fill eliminates sharp terminator shadow seams on faces/limbs)
    this.hemiLight = new THREE.HemisphereLight(0x9ab4e2, 0x2c221e, 0.9);
    this.keyLight = new THREE.DirectionalLight(0xffe6c4, 1.82);
    this.keyLight.position.set(18, 28, 16);
    this.keyLight.castShadow = false;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    const d = 26;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;

    this.fillLight = new THREE.DirectionalLight(0xdce8ff, 0.82);
    this.fillLight.position.set(-9, 6, 10);

    this.rimLight = new THREE.DirectionalLight(0xc29e6c, 0.72);
    this.rimLight.position.set(-16, 12, -18);

    this.scene.add(
      this.hemiLight,
      this.keyLight,
      this.keyLight.target,
      this.fillLight,
      this.fillLight.target,
      this.rimLight,
      this.rimLight.target
    );
    this.scene.add(this.arenaGroup, this.partyGroup, this.weaponShowcaseGroup);
    this.arenaGroup.visible = false;
    this.partyGroup.visible = false;
    this.weaponShowcaseGroup.visible = false;

    this.textures = createProceduralTextures(this.isSoftwareGl ? 1 : 4);
    this.initAstralBackdrop();
    this.astralStage = buildAstralStage(this.textures, this.isSoftwareGl);
    this.astralStage.root.visible = false;
    setAstralStageTheme(this.astralStage, this.save.selectedHero);
    this.scene.add(this.astralStage.root);
    this.getOrLoadPartyVistaTexture();

    this.damageNumbers = new DamageNumbers(damageContainer);
    this.dropManager = new DropManager(
      this.scene,
      this.textures,
      isHalloweenActive(save.halloweenOverride)
    );
    this.weaponManager = new WeaponManager(this.scene, this.audio);

    this.astralGlow = buildAstralGroundGlow(this.textures);
    this.scene.add(this.astralGlow.root);
    setAstralGlowTheme(
      this.astralGlow,
      this.save.selectedHero,
      isHalloweenActive(this.save.halloweenOverride),
      false
    );

    void assetModelLoader.preloadAll();
    this.buildPartyLineup();
    this.setInspectWeapon(this.inspectWeaponKey);
    this.rebuildArenaEnvironment();
    this.applyHubBackdropTheme();
    this.rebuildHeroMesh();
    this.initHoverIndicators();
    this.recomputeStats(true);
    void physicsBridge.tryLoadWasm().then(() => this.emitSnapshot());

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('pointerdown', this.handleAudioUnlock, { passive: true });
    window.addEventListener('keydown', this.handleAudioUnlock, { passive: true });
    this.emitSnapshot();
    void this.initGraphics();
  }

  private initAstralBackdrop(): void {
    // 260 crisp circular pinpoint stars elevated above water plane (zero blurry quad bokeh blocks)
    const starCount = 260;
    const positions = new Float32Array(starCount * 3);
    const sizes = new Float32Array(starCount);
    const alphas = new Float32Array(starCount);
    this.astralStarSeeds = [];

    for (let i = 0; i < starCount; i++) {
      const ang = (i / starCount) * Math.PI * 2 + Math.random() * 0.6;
      const r = 4.5 + Math.pow(Math.random(), 0.72) * 22.0;
      const bx = Math.sin(ang) * r;
      const by = 0.45 + Math.random() * 11.4;
      const bz = Math.cos(ang) * r;
      const sz = 2.0 + (i % 6) * 0.42;
      positions[i * 3] = bx;
      positions[i * 3 + 1] = by;
      positions[i * 3 + 2] = bz;
      sizes[i] = sz;
      alphas[i] = 0.75;
      this.astralStarSeeds.push({
        baseX: bx,
        baseY: by,
        baseZ: bz,
        speed: 0.08 + (i % 5) * 0.032,
        phase: i * 1.15,
        size: sz,
        twinkleSpeed: 1.4 + (i % 7) * 0.28,
      });
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    starGeo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));

    this.astralStarMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xff6274) },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aAlpha;
        varying float vAlpha;
        uniform float uPixelRatio;
        void main() {
          vAlpha = aAlpha;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(aSize * uPixelRatio * (6.2 / max(1.0, -mvPos.z)), 1.4, 5.2);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying float vAlpha;
        void main() {
          vec2 c = gl_PointCoord - vec2(0.5);
          float d2 = dot(c, c);
          if (d2 > 0.25) discard;
          float core = exp(-d2 * 26.0);
          vec3 col = mix(uColor, vec3(1.0), 0.55 * core);
          gl_FragColor = vec4(col, core * vAlpha);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.astralStarPoints = new THREE.Points(starGeo, this.astralStarMat);
    this.astralStarPoints.frustumCulled = false;
    this.astralStarGroup.add(this.astralStarPoints);
    this.scene.add(this.astralStarGroup);
  }

  private animateAstralStarField(dt: number): void {
    if (!this.astralStarGroup.visible || !this.astralStarPoints) return;
    const posAttr = this.astralStarPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const alphaAttr = this.astralStarPoints.geometry.getAttribute('aAlpha') as THREE.BufferAttribute;
    for (let i = 0; i < this.astralStarSeeds.length; i++) {
      const item = this.astralStarSeeds[i];
      item.baseY += dt * item.speed;
      if (item.baseY > 11.8) item.baseY = 0.45;
      const x = item.baseX + Math.sin(this.elapsedTotal * 0.42 + item.phase) * 0.16;
      const twinkle = 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(this.elapsedTotal * item.twinkleSpeed + item.phase));
      posAttr.setXYZ(i, x, item.baseY, item.baseZ);
      alphaAttr.setX(i, twinkle * 0.88);
    }
    posAttr.needsUpdate = true;
    alphaAttr.needsUpdate = true;
  }

  private getOrLoadPartyVistaTexture(): THREE.Texture {
    if (this.partyVistaTexture) return this.partyVistaTexture;
    const tex = this.textureLoader.load(ASSET_SLOTS.images.partySetupVista, () => {
      if (!this.disposed && this.phase === 'HUB' && this.hubMode === 'party_setup') {
        setAstralPartyVista(this.astralStage, tex);
        setAstralStageTheme(this.astralStage, this.save.selectedHero);
      }
    });
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = this.isSoftwareGl ? 1 : 4;
    this.partyVistaTexture = tex;
    return tex;
  }

  private buildPartyLineup(): void {
    for (const s of this.partySlots) {
      this.partyGroup.remove(s.rig.root);
    }
    this.partySlots = [];
    const isHw = isHalloweenActive(this.save.halloweenOverride);
    const skin = isHw ? 'halloween' : this.save.selectedSkin;
    const defs: Array<{ id: 'paladin' | 'saint' | 'astrologer'; x: number; z: number }> = [
      { id: 'paladin', x: -2.05, z: -0.35 },
      { id: 'saint', x: 0, z: 0 },
      { id: 'astrologer', x: 2.05, z: -0.35 },
    ];
    for (const d of defs) {
      const rig = buildHeroRig(d.id, skin, this.textures);
      rig.root.position.set(d.x, 0, d.z);
      rig.root.rotation.y = -d.x * 0.08;
      this.partyGroup.add(rig.root);
      const isSelected = d.id === this.save.selectedHero;
      const slot = {
        id: d.id,
        x: d.x,
        z: d.z,
        rig,
        state: (isSelected ? 'pose' : 'idle') as PartyAnimState,
        stateTimer: 0,
        variant: 0,
      };
      this.partySlots.push(slot);

      void assetModelLoader.tryLoadHeroGlb(d.id).then((glb) => {
        if (!this.disposed && glb && this.partySlots.includes(slot)) {
          attachGlbToHeroRig(slot.rig, glb);
          assetModelLoader.playGlbState(
            glb,
            assetModelLoader.mapPartyState(slot.state),
            slot.variant
          );
        }
      });
    }
    this.activePartyHero = this.save.selectedHero;
  }

  private getAstralThemeForHero(): { bg: number; star: number; rim: number } {
    if (this.save.selectedHero === 'saint') {
      return { bg: 0x4f3c14, star: 0xf4c44e, rim: 0xffdf80 };
    }
    if (this.save.selectedHero === 'astrologer') {
      return { bg: 0x142c5c, star: 0x4ba3ff, rim: 0x76beff };
    }
    return { bg: 0x4f131d, star: 0xe83b4c, rim: 0xff6578 };
  }

  private updateOrbitStudioLights(cx: number, cy: number, cz: number, camAngle: number): void {
    const keyAngle = camAngle + 0.58;
    const fillAngle = camAngle - 0.85;
    const rimAngle = camAngle + Math.PI + 0.25;
    this.keyLight.position.set(cx + Math.sin(keyAngle) * 10, 12, cz + Math.cos(keyAngle) * 10);
    this.keyLight.target.position.set(cx, cy, cz);
    this.fillLight.position.set(cx + Math.sin(fillAngle) * 11, 7, cz + Math.cos(fillAngle) * 11);
    this.fillLight.target.position.set(cx, cy, cz);
    this.rimLight.position.set(cx + Math.sin(rimAngle) * 14, 10, cz + Math.cos(rimAngle) * 14);
    this.rimLight.target.position.set(cx, cy, cz);
  }

  private resetCombatLightPositions(): void {
    this.fillLight.position.set(-9, 6, 10);
    this.fillLight.target.position.set(0, 0, 0);
    this.rimLight.position.set(-16, 12, -18);
    this.rimLight.target.position.set(0, 0, 0);
  }

  private applyLuminousAstralAtmosphere(heroThemed: boolean): void {
    const theme = heroThemed
      ? this.getAstralThemeForHero()
      : { bg: 0x182135, star: 0xedd39b, rim: 0xd9b87a };
    const horizonHex = heroThemed ? getAstralHorizonHex(this.save.selectedHero, false) : 0x182135;
    this.sceneBgColor.setHex(horizonHex);
    this.sceneFog.color.setHex(horizonHex);
    this.sceneFog.density = 0.022;
    if (this.astralStarMat) {
      this.astralStarMat.uniforms.uColor.value.setHex(theme.star);
    }
    this.hemiLight.groundColor.setHex(0x665850);
    this.hemiLight.intensity = 1.62;
    this.keyLight.intensity = 1.45;
    this.keyLight.castShadow = false;
    this.fillLight.intensity = 1.16;
    this.rimLight.color.setHex(theme.rim);
    this.rimLight.intensity = 0.96;
  }

  private applyHubBackdropTheme(): void {
    if (this.phase !== 'HUB') return;
    if (this.hubMode === 'none') {
      const voidColor = 0x0b0a09;
      this.sceneBgColor.setHex(voidColor);
      this.sceneFog.color.setHex(voidColor);
      this.sceneFog.density = 0.04;
      this.hemiLight.groundColor.setHex(0x2c221e);
      this.hemiLight.intensity = 0.78;
      this.keyLight.intensity = 1.85;
      this.keyLight.castShadow = false;
      this.fillLight.intensity = 0.72;
      this.rimLight.color.setHex(0xc29e6c);
      this.rimLight.intensity = 0.62;
      this.resetCombatLightPositions();
      this.astralStarGroup.visible = false;
      this.astralGlow.root.visible = false;
      this.astralStage.root.visible = false;
      setAstralPartyVista(this.astralStage, null);
      if (this.heroRig) this.heroRig.root.visible = false;
      this.partyGroup.visible = false;
      this.weaponShowcaseGroup.visible = false;
    } else if (
      this.hubMode === 'character_inspect' ||
      this.hubMode === 'prep_hub' ||
      this.hubMode === 'shop' ||
      this.hubMode === 'bestiary'
    ) {
      this.applyLuminousAstralAtmosphere(true);
      this.astralStarGroup.visible = true;
      this.astralStarGroup.position.set(0, 0, 0);
      this.astralStage.root.visible = !this.inspectConstellationMode;
      this.astralStage.root.position.set(0, 0, 0);
      this.astralStage.root.rotation.y = 0;
      setAstralPartyVista(this.astralStage, null);
      setAstralStageTheme(this.astralStage, this.save.selectedHero);
      this.astralGlow.root.visible = !this.inspectConstellationMode;
      this.astralGlow.root.position.set(0, 0, 0);
      for (const s of this.astralGlow.auraSprites) s.visible = true;
      if (this.heroRig) this.heroRig.root.visible = !this.inspectConstellationMode;
      this.partyGroup.visible = false;
      this.weaponShowcaseGroup.visible = false;
    } else if (this.hubMode === 'weapon_viewer') {
      this.applyLuminousAstralAtmosphere(false);
      this.astralStarGroup.visible = true;
      this.astralStarGroup.position.set(0, 0, 0);
      this.astralStage.root.visible = true;
      this.astralStage.root.position.set(0, 0, 0);
      this.astralStage.root.rotation.y = 0;
      setAstralPartyVista(this.astralStage, null);
      setAstralStageTheme(this.astralStage, this.save.selectedHero);
      this.astralGlow.root.visible = true;
      this.astralGlow.root.position.set(0, 0, 0);
      for (const s of this.astralGlow.auraSprites) s.visible = true;
      if (this.heroRig) this.heroRig.root.visible = false;
      this.partyGroup.visible = false;
      this.weaponShowcaseGroup.visible = true;
    } else if (this.hubMode === 'party_setup') {
      // Match nocturnal indigo-slate sky, dense depth-obscuring horizon mist, and golden dust motes
      const heroTheme = this.getAstralThemeForHero();
      const partyHorizon = getAstralHorizonHex(this.save.selectedHero, true);
      this.sceneBgColor.setHex(partyHorizon);
      this.sceneFog.color.setHex(partyHorizon);
      this.sceneFog.density = 0.024;
      if (this.astralStarMat) {
        this.astralStarMat.uniforms.uColor.value.setHex(0xf2d18a);
      }
      this.hemiLight.groundColor.setHex(0x404c62);
      this.hemiLight.intensity = 1.48;
      this.keyLight.intensity = 1.42;
      this.keyLight.castShadow = false;
      this.fillLight.intensity = 1.08;
      this.rimLight.color.setHex(heroTheme.rim);
      this.rimLight.intensity = 0.92;

      this.astralStarGroup.visible = true;
      this.astralStarGroup.position.set(0, 0, 0);
      this.astralStage.root.visible = true;
      this.astralStage.root.position.set(0, 0, 0);
      this.astralStage.root.rotation.y = 0;
      setAstralPartyVista(this.astralStage, this.getOrLoadPartyVistaTexture());
      setAstralStageTheme(this.astralStage, this.save.selectedHero);
      this.astralGlow.root.visible = true;
      this.astralGlow.root.position.set(0, 0, 0);
      for (const s of this.astralGlow.auraSprites) s.visible = false;
      if (this.heroRig) this.heroRig.root.visible = false;
      this.partyGroup.visible = true;
      this.weaponShowcaseGroup.visible = false;
    }
  }

  private handleAudioUnlock = () => {
    this.audio.unlockAndStartAmbient();
  };

  private async initGraphics(): Promise<void> {
    try {
      if (this.disposed) return;
      this.graphicsBackend = 'WebGL2';

      if (!this.disposed) {
        try {
          const pmrem = new THREE.PMREMGenerator(this.renderer);
          const rt = pmrem.fromScene(new RoomEnvironment(), 0.04);
          if (!this.disposed) {
            this.envRenderTarget = rt;
            this.scene.environment = rt.texture;
          } else {
            rt.dispose();
          }
          pmrem.dispose();
        } catch {
          // Fallback smoothly without environment reflections if unsupported on driver
        }
      }

      if (!this.isSoftwareGl && !this.disposed) {
        try {
          this.renderer.compile(this.scene, this.camera);
        } catch {
          // Non-fatal if driver compiles lazily
        }
      }

      if (this.disposed) return;
      this.rendererReady = true;
      this.lastTime = performance.now();
      this.lastRenderTime = this.lastTime;
      this.emitSnapshot();
      this.scheduleNextFrame();
    } catch {
      this.graphicsBackend = 'WebGL2';
      this.rendererReady = true;
      this.scheduleNextFrame();
    }
  }

  private initHoverIndicators(): void {
    this.aimReticleRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.58, 24),
      new THREE.MeshBasicMaterial({
        color: 0xf3c978,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.aimReticleRing.rotation.x = -Math.PI / 2;
    const innerDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.11, 12),
      new THREE.MeshBasicMaterial({
        color: 0xf3c978,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      })
    );
    innerDot.rotation.x = -Math.PI / 2;
    this.aimReticleGroup.add(this.aimReticleRing, innerDot);
    this.aimReticleGroup.position.y = 0.05;
    this.aimReticleGroup.visible = false;
    this.scene.add(this.aimReticleGroup);

    this.targetHoverRing = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.05, 28),
      new THREE.MeshBasicMaterial({
        color: 0xff5a6e,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.targetHoverRing.rotation.x = -Math.PI / 2;
    this.targetHoverRing.position.y = 0.06;
    this.targetHoverRing.visible = false;
    this.scene.add(this.targetHoverRing);

    // Diegetic 3D Underfoot Ring HUD (zero per-frame mesh allocations)
    const segCount = 16;
    const segAngle = (Math.PI * 1.45) / segCount;
    for (let s = 0; s < segCount; s++) {
      const startA = -Math.PI * 0.72 + s * segAngle;
      const seg = new THREE.Mesh(
        new THREE.RingGeometry(0.9, 1.02, 4, 1, startA, segAngle * 0.82),
        new THREE.MeshBasicMaterial({
          color: 0x4be37b,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      seg.rotation.x = -Math.PI / 2;
      this.diegeticHpSegments.push(seg);
      this.diegeticHudGroup.add(seg);
    }

    this.diegeticDashRing = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 0.82, 28),
      new THREE.MeshBasicMaterial({
        color: 0x5bd4ff,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.diegeticDashRing.rotation.x = -Math.PI / 2;

    this.diegeticMagnetRing = new THREE.Mesh(
      new THREE.RingGeometry(0.98, 1.01, 42),
      new THREE.MeshBasicMaterial({
        color: 0xc2a868,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.diegeticMagnetRing.rotation.x = -Math.PI / 2;
    this.diegeticHudGroup.add(this.diegeticDashRing, this.diegeticMagnetRing);
    this.diegeticHudGroup.position.y = 0.045;
    this.diegeticHudGroup.visible = false;
    this.scene.add(this.diegeticHudGroup);
  }

  private handleResize = () => {
    const w = this.mountEl.clientWidth || window.innerWidth;
    const h = this.mountEl.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.astralStage) {
      resizeAstralReflection(this.astralStage, w, h, this.isSoftwareGl);
    }
  };

  syncSave(newSave: SaveData): void {
    const heroChanged =
      newSave.selectedHero !== this.save.selectedHero ||
      newSave.selectedSkin !== this.save.selectedSkin;
    const zoneOrHwChanged =
      newSave.selectedZone !== this.save.selectedZone ||
      newSave.halloweenOverride !== this.save.halloweenOverride;
    const univWpnChanged = newSave.equippedUniversalWeapon !== this.save.equippedUniversalWeapon;

    this.save = newSave;
    this.audio.setVolume(newSave.soundVolume);
    this.audio.setMusicVolume(newSave.musicVolume ?? 0.7);
    this.audio.setSfxVolume(newSave.sfxVolume ?? 0.85);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && Boolean(newSave.shadowsEnabled);
    if (this.phase === 'PLAYING') {
      this.keyLight.castShadow = !this.isSoftwareGl && Boolean(newSave.shadowsEnabled);
    }
    this.dropManager.setHalloween(isHalloweenActive(newSave.halloweenOverride));

    if (this.heroRig && univWpnChanged) {
      setHeroUniversalWeapon(this.heroRig, newSave.equippedUniversalWeapon);
    }

    if (this.phase === 'HUB') {
      if (zoneOrHwChanged) {
        this.rebuildArenaEnvironment();
        this.buildPartyLineup();
        this.applyHubBackdropTheme();
        setAstralGlowTheme(
          this.astralGlow,
          newSave.selectedHero,
          isHalloweenActive(newSave.halloweenOverride),
          false
        );
      }
      if (heroChanged) {
        const prevHero = this.activePartyHero;
        this.activePartyHero = newSave.selectedHero;
        this.heroSwitchTimer = 0.75;
        this.audio.unlockAndStartAmbient();
        this.audio.playHeroSwitch(newSave.selectedHero);

        let rippleX = 0;
        let rippleZ = 0;
        for (const slot of this.partySlots) {
          if (slot.id === prevHero && slot.id !== newSave.selectedHero) {
            slot.state = 'out';
            slot.stateTimer = 0.55;
            if ((slot.id === 'astrologer' || slot.id === 'saint') && this.hubMode === 'party_setup') {
              this.audio.playBookSlam();
            }
          } else if (slot.id === newSave.selectedHero) {
            slot.state = 'in';
            slot.stateTimer = 0.75;
            slot.variant = (slot.variant + 1) % 2;
            if (this.hubMode === 'party_setup') {
              rippleX = slot.x;
              rippleZ = slot.z;
            }
          } else {
            slot.state = 'idle';
            slot.stateTimer = 0;
          }
        }

        if (newSave.selectedSkin !== this.save.selectedSkin || zoneOrHwChanged) {
          this.buildPartyLineup();
        }

        this.pauseEmote = getDefaultPauseIdle(newSave.selectedHero);
        this.pauseQueuedNextEmote = null;
        this.pauseEmoteTimer = 8.0;
        this.rebuildHeroMesh();
        this.applyHubBackdropTheme();
        setAstralStageTheme(this.astralStage, newSave.selectedHero);
        triggerAstralRipple(this.astralStage, rippleX, rippleZ);
        setAstralGlowTheme(
          this.astralGlow,
          newSave.selectedHero,
          isHalloweenActive(newSave.halloweenOverride),
          true
        );
      }
      this.recomputeStats(true);
    }
    this.emitSnapshot();
  }

  private rebuildHeroMesh(): void {
    if (this.heroRig) {
      this.scene.remove(this.heroRig.root);
    }
    const heroSnap = this.save.selectedHero;
    const isHw = isHalloweenActive(this.save.halloweenOverride);
    const skin = isHw ? 'halloween' : this.save.selectedSkin;
    this.heroRig = buildHeroRig(heroSnap, skin, this.textures);
    setHeroUniversalWeapon(this.heroRig, this.save.equippedUniversalWeapon);
    this.heroRig.root.position.set(this.playerX, 0, this.playerZ);
    if (this.phase === 'HUB') {
      const visibleModes: HubScreenMode[] = ['character_inspect', 'prep_hub', 'shop', 'bestiary'];
      this.heroRig.root.visible = visibleModes.includes(this.hubMode) && !this.inspectConstellationMode;
      if (!heroUsesWeaponInPose(heroSnap, this.pauseEmote)) {
        this.heroRig.weaponDissolve = 0;
      }
    }
    this.scene.add(this.heroRig.root);
    if (this.primaryEvolved && heroSnap === 'paladin' && !this.save.equippedUniversalWeapon) {
      attachPaladinKatana(this.heroRig);
    }

    // Attempt non-blocking hybrid .glb override from /public/models/manifest.json
    void assetModelLoader.tryLoadHeroGlb(heroSnap).then((glb) => {
      if (!this.disposed && glb && this.save.selectedHero === heroSnap && this.heroRig) {
        attachGlbToHeroRig(this.heroRig, glb);
      }
    });
  }

  private rebuildArenaEnvironment(): void {
    for (const chunk of this.loadedChunks.values()) {
      this.arenaGroup.remove(chunk.group);
    }
    this.loadedChunks.clear();
    this.chunkObstacleState.clear();
    this.obstacles.length = 0;
    this.animProps.length = 0;
    this.lastChunkX = Number.NaN;
    this.lastChunkZ = Number.NaN;

    const zone = getZoneDefinition(this.save.selectedZone);
    const isHw = isHalloweenActive(this.save.halloweenOverride);

    const fogColor = isHw ? 0x24130b : zone.fogColor;
    const groundColor = isHw ? 0x211917 : zone.groundColor;
    this.chunkAccentColor = isHw ? 0xff7b29 : zone.accentColor;

    this.sceneBgColor.setHex(fogColor);
    this.sceneFog.color.setHex(fogColor);
    this.sceneFog.density = isHw ? 0.013 : 0.011;

    const zoneFloorMap =
      this.save.selectedZone === 2
        ? this.textures.swampFloor
        : this.save.selectedZone === 3
        ? this.textures.graveyardFloor
        : this.save.selectedZone === 4
        ? this.textures.templeFloor
        : this.save.selectedZone === 5
        ? this.textures.throneFloor
        : this.textures.stoneFloor;

    this.chunkFloorMat?.dispose();
    this.chunkFloorMat = new THREE.MeshStandardMaterial({
      color: groundColor,
      map: zoneFloorMap,
      roughness: this.save.selectedZone === 5 ? 0.54 : this.save.selectedZone === 4 ? 0.72 : 0.88,
      metalness: this.save.selectedZone === 5 ? 0.24 : this.save.selectedZone === 4 ? 0.14 : 0.08,
    });

    this.updateStreamingChunks(true);
  }

  private updateStreamingChunks(force = false): void {
    const pcx = Math.round(this.playerX / CHUNK_SIZE);
    const pcz = Math.round(this.playerZ / CHUNK_SIZE);
    if (!force && pcx === this.lastChunkX && pcz === this.lastChunkZ) return;
    this.lastChunkX = pcx;
    this.lastChunkZ = pcz;

    const isHw = isHalloweenActive(this.save.halloweenOverride);
    const needed = new Set<string>();

    for (let dx = -CHUNK_RADIUS; dx <= CHUNK_RADIUS; dx++) {
      for (let dz = -CHUNK_RADIUS; dz <= CHUNK_RADIUS; dz++) {
        const cx = pcx + dx;
        const cz = pcz + dz;
        const key = `${cx},${cz}`;
        needed.add(key);
        if (!this.loadedChunks.has(key)) {
          const chunkGroup = new THREE.Group();
          const tile = new THREE.Mesh(this.chunkGeo, this.chunkFloorMat);
          tile.position.set(cx * CHUNK_SIZE, 0, cz * CHUNK_SIZE);
          tile.receiveShadow = true;
          chunkGroup.add(tile);

          // Non-blocking gothic cobblestone crossroads & stone plaza patches
          chunkGroup.add(
            buildChunkGroundDecals(cx, cz, CHUNK_SIZE, this.textures, this.save.selectedZone)
          );

          const obstacles = generateChunkObstacles(
            cx,
            cz,
            CHUNK_SIZE,
            isHw,
            this.save.selectedZone
          );
          const animProps: AnimatedProp[] = [];
          for (const obs of obstacles) {
            const savedState = this.chunkObstacleState.get(obs.id);
            if (savedState) {
              if (savedState.destroyed !== undefined) obs.destroyed = savedState.destroyed;
              if (savedState.hp !== undefined) obs.hp = savedState.hp;
              if (savedState.cooldown !== undefined) obs.cooldown = savedState.cooldown;
            }
            if (obs.destroyed) continue;
            const built = buildObstacleMesh(
              obs,
              this.textures,
              this.chunkAccentColor,
              this.save.selectedZone
            );
            chunkGroup.add(built.group);
            if (built.animProp) animProps.push(built.animProp);
          }

          this.arenaGroup.add(chunkGroup);
          this.loadedChunks.set(key, { key, cx, cz, group: chunkGroup, obstacles, animProps });
        }
      }
    }

    // Evict distant chunks while persisting destroyed/cooldown states
    for (const [key, chunk] of this.loadedChunks.entries()) {
      if (!needed.has(key)) {
        for (const obs of chunk.obstacles) {
          this.chunkObstacleState.set(obs.id, {
            hp: obs.hp,
            destroyed: obs.destroyed,
            cooldown: obs.cooldown,
          });
        }
        this.arenaGroup.remove(chunk.group);
        this.loadedChunks.delete(key);
      }
    }

    // Flatten active obstacles & animated props across visible chunks
    this.obstacles = [];
    this.animProps = [];
    for (const chunk of this.loadedChunks.values()) {
      for (const obs of chunk.obstacles) this.obstacles.push(obs);
      for (const prop of chunk.animProps) this.animProps.push(prop);
    }
  }

  private recordBestiaryEncounter(type: EnemyType): void {
    const res = recordEncounterInMap(this.save.bestiary, type);
    if (!res.changed) return;
    this.save = { ...this.save, bestiary: res.next };
    persistSave(this.save);
    this.onSaveUpdate?.(this.save);
  }

  private recordBestiaryKill(type: EnemyType): void {
    const res = recordKillInMap(this.save.bestiary, type);
    if (!res.changed) return;
    this.save = { ...this.save, bestiary: res.next };
    persistSave(this.save);
    this.onSaveUpdate?.(this.save);
  }

  private recordBestiaryTrait(type: EnemyType, traitId: string): void {
    const res = recordTraitInMap(this.save.bestiary, type, traitId);
    if (!res.changed) return;
    this.save = { ...this.save, bestiary: res.next };
    persistSave(this.save);
    this.onSaveUpdate?.(this.save);
  }

  private recomputeStats(healFull = false): void {
    const prevMax = this.stats?.maxHp ?? 180;
    const base = computePlayerStats(this.save.selectedHero, this.save, this.passiveLevels);
    const zone = getZoneDefinition(this.save.selectedZone);
    const debuffFactor = getZoneDebuffFactor(this.save.selectedZone, this.save);

    if (this.phase !== 'HUB' && zone.debuffType === 'curse' && debuffFactor > 0) {
      this.stats = {
        ...base,
        cooldownMult: base.cooldownMult * (1 + zone.debuffStrength * debuffFactor),
        regenPerSec: base.regenPerSec * Math.max(0, 1 - 0.5 * debuffFactor),
      };
    } else {
      this.stats = base;
    }

    if (healFull) {
      this.hp = this.stats.maxHp;
    } else if (this.stats.maxHp > prevMax) {
      this.hp += this.stats.maxHp - prevMax;
    }
    this.falseLivesRemaining = Math.max(this.falseLivesRemaining, this.stats.falseLives);
  }

  startRun(): void {
    if (!isDifficultyUnlocked(this.save, this.save.selectedDifficulty)) {
      this.save = { ...this.save, selectedDifficulty: 3 };
      persistSave(this.save);
      this.onSaveUpdate?.(this.save);
    }
    if (!this.save.visitedZones.includes(this.save.selectedZone)) {
      this.save = {
        ...this.save,
        visitedZones: [...this.save.visitedZones, this.save.selectedZone],
      };
      persistSave(this.save);
      this.onSaveUpdate?.(this.save);
    }

    this.clearRunEntities();
    this.playerX = 0;
    this.playerZ = 0;
    this.playerFacingAngle = 0;
    this.cameraZoom = 1.0;
    this.rebuildArenaEnvironment();
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.arcaneSurgeTimer = 0;
    this.runTime = 0;
    this.runLevel = 1;
    this.xp = 0;
    this.xpToNext = 24;
    this.ultCharge = 35;
    this.ultTimer = 0;
    this.ultCutsceneTimer = 0;
    this.paladinUltBashDone = false;
    this.paladinUltSlashTick = 0;
    this.kills = 0;
    this.runGold = 0;
    this.flowScore = 0;
    this.flowIdleTimer = 0;
    this.enemyAnimTime = 0;
    this.hitStopTimer = 0;
    this.screenShake = 0;
    this.undeadState = false;
    this.primaryLevel = 1;
    this.primaryEvolved = false;
    this.secondaryLevels = {};
    this.secondaryEvolved = {};
    this.passiveLevels = {};
    this.falseLivesRemaining = 0;
    this.falseLivesUsed = 0;
    this.miniBoss1Spawned = false;
    this.miniBoss2Spawned = false;
    this.finalBossTriggered = false;
    this.storyAltarSpawned = false;
    this.storyRelicClaimed = false;
    this.sahurIntroTimer = 0;
    this.sahurPdCastDone = false;
    this.plagueDoctorRef = null;
    this.activeBoss = null;
    this.hoveredEntity = null;
    this.hoveredObstacleId = null;
    this.draftChoices = [];
    this.chestReward = null;
    this.storyLoreKey = null;
    this.cutsceneTextKey = null;
    this.midWaveLineShown = false;
    this.showNarrative(`zone_intro_${this.save.selectedZone}`, 4.6);

    this.astralGlow.root.visible = false;
    this.astralStarGroup.visible = false;
    this.astralStage.root.visible = false;
    setAstralPartyVista(this.astralStage, null);
    this.partyGroup.visible = false;
    this.pauseInspectItem = null;
    this.weaponShowcaseGroup.visible = false;
    this.weaponShowcaseGroup.position.set(0, 0, 0);
    this.arenaGroup.visible = true;
    this.dropManager.setVisible(true);
    this.diegeticHudGroup.visible = true;
    this.hemiLight.groundColor.setHex(0x2c221e);
    this.hemiLight.intensity = 0.78;
    this.keyLight.intensity = 1.85;
    this.keyLight.castShadow = !this.isSoftwareGl && Boolean(this.save.shadowsEnabled);
    this.fillLight.intensity = 0.62;
    this.rimLight.color.setHex(0xc29e6c);
    this.rimLight.intensity = 0.68;
    this.resetCombatLightPositions();
    this.phase = 'PLAYING';
    this.rebuildHeroMesh();
    this.heroRig.root.visible = true;
    this.recomputeStats(true);
    this.aimReticleGroup.visible = true;
    this.input.clearTransient();
    this.audio.setBulletTime(false);
    this.audio.stopForgeAmbience();
    this.audio.setMenuTrack(null);
    this.audio.unlockAndStartAmbient();
    this.audio.setMusicMood('combat', this.save.selectedZone);
    this.emitSnapshot();
  }

  exportActiveRunSnapshot(): ActiveRunSnapshot {
    return {
      savedAt: Date.now(),
      heroId: this.save.selectedHero,
      zoneId: this.save.selectedZone,
      difficulty: this.save.selectedDifficulty,
      runTime: this.runTime,
      runLevel: this.runLevel,
      xp: this.xp,
      xpToNext: this.xpToNext,
      hp: Math.max(1, Math.round(this.hp)),
      kills: this.kills,
      runGold: this.runGold,
      ultCharge: this.ultCharge,
      flowMult: this.getFlowMult(),
      flowProgress: Math.max(0, Math.min(1, this.flowScore / 100)),
      falseLivesUsed: this.falseLivesUsed,
      storyRelicClaimed: this.storyRelicClaimed,
      playerX: this.playerX,
      playerZ: this.playerZ,
      primaryWeaponLevel: this.primaryLevel,
      primaryEvolved: this.primaryEvolved,
      secondaryWeapons: { ...this.secondaryLevels },
      secondaryEvolved: { ...this.secondaryEvolved },
      passives: { ...this.passiveLevels },
      runMaterials: { plague_bone: 0, void_shard: 0, cursed_iron: 0, astral_dust: 0 },
    };
  }

  saveActiveRunToSlot(_slotId: number): boolean {
    // Mid-run manual quicksave disabled: runs may only be saved to slots upon completion
    return false;
  }

  loadActiveRun(savedState: SaveData, activeRun: ActiveRunSnapshot): void {
    this.clearRunEntities();
    const mergedSave: SaveData = {
      ...savedState,
      selectedHero: activeRun.heroId,
      selectedZone: activeRun.zoneId,
      selectedDifficulty: activeRun.difficulty,
    };
    if (!mergedSave.visitedZones.includes(activeRun.zoneId)) {
      mergedSave.visitedZones = [...mergedSave.visitedZones, activeRun.zoneId];
    }
    this.save = mergedSave;
    persistSave(this.save);
    this.onSaveUpdate?.(this.save);

    this.playerX = activeRun.playerX;
    this.playerZ = activeRun.playerZ;
    this.playerFacingAngle = 0;
    this.cameraZoom = 1.0;
    this.rebuildArenaEnvironment();

    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.arcaneSurgeTimer = 0;
    this.runTime = activeRun.runTime;
    this.runLevel = activeRun.runLevel;
    this.xp = activeRun.xp;
    this.xpToNext = activeRun.xpToNext;
    this.ultCharge = activeRun.ultCharge;
    this.ultTimer = 0;
    this.ultCutsceneTimer = 0;
    this.paladinUltBashDone = false;
    this.paladinUltSlashTick = 0;
    this.kills = activeRun.kills;
    this.runGold = activeRun.runGold;
    this.flowScore = Math.max(0, Math.min(100, activeRun.flowProgress * 100));
    this.flowIdleTimer = 0;
    this.enemyAnimTime = 0;
    this.hitStopTimer = 0;
    this.screenShake = 0;
    this.undeadState = false;
    this.primaryLevel = activeRun.primaryWeaponLevel;
    this.primaryEvolved = activeRun.primaryEvolved;
    this.secondaryLevels = { ...activeRun.secondaryWeapons };
    this.secondaryEvolved = { ...activeRun.secondaryEvolved };
    this.passiveLevels = { ...activeRun.passives };
    this.falseLivesUsed = activeRun.falseLivesUsed;
    this.falseLivesRemaining = 0;
    this.miniBoss1Spawned = activeRun.runTime >= 180;
    this.miniBoss2Spawned = activeRun.runTime >= 360;
    this.finalBossTriggered = false;
    this.storyAltarSpawned = activeRun.runTime >= 300;
    this.storyRelicClaimed = activeRun.storyRelicClaimed;
    this.sahurIntroTimer = 0;
    this.sahurPdCastDone = false;
    this.plagueDoctorRef = null;
    this.activeBoss = null;
    this.hoveredEntity = null;
    this.hoveredObstacleId = null;
    this.draftChoices = [];
    this.chestReward = null;
    this.storyLoreKey = null;
    this.cutsceneTextKey = null;
    this.midWaveLineShown = activeRun.runTime >= 90;

    this.astralGlow.root.visible = false;
    this.astralStarGroup.visible = false;
    this.astralStage.root.visible = false;
    setAstralPartyVista(this.astralStage, null);
    this.partyGroup.visible = false;
    this.pauseInspectItem = null;
    this.weaponShowcaseGroup.visible = false;
    this.weaponShowcaseGroup.position.set(0, 0, 0);
    this.arenaGroup.visible = true;
    this.dropManager.setVisible(true);
    this.diegeticHudGroup.visible = true;
    this.hemiLight.groundColor.setHex(0x2c221e);
    this.hemiLight.intensity = 0.78;
    this.keyLight.intensity = 1.85;
    this.keyLight.castShadow = !this.isSoftwareGl && Boolean(this.save.shadowsEnabled);
    this.fillLight.intensity = 0.62;
    this.rimLight.color.setHex(0xc29e6c);
    this.rimLight.intensity = 0.68;
    this.resetCombatLightPositions();

    this.phase = 'PLAYING';
    this.rebuildHeroMesh();
    this.heroRig.root.visible = true;
    this.recomputeStats(false);
    this.hp = Math.min(this.stats.maxHp, Math.max(1, activeRun.hp));
    this.falseLivesRemaining = Math.max(0, this.stats.falseLives - this.falseLivesUsed);

    const zoneDef = getZoneDefinition(this.save.selectedZone);
    for (let k = 0; k < 5; k++) {
      this.spawnEnemy(zoneDef.mobPool[k % zoneDef.mobPool.length], false, false, true);
    }

    this.aimReticleGroup.visible = true;
    this.input.clearTransient();
    this.audio.setBulletTime(false);
    this.audio.stopForgeAmbience();
    this.audio.setMenuTrack(null);
    this.audio.unlockAndStartAmbient();
    this.audio.setMusicMood('combat', this.save.selectedZone);
    this.showNarrative('hud_run_loaded_toast', 2.8);
    this.emitSnapshot();
  }

  returnToHub(): void {
    this.clearRunEntities();
    this.playerX = 0;
    this.playerZ = 0;
    this.cameraZoom = 1.0;
    this.pauseInspectItem = null;
    this.weaponShowcaseGroup.visible = false;
    this.weaponShowcaseGroup.position.set(0, 0, 0);
    this.pauseEmote = getDefaultPauseIdle(this.save.selectedHero);
    this.pauseQueuedNextEmote = null;
    this.rebuildArenaEnvironment();
    this.arenaGroup.visible = false;
    this.dropManager.setVisible(false);
    this.diegeticHudGroup.visible = false;
    this.aimReticleGroup.visible = false;
    this.targetHoverRing.visible = false;
    this.hoveredEntity = null;
    this.phase = 'HUB';
    this.audio.setBulletTime(false);
    this.applyHubBackdropTheme();
    setAstralStageTheme(this.astralStage, this.save.selectedHero);
    setAstralGlowTheme(
      this.astralGlow,
      this.save.selectedHero,
      isHalloweenActive(this.save.halloweenOverride),
      false
    );
    this.audio.stopForgeAmbience();
    this.audio.setMusicMood('menu');
    this.rebuildHeroMesh();
    this.emitSnapshot();
  }

  setHubScreen(mode: HubScreenMode): void {
    this.hubMode = mode;
    if (mode === 'character_inspect' || mode === 'prep_hub' || mode === 'shop' || mode === 'bestiary') {
      this.hubZoom = 1.0;
      this.hubOrbitOffset = 0;
      this.smoothedHubAngle = 0;
      this.smoothedHubDist =
        mode === 'prep_hub' ? 3.55 : mode === 'shop' ? 3.35 : mode === 'bestiary' ? 3.45 : 2.95;
      this.pauseEmote = getDefaultPauseIdle(this.save.selectedHero);
      this.pauseQueuedNextEmote = null;
      this.pauseEmoteTimer = 8.0;
      if (mode === 'character_inspect') {
        this.audio.unlockAndStartAmbient();
        this.audio.playMenuOpen();
      }
    } else if (mode === 'weapon_viewer') {
      this.hubZoom = 1.0;
      this.hubOrbitOffset = 0;
      this.smoothedHubAngle = 0;
      this.smoothedHubDist = 3.2;
      this.audio.unlockAndStartAmbient();
      this.audio.playMenuOpen();
    } else if (mode === 'party_setup') {
      this.hubZoom = 1.0;
      this.hubOrbitOffset = 0;
      this.smoothedHubAngle = 0;
      this.smoothedHubDist = 4.65;
      this.audio.unlockAndStartAmbient();
      this.audio.playHeroSwitch(this.save.selectedHero);
      for (const s of this.partySlots) {
        if (s.id === this.save.selectedHero) {
          s.state = 'in';
          s.stateTimer = 0.75;
        } else {
          s.state = 'idle';
          s.stateTimer = 0;
        }
      }
    }
    this.applyHubBackdropTheme();
  }

  setInspectConstellationMode(active: boolean): void {
    this.inspectConstellationMode = active;
    this.applyHubBackdropTheme();
  }

  setInspectWeapon(weaponKey: ShowcaseItemKey): void {
    this.inspectWeaponKey = weaponKey;
    if (this.weaponShowcaseRig) {
      this.weaponShowcaseGroup.remove(this.weaponShowcaseRig.root);
    }
    this.weaponShowcaseRig = buildWeaponShowcaseModel(weaponKey, this.textures);
    this.weaponShowcaseRig.root.position.set(0, 1.25, 0);
    this.weaponShowcaseGroup.add(this.weaponShowcaseRig.root);
  }

  setPauseInspectItem(itemKey: ShowcaseItemKey | null): void {
    this.pauseInspectItem = itemKey;
    if (this.phase !== 'PAUSED') return;
    if (itemKey === null) {
      this.weaponShowcaseGroup.visible = false;
      this.weaponShowcaseGroup.position.set(0, 0, 0);
      if (this.heroRig) this.heroRig.root.visible = true;
    } else {
      this.setInspectWeapon(itemKey);
      this.weaponShowcaseGroup.position.set(this.playerX, 0, this.playerZ);
      this.weaponShowcaseGroup.visible = true;
      if (this.heroRig) this.heroRig.root.visible = false;
    }
  }

  rotateHubPreview(deltaRad: number): void {
    this.hubOrbitOffset += deltaRad;
  }

  zoomHubPreview(delta: number): void {
    // Scroll zoom is locked ONLY in party_setup (expedition squad selection); allowed in character/weapon/hub menus
    if (this.hubMode === 'party_setup' || this.hubMode === 'none') {
      this.hubZoom = 1.0;
      return;
    }
    this.hubZoom = THREE.MathUtils.clamp(this.hubZoom + delta * 0.1, 0.45, 1.85);
  }

  setMenuMusicTrack(track: MenuTrackId | null): void {
    this.audio.setMenuTrack(track);
  }

  stopAllAudio(): void {
    this.audio.stopSessionAudio();
  }

  playUiClick(): void {
    this.audio.unlockAndStartAmbient();
    this.audio.playClick();
  }

  playUiHover(): void {
    this.audio.playHover();
  }

  notifyInputDevice(device: InputDevice): void {
    if (device === 'gamepad') {
      if (this.input.notifyGamepadActive()) {
        this.emitSnapshot();
      }
    }
  }

  private syncDualSenseContext(): void {
    const zone = getZoneDefinition(this.save.selectedZone);
    const debuffFactor = getZoneDebuffFactor(this.save.selectedZone, this.save);
    tauriBridge.setDualSenseContext({
      heroId: this.save.selectedHero,
      phase: this.phase,
      debuffType: this.phase === 'PLAYING' && debuffFactor > 0 ? zone.debuffType : 'none',
      hpRatio: this.stats?.maxHp > 0 ? Math.max(0, Math.min(1, this.hp / this.stats.maxHp)) : 1,
      ultReady: this.ultCharge >= 100 && this.ultTimer <= 0,
      hapticsEnabled: this.save.hapticsEnabled,
    });
  }

  playForgeSound(): void {
    this.audio.unlockAndStartAmbient();
    this.audio.playForge();
  }

  setShopForgeAudio(active: boolean): void {
    if (active) {
      this.audio.unlockAndStartAmbient();
      this.audio.startForgeAmbience();
    } else {
      this.audio.stopForgeAmbience();
    }
  }

  triggerHeroFlourish(): void {
    this.heroFlourishTimer = 0.65;
    this.audio.unlockAndStartAmbient();
    this.audio.playClick();
  }

  adjustCameraZoom(delta: number): void {
    this.cameraZoom = THREE.MathUtils.clamp(this.cameraZoom + delta, 0.14, 1.45);
    this.emitSnapshot();
  }

  triggerNextPauseEmote(step: -1 | 1 = 1): void {
    const next = getNextHeroIdle(this.save.selectedHero, this.pauseEmote, step);
    this.pauseEmote = next.id;
    this.pauseQueuedNextEmote = null;
    this.pauseEmoteTimer = next.usesWeapon ? 9.8 : 7.5;
    this.audio.playHover();
    if (this.heroRig?.glbHero) {
      assetModelLoader.playGlbState(this.heroRig.glbHero, this.pauseEmote);
    }
    this.emitSnapshot();
  }

  setPauseEmote(poseId: PauseEmoteKind): void {
    this.pauseEmote = poseId;
    this.pauseQueuedNextEmote = null;
    this.pauseEmoteTimer = 9.5;
    this.audio.playClick();
    if (this.heroRig?.glbHero) {
      assetModelLoader.playGlbState(this.heroRig.glbHero, this.pauseEmote);
    }
    this.emitSnapshot();
  }

  rotatePauseCamera(deltaRad: number): void {
    this.pauseOrbitAngle += deltaRad;
  }

  claimStoryRelic(): void {
    if (!this.storyLoreKey) return;
    this.audio.playClick();
    this.storyLoreKey = null;
    this.storyRelicClaimed = true;
    this.runGold += 100;
    this.hp = Math.min(this.stats.maxHp, this.hp + 50);
    if ((this.save.heroRelics[this.save.selectedHero] ?? 0) < 1) {
      this.save.heroRelics[this.save.selectedHero] = 1;
      persistSave(this.save);
    }
    this.phase = 'PLAYING';
    this.emitSnapshot();
  }

  togglePause(): void {
    if (this.pauseToggleGuard > 0) return;
    this.pauseToggleGuard = 0.18;
    if (this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
      this.pauseOrbitAngle = 0;
      this.pauseZoom = 1.0;
      this.smoothedPauseAngle = this.playerFacingAngle;
      this.smoothedPauseDist = 2.9;
      this.pauseInspectItem = null;
      this.weaponShowcaseGroup.visible = false;
      this.weaponShowcaseGroup.position.set(0, 0, 0);
      this.heroRig.root.visible = true;
      this.pauseEmote = getDefaultPauseIdle(this.save.selectedHero);
      this.pauseQueuedNextEmote = null;
      this.pauseEmoteTimer = 8.0;
      this.aimReticleGroup.visible = false;
      this.targetHoverRing.visible = false;

      // Switch to Light-Flooded Infinite Astral Space + 3-Layer Water/Fog/Sky Stage
      this.arenaGroup.visible = false;
      this.dropManager.setVisible(false);
      this.diegeticHudGroup.visible = false;
      this.applyLuminousAstralAtmosphere(true);
      this.astralStarGroup.visible = true;
      this.astralStarGroup.position.set(this.playerX, 0, this.playerZ);
      this.astralStage.root.visible = true;
      this.astralStage.root.position.set(this.playerX, 0, this.playerZ);
      this.astralStage.root.rotation.y = this.playerFacingAngle;
      setAstralPartyVista(this.astralStage, null);
      setAstralStageTheme(this.astralStage, this.save.selectedHero);
      this.astralGlow.root.visible = true;
      this.astralGlow.root.position.set(this.playerX, 0, this.playerZ);
      for (const s of this.astralGlow.auraSprites) s.visible = true;
      setAstralGlowTheme(
        this.astralGlow,
        this.save.selectedHero,
        isHalloweenActive(this.save.halloweenOverride),
        false
      );

      this.weaponManager.setCombatVisualsVisible(false);
      this.heroRig.weaponDissolve = 0;
      this.heroRig.weaponPivot.visible = false;
      this.heroRig.shieldPivot.visible = false;
      for (const e of this.enemies) e.group.visible = false;
      for (const b of this.enemyBullets) b.mesh.visible = false;
      for (const sc of this.saintUltCircles) {
        sc.mesh.visible = false;
        sc.ringMesh.visible = false;
      }
      for (const sd of this.stellarisDomains) sd.group.visible = false;
      if (this.storyAltarObj) this.storyAltarObj.group.visible = false;

      this.audio.setMusicMood('paused');
      this.audio.playMenuOpen();
      if (this.heroRig?.glbHero) {
        assetModelLoader.playGlbState(this.heroRig.glbHero, 'idle');
      }
    } else if (this.phase === 'PAUSED' && !this.storyLoreKey) {
      this.phase = 'PLAYING';
      this.pauseInspectItem = null;
      this.weaponShowcaseGroup.visible = false;
      this.weaponShowcaseGroup.position.set(0, 0, 0);
      this.heroRig.root.visible = true;
      this.pauseEmote = getDefaultPauseIdle(this.save.selectedHero);
      this.pauseQueuedNextEmote = null;
      this.aimReticleGroup.visible = true;

      const zone = getZoneDefinition(this.save.selectedZone);
      const isHw = isHalloweenActive(this.save.halloweenOverride);
      const fogColor = isHw ? 0x24130b : zone.fogColor;
      this.sceneBgColor.setHex(fogColor);
      this.sceneFog.color.setHex(fogColor);
      this.sceneFog.density = isHw ? 0.013 : 0.011;
      this.arenaGroup.visible = true;
      this.dropManager.setVisible(true);
      this.diegeticHudGroup.visible = true;
      this.astralStarGroup.visible = false;
      this.astralStarGroup.position.set(0, 0, 0);
      this.astralStage.root.visible = false;
      this.astralStage.root.position.set(0, 0, 0);
      this.astralStage.root.rotation.y = 0;
      setAstralPartyVista(this.astralStage, null);
      this.astralGlow.root.visible = false;

      this.hemiLight.groundColor.setHex(0x2c221e);
      this.hemiLight.intensity = 0.78;
      this.keyLight.intensity = 1.85;
      this.keyLight.castShadow = !this.isSoftwareGl && Boolean(this.save.shadowsEnabled);
      this.fillLight.intensity = 0.62;
      this.rimLight.color.setHex(0xc29e6c);
      this.rimLight.intensity = 0.62;
      this.resetCombatLightPositions();
      this.weaponManager.setCombatVisualsVisible(
        true,
        this.save.selectedHero === 'saint' && !this.save.equippedUniversalWeapon
      );
      this.heroRig.weaponDissolve = 1;
      this.heroRig.weaponPivot.visible = true;
      this.heroRig.shieldPivot.visible = true;
      for (const e of this.enemies) {
        e.group.visible = true;
        e.group.traverse((obj) => {
          obj.visible = true;
        });
        e.group.updateMatrixWorld(true);
      }
      for (const b of this.enemyBullets) b.mesh.visible = true;
      for (const sc of this.saintUltCircles) {
        sc.mesh.visible = true;
        sc.ringMesh.visible = true;
      }
      for (const sd of this.stellarisDomains) sd.group.visible = true;
      if (this.storyAltarObj) this.storyAltarObj.group.visible = true;

      this.audio.setMusicMood('combat', this.save.selectedZone);
      this.audio.playClick();
      if (this.heroRig?.glbHero) {
        assetModelLoader.playGlbState(this.heroRig.glbHero, 'idle');
      }
    }
    this.input.clearTransient();
    this.emitSnapshot();
  }

  jumpToWaveTime(seconds: number): void {
    if (this.phase !== 'PLAYING' && this.phase !== 'PAUSED') return;
    const wasPaused = this.phase === 'PAUSED';
    this.phase = 'PLAYING';
    this.pauseInspectItem = null;
    this.weaponShowcaseGroup.visible = false;
    this.weaponShowcaseGroup.position.set(0, 0, 0);
    this.heroRig.root.visible = true;
    this.pauseEmote = getDefaultPauseIdle(this.save.selectedHero);
    this.dropManager.setVisible(true);
    if (wasPaused) {
      const zone = getZoneDefinition(this.save.selectedZone);
      const isHw = isHalloweenActive(this.save.halloweenOverride);
      const fogColor = isHw ? 0x24130b : zone.fogColor;
      this.sceneBgColor.setHex(fogColor);
      this.sceneFog.color.setHex(fogColor);
      this.sceneFog.density = isHw ? 0.013 : 0.011;
      this.arenaGroup.visible = true;
      this.diegeticHudGroup.visible = true;
      this.astralStarGroup.visible = false;
      this.astralStage.root.visible = false;
      this.astralGlow.root.visible = false;
      this.keyLight.castShadow = !this.isSoftwareGl && Boolean(this.save.shadowsEnabled);
      this.fillLight.intensity = 0.62;
      this.weaponManager.setCombatVisualsVisible(
        true,
        this.save.selectedHero === 'saint' && !this.save.equippedUniversalWeapon
      );
      this.heroRig.weaponDissolve = 1;
      this.heroRig.weaponPivot.visible = true;
      this.heroRig.shieldPivot.visible = true;
    }
    this.audio.setBulletTime(false);
    this.hemiLight.intensity = 0.78;
    this.rimLight.intensity = 0.62;
    this.resetCombatLightPositions();
    for (const e of this.enemies) {
      e.group.visible = true;
      e.group.traverse((obj) => {
        obj.visible = true;
      });
      e.group.updateMatrixWorld(true);
    }
    for (const b of this.enemyBullets) b.mesh.visible = true;
    if (this.storyAltarObj) this.storyAltarObj.group.visible = true;
    this.runTime = seconds;
    const zone = getZoneDefinition(this.save.selectedZone);
    if (seconds >= 180 && !this.miniBoss1Spawned && seconds < 360) {
      this.miniBoss1Spawned = true;
      this.spawnEnemy(zone.miniBoss1, true, true, true);
    } else if (seconds >= 360 && !this.miniBoss2Spawned && seconds < 600) {
      this.miniBoss1Spawned = true;
      this.miniBoss2Spawned = true;
      this.spawnEnemy(zone.miniBoss2, true, true, true);
    } else if (seconds >= 600 && !this.finalBossTriggered) {
      this.miniBoss1Spawned = true;
      this.miniBoss2Spawned = true;
      this.triggerFinalBossSequence();
    }
    this.emitSnapshot();
  }

  selectDraftChoice(choice: UpgradeChoice): void {
    if (this.phase !== 'LEVEL_UP') return;
    this.audio.playClick();
    this.audio.setBulletTime(false);
    gameEvents.emit('levelup:close', { choiceId: choice.id });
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
    this.audio.playClick();
    this.chestReward = null;
    this.phase = 'PLAYING';
    this.emitSnapshot();
  }

  private showNarrative(key: string, duration = 4.2): void {
    this.narrativeKey = key;
    this.narrativeTimer = duration;
  }

  debugLevelUp(levels = 1): void {
    if (this.phase !== 'PLAYING' && this.phase !== 'PAUSED') return;
    if (this.phase === 'PAUSED') this.togglePause();
    const count = Math.max(1, Math.min(10, levels));
    for (let k = 0; k < count - 1; k++) {
      this.runLevel++;
      this.xpToNext = Math.round(this.xpToNext * 1.28 + 12);
    }
    this.gainXp(this.xpToNext);
    this.emitSnapshot();
  }

  debugFillUlt(): void {
    this.ultCharge = 100;
    this.emitSnapshot();
  }

  debugHealFull(): void {
    this.hp = this.stats.maxHp;
    this.emitSnapshot();
  }

  debugKillAllMobs(): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.isBoss) continue;
      this.handleEnemyDeath(e, i, false);
    }
    this.emitSnapshot();
  }

  debugSpawnEntity(kind: 'mob' | 'elite' | 'chest' | 'altar'): void {
    const zone = getZoneDefinition(this.save.selectedZone);
    const pos = clampPointInsideZone(
      this.playerX + (Math.random() - 0.5) * 6,
      this.playerZ - 5.5,
      1.6,
      this.save.selectedZone,
      this.obstacles
    );
    if (kind === 'chest') {
      this.dropManager.spawnChest(pos.x, pos.z);
    } else if (kind === 'altar') {
      if (this.storyAltarObj) {
        this.disposeObject3DResources(this.storyAltarObj.group);
        this.scene.remove(this.storyAltarObj.group);
        this.storyAltarObj = null;
      }
      this.storyRelicClaimed = false;
      this.spawnStoryAltar();
    } else {
      const type = kind === 'elite' ? zone.mobPool[2] : zone.mobPool[0];
      this.spawnEnemyAt(type, pos.x, pos.z, kind === 'elite', false);
    }
    this.emitSnapshot();
  }

  debugAddCurrency(gold: number, mats: number): void {
    this.save = {
      ...this.save,
      gold: Math.max(0, this.save.gold + gold),
      materials: {
        plague_bone: Math.max(0, (this.save.materials.plague_bone ?? 0) + mats),
        void_shard: Math.max(0, (this.save.materials.void_shard ?? 0) + mats),
        cursed_iron: Math.max(0, (this.save.materials.cursed_iron ?? 0) + mats),
        astral_dust: Math.max(0, (this.save.materials.astral_dust ?? 0) + mats),
      },
    };
    persistSave(this.save);
    this.onSaveUpdate?.(this.save);
    this.emitSnapshot();
  }

  debugUnlockAll(): void {
    const next: SaveData = {
      ...this.save,
      unlockedZones: [1, 2, 3, 4, 5],
      visitedZones: [1, 2, 3, 4, 5],
      unlockedArtifacts: ['ember_heart', 'mire_crown', 'pale_lantern', 'ancestral_seal'],
      zoneRelics: { 2: 5, 3: 5, 4: 5, 5: 5 },
      heroRelics: { paladin: 5, saint: 5, astrologer: 5 },
      metaUpgrades: { hp: 5, speed: 5, damage: 5, crit: 5, magnet: 5, armor: 5 },
      totalKills: Math.max(1200, this.save.totalKills ?? 0),
    };
    this.save = next;
    persistSave(next);
    this.onSaveUpdate?.(next);
    this.recomputeStats(true);
    this.emitSnapshot();
  }

  debugSetTimeScale(scale: number): void {
    this.debugTimeScale = Math.max(0.5, Math.min(4, scale));
    this.emitSnapshot();
  }

  private disposeObject3DResources(root: THREE.Object3D): void {
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
        mesh.geometry.dispose();
      }
      const mat = mesh.material;
      if (Array.isArray(mat)) {
        for (const m of mat) m?.dispose();
      } else if (mat && typeof mat.dispose === 'function') {
        mat.dispose();
      }
    });
  }

  private disposeBulletMesh(mesh: THREE.Mesh): void {
    this.scene.remove(mesh);
    mesh.geometry?.dispose();
    if (Array.isArray(mesh.material)) {
      for (const m of mesh.material) m?.dispose();
    } else {
      mesh.material?.dispose();
    }
  }

  private clearRunEntities(): void {
    for (const e of this.enemies) {
      this.scene.remove(e.group);
      this.disposeObject3DResources(e.group);
    }
    this.enemies.length = 0;
    for (const b of this.enemyBullets) {
      this.disposeBulletMesh(b.mesh);
    }
    this.enemyBullets.length = 0;
    for (const sw of this.shockwaves) {
      this.scene.remove(sw.mesh);
      sw.mesh.geometry.dispose();
      (sw.mesh.material as THREE.Material).dispose();
    }
    this.shockwaves.length = 0;
    for (const sc of this.saintUltCircles) {
      this.scene.remove(sc.mesh);
      this.scene.remove(sc.ringMesh);
      sc.mesh.geometry.dispose();
      (sc.mesh.material as THREE.Material).dispose();
      sc.ringMesh.geometry.dispose();
      (sc.ringMesh.material as THREE.Material).dispose();
    }
    this.saintUltCircles.length = 0;
    for (const sd of this.stellarisDomains) {
      this.scene.remove(sd.group);
      this.disposeObject3DResources(sd.group);
    }
    this.stellarisDomains.length = 0;
    for (const ad of this.astralDecoys) {
      this.scene.remove(ad.group);
      this.disposeObject3DResources(ad.group);
    }
    this.astralDecoys.length = 0;
    for (const tg of this.spawnTelegraphs) {
      this.scene.remove(tg.mesh);
      tg.mesh.geometry.dispose();
      (tg.mesh.material as THREE.Material).dispose();
    }
    this.spawnTelegraphs.length = 0;
    if (this.storyAltarObj) {
      this.disposeObject3DResources(this.storyAltarObj.group);
      this.scene.remove(this.storyAltarObj.group);
      this.storyAltarObj = null;
    }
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
      this.frameId = window.setTimeout(cb, 16);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 4);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 16);
      }
    };
    this.frameId = window.setTimeout(poll, 4);
  }

  private tick = () => {
    if (this.disposed || !this.rendererReady) return;
    try {
      this.input.setUiMode(this.phase !== 'PLAYING' || Boolean(this.storyLoreKey));
      const now = performance.now();

      // Respect optional FPS limit (60 or 120); 240 or 0 run at full native display refresh up to 240+ Hz
      const limit = this.save.fpsLimit;
      if (!this.isSoftwareGl && limit > 0 && limit < 240) {
        const minIntervalMs = 1000 / limit;
        if (now - this.lastRenderTime < minIntervalMs * 0.92) {
          this.scheduleNextFrame();
          return;
        }
      }
      this.lastRenderTime = now;

      const rawDt = Math.min(
        this.phase === 'PLAYING' ? 0.05 : 0.15,
        Math.max(0.0004, (now - this.lastTime) / 1000)
      );
      this.lastTime = now;
      this.elapsedTotal += rawDt;

      if (this.pauseToggleGuard > 0) {
        this.pauseToggleGuard = Math.max(0, this.pauseToggleGuard - rawDt);
      }

      // Smooth rolling FPS measurement (accurate up to 240+ FPS)
      this.fpsFrames++;
      this.fpsAccum += rawDt;
      if (this.fpsAccum >= 0.25) {
        this.fps = Math.round(this.fpsFrames / this.fpsAccum);
        this.fpsFrames = 0;
        this.fpsAccum = 0;
      }

      // Animate interactive arena props in loaded chunks
      for (let i = 0; i < this.animProps.length; i++) {
        const p = this.animProps[i];
        const obs = p.obsId ? this.obstacles.find((o) => o.id === p.obsId) : undefined;
        if (obs?.destroyed) {
          p.mesh.visible = false;
          continue;
        }
        if (obs && (obs.cooldown ?? 0) > 0) {
          obs.cooldown = Math.max(0, (obs.cooldown ?? 0) - rawDt);
        }
        if (p.flame) {
          const cdScale = obs && (obs.cooldown ?? 0) > 0 ? 0.35 : 1.0;
          const s = (0.88 + Math.sin(this.elapsedTotal * 14 + i * 1.7) * 0.16) * cdScale;
          p.flame.scale.set(cdScale, s, cdScale);
        }
        if (p.runeBand) {
          p.runeBand.rotation.y += rawDt * (obs && (obs.cooldown ?? 0) > 0 ? 0.4 : 2.2);
        }
        if (p.shakeTimer && p.shakeTimer > 0) {
          p.shakeTimer = Math.max(0, p.shakeTimer - rawDt);
          p.mesh.rotation.z = Math.sin(this.elapsedTotal * 55) * 0.14 * p.shakeTimer * 4;
        } else {
          p.mesh.rotation.z = 0;
        }
        if (p.hoverRing) {
          const isHovered = this.hoveredObstacleId !== null && p.obsId === this.hoveredObstacleId;
          const mat = p.hoverRing.material as THREE.MeshBasicMaterial;
          mat.opacity = THREE.MathUtils.lerp(mat.opacity, isHovered ? 0.85 : 0, Math.min(1, rawDt * 12));
          if (isHovered) {
            p.hoverRing.scale.setScalar(1 + Math.sin(this.elapsedTotal * 8) * 0.06);
          }
        }
      }

      if (this.storyAltarObj) {
        this.storyAltarObj.crystal.rotation.y += rawDt * 1.8;
        this.storyAltarObj.crystal.position.y = 1.65 + Math.sin(this.elapsedTotal * 3) * 0.16;
        this.storyAltarObj.ring.rotation.z -= rawDt * 0.9;
      }

      if (this.bannerClearTimer > 0) {
        this.bannerClearTimer -= rawDt;
        if (this.bannerClearTimer <= 0 && this.phase === 'PLAYING') {
          this.cutsceneTextKey = null;
        }
      }
      if (this.narrativeTimer > 0) {
        this.narrativeTimer -= rawDt;
        if (this.narrativeTimer <= 0) {
          this.narrativeKey = null;
        }
      }

      const simDt = this.save.showDebugControls ? rawDt * this.debugTimeScale : rawDt;

      if (this.phase === 'HUB') {
        this.updateHubCameraAndPreview(rawDt);
      } else if (this.phase === 'PLAYING') {
        if (this.hitStopTimer > 0) {
          this.hitStopTimer = Math.max(0, this.hitStopTimer - rawDt);
        } else {
          this.updateGameplay(simDt);
        }
        this.updateSpawnTelegraphs(simDt);
      } else if (this.phase === 'LEVEL_UP') {
        this.updateBulletTimeLevelUp(rawDt);
      } else if (this.phase === 'PAUSED' && !this.storyLoreKey) {
        this.updatePauseShowcase(rawDt);
      } else if (this.phase === 'CUTSCENE') {
        this.updateSahurIntroCutscene(rawDt);
      }

      const vfxDt = this.phase === 'LEVEL_UP' ? rawDt * 0.04 : simDt;
      this.updateShockwaves(vfxDt);
      this.updateSaintUltCircles(vfxDt);
      this.updateStellarisDomains(vfxDt);
      this.damageNumbers.update(
        vfxDt,
        this.camera,
        this.mountEl.clientWidth || window.innerWidth,
        this.mountEl.clientHeight || window.innerHeight
      );

      this.scene.updateMatrixWorld(true);
      this.renderer.render(this.scene, this.camera);

      this.snapshotTimer += rawDt;
      if (this.snapshotTimer >= 0.08) {
        this.snapshotTimer = 0;
        this.syncDualSenseContext();
        this.emitSnapshot();
      }
    } catch (err) {
      console.error('[GameEngine.tick]', err);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.scheduleNextFrame();
    }
  };

  private updateHubCameraAndPreview(dt: number): void {
    const inp = this.input.poll(this.camera, 0, 0);
    this.arenaGroup.visible = false;

    if (this.hubMode === 'none') {
      return;
    }

    if (this.heroFlourishTimer > 0) {
      this.heroFlourishTimer = Math.max(0, this.heroFlourishTimer - dt);
    }
    if (this.heroSwitchTimer > 0) {
      this.heroSwitchTimer = Math.max(0, this.heroSwitchTimer - dt);
    }

    // Zoom locked ONLY in party_setup; enabled on character inspect, prep hub, weapon viewer, shop & bestiary
    if (this.hubMode === 'party_setup') {
      this.hubZoom = 1.0;
    } else if (!this.inspectConstellationMode && Math.abs(inp.zoomDelta) > 0.001) {
      this.hubZoom = THREE.MathUtils.clamp(this.hubZoom + inp.zoomDelta * 0.1, 0.45, 1.85);
    }

    animateAstralGroundGlow(this.astralGlow, this.elapsedTotal, dt);
    this.animateAstralStarField(dt);
    const activeHeroSlot =
      this.hubMode === 'party_setup'
        ? this.partySlots.find((s) => s.id === this.save.selectedHero)
        : undefined;
    animateAstralStage(
      this.astralStage,
      this.elapsedTotal,
      dt,
      activeHeroSlot ? activeHeroSlot.x : 0,
      activeHeroSlot ? activeHeroSlot.z : 0,
      Boolean(this.save.waterShadersEnabled) && !this.save.lowVfx
    );

    if (this.hubMode === 'weapon_viewer') {
      const targetDist = 3.2 * this.hubZoom;
      const polar = stepPolarOrbit(this.smoothedHubAngle, this.hubOrbitOffset, this.smoothedHubDist, targetDist, 10, dt);
      this.smoothedHubAngle = polar.angle;
      this.smoothedHubDist = polar.dist;
      const camPos = computePolarCameraPosition(0, 0, polar.angle, polar.dist);
      this.camera.position.x = camPos.x;
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 1.38, 10, dt);
      this.camera.position.z = camPos.z;
      this.camTarget.set(0, 1.25, 0);
      this.camera.lookAt(this.camTarget);
      this.updateOrbitStudioLights(0, 1.2, 0, polar.angle);
      if (this.weaponShowcaseRig) {
        this.weaponShowcaseRig.innerSpin.rotation.y += dt * 0.65;
        this.weaponShowcaseRig.root.position.y = 1.25 + Math.sin(this.elapsedTotal * 1.6) * 0.04;
      }
      return;
    }

    if (this.hubMode === 'party_setup') {
      const activeSlot = this.partySlots.find((s) => s.id === this.save.selectedHero);
      const targetX = activeSlot ? activeSlot.x : 0;
      const targetZ = activeSlot ? activeSlot.z : 0;

      // Move upward underglow & rising particles cleanly beneath the selected character
      this.astralGlow.root.position.x = THREE.MathUtils.damp(this.astralGlow.root.position.x, targetX, 10, dt);
      this.astralGlow.root.position.z = THREE.MathUtils.damp(this.astralGlow.root.position.z, targetZ, 10, dt);

      // Update In / Pose / Out / Idle state timers on all 3 heroes in the Astral Party Lineup
      for (const slot of this.partySlots) {
        if (slot.stateTimer > 0) {
          slot.stateTimer = Math.max(0, slot.stateTimer - dt);
          if (slot.stateTimer <= 0) {
            if (slot.state === 'in') slot.state = 'pose';
            else if (slot.state === 'out') slot.state = 'idle';
          }
        }
        if (slot.rig.glbHero) {
          assetModelLoader.playGlbState(
            slot.rig.glbHero,
            assetModelLoader.mapPartyState(slot.state),
            slot.variant
          );
        }
        animateHeroRig(slot.rig, {
          time: this.elapsedTotal,
          dt,
          speedRatio: 0,
          attackPulse: 0,
          ultTimer: 0,
          switchTimer: slot.state === 'in' ? slot.stateTimer : 0,
          partyState: slot.state,
          partyVariant: slot.variant,
          heroId: slot.id,
        });
      }

      // Pan and subtly turn camera toward the selected hero so lineup and background panorama glide smoothly together
      const targetDist = 4.65;
      const baseYaw = Math.atan2(-targetX * 0.62, targetDist);
      const polar = stepPolarOrbit(
        this.smoothedHubAngle,
        baseYaw + this.hubOrbitOffset,
        this.smoothedHubDist,
        targetDist,
        9,
        dt
      );
      this.smoothedHubAngle = polar.angle;
      this.smoothedHubDist = polar.dist;
      this.camTarget.x = THREE.MathUtils.damp(this.camTarget.x, targetX, 8, dt);
      this.camTarget.y = THREE.MathUtils.damp(this.camTarget.y, 1.02, 8, dt);
      this.camTarget.z = THREE.MathUtils.damp(this.camTarget.z, 0, 8, dt);
      const camPos = computePolarCameraPosition(this.camTarget.x, 0, polar.angle, polar.dist);
      this.camera.position.x = camPos.x;
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 1.38, 7, dt);
      this.camera.position.z = camPos.z;
      this.camera.lookAt(this.camTarget);
      this.updateOrbitStudioLights(targetX, 1, 0, polar.angle);
      return;
    }

    // Character Inspect / Prep Hub / Shop / Bestiary Astral Stations (zoom & orbit enabled)
    const stationDist =
      this.hubMode === 'prep_hub'
        ? 3.55
        : this.hubMode === 'shop'
        ? 3.35
        : this.hubMode === 'bestiary'
        ? 3.45
        : 2.95;
    const targetDist = stationDist * this.hubZoom;
    const polar = stepPolarOrbit(this.smoothedHubAngle, this.hubOrbitOffset, this.smoothedHubDist, targetDist, 10, dt);
    this.smoothedHubAngle = polar.angle;
    this.smoothedHubDist = polar.dist;
    const camPos = computePolarCameraPosition(0, 0, polar.angle, polar.dist);

    const closeZoomT = THREE.MathUtils.clamp((1.0 - this.hubZoom) / 0.55, 0, 1);
    const baseCamY = this.hubMode === 'prep_hub' ? 1.24 : this.hubMode === 'character_inspect' ? 1.24 : 1.16;
    const desiredCamY = THREE.MathUtils.lerp(baseCamY, 1.42, closeZoomT);
    const desiredTargetY = THREE.MathUtils.lerp(0.94, 1.22, closeZoomT);

    this.camera.position.x = camPos.x;
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, desiredCamY, 10, dt);
    this.camera.position.z = camPos.z;
    this.camTarget.x = THREE.MathUtils.damp(this.camTarget.x, 0, 10, dt);
    this.camTarget.y = THREE.MathUtils.damp(this.camTarget.y, desiredTargetY, 10, dt);
    this.camTarget.z = THREE.MathUtils.damp(this.camTarget.z, 0, 10, dt);
    this.camera.lookAt(this.camTarget);

    this.updateOrbitStudioLights(0, 1, 0, polar.angle);

    this.heroRig.root.position.set(0, 0, 0);
    this.heroRig.root.rotation.y = 0;

    if (!this.inspectConstellationMode) {
      this.advancePauseEmoteCycle(dt);
    }

    if (this.heroRig.glbHero) {
      assetModelLoader.playGlbState(this.heroRig.glbHero, this.pauseEmote, 0);
    }

    animateHeroRig(this.heroRig, {
      time: this.elapsedTotal,
      dt,
      speedRatio: 0,
      attackPulse: 0,
      ultTimer: 0,
      switchTimer: this.heroSwitchTimer,
      pauseEmote: this.pauseEmote,
      inPause: true,
      heroId: this.save.selectedHero,
      onShieldKnock: () => this.audio.playShieldKnock(),
    });
  }

  private advancePauseEmoteCycle(dt: number): void {
    this.pauseEmoteTimer -= dt;
    if (this.pauseEmoteTimer > 0) return;

    const defaultIdle = getDefaultPauseIdle(this.save.selectedHero);
    if (this.pauseEmote !== defaultIdle) {
      // Always return to calm idle stance and dwell >= 8.5s before starting the next emote
      this.pauseQueuedNextEmote = getNextHeroIdle(this.save.selectedHero, this.pauseEmote, 1).id;
      if (this.pauseQueuedNextEmote === defaultIdle) {
        this.pauseQueuedNextEmote = getNextHeroIdle(this.save.selectedHero, defaultIdle, 1).id;
      }
      this.pauseEmote = defaultIdle;
      this.pauseEmoteTimer = 8.5;
    } else {
      const target =
        this.pauseQueuedNextEmote ?? getNextHeroIdle(this.save.selectedHero, defaultIdle, 1).id;
      this.pauseQueuedNextEmote = null;
      this.pauseEmote = target;
      const usesWeapon = heroUsesWeaponInPose(this.save.selectedHero, target);
      this.pauseEmoteTimer = usesWeapon ? 10.5 : 9.0;
    }
    if (this.heroRig?.glbHero) {
      assetModelLoader.playGlbState(this.heroRig.glbHero, this.pauseEmote);
    }
    this.emitSnapshot();
  }

  private updatePauseShowcase(dt: number): void {
    const inp = this.input.poll(this.camera, this.playerX, this.playerZ);
    if (inp.pausePressed) {
      this.togglePause();
      return;
    }

    if (Math.abs(inp.zoomDelta) > 0.001) {
      this.pauseZoom = THREE.MathUtils.clamp(this.pauseZoom + inp.zoomDelta * 0.1, 0.45, 1.85);
    }

    animateAstralGroundGlow(this.astralGlow, this.elapsedTotal, dt);
    this.animateAstralStarField(dt);
    animateAstralStage(
      this.astralStage,
      this.elapsedTotal,
      dt,
      this.playerX,
      this.playerZ,
      Boolean(this.save.waterShadersEnabled) && !this.save.lowVfx
    );

    if (this.pauseInspectItem !== null) {
      if (this.heroRig) this.heroRig.root.visible = false;
      this.weaponShowcaseGroup.position.set(this.playerX, 0, this.playerZ);
      this.weaponShowcaseGroup.visible = true;
      if (this.weaponShowcaseRig) {
        this.weaponShowcaseRig.innerSpin.rotation.y += dt * 0.65;
        this.weaponShowcaseRig.root.scale.setScalar(0.76);
        this.weaponShowcaseRig.root.position.y = 1.24 + Math.sin(this.elapsedTotal * 1.6) * 0.025;
      }
      const targetAngle = this.playerFacingAngle + this.pauseOrbitAngle;
      const targetDist = 3.35 * this.pauseZoom;
      const polar = stepPolarOrbit(this.smoothedPauseAngle, targetAngle, this.smoothedPauseDist, targetDist, 11, dt);
      this.smoothedPauseAngle = polar.angle;
      this.smoothedPauseDist = polar.dist;
      const camPos = computePolarCameraPosition(this.playerX, this.playerZ, polar.angle, polar.dist);
      this.camera.position.x = camPos.x;
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 1.32, 11, dt);
      this.camera.position.z = camPos.z;
      this.camera.lookAt(this.playerX, 1.22, this.playerZ);
      this.updateOrbitStudioLights(this.playerX, 1.22, this.playerZ, polar.angle);
      return;
    }

    if (this.heroRig) this.heroRig.root.visible = true;
    this.weaponShowcaseGroup.visible = false;

    this.advancePauseEmoteCycle(dt);

    // Smooth polar camera onto centered hero with wheel zoom & drag orbit
    const targetAngle = this.playerFacingAngle + this.pauseOrbitAngle;
    const targetDist = 2.95 * this.pauseZoom;
    const polar = stepPolarOrbit(this.smoothedPauseAngle, targetAngle, this.smoothedPauseDist, targetDist, 11, dt);
    this.smoothedPauseAngle = polar.angle;
    this.smoothedPauseDist = polar.dist;
    const camPos = computePolarCameraPosition(this.playerX, this.playerZ, polar.angle, polar.dist);
    const pauseCloseT = THREE.MathUtils.clamp((1.0 - this.pauseZoom) / 0.55, 0, 1);
    const pauseCamY = THREE.MathUtils.lerp(1.14, 1.38, pauseCloseT);
    const pauseLookY = THREE.MathUtils.lerp(0.92, 1.22, pauseCloseT);
    this.camera.position.x = camPos.x;
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, pauseCamY, 11, dt);
    this.camera.position.z = camPos.z;
    this.camera.lookAt(this.playerX, pauseLookY, this.playerZ);

    this.updateOrbitStudioLights(this.playerX, 0.9, this.playerZ, polar.angle);

    animateHeroRig(this.heroRig, {
      time: this.elapsedTotal,
      dt,
      speedRatio: 0,
      attackPulse: 0,
      ultTimer: 0,
      pauseEmote: this.pauseEmote,
      inPause: true,
      heroId: this.save.selectedHero,
      onShieldKnock: () => this.audio.playShieldKnock(),
    });
  }

  private spawnAstralDecoy(x: number, z: number): void {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.25, 36),
      new THREE.MeshBasicMaterial({
        color: 0x4ba3ff,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.52, 1),
      new THREE.MeshBasicMaterial({
        color: 0x8bd0ff,
        transparent: true,
        opacity: 0.88,
        wireframe: true,
      })
    );
    core.position.y = 1.1;
    grp.add(ring, core);
    this.scene.add(grp);
    this.astralDecoys.push({ x, z, age: 0, maxAge: 1.8, radius: 5.5, group: grp, ring });
  }

  private updateAstralDecoys(dt: number): void {
    for (let i = this.astralDecoys.length - 1; i >= 0; i--) {
      const ad = this.astralDecoys[i];
      ad.age += dt;
      ad.group.rotation.y += dt * 3.8;
      ad.ring.scale.setScalar(1 + Math.sin(ad.age * 9) * 0.14);

      for (let eIdx = 0; eIdx < this.enemies.length; eIdx++) {
        const e = this.enemies[eIdx];
        if (e.isBoss || e.type === 'plague_doctor') continue;
        const dx = ad.x - e.x;
        const dz = ad.z - e.z;
        const d = Math.hypot(dx, dz) || 0.001;
        if (d <= ad.radius) {
          const pull = 3.2 * dt;
          e.x += (dx / d) * pull;
          e.z += (dz / d) * pull;
          e.slowTimer = Math.max(e.slowTimer, 0.35);
        }
      }

      if (ad.age >= ad.maxAge) {
        this.audio.playHeavyImpact();
        this.spawnShockwave(ad.x, ad.z, ad.radius, 0x4ba3ff);
        const burstDmg = 120 * this.stats.damageMult;
        for (let eIdx = this.enemies.length - 1; eIdx >= 0; eIdx--) {
          const e = this.enemies[eIdx];
          if (Math.hypot(e.x - ad.x, e.z - ad.z) <= ad.radius + e.radius) {
            this.applyDamageToEnemy(e, burstDmg, 0, 0, false);
          }
        }
        this.scene.remove(ad.group);
        this.disposeObject3DResources(ad.group);
        this.astralDecoys.splice(i, 1);
      }
    }
  }

  private updateGameplay(rawDt: number): void {
    const inp = this.input.poll(this.camera, this.playerX, this.playerZ);
    if (inp.pausePressed) {
      this.togglePause();
      return;
    }

    // Smooth Mouse-Wheel Camera Zoom down to close-up!
    if (Math.abs(inp.zoomDelta) > 0.001) {
      this.cameraZoom = THREE.MathUtils.clamp(this.cameraZoom + inp.zoomDelta, 0.14, 1.45);
    }

    if (inp.ultPressed && this.ultCharge >= 100 && this.ultTimer <= 0) {
      this.triggerUltimate();
    }

    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - rawDt);
    if (this.dashTimer > 0) this.dashTimer = Math.max(0, this.dashTimer - rawDt);
    if (this.arcaneSurgeTimer > 0) this.arcaneSurgeTimer = Math.max(0, this.arcaneSurgeTimer - rawDt);

    if (inp.dashPressed && this.dashCooldown <= 0) {
      const moveLen = Math.hypot(inp.moveX, inp.moveZ);
      if (this.save.dashToCursor && inp.hasAim) {
        this.dashDirX = inp.aimX;
        this.dashDirZ = inp.aimZ;
      } else if (moveLen > 0.1) {
        this.dashDirX = inp.moveX / moveLen;
        this.dashDirZ = inp.moveZ / moveLen;
      } else if (inp.hasAim) {
        this.dashDirX = inp.aimX;
        this.dashDirZ = inp.aimZ;
      } else {
        this.dashDirX = Math.sin(this.playerFacingAngle);
        this.dashDirZ = Math.cos(this.playerFacingAngle);
      }

      const hero = this.save.selectedHero;
      this.audio.playDash();
      if (this.save.hapticsEnabled) tauriBridge.triggerHaptic('dash');

      if (hero === 'saint') {
        // Saint: Consecrated Surge (radiant holy blink + heal + clear nearby enemy bullets + holy AoE wave)
        this.dashTimer = 0.16;
        this.dashCooldown = 2.6;
        const surged = clampPointInsideZone(
          this.playerX + this.dashDirX * 4.2,
          this.playerZ + this.dashDirZ * 4.2,
          0.68,
          this.save.selectedZone,
          this.obstacles
        );
        this.playerX = surged.x;
        this.playerZ = surged.z;
        const healAmt = Math.round(8 + this.runLevel * 1.4);
        this.hp = Math.min(this.stats.maxHp, this.hp + healAmt);
        this.damageNumbers.spawn(this.playerX, 2.2, this.playerZ, `+${healAmt}`, 'heal');
        if (this.save.hapticsEnabled) tauriBridge.triggerHaptic('heal');
        this.spawnShockwave(this.playerX, this.playerZ, 5.2, 0xf4c44e);
        for (let bi = this.enemyBullets.length - 1; bi >= 0; bi--) {
          const b = this.enemyBullets[bi];
          if (!b.isRollingLog && Math.hypot(b.x - this.playerX, b.z - this.playerZ) <= 5.2) {
            this.disposeBulletMesh(b.mesh);
            this.enemyBullets.splice(bi, 1);
          }
        }
        const waveDmg = 68 * this.stats.damageMult;
        for (let ei = this.enemies.length - 1; ei >= 0; ei--) {
          const e = this.enemies[ei];
          const dx = e.x - this.playerX;
          const dz = e.z - this.playerZ;
          const d = Math.hypot(dx, dz) || 0.001;
          if (d <= 4.8 + e.radius) {
            this.applyDamageToEnemy(e, waveDmg, (dx / d) * 6.5, (dz / d) * 6.5, false);
          }
        }
      } else if (hero === 'astrologer') {
        // Astrologer: Astral Phase (leave an illusory vortex decoy at origin that pulls/slows enemies, then blink)
        this.dashTimer = 0.14;
        this.dashCooldown = 2.4;
        this.spawnAstralDecoy(this.playerX, this.playerZ);
        this.spawnShockwave(this.playerX, this.playerZ, 2.8, 0x4ba3ff);
        const phased = clampPointInsideZone(
          this.playerX + this.dashDirX * 4.9,
          this.playerZ + this.dashDirZ * 4.9,
          0.68,
          this.save.selectedZone,
          this.obstacles
        );
        this.playerX = phased.x;
        this.playerZ = phased.z;
        this.spawnShockwave(this.playerX, this.playerZ, 2.5, 0x76beff);
      } else {
        // Paladin: Bastion Dash (armored forward charge + shield knockback pulse)
        this.dashTimer = 0.22;
        this.dashCooldown = 1.9;
        this.spawnShockwave(this.playerX, this.playerZ, 3.2, 0xe83b4c);
        const bashDmg = 45 * this.stats.damageMult;
        for (let ei = this.enemies.length - 1; ei >= 0; ei--) {
          const e = this.enemies[ei];
          const dx = e.x - this.playerX;
          const dz = e.z - this.playerZ;
          const d = Math.hypot(dx, dz) || 0.001;
          if (d <= 3.2 + e.radius) {
            this.applyDamageToEnemy(e, bashDmg, (dx / d) * 7.5, (dz / d) * 7.5, false);
          }
        }
      }

      let nearEnemies = 0;
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (Math.hypot(e.x - this.playerX, e.z - this.playerZ) <= 4.5 + e.radius) {
          nearEnemies++;
        }
      }
      if (nearEnemies > 0) {
        this.flowScore = Math.min(100, this.flowScore + 12 + nearEnemies * 5);
        this.flowIdleTimer = 0;
      }
      gameEvents.emit('combat:dash', { x: this.playerX, z: this.playerZ, nearEnemies });
    }

    // Flow / Bloodlust progression & decay (rewards staying in dense combat)
    this.flowIdleTimer += rawDt;
    if (this.flowIdleTimer > 2.8) {
      this.flowScore = Math.max(0, this.flowScore - rawDt * 18);
    }

    const worldScale = this.ultCutsceneTimer > 0 ? 0.05 : 1.0;
    const dt = rawDt * worldScale;
    this.enemyAnimTime += dt;
    this.updateAstralDecoys(dt);

    if (this.ultCutsceneTimer > 0) {
      this.ultCutsceneTimer -= rawDt;
      if (this.ultCutsceneTimer <= 0) {
        this.executeUltimateImpact();
      }
    }
    if (this.ultTimer > 0) {
      this.ultTimer -= rawDt;
    }

    if (!this.finalBossTriggered) {
      const zoneDef = getZoneDefinition(this.save.selectedZone);
      this.runTime += dt;
      if (!this.midWaveLineShown && this.runTime >= 90) {
        this.midWaveLineShown = true;
        this.showNarrative(`story_wave_mid_${this.save.selectedZone}`, 4.2);
      }
      if (this.save.selectedZone === 4 && this.runTime >= 300 && !this.storyAltarSpawned) {
        this.spawnStoryAltar();
      }
      if (this.runTime >= 180 && !this.miniBoss1Spawned) {
        this.miniBoss1Spawned = true;
        this.spawnEnemy(zoneDef.miniBoss1, true, true);
      }
      if (this.runTime >= 360 && !this.miniBoss2Spawned) {
        this.miniBoss2Spawned = true;
        this.spawnEnemy(zoneDef.miniBoss2, true, true);
      }
      if (this.runTime >= 600) {
        this.runTime = 600;
        this.triggerFinalBossSequence();
        return;
      }
    }

    const debuffFactor = getZoneDebuffFactor(this.save.selectedZone, this.save);
    const zone = getZoneDefinition(this.save.selectedZone);
    if (debuffFactor > 0 && zone.debuffType === 'miasma') {
      this.debuffTimer += dt;
      if (this.debuffTimer >= 1.5) {
        this.debuffTimer = 0;
        if (!this.save.invulnerable && this.ultTimer <= 0 && this.dashTimer <= 0) {
          this.damagePlayer(zone.debuffStrength * debuffFactor);
          if (this.save.hapticsEnabled) tauriBridge.triggerHaptic('poison');
        }
      }
    } else if (debuffFactor > 0 && zone.debuffType === 'curse') {
      this.coldHapticTimer += dt;
      if (this.coldHapticTimer >= 3.8) {
        this.coldHapticTimer = 0;
        if (this.save.hapticsEnabled) tauriBridge.triggerHaptic('cold');
      }
    }

    if (this.stats.regenPerSec > 0 && this.hp < this.stats.maxHp) {
      this.hp = Math.min(this.stats.maxHp, this.hp + this.stats.regenPerSec * dt);
    }

    // Player infinite world movement & Paladin 2-phase Ultimate (Charge -> Tower Shield Bash)
    const moveMag = Math.hypot(inp.moveX, inp.moveZ);
    const palUltPhase =
      this.save.selectedHero === 'paladin' && this.ultCutsceneTimer <= 0
        ? computePaladinUltPhase(this.ultTimer)
        : 'none';
    const moveSpeed = this.stats.moveSpeed;

    if (palUltPhase === 'charge') {
      if (moveMag > 0.1) {
        this.paladinUltDirX = this.paladinUltDirX * 0.92 + (inp.moveX / moveMag) * 0.08;
        this.paladinUltDirZ = this.paladinUltDirZ * 0.92 + (inp.moveZ / moveMag) * 0.08;
        const dLen = Math.hypot(this.paladinUltDirX, this.paladinUltDirZ) || 1;
        this.paladinUltDirX /= dLen;
        this.paladinUltDirZ /= dLen;
      }
      this.playerX += this.paladinUltDirX * moveSpeed * 2.55 * rawDt;
      this.playerZ += this.paladinUltDirZ * moveSpeed * 2.55 * rawDt;

      this.paladinUltSlashTick -= rawDt;
      if (this.paladinUltSlashTick <= 0) {
        this.paladinUltSlashTick = 0.16;
        const hitX = this.playerX + this.paladinUltDirX * 1.9;
        const hitZ = this.playerZ + this.paladinUltDirZ * 1.9;
        this.spawnShockwave(hitX, hitZ, 3.2, 0xff3b4e);
        const chargeDmg = 95 * this.stats.damageMult;
        for (let i = this.enemies.length - 1; i >= 0; i--) {
          const e = this.enemies[i];
          const dx = e.x - hitX;
          const dz = e.z - hitZ;
          const dist = Math.hypot(dx, dz);
          if (dist <= 3.35 + e.radius) {
            this.applyDamageToEnemy(e, chargeDmg, this.paladinUltDirX * 3.5, this.paladinUltDirZ * 3.5, false);
          }
        }
      }
    } else if (palUltPhase === 'shield_bash') {
      if (!this.paladinUltBashDone) {
        this.paladinUltBashDone = true;
        this.playerX += this.paladinUltDirX * 1.15;
        this.playerZ += this.paladinUltDirZ * 1.15;
        this.audio.playHeavyImpact();
        if (this.save.hapticsEnabled) tauriBridge.triggerHaptic('ult');
        this.screenShake = 1.35;
        this.spawnShockwave(this.playerX, this.playerZ, 9.6, 0xff4444);
        this.spawnShockwave(this.playerX, this.playerZ, 6.8, 0xe8bc66);
        const bashDmg = 195 * this.stats.damageMult;
        for (let i = this.enemies.length - 1; i >= 0; i--) {
          const e = this.enemies[i];
          const dx = e.x - this.playerX;
          const dz = e.z - this.playerZ;
          const d = Math.hypot(dx, dz) || 0.001;
          if (d <= 9.6 + e.radius) {
            const nx = dx / d;
            const nz = dz / d;
            e.x += nx * (e.isBoss ? 1.4 : 4.2);
            e.z += nz * (e.isBoss ? 1.4 : 4.2);
            this.applyDamageToEnemy(e, bashDmg, nx * 10.5, nz * 10.5, false);
          }
        }
      } else if (moveMag > 0.01) {
        this.playerX += inp.moveX * moveSpeed * 0.72 * rawDt;
        this.playerZ += inp.moveZ * moveSpeed * 0.72 * rawDt;
      }
    } else if (this.dashTimer > 0) {
      this.playerX += this.dashDirX * moveSpeed * 2.9 * rawDt;
      this.playerZ += this.dashDirZ * moveSpeed * 2.9 * rawDt;
    } else if (moveMag > 0.01) {
      this.playerX += inp.moveX * moveSpeed * rawDt;
      this.playerZ += inp.moveZ * moveSpeed * rawDt;
    }

    // Stream infinite ground & interactive chunks around player!
    this.updateStreamingChunks(false);

    const activeWalls = getZoneWallRects(this.save.selectedZone, this.playerZ - 64, this.playerZ + 64);
    const pBody = { x: this.playerX, z: this.playerZ, radius: 0.68 };
    resolveActorCollisions(pBody, this.obstacles, Infinity);
    resolveActorWallCollisions(pBody, activeWalls);
    const boundsCfg = getZoneBoundsConfig(this.save.selectedZone);
    if (boundsCfg.boundedX && Math.abs(pBody.x) >= boundsCfg.outerWallExtent - 0.5) {
      const clampedP = clampPointInsideZone(pBody.x, pBody.z, pBody.radius, this.save.selectedZone, []);
      pBody.x = clampedP.x;
      pBody.z = clampedP.z;
    }
    this.playerX = pBody.x;
    this.playerZ = pBody.z;

    // Respect aimMode setting ('cursor' vs 'movement')
    if (this.save.aimMode === 'movement') {
      if (moveMag > 0.1) {
        this.aimX = inp.moveX / moveMag;
        this.aimZ = inp.moveZ / moveMag;
      } else if (inp.hasAim) {
        this.aimX = inp.aimX;
        this.aimZ = inp.aimZ;
      }
    } else if (inp.hasAim) {
      this.aimX = inp.aimX;
      this.aimZ = inp.aimZ;
    } else if (moveMag > 0.1) {
      this.aimX = inp.moveX / moveMag;
      this.aimZ = inp.moveZ / moveMag;
    }

    let walkFacingTarget = this.playerFacingAngle;
    if (palUltPhase !== 'none') {
      walkFacingTarget = Math.atan2(this.paladinUltDirX, this.paladinUltDirZ);
    } else if (this.dashTimer > 0) {
      walkFacingTarget = Math.atan2(this.dashDirX, this.dashDirZ);
    } else if (moveMag > 0.05) {
      walkFacingTarget = Math.atan2(inp.moveX, inp.moveZ);
    }

    let diff = walkFacingTarget - this.playerFacingAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.playerFacingAngle += diff * Math.min(1, rawDt * 16);

    if (this.attackPulse > 0) {
      this.attackPulse = Math.max(0, this.attackPulse - rawDt * 4.5);
    }

    this.heroRig.root.position.set(this.playerX, 0, this.playerZ);
    this.heroRig.root.rotation.y = this.playerFacingAngle;
    if (this.heroRig.glbHero) {
      assetModelLoader.playGlbState(
        this.heroRig.glbHero,
        this.ultTimer > 0 ? 'ult' : moveMag > 0.35 ? 'run' : moveMag > 0.06 ? 'walk' : 'idle'
      );
    }
    animateHeroRig(this.heroRig, {
      time: this.elapsedTotal,
      dt: rawDt,
      speedRatio: Math.min(1, moveMag),
      attackPulse: this.attackPulse,
      ultTimer: this.ultTimer,
      dashTimer: this.dashTimer,
      inCombat: true,
      heroId: this.save.selectedHero,
    });
    setHeroUltReadyVisual(this.heroRig, this.ultCharge >= 100 && this.ultTimer <= 0, this.elapsedTotal);
    setHeroDebuffVisual(this.heroRig, debuffFactor > 0 ? zone.debuffType : 'none', this.elapsedTotal);
    this.updateDiegeticHud(rawDt);

    this.updateWorldHoverAndInteraction(inp);

    if (this.storyAltarObj && !this.storyRelicClaimed) {
      const ad = Math.hypot(this.playerX - this.storyAltarObj.x, this.playerZ - this.storyAltarObj.z);
      if (ad < 2.0 || (ad < 4.5 && (inp.interactPressed || inp.clickWorldPressed))) {
        this.scene.remove(this.storyAltarObj.group);
        this.storyAltarObj = null;
        this.storyLoreKey = `story_${this.save.selectedHero}`;
        this.phase = 'PAUSED';
        this.audio.playLevelUp();
        if (this.save.hapticsEnabled) tauriBridge.triggerHaptic('ult');
        this.emitSnapshot();
        return;
      }
    }

    // Camera follow with smooth mouse-wheel close-up zoom, directional trauma OR Ult cut-in!
    if (this.ultCutsceneTimer > 0 && this.save.ultCutsceneEnabled) {
      const zoomX = this.playerX + Math.sin(this.playerFacingAngle + 0.5) * 4.2;
      const zoomZ = this.playerZ + Math.cos(this.playerFacingAngle + 0.5) * 4.2;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, zoomX, 12, rawDt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 2.3, 12, rawDt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, zoomZ, 12, rawDt);
      this.camera.lookAt(this.playerX, 1.2, this.playerZ);
    } else {
      const trauma = Math.min(1.5, this.screenShake) * Math.min(1.5, this.screenShake);
      const shakeX =
        trauma > 0.001
          ? ((Math.random() - 0.5) * 0.72 + this.traumaDirX * 0.65) * trauma * 1.25
          : 0;
      const shakeZ =
        trauma > 0.001
          ? ((Math.random() - 0.5) * 0.72 + this.traumaDirZ * 0.65) * trauma * 1.25
          : 0;
      this.screenShake = Math.max(0, this.screenShake - rawDt * 2.9);

      const camH = Math.max(1.85, 18.5 * this.cameraZoom);
      const camZOff = Math.max(2.35, 14.5 * this.cameraZoom);
      const lookY = THREE.MathUtils.lerp(1.12, 0.7, Math.min(1, this.cameraZoom));

      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.playerX + shakeX, 10, rawDt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, camH, 10, rawDt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.playerZ + camZOff + shakeZ, 10, rawDt);
      this.camera.lookAt(this.playerX, lookY, this.playerZ);
    }

    this.keyLight.position.set(this.playerX + 18, 28, this.playerZ + 16);
    this.keyLight.target.position.set(this.playerX, 0, this.playerZ);

    this.updateEnemySpawner(dt);

    this.enemyGrid.clear();
    for (let i = 0; i < this.enemies.length; i++) {
      this.enemyGrid.insert(this.enemies[i]);
    }

    const effectiveStats: ComputedPlayerStats =
      this.arcaneSurgeTimer > 0
        ? {
            ...this.stats,
            cooldownMult: this.stats.cooldownMult * 0.74,
            pickupRadius: this.stats.pickupRadius * 1.45,
          }
        : this.stats;

    this.weaponManager.update(
      dt,
      this.elapsedTotal,
      this.save.selectedHero,
      this.playerX,
      this.playerZ,
      this.aimX,
      this.aimZ,
      inp.fireHeld,
      effectiveStats,
      this.primaryLevel,
      this.primaryEvolved,
      this.secondaryLevels,
      this.secondaryEvolved,
      this.enemies,
      this.enemyBullets,
      this.obstacles,
      Infinity,
      (enemy, rawDmg, kx, kz) => this.applyDamageToEnemy(enemy as ActiveEnemy, rawDmg, kx, kz, false),
      () => {
        this.attackPulse = 1.0;
        if (this.save.hapticsEnabled) tauriBridge.triggerHaptic('attack_swing');
      },
      (obs) => this.handleObstacleHit(obs),
      activeWalls,
      this.enemyGrid,
      this.save.equippedUniversalWeapon,
      this.save.lowVfx
    );

    this.updateEnemies(dt, activeWalls);
    this.updateEnemyBullets(dt, activeWalls);

    const flowMult = this.getFlowMult();
    const curseMult = this.isCursesActive() ? 3 : 1;
    this.dropManager.update(
      dt,
      this.elapsedTotal,
      this.playerX,
      this.playerZ,
      effectiveStats.pickupRadius,
      (xpVal) => {
        this.audio.playPickup();
        this.flowScore = Math.min(100, this.flowScore + 2.8);
        this.flowIdleTimer = 0;
        const scaledXp = Math.round(xpVal * flowMult * curseMult);
        gameEvents.emit('pickup:xp', { value: scaledXp });
        this.gainXp(scaledXp);
      },
      (goldVal) => {
        this.audio.playPickup();
        this.flowScore = Math.min(100, this.flowScore + 3.5);
        this.flowIdleTimer = 0;
        const scaledGold = Math.round(goldVal * flowMult * curseMult);
        gameEvents.emit('pickup:gold', { value: scaledGold });
        this.runGold += scaledGold;
      },
      () => this.openChestModal()
    );
  }

  private spawnStoryAltar(): void {
    this.storyAltarSpawned = true;
    const built = buildStoryAltarModel(this.textures);
    const pos = clampPointInsideZone(this.playerX, this.playerZ - 10, 1.4, this.save.selectedZone, this.obstacles);
    built.group.position.set(pos.x, 0, pos.z);
    this.scene.add(built.group);
    this.storyAltarObj = { ...built, x: pos.x, z: pos.z };
    this.spawnShockwave(pos.x, pos.z, 6, 0xc278ff);
  }

  private updateWorldHoverAndInteraction(inp: InputState): void {
    this.aimReticleGroup.visible = true;
    this.aimReticleGroup.position.set(inp.aimWorldX, 0.05, inp.aimWorldZ);
    this.aimReticleGroup.rotation.y = this.elapsedTotal * 1.8;

    let bestHover: HoveredEntityInfo | null = null;
    let hoverRingPos: { x: number; z: number; scale: number; color: number } | null = null;
    this.hoveredObstacleId = null;

    let bestEnemyDist = 1.85;
    let hoveredEnemy: ActiveEnemy | null = null;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      const d = Math.hypot(e.x - inp.aimWorldX, e.z - inp.aimWorldZ);
      if (d <= e.radius + 0.9 && d < bestEnemyDist) {
        bestEnemyDist = d;
        hoveredEnemy = e;
      }
    }

    if (hoveredEnemy) {
      bestHover = {
        kind: hoveredEnemy.isBoss ? 'boss' : 'enemy',
        titleKey: hoveredEnemy.isBoss
          ? hoveredEnemy.type === 'mini_boss_1'
            ? 'boss_mini_1'
            : hoveredEnemy.type === 'mini_boss_2'
            ? 'boss_mini_2'
            : hoveredEnemy.type === 'plague_knight'
            ? 'enemy_plague_knight'
            : hoveredEnemy.type === 'gargoyle'
            ? 'enemy_gargoyle'
            : `boss_${hoveredEnemy.type}`
          : `enemy_${hoveredEnemy.type}`,
        hp: Math.max(0, Math.round(hoveredEnemy.hp)),
        maxHp: hoveredEnemy.maxHp,
        isShielded: hoveredEnemy.type === 'plague_knight',
        isElite: hoveredEnemy.isElite,
      };
      hoverRingPos = {
        x: hoveredEnemy.x,
        z: hoveredEnemy.z,
        scale: hoveredEnemy.radius * 1.25,
        color: hoveredEnemy.isBoss ? 0xff3b5c : 0xffaa44,
      };
    }

    if (!bestHover && this.storyAltarObj) {
      const d = Math.hypot(this.storyAltarObj.x - inp.aimWorldX, this.storyAltarObj.z - inp.aimWorldZ);
      if (d < 2.2) {
        bestHover = { kind: 'altar', titleKey: 'prop_altar', subtitleKey: 'prop_altar_hint', canInteract: true };
        hoverRingPos = { x: this.storyAltarObj.x, z: this.storyAltarObj.z, scale: 1.5, color: 0xc278ff };
      }
    }

    if (!bestHover) {
      const chests = this.dropManager.getChests();
      for (const c of chests) {
        if (c.opened) continue;
        if (Math.hypot(c.x - inp.aimWorldX, c.z - inp.aimWorldZ) < 1.8) {
          bestHover = { kind: 'chest', titleKey: 'prop_chest', subtitleKey: 'prop_chest_hint', canInteract: true };
          hoverRingPos = { x: c.x, z: c.z, scale: 1.35, color: 0xf3c978 };
          break;
        }
      }
    }

    if (!bestHover) {
      for (const obs of this.obstacles) {
        if (
          obs.destroyed ||
          obs.kind === 'pillar' ||
          obs.kind === 'archway' ||
          obs.kind === 'dead_tree' ||
          obs.kind === 'gravestone' ||
          obs.kind === 'iron_fence' ||
          obs.kind === 'cart' ||
          obs.kind === 'swamp_pool' ||
          obs.kind === 'crypt' ||
          obs.kind === 'temple_column' ||
          obs.kind === 'throne_dais'
        ) {
          continue;
        }
        if (Math.hypot(obs.x - inp.aimWorldX, obs.z - inp.aimWorldZ) <= obs.radius + 0.85) {
          this.hoveredObstacleId = obs.id;
          bestHover = {
            kind: obs.kind,
            titleKey: `prop_${obs.kind}`,
            subtitleKey: `prop_${obs.kind}_hint`,
            hp: obs.hp,
            maxHp: obs.maxHp,
            canInteract: (obs.cooldown ?? 0) <= 0,
          };
          break;
        }
      }
    }

    const prevHoverKey = this.hoveredEntity?.titleKey ?? null;
    if (bestHover && bestHover.titleKey !== prevHoverKey) {
      this.audio.playHover();
    }
    this.hoveredEntity = bestHover;
    const retMat = this.aimReticleRing.material as THREE.MeshBasicMaterial;
    retMat.color.setHex(bestHover ? 0xff7043 : 0xf3c978);
    this.aimReticleGroup.scale.setScalar(bestHover ? 1.18 : 1.0);

    if (hoverRingPos) {
      this.targetHoverRing.visible = true;
      this.targetHoverRing.position.set(hoverRingPos.x, 0.06, hoverRingPos.z);
      this.targetHoverRing.scale.setScalar(hoverRingPos.scale + Math.sin(this.elapsedTotal * 10) * 0.05);
      (this.targetHoverRing.material as THREE.MeshBasicMaterial).color.setHex(hoverRingPos.color);
    } else {
      this.targetHoverRing.visible = false;
    }

    if (inp.interactPressed || (inp.clickWorldPressed && this.hoveredObstacleId !== null)) {
      let targetObs: ArenaObstacle | null = null;
      if (this.hoveredObstacleId !== null) {
        const cand = this.obstacles.find((o) => o.id === this.hoveredObstacleId && !o.destroyed);
        if (cand && Math.hypot(cand.x - this.playerX, cand.z - this.playerZ) < 6.5) {
          targetObs = cand;
        }
      }
      if (!targetObs && inp.interactPressed) {
        let nearestD = 4.2;
        for (const o of this.obstacles) {
          if (
            o.destroyed ||
            o.kind === 'pillar' ||
            o.kind === 'archway' ||
            o.kind === 'dead_tree' ||
            o.kind === 'gravestone' ||
            o.kind === 'iron_fence' ||
            o.kind === 'cart' ||
            o.kind === 'swamp_pool' ||
            o.kind === 'crypt' ||
            o.kind === 'temple_column' ||
            o.kind === 'throne_dais'
          ) {
            continue;
          }
          const d = Math.hypot(o.x - this.playerX, o.z - this.playerZ);
          if (d < nearestD) {
            nearestD = d;
            targetObs = o;
          }
        }
      }
      if (targetObs) {
        this.activateInteractiveProp(targetObs);
      }
    }
  }

  private activateInteractiveProp(obs: ArenaObstacle): void {
    if (obs.destroyed) return;
    if (obs.kind === 'obelisk') {
      if ((obs.cooldown ?? 0) > 0) return;
      obs.cooldown = 15;
      this.arcaneSurgeTimer = 8.0;
      this.audio.playLevelUp();
      if (this.save.hapticsEnabled) tauriBridge.triggerHaptic('interact');
      this.spawnShockwave(obs.x, obs.z, 7.5, 0x62b6ff);
      this.damageNumbers.spawn(obs.x, 2.5, obs.z, 'SURGE!', 'heal');
    } else if (obs.kind === 'brazier') {
      if ((obs.cooldown ?? 0) > 0) return;
      obs.cooldown = 8;
      this.audio.playHeavyImpact();
      if (this.save.hapticsEnabled) tauriBridge.triggerHaptic('interact');
      this.spawnShockwave(obs.x, obs.z, 6.2, 0xff6b2b);
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        const dx = e.x - obs.x;
        const dz = e.z - obs.z;
        const d = Math.hypot(dx, dz) || 1;
        if (d <= 6.2 + e.radius) {
          this.applyDamageToEnemy(e, 95 * this.stats.damageMult, (dx / d) * 3.5, (dz / d) * 3.5, false);
        }
      }
    } else if (obs.kind === 'crate' || obs.kind === 'pumpkin' || obs.kind === 'barrel') {
      this.handleObstacleHit(obs);
    }
  }

  private handleObstacleHit(obs: ArenaObstacle): void {
    if (obs.destroyed) return;
    if (obs.kind === 'brazier' && (obs.cooldown ?? 0) <= 0) {
      this.activateInteractiveProp(obs);
      return;
    }
    if (obs.kind !== 'crate' && obs.kind !== 'pumpkin' && obs.kind !== 'barrel') return;

    obs.hp = (obs.hp ?? 1) - 1;
    const prop = this.animProps.find((p) => p.obsId === obs.id);
    if (prop) prop.shakeTimer = 0.25;
    this.audio.playHit(false);

    if (obs.hp <= 0) {
      obs.destroyed = true;
      this.chunkObstacleState.set(obs.id, { hp: 0, destroyed: true });
      this.audio.playBreak();
      if (this.save.hapticsEnabled) tauriBridge.triggerHaptic('interact');
      this.spawnShockwave(obs.x, obs.z, 2.8, obs.kind === 'pumpkin' ? 0xff7b29 : 0xd4a448);
      this.dropManager.spawnXp(obs.x, obs.z, 18);
      this.dropManager.spawnGold(obs.x, obs.z, obs.kind === 'pumpkin' ? 14 : 9);
      this.hp = Math.min(this.stats.maxHp, this.hp + 15);
      this.damageNumbers.spawn(obs.x, 1.5, obs.z, '+15 HP', 'heal');
    }
  }

  private triggerUltimate(): void {
    const hero = this.save.selectedHero;
    this.ultCharge = 0;
    this.ultTimer = hero === 'paladin' ? 4.2 : hero === 'saint' ? 2.6 : 2.8;
    this.paladinUltBashDone = false;
    this.paladinUltSlashTick = 0;
    this.flowScore = Math.min(100, this.flowScore + 25);
    this.flowIdleTimer = 0;
    this.showNarrative(`ult_line_${hero}`, 2.8);
    gameEvents.emit('combat:ult', { heroId: hero, x: this.playerX, z: this.playerZ });

    const inp = this.input.poll(this.camera, this.playerX, this.playerZ);
    const moveLen = Math.hypot(inp.moveX, inp.moveZ);
    if (moveLen > 0.1) {
      this.paladinUltDirX = inp.moveX / moveLen;
      this.paladinUltDirZ = inp.moveZ / moveLen;
    } else if (inp.hasAim) {
      this.paladinUltDirX = this.aimX;
      this.paladinUltDirZ = this.aimZ;
    } else {
      this.paladinUltDirX = Math.sin(this.playerFacingAngle);
      this.paladinUltDirZ = Math.cos(this.playerFacingAngle);
    }

    this.audio.playHeavyImpact();
    if (this.save.hapticsEnabled) tauriBridge.triggerHaptic('ult');
    if (this.save.ultCutsceneEnabled) {
      this.ultCutsceneTimer = 0.75;
    } else {
      this.executeUltimateImpact();
    }
  }

  private executeUltimateImpact(): void {
    const hero = this.save.selectedHero;
    if (hero === 'paladin') {
      // Paladin deals burst damage along charge + massive shield bash slam in phase 2
      this.screenShake = 0.85;
      this.audio.playHeavyImpact();
      this.spawnShockwave(this.playerX, this.playerZ, 4.5, 0xff3b4e);
      return;
    }

    if (hero === 'saint') {
      // Spawn hand-drawn sacred geometric magic circle that charges and explodes outward!
      this.screenShake = 0.7;
      this.audio.playLevelUp();
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({
          color: 0xffe49c,
          map: this.textures.saintUltCircle,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(this.playerX, 0.06, this.playerZ);
      this.scene.add(mesh);

      const ringMesh = new THREE.Mesh(
        new THREE.RingGeometry(0.47, 0.5, 48),
        new THREE.MeshBasicMaterial({
          color: 0xffc75f,
          transparent: true,
          opacity: 0.7,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.set(this.playerX, 0.07, this.playerZ);
      this.scene.add(ringMesh);

      this.saintUltCircles.push({
        mesh,
        ringMesh,
        age: 0,
        exploded: false,
        x: this.playerX,
        z: this.playerZ,
        maxRadius: 15.5,
        dmg: 265 * this.stats.damageMult,
      });
      return;
    }

    // Astrologer Stellaris Phantasm (Mona): astral domain traps enemies in Illusory Bubbles + applies +55% Omen
    this.screenShake = 0.95;
    this.audio.playLevelUp();
    this.audio.playHeavyImpact();
    const radius = STELLARIS_DOMAIN_RADIUS;
    const bubbleDmg = 240 * this.stats.damageMult;
    const bossHitDmg = 190 * this.stats.damageMult;

    this.spawnShockwave(this.playerX, this.playerZ, radius, 0x5da4ff);
    this.spawnShockwave(this.playerX, this.playerZ, radius * 0.65, 0xa86eff);
    this.spawnStellarisDomain(this.playerX, this.playerZ, radius);

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.type === 'plague_doctor') continue;
      const dx = e.x - this.playerX;
      const dz = e.z - this.playerZ;
      const d = Math.hypot(dx, dz);
      if (d <= radius + e.radius) {
        e.omenTimer = Math.max(e.omenTimer, STELLARIS_OMEN_DURATION);
        this.attachOmenMarker(e);
        if (!e.isBoss) {
          e.stasisTimer = STELLARIS_STASIS_DURATION;
          e.omenBurstDmg = bubbleDmg;
          this.attachIllusoryBubble(e);
        } else {
          this.applyDamageToEnemy(e, bossHitDmg, (dx / (d || 1)) * 2.5, (dz / (d || 1)) * 2.5, false, true);
        }
      }
    }
  }

  private spawnStellarisDomain(x: number, z: number, radius: number): void {
    const group = new THREE.Group();
    group.position.set(x, 0.06, z);

    const discMesh = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 48),
      new THREE.MeshBasicMaterial({
        color: 0x3b49d6,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    discMesh.rotation.x = -Math.PI / 2;

    const ringMesh = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.91, radius, 56),
      new THREE.MeshBasicMaterial({
        color: 0x73c4ff,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.02;

    const starMesh = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.34, radius * 0.38, 6),
      new THREE.MeshBasicMaterial({
        color: 0xc298ff,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    starMesh.rotation.x = -Math.PI / 2;
    starMesh.position.y = 0.03;

    group.add(discMesh, ringMesh, starMesh);
    this.scene.add(group);
    this.stellarisDomains.push({
      group,
      discMesh,
      ringMesh,
      starMesh,
      age: 0,
      maxAge: 4.5,
    });
  }

  private updateStellarisDomains(dt: number): void {
    for (let i = this.stellarisDomains.length - 1; i >= 0; i--) {
      const sd = this.stellarisDomains[i];
      sd.age += dt;
      const t = Math.min(1, sd.age / sd.maxAge);
      const fade = t < 0.15 ? t / 0.15 : Math.max(0, 1 - (t - 0.15) / 0.85);
      sd.ringMesh.rotation.z += dt * 0.55;
      sd.starMesh.rotation.z -= dt * 1.1;
      (sd.discMesh.material as THREE.MeshBasicMaterial).opacity = 0.26 * fade;
      (sd.ringMesh.material as THREE.MeshBasicMaterial).opacity = 0.85 * fade;
      (sd.starMesh.material as THREE.MeshBasicMaterial).opacity = 0.8 * fade;
      if (sd.age >= sd.maxAge) {
        this.scene.remove(sd.group);
        this.disposeObject3DResources(sd.group);
        this.stellarisDomains.splice(i, 1);
      }
    }
  }

  private attachIllusoryBubble(e: ActiveEnemy): void {
    if (e.bubbleMesh) return;
    const bubbleRadius = Math.max(0.9, e.radius * 1.48);
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(bubbleRadius, 14, 12),
      new THREE.MeshStandardMaterial({
        color: 0x6ac8ff,
        emissive: 0x3b4be6,
        emissiveIntensity: 0.72,
        roughness: 0.12,
        metalness: 0.25,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      })
    );
    mesh.position.set(0, Math.max(0.85, e.radius * 1.05), 0);
    e.group.add(mesh);
    e.bubbleMesh = mesh;
  }

  private detachIllusoryBubble(e: ActiveEnemy): void {
    if (!e.bubbleMesh) return;
    e.group.remove(e.bubbleMesh);
    e.bubbleMesh.geometry.dispose();
    (e.bubbleMesh.material as THREE.Material).dispose();
    e.bubbleMesh = undefined;
  }

  private attachOmenMarker(e: ActiveEnemy): void {
    if (e.omenMesh) return;
    const omenMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(e.isBoss ? 0.46 : 0.28, 0),
      new THREE.MeshBasicMaterial({
        color: 0xb68eff,
        transparent: true,
        opacity: 0.92,
      })
    );
    omenMesh.position.set(0, e.isBoss ? 3.2 : 2.15, 0);
    e.group.add(omenMesh);
    e.omenMesh = omenMesh;
  }

  private detachOmenMarker(e: ActiveEnemy): void {
    if (!e.omenMesh) return;
    e.group.remove(e.omenMesh);
    e.omenMesh.geometry.dispose();
    (e.omenMesh.material as THREE.Material).dispose();
    e.omenMesh = undefined;
  }

  private popIllusoryBubble(e: ActiveEnemy): void {
    const burstDmg = e.omenBurstDmg > 0 ? e.omenBurstDmg : 220 * this.stats.damageMult;
    const bx = e.x;
    const bz = e.z;
    e.stasisTimer = 0;
    e.group.position.y = 0;
    this.detachIllusoryBubble(e);
    this.audio.playHeavyImpact();
    this.spawnShockwave(bx, bz, STELLARIS_BUBBLE_POP_RADIUS, 0x62b6ff);
    this.spawnShockwave(bx, bz, STELLARIS_BUBBLE_POP_RADIUS * 0.65, 0xa86eff);
    this.damageNumbers.spawn(bx, 2.2, bz, 'OMEN!', 'super');

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const target = this.enemies[i];
      if (!target || target.type === 'plague_doctor') continue;
      const dx = target.x - bx;
      const dz = target.z - bz;
      const dist = Math.hypot(dx, dz) || 0.001;
      if (dist <= STELLARIS_BUBBLE_POP_RADIUS + target.radius) {
        this.applyDamageToEnemy(
          target,
          burstDmg,
          (dx / dist) * 4.5,
          (dz / dist) * 4.5,
          false,
          true
        );
      }
    }
  }

  private triggerFinalBossSequence(): void {
    this.finalBossTriggered = true;
    const zone = getZoneDefinition(this.save.selectedZone);
    this.showNarrative(`boss_taunt_${this.save.selectedZone}`, 4.8);

    if (zone.finalBoss === 'sahur') {
      this.phase = 'CUTSCENE';
      this.cutsceneTextKey = 'cutscene_sahur';
      this.sahurIntroTimer = 3.2;
      this.sahurSkyDropY = 26;
      this.sahurPdCastDone = false;

      const pdPos = clampPointInsideZone(this.playerX + 7, this.playerZ - 5, 2.2, this.save.selectedZone, this.obstacles);
      this.plagueDoctorRef = this.spawnEnemyAt('plague_doctor', pdPos.x, pdPos.z, true, true);
      this.activeBoss = this.spawnEnemyAt('sahur', pdPos.x, pdPos.z, true, true);
      this.activeBoss.group.position.y = this.sahurSkyDropY;
      this.emitSnapshot();
      return;
    }

    const bPos = clampPointInsideZone(this.playerX + 9, this.playerZ - 6, 2.2, this.save.selectedZone, this.obstacles);
    this.activeBoss = this.spawnEnemyAt(zone.finalBoss, bPos.x, bPos.z, true, true);
    this.audio.playSahurThud();
    if (this.save.hapticsEnabled) tauriBridge.triggerHaptic('boss_slam');
    this.screenShake = 1.1;
    this.spawnShockwave(bPos.x, bPos.z, 8, zone.accentColor);
    this.cutsceneTextKey = `boss_intro_${zone.finalBoss}`;
    this.bannerClearTimer = 3.2;
    this.emitSnapshot();
  }

  private updateSahurIntroCutscene(dt: number): void {
    this.sahurIntroTimer -= dt;
    if (this.plagueDoctorRef && this.activeBoss) {
      const tx = this.plagueDoctorRef.x;
      const tz = this.plagueDoctorRef.z;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, tx + 4, 6, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 9.5, 6, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, tz + 12, 6, dt);
      this.camera.lookAt(tx, 1.5, tz);

      if (this.sahurSkyDropY > 0.2) {
        animateEnemyRig(this.plagueDoctorRef.rig, 'plague_doctor', this.elapsedTotal, 0);
        if (!this.sahurPdCastDone && this.sahurIntroTimer < 2.8) {
          this.sahurPdCastDone = true;
          this.recordBestiaryTrait('plague_doctor', 'pd_fan');
          this.spawnShockwave(tx, tz, 4.2, 0x52d669);
          for (let k = -1; k <= 1; k++) {
            const ang = k * 0.35 + Math.PI * 0.5;
            this.spawnEnemyBullet(tx, tz, Math.cos(ang) * 7.5, Math.sin(ang) * 7.5, 0.32, 12, 0x52d669);
          }
        }
      }

      if (this.sahurIntroTimer < 2.2 && this.sahurSkyDropY > 0) {
        this.sahurSkyDropY = Math.max(0, this.sahurSkyDropY - dt * 36);
        this.activeBoss.group.position.y = this.sahurSkyDropY;
        if (this.sahurSkyDropY === 0) {
          this.audio.playSahurThud();
          if (this.save.hapticsEnabled) tauriBridge.triggerHaptic('boss_slam');
          this.screenShake = 1.6;
          this.spawnShockwave(tx, tz, 9, 0x8ac93e);
          this.plagueDoctorRef.group.scale.set(1.8, 0.08, 1.8);
          this.damageNumbers.spawn(tx, 2.2, tz, t(this.save.language, 'treantCrashPopup'), 'super');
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

  private isCursesActive(): boolean {
    return Boolean(this.save.cursesEnabled && (this.save.totalKills ?? 0) >= 1000);
  }

  private getFlowMult(): number {
    return Number((1.0 + (Math.max(0, Math.min(100, this.flowScore)) / 100) * 3.0).toFixed(2));
  }

  private updateDiegeticHud(dt: number): void {
    this.diegeticHudGroup.position.set(this.playerX, 0.045, this.playerZ);
    const hpRatio = Math.max(0, Math.min(1, this.hp / Math.max(1, this.stats.maxHp)));
    const activeSegs = Math.ceil(hpRatio * this.diegeticHpSegments.length);
    for (let i = 0; i < this.diegeticHpSegments.length; i++) {
      const seg = this.diegeticHpSegments[i];
      const mat = seg.material as THREE.MeshBasicMaterial;
      if (i < activeSegs) {
        mat.color.setHex(hpRatio > 0.5 ? 0x52d67c : hpRatio > 0.25 ? 0xe5ad3a : 0xe34b5c);
        mat.opacity = 0.72;
      } else {
        mat.color.setHex(0x2a2422);
        mat.opacity = 0.28;
      }
    }
    const dashReady = this.dashCooldown <= 0.01;
    const dashMat = this.diegeticDashRing.material as THREE.MeshBasicMaterial;
    dashMat.color.setHex(dashReady ? 0x62d4ff : 0x3b4958);
    dashMat.opacity = dashReady ? 0.42 + Math.sin(this.elapsedTotal * 5) * 0.12 : 0.16;

    const magScale = Math.max(1.2, Math.min(3.5, this.stats.pickupRadius * 0.35));
    this.diegeticMagnetRing.scale.setScalar(magScale);
    const magMat = this.diegeticMagnetRing.material as THREE.MeshBasicMaterial;
    magMat.opacity = this.arcaneSurgeTimer > 0 ? 0.36 : 0.12;
    this.diegeticMagnetRing.rotation.z += dt * 0.35;
  }

  private updateBulletTimeLevelUp(rawDt: number): void {
    const dt = rawDt * 0.04;
    const activeWalls = getZoneWallRects(this.save.selectedZone, this.playerZ - 64, this.playerZ + 64);
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.playerX + 1.8, 5, rawDt);
    this.camera.position.y = THREE.MathUtils.damp(
      this.camera.position.y,
      Math.max(4.5, 13.5 * this.cameraZoom),
      5,
      rawDt
    );
    this.camera.position.z = THREE.MathUtils.damp(
      this.camera.position.z,
      this.playerZ + Math.max(5.5, 11.2 * this.cameraZoom),
      5,
      rawDt
    );
    this.camera.lookAt(this.playerX, 0.9, this.playerZ);

    animateHeroRig(this.heroRig, {
      time: this.elapsedTotal,
      dt,
      speedRatio: 0,
      attackPulse: 0,
      ultTimer: this.ultTimer,
      dashTimer: this.dashTimer,
      inCombat: true,
      heroId: this.save.selectedHero,
    });
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      // Freeze enemies cleanly while player chooses an upgrade (no running in place!)
      animateEnemyRig(e.rig, e.type, this.enemyAnimTime + e.id * 0.37, 0, e.actionState);
    }
    this.updateEnemyBullets(dt, activeWalls);
  }

  private updateSpawnTelegraphs(dt: number): void {
    for (let i = this.spawnTelegraphs.length - 1; i >= 0; i--) {
      const tg = this.spawnTelegraphs[i];
      tg.age += dt;
      const p = Math.min(1, tg.age / tg.maxAge);
      const scale = 0.55 + Math.sin(p * Math.PI) * 0.55;
      tg.mesh.scale.setScalar(scale);
      (tg.mesh.material as THREE.MeshBasicMaterial).opacity = 0.25 + p * 0.68;
      if (tg.age >= tg.maxAge) {
        this.scene.remove(tg.mesh);
        tg.mesh.geometry.dispose();
        (tg.mesh.material as THREE.Material).dispose();
        this.spawnTelegraphs.splice(i, 1);
        this.spawnEnemyAt(tg.type, tg.x, tg.z, tg.isElite, tg.isBoss);
      }
    }
  }

  private updateEnemySpawner(dt: number): void {
    const diff = getDifficultyDefinition(this.save.selectedDifficulty);
    const zone = getZoneDefinition(this.save.selectedZone);
    const [mob0, mob1, mob2] = zone.mobPool;
    const maxEnemies = this.finalBossTriggered ? 36 : 95;
    if (this.enemies.length >= maxEnemies) return;

    const curseRate = this.isCursesActive() ? 1.35 : 1.0;
    const progress = Math.min(1, this.runTime / 600);
    const interval = Math.max(0.16, (1.15 - progress * 0.85) / (diff.spawnRateMult * curseRate));
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = interval;
      const batch = this.runTime > 420 ? 3 : this.runTime > 180 ? 2 : 1;
      for (let i = 0; i < batch; i++) {
        let type: EnemyType = mob0;
        const r = Math.random();
        if (this.runTime < 120) {
          type = r < 0.62 ? mob0 : mob1;
        } else if (this.runTime < 300) {
          type = r < 0.35 ? mob0 : r < 0.72 ? mob1 : mob2;
        } else {
          type = r < 0.25 ? mob0 : r < 0.6 ? mob1 : mob2;
        }
        const isElite = this.runTime > 100 && Math.random() < 0.09;
        this.spawnEnemy(type, isElite, false);
      }
    }
  }

  private spawnEnemy(type: EnemyType, isElite: boolean, isBoss: boolean, instant = false): ActiveEnemy | null {
    const zoneId = this.save.selectedZone;
    const bounds = getZoneBoundsConfig(zoneId);
    let rawX: number;
    let rawZ: number;

    if (bounds.boundedX) {
      // Strictly sample within playable corridor / hall bounds for Zones 4 & 5 so mobs never get trapped behind outer walls
      const sign = Math.random() < 0.5 ? 1 : -1;
      rawZ = this.playerZ + sign * (14 + Math.random() * 11);
      const halfW = getZoneHalfWidthAt(zoneId, rawZ);
      const margin = isBoss ? 2.2 : 1.35;
      const safeSpan = Math.max(1.4, halfW - margin);
      rawX = (Math.random() * 2 - 1) * safeSpan;
    } else {
      const ang = Math.random() * Math.PI * 2;
      const dist = 19 + Math.random() * 7;
      rawX = this.playerX + Math.cos(ang) * dist;
      rawZ = this.playerZ + Math.sin(ang) * dist;
    }

    const pos = clampPointInsideZone(rawX, rawZ, isBoss ? 2.1 : 1.0, zoneId, this.obstacles);

    if (!instant && (isElite || isBoss) && this.spawnTelegraphs.length < 18) {
      const color = isBoss ? 0xd9384a : 0xe39b32;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.95, 1.38, 24),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.75,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(pos.x, 0.07, pos.z);
      this.scene.add(ring);
      this.spawnTelegraphs.push({
        mesh: ring,
        x: pos.x,
        z: pos.z,
        age: 0,
        maxAge: 0.65,
        type,
        isElite,
        isBoss,
      });
      return null;
    }

    return this.spawnEnemyAt(type, pos.x, pos.z, isElite, isBoss);
  }

  private spawnEnemyAt(
    type: EnemyType,
    x: number,
    z: number,
    isElite: boolean,
    isBoss: boolean
  ): ActiveEnemy {
    const diff = getDifficultyDefinition(this.save.selectedDifficulty);
    const zoneHpBoost = 1 + (this.save.selectedZone - 1) * 0.25;
    const waveScale = (1 + (this.runTime / 600) * 2.4) * zoneHpBoost;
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
      mire_crawler: 52,
      ash_wraith: 70,
      cinder_imp: 44,
      gargoyle: 130,
      void_stalker: 92,
      astral_sentinel: 148,
      mini_boss_1: 1400,
      mini_boss_2: 2400,
      plague_doctor: 9999,
      sahur: 5200,
      blight_matriarch: 6200,
      ashen_behemoth: 7400,
      blight_archon: 8800,
      void_sovereign: 10800,
    };
    const baseSpeedMap: Record<EnemyType, number> = {
      rat: 4.9,
      skeleton: 3.4,
      fanatic: 3.1,
      plague_knight: 2.5,
      mire_crawler: 3.6,
      ash_wraith: 3.3,
      cinder_imp: 4.7,
      gargoyle: 3.2,
      void_stalker: 4.5,
      astral_sentinel: 2.8,
      mini_boss_1: 3.0,
      mini_boss_2: 2.9,
      plague_doctor: 0,
      sahur: 4.1,
      blight_matriarch: 3.3,
      ashen_behemoth: 3.1,
      blight_archon: 3.4,
      void_sovereign: 3.8,
    };
    const baseDmgMap: Record<EnemyType, number> = {
      rat: 8,
      skeleton: 12,
      fanatic: 15,
      plague_knight: 22,
      mire_crawler: 14,
      ash_wraith: 18,
      cinder_imp: 16,
      gargoyle: 24,
      void_stalker: 26,
      astral_sentinel: 28,
      mini_boss_1: 32,
      mini_boss_2: 38,
      plague_doctor: 20,
      sahur: 46,
      blight_matriarch: 48,
      ashen_behemoth: 54,
      blight_archon: 58,
      void_sovereign: 66,
    };

    const isFinalBossType =
      type === 'sahur' ||
      type === 'blight_matriarch' ||
      type === 'ashen_behemoth' ||
      type === 'blight_archon' ||
      type === 'void_sovereign';

    const curseActive = this.isCursesActive();
    const curseHp = curseActive ? 1.55 : 1.0;
    const curseSpd = curseActive ? 1.15 : 1.0;
    const curseDmg = curseActive ? 1.4 : 1.0;

    const hp = Math.round(
      baseHpMap[type] * waveScale * diff.enemyHpMult * curseHp * (isElite && !isBoss ? 2.4 : 1)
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
      speed: baseSpeedMap[type] * diff.enemySpeedMult * curseSpd,
      damage: baseDmgMap[type] * diff.enemyDmgMult * curseDmg,
      type,
      isElite,
      isBoss,
      phase: 1,
      maxPhases: isFinalBossType ? 2 : 1,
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
      stasisTimer: 0,
      omenTimer: 0,
      omenBurstDmg: 0,
    };
    this.enemies.push(enemy);
    this.recordBestiaryEncounter(type);
    if (isBoss && type !== 'plague_doctor') {
      this.activeBoss = enemy;
    }
    return enemy;
  }

  private updateEnemies(dt: number, walls: ReturnType<typeof getZoneWallRects> = []): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e || e.type === 'plague_doctor') continue;

      if (!Number.isFinite(e.x) || !Number.isFinite(e.z)) {
        e.x = this.playerX + 6;
        e.z = this.playerZ + 6;
      }

      if (e.omenTimer > 0) {
        e.omenTimer = Math.max(0, e.omenTimer - dt);
        if (e.omenMesh) {
          e.omenMesh.rotation.y += dt * 3.8;
          e.omenMesh.rotation.x += dt * 1.9;
        }
        if (e.omenTimer <= 0) {
          this.detachOmenMarker(e);
        }
      }

      if (e.bleedTimer > 0) {
        e.bleedTimer -= dt;
        e.hp -= e.bleedDps * dt;
        if (e.hp <= 0) {
          this.handleEnemyDeath(e, i, false);
          continue;
        }
      }
      if (e.slowTimer > 0) e.slowTimer -= dt;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt * 14);

      const dx = this.playerX - e.x;
      const dz = this.playerZ - e.z;
      const dist = Math.hypot(dx, dz) || 0.001;

      // Despawn non-boss stragglers far outside streamed world and respawn ahead
      if (!e.isBoss && dist > 62) {
        this.scene.remove(e.group);
        this.disposeObject3DResources(e.group);
        this.enemies.splice(i, 1);
        continue;
      }

      // Stasis enemies float inside Mona's Illusory Bubble and cannot chase/attack until hit or expired
      if (e.stasisTimer > 0) {
        e.stasisTimer = Math.max(0, e.stasisTimer - dt);
        e.group.visible = true;
        e.group.position.x = e.x;
        e.group.position.y = 0.72 + Math.sin(this.elapsedTotal * 4.5 + e.id) * 0.14;
        e.group.position.z = e.z;
        if (e.bubbleMesh) {
          e.bubbleMesh.rotation.y += dt * 1.6;
        }
        if (e.stasisTimer <= 0) {
          this.popIllusoryBubble(e);
        }
        continue;
      }

      const aimDirX = dx / dist;
      const aimDirZ = dz / dist;
      const steer = computeZoneSteerDir(this.save.selectedZone, e.x, e.z, this.playerX, this.playerZ);
      const dirX = steer.dirX;
      const dirZ = steer.dirZ;

      e.shieldDirX = aimDirX;
      e.shieldDirZ = aimDirZ;
      e.group.rotation.y = Math.atan2(dirX, dirZ);

      if (e.type === 'sahur') {
        this.updateSahurBoss(e, dt, dirX, dirZ, dist);
      } else if (
        e.type === 'blight_matriarch' ||
        e.type === 'ashen_behemoth' ||
        e.type === 'blight_archon' ||
        e.type === 'void_sovereign'
      ) {
        this.updateZoneBoss(e, dt, dirX, dirZ, aimDirX, aimDirZ, dist, walls);
      } else if (e.type === 'mini_boss_1' || e.type === 'mini_boss_2' || (e.isBoss && !e.type.includes('sahur'))) {
        this.updateMiniBoss(e, dt, dirX, dirZ);
      } else if (e.type === 'fanatic' || e.type === 'ash_wraith' || e.type === 'astral_sentinel' || e.type === 'cinder_imp') {
        e.attackTimer -= dt;
        if (dist > 9.0) {
          const spd = e.speed * (e.slowTimer > 0 ? 0.55 : 1);
          e.x += dirX * spd * dt;
          e.z += dirZ * spd * dt;
        } else if (e.attackTimer <= 0) {
          e.attackTimer = e.type === 'astral_sentinel' ? 2.1 : e.type === 'cinder_imp' ? 2.2 : 2.5;
          const bCol =
            e.type === 'ash_wraith'
              ? 0xff6b2b
              : e.type === 'astral_sentinel'
              ? 0x62b6ff
              : e.type === 'cinder_imp'
              ? 0xff8a24
              : 0xff4d6d;
          this.spawnEnemyBullet(e.x, e.z, aimDirX * 8.8, aimDirZ * 8.8, 0.34, e.damage, bCol);
          if (e.type === 'fanatic') this.recordBestiaryTrait('fanatic', 'fanatic_bolt');
          else if (e.type === 'ash_wraith') this.recordBestiaryTrait('ash_wraith', 'wraith_cast');
          else if (e.type === 'astral_sentinel') this.recordBestiaryTrait('astral_sentinel', 'sentinel_orb');
          else if (e.type === 'cinder_imp') this.recordBestiaryTrait('cinder_imp', 'imp_ember');
        }
      } else {
        const spd = e.speed * (e.slowTimer > 0 ? 0.55 : 1);
        e.x += dirX * spd * dt;
        e.z += dirZ * spd * dt;
        if (dist < 4.5) {
          if (e.type === 'rat') this.recordBestiaryTrait('rat', 'rat_swarm');
          else if (e.type === 'skeleton') this.recordBestiaryTrait('skeleton', 'skeleton_march');
          else if (e.type === 'mire_crawler') this.recordBestiaryTrait('mire_crawler', 'mire_skitter');
          else if (e.type === 'gargoyle') this.recordBestiaryTrait('gargoyle', 'gargoyle_stone');
          else if (e.type === 'void_stalker') this.recordBestiaryTrait('void_stalker', 'stalker_hunt');
        }
      }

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

      const eBody = { x: e.x, z: e.z, radius: e.radius };
      resolveActorCollisions(eBody, this.obstacles, Infinity);
      resolveActorWallCollisions(eBody, walls);
      e.x = Number.isFinite(eBody.x) ? eBody.x : this.playerX + 5;
      e.z = Number.isFinite(eBody.z) ? eBody.z : this.playerZ + 5;

      e.group.visible = true;
      e.group.position.x = e.x;
      e.group.position.y = 0;
      e.group.position.z = e.z;

      animateEnemyRig(e.rig, e.type, this.enemyAnimTime + e.id * 0.37, e.speed, e.actionState);

      const baseScale = e.isElite && !e.isBoss ? 1.28 : 1.0;
      if (e.hitFlash > 0 || (e.rig.hitMeshes[0]?.material as THREE.MeshStandardMaterial | undefined)?.userData.__flashed) {
        const flash = Math.max(0, Math.min(1, Number.isFinite(e.hitFlash) ? e.hitFlash : 0));
        if (flash > 0.02) {
          e.group.scale.set(
            Math.max(0.2, baseScale * (1 + flash * 0.14)),
            Math.max(0.2, baseScale * (1 - flash * 0.16)),
            Math.max(0.2, baseScale * (1 + flash * 0.14))
          );
        } else {
          e.group.scale.setScalar(baseScale);
        }
        for (let m = 0; m < e.rig.hitMeshes.length; m++) {
          const mat = e.rig.hitMeshes[m].material;
          if (mat instanceof THREE.MeshStandardMaterial) {
            if (mat.userData.__baseEmissive === undefined) {
              mat.userData.__baseEmissive = mat.emissive.getHex();
              mat.userData.__baseEmissiveIntensity = mat.emissiveIntensity;
            }
            if (flash > 0.02) {
              mat.emissive.setHex(0xffffff);
              mat.emissiveIntensity = 0.25 + flash * 0.95;
              mat.userData.__flashed = true;
            } else {
              mat.emissive.setHex(mat.userData.__baseEmissive as number);
              mat.emissiveIntensity = mat.userData.__baseEmissiveIntensity as number;
              mat.userData.__flashed = false;
            }
          }
        }
      } else {
        e.group.scale.setScalar(baseScale);
      }

      if (dist < e.radius + 0.72) {
        this.damagePlayer(e.damage * dt * 1.5);
      }
    }
  }

  private updateZoneBoss(
    e: ActiveEnemy,
    dt: number,
    dirX: number,
    dirZ: number,
    aimDirX: number,
    aimDirZ: number,
    dist: number,
    walls: ReturnType<typeof getZoneWallRects> = []
  ): void {
    const bulletColor =
      e.type === 'blight_matriarch'
        ? 0x62d945
        : e.type === 'ashen_behemoth'
        ? 0xff5a1f
        : e.type === 'blight_archon'
        ? 0xa266ff
        : 0xe6355e;

    if (e.phase === 1 && e.hp <= e.maxHp * 0.5) {
      e.phase = 2;
      e.speed *= 1.24;
      this.audio.playSahurThud();
      this.spawnShockwave(e.x, e.z, 10, bulletColor);
      if (e.type === 'blight_matriarch') this.recordBestiaryTrait(e.type, 'matriarch_phase2');
      else if (e.type === 'ashen_behemoth') this.recordBestiaryTrait(e.type, 'behemoth_phase2');
      else if (e.type === 'blight_archon') this.recordBestiaryTrait(e.type, 'archon_phase2');
      else if (e.type === 'void_sovereign') this.recordBestiaryTrait(e.type, 'sovereign_phase2');
    }

    const spd = e.speed * (e.slowTimer > 0 ? 0.65 : 1);
    e.x += dirX * spd * dt;
    e.z += dirZ * spd * dt;

    const diff = getDifficultyDefinition(this.save.selectedDifficulty);
    const bh = diff.bulletHellIntensity;
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.patternIndex = (e.patternIndex + 1) % 3;
      e.attackTimer = (e.phase === 2 ? 1.45 : 2.15) / Math.sqrt(bh);

      if (e.patternIndex === 0) {
        // Radial bullet ring (StopGame Hardmode scales bullet count cleanly)
        if (e.type === 'blight_matriarch') this.recordBestiaryTrait(e.type, 'matriarch_radial');
        else if (e.type === 'ashen_behemoth') this.recordBestiaryTrait(e.type, 'behemoth_radial');
        else if (e.type === 'blight_archon') this.recordBestiaryTrait(e.type, 'archon_radial');
        else if (e.type === 'void_sovereign') this.recordBestiaryTrait(e.type, 'sovereign_radial');

        const baseCount = e.phase === 2 ? 18 : 12;
        const count = Math.round(baseCount * (1 + (bh - 1) * 0.32));
        for (let k = 0; k < count; k++) {
          const ang = this.elapsedTotal + (k * Math.PI * 2) / count;
          this.spawnEnemyBullet(
            e.x,
            e.z,
            Math.cos(ang) * 10.5,
            Math.sin(ang) * 10.5,
            0.4,
            e.damage * 0.85,
            bulletColor
          );
        }
      } else if (e.patternIndex === 1) {
        // Targeted fan volley
        if (e.type === 'blight_matriarch') this.recordBestiaryTrait(e.type, 'matriarch_fan');
        else if (e.type === 'ashen_behemoth') this.recordBestiaryTrait(e.type, 'behemoth_slam');
        else if (e.type === 'blight_archon') this.recordBestiaryTrait(e.type, 'archon_fan');
        else if (e.type === 'void_sovereign') this.recordBestiaryTrait(e.type, 'sovereign_fan');

        const halfSpread = bh >= 2.0 ? 3 : 2;
        const baseAng = Math.atan2(aimDirZ, aimDirX);
        for (let k = -halfSpread; k <= halfSpread; k++) {
          const ang = baseAng + k * 0.2;
          this.spawnEnemyBullet(
            e.x,
            e.z,
            Math.cos(ang) * 13.5,
            Math.sin(ang) * 13.5,
            0.42,
            e.damage * 0.95,
            bulletColor
          );
        }
      } else {
        // Dash shockwave slam
        if (e.type === 'blight_matriarch') this.recordBestiaryTrait(e.type, 'matriarch_dash');
        else if (e.type === 'ashen_behemoth') this.recordBestiaryTrait(e.type, 'behemoth_charge');
        else if (e.type === 'blight_archon') this.recordBestiaryTrait(e.type, 'archon_dash');
        else if (e.type === 'void_sovereign') this.recordBestiaryTrait(e.type, 'sovereign_dash');

        e.x += dirX * 3.2;
        e.z += dirZ * 3.2;
        const lungeBody = { x: e.x, z: e.z, radius: e.radius };
        resolveActorWallCollisions(lungeBody, walls);
        e.x = lungeBody.x;
        e.z = lungeBody.z;
        this.audio.playHeavyImpact();
        this.spawnShockwave(e.x, e.z, 5.2, bulletColor);
        if (dist < 5.5) {
          this.damagePlayer(e.damage * 1.1);
        }
      }
    }
  }

  private updateMiniBoss(
    e: ActiveEnemy,
    dt: number,
    dirX: number,
    dirZ: number
  ): void {
    const diff = getDifficultyDefinition(this.save.selectedDifficulty);
    const spd = e.speed * (e.slowTimer > 0 ? 0.6 : 1);
    e.x += dirX * spd * dt;
    e.z += dirZ * spd * dt;
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.attackTimer = (e.type === 'mini_boss_2' ? 2.2 : 2.8) / Math.sqrt(diff.bulletHellIntensity);
      if (e.type === 'mini_boss_1') this.recordBestiaryTrait('mini_boss_1', 'mini1_ring');
      else if (e.type === 'mini_boss_2') this.recordBestiaryTrait('mini_boss_2', 'mini2_ring');
      const baseCount = e.type === 'mini_boss_2' ? 14 : 8;
      const count = Math.round(baseCount * (1 + (diff.bulletHellIntensity - 1) * 0.25));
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
    if (e.phase === 1 && e.hp <= e.maxHp * 0.5) {
      e.phase = 2;
      e.speed *= 1.25;
      this.audio.playSahurThud();
      this.spawnShockwave(e.x, e.z, 10, 0x8ac93e);
      this.recordBestiaryTrait('sahur', 'treant_phase2');
      for (let m = 0; m < 6; m++) {
        this.spawnEnemy('plague_knight', true, false);
      }
    }

    if (e.actionTimer > 0) {
      e.actionTimer -= dt;
      if (e.actionState === 'spin') {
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
          if (e.patternIndex === 0) {
            this.recordBestiaryTrait('sahur', 'treant_dash');
            e.x += dirX * 4.2;
            e.z += dirZ * 4.2;
            this.spawnShockwave(e.x, e.z, 3.8, 0xd48d2a);
            if (Math.hypot(this.playerX - e.x, this.playerZ - e.z) < 3.8) {
              this.damagePlayer(e.damage);
            }
            this.applySahurSplashToMobs(e.x, e.z, 4.0, e.damage * 2.5);
          } else if (e.patternIndex === 1) {
            this.recordBestiaryTrait('sahur', 'treant_slam');
            const slamX = e.x + dirX * 2;
            const slamZ = e.z + dirZ * 2;
            this.spawnShockwave(slamX, slamZ, 4.8, 0x8ac93e);
            if (this.save.hapticsEnabled) tauriBridge.triggerHaptic('boss_slam');
            if (Math.hypot(this.playerX - slamX, this.playerZ - slamZ) < 4.8) {
              this.damagePlayer(e.damage * 1.15);
            }
            this.applySahurSplashToMobs(slamX, slamZ, 4.8, e.damage * 3);
            for (const obs of this.obstacles) {
              if ((obs.kind === 'crate' || obs.kind === 'pumpkin' || obs.kind === 'barrel') && !obs.destroyed) {
                if (Math.hypot(obs.x - slamX, obs.z - slamZ) < 4.8) {
                  this.handleObstacleHit(obs);
                }
              }
            }
          } else if (e.patternIndex === 2) {
            this.recordBestiaryTrait('sahur', 'treant_whirlwind');
            e.actionState = 'spin';
            e.actionTimer = 1.1;
          } else if (e.patternIndex === 3) {
            this.recordBestiaryTrait('sahur', 'treant_bolts');
            this.spawnEnemyBullet(e.x, e.z, dirX * 15, dirZ * 15, 0.52, e.damage, 0xe08d28);
          } else if (e.patternIndex === 4) {
            this.recordBestiaryTrait('sahur', 'treant_log');
            this.spawnEnemyBullet(e.x, e.z, dirX * 13, dirZ * 13, 0.95, e.damage * 1.2, 0x5c3c22, true, 5);
          } else {
            this.recordBestiaryTrait('sahur', 'treant_ring');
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
                0x7ed94a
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

    e.x += dirX * e.speed * dt;
    e.z += dirZ * e.speed * dt;
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.patternIndex = Math.floor(Math.random() * 6);
      e.comboLeft = e.patternIndex === 0 ? 2 : 2 + Math.floor(Math.random() * 4);
      e.actionState = 'windup';
      e.actionTimer = 0.48;
    }
  }

  private applySahurSplashToMobs(sx: number, sz: number, radius: number, dmg: number): void {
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

  private updateEnemyBullets(dt: number, walls: ReturnType<typeof getZoneWallRects> = []): void {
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
        this.applySahurSplashToMobs(b.x, b.z, b.radius + 0.6, b.damage * dt * 8);
      }

      const wallHit = checkProjectileWallHit(b.x, b.z, b.radius, walls);
      if (wallHit) {
        if (b.isRollingLog && (b.bouncesLeft ?? 0) > 0) {
          b.vx = -b.vx;
          b.bouncesLeft = (b.bouncesLeft ?? 1) - 1;
          this.audio.playHeavyImpact();
        } else {
          this.disposeBulletMesh(b.mesh);
          this.enemyBullets.splice(i, 1);
          continue;
        }
      }

      const obsHit = checkProjectileObstacleHit(b.x, b.z, b.radius, this.obstacles);
      if (obsHit) {
        if (b.isRollingLog && (b.bouncesLeft ?? 0) > 0) {
          const [nvx, nvz] = reflectOffCircle(b.x, b.z, obsHit.x, obsHit.z, b.vx, b.vz, false);
          b.vx = nvx;
          b.vz = nvz;
          b.bouncesLeft = (b.bouncesLeft ?? 1) - 1;
          this.audio.playHeavyImpact();
        } else {
          this.disposeBulletMesh(b.mesh);
          this.enemyBullets.splice(i, 1);
          continue;
        }
      }

      const distToPlayer = Math.hypot(b.x - this.playerX, b.z - this.playerZ);
      if (distToPlayer > 56) {
        if (b.isRollingLog && (b.bouncesLeft ?? 0) > 0) {
          const [nvx, nvz] = reflectOffCircle(b.x, b.z, this.playerX, this.playerZ, b.vx, b.vz, true);
          b.vx = nvx;
          b.vz = nvz;
          b.bouncesLeft = (b.bouncesLeft ?? 1) - 1;
        } else {
          this.disposeBulletMesh(b.mesh);
          this.enemyBullets.splice(i, 1);
          continue;
        }
      }

      if (b.age >= b.maxAge) {
        this.disposeBulletMesh(b.mesh);
        this.enemyBullets.splice(i, 1);
        continue;
      }

      if (distToPlayer <= b.radius + 0.65) {
        this.damagePlayer(b.damage);
        if (!b.isRollingLog) {
          this.disposeBulletMesh(b.mesh);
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
    killedByBoss: boolean,
    fromBubbleShatter = false
  ): void {
    if (enemy.type === 'plague_knight' && !killedByBoss && !fromBubbleShatter && (knockX !== 0 || knockZ !== 0)) {
      const toPlayerX = this.playerX - enemy.x;
      const toPlayerZ = this.playerZ - enemy.z;
      const d = Math.hypot(toPlayerX, toPlayerZ) || 1;
      const dot = (toPlayerX / d) * enemy.shieldDirX + (toPlayerZ / d) * enemy.shieldDirZ;
      if (dot > 0.65 && Math.random() < 0.4) {
        this.recordBestiaryTrait('plague_knight', 'knight_front_shield');
        this.audio.playHit(false);
        this.damageNumbers.spawn(enemy.x, 1.8, enemy.z, 'BLOCK', 'block');
        return;
      }
    }

    if (shouldTriggerBubblePop(enemy.stasisTimer, fromBubbleShatter)) {
      this.popIllusoryBubble(enemy);
    }

    const omenAdjustedDmg = computeStellarisOmenDamage(rawDmg, enemy.omenTimer);
    const roll = killedByBoss
      ? { amount: Math.round(omenAdjustedDmg), tier: 'normal' as const }
      : this.weaponManager.rollCritAndDamage(omenAdjustedDmg, this.stats);

    enemy.hp -= roll.amount;
    enemy.hitFlash = 1;
    if (!enemy.isBoss) {
      const kx = Number.isFinite(knockX) ? Math.max(-2.5, Math.min(2.5, knockX * 0.35)) : 0;
      const kz = Number.isFinite(knockZ) ? Math.max(-2.5, Math.min(2.5, knockZ * 0.35)) : 0;
      enemy.x += kx;
      enemy.z += kz;
    }

    if (!killedByBoss) {
      this.audio.playHit(roll.tier !== 'normal');
      if (this.save.hapticsEnabled) {
        tauriBridge.triggerHaptic(roll.tier !== 'normal' ? 'hit_crit' : 'hit_light');
      }
      this.ultCharge = Math.min(100, this.ultCharge + 1.1);
      this.damageNumbers.spawn(enemy.x, enemy.isBoss ? 3.1 : 1.6, enemy.z, roll.amount, roll.tier);
      this.flowScore = Math.min(100, this.flowScore + (roll.tier === 'normal' ? 0.8 : 2.4));
      this.flowIdleTimer = 0;
      const kLen = Math.hypot(knockX, knockZ) || 1;
      if (roll.tier === 'super') {
        this.traumaDirX = knockX / kLen;
        this.traumaDirZ = knockZ / kLen;
        this.screenShake = Math.max(this.screenShake, 0.32);
        if (!this.save.lowVfx) {
          this.hitStopTimer = Math.max(this.hitStopTimer, 0.028);
        }
      }
      gameEvents.emit('combat:hit', {
        x: enemy.x,
        z: enemy.z,
        damage: roll.amount,
        tier: roll.tier,
        isBoss: enemy.isBoss,
        enemyType: enemy.type,
      });
    }

    if (enemy.hp <= 0) {
      const idx = this.enemies.indexOf(enemy);
      if (idx >= 0) {
        this.handleEnemyDeath(enemy, idx, killedByBoss);
      }
    }
  }

  private handleEnemyDeath(e: ActiveEnemy, idx: number, killedByBoss: boolean): void {
    this.detachIllusoryBubble(e);
    this.detachOmenMarker(e);
    this.scene.remove(e.group);
    this.disposeObject3DResources(e.group);
    this.enemies.splice(idx, 1);

    if (killedByBoss) return;

    this.recordBestiaryKill(e.type);
    this.kills++;
    this.ultCharge = Math.min(100, this.ultCharge + 2.5);
    this.flowScore = Math.min(100, this.flowScore + (e.isElite || e.isBoss ? 16 : 3.5));
    this.flowIdleTimer = 0;
    if (e.isElite && !e.isBoss && !this.save.lowVfx) {
      this.hitStopTimer = Math.max(this.hitStopTimer, 0.036);
    }
    if ((e.isElite || e.isBoss) && this.save.hapticsEnabled) {
      tauriBridge.triggerHaptic('kill_elite');
    }
    gameEvents.emit('combat:kill', {
      x: e.x,
      z: e.z,
      enemyType: e.type,
      isElite: e.isElite,
      isBoss: e.isBoss,
    });

    const zone = getZoneDefinition(this.save.selectedZone);
    if (e.isBoss && !this.save.defeatedBosses.includes(e.type)) {
      this.save = {
        ...this.save,
        defeatedBosses: [...this.save.defeatedBosses, e.type],
      };
    }

    if (e.type === zone.finalBoss || e.type === 'sahur') {
      this.activeBoss = null;
      const diff = getDifficultyDefinition(this.save.selectedDifficulty);
      const curseMult = this.isCursesActive() ? 3 : 1;
      const bonusGold = Math.round(180 * diff.goldMult * this.getFlowMult() * curseMult);
      this.runGold += bonusGold;

      if (e.type === 'sahur' || this.save.selectedZone === 1) {
        this.save.boss1Defeated = true;
        if (!this.save.unlockedArtifacts.includes('ember_heart')) {
          this.save.unlockedArtifacts.push('ember_heart');
        }
      }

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
    if (this.save.invulnerable || this.ultTimer > 0) return;

    if (
      this.weaponManager.consumeAegisCharge(
        this.playerX,
        this.playerZ,
        this.enemies,
        (enemy, dmg, kx, kz) => this.applyDamageToEnemy(enemy as ActiveEnemy, dmg, kx, kz, false),
        this.enemyGrid
      )
    ) {
      this.spawnShockwave(this.playerX, this.playerZ, 4.6, 0x62d4ff);
      this.damageNumbers.spawn(this.playerX, 2.2, this.playerZ, 'AEGIS!', 'block');
      this.audio.playHeavyImpact();
      if (this.save.hapticsEnabled) tauriBridge.triggerHaptic('shield_block');
      gameEvents.emit('combat:playerHit', { amount: 0, blocked: true });
      return;
    }

    const zone = getZoneDefinition(this.save.selectedZone);
    const debuffFactor = getZoneDebuffFactor(this.save.selectedZone, this.save);
    const corrodedRaw =
      zone.debuffType === 'corrosion' && debuffFactor > 0
        ? rawDmg * (1 + zone.debuffStrength * debuffFactor)
        : rawDmg;

    const finalDmg =
      this.save.selectedZone === 5
        ? Math.max(this.stats.maxHp * (0.25 + 0.3 * debuffFactor), applyFlatArmor(corrodedRaw, this.stats.armor))
        : applyFlatArmor(corrodedRaw, this.stats.armor);

    this.hp -= finalDmg;
    this.screenShake = Math.max(this.screenShake, 0.35);
    if (this.save.hapticsEnabled) {
      tauriBridge.triggerHaptic(this.save.selectedZone === 5 && debuffFactor > 0 ? 'void' : 'damage');
    }
    gameEvents.emit('combat:playerHit', { amount: finalDmg, blocked: false });

    if (this.hp <= 0) {
      if (this.falseLivesRemaining > 0) {
        this.falseLivesRemaining--;
        this.falseLivesUsed++;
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
    this.audio.setBulletTime(false);
    this.audio.setMusicMood('paused');
    if (outcome === 'VICTORY') {
      this.audio.playVictory();
    } else {
      this.audio.playDefeat();
    }
    this.save.gold += this.runGold;
    this.save.totalKills = (this.save.totalKills ?? 0) + this.kills;
    this.save.shopRotationSeed = (this.save.shopRotationSeed ?? 0) + 1;

    const diff = getDifficultyDefinition(this.save.selectedDifficulty);
    const curseMult = this.isCursesActive() ? 3 : 1;
    const matKeys: Array<keyof SaveData['materials']> = [
      'plague_bone',
      'void_shard',
      'cursed_iron',
      'astral_dust',
    ];
    if (outcome === 'VICTORY') {
      const nextZone = this.save.selectedZone + 1;
      if (nextZone <= 5 && !this.save.unlockedZones.includes(nextZone)) {
        this.save.unlockedZones.push(nextZone);
      }
      const zoneArtifactMap: Record<number, string> = {
        1: 'ember_heart',
        2: 'mire_crown',
        3: 'pale_lantern',
        4: 'ancestral_seal',
      };
      const unlockedArt = zoneArtifactMap[this.save.selectedZone];
      if (unlockedArt && !this.save.unlockedArtifacts.includes(unlockedArt)) {
        this.save.unlockedArtifacts.push(unlockedArt);
      }
      for (const mk of matKeys) {
        this.save.materials[mk] =
          (this.save.materials[mk] ?? 0) + Math.round((2 + this.save.selectedZone) * diff.matMult * curseMult);
      }
    } else if (this.kills >= 20) {
      const mk = matKeys[Math.min(3, Math.max(0, this.save.selectedZone - 1))];
      this.save.materials[mk] = (this.save.materials[mk] ?? 0) + Math.max(1, Math.round(diff.matMult * curseMult));
    }

    persistSave(this.save);
    writeAutosave(this.save, {
      heroId: this.save.selectedHero,
      zoneId: this.save.selectedZone,
      runTime: this.runTime,
      runLevel: this.runLevel,
    });
    this.onSaveUpdate?.({ ...this.save });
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
      if (this.save.hapticsEnabled) tauriBridge.triggerHaptic('level_up');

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
        this.audio.setBulletTime(true);
        gameEvents.emit('levelup:open', { level: this.runLevel });
        this.emitSnapshot();
      }
    }
  }

  private openChestModal(): void {
    this.audio.playLevelUp();
    if (this.save.hapticsEnabled) tauriBridge.triggerHaptic('chest');
    const diff = getDifficultyDefinition(this.save.selectedDifficulty);
    const goldGain = Math.round((35 + Math.random() * 35) * diff.goldMult);
    this.runGold += goldGain;

    const matKeys: Array<keyof SaveData['materials']> = [
      'plague_bone',
      'void_shard',
      'cursed_iron',
      'astral_dust',
    ];
    const matPicked = matKeys[Math.floor(Math.random() * matKeys.length)];
    const matAmt = 1 + Math.floor(Math.random() * 3);
    this.save.materials[matPicked] = (this.save.materials[matPicked] ?? 0) + matAmt;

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

  private updateSaintUltCircles(dt: number): void {
    for (let i = this.saintUltCircles.length - 1; i >= 0; i--) {
      const sc = this.saintUltCircles[i];
      sc.age += dt;
      const st = computeSaintUltStage(sc.age, 1.4, 1.2);
      const circleMat = sc.mesh.material as THREE.MeshBasicMaterial;
      const ringMat = sc.ringMesh.material as THREE.MeshBasicMaterial;

      if (st.stage === 'charge') {
        const diam = THREE.MathUtils.lerp(2.4, sc.maxRadius * 1.45, st.chargeProgress);
        sc.mesh.scale.setScalar(diam);
        sc.mesh.rotation.z += dt * 1.35;
        circleMat.opacity = 0.48 + st.chargeProgress * 0.52;
        sc.ringMesh.scale.setScalar(diam * 1.06);
        ringMat.opacity = 0.3 + st.chargeProgress * 0.55;
      } else if (st.stage === 'explode') {
        if (!sc.exploded) {
          sc.exploded = true;
          this.audio.playHeavyImpact();
          if (this.save.hapticsEnabled) tauriBridge.triggerHaptic('ult');
          this.screenShake = 1.35;
          this.spawnShockwave(sc.x, sc.z, sc.maxRadius, 0xffe484);
          this.spawnShockwave(sc.x, sc.z, sc.maxRadius * 0.7, 0xff9b38);

          for (let j = this.enemies.length - 1; j >= 0; j--) {
            const e = this.enemies[j];
            const dx = e.x - sc.x;
            const dz = e.z - sc.z;
            const d = Math.hypot(dx, dz) || 0.001;
            if (d <= sc.maxRadius + e.radius) {
              const nx = dx / d;
              const nz = dz / d;
              this.applyDamageToEnemy(e, sc.dmg, nx * 8.5, nz * 8.5, false);
            }
          }
        }
        const expand = THREE.MathUtils.lerp(sc.maxRadius * 1.45, sc.maxRadius * 2.15, st.explodeProgress);
        sc.mesh.scale.setScalar(expand);
        sc.mesh.rotation.z += dt * 0.7;
        circleMat.opacity = Math.max(0, (1 - st.explodeProgress) * 0.95);
        sc.ringMesh.scale.setScalar(expand * 1.08);
        ringMat.opacity = Math.max(0, (1 - st.explodeProgress) * 0.75);
      } else {
        this.scene.remove(sc.mesh);
        this.scene.remove(sc.ringMesh);
        sc.mesh.geometry.dispose();
        circleMat.dispose();
        sc.ringMesh.geometry.dispose();
        ringMat.dispose();
        this.saintUltCircles.splice(i, 1);
      }
    }
  }

  private buildPauseStatsSummary(): PauseStatsSummary {
    return {
      maxHp: this.stats.maxHp,
      moveSpeed: Number(this.stats.moveSpeed.toFixed(2)),
      armor: this.stats.armor,
      damageMult: this.stats.damageMult,
      cooldownMult: this.stats.cooldownMult,
      projectileSpeedMult: this.stats.projectileSpeedMult,
      durationMult: this.stats.durationMult,
      areaMult: Number((this.stats.areaMult || 1).toFixed(2)),
      critChance: this.stats.critChance,
      critMult: this.stats.critMult,
      pickupRadius: Number(this.stats.pickupRadius.toFixed(1)),
      regenPerSec: Number(this.stats.regenPerSec.toFixed(1)),
      extraCount: this.stats.extraCount,
      falseLives: this.falseLivesRemaining,
    };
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
      dashCooldownRatio: Math.min(1, this.dashCooldown / (this.save.selectedHero === 'saint' ? 2.6 : this.save.selectedHero === 'astrologer' ? 2.4 : 1.9)),
      spaceAbilityKey: `space_ability_${this.save.selectedHero}`,
      canQuickSave: false,
      arcaneSurgeTimer: this.arcaneSurgeTimer,
      storyRelicClaimed: this.storyRelicClaimed,
      flowMult: this.getFlowMult(),
      flowProgress: Math.max(0, Math.min(1, this.flowScore / 100)),
      cursesEnabled: this.isCursesActive(),
      equippedUniversalWeapon: this.save.equippedUniversalWeapon ?? null,
      cameraZoom: Number(this.cameraZoom.toFixed(2)),
      pauseEmote: this.pauseEmote,
      pauseStats: this.buildPauseStatsSummary(),
      kills: this.kills,
      runGold: this.runGold,
      activeInput: inp.activeInput,
      invulnerable: this.save.invulnerable,
      showDebugControls: this.save.showDebugControls,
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
              this.activeBoss.type === 'mini_boss_1'
                ? 'boss_mini_1'
                : this.activeBoss.type === 'mini_boss_2'
                ? 'boss_mini_2'
                : this.activeBoss.type === 'plague_knight'
                ? 'enemy_plague_knight'
                : this.activeBoss.type === 'gargoyle'
                ? 'enemy_gargoyle'
                : `boss_${this.activeBoss.type}`,
            hp: Math.max(0, Math.round(this.activeBoss.hp)),
            maxHp: this.activeBoss.maxHp,
            phase: this.activeBoss.phase,
            maxPhases: this.activeBoss.maxPhases,
            isSahur: this.activeBoss.type === 'sahur',
          }
        : null,
      hoveredEntity: this.hoveredEntity,
      draftChoices: this.draftChoices,
      chestReward: this.chestReward,
      storyLoreKey: this.storyLoreKey,
      cutsceneTextKey: this.cutsceneTextKey,
      activeDebuffWarning:
        debuffFactor > 0 && zone.debuffType !== 'none'
          ? `${zone.debuffType}:${Math.round(debuffFactor * 100)}`
          : null,
      activeDebuffType: debuffFactor > 0 ? zone.debuffType : 'none',
      physicsBackend: physicsBridge.backend,
      graphicsBackend: this.graphicsBackend,
      fps: this.fps,
      enemyCount: this.enemies.length,
      playerX: Number(this.playerX.toFixed(1)),
      playerZ: Number(this.playerZ.toFixed(1)),
      debugTimeScale: this.debugTimeScale,
      narrativeKey: this.narrativeKey,
    });
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.clearRunEntities();
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointerdown', this.handleAudioUnlock);
    window.removeEventListener('keydown', this.handleAudioUnlock);
    this.chunkGeo.dispose();
    this.chunkFloorMat?.dispose();
    this.astralStarPoints?.geometry.dispose();
    this.astralStarMat?.dispose();
    this.partyVistaTexture?.dispose();
    this.partyVistaTexture = null;
    disposeAstralStage(this.astralStage);
    this.envRenderTarget?.dispose();
    this.audio.dispose();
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
