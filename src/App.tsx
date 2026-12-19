import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { PauseModal, VictoryModal } from './components/GameModals';
import { OnlineLobbyModal } from './components/OnlineLobbyModal';
import { CommsHandlers, InGameCommsOverlay } from './components/RoomCommsPanel';
import { TitleOverlay } from './components/TitleOverlay';
import { soundEngine } from './game/audio';
import { GameEngine } from './game/engine';
import { LEVELS } from './game/levels';
import { NetClient, NetConnectionStatus } from './game/netClient';
import { ChatMessage, RoomInfo } from './game/protocol';
import { renderGame } from './game/renderer';
import { FpsLimit, HudSnapshot, WORLD_H, WORLD_W } from './game/types';
import { VoiceManager, VoiceUiState } from './game/voiceManager';

const STORAGE_FPS_LIMIT = 'ddqq_fps_limit_v1';

function loadSavedFpsLimit(): FpsLimit {
  try {
    const raw = window.localStorage.getItem(STORAGE_FPS_LIMIT);
    if (raw === '30') return 30;
    if (raw === '60') return 60;
    if (raw === '120') return 120;
    if (raw === '0') return 0;
  } catch {
    // Ignore storage errors
  }
  return 60; // Default locked at crisp 60 FPS
}

const INITIAL_HUD: HudSnapshot = {
  screen: 'TITLE',
  levelIndex: 0,
  totalLevels: LEVELS.length,
  chapterId: 1,
  chapterName: 'Khởi Đầu Rạn Nứt',
  mechanicTag: 'Cổ điển Phối hợp',
  levelName: 'Cây cầu phản bội',
  levelSubtitle: '',
  deaths: 0,
  hasKey: false,
  playersAtDoor: 0,
  totalPlayers: 2,
  muted: false,
  elapsedSeconds: 0,
  bestDeaths: null,
  levelClearedBanner: null,
  clearedLevels: [],
  allowSwap: false,
  swapReady: true,
  swapTargetName: null,
  swapTargetColor: null,
  controlsInverted: false,
  onlineMode: false,
  roomCode: null,
  myPlayerId: null,
  isHost: false,
};

const PREVENT_SCROLL_CODES = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
]);

const MODIFIER_CODES = new Set([
  'ShiftLeft',
  'ShiftRight',
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight',
]);

function isEditableFocused(): boolean {
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function readInviteRoomFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room')?.trim().toUpperCase();
    if (code && code.length >= 4 && code.length <= 6) {
      return code;
    }
  } catch {
    // Ignore URL errors
  }
  return null;
}

const INITIAL_VOICE_STATE: VoiceUiState = {
  supported: typeof window !== 'undefined' && typeof window.RTCPeerConnection !== 'undefined',
  joined: false,
  connecting: false,
  muted: false,
  deafened: false,
  pttEnabled: false,
  pttPressed: false,
  micAvailable: false,
  volume: 0.9,
  error: null,
  speakingPeerIds: [],
  connectedPeerIds: [],
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const netRef = useRef<NetClient | null>(null);
  const voiceRef = useRef<VoiceManager | null>(null);
  const onlineKeysRef = useRef<Set<string>>(new Set());
  const lobbyOpenRef = useRef<boolean>(false);
  const chatOpenRef = useRef<boolean>(false);

  const [fpsLimit, setFpsLimit] = useState<FpsLimit>(loadSavedFpsLimit);
  const fpsLimitRef = useRef<FpsLimit>(fpsLimit);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [lobbyOpen, setLobbyOpen] = useState<boolean>(() => readInviteRoomFromUrl() !== null);
  const [initialJoinCode, setInitialJoinCode] = useState<string | null>(() =>
    readInviteRoomFromUrl(),
  );
  const [roomInfo, setRoomInfo] = useState<RoomInfo | null>(null);
  const [mySlot, setMySlot] = useState<number | null>(null);
  const [netStatus, setNetStatus] = useState<NetConnectionStatus>('disconnected');
  const [netError, setNetError] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatOpen, setChatOpen] = useState<boolean>(false);
  const [unreadChatCount, setUnreadChatCount] = useState<number>(0);
  const [voiceState, setVoiceState] = useState<VoiceUiState>(INITIAL_VOICE_STATE);

  useEffect(() => {
    lobbyOpenRef.current = lobbyOpen;
    if (lobbyOpen) {
      setUnreadChatCount(0);
    }
  }, [lobbyOpen]);

  useEffect(() => {
    chatOpenRef.current = chatOpen;
    if (chatOpen) {
      setUnreadChatCount(0);
    }
  }, [chatOpen]);

  const handleChangeFpsLimit = useCallback((nextFps: FpsLimit) => {
    fpsLimitRef.current = nextFps;
    setFpsLimit(nextFps);
    try {
      window.localStorage.setItem(STORAGE_FPS_LIMIT, String(nextFps));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const flushOnlineInput = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || !engine.onlineMode) return;
    const keys = onlineKeysRef.current;
    engine.setLocalOnlineInput({
      left: keys.has('KeyA') || keys.has('ArrowLeft'),
      right: keys.has('KeyD') || keys.has('ArrowRight'),
      jumpHeld: keys.has('KeyW') || keys.has('ArrowUp'),
    });
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const engine = new GameEngine((snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    const voice = new VoiceManager({
      onStateChange: (nextState) => {
        setVoiceState(nextState);
      },
      sendVoiceState: (joined, muted) => {
        netRef.current?.sendVoiceState(joined, muted);
      },
      sendVoiceSignal: (targetPeerId, signal) => {
        netRef.current?.sendVoiceSignal(targetPeerId, signal);
      },
    });
    voiceRef.current = voice;
    setVoiceState(voice.getState());

    const net = new NetClient({
      onStatusChange: (status) => {
        setNetStatus(status);
      },
      onRoomUpdate: (room, slot) => {
        setNetError(null);
        setRoomInfo(room);
        setMySlot(slot);

        const isHost = Boolean(room.players[slot]?.isHost);
        const myPeerId = room.players[slot]?.peerId ?? null;
        const activeVoicePeerIds = room.players
          .filter((p) => p.connected && p.voiceJoined)
          .map((p) => p.peerId);
        voice.syncRoomPeers(myPeerId, activeVoicePeerIds);

        engine.setOnlineMeta({
          onlineMode: true,
          roomCode: room.code,
          myPlayerId: slot,
          isHost,
        });

        if (room.status === 'LOBBY') {
          onlineKeysRef.current.clear();
          engine.resetOnlineNetState();
          engine.screen = 'TITLE';
          setChatOpen(false);
          setLobbyOpen(true);
        } else {
          setLobbyOpen(false);
        }
      },
      onRoomLeft: () => {
        onlineKeysRef.current.clear();
        voice.leave(false);
        setRoomInfo(null);
        setMySlot(null);
        setChatMessages([]);
        setChatOpen(false);
        setUnreadChatCount(0);
        setLobbyOpen(false);
        engine.resetOnlineNetState();
        engine.returnToTitle();
      },
      onRoomError: (message) => {
        setNetError(message);
      },
      onSnapshot: (snapshot) => {
        engine.applyRemoteSnapshot(snapshot);
      },
      onChatHistory: (messages) => {
        setChatMessages((prev) => {
          const byId = new Map<string, ChatMessage>();
          for (const m of prev) byId.set(m.id, m);
          for (const m of messages) byId.set(m.id, m);
          return Array.from(byId.values())
            .sort((a, b) => a.ts - b.ts)
            .slice(-60);
        });
      },
      onChatMessage: (message) => {
        setChatMessages((prev) => {
          if (prev.some((m) => m.id === message.id)) return prev;
          return [...prev, message].slice(-60);
        });
        if (!message.system && !lobbyOpenRef.current && !chatOpenRef.current) {
          setUnreadChatCount((c) => Math.min(99, c + 1));
        }
      },
      onVoiceSignal: (fromPeerId, signal) => {
        void voice.handleSignal(fromPeerId, signal);
      },
    });
    netRef.current = net;

    const syncCanvasResolution = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = WORLD_W * dpr;
      canvas.height = WORLD_H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    syncCanvasResolution();
    window.addEventListener('resize', syncCanvasResolution);

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableFocused()) return;

      if (lobbyOpenRef.current) {
        if (e.code === 'KeyV' && !e.repeat && engine.onlineMode) {
          voice.toggleMute();
          return;
        }
        if (e.code === 'KeyC' && !e.repeat && engine.onlineMode) {
          voice.setPttPressed(true);
          return;
        }
        if (e.code === 'Escape' && !engine.onlineMode) {
          setLobbyOpen(false);
        }
        return;
      }

      if (PREVENT_SCROLL_CODES.has(e.code)) {
        e.preventDefault();
      }

      if (engine.onlineMode) {
        soundEngine.unlock();

        if (e.code === 'KeyV' && !e.repeat) {
          voice.toggleMute();
          return;
        }
        if (e.code === 'KeyC' && !e.repeat) {
          voice.setPttPressed(true);
          return;
        }

        if (e.code === 'Escape' && !e.repeat && chatOpenRef.current) {
          setChatOpen(false);
          return;
        }

        if ((e.code === 'KeyT' || e.code === 'Enter') && !e.repeat && !engine.dying) {
          e.preventDefault();
          onlineKeysRef.current.clear();
          flushOnlineInput();
          setChatOpen(true);
          return;
        }

        if (e.code === 'KeyM' && !e.repeat) {
          engine.toggleMute();
          return;
        }
        if (
          e.code === 'Escape' &&
          !e.repeat &&
          (engine.screen === 'PLAYING' || engine.screen === 'PAUSED')
        ) {
          engine.togglePause();
          if (engine.screen === 'PAUSED') {
            onlineKeysRef.current.clear();
            flushOnlineInput();
          }
          return;
        }
        if (engine.screen !== 'PLAYING') return;

        if (engine.dying) {
          if (!e.repeat && engine.awaitingRestartKey && !MODIFIER_CODES.has(e.code)) {
            onlineKeysRef.current.clear();
            flushOnlineInput();
            net.sendRestartKey();
          }
          return;
        }

        if (e.code === 'KeyR' && !e.repeat && engine.isHost) {
          onlineKeysRef.current.clear();
          flushOnlineInput();
          net.sendRestartLevel();
          return;
        }

        if (e.code === 'Space' && !e.repeat) {
          const localState = engine.exportLocalPlayerState();
          if (localState) {
            net.sendPlayerState(localState);
          }
          const target = engine.getSwapTarget(engine.myPlayerId);
          net.sendSwap(target?.id);
          return;
        }

        const isMoveOrJump =
          e.code === 'KeyA' ||
          e.code === 'ArrowLeft' ||
          e.code === 'KeyD' ||
          e.code === 'ArrowRight' ||
          e.code === 'KeyW' ||
          e.code === 'ArrowUp';

        if (isMoveOrJump) {
          onlineKeysRef.current.add(e.code);
          flushOnlineInput();
          if ((e.code === 'KeyW' || e.code === 'ArrowUp') && !e.repeat) {
            engine.triggerLocalOnlineJump();
          }
        }
        return;
      }

      engine.handleKeyDown(e.code, e.repeat);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyC') {
        voice.setPttPressed(false);
      }

      if (engine.onlineMode) {
        const hadKey = onlineKeysRef.current.delete(e.code);
        if (hadKey) {
          flushOnlineInput();
          if (
            (e.code === 'KeyW' || e.code === 'ArrowUp') &&
            !onlineKeysRef.current.has('KeyW') &&
            !onlineKeysRef.current.has('ArrowUp')
          ) {
            engine.releaseLocalOnlineJump();
          }
        }
        return;
      }

      engine.handleKeyUp(e.code);
    };

    const clearAllControls = () => {
      voice.setPttPressed(false);
      engine.clearInput();
      if (onlineKeysRef.current.size > 0) {
        onlineKeysRef.current.clear();
        flushOnlineInput();
      }
    };

    let rafId = 0;
    let lastFrameTime = performance.now();
    let lastNetSendTime = 0;

    const onVisibility = () => {
      if (document.hidden) {
        clearAllControls();
      } else if (engine.onlineMode) {
        engine.requestSelfResync();
      }
    };

    const onWindowFocus = () => {
      if (engine.onlineMode && performance.now() - lastFrameTime > 150) {
        engine.requestSelfResync();
      }
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearAllControls);
    window.addEventListener('focus', onWindowFocus);
    document.addEventListener('visibilitychange', onVisibility);

    const loop = (now: number) => {
      rafId = window.requestAnimationFrame(loop);

      const cap = fpsLimitRef.current;
      const elapsedMs = now - lastFrameTime;

      // If the browser paused/throttled RAF (tab switched, window minimized, or Windows titlebar dragged),
      // adopt the server's simulated gravity position instead of resuming from a frozen mid-air spot!
      if (engine.onlineMode && elapsedMs > 180) {
        clearAllControls();
        engine.requestSelfResync();
      }

      if (cap > 0) {
        const targetMs = 1000 / cap;
        // 0.8ms tolerance prevents dropping to half-rate on 60Hz monitors with 16.6ms cadence
        if (elapsedMs < targetMs - 0.8) {
          return;
        }
        const overshoot = elapsedMs >= targetMs ? elapsedMs % targetMs : 0;
        lastFrameTime = now - Math.min(overshoot, targetMs * 0.5);
      } else {
        lastFrameTime = now;
      }

      const rawDt = Math.min(elapsedMs / 1000, 0.05);
      engine.update(rawDt);

      // Stream our local authoritative player state to the server at 30Hz (or immediately on jumps/flips/direction changes)
      if (
        engine.onlineMode &&
        engine.screen === 'PLAYING' &&
        !engine.dying &&
        (now - lastNetSendTime >= 33 || engine.hasImmediateStateToSend())
      ) {
        const localState = engine.exportLocalPlayerState();
        if (localState) {
          net.sendPlayerState(localState);
          lastNetSendTime = now;
        }
      }

      renderGame(ctx, engine);
    };

    rafId = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', syncCanvasResolution);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearAllControls);
      window.removeEventListener('focus', onWindowFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      voice.dispose();
      net.disconnect();
    };
  }, [flushOnlineInput]);

  const handleStart = useCallback((levelIndex = 0) => {
    engineRef.current?.startNewGame(levelIndex);
  }, []);

  const handleOpenOnline = useCallback(() => {
    soundEngine.unlock();
    setNetError(null);
    setLobbyOpen(true);
    netRef.current?.connect();
  }, []);

  const handleCreateRoom = useCallback(
    (playerName: string, maxPlayers: number, levelIndex: number) => {
      soundEngine.unlock();
      setNetError(null);
      netRef.current?.setServerHost('');
      netRef.current?.createRoom(playerName, maxPlayers, levelIndex);
    },
    [],
  );

  const handleJoinRoom = useCallback(
    (roomCode: string, playerName: string, serverHost?: string) => {
      soundEngine.unlock();
      setNetError(null);
      netRef.current?.setServerHost(serverHost ?? '');
      netRef.current?.joinRoom(roomCode, playerName);
    },
    [],
  );

  const handleUpdateRoomConfig = useCallback(
    (config: { maxPlayers?: number; levelIndex?: number }) => {
      netRef.current?.updateConfig(config);
    },
    [],
  );

  const handleStartOnlineGame = useCallback((levelIndex?: number) => {
    soundEngine.unlock();
    netRef.current?.startGame(levelIndex);
  }, []);

  const handleReturnLobby = useCallback(() => {
    if (engineRef.current?.onlineMode && engineRef.current.isHost) {
      netRef.current?.returnToLobby();
    }
  }, []);

  const handleLeaveOnlineRoom = useCallback(() => {
    voiceRef.current?.leave(true);
    netRef.current?.leaveRoom();
    onlineKeysRef.current.clear();
    setRoomInfo(null);
    setMySlot(null);
    setChatMessages([]);
    setChatOpen(false);
    setUnreadChatCount(0);
    setInitialJoinCode(null);
    setLobbyOpen(false);
    engineRef.current?.resetOnlineNetState();
    engineRef.current?.returnToTitle();

    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('room')) {
        url.searchParams.delete('room');
        window.history.replaceState({}, '', url.toString());
      }
    } catch {
      // Ignore
    }
  }, []);

  const commsHandlers = useMemo<CommsHandlers>(
    () => ({
      onSendChat: (text: string) => {
        netRef.current?.sendChat(text);
      },
      onJoinVoice: () => {
        soundEngine.unlock();
        void voiceRef.current?.join();
      },
      onLeaveVoice: () => {
        voiceRef.current?.leave(true);
      },
      onToggleMic: () => {
        voiceRef.current?.toggleMute();
      },
      onToggleDeafen: () => {
        voiceRef.current?.toggleDeafen();
      },
      onTogglePtt: (enabled: boolean) => {
        voiceRef.current?.setPttEnabled(enabled);
      },
      onChangeVoiceVolume: (vol: number) => {
        voiceRef.current?.setVolume(vol);
      },
      onClearVoiceError: () => {
        voiceRef.current?.clearError();
      },
    }),
    [],
  );

  const handleOpenInGameChat = useCallback(() => {
    onlineKeysRef.current.clear();
    flushOnlineInput();
    setChatOpen(true);
  }, [flushOnlineInput]);

  const handleCloseInGameChat = useCallback(() => {
    setChatOpen(false);
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, []);

  const handleSelectLevel = useCallback((levelIndex: number) => {
    const engine = engineRef.current;
    if (!engine) return;
    if (engine.onlineMode) {
      if (engine.isHost) {
        engine.screen = 'PLAYING';
        netRef.current?.sendSelectLevel(levelIndex);
      }
      return;
    }
    engine.selectLevel(levelIndex);
  }, []);

  const handleRestart = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (engine.onlineMode) {
      if (engine.isHost) {
        engine.screen = 'PLAYING';
        netRef.current?.sendRestartLevel();
      }
      return;
    }
    engine.restartCurrentLevel();
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handlePause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.togglePause();
    if (engine.onlineMode && engine.screen === 'PAUSED') {
      onlineKeysRef.current.clear();
      flushOnlineInput();
    }
  }, [flushOnlineInput]);

  const handleTitle = useCallback(() => {
    if (engineRef.current?.onlineMode) {
      handleLeaveOnlineRoom();
      return;
    }
    engineRef.current?.returnToTitle();
  }, [handleLeaveOnlineRoom]);

  const handlePlayAgain = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (engine.onlineMode) {
      if (engine.isHost) {
        netRef.current?.startGame(0);
      }
      return;
    }
    engine.startNewGame(0);
  }, []);

  return (
    <main className="relative flex h-screen w-screen items-center justify-center overflow-hidden bg-[#1F1D1B]">
      {/* Isolated 16:9 Playfield Shell — scales crisply to fill any viewport */}
      <div className="relative w-full h-full max-w-[177.78vh] max-h-[56.25vw] aspect-video bg-[#F4EFE6] overflow-hidden">
        <canvas
          ref={canvasRef}
          className="block h-full w-full"
          aria-label="Khung chơi game Đồng Đội Quỷ Quái"
        />

        {hud.screen === 'TITLE' && !lobbyOpen && (
          <TitleOverlay
            bestDeaths={hud.bestDeaths}
            clearedLevels={hud.clearedLevels}
            muted={hud.muted}
            fpsLimit={fpsLimit}
            onStart={handleStart}
            onOpenOnline={handleOpenOnline}
            onToggleMute={handleToggleMute}
            onChangeFpsLimit={handleChangeFpsLimit}
          />
        )}

        {lobbyOpen && (
          <OnlineLobbyModal
            room={roomInfo}
            mySlot={mySlot}
            status={netStatus}
            error={netError}
            initialJoinCode={initialJoinCode}
            chatMessages={chatMessages}
            voiceState={voiceState}
            commsHandlers={commsHandlers}
            onClearError={() => setNetError(null)}
            onCreateRoom={handleCreateRoom}
            onJoinRoom={handleJoinRoom}
            onUpdateConfig={handleUpdateRoomConfig}
            onStartGame={handleStartOnlineGame}
            onLeaveRoom={handleLeaveOnlineRoom}
            onClose={() => {
              setLobbyOpen(false);
              setInitialJoinCode(null);
            }}
          />
        )}

        {hud.screen === 'PLAYING' && !lobbyOpen && (
          <GameHud
            hud={hud}
            onRestart={handleRestart}
            onToggleMute={handleToggleMute}
            onPause={handlePause}
          />
        )}

        {hud.onlineMode && roomInfo && !lobbyOpen && (
          <InGameCommsOverlay
            room={roomInfo}
            myPeerId={mySlot !== null ? (roomInfo.players[mySlot]?.peerId ?? null) : null}
            messages={chatMessages}
            unreadCount={unreadChatCount}
            chatOpen={chatOpen}
            voice={voiceState}
            handlers={commsHandlers}
            onOpenChat={handleOpenInGameChat}
            onCloseChat={handleCloseInGameChat}
          />
        )}

        {hud.screen === 'PAUSED' && !lobbyOpen && (
          <PauseModal
            hud={hud}
            fpsLimit={fpsLimit}
            onChangeFpsLimit={handleChangeFpsLimit}
            onResume={handlePause}
            onRestart={handleRestart}
            onSelectLevel={handleSelectLevel}
            onReturnLobby={handleReturnLobby}
            onTitle={handleTitle}
          />
        )}

        {hud.screen === 'VICTORY' && !lobbyOpen && (
          <VictoryModal
            hud={hud}
            onPlayAgain={handlePlayAgain}
            onReturnLobby={handleReturnLobby}
            onTitle={handleTitle}
          />
        )}
      </div>
    </main>
  );
}
