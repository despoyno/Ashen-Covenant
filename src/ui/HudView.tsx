import React from 'react';
import { Crosshair, Flame, Pause, Shield, Sparkles, Wind, ZoomIn, ZoomOut } from 'lucide-react';
import type { HudSnapshot, Language } from '../core/types';
import { t } from '../i18n/translations';

interface HudViewProps {
  snap: HudSnapshot;
  lang: Language;
  onPause: () => void;
  onToggleInvuln: () => void;
  onJumpWave: (sec: number) => void;
  onAdjustZoom: (delta: number) => void;
}

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

const CornerFiligree: React.FC<{ flipX?: boolean; flipY?: boolean }> = ({ flipX = false, flipY = false }) => (
  <svg
    viewBox="0 0 18 18"
    aria-hidden="true"
    className="pointer-events-none h-3.5 w-3.5 text-[#c89d54]/85"
    style={{
      transform: `scale(${flipX ? -1 : 1}, ${flipY ? -1 : 1})`,
    }}
    fill="none"
    stroke="currentColor"
    strokeWidth="1.4"
  >
    <path d="M1 14V2.5L2.5 1H14" />
    <path d="M4.5 9V4.5H9" strokeOpacity="0.65" />
    <rect x="2" y="2" width="2.2" height="2.2" fill="currentColor" stroke="none" />
  </svg>
);

const BrassDividerTick: React.FC = () => (
  <svg viewBox="0 0 10 14" aria-hidden="true" className="h-3 w-2 text-[#8c6b3b]/75" fill="currentColor">
    <path d="M5 1L8.5 7L5 13L1.5 7L5 1Z" />
  </svg>
);

export const HudView: React.FC<HudViewProps> = ({
  snap,
  lang,
  onPause,
  onToggleInvuln,
  onJumpWave,
  onAdjustZoom,
}) => {
  if (snap.phase === 'PAUSED' || snap.phase === 'VICTORY' || snap.phase === 'GAMEOVER') {
    return null;
  }

  const xpPct = Math.min(100, Math.round((snap.xp / Math.max(1, snap.xpToNext)) * 100));
  const hpPct = Math.min(100, Math.round((snap.hp / Math.max(1, snap.maxHp)) * 100));
  const dashPct = Math.round((1 - snap.dashCooldownRatio) * 100);
  const dashReady = snap.dashCooldownRatio <= 0.01;
  const ultReady = snap.ultCharge >= 100;
  const hovered = snap.hoveredEntity;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-2.5 md:p-4">
      {/* TOP PERIMETER CREST + XP FILAMENT */}
      <div className="flex flex-col gap-1.5">
        <div className="df-hud-frame pointer-events-auto relative mx-auto flex w-full max-w-[1220px] items-center justify-between gap-3 rounded-md px-3.5 py-1.5">
          <div className="pointer-events-none absolute top-0.5 left-0.5"><CornerFiligree /></div>
          <div className="pointer-events-none absolute top-0.5 right-0.5"><CornerFiligree flipX /></div>

          {/* Left Run Telemetry */}
          <div className="flex flex-wrap items-center gap-2.5 md:gap-3 text-xs">
            <span className="font-mono-num text-sm md:text-base font-bold tracking-wide text-[#f2e6cf]">
              {formatTime(snap.runTime)}
            </span>
            <BrassDividerTick />
            <span className="text-[#a5967e]">
              {t(lang, 'level')}{' '}
              <strong className="font-mono-num text-[#e3b96c]">{snap.runLevel}</strong>
            </span>
            <BrassDividerTick />
            <span className="text-[#a5967e]">
              {t(lang, 'kills')}{' '}
              <strong className="font-mono-num text-[#efe4cf]">{snap.kills}</strong>
            </span>
            <BrassDividerTick />
            <span className="text-[#a5967e]">
              {t(lang, 'gold')}{' '}
              <strong className="font-mono-num text-[#d8ab5d]">{snap.runGold}</strong>
            </span>

            {snap.arcaneSurgeTimer > 0 && (
              <span className="flex items-center gap-1 rounded border border-[#b88f4c]/60 bg-[#2a1f12] px-2 py-0.5 font-mono-num text-[11px] text-[#ecd08f]">
                <Sparkles className="h-3 w-3" />
                {t(lang, 'surgeActive')} {snap.arcaneSurgeTimer.toFixed(1)}s
              </span>
            )}
            {snap.storyRelicClaimed && (
              <span className="hidden lg:inline-flex items-center gap-1 rounded border border-[#8f6c47]/55 bg-[#231a13] px-2 py-0.5 text-[11px] text-[#e0cca8]">
                {t(lang, 'storyRelicDone')}
              </span>
            )}
            {snap.activeDebuffWarning && (
              <span className="hidden md:inline text-xs font-medium text-[#d97759]">
                {(() => {
                  const [dType, dPct] = snap.activeDebuffWarning.split(':');
                  return dPct ? `${t(lang, `debuff_${dType}`)} (${dPct}%)` : snap.activeDebuffWarning;
                })()}
              </span>
            )}
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-1.5">
            {snap.showDebugControls && (
              <>
                <button
                  onClick={() => onJumpWave(180)}
                  className="df-btn-iron hidden sm:inline rounded px-2 py-1 font-mono-num text-[11px]"
                >
                  03:00
                </button>
                <button
                  onClick={() => onJumpWave(360)}
                  className="df-btn-iron hidden sm:inline rounded px-2 py-1 font-mono-num text-[11px]"
                >
                  06:00
                </button>
                <button
                  onClick={() => onJumpWave(600)}
                  className="rounded border border-[#8c2630]/80 bg-[#321216] px-2 py-1 font-mono-num text-[11px] text-[#eeb1ae] hover:bg-[#46191f] active:translate-y-px transition-colors"
                >
                  10:00 Boss
                </button>
                <button
                  onClick={onToggleInvuln}
                  className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                    snap.invulnerable
                      ? 'border-[#8aa88e]/65 bg-[#1b241c] text-[#bdd8c0]'
                      : 'df-btn-iron text-[#9e917d]'
                  }`}
                >
                  <Shield className="h-3 w-3" />
                  <span>{snap.invulnerable ? 'GOD ON' : 'GOD OFF'}</span>
                </button>
              </>
            )}

            <div className="hidden md:flex items-center gap-0.5 rounded border border-[#7c5f35]/45 bg-[#13100d] px-1.5 py-0.5 font-mono-num text-[11px] text-[#cfc3ae]">
              <button
                onClick={() => onAdjustZoom(-0.18)}
                className="p-0.5 hover:text-[#dfb76d] transition-colors"
                title={`${t(lang, 'zoomLabel')} +`}
                aria-label="Zoom In"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <span className="px-1">{Math.round((1 / Math.max(0.14, snap.cameraZoom)) * 100)}%</span>
              <button
                onClick={() => onAdjustZoom(0.18)}
                className="p-0.5 hover:text-[#dfb76d] transition-colors"
                title={`${t(lang, 'zoomLabel')} -`}
                aria-label="Zoom Out"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              onClick={onPause}
              className="df-btn-iron flex items-center justify-center rounded px-2 py-1.5"
              aria-label={t(lang, 'pauseTitle')}
            >
              <Pause className="h-4 w-4 text-[#e0b86d]" />
            </button>
          </div>
        </div>

        {/* Tarnished-Brass XP Filament */}
        <div className="df-hud-gauge mx-auto h-1.5 w-full max-w-[1220px] overflow-hidden rounded-sm">
          <div
            className="h-full bg-gradient-to-r from-[#7d5d2d] via-[#b88f4c] to-[#ebc77d] transition-[width] duration-150"
            style={{ width: `${xpPct}%` }}
          />
        </div>

        {/* Blood-Iron Boss Banner */}
        {snap.bossInfo && (
          <div className="relative mx-auto w-full max-w-[540px] rounded-md border border-[#962934]/85 bg-[#170b0c]/95 px-4 py-2 shadow-[0_10px_24px_rgba(0,0,0,0.75)]">
            <div className="flex items-center justify-between text-xs font-semibold text-[#f1dede]">
              <span className="font-display tracking-wide flex items-center gap-2">
                <span className="h-2 w-2 rotate-45 bg-[#c93e4a]" />
                {t(lang, snap.bossInfo.nameKey)}
                {snap.bossInfo.maxPhases > 1 ? ` · Phase ${snap.bossInfo.phase}/${snap.bossInfo.maxPhases}` : ''}
              </span>
              <span className="font-mono-num text-[#e6c5c5]">
                {snap.bossInfo.hp} / {snap.bossInfo.maxHp}
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-sm border border-[#611d24]/70 bg-[#0b0707]">
              <div
                className="h-full bg-gradient-to-r from-[#691820] via-[#9e2632] to-[#cb3f4b] transition-[width] duration-100"
                style={{
                  width: `${Math.max(0, Math.min(100, (snap.bossInfo.hp / Math.max(1, snap.bossInfo.maxHp)) * 100))}%`,
                }}
              />
            </div>
          </div>
        )}

        {/* World Hover Inspector Card */}
        {hovered && (
          <div className="df-hud-frame mx-auto w-full max-w-[400px] rounded-md px-3.5 py-1.5">
            <div className="flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-[#efe4cf]">
                <Crosshair className="h-3.5 w-3.5 text-[#c89d54]" />
                <span>{t(lang, hovered.titleKey)}</span>
                {hovered.isElite && (
                  <span className="rounded border border-[#b88f4c]/50 bg-[#2a2013] px-1.5 py-0.5 text-[10px] text-[#e6c47d]">
                    {t(lang, 'eliteTag')}
                  </span>
                )}
                {hovered.isShielded && (
                  <span className="rounded border border-[#7c5f35]/55 bg-[#1e1914] px-1.5 py-0.5 text-[10px] text-[#d6c4a4]">
                    {t(lang, 'shieldedTag')}
                  </span>
                )}
              </div>
              {hovered.hp !== undefined && hovered.maxHp !== undefined && (
                <span className="font-mono-num text-[11px] text-[#cfc3ae]">
                  {hovered.hp} / {hovered.maxHp}
                </span>
              )}
            </div>
            {hovered.hp !== undefined && hovered.maxHp !== undefined && (
              <div className="df-hud-gauge mt-1 h-1.5 w-full overflow-hidden rounded-sm">
                <div
                  className={`h-full transition-[width] duration-100 ${
                    hovered.kind === 'boss'
                      ? 'bg-[#b4303c]'
                      : hovered.kind === 'crate' || hovered.kind === 'pumpkin' || hovered.kind === 'barrel'
                      ? 'bg-[#c89d54]'
                      : 'bg-[#b85d44]'
                  }`}
                  style={{ width: `${Math.max(0, Math.min(100, (hovered.hp / Math.max(1, hovered.maxHp)) * 100))}%` }}
                />
              </div>
            )}
            {hovered.subtitleKey && (
              <div className="mt-1 text-[11px] text-[#b4a792]">{t(lang, hovered.subtitleKey)}</div>
            )}
          </div>
        )}
      </div>

      {/* CUTSCENE / BOSS ARRIVAL BANNER */}
      {snap.cutsceneTextKey && (
        <div className="df-hud-frame mx-auto max-w-2xl rounded-md px-6 py-3.5 text-center">
          <p className="font-display text-base md:text-lg font-bold text-[#e6c486]">
            {t(lang, snap.cutsceneTextKey)}
          </p>
        </div>
      )}

      {/* BOTTOM PERIMETER ARPG DOCK */}
      <div className="df-hud-frame relative mx-auto flex w-full max-w-[920px] flex-col gap-1.5 rounded-md px-3.5 py-2">
        <div className="pointer-events-none absolute bottom-0.5 left-0.5"><CornerFiligree flipY /></div>
        <div className="pointer-events-none absolute bottom-0.5 right-0.5"><CornerFiligree flipX flipY /></div>

        <div className="flex flex-wrap items-center justify-between gap-3 md:gap-4">
          {/* Ruby Crimson HP Vessel & Wards */}
          <div className="flex items-center gap-3 min-w-[190px]">
            <div className="flex-1">
              <div className="flex justify-between font-mono-num text-[11px] text-[#d6cab6]">
                <span className="font-semibold tracking-wide">
                  {t(lang, 'hp')} {snap.invulnerable ? '(∞)' : ''}
                </span>
                <span className="text-[#efe4cf]">
                  {snap.hp}/{snap.maxHp}
                </span>
              </div>
              <div className="df-hud-gauge mt-1 h-2.5 w-44 overflow-hidden rounded-sm">
                <div
                  className="h-full bg-gradient-to-r from-[#691820] via-[#9e2734] to-[#c93e4a] transition-[width] duration-150"
                  style={{ width: `${hpPct}%` }}
                />
              </div>
            </div>
            {snap.aegisMaxCharges > 0 && (
              <span className="rounded border border-[#8e6f41]/45 bg-[#1b1611] px-1.5 py-0.5 font-mono-num text-[11px] text-[#d6c29f]">
                Aegis {snap.aegisCharges}/{snap.aegisMaxCharges}
              </span>
            )}
            {snap.falseLivesRemaining > 0 && (
              <span className="rounded border border-[#8e6f41]/45 bg-[#1b1611] px-1.5 py-0.5 font-mono-num text-[11px] text-[#d8be90]">
                Rev {snap.falseLivesRemaining}
              </span>
            )}
          </div>

          {/* Engraved Skill Medallions: Dash + Ultimate */}
          <div className="flex items-center gap-3">
            {/* Dash Medallion */}
            <div className="flex items-center gap-2">
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-md font-mono-num text-[10px] font-bold ${
                  dashReady ? 'df-medallion df-medallion-ready text-[#f0dcb4]' : 'df-medallion text-[#8e816e]'
                }`}
              >
                {snap.activeInput === 'gamepad' ? '✕' : 'SPC'}
              </div>
              <div className="w-20">
                <div className="flex items-center justify-between font-mono-num text-[10px]">
                  <span className={`flex items-center gap-0.5 ${dashReady ? 'text-[#e8d9bc] font-semibold' : 'text-[#968975]'}`}>
                    <Wind className="h-2.5 w-2.5" />
                    {t(lang, 'dashLabel')}
                  </span>
                  <span className="text-[#c9b38f]">
                    {dashReady ? t(lang, 'dashReady') : `${dashPct}%`}
                  </span>
                </div>
                <div className="df-hud-gauge mt-1 h-1.5 w-full overflow-hidden rounded-sm">
                  <div
                    className={`h-full transition-[width] duration-75 ${
                      dashReady ? 'bg-gradient-to-r from-[#8f7858] to-[#d9c198]' : 'bg-[#6f5d44]'
                    }`}
                    style={{ width: `${dashPct}%` }}
                  />
                </div>
              </div>
            </div>

            <BrassDividerTick />

            {/* Ultimate Medallion */}
            <div className="flex items-center gap-2">
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-md font-mono-num text-xs font-bold ${
                  ultReady ? 'df-medallion df-medallion-ready text-[#f6d992]' : 'df-medallion text-[#9c8e78]'
                }`}
              >
                {snap.activeInput === 'gamepad' ? 'L2' : 'Q'}
              </div>
              <div className="w-28">
                <div className="flex items-center justify-between font-mono-num text-[10px]">
                  <span className={`flex items-center gap-0.5 ${ultReady ? 'text-[#e8c373] font-bold' : 'text-[#9e917d]'}`}>
                    <Flame className="h-2.5 w-2.5" />
                    {ultReady ? t(lang, 'ultReady') : t(lang, 'ultCharging')}
                  </span>
                  <span className="text-[#d6ab5b]">{snap.ultCharge}%</span>
                </div>
                <div className="df-hud-gauge mt-1 h-1.5 w-full overflow-hidden rounded-sm">
                  <div
                    className="h-full bg-gradient-to-r from-[#8c642c] via-[#c49245] to-[#ebd088] transition-[width] duration-150"
                    style={{ width: `${snap.ultCharge}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Compact Arsenal Strip */}
          <div className="flex flex-wrap items-center gap-1.5 font-mono-num text-[11px] text-[#cfc3ae]">
            <span className="rounded border border-[#96723b]/45 bg-[#1b1510] px-2 py-0.5 text-[#e4be74]">
              {t(lang, `hero_${snap.heroId}_weapon`)} Lv.{snap.primaryWeaponLevel}
              {snap.primaryEvolved ? '★' : ''}
            </span>
            {snap.secondaryWeapons.map((w) => (
              <span key={w.id} className="rounded border border-[#5c472b]/40 bg-[#14100d] px-1.5 py-0.5 text-[#baa990]">
                {t(lang, `wpn_${w.id}`)} {w.level}
                {w.evolved ? '★' : ''}
              </span>
            ))}
          </div>
        </div>

        {/* Engraved Footer Telemetry */}
        <div className="flex items-center justify-between border-t border-[#7c5f35]/25 pt-1 text-[10px] text-[#8f826e]">
          <span>
            {snap.activeInput === 'gamepad' ? t(lang, 'controlsHintPad') : t(lang, 'controlsHintKbm')}
          </span>
          {snap.showDebugControls ? (
            <span className="font-mono-num text-[#a39580]">
              {snap.activeInput === 'gamepad' ? 'DualSense' : 'PC'} · {snap.graphicsBackend} ·{' '}
              {snap.physicsBackend === 'wasm' ? 'Rust Wasm' : 'TS Sim'} · {snap.fps} FPS
            </span>
          ) : (
            <span className="hidden sm:inline text-[#a39580]">
              {t(lang, `zone_${snap.zoneId}`)} · {t(lang, `diff_${snap.difficulty}`)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
