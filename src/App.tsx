import React, { Component, useEffect, useRef, useState } from 'react';
import type { HudSnapshot, SaveData, UpgradeChoice } from './core/types';
import { loadSave, persistSave } from './core/SaveManager';
import { GameEngine } from './game/GameEngine';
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
          <h1 className="font-display text-2xl font-bold text-[#f3c978]">Project: Void Breach</h1>
          <p className="mt-3 max-w-lg text-sm text-[#b5ada0]">
            Ошибка инициализации интерфейса: {this.state.error.message}
          </p>
          <button
            onClick={() => window.location.reload()}
            className="mt-5 rounded-lg bg-[#c9953b] px-5 py-2 text-sm font-semibold text-[#0b0b0f]"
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

  useEffect(() => {
    if (!canvasMountRef.current || !damageOverlayRef.current) return;
    try {
      const engine = new GameEngine(
        canvasMountRef.current,
        damageOverlayRef.current,
        save,
        (nextSnap) => setSnap(nextSnap)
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

  const handleUpdateSave = (updater: (prev: SaveData) => SaveData) => {
    setSave((prev) => {
      const next = updater(prev);
      persistSave(next);
      engineRef.current?.syncSave(next);
      return next;
    });
  };

  const handleStartRun = () => {
    engineRef.current?.startRun();
  };

  const handleToggleInvuln = () => {
    handleUpdateSave((prev) => ({ ...prev, invulnerable: !prev.invulnerable }));
  };

  const handleSelectDraft = (choice: UpgradeChoice) => {
    engineRef.current?.selectDraftChoice(choice);
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0b0b0f]">
      {/* Dedicated isolated WebGL canvas container */}
      <div ref={canvasMountRef} className="absolute inset-0 h-full w-full" />

      {/* Fallback message if WebGPU/WebGL is disabled in browser */}
      {webglError && (
        <div className="pointer-events-none absolute inset-0 z-[2] flex items-center justify-center p-6">
          <div className="max-w-md rounded-xl border border-[#c9953b]/40 bg-[#12131c]/95 p-5 text-center">
            <div className="font-display text-lg font-bold text-[#f3c978]">WebGPU / WebGL недоступен</div>
            <p className="mt-2 text-xs text-[#b5ada0]">{webglError}</p>
          </div>
        </div>
      )}

      {/* 2D Floating Damage Numbers projection layer */}
      <div ref={damageOverlayRef} className="pointer-events-none absolute inset-0 overflow-hidden z-[5]" />

      {/* UI Overlays */}
      {(!snap || snap.phase === 'HUB') && (
        <HubView
          save={save}
          onUpdateSave={handleUpdateSave}
          onStartRun={handleStartRun}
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
          />
          <Modals
            snap={snap}
            lang={save.language}
            onSelectDraft={handleSelectDraft}
            onClaimChest={() => engineRef.current?.claimChestReward()}
            onClaimStoryRelic={() => engineRef.current?.claimStoryRelic()}
            onResume={() => engineRef.current?.togglePause()}
            onAbandon={() => engineRef.current?.returnToHub()}
            onRestart={handleStartRun}
            onJumpWave={(sec) => engineRef.current?.jumpToWaveTime(sec)}
            onNextEmote={() => engineRef.current?.triggerNextPauseEmote()}
            onRotatePauseCamera={(deltaRad) => engineRef.current?.rotatePauseCamera(deltaRad)}
          />
        </>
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
