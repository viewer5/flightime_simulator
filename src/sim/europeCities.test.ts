import assert from 'node:assert/strict';
import test from 'node:test';
import { AIRPORTS, ALL_AIRPORTS, getAirportByIcao } from '../data/airports';
import { EUROPE_CITIES_CORE, EUROPE_COUNTRIES } from '../data/europeCities';
import { regionalCityIndex } from './citySpatialIndex';
import { regionalThemeForCoord, synthesizeCityBlueprint } from './regionalGeo';

test('AIRPORTS stays exactly 100 while ALL_AIRPORTS includes iconic European scenic hubs', () => {
  assert.equal(AIRPORTS.length, 100);
  const required = [
    'EGLL', 'LFPG', 'EHAM', 'EDDF', 'LEMD', 'LIRF', 'LSZH',
    'LOWI', 'LPMA', 'LGAV', 'EFHK', 'ENGM', 'BIKF', 'LFMN',
  ];
  for (const icao of required) {
    assert.ok(ALL_AIRPORTS.some((a) => a.icao === icao), `Missing airport ${icao}`);
    assert.equal(getAirportByIcao(icao).icao, icao);
  }
});

test('EUROPE_COUNTRIES covers 44+ sovereign European countries and microstates', () => {
  assert.ok(EUROPE_COUNTRIES.length >= 44);
  for (const code of ['AD', 'LI', 'LU', 'MC', 'SM', 'VA', 'UK', 'FR', 'DE', 'IT', 'ES', 'CH', 'NO', 'GR', 'IS']) {
    assert.ok(EUROPE_COUNTRIES.some((c) => c.code === code), `Missing country ${code}`);
  }
});

test('EUROPE_CITIES_CORE has 120+ cities covering every country and small towns', () => {
  assert.ok(EUROPE_CITIES_CORE.length >= 120, `Got ${EUROPE_CITIES_CORE.length}`);
  const presentCodes = new Set(EUROPE_CITIES_CORE.map((c) => c.state));
  for (const meta of EUROPE_COUNTRIES) {
    assert.ok(presentCodes.has(meta.code), `No city embedded for ${meta.name} (${meta.code})`);
  }
  assert.ok(EUROPE_CITIES_CORE.some((c) => c.isSmallTown && c.name === 'Zermatt'));
  assert.ok(EUROPE_CITIES_CORE.some((c) => c.isSmallTown && c.name === 'Hallstatt'));
  assert.ok(EUROPE_CITIES_CORE.some((c) => c.isSmallTown && c.name === 'Bled'));
});

test('SpatialCityIndex filters European cities by country code without colliding with US states', () => {
  const fr = regionalCityIndex.search('', 'EU', 'FR', 50);
  assert.ok(fr.length >= 10);
  assert.ok(fr.every((c) => c.country === 'EU' && c.state === 'FR'));

  const ch = regionalCityIndex.search('Zermatt', 'EU', 'CH', 10);
  assert.equal(ch.length, 1);
  assert.equal(ch[0].name, 'Zermatt');

  // Verify Israel radius still works cleanly alongside Europe
  const nearTlv = regionalCityIndex.queryRadiusKm(32.0853, 34.7818, 25);
  assert.ok(nearTlv.some((c) => c.name === 'Tel Aviv-Yafo'));
});

test('regionalThemeForCoord classifies European sub-regions without overriding Israel', () => {
  assert.equal(regionalThemeForCoord(51.5074, -0.1278, 'EU'), 'eu_atlantic');
  assert.equal(regionalThemeForCoord(41.9028, 12.4964, 'EU'), 'eu_med');
  assert.equal(regionalThemeForCoord(47.2692, 11.4041, 'EU'), 'eu_alpine');
  assert.equal(regionalThemeForCoord(60.3913, 5.3221, 'EU'), 'eu_nordic');
  assert.equal(regionalThemeForCoord(52.2297, 21.0122, 'EU'), 'eu_eastern');
  assert.equal(regionalThemeForCoord(31.7683, 35.2137, 'IL'), 'il_judean');
});

test('synthesizeCityBlueprint maps iconic European hero landmarks and eu_church_spire for small towns', () => {
  const findEu = (name: string) => EUROPE_CITIES_CORE.find((c) => c.name === name)!;

  assert.ok(synthesizeCityBlueprint(findEu('Paris')).landmarks.some((l) => l.kind === 'eiffel_tower'));
  assert.ok(synthesizeCityBlueprint(findEu('London')).landmarks.some((l) => l.kind === 'tower_bridge'));
  assert.ok(synthesizeCityBlueprint(findEu('Rome')).landmarks.some((l) => l.kind === 'colosseum'));
  assert.ok(synthesizeCityBlueprint(findEu('Rome')).landmarks.some((l) => l.kind === 'st_peters'));
  assert.ok(synthesizeCityBlueprint(findEu('Barcelona')).landmarks.some((l) => l.kind === 'sagrada_familia'));
  assert.ok(synthesizeCityBlueprint(findEu('Athens')).landmarks.some((l) => l.kind === 'acropolis_parthenon'));
  assert.ok(synthesizeCityBlueprint(findEu('Berlin')).landmarks.some((l) => l.kind === 'brandenburg_gate'));
  assert.ok(synthesizeCityBlueprint(findEu('Berlin')).landmarks.some((l) => l.kind === 'fernsehturm'));
  assert.ok(synthesizeCityBlueprint(findEu('Zermatt')).landmarks.some((l) => l.kind === 'matterhorn_peak'));
  assert.ok(synthesizeCityBlueprint(findEu('Prague')).landmarks.some((l) => l.kind === 'charles_bridge'));

  const hallstatt = synthesizeCityBlueprint(findEu('Hallstatt'));
  assert.ok(hallstatt.landmarks.some((l) => l.kind === 'eu_church_spire'));
});
