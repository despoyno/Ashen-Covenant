import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  FolderDown,
  Hammer,
  Lock,
  MapPin,
  Maximize2,
  Minimize2,
  Play,
  Shield,
  Skull,
  Sliders,
  Sparkles,
  Store,
  Swords,
  Trash2,
  UserCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { HeroId, Language, PauseEmoteKind, SaveData, SaveSlotMeta, UniversalWeaponId } from '../core/types';
import {
  deleteSaveSlot,
  getAutosaveMeta,
  hasExistingSave,
  listSaveSlots,
  loadAutosave,
  loadFromSlot,
} from '../core/SaveManager';
import type { HubScreenMode } from '../game/GameEngine';
import type { MenuTrackId } from '../systems/AudioSystem';
import { getHeroIdleCatalog, getHeroIdleDef } from '../models/HeroAnimConfig';
import type { ShowcaseWeaponKey } from '../models/WeaponShowcaseModels';
import { computePlayerStats } from '../core/Stats';
import { t } from '../i18n/translations';
import { BestiaryView } from './BestiaryView';
import { ClairObscurAtmosphere } from './ClairObscurAtmosphere';
import { AstralRuleOrnament, BarFiligreeCap, CornerFiligree, FiligreeWing, GildedUnderlineOrnament } from './Ornaments';
import { SettingsPanel } from './SettingsPanel';
import {
  DIFFICULTIES,
  ZONES,
  getDifficultyRequirement,
  getShopProgressionSummary,
  getZoneCurseTier,
  isDifficultyUnlocked,
} from '../systems/ZoneManager';
import { SECONDARY_WEAPONS } from '../systems/UpgradeSystem';
import { isFullscreenActive, isFullscreenSupported, subscribeFullscreenChange, toggleFullscreen } from '../systems/Fullscreen';
import { tauriBridge } from '../systems/TauriBridge';
import {
  ARTIFACTS,
  GEAR_RECIPES,
  UNIVERSAL_WEAPONS,
  canCraftUniversalWeapon,
  canUpgradeHeroRelic,
  canUpgradeZoneRelic,
  getDoublingCost,
  getDwarfDialogue,
  getRotatingShopOffers,
  getZoneRelicMaterial,
  type RotatingShopOffer,
} from '../systems/CraftingSystem';

import { ASSET_SLOTS } from '../config/AssetSlots';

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
  onUiClick: () => void;
  onUiHover: () => void;
  onForgeSound: () => void;
  pauseEmote: PauseEmoteKind;
  onCyclePauseEmote: (dir: -1 | 1) => void;
  onSelectPauseEmote: (poseId: PauseEmoteKind) => void;
  onSetShopAudio: (active: boolean) => void;
  onMenuTrackChange?: (track: MenuTrackId) => void;
  onExitSession?: () => void;
  onLoadActiveRunSlot?: (slotId: number) => void;
  onLoadAutosave?: () => void;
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
    accent: 'text-[#f28d96]',
    border: 'border-[#e83b4c]/80',
    glowBg: 'bg-[#e83b4c]/20',
    starHex: '#e83b4c',
  },
  saint: {
    accent: 'text-[#fae088]',
    border: 'border-[#f4c44e]/80',
    glowBg: 'bg-[#f4c44e]/20',
    starHex: '#f4c44e',
  },
  astrologer: {
    accent: 'text-[#87c3ff]',
    border: 'border-[#4ba3ff]/80',
    glowBg: 'bg-[#4ba3ff]/20',
    starHex: '#4ba3ff',
  },
};

const WEAPON_CATALOG: Array<{
  key: ShowcaseWeaponKey;
  kind: 'primary' | 'universal' | 'secondary';
  titleKey?: string;
  descKey?: string;
  titleRu?: string;
  titleEn?: string;
  descRu?: string;
  descEn?: string;
  pairKey?: string;
}> = [
  { key: 'hero_paladin', kind: 'primary', titleKey: 'hero_paladin_weapon', descKey: 'hero_paladin_weapon_desc' },
  { key: 'hero_saint', kind: 'primary', titleKey: 'hero_saint_weapon', descKey: 'hero_saint_weapon_desc' },
  { key: 'hero_astrologer', kind: 'primary', titleKey: 'hero_astrologer_weapon', descKey: 'hero_astrologer_weapon_desc' },
  ...UNIVERSAL_WEAPONS.map((u) => ({
    key: u.id as ShowcaseWeaponKey,
    kind: 'universal' as const,
    titleRu: u.nameRu,
    titleEn: u.nameEn,
    descRu: u.descRu,
    descEn: u.descEn,
  })),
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
  onUiClick,
  onUiHover,
  onForgeSound,
  pauseEmote,
  onCyclePauseEmote,
  onSelectPauseEmote,
  onSetShopAudio,
  onMenuTrackChange,
  onExitSession,
  onLoadActiveRunSlot,
  onLoadAutosave,
}) => {
  const [history, setHistory] = useState<HubScreen[]>(['main_menu']);
  const screen: HubScreen = history[history.length - 1] ?? 'main_menu';
  const previousScreen: HubScreen | null = history.length > 1 ? history[history.length - 2] : null;
  const [charTab, setCharTab] = useState<CharInspectTab>('attributes');
  const [selectedWeapon, setSelectedWeapon] = useState<ShowcaseWeaponKey>('hero_paladin');
  const [shopTab, setShopTab] = useState<'gear' | 'universal' | 'artifacts' | 'stock' | 'talents'>('gear');
  const [archiveTab, setArchiveTab] = useState<'lore' | 'curse' | 'mobs' | 'boss'>('lore');
  const [slots, setSlots] = useState<SaveSlotMeta[]>(() => listSaveSlots());
  const [autosaveMeta, setAutosaveMeta] = useState<SaveSlotMeta>(() => getAutosaveMeta());
  const [slotNotice, setSlotNotice] = useState<string | null>(null);
  const [exitNotice, setExitNotice] = useState<string | null>(null);
  const [exited, setExited] = useState(false);
  const [isFs, setIsFs] = useState(() => isFullscreenActive());
  const fsSupported = isFullscreenSupported();
  const [selectedConstellationNode, setSelectedConstellationNode] = useState(0);
  const [merchantImgErr, setMerchantImgErr] = useState(false);
  const [merchantCustomFailed, setMerchantCustomFailed] = useState(false);
  const [zoneImgErr, setZoneImgErr] = useState(false);

  useEffect(() => subscribeFullscreenChange(setIsFs), []);

  const dragRef = useRef<{ active: boolean; lastX: number }>({ active: false, lastX: 0 });

  const lang: Language = save.language;
  const heroIds: HeroId[] = ['paladin', 'saint', 'astrologer'];
  const computedHeroStats = computePlayerStats(save.selectedHero, save, {});
  const heroRelicLvl = save.heroRelics[save.selectedHero] ?? 0;
  const activeTheme = HERO_THEME[save.selectedHero];
  const saveExists = hasExistingSave();

  useEffect(() => {
    if (exited) {
      onSetConstellationMode(false);
      onScreenModeChange('none');
      return;
    }
    if (screen === 'character_inspect') {
      onScreenModeChange('character_inspect');
      onSetConstellationMode(charTab === 'constellation');
    } else if (screen === 'weapon_viewer') {
      onSetConstellationMode(false);
      onScreenModeChange('weapon_viewer');
    } else if (screen === 'party_setup') {
      onSetConstellationMode(false);
      onScreenModeChange('party_setup');
    } else if (screen === 'prep_hub') {
      onSetConstellationMode(false);
      onScreenModeChange('prep_hub');
    } else if (screen === 'shop') {
      onSetConstellationMode(false);
      onScreenModeChange('shop');
    } else if (screen === 'bestiary') {
      onSetConstellationMode(false);
      onScreenModeChange('bestiary');
    } else {
      onSetConstellationMode(false);
      onScreenModeChange('none');
    }
  }, [exited, screen, charTab, onScreenModeChange, onSetConstellationMode]);

  useEffect(() => {
    onSetShopAudio(!exited && screen === 'shop');
    return () => onSetShopAudio(false);
  }, [exited, screen, onSetShopAudio]);

  useEffect(() => {
    if (exited) {
      onExitSession?.();
      return;
    }
    if (!onMenuTrackChange) return;
    onMenuTrackChange(screen === 'shop' ? 'shop' : 'main_menu');
  }, [exited, screen, onMenuTrackChange, onExitSession]);

  // Escape key returns cleanly to the exact previous screen
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && history.length > 1) {
        e.preventDefault();
        onUiClick();
        setExitNotice(null);
        setHistory((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
        return;
      }
      if (screen !== 'party_setup') return;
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
  }, [screen, history.length, save.selectedHero, onUpdateSave, onUiClick]);

  const navigate = (next: HubScreen) => {
    onUiClick();
    setExitNotice(null);
    if (next === 'load_menu') {
      setSlots(listSaveSlots());
      setAutosaveMeta(getAutosaveMeta());
      setSlotNotice(null);
    }
    if (next === 'weapon_viewer') {
      onSetInspectWeapon(selectedWeapon);
    }
    setHistory((prev) => (prev[prev.length - 1] === next ? prev : [...prev, next]));
  };

  const enterPrepHub = () => {
    setExitNotice(null);
    setHistory(['main_menu', 'prep_hub']);
  };

  const goBack = () => {
    onUiClick();
    setExitNotice(null);
    setHistory((prev) => (prev.length > 1 ? prev.slice(0, -1) : ['main_menu']));
  };

  const getScreenBackLabel = (target: HubScreen | null): string => {
    switch (target) {
      case 'main_menu':
        return t(lang, 'backToMenu');
      case 'prep_hub':
        return t(lang, 'backToHub');
      case 'shop':
        return t(lang, 'backToShop');
      case 'zone_select':
        return t(lang, 'campaignMapTitle');
      case 'party_setup':
        return t(lang, 'partySelectTitle');
      case 'character_inspect':
        return t(lang, 'prepChars');
      case 'weapon_viewer':
        return t(lang, 'weaponViewerTitle');
      case 'bestiary':
        return t(lang, 'bestiaryTitle');
      case 'load_menu':
        return t(lang, 'menuLoad');
      case 'settings':
        return t(lang, 'menuSettings');
      default:
        return t(lang, 'backToMenu');
    }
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
    if (!save.boss1Defeated || !canUpgradeHeroRelic(save, heroId)) return;
    const lvl = save.heroRelics[heroId] ?? 0;
    const cost = getDoublingCost(100, lvl);
    onForgeSound();
    onUpdateSave((prev) => ({
      ...prev,
      gold: prev.gold - cost,
      heroRelics: { ...prev.heroRelics, [heroId]: lvl + 1 },
    }));
  };

  const handleCraftOrEquipUniversal = (wId: UniversalWeaponId) => {
    const owned = save.craftedUniversalWeapons.includes(wId);
    if (owned) {
      onUiClick();
      const isEq = save.equippedUniversalWeapon === wId;
      onUpdateSave((prev) => ({
        ...prev,
        equippedUniversalWeapon: isEq ? null : wId,
      }));
      return;
    }
    if (!canCraftUniversalWeapon(save, wId)) return;
    const rec = UNIVERSAL_WEAPONS.find((w) => w.id === wId);
    if (!rec) return;
    onForgeSound();
    onUpdateSave((prev) => {
      const nextMats = { ...prev.materials };
      for (const [mKey, req] of Object.entries(rec.materials)) {
        nextMats[mKey as keyof SaveData['materials']] -= req ?? 0;
      }
      return {
        ...prev,
        gold: prev.gold - rec.goldCost,
        materials: nextMats,
        craftedUniversalWeapons: [...prev.craftedUniversalWeapons, wId],
        equippedUniversalWeapon: wId,
      };
    });
  };

  const handleToggleArtifact = (artId: string) => {
    if (!save.unlockedArtifacts.includes(artId)) return;
    onUiClick();
    onUpdateSave((prev) => {
      const equipped = prev.equippedArtifacts ?? [];
      if (equipped.includes(artId)) {
        return { ...prev, equippedArtifacts: equipped.filter((a) => a !== artId) };
      }
      const next = equipped.length >= 2 ? [...equipped.slice(1), artId] : [...equipped, artId];
      return { ...prev, equippedArtifacts: next };
    });
  };

  const handleBuyRotatingOffer = (offer: RotatingShopOffer) => {
    const token = `${offer.id}_${save.shopRotationSeed || 1}`;
    if (save.shopPurchasedIds.includes(token) || save.gold < offer.goldCost) return;
    onForgeSound();
    onUpdateSave((prev) => {
      const nextMats = { ...prev.materials };
      const nextRelics = { ...prev.heroRelics };
      if (offer.rewardKind === 'material_bundle' && offer.materialKey && offer.materialAmt) {
        nextMats[offer.materialKey] = (nextMats[offer.materialKey] ?? 0) + offer.materialAmt;
      } else if (offer.rewardKind === 'hero_relic_boost') {
        const cur = nextRelics[prev.selectedHero] ?? 0;
        nextRelics[prev.selectedHero] = Math.min(5, cur + 1);
      }
      return {
        ...prev,
        gold: prev.gold - offer.goldCost,
        materials: nextMats,
        heroRelics: nextRelics,
        shopPurchasedIds: [...prev.shopPurchasedIds, token],
      };
    });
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
  // 0. CLEAN BROWSER EXIT SCREEN (When browser/iframe blocks window.close())
  // ==========================================================================
  if (exited) {
    return (
      <div className="fixed inset-0 z-20 flex flex-col items-center justify-center overflow-hidden bg-[#060506] px-6 text-center text-[#e8decb]">
        <ClairObscurAtmosphere />
        <CornerFiligree corner="tl" className="fixed left-3 top-3 z-20 opacity-75" />
        <CornerFiligree corner="tr" className="fixed right-3 top-3 z-20 opacity-75" />
        <CornerFiligree corner="bl" className="fixed bottom-3 left-3 z-20 opacity-75" />
        <CornerFiligree corner="br" className="fixed bottom-3 right-3 z-20 opacity-75" />

        <div className="co-panel relative z-10 flex w-full max-w-md flex-col items-center p-8 shadow-[0_24px_64px_rgba(0,0,0,0.92)]">
          <div className="font-display text-[11px] uppercase tracking-[0.3em] text-[#c7ab76]">
            {t(lang, 'gameTitle')}
          </div>
          <h2 className="co-title-gold mt-2 font-display text-2xl font-bold tracking-[0.12em] uppercase">
            {t(lang, 'exitScreenTitle')}
          </h2>
          <AstralRuleOrnament className="my-4 opacity-80" />
          <p className="text-sm leading-relaxed text-[#cfc3ae]">
            {t(lang, 'exitScreenBody')}
          </p>
          <button
            type="button"
            data-pad-default="true"
            data-pad-back="true"
            onMouseEnter={onUiHover}
            onClick={() => {
              setExited(false);
              setExitNotice(null);
              onUiClick();
              onMenuTrackChange?.('main_menu');
              window.focus();
            }}
            className="co-btn-gold mt-6 px-6 py-2.5 font-display text-xs font-bold tracking-[0.18em] uppercase"
          >
            {t(lang, 'exitReturnToMenuBtn')}
          </button>
        </div>
      </div>
    );
  }

  // ==========================================================================
  // 1. MAIN MENU (Clair Obscur: Expedition 33 Inspired Painterly Charcoal & Aged Gold)
  // ==========================================================================
  if (screen === 'main_menu') {
    const menuItems: Array<{
      id: string;
      label: string;
      disabled?: boolean;
      danger?: boolean;
      onClick: () => void;
    }> = [
      ...(saveExists
        ? [
            {
              id: 'continue',
              label: t(lang, 'menuContinue'),
              onClick: () => {
                onUiClick();
                enterPrepHub();
              },
            },
          ]
        : []),
      {
        id: 'new_game',
        label: t(lang, 'menuNewGame'),
        onClick: () => {
          onUiClick();
          onNewGame();
          enterPrepHub();
        },
      },
      {
        id: 'load',
        label: t(lang, 'menuLoad'),
        onClick: () => navigate('load_menu'),
      },
      {
        id: 'shop',
        label: t(lang, 'menuShop'),
        onClick: () => navigate('shop'),
      },
      {
        id: 'bestiary',
        label: t(lang, 'menuBestiary'),
        onClick: () => navigate('bestiary'),
      },
      {
        id: 'settings',
        label: t(lang, 'menuSettings'),
        onClick: () => navigate('settings'),
      },
      {
        id: 'exit',
        label: t(lang, 'menuExit'),
        danger: true,
        onClick: () => {
          onUiClick();
          const closed = tauriBridge.exitApp();
          if (!closed) {
            onExitSession?.();
            onScreenModeChange('none');
            setExited(true);
          }
        },
      },
    ];

    const fullTitle = t(lang, 'gameTitle');
    const titleWords = fullTitle.split(' ');
    const titleTop = titleWords[0] ?? fullTitle;
    const titleBottom = titleWords.slice(1).join(' ');

    return (
      <div className="fixed inset-0 z-10 flex flex-col items-center justify-between overflow-hidden bg-[#060506] px-6 py-10 md:py-14 text-[#e8decb]">
        {ASSET_SLOTS.images.mainMenuBackdrop && (
          <img
            src={ASSET_SLOTS.images.mainMenuBackdrop}
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55"
          />
        )}
        <ClairObscurAtmosphere />

        {/* Top-right fullscreen toggle */}
        {fsSupported && (
          <button
            type="button"
            onMouseEnter={onUiHover}
            onClick={() => {
              onUiClick();
              void toggleFullscreen();
            }}
            className="co-btn-ghost fixed right-5 top-5 z-20 flex h-9 w-9 items-center justify-center text-[#d8ccb8] hover:text-[#f7e2b2]"
            aria-label={t(lang, 'settingFullscreen')}
            title={`${t(lang, 'settingFullscreen')} (F11 / Alt+Enter)`}
          >
            {isFs ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        )}

        {/* Top Spacer */}
        <div className="h-4" />

        {/* Centered Clair Obscur Title Monolith */}
        <div className="relative z-10 flex w-full max-w-[820px] flex-col items-center text-center select-none">
          <div className="font-display text-xs md:text-sm uppercase tracking-[0.42em] text-[#ded6c6]/90">
            {t(lang, 'menuTagline')}
          </div>

          {/* Ultra-Thin Weathered Gold Divider */}
          <div className="my-3.5 h-px w-[280px] sm:w-[440px] bg-gradient-to-r from-transparent via-[#c7ab76]/85 to-transparent" />

          <h1 className="co-title-gold font-display text-4xl sm:text-6xl md:text-[66px] font-bold tracking-[0.14em] leading-[1.06]">
            {titleTop}
          </h1>
          {titleBottom && (
            <div className="co-title-gold mt-1 font-display text-5xl sm:text-7xl md:text-[84px] font-normal tracking-[0.18em] leading-none">
              {titleBottom}
            </div>
          )}
        </div>

        {/* Bottom-Centered Unboxed Vertical Serif Menu */}
        <div className="relative z-10 flex flex-col items-center">
          <nav className="flex flex-col items-center gap-1.5 sm:gap-2">
            {menuItems.map((item, idx) => (
              <button
                key={item.id}
                data-pad-default={idx === 0 ? 'true' : undefined}
                data-pad-settings={item.id === 'settings' ? 'true' : undefined}
                onMouseEnter={onUiHover}
                onClick={item.onClick}
                className={`group relative px-6 py-1 font-display text-base sm:text-lg tracking-[0.22em] uppercase transition-all duration-200 ${
                  item.danger
                    ? 'text-[#cfc4b2]/80 hover:text-[#e6a59e]'
                    : 'text-[#e9dec9]/90 hover:text-[#f7e2b2]'
                }`}
              >
                <span className="pointer-events-none absolute left-1 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rotate-45 bg-[#d6b676] opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
                <span className="inline-block first-letter:text-[1.24em] drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
                  {item.label}
                </span>
                <span className="pointer-events-none absolute right-1 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rotate-45 bg-[#d6b676] opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
              </button>
            ))}
          </nav>

          {exitNotice && (
            <p className="mt-4 max-w-md text-center text-xs text-[#9e917d] leading-relaxed">
              {exitNotice}
            </p>
          )}
        </div>
      </div>
    );
  }

  // ==========================================================================
  // 2. PREP HUB (Live 3D Hero in Luminous Astral Space + Clair Obscur Sanctum Nav)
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
        onClick: () => navigate('zone_select'),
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
        onClick: () => navigate('bestiary'),
      },
    ];

    return (
      <div
        className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between overflow-hidden p-5 md:p-8 text-[#ebe0cb]"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(10, 9, 10, 0.0) 32%, rgba(8, 7, 8, 0.42) 74%, rgba(6, 5, 6, 0.84) 100%)',
        }}
      >
        <CornerFiligree corner="tl" className="fixed left-3 top-3 z-20 opacity-80" />
        <CornerFiligree corner="tr" className="fixed right-3 top-3 z-20 opacity-80" />
        <CornerFiligree corner="bl" className="fixed bottom-3 left-3 z-20 opacity-80" />
        <CornerFiligree corner="br" className="fixed bottom-3 right-3 z-20 opacity-80" />

        {/* Top Bar */}
        <header className="pointer-events-auto relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button
              data-pad-back="true"
              onMouseEnter={onUiHover}
              onClick={goBack}
              className="co-btn-ghost flex items-center gap-2 px-3.5 py-2 font-display text-xs tracking-[0.16em] uppercase transition-all whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#d4b67d]" />
              <span>{getScreenBackLabel(previousScreen)}</span>
            </button>
            <div className="flex items-center gap-2.5">
              <FiligreeWing side="left" className="hidden sm:block opacity-90" />
              <h2 className="co-title-gold font-display text-lg md:text-2xl font-bold tracking-[0.14em] uppercase">
                {t(lang, 'prepHubTitle')}
              </h2>
              <FiligreeWing side="right" className="hidden sm:block opacity-90" />
            </div>
          </div>

          <div className="co-panel-stage flex items-center gap-3.5 px-4 py-2 text-xs md:text-sm">
            <span className="font-display tracking-wider text-[#d4c6af]">
              {t(lang, `hero_${save.selectedHero}`)} · {t(lang, `zone_${save.selectedZone}`)}
            </span>
            <span className="h-3 w-px bg-[#c7ab76]/35" />
            <span className="font-mono-num font-semibold text-[#ecd08f]">{save.gold}g</span>
            <button
              data-pad-settings="true"
              data-pad-secondary="true"
              onMouseEnter={onUiHover}
              onClick={() => navigate('settings')}
              className="text-[#d8ccb8] hover:text-[#f7e2b2] transition-colors"
              aria-label={t(lang, 'menuSettings')}
              title={t(lang, 'menuSettings')}
            >
              <Sliders className="h-4 w-4" />
            </button>
            <button
              onMouseEnter={onUiHover}
              onClick={() => {
                onUiClick();
                onUpdateSave((p) => ({ ...p, soundVolume: p.soundVolume > 0.05 ? 0 : 0.55 }));
              }}
              className="text-[#d8ccb8] hover:text-[#f7e2b2] transition-colors"
              aria-label="Toggle Sound"
            >
              {save.soundVolume > 0.05 ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
            {fsSupported && (
              <button
                type="button"
                onMouseEnter={onUiHover}
                onClick={() => {
                  onUiClick();
                  void toggleFullscreen();
                }}
                className="text-[#d8ccb8] hover:text-[#f7e2b2] transition-colors"
                aria-label={t(lang, 'settingFullscreen')}
                title={`${t(lang, 'settingFullscreen')} (F11 / Alt+Enter)`}
              >
                {isFs ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
            )}
          </div>
        </header>

        {/* Middle Layer: Left Unboxed Serif Nav Rail + Open Center 3D Hero Stage */}
        <div className="relative z-10 my-auto flex flex-1 items-center justify-between gap-4 py-4">
          <nav className="pointer-events-auto flex flex-col gap-2 w-[230px]">
            {hubSections.map((sec) => {
              const Icon = sec.icon;
              return (
                <button
                  key={sec.id}
                  onMouseEnter={onUiHover}
                  onClick={sec.onClick}
                  className="group relative flex items-center gap-3 py-2.5 pl-4 pr-3 text-left transition-all duration-200 hover:translate-x-1.5"
                >
                  <span className="pointer-events-none absolute left-0 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rotate-45 bg-[#d6b676] opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
                  <Icon className="h-4 w-4 shrink-0 text-[#b89b67] transition-colors group-hover:text-[#f5dfa9]" />
                  <span className="font-display text-sm md:text-base tracking-[0.16em] uppercase text-[#e6dac3]/90 drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)] group-hover:text-[#f7e2b2] first-letter:text-[1.18em]">
                    {sec.label}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Draggable 3D Hero Center Stage */}
          <div
            className="pointer-events-auto flex-1 self-stretch cursor-grab active:cursor-grabbing"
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

          {/* Right Quick Summary Plaque */}
          <aside className="co-panel-stage pointer-events-auto relative hidden lg:flex w-[250px] flex-col gap-3 p-4 text-xs">
            <CornerFiligree corner="tl" size="sm" className="absolute left-1 top-1 opacity-75" />
            <CornerFiligree corner="br" size="sm" className="absolute bottom-1 right-1 opacity-75" />
            <div>
              <div className={`font-display text-[10px] uppercase tracking-[0.24em] ${activeTheme.accent}`}>
                {t(lang, `element_${save.selectedHero}`)}
              </div>
              <div className="co-title-gold mt-0.5 font-display text-lg font-bold tracking-wide">
                {t(lang, `hero_${save.selectedHero}`)}
              </div>
              <GildedUnderlineOrnament className="mt-1.5 w-full opacity-85" />
            </div>
            <div className="space-y-2 font-mono-num text-[11px] text-[#cfc3ae]">
              <div className="flex justify-between">
                <span className="text-[#9e917d]">{t(lang, 'stat_maxHp')}</span>
                <span className="text-[#f3e7d1]">{computedHeroStats.maxHp}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#9e917d]">{t(lang, 'stat_damage')}</span>
                <span className="text-[#ebd08f]">x{computedHeroStats.damageMult.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#9e917d]">{t(lang, 'kills')}</span>
                <span className="text-[#f3e7d1]">{save.totalKills}</span>
              </div>
            </div>
            {save.showDebugControls && (
              <div className="border-t border-[#c7ab76]/18 pt-2 text-[11px] italic text-[#9e917d]">
                {t(lang, 'dragToRotateHint')}
              </div>
            )}
          </aside>
        </div>

        {/* Bottom Primary Expedition CTA */}
        <footer className="pointer-events-auto relative z-10 flex flex-col items-center gap-2 pb-1">
          <div className="flex items-center gap-2.5">
            <BarFiligreeCap side="left" tone="gold" className="hidden sm:block opacity-85" />
            <button
              data-pad-default="true"
              onMouseEnter={onUiHover}
              onClick={() => navigate('party_setup')}
              className="co-btn-gold flex items-center gap-3 px-14 py-3.5 font-display text-base md:text-lg font-bold tracking-[0.2em] uppercase transition-all whitespace-nowrap shrink-0"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>{t(lang, 'prepBegin')}</span>
            </button>
            <BarFiligreeCap side="right" tone="gold" className="hidden sm:block opacity-85" />
          </div>
          {save.showDebugControls && (
            <div className="text-xs text-[#b5a790] drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
              {t(lang, 'prepBeginHint')}
            </div>
          )}
        </footer>
      </div>
    );
  }

  // ==========================================================================
  // 2Б. CHARACTER INSPECT SCREEN (Attributes / Weapon / Constellations / Lore)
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
      <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-5 md:p-8 text-[#ebe0cb]">
        {/* Top Bar */}
        <header className="pointer-events-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <button
              data-pad-back="true"
              onMouseEnter={onUiHover}
              onClick={goBack}
              className="co-btn-ghost flex items-center gap-2 px-3.5 py-2 font-display text-xs tracking-[0.16em] uppercase transition-all whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#d4b67d]" />
              <span>{getScreenBackLabel(previousScreen)}</span>
            </button>
            <div className="co-panel-stage px-3.5 py-1.5 text-xs md:text-sm text-[#e4d9c5]">
              <span className={`font-display tracking-wider ${activeTheme.accent}`}>
                {t(lang, `element_${save.selectedHero}`)}
              </span>
              <span className="mx-2 text-[#c7ab76]/50">·</span>
              <span className="font-display font-bold tracking-wide text-[#f3e6cf]">
                {t(lang, `hero_${save.selectedHero}`)}
              </span>
            </div>
          </div>

          <div className="co-panel-stage px-3.5 py-1.5 font-mono-num text-sm font-semibold text-[#ecd08f]">
            {save.gold}g
          </div>
        </header>

        {/* Main 3-Zone Layout: Left Rail + Tabs | Center 3D Hero or Constellation | Right Details */}
        <div className="my-auto flex flex-1 flex-col md:flex-row items-stretch justify-between gap-4 py-4 min-h-0">
          {/* Left Character Switcher + Clair Obscur Editorial Tabs */}
          <div className="pointer-events-auto flex gap-4">
            <div className="flex flex-col gap-2 items-center justify-center">
              <button
                type="button"
                data-pad-hero-prev="true"
                aria-label="Previous Hero"
                onClick={() => {
                  onUiClick();
                  stepPartyHero(-1);
                }}
                className="co-btn-ghost flex h-6 w-12 items-center justify-center text-[#c7ab76]"
              >
                <ChevronLeft className="h-3.5 w-3.5 rotate-90" />
              </button>
              {heroIds.map((hId) => {
                const active = save.selectedHero === hId;
                const theme = HERO_THEME[hId];
                const customPortrait = ASSET_SLOTS.images.heroPortraits[hId];
                return (
                  <button
                    key={hId}
                    onMouseEnter={onUiHover}
                    onClick={() => onUpdateSave((p) => ({ ...p, selectedHero: hId }))}
                    title={t(lang, `hero_${hId}`)}
                    className={`flex h-12 w-12 items-center justify-center overflow-hidden border transition-all ${
                      active
                        ? `${theme.border} ${theme.glowBg} ${theme.accent} scale-105 shadow-[0_8px_22px_rgba(0,0,0,0.85)]`
                        : 'co-btn-ghost text-[#9e917d] hover:text-[#f2e4c9]'
                    }`}
                  >
                    {customPortrait ? (
                      <img src={customPortrait} alt={t(lang, `hero_${hId}`)} className="h-full w-full object-cover" />
                    ) : (
                      <HeroCrestSvg heroId={hId} className="h-5 w-5" />
                    )}
                  </button>
                );
              })}
              <button
                type="button"
                data-pad-hero-next="true"
                aria-label="Next Hero"
                onClick={() => {
                  onUiClick();
                  stepPartyHero(1);
                }}
                className="co-btn-ghost flex h-6 w-12 items-center justify-center text-[#c7ab76]"
              >
                <ChevronRight className="h-3.5 w-3.5 rotate-90" />
              </button>
            </div>

            <nav data-pad-tab-group="true" className="my-auto flex flex-col justify-center gap-1.5 px-1 py-2 text-sm">
              {(
                [
                  { id: 'attributes', label: t(lang, 'charTabAttributes') },
                  { id: 'weapon', label: t(lang, 'charTabWeapon') },
                  { id: 'constellation', label: t(lang, 'charTabConstellation') },
                  { id: 'lore', label: t(lang, 'charTabLore') },
                ] as const
              ).map((item, idx) => {
                const active = charTab === item.id;
                return (
                  <button
                    key={item.id}
                    data-pad-default={idx === 0 ? 'true' : undefined}
                    data-pad-tab-active={active ? 'true' : 'false'}
                    onMouseEnter={onUiHover}
                    onClick={() => {
                      onUiClick();
                      setCharTab(item.id);
                    }}
                    className={`group flex items-center gap-3 py-2 pl-2 pr-3 text-left font-display text-xs md:text-sm tracking-[0.16em] uppercase transition-all whitespace-nowrap shrink-0 ${
                      active
                        ? 'text-[#f7e2b2]'
                        : 'text-[#cfc2ab]/85 hover:text-[#f7e2b2] hover:translate-x-1'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rotate-45 transition-all ${
                        active ? 'bg-[#d6b676] opacity-100' : 'bg-[#d6b676] opacity-0 group-hover:opacity-100'
                      }`}
                    />
                    <span className="drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">{item.label}</span>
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
                        fill={unlocked ? activeTheme.starHex : '#14100e'}
                        fillOpacity={unlocked ? 0.95 : 0.85}
                        stroke={focused ? '#f5e2bc' : activeTheme.starHex}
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

              {save.showDebugControls && (
                <div className="co-panel-stage pointer-events-auto mx-auto mb-1 flex flex-col items-center gap-2 px-5 py-2.5">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => {
                        onUiClick();
                        onCyclePauseEmote(-1);
                      }}
                      aria-label={t(lang, 'prevPoseAria')}
                      className="co-btn-ghost flex h-7 w-7 items-center justify-center"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>

                    <div className="min-w-[205px] text-center">
                      <div className="font-display text-xs tracking-wider text-[#f3e6cf]">
                        {lang === 'ru' ? activeIdle.labelRu : activeIdle.labelEn}
                      </div>
                      <div
                        className={`mt-0.5 text-[10px] font-mono-num ${
                          activeIdle.usesWeapon ? 'text-[#e3bf76]' : 'text-[#9e917d]'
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
                      className="co-btn-ghost flex h-7 w-7 items-center justify-center"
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
                          className={`h-6 w-7 border font-mono-num text-[11px] font-semibold transition-all active:translate-y-px ${
                            selected
                              ? 'co-btn-gold'
                              : pose.usesWeapon
                              ? 'border-[#b88f4c]/55 bg-[#1b140d] text-[#e6c278] hover:border-[#e6c278]'
                              : 'border-[#c7ab76]/22 bg-[#0d0b0a] text-[#a79983] hover:border-[#c7ab76]/55'
                          }`}
                        >
                          {pose.index}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Right Details Column */}
          <aside
            data-ui-scroll
            className="co-panel pointer-events-auto flex w-full md:w-[375px] flex-col justify-between p-5 overflow-y-auto max-h-[72vh] md:max-h-full"
          >
            {charTab === 'constellation' ? (
              <div className="space-y-4">
                <div>
                  <div className={`font-display text-[11px] uppercase tracking-[0.22em] ${activeTheme.accent}`}>
                    {t(lang, 'constellationTitle')}
                  </div>
                  <h3 className="co-title-gold mt-1 font-display text-2xl font-bold tracking-wide">
                    {t(lang, `hero_${save.selectedHero}_weapon`)}
                  </h3>
                  <p className="mt-1.5 text-sm text-[#c4b7a2] leading-relaxed">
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
                        className={`w-full flex items-center justify-between px-3.5 py-2.5 text-left text-xs ${
                          focused ? 'co-card co-card-active' : 'co-card'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <Sparkles
                            className={`h-4 w-4 ${unlocked ? activeTheme.accent : 'text-[#6c6050]'}`}
                          />
                          <div>
                            <div className="font-display text-xs tracking-wide text-[#f3e6cf]">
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
                          <span className={`font-mono-num text-[10px] tracking-widest ${activeTheme.accent}`}>
                            ACTIVE
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {!save.boss1Defeated && (
                  <div className="flex items-center gap-2 border border-[#9c2b37]/60 bg-[#230e11] px-3 py-2 text-[11px] text-[#eca7ad]">
                    <Lock className="h-3.5 w-3.5 shrink-0" />
                    <span>{t(lang, 'boss1ForgeLockHint')}</span>
                  </div>
                )}

                <button
                  onMouseEnter={onUiHover}
                  onClick={() => handleUpgradeHeroRelic(save.selectedHero)}
                  disabled={!save.boss1Defeated || !canUpgradeHeroRelic(save, save.selectedHero)}
                  className="co-btn-gold w-full py-2.5 font-display text-xs font-bold tracking-[0.16em] uppercase disabled:opacity-40 transition-all"
                >
                  {heroRelicLvl >= 5
                    ? 'MAX (6/6)'
                    : `${t(lang, 'upgradeRelic')} · ${getDoublingCost(100, heroRelicLvl)}g`}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="border-b border-[#c7ab76]/22 pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="co-title-gold font-display text-2xl font-bold tracking-wide">
                      {t(lang, `hero_${save.selectedHero}`)}
                    </h2>
                    <span className="font-mono-num text-xs text-[#ecd08f]">
                      {t(lang, 'heroRelicLevel')} {heroRelicLvl}/5
                    </span>
                  </div>
                  <div className="mt-1 text-xs italic text-[#9e917d]">
                    {t(lang, `hero_${save.selectedHero}_title`)}
                  </div>
                </div>

                {charTab === 'attributes' && (
                  <>
                    <div className="divide-y divide-[#c7ab76]/16 text-xs">
                      {statRows.map((row) => (
                        <div key={row.label} className="flex items-center justify-between py-2">
                          <span className="text-[#9e917d]">{row.label}</span>
                          <span className="font-mono-num font-semibold text-[#f3e6cf]">{row.val}</span>
                        </div>
                      ))}
                    </div>
                    <p className="border-t border-[#c7ab76]/18 pt-3 font-sans-body text-sm italic leading-relaxed text-[#cfc3ae]">
                      {t(lang, `hero_${save.selectedHero}_lore`)}
                    </p>
                  </>
                )}

                {charTab === 'weapon' && (
                  <div className="space-y-3.5 text-xs">
                    <div className="border border-[#c7ab76]/22 bg-[#0b0909]/90 p-4">
                      <div className="font-display text-sm tracking-wide text-[#e9cb8c]">
                        {t(lang, `hero_${save.selectedHero}_weapon`)}
                      </div>
                      <div className="co-rule-left my-2 w-24" />
                      <p className="text-sm text-[#c7bba7] leading-relaxed">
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
                      className="co-btn-ghost w-full py-2.5 font-display text-xs tracking-[0.16em] uppercase text-[#e6be72] transition-all"
                    >
                      {t(lang, 'weaponViewerTitle')} →
                    </button>
                  </div>
                )}

                {charTab === 'lore' && (
                  <div className="space-y-3 text-sm">
                    <p className="leading-relaxed text-[#d4c8b3]">
                      {t(lang, `hero_${save.selectedHero}_lore`)}
                    </p>
                    <p className="italic leading-relaxed text-[#9e917d]">
                      {t(lang, `story_${save.selectedHero}`)}
                    </p>
                    <div className="pt-3 border-t border-[#c7ab76]/20 text-xs">
                      <div className="font-display uppercase tracking-[0.16em] text-[#9e917d] mb-2">
                        {lang === 'ru' ? 'Облик персонажа' : 'Character Attire'}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {(['default', 'halloween'] as const).map((sk) => {
                          const active = save.selectedSkin === sk;
                          return (
                            <button
                              key={sk}
                              onMouseEnter={onUiHover}
                              onClick={() => {
                                onUiClick();
                                onUpdateSave((p) => ({ ...p, selectedSkin: sk }));
                              }}
                              className={`py-2 px-3 font-medium ${
                                active ? 'co-card co-card-active text-[#f6dfa8]' : 'co-card text-[#a89b87]'
                              }`}
                            >
                              {t(lang, sk === 'default' ? 'skinDefault' : 'skinHalloween')}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {save.showDebugControls && (
              <div className="mt-4 pt-3 border-t border-[#c7ab76]/20 text-[11px] text-[#a79a86]">
                {t(lang, 'dragToRotateHint')}
              </div>
            )}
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
    const curTitle = curWeapon.titleKey
      ? t(lang, curWeapon.titleKey)
      : lang === 'ru'
      ? curWeapon.titleRu ?? ''
      : curWeapon.titleEn ?? '';
    const curDesc = curWeapon.descKey
      ? t(lang, curWeapon.descKey)
      : lang === 'ru'
      ? curWeapon.descRu ?? ''
      : curWeapon.descEn ?? '';

    return (
      <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-5 md:p-8 text-[#ebe0cb]">
        <header className="pointer-events-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              data-pad-back="true"
              onMouseEnter={onUiHover}
              onClick={goBack}
              className="co-btn-ghost flex items-center gap-2 px-3.5 py-2 font-display text-xs tracking-[0.16em] uppercase transition-all whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#d4b67d]" />
              <span>{getScreenBackLabel(previousScreen)}</span>
            </button>
            <h2 className="co-title-gold font-display text-lg md:text-2xl font-bold tracking-[0.12em] uppercase">
              {t(lang, 'weaponViewerTitle')}
            </h2>
          </div>
        </header>

        <div className="my-auto flex flex-1 flex-col md:flex-row items-stretch justify-between gap-4 py-4 min-h-0">
          {/* Left Weapon List */}
          <aside
            data-ui-scroll
            className="co-panel pointer-events-auto w-full md:w-[290px] overflow-y-auto p-3 space-y-1.5 max-h-[68vh] md:max-h-full"
          >
            {WEAPON_CATALOG.map((w) => {
              const active = selectedWeapon === w.key;
              const label = w.titleKey
                ? t(lang, w.titleKey)
                : lang === 'ru'
                ? w.titleRu ?? ''
                : w.titleEn ?? '';
              return (
                <button
                  key={w.key}
                  data-pad-default={active ? 'true' : undefined}
                  onMouseEnter={onUiHover}
                  onClick={() => {
                    onUiClick();
                    setSelectedWeapon(w.key);
                    onSetInspectWeapon(w.key);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 text-left text-xs ${
                    active ? 'co-card co-card-active text-[#f6ead3] font-semibold' : 'co-card text-[#a89b87]'
                  }`}
                >
                  <span className="truncate pr-2">{label}</span>
                  <span className="font-mono-num text-[10px] tracking-wider text-[#9e917d]">
                    {w.kind === 'primary' ? 'CORE' : w.kind === 'universal' ? 'VOID' : 'AUX'}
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
          <aside className="co-panel pointer-events-auto w-full md:w-[345px] flex flex-col justify-between p-5 space-y-4">
            <div className="space-y-3">
              <div className="font-display text-[11px] uppercase tracking-[0.22em] text-[#d4b67d]">
                {curWeapon.kind === 'primary'
                  ? lang === 'ru'
                    ? 'Сигнатурное оружие'
                    : 'Signature Weapon'
                  : curWeapon.kind === 'universal'
                  ? t(lang, 'shopUniversalTab')
                  : lang === 'ru'
                  ? 'Арсенал вылазки'
                  : 'Arsenal Weapon'}
              </div>
              <h3 className="co-title-gold font-display text-2xl font-bold tracking-wide">{curTitle}</h3>
              <div className="co-rule-left w-28" />
              <p className="text-sm leading-relaxed text-[#cfc2ab]">{curDesc}</p>

              {curWeapon.pairKey && (
                <div className="border border-[#c7ab76]/22 bg-[#0b0909]/90 p-3 text-xs">
                  <div className="text-[#9e917d]">{t(lang, 'evolutionPair')}</div>
                  <div className="mt-1 font-display tracking-wide text-[#e9cb8c]">
                    {t(lang, curWeapon.pairKey)}
                  </div>
                </div>
              )}
            </div>

            {save.showDebugControls && (
              <div className="text-[11px] text-[#8f8371]">{t(lang, 'dragToRotateHint')}</div>
            )}
          </aside>
        </div>
      </div>
    );
  }

  // ==========================================================================
  // 3. PARTY SETUP SCREEN (3 Heroes in Luminous Astral Stage, Arrow Switch)
  // ==========================================================================
  if (screen === 'party_setup') {
    return (
      <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-5 md:p-8 text-[#ebe0cb]">
        <CornerFiligree corner="tl" className="fixed left-3 top-3 z-20 opacity-85" />
        <CornerFiligree corner="tr" className="fixed right-3 top-3 z-20 opacity-85" />
        <CornerFiligree corner="bl" className="fixed bottom-3 left-3 z-20 opacity-85" />
        <CornerFiligree corner="br" className="fixed bottom-3 right-3 z-20 opacity-85" />

        {/* Top Bar */}
        <header className="pointer-events-auto flex items-center justify-between">
          <button
            data-pad-back="true"
            onMouseEnter={onUiHover}
            onClick={goBack}
            className="co-btn-ghost flex items-center gap-2 px-4 py-2 font-display text-xs tracking-[0.16em] uppercase transition-all whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-[#d4b67d]" />
            <span>{getScreenBackLabel(previousScreen)}</span>
          </button>

          <div className="text-center">
            <div className="font-display text-[10px] uppercase tracking-[0.34em] text-[#d4b67d]">
              {t(lang, 'partySelectTitle')}
            </div>
            <div className="mt-0.5 flex items-center justify-center gap-2.5">
              <FiligreeWing side="left" className="hidden sm:block opacity-90" />
              <div className="co-title-gold font-display text-xl md:text-2xl font-bold tracking-[0.12em]">
                {t(lang, `hero_${save.selectedHero}`)}
              </div>
              <FiligreeWing side="right" className="hidden sm:block opacity-90" />
            </div>
          </div>

          <div className="co-panel-stage px-3.5 py-1.5 font-mono-num text-sm font-semibold text-[#ecd08f]">
            {save.gold}g
          </div>
        </header>

        {/* Middle Left/Right Arrow Controls */}
        <div className="my-auto flex items-center justify-between px-2 md:px-6">
          <button
            data-pad-hero-prev="true"
            onMouseEnter={onUiHover}
            onClick={() => stepPartyHero(-1)}
            aria-label="Previous Hero"
            className="co-btn-ghost pointer-events-auto flex h-12 w-12 items-center justify-center transition-all"
          >
            <ChevronLeft className="h-6 w-6 text-[#d4b67d]" />
          </button>

          <button
            data-pad-hero-next="true"
            onMouseEnter={onUiHover}
            onClick={() => stepPartyHero(1)}
            aria-label="Next Hero"
            className="co-btn-ghost pointer-events-auto flex h-12 w-12 items-center justify-center transition-all"
          >
            <ChevronRight className="h-6 w-6 text-[#d4b67d]" />
          </button>
        </div>

        {/* Bottom Summary & Expedition Next Step */}
        <footer className="co-panel pointer-events-auto relative mx-auto flex w-full max-w-[840px] flex-col md:flex-row items-center justify-between gap-4 px-6 py-4">
          <CornerFiligree corner="tl" size="sm" className="absolute left-1 top-1 opacity-80" />
          <CornerFiligree corner="br" size="sm" className="absolute bottom-1 right-1 opacity-80" />
          <div className="space-y-1 text-center md:text-left">
            <div className={`font-display text-xs tracking-wider ${activeTheme.accent}`}>
              {t(lang, `element_${save.selectedHero}`)} · {t(lang, `hero_${save.selectedHero}_weapon`)}
            </div>
            <div className="text-sm text-[#c6b9a3] max-w-md">
              {t(lang, `hero_${save.selectedHero}_lore`)}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <BarFiligreeCap side="left" tone="gold" className="hidden sm:block opacity-85" />
            <button
              data-pad-default="true"
              onMouseEnter={onUiHover}
              onClick={() => navigate('zone_select')}
              className="co-btn-gold shrink-0 flex items-center gap-2 px-7 py-3 font-display text-xs md:text-sm font-bold tracking-[0.16em] uppercase transition-all whitespace-nowrap"
            >
              <span>{previousScreen === 'prep_hub' ? t(lang, 'proceedToZone') : t(lang, 'menuZones')}</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </footer>
      </div>
    );
  }

  // ==========================================================================
  // 2А. INTERACTIVE CAMPAIGN MAP & PROGRESSIVE LOCATION ARCHIVE
  // ==========================================================================
  if (screen === 'zone_select') {
    const activeZone = ZONES[save.selectedZone - 1] ?? ZONES[0];
    const zoneImg = ASSET_SLOTS.images.zonePreviews[save.selectedZone];
    const zoneWard = save.zoneRelics[save.selectedZone] ?? 0;
    const curseTier = getZoneCurseTier(save, activeZone.id);
    const zoneVisited = (save.visitedZones ?? [1]).includes(activeZone.id);
    const curseUnlocked = save.totalKills >= 1000;
    const unlockedZones = save.unlockedZones ?? [1, 2];
    const shopSummary = getShopProgressionSummary(save);
    const selectedDiffReq = getDifficultyRequirement(save, save.selectedDifficulty);
    const diff4Req = getDifficultyRequirement(save, 4);
    const diff5Req = getDifficultyRequirement(save, 5);
    const zoneMobs = Array.from(
      new Set([...activeZone.mobPool, activeZone.miniBoss1, activeZone.miniBoss2])
    );
    const finalBossId = activeZone.finalBoss;
    const bossDefeated = (save.defeatedBosses ?? []).includes(finalBossId);
    const bossEntry = save.bestiary?.[finalBossId];

    const mapNodeCoords: Record<number, { x: number; y: number }> = {
      1: { x: 18, y: 78 },
      2: { x: 24, y: 45 },
      3: { x: 52, y: 46 },
      4: { x: 80, y: 32 },
      5: { x: 46, y: 17 },
    };

    const archiveTabs: Array<{ id: typeof archiveTab; label: string }> = [
      { id: 'lore', label: t(lang, 'archiveLoreTab') },
      { id: 'curse', label: t(lang, 'archiveCurseTab') },
      { id: 'mobs', label: t(lang, 'archiveMobsTab') },
      { id: 'boss', label: t(lang, 'archiveBossTab') },
    ];

    return (
      <div className="fixed inset-0 z-10 flex flex-col justify-between overflow-hidden bg-[#060506] p-4 md:p-7 text-[#ebe0cb]">
        <ClairObscurAtmosphere subtle />

        <header className="relative z-10 mx-auto w-full max-w-[1260px]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-4">
              <button
                data-pad-back="true"
                onMouseEnter={onUiHover}
                onClick={goBack}
                className="co-btn-ghost flex items-center gap-2 px-3.5 py-2 font-display text-xs tracking-[0.16em] uppercase transition-all whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-[#d4b67d]" />
                <span>{getScreenBackLabel(previousScreen)}</span>
              </button>
              <div className="flex items-center gap-3">
                <FiligreeWing side="left" className="hidden md:block opacity-85" />
                <div>
                  <h2 className="co-title-gold font-display text-xl md:text-2xl font-bold tracking-[0.12em] uppercase">
                    {t(lang, 'campaignMapTitle')}
                  </h2>
                  <p className="hidden sm:block text-xs text-[#9e917d]">{t(lang, 'campaignMapSubtitle')}</p>
                </div>
                <FiligreeWing side="right" className="hidden md:block opacity-85" />
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs md:text-sm text-[#a69883]">
              <span className="font-mono-num text-[11px] text-[#cbbca4]">
                {t(lang, 'shopPowerLabel')}: <strong className="text-[#e3bf76]">{shopSummary.powerScore}</strong>
              </span>
              <span className="h-3 w-px bg-[#c7ab76]/35" />
              <span className="font-display tracking-wider">{t(lang, `hero_${save.selectedHero}`)}</span>
              <span className="h-3 w-px bg-[#c7ab76]/35" />
              <span className="font-mono-num font-semibold text-[#ecd08f]">{save.gold}g</span>
            </div>
          </div>
          <div className="mt-2.5 flex items-center gap-3">
            <div className="co-rule flex-1 opacity-60" />
            <AstralRuleOrnament compact className="opacity-85" />
            <div className="co-rule flex-1 opacity-60" />
          </div>
        </header>

        <main className="relative z-10 mx-auto my-auto grid min-h-0 w-full max-w-[1260px] flex-1 grid-cols-1 lg:grid-cols-12 gap-5 py-3 items-stretch">
          {/* LEFT: INTERACTIVE CAMPAIGN MAP + BROGG'S FORGE NODE */}
          <div className="co-panel relative lg:col-span-7 flex flex-col justify-between overflow-hidden min-h-[360px] p-4">
            {/* Subtle Radial Cartographic Canvas (Desktop interactive map) */}
            <div className="relative hidden md:block flex-1 min-h-[390px] overflow-hidden border border-[#c7ab76]/22 bg-[#080708]">
              {ASSET_SLOTS.images.campaignMapBackdrop && (
                <>
                  <img
                    src={ASSET_SLOTS.images.campaignMapBackdrop}
                    alt={t(lang, 'campaignMapTitle')}
                    className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-75"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#060506]/45 via-[#060506]/20 to-[#060506]/65" />
                </>
              )}
              <div
                className="pointer-events-none absolute inset-0 opacity-75"
                style={{
                  background:
                    'radial-gradient(circle at 26% 74%, rgba(164, 120, 56, 0.16) 0%, transparent 32%), radial-gradient(circle at 25% 42%, rgba(74, 152, 92, 0.18) 0%, transparent 30%), radial-gradient(circle at 52% 45%, rgba(124, 136, 156, 0.14) 0%, transparent 28%), radial-gradient(circle at 80% 30%, rgba(92, 134, 212, 0.18) 0%, transparent 30%), radial-gradient(circle at 46% 16%, rgba(196, 52, 74, 0.24) 0%, transparent 32%), radial-gradient(circle at 79% 78%, rgba(212, 162, 78, 0.18) 0%, transparent 28%)',
                }}
              />

              {/* Cartographic Compass & SVG Trail Paths */}
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
                {/* Main Expedition Route: 1 -> 2 -> 3 -> 4 & 3 -> 5 */}
                <path
                  d="M 18 78 Q 16 60 24 45 T 52 46 Q 68 42 80 32"
                  fill="none"
                  stroke="#c7ab76"
                  strokeWidth="0.45"
                  strokeDasharray="1.4 1.2"
                  strokeOpacity="0.55"
                />
                <path
                  d="M 52 46 Q 52 30 46 17"
                  fill="none"
                  stroke="#d95466"
                  strokeWidth="0.5"
                  strokeDasharray="1.4 1.2"
                  strokeOpacity="0.62"
                />
                {/* Forge Supply Road: 1 -> Shop -> 3 / 4 */}
                <path
                  d="M 18 78 Q 48 86 78 78 Q 84 56 80 32"
                  fill="none"
                  stroke="#e3b868"
                  strokeWidth="0.4"
                  strokeDasharray="1.1 1.4"
                  strokeOpacity="0.45"
                />
              </svg>

              <div className="pointer-events-none absolute left-4 top-3 flex items-center gap-2 text-[#c7ab76]/75">
                <Compass className="h-5 w-5" />
                <span className="font-display text-[10px] uppercase tracking-[0.26em]">
                  {t(lang, 'gameTitle')}
                </span>
              </div>

              {/* 5 Zone Map Nodes */}
              {ZONES.map((z) => {
                const pos = mapNodeCoords[z.id];
                const active = save.selectedZone === z.id;
                const isUnlocked = unlockedZones.includes(z.id);
                const ward = save.zoneRelics[z.id] ?? 0;
                const bossDone = (save.defeatedBosses ?? []).includes(z.finalBoss);
                return (
                  <button
                    key={z.id}
                    type="button"
                    disabled={!isUnlocked}
                    onMouseEnter={onUiHover}
                    onClick={() => {
                      if (!isUnlocked) return;
                      onUiClick();
                      setZoneImgErr(false);
                      onUpdateSave((p) => ({ ...p, selectedZone: z.id }));
                    }}
                    style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                    className={`group absolute -translate-x-1/2 -translate-y-1/2 w-[174px] border p-1.5 text-left transition-all ${
                      !isUnlocked
                        ? 'border-[#c7ab76]/18 bg-[#0b0909]/85 opacity-55 cursor-not-allowed'
                        : active
                        ? 'border-[#e8c67c] bg-[#17120c]/95 shadow-[0_0_24px_rgba(222,182,102,0.35)] scale-[1.03] z-20'
                        : 'border-[#c7ab76]/36 bg-[#0b0909]/92 hover:border-[#e3bf76] hover:z-10'
                    }`}
                  >
                    <div className="relative h-14 w-full overflow-hidden bg-[#120e0c]">
                      <img
                        src={ASSET_SLOTS.images.zonePreviews[z.id]}
                        alt={t(lang, z.key)}
                        className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 ${
                          !isUnlocked ? 'grayscale' : ''
                        }`}
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#080708] via-transparent to-transparent" />
                      <span className="absolute left-1.5 top-1 border border-[#c7ab76]/45 bg-[#080708]/85 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-[#ecd08f]">
                        {z.id}
                      </span>
                      {!isUnlocked ? (
                        <Lock className="absolute right-1.5 top-1.5 h-3.5 w-3.5 text-[#a89b86]" />
                      ) : bossDone ? (
                        <Check className="absolute right-1.5 top-1.5 h-3.5 w-3.5 text-[#8fd498]" />
                      ) : (
                        <MapPin className="absolute right-1.5 top-1.5 h-3.5 w-3.5 text-[#e3bf76]" />
                      )}
                    </div>
                    <div className="mt-1 px-0.5">
                      <div className="truncate font-display text-[11px] font-bold tracking-wide text-[#f3e6cf]">
                        {t(lang, z.key)}
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-[#a79983] font-mono-num">
                        <span>{z.id > 1 ? `Ward ${ward}/5` : 'Clear'}</span>
                        <span>{bossDone ? '★' : ''}</span>
                      </div>
                    </div>
                  </button>
                );
              })}

              {/* Clickable Dwarf's Forge Node on Campaign Map */}
              <button
                type="button"
                onMouseEnter={onUiHover}
                onClick={() => navigate('shop')}
                style={{ left: '78%', top: '78%' }}
                className="group absolute -translate-x-1/2 -translate-y-1/2 w-[184px] border border-[#e3b868]/75 bg-[#19120b]/95 p-1.5 text-left shadow-[0_8px_24px_rgba(0,0,0,0.85)] transition-all hover:border-[#f8db98] hover:scale-[1.03] z-10"
              >
                <div className="relative h-14 w-full overflow-hidden bg-[#120e0c]">
                  <img
                    src={ASSET_SLOTS.images.shopMerchantPortrait}
                    alt={t(lang, 'dwarfShopNode')}
                    className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#080708] via-transparent to-transparent" />
                  <Hammer className="absolute right-1.5 top-1.5 h-3.5 w-3.5 text-[#f4d084]" />
                </div>
                <div className="mt-1 px-0.5">
                  <div className="truncate font-display text-[11px] font-bold tracking-wide text-[#f7dca2]">
                    {t(lang, 'dwarfShopNode')}
                  </div>
                  <div className="truncate text-[10px] text-[#b8aa93]">{t(lang, 'dwarfShopNodeSub')}</div>
                </div>
              </button>
            </div>

            {/* Compact Responsive List Fallback (<md screens) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 md:hidden">
              {ZONES.map((z) => {
                const active = save.selectedZone === z.id;
                const ward = save.zoneRelics[z.id] ?? 0;
                const isUnlocked = unlockedZones.includes(z.id);
                return (
                  <button
                    key={z.id}
                    type="button"
                    disabled={!isUnlocked}
                    onClick={() => {
                      if (!isUnlocked) return;
                      onUiClick();
                      setZoneImgErr(false);
                      onUpdateSave((p) => ({ ...p, selectedZone: z.id }));
                    }}
                    className={`p-3 text-left ${
                      !isUnlocked ? 'co-card opacity-50' : active ? 'co-card co-card-active' : 'co-card'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-display text-[#f3e6cf]">
                      <span>
                        {z.id}. {t(lang, z.key)}
                      </span>
                      <span className="font-mono-num text-[10px] text-[#9e917d]">
                        {!isUnlocked ? <Lock className="h-3.5 w-3.5" /> : z.id > 1 ? `Lv.${ward}/5` : 'Clear'}
                      </span>
                    </div>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => navigate('shop')}
                className="co-card border-[#e3b868]/60 p-3 text-left text-xs font-display text-[#f4d084]"
              >
                <div className="flex items-center gap-2">
                  <Hammer className="h-3.5 w-3.5" />
                  <span>{t(lang, 'dwarfShopNode')}</span>
                </div>
              </button>
            </div>
          </div>

          {/* RIGHT: PROGRESSIVE LOCATION ARCHIVE & EXPEDITION CONTROLS */}
          <div className="co-panel lg:col-span-5 flex flex-col justify-between overflow-hidden">
            <div className="relative h-[145px] w-full shrink-0 bg-[#0a0808]">
              {!zoneImgErr ? (
                <img
                  src={zoneImg}
                  alt={t(lang, activeZone.key)}
                  onError={() => setZoneImgErr(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-[#120e0c]">
                  <Compass className="h-10 w-10 text-[#d4b67d]/50" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#090808] via-[#090808]/50 to-transparent" />
              <div className="absolute bottom-3 left-5 right-5 flex items-end justify-between gap-2">
                <div>
                  <div className="font-display text-[10px] uppercase tracking-[0.22em] text-[#ecd08f]">
                    {t(lang, 'locationArchiveTitle')} · {activeZone.id}/5
                  </div>
                  <h3 className="co-title-gold mt-0.5 font-display text-xl md:text-2xl font-bold tracking-wide">
                    {t(lang, activeZone.key)}
                  </h3>
                </div>
                {zoneVisited && (
                  <span className="border border-[#8fd498]/55 bg-[#102013]/85 px-2 py-0.5 font-mono-num text-[10px] text-[#a9e4b1]">
                    {t(lang, 'archiveVisitedTag')}
                  </span>
                )}
              </div>
            </div>

            <div
              data-ui-scroll
              className="flex flex-1 flex-col justify-between gap-3.5 p-4 md:p-5 overflow-y-auto"
            >
              {/* Progressive Location Archive Tabs */}
              <div className="space-y-2.5">
                <div data-pad-tab-group="true" className="flex flex-wrap gap-1 border-b border-[#c7ab76]/20 pb-2">
                  {archiveTabs.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      data-pad-tab-active={archiveTab === tab.id ? 'true' : 'false'}
                      onMouseEnter={onUiHover}
                      onClick={() => {
                        onUiClick();
                        setArchiveTab(tab.id);
                      }}
                      className={`px-2.5 py-1 font-display text-[10px] tracking-[0.14em] uppercase whitespace-nowrap shrink-0 transition-all ${
                        archiveTab === tab.id ? 'co-btn-gold font-bold' : 'co-btn-ghost'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {archiveTab === 'lore' && (
                  <div className="space-y-2 text-xs leading-relaxed">
                    <p className="text-[#d7cab4]">{t(lang, `zone_${activeZone.id}_desc`)}</p>
                    <div className="border border-[#c7ab76]/18 bg-[#0b0909]/90 p-2.5 italic text-[#b9ab94]">
                      {zoneVisited ? t(lang, `zone_intro_${activeZone.id}`) : `??? — ${t(lang, 'archiveUnvisitedHint')}`}
                    </div>
                  </div>
                )}

                {archiveTab === 'curse' && (
                  <div className="space-y-2 text-xs leading-relaxed">
                    {activeZone.debuffType === 'none' ? (
                      <div className="border border-[#8fd498]/25 bg-[#0f1710] p-3 text-[#b8deb9]">
                        {t(lang, 'archiveCurseClear')}
                      </div>
                    ) : (
                      <div className="border border-[#c7ab76]/22 bg-[#0b0909]/90 p-3 space-y-1.5">
                        <div className="flex items-center justify-between font-display text-[#e6c278]">
                          <span>{t(lang, `debuff_${activeZone.debuffType}`)}</span>
                          <span className="font-mono-num text-[11px]">
                            Ward Lv.{zoneWard}/5 ({Math.min(100, zoneWard * 20)}%)
                          </span>
                        </div>
                        <p className="text-[#d2c5b0]">{t(lang, `archiveCurseTier${curseTier}`)}</p>
                      </div>
                    )}
                  </div>
                )}

                {archiveTab === 'mobs' && (
                  <div className="grid grid-cols-1 gap-1.5 text-xs">
                    {zoneMobs.map((mId) => {
                      const prog = save.bestiary?.[mId];
                      const disc = Boolean(prog?.discovered);
                      return (
                        <div
                          key={mId}
                          className="flex items-center justify-between border border-[#c7ab76]/16 bg-[#0b0909]/90 px-3 py-1.5"
                        >
                          <span className={disc ? 'text-[#f2e5cb]' : 'text-[#6e6253]'}>
                            {disc ? t(lang, `enemy_${mId}`) : '???'}
                          </span>
                          <span className="font-mono-num text-[11px] text-[#9e917d]">
                            {disc ? `${t(lang, 'bestiaryKills')}: ${prog?.kills ?? 0}` : '—'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {archiveTab === 'boss' && (
                  <div className="border border-[#c7ab76]/22 bg-[#0b0909]/90 p-3 text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold text-[#f3e6cf]">
                        {bossDefeated || bossEntry?.discovered ? t(lang, `boss_${finalBossId}`) : '???'}
                      </span>
                      <span
                        className={`font-mono-num text-[10px] font-semibold ${
                          bossDefeated
                            ? 'text-[#8fd498]'
                            : bossEntry?.discovered
                            ? 'text-[#e3bf76]'
                            : 'text-[#7c6f5e]'
                        }`}
                      >
                        {bossDefeated
                          ? t(lang, 'archiveBossDefeated')
                          : bossEntry?.discovered
                          ? t(lang, 'archiveBossEncountered')
                          : '???'}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#b9ab94]">
                      {bossDefeated || bossEntry?.discovered
                        ? `${t(lang, 'bestiaryKills')}: ${bossEntry?.kills ?? 0}`
                        : t(lang, 'archiveBossUnknown')}
                    </p>
                  </div>
                )}
              </div>

              {/* Abyssal Curse (×3 Rewards) Toggle */}
              <button
                type="button"
                data-pad-secondary="true"
                disabled={!curseUnlocked}
                onMouseEnter={onUiHover}
                onClick={() => {
                  if (!curseUnlocked) return;
                  onUiClick();
                  onUpdateSave((p) => ({ ...p, cursesEnabled: !p.cursesEnabled }));
                }}
                className={`flex items-center justify-between gap-2 border px-3.5 py-2 text-left text-xs transition-all ${
                  !curseUnlocked
                    ? 'border-[#c7ab76]/15 bg-[#0b0909] opacity-55 cursor-not-allowed'
                    : save.cursesEnabled
                    ? 'border-[#c43b49] bg-[#2a1013] text-[#f7d2d5]'
                    : 'co-card text-[#cfc3ae]'
                }`}
              >
                <div className="flex items-center gap-2">
                  {curseUnlocked ? (
                    <Skull className={`h-4 w-4 shrink-0 ${save.cursesEnabled ? 'text-[#eb5b69]' : 'text-[#d4b67d]'}`} />
                  ) : (
                    <Lock className="h-4 w-4 shrink-0 text-[#7c6e5c]" />
                  )}
                  <div>
                    <div className="font-display tracking-wide text-[#f3e6cf]">{t(lang, 'curseToggleTitle')}</div>
                    <div className="text-[10px] text-[#a79983]">
                      {curseUnlocked
                        ? t(lang, 'curseToggleDesc')
                        : t(lang, 'curseLockedHint').replace('{n}', String(save.totalKills))}
                    </div>
                  </div>
                </div>
                <span className="font-mono-num text-[10px] font-bold whitespace-nowrap shrink-0">
                  {curseUnlocked ? (save.cursesEnabled ? 'ON (×3)' : 'OFF') : 'LOCKED'}
                </span>
              </button>

              {/* StopGame Hardmode Difficulty Gating + Launch CTA */}
              <div className="space-y-2.5 border-t border-[#c7ab76]/20 pt-3">
                <div className="flex flex-wrap gap-1.5">
                  {DIFFICULTIES.map((d) => {
                    const req = getDifficultyRequirement(save, d.level);
                    const locked = !req.unlocked;
                    const active = save.selectedDifficulty === d.level;
                    return (
                      <button
                        key={d.level}
                        type="button"
                        disabled={locked}
                        onMouseEnter={onUiHover}
                        onClick={() => {
                          if (locked) return;
                          onUiClick();
                          onUpdateSave((p) => ({ ...p, selectedDifficulty: d.level }));
                        }}
                        title={
                          locked
                            ? d.level === 4
                              ? t(lang, 'diff4ReqHint')
                                  .replace('{score}', String(req.summary.powerScore))
                                  .replace('{meta}', String(req.summary.metaCount))
                              : t(lang, 'diff5ReqHint')
                                  .replace('{score}', String(req.summary.powerScore))
                                  .replace('{meta}', String(req.summary.metaCount))
                                  .replace('{ward}', String(req.summary.wardTotal))
                                  .replace('{gear}', String(req.summary.gearCount))
                            : undefined
                        }
                        className={`flex items-center gap-1 px-2.5 py-1.5 font-display text-[11px] tracking-wider uppercase whitespace-nowrap shrink-0 transition-all ${
                          locked
                            ? 'border border-[#c7ab76]/15 bg-[#0b0909] text-[#6e6253] opacity-60 cursor-not-allowed'
                            : active
                            ? 'co-btn-gold font-bold'
                            : 'co-btn-ghost'
                        }`}
                      >
                        {locked && <Lock className="h-3 w-3" />}
                        <span>{t(lang, d.key)}</span>
                      </button>
                    );
                  })}
                </div>

                {(!diff4Req.unlocked || !diff5Req.unlocked) && (
                  <div className="border border-[#c7ab76]/18 bg-[#0b0909]/90 px-3 py-2 text-[10px] leading-relaxed text-[#b9ab94]">
                    {!diff4Req.unlocked
                      ? t(lang, 'diff4ReqHint')
                          .replace('{score}', String(diff4Req.summary.powerScore))
                          .replace('{meta}', String(diff4Req.summary.metaCount))
                      : t(lang, 'diff5ReqHint')
                          .replace('{score}', String(diff5Req.summary.powerScore))
                          .replace('{meta}', String(diff5Req.summary.metaCount))
                          .replace('{ward}', String(diff5Req.summary.wardTotal))
                          .replace('{gear}', String(diff5Req.summary.gearCount))}
                  </div>
                )}

                <button
                  type="button"
                  data-pad-default="true"
                  disabled={!selectedDiffReq.unlocked}
                  onMouseEnter={onUiHover}
                  onClick={() => {
                    if (!isDifficultyUnlocked(save, save.selectedDifficulty)) return;
                    onUiClick();
                    onStartRun();
                  }}
                  className="co-btn-gold w-full flex items-center justify-center gap-2 px-6 py-2.5 font-display text-xs md:text-sm font-bold tracking-[0.16em] uppercase whitespace-nowrap transition-all disabled:opacity-40"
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
        onClose={goBack}
        onUiClick={onUiClick}
        onUiHover={onUiHover}
        backLabel={getScreenBackLabel(previousScreen)}
      />
    );
  }

  // ==========================================================================
  // 4. SHOP SCREEN (Brogg's Forge: Bestiary Book + Hero Dialogue + Universal Arms + Artifacts + Rotating Stock)
  // ==========================================================================
  if (screen === 'shop') {
    const rotatingOffers = getRotatingShopOffers(save);
    const seed = save.shopRotationSeed || 1;
    const dwarfLine = getDwarfDialogue(save.selectedHero, lang, save.boss1Defeated);
    const equippedArtifactCount = (save.equippedArtifacts ?? []).length;
    const activeMerchantImg =
      !merchantCustomFailed && ASSET_SLOTS.images.shopCustomPortrait
        ? ASSET_SLOTS.images.shopCustomPortrait
        : ASSET_SLOTS.images.shopMerchantPortrait;

    const shopTabs: Array<{ id: typeof shopTab; label: string }> = [
      { id: 'gear', label: t(lang, 'shopGearTab') },
      { id: 'universal', label: t(lang, 'shopUniversalTab') },
      { id: 'artifacts', label: t(lang, 'shopArtifactsTab') },
      { id: 'stock', label: t(lang, 'shopStockTab') },
      { id: 'talents', label: t(lang, 'shopTalentsTab') },
    ];

    return (
      <div className="fixed inset-0 z-10 flex flex-col justify-between overflow-hidden bg-[#060506] p-5 md:p-8 text-[#ebe0cb]">
        {!merchantImgErr && (
          <img
            src={activeMerchantImg}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-15 blur-[3px]"
          />
        )}
        <ClairObscurAtmosphere subtle />

        <header className="relative z-10 mx-auto w-full max-w-[1200px]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <button
                data-pad-back="true"
                onMouseEnter={onUiHover}
                onClick={goBack}
                className="co-btn-ghost flex items-center gap-2 px-3.5 py-2 font-display text-xs tracking-[0.16em] uppercase transition-all whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-[#d4b67d]" />
                <span>{getScreenBackLabel(previousScreen)}</span>
              </button>
              <h2 className="co-title-gold font-display text-xl md:text-2xl font-bold tracking-[0.12em] uppercase">
                {t(lang, 'shopMerchantTitle')}
              </h2>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                data-pad-secondary="true"
                onMouseEnter={onUiHover}
                onClick={() => navigate('bestiary')}
                className="co-btn-ghost flex items-center gap-2 px-3.5 py-1.5 font-display text-xs tracking-[0.14em] uppercase text-[#e9cb8c] whitespace-nowrap shrink-0"
              >
                <BookOpen className="h-3.5 w-3.5 text-[#d4b67d]" />
                <span>{t(lang, 'shopBestiaryBtn')}</span>
              </button>
              <div className="font-mono-num text-sm font-semibold text-[#ecd08f]">{save.gold}g</div>
            </div>
          </div>
          <div className="co-rule mt-3.5 w-full opacity-65" />
        </header>

        <main className="relative z-10 mx-auto my-auto grid w-full max-w-[1200px] grid-cols-1 lg:grid-cols-12 gap-6 py-4 items-stretch max-h-[82vh]">
          {/* Left 2D Merchant Portrait + Interactive Bestiary Tome + Hero-Aware Dialogue */}
          <div className="co-panel lg:col-span-4 relative flex flex-col justify-between overflow-hidden min-h-[260px]">
            {!merchantImgErr ? (
              <img
                src={activeMerchantImg}
                alt={t(lang, 'shopMerchantTitle')}
                onError={() => {
                  if (!merchantCustomFailed && ASSET_SLOTS.images.shopCustomPortrait) {
                    setMerchantCustomFailed(true);
                  } else {
                    setMerchantImgErr(true);
                  }
                }}
                className="absolute inset-0 h-full w-full object-cover object-top"
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center bg-[#120e0c]">
                <Store className="h-14 w-14 text-[#d4b67d]/45" />
              </div>
            )}

            {/* Clickable Bestiary Tome on Forge Counter */}
            <div className="relative z-10 flex justify-end p-3.5">
              <button
                type="button"
                onMouseEnter={onUiHover}
                onClick={() => navigate('bestiary')}
                className="flex items-center gap-2 border border-[#c7ab76]/60 bg-[#0b0908]/92 px-3 py-2 text-left transition-all hover:border-[#f4d794]"
              >
                <BookOpen className="h-4 w-4 text-[#e3bf76]" />
                <div>
                  <div className="font-display text-[11px] font-bold tracking-wider uppercase text-[#f3e6cf]">
                    {t(lang, 'shopBestiaryBtn')}
                  </div>
                  <div className="text-[10px] text-[#a79983]">{t(lang, 'shopBestiarySub')}</div>
                </div>
              </button>
            </div>

            <div className="relative z-10 bg-gradient-to-t from-[#060506] via-[#060506]/90 to-transparent p-5 pt-14">
              <div className={`mb-1 font-display text-[10px] uppercase tracking-[0.24em] ${activeTheme.accent}`}>
                {t(lang, `hero_${save.selectedHero}`)}
              </div>
              <p className="font-sans-body text-sm italic leading-relaxed text-[#e8decb]">{dwarfLine}</p>
            </div>
          </div>

          {/* Right Wares & Upgrades */}
          <div
            data-ui-scroll
            className="co-panel lg:col-span-8 flex flex-col p-5 md:p-6 overflow-y-auto"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#c7ab76]/20 pb-3.5 mb-4">
              <div data-pad-tab-group="true" className="flex flex-wrap gap-1.5 text-xs">
                {shopTabs.map((st) => (
                  <button
                    key={st.id}
                    data-pad-tab-active={shopTab === st.id ? 'true' : 'false'}
                    onMouseEnter={onUiHover}
                    onClick={() => {
                      onUiClick();
                      setShopTab(st.id);
                    }}
                    className={`px-3 py-1.5 font-display text-[11px] tracking-[0.14em] uppercase whitespace-nowrap shrink-0 transition-all ${
                      shopTab === st.id ? 'co-btn-gold font-bold' : 'co-btn-ghost'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
              <div className="text-[11px] font-mono-num text-[#a69883]">
                {t(lang, 'mat_plague_bone')} {save.materials.plague_bone} ·{' '}
                {t(lang, 'mat_cursed_iron')} {save.materials.cursed_iron} ·{' '}
                {t(lang, 'mat_astral_dust')} {save.materials.astral_dust} ·{' '}
                {t(lang, 'mat_void_shard')} {save.materials.void_shard}
              </div>
            </div>

            {shopTab === 'gear' && (
              <div className="space-y-5">
                <div>
                  <div className="font-display text-xs uppercase tracking-[0.18em] text-[#d4b67d] mb-2.5">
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
                          className={`px-3.5 py-3 text-left text-xs ${
                            eq ? 'co-card co-card-active' : 'co-card'
                          }`}
                        >
                          <div className="flex justify-between font-display tracking-wide text-[#f3e6cf]">
                            <span>{lang === 'ru' ? rec.nameRu : rec.nameEn}</span>
                            <span className="font-mono-num text-[#e3bf76]">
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
                  <div className="font-display text-xs uppercase tracking-[0.18em] text-[#d4b67d] mb-2.5">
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
                          className="co-card px-3 py-2.5 text-left text-xs disabled:opacity-45"
                        >
                          <div className="font-display text-xs text-[#f3e6cf] truncate">{t(lang, `zone_${zId}`)}</div>
                          <div className="mt-1 font-mono-num text-[11px] text-[#e3bf76]">
                            Lv.{lvl}/5 · {lvl >= 5 ? 'MAX' : `${cost}g + ${lvl + 1}`}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Hero Relic Evolution Forge (Unlocks after Boss 1) */}
                <div className="border border-[#c7ab76]/28 bg-[#0b0909]/92 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-display text-xs uppercase tracking-[0.16em] text-[#ecd08f]">
                        {t(lang, 'heroRelicLevel')} · {t(lang, `hero_${save.selectedHero}`)} ({heroRelicLvl}/5)
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#9e917d]">
                        {save.boss1Defeated ? t(lang, 'constellationDesc') : t(lang, 'boss1ForgeLockHint')}
                      </div>
                    </div>
                    <button
                      onMouseEnter={onUiHover}
                      onClick={() => handleUpgradeHeroRelic(save.selectedHero)}
                      disabled={!save.boss1Defeated || !canUpgradeHeroRelic(save, save.selectedHero)}
                      className="co-btn-gold px-4 py-2 font-display text-xs font-bold tracking-wider uppercase disabled:opacity-40 transition-all whitespace-nowrap shrink-0"
                    >
                      {!save.boss1Defeated
                        ? 'LOCKED'
                        : heroRelicLvl >= 5
                        ? 'MAX'
                        : `${t(lang, 'upgradeRelic')} · ${getDoublingCost(100, heroRelicLvl)}g`}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {shopTab === 'universal' && (
              <div className="space-y-3">
                {UNIVERSAL_WEAPONS.map((uw) => {
                  const owned = save.craftedUniversalWeapons.includes(uw.id);
                  const eq = save.equippedUniversalWeapon === uw.id;
                  const canCraft = canCraftUniversalWeapon(save, uw.id);
                  const matStr = Object.entries(uw.materials)
                    .map(([mk, amt]) => `${t(lang, `mat_${mk}`)} ×${amt}`)
                    .join(' · ');

                  return (
                    <div
                      key={uw.id}
                      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 text-xs ${
                        eq ? 'co-card co-card-active' : 'co-card'
                      }`}
                    >
                      <div className="space-y-1 flex-1">
                        <div className="font-display text-sm tracking-wide text-[#f3e6cf]">
                          {lang === 'ru' ? uw.nameRu : uw.nameEn}
                        </div>
                        <p className="text-[12px] leading-relaxed text-[#bdb09c]">
                          {lang === 'ru' ? uw.descRu : uw.descEn}
                        </p>
                        {!owned && (
                          <div className="font-mono-num text-[11px] text-[#e3bf76]">
                            {uw.goldCost}g · {matStr}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onMouseEnter={onUiHover}
                          onClick={() => {
                            onUiClick();
                            setSelectedWeapon(uw.id);
                            onSetInspectWeapon(uw.id);
                            navigate('weapon_viewer');
                          }}
                          className="co-btn-ghost flex items-center gap-1 px-2.5 py-2 text-[11px] whitespace-nowrap"
                          title={t(lang, 'inspect3dBtn')}
                        >
                          <Eye className="h-3.5 w-3.5 text-[#d4b67d]" />
                          <span>3D</span>
                        </button>
                        <button
                          onMouseEnter={onUiHover}
                          onClick={() => handleCraftOrEquipUniversal(uw.id)}
                          disabled={!owned && !canCraft}
                          className={`px-4 py-2 font-display text-[11px] font-bold tracking-wider uppercase disabled:opacity-40 transition-all whitespace-nowrap ${
                            owned ? (eq ? 'co-btn-ghost text-[#e6be72]' : 'co-btn-gold') : 'co-btn-gold'
                          }`}
                        >
                          {owned
                            ? eq
                              ? t(lang, 'unequipBtn')
                              : t(lang, 'equipBtn')
                            : t(lang, 'craftBtn')}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {shopTab === 'artifacts' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs text-[#a79983]">
                  <span>{t(lang, 'artifactMaxHint')}</span>
                  <span className="font-mono-num font-semibold text-[#ecd08f]">{equippedArtifactCount} / 2</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {ARTIFACTS.map((art) => {
                    const unlocked = (save.unlockedArtifacts ?? []).includes(art.id);
                    const eq = (save.equippedArtifacts ?? []).includes(art.id);
                    return (
                      <button
                        key={art.id}
                        disabled={!unlocked}
                        onMouseEnter={onUiHover}
                        onClick={() => handleToggleArtifact(art.id)}
                        className={`p-4 text-left text-xs ${
                          !unlocked
                            ? 'co-card opacity-50 cursor-not-allowed'
                            : eq
                            ? 'co-card co-card-active'
                            : 'co-card'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-sm tracking-wide text-[#f3e6cf] flex items-center gap-1.5">
                            {!unlocked && <Lock className="h-3.5 w-3.5 text-[#7a6d5b]" />}
                            {lang === 'ru' ? art.nameRu : art.nameEn}
                          </span>
                          {unlocked && (
                            <span className="font-mono-num text-[11px] font-semibold text-[#e6be72]">
                              {eq ? t(lang, 'equipped') : t(lang, 'equipBtn')}
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 text-[12px] text-[#c7bba7]">
                          {unlocked
                            ? lang === 'ru'
                              ? art.descRu
                              : art.descEn
                            : lang === 'ru'
                            ? art.unlockHintRu
                            : art.unlockHintEn}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {shopTab === 'stock' && (
              <div className="space-y-3">
                <div className="text-xs italic text-[#9e917d]">{t(lang, 'stockRotationNote')}</div>
                <div className="space-y-2.5">
                  {rotatingOffers.map((offer) => {
                    const bought = (save.shopPurchasedIds ?? []).includes(`${offer.id}_${seed}`);
                    const canBuy = !bought && save.gold >= offer.goldCost;
                    return (
                      <div
                        key={offer.id}
                        className="co-card flex items-center justify-between gap-3 p-3.5 text-xs"
                      >
                        <div>
                          <div className="font-display text-sm tracking-wide text-[#f3e6cf]">
                            {lang === 'ru' ? offer.titleRu : offer.titleEn}
                          </div>
                          <div className="mt-0.5 text-[12px] text-[#9e917d]">
                            {lang === 'ru' ? offer.descRu : offer.descEn}
                          </div>
                        </div>
                        <button
                          disabled={!canBuy}
                          onMouseEnter={onUiHover}
                          onClick={() => handleBuyRotatingOffer(offer)}
                          className="co-btn-gold shrink-0 px-4 py-2 font-mono-num font-bold disabled:opacity-40 whitespace-nowrap"
                        >
                          {bought ? t(lang, 'stockSoldOut') : `${offer.goldCost}g`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {shopTab === 'talents' && (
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
                      className="co-card p-4 text-left disabled:opacity-45"
                    >
                      <div className="font-display text-xs tracking-wide text-[#f3e6cf]">
                        {lang === 'ru' ? m.labelRu : m.labelEn}
                      </div>
                      <div className="mt-1 text-[11px] text-[#9ec2a0] font-mono-num">{m.bonus}/lvl</div>
                      <div className="mt-2 text-xs font-mono-num font-semibold text-[#e3bf76]">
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
  // 5. LOAD GAME & SETTINGS SUBSCREENS (Clair Obscur Obsidian & Aged Gold)
  // ==========================================================================
  return (
    <div className="fixed inset-0 z-10 flex flex-col justify-between overflow-hidden bg-[#060506] p-5 md:p-8 text-[#ebe0cb]">
      <ClairObscurAtmosphere subtle />

      <header className="relative z-10 mx-auto w-full max-w-[960px]">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button
              data-pad-back="true"
              onMouseEnter={onUiHover}
              onClick={goBack}
              className="co-btn-ghost flex items-center gap-2 px-3.5 py-2 font-display text-xs tracking-[0.16em] uppercase transition-all whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#d4b67d]" />
              <span>{getScreenBackLabel(previousScreen)}</span>
            </button>
            <h2 className="co-title-gold font-display text-xl md:text-2xl font-bold tracking-[0.12em] uppercase">
              {screen === 'load_menu' ? t(lang, 'menuLoad') : t(lang, 'menuSettings')}
            </h2>
          </div>

          <Sliders className="h-4 w-4 text-[#d4b67d]" />
        </div>
        <div className="co-rule mt-3.5 w-full opacity-65" />
      </header>

      <main
        data-ui-scroll
        className="co-panel relative z-10 mx-auto my-auto w-full max-w-[960px] max-h-[80vh] overflow-y-auto p-6"
      >
        {screen === 'load_menu' ? (
          <div className="space-y-4">
            <div className="border border-[#c7ab76]/18 bg-[#0b0909]/85 px-3.5 py-2.5 text-xs leading-relaxed text-[#bfb29b]">
              {t(lang, 'saveInRunOnlyHint')}
            </div>
            {slotNotice && <div className="text-xs font-medium text-[#e3bf76]">{slotNotice}</div>}

            {/* Automatic Run-End Autosave Banner */}
            <div className="border border-[#c7ab76]/35 bg-[#0e0b09]/95 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 font-display text-sm tracking-wide text-[#ecd08f]">
                    <span>{t(lang, 'autosaveLabel')}</span>
                    {!autosaveMeta.empty && autosaveMeta.savedAt && (
                      <span className="font-mono-num text-[11px] text-[#9e917d]">
                        ·{' '}
                        {new Date(autosaveMeta.savedAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-[#9e917d]">
                    {autosaveMeta.empty ? (
                      t(lang, 'autosaveDesc')
                    ) : (
                      <span className="font-mono-num text-[#cfc7ba]">
                        {t(lang, `hero_${autosaveMeta.heroId}`)} · {t(lang, `zone_${autosaveMeta.zoneId}`)} ·{' '}
                        {t(lang, 'gold')}: {autosaveMeta.gold}g · {t(lang, 'slotMetaUpgrades')}:{' '}
                        {autosaveMeta.totalUpgrades}
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={autosaveMeta.empty}
                  onMouseEnter={onUiHover}
                  onClick={() => {
                    onUiClick();
                    if (onLoadAutosave) {
                      onLoadAutosave();
                      enterPrepHub();
                      return;
                    }
                    const loaded = loadAutosave();
                    if (loaded) {
                      onUpdateSave(() => loaded);
                      enterPrepHub();
                    }
                  }}
                  className="co-btn-gold flex items-center gap-1.5 px-4 py-2 font-display text-xs font-bold tracking-wider uppercase disabled:opacity-35 transition-all whitespace-nowrap shrink-0"
                >
                  <FolderDown className="h-3.5 w-3.5" />
                  <span>{t(lang, 'loadBtn')}</span>
                </button>
              </div>
            </div>

            {/* Manual Active-Run Save Slots 1-3 */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
              {slots.map((slot) => {
                const runMins =
                  slot.runTime !== undefined
                    ? `${String(Math.floor(slot.runTime / 60)).padStart(2, '0')}:${String(
                        Math.floor(slot.runTime % 60)
                      ).padStart(2, '0')}`
                    : null;
                return (
                  <div key={slot.slotId} className="co-card flex flex-col justify-between p-4">
                    <div>
                      <div className="flex items-center justify-between border-b border-[#c7ab76]/18 pb-2">
                        <span className="font-display text-sm tracking-wide text-[#f3e6cf]">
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
                        <div className="py-6 text-center text-xs italic text-[#8a7d6c]">
                          {t(lang, 'emptySlot')}
                        </div>
                      ) : (
                        <div className="mt-3 space-y-1.5 text-xs">
                          <div className="font-display tracking-wide text-[#e3bf76]">
                            {t(lang, `hero_${slot.heroId}`)} · {t(lang, `zone_${slot.zoneId}`)}
                          </div>
                          {slot.activeRun && (
                            <div className="font-mono-num text-[11px] font-semibold text-[#9fc29b]">
                              {t(lang, 'activeRunBadge')}
                              {runMins ? ` · ${runMins}` : ''}
                              {slot.runLevel ? ` · Lv.${slot.runLevel}` : ''}
                            </div>
                          )}
                          <div className="font-mono-num text-[#cfc7ba]">
                            {t(lang, 'gold')}: {slot.gold}g · {t(lang, 'slotMetaUpgrades')}:{' '}
                            {slot.totalUpgrades}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="mt-4 flex gap-2">
                      <button
                        disabled={slot.empty}
                        onMouseEnter={onUiHover}
                        onClick={() => {
                          if (slot.empty) return;
                          onUiClick();
                          if (slot.activeRun && onLoadActiveRunSlot) {
                            onLoadActiveRunSlot(slot.slotId);
                            return;
                          }
                          const loaded = loadFromSlot(slot.slotId);
                          if (loaded) {
                            onUpdateSave(() => loaded);
                            enterPrepHub();
                          }
                        }}
                        className="co-btn-gold flex-1 flex items-center justify-center gap-1.5 py-2 font-display text-xs font-bold tracking-wider uppercase disabled:opacity-35 transition-all"
                      >
                        <FolderDown className="h-3.5 w-3.5" />
                        <span>{t(lang, slot.activeRun ? 'resumeRunBtn' : 'loadBtn')}</span>
                      </button>

                      {!slot.empty && (
                        <button
                          onMouseEnter={onUiHover}
                          onClick={() => {
                            onUiClick();
                            deleteSaveSlot(slot.slotId);
                            setSlots(listSaveSlots());
                          }}
                          className="co-btn-ghost px-2.5 py-2 text-[#a89b87] hover:text-[#dfa0a6] transition-colors"
                          aria-label={t(lang, 'deleteBtn')}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <SettingsPanel
            save={save}
            onUpdateSave={onUpdateSave}
            onUiClick={onUiClick}
            onUiHover={onUiHover}
          />
        )}
      </main>
      <div />
    </div>
  );
};
