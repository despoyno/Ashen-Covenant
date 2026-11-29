import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Save, Shield, Sliders, Swords, Trash2 } from 'lucide-react';
import type {
  HeroId,
  HudSnapshot,
  Language,
  PassiveId,
  PauseEmoteKind,
  PauseStatsSummary,
  SaveData,
  SaveSlotMeta,
  SecondaryWeaponId,
  UpgradeChoice,
} from '../core/types';
import { deleteSaveSlot, listSaveSlots, saveToSlot } from '../core/SaveManager';
import { t } from '../i18n/translations';
import { getHeroIdleCatalog, getHeroIdleDef } from '../models/HeroAnimConfig';
import type { ShowcaseItemKey } from '../models/WeaponShowcaseModels';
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
  onCyclePauseEmote: (dir: -1 | 1) => void;
  onSelectPauseEmote: (poseId: PauseEmoteKind) => void;
  onSetPauseInspectItem: (itemKey: ShowcaseItemKey | null) => void;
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

  // Passive breakdown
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
  onCyclePauseEmote,
  onSelectPauseEmote,
  onSetPauseInspectItem,
  onUiClick,
}) => {
  const [pauseTab, setPauseTab] = useState<PauseTab>('specs');
  const [inspect, setInspect] = useState<InspectTarget>({ kind: 'primary' });
  const [slots, setSlots] = useState<SaveSlotMeta[]>(() => listSaveSlots());
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const pauseDragRef = useRef<{ active: boolean; lastX: number }>({ active: false, lastX: 0 });
  const prevPhaseRef = useRef(snap.phase);

  useEffect(() => {
    if (snap.phase === 'PAUSED' && prevPhaseRef.current !== 'PAUSED') {
      setPauseTab('specs');
      setInspect({ kind: 'primary' });
      setSlots(listSaveSlots());
      setSaveToast(null);
    } else if (snap.phase === 'PAUSED') {
      setSlots(listSaveSlots());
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
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/80 p-4">
        <div className="df-panel w-full max-w-3xl rounded-xl p-6">
          <h2 className="font-display text-xl font-bold text-[#e5be74] text-center">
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
                  className="df-btn-iron flex flex-col justify-between rounded-lg p-4 text-left transition-all"
                >
                  <div>
                    <div className="text-[11px] font-mono-num text-[#9c8e78]">
                      {ch.kind.toUpperCase()} · Lv.{ch.nextLevel}/{ch.maxLevel}
                    </div>
                    <div className="mt-1 font-display text-base font-bold text-[#efe4cf]">
                      {t(lang, titleKey)}
                    </div>
                    <p className="mt-2 text-xs text-[#b7aa94] leading-relaxed">{t(lang, descKey)}</p>
                  </div>
                  <div className="mt-4 text-xs font-semibold text-[#dfb76d]">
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
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/80 p-4">
        <div className="df-panel w-full max-w-md rounded-xl p-6 text-center">
          <h2 className="font-display text-xl font-bold text-[#e5be74]">{t(lang, 'chestOpened')}</h2>
          <div className="mt-4 space-y-2 text-sm text-[#e8decb]">
            <div className="font-mono-num text-[#dfb76d]">
              +{snap.chestReward.gold} {t(lang, 'gold')}
            </div>
            {snap.chestReward.materials.map((m) => (
              <div key={m.id} className="font-mono-num text-xs text-[#c7b59a]">
                +{m.amount} {t(lang, `mat_${m.id}`)}
              </div>
            ))}
            {snap.chestReward.evolvedWeapons.map((ew) => (
              <div
                key={ew}
                className="mt-2 rounded border border-[#b88f4c]/55 bg-[#2a1f12] px-3 py-1.5 text-xs font-bold text-[#f0cf88]"
              >
                {t(lang, 'evolutionUnlocked')}:{' '}
                {t(lang, ew.startsWith('hero_') ? `${ew}_weapon` : `wpn_${ew}`)}
              </div>
            ))}
          </div>
          <button
            onClick={onClaimChest}
            className="df-btn-brass mt-6 w-full rounded-lg py-2.5 text-sm font-bold transition-all"
          >
            {t(lang, 'claim')}
          </button>
        </div>
      </div>
    );
  }

  if (snap.storyLoreKey) {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/82 p-4">
        <div className="df-panel w-full max-w-lg rounded-xl p-6 text-center">
          <h2 className="font-display text-xl font-bold text-[#e5be74]">{t(lang, 'storyTitle')}</h2>
          <p className="mt-4 text-sm leading-relaxed text-[#ddd1bc]">{t(lang, snap.storyLoreKey)}</p>
          <button
            onClick={onClaimStoryRelic}
            className="df-btn-brass mt-6 w-full rounded-lg py-2.5 text-sm font-bold transition-all"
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
      { id: 'save', label: t(lang, 'menuSave'), icon: <Save className="h-4 w-4" /> },
      { id: 'settings', label: t(lang, 'menuSettings'), icon: <Sliders className="h-4 w-4" /> },
    ];

    const idleCatalog = getHeroIdleCatalog(snap.heroId);
    const activeIdle = getHeroIdleDef(snap.heroId, snap.pauseEmote);

    return (
      <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-between p-4 md:p-8">
        {/* LEFT COLUMN: Dark Fantasy Iron Navigation & Actions */}
        <aside className="pointer-events-auto flex w-full max-w-[270px] flex-col justify-between self-stretch py-2">
          <div className="space-y-4">
            <div className="border-b border-[#7c5f35]/40 pb-3">
              <div className="text-[11px] uppercase tracking-[0.18em] text-[#a3947c]">
                {t(lang, 'pauseTitle')} · {t(lang, `zone_${snap.zoneId}`)}
              </div>
              <h2 className="mt-1 font-display text-2xl font-bold text-[#efe4cf]">
                {t(lang, `hero_${snap.heroId}`)}
              </h2>
              <div className="mt-0.5 font-mono-num text-xs text-[#d6ac63]">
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
                    className={`w-full flex items-center gap-3 rounded-lg border px-4 py-2.5 text-left text-sm font-medium transition-all active:translate-y-px ${
                      active
                        ? 'border-[#b88f4c]/85 bg-[#2a2115] text-[#f3e6cf] df-bevel'
                        : 'border-[#7c5f35]/30 bg-[#14110f]/92 text-[#b6a994] hover:border-[#b88f4c]/55 hover:text-[#ebe0cb]'
                    }`}
                  >
                    <span className={active ? 'text-[#e3b96c]' : 'text-[#8e806b]'}>{tab.icon}</span>
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="space-y-2 pt-4">
            <button
              onClick={onResume}
              className="df-btn-brass w-full rounded-lg py-3 text-sm font-bold tracking-wide transition-all"
            >
              {t(lang, 'resume')}
            </button>

            {snap.showDebugControls && (
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  onClick={() => onJumpWave(180)}
                  className="df-btn-iron rounded py-1.5 text-xs font-mono-num"
                >
                  03:00
                </button>
                <button
                  onClick={() => onJumpWave(360)}
                  className="df-btn-iron rounded py-1.5 text-xs font-mono-num"
                >
                  06:00
                </button>
                <button
                  onClick={() => onJumpWave(600)}
                  className="rounded border border-[#8c2630]/75 bg-[#311317] py-1.5 text-xs font-mono-num text-[#ebaba8] hover:bg-[#44191f] active:translate-y-px"
                >
                  10:00
                </button>
              </div>
            )}

            <button
              onClick={onAbandon}
              className="df-btn-iron w-full rounded-lg py-2.5 text-xs font-medium transition-all"
            >
              {t(lang, 'abandonRun')}
            </button>
          </div>
        </aside>

        {/* CENTER TRANSPARENT STAGE: Hero stands unarmed in Idle (weapons materialize on poses 5 & 6), draggable + 6-pose switcher */}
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
            <div className="pointer-events-auto mx-auto mb-1 flex flex-col items-center gap-1 rounded-xl border border-[#7c5f35]/55 bg-[#120f0d]/92 px-5 py-2.5 text-center df-bevel">
              <div className="flex items-center gap-2.5">
                <span className="font-display text-sm font-bold text-[#efe4cf]">{detailTitle}</span>
                <span className="rounded border border-[#b88f4c]/45 bg-[#241b11] px-2 py-0.5 font-mono-num text-[11px] font-semibold text-[#dfb76d]">
                  {detailBadge}
                </span>
              </div>
              <div className="text-[11px] text-[#9e917d]">{t(lang, 'loadoutStageHint')}</div>
            </div>
          ) : (
            <div className="pointer-events-auto mx-auto mb-1 flex flex-col items-center gap-2 rounded-xl border border-[#7c5f35]/55 bg-[#120f0d]/92 px-4 py-2.5 df-bevel">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => onCyclePauseEmote(-1)}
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
                  onClick={() => onCyclePauseEmote(1)}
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
                      onClick={() => onSelectPauseEmote(pose.id)}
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
          )}
        </div>

        {/* RIGHT COLUMN: Selected Forged-Iron Tab Content */}
        <section
          data-ui-scroll
          className="df-panel pointer-events-auto w-full lg:w-[400px] max-h-[86vh] overflow-y-auto rounded-xl p-5 space-y-4"
        >
          {pauseTab === 'specs' && (
            <>
              <div className="border-b border-[#7c5f35]/35 pb-2.5">
                <div className="text-[11px] uppercase tracking-wider text-[#a3947c]">
                  {t(lang, `hero_${snap.heroId}_title`)}
                </div>
                <h3 className="font-display text-lg font-bold text-[#efe4cf]">
                  {t(lang, 'pauseSpecs')}
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                {statsRows.map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between rounded-lg border border-[#7c5f35]/28 bg-[#1a1612] px-3 py-2"
                  >
                    <span className="text-[11px] text-[#9e917d] truncate pr-1">{row.label}</span>
                    <span className={`font-mono-num font-semibold ${row.accent ?? 'text-[#efe4cf]'}`}>
                      {row.value}
                    </span>
                  </div>
                ))}
              </div>

              <div className="rounded-lg border border-[#7c5f35]/28 bg-[#16120f] p-3 text-xs leading-relaxed text-[#cfc3ae]">
                {t(lang, `hero_${snap.heroId}_lore`)}
              </div>
            </>
          )}

          {pauseTab === 'loadout' && (
            <>
              <div className="border-b border-[#7c5f35]/35 pb-2.5">
                <h3 className="font-display text-lg font-bold text-[#efe4cf]">
                  {t(lang, 'pauseLoadout')}
                </h3>
                <p className="mt-1 text-[11px] text-[#d6ac63]">{t(lang, 'pauseReadOnlyHint')}</p>
              </div>

              <div className="space-y-1.5">
                <div className="text-[10px] uppercase tracking-[0.14em] text-[#9c8d77]">
                  {t(lang, 'weaponsHeaderLabel')}
                </div>
                <button
                  onClick={() => {
                    onUiClick();
                    setInspect({ kind: 'primary' });
                  }}
                  className={`w-full flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                    inspect.kind === 'primary'
                      ? 'border-[#b88f4c] bg-[#2a2013] text-[#f5ecda]'
                      : 'border-[#7c5f35]/30 bg-[#1a1612] text-[#e5ddd0] hover:border-[#b88f4c]/60'
                  }`}
                >
                  <span className="font-semibold">{t(lang, `hero_${snap.heroId}_weapon`)}</span>
                  <span className="font-mono-num text-[#d9b26a]">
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
                      className={`w-full flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                        selected
                          ? 'border-[#b88f4c] bg-[#2a2013] text-[#efe4cf]'
                          : 'border-[#7c5f35]/30 bg-[#1a1612] text-[#cfc3ae] hover:border-[#b88f4c]/60'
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
                  <div className="text-[10px] uppercase tracking-[0.14em] text-[#9c8d77]">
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
                          className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                            selected
                              ? 'border-[#b88f4c] bg-[#2b2114] text-[#f3e6cf]'
                              : 'border-[#7c5f35]/35 bg-[#1a1612] text-[#b9ab94] hover:border-[#b88f4c]/60'
                          }`}
                        >
                          {t(lang, `pas_${p.id}`)}{' '}
                          <span className="font-mono-num text-[#d6ac63]">Lv.{p.level}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="rounded-lg border border-[#7c5f35]/50 bg-[#16120e] p-3.5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 border-b border-[#7c5f35]/28 pb-2">
                  <span className="font-display text-sm font-bold text-[#dfb76d]">{detailTitle}</span>
                  <span className="font-mono-num text-[11px] font-semibold text-[#e6d5b8]">{detailBadge}</span>
                </div>
                <p className="text-[#d8ccb8] leading-relaxed">{detailDesc}</p>

                <div className="grid grid-cols-2 gap-1.5 pt-0.5 text-[11px]">
                  <div className="rounded border border-[#7c5f35]/28 bg-[#1c1713] px-2.5 py-1.5">
                    <div className="text-[10px] text-[#9e917d]">{t(lang, 'statDmgLabel')}</div>
                    <div className="mt-0.5 font-mono-num font-semibold text-[#f0cfa0]">
                      {loadoutMetrics.dmgText}
                    </div>
                  </div>
                  <div className="rounded border border-[#7c5f35]/28 bg-[#1c1713] px-2.5 py-1.5">
                    <div className="text-[10px] text-[#9e917d]">{t(lang, 'statCooldownLabel')}</div>
                    <div className="mt-0.5 font-mono-num font-semibold text-[#efe4cf]">
                      {loadoutMetrics.cdText}
                    </div>
                  </div>
                  <div className="col-span-2 rounded border border-[#7c5f35]/28 bg-[#1c1713] px-2.5 py-1.5">
                    <div className="text-[10px] text-[#9e917d]">{t(lang, 'statRangeCountLabel')}</div>
                    <div className="mt-0.5 font-mono-num font-semibold text-[#d7cbb6]">
                      {loadoutMetrics.areaCountText}
                    </div>
                  </div>
                  <div className="col-span-2 rounded border border-[#7c5f35]/28 bg-[#1c1713] px-2.5 py-1.5">
                    <div className="text-[10px] text-[#9e917d]">{t(lang, 'statNextLevelLabel')}</div>
                    <div className="mt-0.5 font-mono-num font-semibold text-[#9fc29b]">
                      {loadoutMetrics.nextLevelText}
                    </div>
                  </div>
                </div>

                <div className="border-t border-[#7c5f35]/28 pt-2 space-y-1 text-[11px]">
                  <div>
                    <span className="text-[#9e917d]">{t(lang, 'levelScalingLabel')}: </span>
                    <span className="text-[#efe4cf]">{detailScaling}</span>
                  </div>
                  {detailSynergy && (
                    <div>
                      <span className="text-[#9e917d]">{t(lang, 'evolutionPair')}: </span>
                      <span className="text-[#d6b684]">{detailSynergy}</span>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {pauseTab === 'save' && (
            <>
              <div className="border-b border-[#7c5f35]/35 pb-2.5">
                <h3 className="font-display text-lg font-bold text-[#efe4cf]">
                  {t(lang, 'saveLoadTitle')}
                </h3>
                {saveToast && <div className="mt-1 text-xs font-medium text-[#dfb76d]">{saveToast}</div>}
              </div>

              <div className="space-y-3">
                {slots.map((slot) => (
                  <div
                    key={slot.slotId}
                    className="rounded-lg border border-[#7c5f35]/35 bg-[#191511] p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between border-b border-[#7c5f35]/25 pb-2">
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
                      <div className="py-2.5 text-[#8a7d6a]">{t(lang, 'emptySlot')}</div>
                    ) : (
                      <div className="mt-2 space-y-0.5 text-[#cfc3ae]">
                        <div className="font-semibold text-[#dfb76d]">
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
                        className="df-btn-brass flex-1 flex items-center justify-center gap-1.5 rounded-lg py-2 font-bold transition-all"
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
                          className="df-btn-iron rounded-lg px-2.5 py-2 hover:text-[#df727c] transition-colors"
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
              <div className="border-b border-[#7c5f35]/35 pb-2.5">
                <h3 className="font-display text-lg font-bold text-[#efe4cf]">
                  {t(lang, 'menuSettings')}
                </h3>
              </div>

              <div className="space-y-3 text-xs">
                <button
                  onClick={() => {
                    onUiClick();
                    onUpdateSave((p) => ({ ...p, language: p.language === 'ru' ? 'en' : 'ru' }));
                  }}
                  className="df-btn-iron w-full flex items-center justify-between rounded-lg px-3.5 py-2.5 transition-colors"
                >
                  <span className="text-[#9e917d]">{t(lang, 'settingLanguage')}</span>
                  <span className="font-semibold text-[#efe4cf]">
                    {save.language === 'ru' ? 'Русский (RU)' : 'English (EN)'}
                  </span>
                </button>

                <div className="rounded-lg border border-[#7c5f35]/35 bg-[#191511] px-3.5 py-2.5">
                  <div className="flex items-center justify-between text-[#9e917d]">
                    <span>{t(lang, 'settingVolume')}</span>
                    <span className="font-mono-num font-semibold text-[#e5be74]">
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
                    className="mt-2 w-full accent-[#b88f4c] cursor-pointer"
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
                  className="df-btn-iron w-full flex items-center justify-between rounded-lg px-3.5 py-2.5 transition-colors"
                >
                  <span className="text-[#9e917d]">{t(lang, 'fpsLimitSetting')}</span>
                  <span className="font-mono-num font-semibold text-[#d6ac63]">
                    {save.fpsLimit === 0 ? t(lang, 'fpsUncapped') : `${save.fpsLimit} FPS`}
                  </span>
                </button>

                <button
                  onClick={() => {
                    onUiClick();
                    onUpdateSave((p) => ({ ...p, ultCutsceneEnabled: !p.ultCutsceneEnabled }));
                  }}
                  className="df-btn-iron w-full flex items-center justify-between rounded-lg px-3.5 py-2.5 transition-colors"
                >
                  <span className="text-[#9e917d]">{t(lang, 'settingCutscene')}</span>
                  <span className="font-semibold text-[#efe4cf]">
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
                      ? 'border-[#8aa88e]/65 bg-[#1b241c]'
                      : 'df-btn-iron'
                  }`}
                >
                  <span className="text-[#9e917d]">{t(lang, 'settingInvuln')}</span>
                  <span className="font-semibold text-[#efe4cf]">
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
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/82 p-4">
        <div className="df-panel w-full max-w-md rounded-xl p-6 text-center">
          <h2 className={`font-display text-2xl font-bold ${isWin ? 'text-[#e5be74]' : 'text-[#cf5b67]'}`}>
            {isWin
              ? snap.difficulty === 5
                ? t(lang, 'victoryTrue')
                : t(lang, 'victoryTitle')
              : snap.undeadState
              ? t(lang, 'defeatUndead')
              : t(lang, 'defeatTitle')}
          </h2>
          <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-[#7c5f35]/35 bg-[#191511] p-3 text-xs font-mono-num">
            <div>
              <div className="text-[#9e917d]">{t(lang, 'level')}</div>
              <div className="mt-0.5 text-base font-bold text-[#c7b392]">{snap.runLevel}</div>
            </div>
            <div>
              <div className="text-[#9e917d]">{t(lang, 'kills')}</div>
              <div className="mt-0.5 text-base font-bold text-[#efe4cf]">{snap.kills}</div>
            </div>
            <div>
              <div className="text-[#9e917d]">{t(lang, 'gold')}</div>
              <div className="mt-0.5 text-base font-bold text-[#dfb76d]">+{snap.runGold}</div>
            </div>
          </div>
          <div className="mt-5 flex gap-3">
            <button
              onClick={onAbandon}
              className="df-btn-iron flex-1 rounded-lg py-2.5 text-sm font-medium"
            >
              {t(lang, 'returnHub')}
            </button>
            <button
              onClick={onRestart}
              className="df-btn-brass flex-1 rounded-lg py-2.5 text-sm font-bold"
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
