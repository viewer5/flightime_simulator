/**
 * Lightweight 2D spatial grid index for fast 25 km LOD radius streaming across
 * Israel (~79 cities) and the United States (core + optional streamed 19k+ towns).
 * Zero Three.js dependencies.
 */

import { greatCircleDistanceNm } from './airportsMath';
import type { RegionalCityRecord, RegionalCountry } from '../data/regionalCitiesTypes';
import { EUROPE_CITIES_CORE } from '../data/europeCities';
import { ISRAEL_CITIES } from '../data/israelCities';
import { US_CITIES_CORE } from '../data/usCitiesCore';

const CELL_DEG = 0.25; // ~27 km lat cell height

function cellKey(cx: number, cy: number): string {
  return `${cx}:${cy}`;
}

export class SpatialCityIndex {
  private buckets = new Map<string, RegionalCityRecord[]>();
  private byId = new Map<string, RegionalCityRecord>();
  private byCountry = new Map<RegionalCountry, RegionalCityRecord[]>();
  private byState = new Map<string, RegionalCityRecord[]>();
  private versionCounter = 0;

  constructor(initial: RegionalCityRecord[] = []) {
    if (initial.length > 0) this.addCities(initial);
  }

  get version(): number {
    return this.versionCounter;
  }

  getCount(): number {
    return this.byId.size;
  }

  addCities(cities: RegionalCityRecord[]): number {
    let added = 0;
    for (let i = 0; i < cities.length; i++) {
      const c = cities[i];
      if (this.byId.has(c.id)) continue;
      this.byId.set(c.id, c);

      const cx = Math.floor(c.lon / CELL_DEG);
      const cy = Math.floor(c.lat / CELL_DEG);
      const key = cellKey(cx, cy);
      let bucket = this.buckets.get(key);
      if (!bucket) {
        bucket = [];
        this.buckets.set(key, bucket);
      }
      bucket.push(c);

      let countryList = this.byCountry.get(c.country);
      if (!countryList) {
        countryList = [];
        this.byCountry.set(c.country, countryList);
      }
      countryList.push(c);

      if (c.state) {
        const subKey = `${c.country}:${c.state.toUpperCase()}`;
        let stateList = this.byState.get(subKey);
        if (!stateList) {
          stateList = [];
          this.byState.set(subKey, stateList);
        }
        stateList.push(c);
      }

      added++;
    }
    if (added > 0) this.versionCounter++;
    return added;
  }

  getByCountry(country: RegionalCountry): RegionalCityRecord[] {
    return this.byCountry.get(country) ?? [];
  }

  getByState(stateCode: string, country: RegionalCountry = 'US'): RegionalCityRecord[] {
    return this.byState.get(`${country}:${stateCode.toUpperCase()}`) ?? [];
  }

  queryRadiusKm(lat: number, lon: number, radiusKm: number): RegionalCityRecord[] {
    const latPad = radiusKm / 110.574;
    const cosLat = Math.max(0.15, Math.cos((lat * Math.PI) / 180));
    const lonPad = radiusKm / (111.32 * cosLat);

    const minY = Math.floor((lat - latPad) / CELL_DEG);
    const maxY = Math.floor((lat + latPad) / CELL_DEG);
    const minX = Math.floor((lon - lonPad) / CELL_DEG);
    const maxX = Math.floor((lon + lonPad) / CELL_DEG);

    const out: RegionalCityRecord[] = [];
    for (let cy = minY; cy <= maxY; cy++) {
      for (let cx = minX; cx <= maxX; cx++) {
        const bucket = this.buckets.get(cellKey(cx, cy));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const c = bucket[i];
          const d = greatCircleDistanceNm({ lat, lon }, c) * 1.852;
          if (d <= radiusKm) {
            out.push(c);
          }
        }
      }
    }

    out.sort((a, b) => b.population - a.population);
    return out;
  }

  search(query: string, country?: RegionalCountry, stateCode?: string, limit = 80): RegionalCityRecord[] {
    const q = query.trim().toLowerCase();
    let pool: RegionalCityRecord[];
    if (stateCode && (country === 'US' || country === 'EU')) {
      pool = this.getByState(stateCode, country);
    } else if (country) {
      pool = this.getByCountry(country);
    } else {
      pool = Array.from(this.byId.values());
    }

    if (!q) {
      return pool.slice().sort((a, b) => b.population - a.population).slice(0, limit);
    }

    const matches: RegionalCityRecord[] = [];
    for (let i = 0; i < pool.length; i++) {
      const c = pool[i];
      if (
        c.name.toLowerCase().includes(q) ||
        c.regionLabel.toLowerCase().includes(q) ||
        (c.state && c.state.toLowerCase() === q) ||
        c.nearestIcao.toLowerCase().includes(q)
      ) {
        matches.push(c);
      }
    }
    matches.sort((a, b) => {
      const aStarts = a.name.toLowerCase().startsWith(q) ? 1 : 0;
      const bStarts = b.name.toLowerCase().startsWith(q) ? 1 : 0;
      if (aStarts !== bStarts) return bStarts - aStarts;
      return b.population - a.population;
    });
    return matches.slice(0, limit);
  }
}

/** Shared singleton index pre-seeded with Israel (~79), US core (~185), and Europe core (44+ countries) */
export const regionalCityIndex = new SpatialCityIndex([
  ...ISRAEL_CITIES,
  ...US_CITIES_CORE,
  ...EUROPE_CITIES_CORE,
]);
