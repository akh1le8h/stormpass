import * as THREE from 'three';
import { COLORS } from './constants';

export interface MaterialLibrary {
  asphalt: THREE.MeshStandardMaterial;
  guardrail: THREE.MeshStandardMaterial;
  guardrailPost: THREE.MeshStandardMaterial;
  cliff: THREE.MeshStandardMaterial;
  shoulderGround: THREE.MeshStandardMaterial;
  pineTrunk: THREE.MeshStandardMaterial;
  pineFoliage: THREE.MeshStandardMaterial;
  playerPaint: THREE.MeshPhysicalMaterial;
  playerTrim: THREE.MeshStandardMaterial;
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
  nitroFlame: THREE.MeshBasicMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  fogParticle: THREE.PointsMaterial;
  sparkParticle: THREE.MeshBasicMaterial;
  trafficPaints: THREE.MeshPhysicalMaterial[];
  dispose: () => void;
}

function createWetAsphaltTextures(maxAnisotropy: number): {
  albedo: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const width = 1024;
  const height = 1024;

  // Albedo canvas
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = width;
  colorCanvas.height = height;
  const ctx = colorCanvas.getContext('2d')!;

  // Base wet dark slate asphalt
  ctx.fillStyle = '#141926';
  ctx.fillRect(0, 0, width, height);

  // Subtle asphalt grain + damp vertical wheel-track sheen bands
  for (let i = 0; i < 14000; i++) {
    const x = Math.random() * width;
    const y = Math.random() * height;
    const v = 16 + Math.floor(Math.random() * 20);
    ctx.fillStyle = `rgba(${v}, ${v + 4}, ${v + 12}, 0.28)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle darker wet tire tracks in each of the 4 lanes
  // Road width is 16m: u in [-8, +8] -> x in [0, 1024]
  // Lane centers: -5.25, -1.75, +1.75, +5.25
  const uToPx = (u: number) => ((u + 8.0) / 16.0) * width;
  const laneCenters = [-5.25, -1.75, 1.75, 5.25];
  for (const lc of laneCenters) {
    for (const trackOffset of [-0.65, 0.65]) {
      const cx = uToPx(lc + trackOffset);
      const grad = ctx.createLinearGradient(cx - 24, 0, cx + 24, 0);
      grad.addColorStop(0, 'rgba(6, 9, 18, 0)');
      grad.addColorStop(0.5, 'rgba(6, 9, 18, 0.36)');
      grad.addColorStop(1, 'rgba(6, 9, 18, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(cx - 24, 0, 48, height);
    }
  }

  // Crisp solid white shoulder edge lines at u = -7.05 and u = +7.05
  ctx.fillStyle = '#cbd8ee';
  const leftEdge = uToPx(-7.05);
  const rightEdge = uToPx(7.05);
  ctx.fillRect(leftEdge - 4, 0, 8, height);
  ctx.fillRect(rightEdge - 4, 0, 8, height);

  // Reflective double-yellow center divider separating oncoming vs forward traffic at u = 0
  ctx.fillStyle = '#e5a93b';
  const centerPx = uToPx(0);
  ctx.fillRect(centerPx - 10, 0, 6, height);
  ctx.fillRect(centerPx + 4, 0, 6, height);

  // Dashed lane dividers between lane 0/1 (u = -3.5) and lane 2/3 (u = +3.5)
  ctx.fillStyle = '#dde9ff';
  const dashCount = 4;
  const dashCycle = height / dashCount;
  const dashLen = dashCycle * 0.44;
  for (const dividerU of [-3.5, 3.5]) {
    const px = uToPx(dividerU);
    for (let d = 0; d < dashCount; d++) {
      ctx.fillRect(px - 4, d * dashCycle + 22, 8, dashLen);
    }
  }

  const albedo = new THREE.CanvasTexture(colorCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.ClampToEdgeWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.anisotropy = maxAnisotropy;

  // Roughness map (linear space): lower values (darker) = wetter, shinier asphalt
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 512;
  roughCanvas.height = 512;
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = '#686868'; // ~0.41 base damp roughness
  rctx.fillRect(0, 0, 512, 512);

  // Glossy wet puddle patches & tire tracks
  for (let i = 0; i < 60; i++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    const rx = 20 + Math.random() * 65;
    const ry = 40 + Math.random() * 140;
    const g = rctx.createRadialGradient(px, py, 2, px, py, Math.max(rx, ry));
    g.addColorStop(0, 'rgba(32, 32, 32, 0.72)'); // ~0.12 super wet
    g.addColorStop(1, 'rgba(104, 104, 104, 0)');
    rctx.fillStyle = g;
    rctx.fillRect(px - rx, py - ry, rx * 2, ry * 2);
  }

  // Painted lines slightly glossier so headlights catch them
  rctx.fillStyle = '#303030';
  rctx.fillRect(250, 0, 12, 512);
  rctx.fillRect(((3.5 + 8) / 16) * 512 - 3, 0, 6, 512);
  rctx.fillRect(((-3.5 + 8) / 16) * 512 - 3, 0, 6, 512);

  const roughness = new THREE.CanvasTexture(roughCanvas);
  roughness.colorSpace = THREE.NoColorSpace;
  roughness.wrapS = THREE.ClampToEdgeWrapping;
  roughness.wrapT = THREE.RepeatWrapping;
  roughness.anisotropy = maxAnisotropy;

  return { albedo, roughness };
}

function createRadialGlowTexture(
  innerColor: string,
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
  grad.addColorStop(0.35, innerColor);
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
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
  grad.addColorStop(0.65, 'rgba(0, 0, 0, 0.45)');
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
  const { albedo: asphaltAlbedo, roughness: asphaltRoughness } =
    createWetAsphaltTextures(maxAnisotropy);
  const fogTex = createRadialGlowTexture(
    'rgba(145, 172, 224, 0.34)',
    'rgba(13, 19, 38, 0)',
    128,
  );
  const whiteHaloTex = createRadialGlowTexture(
    'rgba(244, 249, 255, 0.95)',
    'rgba(180, 215, 255, 0)',
    128,
  );
  const redHaloTex = createRadialGlowTexture(
    'rgba(255, 45, 72, 0.92)',
    'rgba(255, 20, 48, 0)',
    128,
  );
  const shadowTex = createContactShadowTexture();

  const textures: THREE.Texture[] = [
    asphaltAlbedo,
    asphaltRoughness,
    fogTex,
    whiteHaloTex,
    redHaloTex,
    shadowTex,
  ];

  const asphalt = new THREE.MeshStandardMaterial({
    map: asphaltAlbedo,
    roughnessMap: asphaltRoughness,
    roughness: 0.72,
    metalness: 0.18,
    envMapIntensity: 1.35,
  });

  const guardrail = new THREE.MeshStandardMaterial({
    color: COLORS.GUARDRAIL_STEEL,
    metalness: 0.82,
    roughness: 0.32,
    envMapIntensity: 1.1,
  });

  const guardrailPost = new THREE.MeshStandardMaterial({
    color: 0x3b4459,
    metalness: 0.65,
    roughness: 0.58,
  });

  const cliff = new THREE.MeshStandardMaterial({
    color: COLORS.CLIFF_BASE,
    roughness: 0.92,
    metalness: 0.04,
    flatShading: true,
    vertexColors: true,
  });

  const shoulderGround = new THREE.MeshStandardMaterial({
    color: 0x121826,
    roughness: 0.9,
    metalness: 0.05,
    flatShading: true,
  });

  const pineTrunk = new THREE.MeshStandardMaterial({
    color: 0x261d19,
    roughness: 0.94,
    metalness: 0.0,
    flatShading: true,
  });

  const pineFoliage = new THREE.MeshStandardMaterial({
    color: 0xffffff, // Tinted per instance via InstancedMesh.setColorAt
    roughness: 0.86,
    metalness: 0.02,
    flatShading: true,
  });

  const playerPaint = new THREE.MeshPhysicalMaterial({
    color: COLORS.PLAYER_BODY,
    metalness: 0.78,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.3,
  });

  const playerTrim = new THREE.MeshStandardMaterial({
    color: COLORS.PLAYER_ACCENT,
    metalness: 0.35,
    roughness: 0.56,
  });

  const glassDark = new THREE.MeshPhysicalMaterial({
    color: 0x0b1220,
    metalness: 0.15,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.5,
  });

  const tireRubber = new THREE.MeshStandardMaterial({
    color: 0x12141a,
    roughness: 0.88,
    metalness: 0.04,
  });

  const alloyRim = new THREE.MeshStandardMaterial({
    color: 0xb9c7db,
    metalness: 0.92,
    roughness: 0.18,
  });

  const headlightEmissive = new THREE.MeshStandardMaterial({
    color: COLORS.HEADLIGHT_WHITE,
    emissive: COLORS.HEADLIGHT_WHITE,
    emissiveIntensity: 3.4,
    roughness: 0.1,
    metalness: 0.1,
    toneMapped: false,
  });

  const headlightCone = new THREE.MeshBasicMaterial({
    color: COLORS.HEADLIGHT_CONE,
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const oncomingBeamCone = new THREE.MeshBasicMaterial({
    color: COLORS.HEADLIGHT_CONE,
    transparent: true,
    opacity: 0.18,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const playerTaillight = new THREE.MeshStandardMaterial({
    color: COLORS.TAILLIGHT_RED,
    emissive: COLORS.TAILLIGHT_RED,
    emissiveIntensity: 2.0,
    roughness: 0.15,
    metalness: 0.1,
    toneMapped: false,
  });

  const trafficTaillight = new THREE.MeshStandardMaterial({
    color: COLORS.TAILLIGHT_RED,
    emissive: COLORS.TAILLIGHT_RED,
    emissiveIntensity: 2.8,
    roughness: 0.15,
    metalness: 0.1,
    toneMapped: false,
  });

  const headlightHalo = new THREE.MeshBasicMaterial({
    map: whiteHaloTex,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });

  const taillightHalo = new THREE.MeshBasicMaterial({
    map: redHaloTex,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });

  const nitroFlame = new THREE.MeshBasicMaterial({
    color: COLORS.NITRO_FLAME,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });

  const fogParticle = new THREE.PointsMaterial({
    map: fogTex,
    size: 13.5,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    blending: THREE.NormalBlending,
    color: 0x768dc4,
    fog: false,
  });

  const sparkParticle = new THREE.MeshBasicMaterial({
    color: COLORS.SPARK_ORANGE,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });

  // Curated realistic storm-dusk traffic paint finishes
  const trafficPalette = [
    0x27344a, // Slate navy
    0x6e242f, // Deep burgundy
    0x4d5866, // Storm graphite
    0x284342, // Alpine pine metallic
    0x8a95a6, // Steel silver
    0x5e4938, // Bronze charcoal
  ];

  const trafficPaints = trafficPalette.map(
    (hex) =>
      new THREE.MeshPhysicalMaterial({
        color: hex,
        metalness: 0.68,
        roughness: 0.28,
        clearcoat: 0.85,
        clearcoatRoughness: 0.14,
      }),
  );

  const allMaterials: THREE.Material[] = [
    asphalt,
    guardrail,
    guardrailPost,
    cliff,
    shoulderGround,
    pineTrunk,
    pineFoliage,
    playerPaint,
    playerTrim,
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
    nitroFlame,
    contactShadow,
    fogParticle,
    sparkParticle,
    ...trafficPaints,
  ];

  return {
    asphalt,
    guardrail,
    guardrailPost,
    cliff,
    shoulderGround,
    pineTrunk,
    pineFoliage,
    playerPaint,
    playerTrim,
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
    nitroFlame,
    contactShadow,
    fogParticle,
    sparkParticle,
    trafficPaints,
    dispose: () => {
      for (const tex of textures) tex.dispose();
      for (const mat of allMaterials) mat.dispose();
    },
  };
}
