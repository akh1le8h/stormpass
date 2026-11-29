import {
  isCarUnlocked,
  MAX_HIGH_SCORES,
  SETTINGS_STORAGE_KEY,
  STORAGE_KEY,
} from './constants';
import type {
  CarId,
  HighScoreEntry,
  QualityPreset,
  UserSettings,
} from './types';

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

export function detectMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const uaMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const coarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const hasTouchPoints = (navigator.maxTouchPoints ?? 0) > 0;
  return uaMobile || (coarsePointer && hasTouchPoints);
}

export function getBestHighScore(scores?: HighScoreEntry[]): number {
  const list = scores ?? loadHighScores();
  return list.length > 0 ? list[0].score : 0;
}

export function loadUserSettings(): UserSettings {
  const isMobile = detectMobileDevice();
  const bestScore = getBestHighScore();
  const defaults: UserSettings = {
    touchControls: isMobile,
    quality: isMobile ? 'balanced' : 'high',
    selectedCarId: 'coupe',
  };

  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    const touchControls =
      typeof parsed.touchControls === 'boolean'
        ? parsed.touchControls
        : defaults.touchControls;
    const quality: QualityPreset =
      parsed.quality === 'high' || parsed.quality === 'balanced'
        ? parsed.quality
        : defaults.quality;
    const candidateCar: CarId =
      parsed.selectedCarId === 'coupe' ||
      parsed.selectedCarId === 'rover' ||
      parsed.selectedCarId === 'veyron'
        ? parsed.selectedCarId
        : 'coupe';
    const selectedCarId: CarId = isCarUnlocked(candidateCar, bestScore)
      ? candidateCar
      : 'coupe';
    return { touchControls, quality, selectedCarId };
  } catch {
    return defaults;
  }
}

export function saveUserSettings(settings: UserSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors in private browsing
  }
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
