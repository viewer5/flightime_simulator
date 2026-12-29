import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getAirportByIcao } from '../data/airports';
import {
  TERRARIUM_TILE_SIZE,
  computeLatitudeSnowLineM,
  decodeTerrariumPixel,
  latLonToTileFloat,
  latLonToTileXY,
  metersPerPixelAtLat,
  sampleDemHeightMeters,
  stitchTerrariumTiles,
  tileXYToLatLonBounds,
  wrapTileX,
} from './demMath';
import {
  RUNWAY_ELEVATION,
  getActiveRunwayElevation,
  getTerrainSource,
  resetDefaultAirportTerrain,
  setActiveAirportTerrain,
  setActiveDemGrid,
  terrainHeightAt,
} from './terrainMath';

function makeFlatTile(valueM: number): Float32Array {
  const arr = new Float32Array(TERRARIUM_TILE_SIZE * TERRARIUM_TILE_SIZE);
  arr.fill(valueM);
  return arr;
}

describe('Web Mercator slippy-map tile coordinates', () => {
  it('computes accurate tile coordinates and bounds for KSEA, KSFO, and SKBO', () => {
    const ksea = latLonToTileXY(47.4502, -122.3088, 11);
    assert.equal(ksea.z, 11);
    const bounds = tileXYToLatLonBounds(ksea.x, ksea.y, 11);
    assert.ok(47.4502 <= bounds.north && 47.4502 >= bounds.south);
    assert.ok(-122.3088 >= bounds.west && -122.3088 <= bounds.east);

    const ksfo = latLonToTileXY(37.6213, -122.379, 11);
    const ksfoBounds = tileXYToLatLonBounds(ksfo.x, ksfo.y, 11);
    assert.ok(37.6213 <= ksfoBounds.north && 37.6213 >= ksfoBounds.south);
    assert.ok(-122.379 >= ksfoBounds.west && -122.379 <= ksfoBounds.east);

    const skbo = latLonToTileXY(4.7016, -74.1469, 11);
    const skboBounds = tileXYToLatLonBounds(skbo.x, skbo.y, 11);
    assert.ok(4.7016 <= skboBounds.north && 4.7016 >= skboBounds.south);
    assert.ok(-74.1469 >= skboBounds.west && -74.1469 <= skboBounds.east);
  });

  it('wraps longitude tile X cleanly across the antimeridian', () => {
    const n = 1 << 11;
    assert.equal(wrapTileX(-1, 11), n - 1);
    assert.equal(wrapTileX(n, 11), 0);
  });
});

describe('AWS Terrarium RGB elevation decoding', () => {
  it('decodes sea level, Mount Everest, and sub-sea ocean depths accurately', () => {
    assert.equal(decodeTerrariumPixel(128, 0, 0), 0);
    const everest = decodeTerrariumPixel(162, 144, 218);
    assert.ok(Math.abs(everest - 8848.85) < 0.05, `Expected ~8848.85m, got ${everest}`);
    assert.equal(decodeTerrariumPixel(127, 156, 0), -100);
  });
});

describe('Multi-tile stitching and bilinear interpolation', () => {
  it('interpolates smoothly across adjacent tile seams without discontinuities', () => {
    const zoom = 11;
    const centerLat = 47.4502;
    const centerLon = -122.3088;
    const { fx, fy } = latLonToTileFloat(centerLat, centerLon, zoom);
    const cx = Math.floor(fx);
    const cy = Math.floor(fy);

    const tiles = new Map<string, Float32Array>();
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const tx = wrapTileX(cx + dx, zoom);
        const ty = cy + dy;
        const arr = new Float32Array(TERRARIUM_TILE_SIZE * TERRARIUM_TILE_SIZE);
        for (let py = 0; py < TERRARIUM_TILE_SIZE; py++) {
          const gy = (dy + 1) * TERRARIUM_TILE_SIZE + py;
          for (let px = 0; px < TERRARIUM_TILE_SIZE; px++) {
            const gx = (dx + 1) * TERRARIUM_TILE_SIZE + px;
            // Smooth linear slope across the entire 3×3 stitched patch (crosses all tile boundaries)
            arr[py * TERRARIUM_TILE_SIZE + px] = gx * 1.5 + gy * 0.5;
          }
        }
        tiles.set(`${zoom}/${tx}/${ty}`, arr);
      }
    }

    const grid = stitchTerrariumTiles({
      zoom,
      centerLat,
      centerLon,
      gridRadius: 1,
      tiles,
    });
    assert.ok(grid, 'Expected stitched DEM grid');
    assert.equal(grid.loadedTiles, 9);
    assert.equal(grid.totalTiles, 9);

    const mpp = metersPerPixelAtLat(centerLat, zoom);
    const h0 = sampleDemHeightMeters(grid, 0, 0);
    const hEast = sampleDemHeightMeters(grid, mpp * 10, 0);
    const hWest = sampleDemHeightMeters(grid, -mpp * 10, 0);
    assert.ok(Math.abs(hEast - h0 - 15) < 0.05);
    assert.ok(Math.abs(h0 - hWest - 15) < 0.05);

    // Check seam between center tile and east tile directly
    const eastEdgeOffset = (TERRARIUM_TILE_SIZE - (fx - cx) * TERRARIUM_TILE_SIZE) * mpp;
    const hBefore = sampleDemHeightMeters(grid, eastEdgeOffset - mpp * 0.5, 0);
    const hAfter = sampleDemHeightMeters(grid, eastEdgeOffset + mpp * 0.5, 0);
    assert.ok(Math.abs(hAfter - hBefore - 1.5) < 0.05);
  });

  it('returns null when center tile is missing', () => {
    const tiles = new Map<string, Float32Array>();
    const grid = stitchTerrariumTiles({
      zoom: 11,
      centerLat: 47.4502,
      centerLon: -122.3088,
      gridRadius: 1,
      tiles,
    });
    assert.equal(grid, null);
  });
});

describe('DEM airport runway grading and clean fallback reset', () => {
  it('grades airport runway footprint to exact elevationFt in meters and resets cleanly', () => {
    const skbo = getAirportByIcao('SKBO');
    const zoom = 11;
    const { fx, fy } = latLonToTileFloat(skbo.lat, skbo.lon, zoom);
    const cx = Math.floor(fx);
    const cy = Math.floor(fy);

    const tiles = new Map<string, Float32Array>();
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        tiles.set(`${zoom}/${wrapTileX(cx + dx, zoom)}/${cy + dy}`, makeFlatTile(2820));
      }
    }

    const grid = stitchTerrariumTiles({
      zoom,
      centerLat: skbo.lat,
      centerLon: skbo.lon,
      gridRadius: 1,
      tiles,
    });
    assert.ok(grid);

    try {
      setActiveAirportTerrain(skbo);
      setActiveDemGrid(grid);
      assert.equal(getTerrainSource(), 'dem');

      const expectedElevM = skbo.elevationFt * 0.3048;
      assert.ok(Math.abs(getActiveRunwayElevation() - expectedElevM) < 0.01);
      // Center of runway must be graded flat to exact airport elevation
      assert.ok(Math.abs(terrainHeightAt(0, 0) - expectedElevM) < 0.01);
      // Far outside skirt must reflect real DEM elevation (2820m)
      assert.ok(Math.abs(terrainHeightAt(2500, 2500) - 2820) < 0.5);
    } finally {
      resetDefaultAirportTerrain();
    }

    assert.equal(getTerrainSource(), 'procedural');
    assert.equal(getActiveRunwayElevation(), RUNWAY_ELEVATION);
    assert.equal(terrainHeightAt(0, 0), RUNWAY_ELEVATION);
  });

  it('adjusts real-world snow line elevation realistically with latitude', () => {
    assert.ok(computeLatitudeSnowLineM(5) > computeLatitudeSnowLineM(45));
    assert.ok(computeLatitudeSnowLineM(45) > computeLatitudeSnowLineM(68));
  });
});
