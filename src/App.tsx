import { useCallback, useEffect, useRef, useState } from 'react';
import { GameOverOverlay } from './components/GameOverOverlay';
import { HudOverlay } from './components/HudOverlay';
import { StartOverlay } from './components/StartOverlay';
import { TouchControls } from './components/TouchControls';
import { GameEngine } from './game/GameEngine';
import { loadHighScores } from './game/storage';
import type { HudSnapshot, InputState } from './game/types';

function createInitialHud(): HudSnapshot {
  return {
    phase: 'attract',
    score: 0,
    distanceMeters: 0,
    speedKmh: 120,
    combo: 1,
    maxCombo: 1,
    comboTimerRatio: 0,
    nitroRatio: 1,
    nitroActive: false,
    isBraking: false,
    isScrapingRail: false,
    cameraMode: 'chase',
    isMuted: false,
    nearMissEvent: null,
    highScores: loadHighScores(),
    isNewRecord: false,
    newRecordId: null,
    webglError: null,
  };
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(createInitialHud);

  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const engine = new GameEngine(container, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStart = useCallback(() => {
    engineRef.current?.startNewRun();
  }, []);

  const handleReturnToMenu = useCallback(() => {
    engineRef.current?.returnToMenu();
  }, []);

  const handleToggleCamera = useCallback(() => {
    engineRef.current?.toggleCameraMode();
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleTogglePause = useCallback(() => {
    engineRef.current?.togglePause();
  }, []);

  const handleTouchControl = useCallback(
    (control: keyof InputState, pressed: boolean) => {
      engineRef.current?.setTouchControl(control, pressed);
    },
    [],
  );

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#0d1326]">
      {/* Isolated Three.js WebGL mount container (never torn down by HUD state updates) */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 h-full w-full"
        aria-label="Stormpass 3D mountain pass viewport"
      />

      {/* Graceful WebGL fallback if graphics context fails */}
      {hud.webglError && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0d1326] p-6">
          <div className="max-w-md rounded-xl border border-slate-600/40 bg-[#0a0f22] p-6 text-center">
            <h1 className="font-display text-2xl font-bold text-white">
              WebGL Required
            </h1>
            <p className="mt-2 text-sm text-slate-300">{hud.webglError}</p>
          </div>
        </div>
      )}

      {/* Phase-specific React overlays */}
      {!hud.webglError && hud.phase === 'attract' && (
        <StartOverlay
          highScores={hud.highScores}
          isMuted={hud.isMuted}
          onStart={handleStart}
          onToggleMute={handleToggleMute}
        />
      )}

      {!hud.webglError &&
        (hud.phase === 'playing' || hud.phase === 'paused') && (
          <>
            <HudOverlay
              hud={hud}
              onToggleCamera={handleToggleCamera}
              onToggleMute={handleToggleMute}
              onTogglePause={handleTogglePause}
              onRestart={handleStart}
              onReturnToMenu={handleReturnToMenu}
            />
            {hud.phase === 'playing' && (
              <TouchControls
                onControlChange={handleTouchControl}
                nitroActive={hud.nitroActive}
              />
            )}
          </>
        )}

      {!hud.webglError && hud.phase === 'crashed' && (
        <GameOverOverlay
          hud={hud}
          onRestart={handleStart}
          onReturnToMenu={handleReturnToMenu}
        />
      )}
    </main>
  );
}
