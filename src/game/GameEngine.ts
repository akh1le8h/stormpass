import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { AudioEngine } from './AudioEngine';
import { evaluateCollisions } from './collision';
import {
  CAMERA_CONFIG,
  COLORS,
  CYCLE,
  getCarSpec,
  HUD_EMIT_INTERVAL_MS,
  isCarUnlocked,
  PLAYER,
  ROAD,
  SCORING,
} from './constants';
import { EffectsManager } from './EffectsManager';
import { InputController } from './InputController';
import {
  type AlpineEnvironmentRig,
  createAlpineEnvironments,
  createMaterialLibrary,
  type MaterialLibrary,
} from './materials';
import {
  getDifficulty,
  getRoadCurvatureX,
  getRoadPitch,
  getRoadYaw,
} from './roadMath';
import { RoadTreadmill } from './RoadTreadmill';
import {
  getBestHighScore,
  loadHighScores,
  loadUserSettings,
  recordHighScore,
  saveUserSettings,
} from './storage';
import { TrafficManager } from './TrafficManager';
import type {
  CameraMode,
  CarId,
  GamePhase,
  HighScoreEntry,
  HudSnapshot,
  InputState,
  NearMissEvent,
  QualityPreset,
  TrafficCar,
} from './types';
import { createPlayerVehicle, type PlayerRig } from './vehicles';

const _camTargetPos = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _swapPos = new THREE.Vector3();
const _swapRot = new THREE.Euler();

/**
 * Fused AAA Cinematic Grading + ACES Filmic Tone Mapping + sRGB Output ShaderPass:
 * Eliminates a separate full-screen OutputPass framebuffer copy every frame while delivering
 * 100% identical photographic alpine grading, lens vignette, dynamic peripheral chromatic
 * aberration (with fast 1-tap branch during normal cruising), ACES Filmic tone mapping, and sRGB output.
 */
const CinematicOutputShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uNightFactor: { value: 0.0 },
    uChromatic: { value: 0.0 },
    uVignette: { value: 0.24 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uNightFactor;
    uniform float uChromatic;
    uniform float uVignette;
    varying vec2 vUv;

    void main() {
      vec2 centered = vUv - 0.5;
      float distSq = dot(centered, centered);
      float dist = sqrt(distSq);

      vec3 col;
      if (uChromatic > 0.0001) {
        vec2 offset = centered * (uChromatic * distSq);
        col.r = texture2D(tDiffuse, vUv + offset).r;
        col.g = texture2D(tDiffuse, vUv).g;
        col.b = texture2D(tDiffuse, vUv - offset).b;
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }

      // Subtle photographic alpine color grading (golden sunlit crispness in Day -> cool cinema grade at Night)
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 dayTint = mix(vec3(0.96, 0.99, 1.03), vec3(1.03, 1.01, 0.96), smoothstep(0.15, 0.85, lum));
      vec3 nightTint = mix(vec3(0.92, 0.96, 1.06), vec3(1.02, 1.03, 1.05), smoothstep(0.1, 0.8, lum));
      col *= mix(dayTint, nightTint, uNightFactor);

      // Gentle filmic vibrancy lift without oversaturation
      col = mix(vec3(lum), col, mix(1.07, 1.04, uNightFactor));

      // Subtle optical lens vignette
      float vig = 1.0 - smoothstep(0.46, 0.96, dist) * uVignette;
      col *= vig;

      gl_FragColor = vec4(max(col, 0.0), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
};

/**
 * Builds a sweeping 360-degree distant Dolomite / Alpine mountain range silhouette ring
 * surrounding the highway pass at ~275–335m radius for dramatic AAA horizon scale and depth.
 */
function buildDistantAlpineRangeGeometry(): THREE.BufferGeometry {
  const segs = 96;
  const baseRadius = 290;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const ang = t * Math.PI * 2;
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);

    // Multi-frequency jagged alpine peak profile
    const ridge1 = Math.sin(ang * 7.0 + 0.5) * 0.5 + 0.5;
    const ridge2 = Math.abs(Math.sin(ang * 13.0 - 1.2));
    const ridge3 = Math.abs(Math.cos(ang * 23.0 + 2.1));
    const peakHeight = 28 + ridge1 * 48 + ridge2 * 26 + ridge3 * 12;
    const rPeak = baseRadius + Math.sin(ang * 5.0) * 28;

    // Bottom skirt vertex
    positions.push(cosA * (rPeak + 20), -42, sinA * (rPeak + 20));
    colors.push(0.28, 0.34, 0.36);

    // Mid-slope vertex
    positions.push(cosA * (rPeak + 6), peakHeight * 0.48 - 10, sinA * (rPeak + 6));
    colors.push(0.46, 0.5, 0.54);

    // Jagged alpine summit crest vertex (high sunlit granite / glacial tip)
    const crestLift = THREE.MathUtils.smoothstep(peakHeight, 56, 102);
    positions.push(cosA * rPeak, peakHeight - 8, sinA * rPeak);
    colors.push(
      THREE.MathUtils.lerp(0.58, 0.88, crestLift),
      THREE.MathUtils.lerp(0.62, 0.92, crestLift),
      THREE.MathUtils.lerp(0.66, 0.97, crestLift),
    );
  }

  for (let i = 0; i < segs; i++) {
    const a0 = i * 3;
    const b0 = (i + 1) * 3;
    // Lower face (inward facing toward center of ring)
    indices.push(a0, a0 + 1, b0 + 1);
    indices.push(a0, b0 + 1, b0);
    // Upper face
    indices.push(a0 + 1, a0 + 2, b0 + 2);
    indices.push(a0 + 1, b0 + 2, b0 + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl =
      probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class GameEngine {
  private readonly container: HTMLElement;
  private readonly onHudUpdate: (snapshot: HudSnapshot) => void;
  private readonly isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer | null = null;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private gradePass: ShaderPass | null = null;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private envRig: AlpineEnvironmentRig | null = null;
  private activeEnvIsNight = false;
  private skyDomeGeo: THREE.SphereGeometry | null = null;
  private skyDomeMesh: THREE.Mesh | null = null;
  private distantPeaksGeo: THREE.BufferGeometry | null = null;
  private distantPeaksMesh: THREE.Mesh | null = null;
  private materials!: MaterialLibrary;
  private playerRig!: PlayerRig;
  private treadmill!: RoadTreadmill;
  private traffic!: TrafficManager;
  private effects!: EffectsManager;
  private audio = new AudioEngine();
  private input: InputController;

  private hemiLight!: THREE.HemisphereLight;
  private moonLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;

  // Game loop timing (strictly avoids deprecated THREE.Clock)
  private frameId = 0;
  private timeoutId = 0;
  private lastTimestamp = 0;
  private lastHudEmit = 0;
  private elapsedVisualTime = 0;
  private disposed = false;
  private pausedDirty = false;
  private lastAppliedNightFactor = -1;
  private readonly boundTick = (): void => {
    this.tick();
  };

  // User settings (auto-detected for Android/mobile + persisted)
  private touchControlsEnabled: boolean;
  private qualityPreset: QualityPreset;
  private selectedCarId: CarId; // Persisted unlocked car used to race
  private previewCarId: CarId; // Car currently rendered in 3D (can preview locked cars on menu)

  // Core simulation state
  private phase: GamePhase = 'attract';
  private cameraMode: CameraMode = 'chase';
  private distance = 0;
  private score = 0;
  private speed: number = PLAYER.BASE_CRUISE_SPEED;
  private lateralOffset: number = PLAYER.INITIAL_LANE_X;
  private lateralVelocity = 0;
  private steerAngle = 0;
  private slipAngle = 0;
  private snowSlideBias = 0;
  private chassisRoll = 0;
  private rollVelocity = 0;
  private chassisPitch = 0;
  private pitchVelocity = 0;
  private nitro = 0.5;
  private nitroActive = false;
  private isBraking = false;
  private isHandbraking = false;
  private isDrifting = false;
  private isWrongWay = false;
  private driftDirection: -1 | 0 | 1 = 0;
  private driftAngle = 0;
  private isScrapingRail = false;
  private railNearMissCooldown = 0;

  // Time-based Day (4 min) & Night (2 min) cycle + completed Day counter
  private runTimeSeconds = 0;
  private dayCount = 1;
  private daysCompleted = 0;
  private cyclePhaseProgress = 0;
  private nightFactor = 0;
  private onRoadSnow = false;
  private slipIntensity = 0;
  private readonly dayFogColor = new THREE.Color(COLORS.DAY_FOG_HEX);
  private readonly duskFogColor = new THREE.Color(0x7c5a68);
  private readonly nightFogColor = new THREE.Color(COLORS.SNOW_FOG_HEX);
  private readonly tempFogColor = new THREE.Color(COLORS.DAY_FOG_HEX);
  private readonly dayHemiSky = new THREE.Color(COLORS.DAY_SKY_HEMI_HEX);
  private readonly nightHemiSky = new THREE.Color(COLORS.SKY_HEMI_HEX);
  private readonly dayHemiGround = new THREE.Color(COLORS.DAY_GROUND_HEMI_HEX);
  private readonly nightHemiGround = new THREE.Color(COLORS.GROUND_HEMI_HEX);
  private readonly daySunColor = new THREE.Color(COLORS.DAY_SUN_KEY_HEX);
  private readonly nightMoonColor = new THREE.Color(COLORS.MOON_KEY_HEX);
  private readonly dayRimColor = new THREE.Color(COLORS.DAY_RIM_HEX);
  private readonly nightRimColor = new THREE.Color(COLORS.RIM_LIGHT_HEX);
  private readonly dayPeakTint = new THREE.Color(0xb2c3d6);
  private readonly nightPeakTint = new THREE.Color(0x283959);

  private combo = 1;
  private maxCombo = 1;
  private comboTimer = 0;
  private nearMissSeq = 0;
  private nearMissEvent: NearMissEvent | null = null;
  private nearMissDisplayTimer = 0;

  private shakeIntensity = 0;
  private crashTimer = 0;
  private showCrashOverlay = false;
  private crashedTrafficCar: TrafficCar | null = null;
  private readonly playerBlastPos = new THREE.Vector3();
  private readonly playerBlastVel = new THREE.Vector3();
  private readonly playerBlastSpin = new THREE.Vector3();
  private readonly trafficBlastVel = new THREE.Vector3();
  private readonly trafficBlastSpin = new THREE.Vector3();

  private currentFov: number = CAMERA_CONFIG.CHASE_BASE_FOV;
  private highScores: HighScoreEntry[] = [];
  private isNewRecord = false;
  private newRecordId: string | null = null;
  private webglError: string | null = null;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snapshot: HudSnapshot) => void,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.highScores = loadHighScores();

    const savedSettings = loadUserSettings();
    this.touchControlsEnabled = savedSettings.touchControls;
    this.qualityPreset = savedSettings.quality;
    this.selectedCarId = savedSettings.selectedCarId;
    this.previewCarId = savedSettings.selectedCarId;

    this.input = new InputController({
      onToggleCamera: () => this.toggleCameraMode(),
      onToggleMute: () => this.toggleMute(),
      onTogglePause: () => this.togglePause(),
      onPrimaryAction: () => {
        if (this.phase === 'attract') {
          if (isCarUnlocked(this.previewCarId, this.getBestScore())) {
            this.startNewRun();
          }
        } else if (this.phase === 'crashed' && this.showCrashOverlay) {
          this.startNewRun();
        }
      },
      onQuickRestart: () => {
        if (this.phase === 'crashed' || this.phase === 'paused') {
          this.startNewRun();
        }
      },
    });

    const ok = this.initThree();
    if (ok) {
      this.input.attach();
      window.addEventListener('resize', this.handleResize);
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
      this.resetToAttract();
      this.lastTimestamp = performance.now();
      this.scheduleNextFrame();
    } else {
      this.emitHudSnapshot(true);
    }
  }

  private getBestScore(): number {
    return getBestHighScore(this.highScores);
  }

  private getTargetPixelRatio(): number {
    if (this.isSoftwareGl) return 1;
    const dpr = window.devicePixelRatio || 1;
    return this.qualityPreset === 'high'
      ? Math.min(dpr, 2)
      : Math.min(dpr, 1.5);
  }

  private initThree(): boolean {
    try {
      const width = Math.max(1, this.container.clientWidth || window.innerWidth);
      const height = Math.max(
        1,
        this.container.clientHeight || window.innerHeight,
      );

      const renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.setSize(width, height);
      renderer.setPixelRatio(this.getTargetPixelRatio());
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.shadowMap.enabled =
        !this.isSoftwareGl && this.qualityPreset === 'high';
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.addEventListener(
        'webglcontextlost',
        this.handleContextLost,
      );
      renderer.domElement.addEventListener(
        'webglcontextrestored',
        this.handleContextRestored,
      );

      this.container.innerHTML = '';
      this.container.appendChild(renderer.domElement);
      this.renderer = renderer;

      // Scene + photorealistic alpine atmospheric fog
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(COLORS.DAY_FOG_HEX);
      scene.fog = new THREE.FogExp2(COLORS.DAY_FOG_HEX, 0.0029);
      this.scene = scene;

      // Outdoor Procedural Alpine Day & Night PMREM HDRI reflections (authentic sky/horizon IBL!)
      this.envRig = createAlpineEnvironments(renderer);
      scene.environment = this.envRig.dayEnv.texture;
      scene.environmentIntensity = 0.78;
      this.activeEnvIsNight = false;

      // Perspective Camera
      const camera = new THREE.PerspectiveCamera(
        CAMERA_CONFIG.CHASE_BASE_FOV,
        width / height,
        CAMERA_CONFIG.NEAR,
        CAMERA_CONFIG.FAR,
      );
      camera.position.set(PLAYER.INITIAL_LANE_X, 3.8, 8.2);
      camera.lookAt(PLAYER.INITIAL_LANE_X, 1.3, -24);
      this.camera = camera;

      // Balanced 3-point outdoor alpine lighting rig with crisp, wide-coverage 2048px soft shadows
      const hemi = new THREE.HemisphereLight(
        COLORS.DAY_SKY_HEMI_HEX,
        COLORS.DAY_GROUND_HEMI_HEX,
        1.08,
      );
      scene.add(hemi);
      this.hemiLight = hemi;

      const moonLight = new THREE.DirectionalLight(COLORS.DAY_SUN_KEY_HEX, 3.25);
      moonLight.position.set(-34, 24, 18);
      moonLight.target.position.set(0, 0, -22);
      moonLight.castShadow = !this.isSoftwareGl && this.qualityPreset === 'high';
      moonLight.shadow.mapSize.width = 2048;
      moonLight.shadow.mapSize.height = 2048;
      moonLight.shadow.camera.near = 4;
      moonLight.shadow.camera.far = 135;
      moonLight.shadow.camera.left = -34;
      moonLight.shadow.camera.right = 34;
      moonLight.shadow.camera.top = 44;
      moonLight.shadow.camera.bottom = -26;
      moonLight.shadow.bias = -0.00035;
      moonLight.shadow.normalBias = 0.035;
      scene.add(moonLight);
      scene.add(moonLight.target);
      this.moonLight = moonLight;

      const rimLight = new THREE.DirectionalLight(COLORS.DAY_RIM_HEX, 0.48);
      rimLight.position.set(18, 12, -32);
      scene.add(rimLight);
      this.rimLight = rimLight;

      // Materials & scene subsystems
      this.materials = createMaterialLibrary(renderer);

      // Photorealistic sky dome with Rayleigh/Mie scattering & drifting volumetric clouds.
      // Drawn AFTER foreground opaque geometry (renderOrder = 100) so GPU Early-Z skips ~65% of sky pixels!
      this.skyDomeGeo = new THREE.SphereGeometry(410, 32, 20);
      this.skyDomeMesh = new THREE.Mesh(this.skyDomeGeo, this.materials.skyDome);
      this.skyDomeMesh.renderOrder = 100;
      this.skyDomeMesh.frustumCulled = false;
      scene.add(this.skyDomeMesh);

      // 360-degree towering distant alpine mountain range horizon silhouette (drawn after foreground for Early-Z)
      this.distantPeaksGeo = buildDistantAlpineRangeGeometry();
      this.distantPeaksMesh = new THREE.Mesh(
        this.distantPeaksGeo,
        this.materials.distantPeaks,
      );
      this.distantPeaksMesh.renderOrder = 50;
      this.distantPeaksMesh.frustumCulled = false;
      scene.add(this.distantPeaksMesh);

      this.treadmill = new RoadTreadmill(this.materials, this.isSoftwareGl);
      this.traffic = new TrafficManager(this.materials, this.isSoftwareGl);
      this.effects = new EffectsManager(this.materials, this.qualityPreset);
      this.playerRig = createPlayerVehicle(
        this.selectedCarId,
        this.materials,
        this.isSoftwareGl,
      );

      scene.add(this.treadmill.root);
      scene.add(this.traffic.root);
      scene.add(this.effects.root);
      scene.add(this.playerRig.root);

      // AAA Post-Processing Pipeline (GPU High Quality only; bypassed on Balanced / SoftwareGL)
      if (!this.isSoftwareGl) {
        const composer = new EffectComposer(renderer);
        composer.setPixelRatio(this.getTargetPixelRatio());
        composer.setSize(width, height);
        composer.addPass(new RenderPass(scene, camera));

        const bloomPass = new UnrealBloomPass(
          new THREE.Vector2(Math.max(1, width / 2), Math.max(1, height / 2)),
          0.22,
          0.38,
          1.12,
        );
        composer.addPass(bloomPass);

        // Single fused cinematic grade + ACES Filmic tone mapping + sRGB output pass
        const gradePass = new ShaderPass(CinematicOutputShader);
        composer.addPass(gradePass);

        this.composer = composer;
        this.bloomPass = bloomPass;
        this.gradePass = gradePass;
        renderer.compile(scene, camera);
      }

      return true;
    } catch (err) {
      this.webglError =
        err instanceof Error
          ? err.message
          : 'WebGL rendering is unavailable in this browser.';
      return false;
    }
  }

  private swapPlayerRig(carId: CarId): void {
    if (!this.scene || !this.materials) return;
    if (this.playerRig && this.playerRig.carId === carId) return;

    if (this.playerRig) {
      _swapPos.copy(this.playerRig.root.position);
      _swapRot.copy(this.playerRig.root.rotation);
      this.scene.remove(this.playerRig.root);
      this.playerRig.dispose();
    } else {
      _swapPos.set(this.lateralOffset, 0, 0);
      _swapRot.set(0, 0, 0);
    }

    this.playerRig = createPlayerVehicle(
      carId,
      this.materials,
      this.isSoftwareGl,
    );
    this.playerRig.root.position.copy(_swapPos);
    this.playerRig.root.rotation.copy(_swapRot);
    this.scene.add(this.playerRig.root);
    this.updateDayNightCycle(this.nightFactor, true);
  }

  /**
   * Public API for React overlays & controls
   */
  selectCar(carId: CarId): void {
    const unlocked = isCarUnlocked(carId, this.getBestScore());
    this.previewCarId = carId;
    if (unlocked) {
      this.selectedCarId = carId;
      saveUserSettings({
        touchControls: this.touchControlsEnabled,
        quality: this.qualityPreset,
        selectedCarId: this.selectedCarId,
      });
    }
    this.swapPlayerRig(carId);
    this.emitHudSnapshot(true);
  }

  startNewRun(): void {
    // Strictly enforce unlock thresholds: never allow racing a locked vehicle
    const best = this.getBestScore();
    const activeCar: CarId = isCarUnlocked(this.previewCarId, best)
      ? this.previewCarId
      : isCarUnlocked(this.selectedCarId, best)
        ? this.selectedCarId
        : 'coupe';

    this.selectedCarId = activeCar;
    this.previewCarId = activeCar;
    saveUserSettings({
      touchControls: this.touchControlsEnabled,
      quality: this.qualityPreset,
      selectedCarId: this.selectedCarId,
    });
    this.swapPlayerRig(activeCar);

    this.audio.unlock();
    this.reset('playing');
  }

  returnToMenu(): void {
    this.previewCarId = this.selectedCarId;
    this.swapPlayerRig(this.selectedCarId);
    this.resetToAttract();
  }

  togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.pausedDirty = true;
      this.input.clearAll();
      this.audio.updateContinuous(0, false, false, false);
      this.emitHudSnapshot(true);
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.pausedDirty = false;
      this.lastTimestamp = performance.now();
      this.emitHudSnapshot(true);
    }
  }

  toggleCameraMode(): void {
    this.cameraMode = this.cameraMode === 'chase' ? 'hood' : 'chase';
    this.emitHudSnapshot(true);
  }

  toggleMute(): void {
    this.audio.unlock();
    this.audio.toggleMute();
    this.emitHudSnapshot(true);
  }

  setTouchControlsEnabled(enabled: boolean): void {
    this.touchControlsEnabled = enabled;
    if (!enabled) {
      this.input.clearAll();
    }
    saveUserSettings({
      touchControls: this.touchControlsEnabled,
      quality: this.qualityPreset,
      selectedCarId: this.selectedCarId,
    });
    this.emitHudSnapshot(true);
  }

  setQualityPreset(preset: QualityPreset): void {
    this.qualityPreset = preset;
    saveUserSettings({
      touchControls: this.touchControlsEnabled,
      quality: this.qualityPreset,
      selectedCarId: this.selectedCarId,
    });

    if (this.renderer) {
      const targetPr = this.getTargetPixelRatio();
      this.renderer.setPixelRatio(targetPr);
      const enableShadows = !this.isSoftwareGl && preset === 'high';
      const shadowsChanged = this.renderer.shadowMap.enabled !== enableShadows;
      this.renderer.shadowMap.enabled = enableShadows;
      this.renderer.shadowMap.needsUpdate = true;
      this.moonLight.castShadow = enableShadows;

      // Recompile scene materials when shadow maps toggle on/off so shadows appear immediately
      if (shadowsChanged && this.scene) {
        const refreshed = new Set<THREE.Material>();
        this.scene.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.material) return;
          if (Array.isArray(mesh.material)) {
            for (const m of mesh.material) {
              if (!refreshed.has(m)) {
                refreshed.add(m);
                m.needsUpdate = true;
              }
            }
          } else if (!refreshed.has(mesh.material)) {
            refreshed.add(mesh.material);
            mesh.material.needsUpdate = true;
          }
        });
      }

      const width = Math.max(1, this.container.clientWidth || window.innerWidth);
      const height = Math.max(
        1,
        this.container.clientHeight || window.innerHeight,
      );
      this.renderer.setSize(width, height);
      if (this.composer) {
        this.composer.setPixelRatio(targetPr);
        this.composer.setSize(width, height);
      }
      if (this.bloomPass) {
        this.bloomPass.resolution.set(
          Math.max(1, width / 2),
          Math.max(1, height / 2),
        );
      }
    }

    if (this.effects) {
      this.effects.setQuality(preset);
    }

    if (this.phase === 'paused') {
      this.pausedDirty = true;
    }

    this.emitHudSnapshot(true);
  }

  setTouchControl(control: keyof InputState, pressed: boolean): void {
    if (pressed) {
      this.audio.unlock();
    }
    this.input.setTouchControl(control, pressed);
  }

  /**
   * Clean leak-free reset for instant replays. Reuses all pools, meshes, and GPU buffers.
   */
  reset(nextPhase: GamePhase = 'playing'): void {
    this.phase = nextPhase;
    this.distance = 0;
    this.score = 0;
    this.speed = nextPhase === 'attract' ? 19.5 : 16.5;
    this.lateralOffset = PLAYER.INITIAL_LANE_X;
    this.lateralVelocity = 0;
    this.steerAngle = 0;
    this.slipAngle = 0;
    this.snowSlideBias = 0;
    this.chassisRoll = 0;
    this.rollVelocity = 0;
    this.chassisPitch = 0;
    this.pitchVelocity = 0;
    this.nitro = 0.5;
    this.nitroActive = false;
    this.isBraking = false;
    this.isHandbraking = false;
    this.isDrifting = false;
    this.isWrongWay = false;
    this.driftDirection = 0;
    this.driftAngle = 0;
    this.isScrapingRail = false;
    this.railNearMissCooldown = 0;
    this.runTimeSeconds = 0;
    this.dayCount = 1;
    this.daysCompleted = 0;
    this.cyclePhaseProgress = 0;
    this.nightFactor = 0;
    this.onRoadSnow = false;
    this.slipIntensity = 0;
    this.combo = 1;
    this.maxCombo = 1;
    this.comboTimer = 0;
    this.nearMissEvent = null;
    this.nearMissDisplayTimer = 0;
    this.shakeIntensity = 0;
    this.crashTimer = 0;
    this.showCrashOverlay = false;
    this.crashedTrafficCar = null;
    this.playerBlastPos.set(this.lateralOffset, 0, 0);
    this.playerBlastVel.set(0, 0, 0);
    this.playerBlastSpin.set(0, 0, 0);
    this.trafficBlastVel.set(0, 0, 0);
    this.trafficBlastSpin.set(0, 0, 0);
    this.isNewRecord = false;
    this.newRecordId = null;
    this.currentFov =
      this.cameraMode === 'chase'
        ? CAMERA_CONFIG.CHASE_BASE_FOV
        : CAMERA_CONFIG.HOOD_BASE_FOV;

    this.pausedDirty = false;
    this.input.clearAll();
    this.treadmill.reset(0, nextPhase === 'playing');
    this.traffic.reset(true);
    this.effects.reset();
    this.updateDayNightCycle(0, true);

    this.playerRig.root.position.set(this.lateralOffset, 0, 0);
    this.playerRig.root.rotation.set(0, 0, 0);
    this.playerRig.bodyPivot.rotation.set(0, 0, 0);
    this.materials.playerTaillight.emissiveIntensity = 1.7;
    this.materials.playerRoadReflectRed.opacity = 0.08;
    this.playerRig.brakeLightGlow.intensity = 1.2;
    for (const f of this.playerRig.nitroFlames) {
      f.visible = false;
    }

    this.updateCamera(0.016, true);
    this.emitHudSnapshot(true);
  }

  private updateDayNightCycle(night: number, force = false): void {
    if (!force && Math.abs(night - this.lastAppliedNightFactor) < 0.00025) {
      return;
    }
    this.lastAppliedNightFactor = night;

    if (this.materials?.skyDome?.uniforms?.uNightFactor) {
      this.materials.skyDome.uniforms.uNightFactor.value = night;
    }

    // Swap outdoor Alpine Day vs Moonlit Night PMREM HDRI reflection map cleanly at dusk midpoint
    if (this.envRig) {
      const wantNightEnv = night >= 0.52;
      if (wantNightEnv !== this.activeEnvIsNight) {
        this.activeEnvIsNight = wantNightEnv;
        this.scene.environment = wantNightEnv
          ? this.envRig.nightEnv.texture
          : this.envRig.dayEnv.texture;
      }
      this.scene.environmentIntensity = THREE.MathUtils.lerp(0.78, 0.65, night);
    }

    // Smooth 3-stop alpine horizon fog (Sunlit crisp blue Day -> Golden Dusk -> Snowy Night slate)
    const duskWeight = Math.sin(night * Math.PI);
    this.tempFogColor
      .copy(this.dayFogColor)
      .lerp(this.nightFogColor, night)
      .lerp(this.duskFogColor, duskWeight * 0.34);

    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(this.tempFogColor);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.tempFogColor);
      this.scene.fog.density = THREE.MathUtils.lerp(0.0029, 0.0068, night);
    }

    // Harmonize distant 360 alpine peaks with atmospheric lighting
    this.materials.distantPeaks.color
      .copy(this.dayPeakTint)
      .lerp(this.nightPeakTint, night);

    // Three-point alpine lighting rig tuned for crisp sunlight contrast and unmistakable cast shadows
    this.hemiLight.color.copy(this.dayHemiSky).lerp(this.nightHemiSky, night);
    this.hemiLight.groundColor
      .copy(this.dayHemiGround)
      .lerp(this.nightHemiGround, night);
    this.hemiLight.intensity = THREE.MathUtils.lerp(1.08, 0.96, night);

    this.moonLight.color.copy(this.daySunColor).lerp(this.nightMoonColor, night);
    this.moonLight.intensity = THREE.MathUtils.lerp(3.25, 1.85, night);

    this.rimLight.color.copy(this.dayRimColor).lerp(this.nightRimColor, night);
    this.rimLight.intensity = THREE.MathUtils.lerp(0.48, 0.68, night);

    // Dry granular tarmac during Day -> cold lightly damp asphalt during Snowy Night
    this.materials.asphalt.metalness = THREE.MathUtils.lerp(0.03, 0.14, night);
    this.materials.asphalt.envMapIntensity = THREE.MathUtils.lerp(
      0.3,
      0.56,
      night,
    );
    this.materials.asphalt.roughness = THREE.MathUtils.lerp(0.94, 0.82, night);

    // Auto-dim headlights, volumetric beams & road glow pools in bright Day; illuminate at Dusk/Night.
    // Skipping transparent beam materials when lampFactor ~ 0 saves ~45 additive overdraw draws/frame in Day
    // without touching scene lights (zero shader recompiles!).
    const lampFactor = THREE.MathUtils.smoothstep(night, 0.18, 0.65);
    const showBeams = lampFactor > 0.004;
    this.playerRig.headlightLeft.intensity = 28 * lampFactor;
    this.playerRig.headlightRight.intensity = 28 * lampFactor;
    this.materials.headlightCone.visible = showBeams;
    this.materials.oncomingBeamCone.visible = showBeams;
    this.materials.roadReflectWhite.visible = showBeams;

    if (this.materials.headlightCone.uniforms.uOpacity) {
      this.materials.headlightCone.uniforms.uOpacity.value = 0.56 * lampFactor;
    }
    if (this.materials.oncomingBeamCone.uniforms.uOpacity) {
      this.materials.oncomingBeamCone.uniforms.uOpacity.value =
        0.46 * lampFactor;
    }
    this.materials.headlightHalo.opacity = THREE.MathUtils.lerp(
      0.06,
      0.4,
      lampFactor,
    );
    this.materials.roadReflectWhite.opacity = 0.26 * lampFactor;
    this.materials.roadReflectRed.opacity = THREE.MathUtils.lerp(
      0.04,
      0.32,
      lampFactor,
    );
    this.materials.taillightHalo.opacity = THREE.MathUtils.lerp(
      0.16,
      0.56,
      lampFactor,
    );

    if (this.bloomPass) {
      this.bloomPass.strength = THREE.MathUtils.lerp(0.16, 0.26, night);
    }
    if (this.gradePass?.uniforms?.uNightFactor) {
      this.gradePass.uniforms.uNightFactor.value = night;
    }
  }

  private resetToAttract(): void {
    this.reset('attract');
  }

  private scheduleNextFrame(): void {
    if (this.disposed || !this.renderer) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.boundTick);
    } else {
      this.frameId = window.requestAnimationFrame(this.boundTick);
    }
  }

  private afterDraw(cb: () => void): void {
    if (this.disposed || !this.renderer) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : 0;
        if (status === gl.UNSIGNALED) {
          this.timeoutId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.timeoutId = window.setTimeout(cb, 80);
        }
      };
      this.timeoutId = window.setTimeout(poll, 5);
    } else {
      this.timeoutId = window.setTimeout(cb, 80);
    }
  }

  private renderCurrentFrame(): void {
    if (!this.renderer) return;
    if (!this.isSoftwareGl && this.qualityPreset === 'high' && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private tick(): void {
    if (this.disposed || !this.renderer) return;

    const now = performance.now();

    // While paused, rest the GPU completely unless a resize / quality change requested a fresh frame
    if (this.phase === 'paused') {
      this.lastTimestamp = now;
      if (this.pausedDirty) {
        this.pausedDirty = false;
        this.renderCurrentFrame();
      }
      this.scheduleNextFrame();
      return;
    }

    const dt = Math.min(Math.max((now - this.lastTimestamp) / 1000, 0.001), 0.05);
    this.lastTimestamp = now;
    this.elapsedVisualTime += dt;

    if (this.materials?.skyDome?.uniforms?.uTime) {
      this.materials.skyDome.uniforms.uTime.value = this.elapsedVisualTime;
    }

    if (this.phase === 'attract') {
      this.stepAttract(dt);
    } else if (this.phase === 'playing') {
      this.stepPlaying(dt);
    } else if (this.phase === 'crashed') {
      this.stepCrashed(dt);
    }

    if (this.skyDomeMesh) {
      this.skyDomeMesh.position.set(
        this.camera.position.x,
        this.camera.position.y - 10,
        this.camera.position.z,
      );
    }
    if (this.distantPeaksMesh) {
      this.distantPeaksMesh.position.set(
        this.camera.position.x,
        this.camera.position.y - 18,
        this.camera.position.z,
      );
    }

    if (this.gradePass?.uniforms?.uChromatic) {
      const targetChroma =
        this.phase === 'playing' && this.nitroActive
          ? 0.0055
          : this.phase === 'playing' && this.speed > 44
            ? 0.0022
            : 0.0;
      const nextChroma = THREE.MathUtils.damp(
        this.gradePass.uniforms.uChromatic.value,
        targetChroma,
        6,
        dt,
      );
      this.gradePass.uniforms.uChromatic.value =
        targetChroma === 0 && nextChroma < 0.00008 ? 0 : nextChroma;
    }

    this.renderCurrentFrame();

    // Only stream 20Hz telemetry to React during active gameplay (menu/pause/crash update on discrete events)
    if (this.phase === 'playing' && now - this.lastHudEmit >= HUD_EMIT_INTERVAL_MS) {
      this.emitHudSnapshot(false);
    }

    this.scheduleNextFrame();
  }

  private stepAttract(dt: number): void {
    this.speed = THREE.MathUtils.damp(this.speed, 18.5, 1.8, dt);
    this.distance += this.speed * dt;

    let targetX: number = ROAD.LANE_CENTERS[2];
    for (let i = 0; i < this.traffic.cars.length; i++) {
      const c = this.traffic.cars[i];
      if (
        c.active &&
        c.z < 5 &&
        c.z > -65 &&
        Math.abs(c.lateralOffset - targetX) < 2.2
      ) {
        targetX =
          targetX === ROAD.LANE_CENTERS[2]
            ? ROAD.LANE_CENTERS[3]
            : ROAD.LANE_CENTERS[2];
      }
    }

    const prevX = this.lateralOffset;
    this.lateralOffset = THREE.MathUtils.damp(
      this.lateralOffset,
      targetX,
      2.2,
      dt,
    );
    const steerProxy = THREE.MathUtils.clamp(
      (this.lateralOffset - prevX) / (dt * 8),
      -1,
      1,
    );

    this.chassisRoll = THREE.MathUtils.damp(
      this.chassisRoll,
      -steerProxy * 0.045,
      5,
      dt,
    );
    this.chassisPitch = THREE.MathUtils.damp(this.chassisPitch, 0, 5, dt);

    this.treadmill.update(this.distance);
    this.traffic.update(dt, this.distance, this.speed, true);
    this.effects.update(dt, this.speed, this.lateralOffset, false, 0, 0, 0, 0);
    this.syncPlayerVisuals(dt, steerProxy);
    this.updateCamera(dt, false);
    this.audio.updateContinuous(0, false, false, false);
  }

  private stepPlaying(dt: number): void {
    const inp = this.input.getState();
    const difficulty = getDifficulty(this.distance);
    const carSpec = getCarSpec(this.selectedCarId);

    // 1. Time-based Day (4 min = 240s) & Night (2 min = 120s) cycle + Day Counter
    this.runTimeSeconds += dt;
    this.daysCompleted = Math.floor(
      this.runTimeSeconds / CYCLE.TOTAL_DURATION_SEC,
    );
    this.dayCount = this.daysCompleted + 1;

    const cyclePos = this.runTimeSeconds % CYCLE.TOTAL_DURATION_SEC;
    const sunsetStart = CYCLE.DAY_DURATION_SEC - CYCLE.TRANSITION_SEC;
    const sunriseStart = CYCLE.TOTAL_DURATION_SEC - CYCLE.TRANSITION_SEC;

    let targetNight = 0;
    if (cyclePos < sunsetStart) {
      targetNight = 0;
      this.cyclePhaseProgress = cyclePos / CYCLE.DAY_DURATION_SEC;
    } else if (cyclePos < CYCLE.DAY_DURATION_SEC) {
      targetNight = THREE.MathUtils.smoothstep(
        cyclePos,
        sunsetStart,
        CYCLE.DAY_DURATION_SEC,
      );
      this.cyclePhaseProgress = cyclePos / CYCLE.DAY_DURATION_SEC;
    } else if (cyclePos < sunriseStart) {
      targetNight = 1;
      this.cyclePhaseProgress =
        (cyclePos - CYCLE.DAY_DURATION_SEC) / CYCLE.NIGHT_DURATION_SEC;
    } else {
      targetNight =
        1 -
        THREE.MathUtils.smoothstep(
          cyclePos,
          sunriseStart,
          CYCLE.TOTAL_DURATION_SEC,
        );
      this.cyclePhaseProgress =
        (cyclePos - CYCLE.DAY_DURATION_SEC) / CYCLE.NIGHT_DURATION_SEC;
    }

    this.nightFactor = THREE.MathUtils.damp(
      this.nightFactor,
      targetNight,
      2.6,
      dt,
    );
    this.treadmill.setNightFactor(this.nightFactor);
    this.updateDayNightCycle(this.nightFactor);

    const roadSnowSlip = this.treadmill.getRoadSnowSlipAt(
      this.distance,
      this.lateralOffset,
    );
    const prevOnRoadSnow = this.onRoadSnow;
    this.onRoadSnow = roadSnowSlip > 0.14;

    if (this.onRoadSnow && !prevOnRoadSnow) {
      const steerDir = (inp.steerRight ? 1 : 0) - (inp.steerLeft ? 1 : 0);
      this.snowSlideBias =
        steerDir !== 0
          ? steerDir * 0.85
          : Math.abs(this.lateralVelocity) > 0.4
            ? Math.sign(this.lateralVelocity) * 0.8
            : Math.random() < 0.5
              ? -0.7
              : 0.7;
    } else if (!this.onRoadSnow) {
      this.snowSlideBias = THREE.MathUtils.damp(this.snowSlideBias, 0, 3.0, dt);
    }

    // Surface tire grip scaled subtly by the selected vehicle's traction engineering
    const zoneBaseGrip = THREE.MathUtils.lerp(
      1.0,
      PLAYER.SNOW_ZONE_GRIP_MULT,
      this.nightFactor,
    );
    const surfaceGrip = Math.min(
      1.18,
      THREE.MathUtils.lerp(
        zoneBaseGrip,
        PLAYER.SNOW_PATCH_GRIP_MULT,
        roadSnowSlip,
      ) * carSpec.gripMult,
    );

    // 2. Longitudinal physics, Handbrake + High-Speed Drift (> 120 km/h), & Drift/Chain-only Nitro
    const minSpeed =
      PLAYER.BASE_MIN_SPEED +
      (PLAYER.MAX_MIN_SPEED - PLAYER.BASE_MIN_SPEED) * difficulty;
    const normalTopSpeed =
      (PLAYER.BASE_TOP_SPEED + PLAYER.DIFFICULTY_TOP_BONUS * difficulty) *
      carSpec.topSpeedMult;
    const engineAccel = PLAYER.ENGINE_ACCEL_BASE * carSpec.accelMult;
    const nitroSpeedBonus = PLAYER.NITRO_SPEED_BONUS * carSpec.nitroBonusMult;

    const steerAxis = (inp.steerRight ? 1 : 0) - (inp.steerLeft ? 1 : 0);
    const curvature = getRoadCurvatureX(this.distance);

    this.isHandbraking = inp.handbrake;
    const canDrift = inp.handbrake && this.speed > PLAYER.DRIFT_MIN_SPEED;
    this.isDrifting = canDrift;

    if (this.isDrifting) {
      if (steerAxis !== 0) {
        this.driftDirection = steerAxis as -1 | 1;
      } else if (this.driftDirection === 0) {
        const autoDir =
          Math.abs(this.lateralVelocity) > 0.6
            ? Math.sign(this.lateralVelocity)
            : Math.abs(curvature) > 0.002
              ? -Math.sign(curvature)
              : 1;
        this.driftDirection = (autoDir >= 0 ? 1 : -1) as -1 | 1;
      }
    } else {
      this.driftDirection = 0;
    }

    // Nitro fills ONLY when drifting or via chains
    const wantsNitro = inp.nitro && !inp.brake && !this.isHandbraking;
    if (
      wantsNitro &&
      (this.nitroActive
        ? this.nitro > 0.01
        : this.nitro >= PLAYER.NITRO_MIN_START)
    ) {
      this.nitroActive = true;
      this.nitro = Math.max(0, this.nitro - PLAYER.NITRO_DRAIN_RATE * dt);
    } else {
      this.nitroActive = false;
      if (this.isDrifting) {
        this.nitro = Math.min(1, this.nitro + PLAYER.NITRO_DRIFT_FILL_RATE * dt);
      }
    }

    this.isBraking = (inp.brake || this.isHandbraking) && !this.nitroActive;

    const roadPitch = getRoadPitch(this.distance);
    const gradeAccel = -9.81 * Math.sin(roadPitch) * 0.42;
    const dragAccel =
      PLAYER.COAST_ROLL_RESIST +
      PLAYER.AERO_DRAG_COEFF * this.speed * this.speed;

    const prevSpeed = this.speed;
    let longAccel = 0;

    if (this.nitroActive) {
      const nitroTop = normalTopSpeed + nitroSpeedBonus;
      const powerFalloff = Math.max(0.22, 1 - (this.speed / nitroTop) * 0.65);
      const driveTraction = 0.45 + 0.55 * Math.min(1, surfaceGrip);
      longAccel =
        (engineAccel + PLAYER.NITRO_ACCEL_BONUS * carSpec.nitroBonusMult) *
          powerFalloff *
          driveTraction -
        dragAccel +
        gradeAccel;
      this.speed = Math.min(nitroTop, this.speed + longAccel * dt);
    } else if (this.isDrifting) {
      const scrub = inp.throttle
        ? PLAYER.DRIFT_DECEL_RATE * 0.42
        : PLAYER.DRIFT_DECEL_RATE;
      longAccel = -scrub - dragAccel * 0.35 + gradeAccel;
      this.speed = Math.max(minSpeed, this.speed + longAccel * dt);
    } else if (this.isHandbraking) {
      const brakeTraction = 0.45 + 0.55 * Math.min(1, surfaceGrip);
      longAccel =
        -PLAYER.HANDBRAKE_DECEL_RATE * brakeTraction -
        dragAccel * 0.4 +
        gradeAccel;
      this.speed = Math.max(minSpeed, this.speed + longAccel * dt);
    } else if (inp.brake) {
      const brakeTraction = 0.42 + 0.58 * Math.min(1, surfaceGrip);
      longAccel =
        -PLAYER.BRAKE_DECEL_RATE * brakeTraction - dragAccel * 0.5 + gradeAccel;
      this.speed = Math.max(minSpeed, this.speed + longAccel * dt);
    } else if (inp.throttle) {
      const torqueFalloff = Math.max(
        0.16,
        1 - Math.pow(this.speed / normalTopSpeed, 1.35) * 0.78,
      );
      const driveTraction = 0.5 + 0.5 * Math.min(1, surfaceGrip);
      longAccel =
        engineAccel * torqueFalloff * driveTraction -
        dragAccel * 0.55 +
        gradeAccel;
      this.speed = Math.min(normalTopSpeed, this.speed + longAccel * dt);
    } else {
      const cruiseTarget = Math.max(
        PLAYER.BASE_CRUISE_SPEED,
        PLAYER.BASE_CRUISE_SPEED + difficulty * 4.5,
      );
      if (this.speed > cruiseTarget) {
        longAccel = -dragAccel + gradeAccel;
        this.speed = Math.max(cruiseTarget, this.speed + longAccel * dt);
      } else {
        longAccel = 2.6 + gradeAccel * 0.5;
        this.speed = Math.min(cruiseTarget, this.speed + longAccel * dt);
      }
    }
    const actualLongAccel = (this.speed - prevSpeed) / dt;

    // 3. Responsive steering rack, centrifugal cornering load, handbrake drift & snow-patch sliding
    const steerRate =
      steerAxis !== 0 ? PLAYER.STEER_BUILD_RATE : PLAYER.STEER_RETURN_RATE;
    this.steerAngle = THREE.MathUtils.damp(
      this.steerAngle,
      steerAxis,
      steerRate,
      dt,
    );

    const centrifugalAccel = THREE.MathUtils.clamp(
      -curvature * this.speed * this.speed * PLAYER.CENTRIFUGAL_FACTOR,
      -5.4,
      5.4,
    );

    const speedSteerScale = THREE.MathUtils.clamp(this.speed / 21.0, 0.68, 1.18);
    const driftLatBoost = this.isDrifting ? 1.18 : 1.0;
    const effectiveSteer = this.isDrifting
      ? this.steerAngle * 0.8 + this.driftDirection * 0.36
      : this.steerAngle;
    const desiredLatVel =
      effectiveSteer *
      PLAYER.MAX_STEER_LATERAL_SPEED *
      carSpec.steerMult *
      speedSteerScale *
      driftLatBoost;

    const driftGrip = this.isDrifting
      ? Math.min(surfaceGrip, 0.44)
      : surfaceGrip;
    const maxTireLatAccel = PLAYER.DRY_TIRE_GRIP_ACCEL * driftGrip;
    const gripResponse = THREE.MathUtils.lerp(
      1.5,
      8.4,
      Math.min(1, driftGrip),
    );
    const rawTireAccel = (desiredLatVel - this.lateralVelocity) * gripResponse;
    const clampedTireAccel = THREE.MathUtils.clamp(
      rawTireAccel,
      -maxTireLatAccel,
      maxTireLatAccel,
    );

    let snowDisturbAccel = 0;
    if (roadSnowSlip > 0.1) {
      const instability =
        (this.isBraking ? 1.45 : 1.0) *
        (0.55 + Math.abs(this.steerAngle) * 0.85) *
        Math.min(1.3, this.speed / 24.0);
      snowDisturbAccel = this.snowSlideBias * 3.1 * roadSnowSlip * instability;
    }

    const prevLatVel = this.lateralVelocity;
    const totalLatAccel =
      clampedTireAccel + centrifugalAccel + snowDisturbAccel;
    this.lateralVelocity += totalLatAccel * dt;

    const latDrag = THREE.MathUtils.lerp(0.45, 2.8, Math.min(1, driftGrip));
    if (
      !this.isDrifting &&
      Math.abs(this.steerAngle) < 0.04 &&
      Math.abs(centrifugalAccel) < 0.2
    ) {
      this.lateralVelocity *= Math.max(0, 1 - latDrag * 0.55 * dt);
    }
    this.lateralVelocity = THREE.MathUtils.clamp(
      this.lateralVelocity,
      -13.6,
      13.6,
    );
    this.lateralOffset += this.lateralVelocity * dt;
    const actualLatAccel = (this.lateralVelocity - prevLatVel) / dt;

    const targetDriftAngle = this.isDrifting
      ? -this.driftDirection * (0.28 + Math.abs(this.steerAngle) * 0.15)
      : 0;
    this.driftAngle = THREE.MathUtils.damp(
      this.driftAngle,
      targetDriftAngle,
      this.isDrifting ? 6.5 : 5.2,
      dt,
    );

    const slipDelta = this.lateralVelocity - desiredLatVel;
    const targetSlipAngle =
      roadSnowSlip > 0.08
        ? THREE.MathUtils.clamp(
            -slipDelta * 0.042 * (0.4 + roadSnowSlip * 0.8),
            -0.26,
            0.26,
          )
        : THREE.MathUtils.clamp(-slipDelta * 0.008, -0.05, 0.05);
    this.slipAngle = THREE.MathUtils.damp(
      this.slipAngle,
      targetSlipAngle,
      roadSnowSlip > 0.1 ? 3.2 : 6.2,
      dt,
    );
    const targetSlipHud =
      roadSnowSlip > 0.1
        ? THREE.MathUtils.clamp(
            roadSnowSlip * 0.65 + Math.abs(this.slipAngle) * 2.4,
            0,
            1,
          )
        : 0;
    this.slipIntensity = THREE.MathUtils.damp(
      this.slipIntensity,
      targetSlipHud,
      8.0,
      dt,
    );

    const deltaDist = this.speed * dt;
    this.distance += deltaDist;

    this.treadmill.update(this.distance);
    this.traffic.update(dt, this.distance, this.speed, true);

    if (this.railNearMissCooldown > 0) {
      this.railNearMissCooldown = Math.max(0, this.railNearMissCooldown - dt);
    }

    const outcome = evaluateCollisions({
      playerLateralOffset: this.lateralOffset,
      playerSpeed: this.speed,
      playerHalfWidth: carSpec.halfWidth,
      playerHalfLength: carSpec.halfLength,
      trafficCars: this.traffic.cars,
      railNearMissCooldown: this.railNearMissCooldown,
    });

    this.lateralOffset = outcome.clampedLateralOffset;
    this.isScrapingRail = outcome.scrapingRail;

    // Oncoming / Wrong Lane detection (left side of double-yellow centerline -> 1.4x score rate!)
    this.isWrongWay = this.lateralOffset < SCORING.WRONG_WAY_THRESHOLD_X;
    const wrongWayScoreMult = this.isWrongWay
      ? SCORING.WRONG_WAY_MULTIPLIER
      : 1.0;

    if (outcome.crashed) {
      this.triggerCrash(outcome.hitCar);
      return;
    }

    // Low-speed (< 40 km/h) non-explosive bump: naturally alter the other car's lane!
    if (outcome.bumpedCar) {
      const preferredDir = (
        outcome.bumpedCar.lateralOffset >= this.lateralOffset ? 1 : -1
      ) as -1 | 1;
      const actualPush = this.traffic.nudgeCarToAdjacentLane(
        outcome.bumpedCar,
        preferredDir,
      );
      this.lateralVelocity = -actualPush * 3.1;
      this.rollVelocity += actualPush * 0.6;
      this.speed = Math.max(minSpeed, this.speed * 0.86);
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.24);
      this.audio.playBump();
    }

    if (outcome.scrapingRail) {
      if (
        (outcome.scrapeSide === 1 && this.lateralVelocity > 0) ||
        (outcome.scrapeSide === -1 && this.lateralVelocity < 0)
      ) {
        this.lateralVelocity *= -0.18;
      }
      this.speed = Math.max(
        minSpeed,
        this.speed * (1 - PLAYER.RAIL_SPEED_LOSS_RATE * dt),
      );
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.22);
      if (this.combo > 1 || this.comboTimer > 0) {
        this.combo = 1;
        this.comboTimer = 0;
      }
    }

    if (outcome.nearMisses.length > 0) {
      for (const nm of outcome.nearMisses) {
        if (nm.type === 'rail') {
          this.railNearMissCooldown = SCORING.RAIL_NEAR_MISS_COOLDOWN;
        }
        this.combo += 1;
        this.maxCombo = Math.max(this.maxCombo, this.combo);
        this.comboTimer = SCORING.COMBO_DURATION;
        const chainBonus = Math.min(0.1, (this.combo - 2) * 0.012);
        this.nitro = Math.min(
          1,
          this.nitro + PLAYER.NITRO_NEAR_MISS_BONUS + Math.max(0, chainBonus),
        );

        const basePts =
          nm.type === 'traffic'
            ? SCORING.TRAFFIC_NEAR_MISS_BASE_POINTS
            : SCORING.RAIL_NEAR_MISS_BASE_POINTS;
        const awarded = Math.round(basePts * this.combo * wrongWayScoreMult);
        this.score += awarded;

        this.nearMissSeq++;
        this.nearMissEvent = {
          id: this.nearMissSeq,
          label: nm.label,
          points: awarded,
          combo: this.combo,
          wrongWayBonus: this.isWrongWay,
        };
        this.nearMissDisplayTimer = 0.95;
        this.audio.playNearMiss(this.combo);
      }
      this.emitHudSnapshot(true);
    }

    // Break active combo immediately whenever speed drops below 80 km/h
    if (
      this.speed < SCORING.MIN_COMBO_SPEED &&
      (this.combo > 1 || this.comboTimer > 0)
    ) {
      this.combo = 1;
      this.comboTimer = 0;
    } else if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.comboTimer = 0;
        this.combo = 1;
      }
    }

    if (this.nearMissDisplayTimer > 0) {
      this.nearMissDisplayTimer -= dt;
      if (this.nearMissDisplayTimer <= 0) {
        this.nearMissEvent = null;
      }
    }

    // Continuous score fill rate (1.4x speed in oncoming / wrong lane!)
    const speedFactor = 0.75 + (this.speed / PLAYER.BASE_TOP_SPEED) * 0.9;
    this.score +=
      deltaDist *
      SCORING.DISTANCE_POINTS_PER_METER *
      speedFactor *
      this.combo *
      wrongWayScoreMult;

    // 4. Snappier second-order spring-damper chassis suspension tuned per vehicle mass
    const feltLatG = THREE.MathUtils.clamp(
      (actualLatAccel - centrifugalAccel * 0.65) / 9.81,
      -1.35,
      1.35,
    );
    const driftRollExtra = this.isDrifting ? -this.driftDirection * 0.04 : 0;
    const targetRoll = THREE.MathUtils.clamp(
      (-feltLatG * 0.092 + driftRollExtra) * carSpec.massRollScale,
      -0.14,
      0.14,
    );
    const rollSpring = 76.0;
    const rollDamp = 11.2;
    this.rollVelocity +=
      ((targetRoll - this.chassisRoll) * rollSpring -
        this.rollVelocity * rollDamp) *
      dt;
    this.chassisRoll += this.rollVelocity * dt;

    const feltLongG = THREE.MathUtils.clamp(actualLongAccel / 9.81, -1.2, 1.2);
    const targetPitch = THREE.MathUtils.clamp(
      -feltLongG * 0.044 * carSpec.massRollScale,
      -0.052,
      0.06,
    );
    const pitchSpring = 48.0;
    const pitchDamp = 9.0;
    this.pitchVelocity +=
      ((targetPitch - this.chassisPitch) * pitchSpring -
        this.pitchVelocity * pitchDamp) *
      dt;
    this.chassisPitch += this.pitchVelocity * dt;

    const scrapeX =
      this.lateralOffset + outcome.scrapeSide * (carSpec.halfWidth + 0.05);
    this.effects.update(
      dt,
      this.speed,
      this.lateralOffset,
      this.isScrapingRail,
      scrapeX,
      0,
      outcome.scrapeSide,
      this.nightFactor,
      this.isDrifting,
      this.driftAngle + this.slipAngle,
    );
    this.syncPlayerVisuals(dt, this.steerAngle);
    this.updateCamera(dt, false);

    const speedRatio =
      (this.speed - PLAYER.BASE_MIN_SPEED) /
      (PLAYER.BASE_TOP_SPEED - PLAYER.BASE_MIN_SPEED);
    const driftAudioLevel = this.isDrifting
      ? THREE.MathUtils.clamp(Math.abs(this.driftAngle) / 0.34, 0.35, 1)
      : 0;
    this.audio.updateContinuous(
      speedRatio,
      this.nitroActive,
      this.isScrapingRail,
      true,
      driftAudioLevel,
    );
  }

  private triggerCrash(hitCar: TrafficCar | null): void {
    this.phase = 'crashed';
    this.crashTimer = 0;
    this.showCrashOverlay = false;
    this.nitroActive = false;
    this.isScrapingRail = false;
    this.isWrongWay = false;
    this.shakeIntensity = 1.25;
    this.input.clearAll();
    this.audio.updateContinuous(0, false, false, false);
    this.audio.playCrash();

    const impactX = hitCar
      ? (this.lateralOffset + hitCar.mesh.position.x) * 0.5
      : this.lateralOffset;
    const impactY = 0.72;
    const impactZ = hitCar ? hitCar.mesh.position.z * 0.5 : -1.2;

    this.effects.triggerExplosion(impactX, impactY, impactZ, this.speed);

    const awayDir = hitCar
      ? Math.sign(this.lateralOffset - hitCar.mesh.position.x) || 1
      : Math.random() < 0.5
        ? -1
        : 1;
    this.playerBlastPos.copy(this.playerRig.root.position);
    this.playerBlastVel.set(
      awayDir * (4.2 + Math.random() * 2.8),
      6.8 + Math.random() * 2.4,
      1.6 + Math.random() * 2.2,
    );
    this.playerBlastSpin.set(
      (Math.random() - 0.5) * 6.5 - 2.4,
      awayDir * (4.5 + Math.random() * 3.5),
      -awayDir * (5.2 + Math.random() * 3.0),
    );

    if (hitCar) {
      hitCar.active = false;
      hitCar.mesh.visible = true;
      this.crashedTrafficCar = hitCar;
      this.trafficBlastVel.set(
        -awayDir * (5.0 + Math.random() * 3.6),
        8.2 + Math.random() * 3.2,
        -6.5 - Math.random() * 5.0,
      );
      this.trafficBlastSpin.set(
        3.2 + Math.random() * 4.5,
        -awayDir * (5.0 + Math.random() * 4.0),
        awayDir * (6.0 + Math.random() * 3.5),
      );
    } else {
      this.crashedTrafficCar = null;
    }

    const saved = recordHighScore(this.score, this.distance, this.maxCombo);
    this.highScores = saved.scores;
    this.isNewRecord = saved.isNewRecord;
    this.newRecordId = saved.entryId;

    this.emitHudSnapshot(true);
  }

  private stepCrashed(dt: number): void {
    this.crashTimer += dt;
    this.speed = THREE.MathUtils.damp(this.speed, 0, 5.2, dt);
    this.distance += this.speed * dt;
    this.treadmill.update(this.distance);
    this.traffic.update(dt * 0.25, this.distance, this.speed, false);
    this.effects.update(
      dt,
      Math.max(2, this.speed),
      this.lateralOffset,
      false,
      0,
      0,
      0,
      this.nightFactor,
    );

    this.playerBlastVel.y -= 17.5 * dt;
    this.playerBlastPos.addScaledVector(this.playerBlastVel, dt);
    if (this.playerBlastPos.y < 0.05) {
      this.playerBlastPos.y = 0.05;
      this.playerBlastVel.y = Math.abs(this.playerBlastVel.y) * 0.36;
      this.playerBlastVel.x *= 0.72;
      this.playerBlastVel.z *= 0.72;
      this.playerBlastSpin.multiplyScalar(0.75);
    }
    this.playerRig.root.position.copy(this.playerBlastPos);
    this.playerRig.bodyPivot.rotation.x += this.playerBlastSpin.x * dt;
    this.playerRig.bodyPivot.rotation.y += this.playerBlastSpin.y * dt;
    this.playerRig.bodyPivot.rotation.z += this.playerBlastSpin.z * dt;

    if (this.crashedTrafficCar) {
      const carMesh = this.crashedTrafficCar.mesh;
      this.trafficBlastVel.y -= 17.5 * dt;
      carMesh.position.addScaledVector(this.trafficBlastVel, dt);
      if (carMesh.position.y < 0.12) {
        carMesh.position.y = 0.12;
        this.trafficBlastVel.y = Math.abs(this.trafficBlastVel.y) * 0.34;
        this.trafficBlastVel.x *= 0.74;
        this.trafficBlastVel.z *= 0.74;
        this.trafficBlastSpin.multiplyScalar(0.76);
      }
      carMesh.rotation.x += this.trafficBlastSpin.x * dt;
      carMesh.rotation.y += this.trafficBlastSpin.y * dt;
      carMesh.rotation.z += this.trafficBlastSpin.z * dt;
    }

    for (const f of this.playerRig.nitroFlames) {
      f.visible = false;
    }

    if (!this.showCrashOverlay && this.crashTimer >= 1.05) {
      this.showCrashOverlay = true;
      this.emitHudSnapshot(true);
    }

    this.updateCamera(dt, false);
  }

  private syncPlayerVisuals(dt: number, steerAxis: number): void {
    const roadYaw = getRoadYaw(this.distance);
    const roadPitch = getRoadPitch(this.distance);
    const activeSpec = getCarSpec(
      this.phase === 'attract' ? this.previewCarId : this.selectedCarId,
    );

    const velocityYaw = THREE.MathUtils.clamp(
      (-this.lateralVelocity / Math.max(14, this.speed)) * 0.42,
      -0.16,
      0.16,
    );
    this.playerRig.root.position.set(this.lateralOffset, 0, 0);
    this.playerRig.root.rotation.set(
      roadPitch,
      roadYaw +
        velocityYaw -
        steerAxis * 0.045 +
        this.slipAngle +
        this.driftAngle,
      0,
    );

    this.playerRig.bodyPivot.rotation.set(
      this.chassisPitch,
      0,
      this.chassisRoll,
    );

    // Anchor wide directional sun/moon shadow frustum smoothly to the highway ahead
    // with texel-quantized lateral snapping to eliminate shadow edge shimmer
    const snappedX = Math.round(this.lateralOffset * 4) * 0.25;
    this.moonLight.position.set(snappedX - 34, 24, 18);
    this.moonLight.target.position.set(snappedX, 0, -22);
    this.moonLight.target.updateMatrixWorld();

    const wheelDelta = (this.speed * dt) / activeSpec.wheelRadius;
    for (let i = 0; i < this.playerRig.wheels.length; i++) {
      this.playerRig.wheels[i].rotation.x -= wheelDelta;
    }

    const nightBoost = 0.22 + 0.78 * this.nightFactor;
    const targetTailIntensity = this.isBraking ? 4.4 : 1.7;
    this.materials.playerTaillight.emissiveIntensity = THREE.MathUtils.damp(
      this.materials.playerTaillight.emissiveIntensity,
      targetTailIntensity,
      14,
      dt,
    );
    this.materials.playerRoadReflectRed.opacity = THREE.MathUtils.damp(
      this.materials.playerRoadReflectRed.opacity,
      (this.isBraking ? 0.64 : 0.3) * nightBoost,
      12,
      dt,
    );
    this.playerRig.brakeLightGlow.intensity = THREE.MathUtils.damp(
      this.playerRig.brakeLightGlow.intensity,
      (this.isBraking ? 6.8 : 2.4) * nightBoost,
      14,
      dt,
    );

    const flicker = 0.85 + Math.random() * 0.45;
    for (const flame of this.playerRig.nitroFlames) {
      flame.visible = this.nitroActive;
      if (this.nitroActive) {
        flame.scale.set(1, 1, flicker);
      }
    }
  }

  private updateCamera(dt: number, immediate: boolean): void {
    const roadYaw = getRoadYaw(this.distance);
    const roadPitch = getRoadPitch(this.distance);
    const activeSpec = getCarSpec(
      this.phase === 'attract' ? this.previewCarId : this.selectedCarId,
    );

    this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 8.5, dt);
    const shakeX = (Math.random() - 0.5) * this.shakeIntensity;
    const shakeY = (Math.random() - 0.5) * this.shakeIntensity * 0.7;

    if (this.phase === 'attract') {
      // Heroic AAA Main-Menu 3/4 rolling showcase camera (frames the selected car cleanly on the right half!)
      const sway = Math.sin(this.elapsedVisualTime * 0.35) * 0.65;
      _camTargetPos.set(
        this.lateralOffset - 2.95 + sway * 0.35,
        2.05 + Math.cos(this.elapsedVisualTime * 0.28) * 0.12,
        5.55,
      );
      _camLookTarget.set(
        this.lateralOffset - 1.15,
        0.92,
        -1.2,
      );
    } else if (this.cameraMode === 'hood' && this.phase !== 'crashed') {
      _camTargetPos.set(
        this.lateralOffset + shakeX * 0.35,
        activeSpec.hoodCamY + shakeY * 0.25,
        activeSpec.hoodCamZ,
      );
      _camLookTarget.set(
        this.lateralOffset + Math.sin(-roadYaw) * 24,
        activeSpec.hoodCamY - 0.16 + Math.sin(roadPitch) * 24,
        -28,
      );
    } else {
      const pullback =
        this.phase === 'crashed' ? Math.min(3.5, this.crashTimer * 3.2) : 0;
      const heightLift =
        this.phase === 'crashed' ? Math.min(1.6, this.crashTimer * 1.4) : 0;
      const nitroOffsetZ = this.nitroActive ? 0.85 : 0;
      const driftCamSwing = -this.driftAngle * 2.4;

      _camTargetPos.set(
        this.lateralOffset * 0.92 + driftCamSwing + shakeX,
        activeSpec.chaseCamY + heightLift + shakeY,
        activeSpec.chaseCamZ + nitroOffsetZ + pullback,
      );
      _camLookTarget.set(
        this.lateralOffset * 0.96 - Math.sin(roadYaw) * 14,
        1.35 + Math.sin(roadPitch) * 18,
        -26,
      );
    }

    if (immediate) {
      this.camera.position.copy(_camTargetPos);
    } else {
      const followRate =
        this.phase === 'attract'
          ? 4.2
          : this.cameraMode === 'hood'
            ? 22
            : 6.8;
      this.camera.position.x = THREE.MathUtils.damp(
        this.camera.position.x,
        _camTargetPos.x,
        followRate,
        dt,
      );
      this.camera.position.y = THREE.MathUtils.damp(
        this.camera.position.y,
        _camTargetPos.y,
        followRate,
        dt,
      );
      this.camera.position.z = THREE.MathUtils.damp(
        this.camera.position.z,
        _camTargetPos.z,
        followRate,
        dt,
      );
    }

    this.camera.lookAt(_camLookTarget);

    const baseFov =
      this.phase === 'attract'
        ? 48
        : this.cameraMode === 'hood'
          ? CAMERA_CONFIG.HOOD_BASE_FOV
          : CAMERA_CONFIG.CHASE_BASE_FOV;
    const speedRatio = THREE.MathUtils.clamp(
      (this.speed - PLAYER.BASE_MIN_SPEED) /
        (PLAYER.BASE_TOP_SPEED - PLAYER.BASE_MIN_SPEED),
      0,
      1,
    );
    const targetFov =
      this.phase === 'attract'
        ? baseFov
        : baseFov +
          speedRatio * CAMERA_CONFIG.SPEED_FOV_BOOST +
          (this.nitroActive ? CAMERA_CONFIG.NITRO_FOV_BOOST : 0);

    const nextFov = immediate
      ? targetFov
      : THREE.MathUtils.damp(this.currentFov, targetFov, 4.8, dt);

    if (Math.abs(nextFov - this.currentFov) > 0.02 || immediate) {
      this.currentFov = nextFov;
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }
  }

  private emitHudSnapshot(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastHudEmit < HUD_EMIT_INTERVAL_MS) return;
    this.lastHudEmit = now;

    this.onHudUpdate({
      phase: this.phase,
      score: Math.round(this.score),
      distanceMeters: Math.round(this.distance),
      speedKmh: Math.round(this.speed * 3.6),
      combo: this.combo,
      maxCombo: this.maxCombo,
      comboTimerRatio:
        this.combo > 1
          ? THREE.MathUtils.clamp(this.comboTimer / SCORING.COMBO_DURATION, 0, 1)
          : 0,
      nitroRatio: this.nitro,
      nitroActive: this.nitroActive,
      isBraking: this.isBraking,
      isHandbraking: this.isHandbraking,
      isDrifting: this.isDrifting,
      isWrongWay: this.isWrongWay,
      isScrapingRail: this.isScrapingRail,
      inSnowZone: this.nightFactor > 0.42,
      snowIntensity: this.nightFactor,
      nightFactor: this.nightFactor,
      dayCount: this.dayCount,
      daysCompleted: this.daysCompleted,
      cyclePhaseProgress: this.cyclePhaseProgress,
      onRoadSnow: this.onRoadSnow,
      slipIntensity: this.slipIntensity,
      showCrashOverlay: this.showCrashOverlay,
      cameraMode: this.cameraMode,
      isMuted: this.audio.isMuted(),
      touchControlsEnabled: this.touchControlsEnabled,
      qualityPreset: this.qualityPreset,
      selectedCarId: this.selectedCarId,
      previewCarId: this.previewCarId,
      bestHighScore: this.getBestScore(),
      nearMissEvent: this.nearMissEvent,
      highScores: this.highScores,
      isNewRecord: this.isNewRecord,
      newRecordId: this.newRecordId,
      webglError: this.webglError,
    });
  }

  private readonly handleResize = (): void => {
    if (!this.renderer || !this.camera) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(
      1,
      this.container.clientHeight || window.innerHeight,
    );
    const targetPr = this.getTargetPixelRatio();
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(targetPr);
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setPixelRatio(targetPr);
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(
        Math.max(1, width / 2),
        Math.max(1, height / 2),
      );
    }
    if (this.phase === 'paused') {
      this.pausedDirty = true;
    }
  };

  private readonly handleVisibilityChange = (): void => {
    if (document.hidden && this.phase === 'playing') {
      this.togglePause();
    } else if (!document.hidden) {
      this.lastTimestamp = performance.now();
    }
  };

  private readonly handleContextLost = (e: Event): void => {
    e.preventDefault();
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.pausedDirty = true;
      this.audio.updateContinuous(0, false, false, false);
      this.emitHudSnapshot(true);
    }
  };

  private readonly handleContextRestored = (): void => {
    this.lastTimestamp = performance.now();
    if (this.phase === 'paused') {
      this.pausedDirty = true;
    }
    this.emitHudSnapshot(true);
  };

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.timeoutId);
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener(
      'visibilitychange',
      this.handleVisibilityChange,
    );

    this.input.detach();
    this.audio.dispose();

    if (this.treadmill) this.treadmill.dispose();
    if (this.traffic) this.traffic.dispose();
    if (this.effects) this.effects.dispose();
    if (this.playerRig) this.playerRig.dispose();
    if (this.skyDomeGeo) {
      this.skyDomeGeo.dispose();
      this.skyDomeGeo = null;
    }
    if (this.distantPeaksGeo) {
      this.distantPeaksGeo.dispose();
      this.distantPeaksGeo = null;
    }
    if (this.materials) this.materials.dispose();
    if (this.envRig) {
      this.envRig.dispose();
      this.envRig = null;
    }
    if (this.bloomPass) {
      this.bloomPass.dispose();
      this.bloomPass = null;
    }
    if (this.gradePass) {
      this.gradePass.dispose();
      this.gradePass = null;
    }
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }

    if (this.renderer) {
      this.renderer.domElement.removeEventListener(
        'webglcontextlost',
        this.handleContextLost,
      );
      this.renderer.domElement.removeEventListener(
        'webglcontextrestored',
        this.handleContextRestored,
      );
      this.renderer.dispose();
      if (this.renderer.domElement.parentNode === this.container) {
        this.container.removeChild(this.renderer.domElement);
      }
      this.renderer = null;
    }
  }
}
