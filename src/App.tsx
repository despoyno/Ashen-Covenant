import React, { useEffect, useRef, useState } from 'react';
import type { HudSnapshot, SaveData, UpgradeChoice } from './core/types';
import { loadSave, persistSave } from './core/SaveManager';
import { GameEngine } from './game/GameEngine';
import { HubView } from './ui/HubView';
import { HudView } from './ui/HudView';
import { Modals } from './ui/Modals';

export function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const damageOverlayRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [save, setSave] = useState<SaveData>(() => loadSave());
  const [snap, setSnap] = useState<HudSnapshot | null>(null);

  useEffect(() => {
    if (!canvasMountRef.current || !damageOverlayRef.current) return;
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
          />
          <Modals
            snap={snap}
            lang={save.language}
            onSelectDraft={handleSelectDraft}
            onClaimChest={() => engineRef.current?.claimChestReward()}
            onResume={() => engineRef.current?.togglePause()}
            onAbandon={() => engineRef.current?.returnToHub()}
            onRestart={handleStartRun}
            onJumpWave={(sec) => engineRef.current?.jumpToWaveTime(sec)}
          />
        </>
      )}
    </div>
  );
}

export default App;
