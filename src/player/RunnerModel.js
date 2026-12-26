import * as THREE from 'three';
import { createCustomBibTexture, getFaceTexture } from '../utils/HumanTextures.js';
import { lerp } from '../utils/MathUtils.js';

/**
 * Upgraded Realistic 3D Sri Lankan Marathon Runner Model.
 * - Detailed painted face, sculpted limbs, front & back customizable race bib
 * - Supports live custom race number updates (e.g. 01, 99, 2026)
 * - Running-while-drinking water bottle & glucose consumption animations
 * - Clean visibility toggle for First-Person camera mode
 */
export class RunnerModel {
  constructor(profile, castShadow = true) {
    this.profile = profile;
    this.group = new THREE.Group();
    this.animTime = Math.random() * 10;
    this.state = 'idle';
    this.stridePhase = 0;
    this.lastStepSign = 1;
    this.onFootstep = null;
    this.drinkTimer = 0;
    this.glucoseTimer = 0;

    this._buildCharacter(castShadow);
  }

  _buildCharacter(castShadow) {
    const p = this.profile;
    const skinHex = '#' + new THREE.Color(p.skinTone).getHexString();

    const skinMat = new THREE.MeshStandardMaterial({ color: p.skinTone, roughness: 0.72 });
    const faceMat = new THREE.MeshStandardMaterial({ map: getFaceTexture(skinHex, 'runner'), roughness: 0.72 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: p.shirtColor, roughness: 0.62 });
    const shortsMat = new THREE.MeshStandardMaterial({ color: p.shortsColor, roughness: 0.78 });
    const bandMat = new THREE.MeshStandardMaterial({ color: p.headbandColor || 0xF5C518, roughness: 0.55 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0xF5F5F0, roughness: 0.58 });
    const soleMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.85 });

    // Body root (can be hidden cleanly in First-Person mode!)
    this.bodyRoot = new THREE.Group();
    this.group.add(this.bodyRoot);

    this.hips = new THREE.Group();
    this.hips.position.y = 0.96;
    this.bodyRoot.add(this.hips);

    // Sculpted Pelvis / Athletic Shorts
    const pelvisMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.24, 10), shortsMat);
    pelvisMesh.scale.set(1.08, 1, 0.74);
    pelvisMesh.castShadow = castShadow;
    this.hips.add(pelvisMesh);

    // Upper Torso
    this.torso = new THREE.Group();
    this.torso.position.y = 0.12;
    this.hips.add(this.torso);

    const chestMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.175, 0.50, 10), shirtMat);
    chestMesh.scale.set(1.06, 1, 0.7);
    chestMesh.position.y = 0.26;
    chestMesh.castShadow = castShadow;
    this.torso.add(chestMesh);

    if (p.accentColor) {
      const trimMat = new THREE.MeshStandardMaterial({ color: p.accentColor, roughness: 0.6 });
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 6, 12), trimMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.51;
      this.torso.add(collar);
    }

    // Dynamic Customizable Front & Back Marathon Bib (clearly readable from 3rd-person camera!)
    this.bibTexture = createCustomBibTexture(p.bib || '01');
    this.bibMat = new THREE.MeshStandardMaterial({ map: this.bibTexture, roughness: 0.68 });

    const bibFront = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.21), this.bibMat);
    bibFront.position.set(0, 0.27, 0.148);
    this.torso.add(bibFront);

    // Back bib faces -Z (directly toward the 3rd-person chase camera behind the player!)
    const bibBack = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.22), this.bibMat);
    bibBack.position.set(0, 0.27, -0.152);
    bibBack.rotation.y = Math.PI;
    this.torso.add(bibBack);

    // Neck & Realistic Head
    this.headGroup = new THREE.Group();
    this.headGroup.position.y = 0.52;
    this.torso.add(this.headGroup);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.072, 0.1, 8), skinMat);
    neck.position.y = 0.04;
    this.headGroup.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), faceMat);
    head.position.y = 0.2;
    head.rotation.y = -Math.PI / 2; // Face front (+Z)
    head.castShadow = castShadow;
    this.headGroup.add(head);

    const headband = new THREE.Mesh(new THREE.CylinderGeometry(0.149, 0.149, 0.045, 14, 1, true), bandMat);
    headband.position.y = 0.25;
    this.headGroup.add(headband);

    // Articulated Arms
    this.leftArm = this._createArm(-0.24, skinMat, shirtMat, castShadow);
    this.rightArm = this._createArm(0.24, skinMat, shirtMat, castShadow);
    this.torso.add(this.leftArm.shoulder, this.rightArm.shoulder);

    // Handheld Water Bottle prop (shown while drinking on the run!)
    this.handBottle = new THREE.Group();
    const bBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.042, 0.19, 8),
      new THREE.MeshStandardMaterial({ color: 0x7DD3FC, transparent: true, opacity: 0.85, roughness: 0.2 })
    );
    const bCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.02, 0.03, 7),
      new THREE.MeshStandardMaterial({ color: 0x0284C7, roughness: 0.4 })
    );
    bCap.position.y = 0.11;
    this.handBottle.add(bBody, bCap);
    this.handBottle.position.set(0, -0.27, 0.05);
    this.handBottle.rotation.x = Math.PI / 2;
    this.handBottle.visible = false;
    this.rightArm.elbow.add(this.handBottle);

    // Handheld Glucose Energy Pack prop (shown while consuming glucose!)
    this.handGlucose = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.13, 0.035),
      new THREE.MeshStandardMaterial({ color: 0x22C55E, emissive: 0x15803D, emissiveIntensity: 0.35, roughness: 0.35 })
    );
    this.handGlucose.position.set(0, -0.26, 0.05);
    this.handGlucose.visible = false;
    this.leftArm.elbow.add(this.handGlucose);

    // Articulated Legs
    this.leftLeg = this._createLeg(-0.105, skinMat, shortsMat, shoeMat, soleMat, castShadow);
    this.rightLeg = this._createLeg(0.105, skinMat, shortsMat, shoeMat, soleMat, castShadow);
    this.hips.add(this.leftLeg.hip, this.rightLeg.hip);

    // Contact shadow disc
    const shadowGeo = new THREE.CircleGeometry(0.45, 12);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x1A1008,
      transparent: true,
      opacity: 0.34,
      depthWrite: false
    });
    this.blobShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.blobShadow.position.y = 0.06;
    this.group.add(this.blobShadow);
  }

  _createArm(xOffset, skinMat, shirtMat, castShadow) {
    const shoulder = new THREE.Group();
    shoulder.position.set(xOffset, 0.44, 0);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.056, 0.14, 8), shirtMat);
    sleeve.position.y = -0.05;
    shoulder.add(sleeve);

    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.046, 0.25, 8), skinMat);
    upperArm.position.y = -0.18;
    upperArm.castShadow = castShadow;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.y = -0.30;
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.036, 0.25, 8), skinMat);
    forearm.position.y = -0.125;
    forearm.castShadow = castShadow;
    elbow.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 7, 6), skinMat);
    hand.position.y = -0.26;
    elbow.add(hand);

    return { shoulder, elbow };
  }

  _createLeg(xOffset, skinMat, shortsMat, shoeMat, soleMat, castShadow) {
    const hip = new THREE.Group();
    hip.position.set(xOffset, -0.06, 0);

    const shortLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.075, 0.22, 8), shortsMat);
    shortLeg.position.y = -0.11;
    hip.add(shortLeg);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.056, 0.28, 8), skinMat);
    thigh.position.y = -0.28;
    thigh.castShadow = castShadow;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.43;
    hip.add(knee);

    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.04, 0.4, 8), skinMat);
    calf.position.y = -0.2;
    calf.castShadow = castShadow;
    knee.add(calf);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.24), shoeMat);
    shoe.position.set(0, -0.42, 0.05);
    knee.add(shoe);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.03, 0.25), soleMat);
    sole.position.set(0, -0.46, 0.05);
    knee.add(sole);

    return { hip, knee };
  }

  /**
   * Dynamically updates the runner's front & back marathon bib texture!
   */
  setBibNumber(bibNumber) {
    const newTex = createCustomBibTexture(bibNumber);
    if (this.bibTexture) this.bibTexture.dispose();
    this.bibTexture = newTex;
    this.bibMat.map = newTex;
    this.bibMat.needsUpdate = true;
  }

  setFirstPersonHidden(hidden) {
    this.bodyRoot.visible = !hidden;
  }

  triggerDrinkAnimation(duration = 1.65) {
    this.drinkTimer = Math.max(this.drinkTimer, duration);
  }

  triggerGlucoseAnimation(duration = 1.45) {
    this.glucoseTimer = Math.max(this.glucoseTimer, duration);
  }

  update(dt, state, speed = 0, heightAboveGround = 0) {
    this.state = state;
    this.animTime += dt;

    if (this.drinkTimer > 0) this.drinkTimer = Math.max(0, this.drinkTimer - dt);
    if (this.glucoseTimer > 0) this.glucoseTimer = Math.max(0, this.glucoseTimer - dt);
    this.handBottle.visible = this.drinkTimer > 0;
    this.handGlucose.visible = this.glucoseTimer > 0;

    this.blobShadow.position.y = Math.max(0.05, 0.05 - heightAboveGround);
    this.blobShadow.scale.setScalar(Math.max(0.45, 1 - heightAboveGround * 0.25));

    const blend = Math.min(1, dt * 14);

    if (state === 'jump') {
      this.hips.position.y = lerp(this.hips.position.y, 1.0, blend);
      this.torso.rotation.x = lerp(this.torso.rotation.x, 0.24, blend);
      this.torso.rotation.y = lerp(this.torso.rotation.y, 0, blend);
      this.leftLeg.hip.rotation.x = lerp(this.leftLeg.hip.rotation.x, -0.95, blend);
      this.leftLeg.knee.rotation.x = lerp(this.leftLeg.knee.rotation.x, 1.15, blend);
      this.rightLeg.hip.rotation.x = lerp(this.rightLeg.hip.rotation.x, 0.55, blend);
      this.rightLeg.knee.rotation.x = lerp(this.rightLeg.knee.rotation.x, 0.9, blend);
      this.leftArm.shoulder.rotation.x = lerp(this.leftArm.shoulder.rotation.x, -1.2, blend);
      this.leftArm.elbow.rotation.x = lerp(this.leftArm.elbow.rotation.x, -0.8, blend);
      this.rightArm.shoulder.rotation.x = lerp(this.rightArm.shoulder.rotation.x, -1.1, blend);
      this.rightArm.elbow.rotation.x = lerp(this.rightArm.elbow.rotation.x, -0.8, blend);
      return;
    }

    if (state === 'victory') {
      const hop = Math.abs(Math.sin(this.animTime * 6.5));
      this.hips.position.y = 0.96 + hop * 0.24;
      this.torso.rotation.x = lerp(this.torso.rotation.x, -0.08, blend);
      this.torso.rotation.y = Math.sin(this.animTime * 3) * 0.15;
      this.leftArm.shoulder.rotation.x = lerp(this.leftArm.shoulder.rotation.x, -2.7, blend);
      this.leftArm.shoulder.rotation.z = lerp(this.leftArm.shoulder.rotation.z, -0.35, blend);
      this.rightArm.shoulder.rotation.x = lerp(this.rightArm.shoulder.rotation.x, -2.7, blend);
      this.rightArm.shoulder.rotation.z = lerp(this.rightArm.shoulder.rotation.z, 0.35, blend);
      this.leftArm.elbow.rotation.x = lerp(this.leftArm.elbow.rotation.x, -0.25, blend);
      this.rightArm.elbow.rotation.x = lerp(this.rightArm.elbow.rotation.x, -0.25, blend);
      this.leftLeg.hip.rotation.x = lerp(this.leftLeg.hip.rotation.x, -hop * 0.35, blend);
      this.rightLeg.hip.rotation.x = lerp(this.rightLeg.hip.rotation.x, -hop * 0.35, blend);
      this.leftLeg.knee.rotation.x = lerp(this.leftLeg.knee.rotation.x, hop * 0.55, blend);
      this.rightLeg.knee.rotation.x = lerp(this.rightLeg.knee.rotation.x, hop * 0.55, blend);
      return;
    }

    if (state === 'exhausted') {
      const pant = Math.sin(this.animTime * 5.2);
      this.hips.position.y = lerp(this.hips.position.y, 0.88, blend);
      this.torso.rotation.x = lerp(this.torso.rotation.x, 0.58 + pant * 0.05, blend);
      this.torso.rotation.y = lerp(this.torso.rotation.y, 0, blend);
      this.leftArm.shoulder.rotation.x = lerp(this.leftArm.shoulder.rotation.x, -0.5, blend);
      this.rightArm.shoulder.rotation.x = lerp(this.rightArm.shoulder.rotation.x, -0.5, blend);
      this.leftArm.shoulder.rotation.z = lerp(this.leftArm.shoulder.rotation.z, 0, blend);
      this.rightArm.shoulder.rotation.z = lerp(this.rightArm.shoulder.rotation.z, 0, blend);
      this.leftLeg.hip.rotation.x = lerp(this.leftLeg.hip.rotation.x, -0.22, blend);
      this.rightLeg.hip.rotation.x = lerp(this.rightLeg.hip.rotation.x, -0.22, blend);
      this.leftLeg.knee.rotation.x = lerp(this.leftLeg.knee.rotation.x, 0.32, blend);
      this.rightLeg.knee.rotation.x = lerp(this.rightLeg.knee.rotation.x, 0.32, blend);
      return;
    }

    if (state === 'stumble') {
      const wobble = Math.sin(this.animTime * 22);
      this.hips.position.y = 0.88;
      this.torso.rotation.x = 0.35;
      this.torso.rotation.z = wobble * 0.25;
      this.leftArm.shoulder.rotation.x = -0.8 + wobble * 0.6;
      this.rightArm.shoulder.rotation.x = -0.8 - wobble * 0.6;
      this.leftLeg.hip.rotation.x = wobble * 0.5;
      this.rightLeg.hip.rotation.x = -wobble * 0.5;
      return;
    }

    this.torso.rotation.z = lerp(this.torso.rotation.z, 0, blend);
    this.leftArm.shoulder.rotation.z = lerp(this.leftArm.shoulder.rotation.z, 0, blend);
    this.rightArm.shoulder.rotation.z = lerp(this.rightArm.shoulder.rotation.z, 0, blend);

    if (state === 'idle' || speed < 0.6) {
      const breathe = Math.sin(this.animTime * 3.4);
      this.hips.position.y = lerp(this.hips.position.y, 0.96 + breathe * 0.022, blend);
      this.torso.rotation.x = lerp(this.torso.rotation.x, 0.05, blend);
      this.torso.rotation.y = lerp(this.torso.rotation.y, 0, blend);
      this.leftLeg.hip.rotation.x = lerp(this.leftLeg.hip.rotation.x, 0.06, blend);
      this.rightLeg.hip.rotation.x = lerp(this.rightLeg.hip.rotation.x, -0.06, blend);
      this.leftLeg.knee.rotation.x = lerp(this.leftLeg.knee.rotation.x, 0.1, blend);
      this.rightLeg.knee.rotation.x = lerp(this.rightLeg.knee.rotation.x, 0.1, blend);
      this.leftArm.shoulder.rotation.x = lerp(this.leftArm.shoulder.rotation.x, 0.12, blend);
      this.rightArm.shoulder.rotation.x = lerp(this.rightArm.shoulder.rotation.x, -0.12, blend);
      this.leftArm.elbow.rotation.x = lerp(this.leftArm.elbow.rotation.x, -0.45, blend);
      this.rightArm.elbow.rotation.x = lerp(this.rightArm.elbow.rotation.x, -0.45, blend);
    } else {
      const isSprint = state === 'sprint';
      const cadence = Math.max(4.5, speed * (isSprint ? 0.96 : 0.88));
      this.stridePhase += dt * cadence;

      const s = Math.sin(this.stridePhase);
      const c = Math.cos(this.stridePhase);
      const sign = s >= 0 ? 1 : -1;
      if (sign !== this.lastStepSign) {
        this.lastStepSign = sign;
        if (this.onFootstep) this.onFootstep(isSprint);
      }

      const strideAmp = isSprint ? 1.15 : (state === 'walk' ? 0.52 : 0.88);
      const armAmp = isSprint ? 1.25 : (state === 'walk' ? 0.45 : 0.92);
      const forwardLean = isSprint ? 0.26 : (state === 'walk' ? 0.06 : 0.15);
      const bounce = Math.abs(c) * (isSprint ? 0.13 : 0.085);

      this.hips.position.y = lerp(this.hips.position.y, 0.94 + bounce, blend);
      this.torso.rotation.x = lerp(this.torso.rotation.x, forwardLean, blend);
      this.torso.rotation.y = s * (isSprint ? 0.18 : 0.1);

      this.leftLeg.hip.rotation.x = s * strideAmp;
      this.rightLeg.hip.rotation.x = -s * strideAmp;
      this.leftLeg.knee.rotation.x = Math.max(0.08, -c * (isSprint ? 1.35 : 1.05) + 0.35);
      this.rightLeg.knee.rotation.x = Math.max(0.08, c * (isSprint ? 1.35 : 1.05) + 0.35);

      this.leftArm.shoulder.rotation.x = -s * armAmp;
      this.rightArm.shoulder.rotation.x = s * armAmp;
      const elbowBend = isSprint ? -1.45 : -1.15;
      this.leftArm.elbow.rotation.x = elbowBend + Math.max(0, s) * 0.35;
      this.rightArm.elbow.rotation.x = elbowBend + Math.max(0, -s) * 0.35;
    }

    // Overlay drinking-while-running right-arm raise cleanly without interrupting legs!
    if (this.drinkTimer > 0) {
      this.rightArm.shoulder.rotation.x = lerp(this.rightArm.shoulder.rotation.x, -1.65, 0.45);
      this.rightArm.shoulder.rotation.z = lerp(this.rightArm.shoulder.rotation.z, -0.35, 0.45);
      this.rightArm.elbow.rotation.x = lerp(this.rightArm.elbow.rotation.x, -1.55, 0.45);
      this.headGroup.rotation.x = lerp(this.headGroup.rotation.x, -0.25, 0.35);
    } else if (this.glucoseTimer > 0) {
      this.leftArm.shoulder.rotation.x = lerp(this.leftArm.shoulder.rotation.x, -1.6, 0.45);
      this.leftArm.shoulder.rotation.z = lerp(this.leftArm.shoulder.rotation.z, 0.32, 0.45);
      this.leftArm.elbow.rotation.x = lerp(this.leftArm.elbow.rotation.x, -1.55, 0.45);
      this.headGroup.rotation.x = lerp(this.headGroup.rotation.x, -0.2, 0.35);
    } else {
      this.headGroup.rotation.x = lerp(this.headGroup.rotation.x, 0, blend);
    }
  }
}
