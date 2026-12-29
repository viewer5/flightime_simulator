/**
 * Pure decoupled fuel, tank balance, weight, endurance, and diversion math.
 * Zero Three.js or DOM imports so it runs cleanly in Node tests and Vite builds.
 */

import type { AircraftSpec } from '../data/aircraftFleet';
import { greatCircleDistanceNm, type AirportRecord } from './airportsMath';

export type FuelMode = 'realistic' | 'unlimited';

export type FuelUnit = 'kg' | 'lbs';

export const JET_A_KG_PER_GAL = 3.04;
export const AVGAS_KG_PER_GAL = 2.72;
export const KG_TO_LBS = 2.20462;
export const DEFAULT_FUEL_PCT = 65;

export interface ResolvedFuelSpec {
  fuelCapacityKg: number;
  baseFuelBurnKgPerHr: number;
  emptyWeightKg: number;
  maxTakeoffWeightKg: number;
  hasCenterTank: boolean;
  kgPerGal: number;
  referenceWeightKg: number;
}

export interface FuelTankState {
  fuelKg: number;
  fuelCapacityKg: number;
  fuelTankCenterKg: number;
  fuelTankLeftKg: number;
  fuelTankRightKg: number;
}

export interface FuelPlanSummary {
  tripFuelKg: number;
  tripFuelGal: number;
  reserveFuelKg: number;
  reserveMinutes: number;
  requiredFuelKg: number;
  requiredFuelPct: number;
  recommendedFuelPct: number;
  currentFuelKg: number;
  enduranceHours: number;
  maxRangeNm: number;
  routeRangeNm: number;
  exceedsMaxRange: boolean;
  exceedsCurrentFuel: boolean;
  autoFillPct: number;
}

export interface FuelTelemetry {
  mode: FuelMode;
  fuelKg: number;
  fuelCapacityKg: number;
  fuelPct: number;
  centerTankPct: number;
  leftTankPct: number;
  rightTankPct: number;
  tankImbalanceKg: number;
  crossfeedOn: boolean;
  fuelFlowKgPerHr: number;
  fuelFlowGalPerHr: number;
  enduranceHours: number;
  grossWeightKg: number;
  emptyWeightKg: number;
  maxTakeoffWeightKg: number;
  lowFuel: boolean;
  criticalFuel: boolean;
  flameout: boolean;
  refuelling: boolean;
  refuelProgressPct: number;
  canRefuel: boolean;
  diversionIcaos: string[];
  hasCenterTank: boolean;
  kgPerGal: number;
}

export interface TankCapacities {
  centerCapKg: number;
  leftCapKg: number;
  rightCapKg: number;
}

export function resolveFuelSpec(spec?: AircraftSpec): ResolvedFuelSpec {
  if (!spec) {
    return {
      fuelCapacityKg: 250,
      baseFuelBurnKgPerHr: 51,
      emptyWeightKg: 1068,
      maxTakeoffWeightKg: 1633,
      hasCenterTank: false,
      kgPerGal: AVGAS_KG_PER_GAL,
      referenceWeightKg: 1068 + 0.65 * 250,
    };
  }
  const fuelCapacityKg = Math.max(80, spec.fuelCapacityKg ?? Math.round(spec.massKg * 0.2));
  const baseFuelBurnKgPerHr = Math.max(12, spec.baseFuelBurnKgPerHr ?? Math.round(fuelCapacityKg * 0.22));
  const emptyWeightKg = Math.max(400, spec.emptyWeightKg ?? Math.round(spec.massKg * 0.65));
  const maxTakeoffWeightKg = Math.max(
    emptyWeightKg + fuelCapacityKg,
    spec.maxTakeoffWeightKg ?? spec.massKg,
  );
  const isJetOrTurboprop = spec.engineType !== 'prop';
  const hasCenterTank =
    spec.engineCount >= 2 && (spec.engineType === 'underwing-turbofan' || spec.fuelCapacityKg >= 12000);
  return {
    fuelCapacityKg,
    baseFuelBurnKgPerHr,
    emptyWeightKg,
    maxTakeoffWeightKg,
    hasCenterTank,
    kgPerGal: isJetOrTurboprop ? JET_A_KG_PER_GAL : AVGAS_KG_PER_GAL,
    referenceWeightKg: emptyWeightKg + (DEFAULT_FUEL_PCT / 100) * fuelCapacityKg,
  };
}

export function getTankCapacities(fuelCapacityKg: number, hasCenterTank: boolean): TankCapacities {
  if (!hasCenterTank) {
    const wing = fuelCapacityKg * 0.5;
    return { centerCapKg: 0, leftCapKg: wing, rightCapKg: wing };
  }
  const centerCapKg = fuelCapacityKg * 0.34;
  const wingCapKg = (fuelCapacityKg - centerCapKg) * 0.5;
  return { centerCapKg, leftCapKg: wingCapKg, rightCapKg: wingCapKg };
}

export function createFuelTanksFromPct(
  spec: AircraftSpec | undefined,
  pct: number = DEFAULT_FUEL_PCT,
): FuelTankState {
  const f = resolveFuelSpec(spec);
  const clampedPct = Math.max(0, Math.min(100, pct));
  const totalKg = (clampedPct / 100) * f.fuelCapacityKg;
  const caps = getTankCapacities(f.fuelCapacityKg, f.hasCenterTank);

  if (!f.hasCenterTank) {
    return {
      fuelKg: totalKg,
      fuelCapacityKg: f.fuelCapacityKg,
      fuelTankCenterKg: 0,
      fuelTankLeftKg: totalKg * 0.5,
      fuelTankRightKg: totalKg * 0.5,
    };
  }

  // Fill wing tanks first up to capacity, remainder goes into center tank (real-world loading order)
  const wingTotalCap = caps.leftCapKg + caps.rightCapKg;
  const wingLoad = Math.min(totalKg, wingTotalCap);
  const centerLoad = Math.max(0, totalKg - wingLoad);
  return {
    fuelKg: totalKg,
    fuelCapacityKg: f.fuelCapacityKg,
    fuelTankCenterKg: centerLoad,
    fuelTankLeftKg: wingLoad * 0.5,
    fuelTankRightKg: wingLoad * 0.5,
  };
}

/**
 * Compute live dynamic fuel burn rate (kg/hr).
 * Accounts for throttle setting, air density/altitude efficiency, and flaps/gear drag penalty.
 */
export function computeFuelBurnRateKgPerHr(
  spec: AircraftSpec | undefined,
  throttle: number,
  altitudeM: number,
  flapsDeploy: number,
  gearDeploy: number,
  flameout = false,
): number {
  if (flameout) return 0;
  const f = resolveFuelSpec(spec);
  const thr = Math.max(0, Math.min(1, throttle));
  // Idle consumes ~12% of cruise burn; full takeoff power consumes ~142%
  const throttleFactor = 0.12 + 0.88 * Math.pow(thr, 1.32) * 1.48;
  // High-altitude cruise is significantly more fuel-efficient (lower air density)
  const densityRatio = Math.exp(-Math.max(0, altitudeM) / 14500);
  const isJet = spec && (spec.engineType === 'twin-rear-jet' || spec.engineType === 'underwing-turbofan');
  const altitudeFactor = isJet
    ? Math.max(0.56, Math.min(1.08, 0.52 + 0.52 * densityRatio))
    : Math.max(0.68, Math.min(1.04, 0.64 + 0.38 * densityRatio));
  // Flaps & extended retractable gear add aerodynamic drag -> more burn
  const retractable = spec?.retractableGear ?? true;
  const dragFactor = 1 + flapsDeploy * 0.16 + (retractable ? gearDeploy * 0.11 : 0);

  return Math.max(0, f.baseFuelBurnKgPerHr * throttleFactor * altitudeFactor * dragFactor);
}

/**
 * Burn fuel from center tank first (for multi-tank airliners/bizjets), then wing tanks evenly.
 * If crossfeed is on, equalizes left and right tanks smoothly.
 */
export function burnFuelTanks(
  state: FuelTankState,
  burnKg: number,
  hasCenterTank: boolean,
  crossfeedOn: boolean,
): FuelTankState {
  let center = Math.max(0, state.fuelTankCenterKg);
  let left = Math.max(0, state.fuelTankLeftKg);
  let right = Math.max(0, state.fuelTankRightKg);
  let remainingToBurn = Math.max(0, burnKg);

  // Subtle natural asymmetry when flying without crossfeed on multi-engine aircraft only if already uneven
  if (crossfeedOn && Math.abs(left - right) > 0.01) {
    const avg = (left + right) * 0.5;
    left = avg;
    right = avg;
  }

  if (hasCenterTank && center > 0 && remainingToBurn > 0) {
    const takeCenter = Math.min(center, remainingToBurn);
    center -= takeCenter;
    remainingToBurn -= takeCenter;
  }

  if (remainingToBurn > 0) {
    const wingSum = left + right;
    if (wingSum <= remainingToBurn) {
      left = 0;
      right = 0;
    } else if (crossfeedOn) {
      const avg = (wingSum - remainingToBurn) * 0.5;
      left = avg;
      right = avg;
    } else {
      const half = remainingToBurn * 0.5;
      if (left < half) {
        const deficit = half - left;
        left = 0;
        right = Math.max(0, right - half - deficit);
      } else if (right < half) {
        const deficit = half - right;
        right = 0;
        left = Math.max(0, left - half - deficit);
      } else {
        left -= half;
        right -= half;
      }
    }
  }

  const total = Math.max(0, Math.min(state.fuelCapacityKg, center + left + right));
  return {
    fuelKg: total,
    fuelCapacityKg: state.fuelCapacityKg,
    fuelTankCenterKg: center,
    fuelTankLeftKg: left,
    fuelTankRightKg: right,
  };
}

export function computeWeightRatio(spec: AircraftSpec | undefined, fuelKg: number, mode: FuelMode): number {
  if (mode === 'unlimited') return 1;
  const f = resolveFuelSpec(spec);
  const gross = f.emptyWeightKg + Math.max(0, fuelKg);
  return Math.max(0.76, Math.min(1.38, gross / Math.max(1, f.referenceWeightKg)));
}

export function computeFuelPlan(
  spec: AircraftSpec | undefined,
  totalDistanceNm: number,
  currentFuelPct: number,
): FuelPlanSummary {
  const f = resolveFuelSpec(spec);
  const cruiseSpeedKts = spec?.cruiseSpeedKts ?? 180;
  const isAirlinerOrJet = (spec?.engineType ?? 'prop') === 'underwing-turbofan' || (spec?.engineType ?? 'prop') === 'twin-rear-jet';
  const reserveMinutes = isAirlinerOrJet ? 45 : 30;
  const tripHours = Math.max(0, totalDistanceNm) / Math.max(60, cruiseSpeedKts);
  // Efficient high-altitude cruise burn ~82% of base sea-level-ish rating
  const effectiveCruiseBurn = f.baseFuelBurnKgPerHr * 0.85;
  const tripFuelKg = tripHours * effectiveCruiseBurn;
  const reserveFuelKg = (reserveMinutes / 60) * effectiveCruiseBurn;
  const requiredFuelKg = tripFuelKg + reserveFuelKg;

  const clampedPct = Math.max(0, Math.min(100, currentFuelPct));
  const currentFuelKg = (clampedPct / 100) * f.fuelCapacityKg;
  const enduranceHours = currentFuelKg / Math.max(1, effectiveCruiseBurn);
  const maxRangeNm = (f.fuelCapacityKg / Math.max(1, effectiveCruiseBurn)) * cruiseSpeedKts;
  const requiredFuelPct = (requiredFuelKg / Math.max(1, f.fuelCapacityKg)) * 100;
  const recommendedFuelPct = Math.min(100, Math.max(15, Math.ceil(requiredFuelPct)));

  return {
    tripFuelKg,
    tripFuelGal: tripFuelKg / f.kgPerGal,
    reserveFuelKg,
    reserveMinutes,
    requiredFuelKg,
    requiredFuelPct,
    recommendedFuelPct,
    currentFuelKg,
    enduranceHours,
    maxRangeNm,
    routeRangeNm: totalDistanceNm,
    exceedsMaxRange: requiredFuelKg > f.fuelCapacityKg,
    exceedsCurrentFuel: requiredFuelKg > currentFuelKg,
    autoFillPct: Math.min(100, Math.max(10, Math.ceil((requiredFuelKg / f.fuelCapacityKg) * 100))),
  };
}

export function computeNearestDiversionAirports(
  lat: number,
  lon: number,
  airports: AirportRecord[],
  count = 3,
): { icao: string; distanceNm: number }[] {
  return airports
    .map((a) => ({
      icao: a.icao,
      distanceNm: greatCircleDistanceNm({ lat, lon }, { lat: a.lat, lon: a.lon }),
    }))
    .sort((a, b) => a.distanceNm - b.distanceNm)
    .slice(0, count);
}

export function formatEnduranceHhMm(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) return '00:00';
  const totalMin = Math.round(hours * 60);
  const hh = Math.floor(totalMin / 60);
  const mm = totalMin % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function formatFuelWeight(kg: number, unit: FuelUnit): string {
  const val = unit === 'lbs' ? kg * KG_TO_LBS : kg;
  if (val >= 1000) return `${Math.round(val).toLocaleString()} ${unit}`;
  return `${val.toFixed(val < 100 ? 1 : 0)} ${unit}`;
}
