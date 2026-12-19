import {
  ChatMessage,
  ClientMessage,
  NetClientPlayerState,
  RoomInfo,
  ServerMessage,
  VoiceSignalPayload,
  WorldSnapshot,
} from './protocol';

export type NetConnectionStatus = 'disconnected' | 'connecting' | 'connected';

export interface NetClientCallbacks {
  onStatusChange: (status: NetConnectionStatus) => void;
  onRoomUpdate: (room: RoomInfo, mySlot: number) => void;
  onRoomLeft: () => void;
  onRoomError: (message: string) => void;
  onSnapshot: (snapshot: WorldSnapshot) => void;
  onChatHistory?: (messages: ChatMessage[]) => void;
  onChatMessage?: (message: ChatMessage) => void;
  onVoiceSignal?: (fromPeerId: string, signal: VoiceSignalPayload) => void;
}

const SESSION_STORAGE_KEY = 'ddqq_online_session_v1';

function getOrCreateSessionId(): string {
  try {
    const existing = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export class NetClient {
  public readonly sessionId: string;
  private ws: WebSocket | null = null;
  private status: NetConnectionStatus = 'disconnected';
  private callbacks: NetClientCallbacks;
  private pendingQueue: ClientMessage[] = [];
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private reconnectAttempt = 0;
  private shouldStayConnected = false;

  // Track active room to auto-rejoin after brief drops
  private activeRoomCode: string | null = null;
  private lastPlayerName = '';
  private customServerHost = '';

  constructor(callbacks: NetClientCallbacks) {
    this.callbacks = callbacks;
    this.sessionId = getOrCreateSessionId();
  }

  public getStatus(): NetConnectionStatus {
    return this.status;
  }

  public setServerHost(rawHost: string): void {
    const cleaned = rawHost.trim();
    if (cleaned === this.customServerHost) return;
    this.customServerHost = cleaned;
    if (this.ws) {
      const old = this.ws;
      this.ws = null;
      this.stopPingLoop();
      try {
        old.close();
      } catch {
        // Ignore
      }
      this.setStatus('disconnected');
    }
  }

  private setStatus(next: NetConnectionStatus): void {
    if (this.status === next) return;
    this.status = next;
    this.callbacks.onStatusChange(next);
  }

  private buildWsUrl(): string {
    if (this.customServerHost) {
      let raw = this.customServerHost.trim();
      let protocol = 'ws:';
      if (/^https:\/\//i.test(raw) || /^wss:\/\//i.test(raw)) {
        protocol = 'wss:';
      }
      raw = raw.replace(/^(https?|wss?):\/\//i, '').replace(/\/.*$/, '');
      if (raw && protocol === 'ws:' && !raw.includes(':')) {
        raw = `${raw}:3000`;
      }
      return `${protocol}//${raw}/ws`;
    }
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/ws`;
  }

  public connect(): void {
    this.shouldStayConnected = true;
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    this.clearReconnectTimer();
    this.setStatus('connecting');

    let socket: WebSocket;
    try {
      socket = new WebSocket(this.buildWsUrl());
    } catch {
      this.setStatus('disconnected');
      this.scheduleReconnect();
      return;
    }

    this.ws = socket;

    socket.addEventListener('open', () => {
      if (this.ws !== socket) return;
      this.reconnectAttempt = 0;
      this.setStatus('connected');
      this.startPingLoop();

      // Rejoin previous room automatically if we dropped mid-session
      if (this.activeRoomCode && this.pendingQueue.length === 0) {
        this.sendRaw({
          type: 'room:join',
          sessionId: this.sessionId,
          roomCode: this.activeRoomCode,
          playerName: this.lastPlayerName,
        });
      }

      while (this.pendingQueue.length > 0) {
        const msg = this.pendingQueue.shift();
        if (msg) this.sendRaw(msg);
      }
    });

    socket.addEventListener('message', (event) => {
      if (typeof event.data !== 'string') return;
      let msg: ServerMessage;
      try {
        msg = JSON.parse(event.data) as ServerMessage;
      } catch {
        return;
      }
      this.handleServerMessage(msg);
    });

    socket.addEventListener('close', () => {
      if (this.ws !== socket) return;
      this.ws = null;
      this.stopPingLoop();
      this.setStatus('disconnected');
      if (this.shouldStayConnected && this.activeRoomCode) {
        this.scheduleReconnect();
      }
    });

    socket.addEventListener('error', () => {
      // Close event handles reconnect cleanly
    });
  }

  public disconnect(): void {
    this.shouldStayConnected = false;
    this.activeRoomCode = null;
    this.pendingQueue = [];
    this.clearReconnectTimer();
    this.stopPingLoop();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
    this.setStatus('disconnected');
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null) return;
    const delay = Math.min(4000, 900 + this.reconnectAttempt * 800);
    this.reconnectAttempt++;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.shouldStayConnected) {
        this.connect();
      }
    }, delay);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    this.pingTimer = window.setInterval(() => {
      this.sendRaw({ type: 'ping', ts: Date.now() });
    }, 15_000);
  }

  private stopPingLoop(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private sendRaw(msg: ClientMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(msg));
      } catch {
        // Ignore
      }
    }
  }

  private sendOrQueue(msg: ClientMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.sendRaw(msg);
      return;
    }
    this.pendingQueue.push(msg);
    this.connect();
  }

  private handleServerMessage(msg: ServerMessage): void {
    switch (msg.type) {
      case 'room:joined':
      case 'room:update':
        this.activeRoomCode = msg.room.code;
        this.callbacks.onRoomUpdate(msg.room, msg.mySlot);
        break;
      case 'room:left':
        this.activeRoomCode = null;
        this.callbacks.onRoomLeft();
        break;
      case 'room:error':
        this.callbacks.onRoomError(msg.message);
        break;
      case 'state:snapshot':
        this.callbacks.onSnapshot(msg.snapshot);
        break;
      case 'chat:history':
        this.callbacks.onChatHistory?.(msg.messages);
        break;
      case 'chat:message':
        this.callbacks.onChatMessage?.(msg.message);
        break;
      case 'voice:signal':
        this.callbacks.onVoiceSignal?.(msg.fromPeerId, msg.signal);
        break;
      case 'pong':
        break;
    }
  }

  public createRoom(playerName: string, maxPlayers: number, levelIndex: number): void {
    this.lastPlayerName = playerName.trim();
    this.pendingQueue = [];
    this.sendOrQueue({
      type: 'room:create',
      sessionId: this.sessionId,
      playerName: this.lastPlayerName,
      maxPlayers,
      levelIndex,
    });
  }

  public joinRoom(roomCode: string, playerName: string): void {
    const normalized = roomCode.trim().toUpperCase();
    this.lastPlayerName = playerName.trim();
    this.pendingQueue = [];
    this.sendOrQueue({
      type: 'room:join',
      sessionId: this.sessionId,
      roomCode: normalized,
      playerName: this.lastPlayerName,
    });
  }

  public leaveRoom(): void {
    this.activeRoomCode = null;
    this.sendRaw({ type: 'room:leave' });
  }

  public updateConfig(config: { maxPlayers?: number; levelIndex?: number }): void {
    this.sendRaw({
      type: 'room:config',
      maxPlayers: config.maxPlayers,
      levelIndex: config.levelIndex,
    });
  }

  public startGame(levelIndex?: number): void {
    this.sendRaw({ type: 'room:start', levelIndex });
  }

  public returnToLobby(): void {
    this.sendRaw({ type: 'room:return_lobby' });
  }

  public sendPlayerState(state: NetClientPlayerState): void {
    this.sendRaw({ type: 'player:state', state });
  }

  public sendSwap(targetId?: number): void {
    this.sendRaw({ type: 'action:swap', targetId });
  }

  public sendRestartKey(): void {
    this.sendRaw({ type: 'action:restart_key' });
  }

  public sendRestartLevel(): void {
    this.sendRaw({ type: 'action:restart_level' });
  }

  public sendSelectLevel(levelIndex: number): void {
    this.sendRaw({ type: 'action:select_level', levelIndex });
  }

  public sendChat(text: string): void {
    const cleaned = text.trim();
    if (!cleaned) return;
    this.sendRaw({ type: 'chat:send', text: cleaned });
  }

  public sendVoiceState(joined: boolean, muted: boolean): void {
    this.sendRaw({ type: 'voice:state', joined, muted });
  }

  public sendVoiceSignal(targetPeerId: string, signal: VoiceSignalPayload): void {
    this.sendRaw({ type: 'voice:signal', targetPeerId, signal });
  }
}
