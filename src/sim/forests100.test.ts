import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FORESTS_100,
  getForestByName,
  getForestForAirport,
} from '../data/forests100';
import {
  FOREST_STREAM_RADIUS_M,
  applySeasonalTintHex,
  computeForestStreamFade,
  generateForestLayout,
  isPointInForestRiver,
  isWithinForestStreamRadius,
  sanitizeForestRiver,
} from './forestLayout';
import { getAirportByIcao } from '../data/airports';
import {
  resetDefaultAirportTerrain,
  setActiveAirportTerrain,
  terrainHeightAt,
  terrainSlopeAt,
} from './terrainMath';

test('dataset includes exactly 100 unique major forests with valid ecological schemas', () => {
  assert.equal(FORESTS_100.length, 100, `Expected exactly 100 forests, got ${FORESTS_100.length}`);
  const names = new Set<string>();
  const biomes = new Set<string>();
  for (const f of FORESTS_100) {
    assert.ok(!names.has(f.name), `Duplicate forest name: ${f.name}`);
    names.add(f.name);
    biomes.add(f.biomeType);
    assert.ok(f.canopyHeightM >= 12 && f.canopyHeightM <= 115, `Invalid canopyHeightM for ${f.name}`);
    assert.ok(f.canopyDensity >= 0.3 && f.canopyDensity <= 0.95, `Invalid canopyDensity for ${f.name}`);
    assert.ok(f.treePalette.length >= 3 && f.treePalette.length <= 4, `Bad palette for ${f.name}`);
    assert.ok(f.areaSqKm > 0);
    assert.ok(f.centerLatLon[0] >= -90 && f.centerLatLon[0] <= 90);
    assert.ok(f.centerLatLon[1] >= -180 && f.centerLatLon[1] <= 180);
    const ap = getAirportByIcao(f.nearestIcao);
    assert.equal(ap.icao, f.nearestIcao, `Invalid nearestIcao ${f.nearestIcao} for ${f.name}`);
  }
  assert.ok(biomes.size >= 8, `Expected all 8 forest biomeTypes represented, got ${biomes.size}`);
});

test('iconic airport lookups resolve to expected forests and skip desert hubs', () => {
  assert.equal(getForestForAirport('SKBO')?.name, 'Amazon Rainforest');
  assert.equal(getForestForAirport('KSFO')?.name, 'Redwood National & State Parks');
  assert.equal(getForestForAirport('KSEA')?.name, 'Olympic Hoh Rainforest');
  assert.equal(getForestForAirport('EFHK')?.name, 'Scandinavian Taiga');
  assert.equal(getForestForAirport('EDDF')?.name, 'Black Forest (Schwarzwald)');
  assert.equal(getForestForAirport('KATL')?.name, 'Great Smoky Mountains Forest');
  assert.equal(getForestForAirport('KMIA')?.name, 'Everglades Mangrove Forest');
  assert.equal(getForestForAirport('YBBN')?.name, 'Daintree Rainforest');

  for (const desert of ['OMDB', 'OERK', 'KLAS', 'HECA', 'GMMN']) {
    assert.equal(getForestForAirport(desert), null, `Expected no forest bound to desert hub ${desert}`);
  }
});

test('seasonal tinting shifts temperate broadleaf toward autumn amber/gold/crimson while keeping tropical evergreen', () => {
  const summerBroad = applySeasonalTintHex('#255926', 'temperate_broadleaf', 0.33, 0.25);
  const autumnBroad = applySeasonalTintHex('#255926', 'temperate_broadleaf', 0.72, 0.25);
  const rSummer = (summerBroad >> 16) & 255;
  const rAutumn = (autumnBroad >> 16) & 255;
  assert.ok(rAutumn > rSummer + 70, `Expected autumn broadleaf red shift (summer=${rSummer}, autumn=${rAutumn})`);

  const summerTrop = applySeasonalTintHex('#1c5a2a', 'tropical_rainforest', 0.33, 0.5);
  const winterTrop = applySeasonalTintHex('#1c5a2a', 'tropical_rainforest', 0.95, 0.5);
  assert.equal(summerTrop, winterTrop, 'Tropical rainforest must stay evergreen across seasons');

  const summerTaiga = applySeasonalTintHex('#1d4232', 'boreal_taiga', 0.33, 0.5, 63.5, true);
  const winterTaigaUpper = applySeasonalTintHex('#1d4232', 'boreal_taiga', 0.98, 0.5, 63.5, true);
  const winterTaigaLower = applySeasonalTintHex('#1d4232', 'boreal_taiga', 0.98, 0.5, 63.5, false);
  assert.ok(((winterTaigaUpper >> 16) & 255) > ((summerTaiga >> 16) & 255) + 60, 'Expected winter frost brightening on upper boreal taiga tiers');
  assert.ok(((winterTaigaLower >> 16) & 255) < ((winterTaigaUpper >> 16) & 255) - 55, 'Expected lower boreal tiers to stay dark green under winter snow');

  // Verify direct lookup for bindToAirport:false forests and smooth 12 km cross-fade
  assert.equal(getForestByName('Congo Basin Rainforest')?.biomeType, 'tropical_rainforest');
  assert.equal(getForestByName('Siberian Taiga')?.biomeType, 'boreal_taiga');
  assert.equal(getForestByName('Tongass National Forest')?.biomeType, 'temperate_rainforest');
  assert.equal(computeForestStreamFade(0, 0), 1);
  assert.ok(computeForestStreamFade(10750, 0) > 0 && computeForestStreamFade(10750, 0) < 1);
  assert.equal(computeForestStreamFade(FOREST_STREAM_RADIUS_M + 100, 0), 0);
});

test('forest layout respects runway/city exclusion, river channels, and 12 km LOD radius', () => {
  const amazon = getForestForAirport('SKBO')!;
  const bogota = getAirportByIcao('SKBO');
  setActiveAirportTerrain(bogota);
  try {
    const layout = generateForestLayout(amazon, {
      seed: 42,
      runwayCount: bogota.runwayCount,
      runwayHalfL: 1200,
      cityExcludeX: 1900,
      cityExcludeZ: -1250,
      cityExcludeR: 920,
      maxTrees: 320,
      sampleHeight: terrainHeightAt,
      sampleSlope: terrainSlopeAt,
    });
    assert.ok(layout.trees.length >= 120, `Expected dense Amazon trees, got ${layout.trees.length}`);
    assert.ok(layout.riverSpline.length >= 20, 'Expected Rio Negro / Amazon river spline');

    const safeRiver = sanitizeForestRiver(amazon.riverSystem, bogota.runwayCount);
    for (const p of layout.riverSpline) {
      const overlapsRunway = Math.abs(p.x) < 260 && Math.abs(p.z) < 1200;
      assert.equal(overlapsRunway, false, `River spline clipped runway at (${p.x}, ${p.z})`);
    }

    for (const t of layout.trees) {
      assert.equal(
        isPointInForestRiver(safeRiver, t.x, t.z, 10),
        false,
        `Tree spawned inside river at (${t.x}, ${t.z})`,
      );
      const insideRunway = t.x > -275 && t.x < 290 && Math.abs(t.z) < 1420;
      assert.equal(insideRunway, false, 'Tree leaked onto runway corridor');
    }

    assert.equal(isWithinForestStreamRadius(0, 0, FOREST_STREAM_RADIUS_M - 100, 0), true);
    assert.equal(isWithinForestStreamRadius(0, 0, FOREST_STREAM_RADIUS_M + 200, 0), false);
  } finally {
    resetDefaultAirportTerrain();
  }
});
