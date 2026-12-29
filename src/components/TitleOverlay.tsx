import { PlaneTakeoff, Compass, CloudSun } from 'lucide-react';
import type { FlightPreset } from '../sim/types';

interface TitleOverlayProps {
  onStart: (preset?: FlightPreset) => void;
}

export function TitleOverlay({ onStart }: TitleOverlayProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-8 md:p-12">
      {/* Subtle directional gradient scrim purely on left third so emblem reads razor-sharp over sky */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(105deg, rgba(6,13,24,0.72) 0%, rgba(6,13,24,0.34) 38%, rgba(6,13,24,0) 68%)',
        }}
      />

      {/* Asymmetric left-anchored bespoke SVG aviation title emblem */}
      <div className="relative z-10 max-w-md pt-6 md:pt-12">
        <div className="mb-4 flex items-center gap-3">
          <svg
            width="44"
            height="28"
            viewBox="0 0 44 28"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <path d="M2 20H42" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" />
            <path d="M9 20C9 12.82 14.82 7 22 7C29.18 7 35 12.82 35 20" stroke="#f8fafc" strokeWidth="2" />
            <path d="M22 2L22 5.5" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" />
            <path d="M13.5 14L22 10L30.5 14" stroke="#f59e0b" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="22" cy="20" r="2.5" fill="#f8fafc" />
          </svg>
          <span className="font-mono-hud text-xs font-medium tracking-[0.22em] text-amber-400">
            Coastal Airfield · Rwy 36
          </span>
        </div>

        <h1 className="font-display text-5xl font-bold leading-[0.94] tracking-tight text-white md:text-6xl hud-text-shadow">
          Horizon
        </h1>
        <p className="font-display mt-1 text-xl font-medium tracking-[0.18em] text-slate-200 md:text-2xl hud-text-shadow">
          Flight Simulator
        </p>

        <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-200/90 hud-text-shadow">
          Take off along a sunlit coastal peninsula, carve through alpine valleys, and master smooth landings under a dynamic scattering sky.
        </p>

        {/* Primary CTA */}
        <div className="pointer-events-auto mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart('runway');
            }}
            className="font-display flex items-center justify-center gap-2.5 rounded-lg bg-amber-500 px-7 py-3.5 text-sm font-bold tracking-[0.12em] text-slate-950 transition-colors hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 cursor-pointer whitespace-nowrap"
          >
            <PlaneTakeoff className="h-4 w-4" aria-hidden="true" />
            Take Off
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart('cruise');
            }}
            className="hud-panel flex items-center justify-center gap-2 rounded-lg px-5 py-3.5 text-sm font-semibold text-slate-100 transition-colors hover:bg-slate-800/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-300 cursor-pointer whitespace-nowrap"
          >
            <Compass className="h-4 w-4 text-amber-400" aria-hidden="true" />
            Coastal Cruise
          </button>
        </div>

        {/* Secondary preset link */}
        <div className="pointer-events-auto mt-4">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart('approach');
            }}
            className="inline-flex items-center gap-2 text-xs font-medium tracking-wider text-slate-200/85 underline-offset-4 transition-colors hover:text-amber-300 hover:underline focus-visible:outline-2 focus-visible:outline-amber-300 cursor-pointer hud-text-shadow"
          >
            <CloudSun className="h-3.5 w-3.5" aria-hidden="true" />
            Start on Final Approach (Rwy 36)
          </button>
        </div>
      </div>

      {/* Single flat inline control hint line at bottom safe margin */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-200/85 hud-text-shadow">
        <div className="font-mono-hud tracking-wide">
          W/S Pitch · A/D Roll · Q/E Rudder · Shift/Ctrl Throttle · G Gear · F Flaps · C Camera · T Time · P Pause
        </div>
        <div className="font-mono-hud text-slate-300/75">
          Enter to fly
        </div>
      </div>
    </div>
  );
}
