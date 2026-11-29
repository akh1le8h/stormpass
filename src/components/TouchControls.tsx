import { ChevronLeft, ChevronRight, Flame } from 'lucide-react';
import { type MouseEvent, type PointerEvent, useState } from 'react';
import type { InputState } from '../game/types';

interface TouchControlsProps {
  onControlChange: (control: keyof InputState, pressed: boolean) => void;
  nitroActive: boolean;
}

export function TouchControls({
  onControlChange,
  nitroActive,
}: TouchControlsProps) {
  const [pressedMap, setPressedMap] = useState<Record<keyof InputState, boolean>>({
    steerLeft: false,
    steerRight: false,
    throttle: false,
    brake: false,
    nitro: false,
  });

  const setControl = (control: keyof InputState, active: boolean) => {
    setPressedMap((prev) =>
      prev[control] === active ? prev : { ...prev, [control]: active },
    );
    onControlChange(control, active);
  };

  const bindPad = (control: keyof InputState) => ({
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable
      }
      setControl(control, true);
    },
    onPointerUp: (e: PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      setControl(control, false);
    },
    onPointerCancel: () => {
      setControl(control, false);
    },
    onLostPointerCapture: () => {
      setControl(control, false);
    },
    onContextMenu: (e: MouseEvent) => {
      e.preventDefault();
    },
  });

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between safe-area-inset"
      aria-label="Touch driving controls"
    >
      {/* Left Thumb Zone: Steer Left & Steer Right */}
      <div className="pointer-events-auto flex items-center gap-3">
        <button
          type="button"
          aria-label="Steer left"
          {...bindPad('steerLeft')}
          className={`flex h-16 w-[4.5rem] sm:h-18 sm:w-20 items-center justify-center rounded-xl border transition-colors touch-none select-none cursor-pointer ${
            pressedMap.steerLeft
              ? 'border-sky-300 bg-sky-400 text-slate-950'
              : 'border-slate-400/35 bg-[#0a0f22]/88 text-white'
          }`}
        >
          <ChevronLeft className="h-8 w-8" />
        </button>

        <button
          type="button"
          aria-label="Steer right"
          {...bindPad('steerRight')}
          className={`flex h-16 w-[4.5rem] sm:h-18 sm:w-20 items-center justify-center rounded-xl border transition-colors touch-none select-none cursor-pointer ${
            pressedMap.steerRight
              ? 'border-sky-300 bg-sky-400 text-slate-950'
              : 'border-slate-400/35 bg-[#0a0f22]/88 text-white'
          }`}
        >
          <ChevronRight className="h-8 w-8" />
        </button>
      </div>

      {/* Right Thumb Zone: Nitro (top), Brake & Gas/Throttle (bottom) */}
      <div className="pointer-events-auto flex flex-col items-end gap-2.5">
        <button
          type="button"
          aria-label="Nitro boost"
          {...bindPad('nitro')}
          className={`flex h-12 min-w-[9.5rem] sm:min-w-[10.5rem] items-center justify-center gap-1.5 rounded-xl border px-4 text-xs font-semibold tracking-wide transition-colors touch-none select-none cursor-pointer ${
            nitroActive || pressedMap.nitro
              ? 'border-sky-200 bg-sky-400 text-slate-950'
              : 'border-sky-400/45 bg-[#0a0f22]/88 text-sky-300'
          }`}
        >
          <Flame className="h-4 w-4" />
          <span>Nitro</span>
        </button>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            aria-label="Brake"
            {...bindPad('brake')}
            className={`flex h-16 w-[4.5rem] sm:w-20 items-center justify-center rounded-xl border text-xs font-semibold transition-colors touch-none select-none cursor-pointer ${
              pressedMap.brake
                ? 'border-rose-300 bg-rose-500 text-white'
                : 'border-rose-400/40 bg-[#0a0f22]/88 text-rose-300'
            }`}
          >
            Brake
          </button>

          <button
            type="button"
            aria-label="Throttle"
            {...bindPad('throttle')}
            className={`flex h-16 w-[4.5rem] sm:w-20 items-center justify-center rounded-xl border text-xs font-semibold transition-colors touch-none select-none cursor-pointer ${
              pressedMap.throttle
                ? 'border-white bg-slate-100 text-slate-950'
                : 'border-slate-300/40 bg-[#0a0f22]/88 text-white'
            }`}
          >
            Gas
          </button>
        </div>
      </div>
    </div>
  );
}
