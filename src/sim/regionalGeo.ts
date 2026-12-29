/**
 * Pure geographic projection, Israeli micro-biome classification, and synthetic
 * city blueprint generation for arbitrary Israeli and US cities (including small towns).
 * Zero Three.js dependencies so both the 3D engine and node:test suites share it.
 */

import type { CityBlueprint, CityLayoutType } from '../data/cities50';
import { getEuropeCityBlueprint, getEuropeCountryMeta } from '../data/europeCities';
import { getIsraelCityBlueprint } from '../data/israelCities';
import type { EuropeSubRegion, RegionalCityRecord } from '../data/regionalCitiesTypes';
import type { AirportBiome, AirportRecord } from './airportsMath';

export type IsraelMicroBiome =
  | 'coastal_plain'
  | 'mount_carmel'
  | 'judean_hills'
  | 'galilee_kinneret'
  | 'negev_makhtesh'
  | 'dead_sea'
  | 'eilat_red_sea';

export type RegionalTheme =
  | 'default'
  | 'il_coastal'
  | 'il_carmel'
  | 'il_judean'
  | 'il_galilee'
  | 'il_negev'
  | 'il_dead_sea'
  | 'il_eilat'
  | 'eu_atlantic'
  | 'eu_med'
  | 'eu_alpine'
  | 'eu_nordic'
  | 'eu_eastern';

const METERS_PER_DEG_LAT = 111132;

/** Convert target (lat, lon) to local world (x, z) meters relative to origin (+X East, -Z North) */
export function projectCityToWorldXZ(
  originLat: number,
  originLon: number,
  targetLat: number,
  targetLon: number,
): { x: number; z: number } {
  const cosLat = Math.max(0.15, Math.cos((originLat * Math.PI) / 180));
  const x = (targetLon - originLon) * 111320 * cosLat;
  const z = -(targetLat - originLat) * METERS_PER_DEG_LAT;
  return { x, z };
}

/** Inverse conversion from local world (x, z) meters back to live geographic (lat, lon) */
export function worldXZToLatLon(
  originLat: number,
  originLon: number,
  x: number,
  z: number,
): { lat: number; lon: number } {
  const cosLat = Math.max(0.15, Math.cos((originLat * Math.PI) / 180));
  const lat = originLat - z / METERS_PER_DEG_LAT;
  const lon = originLon + x / (111320 * cosLat);
  return { lat, lon };
}

/** Fine-grained micro-geography classification inside Israel */
export function classifyIsraelMicroBiome(lat: number, lon: number): IsraelMicroBiome {
  if (lat < 29.88) return 'eilat_red_sea';
  if (lat >= 30.92 && lat <= 31.82 && lon >= 35.28 && lon <= 35.62) return 'dead_sea';
  if (lat < 31.52) return 'negev_makhtesh';
  if (lat >= 32.68 && lat <= 32.87 && lon >= 34.93 && lon <= 35.12) return 'mount_carmel';
  if (lat >= 32.45 && lon >= 35.12) return 'galilee_kinneret';
  if (lat >= 31.55 && lat <= 32.02 && lon >= 34.96) return 'judean_hills';
  return 'coastal_plain';
}

export function classifyEuropeSubRegion(lat: number, lon: number, code?: string): EuropeSubRegion {
  if (code) {
    const meta = getEuropeCountryMeta(code);
    if (meta) return meta.region;
  }
  if (lat >= 54.8 && (lon < 26 || lon < -12)) return 'northern_nordic';
  if (lat >= 45.2 && lat <= 48.6 && lon >= 5.5 && lon <= 16.5) return 'alpine_central';
  if (lat < 44.5) return 'mediterranean';
  if (lon >= 14.2) return 'eastern_balkan';
  return 'western_atlantic';
}

export function regionalThemeForCoord(lat: number, lon: number, country?: string): RegionalTheme {
  const isIsraelBox =
    country === 'IL' ||
    country === 'Israel' ||
    (lat >= 29.42 && lat <= 33.42 && lon >= 34.2 && lon <= 35.9);
  if (isIsraelBox) {
    const mb = classifyIsraelMicroBiome(lat, lon);
    switch (mb) {
      case 'coastal_plain': return 'il_coastal';
      case 'mount_carmel': return 'il_carmel';
      case 'judean_hills': return 'il_judean';
      case 'galilee_kinneret': return 'il_galilee';
      case 'negev_makhtesh': return 'il_negev';
      case 'dead_sea': return 'il_dead_sea';
      case 'eilat_red_sea': return 'il_eilat';
    }
  }
  const isEuropeBox =
    country === 'EU' ||
    (lat >= 34.0 && lat <= 72.0 && lon >= -25.0 && lon <= 42.0) ||
    (lat >= 32.2 && lat <= 33.4 && lon >= -17.8 && lon <= -16.0); // Madeira
  if (isEuropeBox) {
    const sub = classifyEuropeSubRegion(lat, lon, country && country.length === 2 ? country : undefined);
    switch (sub) {
      case 'western_atlantic': return 'eu_atlantic';
      case 'mediterranean': return 'eu_med';
      case 'alpine_central': return 'eu_alpine';
      case 'northern_nordic': return 'eu_nordic';
      case 'eastern_balkan': return 'eu_eastern';
    }
  }
  return 'default';
}

export function airportBiomeForCity(city: RegionalCityRecord): AirportBiome {
  if (city.country === 'IL') {
    const mb = classifyIsraelMicroBiome(city.lat, city.lon);
    if (mb === 'dead_sea' || mb === 'negev_makhtesh' || mb === 'eilat_red_sea') return 'desert';
    if (mb === 'judean_hills') return 'desert';
    if (mb === 'galilee_kinneret') return 'temperate';
    return 'coastal';
  }
  if (city.country === 'EU') {
    switch (city.microRegion) {
      case 'alpine_central': return 'alpine';
      case 'northern_nordic': return city.lon < -12 || Math.abs(city.lat - 60) < 4 ? 'coastal' : 'alpine';
      case 'mediterranean':
        if (city.state === 'MT' || city.state === 'CY' || city.name === 'Palma' || city.name === 'Santorini' || city.name === 'Funchal') return 'island';
        return 'coastal';
      case 'western_atlantic':
        return city.name === 'London' || city.name === 'Paris' || city.name === 'Brussels' ? 'urban' : 'temperate';
      default:
        return 'temperate';
    }
  }
  switch (city.microRegion) {
    case 'mountain_southwest': return 'desert';
    case 'alaska': return 'alpine';
    case 'hawaii': return 'island';
    case 'southeast_gulf': return 'tropical';
    case 'pacific_coastal': return 'coastal';
    case 'northeast': return 'urban';
    case 'midwest':
    default:
      return 'temperate';
  }
}

/** Synthesize a temporary AirportRecord origin centered on a city for 3,000 ft direct overflight */
export function buildOverflightOrigin(city: RegionalCityRecord): AirportRecord {
  const biome = airportBiomeForCity(city);
  const labelSuffix = city.country === 'EU'
    ? `, ${city.regionLabel}`
    : city.state
      ? `, ${city.state}`
      : city.country === 'IL'
        ? ', Israel'
        : '';
  return {
    icao: `OVF_${city.id.replace(/[^A-Z0-9]/gi, '').slice(0, 8).toUpperCase()}`,
    iata: city.state ?? (city.country === 'IL' ? 'ISR' : 'CTY'),
    name: `${city.name}${labelSuffix} Overflight`,
    city: city.name,
    country: city.country === 'IL' ? 'Israel' : city.country === 'EU' ? city.regionLabel : 'USA',
    region: city.country === 'IL' ? 'Middle East' : city.country === 'EU' ? 'Europe' : 'North America',
    lat: city.lat,
    lon: city.lon,
    elevationFt: city.elevationFt,
    runwayCount: 1,
    primaryRunwayHeading: city.country === 'IL' && city.microRegion === 'coastal_plain' ? 10 : 360,
    runwayLengthM: 1800,
    biome,
  };
}

/**
 * Generates a population- and region-appropriate CityBlueprint for any Israeli or US city.
 * Small towns (< 25,000 pop) automatically include a glowing water tower / civic center landmark.
 */
export function synthesizeCityBlueprint(city: RegionalCityRecord): CityBlueprint {
  if (city.country === 'IL') {
    const hero = getIsraelCityBlueprint(city.name);
    if (hero) {
      return {
        ...hero,
        offsetFromRunwayKm: { x: 0, z: 0 },
      };
    }
  }
  if (city.country === 'EU') {
    const heroEu = getEuropeCityBlueprint(city.name);
    if (heroEu) {
      return {
        ...heroEu,
        offsetFromRunwayKm: { x: 0, z: 0 },
      };
    }
  }

  const pop = city.population;
  const isSmall = city.isSmallTown || pop < 25000;
  const isMid = !isSmall && pop < 150000;
  const isCoast =
    city.microRegion === 'coastal_plain' ||
    city.microRegion === 'eilat_red_sea' ||
    city.microRegion === 'dead_sea_rift' ||
    city.microRegion === 'pacific_coastal' ||
    city.microRegion === 'hawaii' ||
    (city.country === 'EU' && city.microRegion === 'mediterranean' && city.elevationFt < 180);

  const layoutType: CityLayoutType = isCoast
    ? 'coastal_bay'
    : city.country === 'EU' || (city.country === 'IL' && city.microRegion === 'judean_hills')
      ? 'radial_european'
      : isSmall
        ? 'sprawling_basin'
        : 'grid_manhattan';

  const skylineDensity = isSmall ? 0.34 : isMid ? 0.56 : Math.min(0.92, 0.65 + Math.log10(pop / 100000) * 0.14);
  const maxBuildingHeightM = isSmall
    ? 34
    : isMid
      ? Math.round(62 + (pop / 150000) * 48)
      : Math.round(Math.min(275, 110 + Math.log10(pop / 100000) * 90));

  const landmarks = isSmall
    ? [
        {
          id: `${city.id}_civic`,
          name: city.country === 'EU' ? `${city.name} Church Spire` : `${city.name} Civic Water Tower`,
          kind: city.country === 'EU' ? ('eu_church_spire' as const) : ('water_tower_civic' as const),
          relX: 0,
          relZ: 0,
          heightM: city.country === 'EU' ? 44 : 42,
        },
      ]
    : city.country === 'EU'
      ? [
          {
            id: `${city.id}_spire`,
            name: `${city.name} Historic Spire`,
            kind: 'eu_church_spire' as const,
            relX: 0,
            relZ: 0,
            heightM: Math.min(82, Math.max(48, Math.round(maxBuildingHeightM * 0.65))),
          },
        ]
    : city.country === 'IL' && city.microRegion === 'dead_sea_rift'
      ? [
          {
            id: `${city.id}_resort`,
            name: `${city.name} Promenade`,
            kind: 'resort_hotels' as const,
            relX: 90,
            relZ: -30,
            heightM: 58,
          },
        ]
      : city.country === 'IL' && city.microRegion === 'judean_hills'
        ? [
            {
              id: `${city.id}_citadel`,
              name: `${city.name} Stone Quarter`,
              kind: 'domed_citadel' as const,
              relX: 0,
              relZ: 0,
              heightM: 48,
            },
          ]
        : [
            {
              id: `${city.id}_core`,
              name: `${city.name} Civic Tower`,
              kind: pop > 450000 ? ('stepped_supertall' as const) : ('water_tower_civic' as const),
              relX: 0,
              relZ: 0,
              heightM: Math.min(210, Math.max(46, Math.round(maxBuildingHeightM * 0.85))),
            },
          ];

  return {
    city: city.name,
    country: city.country === 'IL' ? 'Israel' : city.country === 'EU' ? city.regionLabel : 'USA',
    nearestIcao: city.nearestIcao,
    centerLatLon: [city.lat, city.lon],
    offsetFromRunwayKm: { x: 0, z: 0 },
    layoutType,
    waterfront: isCoast
      ? { kind: 'coast', angleDeg: 8, widthM: 320, curveAmpM: 90, curveFreq: 0.001, offsetM: -640 }
      : { kind: 'none', angleDeg: 0, widthM: 0, curveAmpM: 0, curveFreq: 0, offsetM: 0 },
    skylineDensity,
    maxBuildingHeightM,
    architecturalPalette: city.architecturalPalette,
    landmarks,
  };
}
