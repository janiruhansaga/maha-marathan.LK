import http from 'node:http';
import { Server } from 'socket.io';
import { RoomManager, SERVER_CONFIG } from './RoomManager.js';

const PORT = Number(process.env.PORT || 3001);
const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',').map((s) => s.trim())
  : '*';

const rooms = new RoomManager();

// Lightweight per-socket action rate limiter
const rateBuckets = new Map();
function allowAction(socketId, bucket, maxPerSec) {
  const now = Date.now();
  const key = `${socketId}:${bucket}`;
  let entry = rateBuckets.get(key);
  if (!entry || now - entry.windowStart >= 1000) {
    entry = { windowStart: now, count: 1 };
    rateBuckets.set(key, entry);
    return true;
  }
  entry.count += 1;
  return entry.count <= maxPerSec;
}

const httpServer = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        status: 'ok',
        service: 'maha-marathan-multiplayer',
        activeRooms: rooms.rooms.size,
        uptimeSec: Math.round(process.uptime())
      })
    );
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('Maha Marathan Tharagaya Multiplayer Server Running');
});

const io = new Server(httpServer, {
  cors: {
    origin: ALLOWED_ORIGINS,
    methods: ['GET', 'POST']
  },
  pingInterval: 10000,
  pingTimeout: 12000,
  maxHttpBufferSize: 16 * 1024 // Prevent oversized payload abuse
});

function broadcastRoomUpdate(room) {
  io.to(room.code).emit('room:updated', rooms.serializeRoom(room));
}

io.on('connection', (socket) => {
  // Latency ping-pong helper
  socket.on('net:ping', (clientTs, cb) => {
    if (typeof cb === 'function') cb({ clientTs, serverTs: Date.now() });
  });

  // 1. Create Temporary Private Room
  socket.on('room:create', (data = {}, cb) => {
    if (!allowAction(socket.id, 'create', 3)) {
      return cb?.({ ok: false, message: 'Too many requests. Please wait a moment.' });
    }
    const playerId = String(data.playerId || socket.id).slice(0, 64);
    const res = rooms.createRoom({
      socketId: socket.id,
      playerId,
      username: data.username,
      bib: data.bib,
      laps: data.laps,
      includeAI: data.includeAI
    });

    if (!res.ok) return cb?.(res);

    socket.join(res.room.code);
    const serialized = rooms.serializeRoom(res.room);
    cb?.({ ok: true, room: serialized, playerId: res.player.playerId });
    broadcastRoomUpdate(res.room);
  });

  // 2. Join Existing Room by 6-Character Code (also handles seamless reconnect!)
  socket.on('room:join', (data = {}, cb) => {
    if (!allowAction(socket.id, 'join', 5)) {
      return cb?.({ ok: false, message: 'Too many join attempts. Please wait a moment.' });
    }
    const playerId = String(data.playerId || socket.id).slice(0, 64);
    const res = rooms.joinRoom({
      socketId: socket.id,
      playerId,
      roomCode: data.roomCode,
      username: data.username,
      bib: data.bib
    });

    if (!res.ok) return cb?.(res);

    socket.join(res.room.code);
    const serialized = rooms.serializeRoom(res.room);
    cb?.({
      ok: true,
      room: serialized,
      playerId: res.player.playerId,
      reconnected: Boolean(res.reconnected),
      snapshot: res.room.state === 'racing' || res.room.state === 'finished'
        ? rooms.serializeRaceSnapshot(res.room)
        : null
    });

    broadcastRoomUpdate(res.room);
    if (res.reconnected) {
      socket.to(res.room.code).emit('room:notice', {
        type: 'reconnected',
        username: res.player.username
      });
    }
  });

  // 3. Ready / Not Ready Toggle
  socket.on('room:ready', (data = {}, cb) => {
    if (!allowAction(socket.id, 'ready', 6)) return cb?.({ ok: false });
    const res = rooms.setReady(socket.id, data.ready);
    if (!res.ok) return cb?.(res);
    broadcastRoomUpdate(res.room);
    cb?.({ ok: true });
  });

  // 4. Host Updates Laps / Optional AI
  socket.on('room:settings', (data = {}, cb) => {
    if (!allowAction(socket.id, 'settings', 6)) return cb?.({ ok: false });
    const res = rooms.updateRoomSettings(socket.id, data);
    if (!res.ok) return cb?.(res);
    broadcastRoomUpdate(res.room);
    cb?.({ ok: true });
  });

  // 5. Host Kicks / Removes a Player
  socket.on('room:kick', (data = {}, cb) => {
    if (!allowAction(socket.id, 'kick', 4)) return cb?.({ ok: false });
    const res = rooms.kickPlayer(socket.id, data.targetPlayerId);
    if (!res.ok) return cb?.(res);

    if (res.kickedSocketId) {
      const targetSock = io.sockets.sockets.get(res.kickedSocketId);
      if (targetSock) {
        targetSock.leave(res.room.code);
        targetSock.emit('room:kicked', { message: 'You were removed from the room by the host.' });
      }
    }
    broadcastRoomUpdate(res.room);
    cb?.({ ok: true });
  });

  // 6. Host Starts Synchronized Race Countdown
  socket.on('room:start', (_data, cb) => {
    if (!allowAction(socket.id, 'start', 3)) return cb?.({ ok: false });
    const res = rooms.beginRaceCountdown(socket.id, (startedRoom) => {
      io.to(startedRoom.code).emit('race:go', {
        serverTime: startedRoom.raceStartAt,
        snapshot: rooms.serializeRaceSnapshot(startedRoom)
      });
    });

    if (!res.ok) return cb?.(res);

    io.to(res.room.code).emit('race:countdown', {
      room: rooms.serializeRoom(res.room),
      countdownMs: SERVER_CONFIG.COUNTDOWN_DURATION_MS,
      serverNow: Date.now(),
      startAt: res.startAt
    });
    cb?.({ ok: true });
  });

  // 7. Host Returns Room to Lobby After Race
  socket.on('room:returnLobby', (_data, cb) => {
    if (!allowAction(socket.id, 'returnLobby', 3)) return cb?.({ ok: false });
    const res = rooms.returnToLobby(socket.id);
    if (!res.ok) return cb?.(res);
    broadcastRoomUpdate(res.room);
    cb?.({ ok: true });
  });

  // 8. Leave Room Explicitly
  socket.on('room:leave', (_data, cb) => {
    const sess = rooms.getSession(socket.id);
    const code = sess?.room?.code;
    const res = rooms.leaveRoomBySocket(socket.id, true);
    if (code) socket.leave(code);
    if (res && !res.deleted && res.room) {
      broadcastRoomUpdate(res.room);
    }
    cb?.({ ok: true });
  });

  // 9. Authoritative Race State Update (~15 Hz per client)
  socket.on('player:state', (payload = {}) => {
    if (!allowAction(socket.id, 'state', 30)) return;
    const res = rooms.handlePlayerState(socket.id, payload);
    if (!res) return;

    if (res.newlyFinished) {
      io.to(res.room.code).emit('race:playerFinished', {
        playerId: res.player.playerId,
        username: res.player.username,
        bib: res.player.bib,
        rank: res.player.finishRank,
        finishTime: res.player.finishTime,
        snapshot: rooms.serializeRaceSnapshot(res.room)
      });
    }
  });

  // 10. Server-Authoritative Independent Water Collection
  socket.on('player:collectWater', (data = {}, cb) => {
    if (!allowAction(socket.id, 'item', 8)) return cb?.({ ok: false });
    const res = rooms.collectWater(socket.id, data.stationIndex);
    if (!res.ok) return cb?.(res);

    io.to(res.room.code).emit('race:playerEvent', {
      type: 'water',
      playerId: res.player.playerId,
      stationIndex: res.stationIndex
    });
    cb?.({
      ok: true,
      stamina: res.stamina,
      hydration: res.hydration,
      lap: res.lap
    });
  });

  // 11. Server-Authoritative Independent Glucose Pickup (Strictly 2 Uses)
  socket.on('player:collectGlucose', (data = {}, cb) => {
    if (!allowAction(socket.id, 'item', 8)) return cb?.({ ok: false });
    const res = rooms.collectGlucose(socket.id, data.stationIndex);
    if (!res.ok) return cb?.(res);

    io.to(res.room.code).emit('race:playerEvent', {
      type: 'glucosePickup',
      playerId: res.player.playerId,
      glucoseUses: res.glucoseUses
    });
    cb?.({
      ok: true,
      glucoseUses: res.glucoseUses,
      lap: res.lap
    });
  });

  // 12. Server-Authoritative Glucose Consumption (Strictly 2 -> 1 -> 0)
  socket.on('player:useGlucose', (_data, cb) => {
    if (!allowAction(socket.id, 'item', 8)) return cb?.({ ok: false });
    const res = rooms.useGlucose(socket.id);
    if (!res.ok) return cb?.(res);

    io.to(res.room.code).emit('race:playerEvent', {
      type: 'glucoseUse',
      playerId: res.player.playerId,
      glucoseUses: res.glucoseUses,
      stamina: res.stamina
    });
    cb?.({
      ok: true,
      glucoseUses: res.glucoseUses,
      stamina: res.stamina,
      hydration: res.hydration
    });
  });

  // 13. Transient Disconnect (Grace Period for Reconnect + Host Transfer)
  socket.on('disconnect', () => {
    for (const key of rateBuckets.keys()) {
      if (key.startsWith(`${socket.id}:`)) rateBuckets.delete(key);
    }
    const res = rooms.leaveRoomBySocket(socket.id, false);
    if (res && !res.deleted && res.room) {
      broadcastRoomUpdate(res.room);
      io.to(res.room.code).emit('room:notice', {
        type: 'disconnected',
        username: res.username,
        hostTransferred: res.hostTransferred
      });
    }
  });
});

// 15 Hz authoritative snapshot broadcast for active rooms (low bandwidth, smooth interpolation!)
setInterval(() => {
  for (const room of rooms.rooms.values()) {
    if (room.state === 'racing' || room.state === 'finished') {
      io.to(room.code).emit('race:snapshot', rooms.serializeRaceSnapshot(room));
    }
  }
}, 66);

// Periodic cleanup of expired disconnected players & idle/empty temporary rooms
setInterval(() => {
  const { changedRooms } = rooms.sweepExpired();
  for (const room of changedRooms) {
    broadcastRoomUpdate(room);
  }
}, 5000);

httpServer.listen(PORT, () => {
  console.log(`[Maha Marathan Multiplayer] Server listening on port ${PORT}`);
});
