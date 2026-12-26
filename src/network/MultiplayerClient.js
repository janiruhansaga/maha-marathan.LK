import { io } from 'socket.io-client';

const SESSION_ID_KEY = 'mmt_mp_player_id';
const SESSION_ROOM_KEY = 'mmt_mp_active_room';

function getOrCreateTabPlayerId() {
  try {
    let id = window.sessionStorage.getItem(SESSION_ID_KEY);
    if (!id) {
      id = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
      window.sessionStorage.setItem(SESSION_ID_KEY, id);
    }
    return id;
  } catch {
    return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
  }
}

export class MultiplayerClient {
  constructor() {
    this.socket = null;
    this.playerId = getOrCreateTabPlayerId();
    this.connectionState = 'disconnected'; // 'disconnected' | 'connecting' | 'connected' | 'reconnecting'
    this.pingMs = null;
    this.room = null;
    this.lastSnapshot = null;
    this.lastJoinMeta = null;

    this._lastStateSentAt = 0;
    this._pingTimer = null;
    this._listeners = new Map();
  }

  on(event, handler) {
    if (!this._listeners.has(event)) this._listeners.set(event, new Set());
    this._listeners.get(event).add(handler);
    return () => this._listeners.get(event)?.delete(handler);
  }

  _emit(event, payload) {
    const set = this._listeners.get(event);
    if (!set) return;
    for (const fn of set) fn(payload);
  }

  _setConnectionState(state) {
    if (this.connectionState === state) return;
    this.connectionState = state;
    this._emit('connection', { state, pingMs: this.pingMs });
  }

  get isConnected() {
    return Boolean(this.socket && this.socket.connected);
  }

  get isHost() {
    return Boolean(this.room && this.room.hostId === this.playerId);
  }

  get inRoom() {
    return Boolean(this.room);
  }

  connect() {
    if (this.socket) {
      if (!this.socket.connected) {
        this._setConnectionState('connecting');
        this.socket.connect();
      }
      return;
    }

    const serverUrl = (import.meta.env.VITE_MULTIPLAYER_SERVER_URL || '').trim();
    this._setConnectionState('connecting');

    this.socket = io(serverUrl || undefined, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 12,
      reconnectionDelay: 900,
      reconnectionDelayMax: 4500,
      timeout: 8000
    });

    this.socket.on('connect', () => {
      const wasReconnecting = this.connectionState === 'reconnecting';
      this._setConnectionState('connected');
      this._startPingLoop();

      // Seamless automatic rejoin after temporary network drop!
      if (wasReconnecting && this.lastJoinMeta?.roomCode) {
        this.joinRoom(this.lastJoinMeta).then((res) => {
          if (res.ok) {
            this._emit('reconnected', res);
          } else {
            this._clearSavedRoom();
            this.room = null;
            this._emit('roomLost', { message: res.message || 'Room expired while disconnected.' });
          }
        });
      }
    });

    this.socket.on('disconnect', () => {
      this._stopPingLoop();
      this._setConnectionState(this.room ? 'reconnecting' : 'disconnected');
    });

    this.socket.io.on('reconnect_attempt', () => {
      this._setConnectionState('reconnecting');
    });

    this.socket.on('connect_error', () => {
      this._setConnectionState(this.room ? 'reconnecting' : 'disconnected');
    });

    this.socket.on('room:updated', (room) => {
      this.room = room;
      this._emit('roomUpdated', room);
    });

    this.socket.on('room:kicked', (data) => {
      this._clearSavedRoom();
      this.room = null;
      this.lastSnapshot = null;
      this._emit('kicked', data);
    });

    this.socket.on('room:notice', (notice) => {
      this._emit('notice', notice);
    });

    this.socket.on('race:countdown', (data) => {
      this.room = data.room;
      this._emit('raceCountdown', data);
    });

    this.socket.on('race:go', (data) => {
      this.lastSnapshot = data.snapshot;
      this._emit('raceGo', data);
    });

    this.socket.on('race:snapshot', (snapshot) => {
      this.lastSnapshot = snapshot;
      this._emit('raceSnapshot', snapshot);
    });

    this.socket.on('race:playerEvent', (ev) => {
      this._emit('playerEvent', ev);
    });

    this.socket.on('race:playerFinished', (ev) => {
      this.lastSnapshot = ev.snapshot;
      this._emit('playerFinished', ev);
    });
  }

  _startPingLoop() {
    this._stopPingLoop();
    const doPing = () => {
      if (!this.socket?.connected) return;
      const t0 = performance.now();
      this.socket.emit('net:ping', t0, () => {
        this.pingMs = Math.round(performance.now() - t0);
        this._emit('connection', { state: this.connectionState, pingMs: this.pingMs });
      });
    };
    doPing();
    this._pingTimer = window.setInterval(doPing, 4000);
  }

  _stopPingLoop() {
    if (this._pingTimer) {
      clearInterval(this._pingTimer);
      this._pingTimer = null;
    }
  }

  _saveActiveRoom(meta) {
    this.lastJoinMeta = meta;
    try {
      window.sessionStorage.setItem(SESSION_ROOM_KEY, JSON.stringify(meta));
    } catch {}
  }

  _clearSavedRoom() {
    this.lastJoinMeta = null;
    try {
      window.sessionStorage.removeItem(SESSION_ROOM_KEY);
    } catch {}
  }

  getSavedRoomSession() {
    try {
      const raw = window.sessionStorage.getItem(SESSION_ROOM_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  _request(event, payload = {}) {
    return new Promise((resolve) => {
      if (!this.socket || !this.socket.connected) {
        this.connect();
        const waitTimer = setTimeout(() => {
          resolve({ ok: false, message: 'Cannot connect to multiplayer server. Make sure the server is running.' });
        }, 4500);
        this.socket.once('connect', () => {
          clearTimeout(waitTimer);
          this.socket.timeout(5000).emit(event, payload, (err, res) => {
            if (err) resolve({ ok: false, message: 'Server request timed out.' });
            else resolve(res || { ok: false, message: 'No response from server.' });
          });
        });
        return;
      }

      this.socket.timeout(5000).emit(event, payload, (err, res) => {
        if (err) resolve({ ok: false, message: 'Server request timed out.' });
        else resolve(res || { ok: false, message: 'No response from server.' });
      });
    });
  }

  async createRoom({ username, bib, laps = 1, includeAI = false }) {
    const res = await this._request('room:create', {
      playerId: this.playerId,
      username,
      bib,
      laps,
      includeAI
    });
    if (res.ok) {
      this.room = res.room;
      this._saveActiveRoom({ roomCode: res.room.code, username, bib });
    }
    return res;
  }

  async joinRoom({ roomCode, username, bib }) {
    const res = await this._request('room:join', {
      playerId: this.playerId,
      roomCode,
      username,
      bib
    });
    if (res.ok) {
      this.room = res.room;
      if (res.snapshot) this.lastSnapshot = res.snapshot;
      this._saveActiveRoom({ roomCode: res.room.code, username, bib });
    }
    return res;
  }

  async setReady(ready) {
    return this._request('room:ready', { ready: Boolean(ready) });
  }

  async updateSettings(settings) {
    return this._request('room:settings', settings);
  }

  async kickPlayer(targetPlayerId) {
    return this._request('room:kick', { targetPlayerId });
  }

  async startRace() {
    return this._request('room:start', {});
  }

  async returnToLobby() {
    return this._request('room:returnLobby', {});
  }

  async leaveRoom() {
    this._clearSavedRoom();
    const res = this.socket?.connected ? await this._request('room:leave', {}) : { ok: true };
    this.room = null;
    this.lastSnapshot = null;
    return res;
  }

  sendPlayerState(payload) {
    if (!this.socket?.connected || !this.room) return;
    const now = performance.now();
    if (now - this._lastStateSentAt < 64) return; // ~15.5 Hz throttle
    this._lastStateSentAt = now;
    this.socket.emit('player:state', payload);
  }

  async collectWater(stationIndex) {
    return this._request('player:collectWater', { stationIndex });
  }

  async collectGlucose(stationIndex) {
    return this._request('player:collectGlucose', { stationIndex });
  }

  async useGlucose() {
    return this._request('player:useGlucose', {});
  }

  dispose() {
    this._stopPingLoop();
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }
}
