import type * as THREE from 'three';

export type GamePhase = 'attract' | 'playing' | 'paused' | 'crashed';

export type CameraMode = 'chase' | 'hood';

export type QualityPreset = 'high' | 'balanced';

export type CarId = 'coupe' | 'rover' | 'veyron';

export interface CarSpec {
  id: CarId;
  name: string;
  subtitle: string;
  swatchHex: string;
  accentHex: string;
  unlockScore: number; // Strictly unlocked when best high score > unlockScore (0 = always unlocked)
  unlockLabel: string;
  // Relative gameplay ratings (1..100 for menu stat bars)
  statSpeed: number;
  statAccel: number;
  statHandling: number;
  // Authentic physical handling & camera multipliers
  topSpeedMult: number;
  accelMult: number;
  gripMult: number;
  steerMult: number;
  nitroBonusMult: number;
  massRollScale: number;
  wheelRadius: number;
  hoodCamY: number;
  hoodCamZ: number;
  chaseCamY: number;
  chaseCamZ: number;
  halfWidth: number;
  halfLength: number;
}

export interface UserSettings {
  touchControls: boolean;
  quality: QualityPreset;
  selectedCarId: CarId;
}

export interface InputState {
  steerLeft: boolean;
  steerRight: boolean;
  throttle: boolean;
  brake: boolean;
  handbrake: boolean;
  nitro: boolean;
}

export interface NearMissEvent {
  id: number;
  label: 'NEAR MISS' | 'RAIL SKIM';
  points: number;
  combo: number;
  wrongWayBonus: boolean;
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
  isHandbraking: boolean;
  isDrifting: boolean;
  isWrongWay: boolean; // True when driving in oncoming lanes (1.4x score fill rate)
  isScrapingRail: boolean;
  inSnowZone: boolean;
  snowIntensity: number; // 0..1
  nightFactor: number; // 0 = dry alpine day, 1 = snowy winter night
  dayCount: number; // Current day (starts at 1, increments each completed cycle)
  daysCompleted: number; // Full Day+Night cycles completed
  cyclePhaseProgress: number; // 0..1 progress through current Day or Night phase
  onRoadSnow: boolean;
  slipIntensity: number; // 0..1
  showCrashOverlay: boolean;
  cameraMode: CameraMode;
  isMuted: boolean;
  touchControlsEnabled: boolean;
  qualityPreset: QualityPreset;
  selectedCarId: CarId;
  previewCarId: CarId;
  bestHighScore: number;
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
  targetLaneIndex: number; // Target lane when naturally nudged at low speed
  direction: -1 | 1; // -1 oncoming toward player, +1 same direction forward
  lateralOffset: number;
  lateralVelocity: number;
  swerveRoll: number;
  swerveYaw: number;
  bumpCooldown: number;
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
  hitCar: TrafficCar | null;
  bumpedCar: TrafficCar | null;
  scrapingRail: boolean;
  scrapeSide: -1 | 0 | 1;
  clampedLateralOffset: number;
  nearMisses: Array<{
    type: 'traffic' | 'rail';
    label: 'NEAR MISS' | 'RAIL SKIM';
  }>;
}
