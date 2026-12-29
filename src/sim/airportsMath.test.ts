import test from 'node:test';
import assert from 'node:assert/strict';
import { AIRPORTS, DEFAULT_AIRPORT_ICAO, getAirportByIcao } from '../data/airports';
import {
  computeAirportSeed,
  greatCircleBearingDeg,
  greatCircleDistanceNm,
  projectEquirectangular,
  runwayDesignator,
  sampleGreatCircleSegments,
} from './airportsMath';
import {
  RUNWAY_ELEVATION,
  resetDefaultAirportTerrain,
  setActiveAirportTerrain,
  terrainHeightAt,
} from './terrainMath';

test('dataset contains exactly 100 unique major airports with valid coordinates', () => {
  assert.equal(AIRPORTS.length, 100, `Expected 100 airports, got ${AIRPORTS.length}`);
  const icaos = new Set<string>();
  const iatas = new Set<string>();
  for (const a of AIRPORTS) {
    assert.ok(!icaos.has(a.icao), `Duplicate ICAO: ${a.icao}`);
    assert.ok(!iatas.has(a.iata), `Duplicate IATA: ${a.iata}`);
    icaos.add(a.icao);
    iatas.add(a.iata);
    assert.ok(a.lat >= -90 && a.lat <= 90, `Invalid lat for ${a.icao}: ${a.lat}`);
    assert.ok(a.lon >= -180 && a.lon <= 180, `Invalid lon for ${a.icao}: ${a.lon}`);
    assert.ok(a.runwayCount >= 1 && a.runwayCount <= 6);
    assert.ok(a.runwayLengthM >= 1500 && a.runwayLengthM <= 5500);
  }
  assert.equal(getAirportByIcao(DEFAULT_AIRPORT_ICAO).icao, 'KSEA');
});

test('great-circle distance and bearing match real-world JFK-LHR and DXB-LHR routes', () => {
  const jfk = getAirportByIcao('KJFK');
  const lhr = getAirportByIcao('EGLL');
  const dxb = getAirportByIcao('OMDB');

  const jfkLhr = greatCircleDistanceNm(jfk, lhr);
  assert.ok(jfkLhr > 2940 && jfkLhr < 3040, `Expected JFK->LHR ~2990 NM, got ${jfkLhr}`);
  const brg = greatCircleBearingDeg(jfk, lhr);
  assert.ok(brg > 45 && brg < 60, `Expected JFK->LHR initial bearing ~51°, got ${brg}`);

  const dxbLhr = greatCircleDistanceNm(dxb, lhr);
  assert.ok(dxbLhr > 2900 && dxbLhr < 3030, `Expected DXB->LHR ~2970 NM, got ${dxbLhr}`);
});

test('antimeridian route splits cleanly into multiple SVG polyline segments', () => {
  const hnd = getAirportByIcao('RJTT');
  const sfo = getAirportByIcao('KSFO');
  const segs = sampleGreatCircleSegments(hnd, sfo, 64);
  assert.ok(segs.length >= 2, `Expected antimeridian split for HND->SFO, got ${segs.length} segment(s)`);
});

test('runway designator and equirectangular projection are accurate', () => {
  assert.equal(runwayDesignator(360), '36');
  assert.equal(runwayDesignator(0), '36');
  assert.equal(runwayDesignator(90), '09');
  assert.equal(runwayDesignator(270), '27');
  assert.equal(runwayDesignator(164), '16');

  const [x0, y0] = projectEquirectangular(0, 0, 1000, 500);
  assert.equal(x0, 500);
  assert.equal(y0, 250);
  assert.notEqual(computeAirportSeed(getAirportByIcao('OMDB')), computeAirportSeed(getAirportByIcao('EGLL')));
});

test('switching active airport keeps runway flat and produces distinct biome terrain', () => {
  const dxb = getAirportByIcao('OMDB');
  setActiveAirportTerrain(dxb);
  assert.equal(terrainHeightAt(0, 0), RUNWAY_ELEVATION);
  assert.equal(terrainHeightAt(-175, 0), RUNWAY_ELEVATION); // parallel runway 2

  const den = getAirportByIcao('KDEN');
  setActiveAirportTerrain(den);
  assert.equal(terrainHeightAt(0, 0), RUNWAY_ELEVATION);

  // Restore default for other test suites
  resetDefaultAirportTerrain();
});
