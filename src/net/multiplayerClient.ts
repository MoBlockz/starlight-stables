import type { BiomeId, RideMode } from '../game/catalog';
import type { RemoteRiderSnapshot } from '../game3d/worldScene';
import type { HorseStyleConfig, RiderStyleConfig } from '../state/saveStore';

export interface PublicRoomInfo {
  code: string;
  hostName: string;
  biomeId: BiomeId;
  mode: RideMode;
  playerCount: number;
}

export interface MultiplayerEvents {
  onStatusChange?: (connected: boolean) => void;
  onRoomsUpdated?: (rooms: PublicRoomInfo[]) => void;
  onRoomJoined?: (info: { code: string; biomeId: BiomeId; mode: RideMode }) => void;
  onRoomError?: (message: string) => void;
  onPlayersChanged?: (players: RemoteRiderSnapshot[]) => void;
  onToast?: (message: string) => void;
  onRemoteEmote?: (emote: { fromName: string; kind: string }) => void;
}

/**
 * Browser WebSocket Client for Co-op 3D Riding.
 * Connects cleanly to `/ws` on the current server (home Wi-Fi Mac or hosted relay)
 * and degrades gracefully when offline (single-player works untouched!).
 */
export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private events: MultiplayerEvents = {};
  private remotePlayers = new Map<string, RemoteRiderSnapshot>();
  private lastSendAt = 0;

  connected = false;
  roomCode: string | null = null;
  rooms: PublicRoomInfo[] = [];

  setEvents(events: MultiplayerEvents) {
    this.events = events;
  }

  connect() {
    if (typeof window === 'undefined') return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const configuredUrl = import.meta.env.VITE_WS_URL as string | undefined;
    // On static hosts like GitHub Pages (with no relay URL configured), skip opening /ws cleanly
    if (!configuredUrl && window.location.hostname.endsWith('.github.io')) {
      this.connected = false;
      this.events.onStatusChange?.(false);
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = configuredUrl || `${protocol}//${window.location.host}/ws`;

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.addEventListener('open', () => {
        this.connected = true;
        this.events.onStatusChange?.(true);
        this.send({ type: 'list_rooms' });
      });

      ws.addEventListener('close', () => {
        this.connected = false;
        this.roomCode = null;
        this.remotePlayers.clear();
        this.events.onStatusChange?.(false);
        this.events.onPlayersChanged?.([]);
      });

      ws.addEventListener('error', () => {
        this.connected = false;
        this.events.onStatusChange?.(false);
      });

      ws.addEventListener('message', (ev) => {
        this.handleMessage(String(ev.data));
      });
    } catch {
      this.connected = false;
    }
  }

  disconnect() {
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.connected = false;
    this.roomCode = null;
    this.remotePlayers.clear();
  }

  private send(data: unknown) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data));
    }
  }

  refreshRooms() {
    if (!this.connected) this.connect();
    else this.send({ type: 'list_rooms' });
  }

  hostRoom(opts: {
    name: string;
    biomeId: BiomeId;
    mode: RideMode;
    horseStyle: HorseStyleConfig;
    riderStyle: RiderStyleConfig;
  }) {
    if (!this.connected) this.connect();
    this.send({ type: 'host_room', ...opts });
  }

  joinRoom(opts: {
    code: string;
    name: string;
    horseStyle: HorseStyleConfig;
    riderStyle: RiderStyleConfig;
  }) {
    if (!this.connected) this.connect();
    this.send({ type: 'join_room', ...opts });
  }

  leaveRoom() {
    this.send({ type: 'leave_room' });
    this.roomCode = null;
    this.remotePlayers.clear();
    this.events.onPlayersChanged?.([]);
  }

  sendPlayerState(snapshot: {
    name: string;
    x: number;
    y: number;
    z: number;
    heading: number;
    speed: number;
    gaitPhase: number;
    airborne: boolean;
    rainbowBoost: boolean;
    sayHiTimer: number;
    horseStyle: HorseStyleConfig;
    riderStyle: RiderStyleConfig;
  }) {
    if (!this.roomCode || !this.connected) return;
    const now = performance.now();
    if (now - this.lastSendAt < 50) return; // Smooth 20Hz network sync!
    this.lastSendAt = now;
    this.send({ type: 'state', ...snapshot });
  }

  sendEmote(kind: 'hi' | 'fireworks' | 'start_race') {
    if (!this.roomCode || !this.connected) return;
    this.send({ type: 'emote', kind });
  }

  getRemotePlayers(): RemoteRiderSnapshot[] {
    return Array.from(this.remotePlayers.values());
  }

  private handleMessage(raw: string) {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    if (msg.type === 'welcome' || msg.type === 'rooms') {
      const list = Array.isArray(msg.rooms) ? (msg.rooms as PublicRoomInfo[]) : [];
      this.rooms = list;
      this.events.onRoomsUpdated?.(list);
      return;
    }

    if (msg.type === 'room_joined') {
      this.roomCode = String(msg.code || '');
      this.remotePlayers.clear();
      const players = Array.isArray(msg.players) ? (msg.players as RemoteRiderSnapshot[]) : [];
      for (const p of players) this.remotePlayers.set(p.id, p);
      this.events.onPlayersChanged?.(this.getRemotePlayers());
      this.events.onRoomJoined?.({
        code: this.roomCode,
        biomeId: (msg.biomeId as BiomeId) || 'meadow',
        mode: (msg.mode as RideMode) || 'race',
      });
      return;
    }

    if (msg.type === 'room_error') {
      this.events.onRoomError?.(String(msg.message || 'Could not join that valley.'));
      return;
    }

    if (msg.type === 'player_joined' && msg.player) {
      const p = msg.player as RemoteRiderSnapshot;
      this.remotePlayers.set(p.id, p);
      this.events.onPlayersChanged?.(this.getRemotePlayers());
      this.events.onToast?.(`🐴 ${p.name} joined your valley!`);
      return;
    }

    if (msg.type === 'player_left') {
      const id = String(msg.id || '');
      const name = String(msg.name || 'Friend');
      this.remotePlayers.delete(id);
      this.events.onPlayersChanged?.(this.getRemotePlayers());
      this.events.onToast?.(`👋 ${name} headed back to the barn.`);
      return;
    }

    if (msg.type === 'player_state' && msg.player) {
      const p = msg.player as RemoteRiderSnapshot;
      this.remotePlayers.set(p.id, p);
      this.events.onPlayersChanged?.(this.getRemotePlayers());
      return;
    }

    if (msg.type === 'emote') {
      this.events.onRemoteEmote?.({
        fromName: String(msg.fromName || 'Friend'),
        kind: String(msg.kind || 'hi'),
      });
    }
  }
}

export const multiplayerClient = new MultiplayerClient();
