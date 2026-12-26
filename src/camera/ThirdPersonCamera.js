import * as THREE from 'three';
import { PLAYER_PROFILE } from '../data/Constants.js';
import { clamp, damp, lerp } from '../utils/MathUtils.js';

const CAMERA_PRESETS = [
  { distance: 4.4, height: 2.3, lookAhead: 9.5 },  // 0: Close
  { distance: 6.1, height: 2.85, lookAhead: 12.0 }, // 1: Normal
  { distance: 8.1, height: 3.65, lookAhead: 14.5 }  // 2: Wide
];

/**
 * Dual-Mode Camera System supporting:
 * - Third-Person Chase Camera (with Near/Normal/Wide presets & ground collision avoidance)
 * - Immersive First-Person Eye-Level Camera (with swinging arms/hands + water/glucose drinking animations!)
 * - Smooth animated blending when switching modes via V key or mobile toggle button
 */
export class ThirdPersonCamera {
  constructor(track, initialPreset = 1, initialMode = 'third') {
    this.track = track;
    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.12, 680);
    this.presetIndex = clamp(initialPreset, 0, CAMERA_PRESETS.length - 1);
    this.mode = initialMode === 'first' ? 'first' : 'third'; // 'third' | 'first'
    this.modeBlend = this.mode === 'first' ? 1 : 0;          // 0 = 3rd person, 1 = 1st person

    this.currentPos = new THREE.Vector3(0, 4, 8);
    this.currentLookAt = new THREE.Vector3(0, 1.5, -10);
    this.shakeTime = 0;
    this.shakeIntensity = 0;
    this.cinematicTime = 0;
    this.baseFov = 62;

    this._thirdPos = new THREE.Vector3();
    this._thirdLook = new THREE.Vector3();
    this._firstPos = new THREE.Vector3();
    this._firstLook = new THREE.Vector3();
    this._desiredPos = new THREE.Vector3();
    this._desiredLook = new THREE.Vector3();

    this._buildFirstPersonHands();
  }

  _buildFirstPersonHands() {
    this.fpRig = new THREE.Group();
    this.fpRig.visible = false;

    const skinMat = new THREE.MeshStandardMaterial({ color: PLAYER_PROFILE.skinTone, roughness: 0.72 });
    const sleeveMat = new THREE.MeshStandardMaterial({ color: PLAYER_PROFILE.shirtColor, roughness: 0.65 });
    const bandMat = new THREE.MeshStandardMaterial({ color: PLAYER_PROFILE.accentColor, roughness: 0.6 });

    const makeArm = (side) => {
      const arm = new THREE.Group();
      arm.position.set(side * 0.3, -0.34, -0.38);

      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.052, 0.38, 8), skinMat);
      forearm.rotation.x = Math.PI / 2.2;
      arm.add(forearm);

      const wristBand = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.04, 8), bandMat);
      wristBand.rotation.x = Math.PI / 2.2;
      wristBand.position.set(0, 0.02, -0.14);
      arm.add(wristBand);

      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.06, 0.1, 8), sleeveMat);
      cuff.rotation.x = Math.PI / 2.2;
      cuff.position.set(0, -0.02, 0.18);
      arm.add(cuff);

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 7), skinMat);
      hand.scale.set(0.95, 0.8, 1.2);
      hand.position.set(0, 0.03, -0.2);
      arm.add(hand);

      return arm;
    };

    this.fpLeftArm = makeArm(-1);
    this.fpRightArm = makeArm(1);
    this.fpRig.add(this.fpLeftArm, this.fpRightArm);

    // First-person handheld water bottle (right hand)
    this.fpBottle = new THREE.Group();
    const bBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.04, 0.18, 8),
      new THREE.MeshStandardMaterial({ color: 0x7DD3FC, transparent: true, opacity: 0.85, roughness: 0.2 })
    );
    const bCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.017, 0.019, 0.03, 7),
      new THREE.MeshStandardMaterial({ color: 0x0284C7, roughness: 0.4 })
    );
    bCap.position.y = 0.105;
    this.fpBottle.add(bBody, bCap);
    this.fpBottle.position.set(-0.02, 0.09, -0.22);
    this.fpBottle.rotation.z = 0.35;
    this.fpBottle.visible = false;
    this.fpRightArm.add(this.fpBottle);

    // First-person handheld glucose pack (left hand)
    this.fpGlucose = new THREE.Mesh(
      new THREE.BoxGeometry(0.085, 0.12, 0.032),
      new THREE.MeshStandardMaterial({ color: 0x22C55E, emissive: 0x15803D, emissiveIntensity: 0.4, roughness: 0.35 })
    );
    this.fpGlucose.position.set(0.02, 0.08, -0.22);
    this.fpGlucose.rotation.z = -0.25;
    this.fpGlucose.visible = false;
    this.fpLeftArm.add(this.fpGlucose);

    this.camera.add(this.fpRig);
  }

  setMode(mode) {
    this.mode = mode === 'first' ? 'first' : 'third';
    return this.mode;
  }

  toggleMode() {
    this.mode = this.mode === 'first' ? 'third' : 'first';
    return this.mode;
  }

  setPreset(index) {
    this.presetIndex = clamp(index, 0, CAMERA_PRESETS.length - 1);
  }

  cyclePreset() {
    this.presetIndex = (this.presetIndex + 1) % CAMERA_PRESETS.length;
    return this.presetIndex;
  }

  addShake(intensity = 0.28, duration = 0.35) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  resetForRaceStart(player) {
    this.cinematicTime = 0;
    const frame = this.track.getFrame(player.distance);
    this.currentPos.copy(player.worldPos)
      .addScaledVector(frame.flatForward, 6.2)
      .addScaledVector(frame.right, 3.2);
    this.currentPos.y += 2.5;
    this.currentLookAt.copy(player.worldPos).add(new THREE.Vector3(0, 1.35, 0));
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLookAt);
  }

  update(dt, player, raceState, countdownProgress = 0) {
    this.cinematicTime += dt;
    const isPortraitMobile = window.innerHeight > window.innerWidth;
    const preset = CAMERA_PRESETS[this.presetIndex];
    const distScale = isPortraitMobile ? 1.15 : 1.0;

    const frame = this.track.getFrame(player.distance);
    const useFirstPersonNow = raceState === 'racing' && this.mode === 'first';
    const targetBlend = useFirstPersonNow ? 1 : 0;
    this.modeBlend = damp(this.modeBlend, targetBlend, 9.0, dt);

    // Hide runner head/body cleanly when inside first-person eye position
    player.model.setFirstPersonHidden(this.modeBlend > 0.65);

    if (raceState === 'menu') {
      const angle = this.cinematicTime * 0.22;
      this._desiredPos.set(
        player.worldPos.x + Math.sin(angle) * 7.5,
        player.worldPos.y + 3.2 + Math.sin(this.cinematicTime * 0.4) * 0.35,
        player.worldPos.z + Math.cos(angle) * 7.5
      );
      this._desiredLook.set(player.worldPos.x, player.worldPos.y + 1.45, player.worldPos.z - 5);
      this.currentPos.lerp(this._desiredPos, 1 - Math.exp(-3 * dt));
      this.currentLookAt.lerp(this._desiredLook, 1 - Math.exp(-3 * dt));
      this.fpRig.visible = false;
    } else if (raceState === 'countdown') {
      const t = clamp(countdownProgress, 0, 1);
      const smooth = t * t * (3 - 2 * t);
      const sweepAngle = lerp(0.55, Math.PI, smooth);
      const radius = lerp(7.0, preset.distance * distScale, smooth);

      this._desiredPos.copy(player.worldPos)
        .addScaledVector(frame.flatForward, Math.cos(sweepAngle) * radius)
        .addScaledVector(frame.right, Math.sin(sweepAngle) * radius * 0.7);
      this._desiredPos.y = player.worldPos.y + lerp(2.5, preset.height, smooth);

      this._desiredLook.copy(player.worldPos)
        .addScaledVector(frame.flatForward, lerp(0, preset.lookAhead, smooth));
      this._desiredLook.y += 1.4;

      this.currentPos.lerp(this._desiredPos, 1 - Math.exp(-5.5 * dt));
      this.currentLookAt.lerp(this._desiredLook, 1 - Math.exp(-6.5 * dt));
      this.fpRig.visible = false;
    } else if (raceState === 'finished' || player.finished) {
      player.model.setFirstPersonHidden(false);
      const orbit = this.cinematicTime * 0.55;
      this._desiredPos.set(
        player.worldPos.x + Math.sin(orbit) * 5.6,
        player.worldPos.y + 2.4,
        player.worldPos.z + Math.cos(orbit) * 5.6
      );
      this._desiredLook.set(player.worldPos.x, player.worldPos.y + 1.25, player.worldPos.z);
      this.currentPos.lerp(this._desiredPos, 1 - Math.exp(-3.5 * dt));
      this.currentLookAt.lerp(this._desiredLook, 1 - Math.exp(-4.5 * dt));
      this.fpRig.visible = false;
    } else {
      // 1. Third-Person Target Position & LookAt
      const followDist = preset.distance * distScale;
      const followHeight = preset.height * (isPortraitMobile ? 1.08 : 1.0);

      this._thirdPos.copy(player.worldPos)
        .addScaledVector(frame.flatForward, -followDist)
        .addScaledVector(frame.right, player.lateral * -0.15);
      this._thirdPos.y = player.worldPos.y - player.heightAboveGround * 0.5 + followHeight;

      const camRoadY = this.track.getElevation(player.distance - followDist);
      if (this._thirdPos.y < camRoadY + 1.2) {
        this._thirdPos.y = camRoadY + 1.2;
      }

      this._thirdLook.copy(player.worldPos)
        .addScaledVector(frame.flatForward, preset.lookAhead);
      this._thirdLook.y = player.worldPos.y - player.heightAboveGround * 0.35 + 1.55;

      // 2. First-Person Eye-Level Position & LookAt (with realistic subtle stride bob)
      const stride = player.model.stridePhase;
      const bobScale = clamp(Math.abs(player.speed) / 11, 0, 1.25) * (player.heightAboveGround > 0.08 ? 0 : 1);
      const bobY = Math.abs(Math.cos(stride)) * 0.075 * bobScale;
      const bobX = Math.sin(stride) * 0.035 * bobScale;

      this._firstPos.copy(player.worldPos)
        .addScaledVector(frame.flatForward, 0.14)
        .addScaledVector(frame.right, bobX);
      this._firstPos.y = player.worldPos.y + 1.64 + bobY;

      const lookAheadFrame = this.track.getFrame(player.distance + 18);
      this._firstLook.copy(lookAheadFrame.position)
        .addScaledVector(lookAheadFrame.right, player.lateral * 0.72);
      this._firstLook.y = lookAheadFrame.position.y + 1.48;

      // 3. Smooth Blend between Third-Person and First-Person
      this._desiredPos.lerpVectors(this._thirdPos, this._firstPos, this.modeBlend);
      this._desiredLook.lerpVectors(this._thirdLook, this._firstLook, this.modeBlend);

      const posLambda = lerp(8.5, 28.0, this.modeBlend);
      const lookLambda = lerp(10.0, 22.0, this.modeBlend);
      this.currentPos.x = damp(this.currentPos.x, this._desiredPos.x, posLambda, dt);
      this.currentPos.y = damp(this.currentPos.y, this._desiredPos.y, posLambda, dt);
      this.currentPos.z = damp(this.currentPos.z, this._desiredPos.z, posLambda, dt);

      this.currentLookAt.x = damp(this.currentLookAt.x, this._desiredLook.x, lookLambda, dt);
      this.currentLookAt.y = damp(this.currentLookAt.y, this._desiredLook.y, lookLambda, dt);
      this.currentLookAt.z = damp(this.currentLookAt.z, this._desiredLook.z, lookLambda, dt);

      // 4. Animate First-Person Arms & Handheld Water / Glucose Props!
      this._updateFirstPersonHands(player, stride, bobScale);
    }

    // Dynamic FOV (slightly wider in first-person & sprint/boost)
    const fpFovBonus = this.modeBlend * 10;
    const speedFovBonus = player.boostTimer > 0 ? 10 : (player.isSprinting ? 6 : 0);
    const targetFov = (isPortraitMobile ? 70 : this.baseFov) + fpFovBonus + speedFovBonus;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = damp(this.camera.fov, targetFov, 6.5, dt);
      this.camera.updateProjectionMatrix();
    }

    this.camera.position.copy(this.currentPos);
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const mag = this.shakeIntensity * (this.shakeTime / 0.35);
      this.camera.position.x += (Math.random() - 0.5) * mag;
      this.camera.position.y += (Math.random() - 0.5) * mag;
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.lookAt(this.currentLookAt);
  }

  _updateFirstPersonHands(player, stride, bobScale) {
    const showFp = this.modeBlend > 0.72;
    this.fpRig.visible = showFp;
    if (!showFp) return;

    const swing = Math.sin(stride) * 0.12 * bobScale;
    const lift = Math.abs(Math.cos(stride)) * 0.04 * bobScale;

    // Default athletic running arm swing
    let rX = 0.28, rY = -0.34 - swing * 0.55 + lift, rZ = -0.38 - swing * 0.8;
    let rRotX = 0.15 + swing * 1.4;
    let lX = -0.28, lY = -0.34 + swing * 0.55 + lift, lZ = -0.38 + swing * 0.8;
    let lRotX = 0.15 - swing * 1.4;

    const isDrinking = player.model.drinkTimer > 0;
    const isGlucose = player.model.glucoseTimer > 0;
    this.fpBottle.visible = isDrinking;
    this.fpGlucose.visible = isGlucose;

    if (isDrinking) {
      // Bring right hand with translucent blue water bottle up toward mouth!
      rX = 0.1;
      rY = -0.14;
      rZ = -0.3;
      rRotX = 0.85;
    }
    if (isGlucose) {
      // Bring left hand with green glucose energy pack up into view!
      lX = -0.1;
      lY = -0.15;
      lZ = -0.3;
      lRotX = 0.78;
    }

    this.fpRightArm.position.set(rX, rY, rZ);
    this.fpRightArm.rotation.x = rRotX;
    this.fpLeftArm.position.set(lX, lY, lZ);
    this.fpLeftArm.rotation.x = lRotX;
  }
}
