import * as THREE from 'three';
import { RACE_CONFIG } from '../data/Constants.js';
import { createSeededRandom } from '../utils/MathUtils.js';
import { createBannerTexture } from '../utils/ProceduralTextures.js';
import { SpectatorFactory } from './SpectatorFactory.js';

export class EnvironmentProps {
  constructor(track, textures, graphicsPreset) {
    this.track = track;
    this.textures = textures;
    this.preset = graphicsPreset;
    this.group = new THREE.Group();
    this.animatedFlags = [];
    this.spectators = [];
    this.disposables = [];

    this.rand = createSeededRandom(20260414);
    this.spectatorFactory = new SpectatorFactory(graphicsPreset.shadows);

    this._buildCoconutPalms();
    this._buildBananaPlants();
    this._buildTropicalCanopyTrees();
    this._buildRoadsideGrassAndBushes();
    this._buildVillageHousesAndShops();
    this._buildTraditionalFences();
    this._buildAvuruduBuntingAndArches();
    this._buildRealisticVillageSpectators();
  }

  _buildCoconutPalms() {
    const transforms = [];
    const density = this.preset.treeDensity;
    const lapDist = this.track.lapDistance;

    for (let d = 0; d < lapDist; d += 7) {
      const zone = this.track.getZoneAt(d);
      let spawnProb = 0.7;
      if (zone.id === 'coconut_grove') spawnProb = 1.0;
      else if (zone.id === 'paddy_road') spawnProb = 0.32;
      else if (zone.id === 'tropical_forest') spawnProb = 0.55;

      for (const side of [-1, 1]) {
        if (this.rand() > spawnProb * density) continue;

        const halfW = this.track.getRoadHalfWidth(d);
        let minLat = halfW + 4.4;
        let maxLat = halfW + 22;
        if (zone.id === 'paddy_road') {
          minLat = halfW + 21;
          maxLat = halfW + 34;
        } else if (zone.id === 'coconut_grove') {
          minLat = halfW + 3.0;
          maxLat = halfW + 25;
        }

        const lat = side * (minLat + this.rand() * (maxLat - minLat));
        const pos = this.track.getWorldPosition(d + (this.rand() - 0.5) * 4, lat, new THREE.Vector3());
        pos.y = this.track.getTerrainHeight(d, lat) - 0.15;

        transforms.push({
          pos,
          scale: 0.84 + this.rand() * 0.44,
          leanAngle: (this.rand() * 0.22 + 0.04) * (this.rand() > 0.35 ? -side : side),
          yaw: this.rand() * Math.PI * 2
        });
      }
    }

    const count = transforms.length;
    if (count === 0) return;

    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 9.6, 7, 5);
    trunkGeo.translate(0, 4.8, 0);
    const tPos = trunkGeo.attributes.position;
    for (let i = 0; i < tPos.count; i++) {
      const y = tPos.getY(i);
      tPos.setX(i, tPos.getX(i) + Math.pow(y / 9.6, 2) * 1.15);
    }
    trunkGeo.computeVertexNormals();

    const trunkMat = new THREE.MeshStandardMaterial({
      map: this.textures.bark,
      roughness: 0.92,
      color: 0xBCA386
    });

    const frondGeo = this._createPalmCrownGeometry();
    const frondMat = new THREE.MeshStandardMaterial({
      color: 0x357A28,
      roughness: 0.78,
      side: THREE.DoubleSide
    });

    const nutGeo = new THREE.DodecahedronGeometry(0.45, 0);
    nutGeo.translate(1.15, 9.15, 0);
    const nutMat = new THREE.MeshStandardMaterial({ color: 0xE68A1E, roughness: 0.44 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
    const crowns = new THREE.InstancedMesh(frondGeo, frondMat, count);
    const nuts = new THREE.InstancedMesh(nutGeo, nutMat, count);
    trunks.castShadow = this.preset.shadows;
    crowns.castShadow = this.preset.shadows;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const t = transforms[i];
      dummy.position.copy(t.pos);
      dummy.rotation.set(0, t.yaw, t.leanAngle * 0.4);
      dummy.scale.setScalar(t.scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      crowns.setMatrixAt(i, dummy.matrix);
      nuts.setMatrixAt(i, dummy.matrix);
    }

    this.group.add(trunks, crowns, nuts);
    this.disposables.push(trunkGeo, trunkMat, frondGeo, frondMat, nutGeo, nutMat);
  }

  _createPalmCrownGeometry() {
    const positions = [];
    const normals = [];
    const indices = [];
    let vOffset = 0;
    const fronds = 8;

    for (let f = 0; f < fronds; f++) {
      const ang = (f / fronds) * Math.PI * 2 + (f % 2) * 0.15;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const tilt = f % 2 === 0 ? 0.35 : -0.15;
      const len = 3.8 + (f % 3) * 0.35;

      const segs = 5;
      for (let s = 0; s <= segs; s++) {
        const u = s / segs;
        const r = u * len;
        const droop = Math.sin(u * Math.PI * 0.85) * 0.9 - u * u * 1.85 + u * tilt;
        const halfWidth = Math.sin(u * Math.PI) * 0.68 + 0.08;

        const cx = 1.15 + cosA * r;
        const cy = 9.5 + droop;
        const cz = sinA * r;
        const px = -sinA * halfWidth;
        const pz = cosA * halfWidth;

        positions.push(cx + px, cy - 0.18, cz + pz);
        positions.push(cx, cy + 0.05, cz);
        positions.push(cx - px, cy - 0.18, cz - pz);
        normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);

        if (s < segs) {
          const row0 = vOffset + s * 3;
          const row1 = row0 + 3;
          indices.push(row0, row0 + 1, row1, row0 + 1, row1 + 1, row1);
          indices.push(row0 + 1, row0 + 2, row1 + 1, row0 + 2, row1 + 2, row1 + 1);
        }
      }
      vOffset += (segs + 1) * 3;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  _buildBananaPlants() {
    const spots = [];
    const density = this.preset.treeDensity;

    for (let d = 8; d < this.track.lapDistance; d += 12) {
      const zone = this.track.getZoneAt(d);
      if (zone.id === 'paddy_road') continue;

      for (const side of [-1, 1]) {
        if (this.rand() > 0.45 * density) continue;
        const halfW = this.track.getRoadHalfWidth(d);
        const lat = side * (halfW + 3.2 + this.rand() * 6.0);
        const pos = this.track.getWorldPosition(d + (this.rand() - 0.5) * 4, lat, new THREE.Vector3());
        pos.y = this.track.getTerrainHeight(d, lat) - 0.1;
        spots.push({ pos, scale: 0.8 + this.rand() * 0.45, yaw: this.rand() * Math.PI * 2 });
      }
    }

    if (spots.length === 0) return;
    const stemGeo = new THREE.CylinderGeometry(0.14, 0.22, 2.5, 6);
    stemGeo.translate(0, 1.25, 0);
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x6A8E3F, roughness: 0.85 });

    const leafGeo = this._createBananaLeavesGeometry();
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4EA32A, roughness: 0.65, side: THREE.DoubleSide });

    const stems = new THREE.InstancedMesh(stemGeo, stemMat, spots.length);
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, spots.length);
    const dummy = new THREE.Object3D();

    for (let i = 0; i < spots.length; i++) {
      dummy.position.copy(spots[i].pos);
      dummy.rotation.set(0, spots[i].yaw, 0);
      dummy.scale.setScalar(spots[i].scale);
      dummy.updateMatrix();
      stems.setMatrixAt(i, dummy.matrix);
      leaves.setMatrixAt(i, dummy.matrix);
    }

    this.group.add(stems, leaves);
    this.disposables.push(stemGeo, stemMat, leafGeo, leafMat);
  }

  _createBananaLeavesGeometry() {
    const positions = [];
    const indices = [];
    let vOff = 0;
    for (let l = 0; l < 6; l++) {
      const ang = (l / 6) * Math.PI * 2;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      for (let s = 0; s <= 4; s++) {
        const u = s / 4;
        const r = 0.15 + u * 2.3;
        const y = 2.35 + Math.sin(u * Math.PI * 0.75) * 0.9 - u * u * 0.9;
        const w = Math.sin(u * Math.PI) * 0.45 + 0.05;
        const cx = cosA * r;
        const cz = sinA * r;
        const px = -sinA * w;
        const pz = cosA * w;
        positions.push(cx + px, y, cz + pz, cx - px, y, cz - pz);
        if (s < 4) {
          const r0 = vOff + s * 2;
          const r1 = r0 + 2;
          indices.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
        }
      }
      vOff += 10;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  _buildTropicalCanopyTrees() {
    const spots = [];
    const density = this.preset.treeDensity;

    for (let d = 10; d < this.track.lapDistance; d += 10) {
      const zone = this.track.getZoneAt(d);
      let prob = 0.25;
      if (zone.id === 'tropical_forest') prob = 0.95;
      else if (zone.id === 'paddy_road') prob = 0.08;

      for (const side of [-1, 1]) {
        if (this.rand() > prob * density) continue;
        const halfW = this.track.getRoadHalfWidth(d);
        const minL = zone.id === 'tropical_forest' ? halfW + 3.2 : halfW + 9;
        const lat = side * (minL + this.rand() * 16);
        const pos = this.track.getWorldPosition(d + (this.rand() - 0.5) * 4, lat, new THREE.Vector3());
        pos.y = this.track.getTerrainHeight(d, lat) - 0.2;
        spots.push({ pos, scale: 0.85 + this.rand() * 0.7, yaw: this.rand() * Math.PI * 2 });
      }
    }

    if (spots.length === 0) return;
    const trunkGeo = new THREE.CylinderGeometry(0.32, 0.55, 4.2, 6);
    trunkGeo.translate(0, 2.1, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5B422D, roughness: 0.95 });

    const foliageGeo = new THREE.DodecahedronGeometry(2.8, 1);
    foliageGeo.scale(1.15, 0.85, 1.15);
    foliageGeo.translate(0, 5.2, 0);
    const foliageMat = new THREE.MeshStandardMaterial({ color: 0x266224, roughness: 0.85 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length);
    const canopies = new THREE.InstancedMesh(foliageGeo, foliageMat, spots.length);
    canopies.castShadow = this.preset.shadows;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < spots.length; i++) {
      dummy.position.copy(spots[i].pos);
      dummy.rotation.set(0, spots[i].yaw, 0);
      dummy.scale.setScalar(spots[i].scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      canopies.setMatrixAt(i, dummy.matrix);
    }

    this.group.add(trunks, canopies);
    this.disposables.push(trunkGeo, trunkMat, foliageGeo, foliageMat);
  }

  _buildRoadsideGrassAndBushes() {
    const count = this.preset.grassCount;
    const bushGeo = new THREE.DodecahedronGeometry(0.62, 0);
    bushGeo.scale(1.3, 0.72, 1.1);
    bushGeo.translate(0, 0.32, 0);
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x3D8028, roughness: 0.9 });

    const bushes = new THREE.InstancedMesh(bushGeo, bushMat, count);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const palette = [0x3D8028, 0x4E9432, 0x2D6920, 0x62A238];

    for (let i = 0; i < count; i++) {
      const d = this.rand() * this.track.lapDistance;
      const side = this.rand() > 0.5 ? 1 : -1;
      const halfW = this.track.getRoadHalfWidth(d);
      const lat = side * (halfW + 1.4 + this.rand() * 5.0);
      const pos = this.track.getWorldPosition(d, lat, new THREE.Vector3());
      pos.y = this.track.getTerrainHeight(d, lat) - 0.08;

      dummy.position.copy(pos);
      dummy.rotation.set(0, this.rand() * Math.PI * 2, 0);
      dummy.scale.setScalar(0.5 + this.rand() * 1.0);
      dummy.updateMatrix();
      bushes.setMatrixAt(i, dummy.matrix);

      color.setHex(palette[i % palette.length]);
      bushes.setColorAt(i, color);
    }
    bushes.instanceColor.needsUpdate = true;

    this.group.add(bushes);
    this.disposables.push(bushGeo, bushMat);
  }

  _buildVillageHousesAndShops() {
    const wallMatCream = new THREE.MeshStandardMaterial({ map: this.textures.wall, color: 0xFFF5E1, roughness: 0.9 });
    const wallMatOchre = new THREE.MeshStandardMaterial({ map: this.textures.wall, color: 0xF5D9A6, roughness: 0.9 });
    const roofMat = new THREE.MeshStandardMaterial({ map: this.textures.roof, color: 0xCC623C, roughness: 0.82 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x5A351E, roughness: 0.88 });
    const plinthMat = new THREE.MeshStandardMaterial({ color: 0x8C735B, roughness: 0.95 });
    const awningRed = new THREE.MeshStandardMaterial({ color: 0x8F1D2C, roughness: 0.8 });
    const awningGold = new THREE.MeshStandardMaterial({ color: 0xE5A91A, roughness: 0.8 });

    this.disposables.push(wallMatCream, wallMatOchre, roofMat, woodMat, plinthMat, awningRed, awningGold);

    const placements = [
      // Starting Village & Village Main Road
      { d: 22, side: -1, shop: false }, { d: 38, side: 1, shop: true },
      { d: 72, side: -1, shop: true },  { d: 102, side: 1, shop: false },
      { d: 145, side: -1, shop: false }, { d: 198, side: 1, shop: true },
      { d: 228, side: -1, shop: false },
      // Coconut Plantation Farmhouse
      { d: 472, side: -1, shop: false }, { d: 540, side: 1, shop: false },
      // Avurudu Festival Section (Bustling village shops & houses!)
      { d: 720, side: -1, shop: true }, { d: 742, side: 1, shop: true },
      { d: 778, side: -1, shop: false }, { d: 808, side: 1, shop: true },
      { d: 836, side: -1, shop: true },
      // Final Road & Finish Arena
      { d: 902, side: 1, shop: false }, { d: 942, side: -1, shop: false },
      { d: 968, side: 1, shop: true }
    ];

    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      const frame = this.track.getFrame(p.d);
      const lat = p.side * (frame.roadHalfWidth + (p.shop ? 7.8 : 10.2));
      const pos = this.track.getWorldPosition(p.d, lat, new THREE.Vector3());
      pos.y = this.track.getTerrainHeight(p.d, lat);

      const building = p.shop
        ? this._createVillageShop(wallMatOchre, roofMat, woodMat, i % 2 === 0 ? awningRed : awningGold)
        : this._createVillageHouse(i % 2 === 0 ? wallMatCream : wallMatOchre, roofMat, woodMat, plinthMat);

      building.position.copy(pos);
      building.rotation.y = frame.heading + (p.side > 0 ? -Math.PI / 2 : Math.PI / 2);
      this.group.add(building);
    }
  }

  _createVillageHouse(wallMat, roofMat, woodMat, plinthMat) {
    const house = new THREE.Group();

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.5, 6.2), plinthMat);
    plinth.position.y = 0.25;
    house.add(plinth);

    const body = new THREE.Mesh(new THREE.BoxGeometry(7.6, 3.2, 4.6), wallMat);
    body.position.set(0, 2.1, -0.5);
    body.castShadow = this.preset.shadows;
    body.receiveShadow = true;
    house.add(body);

    for (const px of [-3.3, -1.1, 1.1, 3.3]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.0, 0.22), woodMat);
      pillar.position.set(px, 1.95, 2.6);
      house.add(pillar);
    }

    const roof = new THREE.Mesh(new THREE.ConeGeometry(6.2, 2.6, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.18, 1, 0.92);
    roof.position.set(0, 4.9, 0.3);
    roof.castShadow = this.preset.shadows;
    house.add(roof);

    const door = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.2, 0.15), woodMat);
    door.position.set(0, 1.6, 1.82);
    house.add(door);

    for (const wx of [-2.2, 2.2]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.1, 0.15), woodMat);
      win.position.set(wx, 2.1, 1.82);
      house.add(win);
    }

    return house;
  }

  _createVillageShop(wallMat, roofMat, woodMat, awningMat) {
    const shop = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(5.8, 3.1, 4.4), wallMat);
    body.position.set(0, 1.55, 0);
    body.castShadow = this.preset.shadows;
    body.receiveShadow = true;
    shop.add(body);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.3, 5.4), roofMat);
    roof.position.set(0, 3.25, 0.2);
    roof.rotation.x = 0.16;
    shop.add(roof);

    const awning = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.12, 1.8), awningMat);
    awning.position.set(0, 2.45, 2.7);
    awning.rotation.x = 0.24;
    shop.add(awning);

    const counter = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.95, 0.8), woodMat);
    counter.position.set(0, 0.5, 2.3);
    shop.add(counter);

    const bananaMat = new THREE.MeshStandardMaterial({ color: 0xF5C518, roughness: 0.6 });
    const bunch = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.85, 6), bananaMat);
    bunch.rotation.x = Math.PI;
    bunch.position.set(2.1, 1.9, 2.75);
    shop.add(bunch);
    this.disposables.push(bananaMat);

    return shop;
  }

  _buildTraditionalFences() {
    const postGeo = new THREE.CylinderGeometry(0.07, 0.09, 1.25, 5);
    postGeo.translate(0, 0.62, 0);
    const railGeo = new THREE.BoxGeometry(0.08, 0.1, 4.2);
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x705136, roughness: 0.95 });
    const segments = [];

    // Leave clearings near water/glucose stations!
    const ranges = [[12, 165], [195, 236], [710, 738], [764, 864], [900, 978]];
    for (const [start, end] of ranges) {
      for (let d = start; d < end; d += 4.2) {
        for (const side of [-1, 1]) {
          const frame = this.track.getFrame(d);
          const lat = side * (frame.roadHalfWidth + 2.6);
          const pos = this.track.getWorldPosition(d, lat, new THREE.Vector3());
          pos.y = this.track.getTerrainHeight(d, lat);
          segments.push({ pos, heading: frame.heading });
        }
      }
    }

    const posts = new THREE.InstancedMesh(postGeo, woodMat, segments.length);
    const topRails = new THREE.InstancedMesh(railGeo, woodMat, segments.length);
    const midRails = new THREE.InstancedMesh(railGeo, woodMat, segments.length);
    const dummy = new THREE.Object3D();

    for (let i = 0; i < segments.length; i++) {
      const s = segments[i];
      dummy.position.copy(s.pos);
      dummy.rotation.set(0, s.heading, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      posts.setMatrixAt(i, dummy.matrix);

      dummy.position.set(s.pos.x, s.pos.y + 0.95, s.pos.z);
      dummy.updateMatrix();
      topRails.setMatrixAt(i, dummy.matrix);

      dummy.position.set(s.pos.x, s.pos.y + 0.52, s.pos.z);
      dummy.updateMatrix();
      midRails.setMatrixAt(i, dummy.matrix);
    }

    this.group.add(posts, topRails, midRails);
    this.disposables.push(postGeo, railGeo, woodMat);
  }

  _buildAvuruduBuntingAndArches() {
    // Grand Start / Finish / Lap Arch at d = 0
    this._createCeremonialArch(0, 'මහා මැරතන් තරගය', 'START • LAP • FINISH', true);

    // Checkpoints every 250m around the 1000m village loop
    for (const d of [250, 500, 750]) {
      const zone = this.track.getZoneAt(d);
      this._createCeremonialArch(d, zone.nameSi, `${d}m • ${zone.nameEn}`, false);
    }

    // Colorful Avurudu triangular bunting flags (Kodi Wel)
    const flagColors = [0xD92B2B, 0xF5C518, 0x1E8449, 0xFF7A00, 0xFFF8E7, 0x7D1B30];
    const flagMats = flagColors.map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.65, side: THREE.DoubleSide })
    );
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x7A5C38, roughness: 0.9 });
    const triGeo = new THREE.BufferGeometry();
    triGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.24, 0, 0, 0.24, 0, 0, 0, -0.48, 0], 3));
    triGeo.computeVertexNormals();

    this.disposables.push(triGeo, poleMat, ...flagMats);

    const flagDistances = [
      18, 40, 68, 100, 140, 185, 225,
      320, 385,
      465, 530,
      715, 732, 752, 772, 792, 812, 832, 852,
      895, 932, 962, 982
    ];

    for (let fIdx = 0; fIdx < flagDistances.length; fIdx++) {
      const d = flagDistances[fIdx];
      const frame = this.track.getFrame(d);
      const spanHalf = frame.roadHalfWidth + 1.8;
      const height = 5.5;

      const stringGroup = new THREE.Group();
      stringGroup.position.copy(frame.position);
      stringGroup.rotation.y = frame.heading;

      for (const side of [-1, 1]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, height + 0.4, 5), poleMat);
        pole.position.set(side * spanHalf, (height + 0.4) / 2, 0);
        stringGroup.add(pole);
      }

      const count = 11;
      for (let i = 0; i < count; i++) {
        const t = (i + 0.5) / count;
        const x = (t - 0.5) * spanHalf * 2;
        const sag = Math.sin(t * Math.PI) * 0.85;
        const flag = new THREE.Mesh(triGeo, flagMats[(i + fIdx) % flagMats.length]);
        flag.position.set(x, height - sag, 0);
        stringGroup.add(flag);
        this.animatedFlags.push({ mesh: flag, phase: i * 0.6 + fIdx });
      }

      this.group.add(stringGroup);
    }
  }

  _createCeremonialArch(d, topText, bottomText, isGrand) {
    const frame = this.track.getFrame(d);
    const halfW = frame.roadHalfWidth + 1.6;
    const height = isGrand ? 6.8 : 5.7;

    const arch = new THREE.Group();
    arch.position.copy(frame.position);
    arch.rotation.y = frame.heading;

    const pillarMat = new THREE.MeshStandardMaterial({
      color: isGrand ? 0x6B0F1A : 0x8F682B,
      roughness: 0.75
    });
    const gokkolaMat = new THREE.MeshStandardMaterial({ color: 0xEAD472, roughness: 0.7 });

    const pGeo = new THREE.CylinderGeometry(0.24, 0.3, height, 8);
    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(pGeo, pillarMat);
      pillar.position.set(side * halfW, height / 2, 0);
      pillar.castShadow = this.preset.shadows;
      arch.add(pillar);

      for (const ry of [1.6, 3.2, 4.7]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.09, 6, 12), gokkolaMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(side * halfW, ry, 0);
        arch.add(ring);
      }

      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.36, 8, 8), gokkolaMat);
      finial.position.set(side * halfW, height + 0.25, 0);
      arch.add(finial);
    }

    const bannerTex = createBannerTexture(topText, bottomText, isGrand ? '#5B0D1D' : '#1E5128', '#F5C518');
    const bannerMat = new THREE.MeshStandardMaterial({
      map: bannerTex,
      roughness: 0.6,
      side: THREE.DoubleSide
    });

    const bannerW = halfW * 2 + 0.6;
    const bannerH = isGrand ? 1.85 : 1.35;
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(bannerW, bannerH), bannerMat);
    banner.position.set(0, height - bannerH * 0.45, 0);
    banner.rotation.y = Math.PI; // Faces approaching runners cleanly left-to-right!
    arch.add(banner);

    this.group.add(arch);
    this.disposables.push(pillarMat, gokkolaMat, pGeo, bannerTex, bannerMat);
  }

  _buildRealisticVillageSpectators() {
    // Realistic Sri Lankan men, women, children, and elderly cheering along BOTH sides of the marathon!
    const density = this.preset.spectatorDensity ?? 0.85;
    const demographics = ['man', 'woman', 'child', 'elderly', 'woman', 'man'];

    const zonesToCrowd = [
      { start: 8, end: 115, step: 7.5 },    // Starting Village
      { start: 135, end: 225, step: 14.0 }, // Village Main Road
      { start: 295, end: 405, step: 20.0 }, // Paddy Field Road villagers
      { start: 455, end: 555, step: 18.0 }, // Coconut Plantation
      { start: 715, end: 845, step: 6.5 },  // Bustling Avurudu Festival Section!
      { start: 895, end: 980, step: 6.8 }   // Finish Arena cheering crowd!
    ];

    let specIdx = 0;
    for (const seg of zonesToCrowd) {
      for (let d = seg.start; d <= seg.end; d += seg.step) {
        // Avoid overlapping right on top of water/glucose station tables
        const nearStation = [...RACE_CONFIG.WATER_STATION_DISTANCES, ...RACE_CONFIG.GLUCOSE_STATION_DISTANCES]
          .some((sd) => Math.abs(sd - d) < 9);
        if (nearStation) continue;

        for (const side of [-1, 1]) {
          if (this.rand() > 0.78 * density) continue;

          const frame = this.track.getFrame(d);
          const lat = side * (frame.roadHalfWidth + 1.45 + this.rand() * 1.15);
          const pos = this.track.getWorldPosition(d + (this.rand() - 0.5) * 2.5, lat, new THREE.Vector3());
          pos.y = this.track.getTerrainHeight(d, lat);

          const type = demographics[specIdx % demographics.length];
          const human = this.spectatorFactory.createHuman(type, specIdx);
          human.baseY = pos.y;
          human.group.position.copy(pos);
          // Face cleanly toward the village road!
          human.group.rotation.y = frame.heading + (side > 0 ? -Math.PI / 2 : Math.PI / 2);

          this.group.add(human.group);
          this.spectators.push(human);
          specIdx += 1;
        }
      }
    }
  }

  /**
   * Updates animated flags & LOD-culled spectator animations around the player's position.
   * Returns count of nearby cheering spectators for proximity crowd audio!
   */
  update(time, playerWorldPos) {
    for (let i = 0; i < this.animatedFlags.length; i++) {
      const f = this.animatedFlags[i];
      f.mesh.rotation.x = Math.sin(time * 4.2 + f.phase) * 0.24;
    }

    const animDistSq = (this.preset.spectatorAnimDist || 68) ** 2;
    const crowdAudioDistSq = 28 * 28;
    let nearbyCheerers = 0;

    for (let i = 0; i < this.spectators.length; i++) {
      const h = this.spectators[i];
      const dx = h.group.position.x - playerWorldPos.x;
      const dz = h.group.position.z - playerWorldPos.z;
      const distSq = dx * dx + dz * dz;

      if (distSq <= animDistSq) {
        this.spectatorFactory.animateHuman(h, time, false);
        if (distSq <= crowdAudioDistSq) nearbyCheerers += 1;
      }
    }

    return nearbyCheerers;
  }

  dispose() {
    for (const d of this.disposables) {
      if (d && typeof d.dispose === 'function') d.dispose();
    }
  }
}
