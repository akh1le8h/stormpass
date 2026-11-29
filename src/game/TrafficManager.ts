import * as THREE from 'three';
import { ROAD, TRAFFIC } from './constants';
import type { MaterialLibrary } from './materials';
import {
  getDifficulty,
  getRoadPitch,
  getRoadYaw,
  roadPointToWorld,
} from './roadMath';
import type { TrafficCar, TrafficVariant } from './types';
import {
  createTrafficFromTemplate,
  createTrafficTemplates,
  type TrafficTemplateLibrary,
} from './vehicles';

const _pos = new THREE.Vector3();
const VARIANTS: TrafficVariant[] = ['sedan', 'suv', 'coupe'];

export class TrafficManager {
  readonly root = new THREE.Group();
  readonly cars: TrafficCar[] = [];
  private readonly templates: TrafficTemplateLibrary;
  private readonly laneOrder = [0, 1, 2, 3];
  private spawnTimer = 0.6;

  constructor(materials: MaterialLibrary, isSoftwareGl: boolean) {
    this.templates = createTrafficTemplates(materials, isSoftwareGl);

    for (let i = 0; i < TRAFFIC.POOL_SIZE; i++) {
      const variant = VARIANTS[i % VARIANTS.length];
      const paint =
        materials.trafficPaints[i % materials.trafficPaints.length];
      const bundle = createTrafficFromTemplate(
        this.templates[variant],
        paint,
        materials,
      );
      bundle.mesh.visible = false;
      this.root.add(bundle.mesh);

      this.cars.push({
        active: false,
        variant,
        laneIndex: 2,
        targetLaneIndex: 2,
        direction: 1,
        lateralOffset: ROAD.LANE_CENTERS[2],
        lateralVelocity: 0,
        swerveRoll: 0,
        swerveYaw: 0,
        bumpCooldown: 0,
        z: TRAFFIC.SPAWN_Z,
        speed: 22,
        halfWidth: bundle.halfWidth,
        halfLength: bundle.halfLength,
        nearMissAwarded: false,
        mesh: bundle.mesh,
        wheels: bundle.wheels,
      });
    }
  }

  reset(seedInitialTraffic = true): void {
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      car.active = false;
      car.nearMissAwarded = false;
      car.bumpCooldown = 0;
      car.lateralVelocity = 0;
      car.swerveRoll = 0;
      car.swerveYaw = 0;
      car.mesh.visible = false;
      car.mesh.rotation.set(0, 0, 0);
    }
    this.spawnTimer = 0.55;

    if (seedInitialTraffic) {
      // Seed a few well-spaced vehicles in the pass so the highway feels alive immediately
      this.spawnCarInLane(0, -145, 0);
      this.spawnCarInLane(3, -105, 0);
      this.spawnCarInLane(1, -225, 0);
      this.spawnCarInLane(2, -265, 0);
    }
  }

  /**
   * Naturally nudges a bumped traffic car into an adjacent lane at low speeds (< 40 km/h),
   * giving realistic lateral momentum, counter-steering yaw, and suspension lean.
   */
  nudgeCarToAdjacentLane(car: TrafficCar, preferredDir: -1 | 1): number {
    let nextLane = car.targetLaneIndex + preferredDir;
    if (nextLane < 0) nextLane = 1;
    if (nextLane > 3) nextLane = 2;

    const actualDir = Math.sign(
      ROAD.LANE_CENTERS[nextLane] - car.lateralOffset,
    );
    const pushSign = actualDir !== 0 ? actualDir : preferredDir;

    car.targetLaneIndex = nextLane;
    car.laneIndex = nextLane;
    car.bumpCooldown = 0.9;
    car.nearMissAwarded = true;
    // Realistic initial lateral shove + slight separation impulse
    car.lateralVelocity = pushSign * 5.8;
    car.swerveRoll = -pushSign * 0.12;
    if (car.direction === 1) {
      car.speed = Math.max(car.speed, 13.5);
    }
    return pushSign;
  }

  update(
    dt: number,
    playerDistance: number,
    playerSpeed: number,
    allowSpawning: boolean,
  ): void {
    const difficulty = getDifficulty(playerDistance);

    if (allowSpawning) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.trySpawnCar(difficulty);
        const minInterval =
          TRAFFIC.MIN_SPAWN_INTERVAL_BASE -
          difficulty *
            (TRAFFIC.MIN_SPAWN_INTERVAL_BASE - TRAFFIC.MIN_SPAWN_INTERVAL_HARD);
        this.spawnTimer = minInterval * (0.78 + Math.random() * 0.55);
      }
    }

    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      if (!car.active) continue;

      if (car.bumpCooldown > 0) {
        car.bumpCooldown = Math.max(0, car.bumpCooldown - dt);
      }

      // Fast-path skip lateral lane-change spring-damper when car is settled straight in lane
      const targetX = ROAD.LANE_CENTERS[car.targetLaneIndex];
      const latError = targetX - car.lateralOffset;
      if (
        Math.abs(latError) > 0.0008 ||
        Math.abs(car.lateralVelocity) > 0.0008 ||
        Math.abs(car.swerveYaw) > 0.0005 ||
        Math.abs(car.swerveRoll) > 0.0005
      ) {
        const springAccel = latError * 14.0 - car.lateralVelocity * 5.2;
        car.lateralVelocity += springAccel * dt;
        car.lateralVelocity = THREE.MathUtils.clamp(
          car.lateralVelocity,
          -8.5,
          8.5,
        );
        car.lateralOffset += car.lateralVelocity * dt;
        const maxCarLat = ROAD.RAIL_INNER_X - car.halfWidth - 0.1;
        car.lateralOffset = THREE.MathUtils.clamp(
          car.lateralOffset,
          -maxCarLat,
          maxCarLat,
        );

        const targetSwerveYaw = THREE.MathUtils.clamp(
          (-car.lateralVelocity / Math.max(8, car.speed)) * 0.48 * car.direction,
          -0.24,
          0.24,
        );
        const targetSwerveRoll = THREE.MathUtils.clamp(
          -car.lateralVelocity * 0.018 * car.direction,
          -0.11,
          0.11,
        );
        car.swerveYaw = THREE.MathUtils.damp(
          car.swerveYaw,
          targetSwerveYaw,
          7,
          dt,
        );
        car.swerveRoll = THREE.MathUtils.damp(
          car.swerveRoll,
          targetSwerveRoll,
          6,
          dt,
        );
      } else {
        car.lateralOffset = targetX;
        car.lateralVelocity = 0;
        car.swerveYaw = 0;
        car.swerveRoll = 0;
      }

      // Relative speed along +Z toward camera:
      // Forward car (+1) moves away from camera by car.speed, while player moves toward it by playerSpeed
      // Oncoming car (-1) drives straight toward camera at (playerSpeed + car.speed)
      const relativeZSpeed =
        car.direction === 1 ? playerSpeed - car.speed : playerSpeed + car.speed;
      car.z += relativeZSpeed * dt;

      if (car.z > TRAFFIC.DESPAWN_Z || car.z < TRAFFIC.SPAWN_Z - 70) {
        car.active = false;
        car.mesh.visible = false;
        continue;
      }

      // Position & orient on analytical curved road
      const carRoadS = playerDistance - car.z;
      roadPointToWorld(playerDistance, car.z, car.lateralOffset, 0, _pos);
      car.mesh.position.copy(_pos);

      const roadYaw = getRoadYaw(carRoadS);
      const roadPitch = getRoadPitch(carRoadS);

      if (car.direction === 1) {
        car.mesh.rotation.set(roadPitch, roadYaw + car.swerveYaw, car.swerveRoll);
      } else {
        // Oncoming vehicle faces +Z (headlights piercing toward player)
        car.mesh.rotation.set(
          -roadPitch,
          roadYaw + Math.PI - car.swerveYaw,
          -car.swerveRoll,
        );
      }

      // Spin wheels proportionally to the car's own ground speed
      const wheelSpin = (car.speed * dt) / 0.36;
      for (let w = 0; w < car.wheels.length; w++) {
        car.wheels[w].rotation.x -= wheelSpin;
      }
    }
  }

  private trySpawnCar(difficulty: number): void {
    const laneOrder = this.laneOrder;
    // Fisher-Yates shuffle on reusable array (zero heap allocation)
    for (let i = laneOrder.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = laneOrder[i];
      laneOrder[i] = laneOrder[j];
      laneOrder[j] = tmp;
    }

    // 4-bit bitmask of lanes occupied near spawn horizon (zero Set allocation)
    let occupiedMask = 0;
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      if (
        c.active &&
        Math.abs(c.z - TRAFFIC.SPAWN_Z) < TRAFFIC.CROSS_LANE_BLOCK_WINDOW
      ) {
        occupiedMask |= 1 << c.laneIndex;
      }
    }
    const occupiedCount =
      (occupiedMask & 1) +
      ((occupiedMask >> 1) & 1) +
      ((occupiedMask >> 2) & 1) +
      ((occupiedMask >> 3) & 1);
    if (occupiedCount >= 3) {
      return; // Always leave at least 1 clear corridor lane!
    }

    for (let i = 0; i < laneOrder.length; i++) {
      const lane = laneOrder[i];
      if (this.isLaneClearAtZ(lane, TRAFFIC.SPAWN_Z)) {
        this.spawnCarInLane(lane, TRAFFIC.SPAWN_Z, difficulty);
        return;
      }
    }
  }

  private isLaneClearAtZ(laneIndex: number, z: number): boolean {
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      if (!c.active || c.laneIndex !== laneIndex) continue;
      if (Math.abs(c.z - z) < TRAFFIC.SAME_LANE_MIN_GAP) {
        return false;
      }
    }
    return true;
  }

  private spawnCarInLane(
    laneIndex: number,
    z: number,
    difficulty: number,
  ): void {
    let slot: TrafficCar | null = null;
    for (let i = 0; i < this.cars.length; i++) {
      if (!this.cars[i].active) {
        slot = this.cars[i];
        break;
      }
    }
    if (!slot) return;

    const isOncoming = laneIndex < 2;
    slot.active = true;
    slot.laneIndex = laneIndex;
    slot.targetLaneIndex = laneIndex;
    slot.direction = isOncoming ? -1 : 1;
    slot.lateralOffset = ROAD.LANE_CENTERS[laneIndex];
    slot.lateralVelocity = 0;
    slot.swerveRoll = 0;
    slot.swerveYaw = 0;
    slot.bumpCooldown = 0;
    slot.z = z;
    slot.nearMissAwarded = false;

    if (isOncoming) {
      // Realistic oncoming alpine pass traffic: 15..24 m/s (~54..86 km/h)
      slot.speed = 15 + Math.random() * 6.5 + difficulty * 3.0;
    } else {
      // Realistic same-direction traffic: 13..19 m/s (~47..68 km/h) for natural overtaking
      slot.speed = 13 + Math.random() * 4.5 + difficulty * 2.5;
    }

    slot.mesh.visible = true;
  }

  dispose(): void {
    this.templates.dispose();
  }
}
