/**
 * Subtle translucent 3D visual navigation guidance: floating magenta/cyan sky hoops
 * (chevron gates) and a soft glowing ribbon corridor leading ahead along the active leg.
 * Automatically fades near aircraft & landing views so it never clutters the runway.
 * Zero per-frame GC allocations.
 */

import * as THREE from 'three';

const GATE_COUNT = 8;
const GATE_SPACING_M = 1150;
const GATE_RADIUS_M = 58;

export class RouteGuidance3D {
  readonly group = new THREE.Group();

  private gates: THREE.Mesh[] = [];
  private gateMats: THREE.MeshBasicMaterial[] = [];
  private gateGeo: THREE.TorusGeometry;
  private ribbon: THREE.Mesh;
  private ribbonMat: THREE.MeshBasicMaterial;
  private visible = true;
  private active = false;

  constructor() {
    this.group.name = 'route-guidance-3d';
    this.group.visible = false;

    this.gateGeo = new THREE.TorusGeometry(GATE_RADIUS_M, 2.2, 8, 28);
    for (let i = 0; i < GATE_COUNT; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i === 0 ? 0x22d3ee : 0xe879f9,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(this.gateGeo, mat);
      this.group.add(ring);
      this.gates.push(ring);
      this.gateMats.push(mat);
    }

    const ribLen = GATE_COUNT * GATE_SPACING_M;
    const ribGeo = new THREE.PlaneGeometry(18, ribLen, 1, 1);
    ribGeo.rotateX(-Math.PI / 2);
    this.ribbonMat = new THREE.MeshBasicMaterial({
      color: 0xe879f9,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.ribbon = new THREE.Mesh(ribGeo, this.ribbonMat);
    this.group.add(this.ribbon);
  }

  setActive(active: boolean): void {
    this.active = active;
    this.group.visible = active && this.visible;
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.group.visible = this.active && visible;
  }

  isVisible(): boolean {
    return this.visible;
  }

  /**
   * Align hoops & ribbon corridor smoothly ahead of aircraft along bearing (in local world space).
   * `bearingRelRad`: angle relative to world -Z (0 = North/-Z, +PI/2 = East/+X).
   */
  update(
    aircraftX: number,
    aircraftY: number,
    aircraftZ: number,
    targetY: number,
    bearingDeg: number,
    headingOffsetDeg: number,
    distanceToDestNm: number,
  ): void {
    if (!this.active || !this.visible) return;

    // Fade entire corridor smoothly inside 1.8 NM of destination so landings stay spotless
    const destFade = THREE.MathUtils.clamp((distanceToDestNm - 0.8) / 2.2, 0.0, 1.0);
    if (destFade < 0.02) {
      this.group.visible = false;
      return;
    }
    this.group.visible = true;

    const relRad = ((bearingDeg - headingOffsetDeg) * Math.PI) / 180;
    const dx = Math.sin(relRad);
    const dz = -Math.cos(relRad);
    // Align corridor smoothly toward target altitude (3° gentle ramp)
    const maxLead = Math.min(GATE_COUNT * GATE_SPACING_M, Math.max(1200, distanceToDestNm * 1852));

    for (let i = 0; i < GATE_COUNT; i++) {
      const distAhead = 480 + i * GATE_SPACING_M;
      if (distAhead > maxLead + 400) {
        this.gates[i].visible = false;
        continue;
      }
      this.gates[i].visible = true;
      const t = Math.min(1, distAhead / Math.max(1, maxLead));
      const gy = THREE.MathUtils.lerp(aircraftY, targetY, t * 0.65);

      const g = this.gates[i];
      g.position.set(aircraftX + dx * distAhead, gy, aircraftZ + dz * distAhead);
      g.rotation.set(0, -relRad, 0);

      // Gentle fade for very close gate and distant tail gates
      const farFade = 1 - i / (GATE_COUNT + 1);
      const nearFade = THREE.MathUtils.clamp(distAhead / 650, 0.25, 1.0);
      this.gateMats[i].opacity = (0.14 + 0.28 * farFade) * nearFade * destFade;
      this.gateMats[i].color.setHex(i === 0 ? 0x22d3ee : 0xe879f9);
    }

    const midDist = Math.min(maxLead * 0.5, (GATE_COUNT * GATE_SPACING_M) * 0.48);
    const midY = THREE.MathUtils.lerp(aircraftY, targetY, 0.35) - 42;
    this.ribbon.position.set(aircraftX + dx * midDist, midY, aircraftZ + dz * midDist);
    this.ribbon.rotation.set(0, -relRad, 0);
    this.ribbonMat.opacity = 0.12 * destFade;
  }

  dispose(): void {
    this.gateGeo.dispose();
    for (const m of this.gateMats) m.dispose();
    this.ribbon.geometry.dispose();
    this.ribbonMat.dispose();
  }
}
