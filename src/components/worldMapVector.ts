import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import worldAtlas50 from 'world-atlas/countries-50m.json';

export type MapView = 'global' | 'europe' | 'israel' | 'us';

export const MAP_W = 1000;
export const MAP_H = 520;

interface Bounds {
  minLon: number;
  maxLon: number;
  minLat: number;
  maxLat: number;
}

const VIEW_BOUNDS: Record<MapView, Bounds> = {
  global: { minLon: -180, maxLon: 180, minLat: -62, maxLat: 83 },
  europe: { minLon: -25, maxLon: 44, minLat: 33.5, maxLat: 71.5 },
  israel: { minLon: 33.7, maxLon: 36.4, minLat: 29.3, maxLat: 33.5 },
  us: { minLon: -127, maxLon: -65, minLat: 23.5, maxLat: 50.5 },
};

function mercatorY(latDeg: number): number {
  const clamped = Math.max(-83, Math.min(83, latDeg));
  const rad = (clamped * Math.PI) / 180;
  return Math.log(Math.tan(Math.PI / 4 + rad / 2));
}

function invMercatorY(my: number): number {
  return ((2 * Math.atan(Math.exp(my)) - Math.PI / 2) * 180) / Math.PI;
}

/**
 * Aspect-preserving projection:
 * - Global uses true Natural Earth-style clamped equirectangular (with realistic polar framing)
 * - Regional views (Europe, Israel, US) use conformal Web Mercator centered inside MAP_W×MAP_H
 */
export function getMapProjection(view: MapView): {
  project: (lon: number, lat: number) => [number, number];
  inverse: (x: number, y: number) => { lat: number; lon: number };
} {
  if (view === 'global') {
    const b = VIEW_BOUNDS.global;
    return {
      project: (lon: number, lat: number): [number, number] => {
        const clampedLat = Math.max(b.minLat, Math.min(b.maxLat, lat));
        const x = ((lon - b.minLon) / (b.maxLon - b.minLon)) * MAP_W;
        const y = ((b.maxLat - clampedLat) / (b.maxLat - b.minLat)) * MAP_H;
        return [x, y];
      },
      inverse: (x: number, y: number) => ({
        lon: b.minLon + (x / MAP_W) * (b.maxLon - b.minLon),
        lat: b.maxLat - (y / MAP_H) * (b.maxLat - b.minLat),
      }),
    };
  }

  const b = VIEW_BOUNDS[view];
  const minMy = mercatorY(b.minLat);
  const maxMy = mercatorY(b.maxLat);
  const lonSpanRad = ((b.maxLon - b.minLon) * Math.PI) / 180;
  const mySpan = maxMy - minMy;

  // Preserve exact conformal scale inside the viewport with centered letterbox padding
  const scaleX = MAP_W / lonSpanRad;
  const scaleY = MAP_H / mySpan;
  const scale = Math.min(scaleX, scaleY);
  const drawW = lonSpanRad * scale;
  const drawH = mySpan * scale;
  const padX = (MAP_W - drawW) * 0.5;
  const padY = (MAP_H - drawH) * 0.5;

  return {
    project: (lon: number, lat: number): [number, number] => {
      const x = padX + (((lon - b.minLon) * Math.PI) / 180) * scale;
      const y = padY + (maxMy - mercatorY(lat)) * scale;
      return [x, y];
    },
    inverse: (x: number, y: number) => ({
      lon: b.minLon + (((x - padX) / scale) * 180) / Math.PI,
      lat: invMercatorY(maxMy - (y - padY) / scale),
    }),
  };
}

interface DecodedCountry {
  id: string;
  rings: [number, number][][];
  bbox: [number, number, number, number]; // minLon, minLat, maxLon, maxLat
}

let cachedCountries: DecodedCountry[] | null = null;

function decodeCountries(): DecodedCountry[] {
  if (cachedCountries) return cachedCountries;
  const topo = worldAtlas50 as unknown as Topology;
  const col = topo.objects.countries as unknown as GeometryCollection;
  const fc = feature(topo, col);
  const out: DecodedCountry[] = [];

  for (const f of fc.features) {
    const geom = f.geometry;
    if (!geom) continue;
    const rings: [number, number][][] = [];
    let minLon = Infinity;
    let minLat = Infinity;
    let maxLon = -Infinity;
    let maxLat = -Infinity;

    const pushRing = (coords: number[][]) => {
      if (coords.length < 3) return;
      const ring: [number, number][] = [];
      for (let i = 0; i < coords.length; i++) {
        const lon = coords[i][0];
        const lat = coords[i][1];
        if (lon < minLon) minLon = lon;
        if (lon > maxLon) maxLon = lon;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
        ring.push([lon, lat]);
      }
      rings.push(ring);
    };

    if (geom.type === 'Polygon') {
      for (const r of geom.coordinates) pushRing(r);
    } else if (geom.type === 'MultiPolygon') {
      for (const poly of geom.coordinates) {
        for (const r of poly) pushRing(r);
      }
    }
    if (rings.length > 0) {
      out.push({ id: String(f.id ?? ''), rings, bbox: [minLon, minLat, maxLon, maxLat] });
    }
  }
  cachedCountries = out;
  return out;
}

const pathCache = new Map<MapView, { id: string; d: string; isFocus: boolean }[]>();

export function getCountryPathsForView(view: MapView): { id: string; d: string; isFocus: boolean }[] {
  const existing = pathCache.get(view);
  if (existing) return existing;

  const countries = decodeCountries();
  const { project } = getMapProjection(view);
  const b = VIEW_BOUNDS[view];
  const padLon = view === 'global' ? 0 : (b.maxLon - b.minLon) * 0.45;
  const padLat = view === 'global' ? 0 : (b.maxLat - b.minLat) * 0.45;
  const step = view === 'global' ? 1 : 1;

  const result: { id: string; d: string; isFocus: boolean }[] = [];
  for (const c of countries) {
    // Skip Antarctica on global view for cleaner flight map framing
    if (view === 'global' && c.id === '010') continue;
    // Fast bbox culling on regional views
    if (view !== 'global') {
      if (
        c.bbox[2] < b.minLon - padLon ||
        c.bbox[0] > b.maxLon + padLon ||
        c.bbox[3] < b.minLat - padLat ||
        c.bbox[1] > b.maxLat + padLat
      ) {
        continue;
      }
    }

    const parts: string[] = [];
    for (const ring of c.rings) {
      if (ring.length < 3) continue;
      let prevLon = ring[0][0];
      let [x0, y0] = project(prevLon, ring[0][1]);
      parts.push(`M${x0.toFixed(1)},${y0.toFixed(1)}`);
      let lastX = x0;
      let lastY = y0;
      let drewAny = false;
      for (let i = step; i < ring.length; i += step) {
        const lon = ring[i][0];
        const lat = ring[i][1];
        const [x, y] = project(lon, lat);
        // Break antimeridian wrap lines across the globe
        if (Math.abs(lon - prevLon) > 180) {
          parts.push(`M${x.toFixed(1)},${y.toFixed(1)}`);
        } else if (Math.abs(x - lastX) + Math.abs(y - lastY) >= (view === 'global' ? 0.45 : 0.3)) {
          parts.push(`L${x.toFixed(1)},${y.toFixed(1)}`);
          lastX = x;
          lastY = y;
          drewAny = true;
        }
        prevLon = lon;
      }
      if (drewAny) parts.push('Z');
    }

    if (parts.length > 0) {
      const isFocus =
        (view === 'israel' && c.id === '376') ||
        (view === 'us' && c.id === '840');
      result.push({ id: c.id, d: parts.join(' '), isFocus });
    }
  }

  pathCache.set(view, result);
  return result;
}
