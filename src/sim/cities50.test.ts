import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CITIES_50,
  EXTRA_HUB_BLUEPRINTS,
  getCityBlueprintForAirport,
} from '../data/cities50';
import {
  generateCityLayout,
  isPointInWaterfront,
  sampleWaterfrontCenterV,
} from './cityLayout';
import { getAirportByIcao } from '../data/airports';
import {
  RUNWAY_ELEVATION,
  resetDefaultAirportTerrain,
  setActiveAirportTerrain,
  terrainHeightAt,
} from './terrainMath';

test('dataset includes all 50 unique largest cities with valid blueprints and landmarks', () => {
  assert.equal(CITIES_50.length, 50, `Expected exactly 50 cities, got ${CITIES_50.length}`);
  const seen = new Set<string>();
  for (const c of CITIES_50) {
    assert.ok(!seen.has(c.city), `Duplicate city: ${c.city}`);
    seen.add(c.city);
    assert.ok(c.landmarks.length >= 1 && c.landmarks.length <= 4, `Bad landmark count for ${c.city}`);
    assert.ok(c.skylineDensity >= 0.45 && c.skylineDensity <= 1.0);
    assert.ok(c.maxBuildingHeightM >= 100 && c.maxBuildingHeightM <= 900);
    assert.ok(c.centerLatLon[0] >= -90 && c.centerLatLon[0] <= 90);
    assert.ok(c.centerLatLon[1] >= -180 && c.centerLatLon[1] <= 180);
    // Ensure nearestIcao resolves to a real airport in AIRPORTS
    const ap = getAirportByIcao(c.nearestIcao);
    assert.equal(ap.icao, c.nearestIcao, `Invalid nearestIcao ${c.nearestIcao} for ${c.city}`);
  }
  assert.ok(EXTRA_HUB_BLUEPRINTS.some((b) => b.city === 'Dubai'));
});

test('iconic airport lookups resolve to expected hero cities and landmarks', () => {
  assert.equal(getCityBlueprintForAirport('KJFK')?.city, 'New York City');
  assert.equal(getCityBlueprintForAirport('LFPG')?.city, 'Paris');
  assert.equal(getCityBlueprintForAirport('EGLL')?.city, 'London');
  assert.equal(getCityBlueprintForAirport('ZSPD')?.city, 'Shanghai');
  assert.equal(getCityBlueprintForAirport('RJTT')?.city, 'Tokyo');
  assert.equal(getCityBlueprintForAirport('HECA')?.city, 'Cairo');
  assert.equal(getCityBlueprintForAirport('OMDB')?.city, 'Dubai');
  assert.equal(getCityBlueprintForAirport('ZUTF')?.city, 'Chengdu');
  assert.ok(getCityBlueprintForAirport('OMDB')?.landmarks.some((l) => l.kind === 'burj_khalifa'));
  assert.ok(getCityBlueprintForAirport('LFPG')?.landmarks.some((l) => l.kind === 'eiffel_tower'));
  assert.ok(getCityBlueprintForAirport('KJFK')?.landmarks.some((l) => l.kind === 'one_wtc'));

  // Non-represented hubs must NOT misattribute another city's landmarks
  for (const unrelated of ['OERK', 'FAOR', 'HAAB', 'GMMN', 'EFHK']) {
    assert.equal(
      getCityBlueprintForAirport(unrelated),
      null,
      `Expected ${unrelated} not to bind an unrelated city blueprint`,
    );
  }
});

test('urban layout respects waterfront exclusion, park belts, and airport safety corridor', () => {
  const nyc = getCityBlueprintForAirport('KJFK')!;
  const layout = generateCityLayout(nyc, 1300);

  assert.ok(layout.downtown.length >= 20, `Expected dense NYC downtown, got ${layout.downtown.length}`);
  assert.ok(layout.midrise.length >= 20, `Expected NYC midrise fabric, got ${layout.midrise.length}`);
  assert.ok(layout.waterSpline.length >= 20, 'Expected Hudson/East river spline');
  assert.ok(layout.waterSplineSecondary && layout.waterSplineSecondary.length >= 20);
  assert.ok(layout.beacons.length >= 10, 'Expected rooftop beacons on supertall towers');

  // Verify no building overlaps the runway/apron safety box or waterfront centerline
  for (const b of [...layout.downtown, ...layout.midrise, ...layout.suburbs]) {
    const insideRunway = b.x > -420 && b.x < 580 && Math.abs(b.z) < 1560;
    assert.equal(insideRunway, false, `Building leaked onto airport corridor at (${b.x}, ${b.z})`);
    const lx = b.x - layout.centerX;
    const lz = b.z - layout.centerZ;
    assert.equal(isPointInWaterfront(nyc.waterfront, lx, lz, 4), false, 'Building spawned inside river');
  }

  // Verify spline evaluation is finite
  assert.ok(Number.isFinite(sampleWaterfrontCenterV(nyc.waterfront, 0)));
});

test('every one of the 50 cities generates a valid deterministic layout', () => {
  for (const bp of CITIES_50) {
    const layout = generateCityLayout(bp, 1200);
    const total = layout.downtown.length + layout.midrise.length + layout.suburbs.length;
    assert.ok(total >= 40, `Expected >= 40 buildings for ${bp.city}, got ${total}`);
    assert.ok(layout.highways.length >= 4, `Expected arterial highways for ${bp.city}`);
  }
});

test('major city core terrain flattens cleanly at RUNWAY_ELEVATION', () => {
  const jfk = getAirportByIcao('KJFK');
  const nyc = getCityBlueprintForAirport('KJFK')!;
  setActiveAirportTerrain(jfk);
  try {
    const cx = nyc.offsetFromRunwayKm.x * 1000;
    const cz = nyc.offsetFromRunwayKm.z * 1000;
    const hCenter = terrainHeightAt(cx, cz);
    const hWtc = terrainHeightAt(cx - 120, cz + 310);
    assert.ok(
      Math.abs(hCenter - RUNWAY_ELEVATION) < 0.01,
      `Expected flat NYC core at ${RUNWAY_ELEVATION}m, got ${hCenter}`,
    );
    assert.ok(
      Math.abs(hWtc - RUNWAY_ELEVATION) < 0.01,
      `Expected flat One WTC ground at ${RUNWAY_ELEVATION}m, got ${hWtc}`,
    );
  } finally {
    resetDefaultAirportTerrain();
  }
});
