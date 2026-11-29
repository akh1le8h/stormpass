import * as THREE from 'three';
import type { MaterialLibrary } from './materials';
import type { QualityPreset } from './types';

const FOG_PARTICLE_COUNT = 220;
const MAX_RAIN_STREAKS = 420;
const BALANCED_RAIN_STREAKS = 210;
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
 * Manages drifting storm-mist fog particles, high-speed slanted storm rain streaks,
 * and pooled metallic guardrail scrape sparks.
 */
export class EffectsManager {
  readonly root = new THREE.Group();

  private readonly fogGeo: THREE.BufferGeometry;
  private readonly fogPoints: THREE.Points;
  private readonly fogPositions: Float32Array;
  private readonly fogDrifts: Float32Array;

  private readonly rainGeo: THREE.BufferGeometry;
  private readonly rainLines: THREE.LineSegments;
  private readonly rainHeads: Float32Array; // x, y, z per raindrop
  private readonly rainLineVerts: Float32Array; // 2 vertices (6 floats) per raindrop
  private activeRainCount = MAX_RAIN_STREAKS;

  private readonly sparkGeo: THREE.BufferGeometry;
  private readonly sparkMesh: THREE.InstancedMesh;
  private readonly sparks: SparkParticle[] = [];
  private sparkEmitAccumulator = 0;

  constructor(materials: MaterialLibrary, initialQuality: QualityPreset) {
    // 1. Drifting storm-mist fog cloud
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

    // 2. High-speed slanted storm rain streaks streaming through headlight beams
    this.rainHeads = new Float32Array(MAX_RAIN_STREAKS * 3);
    this.rainLineVerts = new Float32Array(MAX_RAIN_STREAKS * 6);
    for (let i = 0; i < MAX_RAIN_STREAKS; i++) {
      this.rainHeads[i * 3] = (Math.random() - 0.5) * 34;
      this.rainHeads[i * 3 + 1] = Math.random() * 16;
      this.rainHeads[i * 3 + 2] = -Math.random() * 72 + 12;
    }

    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.rainLineVerts, 3),
    );
    this.rainLines = new THREE.LineSegments(this.rainGeo, materials.rainStreak);
    this.rainLines.frustumCulled = false;
    this.root.add(this.rainLines);
    this.setQuality(initialQuality);

    // 3. Pooled metallic guardrail sparks via InstancedMesh
    this.sparkGeo = new THREE.BoxGeometry(0.06, 0.06, 0.56);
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

  setQuality(quality: QualityPreset): void {
    this.activeRainCount =
      quality === 'high' ? MAX_RAIN_STREAKS : BALANCED_RAIN_STREAKS;
    this.rainGeo.setDrawRange(0, this.activeRainCount * 2);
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
    playerLateralX: number,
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

    // 2. Stream slanted storm rain streaks past headlights
    const fallSpeed = 24.0;
    const rainZSpeed = playerSpeed * 0.85 + 6.0;
    const windX = 2.6;
    const streakScale = 0.032; // Exposure time for motion-blurred rain streaks

    for (let i = 0; i < this.activeRainCount; i++) {
      const hi = i * 3;
      let rx = this.rainHeads[hi] + windX * dt;
      let ry = this.rainHeads[hi + 1] - fallSpeed * dt;
      let rz = this.rainHeads[hi + 2] + rainZSpeed * dt;

      if (ry < 0.05 || rz > 12 || Math.abs(rx - playerLateralX) > 20) {
        rx = playerLateralX + (Math.random() - 0.5) * 32;
        ry = 4.0 + Math.random() * 14.0;
        rz = -Math.random() * 68 + 6;
      }

      this.rainHeads[hi] = rx;
      this.rainHeads[hi + 1] = ry;
      this.rainHeads[hi + 2] = rz;

      const vi = i * 6;
      // Head vertex
      this.rainLineVerts[vi] = rx;
      this.rainLineVerts[vi + 1] = ry;
      this.rainLineVerts[vi + 2] = rz;
      // Motion-blurred tail vertex
      this.rainLineVerts[vi + 3] = rx - windX * streakScale;
      this.rainLineVerts[vi + 4] = ry + fallSpeed * streakScale;
      this.rainLineVerts[vi + 5] = rz - rainZSpeed * streakScale;
    }
    (this.rainGeo.attributes.position as THREE.BufferAttribute).needsUpdate =
      true;

    // 3. Emit guardrail scrape sparks
    if (scrapingRail && scrapeSide !== 0) {
      this.sparkEmitAccumulator += dt * 95;
      while (this.sparkEmitAccumulator >= 1) {
        this.sparkEmitAccumulator -= 1;
        this.spawnSpark(scrapeOriginX, scrapeOriginY, scrapeSide, playerSpeed);
      }
    } else {
      this.sparkEmitAccumulator = 0;
    }

    // 4. Advance active sparks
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
      _dummy.scale.set(fade, fade, 0.55 + fade * 1.15);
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
      sp.vx = -side * (2.6 + Math.random() * 5.4);
      sp.vy = 1.6 + Math.random() * 3.8;
      sp.vz = playerSpeed * (0.45 + Math.random() * 0.35);
      return;
    }
  }

  dispose(): void {
    this.fogGeo.dispose();
    this.rainGeo.dispose();
    this.sparkGeo.dispose();
    this.sparkMesh.dispose();
  }
}
