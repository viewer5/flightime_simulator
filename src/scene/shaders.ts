import * as THREE from 'three';
import type { AirportBiome } from '../sim/airportsMath';
import { computeLatitudeSnowLineM } from '../sim/demMath';
import type { RegionalTheme } from '../sim/regionalGeo';
import { OUTER_WORLD_SIZE, WORLD_SIZE, terrainHeightAt } from '../sim/terrainMath';

export interface AtmosphereState {
  sunDir: THREE.Vector3;
  sunElevation: number;
  sunColor: THREE.Color;
  sunIntensity: number;
  zenithColor: THREE.Color;
  horizonColor: THREE.Color;
  groundBounceColor: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  hemiSkyColor: THREE.Color;
  hemiIntensity: number;
  cloudTint: THREE.Color;
  cloudShadowTint: THREE.Color;
  starIntensity: number;
  nightFactor: number;
  exposure: number;
}

const _cA = new THREE.Color();
const _cB = new THREE.Color();

function lerpColor(out: THREE.Color, hexA: number, hexB: number, t: number): THREE.Color {
  _cA.setHex(hexA);
  _cB.setHex(hexB);
  return out.copy(_cA).lerp(_cB, Math.max(0, Math.min(1, t)));
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** Biome-specific daytime sky/haze tuning */
function biomeSkyTuning(biome: AirportBiome): {
  horizonTint: number;
  horizonMix: number;
  zenithTint: number;
  zenithMix: number;
  fogBias: number;
  groundTint: number;
} {
  switch (biome) {
    case 'desert':
      return {
        horizonTint: 0xe8c499,
        horizonMix: 0.48,
        zenithTint: 0x1d62a8,
        zenithMix: 0.25,
        fogBias: 0.000042,
        groundTint: 0x9b794e,
      };
    case 'alpine':
      return {
        horizonTint: 0xb6d6f2,
        horizonMix: 0.26,
        zenithTint: 0x0e478c,
        zenithMix: 0.35,
        fogBias: -0.00002,
        groundTint: 0x626b75,
      };
    case 'tropical':
    case 'island':
      return {
        horizonTint: 0x9ee0e8,
        horizonMix: 0.32,
        zenithTint: 0x0f6db5,
        zenithMix: 0.32,
        fogBias: 0.000018,
        groundTint: 0x3b6346,
      };
    case 'urban':
      return {
        horizonTint: 0xbecad6,
        horizonMix: 0.32,
        zenithTint: 0x1c5998,
        zenithMix: 0.2,
        fogBias: 0.000032,
        groundTint: 0x5c5b58,
      };
    case 'temperate':
      return {
        horizonTint: 0xaad0ea,
        horizonMix: 0.22,
        zenithTint: 0x1759a4,
        zenithMix: 0.25,
        fogBias: 0.00001,
        groundTint: 0x455639,
      };
    case 'coastal':
    default:
      return {
        horizonTint: 0x9ac8eb,
        horizonMix: 0,
        zenithTint: 0x165aa6,
        zenithMix: 0,
        fogBias: 0,
        groundTint: 0x4c4a3e,
      };
  }
}

export function updateAtmosphereState(
  out: AtmosphereState,
  timeOfDay: number,
  fogSlider: number,
  biome: AirportBiome = 'coastal',
  forestHumidityHaze = 0,
): AtmosphereState {
  const dayAngle = ((timeOfDay - 6) / 12) * Math.PI;
  const rawSin = Math.sin(dayAngle);
  const cosA = Math.cos(dayAngle);

  const sunElev = rawSin * 0.84;
  const sunAzimX = cosA * 0.88;
  const sunAzimZ = -0.48 - Math.abs(cosA) * 0.25;
  out.sunDir.set(sunAzimX, sunElev, sunAzimZ).normalize();
  out.sunElevation = out.sunDir.y;

  const dayT = smoothstep(-0.08, 0.34, out.sunElevation);
  const goldenT =
    smoothstep(-0.08, 0.14, out.sunElevation) * (1 - smoothstep(0.18, 0.48, out.sunElevation));
  const nightT = 1 - smoothstep(-0.18, 0.08, out.sunElevation);
  out.nightFactor = nightT;
  out.starIntensity = smoothstep(0.06, -0.14, out.sunElevation);

  const bt = biomeSkyTuning(biome);

  lerpColor(out.zenithColor, 0x050b16, 0x165aa6, dayT);
  if (bt.zenithMix > 0 && dayT > 0.05) {
    _cB.setHex(bt.zenithTint);
    out.zenithColor.lerp(_cB, bt.zenithMix * dayT);
  }
  if (goldenT > 0.01) {
    _cB.setHex(biome === 'desert' ? 0x26548a : 0x1f4b85);
    out.zenithColor.lerp(_cB, goldenT * 0.72);
  }

  lerpColor(out.horizonColor, 0x0d1b30, 0x9ac8eb, dayT);
  if (bt.horizonMix > 0 && dayT > 0.05) {
    _cB.setHex(bt.horizonTint);
    out.horizonColor.lerp(_cB, bt.horizonMix * dayT);
  }
  if (goldenT > 0.01) {
    _cB.setHex(biome === 'desert' ? 0xf2b578 : 0xe9b07e);
    out.horizonColor.lerp(_cB, goldenT * 0.78);
  }

  lerpColor(out.sunColor, 0xffae62, 0xfff6e8, smoothstep(0.02, 0.34, out.sunElevation));
  if (nightT > 0.5) out.sunColor.setHex(0x7ca2d6);
  out.sunIntensity =
    nightT > 0.72
      ? 0.62
      : THREE.MathUtils.lerp(1.55, biome === 'desert' ? 3.75 : 3.45, smoothstep(-0.02, 0.24, out.sunElevation));

  lerpColor(out.hemiSkyColor, 0x162642, 0x7cb2eb, dayT);
  lerpColor(out.groundBounceColor, 0x0a1017, bt.groundTint, dayT);
  out.hemiIntensity = THREE.MathUtils.lerp(0.32, biome === 'desert' ? 0.78 : 0.72, dayT) + goldenT * 0.14;

  lerpColor(out.cloudTint, 0x1d283b, 0xffffff, dayT);
  if (goldenT > 0.01) {
    _cB.setHex(0xffe0b8);
    out.cloudTint.lerp(_cB, goldenT * 0.78);
  }
  lerpColor(out.cloudShadowTint, 0x0a111d, 0x6d84a3, dayT);
  if (goldenT > 0.01) {
    _cB.setHex(0x5c698a);
    out.cloudShadowTint.lerp(_cB, goldenT * 0.62);
  }

  out.fogColor.copy(out.horizonColor);
  out.fogDensity = Math.max(
    0.00003,
    0.000048 + fogSlider * 0.00022 + bt.fogBias + goldenT * 0.000018 + forestHumidityHaze * 0.000078,
  );
  out.exposure = THREE.MathUtils.lerp(1.04, 0.94, dayT) + nightT * 0.22;

  return out;
}

/** Custom GLSL Rayleigh/Mie atmospheric scattering sky dome with sun disc, moon & stars */
export function createSkyDome(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(24000, 48, 32);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSunDir: { value: new THREE.Vector3(-0.7, 0.18, -0.6).normalize() },
      uZenithColor: { value: new THREE.Color(0x1b5fa8) },
      uHorizonColor: { value: new THREE.Color(0xf49d62) },
      uSunColor: { value: new THREE.Color(0xffe1b0) },
      uStarIntensity: { value: 0 },
      uNightFactor: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uZenithColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform float uStarIntensity;
      uniform float uNightFactor;
      uniform float uTime;
      varying vec3 vWorldDir;

      float hash31(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float elev = max(dir.y, 0.0);

        float hCurve = pow(1.0 - elev, 4.4);
        vec3 sky = mix(uZenithColor, uHorizonColor, hCurve);

        // Subtle ozone cooling high overhead at twilight
        float twilight = smoothstep(0.32, 0.02, max(uSunDir.y, -0.05)) * (1.0 - uNightFactor);
        sky = mix(sky, sky * vec3(0.84, 0.90, 1.08), elev * twilight * 0.45);

        if (dir.y < 0.0) {
          float below = clamp(-dir.y * 4.5, 0.0, 1.0);
          sky = mix(uHorizonColor, uHorizonColor * 0.36, below);
        }

        vec3 sDir = normalize(uSunDir);
        float sunCos = max(dot(dir, sDir), 0.0);
        float mieWide = pow(sunCos, 6.5) * (1.0 - uNightFactor * 0.88);
        float mieTight = pow(sunCos, 72.0) * (1.0 - uNightFactor * 0.92);
        float horizonBoost = mix(0.38, 1.22, pow(1.0 - elev, 2.8));
        sky += uSunColor * (mieWide * 0.26 * horizonBoost + mieTight * 0.62);

        float sunDisc = smoothstep(0.99908, 0.99956, dot(dir, sDir));
        sky += uSunColor * sunDisc * 4.2 * (1.0 - uNightFactor * 0.96);

        // Horizon atmospheric haze belt aligned with directional scattering
        float belt = exp(-abs(dir.y) * 11.0) * (1.0 - uNightFactor * 0.72);
        vec3 beltCol = mix(uHorizonColor, uSunColor, pow(sunCos, 3.0) * 0.42 * (1.0 - uNightFactor));
        sky += beltCol * belt * 0.16;

        if (uNightFactor > 0.05) {
          vec3 moonDir = normalize(vec3(-uSunDir.x, max(0.32, -uSunDir.y * 0.85), -uSunDir.z));
          float mDot = dot(dir, moonDir);
          float moonDisc = smoothstep(0.99915, 0.99945, mDot);
          float moonHalo = pow(max(mDot, 0.0), 42.0) * 0.25;
          sky += vec3(0.76, 0.86, 1.0) * (moonDisc * 1.45 + moonHalo) * uNightFactor;
        }

        if (uStarIntensity > 0.01 && dir.y > -0.02) {
          vec3 starCell = floor(dir * 260.0);
          float sRand = hash31(starCell);
          if (sRand > 0.9915) {
            float twinkle = 0.72 + 0.28 * sin(uTime * 2.5 + sRand * 900.0);
            float brightness = smoothstep(0.9915, 0.999, sRand) * twinkle;
            float horizonFade = smoothstep(-0.02, 0.16, dir.y);
            vec3 starCol = mix(vec3(0.78, 0.88, 1.0), vec3(1.0, 0.92, 0.78), fract(sRand * 37.3));
            sky += starCol * brightness * horizonFade * uStarIntensity * 1.35;
          }
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

/** Bake active terrain elevation into linear DataTexture for ocean shallows & surf foam */
export function createTerrainDepthTexture(): THREE.DataTexture {
  const res = 256;
  const data = new Uint8Array(res * res * 4);
  const half = WORLD_SIZE / 2;

  for (let iy = 0; iy < res; iy++) {
    const z = (iy / (res - 1)) * WORLD_SIZE - half;
    for (let ix = 0; ix < res; ix++) {
      const x = (ix / (res - 1)) * WORLD_SIZE - half;
      const h = terrainHeightAt(x, z);
      const norm = Math.max(0, Math.min(1, (h + 35) / 50));
      const v = Math.round(norm * 255);
      const idx = (iy * res + ix) * 4;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, res, res, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createOceanMesh(depthTex: THREE.DataTexture): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(OUTER_WORLD_SIZE + 4000, OUTER_WORLD_SIZE + 4000, 96, 96);
  geo.rotateX(-Math.PI / 2);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.7, 0.18, -0.6).normalize() },
      uSunColor: { value: new THREE.Color(0xffe1b0) },
      uHorizonColor: { value: new THREE.Color(0xf49d62) },
      uZenithColor: { value: new THREE.Color(0x1b5fa8) },
      uFogColor: { value: new THREE.Color(0xf49d62) },
      uFogDensity: { value: 0.00012 },
      uDepthMap: { value: depthTex },
      uWorldSize: { value: WORLD_SIZE },
      uNightFactor: { value: 0 },
      uTropical: { value: 0 },
      uCloudDensity: { value: 0.52 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vFogDist;

      void main() {
        vec3 pos = position;
        float w1 = sin(pos.x * 0.014 + uTime * 0.58) * cos(pos.z * 0.011 + uTime * 0.42);
        float w2 = sin((pos.x * 0.028 - pos.z * 0.022) + uTime * 0.85);
        pos.y += (w1 * 0.24 + w2 * 0.13);

        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vWorldPos = worldPos.xyz;
        vFogDist = length(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uZenithColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform sampler2D uDepthMap;
      uniform float uWorldSize;
      uniform float uNightFactor;
      uniform float uTropical;
      uniform float uCloudDensity;

      varying vec3 vWorldPos;
      varying float vFogDist;

      float wHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float wNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(wHash(i), wHash(i + vec2(1.0, 0.0)), u.x),
          mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float wFbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 3; i++) {
          v += a * wNoise(p);
          p = rot * p * 2.04 + vec2(13.1, -7.7);
          a *= 0.5;
        }
        return v;
      }

      float waveHeightBroad(vec2 p, float t) {
        return
          sin(dot(p, vec2(0.86, 0.51)) * 0.022 + t * 0.62) * 0.52 +
          sin(dot(p, vec2(-0.42, 0.91)) * 0.038 + t * 0.84) * 0.34 +
          sin(dot(p, vec2(0.28, -0.96)) * 0.072 + t * 1.18) * 0.22;
      }

      float waveHeightFine(vec2 p, float t) {
        return
          sin(dot(p, vec2(0.95, -0.31)) * 0.28 + t * 1.95) * 0.12 +
          sin(dot(p, vec2(-0.71, -0.70)) * 0.54 + t * 2.55) * 0.07 +
          (wNoise(p * 0.18 + vec2(t * 0.28, -t * 0.19)) - 0.5) * 0.14;
      }

      vec3 computeWaveNormal(vec2 p, float fineFade, out float crestPeak) {
        float t = uTime;
        float eB = 2.4;
        float bC = waveHeightBroad(p, t);
        float bX = waveHeightBroad(p + vec2(eB, 0.0), t);
        float bZ = waveHeightBroad(p + vec2(0.0, eB), t);

        vec3 n = vec3((bC - bX) * 0.18, 1.0, (bC - bZ) * 0.18);
        crestPeak = clamp((bC + 0.35) * 0.7, 0.0, 1.0);

        if (fineFade > 0.01) {
          float eF = 0.85;
          float fC = waveHeightFine(p, t);
          float fX = waveHeightFine(p + vec2(eF, 0.0), t);
          float fZ = waveHeightFine(p + vec2(0.0, eF), t);
          n.x += (fC - fX) * 0.32 * fineFade;
          n.z += (fC - fZ) * 0.32 * fineFade;
        }
        return normalize(n);
      }

      void main() {
        vec2 uv = (vWorldPos.xz + uWorldSize * 0.5) / uWorldSize;
        float heightSample = texture2D(uDepthMap, clamp(uv, 0.0, 1.0)).r;
        float terrainH = heightSample * 50.0 - 35.0;
        float inBounds = step(0.01, uv.x) * step(uv.x, 0.99) * step(0.01, uv.y) * step(uv.y, 0.99);
        float depth = mix(35.0, max(0.0, 0.25 - terrainH), inBounds);

        // Distance-fade fine wind ripples cleanly to prevent cruise-altitude aliasing/shimmer
        float fineFade = 1.0 - smoothstep(280.0, 2400.0, vFogDist);
        float crestPeak = 0.0;
        vec3 N = computeWaveNormal(vWorldPos.xz, fineFade, crestPeak);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 sunD = normalize(uSunDir);

        float cosTheta = max(dot(N, V), 0.0);
        float fresnel = 0.025 + 0.975 * pow(1.0 - cosTheta, 4.4);

        vec3 R = reflect(-V, N);
        float reflElev = max(R.y, 0.0);
        float sunReflCos = max(dot(normalize(R), sunD), 0.0);
        vec3 skyRefl = mix(uHorizonColor, uZenithColor, pow(reflElev, 0.62));
        skyRefl += uSunColor * pow(sunReflCos, 8.0) * 0.32 * (1.0 - uNightFactor * 0.85);

        // Synced FBM cloud shadow projected onto water body and specular reflection
        vec2 cloudDrift = vec2(uTime * 0.008, uTime * 0.008 * 0.42);
        float cloudN = wFbm(vWorldPos.xz * 0.00068 + cloudDrift);
        float cThresh = mix(0.76, 0.30, uCloudDensity);
        float cloudShade = smoothstep(cThresh, cThresh + 0.22, cloudN) * smoothstep(0.04, 0.16, uCloudDensity);
        float shadowMul = mix(1.0, 0.62, cloudShade * (1.0 - uNightFactor * 0.72));

        // Depth absorption: warm amber-turquoise shallows -> deep oceanic navy
        vec3 shallowRim = mix(vec3(0.24, 0.46, 0.42), vec3(0.14, 0.68, 0.65), uTropical);
        vec3 midTurquoise = mix(vec3(0.06, 0.34, 0.42), vec3(0.05, 0.52, 0.60), uTropical);
        vec3 deepBase = mix(vec3(0.018, 0.088, 0.19), vec3(0.015, 0.15, 0.29), uTropical);

        float veryShallow = exp(-depth * 0.55);
        float shallowMask = exp(-depth * mix(0.13, 0.082, uTropical));
        vec3 waterDay = mix(deepBase, midTurquoise, shallowMask);
        waterDay = mix(waterDay, shallowRim, veryShallow * 0.65);
        vec3 waterBody = mix(waterDay, vec3(0.01, 0.032, 0.072), uNightFactor) * shadowMul;

        // Subtle subsurface scatter along bright sunlit wave crests
        float sss = pow(crestPeak, 2.0) * max(dot(-V, sunD) * 0.5 + 0.5, 0.0) * (1.0 - uNightFactor);
        waterBody += mix(vec3(0.04, 0.24, 0.28), vec3(0.06, 0.36, 0.36), uTropical) * sss * 0.35 * shadowMul;

        vec3 col = mix(waterBody, skyRefl * mix(1.0, 0.80, cloudShade), clamp(fresnel * 0.90, 0.06, 0.94));

        // Crisp dual-lobe solar glint across wave crests
        vec3 H = normalize(V + sunD);
        float specTight = pow(max(dot(N, H), 0.0), 340.0) * 2.8;
        float specBroad = pow(max(dot(N, H), 0.0), 30.0) * 0.20;
        col += uSunColor * (specTight + specBroad) * (1.0 - uNightFactor * 0.88) * shadowMul;

        // Multi-layer animated shoreline surf foam
        if (inBounds > 0.5 && depth < 5.6) {
          float nFoam = wNoise(vWorldPos.xz * 0.09 + vec2(uTime * 0.35, -uTime * 0.22));
          float band1 = sin(depth * 2.4 - uTime * 2.0 + nFoam * 3.2) * 0.5 + 0.5;
          float band2 = sin(depth * 4.6 - uTime * 1.4 - nFoam * 2.5) * 0.5 + 0.5;
          float shore = smoothstep(5.4, 0.32, depth);
          float edgeFoam = smoothstep(1.3, 0.12, depth);
          float foamMask = clamp(smoothstep(0.42, 0.82, shore * (0.45 + band1 * 0.42 + band2 * 0.28)) + edgeFoam * 0.55, 0.0, 1.0);
          vec3 foamCol = mix(vec3(0.92, 0.96, 0.99), uSunColor * 0.95, 0.22) * (1.0 - uNightFactor * 0.70) * mix(1.0, 0.72, cloudShade);
          col = mix(col, foamCol, foamMask * 0.76);
        } else {
          // Subtle offshore wind-driven crest whitecaps
          float capNoise = wNoise(vWorldPos.xz * 0.045 + vec2(uTime * 0.25, uTime * 0.15));
          float whitecap = smoothstep(0.72, 0.95, crestPeak * capNoise) * fineFade;
          col = mix(col, vec3(0.88, 0.93, 0.98) * (1.0 - uNightFactor * 0.7), whitecap * 0.30);
        }

        // Horizon-matched directional aerial perspective
        vec3 viewDir = normalize(vWorldPos - cameraPosition);
        float sunAz = pow(max(dot(viewDir, sunD), 0.0), 4.0) * (1.0 - uNightFactor * 0.85);
        vec3 atmosFog = mix(uFogColor, mix(uHorizonColor, uSunColor, 0.55), sunAz * 0.48);
        float fogAmt = 1.0 - exp(-pow(vFogDist * uFogDensity, 1.48));
        col = mix(col, atmosFog, clamp(fogAmt, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0;
  mesh.receiveShadow = false;
  return mesh;
}

export function createCloudLayer(): THREE.Group {
  const group = new THREE.Group();

  const makeDeck = (altitude: number, scale: number, densityBias: number, speed: number, opacity: number) => {
    const geo = new THREE.PlaneGeometry(34000, 34000, 1, 1);
    geo.rotateX(Math.PI / 2);

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uDensity: { value: 0.52 },
        uDensityBias: { value: densityBias },
        uScale: { value: scale },
        uSpeed: { value: speed },
        uOpacity: { value: opacity },
        uSunDir: { value: new THREE.Vector3(-0.7, 0.18, -0.6).normalize() },
        uSunColor: { value: new THREE.Color(0xffe1b0) },
        uCloudTint: { value: new THREE.Color(0xfff4e6) },
        uCloudShadow: { value: new THREE.Color(0x5b6a82) },
        uFogColor: { value: new THREE.Color(0xf49d62) },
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
        uniform float uDensity;
        uniform float uDensityBias;
        uniform float uScale;
        uniform float uSpeed;
        uniform float uOpacity;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uCloudTint;
        uniform vec3 uCloudShadow;
        uniform vec3 uFogColor;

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
            mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
          for (int i = 0; i < 5; i++) {
            v += a * noise(p);
            p = rot * p * 2.04 + vec2(13.1, -7.7);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec2 drift = vec2(uTime * uSpeed, uTime * uSpeed * 0.42);
          vec2 p = vWorldPos.xz * uScale + drift;

          float n = fbm(p);
          vec2 sunOff = normalize(uSunDir.xz + vec2(0.001)) * 0.28;
          float nSun = fbm(p + sunOff);

          float thresh = mix(0.76, 0.30, uDensity) + uDensityBias;
          float cloudAlpha = smoothstep(thresh, thresh + 0.24, n);

          float edgeFade = 1.0 - smoothstep(8500.0, 16500.0, vDist);
          float alpha = cloudAlpha * edgeFade * uOpacity * smoothstep(0.02, 0.14, uDensity);
          if (alpha < 0.01) discard;

          float lit = clamp((n - nSun) * 2.8 + 0.56, 0.0, 1.0);
          vec3 baseCol = mix(uCloudShadow, uCloudTint, lit);

          vec3 V = normalize(vWorldPos - cameraPosition);
          float forwardScatter = pow(max(dot(V, normalize(uSunDir)), 0.0), 5.0);
          float rimThin = 1.0 - smoothstep(thresh + 0.04, thresh + 0.28, n);
          baseCol += uSunColor * forwardScatter * (0.48 + rimThin * 0.65);

          float hazeMix = smoothstep(5500.0, 15500.0, vDist);
          vec3 col = mix(baseCol, uFogColor, hazeMix * 0.62);

          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = altitude;
    mesh.renderOrder = -2;
    return mesh;
  };

  group.add(makeDeck(480, 0.00068, -0.02, 0.008, 0.86));
  group.add(makeDeck(1080, 0.00042, 0.07, 0.0048, 0.46));
  return group;
}

interface BiomePalette {
  wetSand: [number, number, number];
  drySand: [number, number, number];
  grassLow: [number, number, number];
  grassDry: [number, number, number];
  forestCol: [number, number, number];
  rockDark: [number, number, number];
  rockLight: [number, number, number];
  snowCol: [number, number, number];
  turfA: [number, number, number];
  turfB: [number, number, number];
  snowLine: number;
  forestStart: number;
}

function getBiomePalette(biome: AirportBiome): BiomePalette {
  switch (biome) {
    case 'desert':
      return {
        wetSand: [0.64, 0.50, 0.34],
        drySand: [0.82, 0.67, 0.45],
        grassLow: [0.76, 0.59, 0.38],
        grassDry: [0.84, 0.70, 0.48],
        forestCol: [0.66, 0.49, 0.31],
        rockDark: [0.42, 0.30, 0.21],
        rockLight: [0.62, 0.45, 0.30],
        snowCol: [0.82, 0.70, 0.52], // sandstone mesas, no snow
        turfA: [0.68, 0.56, 0.39],
        turfB: [0.75, 0.62, 0.44],
        snowLine: 950,
        forestStart: 900,
      };
    case 'alpine':
      return {
        wetSand: [0.34, 0.35, 0.32],
        drySand: [0.44, 0.45, 0.40],
        grassLow: [0.18, 0.30, 0.14],
        grassDry: [0.28, 0.35, 0.18],
        forestCol: [0.08, 0.18, 0.09],
        rockDark: [0.22, 0.24, 0.28],
        rockLight: [0.46, 0.48, 0.52],
        snowCol: [0.94, 0.96, 0.99],
        turfA: [0.19, 0.31, 0.13],
        turfB: [0.24, 0.36, 0.16],
        snowLine: 155,
        forestStart: 18,
      };
    case 'tropical':
    case 'island':
      return {
        wetSand: [0.66, 0.58, 0.44],
        drySand: [0.88, 0.80, 0.62],
        grassLow: [0.14, 0.38, 0.14],
        grassDry: [0.24, 0.44, 0.17],
        forestCol: [0.07, 0.24, 0.09],
        rockDark: [0.20, 0.21, 0.19],
        rockLight: [0.38, 0.37, 0.33],
        snowCol: [0.24, 0.42, 0.18], // lush peak vegetation
        turfA: [0.17, 0.38, 0.14],
        turfB: [0.23, 0.44, 0.18],
        snowLine: 950,
        forestStart: 22,
      };
    case 'urban':
      return {
        wetSand: [0.34, 0.35, 0.34],
        drySand: [0.48, 0.47, 0.44],
        grassLow: [0.24, 0.32, 0.19],
        grassDry: [0.36, 0.38, 0.28],
        forestCol: [0.18, 0.25, 0.16],
        rockDark: [0.28, 0.29, 0.31],
        rockLight: [0.46, 0.46, 0.47],
        snowCol: [0.84, 0.86, 0.89],
        turfA: [0.22, 0.31, 0.16],
        turfB: [0.30, 0.35, 0.22],
        snowLine: 440,
        forestStart: 42,
      };
    case 'temperate':
      return {
        wetSand: [0.36, 0.33, 0.24],
        drySand: [0.56, 0.50, 0.36],
        grassLow: [0.17, 0.34, 0.12],
        grassDry: [0.31, 0.40, 0.17],
        forestCol: [0.10, 0.22, 0.09],
        rockDark: [0.22, 0.23, 0.25],
        rockLight: [0.40, 0.38, 0.35],
        snowCol: [0.90, 0.93, 0.96],
        turfA: [0.18, 0.32, 0.12],
        turfB: [0.25, 0.38, 0.16],
        snowLine: 295,
        forestStart: 28,
      };
    case 'coastal':
    default:
      return {
        wetSand: [0.42, 0.35, 0.25],
        drySand: [0.72, 0.62, 0.44],
        grassLow: [0.18, 0.31, 0.12],
        grassDry: [0.30, 0.36, 0.16],
        forestCol: [0.10, 0.20, 0.09],
        rockDark: [0.20, 0.21, 0.23],
        rockLight: [0.38, 0.36, 0.33],
        snowCol: [0.92, 0.94, 0.97],
        turfA: [0.17, 0.28, 0.12],
        turfB: [0.23, 0.34, 0.14],
        snowLine: 235,
        forestStart: 28,
      };
  }
}

export interface ForestTerrainConfig {
  canopyColorHex: string;
  understoryColorHex: string;
  canopyDensity: number;
  isBroadleaf: boolean;
  isSnowCapable: boolean;
  isWarmForest: boolean;
  season: number;
}

export interface TerrainShaderContext {
  baseElevationM?: number;
  latitudeDeg?: number;
  isDem?: boolean;
  regionalTheme?: RegionalTheme;
  cityCenterX?: number;
  cityCenterZ?: number;
  cityRadiusM?: number;
}

export interface TerrainUniformHandles {
  uSeason: { value: number };
  uTime: { value: number };
  uCloudDensity: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uSunColor: { value: THREE.Color };
  uHorizonColor: { value: THREE.Color };
  uZenithColor: { value: THREE.Color };
  uFogDensity: { value: number };
  uNightFactor: { value: number };
  uMistBase: { value: number };
  uMistDensity: { value: number };
  uForestDensity: { value: number };
}

function hexToLinearRgbTuple(hex: string): [number, number, number] {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
}

export function createTerrainMaterial(
  biome: AirportBiome = 'coastal',
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number } = {
    minX: -75,
    maxX: 220,
    minZ: -790,
    maxZ: 790,
  },
  forestCfg?: ForestTerrainConfig,
  terrainCtx?: TerrainShaderContext,
): THREE.MeshStandardMaterial {
  const pal = getBiomePalette(biome);
  const isDem = Boolean(terrainCtx?.isDem);
  const baseElev = terrainCtx?.baseElevationM ?? 8.0;
  const latDeg = terrainCtx?.latitudeDeg ?? 47.4;
  const regionalTheme = terrainCtx?.regionalTheme ?? 'default';
  const cityCX = terrainCtx?.cityCenterX ?? 0;
  const cityCZ = terrainCtx?.cityCenterZ ?? 0;
  const cityR = terrainCtx?.cityRadiusM ?? 0;

  // In real-world DEM mode, compute latitude-adjusted snow line and tree line in meters MSL
  const latSnowM = computeLatitudeSnowLineM(latDeg);
  const effectiveSnowLine = isDem
    ? biome === 'desert'
      ? 9900
      : Math.max(baseElev + 320, latSnowM)
    : pal.snowLine;
  const effectiveForestStart = isDem
    ? biome === 'desert'
      ? 9500
      : Math.max(12, Math.min(baseElev + 16, effectiveSnowLine - 480))
    : pal.forestStart;
  const effectiveForestFade = isDem ? Math.max(effectiveForestStart + 180, effectiveSnowLine - 220) : pal.snowLine - 40;
  const effectiveForestSpan = isDem ? 180 : 30;
  const snowShiftBand = isDem ? 180 : 32;
  const winterSnowShift = isDem ? 420 : 155;
  const canopyElevMin = isDem ? Math.max(3.5, baseElev - 35) : 5.5;
  const canopyElevMax = isDem ? Math.max(canopyElevMin + 140, effectiveSnowLine - 160) : pal.snowLine - 15;

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: biome === 'desert' ? 0.96 : 0.91,
    metalness: 0.02,
    flatShading: false,
    // Disable built-in uniform fog so custom directional aerial perspective + valley mist never double-fog
    fog: false,
  });

  const uniforms: TerrainUniformHandles = {
    uSeason: { value: forestCfg?.season ?? 0.33 },
    uTime: { value: 0 },
    uCloudDensity: { value: 0.52 },
    uSunDir: { value: new THREE.Vector3(-0.7, 0.22, -0.6).normalize() },
    uSunColor: { value: new THREE.Color(0xfff1d6) },
    uHorizonColor: { value: new THREE.Color(0x9ac8eb) },
    uZenithColor: { value: new THREE.Color(0x165aa6) },
    uFogDensity: { value: 0.00009 },
    uNightFactor: { value: 0 },
    uMistBase: { value: baseElev - 6 },
    uMistDensity: { value: biome === 'desert' ? 0.08 : biome === 'alpine' ? 0.24 : 0.16 },
    uForestDensity: { value: 1.0 },
  };
  mat.userData.uSeason = uniforms.uSeason;
  mat.userData.uniforms = uniforms;

  const v3 = (rgb: [number, number, number]) => `vec3(${rgb[0].toFixed(3)}, ${rgb[1].toFixed(3)}, ${rgb[2].toFixed(3)})`;
  const hasForest = Boolean(forestCfg);
  const fCanopyRgb = forestCfg ? hexToLinearRgbTuple(forestCfg.canopyColorHex) : pal.forestCol;
  const fFloorRgb = forestCfg ? hexToLinearRgbTuple(forestCfg.understoryColorHex) : pal.grassLow;
  const fDensity = forestCfg ? forestCfg.canopyDensity : 0;
  const fBroadleaf = forestCfg?.isBroadleaf ? 1.0 : 0.0;
  const fSnowCapable = forestCfg?.isSnowCapable ? 1.0 : 0.0;
  const fWarmForest = forestCfg?.isWarmForest ? 1.0 : 0.0;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSeason = uniforms.uSeason;
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uCloudDensity = uniforms.uCloudDensity;
    shader.uniforms.uSunDir = uniforms.uSunDir;
    shader.uniforms.uSunColor = uniforms.uSunColor;
    shader.uniforms.uHorizonColor = uniforms.uHorizonColor;
    shader.uniforms.uZenithColor = uniforms.uZenithColor;
    shader.uniforms.uFogDensity = uniforms.uFogDensity;
    shader.uniforms.uNightFactor = uniforms.uNightFactor;
    shader.uniforms.uMistBase = uniforms.uMistBase;
    shader.uniforms.uMistDensity = uniforms.uMistDensity;
    shader.uniforms.uForestDensity = uniforms.uForestDensity;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vTerrainWorldPos;
        varying vec3 vTerrainWorldNorm;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vTerrainWorldNorm = normalize(mat3(modelMatrix) * objectNormal);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uSeason;
        uniform float uTime;
        uniform float uCloudDensity;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uZenithColor;
        uniform float uFogDensity;
        uniform float uNightFactor;
        uniform float uMistBase;
        uniform float uMistDensity;
        uniform float uForestDensity;
        varying vec3 vTerrainWorldPos;
        varying vec3 vTerrainWorldNorm;

        float tHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float tNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(tHash(i), tHash(i + vec2(1.0, 0.0)), u.x),
            mix(tHash(i + vec2(0.0, 1.0)), tHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
        float tFbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
          for (int i = 0; i < 3; i++) {
            v += a * tNoise(p);
            p = rot * p * 2.04 + vec2(13.1, -7.7);
            a *= 0.5;
          }
          return v;
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float elev = vTerrainWorldPos.y;
        float slope = 1.0 - clamp(vTerrainWorldNorm.y, 0.0, 1.0);
        float tCamDist = length(cameraPosition - vTerrainWorldPos);

        // Multi-octave anti-tiling macro FBM noise eliminates repeating patches from cruise altitude
        float nMega = tFbm(vTerrainWorldPos.xz * 0.00085);
        float nMacro = tFbm(vTerrainWorldPos.xz * 0.0042);
        float nMed = tNoise(vTerrainWorldPos.xz * 0.024);
        float nFine = tNoise(vTerrainWorldPos.xz * 0.11);
        float ripple = sin(vTerrainWorldPos.x * 0.085 + vTerrainWorldPos.z * 0.032 + nMed * 3.8) * 0.5 + 0.5;
        float detail = nMacro * 0.44 + nMed * 0.28 + nFine * 0.16 + ripple * 0.12;
        float macroTone = mix(0.84, 1.14, nMega * 0.65 + nMacro * 0.35);

        vec3 wetSand = pow(${v3(pal.wetSand)}, vec3(2.2)) * 0.78;
        vec3 drySand = pow(${v3(pal.drySand)}, vec3(2.2));
        vec3 grassLow = pow(${v3(pal.grassLow)}, vec3(2.2));
        vec3 grassDry = pow(${v3(pal.grassDry)}, vec3(2.2));
        vec3 forestCol = pow(${v3(pal.forestCol)}, vec3(2.2));
        vec3 rockDark = pow(${v3(pal.rockDark)}, vec3(2.2));
        vec3 rockLight = pow(${v3(pal.rockLight)}, vec3(2.2));
        vec3 snowCol = pow(${v3(pal.snowCol)}, vec3(2.2));

        vec3 sand = mix(wetSand, drySand, smoothstep(0.0, 4.4, elev));
        vec3 meadow = mix(grassLow, grassDry, detail * 0.85) * macroTone;
        vec3 biome = mix(sand, meadow, smoothstep(3.6, 11.2, elev + (detail - 0.5) * 4.5));

        float forestBand = smoothstep(${effectiveForestStart.toFixed(1)}, ${(effectiveForestStart + 54).toFixed(1)}, elev)
          * (1.0 - smoothstep(${effectiveForestFade.toFixed(1)}, ${(effectiveForestFade + effectiveForestSpan).toFixed(1)}, elev));
        biome = mix(biome, forestCol * (0.82 + 0.38 * nFine), forestBand * 0.78);

        ${
          hasForest
            ? `
        // §9 Procedural Canopy-Bump & Seasonal Dappled Woodland Carpet (seamless 12 km – 40 km cross-fade)
        float distFromAirport = length(vTerrainWorldPos.xz);
        float canopyMask = smoothstep(${canopyElevMin.toFixed(1)}, ${(canopyElevMin + 13.5).toFixed(1)}, elev)
          * (1.0 - smoothstep(${canopyElevMax.toFixed(1)}, ${(canopyElevMax + 90).toFixed(1)}, elev))
          * (1.0 - smoothstep(0.18, 0.30, slope));
        float distBoost = smoothstep(1400.0, 12000.0, distFromAirport);
        float nCrown1 = tNoise(vTerrainWorldPos.xz * 0.088);
        float nCrown2 = tNoise(vTerrainWorldPos.xz * 0.22 + vec2(17.3, 41.9));
        float nCrownDx = tNoise((vTerrainWorldPos.xz + vec2(3.2, 0.0)) * 0.14) - tNoise((vTerrainWorldPos.xz - vec2(3.2, 0.0)) * 0.14);
        float nCrownDz = tNoise((vTerrainWorldPos.xz + vec2(0.0, 3.2)) * 0.14) - tNoise((vTerrainWorldPos.xz - vec2(0.0, 3.2)) * 0.14);
        float crownBump = smoothstep(0.20, 0.86, nCrown1 * 0.62 + nCrown2 * 0.38);
        // Directional crown-ridge self-shadowing simulates micro-bump normal relief across 12–40 km vistas
        float crownRelief = clamp(0.86 + (-nCrownDx * 0.65 - nCrownDz * 0.45) * 0.85, 0.52, 1.24);
        float crownAo = mix(0.54, 1.18, crownBump) * crownRelief;

        vec3 fFloor = ${v3(fFloorRgb)} * 0.58;
        vec3 fCanopy = ${v3(fCanopyRgb)};
        float autumnT = smoothstep(0.46, 0.72, uSeason) * (1.0 - smoothstep(0.76, 0.96, uSeason)) * ${fBroadleaf.toFixed(1)};
        if (autumnT > 0.01) {
          vec3 autumnAmber = vec3(0.46, 0.16, 0.03);
          vec3 autumnGold = vec3(0.60, 0.34, 0.04);
          vec3 autumnCrimson = vec3(0.36, 0.05, 0.03);
          vec3 autumnMix = mix(autumnAmber, autumnGold, nMacro);
          autumnMix = mix(autumnMix, autumnCrimson, smoothstep(0.62, 0.90, nMed) * 0.58);
          fCanopy = mix(fCanopy, autumnMix, autumnT * 0.88);
          fFloor = mix(fFloor, vec3(0.24, 0.12, 0.04), autumnT * 0.75);
        }
        float winterT = smoothstep(0.72, 0.98, uSeason) * ${fSnowCapable.toFixed(1)};
        vec3 forestTex = mix(fFloor, fCanopy, clamp(0.38 + crownBump * 0.62, 0.0, 1.0)) * crownAo;
        if (winterT > 0.01) {
          // Crisp boreal snow blanket peeking between deep evergreen crowns
          float snowClear = smoothstep(0.18, 0.68, 1.0 - crownBump * 0.72);
          forestTex = mix(forestTex, vec3(0.78, 0.84, 0.91), winterT * (0.32 + snowClear * 0.48));
        }
        float blendAmt = canopyMask * (${fDensity.toFixed(2)} * mix(0.56, 0.92, distBoost)) * uForestDensity;
        biome = mix(biome, forestTex, clamp(blendAmt, 0.0, 0.92));
        `
            : ''
        }

        // True 3-axis triplanar cliff rock shading (FBM on ZY / XZ / XY) eliminates UV stretching on steep slopes
        vec3 triW = pow(abs(vTerrainWorldNorm), vec3(4.0));
        triW /= max(0.0001, triW.x + triW.y + triW.z);
        float triRockX = tFbm(vTerrainWorldPos.zy * 0.024) * 0.68 + tNoise(vTerrainWorldPos.zy * 0.12) * 0.32;
        float triRockY = tFbm(vTerrainWorldPos.xz * 0.024) * 0.68 + nFine * 0.32;
        float triRockZ = tFbm(vTerrainWorldPos.xy * 0.024) * 0.68 + tNoise(vTerrainWorldPos.xy * 0.12) * 0.32;
        float triRockGrain = triRockX * triW.x + triRockY * triW.y + triRockZ * triW.z;
        float strata = sin(elev * ${isDem ? '0.044' : '0.098'} + nMacro * 9.2 + nMed * 3.4) * 0.5 + 0.5;
        vec3 screeCol = mix(rockDark, rockLight, triRockGrain * 0.82);
        vec3 rock = mix(rockDark * 0.88, rockLight, strata * 0.28 + triRockGrain * 0.72);
        float screeMask = smoothstep(0.09, 0.16, slope + (detail - 0.5) * 0.05) * (1.0 - smoothstep(0.20, 0.30, slope));
        float rockMask = smoothstep(0.13, 0.26, slope + (detail - 0.5) * 0.06);
        biome = mix(biome, screeCol, screeMask * 0.45);
        biome = mix(biome, rock, rockMask);

        float snowLine = ${effectiveSnowLine.toFixed(1)} + (nMacro - 0.5) * ${(isDem ? 220.0 : 48.0).toFixed(1)};
        ${
          hasForest
            ? `snowLine += ${fWarmForest.toFixed(1)} * ${(isDem ? 420.0 : 240.0).toFixed(1)};
               snowLine -= smoothstep(0.72, 1.0, uSeason) * ${fSnowCapable.toFixed(1)} * ${winterSnowShift.toFixed(1)};`
            : ''
        }
        float snowMask = smoothstep(snowLine - ${(snowShiftBand * 0.75).toFixed(1)}, snowLine + ${snowShiftBand.toFixed(1)}, elev) * (1.0 - smoothstep(0.28, 0.48, slope));
        biome = mix(biome, snowCol, snowMask);

        float airportX = smoothstep(${bounds.minX.toFixed(1)}, ${(bounds.minX + 25).toFixed(1)}, vTerrainWorldPos.x)
          * (1.0 - smoothstep(${(bounds.maxX - 30).toFixed(1)}, ${bounds.maxX.toFixed(1)}, vTerrainWorldPos.x));
        float airportZ = smoothstep(${bounds.minZ.toFixed(1)}, ${(bounds.minZ + 30).toFixed(1)}, vTerrainWorldPos.z)
          * (1.0 - smoothstep(${(bounds.maxZ - 30).toFixed(1)}, ${bounds.maxZ.toFixed(1)}, vTerrainWorldPos.z));
        float airportElevMask = 1.0 - smoothstep(8.0, 26.0, abs(elev - ${baseElev.toFixed(1)}));
        vec3 turf = mix(pow(${v3(pal.turfA)}, vec3(2.2)), pow(${v3(pal.turfB)}, vec3(2.2)), nFine);
        biome = mix(biome, turf, airportX * airportZ * airportElevMask * 0.88);

        ${
          regionalTheme === 'il_judean'
            ? `
        // Warm terraced Jerusalem limestone palette (#E5D9C3 - #D6C7AE) with olive scrub
        vec3 jerStoneLight = pow(vec3(0.898, 0.851, 0.765), vec3(2.2));
        vec3 jerStoneWarm = pow(vec3(0.839, 0.780, 0.682), vec3(2.2));
        vec3 oliveScrub = pow(vec3(0.32, 0.36, 0.22), vec3(2.2));
        float terraceBand = smoothstep(0.35, 0.65, fract(elev * 0.085 + nMacro * 1.4));
        vec3 jerBase = mix(jerStoneWarm, jerStoneLight, terraceBand * 0.65 + nFine * 0.35);
        float scrubMask = (1.0 - smoothstep(0.08, 0.22, slope)) * smoothstep(0.45, 0.78, nMed);
        biome = mix(biome, mix(jerBase, oliveScrub, scrubMask * 0.34), 0.76);
        `
            : regionalTheme === 'il_dead_sea'
              ? `
        // Crystalline white salt-rimmed shoreline around the Dead Sea (-430m)
        float saltRim = (1.0 - smoothstep(-434.0, -408.0, elev)) * smoothstep(-445.0, -428.0, elev);
        vec3 saltCol = pow(vec3(0.95, 0.96, 0.94), vec3(2.2));
        biome = mix(biome, saltCol, saltRim * (0.72 + nFine * 0.28));
        `
              : regionalTheme === 'il_eilat'
                ? `
        // Red Sea rose-granite peaks framing the Gulf of Aqaba
        vec3 graniteRose = pow(vec3(0.62, 0.34, 0.25), vec3(2.2));
        biome = mix(biome, graniteRose * (0.8 + 0.35 * triRockGrain), rockMask * 0.62);
        `
                : regionalTheme === 'eu_atlantic'
                  ? `
        // Western Europe rolling emerald lowlands + dramatic white Dover/Normandy chalk cliffs
        vec3 chalkCliff = pow(vec3(0.92, 0.91, 0.87), vec3(2.2));
        vec3 atlanticGreen = pow(vec3(0.24, 0.42, 0.20), vec3(2.2));
        float chalkMask = rockMask * (1.0 - smoothstep(18.0, 95.0, elev));
        biome = mix(biome, atlanticGreen * (0.82 + 0.3 * nMacro), (1.0 - rockMask) * 0.48);
        biome = mix(biome, chalkCliff, chalkMask * 0.78);
        `
                  : regionalTheme === 'eu_med'
                    ? `
        // Mediterranean ochre limestone, warm terracotta dry hills & cypress/olive scrub
        vec3 medOchre = pow(vec3(0.76, 0.63, 0.45), vec3(2.2));
        vec3 medOlive = pow(vec3(0.30, 0.37, 0.21), vec3(2.2));
        float scrub = smoothstep(0.42, 0.78, nMed) * (1.0 - rockMask);
        biome = mix(biome, mix(medOchre, medOlive, scrub * 0.45), 0.56);
        `
                    : regionalTheme === 'eu_alpine'
                      ? `
        // Alpine dark conifer slopes rising sharply into crisp grey granite & bright snowline
        vec3 alpinePine = pow(vec3(0.12, 0.24, 0.14), vec3(2.2));
        vec3 alpineSnow = pow(vec3(0.94, 0.96, 0.99), vec3(2.2));
        float pineBand = (1.0 - rockMask) * (1.0 - smoothstep(260.0, 480.0, elev));
        float crispSnow = smoothstep(380.0, 520.0, elev + nMacro * 60.0) * (1.0 - smoothstep(0.42, 0.65, slope));
        biome = mix(biome, alpinePine, pineBand * 0.58);
        biome = mix(biome, alpineSnow, crispSnow * 0.85);
        `
                      : regionalTheme === 'eu_nordic'
                        ? `
        // Nordic dark fjord granite cliffs & volcanic basalt highlands
        vec3 basaltDark = pow(vec3(0.19, 0.21, 0.24), vec3(2.2));
        vec3 tundraMoss = pow(vec3(0.26, 0.32, 0.22), vec3(2.2));
        biome = mix(biome, tundraMoss, (1.0 - rockMask) * 0.45);
        biome = mix(biome, basaltDark * (0.8 + 0.35 * triRockGrain), rockMask * 0.72);
        `
                        : regionalTheme === 'eu_eastern'
                          ? `
        // Eastern European broad mossy river plains & golden wheat/meadow patchwork
        vec3 eastMeadow = pow(vec3(0.38, 0.46, 0.24), vec3(2.2));
        vec3 eastGold = pow(vec3(0.64, 0.56, 0.30), vec3(2.2));
        float fieldPatch = smoothstep(0.46, 0.68, fract(nMacro * 3.8 + nMed * 1.6));
        biome = mix(biome, mix(eastMeadow, eastGold, fieldPatch * 0.42), (1.0 - rockMask) * 0.5);
        `
                          : ''
        }

        ${
          cityR > 0
            ? `
        // Multi-scale urban street-grid, concrete sidewalks, intersections, parking pads & pocket parks
        float cDist = length(vTerrainWorldPos.xz - vec2(${cityCX.toFixed(1)}, ${cityCZ.toFixed(1)}));
        float cityCarpet = 1.0 - smoothstep(${(cityR * 0.45).toFixed(1)}, ${(cityR * 1.48).toFixed(1)}, cDist);
        vec2 uGridA = abs(fract(vTerrainWorldPos.xz * 0.015) - 0.5);
        vec2 uGridB = abs(fract(vTerrainWorldPos.xz * 0.005) - 0.5);
        float streetMinor = 1.0 - smoothstep(0.035, 0.068, min(uGridA.x, uGridA.y));
        float avenueMajor = 1.0 - smoothstep(0.025, 0.055, min(uGridB.x, uGridB.y));
        float sidewalk = (1.0 - smoothstep(0.068, 0.115, min(uGridA.x, uGridA.y))) * (1.0 - streetMinor);
        float blockPark = smoothstep(0.76, 0.90, tHash(floor(vTerrainWorldPos.xz * 0.015)));
        vec3 asphaltCol = vec3(0.095, 0.10, 0.11);
        vec3 sidewalkCol = vec3(0.28, 0.275, 0.26);
        vec3 blockPlotCol = mix(vec3(0.18, 0.18, 0.175), vec3(0.11, 0.19, 0.09), blockPark * 0.85);
        vec3 urbanBase = mix(blockPlotCol, sidewalkCol, sidewalk * 0.68);
        urbanBase = mix(urbanBase, asphaltCol, clamp(streetMinor * 0.85 + avenueMajor, 0.0, 1.0));
        biome = mix(biome, urbanBase, cityCarpet * (1.0 - rockMask) * 0.72);
        `
            : ''
        }

        // Patchwork agricultural fields & center-pivot irrigation circles on flat rural plains
        float agAirportMask = airportX * airportZ * airportElevMask;
        float agCityMask = ${cityR > 0 ? 'cityCarpet' : '0.0'};
        float agGentle = (1.0 - smoothstep(0.055, 0.125, slope)) * (1.0 - rockMask) * (1.0 - snowMask);
        float agLowBand = smoothstep(${(isDem ? Math.max(2, baseElev - 60) : 6.0).toFixed(1)}, ${(isDem ? baseElev + 12 : 16.0).toFixed(1)}, elev)
          * (1.0 - smoothstep(${(isDem ? baseElev + 360 : 125.0).toFixed(1)}, ${(isDem ? baseElev + 540 : 175.0).toFixed(1)}, elev));
        float agMask = agGentle * agLowBand * (1.0 - agAirportMask) * (1.0 - agCityMask) * (1.0 - smoothstep(0.55, 0.85, nMega));
        ${
          biome === 'desert'
            ? `agMask *= 0.18;`
            : biome === 'alpine'
              ? `agMask *= 0.42;`
              : hasForest
                ? `agMask *= (1.0 - clamp(blendAmt * 0.9, 0.0, 0.92));`
                : `agMask *= 0.78;`
        }
        if (agMask > 0.02) {
          mat2 agRot = mat2(0.94, 0.34, -0.34, 0.94);
          vec2 agUv = agRot * (vTerrainWorldPos.xz * 0.0024);
          vec2 agCell = floor(agUv);
          vec2 agLocal = fract(agUv);
          float agSeed = tHash(agCell);
          vec3 agGreen = pow(vec3(0.24, 0.39, 0.15), vec3(2.2));
          vec3 agGold = pow(vec3(0.62, 0.50, 0.24), vec3(2.2));
          vec3 agLoam = pow(vec3(0.35, 0.27, 0.19), vec3(2.2));
          vec3 agCol = agSeed < 0.36 ? agGreen : (agSeed < 0.72 ? agGold : agLoam);
          // Furrow striping inside crop fields
          float furrow = sin((agLocal.x * 38.0 + agSeed * 20.0)) * 0.04;
          agCol *= (0.94 + furrow + nFine * 0.08);
          // Subtle field boundary hedgerow
          float hedge = 1.0 - smoothstep(0.025, 0.06, min(min(agLocal.x, 1.0 - agLocal.x), min(agLocal.y, 1.0 - agLocal.y)));
          agCol = mix(agCol, pow(vec3(0.12, 0.19, 0.08), vec3(2.2)), hedge * 0.65);
          // Center-pivot irrigation circles in ~22% of rural cells
          if (agSeed > 0.76) {
            float pivotR = length(agLocal - 0.5);
            float pivotCircle = 1.0 - smoothstep(0.41, 0.45, pivotR);
            vec3 irrGreen = pow(vec3(0.20, 0.44, 0.16), vec3(2.2));
            agCol = mix(agLoam * 1.15, irrGreen * (0.92 + 0.12 * sin(pivotR * 40.0)), pivotCircle);
          }
          biome = mix(biome, agCol, agMask * 0.66);
        }

        // Valley & crevice ambient occlusion subtly grounds gullies and steep cliff toes
        float slopeBaseAo = mix(1.0, 0.76, smoothstep(0.08, 0.32, slope) * smoothstep(0.32, 0.08, tNoise(vTerrainWorldPos.xz * 0.008)));
        float creviceAo = mix(0.84, 1.0, smoothstep(0.18, 0.78, nMacro * 0.55 + nMed * 0.45));
        biome *= slopeBaseAo * creviceAo;

        // Soft drifting cloud shadows synced identically with createCloudLayer()
        vec2 tCloudDrift = vec2(uTime * 0.008, uTime * 0.008 * 0.42);
        float tCloudN = tFbm(vTerrainWorldPos.xz * 0.00068 + tCloudDrift);
        float tCloudThresh = mix(0.76, 0.30, uCloudDensity);
        float tCloudShadow = smoothstep(tCloudThresh, tCloudThresh + 0.22, tCloudN) * smoothstep(0.04, 0.16, uCloudDensity);
        biome *= mix(1.0, 0.60, tCloudShadow * (1.0 - uNightFactor * 0.78));

        diffuseColor.rgb = biome;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        // Anti-tiling macro roughness modulation + damp shoreline gloss
        float wetShore = 1.0 - smoothstep(0.1, 3.8, vTerrainWorldPos.y);
        float macroRough = mix(0.86, 1.08, tFbm(vTerrainWorldPos.xz * 0.0022));
        roughnessFactor = clamp(roughnessFactor * macroRough, 0.42, 0.99);
        roughnessFactor = mix(roughnessFactor, 0.30, wetShore * 0.72);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        // Distance-faded fine detail normal perturbation: sharp low-altitude texture, zero cruise shimmering
        float detailFade = 1.0 - smoothstep(320.0, 2600.0, length(cameraPosition - vTerrainWorldPos));
        if (detailFade > 0.01) {
          float epsN = 0.85;
          float hN0 = tFbm(vTerrainWorldPos.xz * 0.14);
          float hNX = tFbm((vTerrainWorldPos.xz + vec2(epsN, 0.0)) * 0.14);
          float hNZ = tFbm((vTerrainWorldPos.xz + vec2(0.0, epsN)) * 0.14);
          vec3 dWorldN = vec3((hN0 - hNX) * 0.42, 0.0, (hN0 - hNZ) * 0.42) * detailFade;
          vec3 dViewN = normalize(mat3(viewMatrix) * dWorldN + vec3(0.0, 0.0, 1e-5)) * (length(dWorldN) * 0.52);
          normal = normalize(normal + dViewN);
        }`,
      )
      .replace(
        '#include <fog_fragment>',
        `        // Twinkling distant night city-light clusters (keeps > 25 km approaches alive after dusk)
        if (uNightFactor > 0.08) {
          float nL_slope = 1.0 - clamp(vTerrainWorldNorm.y, 0.0, 1.0);
          float nL_flat = 1.0 - smoothstep(0.08, 0.20, nL_slope);
          float nL_dist = length(cameraPosition - vTerrainWorldPos);
          float nL_farBoost = smoothstep(1400.0, 9000.0, nL_dist);
          vec2 nL_cell = floor(vTerrainWorldPos.xz * 0.022);
          float nL_rand = tHash(nL_cell);
          float nL_twinkle = 0.78 + 0.22 * sin(uTime * 2.2 + nL_rand * 91.7);
          float nL_dot = (1.0 - smoothstep(0.08, 0.26, length(fract(vTerrainWorldPos.xz * 0.022) - 0.5))) * nL_twinkle;
          vec3 nL_warm = mix(vec3(1.0, 0.68, 0.30), vec3(0.95, 0.90, 0.78), fract(nL_rand * 17.3));

          float nL_city = 0.0;
          ${
            cityR > 0
              ? `float nL_cDist = length(vTerrainWorldPos.xz - vec2(${cityCX.toFixed(1)}, ${cityCZ.toFixed(1)}));
                 nL_city = 1.0 - smoothstep(${(cityR * 0.38).toFixed(1)}, ${(cityR * 1.55).toFixed(1)}, nL_cDist);`
              : ''
          }
          // Core glowing city avenues + sparse distant rural town/highway dots
          float nL_coreMask = nL_city * step(0.42, nL_rand) * (0.45 + 0.55 * nL_farBoost);
          float nL_ruralCluster = smoothstep(0.68, 0.88, tFbm(vTerrainWorldPos.xz * 0.00055)) * step(0.76, nL_rand) * nL_farBoost;
          float nL_glow = (nL_coreMask * 1.35 + nL_ruralCluster * 0.85) * nL_dot * nL_flat * uNightFactor;
          gl_FragColor.rgb += nL_warm * nL_glow;
        }

        // Volumetric directional horizon-matched aerial perspective + exponential height-based valley mist
        vec3 tViewVec = vTerrainWorldPos - cameraPosition;
        float tDist = length(tViewVec);
        vec3 tViewDir = tViewVec / max(0.0001, tDist);
        vec3 tSunD = normalize(uSunDir);
        float tSunAz = pow(max(dot(tViewDir, tSunD), 0.0), 3.6) * (1.0 - uNightFactor * 0.85);
        float tElevFade = clamp(pow(1.0 - max(tViewDir.y, 0.0), 2.4), 0.0, 1.0);
        vec3 tHazeCol = mix(uZenithColor, uHorizonColor, mix(0.65, 1.0, tElevFade));
        tHazeCol = mix(tHazeCol, mix(uHorizonColor, uSunColor, 0.52), tSunAz * 0.45);
        float tFogAmt = 1.0 - exp(-pow(tDist * uFogDensity, 1.42));

        // Low-lying exponential valley mist separating mountain ridges, hills, and coastlines
        float mistHeight = exp(-max(vTerrainWorldPos.y - uMistBase, 0.0) * 0.011);
        float mistDist = 1.0 - exp(-tDist * 0.00028);
        float mistAmt = mistHeight * mistDist * uMistDensity * (1.0 - uNightFactor * 0.65);

        float totalAtmos = clamp(tFogAmt + mistAmt * (1.0 - tFogAmt * 0.6), 0.0, 1.0);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, tHazeCol, totalAtmos);`,
      );
  };

  // Unique cache key per biome/forest/DEM/region state so Three.js compiles separate shader variants cleanly
  mat.customProgramCacheKey = () =>
    `terrain-v3-${biome}-${regionalTheme}-${isDem ? `dem-${Math.round(baseElev)}-${Math.round(effectiveSnowLine)}` : 'proc'}-${hasForest ? 'forest-' + forestCfg!.canopyColorHex : 'plain'}-${cityR > 0 ? 'city' : 'nocity'}-${Math.round(bounds.maxX)}-${Math.round(bounds.maxZ)}`;
  return mat;
}
