import * as THREE from 'three';
import { RACE_CONFIG } from '../data/Constants.js';
import { SpectatorFactory } from '../world/SpectatorFactory.js';
import { createBannerTexture } from '../utils/ProceduralTextures.js';

/**
 * Manages:
 * 1. Water Distribution Stations every 250 metres (250m, 500m, 750m, 992m) on BOTH sides of the road,
 *    with Sri Lankan volunteers extending 3D water bottles toward approaching runners, handover animation,
 *    and per-lap anti-duplicate collection tracking.
 * 2. Glucose Energy Refreshment Tables (180m, 420m, 670m, 880m) providing 2-Use Glucose Packs
 *    that restock cleanly on each new lap.
 */
export class StationManager {
  constructor(track, castShadow = true) {
    this.track = track;
    this.castShadow = castShadow;
    this.group = new THREE.Group();
    this.disposables = [];

    this.spectatorFactory = new SpectatorFactory(castShadow);
    this.waterStations = [];
    this.glucoseStations = [];

    this._initSharedMaterials();
    this._buildWaterStations();
    this._buildGlucoseStations();
  }

  _initSharedMaterials() {
    this.mats = {
      wood: new THREE.MeshStandardMaterial({ color: 0x6A4125, roughness: 0.9 }),
      waterCloth: new THREE.MeshStandardMaterial({ color: 0x0284C7, roughness: 0.7 }),
      glucoseCloth: new THREE.MeshStandardMaterial({ color: 0x15803D, roughness: 0.7 }),
      goldTrim: new THREE.MeshStandardMaterial({ color: 0xF5C518, roughness: 0.5 }),
      crate: new THREE.MeshStandardMaterial({ color: 0x0369A1, roughness: 0.8 }),
      glucosePack: new THREE.MeshStandardMaterial({
        color: 0x22C55E,
        emissive: 0x166534,
        emissiveIntensity: 0.35,
        roughness: 0.32
      }),
      cup: new THREE.MeshStandardMaterial({ color: 0xFFF7E6, roughness: 0.55 })
    };

    this.waterSignTex = createBannerTexture('ජල මධ්‍යස්ථානය', 'WATER STATION • 250m', '#075985', '#7DD3FC');
    this.glucoseSignTex = createBannerTexture('ග්ලූකෝස් ශක්තිය', 'GLUCOSE ENERGY (2 USES)', '#14532D', '#F5C518');

    this.mats.waterSign = new THREE.MeshStandardMaterial({
      map: this.waterSignTex,
      roughness: 0.6,
      side: THREE.DoubleSide
    });
    this.mats.glucoseSign = new THREE.MeshStandardMaterial({
      map: this.glucoseSignTex,
      roughness: 0.6,
      side: THREE.DoubleSide
    });

    this.disposables.push(
      this.waterSignTex,
      this.glucoseSignTex,
      ...Object.values(this.mats)
    );
  }

  _buildWaterStations() {
    const distances = RACE_CONFIG.WATER_STATION_DISTANCES; // [250, 500, 750, 992]
    const tableGeo = new THREE.BoxGeometry(3.4, 0.85, 1.0);
    const poleGeo = new THREE.CylinderGeometry(0.05, 0.06, 2.7, 6);
    const signGeo = new THREE.PlaneGeometry(3.2, 0.72);
    this.disposables.push(tableGeo, poleGeo, signGeo);

    distances.forEach((d, idx) => {
      const frame = this.track.getFrame(d);
      const volunteers = [];

      // Place realistic water distribution tables + volunteers on BOTH sides of the village road!
      for (const side of [-1, 1]) {
        const stationGroup = new THREE.Group();
        const tableLat = side * (frame.roadHalfWidth + 1.55);
        const pos = this.track.getWorldPosition(d, tableLat, new THREE.Vector3());
        pos.y = this.track.getTerrainHeight(d, tableLat);

        stationGroup.position.copy(pos);
        // Face cleanly toward the road centerline!
        stationGroup.rotation.y = frame.heading + (side > 0 ? -Math.PI / 2 : Math.PI / 2);

        // Table with blue Avurudu marathon cloth
        const table = new THREE.Mesh(tableGeo, this.mats.waterCloth);
        table.position.set(0, 0.43, -0.35);
        table.castShadow = this.castShadow;
        table.receiveShadow = true;
        stationGroup.add(table);

        // Canopy poles + overhead "WATER STATION" sign
        for (const px of [-1.55, 1.55]) {
          const pole = new THREE.Mesh(poleGeo, this.mats.wood);
          pole.position.set(px, 1.35, -0.35);
          stationGroup.add(pole);
        }
        const sign = new THREE.Mesh(signGeo, this.mats.waterSign);
        sign.position.set(0, 2.42, -0.35);
        stationGroup.add(sign);

        // Display row of 5 realistic water bottles on the refreshment table
        for (let b = -2; b <= 2; b++) {
          const bottle = this.spectatorFactory.createWaterBottleMesh();
          bottle.position.set(b * 0.52, 0.96, -0.15);
          stationGroup.add(bottle);
        }

        // Volunteer spectator standing in front of table holding a bottle ready to hand over!
        const volType = (idx + (side > 0 ? 1 : 0)) % 2 === 0 ? 'woman' : 'man';
        const volunteer = this.spectatorFactory.createHuman(volType, idx * 3 + (side > 0 ? 1 : 0), {
          animStyle: 'waving',
          withWaterBottle: true
        });
        volunteer.group.position.set(0, 0, 0.42);
        volunteer.baseY = 0;
        stationGroup.add(volunteer.group);
        volunteers.push(volunteer);

        this.group.add(stationGroup);
      }

      this.waterStations.push({
        id: `water_${idx}`,
        index: idx,
        d,
        volunteers,
        lastCollectedLap: -1 // Ensures 1 collection per station per lap, auto-refreshes next lap!
      });
    });
  }

  _buildGlucoseStations() {
    const distances = RACE_CONFIG.GLUCOSE_STATION_DISTANCES; // [180, 420, 670, 880]
    const tableGeo = new THREE.BoxGeometry(2.6, 0.84, 0.95);
    const poleGeo = new THREE.CylinderGeometry(0.045, 0.055, 2.45, 6);
    const signGeo = new THREE.PlaneGeometry(2.7, 0.66);
    const packGeo = new THREE.BoxGeometry(0.18, 0.24, 0.08);
    const cupGeo = new THREE.CylinderGeometry(0.06, 0.045, 0.14, 7);
    this.disposables.push(tableGeo, poleGeo, signGeo, packGeo, cupGeo);

    distances.forEach((d, idx) => {
      const frame = this.track.getFrame(d);
      // Alternate sides cleanly so runners can spot tables easily along the road
      const side = idx % 2 === 0 ? 1 : -1;
      const lat = side * (frame.roadHalfWidth + 1.45);
      const pos = this.track.getWorldPosition(d, lat, new THREE.Vector3());
      pos.y = this.track.getTerrainHeight(d, lat);

      const group = new THREE.Group();
      group.position.copy(pos);
      group.rotation.y = frame.heading + (side > 0 ? -Math.PI / 2 : Math.PI / 2);

      // Village refreshment table with emerald & gold cloth
      const table = new THREE.Mesh(tableGeo, this.mats.glucoseCloth);
      table.position.set(0, 0.42, 0);
      table.castShadow = this.castShadow;
      table.receiveShadow = true;
      group.add(table);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(2.64, 0.1, 0.99), this.mats.goldTrim);
      trim.position.set(0, 0.84, 0);
      group.add(trim);

      for (const px of [-1.2, 1.2]) {
        const pole = new THREE.Mesh(poleGeo, this.mats.wood);
        pole.position.set(px, 1.22, -0.35);
        group.add(pole);
      }

      const sign = new THREE.Mesh(signGeo, this.mats.glucoseSign);
      sign.position.set(0, 2.22, -0.35);
      group.add(sign);

      // Glowing floating pickup glucose packs on table
      const packMeshes = [];
      for (const px of [-0.65, 0, 0.65]) {
        const pack = new THREE.Mesh(packGeo, this.mats.glucosePack);
        pack.position.set(px, 1.02, 0.15);
        group.add(pack);
        packMeshes.push(pack);
      }

      // Energy cups beside packs
      for (const cx of [-0.95, 0.95]) {
        const cup = new THREE.Mesh(cupGeo, this.mats.cup);
        cup.position.set(cx, 0.95, -0.1);
        group.add(cup);
      }

      // Friendly villager attendant behind the glucose table
      const attendant = this.spectatorFactory.createHuman(idx % 2 === 0 ? 'man' : 'woman', 40 + idx, {
        animStyle: 'clapping'
      });
      attendant.group.position.set(0, 0, -0.82);
      attendant.baseY = 0;
      group.add(attendant.group);

      this.group.add(group);
      this.glucoseStations.push({
        id: `glucose_${idx}`,
        index: idx,
        d,
        side,
        attendant,
        packMeshes,
        lastCollectedLap: -1
      });
    });
  }

  reset() {
    for (const ws of this.waterStations) {
      ws.lastCollectedLap = -1;
      for (const v of ws.volunteers) {
        if (v.waterBottle) v.waterBottle.visible = true;
      }
    }
    for (const gs of this.glucoseStations) {
      gs.lastCollectedLap = -1;
      for (const p of gs.packMeshes) p.visible = true;
    }
  }

  /**
   * Computes shortest signed distance along the closed 1000m loop from player's lap position to station `stationD`.
   * Positive means station is ahead of player.
   */
  _signedLoopDelta(playerLapD, stationD) {
    const L = this.track.lapDistance;
    let delta = stationD - playerLapD;
    if (delta > L / 2) delta -= L;
    if (delta < -L / 2) delta += L;
    return delta;
  }

  /**
   * Updates station volunteer handover animations, restocking on new laps, and detects active interaction prompts.
   * Returns `{ activePrompt, nearbyWaterStation, nearbyGlucoseStation }` for Game/HUD!
   */
  update(time, player, currentLap) {
    const lapD = this.track.wrapDistance(player.distance);
    let nearbyWaterStation = null;
    let nearbyGlucoseStation = null;

    // 1. Update Water Stations
    for (let i = 0; i < this.waterStations.length; i++) {
      const ws = this.waterStations[i];
      const delta = this._signedLoopDelta(lapD, ws.d);
      const absDelta = Math.abs(delta);
      const availableThisLap = ws.lastCollectedLap < currentLap;

      // Restock visible bottle automatically when entering a new lap!
      for (const v of ws.volunteers) {
        if (v.waterBottle) v.waterBottle.visible = availableThisLap;
        if (absDelta < 50) {
          // Extend arm offering water bottle as runner approaches (-4m..+20m)!
          const extending = availableThisLap && delta > -3.5 && delta < 20;
          this.spectatorFactory.animateHuman(v, time, extending);
        }
      }

      if (availableThisLap && absDelta <= 9.5 && player.distance >= 20) {
        nearbyWaterStation = ws;
      }
    }

    // 2. Update Glucose Energy Tables
    for (let i = 0; i < this.glucoseStations.length; i++) {
      const gs = this.glucoseStations[i];
      const delta = this._signedLoopDelta(lapD, gs.d);
      const absDelta = Math.abs(delta);
      const availableThisLap = gs.lastCollectedLap < currentLap;

      for (let p = 0; p < gs.packMeshes.length; p++) {
        const mesh = gs.packMeshes[p];
        mesh.visible = availableThisLap;
        if (availableThisLap && absDelta < 45) {
          mesh.rotation.y = time * 2.2 + p;
          mesh.position.y = 1.04 + Math.sin(time * 3.8 + p) * 0.06;
        }
      }

      if (absDelta < 50) {
        this.spectatorFactory.animateHuman(gs.attendant, time, false);
      }

      if (availableThisLap && absDelta <= 9.5) {
        nearbyGlucoseStation = gs;
      }
    }

    return { nearbyWaterStation, nearbyGlucoseStation };
  }

  /**
   * Attempts to collect water from `station` on `currentLap`.
   * Returns true if collected (and marks bottle handed over for this lap).
   */
  collectWater(station, currentLap) {
    if (!station || station.lastCollectedLap >= currentLap) return false;
    station.lastCollectedLap = currentLap;
    for (const v of station.volunteers) {
      if (v.waterBottle) v.waterBottle.visible = false;
    }
    return true;
  }

  /**
   * Attempts to pick up a 2-Use Glucose Pack from `station` on `currentLap`.
   * Returns true if picked up.
   */
  collectGlucose(station, currentLap) {
    if (!station || station.lastCollectedLap >= currentLap) return false;
    station.lastCollectedLap = currentLap;
    for (const p of station.packMeshes) {
      p.visible = false;
    }
    return true;
  }

  dispose() {
    for (const d of this.disposables) {
      if (d && typeof d.dispose === 'function') d.dispose();
    }
  }
}
