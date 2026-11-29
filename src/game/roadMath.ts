import * as THREE from 'three';

/**
 * Returns a smooth progressive difficulty factor in [0, 1] as distance climbs.
 */
export function getDifficulty(distanceMeters: number): number {
  const clamped = Math.max(0, distanceMeters);
  return 1 - Math.exp(-clamped / 2400);
}

/**
 * Smooth curve amplitude multiplier (0.45 at start -> 1.25 at peak difficulty).
 */
export function getCurveAmplitude(distanceMeters: number): number {
  return 0.45 + 0.8 * getDifficulty(distanceMeters);
}

/**
 * Continuous analytical horizontal road centerline X(s) in meters.
 * Uses fixed smooth harmonic frequencies scaled by a slowly varying envelope
 * evaluated from longitudinal coordinate `s` so nearby chunks stay C2 continuous.
 */
export function getRoadAbsX(s: number): number {
  const amp = getCurveAmplitude(s);
  return (
    amp *
    (14.5 * Math.sin(0.0078 * s) +
      7.2 * Math.sin(0.0175 * s + 1.25) +
      3.1 * Math.cos(0.0285 * s + 0.4))
  );
}

/**
 * Continuous analytical road elevation Y(s) in meters.
 */
export function getRoadAbsY(s: number): number {
  return 2.8 * Math.sin(0.0105 * s) + 1.2 * Math.cos(0.023 * s + 0.7);
}

/**
 * First derivative dX/ds via central difference for exact curve heading.
 */
export function getRoadSlopeX(s: number): number {
  const eps = 0.5;
  return (getRoadAbsX(s + eps) - getRoadAbsX(s - eps)) / (2 * eps);
}

/**
 * First derivative dY/ds via central difference for gentle hill pitch.
 */
export function getRoadSlopeY(s: number): number {
  const eps = 0.5;
  return (getRoadAbsY(s + eps) - getRoadAbsY(s - eps)) / (2 * eps);
}

/**
 * Second derivative d2X/ds2 used for subtle lateral centrifugal pull on turns.
 */
export function getRoadCurvatureX(s: number): number {
  const eps = 1.0;
  return (
    (getRoadAbsX(s + eps) - 2 * getRoadAbsX(s) + getRoadAbsX(s - eps)) /
    (eps * eps)
  );
}

/**
 * Computes road-relative point (z, lateralOffset) in player-anchored world coordinates.
 * Player sits at z = 0, s = playerDistance. Negative z is ahead down the mountain pass.
 */
export function roadPointToWorld(
  playerDistance: number,
  z: number,
  lateralOffset: number,
  heightOffset: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  const s = playerDistance - z;
  const anchorX = getRoadAbsX(playerDistance);
  const anchorY = getRoadAbsY(playerDistance);
  const x = getRoadAbsX(s) - anchorX + lateralOffset;
  const y = getRoadAbsY(s) - anchorY + heightOffset;
  return out.set(x, y, z);
}

/**
 * Road heading yaw around Y axis at longitudinal distance `s`.
 * Moving toward -Z while X increases means yawing right (negative rotation.y).
 */
export function getRoadYaw(s: number): number {
  return -Math.atan(getRoadSlopeX(s));
}

/**
 * Road grade pitch around X axis at longitudinal distance `s`.
 */
export function getRoadPitch(s: number): number {
  return Math.atan(getRoadSlopeY(s));
}
