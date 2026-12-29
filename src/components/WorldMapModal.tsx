import { useMemo, useState, type MouseEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Compass,
  Fuel,
  MapPin,
  MapPinPlus,
  Navigation,
  PlaneTakeoff,
  Search,
  Shuffle,
  Trash2,
  X,
} from 'lucide-react';
import type { AircraftSpec } from '../data/aircraftFleet';
import { ALL_AIRPORTS, getAirportByIcao } from '../data/airports';
import { EUROPE_CITIES_CORE, EUROPE_REGIONAL_AIRPORTS } from '../data/europeCities';
import { FORESTS_100 } from '../data/forests100';
import { ISRAEL_CITIES } from '../data/israelCities';
import type { CitySpawnMode, RegionalCityRecord } from '../data/regionalCitiesTypes';
import {
  runwayDesignator,
  sampleGreatCircleSegments,
  type AirportRecord,
} from '../sim/airportsMath';
import { regionalCityIndex } from '../sim/citySpatialIndex';
import {
  computeFuelPlan,
  formatEnduranceHhMm,
  type FuelMode,
  type FuelTelemetry,
} from '../sim/fuelMath';
import {
  airportToWaypoint,
  buildFlightPlan,
  formatEteMmSs,
  pickRandomScenicRoute,
} from '../sim/routeMath';
import type { FlightPlan, RouteDepartureState, RouteWaypoint } from '../sim/routeTypes';
import type { FlightPreset } from '../sim/types';
import {
  MAP_H,
  MAP_W,
  getCountryPathsForView,
  getMapProjection,
  type MapView,
} from './worldMapVector';

interface WorldMapModalProps {
  activeAirport: AirportRecord;
  activeAircraft: AircraftSpec;
  activePlan: FlightPlan | null;
  liveLat?: number;
  liveLon?: number;
  fuelTelemetry?: FuelTelemetry;
  onSetFuelPercent?: (pct: number) => void;
  onSetFuelMode?: (mode: FuelMode) => void;
  onSpawn: (airport: AirportRecord, preset: FlightPreset) => void;
  onFlyToCity: (city: RegionalCityRecord, mode: CitySpawnMode) => void;
  onStartFlightPlan: (plan: FlightPlan) => void;
  onClearRoute: () => void;
  onClose: () => void;
}

interface SelectedItem {
  kind: 'airport' | 'city' | 'forest' | 'custom';
  wp: RouteWaypoint;
  airport?: AirportRecord;
  city?: RegionalCityRecord;
  subtitle: string;
}

const BIOME_DOT_COLOR: Record<AirportRecord['biome'], string> = {
  coastal: '#38bdf8',
  desert: '#f59e0b',
  temperate: '#4ade80',
  tropical: '#2dd4bf',
  alpine: '#e2e8f0',
  urban: '#c084fc',
  island: '#22d3ee',
};

const DEAD_SEA_POLY: [number, number][] = [
  [35.43, 31.77], [35.56, 31.74], [35.55, 31.42], [35.47, 31.07], [35.36, 31.11], [35.39, 31.48],
];

const KINNERET_POLY: [number, number][] = [
  [35.57, 32.89], [35.65, 32.86], [35.64, 32.72], [35.56, 32.70], [35.52, 32.81],
];

const LABELED_EU_HUBS = new Set([
  'EGLL', 'LFPG', 'EHAM', 'EDDF', 'LEMD', 'LIRF', 'LSZH', 'LOWI', 'LPMA',
  'LGAV', 'EFHK', 'ENGM', 'BIKF', 'LFMN', 'LKPR', 'EPWA', 'LHBP', 'EDDB', 'LTFM',
]);

function toPolyline(pts: [number, number][], proj: (lon: number, lat: number) => [number, number]): string {
  return pts.map(([lon, lat]) => proj(lon, lat).map((n) => n.toFixed(1)).join(',')).join(' ');
}

function cityToWaypoint(city: RegionalCityRecord): RouteWaypoint {
  return {
    id: city.id,
    code: city.name.replace(/[^A-Z]/gi, '').slice(0, 3).toUpperCase() || 'CTY',
    name: city.state ? `${city.name}, ${city.state}` : city.name,
    kind: 'city',
    lat: city.lat,
    lon: city.lon,
    elevationFt: city.elevationFt,
    nearestIcao: city.nearestIcao,
  };
}

function chooseBestMapView(pts: RouteWaypoint[]): MapView {
  if (pts.length === 0) return 'global';
  if (pts.every((p) => p.lat >= 29.2 && p.lat <= 33.6 && p.lon >= 33.7 && p.lon <= 36.4)) return 'israel';
  if (pts.every((p) => p.lat >= 32.2 && p.lat <= 71.5 && p.lon >= -25.0 && p.lon <= 42.0)) return 'europe';
  if (pts.every((p) => p.lat >= 23.5 && p.lat <= 50.5 && p.lon >= -126.5 && p.lon <= -65.5)) return 'us';
  return 'global';
}

const CRUISE_OPTIONS = [4500, 6500, 8500, 10500, 12000, 16000, 21000, 25000, 31000, 35000, 38000];

export function WorldMapModal({
  activeAirport,
  activeAircraft,
  activePlan,
  liveLat,
  liveLon,
  fuelTelemetry,
  onSetFuelPercent,
  onSetFuelMode,
  onSpawn,
  onFlyToCity,
  onStartFlightPlan,
  onClearRoute,
  onClose,
}: WorldMapModalProps) {
  const [view, setView] = useState<MapView>(
    activePlan
      ? chooseBestMapView([activePlan.origin, ...activePlan.waypoints, activePlan.destination])
      : activeAirport.country === 'Israel'
        ? 'israel'
        : activeAirport.region === 'Europe'
          ? 'europe'
          : 'global',
  );
  const [routeOrigin, setRouteOrigin] = useState<RouteWaypoint>(
    activePlan?.origin ?? airportToWaypoint(activeAirport),
  );
  const [routeWaypoints, setRouteWaypoints] = useState<RouteWaypoint[]>(activePlan?.waypoints ?? []);
  const [routeDest, setRouteDest] = useState<RouteWaypoint | null>(activePlan?.destination ?? null);
  const [routeTitle, setRouteTitle] = useState<string | undefined>(activePlan?.title);
  const [cruiseAltOverride, setCruiseAltOverride] = useState<number | undefined>(
    activePlan?.cruiseAltitudeFt,
  );
  const [selected, setSelected] = useState<SelectedItem>({
    kind: 'airport',
    wp: airportToWaypoint(activeAirport),
    airport: activeAirport,
    subtitle: `${activeAirport.name} · ${activeAirport.country}`,
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [pinMode, setPinMode] = useState(false);
  const [hoveredText, setHoveredText] = useState<string | null>(null);
  const currentFuelPct = fuelTelemetry?.fuelPct ?? 65;
  const diversionSet = useMemo(
    () => new Set(fuelTelemetry?.lowFuel ? fuelTelemetry.diversionIcaos : []),
    [fuelTelemetry?.lowFuel, fuelTelemetry?.diversionIcaos],
  );

  const projection = useMemo(() => getMapProjection(view), [view]);
  const projFn = projection.project;
  const countryPaths = useMemo(() => getCountryPathsForView(view), [view]);

  const euAirports = useMemo(() => ALL_AIRPORTS.filter((a) => a.region === 'Europe'), []);
  const usCities = useMemo(() => regionalCityIndex.getByCountry('US'), []);
  const ilAirfields = useMemo(
    () => [getAirportByIcao('LLBG'), ...ALL_AIRPORTS.filter((a) => a.country === 'Israel' && a.icao !== 'LLBG')],
    [],
  );

  const draftPlan = useMemo(() => {
    if (!routeDest) return null;
    return buildFlightPlan(
      routeOrigin,
      routeWaypoints,
      routeDest,
      activeAircraft,
      cruiseAltOverride,
      'runway',
      routeTitle,
    );
  }, [routeOrigin, routeWaypoints, routeDest, activeAircraft, cruiseAltOverride, routeTitle]);

  const fuelPlan = useMemo(() => {
    if (!draftPlan) return null;
    return computeFuelPlan(activeAircraft, draftPlan.totalDistanceNm, currentFuelPct);
  }, [activeAircraft, draftPlan, currentFuelPct]);

  const arcSegments = useMemo(() => {
    const chain: RouteWaypoint[] = [
      routeOrigin,
      ...routeWaypoints,
      ...(routeDest ? [routeDest] : []),
    ];
    if (chain.length < 2) return [];
    const out: string[] = [];
    for (let i = 0; i < chain.length - 1; i++) {
      for (const seg of sampleGreatCircleSegments(chain[i], chain[i + 1], 44)) {
        out.push(
          seg
            .map(([lon, lat]) => {
              const [x, y] = projFn(lon, lat);
              return `${x.toFixed(1)},${y.toFixed(1)}`;
            })
            .join(' '),
        );
      }
    }
    return out;
  }, [routeOrigin, routeWaypoints, routeDest, projFn]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const items: SelectedItem[] = [];

    if (!q) {
      // Show helpful quick picks for the current map view
      const pool =
        view === 'europe'
          ? [
              getAirportByIcao('EGLL'),
              getAirportByIcao('LFPG'),
              getAirportByIcao('LIRF'),
              getAirportByIcao('LSZH'),
              getAirportByIcao('LOWI'),
              getAirportByIcao('LPMA'),
              getAirportByIcao('LFMN'),
              getAirportByIcao('BIKF'),
              getAirportByIcao('LGAV'),
            ]
          : view === 'israel'
            ? ilAirfields
            : ALL_AIRPORTS.slice(0, 8);
      for (const a of pool) {
        items.push({
          kind: 'airport',
          wp: airportToWaypoint(a),
          airport: a,
          subtitle: `${a.city}, ${a.country} · ${a.elevationFt} ft`,
        });
      }
      return items;
    }

    for (const a of ALL_AIRPORTS) {
      if (
        a.icao.toLowerCase().includes(q) ||
        a.iata.toLowerCase().includes(q) ||
        a.city.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.country.toLowerCase().includes(q)
      ) {
        items.push({
          kind: 'airport',
          wp: airportToWaypoint(a),
          airport: a,
          subtitle: `Airport · ${a.country}`,
        });
      }
      if (items.length >= 10) break;
    }

    for (const c of regionalCityIndex.search(q, undefined, undefined, 10)) {
      items.push({
        kind: 'city',
        wp: cityToWaypoint(c),
        city: c,
        subtitle: `City · ${c.regionLabel}`,
      });
    }

    for (const f of FORESTS_100) {
      if (
        f.name.toLowerCase().includes(q) ||
        f.country.toLowerCase().includes(q) ||
        f.region.toLowerCase().includes(q)
      ) {
        items.push({
          kind: 'forest',
          wp: {
            id: `fr-${f.nearestIcao}-${f.name.slice(0, 6)}`,
            code: f.nearestIcao,
            name: f.name,
            kind: 'forest',
            lat: f.centerLatLon[0],
            lon: f.centerLatLon[1],
            nearestIcao: f.nearestIcao,
          },
          subtitle: `Forest · ${f.country}`,
        });
      }
      if (items.length >= 24) break;
    }
    return items.slice(0, 14);
  }, [searchQuery, view, ilAirfields]);

  const setAsOrigin = (wp: RouteWaypoint) => {
    setRouteTitle(undefined);
    setRouteOrigin(wp);
  };
  const setAsDest = (wp: RouteWaypoint) => {
    setRouteTitle(undefined);
    setRouteDest(wp);
  };
  const addAsWaypoint = (wp: RouteWaypoint) => {
    setRouteTitle(undefined);
    setRouteWaypoints((prev) => (prev.length >= 5 ? prev : [...prev, wp]));
  };

  const handleAirportPinClick = (airport: AirportRecord, e: MouseEvent) => {
    e.stopPropagation();
    const wp = airportToWaypoint(airport);
    setSelected({
      kind: 'airport',
      wp,
      airport,
      subtitle: `${airport.name} · ${airport.country}`,
    });
  };

  const handleCityPinClick = (city: RegionalCityRecord, e: MouseEvent) => {
    e.stopPropagation();
    setSelected({
      kind: 'city',
      wp: cityToWaypoint(city),
      city,
      subtitle: `${city.regionLabel} · Pop ${city.population.toLocaleString()}`,
    });
  };

  const handleSvgClick = (e: MouseEvent<SVGSVGElement>) => {
    if (!pinMode) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * MAP_W;
    const y = ((e.clientY - rect.top) / rect.height) * MAP_H;
    const { lat, lon } = projection.inverse(x, y);
    const clampedLat = Math.max(-85, Math.min(85, lat));
    const clampedLon = Math.max(-180, Math.min(180, lon));
    const wp: RouteWaypoint = {
      id: `pin-${Date.now()}`,
      code: `PIN${routeWaypoints.length + 1}`,
      name: `${clampedLat.toFixed(2)}°, ${clampedLon.toFixed(2)}°`,
      kind: 'custom',
      lat: clampedLat,
      lon: clampedLon,
      elevationFt: 1000,
    };
    if (!routeDest) setAsDest(wp);
    else addAsWaypoint(wp);
    setSelected({ kind: 'custom', wp, subtitle: 'Custom GPS Pin' });
    setPinMode(false);
  };

  const handleSwap = () => {
    if (!routeDest) return;
    setRouteTitle(undefined);
    setRouteOrigin(routeDest);
    setRouteDest(routeOrigin);
    setRouteWaypoints((prev) => prev.slice().reverse());
  };

  const handleClear = () => {
    setRouteDest(null);
    setRouteWaypoints([]);
    setRouteTitle(undefined);
    setCruiseAltOverride(undefined);
    onClearRoute();
  };

  const handleRandomScenic = () => {
    const preset = pickRandomScenicRoute(routeTitle);
    setRouteOrigin(preset.origin);
    setRouteWaypoints(preset.waypoints);
    setRouteDest(preset.destination);
    setRouteTitle(preset.title);
    setCruiseAltOverride(undefined);
    setView(chooseBestMapView([preset.origin, ...preset.waypoints, preset.destination]));
  };

  const launchRoute = (departureState: RouteDepartureState) => {
    if (!draftPlan) return;
    onStartFlightPlan({ ...draftPlan, departureState });
    onClose();
  };

  const routeChain = useMemo(() => {
    const list: { wp: RouteWaypoint; label: string; color: string }[] = [
      { wp: routeOrigin, label: 'A', color: '#38bdf8' },
    ];
    routeWaypoints.forEach((wp, idx) => list.push({ wp, label: String(idx + 1), color: '#e879f9' }));
    if (routeDest) list.push({ wp: routeDest, label: 'B', color: '#f59e0b' });
    return list;
  }, [routeOrigin, routeWaypoints, routeDest]);

  const livePos = useMemo(() => {
    if (liveLat == null || liveLon == null) return null;
    return projFn(liveLon, liveLat);
  }, [liveLat, liveLon, projFn]);

  const selectedPos = useMemo(() => {
    if (!selected) return null;
    return projFn(selected.wp.lon, selected.wp.lat);
  }, [selected, projFn]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global, Europe, Israel and United States Map & Route Planner"
      data-testid="world-map-modal"
      className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-slate-950/78 p-3"
    >
      <div className="hud-panel flex max-h-[94vh] w-full max-w-[1260px] flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-[#07111f] text-slate-100 shadow-2xl">
        {/* Top Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/70 bg-slate-950/90 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-cyan-500/15 border border-cyan-400/40">
              <Compass className="h-4 w-4 text-cyan-300" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold tracking-wider text-white sm:text-base leading-none">
                {routeTitle ?? 'World Airport Map & Route Planner'}
              </h2>
              <p className="mt-0.5 text-[10px] text-slate-400">
                Click any airport or city to inspect, fly immediately, or add to your route
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Map Region Tabs */}
            <div className="flex rounded-lg border border-slate-700/80 bg-slate-900 p-0.5">
              {(
                [
                  ['global', 'Global'],
                  ['europe', 'Europe'],
                  ['israel', 'Israel'],
                  ['us', 'US'],
                ] as [MapView, string][]
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  data-testid={`map-view-${k}`}
                  onClick={() => setView(k)}
                  className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    view === k
                      ? 'bg-sky-500 text-slate-950 shadow-sm'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <button
              type="button"
              data-testid="btn-random-scenic"
              onClick={handleRandomScenic}
              className="flex items-center gap-1 rounded-lg border border-fuchsia-400/40 bg-fuchsia-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-fuchsia-200 hover:bg-fuchsia-500/25 cursor-pointer"
            >
              <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
              Scenic Route
            </button>

            <button
              type="button"
              data-testid="btn-drop-pin-mode"
              onClick={() => setPinMode((p) => !p)}
              className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                pinMode
                  ? 'border-cyan-300 bg-cyan-400 text-slate-950'
                  : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-cyan-400/60'
              }`}
            >
              <MapPinPlus className="h-3.5 w-3.5" aria-hidden="true" />
              {pinMode ? 'Click Map…' : 'Drop Pin'}
            </button>

            <button
              type="button"
              aria-label="Close world map"
              onClick={onClose}
              className="rounded-lg border border-slate-700/70 p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Main Two-Pane Content */}
        <div className="grid flex-1 min-h-0 grid-cols-1 lg:grid-cols-[1fr_340px]">
          {/* Left: High-Contrast Interactive Map */}
          <div className="relative flex flex-col bg-[#061221] p-2.5">
            {/* Compact Active Route Breadcrumb Bar */}
            <div className="mb-2 flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/85 px-2.5 py-1.5 text-[11px]">
              <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-mono-hud font-bold text-sky-300 border border-sky-400/40">
                FROM: {routeOrigin.code}
              </span>
              {routeWaypoints.map((wp, idx) => (
                <span
                  key={wp.id}
                  className="flex items-center gap-1 rounded bg-fuchsia-500/15 px-1.5 py-0.5 font-mono-hud text-fuchsia-200 border border-fuchsia-400/40"
                >
                  {idx + 1}:{wp.code}
                  <button
                    type="button"
                    aria-label={`Remove waypoint ${wp.code}`}
                    onClick={() => setRouteWaypoints((prev) => prev.filter((_, i) => i !== idx))}
                    className="ml-0.5 text-fuchsia-300 hover:text-white cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              ))}
              <Navigation className="h-3 w-3 text-slate-500" aria-hidden="true" />
              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono-hud font-bold text-amber-300 border border-amber-400/40">
                TO: {routeDest ? routeDest.code : '—'}
              </span>
              <div className="ml-auto flex items-center gap-1">
                <button
                  type="button"
                  title="Swap origin and destination"
                  disabled={!routeDest}
                  onClick={handleSwap}
                  className="rounded border border-slate-700 bg-slate-900 p-1 text-slate-300 hover:border-amber-400 disabled:opacity-35 cursor-pointer"
                >
                  <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  title="Clear route"
                  onClick={handleClear}
                  className="rounded border border-slate-700 bg-slate-900 p-1 text-slate-300 hover:border-red-400 hover:text-red-300 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="relative flex-1 overflow-hidden rounded-xl border border-slate-700/70 bg-[#05101e]">
              <svg
                viewBox={`0 0 ${MAP_W} ${MAP_H}`}
                onClick={handleSvgClick}
                className={`h-full w-full ${pinMode ? 'cursor-crosshair' : 'cursor-default'}`}
              >
                <defs>
                  <radialGradient id="oceanGlow" cx="50%" cy="45%" r="65%">
                    <stop offset="0%" stopColor="#0d2540" />
                    <stop offset="100%" stopColor="#050e1a" />
                  </radialGradient>
                </defs>
                <rect width={MAP_W} height={MAP_H} fill="url(#oceanGlow)" />

                {/* Subtle Graticule */}
                {[0.2, 0.4, 0.6, 0.8].map((f) => (
                  <g key={f} opacity="0.16">
                    <line x1={0} y1={MAP_H * f} x2={MAP_W} y2={MAP_H * f} stroke="#7dd3fc" strokeWidth="0.7" strokeDasharray="4 6" />
                    <line x1={MAP_W * f} y1={0} x2={MAP_W * f} y2={MAP_H} stroke="#7dd3fc" strokeWidth="0.7" strokeDasharray="4 6" />
                  </g>
                ))}

                {/* Accurate Natural Earth 50m Country Polygons (Shared across all 4 views) */}
                {countryPaths.map((c) => (
                  <path
                    key={c.id}
                    d={c.d}
                    fill={c.isFocus ? '#1c4063' : view === 'israel' || view === 'us' ? '#122940' : '#163554'}
                    stroke={c.isFocus ? '#5da3dc' : '#2d5882'}
                    strokeWidth={c.isFocus ? 1.5 : view === 'global' ? 0.55 : 0.9}
                    strokeLinejoin="round"
                  />
                ))}

                {/* GLOBAL VIEW PINS */}
                {view === 'global' &&
                  ALL_AIRPORTS.map((a) => {
                    const [x, y] = projFn(a.lon, a.lat);
                    const isSel = selected.airport?.icao === a.icao;
                    const isDiv = diversionSet.has(a.icao);
                    return (
                      <g
                        key={a.icao}
                        data-map-icao={a.icao}
                        className="cursor-pointer"
                        onClick={(e) => handleAirportPinClick(a, e)}
                        onMouseEnter={() => setHoveredText(`${a.icao} (${a.iata}) — ${a.city}, ${a.country} · ${a.elevationFt} ft${isDiv ? ' · NEAREST DIVERSION' : ''}`)}
                        onMouseLeave={() => setHoveredText(null)}
                      >
                        {isDiv && (
                          <circle cx={x} cy={y} r={9} fill="none" stroke="#f59e0b" strokeWidth="1.8" opacity="0.95" />
                        )}
                        <circle
                          cx={x} cy={y}
                          r={isSel ? 6 : 3.2}
                          fill={isDiv ? '#f59e0b' : isSel ? '#38bdf8' : BIOME_DOT_COLOR[a.biome]}
                          stroke="#040b14" strokeWidth="0.9"
                        />
                      </g>
                    );
                  })}

                {/* EUROPE VIEW PINS */}
                {view === 'europe' && (
                  <>
                    <text x={projFn(10, 46.8)[0]} y={projFn(10, 46.8)[1]} fontSize="10.5" fill="#94a3b8" opacity="0.5" textAnchor="middle" fontFamily="IBM Plex Mono, monospace">ALPS</text>
                    <text x={projFn(14, 38.2)[0]} y={projFn(14, 38.2)[1]} fontSize="10" fill="#38bdf8" opacity="0.42" textAnchor="middle" fontFamily="IBM Plex Mono, monospace">MEDITERRANEAN SEA</text>
                    <text x={projFn(-12, 57)[0]} y={projFn(-12, 57)[1]} fontSize="10.5" fill="#38bdf8" opacity="0.38" textAnchor="middle" fontFamily="IBM Plex Mono, monospace">ATLANTIC</text>

                    {EUROPE_CITIES_CORE.filter((c) => c.lat >= 33.8 && c.lon >= -24.5 && c.lon <= 43.5).map((c) => {
                      const [x, y] = projFn(c.lon, c.lat);
                      const isSel = selected.city?.id === c.id;
                      const isCapitalOrBig = c.population >= 900000;
                      return (
                        <g
                          key={c.id}
                          className="cursor-pointer"
                          onClick={(e) => handleCityPinClick(c, e)}
                          onMouseEnter={() => setHoveredText(`${c.name} (${c.state}) · ${c.regionLabel} · Pop ${c.population.toLocaleString()}`)}
                          onMouseLeave={() => setHoveredText(null)}
                        >
                          <circle
                            cx={x} cy={y}
                            r={isSel ? 5.8 : isCapitalOrBig ? 3.2 : c.isSmallTown ? 2.1 : 2.6}
                            fill={isSel ? '#c084fc' : c.isSmallTown ? '#7dd3fc' : '#e2e8f0'}
                            stroke="#040b14" strokeWidth="0.85"
                            opacity={isSel || isCapitalOrBig ? 1 : 0.85}
                          />
                        </g>
                      );
                    })}

                    {euAirports.filter((a) => a.lat >= 33.8 && a.lon >= -24.5 && a.lon <= 43.5).map((a) => {
                      const [x, y] = projFn(a.lon, a.lat);
                      const isSel = selected.airport?.icao === a.icao;
                      const isDiv = diversionSet.has(a.icao);
                      const isRegional = EUROPE_REGIONAL_AIRPORTS.some((r) => r.icao === a.icao);
                      const showLabel = isSel || isDiv || LABELED_EU_HUBS.has(a.icao);
                      return (
                        <g
                          key={a.icao}
                          data-map-icao={a.icao}
                          className="cursor-pointer"
                          onClick={(e) => handleAirportPinClick(a, e)}
                          onMouseEnter={() => setHoveredText(`${a.icao} (${a.iata}) — ${a.name}, ${a.country} · ${a.elevationFt} ft${isDiv ? ' · NEAREST DIVERSION' : ''}`)}
                          onMouseLeave={() => setHoveredText(null)}
                        >
                          {isDiv && (
                            <circle cx={x} cy={y} r={10} fill="none" stroke="#f59e0b" strokeWidth="1.9" />
                          )}
                          <rect
                            x={x - (isSel ? 4.8 : 3.5)} y={y - (isSel ? 4.8 : 3.5)}
                            width={isSel ? 9.6 : 7} height={isSel ? 9.6 : 7} rx="1.5"
                            fill={isDiv ? '#f59e0b' : isSel ? '#38bdf8' : isRegional ? '#c084fc' : '#f59e0b'}
                            stroke="#040b14" strokeWidth="1.1"
                          />
                          {showLabel && (
                            <text
                              x={x + 6} y={y + 3}
                              fontSize={isSel || isDiv ? '10' : '8.2'}
                              fontFamily="IBM Plex Mono, monospace" fontWeight="700"
                              fill={isDiv ? '#fbbf24' : isSel ? '#7dd3fc' : '#fde68a'}
                              stroke="#030913" strokeWidth="2.8" paintOrder="stroke"
                            >
                              {a.icao}
                            </text>
                          )}
                        </g>
                      );
                    })}
                    <g
                      className="cursor-pointer"
                      onClick={(e) => handleAirportPinClick(getAirportByIcao('LPMA'), e)}
                    >
                      <rect x={28} y={MAP_H - 58} width="128" height="24" rx="6" fill="#0f233b" stroke="#c084fc" strokeWidth="1" />
                      <text x={92} y={MAP_H - 42} textAnchor="middle" fontSize="10" fontFamily="IBM Plex Mono, monospace" fontWeight="700" fill="#e9d5ff">
                        LPMA · Madeira ↗
                      </text>
                    </g>
                  </>
                )}

                {/* ISRAEL VIEW OVERLAYS & PINS */}
                {view === 'israel' && (
                  <>
                    <polygon points={toPolyline(DEAD_SEA_POLY, projFn)} fill="#0ea5a8" opacity="0.9" />
                    <polygon points={toPolyline(KINNERET_POLY, projFn)} fill="#0284c7" opacity="0.9" />
                    <text x={projFn(35.42, 31.48)[0] + 10} y={projFn(35.42, 31.48)[1]} fontSize="11" fill="#67e8f9" fontFamily="IBM Plex Mono, monospace">Dead Sea (-430m)</text>
                    <text x={projFn(35.62, 32.81)[0] + 10} y={projFn(35.62, 32.81)[1]} fontSize="11" fill="#7dd3fc" fontFamily="IBM Plex Mono, monospace">Kinneret (-213m)</text>
                    {ISRAEL_CITIES.map((c) => {
                      const [x, y] = projFn(c.lon, c.lat);
                      const isSel = selected.city?.id === c.id;
                      const isMajor = c.population >= 100000 || c.name === 'Eilat' || c.name === 'Ein Bokek (Dead Sea)';
                      return (
                        <g
                          key={c.id} className="cursor-pointer"
                          onClick={(e) => handleCityPinClick(c, e)}
                          onMouseEnter={() => setHoveredText(`${c.name} · ${c.regionLabel} · Pop ${c.population.toLocaleString()} (${c.elevationFt} ft)`)}
                          onMouseLeave={() => setHoveredText(null)}
                        >
                          <circle cx={x} cy={y} r={isSel ? 6 : isMajor ? 3.8 : 2.3} fill={isSel ? '#f59e0b' : c.isSmallTown ? '#7dd3fc' : '#e0f2fe'} stroke="#060d18" strokeWidth="0.9" />
                          {(isMajor || isSel) && (
                            <text x={x + 6} y={y + 3} fontSize={isSel ? '10.5' : '9'} fontFamily="Inter, sans-serif" fontWeight={isSel ? '700' : '600'} fill="#f8fafc" stroke="#060d18" strokeWidth="2.8" paintOrder="stroke">
                              {c.name}
                            </text>
                          )}
                        </g>
                      );
                    })}
                    {ilAirfields.map((ap) => {
                      const [x, y] = projFn(ap.lon, ap.lat);
                      const isDiv = diversionSet.has(ap.icao);
                      return (
                        <g key={ap.icao} className="cursor-pointer" onClick={(e) => handleAirportPinClick(ap, e)}>
                          {isDiv && (
                            <circle cx={x} cy={y} r={10} fill="none" stroke="#f59e0b" strokeWidth="1.9" />
                          )}
                          <rect x={x - 4.5} y={y - 4.5} width="9" height="9" rx="1.5" fill="#f59e0b" stroke="#060d18" strokeWidth="1.2" />
                          <text x={x - 16} y={y - 8} fontSize="10" fontFamily="IBM Plex Mono, monospace" fontWeight="700" fill="#fbbf24" stroke="#060d18" strokeWidth="3" paintOrder="stroke">{ap.icao}</text>
                        </g>
                      );
                    })}
                  </>
                )}

                {/* US VIEW PINS */}
                {view === 'us' &&
                  usCities.filter((c) => c.state !== 'AK' && c.state !== 'HI').map((c) => {
                    const [x, y] = projFn(c.lon, c.lat);
                    const isSel = selected.city?.id === c.id;
                    const isMajor = c.population >= 450000;
                    return (
                      <g
                        key={c.id} className="cursor-pointer"
                        onClick={(e) => handleCityPinClick(c, e)}
                        onMouseEnter={() => setHoveredText(`${c.name}, ${c.state} · Pop ${c.population.toLocaleString()} · Near ${c.nearestIcao}`)}
                        onMouseLeave={() => setHoveredText(null)}
                      >
                        <circle cx={x} cy={y} r={isSel ? 5.8 : isMajor ? 3.8 : 2.4} fill={isSel ? '#38bdf8' : c.isSmallTown ? '#7dd3fc' : '#fbbf24'} stroke="#060d18" strokeWidth="0.9" />
                        {(isMajor || isSel) && (
                          <text x={x + 6} y={y + 3} fontSize={isSel ? '10.5' : '9'} fontFamily="Inter, sans-serif" fontWeight={isSel ? '700' : '600'} fill="#f8fafc" stroke="#060d18" strokeWidth="2.8" paintOrder="stroke">
                            {c.name}
                          </text>
                        )}
                      </g>
                    );
                  })}

                {/* Selection Halo */}
                {selectedPos && (
                  <circle cx={selectedPos[0]} cy={selectedPos[1]} r={11.5} fill="none" stroke="#38bdf8" strokeWidth="1.8" strokeDasharray="3 2" opacity="0.9" />
                )}

                {/* Multi-Leg Great-Circle Arcs */}
                {arcSegments.map((pts, i) => (
                  <g key={`arc-${i}`}>
                    <polyline points={pts} fill="none" stroke="#e879f9" strokeWidth="3.4" strokeOpacity="0.45" strokeLinecap="round" />
                    <polyline points={pts} fill="none" stroke="#22d3ee" strokeWidth="1.9" strokeLinecap="round" strokeDasharray="6 5" />
                  </g>
                ))}

                {/* Numbered Route Waypoints */}
                {routeChain.map(({ wp, label, color }) => {
                  const [x, y] = projFn(wp.lon, wp.lat);
                  return (
                    <g key={`wp-${label}-${wp.id}`} className="pointer-events-none">
                      <circle cx={x} cy={y} r={8.2} fill={color} stroke="#020617" strokeWidth="1.6" />
                      <text x={x} y={y + 3.2} textAnchor="middle" fontSize="8.8" fontWeight="800" fill="#020617" fontFamily="IBM Plex Mono, monospace">{label}</text>
                    </g>
                  );
                })}

                {/* Live Aircraft */}
                {livePos && <circle cx={livePos[0]} cy={livePos[1]} r={4.4} fill="#34d399" stroke="#020617" strokeWidth="1.5" />}
              </svg>

              {/* Floating Hover Label */}
              {(hoveredText || pinMode) && (
                <div className="pointer-events-none absolute left-3 top-3 rounded-lg border border-slate-700 bg-slate-950/95 px-3 py-1.5 text-xs text-slate-100 shadow-lg">
                  {pinMode ? 'Click anywhere on the map to drop a custom GPS waypoint pin' : hoveredText}
                </div>
              )}

              {/* Compact Visual Legend */}
              <div className="pointer-events-none absolute bottom-2.5 right-2.5 flex flex-wrap items-center gap-3 rounded-lg border border-slate-700/70 bg-slate-950/88 px-2.5 py-1 text-[10px] text-slate-300">
                <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-amber-400" /> Hub</span>
                <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-violet-400" /> Scenic</span>
                <span className="flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-full bg-slate-200" /> City</span>
                <span className="flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-full bg-emerald-400" /> You</span>
              </div>
            </div>
          </div>

          {/* Right Inspector Panel: Search + Selected Card + Flight Plan */}
          <div className="flex min-h-0 flex-col border-t border-slate-700/70 bg-slate-950/92 p-3 lg:border-l lg:border-t-0">
            {/* Search Box */}
            <div className="relative mb-2.5">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search airport, ICAO, city, or forest..."
                className="w-full rounded-lg border border-slate-700 bg-slate-900 py-1.5 pl-8 pr-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
              />
            </div>

            {/* Selected Location Inspector Card */}
            <div className="mb-2.5 rounded-xl border border-sky-500/35 bg-slate-900/90 p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-sky-400 shrink-0" aria-hidden="true" />
                    <span className="font-mono-hud text-xs font-bold text-amber-300">{selected.wp.code}</span>
                    <span className="truncate text-xs font-bold text-white">{selected.wp.name}</span>
                  </div>
                  <div className="mt-0.5 truncate text-[10px] text-slate-400">{selected.subtitle}</div>
                </div>
                {selected.airport && (
                  <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 font-mono-hud text-[10px] text-sky-300">
                    RWY {runwayDesignator(selected.airport.primaryRunwayHeading)}
                  </span>
                )}
              </div>

              {/* Direct Fly Actions */}
              <div className="mt-2.5 flex gap-1.5">
                {selected.airport ? (
                  <>
                    <button
                      type="button"
                      onClick={() => { onSpawn(selected.airport!, 'runway'); onClose(); }}
                      className="flex flex-1 items-center justify-center gap-1 rounded-md bg-amber-500 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
                    >
                      <PlaneTakeoff className="h-3.5 w-3.5" aria-hidden="true" />
                      Runway
                    </button>
                    <button
                      type="button"
                      onClick={() => { onSpawn(selected.airport!, 'approach'); onClose(); }}
                      className="flex-1 rounded-md bg-slate-800 py-1.5 text-[11px] font-semibold text-slate-100 hover:bg-slate-700 cursor-pointer"
                    >
                      5 NM Final
                    </button>
                  </>
                ) : selected.city ? (
                  <>
                    <button
                      type="button"
                      onClick={() => { onFlyToCity(selected.city!, 'overflight'); onClose(); }}
                      className="flex flex-1 items-center justify-center gap-1 rounded-md bg-sky-500 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-sky-400 cursor-pointer"
                    >
                      <PlaneTakeoff className="h-3.5 w-3.5" aria-hidden="true" />
                      3,000 ft Overfly
                    </button>
                    <button
                      type="button"
                      onClick={() => { onFlyToCity(selected.city!, 'approach'); onClose(); }}
                      className="rounded-md bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-100 hover:bg-slate-700 cursor-pointer"
                    >
                      Apt {selected.city.nearestIcao}
                    </button>
                  </>
                ) : null}
              </div>

              {/* Explicit Route Slot Buttons */}
              <div className="mt-1.5 grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={() => setAsOrigin(selected.wp)}
                  className="rounded border border-sky-500/40 bg-sky-500/10 py-1 text-[10px] font-semibold text-sky-300 hover:bg-sky-500/20 cursor-pointer"
                >
                  Set FROM
                </button>
                <button
                  type="button"
                  disabled={routeWaypoints.length >= 5}
                  onClick={() => addAsWaypoint(selected.wp)}
                  className="rounded border border-fuchsia-500/40 bg-fuchsia-500/10 py-1 text-[10px] font-semibold text-fuchsia-300 hover:bg-fuchsia-500/20 disabled:opacity-40 cursor-pointer"
                >
                  + Waypoint
                </button>
                <button
                  type="button"
                  onClick={() => setAsDest(selected.wp)}
                  className="rounded border border-amber-500/40 bg-amber-500/10 py-1 text-[10px] font-semibold text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                >
                  Set TO
                </button>
              </div>
            </div>

            {/* Scrollable Search / Quick-Pick List */}
            <div className="mb-1 flex items-center justify-between text-[10px] font-mono-hud uppercase tracking-wider text-slate-400">
              <span>{searchQuery ? 'Search Results' : view === 'europe' ? 'Featured European Hubs' : 'Quick Picks'}</span>
              <span>{searchResults.length}</span>
            </div>
            <div className="flex-1 min-h-[110px] space-y-1 overflow-y-auto pr-1">
              {searchResults.map((item) => {
                const isSel = selected.wp.id === item.wp.id;
                return (
                  <button
                    key={item.wp.id}
                    type="button"
                    onClick={() => setSelected(item)}
                    className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left transition-colors cursor-pointer ${
                      isSel
                        ? 'border-sky-400/70 bg-sky-500/15'
                        : 'border-slate-800 bg-slate-900/65 hover:bg-slate-800/80'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono-hud text-[11px] font-bold text-amber-300">{item.wp.code}</span>
                        <span className="truncate text-[11px] font-medium text-white">{item.wp.name}</span>
                      </div>
                      <div className="truncate text-[10px] text-slate-400">{item.subtitle}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Flight Plan Summary, Fuel Planner & Launch */}
            {draftPlan && fuelPlan && (
              <div className="mt-2.5 rounded-xl border border-fuchsia-400/40 bg-slate-900/95 p-2.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-mono-hud font-bold text-fuchsia-300">
                    {Math.round(draftPlan.totalDistanceNm).toLocaleString()} NM
                    <span className="ml-1 font-normal text-slate-400">
                      ({Math.round(draftPlan.totalDistanceKm).toLocaleString()} km)
                    </span>
                  </span>
                  <span className="font-mono-hud text-white">ETE {formatEteMmSs(draftPlan.totalEteSec)}</span>
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px]">
                  <span className="font-mono-hud text-amber-300">
                    Trip {Math.round(fuelPlan.tripFuelKg).toLocaleString()} kg · +{fuelPlan.reserveMinutes}m Res
                  </span>
                  <label className="flex items-center gap-1 font-mono-hud text-slate-300">
                    <span>CRZ</span>
                    <select
                      aria-label="Cruise altitude"
                      value={draftPlan.cruiseAltitudeFt}
                      onChange={(e) => setCruiseAltOverride(Number(e.target.value))}
                      className="rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300 focus:outline-none"
                    >
                      {Array.from(new Set([...CRUISE_OPTIONS, draftPlan.cruiseAltitudeFt]))
                        .sort((a, b) => a - b)
                        .map((alt) => (
                          <option key={alt} value={alt}>
                            {alt.toLocaleString()} ft
                          </option>
                        ))}
                    </select>
                  </label>
                </div>

                {/* Pre-Flight Fuel Load Slider & Auto-Fill */}
                <div className="mt-2 rounded-lg border border-slate-800 bg-slate-950/75 p-2">
                  <div className="mb-1 flex items-center justify-between text-[10px]">
                    <span className="flex items-center gap-1 font-mono-hud font-semibold text-slate-200">
                      <Fuel className="h-3 w-3 text-amber-400" aria-hidden="true" />
                      FUEL {Math.round(currentFuelPct)}%
                      <span className="text-slate-400">
                        · {formatEnduranceHhMm(fuelPlan.enduranceHours)}
                      </span>
                    </span>
                    <div className="flex items-center gap-1">
                      {onSetFuelMode && fuelTelemetry && (
                        <button
                          type="button"
                          onClick={() => onSetFuelMode(fuelTelemetry.mode === 'realistic' ? 'unlimited' : 'realistic')}
                          className={`rounded px-1.5 py-0.5 font-mono-hud text-[9px] font-bold cursor-pointer ${
                            fuelTelemetry.mode === 'unlimited'
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                              : 'bg-slate-800 text-slate-300 border border-slate-700'
                          }`}
                        >
                          {fuelTelemetry.mode === 'unlimited' ? 'UNLIM' : 'REAL'}
                        </button>
                      )}
                      {onSetFuelPercent && (
                        <button
                          type="button"
                          data-testid="btn-autofill-fuel"
                          onClick={() => onSetFuelPercent(fuelPlan.autoFillPct)}
                          className="rounded border border-amber-400/50 bg-amber-500/15 px-1.5 py-0.5 font-mono-hud text-[9px] font-bold text-amber-300 hover:bg-amber-500/25 cursor-pointer"
                        >
                          Auto-Fill {fuelPlan.autoFillPct}%
                        </button>
                      )}
                    </div>
                  </div>
                  {onSetFuelPercent && (
                    <input
                      type="range"
                      aria-label="Pre-flight fuel load percent"
                      min={0}
                      max={100}
                      step={1}
                      value={Math.round(currentFuelPct)}
                      onChange={(e) => onSetFuelPercent(Number(e.target.value))}
                      className="h-1.5 w-full accent-amber-400 cursor-pointer"
                    />
                  )}
                  <div className="mt-1 flex items-center justify-between font-mono-hud text-[9px] text-slate-400">
                    <span>{Math.round(fuelPlan.currentFuelKg).toLocaleString()} kg</span>
                    <span>Res: {Math.round(fuelPlan.reserveFuelKg).toLocaleString()} kg</span>
                  </div>
                </div>

                {/* Gentle Range / Fuel Warning */}
                {fuelTelemetry?.mode !== 'unlimited' && (fuelPlan.exceedsMaxRange || fuelPlan.exceedsCurrentFuel) && (
                  <div
                    data-testid="route-fuel-warning"
                    className={`mt-1.5 flex items-center gap-1.5 rounded-md border px-2 py-1 text-[10px] ${
                      fuelPlan.exceedsMaxRange
                        ? 'border-red-400/50 bg-red-500/15 text-red-200'
                        : 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                    }`}
                  >
                    <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span className="leading-tight">
                      {fuelPlan.exceedsMaxRange
                        ? `Route exceeds max aircraft range (~${Math.round(fuelPlan.maxRangeNm).toLocaleString()} NM)`
                        : `Low fuel for route — tap Auto-Fill (${fuelPlan.autoFillPct}%)`}
                    </span>
                  </div>
                )}

                <div className="mt-2 grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    data-testid="btn-launch-runway"
                    onClick={() => launchRoute('runway')}
                    className="rounded-md bg-amber-500 py-1.5 text-[10px] font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
                  >
                    Runway
                  </button>
                  <button
                    type="button"
                    data-testid="btn-launch-enroute"
                    onClick={() => launchRoute('enroute')}
                    className="rounded-md bg-cyan-500/20 border border-cyan-400/50 py-1.5 text-[10px] font-semibold text-cyan-200 hover:bg-cyan-500/30 cursor-pointer"
                  >
                    En Route
                  </button>
                  <button
                    type="button"
                    data-testid="btn-launch-approach8"
                    onClick={() => launchRoute('approach8nm')}
                    className="rounded-md bg-slate-800 py-1.5 text-[10px] font-semibold text-slate-100 hover:bg-slate-700 cursor-pointer"
                  >
                    8 NM Final
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
