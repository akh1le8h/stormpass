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
import { createTrafficMesh } from './vehicles';

const _pos = new THREE.Vector3();
const VARIANTS: TrafficVariant[] = ['sedan', 'suv', 'coupe'];

export class TrafficManager {
  readonly root = new THREE.Group();
  readonly cars: TrafficCar[] = [];
  private readonly disposers: Array<() => void> = [];
  private spawnTimer = 0.6;

  constructor(materials: MaterialLibrary, isSoftwareGl: boolean) {
    for (let i = 0; i < TRAFFIC.POOL_SIZE; i++) {
      const variant = VARIANTS[i % VARIANTS.length];
      const paint =
        materials.trafficPaints[i % materials.trafficPaints.length];
      const bundle = createTrafficMesh(variant, paint, materials, isSoftwareGl);
      bundle.mesh.visible = false;
      this.root.add(bundle.mesh);
      this.disposers.push(bundle.dispose);

      this.cars.push({
        active: false,
        variant,
        laneIndex: 2,
        direction: 1,
        lateralOffset: ROAD.LANE_CENTERS[2],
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
      car.mesh.visible = false;
    }
    this.spawnTimer = 0.55;

    if (seedInitialTraffic) {
      // Seed a few well-spaced vehicles in the mist so the pass feels alive immediately
      this.spawnCarInLane(0, -145, 0);
      this.spawnCarInLane(3, -105, 0);
      this.spawnCarInLane(1, -225, 0);
      this.spawnCarInLane(2, -265, 0);
    }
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
        car.mesh.rotation.set(roadPitch, roadYaw, 0);
      } else {
        // Oncoming vehicle faces +Z (headlights piercing toward player)
        car.mesh.rotation.set(-roadPitch, roadYaw + Math.PI, 0);
      }

      // Spin wheels proportionally to the car's own ground speed
      const wheelSpin = (car.speed * dt) / 0.36;
      for (let w = 0; w < car.wheels.length; w++) {
        car.wheels[w].rotation.x -= wheelSpin;
      }
    }
  }

  private trySpawnCar(difficulty: number): void {
    const laneOrder = [0, 1, 2, 3];
    // Fisher-Yates shuffle
    for (let i = laneOrder.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = laneOrder[i];
      laneOrder[i] = laneOrder[j];
      laneOrder[j] = tmp;
    }

    // Count how many lanes are already occupied near spawn horizon so we never create a 4-lane wall
    const occupiedNearHorizon = new Set<number>();
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      if (
        c.active &&
        Math.abs(c.z - TRAFFIC.SPAWN_Z) < TRAFFIC.CROSS_LANE_BLOCK_WINDOW
      ) {
        occupiedNearHorizon.add(c.laneIndex);
      }
    }
    if (occupiedNearHorizon.size >= 3) {
      return; // Always leave at least 1 clear corridor lane!
    }

    for (const lane of laneOrder) {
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
    slot.direction = isOncoming ? -1 : 1;
    slot.lateralOffset = ROAD.LANE_CENTERS[laneIndex];
    slot.z = z;
    slot.nearMissAwarded = false;

    if (isOncoming) {
      // Oncoming alpine pass traffic: 18..28 m/s (65..100 km/h)
      slot.speed = 18 + Math.random() * 8 + difficulty * 5;
    } else {
      // Same-direction traffic: 16..26 m/s (slower than player so player overtakes smoothly)
      slot.speed = 16 + Math.random() * 7 + difficulty * 4;
    }

    slot.mesh.visible = true;
  }

  dispose(): void {
    for (const disposeMesh of this.disposers) {
      disposeMesh();
    }
  }
}
