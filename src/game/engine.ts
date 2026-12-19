import { soundEngine } from './audio';
import { CHAPTERS, LEVELS, TROLL_QUOTES } from './levels';
import {
  EngineFxEvent,
  NetClientPlayerState,
  NetInputState,
  PlayerActionSfx,
  WorldSnapshot,
} from './protocol';
import {
  ButtonState,
  DoorState,
  GravityOrbState,
  HudSnapshot,
  KeyState,
  LevelDef,
  MAX_PLAYERS,
  PLAYER_PALETTE,
  PLAYER_SIZE,
  Particle,
  PlatformState,
  PlayerState,
  ScreenMode,
  SpikeState,
  SwapBeam,
  TrollBanner,
  WORLD_H,
  WORLD_W,
} from './types';

const MOVE_SPEED = 248;
const ACCEL_GROUND = 2500;
const DECEL_GROUND = 2800;
const ACCEL_ICE = 620;
const DECEL_ICE = 220;
const ACCEL_AIR = 1750;
const DECEL_AIR = 950;
const GRAVITY = 1320;
const MAX_FALL_SPEED = 760;
const JUMP_VEL = -508;
const JUMP_CUT_MULT = 0.52;
const COYOTE_TIME = 0.11;
const JUMP_BUFFER_TIME = 0.11;
const SWAP_COOLDOWN = 0.85;
const RESTART_LOCKOUT = 0.22;
const MAX_SUBSTEP = 1 / 120;
const PARTICLE_POOL_SIZE = 220;
const STORAGE_BEST_DEATHS = 'ddqq_best_deaths_v1';
const STORAGE_CLEARED_LEVELS = 'ddqq_cleared_levels_v1';

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function moveTowards(current: number, target: number, maxDelta: number): number {
  if (Math.abs(target - current) <= maxDelta) return target;
  return current + Math.sign(target - current) * maxDelta;
}

export interface EngineOptions {
  headless?: boolean;
  clientAuthoritative?: boolean;
  playerCount?: number;
}

export class GameEngine {
  public readonly headless: boolean;
  public readonly clientAuthoritative: boolean;
  public posEpoch = 0;
  public screen: ScreenMode = 'TITLE';
  public levelIndex = 0;
  public deaths = 0;
  public elapsedSeconds = 0;
  public bestDeaths: number | null = null;
  public clearedLevels = new Set<number>();

  public players: PlayerState[] = [];
  public platforms: PlatformState[] = [];
  public buttons: ButtonState[] = [];
  public spikes: SpikeState[] = [];
  public gravityOrbs: GravityOrbState[] = [];
  public key!: KeyState;
  public door!: DoorState;
  public particles: Particle[] = [];
  public trollBanner: TrollBanner | null = null;
  public swapBeams: SwapBeam[] = [];

  public time = 0;
  public levelTime = 0;
  public shakeTimer = 0;
  public shakeIntensity = 0;
  public flashAlpha = 0;
  public flashColor = '224, 49, 49';
  public hitstopTimer = 0;
  public swapCooldown = 0;
  public ropeTension = 0;
  public currentWind = 0;

  public dying = false;
  public awaitingRestartKey = false;
  public restartTimer = 0;
  public levelClearTimer = 0;
  public levelClearedBanner: string | null = null;

  // Online mode metadata (used on client mirror)
  public onlineMode = false;
  public roomCode: string | null = null;
  public myPlayerId: number | null = null;
  public isHost = false;

  // Title screen live miniature demo state
  public demoTime = 0;
  public demoSpikeExtend = 0;
  public demoSpikeWarn = false;

  private playerCount = 2;
  private playerNames: string[] = [];
  private remoteInputs: Map<number, NetInputState> = new Map();
  private pendingEvents: EngineFxEvent[] = [];
  private held = new Set<string>();
  private lastQuoteIndex = -1;
  private onHudChange: (snapshot: HudSnapshot) => void;
  private lastSnapshotHash = '';

  // Online Client-Authoritative local state + smooth remote snapshot interpolation
  private localOnlineInput: NetInputState = { left: false, right: false, jumpHeld: false };
  private queuedLocalJump = false;
  private queuedLocalJumpRelease = false;
  private lastPosEpoch = -1;
  private lastGlobalPosEpoch = -1;
  private lastRemotePlayerEpochs: number[] = [];
  private pendingOutboundSfx: PlayerActionSfx | undefined = undefined;
  private immediateStateDirty = false;
  private lastOnlineDir = 0;
  private snapshotBuffer: Array<{ recvTime: number; snap: WorldSnapshot }> = [];
  private pendingSelfResync = false;

  // Per-player authoritative position epochs (so 1-on-1 swaps & stale recoveries snap ONLY the affected players!)
  private playerPosEpochs: number[] = [];

  // Server-side stale-client failover: if a player tabs out / unfocuses and stops sending state (>140ms),
  // the server takes over passive physics (gravity, friction, moving platforms) so they NEVER float mid-air!
  private lastClientStateAt: Map<number, number> = new Map();
  private serverOwnedSlots: Set<number> = new Set();
  private lastTakeoverEpochBumpAt = -1;

  constructor(onHudChange: (snapshot: HudSnapshot) => void, options?: EngineOptions) {
    this.onHudChange = onHudChange;
    this.headless = Boolean(options?.headless);
    this.clientAuthoritative = Boolean(options?.clientAuthoritative);
    this.playerCount = Math.max(1, Math.min(MAX_PLAYERS, options?.playerCount ?? 2));
    this.bestDeaths = this.headless ? null : this.loadBestDeaths();
    this.clearedLevels = this.headless ? new Set<number>() : this.loadClearedLevels();

    // Initialize fixed particle pool (zero GC spikes during gameplay)
    if (!this.headless) {
      for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
        this.particles.push({
          active: false,
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          size: 6,
          color: '#E5484D',
          outline: true,
          life: 0,
          maxLife: 1,
          rotation: 0,
          vRot: 0,
          gravity: 900,
        });
      }
    }

    this.players = [this.createPlayer(0, 60, 396), this.createPlayer(1, 110, 396)];
    this.loadLevel(0, false);
    this.emitHud(true);
  }

  private emitFx(event: EngineFxEvent): void {
    if (this.headless) {
      this.pendingEvents.push(event);
      return;
    }
    this.playLocalEvent(event);
  }

  private playLocalEvent(event: EngineFxEvent): void {
    if (event.type === 'sfx') {
      switch (event.sound) {
        case 'jump':
          soundEngine.playJump(event.playerId);
          break;
        case 'land':
          soundEngine.playLand();
          break;
        case 'button':
          soundEngine.playButtonClick(event.pressed);
          break;
        case 'spike_pop':
          soundEngine.playSpikePop();
          break;
        case 'key':
          soundEngine.playKeyPickup();
          break;
        case 'death':
          soundEngine.playDeath();
          break;
        case 'door_slide':
          soundEngine.playDoorSlide();
          break;
        case 'clear':
          soundEngine.playLevelClear();
          break;
        case 'swap':
          soundEngine.playSwap();
          break;
        case 'bounce':
          soundEngine.playBounce();
          break;
        case 'gravity':
          soundEngine.playGravityFlip(event.dir);
          break;
        case 'curse':
          soundEngine.playCurse();
          break;
      }
    } else {
      switch (event.fx) {
        case 'dust':
          this.spawnDust(event.x, event.y, event.count);
          break;
        case 'crumble':
          this.spawnCrumbleShatter(event.x, event.y, event.w, event.h);
          break;
        case 'death':
          this.spawnDeathExplosion(event.x, event.y, event.color, event.darkColor);
          break;
        case 'key':
          this.spawnKeyBurst(event.x, event.y);
          break;
        case 'confetti':
          this.spawnConfetti(event.x, event.y);
          break;
        case 'swap_burst':
          this.spawnSwapBurst(event.x, event.y, event.color);
          break;
      }
    }
  }

  private loadBestDeaths(): number | null {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(STORAGE_BEST_DEATHS);
      if (raw !== null) {
        const parsed = Number.parseInt(raw, 10);
        if (!Number.isNaN(parsed) && parsed >= 0) return parsed;
      }
    } catch {
      // Ignore storage errors
    }
    return null;
  }

  private saveBestDeaths(value: number): void {
    if (this.headless || typeof window === 'undefined') return;
    if (this.bestDeaths === null || value < this.bestDeaths) {
      this.bestDeaths = value;
      try {
        window.localStorage.setItem(STORAGE_BEST_DEATHS, String(value));
      } catch {
        // Ignore storage errors
      }
    }
  }

  private loadClearedLevels(): Set<number> {
    const result = new Set<number>();
    if (typeof window === 'undefined') return result;
    try {
      const raw = window.localStorage.getItem(STORAGE_CLEARED_LEVELS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const idx of parsed) {
            if (typeof idx === 'number' && idx >= 0 && idx < LEVELS.length) {
              result.add(idx);
            }
          }
        }
      }
    } catch {
      // Ignore storage errors
    }
    return result;
  }

  private markLevelCleared(index: number): void {
    if (this.clearedLevels.has(index)) return;
    this.clearedLevels.add(index);
    if (this.headless || typeof window === 'undefined') return;
    try {
      const arr = Array.from(this.clearedLevels).sort((a, b) => a - b);
      window.localStorage.setItem(STORAGE_CLEARED_LEVELS, JSON.stringify(arr));
    } catch {
      // Ignore storage errors
    }
  }

  private createPlayer(id: number, x: number, y: number, customName?: string): PlayerState {
    const spec = PLAYER_PALETTE[id % PLAYER_PALETTE.length];
    return {
      id,
      name: customName && customName.trim().length > 0 ? customName.trim() : `P${id + 1}`,
      color: spec.color,
      darkColor: spec.darkColor,
      x,
      y,
      w: PLAYER_SIZE,
      h: PLAYER_SIZE,
      vx: 0,
      vy: 0,
      facing: 1,
      lookX: 1,
      lookY: 0,
      grounded: false,
      onIce: false,
      gravityDir: 1,
      standingOnPlayer: false,
      hasPlayerOnHead: false,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      scaleX: 1,
      scaleY: 1,
      blinkTimer: 1.8 + (id % 5) * 0.7,
      blinkDuration: 0,
      alive: true,
      worried: false,
      pushForce: 0,
    };
  }

  /** Computes safe grounded/stacked spawn positions for 1..10 players on any of the 50 levels */
  private computeSpawnPoints(def: LevelDef, count: number): Array<{ x: number; y: number }> {
    if (count <= 1) return [{ x: def.spawns[0].x, y: def.spawns[0].y }];
    if (count === 2) {
      return [
        { x: def.spawns[0].x, y: def.spawns[0].y },
        { x: def.spawns[1].x, y: def.spawns[1].y },
      ];
    }

    const sp0 = def.spawns[0];
    const sp1 = def.spawns[1];
    const footY = sp0.y + PLAYER_SIZE;

    // Locate the solid starting ledge beneath sp0
    const startPlat = def.platforms.find(
      (p) =>
        p.kind !== 'bridge' &&
        p.kind !== 'gate' &&
        sp0.x + PLAYER_SIZE * 0.5 >= p.x &&
        sp0.x + PLAYER_SIZE * 0.5 <= p.x + p.w &&
        Math.abs(p.y - footY) <= 4,
    );

    const minX = startPlat ? Math.max(28, startPlat.x + 6) : Math.min(sp0.x, sp1.x);
    const maxRight = startPlat
      ? Math.min(WORLD_W - 28 - PLAYER_SIZE, startPlat.x + startPlat.w - PLAYER_SIZE - 6)
      : Math.max(sp0.x, sp1.x);

    // Keep extra spawns clear of any buttons/spikes sitting on the start platform
    const safeSpan = Math.max(PLAYER_SIZE, Math.min(maxRight - minX, 220));
    const perRow = Math.max(2, Math.min(5, Math.floor((safeSpan + 4) / (PLAYER_SIZE + 4))));

    const points: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / perRow);
      const col = i % perRow;
      const colsInThisRow = Math.min(perRow, count - row * perRow);
      const stepX = colsInThisRow > 1 ? Math.min(PLAYER_SIZE + 6, safeSpan / (colsInThisRow - 1)) : 0;
      const x = Math.max(26, Math.min(WORLD_W - 26 - PLAYER_SIZE, minX + col * stepX));
      const y = Math.max(30, sp0.y - row * (PLAYER_SIZE + 2));
      points.push({ x, y });
    }
    return points;
  }

  public configureRoster(names: string[]): void {
    this.playerNames = names.slice(0, MAX_PLAYERS);
    this.playerCount = Math.max(1, Math.min(MAX_PLAYERS, this.playerNames.length));
  }

  public setOnlineMeta(meta: {
    onlineMode: boolean;
    roomCode: string | null;
    myPlayerId: number | null;
    isHost: boolean;
  }): void {
    const modeChanged = this.onlineMode !== meta.onlineMode || this.myPlayerId !== meta.myPlayerId;
    this.onlineMode = meta.onlineMode;
    this.roomCode = meta.roomCode;
    this.myPlayerId = meta.myPlayerId;
    this.isHost = meta.isHost;
    if (modeChanged) {
      this.resetOnlineNetState();
    }
    this.emitHud(true);
  }

  public resetOnlineNetState(): void {
    this.localOnlineInput = { left: false, right: false, jumpHeld: false };
    this.queuedLocalJump = false;
    this.queuedLocalJumpRelease = false;
    this.lastPosEpoch = -1;
    this.lastGlobalPosEpoch = -1;
    this.lastRemotePlayerEpochs = [];
    this.pendingOutboundSfx = undefined;
    this.immediateStateDirty = false;
    this.lastOnlineDir = 0;
    this.snapshotBuffer = [];
    this.pendingSelfResync = false;
  }

  private bumpAllPosEpochs(): void {
    this.posEpoch += 1;
    this.playerPosEpochs = this.players.map(() => this.posEpoch);
  }

  private bumpPlayerPosEpoch(slot: number): void {
    const prev = this.playerPosEpochs[slot] ?? this.posEpoch;
    this.playerPosEpochs[slot] = Math.max(prev, this.posEpoch) + 1;
  }

  /** Force local online player to adopt the server's next authoritative position (e.g. after tab unfocus/stall) */
  public requestSelfResync(): void {
    if (!this.onlineMode || this.myPlayerId === null) return;
    this.pendingSelfResync = true;
    this.pendingOutboundSfx = undefined;
    this.immediateStateDirty = false;
  }

  public setLocalOnlineInput(input: NetInputState): void {
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (dir !== this.lastOnlineDir) {
      this.lastOnlineDir = dir;
      this.immediateStateDirty = true;
    }
    this.localOnlineInput = { ...input };
  }

  public triggerLocalOnlineJump(): void {
    this.queuedLocalJump = true;
  }

  public releaseLocalOnlineJump(): void {
    this.queuedLocalJumpRelease = true;
    this.immediateStateDirty = true;
  }

  public hasImmediateStateToSend(): boolean {
    return this.immediateStateDirty || this.pendingOutboundSfx !== undefined;
  }

  /** Export the local player's authoritative state to stream to the server */
  public exportLocalPlayerState(): NetClientPlayerState | null {
    if (!this.onlineMode || this.myPlayerId === null || this.lastPosEpoch < 0) return null;
    if (this.pendingSelfResync) return null;
    if (this.screen !== 'PLAYING' || this.dying) return null;
    const p = this.players[this.myPlayerId];
    if (!p || !p.alive) return null;

    const sfx = this.pendingOutboundSfx;
    this.pendingOutboundSfx = undefined;
    this.immediateStateDirty = false;

    const state: NetClientPlayerState = {
      epoch: this.lastPosEpoch,
      x: Math.round(p.x * 10) / 10,
      y: Math.round(p.y * 10) / 10,
      vx: Math.round(p.vx),
      vy: Math.round(p.vy),
      facing: p.facing,
      lookX: Math.round(p.lookX * 100) / 100,
      lookY: Math.round(p.lookY * 100) / 100,
      grounded: p.grounded,
      onIce: p.onIce,
      gravityDir: p.gravityDir,
      scaleX: Math.round(p.scaleX * 100) / 100,
      scaleY: Math.round(p.scaleY * 100) / 100,
      worried: p.worried,
    };
    if (sfx) {
      state.sfx = sfx;
    }
    return state;
  }

  /** Accept a client's authoritative player state on the headless server (guarded by per-player epoch) */
  public applyClientAuthPlayerState(slot: number, state: NetClientPlayerState): void {
    if (!this.headless || !this.clientAuthoritative) return;
    if (this.screen !== 'PLAYING' || this.dying) return;
    const expectedEpoch = this.playerPosEpochs[slot] ?? this.posEpoch;
    if (state.epoch !== expectedEpoch) return;

    const p = this.players[slot];
    if (!p || !p.alive) return;

    // If the server took over passive physics while this client was unfocused/frozen,
    // reject any stale pre-freeze mid-air coordinates and force ONLY this client to snap to our simulated position!
    if (this.serverOwnedSlots.has(slot)) {
      const drift =
        Number.isFinite(state.x) && Number.isFinite(state.y)
          ? Math.hypot(state.x - p.x, state.y - p.y)
          : Infinity;
      if (drift > 16) {
        if (this.time - this.lastTakeoverEpochBumpAt > 0.25) {
          this.bumpPlayerPosEpoch(slot);
          this.lastTakeoverEpochBumpAt = this.time;
        }
        return;
      }
      this.serverOwnedSlots.delete(slot);
    }
    this.lastClientStateAt.set(slot, this.time);

    if (Number.isFinite(state.x)) {
      p.x = Math.max(-80, Math.min(WORLD_W + 80, state.x));
    }
    if (Number.isFinite(state.y)) {
      p.y = Math.max(-120, Math.min(WORLD_H + 120, state.y));
    }
    if (Number.isFinite(state.vx)) {
      p.vx = Math.max(-900, Math.min(900, state.vx));
    }
    if (Number.isFinite(state.vy)) {
      p.vy = Math.max(-900, Math.min(900, state.vy));
    }
    p.facing = state.facing === -1 ? -1 : 1;
    if (Number.isFinite(state.lookX)) {
      p.lookX = Math.max(-1, Math.min(1, state.lookX));
    }
    if (Number.isFinite(state.lookY)) {
      p.lookY = Math.max(-1, Math.min(1, state.lookY));
    }
    p.grounded = Boolean(state.grounded);
    p.onIce = Boolean(state.onIce);
    p.gravityDir = state.gravityDir === -1 ? -1 : 1;
    if (Number.isFinite(state.scaleX)) {
      p.scaleX = Math.max(0.5, Math.min(1.6, state.scaleX));
    }
    if (Number.isFinite(state.scaleY)) {
      p.scaleY = Math.max(0.5, Math.min(1.6, state.scaleY));
    }
    p.worried = Boolean(state.worried);

    if (state.sfx === 'jump') {
      this.emitFx({ type: 'sfx', sound: 'jump', playerId: slot });
      this.emitFx({
        type: 'fx',
        fx: 'dust',
        x: p.x + p.w * 0.5,
        y: p.gravityDir === 1 ? p.y + p.h : p.y,
        count: 5,
        playerId: slot,
      });
    } else if (state.sfx === 'bounce') {
      this.emitFx({ type: 'sfx', sound: 'bounce', playerId: slot });
      this.emitFx({
        type: 'fx',
        fx: 'dust',
        x: p.x + p.w * 0.5,
        y: p.gravityDir === 1 ? p.y + p.h : p.y,
        count: 7,
        playerId: slot,
      });
    } else if (state.sfx === 'land') {
      this.emitFx({ type: 'sfx', sound: 'land', playerId: slot });
      this.emitFx({
        type: 'fx',
        fx: 'dust',
        x: p.x + p.w * 0.5,
        y: p.gravityDir === 1 ? p.y + p.h : p.y,
        count: 4,
        playerId: slot,
      });
    } else if (state.sfx === 'gravity') {
      this.emitFx({ type: 'sfx', sound: 'gravity', dir: p.gravityDir, playerId: slot });
    }
  }

  public setRemoteInput(slot: number, input: NetInputState): void {
    this.remoteInputs.set(slot, { ...input });
  }

  public triggerRemoteJump(slot: number): void {
    const p = this.players[slot];
    if (p && p.alive && this.screen === 'PLAYING' && !this.dying) {
      p.jumpBufferTimer = JUMP_BUFFER_TIME;
    }
  }

  public releaseRemoteJump(slot: number): void {
    const p = this.players[slot];
    if (p && p.alive && this.screen === 'PLAYING' && p.vy * p.gravityDir < 0) {
      p.vy *= JUMP_CUT_MULT;
    }
  }

  public triggerRemoteRestartKey(): void {
    if (this.screen === 'PLAYING' && this.dying && this.awaitingRestartKey) {
      this.trollBanner = null;
      this.loadLevel(this.levelIndex, false);
    }
  }

  public syncRosterMidMatch(names: string[]): void {
    this.configureRoster(names);
    const def = this.getCurrentLevelDef();
    const spawns = this.computeSpawnPoints(def, this.playerCount);

    // Update existing player names & add newly joined players at safe spawn
    while (this.players.length < this.playerCount) {
      const idx = this.players.length;
      const sp = spawns[idx] ?? def.spawns[0];
      this.players.push(this.createPlayer(idx, sp.x, sp.y, this.playerNames[idx]));
    }
    if (this.players.length > this.playerCount) {
      this.players.length = this.playerCount;
      if (this.key.carrierId !== null && this.key.carrierId >= this.playerCount) {
        this.key.carrierId = 0;
      }
    }
    for (let i = 0; i < this.players.length; i++) {
      this.players[i].name = this.playerNames[i] || `P${i + 1}`;
      if (!this.lastClientStateAt.has(i)) {
        this.lastClientStateAt.set(i, this.time);
      }
      if (this.playerPosEpochs[i] === undefined) {
        this.playerPosEpochs[i] = this.posEpoch;
      }
    }
    this.playerPosEpochs.length = this.players.length;
    for (const orb of this.gravityOrbs) {
      while (orb.cooldowns.length < this.playerCount) orb.cooldowns.push(0);
      if (orb.cooldowns.length > this.playerCount) orb.cooldowns.length = this.playerCount;
    }
  }

  public getCurrentLevelDef(): LevelDef {
    return LEVELS[this.levelIndex] ?? LEVELS[0];
  }

  public startNewGame(startLevel = 0): void {
    if (!this.headless) soundEngine.unlock();
    if (!this.onlineMode && !this.headless) {
      this.playerCount = 2;
      this.playerNames = ['P1', 'P2'];
    }
    this.deaths = 0;
    this.elapsedSeconds = 0;
    this.trollBanner = null;
    this.screen = 'PLAYING';
    this.loadLevel(startLevel, true);
    this.emitHud(true);
  }

  public selectLevel(index: number): void {
    if (!this.headless) soundEngine.unlock();
    const clamped = Math.max(0, Math.min(LEVELS.length - 1, index));
    this.trollBanner = null;
    this.screen = 'PLAYING';
    this.loadLevel(clamped, true);
    this.emitHud(true);
  }

  public togglePause(): void {
    if (this.screen === 'PLAYING') {
      this.screen = 'PAUSED';
      this.held.clear();
      this.emitHud(true);
    } else if (this.screen === 'PAUSED') {
      this.screen = 'PLAYING';
      this.emitHud(true);
    }
  }

  public returnToTitle(): void {
    this.screen = 'TITLE';
    this.onlineMode = false;
    this.roomCode = null;
    this.myPlayerId = null;
    this.isHost = false;
    this.playerCount = 2;
    this.playerNames = ['P1', 'P2'];
    this.held.clear();
    this.trollBanner = null;
    this.levelClearedBanner = null;
    this.loadLevel(0, false);
    this.emitHud(true);
  }

  public restartCurrentLevel(): void {
    if (this.screen !== 'PLAYING' && this.screen !== 'PAUSED') return;
    this.screen = 'PLAYING';
    this.trollBanner = null;
    this.loadLevel(this.levelIndex, false);
    this.emitHud(true);
  }

  public toggleMute(): void {
    soundEngine.toggleMute();
    this.emitHud(true);
  }

  public loadLevel(index: number, clearParticles = false): void {
    this.levelIndex = Math.max(0, Math.min(LEVELS.length - 1, index));
    this.posEpoch += 1;
    const def = this.getCurrentLevelDef();

    this.dying = false;
    this.awaitingRestartKey = false;
    this.restartTimer = 0;
    this.levelClearTimer = 0;
    this.levelClearedBanner = null;
    this.levelTime = 0;
    this.hitstopTimer = 0;
    this.swapCooldown = 0;
    this.swapBeams = [];
    this.ropeTension = 0;
    this.currentWind = def.windForce ?? 0;

    if (clearParticles) {
      for (let i = 0; i < this.particles.length; i++) {
        this.particles[i].active = false;
      }
    }

    const spawns = this.computeSpawnPoints(def, this.playerCount);
    this.players = spawns.map((sp, i) =>
      this.createPlayer(i, sp.x, sp.y, this.playerNames[i]),
    );
    this.playerPosEpochs = this.players.map(() => this.posEpoch);
    this.lastRemotePlayerEpochs = [];
    this.lastClientStateAt.clear();
    this.serverOwnedSlots.clear();
    this.pendingSelfResync = false;
    for (let i = 0; i < this.players.length; i++) {
      this.lastClientStateAt.set(i, this.time);
    }

    this.platforms = def.platforms.map((p) => ({
      ...p,
      originX: p.x,
      originY: p.y,
      active: p.kind !== 'bridge',
      revealed: !p.revealAfterPlatformId,
      graceTimer: 0,
      revealProgress: p.kind === 'bridge' ? 0 : 1,
      openProgress: 0,
      triggered: false,
      timer: 0,
      fallen: false,
      vx: 0,
      vy: 0,
      slideState: 'idle',
      soundPlayed: false,
      bounceAnim: 0,
    }));

    this.buttons = def.buttons.map((b) => ({
      ...b,
      pressed: false,
      latched: false,
      revealed: !b.revealAfterPlatformId,
      pressAnim: 0,
    }));

    this.gravityOrbs = (def.gravityOrbs ?? []).map((orb) => ({
      ...orb,
      r: orb.r ?? 17,
      mode: orb.mode ?? 'self',
      cooldowns: new Array(this.playerCount).fill(0),
      pulseAnim: 0,
    }));

    this.spikes = def.spikes.map((s) => {
      const startsActive = s.mode === 'static';
      return {
        ...s,
        originX: s.x,
        originY: s.y,
        state: startsActive ? 'active' : 'hidden',
        moveState: 'idle',
        timer: 0,
        moveTimer: 0,
        vy: 0,
        extendProgress: startsActive ? 1 : 0,
        soundPlayed: false,
      };
    });

    this.key = {
      originX: def.key.x,
      originY: def.key.y,
      x: def.key.x,
      y: def.key.y,
      collected: false,
      carrierId: null,
      bobPhase: 0,
      trollMoveTo: def.key.trollMoveTo,
      trollState: 'idle',
    };

    this.door = {
      ...def.door,
      originX: def.door.x,
      originY: def.door.y,
      trollState: 'idle',
      trollTimer: 0,
      openAnim: 0,
      playersTouching: 0,
    };

    this.emitHud(true);
  }

  public handleKeyDown(code: string, isRepeat: boolean): void {
    if (!this.headless) soundEngine.unlock();

    if (code === 'KeyM' && !isRepeat) {
      this.toggleMute();
      return;
    }

    if (this.onlineMode) {
      // Online inputs are intercepted and routed through NetClient in App.tsx
      return;
    }

    if (this.screen === 'TITLE') {
      if ((code === 'Enter' || code === 'Space') && !isRepeat) {
        this.startNewGame(0);
      }
      return;
    }

    if (this.screen === 'VICTORY') {
      if ((code === 'Enter' || code === 'Space') && !isRepeat) {
        this.startNewGame(0);
      }
      return;
    }

    if (code === 'Escape' && !isRepeat) {
      this.togglePause();
      return;
    }

    if (this.screen !== 'PLAYING') return;

    if (this.dying) {
      if (!isRepeat && this.awaitingRestartKey) {
        this.held.clear();
        this.trollBanner = null;
        this.loadLevel(this.levelIndex, false);
      }
      return;
    }

    if (code === 'KeyR' && !isRepeat) {
      this.restartCurrentLevel();
      return;
    }

    if (code === 'Space' && !isRepeat) {
      this.triggerSwap();
      return;
    }

    this.held.add(code);

    if (!isRepeat) {
      if (code === 'KeyW' && this.players[0]) {
        this.players[0].jumpBufferTimer = JUMP_BUFFER_TIME;
      }
      if (code === 'ArrowUp' && this.players[1]) {
        this.players[1].jumpBufferTimer = JUMP_BUFFER_TIME;
      }
    }
  }

  public triggerSwap(callerId = 0, preferredTargetId?: number): void {
    if (this.screen !== 'PLAYING' || this.dying || this.levelClearTimer > 0) return;
    const def = this.getCurrentLevelDef();
    if (!def.allowSwap || this.swapCooldown > 0) return;

    const caller = this.players[callerId];
    if (!caller || !caller.alive) return;

    let target: PlayerState | null = null;
    if (
      preferredTargetId !== undefined &&
      preferredTargetId !== caller.id &&
      this.players[preferredTargetId]?.alive
    ) {
      target = this.players[preferredTargetId];
    } else {
      target = this.getSwapTarget(caller.id);
    }
    if (!target || target.id === caller.id) return;

    // Exact 1-on-1 swap between the caller and their facing-direction nearest target.
    // All other players remain 100% untouched!
    const oldCallerX = caller.x;
    const oldCallerY = caller.y;
    const oldTargetX = target.x;
    const oldTargetY = target.y;

    caller.x = oldTargetX;
    caller.y = oldTargetY;
    target.x = oldCallerX;
    target.y = oldCallerY;

    for (const p of [caller, target]) {
      if (p.vy * p.gravityDir > 0) p.vy = 0;
      p.coyoteTimer = Math.max(p.coyoteTimer, 0.08);
      p.scaleX = 1.24;
      p.scaleY = 0.78;
      this.emitFx({
        type: 'fx',
        fx: 'swap_burst',
        x: p.x + p.w * 0.5,
        y: p.y + p.h * 0.5,
        color: p.color,
      });
    }

    this.bumpPlayerPosEpoch(caller.id);
    this.bumpPlayerPosEpoch(target.id);
    this.swapCooldown = SWAP_COOLDOWN;
    this.swapBeams = [
      {
        x1: oldCallerX + caller.w * 0.5,
        y1: oldCallerY + caller.h * 0.5,
        x2: oldTargetX + target.w * 0.5,
        y2: oldTargetY + target.h * 0.5,
        timer: 0.28,
        maxTimer: 0.28,
      },
    ];
    this.emitFx({ type: 'sfx', sound: 'swap' });
    this.emitHud(true);
  }

  public handleKeyUp(code: string): void {
    this.held.delete(code);

    if (this.onlineMode) return;

    if (this.screen === 'PLAYING') {
      if (code === 'KeyW' && this.players[0] && this.players[0].vy * this.players[0].gravityDir < 0) {
        this.players[0].vy *= JUMP_CUT_MULT;
      }
      if (code === 'ArrowUp' && this.players[1] && this.players[1].vy * this.players[1].gravityDir < 0) {
        this.players[1].vy *= JUMP_CUT_MULT;
      }
    }
  }

  public clearInput(): void {
    this.held.clear();
  }

  /** Export a compact authoritative snapshot for network broadcast */
  public exportSnapshot(tick: number): WorldSnapshot {
    const events = this.pendingEvents.splice(0, this.pendingEvents.length);
    const dynamicPlatforms: WorldSnapshot['dynamicPlatforms'] = [];
    for (let i = 0; i < this.platforms.length; i++) {
      const p = this.platforms[i];
      if (p.kind === 'wall' || p.kind === 'ice') continue;
      dynamicPlatforms.push({
        i,
        x: Math.round(p.x * 10) / 10,
        y: Math.round(p.y * 10) / 10,
        vx: Math.round(p.vx),
        vy: Math.round(p.vy),
        active: p.active,
        revealed: p.revealed,
        revealProgress: Math.round(p.revealProgress * 100) / 100,
        openProgress: Math.round(p.openProgress * 100) / 100,
        fallen: p.fallen,
        slideState: p.slideState,
        bounceAnim: Math.round(p.bounceAnim * 100) / 100,
      });
    }

    return {
      tick,
      serverTime: Date.now(),
      posEpoch: this.posEpoch,
      screen: this.screen,
      levelIndex: this.levelIndex,
      deaths: this.deaths,
      elapsedSeconds: this.elapsedSeconds,
      levelTime: this.levelTime,
      dying: this.dying,
      awaitingRestartKey: this.awaitingRestartKey,
      levelClearedBanner: this.levelClearedBanner,
      clearedLevels: Array.from(this.clearedLevels).sort((a, b) => a - b),
      currentWind: this.currentWind,
      swapCooldown: this.swapCooldown,
      ropeTension: this.ropeTension,
      flashAlpha: this.flashAlpha,
      flashColor: this.flashColor,
      shakeTimer: this.shakeTimer,
      shakeIntensity: this.shakeIntensity,
      trollBanner: this.trollBanner ? { ...this.trollBanner } : null,
      swapBeams: this.swapBeams.map((b) => ({ ...b })),
      players: this.players.map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        darkColor: p.darkColor,
        x: Math.round(p.x * 10) / 10,
        y: Math.round(p.y * 10) / 10,
        vx: Math.round(p.vx),
        vy: Math.round(p.vy),
        facing: p.facing,
        lookX: Math.round(p.lookX * 100) / 100,
        lookY: Math.round(p.lookY * 100) / 100,
        grounded: p.grounded,
        onIce: p.onIce,
        gravityDir: p.gravityDir,
        hasPlayerOnHead: p.hasPlayerOnHead,
        scaleX: Math.round(p.scaleX * 100) / 100,
        scaleY: Math.round(p.scaleY * 100) / 100,
        alive: p.alive,
        worried: p.worried,
        epoch: this.playerPosEpochs[p.id] ?? this.posEpoch,
      })),
      dynamicPlatforms,
      buttons: this.buttons.map((b) => ({
        pressed: b.pressed,
        latched: b.latched,
        revealed: b.revealed,
        pressAnim: Math.round(b.pressAnim * 100) / 100,
      })),
      spikes: this.spikes.map((s) => ({
        x: Math.round(s.x * 10) / 10,
        y: Math.round(s.y * 10) / 10,
        state: s.state,
        moveState: s.moveState,
        extendProgress: Math.round(s.extendProgress * 100) / 100,
      })),
      gravityOrbs: this.gravityOrbs.map((o) => ({
        pulseAnim: Math.round(o.pulseAnim * 100) / 100,
      })),
      key: {
        x: Math.round(this.key.x * 10) / 10,
        y: Math.round(this.key.y * 10) / 10,
        collected: this.key.collected,
        carrierId: this.key.carrierId,
        bobPhase: Math.round(this.key.bobPhase * 100) / 100,
      },
      door: {
        x: Math.round(this.door.x * 10) / 10,
        y: Math.round(this.door.y * 10) / 10,
        trollState: this.door.trollState,
        openAnim: Math.round(this.door.openAnim * 100) / 100,
        playersTouching: this.door.playersTouching,
      },
      events,
    };
  }

  /** Apply server world snapshot on a Client-Authoritative Online client */
  public applyRemoteSnapshot(snap: WorldSnapshot): void {
    const levelChanged = snap.levelIndex !== this.levelIndex;
    const countChanged = snap.players.length !== this.players.length;
    const wasDying = this.dying;
    const restarted = wasDying && !snap.dying;
    const mySnap = this.myPlayerId !== null ? snap.players[this.myPlayerId] : undefined;
    const myServerEpoch = mySnap?.epoch ?? snap.posEpoch;
    const globalEpochChanged = snap.posEpoch !== this.lastGlobalPosEpoch;
    const myEpochChanged = myServerEpoch !== this.lastPosEpoch;
    const forceSnapAll =
      globalEpochChanged || levelChanged || countChanged || restarted || snap.dying;
    const forceSnapSelf = forceSnapAll || myEpochChanged || this.pendingSelfResync;

    if (
      levelChanged ||
      countChanged ||
      this.platforms.length !== LEVELS[snap.levelIndex].platforms.length
    ) {
      this.playerCount = Math.max(1, snap.players.length);
      this.playerNames = snap.players.map((p) => p.name);
      this.loadLevel(snap.levelIndex, levelChanged);
      this.snapshotBuffer = [];
    } else if (globalEpochChanged || restarted || snap.dying) {
      this.snapshotBuffer = [];
    }

    this.lastGlobalPosEpoch = snap.posEpoch;
    this.lastPosEpoch = myServerEpoch;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.snapshotBuffer.push({ recvTime: nowMs, snap });
    if (this.snapshotBuffer.length > 8) {
      this.snapshotBuffer.shift();
    }

    // Preserve local pause UI if client opened the menu while match continues
    if (this.screen !== 'PAUSED' || snap.screen === 'VICTORY') {
      this.screen = snap.screen;
    }

    this.deaths = snap.deaths;
    this.elapsedSeconds = snap.elapsedSeconds;
    this.levelTime = snap.levelTime;
    this.dying = snap.dying;
    this.awaitingRestartKey = snap.awaitingRestartKey;
    this.levelClearedBanner = snap.levelClearedBanner;
    this.clearedLevels = new Set(snap.clearedLevels);
    this.currentWind = snap.currentWind;
    this.swapCooldown = snap.swapCooldown;
    this.ropeTension = Math.max(this.ropeTension, snap.ropeTension);
    this.flashAlpha = Math.max(this.flashAlpha, snap.flashAlpha);
    this.flashColor = snap.flashColor;
    if (snap.shakeTimer > this.shakeTimer) {
      this.shakeTimer = snap.shakeTimer;
      this.shakeIntensity = snap.shakeIntensity;
    }
    this.trollBanner = snap.trollBanner;
    if (snap.swapBeams.length > 0) {
      this.swapBeams = snap.swapBeams;
    }

    // Discrete world states apply immediately
    for (let k = 0; k < snap.dynamicPlatforms.length; k++) {
      const sp = snap.dynamicPlatforms[k];
      const lp = this.platforms[sp.i];
      if (!lp) continue;
      lp.active = sp.active;
      lp.revealed = sp.revealed;
      lp.fallen = sp.fallen;
      lp.slideState = sp.slideState;
      lp.vx = sp.vx;
      lp.vy = sp.vy;
      lp.bounceAnim = Math.max(lp.bounceAnim, sp.bounceAnim);
      if (this.snapshotBuffer.length === 1) {
        lp.x = sp.x;
        lp.y = sp.y;
        lp.revealProgress = sp.revealProgress;
        lp.openProgress = sp.openProgress;
      }
    }

    for (let i = 0; i < snap.buttons.length && i < this.buttons.length; i++) {
      const sb = snap.buttons[i];
      const lb = this.buttons[i];
      lb.pressed = sb.pressed;
      lb.latched = sb.latched;
      lb.revealed = sb.revealed;
      lb.pressAnim = sb.pressAnim;
    }

    for (let i = 0; i < snap.spikes.length && i < this.spikes.length; i++) {
      const ss = snap.spikes[i];
      const ls = this.spikes[i];
      ls.state = ss.state;
      ls.moveState = ss.moveState;
      if (this.snapshotBuffer.length === 1) {
        ls.x = ss.x;
        ls.y = ss.y;
        ls.extendProgress = ss.extendProgress;
      }
    }

    for (let i = 0; i < snap.gravityOrbs.length && i < this.gravityOrbs.length; i++) {
      this.gravityOrbs[i].pulseAnim = Math.max(
        this.gravityOrbs[i].pulseAnim,
        snap.gravityOrbs[i].pulseAnim,
      );
    }

    this.key.collected = snap.key.collected;
    this.key.carrierId = snap.key.carrierId;
    this.key.bobPhase = snap.key.bobPhase;
    if (this.snapshotBuffer.length === 1) {
      this.key.x = snap.key.x;
      this.key.y = snap.key.y;
    }

    this.door.trollState = snap.door.trollState;
    this.door.playersTouching = snap.door.playersTouching;
    if (this.snapshotBuffer.length === 1) {
      this.door.x = snap.door.x;
      this.door.y = snap.door.y;
      this.door.openAnim = snap.door.openAnim;
    }

    // Client-Authoritative: NEVER overwrite your own player during normal play!
    // Only snap self on authoritative teleport/reset events (posEpoch bump, death, swap, level load).
    for (let i = 0; i < snap.players.length; i++) {
      const sp = snap.players[i];
      const lp = this.players[i];
      if (!lp) continue;
      lp.id = sp.id;
      lp.name = sp.name;
      lp.color = sp.color;
      lp.darkColor = sp.darkColor;
      lp.alive = sp.alive;
      lp.hasPlayerOnHead = sp.hasPlayerOnHead;

      const isSelf = this.myPlayerId === i;
      const spEpoch = sp.epoch ?? snap.posEpoch;
      const remoteEpochChanged =
        !isSelf &&
        this.lastRemotePlayerEpochs[i] !== undefined &&
        this.lastRemotePlayerEpochs[i] !== spEpoch;
      this.lastRemotePlayerEpochs[i] = spEpoch;

      if (isSelf) {
        if (forceSnapSelf || this.snapshotBuffer.length === 1) {
          lp.x = sp.x;
          lp.y = sp.y;
          lp.vx = sp.vx;
          lp.vy = sp.vy;
          lp.facing = sp.facing;
          lp.lookX = sp.lookX;
          lp.lookY = sp.lookY;
          lp.grounded = sp.grounded;
          lp.onIce = sp.onIce;
          lp.gravityDir = sp.gravityDir;
          lp.coyoteTimer = sp.grounded ? COYOTE_TIME : 0;
          lp.jumpBufferTimer = 0;
          lp.scaleX = sp.scaleX;
          lp.scaleY = sp.scaleY;
          lp.worried = sp.worried;
          this.pendingOutboundSfx = undefined;
          this.pendingSelfResync = false;
          this.immediateStateDirty = true;
        }
      } else if (this.snapshotBuffer.length === 1 || forceSnapAll || remoteEpochChanged) {
        lp.x = sp.x;
        lp.y = sp.y;
        lp.vx = sp.vx;
        lp.vy = sp.vy;
        lp.facing = sp.facing;
        lp.lookX = sp.lookX;
        lp.lookY = sp.lookY;
        lp.grounded = sp.grounded;
        lp.onIce = sp.onIce;
        lp.gravityDir = sp.gravityDir;
        lp.scaleX = sp.scaleX;
        lp.scaleY = sp.scaleY;
        lp.worried = sp.worried;
      } else {
        // Remote player discrete fields; position/cosmetics interpolate smoothly per frame
        lp.vx = sp.vx;
        lp.vy = sp.vy;
        lp.facing = sp.facing;
        lp.grounded = sp.grounded;
        lp.onIce = sp.onIce;
        lp.gravityDir = sp.gravityDir;
        lp.worried = sp.worried;
      }
    }

    for (const evt of snap.events) {
      // Skip echoed SFX/dust that originated from our own client (already played at 0ms locally)
      if (this.myPlayerId !== null && 'playerId' in evt && evt.playerId === this.myPlayerId) {
        continue;
      }
      this.playLocalEvent(evt);
    }

    this.emitHud(false);
  }

  /** Full 0ms local physics simulation for the player owned by this browser tab */
  private stepLocalAuthoritativePlayer(
    p: PlayerState,
    dt: number,
    input: NetInputState,
    jumpPressed: boolean,
    jumpReleased: boolean,
    carrierPlatVx = 0,
    carrierPlatVy = 0,
  ): void {
    const def = this.getCurrentLevelDef();
    const invertMult = def.invertControlsOnKey && this.key.collected ? -1 : 1;
    const moveDir = ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * invertMult;

    if (jumpPressed) {
      p.jumpBufferTimer = JUMP_BUFFER_TIME;
    }
    if (jumpReleased && p.vy * p.gravityDir < 0) {
      p.vy *= JUMP_CUT_MULT;
    }

    // Decay local orb cooldowns for self-orbs
    for (let i = 0; i < this.gravityOrbs.length; i++) {
      const orb = this.gravityOrbs[i];
      if (orb.cooldowns[p.id] !== undefined && orb.cooldowns[p.id] > 0) {
        orb.cooldowns[p.id] = Math.max(0, orb.cooldowns[p.id] - dt);
      }
      if (orb.pulseAnim > 0) {
        orb.pulseAnim = Math.max(0, orb.pulseAnim - dt * 3.5);
      }
    }

    let remaining = dt;
    while (remaining > 0.00001) {
      const step = Math.min(remaining, MAX_SUBSTEP);
      remaining -= step;

      if (moveDir !== 0) {
        p.facing = moveDir > 0 ? 1 : -1;
      }

      const targetVx = moveDir * MOVE_SPEED;
      const accel = p.grounded
        ? p.onIce
          ? moveDir !== 0
            ? ACCEL_ICE
            : DECEL_ICE
          : moveDir !== 0
            ? ACCEL_GROUND
            : DECEL_GROUND
        : moveDir !== 0
          ? ACCEL_AIR
          : DECEL_AIR;

      p.vx = moveTowards(p.vx, targetVx, accel * step);

      if (this.currentWind !== 0) {
        const windMult = p.grounded ? (p.onIce ? 0.85 : 0.25) : 1.0;
        p.vx = Math.max(-340, Math.min(340, p.vx + this.currentWind * windMult * step));
      }

      if (p.grounded) {
        p.coyoteTimer = COYOTE_TIME;
      } else {
        p.coyoteTimer = Math.max(0, p.coyoteTimer - step);
      }

      if (p.jumpBufferTimer > 0) {
        p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - step);
        if (p.coyoteTimer > 0) {
          p.vy = JUMP_VEL * p.gravityDir;
          p.grounded = false;
          p.onIce = false;
          p.standingOnPlayer = false;
          p.coyoteTimer = 0;
          p.jumpBufferTimer = 0;
          p.scaleX = 0.78;
          p.scaleY = 1.24;
          soundEngine.playJump(p.id);
          this.spawnDust(p.x + p.w * 0.5, p.gravityDir === 1 ? p.y + p.h : p.y, 5);
          this.pendingOutboundSfx = 'jump';
          this.immediateStateDirty = true;
        }
      }

      // Horizontal move + world walls + anti-teleport solid separation from teammates
      // (Moving-platform & stacked-teammate carry has already been applied via exact frame displacement Δx/Δy!)
      const prevX = p.x;
      p.x += p.vx * step;
      this.resolveHorizontalWorld(p);

      for (let i = 0; i < this.players.length; i++) {
        const other = this.players[i];
        if (other.id === p.id || !other.alive) continue;
        if (!rectsOverlap(p, other)) continue;

        const vertOverlap = Math.min(p.y + p.h, other.y + other.h) - Math.max(p.y, other.y);
        const horizOverlap = Math.min(p.x + p.w, other.x + other.w) - Math.max(p.x, other.x);
        // Never side-eject when players are vertically stacked (including double-hop RTT lag on rising elevators or jump-boosts)
        const alignedVertStack =
          other.gravityDir === p.gravityDir &&
          horizOverlap > 14 &&
          (Math.abs(p.y - other.y) >= 4 || Math.abs(p.vy) > 90 || Math.abs(carrierPlatVy) > 5);
        if (alignedVertStack) continue;
        const stackedVertically =
          other.gravityDir === p.gravityDir &&
          horizOverlap > 8 &&
          Math.abs(p.y - other.y) >= 12;
        const minVertOverlap = stackedVertically ? 24 : 14;
        if (vertOverlap <= minVertOverlap) continue;

        const prevCenterX = prevX + p.w * 0.5;
        const otherCenterX = other.x + other.w * 0.5;
        const pushLeft =
          Math.abs(prevCenterX - otherCenterX) > 1.5
            ? prevCenterX < otherCenterX
            : p.x + p.w * 0.5 <= otherCenterX;

        const targetX = pushLeft ? other.x - p.w : other.x + other.w;
        const delta = targetX - p.x;
        const movingIntoOther = (pushLeft && p.vx > 0) || (!pushLeft && p.vx < 0);

        // When two teammates stand side-by-side on the same horizontal moving platform,
        // the remote teammate lags ~100ms behind the platform's direction of travel.
        // Do not shove the local player backward off the platform due to that RTT lag!
        if (
          !movingIntoOther &&
          Math.abs(carrierPlatVx) > 5 &&
          Math.abs(p.vx) < 20 &&
          other.grounded &&
          Math.abs(other.y - p.y) < 12
        ) {
          const otherAheadOnMover =
            (carrierPlatVx > 0 && pushLeft) || (carrierPlatVx < 0 && !pushLeft);
          const expectedLagAllowance = Math.abs(carrierPlatVx) * 0.16 + 4;
          if (otherAheadOnMover && Math.abs(delta) <= expectedLagAllowance) {
            continue;
          }
        }

        if (movingIntoOther) {
          // Stop cleanly against teammate without snapping through on sudden latency overlap
          const maxPull = Math.max(Math.abs(p.vx * step) + 2.5, 5.0);
          p.x += Math.sign(delta) * Math.min(Math.abs(delta), maxPull);
          p.vx = 0;
        } else {
          // Teammate walked into us: gently push instead of instant 20px latency teleport
          const maxGentlePush = 4.5;
          p.x += Math.sign(delta) * Math.min(Math.abs(delta), maxGentlePush);
        }

        this.resolveHorizontalWorld(p);
      }

      // Vertical move + world floors/bounce pads + landing on/bonking teammates
      const prevBottom = p.y + p.h;
      const prevTop = p.y;
      const wasGrounded = p.grounded;
      p.vy = Math.max(
        -MAX_FALL_SPEED,
        Math.min(MAX_FALL_SPEED, p.vy + GRAVITY * p.gravityDir * step),
      );
      p.y += p.vy * step;
      p.grounded = false;
      p.onIce = false;
      p.standingOnPlayer = false;
      const vertEvt = this.resolveVerticalWorld(p, wasGrounded, false);
      if (vertEvt === 'bounce') {
        this.pendingOutboundSfx = 'bounce';
        this.immediateStateDirty = true;
      } else if (vertEvt === 'land' && !this.pendingOutboundSfx) {
        this.pendingOutboundSfx = 'land';
      }

      for (let i = 0; i < this.players.length; i++) {
        const other = this.players[i];
        if (other.id === p.id || !other.alive || other.gravityDir !== p.gravityDir) continue;
        const horizOverlap = Math.min(p.x + p.w, other.x + other.w) - Math.max(p.x, other.x);
        if (horizOverlap <= 4 || !rectsOverlap(p, other)) continue;

        if (p.gravityDir === 1) {
          if (prevBottom <= other.y + 18 && p.vy >= other.vy - 60) {
            p.y = other.y - p.h;
            p.vy = Math.min(0, other.vy);
            p.grounded = true;
            p.standingOnPlayer = true;
          } else if (prevTop >= other.y + other.h - 14 && p.vy < 0) {
            // Head-bonk from underneath teammate instead of clipping through and ejecting sideways
            p.y = other.y + other.h;
            p.vy = Math.max(0, other.vy);
          }
        } else {
          if (prevTop >= other.y + other.h - 18 && p.vy <= other.vy + 60) {
            p.y = other.y + other.h;
            p.vy = Math.max(0, other.vy);
            p.grounded = true;
            p.standingOnPlayer = true;
          } else if (prevBottom <= other.y + 14 && p.vy > 0) {
            p.y = other.y - p.h;
            p.vy = Math.min(0, other.vy);
          }
        }
      }

      // Local 0ms handling of 'self' gravity orbs ('both' orbs remain server-authoritative!)
      for (let i = 0; i < this.gravityOrbs.length; i++) {
        const orb = this.gravityOrbs[i];
        if (orb.mode === 'both' || (orb.cooldowns[p.id] ?? 0) > 0) continue;
        const pcx = p.x + p.w * 0.5;
        const pcy = p.y + p.h * 0.5;
        if (Math.hypot(pcx - orb.x, pcy - orb.y) < orb.r + p.w * 0.45) {
          p.gravityDir = p.gravityDir === 1 ? -1 : 1;
          p.vy = 140 * p.gravityDir;
          p.grounded = false;
          p.scaleX = 0.8;
          p.scaleY = 1.22;
          orb.cooldowns[p.id] = 0.6;
          orb.pulseAnim = 1;
          soundEngine.playGravityFlip(p.gravityDir);
          this.spawnSwapBurst(orb.x, orb.y, '#9C36B5');
          this.pendingOutboundSfx = 'gravity';
          this.immediateStateDirty = true;
        }
      }

      // Apply elastic tether rope limit against immediate neighbors
      if (def.ropeLength && def.ropeLength > 0) {
        let maxTension = 0;
        const neighbors = [this.players[p.id - 1], this.players[p.id + 1]];
        for (const nb of neighbors) {
          if (!nb || !nb.alive) continue;
          const dx = p.x + p.w * 0.5 - (nb.x + nb.w * 0.5);
          const dy = p.y + p.h * 0.5 - (nb.y + nb.h * 0.5);
          const dist = Math.hypot(dx, dy);
          maxTension = Math.max(maxTension, Math.min(1, dist / def.ropeLength));
          if (dist > def.ropeLength && dist > 0.001) {
            const scale = def.ropeLength / dist;
            p.x = nb.x + nb.w * 0.5 + dx * scale - p.w * 0.5;
            p.y = nb.y + nb.h * 0.5 + dy * scale - p.h * 0.5;
            this.resolveHorizontalWorld(p);
            this.resolveVerticalWorld(p, p.grounded, true);
          }
        }
        this.ropeTension = maxTension;
      }
    }
  }

  private applyInterpolatedRemoteState(nowMs: number): void {
    const buf = this.snapshotBuffer;
    if (buf.length === 0) return;

    const INTERP_DELAY_MS = 45;
    const renderTime = nowMs - INTERP_DELAY_MS;

    // Drop snapshots older than needed while keeping at least one bracketing snapshot <= renderTime
    while (buf.length > 2 && buf[1].recvTime <= renderTime) {
      buf.shift();
    }

    let s0 = buf[0];
    let s1 = buf[buf.length - 1];
    for (let i = 0; i < buf.length - 1; i++) {
      if (buf[i].recvTime <= renderTime && buf[i + 1].recvTime >= renderTime) {
        s0 = buf[i];
        s1 = buf[i + 1];
        break;
      }
    }

    const span = s1.recvTime - s0.recvTime;
    const rawT = span > 0.5 ? (renderTime - s0.recvTime) / span : 1;
    const t = Math.max(0, Math.min(1, rawT));

    // 1. Interpolate remote players on the exact same pure [0, 1] timeline as dynamic platforms
    //    (zero velocity overshoot into walls or phase drift off moving platforms!)
    const n = Math.min(this.players.length, s1.snap.players.length);
    for (let i = 0; i < n; i++) {
      if (i === this.myPlayerId && !this.dying) continue;
      const lp = this.players[i];
      const p1 = s1.snap.players[i];
      const p0 = s0.snap.players[i] ?? p1;
      if (!lp || !p1) continue;

      const jumpDist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
      const epochJumped =
        p1.epoch !== undefined && p0.epoch !== undefined && p1.epoch !== p0.epoch;
      if (epochJumped || jumpDist > 90 || !p0.alive || !p1.alive) {
        lp.x = p1.x;
        lp.y = p1.y;
      } else {
        lp.x = p0.x + (p1.x - p0.x) * t;
        lp.y = p0.y + (p1.y - p0.y) * t;
      }
      lp.lookX = p0.lookX + (p1.lookX - p0.lookX) * t;
      lp.lookY = p0.lookY + (p1.lookY - p0.lookY) * t;
      lp.scaleX = p0.scaleX + (p1.scaleX - p0.scaleX) * t;
      lp.scaleY = p0.scaleY + (p1.scaleY - p0.scaleY) * t;
    }

    // 2. Interpolate dynamic platforms (movers, gates, sliders, bridges)
    for (let k = 0; k < s1.snap.dynamicPlatforms.length; k++) {
      const d1 = s1.snap.dynamicPlatforms[k];
      const d0 = s0.snap.dynamicPlatforms[k] && s0.snap.dynamicPlatforms[k].i === d1.i
        ? s0.snap.dynamicPlatforms[k]
        : d1;
      const lp = this.platforms[d1.i];
      if (!lp) continue;
      const dist = Math.hypot(d1.x - d0.x, d1.y - d0.y);
      if (dist > 110) {
        lp.x = d1.x;
        lp.y = d1.y;
      } else {
        lp.x = d0.x + (d1.x - d0.x) * t;
        lp.y = d0.y + (d1.y - d0.y) * t;
      }
      lp.vx = d1.vx;
      lp.vy = d1.vy;
      lp.revealProgress = d0.revealProgress + (d1.revealProgress - d0.revealProgress) * t;
      lp.openProgress = d0.openProgress + (d1.openProgress - d0.openProgress) * t;
    }

    // 3. Interpolate spikes
    for (let i = 0; i < s1.snap.spikes.length && i < this.spikes.length; i++) {
      const sp1 = s1.snap.spikes[i];
      const sp0 = s0.snap.spikes[i] ?? sp1;
      const ls = this.spikes[i];
      const dist = Math.hypot(sp1.x - sp0.x, sp1.y - sp0.y);
      if (dist > 110) {
        ls.x = sp1.x;
        ls.y = sp1.y;
      } else {
        ls.x = sp0.x + (sp1.x - sp0.x) * t;
        ls.y = sp0.y + (sp1.y - sp0.y) * t;
      }
      ls.extendProgress = sp0.extendProgress + (sp1.extendProgress - sp0.extendProgress) * t;
    }

    // 4. Interpolate key & door
    const k0 = s0.snap.key;
    const k1 = s1.snap.key;
    if (Math.hypot(k1.x - k0.x, k1.y - k0.y) > 120) {
      this.key.x = k1.x;
      this.key.y = k1.y;
    } else {
      this.key.x = k0.x + (k1.x - k0.x) * t;
      this.key.y = k0.y + (k1.y - k0.y) * t;
    }

    const dr0 = s0.snap.door;
    const dr1 = s1.snap.door;
    if (Math.hypot(dr1.x - dr0.x, dr1.y - dr0.y) > 120) {
      this.door.x = dr1.x;
      this.door.y = dr1.y;
    } else {
      this.door.x = dr0.x + (dr1.x - dr0.x) * t;
      this.door.y = dr0.y + (dr1.y - dr0.y) * t;
    }
    this.door.openAnim = dr0.openAnim + (dr1.openAnim - dr0.openAnim) * t;
  }

  public update(rawDt: number): void {
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    this.time += dt;

    // Decay visual effects even during hitstop/pause/online mirror
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.8);
    }

    if (this.onlineMode && !this.headless) {
      this.updateParticles(dt);
      if (this.screen === 'TITLE') {
        this.updateTitleDemo(dt);
        return;
      }

      // 1. Snapshot pre-interpolation positions of dynamic platforms & remote teammates
      //    so we carry our local player by their EXACT frame displacement (Δx, Δy) with 0.00px drift!
      const canSimulateSelf =
        this.screen === 'PLAYING' &&
        !this.dying &&
        this.myPlayerId !== null &&
        Boolean(this.players[this.myPlayerId]) &&
        this.players[this.myPlayerId].alive;

      let carrierPlatIdx = -1;
      let carrierPlatPrevX = 0;
      let carrierPlatPrevY = 0;
      let carrierPlayerIdx = -1;
      let carrierPlayerPrevX = 0;
      let carrierPlayerPrevY = 0;
      const prevDynamicPos = new Map<number, { x: number; y: number }>();
      const prevRemotePlayerY = new Map<number, number>();

      if (canSimulateSelf && this.myPlayerId !== null) {
        const self = this.players[this.myPlayerId];

        for (let i = 0; i < this.players.length; i++) {
          if (i !== this.myPlayerId && this.players[i].alive) {
            prevRemotePlayerY.set(i, this.players[i].y);
          }
        }

        for (let j = 0; j < this.platforms.length; j++) {
          const plat = this.platforms[j];
          if (plat.kind === 'mover' || plat.kind === 'slider' || plat.kind === 'gate') {
            prevDynamicPos.set(j, { x: plat.x, y: plat.y });
            if (carrierPlatIdx === -1 && this.isPlatformSolidFor(plat, self.id)) {
              const horiz = self.x + self.w > plat.x + 1 && self.x < plat.x + plat.w - 1;
              const distY =
                self.gravityDir === 1
                  ? Math.abs(self.y + self.h - plat.y)
                  : Math.abs(self.y - (plat.y + plat.h));
              const velOk =
                self.gravityDir === 1 ? self.vy >= -40 : self.vy <= 40;
              if (horiz && distY <= 6.5 && velOk) {
                carrierPlatIdx = j;
                carrierPlatPrevX = plat.x;
                carrierPlatPrevY = plat.y;
              }
            }
          }
        }

        if (carrierPlatIdx === -1) {
          for (let i = 0; i < this.players.length; i++) {
            if (i === this.myPlayerId) continue;
            const other = this.players[i];
            if (!other.alive || other.gravityDir !== self.gravityDir) continue;
            const horiz = self.x + self.w > other.x + 2 && self.x < other.x + other.w - 2;
            const distY =
              self.gravityDir === 1
                ? Math.abs(self.y + self.h - other.y)
                : Math.abs(self.y - (other.y + other.h));
            const velOk =
              self.gravityDir === 1
                ? self.vy >= other.vy - 60
                : self.vy <= other.vy + 60;
            if (horiz && distY <= 8.0 && velOk) {
              carrierPlayerIdx = i;
              carrierPlayerPrevX = other.x;
              carrierPlayerPrevY = other.y;
              break;
            }
          }
        }
      }

      // 2. Smoothly interpolate remote players & dynamic world objects (45ms buffer)
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      this.applyInterpolatedRemoteState(nowMs);

      // 3. Apply exact frame-displacement carry BEFORE running local physics
      let carrierPlatVx = 0;
      let carrierPlatVy = 0;
      if (canSimulateSelf && this.myPlayerId !== null) {
        const self = this.players[this.myPlayerId];

        if (carrierPlatIdx !== -1) {
          const plat = this.platforms[carrierPlatIdx];
          if (plat && this.isPlatformSolidFor(plat, self.id)) {
            const dx = plat.x - carrierPlatPrevX;
            const dy = plat.y - carrierPlatPrevY;
            if (Math.abs(dx) < 80 && Math.abs(dy) < 80) {
              carrierPlatVx = plat.vx;
              carrierPlatVy = plat.vy;
              // Move vertically first & respect ceilings so a rising platform never triggers horizontal teleport
              if (self.gravityDir === 1) {
                self.y = plat.y - self.h;
              } else {
                self.y = plat.y + plat.h;
              }
              if (Math.abs(dy) > 0.0001) {
                for (let j = 0; j < this.platforms.length; j++) {
                  if (j === carrierPlatIdx) continue;
                  const wall = this.platforms[j];
                  if (!this.isPlatformSolidFor(wall, self.id) || !rectsOverlap(self, wall)) continue;
                  if (dy < 0) {
                    self.y = wall.y + wall.h;
                  } else {
                    self.y = wall.y - self.h;
                  }
                }
              }
              if (Math.abs(dx) > 0.0001) {
                self.x += dx;
                this.resolveHorizontalWorld(self);
              }
            }
          }
        } else if (carrierPlayerIdx !== -1) {
          const carrier = this.players[carrierPlayerIdx];
          if (carrier && carrier.alive) {
            const dx = carrier.x - carrierPlayerPrevX;
            const dy = carrier.y - carrierPlayerPrevY;
            if (Math.abs(dx) < 80 && Math.abs(dy) < 80) {
              self.y += dy;
              // Keep flush on carrier's head so a rising teammate/platform NEVER side-ejects us
              if (self.gravityDir === 1 && self.y + self.h >= carrier.y - 4 && self.y + self.h <= carrier.y + 18) {
                self.y = carrier.y - self.h;
              } else if (
                self.gravityDir === -1 &&
                self.y <= carrier.y + carrier.h + 4 &&
                self.y >= carrier.y + carrier.h - 18
              ) {
                self.y = carrier.y + carrier.h;
              }
              if (Math.abs(dy) > 0.0001) {
                for (let j = 0; j < this.platforms.length; j++) {
                  const wall = this.platforms[j];
                  if (!this.isPlatformSolidFor(wall, self.id) || !rectsOverlap(self, wall)) continue;
                  if (dy < 0) {
                    self.y = wall.y + wall.h;
                  } else {
                    self.y = wall.y - self.h;
                  }
                }
              }
              if (Math.abs(dx) > 0.0001) {
                self.x += dx;
                this.resolveHorizontalWorld(self);
              }
            }
          }
        }

        // Resolve any remote teammate rising into self from underneath (prevents jump-boost side-ejection!)
        for (const [i, prevY] of prevRemotePlayerY.entries()) {
          const other = this.players[i];
          if (!other || !other.alive || other.gravityDir !== self.gravityDir) continue;
          const dy = other.y - prevY;
          if (!rectsOverlap(self, other)) continue;
          const horizOverlap = Math.min(self.x + self.w, other.x + other.w) - Math.max(self.x, other.x);
          if (horizOverlap <= 4) continue;
          const overlapTop = self.y + self.h - other.y;
          const overlapBottom = other.y + other.h - self.y;
          if (self.gravityDir === 1 && dy < -0.2 && overlapTop <= 18 && overlapTop <= overlapBottom) {
            self.y = other.y - self.h;
            if (self.vy > other.vy) self.vy = Math.min(0, other.vy);
            self.grounded = true;
            self.standingOnPlayer = true;
          } else if (self.gravityDir === -1 && dy > 0.2 && overlapBottom <= 18 && overlapBottom < overlapTop) {
            self.y = other.y + other.h;
            if (self.vy < other.vy) self.vy = Math.max(0, other.vy);
            self.grounded = true;
            self.standingOnPlayer = true;
          }
        }

        // Resolve any dynamic platform that just moved into self (e.g. rising elevator scooping mid-air player)
        for (const [j, prevPos] of prevDynamicPos.entries()) {
          const plat = this.platforms[j];
          if (!plat || !this.isPlatformSolidFor(plat, self.id)) continue;
          const dx = plat.x - prevPos.x;
          const dy = plat.y - prevPos.y;
          if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) continue;
          if (!rectsOverlap(self, plat)) continue;

          const overlapTop = self.y + self.h - plat.y;
          const overlapBottom = plat.y + plat.h - self.y;
          const overlapLeft = self.x + self.w - plat.x;
          const overlapRight = plat.x + plat.w - self.x;

          // Prefer vertical landing if platform rose into our feet (prevents sideways teleport!)
          if (dy < 0 && overlapTop <= 18 && overlapTop <= overlapBottom) {
            self.y = plat.y - self.h;
            if (self.gravityDir === 1 && self.vy > 0) self.vy = 0;
            if (self.gravityDir === 1) self.grounded = true;
          } else if (dy > 0 && overlapBottom <= 18 && overlapBottom < overlapTop) {
            self.y = plat.y + plat.h;
            if (self.gravityDir === -1 && self.vy < 0) self.vy = 0;
            if (self.gravityDir === -1) self.grounded = true;
          } else {
            const minVert = Math.min(overlapTop, overlapBottom);
            const minHoriz = Math.min(overlapLeft, overlapRight);
            if (minVert <= minHoriz) {
              if (overlapTop <= overlapBottom) {
                self.y = plat.y - self.h;
              } else {
                self.y = plat.y + plat.h;
              }
            } else if (overlapLeft < overlapRight) {
              self.x = plat.x - self.w;
              this.resolveHorizontalWorld(self);
            } else {
              self.x = plat.x + plat.w;
              this.resolveHorizontalWorld(self);
            }
          }
        }

        const jumpPressed = this.queuedLocalJump;
        const jumpReleased = this.queuedLocalJumpRelease;
        this.queuedLocalJump = false;
        this.queuedLocalJumpRelease = false;

        this.stepLocalAuthoritativePlayer(
          self,
          dt,
          this.localOnlineInput,
          jumpPressed,
          jumpReleased,
          carrierPlatVx,
          carrierPlatVy,
        );
        this.updatePlayerCosmetics(self, dt);
      }

      // 3. Animate blinks & platform bounce decay on client
      for (let i = 0; i < this.players.length; i++) {
        if (i === this.myPlayerId && !this.dying && this.screen === 'PLAYING') continue;
        const p = this.players[i];
        if (p.blinkDuration > 0) {
          p.blinkDuration = Math.max(0, p.blinkDuration - dt);
        } else {
          p.blinkTimer -= dt;
          if (p.blinkTimer <= 0) {
            p.blinkDuration = 0.11;
            p.blinkTimer = 2.4 + Math.random() * 2.8;
          }
        }
      }
      for (let i = 0; i < this.platforms.length; i++) {
        if (this.platforms[i].bounceAnim > 0) {
          this.platforms[i].bounceAnim = Math.max(0, this.platforms[i].bounceAnim - dt * 5.5);
        }
      }
      for (let i = this.swapBeams.length - 1; i >= 0; i--) {
        this.swapBeams[i].timer -= dt;
        if (this.swapBeams[i].timer <= 0) this.swapBeams.splice(i, 1);
      }
      this.emitHud(false);
      return;
    }

    if (this.trollBanner) {
      if (this.dying) {
        this.trollBanner.timer = Math.max(0.6, this.trollBanner.timer - dt);
      } else {
        this.trollBanner.timer -= dt;
        if (this.trollBanner.timer <= 0) {
          this.trollBanner = null;
        }
      }
    }
    for (let i = this.swapBeams.length - 1; i >= 0; i--) {
      this.swapBeams[i].timer -= dt;
      if (this.swapBeams[i].timer <= 0) {
        this.swapBeams.splice(i, 1);
      }
    }
    if (this.swapCooldown > 0) {
      this.swapCooldown = Math.max(0, this.swapCooldown - dt);
    }

    if (!this.headless) {
      this.updateParticles(dt);
    }

    if (this.screen === 'TITLE') {
      this.updateTitleDemo(dt);
      return;
    }

    if (this.screen !== 'PLAYING') {
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    if (!this.dying && this.levelClearTimer <= 0) {
      this.elapsedSeconds += dt;
    }

    // Handle level clear celebration delay
    if (this.levelClearTimer > 0) {
      this.levelTime += dt;
      this.levelClearTimer -= dt;
      this.door.openAnim = Math.min(1, this.door.openAnim + dt * 5);
      if (this.levelClearTimer <= 0) {
        if (this.levelIndex + 1 < LEVELS.length) {
          this.loadLevel(this.levelIndex + 1, true);
        } else {
          this.saveBestDeaths(this.deaths);
          this.screen = 'VICTORY';
          this.levelClearedBanner = null;
          this.emitHud(true);
        }
      }
      return;
    }

    // Wait for any key press after a brief death impact lockout
    if (this.dying) {
      this.levelTime += dt;
      if (this.restartTimer > 0) {
        this.restartTimer = Math.max(0, this.restartTimer - dt);
        if (this.restartTimer <= 0) {
          this.awaitingRestartKey = true;
        }
      }
      for (let i = 0; i < this.spikes.length; i++) {
        const s = this.spikes[i];
        if (s.state === 'active') {
          s.extendProgress = Math.min(1, s.extendProgress + dt * 14);
        }
      }
      this.emitHud(false);
      return;
    }

    // Sub-stepped physics for crisp collision, exact moving-platform velocity, and zero tunneling
    let remaining = dt;
    while (remaining > 0.00001) {
      const step = Math.min(remaining, MAX_SUBSTEP);
      this.levelTime += step;
      this.stepPhysics(step);
      if (this.dying || this.levelClearTimer > 0) break;
      remaining -= step;
    }

    this.emitHud(false);
  }

  private updateTitleDemo(dt: number): void {
    this.demoTime += dt;
    const cycle = this.demoTime % 6.0;
    const p1 = this.players[0];
    const p2 = this.players[1];
    if (!p1 || !p2) return;

    const floorY = 456 - PLAYER_SIZE;

    let p1x = 240;
    let p1y = floorY;
    if (cycle >= 2.35 && cycle < 3.0) {
      const u = (cycle - 2.35) / 0.65;
      p1x = 240 - Math.sin(u * Math.PI) * 58;
      p1y = floorY - Math.sin(u * Math.PI) * 68;
      p1.facing = -1;
    } else if (cycle >= 4.2 && cycle < 5.0) {
      const u = (cycle - 4.2) / 0.8;
      p1y = floorY - Math.sin(u * Math.PI) * 54;
      p1.facing = 1;
    } else {
      p1.facing = 1;
    }

    const p2x = 340 + Math.sin(this.demoTime * 1.15) * 210;
    let p2y = floorY;
    const hopPhase = (this.demoTime * 1.7) % 1;
    if (hopPhase < 0.35) {
      p2y = floorY - Math.sin((hopPhase / 0.35) * Math.PI) * 58;
    }
    p2.facing = Math.cos(this.demoTime * 1.15) >= 0 ? 1 : -1;

    p1.x = p1x;
    p1.y = p1y;
    p1.lookX = p1.facing;
    p1.lookY = p1y < floorY - 5 ? -0.4 : 0;
    p1.worried = cycle >= 2.0 && cycle < 2.9;

    p2.x = p2x;
    p2.y = p2y;
    p2.lookX = p2.facing;
    p2.lookY = p2y < floorY - 5 ? -0.4 : 0;
    p2.worried = false;

    this.demoSpikeWarn = false;
    if (cycle >= 2.35 && cycle < 3.4) {
      this.demoSpikeExtend = Math.min(1, this.demoSpikeExtend + dt * 12);
    } else {
      this.demoSpikeExtend = Math.max(0, this.demoSpikeExtend - dt * 10);
    }

    for (const p of this.players) {
      this.updatePlayerCosmetics(p, dt);
    }
  }

  private getHorizontalInput(i: number): number {
    if (this.headless) {
      const inp = this.remoteInputs.get(i);
      if (!inp) return 0;
      return (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    }
    if (i === 0) {
      return (this.held.has('KeyD') ? 1 : 0) - (this.held.has('KeyA') ? 1 : 0);
    }
    if (i === 1) {
      return (this.held.has('ArrowRight') ? 1 : 0) - (this.held.has('ArrowLeft') ? 1 : 0);
    }
    return 0;
  }

  private stepPhysics(dt: number): void {
    const def = this.getCurrentLevelDef();
    const n = this.players.length;

    // Update dynamic wind force (Chapter 5)
    if (def.windForce) {
      if (def.windPeriod && def.windPeriod > 0) {
        this.currentWind =
          def.windForce * Math.sin((this.levelTime / def.windPeriod) * Math.PI * 2);
      } else {
        this.currentWind = def.windForce;
      }
    } else {
      this.currentWind = 0;
    }

    // 0. Snapshot who is standing on which moving platform / teammate BEFORE platforms move this substep
    const prePlatIdx: number[] = new Array(n).fill(-1);
    const prePlatPos = new Map<number, { x: number; y: number }>();
    const carrierOf: number[] = new Array(n).fill(-1);

    for (let j = 0; j < this.platforms.length; j++) {
      const plat = this.platforms[j];
      if (plat.kind === 'mover' || plat.kind === 'slider' || plat.kind === 'gate') {
        prePlatPos.set(j, { x: plat.x, y: plat.y });
      }
    }

    const isClientAuthServer = this.headless && this.clientAuthoritative;
    const STALE_CLIENT_TIMEOUT_SEC = 0.14;
    const staleSlots: boolean[] = new Array(n).fill(false);

    if (isClientAuthServer) {
      for (let i = 0; i < n; i++) {
        const a = this.players[i];
        if (!a.alive) continue;
        const lastAt = this.lastClientStateAt.get(i) ?? this.time;
        if (this.time - lastAt > STALE_CLIENT_TIMEOUT_SEC) {
          staleSlots[i] = true;
          this.serverOwnedSlots.add(i);
          for (const j of prePlatPos.keys()) {
            const plat = this.platforms[j];
            if (!this.isPlatformSolidFor(plat, a.id)) continue;
            const horiz = a.x + a.w > plat.x + 1 && a.x < plat.x + plat.w - 1;
            const distY =
              a.gravityDir === 1
                ? Math.abs(a.y + a.h - plat.y)
                : Math.abs(a.y - (plat.y + plat.h));
            if (horiz && distY <= 5.5 && (a.gravityDir === 1 ? a.vy >= -30 : a.vy <= 30)) {
              prePlatIdx[i] = j;
              break;
            }
          }
        }
      }
    } else {
      for (let i = 0; i < n; i++) {
        const a = this.players[i];
        if (!a.alive) continue;
        for (const j of prePlatPos.keys()) {
          const plat = this.platforms[j];
          if (!this.isPlatformSolidFor(plat, a.id)) continue;
          const horiz = a.x + a.w > plat.x + 1 && a.x < plat.x + plat.w - 1;
          const distY =
            a.gravityDir === 1
              ? Math.abs(a.y + a.h - plat.y)
              : Math.abs(a.y - (plat.y + plat.h));
          if (horiz && distY <= 4.5 && (a.gravityDir === 1 ? a.vy >= -30 : a.vy <= 30)) {
            prePlatIdx[i] = j;
            break;
          }
        }
        if (prePlatIdx[i] !== -1) continue;
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          const b = this.players[j];
          if (!b.alive || a.gravityDir !== b.gravityDir) continue;
          const horizOverlap = a.x + a.w > b.x + 2 && a.x < b.x + b.w - 2;
          const onTop =
            a.gravityDir === 1
              ? Math.abs(a.y + a.h - b.y) <= 3.5 && a.vy >= b.vy - 35
              : Math.abs(a.y - (b.y + b.h)) <= 3.5 && a.vy <= b.vy + 35;
          if (horizOverlap && onTop) {
            carrierOf[i] = j;
            break;
          }
        }
      }
    }

    // 1. Update dynamic platforms & buttons
    this.updatePlatformsAndButtons(dt);

    // Client-Authoritative server mode: active clients own their own player movement;
    // any unfocused/stale client (>140ms without update) falls back to passive server physics
    // so tabbed-out players NEVER freeze floating mid-air!
    if (isClientAuthServer) {
      for (let i = 0; i < n; i++) {
        if (!staleSlots[i]) continue;
        const p = this.players[i];
        if (!p.alive) continue;

        // Carry on moving platform if standing on one
        const pj = prePlatIdx[i];
        if (pj !== -1) {
          const plat = this.platforms[pj];
          const prev = prePlatPos.get(pj);
          if (plat && prev && this.isPlatformSolidFor(plat, p.id)) {
            const dx = plat.x - prev.x;
            const dy = plat.y - prev.y;
            p.y += dy;
            if (Math.abs(dy) > 0.0001) {
              for (let j = 0; j < this.platforms.length; j++) {
                if (j === pj) continue;
                const wall = this.platforms[j];
                if (!this.isPlatformSolidFor(wall, p.id) || !rectsOverlap(p, wall)) continue;
                p.y = dy < 0 ? wall.y + wall.h : wall.y - p.h;
              }
            }
            if (Math.abs(dx) > 0.0001) {
              p.x += dx;
              this.resolveHorizontalWorld(p);
            }
          }
        }

        // Passive horizontal friction toward 0 + wind
        const decel = p.grounded ? (p.onIce ? DECEL_ICE : DECEL_GROUND) : DECEL_AIR;
        p.vx = moveTowards(p.vx, 0, decel * dt);
        if (this.currentWind !== 0) {
          const windMult = p.grounded ? (p.onIce ? 0.85 : 0.25) : 1.0;
          p.vx = Math.max(-340, Math.min(340, p.vx + this.currentWind * windMult * dt));
        }
        p.x += p.vx * dt;
        this.resolveHorizontalWorld(p);

        // Passive gravity + world floors/ceilings/bounce pads
        const prevBottom = p.y + p.h;
        const prevTop = p.y;
        const wasGrounded = p.grounded;
        p.vy = Math.max(
          -MAX_FALL_SPEED,
          Math.min(MAX_FALL_SPEED, p.vy + GRAVITY * p.gravityDir * dt),
        );
        p.y += p.vy * dt;
        p.grounded = false;
        p.onIce = false;
        p.standingOnPlayer = false;
        this.resolveVerticalWorld(p, wasGrounded);

        // Allow falling unfocused player to land cleanly on teammates' heads (never clip inside)
        for (let j = 0; j < n; j++) {
          if (j === i) continue;
          const other = this.players[j];
          if (!other.alive || other.gravityDir !== p.gravityDir) continue;
          const horizOverlap = Math.min(p.x + p.w, other.x + other.w) - Math.max(p.x, other.x);
          if (horizOverlap <= 4 || !rectsOverlap(p, other)) continue;
          if (p.gravityDir === 1 && prevBottom <= other.y + 14 && p.vy >= other.vy - 40) {
            p.y = other.y - p.h;
            p.vy = Math.min(0, other.vy);
            p.grounded = true;
            p.standingOnPlayer = true;
          } else if (p.gravityDir === -1 && prevTop >= other.y + other.h - 14 && p.vy <= other.vy + 40) {
            p.y = other.y + other.h;
            p.vy = Math.max(0, other.vy);
            p.grounded = true;
            p.standingOnPlayer = true;
          }
        }

        // Respect tether rope if active
        if (def.ropeLength && def.ropeLength > 0) {
          const neighbors = [this.players[i - 1], this.players[i + 1]];
          for (const nb of neighbors) {
            if (!nb || !nb.alive) continue;
            const dx = p.x + p.w * 0.5 - (nb.x + nb.w * 0.5);
            const dy = p.y + p.h * 0.5 - (nb.y + nb.h * 0.5);
            const dist = Math.hypot(dx, dy);
            if (dist > def.ropeLength && dist > 0.001) {
              const scale = def.ropeLength / dist;
              p.x = nb.x + nb.w * 0.5 + dx * scale - p.w * 0.5;
              p.y = nb.y + nb.h * 0.5 + dy * scale - p.h * 0.5;
              this.resolveHorizontalWorld(p);
              this.resolveVerticalWorld(p, p.grounded, true);
            }
          }
        }
      }

      // Compute head-stacking flag so squished (> <) eyes animate cleanly on teammates
      for (let i = 0; i < n; i++) {
        this.players[i].hasPlayerOnHead = false;
      }
      for (let i = 0; i < n; i++) {
        const a = this.players[i];
        if (!a.alive) continue;
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          const b = this.players[j];
          if (!b.alive || a.gravityDir !== b.gravityDir) continue;
          const horizOverlap = a.x + a.w > b.x + 2 && a.x < b.x + b.w - 2;
          const onTop =
            a.gravityDir === 1
              ? Math.abs(a.y + a.h - b.y) <= 4.5
              : Math.abs(a.y - (b.y + b.h)) <= 4.5;
          if (horizOverlap && onTop) {
            b.hasPlayerOnHead = true;
            break;
          }
        }
      }

      // Compute read-only rope tension for rendering
      if (def.ropeLength && def.ropeLength > 0 && n >= 2) {
        let maxTension = 0;
        for (let i = 0; i < n - 1; i++) {
          const p0 = this.players[i];
          const p1 = this.players[i + 1];
          if (!p0.alive || !p1.alive) continue;
          const dist = Math.hypot(
            p1.x + p1.w * 0.5 - (p0.x + p0.w * 0.5),
            p1.y + p1.h * 0.5 - (p0.y + p0.h * 0.5),
          );
          maxTension = Math.max(maxTension, Math.min(1, dist / def.ropeLength));
        }
        this.ropeTension = maxTension;
      } else {
        this.ropeTension = 0;
      }

      // Crumble platforms being stood on
      for (let j = 0; j < this.platforms.length; j++) {
        const plat = this.platforms[j];
        if (plat.kind !== 'crumble' || plat.triggered || plat.fallen) continue;
        for (let i = 0; i < n; i++) {
          const p = this.players[i];
          if (!p.alive || !this.isPlatformSolidFor(plat, p.id)) continue;
          const horiz = p.x + p.w > plat.x + 2 && p.x < plat.x + plat.w - 2;
          const onSurf =
            p.gravityDir === 1
              ? Math.abs(p.y + p.h - plat.y) <= 4.0 && p.grounded
              : Math.abs(p.y - (plat.y + plat.h)) <= 4.0 && p.grounded;
          if (horiz && onSurf) {
            plat.triggered = true;
            plat.timer = plat.triggerDelay ?? 0.25;
          }
        }
      }

      this.updateGravityOrbs(dt);
      this.updateSpikes(dt);
      this.updateKeyAndDoor(dt);
      this.checkHazards();
      return;
    }

    // 2. Process horizontal inputs & coyote/jump timers for all N players
    const inputs: number[] = new Array(n).fill(0);
    const invertMult = def.invertControlsOnKey && this.key.collected ? -1 : 1;
    for (let i = 0; i < n; i++) {
      inputs[i] = this.getHorizontalInput(i) * invertMult;
    }

    for (let i = 0; i < n; i++) {
      const p = this.players[i];
      if (!p.alive) continue;
      const moveDir = inputs[i];

      if (moveDir !== 0) {
        p.facing = moveDir > 0 ? 1 : -1;
      }

      const targetVx = moveDir * MOVE_SPEED;
      const accel = p.grounded
        ? p.onIce
          ? moveDir !== 0
            ? ACCEL_ICE
            : DECEL_ICE
          : moveDir !== 0
            ? ACCEL_GROUND
            : DECEL_GROUND
        : moveDir !== 0
          ? ACCEL_AIR
          : DECEL_AIR;

      p.vx = moveTowards(p.vx, targetVx, accel * dt);

      if (this.currentWind !== 0) {
        const windMult = p.grounded ? (p.onIce ? 0.85 : 0.25) : 1.0;
        p.vx = Math.max(-340, Math.min(340, p.vx + this.currentWind * windMult * dt));
      }

      if (p.grounded) {
        p.coyoteTimer = COYOTE_TIME;
      } else {
        p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
      }

      if (p.jumpBufferTimer > 0) {
        p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
        if (p.coyoteTimer > 0) {
          p.vy = JUMP_VEL * p.gravityDir;
          p.grounded = false;
          p.onIce = false;
          p.standingOnPlayer = false;
          p.coyoteTimer = 0;
          p.jumpBufferTimer = 0;
          p.scaleX = 0.78;
          p.scaleY = 1.24;
          this.emitFx({ type: 'sfx', sound: 'jump', playerId: p.id });
          this.emitFx({
            type: 'fx',
            fx: 'dust',
            x: p.x + p.w * 0.5,
            y: p.gravityDir === 1 ? p.y + p.h : p.y,
            count: 5,
          });
        }
      }
    }

    // 3. Apply exact moving-platform displacement carry (pre-move -> post-move) before horizontal step
    const platCarryX: number[] = new Array(n).fill(0);
    const platCarryY: number[] = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      const p = this.players[i];
      if (!p.alive) continue;
      const pj = prePlatIdx[i];
      if (pj !== -1) {
        const plat = this.platforms[pj];
        const prev = prePlatPos.get(pj);
        if (plat && prev && this.isPlatformSolidFor(plat, p.id)) {
          const dx = plat.x - prev.x;
          const dy = plat.y - prev.y;
          platCarryX[i] = dx;
          platCarryY[i] = dy;
          p.x += dx;
          p.y += dy;
        }
      }
    }

    // Carry stacked players both horizontally & vertically (including any moving platform beneath the base!)
    for (let i = 0; i < n; i++) {
      let base = carrierOf[i];
      let hops = 0;
      while (base !== -1 && hops < n) {
        this.players[i].x += this.players[base].vx * dt + platCarryX[base];
        this.players[i].y += platCarryY[base];
        base = carrierOf[base];
        hops++;
      }
    }

    // Resolve any rising platform scooping a player vertically & clamp vertical carry against ceilings
    // before horizontal wall checks run
    for (let i = 0; i < n; i++) {
      const p = this.players[i];
      if (!p.alive) continue;
      const carryDy = platCarryY[i] !== 0 ? platCarryY[i] : carrierOf[i] !== -1 ? platCarryY[carrierOf[i]] : 0;
      if (carryDy !== 0) {
        for (let j = 0; j < this.platforms.length; j++) {
          if (j === prePlatIdx[i]) continue;
          const wall = this.platforms[j];
          if (!this.isPlatformSolidFor(wall, p.id) || !rectsOverlap(p, wall)) continue;
          if (carryDy < 0) {
            p.y = wall.y + wall.h;
          } else {
            p.y = wall.y - p.h;
          }
        }
      }
      for (const [j, prev] of prePlatPos.entries()) {
        const plat = this.platforms[j];
        if (!plat || !this.isPlatformSolidFor(plat, p.id)) continue;
        const dy = plat.y - prev.y;
        if (dy === 0 || !rectsOverlap(p, plat)) continue;
        const overlapTop = p.y + p.h - plat.y;
        const overlapBottom = plat.y + plat.h - p.y;
        if (dy < 0 && overlapTop <= 14 && overlapTop <= overlapBottom) {
          p.y = plat.y - p.h;
          if (p.gravityDir === 1 && p.vy > 0) p.vy = 0;
        } else if (dy > 0 && overlapBottom <= 14 && overlapBottom < overlapTop) {
          p.y = plat.y + plat.h;
          if (p.gravityDir === -1 && p.vy < 0) p.vy = 0;
        }
      }
    }

    // 4. Horizontal movement + world collision
    for (let i = 0; i < n; i++) {
      const p = this.players[i];
      if (!p.alive) continue;
      p.x += p.vx * dt;
      this.resolveHorizontalWorld(p);
    }

    // 5. Horizontal Player-to-Player Solid Collision & Gentle Pushing (N-player!)
    this.resolveHorizontalPlayerCollision();

    // 6. Vertical movement + world collision
    const prevBottom: number[] = this.players.map((p) => p.y + p.h);
    const prevTop: number[] = this.players.map((p) => p.y);
    const wasGrounded: boolean[] = this.players.map((p) => p.grounded);

    for (let i = 0; i < n; i++) {
      const p = this.players[i];
      if (!p.alive) continue;
      p.vy = Math.max(
        -MAX_FALL_SPEED,
        Math.min(MAX_FALL_SPEED, p.vy + GRAVITY * p.gravityDir * dt),
      );
      p.y += p.vy * dt;
      p.grounded = false;
      p.onIce = false;
      p.standingOnPlayer = false;
      p.hasPlayerOnHead = false;
      this.resolveVerticalWorld(p, wasGrounded[i]);
    }

    // 7. Vertical Player-to-Player Solid Collision (Head-Standing / Multi-Player Totem!)
    this.resolveVerticalPlayerCollision(prevBottom, prevTop, wasGrounded);

    // 7.5 Chapter 2+: Elastic Co-op Tether Rope Chain (P1-P2-...-PN)
    if (def.ropeLength && def.ropeLength > 0 && n >= 2) {
      this.applyTetherRope(def.ropeLength);
    } else {
      this.ropeTension = 0;
    }

    // 8. Check crumble platforms being stood on
    for (let j = 0; j < this.platforms.length; j++) {
      const plat = this.platforms[j];
      if (plat.kind !== 'crumble' || plat.triggered || plat.fallen) continue;
      for (let i = 0; i < n; i++) {
        const p = this.players[i];
        if (!p.alive || !this.isPlatformSolidFor(plat, p.id)) continue;
        const horiz = p.x + p.w > plat.x + 2 && p.x < plat.x + plat.w - 2;
        const onSurf =
          p.gravityDir === 1
            ? Math.abs(p.y + p.h - plat.y) <= 2.5 && p.grounded
            : Math.abs(p.y - (plat.y + plat.h)) <= 2.5 && p.grounded;
        if (horiz && onSurf) {
          plat.triggered = true;
          plat.timer = plat.triggerDelay ?? 0.25;
        }
      }
    }

    // 8.5 Chapter 4+: Gravity Flip Orbs
    this.updateGravityOrbs(dt);

    // 9. Update Spikes & Troll Triggers
    this.updateSpikes(dt);

    // 10. Update Key & Door
    this.updateKeyAndDoor(dt);

    // 11. Cosmetics
    for (let i = 0; i < n; i++) {
      this.updatePlayerCosmetics(this.players[i], dt);
    }

    // 12. Check Hazards (Spikes & Abyss)
    this.checkHazards();
  }

  private applyTetherRope(ropeLength: number): void {
    const n = this.players.length;
    if (n < 2) {
      this.ropeTension = 0;
      return;
    }

    let maxTension = 0;
    const iterations = n > 2 ? 3 : 1;

    for (let iter = 0; iter < iterations; iter++) {
      for (let i = 0; i < n - 1; i++) {
        const p0 = this.players[i];
        const p1 = this.players[i + 1];
        if (!p0.alive || !p1.alive) continue;

        const c0x = p0.x + p0.w * 0.5;
        const c0y = p0.y + p0.h * 0.5;
        const c1x = p1.x + p1.w * 0.5;
        const c1y = p1.y + p1.h * 0.5;

        const dx = c1x - c0x;
        const dy = c1y - c0y;
        const dist = Math.hypot(dx, dy);

        const tension = Math.min(1, dist / ropeLength);
        if (tension > maxTension) maxTension = tension;

        if (dist <= ropeLength || dist < 0.001) continue;

        const excess = dist - ropeLength;
        const nx = dx / dist;
        const ny = dy / dist;

        let w0 = 0.5;
        let w1 = 0.5;
        if (p0.grounded && !p1.grounded) {
          w0 = 0.14;
          w1 = 0.86;
        } else if (p1.grounded && !p0.grounded) {
          w0 = 0.86;
          w1 = 0.14;
        }

        p0.x += nx * excess * w0;
        p0.y += ny * excess * w0;
        p1.x -= nx * excess * w1;
        p1.y -= ny * excess * w1;

        const relVx = p1.vx - p0.vx;
        const relVy = p1.vy - p0.vy;
        const relDot = relVx * nx + relVy * ny;
        if (relDot > 0) {
          p0.vx += nx * relDot * w0;
          p0.vy += ny * relDot * w0;
          p1.vx -= nx * relDot * w1;
          p1.vy -= ny * relDot * w1;
        }

        this.resolveHorizontalWorld(p0);
        this.resolveVerticalWorld(p0, p0.grounded);
        this.resolveHorizontalWorld(p1);
        this.resolveVerticalWorld(p1, p1.grounded);
      }
    }

    this.ropeTension = maxTension;
  }

  private updateGravityOrbs(dt: number): void {
    const n = this.players.length;
    for (let i = 0; i < this.gravityOrbs.length; i++) {
      const orb = this.gravityOrbs[i];
      for (let k = 0; k < orb.cooldowns.length; k++) {
        orb.cooldowns[k] = Math.max(0, orb.cooldowns[k] - dt);
      }
      if (orb.pulseAnim > 0) {
        orb.pulseAnim = Math.max(0, orb.pulseAnim - dt * 3.5);
      }

      for (let pIdx = 0; pIdx < n; pIdx++) {
        const p = this.players[pIdx];
        if (!p.alive || (orb.cooldowns[pIdx] ?? 0) > 0) continue;
        const pcx = p.x + p.w * 0.5;
        const pcy = p.y + p.h * 0.5;
        const dist = Math.hypot(pcx - orb.x, pcy - orb.y);
        if (dist < orb.r + p.w * 0.45) {
          if (orb.mode === 'both') {
            for (let k = 0; k < n; k++) {
              const target = this.players[k];
              target.gravityDir = target.gravityDir === 1 ? -1 : 1;
              target.vy = 140 * target.gravityDir;
              target.grounded = false;
              target.scaleX = 0.8;
              target.scaleY = 1.22;
              orb.cooldowns[k] = 0.65;
            }
            this.bumpAllPosEpochs();
            this.emitFx({ type: 'sfx', sound: 'gravity', dir: this.players[pIdx].gravityDir });
          } else {
            // In Client-Authoritative server mode, each client handles 'self' orbs instantaneously
            if (this.headless && this.clientAuthoritative) {
              orb.cooldowns[pIdx] = 0.6;
              orb.pulseAnim = 1;
              this.emitFx({ type: 'fx', fx: 'swap_burst', x: orb.x, y: orb.y, color: '#9C36B5' });
              continue;
            }
            p.gravityDir = p.gravityDir === 1 ? -1 : 1;
            p.vy = 140 * p.gravityDir;
            p.grounded = false;
            p.scaleX = 0.8;
            p.scaleY = 1.22;
            orb.cooldowns[pIdx] = 0.6;
            this.emitFx({ type: 'sfx', sound: 'gravity', dir: p.gravityDir });
          }
          orb.pulseAnim = 1;
          this.emitFx({ type: 'fx', fx: 'swap_burst', x: orb.x, y: orb.y, color: '#9C36B5' });
        }
      }
    }
  }

  private isPlatformSolidFor(plat: PlatformState, playerId: number): boolean {
    // Even slots (P1, P3, ...) match Red (0), odd slots (P2, P4, ...) match Blue (1)
    if (plat.ownerId !== undefined && playerId % 2 !== plat.ownerId) return false;
    if (plat.kind === 'bridge') return plat.active;
    if (plat.kind === 'crumble') return !plat.fallen;
    if (plat.kind === 'gate') return plat.openProgress < 0.92;
    if (plat.kind === 'slider') return plat.y < WORLD_H;
    return true;
  }

  private updatePlatformsAndButtons(dt: number): void {
    const n = this.players.length;

    // Buttons
    for (let i = 0; i < this.buttons.length; i++) {
      const btn = this.buttons[i];
      if (!btn.revealed && btn.revealAfterPlatformId) {
        const triggerPlat = this.platforms.find((pl) => pl.id === btn.revealAfterPlatformId);
        if (triggerPlat && (triggerPlat.slideState === 'sliding' || triggerPlat.slideState === 'done')) {
          btn.revealed = true;
        }
      }
      if (!btn.revealed) {
        btn.pressed = false;
        btn.pressAnim = 0;
        continue;
      }

      const wasPressed = btn.pressed || btn.latched;
      let nowPressed = false;

      const btnZone: Rect = {
        x: btn.x - 2,
        y: btn.y - 4,
        w: btn.w + 4,
        h: btn.h + 8,
      };

      for (let pIdx = 0; pIdx < n; pIdx++) {
        const p = this.players[pIdx];
        if (!p.alive) continue;
        if (btn.ownerId !== undefined && p.id % 2 !== btn.ownerId) continue;
        if (rectsOverlap(p, btnZone)) {
          nowPressed = true;
          break;
        }
      }

      btn.pressed = nowPressed;
      if (nowPressed && btn.latch) {
        btn.latched = true;
      }

      const isActive = btn.pressed || btn.latched;
      if (isActive !== wasPressed) {
        this.emitFx({ type: 'sfx', sound: 'button', pressed: isActive });
      }

      const targetAnim = isActive ? 1 : 0;
      btn.pressAnim = moveTowards(btn.pressAnim, targetAnim, dt * 12);
    }

    // Platforms
    for (let i = 0; i < this.platforms.length; i++) {
      const plat = this.platforms[i];
      plat.vx = 0;
      plat.vy = 0;
      if (plat.bounceAnim > 0) {
        plat.bounceAnim = Math.max(0, plat.bounceAnim - dt * 5.5);
      }

      if (!plat.revealed && plat.revealAfterPlatformId) {
        const triggerPlat = this.platforms.find((pl) => pl.id === plat.revealAfterPlatformId);
        if (triggerPlat && (triggerPlat.slideState === 'sliding' || triggerPlat.slideState === 'done')) {
          plat.revealed = true;
        }
      }

      if (plat.kind === 'bridge') {
        if (!plat.revealed) {
          plat.active = false;
          plat.revealProgress = 0;
          continue;
        }
        const anyBtnActive = (plat.controlledByButtons ?? []).some((btnId) => {
          const b = this.buttons.find((item) => item.id === btnId);
          return b ? b.revealed && (b.pressed || b.latched) : false;
        });

        if (anyBtnActive) {
          plat.active = true;
          plat.graceTimer = plat.graceDuration ?? 0.08;
          plat.revealProgress = Math.min(1, plat.revealProgress + dt * 11);
        } else {
          if (plat.graceTimer > 0) {
            plat.graceTimer = Math.max(0, plat.graceTimer - dt);
          } else {
            plat.active = false;
            plat.revealProgress = Math.max(0, plat.revealProgress - dt * 12);
          }
        }
      } else if (plat.kind === 'gate') {
        const anyBtnActive = (plat.controlledByButtons ?? []).some((btnId) => {
          const b = this.buttons.find((item) => item.id === btnId);
          return b ? b.pressed || b.latched : false;
        });
        const target = anyBtnActive ? 1 : 0;
        const prevY = plat.y;
        plat.openProgress = moveTowards(plat.openProgress, target, dt * 3.2);
        const safeDt = Math.max(dt, 0.0001);
        plat.y = plat.originY + (plat.retractDy ?? 140) * plat.openProgress;
        plat.vy = (plat.y - prevY) / safeDt;
      } else if (plat.kind === 'crumble') {
        if (plat.triggered && !plat.fallen) {
          plat.timer -= dt;
          if (plat.timer <= 0) {
            plat.fallen = true;
            this.emitFx({ type: 'sfx', sound: 'spike_pop' });
            this.triggerShake(3, 0.12);
            this.emitFx({ type: 'fx', fx: 'crumble', x: plat.x, y: plat.y, w: plat.w, h: plat.h });
          }
        }
      } else if (plat.kind === 'slider') {
        if (plat.slideState === 'idle') {
          let shouldTrigger = false;
          if (plat.triggerMode === 'key' && this.key.collected) {
            shouldTrigger = true;
          } else if (plat.triggerMode === 'proximity' && plat.triggerX !== undefined) {
            const rad = plat.triggerRadius ?? 50;
            for (const p of this.players) {
              if (!p.alive) continue;
              const cx = p.x + p.w * 0.5;
              if (Math.abs(cx - plat.triggerX) < rad && p.y + p.h <= plat.y + 30) {
                shouldTrigger = true;
                break;
              }
            }
          }
          if (shouldTrigger) {
            plat.slideState = 'sliding';
            this.emitFx({ type: 'sfx', sound: 'spike_pop' });
          }
        } else if (plat.slideState === 'sliding') {
          const targetX = plat.originX + (plat.targetDx ?? 0);
          const targetY = plat.originY + (plat.targetDy ?? 0);
          const speed = plat.slideSpeed ?? 320;
          const prevX = plat.x;
          const prevY = plat.y;
          const safeDt = Math.max(dt, 0.0001);
          plat.x = moveTowards(plat.x, targetX, speed * dt);
          plat.y = moveTowards(plat.y, targetY, speed * dt);
          plat.vx = (plat.x - prevX) / safeDt;
          plat.vy = (plat.y - prevY) / safeDt;
          if (Math.abs(plat.x - targetX) < 0.5 && Math.abs(plat.y - targetY) < 0.5) {
            plat.x = targetX;
            plat.y = targetY;
            plat.slideState = 'done';
          }
        }
      } else if (plat.kind === 'mover') {
        const period = plat.period ?? 4;
        const phase = plat.phase ?? 0;
        const t = 0.5 - 0.5 * Math.cos(((this.levelTime + phase) / period) * Math.PI * 2);
        const prevX = plat.x;
        const prevY = plat.y;
        const safeDt = Math.max(dt, 0.0001);
        plat.x = plat.originX + (plat.moveDx ?? 0) * t;
        plat.y = plat.originY + (plat.moveDy ?? 0) * t;
        plat.vx = (plat.x - prevX) / safeDt;
        plat.vy = (plat.y - prevY) / safeDt;
      }
    }
  }

  private resolveHorizontalWorld(p: PlayerState): boolean {
    let hitWall = false;
    for (let j = 0; j < this.platforms.length; j++) {
      const plat = this.platforms[j];
      if (!this.isPlatformSolidFor(plat, p.id)) continue;
      if (!rectsOverlap(p, plat)) continue;

      const overlapLeft = p.x + p.w - plat.x;
      const overlapRight = plat.x + plat.w - p.x;
      if (overlapLeft < overlapRight) {
        p.x = plat.x - p.w;
        if (p.vx > 0) p.vx = 0;
      } else {
        p.x = plat.x + plat.w;
        if (p.vx < 0) p.vx = 0;
      }
      hitWall = true;
    }
    return hitWall;
  }

  private resolveHorizontalPlayerCollision(): void {
    const n = this.players.length;
    if (n < 2) return;

    const passes = n > 2 ? 2 : 1;
    for (let pass = 0; pass < passes; pass++) {
      for (let i = 0; i < n; i++) {
        const p0 = this.players[i];
        if (!p0.alive) continue;
        for (let j = i + 1; j < n; j++) {
          const p1 = this.players[j];
          if (!p1.alive) continue;

          const vertOverlap = Math.min(p0.y + p0.h, p1.y + p1.h) - Math.max(p0.y, p1.y);
          if (vertOverlap <= 11) continue;
          if (!rectsOverlap(p0, p1)) continue;

          const leftP = p0.x + p0.w * 0.5 <= p1.x + p1.w * 0.5 ? p0 : p1;
          const rightP = leftP === p0 ? p1 : p0;
          const overlapX = leftP.x + leftP.w - rightP.x;
          if (overlapX <= 0) continue;

          if (leftP.vx > 15 && rightP.vx <= 10) {
            rightP.x += overlapX * 0.65;
            leftP.x -= overlapX * 0.35;
            rightP.vx = Math.max(rightP.vx, leftP.vx * 0.58);
            leftP.vx *= 0.78;
          } else if (rightP.vx < -15 && leftP.vx >= -10) {
            leftP.x -= overlapX * 0.65;
            rightP.x += overlapX * 0.35;
            leftP.vx = Math.min(leftP.vx, rightP.vx * 0.58);
            rightP.vx *= 0.78;
          } else {
            leftP.x -= overlapX * 0.5;
            rightP.x += overlapX * 0.5;
            if (leftP.vx > 0 && rightP.vx < 0) {
              leftP.vx *= 0.3;
              rightP.vx *= 0.3;
            }
          }

          const leftHit = this.resolveHorizontalWorld(leftP);
          const rightHit = this.resolveHorizontalWorld(rightP);

          if (rectsOverlap(leftP, rightP)) {
            const remOverlap = leftP.x + leftP.w - rightP.x;
            if (leftHit && !rightHit) {
              rightP.x += remOverlap;
              this.resolveHorizontalWorld(rightP);
            } else if (rightHit && !leftHit) {
              leftP.x -= remOverlap;
              this.resolveHorizontalWorld(leftP);
            } else {
              leftP.x -= remOverlap * 0.5;
              rightP.x += remOverlap * 0.5;
            }
          }
        }
      }
    }
  }

  private resolveVerticalWorld(
    p: PlayerState,
    wasGrounded: boolean,
    silent = false,
  ): 'bounce' | 'land' | null {
    let triggeredEvent: 'bounce' | 'land' | null = null;
    for (let j = 0; j < this.platforms.length; j++) {
      const plat = this.platforms[j];
      if (!this.isPlatformSolidFor(plat, p.id)) continue;
      if (!rectsOverlap(p, plat)) continue;

      const overlapTop = p.y + p.h - plat.y;
      const overlapBottom = plat.y + plat.h - p.y;

      if (p.gravityDir === 1) {
        if (overlapTop < overlapBottom && p.vy >= -20) {
          const impactVy = p.vy;
          p.y = plat.y - p.h;
          if (plat.kind === 'bounce') {
            p.vy = -(plat.bounceVel ?? 690);
            p.grounded = false;
            if (!silent) {
              p.scaleX = 0.72;
              p.scaleY = 1.32;
              plat.bounceAnim = 1;
              this.emitFx({ type: 'sfx', sound: 'bounce' });
              this.emitFx({ type: 'fx', fx: 'dust', x: p.x + p.w * 0.5, y: plat.y, count: 7 });
              triggeredEvent = 'bounce';
            }
          } else {
            p.vy = 0;
            p.grounded = true;
            if (plat.kind === 'ice') p.onIce = true;
            if (!silent && !wasGrounded && impactVy > 220) {
              p.scaleX = 1.22;
              p.scaleY = 0.78;
              this.emitFx({ type: 'sfx', sound: 'land' });
              this.emitFx({ type: 'fx', fx: 'dust', x: p.x + p.w * 0.5, y: p.y + p.h, count: 4 });
              if (!triggeredEvent) triggeredEvent = 'land';
            }
          }
        } else if (overlapBottom <= overlapTop && p.vy < 0) {
          p.y = plat.y + plat.h;
          p.vy = 0;
        }
      } else {
        if (overlapBottom <= overlapTop && p.vy <= 20) {
          const impactVy = Math.abs(p.vy);
          p.y = plat.y + plat.h;
          if (plat.kind === 'bounce') {
            p.vy = plat.bounceVel ?? 690;
            p.grounded = false;
            if (!silent) {
              p.scaleX = 0.72;
              p.scaleY = 1.32;
              plat.bounceAnim = 1;
              this.emitFx({ type: 'sfx', sound: 'bounce' });
              this.emitFx({ type: 'fx', fx: 'dust', x: p.x + p.w * 0.5, y: plat.y + plat.h, count: 7 });
              triggeredEvent = 'bounce';
            }
          } else {
            p.vy = 0;
            p.grounded = true;
            if (plat.kind === 'ice') p.onIce = true;
            if (!silent && !wasGrounded && impactVy > 220) {
              p.scaleX = 1.22;
              p.scaleY = 0.78;
              this.emitFx({ type: 'sfx', sound: 'land' });
              this.emitFx({ type: 'fx', fx: 'dust', x: p.x + p.w * 0.5, y: p.y, count: 4 });
              if (!triggeredEvent) triggeredEvent = 'land';
            }
          }
        } else if (overlapTop < overlapBottom && p.vy > 0) {
          p.y = plat.y - p.h;
          p.vy = 0;
        }
      }
    }
    return triggeredEvent;
  }

  private resolveVerticalPlayerCollision(
    prevBottom: number[],
    prevTop: number[],
    wasGrounded: boolean[],
  ): void {
    const n = this.players.length;
    if (n < 2) return;

    // 2 passes ensure tall multi-player stacks (up to 10 high!) settle cleanly without clipping
    const passes = n > 2 ? 2 : 1;
    for (let pass = 0; pass < passes; pass++) {
      for (let i = 0; i < n; i++) {
        const p0 = this.players[i];
        if (!p0.alive) continue;
        for (let j = i + 1; j < n; j++) {
          const p1 = this.players[j];
          if (!p1.alive) continue;

          const horizOverlap = Math.min(p0.x + p0.w, p1.x + p1.w) - Math.max(p0.x, p1.x);
          if (horizOverlap <= 2.5) continue;
          if (!rectsOverlap(p0, p1)) continue;

          let upperIdx: number;
          if (prevBottom[i] <= prevTop[j] + 8) {
            upperIdx = i;
          } else if (prevBottom[j] <= prevTop[i] + 8) {
            upperIdx = j;
          } else {
            upperIdx = p0.y <= p1.y ? i : j;
          }

          const lowerIdx = upperIdx === i ? j : i;
          const upperP = this.players[upperIdx];
          const lowerP = this.players[lowerIdx];

          if (upperP.gravityDir === -1 && lowerP.gravityDir === -1) {
            if (lowerP.vy <= upperP.vy + 35) {
              const impactVy = Math.abs(lowerP.vy - upperP.vy);
              lowerP.y = upperP.y + upperP.h;
              lowerP.vy = Math.max(lowerP.vy, upperP.vy);
              lowerP.grounded = true;
              lowerP.standingOnPlayer = true;
              upperP.hasPlayerOnHead = true;
              if (pass === 0 && !wasGrounded[lowerIdx] && impactVy > 180) {
                lowerP.scaleX = 1.2;
                lowerP.scaleY = 0.8;
                upperP.scaleX = 1.18;
                upperP.scaleY = 0.84;
                this.emitFx({ type: 'sfx', sound: 'land' });
              }
              this.resolveVerticalWorld(lowerP, true);
            }
            continue;
          }

          if (upperP.vy >= lowerP.vy - 35) {
            const impactVy = upperP.vy - lowerP.vy;
            upperP.y = lowerP.y - upperP.h;
            upperP.vy = Math.min(upperP.vy, lowerP.vy);
            upperP.grounded = true;
            upperP.standingOnPlayer = true;
            lowerP.hasPlayerOnHead = true;

            if (pass === 0 && !wasGrounded[upperIdx] && impactVy > 180) {
              upperP.scaleX = 1.2;
              upperP.scaleY = 0.8;
              lowerP.scaleX = 1.18;
              lowerP.scaleY = 0.84;
              this.emitFx({ type: 'sfx', sound: 'land' });
              this.emitFx({
                type: 'fx',
                fx: 'dust',
                x: upperP.x + upperP.w * 0.5,
                y: upperP.y + upperP.h,
                count: 3,
              });
            }

            this.resolveVerticalWorld(upperP, true);
          } else if (lowerP.vy < 0) {
            upperP.y = lowerP.y - upperP.h;
            upperP.vy = Math.min(upperP.vy, lowerP.vy);
            this.resolveVerticalWorld(upperP, true);
            if (rectsOverlap(upperP, lowerP)) {
              lowerP.y = upperP.y + upperP.h;
              lowerP.vy = 0;
            }
          }
        }
      }
    }
  }

  private updateSpikes(dt: number): void {
    for (let i = 0; i < this.spikes.length; i++) {
      const s = this.spikes[i];

      if (s.state === 'hidden') {
        if (s.mode === 'bridge_mid_troll' && s.watchBridgeId) {
          const bridge = this.platforms.find((pl) => pl.id === s.watchBridgeId);
          if (bridge && bridge.active) {
            const thresholdX = bridge.x + bridge.w * (s.triggerRatio ?? 0.5);
            for (const p of this.players) {
              if (!p.alive) continue;
              const cx = p.x + p.w * 0.5;
              const nearBridgeY = p.y + p.h <= bridge.y + 24 && p.y + p.h >= bridge.y - 115;
              if (cx >= thresholdX && cx <= bridge.x + bridge.w && nearBridgeY) {
                s.state = 'active';
                s.extendProgress = 0.45;
                if (!s.soundPlayed) {
                  s.soundPlayed = true;
                  this.emitFx({ type: 'sfx', sound: 'spike_pop' });
                  this.triggerShake(4, 0.14);
                }
                break;
              }
            }
          }
        } else if (s.mode === 'proximity_troll' && s.triggerZone) {
          for (const p of this.players) {
            if (!p.alive) continue;
            if (rectsOverlap(p, s.triggerZone)) {
              s.state = 'active';
              s.extendProgress = 0.45;
              if (!s.soundPlayed) {
                s.soundPlayed = true;
                this.emitFx({ type: 'sfx', sound: 'spike_pop' });
                this.triggerShake(4, 0.14);
              }
              break;
            }
          }
        } else if (s.mode === 'moving_troll' && s.triggerZone) {
          for (const p of this.players) {
            if (!p.alive) continue;
            if (rectsOverlap(p, s.triggerZone)) {
              s.state = 'active';
              s.extendProgress = 0.5;
              s.moveState = 'sliding';
              if (!s.soundPlayed) {
                s.soundPlayed = true;
                this.emitFx({ type: 'sfx', sound: 'spike_pop' });
              }
              break;
            }
          }
        } else if (s.mode === 'falling_troll' && s.triggerZone) {
          for (const p of this.players) {
            if (!p.alive) continue;
            if (rectsOverlap(p, s.triggerZone)) {
              s.state = 'active';
              s.extendProgress = 1;
              s.moveState = 'sliding';
              s.vy = s.fallSpeed ?? 560;
              if (!s.soundPlayed) {
                s.soundPlayed = true;
                this.emitFx({ type: 'sfx', sound: 'spike_pop' });
              }
              break;
            }
          }
        }
      } else if (s.state === 'active') {
        s.extendProgress = Math.min(1, s.extendProgress + dt * 18);

        if (s.mode === 'moving_troll' && s.slideDx && s.moveState === 'sliding') {
          const targetX = s.originX + s.slideDx;
          s.x = moveTowards(s.x, targetX, (s.slideSpeed ?? 400) * dt);
          if (Math.abs(s.x - targetX) < 0.5) {
            s.x = targetX;
            s.moveState = 'done';
          }
        }

        if (s.mode === 'falling_troll' && s.moveState === 'sliding') {
          s.vy = Math.min(920, s.vy + 1400 * dt);
          s.y += s.vy * dt;
          if (s.y > WORLD_H + 50) {
            s.moveState = 'done';
          }
        }
      }
    }
  }

  private updateKeyAndDoor(dt: number): void {
    this.key.bobPhase += dt * 4.2;

    if (!this.key.collected) {
      if (this.key.trollMoveTo && this.key.trollState === 'idle') {
        const rad = this.key.trollMoveTo.triggerRadius ?? 54;
        for (const p of this.players) {
          if (!p.alive) continue;
          const dist = Math.hypot(p.x + p.w * 0.5 - this.key.x, p.y + p.h * 0.5 - this.key.y);
          if (dist < rad) {
            this.key.trollState = 'moving';
            this.emitFx({ type: 'sfx', sound: 'door_slide' });
            this.emitFx({ type: 'fx', fx: 'key', x: this.key.x, y: this.key.y });
            break;
          }
        }
      }

      if (this.key.trollState === 'moving' && this.key.trollMoveTo) {
        const dx = this.key.trollMoveTo.x - this.key.x;
        const dy = this.key.trollMoveTo.y - this.key.y;
        const dist = Math.hypot(dx, dy);
        const step = 460 * dt;
        if (dist <= step) {
          this.key.x = this.key.trollMoveTo.x;
          this.key.y = this.key.trollMoveTo.y;
          this.key.trollState = 'done';
        } else {
          this.key.x += (dx / dist) * step;
          this.key.y += (dy / dist) * step;
        }
      } else {
        const keyRect: Rect = { x: this.key.x - 16, y: this.key.y - 16, w: 32, h: 32 };
        for (let i = 0; i < this.players.length; i++) {
          const p = this.players[i];
          if (p.alive && rectsOverlap(p, keyRect)) {
            this.key.collected = true;
            this.key.carrierId = p.id;
            this.emitFx({ type: 'sfx', sound: 'key' });
            this.emitFx({ type: 'fx', fx: 'key', x: this.key.x, y: this.key.y });
            if (this.getCurrentLevelDef().invertControlsOnKey) {
              this.emitFx({ type: 'sfx', sound: 'curse' });
              this.flashColor = '124, 58, 237';
              this.flashAlpha = 0.22;
              this.trollBanner = {
                text: 'LỜI NGUYỀN: ĐẢO PHÍM TRÁI ↔ PHẢI!',
                x: WORLD_W * 0.5,
                y: 134,
                timer: 1.8,
                maxTimer: 1.8,
                accent: 'curse',
              };
              this.emitHud(true);
            }
            break;
          }
        }
      }
    } else if (this.key.carrierId !== null) {
      const carrier = this.players[this.key.carrierId] ?? this.players[0];
      if (carrier) {
        const targetX = carrier.x + (carrier.facing === 1 ? -18 : carrier.w + 18);
        const targetY = carrier.y - 4 + Math.sin(this.key.bobPhase) * 4;
        this.key.x += (targetX - this.key.x) * Math.min(1, dt * 10);
        this.key.y += (targetY - this.key.y) * Math.min(1, dt * 10);
      }
    }

    if (this.key.collected) {
      this.door.openAnim = Math.min(1, this.door.openAnim + dt * 4.5);
    }

    if (this.key.collected && this.door.trollSlideDx && this.door.trollState === 'idle') {
      const doorCenter = this.door.x + this.door.w * 0.5;
      for (const p of this.players) {
        if (!p.alive) continue;
        const pCenter = p.x + p.w * 0.5;
        if (Math.abs(pCenter - doorCenter) < 62 && Math.abs(p.y - this.door.y) < 80) {
          this.door.trollState = 'sliding';
          this.emitFx({ type: 'sfx', sound: 'door_slide' });
          break;
        }
      }
    } else if (this.door.trollState === 'sliding') {
      const targetX = this.door.originX + (this.door.trollSlideDx ?? 0);
      this.door.x = moveTowards(this.door.x, targetX, 620 * dt);
      if (Math.abs(this.door.x - targetX) < 0.5) {
        this.door.x = targetX;
        this.door.trollState = 'done';
      }
    }

    // Expand door touch zone slightly when >2 players crowd the exit
    const extraPad = this.players.length > 2 ? 14 : 0;
    const doorTouchZone: Rect = {
      x: this.door.x - 10 - extraPad,
      y: this.door.y - 6 - extraPad,
      w: this.door.w + 20 + extraPad * 2,
      h: this.door.h + 6 + extraPad,
    };

    let touching = 0;
    for (const p of this.players) {
      if (p.alive && rectsOverlap(p, doorTouchZone)) {
        touching++;
      }
    }
    this.door.playersTouching = touching;

    if (
      this.key.collected &&
      this.players.length > 0 &&
      touching === this.players.length &&
      this.door.trollState !== 'warning' &&
      this.door.trollState !== 'sliding' &&
      this.levelClearTimer <= 0
    ) {
      this.triggerLevelClear();
    }
  }

  private checkHazards(): void {
    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i];
      if (!p.alive) continue;

      if (p.y > WORLD_H + 26 || p.y + p.h < -36) {
        this.killPlayer(p, 'pit');
        return;
      }

      for (let j = 0; j < this.spikes.length; j++) {
        const s = this.spikes[j];
        if (s.state !== 'active' || s.extendProgress < 0.35) continue;

        const isFalling = s.mode === 'falling_troll';
        const insetX = isFalling ? 2 : 5;
        const insetY = isFalling ? 2 : 5;
        const spikeHitbox: Rect = {
          x: s.x + insetX,
          y: s.direction === 'up' ? s.y + insetY : s.y,
          w: Math.max(4, s.w - insetX * 2),
          h: Math.max(4, s.h - insetY),
        };

        if (rectsOverlap(p, spikeHitbox)) {
          this.killPlayer(p, 'spike');
          return;
        }
      }
    }
  }

  private killPlayer(victim: PlayerState, cause: 'pit' | 'spike'): void {
    if (this.dying) return;
    victim.alive = false;
    this.dying = true;
    this.awaitingRestartKey = false;
    this.restartTimer = RESTART_LOCKOUT;
    this.held.clear();
    this.hitstopTimer = 0.045;
    this.deaths += 1;
    this.flashColor = '224, 49, 49';
    this.flashAlpha = 0.24;
    this.triggerShake(9, 0.28);
    this.emitFx({ type: 'sfx', sound: 'death' });

    const cx = victim.x + victim.w * 0.5;
    const cy = Math.min(WORLD_H - 18, victim.y + victim.h * 0.5);
    this.emitFx({
      type: 'fx',
      fx: 'death',
      x: cx,
      y: cy,
      color: victim.color,
      darkColor: victim.darkColor,
    });

    const quote = this.pickTrollQuote(cause);
    this.trollBanner = {
      text: this.players.length > 2 ? `${victim.name}: ${quote}` : quote,
      x: Math.max(190, Math.min(WORLD_W - 190, cx)),
      y: Math.max(96, Math.min(340, cy - 48)),
      timer: 1.45,
      maxTimer: 1.45,
    };

    this.emitHud(true);
  }

  private pickTrollQuote(cause: 'pit' | 'spike'): string {
    if (this.levelIndex === 0 && cause === 'pit' && Math.random() < 0.45) {
      const bridgeQuotes = [
        'Tình bạn rạn nứt!',
        'Cứu đồng đội kiểu gì đấy?',
        'Bấm nút giữ cầu cơ mà!!',
        'Ơ kìa, sao bỏ chạy sớm thế?!',
      ];
      return bridgeQuotes[Math.floor(Math.random() * bridgeQuotes.length)];
    }

    let idx = Math.floor(Math.random() * TROLL_QUOTES.length);
    if (idx === this.lastQuoteIndex) {
      idx = (idx + 1) % TROLL_QUOTES.length;
    }
    this.lastQuoteIndex = idx;
    return TROLL_QUOTES[idx];
  }

  private triggerLevelClear(): void {
    this.markLevelCleared(this.levelIndex);
    this.levelClearTimer = 1.05;
    this.levelClearedBanner =
      this.levelIndex + 1 < LEVELS.length ? `Qua Màn ${this.levelIndex + 1}!` : 'Chiến thắng tuyệt đối!';
    this.emitFx({ type: 'sfx', sound: 'clear' });
    this.emitFx({
      type: 'fx',
      fx: 'confetti',
      x: this.door.x + this.door.w * 0.5,
      y: this.door.y + 18,
    });
    this.emitHud(true);
  }

  private updatePlayerCosmetics(p: PlayerState, dt: number): void {
    p.scaleX += (1 - p.scaleX) * Math.min(1, dt * 15);
    p.scaleY += (1 - p.scaleY) * Math.min(1, dt * 15);

    const targetLookX = Math.abs(p.vx) > 20 ? Math.sign(p.vx) : p.facing * 0.7;
    const targetLookY = p.vy < -80 ? -0.55 : p.vy > 180 ? 0.65 : 0;
    p.lookX += (targetLookX - p.lookX) * Math.min(1, dt * 16);
    p.lookY += (targetLookY - p.lookY) * Math.min(1, dt * 16);

    p.worried = p.vy * p.gravityDir > 360;

    if (p.blinkDuration > 0) {
      p.blinkDuration = Math.max(0, p.blinkDuration - dt);
    } else {
      p.blinkTimer -= dt;
      if (p.blinkTimer <= 0) {
        p.blinkDuration = 0.11;
        p.blinkTimer = 2.4 + Math.random() * 2.8;
      }
    }
  }

  private triggerShake(intensity: number, duration: number): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  private acquireParticle(): Particle | null {
    for (let i = 0; i < this.particles.length; i++) {
      if (!this.particles[i].active) return this.particles[i];
    }
    return null;
  }

  private spawnCrumbleShatter(x: number, y: number, w: number, h: number): void {
    const count = 16;
    for (let i = 0; i < count; i++) {
      const pt = this.acquireParticle();
      if (!pt) break;
      pt.active = true;
      pt.x = x + ((i + 0.5) / count) * w + (Math.random() - 0.5) * 6;
      pt.y = y + Math.random() * h;
      pt.vx = (Math.random() - 0.5) * 140;
      pt.vy = -40 - Math.random() * 90;
      pt.size = 6 + Math.random() * 6;
      pt.color = i % 3 === 0 ? '#6B2F2B' : '#433D37';
      pt.outline = true;
      pt.life = 0.45 + Math.random() * 0.25;
      pt.maxLife = pt.life;
      pt.rotation = Math.random() * Math.PI;
      pt.vRot = (Math.random() - 0.5) * 12;
      pt.gravity = 1200;
    }
  }

  private spawnDeathExplosion(x: number, y: number, color: string, darkColor: string): void {
    for (let i = 0; i < 28; i++) {
      const pt = this.acquireParticle();
      if (!pt) break;
      const angle = (Math.PI * 2 * i) / 28 + (Math.random() - 0.5) * 0.4;
      const speed = 130 + Math.random() * 340;
      pt.active = true;
      pt.x = x + (Math.random() - 0.5) * 16;
      pt.y = y + (Math.random() - 0.5) * 16;
      pt.vx = Math.cos(angle) * speed;
      pt.vy = Math.sin(angle) * speed - 120;
      pt.size = 5 + Math.random() * 7;
      pt.color = i % 5 === 0 ? '#1F1D1B' : i % 3 === 0 ? darkColor : color;
      pt.outline = true;
      pt.life = 0.45 + Math.random() * 0.42;
      pt.maxLife = pt.life;
      pt.rotation = Math.random() * Math.PI;
      pt.vRot = (Math.random() - 0.5) * 14;
      pt.gravity = 1050;
    }
  }

  private spawnDust(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const pt = this.acquireParticle();
      if (!pt) break;
      pt.active = true;
      pt.x = x + (Math.random() - 0.5) * 16;
      pt.y = y - 2;
      pt.vx = (Math.random() - 0.5) * 90;
      pt.vy = -25 - Math.random() * 55;
      pt.size = 4 + Math.random() * 3;
      pt.color = '#C6BBAE';
      pt.outline = false;
      pt.life = 0.22 + Math.random() * 0.14;
      pt.maxLife = pt.life;
      pt.rotation = Math.random() * Math.PI;
      pt.vRot = (Math.random() - 0.5) * 6;
      pt.gravity = 160;
    }
  }

  private spawnKeyBurst(x: number, y: number): void {
    const colors = ['#F59F00', '#FFD43B', '#FFF3BF'];
    for (let i = 0; i < 18; i++) {
      const pt = this.acquireParticle();
      if (!pt) break;
      const angle = (Math.PI * 2 * i) / 18;
      const speed = 80 + Math.random() * 170;
      pt.active = true;
      pt.x = x;
      pt.y = y;
      pt.vx = Math.cos(angle) * speed;
      pt.vy = Math.sin(angle) * speed - 40;
      pt.size = 5 + Math.random() * 4;
      pt.color = colors[i % colors.length];
      pt.outline = true;
      pt.life = 0.35 + Math.random() * 0.25;
      pt.maxLife = pt.life;
      pt.rotation = Math.random() * Math.PI;
      pt.vRot = (Math.random() - 0.5) * 10;
      pt.gravity = 420;
    }
  }

  private spawnConfetti(x: number, y: number): void {
    const colors = ['#E5484D', '#2E7CF6', '#F59F00', '#2F9E44', '#1F1D1B'];
    for (let i = 0; i < 36; i++) {
      const pt = this.acquireParticle();
      if (!pt) break;
      const angle = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.9;
      const speed = 170 + Math.random() * 290;
      pt.active = true;
      pt.x = x + (Math.random() - 0.5) * 26;
      pt.y = y;
      pt.vx = Math.cos(angle) * speed;
      pt.vy = Math.sin(angle) * speed - 60;
      pt.size = 5 + Math.random() * 5;
      pt.color = colors[i % colors.length];
      pt.outline = true;
      pt.life = 0.7 + Math.random() * 0.45;
      pt.maxLife = pt.life;
      pt.rotation = Math.random() * Math.PI;
      pt.vRot = (Math.random() - 0.5) * 14;
      pt.gravity = 640;
    }
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        continue;
      }
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.rotation += pt.vRot * dt;
    }
  }

  private spawnSwapBurst(x: number, y: number, color: string): void {
    for (let i = 0; i < 14; i++) {
      const pt = this.acquireParticle();
      if (!pt) break;
      const angle = (Math.PI * 2 * i) / 14;
      const speed = 70 + Math.random() * 140;
      pt.active = true;
      pt.x = x;
      pt.y = y;
      pt.vx = Math.cos(angle) * speed;
      pt.vy = Math.sin(angle) * speed;
      pt.size = 4 + Math.random() * 4;
      pt.color = i % 2 === 0 ? color : '#FAF7F2';
      pt.outline = true;
      pt.life = 0.26 + Math.random() * 0.16;
      pt.maxLife = pt.life;
      pt.rotation = Math.random() * Math.PI;
      pt.vRot = (Math.random() - 0.5) * 12;
      pt.gravity = 180;
    }
  }

  private getMechanicTag(def: LevelDef): string {
    const parts: string[] = [];
    if (def.ropeLength) parts.push('Dây buộc');
    if (def.allowSwap) parts.push('Space: Đổi chỗ');
    if (def.gravityOrbs && def.gravityOrbs.length > 0) parts.push('Đảo trọng lực');
    if (def.platforms.some((p) => p.kind === 'bounce')) parts.push('Đệm bật');
    if (def.platforms.some((p) => p.kind === 'ice')) parts.push('Băng trơn');
    if (def.windForce) parts.push('Gió bão');
    if (def.invertControlsOnKey) parts.push('Đảo phím');
    if (parts.length === 0) return 'Cổ điển Phối hợp';
    return parts.slice(0, 3).join(' · ');
  }

  public getSwapTarget(sourceId: number | null): PlayerState | null {
    const def = this.getCurrentLevelDef();
    if (!def.allowSwap || sourceId === null) return null;
    const src = this.players[sourceId];
    if (!src || !src.alive) return null;

    const srcCx = src.x + src.w * 0.5;
    const srcCy = src.y + src.h * 0.5;

    let bestInFront: PlayerState | null = null;
    let bestInFrontDist = Infinity;
    let bestFallback: PlayerState | null = null;
    let bestFallbackDist = Infinity;

    for (let i = 0; i < this.players.length; i++) {
      const other = this.players[i];
      if (!other || other.id === src.id || !other.alive) continue;
      const dx = other.x + other.w * 0.5 - srcCx;
      const dy = other.y + other.h * 0.5 - srcCy;
      const dist = Math.hypot(dx, dy);

      // Prefer the nearest teammate in the direction the caller is facing (with 8px grace for directly above/below)
      if (dx * src.facing >= -8) {
        if (dist < bestInFrontDist) {
          bestInFrontDist = dist;
          bestInFront = other;
        }
      }
      if (dist < bestFallbackDist) {
        bestFallbackDist = dist;
        bestFallback = other;
      }
    }

    return bestInFront ?? bestFallback;
  }

  public getHudSnapshot(): HudSnapshot {
    const def = this.getCurrentLevelDef();
    const chIdx = Math.min(CHAPTERS.length - 1, Math.floor(this.levelIndex / 10));
    const chapter = CHAPTERS[chIdx] ?? CHAPTERS[0];
    const swapTarget = def.allowSwap
      ? this.getSwapTarget(this.onlineMode ? this.myPlayerId : 0)
      : null;
    return {
      screen: this.screen,
      levelIndex: this.levelIndex,
      totalLevels: LEVELS.length,
      chapterId: chapter.id,
      chapterName: chapter.name,
      mechanicTag: this.getMechanicTag(def),
      levelName: def.name,
      levelSubtitle: def.subtitle,
      deaths: this.deaths,
      hasKey: this.key.collected,
      playersAtDoor: this.door.playersTouching,
      totalPlayers: this.players.length,
      muted: this.headless ? false : soundEngine.isMuted(),
      elapsedSeconds: Math.floor(this.elapsedSeconds),
      bestDeaths: this.bestDeaths,
      levelClearedBanner: this.levelClearedBanner,
      clearedLevels: Array.from(this.clearedLevels).sort((a, b) => a - b),
      allowSwap: Boolean(def.allowSwap),
      swapReady: this.swapCooldown <= 0.01,
      swapTargetName: swapTarget ? swapTarget.name : null,
      swapTargetColor: swapTarget ? swapTarget.color : null,
      controlsInverted: Boolean(def.invertControlsOnKey && this.key.collected),
      onlineMode: this.onlineMode,
      roomCode: this.roomCode,
      myPlayerId: this.myPlayerId,
      isHost: this.isHost,
    };
  }

  private emitHud(force: boolean): void {
    if (this.headless) return;
    const snap = this.getHudSnapshot();
    const hash = `${snap.screen}|${snap.levelIndex}|${snap.deaths}|${snap.hasKey}|${snap.playersAtDoor}|${snap.totalPlayers}|${snap.muted}|${snap.elapsedSeconds}|${snap.levelClearedBanner}|${snap.clearedLevels.length}|${snap.swapReady}|${snap.swapTargetName ?? ''}|${snap.controlsInverted}|${snap.onlineMode}|${snap.roomCode}|${snap.myPlayerId}|${snap.isHost}`;
    if (force || hash !== this.lastSnapshotHash) {
      this.lastSnapshotHash = hash;
      this.onHudChange(snap);
    }
  }
}
