import express from 'express';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { WebSocket, WebSocketServer } from 'ws';
import { GameEngine } from './src/game/engine';
import { LEVELS } from './src/game/levels';
import {
  ChatMessage,
  ClientMessage,
  NetClientPlayerState,
  RoomInfo,
  RoomPlayerInfo,
  ServerMessage,
  VoiceSignalPayload,
} from './src/game/protocol';
import { MAX_PLAYERS, PLAYER_PALETTE } from './src/game/types';
import { InternetTunnelManager } from './src/server/tunnel';

function isDirectLoopback(req: express.Request): boolean {
  if (req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for']) {
    return false;
  }
  const addr = req.socket.remoteAddress ?? '';
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
}

const DEFAULT_PORT = Number(process.env.PORT || 3000);
const DEFAULT_IS_PROD = process.env.NODE_ENV === 'production';

export interface LanAddressInfo {
  label: string;
  ip: string;
  url: string;
}

function getLanAddresses(port: number): LanAddressInfo[] {
  const interfaces = os.networkInterfaces();
  const candidates: Array<LanAddressInfo & { priority: number }> = [];
  const seen = new Set<string>();

  for (const [ifaceName, list] of Object.entries(interfaces)) {
    if (!list) continue;
    const lower = ifaceName.toLowerCase();
    // Skip virtual docker/WSL/hyper-v adapters when real LAN exists
    const isVirtualNoise =
      lower.includes('vethernet') ||
      lower.includes('wsl') ||
      lower.includes('docker') ||
      lower.includes('vmware') ||
      lower.includes('virtualbox') ||
      lower.includes('loopback');

    for (const info of list) {
      if (!info || info.internal) continue;
      const isV4 = info.family === 'IPv4' || (info.family as unknown) === 4;
      if (!isV4 || !info.address || seen.has(info.address)) continue;
      if (info.address.startsWith('169.254.')) continue; // Link-local APIPA
      seen.add(info.address);

      let priority = 50;
      let label = ifaceName;
      if (info.address.startsWith('192.168.')) {
        priority = isVirtualNoise ? 35 : 10;
        label = isVirtualNoise ? ifaceName : 'Wi-Fi / LAN';
      } else if (info.address.startsWith('10.')) {
        priority = isVirtualNoise ? 40 : 15;
        label = isVirtualNoise ? ifaceName : 'Mạng nội bộ';
      } else if (info.address.startsWith('26.')) {
        priority = 20;
        label = 'Radmin VPN';
      } else if (info.address.startsWith('100.')) {
        priority = 22;
        label = 'Tailscale / VPN';
      } else if (info.address.startsWith('172.')) {
        priority = isVirtualNoise ? 45 : 25;
        label = isVirtualNoise ? ifaceName : 'LAN / VPN';
      }

      candidates.push({
        label,
        ip: info.address,
        url: `http://${info.address}:${port}`,
        priority,
      });
    }
  }

  candidates.sort((a, b) => a.priority - b.priority);
  return candidates.map(({ label, ip, url }) => ({ label, ip, url }));
}
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TICK_RATE = 60;
const TICK_DT = 1 / TICK_RATE;
const TICK_MS = 1000 / TICK_RATE;
const EMPTY_ROOM_TTL_MS = 45_000;
const LOBBY_DISCONNECT_GRACE_MS = 15_000;

interface AliveWebSocket extends WebSocket {
  isAlive?: boolean;
  roomCode?: string;
  sessionId?: string;
}

interface RoomMember {
  sessionId: string;
  peerId: string;
  name: string;
  ws: AliveWebSocket | null;
  connected: boolean;
  disconnectedAt: number | null;
  voiceJoined: boolean;
  voiceMuted: boolean;
  chatTimestamps: number[];
}

const MAX_CHAT_HISTORY = 60;
const MAX_CHAT_LENGTH = 200;

function sanitizeName(raw: unknown, fallbackSlot: number): string {
  if (typeof raw !== 'string') return `P${fallbackSlot + 1}`;
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 14);
  return cleaned.length > 0 ? cleaned : `P${fallbackSlot + 1}`;
}

function sanitizeChatText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_CHAT_LENGTH);
}

function sendJson(ws: WebSocket | null, msg: ServerMessage): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(msg));
  } catch {
    // Ignore transient send errors on closing sockets
  }
}

class GameRoom {
  public readonly code: string;
  public maxPlayers: number;
  public status: 'LOBBY' | 'PLAYING' | 'VICTORY' = 'LOBBY';
  public levelIndex: number;
  public hostSessionId: string;
  public members: RoomMember[] = [];
  public readonly engine: GameEngine;
  public tick = 0;
  public emptySince: number | null = null;
  public chatHistory: ChatMessage[] = [];
  private chatSeq = 0;
  private peerSeq = 0;
  private lastCriticalHash = '';

  constructor(code: string, hostSessionId: string, maxPlayers: number, levelIndex: number) {
    this.code = code;
    this.hostSessionId = hostSessionId;
    this.maxPlayers = Math.max(2, Math.min(MAX_PLAYERS, Math.floor(maxPlayers) || 2));
    this.levelIndex = Math.max(0, Math.min(LEVELS.length - 1, Math.floor(levelIndex) || 0));
    // Client-Authoritative movement: clients own smooth local movement; server owns shared world traps/buttons/key/door!
    this.engine = new GameEngine(() => {}, {
      headless: true,
      clientAuthoritative: true,
      playerCount: 2,
    });
  }

  public getSlot(sessionId: string): number {
    return this.members.findIndex((m) => m.sessionId === sessionId);
  }

  public getRosterNames(): string[] {
    return this.members.map((m, idx) => m.name || `P${idx + 1}`);
  }

  public buildRoomInfo(): RoomInfo {
    const players: RoomPlayerInfo[] = this.members.map((m, slot) => {
      const spec = PLAYER_PALETTE[slot % PLAYER_PALETTE.length];
      return {
        slot,
        peerId: m.peerId,
        name: m.name,
        color: spec.color,
        darkColor: spec.darkColor,
        connected: m.connected,
        isHost: m.sessionId === this.hostSessionId,
        voiceJoined: m.connected && m.voiceJoined,
        voiceMuted: m.voiceMuted,
      };
    });
    return {
      code: this.code,
      maxPlayers: this.maxPlayers,
      status: this.status,
      levelIndex: this.levelIndex,
      players,
    };
  }

  public broadcastRoom(type: 'room:joined' | 'room:update' = 'room:update'): void {
    const info = this.buildRoomInfo();
    for (let i = 0; i < this.members.length; i++) {
      const m = this.members[i];
      sendJson(m.ws, { type, room: info, mySlot: i });
    }
  }

  public pushChatMessage(
    senderSlot: number,
    senderName: string,
    senderColor: string,
    text: string,
    system = false,
  ): void {
    const message: ChatMessage = {
      id: `${this.code}_${++this.chatSeq}`,
      senderSlot,
      senderName,
      senderColor,
      text,
      ts: Date.now(),
      system: system || undefined,
    };
    this.chatHistory.push(message);
    if (this.chatHistory.length > MAX_CHAT_HISTORY) {
      this.chatHistory.splice(0, this.chatHistory.length - MAX_CHAT_HISTORY);
    }
    for (let i = 0; i < this.members.length; i++) {
      sendJson(this.members[i].ws, { type: 'chat:message', message });
    }
  }

  public sendChatHistoryTo(ws: AliveWebSocket | null): void {
    if (!ws) return;
    sendJson(ws, { type: 'chat:history', messages: this.chatHistory });
  }

  public handlePlayerChat(slot: number, rawText: unknown): void {
    const member = this.members[slot];
    if (!member) return;
    const text = sanitizeChatText(rawText);
    if (!text) return;

    const now = Date.now();
    member.chatTimestamps = member.chatTimestamps.filter((t) => now - t < 4_000);
    if (member.chatTimestamps.length >= 8) return;
    member.chatTimestamps.push(now);

    const spec = PLAYER_PALETTE[slot % PLAYER_PALETTE.length];
    this.pushChatMessage(slot, member.name, spec.color, text, false);
  }

  public updateVoiceState(slot: number, joined: boolean, muted: boolean): void {
    const member = this.members[slot];
    if (!member) return;
    const nextJoined = Boolean(joined);
    const nextMuted = Boolean(muted);
    if (member.voiceJoined === nextJoined && member.voiceMuted === nextMuted) return;
    member.voiceJoined = nextJoined;
    member.voiceMuted = nextMuted;
    this.broadcastRoom('room:update');
  }

  public relayVoiceSignal(
    fromSlot: number,
    targetPeerId: string,
    signal: VoiceSignalPayload,
  ): void {
    const sender = this.members[fromSlot];
    if (!sender || !sender.connected) return;
    if (typeof targetPeerId !== 'string' || !targetPeerId) return;
    const target = this.members.find((m) => m.peerId === targetPeerId);
    if (!target || !target.connected || !target.ws || target.sessionId === sender.sessionId) return;
    sendJson(target.ws, {
      type: 'voice:signal',
      fromPeerId: sender.peerId,
      signal,
    });
  }

  public broadcastSnapshot(): void {
    const snapshot = this.engine.exportSnapshot(this.tick);
    const payload = JSON.stringify({ type: 'state:snapshot', snapshot } satisfies ServerMessage);
    for (let i = 0; i < this.members.length; i++) {
      const ws = this.members[i].ws;
      if (ws && ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(payload);
        } catch {
          // Ignore send failure
        }
      }
    }
  }

  public addOrReconnectMember(
    ws: AliveWebSocket,
    sessionId: string,
    rawName: unknown,
  ): { ok: true; slot: number } | { ok: false; error: string } {
    this.emptySince = null;

    const existingIdx = this.getSlot(sessionId);
    if (existingIdx !== -1) {
      const existing = this.members[existingIdx];
      if (existing.ws && existing.ws !== ws) {
        existing.ws.roomCode = undefined;
        try {
          existing.ws.close();
        } catch {
          // Ignore
        }
      }
      existing.ws = ws;
      existing.connected = true;
      existing.disconnectedAt = null;
      if (typeof rawName === 'string' && rawName.trim().length > 0) {
        existing.name = sanitizeName(rawName, existingIdx);
      }
      ws.roomCode = this.code;
      ws.sessionId = sessionId;

      if (this.status === 'PLAYING') {
        this.engine.syncRosterMidMatch(this.getRosterNames());
      }
      return { ok: true, slot: existingIdx };
    }

    if (this.members.length >= this.maxPlayers && this.status === 'LOBBY') {
      const now = Date.now();
      const staleIdx = this.members.findIndex(
        (m) => !m.connected && m.disconnectedAt !== null && now - m.disconnectedAt > 5_000,
      );
      if (staleIdx !== -1) {
        this.members.splice(staleIdx, 1);
      }
    }

    if (this.members.length >= this.maxPlayers) {
      return {
        ok: false,
        error: `Phòng ${this.code} đã đầy (${this.members.length}/${this.maxPlayers} người).`,
      };
    }

    const slot = this.members.length;
    const member: RoomMember = {
      sessionId,
      peerId: `u_${++this.peerSeq}_${Math.random().toString(36).slice(2, 6)}`,
      name: sanitizeName(rawName, slot),
      ws,
      connected: true,
      disconnectedAt: null,
      voiceJoined: false,
      voiceMuted: false,
      chatTimestamps: [],
    };
    this.members.push(member);
    ws.roomCode = this.code;
    ws.sessionId = sessionId;

    if (this.status === 'PLAYING') {
      this.engine.syncRosterMidMatch(this.getRosterNames());
    }

    if (this.members.length > 1) {
      this.pushChatMessage(-1, 'Hệ thống', '#2E7CF6', `${member.name} đã vào phòng.`, true);
    }

    return { ok: true, slot };
  }

  public removeMember(sessionId: string): boolean {
    const idx = this.getSlot(sessionId);
    if (idx === -1) return false;

    const [removed] = this.members.splice(idx, 1);
    if (removed.ws) {
      removed.ws.roomCode = undefined;
      sendJson(removed.ws, { type: 'room:left' });
    }

    if (this.members.length === 0) {
      return true;
    }

    if (this.hostSessionId === sessionId) {
      const nextHost = this.members.find((m) => m.connected) ?? this.members[0];
      this.hostSessionId = nextHost.sessionId;
    }

    if (this.status === 'PLAYING') {
      this.engine.syncRosterMidMatch(this.getRosterNames());
    }

    this.pushChatMessage(-1, 'Hệ thống', '#868E96', `${removed.name} đã rời phòng.`, true);
    this.broadcastRoom('room:update');
    if (this.status !== 'LOBBY') {
      this.broadcastSnapshot();
    }
    return false;
  }

  public handleDisconnect(sessionId: string, ws: AliveWebSocket): void {
    const idx = this.getSlot(sessionId);
    if (idx === -1) return;
    const member = this.members[idx];
    if (member.ws !== ws) return;

    member.ws = null;
    member.connected = false;
    member.voiceJoined = false;
    member.disconnectedAt = Date.now();
    const p = this.engine.players[idx];
    if (p) {
      p.vx = 0;
      p.vy = 0;
    }

    if (this.hostSessionId === sessionId) {
      const nextConnected = this.members.find((m) => m.connected);
      if (nextConnected) {
        this.hostSessionId = nextConnected.sessionId;
      }
    }

    const anyConnected = this.members.some((m) => m.connected);
    if (!anyConnected) {
      this.emptySince = Date.now();
    }

    this.broadcastRoom('room:update');
  }

  public startGame(levelIndex?: number): void {
    if (typeof levelIndex === 'number' && !Number.isNaN(levelIndex)) {
      this.levelIndex = Math.max(0, Math.min(LEVELS.length - 1, Math.floor(levelIndex)));
    }
    this.status = 'PLAYING';
    this.tick = 0;
    this.lastCriticalHash = '';
    this.engine.configureRoster(this.getRosterNames());
    this.engine.startNewGame(this.levelIndex);
    this.broadcastRoom('room:update');
    this.broadcastSnapshot();
  }

  public returnToLobby(): void {
    this.status = 'LOBBY';
    this.engine.screen = 'TITLE';
    this.broadcastRoom('room:update');
  }

  public selectLevel(levelIndex: number): void {
    this.levelIndex = Math.max(0, Math.min(LEVELS.length - 1, Math.floor(levelIndex)));
    this.status = 'PLAYING';
    this.engine.configureRoster(this.getRosterNames());
    this.engine.selectLevel(this.levelIndex);
    this.broadcastRoom('room:update');
    this.broadcastSnapshot();
  }

  public restartLevel(): void {
    if (this.status === 'LOBBY') return;
    this.status = 'PLAYING';
    this.engine.restartCurrentLevel();
    this.broadcastSnapshot();
  }

  public applyClientPlayerState(slot: number, state: NetClientPlayerState): void {
    if (this.status !== 'PLAYING') return;
    this.engine.applyClientAuthPlayerState(slot, state);
  }

  public stepSimulation(now: number): boolean {
    if (this.status === 'LOBBY') {
      let removedAny = false;
      for (let i = this.members.length - 1; i >= 0; i--) {
        const m = this.members[i];
        if (!m.connected && m.disconnectedAt !== null && now - m.disconnectedAt > LOBBY_DISCONNECT_GRACE_MS) {
          this.members.splice(i, 1);
          removedAny = true;
        }
      }
      if (this.members.length === 0) return true;
      if (removedAny) {
        if (!this.members.some((m) => m.sessionId === this.hostSessionId)) {
          this.hostSessionId = (this.members.find((m) => m.connected) ?? this.members[0]).sessionId;
        }
        this.broadcastRoom('room:update');
      }
    }

    if (this.emptySince !== null && now - this.emptySince > EMPTY_ROOM_TTL_MS) {
      return true;
    }

    if (this.status !== 'PLAYING') {
      return false;
    }

    this.engine.update(TICK_DT);
    this.tick++;

    const prevLevel = this.levelIndex;
    if (this.engine.levelIndex !== prevLevel) {
      this.levelIndex = this.engine.levelIndex;
      this.broadcastRoom('room:update');
    }

    if (this.engine.screen === 'VICTORY') {
      this.status = 'VICTORY';
      this.broadcastRoom('room:update');
      this.broadcastSnapshot();
      return false;
    }

    const criticalHash = `${this.engine.posEpoch}|${this.engine.levelIndex}|${this.engine.dying}|${this.engine.awaitingRestartKey}|${this.engine.deaths}|${this.engine.key.collected}|${this.engine.levelClearedBanner ?? ''}|${this.engine.swapBeams.length}`;
    const criticalChanged = criticalHash !== this.lastCriticalHash;
    if (criticalChanged) {
      this.lastCriticalHash = criticalHash;
    }

    // Uniform 30Hz snapshots (every 2 ticks = 33.33ms) + instant flush on critical events
    if (this.tick % 2 === 0 || criticalChanged) {
      this.broadcastSnapshot();
    }

    return false;
  }
}

const rooms = new Map<string, GameRoom>();

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return `R${Math.floor(100 + Math.random() * 900)}`;
}

function leaveCurrentRoom(ws: AliveWebSocket): void {
  if (!ws.roomCode || !ws.sessionId) return;
  const room = rooms.get(ws.roomCode);
  if (room) {
    const isEmpty = room.removeMember(ws.sessionId);
    if (isEmpty) {
      rooms.delete(room.code);
    }
  }
  ws.roomCode = undefined;
}

function handleClientMessage(ws: AliveWebSocket, raw: string): void {
  let msg: ClientMessage;
  try {
    msg = JSON.parse(raw) as ClientMessage;
  } catch {
    return;
  }
  if (!msg || typeof msg.type !== 'string') return;

  if (msg.type === 'ping') {
    sendJson(ws, { type: 'pong', ts: typeof msg.ts === 'number' ? msg.ts : Date.now() });
    return;
  }

  if (msg.type === 'room:create') {
    leaveCurrentRoom(ws);
    const sessionId =
      typeof msg.sessionId === 'string' && msg.sessionId.trim().length > 0
        ? msg.sessionId.trim().slice(0, 64)
        : `s_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const code = generateRoomCode();
    const room = new GameRoom(code, sessionId, msg.maxPlayers, msg.levelIndex);
    const res = room.addOrReconnectMember(ws, sessionId, msg.playerName);
    if (!res.ok) {
      sendJson(ws, { type: 'room:error', message: res.error });
      return;
    }
    rooms.set(code, room);
    sendJson(ws, { type: 'room:joined', room: room.buildRoomInfo(), mySlot: res.slot });
    room.sendChatHistoryTo(ws);
    return;
  }

  if (msg.type === 'room:join') {
    const code = typeof msg.roomCode === 'string' ? msg.roomCode.trim().toUpperCase() : '';
    const room = rooms.get(code);
    if (!room) {
      sendJson(ws, { type: 'room:error', message: `Không tìm thấy phòng "${code || '---'}".` });
      return;
    }

    const sessionId =
      typeof msg.sessionId === 'string' && msg.sessionId.trim().length > 0
        ? msg.sessionId.trim().slice(0, 64)
        : `s_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    if (ws.roomCode && ws.roomCode !== code) {
      leaveCurrentRoom(ws);
    }

    const res = room.addOrReconnectMember(ws, sessionId, msg.playerName);
    if (!res.ok) {
      sendJson(ws, { type: 'room:error', message: res.error });
      return;
    }

    sendJson(ws, { type: 'room:joined', room: room.buildRoomInfo(), mySlot: res.slot });
    room.sendChatHistoryTo(ws);
    room.broadcastRoom('room:update');
    if (room.status !== 'LOBBY') {
      room.broadcastSnapshot();
    }
    return;
  }

  if (msg.type === 'room:leave') {
    leaveCurrentRoom(ws);
    return;
  }

  if (!ws.roomCode || !ws.sessionId) return;
  const room = rooms.get(ws.roomCode);
  if (!room) return;
  const slot = room.getSlot(ws.sessionId);
  if (slot === -1) return;
  const isHost = room.hostSessionId === ws.sessionId;

  switch (msg.type) {
    case 'room:config': {
      if (!isHost) return;
      if (typeof msg.maxPlayers === 'number' && !Number.isNaN(msg.maxPlayers)) {
        const minAllowed = Math.max(2, room.members.length);
        room.maxPlayers = Math.max(minAllowed, Math.min(MAX_PLAYERS, Math.floor(msg.maxPlayers)));
      }
      if (typeof msg.levelIndex === 'number' && !Number.isNaN(msg.levelIndex)) {
        room.levelIndex = Math.max(0, Math.min(LEVELS.length - 1, Math.floor(msg.levelIndex)));
      }
      room.broadcastRoom('room:update');
      break;
    }

    case 'room:start': {
      if (!isHost) return;
      room.startGame(msg.levelIndex);
      break;
    }

    case 'room:return_lobby': {
      if (!isHost) return;
      room.returnToLobby();
      break;
    }

    case 'player:state': {
      if (msg.state && typeof msg.state === 'object') {
        room.applyClientPlayerState(slot, msg.state);
      }
      break;
    }

    case 'action:swap': {
      const targetId =
        typeof msg.targetId === 'number' && Number.isInteger(msg.targetId)
          ? msg.targetId
          : undefined;
      room.engine.triggerSwap(slot, targetId);
      break;
    }

    case 'action:restart_key': {
      room.engine.triggerRemoteRestartKey();
      break;
    }

    case 'action:restart_level': {
      if (!isHost) return;
      room.restartLevel();
      break;
    }

    case 'action:select_level': {
      if (!isHost) return;
      if (typeof msg.levelIndex === 'number' && !Number.isNaN(msg.levelIndex)) {
        room.selectLevel(msg.levelIndex);
      }
      break;
    }

    case 'chat:send': {
      room.handlePlayerChat(slot, msg.text);
      break;
    }

    case 'voice:state': {
      room.updateVoiceState(slot, Boolean(msg.joined), Boolean(msg.muted));
      break;
    }

    case 'voice:signal': {
      if (msg.signal && typeof msg.signal === 'object') {
        room.relayVoiceSignal(slot, msg.targetPeerId, msg.signal);
      }
      break;
    }
  }
}

export interface StartServerOptions {
  port?: number;
  distDir?: string;
  prod?: boolean;
  isDesktop?: boolean;
}

export interface RunningGameServer {
  server: http.Server;
  port: number;
  close: () => Promise<void>;
}

function listenWithFallback(
  server: http.Server,
  preferredPort: number,
  allowFallback: boolean,
): Promise<number> {
  return new Promise((resolve, reject) => {
    let attemptPort = preferredPort;
    const maxAttempts = allowFallback ? 12 : 1;
    let attempt = 0;

    const tryListen = () => {
      attempt++;
      const onError = (err: NodeJS.ErrnoException) => {
        server.off('listening', onListening);
        if (err.code === 'EADDRINUSE' && allowFallback && attempt < maxAttempts) {
          attemptPort = attempt === maxAttempts - 1 ? 0 : preferredPort + attempt;
          tryListen();
        } else {
          reject(err);
        }
      };
      const onListening = () => {
        server.off('error', onError);
        const addr = server.address();
        const boundPort = typeof addr === 'object' && addr ? addr.port : attemptPort;
        resolve(boundPort);
      };

      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(attemptPort, '0.0.0.0');
    };

    tryListen();
  });
}

export async function startServer(options: StartServerOptions = {}): Promise<RunningGameServer> {
  const preferredPort = options.port ?? DEFAULT_PORT;
  const isProd = options.prod ?? DEFAULT_IS_PROD;
  const isDesktop = Boolean(options.isDesktop);
  const distDir =
    options.distDir ??
    process.env.APP_DIST_DIR ??
    path.resolve(process.cwd(), 'dist');

  let activePort = preferredPort;
  const app = express();
  app.set('trust proxy', 1);

  app.get('/api/health', (_req, res) => {
    let connectedPlayers = 0;
    for (const room of rooms.values()) {
      for (const m of room.members) {
        if (m.connected) connectedPlayers++;
      }
    }
    res.json({
      ok: true,
      mode: 'client-authoritative',
      desktop: isDesktop,
      port: activePort,
      rooms: rooms.size,
      players: connectedPlayers,
      maxPlayersPerRoom: MAX_PLAYERS,
    });
  });

  const tunnel = new InternetTunnelManager();

  app.get('/api/lan-info', (req, res) => {
    const canControlTunnel = isDirectLoopback(req) && tunnel.isSupported();
    res.json({
      port: activePort,
      isDesktop,
      canControlTunnel,
      addresses: getLanAddresses(activePort),
    });
  });

  app.get('/api/tunnel/status', (req, res) => {
    const state = tunnel.getState();
    res.json({
      ...state,
      canControl: isDirectLoopback(req) && state.supported,
    });
  });

  app.post('/api/tunnel/start', (req, res) => {
    if (!isDirectLoopback(req)) {
      res.status(403).json({
        error: 'Chỉ máy chủ phòng (Host) mới được bật đường hầm Internet.',
      });
      return;
    }
    if (!tunnel.isSupported()) {
      res.status(400).json({
        error: 'Hệ điều hành này chưa hỗ trợ mở đường hầm tự động.',
      });
      return;
    }
    // Launch asynchronously so the UI can poll live download/start progress immediately
    void tunnel.start(activePort);
    res.json({
      ...tunnel.getState(),
      canControl: true,
    });
  });

  app.post('/api/tunnel/stop', async (req, res) => {
    if (!isDirectLoopback(req)) {
      res.status(403).json({
        error: 'Chỉ máy chủ phòng (Host) mới được tắt đường hầm Internet.',
      });
      return;
    }
    const next = await tunnel.stop();
    res.json({
      ...next,
      canControl: true,
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws', perMessageDeflate: false });

  wss.on('connection', (socket: WebSocket) => {
    const ws = socket as AliveWebSocket;
    ws.isAlive = true;

    // Disable Nagle's algorithm so small state/snapshot packets leave immediately
    const rawSocket = (
      ws as unknown as { _socket?: { setNoDelay?: (noDelay: boolean) => void } }
    )._socket;
    rawSocket?.setNoDelay?.(true);

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', (data) => {
      const text = typeof data === 'string' ? data : data.toString('utf8');
      handleClientMessage(ws, text);
    });

    ws.on('close', () => {
      if (ws.roomCode && ws.sessionId) {
        const room = rooms.get(ws.roomCode);
        if (room) {
          room.handleDisconnect(ws.sessionId, ws);
        }
      }
    });

    ws.on('error', () => {
      // Handled gracefully by close listener
    });
  });

  // High-precision drift-free 60Hz fixed-timestep accumulator loop
  let lastPerf = performance.now();
  let accumulatorMs = 0;

  const simInterval = setInterval(() => {
    const nowPerf = performance.now();
    const deltaMs = Math.min(100, nowPerf - lastPerf);
    lastPerf = nowPerf;
    accumulatorMs += deltaMs;

    let steps = 0;
    while (accumulatorMs >= TICK_MS && steps < 3) {
      accumulatorMs -= TICK_MS;
      steps++;
      const wallNow = Date.now();
      for (const [code, room] of rooms.entries()) {
        const shouldDelete = room.stepSimulation(wallNow);
        if (shouldDelete) {
          rooms.delete(code);
        }
      }
    }
  }, 4);

  // WebSocket heartbeat to keep internet proxies & tunnels alive
  const pingInterval = setInterval(() => {
    for (const client of wss.clients) {
      const ws = client as AliveWebSocket;
      if (ws.isAlive === false) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      try {
        ws.ping();
      } catch {
        // Ignore
      }
    }
  }, 25_000);

  activePort = await listenWithFallback(server, preferredPort, isDesktop);
  console.log(
    `[Đồng Đội Quỷ Quái] Server listening on http://0.0.0.0:${activePort} (Client-Authoritative, WS /ws, TCP_NODELAY, max ${MAX_PLAYERS}P)`,
  );

  const close = async (): Promise<void> => {
    clearInterval(simInterval);
    clearInterval(pingInterval);
    await tunnel.stop();
    for (const client of wss.clients) {
      try {
        client.terminate();
      } catch {
        // Ignore
      }
    }
    rooms.clear();
    await new Promise<void>((resolve) => {
      wss.close(() => {
        server.close(() => resolve());
      });
    });
  };

  return { server, port: activePort, close };
}

if (process.env.DDQQ_EMBEDDED !== '1') {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
