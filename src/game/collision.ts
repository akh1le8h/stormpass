import { PLAYER, ROAD, SCORING } from './constants';
import type { CollisionOutcome, TrafficCar } from './types';

export interface CollisionCheckParams {
  playerLateralOffset: number;
  playerSpeed: number;
  trafficCars: readonly TrafficCar[];
  railNearMissCooldown: number;
}

/**
 * Evaluates vehicle crashes, guardrail scraping, and traffic/guardrail Near Misses
 * directly in road-relative (lateralOffset, z) space for exact alignment through S-curves.
 */
export function evaluateCollisions(
  params: CollisionCheckParams,
): CollisionOutcome {
  const { playerLateralOffset, playerSpeed, trafficCars, railNearMissCooldown } =
    params;

  let crashed = false;
  let scrapingRail = false;
  let scrapeSide: -1 | 0 | 1 = 0;
  let clampedLateralOffset = playerLateralOffset;
  const nearMisses: CollisionOutcome['nearMisses'] = [];

  const maxLateral = ROAD.RAIL_INNER_X - PLAYER.HALF_WIDTH;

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
      nearMisses.push({ type: 'rail', label: 'RAIL SKIM' });
    }
  }

  // 2. Traffic collision & near-miss check
  for (let i = 0; i < trafficCars.length; i++) {
    const car = trafficCars[i];
    if (!car.active) continue;

    const dz = Math.abs(car.z);
    const du = Math.abs(clampedLateralOffset - car.lateralOffset);

    const crashHalfU = (PLAYER.HALF_WIDTH + car.halfWidth) * SCORING.CRASH_HITBOX_SCALE;
    const crashHalfZ = (PLAYER.HALF_LENGTH + car.halfLength) * SCORING.CRASH_HITBOX_SCALE;

    if (du < crashHalfU && dz < crashHalfZ) {
      crashed = true;
      break;
    }

    // Near-miss window when passing swiftly alongside traffic
    if (
      !car.nearMissAwarded &&
      playerSpeed >= SCORING.MIN_NEAR_MISS_SPEED &&
      car.z > -(PLAYER.HALF_LENGTH + car.halfLength + 0.6) &&
      car.z < PLAYER.HALF_LENGTH + car.halfLength + SCORING.TRAFFIC_NEAR_MISS_LONG_PAD
    ) {
      const nearU =
        PLAYER.HALF_WIDTH + car.halfWidth + SCORING.TRAFFIC_NEAR_MISS_LATERAL_PAD;
      if (du < nearU) {
        car.nearMissAwarded = true;
        nearMisses.push({ type: 'traffic', label: 'NEAR MISS' });
      }
    }
  }

  return {
    crashed,
    scrapingRail,
    scrapeSide,
    clampedLateralOffset,
    nearMisses,
  };
}
