/**
 * Optional Tier-2 async loader that fetches a public US cities JSON dataset into
 * the SpatialCityIndex on demand, with graceful offline fallback to US_CITIES_CORE.
 */

import { ALL_AIRPORTS } from '../data/airports';
import type { RegionalCityRecord } from '../data/regionalCitiesTypes';
import { getUsRegionPalette, getUsStateMeta, US_CITIES_CORE } from '../data/usCitiesCore';
import { greatCircleDistanceNm } from '../sim/airportsMath';
import { regionalCityIndex } from '../sim/citySpatialIndex';

export interface UsExtendedLoadResult {
  addedCount: number;
  totalUsCount: number;
  status: 'live' | 'offline_core';
}

interface RawExternalUsCity {
  city: string;
  state: string;
  latitude: number;
  longitude: number;
  population?: string | number;
}

const US_NAME_TO_CODE: Record<string, string> = {
  alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA',
  colorado: 'CO', connecticut: 'CT', delaware: 'DE', 'district of columbia': 'DC',
  florida: 'FL', georgia: 'GA', hawaii: 'HI', idaho: 'ID', illinois: 'IL',
  indiana: 'IN', iowa: 'IA', kansas: 'KS', kentucky: 'KY', louisiana: 'LA',
  maine: 'ME', maryland: 'MD', massachusetts: 'MA', michigan: 'MI', minnesota: 'MN',
  mississippi: 'MS', missouri: 'MO', montana: 'MT', nebraska: 'NE', nevada: 'NV',
  'new hampshire': 'NH', 'new jersey': 'NJ', 'new mexico': 'NM', 'new york': 'NY',
  'north carolina': 'NC', 'north dakota': 'ND', ohio: 'OH', oklahoma: 'OK',
  oregon: 'OR', pennsylvania: 'PA', 'rhode island': 'RI', 'south carolina': 'SC',
  'south dakota': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT', vermont: 'VT',
  virginia: 'VA', washington: 'WA', 'west virginia': 'WV', wisconsin: 'WI', wyoming: 'WY',
};

const US_AIRPORTS_CACHE = ALL_AIRPORTS.filter((a) => a.country === 'USA');

function nearestUsIcaoFast(lat: number, lon: number): string {
  let best = 'KORD';
  let bestD = Infinity;
  for (let i = 0; i < US_AIRPORTS_CACHE.length; i++) {
    const a = US_AIRPORTS_CACHE[i];
    const d = greatCircleDistanceNm({ lat, lon }, a);
    if (d < bestD) {
      bestD = d;
      best = a.icao;
    }
  }
  return best;
}

const PUBLIC_US_CITIES_URL =
  'https://gist.githubusercontent.com/Miserlou/c5cd8364bf9b2420bb29/raw/2bf258763cdddd704f8ffd3ea9a3e81d25e2c6f6/cities.json';

let cachedLoadPromise: Promise<UsExtendedLoadResult> | null = null;
let loadedStatus: 'idle' | 'live' | 'offline_core' = 'idle';

export function getUsExtendedLoadStatus(): 'idle' | 'live' | 'offline_core' {
  return loadedStatus;
}

export async function loadAllUsCitiesExtended(timeoutMs = 7000): Promise<UsExtendedLoadResult> {
  if (loadedStatus === 'live') {
    return {
      addedCount: 0,
      totalUsCount: regionalCityIndex.getByCountry('US').length,
      status: 'live',
    };
  }
  if (cachedLoadPromise) return cachedLoadPromise;

  cachedLoadPromise = (async (): Promise<UsExtendedLoadResult> => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetch(PUBLIC_US_CITIES_URL, { signal: controller.signal });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const rows = (await resp.json()) as RawExternalUsCity[];
      if (!Array.isArray(rows) || rows.length === 0) {
        throw new Error('Empty dataset');
      }

      const existingKeys = new Set(
        US_CITIES_CORE.map((c) => `${c.state}:${c.name.toLowerCase()}`),
      );
      const batch: RegionalCityRecord[] = [];
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        if (!row?.city || !row?.state || !Number.isFinite(row.latitude) || !Number.isFinite(row.longitude)) {
          continue;
        }
        const stCode = US_NAME_TO_CODE[row.state.toLowerCase()] ?? row.state.toUpperCase();
        const dedupKey = `${stCode}:${row.city.toLowerCase()}`;
        if (existingKeys.has(dedupKey)) continue;
        existingKeys.add(dedupKey);

        const meta = getUsStateMeta(stCode);
        const pop = Math.max(1000, Number(row.population) || 12000);
        const region = meta?.region ?? 'midwest';

        batch.push({
          id: `US-${stCode}-${row.city.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
          name: row.city,
          country: 'US',
          state: stCode,
          microRegion: region,
          regionLabel: meta ? `${meta.name} (${stCode})` : stCode,
          lat: Number(row.latitude),
          lon: Number(row.longitude),
          population: pop,
          elevationFt: region === 'mountain_southwest' ? 3200 : 350,
          nearestIcao: nearestUsIcaoFast(Number(row.latitude), Number(row.longitude)),
          architecturalPalette: getUsRegionPalette(region),
          isSmallTown: pop < 25000,
        });
      }

      const addedCount = regionalCityIndex.addCities(batch);
      loadedStatus = 'live';
      return {
        addedCount,
        totalUsCount: regionalCityIndex.getByCountry('US').length,
        status: 'live',
      };
    } catch {
      loadedStatus = 'offline_core';
      return {
        addedCount: 0,
        totalUsCount: regionalCityIndex.getByCountry('US').length,
        status: 'offline_core',
      };
    } finally {
      window.clearTimeout(timer);
      if (loadedStatus === 'offline_core') {
        cachedLoadPromise = null;
      }
    }
  })();

  return cachedLoadPromise;
}
