import type { BestiaryProgress, EnemyType, Language } from './types';

export type BestiaryCategory = 'mob' | 'miniboss' | 'boss';

export interface BestiaryTraitDef {
  id: string;
  phase: 'ability' | 'phase1' | 'phase2';
  titleRu: string;
  titleEn: string;
  descRu: string;
  descEn: string;
}

export interface BestiaryEntryDef {
  id: EnemyType;
  category: BestiaryCategory;
  zones: number[];
  titleKey: string;
  loreRu: string;
  loreEn: string;
  traits: BestiaryTraitDef[];
}

export interface ResolvedBestiaryTraitView {
  id: string;
  phase: 'ability' | 'phase1' | 'phase2';
  unlocked: boolean;
  title: string;
  desc: string;
}

export interface ResolvedBestiaryEntryView {
  id: EnemyType;
  category: BestiaryCategory;
  zones: number[];
  titleKey: string;
  discovered: boolean;
  kills: number;
  lore: string;
  traits: ResolvedBestiaryTraitView[];
  unlockedTraitCount: number;
  totalTraitCount: number;
}

export const BESTIARY_ENTRIES: BestiaryEntryDef[] = [
  // === MOBS ===
  {
    id: 'rat',
    category: 'mob',
    zones: [1],
    titleKey: 'enemy_rat',
    loreRu: 'Юркие разносчики заразы, сбивающиеся в голодные стаи среди руин.',
    loreEn: 'Nimble plague carriers swarming in packs through ruined borderlands.',
    traits: [
      {
        id: 'rat_swarm',
        phase: 'ability',
        titleRu: 'Стайный натиск',
        titleEn: 'Pack Surge',
        descRu: 'Стремительно сближается с героем и атакует плотной группой.',
        descEn: 'Closes distance rapidly and overwhelms targets in tight swarms.',
      },
    ],
  },
  {
    id: 'skeleton',
    category: 'mob',
    zones: [1, 3],
    titleKey: 'enemy_skeleton',
    loreRu: 'Поднятые некромантией воины в проржавевших остатках лат.',
    loreEn: 'Reanimated foot soldiers clad in rusted relics of forgotten wars.',
    traits: [
      {
        id: 'skeleton_march',
        phase: 'ability',
        titleRu: 'Костяная фаланга',
        titleEn: 'Bone Phalanx',
        descRu: 'Неутомимо преследует цель и наносит рубящие удары клинком.',
        descEn: 'Relentlessly marches toward heroes and strikes with rusted blades.',
      },
    ],
  },
  {
    id: 'fanatic',
    category: 'mob',
    zones: [1, 2, 4],
    titleKey: 'enemy_fanatic',
    loreRu: 'Обезумевшие сектанты, поклоняющиеся Разлому и метающие сгустки скверны.',
    loreEn: 'Crazed cultists worshiping the Breach and hurling bolts of blight.',
    traits: [
      {
        id: 'fanatic_bolt',
        phase: 'ability',
        titleRu: 'Сгусток скверны',
        titleEn: 'Blight Bolt',
        descRu: 'Держится на дистанции и выпускает огненно-скверный снаряд.',
        descEn: 'Keeps mid-range distance and hurls burning bolts of blight.',
      },
    ],
  },
  {
    id: 'plague_knight',
    category: 'mob',
    zones: [1, 2, 4],
    titleKey: 'enemy_plague_knight',
    loreRu: 'Тяжеловооружённые рыцари чумы, прикрытые массивным башенным щитом.',
    loreEn: 'Heavily armored plague knights guarding themselves behind tower shields.',
    traits: [
      {
        id: 'knight_front_shield',
        phase: 'ability',
        titleRu: 'Фронтальный оплот',
        titleEn: 'Frontal Bulwark',
        descRu: 'Щит спереди гасит до 65% входящего урона; уязвим с флангов и спины.',
        descEn: 'Front tower shield absorbs 65% of frontal damage; strike from flanks.',
      },
    ],
  },
  {
    id: 'mire_crawler',
    category: 'mob',
    zones: [2],
    titleKey: 'enemy_mire_crawler',
    loreRu: 'Ядовитая тварь из гнилых болот, пропитанная спорами болотной язвы.',
    loreEn: 'Venomous swamp beast saturated with spores of rotting mire.',
    traits: [
      {
        id: 'mire_skitter',
        phase: 'ability',
        titleRu: 'Токсичный рывок',
        titleEn: 'Toxic Skitter',
        descRu: 'Быстро скользит по трясине и разносит ядовитые укусы.',
        descEn: 'Skims across bog water swiftly to deliver venomous bites.',
      },
    ],
  },
  {
    id: 'ash_wraith',
    category: 'mob',
    zones: [3, 5],
    titleKey: 'enemy_ash_wraith',
    loreRu: 'Неупокоенный дух кладбища, сотканный из пепла и проклятий мора.',
    loreEn: 'Restless graveyard apparition woven from ash and plague curses.',
    traits: [
      {
        id: 'wraith_cast',
        phase: 'ability',
        titleRu: 'Пепельный сглаз',
        titleEn: 'Ashen Hex',
        descRu: 'Парит над могилами и мечет проклятые снаряды издалека.',
        descEn: 'Floats above graves and casts cursed bolts from afar.',
      },
    ],
  },
  {
    id: 'cinder_imp',
    category: 'mob',
    zones: [3],
    titleKey: 'enemy_cinder_imp',
    loreRu: 'Злобный пепельный бес, швыряющий раскалённые угли.',
    loreEn: 'Spiteful ember fiend hurling searing cinders across the ruins.',
    traits: [
      {
        id: 'imp_ember',
        phase: 'ability',
        titleRu: 'Угольный выстрел',
        titleEn: 'Cinder Shot',
        descRu: 'Постоянно меняет позицию и бросает огненные искры.',
        descEn: 'Darts unpredictably while lobbing burning cinder projectiles.',
      },
    ],
  },
  {
    id: 'gargoyle',
    category: 'mob',
    zones: [3, 4, 5],
    titleKey: 'enemy_gargoyle',
    loreRu: 'Оживший храмовый страж из чёрного камня с обсидиановыми крыльями.',
    loreEn: 'Animated obsidian temple sentinel carved to crush trespassers.',
    traits: [
      {
        id: 'gargoyle_stone',
        phase: 'ability',
        titleRu: 'Каменный панцирь',
        titleEn: 'Stone Carapace',
        descRu: 'Высокий запас прочности и тяжёлые удары в ближнем бою.',
        descEn: 'High stone resilience paired with crushing melee impacts.',
      },
    ],
  },
  {
    id: 'void_stalker',
    category: 'mob',
    zones: [5],
    titleKey: 'enemy_void_stalker',
    loreRu: 'Хищная тень Тронного зала, чувствующая малейшее колебание маны.',
    loreEn: 'Predatory shadow prowling the Throne Hall, drawn to arcane energy.',
    traits: [
      {
        id: 'stalker_hunt',
        phase: 'ability',
        titleRu: 'Клинок пустоты',
        titleEn: 'Void Lunge',
        descRu: 'Необычайно высокая скорость преследования в узких коридорах.',
        descEn: 'Blistering pursuit speed ideal for ambushes in narrow halls.',
      },
    ],
  },
  {
    id: 'astral_sentinel',
    category: 'mob',
    zones: [5],
    titleKey: 'enemy_astral_sentinel',
    loreRu: 'Искажённый хранитель чумного престола, окружённый кольцами магии.',
    loreEn: 'Corrupted throne guardian ringed by orbiting astral sigils.',
    traits: [
      {
        id: 'sentinel_orb',
        phase: 'ability',
        titleRu: 'Орбитальный залп',
        titleEn: 'Orbital Salvo',
        descRu: 'Выпускает сгустки энергии пустоты на средней дистанции.',
        descEn: 'Fires focused bolts of void energy from mid-range orbit.',
      },
    ],
  },

  // === MINI-BOSSES ===
  {
    id: 'mini_boss_1',
    category: 'miniboss',
    zones: [1, 2, 3],
    titleKey: 'boss_mini_1',
    loreRu: 'Жестокий каратель падшего ордена, выходящий на охоту на третьей минуте.',
    loreEn: 'Brutal executioner of the fallen order emerging to hunt survivors.',
    traits: [
      {
        id: 'mini1_ring',
        phase: 'ability',
        titleRu: 'Кольцо возмездия',
        titleEn: 'Retribution Ring',
        descRu: 'Периодически выпускает кольцо из 8 магических снарядов вокруг себя.',
        descEn: 'Periodically unleashes an 8-bolt radial volley around itself.',
      },
    ],
  },
  {
    id: 'mini_boss_2',
    category: 'miniboss',
    zones: [3, 4, 5],
    titleKey: 'boss_mini_2',
    loreRu: 'Парящий вестник скверны, искажающий пространство тёмными рунами.',
    loreEn: 'Levitating herald of blight distorting reality with dark runes.',
    traits: [
      {
        id: 'mini2_ring',
        phase: 'ability',
        titleRu: 'Зеркальный хоровод',
        titleEn: 'Mirror Volley',
        descRu: 'Разбрасывает вращающееся кольцо из 14 сгустков скверны.',
        descEn: 'Emits a rotating radial ring of 14 blight projectiles.',
      },
    ],
  },

  // === BOSSES ===
  {
    id: 'plague_doctor',
    category: 'boss',
    zones: [1],
    titleKey: 'boss_plague_doctor',
    loreRu: 'Первый владыка Чумных окраин, призывающий миазмы перед пробуждением Древня.',
    loreEn: 'Harbinger of the Plague Outskirts who awakens the Elder Treant upon defeat.',
    traits: [
      {
        id: 'pd_fan',
        phase: 'phase1',
        titleRu: 'Веер чумных склянок',
        titleEn: 'Plague Vial Fan',
        descRu: 'Метает веер ядовитых сгустков по направлению к герою.',
        descEn: 'Throws a spread fan of toxic projectiles toward the hero.',
      },
    ],
  },
  {
    id: 'sahur',
    category: 'boss',
    zones: [1],
    titleKey: 'boss_sahur',
    loreRu: 'Исполинский живой дуб, пробуждённый мором. Кора его трещит, а сердцевина пылает янтарной скверной.',
    loreEn: 'Colossal living oak awakened by blight, its bark splitting around a burning amber core.',
    traits: [
      {
        id: 'treant_dash',
        phase: 'phase1',
        titleRu: 'Пролом корнями',
        titleEn: 'Root Charge',
        descRu: 'Резкий таранный рывок сквозь арену с тяжёлым ударом ветвей.',
        descEn: 'Surges rapidly across the clearing with a crushing branch charge.',
      },
      {
        id: 'treant_slam',
        phase: 'phase1',
        titleRu: 'Удар стволом',
        titleEn: 'Timber Slam',
        descRu: 'Обрушивает корни на землю, порождая волну из 12 янтарных сгустков.',
        descEn: 'Slams ancient roots down, erupting a 12-projectile amber shockwave.',
      },
      {
        id: 'treant_whirlwind',
        phase: 'phase1',
        titleRu: 'Вихрь кроны',
        titleEn: 'Canopy Whirlwind',
        descRu: 'Раскручивается вихрем и непрерывно разбрасывает щепки и споры.',
        descEn: 'Spins violently while scattering splinters and blight spores.',
      },
      {
        id: 'treant_bolts',
        phase: 'phase1',
        titleRu: 'Янтарный обстрел',
        titleEn: 'Amber Volley',
        descRu: 'Указывает ветвью на цель и запускает прицельную серию смоляных зарядов.',
        descEn: 'Points a gnarled limb and fires aimed bolts of burning resin.',
      },
      {
        id: 'treant_log',
        phase: 'phase1',
        titleRu: 'Катящееся бревно',
        titleEn: 'Bouncing Timber',
        descRu: 'Пускает тяжёлое бревно, отскакивающее от границ арены и колонн.',
        descEn: 'Launches a heavy rolling log that rebounds off obstacles and bounds.',
      },
      {
        id: 'treant_ring',
        phase: 'phase1',
        titleRu: 'Круг спор',
        titleEn: 'Spore Ring',
        descRu: 'Выстреливает вращающееся кольцо из 10 лесных сгустков.',
        descEn: 'Unleashes a spinning 10-way ring of blighted spores.',
      },
      {
        id: 'treant_phase2',
        phase: 'phase2',
        titleRu: 'Пробуждение рощи (50% HP)',
        titleEn: 'Grove Awakening (50% HP)',
        descRu: 'На половине здоровья ускоряется и призывает элитных чумных рыцарей.',
        descEn: 'At 50% HP gains fury speed and summons elite Plague Knights.',
      },
    ],
  },
  {
    id: 'blight_matriarch',
    category: 'boss',
    zones: [2],
    titleKey: 'boss_blight_matriarch',
    loreRu: 'Хозяйка гнилых болот, укрывающая топи облаками ядовитой язвы.',
    loreEn: 'Matron of the rotting swamps shrouding the mire in toxic blight.',
    traits: [
      {
        id: 'matriarch_fan',
        phase: 'phase1',
        titleRu: 'Ядовитый веер',
        titleEn: 'Venom Fan',
        descRu: 'Выпускает тройной веер болотных сгустков.',
        descEn: 'Unleashes a sweeping fan of swamp blight bolts.',
      },
      {
        id: 'matriarch_radial',
        phase: 'phase1',
        titleRu: 'Чумной всплеск',
        titleEn: 'Miasma Nova',
        descRu: 'Распыляет круговую волну спор вокруг себя.',
        descEn: 'Emits a full radial nova of toxic spores.',
      },
      {
        id: 'matriarch_dash',
        phase: 'phase1',
        titleRu: 'Болотный натиск',
        titleEn: 'Mire Surge',
        descRu: 'Совершает рывок вперёд и сотрясает топь ударной волной.',
        descEn: 'Lunges forward and erupts a toxic shockwave slam.',
      },
      {
        id: 'matriarch_phase2',
        phase: 'phase2',
        titleRu: 'Ярость болот (50% HP)',
        titleEn: 'Swamp Fury (50% HP)',
        descRu: 'Ускоряет движение и усиливает плотность ядовитых залпов.',
        descEn: 'Accelerates and intensifies spore volleys below half health.',
      },
    ],
  },
  {
    id: 'ashen_behemoth',
    category: 'boss',
    zones: [3],
    titleKey: 'boss_ashen_behemoth',
    loreRu: 'Огромный голем из могильного камня и пепла, пробуждённый проклятием мора.',
    loreEn: 'Towering colossus of tombstone and ash bound by the plague curse.',
    traits: [
      {
        id: 'behemoth_slam',
        phase: 'phase1',
        titleRu: 'Могильный сокрушитель',
        titleEn: 'Grave Crusher',
        descRu: 'Мощный залп веера огненных осколков с длинным откатом.',
        descEn: 'Slams the ground to send burning gravestone shards forward.',
      },
      {
        id: 'behemoth_radial',
        phase: 'phase1',
        titleRu: 'Пепельная буря',
        titleEn: 'Ash Storm',
        descRu: 'Круговой выброс проклятых углей по всей округе.',
        descEn: 'Radial eruption of cursed cinders across the graveyard.',
      },
      {
        id: 'behemoth_charge',
        phase: 'phase1',
        titleRu: 'Таран склепа',
        titleEn: 'Tomb Ram',
        descRu: 'Проламывается вперёд массивной тушей и вызывает ударную волну.',
        descEn: 'Charges forward heavily, triggering a crushing shockwave.',
      },
      {
        id: 'behemoth_phase2',
        phase: 'phase2',
        titleRu: 'Раскол гробниц (50% HP)',
        titleEn: 'Crypt Fracture (50% HP)',
        descRu: 'Во второй фазе пробивает арену частыми круговыми волнами.',
        descEn: 'Enters phase 2 with relentless radial shockwaves.',
      },
    ],
  },
  {
    id: 'blight_archon',
    category: 'boss',
    zones: [4],
    titleKey: 'boss_blight_archon',
    loreRu: 'Падший верховный жрец Храма предков, проповедующий закон Отрешения.',
    loreEn: 'Fallen high priest of the Ancestor Temple enforcing the law of Renunciation.',
    traits: [
      {
        id: 'archon_fan',
        phase: 'phase1',
        titleRu: 'Кара Отрешения',
        titleEn: 'Judgment Arc',
        descRu: 'Прицельный веер рунных копий вдоль нефа храма.',
        descEn: 'Launches an aimed arc of runic spears down the temple nave.',
      },
      {
        id: 'archon_radial',
        phase: 'phase1',
        titleRu: 'Храмовая печать',
        titleEn: 'Sanctum Seal',
        descRu: 'Расширяющееся кольцо астральной энергии.',
        descEn: 'Projects an expanding astral ring across the stone hall.',
      },
      {
        id: 'archon_dash',
        phase: 'phase1',
        titleRu: 'Сдвиг кары',
        titleEn: 'Purging Blink',
        descRu: 'Стремительно смещается вперёд и обрушивает астральную волну.',
        descEn: 'Dashes forward and unleashes an astral shockwave.',
      },
      {
        id: 'archon_phase2',
        phase: 'phase2',
        titleRu: 'Прорыв купола (50% HP)',
        titleEn: 'Vault Breach (50% HP)',
        descRu: 'Увеличивает натиск и призывает элитных стражей храма.',
        descEn: 'Ramps aggression and calls elite guardians below 50% HP.',
      },
    ],
  },
  {
    id: 'void_sovereign',
    category: 'boss',
    zones: [5],
    titleKey: 'boss_void_sovereign',
    loreRu: 'Владыка Тронного зала Чумы. Его слово скручивает пространство в смертельный вихрь.',
    loreEn: 'Sovereign of the Plague Throne Hall whose will bends corridors into death.',
    traits: [
      {
        id: 'sovereign_fan',
        phase: 'phase1',
        titleRu: 'Веер короны',
        titleEn: 'Crown Barrage',
        descRu: 'Плотный залп алой пустоты по всей ширине зала.',
        descEn: 'Sweeping crimson void barrage spanning the throne hall.',
      },
      {
        id: 'sovereign_radial',
        phase: 'phase1',
        titleRu: 'Пульс чумы',
        titleEn: 'Plague Singularity',
        descRu: 'Спиральное кольцо из множества снарядов с высокой скоростью.',
        descEn: 'High-velocity radial ring of Void Sovereign projectiles.',
      },
      {
        id: 'sovereign_dash',
        phase: 'phase1',
        titleRu: 'Росчерк престола',
        titleEn: 'Throne Cleave',
        descRu: 'Молниеносный выпад вперёд с багровой ударной волной.',
        descEn: 'Rushes forward in a sudden lunge with a crimson shockwave.',
      },
      {
        id: 'sovereign_phase2',
        phase: 'phase2',
        titleRu: 'Престол Небытия (50% HP)',
        titleEn: 'Throne Ascendance (50% HP)',
        descRu: 'Разгоняется до предела и призывает элитную гвардию зала.',
        descEn: 'Unleashes maximum bullet density and summons throne elites.',
      },
    ],
  },
];

export const BESTIARY_BY_ID: Partial<Record<EnemyType, BestiaryEntryDef>> = Object.fromEntries(
  BESTIARY_ENTRIES.map((e) => [e.id, e])
);

export function recordEncounterInMap(
  map: Record<string, BestiaryProgress>,
  enemyType: EnemyType
): { next: Record<string, BestiaryProgress>; changed: boolean } {
  const prev = map[enemyType];
  if (prev?.discovered) return { next: map, changed: false };
  return {
    next: {
      ...map,
      [enemyType]: {
        discovered: true,
        kills: prev?.kills ?? 0,
        seenTraits: prev?.seenTraits ? [...prev.seenTraits] : [],
      },
    },
    changed: true,
  };
}

export function recordKillInMap(
  map: Record<string, BestiaryProgress>,
  enemyType: EnemyType
): { next: Record<string, BestiaryProgress>; changed: boolean } {
  const prev = map[enemyType];
  return {
    next: {
      ...map,
      [enemyType]: {
        discovered: true,
        kills: (prev?.kills ?? 0) + 1,
        seenTraits: prev?.seenTraits ? [...prev.seenTraits] : [],
      },
    },
    changed: true,
  };
}

export function recordTraitInMap(
  map: Record<string, BestiaryProgress>,
  enemyType: EnemyType,
  traitId: string
): { next: Record<string, BestiaryProgress>; changed: boolean } {
  const prev = map[enemyType];
  if (prev?.discovered && prev.seenTraits.includes(traitId)) {
    return { next: map, changed: false };
  }
  const seen = prev?.seenTraits ? [...prev.seenTraits] : [];
  if (!seen.includes(traitId)) seen.push(traitId);
  return {
    next: {
      ...map,
      [enemyType]: {
        discovered: true,
        kills: prev?.kills ?? 0,
        seenTraits: seen,
      },
    },
    changed: true,
  };
}

export function resolveBestiaryEntryView(
  entry: BestiaryEntryDef,
  progress: BestiaryProgress | undefined,
  lang: Language
): ResolvedBestiaryEntryView {
  const discovered = Boolean(progress?.discovered);
  const seenSet = new Set(progress?.seenTraits ?? []);
  const traits: ResolvedBestiaryTraitView[] = entry.traits.map((tr) => {
    const unlocked = discovered && seenSet.has(tr.id);
    return {
      id: tr.id,
      phase: tr.phase,
      unlocked,
      title: unlocked ? (lang === 'ru' ? tr.titleRu : tr.titleEn) : '???',
      desc: unlocked ? (lang === 'ru' ? tr.descRu : tr.descEn) : '???',
    };
  });
  const unlockedTraitCount = traits.filter((tr) => tr.unlocked).length;
  return {
    id: entry.id,
    category: entry.category,
    zones: entry.zones,
    titleKey: entry.titleKey,
    discovered,
    kills: progress?.kills ?? 0,
    lore: discovered ? (lang === 'ru' ? entry.loreRu : entry.loreEn) : '???',
    traits,
    unlockedTraitCount,
    totalTraitCount: traits.length,
  };
}
