import type { InputState } from './types';

export interface InputCallbacks {
  onToggleCamera: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onPrimaryAction: () => void;
  onQuickRestart: () => void;
}

export class InputController {
  private readonly keyState: InputState = {
    steerLeft: false,
    steerRight: false,
    throttle: false,
    brake: false,
    handbrake: false,
    nitro: false,
  };

  private readonly touchState: InputState = {
    steerLeft: false,
    steerRight: false,
    throttle: false,
    brake: false,
    handbrake: false,
    nitro: false,
  };

  private readonly combinedState: InputState = {
    steerLeft: false,
    steerRight: false,
    throttle: false,
    brake: false,
    handbrake: false,
    nitro: false,
  };

  private readonly callbacks: InputCallbacks;
  private attached = false;

  constructor(callbacks: InputCallbacks) {
    this.callbacks = callbacks;
  }

  attach(): void {
    if (this.attached) return;
    this.attached = true;
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
  }

  detach(): void {
    if (!this.attached) return;
    this.attached = false;
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    this.clearAll();
  }

  clearAll(): void {
    this.keyState.steerLeft = false;
    this.keyState.steerRight = false;
    this.keyState.throttle = false;
    this.keyState.brake = false;
    this.keyState.handbrake = false;
    this.keyState.nitro = false;
    this.touchState.steerLeft = false;
    this.touchState.steerRight = false;
    this.touchState.throttle = false;
    this.touchState.brake = false;
    this.touchState.handbrake = false;
    this.touchState.nitro = false;
  }

  setTouchControl(control: keyof InputState, pressed: boolean): void {
    this.touchState[control] = pressed;
  }

  getState(): InputState {
    this.combinedState.steerLeft =
      this.keyState.steerLeft || this.touchState.steerLeft;
    this.combinedState.steerRight =
      this.keyState.steerRight || this.touchState.steerRight;
    this.combinedState.throttle =
      this.keyState.throttle || this.touchState.throttle;
    this.combinedState.brake = this.keyState.brake || this.touchState.brake;
    this.combinedState.handbrake =
      this.keyState.handbrake || this.touchState.handbrake;
    this.combinedState.nitro = this.keyState.nitro || this.touchState.nitro;
    return this.combinedState;
  }

  private readonly handleWindowBlur = (): void => {
    this.clearAll();
  };

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;

    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    switch (code) {
      case 'KeyA':
      case 'ArrowLeft':
        this.keyState.steerLeft = true;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.keyState.steerRight = true;
        break;
      case 'KeyW':
      case 'ArrowUp':
        this.keyState.throttle = true;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.keyState.brake = true;
        break;
      case 'Space':
      case 'KeyE':
        if (!e.repeat && code === 'Space') {
          this.callbacks.onPrimaryAction();
        }
        this.keyState.handbrake = true;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
      case 'KeyF':
        this.keyState.nitro = true;
        break;
      case 'Enter':
        if (!e.repeat) {
          this.callbacks.onPrimaryAction();
        }
        break;
      case 'KeyC':
        if (!e.repeat) {
          this.callbacks.onToggleCamera();
        }
        break;
      case 'KeyM':
        if (!e.repeat) {
          this.callbacks.onToggleMute();
        }
        break;
      case 'Escape':
      case 'KeyP':
        if (!e.repeat) {
          this.callbacks.onTogglePause();
        }
        break;
      case 'KeyR':
        if (!e.repeat) {
          this.callbacks.onQuickRestart();
        }
        break;
      default:
        break;
    }
  };

  private readonly handleKeyUp = (e: KeyboardEvent): void => {
    switch (e.code) {
      case 'KeyA':
      case 'ArrowLeft':
        this.keyState.steerLeft = false;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.keyState.steerRight = false;
        break;
      case 'KeyW':
      case 'ArrowUp':
        this.keyState.throttle = false;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.keyState.brake = false;
        break;
      case 'Space':
      case 'KeyE':
        this.keyState.handbrake = false;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
      case 'KeyF':
        this.keyState.nitro = false;
        break;
      default:
        break;
    }
  };
}
