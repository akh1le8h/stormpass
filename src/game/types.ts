import type * as THREE from 'three';

export type GamePhase = 'attract' | 'playing' | 'paused' | 'crashed';

export type CameraMode = 'chase' | 'hood';

export type QualityPreset = 'high' | 'balanced';

export interface UserSettings {
  touchControls: boolean;
  quality: QualityPreset;
}

export interface InputState {
  steerLeft: boolean;
  steerRight: boolean;
  throttle: boolean;
  brake: boolean;
  nitro: boolean;
}

export interface NearMissEvent {
  id: number;
  label: 'NEAR MISS' | 'RAIL SKIM';
  points: number;
  combo: number;
}

export interface HighScoreEntry {
  id: string;
  score: number;
  distanceMeters: number;
  maxCombo: number;
  timestamp: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  score: number;
  distanceMeters: number;
  speedKmh: number;
  combo: number;
  maxCombo: number;
  comboTimerRatio: number; // 0..1
  nitroRatio: number; // 0..1
  nitroActive: boolean;
  isBraking: boolean;
  isScrapingRail: boolean;
  cameraMode: CameraMode;
  isMuted: boolean;
  touchControlsEnabled: boolean;
  qualityPreset: QualityPreset;
  nearMissEvent: NearMissEvent | null;
  highScores: HighScoreEntry[];
  isNewRecord: boolean;
  newRecordId: string | null;
  webglError: string | null;
}

export type TrafficVariant = 'sedan' | 'suv' | 'coupe';

export interface TrafficCar {
  active: boolean;
  variant: TrafficVariant;
  laneIndex: number; // 0, 1 = oncoming; 2, 3 = forward
  direction: -1 | 1; // -1 oncoming toward player, +1 same direction forward
  lateralOffset: number;
  z: number; // road-relative Z where player is at 0, negative is ahead
  speed: number; // m/s along its travel direction
  halfWidth: number;
  halfLength: number;
  nearMissAwarded: boolean;
  mesh: THREE.Group;
  wheels: THREE.Object3D[];
}

export interface CollisionOutcome {
  crashed: boolean;
  scrapingRail: boolean;
  scrapeSide: -1 | 0 | 1;
  clampedLateralOffset: number;
  nearMisses: Array<{
    type: 'traffic' | 'rail';
    label: 'NEAR MISS' | 'RAIL SKIM';
  }>;
}
