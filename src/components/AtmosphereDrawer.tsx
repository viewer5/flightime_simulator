import { X } from 'lucide-react';
import type {
  AtmosphereSettings,
  CameraMode,
  DifficultyMode,
  FlightPreset,
  TerrainMode,
  TerrainSourceStatus,
} from '../sim/types';

interface AtmosphereDrawerProps {
  atmosphere: AtmosphereSettings;
  cameraMode: CameraMode;
  difficulty: DifficultyMode;
  terrainMode: TerrainMode;
  terrainSource: TerrainSourceStatus;
  runwayLabel?: string;
  onAtmosphereChange: (next: Partial<AtmosphereSettings>) => void;
  onCameraSelect: (mode: CameraMode) => void;
  onDifficultyChange: (mode: DifficultyMode) => void;
  onTerrainModeChange: (mode: TerrainMode) => void;
  onPreset: (preset: FlightPreset) => void;
  onClose: () => void;
}

const TIME_STOPS = [
  { label: 'Sunrise', value: 6.35 },
  { label: 'Noon', value: 12.6 },
  { label: 'Sunset', value: 16.55 },
  { label: 'Night', value: 22.4 },
];

const SEASON_STOPS = [
  { label: 'Spring', value: 0.08 },
  { label: 'Summer', value: 0.33 },
  { label: 'Autumn', value: 0.68 },
  { label: 'Winter', value: 0.98 },
];

function seasonLabel(s: number): string {
  if (s < 0.22) return 'Spring';
  if (s < 0.48) return 'Summer';
  if (s < 0.78) return 'Autumn';
  return 'Winter';
}

const CAMERAS: { label: string; value: CameraMode }[] = [
  { label: 'Chase', value: 'chase' },
  { label: 'Cockpit', value: 'cockpit' },
  { label: 'Wing', value: 'wing' },
  { label: 'Orbit', value: 'orbit' },
];

function formatHour(h: number): string {
  const norm = ((h % 24) + 24) % 24;
  const hrs = Math.floor(norm);
  const mins = Math.round((norm - hrs) * 60) % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

function terrainBadgeInfo(source: TerrainSourceStatus): { label: string; cls: string } {
  switch (source) {
    case 'dem':
      return {
        label: 'Terrain: Real-World DEM (AWS Terrarium)',
        cls: 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300',
      };
    case 'loading':
      return {
        label: 'Terrain: Loading DEM (AWS Terrarium)…',
        cls: 'border-sky-500/40 bg-sky-950/50 text-sky-300',
      };
    case 'procedural':
      return {
        label: 'Terrain: Procedural Fallback',
        cls: 'border-slate-600/60 bg-slate-900/70 text-slate-300',
      };
    case 'fallback':
    default:
      return {
        label: 'Terrain: Procedural Fallback',
        cls: 'border-amber-500/40 bg-amber-950/45 text-amber-300',
      };
  }
}

export function AtmosphereDrawer({
  atmosphere,
  cameraMode,
  difficulty,
  terrainMode,
  terrainSource,
  runwayLabel = '36',
  onAtmosphereChange,
  onCameraSelect,
  onDifficultyChange,
  onTerrainModeChange,
  onPreset,
  onClose,
}: AtmosphereDrawerProps) {
  const terrainBadge = terrainBadgeInfo(terrainSource);
  return (
    <aside
      aria-label="Graphics and Atmosphere Controls"
      className="hud-panel pointer-events-auto absolute right-[112px] top-16 z-30 max-h-[calc(100vh-132px)] w-68 overflow-y-auto rounded-xl p-3 text-slate-100"
    >
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-display text-sm font-semibold tracking-wider text-white">
          Graphics &amp; Atmosphere
        </h2>
        <button
          type="button"
          aria-label="Close settings drawer"
          onClick={onClose}
          className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Time of Day */}
      <div className="space-y-2 border-t border-slate-700/60 pt-3">
        <div className="flex items-center justify-between text-xs">
          <label htmlFor="tod-slider" className="text-slate-300">
            Time of Day
          </label>
          <span className="font-mono-hud font-medium text-amber-400">
            {formatHour(atmosphere.timeOfDay)}
          </span>
        </div>
        <input
          id="tod-slider"
          type="range"
          min={0}
          max={24}
          step={0.1}
          value={atmosphere.timeOfDay}
          onChange={(e) => onAtmosphereChange({ timeOfDay: parseFloat(e.target.value) })}
          className="av-slider"
        />
        <div className="grid grid-cols-4 gap-1">
          {TIME_STOPS.map((stop) => {
            const active = Math.abs(atmosphere.timeOfDay - stop.value) < 0.7;
            return (
              <button
                key={stop.label}
                type="button"
                onClick={() => onAtmosphereChange({ timeOfDay: stop.value })}
                className={`rounded px-1.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {stop.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Cloud & Fog Density */}
      <div className="mt-3 space-y-2.5 border-t border-slate-700/60 pt-3">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="cloud-slider" className="text-slate-300">
              Cloud Density
            </label>
            <span className="font-mono-hud text-slate-200">
              {Math.round(atmosphere.cloudDensity * 100)}%
            </span>
          </div>
          <input
            id="cloud-slider"
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={atmosphere.cloudDensity}
            onChange={(e) => onAtmosphereChange({ cloudDensity: parseFloat(e.target.value) })}
            className="av-slider"
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="fog-slider" className="text-slate-300">
              Fog / Haze
            </label>
            <span className="font-mono-hud text-slate-200">
              {Math.round(atmosphere.fogDensity * 100)}%
            </span>
          </div>
          <input
            id="fog-slider"
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={atmosphere.fogDensity}
            onChange={(e) => onAtmosphereChange({ fogDensity: parseFloat(e.target.value) })}
            className="av-slider"
          />
        </div>

        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="season-slider" className="text-slate-300">
              Season &amp; Foliage
            </label>
            <span className="font-mono-hud font-medium text-emerald-400">
              {seasonLabel(atmosphere.season)}
            </span>
          </div>
          <input
            id="season-slider"
            data-testid="season-slider"
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={atmosphere.season}
            onChange={(e) => onAtmosphereChange({ season: parseFloat(e.target.value) })}
            className="av-slider"
          />
          <div className="grid grid-cols-4 gap-1">
            {SEASON_STOPS.map((stop) => {
              const active = seasonLabel(atmosphere.season) === stop.label;
              return (
                <button
                  key={stop.label}
                  type="button"
                  data-testid={`season-btn-${stop.label.toLowerCase()}`}
                  onClick={() => onAtmosphereChange({ season: stop.value })}
                  className={`rounded px-1.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {stop.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="forest-density-slider" className="text-slate-300">
              Forest Density
            </label>
            <span className="font-mono-hud font-medium text-emerald-400">
              {Math.round(atmosphere.forestDensity * 100)}%
            </span>
          </div>
          <input
            id="forest-density-slider"
            data-testid="forest-density-slider"
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={atmosphere.forestDensity}
            onChange={(e) => onAtmosphereChange({ forestDensity: parseFloat(e.target.value) })}
            className="av-slider"
          />
          <div className="grid grid-cols-4 gap-1">
            {[
              { label: 'Sparse', value: 0.25 },
              { label: 'Light', value: 0.5 },
              { label: 'Dense', value: 0.8 },
              { label: 'Full', value: 1.0 },
            ].map((stop) => {
              const active = Math.abs(atmosphere.forestDensity - stop.value) < 0.06;
              return (
                <button
                  key={stop.label}
                  type="button"
                  data-testid={`forest-density-btn-${stop.label.toLowerCase()}`}
                  onClick={() => onAtmosphereChange({ forestDensity: stop.value })}
                  className={`rounded px-1.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {stop.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Flight Model Difficulty */}
      <div className="mt-3 space-y-1.5 border-t border-slate-700/60 pt-3">
        <div className="text-xs text-slate-300">Flight Physics</div>
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-900/90 p-1">
          {(['arcade', 'realistic'] as DifficultyMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => onDifficultyChange(mode)}
              className={`rounded-md py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                difficulty === mode
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {mode === 'arcade' ? 'Arcade' : 'Realistic'}
            </button>
          ))}
        </div>
      </div>

      {/* Terrain Elevation Source */}
      <div className="mt-3 space-y-1.5 border-t border-slate-700/60 pt-3">
        <div className="text-xs text-slate-300">Terrain Elevation</div>
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-900/90 p-1">
          {(
            [
              { value: 'auto', label: 'Real DEM' },
              { value: 'procedural', label: 'Procedural' },
            ] as { value: TerrainMode; label: string }[]
          ).map((opt) => (
            <button
              key={opt.value}
              type="button"
              data-testid={`terrain-mode-${opt.value}`}
              onClick={() => onTerrainModeChange(opt.value)}
              className={`rounded-md py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                terrainMode === opt.value
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <div
          data-testid="drawer-terrain-status"
          className={`rounded border px-2 py-1 font-mono-hud text-[10px] leading-snug ${terrainBadge.cls}`}
        >
          {terrainBadge.label}
        </div>
      </div>

      {/* Camera Viewpoint */}
      <div className="mt-3 space-y-1.5 border-t border-slate-700/60 pt-3">
        <div className="text-xs text-slate-300">Camera View</div>
        <div className="grid grid-cols-4 gap-1">
          {CAMERAS.map((c) => (
            <button
              key={c.value}
              type="button"
              onClick={() => onCameraSelect(c.value)}
              className={`rounded py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                cameraMode === c.value
                  ? 'bg-slate-100 text-slate-950'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Quick Start Flight Presets */}
      <div className="mt-3 space-y-1.5 border-t border-slate-700/60 pt-3">
        <div className="text-xs text-slate-300">Quick Start</div>
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={() => onPreset('runway')}
            className="w-full rounded-md bg-slate-800/90 px-3 py-1.5 text-left text-xs font-medium text-slate-100 transition-colors hover:bg-slate-700 cursor-pointer"
          >
            Runway Takeoff (Rwy {runwayLabel})
          </button>
          <button
            type="button"
            onClick={() => onPreset('approach')}
            className="w-full rounded-md bg-slate-800/90 px-3 py-1.5 text-left text-xs font-medium text-slate-100 transition-colors hover:bg-slate-700 cursor-pointer"
          >
            5 NM Final Approach (Rwy {runwayLabel})
          </button>
          <button
            type="button"
            onClick={() => onPreset('cruise')}
            className="w-full rounded-md bg-slate-800/90 px-3 py-1.5 text-left text-xs font-medium text-slate-100 transition-colors hover:bg-slate-700 cursor-pointer"
          >
            Quick Cruise
          </button>
        </div>
      </div>
    </aside>
  );
}
