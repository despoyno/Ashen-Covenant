import React from 'react';
import { Crosshair, Pause, Shield, Sparkles, Wind, ZoomIn, ZoomOut } from 'lucide-react';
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
  const hovered = snap.hoveredEntity;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 md:p-5">
      {/* Top HUD Strip */}
      <div className="flex flex-col gap-2">
        <div className="df-panel pointer-events-auto mx-auto flex w-full max-w-[1280px] items-center justify-between gap-4 rounded-xl px-4 py-2">
          <div className="flex items-center gap-4 text-xs md:text-sm">
            <span className="font-mono-num text-base font-bold text-[#efe4cf]">
              {formatTime(snap.runTime)}
            </span>
            <span className="text-[#9e917d]">
              {t(lang, 'level')} <strong className="font-mono-num text-[#dfb76d]">{snap.runLevel}</strong>
            </span>
            <span className="text-[#9e917d]">
              {t(lang, 'kills')}: <strong className="font-mono-num text-[#efe4cf]">{snap.kills}</strong>
            </span>
            <span className="text-[#9e917d]">
              {t(lang, 'gold')}: <strong className="font-mono-num text-[#c89d54]">{snap.runGold}</strong>
            </span>
            {snap.arcaneSurgeTimer > 0 && (
              <span className="flex items-center gap-1 rounded border border-[#b88f4c]/55 bg-[#2a2013] px-2 py-0.5 text-[11px] font-mono-num text-[#e6c580]">
                <Sparkles className="h-3 w-3" />
                {t(lang, 'surgeActive')} {snap.arcaneSurgeTimer.toFixed(1)}s
              </span>
            )}
            {snap.storyRelicClaimed && (
              <span className="hidden lg:flex items-center gap-1 rounded border border-[#8f6c47]/55 bg-[#241b14] px-2 py-0.5 text-[11px] text-[#dfcca9]">
                {t(lang, 'storyRelicDone')}
              </span>
            )}
            {snap.activeDebuffWarning && (
              <span className="hidden md:inline text-xs text-[#d67a5c]">
                {snap.activeDebuffWarning}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {snap.showDebugControls && (
              <>
                <button
                  onClick={() => onJumpWave(180)}
                  className="df-btn-iron hidden sm:inline rounded px-2 py-1 text-[11px] font-mono-num"
                >
                  03:00
                </button>
                <button
                  onClick={() => onJumpWave(360)}
                  className="df-btn-iron hidden sm:inline rounded px-2 py-1 text-[11px] font-mono-num"
                >
                  06:00
                </button>
                <button
                  onClick={() => onJumpWave(600)}
                  className="rounded border border-[#8c2630]/75 bg-[#311317] px-2.5 py-1 text-[11px] font-mono-num text-[#ebaba8] hover:bg-[#44191f] active:translate-y-px transition-colors"
                >
                  10:00 Boss
                </button>

                <button
                  onClick={onToggleInvuln}
                  className={`flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    snap.invulnerable
                      ? 'border-[#8aa88e]/65 bg-[#1b241c] text-[#b5cfb8]'
                      : 'df-btn-iron text-[#9e917d]'
                  }`}
                >
                  <Shield className="h-3 w-3" />
                  <span>{snap.invulnerable ? 'GOD ON' : 'GOD OFF'}</span>
                </button>
              </>
            )}

            <div className="hidden md:flex items-center gap-1 rounded border border-[#7c5f35]/40 bg-[#1a1612] px-1.5 py-0.5 text-[11px] font-mono-num text-[#cfc3ae]">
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
              className="df-btn-iron flex items-center justify-center rounded-lg p-1.5"
              aria-label={t(lang, 'pauseTitle')}
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* XP Bar (Burnished Brass over Iron Track) */}
        <div className="mx-auto h-1.5 w-full max-w-[1280px] overflow-hidden rounded-full border border-[#7c5f35]/35 bg-[#120f0d]">
          <div
            className="h-full bg-gradient-to-r from-[#8f6d37] to-[#dfb76d] transition-[width] duration-150"
            style={{ width: `${xpPct}%` }}
          />
        </div>

        {/* Active Boss Health Bar */}
        {snap.bossInfo && (
          <div className="mx-auto w-full max-w-[540px] rounded-lg border border-[#8c2630]/75 bg-[#170c0d]/95 px-4 py-2 df-bevel">
            <div className="flex items-center justify-between text-xs font-semibold text-[#ecd9d9]">
              <span className="font-display">
                {t(lang, snap.bossInfo.nameKey)}{' '}
                {snap.bossInfo.maxPhases > 1 ? `· Phase ${snap.bossInfo.phase}/${snap.bossInfo.maxPhases}` : ''}
              </span>
              <span className="font-mono-num">
                {snap.bossInfo.hp} / {snap.bossInfo.maxHp}
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-black/70">
              <div
                className="h-full bg-gradient-to-r from-[#731c25] to-[#b83240] transition-[width] duration-100"
                style={{
                  width: `${Math.max(0, Math.min(100, (snap.bossInfo.hp / Math.max(1, snap.bossInfo.maxHp)) * 100))}%`,
                }}
              />
            </div>
          </div>
        )}

        {/* Live 3D World Hover Inspector Card */}
        {hovered && (
          <div className="df-panel mx-auto w-full max-w-[420px] rounded-lg px-3.5 py-2">
            <div className="flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-[#efe4cf]">
                <Crosshair className="h-3.5 w-3.5 text-[#c89d54]" />
                <span>{t(lang, hovered.titleKey)}</span>
                {hovered.isElite && (
                  <span className="rounded border border-[#b88f4c]/45 bg-[#2a2013] px-1.5 py-0.5 text-[10px] text-[#e0be78]">
                    {t(lang, 'eliteTag')}
                  </span>
                )}
                {hovered.isShielded && (
                  <span className="rounded border border-[#7c5f35]/50 bg-[#1e1914] px-1.5 py-0.5 text-[10px] text-[#d6c4a4]">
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
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-black/60">
                <div
                  className={`h-full transition-[width] duration-100 ${
                    hovered.kind === 'boss'
                      ? 'bg-[#a82c3a]'
                      : hovered.kind === 'crate' || hovered.kind === 'pumpkin'
                      ? 'bg-[#c89d54]'
                      : 'bg-[#b85d44]'
                  }`}
                  style={{ width: `${Math.max(0, Math.min(100, (hovered.hp / Math.max(1, hovered.maxHp)) * 100))}%` }}
                />
              </div>
            )}
            {hovered.subtitleKey && (
              <div className="mt-1 text-[11px] text-[#b4a792]">
                {t(lang, hovered.subtitleKey)}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Cutscene / Boss Arrival Banner */}
      {snap.cutsceneTextKey && (
        <div className="df-panel mx-auto max-w-2xl rounded-xl px-6 py-4 text-center">
          <p className="font-display text-base md:text-lg font-bold text-[#e6c486]">
            {t(lang, snap.cutsceneTextKey)}
          </p>
        </div>
      )}

      {/* Bottom Compact Arsenal & Vitals Dock */}
      <div className="df-panel mx-auto flex w-full max-w-[960px] flex-col gap-1.5 rounded-xl px-4 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* HP & Aegis */}
          <div className="flex items-center gap-3 min-w-[200px]">
            <div className="flex-1">
              <div className="flex justify-between text-[11px] font-mono-num text-[#cfc3ae]">
                <span>
                  {t(lang, 'hp')} {snap.invulnerable ? '(∞)' : ''}
                </span>
                <span>
                  {snap.hp}/{snap.maxHp}
                </span>
              </div>
              <div className="mt-1 h-2 w-40 overflow-hidden rounded-full bg-black/60 border border-[#7c5f35]/25">
                <div
                  className="h-full bg-gradient-to-r from-[#731c25] to-[#b4303c] transition-[width] duration-150"
                  style={{ width: `${hpPct}%` }}
                />
              </div>
            </div>
            {snap.aegisMaxCharges > 0 && (
              <span className="text-xs font-mono-num text-[#c7b59a]">
                Aegis {snap.aegisCharges}/{snap.aegisMaxCharges}
              </span>
            )}
            {snap.falseLivesRemaining > 0 && (
              <span className="text-xs font-mono-num text-[#cbb38e]">
                Revives {snap.falseLivesRemaining}
              </span>
            )}
          </div>

          {/* Active Dash Cooldown */}
          <div className="flex items-center gap-2">
            <div className="w-24">
              <div className="flex items-center justify-between text-[11px] font-mono-num">
                <span className={`flex items-center gap-1 ${snap.dashCooldownRatio <= 0.01 ? 'text-[#e5d8bf] font-semibold' : 'text-[#9a8d79]'}`}>
                  <Wind className="h-3 w-3" />
                  {t(lang, 'dashLabel')}
                </span>
                <span className="text-[#c7b392]">
                  {snap.dashCooldownRatio <= 0.01 ? t(lang, 'dashReady') : `${dashPct}%`}
                </span>
              </div>
              <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-black/60 border border-[#7c5f35]/25">
                <div
                  className="h-full bg-[#8f7858] transition-[width] duration-75"
                  style={{ width: `${dashPct}%` }}
                />
              </div>
            </div>
            <span className="rounded border border-[#7c5f35]/45 bg-[#1b1612] px-1.5 py-0.5 font-mono-num text-[10px] text-[#efe4cf]">
              {snap.activeInput === 'gamepad' ? '✕' : 'SPACE'}
            </span>
          </div>

          {/* Ultimate Energy Gauge */}
          <div className="flex items-center gap-2">
            <div className="w-32">
              <div className="flex justify-between text-[11px] font-mono-num">
                <span className={snap.ultCharge >= 100 ? 'text-[#dfb76d] font-bold' : 'text-[#9e917d]'}>
                  {snap.ultCharge >= 100 ? t(lang, 'ultReady') : t(lang, 'ultCharging')}
                </span>
                <span className="text-[#c89d54]">{snap.ultCharge}%</span>
              </div>
              <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-black/60 border border-[#7c5f35]/25">
                <div
                  className="h-full bg-gradient-to-r from-[#936b32] to-[#dfb76d] transition-[width] duration-150"
                  style={{ width: `${snap.ultCharge}%` }}
                />
              </div>
            </div>
            <span className="rounded border border-[#7c5f35]/45 bg-[#1b1612] px-2 py-0.5 font-mono-num text-[11px] text-[#efe4cf]">
              {snap.activeInput === 'gamepad' ? 'L2' : 'Q'}
            </span>
          </div>

          {/* Weapons & Passives compact summary */}
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-num text-[#cfc3ae]">
            <span className="text-[#dfb76d]">
              {t(lang, `hero_${snap.heroId}_weapon`)} Lv.{snap.primaryWeaponLevel}
              {snap.primaryEvolved ? '★' : ''}
            </span>
            {snap.secondaryWeapons.map((w) => (
              <span key={w.id} className="text-[#b4a792]">
                · {t(lang, `wpn_${w.id}`)} {w.level}
                {w.evolved ? '★' : ''}
              </span>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] text-[#8d806c]">
          <span>
            {snap.activeInput === 'gamepad' ? t(lang, 'controlsHintPad') : t(lang, 'controlsHintKbm')}
          </span>
          {snap.showDebugControls ? (
            <span className="font-mono-num">
              {snap.activeInput === 'gamepad' ? 'DualSense' : 'PC'} · {snap.graphicsBackend} ·{' '}
              {snap.physicsBackend === 'wasm' ? 'Rust Wasm' : 'TS Sim'} · {snap.fps} FPS
            </span>
          ) : (
            <span className="hidden sm:inline text-[#9e917d]">
              {t(lang, `zone_${snap.zoneId}`)} · {t(lang, `diff_${snap.difficulty}`)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
