import * as THREE from 'three';
import type { ForestBiomeType, ForestBlueprint } from '../data/forests100';
import {
  applySeasonalTintHex,
  computeForestStreamFade,
  generateForestLayout,
  type ForestRiverPoint,
} from '../sim/forestLayout';
import {
  getActiveRunwayElevation,
  getActiveTerrainConfig,
  getTerrainSource,
  terrainHeightAt,
  terrainSlopeAt,
} from '../sim/terrainMath';

export interface ForestObjects {
  group: THREE.Group;
  updateForest: (
    elapsedSec: number,
    nightFactor: number,
    sunDir: THREE.Vector3,
    sunColor: THREE.Color,
    horizonColor: THREE.Color,
    aircraftX: number,
    aircraftZ: number,
    zenithColor?: THREE.Color,
  ) => void;
  setSeason: (season: number) => void;
  setDensity: (density: number) => void;
  dispose: () => void;
}

/** Deterministic PRNG for procedural foliage/bark textures */
function texRand(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Generate tileable procedural foliage albedo + bump textures tuned to biome leaf/needle texture */
function createFoliageTextures(biome: ForestBiomeType): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const cctx = colCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  const rand = texRand(biome.length * 9137 + biome.charCodeAt(0) * 131);
  const isConifer =
    biome === 'boreal_taiga' ||
    biome === 'temperate_conifer' ||
    biome === 'temperate_rainforest';

  // Neutral grayscale base so per-instance color tinting produces exact true-to-biome hues
  cctx.fillStyle = '#bcbcbc';
  cctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#505050';
  bctx.fillRect(0, 0, size, size);

  const count = isConifer ? 920 : 640;
  for (let i = 0; i < count; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const bright = Math.round(115 + rand() * 140);
    const bVal = Math.round(70 + rand() * 180);
    cctx.fillStyle = `rgba(${bright}, ${bright}, ${bright}, 0.72)`;
    bctx.fillStyle = `rgba(${bVal}, ${bVal}, ${bVal}, 0.65)`;

    const drawDot = (ox: number, oy: number) => {
      if (isConifer) {
        const ang = rand() * Math.PI * 2;
        const len = 4 + rand() * 9;
        const w = 1.6 + rand() * 2.2;
        cctx.save();
        cctx.translate(ox, oy);
        cctx.rotate(ang);
        cctx.beginPath();
        cctx.ellipse(0, 0, len, w, 0, 0, Math.PI * 2);
        cctx.fill();
        cctx.restore();

        bctx.save();
        bctx.translate(ox, oy);
        bctx.rotate(ang);
        bctx.beginPath();
        bctx.ellipse(0, 0, len, w, 0, 0, Math.PI * 2);
        bctx.fill();
        bctx.restore();
      } else {
        const r = 4.5 + rand() * 8.5;
        cctx.beginPath();
        cctx.arc(ox, oy, r, 0, Math.PI * 2);
        cctx.fill();

        bctx.beginPath();
        bctx.arc(ox, oy, r, 0, Math.PI * 2);
        bctx.fill();
      }
    };

    // Wrap edges for seamless tiling
    drawDot(x, y);
    if (x < 16) drawDot(x + size, y);
    if (x > size - 16) drawDot(x - size, y);
    if (y < 16) drawDot(x, y + size);
    if (y > size - 16) drawDot(x, y - size);
  }

  // Deep shadow leaf crevices for realistic dappled canopy self-occlusion
  for (let i = 0; i < 160; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 5 + rand() * 11;
    cctx.fillStyle = 'rgba(42, 42, 42, 0.34)';
    cctx.beginPath();
    cctx.arc(x, y, r, 0, Math.PI * 2);
    cctx.fill();
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

/** Generate vertical fibrous bark bump texture for trunks and buttresses */
function createBarkBumpTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = texRand(48271);

  ctx.fillStyle = '#707070';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 220; i++) {
    const x = rand() * size;
    const w = 1 + rand() * 3.5;
    const v = Math.round(35 + rand() * 170);
    ctx.fillStyle = `rgba(${v},${v},${v},0.48)`;
    ctx.fillRect(x, 0, w, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 4);
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Create organic domed umbrella crown LatheGeometry (used by tropical emergents & dry woodlands) */
function createUmbrellaCrownGeometry(flatness = 0.36, radialSegs = 10): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.02, -flatness * 0.42),
    new THREE.Vector2(0.55, -flatness * 0.34),
    new THREE.Vector2(0.95, -flatness * 0.10),
    new THREE.Vector2(1.06, flatness * 0.12),
    new THREE.Vector2(0.92, flatness * 0.36),
    new THREE.Vector2(0.58, flatness * 0.56),
    new THREE.Vector2(0.22, flatness * 0.66),
    new THREE.Vector2(0.0, flatness * 0.68),
  ];
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Create a meandering forest river/delta ribbon that conforms to inland valleys
 * and cleanly clips before descending into ocean beaches (preventing floating water strips).
 */
function buildForestRiverRibbon(
  spline: ForestRiverPoint[],
  widthM: number,
  colorHex: number,
  isMangrove: boolean,
): THREE.Group {
  const rGroup = new THREE.Group();
  const n = spline.length;
  if (n < 2) return rGroup;

  const hasOcean = getActiveTerrainConfig().hasOcean;
  const halfW = widthM * 0.5;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const bankPositions: number[] = [];
  const bankIndices: number[] = [];

  let validRun = 0;
  let runningDist = 0;

  for (let i = 0; i < n; i++) {
    const p = spline[i];
    if (i > 0) {
      runningDist += Math.hypot(p.x - spline[i - 1].x, p.z - spline[i - 1].z);
    }
    const gy = terrainHeightAt(p.x, p.z);

    // Clip inland river ribbons if terrain plunges toward ocean shoreline/beach
    const valid = isMangrove ? gy >= -1.5 && gy < 18 : !hasOcean || gy > 6.5;
    if (!valid) {
      validRun = 0;
      continue;
    }

    const wy = isMangrove
      ? Math.max(0.32, gy + 0.18)
      : Math.max(getActiveRunwayElevation() + 0.05, gy * 0.5 + getActiveRunwayElevation() * 0.5 + 0.4);
    const vIdx = positions.length / 3;

    // Water surface vertices
    positions.push(p.x - p.nx * halfW, wy, p.z - p.nz * halfW);
    positions.push(p.x + p.nx * halfW, wy, p.z + p.nz * halfW);
    uvs.push(0, runningDist * 0.008, 1, runningDist * 0.008);

    // Muddy/gravel riverbank vertices bordering both shores
    const bankOuter = halfW + (isMangrove ? 10 : 18);
    const bIdx = bankPositions.length / 3;
    bankPositions.push(p.x - p.nx * bankOuter, wy + 0.6, p.z - p.nz * bankOuter);
    bankPositions.push(p.x - p.nx * halfW * 0.96, wy + 0.05, p.z - p.nz * halfW * 0.96);
    bankPositions.push(p.x + p.nx * halfW * 0.96, wy + 0.05, p.z + p.nz * halfW * 0.96);
    bankPositions.push(p.x + p.nx * bankOuter, wy + 0.6, p.z + p.nz * bankOuter);

    if (validRun > 0) {
      const a = vIdx - 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);

      // Left bank quad
      const bl = bIdx - 4;
      bankIndices.push(bl, bl + 1, bl + 4, bl + 1, bl + 5, bl + 4);
      // Right bank quad
      bankIndices.push(bl + 2, bl + 3, bl + 6, bl + 3, bl + 7, bl + 6);
    }
    validRun++;
  }

  if (indices.length > 0) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const waterUniforms = {
      uRiverTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.6, 0.35, -0.7).normalize() },
      uSunColor: { value: new THREE.Color(0xfff1d6) },
      uHorizonColor: { value: new THREE.Color(0x9ac8eb) },
      uZenithColor: { value: new THREE.Color(0x165aa6) },
      uNightFactor: { value: 0 },
    };
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.14,
      metalness: 0.45,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    mat.userData.riverUniforms = waterUniforms;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uRiverTime = waterUniforms.uRiverTime;
      shader.uniforms.uSunDir = waterUniforms.uSunDir;
      shader.uniforms.uSunColor = waterUniforms.uSunColor;
      shader.uniforms.uHorizonColor = waterUniforms.uHorizonColor;
      shader.uniforms.uZenithColor = waterUniforms.uZenithColor;
      shader.uniforms.uNightFactor = waterUniforms.uNightFactor;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec2 vRiverUv;\nvarying vec3 vRiverWorldPos;`)
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>\nvRiverWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
        )
        .replace('#include <uv_vertex>', `#include <uv_vertex>\nvRiverUv = uv;`);
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uRiverTime;
          uniform vec3 uSunDir;
          uniform vec3 uSunColor;
          uniform vec3 uHorizonColor;
          uniform vec3 uZenithColor;
          uniform float uNightFactor;
          varying vec2 vRiverUv;
          varying vec3 vRiverWorldPos;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float bankEdge = abs(vRiverUv.x - 0.5) * 2.0;
          float flow = sin(vRiverUv.y * 18.0 - uRiverTime * 1.15 + sin(vRiverUv.x * 13.0) * 1.4) * 0.5 + 0.5;
          float silt = smoothstep(0.60, 1.0, bankEdge);
          vec3 riverBase = mix(diffuseColor.rgb * (0.86 + flow * 0.16), diffuseColor.rgb * vec3(0.76, 0.70, 0.58), silt * 0.55);
          // Calm Fresnel sky reflection + subtle sunlit ripple glint
          vec3 rV = normalize(cameraPosition - vRiverWorldPos);
          vec3 rN = normalize(vec3(sin(vRiverWorldPos.x * 0.22 + uRiverTime * 0.9) * 0.045, 1.0, cos(vRiverWorldPos.z * 0.26 - uRiverTime * 0.7) * 0.045));
          float rFres = 0.04 + 0.96 * pow(1.0 - max(dot(rN, rV), 0.0), 4.0);
          vec3 rSky = mix(uHorizonColor, uZenithColor, clamp(reflect(-rV, rN).y * 1.2, 0.0, 1.0));
          vec3 rH = normalize(rV + normalize(uSunDir));
          float rGlint = pow(max(dot(rN, rH), 0.0), 180.0) * 1.6 * (1.0 - uNightFactor * 0.85);
          diffuseColor.rgb = mix(riverBase, rSky * (1.0 - uNightFactor * 0.55), rFres * 0.62) + uSunColor * rGlint;`,
        );
    };
    mat.customProgramCacheKey = () => `forest-river-water-v2-${colorHex}`;

    const waterMesh = new THREE.Mesh(geo, mat);
    waterMesh.userData.riverUniforms = waterUniforms;
    rGroup.add(waterMesh);
  }

  if (bankIndices.length > 0) {
    const bGeo = new THREE.BufferGeometry();
    bGeo.setAttribute('position', new THREE.Float32BufferAttribute(bankPositions, 3));
    bGeo.setIndex(bankIndices);
    bGeo.computeVertexNormals();

    const bankMat = new THREE.MeshStandardMaterial({
      color: isMangrove ? 0x4b3f2d : 0x5c4f3b,
      roughness: 0.96,
      metalness: 0.02,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    rGroup.add(new THREE.Mesh(bGeo, bankMat));
  }

  return rGroup;
}

/**
 * Multi-layered low-lying drifting valley mist shader sheets clinging to forest ridges.
 */
function buildValleyMist(bp: ForestBlueprint): THREE.Group | null {
  if (bp.atmosphereProfile.humidityHaze < 0.28) return null;
  const mistGroup = new THREE.Group();

  const makeLayer = (heightOffset: number, scale: number, opacityMult: number, driftMul: number) => {
    const geo = new THREE.PlaneGeometry(12500, 12500, 1, 1);
    geo.rotateX(-Math.PI / 2);

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uMistColor: { value: new THREE.Color(0xcce2ec) },
        uDensity: { value: bp.atmosphereProfile.humidityHaze },
        uNightFactor: { value: 0 },
        uScale: { value: scale },
        uOpacityMult: { value: opacityMult },
        uDriftMul: { value: driftMul },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        varying float vDist;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vDist = length(cameraPosition.xz - wp.xz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uMistColor;
        uniform float uDensity;
        uniform float uNightFactor;
        uniform float uScale;
        uniform float uOpacityMult;
        uniform float uDriftMul;
        varying vec3 vWorldPos;
        varying float vDist;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p = p * 2.04 + vec2(9.2, -5.4);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec2 uv = vWorldPos.xz * uScale + vec2(uTime * 0.006 * uDriftMul, -uTime * 0.003 * uDriftMul);
          float n = fbm(uv);
          // Keep immediate takeoff runway corridor clear for crisp sightlines
          float runwayClear = smoothstep(320.0, 1150.0, abs(vWorldPos.x));
          float radialFade = 1.0 - smoothstep(2800.0, 5800.0, vDist);
          float patchMask = smoothstep(0.36, 0.78, n);
          float alpha = patchMask * radialFade * runwayClear * uDensity * uOpacityMult * (1.0 - uNightFactor * 0.65);
          if (alpha < 0.006) discard;
          gl_FragColor = vec4(uMistColor, alpha);
        }
      `,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = getActiveRunwayElevation() - 8 + bp.atmosphereProfile.mistHeightM + heightOffset;
    mesh.renderOrder = -1;
    return mesh;
  };

  mistGroup.add(makeLayer(-18, 0.00058, 0.34, 1.0));
  if (bp.atmosphereProfile.humidityHaze >= 0.62) {
    mistGroup.add(makeLayer(26, 0.00042, 0.24, 0.65));
  }
  return mistGroup;
}

/**
 * Volumetric sun-shaft god rays slanting toward the forest canopy along uSunDir.
 */
function buildSunShafts(bp: ForestBlueprint): {
  group: THREE.Group;
  material: THREE.ShaderMaterial | null;
} {
  const sGroup = new THREE.Group();
  const intensity = bp.atmosphereProfile.sunShaftIntensity;
  if (intensity < 0.35) return { group: sGroup, material: null };

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uSunColor: { value: new THREE.Color(0xffe9ba) },
      uIntensity: { value: intensity },
      uVisibility: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunColor;
      uniform float uIntensity;
      uniform float uVisibility;
      varying vec2 vUv;
      void main() {
        float across = sin(vUv.x * 3.14159265);
        across = pow(max(across, 0.0), 2.1);
        float along = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.12, vUv.y);
        float alpha = across * along * uIntensity * uVisibility * 0.105;
        if (alpha < 0.002) discard;
        gl_FragColor = vec4(uSunColor, alpha);
      }
    `,
  });

  const beamGeo = new THREE.PlaneGeometry(310, 1020);
  const placements: [number, number][] = [
    [-1400, -900],
    [1380, -1100],
    [-1080, 720],
    [1520, 420],
    [960, -2100],
    [-1820, -1820],
    [1180, -1550],
    [-1240, -1480],
  ];

  for (const [px, pz] of placements) {
    const beam = new THREE.Mesh(beamGeo, mat);
    const gy = Math.max(getActiveRunwayElevation(), terrainHeightAt(px, pz));
    beam.position.set(px, gy + 310, pz);
    beam.renderOrder = 1;
    sGroup.add(beam);
  }

  return { group: sGroup, material: mat };
}

export interface ForestBuildOptions {
  seed: number;
  runwayCount: number;
  runwayHalfL: number;
  cityExcludeX?: number;
  cityExcludeZ?: number;
  cityExcludeR?: number;
  initialSeason?: number;
  initialDensity?: number;
}

/**
 * Builds biome-accurate multi-variant procedural InstancedMesh forest ecosystems with
 * leaf/needle textures, vertical canopy AO, latitude-weighted seasonal tinting,
 * meandering valley rivers, multi-layer mist, sun shafts, and smooth 12 km LOD cross-fade.
 */
export function buildForest(bp: ForestBlueprint, opts: ForestBuildOptions): ForestObjects {
  const group = new THREE.Group();
  const streamGroup = new THREE.Group();
  const baseElev = getActiveRunwayElevation();
  const isDem = getTerrainSource() === 'dem';
  const layout = generateForestLayout(bp, {
    seed: opts.seed,
    runwayCount: opts.runwayCount,
    runwayHalfL: opts.runwayHalfL,
    cityExcludeX: opts.cityExcludeX,
    cityExcludeZ: opts.cityExcludeZ,
    cityExcludeR: opts.cityExcludeR,
    baseElevationM: baseElev,
    isDem,
    sampleHeight: terrainHeightAt,
    sampleSlope: terrainSlopeAt,
  });

  const trees = layout.trees.slice();
  const varRand = texRand(opts.seed ^ 0x4b1d9f);
  // Fisher-Yates shuffle so live density thinning (mesh.count) evenly thins every grove rather than clipping edges
  for (let i = trees.length - 1; i > 0; i--) {
    const j = Math.floor(varRand() * (i + 1));
    const tmp = trees[i];
    trees[i] = trees[j];
    trees[j] = tmp;
  }
  const treeAspectX = new Float32Array(trees.length);
  const treeAspectZ = new Float32Array(trees.length);
  for (let i = 0; i < trees.length; i++) {
    treeAspectX[i] = 0.84 + varRand() * 0.32;
    treeAspectZ[i] = 0.84 + varRand() * 0.32;
  }

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  const foliageTextures = createFoliageTextures(bp.biomeType);
  const barkBump = createBarkBumpTexture();
  const ownedTextures: THREE.Texture[] = [
    foliageTextures.map,
    foliageTextures.bumpMap,
    barkBump,
  ];

  const foliageMeshes: {
    mesh: THREE.InstancedMesh;
    brightShift: number;
    isUpperSnowTier: boolean;
  }[] = [];
  const densityMeshes: { mesh: THREE.InstancedMesh; maxCount: number }[] = [];

  if (trees.length > 0) {
    const trunkMat = new THREE.MeshStandardMaterial({
      color: bp.treePalette[3],
      bumpMap: barkBump,
      bumpScale: 0.14,
      roughness: 0.94,
      metalness: 0.02,
    });
    const foliageMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: foliageTextures.map,
      bumpMap: foliageTextures.bumpMap,
      bumpScale: 0.18,
      roughness: 0.84,
      metalness: 0.01,
    });
    const foliageFadeUniform = { value: 1.0 };
    const understoryTint = new THREE.Color(bp.treePalette[2]);
    // Deepened vertical base-to-crown AO + biome-matched understory tint + smooth dithered LOD cross-fade
    foliageMat.userData.uLodFade = foliageFadeUniform;
    foliageMat.onBeforeCompile = (shader) => {
      shader.uniforms.uLodFade = foliageFadeUniform;
      shader.uniforms.uGroundTint = { value: understoryTint };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying float vCrownH;`)
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vCrownH = clamp(position.y * 0.72 + 0.54, 0.0, 1.0);`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uLodFade;
          uniform vec3 uGroundTint;
          varying float vCrownH;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          if (uLodFade < 0.995) {
            float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
            if (dither > uLodFade) discard;
          }
          diffuseColor.rgb = mix(diffuseColor.rgb * uGroundTint * 1.45, diffuseColor.rgb, smoothstep(0.0, 0.65, vCrownH));
          diffuseColor.rgb *= mix(0.54, 1.16, vCrownH);`,
        );
    };
    foliageMat.customProgramCacheKey = () => `forest-foliage-ao-v2-${bp.biomeType}`;
    streamGroup.userData.uLodFade = foliageFadeUniform;

    // Realistic compact tree height scaled gently from canopyHeightM so dense stands of small trees
    // interlock cleanly without dwarfing aircraft, runways, or buildings
    const hBase = Math.max(10.5, Math.min(24.0, 9.0 + bp.canopyHeightM * 0.19));
    const count = trees.length;

    const addFoliageLayer = (
      geo: THREE.BufferGeometry,
      brightShift: number,
      isUpperSnowTier: boolean,
    ) => {
      const m = new THREE.InstancedMesh(geo, foliageMat, count);
      foliageMeshes.push({ mesh: m, brightShift, isUpperSnowTier });
      densityMeshes.push({ mesh: m, maxCount: count });
      streamGroup.add(m);
      return m;
    };

    if (bp.biomeType === 'tropical_rainforest') {
      // Lean buttress trunks + dense rounded lower canopy carpet + compact domed umbrella emergent crowns
      const trunkGeo = new THREE.CylinderGeometry(0.32, 1.25, 1, 5, 1, true);
      const lowerGeo = new THREE.DodecahedronGeometry(1, 0);
      const umbrellaGeo = createUmbrellaCrownGeometry(0.42, 8);

      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
      const lowerCrown = addFoliageLayer(lowerGeo, 0.84, false);
      const upperCrown = addFoliageLayer(umbrellaGeo, 1.1, true);

      trees.forEach((t, i) => {
        const h = hBase * t.heightScale;
        const r = h * (t.isEmergent ? 0.30 : 0.27) * t.scale;
        const rx = r * treeAspectX[i];
        const rz = r * treeAspectZ[i];
        const gy = Math.max(isDem ? 0.35 : 5.5, terrainHeightAt(t.x, t.z));

        dummy.position.set(t.x, gy + h * 0.44 - 1.2, t.z);
        dummy.rotation.set(t.leanX * 0.5, t.yawRad, t.leanZ * 0.5);
        dummy.scale.set(r * 0.13, h * 0.88 + 1.2, r * 0.13);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, gy + h * 0.72, t.z);
        dummy.rotation.set(0, t.yawRad, 0);
        dummy.scale.set(rx * 1.16, h * 0.25, rz * 1.12);
        dummy.updateMatrix();
        lowerCrown.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, gy + h * (t.isEmergent ? 0.96 : 0.86), t.z);
        dummy.rotation.set(t.leanX * 0.4, t.yawRad + 0.8, t.leanZ * 0.4);
        dummy.scale.set(
          rx * (t.isEmergent ? 1.38 : 1.05),
          h * (t.isEmergent ? 0.30 : 0.26),
          rz * (t.isEmergent ? 1.32 : 1.0),
        );
        dummy.updateMatrix();
        upperCrown.setMatrixAt(i, dummy.matrix);
      });

      trunks.computeBoundingSphere();
      densityMeshes.push({ mesh: trunks, maxCount: count });
      streamGroup.add(trunks);
    } else if (bp.biomeType === 'boreal_taiga') {
      // Narrow slender spruce/larch spires (3 stacked irregular tiers — ONLY upper tier frosted in winter!)
      const trunkGeo = new THREE.CylinderGeometry(0.22, 0.46, 1, 5, 1, true);
      const tierGeo = new THREE.ConeGeometry(1, 1, 6);
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
      const tier1 = addFoliageLayer(tierGeo, 0.80, false);
      const tier2 = addFoliageLayer(tierGeo, 0.94, false);
      const tier3 = addFoliageLayer(tierGeo, 1.12, true);

      trees.forEach((t, i) => {
        const h = hBase * t.heightScale;
        const widthFactor = t.variantIdx === 1 ? 0.28 : 0.22;
        const r = h * widthFactor * t.scale;
        const rx = r * treeAspectX[i];
        const rz = r * treeAspectZ[i];
        const gy = Math.max(isDem ? 0.35 : 5.5, terrainHeightAt(t.x, t.z));

        dummy.position.set(t.x, gy + h * 0.28 - 1.1, t.z);
        dummy.rotation.set(t.leanX * 0.4, t.yawRad, t.leanZ * 0.4);
        dummy.scale.set(r * 0.14, h * 0.58 + 1.1, r * 0.14);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, gy + h * 0.40, t.z);
        dummy.scale.set(rx * 1.12, h * 0.48, rz * 1.12);
        dummy.updateMatrix();
        tier1.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, gy + h * 0.66, t.z);
        dummy.rotation.set(t.leanX * 0.4, t.yawRad + 0.52, t.leanZ * 0.4);
        dummy.scale.set(rx * 0.82, h * 0.44, rz * 0.82);
        dummy.updateMatrix();
        tier2.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, gy + h * 0.89, t.z);
        dummy.rotation.set(t.leanX * 0.4, t.yawRad + 1.05, t.leanZ * 0.4);
        dummy.scale.set(rx * 0.54, h * 0.36, rz * 0.54);
        dummy.updateMatrix();
        tier3.setMatrixAt(i, dummy.matrix);
      });

      trunks.computeBoundingSphere();
      densityMeshes.push({ mesh: trunks, maxCount: count });
      streamGroup.add(trunks);
    } else if (bp.biomeType === 'temperate_conifer' || bp.biomeType === 'temperate_rainforest') {
      // Compact slender Redwood / Douglas fir / Sitka spruce trunks + tiered needle boughs
      const trunkGeo = new THREE.CylinderGeometry(0.36, 0.85, 1, 5, 1, true);
      const boughGeo = new THREE.ConeGeometry(1, 1, 6);
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
      const bough1 = addFoliageLayer(boughGeo, 0.82, false);
      const bough2 = addFoliageLayer(boughGeo, 0.96, false);
      const bough3 = addFoliageLayer(boughGeo, 1.1, true);

      const isGiant = bp.canopyHeightM >= 60;
      trees.forEach((t, i) => {
        const h = hBase * t.heightScale * (isGiant ? 1.15 : 1.0);
        const r = h * (isGiant ? 0.20 : 0.24) * t.scale;
        const rx = r * treeAspectX[i];
        const rz = r * treeAspectZ[i];
        const gy = Math.max(isDem ? 0.35 : 5.5, terrainHeightAt(t.x, t.z));

        dummy.position.set(t.x, gy + h * 0.42 - 1.2, t.z);
        dummy.rotation.set(t.leanX * 0.35, t.yawRad, t.leanZ * 0.35);
        dummy.scale.set(
          r * (isGiant ? 0.20 : 0.14),
          h * 0.84 + 1.2,
          r * (isGiant ? 0.20 : 0.14),
        );
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, gy + h * (isGiant ? 0.56 : 0.48), t.z);
        dummy.scale.set(rx * 1.14, h * 0.36, rz * 1.14);
        dummy.updateMatrix();
        bough1.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, gy + h * (isGiant ? 0.76 : 0.70), t.z);
        dummy.rotation.set(t.leanX * 0.35, t.yawRad + 0.45, t.leanZ * 0.35);
        dummy.scale.set(rx * 0.88, h * 0.34, rz * 0.88);
        dummy.updateMatrix();
        bough2.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, gy + h * 0.94, t.z);
        dummy.rotation.set(t.leanX * 0.35, t.yawRad + 0.95, t.leanZ * 0.35);
        dummy.scale.set(rx * 0.58, h * 0.28, rz * 0.58);
        dummy.updateMatrix();
        bough3.setMatrixAt(i, dummy.matrix);
      });

      trunks.computeBoundingSphere();
      densityMeshes.push({ mesh: trunks, maxCount: count });
      streamGroup.add(trunks);
    } else if (bp.biomeType === 'mangrove_swamp') {
      // Interlocking flared aerial prop roots anchored at elevation 0 + compact waxy domed crowns
      const rootGeo = new THREE.CylinderGeometry(0.16, 1.0, 1, 5, 1, true);
      const trunkGeo = new THREE.CylinderGeometry(0.28, 0.48, 1, 5, 1, true);
      const crownGeo = new THREE.IcosahedronGeometry(1, 0);

      const roots = new THREE.InstancedMesh(rootGeo, trunkMat, count);
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
      const crown = addFoliageLayer(crownGeo, 0.92, false);
      const crownTop = addFoliageLayer(crownGeo, 1.1, true);

      trees.forEach((t, i) => {
        const h = hBase * t.heightScale * 0.85;
        const r = h * 0.38 * t.scale;
        const rx = r * treeAspectX[i];
        const rz = r * treeAspectZ[i];
        const gy = Math.max(0.05, terrainHeightAt(t.x, t.z));

        dummy.position.set(t.x, gy + h * 0.18 - 0.8, t.z);
        dummy.rotation.set(t.leanX * 0.5, t.yawRad, t.leanZ * 0.5);
        dummy.scale.set(r * 0.48, h * 0.36 + 0.8, r * 0.48);
        dummy.updateMatrix();
        roots.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, gy + h * 0.48, t.z);
        dummy.scale.set(r * 0.15, h * 0.46, r * 0.15);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, gy + h * 0.72, t.z);
        dummy.scale.set(rx * 1.12, h * 0.24, rz * 1.08);
        dummy.updateMatrix();
        crown.setMatrixAt(i, dummy.matrix);

        dummy.position.set(
          t.x + Math.cos(t.yawRad) * r * 0.35,
          gy + h * 0.86,
          t.z + Math.sin(t.yawRad) * r * 0.35,
        );
        dummy.scale.set(rx * 0.80, h * 0.20, rz * 0.76);
        dummy.updateMatrix();
        crownTop.setMatrixAt(i, dummy.matrix);
      });

      roots.computeBoundingSphere();
      trunks.computeBoundingSphere();
      densityMeshes.push({ mesh: roots, maxCount: count }, { mesh: trunks, maxCount: count });
      streamGroup.add(roots, trunks);
    } else if (bp.biomeType === 'dry_woodland') {
      // Spreading gnarled trunk + compact domed flat umbrella canopy
      const trunkGeo = new THREE.CylinderGeometry(0.24, 0.50, 1, 5, 1, true);
      const canopyGeo = createUmbrellaCrownGeometry(0.32, 8);
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
      const crownA = addFoliageLayer(canopyGeo, 0.94, false);
      const crownB = addFoliageLayer(canopyGeo, 1.08, true);

      trees.forEach((t, i) => {
        const h = hBase * t.heightScale * 0.88;
        const r = h * 0.36 * t.scale;
        const rx = r * treeAspectX[i];
        const rz = r * treeAspectZ[i];
        const gy = Math.max(isDem ? 0.35 : 5.5, terrainHeightAt(t.x, t.z));

        dummy.position.set(t.x, gy + h * 0.4 - 1.0, t.z);
        dummy.rotation.set(0.08 + t.leanX, t.yawRad, 0.04 + t.leanZ);
        dummy.scale.set(r * 0.14, h * 0.8 + 1.0, r * 0.14);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, gy + h * 0.82, t.z);
        dummy.rotation.set(0, t.yawRad, 0);
        dummy.scale.set(rx * 1.15, h * 0.24, rz * 1.05);
        dummy.updateMatrix();
        crownA.setMatrixAt(i, dummy.matrix);

        dummy.position.set(
          t.x + Math.cos(t.yawRad) * r * 0.4,
          gy + h * 0.90,
          t.z + Math.sin(t.yawRad) * r * 0.4,
        );
        dummy.scale.set(rx * 0.76, h * 0.20, rz * 0.70);
        dummy.updateMatrix();
        crownB.setMatrixAt(i, dummy.matrix);
      });

      trunks.computeBoundingSphere();
      densityMeshes.push({ mesh: trunks, maxCount: count });
      streamGroup.add(trunks);
    } else {
      // Temperate Broadleaf & Montane Cloud Forest: compact rounded multi-lobe organic crowns (3 lobes)
      const trunkGeo = new THREE.CylinderGeometry(0.26, 0.56, 1, 5, 1, true);
      const lobeGeo = new THREE.IcosahedronGeometry(1, 0);
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
      const lobeMain = addFoliageLayer(lobeGeo, 0.90, false);
      const lobeSideA = addFoliageLayer(lobeGeo, 1.02, false);
      const lobeSideB = addFoliageLayer(lobeGeo, 1.12, true);

      trees.forEach((t, i) => {
        const h = hBase * t.heightScale;
        const r = h * (t.variantIdx === 1 ? 0.36 : 0.32) * t.scale;
        const rx = r * treeAspectX[i];
        const rz = r * treeAspectZ[i];
        const gy = Math.max(isDem ? 0.35 : 5.5, terrainHeightAt(t.x, t.z));
        const ox = Math.cos(t.yawRad) * r * 0.40;
        const oz = Math.sin(t.yawRad) * r * 0.40;

        dummy.position.set(t.x, gy + h * 0.34 - 1.4, t.z);
        dummy.rotation.set(t.leanX * 0.6, t.yawRad, t.leanZ * 0.6);
        dummy.scale.set(r * 0.17, h * 0.68 + 1.4, r * 0.17);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, gy + h * 0.69, t.z);
        dummy.rotation.set(0, t.yawRad, 0);
        dummy.scale.set(rx * 1.10, h * 0.32, rz * 1.02);
        dummy.updateMatrix();
        lobeMain.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x + ox, gy + h * 0.76, t.z + oz);
        dummy.scale.set(rx * 0.78, h * 0.27, rz * 0.74);
        dummy.updateMatrix();
        lobeSideA.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x - ox * 0.82, gy + h * 0.85, t.z - oz * 0.82);
        dummy.scale.set(rx * 0.68, h * 0.24, rz * 0.66);
        dummy.updateMatrix();
        lobeSideB.setMatrixAt(i, dummy.matrix);
      });

      trunks.computeBoundingSphere();
      densityMeshes.push({ mesh: trunks, maxCount: count });
      streamGroup.add(trunks);
    }

    for (const fm of foliageMeshes) {
      fm.mesh.computeBoundingSphere();
    }
  }

  group.add(streamGroup);

  // Understory fern / mossy boulder / dry scrub accents inside forested zones
  if (
    trees.length > 0 &&
    (bp.understoryType === 'dense_fern' ||
      bp.understoryType === 'mossy_floor' ||
      bp.understoryType === 'dry_scrub')
  ) {
    const uCount = Math.min(950, Math.round(trees.length * 0.12));
    if (uCount > 0) {
      const uGeo = new THREE.IcosahedronGeometry(1, 0);
      const uCol =
        bp.understoryType === 'dense_fern'
          ? 0x225a26
          : bp.understoryType === 'dry_scrub'
            ? 0x6b6c3e
            : 0x2b5430;
      const uMat = new THREE.MeshStandardMaterial({
        color: uCol,
        roughness: 0.96,
        metalness: 0.01,
      });
      const uMesh = new THREE.InstancedMesh(uGeo, uMat, uCount);
      for (let i = 0; i < uCount; i++) {
        const src = trees[(i * 11) % trees.length];
        const gx = src.x + Math.cos(src.yawRad) * 5;
        const gz = src.z + Math.sin(src.yawRad) * 5;
        if (terrainSlopeAt(gx, gz) > 0.25) {
          dummy.scale.set(0, 0, 0);
        } else {
          const gy = Math.max(0.5, terrainHeightAt(gx, gz));
          dummy.position.set(gx, gy + 0.38, gz);
          dummy.rotation.set(0, src.yawRad, 0);
          dummy.scale.set(2.1 * src.scale, 0.95 * src.scale, 2.1 * src.scale);
        }
        dummy.updateMatrix();
        uMesh.setMatrixAt(i, dummy.matrix);
      }
      uMesh.computeBoundingSphere();
      densityMeshes.push({ mesh: uMesh, maxCount: uCount });
      streamGroup.add(uMesh);
    }
  }

  // Meandering river / delta / tidal channel spline with flow shader
  const riverGroup =
    bp.riverSystem && layout.riverSpline.length >= 2
      ? buildForestRiverRibbon(
          layout.riverSpline,
          bp.riverSystem.widthM,
          bp.riverSystem.colorHex,
          bp.biomeType === 'mangrove_swamp',
        )
      : null;
  if (riverGroup) group.add(riverGroup);

  // Multi-layer low-lying valley mist shader sheets
  const mistGroup = buildValleyMist(bp);
  if (mistGroup) group.add(mistGroup);

  // Volumetric sun-shaft god rays
  const shafts = buildSunShafts(bp);
  group.add(shafts.group);

  // Live latitude-weighted seasonal recoloring for broadleafs, upper-tier boreal frost & micro-variation
  const latDeg = bp.centerLatLon[0];
  const setSeason = (season: number) => {
    for (const fm of foliageMeshes) {
      for (let i = 0; i < trees.length; i++) {
        const t = trees[i];
        const baseHex = bp.treePalette[t.shadeIdx % 3];
        const shifted = applySeasonalTintHex(
          baseHex,
          bp.biomeType,
          season,
          t.microVar,
          latDeg,
          fm.isUpperSnowTier,
        );
        tmpColor.setHex(shifted);
        const m = fm.brightShift * (0.86 + t.microVar * 0.24);
        tmpColor.multiplyScalar(m);
        fm.mesh.setColorAt(i, tmpColor);
      }
      if (fm.mesh.instanceColor) fm.mesh.instanceColor.needsUpdate = true;
    }
  };

  const setDensity = (density: number) => {
    const d = Math.max(0, Math.min(1, density));
    for (const dm of densityMeshes) {
      dm.mesh.count = Math.round(dm.maxCount * d);
    }
  };

  setSeason(opts.initialSeason ?? 0.33);
  setDensity(opts.initialDensity ?? 1.0);

  const _upAxis = new THREE.Vector3(0, 1, 0);
  const _beamDir = new THREE.Vector3();
  const _beamQuat = new THREE.Quaternion();

  const _defaultZenith = new THREE.Color(0x165aa6);
  const updateForest = (
    elapsedSec: number,
    nightFactor: number,
    sunDir: THREE.Vector3,
    sunColor: THREE.Color,
    horizonColor: THREE.Color,
    aircraftX: number,
    aircraftZ: number,
    zenithColor?: THREE.Color,
  ) => {
    // Smooth 12-25 km dithered cross-fade into mid-range canopy-bump terrain carpet (zero abrupt pop-in)
    const fade = computeForestStreamFade(aircraftX, aircraftZ);
    streamGroup.visible = fade > 0.02;
    const lodU = streamGroup.userData.uLodFade as { value: number } | undefined;
    if (lodU) lodU.value = fade;

    if (riverGroup) {
      riverGroup.traverse((child) => {
        const ru = child.userData.riverUniforms as
          | {
              uRiverTime: { value: number };
              uSunDir: { value: THREE.Vector3 };
              uSunColor: { value: THREE.Color };
              uHorizonColor: { value: THREE.Color };
              uZenithColor: { value: THREE.Color };
              uNightFactor: { value: number };
            }
          | undefined;
        if (ru) {
          ru.uRiverTime.value = elapsedSec;
          ru.uSunDir.value.copy(sunDir);
          ru.uSunColor.value.copy(sunColor);
          ru.uHorizonColor.value.copy(horizonColor);
          ru.uZenithColor.value.copy(zenithColor ?? _defaultZenith);
          ru.uNightFactor.value = nightFactor;
        }
      });
    }

    if (mistGroup) {
      for (const child of mistGroup.children) {
        const mMat = (child as THREE.Mesh).material as THREE.ShaderMaterial;
        mMat.uniforms.uTime.value = elapsedSec;
        mMat.uniforms.uMistColor.value.copy(horizonColor);
        mMat.uniforms.uNightFactor.value = nightFactor;
      }
    }

    if (shafts.material) {
      const sunUp = Math.max(0, sunDir.y);
      const vis =
        (1 - nightFactor) *
        Math.min(1, sunUp * 2.8) *
        (1 - Math.max(0, sunUp - 0.72) * 1.4);
      shafts.material.uniforms.uSunColor.value.copy(sunColor);
      shafts.material.uniforms.uVisibility.value = Math.max(0, vis);

      if (vis > 0.02) {
        shafts.group.visible = true;
        _beamDir.copy(sunDir).normalize();
        _beamQuat.setFromUnitVectors(_upAxis, _beamDir);
        for (const child of shafts.group.children) {
          child.quaternion.copy(_beamQuat);
        }
      } else {
        shafts.group.visible = false;
      }
    }
  };

  const dispose = () => {
    const seenGeo = new Set<THREE.BufferGeometry>();
    const seenMat = new Set<THREE.Material>();
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        if (m.geometry && !seenGeo.has(m.geometry)) {
          seenGeo.add(m.geometry);
          m.geometry.dispose();
        }
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mm of mats) {
          if (mm && !seenMat.has(mm)) {
            seenMat.add(mm);
            mm.dispose();
          }
        }
      }
    });
    for (const tex of ownedTextures) tex.dispose();
  };

  return { group, updateForest, setSeason, setDensity, dispose };
}
