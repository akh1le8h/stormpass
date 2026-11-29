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

export const PLAYER = {
  HALF_WIDTH: 0.96,
  HALF_LENGTH: 2.25,
  INITIAL_LANE_X: 1.75, // Start in forward inner lane
  MAX_LATERAL_SPEED: 11.8,
  LATERAL_DAMP: 10.5,
  CENTRIFUGAL_FACTOR: 0.32,
  // Speeds in m/s (1 m/s = 3.6 km/h)
  BASE_MIN_SPEED: 25.0, // 90 km/h
  MAX_MIN_SPEED: 39.0, // 140 km/h at peak difficulty
  BASE_CRUISE_SPEED: 36.0, // 130 km/h
  BASE_TOP_SPEED: 54.0, // 194 km/h
  DIFFICULTY_TOP_BONUS: 16.0, // up to 252 km/h normal
  NITRO_SPEED_BONUS: 21.0, // +75 km/h boost
  ACCEL_RATE: 22.0,
  COAST_DECEL_RATE: 7.5,
  BRAKE_DECEL_RATE: 38.0,
  NITRO_ACCEL_RATE: 44.0,
  NITRO_DRAIN_RATE: 0.34, // ~2.9s continuous full tank
  NITRO_RECHARGE_RATE: 0.14,
  NITRO_MIN_START: 0.12,
  NITRO_NEAR_MISS_BONUS: 0.14,
  RAIL_SPEED_LOSS_RATE: 0.92,
} as const;

export const SCORING = {
  MIN_NEAR_MISS_SPEED: 28.0, // ~100 km/h
  TRAFFIC_NEAR_MISS_LATERAL_PAD: 1.45,
  TRAFFIC_NEAR_MISS_LONG_PAD: 1.5,
  RAIL_NEAR_MISS_CLEARANCE: 0.85,
  RAIL_NEAR_MISS_COOLDOWN: 1.65,
  CRASH_HITBOX_SCALE: 0.86, // Forgiving arcade hitbox
  COMBO_DURATION: 4.2,
  MAX_COMBO: 10,
  TRAFFIC_NEAR_MISS_BASE_POINTS: 150,
  RAIL_NEAR_MISS_BASE_POINTS: 100,
  DISTANCE_POINTS_PER_METER: 2.2,
} as const;

export const TRAFFIC = {
  POOL_SIZE: 18,
  SPAWN_Z: -315.0,
  DESPAWN_Z: 42.0,
  MIN_SPAWN_INTERVAL_BASE: 0.82,
  MIN_SPAWN_INTERVAL_HARD: 0.32,
  SAME_LANE_MIN_GAP: 36.0,
  CROSS_LANE_BLOCK_WINDOW: 24.0,
} as const;

export const COLORS = {
  // Deep indigo storm dusk palette
  FOG_HEX: 0x0d1326,
  SKY_HEMI_HEX: 0x3b4d82,
  GROUND_HEMI_HEX: 0x0d111e,
  MOON_KEY_HEX: 0xa8c2ff,
  RIM_LIGHT_HEX: 0x4f6db8,
  ASPHALT_BASE: '#141926',
  HEADLIGHT_WHITE: 0xf4f9ff,
  HEADLIGHT_CONE: 0xdbeeff,
  TAILLIGHT_RED: 0xff1f3d,
  BRAKE_GLOW: 0xff2a48,
  NITRO_FLAME: 0x38bdf8,
  SPARK_ORANGE: 0xffa93a,
  PLAYER_BODY: 0xd9e4f2, // Alpine metallic silver-ice coupe
  PLAYER_ACCENT: 0x172033,
  CLIFF_BASE: 0x192033,
  PINE_DARK: 0x101c26,
  PINE_MID: 0x152731,
  GUARDRAIL_STEEL: 0x7b89a1,
} as const;

export const CAMERA_CONFIG = {
  CHASE_BASE_FOV: 62,
  HOOD_BASE_FOV: 70,
  NITRO_FOV_BOOST: 14,
  SPEED_FOV_BOOST: 6,
  NEAR: 0.2,
  FAR: 420,
} as const;

export const STORAGE_KEY = 'stormpass_highscores_v1';
export const SETTINGS_STORAGE_KEY = 'stormpass_settings_v1';
export const MAX_HIGH_SCORES = 5;
export const HUD_EMIT_INTERVAL_MS = 50; // 20 Hz throttled UI snapshots
