import { useState } from 'react';
import { Fuel, Plane, X } from 'lucide-react';
import { AIRCRAFT_FLEET, type AircraftSpec, type FleetGroup } from '../data/aircraftFleet';
import {
  formatEnduranceHhMm,
  resolveFuelSpec,
  type FuelMode,
  type FuelTelemetry,
} from '../sim/fuelMath';

interface AircraftSelectorDrawerProps {
  activeAircraft: AircraftSpec;
  fuelTelemetry?: FuelTelemetry;
  onSetFuelPercent?: (pct: number) => void;
  onSetFuelMode?: (mode: FuelMode) => void;
  onSelect: (spec: AircraftSpec) => void;
  onClose: () => void;
}

type FilterKey = 'all' | FleetGroup;

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'All (16)' },
  { key: 'ga_jets', label: 'GA & Jets' },
  { key: 'airbus', label: 'Airbus' },
  { key: 'boeing', label: 'Boeing' },
];

export function AircraftSelectorDrawer({
  activeAircraft,
  fuelTelemetry,
  onSetFuelPercent,
  onSetFuelMode,
  onSelect,
  onClose,
}: AircraftSelectorDrawerProps) {
  const [filter, setFilter] = useState<FilterKey>('all');
  const fSpec = resolveFuelSpec(activeAircraft);
  const fuelPct = Math.round(fuelTelemetry?.fuelPct ?? 65);
  const fuelMode: FuelMode = fuelTelemetry?.mode ?? 'realistic';
  const fuelKg = fuelTelemetry?.fuelKg ?? (fuelPct / 100) * fSpec.fuelCapacityKg;
  const grossKg = fSpec.emptyWeightKg + fuelKg;
  const estEnduranceHrs = fuelKg / Math.max(1, fSpec.baseFuelBurnKgPerHr * 0.85);

  const visible =
    filter === 'all'
      ? AIRCRAFT_FLEET
      : AIRCRAFT_FLEET.filter((a) => a.group === filter);

  return (
    <aside
      aria-label="Aircraft Fleet Hangar"
      data-testid="fleet-drawer"
      className="hud-panel pointer-events-auto absolute left-4 top-16 bottom-20 z-30 flex w-[340px] max-w-[92vw] flex-col rounded-xl p-4 text-slate-100"
    >
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Plane className="h-4 w-4 text-amber-400" aria-hidden="true" />
          <h2 className="font-display text-sm font-semibold tracking-wider text-white">
            Fleet Hangar
          </h2>
        </div>
        <button
          type="button"
          aria-label="Close fleet hangar"
          onClick={onClose}
          className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Category Filter Chips */}
      <div className="mb-3 grid grid-cols-4 gap-1 rounded-lg bg-slate-900/90 p-1">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            className={`rounded-md px-1 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              filter === f.key
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Fuel & Weight Loadout */}
      <div className="mb-3 rounded-lg border border-slate-700/70 bg-slate-900/90 p-2.5">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="flex items-center gap-1.5 font-mono-hud text-[10px] font-bold uppercase tracking-wider text-amber-300">
            <Fuel className="h-3.5 w-3.5" aria-hidden="true" />
            Fuel & Weight
          </span>
          {onSetFuelMode && (
            <div className="flex rounded bg-slate-950 p-0.5 border border-slate-700/70">
              {(['realistic', 'unlimited'] as FuelMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  data-testid={`hangar-fuel-mode-${m}`}
                  onClick={() => onSetFuelMode(m)}
                  className={`rounded px-2 py-0.5 font-mono-hud text-[9px] font-bold cursor-pointer ${
                    fuelMode === m
                      ? m === 'realistic'
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-emerald-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {m === 'realistic' ? 'Realistic' : 'Unlimited'}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex items-center justify-between font-mono-hud text-[10px] text-slate-200 mb-1">
          <span>
            {fuelPct}% · {Math.round(fuelKg).toLocaleString()} / {Math.round(fSpec.fuelCapacityKg).toLocaleString()} kg
          </span>
          <span className="text-cyan-300">
            {fuelMode === 'unlimited' ? '∞' : formatEnduranceHhMm(estEnduranceHrs)}
          </span>
        </div>
        {onSetFuelPercent && (
          <input
            type="range"
            aria-label="Fuel load percentage"
            data-testid="hangar-fuel-slider"
            min={0}
            max={100}
            step={1}
            value={fuelPct}
            onChange={(e) => onSetFuelPercent(Number(e.target.value))}
            className="h-1.5 w-full accent-amber-400 cursor-pointer"
          />
        )}
        <div className="mt-1 flex items-center justify-between font-mono-hud text-[9px] text-slate-400">
          <span>GW {Math.round(grossKg).toLocaleString()} kg</span>
          <span>MTOW {Math.round(fSpec.maxTakeoffWeightKg).toLocaleString()} kg</span>
        </div>
      </div>

      {/* Scrollable Fleet Cards */}
      <div className="flex-1 space-y-2 overflow-y-auto pr-1">
        {visible.map((spec) => {
          const isActive = spec.id === activeAircraft.id;
          return (
            <button
              key={spec.id}
              type="button"
              data-aircraft-id={spec.id}
              onClick={() => onSelect(spec)}
              className={`w-full rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                isActive
                  ? 'border-amber-400/80 bg-amber-500/15'
                  : 'border-slate-700/60 bg-slate-900/70 hover:border-slate-500 hover:bg-slate-800/80'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-hud text-[10px] font-semibold uppercase tracking-wider text-amber-400">
                      {spec.manufacturer}
                    </span>
                    <span className="text-[10px] text-slate-500">·</span>
                    <span className="font-mono-hud text-[10px] text-slate-400">
                      {spec.registration}
                    </span>
                  </div>
                  <div className="font-display text-sm font-bold text-white leading-tight">
                    {spec.model}
                  </div>
                  <div className="text-[11px] text-slate-300">{spec.role}</div>
                </div>

                {/* Tiny livery swatch indicator */}
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <div className="flex h-2.5 w-10 overflow-hidden rounded-sm border border-slate-600/70">
                    <div className="flex-1" style={{ backgroundColor: spec.liveryColors.base }} />
                    <div className="w-3" style={{ backgroundColor: spec.liveryColors.stripePrimary }} />
                    <div className="w-1.5" style={{ backgroundColor: spec.liveryColors.stripeAccent }} />
                  </div>
                  <span className="font-mono-hud text-[10px] font-semibold text-slate-200">
                    {spec.cruiseSpeedKts} KTAS
                  </span>
                </div>
              </div>

              <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-400 font-mono-hud">
                <span>
                  {spec.engineCount}×{' '}
                  {spec.engineType === 'prop'
                    ? 'Piston'
                    : spec.engineType === 'turboprop'
                      ? 'Turboprop'
                      : 'Turbofan'}{' '}
                  · Span {spec.wingspan.toFixed(1)}m
                </span>
                <span className={spec.fbwAssist ? 'text-sky-300' : 'text-slate-400'}>
                  {spec.fbwAssist ? 'FBW' : 'Manual'}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
