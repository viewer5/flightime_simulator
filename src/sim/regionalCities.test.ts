import assert from 'node:assert/strict';
import test from 'node:test';
import { AIRPORTS, ALL_AIRPORTS, getAirportByIcao } from '../data/airports';
import { CITIES_50 } from '../data/cities50';
import { EUROPE_REGIONAL_AIRPORTS } from '../data/europeCities';
import { ISRAEL_CITIES, ISRAEL_REGIONAL_AIRPORTS } from '../data/israelCities';
import { US_CITIES_CORE, US_STATES } from '../data/usCitiesCore';
import { regionalCityIndex } from './citySpatialIndex';
import {
  classifyIsraelMicroBiome,
  projectCityToWorldXZ,
  synthesizeCityBlueprint,
  worldXZToLatLon,
} from './regionalGeo';

test('preserves global AIRPORTS (100) and CITIES_50 (50) while exposing ALL_AIRPORTS', () => {
  assert.equal(AIRPORTS.length, 100);
  assert.equal(CITIES_50.length, 50);
  assert.equal(
    ALL_AIRPORTS.length,
    100 + ISRAEL_REGIONAL_AIRPORTS.length + EUROPE_REGIONAL_AIRPORTS.length,
  );
  for (const icao of ['LLBG', 'LLER', 'LLHA', 'LLHZ', 'LLIB']) {
    const ap = getAirportByIcao(icao);
    assert.equal(ap.icao, icao);
    assert.equal(ap.country, 'Israel');
  }
});

test('ISRAEL_CITIES covers complete official network with accurate negative rift elevations', () => {
  assert.ok(ISRAEL_CITIES.length >= 78, `Expected >= 78 Israeli cities, got ${ISRAEL_CITIES.length}`);
  const tiberias = ISRAEL_CITIES.find((c) => c.name === 'Tiberias');
  const deadSea = ISRAEL_CITIES.find((c) => c.name.includes('Dead Sea'));
  assert.ok(tiberias && tiberias.elevationFt < -600);
  assert.ok(deadSea && deadSea.elevationFt < -1300);
  for (const c of ISRAEL_CITIES) {
    assert.equal(c.country, 'IL');
    assert.ok(c.lat >= 29.4 && c.lat <= 33.4, `Invalid lat for ${c.name}: ${c.lat}`);
    assert.ok(c.lon >= 34.4 && c.lon <= 35.8, `Invalid lon for ${c.name}: ${c.lon}`);
    assert.ok(['LLBG', 'LLER', 'LLHA', 'LLHZ', 'LLIB'].includes(c.nearestIcao));
  }
});

test('US_CITIES_CORE covers all 50 states + DC and includes small towns (<25k pop)', () => {
  assert.equal(US_STATES.length, 51);
  const coveredStates = new Set(US_CITIES_CORE.map((c) => c.state));
  for (const st of US_STATES) {
    assert.ok(coveredStates.has(st.code), `Missing US state ${st.code}`);
  }
  const smallTowns = US_CITIES_CORE.filter((c) => c.isSmallTown);
  assert.ok(smallTowns.length >= 8, `Expected >= 8 small US towns, got ${smallTowns.length}`);
});

test('SpatialCityIndex 25 km radius query clusters Gush Dan and excludes Eilat', () => {
  const nearTlv = regionalCityIndex.queryRadiusKm(32.0853, 34.7818, 25);
  const names = nearTlv.map((c) => c.name);
  assert.ok(names.includes('Tel Aviv-Yafo'));
  assert.ok(names.includes('Ramat Gan'));
  assert.ok(names.includes('Holon'));
  assert.ok(names.includes('Petah Tikva'));
  assert.ok(!names.includes('Eilat'));
});

test('classifyIsraelMicroBiome and coordinate roundtrip work accurately', () => {
  assert.equal(classifyIsraelMicroBiome(32.0853, 34.7818), 'coastal_plain');
  assert.equal(classifyIsraelMicroBiome(31.7683, 35.2137), 'judean_hills');
  assert.equal(classifyIsraelMicroBiome(32.794, 34.9896), 'mount_carmel');
  assert.equal(classifyIsraelMicroBiome(32.7922, 35.5312), 'galilee_kinneret');
  assert.equal(classifyIsraelMicroBiome(31.1997, 35.3627), 'dead_sea');
  assert.equal(classifyIsraelMicroBiome(29.5577, 34.9519), 'eilat_red_sea');

  const xz = projectCityToWorldXZ(32.0853, 34.7818, 32.1624, 34.8447);
  assert.ok(xz.x > 0 && xz.z < 0); // Herzliya is NE of Tel Aviv
  const ll = worldXZToLatLon(32.0853, 34.7818, xz.x, xz.z);
  assert.ok(Math.abs(ll.lat - 32.1624) < 0.0005);
  assert.ok(Math.abs(ll.lon - 34.8447) < 0.0005);
});

test('synthesizeCityBlueprint builds hero Israeli skylines and water_tower_civic for small towns', () => {
  const jer = ISRAEL_CITIES.find((c) => c.name === 'Jerusalem')!;
  const jerBp = synthesizeCityBlueprint(jer);
  assert.ok(jerBp.landmarks.some((l) => l.kind === 'dome_of_the_rock'));

  const smallTown = US_CITIES_CORE.find((c) => c.isSmallTown)!;
  const townBp = synthesizeCityBlueprint(smallTown);
  assert.ok(townBp.landmarks.some((l) => l.kind === 'water_tower_civic'));
  assert.ok(townBp.maxBuildingHeightM <= 40);
});
