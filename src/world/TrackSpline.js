import * as THREE from 'three';
import { RACE_CONFIG, ZONES } from '../data/Constants.js';
import { clamp, smoothstep } from '../utils/MathUtils.js';

/**
 * Closed-Loop 1000-Metre Sri Lankan Village Marathon Circuit.
 * Exact Euclidean arc-length parameterization using CatmullRomCurve3 + lookup table
 * so 1 unit of `d` is literally 1.000 real metre along the village road across 1..10 laps!
 */
export class TrackSpline {
  constructor() {
    this.lapDistance = RACE_CONFIG.LAP_DISTANCE; // 1000m per lap
    this.totalDistance = this.lapDistance;       // Updated dynamically by selected laps

    // 16 hand-crafted scenic Sri Lankan village waypoints forming a smooth, organic closed loop (~1000m perimeter)
    // Perimeter runs counter-clockwise starting at (0, 0) heading North (-Z) through Starting Village!
    const rawControlPoints = [
      new THREE.Vector3(0, 0.0, 0),          // 0m   — Starting Village / Start-Finish Arch
      new THREE.Vector3(2, 0.2, -95),        // ~95m — Village Main Road straight
      new THREE.Vector3(-12, 0.6, -185),     // ~185m — Gentle left sweep past village kade
      new THREE.Vector3(-48, 0.1, -250),     // ~250m — Water Station #1 + Paddy Field Road entry
      new THREE.Vector3(-120, -0.3, -275),   // ~325m — Open Emerald Paddy Terrace straight
      new THREE.Vector3(-198, -0.2, -252),   // ~405m — Paddy Field curve
      new THREE.Vector3(-242, 0.8, -195),    // ~480m — Coconut Plantation entry (Water Station #2 @ 500m)
      new THREE.Vector3(-254, 1.8, -110),    // ~565m — Coconut Plantation & rolling hill
      new THREE.Vector3(-232, 2.5, -20),     // ~655m — Tropical Forest shaded narrow stretch
      new THREE.Vector3(-188, 1.9, 55),      // ~740m — Avurudu Festival Square entry (Water Station #3 @ 750m)
      new THREE.Vector3(-115, 0.8, 92),      // ~825m — Bustling Avurudu Festival Road
      new THREE.Vector3(-40, 0.3, 86),       // ~900m — Final Marathon Sweep
      new THREE.Vector3(-4, 0.1, 48)         // ~952m — Final Straight leading cleanly back to Start/Finish Arch!
    ];

    const tempCurve = new THREE.CatmullRomCurve3(rawControlPoints, true, 'catmullrom', 0.45);
    const rawLen = tempCurve.getLength();
    const scale = this.lapDistance / rawLen;

    // Scale XZ precisely so total closed-loop perimeter === 1000.00 metres!
    const scaledPoints = rawControlPoints.map(
      (p) => new THREE.Vector3(p.x * scale, p.y, p.z * scale)
    );
    this.curve = new THREE.CatmullRomCurve3(scaledPoints, true, 'catmullrom', 0.45);

    // Pre-sample 1000 arc-length uniform frames for O(1) ultra-fast runtime lookups
    this.sampleCount = 1000;
    this.samples = [];
    const up = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i < this.sampleCount; i++) {
      const u = i / this.sampleCount;
      const pos = this.curve.getPointAt(u);
      const tan = this.curve.getTangentAt(u).normalize();
      const flatForward = new THREE.Vector3(tan.x, 0, tan.z).normalize();
      const right = new THREE.Vector3().crossVectors(flatForward, up).normalize();
      const heading = Math.atan2(flatForward.x, flatForward.z);

      this.samples.push({
        pos,
        tan,
        flatForward,
        right,
        heading
      });
    }
  }

  setTotalLaps(laps) {
    this.totalDistance = this.lapDistance * Math.max(1, laps);
  }

  /**
   * Wrap any continuous distance `d` into [0, lapDistance).
   */
  wrapDistance(d) {
    const m = d % this.lapDistance;
    return m < 0 ? m + this.lapDistance : m;
  }

  _getInterpolatedSample(d) {
    const wd = this.wrapDistance(d);
    const fIdx = (wd / this.lapDistance) * this.sampleCount;
    const i0 = Math.floor(fIdx) % this.sampleCount;
    const i1 = (i0 + 1) % this.sampleCount;
    const t = fIdx - Math.floor(fIdx);

    const s0 = this.samples[i0];
    const s1 = this.samples[i1];

    const pos = new THREE.Vector3().lerpVectors(s0.pos, s1.pos, t);
    const flatForward = new THREE.Vector3().lerpVectors(s0.flatForward, s1.flatForward, t).normalize();
    const right = new THREE.Vector3(-flatForward.z, 0, flatForward.x).normalize();
    const heading = Math.atan2(flatForward.x, flatForward.z);

    return { pos, flatForward, right, heading };
  }

  getElevation(d) {
    return this._getInterpolatedSample(d).pos.y;
  }

  getRoadHalfWidth(d) {
    const wd = this.wrapDistance(d);
    const base = RACE_CONFIG.ROAD_HALF_WIDTH;
    // Slightly narrower shaded forest section (590..695m)
    const narrowForest = smoothstep(575, 600, wd) * (1 - smoothstep(685, 710, wd));
    // Wider festive village & start/finish arena
    const festivalWide = smoothstep(715, 745, wd) * (1 - smoothstep(835, 865, wd));
    const startFinishWide = (1 - smoothstep(15, 50, wd)) + smoothstep(955, 985, wd);
    return base - narrowForest * 0.95 + festivalWide * 0.9 + Math.min(1, startFinishWide) * 1.1;
  }

  getWorldPosition(d, lateral = 0, out = new THREE.Vector3()) {
    const s = this._getInterpolatedSample(d);
    out.copy(s.pos).addScaledVector(s.right, lateral);
    return out;
  }

  getFrame(d) {
    const s = this._getInterpolatedSample(d);
    return {
      position: s.pos,
      flatForward: s.flatForward,
      right: s.right,
      heading: s.heading,
      roadHalfWidth: this.getRoadHalfWidth(d)
    };
  }

  /**
   * Natural countryside ground elevation flanking the closed village loop.
   */
  getTerrainHeight(d, lateral) {
    const wd = this.wrapDistance(d);
    const roadY = this.getElevation(wd);
    const halfW = this.getRoadHalfWidth(wd);
    const absL = Math.abs(lateral);

    if (absL <= halfW + 0.9) {
      return roadY;
    }

    const distFromEdge = absL - (halfW + 0.9);
    // Flooded emerald paddy fields (260..430m): dip slightly into flat lush rice plots
    const inPaddy = smoothstep(250, 275, wd) * (1 - smoothstep(420, 445, wd));
    const paddyDip = -Math.min(distFromEdge * 0.24, 1.15) * inPaddy;

    // Gentle tropical village mounds
    const roll = (
      Math.sin(wd * 0.055 + lateral * 0.08) * 1.1 +
      Math.cos(wd * 0.032 - lateral * 0.06) * 0.85
    ) * smoothstep(0, 12, distFromEdge) * (1 - inPaddy * 0.85);

    // Outer perimeter rises gently into distant lush green Kandyan hills (right side is outer loop!)
    const outerSide = lateral < 0 ? 1 : 0.25; // Left side of CCW loop is outside, right is inner valley
    const hillRise = Math.pow(clamp((distFromEdge - 20) / 36, 0, 1), 1.6) * 10.5 * outerSide;

    return roadY + paddyDip + roll + hillRise;
  }

  getZoneAt(d) {
    if (d <= 0) return ZONES[0];
    const wd = this.wrapDistance(d);
    for (let i = ZONES.length - 1; i >= 0; i--) {
      if (wd >= ZONES[i].start) return ZONES[i];
    }
    return ZONES[0];
  }
}
