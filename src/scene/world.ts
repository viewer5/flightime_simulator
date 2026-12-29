import * as THREE from 'three';
import type { AirportRecord } from '../sim/airportsMath';
import {
  OUTER_WORLD_SIZE,
  WORLD_SIZE,
  getActiveRunwayElevation,
  getActiveTerrainConfig,
  getParallelRunwayOffsets,
  getTerrainSource,
  terrainHeightAt,
  terrainSlopeAt,
} from '../sim/terrainMath';
import { createTerrainMaterial } from './shaders';
import {
  createRunwayAlbedoTexture,
  createThresholdDecalTexture,
  type TextureBundle,
} from './textures';

import { getCityBlueprintForAirport, type CityBlueprint } from '../data/cities50';
import { ISRAEL_HERO_BLUEPRINTS } from '../data/israelCities';
import { getForestForAirport, type ForestBlueprint } from '../data/forests100';
import { buildCity, type CityObjects } from './cityBuilder';
import { buildForest, type ForestObjects } from './forestBuilder';
import { RegionalStreamer } from './regionalStreamer';
import { buildRuralCivilization, type RuralCivilizationObjects } from './ruralCivilization';

export interface WorldObjects {
  group: THREE.Group;
  updateWorld: (
    elapsedSec: number,
    nightFactor: number,
    aircraftX: number,
    aircraftY: number,
    aircraftZ: number,
    sunDir?: THREE.Vector3,
    sunColor?: THREE.Color,
    horizonColor?: THREE.Color,
    aircraftLat?: number,
    aircraftLon?: number,
    zenithColor?: THREE.Color,
    fogDensity?: number,
    cloudDensity?: number,
  ) => void;
  setSeason: (season: number) => void;
  setForestDensity: (density: number) => void;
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

/** Regional architectural tint palette for distant city skylines */
function skylinePalette(airport: AirportRecord): number[] {
  if (airport.region === 'Middle East' || airport.biome === 'desert') {
    return [0xd8ccb8, 0xc4b092, 0x9bb2c4, 0xe8dfd0, 0x6f8ea6];
  }
  if (airport.region === 'Asia-Pacific') {
    return [0x8ea6be, 0x667f98, 0xb8c6d4, 0x4b6278, 0x9db4c8];
  }
  if (airport.region === 'Europe') {
    return [0xbeb8ad, 0xa89f92, 0x8e99a6, 0xcbc2b4, 0x7b8896];
  }
  if (airport.region === 'Latin America' || airport.biome === 'tropical') {
    return [0xd2c4b0, 0xb8a898, 0x8da4b8, 0xdad0c2, 0x788e9c];
  }
  return [0x8f9dad, 0x708090, 0xb2bec9, 0x5c6d7e, 0xa2adb8];
}

export function buildWorld(
  textures: TextureBundle,
  airport: AirportRecord,
  initialSeason = 0.33,
  forestOverride?: ForestBlueprint | null,
  cityOverride?: CityBlueprint | null,
  initialForestDensity = 1.0,
): WorldObjects {
  const group = new THREE.Group();
  const isOverflight = airport.icao.startsWith('OVF_');
  const airportInfraGroup = new THREE.Group();
  airportInfraGroup.visible = !isOverflight;
  group.add(airportInfraGroup);
  const cfg = getActiveTerrainConfig();
  const rand = mulberry32(cfg.citySeed || 777);
  const ownedTextures: THREE.Texture[] = [];
  const forestBp =
    forestOverride !== undefined ? forestOverride : getForestForAirport(airport.icao);

  const halfL = cfg.runwayHalfL;
  const rwyLen = cfg.runwayLengthM;
  const rwyElev = getActiveRunwayElevation();
  const isDem = getTerrainSource() === 'dem';
  const rwyWidth = cfg.runwayCount >= 2 || rwyLen >= 1800 ? 58 : 48;
  const rwyHalfW = rwyWidth * 0.5;
  const rwyOffsets = getParallelRunwayOffsets(cfg.runwayCount);

  // 1. Dual-Resolution Terrain Patch (256×256 10.4km crisp inner + 40km outer vista skirt)
  const innerSegs = 256;
  const innerGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, innerSegs, innerSegs);
  innerGeo.rotateX(-Math.PI / 2);
  const inPos = innerGeo.attributes.position;
  for (let i = 0; i < inPos.count; i++) {
    inPos.setY(i, terrainHeightAt(inPos.getX(i), inPos.getZ(i)));
  }
  innerGeo.computeVertexNormals();

  // Resolve hero city footprint ahead of terrain shader creation for seamless 12-25 km urban carpet blending
  const israelHero =
    ISRAEL_HERO_BLUEPRINTS.find((b) => b.bindToAirport !== false && b.nearestIcao === airport.icao) ?? null;
  const cityBp = cityOverride !== undefined && cityOverride !== null
    ? cityOverride
    : getCityBlueprintForAirport(airport.icao) ?? israelHero;
  let cityExcludeX = 0;
  let cityExcludeZ = 0;
  let cityExcludeR = 0;
  if (cityBp) {
    cityExcludeX = cityBp.offsetFromRunwayKm.x * 1000;
    cityExcludeZ = cityBp.offsetFromRunwayKm.z * 1000;
    cityExcludeR = 920;
  }

  const bounds = {
    minX: cfg.runwayCount >= 2 ? -240 : -75,
    maxX: cfg.runwayCount >= 3 ? 465 : 225,
    minZ: -halfL - 95,
    maxZ: halfL + 95,
  };
  const terrainMat = createTerrainMaterial(
    cfg.biome,
    bounds,
    forestBp
      ? {
          canopyColorHex: forestBp.treePalette[0],
          understoryColorHex: forestBp.treePalette[2],
          canopyDensity: forestBp.canopyDensity,
          isBroadleaf:
            forestBp.biomeType === 'temperate_broadleaf' ||
            forestBp.biomeType === 'montane_cloud_forest',
          isSnowCapable:
            forestBp.biomeType === 'boreal_taiga' ||
            forestBp.biomeType === 'temperate_conifer' ||
            forestBp.biomeType === 'temperate_broadleaf',
          isWarmForest:
            forestBp.biomeType === 'tropical_rainforest' ||
            forestBp.biomeType === 'mangrove_swamp' ||
            forestBp.biomeType === 'dry_woodland' ||
            forestBp.biomeType === 'montane_cloud_forest',
          season: initialSeason,
        }
      : undefined,
    {
      baseElevationM: rwyElev,
      latitudeDeg: airport.lat,
      isDem,
      regionalTheme: cfg.regionalTheme,
      cityCenterX: cityBp ? cityExcludeX : cfg.biome === 'desert' && cfg.hasOcean ? 1150 : 1280,
      cityCenterZ: cityBp ? cityExcludeZ : -260,
      cityRadiusM: cityBp ? 1350 : cfg.biome === 'urban' ? 1100 : 620,
    },
  );
  const innerTerrain = new THREE.Mesh(innerGeo, terrainMat);
  innerTerrain.receiveShadow = true;
  group.add(innerTerrain);

  // Outer 40 km x 40 km horizon skirt (depressed slightly inside inner patch bounds to avoid z-fighting)
  const outerSegs = 80;
  const outerGeo = new THREE.PlaneGeometry(OUTER_WORLD_SIZE, OUTER_WORLD_SIZE, outerSegs, outerSegs);
  outerGeo.rotateX(-Math.PI / 2);
  const outPos = outerGeo.attributes.position;
  const innerEdge = WORLD_SIZE * 0.49;
  for (let i = 0; i < outPos.count; i++) {
    const x = outPos.getX(i);
    const z = outPos.getZ(i);
    const inside = Math.abs(x) < innerEdge && Math.abs(z) < innerEdge;
    outPos.setY(i, terrainHeightAt(x, z) - (inside ? 12.0 : 0.4));
  }
  outerGeo.computeVertexNormals();
  const outerTerrain = new THREE.Mesh(outerGeo, terrainMat);
  group.add(outerTerrain);

  // 2. Dynamic Parallel Asphalt Runways with Authentic Threshold Numbers (e.g. 16L / 16R / 16C)
  const suffixes =
    cfg.runwayCount === 1 ? [''] : cfg.runwayCount === 2 ? ['L', 'R'] : ['C', 'L', 'R'];

  rwyOffsets.forEach((ox, idx) => {
    const tex = createRunwayAlbedoTexture(
      textures.anisotropy,
      airport.primaryRunwayHeading,
      suffixes[idx] ?? '',
    );
    ownedTextures.push(tex);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex,
      roughnessMap: textures.runwayRoughness,
      bumpMap: textures.runwayBump,
      bumpScale: 0.08,
      roughness: 0.88,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(rwyWidth, rwyLen, 1, 1), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(ox, rwyElev + 0.09, 0);
    mesh.receiveShadow = true;
    airportInfraGroup.add(mesh);

    // Crisp near-1:1 threshold decal overlays (piano keys + numbers + aiming blocks)
    const oppSuffix = suffixes[idx] === 'L' ? 'R' : suffixes[idx] === 'R' ? 'L' : (suffixes[idx] ?? '');
    const southDecalTex = createThresholdDecalTexture(
      textures.anisotropy,
      airport.primaryRunwayHeading,
      suffixes[idx] ?? '',
    );
    const northDecalTex = createThresholdDecalTexture(
      textures.anisotropy,
      (airport.primaryRunwayHeading + 180) % 360,
      oppSuffix,
    );
    ownedTextures.push(southDecalTex, northDecalTex);

    const decalLen = 195;
    const southDecal = new THREE.Mesh(
      new THREE.PlaneGeometry(rwyWidth * 0.9, decalLen),
      new THREE.MeshBasicMaterial({
        map: southDecalTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    southDecal.rotation.x = -Math.PI / 2;
    southDecal.position.set(ox, rwyElev + 0.12, halfL - decalLen * 0.5 - 6);
    airportInfraGroup.add(southDecal);

    const northDecal = new THREE.Mesh(
      new THREE.PlaneGeometry(rwyWidth * 0.9, decalLen),
      new THREE.MeshBasicMaterial({
        map: northDecalTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    northDecal.rotation.x = -Math.PI / 2;
    northDecal.rotation.z = Math.PI;
    northDecal.position.set(ox, rwyElev + 0.12, -halfL + decalLen * 0.5 + 6);
    airportInfraGroup.add(northDecal);
  });

  // Concrete Apron & Parallel Taxiways
  const apronMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.apronMap,
    bumpMap: textures.apronBump,
    bumpScale: 0.05,
    roughness: 0.86,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  // Grounded skirted plinths prevent floating apron/taxiway edges on uneven slopes
  const apronH = 1.6;
  const apron = new THREE.Mesh(new THREE.BoxGeometry(118, apronH, Math.min(820, rwyLen * 0.56)), apronMat);
  apron.position.set(145, rwyElev + 0.06 - apronH * 0.5, 20);
  apron.receiveShadow = true;
  airportInfraGroup.add(apron);

  const taxiway = new THREE.Mesh(new THREE.BoxGeometry(20, apronH, rwyLen - 60), apronMat);
  taxiway.position.set(68, rwyElev + 0.07 - apronH * 0.5, 0);
  taxiway.receiveShadow = true;
  airportInfraGroup.add(taxiway);

  const stubCount = Math.max(3, Math.round(rwyLen / 460));
  for (let i = 0; i < stubCount; i++) {
    const cz = -halfL + 180 + (i / Math.max(1, stubCount - 1)) * (rwyLen - 360);
    const stub = new THREE.Mesh(new THREE.BoxGeometry(42, apronH, 18), apronMat);
    stub.position.set(46, rwyElev + 0.075 - apronH * 0.5, cz);
    stub.receiveShadow = true;
    airportInfraGroup.add(stub);
  }

  const yellowLineMat = new THREE.MeshBasicMaterial({
    color: 0xe6b422,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const taxiLine = new THREE.Mesh(new THREE.PlaneGeometry(0.5, rwyLen - 120), yellowLineMat);
  taxiLine.rotation.x = -Math.PI / 2;
  taxiLine.position.set(68, rwyElev + 0.1, 0);
  airportInfraGroup.add(taxiLine);

  // 3. Instanced Runway Edge Lights, Threshold Bars, Sequenced Approach Lights & Dynamic 4-Light PAPI
  const edgeBulbGeo = new THREE.SphereGeometry(0.35, 8, 8);
  const whiteLightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e2,
    emissive: 0xffe4a8,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const greenLightMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 2.6,
    roughness: 0.2,
  });
  const redLightMat = new THREE.MeshStandardMaterial({
    color: 0xff4444,
    emissive: 0xff2222,
    emissiveIntensity: 2.6,
    roughness: 0.2,
  });
  const postMat = new THREE.MeshStandardMaterial({ color: 0x2c343d, roughness: 0.7, metalness: 0.5 });

  const edgeCoords: [number, number][] = [];
  for (const ox of rwyOffsets) {
    for (let z = -halfL + 35; z <= halfL - 35; z += 64) {
      edgeCoords.push([ox - rwyHalfW - 2.6, z]);
      edgeCoords.push([ox + rwyHalfW + 2.6, z]);
    }
  }
  const edgeBulbs = new THREE.InstancedMesh(edgeBulbGeo, whiteLightMat, edgeCoords.length);
  const edgePosts = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.1, 0.12, 0.75, 6),
    postMat,
    edgeCoords.length,
  );
  const dummy = new THREE.Object3D();
  edgeCoords.forEach(([ex, ez], idx) => {
    dummy.position.set(ex, rwyElev + 0.78, ez);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    edgeBulbs.setMatrixAt(idx, dummy.matrix);
    dummy.position.set(ex, rwyElev + 0.38, ez);
    dummy.updateMatrix();
    edgePosts.setMatrixAt(idx, dummy.matrix);
  });
  edgeBulbs.computeBoundingSphere();
  edgePosts.computeBoundingSphere();
  airportInfraGroup.add(edgeBulbs, edgePosts);

  // Primary runway threshold green/red bars
  for (let tx = -rwyHalfW + 4; tx <= rwyHalfW - 4; tx += 8) {
    const gBulb = new THREE.Mesh(edgeBulbGeo, greenLightMat);
    gBulb.position.set(tx, rwyElev + 0.55, halfL + 2);
    airportInfraGroup.add(gBulb);
    const rBulb = new THREE.Mesh(edgeBulbGeo, redLightMat);
    rBulb.position.set(tx, rwyElev + 0.55, -halfL - 2);
    airportInfraGroup.add(rBulb);
  }

  // Sequenced Approach "Rabbit" Lights leading straight onto primary runway
  const approachLights: THREE.Mesh[] = [];
  for (let i = 1; i <= 12; i++) {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff0cc,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 8), mat);
    bulb.position.set(0, rwyElev + 0.85 - i * 0.42, halfL + i * 54);
    const gy = terrainHeightAt(0, bulb.position.z);
    if (bulb.position.y > gy) {
      const h = bulb.position.y - Math.max(0, gy);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, h, 6), postMat);
      pole.position.set(0, bulb.position.y - h / 2, bulb.position.z);
      airportInfraGroup.add(pole);
    }
    airportInfraGroup.add(bulb);
    approachLights.push(bulb);
  }

  // Dynamic 4-Light PAPI glideslope indicator left of primary runway aiming point
  const papiMats: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < 4; i++) {
    const pm = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: i < 2 ? 0xff2222 : 0xfff7e6,
      emissiveIntensity: 3.4,
      roughness: 0.2,
    });
    papiMats.push(pm);
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 0.85), postMat);
    box.position.set(-rwyHalfW - 10 - i * 4.0, rwyElev + 0.44, halfL - 230);
    airportInfraGroup.add(box);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 10), pm);
    lens.position.set(box.position.x, rwyElev + 0.56, box.position.z + 0.44);
    airportInfraGroup.add(lens);
  }

  // 4. Modular Terminal Concourses, Jet Bridges, Hangars & Control Tower
  const hangarWallMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.hangarMap,
    bumpMap: textures.hangarBump,
    bumpScale: 0.06,
    roughness: 0.48,
    metalness: 0.52,
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x3b4654, roughness: 0.62, metalness: 0.42 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x365978,
    emissive: 0x8dbce0,
    emissiveIntensity: 0.14,
    roughness: 0.14,
    metalness: 0.68,
  });
  const hangarGlowMat = new THREE.MeshStandardMaterial({
    color: 0x262119,
    emissive: 0xf4a84b,
    emissiveIntensity: 0.55,
    roughness: 0.9,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: cfg.biome === 'desert' ? 0xd9cbb4 : 0xc8cdd3,
    roughness: 0.88,
    metalness: 0.04,
  });

  // Main glass terminal concourse along the east apron (sunk 2.6m foundation skirt)
  const gateCount = cfg.runwayCount >= 2 ? 7 : 4;
  const concourseLen = gateCount * 38;
  const concourseBody = new THREE.Mesh(new THREE.BoxGeometry(28, 15.6, concourseLen), concreteMat);
  concourseBody.position.set(172, rwyElev + 5.2, -180);
  concourseBody.castShadow = true;
  concourseBody.receiveShadow = true;
  airportInfraGroup.add(concourseBody);

  const concourseGlass = new THREE.Mesh(new THREE.BoxGeometry(28.6, 7.2, concourseLen - 6), glassMat);
  concourseGlass.position.set(172, rwyElev + 7.2, -180);
  airportInfraGroup.add(concourseGlass);

  const concourseRoof = new THREE.Mesh(new THREE.BoxGeometry(34, 1.4, concourseLen + 10), roofMat);
  concourseRoof.position.set(172, rwyElev + 13.7, -180);
  concourseRoof.castShadow = true;
  airportInfraGroup.add(concourseRoof);

  // Instanced Jet Bridges extending onto the parking apron
  const bridgeGeo = new THREE.BoxGeometry(18, 3.6, 4.2);
  const jetBridges = new THREE.InstancedMesh(bridgeGeo, concreteMat, gateCount);
  for (let i = 0; i < gateCount; i++) {
    const gz = -180 - concourseLen * 0.42 + (i / Math.max(1, gateCount - 1)) * (concourseLen * 0.84);
    dummy.position.set(150, rwyElev + 4.8, gz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    jetBridges.setMatrixAt(i, dummy.matrix);
  }
  jetBridges.computeBoundingSphere();
  airportInfraGroup.add(jetBridges);

  // Maintenance Hangars (with deep grounded foundation skirts)
  const addHangar = (x: number, z: number, width: number, depth: number, height: number) => {
    const hg = new THREE.Group();
    hg.position.set(x, rwyElev, z);
    const body = new THREE.Mesh(new THREE.BoxGeometry(depth, height + 2.4, width), hangarWallMat);
    body.position.y = height * 0.5 - 1.2;
    body.castShadow = true;
    body.receiveShadow = true;
    hg.add(body);
    const archGeo = new THREE.CylinderGeometry(width * 0.52, width * 0.52, depth + 1.2, 16, 1, false, 0, Math.PI);
    archGeo.rotateZ(Math.PI / 2);
    archGeo.scale(1, 0.28, 1);
    const roof = new THREE.Mesh(archGeo, roofMat);
    roof.position.y = height;
    hg.add(roof);
    const bay = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.78, height * 0.76), hangarGlowMat);
    bay.rotation.y = -Math.PI / 2;
    bay.position.set(-depth / 2 - 0.08, height * 0.4, 0);
    hg.add(bay);
    airportInfraGroup.add(hg);
  };
  addHangar(166, 125, 44, 30, 12.5);
  addHangar(166, 210, 52, 34, 14.5);

  // Control Tower + Rotating Radar Dish (sunk 2.6m foundation plinth)
  const tower = new THREE.Group();
  tower.position.set(148, rwyElev, 35);
  const base = new THREE.Mesh(new THREE.BoxGeometry(20, 9.1, 22), concreteMat);
  base.position.y = 1.95;
  base.castShadow = true;
  tower.add(base);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(4.0, 5.4, 34, 12), concreteMat);
  shaft.position.y = 23.5;
  shaft.castShadow = true;
  tower.add(shaft);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(7.6, 4.6, 3.2, 12), roofMat);
  collar.position.y = 41.5;
  tower.add(collar);
  const cabMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.towerWindowMap,
    emissive: 0xffd08a,
    emissiveMap: textures.towerWindowEmissive,
    emissiveIntensity: 0.75,
    roughness: 0.14,
    metalness: 0.45,
  });
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 6.8, 5.8, 12), cabMat);
  cab.position.y = 46.0;
  tower.add(cab);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(8.8, 8.2, 1.4, 12), roofMat);
  cap.position.y = 49.5;
  tower.add(cap);

  const radarPivot = new THREE.Group();
  radarPivot.position.set(0, 52.6, 0);
  const radarMast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 3.2, 8), postMat);
  radarMast.position.y = -1.2;
  radarPivot.add(radarMast);
  const dish = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 1.4, 0.45),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.65, roughness: 0.3 }),
  );
  dish.position.y = 0.6;
  radarPivot.add(dish);
  tower.add(radarPivot);

  const towerBeaconMat = new THREE.MeshStandardMaterial({
    color: 0xff2222,
    emissive: 0xff2222,
    emissiveIntensity: 3.0,
    roughness: 0.2,
  });
  const towerBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 10), towerBeaconMat);
  towerBeacon.position.set(6.8, 52.5, 0);
  tower.add(towerBeacon);
  airportInfraGroup.add(tower);

  // Windsock near runway threshold
  const windsockPivot = new THREE.Group();
  windsockPivot.position.set(-rwyHalfW - 14, rwyElev + 7.2, halfL - 120);
  const sockPole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 7.2, 8), concreteMat);
  sockPole.position.set(-rwyHalfW - 14, rwyElev + 3.6, halfL - 120);
  group.add(sockPole);
  const sockCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.65, 3.2, 10, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.85, side: THREE.DoubleSide }),
  );
  sockCone.rotation.z = Math.PI / 2;
  sockCone.position.set(1.6, 0, 0);
  windsockPivot.add(sockCone);
  group.add(windsockPivot);

  // 5. Landmark Red Suspension Bridge (strictly for real-world iconic red spans: Golden Gate KSFO, 25 de Abril LPPT)
  const RED_BRIDGE_AIRPORTS = new Set(['KSFO', 'LPPT']);
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xffd28a,
    emissive: 0xffaa44,
    emissiveIntensity: 2.2,
  });
  if (RED_BRIDGE_AIRPORTS.has(airport.icao)) {
    const bridge = new THREE.Group();
    const bridgeZ = -halfL - 1120;
    bridge.position.set(-460, 0, bridgeZ);
    const bridgeLen = 1480;
    const deckY = 44;
    const steelBridgeMat = new THREE.MeshStandardMaterial({
      color: 0xc24938,
      roughness: 0.52,
      metalness: 0.42,
    });
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x353b42, roughness: 0.82, metalness: 0.15 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(bridgeLen, 3.2, 24), deckMat);
    deck.position.y = deckY;
    bridge.add(deck);

    const lampBulbGeo = new THREE.SphereGeometry(0.65, 6, 6);
    const lampCount = 24;
    const bridgeLamps = new THREE.InstancedMesh(lampBulbGeo, lampMat, lampCount * 2);
    let li = 0;
    for (let i = 0; i < lampCount; i++) {
      const lx = -bridgeLen * 0.46 + (i / (lampCount - 1)) * (bridgeLen * 0.92);
      for (const lz of [-11.5, 11.5]) {
        dummy.position.set(lx, deckY + 4.5, lz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        bridgeLamps.setMatrixAt(li++, dummy.matrix);
      }
    }
    bridgeLamps.computeBoundingSphere();
    bridge.add(bridgeLamps);

    for (const tx of [-330, 330]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(28, 28, 42), concreteMat);
      pier.position.set(tx, 6, 0);
      bridge.add(pier);
      for (const tz of [-11.5, 11.5]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(7.5, 148, 7.5), steelBridgeMat);
        leg.position.set(tx, 84, tz);
        bridge.add(leg);
      }
      for (const cy of [95, 128, 152]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(5.5, 5.5, 24), steelBridgeMat);
        strut.position.set(tx, cy, 0);
        bridge.add(strut);
      }
    }

    for (const cz of [-11.5, 11.5]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-bridgeLen * 0.48, deckY + 4, cz),
        new THREE.Vector3(-330, 156, cz),
        new THREE.Vector3(0, deckY + 18, cz),
        new THREE.Vector3(330, 156, cz),
        new THREE.Vector3(bridgeLen * 0.48, deckY + 4, cz),
      ]);
      bridge.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.9, 6, false), steelBridgeMat));
    }
    group.add(bridge);
  }

  // 6. Accurate 50-City Skyline & Landmarks (plus Israel hero hubs & direct city overflights)
  let cityObj: CityObjects | null = null;

  if (cityBp) {
    cityObj = buildCity(cityBp, textures.anisotropy, halfL, cfg.citySeed);
    group.add(cityObj.group);
  } else {
    const cityPalette = skylinePalette(airport);
    const cityCount = cfg.biome === 'urban' ? 160 : cfg.biome === 'alpine' || cfg.biome === 'island' ? 52 : 95;
    const cityBuildings: { x: number; y: number; z: number; sx: number; sy: number; sz: number; col: number }[] = [];
    const cityCenterX = cfg.biome === 'desert' && cfg.hasOcean ? 1150 : 1280;
    const cityCenterZ = -260;

    for (let i = 0; i < cityCount * 4 && cityBuildings.length < cityCount; i++) {
      const angle = rand() * Math.PI * 2;
      const dist = Math.pow(rand(), 0.72) * (cfg.biome === 'urban' ? 1350 : 880);
      const bx = cityCenterX + Math.cos(angle) * dist;
      const bz = cityCenterZ + Math.sin(angle) * dist;
      if (bx < 480) continue;
      if (Math.abs(bx) < 280 && Math.abs(bz) < halfL + 600) continue;
      const by = terrainHeightAt(bx, bz);
      const cityFloor = isDem ? Math.max(1.2, rwyElev - 60) : 2.5;
      const cityCeil = isDem ? rwyElev + 280 : 140;
      if (by < cityFloor || by > cityCeil) continue;
      if (terrainSlopeAt(bx, bz) > 0.16) continue;

      const coreBias = Math.max(0.18, 1 - dist / 1100);
      const isSupertall = cfg.biome === 'desert' && i % 17 === 0 && coreBias > 0.65;
      const h = isSupertall
        ? 185 + rand() * 140
        : 18 + Math.pow(rand(), 1.6) * (125 * coreBias + 22);
      const w = isSupertall ? 24 + rand() * 14 : 18 + rand() * 26;
      const d = isSupertall ? 24 + rand() * 14 : 18 + rand() * 26;
      cityBuildings.push({
        x: bx,
        y: by + h * 0.5 - 1.5,
        z: bz,
        sx: w,
        sy: h,
        sz: d,
        col: cityPalette[Math.floor(rand() * cityPalette.length)],
      });
    }

    const tmpC = new THREE.Color();
    if (cityBuildings.length > 0) {
      const towerGeo = new THREE.BoxGeometry(1, 1, 1);
      const cityMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.42,
        metalness: 0.36,
      });
      const cityMesh = new THREE.InstancedMesh(towerGeo, cityMat, cityBuildings.length);
      cityBuildings.forEach((b, idx) => {
        dummy.position.set(b.x, b.y, b.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(b.sx, b.sy, b.sz);
        dummy.updateMatrix();
        cityMesh.setMatrixAt(idx, dummy.matrix);
        tmpC.setHex(b.col);
        cityMesh.setColorAt(idx, tmpC);
      });
      cityMesh.computeBoundingSphere();
      if (cityMesh.instanceColor) cityMesh.instanceColor.needsUpdate = true;
      group.add(cityMesh);
    }
  }

  const tmpColor = new THREE.Color();

  // 7. §9 Forest Ecology System (falls back to sparse regional trees when no forest binds to this airport)
  let forestObj: ForestObjects | null = null;
  const fallbackTreeMeshes: { mesh: THREE.InstancedMesh; maxCount: number }[] = [];
  if (forestBp) {
    forestObj = buildForest(forestBp, {
      seed: (cfg.citySeed || 777) ^ 0x51f15e,
      runwayCount: cfg.runwayCount,
      runwayHalfL: halfL,
      cityExcludeX,
      cityExcludeZ,
      cityExcludeR,
      initialSeason,
      initialDensity: initialForestDensity,
    });
    group.add(forestObj.group);
  } else {
  const isTropical = cfg.biome === 'tropical' || cfg.biome === 'island';
  const maxTrees = cfg.biome === 'desert' ? 520 : isTropical ? 5400 : 6400;
  const treePositions: { x: number; y: number; z: number; s: number; rot: number; tint: number }[] = [];

  const isFallbackValid = (tx: number, tz: number): number | null => {
    if (tx > (cfg.runwayCount >= 2 ? -275 : -115) && tx < 290 && Math.abs(tz) < halfL + 220) return null;
    if (Math.abs(tx) < 180 && Math.abs(tz) < halfL + 750) return null;
    if (cityExcludeR > 0 && Math.hypot(tx - cityExcludeX, tz - cityExcludeZ) < cityExcludeR) return null;
    const ty = terrainHeightAt(tx, tz);
    const treeMinY = isDem ? Math.max(0.8, rwyElev - 90) : 7.0;
    const treeMaxY = isDem
      ? rwyElev + (cfg.biome === 'alpine' ? 380 : 620)
      : cfg.biome === 'alpine'
        ? 145
        : 225;
    if (ty < treeMinY || ty > treeMaxY) return null;
    if (terrainSlopeAt(tx, tz) > 0.22) return null;
    return ty;
  };

  for (let attempts = 0; attempts < maxTrees * 3 && treePositions.length < maxTrees; attempts++) {
    let sx: number;
    let sz: number;
    if (rand() < 0.72) {
      const ang = rand() * Math.PI * 2;
      const rad = 180 + Math.pow(rand(), 0.78) * 1450;
      sx = Math.cos(ang) * rad;
      sz = Math.sin(ang) * rad;
    } else {
      sx = (rand() - 0.5) * 4400;
      sz = (rand() - 0.5) * 4400;
    }
    const sy = isFallbackValid(sx, sz);
    if (sy === null) continue;
    if (cfg.biome === 'desert' && rand() > 0.28) continue;

    treePositions.push({
      x: sx,
      y: sy,
      z: sz,
      s: 0.78 + rand() * 0.42,
      rot: rand() * Math.PI * 2,
      tint: rand(),
    });

    const siblings = cfg.biome === 'desert' ? 1 : 4 + Math.floor(rand() * 3);
    for (let k = 0; k < siblings && treePositions.length < maxTrees; k++) {
      const ang = rand() * Math.PI * 2;
      const dist = 7.0 + rand() * 11.0;
      const tx = sx + Math.cos(ang) * dist;
      const tz = sz + Math.sin(ang) * dist;
      const ty = isFallbackValid(tx, tz);
      if (ty === null) continue;
      treePositions.push({
        x: tx,
        y: ty,
        z: tz,
        s: 0.72 + rand() * 0.46,
        rot: rand() * Math.PI * 2,
        tint: rand(),
      });
    }
  }

  if (treePositions.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.46, isTropical || cfg.biome === 'desert' ? 7.6 : 4.6, 5, 1, true);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x523e2a, roughness: 0.94, metalness: 0.02 });
    const canopyGeo1 = isTropical || cfg.biome === 'desert'
      ? new THREE.DodecahedronGeometry(3.4, 0)
      : new THREE.ConeGeometry(3.1, 7.8, 6);
    const canopyGeo2 = isTropical || cfg.biome === 'desert'
      ? new THREE.ConeGeometry(3.8, 2.0, 6)
      : new THREE.ConeGeometry(2.3, 6.2, 6);
    const foliageMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.02 });
    const biomeTintHex =
      cfg.biome === 'desert' ? 0x9b865c : cfg.biome === 'alpine' ? 0x223828 : isTropical ? 0x1e5c26 : 0x2e4d23;
    const biomeTintCol = new THREE.Color(biomeTintHex);
    foliageMat.onBeforeCompile = (shader) => {
      shader.uniforms.uBiomeTint = { value: biomeTintCol };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying float vFbCrownH;`)
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>\nvFbCrownH = clamp(position.y * 0.14 + 0.52, 0.0, 1.0);`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform vec3 uBiomeTint;\nvarying float vFbCrownH;`)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uBiomeTint * 2.1, 0.22);
          diffuseColor.rgb *= mix(0.54, 1.15, vFbCrownH);`,
        );
    };
    foliageMat.customProgramCacheKey = () => `fallback-foliage-ao-${cfg.biome}`;

    // Fisher-Yates shuffle so density slider thins fallback groves evenly across the whole map
    for (let i = treePositions.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = treePositions[i];
      treePositions[i] = treePositions[j];
      treePositions[j] = tmp;
    }

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
    const canopies1 = new THREE.InstancedMesh(canopyGeo1, foliageMat, treePositions.length);
    const canopies2 = new THREE.InstancedMesh(canopyGeo2, foliageMat, treePositions.length);

    treePositions.forEach((tp, idx) => {
      // Compact realistic scale with independent random height & width variance per tree
      const baseS = tp.s * 0.68;
      const sh = baseS * (0.76 + rand() * 0.50);
      const swX = baseS * (0.78 + rand() * 0.44);
      const swZ = baseS * (0.78 + rand() * 0.44);
      if (isTropical || cfg.biome === 'desert') {
        dummy.position.set(tp.x, tp.y + 3.0 * sh - 1.0, tp.z);
        dummy.rotation.set(0.06, tp.rot, 0);
        dummy.scale.set(swX * 0.72, sh * 1.15, swZ * 0.72);
        dummy.updateMatrix();
        trunks.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(tp.x, tp.y + 7.2 * sh, tp.z);
        dummy.scale.set(swX * 1.08, sh * 0.55, swZ * 1.08);
        dummy.updateMatrix();
        canopies1.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(tp.x, tp.y + 8.1 * sh, tp.z);
        dummy.scale.set(swX * 0.94, sh * 0.62, swZ * 0.94);
        dummy.updateMatrix();
        canopies2.setMatrixAt(idx, dummy.matrix);

        tmpColor.setHSL(0.28 + (tp.tint - 0.5) * 0.04, 0.44, 0.22 + tp.tint * 0.12);
      } else {
        dummy.position.set(tp.x, tp.y + 1.2 * sh - 1.0, tp.z);
        dummy.rotation.set(0, tp.rot, 0);
        dummy.scale.set(swX, sh * 1.22, swZ);
        dummy.updateMatrix();
        trunks.setMatrixAt(idx, dummy.matrix);
        dummy.position.set(tp.x, tp.y + 5.6 * sh, tp.z);
        dummy.scale.set(swX, sh, swZ);
        dummy.updateMatrix();
        canopies1.setMatrixAt(idx, dummy.matrix);
        dummy.position.set(tp.x, tp.y + 9.4 * sh, tp.z);
        dummy.rotation.set(0, tp.rot + 0.5, 0);
        dummy.updateMatrix();
        canopies2.setMatrixAt(idx, dummy.matrix);
        tmpColor.setHSL(0.31 + (tp.tint - 0.5) * 0.06, 0.38 + tp.tint * 0.14, 0.16 + tp.tint * 0.11);
      }
      canopies1.setColorAt(idx, tmpColor);
      tmpColor.offsetHSL(0.01, 0.02, 0.035);
      canopies2.setColorAt(idx, tmpColor);
    });
    trunks.computeBoundingSphere();
    canopies1.computeBoundingSphere();
    canopies2.computeBoundingSphere();
    if (canopies1.instanceColor) canopies1.instanceColor.needsUpdate = true;
    if (canopies2.instanceColor) canopies2.instanceColor.needsUpdate = true;
    const initCount = Math.round(treePositions.length * Math.max(0, Math.min(1, initialForestDensity)));
    trunks.count = initCount;
    canopies1.count = initCount;
    canopies2.count = initCount;
    fallbackTreeMeshes.push(
      { mesh: trunks, maxCount: treePositions.length },
      { mesh: canopies1, maxCount: treePositions.length },
      { mesh: canopies2, maxCount: treePositions.length },
    );
    group.add(trunks, canopies1, canopies2);
  }
  }

  // Biome-matched Boulders / Sandstone Outcrops
  const maxRocks = cfg.biome === 'desert' ? 420 : 300;
  const rockGeo = new THREE.DodecahedronGeometry(2.6, 1);
  const rockMat = new THREE.MeshStandardMaterial({
    color: cfg.biome === 'desert' ? 0xb58e62 : 0x6f7276,
    roughness: 0.94,
    metalness: 0.04,
  });
  const rockList: { x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number; rx: number }[] = [];
  for (let attempts = 0; attempts < 2200 && rockList.length < maxRocks; attempts++) {
    const rx = (rand() - 0.5) * 6200;
    const rz = (rand() - 0.5) * 6200;
    if (rx > -260 && rx < 280 && Math.abs(rz) < halfL + 220) continue;
    const ry = terrainHeightAt(rx, rz);
    const slope = terrainSlopeAt(rx, rz);
    const rockShore = ry > -1.5 && ry < 10.5;
    const rockHigh = ry > (isDem ? rwyElev + 90 : 130) && slope > 0.22;
    if (cfg.biome !== 'desert' && !(rockShore || rockHigh)) continue;
    rockList.push({
      x: rx,
      y: ry - 0.4,
      z: rz,
      sx: 1.0 + rand() * 2.4,
      sy: 0.65 + rand() * 1.4,
      sz: 1.0 + rand() * 2.4,
      ry: rand() * Math.PI * 2,
      rx: (rand() - 0.5) * 0.4,
    });
  }
  if (rockList.length > 0) {
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockList.length);
    rockList.forEach((rk, idx) => {
      dummy.position.set(rk.x, rk.y, rk.z);
      dummy.rotation.set(rk.rx, rk.ry, 0);
      dummy.scale.set(rk.sx, rk.sy, rk.sz);
      dummy.updateMatrix();
      rocks.setMatrixAt(idx, dummy.matrix);
      const tone = 0.6 + rand() * 0.35;
      tmpColor.setRGB(tone, tone * 0.98, tone * 0.94);
      rocks.setColorAt(idx, tmpColor);
    });
    rocks.computeBoundingSphere();
    if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
    group.add(rocks);
  }

  // 8. 25 km Regional LOD City Streamer (neighboring Israeli & US cities, towns, Dead Sea / Kinneret water)
  const regionalStreamer = new RegionalStreamer();
  regionalStreamer.configureOrigin(
    airport.lat,
    airport.lon,
    cityBp?.city ?? airport.city,
    cfg.regionalTheme,
  );
  group.add(regionalStreamer.group);

  // 9. Rural Civilization (rotating wind farms, transmission tower corridor, farmstead clusters)
  const ruralObj: RuralCivilizationObjects = buildRuralCivilization({
    seed: (cfg.citySeed || 1337) ^ 0x3f2c11,
    biome: cfg.biome,
    isDem,
    runwayCount: cfg.runwayCount,
    runwayHalfL: halfL,
    cityExcludeX,
    cityExcludeZ,
    cityExcludeR,
  });
  group.add(ruralObj.group);

  const defaultSunDir = new THREE.Vector3(-0.6, 0.35, -0.7).normalize();
  const defaultSunColor = new THREE.Color(0xfff1d6);
  const defaultHorizonColor = new THREE.Color(0x9ac8eb);
  const defaultZenithColor = new THREE.Color(0x165aa6);

  const updateWorld = (
    elapsedSec: number,
    nightFactor: number,
    aircraftX: number,
    aircraftY: number,
    aircraftZ: number,
    sunDir?: THREE.Vector3,
    sunColor?: THREE.Color,
    horizonColor?: THREE.Color,
    aircraftLat?: number,
    aircraftLon?: number,
    zenithColor?: THREE.Color,
    fogDensity?: number,
    cloudDensity?: number,
  ) => {
    radarPivot.rotation.y = elapsedSec * 1.15;
    windsockPivot.rotation.y = 0.35 + Math.sin(elapsedSec * 2.4) * 0.16;

    const sDir = sunDir ?? defaultSunDir;
    const sCol = sunColor ?? defaultSunColor;
    const hCol = horizonColor ?? defaultHorizonColor;
    const zCol = zenithColor ?? defaultZenithColor;

    // Keep terrain multi-layer atmosphere, valley mist & cloud shadows synced every frame
    const tu = terrainMat.userData.uniforms;
    if (tu) {
      tu.uTime.value = elapsedSec;
      tu.uSunDir.value.copy(sDir);
      tu.uSunColor.value.copy(sCol);
      tu.uHorizonColor.value.copy(hCol);
      tu.uZenithColor.value.copy(zCol);
      tu.uNightFactor.value = nightFactor;
      if (fogDensity !== undefined) tu.uFogDensity.value = fogDensity;
      if (cloudDensity !== undefined) tu.uCloudDensity.value = cloudDensity;
    }

    const beaconPulse = Math.pow(Math.max(0, Math.sin(elapsedSec * 3.1)), 6);
    towerBeaconMat.emissiveIntensity = 1.2 + beaconPulse * (3.8 + nightFactor * 2.8);

    const lightBoost = 1 + nightFactor * 2.6;
    whiteLightMat.emissiveIntensity = 1.6 * lightBoost;
    greenLightMat.emissiveIntensity = 2.0 * lightBoost;
    redLightMat.emissiveIntensity = 2.0 * lightBoost;
    cabMat.emissiveIntensity = 0.35 + nightFactor * 1.9;
    hangarGlowMat.emissiveIntensity = 0.35 + nightFactor * 1.25;
    lampMat.emissiveIntensity = 0.6 + nightFactor * 2.6;
    glassMat.emissiveIntensity = 0.12 + nightFactor * 0.65;

    const seqIdx = Math.floor((elapsedSec * 14) % approachLights.length);
    for (let i = 0; i < approachLights.length; i++) {
      const mat = approachLights[i].material as THREE.MeshStandardMaterial;
      const isFlash = approachLights.length - 1 - i === seqIdx;
      mat.emissiveIntensity = (isFlash ? 5.8 : 0.95) * (0.75 + nightFactor * 1.35);
    }

    const distFromAim = aircraftZ - (halfL - 230);
    if (distFromAim > 80) {
      const angleDeg = (Math.atan2(aircraftY - rwyElev, distFromAim) * 180) / Math.PI;
      const whiteCount = angleDeg > 3.55 ? 4 : angleDeg > 3.15 ? 3 : angleDeg > 2.75 ? 2 : angleDeg > 2.35 ? 1 : 0;
      for (let i = 0; i < 4; i++) {
        papiMats[i].emissive.setHex(i < whiteCount ? 0xfff7e6 : 0xff2222);
      }
    }

    if (cityObj) {
      cityObj.updateCity(
        elapsedSec,
        nightFactor,
        aircraftX,
        aircraftZ,
        sDir,
        sCol,
        hCol,
        zCol,
        fogDensity,
      );
    }
    if (forestObj) {
      forestObj.updateForest(
        elapsedSec,
        nightFactor,
        sDir,
        sCol,
        hCol,
        aircraftX,
        aircraftZ,
        zCol,
      );
    }
    regionalStreamer.update(
      aircraftX,
      aircraftZ,
      aircraftLat ?? airport.lat,
      aircraftLon ?? airport.lon,
      nightFactor,
      elapsedSec,
      sDir,
      sCol,
      hCol,
      zCol,
      fogDensity,
    );
    ruralObj.updateRural(elapsedSec, nightFactor);
  };

  const setSeason = (season: number) => {
    const s = Math.max(0, Math.min(1, season));
    if (terrainMat.userData.uSeason) {
      terrainMat.userData.uSeason.value = s;
    }
    if (forestObj) {
      forestObj.setSeason(s);
    }
  };

  const setForestDensity = (density: number) => {
    const d = Math.max(0, Math.min(1, density));
    const tu = terrainMat.userData.uniforms;
    if (tu?.uForestDensity) {
      tu.uForestDensity.value = d;
    }
    if (forestObj) {
      forestObj.setDensity(d);
    }
    for (const fm of fallbackTreeMeshes) {
      fm.mesh.count = Math.round(fm.maxCount * d);
    }
  };

  setForestDensity(initialForestDensity);

  const dispose = () => {
    if (cityObj) {
      group.remove(cityObj.group);
      cityObj.dispose();
    }
    if (forestObj) {
      group.remove(forestObj.group);
      forestObj.dispose();
    }
    group.remove(ruralObj.group);
    ruralObj.dispose();
    group.remove(regionalStreamer.group);
    regionalStreamer.dispose();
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

  return { group, updateWorld, setSeason, setForestDensity, dispose };
}
