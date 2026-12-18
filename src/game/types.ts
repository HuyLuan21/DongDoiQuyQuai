export const WORLD_W = 960;
export const WORLD_H = 540;
export const PLAYER_SIZE = 34;
export const MAX_PLAYERS = 10;

export interface PlayerColorSpec {
  color: string;
  darkColor: string;
  label: string;
}

export const PLAYER_PALETTE: PlayerColorSpec[] = [
  { color: '#E5484D', darkColor: '#9E1F24', label: 'Đỏ' },
  { color: '#2E7CF6', darkColor: '#1649A8', label: 'Xanh dương' },
  { color: '#2F9E44', darkColor: '#1B662A', label: 'Xanh lá' },
  { color: '#F59F00', darkColor: '#B57000', label: 'Vàng' },
  { color: '#7C3AED', darkColor: '#4C1D95', label: 'Tím' },
  { color: '#E64980', darkColor: '#9D174D', label: 'Hồng' },
  { color: '#0B7285', darkColor: '#074652', label: 'Ngọc' },
  { color: '#D9480F', darkColor: '#8F2D06', label: 'Cam' },
  { color: '#0CA678', darkColor: '#08694B', label: 'Bạc hà' },
  { color: '#495057', darkColor: '#212529', label: 'Xám than' },
];

export type ScreenMode = 'TITLE' | 'PLAYING' | 'PAUSED' | 'VICTORY';

export type PlatformKind =
  | 'wall'
  | 'bridge'
  | 'gate'
  | 'crumble'
  | 'slider'
  | 'mover'
  | 'bounce'
  | 'ice';

export interface PlatformDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: PlatformKind;
  controlledByButtons?: string[];
  graceDuration?: number;
  retractDy?: number;
  triggerDelay?: number;
  triggerMode?: 'key' | 'proximity';
  triggerX?: number;
  triggerRadius?: number;
  warningDelay?: number;
  targetDx?: number;
  targetDy?: number;
  slideSpeed?: number;
  moveDx?: number;
  moveDy?: number;
  period?: number;
  phase?: number;
  accentColor?: string;
  revealAfterPlatformId?: string;
  /** Color-locked platform: 0 = P1/Odd-team Red, 1 = P2/Even-team Blue */
  ownerId?: 0 | 1;
  /** Upward/inverted launch velocity for 'bounce' platforms */
  bounceVel?: number;
}

export interface PlatformState extends PlatformDef {
  originX: number;
  originY: number;
  active: boolean;
  revealed: boolean;
  graceTimer: number;
  revealProgress: number;
  openProgress: number;
  triggered: boolean;
  timer: number;
  fallen: boolean;
  vy: number;
  vx: number;
  slideState: 'idle' | 'warning' | 'sliding' | 'done';
  soundPlayed: boolean;
  bounceAnim: number;
}

export interface ButtonDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  latch?: boolean;
  targetId?: string;
  label?: string;
  revealAfterPlatformId?: string;
  /** Mounted upside-down on a ceiling for inverted-gravity players */
  inverted?: boolean;
  /** Optional color-locked button (0 = Red team, 1 = Blue team) */
  ownerId?: 0 | 1;
}

export interface ButtonState extends ButtonDef {
  pressed: boolean;
  latched: boolean;
  revealed: boolean;
  pressAnim: number;
}

export interface GravityOrbDef {
  id: string;
  x: number;
  y: number;
  r?: number;
  /** 'self' flips only the player who touched it; 'both' flips all players together */
  mode?: 'self' | 'both';
}

export interface GravityOrbState extends GravityOrbDef {
  r: number;
  mode: 'self' | 'both';
  cooldowns: number[];
  pulseAnim: number;
}

export interface SpikeDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  direction: 'up' | 'down';
  mode: 'static' | 'bridge_mid_troll' | 'proximity_troll' | 'moving_troll' | 'falling_troll';
  watchBridgeId?: string;
  triggerRatio?: number;
  triggerZone?: { x: number; y: number; w: number; h: number };
  warningDuration?: number;
  slideDx?: number;
  slideSpeed?: number;
  fallSpeed?: number;
}

export interface SpikeState extends SpikeDef {
  originX: number;
  originY: number;
  state: 'hidden' | 'warning' | 'active';
  moveState: 'idle' | 'warning' | 'sliding' | 'done';
  timer: number;
  moveTimer: number;
  vy: number;
  extendProgress: number;
  soundPlayed: boolean;
}

export interface KeyDef {
  x: number;
  y: number;
  trollMoveTo?: {
    x: number;
    y: number;
    triggerRadius?: number;
  };
}

export interface KeyState {
  originX: number;
  originY: number;
  x: number;
  y: number;
  collected: boolean;
  carrierId: number | null;
  bobPhase: number;
  trollMoveTo?: {
    x: number;
    y: number;
    triggerRadius?: number;
  };
  trollState: 'idle' | 'moving' | 'done';
}

export interface DoorDef {
  x: number;
  y: number;
  w: number;
  h: number;
  trollSlideDx?: number;
  trollWarningDuration?: number;
}

export interface DoorState extends DoorDef {
  originX: number;
  originY: number;
  trollState: 'idle' | 'warning' | 'sliding' | 'done';
  trollTimer: number;
  openAnim: number;
  playersTouching: number;
}

export interface LevelDef {
  index: number;
  name: string;
  subtitle: string;
  hint?: string;
  /** Chapter 2+: Elastic co-op rope length tying consecutive players together */
  ropeLength?: number;
  /** Chapter 3+: Enables Space key instant position swap/rotation */
  allowSwap?: boolean;
  /** Chapter 4+: Gravity flip orbs */
  gravityOrbs?: GravityOrbDef[];
  /** Chapter 5: Horizontal wind force (px/s^2) */
  windForce?: number;
  /** Optional oscillation period in seconds for gusting wind */
  windPeriod?: number;
  /** Chapter 5: Inverts Left/Right controls once Key is picked up */
  invertControlsOnKey?: boolean;
  spawns: [{ x: number; y: number }, { x: number; y: number }];
  platforms: PlatformDef[];
  buttons: ButtonDef[];
  spikes: SpikeDef[];
  key: KeyDef;
  door: DoorDef;
}

export interface PlayerState {
  id: number;
  name: string;
  color: string;
  darkColor: string;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  lookX: number;
  lookY: number;
  grounded: boolean;
  onIce: boolean;
  gravityDir: 1 | -1;
  standingOnPlayer: boolean;
  hasPlayerOnHead: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  scaleX: number;
  scaleY: number;
  blinkTimer: number;
  blinkDuration: number;
  alive: boolean;
  worried: boolean;
  pushForce: number;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  outline: boolean;
  life: number;
  maxLife: number;
  rotation: number;
  vRot: number;
  gravity: number;
}

export interface TrollBanner {
  text: string;
  x: number;
  y: number;
  timer: number;
  maxTimer: number;
  accent?: 'danger' | 'curse';
}

export interface SwapBeam {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  timer: number;
  maxTimer: number;
}

export interface HudSnapshot {
  screen: ScreenMode;
  levelIndex: number;
  totalLevels: number;
  chapterId: number;
  chapterName: string;
  mechanicTag: string;
  levelName: string;
  levelSubtitle: string;
  deaths: number;
  hasKey: boolean;
  playersAtDoor: number;
  totalPlayers: number;
  muted: boolean;
  elapsedSeconds: number;
  bestDeaths: number | null;
  levelClearedBanner: string | null;
  clearedLevels: number[];
  allowSwap: boolean;
  swapReady: boolean;
  swapTargetName: string | null;
  swapTargetColor: string | null;
  controlsInverted: boolean;
  onlineMode: boolean;
  roomCode: string | null;
  myPlayerId: number | null;
  isHost: boolean;
}

export type FpsLimit = 30 | 60 | 120 | 0;

export const FPS_OPTIONS: Array<{ value: FpsLimit; label: string; shortLabel: string }> = [
  { value: 30, label: '30 FPS', shortLabel: '30' },
  { value: 60, label: '60 FPS (Khuyên dùng)', shortLabel: '60' },
  { value: 120, label: '120 FPS', shortLabel: '120' },
  { value: 0, label: 'Không giới hạn', shortLabel: 'Tối đa' },
];

