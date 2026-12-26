import * as THREE from 'three';
import { getFaceTexture, getTraditionalClothTexture } from '../utils/HumanTextures.js';

/**
 * Reusable geometry & material factory for realistic low-poly Sri Lankan human spectators
 * (Men, Women, Children, Elderly) with articulated arms, detailed face/clothing textures,
 * and cheering/clapping/waving/idle/water-handover animations.
 */
export class SpectatorFactory {
  constructor(castShadow = false) {
    this.castShadow = castShadow;
    this._initSharedGeometries();
    this._initPalettes();
  }

  _initSharedGeometries() {
    this.geos = {
      head: new THREE.SphereGeometry(0.145, 10, 9),
      neck: new THREE.CylinderGeometry(0.055, 0.065, 0.08, 6),
      hairBun: new THREE.SphereGeometry(0.08, 7, 6),
      torso: new THREE.CylinderGeometry(0.18, 0.155, 0.52, 8),
      sarong: new THREE.CylinderGeometry(0.165, 0.21, 0.86, 8),
      sareeSkirt: new THREE.CylinderGeometry(0.16, 0.24, 0.90, 9),
      sareeSash: new THREE.BoxGeometry(0.12, 0.55, 0.26),
      leg: new THREE.CylinderGeometry(0.062, 0.05, 0.78, 6),
      upperArm: new THREE.CylinderGeometry(0.048, 0.042, 0.28, 6),
      forearm: new THREE.CylinderGeometry(0.04, 0.034, 0.26, 6),
      hand: new THREE.SphereGeometry(0.042, 6, 5),
      shoe: new THREE.BoxGeometry(0.09, 0.06, 0.19),
      cane: new THREE.CylinderGeometry(0.018, 0.015, 0.92, 5),
      // Realistic translucent marathon water bottle
      bottleBody: new THREE.CylinderGeometry(0.042, 0.044, 0.2, 8),
      bottleNeck: new THREE.CylinderGeometry(0.018, 0.036, 0.05, 8),
      bottleCap: new THREE.CylinderGeometry(0.02, 0.02, 0.022, 7)
    };

    this.bottleMat = new THREE.MeshStandardMaterial({
      color: 0x7DD3FC,
      transparent: true,
      opacity: 0.82,
      roughness: 0.18,
      metalness: 0.1
    });
    this.bottleCapMat = new THREE.MeshStandardMaterial({ color: 0x0284C7, roughness: 0.4 });
    this.bottleLabelMat = new THREE.MeshStandardMaterial({ color: 0xFFF7E6, roughness: 0.5 });
    this.caneMat = new THREE.MeshStandardMaterial({ color: 0x5C3A21, roughness: 0.9 });
    this.shoeMat = new THREE.MeshStandardMaterial({ color: 0x2B211C, roughness: 0.85 });
    this.hairDarkMat = new THREE.MeshStandardMaterial({ color: 0x1A1310, roughness: 0.9 });
    this.hairGreyMat = new THREE.MeshStandardMaterial({ color: 0xC6C8CE, roughness: 0.88 });
  }

  _initPalettes() {
    this.skinTones = ['#9E6D4B', '#8C5B3C', '#A87956', '#7B4E32', '#B2825E'];
    this.menShirts = ['#FFF7E6', '#E5B223', '#2E7D32', '#1D4ED8', '#C62828', '#EA580C'];
    this.sarongCombos = [
      ['#6B0F1A', '#F5C518'],
      ['#1B4332', '#FFF3B0'],
      ['#1E3A8A', '#F8FAFC'],
      ['#7C2D12', '#FDBA74']
    ];
    this.osariyaCombos = [
      ['#B91C1C', '#F5C518'],
      ['#7E22CE', '#FDE047'],
      ['#0F766E', '#FDE68A'],
      ['#D97706', '#FFF7E6'],
      ['#BE185D', '#FCD34D']
    ];
    this.kidColors = ['#F59E0B', '#10B981', '#EF4444', '#3B82F6', '#EC4899'];
  }

  /**
   * Create a realistic 3D Sri Lankan human spectator or water volunteer.
   * @param {'man'|'woman'|'child'|'elderly'} type
   * @param {number} seedIdx
   * @param {object} options { animStyle, withWaterBottle }
   */
  createHuman(type, seedIdx = 0, options = {}) {
    const group = new THREE.Group();
    const skinHex = this.skinTones[seedIdx % this.skinTones.length];
    const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.74 });

    const faceTex = getFaceTexture(skinHex, type === 'child' ? 'woman' : type);
    const faceMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.72 });

    // Scale by demographic (children ~0.66x, women ~0.93x, elderly ~0.94x, men 1.0x)
    const scale = type === 'child' ? 0.66 : (type === 'woman' ? 0.93 : (type === 'elderly' ? 0.94 : 1.0));
    group.scale.setScalar(scale);

    // Lower body (Sarong / Saree / Shorts+Legs)
    if (type === 'woman') {
      const [base, acc] = this.osariyaCombos[seedIdx % this.osariyaCombos.length];
      const sareeTex = getTraditionalClothTexture(base, acc, 'osariya');
      const sareeMat = new THREE.MeshStandardMaterial({ map: sareeTex, roughness: 0.68 });
      const blouseMat = new THREE.MeshStandardMaterial({ color: acc, roughness: 0.72 });

      const skirt = new THREE.Mesh(this.geos.sareeSkirt, sareeMat);
      skirt.position.y = 0.48;
      skirt.castShadow = this.castShadow;
      group.add(skirt);

      const torso = new THREE.Mesh(this.geos.torso, blouseMat);
      torso.position.y = 1.15;
      torso.castShadow = this.castShadow;
      group.add(torso);

      // Traditional diagonal Osariya / Saree pota drape across shoulder
      const sash = new THREE.Mesh(this.geos.sareeSash, sareeMat);
      sash.position.set(-0.04, 1.16, 0.03);
      sash.rotation.z = 0.42;
      group.add(sash);
    } else if (type === 'elderly') {
      const sarongTex = getTraditionalClothTexture('#F6EFE2', '#C5A572', 'sarong');
      const sarongMat = new THREE.MeshStandardMaterial({ map: sarongTex, roughness: 0.82 });
      const shirtMat = new THREE.MeshStandardMaterial({ color: '#FFFDF7', roughness: 0.8 });

      const sarong = new THREE.Mesh(this.geos.sarong, sarongMat);
      sarong.position.y = 0.46;
      sarong.castShadow = this.castShadow;
      group.add(sarong);

      const torso = new THREE.Mesh(this.geos.torso, shirtMat);
      torso.position.y = 1.14;
      torso.castShadow = this.castShadow;
      group.add(torso);

      // Optional traditional walking stick in left hand for elderly spectators
      if (!options.withWaterBottle && seedIdx % 2 === 0) {
        const cane = new THREE.Mesh(this.geos.cane, this.caneMat);
        cane.position.set(-0.27, 0.46, 0.14);
        group.add(cane);
      }
    } else if (type === 'child') {
      const shirtCol = this.kidColors[seedIdx % this.kidColors.length];
      const shirtMat = new THREE.MeshStandardMaterial({ color: shirtCol, roughness: 0.72 });
      const shortMat = new THREE.MeshStandardMaterial({ color: '#1F2937', roughness: 0.8 });

      for (const lx of [-0.08, 0.08]) {
        const leg = new THREE.Mesh(this.geos.leg, skinMat);
        leg.position.set(lx, 0.42, 0);
        group.add(leg);
        const shoe = new THREE.Mesh(this.geos.shoe, this.shoeMat);
        shoe.position.set(lx, 0.04, 0.04);
        group.add(shoe);
      }
      const shorts = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.3, 7), shortMat);
      shorts.position.y = 0.76;
      group.add(shorts);

      const torso = new THREE.Mesh(this.geos.torso, shirtMat);
      torso.position.y = 1.13;
      group.add(torso);
    } else {
      // Sri Lankan Man: either traditional sarong or casual trousers + festive shirt
      const shirtCol = this.menShirts[seedIdx % this.menShirts.length];
      const shirtTex = getTraditionalClothTexture(shirtCol, '#F5C518', 'shirt');
      const shirtMat = new THREE.MeshStandardMaterial({ map: shirtTex, roughness: 0.75 });

      if (seedIdx % 3 !== 2) {
        const [sb, sa] = this.sarongCombos[seedIdx % this.sarongCombos.length];
        const sarongTex = getTraditionalClothTexture(sb, sa, 'sarong');
        const sarongMat = new THREE.MeshStandardMaterial({ map: sarongTex, roughness: 0.8 });
        const sarong = new THREE.Mesh(this.geos.sarong, sarongMat);
        sarong.position.y = 0.46;
        sarong.castShadow = this.castShadow;
        group.add(sarong);
      } else {
        const pantMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.85 });
        for (const lx of [-0.09, 0.09]) {
          const leg = new THREE.Mesh(this.geos.leg, pantMat);
          leg.position.set(lx, 0.44, 0);
          group.add(leg);
          const shoe = new THREE.Mesh(this.geos.shoe, this.shoeMat);
          shoe.position.set(lx, 0.04, 0.04);
          group.add(shoe);
        }
      }

      const torso = new THREE.Mesh(this.geos.torso, shirtMat);
      torso.position.y = 1.15;
      torso.castShadow = this.castShadow;
      group.add(torso);
    }

    // Neck & Realistic Painted Head
    const neck = new THREE.Mesh(this.geos.neck, skinMat);
    neck.position.y = 1.44;
    group.add(neck);

    const headGroup = new THREE.Group();
    headGroup.position.y = 1.59;
    const headMesh = new THREE.Mesh(this.geos.head, faceMat);
    // Rotate sphere so UV center (x=0.5) faces +Z (front of human!)
    headMesh.rotation.y = -Math.PI / 2;
    headMesh.castShadow = this.castShadow;
    headGroup.add(headMesh);

    // Traditional hair bun (Konde) for women
    if (type === 'woman') {
      const bun = new THREE.Mesh(this.geos.hairBun, this.hairDarkMat);
      bun.position.set(0, -0.02, -0.14);
      headGroup.add(bun);
    }
    group.add(headGroup);

    // Articulated Left & Right Arms
    const leftArm = this._buildArm(-0.22, skinMat);
    const rightArm = this._buildArm(0.22, skinMat);
    group.add(leftArm.shoulder, rightArm.shoulder);

    // Optional Realistic 3D Water Bottle held in right hand (for Water Station volunteers!)
    let waterBottle = null;
    if (options.withWaterBottle) {
      waterBottle = this.createWaterBottleMesh();
      waterBottle.position.set(0, -0.26, 0.06);
      waterBottle.rotation.x = Math.PI / 2;
      rightArm.elbow.add(waterBottle);
    }

    const animStyles = ['cheering', 'clapping', 'waving', 'idle'];
    const animStyle = options.animStyle || animStyles[seedIdx % animStyles.length];

    return {
      group,
      headGroup,
      leftArm,
      rightArm,
      waterBottle,
      type,
      animStyle,
      phase: (seedIdx * 1.37) % (Math.PI * 2),
      baseY: 0,
      extendAmount: 0
    };
  }

  _buildArm(xOffset, skinMat) {
    const shoulder = new THREE.Group();
    shoulder.position.set(xOffset, 1.35, 0);

    const upper = new THREE.Mesh(this.geos.upperArm, skinMat);
    upper.position.y = -0.13;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.26;
    shoulder.add(elbow);

    const lower = new THREE.Mesh(this.geos.forearm, skinMat);
    lower.position.y = -0.12;
    elbow.add(lower);

    const hand = new THREE.Mesh(this.geos.hand, skinMat);
    hand.position.y = -0.26;
    elbow.add(hand);

    return { shoulder, elbow };
  }

  createWaterBottleMesh() {
    const bottle = new THREE.Group();
    const body = new THREE.Mesh(this.geos.bottleBody, this.bottleMat);
    bottle.add(body);

    const label = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0445, 0.0445, 0.06, 8),
      this.bottleLabelMat
    );
    bottle.add(label);

    const neck = new THREE.Mesh(this.geos.bottleNeck, this.bottleMat);
    neck.position.y = 0.125;
    bottle.add(neck);

    const cap = new THREE.Mesh(this.geos.bottleCap, this.bottleCapMat);
    cap.position.y = 0.158;
    bottle.add(cap);
    return bottle;
  }

  /**
   * Animates a spectator realistically (cheering, clapping, waving, idle, or extending water bottle).
   */
  animateHuman(h, time, isVolunteerExtending = false) {
    const t = time * 4.8 + h.phase;

    if (isVolunteerExtending) {
      // Smoothly extend right arm straight forward offering the water bottle toward the runner!
      h.rightArm.shoulder.rotation.x = -1.42 + Math.sin(t * 0.8) * 0.06;
      h.rightArm.shoulder.rotation.z = -0.08;
      h.rightArm.elbow.rotation.x = -0.12;
      h.leftArm.shoulder.rotation.x = -0.35;
      h.leftArm.shoulder.rotation.z = 0.2 + Math.sin(t) * 0.12;
      h.leftArm.elbow.rotation.x = -0.5;
      h.headGroup.rotation.y = Math.sin(t * 0.5) * 0.14;
      return;
    }

    if (h.animStyle === 'cheering') {
      const hop = Math.max(0, Math.sin(t * 1.15));
      h.group.position.y = h.baseY + hop * (h.type === 'child' ? 0.16 : 0.09);
      h.leftArm.shoulder.rotation.x = -2.55 + Math.sin(t * 1.15) * 0.28;
      h.leftArm.shoulder.rotation.z = -0.25;
      h.leftArm.elbow.rotation.x = -0.25;
      h.rightArm.shoulder.rotation.x = -2.55 - Math.sin(t * 1.15) * 0.28;
      h.rightArm.shoulder.rotation.z = 0.25;
      h.rightArm.elbow.rotation.x = -0.25;
      h.headGroup.rotation.y = Math.sin(t * 0.4) * 0.16;
    } else if (h.animStyle === 'clapping') {
      const clap = Math.abs(Math.sin(t * 1.65));
      h.group.position.y = h.baseY;
      h.leftArm.shoulder.rotation.x = -0.85;
      h.rightArm.shoulder.rotation.x = -0.85;
      h.leftArm.shoulder.rotation.z = 0.25 + clap * 0.28;
      h.rightArm.shoulder.rotation.z = -(0.25 + clap * 0.28);
      h.leftArm.elbow.rotation.x = -0.95;
      h.rightArm.elbow.rotation.x = -0.95;
      h.headGroup.rotation.x = Math.sin(t * 0.8) * 0.07;
    } else if (h.animStyle === 'waving') {
      h.group.position.y = h.baseY + Math.max(0, Math.sin(t * 0.7)) * 0.04;
      h.rightArm.shoulder.rotation.x = -2.35;
      h.rightArm.shoulder.rotation.z = 0.35 + Math.sin(t * 1.45) * 0.38;
      h.rightArm.elbow.rotation.x = -0.35;
      h.leftArm.shoulder.rotation.x = -0.15;
      h.leftArm.shoulder.rotation.z = 0.1;
      h.leftArm.elbow.rotation.x = -0.3;
      h.headGroup.rotation.y = Math.sin(t * 0.5) * 0.22;
    } else {
      // Realistic subtle idle watching the marathon
      h.group.position.y = h.baseY;
      h.leftArm.shoulder.rotation.x = Math.sin(t * 0.35) * 0.08;
      h.rightArm.shoulder.rotation.x = -Math.sin(t * 0.35) * 0.08;
      h.leftArm.shoulder.rotation.z = 0.08;
      h.rightArm.shoulder.rotation.z = -0.08;
      h.leftArm.elbow.rotation.x = -0.25;
      h.rightArm.elbow.rotation.x = -0.25;
      h.headGroup.rotation.y = Math.sin(t * 0.3) * 0.28;
    }
  }
}
