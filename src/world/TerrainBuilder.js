import * as THREE from 'three';
import { createCheckeredFinishTexture } from '../utils/ProceduralTextures.js';

export class TerrainBuilder {
  constructor(track, textures) {
    this.track = track;
    this.textures = textures;
    this.group = new THREE.Group();
    this.disposables = [];

    this._buildValleyFloor();
    this._buildClosedLoopRoad();
    this._buildCountrysideSkirt();
    this._buildPaddyTerraces();
    this._buildStartFinishLine();
  }

  _buildValleyFloor() {
    // Broad lush tropical valley floor beneath the entire closed circuit so zero sky-void shows anywhere
    const floorGeo = new THREE.PlaneGeometry(900, 900, 1, 1);
    floorGeo.rotateX(-Math.PI / 2);

    const grassTex = this.textures.grass.clone();
    grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping;
    grassTex.repeat.set(64, 64);
    grassTex.needsUpdate = true;

    const mat = new THREE.MeshStandardMaterial({
      map: grassTex,
      color: 0x7CA854,
      roughness: 0.96
    });
    const floor = new THREE.Mesh(floorGeo, mat);
    floor.position.set(-140, -1.65, -90);
    floor.receiveShadow = true;
    this.group.add(floor);
    this.disposables.push(floorGeo, mat, grassTex);
  }

  _buildClosedLoopRoad() {
    const lapDist = this.track.lapDistance;
    const step = 2.5;
    const segments = Math.round(lapDist / step); // 400 seamless segments wrapping 0..1000m

    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];

    const pLeft = new THREE.Vector3();
    const pRight = new THREE.Vector3();

    for (let i = 0; i <= segments; i++) {
      const d = (i / segments) * lapDist;
      const halfW = this.track.getRoadHalfWidth(d);

      this.track.getWorldPosition(d, -halfW, pLeft);
      this.track.getWorldPosition(d, halfW, pRight);

      positions.push(pLeft.x, pLeft.y + 0.05, pLeft.z);
      positions.push(pRight.x, pRight.y + 0.05, pRight.z);
      normals.push(0, 1, 0, 0, 1, 0);

      const v = d / 6.5;
      uvs.push(0, v, 1, v);

      if (i < segments) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const e = a + 3;
        indices.push(a, b, c, b, e, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const roadTex = this.textures.dirtRoad.clone();
    roadTex.wrapS = roadTex.wrapT = THREE.RepeatWrapping;
    roadTex.repeat.set(1.25, 1);
    roadTex.needsUpdate = true;

    const mat = new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: 0.92,
      metalness: 0.02,
      color: 0xE8CBB2
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.disposables.push(geo, mat, roadTex);
  }

  _buildCountrysideSkirt() {
    const lapDist = this.track.lapDistance;
    const segments = 200; // every 5m around closed loop
    const latCols = [-48, -30, -16, -7.2, -4.6, 0, 4.6, 7.2, 16, 30, 42];
    const cols = latCols.length;

    const positions = [];
    const uvs = [];
    const colors = [];
    const indices = [];

    const tmp = new THREE.Vector3();
    const color = new THREE.Color();

    for (let r = 0; r <= segments; r++) {
      const d = (r / segments) * lapDist;
      const halfW = this.track.getRoadHalfWidth(d);

      for (let c = 0; c < cols; c++) {
        let lat = latCols[c];
        if (c === 4) lat = -halfW;
        if (c === 6) lat = halfW;

        this.track.getWorldPosition(d, lat, tmp);
        let y = this.track.getTerrainHeight(d, lat);
        if (Math.abs(lat) < halfW - 0.1) y -= 0.16;

        positions.push(tmp.x, y, tmp.z);
        uvs.push((lat + 48) / 12, d / 12);

        const absL = Math.abs(lat);
        if (d >= 255 && d <= 435 && absL > halfW + 1.5 && absL < 34) {
          color.setHex(0x88CC50); // Emerald paddy grass verge
        } else if (d >= 575 && d <= 710) {
          color.setHex(0x5A8442); // Shaded tropical forest floor
        } else if (lat < -30) {
          color.setHex(0x6B9A5D); // Outer Kandyan foothills
        } else {
          color.setHex(0x95BD65); // Sunlit village grass
        }
        colors.push(color.r, color.g, color.b);
      }
    }

    for (let r = 0; r < segments; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const a = r * cols + c;
        const b = a + 1;
        const e = a + cols;
        const f = e + 1;
        indices.push(a, b, e, b, f, e);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const grassTex = this.textures.grass.clone();
    grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping;
    grassTex.repeat.set(1, 1);
    grassTex.needsUpdate = true;

    const mat = new THREE.MeshStandardMaterial({
      map: grassTex,
      vertexColors: true,
      roughness: 0.95
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.disposables.push(geo, mat, grassTex);
  }

  _buildPaddyTerraces() {
    const paddyTex = this.textures.paddy.clone();
    paddyTex.wrapS = paddyTex.wrapT = THREE.RepeatWrapping;
    paddyTex.repeat.set(4, 12);
    paddyTex.needsUpdate = true;

    const paddyMat = new THREE.MeshStandardMaterial({
      map: paddyTex,
      color: 0x90E24A,
      roughness: 0.38,
      metalness: 0.08
    });
    const bundMat = new THREE.MeshStandardMaterial({ color: 0x7A5A3A, roughness: 0.95 });

    const pInner = new THREE.Vector3();
    const pOuter = new THREE.Vector3();

    for (const side of [-1, 1]) {
      const startD = 262;
      const endD = 426;
      const step = 8;
      const rows = Math.ceil((endD - startD) / step) + 1;

      const positions = [];
      const uvs = [];
      const indices = [];

      for (let i = 0; i < rows; i++) {
        const d = Math.min(endD, startD + i * step);
        const halfW = this.track.getRoadHalfWidth(d);
        const yBase = this.track.getElevation(d) - 0.8;

        this.track.getWorldPosition(d, side * (halfW + 3.0), pInner);
        this.track.getWorldPosition(d, side * (halfW + 28.0), pOuter);

        positions.push(pInner.x, yBase, pInner.z);
        positions.push(pOuter.x, yBase, pOuter.z);
        const v = (d - startD) / 20;
        uvs.push(0, v, 1, v);

        if (i < rows - 1) {
          const a = i * 2;
          const b = a + 1;
          const c = a + 2;
          const e = a + 3;
          if (side > 0) indices.push(a, b, c, b, e, c);
          else indices.push(a, c, b, b, c, e);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();

      const mesh = new THREE.Mesh(geo, paddyMat);
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.disposables.push(geo);

      // Mud bunds (Niyara) dividing rice paddies
      const bundGeo = new THREE.BoxGeometry(24, 0.38, 0.72);
      this.disposables.push(bundGeo);
      for (let d = 275; d <= 415; d += 22) {
        const frame = this.track.getFrame(d);
        const pos = this.track.getWorldPosition(d, side * (frame.roadHalfWidth + 15.5), new THREE.Vector3());
        pos.y = frame.position.y - 0.68;
        const bund = new THREE.Mesh(bundGeo, bundMat);
        bund.position.copy(pos);
        bund.rotation.y = frame.heading;
        this.group.add(bund);
      }
    }

    this.disposables.push(paddyMat, paddyTex, bundMat);
  }

  _buildStartFinishLine() {
    const checkerTex = createCheckeredFinishTexture();
    const lineMat = new THREE.MeshBasicMaterial({ map: checkerTex });
    this.disposables.push(checkerTex, lineMat);

    const frame = this.track.getFrame(0);
    const w = frame.roadHalfWidth * 2;
    const geo = new THREE.PlaneGeometry(w, 2.0);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, lineMat);
    mesh.position.copy(frame.position);
    mesh.position.y += 0.09;
    mesh.rotation.y = frame.heading;
    this.group.add(mesh);
    this.disposables.push(geo);
  }

  dispose() {
    for (const d of this.disposables) {
      if (d && typeof d.dispose === 'function') d.dispose();
    }
  }
}
