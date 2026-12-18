import { useEffect, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { CHAPTERS, LEVELS } from '../game/levels';
import { NetConnectionStatus } from '../game/netClient';
import { ChatMessage, RoomInfo } from '../game/protocol';
import { MAX_PLAYERS } from '../game/types';
import { VoiceUiState } from '../game/voiceManager';
import { CommsHandlers, LobbyCommsSection } from './RoomCommsPanel';

interface LanAddressInfo {
  label: string;
  ip: string;
  url: string;
}

interface LanInfoResponse {
  port: number;
  isDesktop: boolean;
  canControlTunnel?: boolean;
  addresses: LanAddressInfo[];
}

interface TunnelStatusResponse {
  supported: boolean;
  canControl?: boolean;
  status: 'idle' | 'downloading' | 'starting' | 'running' | 'error';
  url: string | null;
  error: string | null;
  downloadProgress: number | null;
}

interface OnlineLobbyModalProps {
  room: RoomInfo | null;
  mySlot: number | null;
  status: NetConnectionStatus;
  error: string | null;
  initialJoinCode?: string | null;
  chatMessages: ChatMessage[];
  voiceState: VoiceUiState;
  commsHandlers: CommsHandlers;
  onClearError: () => void;
  onCreateRoom: (playerName: string, maxPlayers: number, levelIndex: number) => void;
  onJoinRoom: (roomCode: string, playerName: string, serverHost?: string) => void;
  onUpdateConfig: (config: { maxPlayers?: number; levelIndex?: number }) => void;
  onStartGame: (levelIndex?: number) => void;
  onLeaveRoom: () => void;
  onClose: () => void;
}

const NAME_STORAGE_KEY = 'ddqq_player_name_v1';
const LAN_HOST_STORAGE_KEY = 'ddqq_lan_host_v1';
const PLAYER_COUNT_OPTIONS = Array.from({ length: MAX_PLAYERS - 1 }, (_, i) => i + 2);

function loadSavedLanHost(): string {
  try {
    return window.localStorage.getItem(LAN_HOST_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

function loadSavedName(): string {
  try {
    return window.localStorage.getItem(NAME_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function OnlineLobbyModal({
  room,
  mySlot,
  status,
  error,
  initialJoinCode,
  chatMessages,
  voiceState,
  commsHandlers,
  onClearError,
  onCreateRoom,
  onJoinRoom,
  onUpdateConfig,
  onStartGame,
  onLeaveRoom,
  onClose,
}: OnlineLobbyModalProps) {
  const [tab, setTab] = useState<'create' | 'join'>(initialJoinCode ? 'join' : 'create');
  const [playerName, setPlayerName] = useState<string>(loadSavedName);
  const [maxPlayers, setMaxPlayers] = useState<number>(2);
  const [startLevel, setStartLevel] = useState<number>(0);
  const [joinCode, setJoinCode] = useState<string>(initialJoinCode?.toUpperCase() ?? '');
  const [lanHost, setLanHost] = useState<string>(loadSavedLanHost);
  const [lanInfo, setLanInfo] = useState<LanInfoResponse | null>(null);
  const [tunnel, setTunnel] = useState<TunnelStatusResponse | null>(null);
  const [tunnelBusy, setTunnelBusy] = useState<boolean>(false);
  const [copiedType, setCopiedType] = useState<'link' | 'code' | 'lan' | 'internet' | null>(null);

  const isLocalHostPage =
    window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

  useEffect(() => {
    let active = true;
    fetch('/api/lan-info')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: LanInfoResponse | null) => {
        if (active && data && Array.isArray(data.addresses)) {
          setLanInfo(data);
        }
      })
      .catch(() => {
        // Ignore when offline or not supported
      });
    fetch('/api/tunnel/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: TunnelStatusResponse | null) => {
        if (active && data && typeof data.status === 'string') {
          setTunnel(data);
        }
      })
      .catch(() => {
        // Ignore
      });
    return () => {
      active = false;
    };
  }, []);

  // Poll tunnel progress only while downloading or starting
  useEffect(() => {
    if (!tunnel || (tunnel.status !== 'downloading' && tunnel.status !== 'starting')) {
      return;
    }
    let active = true;
    const timer = window.setInterval(() => {
      fetch('/api/tunnel/status')
        .then((res) => (res.ok ? res.json() : null))
        .then((data: TunnelStatusResponse | null) => {
          if (active && data && typeof data.status === 'string') {
            setTunnel(data);
          }
        })
        .catch(() => {
          // Ignore transient poll failure
        });
    }, 800);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [tunnel?.status]);

  useEffect(() => {
    if (initialJoinCode) {
      setTab('join');
      setJoinCode(initialJoinCode.toUpperCase());
    }
  }, [initialJoinCode]);

  const persistName = (val: string) => {
    setPlayerName(val);
    try {
      window.localStorage.setItem(NAME_STORAGE_KEY, val);
    } catch {
      // Ignore
    }
  };

  const persistLanHost = (val: string) => {
    setLanHost(val);
    try {
      window.localStorage.setItem(LAN_HOST_STORAGE_KEY, val);
    } catch {
      // Ignore
    }
  };

  const copyText = async (text: string, mode: 'link' | 'code' | 'lan' | 'internet') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(mode);
      window.setTimeout(() => setCopiedType(null), 2000);
    } catch {
      const el = document.createElement('textarea');
      el.value = text;
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      try {
        document.execCommand('copy');
        setCopiedType(mode);
        window.setTimeout(() => setCopiedType(null), 2000);
      } finally {
        document.body.removeChild(el);
      }
    }
  };

  const handleStartTunnel = async () => {
    setTunnelBusy(true);
    try {
      const res = await fetch('/api/tunnel/start', { method: 'POST' });
      const data = (await res.json()) as TunnelStatusResponse & { error?: string };
      if (!res.ok) {
        setTunnel((prev) => ({
          supported: prev?.supported ?? true,
          canControl: prev?.canControl ?? true,
          status: 'error',
          url: null,
          error: data.error || 'Không thể bật đường hầm Internet.',
          downloadProgress: null,
        }));
      } else {
        setTunnel(data);
      }
    } catch {
      setTunnel((prev) => ({
        supported: prev?.supported ?? true,
        canControl: prev?.canControl ?? true,
        status: 'error',
        url: null,
        error: 'Không kết nối được tới máy chủ nội bộ để mở tunnel.',
        downloadProgress: null,
      }));
    } finally {
      setTunnelBusy(false);
    }
  };

  const handleStopTunnel = async () => {
    setTunnelBusy(true);
    try {
      const res = await fetch('/api/tunnel/stop', { method: 'POST' });
      if (res.ok) {
        const data = (await res.json()) as TunnelStatusResponse;
        setTunnel(data);
      }
    } catch {
      // Ignore
    } finally {
      setTunnelBusy(false);
    }
  };

  const isLocalHostSession = Boolean(lanInfo?.isDesktop || isLocalHostPage);
  const primaryLan = lanInfo?.addresses?.[0] ?? null;
  const showLanPanel = Boolean(isLocalHostSession && primaryLan);
  const canControlTunnel = Boolean(isLocalHostSession && (tunnel?.canControl ?? lanInfo?.canControlTunnel));
  const publicTunnelInviteUrl =
    room && tunnel?.status === 'running' && tunnel.url ? `${tunnel.url}/?room=${room.code}` : null;

  const handleCopyInvite = async (mode: 'link' | 'code' | 'lan' | 'internet') => {
    if (!room) return;
    const text =
      mode === 'internet' && publicTunnelInviteUrl
        ? publicTunnelInviteUrl
        : mode === 'lan' && primaryLan
          ? `${primaryLan.url}/?room=${room.code}`
          : mode === 'link'
            ? `${window.location.origin}/?room=${room.code}`
            : room.code;
    await copyText(text, mode);
  };

  const isHost = Boolean(room && mySlot !== null && room.players[mySlot]?.isHost);
  const myPeerId = room && mySlot !== null ? (room.players[mySlot]?.peerId ?? null) : null;

  const selectedLevelDef = LEVELS[room ? room.levelIndex : startLevel] ?? LEVELS[0];
  const selectedChapter =
    CHAPTERS[Math.min(CHAPTERS.length - 1, Math.floor(selectedLevelDef.index / 10))] ??
    CHAPTERS[0];

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#1F1D1B]/55 p-3 sm:p-4">
      <div
        className={`hard-shadow w-full max-h-full overflow-y-auto border-[3px] border-[#1F1D1B] bg-[#FAF7F2] p-4 sm:p-5 ${
          room ? 'max-w-4xl' : 'max-w-lg'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b-2 border-[#1F1D1B]/12 pb-3">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#1F1D1B]">
              {room ? `Phòng Online / LAN · ${room.code}` : 'Chơi Online / Mạng LAN'}
            </h2>
            <p className="text-xs font-medium text-[#1F1D1B]/65 mt-0.5">
              {room
                ? 'Gửi link mời hoặc mã phòng để bạn bè điều khiển nhân vật riêng.'
                : `Hỗ trợ 2–${MAX_PLAYERS} người qua Internet hoặc mạng LAN / Radmin VPN.`}
            </p>
          </div>

          {!room && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="hard-btn hard-shadow-sm flex h-8 w-8 shrink-0 items-center justify-center border-2 border-[#1F1D1B] bg-white font-mono-num text-sm font-extrabold text-[#1F1D1B] cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>

        {/* Inline Error Banner */}
        {error && (
          <div className="mt-3 flex items-center justify-between gap-2 border-2 border-[#1F1D1B] bg-[#FFF5F5] px-3 py-2 text-xs font-bold text-[#C92A2A]">
            <span>{error}</span>
            <button
              type="button"
              onClick={onClearError}
              className="font-mono-num text-[#1F1D1B] cursor-pointer"
              aria-label="Đóng thông báo lỗi"
            >
              ✕
            </button>
          </div>
        )}

        {/* STATE A: CREATE OR JOIN */}
        {!room ? (
          <div className="mt-4 flex flex-col gap-3.5">
            {/* Mode Tabs */}
            <div className="grid grid-cols-2 gap-2" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'create'}
                onClick={() => {
                  setTab('create');
                  onClearError();
                }}
                className={`hard-btn border-2 border-[#1F1D1B] py-2 font-display text-sm font-extrabold cursor-pointer ${
                  tab === 'create'
                    ? 'bg-[#1F1D1B] text-[#FAF7F2]'
                    : 'bg-white text-[#1F1D1B] hover:bg-[#FFF4D6]'
                }`}
              >
                Tạo phòng mới
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'join'}
                onClick={() => {
                  setTab('join');
                  onClearError();
                }}
                className={`hard-btn border-2 border-[#1F1D1B] py-2 font-display text-sm font-extrabold cursor-pointer ${
                  tab === 'join'
                    ? 'bg-[#1F1D1B] text-[#FAF7F2]'
                    : 'bg-white text-[#1F1D1B] hover:bg-[#FFF4D6]'
                }`}
              >
                Vào bằng mã phòng
              </button>
            </div>

            {/* Player Name */}
            <div>
              <label
                htmlFor="online-player-name"
                className="block text-xs font-bold text-[#1F1D1B]/80 mb-1"
              >
                Tên hiển thị (để trống sẽ tự đặt P1, P2...)
              </label>
              <input
                id="online-player-name"
                type="text"
                maxLength={14}
                value={playerName}
                onChange={(e) => persistName(e.target.value)}
                placeholder="VD: Minh, Linh..."
                className="w-full border-2 border-[#1F1D1B] bg-white px-3 py-2 text-sm font-semibold text-[#1F1D1B] placeholder:text-[#1F1D1B]/35 focus:outline-none focus:bg-[#FFFDF7]"
              />
            </div>

            {tab === 'create' ? (
              <>
                {/* Max Players 2..10 */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold text-[#1F1D1B]/80">
                      Số người tối đa trong phòng
                    </span>
                    <span className="font-mono-num text-xs font-extrabold text-[#2E7CF6]">
                      {maxPlayers} người
                    </span>
                  </div>
                  <div className="grid grid-cols-9 gap-1">
                    {PLAYER_COUNT_OPTIONS.map((count) => {
                      const active = count === maxPlayers;
                      return (
                        <button
                          key={count}
                          type="button"
                          onClick={() => setMaxPlayers(count)}
                          className={`hard-btn h-8 border-2 border-[#1F1D1B] font-mono-num text-xs font-extrabold cursor-pointer ${
                            active
                              ? 'bg-[#2E7CF6] text-white'
                              : 'bg-white text-[#1F1D1B] hover:bg-[#FFF4D6]'
                          }`}
                        >
                          {count}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Starting Level */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor="online-start-level"
                      className="text-xs font-bold text-[#1F1D1B]/80"
                    >
                      Màn bắt đầu
                    </label>
                    <span className="text-[11px] font-semibold text-[#6741D9]">
                      {selectedChapter.shortLabel}: {selectedChapter.name}
                    </span>
                  </div>
                  <select
                    id="online-start-level"
                    value={startLevel}
                    onChange={(e) => setStartLevel(Number(e.target.value))}
                    className="w-full border-2 border-[#1F1D1B] bg-white px-3 py-2 text-xs sm:text-sm font-bold text-[#1F1D1B] cursor-pointer focus:outline-none"
                  >
                    {LEVELS.map((lvl) => (
                      <option key={lvl.index} value={lvl.index}>
                        Màn {lvl.index + 1}/50 — {lvl.name}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => onCreateRoom(playerName, maxPlayers, startLevel)}
                  disabled={status === 'connecting'}
                  className="hard-btn hard-shadow-sm mt-1 w-full border-2 border-[#1F1D1B] bg-[#2E7CF6] py-2.5 font-display text-base font-extrabold text-white cursor-pointer disabled:opacity-60"
                >
                  {status === 'connecting' ? 'Đang kết nối máy chủ...' : 'Tạo phòng & lấy link mời'}
                </button>
              </>
            ) : (
              <>
                <div>
                  <label
                    htmlFor="online-room-code"
                    className="block text-xs font-bold text-[#1F1D1B]/80 mb-1"
                  >
                    Nhập mã phòng 4 ký tự
                  </label>
                  <input
                    id="online-room-code"
                    type="text"
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && joinCode.trim().length >= 4) {
                        onJoinRoom(joinCode, playerName, isLocalHostSession ? lanHost : '');
                      }
                    }}
                    placeholder="VD: K7M2"
                    className="w-full border-2 border-[#1F1D1B] bg-white px-3 py-2.5 font-mono-num text-xl font-extrabold tracking-[0.25em] text-center uppercase text-[#1F1D1B] placeholder:text-[#1F1D1B]/25 focus:outline-none focus:bg-[#FFFDF7]"
                  />
                </div>

                {isLocalHostSession && (
                  <div>
                    <label
                      htmlFor="online-lan-host"
                      className="block text-xs font-bold text-[#1F1D1B]/80 mb-1"
                    >
                      Địa chỉ máy chủ của bạn bè (IP LAN hoặc link https tunnel)
                    </label>
                    <input
                      id="online-lan-host"
                      type="text"
                      value={lanHost}
                      onChange={(e) => persistLanHost(e.target.value)}
                      placeholder="VD: 192.168.1.15:3000 hoặc https://xxx.trycloudflare.com"
                      className="w-full border-2 border-[#1F1D1B] bg-white px-3 py-2 font-mono-num text-xs font-bold text-[#1F1D1B] placeholder:text-[#1F1D1B]/35 focus:outline-none focus:bg-[#FFFDF7]"
                    />
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => onJoinRoom(joinCode, playerName, isLocalHostSession ? lanHost : '')}
                  disabled={joinCode.trim().length < 4 || status === 'connecting'}
                  className="hard-btn hard-shadow-sm mt-1 w-full border-2 border-[#1F1D1B] bg-[#E5484D] py-2.5 font-display text-base font-extrabold text-white cursor-pointer disabled:opacity-50"
                >
                  {status === 'connecting' ? 'Đang vào phòng...' : 'Vào phòng ngay'}
                </button>
              </>
            )}
          </div>
        ) : (
          /* STATE B: INSIDE ROOM LOBBY — 2-column layout (Left: Room/Roster, Right: Voice & Chat) */
          <div className="mt-3.5 grid grid-cols-1 md:grid-cols-[1.15fr_0.85fr] gap-4 items-start">
            <div className="flex flex-col gap-3">
            {/* Invite Share Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-[#1F1D1B] bg-[#FFF9DB] px-3 py-2.5">
              <div>
                <div className="text-[11px] font-bold text-[#1F1D1B]/65">MÃ PHÒNG MỜI BẠN</div>
                <div className="font-mono-num text-2xl font-extrabold tracking-[0.18em] text-[#1F1D1B]">
                  {room.code}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {publicTunnelInviteUrl ? (
                  <button
                    type="button"
                    onClick={() => handleCopyInvite('internet')}
                    className="hard-btn hard-shadow-sm border-2 border-[#1F1D1B] bg-[#2F9E44] px-3 py-1.5 text-xs font-extrabold text-white cursor-pointer whitespace-nowrap"
                  >
                    {copiedType === 'internet' ? '✓ Đã chép link Internet!' : 'Chép link Internet'}
                  </button>
                ) : showLanPanel && primaryLan ? (
                  <button
                    type="button"
                    onClick={() => handleCopyInvite('lan')}
                    className="hard-btn hard-shadow-sm border-2 border-[#1F1D1B] bg-[#2E7CF6] px-3 py-1.5 text-xs font-extrabold text-white cursor-pointer whitespace-nowrap"
                  >
                    {copiedType === 'lan' ? '✓ Đã chép link LAN!' : 'Sao chép link LAN'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleCopyInvite('link')}
                    className="hard-btn hard-shadow-sm border-2 border-[#1F1D1B] bg-[#2E7CF6] px-3 py-1.5 text-xs font-extrabold text-white cursor-pointer whitespace-nowrap"
                  >
                    {copiedType === 'link' ? '✓ Đã chép link!' : 'Sao chép link mời'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleCopyInvite('code')}
                  className="hard-btn hard-shadow-sm border-2 border-[#1F1D1B] bg-white px-2.5 py-1.5 text-xs font-extrabold text-[#1F1D1B] cursor-pointer whitespace-nowrap"
                >
                  {copiedType === 'code' ? '✓ Đã chép' : 'Chép mã'}
                </button>
              </div>
            </div>

            {/* 1-Click Public Internet Tunnel (Desktop Host) */}
            {canControlTunnel && isHost && (
              <div className="border-2 border-[#1F1D1B] bg-[#EBFBEE] px-3 py-2 text-[11px] text-[#1F1D1B]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-[#1F1D1B]">
                    Mở ra Internet công khai (chơi với bạn ở xa, không cần VPN)
                  </span>
                  {tunnel?.status === 'running' ? (
                    <button
                      type="button"
                      disabled={tunnelBusy}
                      onClick={handleStopTunnel}
                      className="shrink-0 border-2 border-[#1F1D1B] bg-white px-2 py-0.5 text-[10px] font-extrabold text-[#C92A2A] cursor-pointer hover:bg-[#FFF5F5] disabled:opacity-50"
                    >
                      Tắt link
                    </button>
                  ) : tunnel?.status === 'downloading' || tunnel?.status === 'starting' ? (
                    <button
                      type="button"
                      disabled={tunnelBusy}
                      onClick={handleStopTunnel}
                      className="shrink-0 border-2 border-[#1F1D1B] bg-white px-2 py-0.5 text-[10px] font-extrabold text-[#1F1D1B] cursor-pointer disabled:opacity-50"
                    >
                      Hủy
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={tunnelBusy}
                      onClick={handleStartTunnel}
                      className="hard-btn shrink-0 border-2 border-[#1F1D1B] bg-[#2F9E44] px-2.5 py-1 text-[11px] font-extrabold text-white cursor-pointer disabled:opacity-50"
                    >
                      Mở link Internet
                    </button>
                  )}
                </div>

                {tunnel?.status === 'downloading' && (
                  <div className="mt-1.5 font-semibold text-[#1B662A]">
                    Đang tải công cụ Cloudflare Tunnel (chỉ tải 1 lần đầu)...{' '}
                    <span className="font-mono-num font-extrabold">
                      {tunnel.downloadProgress !== null ? `${tunnel.downloadProgress}%` : ''}
                    </span>
                  </div>
                )}

                {tunnel?.status === 'starting' && (
                  <div className="mt-1.5 font-semibold text-[#1B662A]">
                    Đang khởi tạo link HTTPS công khai, chờ vài giây...
                  </div>
                )}

                {publicTunnelInviteUrl && (
                  <div className="mt-1.5 flex items-center justify-between gap-2 border border-[#1F1D1B]/30 bg-white px-2 py-1">
                    <span className="truncate font-mono-num font-bold text-[#2F9E44]">
                      {publicTunnelInviteUrl}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText(publicTunnelInviteUrl, 'internet')}
                      className="shrink-0 border border-[#1F1D1B] bg-[#FFF9DB] px-2 py-0.5 text-[10px] font-extrabold text-[#1F1D1B] cursor-pointer"
                    >
                      {copiedType === 'internet' ? '✓ Đã chép' : 'Chép'}
                    </button>
                  </div>
                )}

                {tunnel?.status === 'error' && tunnel.error && (
                  <div className="mt-1.5 font-bold text-[#C92A2A]">{tunnel.error}</div>
                )}
              </div>
            )}

            {/* Detected LAN Addresses (Desktop .exe / Local Host) */}
            {showLanPanel && lanInfo && lanInfo.addresses.length > 0 && (
              <div className="border-2 border-[#1F1D1B]/25 bg-[#F4EFE6] px-3 py-2 text-[11px] text-[#1F1D1B]/80">
                <div className="font-bold text-[#1F1D1B] mb-1">
                  Địa chỉ máy chủ LAN (cùng Wi-Fi hoặc Radmin VPN):
                </div>
                <div className="flex flex-col gap-1">
                  {lanInfo.addresses.slice(0, 3).map((addr) => (
                    <div key={addr.ip} className="flex items-center justify-between gap-2">
                      <span className="truncate font-mono-num font-bold text-[#2E7CF6]">
                        {addr.label}: {addr.url}/?room={room.code}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText(`${addr.url}/?room=${room.code}`, 'lan')}
                        className="shrink-0 border border-[#1F1D1B] bg-white px-1.5 py-0.5 text-[10px] font-extrabold text-[#1F1D1B] cursor-pointer hover:bg-[#FFF4D6]"
                      >
                        Chép
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Live Player Roster (2..10 slots) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-bold text-[#1F1D1B]/80">
                  Thành viên trong phòng
                </span>
                <span className="font-mono-num text-xs font-extrabold text-[#1F1D1B]">
                  {room.players.length}/{room.maxPlayers} người
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-0.5">
                {Array.from({ length: room.maxPlayers }, (_, slotIdx) => {
                  const player = room.players[slotIdx];
                  if (!player) {
                    return (
                      <div
                        key={slotIdx}
                        className="flex items-center gap-2 border-2 border-dashed border-[#1F1D1B]/25 bg-[#F4EFE6]/70 px-2.5 py-1.5 text-xs font-semibold text-[#1F1D1B]/40"
                      >
                        <span className="font-mono-num text-[11px]">P{slotIdx + 1}</span>
                        <span>Đang chờ...</span>
                      </div>
                    );
                  }
                  const isMe = mySlot === player.slot;
                  const isSpeaking = voiceState.speakingPeerIds.includes(player.peerId);
                  return (
                    <div
                      key={slotIdx}
                      className={`flex items-center justify-between gap-1.5 border-2 px-2 py-1.5 ${
                        isSpeaking
                          ? 'border-[#2F9E44] bg-[#EBFBEE]'
                          : isMe
                            ? 'border-[#1F1D1B] bg-[#FFF4D6]'
                            : 'border-[#1F1D1B] bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="block h-4 w-4 shrink-0 border-2 border-[#1F1D1B]"
                          style={{ backgroundColor: player.color }}
                          aria-hidden="true"
                        />
                        <span className="truncate text-xs font-extrabold text-[#1F1D1B]">
                          {player.name}
                          {isMe ? ' (Bạn)' : ''}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {player.voiceJoined &&
                          (player.voiceMuted ? (
                            <MicOff className="h-3 w-3 text-[#C92A2A]" aria-label="Mic tắt" />
                          ) : (
                            <Mic
                              className={`h-3 w-3 ${
                                isSpeaking ? 'text-[#2F9E44]' : 'text-[#1F1D1B]/60'
                              }`}
                              aria-label="Đang mở mic"
                            />
                          ))}
                        <span className="font-mono-num text-[10px] font-bold text-[#1F1D1B]/65">
                          {player.isHost
                            ? 'Host'
                            : player.connected
                              ? `P${player.slot + 1}`
                              : 'Mất mạng'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Host Room Settings (Max Players + Starting Level) */}
            {isHost ? (
              <div className="flex flex-col gap-2.5 border-t-2 border-[#1F1D1B]/12 pt-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#1F1D1B]/80">
                    Giới hạn phòng (2–{MAX_PLAYERS}):
                  </span>
                  <div className="flex items-center gap-1">
                    {PLAYER_COUNT_OPTIONS.map((count) => {
                      const disabled = count < room.players.length;
                      const active = count === room.maxPlayers;
                      return (
                        <button
                          key={count}
                          type="button"
                          disabled={disabled}
                          onClick={() => onUpdateConfig({ maxPlayers: count })}
                          className={`hard-btn h-6 w-6 border-2 border-[#1F1D1B] font-mono-num text-[11px] font-extrabold cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                            active ? 'bg-[#1F1D1B] text-[#FAF7F2]' : 'bg-white text-[#1F1D1B]'
                          }`}
                        >
                          {count}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <select
                    aria-label="Chọn màn bắt đầu"
                    value={room.levelIndex}
                    onChange={(e) => onUpdateConfig({ levelIndex: Number(e.target.value) })}
                    className="w-full border-2 border-[#1F1D1B] bg-white px-2.5 py-1.5 text-xs font-bold text-[#1F1D1B] cursor-pointer focus:outline-none"
                  >
                    {LEVELS.map((lvl) => (
                      <option key={lvl.index} value={lvl.index}>
                        Màn {lvl.index + 1}/50 — {lvl.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-2 mt-1">
                  <button
                    type="button"
                    onClick={onLeaveRoom}
                    className="hard-btn hard-shadow-sm border-2 border-[#1F1D1B] bg-[#EDE6DA] py-2.5 text-xs sm:text-sm font-extrabold text-[#1F1D1B] cursor-pointer"
                  >
                    Rời phòng
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartGame(room.levelIndex)}
                    className="hard-btn hard-shadow-sm col-span-2 border-2 border-[#1F1D1B] bg-[#E5484D] py-2.5 font-display text-base font-extrabold text-white cursor-pointer"
                  >
                    Bắt đầu chơi ({room.players.length} người)!
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3 border-t-2 border-[#1F1D1B]/12 pt-3">
                <div className="text-xs font-bold text-[#1F1D1B]/70">
                  Màn {room.levelIndex + 1}:{' '}
                  <strong className="text-[#1F1D1B]">{selectedLevelDef.name}</strong>
                  <div className="text-[11px] font-semibold text-[#2E7CF6] mt-0.5">
                    Đang chờ chủ phòng bấm Bắt đầu...
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="hard-btn hard-shadow-sm shrink-0 border-2 border-[#1F1D1B] bg-[#EDE6DA] px-4 py-2 text-xs font-extrabold text-[#1F1D1B] cursor-pointer"
                >
                  Rời phòng
                </button>
              </div>
            )}

            <div className="text-[11px] font-semibold text-[#1F1D1B]/55 text-center">
              Phím Online: <strong>A D / ← →</strong> chạy · <strong>W / ↑</strong> nhảy ·{' '}
              <strong>T / Enter</strong> chat · <strong>V</strong> bật/tắt Mic
            </div>
            </div>

            {/* Right Column: Live Voice Chat & Room Text Chat */}
            <LobbyCommsSection
              room={room}
              myPeerId={myPeerId}
              messages={chatMessages}
              voice={voiceState}
              handlers={commsHandlers}
            />
          </div>
        )}
      </div>
    </div>
  );
}
