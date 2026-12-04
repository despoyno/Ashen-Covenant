import React, { useEffect, useState } from 'react';
import { Flame, Gamepad2, Maximize2, Monitor, Shield, Sliders, Volume2 } from 'lucide-react';
import type { Language, SaveData } from '../core/types';
import { t } from '../i18n/translations';
import { isFullscreenActive, isFullscreenSupported, subscribeFullscreenChange, toggleFullscreen } from '../systems/Fullscreen';
import { tauriBridge } from '../systems/TauriBridge';

export type SettingsCategory = 'controls' | 'audio' | 'graphics' | 'gameplay';

interface SettingsPanelProps {
  save: SaveData;
  onUpdateSave: (updater: (prev: SaveData) => SaveData) => void;
  onUiClick: () => void;
  onUiHover?: () => void;
  inPause?: boolean;
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  save,
  onUpdateSave,
  onUiClick,
  onUiHover,
  inPause = false,
}) => {
  const lang: Language = save.language;
  const [category, setCategory] = useState<SettingsCategory>('controls');
  const [hapticStatus, setHapticStatus] = useState<string | null>(() =>
    tauriBridge.getDualSenseSummary(lang)
  );
  const [isFs, setIsFs] = useState(() => isFullscreenActive());
  const [fsBlocked, setFsBlocked] = useState(false);
  const fsSupported = isFullscreenSupported();

  useEffect(
    () =>
      subscribeFullscreenChange((active) => {
        setIsFs(active);
        if (active) setFsBlocked(false);
      }),
    []
  );

  const tabs: Array<{ id: SettingsCategory; label: string; icon: React.ReactNode }> = [
    { id: 'controls', label: t(lang, 'settingsTabControls'), icon: <Gamepad2 className="h-3.5 w-3.5" /> },
    { id: 'audio', label: t(lang, 'settingsTabAudio'), icon: <Volume2 className="h-3.5 w-3.5" /> },
    { id: 'graphics', label: t(lang, 'settingsTabGraphics'), icon: <Monitor className="h-3.5 w-3.5" /> },
    { id: 'gameplay', label: t(lang, 'settingsTabGameplay'), icon: <Sliders className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="space-y-4">
      <div
        data-pad-tab-group={inPause ? undefined : 'true'}
        data-pad-subtab-group={inPause ? 'true' : undefined}
        className="flex flex-wrap gap-1.5 border-b border-[#c7ab76]/20 pb-3"
      >
        {tabs.map((tab) => {
          const active = category === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-pad-tab-active={active ? 'true' : 'false'}
              onMouseEnter={onUiHover}
              onClick={() => {
                onUiClick();
                setCategory(tab.id);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 font-display text-[11px] tracking-[0.14em] uppercase whitespace-nowrap shrink-0 transition-all ${
                active ? 'co-btn-gold font-bold' : 'co-btn-ghost'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {category === 'controls' && (
        <div className="space-y-3 text-xs">
          <div className={`grid gap-2.5 ${inPause ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
            <button
              type="button"
              onMouseEnter={onUiHover}
              onClick={() => {
                onUiClick();
                onUpdateSave((p) => ({
                  ...p,
                  aimMode: p.aimMode === 'cursor' ? 'movement' : 'cursor',
                }));
              }}
              className="co-card px-4 py-3 text-left"
            >
              <div className="text-[#9e917d]">{t(lang, 'settingAimMode')}</div>
              <div className="mt-1 font-display text-sm tracking-wide text-[#e3bf76]">
                {save.aimMode === 'cursor' ? t(lang, 'aimModeCursor') : t(lang, 'aimModeMovement')}
              </div>
            </button>

            <button
              type="button"
              onMouseEnter={onUiHover}
              onClick={() => {
                onUiClick();
                onUpdateSave((p) => ({ ...p, dashToCursor: !p.dashToCursor }));
              }}
              className={`px-4 py-3 text-left ${save.dashToCursor ? 'co-card co-card-active' : 'co-card'}`}
            >
              <div className="text-[#9e917d]">{t(lang, 'settingDashToCursor')}</div>
              <div className="mt-1 font-display text-sm tracking-wide text-[#f3e6cf]">
                {save.dashToCursor ? 'ON' : 'OFF'}
              </div>
            </button>
          </div>

          <div className="border border-[#c7ab76]/22 bg-[#0b0909]/92 p-3.5 space-y-2">
            <div className="font-display text-[11px] uppercase tracking-[0.16em] text-[#d4b67d]">
              {t(lang, 'controlsLegendKbm')}
            </div>
            <div className="font-mono-num text-[11px] leading-relaxed text-[#d7cab4]">
              {t(lang, 'controlsHintKbm')}
            </div>
            <div className="border-t border-[#c7ab76]/15 pt-2 font-display text-[11px] uppercase tracking-[0.16em] text-[#9e917d]">
              {t(lang, 'controlsLegendPad')}
            </div>
            <div className="font-mono-num text-[11px] leading-relaxed text-[#b8aa93]">
              {t(lang, 'controlsHintPad')}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border border-[#c7ab76]/20 bg-[#0d0b0b] p-3.5">
            <button
              type="button"
              onMouseEnter={onUiHover}
              onClick={() => {
                onUiClick();
                onUpdateSave((p) => ({ ...p, hapticsEnabled: !p.hapticsEnabled }));
              }}
              className="flex items-center gap-3 text-left"
            >
              <div
                className={`h-5 w-9 border p-0.5 transition-colors ${
                  save.hapticsEnabled
                    ? 'border-[#d4b67d] bg-[#c7ab76]/25'
                    : 'border-[#c7ab76]/28 bg-[#120f0d]'
                }`}
              >
                <div
                  className={`h-3.5 w-3.5 bg-[#ecd08f] transition-transform ${
                    save.hapticsEnabled ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </div>
              <span className="font-display tracking-wide text-[#f3e6cf]">{t(lang, 'settingHaptics')}</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {hapticStatus && (
                <span className="font-mono-num text-[11px] text-[#e3bf76]">{hapticStatus}</span>
              )}
              {tauriBridge.hid.isSupported() && !tauriBridge.hid.isBlockedByPolicy() && (
                <button
                  type="button"
                  onMouseEnter={onUiHover}
                  onClick={async (e) => {
                    const btn = e.currentTarget;
                    onUiClick();
                    try {
                      await tauriBridge.connectDualSenseHid();
                    } finally {
                      btn.blur();
                      window.focus();
                      setHapticStatus(tauriBridge.getDualSenseSummary(lang));
                    }
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 font-display text-[11px] tracking-wider uppercase whitespace-nowrap shrink-0 ${
                    tauriBridge.hid.getState().connected ? 'co-btn-gold font-bold' : 'co-btn-ghost text-[#9ec4f5]'
                  }`}
                >
                  <Gamepad2 className="h-3.5 w-3.5" />
                  <span>
                    {tauriBridge.hid.getState().connected
                      ? t(lang, 'dualSenseConnectedLabel')
                      : t(lang, 'connectDualSenseBtn')}
                  </span>
                </button>
              )}
              <button
                type="button"
                onMouseEnter={onUiHover}
                onClick={async (e) => {
                  const btn = e.currentTarget;
                  onUiClick();
                  try {
                    await tauriBridge.testHapticsDiagnostic();
                  } finally {
                    btn.blur();
                    window.focus();
                    setHapticStatus(tauriBridge.getDualSenseSummary(lang));
                  }
                }}
                className="co-btn-ghost flex items-center gap-1.5 px-3 py-1.5 font-display text-[11px] tracking-wider uppercase text-[#e6be72] whitespace-nowrap shrink-0"
              >
                <Gamepad2 className="h-3.5 w-3.5" />
                <span>{t(lang, 'testHapticsBtn')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {category === 'audio' && (
        <div className="grid grid-cols-1 gap-3 max-w-xl text-xs">
          <div className="border border-[#c7ab76]/20 bg-[#0d0b0b] px-4 py-3">
            <div className="flex items-center justify-between text-[#9e917d]">
              <span>{t(lang, 'settingVolume')}</span>
              <span className="font-mono-num font-semibold text-[#ecd08f]">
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
              className="mt-2.5 w-full accent-[#d4b67d] cursor-pointer"
            />
          </div>

          <div className="border border-[#c7ab76]/20 bg-[#0d0b0b] px-4 py-3">
            <div className="flex items-center justify-between text-[#9e917d]">
              <span>{t(lang, 'settingMusicVolume')}</span>
              <span className="font-mono-num font-semibold text-[#ecd08f]">
                {Math.round((save.musicVolume ?? 0.7) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round((save.musicVolume ?? 0.7) * 100)}
              onChange={(e) =>
                onUpdateSave((p) => ({ ...p, musicVolume: Number(e.target.value) / 100 }))
              }
              className="mt-2.5 w-full accent-[#d4b67d] cursor-pointer"
            />
          </div>

          <div className="border border-[#c7ab76]/20 bg-[#0d0b0b] px-4 py-3">
            <div className="flex items-center justify-between text-[#9e917d]">
              <span>{t(lang, 'settingSfxVolume')}</span>
              <span className="font-mono-num font-semibold text-[#ecd08f]">
                {Math.round((save.sfxVolume ?? 0.85) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round((save.sfxVolume ?? 0.85) * 100)}
              onChange={(e) =>
                onUpdateSave((p) => ({ ...p, sfxVolume: Number(e.target.value) / 100 }))
              }
              className="mt-2.5 w-full accent-[#d4b67d] cursor-pointer"
            />
          </div>
        </div>
      )}

      {category === 'graphics' && (
        <div className={`grid gap-2.5 text-xs ${inPause ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
          <button
            type="button"
            onMouseEnter={onUiHover}
            onClick={() => {
              onUiClick();
              onUpdateSave((p) => ({
                ...p,
                fpsLimit:
                  p.fpsLimit === 240 ? 0 : p.fpsLimit === 0 ? 60 : p.fpsLimit === 60 ? 120 : 240,
              }));
            }}
            className="co-card px-4 py-3 text-left"
          >
            <div className="text-[#9e917d]">{t(lang, 'fpsLimitSetting')}</div>
            <div className="mt-1 font-mono-num font-semibold text-sm text-[#e3bf76]">
              {save.fpsLimit === 0 ? t(lang, 'fpsUncapped') : `${save.fpsLimit} FPS`}
            </div>
          </button>

          <button
            type="button"
            onMouseEnter={onUiHover}
            onClick={() => {
              onUiClick();
              onUpdateSave((p) => ({ ...p, shadowsEnabled: !p.shadowsEnabled }));
            }}
            className={`px-4 py-3 text-left ${save.shadowsEnabled ? 'co-card co-card-active' : 'co-card'}`}
          >
            <div className="text-[#9e917d]">{t(lang, 'settingShadows')}</div>
            <div className="mt-1 font-display text-sm tracking-wide text-[#f3e6cf]">
              {save.shadowsEnabled ? 'ON' : 'OFF'}
            </div>
          </button>

          <button
            type="button"
            onMouseEnter={onUiHover}
            onClick={() => {
              onUiClick();
              onUpdateSave((p) => ({ ...p, waterShadersEnabled: !p.waterShadersEnabled }));
            }}
            className={`px-4 py-3 text-left ${save.waterShadersEnabled ? 'co-card co-card-active' : 'co-card'}`}
          >
            <div className="text-[#9e917d]">{t(lang, 'settingWaterShaders')}</div>
            <div className="mt-1 font-display text-sm tracking-wide text-[#f3e6cf]">
              {save.waterShadersEnabled ? 'ON' : 'OFF'}
            </div>
          </button>

          <button
            type="button"
            onMouseEnter={onUiHover}
            onClick={() => {
              onUiClick();
              onUpdateSave((p) => ({ ...p, lowVfx: !p.lowVfx }));
            }}
            className={`px-4 py-3 text-left ${save.lowVfx ? 'co-card co-card-active' : 'co-card'}`}
          >
            <div className="text-[#9e917d] flex items-center gap-1.5">
              <Flame className="h-3.5 w-3.5" />
              {t(lang, 'settingLowVfx')}
            </div>
            <div className="mt-1 font-display text-sm tracking-wide text-[#f3e6cf]">
              {save.lowVfx ? 'ON' : 'OFF'}
            </div>
          </button>

          <button
            type="button"
            onMouseEnter={onUiHover}
            onClick={() => {
              onUiClick();
              onUpdateSave((p) => ({ ...p, ultCutsceneEnabled: !p.ultCutsceneEnabled }));
            }}
            className={`px-4 py-3 text-left ${save.ultCutsceneEnabled ? 'co-card co-card-active' : 'co-card'}`}
          >
            <div className="text-[#9e917d]">{t(lang, 'settingCutscene')}</div>
            <div className="mt-1 font-display text-sm tracking-wide text-[#f3e6cf]">
              {save.ultCutsceneEnabled ? 'ON' : 'OFF'}
            </div>
          </button>

          {fsSupported && (
            <button
              type="button"
              onMouseEnter={onUiHover}
              onClick={async (e) => {
                const btn = e.currentTarget;
                onUiClick();
                const res = await toggleFullscreen();
                setIsFs(res.active);
                setFsBlocked(res.blocked);
                btn.blur();
                window.focus();
              }}
              className={`px-4 py-3 text-left ${isFs ? 'co-card co-card-active' : 'co-card'}`}
            >
              <div className="text-[#9e917d] flex items-center gap-1.5">
                <Maximize2 className="h-3.5 w-3.5" />
                {t(lang, 'settingFullscreen')} (F11)
              </div>
              <div className="mt-1 font-display text-sm tracking-wide text-[#f3e6cf]">
                {isFs ? t(lang, 'fullscreenOn') : t(lang, 'fullscreenOff')}
              </div>
              {fsBlocked && (
                <div className="mt-1 text-[10px] text-[#e3a384]">
                  {t(lang, 'fullscreenBlockedHint')}
                </div>
              )}
            </button>
          )}
        </div>
      )}

      {category === 'gameplay' && (
        <div className="space-y-3 text-xs">
          <div className={`grid gap-2.5 ${inPause ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
            <button
              type="button"
              onMouseEnter={onUiHover}
              onClick={() => {
                onUiClick();
                onUpdateSave((p) => ({ ...p, language: p.language === 'ru' ? 'en' : 'ru' }));
              }}
              className="co-card px-4 py-3 text-left"
            >
              <div className="text-[#9e917d]">{t(lang, 'settingLanguage')}</div>
              <div className="mt-1 font-display text-sm tracking-wide text-[#f3e6cf]">
                {save.language === 'ru' ? 'Русский (RU)' : 'English (EN)'}
              </div>
            </button>

            <button
              type="button"
              onMouseEnter={onUiHover}
              onClick={() => {
                onUiClick();
                onUpdateSave((p) => ({
                  ...p,
                  halloweenOverride:
                    p.halloweenOverride === 'auto'
                      ? 'on'
                      : p.halloweenOverride === 'on'
                      ? 'off'
                      : 'auto',
                }));
              }}
              className="co-card px-4 py-3 text-left"
            >
              <div className="text-[#9e917d]">{t(lang, 'settingHalloween')}</div>
              <div className="mt-1 font-display text-sm tracking-wide text-[#f3e6cf]">
                {save.halloweenOverride === 'auto'
                  ? t(lang, 'halloweenAuto')
                  : save.halloweenOverride === 'on'
                  ? t(lang, 'halloweenOn')
                  : t(lang, 'halloweenOff')}
              </div>
            </button>
          </div>

          <button
            type="button"
            onMouseEnter={onUiHover}
            onClick={() => {
              onUiClick();
              onUpdateSave((p) => ({ ...p, invulnerable: !p.invulnerable }));
            }}
            className={`w-full border px-4 py-3 text-left transition-colors ${
              save.invulnerable ? 'border-[#8aa88e]/70 bg-[#141d15]' : 'co-card'
            }`}
          >
            <div className="text-[#9e917d] flex items-center gap-1.5">
              <Shield className="h-3.5 w-3.5" />
              {t(lang, 'settingInvuln')}
            </div>
            <div className="mt-1 font-display text-sm tracking-wide text-[#f3e6cf]">
              {save.invulnerable ? t(lang, 'invulnOn') : t(lang, 'invulnOff')}
            </div>
          </button>

          <button
            type="button"
            onMouseEnter={onUiHover}
            onClick={() => {
              onUiClick();
              onUpdateSave((p) => ({ ...p, showDebugControls: !p.showDebugControls }));
            }}
            className="flex w-full items-center gap-3 border border-[#c7ab76]/20 bg-[#0d0b0b] p-3.5 text-left"
          >
            <div
              className={`h-5 w-9 shrink-0 border p-0.5 transition-colors ${
                save.showDebugControls
                  ? 'border-[#d4b67d] bg-[#c7ab76]/25'
                  : 'border-[#c7ab76]/28 bg-[#120f0d]'
              }`}
            >
              <div
                className={`h-3.5 w-3.5 bg-[#ecd08f] transition-transform ${
                  save.showDebugControls ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </div>
            <div>
              <div className="font-display tracking-wide text-[#f3e6cf]">
                {t(lang, 'devModeSetting')}:{' '}
                {save.showDebugControls ? t(lang, 'devModeOn') : t(lang, 'devModeOff')}
              </div>
              <div className="text-[11px] text-[#9e917d]">{t(lang, 'devModeDesc')}</div>
            </div>
          </button>
        </div>
      )}
    </div>
  );
};
