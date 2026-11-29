import * as THREE from 'three';
import { ROAD } from './constants';
import type { MaterialLibrary } from './materials';
import {
  getRoadAbsX,
  getRoadAbsY,
  getRoadPitch,
  getRoadSlopeX,
} from './roadMath';

const SUBS = ROAD.CHUNK_SUBDIVISIONS;
const POSTS_PER_CHUNK_SIDE = 6;
const CATEYES_PER_CHUNK = 4;
const TREES_PER_CHUNK = 22; // Lush multi-depth alpine spruce forest lining both cliffs
const BOULDERS_PER_CHUNK = 14; // Sculpted alpine granite talus boulders along cliff shoulders
const SNOW_PATCHES_PER_CHUNK = 3; // Random slippery snowdrifts on the asphalt during Snowy Night

interface RoadSnowPatch {
  active: boolean;
  sCenter: number;
  halfLen: number;
  lateralCenter: number;
  halfWidth: number;
  mesh: THREE.Mesh;
}

interface RoadChunk {
  group: THREE.Group;
  chunkIndex: number;
  s0: number;
  s1: number;
  anchorAbsX: number;
  anchorAbsY: number;
  roadGeo: THREE.BufferGeometry;
  leftRailGeo: THREE.BufferGeometry;
  rightRailGeo: THREE.BufferGeometry;
  leftCliffGeo: THREE.BufferGeometry;
  rightCliffGeo: THREE.BufferGeometry;
  postsMesh: THREE.InstancedMesh;
  centerCatEyes: THREE.InstancedMesh;
  laneCatEyes: THREE.InstancedMesh;
  railReflectorsLeft: THREE.InstancedMesh;
  railReflectorsRight: THREE.InstancedMesh;
  pineTrunks: THREE.InstancedMesh;
  pineCanopies: THREE.InstancedMesh;
  boulders: THREE.InstancedMesh;
  snowPatches: RoadSnowPatch[];
  leftCliffHeights: Float32Array;
  rightCliffHeights: Float32Array;
  builtNightFactor: number;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _mountainOut = { h: 0, r: 0, g: 0, b: 0 };
const CLIFF_OFFSETS_X = [0.0, 2.2, 5.4, 10.4, 17.5, 27.0, 39.5, 55.0] as const;
const CLIFF_BASE_HEIGHTS = [-0.28, 0.35, 3.1, 8.8, 16.5, 24.5, 29.0, 19.5] as const;

function hash01(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function createRibbonGeometry(
  cols: number,
  rows: number,
  withVertexColors = false,
): THREE.BufferGeometry {
  const vertexCount = (cols + 1) * (rows + 1);
  const positions = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const indices: number[] = [];

  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const idx = r * (cols + 1) + c;
      uvs[idx * 2] = c / cols;
      uvs[idx * 2 + 1] = r / rows;
    }
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      const b = a + 1;
      const d = (r + 1) * (cols + 1) + c;
      const e = d + 1;
      indices.push(a, b, e);
      indices.push(a, e, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  if (withVertexColors) {
    const colAttr = new THREE.BufferAttribute(new Float32Array(vertexCount * 3), 3);
    colAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('color', colAttr);
  }
  geo.setIndex(indices);
  return geo;
}

/**
 * Builds an ultra-lightweight (~62 triangles total vs ~598 previously — 90% poly reduction!)
 * photorealistic alpine Norway spruce using AAA game-foliage craft:
 * 1. 5-sided open-ended root-flared organic trunk (20 tris)
 * 2. 3 intersecting tapered vertical spruce silhouette cards mapped to Atlas Left Half (12 tris)
 * 3. 5 ascending 6-sided pleated drooping umbrella bough wreaths mapped to Atlas Right Half (30 tris)
 * 4. Smooth outward-pushed conical custom vertex normals (zero harsh card seams!) + baked interior AO
 */
function buildRealisticAlpinePineGeometries(): {
  trunkGeo: THREE.BufferGeometry;
  canopyGeo: THREE.BufferGeometry;
} {
  // 1. Lightweight 5-sided tapered trunk with buttress root flare (open-ended: 20 tris total)
  const trunkHeight = 7.8;
  const trunkGeo = new THREE.CylinderGeometry(0.06, 0.34, trunkHeight, 5, 2, true);
  trunkGeo.translate(0, trunkHeight * 0.5, 0);
  const tPos = trunkGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const y = tPos.getY(i);
    const z = tPos.getZ(i);
    const hNorm = y / trunkHeight;
    const flare = hNorm < 0.08 ? 1.38 : 1.0;
    const swayX = Math.sin(hNorm * Math.PI * 1.2) * 0.09;
    const swayZ = Math.cos(hNorm * Math.PI) * 0.06;
    tPos.setXYZ(i, x * flare + swayX, y, z * flare + swayZ);
  }
  tPos.needsUpdate = true;
  trunkGeo.computeVertexNormals();

  // 2. Clever 42-triangle hybrid conifer canopy (12 tris vertical silhouettes + 30 tris radial tiers)
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const yMin = 1.05;
  const yMax = 10.6;
  const ySpan = yMax - yMin;

  /**
   * Pushes a canopy vertex with smooth outward-conical AAA foliage lighting normal
   * so directional sun wraps naturally around the crown without flat-card shading seams.
   */
  const pushCanopyVertex = (
    x: number,
    y: number,
    z: number,
    u: number,
    v: number,
    ao: number,
    isApex = false,
  ) => {
    positions.push(x, y, z);
    uvs.push(u, v);
    colors.push(ao * 0.9, ao * 1.0, ao * 0.96);

    if (isApex) {
      normals.push(0, 1, 0);
    } else {
      const yNorm = THREE.MathUtils.clamp((y - yMin) / ySpan, 0, 1);
      const ny = 0.65 + yNorm * 0.95;
      const len = Math.hypot(x, ny, z) || 1;
      normals.push(x / len, ny / len, z / len);
    }
  };

  // PART A: 3 intersecting tapered vertical spruce silhouette cross-cards (0°, 60°, 120° -> 12 tris)
  // Mapped strictly inside Atlas Left Half (u: 0.016..0.476, v: 0.015..0.985)
  const cardLevels = [
    { y: 1.05, halfW: 2.95, v: 0.015, ao: 0.72 },
    { y: 5.45, halfW: 2.25, v: 0.47, ao: 0.92 },
    { y: 10.6, halfW: 1.25, v: 0.985, ao: 1.1 },
  ];

  for (let c = 0; c < 3; c++) {
    const ang = (c * Math.PI) / 3 + 0.14;
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);
    const baseIdx = positions.length / 3;

    for (let lv = 0; lv < cardLevels.length; lv++) {
      const { y, halfW, v, ao } = cardLevels[lv];
      pushCanopyVertex(-halfW * cosA, y, -halfW * sinA, 0.016, v, ao);
      pushCanopyVertex(halfW * cosA, y, halfW * sinA, 0.476, v, ao);
    }

    // Lower quad
    indices.push(baseIdx, baseIdx + 1, baseIdx + 3);
    indices.push(baseIdx, baseIdx + 3, baseIdx + 2);
    // Upper quad
    indices.push(baseIdx + 2, baseIdx + 3, baseIdx + 5);
    indices.push(baseIdx + 2, baseIdx + 5, baseIdx + 4);
  }

  // PART B: 5 ascending 6-sided pleated drooping umbrella bough wreaths (30 tris total)
  // Mapped radially inside Atlas Right Half circle: center (u=0.758, v=0.50), rU=0.222, rV=0.444
  const tierSpecs = [
    { yHub: 2.35, radius: 3.05, droop: 0.88, aoHub: 0.48, aoTip: 0.88, yaw: 0.0 },
    { yHub: 3.95, radius: 2.65, droop: 0.76, aoHub: 0.54, aoTip: 0.94, yaw: 0.55 },
    { yHub: 5.5, radius: 2.2, droop: 0.64, aoHub: 0.62, aoTip: 1.0, yaw: 1.18 },
    { yHub: 7.05, radius: 1.7, droop: 0.52, aoHub: 0.72, aoTip: 1.05, yaw: 1.82 },
    { yHub: 8.5, radius: 1.15, droop: 0.36, aoHub: 0.82, aoTip: 1.12, yaw: 2.45 },
  ];

  const sides = 6;
  const uCenter = 0.758;
  const vCenter = 0.5;
  const rU = 0.222;
  const rV = 0.444;

  for (let ti = 0; ti < tierSpecs.length; ti++) {
    const spec = tierSpecs[ti];
    const hubIdx = positions.length / 3;

    // Raised occluded hub center at trunk
    pushCanopyVertex(0, spec.yHub, 0, uCenter, vCenter, spec.aoHub, ti === tierSpecs.length - 1);

    // 6 outer drooping pleated bough tips (alternating slight vertical ripple breaks geometric symmetry)
    for (let s = 0; s < sides; s++) {
      const theta = spec.yaw + (s / sides) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const radialVar = s % 2 === 0 ? 1.06 : 0.92;
      const r = spec.radius * radialVar;
      const pleatY = (s % 2 === 0 ? -0.14 : 0.12) * spec.droop;
      const yTip = spec.yHub - spec.droop + pleatY;

      const u = uCenter + cosT * rU;
      const v = vCenter + sinT * rV;
      pushCanopyVertex(cosT * r, yTip, sinT * r, u, v, spec.aoTip);
    }

    for (let s = 0; s < sides; s++) {
      const next = (s + 1) % sides;
      indices.push(hubIdx, hubIdx + 1 + next, hubIdx + 1 + s);
    }
  }

  const canopyGeo = new THREE.BufferGeometry();
  canopyGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3),
  );
  canopyGeo.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(normals, 3),
  );
  canopyGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  canopyGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  canopyGeo.setIndex(indices);

  return { trunkGeo, canopyGeo };
}

/**
 * Builds a lightweight chiseled 20-triangle alpine granite boulder geometry (4x lighter, sharper rock planes).
 */
function buildAlpineBoulderGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1.0, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const noise =
      1.0 +
      Math.sin(x * 3.1 + y * 2.4) * 0.18 +
      Math.cos(z * 2.7 - x * 1.9) * 0.15;
    // Slightly flatten bottom so boulders embed firmly into cliff shoulders
    const yScale = y < 0 ? 0.6 : 0.88;
    pos.setXYZ(i, x * noise * 1.15, y * noise * yScale, z * noise);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Recycled treadmill pool of 12 curved mountain-pass chunks driving a continuous
 * Day & Night cycle: Dry Alpine Day (bare granite/mossy cliffs, dry green pines, dry road)
 * transitioning smoothly into Snowy Winter Night (snow-capped mountains, frosted pines,
 * and random slippery snow patches on the asphalt).
 */
export class RoadTreadmill {
  readonly root = new THREE.Group();
  private readonly chunks: RoadChunk[] = [];
  private readonly sharedGeos: THREE.BufferGeometry[] = [];
  private maxChunkIndex = -1;

  private currentNightFactor = 0;
  private refreshCursor = 0;
  private runSeed = 1;

  constructor(materials: MaterialLibrary, isSoftwareGl: boolean) {
    const postGeo = new THREE.BoxGeometry(0.14, 0.85, 0.14);
    postGeo.translate(0, 0.425, 0);

    const catEyeGeo = new THREE.BoxGeometry(0.14, 0.04, 0.22);
    catEyeGeo.translate(0, 0.02, 0);

    const railRefGeo = new THREE.BoxGeometry(0.06, 0.12, 0.26);

    const snowPatchGeo = new THREE.PlaneGeometry(1, 1);
    snowPatchGeo.rotateX(-Math.PI / 2);

    const { trunkGeo, canopyGeo } = buildRealisticAlpinePineGeometries();
    const boulderGeo = buildAlpineBoulderGeometry();

    this.sharedGeos.push(
      postGeo,
      catEyeGeo,
      railRefGeo,
      snowPatchGeo,
      trunkGeo,
      canopyGeo,
      boulderGeo,
    );

    for (let i = 0; i < ROAD.CHUNK_COUNT; i++) {
      const group = new THREE.Group();

      const roadGeo = createRibbonGeometry(1, SUBS, false);
      const roadMesh = new THREE.Mesh(roadGeo, materials.asphalt);
      roadMesh.receiveShadow = !isSoftwareGl;
      group.add(roadMesh);

      const leftRailGeo = createRibbonGeometry(2, SUBS, false);
      const leftRailMesh = new THREE.Mesh(leftRailGeo, materials.guardrail);
      leftRailMesh.castShadow = !isSoftwareGl;
      leftRailMesh.receiveShadow = !isSoftwareGl;
      group.add(leftRailMesh);

      const rightRailGeo = createRibbonGeometry(2, SUBS, false);
      const rightRailMesh = new THREE.Mesh(rightRailGeo, materials.guardrail);
      rightRailMesh.castShadow = !isSoftwareGl;
      rightRailMesh.receiveShadow = !isSoftwareGl;
      group.add(rightRailMesh);

      const leftCliffGeo = createRibbonGeometry(7, SUBS, true);
      const leftCliffMesh = new THREE.Mesh(leftCliffGeo, materials.cliff);
      leftCliffMesh.receiveShadow = !isSoftwareGl;
      group.add(leftCliffMesh);

      const rightCliffGeo = createRibbonGeometry(7, SUBS, true);
      const rightCliffMesh = new THREE.Mesh(rightCliffGeo, materials.cliff);
      rightCliffMesh.receiveShadow = !isSoftwareGl;
      group.add(rightCliffMesh);

      const postsMesh = new THREE.InstancedMesh(
        postGeo,
        materials.guardrailPost,
        POSTS_PER_CHUNK_SIDE * 2,
      );
      postsMesh.boundingSphere = new THREE.Sphere();
      postsMesh.frustumCulled = true;
      group.add(postsMesh);

      const centerCatEyes = new THREE.InstancedMesh(
        catEyeGeo,
        materials.catEyeAmber,
        CATEYES_PER_CHUNK,
      );
      centerCatEyes.boundingSphere = new THREE.Sphere();
      centerCatEyes.frustumCulled = true;
      group.add(centerCatEyes);

      const laneCatEyes = new THREE.InstancedMesh(
        catEyeGeo,
        materials.catEyeWhite,
        CATEYES_PER_CHUNK * 2,
      );
      laneCatEyes.boundingSphere = new THREE.Sphere();
      laneCatEyes.frustumCulled = true;
      group.add(laneCatEyes);

      const railReflectorsLeft = new THREE.InstancedMesh(
        railRefGeo,
        materials.railReflectorRed,
        POSTS_PER_CHUNK_SIDE,
      );
      railReflectorsLeft.boundingSphere = new THREE.Sphere();
      railReflectorsLeft.frustumCulled = true;
      group.add(railReflectorsLeft);

      const railReflectorsRight = new THREE.InstancedMesh(
        railRefGeo,
        materials.catEyeWhite,
        POSTS_PER_CHUNK_SIDE,
      );
      railReflectorsRight.boundingSphere = new THREE.Sphere();
      railReflectorsRight.frustumCulled = true;
      group.add(railReflectorsRight);

      // Lightweight AAA alpine spruce forest (~62 tris/tree): 2 instanced meshes per chunk
      // Frustum culling enabled with tight chunk bounding spheres so off-screen & out-of-shadow chunks cull cleanly!
      const pineTrunks = new THREE.InstancedMesh(
        trunkGeo,
        materials.pineTrunk,
        TREES_PER_CHUNK,
      );
      pineTrunks.boundingSphere = new THREE.Sphere();
      pineTrunks.frustumCulled = true;
      pineTrunks.castShadow = !isSoftwareGl;

      const pineCanopies = new THREE.InstancedMesh(
        canopyGeo,
        materials.pineFoliage,
        TREES_PER_CHUNK,
      );
      pineCanopies.boundingSphere = new THREE.Sphere();
      pineCanopies.frustumCulled = true;
      pineCanopies.castShadow = !isSoftwareGl;
      pineCanopies.receiveShadow = !isSoftwareGl;

      const boulders = new THREE.InstancedMesh(
        boulderGeo,
        materials.boulderRock,
        BOULDERS_PER_CHUNK,
      );
      boulders.boundingSphere = new THREE.Sphere();
      boulders.frustumCulled = true;
      boulders.castShadow = !isSoftwareGl;
      boulders.receiveShadow = !isSoftwareGl;

      group.add(pineTrunks, pineCanopies, boulders);

      // Pooled organic road snow patches (visible & active ONLY during Snowy Night)
      const snowPatches: RoadSnowPatch[] = [];
      for (let sp = 0; sp < SNOW_PATCHES_PER_CHUNK; sp++) {
        const patchMesh = new THREE.Mesh(snowPatchGeo, materials.roadSnowPatch);
        patchMesh.visible = false;
        patchMesh.receiveShadow = !isSoftwareGl;
        group.add(patchMesh);
        snowPatches.push({
          active: false,
          sCenter: 0,
          halfLen: 5,
          lateralCenter: 0,
          halfWidth: 2,
          mesh: patchMesh,
        });
      }

      const cliffVertexCount = (SUBS + 1) * 8;
      const chunk: RoadChunk = {
        group,
        chunkIndex: 0,
        s0: 0,
        s1: ROAD.CHUNK_LENGTH,
        anchorAbsX: 0,
        anchorAbsY: 0,
        roadGeo,
        leftRailGeo,
        rightRailGeo,
        leftCliffGeo,
        rightCliffGeo,
        postsMesh,
        centerCatEyes,
        laneCatEyes,
        railReflectorsLeft,
        railReflectorsRight,
        pineTrunks,
        pineCanopies,
        boulders,
        snowPatches,
        leftCliffHeights: new Float32Array(cliffVertexCount),
        rightCliffHeights: new Float32Array(cliffVertexCount),
        builtNightFactor: 0,
      };

      this.chunks.push(chunk);
      this.root.add(group);
    }

    this.reset(0, false);
  }

  /**
   * Syncs the terrain snow coverage (mountains, frosted pines, and slippery road snow patches)
   * with the GameEngine's time-based Day (4 min) / Night (2 min) cycle.
   */
  setNightFactor(nightFactor: number): void {
    this.currentNightFactor = THREE.MathUtils.clamp(nightFactor, 0, 1);
  }

  getNightFactorAt(_s: number): number {
    return this.currentNightFactor;
  }

  getSnowIntensityAt(_s: number): number {
    return this.currentNightFactor;
  }

  /**
   * Checks whether the player vehicle's tires are currently over a random road snow patch.
   * Returns a smooth [0..1] slip intensity (0 = clear tarmac, 1 = deep center of snow patch).
   */
  getRoadSnowSlipAt(playerDistance: number, lateralOffset: number): number {
    let maxSlip = 0;
    for (let i = 0; i < this.chunks.length; i++) {
      const chunk = this.chunks[i];
      if (playerDistance < chunk.s0 - 6 || playerDistance > chunk.s1 + 6) {
        continue;
      }
      for (let p = 0; p < chunk.snowPatches.length; p++) {
        const patch = chunk.snowPatches[p];
        if (!patch.active) continue;
        const ds = Math.abs(playerDistance - patch.sCenter) / patch.halfLen;
        const du = Math.abs(lateralOffset - patch.lateralCenter) / patch.halfWidth;
        const distSq = ds * ds + du * du;
        if (distSq < 1.0) {
          const slip = Math.pow(1.0 - Math.sqrt(distSq), 0.6);
          if (slip > maxSlip) maxSlip = slip;
        }
      }
    }
    return maxSlip;
  }

  reset(playerDistance: number, _enableDayNightCycle = true): void {
    this.currentNightFactor = 0;
    this.refreshCursor = 0;
    this.runSeed = Math.floor(Math.random() * 100000) + 1;

    const startIndex = Math.floor(playerDistance / ROAD.CHUNK_LENGTH) - 1;
    this.maxChunkIndex = startIndex - 1;
    for (let i = 0; i < this.chunks.length; i++) {
      this.maxChunkIndex++;
      this.rebuildChunkGeometry(this.chunks[i], this.maxChunkIndex);
    }
    this.update(playerDistance);
  }

  update(playerDistance: number): void {
    const anchorX = getRoadAbsX(playerDistance);
    const anchorY = getRoadAbsY(playerDistance);

    // Fast color-only refresh (up to 2 chunks/frame) during 18s sunset/sunrise transitions:
    // skips road/rail/cliff geometry & normal rebuilds completely for zero-stutter transitions!
    let refreshedThisFrame = 0;
    for (let k = 0; k < this.chunks.length && refreshedThisFrame < 2; k++) {
      const idx = (this.refreshCursor + k) % this.chunks.length;
      const c = this.chunks[idx];
      if (Math.abs(c.builtNightFactor - this.currentNightFactor) > 0.035) {
        this.refreshChunkNightColors(c);
        refreshedThisFrame++;
      }
    }
    this.refreshCursor = (this.refreshCursor + 2) % this.chunks.length;

    for (let i = 0; i < this.chunks.length; i++) {
      const chunk = this.chunks[i];
      const trailingZ = playerDistance - chunk.s1;
      if (trailingZ > ROAD.RECYCLE_BEHIND_Z) {
        this.maxChunkIndex++;
        this.rebuildChunkGeometry(chunk, this.maxChunkIndex);
      }

      chunk.group.position.set(
        chunk.anchorAbsX - anchorX,
        chunk.anchorAbsY - anchorY,
        playerDistance - chunk.s0,
      );
    }
  }

  private computeMountainColor(
    globalRow: number,
    colIdx: number,
    sideSeed: number,
    h: number,
    zoneSnowIntensity: number,
  ): void {
    const mossMask =
      THREE.MathUtils.smoothstep(9.0, 0.5, h) *
      (0.55 + 0.45 * Math.sin(globalRow * 0.24 + sideSeed * 3.0));
    const warmRock =
      0.5 + 0.5 * Math.sin(globalRow * 0.19 + colIdx * 1.3 + sideSeed * 2.0);
    const aoDepth = 0.78 + Math.min(0.32, Math.max(0, h / 32) * 0.34);

    let r = (0.56 + warmRock * 0.18) * aoDepth;
    let g = (0.52 + warmRock * 0.14) * aoDepth;
    let b = (0.46 + warmRock * 0.06) * aoDepth;

    r = THREE.MathUtils.lerp(r, 0.34 * aoDepth, mossMask * 0.72);
    g = THREE.MathUtils.lerp(g, 0.48 * aoDepth, mossMask * 0.72);
    b = THREE.MathUtils.lerp(b, 0.26 * aoDepth, mossMask * 0.72);

    if (zoneSnowIntensity > 0.01) {
      const altCover = THREE.MathUtils.smoothstep(h, 1.8, 15.0);
      const rockOutcropBreakup = THREE.MathUtils.smoothstep(
        Math.sin(globalRow * 0.46 + colIdx * 2.1 + sideSeed * 3.7),
        -0.55,
        0.35,
      );
      r = THREE.MathUtils.lerp(r, r * 0.65, zoneSnowIntensity);
      g = THREE.MathUtils.lerp(g, g * 0.72, zoneSnowIntensity);
      b = THREE.MathUtils.lerp(b, b * 0.96, zoneSnowIntensity);

      const snowWeight =
        zoneSnowIntensity *
        THREE.MathUtils.clamp(
          0.26 + altCover * 0.74 * (0.5 + 0.5 * rockOutcropBreakup),
          0,
          0.97,
        );
      r = THREE.MathUtils.lerp(r, 1.48, snowWeight);
      g = THREE.MathUtils.lerp(g, 1.56, snowWeight);
      b = THREE.MathUtils.lerp(b, 1.72, snowWeight);
    }

    _mountainOut.h = h;
    _mountainOut.r = r;
    _mountainOut.g = g;
    _mountainOut.b = b;
  }

  private sampleMountainProfile(
    globalRow: number,
    colIdx: number,
    sideSeed: number,
    zoneSnowIntensity: number,
  ): void {
    const macroRidge =
      Math.sin(globalRow * 0.085 + sideSeed * 1.7) * 0.55 +
      Math.cos(globalRow * 0.042 - sideSeed * 2.3) * 0.45;
    const crag =
      Math.sin(globalRow * 0.34 + colIdx * 1.85 + sideSeed * 3.1) * 1.85 +
      Math.cos(globalRow * 0.78 + colIdx * 0.95 + sideSeed * 1.4) * 1.05 +
      Math.sin(globalRow * 1.45 - colIdx * 2.1 + sideSeed) * 0.55;

    let h: number;
    if (colIdx === 0) {
      h = -0.28;
    } else if (colIdx === 1) {
      h = 0.28 + Math.abs(crag) * 0.18;
    } else {
      const ridgeScale = 0.72 + (macroRidge * 0.5 + 0.5) * 0.65;
      const heightAmp = colIdx >= 4 ? 1.55 : 0.85;
      h = Math.max(
        0.4,
        CLIFF_BASE_HEIGHTS[colIdx] * ridgeScale + crag * heightAmp,
      );
    }

    this.computeMountainColor(globalRow, colIdx, sideSeed, h, zoneSnowIntensity);
  }

  /**
   * Lightweight Day/Night transition refresh: updates ONLY cliff vertex colors,
   * pine/boulder tinting, and snow patch visibility without rebuilding positions or normals.
   */
  private refreshChunkNightColors(chunk: RoadChunk): void {
    const chunkIndex = chunk.chunkIndex;
    const night = this.currentNightFactor;
    chunk.builtNightFactor = night;

    const leftCliffCol = chunk.leftCliffGeo.attributes
      .color as THREE.BufferAttribute;
    const rightCliffCol = chunk.rightCliffGeo.attributes
      .color as THREE.BufferAttribute;

    for (let r = 0; r <= SUBS; r++) {
      const globalRowIndex = chunkIndex * SUBS + r;
      for (let c = 0; c <= 7; c++) {
        const lIdx = r * 8 + c;
        this.computeMountainColor(
          globalRowIndex,
          7 - c,
          1.0,
          chunk.leftCliffHeights[lIdx],
          night,
        );
        leftCliffCol.setXYZ(lIdx, _mountainOut.r, _mountainOut.g, _mountainOut.b);

        this.computeMountainColor(
          globalRowIndex,
          c,
          4.7,
          chunk.rightCliffHeights[lIdx],
          night,
        );
        rightCliffCol.setXYZ(lIdx, _mountainOut.r, _mountainOut.g, _mountainOut.b);
      }
    }
    leftCliffCol.needsUpdate = true;
    rightCliffCol.needsUpdate = true;

    for (let ti = 0; ti < TREES_PER_CHUNK; ti++) {
      const seed = chunkIndex * 113 + ti * 17.3;
      const tint = 0.72 + hash01(seed + 7.4) * 0.4;
      const warmShift = 0.92 + hash01(seed + 8.8) * 0.18;
      const dayR = 0.54 * tint * warmShift;
      const dayG = 0.84 * tint;
      const dayB = 0.52 * tint;
      const frost = night * (0.48 + hash01(seed + 9.3) * 0.38);
      _color.setRGB(
        THREE.MathUtils.lerp(dayR, 1.32, frost),
        THREE.MathUtils.lerp(dayG, 1.42, frost),
        THREE.MathUtils.lerp(dayB, 1.56, frost),
      );
      chunk.pineCanopies.setColorAt(ti, _color);
    }
    if (chunk.pineCanopies.instanceColor) {
      chunk.pineCanopies.instanceColor.needsUpdate = true;
    }

    for (let bi = 0; bi < BOULDERS_PER_CHUNK; bi++) {
      const bSeed = chunkIndex * 71 + bi * 29.1;
      const tone = 0.62 + hash01(bSeed + 6.8) * 0.28;
      const dayR = tone * 1.02;
      const dayG = tone * 0.98;
      const dayB = tone * 0.92;
      const frost = night * (0.45 + hash01(bSeed + 7.5) * 0.45);
      _color.setRGB(
        THREE.MathUtils.lerp(dayR, 1.38, frost),
        THREE.MathUtils.lerp(dayG, 1.46, frost),
        THREE.MathUtils.lerp(dayB, 1.62, frost),
      );
      chunk.boulders.setColorAt(bi, _color);
    }
    if (chunk.boulders.instanceColor) {
      chunk.boulders.instanceColor.needsUpdate = true;
    }

    this.updateChunkSnowPatches(chunk, chunkIndex, night);
  }

  private updateChunkSnowPatches(
    chunk: RoadChunk,
    chunkIndex: number,
    chunkMidSnow: number,
  ): void {
    const halfW = ROAD.HALF_WIDTH;
    for (let sp = 0; sp < chunk.snowPatches.length; sp++) {
      const patch = chunk.snowPatches[sp];
      const pSeed = this.runSeed * 31 + chunkIndex * 53 + sp * 19.7;
      const spawnChance = chunkMidSnow > 0.2 ? 0.38 + chunkMidSnow * 0.48 : 0;
      const shouldSpawn = chunkMidSnow > 0.2 && hash01(pSeed) < spawnChance;

      if (!shouldSpawn) {
        patch.active = false;
        patch.mesh.visible = false;
        continue;
      }

      const t =
        (sp + 0.18 + hash01(pSeed + 1.1) * 0.64) / SNOW_PATCHES_PER_CHUNK;
      const s = chunk.s0 + t * ROAD.CHUNK_LENGTH;
      const patchWidth = 3.6 + hash01(pSeed + 2.3) * 2.8;
      const patchLen = 7.5 + hash01(pSeed + 3.7) * 6.5;
      const maxLat = halfW - patchWidth * 0.48 - 0.35;
      const latCenter = (hash01(pSeed + 4.9) * 2 - 1) * maxLat;

      const cx = getRoadAbsX(s) - chunk.anchorAbsX;
      const cy = getRoadAbsY(s) - chunk.anchorAbsY;
      const lz = -t * ROAD.CHUNK_LENGTH;
      const yaw = -Math.atan(getRoadSlopeX(s));
      const pitch = getRoadPitch(s);

      patch.active = true;
      patch.sCenter = s;
      patch.halfLen = patchLen * 0.46;
      patch.lateralCenter = latCenter;
      patch.halfWidth = patchWidth * 0.44;

      patch.mesh.visible = true;
      patch.mesh.position.set(cx + latCenter, cy + 0.042, lz);
      patch.mesh.rotation.set(pitch, yaw, 0);
      patch.mesh.scale.set(patchWidth, 1, patchLen);
    }
  }

  private rebuildChunkGeometry(chunk: RoadChunk, chunkIndex: number): void {
    chunk.chunkIndex = chunkIndex;
    const night = this.currentNightFactor;
    chunk.builtNightFactor = night;
    chunk.s0 = chunkIndex * ROAD.CHUNK_LENGTH;
    chunk.s1 = chunk.s0 + ROAD.CHUNK_LENGTH;
    chunk.anchorAbsX = getRoadAbsX(chunk.s0);
    chunk.anchorAbsY = getRoadAbsY(chunk.s0);

    const roadPos = chunk.roadGeo.attributes.position as THREE.BufferAttribute;
    const leftRailPos = chunk.leftRailGeo.attributes
      .position as THREE.BufferAttribute;
    const rightRailPos = chunk.rightRailGeo.attributes
      .position as THREE.BufferAttribute;
    const leftCliffPos = chunk.leftCliffGeo.attributes
      .position as THREE.BufferAttribute;
    const leftCliffCol = chunk.leftCliffGeo.attributes
      .color as THREE.BufferAttribute;
    const rightCliffPos = chunk.rightCliffGeo.attributes
      .position as THREE.BufferAttribute;
    const rightCliffCol = chunk.rightCliffGeo.attributes
      .color as THREE.BufferAttribute;

    const halfW = ROAD.HALF_WIDTH;
    const railX = ROAD.RAIL_OFFSET_X;

    let minRoadX = Infinity;
    let maxRoadX = -Infinity;
    let minRoadY = Infinity;
    let maxRoadY = -Infinity;

    for (let r = 0; r <= SUBS; r++) {
      const t = r / SUBS;
      const s = chunk.s0 + t * ROAD.CHUNK_LENGTH;
      const cx = getRoadAbsX(s) - chunk.anchorAbsX;
      const cy = getRoadAbsY(s) - chunk.anchorAbsY;
      const lz = -t * ROAD.CHUNK_LENGTH;

      if (cx < minRoadX) minRoadX = cx;
      if (cx > maxRoadX) maxRoadX = cx;
      if (cy < minRoadY) minRoadY = cy;
      if (cy > maxRoadY) maxRoadY = cy;

      const roadIdx = r * 2;
      roadPos.setXYZ(roadIdx, cx - halfW, cy, lz);
      roadPos.setXYZ(roadIdx + 1, cx + halfW, cy, lz);

      const railIdx = r * 3;
      leftRailPos.setXYZ(railIdx, cx - railX - 0.12, cy + 0.86, lz);
      leftRailPos.setXYZ(railIdx + 1, cx - railX + 0.08, cy + 0.86, lz);
      leftRailPos.setXYZ(railIdx + 2, cx - railX + 0.08, cy + 0.48, lz);

      rightRailPos.setXYZ(railIdx, cx + railX - 0.08, cy + 0.48, lz);
      rightRailPos.setXYZ(railIdx + 1, cx + railX - 0.08, cy + 0.86, lz);
      rightRailPos.setXYZ(railIdx + 2, cx + railX + 0.12, cy + 0.86, lz);

      const globalRowIndex = chunkIndex * SUBS + r;

      for (let c = 0; c <= 7; c++) {
        const leftC = 7 - c;
        const leftDist = CLIFF_OFFSETS_X[leftC];
        this.sampleMountainProfile(globalRowIndex, leftC, 1.0, night);
        const lIdx = r * 8 + c;
        chunk.leftCliffHeights[lIdx] = _mountainOut.h;
        leftCliffPos.setXYZ(lIdx, cx - halfW - leftDist, cy + _mountainOut.h, lz);
        leftCliffCol.setXYZ(lIdx, _mountainOut.r, _mountainOut.g, _mountainOut.b);

        const rightDist = CLIFF_OFFSETS_X[c];
        this.sampleMountainProfile(globalRowIndex, c, 4.7, night);
        const rIdx = r * 8 + c;
        chunk.rightCliffHeights[rIdx] = _mountainOut.h;
        rightCliffPos.setXYZ(
          rIdx,
          cx + halfW + rightDist,
          cy + _mountainOut.h,
          lz,
        );
        rightCliffCol.setXYZ(rIdx, _mountainOut.r, _mountainOut.g, _mountainOut.b);
      }
    }

    roadPos.needsUpdate = true;
    chunk.roadGeo.computeVertexNormals();
    chunk.roadGeo.computeBoundingSphere();

    leftRailPos.needsUpdate = true;
    chunk.leftRailGeo.computeVertexNormals();
    chunk.leftRailGeo.computeBoundingSphere();

    rightRailPos.needsUpdate = true;
    chunk.rightRailGeo.computeVertexNormals();
    chunk.rightRailGeo.computeBoundingSphere();

    leftCliffPos.needsUpdate = true;
    leftCliffCol.needsUpdate = true;
    chunk.leftCliffGeo.computeVertexNormals();
    chunk.leftCliffGeo.computeBoundingSphere();

    rightCliffPos.needsUpdate = true;
    rightCliffCol.needsUpdate = true;
    chunk.rightCliffGeo.computeVertexNormals();
    chunk.rightCliffGeo.computeBoundingSphere();

    // Update tight, safe local bounding spheres on all InstancedMeshes for exact frustum & shadow culling
    const midX = (minRoadX + maxRoadX) * 0.5;
    const midY = (minRoadY + maxRoadY) * 0.5;
    const midZ = -ROAD.CHUNK_LENGTH * 0.5;
    const roadHalfSpanX = (maxRoadX - minRoadX) * 0.5 + railX + 1.2;
    const roadHalfSpanY = (maxRoadY - minRoadY) * 0.5 + 2.0;
    const roadRadius = Math.hypot(
      roadHalfSpanX,
      roadHalfSpanY,
      ROAD.CHUNK_LENGTH * 0.5 + 1.0,
    );

    chunk.postsMesh.boundingSphere!.center.set(midX, midY + 0.5, midZ);
    chunk.postsMesh.boundingSphere!.radius = roadRadius;
    chunk.centerCatEyes.boundingSphere!.center.set(midX, midY, midZ);
    chunk.centerCatEyes.boundingSphere!.radius = roadRadius;
    chunk.laneCatEyes.boundingSphere!.center.set(midX, midY, midZ);
    chunk.laneCatEyes.boundingSphere!.radius = roadRadius;
    chunk.railReflectorsLeft.boundingSphere!.center.set(midX, midY + 0.7, midZ);
    chunk.railReflectorsLeft.boundingSphere!.radius = roadRadius;
    chunk.railReflectorsRight.boundingSphere!.center.set(midX, midY + 0.7, midZ);
    chunk.railReflectorsRight.boundingSphere!.radius = roadRadius;

    const forestRadius = Math.hypot(
      roadHalfSpanX + 16,
      roadHalfSpanY + 14,
      ROAD.CHUNK_LENGTH * 0.5 + 4,
    );
    chunk.pineTrunks.boundingSphere!.center.set(midX, midY + 7.5, midZ);
    chunk.pineTrunks.boundingSphere!.radius = forestRadius;
    chunk.pineCanopies.boundingSphere!.center.set(midX, midY + 8.5, midZ);
    chunk.pineCanopies.boundingSphere!.radius = forestRadius + 3;

    const boulderRadius = Math.hypot(
      roadHalfSpanX + 9,
      roadHalfSpanY + 5,
      ROAD.CHUNK_LENGTH * 0.5 + 3,
    );
    chunk.boulders.boundingSphere!.center.set(midX, midY + 2.5, midZ);
    chunk.boulders.boundingSphere!.radius = boulderRadius;

    // Guardrail posts + retroreflective guardrail tabs
    let postIdx = 0;
    for (let p = 0; p < POSTS_PER_CHUNK_SIDE; p++) {
      const t = (p + 0.5) / POSTS_PER_CHUNK_SIDE;
      const s = chunk.s0 + t * ROAD.CHUNK_LENGTH;
      const cx = getRoadAbsX(s) - chunk.anchorAbsX;
      const cy = getRoadAbsY(s) - chunk.anchorAbsY;
      const lz = -t * ROAD.CHUNK_LENGTH;
      const yaw = -Math.atan(getRoadSlopeX(s));

      for (const side of [-1, 1]) {
        _dummy.position.set(cx + side * (railX + 0.08), cy - 0.05, lz);
        _dummy.rotation.set(0, yaw, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        chunk.postsMesh.setMatrixAt(postIdx++, _dummy.matrix);
      }

      _dummy.position.set(cx - railX + 0.11, cy + 0.72, lz);
      _dummy.rotation.set(0, yaw, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      chunk.railReflectorsLeft.setMatrixAt(p, _dummy.matrix);

      _dummy.position.set(cx + railX - 0.11, cy + 0.72, lz);
      _dummy.rotation.set(0, yaw, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      chunk.railReflectorsRight.setMatrixAt(p, _dummy.matrix);
    }
    chunk.postsMesh.instanceMatrix.needsUpdate = true;
    chunk.railReflectorsLeft.instanceMatrix.needsUpdate = true;
    chunk.railReflectorsRight.instanceMatrix.needsUpdate = true;

    // Embedded road cat-eye studs
    let laneEyeIdx = 0;
    for (let e = 0; e < CATEYES_PER_CHUNK; e++) {
      const t = (e + 0.5) / CATEYES_PER_CHUNK;
      const s = chunk.s0 + t * ROAD.CHUNK_LENGTH;
      const cx = getRoadAbsX(s) - chunk.anchorAbsX;
      const cy = getRoadAbsY(s) - chunk.anchorAbsY;
      const lz = -t * ROAD.CHUNK_LENGTH;
      const yaw = -Math.atan(getRoadSlopeX(s));

      _dummy.position.set(cx, cy + 0.015, lz);
      _dummy.rotation.set(0, yaw, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      chunk.centerCatEyes.setMatrixAt(e, _dummy.matrix);

      for (const laneDiv of [-3.5, 3.5]) {
        _dummy.position.set(cx + laneDiv, cy + 0.015, lz);
        _dummy.rotation.set(0, yaw, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        chunk.laneCatEyes.setMatrixAt(laneEyeIdx++, _dummy.matrix);
      }
    }
    chunk.centerCatEyes.instanceMatrix.needsUpdate = true;
    chunk.laneCatEyes.instanceMatrix.needsUpdate = true;

    // Multi-layered realistic alpine spruce forest (shoulder pines + elevated ridge pines)
    for (let ti = 0; ti < TREES_PER_CHUNK; ti++) {
      const seed = chunkIndex * 113 + ti * 17.3;
      const side = ti % 2 === 0 ? -1 : 1;
      const t =
        (Math.floor(ti / 2) + hash01(seed) * 0.9) / (TREES_PER_CHUNK / 2);
      const s = chunk.s0 + t * ROAD.CHUNK_LENGTH;
      const cx = getRoadAbsX(s) - chunk.anchorAbsX;
      const cy = getRoadAbsY(s) - chunk.anchorAbsY;
      const lz = -t * ROAD.CHUNK_LENGTH;

      const isUpperRidge = ti % 3 === 0;
      const lateralDist = isUpperRidge
        ? halfW + 6.4 + hash01(seed + 1.3) * 5.6
        : halfW + 2.4 + hash01(seed + 1.3) * 3.8;
      const slopeRise = Math.max(0, (lateralDist - halfW - 1.6) * 0.62);

      const scaleY = 0.78 + hash01(seed + 2.9) * 0.64;
      const scaleXZ = scaleY * (0.85 + hash01(seed + 3.7) * 0.28);
      const rotY = hash01(seed + 4.1) * Math.PI * 2;
      const leanX = (hash01(seed + 5.1) - 0.5) * 0.07;
      const leanZ = (hash01(seed + 5.7) - 0.5) * 0.08;

      _dummy.position.set(cx + side * lateralDist, cy + slopeRise - 0.5, lz);
      _dummy.rotation.set(leanX, rotY, leanZ);
      _dummy.scale.set(scaleXZ, scaleY, scaleXZ);
      _dummy.updateMatrix();

      chunk.pineTrunks.setMatrixAt(ti, _dummy.matrix);
      chunk.pineCanopies.setMatrixAt(ti, _dummy.matrix);

      const tint = 0.72 + hash01(seed + 7.4) * 0.4;
      const warmShift = 0.92 + hash01(seed + 8.8) * 0.18;
      const dayR = 0.54 * tint * warmShift;
      const dayG = 0.84 * tint;
      const dayB = 0.52 * tint;
      const frost = night * (0.48 + hash01(seed + 9.3) * 0.38);
      _color.setRGB(
        THREE.MathUtils.lerp(dayR, 1.32, frost),
        THREE.MathUtils.lerp(dayG, 1.42, frost),
        THREE.MathUtils.lerp(dayB, 1.56, frost),
      );
      chunk.pineCanopies.setColorAt(ti, _color);
    }

    chunk.pineTrunks.instanceMatrix.needsUpdate = true;
    chunk.pineCanopies.instanceMatrix.needsUpdate = true;
    if (chunk.pineCanopies.instanceColor) {
      chunk.pineCanopies.instanceColor.needsUpdate = true;
    }

    // Sculpted alpine granite boulders & talus outcrops along cliff shoulders
    for (let bi = 0; bi < BOULDERS_PER_CHUNK; bi++) {
      const bSeed = chunkIndex * 71 + bi * 29.1;
      const side = bi % 2 === 0 ? -1 : 1;
      const t = (bi + hash01(bSeed) * 0.85) / BOULDERS_PER_CHUNK;
      const s = chunk.s0 + t * ROAD.CHUNK_LENGTH;
      const cx = getRoadAbsX(s) - chunk.anchorAbsX;
      const cy = getRoadAbsY(s) - chunk.anchorAbsY;
      const lz = -t * ROAD.CHUNK_LENGTH;

      const lateralDist = halfW + 1.85 + hash01(bSeed + 1.4) * 5.2;
      const slopeRise = Math.max(0, (lateralDist - halfW - 1.5) * 0.56);
      const sx = 0.55 + hash01(bSeed + 2.3) * 1.15;
      const sy = 0.42 + hash01(bSeed + 3.1) * 0.88;
      const sz = 0.58 + hash01(bSeed + 3.9) * 1.1;

      _dummy.position.set(cx + side * lateralDist, cy + slopeRise - 0.12, lz);
      _dummy.rotation.set(
        hash01(bSeed + 4.3) * Math.PI,
        hash01(bSeed + 4.9) * Math.PI * 2,
        hash01(bSeed + 5.7) * Math.PI,
      );
      _dummy.scale.set(sx, sy, sz);
      _dummy.updateMatrix();
      chunk.boulders.setMatrixAt(bi, _dummy.matrix);

      const tone = 0.62 + hash01(bSeed + 6.8) * 0.28;
      const dayR = tone * 1.02;
      const dayG = tone * 0.98;
      const dayB = tone * 0.92;
      const frost = night * (0.45 + hash01(bSeed + 7.5) * 0.45);
      _color.setRGB(
        THREE.MathUtils.lerp(dayR, 1.38, frost),
        THREE.MathUtils.lerp(dayG, 1.46, frost),
        THREE.MathUtils.lerp(dayB, 1.62, frost),
      );
      chunk.boulders.setColorAt(bi, _color);
    }
    chunk.boulders.instanceMatrix.needsUpdate = true;
    if (chunk.boulders.instanceColor) {
      chunk.boulders.instanceColor.needsUpdate = true;
    }

    this.updateChunkSnowPatches(chunk, chunkIndex, night);
  }

  dispose(): void {
    for (const chunk of this.chunks) {
      chunk.roadGeo.dispose();
      chunk.leftRailGeo.dispose();
      chunk.rightRailGeo.dispose();
      chunk.leftCliffGeo.dispose();
      chunk.rightCliffGeo.dispose();
      chunk.postsMesh.dispose();
      chunk.centerCatEyes.dispose();
      chunk.laneCatEyes.dispose();
      chunk.railReflectorsLeft.dispose();
      chunk.railReflectorsRight.dispose();
      chunk.pineTrunks.dispose();
      chunk.pineCanopies.dispose();
      chunk.boulders.dispose();
    }
    for (const geo of this.sharedGeos) {
      geo.dispose();
    }
  }
}
