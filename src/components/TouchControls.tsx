import { ChevronLeft, ChevronRight, Flame } from 'lucide-react';
import type { PointerEvent } from 'react';
import type { InputState } from '../game/types';

interface TouchControlsProps {
  onControlChange: (control: keyof InputState, pressed: boolean) => void;
  nitroActive: boolean;
}

export function TouchControls({
  onControlChange,
  nitroActive,
}: TouchControlsProps) {
  const bindPad = (control: keyof InputState) => ({
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      onControlChange(control, true);
    },
    onPointerUp: (e: PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      onControlChange(control, false);
    },
    onPointerCancel: () => {
      onControlChange(control, false);
    },
  });

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between p-4 md:hidden">
      {/* Left-hand steering pads */}
      <div className="pointer-events-auto flex items-center gap-3">
        <button
          type="button"
          aria-label="Steer left"
          {...bindPad('steerLeft')}
          className="flex h-14 w-16 items-center justify-center rounded-xl border border-slate-400/30 bg-[#0a0f22]/88 text-white active:bg-sky-400 active:text-slate-950 touch-none select-none"
        >
          <ChevronLeft className="h-7 w-7" />
        </button>
        <button
          type="button"
          aria-label="Steer right"
          {...bindPad('steerRight')}
          className="flex h-14 w-16 items-center justify-center rounded-xl border border-slate-400/30 bg-[#0a0f22]/88 text-white active:bg-sky-400 active:text-slate-950 touch-none select-none"
        >
          <ChevronRight className="h-7 w-7" />
        </button>
      </div>

      {/* Right-hand Brake & Nitro pads */}
      <div className="pointer-events-auto flex items-center gap-3">
        <button
          type="button"
          aria-label="Brake"
          {...bindPad('brake')}
          className="flex h-14 px-4 items-center justify-center rounded-xl border border-rose-400/35 bg-[#0a0f22]/88 text-xs font-semibold text-rose-300 active:bg-rose-500 active:text-white touch-none select-none"
        >
          Brake
        </button>
        <button
          type="button"
          aria-label="Nitro boost"
          {...bindPad('nitro')}
          className={`flex h-14 px-4 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold touch-none select-none ${
            nitroActive
              ? 'border-sky-300 bg-sky-400 text-slate-950'
              : 'border-sky-400/40 bg-[#0a0f22]/88 text-sky-300 active:bg-sky-400 active:text-slate-950'
          }`}
        >
          <Flame className="h-4 w-4" />
          <span>Nitro</span>
        </button>
      </div>
    </div>
  );
}
