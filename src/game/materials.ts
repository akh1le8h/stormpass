import * as THREE from 'three';
import { COLORS } from './constants';

export interface MaterialLibrary {
  skyDome: THREE.MeshBasicMaterial;
  asphalt: THREE.MeshStandardMaterial;
  guardrail: THREE.MeshStandardMaterial;
  guardrailPost: THREE.MeshStandardMaterial;
  cliff: THREE.MeshStandardMaterial;
  pineTrunk: THREE.MeshStandardMaterial;
  pineFoliage: THREE.MeshStandardMaterial;
  catEyeAmber: THREE.MeshStandardMaterial;
  catEyeWhite: THREE.MeshStandardMaterial;
  railReflectorRed: THREE.MeshStandardMaterial;
  playerPaint: THREE.MeshPhysicalMaterial;
  playerTrim: THREE.MeshStandardMaterial;
  grilleDark: THREE.MeshStandardMaterial;
  chromeAccent: THREE.MeshStandardMaterial;
  brakeCaliper: THREE.MeshStandardMaterial;
  plateGlow: THREE.MeshStandardMaterial;
  glassDark: THREE.MeshPhysicalMaterial;
  tireRubber: THREE.MeshStandardMaterial;
  alloyRim: THREE.MeshStandardMaterial;
  headlightEmissive: THREE.MeshStandardMaterial;
  headlightCone: THREE.MeshBasicMaterial;
  oncomingBeamCone: THREE.MeshBasicMaterial;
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
  sparkParticle: THREE.MeshBasicMaterial;
  trafficPaints: THREE.MeshPhysicalMaterial[];
  dispose: () => void;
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
      // Sobel 3x3 gradient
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

/** Deterministic tileable value noise for realistic rain puddles and granite crags. */
function hash2D(ix: number, iy: number, period: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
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

function createWetAsphaltPBR(maxAnisotropy: number): {
  albedo: THREE.CanvasTexture;
  roughness: THREE.DataTexture;
  normal: THREE.DataTexture;
} {
  const albedoSize = 1024;
  const mapSize = 512;

  // 1. Synchronized Puddle Mask + Asphalt Aggregate Heightfield (512x512)
  const heights = new Float32Array(mapSize * mapSize);
  const roughData = new Uint8Array(mapSize * mapSize * 4);
  const puddleMask = new Float32Array(mapSize * mapSize);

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

      // Multi-octave tileable puddle noise
      const n1 = tileableNoise(u, v, 5);
      const n2 = tileableNoise(u, v, 11);
      const puddleBase = n1 * 0.68 + n2 * 0.32;

      // Wheel tracks hold slightly more standing water
      let trackWetness = 0;
      for (const lc of laneCentersU) {
        const dLeft = Math.abs(u - (lc - 0.042));
        const dRight = Math.abs(u - (lc + 0.042));
        const d = Math.min(dLeft, dRight);
        if (d < 0.032) {
          trackWetness = Math.max(trackWetness, (1 - d / 0.032) * 0.24);
        }
      }

      // Smooth puddle pool factor [0..1], where 1 = mirror-smooth standing rain puddle
      const rawWet = puddleBase + trackWetness;
      const puddle = THREE.MathUtils.smoothstep(rawWet, 0.56, 0.78);
      puddleMask[y * mapSize + x] = puddle;

      // Fine asphalt stone aggregate + subtle longitudinal ruts (flattened inside puddles!)
      const microGrain = hash2D(x, y, mapSize);
      const medGrain = tileableNoise(u, v, 64);
      const asphaltHeight =
        (microGrain * 0.55 + medGrain * 0.45) * (1.0 - puddle * 0.92);
      heights[y * mapSize + x] = asphaltHeight;

      // Roughness: standing puddles ~0.07 (mirror wet), damp tracks ~0.26, rough tarmac ~0.58
      const roughVal =
        0.58 * (1 - puddle) * (1 - trackWetness * 1.1) +
        0.07 * puddle +
        (microGrain - 0.5) * 0.06 * (1 - puddle);
      const byte = Math.max(14, Math.min(220, Math.round(roughVal * 255)));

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
    1.15,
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

  // 2. High-res Albedo Canvas (1024x1024) matching puddle darken + road markings
  const canvas = document.createElement('canvas');
  canvas.width = albedoSize;
  canvas.height = albedoSize;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#151b28';
  ctx.fillRect(0, 0, albedoSize, albedoSize);

  // Darken standing puddle zones realistically (wet stone is darker)
  const imgData = ctx.getImageData(0, 0, albedoSize, albedoSize);
  const px = imgData.data;
  for (let y = 0; y < albedoSize; y++) {
    const sy = Math.min(mapSize - 1, y >> 1);
    for (let x = 0; x < albedoSize; x++) {
      const sx = Math.min(mapSize - 1, x >> 1);
      const puddle = puddleMask[sy * mapSize + sx];
      const grain = ((x * 37 + y * 91) ^ (x * y)) & 15;
      const wetDarken = 1.0 - puddle * 0.42;
      const baseR = (22 + grain * 0.7) * wetDarken;
      const baseG = (28 + grain * 0.8) * wetDarken;
      const baseB = (41 + grain * 1.0) * wetDarken;
      const i = (y * albedoSize + x) * 4;
      px[i] = baseR;
      px[i + 1] = baseG;
      px[i + 2] = baseB;
      px[i + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);

  // Subtle longitudinal tar seal seams
  const uToPx = (u: number) => ((u + 8.0) / 16.0) * albedoSize;
  ctx.strokeStyle = 'rgba(7, 10, 18, 0.55)';
  ctx.lineWidth = 3;
  for (const seamU of [-3.5, 0, 3.5]) {
    const sx = uToPx(seamU);
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, albedoSize);
    ctx.stroke();
  }

  // Solid reflective white shoulder edge stripes at u = ±7.05m
  ctx.fillStyle = 'rgba(218, 230, 248, 0.9)';
  ctx.fillRect(uToPx(-7.05) - 4, 0, 8, albedoSize);
  ctx.fillRect(uToPx(7.05) - 4, 0, 8, albedoSize);

  // Double-yellow alpine highway center divider at u = 0
  ctx.fillStyle = 'rgba(234, 174, 58, 0.94)';
  const centerPx = uToPx(0);
  ctx.fillRect(centerPx - 11, 0, 6, albedoSize);
  ctx.fillRect(centerPx + 5, 0, 6, albedoSize);

  // Crisp dashed white lane lines at u = -3.5 and u = +3.5
  ctx.fillStyle = 'rgba(228, 239, 255, 0.92)';
  const dashCount = 4;
  const dashCycle = albedoSize / dashCount;
  const dashLen = dashCycle * 0.42;
  for (const dividerU of [-3.5, 3.5]) {
    const lx = uToPx(dividerU);
    for (let d = 0; d < dashCount; d++) {
      ctx.fillRect(lx - 4, d * dashCycle + 26, 8, dashLen);
    }
  }

  // Slight weathered abrasion across paint markings for realism
  for (let i = 0; i < 650; i++) {
    const rx = Math.random() * albedoSize;
    const ry = Math.random() * albedoSize;
    ctx.fillStyle = 'rgba(18, 24, 36, 0.25)';
    ctx.fillRect(rx, ry, 3, 2);
  }

  const albedo = new THREE.CanvasTexture(canvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.ClampToEdgeWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.anisotropy = maxAnisotropy;

  return { albedo, roughness, normal };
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
      // Layered alpine granite strata + angular fractures
      const strata = tileableNoise(u, v * 2.2, 6);
      const cracks = Math.abs(tileableNoise(u, v, 14) * 2 - 1);
      const fine = tileableNoise(u, v, 32);
      const h = strata * 0.52 + cracks * 0.32 + fine * 0.16;
      heights[y * size + x] = h;

      // Wet rain-slicked streaks on dark slate granite
      const dampStreak = THREE.MathUtils.smoothstep(
        tileableNoise(u * 2.0, v * 0.5, 8),
        0.52,
        0.82,
      );
      const roughByte = Math.round(
        (0.88 - dampStreak * 0.42 + (fine - 0.5) * 0.1) * 255,
      );
      const idx = (y * size + x) * 4;
      roughData[idx] = roughByte;
      roughData[idx + 1] = roughByte;
      roughData[idx + 2] = roughByte;
      roughData[idx + 3] = 255;

      // Mineral granite albedo modulated by vertex colors on cliff mesh
      const rockTone = 148 + h * 78 - dampStreak * 28;
      img.data[idx] = Math.min(255, rockTone * 0.92);
      img.data[idx + 1] = Math.min(255, rockTone * 0.98);
      img.data[idx + 2] = Math.min(255, rockTone * 1.12);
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
    2.6,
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

function createSkyDomeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Vertical gradient from deep midnight storm zenith -> brooding dusk clouds -> fog horizon
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#040712');
  grad.addColorStop(0.28, '#091024');
  grad.addColorStop(0.45, '#132042'); // Distant storm cloud band glowing dimly with moonlight
  grad.addColorStop(0.54, '#0d1326'); // Exact match to FogExp2 horizon
  grad.addColorStop(1.0, '#0d1326');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle backlit storm cloud wisps near upper horizon
  for (let i = 0; i < 48; i++) {
    const cx = Math.random() * 512;
    const cy = 125 + Math.random() * 130;
    const rx = 50 + Math.random() * 110;
    const ry = 10 + Math.random() * 24;
    const cg = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx);
    cg.addColorStop(0, 'rgba(62, 88, 148, 0.14)');
    cg.addColorStop(1, 'rgba(13, 19, 38, 0)');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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
  const grad = ctx.createRadialGradient(64, 64, 12, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.92)');
  grad.addColorStop(0.62, 'rgba(0, 0, 0, 0.5)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMaterialLibrary(
  renderer: THREE.WebGLRenderer,
): MaterialLibrary {
  const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const asphaltPbr = createWetAsphaltPBR(maxAnisotropy);
  const cliffPbr = createGraniteCliffPBR(maxAnisotropy);
  const skyTex = createSkyDomeTexture();

  const fogTex = createRadialGlowTexture(
    'rgba(130, 160, 215, 0.28)',
    'rgba(90, 118, 178, 0.14)',
    'rgba(13, 19, 38, 0)',
    128,
  );
  const whiteHaloTex = createRadialGlowTexture(
    'rgba(250, 253, 255, 1.0)',
    'rgba(210, 232, 255, 0.5)',
    'rgba(180, 215, 255, 0)',
    128,
  );
  const redHaloTex = createRadialGlowTexture(
    'rgba(255, 55, 82, 1.0)',
    'rgba(255, 22, 48, 0.45)',
    'rgba(255, 10, 32, 0)',
    128,
  );
  const roadReflectWhiteTex = createRadialGlowTexture(
    'rgba(225, 240, 255, 0.55)',
    'rgba(180, 210, 255, 0.2)',
    'rgba(120, 165, 255, 0)',
    128,
  );
  const roadReflectRedTex = createRadialGlowTexture(
    'rgba(255, 36, 62, 0.58)',
    'rgba(255, 20, 44, 0.22)',
    'rgba(180, 10, 24, 0)',
    128,
  );
  const shadowTex = createContactShadowTexture();

  const textures: THREE.Texture[] = [
    asphaltPbr.albedo,
    asphaltPbr.roughness,
    asphaltPbr.normal,
    cliffPbr.albedo,
    cliffPbr.normal,
    cliffPbr.roughness,
    skyTex,
    fogTex,
    whiteHaloTex,
    redHaloTex,
    roadReflectWhiteTex,
    roadReflectRedTex,
    shadowTex,
  ];

  const skyDome = new THREE.MeshBasicMaterial({
    map: skyTex,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });

  const asphalt = new THREE.MeshStandardMaterial({
    map: asphaltPbr.albedo,
    roughnessMap: asphaltPbr.roughness,
    normalMap: asphaltPbr.normal,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 1.0, // Controlled directly by roughnessMap (0.07 puddles -> 0.58 tarmac)
    metalness: 0.22,
    envMapIntensity: 1.85,
  });

  const guardrail = new THREE.MeshStandardMaterial({
    color: COLORS.GUARDRAIL_STEEL,
    metalness: 0.86,
    roughness: 0.26,
    envMapIntensity: 1.35,
  });

  const guardrailPost = new THREE.MeshStandardMaterial({
    color: 0x3b4459,
    metalness: 0.68,
    roughness: 0.52,
  });

  const cliff = new THREE.MeshStandardMaterial({
    map: cliffPbr.albedo,
    normalMap: cliffPbr.normal,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: cliffPbr.roughness,
    roughness: 1.0,
    metalness: 0.06,
    vertexColors: true,
    envMapIntensity: 0.75,
  });

  const pineTrunk = new THREE.MeshStandardMaterial({
    color: 0x241b17,
    roughness: 0.94,
    metalness: 0.0,
  });

  const pineFoliage = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.84,
    metalness: 0.04,
    flatShading: true,
  });

  // Retroreflective cat-eye studs & guardrail reflectors (bright enough to trigger subtle HDR bloom)
  const catEyeAmber = new THREE.MeshStandardMaterial({
    color: 0xffbf47,
    emissive: 0xffa629,
    emissiveIntensity: 2.2,
    roughness: 0.15,
    metalness: 0.2,
    toneMapped: false,
  });

  const catEyeWhite = new THREE.MeshStandardMaterial({
    color: 0xeaf4ff,
    emissive: 0xd6eaff,
    emissiveIntensity: 1.85,
    roughness: 0.15,
    metalness: 0.2,
    toneMapped: false,
  });

  const railReflectorRed = new THREE.MeshStandardMaterial({
    color: 0xff475e,
    emissive: 0xff2946,
    emissiveIntensity: 2.0,
    roughness: 0.15,
    metalness: 0.2,
    toneMapped: false,
  });

  const playerPaint = new THREE.MeshPhysicalMaterial({
    color: COLORS.PLAYER_BODY,
    metalness: 0.82,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.6,
  });

  const playerTrim = new THREE.MeshStandardMaterial({
    color: 0x141b2b,
    metalness: 0.42,
    roughness: 0.48,
  });

  const grilleDark = new THREE.MeshStandardMaterial({
    color: 0x090c14,
    metalness: 0.3,
    roughness: 0.78,
  });

  const chromeAccent = new THREE.MeshStandardMaterial({
    color: 0xe6eef9,
    metalness: 0.96,
    roughness: 0.12,
    envMapIntensity: 1.75,
  });

  const brakeCaliper = new THREE.MeshStandardMaterial({
    color: 0xd92338,
    metalness: 0.45,
    roughness: 0.35,
  });

  const plateGlow = new THREE.MeshStandardMaterial({
    color: 0xf5f8ff,
    emissive: 0xddeaff,
    emissiveIntensity: 1.3,
    roughness: 0.4,
    metalness: 0.1,
  });

  const glassDark = new THREE.MeshPhysicalMaterial({
    color: 0x080f1c,
    metalness: 0.2,
    roughness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.8,
  });

  const tireRubber = new THREE.MeshStandardMaterial({
    color: 0x101218,
    roughness: 0.86,
    metalness: 0.05,
  });

  const alloyRim = new THREE.MeshStandardMaterial({
    color: 0xc8d5e8,
    metalness: 0.94,
    roughness: 0.14,
    envMapIntensity: 1.5,
  });

  const headlightEmissive = new THREE.MeshStandardMaterial({
    color: COLORS.HEADLIGHT_WHITE,
    emissive: COLORS.HEADLIGHT_WHITE,
    emissiveIntensity: 3.2,
    roughness: 0.08,
    metalness: 0.1,
    toneMapped: false,
  });

  const headlightCone = new THREE.MeshBasicMaterial({
    color: COLORS.HEADLIGHT_CONE,
    transparent: true,
    opacity: 0.13,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const oncomingBeamCone = new THREE.MeshBasicMaterial({
    color: COLORS.HEADLIGHT_CONE,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const playerTaillight = new THREE.MeshStandardMaterial({
    color: COLORS.TAILLIGHT_RED,
    emissive: COLORS.TAILLIGHT_RED,
    emissiveIntensity: 2.2,
    roughness: 0.12,
    metalness: 0.1,
    toneMapped: false,
  });

  const trafficTaillight = new THREE.MeshStandardMaterial({
    color: COLORS.TAILLIGHT_RED,
    emissive: COLORS.TAILLIGHT_RED,
    emissiveIntensity: 2.6,
    roughness: 0.12,
    metalness: 0.1,
    toneMapped: false,
  });

  const headlightHalo = new THREE.MeshBasicMaterial({
    map: whiteHaloTex,
    transparent: true,
    opacity: 0.68,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });

  const taillightHalo = new THREE.MeshBasicMaterial({
    map: redHaloTex,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });

  const roadReflectWhite = new THREE.MeshBasicMaterial({
    map: roadReflectWhiteTex,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const roadReflectRed = new THREE.MeshBasicMaterial({
    map: roadReflectRedTex,
    transparent: true,
    opacity: 0.46,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const playerRoadReflectRed = new THREE.MeshBasicMaterial({
    map: roadReflectRedTex,
    transparent: true,
    opacity: 0.36,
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
    opacity: 0.72,
    depthWrite: false,
  });

  const fogParticle = new THREE.PointsMaterial({
    map: fogTex,
    size: 14.5,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    blending: THREE.NormalBlending,
    color: 0x768dc4,
    fog: false,
  });

  const rainStreak = new THREE.LineBasicMaterial({
    color: 0xbcd4f8,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const sparkParticle = new THREE.MeshBasicMaterial({
    color: COLORS.SPARK_ORANGE,
    transparent: true,
    opacity: 0.98,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });

  const trafficPalette = [
    0x202d42, // Midnight navy metallic
    0x691e2b, // Wine crimson metallic
    0x454f5e, // Wet titanium graphite
    0x1e3839, // Deep alpine emerald
    0x8c97a8, // Satin silver
    0x4f3e31, // Espresso bronze
  ];

  const trafficPaints = trafficPalette.map(
    (hex) =>
      new THREE.MeshPhysicalMaterial({
        color: hex,
        metalness: 0.76,
        roughness: 0.22,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.45,
      }),
  );

  const allMaterials: THREE.Material[] = [
    skyDome,
    asphalt,
    guardrail,
    guardrailPost,
    cliff,
    pineTrunk,
    pineFoliage,
    catEyeAmber,
    catEyeWhite,
    railReflectorRed,
    playerPaint,
    playerTrim,
    grilleDark,
    chromeAccent,
    brakeCaliper,
    plateGlow,
    glassDark,
    tireRubber,
    alloyRim,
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
    sparkParticle,
    ...trafficPaints,
  ];

  return {
    skyDome,
    asphalt,
    guardrail,
    guardrailPost,
    cliff,
    pineTrunk,
    pineFoliage,
    catEyeAmber,
    catEyeWhite,
    railReflectorRed,
    playerPaint,
    playerTrim,
    grilleDark,
    chromeAccent,
    brakeCaliper,
    plateGlow,
    glassDark,
    tireRubber,
    alloyRim,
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
    sparkParticle,
    trafficPaints,
    dispose: () => {
      for (const tex of textures) tex.dispose();
      for (const mat of allMaterials) mat.dispose();
    },
  };
}
