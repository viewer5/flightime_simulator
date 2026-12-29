/**
 * Shared types for the interactive Route Planner, Waypoints, 3D Visual Guidance,
 * Autopilot (LNAV / ALT HOLD), and Flight Completion Debrief.
 * Zero Three.js or DOM dependencies.
 */

export type WaypointKind = 'airport' | 'city' | 'forest' | 'custom';

export type RouteDepartureState = 'runway' | 'enroute' | 'approach8nm';

export type LandingGrade = 'Butter' | 'Smooth' | 'Firm' | 'Hard';

export interface RouteWaypoint {
  id: string;
  code: string;
  name: string;
  kind: WaypointKind;
  lat: number;
  lon: number;
  elevationFt?: number;
  nearestIcao?: string;
}

export interface FlightPlanLeg {
  from: RouteWaypoint;
  to: RouteWaypoint;
  distanceNm: number;
  distanceKm: number;
  bearingDeg: number;
  eteSec: number;
}

export interface FlightPlan {
  id: string;
  title?: string;
  origin: RouteWaypoint;
  waypoints: RouteWaypoint[];
  destination: RouteWaypoint;
  legs: FlightPlanLeg[];
  totalDistanceNm: number;
  totalDistanceKm: number;
  totalEteSec: number;
  cruiseAltitudeFt: number;
  fuelEstimateGal: number;
  departureState: RouteDepartureState;
}

export interface ActiveNavTelemetry {
  active: boolean;
  routeTitle: string;
  routeSummary: string;
  nextLabel: string;
  nextCode: string;
  nextKind: WaypointKind;
  nextLat: number;
  nextLon: number;
  legIndex: number;
  totalLegs: number;
  distanceToNextNm: number;
  distanceToDestNm: number;
  bearingDeg: number;
  eteNextSec: number;
  targetCruiseAltFt: number;
  showGlideslope: boolean;
  targetGlideAltFt: number;
  glideDeltaFt: number;
  recommendedVsFpm: number;
  autopilotOn: boolean;
  approachAlert: boolean;
  gatesVisible: boolean;
  completed: boolean;
  completedSummary?: {
    routeFlown: string;
    totalTimeSec: number;
    maxAltitudeFt: number;
    touchdownFpm: number | null;
    landingGrade: LandingGrade | null;
    completedBy: 'touchdown' | 'overflight';
  };
}
