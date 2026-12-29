import assert from 'node:assert/strict';
import test from 'node:test';
import { AIRCRAFT_FLEET, getAircraftById } from '../data/aircraftFleet.ts';
import { ALL_AIRPORTS } from '../data/airports.ts';
import {
  burnFuelTanks,
  computeFuelBurnRateKgPerHr,
  computeFuelPlan,
  computeNearestDiversionAirports,
  computeWeightRatio,
  createFuelTanksFromPct,
  formatEnduranceHhMm,
  resolveFuelSpec,
} from './fuelMath.ts';
import { createInitialFlightState, stepFlightPhysics } from './flightPhysics.ts';

test('all 16 aircraft have valid fuel & weight specifications', () => {
  assert.equal(AIRCRAFT_FLEET.length, 16);
  for (const spec of AIRCRAFT_FLEET) {
    assert.ok(spec.fuelCapacityKg > 0, `${spec.id} fuelCapacityKg > 0`);
    assert.ok(spec.baseFuelBurnKgPerHr > 0, `${spec.id} baseFuelBurnKgPerHr > 0`);
    assert.ok(spec.emptyWeightKg > 0, `${spec.id} emptyWeightKg > 0`);
    assert.ok(
      spec.emptyWeightKg + spec.fuelCapacityKg <= spec.maxTakeoffWeightKg,
      `${spec.id} empty + max fuel <= MTOW`,
    );
  }
});

test('dynamic burn rate scales with throttle, altitude efficiency, drag, and flameout', () => {
  const a320 = getAircraftById('a320neo');
  const idleLow = computeFuelBurnRateKgPerHr(a320, 0, 100, 0, 1);
  const cruiseLow = computeFuelBurnRateKgPerHr(a320, 0.72, 100, 0, 0);
  const cruiseHigh = computeFuelBurnRateKgPerHr(a320, 0.72, 10500, 0, 0);
  const cruiseDirty = computeFuelBurnRateKgPerHr(a320, 0.72, 10500, 1, 1);
  const dead = computeFuelBurnRateKgPerHr(a320, 1, 5000, 0, 0, true);

  assert.ok(cruiseLow > idleLow * 3, 'cruise throttle burns much more than idle');
  assert.ok(cruiseHigh < cruiseLow, 'high altitude cruise is more fuel efficient');
  assert.ok(cruiseDirty > cruiseHigh * 1.2, 'flaps and gear add drag burn penalty');
  assert.equal(dead, 0, 'flameout burns zero fuel');
});

test('multi-tank airliner burns center tank first and crossfeed balances wings', () => {
  const a320 = getAircraftById('a320neo');
  const full = createFuelTanksFromPct(a320, 100);
  assert.ok(full.fuelTankCenterKg > 0, 'A320neo has center tank');

  const afterCenterBurn = burnFuelTanks(full, 1500, true, false);
  assert.ok(afterCenterBurn.fuelTankCenterKg < full.fuelTankCenterKg, 'center tank drained first');
  assert.equal(afterCenterBurn.fuelTankLeftKg, full.fuelTankLeftKg, 'left untouched while center has fuel');
  assert.equal(afterCenterBurn.fuelTankRightKg, full.fuelTankRightKg, 'right untouched while center has fuel');

  const uneven = {
    fuelKg: 6000,
    fuelCapacityKg: full.fuelCapacityKg,
    fuelTankCenterKg: 0,
    fuelTankLeftKg: 4000,
    fuelTankRightKg: 2000,
  };
  const balanced = burnFuelTanks(uneven, 200, true, true);
  assert.equal(balanced.fuelTankLeftKg, balanced.fuelTankRightKg, 'crossfeed equalizes wing tanks');
  assert.equal(balanced.fuelKg, 5800);
});

test('weight ratio scales with fuel load in realistic mode and stays flat in unlimited mode', () => {
  const a380 = getAircraftById('a380');
  const f = resolveFuelSpec(a380);
  const light = computeWeightRatio(a380, f.fuelCapacityKg * 0.15, 'realistic');
  const heavy = computeWeightRatio(a380, f.fuelCapacityKg * 1.0, 'realistic');
  const unlim = computeWeightRatio(a380, f.fuelCapacityKg * 0.1, 'unlimited');

  assert.ok(light < 0.92, 'light load reduces weight ratio');
  assert.ok(heavy > 1.12, 'full tanks noticeably increase weight ratio');
  assert.equal(unlim, 1, 'unlimited mode keeps neutral weight ratio');
});

test('engine flames out at 0% fuel in realistic mode and cuts thrust', () => {
  const c172 = getAircraftById('c172');
  const state = createInitialFlightState('cruise', c172, { initialFuelPct: 0.001, fuelMode: 'realistic' });
  state.throttle = 1;
  let sawFlameout = false;
  for (let i = 0; i < 600; i++) {
    const events = stepFlightPhysics(
      state,
      { pitch: 0, roll: 0, yaw: 0, throttleDelta: 0, brakes: false },
      1 / 60,
      'arcade',
      c172,
    );
    if (events.some((e) => e.type === 'flameout')) {
      sawFlameout = true;
      break;
    }
  }
  assert.equal(sawFlameout, true, 'expected flameout event when fuel runs dry');
  assert.equal(state.flameout, true);
  assert.equal(state.fuelKg, 0);
  assert.equal(state.fuelFlowKgPerHr, 0);
});

test('fuel planner computes trip, reserve, auto-fill, and flags out-of-range routes', () => {
  const c172 = getAircraftById('c172');
  const shortPlan = computeFuelPlan(c172, 120, 20);
  assert.equal(shortPlan.exceedsMaxRange, false);
  assert.equal(shortPlan.exceedsCurrentFuel, true);
  assert.ok(shortPlan.autoFillPct > 20 && shortPlan.autoFillPct <= 100);
  assert.equal(shortPlan.reserveMinutes, 30);

  const transAtlantic = computeFuelPlan(c172, 3000, 100);
  assert.equal(transAtlantic.exceedsMaxRange, true);

  const a350 = getAircraftById('a350');
  const longHaul = computeFuelPlan(a350, 3000, 60);
  assert.equal(longHaul.reserveMinutes, 45);
  assert.equal(longHaul.exceedsMaxRange, false);
});

test('nearest diversion airports and endurance formatter return accurate values', () => {
  const near = computeNearestDiversionAirports(32.0114, 34.8867, ALL_AIRPORTS, 3);
  assert.equal(near.length, 3);
  assert.equal(near[0].icao, 'LLBG');
  assert.ok(near[0].distanceNm <= near[1].distanceNm);

  assert.equal(formatEnduranceHhMm(2.5), '02:30');
  assert.equal(formatEnduranceHhMm(0), '00:00');
});
