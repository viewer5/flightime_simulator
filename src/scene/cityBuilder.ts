import * as THREE from 'three';
import type { CityBlueprint } from '../data/cities50';
import {
  generateCityLayout,
  type CityBuildingInstance,
  type WaterfrontPoint,
} from '../sim/cityLayout';
import { getActiveRunwayElevation, terrainHeightAt } from '../sim/terrainMath';
import { createCityWindowTextures } from './cityTextures';
import { buildLandmark } from './landmarks';

export interface CityObjects {
  group: THREE.Group;
  updateCity: (
    elapsedSec: number,
    nightFactor: number,
    aircraftX: number,
    aircraftZ: number,
    sunDir?: THREE.Vector3,
    sunColor?: THREE.Color,
    horizonColor?: THREE.Color,
    zenithColor?: THREE.Color,
    fogDensity?: number,
  ) => void;
  dispose: () => void;
}

const LOD_NEAR_FADE_START_M = 8000;
const LOD_NEAR_DIST_M = 10500;
const LOD_MID_FADE_START_M = 18000;
const LOD_MID_DIST_M = 25000;

function createGableRoofGeometry(): THREE.BufferGeometry {
  // Triangular prism gable roof spanning [-0.5, 0.5] in X/Z and [0, 1] in Y
  const g = new THREE.BufferGeometry();
  const vertices = new Float32Array([
    // Left slope
    -0.55, 0, -0.55, -0.55, 0, 0.55, 0, 1, 0.55,
    -0.55, 0, -0.55, 0, 1, 0.55, 0, 1, -0.55,
    // Right slope
    0.55, 0, 0.55, 0.55, 0, -0.55, 0, 1, -0.55,
    0.55, 0, 0.55, 0, 1, -0.55, 0, 1, 0.55,
    // Front gable
    -0.55, 0, 0.55, 0.55, 0, 0.55, 0, 1, 0.55,
    // Back gable
    0.55, 0, -0.55, -0.55, 0, -0.55, 0, 1, -0.55,
  ]);
  g.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  g.computeVertexNormals();
  return g;
}

function createTaperedTowerGeometry(): THREE.BufferGeometry {
  // 4-sided tapered skyscraper frustum with square UV footprint
  const g = new THREE.CylinderGeometry(0.46, 0.68, 1.0, 4, 1);
  g.rotateY(Math.PI * 0.25);
  return g;
}

function buildWaterRibbon(
  spline: WaterfrontPoint[],
  widthM: number,
  waterY: number,
  waterMat: THREE.Material,
  quayMat: THREE.Material,
): THREE.Group {
  const ribbonGroup = new THREE.Group();
  const n = spline.length;
  if (n < 2) return ribbonGroup;

  const halfW = widthM * 0.5;
  const positions = new Float32Array(n * 2 * 3);
  const uvs = new Float32Array(n * 2 * 2);
  const indices: number[] = [];

  for (let i = 0; i < n; i++) {
    const p = spline[i];
    positions[i * 6] = p.x - p.nx * halfW;
    positions[i * 6 + 1] = waterY;
    positions[i * 6 + 2] = p.z - p.nz * halfW;
    positions[i * 6 + 3] = p.x + p.nx * halfW;
    positions[i * 6 + 4] = waterY;
    positions[i * 6 + 5] = p.z + p.nz * halfW;

    uvs[i * 4] = 0;
    uvs[i * 4 + 1] = i * 0.5;
    uvs[i * 4 + 2] = 1;
    uvs[i * 4 + 3] = i * 0.5;

    if (i < n - 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  ribbonGroup.add(new THREE.Mesh(geo, waterMat));

  // Concrete/stone quay seawalls bordering both edges of river/strait
  for (const side of [-1, 1]) {
    const ePos = new Float32Array(n * 2 * 3);
    const eIdx: number[] = [];
    for (let i = 0; i < n; i++) {
      const p = spline[i];
      const inner = halfW * side;
      const outer = (halfW + 12) * side;
      ePos[i * 6] = p.x + p.nx * inner;
      ePos[i * 6 + 1] = waterY + 0.55;
      ePos[i * 6 + 2] = p.z + p.nz * inner;
      ePos[i * 6 + 3] = p.x + p.nx * outer;
      ePos[i * 6 + 4] = waterY + 1.65;
      ePos[i * 6 + 5] = p.z + p.nz * outer;
      if (i < n - 1) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        if (side > 0) eIdx.push(a, b, c, b, d, c);
        else eIdx.push(a, c, b, b, c, d);
      }
    }
    const eGeo = new THREE.BufferGeometry();
    eGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
    eGeo.setIndex(eIdx);
    eGeo.computeVertexNormals();
    ribbonGroup.add(new THREE.Mesh(eGeo, quayMat));
  }

  return ribbonGroup;
}

function buildInstancedTier(
  items: CityBuildingInstance[],
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  colors: number[],
  sinkM = 3.0,
  extraH = 6.0,
  scaleX = 1.0,
  scaleZ = 1.0,
): THREE.InstancedMesh | null {
  if (items.length === 0) return null;
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  const rwyElev = getActiveRunwayElevation();

  items.forEach((b, idx) => {
    const gy = Math.max(rwyElev - 2, terrainHeightAt(b.x, b.z));
    dummy.position.set(b.x, gy + b.height * 0.5 - sinkM, b.z);
    dummy.rotation.set(0, b.yawRad, 0);
    dummy.scale.set(b.width * scaleX, b.height + extraH, b.depth * scaleZ);
    dummy.updateMatrix();
    mesh.setMatrixAt(idx, dummy.matrix);
    tmpColor.setHex(colors[b.paletteIdx % colors.length]);
    mesh.setColorAt(idx, tmpColor);
  });

  mesh.computeBoundingSphere();
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
}

/**
 * Builds an accurate, data-driven city skyline with waterfront seawalls, structured urban zoning,
 * PBR glass/masonry/warehouse facades, neutral architectural bridges, ports, marinas, animated
 * traffic streaks, metro smog haze, and 3-tier LOD streaming.
 */
export function buildCity(
  bp: CityBlueprint,
  anisotropy: number,
  runwayHalfL: number,
  citySeed?: number,
): CityObjects {
  const group = new THREE.Group();
  const midDetailGroup = new THREE.Group();
  const nearDetailGroup = new THREE.Group();

  const layout = generateCityLayout(bp, runwayHalfL, citySeed);
  const winTex = createCityWindowTextures(bp.architecturalPalette, anisotropy);
  const rwyElev = getActiveRunwayElevation();
  const cityGroundY = Math.max(rwyElev - 0.8, terrainHeightAt(layout.centerX, layout.centerZ));
  const riverY = cityGroundY + 0.18;

  const isHistoricOrWarm =
    bp.architecturalPalette === 'limestone_terracotta' ||
    bp.architecturalPalette === 'red_brick_historic';

  // --- Materials ---
  const downtownMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: winTex.albedo,
    roughnessMap: winTex.roughness,
    emissive: 0xffffff,
    emissiveMap: winTex.emissive,
    emissiveIntensity: 0.08,
    roughness: 1.0,
    metalness: isHistoricOrWarm ? 0.24 : 0.62,
    envMapIntensity: isHistoricOrWarm ? 0.95 : 1.35,
  });

  const midriseMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: winTex.midriseAlbedo,
    roughnessMap: winTex.midriseRoughness,
    emissive: 0xffd596,
    emissiveMap: winTex.midriseEmissive,
    emissiveIntensity: 0.06,
    roughness: 1.0,
    metalness: 0.14,
  });

  const suburbMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: winTex.suburbAlbedo,
    roughness: 0.86,
    metalness: 0.04,
  });

  const roofSlateMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.06,
  });

  const podiumMat = new THREE.MeshStandardMaterial({
    color: 0x8f949a,
    roughness: 0.72,
    metalness: 0.22,
  });

  const mechMat = new THREE.MeshStandardMaterial({
    color: 0x626970,
    roughness: 0.76,
    metalness: 0.35,
  });

  const spireMat = new THREE.MeshStandardMaterial({
    color: 0xc2c9d1,
    roughness: 0.28,
    metalness: 0.85,
  });

  const helipadMat = new THREE.MeshStandardMaterial({
    color: 0x3b4149,
    emissive: 0x4ade80,
    emissiveIntensity: 0.35,
    roughness: 0.7,
  });

  const warehouseMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: winTex.warehouseAlbedo,
    roughness: 0.76,
    metalness: 0.32,
  });

  const siloMat = new THREE.MeshStandardMaterial({
    color: 0xd0d4d8,
    roughness: 0.42,
    metalness: 0.58,
  });

  const containerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.72,
    metalness: 0.28,
  });

  const craneMat = new THREE.MeshStandardMaterial({
    color: 0xd4a135,
    roughness: 0.58,
    metalness: 0.45,
  });

  // Neutral architectural bridge materials (NEVER red — reserved solely for KSFO/LPPT in world.ts)
  const bridgeConcreteMat = new THREE.MeshStandardMaterial({
    color: 0x8e959d,
    roughness: 0.88,
    metalness: 0.06,
  });
  const bridgeSteelMat = new THREE.MeshStandardMaterial({
    color: 0xa8b0b9,
    roughness: 0.44,
    metalness: 0.68,
  });
  const bridgeDeckMat = new THREE.MeshStandardMaterial({
    color: 0x343a42,
    roughness: 0.86,
    metalness: 0.08,
  });
  const bridgeLampMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d4,
    emissive: 0xffd27a,
    emissiveIntensity: 0.35,
    roughness: 0.3,
  });

  const highwayMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: winTex.highwayAlbedo,
    emissive: 0xffffff,
    emissiveMap: winTex.highwayEmissive,
    emissiveIntensity: 0.05,
    roughness: 0.86,
    metalness: 0.06,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  // Animated traffic streak shader: warm-white headlights & crimson taillights in opposing lanes
  const trafficMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
    uniforms: {
      uTime: { value: 0 },
      uNightFactor: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uNightFactor;
      varying vec2 vUv;
      float hash(float n) { return fract(sin(n) * 43758.5453); }
      void main() {
        if (uNightFactor < 0.04) discard;
        // 2 lanes left (headlights), 2 lanes right (taillights)
        float isRight = step(0.5, vUv.x);
        float laneCoord = isRight > 0.5 ? (vUv.x - 0.54) / 0.38 : (vUv.x - 0.08) / 0.38;
        if (laneCoord < 0.0 || laneCoord > 1.0) discard;
        float laneId = floor(laneCoord * 2.0);
        float inLane = abs(fract(laneCoord * 2.0) - 0.5);
        float lateral = 1.0 - smoothstep(0.08, 0.26, inLane);

        float dir = isRight > 0.5 ? 1.0 : -1.0;
        float speed = 0.065 + hash(laneId * 13.7 + isRight * 3.1) * 0.04;
        float flow = fract(vUv.y * 1.0 - dir * uTime * speed + laneId * 0.37);
        float cell = floor(vUv.y * 18.0 - dir * uTime * speed * 18.0 + laneId * 7.1);
        float isCar = step(0.52, hash(cell + isRight * 41.0 + laneId * 19.0));
        float streak = smoothstep(0.0, 0.25, fract(vUv.y * 18.0 - dir * uTime * speed * 18.0)) *
                       (1.0 - smoothstep(0.25, 0.65, fract(vUv.y * 18.0 - dir * uTime * speed * 18.0)));
        float alpha = lateral * streak * isCar * uNightFactor * 0.85 * (0.65 + 0.35 * sin(flow * 6.283));
        vec3 col = isRight > 0.5 ? vec3(1.0, 0.14, 0.08) : vec3(1.0, 0.94, 0.78);
        gl_FragColor = vec4(col * 1.35, alpha);
      }
    `,
  });

  // Calm inland river/strait water shader: ripples, Fresnel sky reflection, sun glint & dark banks
  const waterMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.6, 0.35, -0.7).normalize() },
      uSunColor: { value: new THREE.Color(0xfff1d6) },
      uHorizonColor: { value: new THREE.Color(0x9ac8eb) },
      uZenithColor: { value: new THREE.Color(0x165aa6) },
      uFogDensity: { value: 0.0001 },
      uNightFactor: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec2 vUv;
      varying float vDist;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vDist = length(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uZenithColor;
      uniform float uFogDensity;
      uniform float uNightFactor;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      varying float vDist;

      void main() {
        float bankEdge = abs(vUv.x - 0.5) * 2.0;
        float fineFade = 1.0 - smoothstep(260.0, 2200.0, vDist);
        vec2 p = vWorldPos.xz;
        float rx = (sin(p.x * 0.16 + uTime * 0.8) + sin(p.y * 0.32 - uTime * 1.1) * 0.5) * 0.045 * (0.35 + 0.65 * fineFade);
        float rz = (cos(p.y * 0.18 - uTime * 0.65) + cos(p.x * 0.28 + uTime * 0.95) * 0.5) * 0.045 * (0.35 + 0.65 * fineFade);
        vec3 N = normalize(vec3(rx, 1.0, rz));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 sunD = normalize(uSunDir);

        float fresnel = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 4.2);
        vec3 R = reflect(-V, N);
        vec3 skyRefl = mix(uHorizonColor, uZenithColor, pow(max(R.y, 0.0), 0.65));

        vec3 midCol = mix(vec3(0.032, 0.16, 0.24), vec3(0.01, 0.035, 0.075), uNightFactor);
        vec3 bankCol = mix(vec3(0.04, 0.13, 0.15), vec3(0.01, 0.028, 0.055), uNightFactor);
        float shoreMask = smoothstep(0.55, 1.0, bankEdge);
        vec3 body = mix(midCol, bankCol, shoreMask * 0.75);

        vec3 col = mix(body, skyRefl * (1.0 - uNightFactor * 0.55), clamp(fresnel * 0.85, 0.08, 0.9));
        vec3 H = normalize(V + sunD);
        float glint = pow(max(dot(N, H), 0.0), 220.0) * 2.1 + pow(max(dot(N, H), 0.0), 28.0) * 0.14;
        col += uSunColor * glint * (1.0 - uNightFactor * 0.86);

        float fogAmt = 1.0 - exp(-pow(vDist * uFogDensity, 1.45));
        col = mix(col, uHorizonColor, clamp(fogAmt, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const quayMat = new THREE.MeshStandardMaterial({
    color: 0xa8a298,
    roughness: 0.9,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });

  // Shared Geometries
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const taperedGeo = createTaperedTowerGeometry();
  const gableRoofGeo = createGableRoofGeometry();
  const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 12);
  const diskGeo = new THREE.CylinderGeometry(1, 1, 0.4, 14);
  const hwGeo = new THREE.PlaneGeometry(1, 1);

  // 1. Waterfront Spline Ribbon (Rivers, Bays, Straits)
  const waterfrontGroup = new THREE.Group();
  if (layout.waterSpline.length >= 2) {
    waterfrontGroup.add(
      buildWaterRibbon(layout.waterSpline, bp.waterfront.widthM, riverY, waterMat, quayMat),
    );
  }
  if (layout.waterSplineSecondary && layout.waterSplineSecondary.length >= 2) {
    waterfrontGroup.add(
      buildWaterRibbon(
        layout.waterSplineSecondary,
        bp.waterfront.widthM * 0.72,
        riverY,
        waterMat,
        quayMat,
      ),
    );
  }
  group.add(waterfrontGroup);

  // 2. Green-belt Park Patch
  if (bp.park) {
    const px = layout.centerX + bp.park.relX;
    const pz = layout.centerZ + bp.park.relZ;
    const py = Math.max(rwyElev - 0.6, terrainHeightAt(px, pz));
    const parkMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(bp.park.widthM, bp.park.lengthM),
      new THREE.MeshStandardMaterial({
        color: 0x3b6e3f,
        roughness: 0.94,
        metalness: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    parkMesh.rotation.x = -Math.PI / 2;
    parkMesh.position.set(px, py + 0.34, pz);
    group.add(parkMesh);
  }

  // 3. Downtown Core (Tier 0 — Always Visible Massing, Split by Archetype)
  const dtGlass: CityBuildingInstance[] = [];
  const dtSetback: CityBuildingInstance[] = [];
  const dtTapered: CityBuildingInstance[] = [];
  for (const b of layout.downtown) {
    if (b.archetype === 'tower_tapered') dtTapered.push(b);
    else if (b.archetype === 'tower_setback') dtSetback.push(b);
    else dtGlass.push(b);
  }

  const dtGlassMesh = buildInstancedTier(dtGlass, boxGeo, downtownMat, winTex.colors, 3.0, 6.0);
  if (dtGlassMesh) group.add(dtGlassMesh);

  const dtSetbackBase = buildInstancedTier(dtSetback, boxGeo, downtownMat, winTex.colors, 3.0, 6.0);
  if (dtSetbackBase) group.add(dtSetbackBase);

  const dtTaperedMesh = buildInstancedTier(dtTapered, taperedGeo, downtownMat, winTex.colors, 3.0, 6.0);
  if (dtTaperedMesh) group.add(dtTaperedMesh);

  // Near-detail skyscraper accessories: setback upper crowns, podiums, penthouses, helipads, spires
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();

  const setbackCrowns: CityBuildingInstance[] = dtSetback.filter((b) => b.height > 44);
  if (setbackCrowns.length > 0) {
    const crownMesh = new THREE.InstancedMesh(boxGeo, downtownMat, setbackCrowns.length);
    setbackCrowns.forEach((b, idx) => {
      const gy = Math.max(rwyElev - 2, terrainHeightAt(b.x, b.z));
      const ch = b.height * 0.28;
      dummy.position.set(b.x, gy + b.height + ch * 0.48, b.z);
      dummy.rotation.set(0, b.yawRad, 0);
      dummy.scale.set(b.width * 0.64, ch, b.depth * 0.64);
      dummy.updateMatrix();
      crownMesh.setMatrixAt(idx, dummy.matrix);
      tmpColor.setHex(winTex.colors[b.paletteIdx % winTex.colors.length]);
      crownMesh.setColorAt(idx, tmpColor);
    });
    crownMesh.computeBoundingSphere();
    if (crownMesh.instanceColor) crownMesh.instanceColor.needsUpdate = true;
    group.add(crownMesh);
  }

  const podiumBuildings = layout.downtown.filter((b) => b.hasPodium);
  if (podiumBuildings.length > 0) {
    const podiumMesh = new THREE.InstancedMesh(boxGeo, podiumMat, podiumBuildings.length);
    podiumBuildings.forEach((b, idx) => {
      const gy = Math.max(rwyElev - 2, terrainHeightAt(b.x, b.z));
      const ph = Math.min(18, b.height * 0.22);
      dummy.position.set(b.x, gy + ph * 0.5 - 3.0, b.z);
      dummy.rotation.set(0, b.yawRad, 0);
      dummy.scale.set(b.width * 1.24, ph + 6.0, b.depth * 1.24);
      dummy.updateMatrix();
      podiumMesh.setMatrixAt(idx, dummy.matrix);
    });
    podiumMesh.computeBoundingSphere();
    nearDetailGroup.add(podiumMesh);
  }

  const pentBuildings = layout.downtown.filter((b) => b.roofType === 'penthouse');
  if (pentBuildings.length > 0) {
    const pentMesh = new THREE.InstancedMesh(boxGeo, mechMat, pentBuildings.length);
    pentBuildings.forEach((b, idx) => {
      const gy = Math.max(rwyElev - 2, terrainHeightAt(b.x, b.z));
      const topY = b.archetype === 'tower_setback' && b.height > 44 ? gy + b.height * 1.26 : gy + b.height;
      dummy.position.set(b.x, topY + 2.6, b.z);
      dummy.rotation.set(0, b.yawRad, 0);
      dummy.scale.set(b.width * 0.42, 5.2, b.depth * 0.42);
      dummy.updateMatrix();
      pentMesh.setMatrixAt(idx, dummy.matrix);
    });
    pentMesh.computeBoundingSphere();
    nearDetailGroup.add(pentMesh);
  }

  const heliBuildings = layout.downtown.filter((b) => b.roofType === 'helipad');
  if (heliBuildings.length > 0) {
    const heliMesh = new THREE.InstancedMesh(diskGeo, helipadMat, heliBuildings.length);
    heliBuildings.forEach((b, idx) => {
      const gy = Math.max(rwyElev - 2, terrainHeightAt(b.x, b.z));
      const topY = b.archetype === 'tower_setback' && b.height > 44 ? gy + b.height * 1.26 : gy + b.height;
      dummy.position.set(b.x, topY + 0.35, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(Math.min(b.width, b.depth) * 0.34, 1, Math.min(b.width, b.depth) * 0.34);
      dummy.updateMatrix();
      heliMesh.setMatrixAt(idx, dummy.matrix);
    });
    heliMesh.computeBoundingSphere();
    nearDetailGroup.add(heliMesh);
  }

  const spireBuildings = layout.downtown.filter((b) => b.roofType === 'spire');
  if (spireBuildings.length > 0) {
    const spireMesh = new THREE.InstancedMesh(cylGeo, spireMat, spireBuildings.length);
    spireBuildings.forEach((b, idx) => {
      const gy = Math.max(rwyElev - 2, terrainHeightAt(b.x, b.z));
      const topY = b.archetype === 'tower_setback' && b.height > 44 ? gy + b.height * 1.26 : gy + b.height;
      const sh = 18 + Math.min(34, b.height * 0.24);
      dummy.position.set(b.x, topY + sh * 0.5, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(0.65, sh, 0.65);
      dummy.updateMatrix();
      spireMesh.setMatrixAt(idx, dummy.matrix);
    });
    spireMesh.computeBoundingSphere();
    nearDetailGroup.add(spireMesh);
  }

  // 4. Mid-Rise Ring & Courtyard Blocks (Tier 1 — 18–25 km Fade)
  const midriseMesh = buildInstancedTier(layout.midrise, boxGeo, midriseMat, winTex.colors, 3.0, 6.0);
  if (midriseMesh) midDetailGroup.add(midriseMesh);

  const courtyardBlocks = layout.midrise.filter((b) => b.archetype === 'mid_courtyard');
  if (courtyardBlocks.length > 0) {
    const courtMat = new THREE.MeshStandardMaterial({
      color: 0x26292d,
      roughness: 0.96,
      metalness: 0.02,
    });
    const courtMesh = new THREE.InstancedMesh(boxGeo, courtMat, courtyardBlocks.length);
    courtyardBlocks.forEach((b, idx) => {
      const gy = Math.max(rwyElev - 2, terrainHeightAt(b.x, b.z));
      dummy.position.set(b.x, gy + b.height + 0.18, b.z);
      dummy.rotation.set(0, b.yawRad, 0);
      dummy.scale.set(b.width * 0.46, 0.45, b.depth * 0.46);
      dummy.updateMatrix();
      courtMesh.setMatrixAt(idx, dummy.matrix);
    });
    courtMesh.computeBoundingSphere();
    nearDetailGroup.add(courtMesh);
  }

  // Mid-rise pitched/terracotta roof caps for European/Mediterranean/Historic rings
  const pitchedMid = layout.midrise.filter((b) => b.roofType === 'terracotta' || b.roofType === 'pitched');
  if (pitchedMid.length > 0) {
    const midRoofMesh = new THREE.InstancedMesh(gableRoofGeo, roofSlateMat, pitchedMid.length);
    pitchedMid.forEach((b, idx) => {
      const gy = Math.max(rwyElev - 2, terrainHeightAt(b.x, b.z));
      dummy.position.set(b.x, gy + b.height + 0.05, b.z);
      dummy.rotation.set(0, b.yawRad, 0);
      dummy.scale.set(b.width, 4.2, b.depth);
      dummy.updateMatrix();
      midRoofMesh.setMatrixAt(idx, dummy.matrix);
      tmpColor.setHex(b.roofType === 'terracotta' ? 0xb45e3c : 0x4c535b);
      midRoofMesh.setColorAt(idx, tmpColor);
    });
    midRoofMesh.computeBoundingSphere();
    if (midRoofMesh.instanceColor) midRoofMesh.instanceColor.needsUpdate = true;
    midDetailGroup.add(midRoofMesh);
  }

  // 5. Suburban Sprawl Houses + Pitched Roofs (Tier 1)
  const suburbMesh = buildInstancedTier(layout.suburbs, boxGeo, suburbMat, winTex.colors, 2.5, 5.0);
  if (suburbMesh) midDetailGroup.add(suburbMesh);

  if (layout.suburbs.length > 0) {
    const subRoofMesh = new THREE.InstancedMesh(gableRoofGeo, roofSlateMat, layout.suburbs.length);
    const roofColors = isHistoricOrWarm
      ? [0xab5b3c, 0x994f35, 0x6f5546, 0x52565c]
      : [0x4c5259, 0x5c4b42, 0x3f464e, 0x6b564a];
    layout.suburbs.forEach((b, idx) => {
      const gy = Math.max(rwyElev - 2, terrainHeightAt(b.x, b.z));
      dummy.position.set(b.x, gy + b.height + 0.04, b.z);
      dummy.rotation.set(0, b.yawRad, 0);
      dummy.scale.set(b.width, 3.2 + (b.paletteIdx % 3) * 0.65, b.depth);
      dummy.updateMatrix();
      subRoofMesh.setMatrixAt(idx, dummy.matrix);
      tmpColor.setHex(roofColors[b.paletteIdx % roofColors.length]);
      subRoofMesh.setColorAt(idx, tmpColor);
    });
    subRoofMesh.computeBoundingSphere();
    if (subRoofMesh.instanceColor) subRoofMesh.instanceColor.needsUpdate = true;
    midDetailGroup.add(subRoofMesh);
  }

  // 6. Arterial Highways, Interchanges & Animated Traffic Streaks
  for (const seg of layout.highways) {
    if (seg.isBridge) continue;
    const dx = seg.x2 - seg.x1;
    const dz = seg.z2 - seg.z1;
    const len = Math.hypot(dx, dz);
    if (len < 10) continue;
    const mx = (seg.x1 + seg.x2) * 0.5;
    const mz = (seg.z1 + seg.z2) * 0.5;
    const my = Math.max(cityGroundY, terrainHeightAt(mx, mz)) + 0.62;
    const yaw = -Math.atan2(dx, dz);

    const road = new THREE.Mesh(hwGeo, highwayMat);
    road.scale.set(seg.width, len, 1);
    road.rotation.x = -Math.PI / 2;
    road.rotation.z = yaw;
    road.position.set(mx, my, mz);
    midDetailGroup.add(road);

    const trafficRibbon = new THREE.Mesh(hwGeo, trafficMat);
    trafficRibbon.scale.set(seg.width * 0.92, len, 1);
    trafficRibbon.rotation.x = -Math.PI / 2;
    trafficRibbon.rotation.z = yaw;
    trafficRibbon.position.set(mx, my + 0.16, mz);
    nearDetailGroup.add(trafficRibbon);
  }

  // Elevated interchange loop collars
  for (const ic of layout.interchanges) {
    const gy = Math.max(cityGroundY, terrainHeightAt(ic.x, ic.z)) + 0.72;
    const ring = new THREE.Mesh(new THREE.RingGeometry(ic.radius * 0.68, ic.radius, 24), bridgeDeckMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(ic.x, gy, ic.z);
    midDetailGroup.add(ring);
  }

  // 7. Real 3D Neutral Architectural Bridges (Concrete Piers + Steel-Grey Pylons/Cables/Arches)
  for (const br of layout.bridges) {
    const deckY = riverY + 11.5;
    const brBase = new THREE.Group();
    brBase.position.set(br.x, 0, br.z);
    brBase.rotation.y = br.yawRad;

    const deck = new THREE.Mesh(boxGeo, bridgeDeckMat);
    deck.scale.set(br.width, 2.1, br.length);
    deck.position.set(0, deckY, 0);
    brBase.add(deck);

    // Sunk concrete piers anchored deep into riverbed (-8m)
    const pierOffsets = [-br.length * 0.34, 0, br.length * 0.34];
    for (const pz of pierOffsets) {
      const pierH = deckY + 8.0;
      const pier = new THREE.Mesh(boxGeo, bridgeConcreteMat);
      pier.scale.set(br.width * 0.72, pierH, 4.2);
      pier.position.set(0, deckY - pierH * 0.5, pz);
      brBase.add(pier);
    }
    midDetailGroup.add(brBase);

    // Near-detail bridge superstructure (neutral steel-grey, NEVER red!)
    const brSuper = new THREE.Group();
    brSuper.position.set(br.x, 0, br.z);
    brSuper.rotation.y = br.yawRad;

    // Animated traffic streaks across bridge deck
    const brTraffic = new THREE.Mesh(hwGeo, trafficMat);
    brTraffic.scale.set(br.width * 0.88, br.length * 0.96, 1);
    brTraffic.rotation.x = -Math.PI / 2;
    brTraffic.position.set(0, deckY + 1.25, 0);
    brSuper.add(brTraffic);

    // Warm deck lamp strips along both railings
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(boxGeo, bridgeLampMat);
      rail.scale.set(0.55, 0.55, br.length * 0.95);
      rail.position.set(side * (br.width * 0.48), deckY + 1.8, 0);
      brSuper.add(rail);
    }

    if (br.style === 'arch') {
      const archH = Math.min(44, br.length * 0.24);
      for (const side of [-1, 1]) {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * br.width * 0.42, deckY + 1, -br.length * 0.42),
          new THREE.Vector3(side * br.width * 0.42, deckY + archH * 0.78, -br.length * 0.22),
          new THREE.Vector3(side * br.width * 0.42, deckY + archH, 0),
          new THREE.Vector3(side * br.width * 0.42, deckY + archH * 0.78, br.length * 0.22),
          new THREE.Vector3(side * br.width * 0.42, deckY + 1, br.length * 0.42),
        ]);
        brSuper.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.95, 6, false), bridgeSteelMat));
      }
    } else {
      const pylonH = Math.min(64, br.length * 0.34);
      const pylonZs = br.style === 'suspension' ? [-br.length * 0.24, br.length * 0.24] : [0];
      for (const pz of pylonZs) {
        for (const side of [-1, 1]) {
          const tower = new THREE.Mesh(boxGeo, bridgeSteelMat);
          tower.scale.set(2.4, pylonH, 2.8);
          tower.position.set(side * br.width * 0.44, deckY + pylonH * 0.5, pz);
          brSuper.add(tower);
        }
        const crossBeam = new THREE.Mesh(boxGeo, bridgeSteelMat);
        crossBeam.scale.set(br.width * 0.92, 2.2, 2.2);
        crossBeam.position.set(0, deckY + pylonH * 0.78, pz);
        brSuper.add(crossBeam);

        if (br.style === 'cable_stayed') {
          for (const dir of [-1, 1]) {
            for (const c of [0.22, 0.44]) {
              for (const side of [-1, 1]) {
                const start = new THREE.Vector3(side * br.width * 0.44, deckY + pylonH * 0.9, pz);
                const end = new THREE.Vector3(side * br.width * 0.44, deckY + 1.2, pz + dir * br.length * c);
                const cableLine = new THREE.Line(
                  new THREE.BufferGeometry().setFromPoints([start, end]),
                  new THREE.LineBasicMaterial({ color: 0xc2c9d1 }),
                );
                brSuper.add(cableLine);
              }
            }
          }
        }
      }
    }
    nearDetailGroup.add(brSuper);
  }

  // 8. Industrial & Port Zone (Warehouses, Silos, Shipping Containers, Dockside Gantry Cranes)
  const { warehouses, silos, containers, cranes } = layout.industrial;
  if (warehouses.length > 0) {
    const whMesh = new THREE.InstancedMesh(boxGeo, warehouseMat, warehouses.length);
    warehouses.forEach((w, idx) => {
      const gy = Math.max(rwyElev - 2, terrainHeightAt(w.x, w.z));
      dummy.position.set(w.x, gy + w.height * 0.5 - 4.0, w.z);
      dummy.rotation.set(0, w.yawRad, 0);
      dummy.scale.set(w.width, w.height + 8.0, w.depth);
      dummy.updateMatrix();
      whMesh.setMatrixAt(idx, dummy.matrix);
    });
    whMesh.computeBoundingSphere();
    nearDetailGroup.add(whMesh);
  }

  if (silos.length > 0) {
    const siloMesh = new THREE.InstancedMesh(cylGeo, siloMat, silos.length);
    silos.forEach((s, idx) => {
      const gy = Math.max(rwyElev - 2, terrainHeightAt(s.x, s.z));
      dummy.position.set(s.x, gy + s.height * 0.5 - 4.0, s.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(s.radius, s.height + 8.0, s.radius);
      dummy.updateMatrix();
      siloMesh.setMatrixAt(idx, dummy.matrix);
    });
    siloMesh.computeBoundingSphere();
    nearDetailGroup.add(siloMesh);
  }

  if (containers.length > 0) {
    const containerColors = [0xb4533c, 0x2c4a6e, 0x2b7a78, 0xd97724];
    const totalBoxes = containers.reduce((sum, c) => sum + c.layers, 0);
    const contMesh = new THREE.InstancedMesh(boxGeo, containerMat, totalBoxes);
    let ptr = 0;
    for (const c of containers) {
      const gy = Math.max(rwyElev - 1.5, terrainHeightAt(c.x, c.z));
      tmpColor.setHex(containerColors[c.colorIdx % containerColors.length]);
      for (let l = 0; l < c.layers; l++) {
        dummy.position.set(c.x, gy + 1.4 + l * 2.8, c.z);
        dummy.rotation.set(0, c.yawRad, 0);
        dummy.scale.set(12.2, 2.75, 2.6);
        dummy.updateMatrix();
        contMesh.setMatrixAt(ptr, dummy.matrix);
        contMesh.setColorAt(ptr, tmpColor);
        ptr++;
      }
    }
    contMesh.computeBoundingSphere();
    if (contMesh.instanceColor) contMesh.instanceColor.needsUpdate = true;
    nearDetailGroup.add(contMesh);
  }

  for (const cr of cranes) {
    const gy = Math.max(riverY + 1.2, terrainHeightAt(cr.x, cr.z));
    const cg = new THREE.Group();
    cg.position.set(cr.x, gy, cr.z);
    cg.rotation.y = cr.yawRad;
    for (const ox of [-5, 5]) {
      for (const oz of [-5, 5]) {
        const leg = new THREE.Mesh(boxGeo, craneMat);
        leg.scale.set(1.3, 34, 1.3);
        leg.position.set(ox, 15, oz);
        cg.add(leg);
      }
    }
    const boom = new THREE.Mesh(boxGeo, craneMat);
    boom.scale.set(2.4, 2.2, 46);
    boom.position.set(0, 30, 12);
    cg.add(boom);
    nearDetailGroup.add(cg);
  }

  // 9. Marina Boats
  if (layout.boats.length > 0) {
    const hullMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.4, metalness: 0.1 });
    const cabinMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 });
    const hullMesh = new THREE.InstancedMesh(boxGeo, hullMat, layout.boats.length);
    const cabMesh = new THREE.InstancedMesh(boxGeo, cabinMat, layout.boats.length);
    layout.boats.forEach((bt, idx) => {
      dummy.position.set(bt.x, riverY + 0.65, bt.z);
      dummy.rotation.set(0, bt.yawRad, 0);
      dummy.scale.set(bt.length * 0.28, 1.35, bt.length);
      dummy.updateMatrix();
      hullMesh.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(bt.x, riverY + 1.8, bt.z);
      dummy.scale.set(bt.length * 0.19, 1.1, bt.length * 0.42);
      dummy.updateMatrix();
      cabMesh.setMatrixAt(idx, dummy.matrix);
    });
    hullMesh.computeBoundingSphere();
    cabMesh.computeBoundingSphere();
    nearDetailGroup.add(hullMesh, cabMesh);
  }

  // 10. Suburban & Park Street Trees (compact realistic scale)
  if (layout.suburbTrees.length > 0) {
    const treeTrunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 4.2, 5, 1, true);
    const treeCrownGeo = new THREE.IcosahedronGeometry(3.4, 1);
    const treeTrunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3b2e, roughness: 0.96 });
    const treeCrownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.01 });
    const trunks = new THREE.InstancedMesh(treeTrunkGeo, treeTrunkMat, layout.suburbTrees.length);
    const crowns = new THREE.InstancedMesh(treeCrownGeo, treeCrownMat, layout.suburbTrees.length);
    layout.suburbTrees.forEach((tr, idx) => {
      const gy = Math.max(rwyElev - 1.5, terrainHeightAt(tr.x, tr.z));
      const s = tr.scale;
      dummy.position.set(tr.x, gy + 1.6 * s, tr.z);
      dummy.rotation.set(0, tr.tint * Math.PI * 2, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      trunks.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(tr.x, gy + 5.8 * s, tr.z);
      dummy.scale.set(s * 0.95, s * 1.05, s * 0.95);
      dummy.updateMatrix();
      crowns.setMatrixAt(idx, dummy.matrix);
      tmpColor.setHSL(0.30 + (tr.tint - 0.5) * 0.05, 0.42, 0.20 + tr.tint * 0.11);
      crowns.setColorAt(idx, tmpColor);
    });
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    nearDetailGroup.add(trunks, crowns);
  }

  // 11. Aviation Obstacle Beacons on Supertall Towers
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xff2222,
    emissive: 0xff2222,
    emissiveIntensity: 3.2,
    roughness: 0.2,
  });
  if (layout.beacons.length > 0) {
    const bGeo = new THREE.SphereGeometry(2.1, 6, 6);
    const beaconsMesh = new THREE.InstancedMesh(bGeo, beaconMat, layout.beacons.length);
    layout.beacons.forEach((b, idx) => {
      const gy = Math.max(rwyElev - 2, terrainHeightAt(b.x, b.z));
      dummy.position.set(b.x, gy + b.yOffset + 2.2, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      beaconsMesh.setMatrixAt(idx, dummy.matrix);
    });
    beaconsMesh.computeBoundingSphere();
    midDetailGroup.add(beaconsMesh);
  }

  group.add(midDetailGroup);
  group.add(nearDetailGroup);

  // 12. Low-Altitude Metro Basin Smog / Warm Dust Haze Layer (Tokyo, Delhi, LA, Cairo, etc.)
  let smogMat: THREE.ShaderMaterial | null = null;
  if (layout.metroSmogLevel > 0.2) {
    const smogGeo = new THREE.PlaneGeometry(5400, 5400, 1, 1);
    smogGeo.rotateX(-Math.PI / 2);
    smogMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uStrength: { value: layout.metroSmogLevel },
        uSunColor: { value: new THREE.Color(0xfff1d6) },
        uHorizonColor: { value: new THREE.Color(0x9ac8eb) },
        uNightFactor: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uStrength;
        uniform vec3 uSunColor;
        uniform vec3 uHorizonColor;
        uniform float uNightFactor;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv - 0.5;
          float rad = length(p) * 2.0;
          float edge = 1.0 - smoothstep(0.32, 1.0, rad);
          float alpha = edge * uStrength * (0.20 * (1.0 - uNightFactor * 0.62));
          vec3 col = mix(uHorizonColor, mix(vec3(0.84, 0.72, 0.56), uSunColor, 0.45), 0.68);
          col = mix(col, vec3(0.18, 0.14, 0.12), uNightFactor * 0.72);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const smogMesh = new THREE.Mesh(smogGeo, smogMat);
    smogMesh.position.set(layout.centerX, cityGroundY + 125, layout.centerZ);
    group.add(smogMesh);
  }

  // 13. Composite Silhouette-Accurate Hero Landmarks
  const landmarkGroup = new THREE.Group();
  const landmarkBeacons: THREE.Mesh[] = [];
  const landmarkGlowMats: THREE.MeshStandardMaterial[] = [];

  for (const spec of bp.landmarks) {
    const lx = layout.centerX + spec.relX;
    const lz = layout.centerZ + spec.relZ;
    const isBridge = spec.kind === 'bosphorus_bridge' || spec.kind === 'cable_bridge';
    const ly = isBridge ? riverY - 0.15 : Math.max(rwyElev - 1.0, terrainHeightAt(lx, lz)) - 0.8;

    const built = buildLandmark(spec);
    built.group.position.set(lx, ly, lz);
    landmarkGroup.add(built.group);
    landmarkBeacons.push(...built.beaconTips);
    landmarkGlowMats.push(...built.glowMats);
  }
  group.add(landmarkGroup);

  const _defaultSun = new THREE.Vector3(-0.6, 0.35, -0.7).normalize();
  const _defaultSunCol = new THREE.Color(0xfff1d6);
  const _defaultHorCol = new THREE.Color(0x9ac8eb);
  const _defaultZenCol = new THREE.Color(0x165aa6);

  const updateCity = (
    elapsedSec: number,
    nightFactor: number,
    aircraftX: number,
    aircraftZ: number,
    sunDir?: THREE.Vector3,
    sunColor?: THREE.Color,
    horizonColor?: THREE.Color,
    zenithColor?: THREE.Color,
    fogDensity?: number,
  ) => {
    const dist = Math.hypot(aircraftX - layout.centerX, aircraftZ - layout.centerZ);

    // Tier 1 (18–25 km): midrise, suburbs, highways, bridge decks/piers
    const tMid = Math.max(0, Math.min(1, (dist - LOD_MID_FADE_START_M) / (LOD_MID_DIST_M - LOD_MID_FADE_START_M)));
    const midFade = 1 - tMid * tMid * (3 - 2 * tMid);
    midDetailGroup.visible = midFade > 0.01;
    if (midDetailGroup.visible) {
      midDetailGroup.position.y = -(1 - midFade) * 48;
    }

    // Tier 0 (0–10.5 km): podiums, penthouses, spires, cranes, containers, boats, trees, traffic streaks
    const tNear = Math.max(0, Math.min(1, (dist - LOD_NEAR_FADE_START_M) / (LOD_NEAR_DIST_M - LOD_NEAR_FADE_START_M)));
    const nearFade = 1 - tNear * tNear * (3 - 2 * tNear);
    nearDetailGroup.visible = nearFade > 0.01;
    if (nearDetailGroup.visible) {
      nearDetailGroup.position.y = -(1 - nearFade) * 26;
    }

    // Day-to-night emissive ramp
    downtownMat.emissiveIntensity = 0.04 + nightFactor * 1.48;
    midriseMat.emissiveIntensity = 0.02 + nightFactor * 1.08;
    highwayMat.emissiveIntensity = 0.03 + nightFactor * 1.65;
    bridgeLampMat.emissiveIntensity = 0.25 + nightFactor * 2.2;
    helipadMat.emissiveIntensity = 0.2 + nightFactor * 1.8;

    trafficMat.uniforms.uTime.value = elapsedSec;
    trafficMat.uniforms.uNightFactor.value = nightFactor;

    waterMat.uniforms.uTime.value = elapsedSec;
    waterMat.uniforms.uSunDir.value.copy(sunDir ?? _defaultSun);
    waterMat.uniforms.uSunColor.value.copy(sunColor ?? _defaultSunCol);
    waterMat.uniforms.uHorizonColor.value.copy(horizonColor ?? _defaultHorCol);
    waterMat.uniforms.uZenithColor.value.copy(zenithColor ?? _defaultZenCol);
    waterMat.uniforms.uNightFactor.value = nightFactor;
    if (fogDensity !== undefined) waterMat.uniforms.uFogDensity.value = fogDensity;

    if (smogMat) {
      smogMat.uniforms.uSunColor.value.copy(sunColor ?? _defaultSunCol);
      smogMat.uniforms.uHorizonColor.value.copy(horizonColor ?? _defaultHorCol);
      smogMat.uniforms.uNightFactor.value = nightFactor;
    }

    for (const gm of landmarkGlowMats) {
      gm.emissiveIntensity = 0.14 + nightFactor * 1.25;
    }

    // Blinking red aviation obstacle beacons
    const pulse = Math.pow(Math.max(0, Math.sin(elapsedSec * 2.8)), 8);
    beaconMat.emissiveIntensity = 1.1 + pulse * (4.2 + nightFactor * 3.0);
    for (let i = 0; i < landmarkBeacons.length; i++) {
      const m = landmarkBeacons[i].material as THREE.MeshStandardMaterial;
      const p = Math.pow(Math.max(0, Math.sin(elapsedSec * 2.6 + i * 1.3)), 8);
      m.emissiveIntensity = 1.2 + p * (4.6 + nightFactor * 3.2);
    }
  };

  const dispose = () => {
    const seenGeo = new Set<THREE.BufferGeometry>();
    const seenMat = new Set<THREE.Material>();
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Line).isLine) {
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
    winTex.dispose();
  };

  return { group, updateCity, dispose };
}
