import { RotateCcw } from 'lucide-react';
import type { HudSnapshot } from '../game/types';
import { LeaderboardTable } from './LeaderboardTable';

interface GameOverOverlayProps {
  hud: HudSnapshot;
  onRestart: () => void;
  onReturnToMenu: () => void;
}

export function GameOverOverlay({
  hud,
  onRestart,
  onReturnToMenu,
}: GameOverOverlayProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center overflow-y-auto safe-area-inset bg-[#060914]/78">
      <div className="my-auto w-full max-w-md rounded-xl border border-slate-500/25 bg-[#0a0f22]/95 p-5 sm:p-7 shadow-2xl">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
            Run Ended
          </h2>
          {hud.isNewRecord && (
            <span className="text-xs font-semibold tracking-wide text-amber-400">
              New High Score
            </span>
          )}
        </div>

        {/* Run summary telemetry */}
        <div className="mt-5 grid grid-cols-3 gap-4 border-y border-slate-700/50 py-4">
          <div>
            <div className="text-xs text-slate-400">Score</div>
            <div className="mt-1 font-display text-xl sm:text-2xl font-bold text-white font-mono-tabular">
              {hud.score.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Distance</div>
            <div className="mt-1 font-display text-xl sm:text-2xl font-bold text-slate-100 font-mono-tabular">
              {hud.distanceMeters.toLocaleString()} m
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Max Combo</div>
            <div className="mt-1 font-display text-xl sm:text-2xl font-bold text-amber-400 font-mono-tabular">
              x{hud.maxCombo}
            </div>
          </div>
        </div>

        {/* Top 5 High Scores */}
        <div className="mt-5">
          <h3 className="mb-2 text-xs font-semibold tracking-wide text-slate-300">
            Top 5 High Scores
          </h3>
          <LeaderboardTable
            scores={hud.highScores}
            highlightId={hud.newRecordId}
          />
        </div>

        {/* Instant replay & Menu actions */}
        <div className="mt-6 flex items-center gap-3">
          <button
            type="button"
            onClick={onRestart}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-sky-400 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-sky-300 active:scale-[0.99] transition-all whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Drive Again</span>
          </button>
          <button
            type="button"
            onClick={onReturnToMenu}
            className="rounded-lg border border-slate-600/50 bg-[#121a33] px-4 py-3 text-sm font-medium text-slate-200 hover:bg-[#1a2547] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Menu
          </button>
        </div>
        <p className="mt-2.5 text-center text-xs text-slate-400">
          Press Space, Enter, or R for instant replay
        </p>
      </div>
    </div>
  );
}
