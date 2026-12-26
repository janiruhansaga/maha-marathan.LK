import * as THREE from 'three';
import { RunnerModel } from '../player/RunnerModel.js';
import { damp } from '../utils/MathUtils.js';

function createNametagSprite(username, bib) {
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = 76;
  const ctx = c.getContext('2d');

  // Deep maroon pill with gold Avurudu border
  ctx.fillStyle = 'rgba(42, 8, 16, 0.86)';
  ctx.beginPath();
  ctx.roundRect(6, 8, 308, 60, 18);
  ctx.fill();

  ctx.strokeStyle = '#F5C518';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#F5C518';
  ctx.font = '800 22px "Outfit", sans-serif';
  ctx.fillText(`#${bib}`, 52, 39);

  ctx.fillStyle = '#FFF7E6';
  ctx.font = '700 24px "Outfit", "Noto Sans Sinhala", sans-serif';
  ctx.fillText(String(username || 'Player').slice(0, 14), 192, 39);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
    depthWrite: false
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.65, 0.4, 1);
  sprite.position.set(0, 2.22, 0);
  return { sprite, tex, mat };
}

class RemoteRunner {
  constructor(playerMeta, track, castShadow = false) {
    this.playerId = playerMeta.playerId;
    this.username = playerMeta.username;
    this.bib = playerMeta.bib;
    this.track = track;

    const palette = playerMeta.palette || {
      shirtColor: 0x2563EB,
      shortsColor: 0x1E293B,
      headbandColor: 0xF5C518
    };

    this.profile = {
      id: playerMeta.playerId,
      nameEn: playerMeta.username,
      nameSi: playerMeta.username,
      bib: playerMeta.bib,
      shirtColor: palette.shirtColor,
      shortsColor: palette.shortsColor,
      headbandColor: palette.headbandColor,
      skinTone: 0x986745
    };

    // Keep shadows minimal on remote players for GTX 650 30+ FPS performance
    this.model = new RunnerModel(this.profile, castShadow);
    this.nametag = createNametagSprite(this.username, this.bib);
    this.model.group.add(this.nametag.sprite);

    // Current interpolated state
    this.distance = -1.8;
    this.lateral = playerMeta.laneOffset ?? 0;
    this.height = 0;
    this.yaw = Math.PI;
    this.speed = 0;
    this.anim = 'idle';
    this.connected = playerMeta.connected !== false;

    // Server authoritative targets
    this.targetDistance = this.distance;
    this.targetLateral = this.lateral;
    this.targetHeight = 0;
    this.targetYaw = Math.PI;
    this.targetSpeed = 0;
    this.lastSnapshotTime = performance.now();

    this.lap = 1;
    this.finished = false;
    this.finishTime = null;
    this.rank = 1;
    this.stamina = 100;
    this.hydration = 100;
    this.glucoseUses = 0;

    this.worldPos = new THREE.Vector3();
    this._applyWorldTransform();
  }

  applySnapshot(snap) {
    this.targetDistance = snap.d;
    this.targetLateral = snap.lat;
    this.targetHeight = snap.y;
    this.targetYaw = snap.yaw;
    this.targetSpeed = snap.spd;
    this.anim = snap.anim || 'idle';
    this.connected = snap.c !== false;
    this.lap = snap.lap || 1;
    this.finished = Boolean(snap.fin);
    this.finishTime = snap.ft;
    this.rank = snap.rk || 1;
    this.stamina = snap.st ?? 100;
    this.hydration = snap.hyd ?? 100;
    this.glucoseUses = snap.g ?? 0;
    this.lastSnapshotTime = performance.now();

    if (snap.drk && this.model.drinkTimer <= 0.1) {
      this.model.triggerDrinkAnimation(1.2);
    }
    if (snap.glu && this.model.glucoseTimer <= 0.1) {
      this.model.triggerGlucoseAnimation(1.1);
    }

    // Snap immediately if far desynced (e.g. after reconnect)
    if (Math.abs(this.targetDistance - this.distance) > 25) {
      this.distance = this.targetDistance;
      this.lateral = this.targetLateral;
      this.height = this.targetHeight;
    }
  }

  update(dt) {
    // Light bounded dead-reckoning (max 140ms) + smooth exponential damping!
    const ageSec = Math.min(0.14, Math.max(0, (performance.now() - this.lastSnapshotTime) / 1000));
    const predictedD = this.finished
      ? this.targetDistance
      : this.targetDistance + this.targetSpeed * ageSec;

    this.distance = damp(this.distance, predictedD, 11.5, dt);
    this.lateral = damp(this.lateral, this.targetLateral, 12.0, dt);
    this.height = damp(this.height, this.targetHeight, 15.0, dt);
    this.speed = damp(this.speed, this.targetSpeed, 10.0, dt);

    let yawDiff = this.targetYaw - this.yaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    this.yaw += yawDiff * (1 - Math.exp(-12 * dt));

    this._applyWorldTransform();
    this.model.group.visible = this.connected;
    this.model.update(dt, this.anim, Math.abs(this.speed), this.height);
  }

  _applyWorldTransform() {
    this.track.getWorldPosition(this.distance, this.lateral, this.worldPos);
    this.worldPos.y += this.height;
    this.model.group.position.copy(this.worldPos);
    this.model.group.rotation.y = this.yaw;
  }

  dispose() {
    this.nametag.tex.dispose();
    this.nametag.mat.dispose();
  }
}

export class RemotePlayerManager {
  constructor(track, castShadow = false) {
    this.track = track;
    this.castShadow = castShadow;
    this.group = new THREE.Group();
    this.remotes = new Map(); // playerId -> RemoteRunner
  }

  syncRoomPlayers(room, localPlayerId) {
    if (!room || !Array.isArray(room.players)) {
      this.clear();
      return;
    }

    const activeRemoteIds = new Set();
    for (const p of room.players) {
      if (p.playerId === localPlayerId) continue;
      activeRemoteIds.add(p.playerId);

      if (!this.remotes.has(p.playerId)) {
        const remote = new RemoteRunner(p, this.track, this.castShadow);
        this.remotes.set(p.playerId, remote);
        this.group.add(remote.model.group);
      } else {
        const existing = this.remotes.get(p.playerId);
        existing.connected = p.connected !== false;
        if (existing.bib !== p.bib) {
          existing.bib = p.bib;
          existing.model.setBibNumber(p.bib);
        }
      }
    }

    // Remove players who left or were kicked
    for (const [id, remote] of this.remotes.entries()) {
      if (!activeRemoteIds.has(id)) {
        this.group.remove(remote.model.group);
        remote.dispose();
        this.remotes.delete(id);
      }
    }
  }

  applySnapshot(snapshot, localPlayerId) {
    if (!snapshot || !Array.isArray(snapshot.players)) return;
    for (const ps of snapshot.players) {
      if (ps.id === localPlayerId) continue;
      const remote = this.remotes.get(ps.id);
      if (remote) {
        remote.applySnapshot(ps);
      }
    }
  }

  handlePlayerEvent(ev, localPlayerId) {
    if (!ev || ev.playerId === localPlayerId) return;
    const remote = this.remotes.get(ev.playerId);
    if (!remote) return;
    if (ev.type === 'water') {
      remote.model.triggerDrinkAnimation(1.65);
    } else if (ev.type === 'glucoseUse') {
      remote.model.triggerGlucoseAnimation(1.45);
    }
  }

  update(dt) {
    for (const remote of this.remotes.values()) {
      remote.update(dt);
    }
  }

  getRunners() {
    return [...this.remotes.values()];
  }

  clear() {
    for (const remote of this.remotes.values()) {
      this.group.remove(remote.model.group);
      remote.dispose();
    }
    this.remotes.clear();
  }
}
