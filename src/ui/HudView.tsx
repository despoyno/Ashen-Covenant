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
  const xpPct = Math.min(100, Math.round((snap.xp / Math.max(1, snap.xpToNext)) * 100));
  const hpPct = Math.min(100, Math.round((snap.hp / Math.max(1, snap.maxHp)) * 100));
  const dashPct = Math.round((1 - snap.dashCooldownRatio) * 100);
  const hovered = snap.hoveredEntity;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 md:p-5">
      {/* Top HUD Strip */}
      <div className="flex flex-col gap-2">
        <div className="pointer-events-auto mx-auto flex w-full max-w-[1280px] items-center justify-between gap-4 rounded-xl border border-[#c89d54]/20 bg-[#0b0c11]/92 px-4 py-2">
          <div className="flex items-center gap-4 text-xs md:text-sm">
            <span className="font-mono-num text-base font-bold text-[#e9e1d2]">
              {formatTime(snap.runTime)}
            </span>
            <span className="text-[#9c9488]">
              {t(lang, 'level')} <strong className="font-mono-num text-[#d9b26a]">{snap.runLevel}</strong>
            </span>
            <span className="text-[#9c9488]">
              {t(lang, 'kills')}: <strong className="font-mono-num text-[#e9e1d2]">{snap.kills}</strong>
            </span>
            <span className="text-[#9c9488]">
              {t(lang, 'gold')}: <strong className="font-mono-num text-[#c89d54]">{snap.runGold}</strong>
            </span>
            {snap.arcaneSurgeTimer > 0 && (
              <span className="flex items-center gap-1 rounded border border-[#7c99aa]/45 bg-[#7c99aa]/15 px-2 py-0.5 text-[11px] font-mono-num text-[#b8cedb]">
                <Sparkles className="h-3 w-3" />
                {t(lang, 'surgeActive')} {snap.arcaneSurgeTimer.toFixed(1)}s
              </span>
            )}
            {snap.storyRelicClaimed && (
              <span className="hidden lg:flex items-center gap-1 rounded border border-[#9e86b3]/45 bg-[#9e86b3]/15 px-2 py-0.5 text-[11px] text-[#d1c1e0]">
                {t(lang, 'storyRelicDone')}
              </span>
            )}
            {snap.activeDebuffWarning && (
              <span className="hidden md:inline text-xs text-[#cf7a5f]">
                {snap.activeDebuffWarning}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {snap.showDebugControls && (
              <>
                <button
                  onClick={() => onJumpWave(180)}
                  className="hidden sm:inline rounded border border-white/10 bg-white/[0.04] px-2 py-1 text-[11px] font-mono-num text-[#cfc7ba] hover:bg-white/[0.1] transition-colors"
                >
                  03:00
                </button>
                <button
                  onClick={() => onJumpWave(360)}
                  className="hidden sm:inline rounded border border-white/10 bg-white/[0.04] px-2 py-1 text-[11px] font-mono-num text-[#cfc7ba] hover:bg-white/[0.1] transition-colors"
                >
                  06:00
                </button>
                <button
                  onClick={() => onJumpWave(600)}
                  className="rounded border border-[#c89d54]/45 bg-[#c89d54]/15 px-2.5 py-1 text-[11px] font-mono-num text-[#e0be78] hover:bg-[#c89d54]/25 transition-colors"
                >
                  10:00 Boss
                </button>

                <button
                  onClick={onToggleInvuln}
                  className={`flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    snap.invulnerable
                      ? 'border-[#8aa88e]/50 bg-[#8aa88e]/15 text-[#b5cfb8]'
                      : 'border-white/10 bg-white/[0.04] text-[#9c9488]'
                  }`}
                >
                  <Shield className="h-3 w-3" />
                  <span>{snap.invulnerable ? 'GOD ON' : 'GOD OFF'}</span>
                </button>
              </>
            )}

            <div className="hidden md:flex items-center gap-1 rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[11px] font-mono-num text-[#cfc7ba]">
              <button
                onClick={() => onAdjustZoom(-0.18)}
                className="p-0.5 hover:text-[#d9b26a] transition-colors"
                title={`${t(lang, 'zoomLabel')} +`}
                aria-label="Zoom In"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <span className="px-1">{Math.round((1 / Math.max(0.14, snap.cameraZoom)) * 100)}%</span>
              <button
                onClick={() => onAdjustZoom(0.18)}
                className="p-0.5 hover:text-[#d9b26a] transition-colors"
                title={`${t(lang, 'zoomLabel')} -`}
                aria-label="Zoom Out"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              onClick={onPause}
              className="flex items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] p-1.5 text-[#e9e1d2] hover:bg-white/[0.12] transition-colors"
              aria-label={t(lang, 'pauseTitle')}
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* XP Bar (Tempered Slate / Antique Brass) */}
        <div className="mx-auto h-1.5 w-full max-w-[1280px] overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full bg-[#87a7b8] transition-[width] duration-150"
            style={{ width: `${xpPct}%` }}
          />
        </div>

        {/* Active Boss Health Bar */}
        {snap.bossInfo && (
          <div className="mx-auto w-full max-w-[540px] rounded-lg border border-[#9e2a36]/55 bg-[#120b0e]/92 px-4 py-2">
            <div className="flex items-center justify-between text-xs font-semibold text-[#ecd9d9]">
              <span className="font-display">
                {t(lang, snap.bossInfo.nameKey)}{' '}
                {snap.bossInfo.maxPhases > 1 ? `· Phase ${snap.bossInfo.phase}/${snap.bossInfo.maxPhases}` : ''}
              </span>
              <span className="font-mono-num">
                {snap.bossInfo.hp} / {snap.bossInfo.maxHp}
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-black/60">
              <div
                className="h-full bg-[#a82c3a] transition-[width] duration-100"
                style={{
                  width: `${Math.max(0, Math.min(100, (snap.bossInfo.hp / Math.max(1, snap.bossInfo.maxHp)) * 100))}%`,
                }}
              />
            </div>
          </div>
        )}

        {/* Live 3D World Hover Inspector Card */}
        {hovered && (
          <div className="mx-auto w-full max-w-[420px] rounded-lg border border-[#c89d54]/40 bg-[#0d0e14]/94 px-3.5 py-2 shadow-lg">
            <div className="flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-[#e9e1d2]">
                <Crosshair className="h-3.5 w-3.5 text-[#c89d54]" />
                <span>{t(lang, hovered.titleKey)}</span>
                {hovered.isElite && (
                  <span className="rounded bg-[#c89d54]/20 px-1.5 py-0.5 text-[10px] text-[#e0be78]">
                    {t(lang, 'eliteTag')}
                  </span>
                )}
                {hovered.isShielded && (
                  <span className="rounded bg-[#7c99aa]/20 px-1.5 py-0.5 text-[10px] text-[#b5cdd6]">
                    {t(lang, 'shieldedTag')}
                  </span>
                )}
              </div>
              {hovered.hp !== undefined && hovered.maxHp !== undefined && (
                <span className="font-mono-num text-[11px] text-[#cfc7ba]">
                  {hovered.hp} / {hovered.maxHp}
                </span>
              )}
            </div>
            {hovered.hp !== undefined && hovered.maxHp !== undefined && (
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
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
              <div className="mt-1 text-[11px] text-[#b0b8c2]">
                {t(lang, hovered.subtitleKey)}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Cutscene / Boss Arrival Banner */}
      {snap.cutsceneTextKey && (
        <div className="mx-auto max-w-2xl rounded-xl border border-[#c89d54]/50 bg-[#0d0b0c]/95 px-6 py-4 text-center">
          <p className="font-display text-base md:text-lg font-bold text-[#e6c486]">
            {t(lang, snap.cutsceneTextKey)}
          </p>
        </div>
      )}

      {/* Bottom Compact Arsenal & Vitals Dock */}
      <div className="mx-auto flex w-full max-w-[960px] flex-col gap-1.5 rounded-xl border border-[#c89d54]/20 bg-[#0b0c11]/92 px-4 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* HP & Aegis */}
          <div className="flex items-center gap-3 min-w-[200px]">
            <div className="flex-1">
              <div className="flex justify-between text-[11px] font-mono-num text-[#cfc7ba]">
                <span>
                  {t(lang, 'hp')} {snap.invulnerable ? '(∞)' : ''}
                </span>
                <span>
                  {snap.hp}/{snap.maxHp}
                </span>
              </div>
              <div className="mt-1 h-2 w-40 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-[#9e2a36] transition-[width] duration-150"
                  style={{ width: `${hpPct}%` }}
                />
              </div>
            </div>
            {snap.aegisMaxCharges > 0 && (
              <span className="text-xs font-mono-num text-[#9cb5c4]">
                Aegis {snap.aegisCharges}/{snap.aegisMaxCharges}
              </span>
            )}
            {snap.falseLivesRemaining > 0 && (
              <span className="text-xs font-mono-num text-[#b8a4cc]">
                Revives {snap.falseLivesRemaining}
              </span>
            )}
          </div>

          {/* Active Dash Cooldown */}
          <div className="flex items-center gap-2">
            <div className="w-24">
              <div className="flex items-center justify-between text-[11px] font-mono-num">
                <span className={`flex items-center gap-1 ${snap.dashCooldownRatio <= 0.01 ? 'text-[#b5cdd6] font-semibold' : 'text-[#8e96a3]'}`}>
                  <Wind className="h-3 w-3" />
                  {t(lang, 'dashLabel')}
                </span>
                <span className="text-[#9cb5c4]">
                  {snap.dashCooldownRatio <= 0.01 ? t(lang, 'dashReady') : `${dashPct}%`}
                </span>
              </div>
              <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-[#7c99aa] transition-[width] duration-75"
                  style={{ width: `${dashPct}%` }}
                />
              </div>
            </div>
            <span className="rounded border border-white/15 bg-white/[0.06] px-1.5 py-0.5 font-mono-num text-[10px] text-[#e9e1d2]">
              {snap.activeInput === 'gamepad' ? '✕' : 'SPACE'}
            </span>
          </div>

          {/* Ultimate Energy Gauge */}
          <div className="flex items-center gap-2">
            <div className="w-32">
              <div className="flex justify-between text-[11px] font-mono-num">
                <span className={snap.ultCharge >= 100 ? 'text-[#d9b26a] font-bold' : 'text-[#9c9488]'}>
                  {snap.ultCharge >= 100 ? t(lang, 'ultReady') : t(lang, 'ultCharging')}
                </span>
                <span className="text-[#c89d54]">{snap.ultCharge}%</span>
              </div>
              <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-[#c89d54] transition-[width] duration-150"
                  style={{ width: `${snap.ultCharge}%` }}
                />
              </div>
            </div>
            <span className="rounded border border-white/15 bg-white/[0.06] px-2 py-0.5 font-mono-num text-[11px] text-[#e9e1d2]">
              {snap.activeInput === 'gamepad' ? 'L2' : 'Q'}
            </span>
          </div>

          {/* Weapons & Passives compact summary */}
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-num text-[#cfc7ba]">
            <span className="text-[#d9b26a]">
              {t(lang, `hero_${snap.heroId}_weapon`)} Lv.{snap.primaryWeaponLevel}
              {snap.primaryEvolved ? '★' : ''}
            </span>
            {snap.secondaryWeapons.map((w) => (
              <span key={w.id} className="text-[#b0b8c2]">
                · {t(lang, `wpn_${w.id}`)} {w.level}
                {w.evolved ? '★' : ''}
              </span>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] text-[#8a8275]">
          <span>
            {snap.activeInput === 'gamepad' ? t(lang, 'controlsHintPad') : t(lang, 'controlsHintKbm')}
          </span>
          {snap.showDebugControls ? (
            <span className="font-mono-num">
              {snap.activeInput === 'gamepad' ? 'DualSense' : 'PC'} · {snap.graphicsBackend} ·{' '}
              {snap.physicsBackend === 'wasm' ? 'Rust Wasm' : 'TS Sim'} · {snap.fps} FPS
            </span>
          ) : (
            <span className="hidden sm:inline text-[#9c9488]">
              {t(lang, `zone_${snap.zoneId}`)} · {t(lang, `diff_${snap.difficulty}`)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
