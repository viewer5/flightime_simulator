import * as THREE from 'three';
import type { AirportBiome } from '../sim/airportsMath';
import { getActiveRunwayElevation, terrainHeightAt, terrainSlopeAt } from '../sim/terrainMath';

export interface RuralCivilizationOptions {
  seed: number;
  biome: AirportBiome;
  isDem: boolean;
  runwayCount: number;
  runwayHalfL: number;
  cityExcludeX: number;
  cityExcludeZ: number;
  cityExcludeR: number;
}

export interface RuralCivilizationObjects {
  group: THREE.Group;
  updateRural: (elapsedSec: number, nightFactor: number) => void;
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

function createFarmRoofGeo(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const v = new Float32Array([
    -0.55, 0, -0.55, -0.55, 0, 0.55, 0, 1, 0.55,
    -0.55, 0, -0.55, 0, 1, 0.55, 0, 1, -0.55,
    0.55, 0, 0.55, 0.55, 0, -0.55, 0, 1, -0.55,
    0.55, 0, 0.55, 0, 1, -0.55, 0, 1, 0.55,
    -0.55, 0, 0.55, 0.55, 0, 0.55, 0, 1, 0.55,
    0.55, 0, -0.55, -0.55, 0, -0.55, 0, 1, -0.55,
  ]);
  g.setAttribute('position', new THREE.BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * Adds rural civilization landmarks outside the airport safety corridor and urban footprint:
 * - Rotating 3-blade wind turbine farms on ridges/open plains
 * - Steel-lattice high-voltage power transmission tower corridor with wires
 * - Roadside farmstead clusters (farmhouse, barn, metallic grain silo)
 */
export function buildRuralCivilization(opts: RuralCivilizationOptions): RuralCivilizationObjects {
  const group = new THREE.Group();
  const rand = mulberry32(opts.seed ^ 0x91e7a2);
  const rwyElev = getActiveRunwayElevation();
  const minLandY = opts.isDem ? rwyElev - 120 : 4.5;
  const maxLandY = opts.isDem ? rwyElev + 700 : 280;

  const isClear = (x: number, z: number, pad = 0): boolean => {
    const corrW = opts.runwayCount >= 2 ? 360 + pad : 220 + pad;
    if (Math.abs(x) < corrW && Math.abs(z) < opts.runwayHalfL + 900 + pad) return false;
    if (
      opts.cityExcludeR > 0 &&
      Math.hypot(x - opts.cityExcludeX, z - opts.cityExcludeZ) < opts.cityExcludeR + 360 + pad
    ) {
      return false;
    }
    const gy = terrainHeightAt(x, z);
    if (gy < minLandY || gy > maxLandY) return false;
    return true;
  };

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 10);
  const roofGeo = createFarmRoofGeo();

  // 1. Wind Turbine Farms (2–3 clusters with smoothly rotating 3-blade rotors)
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xeff2f5, roughness: 0.36, metalness: 0.16 });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xff2626,
    emissive: 0xff2626,
    emissiveIntensity: 1.6,
    roughness: 0.25,
  });
  const towerGeo = new THREE.CylinderGeometry(0.9, 1.9, 54, 8);
  const nacelleGeo = new THREE.BoxGeometry(2.6, 2.8, 7.2);
  const bladeGeo = new THREE.BoxGeometry(1.15, 22, 0.38);
  bladeGeo.translate(0, 11, 0);
  const tipGeo = new THREE.SphereGeometry(0.65, 6, 6);

  const rotorPivots: THREE.Group[] = [];
  const rotorSpeeds: number[] = [];
  const rotorPhases: number[] = [];

  for (let c = 0; c < 3; c++) {
    let cx = 0;
    let cz = 0;
    let placed = false;
    for (let attempt = 0; attempt < 28; attempt++) {
      const ang = (c / 3) * Math.PI * 2 + (rand() - 0.5) * 1.1;
      const dist = 2600 + rand() * 3400;
      const tx = Math.cos(ang) * dist;
      const tz = Math.sin(ang) * dist;
      if (isClear(tx, tz, 180) && terrainSlopeAt(tx, tz) < 0.22) {
        cx = tx;
        cz = tz;
        placed = true;
        break;
      }
    }
    if (!placed) continue;

    const dirX = Math.cos(rand() * Math.PI * 2);
    const dirZ = Math.sin(rand() * Math.PI * 2);
    const count = 5 + Math.floor(rand() * 3);
    const windYaw = rand() * Math.PI * 2;

    for (let i = 0; i < count; i++) {
      const ox = (i - count * 0.5) * 155 * dirX + (rand() - 0.5) * 55;
      const oz = (i - count * 0.5) * 155 * dirZ + (rand() - 0.5) * 55;
      const tx = cx + ox;
      const tz = cz + oz;
      if (!isClear(tx, tz, 40) || terrainSlopeAt(tx, tz) > 0.25) continue;
      const gy = terrainHeightAt(tx, tz);

      const tg = new THREE.Group();
      tg.position.set(tx, gy - 3.0, tz);
      tg.rotation.y = windYaw;

      const mast = new THREE.Mesh(towerGeo, whiteMat);
      mast.position.y = 27;
      tg.add(mast);

      const nac = new THREE.Mesh(nacelleGeo, whiteMat);
      nac.position.set(0, 54.5, 0.5);
      tg.add(nac);

      const tip = new THREE.Mesh(tipGeo, beaconMat);
      tip.position.set(0, 56.6, -1.6);
      tg.add(tip);

      const pivot = new THREE.Group();
      pivot.position.set(0, 54.5, 4.3);
      for (let b = 0; b < 3; b++) {
        const blade = new THREE.Mesh(bladeGeo, whiteMat);
        blade.rotation.z = (b * Math.PI * 2) / 3;
        pivot.add(blade);
      }
      tg.add(pivot);
      rotorPivots.push(pivot);
      rotorSpeeds.push(0.85 + rand() * 0.45);
      rotorPhases.push(rand() * Math.PI * 2);
      group.add(tg);
    }
  }

  // 2. High-Voltage Transmission Tower Corridor
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x7b838c, roughness: 0.55, metalness: 0.65 });
  const wireMat = new THREE.LineBasicMaterial({ color: 0x3b4148, transparent: true, opacity: 0.65 });
  const pylonTops: THREE.Vector3[] = [];
  const startX = -2100 - rand() * 900;
  const startZ = -1800;
  const stepZ = 420;
  const lineYaw = Math.PI * 0.5;

  for (let i = 0; i < 9; i++) {
    const px = startX + Math.sin(i * 0.25) * 90;
    const pz = startZ + i * stepZ;
    if (!isClear(px, pz, 80) || terrainSlopeAt(px, pz) > 0.24) continue;
    const gy = terrainHeightAt(px, pz);

    const pg = new THREE.Group();
    pg.position.set(px, gy - 2.0, pz);
    pg.rotation.y = lineYaw;

    const legGeo = new THREE.BoxGeometry(1.1, 34, 1.1);
    for (const sx of [-3.2, 3.2]) {
      const leg = new THREE.Mesh(legGeo, steelMat);
      leg.position.set(sx * 0.55, 17, 0);
      leg.rotation.z = sx > 0 ? 0.08 : -0.08;
      pg.add(leg);
    }
    const arm1 = new THREE.Mesh(boxGeo, steelMat);
    arm1.scale.set(16, 1.1, 1.1);
    arm1.position.set(0, 27, 0);
    pg.add(arm1);

    const arm2 = new THREE.Mesh(boxGeo, steelMat);
    arm2.scale.set(12, 0.9, 0.9);
    arm2.position.set(0, 32, 0);
    pg.add(arm2);

    group.add(pg);
    pylonTops.push(new THREE.Vector3(px, gy + 26, pz));
  }
  if (pylonTops.length >= 2) {
    const wireGeo = new THREE.BufferGeometry().setFromPoints(pylonTops);
    group.add(new THREE.Line(wireGeo, wireMat));
  }

  // 3. Roadside Farmstead Clusters (Farmhouse, Barn, Silo)
  const houseWalls: { x: number; y: number; z: number; yaw: number }[] = [];
  const barns: { x: number; y: number; z: number; yaw: number }[] = [];
  const farmSilos: { x: number; y: number; z: number }[] = [];

  for (let attempts = 0; attempts < 140 && barns.length < 16; attempts++) {
    const ang = rand() * Math.PI * 2;
    const dist = 1650 + rand() * 3800;
    const fx = Math.cos(ang) * dist;
    const fz = Math.sin(ang) * dist;
    if (!isClear(fx, fz, 120) || terrainSlopeAt(fx, fz) > 0.13) continue;
    const gy = terrainHeightAt(fx, fz);
    const yaw = rand() * Math.PI * 2;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);

    barns.push({ x: fx, y: gy, z: fz, yaw });
    houseWalls.push({ x: fx + cosY * 26, y: gy, z: fz + sinY * 26, yaw });
    farmSilos.push({ x: fx - cosY * 14 + sinY * 10, y: gy, z: fz - sinY * 14 - cosY * 10 });
  }

  const dummy = new THREE.Object3D();
  if (barns.length > 0) {
    const barnWallMat = new THREE.MeshStandardMaterial({
      color: opts.biome === 'desert' ? 0xc29e74 : 0x8f3a32,
      roughness: 0.9,
    });
    const houseWallMat = new THREE.MeshStandardMaterial({ color: 0xe2dcd0, roughness: 0.88 });
    const barnRoofMat = new THREE.MeshStandardMaterial({ color: 0x4b5158, roughness: 0.85 });
    const grainSiloMat = new THREE.MeshStandardMaterial({ color: 0xc8ced4, roughness: 0.42, metalness: 0.56 });

    const bMesh = new THREE.InstancedMesh(boxGeo, barnWallMat, barns.length);
    const brMesh = new THREE.InstancedMesh(roofGeo, barnRoofMat, barns.length);
    const hMesh = new THREE.InstancedMesh(boxGeo, houseWallMat, houseWalls.length);
    const hrMesh = new THREE.InstancedMesh(roofGeo, barnRoofMat, houseWalls.length);
    const sMesh = new THREE.InstancedMesh(cylGeo, grainSiloMat, farmSilos.length);

    barns.forEach((b, idx) => {
      dummy.position.set(b.x, b.y + 4.5 - 2.5, b.z);
      dummy.rotation.set(0, b.yaw, 0);
      dummy.scale.set(20, 14, 12);
      dummy.updateMatrix();
      bMesh.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(b.x, b.y + 9.0, b.z);
      dummy.scale.set(20.5, 4.8, 12.5);
      dummy.updateMatrix();
      brMesh.setMatrixAt(idx, dummy.matrix);
    });

    houseWalls.forEach((h, idx) => {
      dummy.position.set(h.x, h.y + 3.0 - 2.5, h.z);
      dummy.rotation.set(0, h.yaw, 0);
      dummy.scale.set(12, 11, 9);
      dummy.updateMatrix();
      hMesh.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(h.x, h.y + 6.0, h.z);
      dummy.scale.set(12.5, 3.6, 9.5);
      dummy.updateMatrix();
      hrMesh.setMatrixAt(idx, dummy.matrix);
    });

    farmSilos.forEach((s, idx) => {
      dummy.position.set(s.x, s.y + 8.0 - 2.5, s.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(3.4, 21, 3.4);
      dummy.updateMatrix();
      sMesh.setMatrixAt(idx, dummy.matrix);
    });

    bMesh.computeBoundingSphere();
    brMesh.computeBoundingSphere();
    hMesh.computeBoundingSphere();
    hrMesh.computeBoundingSphere();
    sMesh.computeBoundingSphere();
    group.add(bMesh, brMesh, hMesh, hrMesh, sMesh);
  }

  const updateRural = (elapsedSec: number, nightFactor: number) => {
    for (let i = 0; i < rotorPivots.length; i++) {
      rotorPivots[i].rotation.z = rotorPhases[i] + elapsedSec * rotorSpeeds[i];
    }
    const pulse = Math.pow(Math.max(0, Math.sin(elapsedSec * 2.2)), 7);
    beaconMat.emissiveIntensity = 0.65 + pulse * (2.6 + nightFactor * 3.8);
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
  };

  return { group, updateRural, dispose };
}
