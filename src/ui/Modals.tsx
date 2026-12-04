import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Compass, RotateCcw, Shield, Sliders, Swords } from 'lucide-react';
import type {
  HeroId,
  HudSnapshot,
  Language,
  PassiveId,
  PauseEmoteKind,
  PauseStatsSummary,
  SaveData,
  SecondaryWeaponId,
  UpgradeChoice,
} from '../core/types';
import { t } from '../i18n/translations';
import { getHeroIdleCatalog, getHeroIdleDef } from '../models/HeroAnimConfig';
import type { ShowcaseItemKey } from '../models/WeaponShowcaseModels';
import { SECONDARY_WEAPONS } from '../systems/UpgradeSystem';
import { SettingsPanel } from './SettingsPanel';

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
  onDebugLevelUp?: (levels?: number) => void;
  onDebugFillUlt?: () => void;
  onDebugAddCurrency?: (gold: number, mats: number) => void;
  onDebugUnlockAll?: () => void;
  onRotatePauseCamera: (deltaRad: number) => void;
  onCyclePauseEmote: (dir: -1 | 1) => void;
  onSelectPauseEmote: (poseId: PauseEmoteKind) => void;
  onSetPauseInspectItem: (itemKey: ShowcaseItemKey | null) => void;
  onSavePostRunSlot?: (slotId: number) => void;
  onUiClick: () => void;
}

type PauseTab = 'specs' | 'loadout' | 'expedition' | 'settings';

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

function getEvolvedBonusMult(level: number, evolved: boolean): number {
  return evolved ? 1 + level * 0.02 + 0.35 : 1 + (level - 1) * 0.16;
}

interface LoadoutMetrics {
  dmgText: string;
  cdText: string;
  areaCountText: string;
  nextLevelText: string;
}

function getLoadoutDetailedBreakdown(
  lang: Language,
  heroId: HeroId,
  primaryLevel: number,
  primaryEvolved: boolean,
  primaryMax: number,
  st: PauseStatsSummary,
  inspect: InspectTarget
): LoadoutMetrics {
  const ru = lang === 'ru';
  if (inspect.kind === 'primary') {
    const mult = getEvolvedBonusMult(primaryLevel, primaryEvolved);
    const nextMult = getEvolvedBonusMult(Math.min(primaryMax, primaryLevel + 1), primaryEvolved);
    const isMax = primaryLevel >= primaryMax;
    if (heroId === 'paladin') {
      const dmg = Math.round(34 * mult * st.damageMult);
      const nextDmg = Math.round(34 * nextMult * st.damageMult);
      const critDmg = Math.round(dmg * st.critMult);
      const cd = (0.92 * st.cooldownMult).toFixed(2);
      const radius = (3.1 + (primaryEvolved ? 1.1 : 0)).toFixed(1);
      return {
        dmgText: `${dmg} (crit ${critDmg})`,
        cdText: `${cd} s`,
        areaCountText: ru
          ? `Радиус ${radius}м · дуга 160°`
          : `${radius}m cleave · 160° arc`,
        nextLevelText: isMax
          ? t(lang, 'statMaxLevelReached')
          : ru
          ? `Ур.${primaryLevel + 1}: урон ${nextDmg} (+16% базы)`
          : `Lv.${primaryLevel + 1}: ${nextDmg} dmg (+16% base)`,
      };
    }
    if (heroId === 'saint') {
      const dmg = Math.round(18 * mult * st.damageMult);
      const nextDmg = Math.round(18 * nextMult * st.damageMult);
      const tick = (0.48 * st.cooldownMult).toFixed(2);
      const rad = (3.2 + (primaryLevel - 1) * 0.42 + (primaryEvolved ? 1.4 : 0)).toFixed(1);
      const nextRad = (3.2 + primaryLevel * 0.42 + (primaryEvolved ? 1.4 : 0)).toFixed(1);
      return {
        dmgText: `${dmg} / ${tick}s`,
        cdText: `${tick} s ${ru ? 'тик' : 'tick'}`,
        areaCountText: ru ? `Круг ${rad}м` : `${rad}m aura`,
        nextLevelText: isMax
          ? t(lang, 'statMaxLevelReached')
          : ru
          ? `Ур.${primaryLevel + 1}: ${nextDmg} ур/тик, круг ${nextRad}м`
          : `Lv.${primaryLevel + 1}: ${nextDmg} dmg/tick, ${nextRad}m aura`,
      };
    }
    const dmg = Math.round(26 * mult * st.damageMult);
    const nextDmg = Math.round(26 * nextMult * st.damageMult);
    const cd = (0.72 * st.cooldownMult).toFixed(2);
    const bolts = 1 + st.extraCount + (primaryEvolved ? 2 : 0);
    const pierce = primaryEvolved ? 99 : 4;
    return {
      dmgText: `${dmg} × ${bolts}`,
      cdText: `${cd} s`,
      areaCountText: ru
        ? `${bolts} зар. · пробитие ${pierce}`
        : `${bolts} bolts · pierce ${pierce}`,
      nextLevelText: isMax
        ? t(lang, 'statMaxLevelReached')
        : ru
        ? `Ур.${primaryLevel + 1}: урон ${nextDmg} × ${bolts}`
        : `Lv.${primaryLevel + 1}: ${nextDmg} dmg × ${bolts}`,
    };
  }

  if (inspect.kind === 'secondary') {
    const lvl = inspect.level;
    const mult = getEvolvedBonusMult(lvl, inspect.evolved);
    const nextMult = getEvolvedBonusMult(Math.min(8, lvl + 1), inspect.evolved);
    const isMax = lvl >= 8;
    switch (inspect.id) {
      case 'shurikens': {
        const dmg = Math.round(18 * mult * st.damageMult);
        const nextDmg = Math.round(18 * nextMult * st.damageMult);
        const count = 2 + Math.floor(lvl / 2) + st.extraCount;
        const nextCount = 2 + Math.floor((lvl + 1) / 2) + st.extraCount;
        return {
          dmgText: `${dmg} × ${count}`,
          cdText: `${(1.35 * st.cooldownMult).toFixed(2)} s`,
          areaCountText: ru
            ? `${count} шт. · пробитие ${5 + lvl}`
            : `${count} stars · pierce ${5 + lvl}`,
          nextLevelText: isMax
            ? t(lang, 'statMaxLevelReached')
            : ru
            ? `Ур.${lvl + 1}: ${nextDmg} ур., ${nextCount} шт.`
            : `Lv.${lvl + 1}: ${nextDmg} dmg, ${nextCount} stars`,
        };
      }
      case 'aegis': {
        const maxCh = 1 + Math.floor(lvl / 3) + st.extraCount;
        const rech = (Math.max(4.5, 9.5 - lvl * 0.5) * st.cooldownMult).toFixed(2);
        const nextRech = (Math.max(4.5, 9.5 - (lvl + 1) * 0.5) * st.cooldownMult).toFixed(2);
        return {
          dmgText: ru ? 'Блок урона' : 'Blocks 1 hit',
          cdText: `${rech} s / ${ru ? 'заряд' : 'charge'}`,
          areaCountText: `${maxCh} ${ru ? 'макс. заряда' : 'max wards'}`,
          nextLevelText: isMax
            ? t(lang, 'statMaxLevelReached')
            : ru
            ? `Ур.${lvl + 1}: перезарядка ${nextRech}с`
            : `Lv.${lvl + 1}: recharge ${nextRech}s`,
        };
      }
      case 'holy_flask': {
        const dmg = Math.round(14 * mult * st.damageMult);
        const nextDmg = Math.round(14 * nextMult * st.damageMult);
        const rad = (2.3 + lvl * 0.16).toFixed(1);
        const dur = ((2.8 + lvl * 0.25) * st.durationMult).toFixed(1);
        const count = 1 + (lvl >= 5 ? 1 : 0) + st.extraCount;
        return {
          dmgText: `${dmg} / ${ru ? 'тик' : 'tick'}`,
          cdText: `${(2.5 * st.cooldownMult).toFixed(2)} s`,
          areaCountText: ru
            ? `${count} колб · ${rad}м · ${dur}с`
            : `${count} flasks · ${rad}m · ${dur}s`,
          nextLevelText: isMax
            ? t(lang, 'statMaxLevelReached')
            : ru
            ? `Ур.${lvl + 1}: ${nextDmg} ур., радиус ${(2.3 + (lvl + 1) * 0.16).toFixed(1)}м`
            : `Lv.${lvl + 1}: ${nextDmg} dmg, ${(2.3 + (lvl + 1) * 0.16).toFixed(1)}m radius`,
        };
      }
      case 'death_scythe': {
        const dmg = Math.round(16 * mult * st.damageMult);
        const nextDmg = Math.round(16 * nextMult * st.damageMult);
        const count = Math.min(6, 1 + Math.floor(lvl / 2) + st.extraCount);
        const nextCount = Math.min(6, 1 + Math.floor((lvl + 1) / 2) + st.extraCount);
        return {
          dmgText: `${dmg} / ${ru ? 'взмах' : 'hit'}`,
          cdText: ru ? 'Постоянная орбита' : 'Continuous orbit',
          areaCountText: ru ? `${count} кос · орбита 2.9м` : `${count} scythes · 2.9m orbit`,
          nextLevelText: isMax
            ? t(lang, 'statMaxLevelReached')
            : ru
            ? `Ур.${lvl + 1}: ${nextDmg} ур., ${nextCount} кос`
            : `Lv.${lvl + 1}: ${nextDmg} dmg, ${nextCount} scythes`,
        };
      }
      case 'storm_orb': {
        const dmg = Math.round(28 * mult * st.damageMult);
        const nextDmg = Math.round(28 * nextMult * st.damageMult);
        const chains = 2 + Math.floor(lvl / 2) + st.extraCount;
        const nextChains = 2 + Math.floor((lvl + 1) / 2) + st.extraCount;
        return {
          dmgText: `${dmg} / ${ru ? 'разряд' : 'arc'}`,
          cdText: `${(2.1 * st.cooldownMult).toFixed(2)} s`,
          areaCountText: ru ? `${chains} цепных целей` : `${chains} chain jumps`,
          nextLevelText: isMax
            ? t(lang, 'statMaxLevelReached')
            : ru
            ? `Ур.${lvl + 1}: ${nextDmg} ур., ${nextChains} целей`
            : `Lv.${lvl + 1}: ${nextDmg} dmg, ${nextChains} targets`,
        };
      }
      case 'toxic_needles': {
        const dmg = Math.round(22 * mult * st.damageMult);
        const nextDmg = Math.round(22 * nextMult * st.damageMult);
        const count = 1 + Math.floor(lvl / 3) + st.extraCount;
        return {
          dmgText: `${dmg} × ${count}`,
          cdText: `${(1.05 * st.cooldownMult).toFixed(2)} s`,
          areaCountText: ru ? `${count} приц. игл · x${st.projectileSpeedMult.toFixed(1)} скор.` : `${count} needles · x${st.projectileSpeedMult.toFixed(1)} vel`,
          nextLevelText: isMax
            ? t(lang, 'statMaxLevelReached')
            : ru
            ? `Ур.${lvl + 1}: ${nextDmg} ур. за иглу`
            : `Lv.${lvl + 1}: ${nextDmg} dmg per needle`,
        };
      }
      case 'caltrops': {
        const dmg = Math.round(11 * mult * st.damageMult);
        const nextDmg = Math.round(11 * nextMult * st.damageMult);
        const rad = (1.7 + lvl * 0.12).toFixed(1);
        const dur = ((4.5 + lvl * 0.4) * st.durationMult).toFixed(1);
        return {
          dmgText: `${dmg} + ${ru ? 'замедление 35%' : '35% slow'}`,
          cdText: `${(1.9 * st.cooldownMult).toFixed(2)} s`,
          areaCountText: ru ? `Поле ${rad}м · ${dur}с` : `${rad}m trap · ${dur}s`,
          nextLevelText: isMax
            ? t(lang, 'statMaxLevelReached')
            : ru
            ? `Ур.${lvl + 1}: ${nextDmg} ур., ${((4.5 + (lvl + 1) * 0.4) * st.durationMult).toFixed(1)}с`
            : `Lv.${lvl + 1}: ${nextDmg} dmg, ${((4.5 + (lvl + 1) * 0.4) * st.durationMult).toFixed(1)}s`,
        };
      }
      case 'orbital_tome': {
        const orbs = Math.min(8, 3 + Math.floor(lvl / 2) + st.extraCount);
        const nextOrbs = Math.min(8, 3 + Math.floor((lvl + 1) / 2) + st.extraCount);
        return {
          dmgText: ru ? 'Стирает пули врагов' : 'Erases enemy bullets',
          cdText: ru ? 'Постоянная защита' : 'Continuous guard',
          areaCountText: ru ? `${orbs} сфер · орбита 2.15м` : `${orbs} orbs · 2.15m orbit`,
          nextLevelText: isMax
            ? t(lang, 'statMaxLevelReached')
            : ru
            ? `Ур.${lvl + 1}: ${nextOrbs} защитных сфер`
            : `Lv.${lvl + 1}: ${nextOrbs} guard orbs`,
        };
      }
    }
  }

  const pLvl = inspect.level;
  const maxLvl = inspect.id === 'extra_count' ? 3 : inspect.id === 'false_life' ? 2 : 5;
  const isMax = pLvl >= maxLvl;
  const totalSummaryMap: Record<PassiveId, { cur: string; next: string }> = {
    cooldown: { cur: `-${pLvl * 7}%`, next: `-${(pLvl + 1) * 7}%` },
    projectile_speed: { cur: `+${pLvl * 12}%`, next: `+${(pLvl + 1) * 12}%` },
    damage: { cur: `+${pLvl * 12}%`, next: `+${(pLvl + 1) * 12}%` },
    duration: { cur: `+${pLvl * 14}%`, next: `+${(pLvl + 1) * 14}%` },
    max_hp: { cur: `+${pLvl * 25} HP`, next: `+${(pLvl + 1) * 25} HP` },
    regen: { cur: `+${(pLvl * 1.2).toFixed(1)}/s`, next: `+${((pLvl + 1) * 1.2).toFixed(1)}/s` },
    false_life: { cur: `+${pLvl} rev.`, next: `+${pLvl + 1} rev.` },
    extra_count: { cur: `+${pLvl}`, next: `+${pLvl + 1}` },
    move_speed: { cur: `+${pLvl * 8}%`, next: `+${(pLvl + 1) * 8}%` },
    crit_chance: { cur: `+${pLvl * 5}%`, next: `+${(pLvl + 1) * 5}%` },
    magnet: { cur: `+${(pLvl * 1.1).toFixed(1)}m`, next: `+${((pLvl + 1) * 1.1).toFixed(1)}m` },
  };
  const val = totalSummaryMap[inspect.id];
  return {
    dmgText: val.cur,
    cdText: `${ru ? 'Ранг' : 'Rank'} ${pLvl}/${maxLvl}`,
    areaCountText: ru ? 'Постоянный эффект' : 'Passive global buff',
    nextLevelText: isMax
      ? t(lang, 'statMaxLevelReached')
      : ru
      ? `Ур.${pLvl + 1}: всего ${val.next}`
      : `Lv.${pLvl + 1}: total ${val.next}`,
  };
}

const RARITY_STYLES: Record<
  NonNullable<UpgradeChoice['rarity']>,
  { border: string; bg: string; labelColor: string; glow: string }
> = {
  common: {
    border: 'border-[#c7ab76]/35 hover:border-[#ebd097]/85',
    bg: 'bg-gradient-to-b from-[#13100e]/95 to-[#080708]/97',
    labelColor: 'text-[#bba98b]',
    glow: 'shadow-[0_18px_38px_rgba(0,0,0,0.85)]',
  },
  rare: {
    border: 'border-[#6f96c9]/50 hover:border-[#9ec4f5]/90',
    bg: 'bg-gradient-to-b from-[#101621]/95 to-[#080a0f]/97',
    labelColor: 'text-[#96c2f7]',
    glow: 'shadow-[0_18px_40px_rgba(24,52,92,0.48)]',
  },
  epic: {
    border: 'border-[#a274d0]/55 hover:border-[#cca2f7]/95',
    bg: 'bg-gradient-to-b from-[#181022]/95 to-[#0a080e]/97',
    labelColor: 'text-[#d2a3f7]',
    glow: 'shadow-[0_18px_42px_rgba(74,34,108,0.52)]',
  },
  evolved: {
    border: 'border-[#e6be72]/85 hover:border-[#ffe5a3]',
    bg: 'bg-gradient-to-b from-[#23190c]/96 to-[#0c0906]/97',
    labelColor: 'text-[#fde29e]',
    glow: 'shadow-[0_20px_48px_rgba(196,142,46,0.48)]',
  },
};

const TiltUpgradeCard: React.FC<{
  choice: UpgradeChoice;
  lang: Language;
  onSelect: (ch: UpgradeChoice) => void;
  isDefault?: boolean;
}> = ({ choice, lang, onSelect, isDefault }) => {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, hover: false });

  const rarity = choice.canEvolve ? 'evolved' : choice.rarity ?? 'common';
  const style = RARITY_STYLES[rarity];
  const titleKey =
    choice.kind === 'primary'
      ? `${choice.id}_weapon`
      : choice.kind === 'secondary'
      ? `wpn_${choice.id}`
      : `pas_${choice.id}`;
  const descKey =
    choice.kind === 'primary'
      ? `${choice.id}_ult`
      : choice.kind === 'secondary'
      ? `wpn_${choice.id}_desc`
      : `pas_${choice.id}_desc`;

  return (
    <button
      data-pad-default={isDefault ? 'true' : undefined}
      onClick={() => onSelect(choice)}
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
        const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
        setTilt({ rx: -ny * 11, ry: nx * 13, hover: true });
      }}
      onMouseLeave={() => setTilt({ rx: 0, ry: 0, hover: false })}
      style={{
        transform: `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateY(${tilt.hover ? -6 : 0}px)`,
        transition: tilt.hover ? 'transform 60ms linear' : 'transform 220ms ease-out',
      }}
      className={`group relative flex min-h-[252px] flex-col justify-between border p-5 text-left ${style.border} ${style.bg} ${style.glow}`}
    >
      {/* Subtle corner accent diamonds */}
      <span className="pointer-events-none absolute top-2 right-2 h-1.5 w-1.5 rotate-45 bg-[#d6b676]/45 transition-opacity group-hover:bg-[#f2d391]" />

      <div>
        <div className="flex items-center justify-between gap-2 pr-3">
          <span className="text-[11px] font-mono-num tracking-[0.12em] text-[#9c8e78]">
            {choice.kind.toUpperCase()} · Lv.{choice.nextLevel}/{choice.maxLevel}
          </span>
          <span className={`font-display text-[10px] tracking-[0.2em] uppercase ${style.labelColor}`}>
            {choice.canEvolve ? `★ ${t(lang, 'rarity_evolved')}` : t(lang, `rarity_${rarity}`)}
          </span>
        </div>

        <div className="mt-3.5 font-display text-xl font-bold tracking-wide text-[#f6ead3] leading-snug">
          {t(lang, titleKey)}
        </div>
        <div className="co-rule-left my-3 w-28" />
        <p className="font-sans-body text-base text-[#cfc2ab] leading-relaxed">{t(lang, descKey)}</p>
      </div>

      <div className="mt-5 flex items-center justify-between border-t border-[#c7ab76]/20 pt-3 text-xs">
        <span className="font-display tracking-wider text-[#e6be72]">
          {choice.nextLevel === 1 ? '+ Unlock' : `+ Level ${choice.nextLevel}`}
        </span>
        <span className="font-display text-[10px] tracking-[0.24em] text-[#b4a48b] group-hover:text-[#f5dfa9]">
          SELECT
        </span>
      </div>
    </button>
  );
};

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
  onDebugLevelUp,
  onDebugFillUlt,
  onDebugAddCurrency,
  onDebugUnlockAll,
  onRotatePauseCamera,
  onCyclePauseEmote,
  onSelectPauseEmote,
  onSetPauseInspectItem,
  onSavePostRunSlot,
  onUiClick,
}) => {
  const [pauseTab, setPauseTab] = useState<PauseTab>('specs');
  const [inspect, setInspect] = useState<InspectTarget>({ kind: 'primary' });
  const [savedPostRunSlot, setSavedPostRunSlot] = useState<number | null>(null);
  const pauseDragRef = useRef<{ active: boolean; lastX: number }>({ active: false, lastX: 0 });
  const prevPhaseRef = useRef(snap.phase);

  useEffect(() => {
    if (snap.phase === 'PAUSED' && prevPhaseRef.current !== 'PAUSED') {
      setPauseTab('specs');
      setInspect({ kind: 'primary' });
    }
    if (snap.phase === 'PLAYING' && (prevPhaseRef.current === 'VICTORY' || prevPhaseRef.current === 'GAMEOVER')) {
      setSavedPostRunSlot(null);
    }
    prevPhaseRef.current = snap.phase;
  }, [snap.phase]);

  useEffect(() => {
    if (snap.phase === 'PAUSED' && pauseTab === 'loadout') {
      const itemKey: ShowcaseItemKey =
        inspect.kind === 'primary'
          ? (`hero_${snap.heroId}` as ShowcaseItemKey)
          : inspect.id;
      onSetPauseInspectItem(itemKey);
    } else {
      onSetPauseInspectItem(null);
    }
    return () => {
      onSetPauseInspectItem(null);
    };
  }, [snap.phase, snap.heroId, pauseTab, inspect, onSetPauseInspectItem]);

  if (snap.phase === 'LEVEL_UP') {
    return (
      <div
        className="fixed inset-0 z-30 flex flex-col items-center justify-center p-4 md:p-8"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(10, 9, 10, 0.28) 0%, rgba(8, 7, 8, 0.72) 58%, rgba(6, 5, 6, 0.92) 100%)',
        }}
      >
        <div className="w-full max-w-4xl">
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="font-mono-num text-[11px] uppercase tracking-[0.34em] text-[#d4b67d]">
              {t(lang, 'level')} {snap.runLevel}
            </div>
            <div className="co-rule my-2.5 w-64" />
            <h2 className="co-title-gold font-display text-3xl md:text-4xl font-bold tracking-[0.1em]">
              {t(lang, 'chooseUpgrade')}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {snap.draftChoices.map((ch, idx) => (
              <TiltUpgradeCard
                key={`${ch.kind}_${ch.id}`}
                choice={ch}
                lang={lang}
                onSelect={onSelectDraft}
                isDefault={idx === 0}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (snap.phase === 'CHEST' && snap.chestReward) {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-4"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(12, 10, 10, 0.56) 0%, rgba(6, 5, 6, 0.92) 100%)',
        }}
      >
        <div className="co-panel w-full max-w-md p-7 text-center">
          <h2 className="co-title-gold font-display text-2xl font-bold tracking-wider">
            {t(lang, 'chestOpened')}
          </h2>
          <div className="co-rule mx-auto my-3 w-40" />
          <div className="mt-4 space-y-2.5 text-sm text-[#ebe0cb]">
            <div className="font-mono-num text-base font-semibold text-[#e9cb8c]">
              +{snap.chestReward.gold} {t(lang, 'gold')}
            </div>
            {snap.chestReward.materials.map((m) => (
              <div key={m.id} className="font-mono-num text-xs text-[#cbbba2]">
                +{m.amount} {t(lang, `mat_${m.id}`)}
              </div>
            ))}
            {snap.chestReward.evolvedWeapons.map((ew) => (
              <div
                key={ew}
                className="mt-3 border border-[#d6b676]/55 bg-[#1b140d] px-3 py-2 font-display text-xs tracking-wide text-[#f6dfa8]"
              >
                {t(lang, 'evolutionUnlocked')}:{' '}
                {t(lang, ew.startsWith('hero_') ? `${ew}_weapon` : `wpn_${ew}`)}
              </div>
            ))}
          </div>
          <button
            data-pad-default="true"
            data-pad-back="true"
            onClick={onClaimChest}
            className="co-btn-gold mt-7 w-full py-2.5 font-display text-sm font-bold tracking-[0.16em] uppercase transition-all"
          >
            {t(lang, 'claim')}
          </button>
        </div>
      </div>
    );
  }

  if (snap.storyLoreKey) {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-4"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(12, 10, 10, 0.56) 0%, rgba(6, 5, 6, 0.93) 100%)',
        }}
      >
        <div className="co-panel w-full max-w-lg p-7 text-center">
          <h2 className="co-title-gold font-display text-2xl font-bold tracking-wider">
            {t(lang, 'storyTitle')}
          </h2>
          <div className="co-rule mx-auto my-3 w-48" />
          <p className="mt-4 font-sans-body text-base italic leading-relaxed text-[#e0d4be]">
            {t(lang, snap.storyLoreKey)}
          </p>
          <button
            data-pad-default="true"
            data-pad-back="true"
            onClick={onClaimStoryRelic}
            className="co-btn-gold mt-7 w-full py-2.5 font-display text-sm font-bold tracking-[0.16em] uppercase transition-all"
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
      { label: t(lang, 'stat_damage'), value: `x${st.damageMult.toFixed(2)}`, accent: 'text-[#e5c27b]' },
      { label: t(lang, 'stat_cooldown'), value: `${Math.round(st.cooldownMult * 100)}%` },
      { label: t(lang, 'stat_projSpeed'), value: `x${st.projectileSpeedMult.toFixed(2)}` },
      { label: t(lang, 'stat_duration'), value: `x${st.durationMult.toFixed(2)}` },
      { label: t(lang, 'stat_area'), value: `x${st.areaMult.toFixed(2)}`, accent: 'text-[#dfd0a2]' },
      { label: t(lang, 'stat_critChance'), value: `${Math.round(st.critChance * 100)}%`, accent: 'text-[#de9c82]' },
      { label: t(lang, 'stat_critMult'), value: `x${st.critMult.toFixed(2)}` },
      { label: t(lang, 'stat_pickupRadius'), value: `${st.pickupRadius.toFixed(1)} m` },
      { label: t(lang, 'stat_regen'), value: `${st.regenPerSec.toFixed(1)}/s`, accent: 'text-[#9ec2a0]' },
      { label: t(lang, 'stat_extraCount'), value: `+${st.extraCount}`, accent: 'text-[#9cb9cb]' },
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

    const primaryMax = (save.heroRelics[snap.heroId] ?? 0) >= 1 ? 10 : 8;
    const loadoutMetrics = getLoadoutDetailedBreakdown(
      lang,
      snap.heroId,
      snap.primaryWeaponLevel,
      snap.primaryEvolved,
      primaryMax,
      st,
      inspect
    );

    const navTabs: Array<{ id: PauseTab; label: string; icon: React.ReactNode }> = [
      { id: 'specs', label: t(lang, 'charTabAttributes'), icon: <Shield className="h-4 w-4" /> },
      { id: 'loadout', label: t(lang, 'pauseLoadout'), icon: <Swords className="h-4 w-4" /> },
      { id: 'expedition', label: t(lang, 'pauseExpeditionTab'), icon: <Compass className="h-4 w-4" /> },
      { id: 'settings', label: t(lang, 'menuSettings'), icon: <Sliders className="h-4 w-4" /> },
    ];

    const idleCatalog = getHeroIdleCatalog(snap.heroId);
    const activeIdle = getHeroIdleDef(snap.heroId, snap.pauseEmote);

    return (
      <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-between p-5 md:p-8">
        {/* LEFT COLUMN: Clair Obscur Editorial Perimeter Rail & Actions */}
        <aside className="pointer-events-auto flex w-full max-w-[265px] flex-col justify-between self-stretch py-1">
          <div className="space-y-6">
            <div className="drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
              <div className="font-display text-[11px] uppercase tracking-[0.26em] text-[#c7ab76]">
                {t(lang, 'pauseTitle')} · {t(lang, `zone_${snap.zoneId}`)}
              </div>
              <h2 className="co-title-gold mt-1 font-display text-2xl md:text-3xl font-bold tracking-wide">
                {t(lang, `hero_${snap.heroId}`)}
              </h2>
              <div className="co-rule-left my-2.5 w-44" />
              <div className="font-mono-num text-xs text-[#d6be8f]">
                {t(lang, 'level')} {snap.runLevel} · {t(lang, `diff_${snap.difficulty}`)}
              </div>
            </div>

            <nav data-pad-tab-group="true" className="flex flex-col gap-1.5">
              {navTabs.map((tab) => {
                const active = pauseTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    data-pad-tab-active={active ? 'true' : 'false'}
                    onClick={() => {
                      onUiClick();
                      setPauseTab(tab.id);
                    }}
                    className={`group relative flex items-center gap-3 py-2 pl-4 pr-3 text-left font-display text-sm tracking-[0.16em] uppercase transition-all whitespace-nowrap shrink-0 ${
                      active
                        ? 'text-[#f7e2b2]'
                        : 'text-[#cfc2ab]/85 hover:text-[#f7e2b2] hover:translate-x-1'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rotate-45 bg-[#d6b676] transition-opacity ${
                        active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                      }`}
                    />
                    <span className={active ? 'text-[#e3b96c]' : 'text-[#8e806b] group-hover:text-[#d6b676]'}>
                      {tab.icon}
                    </span>
                    <span className="drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">{tab.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="space-y-2.5 pt-4">
            <button
              data-pad-default="true"
              data-pad-back="true"
              onClick={onResume}
              className="co-btn-gold w-full py-3 font-display text-sm font-bold tracking-[0.16em] uppercase transition-all"
            >
              {t(lang, 'resume')}
            </button>

            {snap.showDebugControls && (
              <div className="co-panel-stage space-y-1.5 p-2.5">
                <div className="grid grid-cols-3 gap-1">
                  <button
                    onClick={() => onJumpWave(180)}
                    className="co-btn-ghost py-1.5 text-xs font-mono-num"
                  >
                    03:00
                  </button>
                  <button
                    onClick={() => onJumpWave(360)}
                    className="co-btn-ghost py-1.5 text-xs font-mono-num"
                  >
                    06:00
                  </button>
                  <button
                    onClick={() => onJumpWave(600)}
                    className="border border-[#9c2b37]/75 bg-[#2a0f13]/90 py-1.5 text-xs font-mono-num text-[#f0a5aa] hover:bg-[#3d151a]"
                  >
                    10:00
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1 text-[11px] font-mono-num">
                  <button onClick={() => onDebugLevelUp?.(1)} className="co-btn-ghost py-1">
                    {t(lang, 'dbgAddLv')}
                  </button>
                  <button onClick={() => onDebugFillUlt?.()} className="co-btn-ghost py-1">
                    {t(lang, 'dbgUlt100')}
                  </button>
                  <button onClick={() => onDebugAddCurrency?.(1000, 25)} className="co-btn-ghost py-1">
                    {t(lang, 'dbgGoldMats')}
                  </button>
                  <button onClick={() => onDebugUnlockAll?.()} className="co-btn-ghost py-1">
                    {t(lang, 'dbgUnlockAll')}
                  </button>
                </div>
              </div>
            )}

            <button
              onClick={onAbandon}
              className="co-btn-ghost w-full py-2.5 font-display text-xs tracking-[0.16em] uppercase transition-all"
            >
              {t(lang, 'abandonRun')}
            </button>
          </div>
        </aside>

        {/* CENTER TRANSPARENT STAGE: Hero stands in luminous Astral Space, draggable + 6-pose switcher */}
        <div className="pointer-events-none hidden lg:flex flex-1 flex-col justify-end self-stretch">
          <div
            className="pointer-events-auto flex-1 cursor-grab active:cursor-grabbing"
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

          {pauseTab === 'loadout' ? (
            <div className="co-panel-stage pointer-events-auto mx-auto mb-1 flex flex-col items-center gap-1 px-6 py-2.5 text-center">
              <div className="flex items-center gap-3">
                <span className="font-display text-sm tracking-wide text-[#f2e5cb]">{detailTitle}</span>
                <span className="font-mono-num text-[11px] font-semibold text-[#e6c278]">
                  · {detailBadge}
                </span>
              </div>
              {snap.showDebugControls && (
                <div className="text-[11px] text-[#9e917d]">{t(lang, 'loadoutStageHint')}</div>
              )}
            </div>
          ) : snap.showDebugControls ? (
            <div className="co-panel-stage pointer-events-auto mx-auto mb-1 flex flex-col items-center gap-2 px-5 py-2.5">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => onCyclePauseEmote(-1)}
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
                  onClick={() => onCyclePauseEmote(1)}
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
                      onClick={() => onSelectPauseEmote(pose.id)}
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
          ) : null}
        </div>

        {/* RIGHT COLUMN: Hairline Obsidian Dossier */}
        <section
          data-ui-scroll
          className="co-panel pointer-events-auto w-full lg:w-[400px] max-h-[86vh] overflow-y-auto p-5 space-y-4"
        >
          {pauseTab === 'specs' && (
            <>
              <div className="border-b border-[#c7ab76]/20 pb-2.5">
                <div className="font-display text-[11px] uppercase tracking-[0.2em] text-[#a9987d]">
                  {t(lang, `hero_${snap.heroId}_title`)}
                </div>
                <h3 className="co-title-gold mt-0.5 font-display text-lg font-bold tracking-wider">
                  {t(lang, 'pauseSpecs')}
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                {statsRows.map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between border border-[#c7ab76]/18 bg-[#0b0909]/90 px-3 py-2"
                  >
                    <span className="text-[11px] text-[#9e917d] truncate pr-1">{row.label}</span>
                    <span className={`font-mono-num font-semibold ${row.accent ?? 'text-[#efe4cf]'}`}>
                      {row.value}
                    </span>
                  </div>
                ))}
              </div>

              <div className="border-t border-[#c7ab76]/18 pt-3 font-sans-body text-sm italic leading-relaxed text-[#cfc3ae]">
                {t(lang, `hero_${snap.heroId}_lore`)}
              </div>
            </>
          )}

          {pauseTab === 'loadout' && (
            <>
              <div className="border-b border-[#c7ab76]/20 pb-2.5">
                <h3 className="co-title-gold font-display text-lg font-bold tracking-wider">
                  {t(lang, 'pauseLoadout')}
                </h3>
                {snap.showDebugControls && (
                  <p className="mt-1 text-[11px] text-[#d6ac63]">{t(lang, 'pauseReadOnlyHint')}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="font-display text-[10px] uppercase tracking-[0.18em] text-[#9c8d77]">
                  {t(lang, 'weaponsHeaderLabel')}
                </div>
                <button
                  onClick={() => {
                    onUiClick();
                    setInspect({ kind: 'primary' });
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 text-left text-xs ${
                    inspect.kind === 'primary'
                      ? 'co-card co-card-active text-[#f6ead3]'
                      : 'co-card text-[#e5ddd0]'
                  }`}
                >
                  <span className="font-semibold">{t(lang, `hero_${snap.heroId}_weapon`)}</span>
                  <span className="font-mono-num text-[#e3bf76]">
                    Lv.{snap.primaryWeaponLevel}/{primaryMax}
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
                      className={`w-full flex items-center justify-between px-3 py-2 text-left text-xs ${
                        selected ? 'co-card co-card-active text-[#f6ead3]' : 'co-card text-[#cfc3ae]'
                      }`}
                    >
                      <span>{t(lang, `wpn_${w.id}`)}</span>
                      <span className="font-mono-num text-[#c7b392]">
                        Lv.{w.level}/8{w.evolved ? ' ★' : ''}
                      </span>
                    </button>
                  );
                })}
              </div>

              {snap.passives.length > 0 && (
                <div className="space-y-1.5">
                  <div className="font-display text-[10px] uppercase tracking-[0.18em] text-[#9c8d77]">
                    {t(lang, 'passivesHeaderLabel')}
                  </div>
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
                          className={`px-2.5 py-1 text-[11px] font-medium ${
                            selected ? 'co-card co-card-active text-[#f6ead3]' : 'co-card text-[#b9ab94]'
                          }`}
                        >
                          {t(lang, `pas_${p.id}`)}{' '}
                          <span className="font-mono-num text-[#e3bf76]">Lv.{p.level}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="border border-[#c7ab76]/28 bg-[#0b0909]/92 p-3.5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 border-b border-[#c7ab76]/20 pb-2">
                  <span className="font-display text-sm tracking-wide text-[#ebd094]">{detailTitle}</span>
                  <span className="font-mono-num text-[11px] font-semibold text-[#e6d5b8]">{detailBadge}</span>
                </div>
                <p className="text-[#d8ccb8] leading-relaxed">{detailDesc}</p>

                <div className="grid grid-cols-2 gap-1.5 pt-0.5 text-[11px]">
                  <div className="border border-[#c7ab76]/16 bg-[#110e0d] px-2.5 py-1.5">
                    <div className="text-[10px] text-[#9e917d]">{t(lang, 'statDmgLabel')}</div>
                    <div className="mt-0.5 font-mono-num font-semibold text-[#f0cfa0]">
                      {loadoutMetrics.dmgText}
                    </div>
                  </div>
                  <div className="border border-[#c7ab76]/16 bg-[#110e0d] px-2.5 py-1.5">
                    <div className="text-[10px] text-[#9e917d]">{t(lang, 'statCooldownLabel')}</div>
                    <div className="mt-0.5 font-mono-num font-semibold text-[#efe4cf]">
                      {loadoutMetrics.cdText}
                    </div>
                  </div>
                  <div className="col-span-2 border border-[#c7ab76]/16 bg-[#110e0d] px-2.5 py-1.5">
                    <div className="text-[10px] text-[#9e917d]">{t(lang, 'statRangeCountLabel')}</div>
                    <div className="mt-0.5 font-mono-num font-semibold text-[#d7cbb6]">
                      {loadoutMetrics.areaCountText}
                    </div>
                  </div>
                  <div className="col-span-2 border border-[#c7ab76]/16 bg-[#110e0d] px-2.5 py-1.5">
                    <div className="text-[10px] text-[#9e917d]">{t(lang, 'statNextLevelLabel')}</div>
                    <div className="mt-0.5 font-mono-num font-semibold text-[#9fc29b]">
                      {loadoutMetrics.nextLevelText}
                    </div>
                  </div>
                </div>

                <div className="border-t border-[#c7ab76]/18 pt-2 space-y-1 text-[11px]">
                  <div>
                    <span className="text-[#9e917d]">{t(lang, 'levelScalingLabel')}: </span>
                    <span className="text-[#efe4cf]">{detailScaling}</span>
                  </div>
                  {detailSynergy && (
                    <div>
                      <span className="text-[#9e917d]">{t(lang, 'evolutionPair')}: </span>
                      <span className="text-[#e3bf76]">{detailSynergy}</span>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {pauseTab === 'expedition' && (
            <>
              <div className="border-b border-[#c7ab76]/20 pb-2.5">
                <h3 className="co-title-gold font-display text-lg font-bold tracking-wider">
                  {t(lang, 'pauseExpeditionTitle')}
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs font-mono-num">
                <div className="border border-[#c7ab76]/18 bg-[#0b0909]/90 p-3">
                  <div className="text-[10px] text-[#9e917d]">{t(lang, 'waveTime')}</div>
                  <div className="mt-0.5 text-base font-bold text-[#f2e5cb]">
                    {`${String(Math.floor(snap.runTime / 60)).padStart(2, '0')}:${String(
                      Math.floor(snap.runTime % 60)
                    ).padStart(2, '0')}`}
                  </div>
                </div>
                <div className="border border-[#c7ab76]/18 bg-[#0b0909]/90 p-3">
                  <div className="text-[10px] text-[#9e917d]">{t(lang, 'kills')}</div>
                  <div className="mt-0.5 text-base font-bold text-[#f2e5cb]">{snap.kills}</div>
                </div>
                <div className="border border-[#c7ab76]/18 bg-[#0b0909]/90 p-3">
                  <div className="text-[10px] text-[#9e917d]">{t(lang, 'gold')}</div>
                  <div className="mt-0.5 text-base font-bold text-[#e6c278]">+{snap.runGold}g</div>
                </div>
                <div className="border border-[#c7ab76]/18 bg-[#0b0909]/90 p-3">
                  <div className="text-[10px] text-[#9e917d]">Space</div>
                  <div className="mt-0.5 text-xs font-semibold text-[#e6c278] truncate">
                    {t(lang, snap.spaceAbilityKey)}
                  </div>
                </div>
              </div>

              <div className="border border-[#c7ab76]/20 bg-[#0b0909]/92 p-3.5 text-xs leading-relaxed text-[#cfc3ae]">
                {t(lang, 'saveInRunOnlyHint')}
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <button
                  onClick={() => {
                    onUiClick();
                    onRestart();
                  }}
                  className="co-btn-gold flex items-center justify-center gap-2 py-2.5 font-display text-xs font-bold tracking-wider uppercase"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{t(lang, 'restartRunBtn')}</span>
                </button>
                <button
                  onClick={() => {
                    onUiClick();
                    onAbandon();
                  }}
                  className="co-btn-ghost py-2.5 font-display text-xs tracking-wider uppercase"
                >
                  {t(lang, 'abandonRun')}
                </button>
              </div>
            </>
          )}

          {pauseTab === 'settings' && (
            <>
              <div className="border-b border-[#c7ab76]/20 pb-2.5">
                <h3 className="co-title-gold font-display text-lg font-bold tracking-wider">
                  {t(lang, 'menuSettings')}
                </h3>
              </div>

              <SettingsPanel
                save={save}
                onUpdateSave={onUpdateSave}
                onUiClick={onUiClick}
                inPause
              />
            </>
          )}
        </section>
      </div>
    );
  }

  if (snap.phase === 'VICTORY' || snap.phase === 'GAMEOVER') {
    const isWin = snap.phase === 'VICTORY';
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-4"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(12, 10, 10, 0.56) 0%, rgba(6, 5, 6, 0.93) 100%)',
        }}
      >
        <div className="co-panel w-full max-w-md p-7 text-center">
          <h2
            className={`font-display text-3xl font-bold tracking-wider ${
              isWin ? 'co-title-gold' : 'text-[#d9616c]'
            }`}
          >
            {isWin
              ? snap.difficulty === 5
                ? t(lang, 'victoryTrue')
                : t(lang, 'victoryTitle')
              : snap.undeadState
              ? t(lang, 'defeatUndead')
              : t(lang, 'defeatTitle')}
          </h2>
          <div className="co-rule mx-auto my-3.5 w-48" />
          <div className="mt-4 grid grid-cols-3 gap-2 border border-[#c7ab76]/20 bg-[#0b0909]/92 p-3.5 text-xs font-mono-num">
            <div>
              <div className="text-[#9e917d]">{t(lang, 'level')}</div>
              <div className="mt-0.5 text-base font-bold text-[#d4c2a3]">{snap.runLevel}</div>
            </div>
            <div>
              <div className="text-[#9e917d]">{t(lang, 'kills')}</div>
              <div className="mt-0.5 text-base font-bold text-[#f2e5cb]">{snap.kills}</div>
            </div>
            <div>
              <div className="text-[#9e917d]">{t(lang, 'gold')}</div>
              <div className="mt-0.5 text-base font-bold text-[#e6c278]">+{snap.runGold}</div>
            </div>
          </div>
          {onSavePostRunSlot && (
            <div className="mt-4 border border-[#c7ab76]/22 bg-[#0b0909]/88 px-3.5 py-3 text-xs">
              <div className="font-display text-[11px] uppercase tracking-[0.16em] text-[#d4b67d]">
                {t(lang, 'saveRunSlotsTitle')}
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {[1, 2, 3].map((slotId) => {
                  const isSavedHere = savedPostRunSlot === slotId;
                  return (
                    <button
                      key={slotId}
                      type="button"
                      onClick={() => {
                        onUiClick();
                        onSavePostRunSlot(slotId);
                        setSavedPostRunSlot(slotId);
                      }}
                      className={`py-1.5 font-display text-[11px] tracking-wider uppercase transition-all ${
                        isSavedHere ? 'co-btn-gold font-bold' : 'co-btn-ghost'
                      }`}
                    >
                      {t(lang, 'saveSlotLabel')} {slotId}
                    </button>
                  );
                })}
              </div>
              {savedPostRunSlot !== null && (
                <div className="mt-2 font-mono-num text-[11px] text-[#9fc29b]">
                  {t(lang, 'savedToast')} {savedPostRunSlot}
                </div>
              )}
            </div>
          )}

          <div className="mt-5 flex gap-3">
            <button
              data-pad-back="true"
              onClick={onAbandon}
              className="co-btn-ghost flex-1 py-2.5 font-display text-xs tracking-[0.16em] uppercase"
            >
              {t(lang, 'returnHub')}
            </button>
            <button
              data-pad-default="true"
              onClick={onRestart}
              className="co-btn-gold flex-1 py-2.5 font-display text-xs font-bold tracking-[0.16em] uppercase"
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
