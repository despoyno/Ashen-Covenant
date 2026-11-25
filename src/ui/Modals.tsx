import React, { useEffect, useRef, useState } from 'react';
import { Save, Shield, Sliders, Swords, Trash2 } from 'lucide-react';
import type {
  HudSnapshot,
  Language,
  PassiveId,
  SaveData,
  SaveSlotMeta,
  SecondaryWeaponId,
  UpgradeChoice,
} from '../core/types';
import { deleteSaveSlot, listSaveSlots, saveToSlot } from '../core/SaveManager';
import { t } from '../i18n/translations';
import { SECONDARY_WEAPONS } from '../systems/UpgradeSystem';

interface ModalsProps {
  snap: HudSnapshot;
  save: SaveData;
  lang: Language;
  onUpdateSave: (updater: (prev: SaveData) => SaveData) => void;
  onSelectDraft: (choice: UpgradeChoice) => void;
  onClaimChest: () => void;
  onClaimStoryRelic: () => void;
  onResume: () => void;
  onAbandon: () => void;
  onRestart: () => void;
  onJumpWave: (sec: number) => void;
  onRotatePauseCamera: (deltaRad: number) => void;
  onUiClick: () => void;
}

type PauseTab = 'specs' | 'loadout' | 'save' | 'settings';

type InspectTarget =
  | { kind: 'primary' }
  | { kind: 'secondary'; id: SecondaryWeaponId; level: number; evolved: boolean }
  | { kind: 'passive'; id: PassiveId; level: number };

function getWeaponScalingNote(lang: Language, kind: 'primary' | SecondaryWeaponId, level: number): string {
  const ru = lang === 'ru';
  if (kind === 'primary') {
    return ru
      ? `Ур.${level}: урон x${(1 + (level - 1) * 0.2).toFixed(2)}, радиус/количество снарядов растут каждые 2 уровня. На 9–10 ур. (с реликвией) — +35% к скорости/силе.`
      : `Lv.${level}: dmg x${(1 + (level - 1) * 0.2).toFixed(2)}, AoE/count scales every 2 levels. Lv.9–10 relic grants +35% surge.`;
  }
  const mapRu: Record<SecondaryWeaponId, string> = {
    shurikens: `${2 + Math.floor(level / 2)} сюрикена в веере, пробитие 2+ цел., урон +18%/ур.`,
    aegis: `До ${1 + Math.floor(level / 3)} барьерных щитов. Авто-заряд каждые 9с, откат -5%/ур.`,
    holy_flask: `Зона святого огня радиусом ${(2.2 + level * 0.18).toFixed(1)}м, урон горения +20%/ур.`,
    death_scythe: `${1 + Math.floor(level / 2)} вращающихся кос, скорость вращения и урон +18%/ур.`,
    storm_orb: `Молния бьёт ${1 + Math.floor(level / 2)} элитных целей с перескоком, +20% урон/ур.`,
    toxic_needles: `${2 + Math.floor(level / 2)} ядовитых игл в самого прочного врага, +22% крит-синергии.`,
    caltrops: `Шипы за спиной: замедляют врагов на 35% и вызывают кровотечение на ${(3 + level * 0.4).toFixed(1)}с.`,
    orbital_tome: `${1 + Math.floor(level / 2)} сфер уничтожают вражеские снаряды и бьют вблизи.`,
  };
  const mapEn: Record<SecondaryWeaponId, string> = {
    shurikens: `${2 + Math.floor(level / 2)} fan stars, pierce 2+, damage +18%/lv.`,
    aegis: `Up to ${1 + Math.floor(level / 3)} barrier shields absorbing lethal hits. Recharges every 9s.`,
    holy_flask: `Holy fire zone radius ${(2.2 + level * 0.18).toFixed(1)}m, DoT +20%/lv.`,
    death_scythe: `${1 + Math.floor(level / 2)} orbiting scythes around hero, spin & damage +18%/lv.`,
    storm_orb: `Chain lightning striking ${1 + Math.floor(level / 2)} priority foes, +20% dmg/lv.`,
    toxic_needles: `${2 + Math.floor(level / 2)} barbed needles targeting toughest foe.`,
    caltrops: `Spiked traps behind hero slowing foes by 35% and bleeding for ${(3 + level * 0.4).toFixed(1)}s.`,
    orbital_tome: `${1 + Math.floor(level / 2)} arcane spheres erasing enemy bullets.`,
  };
  return ru ? mapRu[kind] : mapEn[kind];
}

function getPassiveScalingNote(lang: Language, id: PassiveId, level: number): string {
  const ru = lang === 'ru';
  const mapRu: Record<PassiveId, string> = {
    cooldown: `Откат всех орудий: -${level * 7}%`,
    projectile_speed: `Скорость полёта снарядов: +${level * 12}%`,
    damage: `Весь наносимый урон: +${level * 12}%`,
    duration: `Время действия зон и орбит: +${level * 14}%`,
    max_hp: `Максимальное здоровье: +${level * 25} HP`,
    regen: `Пассивная регенерация: +${(level * 1.2).toFixed(1)} HP/с`,
    false_life: `Дополнительных воскрешений: +${level}`,
    extra_count: `Дополнительные снаряды/сферы/заряды: +${level}`,
    move_speed: `Скорость передвижения: +${level * 8}%`,
    crit_chance: `Шанс критического удара: +${level * 5}%`,
    magnet: `Радиус притяжения кристаллов: +${(level * 1.1).toFixed(1)}м`,
  };
  const mapEn: Record<PassiveId, string> = {
    cooldown: `All weapon cooldowns: -${level * 7}%`,
    projectile_speed: `Projectile velocity: +${level * 12}%`,
    damage: `All weapon damage: +${level * 12}%`,
    duration: `Zone & orbit duration: +${level * 14}%`,
    max_hp: `Maximum HP: +${level * 25}`,
    regen: `HP Regeneration: +${(level * 1.2).toFixed(1)} HP/s`,
    false_life: `Extra revives on lethal hit: +${level}`,
    extra_count: `Extra projectiles / orbs / charges: +${level}`,
    move_speed: `Movement speed: +${level * 8}%`,
    crit_chance: `Critical strike chance: +${level * 5}%`,
    magnet: `Crystal magnet radius: +${(level * 1.1).toFixed(1)}m`,
  };
  return ru ? mapRu[id] : mapEn[id];
}

export const Modals: React.FC<ModalsProps> = ({
  snap,
  save,
  lang,
  onUpdateSave,
  onSelectDraft,
  onClaimChest,
  onClaimStoryRelic,
  onResume,
  onAbandon,
  onRestart,
  onJumpWave,
  onRotatePauseCamera,
  onUiClick,
}) => {
  const [pauseTab, setPauseTab] = useState<PauseTab>('specs');
  const [inspect, setInspect] = useState<InspectTarget>({ kind: 'primary' });
  const [slots, setSlots] = useState<SaveSlotMeta[]>(() => listSaveSlots());
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const pauseDragRef = useRef<{ active: boolean; lastX: number }>({ active: false, lastX: 0 });

  useEffect(() => {
    if (snap.phase === 'PAUSED') {
      setSlots(listSaveSlots());
      setSaveToast(null);
    }
  }, [snap.phase]);

  if (snap.phase === 'LEVEL_UP') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
        <div className="w-full max-w-3xl rounded-xl border border-[#c9953b]/40 bg-[#101118] p-6">
          <h2 className="font-display text-xl font-bold text-[#f3c978] text-center">
            {t(lang, 'chooseUpgrade')} · {t(lang, 'level')} {snap.runLevel}
          </h2>
          <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
            {snap.draftChoices.map((ch) => {
              const titleKey =
                ch.kind === 'primary'
                  ? `${ch.id}_weapon`
                  : ch.kind === 'secondary'
                  ? `wpn_${ch.id}`
                  : `pas_${ch.id}`;
              const descKey =
                ch.kind === 'primary'
                  ? `${ch.id}_ult`
                  : ch.kind === 'secondary'
                  ? `wpn_${ch.id}_desc`
                  : `pas_${ch.id}_desc`;

              return (
                <button
                  key={`${ch.kind}_${ch.id}`}
                  onClick={() => onSelectDraft(ch)}
                  className="flex flex-col justify-between rounded-lg border border-white/12 bg-white/[0.04] p-4 text-left hover:border-[#c9953b] hover:bg-[#c9953b]/10 transition-colors"
                >
                  <div>
                    <div className="text-[11px] font-mono-num text-[#9c9488]">
                      {ch.kind.toUpperCase()} · Lv.{ch.nextLevel}/{ch.maxLevel}
                    </div>
                    <div className="mt-1 font-display text-base font-bold text-[#f5ecdc]">
                      {t(lang, titleKey)}
                    </div>
                    <p className="mt-2 text-xs text-[#aba396] leading-relaxed">{t(lang, descKey)}</p>
                  </div>
                  <div className="mt-4 text-xs font-semibold text-[#f3c978]">
                    {ch.nextLevel === 1 ? '+ Unlock' : `+ Level ${ch.nextLevel}`}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (snap.phase === 'CHEST' && snap.chestReward) {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
        <div className="w-full max-w-md rounded-xl border border-[#c9953b]/50 bg-[#101118] p-6 text-center">
          <h2 className="font-display text-xl font-bold text-[#f3c978]">{t(lang, 'chestOpened')}</h2>
          <div className="mt-4 space-y-2 text-sm text-[#e5ddd0]">
            <div className="font-mono-num text-[#f3c978]">
              +{snap.chestReward.gold} {t(lang, 'gold')}
            </div>
            {snap.chestReward.materials.map((m) => (
              <div key={m.id} className="font-mono-num text-xs text-[#9ec7f0]">
                +{m.amount} {t(lang, `mat_${m.id}`)}
              </div>
            ))}
            {snap.chestReward.evolvedWeapons.map((ew) => (
              <div
                key={ew}
                className="mt-2 rounded border border-[#f3c978]/40 bg-[#f3c978]/10 px-3 py-1.5 text-xs font-bold text-[#ffd77a]"
              >
                {t(lang, 'evolutionUnlocked')}:{' '}
                {t(lang, ew.startsWith('hero_') ? `${ew}_weapon` : `wpn_${ew}`)}
              </div>
            ))}
          </div>
          <button
            onClick={onClaimChest}
            className="mt-6 w-full rounded-lg bg-[#c9953b] py-2.5 text-sm font-semibold text-[#0b0b0f] hover:bg-[#dba74b]"
          >
            {t(lang, 'claim')}
          </button>
        </div>
      </div>
    );
  }

  if (snap.storyLoreKey) {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/80 p-4">
        <div className="w-full max-w-lg rounded-xl border border-[#b8a4cc]/45 bg-[#110f16] p-6 text-center">
          <h2 className="font-display text-xl font-bold text-[#d8cbe6]">{t(lang, 'storyTitle')}</h2>
          <p className="mt-4 text-sm leading-relaxed text-[#d9d2e2]">{t(lang, snap.storyLoreKey)}</p>
          <button
            onClick={onClaimStoryRelic}
            className="mt-6 w-full rounded-lg bg-[#b88c46] py-2.5 text-sm font-semibold text-[#0b0b0f] hover:bg-[#cfa35c] transition-colors"
          >
            {t(lang, 'storyAccept')}
          </button>
        </div>
      </div>
    );
  }

  if (snap.phase === 'PAUSED') {
    const st = snap.pauseStats;
    const statsRows: Array<{ label: string; value: string; accent?: string }> = [
      { label: t(lang, 'stat_maxHp'), value: `${snap.hp} / ${st.maxHp}` },
      { label: t(lang, 'stat_moveSpeed'), value: `${st.moveSpeed.toFixed(1)} m/s` },
      { label: t(lang, 'stat_armor'), value: `${st.armor}` },
      { label: t(lang, 'stat_damage'), value: `x${st.damageMult.toFixed(2)}`, accent: 'text-[#d9b26a]' },
      { label: t(lang, 'stat_cooldown'), value: `${Math.round(st.cooldownMult * 100)}%` },
      { label: t(lang, 'stat_projSpeed'), value: `x${st.projectileSpeedMult.toFixed(2)}` },
      { label: t(lang, 'stat_duration'), value: `x${st.durationMult.toFixed(2)}` },
      { label: t(lang, 'stat_critChance'), value: `${Math.round(st.critChance * 100)}%`, accent: 'text-[#d69878]' },
      { label: t(lang, 'stat_critMult'), value: `x${st.critMult.toFixed(2)}` },
      { label: t(lang, 'stat_pickupRadius'), value: `${st.pickupRadius.toFixed(1)} m` },
      { label: t(lang, 'stat_regen'), value: `${st.regenPerSec.toFixed(1)}/s`, accent: 'text-[#9ab89c]' },
      { label: t(lang, 'stat_extraCount'), value: `+${st.extraCount}`, accent: 'text-[#9cb5c4]' },
    ];

    let detailTitle = '';
    let detailBadge = '';
    let detailDesc = '';
    let detailScaling = '';
    let detailSynergy = '';

    if (inspect.kind === 'primary') {
      detailTitle = t(lang, `hero_${snap.heroId}_weapon`);
      detailBadge = `Lv.${snap.primaryWeaponLevel}${snap.primaryEvolved ? ' ★ ' + t(lang, 'evolutionUnlocked') : ''}`;
      detailDesc = t(lang, `hero_${snap.heroId}_weapon_desc`);
      detailScaling = getWeaponScalingNote(lang, 'primary', snap.primaryWeaponLevel);
      detailSynergy =
        lang === 'ru'
          ? 'Реликвия героя (ур. 1+ из Бастиона или Магазина) + сундук при ур. 8+'
          : 'Hero Relic Lv.1+ (Zone 4 Altar or Shop) + Chest at Lv.8+';
    } else if (inspect.kind === 'secondary') {
      const meta = SECONDARY_WEAPONS.find((m) => m.id === inspect.id);
      detailTitle = t(lang, `wpn_${inspect.id}`);
      detailBadge = `Lv.${inspect.level}/8${inspect.evolved ? ' ★ ' + t(lang, 'evolutionUnlocked') : ''}`;
      detailDesc = t(lang, `wpn_${inspect.id}_desc`);
      detailScaling = getWeaponScalingNote(lang, inspect.id, inspect.level);
      detailSynergy = meta
        ? `${t(lang, `wpn_${inspect.id}`)} (Lv.8) + ${t(lang, `pas_${meta.pairedPassive}`)}`
        : '';
    } else {
      const pairedWpn = SECONDARY_WEAPONS.find((m) => m.pairedPassive === inspect.id);
      detailTitle = t(lang, `pas_${inspect.id}`);
      detailBadge = `Lv.${inspect.level}`;
      detailDesc = t(lang, `pas_${inspect.id}_desc`);
      detailScaling = getPassiveScalingNote(lang, inspect.id, inspect.level);
      detailSynergy = pairedWpn
        ? `${t(lang, `wpn_${pairedWpn.id}`)} (Lv.8) + ${t(lang, `pas_${inspect.id}`)}`
        : lang === 'ru'
        ? 'Усиливает общие параметры билда'
        : 'Boosts global hero stats';
    }

    const navTabs: Array<{ id: PauseTab; label: string; icon: React.ReactNode }> = [
      { id: 'specs', label: t(lang, 'charTabAttributes'), icon: <Shield className="h-4 w-4" /> },
      { id: 'loadout', label: t(lang, 'pauseLoadout'), icon: <Swords className="h-4 w-4" /> },
      { id: 'save', label: t(lang, 'menuSave'), icon: <Save className="h-4 w-4" /> },
      { id: 'settings', label: t(lang, 'menuSettings'), icon: <Sliders className="h-4 w-4" /> },
    ];

    return (
      <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-between p-4 md:p-8">
        {/* LEFT COLUMN: Genshin-style Vertical Navigation & Actions */}
        <aside className="pointer-events-auto flex w-full max-w-[270px] flex-col justify-between self-stretch py-2">
          <div className="space-y-4">
            <div className="border-b border-white/12 pb-3">
              <div className="text-[11px] uppercase tracking-[0.18em] text-[#9c9488]">
                {t(lang, 'pauseTitle')} · {t(lang, `zone_${snap.zoneId}`)}
              </div>
              <h2 className="mt-1 font-display text-2xl font-bold text-[#f3ead8]">
                {t(lang, `hero_${snap.heroId}`)}
              </h2>
              <div className="mt-0.5 font-mono-num text-xs text-[#d9b26a]">
                {t(lang, 'level')} {snap.runLevel} · {t(lang, `diff_${snap.difficulty}`)}
              </div>
            </div>

            <nav className="space-y-1.5">
              {navTabs.map((tab) => {
                const active = pauseTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => {
                      onUiClick();
                      setPauseTab(tab.id);
                    }}
                    className={`w-full flex items-center gap-3 rounded-lg border px-4 py-2.5 text-left text-sm font-medium transition-colors ${
                      active
                        ? 'border-[#c89d54]/65 bg-[#c89d54]/18 text-[#f5ecda]'
                        : 'border-white/8 bg-[#0b0d14]/82 text-[#b8b0a3] hover:border-white/25 hover:text-[#ebe3d3]'
                    }`}
                  >
                    <span className={active ? 'text-[#e5be74]' : 'text-[#8e8679]'}>{tab.icon}</span>
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="space-y-2 pt-4">
            <button
              onClick={onResume}
              className="w-full rounded-lg bg-[#c89d54] py-3 text-sm font-semibold text-[#0b0b0f] hover:bg-[#dab168] transition-colors"
            >
              {t(lang, 'resume')}
            </button>

            {snap.showDebugControls && (
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  onClick={() => onJumpWave(180)}
                  className="rounded border border-white/15 bg-[#0e1018]/90 py-1.5 text-xs font-mono-num text-[#cfc7ba] hover:bg-white/[0.1]"
                >
                  03:00
                </button>
                <button
                  onClick={() => onJumpWave(360)}
                  className="rounded border border-white/15 bg-[#0e1018]/90 py-1.5 text-xs font-mono-num text-[#cfc7ba] hover:bg-white/[0.1]"
                >
                  06:00
                </button>
                <button
                  onClick={() => onJumpWave(600)}
                  className="rounded border border-[#d98032]/40 bg-[#d98032]/15 py-1.5 text-xs font-mono-num text-[#ffb066] hover:bg-[#d98032]/25"
                >
                  10:00
                </button>
              </div>
            )}

            <button
              onClick={onAbandon}
              className="w-full rounded-lg border border-white/15 bg-[#0e1018]/90 py-2.5 text-xs font-medium text-[#d6cec2] hover:border-white/30 hover:bg-[#171a26] transition-colors"
            >
              {t(lang, 'abandonRun')}
            </button>
          </div>
        </aside>

        {/* CENTER TRANSPARENT STAGE: Hero stands in Idle in pure Astral Space, draggable to rotate */}
        <div
          className="pointer-events-auto hidden lg:block flex-1 self-stretch cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => {
            pauseDragRef.current = { active: true, lastX: e.clientX };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!pauseDragRef.current.active) return;
            const dx = e.clientX - pauseDragRef.current.lastX;
            pauseDragRef.current.lastX = e.clientX;
            onRotatePauseCamera(-dx * 0.011);
          }}
          onPointerUp={(e) => {
            pauseDragRef.current.active = false;
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
          }}
        />

        {/* RIGHT COLUMN: Selected Genshin Pause Tab Content */}
        <section
          data-ui-scroll
          className="pointer-events-auto w-full lg:w-[400px] max-h-[86vh] overflow-y-auto rounded-xl border border-white/12 bg-[#0d1018]/92 p-5 shadow-2xl space-y-4"
        >
          {pauseTab === 'specs' && (
            <>
              <div className="border-b border-white/10 pb-2.5">
                <div className="text-[11px] uppercase tracking-wider text-[#9c9488]">
                  {t(lang, `hero_${snap.heroId}_title`)}
                </div>
                <h3 className="font-display text-lg font-bold text-[#f0e6d2]">
                  {t(lang, 'pauseSpecs')}
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                {statsRows.map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between rounded-lg border border-white/8 bg-white/[0.03] px-3 py-2"
                  >
                    <span className="text-[11px] text-[#9c9488] truncate pr-1">{row.label}</span>
                    <span className={`font-mono-num font-semibold ${row.accent ?? 'text-[#f0e6d2]'}`}>
                      {row.value}
                    </span>
                  </div>
                ))}
              </div>

              <div className="rounded-lg border border-white/8 bg-white/[0.02] p-3 text-xs leading-relaxed text-[#cfc7ba]">
                {t(lang, `hero_${snap.heroId}_lore`)}
              </div>
            </>
          )}

          {pauseTab === 'loadout' && (
            <>
              <div className="border-b border-white/10 pb-2.5">
                <h3 className="font-display text-lg font-bold text-[#f0e6d2]">
                  {t(lang, 'pauseLoadout')}
                </h3>
                <p className="mt-1 text-[11px] text-[#d9b26a]">{t(lang, 'pauseReadOnlyHint')}</p>
              </div>

              <div className="space-y-1.5">
                <button
                  onClick={() => {
                    onUiClick();
                    setInspect({ kind: 'primary' });
                  }}
                  className={`w-full flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                    inspect.kind === 'primary'
                      ? 'border-[#c89d54] bg-[#c89d54]/15 text-[#f5ecda]'
                      : 'border-white/10 bg-white/[0.03] text-[#e5ddd0] hover:border-white/25'
                  }`}
                >
                  <span className="font-semibold">{t(lang, `hero_${snap.heroId}_weapon`)}</span>
                  <span className="font-mono-num text-[#d9b26a]">
                    Lv.{snap.primaryWeaponLevel}
                    {snap.primaryEvolved ? ' ★' : ''}
                  </span>
                </button>

                {snap.secondaryWeapons.map((w) => {
                  const selected = inspect.kind === 'secondary' && inspect.id === w.id;
                  return (
                    <button
                      key={w.id}
                      onClick={() => {
                        onUiClick();
                        setInspect({ kind: 'secondary', id: w.id, level: w.level, evolved: w.evolved });
                      }}
                      className={`w-full flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                        selected
                          ? 'border-[#8ba6b5] bg-[#8ba6b5]/15 text-[#ebe3d3]'
                          : 'border-white/10 bg-white/[0.03] text-[#cfc7ba] hover:border-white/25'
                      }`}
                    >
                      <span>{t(lang, `wpn_${w.id}`)}</span>
                      <span className="font-mono-num text-[#9cb5c4]">
                        Lv.{w.level}/8{w.evolved ? ' ★' : ''}
                      </span>
                    </button>
                  );
                })}
              </div>

              {snap.passives.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {snap.passives.map((p) => {
                    const selected = inspect.kind === 'passive' && inspect.id === p.id;
                    return (
                      <button
                        key={p.id}
                        onClick={() => {
                          onUiClick();
                          setInspect({ kind: 'passive', id: p.id, level: p.level });
                        }}
                        className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          selected
                            ? 'border-[#9e86b3] bg-[#9e86b3]/20 text-[#ebe3d3]'
                            : 'border-white/12 bg-white/[0.04] text-[#b9b0a2] hover:border-white/25'
                        }`}
                      >
                        {t(lang, `pas_${p.id}`)}{' '}
                        <span className="font-mono-num text-[#b8a4cc]">Lv.{p.level}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="rounded-lg border border-[#c89d54]/35 bg-[#12141d] p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-bold text-[#d9b26a]">{detailTitle}</span>
                  <span className="font-mono-num text-[11px] text-[#9cb5c4]">{detailBadge}</span>
                </div>
                <p className="text-[#d6cec2] leading-relaxed">{detailDesc}</p>
                <div className="border-t border-white/10 pt-2 space-y-1 text-[11px]">
                  <div>
                    <span className="text-[#9c9488]">{t(lang, 'levelScalingLabel')}: </span>
                    <span className="text-[#ebe3d3]">{detailScaling}</span>
                  </div>
                  {detailSynergy && (
                    <div>
                      <span className="text-[#9c9488]">{t(lang, 'evolutionPair')}: </span>
                      <span className="text-[#c5b0d6]">{detailSynergy}</span>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {pauseTab === 'save' && (
            <>
              <div className="border-b border-white/10 pb-2.5">
                <h3 className="font-display text-lg font-bold text-[#f0e6d2]">
                  {t(lang, 'saveLoadTitle')}
                </h3>
                {saveToast && <div className="mt-1 text-xs font-medium text-[#d9b26a]">{saveToast}</div>}
              </div>

              <div className="space-y-3">
                {slots.map((slot) => (
                  <div
                    key={slot.slotId}
                    className="rounded-lg border border-white/10 bg-white/[0.03] p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between border-b border-white/8 pb-2">
                      <span className="font-display text-sm font-bold text-[#ebe3d3]">
                        {t(lang, 'saveSlotLabel')} {slot.slotId}
                      </span>
                      {!slot.empty && slot.savedAt && (
                        <span className="font-mono-num text-[11px] text-[#9c9488]">
                          {new Date(slot.savedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      )}
                    </div>

                    {slot.empty ? (
                      <div className="py-2.5 text-[#8a8275]">{t(lang, 'emptySlot')}</div>
                    ) : (
                      <div className="mt-2 space-y-0.5 text-[#cfc7ba]">
                        <div className="font-semibold text-[#d9b26a]">
                          {t(lang, `hero_${slot.heroId}`)} · {t(lang, `zone_${slot.zoneId}`)}
                        </div>
                        <div className="font-mono-num">
                          {t(lang, 'gold')}: {slot.gold}g · {t(lang, 'slotMetaUpgrades')}: {slot.totalUpgrades}
                        </div>
                      </div>
                    )}

                    <div className="mt-3 flex gap-2">
                      <button
                        onClick={() => {
                          onUiClick();
                          saveToSlot(slot.slotId, save);
                          setSlots(listSaveSlots());
                          setSaveToast(`${t(lang, 'savedToast')} #${slot.slotId}`);
                        }}
                        className="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-[#c89d54] py-2 font-semibold text-[#0b0b0f] hover:bg-[#dab168] transition-colors"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>{t(lang, 'saveBtn')}</span>
                      </button>

                      {!slot.empty && (
                        <button
                          onClick={() => {
                            onUiClick();
                            deleteSaveSlot(slot.slotId);
                            setSlots(listSaveSlots());
                          }}
                          className="rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-2 text-[#a89f92] hover:text-[#d9626e] transition-colors"
                          aria-label={t(lang, 'deleteBtn')}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {pauseTab === 'settings' && (
            <>
              <div className="border-b border-white/10 pb-2.5">
                <h3 className="font-display text-lg font-bold text-[#f0e6d2]">
                  {t(lang, 'menuSettings')}
                </h3>
              </div>

              <div className="space-y-3 text-xs">
                <button
                  onClick={() => {
                    onUiClick();
                    onUpdateSave((p) => ({ ...p, language: p.language === 'ru' ? 'en' : 'ru' }));
                  }}
                  className="w-full flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-2.5 hover:border-white/25 transition-colors"
                >
                  <span className="text-[#9c9488]">{t(lang, 'settingLanguage')}</span>
                  <span className="font-semibold text-[#f0e6d2]">
                    {save.language === 'ru' ? 'Русский (RU)' : 'English (EN)'}
                  </span>
                </button>

                <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
                  <div className="flex items-center justify-between text-[#9c9488]">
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
                    className="mt-2 w-full accent-[#c89d54] cursor-pointer"
                  />
                </div>

                <button
                  onClick={() => {
                    onUiClick();
                    onUpdateSave((p) => ({
                      ...p,
                      fpsLimit:
                        p.fpsLimit === 240 ? 0 : p.fpsLimit === 0 ? 60 : p.fpsLimit === 60 ? 120 : 240,
                    }));
                  }}
                  className="w-full flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-2.5 hover:border-white/25 transition-colors"
                >
                  <span className="text-[#9c9488]">{t(lang, 'fpsLimitSetting')}</span>
                  <span className="font-mono-num font-semibold text-[#9cb5c4]">
                    {save.fpsLimit === 0 ? t(lang, 'fpsUncapped') : `${save.fpsLimit} FPS`}
                  </span>
                </button>

                <button
                  onClick={() => {
                    onUiClick();
                    onUpdateSave((p) => ({ ...p, ultCutsceneEnabled: !p.ultCutsceneEnabled }));
                  }}
                  className="w-full flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-2.5 hover:border-white/25 transition-colors"
                >
                  <span className="text-[#9c9488]">{t(lang, 'settingCutscene')}</span>
                  <span className="font-semibold text-[#f0e6d2]">
                    {save.ultCutsceneEnabled ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  onClick={() => {
                    onUiClick();
                    onUpdateSave((p) => ({ ...p, invulnerable: !p.invulnerable }));
                  }}
                  className={`w-full flex items-center justify-between rounded-lg border px-3.5 py-2.5 transition-colors ${
                    save.invulnerable
                      ? 'border-[#8aa88e]/55 bg-[#8aa88e]/12'
                      : 'border-white/10 bg-white/[0.03] hover:border-white/25'
                  }`}
                >
                  <span className="text-[#9c9488]">{t(lang, 'settingInvuln')}</span>
                  <span className="font-semibold text-[#f0e6d2]">
                    {save.invulnerable ? t(lang, 'invulnOn') : t(lang, 'invulnOff')}
                  </span>
                </button>
              </div>
            </>
          )}
        </section>
      </div>
    );
  }

  if (snap.phase === 'VICTORY' || snap.phase === 'GAMEOVER') {
    const isWin = snap.phase === 'VICTORY';
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/80 p-4">
        <div className="w-full max-w-md rounded-xl border border-white/15 bg-[#101118] p-6 text-center">
          <h2 className={`font-display text-2xl font-bold ${isWin ? 'text-[#d9b26a]' : 'text-[#cf5b67]'}`}>
            {isWin
              ? snap.difficulty === 5
                ? t(lang, 'victoryTrue')
                : t(lang, 'victoryTitle')
              : snap.undeadState
              ? t(lang, 'defeatUndead')
              : t(lang, 'defeatTitle')}
          </h2>
          <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-white/10 bg-white/[0.03] p-3 text-xs font-mono-num">
            <div>
              <div className="text-[#9c9488]">{t(lang, 'level')}</div>
              <div className="mt-0.5 text-base font-bold text-[#9cb5c4]">{snap.runLevel}</div>
            </div>
            <div>
              <div className="text-[#9c9488]">{t(lang, 'kills')}</div>
              <div className="mt-0.5 text-base font-bold text-[#ebe3d3]">{snap.kills}</div>
            </div>
            <div>
              <div className="text-[#9c9488]">{t(lang, 'gold')}</div>
              <div className="mt-0.5 text-base font-bold text-[#d9b26a]">+{snap.runGold}</div>
            </div>
          </div>
          <div className="mt-5 flex gap-3">
            <button
              onClick={onAbandon}
              className="flex-1 rounded-lg border border-white/15 bg-white/[0.04] py-2.5 text-sm font-medium text-[#e5ddd0] hover:bg-white/[0.08]"
            >
              {t(lang, 'returnHub')}
            </button>
            <button
              onClick={onRestart}
              className="flex-1 rounded-lg bg-[#c9953b] py-2.5 text-sm font-semibold text-[#0b0b0f] hover:bg-[#dba74b]"
            >
              {t(lang, 'playAgain')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
