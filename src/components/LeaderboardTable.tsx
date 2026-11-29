import type { HighScoreEntry } from '../game/types';

interface LeaderboardTableProps {
  scores: HighScoreEntry[];
  highlightId?: string | null;
}

export function LeaderboardTable({
  scores,
  highlightId,
}: LeaderboardTableProps) {
  if (scores.length === 0) {
    return (
      <div className="py-4 text-center font-display text-xs font-semibold uppercase tracking-wider text-slate-400 border-t border-slate-700/60">
        NO RECORDS YET — FINISH A RUN TO SET THE BENCHMARK
      </div>
    );
  }

  return (
    <div className="w-full border-t border-slate-700/60">
      <div className="grid grid-cols-[2.25rem_1fr_5.5rem_4rem] items-center gap-2 py-1.5 font-display text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400 border-b border-slate-700/50">
        <span>POS</span>
        <span>SCORE</span>
        <span className="text-right">DIST</span>
        <span className="text-right">CHAIN</span>
      </div>
      <div className="divide-y divide-slate-800/80">
        {scores.map((entry, idx) => {
          const isHighlighted = highlightId != null && entry.id === highlightId;
          const rankColor =
            idx === 0
              ? 'text-amber-300'
              : idx === 1
                ? 'text-slate-200'
                : idx === 2
                  ? 'text-orange-300'
                  : 'text-slate-500';
          return (
            <div
              key={entry.id}
              className={`grid grid-cols-[2.25rem_1fr_5.5rem_4rem] items-center gap-2 py-1.5 text-xs sm:text-sm font-mono-tabular ${
                isHighlighted
                  ? 'text-cyan-200 bg-cyan-400/15 -mx-2 px-2'
                  : 'text-slate-200'
              }`}
            >
              <span className={`font-display font-bold italic ${rankColor}`}>
                0{idx + 1}
              </span>
              <span className="font-semibold text-white">
                {entry.score.toLocaleString()}
              </span>
              <span className="text-right text-slate-300">
                {entry.distanceMeters.toLocaleString()}m
              </span>
              <span className="text-right font-bold text-amber-300">
                x{entry.maxCombo}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
