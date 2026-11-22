import React, { useState } from 'react';
import { RotateCcw, RotateCw, Sparkles, Shield, Swords } from 'lucide-react';
import type { HudSnapshot, Language, PassiveId, SecondaryWeaponId, UpgradeChoice } from '../core/types';
import { t } from '../i18n/translations';
import { SECONDARY_WEAPONS } from '../systems/UpgradeSystem';

interface ModalsProps {
  snap: HudSnapshot;
  lang: Language;
  onSelectDraft: (choice: UpgradeChoice) => void;
  onClaimChest: () => void;
  onClaimStoryRelic: () => void;
  onResume: () => void;
  onAbandon: () => void;
  onRestart: () => void;
  onJumpWave: (sec: number) => void;
  onNextEmote: () => void;
  onRotatePauseCamera: (deltaRad: number) => void;
}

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
    caltrops: `Шипы за спиной: замедляют врагов на 35% и вызывают кровотечение на ${3 + level * 0.4}с.`,
    orbital_tome: `${1 + Math.floor(level / 2)} сфер уничтожают вражеские снаряды и бьют вблизи.`,
  };
  const mapEn: Record<SecondaryWeaponId, string> = {
    shurikens: `${2 + Math.floor(level / 2)} fan stars, pierce 2+, damage +18%/lv.`,
    aegis: `Up to ${1 + Math.floor(level / 3)} barrier shields absorbing lethal hits. Recharges every 9s.`,
    holy_flask: `Holy fire zone radius ${(2.2 + level * 0.18).toFixed(1)}m, DoT +20%/lv.`,
    death_scythe: `${1 + Math.floor(level / 2)} orbiting scythes around hero, spin & damage +18%/lv.`,
    storm_orb: `Chain lightning striking ${1 + Math.floor(level / 2)} priority foes, +20% dmg/lv.`,
    toxic_needles: `${2 + Math.floor(level / 2)} barbed needles targeting toughest foe.`,
    caltrops: `Spiked traps behind hero slowing foes by 35% and bleeding for ${3 + level * 0.4}s.`,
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
  lang,
  onSelectDraft,
  onClaimChest,
  onClaimStoryRelic,
  onResume,
  onAbandon,
  onRestart,
  onJumpWave,
  onNextEmote,
  onRotatePauseCamera,
}) => {
  const [inspect, setInspect] = useState<InspectTarget>({ kind: 'primary' });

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
        <div className="w-full max-w-lg rounded-xl border border-[#c278ff]/50 bg-[#120e19] p-6 text-center">
          <h2 className="font-display text-xl font-bold text-[#e2b8ff]">{t(lang, 'storyTitle')}</h2>
          <p className="mt-4 text-sm leading-relaxed text-[#ded6ea]">{t(lang, snap.storyLoreKey)}</p>
          <button
            onClick={onClaimStoryRelic}
            className="mt-6 w-full rounded-lg bg-[#c278ff] py-2.5 text-sm font-semibold text-[#0b0b0f] hover:bg-[#d39cff] transition-colors"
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
      { label: t(lang, 'stat_damage'), value: `x${st.damageMult.toFixed(2)}`, accent: 'text-[#f3c978]' },
      { label: t(lang, 'stat_cooldown'), value: `${Math.round(st.cooldownMult * 100)}%` },
      { label: t(lang, 'stat_projSpeed'), value: `x${st.projectileSpeedMult.toFixed(2)}` },
      { label: t(lang, 'stat_duration'), value: `x${st.durationMult.toFixed(2)}` },
      { label: t(lang, 'stat_critChance'), value: `${Math.round(st.critChance * 100)}%`, accent: 'text-[#ff9c66]' },
      { label: t(lang, 'stat_critMult'), value: `x${st.critMult.toFixed(2)}` },
      { label: t(lang, 'stat_pickupRadius'), value: `${st.pickupRadius.toFixed(1)} m` },
      { label: t(lang, 'stat_regen'), value: `${st.regenPerSec.toFixed(1)}/s`, accent: 'text-[#7cf2a8]' },
      { label: t(lang, 'stat_extraCount'), value: `+${st.extraCount}`, accent: 'text-[#7ce8ff]' },
    ];

    // Resolve details for currently selected weapon or passive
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
          ? 'Реликвия героя (ур. 1+ из Бастиона или Кузницы) + сундук при ур. 8+'
          : 'Hero Relic Lv.1+ (Zone 4 Altar or Forge) + Chest at Lv.8+';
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

    return (
      <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-3 md:p-6">
        {/* Left & Right Flanking Cards leave the 3D Hero Showcase completely clear in the center */}
        <div className="my-auto flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
          {/* LEFT PANEL: Hero Specs & Pause Controls */}
          <div
            data-ui-scroll
            className="pointer-events-auto w-full lg:w-[320px] max-h-[82vh] overflow-y-auto rounded-xl border border-white/12 bg-[#0c0d13]/88 p-4 shadow-2xl backdrop-blur-md space-y-3"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#9c9488]">{t(lang, 'pauseTitle')}</div>
                <h2 className="font-display text-lg font-bold text-[#f3c978]">
                  {t(lang, `hero_${snap.heroId}`)} · {t(lang, 'level')} {snap.runLevel}
                </h2>
              </div>
              <Shield className="h-5 w-5 text-[#c9953b]" />
            </div>

            <div className="text-[11px] font-semibold uppercase tracking-wide text-[#cfc7ba]">
              {t(lang, 'pauseSpecs')}
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-xs">
              {statsRows.map((row) => (
                <div
                  key={row.label}
                  className="flex items-center justify-between rounded-md border border-white/8 bg-white/[0.03] px-2.5 py-1.5"
                >
                  <span className="text-[11px] text-[#9c9488] truncate pr-1">{row.label}</span>
                  <span className={`font-mono-num font-semibold ${row.accent ?? 'text-[#f0e6d2]'}`}>
                    {row.value}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-2 pt-2 border-t border-white/10">
              <button
                onClick={onResume}
                className="w-full rounded-lg bg-[#c9953b] py-2.5 text-sm font-semibold text-[#0b0b0f] hover:bg-[#dba74b] transition-colors"
              >
                {t(lang, 'resume')}
              </button>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  onClick={() => onJumpWave(180)}
                  className="rounded border border-white/15 bg-white/[0.04] py-1.5 text-xs font-mono-num text-[#cfc7ba] hover:bg-white/[0.1]"
                >
                  03:00
                </button>
                <button
                  onClick={() => onJumpWave(360)}
                  className="rounded border border-white/15 bg-white/[0.04] py-1.5 text-xs font-mono-num text-[#cfc7ba] hover:bg-white/[0.1]"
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
              <button
                onClick={onAbandon}
                className="w-full rounded-lg border border-white/15 bg-white/[0.04] py-2 text-xs font-medium text-[#d6cec2] hover:bg-white/[0.08] transition-colors"
              >
                {t(lang, 'abandonRun')}
              </button>
            </div>
          </div>

          {/* CENTER SPACE LEFT COMPLETELY CLEAR FOR CLOSE-UP 3D CHARACTER ANIMATIONS */}

          {/* RIGHT PANEL: Interactive Weapons, Passives & Synergy Inspector */}
          <div
            data-ui-scroll
            className="pointer-events-auto w-full lg:w-[350px] max-h-[82vh] overflow-y-auto rounded-xl border border-white/12 bg-[#0c0d13]/88 p-4 shadow-2xl backdrop-blur-md space-y-3"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-[#f3c978]">
                {t(lang, 'pauseLoadout')}
              </span>
              <Swords className="h-4 w-4 text-[#f3c978]" />
            </div>

            {/* Primary & Secondary Weapons */}
            <div className="space-y-1.5">
              <button
                onClick={() => setInspect({ kind: 'primary' })}
                className={`w-full flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                  inspect.kind === 'primary'
                    ? 'border-[#c9953b] bg-[#c9953b]/15 text-[#fff2d6]'
                    : 'border-white/10 bg-white/[0.03] text-[#e5ddd0] hover:border-white/25'
                }`}
              >
                <span className="font-semibold">{t(lang, `hero_${snap.heroId}_weapon`)}</span>
                <span className="font-mono-num text-[#f3c978]">
                  Lv.{snap.primaryWeaponLevel}
                  {snap.primaryEvolved ? ' ★' : ''}
                </span>
              </button>

              {snap.secondaryWeapons.map((w) => {
                const selected = inspect.kind === 'secondary' && inspect.id === w.id;
                return (
                  <button
                    key={w.id}
                    onClick={() =>
                      setInspect({ kind: 'secondary', id: w.id, level: w.level, evolved: w.evolved })
                    }
                    className={`w-full flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                      selected
                        ? 'border-[#56d8ff] bg-[#56d8ff]/15 text-[#e8f8ff]'
                        : 'border-white/10 bg-white/[0.03] text-[#cfc7ba] hover:border-white/25'
                    }`}
                  >
                    <span>{t(lang, `wpn_${w.id}`)}</span>
                    <span className="font-mono-num text-[#8be8ff]">
                      Lv.{w.level}/8{w.evolved ? ' ★' : ''}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Equipped Passives */}
            {snap.passives.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {snap.passives.map((p) => {
                  const selected = inspect.kind === 'passive' && inspect.id === p.id;
                  return (
                    <button
                      key={p.id}
                      onClick={() => setInspect({ kind: 'passive', id: p.id, level: p.level })}
                      className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        selected
                          ? 'border-[#c278ff] bg-[#c278ff]/20 text-[#f3e0ff]'
                          : 'border-white/12 bg-white/[0.04] text-[#b9b0a2] hover:border-white/25'
                      }`}
                    >
                      {t(lang, `pas_${p.id}`)}{' '}
                      <span className="font-mono-num text-[#c278ff]">Lv.{p.level}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Selected Weapon / Passive Detail Inspector */}
            <div className="rounded-lg border border-[#c9953b]/35 bg-[#13151f] p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display font-bold text-[#f3c978]">{detailTitle}</span>
                <span className="font-mono-num text-[11px] text-[#8be8ff]">{detailBadge}</span>
              </div>
              <p className="text-[#d6cec2] leading-relaxed">{detailDesc}</p>
              <div className="border-t border-white/10 pt-2 space-y-1 text-[11px]">
                <div>
                  <span className="text-[#9c9488]">{t(lang, 'levelScalingLabel')}: </span>
                  <span className="text-[#f0e6d2]">{detailScaling}</span>
                </div>
                {detailSynergy && (
                  <div>
                    <span className="text-[#9c9488]">{t(lang, 'evolutionPair')}: </span>
                    <span className="text-[#e2b8ff]">{detailSynergy}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Center Interactive Showcase Bar */}
        <div className="pointer-events-auto mx-auto flex flex-col items-center gap-1.5">
          <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-[#0c0d13]/90 px-3 py-2 backdrop-blur-md">
            <button
              onClick={() => onRotatePauseCamera(-0.45)}
              className="rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-[#d6cec2] hover:text-[#f3c978]"
              aria-label="Rotate Left"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              onClick={onNextEmote}
              className="flex items-center gap-1.5 rounded-lg border border-[#c9953b]/50 bg-[#c9953b]/15 px-3 py-1.5 text-xs font-semibold text-[#f3c978] hover:bg-[#c9953b]/25 transition-colors"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                {t(lang, 'pauseEmoteBtn')}: {t(lang, `emote_${snap.pauseEmote}`)}
              </span>
            </button>
            <button
              onClick={() => onRotatePauseCamera(0.45)}
              className="rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-[#d6cec2] hover:text-[#f3c978]"
              aria-label="Rotate Right"
            >
              <RotateCw className="h-4 w-4" />
            </button>
          </div>
          <div className="text-[11px] text-[#cfc7ba]/80 drop-shadow">{t(lang, 'pauseInspectHint')}</div>
        </div>
      </div>
    );
  }

  if (snap.phase === 'VICTORY' || snap.phase === 'GAMEOVER') {
    const isWin = snap.phase === 'VICTORY';
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/80 p-4">
        <div className="w-full max-w-md rounded-xl border border-white/15 bg-[#101118] p-6 text-center">
          <h2 className={`font-display text-2xl font-bold ${isWin ? 'text-[#f3c978]' : 'text-[#e65363]'}`}>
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
              <div className="mt-0.5 text-base font-bold text-[#56d8ff]">{snap.runLevel}</div>
            </div>
            <div>
              <div className="text-[#9c9488]">{t(lang, 'kills')}</div>
              <div className="mt-0.5 text-base font-bold text-[#f0e6d2]">{snap.kills}</div>
            </div>
            <div>
              <div className="text-[#9c9488]">{t(lang, 'gold')}</div>
              <div className="mt-0.5 text-base font-bold text-[#f3c978]">+{snap.runGold}</div>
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
