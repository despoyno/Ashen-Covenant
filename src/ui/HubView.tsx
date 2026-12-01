import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Compass,
  FolderDown,
  Gamepad2,
  Lock,
  Play,
  Shield,
  Sliders,
  Sparkles,
  Store,
  Swords,
  Trash2,
  UserCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { HeroId, Language, PauseEmoteKind, SaveData, SaveSlotMeta } from '../core/types';
import { deleteSaveSlot, hasExistingSave, listSaveSlots, loadFromSlot } from '../core/SaveManager';
import type { HubScreenMode } from '../game/GameEngine';
import { getHeroIdleCatalog, getHeroIdleDef } from '../models/HeroAnimConfig';
import type { ShowcaseWeaponKey } from '../models/WeaponShowcaseModels';
import { computePlayerStats } from '../core/Stats';
import { t } from '../i18n/translations';
import { BestiaryView } from './BestiaryView';
import { DIFFICULTIES, ZONES } from '../systems/ZoneManager';
import { SECONDARY_WEAPONS } from '../systems/UpgradeSystem';
import { tauriBridge } from '../systems/TauriBridge';
import {
  GEAR_RECIPES,
  canUpgradeHeroRelic,
  canUpgradeZoneRelic,
  getDoublingCost,
  getZoneRelicMaterial,
} from '../systems/CraftingSystem';

import dwarfBlacksmithImg from '../assets/images/shop_dwarf_blacksmith_1795947868890.jpg';
import zoneImg1 from '../assets/images/zone_plague_outskirts_1795534397808.jpg';
import zoneImg2 from '../assets/images/zone_shattered_abbey_1795534398075.jpg';
import zoneImg3 from '../assets/images/zone_ash_catacombs_1795534398066.jpg';
import zoneImg4 from '../assets/images/zone_blighted_bastion_1795534399013.jpg';
import zoneImg5 from '../assets/images/zone_void_core_1795534399433.jpg';

const ZONE_PREVIEWS: Record<number, string> = {
  1: zoneImg1,
  2: zoneImg2,
  3: zoneImg3,
  4: zoneImg4,
  5: zoneImg5,
};

type HubScreen =
  | 'main_menu'
  | 'prep_hub'
  | 'character_inspect'
  | 'weapon_viewer'
  | 'party_setup'
  | 'zone_select'
  | 'bestiary'
  | 'load_menu'
  | 'shop'
  | 'settings';

type CharInspectTab = 'attributes' | 'weapon' | 'constellation' | 'lore';

interface HubViewProps {
  save: SaveData;
  onUpdateSave: (updater: (prev: SaveData) => SaveData) => void;
  onNewGame: () => void;
  onStartRun: () => void;
  onScreenModeChange: (mode: HubScreenMode) => void;
  onSetConstellationMode: (active: boolean) => void;
  onSetInspectWeapon: (key: ShowcaseWeaponKey) => void;
  onRotatePreview: (deltaRad: number) => void;
  onZoomPreview: (delta: number) => void;
  onUiClick: () => void;
  onUiHover: () => void;
  onForgeSound: () => void;
  pauseEmote: PauseEmoteKind;
  onCyclePauseEmote: (dir: -1 | 1) => void;
  onSelectPauseEmote: (poseId: PauseEmoteKind) => void;
  onSetShopAudio: (active: boolean) => void;
}

const HeroCrestSvg: React.FC<{ heroId: HeroId; className?: string }> = ({ heroId, className = 'h-6 w-6' }) => {
  if (heroId === 'paladin') {
    return (
      <svg viewBox="0 0 32 32" className={className} fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M16 3L26 7V15C26 22 21.5 26.8 16 29C10.5 26.8 6 22 6 15V7L16 3Z" />
        <path d="M16 8V23M12 13H20" strokeLinecap="round" />
      </svg>
    );
  }
  if (heroId === 'saint') {
    return (
      <svg viewBox="0 0 32 32" className={className} fill="none" stroke="currentColor" strokeWidth="1.8">
        <circle cx="16" cy="11" r="6" />
        <path d="M16 3V29M9 17H23" strokeLinecap="round" />
        <path d="M11 7L16 3L21 7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="16" cy="16" r="10" strokeDasharray="3 2" />
      <path d="M16 4L18.6 13.4L28 16L18.6 18.6L16 28L13.4 18.6L4 16L13.4 13.4L16 4Z" />
    </svg>
  );
};

const HERO_THEME: Record<HeroId, { accent: string; border: string; glowBg: string; starHex: string }> = {
  paladin: {
    accent: 'text-[#d9b394]',
    border: 'border-[#9c3a44]/75',
    glowBg: 'bg-[#8c2630]/20',
    starHex: '#c87368',
  },
  saint: {
    accent: 'text-[#ebca7a]',
    border: 'border-[#c89d54]/75',
    glowBg: 'bg-[#b88f4c]/20',
    starHex: '#e6be72',
  },
  astrologer: {
    accent: 'text-[#b79fe0]',
    border: 'border-[#7d689e]/75',
    glowBg: 'bg-[#6b558e]/20',
    starHex: '#a58bd1',
  },
};

const WEAPON_CATALOG: Array<{
  key: ShowcaseWeaponKey;
  kind: 'primary' | 'secondary';
  titleKey: string;
  descKey: string;
  pairKey?: string;
}> = [
  { key: 'hero_paladin', kind: 'primary', titleKey: 'hero_paladin_weapon', descKey: 'hero_paladin_weapon_desc' },
  { key: 'hero_saint', kind: 'primary', titleKey: 'hero_saint_weapon', descKey: 'hero_saint_weapon_desc' },
  { key: 'hero_astrologer', kind: 'primary', titleKey: 'hero_astrologer_weapon', descKey: 'hero_astrologer_weapon_desc' },
  ...SECONDARY_WEAPONS.map((w) => ({
    key: w.id as ShowcaseWeaponKey,
    kind: 'secondary' as const,
    titleKey: `wpn_${w.id}`,
    descKey: `wpn_${w.id}_desc`,
    pairKey: `pas_${w.pairedPassive}`,
  })),
];

export const HubView: React.FC<HubViewProps> = ({
  save,
  onUpdateSave,
  onNewGame,
  onStartRun,
  onScreenModeChange,
  onSetConstellationMode,
  onSetInspectWeapon,
  onRotatePreview,
  onZoomPreview,
  onUiClick,
  onUiHover,
  onForgeSound,
  pauseEmote,
  onCyclePauseEmote,
  onSelectPauseEmote,
  onSetShopAudio,
}) => {
  const [screen, setScreen] = useState<HubScreen>('main_menu');
  const [charTab, setCharTab] = useState<CharInspectTab>('attributes');
  const [selectedWeapon, setSelectedWeapon] = useState<ShowcaseWeaponKey>('hero_paladin');
  const [shopTab, setShopTab] = useState<'gear' | 'talents'>('gear');
  const [expeditionFlow, setExpeditionFlow] = useState(false);
  const [slots, setSlots] = useState<SaveSlotMeta[]>(() => listSaveSlots());
  const [slotNotice, setSlotNotice] = useState<string | null>(null);
  const [exitNotice, setExitNotice] = useState<string | null>(null);
  const [hapticStatus, setHapticStatus] = useState<string | null>(null);
  const [selectedConstellationNode, setSelectedConstellationNode] = useState(0);
  const [merchantImgErr, setMerchantImgErr] = useState(false);
  const [zoneImgErr, setZoneImgErr] = useState(false);
  const [bestiaryReturnTo, setBestiaryReturnTo] = useState<'main_menu' | 'prep_hub'>('main_menu');

  const dragRef = useRef<{ active: boolean; lastX: number }>({ active: false, lastX: 0 });

  const lang: Language = save.language;
  const heroIds: HeroId[] = ['paladin', 'saint', 'astrologer'];
  const computedHeroStats = computePlayerStats(save.selectedHero, save, {});
  const heroRelicLvl = save.heroRelics[save.selectedHero] ?? 0;
  const activeTheme = HERO_THEME[save.selectedHero];
  const saveExists = hasExistingSave();

  useEffect(() => {
    if (screen === 'character_inspect') {
      onScreenModeChange('character_inspect');
      onSetConstellationMode(charTab === 'constellation');
    } else if (screen === 'weapon_viewer') {
      onSetConstellationMode(false);
      onScreenModeChange('weapon_viewer');
    } else if (screen === 'party_setup') {
      onSetConstellationMode(false);
      onScreenModeChange('party_setup');
    } else {
      onSetConstellationMode(false);
      onScreenModeChange('none');
    }
  }, [screen, charTab, onScreenModeChange, onSetConstellationMode]);

  useEffect(() => {
    onSetShopAudio(screen === 'shop');
    return () => onSetShopAudio(false);
  }, [screen, onSetShopAudio]);

  // Arrow keys for Party Setup switching
  useEffect(() => {
    if (screen !== 'party_setup') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        const idx = heroIds.indexOf(save.selectedHero);
        const next = heroIds[(idx - 1 + heroIds.length) % heroIds.length];
        onUpdateSave((p) => ({ ...p, selectedHero: next }));
      } else if (e.key === 'ArrowRight') {
        const idx = heroIds.indexOf(save.selectedHero);
        const next = heroIds[(idx + 1) % heroIds.length];
        onUpdateSave((p) => ({ ...p, selectedHero: next }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, save.selectedHero, onUpdateSave]);

  const navigate = (next: HubScreen) => {
    onUiClick();
    setExitNotice(null);
    if (next === 'load_menu') {
      setSlots(listSaveSlots());
      setSlotNotice(null);
    }
    if (next === 'weapon_viewer') {
      onSetInspectWeapon(selectedWeapon);
    }
    setScreen(next);
  };

  const stepPartyHero = (dir: -1 | 1) => {
    const idx = heroIds.indexOf(save.selectedHero);
    const next = heroIds[(idx + dir + heroIds.length) % heroIds.length];
    onUpdateSave((p) => ({ ...p, selectedHero: next }));
  };

  const metaKeys: Array<{ key: keyof SaveData['metaUpgrades']; labelRu: string; labelEn: string; bonus: string }> = [
    { key: 'hp', labelRu: 'Здоровье', labelEn: 'Max HP', bonus: '+20 HP' },
    { key: 'damage', labelRu: 'Мощь атаки', labelEn: 'Damage', bonus: '+8%' },
    { key: 'speed', labelRu: 'Скорость', labelEn: 'Move Speed', bonus: '+5%' },
    { key: 'crit', labelRu: 'Шанс крита', labelEn: 'Crit Chance', bonus: '+3%' },
    { key: 'armor', labelRu: 'Броня', labelEn: 'Flat Armor', bonus: '+2' },
    { key: 'magnet', labelRu: 'Магнит душ', labelEn: 'Pickup Radius', bonus: '+0.65m' },
  ];

  const handleBuyMeta = (key: keyof SaveData['metaUpgrades']) => {
    const lvl = save.metaUpgrades[key];
    if (lvl >= 5) return;
    const cost = getDoublingCost(50, lvl);
    if (save.gold < cost) return;
    onForgeSound();
    onUpdateSave((prev) => ({
      ...prev,
      gold: prev.gold - cost,
      metaUpgrades: { ...prev.metaUpgrades, [key]: lvl + 1 },
    }));
  };

  const handleUpgradeZoneRelic = (zoneId: number) => {
    if (!canUpgradeZoneRelic(save, zoneId)) return;
    const lvl = save.zoneRelics[zoneId] ?? 0;
    const goldCost = getDoublingCost(80, lvl);
    const matKey = getZoneRelicMaterial(zoneId);
    const matCost = lvl + 1;
    onForgeSound();
    onUpdateSave((prev) => ({
      ...prev,
      gold: prev.gold - goldCost,
      materials: { ...prev.materials, [matKey]: prev.materials[matKey] - matCost },
      zoneRelics: { ...prev.zoneRelics, [zoneId]: lvl + 1 },
    }));
  };

  const handleUpgradeHeroRelic = (heroId: HeroId) => {
    if (!canUpgradeHeroRelic(save, heroId)) return;
    const lvl = save.heroRelics[heroId] ?? 0;
    const cost = getDoublingCost(100, lvl);
    onForgeSound();
    onUpdateSave((prev) => ({
      ...prev,
      gold: prev.gold - cost,
      heroRelics: { ...prev.heroRelics, [heroId]: lvl + 1 },
    }));
  };

  const handleCraftOrEquip = (recipeId: string) => {
    const owned = save.craftedGear.includes(recipeId);
    if (owned) {
      onUiClick();
      const equipped = save.equippedGear.includes(recipeId);
      onUpdateSave((prev) => ({
        ...prev,
        equippedGear: equipped
          ? prev.equippedGear.filter((g) => g !== recipeId)
          : [...prev.equippedGear, recipeId],
      }));
      return;
    }

    const recipe = GEAR_RECIPES.find((r) => r.id === recipeId);
    if (!recipe || save.gold < recipe.goldCost) return;
    for (const [mKey, req] of Object.entries(recipe.materials)) {
      if ((save.materials[mKey as keyof SaveData['materials']] ?? 0) < (req ?? 0)) return;
    }

    onForgeSound();
    onUpdateSave((prev) => {
      const nextMats = { ...prev.materials };
      for (const [mKey, req] of Object.entries(recipe.materials)) {
        nextMats[mKey as keyof SaveData['materials']] -= req ?? 0;
      }
      return {
        ...prev,
        gold: prev.gold - recipe.goldCost,
        materials: nextMats,
        craftedGear: [...prev.craftedGear, recipeId],
        equippedGear: [...prev.equippedGear, recipeId],
      };
    });
  };

  // ==========================================================================
  // 1. MAIN MENU (Pure Minimalism — Forged Obsidian & Antique Brass)
  // ==========================================================================
  if (screen === 'main_menu') {
    return (
      <div className="fixed inset-0 z-10 flex flex-col items-center justify-center bg-[#0b0908] px-6 text-[#e8decb]">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 34%, rgba(164, 114, 52, 0.14) 0%, rgba(18, 14, 11, 0.94) 55%, #090706 100%)',
          }}
        />

        <div className="df-panel relative z-10 w-full max-w-[400px] rounded-xl px-7 py-8 text-center">
          <div className="text-[11px] uppercase tracking-[0.3em] text-[#b88f4c] font-semibold">
            {t(lang, 'menuTagline')}
          </div>
          <h1 className="mt-3 font-display text-4xl md:text-[42px] font-bold tracking-wider text-[#efe4cf] text-balance">
            {t(lang, 'gameTitle')}
          </h1>
          <div className="mx-auto mt-5 h-px w-36 bg-gradient-to-r from-transparent via-[#9c7840] to-transparent" />

          <nav className="mt-8 flex flex-col gap-2.5">
            <button
              onMouseEnter={onUiHover}
              onClick={() => navigate('prep_hub')}
              disabled={!saveExists}
              className="df-btn-brass rounded-lg px-6 py-3 text-sm font-bold tracking-wide disabled:opacity-40 transition-all"
            >
              {t(lang, 'menuContinue')}
            </button>

            <button
              onMouseEnter={onUiHover}
              onClick={() => {
                onUiClick();
                onNewGame();
                setScreen('prep_hub');
              }}
              className="df-btn-iron rounded-lg px-6 py-2.5 text-sm font-medium transition-all"
            >
              {t(lang, 'menuNewGame')}
            </button>

            <button
              onMouseEnter={onUiHover}
              onClick={() => navigate('load_menu')}
              className="df-btn-iron rounded-lg px-6 py-2.5 text-sm font-medium transition-all"
            >
              {t(lang, 'menuLoad')}
            </button>

            <button
              onMouseEnter={onUiHover}
              onClick={() => navigate('shop')}
              className="df-btn-iron rounded-lg px-6 py-2.5 text-sm font-medium transition-all"
            >
              {t(lang, 'menuShop')}
            </button>

            <button
              onMouseEnter={onUiHover}
              onClick={() => {
                setBestiaryReturnTo('main_menu');
                navigate('bestiary');
              }}
              className="df-btn-iron rounded-lg px-6 py-2.5 text-sm font-medium transition-all"
            >
              {t(lang, 'menuBestiary')}
            </button>

            <button
              onMouseEnter={onUiHover}
              onClick={() => navigate('settings')}
              className="df-btn-iron rounded-lg px-6 py-2.5 text-sm font-medium transition-all"
            >
              {t(lang, 'menuSettings')}
            </button>

            <div className="my-1.5 h-px w-full bg-[#7c5f35]/30" />

            <button
              onMouseEnter={onUiHover}
              onClick={() => {
                onUiClick();
                const closed = tauriBridge.exitApp();
                if (!closed) {
                  setExitNotice(t(lang, 'menuExitNotice'));
                }
              }}
              className="rounded-lg border border-[#5e472d]/35 bg-[#120e0c] px-6 py-2.5 text-sm font-medium text-[#9e917d] hover:border-[#8c2630]/80 hover:bg-[#1d1112] hover:text-[#dfa0a6] transition-colors"
            >
              {t(lang, 'menuExit')}
            </button>
          </nav>

          {exitNotice && (
            <p className="mt-4 text-xs text-[#9e917d] leading-relaxed">{exitNotice}</p>
          )}
        </div>
      </div>
    );
  }

  // ==========================================================================
  // 2. PREP HUB / ARCHIVE EQUIPMENT SCREEN (Tactile Iron & Brass Sanctum)
  // ==========================================================================
  if (screen === 'prep_hub') {
    const hubSections = [
      {
        id: 'characters',
        label: t(lang, 'prepChars'),
        icon: UserCheck,
        onClick: () => navigate('character_inspect'),
      },
      {
        id: 'weapons',
        label: t(lang, 'prepWeapons'),
        icon: Swords,
        onClick: () => navigate('weapon_viewer'),
      },
      {
        id: 'zones',
        label: t(lang, 'prepZones'),
        icon: Compass,
        onClick: () => {
          setExpeditionFlow(false);
          navigate('zone_select');
        },
      },
      {
        id: 'shop',
        label: t(lang, 'prepShop'),
        icon: Store,
        onClick: () => navigate('shop'),
      },
      {
        id: 'bestiary',
        label: t(lang, 'menuBestiary'),
        icon: BookOpen,
        onClick: () => {
          setBestiaryReturnTo('prep_hub');
          navigate('bestiary');
        },
      },
    ];

    return (
      <div
        className="fixed inset-0 z-10 flex flex-col justify-between overflow-hidden p-6 md:p-10 text-[#e8decb]"
        style={{
          background:
            'radial-gradient(ellipse at 50% 42%, #1d1510 0%, #100c0a 56%, #080706 100%)',
        }}
      >
        {/* Subtle Tarnished Brass Astrolabe Lines */}
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
          viewBox="0 0 1200 720"
          preserveAspectRatio="xMidYMid slice"
          fill="none"
        >
          <circle cx="600" cy="760" r="460" stroke="#b88f4c" strokeWidth="1" />
          <circle cx="600" cy="760" r="590" stroke="#94713b" strokeWidth="0.7" strokeDasharray="5 7" />
          <circle cx="600" cy="760" r="720" stroke="#7c5f35" strokeWidth="0.6" />
          <circle cx="240" cy="180" r="2.0" fill="#d9b574" />
          <circle cx="430" cy="130" r="1.6" fill="#d9b574" />
          <circle cx="770" cy="150" r="2.2" fill="#d9b574" />
          <circle cx="960" cy="210" r="1.6" fill="#d9b574" />
          <circle cx="320" cy="360" r="1.5" fill="#b88f4c" />
          <circle cx="880" cy="340" r="1.5" fill="#b88f4c" />
        </svg>

        {/* Top Bar */}
        <header className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onMouseEnter={onUiHover}
              onClick={() => navigate('main_menu')}
              className="df-btn-iron flex items-center gap-2 rounded-lg px-4 py-2 text-xs md:text-sm font-medium transition-all"
            >
              <ArrowLeft className="h-4 w-4 text-[#c89d54]" />
              <span>{t(lang, 'backToMenu')}</span>
            </button>
            <h2 className="font-display text-lg md:text-2xl font-bold tracking-wide text-[#efe4cf]">
              {t(lang, 'prepHubTitle')}
            </h2>
          </div>

          <div className="flex items-center gap-4 text-xs md:text-sm">
            <span className="text-[#a89b87]">
              {t(lang, `hero_${save.selectedHero}`)} · {t(lang, `zone_${save.selectedZone}`)}
            </span>
            <span className="font-mono-num font-bold text-[#e6be72]">{save.gold}g</span>
            <button
              onMouseEnter={onUiHover}
              onClick={() => {
                onUiClick();
                onUpdateSave((p) => ({ ...p, soundVolume: p.soundVolume > 0.05 ? 0 : 0.55 }));
              }}
              className="df-btn-iron rounded-lg p-2 text-[#d8ccb8] hover:text-[#e6be72]"
              aria-label="Toggle Sound"
            >
              {save.soundVolume > 0.05 ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Center Arched Iron & Brass Medallions */}
        <main className="relative z-10 my-auto flex flex-col items-center justify-center gap-12">
          <div className="flex flex-wrap items-center justify-center gap-7 md:gap-11">
            {hubSections.map((sec, i) => {
              const Icon = sec.icon;
              const arcOffset = i === 1 || i === 3 ? '-translate-y-3' : i === 2 ? '-translate-y-5' : 'translate-y-1';
              return (
                <button
                  key={sec.id}
                  onMouseEnter={onUiHover}
                  onClick={sec.onClick}
                  className={`group flex flex-col items-center gap-3.5 transition-transform hover:-translate-y-2 ${arcOffset}`}
                >
                  <div className="df-btn-iron flex h-24 w-24 md:h-28 md:w-28 items-center justify-center rounded-full border-2 border-[#7c5f35]/70 text-[#dfd2bc] shadow-[inset_0_2px_6px_rgba(232,222,203,0.12),0_10px_22px_rgba(0,0,0,0.72)] group-hover:border-[#d9b574] group-hover:text-[#f0d18c] transition-all">
                    <Icon className="h-10 w-10 md:h-11 md:w-11 stroke-[1.5]" />
                  </div>
                  <span className="font-display text-sm md:text-base font-semibold tracking-wide text-[#e5dac6] group-hover:text-[#f0d18c] transition-colors">
                    {sec.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Primary Expedition Flow Button ("Начать" -> Party Setup -> Location -> Combat) */}
          <div className="flex flex-col items-center gap-2.5">
            <button
              onMouseEnter={onUiHover}
              onClick={() => {
                setExpeditionFlow(true);
                navigate('party_setup');
              }}
              className="df-btn-brass flex items-center gap-3 rounded-lg px-12 py-3.5 font-display text-lg font-bold tracking-wider transition-all"
            >
              <Play className="h-5 w-5 fill-current" />
              <span>{t(lang, 'prepBegin')}</span>
            </button>
            <div className="text-xs text-[#9e917d]">{t(lang, 'prepBeginHint')}</div>
          </div>
        </main>

        {/* Bottom Bound Tome & Brass Spine Motif */}
        <footer className="relative z-10 flex justify-center pb-1">
          <svg width="160" height="44" viewBox="0 0 160 44" fill="none" className="opacity-80">
            <path
              d="M16 32 C42 22, 68 24, 80 34 C92 24, 118 22, 144 32 L134 10 C112 4, 92 8, 80 18 C68 8, 48 4, 26 10 Z"
              stroke="#b88f4c"
              strokeWidth="1.5"
              fill="rgba(76, 52, 26, 0.45)"
            />
            <line x1="80" y1="18" x2="80" y2="35" stroke="#d9b574" strokeWidth="1.5" />
          </svg>
        </footer>
      </div>
    );
  }

  // ==========================================================================
  // 2Б. CHARACTER INSPECT SCREEN (Genshin Attributes / Weapon / Constellations)
  // ==========================================================================
  if (screen === 'character_inspect') {
    const statRows = [
      { label: t(lang, 'stat_maxHp'), val: `${computedHeroStats.maxHp}` },
      { label: t(lang, 'stat_damage'), val: `x${computedHeroStats.damageMult.toFixed(2)}` },
      { label: t(lang, 'stat_armor'), val: `${computedHeroStats.armor}` },
      { label: t(lang, 'stat_critChance'), val: `${Math.round(computedHeroStats.critChance * 100)}%` },
      { label: t(lang, 'stat_moveSpeed'), val: `${computedHeroStats.moveSpeed.toFixed(1)} m/s` },
      { label: t(lang, 'stat_pickupRadius'), val: `${computedHeroStats.pickupRadius.toFixed(1)} m` },
    ];

    const constellationNodes = [
      { x: 50, y: 16, nameRu: 'Пробуждение клинка', nameEn: 'Awakened Edge' },
      { x: 38, y: 38, nameRu: 'Несокрушимый дух', nameEn: 'Unbroken Spirit' },
      { x: 64, y: 46, nameRu: 'Резонанс эфира', nameEn: 'Aether Resonance' },
      { x: 35, y: 66, nameRu: 'Зов реликвии', nameEn: 'Relic Calling' },
      { x: 58, y: 74, nameRu: 'Печать возвышения', nameEn: 'Seal of Ascension' },
      { x: 48, y: 88, nameRu: 'Истинная форма', nameEn: 'True Manifestation' },
    ];

    const idleCatalog = getHeroIdleCatalog(save.selectedHero);
    const activeIdle = getHeroIdleDef(save.selectedHero, pauseEmote);

    return (
      <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 md:p-7">
        {/* Top Bar */}
        <header className="pointer-events-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onMouseEnter={onUiHover}
              onClick={() => navigate('prep_hub')}
              className="df-btn-iron flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs md:text-sm font-medium transition-all"
            >
              <ArrowLeft className="h-4 w-4 text-[#c89d54]" />
              <span>{t(lang, 'backToHub')}</span>
            </button>
            <div className="text-xs md:text-sm text-[#cfc7ba]">
              <span className={activeTheme.accent}>{t(lang, `element_${save.selectedHero}`)}</span>
              <span className="mx-2 text-[#7c5f35]">/</span>
              <span className="font-display font-bold text-[#efe4cf]">{t(lang, `hero_${save.selectedHero}`)}</span>
            </div>
          </div>

          <div className="font-mono-num text-sm font-bold text-[#e6be72]">{save.gold}g</div>
        </header>

        {/* Main 3-Zone Layout: Left Rail + Tabs | Center 3D Hero or Constellation | Right Details */}
        <div className="my-auto flex flex-1 flex-col md:flex-row items-stretch justify-between gap-4 py-4 min-h-0">
          {/* Left Character Switcher + Dark Fantasy Tabs */}
          <div className="pointer-events-auto flex gap-4">
            <div className="flex flex-col gap-2.5 justify-center">
              {heroIds.map((hId) => {
                const active = save.selectedHero === hId;
                const theme = HERO_THEME[hId];
                return (
                  <button
                    key={hId}
                    onMouseEnter={onUiHover}
                    onClick={() => onUpdateSave((p) => ({ ...p, selectedHero: hId }))}
                    title={t(lang, `hero_${hId}`)}
                    className={`flex h-12 w-12 items-center justify-center rounded-full border-2 transition-all ${
                      active
                        ? `${theme.border} ${theme.glowBg} ${theme.accent} scale-110 shadow-[0_6px_16px_rgba(0,0,0,0.75)]`
                        : 'df-btn-iron text-[#9e917d] hover:text-[#e8decb]'
                    }`}
                  >
                    <HeroCrestSvg heroId={hId} className="h-5 w-5" />
                  </button>
                );
              })}
            </div>

            <nav className="flex flex-col justify-center gap-2 text-sm">
              {(
                [
                  { id: 'attributes', label: t(lang, 'charTabAttributes') },
                  { id: 'weapon', label: t(lang, 'charTabWeapon') },
                  { id: 'constellation', label: t(lang, 'charTabConstellation') },
                  { id: 'lore', label: t(lang, 'charTabLore') },
                ] as const
              ).map((item) => {
                const active = charTab === item.id;
                return (
                  <button
                    key={item.id}
                    onMouseEnter={onUiHover}
                    onClick={() => {
                      onUiClick();
                      setCharTab(item.id);
                    }}
                    className={`flex items-center gap-2.5 px-3 py-2 text-left transition-colors ${
                      active
                        ? 'font-semibold text-[#efe4cf]'
                        : 'text-[#9e917d] hover:text-[#e8decb]'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rotate-45 transition-colors ${
                        active ? 'bg-[#d9b574]' : 'bg-[#5d4728]'
                      }`}
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Center Interactive Stage (3D Hero Drag OR Relic Constellation Diagram) */}
          {charTab === 'constellation' ? (
            <div className="pointer-events-auto relative flex-1 flex items-center justify-center min-h-[260px]">
              <svg viewBox="0 0 100 100" className="h-[320px] w-[320px] md:h-[400px] md:w-[400px] overflow-visible">
                <circle
                  cx="50"
                  cy="52"
                  r="38"
                  fill="none"
                  stroke={activeTheme.starHex}
                  strokeWidth="0.45"
                  strokeOpacity="0.4"
                />
                <circle
                  cx="50"
                  cy="52"
                  r="27"
                  fill="none"
                  stroke={activeTheme.starHex}
                  strokeWidth="0.35"
                  strokeDasharray="2 2"
                  strokeOpacity="0.32"
                />
                {constellationNodes.map((n, idx) => {
                  if (idx === 0) return null;
                  const prev = constellationNodes[idx - 1];
                  const unlocked = heroRelicLvl >= idx;
                  return (
                    <line
                      key={`line_${idx}`}
                      x1={prev.x}
                      y1={prev.y}
                      x2={n.x}
                      y2={n.y}
                      stroke={activeTheme.starHex}
                      strokeWidth={unlocked ? '0.9' : '0.45'}
                      strokeOpacity={unlocked ? 0.92 : 0.3}
                    />
                  );
                })}
                {constellationNodes.map((n, idx) => {
                  const unlocked = heroRelicLvl >= idx;
                  const focused = selectedConstellationNode === idx;
                  return (
                    <g
                      key={`node_${idx}`}
                      className="cursor-pointer"
                      onClick={() => {
                        onUiClick();
                        setSelectedConstellationNode(idx);
                      }}
                    >
                      <circle
                        cx={n.x}
                        cy={n.y}
                        r={focused ? 4.4 : 3.2}
                        fill={unlocked ? activeTheme.starHex : '#201914'}
                        fillOpacity={unlocked ? 0.95 : 0.85}
                        stroke={focused ? '#efe4cf' : activeTheme.starHex}
                        strokeWidth={focused ? '0.9' : '0.5'}
                      />
                    </g>
                  );
                })}
              </svg>
            </div>
          ) : (
            <div className="pointer-events-none flex flex-1 flex-col justify-end min-h-[240px]">
              <div
                className="pointer-events-auto flex-1 cursor-grab active:cursor-grabbing"
                onPointerDown={(e) => {
                  dragRef.current = { active: true, lastX: e.clientX };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  if (!dragRef.current.active) return;
                  const dx = e.clientX - dragRef.current.lastX;
                  dragRef.current.lastX = e.clientX;
                  onRotatePreview(-dx * 0.011);
                }}
                onPointerUp={(e) => {
                  dragRef.current.active = false;
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                }}
              />

              <div className="pointer-events-auto mx-auto mb-1 flex flex-col items-center gap-2 rounded-xl border border-[#7c5f35]/55 bg-[#120f0d]/92 px-4 py-2.5 df-bevel">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => {
                      onUiClick();
                      onCyclePauseEmote(-1);
                    }}
                    aria-label={t(lang, 'prevPoseAria')}
                    className="df-btn-iron flex h-7 w-7 items-center justify-center rounded-md"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>

                  <div className="min-w-[205px] text-center">
                    <div className="font-display text-xs font-bold text-[#efe4cf]">
                      {lang === 'ru' ? activeIdle.labelRu : activeIdle.labelEn}
                    </div>
                    <div
                      className={`mt-0.5 text-[10px] font-mono-num ${
                        activeIdle.usesWeapon ? 'text-[#dfb76d]' : 'text-[#9e917d]'
                      }`}
                    >
                      {activeIdle.usesWeapon ? t(lang, 'weaponVisibleTag') : t(lang, 'unarmedPoseTag')}
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      onUiClick();
                      onCyclePauseEmote(1);
                    }}
                    aria-label={t(lang, 'nextPoseAria')}
                    className="df-btn-iron flex h-7 w-7 items-center justify-center rounded-md"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {idleCatalog.map((pose) => {
                    const selected = pose.id === activeIdle.id;
                    return (
                      <button
                        key={pose.id}
                        onClick={() => {
                          onUiClick();
                          onSelectPauseEmote(pose.id);
                        }}
                        title={lang === 'ru' ? pose.labelRu : pose.labelEn}
                        className={`h-6 w-7 rounded border font-mono-num text-[11px] font-semibold transition-all active:translate-y-px ${
                          selected
                            ? 'border-[#d9b574] bg-[#b88f4c] text-[#14100c]'
                            : pose.usesWeapon
                            ? 'border-[#8c5a32]/65 bg-[#201610] text-[#dfb76d] hover:border-[#b88f4c]'
                            : 'border-[#7c5f35]/35 bg-[#1a1612] text-[#a79983] hover:border-[#b88f4c]/60'
                        }`}
                      >
                        {pose.index}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Right Details Column */}
          <aside className="df-panel pointer-events-auto flex w-full md:w-[370px] flex-col justify-between rounded-xl p-5 overflow-y-auto max-h-[72vh] md:max-h-full">
            {charTab === 'constellation' ? (
              <div className="space-y-4">
                <div>
                  <div className={`text-[11px] uppercase tracking-wider font-semibold ${activeTheme.accent}`}>
                    {t(lang, 'constellationTitle')}
                  </div>
                  <h3 className="mt-1 font-display text-2xl font-bold text-[#efe4cf]">
                    {t(lang, `hero_${save.selectedHero}_weapon`)}
                  </h3>
                  <p className="mt-1.5 text-xs text-[#b5a996] leading-relaxed">
                    {t(lang, 'constellationDesc')}
                  </p>
                </div>

                {/* 6 Constellation Nodes List */}
                <div className="space-y-2">
                  {constellationNodes.map((node, idx) => {
                    const unlocked = heroRelicLvl >= idx;
                    const isNext = heroRelicLvl === idx;
                    const focused = selectedConstellationNode === idx;
                    return (
                      <button
                        key={node.nameEn}
                        onMouseEnter={onUiHover}
                        onClick={() => {
                          onUiClick();
                          setSelectedConstellationNode(idx);
                        }}
                        className={`w-full flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-left text-xs transition-colors ${
                          focused
                            ? `${activeTheme.border} ${activeTheme.glowBg}`
                            : 'border-[#5e472d]/35 bg-[#120f0d] hover:border-[#b88f4c]/55'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <Sparkles
                            className={`h-4 w-4 ${unlocked ? activeTheme.accent : 'text-[#6c6050]'}`}
                          />
                          <div>
                            <div className="font-semibold text-[#efe4cf]">
                              {idx + 1}. {lang === 'ru' ? node.nameRu : node.nameEn}
                            </div>
                            <div className="text-[11px] text-[#9e917d]">
                              {idx === 0
                                ? lang === 'ru'
                                  ? 'Базовая форма оружия'
                                  : 'Base weapon form'
                                : idx === 1
                                ? lang === 'ru'
                                  ? 'Открывает эволюцию свыше 8 ур.'
                                  : 'Unlocks evolution past Lv.8'
                                : `+6% ${t(lang, 'stat_damage')}`}
                            </div>
                          </div>
                        </div>
                        {!unlocked && !isNext && <Lock className="h-3.5 w-3.5 text-[#6c6050]" />}
                        {unlocked && (
                          <span className={`font-mono-num text-[11px] ${activeTheme.accent}`}>ACTIVE</span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <button
                  onMouseEnter={onUiHover}
                  onClick={() => handleUpgradeHeroRelic(save.selectedHero)}
                  disabled={!canUpgradeHeroRelic(save, save.selectedHero)}
                  className="df-btn-brass w-full rounded-lg py-2.5 text-sm font-bold disabled:opacity-40 transition-all"
                >
                  {heroRelicLvl >= 5
                    ? 'MAX (6/6)'
                    : `${t(lang, 'upgradeRelic')} · ${getDoublingCost(100, heroRelicLvl)}g`}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="border-b border-[#7c5f35]/35 pb-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-2xl font-bold text-[#efe4cf]">
                      {t(lang, `hero_${save.selectedHero}`)}
                    </h2>
                    <span className="font-mono-num text-xs text-[#e6be72]">
                      {t(lang, 'heroRelicLevel')} {heroRelicLvl}/5
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-[#9e917d]">
                    {t(lang, `hero_${save.selectedHero}_title`)}
                  </div>
                </div>

                {charTab === 'attributes' && (
                  <>
                    <div className="divide-y divide-[#7c5f35]/25 text-xs">
                      {statRows.map((row) => (
                        <div key={row.label} className="flex items-center justify-between py-2">
                          <span className="text-[#9e917d]">{row.label}</span>
                          <span className="font-mono-num font-semibold text-[#efe4cf]">{row.val}</span>
                        </div>
                      ))}
                    </div>
                    <p className="text-xs leading-relaxed text-[#bdb09c]">
                      {t(lang, `hero_${save.selectedHero}_lore`)}
                    </p>
                  </>
                )}

                {charTab === 'weapon' && (
                  <div className="space-y-3 text-xs">
                    <div className="rounded-lg border border-[#7c5f35]/40 bg-[#120f0d] p-3.5">
                      <div className="font-display text-sm font-bold text-[#e6be72]">
                        {t(lang, `hero_${save.selectedHero}_weapon`)}
                      </div>
                      <p className="mt-1.5 text-[#c7bba7] leading-relaxed">
                        {t(lang, `hero_${save.selectedHero}_weapon_desc`)}
                      </p>
                    </div>
                    <button
                      onMouseEnter={onUiHover}
                      onClick={() => {
                        const wk = `hero_${save.selectedHero}` as ShowcaseWeaponKey;
                        setSelectedWeapon(wk);
                        onSetInspectWeapon(wk);
                        navigate('weapon_viewer');
                      }}
                      className="df-btn-iron w-full rounded-lg py-2.5 text-xs font-semibold text-[#e6be72] transition-all"
                    >
                      {t(lang, 'weaponViewerTitle')} →
                    </button>
                  </div>
                )}

                {charTab === 'lore' && (
                  <div className="space-y-3 text-xs">
                    <p className="leading-relaxed text-[#c9bda8]">
                      {t(lang, `hero_${save.selectedHero}_lore`)}
                    </p>
                    <p className="leading-relaxed text-[#9e917d]">
                      {t(lang, `story_${save.selectedHero}`)}
                    </p>
                    <div className="pt-2 border-t border-[#7c5f35]/30">
                      <div className="text-[#9e917d] mb-2">
                        {lang === 'ru' ? 'Облик персонажа' : 'Character Attire'}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {(['default', 'halloween'] as const).map((sk) => (
                          <button
                            key={sk}
                            onMouseEnter={onUiHover}
                            onClick={() => {
                              onUiClick();
                              onUpdateSave((p) => ({ ...p, selectedSkin: sk }));
                            }}
                            className={`rounded-lg border py-2 px-3 font-medium transition-colors ${
                              save.selectedSkin === sk
                                ? 'border-[#c89d54] bg-[#c89d54]/20 text-[#f3d48e]'
                                : 'border-[#5e472d]/35 bg-[#120f0d] text-[#a89b87]'
                            }`}
                          >
                            {t(lang, sk === 'default' ? 'skinDefault' : 'skinHalloween')}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="mt-4 pt-3 border-t border-[#7c5f35]/30 text-[11px] text-[#8f8371]">
              {t(lang, 'dragToRotateHint')}
            </div>
          </aside>
        </div>
      </div>
    );
  }

  // ==========================================================================
  // 2В. WEAPON VIEWER SCREEN (Smooth Rotating 3D Weapon in Astral Space)
  // ==========================================================================
  if (screen === 'weapon_viewer') {
    const curWeapon = WEAPON_CATALOG.find((w) => w.key === selectedWeapon) ?? WEAPON_CATALOG[0];

    return (
      <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 md:p-7">
        <header className="pointer-events-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onMouseEnter={onUiHover}
              onClick={() => navigate('prep_hub')}
              className="df-btn-iron flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs md:text-sm font-medium transition-all"
            >
              <ArrowLeft className="h-4 w-4 text-[#c89d54]" />
              <span>{t(lang, 'backToHub')}</span>
            </button>
            <h2 className="font-display text-lg md:text-xl font-bold text-[#efe4cf]">
              {t(lang, 'weaponViewerTitle')}
            </h2>
          </div>
        </header>

        <div className="my-auto flex flex-1 flex-col md:flex-row items-stretch justify-between gap-4 py-4 min-h-0">
          {/* Left Weapon List */}
          <aside className="df-panel pointer-events-auto w-full md:w-[270px] overflow-y-auto rounded-xl p-3 space-y-1.5 max-h-[68vh] md:max-h-full">
            {WEAPON_CATALOG.map((w) => {
              const active = selectedWeapon === w.key;
              return (
                <button
                  key={w.key}
                  onMouseEnter={onUiHover}
                  onClick={() => {
                    onUiClick();
                    setSelectedWeapon(w.key);
                    onSetInspectWeapon(w.key);
                  }}
                  className={`w-full flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                    active
                      ? 'border-[#c89d54] bg-[#c89d54]/20 text-[#efe4cf] font-semibold'
                      : 'border-[#5e472d]/30 bg-[#120f0d] text-[#a89b87] hover:border-[#b88f4c]/55'
                  }`}
                >
                  <span className="truncate">{t(lang, w.titleKey)}</span>
                  <span className="text-[10px] text-[#8f8371]">
                    {w.kind === 'primary' ? 'CORE' : 'AUX'}
                  </span>
                </button>
              );
            })}
          </aside>

          {/* Center Drag-to-Rotate 3D Weapon Stage */}
          <div
            className="pointer-events-auto flex-1 min-h-[240px] cursor-grab active:cursor-grabbing"
            onPointerDown={(e) => {
              dragRef.current = { active: true, lastX: e.clientX };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!dragRef.current.active) return;
              const dx = e.clientX - dragRef.current.lastX;
              dragRef.current.lastX = e.clientX;
              onRotatePreview(-dx * 0.012);
            }}
            onPointerUp={(e) => {
              dragRef.current.active = false;
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
            }}
          />

          {/* Right Weapon Stats & Evolution Synergy */}
          <aside className="df-panel pointer-events-auto w-full md:w-[340px] flex flex-col justify-between rounded-xl p-5 space-y-4">
            <div className="space-y-3">
              <div className="text-[11px] uppercase tracking-wider text-[#c89d54] font-semibold">
                {curWeapon.kind === 'primary'
                  ? lang === 'ru'
                    ? 'Сигнатурное оружие'
                    : 'Signature Weapon'
                  : lang === 'ru'
                  ? 'Арсенал вылазки'
                  : 'Arsenal Weapon'}
              </div>
              <h3 className="font-display text-2xl font-bold text-[#efe4cf]">
                {t(lang, curWeapon.titleKey)}
              </h3>
              <p className="text-xs leading-relaxed text-[#c6baa5]">{t(lang, curWeapon.descKey)}</p>

              {curWeapon.pairKey && (
                <div className="rounded-lg border border-[#7c5f35]/35 bg-[#120f0d] p-3 text-xs">
                  <div className="text-[#9e917d]">{t(lang, 'evolutionPair')}</div>
                  <div className="mt-1 font-semibold text-[#e6be72]">{t(lang, curWeapon.pairKey)}</div>
                </div>
              )}
            </div>

            <div className="text-[11px] text-[#8f8371]">{t(lang, 'dragToRotateHint')}</div>
          </aside>
        </div>
      </div>
    );
  }

  // ==========================================================================
  // 3. PARTY SETUP SCREEN (3 Heroes in Dark Sanctum, Arrow Switch, In/Idle/Out)
  // ==========================================================================
  if (screen === 'party_setup') {
    return (
      <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 md:p-7">
        {/* Top Bar */}
        <header className="pointer-events-auto flex items-center justify-between">
          <button
            onMouseEnter={onUiHover}
            onClick={() => navigate('prep_hub')}
            className="df-btn-iron flex items-center gap-2 rounded-lg px-4 py-2 text-xs md:text-sm font-medium transition-all"
          >
            <ArrowLeft className="h-4 w-4 text-[#c89d54]" />
            <span>{t(lang, 'backToHub')}</span>
          </button>

          <div className="text-center">
            <div className="text-[10px] uppercase tracking-[0.24em] text-[#c89d54]">
              {t(lang, 'partySelectTitle')}
            </div>
            <div className="font-display text-lg md:text-xl font-bold text-[#efe4cf]">
              {t(lang, `hero_${save.selectedHero}`)}
            </div>
          </div>

          <div className="font-mono-num text-sm font-bold text-[#e6be72]">{save.gold}g</div>
        </header>

        {/* Middle Left/Right Arrow Controls */}
        <div className="my-auto flex items-center justify-between px-2 md:px-6">
          <button
            onMouseEnter={onUiHover}
            onClick={() => stepPartyHero(-1)}
            aria-label="Previous Hero"
            className="df-btn-iron pointer-events-auto flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#7c5f35]/70 text-[#e8decb] hover:border-[#d9b574] hover:text-[#e6be72] transition-all"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>

          <button
            onMouseEnter={onUiHover}
            onClick={() => stepPartyHero(1)}
            aria-label="Next Hero"
            className="df-btn-iron pointer-events-auto flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#7c5f35]/70 text-[#e8decb] hover:border-[#d9b574] hover:text-[#e6be72] transition-all"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        </div>

        {/* Bottom Summary & Expedition Next Step */}
        <footer className="df-panel pointer-events-auto mx-auto flex w-full max-w-[820px] flex-col md:flex-row items-center justify-between gap-4 rounded-xl px-6 py-4">
          <div className="space-y-1 text-center md:text-left">
            <div className={`text-xs font-semibold ${activeTheme.accent}`}>
              {t(lang, `element_${save.selectedHero}`)} · {t(lang, `hero_${save.selectedHero}_weapon`)}
            </div>
            <div className="text-xs text-[#bdb09c] max-w-md">
              {t(lang, `hero_${save.selectedHero}_lore`)}
            </div>
          </div>

          <button
            onMouseEnter={onUiHover}
            onClick={() => navigate('zone_select')}
            className="df-btn-brass shrink-0 flex items-center gap-2 rounded-lg px-7 py-3 text-sm font-bold transition-all whitespace-nowrap"
          >
            <span>{expeditionFlow ? t(lang, 'proceedToZone') : t(lang, 'menuZones')}</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </footer>
      </div>
    );
  }

  // ==========================================================================
  // 2А. LOCATION SELECT SCREEN (Preview Image + Description + Difficulty + Start)
  // ==========================================================================
  if (screen === 'zone_select') {
    const activeZone = ZONES[save.selectedZone - 1] ?? ZONES[0];
    const zoneImg = ZONE_PREVIEWS[save.selectedZone];
    const zoneWard = save.zoneRelics[save.selectedZone] ?? 0;

    return (
      <div className="fixed inset-0 z-10 flex flex-col justify-between bg-[#0c0a09] p-5 md:p-8 text-[#e8decb]">
        <header className="mx-auto flex w-full max-w-[1160px] items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onMouseEnter={onUiHover}
              onClick={() => navigate(expeditionFlow ? 'party_setup' : 'prep_hub')}
              className="df-btn-iron flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs md:text-sm font-medium transition-all"
            >
              <ArrowLeft className="h-4 w-4 text-[#c89d54]" />
              <span>{expeditionFlow ? t(lang, 'partySelectTitle') : t(lang, 'backToHub')}</span>
            </button>
            <h2 className="font-display text-xl md:text-2xl font-bold text-[#efe4cf]">
              {t(lang, 'menuZones')}
            </h2>
          </div>

          <div className="text-xs md:text-sm text-[#9e917d]">
            {t(lang, `hero_${save.selectedHero}`)} ·{' '}
            <span className="font-mono-num font-bold text-[#e6be72]">{save.gold}g</span>
          </div>
        </header>

        <main className="mx-auto my-auto grid w-full max-w-[1160px] grid-cols-1 lg:grid-cols-12 gap-6 py-4 items-stretch">
          {/* Left Zone List (5 Locations) */}
          <div className="lg:col-span-4 flex flex-col justify-between gap-2.5">
            {ZONES.map((z) => {
              const active = save.selectedZone === z.id;
              const ward = save.zoneRelics[z.id] ?? 0;
              return (
                <button
                  key={z.id}
                  onMouseEnter={onUiHover}
                  onClick={() => {
                    onUiClick();
                    setZoneImgErr(false);
                    onUpdateSave((p) => ({ ...p, selectedZone: z.id }));
                  }}
                  className={`rounded-xl border p-4 text-left transition-all ${
                    active
                      ? 'border-[#d9b574] bg-[#2a2014] shadow-[inset_0_1px_0_rgba(255,235,190,0.18)]'
                      : 'df-panel border-[#5e472d]/40 hover:border-[#b88f4c]/70'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-base font-bold text-[#efe4cf]">
                      {z.id}. {t(lang, z.key)}
                    </span>
                    <span className="font-mono-num text-[11px] text-[#9e917d]">
                      {z.id > 1 ? `Ward Lv.${ward}/5` : lang === 'ru' ? 'Без дебаффа' : 'Clear'}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-[#c89d54]">{t(lang, `boss_${z.finalBoss}`)}</div>
                </button>
              );
            })}
          </div>

          {/* Right Zone Preview Artwork + Description + Difficulty + Start CTA */}
          <div className="df-panel lg:col-span-8 flex flex-col justify-between rounded-xl overflow-hidden">
            <div className="relative h-[240px] md:h-[310px] w-full bg-[#120f0c]">
              {!zoneImgErr ? (
                <img
                  src={zoneImg}
                  alt={t(lang, activeZone.key)}
                  referrerPolicy="no-referrer"
                  onError={() => setZoneImgErr(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-[#18130f]">
                  <Compass className="h-12 w-12 text-[#c89d54]/60" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#13100d] via-[#13100d]/40 to-transparent" />
              <div className="absolute bottom-4 left-6 right-6">
                <div className="text-xs uppercase tracking-wider text-[#e6be72] font-semibold">
                  {t(lang, `boss_${activeZone.finalBoss}`)}
                </div>
                <h3 className="mt-0.5 font-display text-2xl md:text-3xl font-bold text-[#efe4cf]">
                  {t(lang, activeZone.key)}
                </h3>
              </div>
            </div>

            <div className="flex flex-1 flex-col justify-between gap-5 p-6">
              <div className="space-y-2">
                <p className="text-sm leading-relaxed text-[#cfc3ae]">
                  {t(lang, `zone_${save.selectedZone}_desc`)}
                </p>
                <div className="text-xs text-[#9e917d]">
                  {activeZone.mobPool.map((m) => t(lang, `enemy_${m}`)).join(' · ')}
                  {activeZone.debuffType !== 'none' && ` · ${t(lang, `debuff_${activeZone.debuffType}`)}`}
                  {save.selectedZone > 1 && ` · Ward Lv.${zoneWard}/5`}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-[#7c5f35]/30 pt-4">
                <div className="flex flex-wrap gap-1.5">
                  {DIFFICULTIES.map((d) => (
                    <button
                      key={d.level}
                      onMouseEnter={onUiHover}
                      onClick={() => {
                        onUiClick();
                        onUpdateSave((p) => ({ ...p, selectedDifficulty: d.level }));
                      }}
                      className={`rounded-lg px-3 py-2 text-xs font-medium whitespace-nowrap transition-all ${
                        save.selectedDifficulty === d.level
                          ? 'df-btn-brass font-bold'
                          : 'df-btn-iron'
                      }`}
                    >
                      {t(lang, d.key)}
                    </button>
                  ))}
                </div>

                <button
                  onMouseEnter={onUiHover}
                  onClick={() => {
                    onUiClick();
                    onStartRun();
                  }}
                  className="df-btn-brass shrink-0 flex items-center justify-center gap-2 rounded-lg px-8 py-3 text-sm font-bold transition-all"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>{t(lang, 'prepBegin')}</span>
                </button>
              </div>
            </div>
          </div>
        </main>
        <div />
      </div>
    );
  }

  // ==========================================================================
  // 2Б. BESTIARY ARCHIVE SCREEN
  // ==========================================================================
  if (screen === 'bestiary') {
    return (
      <BestiaryView
        save={save}
        onClose={() => navigate(bestiaryReturnTo)}
        onUiClick={onUiClick}
        onUiHover={onUiHover}
      />
    );
  }

  // ==========================================================================
  // 4. SHOP SCREEN (Duke-Inspired 2D Merchant Artwork + Gear / Wards / Talents)
  // ==========================================================================
  if (screen === 'shop') {
    return (
      <div className="fixed inset-0 z-10 flex flex-col justify-between bg-[#0c0a09] p-5 md:p-8 text-[#e8decb]">
        <header className="mx-auto flex w-full max-w-[1160px] items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onMouseEnter={onUiHover}
              onClick={() => navigate('main_menu')}
              className="df-btn-iron flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs md:text-sm font-medium transition-all"
            >
              <ArrowLeft className="h-4 w-4 text-[#c89d54]" />
              <span>{t(lang, 'backToMenu')}</span>
            </button>
            <h2 className="font-display text-xl md:text-2xl font-bold text-[#efe4cf]">
              {t(lang, 'shopMerchantTitle')}
            </h2>
          </div>

          <div className="font-mono-num text-sm font-bold text-[#e6be72]">{save.gold}g</div>
        </header>

        <main className="mx-auto my-auto grid w-full max-w-[1160px] grid-cols-1 lg:grid-cols-12 gap-6 py-4 items-stretch max-h-[82vh]">
          {/* Left 2D Merchant Portrait */}
          <div className="df-panel lg:col-span-4 relative flex flex-col justify-end overflow-hidden rounded-xl min-h-[260px]">
            {!merchantImgErr ? (
              <img
                src={dwarfBlacksmithImg}
                alt={t(lang, 'shopMerchantTitle')}
                referrerPolicy="no-referrer"
                onError={() => setMerchantImgErr(true)}
                className="absolute inset-0 h-full w-full object-cover object-top"
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center bg-[#18130f]">
                <Store className="h-14 w-14 text-[#c89d54]/50" />
              </div>
            )}
            <div className="relative z-10 bg-gradient-to-t from-[#0d0a08] via-[#0d0a08]/85 to-transparent p-5 pt-16">
              <p className="text-xs italic leading-relaxed text-[#e5dcc9]">
                {t(lang, 'shopMerchantLine')}
              </p>
            </div>
          </div>

          {/* Right Wares & Upgrades */}
          <div className="df-panel lg:col-span-8 flex flex-col rounded-xl p-5 md:p-6 overflow-y-auto">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#7c5f35]/35 pb-3 mb-4">
              <div className="flex gap-2 rounded-lg border border-[#7c5f35]/35 bg-[#120f0c] p-1 text-xs">
                <button
                  onMouseEnter={onUiHover}
                  onClick={() => {
                    onUiClick();
                    setShopTab('gear');
                  }}
                  className={`rounded-md px-4 py-1.5 font-semibold transition-all ${
                    shopTab === 'gear' ? 'df-btn-brass' : 'text-[#9e917d] hover:text-[#e8decb]'
                  }`}
                >
                  {t(lang, 'shopGearTab')}
                </button>
                <button
                  onMouseEnter={onUiHover}
                  onClick={() => {
                    onUiClick();
                    setShopTab('talents');
                  }}
                  className={`rounded-md px-4 py-1.5 font-semibold transition-all ${
                    shopTab === 'talents' ? 'df-btn-brass' : 'text-[#9e917d] hover:text-[#e8decb]'
                  }`}
                >
                  {t(lang, 'shopTalentsTab')}
                </button>
              </div>
              <div className="text-[11px] font-mono-num text-[#9e917d]">
                {t(lang, 'mat_plague_bone')} {save.materials.plague_bone} ·{' '}
                {t(lang, 'mat_cursed_iron')} {save.materials.cursed_iron} ·{' '}
                {t(lang, 'mat_astral_dust')} {save.materials.astral_dust} ·{' '}
                {t(lang, 'mat_void_shard')} {save.materials.void_shard}
              </div>
            </div>

            {shopTab === 'gear' ? (
              <div className="space-y-5">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-[#d9b26a] mb-2.5">
                    {t(lang, 'craftGear')}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {GEAR_RECIPES.map((rec) => {
                      const owned = save.craftedGear.includes(rec.id);
                      const eq = save.equippedGear.includes(rec.id);
                      return (
                        <button
                          key={rec.id}
                          onMouseEnter={onUiHover}
                          onClick={() => handleCraftOrEquip(rec.id)}
                          className={`rounded-lg border px-3.5 py-3 text-left text-xs transition-colors ${
                            eq
                              ? 'border-[#d9b574] bg-[#2a2014]'
                              : 'border-[#5e472d]/35 bg-[#120f0c] hover:border-[#b88f4c]/60'
                          }`}
                        >
                          <div className="flex justify-between font-semibold text-[#efe4cf]">
                            <span>{lang === 'ru' ? rec.nameRu : rec.nameEn}</span>
                            <span className="text-[#d9b26a]">
                              {owned ? (eq ? t(lang, 'equipped') : t(lang, 'equipBtn')) : `${rec.goldCost}g`}
                            </span>
                          </div>
                          <div className="mt-1 text-[11px] text-[#9e917d]">
                            {lang === 'ru' ? rec.descRu : rec.descEn}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-[#d9b26a] mb-2.5">
                    {t(lang, 'craftZoneProt')}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {[2, 3, 4, 5].map((zId) => {
                      const lvl = save.zoneRelics[zId] ?? 0;
                      const cost = getDoublingCost(80, lvl);
                      const canBuy = canUpgradeZoneRelic(save, zId);
                      return (
                        <button
                          key={zId}
                          onMouseEnter={onUiHover}
                          onClick={() => handleUpgradeZoneRelic(zId)}
                          disabled={!canBuy}
                          className="rounded-lg border border-[#5e472d]/35 bg-[#120f0c] px-3 py-2.5 text-left text-xs hover:border-[#b88f4c]/60 disabled:opacity-45 transition-colors"
                        >
                          <div className="font-semibold text-[#efe4cf] truncate">{t(lang, `zone_${zId}`)}</div>
                          <div className="mt-1 font-mono-num text-[11px] text-[#d9b26a]">
                            Lv.{lvl}/5 · {lvl >= 5 ? 'MAX' : `${cost}g + ${lvl + 1}`}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {metaKeys.map((m) => {
                  const lvl = save.metaUpgrades[m.key];
                  const cost = getDoublingCost(50, lvl);
                  return (
                    <button
                      key={m.key}
                      onMouseEnter={onUiHover}
                      onClick={() => handleBuyMeta(m.key)}
                      disabled={lvl >= 5 || save.gold < cost}
                      className="rounded-xl border border-[#5e472d]/35 bg-[#120f0c] p-4 text-left hover:border-[#b88f4c]/60 disabled:opacity-45 transition-colors"
                    >
                      <div className="text-xs font-semibold text-[#efe4cf]">
                        {lang === 'ru' ? m.labelRu : m.labelEn}
                      </div>
                      <div className="mt-1 text-[11px] text-[#98b493] font-mono-num">{m.bonus}/lvl</div>
                      <div className="mt-2 text-xs font-mono-num font-bold text-[#d9b26a]">
                        Lv.{lvl}/5 · {lvl >= 5 ? 'MAX' : `${cost}g`}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </main>
        <div />
      </div>
    );
  }

  // ==========================================================================
  // 5. LOAD GAME & SETTINGS SUBSCREENS (Forged Obsidian & Brass Panels)
  // ==========================================================================
  return (
    <div className="fixed inset-0 z-10 flex flex-col justify-between bg-[#0c0a09] p-5 md:p-8 text-[#e8decb]">
      <header className="mx-auto flex w-full max-w-[960px] items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onMouseEnter={onUiHover}
            onClick={() => navigate('main_menu')}
            className="df-btn-iron flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs md:text-sm font-medium transition-all"
          >
            <ArrowLeft className="h-4 w-4 text-[#c89d54]" />
            <span>{t(lang, 'backToMenu')}</span>
          </button>
          <h2 className="font-display text-xl font-bold text-[#efe4cf]">
            {screen === 'load_menu' ? t(lang, 'menuLoad') : t(lang, 'menuSettings')}
          </h2>
        </div>

        <Sliders className="h-5 w-5 text-[#c89d54]" />
      </header>

      <main className="df-panel mx-auto my-auto w-full max-w-[960px] rounded-xl p-6">
        {screen === 'load_menu' ? (
          <div className="space-y-4">
            {slotNotice && <div className="text-xs font-medium text-[#d9b26a]">{slotNotice}</div>}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {slots.map((slot) => (
                <div
                  key={slot.slotId}
                  className="flex flex-col justify-between rounded-xl border border-[#5e472d]/40 bg-[#120f0c] p-4"
                >
                  <div>
                    <div className="flex items-center justify-between border-b border-[#7c5f35]/30 pb-2">
                      <span className="font-display text-sm font-bold text-[#efe4cf]">
                        {t(lang, 'saveSlotLabel')} {slot.slotId}
                      </span>
                      {!slot.empty && slot.savedAt && (
                        <span className="font-mono-num text-[11px] text-[#9e917d]">
                          {new Date(slot.savedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      )}
                    </div>

                    {slot.empty ? (
                      <div className="py-6 text-center text-xs text-[#8a7d6c]">{t(lang, 'emptySlot')}</div>
                    ) : (
                      <div className="mt-3 space-y-1.5 text-xs">
                        <div className="font-semibold text-[#d9b26a]">
                          {t(lang, `hero_${slot.heroId}`)} · {t(lang, `zone_${slot.zoneId}`)}
                        </div>
                        <div className="font-mono-num text-[#cfc7ba]">
                          {t(lang, 'gold')}: {slot.gold}g · {t(lang, 'slotMetaUpgrades')}: {slot.totalUpgrades}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex gap-2">
                    <button
                      disabled={slot.empty}
                      onMouseEnter={onUiHover}
                      onClick={() => {
                        const loaded = loadFromSlot(slot.slotId);
                        if (loaded) {
                          onUiClick();
                          onUpdateSave(() => loaded);
                          setScreen('prep_hub');
                        }
                      }}
                      className="df-btn-brass flex-1 flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold disabled:opacity-35 transition-all"
                    >
                      <FolderDown className="h-3.5 w-3.5" />
                      <span>{t(lang, 'loadBtn')}</span>
                    </button>

                    {!slot.empty && (
                      <button
                        onMouseEnter={onUiHover}
                        onClick={() => {
                          onUiClick();
                          deleteSaveSlot(slot.slotId);
                          setSlots(listSaveSlots());
                        }}
                        className="df-btn-iron rounded-lg px-2.5 py-2 text-[#a89b87] hover:text-[#dfa0a6] transition-colors"
                        aria-label={t(lang, 'deleteBtn')}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs">
              <button
                onMouseEnter={onUiHover}
                onClick={() => {
                  onUiClick();
                  onUpdateSave((p) => ({ ...p, language: p.language === 'ru' ? 'en' : 'ru' }));
                }}
                className="rounded-xl border border-[#5e472d]/40 bg-[#120f0c] px-4 py-3 text-left hover:border-[#b88f4c]/60 transition-colors"
              >
                <div className="text-[#9e917d]">{t(lang, 'settingLanguage')}</div>
                <div className="mt-1 font-semibold text-sm text-[#efe4cf]">
                  {save.language === 'ru' ? 'Русский (RU)' : 'English (EN)'}
                </div>
              </button>

              <div className="rounded-xl border border-[#5e472d]/40 bg-[#120f0c] px-4 py-3">
                <div className="flex items-center justify-between text-[#9e917d]">
                  <span>{t(lang, 'settingVolume')}</span>
                  <span className="font-mono-num font-semibold text-[#e6be72]">
                    {Math.round(save.soundVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(save.soundVolume * 100)}
                  onChange={(e) =>
                    onUpdateSave((p) => ({ ...p, soundVolume: Number(e.target.value) / 100 }))
                  }
                  className="mt-2.5 w-full accent-[#c89d54] cursor-pointer"
                />
              </div>

              <button
                onMouseEnter={onUiHover}
                onClick={() => {
                  onUiClick();
                  onUpdateSave((p) => ({
                    ...p,
                    fpsLimit:
                      p.fpsLimit === 240 ? 0 : p.fpsLimit === 0 ? 60 : p.fpsLimit === 60 ? 120 : 240,
                  }));
                }}
                className="rounded-xl border border-[#5e472d]/40 bg-[#120f0c] px-4 py-3 text-left hover:border-[#b88f4c]/60 transition-colors"
              >
                <div className="text-[#9e917d]">{t(lang, 'fpsLimitSetting')}</div>
                <div className="mt-1 font-mono-num font-semibold text-sm text-[#d9b574]">
                  {save.fpsLimit === 0 ? t(lang, 'fpsUncapped') : `${save.fpsLimit} FPS`}
                </div>
              </button>

              <button
                onMouseEnter={onUiHover}
                onClick={() => {
                  onUiClick();
                  onUpdateSave((p) => ({ ...p, ultCutsceneEnabled: !p.ultCutsceneEnabled }));
                }}
                className="rounded-xl border border-[#5e472d]/40 bg-[#120f0c] px-4 py-3 text-left hover:border-[#b88f4c]/60 transition-colors"
              >
                <div className="text-[#9e917d]">{t(lang, 'settingCutscene')}</div>
                <div className="mt-1 font-semibold text-sm text-[#efe4cf]">
                  {save.ultCutsceneEnabled ? 'ON' : 'OFF'}
                </div>
              </button>

              <button
                onMouseEnter={onUiHover}
                onClick={() => {
                  onUiClick();
                  onUpdateSave((p) => ({
                    ...p,
                    halloweenOverride:
                      p.halloweenOverride === 'auto'
                        ? 'on'
                        : p.halloweenOverride === 'on'
                        ? 'off'
                        : 'auto',
                  }));
                }}
                className="rounded-xl border border-[#5e472d]/40 bg-[#120f0c] px-4 py-3 text-left hover:border-[#b88f4c]/60 transition-colors"
              >
                <div className="text-[#9e917d]">{t(lang, 'settingHalloween')}</div>
                <div className="mt-1 font-semibold text-sm text-[#efe4cf]">
                  {save.halloweenOverride === 'auto'
                    ? t(lang, 'halloweenAuto')
                    : save.halloweenOverride === 'on'
                    ? t(lang, 'halloweenOn')
                    : t(lang, 'halloweenOff')}
                </div>
              </button>

              <button
                onMouseEnter={onUiHover}
                onClick={() => {
                  onUiClick();
                  onUpdateSave((p) => ({ ...p, invulnerable: !p.invulnerable }));
                }}
                className={`rounded-xl border px-4 py-3 text-left transition-colors ${
                  save.invulnerable
                    ? 'border-[#8aa88e]/70 bg-[#1c261c]'
                    : 'border-[#5e472d]/40 bg-[#120f0c] hover:border-[#b88f4c]/60'
                }`}
              >
                <div className="text-[#9e917d] flex items-center gap-1.5">
                  <Shield className="h-3.5 w-3.5" />
                  {t(lang, 'settingInvuln')}
                </div>
                <div className="mt-1 font-semibold text-sm text-[#efe4cf]">
                  {save.invulnerable ? t(lang, 'invulnOn') : t(lang, 'invulnOff')}
                </div>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#5e472d]/40 bg-[#120f0c] p-4 text-xs">
              <button
                onMouseEnter={onUiHover}
                onClick={() => {
                  onUiClick();
                  onUpdateSave((p) => ({ ...p, showDebugControls: !p.showDebugControls }));
                }}
                className="flex items-center gap-3 text-left"
              >
                <div
                  className={`h-5 w-9 rounded-md border p-0.5 transition-colors ${
                    save.showDebugControls
                      ? 'border-[#c89d54] bg-[#c89d54]/30'
                      : 'border-[#5e472d]/50 bg-[#1b1612]'
                  }`}
                >
                  <div
                    className={`h-3.5 w-3.5 rounded-sm bg-[#e6be72] transition-transform ${
                      save.showDebugControls ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </div>
                <div>
                  <div className="font-semibold text-[#efe4cf]">
                    {t(lang, 'devModeSetting')}:{' '}
                    {save.showDebugControls ? t(lang, 'devModeOn') : t(lang, 'devModeOff')}
                  </div>
                  <div className="text-[11px] text-[#9e917d]">{t(lang, 'devModeDesc')}</div>
                </div>
              </button>

              <div className="flex items-center gap-3">
                {hapticStatus && (
                  <span className="font-mono-num text-[11px] text-[#d9b574]">{hapticStatus}</span>
                )}
                <button
                  onMouseEnter={onUiHover}
                  onClick={async () => {
                    onUiClick();
                    const res = await tauriBridge.testHapticsDiagnostic();
                    setHapticStatus(res);
                  }}
                  className="df-btn-iron flex items-center gap-2 rounded-lg px-3 py-2 font-medium text-[#e6be72] transition-all"
                >
                  <Gamepad2 className="h-3.5 w-3.5" />
                  <span>{t(lang, 'testHapticsBtn')}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
      <div />
    </div>
  );
};
