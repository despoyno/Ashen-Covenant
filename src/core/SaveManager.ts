import type { SaveData, SaveSlotMeta } from './types';

const STORAGE_KEY = 'void_breach_save_v1';
const SLOT_PREFIX = 'void_breach_slot_v1_';

export function createDefaultSave(): SaveData {
  return {
    gold: 250,
    language: 'ru',
    selectedHero: 'paladin',
    selectedSkin: 'default',
    selectedZone: 1,
    selectedDifficulty: 1,
    invulnerable: true, // Kept ON by default per user request ("Пока оставь неуязвимость")
    showDebugControls: false, // Hide wave-skip / telemetry debug widgets by default
    ultCutsceneEnabled: true,
    halloweenOverride: 'auto',
    soundVolume: 0.55,
    fpsLimit: 240,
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
    clearedZonesBulletHell: [],
    unlockedZones: [1, 2, 3, 4, 5],
    bestiary: {},
  };
}

function sanitizeSave(parsed: Partial<SaveData>): SaveData {
  const def = createDefaultSave();
  const validHero =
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
  return {
    ...def,
    ...parsed,
    selectedHero: validHero,
    language: parsed.language === 'en' ? 'en' : 'ru',
    selectedZone:
      typeof parsed.selectedZone === 'number' && parsed.selectedZone >= 1 && parsed.selectedZone <= 5
        ? parsed.selectedZone
        : 1,
    selectedDifficulty:
      typeof parsed.selectedDifficulty === 'number' &&
      parsed.selectedDifficulty >= 1 &&
      parsed.selectedDifficulty <= 5
        ? parsed.selectedDifficulty
        : 1,
    metaUpgrades: { ...def.metaUpgrades, ...(parsed.metaUpgrades ?? {}) },
    zoneRelics: { ...def.zoneRelics, ...(parsed.zoneRelics ?? {}) },
    heroRelics: { ...def.heroRelics, ...(parsed.heroRelics ?? {}) },
    materials: { ...def.materials, ...(parsed.materials ?? {}) },
    bestiary: cleanBestiary,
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
  fresh.fpsLimit = prev.fpsLimit;
  fresh.ultCutsceneEnabled = prev.ultCutsceneEnabled;
  persistSave(fresh);
  return fresh;
}

interface StoredSlotPayload {
  savedAt: number;
  data: SaveData;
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
      const totalUpgrades =
        Object.values(clean.metaUpgrades).reduce((a, b) => a + b, 0) +
        Object.values(clean.zoneRelics).reduce((a, b) => a + b, 0) +
        Object.values(clean.heroRelics).reduce((a, b) => a + b, 0);
      slots.push({
        slotId,
        empty: false,
        savedAt: parsed.savedAt ?? Date.now(),
        heroId: clean.selectedHero,
        zoneId: clean.selectedZone,
        gold: clean.gold,
        totalUpgrades,
        data: clean,
      });
    } catch {
      slots.push({ slotId, empty: true });
    }
  }
  return slots;
}

export function saveToSlot(slotId: number, data: SaveData): void {
  try {
    const payload: StoredSlotPayload = {
      savedAt: Date.now(),
      data: sanitizeSave(data),
    };
    localStorage.setItem(`${SLOT_PREFIX}${slotId}`, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

export function loadFromSlot(slotId: number): SaveData | null {
  try {
    const raw = localStorage.getItem(`${SLOT_PREFIX}${slotId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSlotPayload;
    const clean = sanitizeSave(parsed.data ?? {});
    persistSave(clean);
    return clean;
  } catch {
    return null;
  }
}

export function deleteSaveSlot(slotId: number): void {
  try {
    localStorage.removeItem(`${SLOT_PREFIX}${slotId}`);
  } catch {
    // ignore
  }
}

