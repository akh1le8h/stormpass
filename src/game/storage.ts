import { MAX_HIGH_SCORES, STORAGE_KEY } from './constants';
import type { HighScoreEntry } from './types';

function isValidEntry(value: unknown): value is HighScoreEntry {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.score === 'number' &&
    Number.isFinite(candidate.score) &&
    typeof candidate.distanceMeters === 'number' &&
    Number.isFinite(candidate.distanceMeters) &&
    typeof candidate.maxCombo === 'number' &&
    Number.isFinite(candidate.maxCombo) &&
    typeof candidate.timestamp === 'number'
  );
}

export function loadHighScores(): HighScoreEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isValidEntry)
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_HIGH_SCORES);
  } catch {
    return [];
  }
}

export function recordHighScore(
  score: number,
  distanceMeters: number,
  maxCombo: number,
): { scores: HighScoreEntry[]; isNewRecord: boolean; entryId: string | null } {
  const existing = loadHighScores();
  const roundedScore = Math.max(0, Math.round(score));
  const roundedDistance = Math.max(0, Math.round(distanceMeters));
  const roundedCombo = Math.max(1, Math.round(maxCombo));

  if (roundedScore <= 0) {
    return { scores: existing, isNewRecord: false, entryId: null };
  }

  const prevBest = existing.length > 0 ? existing[0].score : 0;
  const entry: HighScoreEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    score: roundedScore,
    distanceMeters: roundedDistance,
    maxCombo: roundedCombo,
    timestamp: Date.now(),
  };

  const merged = [...existing, entry]
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_HIGH_SCORES);

  const madeBoard = merged.some((item) => item.id === entry.id);
  const isNewRecord = roundedScore > prevBest && madeBoard;

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // Ignore storage quota or private-mode errors gracefully
  }

  return {
    scores: merged,
    isNewRecord,
    entryId: madeBoard ? entry.id : null,
  };
}
