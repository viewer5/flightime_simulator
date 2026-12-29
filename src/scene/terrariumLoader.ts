/**
 * Browser loader for free, no-key AWS Open Data Terrarium elevation tiles.
 * Decodes PNG heightmaps via offscreen <canvas>, caches decoded Float32Arrays in memory,
 * and gracefully reports fallback status on timeout, offline, or CORS restrictions.
 */

import {
  TERRARIUM_TILE_SIZE,
  decodeTerrariumPixel,
  latLonToTileXY,
  selectTerrariumGridParams,
  stitchTerrariumTiles,
  wrapTileX,
  type TerrariumTileGrid,
} from '../sim/demMath';

const TERRARIUM_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium';
const tileCache = new Map<string, Float32Array>();

export interface TerrariumFetchResult {
  grid: TerrariumTileGrid | null;
  status: 'dem' | 'fallback';
  loadedTiles: number;
  totalTiles: number;
}

function loadAndDecodeTile(
  z: number,
  x: number,
  y: number,
  timeoutMs: number,
): Promise<Float32Array | null> {
  const key = `${z}/${x}/${y}`;
  const cached = tileCache.get(key);
  if (cached) {
    return Promise.resolve(cached);
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (val: Float32Array | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(val);
    };

    const img = new Image();
    img.crossOrigin = 'anonymous';

    const timer = window.setTimeout(() => {
      img.onload = null;
      img.onerror = null;
      img.src = '';
      finish(null);
    }, timeoutMs);

    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = TERRARIUM_TILE_SIZE;
        canvas.height = TERRARIUM_TILE_SIZE;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.drawImage(img, 0, 0, TERRARIUM_TILE_SIZE, TERRARIUM_TILE_SIZE);
        const imageData = ctx.getImageData(0, 0, TERRARIUM_TILE_SIZE, TERRARIUM_TILE_SIZE).data;
        const count = TERRARIUM_TILE_SIZE * TERRARIUM_TILE_SIZE;
        const elev = new Float32Array(count);
        for (let i = 0; i < count; i++) {
          const p = i * 4;
          elev[i] = decodeTerrariumPixel(imageData[p], imageData[p + 1], imageData[p + 2]);
        }
        tileCache.set(key, elev);
        finish(elev);
      } catch {
        // SecurityError (CORS taint) or canvas read error → graceful fallback
        finish(null);
      }
    };

    img.onerror = () => {
      finish(null);
    };

    img.src = `${TERRARIUM_URL}/${z}/${x}/${y}.png`;
  });
}

/**
 * Fetch and stitch a 3×3 or 5×5 AWS Terrarium tile grid centered on (lat, lon).
 * Uses an in-memory Map cache keyed by `z/x/y` so returning to any region is instant.
 */
export async function fetchTerrariumGrid(
  lat: number,
  lon: number,
  opts?: { zoom?: number; gridRadius?: number; timeoutMs?: number },
): Promise<TerrariumFetchResult> {
  const defaults = selectTerrariumGridParams(lat);
  const zoom = opts?.zoom ?? defaults.zoom;
  const gridRadius = opts?.gridRadius ?? defaults.gridRadius;
  const timeoutMs = opts?.timeoutMs ?? 6500;
  const gridSize = gridRadius * 2 + 1;
  const totalTiles = gridSize * gridSize;

  try {
    const center = latLonToTileXY(lat, lon, zoom);
    const maxY = (1 << zoom) - 1;
    const coords: { z: number; x: number; y: number; key: string }[] = [];

    for (let dy = -gridRadius; dy <= gridRadius; dy++) {
      const y = Math.max(0, Math.min(maxY, center.y + dy));
      for (let dx = -gridRadius; dx <= gridRadius; dx++) {
        const x = wrapTileX(center.x + dx, zoom);
        coords.push({ z: zoom, x, y, key: `${zoom}/${x}/${y}` });
      }
    }

    const decoded = await Promise.all(
      coords.map((c) => loadAndDecodeTile(c.z, c.x, c.y, timeoutMs)),
    );

    const tiles = new Map<string, Float32Array>();
    let loadedTiles = 0;
    for (let i = 0; i < coords.length; i++) {
      const arr = decoded[i];
      if (arr) {
        tiles.set(coords[i].key, arr);
        loadedTiles++;
      }
    }

    const stitched = stitchTerrariumTiles({
      zoom,
      centerLat: lat,
      centerLon: lon,
      gridRadius,
      tiles,
    });

    if (!stitched || loadedTiles < Math.ceil(totalTiles * 0.55)) {
      return { grid: null, status: 'fallback', loadedTiles, totalTiles };
    }

    return {
      grid: stitched,
      status: 'dem',
      loadedTiles,
      totalTiles,
    };
  } catch {
    return { grid: null, status: 'fallback', loadedTiles: 0, totalTiles };
  }
}

export function getTerrariumCacheSize(): number {
  return tileCache.size;
}
