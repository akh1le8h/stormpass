import * as THREE from 'three';
import type { MaterialLibrary } from './materials';

const FOG_PARTICLE_COUNT = 220;
const SPARK_COUNT = 44;

interface SparkParticle {
  active: boolean;
  life: number;
  maxLife: number;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
}

const _dummy = new THREE.Object3D();

/**
 * Manages drifting twilight storm-fog particles and pooled metallic guardrail scrape sparks.
 */
export class EffectsManager {
  readonly root = new THREE.Group();

  private readonly fogGeo: THREE.BufferGeometry;
  private readonly fogPoints: THREE.Points;
  private readonly fogPositions: Float32Array;
  private readonly fogDrifts: Float32Array;

  private readonly sparkGeo: THREE.BufferGeometry;
  private readonly sparkMesh: THREE.InstancedMesh;
  private readonly sparks: SparkParticle[] = [];
  private sparkEmitAccumulator = 0;

  constructor(materials: MaterialLibrary) {
    // 1. Drifting storm-mist fog cloud around the mountain corridor
    this.fogPositions = new Float32Array(FOG_PARTICLE_COUNT * 3);
    this.fogDrifts = new Float32Array(FOG_PARTICLE_COUNT);

    for (let i = 0; i < FOG_PARTICLE_COUNT; i++) {
      this.fogPositions[i * 3] = (Math.random() - 0.5) * 64;
      this.fogPositions[i * 3 + 1] = 1.2 + Math.random() * 14.0;
      this.fogPositions[i * 3 + 2] = -Math.random() * 210 + 18;
      this.fogDrifts[i] = 0.6 + Math.random() * 1.8;
    }

    this.fogGeo = new THREE.BufferGeometry();
    this.fogGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.fogPositions, 3),
    );
    this.fogPoints = new THREE.Points(this.fogGeo, materials.fogParticle);
    this.fogPoints.frustumCulled = false;
    this.root.add(this.fogPoints);

    // 2. Pooled metallic guardrail sparks via InstancedMesh
    this.sparkGeo = new THREE.BoxGeometry(0.06, 0.06, 0.52);
    this.sparkMesh = new THREE.InstancedMesh(
      this.sparkGeo,
      materials.sparkParticle,
      SPARK_COUNT,
    );
    this.sparkMesh.frustumCulled = false;

    for (let i = 0; i < SPARK_COUNT; i++) {
      this.sparks.push({
        active: false,
        life: 0,
        maxLife: 0.35,
        px: 0,
        py: -100,
        pz: 0,
        vx: 0,
        vy: 0,
        vz: 0,
      });
      _dummy.position.set(0, -100, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;
    this.root.add(this.sparkMesh);
  }

  reset(): void {
    this.sparkEmitAccumulator = 0;
    for (let i = 0; i < SPARK_COUNT; i++) {
      this.sparks[i].active = false;
      _dummy.position.set(0, -100, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;
  }

  update(
    dt: number,
    playerSpeed: number,
    scrapingRail: boolean,
    scrapeOriginX: number,
    scrapeOriginY: number,
    scrapeSide: -1 | 0 | 1,
  ): void {
    // 1. Scroll & cross-drift fog puffs
    const fogZStep = playerSpeed * 0.42 * dt;
    for (let i = 0; i < FOG_PARTICLE_COUNT; i++) {
      const idx = i * 3;
      this.fogPositions[idx] += this.fogDrifts[i] * dt;
      this.fogPositions[idx + 2] += fogZStep;

      if (this.fogPositions[idx] > 32) {
        this.fogPositions[idx] = -32;
      }
      if (this.fogPositions[idx + 2] > 20) {
        this.fogPositions[idx + 2] = -195 - Math.random() * 20;
        this.fogPositions[idx] = (Math.random() - 0.5) * 64;
        this.fogPositions[idx + 1] = 1.2 + Math.random() * 14.0;
      }
    }
    (this.fogGeo.attributes.position as THREE.BufferAttribute).needsUpdate =
      true;

    // 2. Emit guardrail scrape sparks when touching barrier
    if (scrapingRail && scrapeSide !== 0) {
      this.sparkEmitAccumulator += dt * 90;
      while (this.sparkEmitAccumulator >= 1) {
        this.sparkEmitAccumulator -= 1;
        this.spawnSpark(scrapeOriginX, scrapeOriginY, scrapeSide, playerSpeed);
      }
    } else {
      this.sparkEmitAccumulator = 0;
    }

    // 3. Advance active sparks
    let anySparkUpdated = false;
    for (let i = 0; i < SPARK_COUNT; i++) {
      const sp = this.sparks[i];
      if (!sp.active) continue;
      anySparkUpdated = true;

      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        sp.active = false;
        _dummy.position.set(0, -100, 0);
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        this.sparkMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      sp.vy -= 14.5 * dt;
      sp.px += sp.vx * dt;
      sp.py = Math.max(0.08, sp.py + sp.vy * dt);
      sp.pz += sp.vz * dt;

      const fade = 1 - sp.life / sp.maxLife;
      _dummy.position.set(sp.px, sp.py, sp.pz);
      _dummy.rotation.set(0.15, -sp.vx * 0.04, 0);
      _dummy.scale.set(fade, fade, 0.5 + fade * 1.1);
      _dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, _dummy.matrix);
    }

    if (anySparkUpdated) {
      this.sparkMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private spawnSpark(
    originX: number,
    originY: number,
    side: -1 | 1,
    playerSpeed: number,
  ): void {
    for (let i = 0; i < SPARK_COUNT; i++) {
      const sp = this.sparks[i];
      if (sp.active) continue;
      sp.active = true;
      sp.life = 0;
      sp.maxLife = 0.22 + Math.random() * 0.22;
      sp.px = originX;
      sp.py = originY + 0.52 + (Math.random() - 0.5) * 0.24;
      sp.pz = -0.7 + Math.random() * 2.1;
      // Bounce sparks inward from rail and jet backward relative to car
      sp.vx = -side * (2.5 + Math.random() * 5.2);
      sp.vy = 1.6 + Math.random() * 3.8;
      sp.vz = playerSpeed * (0.45 + Math.random() * 0.35);
      return;
    }
  }

  dispose(): void {
    this.fogGeo.dispose();
    this.sparkGeo.dispose();
    this.sparkMesh.dispose();
  }
}
