import React, { useEffect, useRef, useState } from 'react';
import { Flame, Maximize2, Minimize2, Pause, Shield, Skull, Sparkles, Wind, Wrench, ZoomIn, ZoomOut } from 'lucide-react';
import type { HudSnapshot, Language } from '../core/types';
import { t } from '../i18n/translations';
import { UNIVERSAL_WEAPONS } from '../systems/CraftingSystem';
import { isFullscreenActive, isFullscreenSupported, subscribeFullscreenChange, toggleFullscreen } from '../systems/Fullscreen';
import {
  AstralRuleOrnament,
  BarFiligreeCap,
  CornerFiligree,
  GildedUnderlineOrnament,
  MedallionFiligreeFrame,
} from './Ornaments';

interface HudViewProps {
  snap: HudSnapshot;
  lang: Language;
  onPause: () => void;
  onToggleInvuln: () => void;
  onJumpWave: (sec: number) => void;
  onAdjustZoom: (delta: number) => void;
  onDebugLevelUp: (levels?: number) => void;
  onDebugFillUlt: () => void;
  onDebugHealFull: () => void;
  onDebugKillAllMobs: () => void;
  onDebugSpawn: (kind: 'mob' | 'elite' | 'chest' | 'altar') => void;
  onDebugAddCurrency: (gold: number, mats: number) => void;
  onDebugUnlockAll: () => void;
  onDebugSetTimeScale: (scale: number) => void;
}

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function useSmoothedNumber(target: number, decimals = 0): number {
  const [display, setDisplay] = useState(target);
  const curRef = useRef(target);
  const targetRef = useRef(target);
  const rafRef = useRef(0);

  targetRef.current = target;

  useEffect(() => {
    const step = () => {
      const diff = targetRef.current - curRef.current;
      const threshold = decimals > 0 ? 0.005 : 0.25;
      if (Math.abs(diff) <= threshold) {
        curRef.current = targetRef.current;
        setDisplay(targetRef.current);
        rafRef.current = 0;
        return;
      }
      curRef.current += diff * 0.22;
      const factor = Math.pow(10, decimals);
      setDisplay(Math.round(curRef.current * factor) / factor);
      rafRef.current = requestAnimationFrame(step);
    };

    if (!rafRef.current && Math.abs(targetRef.current - curRef.current) > (decimals > 0 ? 0.005 : 0.25)) {
      rafRef.current = requestAnimationFrame(step);
    }
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, [target, decimals]);

  return display;
}

export const HudView: React.FC<HudViewProps> = ({
  snap,
  lang,
  onPause,
  onToggleInvuln,
  onJumpWave,
  onAdjustZoom,
  onDebugLevelUp,
  onDebugFillUlt,
  onDebugHealFull,
  onDebugKillAllMobs,
  onDebugSpawn,
  onDebugAddCurrency,
  onDebugUnlockAll,
  onDebugSetTimeScale,
}) => {
  const [debugCollapsed, setDebugCollapsed] = useState(false);
  const [isFs, setIsFs] = useState(() => isFullscreenActive());
  const fsSupported = isFullscreenSupported();

  useEffect(() => subscribeFullscreenChange(setIsFs), []);

  const smoothHp = useSmoothedNumber(snap.hp, 0);
  const smoothXp = useSmoothedNumber(snap.xp, 0);
  const smoothKills = useSmoothedNumber(snap.kills, 0);
  const smoothGold = useSmoothedNumber(snap.runGold, 0);
  const smoothFlow = useSmoothedNumber(snap.flowMult ?? 1, 2);

  if (snap.phase === 'PAUSED' || snap.phase === 'VICTORY' || snap.phase === 'GAMEOVER') {
    return null;
  }

  const xpPct = Math.min(100, Math.round((smoothXp / Math.max(1, snap.xpToNext)) * 100));
  const hpPct = Math.min(100, Math.round((smoothHp / Math.max(1, snap.maxHp)) * 100));
  const dashPct = Math.round((1 - snap.dashCooldownRatio) * 100);
  const dashReady = snap.dashCooldownRatio <= 0.01;
  const ultReady = snap.ultCharge >= 100;
  const flowPct = Math.max(0, Math.min(100, Math.round((snap.flowProgress ?? 0) * 100)));
  const flowHot = smoothFlow >= 2.0;
  const hovered = snap.hoveredEntity;

  const universalWeaponDef = snap.equippedUniversalWeapon
    ? UNIVERSAL_WEAPONS.find((w) => w.id === snap.equippedUniversalWeapon)
    : undefined;
  const primaryWeaponLabel = universalWeaponDef
    ? lang === 'ru'
      ? universalWeaponDef.nameRu.split(' (')[0]
      : universalWeaponDef.nameEn.split(' (')[0]
    : t(lang, `hero_${snap.heroId}_weapon`);

  const bannerKey = snap.cutsceneTextKey ?? snap.narrativeKey;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between">
      {/* Gilded Gothic-Astral Corner Filigree Anchors */}
      <CornerFiligree corner="tl" className="fixed left-2.5 top-2.5 z-20 opacity-90" />
      <CornerFiligree corner="tr" className="fixed right-2.5 top-2.5 z-20 opacity-90" />
      <CornerFiligree corner="bl" className="fixed bottom-2.5 left-2.5 z-20 opacity-90" />
      <CornerFiligree corner="br" className="fixed bottom-2.5 right-2.5 z-20 opacity-90" />

      {/* Ultra-slim Hairline XP Filament along very top edge */}
      <div className="fixed top-0 left-0 right-0 z-20 h-[2px] bg-[#16120e]/85">
        <div
          className="h-full bg-gradient-to-r from-[#7d5e2e] via-[#caa15a] to-[#f4d794] transition-[width] duration-150"
          style={{ width: `${xpPct}%` }}
        />
      </div>

      {/* TOP CORNERS & CENTER BOSS / STORY LINE (Clair Obscur Sparse Elegance) */}
      <div className="relative flex w-full items-start justify-between px-4 pt-3.5 md:px-7 md:pt-5">
        {/* Top-Left Minimalist Counters */}
        <div className="flex flex-col gap-1.5 drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
          <div className="flex items-baseline gap-3 text-xs md:text-sm">
            <span className="font-mono-num text-base md:text-lg font-bold tracking-wider text-[#efe5d0]">
              {formatTime(snap.runTime)}
            </span>
            <span className="h-2.5 w-px bg-[#c4a162]/45" />
            <span className="font-display tracking-wider text-[#c9b99c]">
              {t(lang, 'level')} <strong className="font-mono-num text-[#e6c37a]">{snap.runLevel}</strong>
            </span>
            <span className="h-2.5 w-px bg-[#c4a162]/45" />
            <span className="font-mono-num text-[#d8ccb5]">
              {Math.round(smoothKills)} <span className="text-[10px] uppercase tracking-widest text-[#9c8e78]">{t(lang, 'kills')}</span>
            </span>
            <span className="h-2.5 w-px bg-[#c4a162]/45" />
            <span className="font-mono-num text-[#dfc07a]">{Math.round(smoothGold)}g</span>
          </div>
          <GildedUnderlineOrnament className="opacity-90" />

          <div className="flex flex-wrap items-center gap-2">
            {snap.cursesEnabled && (
              <span className="inline-flex items-center gap-1 border border-[#9c2b37]/75 bg-[#2a0f13]/85 px-2 py-0.5 font-mono-num text-[10px] font-bold tracking-wider text-[#f09ca3]">
                <Skull className="h-3 w-3" />
                {t(lang, 'curseActiveBadge')}
              </span>
            )}
            {snap.arcaneSurgeTimer > 0 && (
              <span className="inline-flex items-center gap-1 border border-[#b88f4c]/55 bg-[#23190f]/85 px-2 py-0.5 font-mono-num text-[10px] text-[#ecd08f]">
                <Sparkles className="h-3 w-3" />
                {t(lang, 'surgeActive')} {snap.arcaneSurgeTimer.toFixed(1)}s
              </span>
            )}
            {snap.activeDebuffWarning && (
              <span className="text-xs font-medium italic text-[#e3866a]">
                {(() => {
                  const [dType, dPct] = snap.activeDebuffWarning.split(':');
                  return dPct ? `${t(lang, `debuff_${dType}`)} (${dPct}%)` : snap.activeDebuffWarning;
                })()}
              </span>
            )}
          </div>
        </div>

        {/* Top-Center: Clair Obscur Boss Gauge, Story Subtitle & Target Inspector */}
        <div className="pointer-events-none absolute left-1/2 top-4 -translate-x-1/2 flex w-full max-w-[540px] flex-col items-center gap-2 px-4">
          {snap.bossInfo && (
            <div className="w-full max-w-[510px] text-center drop-shadow-[0_3px_12px_rgba(0,0,0,0.95)]">
              <AstralRuleOrnament compact className="mx-auto mb-0.5 opacity-85" />
              <div className="flex items-baseline justify-between px-9 text-xs">
                <span className="font-display tracking-[0.16em] uppercase text-[#efe3cd]">
                  {t(lang, snap.bossInfo.nameKey)}
                  {snap.bossInfo.maxPhases > 1 ? ` · ${snap.bossInfo.phase}/${snap.bossInfo.maxPhases}` : ''}
                </span>
                <span className="font-mono-num text-[11px] text-[#d6b7b7]">
                  {snap.bossInfo.hp} / {snap.bossInfo.maxHp}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-1">
                <BarFiligreeCap side="left" tone="crimson" />
                <div className="h-[7px] flex-1 overflow-hidden border border-[#9e313d]/85 bg-[#0a0607]/92">
                  <div
                    className="h-full bg-gradient-to-r from-[#6d1822] via-[#ac2b38] to-[#df515c] transition-[width] duration-100"
                    style={{
                      width: `${Math.max(0, Math.min(100, (snap.bossInfo.hp / Math.max(1, snap.bossInfo.maxHp)) * 100))}%`,
                    }}
                  />
                </div>
                <BarFiligreeCap side="right" tone="crimson" />
              </div>
              <AstralRuleOrnament compact className="mx-auto mt-0.5 opacity-75" />
            </div>
          )}

          {bannerKey && (
            <div className="flex flex-col items-center text-center drop-shadow-[0_2px_12px_rgba(0,0,0,0.98)]">
              <AstralRuleOrnament className="mb-1 opacity-85" />
              <p className="max-w-xl font-sans-body text-sm md:text-base italic tracking-wide text-[#f2e6cf]">
                {t(lang, bannerKey)}
              </p>
              <AstralRuleOrnament compact className="mt-1 opacity-65" />
            </div>
          )}

          {hovered && (
            <div className="w-full max-w-[300px] border-t border-b border-[#b89558]/40 bg-[#0a0808]/88 px-3 py-1">
              <div className="flex items-center justify-between gap-2 text-[11px] text-[#efe4cf]">
                <span className="font-display tracking-wide truncate">
                  {t(lang, hovered.titleKey)}
                  {hovered.isElite ? ` · ${t(lang, 'eliteTag')}` : ''}
                </span>
                {hovered.hp !== undefined && hovered.maxHp !== undefined && (
                  <span className="font-mono-num text-[#cfc3ae]">
                    {hovered.hp}/{hovered.maxHp}
                  </span>
                )}
              </div>
              {hovered.hp !== undefined && hovered.maxHp !== undefined && (
                <div className="mt-1 h-[3px] w-full bg-[#1a1310]">
                  <div
                    className={`h-full transition-[width] duration-100 ${
                      hovered.kind === 'boss'
                        ? 'bg-[#c23b47]'
                        : hovered.kind === 'crate' || hovered.kind === 'pumpkin' || hovered.kind === 'barrel'
                        ? 'bg-[#d4ab62]'
                        : 'bg-[#b85d44]'
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, (hovered.hp / Math.max(1, hovered.maxHp)) * 100))}%` }}
                  />
                </div>
              )}
              {snap.showDebugControls && hovered.subtitleKey && (
                <div className="mt-0.5 text-[10px] text-[#9e917d]">{t(lang, hovered.subtitleKey)}</div>
              )}
            </div>
          )}
        </div>

        {/* Top-Right Pause Trigger + Optional Debug Trigger */}
        <div className="pointer-events-auto relative flex items-center gap-2">

          {snap.showDebugControls && (
            <button
              onClick={() => setDebugCollapsed((v) => !v)}
              className="flex items-center gap-1 border border-[#b88f4c]/55 bg-[#120e0b]/88 px-2.5 py-1.5 font-mono-num text-[11px] text-[#e6c278] hover:border-[#e0bd7b]"
              title="Toggle QA Workbench"
            >
              <Wrench className="h-3.5 w-3.5" />
              <span>{t(lang, 'dbgTitle')}</span>
            </button>
          )}
          {fsSupported && (
            <button
              type="button"
              onClick={() => {
                void toggleFullscreen();
              }}
              className="relative flex h-9 w-9 items-center justify-center border border-[#b89558]/50 bg-[#0e0b09]/75 text-[#e6c785] transition-colors hover:border-[#e3c17a] hover:bg-[#1a140f]"
              aria-label={t(lang, 'settingFullscreen')}
              title={`${t(lang, 'settingFullscreen')} (F11 / Alt+Enter)`}
            >
              {isFs ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
          )}
          <button
            onClick={onPause}
            className="relative flex h-9 w-9 items-center justify-center border border-[#b89558]/50 bg-[#0e0b09]/75 text-[#e6c785] transition-colors hover:border-[#e3c17a] hover:bg-[#1a140f]"
            aria-label={t(lang, 'pauseTitle')}
          >
            <span className="pointer-events-none absolute -top-0.5 -left-0.5 h-1.5 w-1.5 border-t border-l border-[#e3c17a]/80" />
            <span className="pointer-events-none absolute -bottom-0.5 -right-0.5 h-1.5 w-1.5 border-b border-r border-[#e3c17a]/80" />
            <Pause className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* FULL QA DEBUG WORKBENCH (Visible strictly when showDebugControls / F9 is ON) */}
      {snap.showDebugControls && !debugCollapsed && (
        <div className="pointer-events-auto mx-4 md:mx-7 mt-2 self-start border border-[#b88f4c]/50 bg-[#0d0a08]/92 px-3 py-2.5 text-[11px] text-[#dfd4c0] shadow-[0_12px_30px_rgba(0,0,0,0.8)] max-w-[660px]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#7c5f35]/35 pb-1.5 mb-2 font-mono-num">
            <span className="font-bold text-[#e6be72]">
              QA BENCH · {snap.fps} FPS · {snap.graphicsBackend} · {snap.physicsBackend === 'wasm' ? 'WASM' : 'TS'} · E:{snap.enemyCount} · ({snap.playerX.toFixed(1)}, {snap.playerZ.toFixed(1)})
            </span>
            <span className="text-[#9e917d]">F9</span>
          </div>

          <div className="flex flex-wrap gap-1.5 font-mono-num">
            <button onClick={() => onJumpWave(180)} className="df-btn-iron px-2 py-1">03:00</button>
            <button onClick={() => onJumpWave(360)} className="df-btn-iron px-2 py-1">06:00</button>
            <button onClick={() => onJumpWave(600)} className="border border-[#8c2630]/80 bg-[#321216] px-2 py-1 text-[#eeb1ae] hover:bg-[#46191f]">10:00</button>

            <button
              onClick={onToggleInvuln}
              className={`flex items-center gap-1 border px-2 py-1 ${
                snap.invulnerable ? 'border-[#8aa88e]/70 bg-[#1b241c] text-[#bdd8c0]' : 'df-btn-iron text-[#cfc3ae]'
              }`}
            >
              <Shield className="h-3 w-3" />
              {snap.invulnerable ? 'GOD ON' : 'GOD OFF'}
            </button>

            <button onClick={() => onDebugLevelUp(1)} className="df-btn-iron px-2 py-1">{t(lang, 'dbgAddLv')}</button>
            <button onClick={() => onDebugLevelUp(5)} className="df-btn-iron px-2 py-1">{t(lang, 'dbgAdd5Lv')}</button>
            <button onClick={onDebugFillUlt} className="df-btn-iron px-2 py-1 text-[#ebd088]">{t(lang, 'dbgUlt100')}</button>
            <button onClick={onDebugHealFull} className="df-btn-iron px-2 py-1">{t(lang, 'dbgHeal')}</button>
            <button onClick={onDebugKillAllMobs} className="df-btn-iron px-2 py-1 text-[#e8a3a8]">{t(lang, 'dbgClear')}</button>
            <button onClick={() => onDebugAddCurrency(1000, 25)} className="df-btn-iron px-2 py-1 text-[#e6be72]">{t(lang, 'dbgGoldMats')}</button>
            <button onClick={onDebugUnlockAll} className="df-btn-iron px-2 py-1">{t(lang, 'dbgUnlockAll')}</button>

            <button onClick={() => onDebugSpawn('mob')} className="df-btn-iron px-2 py-1">{t(lang, 'dbgSpawnMob')}</button>
            <button onClick={() => onDebugSpawn('elite')} className="df-btn-iron px-2 py-1">{t(lang, 'dbgSpawnElite')}</button>
            <button onClick={() => onDebugSpawn('chest')} className="df-btn-iron px-2 py-1">{t(lang, 'dbgSpawnChest')}</button>
            <button onClick={() => onDebugSpawn('altar')} className="df-btn-iron px-2 py-1">{t(lang, 'dbgSpawnAltar')}</button>

            {[0.5, 1, 2, 4].map((sc) => (
              <button
                key={sc}
                onClick={() => onDebugSetTimeScale(sc)}
                className={`border px-2 py-1 ${
                  Math.abs(snap.debugTimeScale - sc) < 0.05
                    ? 'border-[#d9b574] bg-[#2a2013] text-[#f4d794] font-bold'
                    : 'df-btn-iron text-[#afa28d]'
                }`}
              >
                {sc}x
              </button>
            ))}

            <div className="flex items-center gap-1 border border-[#7c5f35]/45 bg-[#13100d] px-1.5 py-0.5">
              <button onClick={() => onAdjustZoom(-0.18)} aria-label="Zoom In" className="hover:text-[#dfb76d]">
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <span>{Math.round((1 / Math.max(0.14, snap.cameraZoom)) * 100)}%</span>
              <button onClick={() => onAdjustZoom(0.18)} aria-label="Zoom Out" className="hover:text-[#dfb76d]">
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="mt-1.5 border-t border-[#7c5f35]/25 pt-1 text-[10px] text-[#9e917d]">
            {snap.activeInput === 'gamepad' ? t(lang, 'controlsHintPad') : t(lang, 'controlsHintKbm')}
          </div>
        </div>
      )}

      {/* BOTTOM CORNERS: Slender Clair Obscur HP Vessel (Left) & Minimal Skill Diamonds (Right) */}
      <div className="relative flex w-full items-end justify-between gap-4 px-4 pb-4 md:px-7 md:pb-6">
        {/* Bottom-Left: Slender Crimson Health Vessel + Filigree Caps */}
        <div className="flex flex-col gap-1 min-w-[260px] sm:min-w-[310px] drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
          <div className="flex items-baseline justify-between px-9 text-xs">
            <span className="font-display tracking-[0.14em] uppercase text-[#e6d9c2]">
              {t(lang, `hero_${snap.heroId}`)} {snap.invulnerable ? '· ∞' : ''}
            </span>
            <span className="font-mono-num text-xs font-semibold text-[#f3ead8]">
              {Math.round(smoothHp)} <span className="text-[#9e917d]">/ {snap.maxHp}</span>
            </span>
          </div>
          <div className="flex items-center gap-1">
            <BarFiligreeCap side="left" tone="gold" />
            <div className="relative h-[8px] flex-1 overflow-hidden border border-[#c29b59]/85 bg-[#090707]/92">
              <div
                className="h-full bg-gradient-to-r from-[#6c1620] via-[#a72835] to-[#d64a56] transition-[width] duration-150"
                style={{ width: `${hpPct}%` }}
              />
            </div>
            <BarFiligreeCap side="right" tone="gold" />
          </div>
          <GildedUnderlineOrnament className="ml-8 opacity-75" />

          {(snap.aegisMaxCharges > 0 || snap.falseLivesRemaining > 0) && (
            <div className="flex items-center gap-2 font-mono-num text-[10px] text-[#d6be96]">
              {snap.aegisMaxCharges > 0 && (
                <span>Aegis {snap.aegisCharges}/{snap.aegisMaxCharges}</span>
              )}
              {snap.falseLivesRemaining > 0 && <span>Rev {snap.falseLivesRemaining}</span>}
            </div>
          )}
        </div>

        {/* Bottom-Right: Minimalist Dash & Ultimate Sigils + Compact Arsenal Strip */}
        <div className="flex flex-col items-end gap-2 drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
          {/* Compact Arsenal Chips */}
          <div className="flex flex-wrap justify-end gap-1.5 font-mono-num text-[10px] text-[#cbbca3]">
            <span className="border-b border-[#b88f4c]/60 bg-[#0d0a08]/65 px-2 py-0.5 text-[#e6c37a]">
              {primaryWeaponLabel} {snap.primaryWeaponLevel}
              {snap.primaryEvolved ? ' ★' : ''}
            </span>
            {snap.secondaryWeapons.map((w) => (
              <span key={w.id} className="border-b border-[#6e5633]/45 bg-[#0d0a08]/60 px-1.5 py-0.5 text-[#b8aa92]">
                {t(lang, `wpn_${w.id}`)} {w.level}
                {w.evolved ? ' ★' : ''}
              </span>
            ))}
          </div>

          {/* Dash, Ult & Flow Medallions */}
          <div className="flex items-center gap-4">
            {/* Flow Multiplier */}
            <div className="flex flex-col items-end">
              <div className="flex items-center gap-1.5 font-mono-num text-[10px]">
                <span className={flowHot ? 'font-bold text-[#e6985e]' : 'text-[#9e917d]'}>
                  {t(lang, 'flowLabel')}
                </span>
                <span className={flowHot ? 'font-bold text-[#f4bd68]' : 'text-[#dfd3bd]'}>
                  {smoothFlow.toFixed(2)}x
                </span>
              </div>
              <div className="mt-1 h-[3px] w-20 bg-[#14100d]/90">
                <div
                  className={`h-full transition-[width] duration-150 ${
                    flowHot ? 'bg-[#e8984f]' : 'bg-[#a98448]'
                  }`}
                  style={{ width: `${flowPct}%` }}
                />
              </div>
            </div>

            {/* Hero Space Ability Medallion */}
            <div className="flex items-center gap-3">
              <div
                className={`relative flex h-9 w-9 items-center justify-center border font-mono-num text-[10px] font-bold transition-all ${
                  dashReady
                    ? 'border-[#d6b676] bg-[#1b150e]/85 text-[#f4dfb2] shadow-[0_0_12px_rgba(206,156,70,0.3)]'
                    : 'border-[#5c482b]/55 bg-[#0e0b09]/80 text-[#867965]'
                }`}
              >
                <MedallionFiligreeFrame active={dashReady} />
                <span className="pointer-events-none absolute inset-1 rotate-45 border border-[#c7ab76]/35" />
                {snap.activeInput === 'gamepad' ? '✕' : 'SPC'}
              </div>
              <div className="min-w-[82px]">
                <div className="flex items-center justify-between gap-2 font-mono-num text-[10px] text-[#b8aa92]">
                  <span className="flex items-center gap-1 truncate max-w-[92px] text-[#dfd3bd]">
                    <Wind className="h-3 w-3 shrink-0" />
                    <span className="truncate">{t(lang, snap.spaceAbilityKey)}</span>
                  </span>
                  <span>{dashReady ? t(lang, 'dashReady') : `${dashPct}%`}</span>
                </div>
                <div className="mt-1 h-[3px] w-full bg-[#14100d]/90">
                  <div
                    className="h-full bg-[#cfb07a] transition-[width] duration-75"
                    style={{ width: `${dashPct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Ultimate Medallion */}
            <div className="flex items-center gap-3">
              <div
                className={`relative flex h-9 w-9 items-center justify-center border font-mono-num text-xs font-bold transition-all ${
                  ultReady
                    ? 'border-[#ecd088] bg-[#241a0d]/90 text-[#f8de9d] shadow-[0_0_16px_rgba(218,166,72,0.45)]'
                    : 'border-[#5c482b]/55 bg-[#0e0b09]/80 text-[#8e806b]'
                }`}
              >
                <MedallionFiligreeFrame active={ultReady} />
                <span
                  className={`pointer-events-none absolute inset-1 rotate-45 border ${
                    ultReady ? 'border-[#f4d794]/65' : 'border-[#c7ab76]/32'
                  }`}
                />
                {snap.activeInput === 'gamepad' ? 'L2' : 'Q'}
              </div>
              <div className="w-20">
                <div className="flex items-center justify-between font-mono-num text-[10px]">
                  <span className={ultReady ? 'font-bold text-[#ecd088]' : 'text-[#9e917d]'}>
                    <Flame className="inline h-3 w-3 mr-0.5" />
                    {snap.ultCharge}%
                  </span>
                </div>
                <div className="mt-1 h-[3px] w-full bg-[#14100d]/90">
                  <div
                    className="h-full bg-gradient-to-r from-[#8c642c] via-[#c49245] to-[#ebd088] transition-[width] duration-150"
                    style={{ width: `${snap.ultCharge}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
