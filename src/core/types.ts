export type Language = 'ru' | 'en';
export type HeroId = 'paladin' | 'saint' | 'astrologer';
export type SkinMode = 'default' | 'halloween';
export type InputDevice = 'kbm' | 'gamepad';
export type GamePhase = 'HUB' | 'PLAYING' | 'PAUSED' | 'LEVEL_UP' | 'CHEST' | 'CUTSCENE' | 'GAMEOVER' | 'VICTORY';

export type UniversalWeaponId =
  | 'oath_halberd'
  | 'mire_trident'
  | 'grave_scythe'
  | 'ancestral_sunlance'
  | 'void_scepter';

export type SecondaryWeaponId =
  | 'shurikens'
  | 'aegis'
  | 'holy_flask'
  | 'death_scythe'
  | 'storm_orb'
  | 'toxic_needles'
  | 'caltrops'
  | 'orbital_tome';

export type PassiveId =
  | 'cooldown'
  | 'projectile_speed'
  | 'damage'
  | 'duration'
  | 'max_hp'
  | 'regen'
  | 'false_life'
  | 'extra_count'
  | 'move_speed'
  | 'crit_chance'
  | 'magnet';

export type EnemyType =
  | 'rat'
  | 'skeleton'
  | 'fanatic'
  | 'plague_knight'
  | 'mire_crawler'
  | 'ash_wraith'
  | 'cinder_imp'
  | 'gargoyle'
  | 'void_stalker'
  | 'astral_sentinel'
  | 'mini_boss_1'
  | 'mini_boss_2'
  | 'plague_doctor'
  | 'sahur'
  | 'blight_matriarch'
  | 'ashen_behemoth'
  | 'blight_archon'
  | 'void_sovereign';

export type ObstacleKind =
  | 'pillar'
  | 'obelisk'
  | 'brazier'
  | 'crate'
  | 'pumpkin'
  | 'archway'
  | 'dead_tree'
  | 'gravestone'
  | 'iron_fence'
  | 'cart'
  | 'barrel'
  | 'swamp_pool'
  | 'crypt'
  | 'temple_column'
  | 'throne_dais'
  | 'wall_segment';

export interface WallRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface BestiaryProgress {
  discovered: boolean;
  kills: number;
  seenTraits: string[];
}

export interface ArenaObstacle {
  id: number;
  kind: ObstacleKind;
  x: number;
  z: number;
  radius: number;
  height: number;
  rotationY?: number;
  blocksProjectiles: boolean;
  hp?: number;
  maxHp?: number;
  cooldown?: number;
  destroyed?: boolean;
}

export interface HoveredEntityInfo {
  kind: 'enemy' | 'boss' | 'chest' | 'altar' | ObstacleKind;
  titleKey: string;
  subtitleKey?: string;
  hp?: number;
  maxHp?: number;
  canInteract?: boolean;
  isShielded?: boolean;
  isElite?: boolean;
}

export interface HeroDefinition {
  id: HeroId;
  accentHex: number;
  weaponId: string;
  evolvedWeaponId: string;
  relicId: string;
  baseStats: {
    maxHp: number;
    moveSpeed: number;
    armor: number;
    damageMult: number;
    critChance: number;
    critMult: number;
    pickupRadius: number;
  };
}

export type ZoneDebuffType = 'none' | 'miasma' | 'curse' | 'corrosion' | 'void_one_hit';

export interface ZoneDefinition {
  id: number;
  key: string;
  groundColor: number;
  fogColor: number;
  accentColor: number;
  arenaRadius: number;
  requiredRelicLevel: number;
  debuffType: ZoneDebuffType;
  debuffStrength: number;
  mobPool: [EnemyType, EnemyType, EnemyType];
  miniBoss1: EnemyType;
  miniBoss2: EnemyType;
  finalBoss: EnemyType;
}

export interface DifficultyDefinition {
  level: number;
  key: string;
  enemyHpMult: number;
  enemyDmgMult: number;
  enemySpeedMult: number;
  spawnRateMult: number;
  bulletHellIntensity: number;
  goldMult: number;
  xpMult: number;
  matMult: number;
}

export interface UpgradeChoice {
  kind: 'primary' | 'secondary' | 'passive';
  id: string;
  nextLevel: number;
  maxLevel: number;
  canEvolve?: boolean;
  evolved?: boolean;
  rarity?: 'common' | 'rare' | 'epic' | 'evolved';
}

export type PauseEmoteKind =
  | 'idle'
  | 'paladin_bastion_idle'
  | 'paladin_visor_watch'
  | 'paladin_gauntlet_flex'
  | 'paladin_cape_settle'
  | 'paladin_blade_salute'
  | 'paladin_shield_brace'
  | 'saint_serene_vigil'
  | 'saint_prayer_clasp'
  | 'saint_benediction_gaze'
  | 'saint_capelet_smooth'
  | 'saint_crosier_blessing'
  | 'saint_staff_ward'
  | 'astro_stargaze'
  | 'astro_brim_adjust'
  | 'astro_tome_float'
  | 'astro_ether_trace'
  | 'astro_orb_conjur'
  | 'astro_staff_channel';
export type PartyAnimState = 'idle' | 'in' | 'pose' | 'out';

export interface ActiveRunSnapshot {
  savedAt: number;
  heroId: HeroId;
  zoneId: number;
  difficulty: number;
  runTime: number;
  runLevel: number;
  xp: number;
  xpToNext: number;
  hp: number;
  kills: number;
  runGold: number;
  ultCharge: number;
  flowMult: number;
  flowProgress: number;
  falseLivesUsed: number;
  storyRelicClaimed: boolean;
  playerX: number;
  playerZ: number;
  primaryWeaponLevel: number;
  primaryEvolved: boolean;
  secondaryWeapons: Partial<Record<SecondaryWeaponId, number>>;
  secondaryEvolved: Partial<Record<SecondaryWeaponId, boolean>>;
  passives: Partial<Record<PassiveId, number>>;
  runMaterials: Record<'plague_bone' | 'void_shard' | 'cursed_iron' | 'astral_dust', number>;
}

export interface SaveData {
  gold: number;
  language: Language;
  selectedHero: HeroId;
  selectedSkin: SkinMode;
  selectedZone: number;
  selectedDifficulty: number;
  invulnerable: boolean;
  showDebugControls: boolean;
  ultCutsceneEnabled: boolean;
  halloweenOverride: 'auto' | 'on' | 'off';
  soundVolume: number;
  musicVolume: number;
  sfxVolume: number;
  fpsLimit: 60 | 120 | 240 | 0; // 0 = uncapped native Hz
  lowVfx: boolean;
  shadowsEnabled: boolean;
  waterShadersEnabled: boolean;
  aimMode: 'cursor' | 'movement';
  dashToCursor: boolean;
  hapticsEnabled: boolean;
  metaUpgrades: Record<'hp' | 'speed' | 'damage' | 'crit' | 'magnet' | 'armor', number>;
  zoneRelics: Record<number, number>; // zoneId (2..5) -> level 0..5
  heroRelics: Record<HeroId, number>; // hero relic level 0..5
  materials: Record<'plague_bone' | 'void_shard' | 'cursed_iron' | 'astral_dust', number>;
  craftedGear: string[];
  equippedGear: string[];
  craftedUniversalWeapons: UniversalWeaponId[];
  equippedUniversalWeapon: UniversalWeaponId | null;
  unlockedArtifacts: string[];
  equippedArtifacts: string[];
  totalKills: number;
  boss1Defeated: boolean;
  cursesEnabled: boolean;
  shopRotationSeed: number;
  shopPurchasedIds: string[];
  clearedZonesBulletHell: number[];
  unlockedZones: number[];
  visitedZones: number[];
  defeatedBosses: EnemyType[];
  bestiary: Record<string, BestiaryProgress>;
}

export interface SaveSlotMeta {
  slotId: number;
  empty: boolean;
  isAutosave?: boolean;
  savedAt?: number;
  heroId?: HeroId;
  zoneId?: number;
  gold?: number;
  totalUpgrades?: number;
  runTime?: number;
  runLevel?: number;
  activeRun?: ActiveRunSnapshot | null;
  data?: SaveData;
}

export interface PauseStatsSummary {
  maxHp: number;
  moveSpeed: number;
  armor: number;
  damageMult: number;
  cooldownMult: number;
  projectileSpeedMult: number;
  durationMult: number;
  areaMult: number;
  critChance: number;
  critMult: number;
  pickupRadius: number;
  regenPerSec: number;
  extraCount: number;
  falseLives: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  runTime: number; // 0..600+ seconds
  runLevel: number;
  xp: number;
  xpToNext: number;
  hp: number;
  maxHp: number;
  aegisCharges: number;
  aegisMaxCharges: number;
  falseLivesRemaining: number;
  undeadState: boolean;
  ultCharge: number; // 0..100
  dashCooldownRatio: number; // 0 = ready, 1 = cooling down
  spaceAbilityKey: string;
  canQuickSave: boolean;
  arcaneSurgeTimer: number; // >0 when Obelisk buff active
  storyRelicClaimed: boolean;
  flowMult: number; // 1.0 .. 4.0 Bloodlust/Flow multiplier
  flowProgress: number; // 0 .. 1 fill toward decay/peak
  cursesEnabled: boolean;
  equippedUniversalWeapon: UniversalWeaponId | null;
  cameraZoom: number; // 0.14 (close-up) .. 1.45 (wide)
  pauseEmote: PauseEmoteKind;
  pauseStats: PauseStatsSummary;
  kills: number;
  runGold: number;
  activeInput: InputDevice;
  invulnerable: boolean;
  showDebugControls: boolean;
  isHalloween: boolean;
  zoneId: number;
  difficulty: number;
  heroId: HeroId;
  primaryWeaponLevel: number;
  primaryEvolved: boolean;
  secondaryWeapons: Array<{
    id: SecondaryWeaponId;
    level: number;
    evolved: boolean;
    cooldownRatio: number;
  }>;
  passives: Array<{
    id: PassiveId;
    level: number;
  }>;
  bossInfo: {
    active: boolean;
    nameKey: string;
    hp: number;
    maxHp: number;
    phase: number;
    maxPhases: number;
    isSahur: boolean;
  } | null;
  hoveredEntity: HoveredEntityInfo | null;
  draftChoices: UpgradeChoice[];
  chestReward: {
    gold: number;
    materials: Array<{ id: string; amount: number }>;
    blueprint: string | null;
    evolvedWeapons: string[];
  } | null;
  storyLoreKey: string | null;
  cutsceneTextKey: string | null;
  activeDebuffWarning: string | null;
  activeDebuffType: ZoneDefinition['debuffType'];
  physicsBackend: string;
  graphicsBackend: string;
  fps: number;
  enemyCount: number;
  playerX: number;
  playerZ: number;
  debugTimeScale: number;
  narrativeKey: string | null;
}
