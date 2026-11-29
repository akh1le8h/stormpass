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
    <div className="fixed inset-0 z-30 flex items-center justify-center overflow-y-auto safe-area-inset bg-[#050914]/82 select-none">
      <div className="my-auto w-full max-w-[460px] clip-chamfer border border-rose-500/40 bg-[#070d1e]/95 p-5 sm:p-7 shadow-[0_24px_60px_rgba(0,0,0,0.78)]">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-display text-4xl font-bold italic uppercase tracking-wider text-white leading-none">
            WRECKED
          </h2>
          {hud.isNewRecord && (
            <span className="clip-slant bg-amber-400 px-3 py-0.5 font-display text-[11px] font-bold italic uppercase tracking-widest text-slate-950">
              New Record
            </span>
          )}
        </div>

        {/* 4-Column Race Debrief Strip (Score, Distance, Max Chain, Days) */}
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3 border-y border-white/12 py-4">
          <div>
            <div className="font-display text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
              Score
            </div>
            <div className="mt-1 font-display text-xl font-bold italic text-white font-mono-tabular leading-none">
              {hud.score.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="font-display text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
              Distance
            </div>
            <div className="mt-1 font-display text-xl font-bold italic text-slate-100 font-mono-tabular leading-none">
              {hud.distanceMeters.toLocaleString()}m
            </div>
          </div>
          <div>
            <div className="font-display text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
              Max Chain
            </div>
            <div className="mt-1 font-display text-xl font-bold italic text-amber-300 font-mono-tabular leading-none">
              x{hud.maxCombo}
            </div>
          </div>
          <div>
            <div className="font-display text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
              Days Done
            </div>
            <div className="mt-1 font-display text-xl font-bold italic text-cyan-300 font-mono-tabular leading-none">
              {hud.daysCompleted}
            </div>
          </div>
        </div>

        {/* Top 5 Standings */}
        <div className="mt-5">
          <h3 className="mb-1.5 font-display text-[11px] font-bold uppercase tracking-[0.18em] text-cyan-300">
            Top 5 Standings
          </h3>
          <LeaderboardTable
            scores={hud.highScores}
            highlightId={hud.newRecordId}
          />
        </div>

        {/* Instant Replay & Menu Actions */}
        <div className="mt-6 flex items-center gap-3">
          <button
            type="button"
            onClick={onRestart}
            className="clip-slant flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 bg-gradient-to-r from-cyan-400 via-sky-300 to-cyan-400 px-5 py-3 font-display text-sm font-bold italic uppercase tracking-[0.16em] text-slate-950 hover:brightness-110 active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer shadow-[0_0_24px_rgba(34,211,238,0.3)]"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Race Again</span>
          </button>
          <button
            type="button"
            onClick={onReturnToMenu}
            className="clip-chamfer-sm min-h-[48px] border border-white/15 bg-[#101933] px-4 py-3 font-display text-xs font-bold uppercase tracking-widest text-slate-200 hover:border-cyan-400/50 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Menu
          </button>
        </div>
        <p className="mt-2.5 text-center font-display text-[11px] font-semibold uppercase tracking-widest text-slate-400">
          Space, Enter, or R for instant replay
        </p>
      </div>
    </div>
  );
}
