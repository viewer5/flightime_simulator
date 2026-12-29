/**
 * Pure deterministic forest ecology placement, world-space FBM micro-variation,
 * river channel exclusion, seasonal foliage color shifting, and 12 km LOD helpers.
 * Zero Three.js dependencies so both the 3D renderer and node:test suites share it.
 */

import type {
  ForestBiomeType,
  ForestBlueprint,
  ForestRiverSystem,
} from '../data/forests100';
import { fbm2D } from './terrainMath';

export const FOREST_STREAM_RADIUS_M = 12000; // Individual InstancedMesh trees inside 12 km
export const FOREST_CANOPY_FADE_END_M = 40000; // Seamless procedural canopy shader out to 40 km

export interface ForestRiverPoint {
  x: number;
  z: number;
  nx: number;
  nz: number;
}

export interface ForestTreeInstance {
  x: number;
  z: number;
  scale: number;
  heightScale: number;
  yawRad: number;
  /** Slight natural organic lean in radians */
  leanX: number;
  leanZ: number;
  /** World-space FBM micro-variation factor 0..1 */
  microVar: number;
  /** 0 = standard canopy tree, 1 = towering emergent / hero tree */
  isEmergent: boolean;
  /** Multi-variant silhouette index (0 or 1) */
  variantIdx: number;
  /** Index into blueprint treePalette[0..2] */
  shadeIdx: number;
}

export interface ForestLayoutResult {
  trees: ForestTreeInstance[];
  riverSpline: ForestRiverPoint[];
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Sample river centerline lateral offset V at longitudinal position U */
export function sampleForestRiverV(river: ForestRiverSystem, u: number): number {
  return (
    river.offsetM +
    Math.sin(u * river.curveFreq) * river.curveAmpM +
    Math.cos(u * river.curveFreq * 0.45 + 1.1) * (river.curveAmpM * 0.35)
  );
}

function toRiverUV(river: ForestRiverSystem, x: number, z: number): [number, number] {
  const rad = (river.angleDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [-x * s + z * c, x * c + z * s];
}

/** True if world coordinate lies inside the forest's meandering river channel (+ padding) */
export function isPointInForestRiver(
  river: ForestRiverSystem | undefined,
  x: number,
  z: number,
  padM = 16,
): boolean {
  if (!river || river.widthM <= 0) return false;
  const [u, v] = toRiverUV(river, x, z);
  const centerV = sampleForestRiverV(river, u);
  return Math.abs(v - centerV) < river.widthM * 0.5 + padM;
}

/**
 * Ensure a forest river meanders naturally through the valley without clipping the runway/apron corridor.
 */
export function sanitizeForestRiver(
  river: ForestRiverSystem | undefined,
  runwayCount = 2,
): ForestRiverSystem | undefined {
  if (!river || river.widthM <= 0) return river;
  const sinA = Math.abs(Math.sin((river.angleDeg * Math.PI) / 180));
  const runwayClear = (runwayCount >= 2 ? 780 : 640) + sinA * 520;
  const minLateral = runwayClear + river.widthM * 0.65 + river.curveAmpM * 0.95;
  if (Math.abs(river.offsetM) >= minLateral) return river;
  const sign = river.offsetM >= 0 ? -1 : 1;
  return {
    ...river,
    offsetM: sign * Math.max(minLateral, Math.abs(river.offsetM) + 640),
  };
}

/** Build smooth centerline spline points for a meandering forest river/delta ribbon */
export function buildForestRiverSpline(
  river: ForestRiverSystem | undefined,
  halfSpan = 4600,
  steps = 56,
): ForestRiverPoint[] {
  if (!river || river.widthM <= 0) return [];
  const rad = (river.angleDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const pts: ForestRiverPoint[] = [];

  for (let i = 0; i <= steps; i++) {
    const u = -halfSpan + (i / steps) * halfSpan * 2;
    const v = sampleForestRiverV(river, u);
    const dvdu =
      Math.cos(u * river.curveFreq) * river.curveAmpM * river.curveFreq -
      Math.sin(u * river.curveFreq * 0.45 + 1.1) *
        (river.curveAmpM * 0.35) *
        river.curveFreq *
        0.45;
    const tx = -s + c * dvdu;
    const tz = c + s * dvdu;
    const len = Math.hypot(tx, tz) || 1;
    const nx = tz / len;
    const nz = -tx / len;

    pts.push({
      x: -u * s + v * c,
      z: u * c + v * s,
      nx,
      nz,
    });
  }
  return pts;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): number {
  const cr = Math.max(0, Math.min(255, Math.round(r)));
  const cg = Math.max(0, Math.min(255, Math.round(g)));
  const cb = Math.max(0, Math.min(255, Math.round(b)));
  return (cr << 16) | (cg << 8) | cb;
}

/**
 * Pure latitude-weighted seasonal color shift for foliage.
 * season: 0.0 = Spring, 0.33 = Summer, 0.68 = Autumn, 1.0 = Winter.
 * isUpperSnowTier controls whether snow/frost gathers on upper evergreen boughs (true)
 * or remains deep green underneath (false), preventing flat white-cone silhouettes.
 */
export function applySeasonalTintHex(
  baseHex: string,
  biomeType: ForestBiomeType,
  season: number,
  instanceVar = 0.5,
  latitudeDeg = 45,
  isUpperSnowTier = true,
): number {
  const [r0, g0, b0] = hexToRgb(baseHex);
  const s = Math.max(0, Math.min(1, season));
  const absLat = Math.abs(latitudeDeg);
  // Subtle in subtropics (<24°), full vibrant shift across temperate/boreal bands (34°–68°)
  const latFactor = Math.max(0.45, Math.min(1.15, (absLat - 12) / 38));

  if (biomeType === 'tropical_rainforest' || biomeType === 'mangrove_swamp') {
    // Tropical canopies stay rich evergreen year-round with warm sunlit mottling
    const mult = 0.88 + instanceVar * 0.24;
    return rgbToHex(r0 * mult, g0 * (mult * 1.02), b0 * (mult * 0.94));
  }

  if (biomeType === 'temperate_broadleaf') {
    // Vivid autumn amber/crimson/gold transformation peaking around s = 0.68..0.82
    const autumnT =
      s < 0.42
        ? 0
        : s < 0.72
          ? (s - 0.42) / 0.3
          : Math.max(0.22, 1 - (s - 0.72) * 1.35);
    const frostT = Math.max(0, (s - 0.82) / 0.18) * (isUpperSnowTier ? 1.0 : 0.22);

    // Choose amber, burnt gold, deep crimson, or occasional lingering olive-green oak
    const palette =
      instanceVar < 0.32
        ? [216, 128, 30] // amber
        : instanceVar < 0.64
          ? [194, 58, 30] // crimson
          : instanceVar < 0.88
            ? [226, 174, 42] // gold
            : [112, 126, 48]; // late olive-bronze oak

    const blend = Math.min(0.95, autumnT * 0.9 * latFactor);
    let r = r0 + (palette[0] - r0) * blend;
    let g = g0 + (palette[1] - g0) * blend;
    let b = b0 + (palette[2] - b0) * blend;

    // Fresh spring lime brightness near s = 0..0.22
    if (s < 0.22) {
      const springT = 1 - s / 0.22;
      r += springT * 22;
      g += springT * 36;
    }

    // Light winter frost dusting on upper crown lobes
    const fAmt = frostT * 0.46 * Math.min(1, latFactor);
    r += (216 - r) * fAmt;
    g += (224 - g) * fAmt;
    b += (234 - b) * fAmt;
    return rgbToHex(r, g, b);
  }

  if (biomeType === 'boreal_taiga' || biomeType === 'temperate_conifer') {
    // Authentic winter spruce: lower boughs stay deep dark slate-green while ONLY upper tiers get frosted
    const snowT = Math.max(0, (s - 0.72) / 0.28);
    const tierWeight = isUpperSnowTier ? 1.0 : 0.14;
    const baseFrost = biomeType === 'boreal_taiga' ? 0.56 : 0.36;
    const frostAmt = snowT * baseFrost * tierWeight * Math.min(1.08, latFactor);
    // Subtle autumn larch gold patches in boreal taiga (12% of trees)
    let r = r0;
    let g = g0;
    let b = b0;
    if (biomeType === 'boreal_taiga' && instanceVar > 0.82 && s > 0.52 && s < 0.85) {
      const larchT = Math.sin(((s - 0.52) / 0.33) * Math.PI) * 0.72;
      r = r0 + (192 - r0) * larchT;
      g = g0 + (152 - g0) * larchT;
      b = b0 + (48 - b0) * larchT;
    }
    r = r + (222 - r) * frostAmt;
    g = g + (230 - g) * frostAmt;
    b = b + (238 - b) * frostAmt;
    return rgbToHex(r, g, b);
  }

  // Temperate rainforest, cloud forest, dry woodland: subtle seasonal warmth + light winter misting
  const warmth = Math.max(0, (s - 0.45) * 0.55) * 0.28;
  const winterMist =
    biomeType === 'montane_cloud_forest' && isUpperSnowTier
      ? Math.max(0, (s - 0.82) / 0.18) * 0.2
      : 0;
  return rgbToHex(
    r0 + warmth * 34 + (212 - r0) * winterMist,
    g0 + warmth * 12 + (220 - g0) * winterMist,
    b0 - warmth * 10 + (228 - b0) * winterMist,
  );
}

/**
 * Pure helper: determine whether a world coordinate lies inside the 12 km tree-instancing budget.
 */
export function isWithinForestStreamRadius(
  tx: number,
  tz: number,
  aircraftX: number,
  aircraftZ: number,
  radiusM = FOREST_STREAM_RADIUS_M,
): boolean {
  const dx = tx - aircraftX;
  const dz = tz - aircraftZ;
  return dx * dx + dz * dz <= radiusM * radiusM;
}

/**
 * Smooth 0..1 cross-fade factor inside the 12 km streaming threshold so InstancedMesh trees
 * blend effortlessly into the 12–40 km procedural canopy-bump shader instead of hard-popping.
 */
export function computeForestStreamFade(
  aircraftX: number,
  aircraftZ: number,
  innerRadiusM = 9500,
  outerRadiusM = FOREST_STREAM_RADIUS_M,
): number {
  const dist = Math.hypot(aircraftX, aircraftZ);
  if (dist <= innerRadiusM) return 1;
  if (dist >= outerRadiusM) return 0;
  const t = (dist - innerRadiusM) / (outerRadiusM - innerRadiusM);
  return 1 - t * t * (3 - 2 * t);
}

export interface ForestLayoutOptions {
  seed: number;
  runwayCount: number;
  runwayHalfL: number;
  cityExcludeX?: number;
  cityExcludeZ?: number;
  cityExcludeR?: number;
  maxTrees?: number;
  baseElevationM?: number;
  isDem?: boolean;
  sampleHeight: (x: number, z: number) => number;
  sampleSlope: (x: number, z: number) => number;
}

/**
 * Generate organic, FBM-modulated multi-variant tree positions for any of the 100 forests.
 * Uses a denser near-airport & valley distribution so closed canopies read as lush carpets
 * rather than isolated sparse cones while staying well inside the 60 FPS InstancedMesh budget.
 */
export function generateForestLayout(
  bp: ForestBlueprint,
  opts: ForestLayoutOptions,
): ForestLayoutResult {
  const rand = mulberry32(opts.seed);
  const safeRiver = sanitizeForestRiver(bp.riverSystem, opts.runwayCount);
  const targetCount =
    opts.maxTrees ??
    Math.round(
      Math.max(
        11500,
        Math.min(22000, 9500 + bp.canopyDensity * 13500),
      ),
    );

  const riverSpline = buildForestRiverSpline(safeRiver);
  const trees: ForestTreeInstance[] = [];
  const halfSpan = bp.biomeType === 'mangrove_swamp' ? 1600 : 2200;
  const minXCorridor = opts.runwayCount >= 2 ? -275 : -115;
  const isMangrove = bp.biomeType === 'mangrove_swamp';

  const isValidPlacement = (tx: number, tz: number): boolean => {
    // Airport safety & approach corridor exclusion
    if (tx > minXCorridor && tx < 290 && Math.abs(tz) < opts.runwayHalfL + 220) return false;
    if (Math.abs(tx) < 185 && Math.abs(tz) < opts.runwayHalfL + 740) return false;

    // City skyline exclusion
    if (
      opts.cityExcludeR &&
      opts.cityExcludeR > 0 &&
      Math.hypot(tx - (opts.cityExcludeX ?? 0), tz - (opts.cityExcludeZ ?? 0)) <
        opts.cityExcludeR
    ) {
      return false;
    }

    // River channel exclusion (mangroves cluster tightly along tidal banks!)
    if (isPointInForestRiver(safeRiver, tx, tz, isMangrove ? 4 : 18)) return false;

    const ty = opts.sampleHeight(tx, tz);
    if (isMangrove) {
      if (ty < -0.5 || ty > 24) return false;
    } else if (opts.isDem) {
      const baseElev = opts.baseElevationM ?? 8.0;
      const minElev = Math.max(0.8, baseElev - 140);
      const maxElev =
        baseElev +
        (bp.biomeType === 'boreal_taiga'
          ? 420
          : bp.biomeType === 'montane_cloud_forest'
            ? 950
            : 680);
      if (ty < minElev || ty > maxElev) return false;
    } else {
      const maxElev =
        bp.biomeType === 'boreal_taiga'
          ? 168
          : bp.biomeType === 'montane_cloud_forest'
            ? 250
            : 238;
      if (ty < 6.0 || ty > maxElev) return false;
    }

    const slope = opts.sampleSlope(tx, tz);
    if (slope > (bp.biomeType === 'montane_cloud_forest' ? 0.30 : 0.25)) return false;

    return true;
  };

  const pushTree = (tx: number, tz: number) => {
    const microVar = Math.max(
      0,
      Math.min(1, fbm2D(tx * 0.0055 - 7.3, tz * 0.0055 + 4.9, 2) * 0.5 + 0.5),
    );
    const isEmergent =
      bp.biomeType === 'tropical_rainforest'
        ? rand() < 0.14
        : bp.biomeType === 'temperate_conifer' && bp.canopyHeightM >= 60
          ? rand() < 0.18
          : bp.biomeType === 'temperate_rainforest'
            ? rand() < 0.12
            : false;

    trees.push({
      x: tx,
      z: tz,
      // Independent random width variance for organic crown spread
      scale: 0.68 + microVar * 0.24 + (rand() - 0.5) * 0.28,
      // Independent random height variance so canopies undulate naturally
      heightScale: isEmergent ? 1.18 + rand() * 0.34 : 0.68 + rand() * 0.52,
      yawRad: rand() * Math.PI * 2,
      leanX: (rand() - 0.5) * 0.08,
      leanZ: (rand() - 0.5) * 0.08,
      microVar,
      isEmergent,
      variantIdx: rand() < 0.52 ? 0 : 1,
      shadeIdx: Math.floor(rand() * 3),
    });
  };

  // Seed dense groves, then pack 4-7 tightly spaced sibling trees around each valid seed
  // so small individual crowns interlock into thick continuous woodland carpets.
  const maxAttempts = targetCount * 3;
  const clusterSizeBase = bp.canopyDensity >= 0.72 ? 5 : 4;
  for (let attempts = 0; attempts < maxAttempts && trees.length < targetCount; attempts++) {
    let sx: number;
    let sz: number;
    if (rand() < 0.72) {
      const ang = rand() * Math.PI * 2;
      const rad = 160 + Math.pow(rand(), 0.76) * (isMangrove ? 1150 : 1550);
      sx = Math.cos(ang) * rad;
      sz = Math.sin(ang) * rad;
    } else {
      sx = (rand() - 0.5) * halfSpan * 2;
      sz = (rand() - 0.5) * halfSpan * 2;
    }

    if (!isValidPlacement(sx, sz)) continue;

    // World-space FBM clustering for organic groves & clearings
    const fbmCluster = fbm2D(sx * 0.0014 + 3.1, sz * 0.0014 - 1.7, 3) * 0.5 + 0.5;
    if (fbmCluster < (1 - bp.canopyDensity) * 0.55) continue;

    pushTree(sx, sz);

    const siblings = clusterSizeBase + Math.floor(rand() * 3);
    for (let k = 0; k < siblings && trees.length < targetCount; k++) {
      const ang = rand() * Math.PI * 2;
      const dist = 6.5 + rand() * (bp.canopyDensity >= 0.72 ? 10.5 : 13.5);
      const tx = sx + Math.cos(ang) * dist;
      const tz = sz + Math.sin(ang) * dist;
      if (isValidPlacement(tx, tz)) {
        pushTree(tx, tz);
      }
    }
  }

  return { trees, riverSpline };
}
