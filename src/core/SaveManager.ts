import type { ActiveRunSnapshot, EnemyType, HeroId, SaveData, SaveSlotMeta, UniversalWeaponId } from './types';

const STORAGE_KEY = 'void_breach_save_v1';
const AUTOSAVE_KEY = 'void_breach_autosave_v1';
const SLOT_PREFIX = 'void_breach_slot_v1_';

const VALID_UNIVERSAL_WEAPONS: UniversalWeaponId[] = [
  'oath_halberd',
  'mire_trident',
  'grave_scythe',
  'ancestral_sunlance',
  'void_scepter',
];

const VALID_ENEMY_TYPES: EnemyType[] = [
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
  'sahur',
  'blight_matriarch',
  'ashen_behemoth',
  'blight_archon',
  'void_sovereign',
];

export function createDefaultSave(): SaveData {
  return {
    gold: 250,
    language: 'ru',
    selectedHero: 'paladin',
    selectedSkin: 'default',
    selectedZone: 1,
    selectedDifficulty: 1,
    invulnerable: true,
    showDebugControls: false,
    ultCutsceneEnabled: true,
    halloweenOverride: 'auto',
    soundVolume: 0.55,
    musicVolume: 0.7,
    sfxVolume: 0.85,
    fpsLimit: 240,
    lowVfx: false,
    shadowsEnabled: true,
    waterShadersEnabled: true,
    aimMode: 'cursor',
    dashToCursor: false,
    hapticsEnabled: true,
    metaUpgrades: {
      hp: 0,
      speed: 0,
      damage: 0,
      crit: 0,
      magnet: 0,
      armor: 0,
    },
    zoneRelics: {
      2: 0,
      3: 0,
      4: 0,
      5: 0,
    },
    heroRelics: {
      paladin: 0,
      saint: 0,
      astrologer: 0,
    },
    materials: {
      plague_bone: 4,
      void_shard: 2,
      cursed_iron: 4,
      astral_dust: 2,
    },
    craftedGear: [],
    equippedGear: [],
    craftedUniversalWeapons: [],
    equippedUniversalWeapon: null,
    unlockedArtifacts: [],
    equippedArtifacts: [],
    totalKills: 0,
    boss1Defeated: false,
    cursesEnabled: false,
    shopRotationSeed: 1,
    shopPurchasedIds: [],
    clearedZonesBulletHell: [],
    unlockedZones: [1, 2],
    visitedZones: [1],
    defeatedBosses: [],
    bestiary: {},
  };
}

function clamp01(val: unknown, fallback: number): number {
  return typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.min(1, val)) : fallback;
}

export function sanitizeSave(parsed: Partial<SaveData>): SaveData {
  const def = createDefaultSave();
  const validHero: HeroId =
    parsed.selectedHero === 'paladin' ||
    parsed.selectedHero === 'saint' ||
    parsed.selectedHero === 'astrologer'
      ? parsed.selectedHero
      : def.selectedHero;
  const rawBestiary = parsed.bestiary && typeof parsed.bestiary === 'object' ? parsed.bestiary : {};
  const cleanBestiary: SaveData['bestiary'] = {};
  for (const [k, v] of Object.entries(rawBestiary)) {
    if (v && typeof v === 'object') {
      cleanBestiary[k] = {
        discovered: Boolean(v.discovered),
        kills: typeof v.kills === 'number' && Number.isFinite(v.kills) ? Math.max(0, Math.floor(v.kills)) : 0,
        seenTraits: Array.isArray(v.seenTraits) ? v.seenTraits.filter((x): x is string => typeof x === 'string') : [],
      };
    }
  }

  const unlockedZones =
    Array.isArray(parsed.unlockedZones) && parsed.unlockedZones.length > 0
      ? Array.from(new Set(parsed.unlockedZones.filter((z): z is number => typeof z === 'number' && z >= 1 && z <= 5)))
      : [...def.unlockedZones];
  if (!unlockedZones.includes(1)) unlockedZones.unshift(1);
  if (!unlockedZones.includes(2)) unlockedZones.push(2);

  const visitedZones =
    Array.isArray(parsed.visitedZones) && parsed.visitedZones.length > 0
      ? Array.from(new Set(parsed.visitedZones.filter((z): z is number => typeof z === 'number' && z >= 1 && z <= 5)))
      : [1];
  if (!visitedZones.includes(1)) visitedZones.unshift(1);

  const defeatedBosses = Array.isArray(parsed.defeatedBosses)
    ? Array.from(new Set(parsed.defeatedBosses.filter((b): b is EnemyType => VALID_ENEMY_TYPES.includes(b))))
    : [];

  const selectedZone =
    typeof parsed.selectedZone === 'number' &&
    parsed.selectedZone >= 1 &&
    parsed.selectedZone <= 5 &&
    unlockedZones.includes(parsed.selectedZone)
      ? parsed.selectedZone
      : 1;

  const craftedUniv = Array.isArray(parsed.craftedUniversalWeapons)
    ? parsed.craftedUniversalWeapons.filter((w): w is UniversalWeaponId => VALID_UNIVERSAL_WEAPONS.includes(w))
    : [];
  const equippedUniv =
    parsed.equippedUniversalWeapon &&
    VALID_UNIVERSAL_WEAPONS.includes(parsed.equippedUniversalWeapon) &&
    craftedUniv.includes(parsed.equippedUniversalWeapon)
      ? parsed.equippedUniversalWeapon
      : null;

  const totalKills =
    typeof parsed.totalKills === 'number' && Number.isFinite(parsed.totalKills)
      ? Math.max(0, Math.floor(parsed.totalKills))
      : 0;
  const cursesAllowed = totalKills >= 1000;

  return {
    ...def,
    ...parsed,
    selectedHero: validHero,
    language: parsed.language === 'en' ? 'en' : 'ru',
    selectedZone,
    unlockedZones,
    visitedZones,
    defeatedBosses,
    selectedDifficulty:
      typeof parsed.selectedDifficulty === 'number' &&
      parsed.selectedDifficulty >= 1 &&
      parsed.selectedDifficulty <= 5
        ? parsed.selectedDifficulty
        : 1,
    soundVolume: clamp01(parsed.soundVolume, def.soundVolume),
    musicVolume: clamp01(parsed.musicVolume, def.musicVolume),
    sfxVolume: clamp01(parsed.sfxVolume, def.sfxVolume),
    lowVfx: Boolean(parsed.lowVfx),
    shadowsEnabled: parsed.shadowsEnabled === undefined ? def.shadowsEnabled : Boolean(parsed.shadowsEnabled),
    waterShadersEnabled:
      parsed.waterShadersEnabled === undefined ? def.waterShadersEnabled : Boolean(parsed.waterShadersEnabled),
    aimMode: parsed.aimMode === 'movement' ? 'movement' : 'cursor',
    dashToCursor: Boolean(parsed.dashToCursor),
    hapticsEnabled: parsed.hapticsEnabled === undefined ? def.hapticsEnabled : Boolean(parsed.hapticsEnabled),
    totalKills,
    boss1Defeated: Boolean(parsed.boss1Defeated),
    cursesEnabled: cursesAllowed ? Boolean(parsed.cursesEnabled) : false,
    craftedUniversalWeapons: craftedUniv,
    equippedUniversalWeapon: equippedUniv,
    unlockedArtifacts: Array.isArray(parsed.unlockedArtifacts)
      ? parsed.unlockedArtifacts.filter((x): x is string => typeof x === 'string')
      : [],
    equippedArtifacts: Array.isArray(parsed.equippedArtifacts)
      ? parsed.equippedArtifacts.filter((x): x is string => typeof x === 'string')
      : [],
    shopRotationSeed:
      typeof parsed.shopRotationSeed === 'number' && Number.isFinite(parsed.shopRotationSeed)
        ? Math.max(1, Math.floor(parsed.shopRotationSeed))
        : 1,
    shopPurchasedIds: Array.isArray(parsed.shopPurchasedIds)
      ? parsed.shopPurchasedIds.filter((x): x is string => typeof x === 'string')
      : [],
    metaUpgrades: { ...def.metaUpgrades, ...(parsed.metaUpgrades ?? {}) },
    zoneRelics: { ...def.zoneRelics, ...(parsed.zoneRelics ?? {}) },
    heroRelics: { ...def.heroRelics, ...(parsed.heroRelics ?? {}) },
    materials: { ...def.materials, ...(parsed.materials ?? {}) },
    bestiary: cleanBestiary,
  };
}

function sanitizeActiveRun(raw: unknown): ActiveRunSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<ActiveRunSnapshot>;
  const heroId: HeroId =
    r.heroId === 'paladin' || r.heroId === 'saint' || r.heroId === 'astrologer' ? r.heroId : 'paladin';
  const zoneId = typeof r.zoneId === 'number' && r.zoneId >= 1 && r.zoneId <= 5 ? Math.floor(r.zoneId) : 1;
  const difficulty =
    typeof r.difficulty === 'number' && r.difficulty >= 1 && r.difficulty <= 5 ? Math.floor(r.difficulty) : 1;
  return {
    savedAt: typeof r.savedAt === 'number' ? r.savedAt : Date.now(),
    heroId,
    zoneId,
    difficulty,
    runTime: typeof r.runTime === 'number' && Number.isFinite(r.runTime) ? Math.max(0, r.runTime) : 0,
    runLevel: typeof r.runLevel === 'number' && Number.isFinite(r.runLevel) ? Math.max(1, Math.floor(r.runLevel)) : 1,
    xp: typeof r.xp === 'number' && Number.isFinite(r.xp) ? Math.max(0, r.xp) : 0,
    xpToNext: typeof r.xpToNext === 'number' && Number.isFinite(r.xpToNext) ? Math.max(10, r.xpToNext) : 20,
    hp: typeof r.hp === 'number' && Number.isFinite(r.hp) ? Math.max(1, r.hp) : 100,
    kills: typeof r.kills === 'number' && Number.isFinite(r.kills) ? Math.max(0, Math.floor(r.kills)) : 0,
    runGold: typeof r.runGold === 'number' && Number.isFinite(r.runGold) ? Math.max(0, Math.floor(r.runGold)) : 0,
    ultCharge: typeof r.ultCharge === 'number' && Number.isFinite(r.ultCharge) ? Math.max(0, Math.min(100, r.ultCharge)) : 0,
    flowMult: typeof r.flowMult === 'number' && Number.isFinite(r.flowMult) ? Math.max(1, r.flowMult) : 1,
    flowProgress: typeof r.flowProgress === 'number' && Number.isFinite(r.flowProgress) ? Math.max(0, Math.min(1, r.flowProgress)) : 0,
    falseLivesUsed: typeof r.falseLivesUsed === 'number' ? Math.max(0, Math.floor(r.falseLivesUsed)) : 0,
    storyRelicClaimed: Boolean(r.storyRelicClaimed),
    playerX: typeof r.playerX === 'number' && Number.isFinite(r.playerX) ? r.playerX : 0,
    playerZ: typeof r.playerZ === 'number' && Number.isFinite(r.playerZ) ? r.playerZ : 0,
    primaryWeaponLevel:
      typeof r.primaryWeaponLevel === 'number' ? Math.max(1, Math.floor(r.primaryWeaponLevel)) : 1,
    primaryEvolved: Boolean(r.primaryEvolved),
    secondaryWeapons: r.secondaryWeapons && typeof r.secondaryWeapons === 'object' ? { ...r.secondaryWeapons } : {},
    secondaryEvolved: r.secondaryEvolved && typeof r.secondaryEvolved === 'object' ? { ...r.secondaryEvolved } : {},
    passives: r.passives && typeof r.passives === 'object' ? { ...r.passives } : {},
    runMaterials: {
      plague_bone: r.runMaterials?.plague_bone ?? 0,
      void_shard: r.runMaterials?.void_shard ?? 0,
      cursed_iron: r.runMaterials?.cursed_iron ?? 0,
      astral_dust: r.runMaterials?.astral_dust ?? 0,
    },
  };
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return sanitizeSave(parsed);
  } catch {
    return createDefaultSave();
  }
}

export function persistSave(data: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

export function hasExistingSave(): boolean {
  try {
    if (localStorage.getItem(STORAGE_KEY)) return true;
    if (localStorage.getItem(AUTOSAVE_KEY)) return true;
    for (let slotId = 1; slotId <= 3; slotId++) {
      if (localStorage.getItem(`${SLOT_PREFIX}${slotId}`)) return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function createNewGameSave(prev: SaveData): SaveData {
  const fresh = createDefaultSave();
  fresh.language = prev.language;
  fresh.soundVolume = prev.soundVolume;
  fresh.musicVolume = prev.musicVolume;
  fresh.sfxVolume = prev.sfxVolume;
  fresh.fpsLimit = prev.fpsLimit;
  fresh.ultCutsceneEnabled = prev.ultCutsceneEnabled;
  fresh.lowVfx = prev.lowVfx;
  fresh.shadowsEnabled = prev.shadowsEnabled;
  fresh.waterShadersEnabled = prev.waterShadersEnabled;
  fresh.aimMode = prev.aimMode;
  fresh.dashToCursor = prev.dashToCursor;
  fresh.hapticsEnabled = prev.hapticsEnabled;
  persistSave(fresh);
  return fresh;
}

interface StoredSlotPayload {
  savedAt: number;
  data: SaveData;
  activeRun?: ActiveRunSnapshot | null;
  summary?: {
    heroId?: HeroId;
    zoneId?: number;
    runTime?: number;
    runLevel?: number;
  };
}

function countUpgrades(clean: SaveData): number {
  return (
    Object.values(clean.metaUpgrades).reduce((a, b) => a + b, 0) +
    Object.values(clean.zoneRelics).reduce((a, b) => a + b, 0) +
    Object.values(clean.heroRelics).reduce((a, b) => a + b, 0)
  );
}

export function writeAutosave(
  data: SaveData,
  summary?: { heroId?: HeroId; zoneId?: number; runTime?: number; runLevel?: number }
): void {
  try {
    const clean = sanitizeSave(data);
    const payload: StoredSlotPayload = {
      savedAt: Date.now(),
      data: clean,
      activeRun: null,
      summary,
    };
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

export function getAutosaveMeta(): SaveSlotMeta {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (!raw) return { slotId: 0, empty: true, isAutosave: true };
    const parsed = JSON.parse(raw) as StoredSlotPayload;
    const clean = sanitizeSave(parsed.data ?? {});
    return {
      slotId: 0,
      empty: false,
      isAutosave: true,
      savedAt: parsed.savedAt ?? Date.now(),
      heroId: parsed.summary?.heroId ?? clean.selectedHero,
      zoneId: parsed.summary?.zoneId ?? clean.selectedZone,
      gold: clean.gold,
      totalUpgrades: countUpgrades(clean),
      runTime: parsed.summary?.runTime,
      runLevel: parsed.summary?.runLevel,
      activeRun: null,
      data: clean,
    };
  } catch {
    return { slotId: 0, empty: true, isAutosave: true };
  }
}

export function loadAutosave(): SaveData | null {
  const meta = getAutosaveMeta();
  if (meta.empty || !meta.data) return null;
  persistSave(meta.data);
  return meta.data;
}

export function listSaveSlots(): SaveSlotMeta[] {
  const slots: SaveSlotMeta[] = [];
  for (let slotId = 1; slotId <= 3; slotId++) {
    try {
      const raw = localStorage.getItem(`${SLOT_PREFIX}${slotId}`);
      if (!raw) {
        slots.push({ slotId, empty: true });
        continue;
      }
      const parsed = JSON.parse(raw) as StoredSlotPayload;
      const clean = sanitizeSave(parsed.data ?? {});
      const activeRun = sanitizeActiveRun(parsed.activeRun);
      slots.push({
        slotId,
        empty: false,
        savedAt: parsed.savedAt ?? Date.now(),
        heroId: activeRun?.heroId ?? clean.selectedHero,
        zoneId: activeRun?.zoneId ?? clean.selectedZone,
        gold: clean.gold,
        totalUpgrades: countUpgrades(clean),
        runTime: activeRun?.runTime ?? parsed.summary?.runTime,
        runLevel: activeRun?.runLevel ?? parsed.summary?.runLevel,
        activeRun,
        data: clean,
      });
    } catch {
      slots.push({ slotId, empty: true });
    }
  }
  return slots;
}

export function saveToSlot(slotId: number, data: SaveData, activeRun?: ActiveRunSnapshot | null): void {
  try {
    const clean = sanitizeSave(data);
    const cleanRun = activeRun ? sanitizeActiveRun(activeRun) : null;
    const payload: StoredSlotPayload = {
      savedAt: Date.now(),
      data: clean,
      activeRun: cleanRun,
      summary: cleanRun
        ? {
            heroId: cleanRun.heroId,
            zoneId: cleanRun.zoneId,
            runTime: cleanRun.runTime,
            runLevel: cleanRun.runLevel,
          }
        : undefined,
    };
    localStorage.setItem(`${SLOT_PREFIX}${slotId}`, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

export function loadSlotEntry(slotId: number): { save: SaveData; activeRun: ActiveRunSnapshot | null } | null {
  try {
    const raw = localStorage.getItem(`${SLOT_PREFIX}${slotId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSlotPayload;
    const clean = sanitizeSave(parsed.data ?? {});
    const activeRun = sanitizeActiveRun(parsed.activeRun);
    persistSave(clean);
    return { save: clean, activeRun };
  } catch {
    return null;
  }
}

export function loadFromSlot(slotId: number): SaveData | null {
  const entry = loadSlotEntry(slotId);
  return entry ? entry.save : null;
}

export function deleteSaveSlot(slotId: number): void {
  try {
    localStorage.removeItem(`${SLOT_PREFIX}${slotId}`);
  } catch {
    // ignore
  }
}

