import test from 'node:test';
import assert from 'node:assert/strict';
import { AIRCRAFT_FLEET, DEFAULT_AIRCRAFT_ID, getAircraftById } from './aircraftFleet';
import { createInitialFlightState, stepFlightPhysics } from '../sim/flightPhysics';

test('fleet hangar contains exactly 16 labeled aircraft (10 GA/Jets + 3 Airbus + 3 Boeing)', () => {
  assert.equal(AIRCRAFT_FLEET.length, 16);
  assert.equal(AIRCRAFT_FLEET.filter((a) => a.group === 'ga_jets').length, 10);
  assert.equal(AIRCRAFT_FLEET.filter((a) => a.group === 'airbus').length, 3);
  assert.equal(AIRCRAFT_FLEET.filter((a) => a.group === 'boeing').length, 3);

  const ids = new Set<string>();
  for (const a of AIRCRAFT_FLEET) {
    assert.ok(!ids.has(a.id), `Duplicate aircraft id: ${a.id}`);
    ids.add(a.id);
    assert.ok(a.manufacturer.length > 0 && a.model.length > 0 && a.role.length > 0);
    assert.ok(a.wingspan > 8 && a.wingspan < 90);
    assert.ok(a.cruiseSpeedKts >= 100 && a.cruiseSpeedKts <= 560);
    assert.ok(a.cameraChaseDist > 8);
  }
  assert.equal(getAircraftById(DEFAULT_AIRCRAFT_ID).id, 'sr22t');
});

test('Airbus fleet enables fly-by-wire assist and A380-800 has full double-deck quad engines', () => {
  const airbusModels = AIRCRAFT_FLEET.filter((a) => a.group === 'airbus');
  for (const ab of airbusModels) {
    assert.equal(ab.fbwAssist, true, `Expected Airbus ${ab.model} to enable FBW assist`);
  }
  const a380 = getAircraftById('a380');
  assert.equal(a380.engineCount, 4);
  assert.equal(a380.hasUpperDeck, true);
  assert.equal(a380.upperDeckStyle, 'full');

  const b747 = getAircraftById('b747_8');
  assert.equal(b747.engineCount, 4);
  assert.equal(b747.upperDeckStyle, 'hump');
});

test('both Cessna 172 and Airbus A380-800 survive idle runway physics and accelerate on full throttle', () => {
  for (const id of ['c172', 'a380']) {
    const spec = getAircraftById(id);
    const state = createInitialFlightState('runway', spec);
    for (let i = 0; i < 120; i++) {
      stepFlightPhysics(
        state,
        { pitch: 0, roll: 0, yaw: 0, throttleDelta: 0, brakes: false },
        1 / 120,
        'arcade',
        spec,
      );
    }
    assert.equal(state.crashed, false, `${id} crashed on idle runway`);
    assert.equal(state.onGround, true);

    for (let i = 0; i < 120 * 6; i++) {
      stepFlightPhysics(
        state,
        { pitch: 0, roll: 0, yaw: 0, throttleDelta: 1, brakes: false },
        1 / 120,
        'arcade',
        spec,
      );
    }
    assert.ok(state.airspeedMs > 18, `Expected ${id} to accelerate cleanly, got ${state.airspeedMs}`);
  }
});
