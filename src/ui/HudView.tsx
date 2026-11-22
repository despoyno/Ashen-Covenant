import React from 'react';
import { Pause, Shield } from 'lucide-react';
import type { HudSnapshot, Language } from '../core/types';
import { t } from '../i18n/translations';

interface HudViewProps {
  snap: HudSnapshot;
  lang: Language;
  onPause: () => void;
  onToggleInvuln: () => void;
  onJumpWave: (sec: number) => void;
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
}) => {
  const xpPct = Math.min(100, Math.round((snap.xp / Math.max(1, snap.xpToNext)) * 100));
  const hpPct = Math.min(100, Math.round((snap.hp / Math.max(1, snap.maxHp)) * 100));

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 md:p-5">
      {/* Top HUD Strip */}
      <div className="flex flex-col gap-2">
        <div className="pointer-events-auto mx-auto flex w-full max-w-[1280px] items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#0d0e14]/88 px-4 py-2">
          <div className="flex items-center gap-4 text-xs md:text-sm">
            <span className="font-mono-num text-base font-bold text-[#f0e6d2]">
              {formatTime(snap.runTime)}
            </span>
            <span className="text-[#9c9488]">
              {t(lang, 'level')} <strong className="font-mono-num text-[#56d8ff]">{snap.runLevel}</strong>
            </span>
            <span className="text-[#9c9488]">
              {t(lang, 'kills')}: <strong className="font-mono-num text-[#f0e6d2]">{snap.kills}</strong>
            </span>
            <span className="text-[#9c9488]">
              {t(lang, 'gold')}: <strong className="font-mono-num text-[#f3c978]">{snap.runGold}</strong>
            </span>
            {snap.activeDebuffWarning && (
              <span className="hidden md:inline text-xs text-[#ff8566]">
                {snap.activeDebuffWarning}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* Quick timeline jump buttons for immediate testing of Mini-Bosses & Sahur */}
            <button
              onClick={() => onJumpWave(180)}
              className="hidden sm:inline rounded border border-white/10 bg-white/[0.04] px-2 py-1 text-[11px] font-mono-num text-[#cfc7ba] hover:bg-white/[0.1]"
            >
              03:00
            </button>
            <button
              onClick={() => onJumpWave(360)}
              className="hidden sm:inline rounded border border-white/10 bg-white/[0.04] px-2 py-1 text-[11px] font-mono-num text-[#cfc7ba] hover:bg-white/[0.1]"
            >
              06:00
            </button>
            <button
              onClick={() => onJumpWave(600)}
              className="rounded border border-[#d98032]/40 bg-[#d98032]/15 px-2.5 py-1 text-[11px] font-mono-num text-[#ffb066] hover:bg-[#d98032]/25"
            >
              10:00 Sahur
            </button>

            <button
              onClick={onToggleInvuln}
              className={`flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-medium ${
                snap.invulnerable
                  ? 'border-[#52e38c]/50 bg-[#52e38c]/15 text-[#7cf2a8]'
                  : 'border-white/10 bg-white/[0.04] text-[#9c9488]'
              }`}
            >
              <Shield className="h-3 w-3" />
              <span>{snap.invulnerable ? 'GOD ON' : 'GOD OFF'}</span>
            </button>

            <button
              onClick={onPause}
              className="flex items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] p-1.5 text-[#f0e6d2] hover:bg-white/[0.12]"
              aria-label={t(lang, 'pauseTitle')}
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* XP Bar */}
        <div className="mx-auto h-1.5 w-full max-w-[1280px] overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full bg-[#4fc3f7] transition-[width] duration-150"
            style={{ width: `${xpPct}%` }}
          />
        </div>

        {/* Active Boss Health Bar */}
        {snap.bossInfo && (
          <div className="mx-auto w-full max-w-[540px] rounded-lg border border-[#e63956]/40 bg-[#120b0e]/90 px-4 py-2">
            <div className="flex items-center justify-between text-xs font-semibold text-[#ffb3bf]">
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
                className="h-full bg-[#e63956] transition-[width] duration-100"
                style={{
                  width: `${Math.max(0, Math.min(100, (snap.bossInfo.hp / Math.max(1, snap.bossInfo.maxHp)) * 100))}%`,
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Cutscene Banner (Plague Doctor -> Sahur!) */}
      {snap.cutsceneTextKey && (
        <div className="mx-auto max-w-2xl rounded-xl border border-[#d98032]/60 bg-[#0f0b09]/95 px-6 py-4 text-center">
          <p className="font-display text-base md:text-lg font-bold text-[#ffbe73]">
            {t(lang, snap.cutsceneTextKey)}
          </p>
        </div>
      )}

      {/* Bottom Compact Arsenal & Vitals Dock */}
      <div className="mx-auto flex w-full max-w-[920px] flex-col gap-1.5 rounded-xl border border-white/10 bg-[#0d0e14]/88 px-4 py-2.5">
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
                  className="h-full bg-[#e04856] transition-[width] duration-150"
                  style={{ width: `${hpPct}%` }}
                />
              </div>
            </div>
            {snap.aegisMaxCharges > 0 && (
              <span className="text-xs font-mono-num text-[#52d6ff]">
                Aegis {snap.aegisCharges}/{snap.aegisMaxCharges}
              </span>
            )}
            {snap.falseLivesRemaining > 0 && (
              <span className="text-xs font-mono-num text-[#c874ff]">
                Revives {snap.falseLivesRemaining}
              </span>
            )}
          </div>

          {/* Ultimate Energy Gauge */}
          <div className="flex items-center gap-2">
            <div className="w-36">
              <div className="flex justify-between text-[11px] font-mono-num">
                <span className={snap.ultCharge >= 100 ? 'text-[#f3c978] font-bold' : 'text-[#9c9488]'}>
                  {snap.ultCharge >= 100 ? t(lang, 'ultReady') : t(lang, 'ultCharging')}
                </span>
                <span className="text-[#f3c978]">{snap.ultCharge}%</span>
              </div>
              <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-[#f3c978] transition-[width] duration-150"
                  style={{ width: `${snap.ultCharge}%` }}
                />
              </div>
            </div>
            <span className="rounded border border-white/15 bg-white/[0.06] px-2 py-0.5 font-mono-num text-[11px] text-[#f0e6d2]">
              {snap.activeInput === 'gamepad' ? 'L2' : 'Q'}
            </span>
          </div>

          {/* Weapons & Passives compact summary */}
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-num text-[#cfc7ba]">
            <span className="text-[#f3c978]">
              {t(lang, `hero_${snap.heroId}_weapon`)} Lv.{snap.primaryWeaponLevel}
              {snap.primaryEvolved ? '★' : ''}
            </span>
            {snap.secondaryWeapons.map((w) => (
              <span key={w.id} className="text-[#a9c7e8]">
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
          <span className="font-mono-num">{snap.activeInput === 'gamepad' ? 'DualSense' : 'PC'}</span>
        </div>
      </div>
    </div>
  );
};
