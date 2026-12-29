import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RUNWAY_ELEVATION,
  RUNWAY_HALF_L,
  RUNWAY_HALF_W,
  SEA_LEVEL,
  classifyBiome,
  isOnRunway,
  terrainHeightAt,
  terrainSlopeAt,
} from './terrainMath';

test('runway surface is completely flat at exact RUNWAY_ELEVATION', () => {
  const samplePoints = [
    [0, 0],
    [0, -RUNWAY_HALF_L + 10],
    [0, RUNWAY_HALF_L - 10],
    [-RUNWAY_HALF_W + 2, 120],
    [RUNWAY_HALF_W - 2, -240],
  ];
  for (const [x, z] of samplePoints) {
    assert.equal(terrainHeightAt(x, z), RUNWAY_ELEVATION, `Expected flat runway at (${x}, ${z})`);
    assert.ok(terrainSlopeAt(x, z) < 0.001, `Expected zero slope on runway at (${x}, ${z})`);
    assert.equal(isOnRunway(x, z), true);
  }
});

test('terrain is deterministic across repeated queries', () => {
  const h1 = terrainHeightAt(1250, -840);
  const h2 = terrainHeightAt(1250, -840);
  assert.equal(h1, h2);
});

test('west offshore is ocean below sea level and east inland rises into mountains', () => {
  const deepOcean = terrainHeightAt(-3400, -100);
  assert.ok(deepOcean < SEA_LEVEL, `Expected deep ocean < 0, got ${deepOcean}`);

  const eastMountain = terrainHeightAt(2800, 100);
  assert.ok(eastMountain > 180, `Expected alpine elevation > 180m, got ${eastMountain}`);
});

test('biome classifier distinguishes water, beach, rock cliffs, and snow peaks', () => {
  assert.equal(classifyBiome(-5, 0.02), 'water');
  assert.equal(classifyBiome(3.2, 0.05), 'sand');
  assert.equal(classifyBiome(95, 0.42), 'rock');
  assert.equal(classifyBiome(340, 0.12), 'snow');
  assert.equal(classifyBiome(120, 0.08), 'forest');
});
