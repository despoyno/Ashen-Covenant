import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Gamepad2, Shield, Sparkles, Swords, Wrench, Sliders, Play } from 'lucide-react';
import type { HeroId, Language, SaveData } from '../core/types';
import { HERO_DEFINITIONS } from '../core/Stats';
import { t } from '../i18n/translations';
import { DIFFICULTIES, ZONES } from '../systems/ZoneManager';
import { tauriBridge } from '../systems/TauriBridge';
import {
  GEAR_RECIPES,
  canUpgradeHeroRelic,
  canUpgradeZoneRelic,
  getDoublingCost,
  getZoneRelicMaterial,
} from '../systems/CraftingSystem';

type HubTab = 'heroes' | 'zones' | 'craft' | 'shop' | 'settings';

interface HubViewProps {
  save: SaveData;
  onUpdateSave: (updater: (prev: SaveData) => SaveData) => void;
  onStartRun: () => void;
}

export const HubView: React.FC<HubViewProps> = ({ save, onUpdateSave, onStartRun }) => {
  const [tab, setTab] = useState<HubTab>('heroes');
  const [collapsed, setCollapsed] = useState(false);
  const [hapticStatus, setHapticStatus] = useState<string | null>(null);
  const lang: Language = save.language;

  const heroIds: HeroId[] = ['paladin', 'saint', 'astrologer'];
  const selectedHeroDef = HERO_DEFINITIONS[save.selectedHero];
  const heroRelicLvl = save.heroRelics[save.selectedHero] ?? 0;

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
    onUpdateSave((prev) => ({
      ...prev,
      gold: prev.gold - cost,
      heroRelics: { ...prev.heroRelics, [heroId]: lvl + 1 },
    }));
  };

  const handleCraftOrEquip = (recipeId: string) => {
    const owned = save.craftedGear.includes(recipeId);
    if (owned) {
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

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 md:p-6">
      {/* Top 3-Zone Bar: Title | Nav Links | Primary Action */}
      <header className="pointer-events-auto mx-auto flex w-full max-w-[1280px] items-center justify-between gap-6 rounded-xl border border-white/10 bg-[#0d0e14]/90 px-5 py-3">
        <div className="flex items-center gap-4 shrink-0">
          <span className="font-display text-lg md:text-xl font-bold tracking-wide text-[#f0e6d2] whitespace-nowrap">
            {t(lang, 'gameTitle')}
          </span>
          <span className="hidden lg:inline text-xs text-[#9c9488] whitespace-nowrap">
            {t(lang, `zone_${save.selectedZone}`)} · {t(lang, `diff_${save.selectedDifficulty}`)}
          </span>
        </div>

        <nav className="flex items-center gap-1 md:gap-4 overflow-x-auto">
          {(
            [
              { id: 'heroes', label: t(lang, 'tabHeroes'), icon: Swords },
              { id: 'zones', label: t(lang, 'tabZones'), icon: Shield },
              { id: 'craft', label: t(lang, 'tabCraft'), icon: Wrench },
              { id: 'shop', label: t(lang, 'tabShop'), icon: Sparkles },
              { id: 'settings', label: t(lang, 'tabSettings'), icon: Sliders },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => {
                setTab(id);
                setCollapsed(false);
              }}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs md:text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                tab === id
                  ? 'bg-[#c9953b]/20 text-[#f3c978] border border-[#c9953b]/40'
                  : 'text-[#a8a196] hover:text-[#f0e6d2]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-4 shrink-0">
          <div className="text-right text-xs md:text-sm whitespace-nowrap">
            <span className="text-[#9c9488]">{t(lang, 'gold')}: </span>
            <span className="font-mono-num font-semibold text-[#f3c978]">{save.gold}</span>
          </div>
          <button
            onClick={onStartRun}
            className="flex items-center gap-2 rounded-lg bg-[#c9953b] px-4 py-2 text-xs md:text-sm font-semibold text-[#0b0b0f] hover:bg-[#dba74b] transition-colors whitespace-nowrap shrink-0"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>{t(lang, 'startRun')}</span>
          </button>
        </div>
      </header>

      {/* Center 3D Viewport stays completely open and unobstructed! */}

      {/* Bottom Collapsible Control Dock */}
      <div className="pointer-events-auto mx-auto flex w-full max-w-[1060px] flex-col items-center">
        <div className="pointer-events-none mb-1.5 text-[11px] text-[#c7bfb2]/75">
          {t(lang, 'hubHeroClickHint')}
        </div>
        <button
          onClick={() => setCollapsed((v) => !v)}
          className="mb-1.5 flex items-center gap-1.5 rounded-t-lg border border-b-0 border-white/10 bg-[#0d0e14]/90 px-4 py-1 text-xs font-medium text-[#b5ada0] hover:text-[#f0e6d2] transition-colors"
        >
          {collapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          <span>{collapsed ? t(lang, `tab${tab.charAt(0).toUpperCase() + tab.slice(1)}`) : (lang === 'ru' ? 'Скрыть панель' : 'Collapse Dock')}</span>
        </button>

        {!collapsed && (
          <div className="w-full rounded-xl border border-white/10 bg-[#0d0e14]/92 p-4 md:p-5">
            {tab === 'heroes' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
                <div className="flex gap-2">
                  {heroIds.map((hId) => {
                    const active = save.selectedHero === hId;
                    return (
                      <button
                        key={hId}
                        onClick={() => onUpdateSave((p) => ({ ...p, selectedHero: hId }))}
                        className={`flex-1 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                          active
                            ? 'border-[#c9953b] bg-[#c9953b]/15 text-[#f7eedc]'
                            : 'border-white/10 bg-white/[0.03] text-[#a39b8e] hover:border-white/25'
                        }`}
                      >
                        <div className="font-display text-sm font-bold">{t(lang, `hero_${hId}`)}</div>
                        <div className="mt-0.5 text-[11px] text-[#9c9488] truncate">
                          {t(lang, `hero_${hId}_weapon`)}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="text-xs text-[#cfc7ba] leading-relaxed">
                  <div className="font-semibold text-[#f3c978] mb-1">
                    {t(lang, `hero_${save.selectedHero}`)} · {t(lang, `hero_${save.selectedHero}_ult`)}
                  </div>
                  <p className="text-[#a8a095] line-clamp-2">{t(lang, `hero_${save.selectedHero}_lore`)}</p>
                  <div className="mt-1.5 font-mono-num text-[11px] text-[#9c9488]">
                    HP {selectedHeroDef.baseStats.maxHp} · SPD {selectedHeroDef.baseStats.moveSpeed} · ARM{' '}
                    {selectedHeroDef.baseStats.armor} · CRIT {Math.round(selectedHeroDef.baseStats.critChance * 100)}%
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    onClick={() =>
                      onUpdateSave((p) => ({
                        ...p,
                        selectedSkin: p.selectedSkin === 'default' ? 'halloween' : 'default',
                      }))
                    }
                    className="rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2 text-xs font-medium text-[#e5ddd0] hover:bg-white/[0.08]"
                  >
                    {save.selectedSkin === 'default' ? t(lang, 'skinDefault') : t(lang, 'skinHalloween')}
                  </button>
                  <button
                    onClick={() => handleUpgradeHeroRelic(save.selectedHero)}
                    disabled={!canUpgradeHeroRelic(save, save.selectedHero)}
                    className="rounded-lg border border-[#c9953b]/50 bg-[#c9953b]/15 px-3 py-2 text-xs font-medium text-[#f3c978] disabled:opacity-40"
                  >
                    {t(lang, 'heroRelicLevel')} {heroRelicLvl}/5 ·{' '}
                    {heroRelicLvl >= 5 ? 'MAX' : `${getDoublingCost(100, heroRelicLvl)}g`}
                  </button>
                </div>
              </div>
            )}

            {tab === 'zones' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                  {ZONES.map((z) => {
                    const active = save.selectedZone === z.id;
                    const relicLvl = save.zoneRelics[z.id] ?? 0;
                    return (
                      <button
                        key={z.id}
                        onClick={() => onUpdateSave((p) => ({ ...p, selectedZone: z.id }))}
                        className={`rounded-lg border p-2.5 text-left transition-colors ${
                          active
                            ? 'border-[#c9953b] bg-[#c9953b]/15'
                            : 'border-white/10 bg-white/[0.02] hover:border-white/25'
                        }`}
                      >
                        <div className="text-xs font-semibold text-[#f0e6d2] truncate">
                          {z.id}. {t(lang, z.key)}
                        </div>
                        <div className="mt-1 text-[11px] text-[#9c9488] font-mono-num">
                          {z.id > 1 ? `Ward Lv.${relicLvl}/5` : 'Safe Zone'}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <p className="text-xs text-[#a8a095] max-w-xl">
                    {t(lang, `zone_${save.selectedZone}_desc`)}
                  </p>
                  <div className="flex items-center gap-1.5">
                    {DIFFICULTIES.map((d) => (
                      <button
                        key={d.level}
                        onClick={() => onUpdateSave((p) => ({ ...p, selectedDifficulty: d.level }))}
                        className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                          save.selectedDifficulty === d.level
                            ? 'bg-[#c9953b] text-[#0b0b0f] font-semibold'
                            : 'bg-white/[0.05] text-[#b3aba0] hover:bg-white/[0.1]'
                        }`}
                      >
                        {t(lang, d.key)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'craft' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <div className="text-xs font-semibold text-[#f3c978] mb-2">
                    {t(lang, 'craftZoneProt')} · {t(lang, 'materialsTitle')}:{' '}
                    <span className="font-mono-num text-[#d8d0c3]">
                      {t(lang, 'mat_plague_bone')} {save.materials.plague_bone} ·{' '}
                      {t(lang, 'mat_cursed_iron')} {save.materials.cursed_iron} ·{' '}
                      {t(lang, 'mat_astral_dust')} {save.materials.astral_dust} ·{' '}
                      {t(lang, 'mat_void_shard')} {save.materials.void_shard}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {[2, 3, 4, 5].map((zId) => {
                      const lvl = save.zoneRelics[zId] ?? 0;
                      const cost = getDoublingCost(80, lvl);
                      const canBuy = canUpgradeZoneRelic(save, zId);
                      return (
                        <button
                          key={zId}
                          onClick={() => handleUpgradeZoneRelic(zId)}
                          disabled={!canBuy}
                          className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-left text-xs hover:border-[#c9953b]/50 disabled:opacity-45"
                        >
                          <div className="font-medium text-[#f0e6d2] truncate">{t(lang, `zone_${zId}`)}</div>
                          <div className="font-mono-num text-[11px] text-[#f3c978]">
                            Lv.{lvl}/5 · {lvl >= 5 ? 'MAX' : `${cost}g + ${lvl + 1} mat`}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-[#f3c978] mb-2">{t(lang, 'craftGear')}</div>
                  <div className="grid grid-cols-2 gap-2">
                    {GEAR_RECIPES.map((rec) => {
                      const owned = save.craftedGear.includes(rec.id);
                      const eq = save.equippedGear.includes(rec.id);
                      return (
                        <button
                          key={rec.id}
                          onClick={() => handleCraftOrEquip(rec.id)}
                          className={`rounded-lg border px-3 py-2 text-left text-xs ${
                            eq
                              ? 'border-[#c9953b] bg-[#c9953b]/15'
                              : 'border-white/10 bg-white/[0.03] hover:border-white/25'
                          }`}
                        >
                          <div className="flex justify-between font-medium text-[#f0e6d2]">
                            <span>{lang === 'ru' ? rec.nameRu : rec.nameEn}</span>
                            <span className="text-[#f3c978]">
                              {owned ? (eq ? t(lang, 'equipped') : t(lang, 'equipBtn')) : `${rec.goldCost}g`}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#9c9488] truncate">
                            {lang === 'ru' ? rec.descRu : rec.descEn}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {tab === 'shop' && (
              <div>
                <div className="text-xs font-semibold text-[#f3c978] mb-2">{t(lang, 'metaShopTitle')}</div>
                <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
                  {metaKeys.map((m) => {
                    const lvl = save.metaUpgrades[m.key];
                    const cost = getDoublingCost(50, lvl);
                    return (
                      <button
                        key={m.key}
                        onClick={() => handleBuyMeta(m.key)}
                        disabled={lvl >= 5 || save.gold < cost}
                        className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5 text-left hover:border-[#c9953b]/50 disabled:opacity-45"
                      >
                        <div className="text-xs font-medium text-[#f0e6d2]">
                          {lang === 'ru' ? m.labelRu : m.labelEn}
                        </div>
                        <div className="text-[11px] text-[#8ee3a6] font-mono-num">{m.bonus}/lvl</div>
                        <div className="mt-1 text-[11px] font-mono-num text-[#f3c978]">
                          Lv.{lvl}/5 · {lvl >= 5 ? 'MAX' : `${cost}g`}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === 'settings' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3 text-xs">
                  <button
                    onClick={() =>
                      onUpdateSave((p) => ({ ...p, language: p.language === 'ru' ? 'en' : 'ru' }))
                    }
                    className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2.5 text-left hover:border-white/25 transition-colors"
                  >
                    <div className="text-[#9c9488]">{t(lang, 'settingLanguage')}</div>
                    <div className="mt-0.5 font-semibold text-[#f0e6d2]">
                      {save.language === 'ru' ? 'Русский (RU)' : 'English (EN)'}
                    </div>
                  </button>

                  <button
                    onClick={() => onUpdateSave((p) => ({ ...p, invulnerable: !p.invulnerable }))}
                    className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
                      save.invulnerable
                        ? 'border-[#52e38c]/50 bg-[#52e38c]/10'
                        : 'border-white/10 bg-white/[0.03] hover:border-white/25'
                    }`}
                  >
                    <div className="text-[#9c9488]">{t(lang, 'settingInvuln')}</div>
                    <div className="mt-0.5 font-semibold text-[#f0e6d2]">
                      {save.invulnerable ? t(lang, 'invulnOn') : t(lang, 'invulnOff')}
                    </div>
                  </button>

                  <button
                    onClick={() =>
                      onUpdateSave((p) => ({ ...p, ultCutsceneEnabled: !p.ultCutsceneEnabled }))
                    }
                    className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2.5 text-left hover:border-white/25 transition-colors"
                  >
                    <div className="text-[#9c9488]">{t(lang, 'settingCutscene')}</div>
                    <div className="mt-0.5 font-semibold text-[#f0e6d2]">
                      {save.ultCutsceneEnabled ? 'ON' : 'OFF'}
                    </div>
                  </button>

                  <button
                    onClick={() =>
                      onUpdateSave((p) => ({
                        ...p,
                        halloweenOverride:
                          p.halloweenOverride === 'auto'
                            ? 'on'
                            : p.halloweenOverride === 'on'
                            ? 'off'
                            : 'auto',
                      }))
                    }
                    className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2.5 text-left hover:border-white/25 transition-colors"
                  >
                    <div className="text-[#9c9488]">{t(lang, 'settingHalloween')}</div>
                    <div className="mt-0.5 font-semibold text-[#f0e6d2]">
                      {save.halloweenOverride === 'auto'
                        ? t(lang, 'halloweenAuto')
                        : save.halloweenOverride === 'on'
                        ? t(lang, 'halloweenOn')
                        : t(lang, 'halloweenOff')}
                    </div>
                  </button>

                  <button
                    onClick={() =>
                      onUpdateSave((p) => ({
                        ...p,
                        fpsLimit:
                          p.fpsLimit === 240 ? 0 : p.fpsLimit === 0 ? 60 : p.fpsLimit === 60 ? 120 : 240,
                      }))
                    }
                    className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2.5 text-left hover:border-white/25 transition-colors"
                  >
                    <div className="text-[#9c9488]">{t(lang, 'fpsLimitSetting')}</div>
                    <div className="mt-0.5 font-mono-num font-semibold text-[#8be8ff]">
                      {save.fpsLimit === 0 ? t(lang, 'fpsUncapped') : `${save.fpsLimit} FPS`}
                    </div>
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
                  <button
                    onClick={async () => {
                      const res = await tauriBridge.testHapticsDiagnostic();
                      setHapticStatus(res);
                    }}
                    className="flex items-center gap-2 rounded-lg border border-[#c9953b]/40 bg-[#c9953b]/15 px-3 py-2 font-medium text-[#f3c978] hover:bg-[#c9953b]/25 transition-colors"
                  >
                    <Gamepad2 className="h-3.5 w-3.5" />
                    <span>{t(lang, 'testHapticsBtn')}</span>
                  </button>
                  {hapticStatus && (
                    <span className="font-mono-num text-[11px] text-[#8be8ff]">{hapticStatus}</span>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
