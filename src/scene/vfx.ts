import * as THREE from 'three';
import type { TextureBundle } from './textures';
import type { FlightState } from '../sim/types';

const TRAIL_POINTS = 52;
const MAX_SMOKE = 48;

interface SmokePuff {
  active: boolean;
  life: number;
  maxLife: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  size: number;
}

export interface VFXSystem {
  group: THREE.Group;
  spawnTouchdownSmoke: (pos: THREE.Vector3, intensity: number) => void;
  update: (
    dt: number,
    state: FlightState,
    leftTipWorld: THREE.Vector3,
    rightTipWorld: THREE.Vector3,
    camera: THREE.PerspectiveCamera,
    sunDir: THREE.Vector3,
    nightFactor: number,
  ) => void;
  reset: () => void;
  dispose: () => void;
}

export function createVFXSystem(textures: TextureBundle): VFXSystem {
  const group = new THREE.Group();

  // 1. Wingtip Condensation / Contrail Ribbons (zero-GC ring buffer BufferGeometry)
  const makeTrailLine = () => {
    const positions = new Float32Array(TRAIL_POINTS * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    return { line, geo, positions, mat };
  };

  const leftTrail = makeTrailLine();
  const rightTrail = makeTrailLine();
  group.add(leftTrail.line, rightTrail.line);
  let trailHead = 0;
  let trailAlpha = 0;
  let trailSampleTimer = 0;

  // 2. Pooled Tire Smoke Puff Sprites (InstancedMesh? Use individual pre-allocated billboard pool for soft alpha)
  const puffs: SmokePuff[] = [];
  const puffMeshes: THREE.Sprite[] = [];
  const puffGeoBaseMat = new THREE.SpriteMaterial({
    map: textures.smokePuffMap,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  for (let i = 0; i < MAX_SMOKE; i++) {
    puffs.push({
      active: false,
      life: 0,
      maxLife: 1.5,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      size: 1,
    });
    const sprite = new THREE.Sprite(puffGeoBaseMat.clone());
    sprite.visible = false;
    group.add(sprite);
    puffMeshes.push(sprite);
  }
  let puffCursor = 0;

  // 3. Sun Lens Flare / Glare Sprite
  const flareMat = new THREE.SpriteMaterial({
    map: textures.lensFlareMap,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
  });
  const flareSprite = new THREE.Sprite(flareMat);
  flareSprite.scale.set(2200, 2200, 1);
  flareSprite.renderOrder = 20;
  group.add(flareSprite);

  const _camFwd = new THREE.Vector3();
  const _flarePos = new THREE.Vector3();

  const spawnTouchdownSmoke = (pos: THREE.Vector3, intensity: number) => {
    const count = Math.min(18, Math.max(8, Math.round(intensity * 2.5)));
    for (let i = 0; i < count; i++) {
      const p = puffs[puffCursor];
      const m = puffMeshes[puffCursor];
      puffCursor = (puffCursor + 1) % MAX_SMOKE;

      p.active = true;
      p.life = 0;
      p.maxLife = 1.2 + Math.random() * 0.9;
      const side = i % 2 === 0 ? -1.45 : 1.45;
      p.pos.set(pos.x + side + (Math.random() - 0.5) * 0.8, pos.y - 1.25, pos.z + (Math.random() - 0.5) * 1.4);
      p.vel.set((Math.random() - 0.5) * 4.5 + side * 0.8, 0.8 + Math.random() * 2.1, (Math.random() - 0.5) * 4.5);
      p.size = 1.8 + Math.random() * 1.6;
      m.position.copy(p.pos);
      m.visible = true;
    }
  };

  const reset = () => {
    trailAlpha = 0;
    leftTrail.mat.opacity = 0;
    rightTrail.mat.opacity = 0;
    for (let i = 0; i < MAX_SMOKE; i++) {
      puffs[i].active = false;
      puffMeshes[i].visible = false;
    }
  };

  const update = (
    dt: number,
    state: FlightState,
    leftTipWorld: THREE.Vector3,
    rightTipWorld: THREE.Vector3,
    camera: THREE.PerspectiveCamera,
    sunDir: THREE.Vector3,
    nightFactor: number,
  ) => {
    // Wingtip vortices activate cleanly at high G load, steep banking, or high speed/altitude
    const vortexTrigger =
      !state.onGround &&
      (state.gLoad > 1.75 || state.airspeedMs > 72 || Math.abs(state.bankDeg) > 42 || state.position.y > 420);
    const targetAlpha = vortexTrigger ? 0.52 : 0.0;
    trailAlpha = THREE.MathUtils.lerp(trailAlpha, targetAlpha, Math.min(1, dt * 4.5));

    trailSampleTimer += dt;
    if (trailSampleTimer >= 0.025) {
      trailSampleTimer = 0;
      // Shift trail positions back (zero allocation)
      for (let i = TRAIL_POINTS - 1; i > 0; i--) {
        const i3 = i * 3;
        const p3 = (i - 1) * 3;
        leftTrail.positions[i3] = leftTrail.positions[p3];
        leftTrail.positions[i3 + 1] = leftTrail.positions[p3 + 1];
        leftTrail.positions[i3 + 2] = leftTrail.positions[p3 + 2];
        rightTrail.positions[i3] = rightTrail.positions[p3];
        rightTrail.positions[i3 + 1] = rightTrail.positions[p3 + 1];
        rightTrail.positions[i3 + 2] = rightTrail.positions[p3 + 2];
      }
      leftTrail.positions[0] = leftTipWorld.x;
      leftTrail.positions[1] = leftTipWorld.y;
      leftTrail.positions[2] = leftTipWorld.z;
      rightTrail.positions[0] = rightTipWorld.x;
      rightTrail.positions[1] = rightTipWorld.y;
      rightTrail.positions[2] = rightTipWorld.z;

      if (trailHead === 0) {
        // Initialize full ribbon on very first frame to prevent line jumping to (0,0,0)
        for (let i = 1; i < TRAIL_POINTS; i++) {
          const i3 = i * 3;
          leftTrail.positions[i3] = leftTipWorld.x;
          leftTrail.positions[i3 + 1] = leftTipWorld.y;
          leftTrail.positions[i3 + 2] = leftTipWorld.z;
          rightTrail.positions[i3] = rightTipWorld.x;
          rightTrail.positions[i3 + 1] = rightTipWorld.y;
          rightTrail.positions[i3 + 2] = rightTipWorld.z;
        }
        trailHead = 1;
      }

      leftTrail.geo.attributes.position.needsUpdate = true;
      rightTrail.geo.attributes.position.needsUpdate = true;
    }

    leftTrail.mat.opacity = trailAlpha;
    rightTrail.mat.opacity = trailAlpha;

    // Update smoke puff particle pool
    for (let i = 0; i < MAX_SMOKE; i++) {
      const p = puffs[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        puffMeshes[i].visible = false;
        continue;
      }
      const t = p.life / p.maxLife;
      p.pos.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(Math.max(0, 1 - dt * 1.8));
      const m = puffMeshes[i];
      m.position.copy(p.pos);
      const scale = p.size * (1 + t * 2.8);
      m.scale.set(scale, scale, 1);
      m.material.opacity = (1 - t) * (1 - t) * 0.65;
    }

    // Update sun lens flare when camera faces toward the sun
    camera.getWorldDirection(_camFwd);
    const sunDot = _camFwd.dot(sunDir);
    const flareStrength = Math.max(0, (sunDot - 0.55) / 0.45);
    const aboveHorizon = Math.max(0, Math.min(1, (sunDir.y + 0.02) / 0.14));
    const opacity = flareStrength * flareStrength * 0.68 * aboveHorizon * (1 - nightFactor);
    flareSprite.visible = opacity > 0.01;
    if (flareSprite.visible) {
      _flarePos.copy(camera.position).addScaledVector(sunDir, 3800);
      flareSprite.position.copy(_flarePos);
      flareMat.opacity = opacity;
    }
  };

  const dispose = () => {
    leftTrail.geo.dispose();
    leftTrail.mat.dispose();
    rightTrail.geo.dispose();
    rightTrail.mat.dispose();
    puffGeoBaseMat.dispose();
    for (const m of puffMeshes) m.material.dispose();
    flareMat.dispose();
  };

  return { group, spawnTouchdownSmoke, update, reset, dispose };
}
