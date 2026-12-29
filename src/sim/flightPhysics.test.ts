import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeGroundEffect,
  computeLiftCoefficient,
  createInitialFlightState,
  extractAttitudeDeg,
  qFromEulerYXZ,
  stepFlightPhysics,
} from './flightPhysics';
import type { ControlsInput } from './types';

const neutralInput: ControlsInput = {
  pitch: 0,
  roll: 0,
  yaw: 0,
  throttleDelta: 0,
  brakes: false,
};

test('runway preset sits stationary and survives idle seconds without input', () => {
  const state = createInitialFlightState('runway');
  const startZ = state.position.z;
  for (let i = 0; i < 240; i++) {
    stepFlightPhysics(state, neutralInput, 1 / 120, 'arcade');
  }
  assert.equal(state.onGround, true);
  assert.equal(state.crashed, false);
  assert.ok(Math.abs(state.position.z - startZ) < 1.5, 'Aircraft should stay nearly stationary at idle');
});

test('full throttle accelerates down runway and rotating lifts aircraft airborne', () => {
  const state = createInitialFlightState('runway');
  // Ramp throttle to full, accelerate, and rotate smoothly to ~10° climb attitude
  for (let i = 0; i < 120 * 14; i++) {
    const pitchCmd = state.airspeedMs > 30 && state.pitchDeg < 10 ? 0.55 : 0;
    stepFlightPhysics(
      state,
      { pitch: pitchCmd, roll: 0, yaw: 0, throttleDelta: 1, brakes: false },
      1 / 120,
      'arcade',
    );
  }
  assert.ok(state.airspeedMs > 32, `Expected takeoff speed > 32 m/s, got ${state.airspeedMs}`);
  assert.equal(state.onGround, false, 'Expected aircraft to lift off after rotation');
  assert.ok(state.aglMeters > 8, `Expected climb altitude > 8m AGL, got ${state.aglMeters}`);
  assert.equal(state.crashed, false);
});

test('banking right produces positive right bank and induces clockwise heading turn', () => {
  const state = createInitialFlightState('cruise');
  const startHeading = state.headingDeg;
  // Bank right for 0.65s then hold wings tilted for coordinated turn
  for (let i = 0; i < 240; i++) {
    const rollCmd = i < 78 ? 0.65 : 0;
    stepFlightPhysics(
      state,
      { pitch: 0, roll: rollCmd, yaw: 0, throttleDelta: 0, brakes: false },
      1 / 120,
      'realistic',
    );
  }
  assert.ok(state.bankDeg > 20 && state.bankDeg < 75, `Expected positive right bank 20-75°, got ${state.bankDeg}`);
  const deltaHeading = (state.headingDeg - startHeading + 360) % 360;
  assert.ok(deltaHeading > 4 && deltaHeading < 120, `Expected clockwise heading turn, got delta ${deltaHeading}`);
});

test('lift curve boosts with flaps, stalls above critical angle, and ground effect fades with AGL', () => {
  const cleanCl = computeLiftCoefficient(0.1, 0);
  const flapCl = computeLiftCoefficient(0.1, 1);
  assert.ok(flapCl > cleanCl + 0.25, 'Flaps must significantly boost lift coefficient');

  const preStall = computeLiftCoefficient((14 * Math.PI) / 180, 0);
  const deepStall = computeLiftCoefficient((28 * Math.PI) / 180, 0);
  assert.ok(deepStall < preStall, 'Deep stall angle must reduce lift');

  assert.equal(computeGroundEffect(0), 1);
  assert.ok(computeGroundEffect(3) > computeGroundEffect(10));
  assert.equal(computeGroundEffect(30), 0);
});

test('attitude extraction maps -Z to North (0°), right wing down to positive bank', () => {
  const north = extractAttitudeDeg(qFromEulerYXZ(0, 0, 0));
  assert.ok(Math.abs(north.headingDeg) < 0.01);
  assert.ok(Math.abs(north.pitchDeg) < 0.01);
  assert.ok(Math.abs(north.bankDeg) < 0.01);

  const rightBank = extractAttitudeDeg(qFromEulerYXZ(0, 0, -0.35));
  assert.ok(rightBank.bankDeg > 19 && rightBank.bankDeg < 21);

  const east = extractAttitudeDeg(qFromEulerYXZ(0, -Math.PI / 2, 0));
  assert.ok(east.headingDeg > 89 && east.headingDeg < 91);
});

test('retracted gear hard impact triggers crash debrief event', () => {
  const state = createInitialFlightState('approach');
  state.gearDown = false;
  state.gearDeploy = 0;
  state.position.z = 0; // directly over Runway (elevation 8.0m)
  state.position.y = 8.7;
  state.velocity.y = -11;
  const events = stepFlightPhysics(state, neutralInput, 1 / 60, 'realistic');
  assert.equal(state.crashed, true);
  assert.ok(events.some((e) => e.type === 'crash'));
});
