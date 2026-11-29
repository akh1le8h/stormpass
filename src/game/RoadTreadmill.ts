import * as THREE from 'three';
import { ROAD } from './constants';
import type { MaterialLibrary } from './materials';
import { getRoadAbsX, getRoadAbsY, getRoadSlopeX } from './roadMath';

const SUBS = ROAD.CHUNK_SUBDIVISIONS;
const POSTS_PER_CHUNK_SIDE = 6;
const CATEYES_PER_CHUNK = 4; // 4 longitudinal rows per 30m chunk (every 7.5m)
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
  centerCatEyes: THREE.InstancedMesh;
  laneCatEyes: THREE.InstancedMesh;
  railReflectorsLeft: THREE.InstancedMesh;
  railReflectorsRight: THREE.InstancedMesh;
  pineTrunks: THREE.InstancedMesh;
  pineBottomCones: THREE.InstancedMesh;
  pineMidCones: THREE.InstancedMesh;
  pineTopCones: THREE.InstancedMesh;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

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
 * Recycled treadmill pool of 12 curved mountain-pass chunks with wet PBR asphalt,
 * retroreflective cat-eye road studs, guardrail reflectors, normal-mapped granite cliffs,
 * and instanced composite pine trees.
 */
export class RoadTreadmill {
  readonly root = new THREE.Group();
  private readonly chunks: RoadChunk[] = [];
  private readonly sharedGeos: THREE.BufferGeometry[] = [];
  private maxChunkIndex = -1;

  constructor(materials: MaterialLibrary, isSoftwareGl: boolean) {
    const postGeo = new THREE.BoxGeometry(0.14, 0.85, 0.14);
    postGeo.translate(0, 0.425, 0);

    const catEyeGeo = new THREE.BoxGeometry(0.14, 0.04, 0.22);
    catEyeGeo.translate(0, 0.02, 0);

    const railRefGeo = new THREE.BoxGeometry(0.06, 0.12, 0.26);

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
      catEyeGeo,
      railRefGeo,
      trunkGeo,
      coneBottomGeo,
      coneMidGeo,
      coneTopGeo,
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

      const leftCliffGeo = createRibbonGeometry(5, SUBS, true);
      const leftCliffMesh = new THREE.Mesh(leftCliffGeo, materials.cliff);
      leftCliffMesh.receiveShadow = !isSoftwareGl;
      group.add(leftCliffMesh);

      const rightCliffGeo = createRibbonGeometry(5, SUBS, true);
      const rightCliffMesh = new THREE.Mesh(rightCliffGeo, materials.cliff);
      rightCliffMesh.receiveShadow = !isSoftwareGl;
      group.add(rightCliffMesh);

      const postsMesh = new THREE.InstancedMesh(
        postGeo,
        materials.guardrailPost,
        POSTS_PER_CHUNK_SIDE * 2,
      );
      postsMesh.frustumCulled = false;
      group.add(postsMesh);

      // Retroreflective cat-eyes along center divider (amber) & dashed lanes (white)
      const centerCatEyes = new THREE.InstancedMesh(
        catEyeGeo,
        materials.catEyeAmber,
        CATEYES_PER_CHUNK,
      );
      centerCatEyes.frustumCulled = false;
      group.add(centerCatEyes);

      const laneCatEyes = new THREE.InstancedMesh(
        catEyeGeo,
        materials.catEyeWhite,
        CATEYES_PER_CHUNK * 2,
      );
      laneCatEyes.frustumCulled = false;
      group.add(laneCatEyes);

      // Guardrail reflector tabs guiding the driver's eye through foggy S-curves
      const railReflectorsLeft = new THREE.InstancedMesh(
        railRefGeo,
        materials.railReflectorRed,
        POSTS_PER_CHUNK_SIDE,
      );
      railReflectorsLeft.frustumCulled = false;
      group.add(railReflectorsLeft);

      const railReflectorsRight = new THREE.InstancedMesh(
        railRefGeo,
        materials.catEyeWhite,
        POSTS_PER_CHUNK_SIDE,
      );
      railReflectorsRight.frustumCulled = false;
      group.add(railReflectorsRight);

      // Composite 4-part pine trees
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
        centerCatEyes,
        laneCatEyes,
        railReflectorsLeft,
        railReflectorsRight,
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

  reset(playerDistance: number): void {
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
    const cliffOffsetsX = [0.0, 2.8, 7.2, 14.5, 24.0, 36.0];

    for (let r = 0; r <= SUBS; r++) {
      const t = r / SUBS;
      const s = chunk.s0 + t * ROAD.CHUNK_LENGTH;
      const cx = getRoadAbsX(s) - chunk.anchorAbsX;
      const cy = getRoadAbsY(s) - chunk.anchorAbsY;
      const lz = -t * ROAD.CHUNK_LENGTH;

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

      for (let c = 0; c <= 5; c++) {
        const distFromRoad = cliffOffsetsX[c];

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
        leftCliffPos.setXYZ(lIdx, cx - halfW - leftDist, cy + leftH, lz);
        const lShade = 0.56 + Math.min(0.45, Math.max(0, leftH / 26)) * 0.58;
        leftCliffCol.setXYZ(lIdx, 0.52 * lShade, 0.6 * lShade, 0.78 * lShade);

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
        rightCliffPos.setXYZ(rIdx, cx + halfW + distFromRoad, cy + rightH, lz);
        const rShade = 0.56 + Math.min(0.45, Math.max(0, rightH / 26)) * 0.58;
        rightCliffCol.setXYZ(rIdx, 0.52 * rShade, 0.6 * rShade, 0.78 * rShade);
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

      // Left guardrail reflector (crimson-amber oncoming edge)
      _dummy.position.set(cx - railX + 0.11, cy + 0.72, lz);
      _dummy.rotation.set(0, yaw, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      chunk.railReflectorsLeft.setMatrixAt(p, _dummy.matrix);

      // Right guardrail reflector (crisp white forward edge)
      _dummy.position.set(cx + railX - 0.11, cy + 0.72, lz);
      _dummy.rotation.set(0, yaw, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      chunk.railReflectorsRight.setMatrixAt(p, _dummy.matrix);
    }
    chunk.postsMesh.instanceMatrix.needsUpdate = true;
    chunk.railReflectorsLeft.instanceMatrix.needsUpdate = true;
    chunk.railReflectorsRight.instanceMatrix.needsUpdate = true;

    // Embedded road cat-eye studs (center amber + lane divider white)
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

    // Flanking alpine pine trees
    for (let ti = 0; ti < TREES_PER_CHUNK; ti++) {
      const seed = chunkIndex * 97 + ti * 13.7;
      const side = ti % 2 === 0 ? -1 : 1;
      const t =
        (Math.floor(ti / 2) + hash01(seed) * 0.85) / (TREES_PER_CHUNK / 2);
      const s = chunk.s0 + t * ROAD.CHUNK_LENGTH;
      const cx = getRoadAbsX(s) - chunk.anchorAbsX;
      const cy = getRoadAbsY(s) - chunk.anchorAbsY;
      const lz = -t * ROAD.CHUNK_LENGTH;

      const lateralDist = halfW + 2.4 + hash01(seed + 1.3) * 5.8;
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

      const tint = 0.78 + hash01(seed + 7.4) * 0.42;
      _color.setRGB(0.055 * tint, 0.135 * tint, 0.165 * tint);
      chunk.pineBottomCones.setColorAt(ti, _color);
      _color.setRGB(0.07 * tint, 0.16 * tint, 0.19 * tint);
      chunk.pineMidCones.setColorAt(ti, _color);
      _color.setRGB(0.09 * tint, 0.185 * tint, 0.225 * tint);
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
      chunk.centerCatEyes.dispose();
      chunk.laneCatEyes.dispose();
      chunk.railReflectorsLeft.dispose();
      chunk.railReflectorsRight.dispose();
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
