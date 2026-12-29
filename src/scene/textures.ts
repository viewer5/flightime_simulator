import * as THREE from 'three';
import type { AircraftSpec } from '../data/aircraftFleet';
import { runwayDesignator } from '../sim/airportsMath';

export interface TextureBundle {
  anisotropy: number;
  fuselageMap: THREE.CanvasTexture;
  fuselageRoughness: THREE.CanvasTexture;
  fuselageBump: THREE.CanvasTexture;
  wingMap: THREE.CanvasTexture;
  wingRoughness: THREE.CanvasTexture;
  wingBump: THREE.CanvasTexture;
  runwayMap: THREE.CanvasTexture;
  runwayRoughness: THREE.CanvasTexture;
  runwayBump: THREE.CanvasTexture;
  apronMap: THREE.CanvasTexture;
  apronBump: THREE.CanvasTexture;
  hangarMap: THREE.CanvasTexture;
  hangarBump: THREE.CanvasTexture;
  towerWindowMap: THREE.CanvasTexture;
  towerWindowEmissive: THREE.CanvasTexture;
  propBlurMap: THREE.CanvasTexture;
  smokePuffMap: THREE.CanvasTexture;
  lensFlareMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  cockpitPfdMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  if (repeatX > 1 || repeatY > 1) tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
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

function createBaseFuselageMaps(aniso: number) {
  const size = 1024;
  const [cRgh, ctxRgh] = makeCanvas(size, size);
  const [cBmp, ctxBmp] = makeCanvas(size, size);
  const rand = mulberry32(101);

  ctxRgh.fillStyle = '#484848';
  ctxRgh.fillRect(0, 0, size, size);
  ctxBmp.fillStyle = '#808080';
  ctxBmp.fillRect(0, 0, size, size);

  for (let i = 0; i < 4800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 18 + rand() * 55;
    const rv = 60 + Math.floor(rand() * 32);
    ctxRgh.fillStyle = `rgba(${rv},${rv},${rv},0.18)`;
    ctxRgh.fillRect(x, y, 2, len);
  }

  const seamXs = [0, 128, 256, 384, 512, 640, 768, 896];
  const seamYs = [128, 256, 384, 512, 640, 768, 896];
  ctxBmp.strokeStyle = '#363636';
  ctxBmp.lineWidth = 2.2;
  ctxRgh.strokeStyle = '#999999';
  ctxRgh.lineWidth = 2.2;

  for (const x of seamXs) {
    ctxBmp.beginPath(); ctxBmp.moveTo(x, 0); ctxBmp.lineTo(x, size); ctxBmp.stroke();
    ctxRgh.beginPath(); ctxRgh.moveTo(x, 0); ctxRgh.lineTo(x, size); ctxRgh.stroke();
  }
  for (const y of seamYs) {
    ctxBmp.beginPath(); ctxBmp.moveTo(0, y); ctxBmp.lineTo(size, y); ctxBmp.stroke();
    ctxRgh.beginPath(); ctxRgh.moveTo(0, y); ctxRgh.lineTo(size, y); ctxRgh.stroke();
  }

  for (const y of seamYs) {
    for (let x = 14; x < size; x += 24) {
      for (const dy of [-7, 7]) {
        ctxBmp.fillStyle = '#555555';
        ctxBmp.beginPath();
        ctxBmp.arc(x, y + dy, 1.4, 0, Math.PI * 2);
        ctxBmp.fill();
      }
    }
  }

  return {
    roughness: configTex(cRgh, false, aniso, 1, 1),
    bump: configTex(cBmp, false, aniso, 1, 1),
  };
}

/** Generate crisp per-aircraft livery albedo map with cheatlines, seams & cabin windows */
export function createLiveryTexture(aniso: number, spec: AircraftSpec): THREE.CanvasTexture {
  const size = 1024;
  const [cCol, ctxCol] = makeCanvas(size, size);
  const rand = mulberry32(spec.id.charCodeAt(0) * 131 + spec.id.charCodeAt(1) * 37);
  const { base, stripePrimary, stripeAccent } = spec.liveryColors;
  const isJet = spec.engineType !== 'prop';

  // Pearl/metallic fuselage base
  ctxCol.fillStyle = base;
  ctxCol.fillRect(0, 0, size, size);

  // Subtle brushed aluminum grain
  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctxCol.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(100,116,139,0.07)';
    ctxCol.fillRect(x, y, 1.5, 22 + rand() * 48);
  }

  // Lower belly subtle shade band on airliners
  if (spec.wingspan > 24) {
    ctxCol.fillStyle = 'rgba(15,23,42,0.08)';
    ctxCol.fillRect(0, 0, size * 0.14, size);
    ctxCol.fillRect(size * 0.86, 0, size * 0.14, size);
  }

  // Twin side livery cheatlines running nose -> tail along V (U = 0.25 & 0.75)
  const drawFlank = (uCenter: number, dir: number) => {
    const x = uCenter * size;
    const bandW = isJet ? 96 : 124;
    ctxCol.fillStyle = stripePrimary;
    ctxCol.fillRect(x - bandW * 0.5, 0, bandW, size);
    ctxCol.fillStyle = stripeAccent;
    ctxCol.fillRect(x - bandW * 0.5 - 14, 0, 12, size);
    ctxCol.fillRect(x + bandW * 0.5 + 2, 0, 12, size);

    // Cabin passenger window row along fuselage flanks for pressurized aircraft
    if (spec.passengerWindowCount > 2) {
      const count = Math.min(34, spec.passengerWindowCount);
      const vStart = size * 0.22;
      const vEnd = size * 0.74;
      const step = (vEnd - vStart) / Math.max(1, count - 1);
      const winX = x + dir * 24;
      for (let i = 0; i < count; i++) {
        const wy = vStart + i * step;
        ctxCol.fillStyle = '#0f172a';
        ctxCol.strokeStyle = 'rgba(255,255,255,0.65)';
        ctxCol.lineWidth = 1.6;
        ctxCol.beginPath();
        if (spec.hasOvalWindows) {
          ctxCol.ellipse(winX, wy, 10.5, 6.2, 0, 0, Math.PI * 2);
        } else {
          ctxCol.roundRect(winX - 7, wy - 4.2, 14, 8.4, 3);
        }
        ctxCol.fill();
        ctxCol.stroke();
      }
      // Subtle cockpit wrap-around glazed windows hint
      ctxCol.fillStyle = '#0b1929';
      ctxCol.fillRect(x - 16, size * 0.08, 64, 34);
    }
  };
  drawFlank(0.25, 1);
  drawFlank(0.75, -1);

  // Dark radome nose cap on GA / subtle nose ring on jets
  ctxCol.fillStyle = stripePrimary;
  ctxCol.fillRect(0, 0, size, isJet ? 52 : 118);
  ctxCol.fillStyle = stripeAccent;
  ctxCol.fillRect(0, isJet ? 52 : 118, size, 14);

  // Subtle panel seams & rivets
  ctxCol.strokeStyle = 'rgba(30,41,59,0.16)';
  ctxCol.lineWidth = 1.4;
  for (let p = 128; p < size; p += 128) {
    ctxCol.beginPath(); ctxCol.moveTo(p, 0); ctxCol.lineTo(p, size); ctxCol.stroke();
    ctxCol.beginPath(); ctxCol.moveTo(0, p); ctxCol.lineTo(size, p); ctxCol.stroke();
  }

  return configTex(cCol, true, aniso, 1, 1);
}

/** Per-aircraft wing albedo map tinted to match livery */
export function createWingLiveryTexture(aniso: number, spec: AircraftSpec): THREE.CanvasTexture {
  const size = 512;
  const [cCol, ctxCol] = makeCanvas(size, size);
  const rand = mulberry32(202 + spec.id.length * 17);

  ctxCol.fillStyle = '#edf1f5';
  ctxCol.fillRect(0, 0, size, size);

  for (let i = 0; i < 1600; i++) {
    ctxCol.fillStyle = `rgba(180,196,214,${rand() * 0.08})`;
    ctxCol.fillRect(rand() * size, rand() * size, 26, 3);
  }

  // Brushed metallic leading edge de-ice strip
  ctxCol.fillStyle = '#9aa8b8';
  ctxCol.fillRect(0, 0, size, 48);

  // Accent tip band
  ctxCol.fillStyle = spec.liveryColors.stripePrimary;
  ctxCol.fillRect(0, 392, size, 26);
  ctxCol.fillStyle = spec.liveryColors.stripeAccent;
  ctxCol.fillRect(0, 418, size, 16);

  ctxCol.strokeStyle = 'rgba(40,56,76,0.16)';
  ctxCol.lineWidth = 1.5;
  for (let x = 64; x < size; x += 64) {
    ctxCol.beginPath(); ctxCol.moveTo(x, 0); ctxCol.lineTo(x, size); ctxCol.stroke();
  }

  return configTex(cCol, true, aniso, 1, 1);
}

function createWingDetailMaps(aniso: number) {
  const size = 512;
  const [cRgh, ctxRgh] = makeCanvas(size, size);
  const [cBmp, ctxBmp] = makeCanvas(size, size);
  ctxRgh.fillStyle = '#505050';
  ctxRgh.fillRect(0, 0, size, size);
  ctxBmp.fillStyle = '#808080';
  ctxBmp.fillRect(0, 0, size, size);
  ctxRgh.fillStyle = '#282828';
  ctxRgh.fillRect(0, 0, size, 48);
  ctxBmp.strokeStyle = '#404040';
  ctxBmp.lineWidth = 2;
  for (let x = 64; x < size; x += 64) {
    ctxBmp.beginPath(); ctxBmp.moveTo(x, 0); ctxBmp.lineTo(x, size); ctxBmp.stroke();
  }
  return {
    roughness: configTex(cRgh, false, aniso, 1, 1),
    bump: configTex(cBmp, false, aniso, 1, 1),
  };
}

/** Generate dynamic runway albedo texture with authentic threshold numbers (e.g. 16R / 34L) */
export function createRunwayAlbedoTexture(
  aniso: number,
  headingDeg: number,
  suffix = '',
): THREE.CanvasTexture {
  const w = 1024;
  const h = 2048;
  const [cCol, ctxCol] = makeCanvas(w, h);
  const rand = mulberry32(303 + Math.round(headingDeg));

  ctxCol.fillStyle = '#2d3238';
  ctxCol.fillRect(0, 0, w, h);

  for (let i = 0; i < 32000; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const s = 1 + rand() * 3.5;
    const v = 32 + Math.floor(rand() * 38);
    ctxCol.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctxCol.fillRect(x, y, s, s);
  }

  for (let x = 0; x < w; x += 128) {
    const grad = ctxCol.createLinearGradient(x, 0, x + 128, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0.08)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.02)');
    grad.addColorStop(1, 'rgba(0,0,0,0.08)');
    ctxCol.fillStyle = grad;
    ctxCol.fillRect(x, 0, 128, h);
  }

  const drawSkidZone = (yCenter: number, dir: number) => {
    for (let i = 0; i < 160; i++) {
      const side = rand() > 0.5 ? 1 : -1;
      const sx = w * 0.5 + side * (36 + rand() * 98);
      const sy = yCenter + dir * (rand() * 360);
      const len = 30 + rand() * 140;
      const alpha = 0.08 + rand() * 0.16;
      ctxCol.fillStyle = `rgba(12,14,16,${alpha})`;
      ctxCol.fillRect(sx, sy, 4 + rand() * 8, len);
    }
  };
  drawSkidZone(280, 1);
  drawSkidZone(h - 280, -1);

  const paintColor = '#e5e9ee';
  void suffix;
  void headingDeg;
  ctxCol.fillStyle = paintColor;
  ctxCol.fillRect(58, 0, 16, h);
  ctxCol.fillRect(w - 74, 0, 16, h);

  // Clean dashed centerline across middle length (leaving threshold ends clear for decal planes)
  for (let y = 210; y < h - 210; y += 98) {
    ctxCol.fillRect(w / 2 - 9, y, 18, 52);
  }

  for (let i = 0; i < 4500; i++) {
    ctxCol.fillStyle = `rgba(45,50,56,${rand() * 0.14})`;
    ctxCol.fillRect(rand() * w, rand() * h, 3, 3);
  }

  ctxCol.fillStyle = 'rgba(229,165,36,0.72)';
  ctxCol.fillRect(26, 0, 8, h);
  ctxCol.fillRect(w - 34, 0, 8, h);

  return configTex(cCol, true, aniso, 1, 1);
}

/** Crisp near-1:1 aspect ratio threshold decal (piano keys + numbers + aiming blocks) */
export function createThresholdDecalTexture(
  aniso: number,
  headingDeg: number,
  suffix = '',
): THREE.CanvasTexture {
  const w = 512;
  const h = 1024;
  const [c, ctx] = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);

  ctx.fillStyle = '#ebeff3';

  // Crisp piano-key bars near threshold end (bottom of canvas faces aircraft on approach/takeoff)
  const xs = [54, 92, 130, 168, 206, 276, 314, 352, 390, 428];
  for (const bx of xs) {
    ctx.fillRect(bx, h - 230, 26, 175);
  }

  // Painted runway designator number (e.g. 34 / C or 12 / L)
  const num = runwayDesignator(headingDeg);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ebeff3';
  if (suffix) {
    ctx.font = '700 132px "Chakra Petch", sans-serif';
    ctx.fillText(suffix, w / 2, h - 355);
    ctx.font = '700 165px "Chakra Petch", sans-serif';
    ctx.fillText(num, w / 2, h - 545);
  } else {
    ctx.font = '700 175px "Chakra Petch", sans-serif';
    ctx.fillText(num, w / 2, h - 445);
  }
  ctx.restore();

  // Touchdown aiming point blocks
  ctx.fillStyle = '#ebeff3';
  ctx.fillRect(92, 95, 76, 215);
  ctx.fillRect(w - 168, 95, 76, 215);

  return configTex(c, true, aniso, 1, 1);
}

function createRunwayDetailMaps(aniso: number) {
  const w = 512;
  const h = 1024;
  const [cRgh, ctxRgh] = makeCanvas(w, h);
  const [cBmp, ctxBmp] = makeCanvas(w, h);
  const rand = mulberry32(304);
  ctxRgh.fillStyle = '#c8c8c8';
  ctxRgh.fillRect(0, 0, w, h);
  ctxBmp.fillStyle = '#808080';
  ctxBmp.fillRect(0, 0, w, h);
  for (let i = 0; i < 16000; i++) {
    const bv = 95 + Math.floor(rand() * 68);
    ctxBmp.fillStyle = `rgb(${bv},${bv},${bv})`;
    ctxBmp.fillRect(rand() * w, rand() * h, 2.5, 2.5);
  }
  return {
    roughness: configTex(cRgh, false, aniso, 1, 1),
    bump: configTex(cBmp, false, aniso, 1, 1),
  };
}

function createApronTextures(aniso: number) {
  const size = 512;
  const [cCol, ctxCol] = makeCanvas(size, size);
  const [cBmp, ctxBmp] = makeCanvas(size, size);
  const rand = mulberry32(404);

  ctxCol.fillStyle = '#5f666f';
  ctxCol.fillRect(0, 0, size, size);
  ctxBmp.fillStyle = '#808080';
  ctxBmp.fillRect(0, 0, size, size);

  for (let i = 0; i < 9000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = 80 + Math.floor(rand() * 35);
    ctxCol.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctxCol.fillRect(x, y, 2.5, 2.5);
    const bv = 100 + Math.floor(rand() * 55);
    ctxBmp.fillStyle = `rgb(${bv},${bv},${bv})`;
    ctxBmp.fillRect(x, y, 2.5, 2.5);
  }

  ctxCol.strokeStyle = 'rgba(35,40,46,0.5)';
  ctxCol.lineWidth = 3;
  ctxBmp.strokeStyle = '#303030';
  ctxBmp.lineWidth = 3;
  for (let p = 0; p < size; p += 128) {
    ctxCol.beginPath(); ctxCol.moveTo(p, 0); ctxCol.lineTo(p, size); ctxCol.stroke();
    ctxCol.beginPath(); ctxCol.moveTo(0, p); ctxCol.lineTo(size, p); ctxCol.stroke();
    ctxBmp.beginPath(); ctxBmp.moveTo(p, 0); ctxBmp.lineTo(p, size); ctxBmp.stroke();
    ctxBmp.beginPath(); ctxBmp.moveTo(0, p); ctxBmp.lineTo(size, p); ctxBmp.stroke();
  }

  return {
    map: configTex(cCol, true, aniso, 10, 26),
    bump: configTex(cBmp, false, aniso, 10, 26),
  };
}

function createHangarTextures(aniso: number) {
  const size = 512;
  const [cCol, ctxCol] = makeCanvas(size, size);
  const [cBmp, ctxBmp] = makeCanvas(size, size);
  const rand = mulberry32(505);

  ctxCol.fillStyle = '#bcc4cc';
  ctxCol.fillRect(0, 0, size, size);
  ctxBmp.fillStyle = '#808080';
  ctxBmp.fillRect(0, 0, size, size);

  for (let x = 0; x < size; x += 16) {
    const grad = ctxCol.createLinearGradient(x, 0, x + 16, 0);
    grad.addColorStop(0, '#99a3ae');
    grad.addColorStop(0.5, '#d2dae2');
    grad.addColorStop(1, '#8c96a2');
    ctxCol.fillStyle = grad;
    ctxCol.fillRect(x, 0, 16, size);

    const bgrad = ctxBmp.createLinearGradient(x, 0, x + 16, 0);
    bgrad.addColorStop(0, '#383838');
    bgrad.addColorStop(0.5, '#d8d8d8');
    bgrad.addColorStop(1, '#383838');
    ctxBmp.fillStyle = bgrad;
    ctxBmp.fillRect(x, 0, 16, size);
  }

  const gBot = ctxCol.createLinearGradient(0, size * 0.65, 0, size);
  gBot.addColorStop(0, 'rgba(30,36,42,0)');
  gBot.addColorStop(1, 'rgba(30,36,42,0.32)');
  ctxCol.fillStyle = gBot;
  ctxCol.fillRect(0, size * 0.65, size, size * 0.35);

  for (let i = 0; i < 800; i++) {
    ctxCol.fillStyle = `rgba(60,68,78,${rand() * 0.08})`;
    ctxCol.fillRect(rand() * size, rand() * size, 3, 18);
  }

  return {
    map: configTex(cCol, true, aniso, 2, 1),
    bump: configTex(cBmp, false, aniso, 2, 1),
  };
}

function createTowerWindowTextures(aniso: number) {
  const w = 512;
  const h = 256;
  const [cCol, ctxCol] = makeCanvas(w, h);
  const [cEmi, ctxEmi] = makeCanvas(w, h);

  ctxCol.fillStyle = '#1b2c3e';
  ctxCol.fillRect(0, 0, w, h);
  ctxEmi.fillStyle = '#000000';
  ctxEmi.fillRect(0, 0, w, h);

  for (let x = 0; x < w; x += 64) {
    const grad = ctxEmi.createLinearGradient(x, 40, x, h - 30);
    grad.addColorStop(0, '#4e6f85');
    grad.addColorStop(0.55, '#f6b355');
    grad.addColorStop(1, '#c97e28');
    ctxEmi.fillStyle = grad;
    ctxEmi.fillRect(x + 6, 36, 52, h - 72);

    ctxCol.fillStyle = '#2d4b64';
    ctxCol.fillRect(x + 6, 36, 52, h - 72);
    ctxCol.fillStyle = '#0f1822';
    ctxCol.fillRect(x, 0, 6, h);
    ctxEmi.fillStyle = '#000000';
    ctxEmi.fillRect(x, 0, 6, h);
  }
  ctxCol.fillStyle = '#0f1822';
  ctxCol.fillRect(0, 0, w, 36);
  ctxCol.fillRect(0, h - 36, w, 36);

  return {
    map: configTex(cCol, true, aniso, 1, 1),
    emissive: configTex(cEmi, true, aniso, 1, 1),
  };
}

function createPropBlurTexture(aniso: number) {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;
  ctx.clearRect(0, 0, size, size);

  for (let b = 0; b < 3; b++) {
    const baseAngle = (b * Math.PI * 2) / 3;
    for (let s = 0; s < 32; s++) {
      const a = baseAngle + (s / 32) * 1.15;
      const alpha = (1 - s / 32) * 0.22;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      const grad = ctx.createLinearGradient(26, 0, 232, 0);
      grad.addColorStop(0, `rgba(20,24,30,${alpha * 0.8})`);
      grad.addColorStop(0.76, `rgba(38,44,52,${alpha})`);
      grad.addColorStop(0.88, `rgba(245,180,55,${alpha * 1.15})`);
      grad.addColorStop(0.96, `rgba(245,180,55,${alpha * 0.35})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(26, -10, 206, 20);
      ctx.restore();
    }
  }

  const ring = ctx.createRadialGradient(cx, cy, 175, cx, cy, 244);
  ring.addColorStop(0, 'rgba(255,255,255,0)');
  ring.addColorStop(0.55, 'rgba(245,190,80,0.08)');
  ring.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = ring;
  ctx.beginPath();
  ctx.arc(cx, cy, 244, 0, Math.PI * 2);
  ctx.fill();

  return configTex(c, true, aniso, 1, 1);
}

function createSmokePuffTexture(aniso: number) {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;
  const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, cx);
  grad.addColorStop(0, 'rgba(245,248,252,0.85)');
  grad.addColorStop(0.38, 'rgba(220,226,232,0.52)');
  grad.addColorStop(0.72, 'rgba(200,208,218,0.16)');
  grad.addColorStop(1, 'rgba(200,208,218,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return configTex(c, true, aniso, 1, 1);
}

function createLensFlareTexture(aniso: number) {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;
  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, cx);
  grad.addColorStop(0, 'rgba(255,252,235,1)');
  grad.addColorStop(0.12, 'rgba(255,232,175,0.82)');
  grad.addColorStop(0.32, 'rgba(255,186,108,0.22)');
  grad.addColorStop(0.65, 'rgba(255,150,70,0.05)');
  grad.addColorStop(1, 'rgba(255,150,70,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const streak = ctx.createLinearGradient(0, cy, size, cy);
  streak.addColorStop(0, 'rgba(255,220,160,0)');
  streak.addColorStop(0.32, 'rgba(255,228,180,0.12)');
  streak.addColorStop(0.5, 'rgba(255,248,225,0.45)');
  streak.addColorStop(0.68, 'rgba(255,228,180,0.12)');
  streak.addColorStop(1, 'rgba(255,220,160,0)');
  ctx.fillStyle = streak;
  ctx.fillRect(0, cy - 16, size, 32);

  return configTex(c, true, aniso, 1, 1);
}

function createContactShadowTexture(aniso: number) {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const grad = ctx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0.75)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.32)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return configTex(c, true, aniso, 1, 1);
}

function createCockpitPfdTexture(aniso: number) {
  const w = 512;
  const h = 256;
  const [c, ctx] = makeCanvas(w, h);
  ctx.fillStyle = '#07111b';
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.beginPath();
  ctx.rect(14, 14, 232, 228);
  ctx.clip();
  ctx.fillStyle = '#1b5fa8';
  ctx.fillRect(14, 14, 232, 114);
  ctx.fillStyle = '#6f4e2e';
  ctx.fillRect(14, 128, 232, 114);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(14, 128); ctx.lineTo(246, 128); ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(14, 34, 42, 188);
  ctx.fillRect(204, 34, 42, 188);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.strokeRect(14, 14, 232, 228);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(108, 125, 44, 6);
  ctx.fillStyle = '#22c55e';
  ctx.font = '600 18px "IBM Plex Mono", monospace';
  ctx.fillText('HDG 360', 92, 36);
  ctx.restore();

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.strokeRect(266, 14, 232, 228);
  ctx.fillStyle = '#0b1929';
  ctx.fillRect(266, 14, 232, 228);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(382, 134, 68, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ec4899';
  ctx.beginPath();
  ctx.moveTo(382, 62); ctx.lineTo(376, 148); ctx.lineTo(388, 148); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#38bdf8';
  ctx.font = '600 16px "IBM Plex Mono", monospace';
  ctx.fillText('PFD / NAV', 280, 40);
  ctx.fillStyle = '#f59e0b';
  ctx.fillText('AUTO TRIM', 280, 228);
  ctx.fillStyle = '#22c55e';
  ctx.fillText('SYS OK', 416, 228);

  return configTex(c, true, aniso, 1, 1);
}

export function createTextureBundle(renderer: THREE.WebGLRenderer): TextureBundle {
  const aniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  const fuseDetail = createBaseFuselageMaps(aniso);
  const defaultFuseMap = configTex(makeCanvas(64, 64)[0], true, aniso);
  const wingDetail = createWingDetailMaps(aniso);
  const defaultWingMap = configTex(makeCanvas(64, 64)[0], true, aniso);
  const runwayDetail = createRunwayDetailMaps(aniso);
  const runwayMap = createRunwayAlbedoTexture(aniso, 360);
  const apron = createApronTextures(aniso);
  const hangar = createHangarTextures(aniso);
  const tower = createTowerWindowTextures(aniso);
  const propBlurMap = createPropBlurTexture(aniso);
  const smokePuffMap = createSmokePuffTexture(aniso);
  const lensFlareMap = createLensFlareTexture(aniso);
  const contactShadowMap = createContactShadowTexture(aniso);
  const cockpitPfdMap = createCockpitPfdTexture(aniso);

  const all: THREE.Texture[] = [
    defaultFuseMap, fuseDetail.roughness, fuseDetail.bump,
    defaultWingMap, wingDetail.roughness, wingDetail.bump,
    runwayMap, runwayDetail.roughness, runwayDetail.bump,
    apron.map, apron.bump,
    hangar.map, hangar.bump,
    tower.map, tower.emissive,
    propBlurMap, smokePuffMap, lensFlareMap, contactShadowMap, cockpitPfdMap,
  ];

  return {
    anisotropy: aniso,
    fuselageMap: defaultFuseMap,
    fuselageRoughness: fuseDetail.roughness,
    fuselageBump: fuseDetail.bump,
    wingMap: defaultWingMap,
    wingRoughness: wingDetail.roughness,
    wingBump: wingDetail.bump,
    runwayMap,
    runwayRoughness: runwayDetail.roughness,
    runwayBump: runwayDetail.bump,
    apronMap: apron.map,
    apronBump: apron.bump,
    hangarMap: hangar.map,
    hangarBump: hangar.bump,
    towerWindowMap: tower.map,
    towerWindowEmissive: tower.emissive,
    propBlurMap,
    smokePuffMap,
    lensFlareMap,
    contactShadowMap,
    cockpitPfdMap,
    dispose: () => {
      for (const tex of all) tex.dispose();
    },
  };
}
