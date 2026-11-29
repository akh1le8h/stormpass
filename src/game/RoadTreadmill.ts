import * as THREE from 'three';
import { ROAD } from './constants';
import type { MaterialLibrary } from './materials';
import { getRoadAbsX, getRoadAbsY, getRoadSlopeX } from './roadMath';

const SUBS = ROAD.CHUNK_SUBDIVISIONS;
const POSTS_PER_CHUNK_SIDE = 6;
const TREES_PER_CHUNK = 16;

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
  pineTrunks: THREE.InstancedMesh;
  pineBottomCones: THREE.InstancedMesh;
  pineMidCones: THREE.InstancedMesh;
  pineTopCones: THREE.InstancedMesh;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

/** Deterministic pseudo-random helper seeded by chunk index & slot. */
function hash01(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/** Creates an indexed grid BufferGeometry (cols x rows) ready for in-place vertex deformation. */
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
      // Front-facing upward (+Y) when row increases along -Z and col increases along +X
      indices.push(a, b, e);
      indices.push(a, e, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  if (withVertexColors) {
    geo.setAttribute(
      'color',
      new THREE.BufferAttribute(new Float32Array(vertexCount * 3), 3),
    );
  }
  geo.setIndex(indices);
  return geo;
}

/**
 * Manages the recycled treadmill pool of 12 curved mountain-pass chunks:
 * dark wet asphalt ribbon, double-sided steel guardrails with posts,
 * steep low-poly alpine cliff walls, and instanced multi-tiered pine trees.
 */
export class RoadTreadmill {
  readonly root = new THREE.Group();
  private readonly chunks: RoadChunk[] = [];
  private readonly sharedGeos: THREE.BufferGeometry[] = [];
  private maxChunkIndex = -1;

  constructor(materials: MaterialLibrary, isSoftwareGl: boolean) {
    // Shared instanced geometries for guardrail posts and 3-tier composite pines
    const postGeo = new THREE.BoxGeometry(0.14, 0.85, 0.14);
    postGeo.translate(0, 0.425, 0);

    const trunkGeo = new THREE.CylinderGeometry(0.14, 0.28, 2.2, 6);
    trunkGeo.translate(0, 1.1, 0);

    const coneBottomGeo = new THREE.ConeGeometry(1.95, 3.6, 7);
    coneBottomGeo.translate(0, 3.1, 0);

    const coneMidGeo = new THREE.ConeGeometry(1.48, 3.1, 7);
    coneMidGeo.translate(0, 5.05, 0);

    const coneTopGeo = new THREE.ConeGeometry(0.95, 2.5, 7);
    coneTopGeo.translate(0, 6.8, 0);

    this.sharedGeos.push(
      postGeo,
      trunkGeo,
      coneBottomGeo,
      coneMidGeo,
      coneTopGeo,
    );

    for (let i = 0; i < ROAD.CHUNK_COUNT; i++) {
      const group = new THREE.Group();

      // Road asphalt ribbon (1 col across width, SUBS rows along length)
      const roadGeo = createRibbonGeometry(1, SUBS, false);
      const roadMesh = new THREE.Mesh(roadGeo, materials.asphalt);
      roadMesh.receiveShadow = !isSoftwareGl;
      group.add(roadMesh);

      // Left & right steel guardrail W-beams (3 profile points: bottom, front-face, top)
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

      // Steep low-poly rock cliff walls flanking both sides (5 cross-section cols)
      const leftCliffGeo = createRibbonGeometry(5, SUBS, true);
      const leftCliffMesh = new THREE.Mesh(leftCliffGeo, materials.cliff);
      leftCliffMesh.receiveShadow = !isSoftwareGl;
      group.add(leftCliffMesh);

      const rightCliffGeo = createRibbonGeometry(5, SUBS, true);
      const rightCliffMesh = new THREE.Mesh(rightCliffGeo, materials.cliff);
      rightCliffMesh.receiveShadow = !isSoftwareGl;
      group.add(rightCliffMesh);

      // Guardrail vertical support posts
      const postsMesh = new THREE.InstancedMesh(
        postGeo,
        materials.guardrailPost,
        POSTS_PER_CHUNK_SIDE * 2,
      );
      postsMesh.frustumCulled = false;
      group.add(postsMesh);

      // Composite 4-part pine trees (trunk + 3 foliage tiers) via InstancedMesh
      const pineTrunks = new THREE.InstancedMesh(
        trunkGeo,
        materials.pineTrunk,
        TREES_PER_CHUNK,
      );
      pineTrunks.frustumCulled = false;

      const pineBottomCones = new THREE.InstancedMesh(
        coneBottomGeo,
        materials.pineFoliage,
        TREES_PER_CHUNK,
      );
      pineBottomCones.frustumCulled = false;

      const pineMidCones = new THREE.InstancedMesh(
        coneMidGeo,
        materials.pineFoliage,
        TREES_PER_CHUNK,
      );
      pineMidCones.frustumCulled = false;

      const pineTopCones = new THREE.InstancedMesh(
        coneTopGeo,
        materials.pineFoliage,
        TREES_PER_CHUNK,
      );
      pineTopCones.frustumCulled = false;

      group.add(pineTrunks, pineBottomCones, pineMidCones, pineTopCones);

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
        pineTrunks,
        pineBottomCones,
        pineMidCones,
        pineTopCones,
      };

      this.chunks.push(chunk);
      this.root.add(group);
    }

    this.reset(0);
  }

  /**
   * Repositions all 12 chunks cleanly starting 1 chunk behind the player and extending
   * 11 chunks (330m) ahead past the indigo fog horizon.
   */
  reset(playerDistance: number): void {
    const startIndex = Math.floor(playerDistance / ROAD.CHUNK_LENGTH) - 1;
    this.maxChunkIndex = startIndex - 1;
    for (let i = 0; i < this.chunks.length; i++) {
      this.maxChunkIndex++;
      this.rebuildChunkGeometry(this.chunks[i], this.maxChunkIndex);
    }
    this.update(playerDistance);
  }

  /**
   * Advances chunk treadmill world positions relative to playerDistance and recycles
   * chunks that scroll behind the camera to the far horizon.
   */
  update(playerDistance: number): void {
    const anchorX = getRoadAbsX(playerDistance);
    const anchorY = getRoadAbsY(playerDistance);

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

  private rebuildChunkGeometry(chunk: RoadChunk, chunkIndex: number): void {
    chunk.chunkIndex = chunkIndex;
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

    // Cross-section profile offsets for flanking alpine cliffs (shoulder -> rocky rise -> peak -> outer drop)
    const cliffOffsetsX = [0.0, 2.8, 7.2, 14.5, 24.0, 36.0];

    for (let r = 0; r <= SUBS; r++) {
      const t = r / SUBS;
      const s = chunk.s0 + t * ROAD.CHUNK_LENGTH;
      const cx = getRoadAbsX(s) - chunk.anchorAbsX;
      const cy = getRoadAbsY(s) - chunk.anchorAbsY;
      const lz = -t * ROAD.CHUNK_LENGTH;

      // 1. Road ribbon vertices (2 cols: left edge, right edge)
      const roadIdx = r * 2;
      roadPos.setXYZ(roadIdx, cx - halfW, cy, lz);
      roadPos.setXYZ(roadIdx + 1, cx + halfW, cy, lz);

      // 2. Left & right steel guardrail beam ribbons (3 profile verts per row)
      const railIdx = r * 3;
      // Left rail (inner face faces +X toward road)
      leftRailPos.setXYZ(railIdx, cx - railX - 0.12, cy + 0.86, lz);
      leftRailPos.setXYZ(railIdx + 1, cx - railX + 0.08, cy + 0.86, lz);
      leftRailPos.setXYZ(railIdx + 2, cx - railX + 0.08, cy + 0.48, lz);

      // Right rail (inner face faces -X toward road)
      rightRailPos.setXYZ(railIdx, cx + railX - 0.08, cy + 0.48, lz);
      rightRailPos.setXYZ(railIdx + 1, cx + railX - 0.08, cy + 0.86, lz);
      rightRailPos.setXYZ(railIdx + 2, cx + railX + 0.12, cy + 0.86, lz);

      // 3. Steep jagged alpine cliff walls (world-space deterministic ridge height based on `s` so seams match!)
      const globalRowIndex = chunkIndex * SUBS + r;

      for (let c = 0; c <= 5; c++) {
        const distFromRoad = cliffOffsetsX[c];

        // Left cliff (goes from outer far left c=0 to road shoulder c=5 so triangle winding faces upward/inward)
        const leftC = 5 - c;
        const leftDist = cliffOffsetsX[leftC];
        const leftNoise =
          Math.sin(globalRowIndex * 0.65 + leftC * 1.9) * 1.9 +
          Math.cos(globalRowIndex * 1.35 + leftC * 0.8) * 1.2;
        const leftH =
          leftC === 0
            ? -0.25
            : leftC === 1
              ? 0.25 + Math.abs(leftNoise) * 0.25
              : leftC === 2
                ? 4.2 + Math.abs(leftNoise) * 1.4
                : leftC === 3
                  ? 13.5 + leftNoise * 2.2
                  : leftC === 4
                    ? 22.0 + leftNoise * 3.1
                    : 16.0;

        const lIdx = r * 6 + c;
        leftCliffPos.setXYZ(
          lIdx,
          cx - halfW - leftDist,
          cy + leftH,
          lz,
        );
        // Subtle alpine slate-blue rock vertex shading (lighter frosted crags higher up)
        const lShade = 0.72 + Math.min(0.45, Math.max(0, leftH / 26)) * 0.65;
        leftCliffCol.setXYZ(lIdx, 0.58 * lShade, 0.67 * lShade, 0.86 * lShade);

        // Right cliff (goes from road shoulder c=0 outward to far right c=5)
        const rightNoise =
          Math.sin(globalRowIndex * 0.72 + c * 2.1 + 4.0) * 2.0 +
          Math.cos(globalRowIndex * 1.28 + c * 1.1 + 2.2) * 1.25;
        const rightH =
          c === 0
            ? -0.25
            : c === 1
              ? 0.3 + Math.abs(rightNoise) * 0.28
              : c === 2
                ? 4.6 + Math.abs(rightNoise) * 1.5
                : c === 3
                  ? 14.5 + rightNoise * 2.3
                  : c === 4
                    ? 23.5 + rightNoise * 3.2
                    : 16.5;

        const rIdx = r * 6 + c;
        rightCliffPos.setXYZ(
          rIdx,
          cx + halfW + distFromRoad,
          cy + rightH,
          lz,
        );
        const rShade = 0.72 + Math.min(0.45, Math.max(0, rightH / 26)) * 0.65;
        rightCliffCol.setXYZ(rIdx, 0.58 * rShade, 0.67 * rShade, 0.86 * rShade);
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

    // 4. Guardrail posts along left and right edges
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
    }
    chunk.postsMesh.instanceMatrix.needsUpdate = true;

    // 5. Flanking alpine pine trees (composite 4-part instanced meshes, grounded on shoulder slopes)
    for (let ti = 0; ti < TREES_PER_CHUNK; ti++) {
      const seed = chunkIndex * 97 + ti * 13.7;
      const side = ti % 2 === 0 ? -1 : 1;
      const t = (Math.floor(ti / 2) + hash01(seed) * 0.85) / (TREES_PER_CHUNK / 2);
      const s = chunk.s0 + t * ROAD.CHUNK_LENGTH;
      const cx = getRoadAbsX(s) - chunk.anchorAbsX;
      const cy = getRoadAbsY(s) - chunk.anchorAbsY;
      const lz = -t * ROAD.CHUNK_LENGTH;

      const lateralDist = halfW + 2.4 + hash01(seed + 1.3) * 5.8;
      // Approximate cliff slope height at lateralDist so every trunk base embeds cleanly without floating
      const slopeRise = Math.max(0, (lateralDist - halfW - 1.4) * 0.52);
      const scale = 0.82 + hash01(seed + 2.9) * 0.48;
      const rotY = hash01(seed + 4.1) * Math.PI * 2;
      const leanZ = (hash01(seed + 5.7) - 0.5) * 0.08;

      _dummy.position.set(cx + side * lateralDist, cy + slopeRise - 0.35, lz);
      _dummy.rotation.set(0, rotY, leanZ);
      _dummy.scale.set(scale * 0.92, scale, scale * 0.92);
      _dummy.updateMatrix();

      chunk.pineTrunks.setMatrixAt(ti, _dummy.matrix);
      chunk.pineBottomCones.setMatrixAt(ti, _dummy.matrix);
      chunk.pineMidCones.setMatrixAt(ti, _dummy.matrix);
      chunk.pineTopCones.setMatrixAt(ti, _dummy.matrix);

      // Subtle dark blue-green evergreen tint variation per tree
      const tint = 0.78 + hash01(seed + 7.4) * 0.42;
      _color.setRGB(0.06 * tint, 0.14 * tint, 0.17 * tint);
      chunk.pineBottomCones.setColorAt(ti, _color);
      _color.setRGB(0.075 * tint, 0.165 * tint, 0.195 * tint);
      chunk.pineMidCones.setColorAt(ti, _color);
      _color.setRGB(0.095 * tint, 0.19 * tint, 0.23 * tint);
      chunk.pineTopCones.setColorAt(ti, _color);
    }

    chunk.pineTrunks.instanceMatrix.needsUpdate = true;
    chunk.pineBottomCones.instanceMatrix.needsUpdate = true;
    chunk.pineMidCones.instanceMatrix.needsUpdate = true;
    chunk.pineTopCones.instanceMatrix.needsUpdate = true;
    if (chunk.pineBottomCones.instanceColor) {
      chunk.pineBottomCones.instanceColor.needsUpdate = true;
    }
    if (chunk.pineMidCones.instanceColor) {
      chunk.pineMidCones.instanceColor.needsUpdate = true;
    }
    if (chunk.pineTopCones.instanceColor) {
      chunk.pineTopCones.instanceColor.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const chunk of this.chunks) {
      chunk.roadGeo.dispose();
      chunk.leftRailGeo.dispose();
      chunk.rightRailGeo.dispose();
      chunk.leftCliffGeo.dispose();
      chunk.rightCliffGeo.dispose();
      chunk.postsMesh.dispose();
      chunk.pineTrunks.dispose();
      chunk.pineBottomCones.dispose();
      chunk.pineMidCones.dispose();
      chunk.pineTopCones.dispose();
    }
    for (const geo of this.sharedGeos) {
      geo.dispose();
    }
  }
}
