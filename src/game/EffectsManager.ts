import * as THREE from 'three';
import type { MaterialLibrary } from './materials';
import type { QualityPreset } from './types';

const FOG_PARTICLE_COUNT = 220;
const MAX_SNOWFLAKES = 480;
const BALANCED_SNOWFLAKES = 250;
const SPARK_COUNT = 56;
const TIRE_SMOKE_COUNT = 32;
const FIREBALL_COUNT = 28;
const SMOKE_COUNT = 24;
const DEBRIS_COUNT = 36;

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

interface BlastPuff {
  active: boolean;
  life: number;
  maxLife: number;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  startScale: number;
  endScale: number;
  rotX: number;
  rotY: number;
  spin: number;
}

interface DebrisChunk {
  active: boolean;
  life: number;
  maxLife: number;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
}

const _dummy = new THREE.Object3D();
const _tmpColor = new THREE.Color();
const _fireHot = new THREE.Color(0xfff6b8);
const _fireMid = new THREE.Color(0xff6b14);
const _fireEmber = new THREE.Color(0x7c1608);

/**
 * Manages atmospheric snow-night mist & swirling 3D snowfall (dry clear air during Day),
 * metallic guardrail scrape sparks, and pooled 3D crash explosion VFX (fireballs,
 * billowing smoke, tumbling debris, expanding shockwave ring, and dynamic flash light).
 */
export class EffectsManager {
  readonly root = new THREE.Group();

  private readonly materials: MaterialLibrary;

  private readonly fogGeo: THREE.BufferGeometry;
  private readonly fogPoints: THREE.Points;
  private readonly fogPositions: Float32Array;
  private readonly fogDrifts: Float32Array;

  private readonly snowGeo: THREE.BufferGeometry;
  private readonly snowPoints: THREE.Points;
  private readonly snowPositions: Float32Array;
  private readonly snowPhases: Float32Array;
  private activeSnowCount = MAX_SNOWFLAKES;
  private elapsedTime = 0;

  private readonly sparkGeo: THREE.BufferGeometry;
  private readonly sparkMesh: THREE.InstancedMesh;
  private readonly sparks: SparkParticle[] = [];
  private sparkEmitAccumulator = 0;

  // Pooled drift tire smoke puffs
  private readonly tireSmokeGeo: THREE.BufferGeometry;
  private readonly tireSmokeMat: THREE.MeshBasicMaterial;
  private readonly tireSmokeMesh: THREE.InstancedMesh;
  private readonly tireSmokes: BlastPuff[] = [];
  private tireSmokeAccumulator = 0;

  // Pooled 3D explosion VFX
  private readonly fireballGeo: THREE.BufferGeometry;
  private readonly fireballMesh: THREE.InstancedMesh;
  private readonly fireballs: BlastPuff[] = [];

  private readonly smokeGeo: THREE.BufferGeometry;
  private readonly smokeMesh: THREE.InstancedMesh;
  private readonly smokes: BlastPuff[] = [];

  private readonly debrisGeo: THREE.BufferGeometry;
  private readonly debrisMesh: THREE.InstancedMesh;
  private readonly debris: DebrisChunk[] = [];

  private readonly blastRingGeo: THREE.BufferGeometry;
  private readonly blastRingMesh: THREE.Mesh;
  private blastRingLife = 0;
  private blastRingMaxLife = 0.55;
  private blastRingActive = false;

  private readonly explosionLight: THREE.PointLight;
  private explosionLightLife = 0;
  private explosionLightMaxLife = 0.9;

  constructor(materials: MaterialLibrary, initialQuality: QualityPreset) {
    this.materials = materials;

    // 1. Drifting alpine mist cloud (subtle in Day, fuller during Snowy Night)
    this.fogPositions = new Float32Array(FOG_PARTICLE_COUNT * 3);
    this.fogDrifts = new Float32Array(FOG_PARTICLE_COUNT);

    for (let i = 0; i < FOG_PARTICLE_COUNT; i++) {
      this.fogPositions[i * 3] = (Math.random() - 0.5) * 64;
      this.fogPositions[i * 3 + 1] = 1.2 + Math.random() * 14.0;
      this.fogPositions[i * 3 + 2] = -Math.random() * 210 + 18;
      this.fogDrifts[i] = 0.6 + Math.random() * 1.8;
    }

    this.fogGeo = new THREE.BufferGeometry();
    const fogAttr = new THREE.BufferAttribute(this.fogPositions, 3);
    fogAttr.setUsage(THREE.DynamicDrawUsage);
    this.fogGeo.setAttribute('position', fogAttr);
    this.fogPoints = new THREE.Points(this.fogGeo, materials.fogParticle);
    this.fogPoints.frustumCulled = false;
    this.root.add(this.fogPoints);

    // 2. Swirling 3D falling snowflakes (active only during Snowy Night)
    this.snowPositions = new Float32Array(MAX_SNOWFLAKES * 3);
    this.snowPhases = new Float32Array(MAX_SNOWFLAKES);
    for (let i = 0; i < MAX_SNOWFLAKES; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 38;
      this.snowPositions[i * 3 + 1] = Math.random() * 18;
      this.snowPositions[i * 3 + 2] = -Math.random() * 78 + 12;
      this.snowPhases[i] = Math.random() * Math.PI * 2;
    }

    this.snowGeo = new THREE.BufferGeometry();
    const snowAttr = new THREE.BufferAttribute(this.snowPositions, 3);
    snowAttr.setUsage(THREE.DynamicDrawUsage);
    this.snowGeo.setAttribute('position', snowAttr);
    this.snowPoints = new THREE.Points(this.snowGeo, materials.snowParticle);
    this.snowPoints.frustumCulled = false;
    this.snowPoints.visible = false;
    this.root.add(this.snowPoints);

    this.setQuality(initialQuality);

    // 3. Pooled metallic guardrail + explosion sparks via InstancedMesh
    this.sparkGeo = new THREE.BoxGeometry(0.06, 0.06, 0.56);
    this.sparkMesh = new THREE.InstancedMesh(
      this.sparkGeo,
      materials.sparkParticle,
      SPARK_COUNT,
    );
    this.sparkMesh.frustumCulled = false;
    this.sparkMesh.visible = false;
    this.sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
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
      this.hideInstance(this.sparkMesh, i);
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;
    this.root.add(this.sparkMesh);

    // 3b. Pooled rear-tire drift smoke puffs
    this.tireSmokeGeo = new THREE.IcosahedronGeometry(0.32, 1);
    this.tireSmokeMat = new THREE.MeshBasicMaterial({
      color: 0xe6edf6,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    this.tireSmokeMesh = new THREE.InstancedMesh(
      this.tireSmokeGeo,
      this.tireSmokeMat,
      TIRE_SMOKE_COUNT,
    );
    this.tireSmokeMesh.frustumCulled = false;
    this.tireSmokeMesh.visible = false;
    this.tireSmokeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < TIRE_SMOKE_COUNT; i++) {
      this.tireSmokes.push({
        active: false,
        life: 0,
        maxLife: 0.65,
        px: 0,
        py: -100,
        pz: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        startScale: 0.45,
        endScale: 2.0,
        rotX: 0,
        rotY: 0,
        spin: 0,
      });
      this.hideInstance(this.tireSmokeMesh, i);
    }
    this.tireSmokeMesh.instanceMatrix.needsUpdate = true;
    this.root.add(this.tireSmokeMesh);

    // 4. Pooled explosion fireballs
    this.fireballGeo = new THREE.IcosahedronGeometry(0.58, 1);
    this.fireballMesh = new THREE.InstancedMesh(
      this.fireballGeo,
      materials.explosionFire,
      FIREBALL_COUNT,
    );
    this.fireballMesh.frustumCulled = false;
    this.fireballMesh.visible = false;
    this.fireballMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < FIREBALL_COUNT; i++) {
      this.fireballs.push({
        active: false,
        life: 0,
        maxLife: 0.7,
        px: 0,
        py: -100,
        pz: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        startScale: 0.4,
        endScale: 2.8,
        rotX: 0,
        rotY: 0,
        spin: 0,
      });
      this.hideInstance(this.fireballMesh, i);
      this.fireballMesh.setColorAt(i, _fireHot);
    }
    this.fireballMesh.instanceMatrix.needsUpdate = true;
    if (this.fireballMesh.instanceColor) {
      this.fireballMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      this.fireballMesh.instanceColor.needsUpdate = true;
    }
    this.root.add(this.fireballMesh);

    // 5. Pooled billowing smoke plumes
    this.smokeGeo = new THREE.IcosahedronGeometry(0.7, 1);
    this.smokeMesh = new THREE.InstancedMesh(
      this.smokeGeo,
      materials.explosionSmoke,
      SMOKE_COUNT,
    );
    this.smokeMesh.frustumCulled = false;
    this.smokeMesh.visible = false;
    this.smokeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < SMOKE_COUNT; i++) {
      this.smokes.push({
        active: false,
        life: 0,
        maxLife: 1.5,
        px: 0,
        py: -100,
        pz: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        startScale: 0.5,
        endScale: 3.4,
        rotX: 0,
        rotY: 0,
        spin: 0,
      });
      this.hideInstance(this.smokeMesh, i);
    }
    this.smokeMesh.instanceMatrix.needsUpdate = true;
    this.root.add(this.smokeMesh);

    // 6. Pooled flying metallic debris chunks
    this.debrisGeo = new THREE.BoxGeometry(0.28, 0.08, 0.42);
    this.debrisMesh = new THREE.InstancedMesh(
      this.debrisGeo,
      materials.explosionDebris,
      DEBRIS_COUNT,
    );
    this.debrisMesh.frustumCulled = false;
    this.debrisMesh.visible = false;
    this.debrisMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < DEBRIS_COUNT; i++) {
      this.debris.push({
        active: false,
        life: 0,
        maxLife: 1.6,
        px: 0,
        py: -100,
        pz: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        vrx: 0,
        vry: 0,
        vrz: 0,
        scaleX: 1,
        scaleY: 1,
        scaleZ: 1,
      });
      this.hideInstance(this.debrisMesh, i);
    }
    this.debrisMesh.instanceMatrix.needsUpdate = true;
    this.root.add(this.debrisMesh);

    // 7. Expanding ground shockwave blast ring
    this.blastRingGeo = new THREE.RingGeometry(0.55, 1.2, 32);
    this.blastRingGeo.rotateX(-Math.PI / 2);
    this.blastRingMesh = new THREE.Mesh(
      this.blastRingGeo,
      materials.explosionRing,
    );
    this.blastRingMesh.visible = false;
    this.root.add(this.blastRingMesh);

    // 8. Dynamic orange detonation flash PointLight
    this.explosionLight = new THREE.PointLight(0xff8c28, 0, 40, 1.4);
    this.explosionLight.position.set(0, -100, 0);
    this.root.add(this.explosionLight);
  }

  private hideInstance(mesh: THREE.InstancedMesh, index: number): void {
    _dummy.position.set(0, -100, 0);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.set(0, 0, 0);
    _dummy.updateMatrix();
    mesh.setMatrixAt(index, _dummy.matrix);
  }

  setQuality(quality: QualityPreset): void {
    this.activeSnowCount =
      quality === 'high' ? MAX_SNOWFLAKES : BALANCED_SNOWFLAKES;
    this.snowGeo.setDrawRange(0, this.activeSnowCount);
  }

  reset(): void {
    this.sparkEmitAccumulator = 0;
    this.tireSmokeAccumulator = 0;
    this.elapsedTime = 0;
    this.materials.snowParticle.opacity = 0;
    this.snowPoints.visible = false;

    for (let i = 0; i < SPARK_COUNT; i++) {
      this.sparks[i].active = false;
      this.hideInstance(this.sparkMesh, i);
    }
    this.sparkMesh.visible = false;
    this.sparkMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < TIRE_SMOKE_COUNT; i++) {
      this.tireSmokes[i].active = false;
      this.hideInstance(this.tireSmokeMesh, i);
    }
    this.tireSmokeMesh.visible = false;
    this.tireSmokeMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < FIREBALL_COUNT; i++) {
      this.fireballs[i].active = false;
      this.hideInstance(this.fireballMesh, i);
    }
    this.fireballMesh.visible = false;
    this.fireballMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < SMOKE_COUNT; i++) {
      this.smokes[i].active = false;
      this.hideInstance(this.smokeMesh, i);
    }
    this.smokeMesh.visible = false;
    this.smokeMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < DEBRIS_COUNT; i++) {
      this.debris[i].active = false;
      this.hideInstance(this.debrisMesh, i);
    }
    this.debrisMesh.visible = false;
    this.debrisMesh.instanceMatrix.needsUpdate = true;

    this.blastRingActive = false;
    this.blastRingLife = 0;
    this.blastRingMesh.visible = false;
    this.materials.explosionRing.opacity = 0.85;

    this.explosionLightLife = 0;
    this.explosionLight.intensity = 0;
    this.explosionLight.position.set(0, -100, 0);
  }

  /**
   * Triggers a dramatic layered 3D vehicular explosion at (x, y, z):
   * incandescent fireballs, rising black smoke, flying car shrapnel, radial sparks,
   * an expanding ground shockwave ring, and a flickering detonation flash light.
   */
  triggerExplosion(
    x: number,
    y: number,
    z: number,
    forwardSpeed: number,
  ): void {
    const baseZVel = forwardSpeed * 0.22;

    // 1. Fireball spheres (hot core + outward fiery blooms)
    for (let i = 0; i < FIREBALL_COUNT; i++) {
      const fb = this.fireballs[i];
      fb.active = true;
      fb.life = 0;
      const isCore = i < 10;
      fb.maxLife = isCore
        ? 0.42 + Math.random() * 0.28
        : 0.65 + Math.random() * 0.55;
      const angle = Math.random() * Math.PI * 2;
      const radSpeed = isCore
        ? 1.5 + Math.random() * 4.5
        : 3.5 + Math.random() * 8.5;
      fb.px = x + (Math.random() - 0.5) * 1.4;
      fb.py = Math.max(0.35, y + 0.4 + Math.random() * 0.8);
      fb.pz = z + (Math.random() - 0.5) * 1.8;
      fb.vx = Math.cos(angle) * radSpeed;
      fb.vy = isCore
        ? 3.2 + Math.random() * 5.2
        : 4.5 + Math.random() * 7.8;
      fb.vz = Math.sin(angle) * radSpeed + baseZVel * 0.35;
      fb.startScale = isCore ? 0.75 : 0.45;
      fb.endScale = isCore
        ? 2.6 + Math.random() * 1.4
        : 1.8 + Math.random() * 1.5;
      fb.rotX = Math.random() * Math.PI;
      fb.rotY = Math.random() * Math.PI;
      fb.spin = (Math.random() - 0.5) * 4.0;
    }

    // 2. Billowing dark smoke cloud rising out of the fireball
    for (let i = 0; i < SMOKE_COUNT; i++) {
      const sm = this.smokes[i];
      sm.active = true;
      sm.life = -Math.random() * 0.14; // slight staggered delay behind flash
      sm.maxLife = 1.25 + Math.random() * 0.85;
      const angle = Math.random() * Math.PI * 2;
      const radSpeed = 1.4 + Math.random() * 5.8;
      sm.px = x + (Math.random() - 0.5) * 1.8;
      sm.py = Math.max(0.5, y + 0.6 + Math.random() * 0.9);
      sm.pz = z + (Math.random() - 0.5) * 2.0;
      sm.vx = Math.cos(angle) * radSpeed;
      sm.vy = 3.5 + Math.random() * 5.4;
      sm.vz = Math.sin(angle) * radSpeed + baseZVel * 0.25;
      sm.startScale = 0.55;
      sm.endScale = 2.6 + Math.random() * 2.1;
      sm.rotX = Math.random() * Math.PI;
      sm.rotY = Math.random() * Math.PI;
      sm.spin = (Math.random() - 0.5) * 2.2;
    }

    // 3. Tumbling car shrapnel & bodywork panels blasted across the highway
    for (let i = 0; i < DEBRIS_COUNT; i++) {
      const d = this.debris[i];
      d.active = true;
      d.life = 0;
      d.maxLife = 1.45 + Math.random() * 0.85;
      const angle = Math.random() * Math.PI * 2;
      const horizSpeed = 5.0 + Math.random() * 14.5;
      d.px = x + (Math.random() - 0.5) * 1.6;
      d.py = Math.max(0.35, y + 0.55 + Math.random() * 0.7);
      d.pz = z + (Math.random() - 0.5) * 2.0;
      d.vx = Math.cos(angle) * horizSpeed;
      d.vy = 6.5 + Math.random() * 11.5;
      d.vz = Math.sin(angle) * horizSpeed + baseZVel * 0.5;
      d.rx = Math.random() * Math.PI * 2;
      d.ry = Math.random() * Math.PI * 2;
      d.rz = Math.random() * Math.PI * 2;
      d.vrx = (Math.random() - 0.5) * 16;
      d.vry = (Math.random() - 0.5) * 16;
      d.vrz = (Math.random() - 0.5) * 16;
      d.scaleX = 0.65 + Math.random() * 1.35;
      d.scaleY = 0.5 + Math.random() * 1.0;
      d.scaleZ = 0.65 + Math.random() * 1.4;
    }

    // 4. Radial burst of white-orange incandescent sparks
    for (let i = 0; i < SPARK_COUNT; i++) {
      const sp = this.sparks[i];
      sp.active = true;
      sp.life = 0;
      sp.maxLife = 0.45 + Math.random() * 0.55;
      const angle = Math.random() * Math.PI * 2;
      const spd = 7.5 + Math.random() * 16.0;
      sp.px = x + (Math.random() - 0.5) * 1.0;
      sp.py = Math.max(0.25, y + 0.5 + Math.random() * 0.6);
      sp.pz = z + (Math.random() - 0.5) * 1.2;
      sp.vx = Math.cos(angle) * spd;
      sp.vy = 4.2 + Math.random() * 10.5;
      sp.vz = Math.sin(angle) * spd + baseZVel * 0.4;
    }

    // 5. Shockwave blast ring across asphalt
    this.blastRingActive = true;
    this.blastRingLife = 0;
    this.blastRingMaxLife = 0.52;
    this.blastRingMesh.visible = true;
    this.blastRingMesh.position.set(x, Math.max(0.14, y - 0.45), z);
    this.blastRingMesh.scale.set(0.8, 1, 0.8);
    this.materials.explosionRing.opacity = 0.9;

    // 6. Intense flickering detonation flash light
    this.explosionLightLife = 0.001;
    this.explosionLightMaxLife = 0.95;
    this.explosionLight.position.set(x, y + 1.8, z);
    this.explosionLight.intensity = 46.0;
  }

  update(
    dt: number,
    playerSpeed: number,
    playerLateralX: number,
    scrapingRail: boolean,
    scrapeOriginX: number,
    scrapeOriginY: number,
    scrapeSide: -1 | 0 | 1,
    nightSnowIntensity = 0,
    isDrifting = false,
    driftYaw = 0,
  ): void {
    this.elapsedTime += dt;

    // 1. Drifting alpine mist puffs (subtle during bright Dry Day, denser during Snowy Night)
    this.materials.fogParticle.opacity = THREE.MathUtils.lerp(
      0.04,
      0.16,
      nightSnowIntensity,
    );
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

    // 2. Swirling 3D snowfall (strictly ZERO during Dry Day; active during Snowy Night!)
    const snowWeight = THREE.MathUtils.smoothstep(
      nightSnowIntensity,
      0.18,
      0.72,
    );
    this.snowPoints.visible = snowWeight > 0.015;
    this.materials.snowParticle.opacity = Math.min(0.9, snowWeight * 0.88);

    if (this.snowPoints.visible) {
      const snowFallSpeed = 3.9;
      const snowZSpeed = playerSpeed * 0.78 + 3.2;

      for (let i = 0; i < this.activeSnowCount; i++) {
        const si = i * 3;
        const phase = this.snowPhases[i];
        const swirlX =
          Math.sin(this.elapsedTime * 1.65 + phase) * 2.5 + 1.1;

        let sx = this.snowPositions[si] + swirlX * dt;
        let sy = this.snowPositions[si + 1] - snowFallSpeed * dt;
        let sz = this.snowPositions[si + 2] + snowZSpeed * dt;

        if (sy < 0.08 || sz > 12 || Math.abs(sx - playerLateralX) > 22) {
          sx = playerLateralX + (Math.random() - 0.5) * 36;
          sy = 4.5 + Math.random() * 15.0;
          sz = -Math.random() * 76 + 6;
        }

        this.snowPositions[si] = sx;
        this.snowPositions[si + 1] = sy;
        this.snowPositions[si + 2] = sz;
      }
      (this.snowGeo.attributes.position as THREE.BufferAttribute).needsUpdate =
        true;
    }

    // 3. Emit guardrail scrape sparks
    if (scrapingRail && scrapeSide !== 0) {
      this.sparkEmitAccumulator += dt * 85;
      while (this.sparkEmitAccumulator >= 1) {
        this.sparkEmitAccumulator -= 1;
        this.spawnSpark(scrapeOriginX, scrapeOriginY, scrapeSide, playerSpeed);
      }
    } else {
      this.sparkEmitAccumulator = 0;
    }

    // 4. Advance active sparks (hide draw call completely when pool is idle)
    let anySparkUpdated = false;
    let activeSparks = 0;
    for (let i = 0; i < SPARK_COUNT; i++) {
      const sp = this.sparks[i];
      if (!sp.active) continue;
      anySparkUpdated = true;

      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        sp.active = false;
        this.hideInstance(this.sparkMesh, i);
        continue;
      }

      activeSparks++;
      sp.vy -= 14.5 * dt;
      sp.px += sp.vx * dt;
      sp.py += sp.vy * dt;
      if (sp.py < 0.08) {
        sp.py = 0.08;
        sp.vy = Math.abs(sp.vy) * 0.35;
      }
      sp.pz += sp.vz * dt;

      const fade = 1 - sp.life / sp.maxLife;
      _dummy.position.set(sp.px, sp.py, sp.pz);
      _dummy.rotation.set(0.15, -sp.vx * 0.04, 0);
      _dummy.scale.set(fade * 1.15, fade * 1.15, 0.55 + fade * 1.25);
      _dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.sparkMesh.visible = activeSparks > 0;
    if (anySparkUpdated) {
      this.sparkMesh.instanceMatrix.needsUpdate = true;
    }

    // 4b. Emit & advance rear-tire drift smoke puffs
    if (isDrifting) {
      this.tireSmokeAccumulator += dt * 42;
      while (this.tireSmokeAccumulator >= 1) {
        this.tireSmokeAccumulator -= 1;
        this.spawnTireSmoke(playerLateralX, playerSpeed, driftYaw, -0.78);
        this.spawnTireSmoke(playerLateralX, playerSpeed, driftYaw, 0.78);
      }
    } else {
      this.tireSmokeAccumulator = 0;
    }

    let anyTireSmokeUpdated = false;
    let activeTireSmokes = 0;
    for (let i = 0; i < TIRE_SMOKE_COUNT; i++) {
      const ts = this.tireSmokes[i];
      if (!ts.active) continue;
      anyTireSmokeUpdated = true;

      ts.life += dt;
      if (ts.life >= ts.maxLife) {
        ts.active = false;
        this.hideInstance(this.tireSmokeMesh, i);
        continue;
      }

      activeTireSmokes++;
      const t = ts.life / ts.maxLife;
      ts.px += ts.vx * dt;
      ts.py += ts.vy * dt;
      ts.pz += ts.vz * dt;
      ts.rotX += ts.spin * dt;
      ts.rotY += ts.spin * 0.7 * dt;

      const fadeOut = t > 0.55 ? 1 - (t - 0.55) / 0.45 : 1;
      const sc =
        THREE.MathUtils.lerp(ts.startScale, ts.endScale, Math.pow(t, 0.6)) *
        fadeOut;
      _dummy.position.set(ts.px, ts.py, ts.pz);
      _dummy.rotation.set(ts.rotX, ts.rotY, 0);
      _dummy.scale.set(sc * 1.15, sc * 0.78, sc * 1.25);
      _dummy.updateMatrix();
      this.tireSmokeMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.tireSmokeMesh.visible = activeTireSmokes > 0;
    if (anyTireSmokeUpdated) {
      this.tireSmokeMesh.instanceMatrix.needsUpdate = true;
    }

    // 5. Advance explosion fireballs
    let anyFireUpdated = false;
    let activeFireballs = 0;
    for (let i = 0; i < FIREBALL_COUNT; i++) {
      const fb = this.fireballs[i];
      if (!fb.active) continue;
      anyFireUpdated = true;

      fb.life += dt;
      if (fb.life >= fb.maxLife) {
        fb.active = false;
        this.hideInstance(this.fireballMesh, i);
        continue;
      }

      activeFireballs++;
      const t = fb.life / fb.maxLife;
      fb.vx *= Math.max(0, 1 - 2.6 * dt);
      fb.vz *= Math.max(0, 1 - 2.6 * dt);
      fb.vy += 3.2 * dt;
      fb.px += fb.vx * dt;
      fb.py += fb.vy * dt;
      fb.pz += fb.vz * dt;
      fb.rotX += fb.spin * dt;
      fb.rotY += fb.spin * 0.7 * dt;

      const growth = Math.sin(Math.min(1, t * 1.35) * Math.PI * 0.5);
      const shrink = t > 0.55 ? 1 - (t - 0.55) / 0.45 : 1;
      const sc =
        THREE.MathUtils.lerp(fb.startScale, fb.endScale, growth) * shrink;

      _dummy.position.set(fb.px, fb.py, fb.pz);
      _dummy.rotation.set(fb.rotX, fb.rotY, 0);
      _dummy.scale.set(sc, sc * 1.08, sc);
      _dummy.updateMatrix();
      this.fireballMesh.setMatrixAt(i, _dummy.matrix);

      if (t < 0.35) {
        _tmpColor.copy(_fireHot).lerp(_fireMid, t / 0.35);
      } else {
        _tmpColor.copy(_fireMid).lerp(_fireEmber, (t - 0.35) / 0.65);
      }
      this.fireballMesh.setColorAt(i, _tmpColor);
    }
    this.fireballMesh.visible = activeFireballs > 0;
    if (anyFireUpdated) {
      this.fireballMesh.instanceMatrix.needsUpdate = true;
      if (this.fireballMesh.instanceColor) {
        this.fireballMesh.instanceColor.needsUpdate = true;
      }
    }

    // 6. Advance billowing dark smoke plumes
    let anySmokeUpdated = false;
    let activeSmokes = 0;
    for (let i = 0; i < SMOKE_COUNT; i++) {
      const sm = this.smokes[i];
      if (!sm.active) continue;
      anySmokeUpdated = true;

      sm.life += dt;
      if (sm.life < 0) {
        this.hideInstance(this.smokeMesh, i);
        activeSmokes++;
        continue;
      }
      if (sm.life >= sm.maxLife) {
        sm.active = false;
        this.hideInstance(this.smokeMesh, i);
        continue;
      }

      activeSmokes++;
      const t = sm.life / sm.maxLife;
      sm.vx *= Math.max(0, 1 - 1.8 * dt);
      sm.vz *= Math.max(0, 1 - 1.8 * dt);
      sm.vy = Math.max(1.2, sm.vy - 1.6 * dt);
      sm.px += sm.vx * dt;
      sm.py += sm.vy * dt;
      sm.pz += sm.vz * dt;
      sm.rotX += sm.spin * dt;
      sm.rotY += sm.spin * 0.8 * dt;

      const fadeOut = t > 0.65 ? 1 - (t - 0.65) / 0.35 : 1;
      const sc =
        THREE.MathUtils.lerp(sm.startScale, sm.endScale, Math.pow(t, 0.55)) *
        fadeOut;

      _dummy.position.set(sm.px, sm.py, sm.pz);
      _dummy.rotation.set(sm.rotX, sm.rotY, 0);
      _dummy.scale.set(sc, sc * 0.92, sc);
      _dummy.updateMatrix();
      this.smokeMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.smokeMesh.visible = activeSmokes > 0;
    if (anySmokeUpdated) {
      this.smokeMesh.instanceMatrix.needsUpdate = true;
    }

    // 7. Advance flying debris chunks with gravity & road bounces
    let anyDebrisUpdated = false;
    let activeDebris = 0;
    for (let i = 0; i < DEBRIS_COUNT; i++) {
      const d = this.debris[i];
      if (!d.active) continue;
      anyDebrisUpdated = true;

      d.life += dt;
      if (d.life >= d.maxLife) {
        d.active = false;
        this.hideInstance(this.debrisMesh, i);
        continue;
      }

      activeDebris++;
      d.vy -= 18.5 * dt;
      d.px += d.vx * dt;
      d.py += d.vy * dt;
      d.pz += d.vz * dt;
      if (d.py < 0.08) {
        d.py = 0.08;
        d.vy = Math.abs(d.vy) * 0.42;
        d.vx *= 0.72;
        d.vz *= 0.72;
      }
      d.rx += d.vrx * dt;
      d.ry += d.vry * dt;
      d.rz += d.vrz * dt;

      const fade = d.life > d.maxLife * 0.7 ? 1 - (d.life - d.maxLife * 0.7) / (d.maxLife * 0.3) : 1;
      _dummy.position.set(d.px, d.py, d.pz);
      _dummy.rotation.set(d.rx, d.ry, d.rz);
      _dummy.scale.set(d.scaleX * fade, d.scaleY * fade, d.scaleZ * fade);
      _dummy.updateMatrix();
      this.debrisMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.debrisMesh.visible = activeDebris > 0;
    if (anyDebrisUpdated) {
      this.debrisMesh.instanceMatrix.needsUpdate = true;
    }

    // 8. Advance shockwave ring
    if (this.blastRingActive) {
      this.blastRingLife += dt;
      if (this.blastRingLife >= this.blastRingMaxLife) {
        this.blastRingActive = false;
        this.blastRingMesh.visible = false;
      } else {
        const t = this.blastRingLife / this.blastRingMaxLife;
        const radius = THREE.MathUtils.lerp(0.8, 12.5, Math.pow(t, 0.55));
        this.blastRingMesh.scale.set(radius, 1, radius);
        this.materials.explosionRing.opacity = (1 - t) * (1 - t) * 0.9;
      }
    }

    // 9. Advance flickering detonation flash light
    if (this.explosionLightLife > 0) {
      this.explosionLightLife += dt;
      if (this.explosionLightLife >= this.explosionLightMaxLife) {
        this.explosionLightLife = 0;
        this.explosionLight.intensity = 0;
      } else {
        const t = this.explosionLightLife / this.explosionLightMaxLife;
        const flicker = 0.8 + Math.random() * 0.4;
        this.explosionLight.intensity = 46.0 * Math.pow(1 - t, 1.8) * flicker;
      }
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

  private spawnTireSmoke(
    playerLateralX: number,
    playerSpeed: number,
    driftYaw: number,
    wheelSideOffset: number,
  ): void {
    for (let i = 0; i < TIRE_SMOKE_COUNT; i++) {
      const ts = this.tireSmokes[i];
      if (ts.active) continue;
      ts.active = true;
      ts.life = 0;
      ts.maxLife = 0.42 + Math.random() * 0.28;
      // Offset behind rear axle accounting for car yaw slip angle
      const rearZ = 1.48;
      const sinY = Math.sin(driftYaw);
      const cosY = Math.cos(driftYaw);
      ts.px =
        playerLateralX +
        wheelSideOffset * cosY +
        rearZ * sinY +
        (Math.random() - 0.5) * 0.16;
      ts.py = 0.2 + Math.random() * 0.12;
      ts.pz =
        rearZ * cosY -
        wheelSideOffset * sinY +
        (Math.random() - 0.5) * 0.16;
      ts.vx = (Math.random() - 0.5) * 1.6 - sinY * 2.2;
      ts.vy = 0.75 + Math.random() * 1.15;
      ts.vz = playerSpeed * 0.42 + 2.5 + Math.random() * 2.0;
      ts.startScale = 0.42;
      ts.endScale = 1.65 + Math.random() * 0.85;
      ts.rotX = Math.random() * Math.PI;
      ts.rotY = Math.random() * Math.PI;
      ts.spin = (Math.random() - 0.5) * 3.0;
      return;
    }
  }

  dispose(): void {
    this.fogGeo.dispose();
    this.snowGeo.dispose();
    this.sparkGeo.dispose();
    this.sparkMesh.dispose();
    this.tireSmokeGeo.dispose();
    this.tireSmokeMat.dispose();
    this.tireSmokeMesh.dispose();
    this.fireballGeo.dispose();
    this.fireballMesh.dispose();
    this.smokeGeo.dispose();
    this.smokeMesh.dispose();
    this.debrisGeo.dispose();
    this.debrisMesh.dispose();
    this.blastRingGeo.dispose();
  }
}
