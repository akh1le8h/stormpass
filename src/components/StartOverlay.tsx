import { Play, Volume2, VolumeX } from 'lucide-react';
import type { HighScoreEntry, QualityPreset } from '../game/types';
import { LeaderboardTable } from './LeaderboardTable';

interface StartOverlayProps {
  highScores: HighScoreEntry[];
  isMuted: boolean;
  touchControlsEnabled: boolean;
  qualityPreset: QualityPreset;
  onStart: () => void;
  onToggleMute: () => void;
  onSetTouchControls: (enabled: boolean) => void;
  onSetQuality: (quality: QualityPreset) => void;
}

export function StartOverlay({
  highScores,
  isMuted,
  touchControlsEnabled,
  qualityPreset,
  onStart,
  onToggleMute,
  onSetTouchControls,
  onSetQuality,
}: StartOverlayProps) {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between overflow-y-auto safe-area-inset bg-gradient-to-b from-[#070b17]/78 via-[#070b17]/32 to-[#070b17]/88">
      {/* Top minimal utility row */}
      <div className="flex items-center justify-between gap-3 shrink-0 pb-3">
        <div className="text-xs font-medium tracking-wide text-slate-300">
          Stormpass · Four-Lane Alpine Highway
        </div>
        <button
          type="button"
          onClick={onToggleMute}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-600/40 bg-[#0b1022]/90 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-[#141d38] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
        >
          {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          <span>{isMuted ? 'Audio Off' : 'Audio On'}</span>
        </button>
      </div>

      {/* Main focal anchor, Android/Menu toggles & Top 5 board */}
      <div className="my-auto mx-auto w-full max-w-md rounded-xl border border-slate-500/25 bg-[#0a0f22]/92 p-5 sm:p-7 shadow-2xl">
        <div className="space-y-1.5">
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white">
            Stormpass
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            Carve through rain-slicked twilight fog on a four-lane mountain pass. Skim traffic and steel guardrails at speed to chain combo multipliers.
          </p>
        </div>

        <div className="mt-5">
          <button
            type="button"
            onClick={onStart}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2.5 rounded-lg bg-sky-400 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-sky-300 active:scale-[0.99] transition-all whitespace-nowrap cursor-pointer"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Start Run</span>
          </button>
          <p className="mt-2 text-center text-xs text-slate-400">
            {touchControlsEnabled
              ? 'Touch controls active · Tap Start Run to drive'
              : 'Press Space or Enter to launch'}
          </p>
        </div>

        {/* Menu Settings Row: Touch Controls Toggle & Graphics Quality */}
        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-700/50 pt-4">
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-400">
              Touch Controls
            </span>
            <div
              className="grid grid-cols-2 gap-1 rounded-lg bg-[#070b19] p-1 border border-slate-700/60"
              role="group"
              aria-label="Touch controls toggle"
            >
              <button
                type="button"
                onClick={() => onSetTouchControls(true)}
                aria-pressed={touchControlsEnabled}
                className={`min-h-[36px] rounded-md px-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  touchControlsEnabled
                    ? 'bg-sky-400 text-slate-950'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                On
              </button>
              <button
                type="button"
                onClick={() => onSetTouchControls(false)}
                aria-pressed={!touchControlsEnabled}
                className={`min-h-[36px] rounded-md px-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  !touchControlsEnabled
                    ? 'bg-slate-700 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Off
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-400">
              Graphics Quality
            </span>
            <div
              className="grid grid-cols-2 gap-1 rounded-lg bg-[#070b19] p-1 border border-slate-700/60"
              role="group"
              aria-label="Graphics quality preset"
            >
              <button
                type="button"
                onClick={() => onSetQuality('high')}
                aria-pressed={qualityPreset === 'high'}
                className={`min-h-[36px] rounded-md px-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  qualityPreset === 'high'
                    ? 'bg-sky-400 text-slate-950'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                High
              </button>
              <button
                type="button"
                onClick={() => onSetQuality('balanced')}
                aria-pressed={qualityPreset === 'balanced'}
                className={`min-h-[36px] rounded-md px-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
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

        {/* Clean controls reference */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-slate-400 border-t border-slate-700/50 pt-3.5">
          {touchControlsEnabled ? (
            <>
              <span>Left Pads: Steer</span>
              <span aria-hidden="true">·</span>
              <span>Right Pads: Gas, Brake & Nitro</span>
            </>
          ) : (
            <>
              <span>A / D or Arrows: Steer</span>
              <span aria-hidden="true">·</span>
              <span>W / S: Speed</span>
              <span aria-hidden="true">·</span>
              <span>Shift / Space: Nitro</span>
              <span aria-hidden="true">·</span>
              <span>C: Camera</span>
            </>
          )}
        </div>

        {/* Top 5 High Scores */}
        <div className="mt-4">
          <h2 className="mb-1.5 text-xs font-semibold tracking-wide text-slate-300">
            Top 5 High Scores
          </h2>
          <LeaderboardTable scores={highScores} />
        </div>
      </div>

      <div className="h-3 shrink-0" aria-hidden="true" />
    </div>
  );
}
