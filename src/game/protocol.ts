import { ScreenMode, SwapBeam, TrollBanner } from './types';

export interface RoomPlayerInfo {
  slot: number;
  peerId: string;
  name: string;
  color: string;
  darkColor: string;
  connected: boolean;
  isHost: boolean;
  voiceJoined: boolean;
  voiceMuted: boolean;
}

export interface RoomInfo {
  code: string;
  maxPlayers: number;
  status: 'LOBBY' | 'PLAYING' | 'VICTORY';
  levelIndex: number;
  players: RoomPlayerInfo[];
}

export interface ChatMessage {
  id: string;
  senderSlot: number;
  senderName: string;
  senderColor: string;
  text: string;
  ts: number;
  system?: boolean;
}

export type VoiceSignalPayload =
  | { kind: 'description'; description: RTCSessionDescriptionInit }
  | { kind: 'candidate'; candidate: RTCIceCandidateInit };

export interface NetInputState {
  left: boolean;
  right: boolean;
  jumpHeld: boolean;
}

export type PlayerActionSfx = 'jump' | 'bounce' | 'land' | 'gravity';

export interface NetClientPlayerState {
  epoch: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  lookX: number;
  lookY: number;
  grounded: boolean;
  onIce: boolean;
  gravityDir: 1 | -1;
  scaleX: number;
  scaleY: number;
  worried: boolean;
  sfx?: PlayerActionSfx;
}

export type EngineFxEvent =
  | { type: 'sfx'; sound: 'jump'; playerId: number }
  | {
      type: 'sfx';
      sound:
        | 'land'
        | 'spike_pop'
        | 'key'
        | 'death'
        | 'door_slide'
        | 'clear'
        | 'swap'
        | 'bounce'
        | 'curse';
      playerId?: number;
    }
  | { type: 'sfx'; sound: 'button'; pressed: boolean }
  | { type: 'sfx'; sound: 'gravity'; dir: 1 | -1; playerId?: number }
  | { type: 'fx'; fx: 'dust'; x: number; y: number; count: number; playerId?: number }
  | { type: 'fx'; fx: 'crumble'; x: number; y: number; w: number; h: number }
  | { type: 'fx'; fx: 'death'; x: number; y: number; color: string; darkColor: string }
  | { type: 'fx'; fx: 'key'; x: number; y: number }
  | { type: 'fx'; fx: 'confetti'; x: number; y: number }
  | { type: 'fx'; fx: 'swap_burst'; x: number; y: number; color: string };

export interface NetPlayerSnapshot {
  id: number;
  name: string;
  color: string;
  darkColor: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  lookX: number;
  lookY: number;
  grounded: boolean;
  onIce: boolean;
  gravityDir: 1 | -1;
  hasPlayerOnHead: boolean;
  scaleX: number;
  scaleY: number;
  alive: boolean;
  worried: boolean;
  epoch?: number;
}

export interface NetDynamicPlatformSnapshot {
  i: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  active: boolean;
  revealed: boolean;
  revealProgress: number;
  openProgress: number;
  fallen: boolean;
  slideState: 'idle' | 'warning' | 'sliding' | 'done';
  bounceAnim: number;
}

export interface NetButtonSnapshot {
  pressed: boolean;
  latched: boolean;
  revealed: boolean;
  pressAnim: number;
}

export interface NetSpikeSnapshot {
  x: number;
  y: number;
  state: 'hidden' | 'warning' | 'active';
  moveState: 'idle' | 'warning' | 'sliding' | 'done';
  extendProgress: number;
}

export interface NetOrbSnapshot {
  pulseAnim: number;
}

export interface WorldSnapshot {
  tick: number;
  serverTime: number;
  posEpoch: number;
  screen: ScreenMode;
  levelIndex: number;
  deaths: number;
  elapsedSeconds: number;
  levelTime: number;
  dying: boolean;
  awaitingRestartKey: boolean;
  levelClearedBanner: string | null;
  clearedLevels: number[];
  currentWind: number;
  swapCooldown: number;
  ropeTension: number;
  flashAlpha: number;
  flashColor: string;
  shakeTimer: number;
  shakeIntensity: number;
  trollBanner: TrollBanner | null;
  swapBeams: SwapBeam[];
  players: NetPlayerSnapshot[];
  dynamicPlatforms: NetDynamicPlatformSnapshot[];
  buttons: NetButtonSnapshot[];
  spikes: NetSpikeSnapshot[];
  gravityOrbs: NetOrbSnapshot[];
  key: {
    x: number;
    y: number;
    collected: boolean;
    carrierId: number | null;
    bobPhase: number;
  };
  door: {
    x: number;
    y: number;
    trollState: 'idle' | 'warning' | 'sliding' | 'done';
    openAnim: number;
    playersTouching: number;
  };
  events: EngineFxEvent[];
}

export type ClientMessage =
  | {
      type: 'room:create';
      sessionId: string;
      playerName: string;
      maxPlayers: number;
      levelIndex: number;
    }
  | {
      type: 'room:join';
      sessionId: string;
      roomCode: string;
      playerName: string;
    }
  | { type: 'room:leave' }
  | { type: 'room:config'; maxPlayers?: number; levelIndex?: number }
  | { type: 'room:start'; levelIndex?: number }
  | { type: 'room:return_lobby' }
  | { type: 'player:state'; state: NetClientPlayerState }
  | { type: 'action:swap'; targetId?: number }
  | { type: 'action:restart_key' }
  | { type: 'action:restart_level' }
  | { type: 'action:select_level'; levelIndex: number }
  | { type: 'chat:send'; text: string }
  | { type: 'voice:state'; joined: boolean; muted: boolean }
  | { type: 'voice:signal'; targetPeerId: string; signal: VoiceSignalPayload }
  | { type: 'ping'; ts: number };

export type ServerMessage =
  | { type: 'room:joined'; room: RoomInfo; mySlot: number }
  | { type: 'room:update'; room: RoomInfo; mySlot: number }
  | { type: 'room:error'; message: string }
  | { type: 'room:left' }
  | { type: 'state:snapshot'; snapshot: WorldSnapshot }
  | { type: 'chat:history'; messages: ChatMessage[] }
  | { type: 'chat:message'; message: ChatMessage }
  | { type: 'voice:signal'; fromPeerId: string; signal: VoiceSignalPayload }
  | { type: 'pong'; ts: number };
