import * as THREE from 'three';
import type { AircraftSpec } from '../data/aircraftFleet';
import { createLiveryTexture, createWingLiveryTexture, type TextureBundle } from './textures';
import type { FlightState } from '../sim/types';

export interface AircraftRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  propGroup: THREE.Group;
  propBlurMesh: THREE.Mesh;
  leftAileron: THREE.Group;
  rightAileron: THREE.Group;
  leftFlap: THREE.Group;
  rightFlap: THREE.Group;
  elevatorGroup: THREE.Group;
  rudderGroup: THREE.Group;
  noseGear: THREE.Group;
  leftMainGear: THREE.Group;
  rightMainGear: THREE.Group;
  wheels: THREE.Mesh[];
  fanDiscs: THREE.Mesh[];
  navStrobeLeft: THREE.Mesh;
  navStrobeRight: THREE.Mesh;
  tailBeacon: THREE.Mesh;
  dorsalBeacon: THREE.Mesh;
  cockpitAnchor: THREE.Object3D;
  wingCamAnchor: THREE.Object3D;
  leftWingtipAnchor: THREE.Object3D;
  rightWingtipAnchor: THREE.Object3D;
  contactShadow: THREE.Mesh;
  updateVisuals: (state: FlightState, elapsedSec: number, nightFactor: number, groundY: number) => void;
  dispose: () => void;
}

/** Build a swept, tapered NACA-profile wing slab with proper outward winding */
function buildTaperedWingHalf(
  side: 1 | -1,
  halfSpan: number,
  rootChord: number,
  tipChord: number,
  rootThick: number,
  tipThick: number,
  sweepBack: number,
): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(halfSpan, 1, 1, 12, 1, 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const rawX = pos.getX(i);
    const rawY = pos.getY(i);
    const rawZ = pos.getZ(i);
    const t = (rawX + halfSpan * 0.5) / halfSpan;
    const chord = THREE.MathUtils.lerp(rootChord, tipChord, t);
    const thick = THREE.MathUtils.lerp(rootThick, tipThick, t);
    const zNorm = rawZ + 0.5;
    const profile = Math.sin(Math.pow(zNorm, 0.68) * Math.PI);
    const yFinal = rawY * thick * profile + profile * thick * 0.12;
    const zFinal = zNorm * chord + t * sweepBack;
    const xFinal = side * (t * halfSpan);
    pos.setXYZ(i, xFinal, yFinal, zFinal);
  }
  if (side < 0) {
    const idx = geo.index;
    if (idx) {
      for (let i = 0; i < idx.count; i += 3) {
        const b = idx.getX(i + 1);
        const c = idx.getX(i + 2);
        idx.setX(i + 1, c);
        idx.setX(i + 2, b);
      }
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Parametric procedural 3D airframe builder covering all 16 fleet silhouettes:
 * - Single props (high-wing C172, low-wing PA-28/DA40/SR22T)
 * - Turboprop (PC-12 NGX with T-tail)
 * - Rear-mounted twin jets (Phenom 300, Challenger 350, Gulfstream G650ER)
 * - Regional & narrow-body twinjets (E175, A320neo sharklets, 737 MAX 8 split-scimitars)
 * - Wide-bodies & superjumbos (787, A350-900, 777-300ER, 747-8 hump, A380-800 double-deck!)
 */
export function createAircraft(textures: TextureBundle, spec: AircraftSpec): AircraftRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const halfL = spec.length * 0.5;
  const r = spec.fuselageRadius;
  const halfSpan = spec.wingspan * 0.5;
  const isProp = spec.engineType === 'prop' || spec.engineType === 'turboprop';
  const isWideBody = spec.fuselageRadius >= 2.6;
  const isJet = !isProp;

  // Dynamic per-aircraft PBR livery textures (disposed cleanly on swap!)
  const fuseMap = createLiveryTexture(textures.anisotropy, spec);
  const wingMap = createWingLiveryTexture(textures.anisotropy, spec);

  const fuselageMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: fuseMap,
    roughnessMap: textures.fuselageRoughness,
    bumpMap: textures.fuselageBump,
    bumpScale: isWideBody ? 0.04 : 0.018,
    roughness: spec.liveryColors.roughness,
    metalness: spec.liveryColors.metalness,
    clearcoat: 0.9,
    clearcoatRoughness: 0.14,
  });

  const wingMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: wingMap,
    roughnessMap: textures.wingRoughness,
    bumpMap: textures.wingBump,
    bumpScale: 0.014,
    roughness: 0.42,
    metalness: 0.2,
    clearcoat: 0.85,
    clearcoatRoughness: 0.18,
  });

  const primaryTrimMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(spec.liveryColors.stripePrimary),
    roughness: 0.32,
    metalness: 0.34,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  });

  const accentTrimMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(spec.liveryColors.stripeAccent),
    roughness: 0.28,
    metalness: 0.24,
    clearcoat: 0.9,
  });

  const tailMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(spec.liveryColors.tail),
    roughness: 0.32,
    metalness: 0.28,
    clearcoat: 0.88,
  });

  const nacelleMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(spec.liveryColors.nacelle),
    roughness: 0.32,
    metalness: 0.36,
    clearcoat: 0.88,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd9e1ea,
    metalness: 0.92,
    roughness: 0.18,
  });

  const matteDarkMat = new THREE.MeshStandardMaterial({
    color: 0x161b22,
    metalness: 0.24,
    roughness: 0.84,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x141619,
    metalness: 0.04,
    roughness: 0.92,
  });

  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: isJet ? 0x0b1a2b : 0x1d354d,
    metalness: isJet ? 0.45 : 0.12,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    transparent: !isJet,
    opacity: isJet ? 1.0 : 0.54,
    depthWrite: isJet,
    side: THREE.DoubleSide,
  });

  const pfdMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.cockpitPfdMap,
    emissive: 0xffffff,
    emissiveMap: textures.cockpitPfdMap,
    emissiveIntensity: 1.15,
    roughness: 0.25,
  });

  // 1. Sculpted Fuselage Profile (nose at -Z, tail at +Z)
  const nosePts = isProp
    ? [
        new THREE.Vector2(0.0, -halfL),
        new THREE.Vector2(r * 0.42, -halfL + spec.length * 0.025),
        new THREE.Vector2(r * 0.78, -halfL + spec.length * 0.09),
        new THREE.Vector2(r * 0.96, -halfL + spec.length * 0.19),
        new THREE.Vector2(r, -halfL + spec.length * 0.34),
      ]
    : [
        new THREE.Vector2(0.0, -halfL),
        new THREE.Vector2(r * 0.38, -halfL + spec.length * 0.02),
        new THREE.Vector2(r * 0.76, -halfL + spec.length * 0.065),
        new THREE.Vector2(r * 0.98, -halfL + spec.length * 0.125),
        new THREE.Vector2(r, -halfL + spec.length * 0.22),
      ];

  const fuseProfile = [
    ...nosePts,
    new THREE.Vector2(r, halfL * 0.34),
    new THREE.Vector2(r * 0.88, halfL * 0.54),
    new THREE.Vector2(r * 0.64, halfL * 0.74),
    new THREE.Vector2(r * 0.36, halfL * 0.90),
    new THREE.Vector2(r * 0.14, halfL * 0.98),
    new THREE.Vector2(0.0, halfL),
  ];

  const fuseGeo = new THREE.LatheGeometry(fuseProfile, isWideBody ? 32 : 24);
  fuseGeo.rotateX(Math.PI / 2);
  // Subtle cross-section ovalness (A380 slightly taller for double deck)
  const yScale = spec.upperDeckStyle === 'full' ? 1.18 : isWideBody ? 1.04 : 1.04;
  fuseGeo.scale(0.95, yScale, 1.0);
  const fuseMesh = new THREE.Mesh(fuseGeo, fuselageMat);
  fuseMesh.castShadow = true;
  fuseMesh.receiveShadow = true;
  bodyGroup.add(fuseMesh);

  // Iconic Upper-Deck Lobe: Boeing 747-8 'hump' OR Airbus A380-800 'full' double-deck crown
  if (spec.hasUpperDeck && spec.upperDeckStyle === 'hump') {
    const humpGeo = new THREE.SphereGeometry(r * 0.82, 24, 16);
    humpGeo.scale(0.84, 0.62, 3.65);
    const hump = new THREE.Mesh(humpGeo, fuselageMat);
    hump.position.set(0, r * 0.58, -halfL * 0.36);
    hump.castShadow = true;
    bodyGroup.add(hump);
  } else if (spec.hasUpperDeck && spec.upperDeckStyle === 'full') {
    const deckGeo = new THREE.CapsuleGeometry(r * 0.78, spec.length * 0.54, 10, 20);
    deckGeo.rotateX(Math.PI / 2);
    deckGeo.scale(0.94, 0.72, 1.0);
    const deck = new THREE.Mesh(deckGeo, fuselageMat);
    deck.position.set(0, r * 0.52, -halfL * 0.04);
    deck.castShadow = true;
    bodyGroup.add(deck);
  }

  // Wing-to-body belly fairing bulge on jets/airliners
  if (isJet) {
    const fairingGeo = new THREE.SphereGeometry(r * 0.96, 18, 12);
    fairingGeo.scale(1.06, 0.42, isWideBody ? 2.8 : 2.3);
    const fairing = new THREE.Mesh(fairingGeo, primaryTrimMat);
    fairing.position.set(0, -r * 0.76, -halfL * 0.02);
    bodyGroup.add(fairing);
  }

  // 2. Cockpit Glazing & Interior
  if (spec.engineType === 'prop') {
    const tub = new THREE.Mesh(
      new THREE.BoxGeometry(r * 1.15, r * 0.45, spec.length * 0.25),
      matteDarkMat,
    );
    tub.position.set(0, r * 0.34, -spec.length * 0.04);
    bodyGroup.add(tub);

    const dash = new THREE.Mesh(
      new THREE.BoxGeometry(r * 1.12, r * 0.42, spec.length * 0.045),
      matteDarkMat,
    );
    dash.position.set(0, r * 0.58, -spec.length * 0.155);
    bodyGroup.add(dash);

    const pfd = new THREE.Mesh(new THREE.PlaneGeometry(r * 0.98, r * 0.34), pfdMat);
    pfd.position.set(0, r * 0.6, -spec.length * 0.13);
    pfd.rotation.x = -0.14;
    bodyGroup.add(pfd);

    const canopyGeo = new THREE.SphereGeometry(r * 0.9, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52);
    canopyGeo.scale(0.92, 0.84, (spec.length * 0.22) / r);
    const canopy = new THREE.Mesh(canopyGeo, canopyMat);
    canopy.position.set(0, r * 0.45, -spec.length * 0.03);
    canopy.renderOrder = 3;
    bodyGroup.add(canopy);
  } else {
    // Sleek dark glazed flight-deck wrap on turboprops & airliners
    const windGeo = new THREE.SphereGeometry(r * 0.84, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.44);
    windGeo.scale(0.95, 0.65, 1.42);
    const wind = new THREE.Mesh(windGeo, canopyMat);
    wind.position.set(
      0,
      spec.hasUpperDeck && spec.upperDeckStyle === 'hump' ? r * 0.82 : r * 0.42,
      -halfL + spec.length * (spec.upperDeckStyle === 'hump' ? 0.19 : 0.105),
    );
    wind.rotation.x = 0.22;
    bodyGroup.add(wind);
  }

  // 3. Nose Spinner + Propeller (for Piston & Turboprop aircraft)
  const propGroup = new THREE.Group();
  const propBlurMat = new THREE.MeshBasicMaterial({
    map: textures.propBlurMap,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const propBlurMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), propBlurMat);

  if (isProp) {
    const pScale = spec.engineType === 'turboprop' ? 1.32 : 1.0;
    propGroup.position.set(0, 0, -halfL);
    bodyGroup.add(propGroup);

    const spinnerGeo = new THREE.ConeGeometry(r * 0.42, r * 1.15, 20);
    spinnerGeo.rotateX(-Math.PI / 2);
    const spinner = new THREE.Mesh(spinnerGeo, chromeMat);
    spinner.position.z = -r * 0.52;
    spinner.castShadow = true;
    propGroup.add(spinner);

    const bladeCount = spec.engineType === 'turboprop' ? 4 : 3;
    const bladeLen = r * 1.72 * pScale;
    const bladeGeo = new THREE.BoxGeometry(r * 0.18, bladeLen, r * 0.04);
    const tipGeo = new THREE.BoxGeometry(r * 0.19, bladeLen * 0.12, r * 0.045);
    for (let i = 0; i < bladeCount; i++) {
      const wrap = new THREE.Group();
      wrap.rotation.z = (i * Math.PI * 2) / bladeCount;
      const b = new THREE.Mesh(bladeGeo, matteDarkMat);
      b.position.set(0, bladeLen * 0.54, -r * 0.16);
      b.rotation.y = 0.32;
      wrap.add(b);
      const t = new THREE.Mesh(tipGeo, accentTrimMat);
      t.position.set(0, bladeLen * 1.02, -r * 0.16);
      t.rotation.y = 0.32;
      wrap.add(t);
      propGroup.add(wrap);
    }

    const discSize = bladeLen * 2.15;
    propBlurMesh.geometry.dispose();
    propBlurMesh.geometry = new THREE.PlaneGeometry(discSize, discSize);
    propBlurMesh.position.set(0, 0, -halfL - r * 0.22);
    bodyGroup.add(propBlurMesh);
  } else {
    propBlurMesh.visible = false;
  }

  // 4. Swept Airfoil Wings + Struts + Wingtips + Articulated Control Surfaces
  const rootChord = spec.wingAreaM2 / (spec.wingspan * 0.72);
  const tipChord = rootChord * (isWideBody ? 0.28 : isJet ? 0.34 : 0.54);
  const rootThick = rootChord * 0.135;
  const tipThick = tipChord * 0.105;
  const wingHalf = Math.max(2.2, halfSpan - r * 0.72);
  const sweepBack = Math.tan((spec.wingSweepDeg * Math.PI) / 180) * wingHalf;
  const dihedralRad = (spec.wingDihedralDeg * Math.PI) / 180;
  const wingY = spec.wingPosition === 'high' ? r * 0.78 : -r * (isJet ? 0.52 : 0.38);
  const wingZ = -halfL * (isJet ? 0.22 : 0.18);

  const fanDiscs: THREE.Mesh[] = [];

  const createTurbofanNacelle = (radius: number, len: number) => {
    const ng = new THREE.Group();
    const shell = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius * 0.92, len, 20, 1, true),
      nacelleMat,
    );
    shell.rotation.x = Math.PI / 2;
    shell.castShadow = true;
    ng.add(shell);

    const lip = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * 0.11, 10, 22), chromeMat);
    lip.position.z = -len * 0.5;
    ng.add(lip);

    const fan = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.9, 18), matteDarkMat);
    fan.position.z = -len * 0.42;
    fan.rotation.y = Math.PI;
    ng.add(fan);
    fanDiscs.push(fan);

    const hub = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.25, radius * 0.45, 12), chromeMat);
    hub.rotation.x = -Math.PI / 2;
    hub.position.z = -len * 0.48;
    ng.add(hub);

    const exhaust = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.58, radius * 0.44, len * 0.45, 16),
      matteDarkMat,
    );
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.z = len * 0.55;
    ng.add(exhaust);

    return ng;
  };

  const buildWingSide = (side: 1 | -1) => {
    const wingWrap = new THREE.Group();
    wingWrap.position.set(side * (r * 0.72), wingY, wingZ);
    wingWrap.rotation.z = side * dihedralRad;

    const geo = buildTaperedWingHalf(side, wingHalf, rootChord, tipChord, rootThick, tipThick, sweepBack);
    const mesh = new THREE.Mesh(geo, wingMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    wingWrap.add(mesh);

    // High-wing strut for Cessna 172
    if (spec.wingPosition === 'high') {
      const strutLen = Math.hypot(wingHalf * 0.44, r * 1.15);
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, strutLen, 0.14), primaryTrimMat);
      strut.position.set(side * (wingHalf * 0.23), -r * 0.58, rootChord * 0.36);
      strut.rotation.z = side * 0.72;
      wingWrap.add(strut);
    }

    // Wingtip devices: none | winglet | sharklet | split-scimitar | raked
    const tipZ = sweepBack + tipChord * 0.52;
    if (spec.wingtipType === 'winglet' || spec.wingtipType === 'sharklet') {
      const wH = tipChord * (spec.wingtipType === 'sharklet' ? 1.55 : 1.15);
      const wlet = new THREE.Mesh(
        new THREE.BoxGeometry(Math.max(0.07, tipChord * 0.08), wH, tipChord * 0.65),
        spec.wingtipType === 'sharklet' ? accentTrimMat : tailMat,
      );
      wlet.position.set(side * (wingHalf + tipChord * 0.04), wH * 0.46, tipZ);
      wlet.rotation.z = side * -0.22;
      wlet.rotation.x = -0.26;
      wlet.castShadow = true;
      wingWrap.add(wlet);
    } else if (spec.wingtipType === 'split-scimitar') {
      const upTip = new THREE.Mesh(
        new THREE.BoxGeometry(tipChord * 0.09, tipChord * 1.45, tipChord * 0.6),
        accentTrimMat,
      );
      upTip.position.set(side * (wingHalf + tipChord * 0.05), tipChord * 0.66, tipZ);
      upTip.rotation.z = side * -0.24;
      upTip.rotation.x = -0.22;
      wingWrap.add(upTip);
      const dnTip = new THREE.Mesh(
        new THREE.BoxGeometry(tipChord * 0.07, tipChord * 0.75, tipChord * 0.45),
        primaryTrimMat,
      );
      dnTip.position.set(side * (wingHalf + tipChord * 0.02), -tipChord * 0.34, tipZ + tipChord * 0.08);
      dnTip.rotation.z = side * 0.28;
      wingWrap.add(dnTip);
    } else if (spec.wingtipType === 'raked') {
      const rake = new THREE.Mesh(
        new THREE.BoxGeometry(tipChord * 1.4, tipThick * 0.55, tipChord * 0.62),
        wingMat,
      );
      rake.position.set(side * (wingHalf + tipChord * 0.6), tipThick * 0.2, tipZ + tipChord * 0.35);
      rake.rotation.y = side * -0.68;
      wingWrap.add(rake);
    }

    // Underwing Turbofans (2 or 4 engines!)
    if (spec.engineType === 'underwing-turbofan') {
      const nacRad = Math.max(0.68, r * (spec.engineCount === 4 ? 0.36 : 0.46));
      const nacLen = nacRad * 2.75;
      const fracList = spec.engineCount === 4 ? [0.30, 0.58] : [0.33];
      for (const f of fracList) {
        const ex = side * (wingHalf * f);
        const ez = sweepBack * f + rootChord * 0.1 - nacLen * 0.22;
        const ey = -nacRad * 1.25 - rootThick * 0.3;
        const pylon = new THREE.Mesh(
          new THREE.BoxGeometry(nacRad * 0.34, nacRad * 1.15, nacLen * 0.58),
          primaryTrimMat,
        );
        pylon.position.set(ex, ey + nacRad * 0.85, ez + nacLen * 0.18);
        wingWrap.add(pylon);
        const nac = createTurbofanNacelle(nacRad, nacLen);
        nac.position.set(ex, ey, ez);
        wingWrap.add(nac);
      }
    }

    // Articulated Flaps & Ailerons
    const sweepRad = Math.atan2(sweepBack, wingHalf);
    const flapPivot = new THREE.Group();
    const flapX = wingHalf * 0.29;
    flapPivot.position.set(
      side * flapX,
      -0.02,
      sweepBack * 0.29 + THREE.MathUtils.lerp(rootChord, tipChord, 0.29) * 0.86,
    );
    flapPivot.rotation.y = side * -sweepRad;
    const flapMesh = new THREE.Mesh(
      new THREE.BoxGeometry(wingHalf * 0.38, Math.max(0.06, rootThick * 0.22), rootChord * 0.22),
      wingMat,
    );
    flapMesh.position.z = rootChord * 0.11;
    flapPivot.add(flapMesh);
    wingWrap.add(flapPivot);

    const aileronPivot = new THREE.Group();
    const ailX = wingHalf * 0.74;
    aileronPivot.position.set(
      side * ailX,
      0,
      sweepBack * 0.74 + THREE.MathUtils.lerp(rootChord, tipChord, 0.74) * 0.86,
    );
    aileronPivot.rotation.y = side * -sweepRad;
    const aileronMesh = new THREE.Mesh(
      new THREE.BoxGeometry(wingHalf * 0.34, Math.max(0.055, tipThick * 0.38), tipChord * 0.28),
      primaryTrimMat,
    );
    aileronMesh.position.z = tipChord * 0.14;
    aileronPivot.add(aileronMesh);
    wingWrap.add(aileronPivot);

    // Wingtip Nav/Strobe Light
    const navMat = new THREE.MeshStandardMaterial({
      color: side < 0 ? 0xff2b2b : 0x22e564,
      emissive: side < 0 ? 0xff2b2b : 0x22e564,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });
    const navSize = Math.max(0.095, r * 0.12);
    const navMesh = new THREE.Mesh(new THREE.SphereGeometry(navSize, 10, 10), navMat);
    navMesh.position.set(side * (wingHalf + 0.1), tipThick * 0.3, sweepBack + tipChord * 0.28);
    wingWrap.add(navMesh);

    const tipAnchor = new THREE.Object3D();
    tipAnchor.position.set(side * (wingHalf + 0.15), tipChord * 0.45, sweepBack + tipChord * 0.68);
    wingWrap.add(tipAnchor);

    bodyGroup.add(wingWrap);
    return { flapPivot, aileronPivot, navMesh, tipAnchor };
  };

  const leftWing = buildWingSide(-1);
  const rightWing = buildWingSide(1);

  // Rear-fuselage twin jets (Phenom 300, Challenger 350, Gulfstream G650ER)
  if (spec.engineType === 'twin-rear-jet') {
    const nacRad = Math.max(0.36, r * 0.44);
    const nacLen = nacRad * 4.2;
    for (const side of [-1, 1]) {
      const pylon = new THREE.Mesh(
        new THREE.BoxGeometry(r * 0.72, nacRad * 0.42, nacLen * 0.48),
        primaryTrimMat,
      );
      pylon.position.set(side * (r * 0.96), r * 0.26, halfL * 0.48);
      bodyGroup.add(pylon);
      const nac = createTurbofanNacelle(nacRad, nacLen);
      nac.position.set(side * (r * 1.46), r * 0.28, halfL * 0.46);
      bodyGroup.add(nac);
    }
  }

  // 5. Vertical Fin + Horizontal Stabilizer (Conventional vs T-Tail) + Rudder/Elevator
  const finH = spec.wingspan * (isWideBody ? 0.17 : 0.165);
  const finRoot = spec.length * 0.18;
  const finTip = finRoot * 0.42;
  const finThick = Math.max(0.11, r * 0.14);

  const vFinShape = new THREE.Shape();
  vFinShape.moveTo(0, 0);
  vFinShape.lineTo(finRoot, 0);
  vFinShape.lineTo(finRoot * 0.85, finH);
  vFinShape.lineTo(finRoot * 0.85 - finTip, finH);
  vFinShape.closePath();

  const vFinGeo = new THREE.ExtrudeGeometry(vFinShape, {
    depth: finThick,
    bevelEnabled: true,
    bevelThickness: finThick * 0.22,
    bevelSize: finThick * 0.15,
    bevelSegments: 2,
  });
  vFinGeo.rotateY(-Math.PI / 2);
  const vFin = new THREE.Mesh(vFinGeo, tailMat);
  vFin.position.set(finThick * 0.5, r * 0.35, halfL * 0.92);
  vFin.castShadow = true;
  bodyGroup.add(vFin);

  const finStripe = new THREE.Mesh(
    new THREE.BoxGeometry(finThick * 1.5, finH * 0.14, finTip * 1.35),
    accentTrimMat,
  );
  finStripe.position.set(0, r * 0.35 + finH * 0.78, halfL * 0.74);
  bodyGroup.add(finStripe);

  const rudderGroup = new THREE.Group();
  rudderGroup.position.set(0, r * 0.35, halfL * 0.94);
  const rudderMesh = new THREE.Mesh(
    new THREE.BoxGeometry(finThick * 0.78, finH * 0.92, finRoot * 0.34),
    wingMat,
  );
  rudderMesh.position.set(0, finH * 0.48, finRoot * 0.17);
  rudderGroup.add(rudderMesh);
  bodyGroup.add(rudderGroup);

  const hStabSpan = spec.wingspan * 0.33;
  const hStabY = spec.tailType === 't-tail' ? r * 0.35 + finH * 0.96 : r * 0.24;
  const hStabZ = spec.tailType === 't-tail' ? halfL * 0.92 - finTip * 0.4 : halfL * 0.78;
  const hStabChord = Math.max(0.85, hStabSpan * 0.24);
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(hStabSpan, Math.max(0.09, r * 0.11), hStabChord), wingMat);
  hStab.position.set(0, hStabY, hStabZ);
  hStab.castShadow = true;
  bodyGroup.add(hStab);

  const elevatorGroup = new THREE.Group();
  elevatorGroup.position.set(0, hStabY, hStabZ + hStabChord * 0.5);
  const elevMesh = new THREE.Mesh(
    new THREE.BoxGeometry(hStabSpan * 0.94, Math.max(0.065, r * 0.08), hStabChord * 0.38),
    primaryTrimMat,
  );
  elevMesh.position.z = hStabChord * 0.19;
  elevatorGroup.add(elevMesh);
  bodyGroup.add(elevatorGroup);

  // Beacons
  const beaconSize = Math.max(0.085, r * 0.11);
  const tailBeacon = new THREE.Mesh(
    new THREE.SphereGeometry(beaconSize, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 2.0 }),
  );
  tailBeacon.position.set(0, r * 0.25, halfL);
  bodyGroup.add(tailBeacon);

  const dorsalBeacon = new THREE.Mesh(
    new THREE.SphereGeometry(beaconSize * 1.15, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xff2222, emissive: 0xff2222, emissiveIntensity: 2.6 }),
  );
  dorsalBeacon.position.set(0, r * 0.35 + finH + beaconSize, halfL * 0.72);
  bodyGroup.add(dorsalBeacon);

  // 6. Landing Gear (Scaled cleanly so wheels sit exactly on runway at spec.gearHeightM!)
  const wheels: THREE.Mesh[] = [];
  const wheelR = Math.max(0.24, spec.gearHeightM * 0.145);
  const wheelW = Math.max(0.14, wheelR * 0.62);
  const hasPants = !spec.retractableGear && (spec.id === 'sr22t' || spec.id === 'pa28' || spec.id === 'da40');
  const strutLen = Math.max(0.55, spec.gearHeightM - r * 0.72 - wheelR);

  const makeWheelBogie = (double: boolean) => {
    const g = new THREE.Group();
    const xs = double ? [-wheelW * 0.85, wheelW * 0.85] : [0];
    for (const ox of xs) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(wheelR, wheelR, wheelW, 14), tireMat);
      w.rotation.z = Math.PI / 2;
      w.position.x = ox;
      w.castShadow = true;
      wheels.push(w);
      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(wheelR * 0.46, wheelR * 0.46, wheelW + 0.02, 10),
        chromeMat,
      );
      hub.rotation.z = Math.PI / 2;
      w.add(hub);
      g.add(w);
    }
    if (hasPants) {
      const pant = new THREE.Mesh(new THREE.SphereGeometry(wheelR * 1.15, 12, 8), fuselageMat);
      pant.scale.set(0.75, 0.72, 1.85);
      pant.position.set(0, wheelR * 0.18, wheelR * 0.35);
      g.add(pant);
    }
    return g;
  };

  const noseGear = new THREE.Group();
  noseGear.position.set(0, -r * 0.68, -halfL * 0.64);
  const nStrut = new THREE.Mesh(new THREE.CylinderGeometry(wheelR * 0.18, wheelR * 0.16, strutLen, 8), chromeMat);
  nStrut.position.y = -strutLen * 0.5;
  noseGear.add(nStrut);
  const nWheel = makeWheelBogie(isWideBody);
  nWheel.position.y = -strutLen;
  noseGear.add(nWheel);
  bodyGroup.add(noseGear);

  const makeMainGear = (side: -1 | 1) => {
    const g = new THREE.Group();
    const mainX = side * Math.max(1.2, r * 1.25);
    g.position.set(mainX, -r * 0.66, halfL * 0.06);
    const strut = new THREE.Mesh(
      new THREE.CylinderGeometry(wheelR * 0.24, wheelR * 0.22, strutLen * 1.05, 8),
      chromeMat,
    );
    strut.position.y = -strutLen * 0.5;
    strut.castShadow = true;
    g.add(strut);
    const bogie = makeWheelBogie(isWideBody || spec.wingspan > 24);
    bogie.position.y = -strutLen;
    g.add(bogie);
    bodyGroup.add(g);
    return g;
  };
  const leftMainGear = makeMainGear(-1);
  const rightMainGear = makeMainGear(1);

  // 7. Scaled Camera Anchors
  const cockpitAnchor = new THREE.Object3D();
  if (spec.engineType === 'prop') {
    cockpitAnchor.position.set(0, r * 1.25, -spec.length * 0.05);
  } else if (spec.upperDeckStyle === 'hump') {
    cockpitAnchor.position.set(0, r * 1.38, -halfL + spec.length * 0.18);
  } else {
    cockpitAnchor.position.set(0, r * 1.05, -halfL + spec.length * 0.12);
  }
  bodyGroup.add(cockpitAnchor);

  const wingCamAnchor = new THREE.Object3D();
  wingCamAnchor.position.set(wingHalf * 0.72, wingY + r * 1.35, wingZ + rootChord * 1.45);
  bodyGroup.add(wingCamAnchor);

  // 8. Ground Contact Shadow Disc scaled to aircraft wingspan & length
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadowMap,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(spec.wingspan * 1.04, spec.length * 1.15),
    contactShadowMat,
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.renderOrder = 1;

  const updateVisuals = (
    state: FlightState,
    elapsedSec: number,
    nightFactor: number,
    groundY: number,
  ) => {
    root.position.set(state.position.x, state.position.y, state.position.z);
    root.quaternion.set(
      state.orientation.x,
      state.orientation.y,
      state.orientation.z,
      state.orientation.w,
    );

    if (isProp) {
      propGroup.rotation.z = state.propAngle;
      const rpmNorm = THREE.MathUtils.clamp((state.rpm - 650) / 1600, 0, 1);
      propBlurMat.opacity = rpmNorm * 0.88;
      propBlurMesh.rotation.z = elapsedSec * (18 + rpmNorm * 28);
      propBlurMesh.visible = rpmNorm > 0.08;
    }

    leftWing.aileronPivot.rotation.x = -state.surfaces.aileron * 0.42;
    rightWing.aileronPivot.rotation.x = state.surfaces.aileron * 0.42;
    leftWing.flapPivot.rotation.x = state.surfaces.flaps * 0.62;
    rightWing.flapPivot.rotation.x = state.surfaces.flaps * 0.62;
    elevatorGroup.rotation.x = -state.surfaces.elevator * 0.44;
    rudderGroup.rotation.y = state.surfaces.rudder * 0.48;

    const retract = spec.retractableGear ? 1 - state.gearDeploy : 0;
    noseGear.rotation.x = -retract * 1.48;
    leftMainGear.rotation.z = -retract * 1.42;
    rightMainGear.rotation.z = retract * 1.42;
    const showGear = !spec.retractableGear || state.gearDeploy > 0.06;
    noseGear.visible = showGear;
    leftMainGear.visible = showGear;
    rightMainGear.visible = showGear;

    if (state.onGround && state.airspeedMs > 0.3) {
      const spinDelta = (state.airspeedMs / Math.max(0.25, wheelR)) * 0.016;
      for (const w of wheels) w.rotation.x -= spinDelta;
    }

    const strobePhase = elapsedSec % 1.35;
    const strobeFlash = strobePhase < 0.08 || (strobePhase > 0.16 && strobePhase < 0.23) ? 1 : 0;
    const beaconFlash = Math.pow(Math.max(0, Math.sin(elapsedSec * 4.8)), 8);
    const nightBoost = 1 + nightFactor * 2.2;

    (leftWing.navMesh.material as THREE.MeshStandardMaterial).emissiveIntensity =
      (1.4 + strobeFlash * 4.2) * nightBoost;
    (rightWing.navMesh.material as THREE.MeshStandardMaterial).emissiveIntensity =
      (1.4 + strobeFlash * 4.2) * nightBoost;
    (tailBeacon.material as THREE.MeshStandardMaterial).emissiveIntensity =
      (1.0 + strobeFlash * 4.5) * nightBoost;
    (dorsalBeacon.material as THREE.MeshStandardMaterial).emissiveIntensity =
      (0.4 + beaconFlash * 5.2) * nightBoost;

    const agl = Math.max(0, state.position.y - groundY - spec.gearHeightM);
    const shadowAlpha = Math.max(0, 0.48 - agl * (0.018 / Math.max(1, spec.gearHeightM / 1.5)));
    contactShadow.visible = shadowAlpha > 0.02;
    contactShadow.position.set(state.position.x, groundY + 0.16, state.position.z);
    const sScale = 1 + agl * 0.03;
    contactShadow.scale.set(sScale, sScale, 1);
    contactShadowMat.opacity = shadowAlpha;
    contactShadow.rotation.z = (-state.headingDeg * Math.PI) / 180;
  };

  const dispose = () => {
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
        else m.material?.dispose();
      }
    });
    contactShadow.geometry.dispose();
    contactShadowMat.dispose();
    fuseMap.dispose();
    wingMap.dispose();
  };

  return {
    root,
    bodyGroup,
    propGroup,
    propBlurMesh,
    leftAileron: leftWing.aileronPivot,
    rightAileron: rightWing.aileronPivot,
    leftFlap: leftWing.flapPivot,
    rightFlap: rightWing.flapPivot,
    elevatorGroup,
    rudderGroup,
    noseGear,
    leftMainGear,
    rightMainGear,
    wheels,
    fanDiscs,
    navStrobeLeft: leftWing.navMesh,
    navStrobeRight: rightWing.navMesh,
    tailBeacon,
    dorsalBeacon,
    cockpitAnchor,
    wingCamAnchor,
    leftWingtipAnchor: leftWing.tipAnchor,
    rightWingtipAnchor: rightWing.tipAnchor,
    contactShadow,
    updateVisuals,
    dispose,
  };
}
