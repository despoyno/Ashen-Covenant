import type { HeroId, SaveData, UniversalWeaponId } from '../core/types';

export interface CraftGearRecipe {
  id: string;
  nameRu: string;
  nameEn: string;
  descRu: string;
  descEn: string;
  goldCost: number;
  materials: Partial<Record<keyof SaveData['materials'], number>>;
}

export interface UniversalWeaponRecipe {
  id: UniversalWeaponId;
  zoneOrigin: number; // 1 = base, 2..5 = zone weapons
  nameRu: string;
  nameEn: string;
  descRu: string;
  descEn: string;
  goldCost: number;
  materials: Partial<Record<keyof SaveData['materials'], number>>;
  colorHex: number;
  damageBonus: number;
  areaBonus: number;
  critBonus: number;
  cooldownBonus: number; // e.g. 0.1 = -10% cooldown
}

export interface ArtifactDefinition {
  id: string;
  nameRu: string;
  nameEn: string;
  descRu: string;
  descEn: string;
  unlockHintRu: string;
  unlockHintEn: string;
  damageBonus?: number;
  areaBonus?: number;
  speedBonus?: number;
  hpBonus?: number;
  magnetBonus?: number;
}

export interface RotatingShopOffer {
  id: string;
  titleRu: string;
  titleEn: string;
  descRu: string;
  descEn: string;
  goldCost: number;
  minBoss1?: boolean;
  rewardKind: 'material_bundle' | 'gold_cache' | 'hero_relic_boost' | 'artifact_shard';
  materialKey?: keyof SaveData['materials'];
  materialAmt?: number;
}

export const GEAR_RECIPES: CraftGearRecipe[] = [
  {
    id: 'iron_sigil',
    nameRu: 'Железная печать',
    nameEn: 'Iron Sigil',
    descRu: '+3 плоской брони во всех вылазках',
    descEn: '+3 flat armor in all runs',
    goldCost: 120,
    materials: { cursed_iron: 3 },
  },
  {
    id: 'blood_charm',
    nameRu: 'Кровавый оберег',
    nameEn: 'Blood Charm',
    descRu: '+12% урона ко всему арсеналу',
    descEn: '+12% damage across all weapons',
    goldCost: 160,
    materials: { plague_bone: 4, cursed_iron: 2 },
  },
  {
    id: 'wind_spur',
    nameRu: 'Шпора ветра',
    nameEn: 'Wind Spur',
    descRu: '+8% скорости передвижения',
    descEn: '+8% movement speed',
    goldCost: 140,
    materials: { astral_dust: 3 },
  },
  {
    id: 'void_lens',
    nameRu: 'Линза Небытия',
    nameEn: 'Void Lens',
    descRu: '+7% шанса критического удара',
    descEn: '+7% critical hit chance',
    goldCost: 220,
    materials: { void_shard: 3, astral_dust: 2 },
  },
];

// 1 Base + 4 Zone Universal Craftable Weapons
// Cost balanced so 1 clear at Difficulty 5 (matMult x3 -> ~12-15 zone mats) or 2 clears at Difficulty 4 (matMult x2 -> ~8-9 mats) suffices!
export const UNIVERSAL_WEAPONS: UniversalWeaponRecipe[] = [
  {
    id: 'oath_halberd',
    zoneOrigin: 1,
    nameRu: 'Алебарда Клятвы (База)',
    nameEn: 'Oath Halberd (Base)',
    descRu: 'Универсальное древковое оружие: широкий размашистый взмах (+22% урона, +20% площади), заменяет базовый клинок/посох/гримуар.',
    descEn: 'Universal polearm: wide sweeping cleave (+22% dmg, +20% area), replaces hero signature weapon.',
    goldCost: 260,
    materials: { plague_bone: 6, cursed_iron: 6 },
    colorHex: 0xd9b574,
    damageBonus: 0.22,
    areaBonus: 0.2,
    critBonus: 0.04,
    cooldownBonus: 0,
  },
  {
    id: 'mire_trident',
    zoneOrigin: 2,
    nameRu: 'Трезубец Топи (Локация II)',
    nameEn: 'Mire Trident (Zone II)',
    descRu: 'Болотное пронзающее оружие: пускает веер из 3 ядовитых волн и бьёт вблизи (+30% урона, +25% площади).',
    descEn: 'Swamp piercing weapon: fires 3 venomous waves + thrust (+30% dmg, +25% area).',
    goldCost: 420,
    materials: { plague_bone: 12, cursed_iron: 4 },
    colorHex: 0x5fd962,
    damageBonus: 0.3,
    areaBonus: 0.25,
    critBonus: 0.06,
    cooldownBonus: 0.06,
  },
  {
    id: 'grave_scythe',
    zoneOrigin: 3,
    nameRu: 'Коса Погоста (Локация III)',
    nameEn: 'Graveyard Scythe (Zone III)',
    descRu: 'Кладбищенский жнец: круговые леденящие дуги вокруг героя и бумеранг-серп (+36% урона, +10% крита).',
    descEn: 'Graveyard reaper: full-circle spectral arcs & boomerang sickle (+36% dmg, +10% crit).',
    goldCost: 500,
    materials: { cursed_iron: 12, plague_bone: 4 },
    colorHex: 0x7fd6b8,
    damageBonus: 0.36,
    areaBonus: 0.3,
    critBonus: 0.1,
    cooldownBonus: 0.08,
  },
  {
    id: 'ancestral_sunlance',
    zoneOrigin: 4,
    nameRu: 'Солнечное Копьё Предков (Локация IV)',
    nameEn: 'Ancestral Sunlance (Zone IV)',
    descRu: 'Реликвия Храма Предков: пробивающие золотые лучи насквозь и вспышка вокруг (+44% урона, -12% откат).',
    descEn: 'Temple relic: piercing golden lances + radiant burst (+44% dmg, -12% cooldown).',
    goldCost: 580,
    materials: { astral_dust: 12, cursed_iron: 4 },
    colorHex: 0xf4cf6b,
    damageBonus: 0.44,
    areaBonus: 0.32,
    critBonus: 0.1,
    cooldownBonus: 0.12,
  },
  {
    id: 'void_scepter',
    zoneOrigin: 5,
    nameRu: 'Скипетр Чумы (Локация V)',
    nameEn: 'Plague Void Scepter (Zone V)',
    descRu: 'Венец Тронного Зала: взрывные залпы Бездны с цепным эхом и аурой (+55% урона, +40% площади).',
    descEn: 'Throne Hall apex weapon: explosive void salvos + pulsing nova (+55% dmg, +40% area).',
    goldCost: 700,
    materials: { void_shard: 12, astral_dust: 6 },
    colorHex: 0xe23b5a,
    damageBonus: 0.55,
    areaBonus: 0.4,
    critBonus: 0.14,
    cooldownBonus: 0.15,
  },
];

export const ARTIFACTS: ArtifactDefinition[] = [
  {
    id: 'ember_heart',
    nameRu: 'Сердце Угля',
    nameEn: 'Ember Heart',
    descRu: '+15% ко всему урону и +25 Max HP',
    descEn: '+15% global damage & +25 Max HP',
    unlockHintRu: 'Победите первого босса (Окраины Чумы)',
    unlockHintEn: 'Defeat the first boss (Plague Outskirts)',
    damageBonus: 0.15,
    hpBonus: 25,
  },
  {
    id: 'mire_crown',
    nameRu: 'Венец Трясины',
    nameEn: 'Mire Crown',
    descRu: '+18% к площади умений и +1.2м притяжения сфер',
    descEn: '+18% skill area & +1.2m pickup magnet',
    unlockHintRu: 'Очистите Гнилые Топи (Локация II)',
    unlockHintEn: 'Clear Rotting Swamps (Zone II)',
    areaBonus: 0.18,
    magnetBonus: 1.2,
  },
  {
    id: 'pale_lantern',
    nameRu: 'Бледный Фонарь Погоста',
    nameEn: 'Pale Grave Lantern',
    descRu: '+12% к скорости и +12% ко всему урону',
    descEn: '+12% move speed & +12% damage',
    unlockHintRu: 'Очистите Забытое Кладбище (Локация III)',
    unlockHintEn: 'Clear Forgotten Graveyard (Zone III)',
    speedBonus: 0.12,
    damageBonus: 0.12,
  },
  {
    id: 'ancestral_seal',
    nameRu: 'Печать Отрешения',
    nameEn: 'Seal of Renunciation',
    descRu: '+25% к площади умений и +40 Max HP',
    descEn: '+25% skill area & +40 Max HP',
    unlockHintRu: 'Очистите Храм Предков (Локация IV)',
    unlockHintEn: 'Clear Temple of the Ancestors (Zone IV)',
    areaBonus: 0.25,
    hpBonus: 40,
  },
];

const ROTATING_POOL: RotatingShopOffer[] = [
  {
    id: 'rot_bones',
    titleRu: 'Связка чумных костей (×3)',
    titleEn: 'Plague Bone Bundle (×3)',
    descRu: 'Редкий материал болот и окраин для ковки реликвий.',
    descEn: 'Rare Swamp & Outskirts forging material.',
    goldCost: 110,
    rewardKind: 'material_bundle',
    materialKey: 'plague_bone',
    materialAmt: 3,
  },
  {
    id: 'rot_iron',
    titleRu: 'Слитки проклятого железа (×3)',
    titleEn: 'Cursed Iron Ingots (×3)',
    descRu: 'Кладбищенский металл для кузнечных чертежей.',
    descEn: 'Graveyard-forged iron for blueprints.',
    goldCost: 130,
    rewardKind: 'material_bundle',
    materialKey: 'cursed_iron',
    materialAmt: 3,
  },
  {
    id: 'rot_dust',
    titleRu: 'Ларец астральной пыли (×3)',
    titleEn: 'Astral Dust Coffer (×3)',
    descRu: 'Прах предков из Храма, усиливающий древковое оружие.',
    descEn: 'Ancestral temple dust for high-tier craft.',
    goldCost: 165,
    minBoss1: true,
    rewardKind: 'material_bundle',
    materialKey: 'astral_dust',
    materialAmt: 3,
  },
  {
    id: 'rot_void',
    titleRu: 'Осколки Бездны (×2)',
    titleEn: 'Void Shards (×2)',
    descRu: 'Кристаллизованная эссенция Тронного Зала.',
    descEn: 'Crystallized Throne Hall essence.',
    goldCost: 220,
    minBoss1: true,
    rewardKind: 'material_bundle',
    materialKey: 'void_shard',
    materialAmt: 2,
  },
  {
    id: 'rot_relic_oil',
    titleRu: 'Благовоние ремесленника',
    titleEn: 'Artisan Relic Oil',
    descRu: 'Немедленно закаляет реликвию выбранного героя (+1 ур.).',
    descEn: 'Instantly tempers selected hero relic (+1 Lv).',
    goldCost: 280,
    minBoss1: true,
    rewardKind: 'hero_relic_boost',
  },
];

export function getRotatingShopOffers(save: SaveData): RotatingShopOffer[] {
  const pool = ROTATING_POOL.filter((item) => !item.minBoss1 || save.boss1Defeated);
  const seed = save.shopRotationSeed || 1;
  const rotated: RotatingShopOffer[] = [];
  for (let i = 0; i < Math.min(3, pool.length); i++) {
    rotated.push(pool[(seed + i) % pool.length]);
  }
  return rotated;
}

export function getDwarfDialogue(heroId: HeroId, lang: 'ru' | 'en', boss1Defeated: boolean): string {
  const ru = lang === 'ru';
  if (heroId === 'paladin') {
    if (boss1Defeated) {
      return ru
        ? '«Твои доспехи звенят, сэр Паладин! Страж рухнул — моя наковальня эволюций теперь открыта для твоего двуручника!»'
        : '"Your plate rings true, Sir Paladin! The Warden fell—my Evolution Forge now stands open for your greatsword!"';
    }
    return ru
      ? '«Ха! Тяжёлая сталь любит крепкие руки, Паладин. Занеси клинок в огонь — и ни одна тварь на Окраинах не удержит твой щит!»'
      : '"Hah! Heavy steel loves steady hands, Paladin. Bring your blade to the hearth—no beast on the Outskirts will hold against your shield!"';
  }
  if (heroId === 'saint') {
    if (boss1Defeated) {
      return ru
        ? '«Свет посоха согревает даже мою копоть, Святая. Бери закалённое древко — в Топях и Храме предков без него туго.»'
        : '"Your crosier’s light warms even my soot, Saint. Take tempered shaftcraft—you will need it in the Swamps and Ancestral Temple."';
    }
    return ru
      ? '«Поклон тебе, Святая. Я не торгую книгами — только чистой бронзой для твоего посоха и оберегами от скверны. Выбирай с миром.»'
      : '"My bow to you, Saint. I deal not in books—only pure bronze for your staff and wards against blight. Choose in peace."';
  }
  // Astrologer
  if (boss1Defeated) {
    return ru
      ? '«Звёздная пыль с твоего плаща искрит громче горна, Астролог! Принёс из Храма свежие свитки — поглядим на твои созвездия.»'
      : '"Stardust off your cloak sparks louder than my bellows, Astrologer! Got fresh wares since the boss fell—let us empower those constellations."';
  }
  return ru
    ? '«Осторожней со звёздным сиянием у углей, Астролог! Слышал, ты читаешь судьбу по воде и фолиантам — а я кую то, что удержит небо на земле.»'
    : '"Mind that starlight near my coals, Astrologer! Heard you read fate in water and tomes—I forge the brass that keeps the heavens grounded."';
}

// Cost doubles on each upgrade level (1..5): 100, 200, 400, 800, 1600
export function getDoublingCost(baseCost: number, currentLevel: number): number {
  return baseCost * Math.pow(2, currentLevel);
}

export function getZoneRelicMaterial(zoneId: number): keyof SaveData['materials'] {
  if (zoneId === 2) return 'plague_bone';
  if (zoneId === 3) return 'cursed_iron';
  if (zoneId === 4) return 'astral_dust';
  return 'void_shard';
}

export function canUpgradeZoneRelic(save: SaveData, zoneId: number): boolean {
  const lvl = save.zoneRelics[zoneId] ?? 0;
  if (lvl >= 5) return false;
  const goldCost = getDoublingCost(80, lvl);
  const matKey = getZoneRelicMaterial(zoneId);
  const matCost = lvl + 1;
  return save.gold >= goldCost && (save.materials[matKey] ?? 0) >= matCost;
}

export function canUpgradeHeroRelic(save: SaveData, heroId: HeroId): boolean {
  const lvl = save.heroRelics[heroId] ?? 0;
  if (lvl >= 5) return false;
  const goldCost = getDoublingCost(100, lvl);
  return save.gold >= goldCost;
}

export function canCraftUniversalWeapon(save: SaveData, id: UniversalWeaponId): boolean {
  if (save.craftedUniversalWeapons.includes(id)) return false;
  const rec = UNIVERSAL_WEAPONS.find((w) => w.id === id);
  if (!rec) return false;
  if (save.gold < rec.goldCost) return false;
  for (const [mKey, req] of Object.entries(rec.materials)) {
    if ((save.materials[mKey as keyof SaveData['materials']] ?? 0) < (req ?? 0)) return false;
  }
  return true;
}
