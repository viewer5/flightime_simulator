export type AirportBiome =
  | 'coastal'
  | 'desert'
  | 'temperate'
  | 'tropical'
  | 'alpine'
  | 'urban'
  | 'island';

export type AirportRegion =
  | 'North America'
  | 'Europe'
  | 'Asia-Pacific'
  | 'Middle East'
  | 'Latin America'
  | 'Africa'
  | 'Oceania';

export interface AirportRecord {
  icao: string;
  iata: string;
  name: string;
  city: string;
  country: string;
  region: AirportRegion;
  lat: number;
  lon: number;
  elevationFt: number;
  runwayCount: number;
  primaryRunwayHeading: number;
  runwayLengthM: number;
  biome: AirportBiome;
}

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const EARTH_RADIUS_NM = 3440.065;

/** Haversine great-circle distance between two airports in nautical miles */
export function greatCircleDistanceNm(
  a: Pick<AirportRecord, 'lat' | 'lon'>,
  b: Pick<AirportRecord, 'lat' | 'lon'>,
): number {
  const lat1 = a.lat * DEG_TO_RAD;
  const lat2 = b.lat * DEG_TO_RAD;
  const dLat = (b.lat - a.lat) * DEG_TO_RAD;
  const dLon = (b.lon - a.lon) * DEG_TO_RAD;

  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
  return EARTH_RADIUS_NM * c;
}

/** Initial great-circle bearing from airport a to airport b (0..360 deg) */
export function greatCircleBearingDeg(
  a: Pick<AirportRecord, 'lat' | 'lon'>,
  b: Pick<AirportRecord, 'lat' | 'lon'>,
): number {
  const lat1 = a.lat * DEG_TO_RAD;
  const lat2 = b.lat * DEG_TO_RAD;
  const dLon = (b.lon - a.lon) * DEG_TO_RAD;

  const y = Math.sin(dLon) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return (Math.atan2(y, x) * RAD_TO_DEG + 360) % 360;
}

/**
 * Sample intermediate points along the true spherical great-circle path
 * (returning [lon, lat] pairs in degrees). Splits automatically at antimeridian
 * for crisp SVG polyline rendering on an equirectangular map.
 */
export function sampleGreatCircleSegments(
  a: Pick<AirportRecord, 'lat' | 'lon'>,
  b: Pick<AirportRecord, 'lat' | 'lon'>,
  steps = 48,
): Array<Array<[number, number]>> {
  const lat1 = a.lat * DEG_TO_RAD;
  const lon1 = a.lon * DEG_TO_RAD;
  const lat2 = b.lat * DEG_TO_RAD;
  const lon2 = b.lon * DEG_TO_RAD;

  const x1 = Math.cos(lat1) * Math.cos(lon1);
  const y1 = Math.cos(lat1) * Math.sin(lon1);
  const z1 = Math.sin(lat1);

  const x2 = Math.cos(lat2) * Math.cos(lon2);
  const y2 = Math.cos(lat2) * Math.sin(lon2);
  const z2 = Math.sin(lat2);

  const dot = Math.max(-1, Math.min(1, x1 * x2 + y1 * y2 + z1 * z2));
  const omega = Math.acos(dot);

  const segments: Array<Array<[number, number]>> = [[]];
  if (omega < 0.0001) {
    segments[0].push([a.lon, a.lat], [b.lon, b.lat]);
    return segments;
  }

  const sinO = Math.sin(omega);
  let prevLon = a.lon;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const w1 = Math.sin((1 - t) * omega) / sinO;
    const w2 = Math.sin(t * omega) / sinO;
    const x = w1 * x1 + w2 * x2;
    const y = w1 * y1 + w2 * y2;
    const z = w1 * z1 + w2 * z2;
    const lat = Math.atan2(z, Math.hypot(x, y)) * RAD_TO_DEG;
    const lon = Math.atan2(y, x) * RAD_TO_DEG;

    if (i > 0 && Math.abs(lon - prevLon) > 180) {
      segments.push([]);
    }
    segments[segments.length - 1].push([lon, lat]);
    prevLon = lon;
  }
  return segments;
}

/** Deterministic integer seed derived from airport coordinates and ICAO */
export function computeAirportSeed(airport: Pick<AirportRecord, 'icao' | 'lat' | 'lon'>): number {
  let h = 2166136261;
  for (let i = 0; i < airport.icao.length; i++) {
    h ^= airport.icao.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= Math.round(airport.lat * 100);
  h = Math.imul(h, 16777619);
  h ^= Math.round(airport.lon * 100);
  return Math.abs(h >>> 0);
}

/** Format runway threshold designator string (e.g. 270 -> "27", 90 -> "09", 360 -> "36") */
export function runwayDesignator(headingDeg: number): string {
  const rounded = Math.round(((headingDeg % 360) + 360) % 360 / 10);
  const val = rounded === 0 ? 36 : rounded;
  return String(val).padStart(2, '0');
}

/** Project lon/lat onto equirectangular SVG map box */
export function projectEquirectangular(
  lon: number,
  lat: number,
  width: number,
  height: number,
): [number, number] {
  const x = ((lon + 180) / 360) * width;
  const y = ((90 - lat) / 180) * height;
  return [x, y];
}
