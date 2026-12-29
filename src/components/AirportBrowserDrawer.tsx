import { useMemo, useState } from 'react';
import { Building2, Download, Globe, MapPin, Navigation, Search, Trees, X } from 'lucide-react';
import { AIRPORTS, getAirportByIcao } from '../data/airports';
import { getCityBlueprintForAirport } from '../data/cities50';
import { EUROPE_COUNTRIES, EUROPE_REGIONAL_AIRPORTS } from '../data/europeCities';
import {
  FORESTS_100,
  getForestBiomeLabel,
  getForestForAirport,
  type ForestBiomeType,
  type ForestBlueprint,
} from '../data/forests100';
import { ISRAEL_REGIONAL_AIRPORTS } from '../data/israelCities';
import type {
  CitySpawnMode,
  EuropeSubRegion,
  IsraelMicroRegion,
  RegionalCityRecord,
} from '../data/regionalCitiesTypes';
import { US_STATES } from '../data/usCitiesCore';
import {
  runwayDesignator,
  type AirportBiome,
  type AirportRecord,
  type AirportRegion,
} from '../sim/airportsMath';
import { regionalCityIndex } from '../sim/citySpatialIndex';
import { getEuropeExtendedLoadStatus, loadAllEuropeCitiesExtended } from '../scene/europeCitiesLoader';
import { getUsExtendedLoadStatus, loadAllUsCitiesExtended } from '../scene/usCitiesLoader';
import type { FlightPreset } from '../sim/types';

interface AirportBrowserDrawerProps {
  activeAirport: AirportRecord;
  activeForest?: ForestBlueprint | null;
  onSelectAirport: (
    airport: AirportRecord,
    preset: FlightPreset,
    forestOverride?: ForestBlueprint | null,
  ) => void;
  onFlyToCity: (city: RegionalCityRecord, mode: CitySpawnMode) => void;
  onOpenWorldMap: () => void;
  onClose: () => void;
}

type BrowserTab = 'airports' | 'forests' | 'israel' | 'us' | 'europe';

const REGIONS: ('All' | AirportRegion)[] = [
  'All',
  'North America',
  'Europe',
  'Asia-Pacific',
  'Middle East',
  'Latin America',
  'Africa',
  'Oceania',
];

const BIOMES: ('all' | AirportBiome)[] = [
  'all', 'coastal', 'desert', 'temperate', 'tropical', 'alpine', 'urban', 'island',
];

const BIOME_LABELS: Record<'all' | AirportBiome, string> = {
  all: 'All', coastal: 'Coastal', desert: 'Desert', temperate: 'Temperate',
  tropical: 'Tropical', alpine: 'Alpine', urban: 'Urban', island: 'Island',
};

const FOREST_BIOMES: ('all' | ForestBiomeType)[] = [
  'all', 'tropical_rainforest', 'boreal_taiga', 'temperate_conifer', 'temperate_broadleaf',
  'temperate_rainforest', 'montane_cloud_forest', 'mangrove_swamp', 'dry_woodland',
];

const FOREST_BIOME_SHORT: Record<'all' | ForestBiomeType, string> = {
  all: 'All', tropical_rainforest: 'Tropical', boreal_taiga: 'Taiga', temperate_conifer: 'Conifer',
  temperate_broadleaf: 'Broadleaf', temperate_rainforest: 'Temp Rain', montane_cloud_forest: 'Cloud',
  mangrove_swamp: 'Mangrove', dry_woodland: 'Woodland',
};

const IL_MICRO_REGIONS: ('all' | IsraelMicroRegion)[] = [
  'all', 'coastal_plain', 'judean_hills', 'galilee_north', 'negev_desert', 'dead_sea_rift', 'eilat_red_sea',
];

const IL_REGION_SHORT: Record<'all' | IsraelMicroRegion, string> = {
  all: 'All',
  coastal_plain: 'Coast',
  judean_hills: 'Judean',
  galilee_north: 'Galilee',
  negev_desert: 'Negev',
  dead_sea_rift: 'Dead Sea',
  eilat_red_sea: 'Red Sea',
};

const EU_SUB_REGIONS: ('all' | EuropeSubRegion)[] = [
  'all', 'western_atlantic', 'mediterranean', 'alpine_central', 'northern_nordic', 'eastern_balkan',
];

const EU_REGION_SHORT: Record<'all' | EuropeSubRegion, string> = {
  all: 'All',
  western_atlantic: 'West',
  mediterranean: 'Med',
  alpine_central: 'Alps',
  northern_nordic: 'Nordic',
  eastern_balkan: 'East',
};

export function AirportBrowserDrawer({
  activeAirport,
  activeForest,
  onSelectAirport,
  onFlyToCity,
  onOpenWorldMap,
  onClose,
}: AirportBrowserDrawerProps) {
  const [tab, setTab] = useState<BrowserTab>('airports');
  const [query, setQuery] = useState('');
  const [region, setRegion] = useState<'All' | AirportRegion>('All');
  const [biome, setBiome] = useState<'all' | AirportBiome>('all');
  const [forestBiome, setForestBiome] = useState<'all' | ForestBiomeType>('all');
  const [ilRegion, setIlRegion] = useState<'all' | IsraelMicroRegion>('all');
  const [usState, setUsState] = useState<string>('ALL');
  const [usVersion, setUsVersion] = useState(0);
  const [usLoadState, setUsLoadState] = useState<'idle' | 'loading' | 'live' | 'offline_core'>(
    () => getUsExtendedLoadStatus(),
  );
  const [euCountry, setEuCountry] = useState<string>('ALL');
  const [euRegion, setEuRegion] = useState<'all' | EuropeSubRegion>('all');
  const [euVersion, setEuVersion] = useState(0);
  const [euLoadState, setEuLoadState] = useState<'idle' | 'loading' | 'live' | 'offline_core'>(
    () => getEuropeExtendedLoadStatus(),
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return AIRPORTS.filter((a) => {
      if (region !== 'All' && a.region !== region) return false;
      if (biome !== 'all' && a.biome !== biome) return false;
      if (!q) return true;
      return (
        a.icao.toLowerCase().includes(q) ||
        a.iata.toLowerCase().includes(q) ||
        a.city.toLowerCase().includes(q) ||
        a.country.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q)
      );
    });
  }, [query, region, biome]);

  const filteredForests = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FORESTS_100.filter((f) => {
      if (forestBiome !== 'all' && f.biomeType !== forestBiome) return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.region.toLowerCase().includes(q) ||
        f.country.toLowerCase().includes(q) ||
        f.nearestIcao.toLowerCase().includes(q) ||
        getForestBiomeLabel(f.biomeType).toLowerCase().includes(q) ||
        (f.riverSystem?.name.toLowerCase().includes(q) ?? false)
      );
    });
  }, [query, forestBiome]);

  const filteredIsrael = useMemo(() => {
    const list = regionalCityIndex.search(query, 'IL', undefined, 100);
    return ilRegion === 'all' ? list : list.filter((c) => c.microRegion === ilRegion);
  }, [query, ilRegion]);

  const filteredUs = useMemo(() => {
    void usVersion;
    return regionalCityIndex.search(query, 'US', usState === 'ALL' ? undefined : usState, 120);
  }, [query, usState, usVersion]);

  const allUsCount = useMemo(() => {
    void usVersion;
    return regionalCityIndex.getByCountry('US').length;
  }, [usVersion]);

  const filteredEurope = useMemo(() => {
    void euVersion;
    const list = regionalCityIndex.search(query, 'EU', euCountry === 'ALL' ? undefined : euCountry, 160);
    return euRegion === 'all' ? list : list.filter((c) => c.microRegion === euRegion);
  }, [query, euCountry, euRegion, euVersion]);

  const allEuCount = useMemo(() => {
    void euVersion;
    return regionalCityIndex.getByCountry('EU').length;
  }, [euVersion]);

  const handleLoadExtendedUs = async () => {
    if (usLoadState === 'loading' || usLoadState === 'live') return;
    setUsLoadState('loading');
    const res = await loadAllUsCitiesExtended();
    setUsLoadState(res.status);
    setUsVersion((v) => v + 1);
  };

  const handleLoadExtendedEu = async () => {
    if (euLoadState === 'loading' || euLoadState === 'live') return;
    setEuLoadState('loading');
    const res = await loadAllEuropeCitiesExtended();
    setEuLoadState(res.status);
    setEuVersion((v) => v + 1);
  };

  const renderCityCard = (city: RegionalCityRecord, accent: 'sky' | 'amber' | 'violet') => {
    const btnPrimary =
      accent === 'sky'
        ? 'bg-sky-500/90 text-slate-950 hover:bg-sky-400'
        : accent === 'violet'
          ? 'bg-violet-400/90 text-slate-950 hover:bg-violet-300'
          : 'bg-amber-500/90 text-slate-950 hover:bg-amber-400';
    return (
      <div
        key={city.id}
        data-city-id={city.id}
        className="rounded-lg border border-slate-700/60 bg-slate-900/75 p-2.5"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="truncate text-xs font-semibold text-white">{city.name}</span>
              {city.state && (
                <span className="rounded bg-slate-800 px-1 py-0.5 font-mono-hud text-[9px] text-amber-300">
                  {city.state}
                </span>
              )}
              {city.isSmallTown && (
                <span className="rounded bg-sky-950/90 px-1 py-0.5 text-[9px] text-sky-300 border border-sky-700/50">
                  Town
                </span>
              )}
            </div>
            <div className="mt-0.5 truncate text-[10px] text-slate-400">
              {city.regionLabel} · Pop {city.population.toLocaleString()}
            </div>
            {city.highlight && (
              <div className="mt-0.5 truncate text-[10px] text-amber-300/90">{city.highlight}</div>
            )}
          </div>
          <div className="shrink-0 text-right font-mono-hud text-[10px] text-slate-400">
            <div className="text-sky-300">{city.nearestIcao}</div>
            <div>{city.elevationFt} ft</div>
          </div>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={() => onFlyToCity(city, 'overflight')}
            className={`rounded py-1 text-[10px] font-semibold transition-colors cursor-pointer ${btnPrimary}`}
          >
            3k Overfly
          </button>
          <button
            type="button"
            onClick={() => onFlyToCity(city, 'approach')}
            className="rounded bg-slate-800 py-1 text-[10px] font-medium text-slate-100 transition-colors hover:bg-slate-700 cursor-pointer"
          >
            Apt {city.nearestIcao}
          </button>
          <button
            type="button"
            onClick={() => onFlyToCity(city, 'freefly')}
            className="flex items-center justify-center gap-0.5 rounded bg-slate-800 py-1 text-[10px] font-medium text-sky-200 transition-colors hover:bg-slate-700 cursor-pointer"
          >
            <Navigation className="h-2.5 w-2.5" aria-hidden="true" />
            Free Fly
          </button>
        </div>
      </div>
    );
  };

  const titleText =
    tab === 'airports'
      ? `Top Global (${filtered.length}/100)`
      : tab === 'forests'
        ? `Forests (${filteredForests.length}/100)`
        : tab === 'israel'
          ? `Israel Cities (${filteredIsrael.length})`
          : tab === 'europe'
            ? `Europe Cities (${filteredEurope.length}/${allEuCount})`
            : `US Cities (${filteredUs.length}/${allUsCount})`;

  return (
    <aside
      aria-label="Global Location Browser"
      data-testid="airport-drawer"
      className="hud-panel pointer-events-auto absolute right-4 top-16 bottom-20 z-30 flex w-[408px] max-w-[94vw] flex-col rounded-xl p-4 text-slate-100"
    >
      <div className="mb-2.5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          {tab === 'forests' ? (
            <Trees className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          ) : tab === 'israel' || tab === 'us' || tab === 'europe' ? (
            <Building2 className="h-4 w-4 text-violet-400" aria-hidden="true" />
          ) : (
            <MapPin className="h-4 w-4 text-amber-400" aria-hidden="true" />
          )}
          <h2 className="font-display text-sm font-semibold tracking-wider text-white">
            {titleText}
          </h2>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onOpenWorldMap}
            className="flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[11px] font-medium text-sky-300 transition-colors hover:bg-slate-700 cursor-pointer"
          >
            <Globe className="h-3 w-3" aria-hidden="true" />
            Map
          </button>
          <button
            type="button"
            aria-label="Close location browser"
            onClick={onClose}
            className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* 5-Mode Navigation Tabs */}
      <div className="mb-2.5 grid grid-cols-5 gap-1 rounded-lg bg-slate-950/90 p-1 border border-slate-800/80">
        {(
          [
            ['airports', 'Global', 'bg-amber-500 text-slate-950'],
            ['europe', 'Europe', 'bg-violet-400 text-slate-950'],
            ['forests', 'Forests', 'bg-emerald-500 text-slate-950'],
            ['israel', 'Israel', 'bg-sky-500 text-slate-950'],
            ['us', 'US', 'bg-amber-400 text-slate-950'],
          ] as [BrowserTab, string, string][]
        ).map(([key, label, activeCls]) => (
          <button
            key={key}
            type="button"
            data-testid={`tab-${key}`}
            onClick={() => {
              setTab(key);
              setQuery('');
            }}
            className={`rounded-md py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
              tab === key ? activeCls : 'text-slate-300 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Search Input */}
      <div className="relative mb-2">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
          aria-hidden="true"
        />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            tab === 'airports'
              ? 'Search ICAO, IATA, city, or name...'
              : tab === 'europe'
                ? 'Search Paris, Rome, Zermatt, FR, DE...'
                : tab === 'forests'
                  ? 'Search Amazon, Taiga, Redwood, river...'
                  : tab === 'israel'
                    ? 'Search Tel Aviv, Jerusalem, Haifa, Eilat...'
                    : 'Search US city, town, or state code...'
          }
          data-testid="airport-search-input"
          className="w-full rounded-lg border border-slate-700 bg-slate-950/90 py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
        />
      </div>

      {tab === 'airports' && (
        <>
          <div className="mb-2 flex items-center gap-2">
            <label htmlFor="region-select" className="text-[11px] text-slate-400 shrink-0">
              Region
            </label>
            <select
              id="region-select"
              value={region}
              onChange={(e) => setRegion(e.target.value as 'All' | AirportRegion)}
              className="flex-1 rounded-md border border-slate-700 bg-slate-950/90 px-2 py-1 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
            >
              {REGIONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div className="mb-3 flex flex-wrap gap-1">
            {BIOMES.map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setBiome(b)}
                className={`rounded px-2 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                  biome === b
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {BIOME_LABELS[b]}
              </button>
            ))}
          </div>
          <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
            {filtered.map((airport) => {
              const isCurrent = airport.icao === activeAirport.icao;
              const cityBp = getCityBlueprintForAirport(airport.icao);
              const forestBp = getForestForAirport(airport.icao);
              return (
                <div
                  key={airport.icao}
                  data-airport-icao={airport.icao}
                  className={`rounded-lg border p-2.5 ${
                    isCurrent
                      ? 'border-amber-400/80 bg-amber-500/15'
                      : 'border-slate-700/60 bg-slate-900/70'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono-hud text-xs font-bold text-amber-400">
                          {airport.icao}
                        </span>
                        <span className="font-mono-hud text-[10px] text-slate-400">
                          ({airport.iata})
                        </span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wider text-slate-300">
                          {airport.biome}
                        </span>
                      </div>
                      <div className="truncate text-xs font-semibold text-white">
                        {airport.city}, {airport.country}
                      </div>
                      <div className="truncate text-[10px] text-slate-400">{airport.name}</div>
                      {cityBp && (
                        <div className="mt-0.5 truncate text-[10px] text-sky-300/90">
                          {cityBp.landmarks.map((l) => l.name).join(' · ')}
                        </div>
                      )}
                      {forestBp && (
                        <div className="mt-0.5 truncate text-[10px] text-emerald-300/90">
                          {forestBp.name} · {getForestBiomeLabel(forestBp.biomeType)} ·{' '}
                          {forestBp.canopyHeightM}m canopy
                        </div>
                      )}
                    </div>
                    <div className="shrink-0 text-right font-mono-hud text-[10px] text-slate-400">
                      <div>RWY {runwayDesignator(airport.primaryRunwayHeading)}</div>
                      <div>
                        {airport.runwayCount}× · {airport.elevationFt} ft
                      </div>
                    </div>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-1">
                    <button
                      type="button"
                      onClick={() => onSelectAirport(airport, 'runway')}
                      className="rounded bg-amber-500/90 py-1 text-[10px] font-semibold text-slate-950 transition-colors hover:bg-amber-400 cursor-pointer"
                    >
                      Runway
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectAirport(airport, 'approach')}
                      className="rounded bg-slate-800 py-1 text-[10px] font-medium text-slate-100 transition-colors hover:bg-slate-700 cursor-pointer"
                    >
                      5 NM Final
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectAirport(airport, 'cruise')}
                      className="rounded bg-slate-800 py-1 text-[10px] font-medium text-slate-100 transition-colors hover:bg-slate-700 cursor-pointer"
                    >
                      Cruise
                    </button>
                  </div>
                </div>
              );
            })}
            {filtered.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-400">
                No airports match your filter.
              </div>
            )}
          </div>
        </>
      )}

      {tab === 'forests' && (
        <>
          <div className="mb-3 flex flex-wrap gap-1">
            {FOREST_BIOMES.map((fb) => (
              <button
                key={fb}
                type="button"
                onClick={() => setForestBiome(fb)}
                className={`rounded px-2 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                  forestBiome === fb
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {FOREST_BIOME_SHORT[fb]}
              </button>
            ))}
          </div>
          <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
            {filteredForests.map((forest) => {
              const isCurrent = activeForest?.name === forest.name;
              const airport = getAirportByIcao(forest.nearestIcao);
              return (
                <div
                  key={forest.name}
                  data-forest-name={forest.name}
                  className={`rounded-lg border p-2.5 ${
                    isCurrent
                      ? 'border-emerald-400/80 bg-emerald-500/15'
                      : 'border-slate-700/60 bg-slate-900/70'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-emerald-950/90 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wider text-emerald-300 border border-emerald-700/50">
                        {FOREST_BIOME_SHORT[forest.biomeType]}
                      </span>
                      <span className="font-mono-hud text-[10px] text-amber-400">
                        {forest.nearestIcao}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-xs font-semibold text-white">
                      {forest.name}
                    </div>
                    <div className="truncate text-[10px] text-slate-400">
                      {forest.country} · {forest.areaSqKm.toLocaleString()} km²
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-300">
                      <span className="flex items-center gap-0.5">
                        {forest.treePalette.map((hex, idx) => (
                          <span
                            key={idx}
                            className="inline-block h-2.5 w-2.5 rounded-sm border border-slate-950/80"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </span>
                      <span>
                        {forest.canopyHeightM}m · {Math.round(forest.canopyDensity * 100)}%
                        {forest.riverSystem ? ` · ${forest.riverSystem.name}` : ''}
                      </span>
                    </div>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-1">
                    <button
                      type="button"
                      onClick={() => onSelectAirport(airport, 'runway', forest)}
                      className="rounded bg-emerald-500/90 py-1 text-[10px] font-semibold text-slate-950 transition-colors hover:bg-emerald-400 cursor-pointer"
                    >
                      Runway
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectAirport(airport, 'approach', forest)}
                      className="rounded bg-slate-800 py-1 text-[10px] font-medium text-slate-100 transition-colors hover:bg-slate-700 cursor-pointer"
                    >
                      5 NM Final
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectAirport(airport, 'cruise', forest)}
                      className="rounded bg-slate-800 py-1 text-[10px] font-medium text-slate-100 transition-colors hover:bg-slate-700 cursor-pointer"
                    >
                      Cruise
                    </button>
                  </div>
                </div>
              );
            })}
            {filteredForests.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-400">
                No forests match your filter.
              </div>
            )}
          </div>
        </>
      )}

      {tab === 'israel' && (
        <>
          {/* Compact Israeli Airfields Launch Strip */}
          <div className="mb-2">
            <div className="mb-1 font-mono-hud text-[9px] tracking-widest text-slate-400 uppercase">
              Airfields (5)
            </div>
            <div className="grid grid-cols-5 gap-1">
              {[getAirportByIcao('LLBG'), ...ISRAEL_REGIONAL_AIRPORTS].map((ap) => (
                <button
                  key={ap.icao}
                  type="button"
                  title={`${ap.name} (${ap.city})`}
                  onClick={() => onSelectAirport(ap, 'runway')}
                  className={`rounded border px-1 py-1 text-center font-mono-hud text-[10px] font-bold transition-colors cursor-pointer ${
                    activeAirport.icao === ap.icao
                      ? 'border-sky-400 bg-sky-500/25 text-sky-200'
                      : 'border-slate-700/70 bg-slate-900 text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  {ap.icao}
                </button>
              ))}
            </div>
          </div>

          <div className="mb-2.5 flex flex-wrap gap-1">
            {IL_MICRO_REGIONS.map((mr) => (
              <button
                key={mr}
                type="button"
                onClick={() => setIlRegion(mr)}
                className={`rounded px-2 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                  ilRegion === mr
                    ? 'bg-sky-500 text-slate-950'
                    : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {IL_REGION_SHORT[mr]}
              </button>
            ))}
          </div>

          <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
            {filteredIsrael.map((city) => renderCityCard(city, 'sky'))}
            {filteredIsrael.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-400">
                No Israeli cities match your search.
              </div>
            )}
          </div>
        </>
      )}

      {tab === 'us' && (
        <>
          <div className="mb-2 flex items-center gap-2">
            <label htmlFor="us-state-select" className="text-[11px] text-slate-400 shrink-0">
              State
            </label>
            <select
              id="us-state-select"
              data-testid="us-state-select"
              value={usState}
              onChange={(e) => setUsState(e.target.value)}
              className="flex-1 rounded-md border border-slate-700 bg-slate-950/90 px-2 py-1 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
            >
              <option value="ALL">All 50 States + DC ({allUsCount})</option>
              {US_STATES.map((st) => (
                <option key={st.code} value={st.code}>
                  {st.code} — {st.name}
                </option>
              ))}
            </select>
          </div>

          <div className="mb-2.5 flex items-center justify-between gap-2 rounded-md border border-slate-800 bg-slate-950/75 px-2.5 py-1.5 text-[10px]">
            <span className="text-slate-300">
              {usLoadState === 'live'
                ? `Extended US dataset active (${allUsCount})`
                : usLoadState === 'loading'
                  ? 'Streaming US towns dataset...'
                  : usLoadState === 'offline_core'
                    ? 'Offline — using core 50-state cities'
                    : 'Core dataset loaded (50 states + DC)'}
            </span>
            {usLoadState !== 'live' && (
              <button
                type="button"
                onClick={handleLoadExtendedUs}
                disabled={usLoadState === 'loading'}
                className="flex items-center gap-1 rounded bg-slate-800 px-2 py-0.5 font-medium text-amber-300 transition-colors hover:bg-slate-700 cursor-pointer disabled:opacity-50"
              >
                <Download className="h-2.5 w-2.5" aria-hidden="true" />
                Load More
              </button>
            )}
          </div>

          <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
            {filteredUs.map((city) => renderCityCard(city, 'amber'))}
            {filteredUs.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-400">
                No US cities match your filter.
              </div>
            )}
          </div>
        </>
      )}

      {tab === 'europe' && (
        <>
          {/* Iconic Scenic European Airfields Quick Strip */}
          <div className="mb-2">
            <div className="mb-1 font-mono-hud text-[9px] tracking-widest text-slate-400 uppercase">
              Scenic Hubs
            </div>
            <div className="grid grid-cols-6 gap-1">
              {['LOWI', 'LPMA', 'BIKF', 'LFMN', 'LKPR', 'LGSR'].map((code) => {
                const ap = EUROPE_REGIONAL_AIRPORTS.find((a) => a.icao === code);
                if (!ap) return null;
                return (
                  <button
                    key={ap.icao}
                    type="button"
                    title={`${ap.name} (${ap.city})`}
                    onClick={() => onSelectAirport(ap, 'runway')}
                    className={`rounded border px-1 py-1 text-center font-mono-hud text-[9.5px] font-bold transition-colors cursor-pointer ${
                      activeAirport.icao === ap.icao
                        ? 'border-violet-400 bg-violet-500/25 text-violet-200'
                        : 'border-slate-700/70 bg-slate-900 text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    {ap.icao}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mb-2 flex items-center gap-2">
            <label htmlFor="eu-country-select" className="text-[11px] text-slate-400 shrink-0">
              Country
            </label>
            <select
              id="eu-country-select"
              data-testid="eu-country-select"
              value={euCountry}
              onChange={(e) => setEuCountry(e.target.value)}
              className="flex-1 rounded-md border border-slate-700 bg-slate-950/90 px-2 py-1 text-xs text-slate-100 focus:border-violet-400 focus:outline-none"
            >
              <option value="ALL">All 44+ European Countries ({allEuCount})</option>
              {EUROPE_COUNTRIES.slice()
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
            </select>
          </div>

          <div className="mb-2 flex flex-wrap gap-1">
            {EU_SUB_REGIONS.map((sr) => (
              <button
                key={sr}
                type="button"
                onClick={() => setEuRegion(sr)}
                className={`rounded px-2 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                  euRegion === sr
                    ? 'bg-violet-400 text-slate-950'
                    : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {EU_REGION_SHORT[sr]}
              </button>
            ))}
          </div>

          <div className="mb-2 flex items-center justify-between gap-2 rounded-md border border-slate-800 bg-slate-950/75 px-2.5 py-1.5 text-[10px]">
            <span className="text-slate-300">
              {euLoadState === 'live'
                ? `Extended Europe dataset active (${allEuCount})`
                : euLoadState === 'loading'
                  ? 'Streaming European towns dataset...'
                  : euLoadState === 'offline_core'
                    ? 'Offline — using core 44+ countries'
                    : 'Core dataset loaded (44+ countries)'}
            </span>
            {euLoadState !== 'live' && (
              <button
                type="button"
                onClick={handleLoadExtendedEu}
                disabled={euLoadState === 'loading'}
                className="flex items-center gap-1 rounded bg-slate-800 px-2 py-0.5 font-medium text-violet-300 transition-colors hover:bg-slate-700 cursor-pointer disabled:opacity-50"
              >
                <Download className="h-2.5 w-2.5" aria-hidden="true" />
                Load More
              </button>
            )}
          </div>

          <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
            {filteredEurope.map((city) => renderCityCard(city, 'violet'))}
            {filteredEurope.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-400">
                No European cities match your filter.
              </div>
            )}
          </div>
        </>
      )}
    </aside>
  );
}
