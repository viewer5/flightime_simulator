/**
 * Dynamic 25 km LOD Regional City Streamer.
 * Streams crisp InstancedMesh neighborhood building clusters, street grid patches,
 * glowing water towers/civic centers (for towns < 25,000 pop), and floating CanvasTexture
 * town label sprites around the aircraft's live (lat, lon).
 *
 * Also manages sunken inland basin water planes for the Dead Sea (-430 m, crystalline salt-cyan)
 * and Sea of Galilee / Kinneret (-213 m, freshwater deep-teal) when flying over Israel.
 */

import * as THREE from 'three';
import { regionalCityIndex } from '../sim/citySpatialIndex';
import { projectCityToWorldXZ, type RegionalTheme } from '../sim/regionalGeo';
import { terrainHeightAt } from '../sim/terrainMath';
import type { RegionalCityRecord } from '../data/regionalCitiesTypes';

const STREAM_RADIUS_KM = 25;
const REBUILD_MOVE_THRESHOLD_M = 1200;
const MAX_BUILDING_INSTANCES = 1400;
const MAX_TOWER_INSTANCES = 64;

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeLabelSprite(text: string, subtext: string, isSmallTown: boolean): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Crisp high-contrast dark backing strip (no heavy box clutter)
    ctx.fillStyle = isSmallTown ? 'rgba(15, 23, 42, 0.72)' : 'rgba(10, 16, 28, 0.84)';
    ctx.strokeStyle = isSmallTown ? 'rgba(125, 211, 252, 0.55)' : 'rgba(251, 191, 36, 0.7)';
    ctx.lineWidth = 3;
    const rx = 20;
    const ry = 14;
    const rw = canvas.width - 40;
    const rh = canvas.height - 28;
    ctx.beginPath();
    ctx.roundRect(rx, ry, rw, rh, 12);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 34px "Inter", system-ui, sans-serif';
    ctx.fillStyle = isSmallTown ? '#e0f2fe' : '#fef3c7';
    ctx.fillText(text.slice(0, 26), canvas.width / 2, 46);

    ctx.font = '600 20px "JetBrains Mono", monospace';
    ctx.fillStyle = isSmallTown ? '#7dd3fc' : '#fbbf24';
    ctx.fillText(subtext.slice(0, 34), canvas.width / 2, 78);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(isSmallTown ? 320 : 460, isSmallTown ? 70 : 100, 1);
  return sprite;
}

export class RegionalStreamer {
  readonly group = new THREE.Group();

  private buildingInst: THREE.InstancedMesh | null = null;
  private towerInst: THREE.InstancedMesh | null = null;
  private labelGroup = new THREE.Group();
  private basinWaterMesh: THREE.Mesh | null = null;
  private saltRimMesh: THREE.Mesh | null = null;

  private buildingGeo = new THREE.BoxGeometry(1, 1, 1);
  private buildingMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.72,
    metalness: 0.14,
  });
  private towerGeo = new THREE.SphereGeometry(1, 10, 8);
  private towerMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.55,
    roughness: 0.28,
    metalness: 0.35,
  });

  private originLat = 0;
  private originLon = 0;
  private primaryCityName = '';
  private lastBuildX = Infinity;
  private lastBuildZ = Infinity;
  private lastIndexVersion = -1;
  private regionalTheme: RegionalTheme = 'default';

  private readonly _dummy = new THREE.Object3D();
  private readonly _color = new THREE.Color();

  constructor() {
    this.group.name = 'regional-city-streamer';
    this.buildingInst = new THREE.InstancedMesh(this.buildingGeo, this.buildingMat, MAX_BUILDING_INSTANCES);
    this.buildingInst.count = 0;
    this.buildingInst.receiveShadow = true;
    this.buildingInst.castShadow = false;
    this.group.add(this.buildingInst);

    this.towerInst = new THREE.InstancedMesh(this.towerGeo, this.towerMat, MAX_TOWER_INSTANCES);
    this.towerInst.count = 0;
    this.group.add(this.towerInst);

    this.group.add(this.labelGroup);
  }

  configureOrigin(
    originLat: number,
    originLon: number,
    primaryCityName: string,
    regionalTheme: RegionalTheme,
  ): void {
    this.originLat = originLat;
    this.originLon = originLon;
    this.primaryCityName = primaryCityName;
    this.regionalTheme = regionalTheme;
    this.lastBuildX = Infinity;
    this.lastBuildZ = Infinity;
    this.rebuildBasinWater();
    this.update(0, 0, originLat, originLon, 0);
  }

  private createBasinWaterMaterial(baseHex: number, shallowHex: number): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uBaseColor: { value: new THREE.Color(baseHex) },
        uShallowColor: { value: new THREE.Color(shallowHex) },
        uSunDir: { value: new THREE.Vector3(-0.6, 0.35, -0.7).normalize() },
        uSunColor: { value: new THREE.Color(0xfff1d6) },
        uHorizonColor: { value: new THREE.Color(0x9ac8eb) },
        uZenithColor: { value: new THREE.Color(0x165aa6) },
        uFogDensity: { value: 0.00009 },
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
        uniform vec3 uBaseColor;
        uniform vec3 uShallowColor;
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
          float fineFade = 1.0 - smoothstep(320.0, 2600.0, vDist);
          vec2 p = vWorldPos.xz;
          float rx = sin(p.x * 0.06 + uTime * 0.65) * 0.032 * (0.4 + 0.6 * fineFade);
          float rz = cos(p.y * 0.08 - uTime * 0.55) * 0.032 * (0.4 + 0.6 * fineFade);
          vec3 N = normalize(vec3(rx, 1.0, rz));
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 sunD = normalize(uSunDir);
          float edge = max(abs(vUv.x - 0.5), abs(vUv.y - 0.5)) * 2.0;
          vec3 body = mix(uBaseColor, uShallowColor, smoothstep(0.65, 1.0, edge)) * (1.0 - uNightFactor * 0.72);
          float fresnel = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 4.2);
          vec3 skyRefl = mix(uHorizonColor, uZenithColor, pow(max(reflect(-V, N).y, 0.0), 0.68));
          vec3 col = mix(body, skyRefl * (1.0 - uNightFactor * 0.55), clamp(fresnel * 0.85, 0.08, 0.9));
          vec3 H = normalize(V + sunD);
          col += uSunColor * (pow(max(dot(N, H), 0.0), 220.0) * 1.9 + pow(max(dot(N, H), 0.0), 28.0) * 0.14) * (1.0 - uNightFactor * 0.86);
          float fogAmt = 1.0 - exp(-pow(vDist * uFogDensity, 1.45));
          col = mix(col, uHorizonColor, clamp(fogAmt, 0.0, 1.0));
          gl_FragColor = vec4(col, 0.92);
        }
      `,
    });
  }

  private rebuildBasinWater(): void {
    if (this.basinWaterMesh) {
      this.group.remove(this.basinWaterMesh);
      this.basinWaterMesh.geometry.dispose();
      (this.basinWaterMesh.material as THREE.Material).dispose();
      this.basinWaterMesh = null;
    }
    if (this.saltRimMesh) {
      this.group.remove(this.saltRimMesh);
      this.saltRimMesh.geometry.dispose();
      (this.saltRimMesh.material as THREE.Material).dispose();
      this.saltRimMesh = null;
    }

    if (this.regionalTheme === 'il_dead_sea') {
      const geo = new THREE.PlaneGeometry(18000, 26000);
      geo.rotateX(-Math.PI / 2);
      const mat = this.createBasinWaterMaterial(0x0b7f8a, 0x3ec2c5);
      this.basinWaterMesh = new THREE.Mesh(geo, mat);
      this.basinWaterMesh.position.set(1600, -424, 0);
      this.group.add(this.basinWaterMesh);

      const rimGeo = new THREE.PlaneGeometry(360, 26000);
      rimGeo.rotateX(-Math.PI / 2);
      const rimMat = new THREE.MeshStandardMaterial({
        color: 0xf4f7f5,
        roughness: 0.9,
        metalness: 0.02,
      });
      this.saltRimMesh = new THREE.Mesh(rimGeo, rimMat);
      this.saltRimMesh.position.set(320, -421, 0);
      this.group.add(this.saltRimMesh);
    } else if (this.regionalTheme === 'il_galilee') {
      const geo = new THREE.PlaneGeometry(9500, 14000);
      geo.rotateX(-Math.PI / 2);
      const mat = this.createBasinWaterMaterial(0x104c63, 0x1e6f84);
      this.basinWaterMesh = new THREE.Mesh(geo, mat);
      this.basinWaterMesh.position.set(2200, -211, 0);
      this.group.add(this.basinWaterMesh);
    }
  }

  update(
    aircraftX: number,
    aircraftZ: number,
    aircraftLat: number,
    aircraftLon: number,
    nightFactor: number,
    elapsedSec = 0,
    sunDir?: THREE.Vector3,
    sunColor?: THREE.Color,
    horizonColor?: THREE.Color,
    zenithColor?: THREE.Color,
    fogDensity?: number,
  ): void {
    // Dynamically brighten water towers & night lights at dusk/night
    this.towerMat.emissiveIntensity = 0.25 + nightFactor * 1.45;
    this.buildingMat.emissiveIntensity = nightFactor * 0.28;

    if (this.basinWaterMesh && this.basinWaterMesh.material instanceof THREE.ShaderMaterial) {
      const u = this.basinWaterMesh.material.uniforms;
      u.uTime.value = elapsedSec;
      u.uNightFactor.value = nightFactor;
      if (sunDir) u.uSunDir.value.copy(sunDir);
      if (sunColor) u.uSunColor.value.copy(sunColor);
      if (horizonColor) u.uHorizonColor.value.copy(horizonColor);
      if (zenithColor) u.uZenithColor.value.copy(zenithColor);
      if (fogDensity !== undefined) u.uFogDensity.value = fogDensity;
    }

    const moved = Math.hypot(aircraftX - this.lastBuildX, aircraftZ - this.lastBuildZ);
    if (moved < REBUILD_MOVE_THRESHOLD_M && regionalCityIndex.version === this.lastIndexVersion) {
      return;
    }

    this.lastBuildX = aircraftX;
    this.lastBuildZ = aircraftZ;
    this.lastIndexVersion = regionalCityIndex.version;

    const nearby = regionalCityIndex.queryRadiusKm(aircraftLat, aircraftLon, STREAM_RADIUS_KM);
    this.rebuildInstances(nearby);
  }

  private clearLabels(): void {
    while (this.labelGroup.children.length > 0) {
      const child = this.labelGroup.children[0] as THREE.Sprite;
      this.labelGroup.remove(child);
      if (child.material instanceof THREE.SpriteMaterial) {
        child.material.map?.dispose();
        child.material.dispose();
      }
    }
  }

  private rebuildInstances(cities: RegionalCityRecord[]): void {
    if (!this.buildingInst || !this.towerInst) return;
    this.clearLabels();

    let bIdx = 0;
    let tIdx = 0;
    let labelCount = 0;
    const maxLabels = 24;

    for (let i = 0; i < cities.length; i++) {
      const city = cities[i];
      const rel = projectCityToWorldXZ(this.originLat, this.originLon, city.lat, city.lon);

      // Avoid stacking a duplicate synthetic neighborhood directly over the hero center
      const isPrimary = city.name.toLowerCase() === this.primaryCityName.toLowerCase();
      const distFromOrigin = Math.hypot(rel.x, rel.z);
      if (isPrimary && distFromOrigin < 2600) {
        continue;
      }

      // Clamp distant labels slightly within visual horizon (16 km max draw)
      if (distFromOrigin > 16500) continue;

      const groundY = terrainHeightAt(rel.x, rel.z);
      if (groundY < -440) continue;

      const rng = seededRand(
        city.name.split('').reduce((acc, ch) => Math.imul(acc, 31) + ch.charCodeAt(0), 17),
      );
      const isSmall = city.isSmallTown || city.population < 25000;
      const clusterCount = isSmall
        ? 14
        : Math.min(48, Math.round(18 + Math.log10(Math.max(10000, city.population)) * 7));
      const spreadM = isSmall ? 380 : Math.min(1350, 480 + Math.sqrt(city.population) * 0.85);

      const basePalette =
        city.architecturalPalette === 'limestone_terracotta'
          ? [0xe5d9c3, 0xd6c7ae, 0xcab69c, 0xc98b6b]
          : city.architecturalPalette === 'desert_gold_glass'
            ? [0xe6d5b8, 0xd6c29f, 0xc7ab80, 0x9bb7c9]
            : city.architecturalPalette === 'red_brick_historic'
              ? [0x9c624e, 0x8d5747, 0xb8b2a6, 0xcfc9bd]
              : [0xdde4ec, 0xc9d6e2, 0x94adc4, 0xf2f0eb];

      for (let j = 0; j < clusterCount && bIdx < MAX_BUILDING_INSTANCES; j++) {
        const angle = rng() * Math.PI * 2;
        const r = Math.sqrt(rng()) * spreadM;
        const bx = rel.x + Math.cos(angle) * r;
        const bz = rel.z + Math.sin(angle) * r;
        const by = terrainHeightAt(bx, bz);
        if (by < -440) continue;

        const w = isSmall ? 18 + rng() * 18 : 22 + rng() * 28;
        const d = isSmall ? 18 + rng() * 18 : 22 + rng() * 28;
        const h = isSmall
          ? 8 + rng() * 14
          : (14 + rng() * Math.min(95, 18 + (city.population / 220000) * 52)) *
            (1 - Math.min(0.65, r / (spreadM * 1.15)));

        this._dummy.position.set(bx, by + h * 0.5 - 3.5, bz);
        this._dummy.rotation.set(0, Math.floor(rng() * 4) * (Math.PI / 2) + (rng() - 0.5) * 0.12, 0);
        this._dummy.scale.set(w, h + 7.0, d);
        this._dummy.updateMatrix();
        this.buildingInst.setMatrixAt(bIdx, this._dummy.matrix);

        this._color.setHex(basePalette[j % basePalette.length]);
        this.buildingInst.setColorAt(bIdx, this._color);
        bIdx++;
      }

      // Small towns get a glowing civic water tower beacon at their center
      if (isSmall && tIdx < MAX_TOWER_INSTANCES) {
        this._dummy.position.set(rel.x, groundY + 26, rel.z);
        this._dummy.rotation.set(0, 0, 0);
        this._dummy.scale.set(14, 14, 14);
        this._dummy.updateMatrix();
        this.towerInst.setMatrixAt(tIdx, this._dummy.matrix);
        tIdx++;
      }

      if (labelCount < maxLabels) {
        const sub = city.state
          ? `${city.state} · ${Math.round(city.population / 1000)}k`
          : `${city.regionLabel} · ${Math.round(city.population / 1000)}k`;
        const sprite = makeLabelSprite(city.name, sub, isSmall);
        sprite.position.set(rel.x, Math.max(groundY, -420) + (isSmall ? 150 : 250), rel.z);
        this.labelGroup.add(sprite);
        labelCount++;
      }
    }

    this.buildingInst.count = bIdx;
    this.buildingInst.instanceMatrix.needsUpdate = true;
    if (this.buildingInst.instanceColor) this.buildingInst.instanceColor.needsUpdate = true;

    this.towerInst.count = tIdx;
    this.towerInst.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.clearLabels();
    if (this.basinWaterMesh) {
      this.basinWaterMesh.geometry.dispose();
      (this.basinWaterMesh.material as THREE.Material).dispose();
    }
    if (this.saltRimMesh) {
      this.saltRimMesh.geometry.dispose();
      (this.saltRimMesh.material as THREE.Material).dispose();
    }
    this.buildingGeo.dispose();
    this.buildingMat.dispose();
    this.towerGeo.dispose();
    this.towerMat.dispose();
  }
}
