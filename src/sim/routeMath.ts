/**
 * Pure great-circle route planning, cruise altitude, fuel estimate, 3° glideslope,
 * autopilot LNAV/ALT HOLD control math, landing grader, and scenic route presets.
 * Zero Three.js or DOM dependencies so node:test verifies everything directly.
 */

import type { AircraftSpec } from '../data/aircraftFleet';
import { getAirportByIcao } from '../data/airports';
import { FORESTS_100 } from '../data/forests100';
import { ISRAEL_CITIES } from '../data/israelCities';
import {
  greatCircleBearingDeg,
  greatCircleDistanceNm,
  type AirportRecord,
} from './airportsMath';
import type {
  FlightPlan,
  FlightPlanLeg,
  LandingGrade,
  RouteDepartureState,
  RouteWaypoint,
} from './routeTypes';

const NM_TO_KM = 1.852;
const TAN_3_DEG = Math.tan((3.0 * Math.PI) / 180);
const NM_TO_FT = 6076.12;

export function airportToWaypoint(airport: AirportRecord): RouteWaypoint {
  return {
    id: `ap-${airport.icao}`,
    code: airport.icao,
    name: `${airport.city} (${airport.icao})`,
    kind: 'airport',
    lat: airport.lat,
    lon: airport.lon,
    elevationFt: airport.elevationFt,
    nearestIcao: airport.icao,
  };
}

export function formatEteMmSs(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function computeRecommendedCruiseFt(
  spec: Pick<AircraftSpec, 'cruiseSpeedKts' | 'wingspan' | 'engineType'>,
  totalDistanceNm: number,
): number {
  const isJet = spec.engineType === 'underwing-turbofan' || spec.engineType === 'twin-rear-jet';
  if (!isJet) {
    if (spec.engineType === 'turboprop') {
      return totalDistanceNm < 80 ? 8500 : totalDistanceNm < 220 ? 16000 : 22000;
    }
    return totalDistanceNm < 50 ? 4500 : totalDistanceNm < 120 ? 7500 : 10500;
  }
  if (totalDistanceNm < 90) return 12000;
  if (totalDistanceNm < 200) return 21000;
  if (totalDistanceNm < 400) return 31000;
  return spec.wingspan > 42 ? 38000 : 35000;
}

export function estimateFuelGallons(
  spec: Pick<AircraftSpec, 'engineType' | 'engineCount' | 'massKg'>,
  totalEteSec: number,
): number {
  const hours = Math.max(0.05, totalEteSec / 3600);
  let burnGph = 9.5;
  if (spec.engineType === 'turboprop') burnGph = 95 * spec.engineCount;
  else if (spec.engineType === 'twin-rear-jet') burnGph = 260;
  else if (spec.engineType === 'underwing-turbofan') {
    const scale = Math.max(0.6, Math.min(4.2, spec.massKg / 75000));
    burnGph = 760 * scale;
  }
  // Add 15% climb/reserve buffer
  return Math.round(burnGph * hours * 1.15);
}

export function buildFlightPlan(
  origin: RouteWaypoint,
  intermediateWaypoints: RouteWaypoint[],
  destination: RouteWaypoint,
  spec: Pick<AircraftSpec, 'cruiseSpeedKts' | 'wingspan' | 'engineType' | 'engineCount' | 'massKg'>,
  cruiseAltitudeFt?: number,
  departureState: RouteDepartureState = 'runway',
  title?: string,
): FlightPlan {
  const trimmed = intermediateWaypoints.slice(0, 5);
  const chain: RouteWaypoint[] = [origin, ...trimmed, destination];
  const cruiseKts = Math.max(85, spec.cruiseSpeedKts);

  const legs: FlightPlanLeg[] = [];
  let totalDistanceNm = 0;
  let totalEteSec = 0;

  for (let i = 0; i < chain.length - 1; i++) {
    const from = chain[i];
    const to = chain[i + 1];
    const dNm = greatCircleDistanceNm(from, to);
    const bearingDeg = greatCircleBearingDeg(from, to);
    const eteSec = (dNm / cruiseKts) * 3600;
    legs.push({
      from,
      to,
      distanceNm: dNm,
      distanceKm: dNm * NM_TO_KM,
      bearingDeg,
      eteSec,
    });
    totalDistanceNm += dNm;
    totalEteSec += eteSec;
  }

  const cruise =
    cruiseAltitudeFt && cruiseAltitudeFt >= 1500
      ? Math.round(cruiseAltitudeFt / 500) * 500
      : computeRecommendedCruiseFt(spec, totalDistanceNm);

  return {
    id: `plan-${Date.now()}-${Math.round(totalDistanceNm)}`,
    title,
    origin,
    waypoints: trimmed,
    destination,
    legs,
    totalDistanceNm,
    totalDistanceKm: totalDistanceNm * NM_TO_KM,
    totalEteSec,
    cruiseAltitudeFt: cruise,
    fuelEstimateGal: estimateFuelGallons(spec, totalEteSec),
    departureState,
  };
}

export function swapFlightPlan(
  plan: FlightPlan,
  spec: Pick<AircraftSpec, 'cruiseSpeedKts' | 'wingspan' | 'engineType' | 'engineCount' | 'massKg'>,
): FlightPlan {
  return buildFlightPlan(
    plan.destination,
    plan.waypoints.slice().reverse(),
    plan.origin,
    spec,
    plan.cruiseAltitudeFt,
    plan.departureState,
    plan.title ? `Return: ${plan.title}` : undefined,
  );
}

export function gradeLanding(touchdownFpm: number | null): LandingGrade {
  const abs = Math.abs(touchdownFpm ?? 180);
  if (abs <= 120) return 'Butter';
  if (abs <= 250) return 'Smooth';
  if (abs <= 450) return 'Firm';
  return 'Hard';
}

export function computeOptimalDescentCue(
  distToDestNm: number,
  currentAltFt: number,
  destElevFt: number,
): {
  showGlideslope: boolean;
  targetGlideAltFt: number;
  glideDeltaFt: number;
  recommendedVsFpm: number;
} {
  if (distToDestNm > 20) {
    return {
      showGlideslope: false,
      targetGlideAltFt: currentAltFt,
      glideDeltaFt: 0,
      recommendedVsFpm: 0,
    };
  }
  const targetGlideAltFt = destElevFt + distToDestNm * NM_TO_FT * TAN_3_DEG;
  const glideDeltaFt = currentAltFt - targetGlideAltFt;
  // Standard descent rate approximation: ~5 * groundspeed (~650-900 fpm typical final)
  const recommendedVsFpm = Math.round(
    Math.max(-2200, Math.min(400, -700 - glideDeltaFt * 0.45)),
  );
  return {
    showGlideslope: true,
    targetGlideAltFt: Math.round(targetGlideAltFt),
    glideDeltaFt: Math.round(glideDeltaFt),
    recommendedVsFpm,
  };
}

/** Shortest signed angle delta from current heading to target bearing (-180..+180 deg) */
export function signedHeadingDeltaDeg(currentDeg: number, targetDeg: number): number {
  let d = ((targetDeg - currentDeg + 540) % 360) - 180;
  if (d === -180) d = 180;
  return d;
}

/**
 * Pure autopilot control generator for smooth LNAV heading tracking and ALT HOLD pitch trimming.
 * Returns normalized control inputs matching ControlsInput (`roll`, `pitch` in -1..1).
 */
export function computeAutopilotInputs(params: {
  currentHeadingDeg: number;
  desiredBearingDeg: number;
  currentBankDeg: number;
  currentAltFt: number;
  targetAltFt: number;
  currentPitchDeg: number;
  currentVsiFpm: number;
}): { roll: number; pitch: number; targetBankDeg: number; targetPitchDeg: number } {
  const hdgErr = signedHeadingDeltaDeg(params.currentHeadingDeg, params.desiredBearingDeg);
  const targetBankDeg = Math.max(-24, Math.min(24, hdgErr * 0.85));
  const bankErr = targetBankDeg - params.currentBankDeg;
  const roll = Math.max(-0.55, Math.min(0.55, bankErr * 0.045));

  const altErr = params.targetAltFt - params.currentAltFt;
  const targetVsi = Math.max(-1400, Math.min(1400, altErr * 1.4));
  const vsiErr = targetVsi - params.currentVsiFpm;
  const targetPitchDeg = Math.max(-8, Math.min(10, vsiErr * 0.0055));
  const pitchErr = targetPitchDeg - params.currentPitchDeg;
  // Note: in ControlsInput, +1 pitch pulls nose UP, -1 pushes nose DOWN
  const pitch = Math.max(-0.42, Math.min(0.42, pitchErr * 0.065));

  return { roll, pitch, targetBankDeg, targetPitchDeg };
}

export interface ScenicRouteTemplate {
  title: string;
  origin: RouteWaypoint;
  waypoints: RouteWaypoint[];
  destination: RouteWaypoint;
}

function cityWp(name: string): RouteWaypoint {
  const c = ISRAEL_CITIES.find((x) => x.name === name);
  if (!c) return { id: `cty-${name}`, code: name.slice(0, 3).toUpperCase(), name, kind: 'city', lat: 31.77, lon: 35.21 };
  return {
    id: c.id,
    code: c.name.replace(/[^A-Z]/gi, '').slice(0, 3).toUpperCase(),
    name: c.name,
    kind: 'city',
    lat: c.lat,
    lon: c.lon,
    elevationFt: c.elevationFt,
    nearestIcao: c.nearestIcao,
  };
}

function forestWp(substr: string): RouteWaypoint {
  const f = FORESTS_100.find((x) => x.name.toLowerCase().includes(substr.toLowerCase()));
  if (!f) {
    return { id: 'f-olympic', code: 'HOH', name: 'Olympic Hoh', kind: 'forest', lat: 47.86, lon: -123.93 };
  }
  return {
    id: `fr-${f.nearestIcao}-${f.name.slice(0, 6)}`,
    code: f.nearestIcao,
    name: f.name,
    kind: 'forest',
    lat: f.centerLatLon[0],
    lon: f.centerLatLon[1],
    nearestIcao: f.nearestIcao,
  };
}

export function getScenicRoutes(): ScenicRouteTemplate[] {
  return [
    {
      title: 'Israel Rift Valley Tour',
      origin: airportToWaypoint(getAirportByIcao('LLBG')),
      waypoints: [
        cityWp('Jerusalem'),
        cityWp('Ein Bokek (Dead Sea)'),
        cityWp('Mitzpe Ramon'),
      ],
      destination: airportToWaypoint(getAirportByIcao('LLER')),
    },
    {
      title: 'Northeast Corridor Express',
      origin: airportToWaypoint(getAirportByIcao('KJFK')),
      waypoints: [
        { id: 'wp-hudson', code: 'HUD', name: 'Hudson River', kind: 'custom', lat: 41.4, lon: -73.96, elevationFt: 10 },
      ],
      destination: airportToWaypoint(getAirportByIcao('KBOS')),
    },
    {
      title: 'Pacific Northwest to Golden Gate',
      origin: airportToWaypoint(getAirportByIcao('KSEA')),
      waypoints: [
        { id: 'wp-rainier', code: 'RNR', name: 'Mount Rainier', kind: 'custom', lat: 46.8523, lon: -121.7603, elevationFt: 14411 },
        forestWp('Redwood'),
      ],
      destination: airportToWaypoint(getAirportByIcao('KSFO')),
    },
    {
      title: 'Galilee & Carmel Scenic',
      origin: airportToWaypoint(getAirportByIcao('LLHA')),
      waypoints: [
        cityWp('Nazareth'),
        cityWp('Tiberias'),
        cityWp('Safed'),
      ],
      destination: airportToWaypoint(getAirportByIcao('LLIB')),
    },
    {
      title: 'Alpine Alps Crossing',
      origin: airportToWaypoint(getAirportByIcao('LSZH')),
      waypoints: [
        { id: 'wp-matterhorn', code: 'MTH', name: 'Matterhorn Peak', kind: 'custom', lat: 45.9766, lon: 7.6585, elevationFt: 14692 },
      ],
      destination: airportToWaypoint(getAirportByIcao('LSGG')),
    },
    {
      title: 'Alps to Côte d’Azur',
      origin: airportToWaypoint(getAirportByIcao('LOWI')),
      waypoints: [
        { id: 'wp-zermatt', code: 'ZMT', name: 'Zermatt / Matterhorn', kind: 'city', lat: 46.0207, lon: 7.7491, elevationFt: 5276 },
        { id: 'wp-monaco', code: 'MCO', name: 'Monaco Harbor', kind: 'city', lat: 43.7384, lon: 7.4246, elevationFt: 125 },
      ],
      destination: airportToWaypoint(getAirportByIcao('LFMN')),
    },
    {
      title: 'Atlantic Capitals Hop',
      origin: airportToWaypoint(getAirportByIcao('EGLL')),
      waypoints: [
        { id: 'wp-dover', code: 'DVR', name: 'White Cliffs of Dover', kind: 'city', lat: 51.1279, lon: 1.3134, elevationFt: 26 },
        { id: 'wp-etretat', code: 'ETR', name: 'Etretat Chalk Arches', kind: 'city', lat: 49.7069, lon: 0.206, elevationFt: 33 },
      ],
      destination: airportToWaypoint(getAirportByIcao('LFPG')),
    },
    {
      title: 'Mediterranean Classic',
      origin: airportToWaypoint(getAirportByIcao('LIRF')),
      waypoints: [
        { id: 'wp-naples', code: 'NAP', name: 'Naples & Vesuvius', kind: 'city', lat: 40.8518, lon: 14.2681, elevationFt: 56 },
        { id: 'wp-santorini', code: 'JTR', name: 'Santorini Caldera', kind: 'city', lat: 36.4166, lon: 25.4324, elevationFt: 820 },
      ],
      destination: airportToWaypoint(getAirportByIcao('LGAV')),
    },
  ];
}

export function pickRandomScenicRoute(excludeTitle?: string): ScenicRouteTemplate {
  const all = getScenicRoutes();
  const candidates = excludeTitle ? all.filter((r) => r.title !== excludeTitle) : all;
  return candidates[Math.floor(Math.random() * candidates.length)] ?? all[0];
}
