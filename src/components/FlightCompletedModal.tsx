import { Compass, RotateCcw, Award, X } from 'lucide-react';
import { formatEteMmSs } from '../sim/routeMath';
import type { ActiveNavTelemetry, LandingGrade } from '../sim/routeTypes';

interface FlightCompletedModalProps {
  summary: NonNullable<ActiveNavTelemetry['completedSummary']>;
  onReturnFlight: () => void;
  onPlanNewRoute: () => void;
  onDismiss: () => void;
}

const GRADE_STYLES: Record<LandingGrade, string> = {
  Butter: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50',
  Smooth: 'bg-sky-500/20 text-sky-300 border-sky-400/50',
  Firm: 'bg-amber-500/20 text-amber-300 border-amber-400/50',
  Hard: 'bg-red-500/20 text-red-300 border-red-400/50',
};

export function FlightCompletedModal({
  summary,
  onReturnFlight,
  onPlanNewRoute,
  onDismiss,
}: FlightCompletedModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Flight Completed Debrief"
      data-testid="flight-completed-modal"
      className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(6, 12, 22, 0.58)' }}
    >
      <div className="hud-panel w-full max-w-md rounded-2xl border border-slate-700/80 p-6 text-slate-100">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="mb-1 flex items-center gap-1.5 font-mono-hud text-[11px] font-semibold tracking-[0.2em] text-cyan-300">
              <Award className="h-3.5 w-3.5" aria-hidden="true" />
              Flight Completed
            </div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-white">
              {summary.completedBy === 'touchdown' ? 'Touchdown Confirmed' : 'Overflight Complete'}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Dismiss debrief"
            onClick={onDismiss}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-3 rounded-lg border border-slate-700/70 bg-slate-950/70 px-3 py-2 font-mono-hud text-xs font-semibold text-fuchsia-300">
          {summary.routeFlown}
        </div>

        {/* Summary Metrics */}
        <div className="mt-4 grid grid-cols-3 gap-2.5 border-y border-slate-700/70 py-4">
          <div>
            <div className="font-mono-hud text-[10px] tracking-wider text-slate-400">Total Time</div>
            <div className="font-mono-hud mt-0.5 text-lg font-semibold text-white">
              {formatEteMmSs(summary.totalTimeSec)}
            </div>
          </div>
          <div>
            <div className="font-mono-hud text-[10px] tracking-wider text-slate-400">Max Alt</div>
            <div className="font-mono-hud mt-0.5 text-lg font-semibold text-white">
              {summary.maxAltitudeFt.toLocaleString()}
              <span className="ml-0.5 text-xs text-slate-400">ft</span>
            </div>
          </div>
          <div>
            <div className="font-mono-hud text-[10px] tracking-wider text-slate-400">
              {summary.completedBy === 'touchdown' ? 'Touchdown' : 'Arrival'}
            </div>
            {summary.completedBy === 'touchdown' && summary.touchdownFpm != null ? (
              <div className="font-mono-hud mt-0.5 text-lg font-semibold text-white">
                {Math.abs(summary.touchdownFpm)}
                <span className="ml-0.5 text-[11px] text-slate-400">fpm</span>
              </div>
            ) : (
              <div className="font-mono-hud mt-1 text-xs font-semibold text-emerald-300">
                Overhead
              </div>
            )}
          </div>
        </div>

        {summary.completedBy === 'touchdown' && summary.landingGrade && (
          <div className="mt-3 flex items-center justify-between">
            <span className="text-xs text-slate-400">Landing Grade</span>
            <span
              data-testid="landing-grade-badge"
              className={`rounded-md border px-2.5 py-0.5 font-mono-hud text-xs font-bold ${GRADE_STYLES[summary.landingGrade]}`}
            >
              {summary.landingGrade}
            </span>
          </div>
        )}

        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            data-testid="btn-return-flight"
            onClick={onReturnFlight}
            className="font-display flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 py-2.5 text-sm font-bold tracking-[0.08em] text-slate-950 transition-colors hover:bg-amber-400 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Return Flight
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="btn-plan-new-route"
              onClick={onPlanNewRoute}
              className="flex items-center justify-center gap-1.5 rounded-lg bg-sky-500/20 border border-sky-400/50 py-2.5 text-xs font-semibold text-sky-200 transition-colors hover:bg-sky-500/30 cursor-pointer"
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              Plan New Route
            </button>
            <button
              type="button"
              onClick={onDismiss}
              className="rounded-lg bg-slate-800/90 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-700 cursor-pointer"
            >
              Keep Flying
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
