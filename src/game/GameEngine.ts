import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { AudioEngine } from './AudioEngine';
import { evaluateCollisions } from './collision';
import {
  CAMERA_CONFIG,
  COLORS,
  HUD_EMIT_INTERVAL_MS,
  PLAYER,
  ROAD,
  SCORING,
} from './constants';
import { EffectsManager } from './EffectsManager';
import { InputController } from './InputController';
import { createMaterialLibrary, type MaterialLibrary } from './materials';
import {
  getDifficulty,
  getRoadCurvatureX,
  getRoadPitch,
  getRoadYaw,
} from './roadMath';
import { RoadTreadmill } from './RoadTreadmill';
import {
  loadHighScores,
  loadUserSettings,
  recordHighScore,
  saveUserSettings,
} from './storage';
import { TrafficManager } from './TrafficManager';
import type {
  CameraMode,
  GamePhase,
  HighScoreEntry,
  HudSnapshot,
  InputState,
  NearMissEvent,
  QualityPreset,
} from './types';
import { createPlayerCoupe, type PlayerRig } from './vehicles';

const _camTargetPos = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();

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
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private skyDomeGeo: THREE.SphereGeometry | null = null;
  private skyDomeMesh: THREE.Mesh | null = null;
  private materials!: MaterialLibrary;
  private playerRig!: PlayerRig;
  private treadmill!: RoadTreadmill;
  private traffic!: TrafficManager;
  private effects!: EffectsManager;
  private audio = new AudioEngine();
  private input: InputController;

  private moonLight!: THREE.DirectionalLight;

  // Game loop timing (strictly avoids deprecated THREE.Clock)
  private frameId = 0;
  private timeoutId = 0;
  private lastTimestamp = 0;
  private lastHudEmit = 0;
  private disposed = false;

  // User settings (auto-detected for Android/mobile + persisted)
  private touchControlsEnabled: boolean;
  private qualityPreset: QualityPreset;

  // Core simulation state
  private phase: GamePhase = 'attract';
  private cameraMode: CameraMode = 'chase';
  private distance = 0;
  private score = 0;
  private speed: number = PLAYER.BASE_CRUISE_SPEED;
  private lateralOffset: number = PLAYER.INITIAL_LANE_X;
  private lateralVelocity = 0;
  private chassisRoll = 0;
  private chassisPitch = 0;
  private nitro = 1.0;
  private nitroActive = false;
  private isBraking = false;
  private isScrapingRail = false;
  private railNearMissCooldown = 0;

  private combo = 1;
  private maxCombo = 1;
  private comboTimer = 0;
  private nearMissSeq = 0;
  private nearMissEvent: NearMissEvent | null = null;
  private nearMissDisplayTimer = 0;

  private shakeIntensity = 0;
  private crashTimer = 0;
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

    this.input = new InputController({
      onToggleCamera: () => this.toggleCameraMode(),
      onToggleMute: () => this.toggleMute(),
      onTogglePause: () => this.togglePause(),
      onPrimaryAction: () => {
        if (this.phase === 'attract' || this.phase === 'crashed') {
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
      // Explicitly use PCFShadowMap (not removed PCFSoftShadowMap)
      renderer.shadowMap.type = THREE.PCFShadowMap;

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

      // Scene + deep indigo storm dusk fog
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(COLORS.FOG_HEX);
      scene.fog = new THREE.FogExp2(COLORS.FOG_HEX, 0.0108);
      this.scene = scene;

      // Procedural Studio PMREM reflection map for glossy wet asphalt puddles & clearcoat paint
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      this.envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = this.envRenderTarget.texture;
      scene.environmentIntensity = 0.68;
      roomEnv.dispose();
      pmrem.dispose();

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

      // Three-point twilight alpine lighting rig
      const hemi = new THREE.HemisphereLight(
        COLORS.SKY_HEMI_HEX,
        COLORS.GROUND_HEMI_HEX,
        1.08,
      );
      scene.add(hemi);

      const moonLight = new THREE.DirectionalLight(COLORS.MOON_KEY_HEX, 1.55);
      moonLight.position.set(-22, 34, 16);
      moonLight.castShadow = !this.isSoftwareGl && this.qualityPreset === 'high';
      moonLight.shadow.mapSize.width = 1024;
      moonLight.shadow.mapSize.height = 1024;
      moonLight.shadow.camera.near = 2;
      moonLight.shadow.camera.far = 110;
      moonLight.shadow.camera.left = -24;
      moonLight.shadow.camera.right = 24;
      moonLight.shadow.camera.top = 24;
      moonLight.shadow.camera.bottom = -24;
      moonLight.shadow.bias = -0.0005;
      moonLight.shadow.normalBias = 0.025;
      scene.add(moonLight);
      scene.add(moonLight.target);
      this.moonLight = moonLight;

      const rimLight = new THREE.DirectionalLight(COLORS.RIM_LIGHT_HEX, 0.72);
      rimLight.position.set(18, 12, -32);
      scene.add(rimLight);

      // Materials & scene subsystems
      this.materials = createMaterialLibrary(renderer);

      // Procedural twilight storm sky dome
      this.skyDomeGeo = new THREE.SphereGeometry(375, 24, 16);
      this.skyDomeMesh = new THREE.Mesh(this.skyDomeGeo, this.materials.skyDome);
      scene.add(this.skyDomeMesh);

      this.treadmill = new RoadTreadmill(this.materials, this.isSoftwareGl);
      this.traffic = new TrafficManager(this.materials, this.isSoftwareGl);
      this.effects = new EffectsManager(this.materials, this.qualityPreset);
      this.playerRig = createPlayerCoupe(this.materials, this.isSoftwareGl);

      scene.add(this.treadmill.root);
      scene.add(this.traffic.root);
      scene.add(this.effects.root);
      scene.add(this.playerRig.root);

      // Selective cinematic HDR Bloom pipeline (used on GPU High Quality; bypassed on Balanced / SoftwareGL)
      if (!this.isSoftwareGl) {
        const composer = new EffectComposer(renderer);
        composer.setPixelRatio(this.getTargetPixelRatio());
        composer.setSize(width, height);
        composer.addPass(new RenderPass(scene, camera));

        const bloomPass = new UnrealBloomPass(
          new THREE.Vector2(Math.max(1, width / 2), Math.max(1, height / 2)),
          0.44, // subtle photographic headlight/taillight glow strength
          0.52, // soft mist halation radius
          0.95, // high threshold so only emissive lights, flames, sparks & cat-eyes bloom
        );
        composer.addPass(bloomPass);
        composer.addPass(new OutputPass());

        this.composer = composer;
        this.bloomPass = bloomPass;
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

  /**
   * Public API for React overlays & controls
   */
  startNewRun(): void {
    this.audio.unlock();
    this.reset('playing');
  }

  returnToMenu(): void {
    this.resetToAttract();
  }

  togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.input.clearAll();
      this.audio.updateContinuous(0, false, false, false);
      this.emitHudSnapshot(true);
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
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
    });
    this.emitHudSnapshot(true);
  }

  setQualityPreset(preset: QualityPreset): void {
    this.qualityPreset = preset;
    saveUserSettings({
      touchControls: this.touchControlsEnabled,
      quality: this.qualityPreset,
    });

    if (this.renderer) {
      const targetPr = this.getTargetPixelRatio();
      this.renderer.setPixelRatio(targetPr);
      const enableShadows = !this.isSoftwareGl && preset === 'high';
      this.renderer.shadowMap.enabled = enableShadows;
      this.moonLight.castShadow = enableShadows;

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
    this.speed = nextPhase === 'attract' ? 32.0 : PLAYER.BASE_CRUISE_SPEED;
    this.lateralOffset = PLAYER.INITIAL_LANE_X;
    this.lateralVelocity = 0;
    this.chassisRoll = 0;
    this.chassisPitch = 0;
    this.nitro = 1.0;
    this.nitroActive = false;
    this.isBraking = false;
    this.isScrapingRail = false;
    this.railNearMissCooldown = 0;
    this.combo = 1;
    this.maxCombo = 1;
    this.comboTimer = 0;
    this.nearMissEvent = null;
    this.nearMissDisplayTimer = 0;
    this.shakeIntensity = 0;
    this.crashTimer = 0;
    this.isNewRecord = false;
    this.newRecordId = null;
    this.currentFov =
      this.cameraMode === 'chase'
        ? CAMERA_CONFIG.CHASE_BASE_FOV
        : CAMERA_CONFIG.HOOD_BASE_FOV;

    this.input.clearAll();
    this.treadmill.reset(0);
    this.traffic.reset(true);
    this.effects.reset();

    this.playerRig.root.position.set(this.lateralOffset, 0, 0);
    this.playerRig.root.rotation.set(0, 0, 0);
    this.playerRig.bodyPivot.rotation.set(0, 0, 0);
    this.materials.playerTaillight.emissiveIntensity = 2.2;
    this.materials.playerRoadReflectRed.opacity = 0.36;
    this.playerRig.brakeLightGlow.intensity = 2.8;
    for (const f of this.playerRig.nitroFlames) {
      f.visible = false;
    }

    this.updateCamera(0.016, true);
    this.emitHudSnapshot(true);
  }

  private resetToAttract(): void {
    this.reset('attract');
  }

  private scheduleNextFrame(): void {
    if (this.disposed || !this.renderer) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = window.requestAnimationFrame(() => this.tick());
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

  private tick(): void {
    if (this.disposed || !this.renderer) return;

    const now = performance.now();
    // Clamp delta-time strictly to 0.05s
    const dt = Math.min(Math.max((now - this.lastTimestamp) / 1000, 0.001), 0.05);
    this.lastTimestamp = now;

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

    // Use selective HDR Bloom composer on High GPU mode; direct render on Balanced / Android / SoftwareGL
    if (!this.isSoftwareGl && this.qualityPreset === 'high' && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    if (now - this.lastHudEmit >= HUD_EMIT_INTERVAL_MS) {
      this.emitHudSnapshot(false);
    }

    this.scheduleNextFrame();
  }

  private stepAttract(dt: number): void {
    this.speed = THREE.MathUtils.damp(this.speed, 34.0, 2.5, dt);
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
      3.5,
      dt,
    );
    const steerProxy = THREE.MathUtils.clamp(
      (this.lateralOffset - prevX) / (dt * 12),
      -1,
      1,
    );

    this.chassisRoll = THREE.MathUtils.damp(
      this.chassisRoll,
      -steerProxy * 0.06,
      7,
      dt,
    );
    this.chassisPitch = THREE.MathUtils.damp(this.chassisPitch, 0, 7, dt);

    this.treadmill.update(this.distance);
    this.traffic.update(dt, this.distance, this.speed, true);
    this.effects.update(dt, this.speed, this.lateralOffset, false, 0, 0, 0);
    this.syncPlayerVisuals(dt, steerProxy);
    this.updateCamera(dt, false);
    this.audio.updateContinuous(0, false, false, false);
  }

  private stepPlaying(dt: number): void {
    const inp = this.input.getState();
    const difficulty = getDifficulty(this.distance);

    const minSpeed =
      PLAYER.BASE_MIN_SPEED +
      (PLAYER.MAX_MIN_SPEED - PLAYER.BASE_MIN_SPEED) * difficulty;
    const normalTopSpeed =
      PLAYER.BASE_TOP_SPEED + PLAYER.DIFFICULTY_TOP_BONUS * difficulty;

    const wantsNitro = inp.nitro && !inp.brake;
    if (
      wantsNitro &&
      (this.nitroActive ? this.nitro > 0.01 : this.nitro >= PLAYER.NITRO_MIN_START)
    ) {
      this.nitroActive = true;
      this.nitro = Math.max(0, this.nitro - PLAYER.NITRO_DRAIN_RATE * dt);
    } else {
      this.nitroActive = false;
      this.nitro = Math.min(1, this.nitro + PLAYER.NITRO_RECHARGE_RATE * dt);
    }

    this.isBraking = inp.brake && !this.nitroActive;

    if (this.nitroActive) {
      const nitroTop = normalTopSpeed + PLAYER.NITRO_SPEED_BONUS;
      this.speed = Math.min(nitroTop, this.speed + PLAYER.NITRO_ACCEL_RATE * dt);
    } else if (this.isBraking) {
      this.speed = Math.max(
        minSpeed * 0.72,
        this.speed - PLAYER.BRAKE_DECEL_RATE * dt,
      );
    } else if (inp.throttle) {
      this.speed = Math.min(
        normalTopSpeed,
        this.speed + PLAYER.ACCEL_RATE * dt,
      );
    } else {
      const cruiseTarget = Math.max(
        minSpeed + 5,
        PLAYER.BASE_CRUISE_SPEED + difficulty * 12,
      );
      if (this.speed > cruiseTarget) {
        this.speed = Math.max(
          cruiseTarget,
          this.speed - PLAYER.COAST_DECEL_RATE * dt,
        );
      } else {
        this.speed = Math.min(
          cruiseTarget,
          this.speed + PLAYER.ACCEL_RATE * 0.45 * dt,
        );
      }
    }

    const steerAxis = (inp.steerRight ? 1 : 0) - (inp.steerLeft ? 1 : 0);
    const curvature = getRoadCurvatureX(this.distance);
    const centrifugalPush = THREE.MathUtils.clamp(
      -curvature * this.speed * this.speed * PLAYER.CENTRIFUGAL_FACTOR,
      -3.8,
      3.8,
    );
    const targetLatVel = steerAxis * PLAYER.MAX_LATERAL_SPEED + centrifugalPush;
    this.lateralVelocity = THREE.MathUtils.damp(
      this.lateralVelocity,
      targetLatVel,
      PLAYER.LATERAL_DAMP,
      dt,
    );
    this.lateralOffset += this.lateralVelocity * dt;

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
      trafficCars: this.traffic.cars,
      railNearMissCooldown: this.railNearMissCooldown,
    });

    this.lateralOffset = outcome.clampedLateralOffset;
    this.isScrapingRail = outcome.scrapingRail;

    if (outcome.crashed) {
      this.triggerCrash();
      return;
    }

    if (outcome.scrapingRail) {
      if (
        (outcome.scrapeSide === 1 && this.lateralVelocity > 0) ||
        (outcome.scrapeSide === -1 && this.lateralVelocity < 0)
      ) {
        this.lateralVelocity = 0;
      }
      this.speed = Math.max(
        minSpeed * 0.78,
        this.speed * (1 - PLAYER.RAIL_SPEED_LOSS_RATE * dt),
      );
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.24);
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
        this.combo = Math.min(SCORING.MAX_COMBO, this.combo + 1);
        this.maxCombo = Math.max(this.maxCombo, this.combo);
        this.comboTimer = SCORING.COMBO_DURATION;
        this.nitro = Math.min(1, this.nitro + PLAYER.NITRO_NEAR_MISS_BONUS);

        const basePts =
          nm.type === 'traffic'
            ? SCORING.TRAFFIC_NEAR_MISS_BASE_POINTS
            : SCORING.RAIL_NEAR_MISS_BASE_POINTS;
        const awarded = basePts * this.combo;
        this.score += awarded;

        this.nearMissSeq++;
        this.nearMissEvent = {
          id: this.nearMissSeq,
          label: nm.label,
          points: awarded,
          combo: this.combo,
        };
        this.nearMissDisplayTimer = 0.95;
        this.audio.playNearMiss(this.combo);
      }
      this.emitHudSnapshot(true);
    }

    if (this.comboTimer > 0) {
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

    const speedFactor = 0.75 + (this.speed / PLAYER.BASE_TOP_SPEED) * 0.9;
    this.score +=
      deltaDist * SCORING.DISTANCE_POINTS_PER_METER * speedFactor * this.combo;

    const targetRoll = -steerAxis * 0.088;
    const targetPitch = this.isBraking ? 0.048 : this.nitroActive ? -0.038 : 0;
    this.chassisRoll = THREE.MathUtils.damp(this.chassisRoll, targetRoll, 9.5, dt);
    this.chassisPitch = THREE.MathUtils.damp(
      this.chassisPitch,
      targetPitch,
      8.0,
      dt,
    );

    const scrapeX =
      this.lateralOffset + outcome.scrapeSide * (PLAYER.HALF_WIDTH + 0.05);
    this.effects.update(
      dt,
      this.speed,
      this.lateralOffset,
      this.isScrapingRail,
      scrapeX,
      0,
      outcome.scrapeSide,
    );
    this.syncPlayerVisuals(dt, steerAxis);
    this.updateCamera(dt, false);

    const speedRatio =
      (this.speed - PLAYER.BASE_MIN_SPEED) /
      (PLAYER.BASE_TOP_SPEED - PLAYER.BASE_MIN_SPEED);
    this.audio.updateContinuous(
      speedRatio,
      this.nitroActive,
      this.isScrapingRail,
      true,
    );
  }

  private triggerCrash(): void {
    this.phase = 'crashed';
    this.crashTimer = 0;
    this.nitroActive = false;
    this.isScrapingRail = false;
    this.shakeIntensity = 0.72;
    this.input.clearAll();
    this.audio.updateContinuous(0, false, false, false);
    this.audio.playCrash();

    const saved = recordHighScore(this.score, this.distance, this.maxCombo);
    this.highScores = saved.scores;
    this.isNewRecord = saved.isNewRecord;
    this.newRecordId = saved.entryId;

    this.emitHudSnapshot(true);
  }

  private stepCrashed(dt: number): void {
    this.crashTimer += dt;
    this.speed = THREE.MathUtils.damp(this.speed, 0, 4.5, dt);
    this.distance += this.speed * dt;
    this.treadmill.update(this.distance);
    this.traffic.update(dt * 0.28, this.distance, this.speed, false);
    this.effects.update(
      dt,
      Math.max(6, this.speed),
      this.lateralOffset,
      false,
      0,
      0,
      0,
    );

    this.playerRig.bodyPivot.rotation.y = THREE.MathUtils.damp(
      this.playerRig.bodyPivot.rotation.y,
      0.26,
      5.5,
      dt,
    );
    this.playerRig.bodyPivot.rotation.z = THREE.MathUtils.damp(
      this.playerRig.bodyPivot.rotation.z,
      0.09,
      5.5,
      dt,
    );
    for (const f of this.playerRig.nitroFlames) {
      f.visible = false;
    }

    this.updateCamera(dt, false);
  }

  private syncPlayerVisuals(dt: number, steerAxis: number): void {
    const roadYaw = getRoadYaw(this.distance);
    const roadPitch = getRoadPitch(this.distance);

    this.playerRig.root.position.set(this.lateralOffset, 0, 0);
    this.playerRig.root.rotation.set(
      roadPitch,
      roadYaw - steerAxis * 0.065,
      0,
    );

    this.playerRig.bodyPivot.rotation.set(
      this.chassisPitch,
      0,
      this.chassisRoll,
    );

    this.moonLight.position.set(this.lateralOffset - 22, 34, 16);
    this.moonLight.target.position.set(this.lateralOffset, 0, -18);

    const wheelDelta = (this.speed * dt) / 0.36;
    for (let i = 0; i < this.playerRig.wheels.length; i++) {
      this.playerRig.wheels[i].rotation.x -= wheelDelta;
    }

    // Taillights & wet asphalt crimson reflection brighten sharply on braking
    const targetTailIntensity = this.isBraking ? 6.5 : 2.2;
    this.materials.playerTaillight.emissiveIntensity = THREE.MathUtils.damp(
      this.materials.playerTaillight.emissiveIntensity,
      targetTailIntensity,
      14,
      dt,
    );
    this.materials.playerRoadReflectRed.opacity = THREE.MathUtils.damp(
      this.materials.playerRoadReflectRed.opacity,
      this.isBraking ? 0.78 : 0.36,
      12,
      dt,
    );
    this.playerRig.brakeLightGlow.intensity = THREE.MathUtils.damp(
      this.playerRig.brakeLightGlow.intensity,
      this.isBraking ? 8.5 : 2.8,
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

    this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 8.5, dt);
    const shakeX = (Math.random() - 0.5) * this.shakeIntensity;
    const shakeY = (Math.random() - 0.5) * this.shakeIntensity * 0.7;

    if (this.cameraMode === 'hood' && this.phase !== 'crashed') {
      _camTargetPos.set(
        this.lateralOffset + shakeX * 0.35,
        1.32 + shakeY * 0.25,
        -0.55,
      );
      _camLookTarget.set(
        this.lateralOffset + Math.sin(-roadYaw) * 24,
        1.15 + Math.sin(roadPitch) * 24,
        -28,
      );
    } else {
      const pullback =
        this.phase === 'crashed' ? Math.min(3.5, this.crashTimer * 3.2) : 0;
      const heightLift =
        this.phase === 'crashed' ? Math.min(1.6, this.crashTimer * 1.4) : 0;
      const nitroOffsetZ = this.nitroActive ? 0.85 : 0;

      _camTargetPos.set(
        this.lateralOffset * 0.92 + shakeX,
        3.45 + heightLift + shakeY,
        7.4 + nitroOffsetZ + pullback,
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
      const followRate = this.cameraMode === 'hood' ? 24 : 11;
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
      this.cameraMode === 'hood'
        ? CAMERA_CONFIG.HOOD_BASE_FOV
        : CAMERA_CONFIG.CHASE_BASE_FOV;
    const speedRatio = THREE.MathUtils.clamp(
      (this.speed - PLAYER.BASE_MIN_SPEED) /
        (PLAYER.BASE_TOP_SPEED - PLAYER.BASE_MIN_SPEED),
      0,
      1,
    );
    const targetFov =
      baseFov +
      speedRatio * CAMERA_CONFIG.SPEED_FOV_BOOST +
      (this.nitroActive ? CAMERA_CONFIG.NITRO_FOV_BOOST : 0);

    const nextFov = immediate
      ? targetFov
      : THREE.MathUtils.damp(this.currentFov, targetFov, 6.5, dt);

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
      isScrapingRail: this.isScrapingRail,
      cameraMode: this.cameraMode,
      isMuted: this.audio.isMuted(),
      touchControlsEnabled: this.touchControlsEnabled,
      qualityPreset: this.qualityPreset,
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
      this.audio.updateContinuous(0, false, false, false);
      this.emitHudSnapshot(true);
    }
  };

  private readonly handleContextRestored = (): void => {
    this.lastTimestamp = performance.now();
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
    if (this.materials) this.materials.dispose();
    if (this.envRenderTarget) {
      this.envRenderTarget.dispose();
      this.envRenderTarget = null;
    }
    if (this.bloomPass) {
      this.bloomPass.dispose();
      this.bloomPass = null;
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
