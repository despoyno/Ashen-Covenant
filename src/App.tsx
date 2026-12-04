import React, { Component, useCallback, useEffect, useRef, useState } from 'react';
import type { HudSnapshot, InputDevice, PauseEmoteKind, SaveData, UpgradeChoice } from './core/types';
import { createNewGameSave, loadAutosave, loadSave, loadSlotEntry, persistSave, saveToSlot } from './core/SaveManager';
import { GameEngine, type HubScreenMode } from './game/GameEngine';
import type { MenuTrackId } from './systems/AudioSystem';
import { isFullscreenSupported, toggleFullscreen } from './systems/Fullscreen';
import { GamepadUiNavigator } from './systems/GamepadUiNavigator';
import { t } from './i18n/translations';
import { getDefaultPauseIdle } from './models/HeroAnimConfig';
import type { ShowcaseItemKey, ShowcaseWeaponKey } from './models/WeaponShowcaseModels';
import { HubView } from './ui/HubView';
import { HudView } from './ui/HudView';
import { Modals } from './ui/Modals';

interface BoundaryState {
  error: Error | null;
}

class AppErrorBoundary extends Component<{ children: React.ReactNode }, BoundaryState> {
  state: BoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#0b0b0f] p-6 text-center text-[#e7e2da]">
          <h1 className="font-display text-2xl font-bold text-[#d8bb83]">Пепел Завета</h1>
          <p className="mt-3 max-w-lg text-sm text-[#b5ada0]">
            Ошибка инициализации интерфейса: {this.state.error.message}
          </p>
          <button
            onClick={() => window.location.reload()}
            className="co-btn-gold mt-5 px-5 py-2 text-sm font-semibold uppercase tracking-wider"
          >
            Перезагрузить
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function GameShell() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const damageOverlayRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [save, setSave] = useState<SaveData>(() => loadSave());
  const [snap, setSnap] = useState<HudSnapshot | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [uiInputDevice, setUiInputDevice] = useState<InputDevice>('kbm');

  const saveRef = useRef<SaveData>(save);
  saveRef.current = save;
  const snapRef = useRef<HudSnapshot | null>(snap);
  snapRef.current = snap;

  useEffect(() => {
    if (!canvasMountRef.current || !damageOverlayRef.current) return;
    try {
      const engine = new GameEngine(
        canvasMountRef.current,
        damageOverlayRef.current,
        save,
        (nextSnap) => setSnap(nextSnap),
        (nextSave) => setSave(nextSave)
      );
      engineRef.current = engine;
      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[Void Breach] WebGL/Engine init error:', err);
      setWebglError(msg);
      return undefined;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const padNav = new GamepadUiNavigator({
      isActive: () => {
        const s = snapRef.current;
        return !s || s.phase !== 'PLAYING' || Boolean(s.storyLoreKey);
      },
      isHapticsEnabled: () => saveRef.current.hapticsEnabled,
      onRotate3d: (deltaRad) => {
        if (snapRef.current?.phase === 'PAUSED') {
          engineRef.current?.rotatePauseCamera(deltaRad);
        } else {
          engineRef.current?.rotateHubPreview(deltaRad);
        }
      },
      onActiveInputChange: (device) => {
        setUiInputDevice(device);
        engineRef.current?.notifyInputDevice(device);
      },
    });
    return () => padNav.dispose();
  }, []);

  const handleUpdateSave = useCallback((updater: (prev: SaveData) => SaveData) => {
    setSave((prev) => {
      const next = updater(prev);
      persistSave(next);
      engineRef.current?.syncSave(next);
      return next;
    });
  }, []);

  const handleNewGame = useCallback(() => {
    setSave((prev) => {
      const fresh = createNewGameSave(prev);
      engineRef.current?.syncSave(fresh);
      return fresh;
    });
  }, []);

  const handleStartRun = useCallback(() => {
    engineRef.current?.startRun();
  }, []);

  const handleToggleInvuln = useCallback(() => {
    handleUpdateSave((prev) => ({ ...prev, invulnerable: !prev.invulnerable }));
  }, [handleUpdateSave]);

  const handleToggleDebugMode = useCallback(() => {
    handleUpdateSave((prev) => ({ ...prev, showDebugControls: !prev.showDebugControls }));
  }, [handleUpdateSave]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F9') {
        e.preventDefault();
        handleToggleDebugMode();
      } else if (
        (e.key === 'F11' || (e.altKey && e.key === 'Enter')) &&
        isFullscreenSupported()
      ) {
        e.preventDefault();
        void toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleToggleDebugMode]);

  const handleSelectDraft = useCallback((choice: UpgradeChoice) => {
    engineRef.current?.selectDraftChoice(choice);
  }, []);

  const handleScreenModeChange = useCallback((mode: HubScreenMode) => {
    engineRef.current?.setHubScreen(mode);
  }, []);

  const handleSetConstellationMode = useCallback((active: boolean) => {
    engineRef.current?.setInspectConstellationMode(active);
  }, []);

  const handleSetInspectWeapon = useCallback((key: ShowcaseWeaponKey) => {
    engineRef.current?.setInspectWeapon(key);
  }, []);

  const handleSetPauseInspectItem = useCallback((key: ShowcaseItemKey | null) => {
    engineRef.current?.setPauseInspectItem(key);
  }, []);

  const handleRotatePreview = useCallback((deltaRad: number) => {
    engineRef.current?.rotateHubPreview(deltaRad);
  }, []);

  const handleMenuTrackChange = useCallback((track: MenuTrackId) => {
    engineRef.current?.setMenuMusicTrack(track);
  }, []);

  const handleUiClick = useCallback(() => {
    engineRef.current?.playUiClick();
  }, []);

  const handleUiHover = useCallback(() => {
    engineRef.current?.playUiHover();
  }, []);

  const handleForgeSound = useCallback(() => {
    engineRef.current?.playForgeSound();
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0c0a09]">
      {/* Dedicated isolated WebGPU/WebGL canvas container */}
      <div ref={canvasMountRef} className="absolute inset-0 h-full w-full" />

      {/* Fallback message if WebGPU/WebGL is disabled in browser */}
      {webglError && (
        <div className="pointer-events-none absolute inset-0 z-[2] flex items-center justify-center p-6">
          <div className="co-panel max-w-md p-5 text-center">
            <div className="font-display text-lg font-bold text-[#f3c978]">WebGPU / WebGL недоступен</div>
            <p className="mt-2 text-xs text-[#b5ada0]">{webglError}</p>
          </div>
        </div>
      )}

      {/* 2D Floating Damage Numbers projection layer */}
      <div ref={damageOverlayRef} className="pointer-events-none absolute inset-0 overflow-hidden z-[5]" />

      {/* Subtle Dark Fantasy Surface Grain */}
      <div className="df-grain fixed inset-0 z-[40]" aria-hidden="true" />

      {/* UI Overlays */}
      {(!snap || snap.phase === 'HUB') && (
        <HubView
          save={save}
          onUpdateSave={handleUpdateSave}
          onNewGame={handleNewGame}
          onStartRun={handleStartRun}
          onScreenModeChange={handleScreenModeChange}
          onSetConstellationMode={handleSetConstellationMode}
          onSetInspectWeapon={handleSetInspectWeapon}
          onRotatePreview={handleRotatePreview}
          onUiClick={handleUiClick}
          onUiHover={handleUiHover}
          onForgeSound={handleForgeSound}
          pauseEmote={snap?.pauseEmote ?? getDefaultPauseIdle(save.selectedHero)}
          onCyclePauseEmote={(dir) => engineRef.current?.triggerNextPauseEmote(dir)}
          onSelectPauseEmote={(poseId) => engineRef.current?.setPauseEmote(poseId)}
          onSetShopAudio={(active) => engineRef.current?.setShopForgeAudio(active)}
          onMenuTrackChange={handleMenuTrackChange}
          onExitSession={() => engineRef.current?.stopAllAudio()}
          onLoadActiveRunSlot={(slotId) => {
            const entry = loadSlotEntry(slotId);
            if (!entry) return;
            setSave(entry.save);
            if (entry.activeRun) {
              engineRef.current?.loadActiveRun(entry.save, entry.activeRun);
            } else {
              engineRef.current?.syncSave(entry.save);
            }
          }}
          onLoadAutosave={() => {
            const loaded = loadAutosave();
            if (!loaded) return;
            setSave(loaded);
            engineRef.current?.syncSave(loaded);
          }}
        />
      )}

      {snap && snap.phase !== 'HUB' && (
        <>
          <HudView
            snap={snap}
            lang={save.language}
            onPause={() => engineRef.current?.togglePause()}
            onToggleInvuln={handleToggleInvuln}
            onJumpWave={(sec) => engineRef.current?.jumpToWaveTime(sec)}
            onAdjustZoom={(delta) => engineRef.current?.adjustCameraZoom(delta)}
            onDebugLevelUp={(levels) => engineRef.current?.debugLevelUp(levels)}
            onDebugFillUlt={() => engineRef.current?.debugFillUlt()}
            onDebugHealFull={() => engineRef.current?.debugHealFull()}
            onDebugKillAllMobs={() => engineRef.current?.debugKillAllMobs()}
            onDebugSpawn={(kind) => engineRef.current?.debugSpawnEntity(kind)}
            onDebugAddCurrency={(gold, mats) => engineRef.current?.debugAddCurrency(gold, mats)}
            onDebugUnlockAll={() => engineRef.current?.debugUnlockAll()}
            onDebugSetTimeScale={(scale) => engineRef.current?.debugSetTimeScale(scale)}
          />
          <Modals
            snap={snap}
            save={save}
            lang={save.language}
            onUpdateSave={handleUpdateSave}
            onSelectDraft={handleSelectDraft}
            onClaimChest={() => engineRef.current?.claimChestReward()}
            onClaimStoryRelic={() => engineRef.current?.claimStoryRelic()}
            onResume={() => engineRef.current?.togglePause()}
            onAbandon={() => engineRef.current?.returnToHub()}
            onRestart={handleStartRun}
            onJumpWave={(sec) => engineRef.current?.jumpToWaveTime(sec)}
            onDebugLevelUp={(levels) => engineRef.current?.debugLevelUp(levels)}
            onDebugFillUlt={() => engineRef.current?.debugFillUlt()}
            onDebugAddCurrency={(gold, mats) => engineRef.current?.debugAddCurrency(gold, mats)}
            onDebugUnlockAll={() => engineRef.current?.debugUnlockAll()}
            onRotatePauseCamera={(deltaRad) => engineRef.current?.rotatePauseCamera(deltaRad)}
            onCyclePauseEmote={(dir: -1 | 1) => engineRef.current?.triggerNextPauseEmote(dir)}
            onSelectPauseEmote={(poseId: PauseEmoteKind) => engineRef.current?.setPauseEmote(poseId)}
            onSetPauseInspectItem={handleSetPauseInspectItem}
            onSavePostRunSlot={(slotId) => saveToSlot(slotId, save, null)}
            onUiClick={handleUiClick}
          />
        </>
      )}

      {(!snap || snap.phase !== 'PLAYING' || Boolean(snap.storyLoreKey)) &&
        (uiInputDevice === 'gamepad' || snap?.activeInput === 'gamepad') && (
          <div className="pointer-events-none fixed bottom-1.5 left-1/2 z-[26] -translate-x-1/2 border border-[#c7ab76]/35 bg-[#090808]/92 px-3.5 py-1 font-mono-num text-[10px] md:text-[11px] tracking-wider text-[#e9d5aa] whitespace-nowrap shadow-[0_6px_18px_rgba(0,0,0,0.85)]">
            {t(save.language, 'gamepadUiLegend')}
          </div>
        )}
    </div>
  );
}

export function App() {
  return (
    <AppErrorBoundary>
      <GameShell />
    </AppErrorBoundary>
  );
}

export default App;
