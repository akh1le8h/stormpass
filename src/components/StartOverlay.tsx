import { Check, Lock, Maximize2, Minimize2, Play, Volume2, VolumeX } from 'lucide-react';
import { CAR_CATALOG, getCarSpec, isCarUnlocked } from '../game/constants';
import type { CarId, HighScoreEntry, QualityPreset } from '../game/types';
import { LeaderboardTable } from './LeaderboardTable';

interface StartOverlayProps {
  highScores: HighScoreEntry[];
  bestHighScore: number;
  selectedCarId: CarId;
  previewCarId: CarId;
  isMuted: boolean;
  isFullscreen: boolean;
  touchControlsEnabled: boolean;
  qualityPreset: QualityPreset;
  onSelectCar: (carId: CarId) => void;
  onStart: () => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onSetTouchControls: (enabled: boolean) => void;
  onSetQuality: (quality: QualityPreset) => void;
}

export function StartOverlay({
  highScores,
  bestHighScore,
  selectedCarId,
  previewCarId,
  isMuted,
  isFullscreen,
  touchControlsEnabled,
  qualityPreset,
  onSelectCar,
  onStart,
  onToggleMute,
  onToggleFullscreen,
  onSetTouchControls,
  onSetQuality,
}: StartOverlayProps) {
  const previewSpec = getCarSpec(previewCarId);
  const previewUnlocked = isCarUnlocked(previewCarId, bestHighScore);
  const unlockProgress =
    previewSpec.unlockScore > 0
      ? Math.min(100, Math.round((bestHighScore / previewSpec.unlockScore) * 100))
      : 100;

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between overflow-y-auto safe-area-inset bg-gradient-to-r from-[#050a16]/92 via-[#050a16]/52 to-transparent select-none">
      {/* Top championship header strip */}
      <div className="flex items-center justify-between gap-3 shrink-0">
        <span className="font-display text-xs font-bold uppercase tracking-[0.22em] text-slate-200/90 whitespace-nowrap truncate">
          Alpine Mountain Pass · Endless Run
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleFullscreen}
            className="clip-chamfer-sm inline-flex items-center gap-1.5 border border-white/15 bg-[#070d1c]/88 px-3 py-2 font-display text-xs font-bold uppercase tracking-wider text-slate-100 hover:border-cyan-400/70 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4 text-cyan-300" />
            ) : (
              <Maximize2 className="h-4 w-4 text-cyan-300" />
            )}
            <span className="hidden sm:inline">
              {isFullscreen ? 'Exit Full' : 'Fullscreen'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="clip-chamfer-sm inline-flex items-center gap-2 border border-white/15 bg-[#070d1c]/88 px-3.5 py-2 font-display text-xs font-bold uppercase tracking-wider text-slate-100 hover:border-cyan-400/70 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
          >
            {isMuted ? (
              <VolumeX className="h-4 w-4 text-rose-400" />
            ) : (
              <Volume2 className="h-4 w-4 text-cyan-300" />
            )}
            <span className="hidden sm:inline">
              {isMuted ? 'Audio Off' : 'Audio On'}
            </span>
          </button>
        </div>
      </div>

      {/* Left-anchored racing title & 3-Car Garage column letting the live 3D showcase car dominate the right viewport */}
      <div className="my-auto w-full max-w-[460px] py-3 sm:pl-4 lg:pl-8">
        <div>
          <h1 className="font-display text-5xl sm:text-6xl font-bold italic uppercase tracking-wider text-white leading-none drop-shadow-[0_6px_24px_rgba(0,0,0,0.65)]">
            STORMPASS
          </h1>
          <p className="mt-2.5 text-xs sm:text-sm leading-relaxed text-slate-200/90 max-w-sm">
            Carve sunlit alpine switchbacks by day and snowy mountain nights after dusk. Ride oncoming lanes for 2× score speed and pull handbrake drifts above 120 km/h to fill Nitro.
          </p>
        </div>

        {/* 3-Car Photorealistic Garage Selector */}
        <div className="mt-4 clip-chamfer border border-white/14 bg-[#070d1c]/88 p-3.5 sm:p-4 shadow-[0_18px_46px_rgba(0,0,0,0.58)]">
          <div className="flex items-baseline justify-between gap-2 mb-2.5">
            <span className="font-display text-[11px] font-bold uppercase tracking-[0.18em] text-cyan-300">
              Select Vehicle
            </span>
            <span className="font-mono-tabular text-[11px] text-slate-300">
              Best: {bestHighScore.toLocaleString()}
            </span>
          </div>

          <div
            className="grid grid-cols-3 gap-2"
            role="radiogroup"
            aria-label="Vehicle selection"
          >
            {CAR_CATALOG.map((car) => {
              const unlocked = isCarUnlocked(car.id, bestHighScore);
              const isPreviewing = previewCarId === car.id;
              const isEquipped = selectedCarId === car.id && unlocked;

              return (
                <button
                  key={car.id}
                  type="button"
                  role="radio"
                  aria-checked={isPreviewing}
                  onClick={() => onSelectCar(car.id)}
                  className={`relative flex flex-col justify-between p-2.5 text-left border transition-all cursor-pointer ${
                    isPreviewing
                      ? unlocked
                        ? 'border-cyan-400 bg-[#0d1a33]'
                        : 'border-amber-400/80 bg-[#1a1522]'
                      : 'border-white/10 bg-[#050914]/90 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span
                      className="h-3 w-6 border border-white/30 shrink-0"
                      style={{ backgroundColor: car.swatchHex }}
                      aria-hidden="true"
                    />
                    {unlocked ? (
                      isEquipped ? (
                        <Check className="h-3.5 w-3.5 text-cyan-300 shrink-0" />
                      ) : null
                    ) : (
                      <Lock className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                    )}
                  </div>

                  <div className="mt-2">
                    <div className="font-display text-xs font-bold uppercase tracking-wide text-white truncate">
                      {car.name}
                    </div>
                    <div
                      className={`mt-0.5 font-mono-tabular text-[10px] font-semibold truncate ${
                        unlocked ? 'text-cyan-300/90' : 'text-amber-300/90'
                      }`}
                    >
                      {unlocked ? 'Ready' : car.unlockLabel}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Preview Vehicle Specs & Unlock Progress */}
          <div className="mt-3 pt-2.5 border-t border-white/10">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-display text-xs font-bold uppercase tracking-wider text-white">
                {previewSpec.name}
              </span>
              <span className="text-[11px] text-slate-400 truncate">
                {previewSpec.subtitle}
              </span>
            </div>

            <div className="mt-2 grid grid-cols-3 gap-2.5">
              {[
                { label: 'Speed', val: previewSpec.statSpeed },
                { label: 'Accel', val: previewSpec.statAccel },
                { label: 'Grip', val: previewSpec.statHandling },
              ].map((stat) => (
                <div key={stat.label}>
                  <div className="flex justify-between text-[10px] font-display uppercase tracking-wider text-slate-400">
                    <span>{stat.label}</span>
                    <span className="font-mono-tabular text-slate-200">
                      {stat.val}
                    </span>
                  </div>
                  <div className="mt-1 h-1 w-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full transition-[width] duration-200"
                      style={{
                        width: `${stat.val}%`,
                        backgroundColor: previewUnlocked
                          ? previewSpec.accentHex
                          : '#f59e0b',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {!previewUnlocked && (
              <div className="mt-2.5 pt-2 border-t border-amber-400/20">
                <div className="flex items-center justify-between text-[11px] font-mono-tabular">
                  <span className="font-display font-bold uppercase tracking-wider text-amber-300">
                    Locked · Exceed {previewSpec.unlockScore.toLocaleString()} High Score
                  </span>
                  <span className="text-amber-200">{unlockProgress}%</span>
                </div>
                <div className="mt-1 h-1.5 w-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-500 to-yellow-300"
                    style={{ width: `${unlockProgress}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Dominant Slanted Race Trigger */}
        <div className="mt-4">
          {previewUnlocked ? (
            <button
              type="button"
              onClick={onStart}
              className="clip-slant w-full min-h-[52px] inline-flex items-center justify-center gap-2.5 bg-gradient-to-r from-cyan-400 via-sky-300 to-cyan-400 px-6 py-3 font-display text-base font-bold italic uppercase tracking-[0.18em] text-slate-950 hover:brightness-110 active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer shadow-[0_0_32px_rgba(34,211,238,0.4)]"
            >
              <Play className="h-5 w-5 fill-current" />
              <span>Start Race · {previewSpec.name}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onSelectCar(selectedCarId)}
              className="clip-slant w-full min-h-[52px] inline-flex items-center justify-center gap-2.5 border border-amber-400/50 bg-[#1a1622]/92 px-6 py-3 font-display text-sm font-bold italic uppercase tracking-[0.14em] text-amber-300 hover:bg-[#251f30] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Lock className="h-4 w-4 shrink-0" />
              <span>
                Locked ({previewSpec.unlockLabel}) · Use {getCarSpec(selectedCarId).name}
              </span>
            </button>
          )}
          <p className="mt-1.5 font-display text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-300/80">
            {touchControlsEnabled
              ? 'Touch pedals active · Tap Start Race'
              : 'Press Space or Enter to launch'}
          </p>
        </div>

        {/* Compact Settings & Top 5 Standings */}
        <div className="mt-4 clip-chamfer border border-white/14 bg-[#070d1c]/84 p-3.5 sm:p-4 shadow-[0_20px_50px_rgba(0,0,0,0.55)]">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <span className="block font-display text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                Touch Controls
              </span>
              <div
                className="grid grid-cols-2 gap-1 bg-[#050914] p-1 border border-white/10"
                role="group"
                aria-label="Touch controls toggle"
              >
                <button
                  type="button"
                  onClick={() => onSetTouchControls(true)}
                  aria-pressed={touchControlsEnabled}
                  className={`min-h-[34px] px-2 font-display text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap cursor-pointer ${
                    touchControlsEnabled
                      ? 'bg-cyan-400 text-slate-950'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  On
                </button>
                <button
                  type="button"
                  onClick={() => onSetTouchControls(false)}
                  aria-pressed={!touchControlsEnabled}
                  className={`min-h-[34px] px-2 font-display text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap cursor-pointer ${
                    !touchControlsEnabled
                      ? 'bg-slate-700 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Off
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <span className="block font-display text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                Graphics
              </span>
              <div
                className="grid grid-cols-2 gap-1 bg-[#050914] p-1 border border-white/10"
                role="group"
                aria-label="Graphics quality preset"
              >
                <button
                  type="button"
                  onClick={() => onSetQuality('high')}
                  aria-pressed={qualityPreset === 'high'}
                  className={`min-h-[34px] px-2 font-display text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap cursor-pointer ${
                    qualityPreset === 'high'
                      ? 'bg-cyan-400 text-slate-950'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  High
                </button>
                <button
                  type="button"
                  onClick={() => onSetQuality('balanced')}
                  aria-pressed={qualityPreset === 'balanced'}
                  className={`min-h-[34px] px-2 font-display text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap cursor-pointer ${
                    qualityPreset === 'balanced'
                      ? 'bg-slate-700 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Balanced
                </button>
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-display text-[11px] font-semibold uppercase tracking-wider text-slate-300 border-t border-white/10 pt-2.5">
            {touchControlsEnabled ? (
              <>
                <span className="text-cyan-300">Left: Steer</span>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-300">
                  Right: Gas / Brake / Handbrake / Nitro
                </span>
              </>
            ) : (
              <>
                <span>A/D Steer</span>
                <span aria-hidden="true">·</span>
                <span>W/S Speed</span>
                <span aria-hidden="true">·</span>
                <span className="text-amber-300">Space Drift</span>
                <span aria-hidden="true">·</span>
                <span className="text-cyan-300">Shift NOS</span>
                <span aria-hidden="true">·</span>
                <span>C Cam</span>
              </>
            )}
          </div>

          <div className="mt-3">
            <h2 className="mb-1 font-display text-[11px] font-bold uppercase tracking-[0.18em] text-cyan-300">
              Top 5 Standings
            </h2>
            <LeaderboardTable scores={highScores} />
          </div>
        </div>
      </div>

      <div className="h-1 shrink-0" aria-hidden="true" />
    </div>
  );
}
