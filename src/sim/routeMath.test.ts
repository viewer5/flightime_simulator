import assert from 'node:assert/strict';
import test from 'node:test';
import { getAirportByIcao } from '../data/airports';
import {
  airportToWaypoint,
  buildFlightPlan,
  computeAutopilotInputs,
  computeOptimalDescentCue,
  computeRecommendedCruiseFt,
  estimateFuelGallons,
  formatEteMmSs,
  getScenicRoutes,
  gradeLanding,
  pickRandomScenicRoute,
  signedHeadingDeltaDeg,
  swapFlightPlan,
} from './routeMath';

const PISTON_SPEC = {
  cruiseSpeedKts: 145,
  wingspan: 11.7,
  engineType: 'prop' as const,
  engineCount: 1 as const,
  massKg: 1630,
};

const JET_SPEC = {
  cruiseSpeedKts: 460,
  wingspan: 35.8,
  engineType: 'underwing-turbofan' as const,
  engineCount: 2 as const,
  massKg: 79000,
};

test('buildFlightPlan builds multi-leg great-circle plan and caps intermediate waypoints at 5', () => {
  const llbg = airportToWaypoint(getAirportByIcao('LLBG'));
  const ller = airportToWaypoint(getAirportByIcao('LLER'));
  const extras = Array.from({ length: 7 }, (_, i) => ({
    id: `w-${i}`,
    code: `W${i}`,
    name: `Waypoint ${i}`,
    kind: 'custom' as const,
    lat: 31.8 - i * 0.2,
    lon: 34.9 + i * 0.05,
  }));

  const plan = buildFlightPlan(llbg, extras, ller, PISTON_SPEC);
  assert.equal(plan.waypoints.length, 5);
  assert.equal(plan.legs.length, 6);
  assert.ok(plan.totalDistanceNm > 120);
  assert.ok(Math.abs(plan.totalDistanceKm - plan.totalDistanceNm * 1.852) < 0.01);
  assert.ok(plan.totalEteSec > 0);
  assert.ok(plan.fuelEstimateGal > 0);
});

test('swapFlightPlan reverses origin, destination, and intermediate waypoints', () => {
  const jfk = airportToWaypoint(getAirportByIcao('KJFK'));
  const bos = airportToWaypoint(getAirportByIcao('KBOS'));
  const mid1 = { id: 'm1', code: 'M1', name: 'Mid 1', kind: 'custom' as const, lat: 41.0, lon: -73.0 };
  const mid2 = { id: 'm2', code: 'M2', name: 'Mid 2', kind: 'custom' as const, lat: 41.7, lon: -72.0 };

  const plan = buildFlightPlan(jfk, [mid1, mid2], bos, JET_SPEC, 21000, 'enroute', 'East Coast');
  const swapped = swapFlightPlan(plan, JET_SPEC);

  assert.equal(swapped.origin.code, 'KBOS');
  assert.equal(swapped.destination.code, 'KJFK');
  assert.deepEqual(swapped.waypoints.map((w) => w.code), ['M2', 'M1']);
  assert.equal(swapped.cruiseAltitudeFt, 21000);
});

test('computeRecommendedCruiseFt scales appropriately by aircraft class and distance', () => {
  assert.equal(computeRecommendedCruiseFt(PISTON_SPEC, 35), 4500);
  assert.equal(computeRecommendedCruiseFt(PISTON_SPEC, 180), 10500);
  assert.equal(computeRecommendedCruiseFt(JET_SPEC, 250), 31000);
  assert.equal(computeRecommendedCruiseFt({ ...JET_SPEC, wingspan: 60 }, 800), 38000);
});

test('estimateFuelGallons scales with engine class and flight time', () => {
  const pistonFuel = estimateFuelGallons(PISTON_SPEC, 3600);
  const jetFuel = estimateFuelGallons(JET_SPEC, 3600);
  assert.ok(pistonFuel > 8 && pistonFuel < 20);
  assert.ok(jetFuel > 700);
});

test('computeOptimalDescentCue toggles at 20 NM and matches 3 degree glideslope geometry', () => {
  const far = computeOptimalDescentCue(25, 10000, 100);
  assert.equal(far.showGlideslope, false);

  const near = computeOptimalDescentCue(10, 4000, 100);
  assert.equal(near.showGlideslope, true);
  // 10 NM at 3° ≈ 3184 ft AGL + 100 ft field elev ≈ 3284 ft
  assert.ok(Math.abs(near.targetGlideAltFt - 3284) < 35);
  assert.ok(near.glideDeltaFt > 600); // aircraft is high
  assert.ok(near.recommendedVsFpm < -700);
});

test('signedHeadingDeltaDeg computes shortest wrap-around angle', () => {
  assert.equal(signedHeadingDeltaDeg(355, 10), 15);
  assert.equal(signedHeadingDeltaDeg(10, 355), -15);
  assert.equal(signedHeadingDeltaDeg(90, 90), 0);
  assert.equal(signedHeadingDeltaDeg(0, 180), 180);
});

test('computeAutopilotInputs banks and pitches smoothly toward targets', () => {
  const turnRightClimb = computeAutopilotInputs({
    currentHeadingDeg: 350,
    desiredBearingDeg: 20,
    currentBankDeg: 0,
    currentAltFt: 3000,
    targetAltFt: 6000,
    currentPitchDeg: 0,
    currentVsiFpm: 0,
  });
  assert.ok(turnRightClimb.targetBankDeg > 0);
  assert.ok(turnRightClimb.roll > 0);
  assert.ok(turnRightClimb.targetPitchDeg > 0);
  assert.ok(turnRightClimb.pitch > 0);

  const turnLeftDescend = computeAutopilotInputs({
    currentHeadingDeg: 20,
    desiredBearingDeg: 350,
    currentBankDeg: 0,
    currentAltFt: 6000,
    targetAltFt: 3000,
    currentPitchDeg: 0,
    currentVsiFpm: 0,
  });
  assert.ok(turnLeftDescend.targetBankDeg < 0);
  assert.ok(turnLeftDescend.roll < 0);
  assert.ok(turnLeftDescend.targetPitchDeg < 0);
  assert.ok(turnLeftDescend.pitch < 0);
});

test('gradeLanding classifies touchdown FPM cleanly', () => {
  assert.equal(gradeLanding(-85), 'Butter');
  assert.equal(gradeLanding(120), 'Butter');
  assert.equal(gradeLanding(-220), 'Smooth');
  assert.equal(gradeLanding(-400), 'Firm');
  assert.equal(gradeLanding(-620), 'Hard');
});

test('getScenicRoutes includes Israel Rift Valley Tour and pickRandomScenicRoute excludes active title', () => {
  const routes = getScenicRoutes();
  assert.ok(routes.length >= 5);
  assert.ok(routes.some((r) => r.title === 'Israel Rift Valley Tour'));

  for (let i = 0; i < 8; i++) {
    const picked = pickRandomScenicRoute('Israel Rift Valley Tour');
    assert.notEqual(picked.title, 'Israel Rift Valley Tour');
    assert.ok(picked.origin.lat >= -90 && picked.origin.lat <= 90);
    assert.ok(picked.destination.lon >= -180 && picked.destination.lon <= 180);
  }
});

test('formatEteMmSs formats seconds and hours cleanly', () => {
  assert.equal(formatEteMmSs(65), '01:05');
  assert.equal(formatEteMmSs(3720), '1h 02m');
  assert.equal(formatEteMmSs(-5), '00:00');
});
