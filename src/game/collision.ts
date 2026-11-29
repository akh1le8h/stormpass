import { PLAYER, ROAD, SCORING } from './constants';
import type { CollisionOutcome, TrafficCar } from './types';

export interface CollisionCheckParams {
  playerLateralOffset: number;
  playerSpeed: number;
  playerHalfWidth?: number;
  playerHalfLength?: number;
  trafficCars: readonly TrafficCar[];
  railNearMissCooldown: number;
}

const _nearMissRail: CollisionOutcome['nearMisses'][number] = {
  type: 'rail',
  label: 'RAIL SKIM',
};
const _nearMissTraffic: CollisionOutcome['nearMisses'][number] = {
  type: 'traffic',
  label: 'NEAR MISS',
};
const _reusableOutcome: CollisionOutcome = {
  crashed: false,
  hitCar: null,
  bumpedCar: null,
  scrapingRail: false,
  scrapeSide: 0,
  clampedLateralOffset: 0,
  nearMisses: [],
};

/**
 * Evaluates vehicle crashes (>= 40 km/h), low-speed natural lane-change bumps (< 40 km/h),
 * guardrail scraping, and traffic/guardrail Near Misses (>= 80 km/h) in road-relative space.
 * Zero per-frame heap allocations via reusable outcome buffer.
 */
export function evaluateCollisions(
  params: CollisionCheckParams,
): CollisionOutcome {
  const {
    playerLateralOffset,
    playerSpeed,
    playerHalfWidth = PLAYER.HALF_WIDTH,
    playerHalfLength = PLAYER.HALF_LENGTH,
    trafficCars,
    railNearMissCooldown,
  } = params;

  let crashed = false;
  let hitCar: TrafficCar | null = null;
  let bumpedCar: TrafficCar | null = null;
  let scrapingRail = false;
  let scrapeSide: -1 | 0 | 1 = 0;
  let clampedLateralOffset = playerLateralOffset;
  const nearMisses = _reusableOutcome.nearMisses;
  nearMisses.length = 0;

  const maxLateral = ROAD.RAIL_INNER_X - playerHalfWidth;

  // 1. Guardrail scrape & guardrail near-miss skim check
  if (Math.abs(playerLateralOffset) >= maxLateral) {
    scrapingRail = true;
    scrapeSide = playerLateralOffset < 0 ? -1 : 1;
    clampedLateralOffset = scrapeSide * maxLateral;
  } else {
    const railClearance = maxLateral - Math.abs(playerLateralOffset);
    if (
      railClearance <= SCORING.RAIL_NEAR_MISS_CLEARANCE &&
      playerSpeed >= SCORING.MIN_NEAR_MISS_SPEED &&
      railNearMissCooldown <= 0
    ) {
      nearMisses.push(_nearMissRail);
    }
  }

  // 2. Traffic collision, low-speed lane-nudge bump (< 40 km/h), & near-miss check
  for (let i = 0; i < trafficCars.length; i++) {
    const car = trafficCars[i];
    if (!car.active) continue;

    // Fast longitudinal reject before computing lateral distances
    const dz = Math.abs(car.z);
    if (dz > playerHalfLength + car.halfLength + SCORING.TRAFFIC_NEAR_MISS_LONG_PAD) {
      continue;
    }

    const du = Math.abs(clampedLateralOffset - car.lateralOffset);

    const crashHalfU =
      (playerHalfWidth + car.halfWidth) * SCORING.CRASH_HITBOX_SCALE;
    const crashHalfZ =
      (playerHalfLength + car.halfLength) * SCORING.CRASH_HITBOX_SCALE;

    if (car.bumpCooldown <= 0 && du < crashHalfU && dz < crashHalfZ) {
      if (playerSpeed < PLAYER.EXPLOSION_MIN_SPEED) {
        bumpedCar = car;
        break;
      } else {
        crashed = true;
        hitCar = car;
        break;
      }
    }

    // Near-miss window when passing swiftly alongside traffic (>= 80 km/h)
    if (
      !car.nearMissAwarded &&
      car.bumpCooldown <= 0 &&
      playerSpeed >= SCORING.MIN_NEAR_MISS_SPEED &&
      car.z > -(playerHalfLength + car.halfLength + 0.6) &&
      car.z <
        playerHalfLength +
          car.halfLength +
          SCORING.TRAFFIC_NEAR_MISS_LONG_PAD
    ) {
      const nearU =
        playerHalfWidth +
        car.halfWidth +
        SCORING.TRAFFIC_NEAR_MISS_LATERAL_PAD;
      if (du < nearU) {
        car.nearMissAwarded = true;
        nearMisses.push(_nearMissTraffic);
      }
    }
  }

  _reusableOutcome.crashed = crashed;
  _reusableOutcome.hitCar = hitCar;
  _reusableOutcome.bumpedCar = bumpedCar;
  _reusableOutcome.scrapingRail = scrapingRail;
  _reusableOutcome.scrapeSide = scrapeSide;
  _reusableOutcome.clampedLateralOffset = clampedLateralOffset;
  return _reusableOutcome;
}
