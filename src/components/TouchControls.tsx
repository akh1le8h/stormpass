import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  memo,
  type PointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { InputState } from '../game/types';

/** Custom automotive handbrake caliper & parking-brake emblem SVG */
function HandbrakeIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Inner brake drum / disc */}
      <circle cx="12" cy="12" r="5.5" />
      {/* Left & right curved brake caliper shoes */}
      <path d="M5.2 6.6a8.6 8.6 0 0 0 0 10.8" />
      <path d="M18.8 6.6a8.6 8.6 0 0 1 0 10.8" />
      {/* Center exclamation / engaged lock bar */}
      <path d="M12 9.2v3.3" />
      <circle cx="12" cy="15.1" r="0.65" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Custom pressurized Nitrous Oxide (N2O) boost canister & flame jet SVG */
function NitroBottleIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Valve head & neck */}
      <path d="M9.5 3h5" />
      <path d="M12 3v2.5" />
      {/* Pressurized N2O cylinder body */}
      <rect x="7.5" y="5.5" width="9" height="12.5" rx="3" />
      {/* High-voltage boost bolt inside bottle */}
      <path d="M12.6 8.3l-2.4 3.4h2.2l-1 3.4 2.8-3.8h-2.2l0.6-3z" fill="currentColor" stroke="none" />
      {/* Exhaust jet thrust lines */}
      <path d="M9.5 21l1-1.5" />
      <path d="M12 21.5v-2" />
      <path d="M14.5 21l-1-1.5" />
    </svg>
  );
}

interface TouchControlsProps {
  onControlChange: (control: keyof InputState, pressed: boolean) => void;
  nitroActive: boolean;
  isDrifting: boolean;
}

interface TouchPadButtonProps {
  control: keyof InputState;
  label: string;
  pressed: boolean;
  onPressChange: (control: keyof InputState, active: boolean) => void;
  className: string;
  children: ReactNode;
}

/**
 * Native non-passive touch button immune to Android Chrome / iOS Safari long-press
 * text selection ("Copy text"), callouts, and multi-touch hold drops.
 */
function TouchPadButton({
  control,
  label,
  pressed,
  onPressChange,
  className,
  children,
}: TouchPadButtonProps) {
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const activeTouchesRef = useRef<Set<number>>(new Set());
  const mouseDownRef = useRef(false);
  const callbackRef = useRef(onPressChange);
  callbackRef.current = onPressChange;

  useEffect(() => {
    const el = btnRef.current;
    if (!el) return;

    const syncState = () => {
      const isActive =
        activeTouchesRef.current.size > 0 || mouseDownRef.current;
      callbackRef.current(control, isActive);
    };

    const handleTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      e.stopPropagation();
      for (let i = 0; i < e.changedTouches.length; i++) {
        activeTouchesRef.current.add(e.changedTouches[i].identifier);
      }
      syncState();
    };

    const handleTouchMove = (e: TouchEvent) => {
      e.preventDefault();
    };

    const handleTouchEndOrCancel = (e: TouchEvent) => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        activeTouchesRef.current.delete(e.changedTouches[i].identifier);
      }
      syncState();
    };

    const handleContextMenu = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };

    const handleSelectStart = (e: Event) => {
      e.preventDefault();
    };

    el.addEventListener('touchstart', handleTouchStart, { passive: false });
    el.addEventListener('touchmove', handleTouchMove, { passive: false });
    el.addEventListener('touchend', handleTouchEndOrCancel, { passive: false });
    el.addEventListener('touchcancel', handleTouchEndOrCancel, {
      passive: false,
    });
    el.addEventListener('contextmenu', handleContextMenu);
    el.addEventListener('selectstart', handleSelectStart);

    return () => {
      el.removeEventListener('touchstart', handleTouchStart);
      el.removeEventListener('touchmove', handleTouchMove);
      el.removeEventListener('touchend', handleTouchEndOrCancel);
      el.removeEventListener('touchcancel', handleTouchEndOrCancel);
      el.removeEventListener('contextmenu', handleContextMenu);
      el.removeEventListener('selectstart', handleSelectStart);
      activeTouchesRef.current.clear();
      mouseDownRef.current = false;
      callbackRef.current(control, false);
    };
  }, [control]);

  const handlePointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'touch') return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }
    mouseDownRef.current = true;
    onPressChange(control, true);
  };

  const handlePointerRelease = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'touch') return;
    e.preventDefault();
    mouseDownRef.current = false;
    onPressChange(control, activeTouchesRef.current.size > 0);
  };

  return (
    <button
      ref={btnRef}
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      draggable={false}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerRelease}
      onPointerCancel={handlePointerRelease}
      onLostPointerCapture={handlePointerRelease}
      className={`game-touch-pad select-none touch-none cursor-pointer ${className}`}
    >
      {children}
    </button>
  );
}

export const TouchControls = memo(function TouchControls({
  onControlChange,
  nitroActive,
  isDrifting,
}: TouchControlsProps) {
  const [pressedMap, setPressedMap] = useState<Record<keyof InputState, boolean>>({
    steerLeft: false,
    steerRight: false,
    throttle: false,
    brake: false,
    handbrake: false,
    nitro: false,
  });

  const handlePressChange = useCallback(
    (control: keyof InputState, active: boolean) => {
      setPressedMap((prev) =>
        prev[control] === active ? prev : { ...prev, [control]: active },
      );
      onControlChange(control, active);
    },
    [onControlChange],
  );

  return (
    <div
      className="game-touch-pad pointer-events-none fixed inset-x-0 bottom-5 sm:bottom-6 z-20 flex items-end justify-between safe-area-inset"
      aria-label="Touch driving controls"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Left Thumb Zone: Arcade Steering Paddles */}
      <div className="pointer-events-auto flex items-center gap-3">
        <TouchPadButton
          control="steerLeft"
          label="Steer left"
          pressed={pressedMap.steerLeft}
          onPressChange={handlePressChange}
          className={`clip-chamfer-sm flex h-[4.5rem] w-[4.75rem] sm:h-20 sm:w-22 items-center justify-center border-2 transition-transform duration-75 ${
            pressedMap.steerLeft
              ? 'scale-95 border-cyan-300 bg-cyan-400 text-slate-950 shadow-[0_0_20px_rgba(34,211,238,0.55)]'
              : 'border-cyan-400/35 bg-[#080d1d]/85 text-cyan-100'
          }`}
        >
          <ChevronLeft className="pointer-events-none h-9 w-9 stroke-[2.6]" />
        </TouchPadButton>

        <TouchPadButton
          control="steerRight"
          label="Steer right"
          pressed={pressedMap.steerRight}
          onPressChange={handlePressChange}
          className={`clip-chamfer-sm flex h-[4.5rem] w-[4.75rem] sm:h-20 sm:w-22 items-center justify-center border-2 transition-transform duration-75 ${
            pressedMap.steerRight
              ? 'scale-95 border-cyan-300 bg-cyan-400 text-slate-950 shadow-[0_0_20px_rgba(34,211,238,0.55)]'
              : 'border-cyan-400/35 bg-[#080d1d]/85 text-cyan-100'
          }`}
        >
          <ChevronRight className="pointer-events-none h-9 w-9 stroke-[2.6]" />
        </TouchPadButton>
      </div>

      {/* Right Thumb Zone: Handbrake + Nitro (top row), Brake & Gas Pedals (bottom row) */}
      <div className="pointer-events-auto flex flex-col items-end gap-2">
        <div className="flex items-center gap-2">
          <TouchPadButton
            control="handbrake"
            label="Handbrake"
            pressed={pressedMap.handbrake}
            onPressChange={handlePressChange}
            className={`clip-slant flex h-11 sm:h-12 min-w-[6.35rem] sm:min-w-[7rem] items-center justify-center gap-1.5 border-2 px-3 font-display text-[11px] sm:text-xs font-bold italic tracking-wider uppercase transition-transform duration-75 ${
              isDrifting || pressedMap.handbrake
                ? 'scale-95 border-amber-200 bg-amber-400 text-slate-950 shadow-[0_0_20px_rgba(251,191,36,0.6)]'
                : 'border-amber-400/50 bg-[#080d1d]/85 text-amber-300'
            }`}
          >
            <HandbrakeIcon className="pointer-events-none h-4 w-4 shrink-0" />
            <span className="pointer-events-none select-none">HANDBRAKE</span>
          </TouchPadButton>

          <TouchPadButton
            control="nitro"
            label="Nitro boost"
            pressed={pressedMap.nitro}
            onPressChange={handlePressChange}
            className={`clip-slant flex h-11 sm:h-12 min-w-[5.25rem] sm:min-w-[5.85rem] items-center justify-center gap-1.5 border-2 px-3 font-display text-[11px] sm:text-xs font-bold italic tracking-wider uppercase transition-transform duration-75 ${
              nitroActive || pressedMap.nitro
                ? 'scale-95 border-cyan-200 bg-cyan-400 text-slate-950 shadow-[0_0_24px_rgba(34,211,238,0.65)]'
                : 'border-cyan-400/50 bg-[#080d1d]/85 text-cyan-300'
            }`}
          >
            <NitroBottleIcon className="pointer-events-none h-4 w-4 shrink-0" />
            <span className="pointer-events-none select-none">NITRO</span>
          </TouchPadButton>
        </div>

        <div className="flex items-end gap-2">
          <TouchPadButton
            control="brake"
            label="Brake"
            pressed={pressedMap.brake}
            onPressChange={handlePressChange}
            className={`clip-chamfer-sm flex h-[4.25rem] w-[4.65rem] sm:h-[4.75rem] sm:w-20 flex-col items-center justify-center gap-1 border-2 font-display text-xs font-bold tracking-wider uppercase transition-transform duration-75 ${
              pressedMap.brake
                ? 'scale-95 border-rose-300 bg-rose-500 text-white shadow-[0_0_20px_rgba(244,63,94,0.6)]'
                : 'border-rose-500/45 bg-[#080d1d]/85 text-rose-300'
            }`}
          >
            <span className="pointer-events-none block h-1 w-8 rounded-full bg-current opacity-60" />
            <span className="pointer-events-none select-none">BRAKE</span>
          </TouchPadButton>

          <TouchPadButton
            control="throttle"
            label="Gas"
            pressed={pressedMap.throttle}
            onPressChange={handlePressChange}
            className={`clip-chamfer-sm flex h-[5.15rem] w-[4.9rem] sm:h-[5.6rem] sm:w-22 flex-col items-center justify-center gap-1.5 border-2 font-display text-xs font-bold tracking-wider uppercase transition-transform duration-75 ${
              pressedMap.throttle
                ? 'scale-95 border-emerald-200 bg-emerald-400 text-slate-950 shadow-[0_0_22px_rgba(52,211,153,0.55)]'
                : 'border-emerald-400/45 bg-[#080d1d]/85 text-emerald-200'
            }`}
          >
            <span className="pointer-events-none flex flex-col gap-1 opacity-65">
              <span className="block h-0.5 w-8 bg-current" />
              <span className="block h-0.5 w-8 bg-current" />
            </span>
            <span className="pointer-events-none select-none">GAS</span>
          </TouchPadButton>
        </div>
      </div>
    </div>
  );
});
