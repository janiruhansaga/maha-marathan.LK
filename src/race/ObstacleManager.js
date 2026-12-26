import * as THREE from 'three';
import { RACE_CONFIG } from '../data/Constants.js';
import { createSeededRandom } from '../utils/MathUtils.js';

export class ObstacleManager {
  constructor(track, textures, castShadow = true) {
    this.track = track;
    this.textures = textures;
    this.castShadow = castShadow;
    this.group = new THREE.Group();
    this.obstacles = [];
    this.disposables = [];

    this._buildSharedAssets();
    this._populateLoopCourse();
  }

  _buildSharedAssets() {
    this.mats = {
      stone: new THREE.MeshStandardMaterial({ color: 0x7A7268, roughness: 0.94 }),
      wood: new THREE.MeshStandardMaterial({ color: 0x6E4223, roughness: 0.88 }),
      barrierStripe: new THREE.MeshStandardMaterial({ color: 0xE8B923, roughness: 0.65 }),
      mud: new THREE.MeshStandardMaterial({
        map: this.textures.mud,
        color: 0x5B3D28,
        roughness: 0.42,
        metalness: 0.08
      }),
      puddle: new THREE.MeshStandardMaterial({
        color: 0x5A8EA3,
        roughness: 0.14,
        metalness: 0.35,
        transparent: true,
        opacity: 0.78
      }),
      branchLeaf: new THREE.MeshStandardMaterial({ color: 0x3F7A28, roughness: 0.8 })
    };

    this.geos = {
      stone: new THREE.DodecahedronGeometry(0.54, 0),
      mud: new THREE.CircleGeometry(1.5, 14),
      puddle: new THREE.CircleGeometry(1.3, 14),
      branchLog: new THREE.CylinderGeometry(0.14, 0.18, 2.4, 6)
    };
    this.geos.mud.rotateX(-Math.PI / 2);
    this.geos.puddle.rotateX(-Math.PI / 2);
    this.geos.branchLog.rotateZ(Math.PI / 2);

    this.disposables.push(...Object.values(this.mats), ...Object.values(this.geos));
  }

  _populateLoopCourse() {
    const rand = createSeededRandom(94112026);
    const types = ['stone', 'mud', 'barrier', 'branch', 'puddle'];
    const clearZones = [
      0,
      ...RACE_CONFIG.WATER_STATION_DISTANCES,
      ...RACE_CONFIG.GLUCOSE_STATION_DISTANCES
    ];

    let d = 58;
    while (d < this.track.lapDistance - 45) {
      // Keep obstacles clear of Water/Glucose stations and Start/Finish Arch!
      const tooCloseToStation = clearZones.some((cz) => {
        const diff = Math.abs(d - cz);
        return diff < 16 || Math.abs(diff - this.track.lapDistance) < 16;
      });
      if (tooCloseToStation) {
        d += 18;
        continue;
      }

      const frame = this.track.getFrame(d);
      const maxLat = Math.max(1.6, frame.roadHalfWidth - 1.35);
      const zone = this.track.getZoneAt(d);

      let type = types[Math.floor(rand() * types.length)];
      if (zone.id === 'paddy_road' && rand() < 0.55) {
        type = rand() < 0.5 ? 'mud' : 'puddle';
      } else if (zone.id === 'tropical_forest' && rand() < 0.55) {
        type = rand() < 0.5 ? 'branch' : 'stone';
      } else if (zone.id === 'festival_square' && rand() < 0.5) {
        type = 'barrier';
      }

      const lanePick = Math.floor(rand() * 3) - 1;
      const lat = lanePick * (maxLat * 0.7) + (rand() - 0.5) * 0.4;
      this._spawnObstacle(type, d, lat, frame.heading);

      d += 28 + rand() * 14;
    }
  }

  _spawnObstacle(type, d, lat, heading) {
    const pos = this.track.getWorldPosition(d, lat, new THREE.Vector3());
    let mesh;
    let halfWidth = 0.8;
    let halfLength = 0.7;
    let jumpClearHeight = 0.65;
    let behavior = 'solid';

    if (type === 'stone') {
      mesh = new THREE.Group();
      const mainRock = new THREE.Mesh(this.geos.stone, this.mats.stone);
      mainRock.scale.set(1.2, 0.75, 1.0);
      mainRock.position.y = 0.34;
      mainRock.castShadow = this.castShadow;
      mesh.add(mainRock);

      const sideRock = new THREE.Mesh(this.geos.stone, this.mats.stone);
      sideRock.scale.set(0.68, 0.5, 0.68);
      sideRock.position.set(0.52, 0.22, 0.2);
      mesh.add(sideRock);

      halfWidth = 0.92;
      halfLength = 0.72;
      jumpClearHeight = 0.55;
    } else if (type === 'mud') {
      mesh = new THREE.Mesh(this.geos.mud, this.mats.mud);
      mesh.scale.set(1.15, 1, 1.4);
      mesh.position.y = 0.08;
      halfWidth = 1.55;
      halfLength = 1.9;
      jumpClearHeight = 0.25;
      behavior = 'mud';
    } else if (type === 'puddle') {
      mesh = new THREE.Mesh(this.geos.puddle, this.mats.puddle);
      mesh.scale.set(1.2, 1, 1.3);
      mesh.position.y = 0.08;
      halfWidth = 1.4;
      halfLength = 1.6;
      jumpClearHeight = 0.2;
      behavior = 'puddle';
    } else if (type === 'barrier') {
      mesh = new THREE.Group();
      const postGeo = new THREE.BoxGeometry(0.14, 0.76, 0.14);
      const barGeo = new THREE.BoxGeometry(2.3, 0.16, 0.1);
      this.disposables.push(postGeo, barGeo);

      for (const sx of [-1.02, 1.02]) {
        const post = new THREE.Mesh(postGeo, this.mats.wood);
        post.position.set(sx, 0.38, 0);
        post.castShadow = this.castShadow;
        mesh.add(post);
      }
      const topBar = new THREE.Mesh(barGeo, this.mats.barrierStripe);
      topBar.position.set(0, 0.64, 0);
      topBar.castShadow = this.castShadow;
      mesh.add(topBar);

      const midBar = new THREE.Mesh(barGeo, this.mats.wood);
      midBar.position.set(0, 0.33, 0);
      mesh.add(midBar);

      halfWidth = 1.18;
      halfLength = 0.45;
      jumpClearHeight = 0.6;
    } else {
      mesh = new THREE.Group();
      const log = new THREE.Mesh(this.geos.branchLog, this.mats.wood);
      log.position.y = 0.2;
      log.castShadow = this.castShadow;
      mesh.add(log);

      const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), this.mats.branchLeaf);
      leaf.scale.set(1.25, 0.55, 1.05);
      leaf.position.set(1.05, 0.3, 0.15);
      mesh.add(leaf);

      halfWidth = 1.25;
      halfLength = 0.5;
      jumpClearHeight = 0.45;
    }

    mesh.position.set(pos.x, pos.y + (behavior === 'solid' ? 0.04 : 0.08), pos.z);
    mesh.rotation.y = heading;
    this.group.add(mesh);

    this.obstacles.push({
      type,
      behavior,
      d,
      lat,
      halfWidth,
      halfLength,
      jumpClearHeight,
      mesh
    });
  }

  _loopAbsDelta(lapD, obsD) {
    const L = this.track.lapDistance;
    let delta = obsD - lapD;
    if (delta > L / 2) delta -= L;
    if (delta < -L / 2) delta += L;
    return delta;
  }

  reset() {
    // Obstacles persist around the village loop cleanly across laps
  }

  update() {}

  resolveCollisions(runner) {
    const lapD = this.track.wrapDistance(runner.distance);
    const rl = runner.lateral;
    const rh = runner.heightAboveGround;

    for (let i = 0; i < this.obstacles.length; i++) {
      const o = this.obstacles[i];
      const dd = Math.abs(this._loopAbsDelta(lapD, o.d));
      if (dd > o.halfLength + 0.45) continue;

      const dl = Math.abs(o.lat - rl);
      if (dl > o.halfWidth + 0.35) continue;

      if (rh >= o.jumpClearHeight) continue;

      if (o.behavior === 'mud') {
        runner.applySurfaceSlow(RACE_CONFIG.MUD_SLOW_FACTOR);
      } else if (o.behavior === 'puddle') {
        runner.applySurfaceSlow(RACE_CONFIG.PUDDLE_SLOW_FACTOR);
      } else {
        runner.triggerStumble();
      }
    }
  }

  getUpcomingObstacles(totalD, lookAhead = 15) {
    const lapD = this.track.wrapDistance(totalD);
    const result = [];
    for (let i = 0; i < this.obstacles.length; i++) {
      const o = this.obstacles[i];
      const distAhead = this._loopAbsDelta(lapD, o.d);
      if (distAhead > -0.5 && distAhead <= lookAhead) {
        result.push({ ...o, distAhead });
      }
    }
    return result;
  }

  dispose() {
    for (const d of this.disposables) {
      if (d && typeof d.dispose === 'function') d.dispose();
    }
  }
}
