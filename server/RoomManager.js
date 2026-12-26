import crypto from 'node:crypto';

export const SERVER_CONFIG = {
  MAX_PLAYERS_PER_ROOM: 8,
  LAP_DISTANCE: 1000,
  VALID_LAPS: [1, 2, 3, 5, 10],
  WATER_STATIONS: [250, 500, 750, 978],
  GLUCOSE_STATIONS: [180, 420, 670, 880],
  GLUCOSE_MAX_USES: 2,
  GLUCOSE_COOLDOWN_MS: 1000,
  WATER_STAMINA_RESTORE: 26,
  WATER_HYDRATION_RESTORE: 42,
  GLUCOSE_STAMINA_RESTORE: 38,
  GLUCOSE_HYDRATION_RESTORE: 12,
  GLUCOSE_BOOST_MS: 3800,
  MAX_SPEED_MPS: 19.8, // Max sprint (15.6) + glucose boost (3.2) + small latency margin
  DISCONNECT_GRACE_MS: Number(process.env.DISCONNECT_GRACE_MS || 25000),
  ROOM_IDLE_TIMEOUT_MS: Number(process.env.ROOM_IDLE_TIMEOUT_MS || 20 * 60 * 1000),
  COUNTDOWN_DURATION_MS: 3600
};

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const RUNNER_COLORS = [
  { shirtColor: 0xF5B700, shortsColor: 0x4A0E1C, headbandColor: 0x6B0F1A },
  { shirtColor: 0xE11D48, shortsColor: 0x1F2937, headbandColor: 0xFDE047 },
  { shirtColor: 0x059669, shortsColor: 0x111827, headbandColor: 0xFFF7E6 },
  { shirtColor: 0x2563EB, shortsColor: 0x1E293B, headbandColor: 0xFACC15 },
  { shirtColor: 0xEA580C, shortsColor: 0x292524, headbandColor: 0x7F1D1D },
  { shirtColor: 0x9333EA, shortsColor: 0x18181B, headbandColor: 0xFDE047 },
  { shirtColor: 0x0891B2, shortsColor: 0x0F172A, headbandColor: 0xF5C518 },
  { shirtColor: 0xBE185D, shortsColor: 0x1F2937, headbandColor: 0xFEF08A }
];

const START_LANES = [-3.3, -2.35, -1.4, -0.45, 0.45, 1.4, 2.35, 3.3];

export function sanitizeUsername(raw) {
  const cleaned = String(raw ?? '')
    .replace(/[<>&"'`]/g, '')
    .trim()
    .slice(0, 16);
  return cleaned.length >= 2 ? cleaned : `Runner${Math.floor(100 + Math.random() * 900)}`;
}

export function sanitizeBib(raw) {
  const cleaned = String(raw ?? '')
    .replace(/[^0-9A-Za-z]/g, '')
    .toUpperCase()
    .slice(0, 6);
  return cleaned.length > 0 ? cleaned : '01';
}

export function sanitizeRoomCode(raw) {
  return String(raw ?? '')
    .replace(/[^0-9A-Za-z]/g, '')
    .toUpperCase()
    .slice(0, 6);
}

export function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function loopDelta(lapD, stationD) {
  const L = SERVER_CONFIG.LAP_DISTANCE;
  let delta = stationD - lapD;
  if (delta > L / 2) delta -= L;
  if (delta < -L / 2) delta += L;
  return delta;
}

export class RoomManager {
  constructor() {
    this.rooms = new Map();          // roomCode -> Room
    this.socketToSession = new Map();// socketId -> { roomCode, playerId }
  }

  _generateUniqueCode() {
    for (let attempt = 0; attempt < 40; attempt++) {
      const bytes = crypto.randomBytes(6);
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += CODE_CHARS[bytes[i] % CODE_CHARS.length];
      }
      if (!this.rooms.has(code)) return code;
    }
    return crypto.randomBytes(3).toString('hex').toUpperCase();
  }

  _createPlayerRecord({ playerId, socketId, username, bib, slotIndex }) {
    const palette = RUNNER_COLORS[slotIndex % RUNNER_COLORS.length];
    return {
      playerId,
      socketId,
      username: sanitizeUsername(username),
      bib: sanitizeBib(bib),
      slotIndex,
      laneOffset: START_LANES[slotIndex % START_LANES.length],
      palette,
      ready: false,
      connected: true,
      disconnectedAt: null,
      joinedAt: Date.now(),

      // Server-authoritative race state
      distance: -1.8,
      lateral: START_LANES[slotIndex % START_LANES.length],
      height: 0,
      yaw: Math.PI,
      speed: 0,
      anim: 'idle',
      stamina: 100,
      hydration: 100,
      glucoseUses: 0,
      lastGlucoseUseAt: 0,
      boostUntil: 0,
      drinkUntil: 0,
      glucoseAnimUntil: 0,

      // Independent per-player station collection records (stationIndex -> lastCollectedLap)
      waterCollectedLap: {},
      glucoseCollectedLap: {},

      completedLaps: 0,
      finished: false,
      finishTime: null,
      finishRank: null,
      lastStateAt: Date.now()
    };
  }

  createRoom({ socketId, playerId, username, bib, laps = 1, includeAI = false }) {
    // Clean any stale membership for this socket first
    this.leaveRoomBySocket(socketId, true);

    const code = this._generateUniqueCode();
    const validLaps = SERVER_CONFIG.VALID_LAPS.includes(Number(laps)) ? Number(laps) : 1;
    const now = Date.now();

    const host = this._createPlayerRecord({
      playerId,
      socketId,
      username,
      bib,
      slotIndex: 0
    });

    const room = {
      code,
      hostId: host.playerId,
      laps: validLaps,
      totalDistance: validLaps * SERVER_CONFIG.LAP_DISTANCE,
      includeAI: Boolean(includeAI),
      state: 'lobby', // 'lobby' | 'countdown' | 'racing' | 'finished'
      createdAt: now,
      lastActivityAt: now,
      raceStartAt: null,
      countdownTimer: null,
      finishedCount: 0,
      players: new Map([[host.playerId, host]])
    };

    this.rooms.set(code, room);
    this.socketToSession.set(socketId, { roomCode: code, playerId: host.playerId });

    return { ok: true, room, player: host };
  }

  joinRoom({ socketId, playerId, roomCode, username, bib }) {
    const code = sanitizeRoomCode(roomCode);
    if (code.length !== 6) {
      return { ok: false, errorCode: 'INVALID_CODE', message: 'Please enter a valid 6-character room code.' };
    }

    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, errorCode: 'ROOM_NOT_FOUND', message: 'Room not found or has expired.' };
    }

    // Rejoin path if same playerId is already in this room (handles reconnect / duplicate tab safely)
    const existing = room.players.get(playerId);
    if (existing) {
      if (existing.connected && existing.socketId && existing.socketId !== socketId) {
        return {
          ok: false,
          errorCode: 'DUPLICATE_CONNECTION',
          message: 'This player session is already connected in this room.'
        };
      }
      // Restore disconnected player session!
      this.leaveRoomBySocket(socketId, true);
      existing.socketId = socketId;
      existing.connected = true;
      existing.disconnectedAt = null;
      if (username) existing.username = sanitizeUsername(username);
      if (bib) existing.bib = sanitizeBib(bib);
      existing.lastStateAt = Date.now();
      room.lastActivityAt = Date.now();
      this.socketToSession.set(socketId, { roomCode: code, playerId });
      return { ok: true, room, player: existing, reconnected: true };
    }

    if (room.state !== 'lobby') {
      return {
        ok: false,
        errorCode: 'RACE_IN_PROGRESS',
        message: 'Race has already started in this room.'
      };
    }

    if (room.players.size >= SERVER_CONFIG.MAX_PLAYERS_PER_ROOM) {
      return {
        ok: false,
        errorCode: 'ROOM_FULL',
        message: `Room is full (${SERVER_CONFIG.MAX_PLAYERS_PER_ROOM}/${SERVER_CONFIG.MAX_PLAYERS_PER_ROOM} players).`
      };
    }

    this.leaveRoomBySocket(socketId, true);

    // Find lowest free lane slot 0..7
    const usedSlots = new Set([...room.players.values()].map((p) => p.slotIndex));
    let slotIndex = 0;
    while (usedSlots.has(slotIndex) && slotIndex < SERVER_CONFIG.MAX_PLAYERS_PER_ROOM) {
      slotIndex += 1;
    }

    const player = this._createPlayerRecord({
      playerId,
      socketId,
      username,
      bib,
      slotIndex
    });

    room.players.set(player.playerId, player);
    room.lastActivityAt = Date.now();
    this.socketToSession.set(socketId, { roomCode: code, playerId: player.playerId });

    return { ok: true, room, player, reconnected: false };
  }

  getSession(socketId) {
    const info = this.socketToSession.get(socketId);
    if (!info) return null;
    const room = this.rooms.get(info.roomCode);
    if (!room) return null;
    const player = room.players.get(info.playerId);
    if (!player) return null;
    return { room, player };
  }

  setReady(socketId, ready) {
    const sess = this.getSession(socketId);
    if (!sess) return { ok: false, message: 'Not in a room.' };
    if (sess.room.state !== 'lobby') return { ok: false, message: 'Cannot change ready state during race.' };
    sess.player.ready = Boolean(ready);
    sess.room.lastActivityAt = Date.now();
    return { ok: true, room: sess.room };
  }

  updateRoomSettings(socketId, { laps, includeAI }) {
    const sess = this.getSession(socketId);
    if (!sess) return { ok: false, message: 'Not in a room.' };
    const { room, player } = sess;
    if (room.hostId !== player.playerId) {
      return { ok: false, message: 'Only the host can change room settings.' };
    }
    if (room.state !== 'lobby') {
      return { ok: false, message: 'Cannot change settings while racing.' };
    }

    if (laps !== undefined && SERVER_CONFIG.VALID_LAPS.includes(Number(laps))) {
      room.laps = Number(laps);
      room.totalDistance = room.laps * SERVER_CONFIG.LAP_DISTANCE;
    }
    if (includeAI !== undefined) {
      room.includeAI = Boolean(includeAI);
    }
    room.lastActivityAt = Date.now();
    return { ok: true, room };
  }

  kickPlayer(socketId, targetPlayerId) {
    const sess = this.getSession(socketId);
    if (!sess) return { ok: false, message: 'Not in a room.' };
    const { room, player } = sess;
    if (room.hostId !== player.playerId) {
      return { ok: false, message: 'Only the host can remove players.' };
    }
    if (targetPlayerId === player.playerId) {
      return { ok: false, message: 'Host cannot kick themselves.' };
    }
    const target = room.players.get(targetPlayerId);
    if (!target) {
      return { ok: false, message: 'Player not found in room.' };
    }

    const kickedSocketId = target.socketId;
    room.players.delete(targetPlayerId);
    if (kickedSocketId) this.socketToSession.delete(kickedSocketId);
    room.lastActivityAt = Date.now();

    return { ok: true, room, kickedSocketId, kickedUsername: target.username };
  }

  canStartRace(room, requesterId) {
    if (room.hostId !== requesterId) {
      return { ok: false, message: 'Only the room host can start the race.' };
    }
    if (room.state !== 'lobby') {
      return { ok: false, message: 'Race is already in progress.' };
    }
    const connectedPlayers = [...room.players.values()].filter((p) => p.connected);
    if (connectedPlayers.length === 0) {
      return { ok: false, message: 'No connected players in room.' };
    }
    const allReady = connectedPlayers.every((p) => p.ready);
    if (!allReady) {
      return { ok: false, message: 'All connected players must be READY before starting.' };
    }
    return { ok: true };
  }

  beginRaceCountdown(socketId, onGoCallback) {
    const sess = this.getSession(socketId);
    if (!sess) return { ok: false, message: 'Not in a room.' };
    const { room, player } = sess;
    const check = this.canStartRace(room, player.playerId);
    if (!check.ok) return check;

    // Reset all players' authoritative race state cleanly
    room.state = 'countdown';
    room.finishedCount = 0;
    room.lastActivityAt = Date.now();
    const startAt = Date.now() + SERVER_CONFIG.COUNTDOWN_DURATION_MS;
    room.raceStartAt = startAt;

    let laneIdx = 0;
    for (const p of room.players.values()) {
      p.laneOffset = START_LANES[laneIdx % START_LANES.length];
      laneIdx += 1;
      p.distance = -1.8;
      p.lateral = p.laneOffset;
      p.height = 0;
      p.yaw = Math.PI;
      p.speed = 0;
      p.anim = 'idle';
      p.stamina = 100;
      p.hydration = 100;
      p.glucoseUses = 0;
      p.lastGlucoseUseAt = 0;
      p.boostUntil = 0;
      p.drinkUntil = 0;
      p.glucoseAnimUntil = 0;
      p.waterCollectedLap = {};
      p.glucoseCollectedLap = {};
      p.completedLaps = 0;
      p.finished = false;
      p.finishTime = null;
      p.finishRank = null;
      p.lastStateAt = startAt;
    }

    if (room.countdownTimer) clearTimeout(room.countdownTimer);
    room.countdownTimer = setTimeout(() => {
      if (this.rooms.has(room.code) && room.state === 'countdown') {
        room.state = 'racing';
        room.raceStartAt = Date.now();
        for (const p of room.players.values()) {
          p.lastStateAt = room.raceStartAt;
        }
        onGoCallback(room);
      }
    }, SERVER_CONFIG.COUNTDOWN_DURATION_MS);

    return { ok: true, room, startAt };
  }

  returnToLobby(socketId) {
    const sess = this.getSession(socketId);
    if (!sess) return { ok: false, message: 'Not in a room.' };
    const { room, player } = sess;
    if (room.hostId !== player.playerId) {
      return { ok: false, message: 'Only the host can return the room to lobby.' };
    }
    if (room.countdownTimer) {
      clearTimeout(room.countdownTimer);
      room.countdownTimer = null;
    }
    room.state = 'lobby';
    room.raceStartAt = null;
    room.finishedCount = 0;
    for (const p of room.players.values()) {
      p.ready = false;
      p.finished = false;
      p.finishTime = null;
      p.finishRank = null;
    }
    room.lastActivityAt = Date.now();
    return { ok: true, room };
  }

  /**
   * Server-authoritative player movement, lap progress & finish-line validation!
   */
  handlePlayerState(socketId, payload) {
    const sess = this.getSession(socketId);
    if (!sess) return null;
    const { room, player } = sess;
    if (room.state !== 'racing') return null;

    const now = Date.now();
    const dt = Math.max(0.01, Math.min(0.6, (now - player.lastStateAt) / 1000));
    player.lastStateAt = now;
    room.lastActivityAt = now;

    if (player.finished) {
      // Allow gentle deceleration animation past finish line without altering official finishTime
      if (typeof payload.anim === 'string') player.anim = payload.anim.slice(0, 16);
      if (typeof payload.d === 'number' && Number.isFinite(payload.d)) {
        player.distance = Math.min(room.totalDistance + 30, Math.max(room.totalDistance, payload.d));
      }
      return { room, player, newlyFinished: false };
    }

    // Validate movement delta against physical maximum speed (prevents teleport / speed cheating)
    const rawD = Number(payload.d);
    if (Number.isFinite(rawD)) {
      const maxForward = SERVER_CONFIG.MAX_SPEED_MPS * dt + 2.4;
      const clampedD = clamp(rawD, Math.max(-2.5, player.distance - 3.0), player.distance + maxForward);
      player.distance = clampedD;
    }

    if (Number.isFinite(Number(payload.lat))) {
      player.lateral = clamp(Number(payload.lat), -5.5, 5.5);
    }
    if (Number.isFinite(Number(payload.y))) {
      player.height = clamp(Number(payload.y), 0, 4.0);
    }
    if (Number.isFinite(Number(payload.yaw))) {
      player.yaw = Number(payload.yaw);
    }
    if (Number.isFinite(Number(payload.spd))) {
      player.speed = clamp(Number(payload.spd), -4, SERVER_CONFIG.MAX_SPEED_MPS);
    }
    if (typeof payload.anim === 'string') {
      const allowedAnims = ['idle', 'walk', 'run', 'sprint', 'jump', 'stumble', 'victory', 'exhausted'];
      if (allowedAnims.includes(payload.anim)) player.anim = payload.anim;
    }
    if (Number.isFinite(Number(payload.st))) {
      // Keep client stamina bounded & aligned (server-side water/glucose overrides cleanly on collect/use)
      player.stamina = clamp(Number(payload.st), 0, 100);
    }
    if (Number.isFinite(Number(payload.hyd))) {
      player.hydration = clamp(Number(payload.hyd), 0, 100);
    }

    // Monotonic server-authoritative lap count
    const lapsDone = Math.floor(Math.max(0, player.distance) / SERVER_CONFIG.LAP_DISTANCE);
    if (lapsDone > player.completedLaps) {
      player.completedLaps = Math.min(room.laps, lapsDone);
    }

    // Server-authoritative race completion check (NEVER trusts client-submitted finish!)
    let newlyFinished = false;
    if (player.distance >= room.totalDistance && player.completedLaps >= room.laps) {
      player.finished = true;
      player.finishTime = Math.max(0.01, (now - room.raceStartAt) / 1000);
      room.finishedCount += 1;
      player.finishRank = room.finishedCount;
      newlyFinished = true;

      // Check if all connected human players have finished
      const allConnectedFinished = [...room.players.values()]
        .filter((p) => p.connected)
        .every((p) => p.finished);
      if (allConnectedFinished) {
        room.state = 'finished';
      }
    }

    return { room, player, newlyFinished };
  }

  /**
   * Server-authoritative independent Water Station collection (per player, per lap).
   */
  collectWater(socketId, stationIndex) {
    const sess = this.getSession(socketId);
    if (!sess) return { ok: false, message: 'Not in a room.' };
    const { room, player } = sess;
    if (room.state !== 'racing' || player.finished) return { ok: false, message: 'Not racing.' };

    const idx = Number(stationIndex);
    const stationD = SERVER_CONFIG.WATER_STATIONS[idx];
    if (stationD === undefined) return { ok: false, message: 'Invalid water station.' };

    const currentLap = Math.min(room.laps, player.completedLaps + 1);
    if ((player.waterCollectedLap[idx] ?? -1) >= currentLap) {
      return { ok: false, reason: 'ALREADY_COLLECTED' };
    }

    const lapD = ((player.distance % SERVER_CONFIG.LAP_DISTANCE) + SERVER_CONFIG.LAP_DISTANCE) % SERVER_CONFIG.LAP_DISTANCE;
    if (Math.abs(loopDelta(lapD, stationD)) > 16 || player.distance < 15) {
      return { ok: false, reason: 'TOO_FAR' };
    }

    player.waterCollectedLap[idx] = currentLap;
    player.hydration = clamp(player.hydration + SERVER_CONFIG.WATER_HYDRATION_RESTORE, 0, 100);
    player.stamina = clamp(player.stamina + SERVER_CONFIG.WATER_STAMINA_RESTORE, 0, 100);
    player.drinkUntil = Date.now() + 1650;

    return {
      ok: true,
      room,
      player,
      stationIndex: idx,
      lap: currentLap,
      stamina: player.stamina,
      hydration: player.hydration
    };
  }

  /**
   * Server-authoritative independent Glucose Station pickup (sets strictly 2 uses!).
   */
  collectGlucose(socketId, stationIndex) {
    const sess = this.getSession(socketId);
    if (!sess) return { ok: false, message: 'Not in a room.' };
    const { room, player } = sess;
    if (room.state !== 'racing' || player.finished) return { ok: false, message: 'Not racing.' };

    const idx = Number(stationIndex);
    const stationD = SERVER_CONFIG.GLUCOSE_STATIONS[idx];
    if (stationD === undefined) return { ok: false, message: 'Invalid glucose station.' };

    const currentLap = Math.min(room.laps, player.completedLaps + 1);
    if ((player.glucoseCollectedLap[idx] ?? -1) >= currentLap) {
      return { ok: false, reason: 'ALREADY_COLLECTED' };
    }

    const lapD = ((player.distance % SERVER_CONFIG.LAP_DISTANCE) + SERVER_CONFIG.LAP_DISTANCE) % SERVER_CONFIG.LAP_DISTANCE;
    if (Math.abs(loopDelta(lapD, stationD)) > 16) {
      return { ok: false, reason: 'TOO_FAR' };
    }

    player.glucoseCollectedLap[idx] = currentLap;
    player.glucoseUses = SERVER_CONFIG.GLUCOSE_MAX_USES; // STRICTLY 2 uses!

    return {
      ok: true,
      room,
      player,
      stationIndex: idx,
      lap: currentLap,
      glucoseUses: player.glucoseUses
    };
  }

  /**
   * Server-authoritative Glucose Use — STRICTLY enforces 2 -> 1 -> 0 (empty)!
   */
  useGlucose(socketId) {
    const sess = this.getSession(socketId);
    if (!sess) return { ok: false, reason: 'NO_ROOM' };
    const { room, player } = sess;
    if (room.state !== 'racing' || player.finished) return { ok: false, reason: 'NOT_RACING' };

    const now = Date.now();
    if (player.glucoseUses <= 0) {
      return { ok: false, reason: 'EMPTY', glucoseUses: 0 };
    }
    if (now - player.lastGlucoseUseAt < SERVER_CONFIG.GLUCOSE_COOLDOWN_MS) {
      return { ok: false, reason: 'COOLDOWN', glucoseUses: player.glucoseUses };
    }

    player.glucoseUses = Math.max(0, player.glucoseUses - 1);
    player.lastGlucoseUseAt = now;
    player.stamina = clamp(player.stamina + SERVER_CONFIG.GLUCOSE_STAMINA_RESTORE, 0, 100);
    player.hydration = clamp(player.hydration + SERVER_CONFIG.GLUCOSE_HYDRATION_RESTORE, 0, 100);
    player.boostUntil = now + SERVER_CONFIG.GLUCOSE_BOOST_MS;
    player.glucoseAnimUntil = now + 1450;

    return {
      ok: true,
      room,
      player,
      glucoseUses: player.glucoseUses,
      stamina: player.stamina,
      hydration: player.hydration
    };
  }

  /**
   * Handles explicit Leave Room (immediate removal) or Disconnect (grace window for reconnection).
   */
  leaveRoomBySocket(socketId, immediate = true) {
    const info = this.socketToSession.get(socketId);
    if (!info) return null;
    this.socketToSession.delete(socketId);

    const room = this.rooms.get(info.roomCode);
    if (!room) return null;

    const player = room.players.get(info.playerId);
    if (!player) return null;

    if (immediate) {
      room.players.delete(info.playerId);
      return this._afterPlayerRemoved(room, info.playerId);
    } else {
      // Mark temporarily disconnected so player can reconnect seamlessly within grace window!
      player.connected = false;
      player.socketId = null;
      player.disconnectedAt = Date.now();
      player.ready = false;

      // If NO connected players remain at all and room is still in lobby, keep brief grace or clean up via sweep
      const hostTransferred = this._maybeTransferHost(room);
      return {
        roomCode: room.code,
        room,
        deleted: false,
        temporaryDisconnect: true,
        playerId: player.playerId,
        username: player.username,
        hostTransferred
      };
    }
  }

  _maybeTransferHost(room) {
    const currentHost = room.players.get(room.hostId);
    if (currentHost && currentHost.connected) return false;

    const candidates = [...room.players.values()]
      .filter((p) => p.connected)
      .sort((a, b) => a.joinedAt - b.joinedAt);

    if (candidates.length > 0) {
      room.hostId = candidates[0].playerId;
      return true;
    }
    return false;
  }

  _afterPlayerRemoved(room, removedPlayerId) {
    if (room.players.size === 0) {
      if (room.countdownTimer) clearTimeout(room.countdownTimer);
      this.rooms.delete(room.code);
      return { roomCode: room.code, room: null, deleted: true, removedPlayerId };
    }

    const hostTransferred = this._maybeTransferHost(room);
    room.lastActivityAt = Date.now();
    return {
      roomCode: room.code,
      room,
      deleted: false,
      removedPlayerId,
      hostTransferred
    };
  }

  /**
   * Periodic cleanup sweep: removes expired disconnected players & idle/empty temporary rooms.
   */
  sweepExpired() {
    const now = Date.now();
    const changedRooms = [];
    const deletedCodes = [];

    for (const [code, room] of this.rooms.entries()) {
      let modified = false;

      // 1. Drop players who exceeded reconnect grace timeout
      for (const [pid, p] of room.players.entries()) {
        if (!p.connected && p.disconnectedAt && now - p.disconnectedAt >= SERVER_CONFIG.DISCONNECT_GRACE_MS) {
          room.players.delete(pid);
          modified = true;
        }
      }

      // 2. Delete room if empty OR inactive past ROOM_IDLE_TIMEOUT_MS
      const idleExpired = now - room.lastActivityAt >= SERVER_CONFIG.ROOM_IDLE_TIMEOUT_MS;
      const allDisconnectedLong =
        room.players.size > 0 &&
        [...room.players.values()].every((p) => !p.connected && now - (p.disconnectedAt || 0) >= SERVER_CONFIG.DISCONNECT_GRACE_MS);

      if (room.players.size === 0 || idleExpired || allDisconnectedLong) {
        if (room.countdownTimer) clearTimeout(room.countdownTimer);
        for (const p of room.players.values()) {
          if (p.socketId) this.socketToSession.delete(p.socketId);
        }
        this.rooms.delete(code);
        deletedCodes.push(code);
        continue;
      }

      if (modified) {
        this._maybeTransferHost(room);
        changedRooms.push(room);
      }
    }

    return { changedRooms, deletedCodes };
  }

  serializeRoom(room) {
    const players = [...room.players.values()]
      .sort((a, b) => a.joinedAt - b.joinedAt)
      .map((p) => ({
        playerId: p.playerId,
        username: p.username,
        bib: p.bib,
        slotIndex: p.slotIndex,
        laneOffset: p.laneOffset,
        palette: p.palette,
        ready: p.ready,
        connected: p.connected,
        isHost: p.playerId === room.hostId
      }));

    const connected = players.filter((p) => p.connected);
    const allReady = connected.length > 0 && connected.every((p) => p.ready);

    return {
      code: room.code,
      hostId: room.hostId,
      laps: room.laps,
      totalDistance: room.totalDistance,
      includeAI: room.includeAI,
      state: room.state,
      maxPlayers: SERVER_CONFIG.MAX_PLAYERS_PER_ROOM,
      allReady,
      raceStartAt: room.raceStartAt,
      players
    };
  }

  serializeRaceSnapshot(room) {
    const now = Date.now();
    const list = [...room.players.values()].map((p) => ({
      id: p.playerId,
      u: p.username,
      b: p.bib,
      c: p.connected,
      d: Number(p.distance.toFixed(2)),
      lat: Number(p.lateral.toFixed(2)),
      y: Number(p.height.toFixed(2)),
      yaw: Number(p.yaw.toFixed(3)),
      spd: Number(p.speed.toFixed(2)),
      anim: p.anim,
      lap: Math.min(room.laps, p.completedLaps + 1),
      st: Math.round(p.stamina),
      hyd: Math.round(p.hydration),
      g: p.glucoseUses,
      drk: p.drinkUntil > now,
      glu: p.glucoseAnimUntil > now,
      bst: p.boostUntil > now,
      fin: p.finished,
      ft: p.finishTime !== null ? Number(p.finishTime.toFixed(2)) : null
    }));

    // Authoritative server ranking
    const ranked = [...list].sort((a, b) => {
      if (a.fin && b.fin) return a.ft - b.ft;
      if (a.fin) return -1;
      if (b.fin) return 1;
      return b.d - a.d;
    });
    ranked.forEach((entry, idx) => {
      entry.rk = idx + 1;
    });

    return {
      t: now,
      elapsed: room.raceStartAt ? Math.max(0, (now - room.raceStartAt) / 1000) : 0,
      state: room.state,
      players: ranked
    };
  }
}
