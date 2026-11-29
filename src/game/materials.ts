import * as THREE from 'three';
import { COLORS } from './constants';

export interface AlpineEnvironmentRig {
  dayEnv: THREE.WebGLRenderTarget;
  nightEnv: THREE.WebGLRenderTarget;
  dispose: () => void;
}

export interface MaterialLibrary {
  skyDome: THREE.ShaderMaterial;
  asphalt: THREE.MeshStandardMaterial;
  guardrail: THREE.MeshStandardMaterial;
  guardrailPost: THREE.MeshStandardMaterial;
  cliff: THREE.MeshStandardMaterial;
  boulderRock: THREE.MeshStandardMaterial;
  distantPeaks: THREE.MeshStandardMaterial;
  pineTrunk: THREE.MeshStandardMaterial;
  pineFoliage: THREE.MeshStandardMaterial;
  catEyeAmber: THREE.MeshStandardMaterial;
  catEyeWhite: THREE.MeshStandardMaterial;
  railReflectorRed: THREE.MeshStandardMaterial;
  playerPaint: THREE.MeshPhysicalMaterial;
  roverPaint: THREE.MeshPhysicalMaterial;
  veyronPaint: THREE.MeshPhysicalMaterial;
  pianoBlack: THREE.MeshPhysicalMaterial;
  carbonFiber: THREE.MeshStandardMaterial;
  brushedAluminum: THREE.MeshStandardMaterial;
  playerTrim: THREE.MeshStandardMaterial;
  grilleDark: THREE.MeshStandardMaterial;
  interiorDark: THREE.MeshStandardMaterial;
  chromeAccent: THREE.MeshStandardMaterial;
  brakeRotor: THREE.MeshStandardMaterial;
  brakeCaliper: THREE.MeshStandardMaterial;
  goldCaliper: THREE.MeshStandardMaterial;
  amberMarker: THREE.MeshStandardMaterial;
  plateGlow: THREE.MeshStandardMaterial;
  glassDark: THREE.MeshPhysicalMaterial;
  tireRubber: THREE.MeshStandardMaterial;
  alloyRim: THREE.MeshStandardMaterial;
  alloyRimDark: THREE.MeshStandardMaterial;
  headlightEmissive: THREE.MeshStandardMaterial;
  headlightCone: THREE.ShaderMaterial;
  oncomingBeamCone: THREE.ShaderMaterial;
  playerTaillight: THREE.MeshStandardMaterial;
  trafficTaillight: THREE.MeshStandardMaterial;
  taillightHalo: THREE.MeshBasicMaterial;
  headlightHalo: THREE.MeshBasicMaterial;
  roadReflectWhite: THREE.MeshBasicMaterial;
  roadReflectRed: THREE.MeshBasicMaterial;
  playerRoadReflectRed: THREE.MeshBasicMaterial;
  nitroFlameOuter: THREE.MeshBasicMaterial;
  nitroFlameCore: THREE.MeshBasicMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  fogParticle: THREE.PointsMaterial;
  rainStreak: THREE.LineBasicMaterial;
  snowParticle: THREE.PointsMaterial;
  roadSnowPatch: THREE.MeshStandardMaterial;
  sparkParticle: THREE.MeshBasicMaterial;
  explosionFire: THREE.MeshBasicMaterial;
  explosionSmoke: THREE.MeshBasicMaterial;
  explosionDebris: THREE.MeshStandardMaterial;
  explosionRing: THREE.MeshBasicMaterial;
  trafficPaints: THREE.MeshPhysicalMaterial[];
  dispose: () => void;
}

/**
 * Generates authentic outdoor procedural HDR-like PMREM environment maps for both
 * Sunlit Alpine Day and Moonlit Snowy Night so automotive clearcoat, glass, chrome,
 * and road sheen reflect a realistic mountain sky & horizon instead of an indoor studio box.
 */
export function createAlpineEnvironments(
  renderer: THREE.WebGLRenderer,
): AlpineEnvironmentRig {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const buildEnvRT = (isNight: boolean): THREE.WebGLRenderTarget => {
    const envScene = new THREE.Scene();
    const sphereGeo = new THREE.SphereGeometry(20, 32, 20);
    const sphereMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        uNight: { value: isNight ? 1.0 : 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uNight;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float y = d.y;

          // Day alpine sky dome + bright solar hotspot + warm horizon + rocky meadow bounce
          vec3 dayZenith = vec3(0.24, 0.52, 0.88) * 1.15;
          vec3 dayHorizon = vec3(0.84, 0.90, 0.96) * 1.25;
          vec3 dayGround = vec3(0.18, 0.21, 0.17);
          vec3 dayCol = y >= 0.0
            ? mix(dayHorizon, dayZenith, pow(clamp(y, 0.0, 1.0), 0.55))
            : mix(dayHorizon * 0.55, dayGround, smoothstep(0.0, -0.35, y));

          // Bright solar specular disc for crisp automotive reflections
          vec3 sunDir = normalize(vec3(-0.46, 0.56, 0.34));
          float sunDot = max(0.0, dot(d, sunDir));
          dayCol += vec3(1.0, 0.94, 0.82) * (pow(sunDot, 22.0) * 1.8 + pow(sunDot, 160.0) * 5.2);

          // Subtle soft cloud skylight band overhead
          float cloudBand = exp(-pow((y - 0.32) * 3.8, 2.0)) * (0.5 + 0.5 * sin(d.x * 5.0 + d.z * 3.5));
          dayCol += vec3(0.95, 0.97, 1.0) * cloudBand * 0.28;

          // Night alpine moonlit dome + silver-blue horizon + frosted snow ground bounce
          vec3 nightZenith = vec3(0.03, 0.06, 0.14);
          vec3 nightHorizon = vec3(0.19, 0.28, 0.44);
          vec3 nightGround = vec3(0.10, 0.13, 0.18);
          vec3 nightCol = y >= 0.0
            ? mix(nightHorizon, nightZenith, pow(clamp(y, 0.0, 1.0), 0.52))
            : mix(nightHorizon * 0.65, nightGround, smoothstep(0.0, -0.35, y));

          vec3 moonDir = normalize(vec3(-0.42, 0.52, 0.38));
          float moonDot = max(0.0, dot(d, moonDir));
          nightCol += vec3(0.76, 0.86, 1.0) * (pow(moonDot, 18.0) * 0.85 + pow(moonDot, 120.0) * 2.6);

          vec3 finalCol = mix(dayCol, nightCol, uNight);
          gl_FragColor = vec4(finalCol, 1.0);
        }
      `,
    });

    const dome = new THREE.Mesh(sphereGeo, sphereMat);
    envScene.add(dome);

    const rt = pmrem.fromScene(envScene, 0.035);
    sphereGeo.dispose();
    sphereMat.dispose();
    return rt;
  };

  const dayEnv = buildEnvRT(false);
  const nightEnv = buildEnvRT(true);
  pmrem.dispose();

  return {
    dayEnv,
    nightEnv,
    dispose: () => {
      dayEnv.dispose();
      nightEnv.dispose();
    },
  };
}

/**
 * Converts a scalar heightfield Float32Array [0..1] into an OpenGL tangent-space normal map DataTexture.
 */
function heightFieldToNormalTexture(
  heights: Float32Array,
  size: number,
  strength: number,
  maxAnisotropy: number,
  wrapS: THREE.Wrapping,
  wrapT: THREE.Wrapping,
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const sample = (x: number, y: number): number => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return heights[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const nx = -dx * invLen;
      const ny = -dy * invLen;
      const nz = dz * invLen;

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = wrapS;
  tex.wrapT = wrapT;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function hash2D(ix: number, iy: number, period: number): number {
  let x = ix % period;
  if (x < 0) x += period;
  let y = iy % period;
  if (y < 0) y += period;
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = (h ^ (h >>> 16)) >>> 0;
  return h * 2.3283064365386963e-10;
}

function tileableNoise(u: number, v: number, freq: number): number {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const n00 = hash2D(ix, iy, freq);
  const n10 = hash2D(ix + 1, iy, freq);
  const n01 = hash2D(ix, iy + 1, freq);
  const n11 = hash2D(ix + 1, iy + 1, freq);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

/**
 * Photorealistic alpine highway asphalt PBR map set:
 * multi-scale aggregate stone grain, dark rubber wheel-track polishing, weathered tar cracks,
 * shoulder rumble strips, and realistic micro-weathered thermoplastic lane markings.
 */
function createWetAsphaltPBR(maxAnisotropy: number): {
  albedo: THREE.CanvasTexture;
  roughness: THREE.DataTexture;
  normal: THREE.DataTexture;
} {
  const albedoSize = 1024;
  const mapSize = 512;

  const heights = new Float32Array(mapSize * mapSize);
  const roughData = new Uint8Array(mapSize * mapSize * 4);
  const puddleMask = new Float32Array(mapSize * mapSize);
  const tireTrackMask = new Float32Array(mapSize * mapSize);

  const laneCentersU = [
    (-5.25 + 8) / 16,
    (-1.75 + 8) / 16,
    (1.75 + 8) / 16,
    (5.25 + 8) / 16,
  ];

  for (let y = 0; y < mapSize; y++) {
    const v = y / mapSize;
    for (let x = 0; x < mapSize; x++) {
      const u = x / mapSize;

      const n1 = tileableNoise(u, v, 5);
      const n2 = tileableNoise(u, v, 11);
      const n3 = tileableNoise(u, v, 29);
      const puddleBase = n1 * 0.65 + n2 * 0.35;

      // Dual tire wear tracks in all 4 lanes (polished rubber darkens albedo and lowers roughness)
      let trackWear = 0;
      for (const lc of laneCentersU) {
        const dLeft = Math.abs(u - (lc - 0.044));
        const dRight = Math.abs(u - (lc + 0.044));
        const d = Math.min(dLeft, dRight);
        if (d < 0.036) {
          const w = 1 - d / 0.036;
          trackWear = Math.max(trackWear, w * w * 0.34);
        }
      }
      tireTrackMask[y * mapSize + x] = trackWear;

      // Shoulder rumble-strip indentation grooves along outer shoulders
      const shoulderEdge = Math.min(Math.abs(u - 0.042), Math.abs(u - 0.958));
      const rumble =
        shoulderEdge < 0.014 ? Math.sin(v * Math.PI * 36) * 0.38 : 0;

      // Fine weathered asphalt crack lines
      const crackField = Math.abs(tileableNoise(u * 1.4, v * 1.0, 9) * 2 - 1);
      const tarCrack =
        crackField < 0.022 ? (1.0 - crackField / 0.022) * 0.45 : 0;

      const rawWet = puddleBase + trackWear * 0.85;
      const puddle = THREE.MathUtils.smoothstep(rawWet, 0.58, 0.8);
      puddleMask[y * mapSize + x] = puddle;

      const microGrain = hash2D(x, y, mapSize);
      const medGrain = tileableNoise(u, v, 72);
      const asphaltHeight =
        (microGrain * 0.46 + medGrain * 0.36 + n3 * 0.18) *
          (1.0 - puddle * 0.88) +
        rumble * 0.22 -
        tarCrack * 0.4;
      heights[y * mapSize + x] = THREE.MathUtils.clamp(asphaltHeight, 0, 1);

      const roughVal =
        (0.68 - trackWear * 0.38) * (1 - puddle) +
        0.11 * puddle +
        (microGrain - 0.5) * 0.07 * (1 - puddle) -
        tarCrack * 0.25;
      const byte = Math.max(20, Math.min(238, Math.round(roughVal * 255)));

      const idx = (y * mapSize + x) * 4;
      roughData[idx] = byte;
      roughData[idx + 1] = byte;
      roughData[idx + 2] = byte;
      roughData[idx + 3] = 255;
    }
  }

  const normal = heightFieldToNormalTexture(
    heights,
    mapSize,
    1.35,
    maxAnisotropy,
    THREE.ClampToEdgeWrapping,
    THREE.RepeatWrapping,
  );

  const roughness = new THREE.DataTexture(
    roughData,
    mapSize,
    mapSize,
    THREE.RGBAFormat,
  );
  roughness.colorSpace = THREE.NoColorSpace;
  roughness.wrapS = THREE.ClampToEdgeWrapping;
  roughness.wrapT = THREE.RepeatWrapping;
  roughness.generateMipmaps = true;
  roughness.minFilter = THREE.LinearMipmapLinearFilter;
  roughness.magFilter = THREE.LinearFilter;
  roughness.anisotropy = maxAnisotropy;
  roughness.needsUpdate = true;

  const canvas = document.createElement('canvas');
  canvas.width = albedoSize;
  canvas.height = albedoSize;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#20242c';
  ctx.fillRect(0, 0, albedoSize, albedoSize);

  const imgData = ctx.getImageData(0, 0, albedoSize, albedoSize);
  const px = imgData.data;
  for (let y = 0; y < albedoSize; y++) {
    const sy = Math.min(mapSize - 1, y >> 1);
    for (let x = 0; x < albedoSize; x++) {
      const sx = Math.min(mapSize - 1, x >> 1);
      const puddle = puddleMask[sy * mapSize + sx];
      const wear = tireTrackMask[sy * mapSize + sx];
      // Multi-tone crushed granite mineral aggregate speckles
      const speck = ((x * 37 + y * 91) ^ (x * y * 3)) & 31;
      const aggregateLift = speck > 27 ? 14 : speck < 4 ? -7 : (speck - 15) * 0.4;
      const darken = (1.0 - puddle * 0.32) * (1.0 - wear * 0.34);
      const baseR = THREE.MathUtils.clamp((35 + aggregateLift) * darken, 8, 92);
      const baseG = THREE.MathUtils.clamp((38 + aggregateLift) * darken, 10, 96);
      const baseB = THREE.MathUtils.clamp((44 + aggregateLift * 1.05) * darken, 12, 106);
      const i = (y * albedoSize + x) * 4;
      px[i] = baseR;
      px[i + 1] = baseG;
      px[i + 2] = baseB;
      px[i + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);

  const uToPx = (u: number) => ((u + 8.0) / 16.0) * albedoSize;

  // Longitudinal paving seams (tar joints between laid asphalt lanes)
  ctx.strokeStyle = 'rgba(10, 12, 16, 0.58)';
  ctx.lineWidth = 3;
  for (const seamU of [-3.5, 0, 3.5]) {
    const sx = uToPx(seamU);
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, albedoSize);
    ctx.stroke();
  }

  // Subtle dusty shoulder gravel transition at extreme road borders
  const leftGrad = ctx.createLinearGradient(0, 0, uToPx(-7.0), 0);
  leftGrad.addColorStop(0, 'rgba(66, 62, 54, 0.45)');
  leftGrad.addColorStop(1, 'rgba(66, 62, 54, 0)');
  ctx.fillStyle = leftGrad;
  ctx.fillRect(0, 0, uToPx(-7.0), albedoSize);

  const rightGrad = ctx.createLinearGradient(uToPx(7.0), 0, albedoSize, 0);
  rightGrad.addColorStop(0, 'rgba(66, 62, 54, 0)');
  rightGrad.addColorStop(1, 'rgba(66, 62, 54, 0.45)');
  ctx.fillStyle = rightGrad;
  ctx.fillRect(uToPx(7.0), 0, albedoSize - uToPx(7.0), albedoSize);

  // Crisp alpine highway shoulder edge lines
  ctx.fillStyle = 'rgba(224, 232, 242, 0.88)';
  ctx.fillRect(uToPx(-7.05) - 4, 0, 8, albedoSize);
  ctx.fillRect(uToPx(7.05) - 4, 0, 8, albedoSize);

  // Double amber-yellow centerline separating oncoming traffic (left) from forward traffic (right)
  ctx.fillStyle = 'rgba(234, 174, 52, 0.92)';
  const centerPx = uToPx(0);
  ctx.fillRect(centerPx - 11, 0, 6, albedoSize);
  ctx.fillRect(centerPx + 5, 0, 6, albedoSize);

  // Dashed lane dividers
  ctx.fillStyle = 'rgba(228, 236, 246, 0.88)';
  const dashCount = 4;
  const dashCycle = albedoSize / dashCount;
  const dashLen = dashCycle * 0.42;
  for (const dividerU of [-3.5, 3.5]) {
    const lx = uToPx(dividerU);
    for (let d = 0; d < dashCount; d++) {
      ctx.fillRect(lx - 4, d * dashCycle + 26, 8, dashLen);
    }
  }

  // Deterministic micro-chipping over road markings so thermoplastic paint sits naturally in the stone pores
  let pSeed = 9187;
  const randP = () => {
    pSeed = (pSeed * 16807) % 2147483647;
    return (pSeed - 1) / 2147483646;
  };
  for (let i = 0; i < 1400; i++) {
    const rx = randP() * albedoSize;
    const ry = randP() * albedoSize;
    ctx.fillStyle = 'rgba(24, 28, 36, 0.32)';
    ctx.fillRect(rx, ry, 2 + randP() * 2, 2);
  }

  const albedo = new THREE.CanvasTexture(canvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.ClampToEdgeWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.anisotropy = maxAnisotropy;

  return { albedo, roughness, normal };
}

/**
 * Procedural 2x2 diagonal twill woven carbon-fiber PBR texture for hypercar & GT aero panels.
 */
function createCarbonFiberPBR(maxAnisotropy: number): {
  albedo: THREE.CanvasTexture;
  normal: THREE.DataTexture;
} {
  const size = 128;
  const heights = new Float32Array(size * size);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const cellX = (x >> 2) & 3;
      const cellY = (y >> 2) & 3;
      const diag = (cellX + cellY) & 3;
      const isWarp = diag < 2;
      const subU = (x & 3) / 4;
      const subV = (y & 3) / 4;
      const fiberCurve = isWarp
        ? Math.sin(subU * Math.PI)
        : Math.sin(subV * Math.PI);
      const h = (isWarp ? 0.62 : 0.4) + fiberCurve * 0.34;
      heights[y * size + x] = h;

      const shade = isWarp ? 22 + fiberCurve * 20 : 14 + fiberCurve * 12;
      const idx = (y * size + x) * 4;
      img.data[idx] = shade;
      img.data[idx + 1] = shade * 1.03;
      img.data[idx + 2] = shade * 1.1;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const albedo = new THREE.CanvasTexture(canvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.repeat.set(6, 6);
  albedo.anisotropy = maxAnisotropy;

  const normal = heightFieldToNormalTexture(
    heights,
    size,
    1.1,
    maxAnisotropy,
    THREE.RepeatWrapping,
    THREE.RepeatWrapping,
  );
  normal.repeat.set(6, 6);

  return { albedo, normal };
}

/**
 * Ultra-fine automotive metallic micro-flake normal texture for photorealistic car clearcoat shimmer.
 */
function createMetallicFlakeNormal(maxAnisotropy: number): THREE.DataTexture {
  const size = 128;
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      heights[y * size + x] = hash2D(x * 3, y * 5, size);
    }
  }
  const tex = heightFieldToNormalTexture(
    heights,
    size,
    0.35,
    maxAnisotropy,
    THREE.RepeatWrapping,
    THREE.RepeatWrapping,
  );
  tex.repeat.set(14, 14);
  return tex;
}

function createGraniteCliffPBR(maxAnisotropy: number): {
  albedo: THREE.CanvasTexture;
  normal: THREE.DataTexture;
  roughness: THREE.DataTexture;
} {
  const size = 256;
  const heights = new Float32Array(size * size);
  const roughData = new Uint8Array(size * size * 4);

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const strata = tileableNoise(u, v * 2.4, 6);
      const cracks = Math.abs(tileableNoise(u, v, 14) * 2 - 1);
      const fine = tileableNoise(u, v, 32);
      const micro = hash2D(x, y, size);
      const h = strata * 0.48 + cracks * 0.3 + fine * 0.14 + micro * 0.08;
      heights[y * size + x] = h;

      const dampStreak = THREE.MathUtils.smoothstep(
        tileableNoise(u * 2.0, v * 0.5, 8),
        0.54,
        0.84,
      );
      const mineralWarm = tileableNoise(u * 1.5, v * 1.5, 10);
      const roughByte = Math.round(
        (0.94 - dampStreak * 0.32 + (fine - 0.5) * 0.08) * 255,
      );
      const idx = (y * size + x) * 4;
      roughData[idx] = roughByte;
      roughData[idx + 1] = roughByte;
      roughData[idx + 2] = roughByte;
      roughData[idx + 3] = 255;

      // Natural layered Dolomite alpine granite & limestone crevices
      const rockTone = 68 + h * 72 - dampStreak * 18;
      img.data[idx] = Math.min(255, rockTone * (0.95 + mineralWarm * 0.13));
      img.data[idx + 1] = Math.min(255, rockTone * (0.95 + mineralWarm * 0.06));
      img.data[idx + 2] = Math.min(255, rockTone * (0.97 - mineralWarm * 0.04));
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const albedo = new THREE.CanvasTexture(canvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.repeat.set(3, 2);
  albedo.anisotropy = maxAnisotropy;

  const normal = heightFieldToNormalTexture(
    heights,
    size,
    2.9,
    maxAnisotropy,
    THREE.RepeatWrapping,
    THREE.RepeatWrapping,
  );
  normal.repeat.set(3, 2);

  const roughness = new THREE.DataTexture(
    roughData,
    size,
    size,
    THREE.RGBAFormat,
  );
  roughness.colorSpace = THREE.NoColorSpace;
  roughness.wrapS = THREE.RepeatWrapping;
  roughness.wrapT = THREE.RepeatWrapping;
  roughness.repeat.set(3, 2);
  roughness.generateMipmaps = true;
  roughness.minFilter = THREE.LinearMipmapLinearFilter;
  roughness.magFilter = THREE.LinearFilter;
  roughness.anisotropy = maxAnisotropy;
  roughness.needsUpdate = true;

  return { albedo, normal, roughness };
}

/**
 * Procedural furrowed alpine conifer bark albedo + normal map.
 */
function createPineBarkPBR(maxAnisotropy: number): {
  albedo: THREE.CanvasTexture;
  normal: THREE.DataTexture;
} {
  const size = 256;
  const heights = new Float32Array(size * size);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const furrow = tileableNoise(u * 4.0, v * 0.75, 8);
      const scale = tileableNoise(u * 2.0, v * 2.0, 20);
      const micro = hash2D(x, y, size);
      const h = furrow * 0.62 + scale * 0.28 + micro * 0.1;
      heights[y * size + x] = h;

      const idx = (y * size + x) * 4;
      const shade = 26 + h * 48;
      img.data[idx] = shade * 1.12;
      img.data[idx + 1] = shade * 0.88;
      img.data[idx + 2] = shade * 0.74;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const albedo = new THREE.CanvasTexture(canvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.repeat.set(2, 4);
  albedo.anisotropy = maxAnisotropy;

  const normal = heightFieldToNormalTexture(
    heights,
    size,
    2.4,
    maxAnisotropy,
    THREE.RepeatWrapping,
    THREE.RepeatWrapping,
  );
  normal.repeat.set(2, 4);

  return { albedo, normal };
}

/**
 * Procedural 512x512 dual-region Alpine Norway Spruce foliage atlas + matching tangent-space normal map.
 * - Left half  (u: 0.00..0.48): Full 11-tier vertical spruce silhouette for 3 intersecting low-poly cross-cards
 * - Right half (u: 0.52..1.00): 360-degree radiating drooping bough wreath for 5 low-poly umbrella tiers
 * Delivers lush photorealistic evergreen silhouettes & 3D needle relief at ~90% fewer polygons per tree!
 */
function createPineFoliageAtlas(maxAnisotropy: number): {
  albedo: THREE.CanvasTexture;
  normal: THREE.DataTexture;
} {
  const size = 512;
  const hSize = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Parallel 256x256 height canvas painted in lockstep to derive crisp needle-tuft normal map
  const hCanvas = document.createElement('canvas');
  hCanvas.width = hSize;
  hCanvas.height = hSize;
  const hCtx = hCanvas.getContext('2d')!;
  hCtx.fillStyle = '#000000';
  hCtx.fillRect(0, 0, hSize, hSize);

  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const drawNeedleSpray = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    needleLen: number,
    density: number,
    shadeScale: number,
    heightBoost: number,
  ) => {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const branchAngle = Math.atan2(dy, dx);

    // Woody inner twig core
    ctx.strokeStyle = `rgb(${Math.round(44 * shadeScale)}, ${Math.round(32 * shadeScale)}, ${Math.round(24 * shadeScale)})`;
    ctx.lineWidth = Math.max(2.0, needleLen * 0.14);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    hCtx.lineCap = 'round';

    for (let i = 0; i <= density; i++) {
      const t = i / density;
      const bx = x0 + dx * t;
      const by = y0 + dy * t;
      const tipScale = 1.0 - Math.pow(t, 2.1) * 0.48;

      for (const side of [-1, 1]) {
        for (let layer = 0; layer < 2; layer++) {
          const spread =
            side * (0.44 + rand() * 0.62) + (rand() - 0.5) * 0.2;
          const ang = branchAngle + spread;
          const len = needleLen * tipScale * (0.64 + rand() * 0.54);
          const ex = bx + Math.cos(ang) * len;
          const ey = by + Math.sin(ang) * len;

          const lum =
            (layer === 0 ? 0.58 + rand() * 0.22 : 0.86 + rand() * 0.28) *
            shadeScale;
          const tipLift = t * 0.26;
          const r = Math.min(255, Math.round((48 + tipLift * 52) * lum));
          const g = Math.min(255, Math.round((108 + tipLift * 68) * lum));
          const b = Math.min(255, Math.round((102 + tipLift * 66) * lum));

          ctx.strokeStyle = `rgb(${r}, ${g}, ${b})`;
          ctx.lineWidth = layer === 0 ? 5.2 : 3.0;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(ex, ey);
          ctx.stroke();

          // Paint corresponding needle tuft elevation into height buffer
          const hVal = Math.min(
            255,
            Math.round((layer === 0 ? 95 : 195) * heightBoost * (0.7 + t * 0.3)),
          );
          hCtx.strokeStyle = `rgb(${hVal}, ${hVal}, ${hVal})`;
          hCtx.lineWidth = layer === 0 ? 2.6 : 1.6;
          hCtx.beginPath();
          hCtx.moveTo(bx * 0.5, by * 0.5);
          hCtx.lineTo(ex * 0.5, ey * 0.5);
          hCtx.stroke();
        }
      }
    }
  };

  // =========================================================================
  // REGION A (Left half x: 8..244): Full 11-tier vertical Alpine Spruce silhouette
  // =========================================================================
  const cxLeft = 126;

  // 1. Dark solid conifer interior spine & core foliage mass (prevents papery see-through gaps)
  ctx.strokeStyle = '#241a14';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(cxLeft, 494);
  ctx.lineTo(cxLeft, 48);
  ctx.stroke();

  const verticalTiers = 11;
  for (let tier = 0; tier < verticalTiers; tier++) {
    const t = tier / (verticalTiers - 1); // 0 = base, 1 = apex
    const yAttach = 456 - t * 408;
    const envelope = Math.pow(1.0 - t * 0.88, 0.88);
    const maxSpan = 16 + envelope * 98;
    const droop = 10 + envelope * 26;
    const tierShade = 0.72 + t * 0.34;

    // Deep recessed shadowed back-boughs first
    for (const side of [-1, 1]) {
      const span = maxSpan * (0.86 + rand() * 0.2);
      const yTip = yAttach + droop * (0.7 + rand() * 0.45);
      drawNeedleSpray(
        cxLeft,
        yAttach + 6,
        cxLeft + side * span,
        yTip,
        14 + envelope * 15,
        Math.max(8, Math.round(9 + envelope * 14)),
        tierShade * 0.72,
        0.55,
      );
    }

    // Lush forward/outer drooping boughs layered on top
    for (const side of [-1, 1]) {
      const span = maxSpan * (0.78 + rand() * 0.26);
      const yTip = yAttach + droop * (0.45 + rand() * 0.4);
      drawNeedleSpray(
        cxLeft + side * 2,
        yAttach - 2,
        cxLeft + side * span,
        yTip,
        13 + envelope * 14,
        Math.max(7, Math.round(8 + envelope * 13)),
        tierShade * 1.06,
        0.95,
      );
    }

    // Central forward-facing bough tuft to give volumetric mid-rib fullness
    drawNeedleSpray(
      cxLeft,
      yAttach - 4,
      cxLeft + (rand() - 0.5) * 20,
      yAttach + 14 + envelope * 14,
      12 + envelope * 11,
      Math.max(6, Math.round(7 + envelope * 9)),
      tierShade * 1.12,
      1.1,
    );
  }

  // Feathery pointed spruce leader spire at very top
  drawNeedleSpray(cxLeft, 76, cxLeft, 12, 13, 14, 1.12, 1.05);

  // =========================================================================
  // REGION B (Right half x: 270..506): 360-degree radial drooping bough wreath
  // =========================================================================
  const cxRight = 388;
  const cyRight = 256;
  const wreathRadius = 112;

  // Deep occluded dark-spruce hub core near trunk so umbrella skirts have solid interior depth
  const hubGrad = ctx.createRadialGradient(
    cxRight,
    cyRight,
    6,
    cxRight,
    cyRight,
    46,
  );
  hubGrad.addColorStop(0, 'rgba(18, 34, 28, 1.0)');
  hubGrad.addColorStop(0.7, 'rgba(26, 52, 42, 0.96)');
  hubGrad.addColorStop(1, 'rgba(26, 52, 42, 0.0)');
  ctx.fillStyle = hubGrad;
  ctx.beginPath();
  ctx.arc(cxRight, cyRight, 46, 0, Math.PI * 2);
  ctx.fill();

  // Pass 1: 9 shaded lower/interstitial radiating boughs
  const lowerArms = 9;
  for (let i = 0; i < lowerArms; i++) {
    const ang = (i / lowerArms) * Math.PI * 2 + 0.18 + (rand() - 0.5) * 0.22;
    const len = wreathRadius * (0.76 + rand() * 0.2);
    drawNeedleSpray(
      cxRight + Math.cos(ang) * 8,
      cyRight + Math.sin(ang) * 8,
      cxRight + Math.cos(ang) * len,
      cyRight + Math.sin(ang) * len,
      20 + rand() * 6,
      16,
      0.72,
      0.6,
    );
  }

  // Pass 2: 9 sunlit upper/outer radiating spruce plumes with forked side-sprigs
  const upperArms = 9;
  for (let i = 0; i < upperArms; i++) {
    const ang = (i / upperArms) * Math.PI * 2 + (rand() - 0.5) * 0.18;
    const len = wreathRadius * (0.82 + rand() * 0.17);
    const x1 = cxRight + Math.cos(ang) * len;
    const y1 = cyRight + Math.sin(ang) * len;
    drawNeedleSpray(
      cxRight + Math.cos(ang) * 6,
      cyRight + Math.sin(ang) * 6,
      x1,
      y1,
      19 + rand() * 5,
      18,
      1.08,
      1.0,
    );

    // Forked secondary twiglet on each arm for rich ragged alpine perimeter
    const forkR = len * 0.52;
    const forkAng = ang + (i % 2 === 0 ? 0.34 : -0.34);
    const forkLen = len * 0.48;
    drawNeedleSpray(
      cxRight + Math.cos(ang) * forkR,
      cyRight + Math.sin(ang) * forkR,
      cxRight + Math.cos(ang) * forkR + Math.cos(forkAng) * forkLen,
      cyRight + Math.sin(ang) * forkR + Math.sin(forkAng) * forkLen,
      14,
      10,
      0.98,
      0.88,
    );
  }

  // Clear strict 16px safety gutter between Left & Right regions to prevent mipmap bleed
  ctx.clearRect(248, 0, 16, size);
  hCtx.fillStyle = '#000000';
  hCtx.fillRect(124, 0, 8, hSize);

  // Convert height canvas into Y-flipped heightfield matching CanvasTexture (flipY = true)
  const hPixels = hCtx.getImageData(0, 0, hSize, hSize).data;
  const heights = new Float32Array(hSize * hSize);
  for (let y = 0; y < hSize; y++) {
    const srcY = hSize - 1 - y;
    for (let x = 0; x < hSize; x++) {
      heights[y * hSize + x] = hPixels[(srcY * hSize + x) * 4] / 255;
    }
  }

  const normal = heightFieldToNormalTexture(
    heights,
    hSize,
    2.2,
    maxAnisotropy,
    THREE.ClampToEdgeWrapping,
    THREE.ClampToEdgeWrapping,
  );

  const albedo = new THREE.CanvasTexture(canvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.ClampToEdgeWrapping;
  albedo.wrapT = THREE.ClampToEdgeWrapping;
  albedo.anisotropy = maxAnisotropy;

  return { albedo, normal };
}

/**
 * Procedural rubber tire tread normal map.
 */
function createTireTreadNormal(maxAnisotropy: number): THREE.DataTexture {
  const size = 128;
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const grooveU = Math.abs(Math.sin((x / size) * Math.PI * 6));
      const blockV = Math.abs(Math.sin(((y + x * 0.5) / size) * Math.PI * 16));
      heights[y * size + x] = grooveU > 0.22 && blockV > 0.18 ? 0.85 : 0.25;
    }
  }
  return heightFieldToNormalTexture(
    heights,
    size,
    1.2,
    maxAnisotropy,
    THREE.RepeatWrapping,
    THREE.RepeatWrapping,
  );
}

/**
 * Pre-baked seamless 256x256 tileable multi-octave FBM noise texture for volumetric alpine clouds.
 * Replaces 48 per-pixel procedural noise hashes every frame with 3 hardware-bilinear texture lookups
 * (~10x faster fragment shading on desktop & Android GPUs with identical volumetric cloud fidelity).
 */
function createCloudNoiseTexture(): THREE.DataTexture {
  const size = 256;
  const data = new Uint8Array(size * size * 4);

  const sampleFbm = (u: number, v: number, baseFreq: number): number => {
    let val = 0;
    let amp = 0.52;
    let freq = baseFreq;
    for (let oct = 0; oct < 4; oct++) {
      val += amp * tileableNoise(u, v, freq);
      freq *= 2;
      amp *= 0.5;
    }
    return Math.min(1, Math.max(0, val));
  };

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // R: primary broad cloud deck FBM, G: secondary billowing detail FBM, B: fine wispy curl
      const c1 = sampleFbm(u, v, 4);
      const c2 = sampleFbm(u + 0.31, v + 0.67, 8);
      const c3 = sampleFbm(u + 0.17, v + 0.43, 12);
      const idx = (y * size + x) * 4;
      data[idx] = Math.round(c1 * 255);
      data[idx + 1] = Math.round(c2 * 255);
      data[idx + 2] = Math.round(c3 * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * AAA Procedural Atmospheric Sky Dome Shader:
 * Rayleigh/Mie horizon scattering, solar disc & warm corona in Day, dramatic golden-amber
 * alpine alpenglow at Sunset/Sunrise, hardware-accelerated drifting volumetric clouds with
 * sun-lit crests, and crisp starfield + lunar halo during Snowy Winter Night.
 */
function createDynamicSkyMaterial(
  cloudNoiseTex: THREE.DataTexture,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uNightFactor: { value: 0.0 },
      uTime: { value: 0.0 },
      uCloudNoise: { value: cloudNoiseTex },
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocalDir;
      void main() {
        vLocalDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uNightFactor;
      uniform float uTime;
      uniform sampler2D uCloudNoise;
      varying vec3 vLocalDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 dir = normalize(vLocalDir);
        float elev = clamp(dir.y, 0.0, 1.0);
        float night = clamp(uNightFactor, 0.0, 1.0);
        float dusk = sin(night * 3.14159265);

        // 1. Physically inspired Rayleigh Alpine Day gradient
        vec3 dayZenith = vec3(0.14, 0.37, 0.72);
        vec3 dayMid = vec3(0.38, 0.61, 0.86);
        vec3 dayHorizon = vec3(0.75, 0.84, 0.93);
        vec3 dayCol = mix(dayHorizon, dayMid, smoothstep(0.0, 0.32, elev));
        dayCol = mix(dayCol, dayZenith, smoothstep(0.24, 0.88, elev));

        // Sun disc + warm Mie atmospheric forward scatter
        vec3 sunDir = normalize(vec3(-0.38, 0.36 - dusk * 0.24, -0.85));
        float sunDot = max(0.0, dot(dir, sunDir));
        float sunGlow = pow(sunDot, 10.0) * 0.32 + pow(sunDot, 64.0) * 0.55;
        float sunDisc = smoothstep(0.9986, 0.9996, sunDot) * 1.8;
        dayCol += vec3(1.0, 0.93, 0.78) * (sunGlow + sunDisc) * (1.0 - night);

        // 2. Crisp Winter Night gradient + lunar glow + starfield
        vec3 nightZenith = vec3(0.022, 0.045, 0.105);
        vec3 nightHorizon = vec3(0.11, 0.17, 0.28);
        vec3 nightCol = mix(nightHorizon, nightZenith, pow(elev, 0.52));

        vec3 moonDir = normalize(vec3(-0.32, 0.44, -0.84));
        float moonDot = max(0.0, dot(dir, moonDir));
        nightCol += vec3(0.68, 0.80, 1.0) * (pow(moonDot, 16.0) * 0.24 + smoothstep(0.9990, 0.9997, moonDot) * 1.15);

        // Subtle high-altitude stars during Night
        if (night > 0.25 && elev > 0.12) {
          vec2 starUv = floor(dir.xz / (elev + 0.22) * 140.0);
          float star = hash21(starUv);
          float sparkle = smoothstep(0.9955, 0.9996, star) * smoothstep(0.12, 0.45, elev) * night;
          nightCol += vec3(0.84, 0.90, 1.0) * sparkle * 0.95;
        }

        vec3 col = mix(dayCol, nightCol, night);

        // 3. Dramatic Golden / Crimson Alpenglow horizon band during Sunset/Sunrise
        float horizonBand = exp(-elev * 7.2);
        vec3 duskWarm = mix(vec3(0.92, 0.48, 0.24), vec3(0.56, 0.28, 0.42), elev * 2.2);
        col = mix(col, duskWarm, horizonBand * dusk * 0.58);
        col += vec3(1.0, 0.58, 0.26) * pow(sunDot, 5.0) * dusk * 0.34;

        // 4. Layered Drifting Volumetric-Look Alpine Clouds (3 fast hardware texture taps!)
        if (dir.y > 0.03) {
          vec2 cloudPlane = dir.xz / (dir.y + 0.18);
          vec2 wind = vec2(uTime * 0.0022, uTime * 0.0011);
          vec2 uv1 = cloudPlane * 0.36 + wind;
          vec2 uv2 = cloudPlane * 0.78 - wind * 0.65 + vec2(0.37, 0.71);

          float c1 = texture2D(uCloudNoise, uv1).r;
          float c2 = texture2D(uCloudNoise, uv2).g;
          float density = smoothstep(0.47, 0.79, c1 * 0.72 + c2 * 0.28);
          float horizonFade = smoothstep(0.03, 0.22, dir.y) * smoothstep(0.96, 0.42, dir.y);
          float cloudAlpha = density * horizonFade * 0.78;

          // Directional lighting across cloud volume (bright sunlit crest, cool slate underside)
          float litSample = texture2D(uCloudNoise, uv1 + sunDir.xz * 0.042).r;
          float sunEdge = clamp((c1 - litSample) * 2.35 + 0.55 + pow(sunDot, 4.0) * 0.45, 0.0, 1.0);

          vec3 dayCloudLit = vec3(0.99, 0.97, 0.93);
          vec3 dayCloudShade = vec3(0.56, 0.66, 0.79);
          vec3 duskCloudLit = vec3(1.0, 0.62, 0.36);
          vec3 nightCloudLit = vec3(0.28, 0.36, 0.52);
          vec3 nightCloudShade = vec3(0.09, 0.13, 0.22);

          vec3 cloudLit = mix(dayCloudLit, nightCloudLit, night);
          cloudLit = mix(cloudLit, duskCloudLit, dusk * 0.7);
          vec3 cloudShade = mix(dayCloudShade, nightCloudShade, night);
          vec3 cloudCol = mix(cloudShade, cloudLit, sunEdge);

          col = mix(col, cloudCol, cloudAlpha);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
}

/**
 * Custom soft volumetric Fresnel headlight beam shader.
 * Dissolves sharp cone silhouettes via view-angle edge falloff and smooth quadratic distance fade.
 */
function createSoftBeamMaterial(
  nearColorHex: number,
  farColorHex: number,
  peakOpacity: number,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColorNear: { value: new THREE.Color(nearColorHex) },
      uColorFar: { value: new THREE.Color(farColorHex) },
      uOpacity: { value: peakOpacity },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColorNear;
      uniform vec3 uColorFar;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        float edgeSoft = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 2.35);
        float lenFade = pow(smoothstep(0.0, 0.94, vUv.y), 1.85);
        float lensSoft = smoothstep(1.0, 0.94, vUv.y);
        float alpha = edgeSoft * lenFade * lensSoft * uOpacity;
        vec3 col = mix(uColorFar, uColorNear, smoothstep(0.15, 0.95, vUv.y));
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

function createRadialGlowTexture(
  innerColor: string,
  midColor: string,
  outerColor: string,
  size = 128,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.32, midColor);
  grad.addColorStop(1, outerColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 14, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.94)');
  grad.addColorStop(0.64, 'rgba(0, 0, 0, 0.56)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRoadSnowPatchTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const ny = (y / size) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * 2 - 1;
      const u = x / size;
      const v = y / size;

      const n1 = tileableNoise(u, v, 4);
      const n2 = tileableNoise(u + 0.37, v + 0.19, 9);
      const n3 = tileableNoise(u, v, 20);
      const radial = Math.sqrt(nx * nx * 1.15 + ny * ny * 0.92);
      const warped = radial + (n1 - 0.5) * 0.44 + (n2 - 0.5) * 0.2;
      const mask = 1.0 - THREE.MathUtils.smoothstep(warped, 0.42, 0.92);

      const tireRut = 0.86 + 0.14 * Math.sin(u * Math.PI * 6.0 + n2 * 1.4);
      const alpha = Math.max(
        0,
        Math.min(1, mask * (0.76 + n3 * 0.24) * tireRut),
      );

      const packThick = THREE.MathUtils.smoothstep(alpha, 0.2, 0.85);
      const grain = (n3 - 0.5) * 18;
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.min(255, Math.max(0, 196 + packThick * 44 + grain));
      img.data[idx + 1] = Math.min(
        255,
        Math.max(0, 208 + packThick * 38 + grain),
      );
      img.data[idx + 2] = Math.min(
        255,
        Math.max(0, 226 + packThick * 26 + grain),
      );
      img.data[idx + 3] = Math.round(alpha * 228);
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createSnowflakeTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 1, half, half, half * 0.9);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.35, 'rgba(232, 243, 255, 0.82)');
  grad.addColorStop(0.72, 'rgba(200, 222, 250, 0.24)');
  grad.addColorStop(1, 'rgba(180, 205, 240, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMaterialLibrary(
  renderer: THREE.WebGLRenderer,
): MaterialLibrary {
  const maxAnisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  const asphaltPbr = createWetAsphaltPBR(maxAnisotropy);
  const cliffPbr = createGraniteCliffPBR(maxAnisotropy);
  const barkPbr = createPineBarkPBR(maxAnisotropy);
  const pineAtlas = createPineFoliageAtlas(maxAnisotropy);
  const tireNormal = createTireTreadNormal(maxAnisotropy);
  const carbonPbr = createCarbonFiberPBR(maxAnisotropy);
  const flakeNormal = createMetallicFlakeNormal(maxAnisotropy);

  const fogTex = createRadialGlowTexture(
    'rgba(185, 205, 232, 0.16)',
    'rgba(130, 156, 196, 0.07)',
    'rgba(22, 33, 56, 0)',
    128,
  );
  const whiteHaloTex = createRadialGlowTexture(
    'rgba(255, 248, 236, 0.85)',
    'rgba(232, 238, 252, 0.24)',
    'rgba(180, 205, 245, 0)',
    128,
  );
  const redHaloTex = createRadialGlowTexture(
    'rgba(255, 58, 84, 0.85)',
    'rgba(255, 26, 52, 0.24)',
    'rgba(255, 10, 32, 0)',
    128,
  );
  const roadReflectWhiteTex = createRadialGlowTexture(
    'rgba(252, 244, 232, 0.42)',
    'rgba(210, 224, 248, 0.14)',
    'rgba(120, 160, 220, 0)',
    128,
  );
  const roadReflectRedTex = createRadialGlowTexture(
    'rgba(255, 42, 66, 0.48)',
    'rgba(255, 22, 46, 0.16)',
    'rgba(180, 10, 24, 0)',
    128,
  );
  const shadowTex = createContactShadowTexture();
  const roadSnowTex = createRoadSnowPatchTexture(maxAnisotropy);
  const snowFlakeTex = createSnowflakeTexture();
  const cloudNoiseTex = createCloudNoiseTexture();

  const textures: THREE.Texture[] = [
    asphaltPbr.albedo,
    asphaltPbr.roughness,
    asphaltPbr.normal,
    cliffPbr.albedo,
    cliffPbr.normal,
    cliffPbr.roughness,
    barkPbr.albedo,
    barkPbr.normal,
    pineAtlas.albedo,
    pineAtlas.normal,
    tireNormal,
    carbonPbr.albedo,
    carbonPbr.normal,
    flakeNormal,
    fogTex,
    whiteHaloTex,
    redHaloTex,
    roadReflectWhiteTex,
    roadReflectRedTex,
    shadowTex,
    roadSnowTex,
    snowFlakeTex,
    cloudNoiseTex,
  ];

  const skyDome = createDynamicSkyMaterial(cloudNoiseTex);

  // Photorealistic alpine tarmac with aggregate micro-normal & realistic tire-wear roughness
  const asphalt = new THREE.MeshStandardMaterial({
    map: asphaltPbr.albedo,
    roughnessMap: asphaltPbr.roughness,
    normalMap: asphaltPbr.normal,
    normalScale: new THREE.Vector2(0.88, 0.88),
    roughness: 0.94,
    metalness: 0.04,
    envMapIntensity: 0.34,
  });

  const guardrail = new THREE.MeshStandardMaterial({
    color: COLORS.GUARDRAIL_STEEL,
    metalness: 0.72,
    roughness: 0.38,
    envMapIntensity: 0.72,
  });

  const guardrailPost = new THREE.MeshStandardMaterial({
    color: 0x3b4459,
    metalness: 0.54,
    roughness: 0.58,
  });

  const cliff = new THREE.MeshStandardMaterial({
    map: cliffPbr.albedo,
    normalMap: cliffPbr.normal,
    normalScale: new THREE.Vector2(1.9, 1.9),
    roughnessMap: cliffPbr.roughness,
    roughness: 1.0,
    metalness: 0.02,
    vertexColors: true,
    envMapIntensity: 0.28,
  });

  // Sculpted roadside alpine granite boulders & talus outcrops (chiseled low-poly rock planes)
  const boulderRock = new THREE.MeshStandardMaterial({
    map: cliffPbr.albedo,
    normalMap: cliffPbr.normal,
    normalScale: new THREE.Vector2(1.6, 1.6),
    roughness: 0.92,
    metalness: 0.03,
    flatShading: true,
    envMapIntensity: 0.25,
  });

  // Distant 360-degree towering alpine mountain range backdrop
  const distantPeaks = new THREE.MeshStandardMaterial({
    color: 0x9aa8ba,
    roughness: 0.96,
    metalness: 0.02,
    vertexColors: true,
    flatShading: true,
    envMapIntensity: 0.2,
  });

  const pineTrunk = new THREE.MeshStandardMaterial({
    map: barkPbr.albedo,
    normalMap: barkPbr.normal,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughness: 0.94,
    metalness: 0.01,
  });

  const pineFoliage = new THREE.MeshStandardMaterial({
    map: pineAtlas.albedo,
    normalMap: pineAtlas.normal,
    normalScale: new THREE.Vector2(1.05, 1.05),
    alphaTest: 0.34,
    side: THREE.DoubleSide,
    vertexColors: true,
    roughness: 0.85,
    metalness: 0.02,
    envMapIntensity: 0.24,
  });

  const catEyeAmber = new THREE.MeshStandardMaterial({
    color: 0xffbf47,
    emissive: 0xffa629,
    emissiveIntensity: 1.45,
    roughness: 0.22,
    metalness: 0.18,
    toneMapped: false,
  });

  const catEyeWhite = new THREE.MeshStandardMaterial({
    color: 0xeaf4ff,
    emissive: 0xd6eaff,
    emissiveIntensity: 1.3,
    roughness: 0.22,
    metalness: 0.18,
    toneMapped: false,
  });

  const railReflectorRed = new THREE.MeshStandardMaterial({
    color: 0xff475e,
    emissive: 0xff2946,
    emissiveIntensity: 1.45,
    roughness: 0.22,
    metalness: 0.18,
    toneMapped: false,
  });

  // Car 1: Alpine GT-R (Silver-Ice Metallic automotive multi-coat lacquer with natural outdoor sky reflections)
  const playerPaint = new THREE.MeshPhysicalMaterial({
    color: COLORS.PLAYER_BODY,
    metalness: 0.42,
    roughness: 0.28,
    clearcoat: 0.65,
    clearcoatRoughness: 0.16,
    normalMap: flakeNormal,
    normalScale: new THREE.Vector2(0.035, 0.035),
    ior: 1.5,
    envMapIntensity: 0.68,
  });

  // Car 2: Vanguard SV (Range Rover-inspired Firenze Deep Metallic Crimson Red)
  const roverPaint = new THREE.MeshPhysicalMaterial({
    color: COLORS.ROVER_BODY,
    metalness: 0.38,
    roughness: 0.24,
    clearcoat: 0.78,
    clearcoatRoughness: 0.12,
    normalMap: flakeNormal,
    normalScale: new THREE.Vector2(0.03, 0.03),
    ior: 1.52,
    envMapIntensity: 0.72,
  });

  // Car 3: Noir W16 (Bugatti Veyron-inspired Deep Obsidian Jet Black Gloss Lacquer)
  const veyronPaint = new THREE.MeshPhysicalMaterial({
    color: COLORS.VEYRON_BODY,
    metalness: 0.46,
    roughness: 0.18,
    clearcoat: 0.88,
    clearcoatRoughness: 0.09,
    normalMap: flakeNormal,
    normalScale: new THREE.Vector2(0.025, 0.025),
    ior: 1.55,
    envMapIntensity: 0.82,
  });

  // Gloss piano black for Range Rover floating roof, blacked-out pillars, and luxury trim
  const pianoBlack = new THREE.MeshPhysicalMaterial({
    color: 0x0b0e14,
    metalness: 0.16,
    roughness: 0.12,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
    envMapIntensity: 0.74,
  });

  // Satin 2x2 woven carbon fiber for aero splitters, diffusers, GT wing, & Veyron panels
  const carbonFiber = new THREE.MeshStandardMaterial({
    map: carbonPbr.albedo,
    normalMap: carbonPbr.normal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    metalness: 0.28,
    roughness: 0.34,
    envMapIntensity: 0.6,
  });

  // Machined brushed aluminum for Veyron horseshoe grille, sweeping C-line & twin W16 roof scoops
  const brushedAluminum = new THREE.MeshStandardMaterial({
    color: 0xe2e8f2,
    metalness: 0.9,
    roughness: 0.2,
    envMapIntensity: 0.9,
  });

  const playerTrim = new THREE.MeshStandardMaterial({
    color: 0x161c28,
    metalness: 0.26,
    roughness: 0.48,
    envMapIntensity: 0.45,
  });

  const grilleDark = new THREE.MeshStandardMaterial({
    color: 0x0a0d14,
    metalness: 0.2,
    roughness: 0.82,
  });

  const interiorDark = new THREE.MeshStandardMaterial({
    color: 0x10141e,
    metalness: 0.06,
    roughness: 0.88,
  });

  const chromeAccent = new THREE.MeshStandardMaterial({
    color: 0xdce4f0,
    metalness: 0.88,
    roughness: 0.18,
    envMapIntensity: 0.85,
  });

  const brakeRotor = new THREE.MeshStandardMaterial({
    color: 0x9aa4b4,
    metalness: 0.84,
    roughness: 0.3,
    envMapIntensity: 0.6,
  });

  const brakeCaliper = new THREE.MeshStandardMaterial({
    color: 0xe02438,
    metalness: 0.36,
    roughness: 0.36,
  });

  const goldCaliper = new THREE.MeshStandardMaterial({
    color: 0xd99b26,
    metalness: 0.62,
    roughness: 0.28,
    envMapIntensity: 0.72,
  });

  const amberMarker = new THREE.MeshStandardMaterial({
    color: 0xffae34,
    emissive: 0xff941a,
    emissiveIntensity: 1.8,
    roughness: 0.18,
    metalness: 0.1,
    toneMapped: false,
  });

  const plateGlow = new THREE.MeshStandardMaterial({
    color: 0xf5f8ff,
    emissive: 0xddeaff,
    emissiveIntensity: 1.05,
    roughness: 0.45,
    metalness: 0.08,
  });

  // Natural smoked automotive glass with outdoor sky sheen
  const glassDark = new THREE.MeshPhysicalMaterial({
    color: 0x0c1422,
    metalness: 0.1,
    roughness: 0.09,
    clearcoat: 0.75,
    clearcoatRoughness: 0.08,
    envMapIntensity: 0.76,
  });

  const tireRubber = new THREE.MeshStandardMaterial({
    color: 0x14171f,
    normalMap: tireNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.88,
    metalness: 0.04,
  });

  const alloyRim = new THREE.MeshStandardMaterial({
    color: 0xd2dce8,
    metalness: 0.86,
    roughness: 0.2,
    envMapIntensity: 0.82,
  });

  const alloyRimDark = new THREE.MeshStandardMaterial({
    color: 0x262c38,
    metalness: 0.82,
    roughness: 0.24,
    envMapIntensity: 0.75,
  });

  const headlightEmissive = new THREE.MeshStandardMaterial({
    color: COLORS.HEADLIGHT_WHITE,
    emissive: COLORS.HEADLIGHT_WHITE,
    emissiveIntensity: 2.1,
    roughness: 0.12,
    metalness: 0.1,
    toneMapped: false,
  });

  const headlightCone = createSoftBeamMaterial(0xfff6e5, 0xcadbf7, 0.19);
  const oncomingBeamCone = createSoftBeamMaterial(0xfff4e0, 0xc8daf5, 0.22);

  const playerTaillight = new THREE.MeshStandardMaterial({
    color: COLORS.TAILLIGHT_RED,
    emissive: COLORS.TAILLIGHT_RED,
    emissiveIntensity: 1.7,
    roughness: 0.14,
    metalness: 0.1,
    toneMapped: false,
  });

  const trafficTaillight = new THREE.MeshStandardMaterial({
    color: COLORS.TAILLIGHT_RED,
    emissive: COLORS.TAILLIGHT_RED,
    emissiveIntensity: 1.9,
    roughness: 0.14,
    metalness: 0.1,
    toneMapped: false,
  });

  const headlightHalo = new THREE.MeshBasicMaterial({
    map: whiteHaloTex,
    transparent: true,
    opacity: 0.44,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });

  const taillightHalo = new THREE.MeshBasicMaterial({
    map: redHaloTex,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });

  const roadReflectWhite = new THREE.MeshBasicMaterial({
    map: roadReflectWhiteTex,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const roadReflectRed = new THREE.MeshBasicMaterial({
    map: roadReflectRedTex,
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const playerRoadReflectRed = new THREE.MeshBasicMaterial({
    map: roadReflectRedTex,
    transparent: true,
    opacity: 0.3,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const nitroFlameOuter = new THREE.MeshBasicMaterial({
    color: COLORS.NITRO_FLAME,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });

  const nitroFlameCore = new THREE.MeshBasicMaterial({
    color: 0xe6f8ff,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });

  const fogParticle = new THREE.PointsMaterial({
    map: fogTex,
    size: 15.0,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
    blending: THREE.NormalBlending,
    color: 0x8da4d4,
    fog: false,
  });

  const rainStreak = new THREE.LineBasicMaterial({
    color: 0xc2d8fa,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const snowParticle = new THREE.PointsMaterial({
    map: snowFlakeTex,
    size: 0.42,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    color: 0xeaf4ff,
  });

  const roadSnowPatch = new THREE.MeshStandardMaterial({
    map: roadSnowTex,
    transparent: true,
    roughness: 0.42,
    metalness: 0.08,
    envMapIntensity: 0.95,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const sparkParticle = new THREE.MeshBasicMaterial({
    color: COLORS.SPARK_ORANGE,
    transparent: true,
    opacity: 0.98,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });

  const explosionFire = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });

  const explosionSmoke = new THREE.MeshBasicMaterial({
    color: 0x22262e,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });

  const explosionDebris = new THREE.MeshStandardMaterial({
    color: 0x20242c,
    emissive: 0xff5a12,
    emissiveIntensity: 0.65,
    metalness: 0.55,
    roughness: 0.48,
  });

  const explosionRing = new THREE.MeshBasicMaterial({
    color: 0xffa63a,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });

  const trafficPalette = [
    0x243858, // Deep alpine slate blue
    0x822230, // Crimson garnet
    0x4c5666, // Titanium graphite
    0x214542, // Alpine forest teal
    0x9aa4b2, // Matte silver
    0x5d4a3a, // Warm bronze
  ];

  const trafficPaints = trafficPalette.map(
    (hex) =>
      new THREE.MeshPhysicalMaterial({
        color: hex,
        metalness: 0.3,
        roughness: 0.36,
        clearcoat: 0.42,
        clearcoatRoughness: 0.22,
        envMapIntensity: 0.52,
      }),
  );

  const allMaterials: THREE.Material[] = [
    skyDome,
    asphalt,
    guardrail,
    guardrailPost,
    cliff,
    boulderRock,
    distantPeaks,
    pineTrunk,
    pineFoliage,
    catEyeAmber,
    catEyeWhite,
    railReflectorRed,
    playerPaint,
    roverPaint,
    veyronPaint,
    pianoBlack,
    carbonFiber,
    brushedAluminum,
    playerTrim,
    grilleDark,
    interiorDark,
    chromeAccent,
    brakeRotor,
    brakeCaliper,
    goldCaliper,
    amberMarker,
    plateGlow,
    glassDark,
    tireRubber,
    alloyRim,
    alloyRimDark,
    headlightEmissive,
    headlightCone,
    oncomingBeamCone,
    playerTaillight,
    trafficTaillight,
    taillightHalo,
    headlightHalo,
    roadReflectWhite,
    roadReflectRed,
    playerRoadReflectRed,
    nitroFlameOuter,
    nitroFlameCore,
    contactShadow,
    fogParticle,
    rainStreak,
    snowParticle,
    roadSnowPatch,
    sparkParticle,
    explosionFire,
    explosionSmoke,
    explosionDebris,
    explosionRing,
    ...trafficPaints,
  ];

  return {
    skyDome,
    asphalt,
    guardrail,
    guardrailPost,
    cliff,
    boulderRock,
    distantPeaks,
    pineTrunk,
    pineFoliage,
    catEyeAmber,
    catEyeWhite,
    railReflectorRed,
    playerPaint,
    roverPaint,
    veyronPaint,
    pianoBlack,
    carbonFiber,
    brushedAluminum,
    playerTrim,
    grilleDark,
    interiorDark,
    chromeAccent,
    brakeRotor,
    brakeCaliper,
    goldCaliper,
    amberMarker,
    plateGlow,
    glassDark,
    tireRubber,
    alloyRim,
    alloyRimDark,
    headlightEmissive,
    headlightCone,
    oncomingBeamCone,
    playerTaillight,
    trafficTaillight,
    taillightHalo,
    headlightHalo,
    roadReflectWhite,
    roadReflectRed,
    playerRoadReflectRed,
    nitroFlameOuter,
    nitroFlameCore,
    contactShadow,
    fogParticle,
    rainStreak,
    snowParticle,
    roadSnowPatch,
    sparkParticle,
    explosionFire,
    explosionSmoke,
    explosionDebris,
    explosionRing,
    trafficPaints,
    dispose: () => {
      for (const tex of textures) tex.dispose();
      for (const mat of allMaterials) mat.dispose();
    },
  };
}
