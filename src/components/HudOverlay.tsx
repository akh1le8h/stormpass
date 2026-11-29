import {
  Camera,
  Flame,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Snowflake,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getCarSpec } from '../game/constants';
import type { HudSnapshot, QualityPreset } from '../game/types';

interface HudOverlayProps {
  hud: HudSnapshot;
  isFullscreen: boolean;
  onToggleCamera: () => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onReturnToMenu: () => void;
  onSetTouchControls: (enabled: boolean) => void;
  onSetQuality: (quality: QualityPreset) => void;
}

const DRIVETRAIN_RANGES: ReadonlyArray<readonly [number, number]> = [
  [0, 50],
  [38, 88],
  [72, 128],
  [110, 168],
  [150, 212],
  [190, 275],
];

/**
 * Computes realistic 6-speed drivetrain gear and per-gear RPM ratio [0..1]
 * scaling seamlessly for high-output hypercars too.
 */
function computeDrivetrain(speedKmh: number): { gear: number; rpmNorm: number } {
  let gearIdx = 0;
  if (speedKmh >= 196) gearIdx = 5;
  else if (speedKmh >= 154) gearIdx = 4;
  else if (speedKmh >= 114) gearIdx = 3;
  else if (speedKmh >= 76) gearIdx = 2;
  else if (speedKmh >= 42) gearIdx = 1;

  const [minKmh, maxKmh] = DRIVETRAIN_RANGES[gearIdx];
  const raw = (speedKmh - minKmh) / (maxKmh - minKmh);
  const rpmNorm = Math.min(1, Math.max(0.16, 0.22 + raw * 0.78));
  return { gear: gearIdx + 1, rpmNorm };
}

function polarPoint(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number,
  clockwise = true,
): string {
  const start = polarPoint(cx, cy, r, startAngle);
  const end = polarPoint(cx, cy, r, endAngle);
  const sweepSpan = Math.abs(endAngle - startAngle);
  const largeArc = sweepSpan > 180 ? '1' : '0';
  const sweepFlag = clockwise ? '1' : '0';
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} ${sweepFlag} ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

const RPM_START = -128;
const RPM_END = 128;
const RPM_TRACK_PATH = describeArc(92, 94, 72, RPM_START, RPM_END, true);
const RPM_REDLINE_PATH = describeArc(92, 94, 72, 74, RPM_END, true);
const RPM_ARC_LEN = (2 * Math.PI * 72 * (RPM_END - RPM_START)) / 360;

const NOS_START = 218;
const NOS_END = 142;
const NOS_TRACK_PATH = describeArc(92, 94, 83, NOS_START, NOS_END, false);
const NOS_ARC_LEN = (2 * Math.PI * 83 * Math.abs(NOS_START - NOS_END)) / 360;

export function HudOverlay({
  hud,
  isFullscreen,
  onToggleCamera,
  onToggleMute,
  onToggleFullscreen,
  onTogglePause,
  onRestart,
  onReturnToMenu,
  onSetTouchControls,
  onSetQuality,
}: HudOverlayProps) {
  const compactTouch = hud.touchControlsEnabled;
  const nitroPercent = Math.round(hud.nitroRatio * 100);
  const comboPercent = Math.round(hud.comboTimerRatio * 100);
  const cyclePercent = Math.round(
    Math.min(1, Math.max(0, hud.cyclePhaseProgress)) * 100,
  );
  const { gear, rpmNorm } = computeDrivetrain(hud.speedKmh);
  const activeCar = getCarSpec(hud.selectedCarId);

  const distanceText =
    hud.distanceMeters >= 1000
      ? `${(hud.distanceMeters / 1000).toFixed(2)} KM`
      : `${hud.distanceMeters} M`;

  const rpmDashOffset = RPM_ARC_LEN * (1 - rpmNorm);
  const nosDashOffset =
    NOS_ARC_LEN * (1 - Math.min(1, Math.max(0, hud.nitroRatio)));

  const rpmStrokeColor = hud.nitroActive
    ? '#22d3ee'
    : hud.isDrifting
      ? '#fbbf24'
      : rpmNorm > 0.82
        ? '#f43f5e'
        : rpmNorm > 0.62
          ? '#f59e0b'
          : '#38bdf8';

  return (
    <>
      <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between safe-area-inset select-none">
        {/* Top Row: Score/Chain Wing (Left), Day Cycle & Action Popups (Center), Utility Controls (Right) */}
        <div className="flex items-start justify-between gap-2">
          {/* Top-Left: Aerodynamic Score, 2X Wrong-Lane Highlight & Uncapped Chain Wing */}
          <div
            className={`clip-hud-wing border bg-[#070d1c]/84 shadow-[0_8px_28px_rgba(0,0,0,0.45)] transition-colors ${
              compactTouch
                ? 'min-w-[138px] sm:min-w-[172px] pl-2.5 pr-4 py-1.5 sm:pl-3 sm:pr-5 sm:py-2'
                : 'min-w-[172px] sm:min-w-[224px] pl-3.5 pr-6 py-2.5 sm:pl-4 sm:pr-7 sm:py-3'
            } ${hud.isWrongWay ? 'border-rose-400/60' : 'border-white/14'}`}
          >
            <div className="flex items-baseline justify-between gap-2.5">
              <span
                className={`font-display font-bold uppercase tracking-[0.18em] ${
                  compactTouch ? 'text-[9px]' : 'text-[10px]'
                } ${hud.isWrongWay ? 'text-rose-300' : 'text-cyan-300'}`}
              >
                {hud.isWrongWay ? 'Score · 2X' : 'Score'}
              </span>
              <span
                className={`font-mono-tabular font-semibold text-slate-300 ${
                  compactTouch ? 'text-[10px]' : 'text-[11px]'
                }`}
              >
                {distanceText}
              </span>
            </div>
            <div
              className={`mt-0.5 font-display font-bold italic tracking-tight text-white font-mono-tabular leading-none ${
                compactTouch
                  ? 'text-xl sm:text-2xl'
                  : 'text-2xl sm:text-[2rem]'
              }`}
            >
              {hud.score.toLocaleString()}
            </div>

            {/* Uncapped Chain Multiplier Bar (breaks below 80 km/h) */}
            <div
              className={`border-t border-white/10 ${
                compactTouch ? 'mt-1.5 pt-1.5' : 'mt-2 pt-2'
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span
                  className={`font-display font-bold uppercase tracking-[0.14em] text-slate-400 ${
                    compactTouch ? 'text-[8.5px]' : 'text-[10px]'
                  }`}
                >
                  {hud.speedKmh < 80 ? '80+ KM/H TO CHAIN' : 'Chain'}
                </span>
                <span
                  className={`font-display font-bold italic font-mono-tabular leading-none ${
                    compactTouch ? 'text-sm' : 'text-base'
                  } ${
                    hud.combo > 1
                      ? 'text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.5)]'
                      : 'text-slate-500'
                  }`}
                >
                  x{hud.combo}
                </span>
              </div>
              <div
                className={`w-full overflow-hidden bg-slate-800/95 ${
                  compactTouch ? 'mt-1 h-1' : 'mt-1.5 h-1.5'
                }`}
              >
                <div
                  className="h-full bg-gradient-to-r from-amber-500 via-yellow-300 to-white transition-[width] duration-75"
                  style={{ width: `${comboPercent}%` }}
                />
              </div>
            </div>
          </div>

          {/* Top-Center: Day/Night Cycle Counter + Clean 2X Wrong-Lane Tag + Kinetic Action Popups */}
          <div className="pointer-events-none flex-1 flex flex-col items-center gap-1.5 pt-0.5">
            <div
              className={`clip-slant flex items-center gap-2 border border-white/14 bg-[#070d1c]/82 shadow-[0_6px_20px_rgba(0,0,0,0.4)] ${
                compactTouch ? 'px-3 py-1' : 'px-4 py-1.5 gap-2.5'
              }`}
            >
              <span
                className={`font-display font-bold italic tracking-wider text-white font-mono-tabular whitespace-nowrap ${
                  compactTouch ? 'text-[11px] sm:text-xs' : 'text-xs sm:text-sm'
                }`}
              >
                DAY {hud.dayCount}
              </span>
              <span className="h-3 w-px bg-white/15" aria-hidden="true" />
              <div className="flex items-center gap-1.5 whitespace-nowrap">
                {hud.inSnowZone ? (
                  <Snowflake className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                ) : (
                  <Sun className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                )}
                <span
                  className={`font-display font-bold tracking-wider uppercase ${
                    compactTouch ? 'text-[10px]' : 'text-[11px]'
                  } ${hud.inSnowZone ? 'text-sky-200' : 'text-amber-200'}`}
                >
                  {hud.inSnowZone ? 'SNOW NIGHT' : 'ALPINE DAY'}
                </span>
              </div>
              <div
                className="hidden sm:block h-1.5 w-14 overflow-hidden bg-slate-800"
                aria-hidden="true"
              >
                <div
                  className={`h-full transition-[width] duration-150 ${
                    hud.inSnowZone ? 'bg-sky-300' : 'bg-amber-300'
                  }`}
                  style={{ width: `${cyclePercent}%` }}
                />
              </div>
            </div>

            {/* Clean, Compact Wrong-Lane 2X Badge */}
            {hud.isWrongWay && (
              <div className="clip-slant inline-flex items-center justify-center border border-rose-400/80 bg-[#2a0a14]/92 px-3.5 py-0.5 shadow-[0_0_18px_rgba(244,63,94,0.4)]">
                <span className="font-display text-sm sm:text-base font-bold italic tracking-widest text-rose-300 leading-none">
                  2X
                </span>
              </div>
            )}

            {/* Slanted Kinetic Near-Miss Popup */}
            {hud.nearMissEvent && (
              <div
                key={hud.nearMissEvent.id}
                className="animate-near-miss clip-slant border border-amber-300/60 bg-[#090f24]/92 px-4 py-1 text-center shadow-[0_0_24px_rgba(251,191,36,0.3)]"
              >
                <div className="font-display text-sm sm:text-lg font-bold italic uppercase tracking-wider text-amber-300 leading-tight">
                  {hud.nearMissEvent.label}!
                </div>
                <div className="font-mono-tabular text-xs font-bold text-cyan-200">
                  +{hud.nearMissEvent.points.toLocaleString()} · x
                  {hud.nearMissEvent.combo}
                  {hud.nearMissEvent.wrongWayBonus ? ' · 2X' : ''} · +NOS
                </div>
              </div>
            )}

            {/* Live High-Speed Drift Indicator */}
            {hud.isDrifting && (
              <div className="animate-drift-badge clip-slant border border-amber-400/70 bg-amber-500/20 px-4 py-1 text-center">
                <span className="font-display text-xs sm:text-sm font-bold italic uppercase tracking-[0.18em] text-amber-200">
                  DRIFTING · FILLING NOS
                </span>
              </div>
            )}
          </div>

          {/* Top-Right: Compact Racing Utility Switches (Camera, Fullscreen, Audio, Pause) */}
          <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onToggleCamera}
              className="clip-chamfer-sm min-h-[40px] inline-flex items-center gap-1.5 border border-white/15 bg-[#070d1c]/85 px-2.5 sm:px-3 py-2 font-display text-xs font-bold uppercase tracking-wider text-slate-100 hover:border-cyan-400/70 hover:text-cyan-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Toggle Camera (C)"
            >
              <Camera className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {hud.cameraMode === 'chase' ? 'Chase' : 'Hood'}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleFullscreen}
              className="clip-chamfer-sm min-h-[40px] min-w-[40px] inline-flex items-center justify-center border border-white/15 bg-[#070d1c]/85 p-2 text-slate-100 hover:border-cyan-400/70 hover:text-cyan-200 transition-colors shrink-0 cursor-pointer"
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4 text-cyan-300" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              className="clip-chamfer-sm min-h-[40px] min-w-[40px] inline-flex items-center justify-center border border-white/15 bg-[#070d1c]/85 p-2 text-slate-100 hover:border-cyan-400/70 hover:text-cyan-200 transition-colors shrink-0 cursor-pointer"
              aria-label={hud.isMuted ? 'Unmute audio' : 'Mute audio'}
              title="Toggle Audio (M)"
            >
              {hud.isMuted ? (
                <VolumeX className="h-4 w-4 text-rose-400" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={onTogglePause}
              className="clip-chamfer-sm min-h-[40px] min-w-[40px] inline-flex items-center justify-center border border-white/15 bg-[#070d1c]/85 p-2 text-slate-100 hover:border-cyan-400/70 hover:text-cyan-200 transition-colors shrink-0 cursor-pointer"
              aria-label={hud.phase === 'paused' ? 'Resume run' : 'Pause run'}
              title="Pause (Esc)"
            >
              {hud.phase === 'paused' ? (
                <Play className="h-4 w-4" />
              ) : (
                <Pause className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Bottom-Right: Curved SVG Motorsport Tachometer, Digital Speedo, Gear & NOS Dial */}
        <div
          className={`flex items-end justify-end transition-[padding] duration-150 ${
            compactTouch ? 'pb-[11.25rem] sm:pb-[12.25rem]' : 'pb-0'
          }`}
        >
          <div className="flex flex-col items-end gap-1">
            {(hud.onRoadSnow || hud.isScrapingRail) && (
              <div className="flex flex-wrap justify-end gap-1.5">
                {hud.onRoadSnow && (
                  <div className="clip-slant border border-sky-300/60 bg-[#081529]/90 px-2.5 py-0.5 font-display text-[10px] font-bold italic uppercase tracking-wider text-sky-200">
                    SNOW SLIDE
                  </div>
                )}
                {hud.isScrapingRail && (
                  <div className="clip-slant border border-amber-400/60 bg-[#201207]/90 px-2.5 py-0.5 font-display text-[10px] font-bold italic uppercase tracking-wider text-amber-300">
                    RAIL SCRAPE
                  </div>
                )}
              </div>
            )}

            <div
              className={`relative ${
                compactTouch
                  ? 'h-[112px] w-[112px] sm:h-[126px] sm:w-[126px]'
                  : 'h-[168px] w-[168px] sm:h-[188px] sm:w-[188px]'
              }`}
            >
              <svg
                viewBox="0 0 184 184"
                className="h-full w-full drop-shadow-[0_10px_28px_rgba(0,0,0,0.65)]"
                aria-hidden="true"
              >
                <circle
                  cx="92"
                  cy="94"
                  r="86"
                  fill="rgba(7, 13, 28, 0.84)"
                  stroke="rgba(255, 255, 255, 0.12)"
                  strokeWidth="1.5"
                />
                <circle
                  cx="92"
                  cy="94"
                  r="60"
                  fill="none"
                  stroke="rgba(148, 163, 184, 0.12)"
                  strokeWidth="1"
                />
                <path
                  d={RPM_TRACK_PATH}
                  fill="none"
                  stroke="rgba(30, 41, 59, 0.95)"
                  strokeWidth={compactTouch ? '7.5' : '9'}
                  strokeLinecap="butt"
                />
                <path
                  d={RPM_REDLINE_PATH}
                  fill="none"
                  stroke="rgba(244, 63, 94, 0.3)"
                  strokeWidth={compactTouch ? '7.5' : '9'}
                  strokeLinecap="butt"
                />
                <path
                  d={RPM_TRACK_PATH}
                  fill="none"
                  stroke={rpmStrokeColor}
                  strokeWidth={compactTouch ? '7.5' : '9'}
                  strokeLinecap="butt"
                  strokeDasharray={RPM_ARC_LEN}
                  strokeDashoffset={rpmDashOffset}
                  style={{ transition: 'stroke-dashoffset 60ms linear' }}
                />
                <path
                  d={NOS_TRACK_PATH}
                  fill="none"
                  stroke="rgba(30, 41, 59, 0.95)"
                  strokeWidth={compactTouch ? '4.2' : '5'}
                  strokeLinecap="round"
                />
                <path
                  d={NOS_TRACK_PATH}
                  fill="none"
                  stroke={
                    hud.nitroActive
                      ? '#67e8f9'
                      : hud.isDrifting
                        ? '#fbbf24'
                        : '#06b6d4'
                  }
                  strokeWidth={compactTouch ? '4.2' : '5'}
                  strokeLinecap="round"
                  strokeDasharray={NOS_ARC_LEN}
                  strokeDashoffset={nosDashOffset}
                  style={{ transition: 'stroke-dashoffset 75ms linear' }}
                />
              </svg>

              <div
                className={`absolute inset-0 flex flex-col items-center justify-center ${
                  compactTouch ? 'pt-1' : 'pt-2'
                }`}
              >
                <span
                  className={`font-display font-bold uppercase tracking-[0.2em] text-slate-400 ${
                    compactTouch ? 'text-[8px]' : 'text-[10px]'
                  }`}
                >
                  {hud.nitroActive
                    ? 'BOOST'
                    : hud.isDrifting
                      ? 'DRIFT'
                      : hud.isHandbraking
                        ? 'H-BRAKE'
                        : 'KM/H'}
                </span>
                <span
                  className={`font-display font-bold italic leading-none font-mono-tabular ${
                    compactTouch
                      ? 'text-2xl sm:text-[1.75rem]'
                      : 'text-4xl sm:text-[2.85rem]'
                  } ${
                    hud.nitroActive
                      ? 'text-cyan-300'
                      : hud.isDrifting
                        ? 'text-amber-300'
                        : hud.isBraking
                          ? 'text-rose-400'
                          : 'text-white'
                  }`}
                >
                  {hud.speedKmh}
                </span>

                <div
                  className={`flex items-center ${
                    compactTouch ? 'mt-0.5 gap-1' : 'mt-1 gap-2'
                  }`}
                >
                  <span
                    className={`font-display font-bold italic text-cyan-300 font-mono-tabular ${
                      compactTouch ? 'text-[10px]' : 'text-xs'
                    }`}
                  >
                    {hud.nitroActive ? 'N6' : `G${gear}`}
                  </span>
                  <span className="text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  <span
                    className={`inline-flex items-center gap-0.5 font-mono-tabular font-bold text-cyan-200 ${
                      compactTouch ? 'text-[9.5px]' : 'text-[11px]'
                    }`}
                  >
                    <Flame
                      className={`fill-current text-cyan-400 ${
                        compactTouch ? 'h-2.5 w-2.5' : 'h-3 w-3'
                      }`}
                    />
                    {nitroPercent}%
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Motorsport Pause Overlay */}
      {hud.phase === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#050914]/80 p-4">
          <div className="clip-chamfer relative w-full max-w-xs border border-white/15 bg-[#080e20] p-6 shadow-2xl">
            <h2 className="font-display text-3xl font-bold italic uppercase tracking-wide text-white">
              Paused
            </h2>
            <p className="mt-1 text-xs font-semibold tracking-wider text-cyan-200/85 font-mono-tabular">
              {activeCar.name} · {hud.score.toLocaleString()} PTS · DAY{' '}
              {hud.dayCount}
            </p>

            <div className="mt-4 space-y-2.5 border-y border-white/10 py-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display font-bold uppercase tracking-wider text-slate-300">
                  Touch Controls
                </span>
                <button
                  type="button"
                  onClick={() => onSetTouchControls(!hud.touchControlsEnabled)}
                  className={`clip-chamfer-sm px-3.5 py-1.5 font-display font-bold uppercase tracking-wider cursor-pointer ${
                    hud.touchControlsEnabled
                      ? 'bg-cyan-400 text-slate-950'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {hud.touchControlsEnabled ? 'ON' : 'OFF'}
                </button>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-display font-bold uppercase tracking-wider text-slate-300">
                  Graphics
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onSetQuality(
                      hud.qualityPreset === 'high' ? 'balanced' : 'high',
                    )
                  }
                  className="clip-chamfer-sm bg-slate-800 px-3.5 py-1.5 font-display font-bold uppercase tracking-wider text-cyan-200 hover:bg-slate-700 cursor-pointer"
                >
                  {hud.qualityPreset === 'high' ? 'HIGH' : 'BALANCED'}
                </button>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onTogglePause}
                className="clip-slant w-full min-h-[46px] inline-flex items-center justify-center gap-2 bg-cyan-400 px-4 py-2.5 font-display text-sm font-bold italic uppercase tracking-widest text-slate-950 hover:bg-cyan-300 transition-colors cursor-pointer"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Resume Race</span>
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="clip-chamfer-sm w-full min-h-[42px] inline-flex items-center justify-center gap-2 border border-white/15 bg-[#101933] px-4 py-2 font-display text-xs font-bold uppercase tracking-widest text-slate-200 hover:border-cyan-400/50 hover:text-white transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Restart Run</span>
              </button>
              <button
                type="button"
                onClick={onReturnToMenu}
                className="w-full min-h-[38px] px-4 py-1.5 font-display text-xs font-bold uppercase tracking-widest text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
              >
                Garage & Main Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
