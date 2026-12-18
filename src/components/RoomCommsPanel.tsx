import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  HeadphoneOff,
  Headphones,
  MessageSquare,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Send,
  Volume2,
  X,
} from 'lucide-react';
import { ChatMessage, RoomInfo } from '../game/protocol';
import { VoiceUiState } from '../game/voiceManager';

export interface CommsHandlers {
  onSendChat: (text: string) => void;
  onJoinVoice: () => void;
  onLeaveVoice: () => void;
  onToggleMic: () => void;
  onToggleDeafen: () => void;
  onTogglePtt: (enabled: boolean) => void;
  onChangeVoiceVolume: (vol: number) => void;
  onClearVoiceError: () => void;
}

const QUICK_PHRASES = ['Lên đầu!', 'Nhảy đi!', 'Đứng im!', 'Khoan đã!', 'Haha 😂'];

function formatTime(ts: number): string {
  try {
    const d = new Date(ts);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  } catch {
    return '';
  }
}

interface VoiceControlStripProps {
  room: RoomInfo;
  myPeerId: string | null;
  voice: VoiceUiState;
  handlers: CommsHandlers;
  compact?: boolean;
}

export function VoiceControlStrip({
  room,
  myPeerId,
  voice,
  handlers,
  compact = false,
}: VoiceControlStripProps) {
  const voiceMembers = useMemo(
    () => room.players.filter((p) => p.connected && p.voiceJoined),
    [room.players],
  );
  const speakingSet = useMemo(() => new Set(voice.speakingPeerIds), [voice.speakingPeerIds]);
  const amISpeaking = Boolean(myPeerId && speakingSet.has(myPeerId));

  return (
    <div className="border-2 border-[#1F1D1B] bg-[#F4EFE6] p-2">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5">
          <span
            className={`inline-flex h-5 w-5 items-center justify-center border border-[#1F1D1B] ${
              voice.joined
                ? amISpeaking
                  ? 'bg-[#2F9E44] text-white'
                  : 'bg-[#EBFBEE] text-[#2F9E44]'
                : 'bg-white text-[#1F1D1B]/70'
            }`}
          >
            <Headphones className="h-3 w-3" />
          </span>
          <span className="text-[11px] font-extrabold text-[#1F1D1B]">
            Voice Chat
            {voiceMembers.length > 0 && (
              <span className="ml-1 font-mono-num text-[#2F9E44]">
                ({voiceMembers.length})
              </span>
            )}
          </span>
        </div>

        {!voice.joined ? (
          <button
            type="button"
            disabled={voice.connecting || !voice.supported}
            onClick={handlers.onJoinVoice}
            className="hard-btn flex items-center gap-1 border-2 border-[#1F1D1B] bg-[#2F9E44] px-2.5 py-1 text-[11px] font-extrabold text-white cursor-pointer disabled:opacity-50"
          >
            <PhoneCall className="h-3 w-3" />
            <span>{voice.connecting ? 'Đang nối...' : 'Vào Voice'}</span>
          </button>
        ) : (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handlers.onToggleMic}
              title={
                voice.pttEnabled
                  ? 'Đang bật Giữ C để nói (bấm để chuyển sang tự do)'
                  : voice.muted
                    ? 'Bật Mic (V)'
                    : 'Tắt Mic (V)'
              }
              className={`hard-btn flex items-center gap-1 border-2 border-[#1F1D1B] px-2 py-1 text-[10px] font-extrabold cursor-pointer ${
                voice.muted
                  ? 'bg-[#FFF5F5] text-[#C92A2A]'
                  : amISpeaking
                    ? 'bg-[#2F9E44] text-white'
                    : 'bg-white text-[#1F1D1B]'
              }`}
            >
              {voice.muted ? <MicOff className="h-3 w-3" /> : <Mic className="h-3 w-3" />}
              {!compact && (
                <span>
                  {!voice.micAvailable
                    ? 'Chỉ nghe'
                    : voice.pttEnabled
                      ? voice.pttPressed
                        ? 'Đang nói'
                        : 'Giữ C'
                      : voice.muted
                        ? 'Tắt mic'
                        : 'Bật mic'}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handlers.onToggleDeafen}
              title={voice.deafened ? 'Bật nghe đồng đội' : 'Tắt tiếng đồng đội'}
              className={`hard-btn flex h-6 w-6 items-center justify-center border-2 border-[#1F1D1B] cursor-pointer ${
                voice.deafened ? 'bg-[#FFF5F5] text-[#C92A2A]' : 'bg-white text-[#1F1D1B]'
              }`}
            >
              {voice.deafened ? (
                <HeadphoneOff className="h-3 w-3" />
              ) : (
                <Headphones className="h-3 w-3" />
              )}
            </button>

            <button
              type="button"
              onClick={handlers.onLeaveVoice}
              title="Rời kênh Voice"
              className="hard-btn flex h-6 w-6 items-center justify-center border-2 border-[#1F1D1B] bg-[#E5484D] text-white cursor-pointer"
            >
              <PhoneOff className="h-3 w-3" />
            </button>
          </div>
        )}
      </div>

      {/* Extra Voice Controls (PTT toggle + Volume) when joined */}
      {voice.joined && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#1F1D1B]/15 pt-1.5 text-[10px]">
          <button
            type="button"
            disabled={!voice.micAvailable}
            onClick={() => handlers.onTogglePtt(!voice.pttEnabled)}
            className={`border border-[#1F1D1B] px-1.5 py-0.5 font-extrabold cursor-pointer disabled:opacity-40 ${
              voice.pttEnabled
                ? 'bg-[#FFF4D6] text-[#1F1D1B]'
                : 'bg-white text-[#1F1D1B]/70'
            }`}
          >
            {voice.pttEnabled ? '✓ Giữ phím C để nói' : 'Mic tự do (bấm bật Giữ C)'}
          </button>

          <label className="flex items-center gap-1 font-bold text-[#1F1D1B]/75">
            <Volume2 className="h-3 w-3" />
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(voice.volume * 100)}
              onChange={(e) => handlers.onChangeVoiceVolume(Number(e.target.value) / 100)}
              aria-label="Âm lượng Voice Chat"
              className="w-14 accent-[#2E7CF6] cursor-pointer"
            />
          </label>
        </div>
      )}

      {/* Active voice members chips */}
      {voiceMembers.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {voiceMembers.map((p) => {
            const isSpeaking = speakingSet.has(p.peerId);
            return (
              <span
                key={p.peerId}
                className={`inline-flex items-center gap-1 border px-1.5 py-0.5 text-[10px] font-extrabold transition-colors ${
                  isSpeaking
                    ? 'border-[#2F9E44] bg-[#EBFBEE] text-[#1B662A]'
                    : 'border-[#1F1D1B]/30 bg-white text-[#1F1D1B]'
                }`}
              >
                <span
                  className="inline-block h-2 w-2 border border-[#1F1D1B]"
                  style={{ backgroundColor: p.color }}
                />
                <span className="max-w-[72px] truncate">{p.name}</span>
                {p.voiceMuted ? (
                  <MicOff className="h-2.5 w-2.5 text-[#C92A2A]" />
                ) : (
                  <Mic
                    className={`h-2.5 w-2.5 ${
                      isSpeaking ? 'text-[#2F9E44]' : 'text-[#1F1D1B]/50'
                    }`}
                  />
                )}
              </span>
            );
          })}
        </div>
      )}

      {voice.error && (
        <div className="mt-1.5 flex items-start justify-between gap-1.5 border border-[#C92A2A]/40 bg-[#FFF5F5] px-2 py-1 text-[10px] font-bold text-[#C92A2A]">
          <span>{voice.error}</span>
          <button
            type="button"
            onClick={handlers.onClearVoiceError}
            className="shrink-0 font-mono-num text-[#1F1D1B] cursor-pointer"
            aria-label="Đóng thông báo voice"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}

interface LobbyCommsSectionProps {
  room: RoomInfo;
  myPeerId: string | null;
  messages: ChatMessage[];
  voice: VoiceUiState;
  handlers: CommsHandlers;
}

export function LobbyCommsSection({
  room,
  myPeerId,
  messages,
  voice,
  handlers,
}: LobbyCommsSectionProps) {
  const [draft, setDraft] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = listRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    handlers.onSendChat(text);
    setDraft('');
  };

  return (
    <div className="flex flex-col gap-2.5 h-full">
      <VoiceControlStrip room={room} myPeerId={myPeerId} voice={voice} handlers={handlers} />

      <div className="flex flex-1 flex-col border-2 border-[#1F1D1B] bg-white min-h-[210px]">
        <div className="flex items-center justify-between border-b-2 border-[#1F1D1B]/15 bg-[#FFF9DB] px-2.5 py-1.5">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#1F1D1B]">
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Chat phòng</span>
          </div>
          <span className="font-mono-num text-[10px] font-bold text-[#1F1D1B]/55">
            {messages.length} tin
          </span>
        </div>

        <div
          ref={listRef}
          className="flex-1 overflow-y-auto px-2.5 py-2 space-y-1.5 max-h-52 text-xs"
        >
          {messages.length === 0 ? (
            <div className="py-6 text-center text-[11px] font-semibold text-[#1F1D1B]/45">
              Chưa có tin nhắn. Gửi lời chào hoặc bàn chiến thuật trước khi vào màn!
            </div>
          ) : (
            messages.map((m) =>
              m.system ? (
                <div
                  key={m.id}
                  className="text-center text-[10px] font-bold text-[#1F1D1B]/50 py-0.5"
                >
                  — {m.text} —
                </div>
              ) : (
                <div key={m.id} className="leading-snug break-words">
                  <span
                    className="mr-1 inline-block h-2 w-2 border border-[#1F1D1B] align-middle"
                    style={{ backgroundColor: m.senderColor }}
                  />
                  <span className="font-extrabold text-[#1F1D1B]">{m.senderName}: </span>
                  <span className="font-medium text-[#1F1D1B]/90">{m.text}</span>
                  <span className="ml-1.5 font-mono-num text-[9px] text-[#1F1D1B]/35">
                    {formatTime(m.ts)}
                  </span>
                </div>
              ),
            )
          )}
        </div>

        {/* Quick callouts */}
        <div className="flex flex-wrap gap-1 border-t border-[#1F1D1B]/10 bg-[#FAF7F2] px-2 py-1">
          {QUICK_PHRASES.map((phrase) => (
            <button
              key={phrase}
              type="button"
              onClick={() => handlers.onSendChat(phrase)}
              className="border border-[#1F1D1B]/35 bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#1F1D1B] hover:bg-[#FFF4D6] cursor-pointer"
            >
              {phrase}
            </button>
          ))}
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-1.5 border-t-2 border-[#1F1D1B]/15 p-1.5 bg-white"
        >
          <input
            type="text"
            maxLength={200}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Nhập tin nhắn..."
            className="min-w-0 flex-1 border-2 border-[#1F1D1B] bg-[#FAF7F2] px-2 py-1 text-xs font-semibold text-[#1F1D1B] placeholder:text-[#1F1D1B]/40 focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            aria-label="Gửi tin nhắn"
            className="hard-btn flex h-7 items-center gap-1 border-2 border-[#1F1D1B] bg-[#2E7CF6] px-2.5 text-xs font-extrabold text-white cursor-pointer disabled:opacity-40"
          >
            <Send className="h-3 w-3" />
          </button>
        </form>
      </div>
    </div>
  );
}

interface InGameCommsOverlayProps {
  room: RoomInfo;
  myPeerId: string | null;
  messages: ChatMessage[];
  unreadCount: number;
  chatOpen: boolean;
  voice: VoiceUiState;
  handlers: CommsHandlers;
  onOpenChat: () => void;
  onCloseChat: () => void;
}

export function InGameCommsOverlay({
  room,
  myPeerId,
  messages,
  unreadCount,
  chatOpen,
  voice,
  handlers,
  onOpenChat,
  onCloseChat,
}: InGameCommsOverlayProps) {
  const [draft, setDraft] = useState('');
  const [nowTick, setNowTick] = useState(() => Date.now());
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  // Refresh timer so floating chat previews auto-fade after 6s when chat drawer is closed
  useEffect(() => {
    if (chatOpen || messages.length === 0) return;
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [chatOpen, messages.length]);

  useEffect(() => {
    if (chatOpen) {
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [chatOpen]);

  useEffect(() => {
    const el = listRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length, chatOpen]);

  const speakingPeers = useMemo(() => {
    if (voice.speakingPeerIds.length === 0) return [];
    const set = new Set(voice.speakingPeerIds);
    return room.players.filter((p) => p.connected && p.voiceJoined && set.has(p.peerId));
  }, [room.players, voice.speakingPeerIds]);

  const voiceCount = useMemo(
    () => room.players.filter((p) => p.connected && p.voiceJoined).length,
    [room.players],
  );

  const recentToastMessages = useMemo(() => {
    if (chatOpen) return [];
    return messages.filter((m) => nowTick - m.ts < 6500).slice(-3);
  }, [chatOpen, messages, nowTick]);

  const amISpeaking = Boolean(myPeerId && voice.speakingPeerIds.includes(myPeerId));

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) {
      onCloseChat();
      return;
    }
    handlers.onSendChat(text);
    setDraft('');
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-3 sm:p-4">
      {/* Top-center speaking badge strip (only visible when someone is actively speaking) */}
      <div className="flex justify-center pt-12 sm:pt-11">
        {speakingPeers.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {speakingPeers.map((p) => (
              <div
                key={p.peerId}
                className="flex items-center gap-1 border-2 border-[#1F1D1B] bg-[#EBFBEE] px-2 py-0.5 text-[11px] font-extrabold text-[#1B662A] shadow-[2px_2px_0_#1F1D1B]"
              >
                <span
                  className="inline-block h-2.5 w-2.5 border border-[#1F1D1B]"
                  style={{ backgroundColor: p.color }}
                />
                <span>{p.name}</span>
                <Mic className="h-3 w-3 text-[#2F9E44]" />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom-left Comms Anchor */}
      <div className="flex flex-col items-start gap-1.5 pb-5 sm:pb-6">
        {/* Ephemeral floating chat feed when drawer is collapsed */}
        {!chatOpen && recentToastMessages.length > 0 && (
          <div className="flex max-w-[270px] sm:max-w-[320px] flex-col gap-1">
            {recentToastMessages.map((m) => (
              <div
                key={m.id}
                className="border-2 border-[#1F1D1B] bg-[#FAF7F2]/92 px-2 py-1 text-[11px] leading-snug text-[#1F1D1B] shadow-[2px_2px_0_#1F1D1B]"
              >
                {m.system ? (
                  <span className="font-bold text-[#1F1D1B]/65">{m.text}</span>
                ) : (
                  <>
                    <span
                      className="mr-1 inline-block h-2 w-2 border border-[#1F1D1B] align-middle"
                      style={{ backgroundColor: m.senderColor }}
                    />
                    <span className="font-extrabold">{m.senderName}: </span>
                    <span className="font-semibold">{m.text}</span>
                  </>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Expanded In-Game Chat & Voice Drawer */}
        {chatOpen && (
          <div className="pointer-events-auto hard-shadow w-72 sm:w-80 border-2 border-[#1F1D1B] bg-[#FAF7F2]/97 text-[#1F1D1B]">
            <div className="flex items-center justify-between border-b-2 border-[#1F1D1B] bg-[#FFF9DB] px-2.5 py-1.5">
              <div className="flex items-center gap-1.5 text-xs font-extrabold">
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Chat & Voice · {room.code}</span>
              </div>
              <button
                type="button"
                onClick={onCloseChat}
                aria-label="Đóng chat"
                className="flex h-5 w-5 items-center justify-center border border-[#1F1D1B] bg-white text-[#1F1D1B] cursor-pointer hover:bg-[#FFF5F5]"
              >
                <X className="h-3 w-3" />
              </button>
            </div>

            <div className="p-2 pb-1">
              <VoiceControlStrip
                room={room}
                myPeerId={myPeerId}
                voice={voice}
                handlers={handlers}
                compact
              />
            </div>

            <div
              ref={listRef}
              className="max-h-36 sm:max-h-44 overflow-y-auto px-2.5 py-1.5 space-y-1 text-xs"
            >
              {messages.length === 0 ? (
                <div className="py-3 text-center text-[11px] font-semibold text-[#1F1D1B]/45">
                  Nhấn Enter để nhắn tin với đồng đội...
                </div>
              ) : (
                messages.map((m) =>
                  m.system ? (
                    <div
                      key={m.id}
                      className="text-center text-[10px] font-bold text-[#1F1D1B]/50"
                    >
                      — {m.text} —
                    </div>
                  ) : (
                    <div key={m.id} className="leading-snug break-words">
                      <span
                        className="mr-1 inline-block h-2 w-2 border border-[#1F1D1B] align-middle"
                        style={{ backgroundColor: m.senderColor }}
                      />
                      <span className="font-extrabold">{m.senderName}: </span>
                      <span className="font-medium">{m.text}</span>
                    </div>
                  ),
                )
              )}
            </div>

            <div className="flex flex-wrap gap-1 border-t border-[#1F1D1B]/12 px-2 py-1 bg-[#F4EFE6]">
              {QUICK_PHRASES.map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  onClick={() => handlers.onSendChat(phrase)}
                  className="border border-[#1F1D1B]/40 bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#1F1D1B] hover:bg-[#FFF4D6] cursor-pointer"
                >
                  {phrase}
                </button>
              ))}
            </div>

            <form
              onSubmit={handleSubmit}
              className="flex items-center gap-1 border-t-2 border-[#1F1D1B] p-1.5 bg-white"
            >
              <input
                ref={inputRef}
                type="text"
                maxLength={200}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    e.stopPropagation();
                    onCloseChat();
                  }
                }}
                placeholder="Nhắn tin... (Esc đóng)"
                className="min-w-0 flex-1 border-2 border-[#1F1D1B] bg-[#FAF7F2] px-2 py-1 text-xs font-semibold text-[#1F1D1B] placeholder:text-[#1F1D1B]/40 focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Gửi tin nhắn"
                className="hard-btn flex h-7 items-center justify-center border-2 border-[#1F1D1B] bg-[#2E7CF6] px-2 text-white cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        )}

        {/* Compact Bottom-Left Toggle Dock */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={chatOpen ? onCloseChat : onOpenChat}
            title="Mở / Đóng Chat (T hoặc Enter)"
            className={`hard-btn hard-shadow-sm relative flex h-8 items-center gap-1.5 border-2 border-[#1F1D1B] px-2.5 text-xs font-extrabold cursor-pointer ${
              chatOpen ? 'bg-[#1F1D1B] text-[#FAF7F2]' : 'bg-[#FAF7F2] text-[#1F1D1B]'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Chat</span>
            <span className="font-mono-num text-[10px] opacity-60">(T)</span>
            {!chatOpen && unreadCount > 0 && (
              <span className="ml-0.5 flex h-4 min-w-4 items-center justify-center border border-[#1F1D1B] bg-[#E5484D] px-1 font-mono-num text-[10px] font-extrabold text-white">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {!voice.joined ? (
            <button
              type="button"
              disabled={voice.connecting || !voice.supported}
              onClick={handlers.onJoinVoice}
              title="Vào kênh Voice Chat"
              className="hard-btn hard-shadow-sm flex h-8 items-center gap-1.5 border-2 border-[#1F1D1B] bg-[#EBFBEE] px-2.5 text-xs font-extrabold text-[#1B662A] cursor-pointer disabled:opacity-50"
            >
              <PhoneCall className="h-3.5 w-3.5" />
              <span>
                {voice.connecting
                  ? 'Đang nối...'
                  : voiceCount > 0
                    ? `Voice (${voiceCount})`
                    : 'Bật Voice'}
              </span>
            </button>
          ) : (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handlers.onToggleMic}
                title={
                  voice.pttEnabled
                    ? 'Đang bật Giữ C để nói (bấm để nói tự do)'
                    : voice.muted
                      ? 'Bật Mic (V)'
                      : 'Tắt Mic (V)'
                }
                className={`hard-btn hard-shadow-sm flex h-8 items-center gap-1 border-2 border-[#1F1D1B] px-2 text-xs font-extrabold cursor-pointer ${
                  voice.muted
                    ? 'bg-[#FFF5F5] text-[#C92A2A]'
                    : amISpeaking
                      ? 'bg-[#2F9E44] text-white'
                      : 'bg-[#EBFBEE] text-[#1B662A]'
                }`}
              >
                {voice.muted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                <span className="text-[11px]">
                  {!voice.micAvailable
                    ? 'Chỉ nghe'
                    : voice.pttEnabled
                      ? voice.pttPressed
                        ? 'Nói!'
                        : 'Giữ C'
                      : voice.muted
                        ? 'Tắt (V)'
                        : 'Mic (V)'}
                </span>
              </button>

              <button
                type="button"
                onClick={handlers.onToggleDeafen}
                title={voice.deafened ? 'Bật loa đồng đội' : 'Tắt tiếng đồng đội'}
                className={`hard-btn hard-shadow-sm flex h-8 w-8 items-center justify-center border-2 border-[#1F1D1B] cursor-pointer ${
                  voice.deafened ? 'bg-[#FFF5F5] text-[#C92A2A]' : 'bg-[#FAF7F2] text-[#1F1D1B]'
                }`}
              >
                {voice.deafened ? (
                  <HeadphoneOff className="h-3.5 w-3.5" />
                ) : (
                  <Headphones className="h-3.5 w-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={handlers.onLeaveVoice}
                title="Rời kênh Voice"
                className="hard-btn hard-shadow-sm flex h-8 w-8 items-center justify-center border-2 border-[#1F1D1B] bg-[#E5484D] text-white cursor-pointer"
              >
                <PhoneOff className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
