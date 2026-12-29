/**
 * Deterministic procedural terrain, coast, archipelago, desert dunes, alpine peaks,
 * tropical islands, urban plains, and dynamic multi-runway airport plateau math.
 * Pure TypeScript with zero Three.js dependencies so both the 3D scene and
 * node:test unit tests share the exact same single source of truth.
 */

import { computeAirportSeed, type AirportBiome, type AirportRecord } from './airportsMath';
import { getCityBlueprintForAirport } from '../data/cities50';
import { sampleDemHeightMeters, type TerrariumTileGrid } from './demMath';
import { regionalThemeForCoord, type RegionalTheme } from './regionalGeo';

export const WORLD_SIZE = 10400; // 10.4 km x 10.4 km high-detail inner terrain
export const OUTER_WORLD_SIZE = 40000; // 40 km x 40 km horizon vista patch
export const RUNWAY_ELEVATION = 8.0; // meters above sea level (base tarmac plateau)
export const RUNWAY_WIDTH = 44; // meters (widened automatically for heavy widebodies visually)
export const RUNWAY_LENGTH = 1400; // default meters (z: -700 .. +700)
export const RUNWAY_HALF_W = RUNWAY_WIDTH / 2;
export const RUNWAY_HALF_L = RUNWAY_LENGTH / 2;
export const SEA_LEVEL = 0.0;

export interface ActiveTerrainConfig {
  icao: string;
  biome: AirportBiome;
  seed: number;
  offsetX: number;
  offsetZ: number;
  runwayCount: number;
  runwayLengthM: number;
  runwayHalfL: number;
  hasOcean: boolean;
  isDefaultCoastal: boolean;
  elevationFt: number;
  primaryRunwayHeading: number;
  citySeed: number;
  cityFlatten: { x: number; z: number; radiusM: number } | null;
  regionalTheme: RegionalTheme;
  allowNegativeElevation: boolean;
}

const COASTAL_DESERT_ICAOS = new Set([
  'OMDB', 'OTHH', 'OMAA', 'OOMS', 'OEJN', 'OBBI', 'OKBK', 'OMDW', 'OEDF',
]);

const DEFAULT_CONFIG: ActiveTerrainConfig = {
  icao: 'KSEA',
  biome: 'coastal',
  seed: 0,
  offsetX: 0,
  offsetZ: 0,
  runwayCount: 1,
  runwayLengthM: RUNWAY_LENGTH,
  runwayHalfL: RUNWAY_HALF_L,
  hasOcean: true,
  isDefaultCoastal: true,
  elevationFt: 433,
  primaryRunwayHeading: 360,
  citySeed: 777,
  cityFlatten: null,
  regionalTheme: 'default',
  allowNegativeElevation: false,
};

let activeConfig: ActiveTerrainConfig = { ...DEFAULT_CONFIG };
let activeDemGrid: TerrariumTileGrid | null = null;
let terrainSource: 'dem' | 'procedural' = 'procedural';

/** Configure the active procedural terrain patch from an AirportRecord */
export function setActiveAirportTerrain(airport: AirportRecord): ActiveTerrainConfig {
  const prevIcao = activeConfig.icao;
  const seed = computeAirportSeed(airport);
  const offsetX = ((seed % 10000) / 10000 - 0.5) * 180;
  const offsetZ = (((seed >>> 8) % 10000) / 10000 - 0.5) * 180;

  // Scale real-world runway lengths (2200..4800m) into playable crisp local proportions (1800..2600m)
  const scaledLength =
    airport.icao === 'KSEA'
      ? 2200
      : Math.round(Math.max(1600, Math.min(2650, airport.runwayLengthM * 0.62)));

  const hasOcean =
    airport.biome === 'coastal' ||
    airport.biome === 'island' ||
    airport.biome === 'tropical' ||
    COASTAL_DESERT_ICAOS.has(airport.icao);

  const cityBp = getCityBlueprintForAirport(airport.icao);
  const cityFlatten = cityBp
    ? {
        x: cityBp.offsetFromRunwayKm.x * 1000,
        z: cityBp.offsetFromRunwayKm.z * 1000,
        radiusM: 1220,
      }
    : null;

  const regionalTheme = regionalThemeForCoord(airport.lat, airport.lon, airport.country);
  const allowNegativeElevation = airport.country === 'Israel' && airport.elevationFt < 0;

  activeConfig = {
    icao: airport.icao,
    biome: airport.biome,
    seed,
    offsetX,
    offsetZ,
    runwayCount: Math.max(1, Math.min(3, airport.runwayCount)),
    runwayLengthM: scaledLength,
    runwayHalfL: scaledLength / 2,
    hasOcean,
    isDefaultCoastal: false,
    elevationFt: airport.elevationFt,
    primaryRunwayHeading: airport.primaryRunwayHeading,
    citySeed: (seed ^ 0x9e3779b9) >>> 0,
    cityFlatten,
    regionalTheme,
    allowNegativeElevation,
  };

  if (prevIcao !== airport.icao) {
    activeDemGrid = null;
    terrainSource = 'procedural';
  }
  return activeConfig;
}

/** Attach or clear the real-world AWS Terrarium elevation grid for the active airport */
export function setActiveDemGrid(grid: TerrariumTileGrid | null): void {
  activeDemGrid = grid;
  terrainSource = grid ? 'dem' : 'procedural';
}

export function getActiveDemGrid(): TerrariumTileGrid | null {
  return activeDemGrid;
}

export function getTerrainSource(): 'dem' | 'procedural' {
  return terrainSource;
}

/**
 * Active tarmac plateau elevation in meters MSL.
 * Keeps RUNWAY_ELEVATION (8.0m) in procedural mode so all default physics and unit tests stay exact;
 * switches to real airport elevationFt (min 2.0m clearance for sub-sea-level hubs like EHAM) in DEM mode.
 */
export function getActiveRunwayElevation(): number {
  if (activeConfig.allowNegativeElevation) {
    return activeConfig.elevationFt * 0.3048;
  }
  if (!activeDemGrid) return RUNWAY_ELEVATION;
  return Math.max(2.0, activeConfig.elevationFt * 0.3048);
}

export function resetDefaultAirportTerrain(): void {
  activeConfig = { ...DEFAULT_CONFIG };
  activeDemGrid = null;
  terrainSource = 'procedural';
}

export function getActiveTerrainConfig(): ActiveTerrainConfig {
  return activeConfig;
}

/** Parallel runway center X offsets for 1, 2, or 3 runway layouts */
export function getParallelRunwayOffsets(runwayCount: number): number[] {
  const c = Math.max(1, Math.min(3, runwayCount));
  if (c === 1) return [0];
  if (c === 2) return [0, -175];
  return [0, -175, 390];
}

// Smoothstep helper
export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

// Deterministic 2D hash & gradient/value noise
function hash2(ix: number, iz: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function valueNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);

  return lerp(lerp(a, b, ux), lerp(c, d, ux), uz) * 2 - 1;
}

/** Multi-octave rotated FBM noise (-1 .. 1 approx) */
export function fbm2D(x: number, z: number, octaves = 5): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  let px = x;
  let pz = z;

  for (let i = 0; i < octaves; i++) {
    value += amp * valueNoise2D(px * freq, pz * freq);
    norm += amp;
    const nx = 0.8 * px + 0.6 * pz;
    const nz = -0.6 * px + 0.8 * pz;
    px = nx + 17.3;
    pz = nz - 9.1;
    freq *= 2.04;
    amp *= 0.5;
  }
  return value / norm;
}

/** Ridged FBM for dramatic alpine mountain crests (0 .. 1) */
export function ridgedFbm2D(x: number, z: number, octaves = 4): number {
  let value = 0;
  let amp = 0.55;
  let freq = 1;
  let norm = 0;
  let px = x;
  let pz = z;

  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(valueNoise2D(px * freq, pz * freq));
    value += amp * n * n;
    norm += amp;
    const nx = 0.78 * px - 0.62 * pz;
    const nz = 0.62 * px + 0.78 * pz;
    px = nx - 11.7;
    pz = nz + 23.4;
    freq *= 2.12;
    amp *= 0.5;
  }
  return value / norm;
}

/** Returns 0 inside active airport plateau (runways + aprons), smoothly rising to 1 outside */
export function airportBlendMask(x: number, z: number): number {
  const halfL = activeConfig.runwayHalfL;
  const rc = activeConfig.runwayCount;
  const minX = rc >= 2 ? -245 : -58;
  const maxX = rc >= 3 ? 470 : 215;
  const minZ = -halfL - 95;
  const maxZ = halfL + 95;

  const dx = Math.max(minX - x, 0, x - maxX);
  const dz = Math.max(minZ - z, 0, z - maxZ);
  const dist = Math.hypot(dx, dz);

  return smoothstep(0, 260, dist);
}

/** True when coordinate is squarely on any paved runway surface */
export function isOnRunway(x: number, z: number): boolean {
  const halfL = activeConfig.runwayHalfL;
  if (Math.abs(z) > halfL + 12) return false;
  const offsets = getParallelRunwayOffsets(activeConfig.runwayCount);
  const halfW = activeConfig.isDefaultCoastal ? RUNWAY_HALF_W + 4 : 34;
  for (const ox of offsets) {
    if (Math.abs(x - ox) <= halfW) return true;
  }
  return false;
}

/** True when coordinate is on the airport apron/taxiway plateau */
export function isOnAirportGround(x: number, z: number): boolean {
  const halfL = activeConfig.runwayHalfL;
  const minX = activeConfig.runwayCount >= 2 ? -220 : -48;
  const maxX = activeConfig.runwayCount >= 3 ? 440 : 195;
  return x >= minX && x <= maxX && Math.abs(z) <= halfL + 45;
}

/** Exact original coastal archipelago heightmap (kept 100% deterministic for KSEA default & unit tests) */
function defaultCoastalHeight(x: number, z: number): number {
  const coastCurve =
    Math.sin(z * 0.00065) * 260 +
    Math.cos(z * 0.0014 + 1.2) * 120 +
    fbm2D(x * 0.00035, z * 0.00035, 3) * 220;

  const bayCarve = Math.exp(-Math.pow((z + 1850) / 720, 2)) * 420;
  const coastX = -150 + coastCurve + bayCarve * 0.45;
  const inland = x - coastX;

  const landRamp = smoothstep(-240, 620, inland);
  const gentleHills = fbm2D(x * 0.0006, z * 0.0006, 5) * 0.5 + 0.5;
  const detailNoise = fbm2D(x * 0.0024 + 5.2, z * 0.0024 - 3.1, 4);

  const mountainBand = smoothstep(550, 2200, inland);
  const ridge = ridgedFbm2D(x * 0.00052 + 1.7, z * 0.00048 - 2.3, 5);
  const alpineHeight = mountainBand * (140 + ridge * 460);

  const northHeadland =
    smoothstep(-1600, -3200, z) *
    smoothstep(-2800, 1200, x) *
    (60 + ridgedFbm2D(x * 0.00055 - 4.1, z * 0.00055 + 2.2, 4) * 340);

  const southHills =
    smoothstep(1400, 3200, z) *
    smoothstep(-1800, 800, x) *
    (35 + ridgedFbm2D(x * 0.0005 + 8.1, z * 0.0005 - 5.2, 4) * 210);

  const approachClearX = smoothstep(140, 560, Math.abs(x));
  const approachZone =
    (smoothstep(-700, -2400, z) > 0 && z < -650 ? 1 : 0) ||
    (smoothstep(700, 2400, z) > 0 && z > 650 ? 1 : 0)
      ? 1 - smoothstep(180, 680, Math.abs(x))
      : 0;

  let h =
    -26 +
    landRamp * (34 + gentleHills * 78 + detailNoise * 16) +
    alpineHeight +
    northHeadland * (0.28 + 0.72 * approachClearX) +
    southHills * (0.25 + 0.75 * approachClearX);

  const islands = [
    { cx: -1150, cz: -450, r: 440, peak: 112 },
    { cx: -1680, cz: 320, r: 520, peak: 158 },
    { cx: -920, cz: -1480, r: 340, peak: 82 },
    { cx: -2150, cz: -1250, r: 620, peak: 195 },
    { cx: -1350, cz: 1550, r: 460, peak: 128 },
    { cx: -2450, cz: 1650, r: 580, peak: 185 },
  ];

  for (let i = 0; i < islands.length; i++) {
    const isl = islands[i];
    const d = Math.hypot(x - isl.cx, z - isl.cz) / isl.r;
    if (d < 1.35) {
      const falloff = smoothstep(1.25, 0.05, d);
      const shape = Math.pow(falloff, 1.55);
      const islRidge = 0.65 + 0.55 * ridgedFbm2D(x * 0.0014 + i * 3.1, z * 0.0014, 3);
      const islH = -10 + shape * isl.peak * islRidge;
      if (islH > h) h = lerp(h, islH, falloff);
    }
  }

  if (approachZone > 0 && Math.abs(z) < 2600 && Math.abs(z) > 650) {
    const zClear = smoothstep(2600, 1200, Math.abs(z));
    h = lerp(h, Math.min(h, -4), approachZone * zClear * 0.85);
  }

  return h;
}

/**
 * Biome-driven procedural terrain heightmap for all 100 global airports.
 * Airport plateau always sits cleanly at RUNWAY_ELEVATION (8m) for seamless physics.
 */
export function terrainHeightAt(x: number, z: number): number {
  const mask = airportBlendMask(x, z);
  if (activeDemGrid) {
    const rwyElev = getActiveRunwayElevation();
    if (mask <= 0.0001) {
      return rwyElev;
    }
    let h = sampleDemHeightMeters(activeDemGrid, x, z);

    // Gently level land inside city skyscraper footprint while keeping real coastlines/bays intact
    if (activeConfig.cityFlatten && h > 0.5) {
      const cf = activeConfig.cityFlatten;
      const dist = Math.hypot(x - cf.x, z - cf.z);
      if (dist < cf.radiusM * 1.95) {
        const flatWeight = (1 - smoothstep(cf.radiusM * 0.85, cf.radiusM * 1.95, dist)) * 0.78;
        const centerElev = Math.max(
          SEA_LEVEL + 2.0,
          sampleDemHeightMeters(activeDemGrid, cf.x, cf.z),
        );
        h = lerp(h, centerElev, flatWeight);
      }
    }

    return lerp(rwyElev, h, mask);
  }

  if (mask <= 0.0001) {
    return RUNWAY_ELEVATION;
  }

  if (activeConfig.isDefaultCoastal) {
    return lerp(RUNWAY_ELEVATION, defaultCoastalHeight(x, z), mask);
  }

  const { biome, offsetX, offsetZ, hasOcean, runwayHalfL } = activeConfig;
  const sx = x * 0.00048 + offsetX;
  const sz = z * 0.00048 + offsetZ;
  const nMacro = fbm2D(sx, sz, 4) * 0.5 + 0.5;
  const nDetail = fbm2D(sx * 4.5 + 3.7, sz * 4.5 - 2.1, 3);
  const ridge = ridgedFbm2D(sx * 1.15 - 1.4, sz * 1.15 + 2.8, 4);

  // Clear approach corridors along ±Z outside runway thresholds
  const approachBlock =
    Math.abs(z) > runwayHalfL && Math.abs(z) < runwayHalfL + 3600
      ? 1 - smoothstep(220, 900, Math.abs(x))
      : 0;

  let h = RUNWAY_ELEVATION;

  if (activeConfig.regionalTheme !== 'default') {
    const rt = activeConfig.regionalTheme;
    if (rt === 'il_coastal') {
      // Golden Mediterranean shoreline west, seamless flat Gush Dan plain inland east
      const coastX = -980 + Math.sin(z * 0.00045) * 210 + nMacro * 140;
      const landRamp = smoothstep(-280, 380, x - coastX);
      const lowHills = smoothstep(2600, 6800, x) * (25 + nMacro * 95 + ridge * 65);
      h = -18 + landRamp * (24 + nMacro * 12 + nDetail * 4) + lowHills;
    } else if (rt === 'il_carmel') {
      // Haifa Bay north/west with Mount Carmel rising steeply behind the port
      const bayRamp = smoothstep(-240, 420, x + 540 + Math.sin(z * 0.0005) * 180);
      const carmelRidge =
        smoothstep(-100, 1400, z + 0.55 * x) *
        smoothstep(-650, 900, Math.hypot(x - 500, z - 600)) *
        (140 + ridge * 260);
      h = -22 + bayRamp * (28 + nMacro * 18) + carmelRidge * bayRamp;
    } else if (rt === 'il_judean') {
      // Rolling terraced limestone hills around Jerusalem with gentle central crest
      const terraced = Math.floor((nMacro * 140 + ridge * 95) / 14) * 14;
      const valley = smoothstep(1400, 5200, Math.hypot(x, z)) * (nDetail * 24 + ridge * 130);
      h = RUNWAY_ELEVATION + terraced * 0.45 + nDetail * 10 + valley;
    } else if (rt === 'il_galilee') {
      // Lush Galilee hills descending eastward into sunken Sea of Galilee (-213m)
      const kinneretMask = smoothstep(-600, 1200, x - 1200);
      const hills = (1 - kinneretMask) * (45 + nMacro * 135 + ridge * 240);
      const basinFloor = activeConfig.allowNegativeElevation ? activeConfig.elevationFt * 0.3048 : -213;
      h = lerp(hills, basinFloor - 18, kinneretMask);
      if (activeConfig.allowNegativeElevation) {
        h = lerp(h, basinFloor + (1 - kinneretMask) * (240 + ridge * 190), 0.72);
      }
    } else if (rt === 'il_negev') {
      // Arid ochre plateau + dramatic Makhtesh crater rim carve
      const dist = Math.hypot(x * 0.85, (z + 900) * 1.15);
      const craterFloor = smoothstep(1600, 550, dist) * -175;
      const craterRim = Math.exp(-Math.pow((dist - 1950) / 520, 2)) * (145 + ridge * 110);
      const mesas = smoothstep(2800, 7500, Math.hypot(x, z)) * ridge * 190;
      h = RUNWAY_ELEVATION + nMacro * 42 + nDetail * 12 + craterFloor + craterRim + mesas;
    } else if (rt === 'il_dead_sea') {
      // Dead Sea sunken rift at -430m with steep salt-rimmed western escarpments
      const base = -428;
      const eastShore = smoothstep(320, 1150, x - 260 + Math.sin(z * 0.0004) * 160);
      const cliffRise = smoothstep(-160, -1850, x + 220) * (320 + ridge * 390);
      h = base - 16 * eastShore + (1 - eastShore) * (18 + nMacro * 14) + cliffRise;
    } else if (rt === 'il_eilat') {
      // Gulf of Aqaba / Red Sea bay framed by steep crimson granite mountains
      const seaSouth = smoothstep(280, 1400, z - 240);
      const westPeaks = smoothstep(-180, -2400, x + 250) * (260 + ridge * 460);
      const eastPeaks = smoothstep(550, 2900, x) * (210 + ridge * 380);
      h = -28 * seaSouth + (1 - seaSouth) * (22 + nMacro * 26) + (westPeaks + eastPeaks) * (1 - seaSouth * 0.45);
    } else if (rt === 'eu_atlantic') {
      // Rolling green Atlantic lowlands + dramatic white chalk cliffs toward western/coastal edge
      const cliffEdge = -1650 + Math.sin(z * 0.0005) * 240 + nMacro * 180;
      const cliffRamp = smoothstep(-120, 220, x - cliffEdge);
      const rolling = 28 + nMacro * 85 + nDetail * 14;
      h = -18 + cliffRamp * (rolling + (hasOcean ? 48 : 0));
    } else if (rt === 'eu_med') {
      // Sun-baked coastal limestone/ochre hills & coves
      const coastX = -1100 + Math.sin(z * 0.0006) * 320 + nMacro * 160;
      const landRamp = hasOcean ? smoothstep(-260, 420, x - coastX) : 1;
      const hills = smoothstep(1400, 5600, Math.hypot(x - 500, z)) * (110 + ridge * 320);
      h = -20 + landRamp * (24 + nMacro * 42 + hills);
    } else if (rt === 'eu_alpine') {
      // Sharp ridged Alps/Dolomites peaks framing deep U-shaped glacial valley + emerald lake pocket
      const valleyFloor = Math.exp(-Math.pow(x / 1150, 2));
      const sidePeaks = (1 - valleyFloor) * (210 + ridge * 680 + nMacro * 220);
      const distantWall = smoothstep(2600, 7600, Math.hypot(x, z)) * (260 + ridge * 540);
      h = RUNWAY_ELEVATION + nDetail * 14 + sidePeaks + distantWall;
    } else if (rt === 'eu_nordic') {
      // Dramatic deep fjords cut into dark granite walls & glacial islands
      const fjordCut = Math.exp(-Math.pow((x + Math.sin(z * 0.0006) * 420) / 560, 2));
      const fjordWalls = (1 - fjordCut) * (160 + ridge * 460 + nMacro * 160);
      h = -26 * fjordCut + fjordWalls * (1 - fjordCut * 0.65);
    } else if (rt === 'eu_eastern') {
      // Broad river basin (Danube/Vistula) ringed by gentle Carpathian/Balkan foothills
      const riverMeander = Math.sin(z * 0.00045) * 420;
      const riverMask = Math.exp(-Math.pow((x - 950 - riverMeander) / 210, 2));
      const basin = 18 + nMacro * 52 + nDetail * 9;
      const foothills = smoothstep(3200, 7800, Math.hypot(x, z)) * (140 + ridge * 290);
      h = lerp(basin + foothills, -10, riverMask * 0.9);
    }
    const baseElev = getActiveRunwayElevation();
    return lerp(baseElev, h, mask);
  }

  if (biome === 'desert') {
    // Sweeping wind-carved sand dunes + distant mesas / coastal gulf bay
    const duneWave =
      Math.sin((x + z * 0.35 + offsetX * 400) * 0.0032 + fbm2D(sx * 1.8, sz * 1.8, 2) * 2.2) *
        0.5 +
      0.5;
    const dunes = duneWave * 28 + nMacro * 36 + nDetail * 6;
    const distantMesa = smoothstep(2400, 7500, Math.hypot(x - 1600, z)) * ridge * 210;

    if (hasOcean) {
      const coastCurve = Math.sin(z * 0.0005 + offsetZ) * 320 + nMacro * 240;
      const inland = x - (-360 + coastCurve);
      const landRamp = smoothstep(-280, 600, inland);
      h = -22 + landRamp * (30 + dunes) + distantMesa * landRamp;
    } else {
      h = RUNWAY_ELEVATION + dunes * 0.72 + distantMesa;
    }
  } else if (biome === 'alpine') {
    // High plateau ringed by dramatic soaring snow-capped mountain ridges
    const ringDist = Math.hypot(x, z);
    const valley = nMacro * 28 + nDetail * 10;
    const peakRing = smoothstep(1400, 5800, ringDist);
    const towering = peakRing * (180 + ridge * 680);
    h = RUNWAY_ELEVATION + valley * 0.45 + towering * (1 - approachBlock * 0.88);
  } else if (biome === 'island') {
    // Dramatic volcanic island surrounded by expansive turquoise ocean & outer atolls
    const dist = Math.hypot(x * 0.92, z * 0.72);
    const islandFalloff = smoothstep(3200, 950, dist + nMacro * 900);
    const volcano = smoothstep(900, 2800, dist) * 0; // placeholder clarity
    void volcano;
    const peakMask = smoothstep(700, 1700, x) * smoothstep(2800, 900, dist);
    h = -28 + islandFalloff * (38 + nMacro * 52) + peakMask * (110 + ridge * 260);
    // Secondary scenic offshore islets
    const isletDist = Math.hypot(x + 2400, z + 1500) / 850;
    if (isletDist < 1.3) {
      const f = smoothstep(1.25, 0.1, isletDist);
      h = Math.max(h, -12 + Math.pow(f, 1.4) * (135 * (0.65 + ridge * 0.6)));
    }
  } else if (biome === 'tropical') {
    // Lush turquoise coastline with dramatic emerald karst hills inland
    const coastCurve = Math.sin(z * 0.00055 + offsetZ) * 280 + nDetail * 180;
    const inland = x - (-340 + coastCurve);
    const landRamp = smoothstep(-240, 520, inland);
    const karsts = smoothstep(700, 2800, inland) * Math.pow(ridge, 1.3) * 320;
    h = -24 + landRamp * (32 + nMacro * 58 + nDetail * 12) + karsts;
  } else if (biome === 'urban') {
    // Broad metropolitan plains framed by gentle distant hills & skyline footprint
    const ring = smoothstep(1800, 9500, Math.hypot(x, z));
    h = RUNWAY_ELEVATION + (nMacro - 0.35) * 22 + ring * (48 + ridge * 175) * (1 - approachBlock * 0.78);
  } else if (biome === 'temperate') {
    // Rolling emerald farmland hills rising softly into blue foothills
    const ring = smoothstep(1300, 7200, Math.hypot(x, z));
    h =
      RUNWAY_ELEVATION +
      (nMacro - 0.25) * 42 +
      nDetail * 10 +
      ring * (65 + ridge * 290) * (1 - approachBlock * 0.8);
  } else {
    // Coastal biome (seeded variant of archipelago vista)
    h = defaultCoastalHeight(x + offsetX * 12, z + offsetZ * 12);
    if (!hasOcean && h < 4) h = 4 + Math.abs(h) * 0.2;
  }

  // Keep approach corridor clear over ocean/flat ground
  if (approachBlock > 0) {
    const floor = hasOcean ? Math.min(h, -4) : Math.min(h, RUNWAY_ELEVATION + 2);
    h = lerp(h, floor, approachBlock * 0.85);
  }

  // Smoothly flatten major city footprints into level metropolitan plains & waterfront basins
  if (activeConfig.cityFlatten) {
    const cf = activeConfig.cityFlatten;
    const dist = Math.hypot(x - cf.x, z - cf.z);
    const flatWeight = 1 - smoothstep(cf.radiusM * 0.92, cf.radiusM * 1.95, dist);
    h = lerp(h, RUNWAY_ELEVATION, flatWeight);
  }

  return lerp(RUNWAY_ELEVATION, h, mask);
}

/** Finite-difference surface normal for terrain shading & prop slope checks */
export function terrainNormalAt(x: number, z: number, eps = 6): { nx: number; ny: number; nz: number } {
  const hL = terrainHeightAt(x - eps, z);
  const hR = terrainHeightAt(x + eps, z);
  const hD = terrainHeightAt(x, z - eps);
  const hU = terrainHeightAt(x, z + eps);

  const nx = hL - hR;
  const ny = 2 * eps;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { nx: nx / len, ny: ny / len, nz: nz / len };
}

export function terrainSlopeAt(x: number, z: number): number {
  const n = terrainNormalAt(x, z, 8);
  return 1 - n.ny;
}

export type BiomeKind = 'water' | 'sand' | 'grass' | 'forest' | 'rock' | 'snow';

export function classifyBiome(height: number, slope: number): BiomeKind {
  if (height < SEA_LEVEL + 0.3) return 'water';
  if (height < 6.5 && slope < 0.25) return 'sand';
  if (height > 290 && slope < 0.42) return 'snow';
  if (slope > 0.24) return 'rock';
  if (height > 48 && height < 230) return 'forest';
  return 'grass';
}
