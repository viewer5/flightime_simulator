/**
 * Optional Tier-2 async loader that fetches an open European cities JSON dataset into
 * the SpatialCityIndex on demand, with graceful offline fallback to EUROPE_CITIES_CORE.
 */

import { ALL_AIRPORTS } from '../data/airports';
import {
  EUROPE_CITIES_CORE,
  getEuropeCountryMeta,
  getEuropeRegionPalette,
} from '../data/europeCities';
import type { RegionalCityRecord } from '../data/regionalCitiesTypes';
import { greatCircleDistanceNm } from '../sim/airportsMath';
import { regionalCityIndex } from '../sim/citySpatialIndex';

export interface EuropeExtendedLoadResult {
  addedCount: number;
  totalEuCount: number;
  status: 'live' | 'offline_core';
}

interface RawGeoNamesCity {
  name: string;
  country: string; // 2-letter ISO code ('GB' mapped to 'UK')
  lat: string | number;
  lng: string | number;
  population?: string | number;
}

const EU_COUNTRY_SET = new Set([
  'AL', 'AD', 'AT', 'BY', 'BE', 'BA', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE',
  'GR', 'HU', 'IS', 'IE', 'IT', 'XK', 'LV', 'LI', 'LT', 'LU', 'MT', 'MD', 'MC', 'ME', 'NL',
  'MK', 'NO', 'PL', 'PT', 'RO', 'RU', 'SM', 'RS', 'SK', 'SI', 'ES', 'SE', 'CH', 'UA', 'GB',
  'UK', 'VA',
]);

const EU_AIRPORTS_CACHE = ALL_AIRPORTS.filter((a) => a.region === 'Europe');

function nearestEuIcaoFast(lat: number, lon: number): string {
  let best = 'EDDF';
  let bestD = Infinity;
  for (let i = 0; i < EU_AIRPORTS_CACHE.length; i++) {
    const a = EU_AIRPORTS_CACHE[i];
    const d = greatCircleDistanceNm({ lat, lon }, a);
    if (d < bestD) {
      bestD = d;
      best = a.icao;
    }
  }
  return best;
}

const PUBLIC_EU_CITIES_URL =
  'https://raw.githubusercontent.com/lutangar/cities.json/master/cities.json';

let cachedPromise: Promise<EuropeExtendedLoadResult> | null = null;
let loadedStatus: 'idle' | 'live' | 'offline_core' = 'idle';

export function getEuropeExtendedLoadStatus(): 'idle' | 'live' | 'offline_core' {
  return loadedStatus;
}

export async function loadAllEuropeCitiesExtended(
  timeoutMs = 8000,
): Promise<EuropeExtendedLoadResult> {
  if (loadedStatus === 'live') {
    return {
      addedCount: 0,
      totalEuCount: regionalCityIndex.getByCountry('EU').length,
      status: 'live',
    };
  }
  if (cachedPromise) return cachedPromise;

  cachedPromise = (async (): Promise<EuropeExtendedLoadResult> => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetch(PUBLIC_EU_CITIES_URL, { signal: controller.signal });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const rows = (await resp.json()) as RawGeoNamesCity[];
      if (!Array.isArray(rows) || rows.length === 0) throw new Error('Empty dataset');

      const existingKeys = new Set(
        EUROPE_CITIES_CORE.map((c) => `${c.state}:${c.name.toLowerCase()}`),
      );
      const batch: RegionalCityRecord[] = [];
      const MAX_IMPORT = 4500; // keep memory & index fast while adding thousands of towns

      for (let i = 0; i < rows.length && batch.length < MAX_IMPORT; i++) {
        const row = rows[i];
        const rawCode = row?.country?.toUpperCase();
        if (!rawCode || !EU_COUNTRY_SET.has(rawCode)) continue;
        const lat = Number(row.lat);
        const lon = Number(row.lng);
        if (!row.name || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
        // Restrict Russia/Turkey entries to European geographic box
        if (rawCode === 'RU' && (lon < 19 || lon > 60 || lat < 42 || lat > 72)) continue;

        const code = rawCode === 'GB' ? 'UK' : rawCode;
        const dedupKey = `${code}:${row.name.toLowerCase()}`;
        if (existingKeys.has(dedupKey)) continue;
        existingKeys.add(dedupKey);

        const meta = getEuropeCountryMeta(code);
        const region = meta?.region ?? 'eastern_balkan';
        const pop = Math.max(1500, Number(row.population) || 14000);

        batch.push({
          id: `EU-${code}-${row.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${i}`,
          name: row.name,
          country: 'EU',
          state: code,
          microRegion: region,
          regionLabel: meta?.name ?? code,
          lat,
          lon,
          population: pop,
          elevationFt: region === 'alpine_central' ? 2100 : 280,
          nearestIcao: nearestEuIcaoFast(lat, lon),
          architecturalPalette: getEuropeRegionPalette(region),
          isSmallTown: pop < 25000,
        });
      }

      const addedCount = regionalCityIndex.addCities(batch);
      loadedStatus = 'live';
      return {
        addedCount,
        totalEuCount: regionalCityIndex.getByCountry('EU').length,
        status: 'live',
      };
    } catch {
      loadedStatus = 'offline_core';
      return {
        addedCount: 0,
        totalEuCount: regionalCityIndex.getByCountry('EU').length,
        status: 'offline_core',
      };
    } finally {
      window.clearTimeout(timer);
      if (loadedStatus === 'offline_core') {
        cachedPromise = null;
      }
    }
  })();

  return cachedPromise;
}
