import type { SaveData } from './types';

const STORAGE_KEY = 'void_breach_save_v1';

export function createDefaultSave(): SaveData {
  return {
    gold: 250,
    language: 'ru',
    selectedHero: 'paladin',
    selectedSkin: 'default',
    selectedZone: 1,
    selectedDifficulty: 1,
    invulnerable: true, // Kept ON by default per user request ("Пока оставь неуязвимость")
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
  };
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const def = createDefaultSave();
    const validHero =
      parsed.selectedHero === 'paladin' ||
      parsed.selectedHero === 'saint' ||
      parsed.selectedHero === 'astrologer'
        ? parsed.selectedHero
        : def.selectedHero;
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
    };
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
