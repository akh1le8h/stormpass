import { Camera, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { HudSnapshot, QualityPreset } from '../game/types';

interface HudOverlayProps {
  hud: HudSnapshot;
  onToggleCamera: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onReturnToMenu: () => void;
  onSetTouchControls: (enabled: boolean) => void;
  onSetQuality: (quality: QualityPreset) => void;
}

export function HudOverlay({
  hud,
  onToggleCamera,
  onToggleMute,
  onTogglePause,
  onRestart,
  onReturnToMenu,
  onSetTouchControls,
  onSetQuality,
}: HudOverlayProps) {
  const nitroPercent = Math.round(hud.nitroRatio * 100);
  const comboPercent = Math.round(hud.comboTimerRatio * 100);

  return (
    <>
      {/* Edge-anchored non-blocking driving HUD */}
      <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between safe-area-inset">
        {/* Top Row: Score/Combo (Left) & Utility Toggles (Right) */}
        <div className="flex items-start justify-between gap-3">
          {/* Top-Left Score & Combo */}
          <div className="min-w-[155px] sm:min-w-[178px] rounded-xl border border-slate-500/20 bg-[#0a0f20]/86 px-3.5 py-2.5 sm:px-4 sm:py-3">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-xs font-medium text-slate-400">Score</span>
              <span className="font-mono-tabular text-xs text-slate-400">
                {hud.distanceMeters.toLocaleString()} m
              </span>
            </div>
            <div className="mt-0.5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-white font-mono-tabular">
              {hud.score.toLocaleString()}
            </div>

            {/* Active Combo Multiplier & Decaying Bar */}
            <div className="mt-2 pt-2 border-t border-slate-700/50">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-400">Combo</span>
                <span
                  className={`font-display font-bold font-mono-tabular ${
                    hud.combo > 1 ? 'text-amber-400' : 'text-slate-400'
                  }`}
                >
                  x{hud.combo}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-amber-400 transition-[width] duration-75"
                  style={{ width: `${comboPercent}%` }}
                />
              </div>
            </div>
          </div>

          {/* Top-Center Floating Near-Miss Popup */}
          <div className="pointer-events-none flex-1 flex justify-center pt-1">
            {hud.nearMissEvent && (
              <div
                key={hud.nearMissEvent.id}
                className="animate-near-miss rounded-lg border border-amber-400/40 bg-[#0b1024]/92 px-3.5 py-2 text-center shadow-lg"
              >
                <div className="font-display text-sm sm:text-base font-bold tracking-wider text-amber-300">
                  {hud.nearMissEvent.label}
                </div>
                <div className="font-mono-tabular text-xs font-semibold text-white">
                  +{hud.nearMissEvent.points.toLocaleString()} · x{hud.nearMissEvent.combo}
                </div>
              </div>
            )}
          </div>

          {/* Top-Right Compact Utility Controls */}
          <div className="pointer-events-auto flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleCamera}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-500/25 bg-[#0a0f20]/88 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-[#141d38] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Toggle Camera (C)"
            >
              <Camera className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {hud.cameraMode === 'chase' ? 'Chase' : 'Hood'}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-500/25 bg-[#0a0f20]/88 p-2 text-slate-200 hover:bg-[#141d38] hover:text-white transition-colors shrink-0 cursor-pointer"
              aria-label={hud.isMuted ? 'Unmute audio' : 'Mute audio'}
              title="Toggle Audio (M)"
            >
              {hud.isMuted ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={onTogglePause}
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-500/25 bg-[#0a0f20]/88 p-2 text-slate-200 hover:bg-[#141d38] hover:text-white transition-colors shrink-0 cursor-pointer"
              aria-label={hud.phase === 'paused' ? 'Resume run' : 'Pause run'}
              title="Pause (Esc)"
            >
              {hud.phase === 'paused' ? (
                <Play className="h-4 w-4" />
              ) : (
                <Pause className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Bottom Row: Speedometer & Nitro Gauge (automatically sits clear above right-hand touch pedals when active) */}
        <div
          className={`flex items-end justify-end transition-[padding] duration-150 ${
            hud.touchControlsEnabled ? 'pb-36 sm:pb-40' : 'pb-0'
          }`}
        >
          <div className="w-[172px] sm:w-[196px] rounded-xl border border-slate-500/20 bg-[#0a0f20]/86 px-3.5 py-2.5 sm:px-4 sm:py-3">
            <div className="flex items-baseline justify-between">
              <span
                className={`font-display text-3xl sm:text-4xl font-bold leading-none font-mono-tabular ${
                  hud.nitroActive
                    ? 'text-sky-300'
                    : hud.isBraking
                      ? 'text-rose-400'
                      : 'text-white'
                }`}
              >
                {hud.speedKmh}
              </span>
              <span className="text-xs font-medium text-slate-400">km/h</span>
            </div>

            {/* Nitro Boost Gauge */}
            <div className="mt-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-400">
                  {hud.nitroActive ? 'Nitro Active' : 'Nitro Boost'}
                </span>
                <span className="font-mono-tabular text-sky-300">
                  {nitroPercent}%
                </span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full transition-[width] duration-75 ${
                    hud.nitroActive ? 'bg-sky-300' : 'bg-sky-500'
                  }`}
                  style={{ width: `${nitroPercent}%` }}
                />
              </div>
            </div>

            {hud.isScrapingRail && (
              <div className="mt-2 text-xs font-semibold text-amber-400">
                Guardrail Scrape
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Pause Modal Overlay */}
      {hud.phase === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#060914]/78 p-4">
          <div className="w-full max-w-xs rounded-xl border border-slate-500/25 bg-[#0a0f22] p-6 shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-white">
              Paused
            </h2>
            <p className="mt-1 text-sm text-slate-400 font-mono-tabular">
              {hud.score.toLocaleString()} pts · {hud.distanceMeters.toLocaleString()} m
            </p>

            {/* Quick mid-run settings */}
            <div className="mt-4 space-y-2.5 border-y border-slate-700/50 py-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-300">Touch Controls</span>
                <button
                  type="button"
                  onClick={() => onSetTouchControls(!hud.touchControlsEnabled)}
                  className={`rounded-md px-3 py-1.5 font-semibold cursor-pointer ${
                    hud.touchControlsEnabled
                      ? 'bg-sky-400 text-slate-950'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {hud.touchControlsEnabled ? 'On' : 'Off'}
                </button>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-300">Graphics</span>
                <button
                  type="button"
                  onClick={() =>
                    onSetQuality(
                      hud.qualityPreset === 'high' ? 'balanced' : 'high',
                    )
                  }
                  className="rounded-md bg-slate-800 px-3 py-1.5 font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer"
                >
                  {hud.qualityPreset === 'high' ? 'High' : 'Balanced'}
                </button>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onTogglePause}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-sky-400 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-sky-300 transition-colors cursor-pointer"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Resume</span>
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg border border-slate-600/50 bg-[#121a33] px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-[#1a2547] transition-colors cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Restart Run</span>
              </button>
              <button
                type="button"
                onClick={onReturnToMenu}
                className="w-full min-h-[40px] rounded-lg px-4 py-2 text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
