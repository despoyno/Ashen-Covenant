import React from 'react';
import type { HudSnapshot, Language, UpgradeChoice } from '../core/types';
import { t } from '../i18n/translations';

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
}) => {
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
            <div className="font-mono-num text-[#f3c978]">+{snap.chestReward.gold} {t(lang, 'gold')}</div>
            {snap.chestReward.materials.map((m) => (
              <div key={m.id} className="font-mono-num text-xs text-[#9ec7f0]">
                +{m.amount} {t(lang, `mat_${m.id}`)}
              </div>
            ))}
            {snap.chestReward.evolvedWeapons.map((ew) => (
              <div key={ew} className="mt-2 rounded border border-[#f3c978]/40 bg-[#f3c978]/10 px-3 py-1.5 text-xs font-bold text-[#ffd77a]">
                {t(lang, 'evolutionUnlocked')}: {t(lang, ew.startsWith('hero_') ? `${ew}_weapon` : `wpn_${ew}`)}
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
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
        <div className="w-full max-w-sm rounded-xl border border-white/15 bg-[#101118] p-6 text-center space-y-3">
          <h2 className="font-display text-xl font-bold text-[#f0e6d2]">{t(lang, 'pauseTitle')}</h2>
          <button
            onClick={onResume}
            className="w-full rounded-lg bg-[#c9953b] py-2.5 text-sm font-semibold text-[#0b0b0f] hover:bg-[#dba74b]"
          >
            {t(lang, 'resume')}
          </button>
          <div className="grid grid-cols-3 gap-2 pt-1">
            <button
              onClick={() => onJumpWave(180)}
              className="rounded border border-white/15 bg-white/[0.04] py-2 text-xs text-[#cfc7ba] hover:bg-white/[0.08]"
            >
              03:00
            </button>
            <button
              onClick={() => onJumpWave(360)}
              className="rounded border border-white/15 bg-white/[0.04] py-2 text-xs text-[#cfc7ba] hover:bg-white/[0.08]"
            >
              06:00
            </button>
            <button
              onClick={() => onJumpWave(600)}
              className="rounded border border-[#d98032]/40 bg-[#d98032]/15 py-2 text-xs text-[#ffb066]"
            >
              10:00
            </button>
          </div>
          <button
            onClick={onAbandon}
            className="w-full rounded-lg border border-white/15 bg-white/[0.04] py-2.5 text-sm font-medium text-[#d6cec2] hover:bg-white/[0.08]"
          >
            {t(lang, 'abandonRun')}
          </button>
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
