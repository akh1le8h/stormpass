import type { CarId, CarSpec } from './types';

export const ROAD = {
  WIDTH: 16.0, // 4 lanes * 3.5m + 1.0m shoulder each side
  HALF_WIDTH: 8.0,
  LANE_WIDTH: 3.5,
  // Lanes 0, 1: Oncoming (left); Lanes 2, 3: Forward (right)
  LANE_CENTERS: [-5.25, -1.75, 1.75, 5.25] as const,
  RAIL_OFFSET_X: 8.15,
  RAIL_INNER_X: 7.92,
  CHUNK_COUNT: 12,
  CHUNK_LENGTH: 30.0,
  CHUNK_SUBDIVISIONS: 12,
  RECYCLE_BEHIND_Z: 34.0,
} as const;

export const CYCLE = {
  DAY_DURATION_SEC: 240, // 4 full minutes of Dry Alpine Day
  NIGHT_DURATION_SEC: 120, // 2 full minutes of Snowy Winter Night
  TOTAL_DURATION_SEC: 360, // 6 minutes per completed Day-Night cycle
  TRANSITION_SEC: 18, // Smooth 18s sunset/sunrise transition
} as const;

export const CAR_CATALOG: readonly CarSpec[] = [
  {
    id: 'coupe',
    name: 'Alpine GT-R',
    subtitle: 'Silver-Ice Touring Coupe',
    swatchHex: '#d9e4f2',
    accentHex: '#38bdf8',
    unlockScore: 0,
    unlockLabel: 'Unlocked',
    statSpeed: 76,
    statAccel: 78,
    statHandling: 86,
    topSpeedMult: 1.0,
    accelMult: 1.0,
    gripMult: 1.0,
    steerMult: 1.0,
    nitroBonusMult: 1.0,
    massRollScale: 1.0,
    wheelRadius: 0.36,
    hoodCamY: 1.32,
    hoodCamZ: -0.55,
    chaseCamY: 3.45,
    chaseCamZ: 7.4,
    halfWidth: 0.96,
    halfLength: 2.25,
  },
  {
    id: 'rover',
    name: 'Vanguard SV',
    subtitle: 'Firenze Red Luxury SUV',
    swatchHex: '#a81824',
    accentHex: '#ef4444',
    unlockScore: 500_000,
    unlockLabel: 'Score > 500K',
    statSpeed: 84,
    statAccel: 86,
    statHandling: 90,
    topSpeedMult: 1.06,
    accelMult: 1.1,
    gripMult: 1.14, // Commanding AWD snow traction
    steerMult: 0.96,
    nitroBonusMult: 1.05,
    massRollScale: 1.16,
    wheelRadius: 0.43,
    hoodCamY: 1.76,
    hoodCamZ: -0.62,
    chaseCamY: 3.85,
    chaseCamZ: 7.9,
    halfWidth: 1.03,
    halfLength: 2.44,
  },
  {
    id: 'veyron',
    name: 'Noir W16',
    subtitle: 'Obsidian Black Hypercar',
    swatchHex: '#151821',
    accentHex: '#f59e0b',
    unlockScore: 2_000_000,
    unlockLabel: 'Score > 2M',
    statSpeed: 100,
    statAccel: 98,
    statHandling: 96,
    topSpeedMult: 1.22,
    accelMult: 1.28,
    gripMult: 1.16,
    steerMult: 1.08,
    nitroBonusMult: 1.22,
    massRollScale: 0.84,
    wheelRadius: 0.365,
    hoodCamY: 1.16,
    hoodCamZ: -0.52,
    chaseCamY: 3.3,
    chaseCamZ: 7.35,
    halfWidth: 1.02,
    halfLength: 2.24,
  },
] as const;

const CAR_SPEC_MAP: Record<CarId, CarSpec> = {
  coupe: CAR_CATALOG[0],
  rover: CAR_CATALOG[1],
  veyron: CAR_CATALOG[2],
};

export function getCarSpec(carId: CarId): CarSpec {
  return CAR_SPEC_MAP[carId] ?? CAR_CATALOG[0];
}

export function isCarUnlocked(carId: CarId, bestHighScore: number): boolean {
  const spec = getCarSpec(carId);
  if (spec.unlockScore <= 0) return true;
  return bestHighScore > spec.unlockScore;
}

export const PLAYER = {
  HALF_WIDTH: 0.96,
  HALF_LENGTH: 2.25,
  INITIAL_LANE_X: 1.75, // Start in forward inner lane
  // Responsive yet weighty steering & tire grip parameters
  MAX_STEER_LATERAL_SPEED: 10.2, // Crisp, confident lane-change authority (m/s)
  STEER_BUILD_RATE: 8.0, // Fast progressive steering rack turn-in
  STEER_RETURN_RATE: 9.6, // Quick caster self-centering on release
  DRY_TIRE_GRIP_ACCEL: 21.5, // Strong dry-asphalt lateral tire bite (m/s^2)
  SNOW_ZONE_GRIP_MULT: 0.76, // Cold snowy-night pavement grip multiplier
  SNOW_PATCH_GRIP_MULT: 0.24, // Slick compacted snow patch grip multiplier (causes real slide!)
  CENTRIFUGAL_FACTOR: 0.42, // Realistic cornering weight pull through S-curves
  // Realistic alpine highway speeds in m/s (1 m/s = 3.6 km/h)
  BASE_MIN_SPEED: 5.5, // ~20 km/h allows braking below 40 km/h cleanly
  MAX_MIN_SPEED: 8.0, // ~29 km/h braking floor
  BASE_CRUISE_SPEED: 22.8, // ~82 km/h natural mountain highway cruise
  BASE_TOP_SPEED: 44.5, // ~160 km/h sustained full-throttle top speed
  DIFFICULTY_TOP_BONUS: 6.0, // up to ~182 km/h at peak distance
  NITRO_SPEED_BONUS: 11.5, // ~+41 km/h smooth turbo/NOS surge (up to ~223 km/h)
  ENGINE_ACCEL_BASE: 7.4, // Realistic GT coupe acceleration
  COAST_ROLL_RESIST: 1.35, // Natural engine braking + tire rolling drag
  AERO_DRAG_COEFF: 0.0022, // Realistic quadratic aerodynamic drag
  BRAKE_DECEL_RATE: 13.5, // Weighted hydraulic braking
  HANDBRAKE_DECEL_RATE: 16.5, // Sharp rear-wheel lockup below drift speed
  DRIFT_DECEL_RATE: 3.1, // Controlled speed scrub while drifting > 120 km/h
  EXPLOSION_MIN_SPEED: 40 / 3.6, // 40 km/h threshold: below this, cars bump & change lane
  DRIFT_MIN_SPEED: 120 / 3.6, // 120 km/h threshold: handbrake initiates high-speed drift
  NITRO_ACCEL_BONUS: 8.2, // Extra turbo boost thrust
  NITRO_DRAIN_RATE: 0.28, // ~3.5s full boost tank
  NITRO_MIN_START: 0.12,
  NITRO_DRIFT_FILL_RATE: 0.26, // Fills nitro cleanly while drifting
  NITRO_NEAR_MISS_BONUS: 0.18, // Fills nitro on near-miss chains
  RAIL_SPEED_LOSS_RATE: 0.58,
} as const;

export const SCORING = {
  MIN_COMBO_SPEED: 80 / 3.6, // 80 km/h minimum speed to keep & build chain combos
  MIN_NEAR_MISS_SPEED: 80 / 3.6, // 80 km/h minimum overtake threshold
  WRONG_WAY_THRESHOLD_X: -0.35, // Crossing past double-yellow centerline into oncoming lanes
  WRONG_WAY_MULTIPLIER: 1.4, // 1.4x score fill rate while driving in oncoming traffic lanes
  TRAFFIC_NEAR_MISS_LATERAL_PAD: 1.45,
  TRAFFIC_NEAR_MISS_LONG_PAD: 1.5,
  RAIL_NEAR_MISS_CLEARANCE: 0.85,
  RAIL_NEAR_MISS_COOLDOWN: 1.75,
  CRASH_HITBOX_SCALE: 0.85, // Clean fair hitbox
  COMBO_DURATION: 4.8,
  TRAFFIC_NEAR_MISS_BASE_POINTS: 150,
  RAIL_NEAR_MISS_BASE_POINTS: 100,
  DISTANCE_POINTS_PER_METER: 2.5,
} as const;

export const TRAFFIC = {
  POOL_SIZE: 18,
  SPAWN_Z: -315.0,
  DESPAWN_Z: 42.0,
  MIN_SPAWN_INTERVAL_BASE: 1.18,
  MIN_SPAWN_INTERVAL_HARD: 0.54,
  SAME_LANE_MIN_GAP: 42.0,
  CROSS_LANE_BLOCK_WINDOW: 28.0,
} as const;

export const COLORS = {
  // Photorealistic Dry Alpine Day palette (sunlit golden-blue Dolomites atmosphere)
  DAY_FOG_HEX: 0xaecae6,
  DAY_SKY_HEMI_HEX: 0x9ecaff,
  DAY_GROUND_HEMI_HEX: 0x4b5344,
  DAY_SUN_KEY_HEX: 0xfff1d6,
  DAY_RIM_HEX: 0x94bce8,
  // Photorealistic Snowy Alpine Night palette
  FOG_HEX: 0x131d33,
  SNOW_FOG_HEX: 0x192640,
  SKY_HEMI_HEX: 0x4e6ca4,
  GROUND_HEMI_HEX: 0x182133,
  MOON_KEY_HEX: 0xb8cffc,
  RIM_LIGHT_HEX: 0x5777be,
  ASPHALT_BASE: '#1f232c',
  HEADLIGHT_WHITE: 0xfff8ec,
  HEADLIGHT_CONE: 0xf4f0e4,
  TAILLIGHT_RED: 0xff2240,
  BRAKE_GLOW: 0xff2c4a,
  NITRO_FLAME: 0x38bdf8,
  SPARK_ORANGE: 0xffa93a,
  PLAYER_BODY: 0xd9e4f2, // Alpine metallic silver-ice coupe
  ROVER_BODY: 0x9f121e, // Deep Firenze metallic crimson red SUV
  VEYRON_BODY: 0x10131a, // Deep obsidian metallic black hypercar
  PLAYER_ACCENT: 0x172033,
  CLIFF_BASE: 0x1f2530,
  PINE_DARK: 0x101c26,
  PINE_MID: 0x152731,
  GUARDRAIL_STEEL: 0x7b89a1,
} as const;

export const CAMERA_CONFIG = {
  CHASE_BASE_FOV: 58,
  HOOD_BASE_FOV: 66,
  NITRO_FOV_BOOST: 9,
  SPEED_FOV_BOOST: 5,
  NEAR: 0.2,
  FAR: 480,
} as const;

export const STORAGE_KEY = 'stormpass_highscores_v1';
export const SETTINGS_STORAGE_KEY = 'stormpass_settings_v1';
export const MAX_HIGH_SCORES = 5;
export const HUD_EMIT_INTERVAL_MS = 50; // 20 Hz throttled UI snapshots
