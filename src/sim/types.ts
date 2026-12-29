export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type CameraMode = 'chase' | 'cockpit' | 'wing' | 'orbit';

export type DifficultyMode = 'arcade' | 'realistic';

export type FlightPreset = 'runway' | 'approach' | 'cruise';

export type TerrainMode = 'auto' | 'procedural';

export type TerrainSourceStatus = 'loading' | 'dem' | 'fallback' | 'procedural';

export type { ActiveNavTelemetry, RouteWaypoint } from './routeTypes';
import type { ActiveNavTelemetry, RouteWaypoint } from './routeTypes';
export type { FuelMode, FuelTelemetry, FuelUnit } from './fuelMath';
import type { FuelMode, FuelTelemetry } from './fuelMath';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface ControlsInput {
  /** -1 = nose down (W/Up), +1 = nose up (S/Down) */
  pitch: number;
  /** -1 = roll left (A/Left), +1 = roll right (D/Right) */
  roll: number;
  /** -1 = yaw left (Q), +1 = yaw right (E) */
  yaw: number;
  /** -1 = throttle decrease, 0 = hold, +1 = throttle increase */
  throttleDelta: number;
  brakes: boolean;
}

export interface ControlSurfaces {
  elevator: number; // -1..1
  aileron: number;  // -1..1
  rudder: number;   // -1..1
  flaps: number;    // 0, 0.5, 1
}

export interface FlightEvent {
  type: 'touchdown' | 'crash' | 'gear' | 'flaps' | 'flameout';
  intensity: number; // e.g., impact speed m/s for touchdown/crash
  reason?: string;
}

export interface FlightState {
  position: Vec3;
  velocity: Vec3;
  orientation: Quat;
  /** Local angular velocity (rad/s): x=pitch, y=yaw, z=roll */
  angularVelocity: Vec3;
  throttle: number; // 0..1
  rpm: number; // 0..2700
  propAngle: number; // radians
  gearDown: boolean;
  gearDeploy: number; // 0 (retracted) .. 1 (deployed)
  flapsIndex: number; // 0 = UP, 1 = T/O (15°), 2 = LDG (35°)
  flapsDeploy: number; // 0..1
  brakes: boolean;
  onGround: boolean;
  stallWarning: boolean;
  groundEffect: number; // 0..1
  gLoad: number; // vertical G factor
  aoaDeg: number; // angle of attack in degrees
  airspeedMs: number;
  verticalSpeedMs: number;
  aglMeters: number;
  headingDeg: number; // 0..360 (North = 0 / 360)
  pitchDeg: number;
  bankDeg: number; // + right wing down
  surfaces: ControlSurfaces;
  distanceNm: number;
  flightTimeSec: number;
  maxAltitudeFt: number;
  maxSpeedKts: number;
  lastTouchdownFpm: number | null;
  crashed: boolean;
  crashReason: string;
  fuelKg: number;
  fuelCapacityKg: number;
  fuelTankCenterKg: number;
  fuelTankLeftKg: number;
  fuelTankRightKg: number;
  fuelMode: FuelMode;
  crossfeedOn: boolean;
  fuelFlowKgPerHr: number;
  flameout: boolean;
  grossWeightKg: number;
}

export interface AtmosphereSettings {
  /** Hour of day 0..24 (e.g., 6.5 sunrise, 12.5 noon, 17.8 golden hour, 22.5 night) */
  timeOfDay: number;
  /** 0..1 */
  cloudDensity: number;
  /** 0..1 */
  fogDensity: number;
  /** 0..1 (0 Spring, 0.33 Summer, 0.68 Autumn, 1.0 Winter) */
  season: number;
  /** 0..1 instanced tree forest density */
  forestDensity: number;
}

export interface TelemetrySnapshot {
  airspeedKts: number;
  altitudeFt: number;
  aglFt: number;
  verticalSpeedFpm: number;
  headingDeg: number;
  pitchDeg: number;
  bankDeg: number;
  throttlePct: number;
  rpm: number;
  gLoad: number;
  aoaDeg: number;
  gearDown: boolean;
  gearDeploy: number;
  flapsIndex: number;
  brakes: boolean;
  onGround: boolean;
  stallWarning: boolean;
  overSpeed: boolean;
  terrainWarning: boolean;
  rotatePrompt: boolean;
  cameraMode: CameraMode;
  difficulty: DifficultyMode;
  distanceNm: number;
  flightTimeSec: number;
  maxAltitudeFt: number;
  maxSpeedKts: number;
  lastTouchdownFpm: number | null;
  crashReason: string;
  fps: number;
  muted: boolean;
  posX: number;
  posZ: number;
  airportIcao: string;
  aircraftId: string;
  retractableGear: boolean;
  fbwAssist: boolean;
  vneKts: number;
  stallSpeedKts: number;
  headingOffsetDeg: number;
  terrainMode: TerrainMode;
  terrainSource: TerrainSourceStatus;
  aircraftLat?: number;
  aircraftLon?: number;
  activeCityName?: string | null;
  routeTargetName?: string | null;
  routeBearingDeg?: number | null;
  routeDistanceKm?: number | null;
  nav?: ActiveNavTelemetry;
  routeWaypoints?: RouteWaypoint[];
  fuel?: FuelTelemetry;
}
