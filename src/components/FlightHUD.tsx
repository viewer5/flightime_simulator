import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Eye,
  EyeOff,
  Fuel,
  Globe,
  MapPin,
  Navigation,
  Pause,
  Plane,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AircraftSpec } from '../data/aircraftFleet';
import { getCityBlueprintForAirport } from '../data/cities50';
import type { ForestBlueprint } from '../data/forests100';
import type { CitySpawnMode, RegionalCityRecord } from '../data/regionalCitiesTypes';
import { runwayDesignator, type AirportRecord } from '../sim/airportsMath';
import {
  KG_TO_LBS,
  formatEnduranceHhMm,
  type FuelMode,
  type FuelUnit,
} from '../sim/fuelMath';
import { formatEteMmSs, signedHeadingDeltaDeg } from '../sim/routeMath';
import type { FlightPlan } from '../sim/routeTypes';
import type {
  AtmosphereSettings,
  CameraMode,
  DifficultyMode,
  FlightPreset,
  TelemetrySnapshot,
  TerrainMode,
} from '../sim/types';
import { AircraftSelectorDrawer } from './AircraftSelectorDrawer';
import { AirportBrowserDrawer } from './AirportBrowserDrawer';
import { AtmosphereDrawer } from './AtmosphereDrawer';
import { MiniRadar } from './MiniRadar';
import { WorldMapModal } from './WorldMapModal';

interface FlightHUDProps {
  telemetry: TelemetrySnapshot;
  atmosphere: AtmosphereSettings;
  activeAirport: AirportRecord;
  activeAircraft: AircraftSpec;
  activeForest: ForestBlueprint | null;
  activePlan: FlightPlan | null;
  openMapSignal?: number;
  onAtmosphereChange: (next: Partial<AtmosphereSettings>) => void;
  onPreset: (preset: FlightPreset) => void;
  onSelectAirport: (
    airport: AirportRecord,
    preset: FlightPreset,
    forestOverride?: ForestBlueprint | null,
  ) => void;
  onFlyToCity: (city: RegionalCityRecord, mode: CitySpawnMode) => void;
  onStartFlightPlan: (plan: FlightPlan) => void;
  onClearRoute: () => void;
  onToggleAutopilot: () => void;
  onToggleRouteGates: () => void;
  onSelectAircraft: (spec: AircraftSpec) => void;
  onCameraCycle: () => void;
  onCameraSelect: (mode: CameraMode) => void;
  onDifficultyChange: (mode: DifficultyMode) => void;
  onTerrainModeChange: (mode: TerrainMode) => void;
  onToggleGear: () => void;
  onCycleFlaps: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onSetFuelPercent: (pct: number) => void;
  onSetFuelMode: (mode: FuelMode) => void;
  onToggleCrossfeed: () => void;
  onStartRefuel: () => void;
}

const FLAP_LABELS = ['UP', '15°', '35°'];
const CAM_LABELS: Record<CameraMode, string> = {
  chase: 'Chase',
  cockpit: 'Cockpit',
  wing: 'Wing',
  orbit: 'Orbit',
};

function formatHeading(hdg: number): string {
  const n = ((Math.round(hdg) % 360) + 360) % 360;
  return String(n === 0 ? 360 : n).padStart(3, '0');
}

function compassLabel(deg: number): string {
  const d = ((deg % 360) + 360) % 360;
  if (d === 0) return 'N';
  if (d === 90) return 'E';
  if (d === 180) return 'S';
  if (d === 270) return 'W';
  return String(d / 10).padStart(2, '0');
}

type PanelKey = 'none' | 'sky' | 'airports' | 'fleet' | 'map';

export function FlightHUD({
  telemetry,
  atmosphere,
  activeAirport,
  activeAircraft,
  activeForest,
  activePlan,
  openMapSignal,
  onAtmosphereChange,
  onPreset,
  onSelectAirport,
  onFlyToCity,
  onStartFlightPlan,
  onClearRoute,
  onToggleAutopilot,
  onToggleRouteGates,
  onSelectAircraft,
  onCameraCycle,
  onCameraSelect,
  onDifficultyChange,
  onTerrainModeChange,
  onToggleGear,
  onCycleFlaps,
  onToggleMute,
  onPause,
  onSetFuelPercent,
  onSetFuelMode,
  onToggleCrossfeed,
  onStartRefuel,
}: FlightHUDProps) {
  const [openPanel, setOpenPanel] = useState<PanelKey>('none');
  const [fuelWeightUnit, setFuelWeightUnit] = useState<FuelUnit>('kg');
  const [flowUnit, setFlowUnit] = useState<'kg/hr' | 'gal/hr'>('kg/hr');
  useEffect(() => {
    if (openMapSignal && openMapSignal > 0) {
      setOpenPanel('map');
    }
  }, [openMapSignal]);
  const t = telemetry;
  const nav = t.nav;
  const togglePanel = (key: PanelKey) =>
    setOpenPanel((cur) => (cur === key ? 'none' : key));
  const courseBugOffsetPx = nav?.active
    ? Math.max(-124, Math.min(124, signedHeadingDeltaDeg(t.headingDeg, nav.bearingDeg) * 3.1))
    : null;

  const headingTicks: { deg: number; offsetPx: number }[] = [];
  const baseDeg = Math.floor(t.headingDeg / 10) * 10;
  for (let d = baseDeg - 50; d <= baseDeg + 50; d += 10) {
    headingTicks.push({ deg: d, offsetPx: (d - t.headingDeg) * 3.1 });
  }

  const spdStep = t.vneKts > 320 ? 40 : 20;
  const spdScale = t.vneKts > 320 ? 1.05 : 2.1;
  const spdTicks: { val: number; offsetPx: number }[] = [];
  const baseSpd = Math.floor(t.airspeedKts / spdStep) * spdStep;
  for (let s = Math.max(0, baseSpd - spdStep * 3); s <= baseSpd + spdStep * 3; s += spdStep) {
    spdTicks.push({ val: s, offsetPx: (t.airspeedKts - s) * spdScale });
  }

  const altTicks: { val: number; offsetPx: number }[] = [];
  const baseAlt = Math.floor(t.altitudeFt / 200) * 200;
  for (let a = Math.max(0, baseAlt - 600); a <= baseAlt + 600; a += 200) {
    altTicks.push({ val: a, offsetPx: (t.altitudeFt - a) * 0.21 });
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {/* Top-left Active Callsign / Airport Pill */}
      <div className="pointer-events-auto absolute left-4 top-4 flex items-center gap-1.5">
        <button
          type="button"
          tabIndex={-1}
          data-testid="active-callsign-pill"
          onClick={(e) => {
            e.currentTarget.blur();
            togglePanel('fleet');
          }}
          className="hud-panel-light flex h-9 items-center gap-2 rounded-md px-2.5 text-left transition-colors hover:bg-slate-800/80 cursor-pointer"
        >
          <span className="font-mono-hud text-[11px] font-bold text-amber-400">
            {activeAirport.icao}
          </span>
          {(() => {
            const label = t.activeCityName ?? getCityBlueprintForAirport(activeAirport.icao)?.city;
            return label ? (
              <span className="hidden lg:inline text-[11px] font-medium text-sky-300 whitespace-nowrap">
                {label}
              </span>
            ) : null;
          })()}
          {t.routeTargetName && t.routeDistanceKm != null && t.routeBearingDeg != null && (
            <span
              data-testid="active-route-badge"
              className="hidden xl:inline rounded bg-amber-500/20 px-1.5 py-0.5 font-mono-hud text-[10px] font-semibold text-amber-300 whitespace-nowrap"
            >
              → {t.routeTargetName} · {Math.round(t.routeDistanceKm)} km · {String(Math.round(t.routeBearingDeg)).padStart(3, '0')}°
            </span>
          )}
          {activeForest && (
            <>
              <span className="hidden 2xl:inline text-slate-500">·</span>
              <span
                data-testid="active-forest-label"
                className="hidden 2xl:inline text-[11px] font-medium text-emerald-300 whitespace-nowrap"
              >
                {activeForest.name}
              </span>
            </>
          )}
          <span className="text-slate-500">·</span>
          <span className="font-display text-xs font-semibold text-white whitespace-nowrap">
            {activeAircraft.manufacturer} {activeAircraft.model}
          </span>
          <span className="hidden xl:inline text-slate-500">·</span>
          <span className="hidden xl:inline text-[11px] text-slate-300 whitespace-nowrap">
            {activeAircraft.role}
          </span>
        </button>
      </div>

      {/* Top-center Heading Compass Ribbon + Next Waypoint Pill */}
      <div className="absolute left-1/2 top-4 -translate-x-1/2 hidden md:flex flex-col items-center gap-1.5">
        <div className="hud-panel-light relative h-10 w-[268px] overflow-hidden rounded-lg">
          <div className="relative h-full w-full">
            {headingTicks.map((tk) => (
              <div
                key={tk.deg}
                className="absolute bottom-0 flex flex-col items-center -translate-x-1/2"
                style={{ left: `calc(50% + ${tk.offsetPx}px)` }}
              >
                <span className="font-mono-hud text-[10px] font-medium text-slate-200/90">
                  {compassLabel(tk.deg)}
                </span>
                <div className="mt-0.5 h-2 w-px bg-slate-300/60" />
              </div>
            ))}
            {courseBugOffsetPx != null && (
              <div
                data-testid="hud-course-bug"
                className="pointer-events-none absolute top-0.5 -translate-x-1/2"
                style={{ left: `calc(50% + ${courseBugOffsetPx.toFixed(1)}px)` }}
              >
                <div className="h-2.5 w-2.5 rotate-45 border-2 border-fuchsia-400 bg-cyan-300/70" />
              </div>
            )}
          </div>
          <div className="pointer-events-none absolute left-1/2 top-0.5 -translate-x-1/2 rounded bg-slate-950/90 px-2 py-0.5 text-center border border-amber-400/50">
            <span className="font-mono-hud text-[11px] font-semibold text-amber-400">
              {formatHeading(t.headingDeg)}°
            </span>
          </div>
        </div>

        {nav?.active && (
          <div
            data-testid="hud-next-waypoint-pill"
            className="hud-panel-light flex items-center gap-2 rounded-md border border-fuchsia-400/40 bg-slate-950/85 px-2.5 py-1 font-mono-hud text-[10px] text-slate-100 whitespace-nowrap"
          >
            <Navigation className="h-3 w-3 text-cyan-300" aria-hidden="true" />
            <span>
              NEXT: <strong className="text-fuchsia-300">{nav.nextCode}</strong>
            </span>
            <span className="text-slate-500">•</span>
            <span>{nav.distanceToNextNm.toFixed(1)} NM</span>
            <span className="text-slate-500">•</span>
            <span>HDG {String(Math.round(nav.bearingDeg)).padStart(3, '0')}°</span>
            <span className="text-slate-500">•</span>
            <span className="text-cyan-300">ETE {formatEteMmSs(nav.eteNextSec)}</span>
          </div>
        )}
      </div>

      {/* Top-right compact utility strip: Fleet, Airports, Map, Camera, Audio, Sky, Pause */}
      <div className="pointer-events-auto absolute right-4 top-4 flex items-center gap-1.5">
        <span className="hud-panel-light hidden 2xl:inline-block rounded-md px-2 py-1.5 font-mono-hud text-[11px] text-slate-300">
          {t.fps} FPS
        </span>

        {nav?.active && (
          <>
            <button
              type="button"
              tabIndex={-1}
              data-testid="btn-autopilot"
              aria-pressed={nav.autopilotOn}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleAutopilot();
              }}
              className={`flex h-9 items-center gap-1 rounded-md px-2.5 font-mono-hud text-[11px] font-bold transition-colors cursor-pointer ${
                nav.autopilotOn
                  ? 'bg-cyan-400 text-slate-950'
                  : 'hud-panel-light text-slate-200 hover:bg-slate-800/80'
              }`}
            >
              AP [K]
            </button>
            <button
              type="button"
              tabIndex={-1}
              data-testid="btn-toggle-gates"
              aria-label={nav.gatesVisible ? 'Hide 3D waypoint gates' : 'Show 3D waypoint gates'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleRouteGates();
              }}
              className="hud-panel-light flex h-9 items-center gap-1 rounded-md px-2 text-xs font-medium text-slate-200 hover:bg-slate-800/80 cursor-pointer"
            >
              {nav.gatesVisible ? (
                <Eye className="h-3.5 w-3.5 text-fuchsia-300" aria-hidden="true" />
              ) : (
                <EyeOff className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              )}
              <span className="hidden xl:inline">Gates</span>
            </button>
          </>
        )}

        <button
          type="button"
          tabIndex={-1}
          data-testid="btn-fleet"
          aria-expanded={openPanel === 'fleet'}
          onClick={(e) => {
            e.currentTarget.blur();
            togglePanel('fleet');
          }}
          className={`flex h-9 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer ${
            openPanel === 'fleet'
              ? 'bg-amber-500 text-slate-950'
              : 'hud-panel-light text-slate-100 hover:bg-slate-800/80'
          }`}
        >
          <Plane className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Fleet</span>
        </button>

        <button
          type="button"
          tabIndex={-1}
          data-testid="btn-airports"
          aria-expanded={openPanel === 'airports'}
          onClick={(e) => {
            e.currentTarget.blur();
            togglePanel('airports');
          }}
          className={`flex h-9 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer ${
            openPanel === 'airports'
              ? 'bg-amber-500 text-slate-950'
              : 'hud-panel-light text-slate-100 hover:bg-slate-800/80'
          }`}
        >
          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Airports</span>
        </button>

        <button
          type="button"
          tabIndex={-1}
          data-testid="btn-map"
          aria-expanded={openPanel === 'map'}
          onClick={(e) => {
            e.currentTarget.blur();
            togglePanel('map');
          }}
          className={`flex h-9 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer ${
            openPanel === 'map'
              ? 'bg-amber-500 text-slate-950'
              : 'hud-panel-light text-slate-100 hover:bg-slate-800/80'
          }`}
        >
          <Globe className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Map</span>
        </button>

        <button
          type="button"
          tabIndex={-1}
          aria-label={`Cycle camera view (current: ${CAM_LABELS[t.cameraMode]})`}
          onClick={(e) => {
            e.currentTarget.blur();
            onCameraCycle();
          }}
          className="hud-panel-light flex h-9 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-slate-100 transition-colors hover:bg-slate-800/80 cursor-pointer"
        >
          <Camera className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
          <span className="hidden lg:inline">{CAM_LABELS[t.cameraMode]}</span>
        </button>

        <button
          type="button"
          tabIndex={-1}
          aria-label={t.muted ? 'Unmute audio' : 'Mute audio'}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          className="hud-panel-light flex h-9 w-9 items-center justify-center rounded-md text-slate-100 transition-colors hover:bg-slate-800/80 cursor-pointer"
        >
          {t.muted ? (
            <VolumeX className="h-4 w-4 text-slate-400" aria-hidden="true" />
          ) : (
            <Volume2 className="h-4 w-4 text-slate-100" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          tabIndex={-1}
          aria-expanded={openPanel === 'sky'}
          aria-label="Atmosphere and graphics settings"
          onClick={(e) => {
            e.currentTarget.blur();
            togglePanel('sky');
          }}
          className={`flex h-9 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer ${
            openPanel === 'sky'
              ? 'bg-amber-500 text-slate-950'
              : 'hud-panel-light text-slate-100 hover:bg-slate-800/80'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden lg:inline">Sky</span>
        </button>

        <button
          type="button"
          tabIndex={-1}
          aria-label="Pause simulation"
          onClick={(e) => {
            e.currentTarget.blur();
            onPause();
          }}
          className="hud-panel-light flex h-9 w-9 items-center justify-center rounded-md text-slate-100 transition-colors hover:bg-slate-800/80 cursor-pointer"
        >
          <Pause className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Drawers & World Map Modal */}
      {openPanel === 'sky' && (
        <AtmosphereDrawer
          atmosphere={atmosphere}
          cameraMode={t.cameraMode}
          difficulty={t.difficulty}
          terrainMode={t.terrainMode}
          terrainSource={t.terrainSource}
          runwayLabel={runwayDesignator(activeAirport.primaryRunwayHeading)}
          onAtmosphereChange={onAtmosphereChange}
          onCameraSelect={onCameraSelect}
          onDifficultyChange={onDifficultyChange}
          onTerrainModeChange={onTerrainModeChange}
          onPreset={(p) => {
            onPreset(p);
            setOpenPanel('none');
          }}
          onClose={() => setOpenPanel('none')}
        />
      )}

      {openPanel === 'fleet' && (
        <AircraftSelectorDrawer
          activeAircraft={activeAircraft}
          fuelTelemetry={t.fuel}
          onSetFuelPercent={onSetFuelPercent}
          onSetFuelMode={onSetFuelMode}
          onSelect={(spec) => {
            onSelectAircraft(spec);
          }}
          onClose={() => setOpenPanel('none')}
        />
      )}

      {openPanel === 'airports' && (
        <AirportBrowserDrawer
          activeAirport={activeAirport}
          activeForest={activeForest}
          onSelectAirport={(airport, preset, forestOverride) => {
            onSelectAirport(airport, preset, forestOverride);
            setOpenPanel('none');
          }}
          onFlyToCity={(city, mode) => {
            onFlyToCity(city, mode);
            setOpenPanel('none');
          }}
          onOpenWorldMap={() => setOpenPanel('map')}
          onClose={() => setOpenPanel('none')}
        />
      )}

      {openPanel === 'map' && (
        <WorldMapModal
          activeAirport={activeAirport}
          activeAircraft={activeAircraft}
          activePlan={activePlan}
          liveLat={t.aircraftLat}
          liveLon={t.aircraftLon}
          fuelTelemetry={t.fuel}
          onSetFuelPercent={onSetFuelPercent}
          onSetFuelMode={onSetFuelMode}
          onSpawn={(airport, preset) => {
            onSelectAirport(airport, preset);
          }}
          onFlyToCity={(city, mode) => {
            onFlyToCity(city, mode);
          }}
          onStartFlightPlan={(plan) => {
            onStartFlightPlan(plan);
          }}
          onClearRoute={() => {
            onClearRoute();
          }}
          onClose={() => setOpenPanel('none')}
        />
      )}

      {/* Left perimeter Airspeed Tape (KTS) */}
      <div className="absolute left-4 top-1/2 -translate-y-1/2 hidden sm:block">
        <div className="hud-panel relative h-52 w-[74px] overflow-hidden rounded-lg flex flex-col">
          <div className="z-10 w-full border-b border-slate-700/60 bg-slate-950/85 py-1 text-center font-mono-hud text-[9px] font-semibold tracking-widest text-slate-300">
            KTS
          </div>
          <div className="relative flex-1 overflow-hidden">
            {spdTicks.map((tk) => (
              <div
                key={tk.val}
                className="absolute right-0 flex items-center gap-1.5 -translate-y-1/2 pr-1"
                style={{ top: `calc(50% + ${tk.offsetPx}px)` }}
              >
                <span className="font-mono-hud text-[11px] text-slate-200/85">{tk.val}</span>
                <div className="h-px w-2 bg-slate-300/60" />
              </div>
            ))}
            <div className="pointer-events-none absolute left-1 right-1 top-1/2 -translate-y-1/2 rounded border border-amber-400/80 bg-slate-950/95 px-1.5 py-1 text-right">
              <span className="font-mono-hud text-sm font-bold text-white" data-testid="hud-airspeed">
                {t.airspeedKts}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Right perimeter Altitude Tape (FT) + VSI + 3° Glideslope Cue */}
      <div className="absolute right-4 top-1/2 -translate-y-1/2 hidden sm:flex items-center gap-2">
        {nav?.active && nav.showGlideslope && (
          <div
            data-testid="hud-glideslope-cue"
            className="hud-panel-light flex flex-col items-center rounded-lg border border-fuchsia-400/40 px-2 py-2"
          >
            <span className="font-mono-hud text-[8px] font-bold tracking-widest text-fuchsia-300">
              GS 3°
            </span>
            <div className="relative my-1.5 h-28 w-1.5 rounded-full bg-slate-800">
              <div className="absolute left-0 right-0 top-1/2 h-px bg-white/60" />
              <div
                className={`absolute left-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 ${
                  Math.abs(nav.glideDeltaFt) < 150
                    ? 'bg-emerald-400'
                    : nav.glideDeltaFt > 0
                      ? 'bg-amber-400'
                      : 'bg-sky-400'
                }`}
                style={{
                  top: `${Math.max(8, Math.min(92, 50 + (nav.glideDeltaFt / 1200) * 42))}%`,
                }}
              />
            </div>
            <span className="font-mono-hud text-[9px] font-semibold text-slate-200">
              {Math.abs(nav.glideDeltaFt) < 150
                ? 'ON GS'
                : nav.glideDeltaFt > 0
                  ? 'HIGH'
                  : 'LOW'}
            </span>
            <span className="font-mono-hud text-[8px] text-cyan-300">
              {nav.recommendedVsFpm} fpm
            </span>
          </div>
        )}

        <div className="flex flex-col items-end gap-1.5">
          <div className="hud-panel relative h-52 w-[82px] overflow-hidden rounded-lg flex flex-col">
            <div className="z-10 w-full border-b border-slate-700/60 bg-slate-950/85 py-1 text-center font-mono-hud text-[9px] font-semibold tracking-widest text-slate-300">
              ALT FT
            </div>
            <div className="relative flex-1 overflow-hidden">
              {altTicks.map((tk) => (
                <div
                  key={tk.val}
                  className="absolute left-0 flex items-center gap-1.5 -translate-y-1/2 pl-1"
                  style={{ top: `calc(50% + ${tk.offsetPx}px)` }}
                >
                  <div className="h-px w-2 bg-slate-300/60" />
                  <span className="font-mono-hud text-[10px] text-slate-200/85">{tk.val}</span>
                </div>
              ))}
              <div className="pointer-events-none absolute left-1 right-1 top-1/2 -translate-y-1/2 rounded border border-amber-400/80 bg-slate-950/95 px-1.5 py-1 text-right">
                <span className="font-mono-hud text-sm font-bold text-white" data-testid="hud-altitude">
                  {t.altitudeFt}
                </span>
              </div>
            </div>
          </div>
          <div className="hud-panel rounded px-2 py-0.5 font-mono-hud text-[10px] text-slate-100">
            {t.verticalSpeedFpm >= 0 ? '+' : ''}
            {t.verticalSpeedFpm} fpm
          </div>
        </div>
      </div>

      {/* Center Artificial Horizon Bore Sight */}
      {openPanel !== 'map' && (
        <div className="pointer-events-none fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 opacity-80">
          <svg width="160" height="160" viewBox="-80 -80 160 160" aria-hidden="true">
            <g
              transform={`rotate(${-t.bankDeg.toFixed(1)}) translate(0, ${Math.max(-42, Math.min(42, t.pitchDeg * 1.45)).toFixed(1)})`}
            >
              <line x1="-46" y1="0" x2="-16" y2="0" stroke="rgba(255,255,255,0.65)" strokeWidth="1.5" />
              <line x1="16" y1="0" x2="46" y2="0" stroke="rgba(255,255,255,0.65)" strokeWidth="1.5" />
              <line x1="-18" y1="-15" x2="18" y2="-15" stroke="rgba(255,255,255,0.38)" strokeWidth="1" strokeDasharray="4 4" />
              <line x1="-18" y1="15" x2="18" y2="15" stroke="rgba(255,255,255,0.38)" strokeWidth="1" strokeDasharray="4 4" />
            </g>
            <path
              d="M -22 0 H -7 L -4 4 M 22 0 H 7 L 4 4"
              fill="none"
              stroke="#f59e0b"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="0" cy="0" r="1.8" fill="#f59e0b" />
          </svg>
        </div>
      )}

      {/* Contextual Flight Callouts */}
      <div className="pointer-events-none absolute left-1/2 top-24 flex -translate-x-1/2 flex-col items-center gap-1.5">
        {nav?.approachAlert && (
          <div
            data-testid="approach-alert-banner"
            className="rounded border border-cyan-300/70 bg-cyan-950/90 px-4 py-1 font-display text-xs font-bold tracking-[0.12em] text-cyan-200"
          >
            APPROACHING DESTINATION — AUTOPILOT DISENGAGING AT 5 NM
          </div>
        )}
        {t.stallWarning && (
          <div className="rounded bg-red-600/90 px-4 py-1 font-display text-xs font-bold tracking-[0.18em] text-white border border-red-300/60">
            Stall Warning · Lower Nose
          </div>
        )}
        {!t.stallWarning && t.terrainWarning && (
          <div className="rounded bg-amber-600/90 px-4 py-1 font-display text-xs font-bold tracking-[0.18em] text-white border border-amber-300/60">
            Pull Up · Low Terrain
          </div>
        )}
        {t.fuel?.flameout && (
          <div
            data-testid="hud-flameout-alert"
            className="flex items-center gap-2 rounded bg-red-700/95 px-4 py-1.5 font-display text-xs font-bold tracking-[0.16em] text-white border border-red-300/70"
          >
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            ENGINE FLAMEOUT · GLIDE TO NEAREST RUNWAY
          </div>
        )}
        {!t.fuel?.flameout && t.fuel?.criticalFuel && (
          <div
            data-testid="hud-critical-fuel-alert"
            className="flex items-center gap-2 rounded bg-red-600/92 px-4 py-1 font-display text-xs font-bold tracking-[0.16em] text-white border border-red-300/60"
          >
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            CRITICAL FUEL · {Math.round(t.fuel.fuelPct)}% REMAINING
          </div>
        )}
        {!t.fuel?.flameout && !t.fuel?.criticalFuel && t.fuel?.lowFuel && (
          <div
            data-testid="hud-low-fuel-alert"
            className="flex items-center gap-2 rounded bg-amber-600/90 px-4 py-1 font-display text-xs font-bold tracking-[0.14em] text-white border border-amber-300/60"
          >
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            LOW FUEL · {Math.round(t.fuel.fuelPct)}% · DIVERT {t.fuel.diversionIcaos[0] ?? 'NEAREST'}
          </div>
        )}
        {t.rotatePrompt && (
          <div className="hud-panel rounded px-3.5 py-1 font-display text-xs font-semibold tracking-[0.16em] text-amber-300">
            Rotate · Hold S or ↓
          </div>
        )}
      </div>

      {/* Bottom-left Mini-Radar Nav Display (when route is active) + Throttle / Systems Cluster */}
      <div className="pointer-events-none absolute bottom-4 left-4 flex flex-col items-start gap-2">
        {(nav?.active || t.fuel?.lowFuel) && openPanel !== 'map' && (
          <div className="hidden sm:block">
            <MiniRadar
              lat={t.aircraftLat ?? activeAirport.lat}
              lon={t.aircraftLon ?? activeAirport.lon}
              headingDeg={t.headingDeg}
              routeWaypoints={t.routeWaypoints}
              nav={nav}
              diversionIcaos={t.fuel?.lowFuel ? t.fuel.diversionIcaos : undefined}
            />
          </div>
        )}
        <div className="pointer-events-auto flex items-end gap-2">
        <div className="hud-panel-light flex items-center gap-3 rounded-lg px-3 py-2">
          <div>
            <div className="font-mono-hud text-[9px] font-semibold tracking-widest text-slate-400">
              THR
            </div>
            <div className="font-mono-hud text-sm font-bold text-white leading-tight">
              {t.throttlePct}%
            </div>
          </div>
          <div className="h-9 w-2 rounded-full bg-slate-800/90 relative overflow-hidden">
            <div
              className="absolute bottom-0 left-0 right-0 bg-amber-400 transition-all duration-75"
              style={{ height: `${Math.max(2, t.throttlePct)}%` }}
            />
          </div>
          <div className="hidden md:block">
            <div className="font-mono-hud text-[9px] font-semibold tracking-widest text-slate-400">
              {t.fbwAssist ? 'MODE' : 'RPM'}
            </div>
            <div className="font-mono-hud text-xs font-medium text-sky-300 leading-tight">
              {t.fbwAssist ? 'FBW' : t.rpm}
            </div>
          </div>
        </div>

        <button
          type="button"
          tabIndex={-1}
          aria-label="Toggle landing gear"
          disabled={!t.retractableGear}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleGear();
          }}
          className={`hud-panel-light rounded-lg px-2.5 py-2 text-left transition-colors ${
            t.retractableGear ? 'cursor-pointer' : 'cursor-default opacity-75'
          } ${t.gearDown ? 'border-emerald-400/50' : 'border-slate-500/30'}`}
        >
          <div className="font-mono-hud text-[9px] tracking-widest text-slate-400">
            {t.retractableGear ? 'GEAR [G]' : 'GEAR'}
          </div>
          <div
            className={`font-mono-hud text-xs font-semibold ${
              t.gearDown ? 'text-emerald-400' : 'text-slate-300'
            }`}
          >
            {t.retractableGear ? (t.gearDown ? 'DOWN' : 'UP') : 'FIXED'}
          </div>
        </button>

        <button
          type="button"
          tabIndex={-1}
          aria-label="Cycle flaps"
          onClick={(e) => {
            e.currentTarget.blur();
            onCycleFlaps();
          }}
          className="hud-panel-light rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-slate-800/80 cursor-pointer"
        >
          <div className="font-mono-hud text-[9px] tracking-widest text-slate-400">FLAP [F]</div>
          <div className="font-mono-hud text-xs font-semibold text-amber-300">
            {FLAP_LABELS[t.flapsIndex]}
          </div>
        </button>

        {t.brakes && (
          <div className="rounded-lg bg-red-600/85 border border-red-300/50 px-2.5 py-2 font-mono-hud text-xs font-semibold text-white">
            BRK
          </div>
        )}

        {/* Compact Fuel Pill / Gauge */}
        {t.fuel && (() => {
          const f = t.fuel;
          const pct = Math.round(f.fuelPct);
          const wtVal = fuelWeightUnit === 'lbs' ? f.fuelKg * KG_TO_LBS : f.fuelKg;
          const flowVal = flowUnit === 'gal/hr' ? f.fuelFlowGalPerHr : f.fuelFlowKgPerHr;
          const barColor = f.criticalFuel || f.flameout
            ? 'bg-red-500'
            : f.lowFuel
              ? 'bg-amber-400'
              : 'bg-emerald-400';
          return (
            <div
              data-testid="hud-fuel-pill"
              className={`hud-panel-light flex items-center gap-2.5 rounded-lg px-2.5 py-2 border ${
                f.criticalFuel || f.flameout
                  ? 'border-red-400/70'
                  : f.lowFuel
                    ? 'border-amber-400/70'
                    : 'border-slate-600/40'
              }`}
            >
              <div className="h-9 w-2 rounded-full bg-slate-800/90 relative overflow-hidden">
                <div
                  className={`absolute bottom-0 left-0 right-0 transition-all duration-150 ${barColor}`}
                  style={{ height: `${Math.max(2, f.mode === 'unlimited' ? 100 : pct)}%` }}
                />
              </div>
              <div className="leading-tight">
                <div className="flex items-center gap-1.5 font-mono-hud text-[9px] font-semibold tracking-widest text-slate-400">
                  <Fuel className="h-2.5 w-2.5 text-amber-400" aria-hidden="true" />
                  <span>{f.mode === 'unlimited' ? 'FUEL ∞' : `FUEL ${pct}%`}</span>
                </div>
                <button
                  type="button"
                  tabIndex={-1}
                  title="Toggle kg / lbs"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setFuelWeightUnit((u) => (u === 'kg' ? 'lbs' : 'kg'));
                  }}
                  className="font-mono-hud text-xs font-bold text-white hover:text-amber-300 cursor-pointer"
                >
                  {Math.round(wtVal).toLocaleString()} {fuelWeightUnit}
                </button>
              </div>
              <div className="hidden md:block leading-tight border-l border-slate-700/70 pl-2">
                <button
                  type="button"
                  tabIndex={-1}
                  title="Toggle kg/hr or gal/hr"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setFlowUnit((u) => (u === 'kg/hr' ? 'gal/hr' : 'kg/hr'));
                  }}
                  className="block font-mono-hud text-[10px] text-slate-300 hover:text-cyan-300 cursor-pointer"
                >
                  {Math.round(flowVal).toLocaleString()} {flowUnit}
                </button>
                <div className="font-mono-hud text-[10px] text-cyan-300">
                  END {f.mode === 'unlimited' ? '∞' : formatEnduranceHhMm(f.enduranceHours)}
                </div>
              </div>
              {f.mode === 'realistic' && f.hasCenterTank && (
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="btn-crossfeed"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleCrossfeed();
                  }}
                  className={`hidden xl:block rounded px-1.5 py-1 font-mono-hud text-[9px] font-bold border cursor-pointer ${
                    f.crossfeedOn
                      ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200'
                      : 'border-slate-700 bg-slate-900/90 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  XFEED
                </button>
              )}
              {f.refuelling ? (
                <div
                  data-testid="refuel-progress"
                  className="flex flex-col items-center gap-0.5 pl-1"
                >
                  <span className="font-mono-hud text-[9px] font-bold text-emerald-300">
                    REFUEL {Math.round(f.refuelProgressPct)}%
                  </span>
                  <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-emerald-400 transition-all duration-75"
                      style={{ width: `${Math.min(100, f.refuelProgressPct)}%` }}
                    />
                  </div>
                </div>
              ) : f.canRefuel ? (
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="btn-refuel"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onStartRefuel();
                  }}
                  className="rounded-md bg-emerald-500 px-2.5 py-1.5 font-mono-hud text-[10px] font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                >
                  REFUEL
                </button>
              ) : null}
            </div>
          );
        })()}
        </div>
      </div>

      {/* Bottom-right compact quiet key hint & mode readout */}
      <div className="hud-panel-light absolute bottom-4 right-4 hidden lg:flex items-center gap-2 rounded-md px-2.5 py-1.5 font-mono-hud text-[11px] text-slate-200/95">
        <span
          data-testid="terrain-status-badge"
          title={
            t.terrainSource === 'dem'
              ? 'Terrain: Real-World DEM (AWS Terrarium)'
              : t.terrainSource === 'loading'
                ? 'Terrain: Loading DEM (AWS Terrarium)'
                : 'Terrain: Procedural Fallback'
          }
          className={
            t.terrainSource === 'dem'
              ? 'text-emerald-300'
              : t.terrainSource === 'loading'
                ? 'text-sky-300'
                : 'text-amber-300'
          }
        >
          {t.terrainSource === 'dem'
            ? 'Terrain: Real-World DEM'
            : t.terrainSource === 'loading'
              ? 'Terrain: Loading DEM'
              : 'Terrain: Procedural Fallback'}
        </span>
        <span aria-hidden="true">·</span>
        <span>{t.difficulty === 'arcade' ? 'Arcade' : 'Realistic'}</span>
        <span aria-hidden="true">·</span>
        <span>W/S Pitch · A/D Roll · Shift/Ctrl Thr · T Sky</span>
      </div>
    </div>
  );
}
