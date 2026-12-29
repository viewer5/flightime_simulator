/**
 * Pure Web Mercator slippy-map math, AWS Open Data Terrarium RGB elevation decoding,
 * seamless multi-tile stitching, and bilinear height sampling.
 * Zero DOM or Three.js dependencies so unit tests run directly in node:test.
 */

const MAX_LAT = 85.05112878;
const EARTH_EQUATOR_CIRCUMFERENCE_M = 40075016.68557849;
export const TERRARIUM_TILE_SIZE = 256;
export const DEM_WATER_THRESHOLD_M = 0.2;

export interface TileCoord {
  z: number;
  x: number;
  y: number;
}

export interface LatLonBounds {
  north: number;
  south: number;
  west: number;
  east: number;
}

export interface TerrariumTileGrid {
  zoom: number;
  minTileX: number;
  minTileY: number;
  gridSize: number;
  tileSize: number;
  centerLat: number;
  centerLon: number;
  centerPixelX: number;
  centerPixelY: number;
  metersPerPixelX: number;
  metersPerPixelZ: number;
  /** Contiguous row-major elevation grid in meters (north = row 0, west = col 0) */
  elevations: Float32Array;
  stitchedSize: number;
  minElevM: number;
  maxElevM: number;
  hasWater: boolean;
  centerElevM: number;
  loadedTiles: number;
  totalTiles: number;
}

export function clampLatitude(lat: number): number {
  return Math.max(-MAX_LAT, Math.min(MAX_LAT, lat));
}

export function wrapTileX(x: number, zoom: number): number {
  const n = 1 << zoom;
  return ((x % n) + n) % n;
}

/** Floating-point Web Mercator tile coordinates for a given (lat, lon, zoom) */
export function latLonToTileFloat(
  lat: number,
  lon: number,
  zoom: number,
): { fx: number; fy: number } {
  const clampedLat = clampLatitude(lat);
  const latRad = (clampedLat * Math.PI) / 180;
  const n = 1 << zoom;
  const fx = ((lon + 180) / 360) * n;
  const fy =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { fx, fy };
}

/** Integer slippy-map tile coordinates (z, x, y) for a given (lat, lon, zoom) */
export function latLonToTileXY(lat: number, lon: number, zoom: number): TileCoord {
  const { fx, fy } = latLonToTileFloat(lat, lon, zoom);
  const n = 1 << zoom;
  const x = wrapTileX(Math.floor(fx), zoom);
  const y = Math.max(0, Math.min(n - 1, Math.floor(fy)));
  return { z: zoom, x, y };
}

/** Geographic lat/lon bounding box for slippy-map tile (x, y, zoom) */
export function tileXYToLatLonBounds(x: number, y: number, zoom: number): LatLonBounds {
  const n = 1 << zoom;
  const west = (x / n) * 360 - 180;
  const east = ((x + 1) / n) * 360 - 180;
  const north = (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI;
  const south = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 1)) / n))) * 180) / Math.PI;
  return { north, south, west, east };
}

/**
 * Decode a single AWS Terrarium PNG pixel (RGB 0..255) into real-world elevation in meters.
 * Formula: elevationMeters = (R * 256 + G + B / 256) - 32768
 */
export function decodeTerrariumPixel(r: number, g: number, b: number): number {
  return r * 256 + g + b / 256 - 32768;
}

/** Ground resolution in meters per pixel at the given latitude and zoom level */
export function metersPerPixelAtLat(lat: number, zoom: number, tileSize = TERRARIUM_TILE_SIZE): number {
  const clampedLat = clampLatitude(lat);
  const cosLat = Math.max(0.12, Math.cos((clampedLat * Math.PI) / 180));
  return (EARTH_EQUATOR_CIRCUMFERENCE_M * cosLat) / ((1 << zoom) * tileSize);
}

/**
 * Choose a zoom level and grid radius that covers ~40–60 km cleanly around any latitude
 * with minimal tile fetches (3×3 = 9 tiles).
 */
export function selectTerrariumGridParams(lat: number): { zoom: number; gridRadius: number } {
  const absLat = Math.abs(lat);
  if (absLat >= 56) {
    return { zoom: 10, gridRadius: 1 };
  }
  return { zoom: 11, gridRadius: 1 };
}

/**
 * Stitch a grid of decoded Terrarium tiles into one contiguous Float32Array elevation patch.
 * Missing tiles (if an edge tile failed transiently) are filled with the average valid edge elevation
 * so there are never abrupt drops to 0m. Returns null if zero tiles (or center tile) loaded.
 */
export function stitchTerrariumTiles(opts: {
  zoom: number;
  centerLat: number;
  centerLon: number;
  gridRadius: number;
  tileSize?: number;
  tiles: Map<string, Float32Array>;
}): TerrariumTileGrid | null {
  const tileSize = opts.tileSize ?? TERRARIUM_TILE_SIZE;
  const gridRadius = Math.max(0, opts.gridRadius);
  const gridSize = gridRadius * 2 + 1;
  const totalTiles = gridSize * gridSize;

  const { fx, fy } = latLonToTileFloat(opts.centerLat, opts.centerLon, opts.zoom);
  const centerTileX = Math.floor(fx);
  const centerTileY = Math.floor(fy);
  const minTileX = centerTileX - gridRadius;
  const minTileY = centerTileY - gridRadius;
  const maxYIdx = (1 << opts.zoom) - 1;

  const centerKey = `${opts.zoom}/${wrapTileX(centerTileX, opts.zoom)}/${Math.max(0, Math.min(maxYIdx, centerTileY))}`;
  const centerTile = opts.tiles.get(centerKey);
  if (!centerTile) return null;

  const stitchedSize = gridSize * tileSize;
  const elevations = new Float32Array(stitchedSize * stitchedSize);
  let loadedTiles = 0;

  // Compute fallback mean from loaded tiles in case an outer tile missed
  let sum = 0;
  let count = 0;
  for (let gy = 0; gy < gridSize; gy++) {
    const ty = Math.max(0, Math.min(maxYIdx, minTileY + gy));
    for (let gx = 0; gx < gridSize; gx++) {
      const tx = wrapTileX(minTileX + gx, opts.zoom);
      const tile = opts.tiles.get(`${opts.zoom}/${tx}/${ty}`);
      if (!tile) continue;
      loadedTiles++;
      // Sample stride for fast mean estimate
      for (let i = 0; i < tile.length; i += 64) {
        const v = tile[i];
        if (Number.isFinite(v)) {
          sum += v;
          count++;
        }
      }
    }
  }

  if (loadedTiles === 0) return null;
  const fallbackElev = count > 0 ? sum / count : 0;

  let minElevM = Infinity;
  let maxElevM = -Infinity;
  let waterCount = 0;

  for (let gy = 0; gy < gridSize; gy++) {
    const ty = Math.max(0, Math.min(maxYIdx, minTileY + gy));
    for (let gx = 0; gx < gridSize; gx++) {
      const tx = wrapTileX(minTileX + gx, opts.zoom);
      const tile = opts.tiles.get(`${opts.zoom}/${tx}/${ty}`);
      const baseX = gx * tileSize;
      const baseY = gy * tileSize;

      for (let py = 0; py < tileSize; py++) {
        const dstRow = (baseY + py) * stitchedSize + baseX;
        const srcRow = py * tileSize;
        for (let px = 0; px < tileSize; px++) {
          const val = tile ? tile[srcRow + px] : fallbackElev;
          const clean = Number.isFinite(val) ? val : fallbackElev;
          elevations[dstRow + px] = clean;
          if (clean < minElevM) minElevM = clean;
          if (clean > maxElevM) maxElevM = clean;
          if (clean <= DEM_WATER_THRESHOLD_M) waterCount++;
        }
      }
    }
  }

  const centerPixelX = (fx - minTileX) * tileSize;
  const centerPixelY = (fy - minTileY) * tileSize;
  const mpp = metersPerPixelAtLat(opts.centerLat, opts.zoom, tileSize);

  const grid: TerrariumTileGrid = {
    zoom: opts.zoom,
    minTileX,
    minTileY,
    gridSize,
    tileSize,
    centerLat: opts.centerLat,
    centerLon: opts.centerLon,
    centerPixelX,
    centerPixelY,
    metersPerPixelX: mpp,
    metersPerPixelZ: mpp,
    elevations,
    stitchedSize,
    minElevM: Number.isFinite(minElevM) ? minElevM : 0,
    maxElevM: Number.isFinite(maxElevM) ? maxElevM : 0,
    hasWater: waterCount >= 24,
    centerElevM: 0,
    loadedTiles,
    totalTiles,
  };

  grid.centerElevM = sampleDemHeightMeters(grid, 0, 0);
  return grid;
}

/**
 * Sample real-world elevation in meters using bilinear interpolation across the stitched DEM grid.
 * World orientation: +X = East, -Z = North (+Z = South).
 */
export function sampleDemHeightMeters(
  grid: TerrariumTileGrid,
  worldX: number,
  worldZ: number,
): number {
  const maxIdx = grid.stitchedSize - 1;
  const px = Math.max(0, Math.min(maxIdx, grid.centerPixelX + worldX / grid.metersPerPixelX));
  const py = Math.max(0, Math.min(maxIdx, grid.centerPixelY + worldZ / grid.metersPerPixelZ));

  const x0 = Math.floor(px);
  const y0 = Math.floor(py);
  const x1 = Math.min(maxIdx, x0 + 1);
  const y1 = Math.min(maxIdx, y0 + 1);
  const tx = px - x0;
  const ty = py - y0;

  const w = grid.stitchedSize;
  const e = grid.elevations;
  const h00 = e[y0 * w + x0];
  const h10 = e[y0 * w + x1];
  const h01 = e[y1 * w + x0];
  const h11 = e[y1 * w + x1];

  const top = h00 + (h10 - h00) * tx;
  const bottom = h01 + (h11 - h01) * tx;
  return top + (bottom - top) * ty;
}

/**
 * Latitude-adjusted approximate snow line elevation in meters MSL for real-world DEM mountains.
 */
export function computeLatitudeSnowLineM(latitudeDeg: number): number {
  const absLat = Math.abs(latitudeDeg);
  if (absLat < 18) return 4600;
  if (absLat < 38) return 4600 - (absLat - 18) * 90;
  if (absLat < 58) return 2800 - (absLat - 38) * 80;
  return Math.max(450, 1200 - (absLat - 58) * 45);
}
