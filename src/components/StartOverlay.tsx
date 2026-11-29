import { Play, Volume2, VolumeX } from 'lucide-react';
import type { HighScoreEntry } from '../game/types';
import { LeaderboardTable } from './LeaderboardTable';

interface StartOverlayProps {
  highScores: HighScoreEntry[];
  isMuted: boolean;
  onStart: () => void;
  onToggleMute: () => void;
}

export function StartOverlay({
  highScores,
  isMuted,
  onStart,
  onToggleMute,
}: StartOverlayProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-5 sm:p-8 bg-gradient-to-b from-[#070b17]/75 via-[#070b17]/30 to-[#070b17]/85">
      {/* Top minimal utility row */}
      <div className="flex items-center justify-between">
        <div className="text-xs font-medium tracking-wide text-slate-300">
          Stormpass · Four-Lane Alpine Highway
        </div>
        <button
          type="button"
          onClick={onToggleMute}
          className="pointer-events-auto inline-flex items-center gap-2 rounded-lg border border-slate-600/40 bg-[#0b1022]/90 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-[#141d38] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
        >
          {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          <span>{isMuted ? 'Audio Off' : 'Audio On'}</span>
        </button>
      </div>

      {/* Main focal anchor & Top 5 board */}
      <div className="pointer-events-auto mx-auto w-full max-w-md rounded-xl border border-slate-500/25 bg-[#0a0f22]/92 p-6 sm:p-7 shadow-2xl">
        <div className="space-y-2">
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white">
            Stormpass
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            Carve through twilight storm fog on a four-lane mountain pass. Skim traffic and steel guardrails at speed to build combo multipliers.
          </p>
        </div>

        <div className="mt-6">
          <button
            type="button"
            onClick={onStart}
            className="w-full inline-flex items-center justify-center gap-2.5 rounded-lg bg-sky-400 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-sky-300 active:scale-[0.99] transition-all whitespace-nowrap cursor-pointer"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Start Run</span>
          </button>
          <p className="mt-2.5 text-center text-xs text-slate-400">
            Press Space or Enter to launch
          </p>
        </div>

        {/* Clean controls reference */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-xs text-slate-400 border-t border-slate-700/50 pt-4">
          <span>A / D or Arrows: Steer</span>
          <span aria-hidden="true">·</span>
          <span>W / S: Speed</span>
          <span aria-hidden="true">·</span>
          <span>Shift / Space: Nitro</span>
          <span aria-hidden="true">·</span>
          <span>C: Camera</span>
        </div>

        {/* Top 5 High Scores */}
        <div className="mt-5">
          <h2 className="mb-2 text-xs font-semibold tracking-wide text-slate-300">
            Top 5 High Scores
          </h2>
          <LeaderboardTable scores={highScores} />
        </div>
      </div>

      <div className="h-4" aria-hidden="true" />
    </div>
  );
}
