/**
 * Shared types for the expanded regional city network covering all official Israeli cities,
 * state-indexed United States cities, and all 44+ European countries & microstates
 * (embedded core + optional streamed extended datasets).
 * Zero Three.js or DOM dependencies.
 */

import type { CityPaletteId } from './cities50';

export type RegionalCountry = 'IL' | 'US' | 'EU';

export type IsraelMicroRegion =
  | 'coastal_plain'
  | 'judean_hills'
  | 'galilee_north'
  | 'negev_desert'
  | 'dead_sea_rift'
  | 'eilat_red_sea';

export type UsMacroRegion =
  | 'northeast'
  | 'southeast_gulf'
  | 'midwest'
  | 'mountain_southwest'
  | 'pacific_coastal'
  | 'alaska'
  | 'hawaii';

export type EuropeSubRegion =
  | 'western_atlantic'
  | 'mediterranean'
  | 'alpine_central'
  | 'northern_nordic'
  | 'eastern_balkan';

export interface RegionalCityRecord {
  id: string;
  name: string;
  country: RegionalCountry;
  /** 2-letter US state code ('CA', 'NY'), European country code ('FR', 'DE', 'UK'), or undefined for Israel */
  state?: string;
  /** Israeli micro-region, US macro-region, or European sub-region */
  microRegion: IsraelMicroRegion | UsMacroRegion | EuropeSubRegion;
  /** Human-readable district/region/country label */
  regionLabel: string;
  lat: number;
  lon: number;
  population: number;
  /** Approximate elevation in feet MSL (can be negative, e.g. Dead Sea / Netherlands polders) */
  elevationFt: number;
  /** Nearest playable airport ICAO */
  nearestIcao: string;
  /** Architectural material palette */
  architecturalPalette: CityPaletteId;
  /** True when population < 25,000 (renders as compact town cluster + civic landmark/spire) */
  isSmallTown: boolean;
  /** Optional secondary note / landmark summary */
  highlight?: string;
}

export interface UsStateMeta {
  code: string;
  name: string;
  region: UsMacroRegion;
}

export interface EuropeCountryMeta {
  code: string;
  name: string;
  region: EuropeSubRegion;
  capital: string;
  palette: CityPaletteId;
}

export type CitySpawnMode = 'overflight' | 'approach' | 'freefly';
