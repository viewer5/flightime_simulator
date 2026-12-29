import { Play, RotateCcw, Home } from 'lucide-react';
import type { GamePhase, TelemetrySnapshot } from '../sim/types';

interface PauseModalProps {
  phase: GamePhase;
  telemetry: TelemetrySnapshot;
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
}

export function PauseModal({
  phase,
  telemetry,
  onResume,
  onRestart,
  onTitle,
}: PauseModalProps) {
  const isCrash = phase === 'gameover';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isCrash ? 'Flight Debrief' : 'Simulation Paused'}
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(6, 12, 22, 0.56)' }}
    >
      <div className="hud-panel w-full max-w-md rounded-xl p-6 text-slate-100">
        <div className="mb-1 font-mono-hud text-[11px] font-medium tracking-[0.2em] text-amber-400">
          {isCrash ? 'Flight Debrief' : 'Paused'}
        </div>
        <h2 className="font-display text-2xl font-bold tracking-tight text-white">
          {isCrash ? 'Hard Impact Detected' : 'Flight Suspended'}
        </h2>
        {isCrash && telemetry.crashReason && (
          <p className="mt-1.5 text-sm text-slate-300">{telemetry.crashReason}</p>
        )}

        {/* Flight Metrics */}
        <div className="mt-5 grid grid-cols-3 gap-2.5 border-y border-slate-700/70 py-4">
          <div>
            <div className="font-mono-hud text-[10px] tracking-wider text-slate-400">
              Max Alt
            </div>
            <div className="font-mono-hud mt-0.5 text-lg font-semibold text-white">
              {telemetry.maxAltitudeFt}
              <span className="ml-0.5 text-xs text-slate-400">ft</span>
            </div>
          </div>
          <div>
            <div className="font-mono-hud text-[10px] tracking-wider text-slate-400">
              Max Spd
            </div>
            <div className="font-mono-hud mt-0.5 text-lg font-semibold text-white">
              {telemetry.maxSpeedKts}
              <span className="ml-0.5 text-xs text-slate-400">kts</span>
            </div>
          </div>
          <div>
            <div className="font-mono-hud text-[10px] tracking-wider text-slate-400">
              Distance
            </div>
            <div className="font-mono-hud mt-0.5 text-lg font-semibold text-white">
              {telemetry.distanceNm.toFixed(1)}
              <span className="ml-0.5 text-xs text-slate-400">nm</span>
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2">
          {!isCrash ? (
            <button
              type="button"
              onClick={onResume}
              className="font-display flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 py-3 text-sm font-bold tracking-[0.1em] text-slate-950 transition-colors hover:bg-amber-400 cursor-pointer"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              Resume Flight
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="font-display flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 py-3 text-sm font-bold tracking-[0.1em] text-slate-950 transition-colors hover:bg-amber-400 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Try Again
            </button>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onRestart}
              className="flex items-center justify-center gap-1.5 rounded-lg bg-slate-800/90 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-700 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset Flight
            </button>
            <button
              type="button"
              onClick={onTitle}
              className="flex items-center justify-center gap-1.5 rounded-lg bg-slate-800/90 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-700 cursor-pointer"
            >
              <Home className="h-3.5 w-3.5" aria-hidden="true" />
              Title Screen
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
