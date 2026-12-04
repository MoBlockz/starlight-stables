import { WebSocketServer } from 'ws';

/**
 * Lightweight, kid-safe WebSocket Multiplayer Room Relay for Starlight Stables 3D.
 * Attaches cleanly to Vite's HTTP server on `/ws` (without touching Vite's own HMR socket!)
 * so another iPad or browser on home Wi-Fi can join the exact same 3D valley with zero extra servers.
 */

function generateRoomCode(existing) {
  for (let tries = 0; tries < 50; tries++) {
    const code = String(1000 + Math.floor(Math.random() * 9000));
    if (!existing.has(code)) return code;
  }
  return String(1000 + (Date.now() % 8999));
}

export function attachMultiplayerServer(httpServer, wsPath = '/ws') {
  if (!httpServer || httpServer.__starlightWsAttached) return;
  httpServer.__starlightWsAttached = true;

  const wss = new WebSocketServer({ noServer: true });
  /** @type {Map<string, { code: string, hostName: string, biomeId: string, mode: string, clients: Map<string, { ws: any, player: any }> }>} */
  const rooms = new Map();
  let nextClientId = 1;

  const safeSend = (ws, payload) => {
    if (ws.readyState === 1) {
      ws.send(JSON.stringify(payload));
    }
  };

  const getPublicRooms = () =>
    Array.from(rooms.values()).map((r) => ({
      code: r.code,
      hostName: r.hostName,
      biomeId: r.biomeId,
      mode: r.mode,
      playerCount: r.clients.size,
    }));

  const broadcastRoomsToAll = () => {
    const list = getPublicRooms();
    for (const client of wss.clients) {
      safeSend(client, { type: 'rooms', rooms: list });
    }
  };

  const broadcastToRoom = (room, payload, excludeId = null) => {
    for (const [id, entry] of room.clients) {
      if (id === excludeId) continue;
      safeSend(entry.ws, payload);
    }
  };

  const leaveCurrentRoom = (clientId, currentRoomRef) => {
    const code = currentRoomRef.code;
    if (!code) return;
    currentRoomRef.code = null;
    const room = rooms.get(code);
    if (!room) return;
    const leaving = room.clients.get(clientId);
    room.clients.delete(clientId);
    broadcastToRoom(room, {
      type: 'player_left',
      id: clientId,
      name: leaving?.player?.name ?? 'Rider',
    });
    if (room.clients.size === 0) {
      rooms.delete(code);
    }
    broadcastRoomsToAll();
  };

  httpServer.on('upgrade', (req, socket, head) => {
    const urlPath = (req.url || '').split('?')[0];
    if (urlPath !== wsPath) return;
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', (ws) => {
    const clientId = `p${nextClientId++}`;
    const currentRoomRef = { code: null };

    safeSend(ws, { type: 'welcome', id: clientId, rooms: getPublicRooms() });

    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'list_rooms') {
        safeSend(ws, { type: 'rooms', rooms: getPublicRooms() });
        return;
      }

      if (msg.type === 'host_room') {
        leaveCurrentRoom(clientId, currentRoomRef);
        const code = generateRoomCode(rooms);
        const player = {
          id: clientId,
          name: String(msg.name || 'Rider').slice(0, 16),
          x: Number(msg.x) || 0,
          y: Number(msg.y) || 0,
          z: Number(msg.z) || 44,
          heading: Number(msg.heading) || 1.57,
          speed: 0,
          gaitPhase: 0,
          airborne: false,
          rainbowBoost: false,
          sayHiTimer: 0,
          horseStyle: msg.horseStyle,
          riderStyle: msg.riderStyle,
        };
        const room = {
          code,
          hostName: player.name,
          biomeId: String(msg.biomeId || 'meadow'),
          mode: String(msg.mode || 'race'),
          clients: new Map([[clientId, { ws, player }]]),
        };
        rooms.set(code, room);
        currentRoomRef.code = code;

        safeSend(ws, {
          type: 'room_joined',
          code,
          biomeId: room.biomeId,
          mode: room.mode,
          players: [],
        });
        broadcastRoomsToAll();
        return;
      }

      if (msg.type === 'join_room') {
        const code = String(msg.code || '').trim();
        const room = rooms.get(code);
        if (!room) {
          safeSend(ws, { type: 'room_error', message: `Room ${code} was not found.` });
          return;
        }
        leaveCurrentRoom(clientId, currentRoomRef);

        const player = {
          id: clientId,
          name: String(msg.name || 'Friend').slice(0, 16),
          x: Number(msg.x) || 0,
          y: Number(msg.y) || 0,
          z: Number(msg.z) || 44,
          heading: Number(msg.heading) || 1.57,
          speed: 0,
          gaitPhase: 0,
          airborne: false,
          rainbowBoost: false,
          sayHiTimer: 0,
          horseStyle: msg.horseStyle,
          riderStyle: msg.riderStyle,
        };

        const existingPlayers = Array.from(room.clients.values()).map((c) => c.player);
        room.clients.set(clientId, { ws, player });
        currentRoomRef.code = code;

        safeSend(ws, {
          type: 'room_joined',
          code,
          biomeId: room.biomeId,
          mode: room.mode,
          players: existingPlayers,
        });
        broadcastToRoom(room, { type: 'player_joined', player }, clientId);
        broadcastRoomsToAll();
        return;
      }

      if (msg.type === 'leave_room') {
        leaveCurrentRoom(clientId, currentRoomRef);
        return;
      }

      if (msg.type === 'state' && currentRoomRef.code) {
        const room = rooms.get(currentRoomRef.code);
        const entry = room?.clients.get(clientId);
        if (!room || !entry) return;
        entry.player = {
          ...entry.player,
          name: String(msg.name || entry.player.name).slice(0, 16),
          x: Number(msg.x) || 0,
          y: Number(msg.y) || 0,
          z: Number(msg.z) || 0,
          heading: Number(msg.heading) || 0,
          speed: Number(msg.speed) || 0,
          gaitPhase: Number(msg.gaitPhase) || 0,
          airborne: Boolean(msg.airborne),
          rainbowBoost: Boolean(msg.rainbowBoost),
          sayHiTimer: Number(msg.sayHiTimer) || 0,
          horseStyle: msg.horseStyle ?? entry.player.horseStyle,
          riderStyle: msg.riderStyle ?? entry.player.riderStyle,
        };
        broadcastToRoom(room, { type: 'player_state', player: entry.player }, clientId);
        return;
      }

      if (msg.type === 'emote' && currentRoomRef.code) {
        const room = rooms.get(currentRoomRef.code);
        if (!room) return;
        const sender = room.clients.get(clientId)?.player;
        broadcastToRoom(
          room,
          {
            type: 'emote',
            fromId: clientId,
            fromName: sender?.name ?? 'Friend',
            kind: String(msg.kind || 'hi'),
            biomeId: msg.biomeId,
            mode: msg.mode,
          },
          clientId,
        );
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(clientId, currentRoomRef);
    });
  });
}
