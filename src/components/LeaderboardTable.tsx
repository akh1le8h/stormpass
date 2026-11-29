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
      <div className="py-5 text-center text-sm text-slate-400 border-t border-slate-700/50">
        No recorded runs yet. Complete a run to set the first pass record.
      </div>
    );
  }

  return (
    <div className="w-full border-t border-slate-700/50">
      <div className="grid grid-cols-[2.25rem_1fr_5.5rem_4.5rem] items-center gap-2 py-2 text-xs font-medium text-slate-400 border-b border-slate-700/40">
        <span>#</span>
        <span>Score</span>
        <span className="text-right">Distance</span>
        <span className="text-right">Combo</span>
      </div>
      <div className="divide-y divide-slate-800/70">
        {scores.map((entry, idx) => {
          const isHighlighted = highlightId != null && entry.id === highlightId;
          return (
            <div
              key={entry.id}
              className={`grid grid-cols-[2.25rem_1fr_5.5rem_4.5rem] items-center gap-2 py-2 text-sm font-mono-tabular ${
                isHighlighted
                  ? 'text-sky-300 bg-sky-500/10 -mx-2 px-2 rounded'
                  : 'text-slate-200'
              }`}
            >
              <span className="text-slate-400">{idx + 1}.</span>
              <span className="font-semibold text-white">
                {entry.score.toLocaleString()}
              </span>
              <span className="text-right text-slate-300">
                {entry.distanceMeters.toLocaleString()} m
              </span>
              <span className="text-right text-amber-400">
                x{entry.maxCombo}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
