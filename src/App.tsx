import { useCallback, useEffect, useRef, useState } from 'react';
import { GameOverOverlay } from './components/GameOverOverlay';
import { HudOverlay } from './components/HudOverlay';
import { StartOverlay } from './components/StartOverlay';
import { TouchControls } from './components/TouchControls';
import { GameEngine } from './game/GameEngine';
import {
  getBestHighScore,
  loadHighScores,
  loadUserSettings,
} from './game/storage';
import type {
  CarId,
  HudSnapshot,
  InputState,
  QualityPreset,
} from './game/types';

function createInitialHud(): HudSnapshot {
  const settings = loadUserSettings();
  const highScores = loadHighScores();
  return {
    phase: 'attract',
    score: 0,
    distanceMeters: 0,
    speedKmh: 68,
    combo: 1,
    maxCombo: 1,
    comboTimerRatio: 0,
    nitroRatio: 0.5,
    nitroActive: false,
    isBraking: false,
    isHandbraking: false,
    isDrifting: false,
    isWrongWay: false,
    isScrapingRail: false,
    inSnowZone: false,
    snowIntensity: 0,
    nightFactor: 0,
    dayCount: 1,
    daysCompleted: 0,
    cyclePhaseProgress: 0,
    onRoadSnow: false,
    slipIntensity: 0,
    showCrashOverlay: false,
    cameraMode: 'chase',
    isMuted: false,
    touchControlsEnabled: settings.touchControls,
    qualityPreset: settings.quality,
    selectedCarId: settings.selectedCarId,
    previewCarId: settings.selectedCarId,
    bestHighScore: getBestHighScore(highScores),
    nearMissEvent: null,
    highScores,
    isNewRecord: false,
    newRecordId: null,
    webglError: null,
  };
}

export default function App() {
  const rootRef = useRef<HTMLElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(createInitialHud);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  useEffect(() => {
    const syncFullscreen = () => {
      const doc = document as Document & {
        webkitFullscreenElement?: Element | null;
      };
      setIsFullscreen(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
    };
    syncFullscreen();
    document.addEventListener('fullscreenchange', syncFullscreen);
    document.addEventListener('webkitfullscreenchange', syncFullscreen);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen);
      document.removeEventListener('webkitfullscreenchange', syncFullscreen);
    };
  }, []);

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

  const handleSelectCar = useCallback((carId: CarId) => {
    engineRef.current?.selectCar(carId);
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

  const handleSetTouchControls = useCallback((enabled: boolean) => {
    engineRef.current?.setTouchControlsEnabled(enabled);
  }, []);

  const handleSetQuality = useCallback((quality: QualityPreset) => {
    engineRef.current?.setQualityPreset(quality);
  }, []);

  const handleTouchControl = useCallback(
    (control: keyof InputState, pressed: boolean) => {
      engineRef.current?.setTouchControl(control, pressed);
    },
    [],
  );

  const handleToggleFullscreen = useCallback(() => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const target = (rootRef.current ?? document.documentElement) as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };

    try {
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        if (doc.exitFullscreen) {
          void Promise.resolve(doc.exitFullscreen()).catch(() => {});
        } else if (doc.webkitExitFullscreen) {
          void Promise.resolve(doc.webkitExitFullscreen()).catch(() => {});
        }
      } else if (target.requestFullscreen) {
        void Promise.resolve(target.requestFullscreen()).catch(() => {});
      } else if (target.webkitRequestFullscreen) {
        void Promise.resolve(target.webkitRequestFullscreen()).catch(() => {});
      }
    } catch {
      // Ignore fullscreen rejections in restricted embedded contexts
    }
  }, []);

  return (
    <main
      ref={rootRef}
      className="relative h-[100dvh] w-screen overflow-hidden bg-[#162138] select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Isolated Three.js WebGL mount container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 h-full w-full touch-none"
        aria-label="Stormpass 3D mountain pass viewport"
      />

      {/* Graceful WebGL fallback */}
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
          bestHighScore={hud.bestHighScore}
          selectedCarId={hud.selectedCarId}
          previewCarId={hud.previewCarId}
          isMuted={hud.isMuted}
          isFullscreen={isFullscreen}
          touchControlsEnabled={hud.touchControlsEnabled}
          qualityPreset={hud.qualityPreset}
          onSelectCar={handleSelectCar}
          onStart={handleStart}
          onToggleMute={handleToggleMute}
          onToggleFullscreen={handleToggleFullscreen}
          onSetTouchControls={handleSetTouchControls}
          onSetQuality={handleSetQuality}
        />
      )}

      {!hud.webglError &&
        (hud.phase === 'playing' || hud.phase === 'paused') && (
          <>
            <HudOverlay
              hud={hud}
              isFullscreen={isFullscreen}
              onToggleCamera={handleToggleCamera}
              onToggleMute={handleToggleMute}
              onToggleFullscreen={handleToggleFullscreen}
              onTogglePause={handleTogglePause}
              onRestart={handleStart}
              onReturnToMenu={handleReturnToMenu}
              onSetTouchControls={handleSetTouchControls}
              onSetQuality={handleSetQuality}
            />
            {hud.phase === 'playing' && hud.touchControlsEnabled && (
              <TouchControls
                onControlChange={handleTouchControl}
                nitroActive={hud.nitroActive}
                isDrifting={hud.isDrifting}
              />
            )}
          </>
        )}

      {!hud.webglError && hud.phase === 'crashed' && hud.showCrashOverlay && (
        <GameOverOverlay
          hud={hud}
          onRestart={handleStart}
          onReturnToMenu={handleReturnToMenu}
        />
      )}
    </main>
  );
}
