/**
 * Pure decoupled fixed-timestep flight aerodynamics engine.
 * Parameterized for all 16 aircraft (GA trainers, bizjets, regional, Airbus FBW, Boeing)
 * while preserving exact default constants when no AircraftSpec is supplied.
 *
 * Right-handed Y-up coordinate system:
 *  - Nose forward: -Z
 *  - Right wing:   +X
 *  - Canopy up:    +Y
 */

import type { AircraftSpec } from '../data/aircraftFleet';
import {
  RUNWAY_HALF_L,
  SEA_LEVEL,
  getActiveRunwayElevation,
  getActiveTerrainConfig,
  isOnRunway,
  terrainHeightAt,
} from './terrainMath';
import {
  DEFAULT_FUEL_PCT,
  burnFuelTanks,
  computeFuelBurnRateKgPerHr,
  computeWeightRatio,
  createFuelTanksFromPct,
  resolveFuelSpec,
  type FuelMode,
} from './fuelMath';
import type {
  ControlsInput,
  DifficultyMode,
  FlightEvent,
  FlightPreset,
  FlightState,
  Quat,
  TelemetrySnapshot,
  Vec3,
} from './types';

export const AIRCRAFT_CONSTANTS = {
  massKg: 1150,
  wingAreaM2: 14.8,
  wingspanM: 11.4,
  gearHeightM: 1.55,
  maxThrustN: 6850,
  cruiseSpeedMs: 62, // ~120 kts
  stallSpeedMs: 26, // ~51 kts clean
  vneMs: 108, // ~210 kts never-exceed
  rhoSeaLevel: 1.225,
  gravity: 9.81,
  maxRpm: 2700,
  idleRpm: 720,
} as const;

export const MS_TO_KTS = 1.94384;
export const M_TO_FT = 3.28084;
export const MS_TO_FPM = 196.85;
export const M_TO_NM = 1 / 1852;
const KTS_TO_MS = 1 / MS_TO_KTS;

// --- Pure lightweight vector / quaternion helpers (zero external deps) ---
function vAdd(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

function vScale(a: Vec3, s: number): Vec3 {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}

function vDot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function vLen(a: Vec3): number {
  return Math.hypot(a.x, a.y, a.z);
}

function qMul(a: Quat, b: Quat): Quat {
  return {
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
  };
}

function qNormalize(q: Quat): Quat {
  const l = Math.hypot(q.x, q.y, q.z, q.w) || 1;
  return { x: q.x / l, y: q.y / l, z: q.z / l, w: q.w / l };
}

function qFromAxisAngle(axis: Vec3, angle: number): Quat {
  const half = angle * 0.5;
  const s = Math.sin(half);
  return { x: axis.x * s, y: axis.y * s, z: axis.z * s, w: Math.cos(half) };
}

export function qFromEulerYXZ(pitch: number, yaw: number, roll: number): Quat {
  const qY = qFromAxisAngle({ x: 0, y: 1, z: 0 }, yaw);
  const qX = qFromAxisAngle({ x: 1, y: 0, z: 0 }, pitch);
  const qZ = qFromAxisAngle({ x: 0, y: 0, z: 1 }, roll);
  return qNormalize(qMul(qMul(qY, qX), qZ));
}

export function rotateByQuat(q: Quat, v: Vec3): Vec3 {
  const ix = q.w * v.x + q.y * v.z - q.z * v.y;
  const iy = q.w * v.y + q.z * v.x - q.x * v.z;
  const iz = q.w * v.z + q.x * v.y - q.y * v.x;
  const iw = -q.x * v.x - q.y * v.y - q.z * v.z;

  return {
    x: ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y,
    y: iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z,
    z: iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x,
  };
}

function invRotateByQuat(q: Quat, v: Vec3): Vec3 {
  return rotateByQuat({ x: -q.x, y: -q.y, z: -q.z, w: q.w }, v);
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

interface AeroParams {
  massKg: number;
  wingAreaM2: number;
  wingspanM: number;
  gearHeightM: number;
  maxThrustN: number;
  cruiseSpeedMs: number;
  stallSpeedMs: number;
  vneMs: number;
  maxRollRate: number;
  maxPitchRate: number;
  inertiaScale: number;
  fbwAssist: boolean;
  retractableGear: boolean;
}

function resolveAero(spec?: AircraftSpec): AeroParams {
  if (!spec) {
    return {
      massKg: AIRCRAFT_CONSTANTS.massKg,
      wingAreaM2: AIRCRAFT_CONSTANTS.wingAreaM2,
      wingspanM: AIRCRAFT_CONSTANTS.wingspanM,
      gearHeightM: AIRCRAFT_CONSTANTS.gearHeightM,
      maxThrustN: AIRCRAFT_CONSTANTS.maxThrustN,
      cruiseSpeedMs: AIRCRAFT_CONSTANTS.cruiseSpeedMs,
      stallSpeedMs: AIRCRAFT_CONSTANTS.stallSpeedMs,
      vneMs: AIRCRAFT_CONSTANTS.vneMs,
      maxRollRate: 1.28,
      maxPitchRate: 1.05,
      inertiaScale: 1,
      fbwAssist: false,
      retractableGear: true,
    };
  }
  const cruiseMs = spec.cruiseSpeedKts * KTS_TO_MS;
  const stallMs = spec.stallSpeedKts * KTS_TO_MS;
  // Slightly boost gameplay thrust-to-weight so heavy jets accelerate comfortably on 2-2.6km runways
  const boostedThrust = Math.max(spec.maxThrustN, spec.massKg * 9.81 * 0.44);
  return {
    massKg: spec.massKg,
    wingAreaM2: spec.wingAreaM2,
    wingspanM: spec.wingspan,
    gearHeightM: spec.gearHeightM,
    maxThrustN: boostedThrust,
    cruiseSpeedMs: cruiseMs,
    stallSpeedMs: stallMs,
    vneMs: spec.vneKts * KTS_TO_MS,
    maxRollRate: spec.maxRollRate,
    maxPitchRate: spec.maxPitchRate,
    inertiaScale: spec.inertiaScale,
    fbwAssist: spec.fbwAssist,
    retractableGear: spec.retractableGear,
  };
}

/** Extract heading (0..360), pitch (-90..90), bank (+ right wing down, -180..180) */
export function extractAttitudeDeg(q: Quat): { headingDeg: number; pitchDeg: number; bankDeg: number } {
  const fwd = rotateByQuat(q, { x: 0, y: 0, z: -1 });
  const right = rotateByQuat(q, { x: 1, y: 0, z: 0 });
  const up = rotateByQuat(q, { x: 0, y: 1, z: 0 });

  const pitchRad = Math.asin(clamp(fwd.y, -1, 1));
  const pitchDeg = (pitchRad * 180) / Math.PI;

  let headingDeg = (Math.atan2(fwd.x, -fwd.z) * 180) / Math.PI;
  if (headingDeg < 0) headingDeg += 360;

  const bankRad = Math.atan2(-right.y, up.y);
  const bankDeg = (bankRad * 180) / Math.PI;

  return { headingDeg, pitchDeg, bankDeg };
}

/** Create initial aircraft state for each quick-start preset */
export function createInitialFlightState(
  preset: FlightPreset = 'runway',
  spec?: AircraftSpec,
  options?: { initialFuelPct?: number; fuelMode?: FuelMode },
): FlightState {
  const aero = resolveAero(spec);
  const fuelSpec = resolveFuelSpec(spec);
  const initialFuelPct = options?.initialFuelPct ?? DEFAULT_FUEL_PCT;
  const fuelMode: FuelMode = options?.fuelMode ?? 'realistic';
  const tanks = createFuelTanksFromPct(spec, initialFuelPct);
  const baseFuelFields = {
    fuelKg: tanks.fuelKg,
    fuelCapacityKg: tanks.fuelCapacityKg,
    fuelTankCenterKg: tanks.fuelTankCenterKg,
    fuelTankLeftKg: tanks.fuelTankLeftKg,
    fuelTankRightKg: tanks.fuelTankRightKg,
    fuelMode,
    crossfeedOn: false,
    fuelFlowKgPerHr: 0,
    flameout: fuelMode === 'realistic' && tanks.fuelKg <= 0.01,
    grossWeightKg: fuelSpec.emptyWeightKg + tanks.fuelKg,
  };
  const cfg = getActiveTerrainConfig();
  const rwyElev = getActiveRunwayElevation();
  const halfL = cfg.isDefaultCoastal ? RUNWAY_HALF_L : cfg.runwayHalfL;
  const headingOffset = cfg.isDefaultCoastal ? 0 : cfg.primaryRunwayHeading;

  if (preset === 'approach') {
    const isJet = aero.cruiseSpeedMs > 120;
    const distFromThreshold = spec ? (isJet ? 2900 : 1800) : 1650;
    const approachSpeed = spec ? Math.max(aero.stallSpeedMs * 1.32, 38) : 42;
    const elevGain = spec ? Math.round(distFromThreshold * Math.tan((3.0 * Math.PI) / 180) + 18) : 112;
    const descentRate = -approachSpeed * Math.sin((3.0 * Math.PI) / 180);
    const pitch = (-2.2 * Math.PI) / 180;
    const orientation = qFromEulerYXZ(pitch, 0, 0);
    return {
      position: { x: 0, y: rwyElev + elevGain, z: halfL + distFromThreshold },
      velocity: { x: 0, y: descentRate, z: -approachSpeed },
      orientation,
      angularVelocity: { x: 0, y: 0, z: 0 },
      throttle: 0.42,
      rpm: 1620,
      propAngle: 0,
      gearDown: true,
      gearDeploy: 1,
      flapsIndex: 1,
      flapsDeploy: 0.5,
      brakes: false,
      onGround: false,
      stallWarning: false,
      groundEffect: 0,
      gLoad: 1,
      aoaDeg: 3.1,
      airspeedMs: approachSpeed,
      verticalSpeedMs: descentRate,
      aglMeters: elevGain,
      headingDeg: headingOffset % 360,
      pitchDeg: -2.2,
      bankDeg: 0,
      surfaces: { elevator: 0, aileron: 0, rudder: 0, flaps: 0.5 },
      distanceNm: 0,
      flightTimeSec: 0,
      maxAltitudeFt: (rwyElev + elevGain) * M_TO_FT,
      maxSpeedKts: approachSpeed * MS_TO_KTS,
      lastTouchdownFpm: null,
      crashed: false,
      crashReason: '',
      ...baseFuelFields,
    };
  }

  if (preset === 'cruise') {
    const speed = spec ? Math.min(aero.cruiseSpeedMs * 0.62, 165) : 64;
    const yaw = -0.18;
    const orientation = qFromEulerYXZ(0.015, yaw, 0);
    const fwd = rotateByQuat(orientation, { x: 0, y: 0, z: -1 });
    const startY = rwyElev + (spec && spec.wingspan > 30 ? 382 : 227);
    const startZ = spec && spec.wingspan > 30 ? halfL + 1200 : 980;
    const startX = cfg.hasOcean ? -340 : 120;
    const groundAtStart = Math.max(SEA_LEVEL, terrainHeightAt(startX, startZ));
    const safeStartY = Math.max(startY, groundAtStart + 140);
    return {
      position: { x: startX, y: safeStartY, z: startZ },
      velocity: vScale(fwd, speed),
      orientation,
      angularVelocity: { x: 0, y: 0, z: 0 },
      throttle: 0.72,
      rpm: 2240,
      propAngle: 0,
      gearDown: !aero.retractableGear,
      gearDeploy: aero.retractableGear ? 0 : 1,
      flapsIndex: 0,
      flapsDeploy: 0,
      brakes: false,
      onGround: false,
      stallWarning: false,
      groundEffect: 0,
      gLoad: 1,
      aoaDeg: 1.8,
      airspeedMs: speed,
      verticalSpeedMs: 0,
      aglMeters: safeStartY - groundAtStart,
      headingDeg: (((-yaw * 180) / Math.PI + headingOffset) % 360 + 360) % 360,
      pitchDeg: 0.85,
      bankDeg: 0,
      surfaces: { elevator: 0, aileron: 0, rudder: 0, flaps: 0 },
      distanceNm: 0,
      flightTimeSec: 0,
      maxAltitudeFt: safeStartY * M_TO_FT,
      maxSpeedKts: speed * MS_TO_KTS,
      lastTouchdownFpm: null,
      crashed: false,
      crashReason: '',
      ...baseFuelFields,
    };
  }

  // Default: Runway threshold ready for takeoff
  const groundY = rwyElev + aero.gearHeightM;
  const startInset = spec ? Math.min(180, Math.max(85, spec.length * 1.45)) : 85;
  return {
    position: { x: 0, y: groundY, z: halfL - startInset },
    velocity: { x: 0, y: 0, z: 0 },
    orientation: qFromEulerYXZ(0.02, 0, 0),
    angularVelocity: { x: 0, y: 0, z: 0 },
    throttle: 0,
    rpm: AIRCRAFT_CONSTANTS.idleRpm,
    propAngle: 0,
    gearDown: true,
    gearDeploy: 1,
    flapsIndex: 0,
    flapsDeploy: 0,
    brakes: false,
    onGround: true,
    stallWarning: false,
    groundEffect: 1,
    gLoad: 1,
    aoaDeg: 0,
    airspeedMs: 0,
    verticalSpeedMs: 0,
    aglMeters: 0,
    headingDeg: headingOffset % 360,
    pitchDeg: 1.1,
    bankDeg: 0,
    surfaces: { elevator: 0, aileron: 0, rudder: 0, flaps: 0 },
    distanceNm: 0,
    flightTimeSec: 0,
    maxAltitudeFt: rwyElev * M_TO_FT,
    maxSpeedKts: 0,
    lastTouchdownFpm: null,
    crashed: false,
    crashReason: '',
    ...baseFuelFields,
  };
}

export function computeLiftCoefficient(aoaRad: number, flapsDeploy: number): number {
  const aoaDeg = (aoaRad * 180) / Math.PI;
  const zeroLiftCl = 0.24 + flapsDeploy * 0.42;
  const slope = 0.088;
  const stallDeg = 15.5 + flapsDeploy * 2.5;

  let cl = zeroLiftCl + aoaDeg * slope;
  if (aoaDeg > stallDeg) {
    const excess = aoaDeg - stallDeg;
    const peakCl = zeroLiftCl + stallDeg * slope;
    cl = Math.max(0.2, peakCl - excess * 0.14);
  } else if (aoaDeg < -14) {
    const excess = -14 - aoaDeg;
    const minCl = zeroLiftCl - 14 * slope;
    cl = Math.min(-0.2, minCl + excess * 0.12);
  }
  return cl;
}

export function computeGroundEffect(aglMeters: number, wingspanM: number = AIRCRAFT_CONSTANTS.wingspanM): number {
  if (aglMeters <= 0) return 1;
  const ratio = aglMeters / wingspanM;
  if (ratio >= 1.2) return 0;
  return Math.pow(1 - ratio / 1.2, 1.8);
}

export function stepFlightPhysics(
  state: FlightState,
  input: ControlsInput,
  dt: number,
  difficulty: DifficultyMode,
  spec?: AircraftSpec,
  headingOffsetDeg = 0,
): FlightEvent[] {
  const events: FlightEvent[] = [];
  if (state.crashed || dt <= 0) return events;

  const aero = resolveAero(spec);
  const fuelSpec = resolveFuelSpec(spec);
  const {
    massKg: baseMassKg,
    wingAreaM2,
    wingspanM,
    gearHeightM,
    maxThrustN,
    stallSpeedMs: baseStallSpeedMs,
    vneMs,
    inertiaScale: baseInertiaScale,
    fbwAssist,
    retractableGear,
  } = aero;
  const { rhoSeaLevel, gravity, idleRpm, maxRpm } = AIRCRAFT_CONSTANTS;

  state.flightTimeSec += dt;

  // Throttle input
  if (input.throttleDelta !== 0) {
    const throttleRate = 0.52 / Math.sqrt(Math.max(1, baseInertiaScale * 0.65));
    state.throttle = clamp(state.throttle + input.throttleDelta * throttleRate * dt, 0, 1);
  }

  // Dynamic fuel consumption, tank balancing & engine flameout
  const effectiveFuelMode: FuelMode = state.fuelMode ?? 'realistic';
  const rawBurnRate = computeFuelBurnRateKgPerHr(
    spec,
    state.throttle,
    state.position.y,
    state.flapsDeploy,
    state.gearDeploy,
    state.flameout,
  );
  if (effectiveFuelMode === 'realistic') {
    const burnKg = (rawBurnRate / 3600) * dt;
    const prevFuel = state.fuelKg ?? fuelSpec.fuelCapacityKg * (DEFAULT_FUEL_PCT / 100);
    const updated = burnFuelTanks(
      {
        fuelKg: prevFuel,
        fuelCapacityKg: state.fuelCapacityKg || fuelSpec.fuelCapacityKg,
        fuelTankCenterKg: state.fuelTankCenterKg ?? 0,
        fuelTankLeftKg: state.fuelTankLeftKg ?? prevFuel * 0.5,
        fuelTankRightKg: state.fuelTankRightKg ?? prevFuel * 0.5,
      },
      burnKg,
      fuelSpec.hasCenterTank,
      Boolean(state.crossfeedOn),
    );
    state.fuelKg = updated.fuelKg;
    state.fuelCapacityKg = updated.fuelCapacityKg;
    state.fuelTankCenterKg = updated.fuelTankCenterKg;
    state.fuelTankLeftKg = updated.fuelTankLeftKg;
    state.fuelTankRightKg = updated.fuelTankRightKg;
    if (state.fuelKg <= 0.001) {
      state.fuelKg = 0;
      state.fuelTankCenterKg = 0;
      state.fuelTankLeftKg = 0;
      state.fuelTankRightKg = 0;
      if (!state.flameout) {
        state.flameout = true;
        events.push({ type: 'flameout', intensity: 1, reason: 'Fuel exhausted — engine flameout' });
      }
      state.fuelFlowKgPerHr = 0;
    } else {
      state.flameout = false;
      state.fuelFlowKgPerHr = rawBurnRate;
    }
  } else {
    state.flameout = false;
    state.fuelFlowKgPerHr = rawBurnRate;
  }

  // Real gross weight impact on mass, stall speed, takeoff roll, climb rate & inertia
  state.grossWeightKg = fuelSpec.emptyWeightKg + Math.max(0, state.fuelKg ?? 0);
  const weightRatio = computeWeightRatio(spec, state.fuelKg ?? fuelSpec.fuelCapacityKg * (DEFAULT_FUEL_PCT / 100), effectiveFuelMode);
  const massKg = baseMassKg * weightRatio;
  const stallSpeedMs = baseStallSpeedMs * Math.sqrt(weightRatio);
  const inertiaScale = baseInertiaScale * weightRatio;

  const targetRpm = state.flameout
    ? Math.min(340, state.airspeedMs * 3.8)
    : idleRpm + state.throttle * (maxRpm - idleRpm) + state.airspeedMs * 3.2;
  state.rpm = damp(state.rpm, clamp(targetRpm, 0, maxRpm + 120), state.flameout ? 1.15 : 4.5, dt);
  state.propAngle = (state.propAngle + (state.rpm / 60) * Math.PI * 2 * dt) % (Math.PI * 200);

  // Deploy landing gear (only retractable airframes tuck wheels) & flaps
  if (!retractableGear) {
    state.gearDown = true;
    state.gearDeploy = 1;
  } else {
    state.gearDeploy = damp(state.gearDeploy, state.gearDown ? 1 : 0, 2.2, dt);
  }
  state.flapsDeploy = damp(state.flapsDeploy, state.flapsIndex * 0.5, 2.4, dt);
  state.brakes = input.brakes;

  state.surfaces.elevator = damp(state.surfaces.elevator, input.pitch, 12, dt);
  state.surfaces.aileron = damp(state.surfaces.aileron, input.roll, 12, dt);
  state.surfaces.rudder = damp(state.surfaces.rudder, input.yaw, 12, dt);
  state.surfaces.flaps = state.flapsDeploy;

  const fwd = rotateByQuat(state.orientation, { x: 0, y: 0, z: -1 });
  const right = rotateByQuat(state.orientation, { x: 1, y: 0, z: 0 });
  const up = rotateByQuat(state.orientation, { x: 0, y: 1, z: 0 });

  const localVel = invRotateByQuat(state.orientation, state.velocity);
  const fwdSpeed = -localVel.z;
  const airspeed = vLen(state.velocity);
  state.airspeedMs = airspeed;

  const altitude = state.position.y;
  const rho = rhoSeaLevel * Math.exp(-Math.max(0, altitude) / 8500);

  const rawTerrain = terrainHeightAt(state.position.x, state.position.z);
  const surfaceY = Math.max(SEA_LEVEL, rawTerrain);
  const isOverWater = rawTerrain <= SEA_LEVEL + 0.2;
  const contactClearance = state.gearDeploy > 0.4 ? gearHeightM * state.gearDeploy : gearHeightM * 0.42;
  const agl = state.position.y - (surfaceY + contactClearance);
  state.aglMeters = Math.max(0, agl);

  const groundEffect = computeGroundEffect(state.aglMeters, wingspanM);
  state.groundEffect = groundEffect;

  const aoaRad = fwdSpeed > 3 ? Math.atan2(-localVel.y, Math.max(0.5, fwdSpeed)) : 0;
  const aoaDeg = (aoaRad * 180) / Math.PI;
  state.aoaDeg = clamp(aoaDeg, -35, 35);

  const qDyn = 0.5 * rho * airspeed * airspeed;
  const clBase = computeLiftCoefficient(aoaRad, state.flapsDeploy);
  const cl = clBase * (1 + groundEffect * 0.22);

  const effectiveCl =
    (difficulty === 'arcade' || fbwAssist) && airspeed > stallSpeedMs * 0.85 && aoaDeg > 14
      ? Math.max(cl, 1.38)
      : cl;

  const liftN = qDyn * wingAreaM2 * effectiveCl;
  const inducedDrag = ((effectiveCl * effectiveCl) / (Math.PI * 8.4 * 0.82)) * (1 - groundEffect * 0.34);
  const cd0 = 0.029 + state.flapsDeploy * 0.042 + (retractableGear ? state.gearDeploy * 0.018 : 0.012);
  const cd = cd0 + inducedDrag;
  const dragN = qDyn * wingAreaM2 * cd;

  // Thrust curve adapts for propeller vs high-speed turbofan jets
  const densityRatio = rho / rhoSeaLevel;
  const isJet = spec && (spec.engineType === 'twin-rear-jet' || spec.engineType === 'underwing-turbofan');
  const effFalloff = isJet ? vneMs * 1.65 : spec ? Math.max(138, vneMs * 1.28) : 138;
  const propEff = clamp(1.06 - airspeed / effFalloff, isJet ? 0.58 : 0.35, 1.06);
  const thrustN = state.flameout ? 0 : maxThrustN * state.throttle * densityRatio * propEff;

  let force: Vec3 = { x: 0, y: -massKg * gravity, z: 0 };
  force = vAdd(force, vScale(fwd, thrustN));

  if (airspeed > 0.5) {
    const velDir = vScale(state.velocity, 1 / airspeed);
    const upPerp = {
      x: up.x - vDot(up, velDir) * velDir.x,
      y: up.y - vDot(up, velDir) * velDir.y,
      z: up.z - vDot(up, velDir) * velDir.z,
    };
    const upPerpLen = vLen(upPerp);
    const liftDir = upPerpLen > 0.01 ? vScale(upPerp, 1 / upPerpLen) : up;

    force = vAdd(force, vScale(liftDir, liftN));
    force = vAdd(force, vScale(velDir, -dragN));

    const sideslipForce = -localVel.x * (qDyn * 0.55 + massKg * 0.14);
    force = vAdd(force, vScale(right, sideslipForce));

    state.gLoad = clamp(liftN / (massKg * gravity), -3.5, 6.5);
  } else {
    state.gLoad = 1;
  }

  const attitude = extractAttitudeDeg(state.orientation);
  const ctrlAuth = clamp(airspeed / Math.max(24, stallSpeedMs * 1.08), 0.06, 1.18);
  const angularDamp = 6.8 / Math.pow(inertiaScale, 0.25);

  if (state.onGround) {
    const steerScale = 1 / Math.pow(inertiaScale, 0.32);
    const groundRollSteer = (input.yaw * 1.15 + input.roll * 0.55) * clamp(airspeed / 12, 0, 1.1) * steerScale;
    const rotateStartMs = stallSpeedMs * 0.72;
    const desiredPitchRate =
      input.pitch * clamp((airspeed - rotateStartMs) / 18, 0, 1) * (spec ? aero.maxPitchRate * 0.85 : 0.92);

    const pitchStabilize = airspeed < rotateStartMs ? -((attitude.pitchDeg - 1.1) * 0.04) : 0;

    state.angularVelocity.x = damp(state.angularVelocity.x, desiredPitchRate + pitchStabilize, 8, dt);
    state.angularVelocity.y = damp(state.angularVelocity.y, -groundRollSteer * 0.65, 8, dt);
    state.angularVelocity.z = damp(state.angularVelocity.z, -attitude.bankDeg * 0.06, 10, dt);

    const onPaved = isOnRunway(state.position.x, state.position.z);
    const baseRollMu = onPaved ? 0.02 : 0.085;
    const brakeMu = state.brakes ? 0.55 : 0;
    const parkingHold = state.throttle < 0.08 && airspeed < 1.2 ? 0.4 : 0;
    const totalMu = baseRollMu + brakeMu + parkingHold;
    if (airspeed > 0.05) {
      const frictionN = massKg * gravity * totalMu;
      const flatVel = { x: state.velocity.x, y: 0, z: state.velocity.z };
      const flatSpeed = vLen(flatVel);
      if (flatSpeed > 0.01) {
        const clampedFriction = Math.min(frictionN, (flatSpeed * massKg) / dt);
        force = vAdd(force, vScale(flatVel, -clampedFriction / flatSpeed));
      }
    }

    const dPitch = qFromAxisAngle({ x: 1, y: 0, z: 0 }, state.angularVelocity.x * dt);
    const dYaw = qFromAxisAngle({ x: 0, y: 1, z: 0 }, state.angularVelocity.y * dt);
    const dRoll = qFromAxisAngle({ x: 0, y: 0, z: 1 }, state.angularVelocity.z * dt);
    state.orientation = qNormalize(qMul(qMul(qMul(state.orientation, dYaw), dPitch), dRoll));
  } else {
    const modeMul = difficulty === 'arcade' ? 1.0 : 1.21;
    const maxPitchRate = (spec ? aero.maxPitchRate : 1.05) * modeMul;
    const maxRollRate = (spec ? aero.maxRollRate : 1.28) * modeMul;
    const maxYawRate = (spec ? aero.maxRollRate * 0.48 : 0.65) * modeMul;

    let targetPitchRate = input.pitch * maxPitchRate * ctrlAuth;
    let targetRollRate = -input.roll * maxRollRate * ctrlAuth;
    let targetYawRate = -input.yaw * maxYawRate * ctrlAuth;

    if (fbwAssist) {
      // Airbus Fly-By-Wire envelope: auto-trim pitch & bank protection at 33°/67°
      if (Math.abs(input.roll) < 0.01) {
        if (Math.abs(attitude.bankDeg) > 33) {
          targetRollRate += ((attitude.bankDeg - Math.sign(attitude.bankDeg) * 33) * Math.PI) / 180 * 0.9;
        } else if (difficulty === 'arcade') {
          targetRollRate += ((attitude.bankDeg * Math.PI) / 180) * 0.55;
        }
      } else if (Math.abs(attitude.bankDeg) > 62 && Math.sign(input.roll) === Math.sign(attitude.bankDeg)) {
        targetRollRate *= 0.08;
      }
      if (Math.abs(input.pitch) < 0.01) {
        const trimDeg = clamp((state.airspeedMs - stallSpeedMs * 1.45) * 0.03, -2, 2.5);
        targetPitchRate -= (((attitude.pitchDeg - trimDeg) * Math.PI) / 180) * 0.58;
      } else if (attitude.pitchDeg > 28 && input.pitch > 0) {
        targetPitchRate *= 0.1;
      } else if (attitude.pitchDeg < -18 && input.pitch < 0) {
        targetPitchRate *= 0.1;
      }
    } else if (difficulty === 'arcade') {
      if (Math.abs(input.roll) < 0.01 && Math.abs(attitude.bankDeg) < 35) {
        targetRollRate += ((attitude.bankDeg * Math.PI) / 180) * 0.45;
      } else if (Math.abs(attitude.bankDeg) > 58 && Math.sign(input.roll) === Math.sign(attitude.bankDeg)) {
        targetRollRate *= 0.2;
      }
      if (Math.abs(input.pitch) < 0.01) {
        const trimPitchDeg = clamp((state.airspeedMs - 40) * 0.06, -3, 3);
        targetPitchRate -= (((attitude.pitchDeg - trimPitchDeg) * Math.PI) / 180) * 0.42;
      }
      if (airspeed < stallSpeedMs * 0.85) {
        targetPitchRate -= 0.45 * (1 - airspeed / (stallSpeedMs * 0.85));
      }
    } else if (aoaDeg > 16.5) {
      targetPitchRate -= (aoaDeg - 16.5) * 0.08;
    }

    state.angularVelocity.x = damp(state.angularVelocity.x, targetPitchRate, angularDamp, dt);
    state.angularVelocity.y = damp(state.angularVelocity.y, targetYawRate, angularDamp * 0.8, dt);
    state.angularVelocity.z = damp(state.angularVelocity.z, targetRollRate, angularDamp * 1.05, dt);

    // Coordinated world-Y banking turn
    const bankRad = (attitude.bankDeg * Math.PI) / 180;
    const worldTurnRate = -Math.sin(bankRad) * clamp(24 / Math.max(22, airspeed), 0.18, 0.72) * 0.78;
    const qWorldTurn = qFromAxisAngle({ x: 0, y: 1, z: 0 }, worldTurnRate * dt);

    const dPitch = qFromAxisAngle({ x: 1, y: 0, z: 0 }, state.angularVelocity.x * dt);
    const dYaw = qFromAxisAngle({ x: 0, y: 1, z: 0 }, state.angularVelocity.y * dt);
    const dRoll = qFromAxisAngle({ x: 0, y: 0, z: 1 }, state.angularVelocity.z * dt);
    state.orientation = qNormalize(qMul(qWorldTurn, qMul(qMul(qMul(state.orientation, dYaw), dPitch), dRoll)));
  }

  const accel = vScale(force, 1 / massKg);
  state.velocity = vAdd(state.velocity, vScale(accel, dt));

  const newSpeed = vLen(state.velocity);
  const maxAllowedMs = vneMs * 1.18;
  if (newSpeed > maxAllowedMs) {
    state.velocity = vScale(state.velocity, maxAllowedMs / newSpeed);
  }

  state.position = vAdd(state.position, vScale(state.velocity, dt));

  // Expansive playable radius matching the 40km vista patch
  const worldLimit = 18500;
  state.position.x = clamp(state.position.x, -worldLimit, worldLimit);
  state.position.z = clamp(state.position.z, -worldLimit, worldLimit);
  const ceilingM = Math.max(
    spec && spec.wingspan > 30 ? 12000 : 4200,
    getActiveRunwayElevation() + 2600,
  );
  if (state.position.y > ceilingM) {
    state.position.y = ceilingM;
    if (state.velocity.y > 0) state.velocity.y = 0;
  }

  const groundBelow = Math.max(SEA_LEVEL, terrainHeightAt(state.position.x, state.position.z));
  const minCenterY = groundBelow + contactClearance;

  if (state.position.y <= minCenterY) {
    const impactSpeed = -state.velocity.y;
    const wasAirborne = !state.onGround;
    const postAtt = extractAttitudeDeg(state.orientation);

    if (wasAirborne && impactSpeed > 1.2) {
      if (isOverWater && impactSpeed > 6.5) {
        state.crashed = true;
        state.crashReason = 'Water impact — ditching exceeded hull limit';
        events.push({ type: 'crash', intensity: impactSpeed, reason: state.crashReason });
      } else if (!state.gearDown && impactSpeed > 5.0) {
        state.crashed = true;
        state.crashReason = 'Belly landing with landing gear retracted';
        events.push({ type: 'crash', intensity: impactSpeed, reason: state.crashReason });
      } else if (impactSpeed > 11.5 || Math.abs(postAtt.bankDeg) > 38) {
        state.crashed = true;
        state.crashReason =
          Math.abs(postAtt.bankDeg) > 38
            ? 'Wing strike during hard bank touchdown'
            : `Hard impact touchdown (${Math.round(impactSpeed * MS_TO_FPM)} fpm)`;
        events.push({ type: 'crash', intensity: impactSpeed, reason: state.crashReason });
      } else {
        state.lastTouchdownFpm = Math.round(impactSpeed * MS_TO_FPM);
        events.push({ type: 'touchdown', intensity: impactSpeed });
      }
    }

    state.position.y = minCenterY;
    if (state.velocity.y < 0) state.velocity.y = 0;
    state.onGround = true;

    if (Math.abs(postAtt.bankDeg) > 1.5 || postAtt.pitchDeg < -2 || postAtt.pitchDeg > 16) {
      const clampedPitch = clamp(postAtt.pitchDeg, -1.5, 14.5) * (Math.PI / 180);
      const yawRad = (-postAtt.headingDeg * Math.PI) / 180;
      const flatQ = qFromEulerYXZ(clampedPitch, yawRad, 0);
      state.orientation = qNormalize({
        x: damp(state.orientation.x, flatQ.x, 12, dt),
        y: damp(state.orientation.y, flatQ.y, 12, dt),
        z: damp(state.orientation.z, flatQ.z, 12, dt),
        w: damp(state.orientation.w, flatQ.w, 12, dt),
      });
    }
  } else if (state.position.y > minCenterY + 0.45) {
    state.onGround = false;
  }

  const finalAtt = extractAttitudeDeg(state.orientation);
  state.headingDeg = (finalAtt.headingDeg + headingOffsetDeg + 360) % 360;
  state.pitchDeg = finalAtt.pitchDeg;
  state.bankDeg = finalAtt.bankDeg;
  state.verticalSpeedMs = state.velocity.y;
  state.airspeedMs = vLen(state.velocity);
  state.distanceNm += state.airspeedMs * dt * M_TO_NM;

  const altFt = state.position.y * M_TO_FT;
  const spdKts = state.airspeedMs * MS_TO_KTS;
  if (altFt > state.maxAltitudeFt) state.maxAltitudeFt = altFt;
  if (spdKts > state.maxSpeedKts) state.maxSpeedKts = spdKts;

  state.stallWarning =
    !state.onGround && state.airspeedMs > 10 && (state.aoaDeg > 14.2 || state.airspeedMs < stallSpeedMs * 0.94);

  return events;
}

export function buildTelemetrySnapshot(
  state: FlightState,
  cameraMode: TelemetrySnapshot['cameraMode'],
  difficulty: DifficultyMode,
  fps: number,
  muted: boolean,
  options?: {
    airportIcao?: string;
    spec?: AircraftSpec;
    headingOffsetDeg?: number;
    terrainMode?: TelemetrySnapshot['terrainMode'];
    terrainSource?: TelemetrySnapshot['terrainSource'];
  },
): TelemetrySnapshot {
  const airspeedKts = Math.round(state.airspeedMs * MS_TO_KTS);
  const altitudeFt = Math.round(state.position.y * M_TO_FT);
  const aglFt = Math.round(state.aglMeters * M_TO_FT);
  const verticalSpeedFpm = Math.round(state.verticalSpeedMs * MS_TO_FPM);
  const spec = options?.spec;
  const vneKts = spec ? spec.vneKts : 210;
  const stallSpeedKts = spec ? spec.stallSpeedKts : 51;
  const rotateKts = Math.round(stallSpeedKts * 1.12);

  return {
    airspeedKts,
    altitudeFt,
    aglFt,
    verticalSpeedFpm,
    headingDeg: Math.round(state.headingDeg) % 360,
    pitchDeg: state.pitchDeg,
    bankDeg: state.bankDeg,
    throttlePct: Math.round(state.throttle * 100),
    rpm: Math.round(state.rpm),
    gLoad: state.gLoad,
    aoaDeg: state.aoaDeg,
    gearDown: state.gearDown,
    gearDeploy: state.gearDeploy,
    flapsIndex: state.flapsIndex,
    brakes: state.brakes,
    onGround: state.onGround,
    stallWarning: state.stallWarning,
    overSpeed: airspeedKts > vneKts * 0.94,
    terrainWarning: !state.onGround && aglFt < 120 && verticalSpeedFpm < -550,
    rotatePrompt: state.onGround && airspeedKts >= rotateKts && state.throttle > 0.55,
    cameraMode,
    difficulty,
    distanceNm: state.distanceNm,
    flightTimeSec: state.flightTimeSec,
    maxAltitudeFt: Math.round(state.maxAltitudeFt),
    maxSpeedKts: Math.round(state.maxSpeedKts),
    lastTouchdownFpm: state.lastTouchdownFpm,
    crashReason: state.crashReason,
    fps: Math.round(fps),
    muted,
    posX: state.position.x,
    posZ: state.position.z,
    airportIcao: options?.airportIcao ?? 'KSEA',
    aircraftId: spec?.id ?? 'sr22t',
    retractableGear: spec?.retractableGear ?? true,
    fbwAssist: spec?.fbwAssist ?? false,
    vneKts,
    stallSpeedKts,
    headingOffsetDeg: options?.headingOffsetDeg ?? 0,
    terrainMode: options?.terrainMode ?? 'auto',
    terrainSource: options?.terrainSource ?? 'procedural',
  };
}
