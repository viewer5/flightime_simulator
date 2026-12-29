/**
 * Pure deterministic urban footprint, waterfront spline, highway artery, park belt,
 * and tiered building placement engine (zero Three.js dependencies).
 */

import type { CityBlueprint, WaterfrontSpec } from '../data/cities50';

export type BuildingArchetype =
  | 'tower_setback'
  | 'tower_glass'
  | 'tower_tapered'
  | 'mid_block'
  | 'mid_courtyard'
  | 'suburb_house'
  | 'warehouse';

export type BuildingRoofType =
  | 'flat'
  | 'penthouse'
  | 'helipad'
  | 'spire'
  | 'pitched'
  | 'terracotta';

export interface CityBuildingInstance {
  /** World-space X, Z relative to active airport origin */
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  yawRad: number;
  tier: 'downtown' | 'midrise' | 'suburb';
  paletteIdx: number;
  /** True for supertall towers needing flashing red aviation rooftop beacon */
  hasBeacon: boolean;
  archetype?: BuildingArchetype;
  roofType?: BuildingRoofType;
  hasPodium?: boolean;
}

export interface HighwaySegment {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
  /** True for segments designated as elevated 3D bridge spans */
  isBridge?: boolean;
}

export interface BridgeSpan {
  x: number;
  z: number;
  length: number;
  width: number;
  yawRad: number;
  style: 'cable_stayed' | 'arch' | 'suspension';
}

export interface InterchangeLoop {
  x: number;
  z: number;
  radius: number;
}

export interface IndustrialZoneLayout {
  warehouses: { x: number; z: number; width: number; depth: number; height: number; yawRad: number }[];
  silos: { x: number; z: number; radius: number; height: number }[];
  containers: { x: number; z: number; yawRad: number; colorIdx: number; layers: number }[];
  cranes: { x: number; z: number; yawRad: number }[];
}

export interface MarinaBoat {
  x: number;
  z: number;
  yawRad: number;
  length: number;
}

export interface WaterfrontPoint {
  x: number;
  z: number;
  /** Local unit normal X, Z pointing perpendicular to river/coast */
  nx: number;
  nz: number;
}

export interface CityLayoutResult {
  centerX: number;
  centerZ: number;
  downtown: CityBuildingInstance[];
  midrise: CityBuildingInstance[];
  suburbs: CityBuildingInstance[];
  beacons: { x: number; z: number; yOffset: number }[];
  highways: HighwaySegment[];
  bridges: BridgeSpan[];
  interchanges: InterchangeLoop[];
  industrial: IndustrialZoneLayout;
  boats: MarinaBoat[];
  suburbTrees: { x: number; z: number; scale: number; tint: number }[];
  metroSmogLevel: number;
  waterSpline: WaterfrontPoint[];
  waterSplineSecondary: WaterfrontPoint[] | null;
}

const SMOG_METRO_LEVELS: Record<string, number> = {
  tokyo: 0.58,
  delhi: 0.85,
  'new delhi': 0.85,
  'los angeles': 0.72,
  cairo: 0.82,
  'mexico city': 0.78,
  london: 0.42,
  shanghai: 0.68,
  beijing: 0.76,
  mumbai: 0.72,
  bangkok: 0.64,
  'são paulo': 0.56,
  'sao paulo': 0.56,
  seoul: 0.52,
  jakarta: 0.66,
  istanbul: 0.48,
  manila: 0.58,
  'new york city': 0.36,
  paris: 0.34,
  houston: 0.46,
  tehran: 0.78,
  karachi: 0.72,
  chengdu: 0.62,
};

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

/**
 * Evaluate the waterfront spline centerline in city-local coordinates (u = along axis, v = lateral).
 */
export function sampleWaterfrontCenterV(wf: WaterfrontSpec, u: number, lateralBias = 0): number {
  if (wf.kind === 'none' || wf.widthM <= 0) return 1e9;
  return (
    wf.offsetM +
    lateralBias +
    Math.sin(u * wf.curveFreq) * wf.curveAmpM +
    Math.cos(u * wf.curveFreq * 0.45 + 0.8) * (wf.curveAmpM * 0.35)
  );
}

function toWaterfrontUV(wf: WaterfrontSpec, lx: number, lz: number): [number, number] {
  const rad = (wf.angleDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  // Rotate so u runs along the river/coastline axis (0 deg => along Z)
  const u = -lx * s + lz * c;
  const v = lx * c + lz * s;
  return [u, v];
}

/** True when a city-local coordinate falls inside the primary (or secondary dual-river) waterfront */
export function isPointInWaterfront(wf: WaterfrontSpec, lx: number, lz: number, padM = 14): boolean {
  if (wf.kind === 'none' || wf.widthM <= 0) return false;
  const [u, v] = toWaterfrontUV(wf, lx, lz);
  const halfW = wf.widthM * 0.5 + padM;
  if (wf.kind === 'dual_river') {
    const v1 = sampleWaterfrontCenterV(wf, u, -245);
    const v2 = sampleWaterfrontCenterV(wf, u, 245);
    return Math.abs(v - v1) < halfW * 0.72 || Math.abs(v - v2) < halfW * 0.72;
  }
  const centerV = sampleWaterfrontCenterV(wf, u, 0);
  if (wf.kind === 'coast' || wf.kind === 'bay') {
    const sign = wf.offsetM < 0 ? -1 : 1;
    // Exclude only the water strip & offshore side near the waterfront band
    if (sign < 0 && v < centerV + halfW * 0.45 && v > centerV - wf.widthM * 1.45) return true;
    if (sign > 0 && v > centerV - halfW * 0.45 && v < centerV + wf.widthM * 1.45) return true;
    return false;
  }
  return Math.abs(v - centerV) < halfW;
}

/** Generate world-space ribbon centerline points for a waterfront body */
function buildSplinePoints(
  wf: WaterfrontSpec,
  centerX: number,
  centerZ: number,
  lateralBias = 0,
  halfSpan = 1750,
  steps = 40,
): WaterfrontPoint[] {
  const rad = (wf.angleDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const pts: WaterfrontPoint[] = [];

  for (let i = 0; i <= steps; i++) {
    const u = -halfSpan + (i / steps) * halfSpan * 2;
    const v = sampleWaterfrontCenterV(wf, u, lateralBias);
    const lx = v * c - u * s;
    const lz = v * s + u * c;
    // Tangent wrt u
    const dvdu =
      Math.cos(u * wf.curveFreq) * wf.curveAmpM * wf.curveFreq -
      Math.sin(u * wf.curveFreq * 0.45 + 0.8) * (wf.curveAmpM * 0.35 * wf.curveFreq * 0.45);
    const tlx = dvdu * c - s;
    const tlz = dvdu * s + c;
    const len = Math.hypot(tlx, tlz) || 1;
    // Unit normal perpendicular to river tangent
    pts.push({
      x: centerX + lx,
      z: centerZ + lz,
      nx: -tlz / len,
      nz: tlx / len,
    });
  }
  return pts;
}

function isInsidePark(bp: CityBlueprint, lx: number, lz: number, pad = 20): boolean {
  if (!bp.park) return false;
  return (
    Math.abs(lx - bp.park.relX) < bp.park.widthM * 0.5 + pad &&
    Math.abs(lz - bp.park.relZ) < bp.park.lengthM * 0.5 + pad
  );
}

function isNearLandmark(bp: CityBlueprint, lx: number, lz: number, minDist = 68): boolean {
  for (const lm of bp.landmarks) {
    if (Math.hypot(lx - lm.relX, lz - lm.relZ) < minDist) return true;
  }
  return false;
}

function isInAirportSafetyCorridor(wx: number, wz: number, runwayHalfL: number): boolean {
  // Protect runway, parallel taxiway, apron & terminal east of runway
  if (wx > -420 && wx < 580 && Math.abs(wz) < runwayHalfL + 260) return true;
  // Protect approach/departure fans along ±Z
  if (Math.abs(wx) < 380 && Math.abs(wz) < runwayHalfL + 1150) return true;
  return false;
}

/** Deterministic string hash for city seeds */
export function hashCityName(city: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < city.length; i++) {
    h ^= city.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

/** Detect highway crossings over a river/waterfront spline and extract bridge span segments */
function extractWaterCrossings(
  seg: HighwaySegment,
  spline: WaterfrontPoint[],
  halfWaterW: number,
  bridgesOut: BridgeSpan[],
  styleSeed: number,
): boolean {
  if (spline.length < 2) return false;
  const dx = seg.x2 - seg.x1;
  const dz = seg.z2 - seg.z1;
  const segLen = Math.hypot(dx, dz);
  if (segLen < halfWaterW * 1.1) return false;

  const samples = 48;
  let enterT = -1;
  let exitT = -1;

  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const sx = seg.x1 + dx * t;
    const sz = seg.z1 + dz * t;
    let minD = Infinity;
    for (let j = 0; j < spline.length; j += 2) {
      const d = Math.hypot(sx - spline[j].x, sz - spline[j].z);
      if (d < minD) minD = d;
    }
    const overWater = minD < halfWaterW + 10;
    if (overWater && enterT < 0) enterT = t;
    if (overWater) exitT = t;
  }

  if (enterT < 0 || exitT <= enterT) return false;
  const spanLen = (exitT - enterT) * segLen;
  if (spanLen < Math.max(55, halfWaterW * 0.9)) return false;

  const midT = (enterT + exitT) * 0.5;
  const cx = seg.x1 + dx * midT;
  const cz = seg.z1 + dz * midT;
  const bridgeLen = Math.max(halfWaterW * 2.25, spanLen + 38);
  const yawRad = Math.atan2(dx, dz);
  const style: BridgeSpan['style'] =
    bridgeLen > 240 ? 'suspension' : styleSeed % 2 === 0 ? 'cable_stayed' : 'arch';

  // Avoid duplicate stacked bridges over the same crossing spot
  for (const b of bridgesOut) {
    if (Math.hypot(b.x - cx, b.z - cz) < 110) return false;
  }

  bridgesOut.push({
    x: cx,
    z: cz,
    length: bridgeLen,
    width: Math.max(15, seg.width + 4),
    yawRad,
    style,
  });
  return true;
}

/**
 * Generates a structured, grid/radial/waterfront-aligned urban fabric layout
 * split into Downtown (setback/tapered/glass skyscrapers with rooftop props),
 * Mid-rise historic/apartment blocks, Suburban pitched-roof subdivisions,
 * Industrial & Port zones, Highway interchanges, real 3D river bridges, and Marina boats.
 */
export function generateCityLayout(
  bp: CityBlueprint,
  runwayHalfL: number,
  seedOverride?: number,
): CityLayoutResult {
  const rand = mulberry32(seedOverride ?? hashCityName(bp.city));
  const centerX = bp.offsetFromRunwayKm.x * 1000;
  const centerZ = bp.offsetFromRunwayKm.z * 1000;

  // Map real-world supertall scale cleanly so 500m-800m landmarks tower nicely over 80-220m downtown cores
  const coreMaxH = Math.max(70, Math.min(265, bp.maxBuildingHeightM * 0.68));
  const density = bp.skylineDensity;
  const isHistoric =
    bp.architecturalPalette === 'limestone_terracotta' ||
    bp.architecturalPalette === 'red_brick_historic' ||
    bp.layoutType === 'radial_european';

  const downtown: CityBuildingInstance[] = [];
  const midrise: CityBuildingInstance[] = [];
  const suburbs: CityBuildingInstance[] = [];
  const beacons: { x: number; z: number; yOffset: number }[] = [];
  const highways: HighwaySegment[] = [];
  const bridges: BridgeSpan[] = [];
  const interchanges: InterchangeLoop[] = [];
  const boats: MarinaBoat[] = [];
  const suburbTrees: { x: number; z: number; scale: number; tint: number }[] = [];
  const industrial: IndustrialZoneLayout = {
    warehouses: [],
    silos: [],
    containers: [],
    cranes: [],
  };

  const wf = bp.waterfront;
  const waterSpline = wf.kind !== 'none' && wf.widthM > 0
    ? buildSplinePoints(wf, centerX, centerZ, wf.kind === 'dual_river' ? -245 : 0)
    : [];
  const waterSplineSecondary = wf.kind === 'dual_river' && wf.widthM > 0
    ? buildSplinePoints(wf, centerX, centerZ, 245)
    : null;

  // Build arterial highway network aligned to city layoutType
  const arteryAngle =
    bp.layoutType === 'grid_manhattan'
      ? (wf.angleDeg * Math.PI) / 180
      : 0;
  if (bp.layoutType === 'radial_european') {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.15;
      highways.push({
        x1: centerX + Math.cos(a) * 140,
        z1: centerZ + Math.sin(a) * 140,
        x2: centerX + Math.cos(a) * 1550,
        z2: centerZ + Math.sin(a) * 1550,
        width: 15,
      });
    }
    // Inner and outer ring boulevards
    for (const [ringR, segs, w] of [[540, 20, 14], [1080, 28, 16]] as const) {
      for (let i = 0; i < segs; i++) {
        const a1 = (i / segs) * Math.PI * 2;
        const a2 = ((i + 1) / segs) * Math.PI * 2;
        highways.push({
          x1: centerX + Math.cos(a1) * ringR,
          z1: centerZ + Math.sin(a1) * ringR,
          x2: centerX + Math.cos(a2) * ringR,
          z2: centerZ + Math.sin(a2) * ringR,
          width: w,
        });
      }
    }
    interchanges.push(
      { x: centerX + 540, z: centerZ + 80, radius: 34 },
      { x: centerX - 540, z: centerZ - 80, radius: 34 },
    );
  } else {
    const c = Math.cos(arteryAngle);
    const s = Math.sin(arteryAngle);
    for (const offset of [-380, 0, 380]) {
      highways.push({
        x1: centerX + offset * c - 1550 * s,
        z1: centerZ + offset * s + 1550 * c,
        x2: centerX + offset * c + 1550 * s,
        z2: centerZ + offset * s - 1550 * c,
        width: offset === 0 ? 18 : 14,
      });
      highways.push({
        x1: centerX - 1550 * c - offset * s,
        z1: centerZ - 1550 * s + offset * c,
        x2: centerX + 1550 * c - offset * s,
        z2: centerZ + 1550 * s + offset * c,
        width: offset === 0 ? 17 : 13,
      });
    }
    interchanges.push(
      { x: centerX + 380 * c, z: centerZ + 380 * s, radius: 36 },
      { x: centerX - 380 * c, z: centerZ - 380 * s, radius: 36 },
    );
  }

  // Detect river/bay/strait crossings along arterial highways -> promote to real 3D bridge spans!
  if (waterSpline.length >= 2 && (wf.kind === 'river' || wf.kind === 'dual_river' || wf.kind === 'bay')) {
    const halfW = wf.kind === 'dual_river' ? wf.widthM * 0.36 : wf.widthM * 0.5;
    highways.forEach((seg, idx) => {
      const crossedPrimary = extractWaterCrossings(seg, waterSpline, halfW, bridges, idx);
      const crossedSecondary =
        waterSplineSecondary && extractWaterCrossings(seg, waterSplineSecondary, halfW, bridges, idx + 1);
      if (crossedPrimary || crossedSecondary) {
        seg.isBridge = true;
      }
    });
  }

  const pushIfValid = (
    lx: number,
    lz: number,
    w: number,
    d: number,
    h: number,
    yawRad: number,
    tier: 'downtown' | 'midrise' | 'suburb',
  ) => {
    const wx = centerX + lx;
    const wz = centerZ + lz;
    if (isInAirportSafetyCorridor(wx, wz, runwayHalfL)) return;
    if (isPointInWaterfront(wf, lx, lz, tier === 'downtown' ? 20 : 14)) return;
    if (isInsidePark(bp, lx, lz, 16)) return;
    if (isNearLandmark(bp, lx, lz, tier === 'downtown' ? 68 : 54)) return;

    const paletteIdx = Math.floor(rand() * 5);
    const hasBeacon = tier === 'downtown' && h >= 110;

    let archetype: BuildingArchetype;
    let roofType: BuildingRoofType;
    let hasPodium = false;

    if (tier === 'downtown') {
      const rArch = rand();
      archetype =
        rArch < 0.38 ? 'tower_setback' : rArch < 0.72 ? 'tower_glass' : 'tower_tapered';
      hasPodium = h >= 58 && rand() < 0.72;
      const rRoof = rand();
      roofType =
        h >= 120 && rRoof < 0.42
          ? 'spire'
          : rRoof < 0.72
            ? 'penthouse'
            : rRoof < 0.90
              ? 'helipad'
              : 'flat';
    } else if (tier === 'midrise') {
      archetype = rand() < 0.35 ? 'mid_courtyard' : 'mid_block';
      roofType = isHistoric
        ? rand() < 0.65
          ? 'terracotta'
          : 'pitched'
        : rand() < 0.32
          ? 'pitched'
          : 'flat';
    } else {
      archetype = 'suburb_house';
      roofType = isHistoric && rand() < 0.58 ? 'terracotta' : 'pitched';
    }

    const item: CityBuildingInstance = {
      x: wx,
      z: wz,
      width: w,
      depth: d,
      height: h,
      yawRad,
      tier,
      paletteIdx,
      hasBeacon,
      archetype,
      roofType,
      hasPodium,
    };

    if (tier === 'downtown') {
      downtown.push(item);
      if (hasBeacon) beacons.push({ x: wx, z: wz, yOffset: h });
    } else if (tier === 'midrise') {
      midrise.push(item);
    } else {
      suburbs.push(item);
      // Add subtle neighborhood lawn/street tree next to suburban homes
      if (rand() < 0.58) {
        const ang = rand() * Math.PI * 2;
        const tx = wx + Math.cos(ang) * (w * 0.75 + 6);
        const tz = wz + Math.sin(ang) * (d * 0.75 + 6);
        if (!isInAirportSafetyCorridor(tx, tz, runwayHalfL)) {
          suburbTrees.push({
            x: tx,
            z: tz,
            scale: 0.65 + rand() * 0.55,
            tint: rand(),
          });
        }
      }
    }
  };

  if (bp.layoutType === 'radial_european') {
    // Concentric historic rings radiating cleanly outward from central monument square
    const rings = [
      { r: 165, count: 16, tier: 'downtown' as const },
      { r: 295, count: 28, tier: 'downtown' as const },
      { r: 445, count: 40, tier: 'midrise' as const },
      { r: 625, count: 52, tier: 'midrise' as const },
      { r: 850, count: 68, tier: 'suburb' as const },
      { r: 1090, count: 76, tier: 'suburb' as const },
    ];
    for (const ring of rings) {
      for (let i = 0; i < ring.count; i++) {
        if (rand() > 0.76 + density * 0.22) continue;
        const angle = (i / ring.count) * Math.PI * 2 + (rand() - 0.5) * 0.05;
        const r = ring.r + (rand() - 0.5) * 24;
        const lx = Math.cos(angle) * r;
        const lz = Math.sin(angle) * r;
        const isCore = ring.tier === 'downtown';
        const h = isCore
          ? 28 + Math.pow(rand(), 1.32) * coreMaxH * 0.78
          : ring.tier === 'midrise'
            ? 16 + rand() * 26
            : 7 + rand() * 10;
        const w = isCore ? 26 + rand() * 20 : ring.tier === 'midrise' ? 28 + rand() * 20 : 14 + rand() * 11;
        const d = isCore ? 22 + rand() * 18 : ring.tier === 'midrise' ? 20 + rand() * 16 : 12 + rand() * 9;
        pushIfValid(lx, lz, w, d, h, -angle + Math.PI * 0.5, ring.tier);
      }
    }
  } else {
    // Road-grid aligned urban avenues (oriented along waterfront or Manhattan spine)
    const gridAngle = (wf.kind !== 'none' ? wf.angleDeg : 8) * (Math.PI / 180);
    const cosG = Math.cos(gridAngle);
    const sinG = Math.sin(gridAngle);
    const spacing = bp.layoutType === 'grid_manhattan' || bp.layoutType === 'dense_highrise_delta' ? 66 : 78;
    const gridHalf = 15;

    for (let gx = -gridHalf; gx <= gridHalf; gx++) {
      for (let gz = -gridHalf; gz <= gridHalf; gz++) {
        const u = gx * spacing + (rand() - 0.5) * 6;
        const v = gz * spacing + (rand() - 0.5) * 6;
        const dist = Math.hypot(u, v);
        if (dist > 1280) continue;

        // Leave clean avenues along main arterial axes
        if (Math.abs(gx) % 6 === 0 && gx !== 0 && rand() < 0.45) continue;
        if (Math.abs(gz) % 6 === 0 && gz !== 0 && rand() < 0.45) continue;

        const lx = u * cosG - v * sinG;
        const lz = u * sinG + v * cosG;

        const coreRatio = Math.max(0, 1 - dist / 460);
        const keepProb = dist < 440 ? 0.64 + density * 0.32 : dist < 840 ? 0.54 + density * 0.30 : 0.44 + density * 0.28;
        if (rand() > keepProb) continue;

        if (dist < 420) {
          const h = 36 + Math.pow(rand(), 1.22) * coreMaxH * (0.48 + coreRatio * 0.58);
          const w = 24 + rand() * 22;
          const d = 22 + rand() * 22;
          pushIfValid(lx, lz, w, d, h, -gridAngle, 'downtown');
        } else if (dist < 820) {
          const midBias = 1 - (dist - 420) / 400;
          const h = 16 + Math.pow(rand(), 1.35) * (42 * midBias + 20);
          pushIfValid(lx, lz, 26 + rand() * 24, 20 + rand() * 22, h, -gridAngle, 'midrise');
        } else {
          // Organized suburban houses (smaller pitched-roof subdivisions, paired along grid)
          const h = 6.5 + rand() * 8.5;
          pushIfValid(lx - 11 * cosG, lz - 11 * sinG, 13 + rand() * 8, 10 + rand() * 7, h, -gridAngle, 'suburb');
          if (rand() < 0.68) {
            pushIfValid(lx + 15 * cosG, lz + 15 * sinG, 12 + rand() * 8, 10 + rand() * 7, 6.0 + rand() * 7.5, -gridAngle, 'suburb');
          }
        }
      }
    }
  }

  // Industrial & Port District along outer edge / waterfront flank
  const indAngle = wf.kind !== 'none' ? (wf.angleDeg * Math.PI) / 180 + Math.PI * 0.5 : 0.6;
  const indCx = centerX + Math.cos(indAngle) * 860;
  const indCz = centerZ + Math.sin(indAngle) * 860;
  const indYaw = -indAngle;

  for (let i = 0; i < 12; i++) {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const ox = (col - 1.5) * 88;
    const oz = (row - 1) * 62;
    const wx = indCx + ox * Math.cos(indYaw) - oz * Math.sin(indYaw);
    const wz = indCz + ox * Math.sin(indYaw) + oz * Math.cos(indYaw);
    if (isInAirportSafetyCorridor(wx, wz, runwayHalfL)) continue;
    if (isPointInWaterfront(wf, wx - centerX, wz - centerZ, 16)) continue;
    industrial.warehouses.push({
      x: wx,
      z: wz,
      width: 56 + rand() * 20,
      depth: 26 + rand() * 14,
      height: 10 + rand() * 5,
      yawRad: indYaw,
    });
  }

  // Cylindrical fuel/grain silos clustered beside industrial zone
  for (let s = 0; s < 8; s++) {
    const sx = indCx + 210 + (s % 4) * 26;
    const sz = indCz - 60 + Math.floor(s / 4) * 26;
    if (isInAirportSafetyCorridor(sx, sz, runwayHalfL)) continue;
    if (isPointInWaterfront(wf, sx - centerX, sz - centerZ, 12)) continue;
    industrial.silos.push({
      x: sx,
      z: sz,
      radius: 8 + rand() * 3,
      height: 22 + rand() * 14,
    });
  }

  // Multi-color shipping containers & dockside gantry cranes along waterfront quay edge
  if (waterSpline.length >= 12) {
    const halfW = wf.kind === 'dual_river' ? wf.widthM * 0.36 : wf.widthM * 0.5;
    for (let i = 4; i < 18 && i < waterSpline.length - 4; i += 3) {
      const wp = waterSpline[i];
      const side = i % 2 === 0 ? 1 : -1;
      const bankX = wp.x + wp.nx * side * (halfW + 14);
      const bankZ = wp.z + wp.nz * side * (halfW + 14);
      if (isInAirportSafetyCorridor(bankX, bankZ, runwayHalfL)) continue;
      const yaw = Math.atan2(wp.nx, wp.nz);

      if (i < 13) {
        // Port gantry crane overlooking water
        industrial.cranes.push({
          x: bankX,
          z: bankZ,
          yawRad: side > 0 ? yaw + Math.PI : yaw,
        });
        // Stacked shipping containers behind the crane
        for (let c = 0; c < 6; c++) {
          const cx = bankX + wp.nx * side * (22 + (c % 2) * 10) - wp.nz * ((c - 2.5) * 14);
          const cz = bankZ + wp.nz * side * (22 + (c % 2) * 10) + wp.nx * ((c - 2.5) * 14);
          if (isInAirportSafetyCorridor(cx, cz, runwayHalfL)) continue;
          industrial.containers.push({
            x: cx,
            z: cz,
            yawRad: yaw + Math.PI * 0.5,
            colorIdx: Math.floor(rand() * 4),
            layers: 1 + Math.floor(rand() * 3),
          });
        }
      } else {
        // Marina boats docked in calm harbor channel opposite industrial cranes
        for (let b = 0; b < 5; b++) {
          const bx = wp.x + wp.nx * side * (halfW - 14 - b * 9) + (rand() - 0.5) * 28;
          const bz = wp.z + wp.nz * side * (halfW - 14 - b * 9) + (rand() - 0.5) * 28;
          boats.push({
            x: bx,
            z: bz,
            yawRad: yaw + (rand() - 0.5) * 0.35,
            length: 10 + rand() * 14,
          });
        }
      }
    }
  }

  // Park trees inside city green-belt park
  if (bp.park) {
    const px = centerX + bp.park.relX;
    const pz = centerZ + bp.park.relZ;
    for (let i = 0; i < 65; i++) {
      const tx = px + (rand() - 0.5) * (bp.park.widthM - 24);
      const tz = pz + (rand() - 0.5) * (bp.park.lengthM - 24);
      if (isInAirportSafetyCorridor(tx, tz, runwayHalfL)) continue;
      suburbTrees.push({
        x: tx,
        z: tz,
        scale: 0.72 + rand() * 0.58,
        tint: rand(),
      });
    }
  }

  const metroSmogLevel =
    SMOG_METRO_LEVELS[bp.city.toLowerCase()] ??
    (density >= 0.85 ? 0.32 : density >= 0.7 ? 0.18 : 0.08);

  return {
    centerX,
    centerZ,
    downtown,
    midrise,
    suburbs,
    beacons,
    highways,
    bridges,
    interchanges,
    industrial,
    boats,
    suburbTrees,
    metroSmogLevel,
    waterSpline,
    waterSplineSecondary,
  };
}
