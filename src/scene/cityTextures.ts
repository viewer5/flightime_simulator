import * as THREE from 'three';
import type { CityPaletteId } from '../data/cities50';

export interface CityWindowTextureSet {
  albedo: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  emissive: THREE.CanvasTexture;
  midriseAlbedo: THREE.CanvasTexture;
  midriseRoughness: THREE.CanvasTexture;
  midriseEmissive: THREE.CanvasTexture;
  suburbAlbedo: THREE.CanvasTexture;
  warehouseAlbedo: THREE.CanvasTexture;
  highwayAlbedo: THREE.CanvasTexture;
  highwayEmissive: THREE.CanvasTexture;
  colors: number[];
  dispose: () => void;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PALETTE_DEFS: Record<
  CityPaletteId,
  {
    baseBg: string;
    mullion: string;
    winDay: string[];
    winNight: string[];
    litProb: number;
    accentNeon?: string[];
    colors: number[];
    seed: number;
    midBase: string;
    midTrim: string;
    subBase: string;
  }
> = {
  glass_blue: {
    baseBg: '#32485e',
    mullion: '#1f2d3c',
    winDay: ['#6b94b8', '#4f7699', '#8cb4d4', '#41617f'],
    winNight: ['#ffe3ad', '#cbe8ff', '#ffd07d', '#9dd1ff'],
    litProb: 0.40,
    colors: [0xc6d6e6, 0x9ab3cb, 0xe1ecf5, 0x7e99b5, 0xb2c5d8],
    seed: 11,
    midBase: '#a3a6aa',
    midTrim: '#72767b',
    subBase: '#d4cfc5',
  },
  limestone_terracotta: {
    baseBg: '#b8aa94',
    mullion: '#887965',
    winDay: ['#5c6873', '#49525c', '#6c7782', '#3d454d'],
    winNight: ['#ffca7a', '#ffad52', '#ffe0a3', '#ffb966'],
    litProb: 0.34,
    colors: [0xe6dac5, 0xd4be9f, 0xc9b29a, 0xdfd3c0, 0xc4a48a],
    seed: 23,
    midBase: '#ccbda6',
    midTrim: '#94836c',
    subBase: '#dfd4c2',
  },
  modernist_concrete: {
    baseBg: '#7f868e',
    mullion: '#545a61',
    winDay: ['#455463', '#394654', '#5c6f82', '#2e3842'],
    winNight: ['#ffd99a', '#d7e6f5', '#ffc670', '#f5e2ba'],
    litProb: 0.32,
    colors: [0xc9cdd2, 0xa8aeb5, 0xd8dce0, 0x8f969e, 0xb8b2a8],
    seed: 37,
    midBase: '#9b9fa4',
    midTrim: '#666b72',
    subBase: '#cfd2d4',
  },
  red_brick_historic: {
    baseBg: '#8c5a4b',
    mullion: '#5e3d33',
    winDay: ['#3d4a57', '#4e5d6b', '#607080', '#2c3640'],
    winNight: ['#ffcb78', '#ffba5c', '#ffe1a8', '#ffd285'],
    litProb: 0.36,
    colors: [0xd9b3a3, 0xc99c8c, 0xb8a397, 0xd6c7b4, 0xa6b2be],
    seed: 49,
    midBase: '#996453',
    midTrim: '#694438',
    subBase: '#c8beb2',
  },
  neon_night_core: {
    baseBg: '#273446',
    mullion: '#141c27',
    winDay: ['#4f7396', '#3d5a78', '#6e94b8', '#2f455c'],
    winNight: ['#d6f0ff', '#ffdf9e', '#8ce0ff', '#ffd1f2', '#9ef5e8'],
    litProb: 0.52,
    accentNeon: ['#38bdf8', '#f43f5e', '#22d3ee', '#f59e0b'],
    colors: [0x9eb4cc, 0x7a96b4, 0xc8d9ea, 0x627c98, 0xb0c2d4],
    seed: 61,
    midBase: '#7c8794',
    midTrim: '#4c545e',
    subBase: '#c8cdd2',
  },
  desert_gold_glass: {
    baseBg: '#877861',
    mullion: '#594e3f',
    winDay: ['#b59c72', '#8aa3b8', '#cbb286', '#728da3'],
    winNight: ['#ffdf99', '#ffe8be', '#ffd070', '#c8e4ff'],
    litProb: 0.42,
    colors: [0xeadbc2, 0xd6c19f, 0xb9cad8, 0xf0e4ce, 0xc4b092],
    seed: 73,
    midBase: '#c9b798',
    midTrim: '#8f7d60',
    subBase: '#dfd1b6',
  },
  tropical_white_glass: {
    baseBg: '#b8c4cc',
    mullion: '#8896a0',
    winDay: ['#4a809c', '#3c6c87', '#619cb8', '#528ba6'],
    winNight: ['#ffe6b8', '#b8e8ff', '#ffd080', '#d4f2ff'],
    litProb: 0.38,
    colors: [0xf2f4f5, 0xd9e4eb, 0xc5d8e2, 0xe8e5dc, 0xb8cdd8],
    seed: 89,
    midBase: '#d4dce0',
    midTrim: '#98a6ad',
    subBase: '#ebe7de',
  },
};

export function createCityWindowTextures(
  paletteId: CityPaletteId,
  anisotropy: number,
): CityWindowTextureSet {
  const def = PALETTE_DEFS[paletteId];
  const rand = mulberry32(def.seed * 997);

  // 1. High-contrast Skyscraper Curtain-Wall PBR Atlas (albedo, roughness, emissive)
  const w = 256;
  const h = 512;
  const cAlb = document.createElement('canvas');
  cAlb.width = w;
  cAlb.height = h;
  const ctxA = cAlb.getContext('2d')!;

  const cRough = document.createElement('canvas');
  cRough.width = w;
  cRough.height = h;
  const ctxR = cRough.getContext('2d')!;

  const cEmi = document.createElement('canvas');
  cEmi.width = w;
  cEmi.height = h;
  const ctxE = cEmi.getContext('2d')!;

  ctxA.fillStyle = def.baseBg;
  ctxA.fillRect(0, 0, w, h);
  // Rough mullions/spandrels (~0.82)
  ctxR.fillStyle = '#d1d1d1';
  ctxR.fillRect(0, 0, w, h);
  ctxE.fillStyle = '#000000';
  ctxE.fillRect(0, 0, w, h);

  const cols = 8;
  const rows = 24;
  const cw = w / cols;
  const rh = h / rows;

  for (let r = 0; r < rows; r++) {
    const isMech = r === 0 || r === 12 || r === rows - 1;
    if (isMech) {
      ctxA.fillStyle = def.mullion;
      ctxA.fillRect(0, r * rh, w, rh);
      ctxR.fillStyle = '#e6e6e6';
      ctxR.fillRect(0, r * rh, w, rh);
      continue;
    }
    const isLobby = r === rows - 2;
    const floorLitBias = isLobby ? 0.72 : rand() < 0.25 ? 0.62 : def.litProb;
    for (let c = 0; c < cols; c++) {
      const px = c * cw + 2;
      const py = r * rh + 3;
      const pw = cw - 4;
      const ph = rh - 5;

      // Recessed ground storefront / lobby tint
      ctxA.fillStyle = isLobby ? '#3a4a5a' : def.winDay[Math.floor(rand() * def.winDay.length)];
      ctxA.fillRect(px, py, pw, ph);

      // Subtle glossy curtain-wall glass reflection variation (roughness 0.08..0.22)
      const rv = Math.round(22 + rand() * 32);
      ctxR.fillStyle = `rgb(${rv},${rv},${rv})`;
      ctxR.fillRect(px, py, pw, ph);

      // Subtle vertical center mullion line
      ctxA.fillStyle = def.mullion;
      ctxA.fillRect(px + pw * 0.5, py, 1, ph);

      if (rand() < floorLitBias) {
        ctxE.fillStyle = def.winNight[Math.floor(rand() * def.winNight.length)];
        const litAlpha = 0.55 + rand() * 0.45;
        ctxE.globalAlpha = litAlpha;
        ctxE.fillRect(px + 1, py + 1, pw - 2, ph - 2);
        ctxE.globalAlpha = 1;
      }
    }
    // Horizontal spandrel mullions + slight grime gradient
    ctxA.fillStyle = def.mullion;
    ctxA.fillRect(0, r * rh, w, 2);
  }

  if (def.accentNeon) {
    for (let s = 0; s < 2; s++) {
      const sx = Math.floor(rand() * cols) * cw + 2;
      const sy = Math.floor((0.15 + rand() * 0.5) * h);
      const sh = Math.floor((0.08 + rand() * 0.22) * h);
      ctxE.fillStyle = def.accentNeon[Math.floor(rand() * def.accentNeon.length)];
      ctxE.fillRect(sx, sy, 4, sh);
    }
  }

  // 2. Mid-Rise / Historic Apartment PBR Atlas (storefronts, balconies, recessed sash windows)
  const mw = 256;
  const mh = 256;
  const cMidA = document.createElement('canvas');
  cMidA.width = mw;
  cMidA.height = mh;
  const mA = cMidA.getContext('2d')!;
  const cMidR = document.createElement('canvas');
  cMidR.width = mw;
  cMidR.height = mh;
  const mR = cMidR.getContext('2d')!;
  const cMidE = document.createElement('canvas');
  cMidE.width = mw;
  cMidE.height = mh;
  const mE = cMidE.getContext('2d')!;

  mA.fillStyle = def.midBase;
  mA.fillRect(0, 0, mw, mh);
  mR.fillStyle = '#dcdcdc';
  mR.fillRect(0, 0, mw, mh);
  mE.fillStyle = '#000000';
  mE.fillRect(0, 0, mw, mh);

  // Subtle cornice weathering bands
  mA.fillStyle = def.midTrim;
  mA.fillRect(0, 0, mw, 10);
  mA.fillRect(0, mh - 28, mw, 28);

  const mCols = 8;
  const mRows = 8;
  const mcw = mw / mCols;
  const mrh = mh / mRows;
  for (let r = 0; r < mRows; r++) {
    const isStore = r === mRows - 1;
    // Slight facade band trim
    mA.fillStyle = 'rgba(0,0,0,0.08)';
    mA.fillRect(0, r * mrh, mw, 2);
    for (let c = 0; c < mCols; c++) {
      const px = c * mcw + 5;
      const py = r * mrh + (isStore ? 5 : 6);
      const pw = mcw - 10;
      const ph = mrh - (isStore ? 7 : 12);
      mA.fillStyle = isStore ? '#2b3540' : def.winDay[Math.floor(rand() * def.winDay.length)];
      mA.fillRect(px, py, pw, ph);
      mR.fillStyle = '#484848';
      mR.fillRect(px, py, pw, ph);

      // Tiny balcony shadow ledge
      if (!isStore && rand() < 0.65) {
        mA.fillStyle = def.midTrim;
        mA.fillRect(px - 2, py + ph, pw + 4, 3);
      }
      if (rand() < (isStore ? 0.62 : 0.34)) {
        mE.fillStyle = isStore ? '#ffe0a8' : '#ffc978';
        mE.globalAlpha = 0.5 + rand() * 0.5;
        mE.fillRect(px + 1, py + 1, pw - 2, ph - 2);
        mE.globalAlpha = 1;
      }
    }
  }

  // 3. Suburban Residential Siding + Windows Atlas
  const sw = 128;
  const sh = 128;
  const cSub = document.createElement('canvas');
  cSub.width = sw;
  cSub.height = sh;
  const sCtx = cSub.getContext('2d')!;
  sCtx.fillStyle = def.subBase;
  sCtx.fillRect(0, 0, sw, sh);
  sCtx.fillStyle = 'rgba(0,0,0,0.06)';
  for (let y = 0; y < sh; y += 8) sCtx.fillRect(0, y, sw, 1);
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 4; c++) {
      sCtx.fillStyle = '#3b4a59';
      sCtx.fillRect(c * 32 + 8, r * 52 + 18, 16, 20);
      sCtx.fillStyle = '#f2efe9';
      sCtx.fillRect(c * 32 + 7, r * 52 + 37, 18, 2);
    }
  }

  // 4. Industrial Corrugated Warehouse Atlas
  const cWh = document.createElement('canvas');
  cWh.width = 128;
  cWh.height = 128;
  const wCtx = cWh.getContext('2d')!;
  wCtx.fillStyle = '#8b929a';
  wCtx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 6) {
    wCtx.fillStyle = x % 12 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.10)';
    wCtx.fillRect(x, 0, 3, 128);
  }
  // Roll-up freight loading dock doors
  for (let d = 0; d < 3; d++) {
    wCtx.fillStyle = '#485059';
    wCtx.fillRect(d * 40 + 10, 74, 24, 54);
  }

  // 5. Multi-Lane Highway Arterial Strip Texture (lane dashes, shoulders, amber lamps)
  const hw = 128;
  const hh = 256;
  const cHwA = document.createElement('canvas');
  cHwA.width = hw;
  cHwA.height = hh;
  const hA = cHwA.getContext('2d')!;
  hA.fillStyle = '#2b3036';
  hA.fillRect(0, 0, hw, hh);
  // Subtle tire wear strips
  hA.fillStyle = 'rgba(0,0,0,0.14)';
  hA.fillRect(22, 0, 20, hh);
  hA.fillRect(86, 0, 20, hh);
  // Center divider + lane dashes
  hA.fillStyle = '#d4b44a';
  hA.fillRect(hw * 0.5 - 3, 0, 2, hh);
  hA.fillRect(hw * 0.5 + 1, 0, 2, hh);
  hA.fillStyle = '#dce0e6';
  for (let y = 8; y < hh; y += 36) {
    hA.fillRect(hw * 0.27, y, 3, 16);
    hA.fillRect(hw * 0.73, y, 3, 16);
  }
  hA.fillStyle = '#737982';
  hA.fillRect(4, 0, 6, hh);
  hA.fillRect(hw - 10, 0, 6, hh);

  const cHwE = document.createElement('canvas');
  cHwE.width = hw;
  cHwE.height = hh;
  const hE = cHwE.getContext('2d')!;
  hE.fillStyle = '#000000';
  hE.fillRect(0, 0, hw, hh);
  for (let y = 0; y < hh; y += 32) {
    hE.fillStyle = '#ffb85c';
    hE.fillRect(3, y + 6, 7, 9);
    hE.fillRect(hw - 10, y + 6, 7, 9);
  }

  const setup = (canvas: HTMLCanvasElement, isColor: boolean, repY = 1): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, repY);
    tex.anisotropy = anisotropy;
    tex.needsUpdate = true;
    return tex;
  };

  const albedo = setup(cAlb, true, 1);
  const roughness = setup(cRough, false, 1);
  const emissive = setup(cEmi, true, 1);
  const midriseAlbedo = setup(cMidA, true, 1);
  const midriseRoughness = setup(cMidR, false, 1);
  const midriseEmissive = setup(cMidE, true, 1);
  const suburbAlbedo = setup(cSub, true, 1);
  const warehouseAlbedo = setup(cWh, true, 1);
  const highwayAlbedo = setup(cHwA, true, 14);
  const highwayEmissive = setup(cHwE, true, 14);

  return {
    albedo,
    roughness,
    emissive,
    midriseAlbedo,
    midriseRoughness,
    midriseEmissive,
    suburbAlbedo,
    warehouseAlbedo,
    highwayAlbedo,
    highwayEmissive,
    colors: def.colors,
    dispose: () => {
      albedo.dispose();
      roughness.dispose();
      emissive.dispose();
      midriseAlbedo.dispose();
      midriseRoughness.dispose();
      midriseEmissive.dispose();
      suburbAlbedo.dispose();
      warehouseAlbedo.dispose();
      highwayAlbedo.dispose();
      highwayEmissive.dispose();
    },
  };
}
