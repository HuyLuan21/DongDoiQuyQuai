import { useState } from 'react';
import { HudSnapshot, PLAYER_PALETTE } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  onRestart: () => void;
  onToggleMute: () => void;
  onPause: () => void;
}

export function GameHud({ hud, onRestart, onToggleMute, onPause }: GameHudProps) {
  const [copiedLink, setCopiedLink] = useState(false);

  const handleCopyLink = async () => {
    if (!hud.roomCode) return;
    const url = `${window.location.origin}/?room=${hud.roomCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const myPalette =
    hud.myPlayerId !== null ? PLAYER_PALETTE[hud.myPlayerId % PLAYER_PALETTE.length] : null;
  const canRestart = !hud.onlineMode || hud.isHost;

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-4 sm:p-6">
      {/* Top Perimeter Bar — unobtrusive, zero backdrop-filter, high contrast */}
      <div className="flex items-start justify-between gap-4 pt-2 px-2 sm:px-3">
        {/* Top-Left: Level Title, Chapter Mechanic Cue & Key Objective */}
        <div className="flex flex-col gap-0.5">
          <div className="flex flex-wrap items-center gap-x-2 text-sm sm:text-base font-bold text-[#1F1D1B]">
            <span className="font-mono-num">
              Màn {hud.levelIndex + 1}/{hud.totalLevels}
            </span>
            <span aria-hidden="true" className="text-[#1F1D1B]/35">
              ·
            </span>
            <span className="font-display tracking-tight">{hud.levelName}</span>
            <span aria-hidden="true" className="text-[#1F1D1B]/35">
              ·
            </span>
            <span className="text-xs font-bold text-[#6741D9]">{hud.mechanicTag}</span>
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-[13px] font-semibold">
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              className={hud.hasKey ? 'text-[#E67700]' : 'text-[#1F1D1B]/45'}
              aria-hidden="true"
            >
              <circle cx="8" cy="12" r="5" fill="currentColor" stroke="#1F1D1B" strokeWidth="2" />
              <path
                d="M13 12h9M18 12v4M21 12v3"
                stroke="#1F1D1B"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </svg>
            <span className={hud.hasKey ? 'text-[#2B8A3E]' : 'text-[#1F1D1B]/65'}>
              {hud.hasKey
                ? `Đã có chìa khóa · Cửa ${hud.playersAtDoor}/${hud.totalPlayers} người`
                : 'Chưa có chìa khóa'}
            </span>
            {hud.controlsInverted && (
              <span className="font-extrabold text-[#6741D9]">· ĐẢO PHÍM ↔</span>
            )}
            {hud.allowSwap && (
              <span
                className={`inline-flex items-center gap-1 font-mono-num text-xs font-bold ${
                  hud.swapReady ? 'text-[#D9480F]' : 'text-[#1F1D1B]/40'
                }`}
              >
                ·{' '}
                {hud.swapReady ? (
                  <>
                    <span>Space: Đổi →</span>
                    {hud.swapTargetColor && (
                      <span
                        className="inline-block h-2.5 w-2.5 border border-[#1F1D1B]"
                        style={{ backgroundColor: hud.swapTargetColor }}
                        aria-hidden="true"
                      />
                    )}
                    <span>{hud.swapTargetName ?? 'Đồng đội'}</span>
                  </>
                ) : (
                  'Space: Đang hồi...'
                )}
              </span>
            )}
            {hud.onlineMode && hud.roomCode && myPalette && hud.myPlayerId !== null && (
              <span className="inline-flex items-center gap-1 font-mono-num text-xs font-extrabold text-[#1F1D1B]">
                ·
                <span
                  className="inline-block h-2.5 w-2.5 border border-[#1F1D1B]"
                  style={{ backgroundColor: myPalette.color }}
                  aria-hidden="true"
                />
                Bạn: P{hud.myPlayerId + 1} ({hud.totalPlayers}P)
              </span>
            )}
          </div>
        </div>

        {/* Top-Right: Online Room Code + Death Counter + Compact Working Actions */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          {hud.onlineMode && hud.roomCode && (
            <button
              type="button"
              onClick={handleCopyLink}
              title="Bấm để sao chép link mời bạn vào phòng"
              className="pointer-events-auto hard-btn hard-shadow-sm flex h-9 items-center gap-1.5 border-2 border-[#1F1D1B] bg-[#FFF9DB] px-2.5 font-mono-num text-xs font-extrabold text-[#1F1D1B] cursor-pointer whitespace-nowrap"
            >
              <span>{copiedLink ? '✓ Đã chép link' : `Phòng ${hud.roomCode}`}</span>
            </button>
          )}

          <div
            className="flex items-center gap-1.5 text-sm sm:text-base font-bold text-[#1F1D1B]"
            aria-label={`Số lần chết: ${hud.deaths}`}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              className="text-[#E03131]"
              aria-hidden="true"
            >
              <path
                d="M12 3C7.58 3 4 6.13 4 10c0 2.38 1.35 4.48 3.4 5.75L7 19.5c0 .83.67 1.5 1.5 1.5h7c.83 0 1.5-.67 1.5-1.5l-.4-3.75C18.65 14.48 20 12.38 20 10c0-3.87-3.58-7-8-7Z"
                fill="#FAF7F2"
                stroke="#1F1D1B"
                strokeWidth="2.2"
              />
              <circle cx="9.2" cy="10.2" r="1.7" fill="#E03131" />
              <circle cx="14.8" cy="10.2" r="1.7" fill="#E03131" />
              <path d="M10 17v3M14 17v3" stroke="#1F1D1B" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <span className="text-[#1F1D1B]/70 text-xs sm:text-sm font-semibold">Chết:</span>
            <span className="font-mono-num text-base sm:text-lg font-extrabold text-[#C92A2A]">
              {hud.deaths}
            </span>
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
            {canRestart && (
              <button
                type="button"
                onClick={onRestart}
                title="Chơi lại màn (R)"
                aria-label="Chơi lại màn"
                className="hard-btn hard-shadow-sm flex h-9 w-9 items-center justify-center border-2 border-[#1F1D1B] bg-[#FAF7F2] text-[#1F1D1B] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5484D]"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                  <path d="M3 3v5h5" />
                </svg>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleMute}
              title={hud.muted ? 'Bật âm thanh (M)' : 'Tắt âm thanh (M)'}
              aria-label={hud.muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              className="hard-btn hard-shadow-sm flex h-9 w-9 items-center justify-center border-2 border-[#1F1D1B] bg-[#FAF7F2] text-[#1F1D1B] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5484D]"
            >
              {hud.muted ? (
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <line x1="23" y1="9" x2="17" y2="15" />
                  <line x1="17" y1="9" x2="23" y2="15" />
                </svg>
              ) : (
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                </svg>
              )}
            </button>

            <button
              type="button"
              onClick={onPause}
              title="Tạm dừng / Chọn màn (Esc)"
              aria-label="Tạm dừng"
              className="hard-btn hard-shadow-sm flex h-9 w-9 items-center justify-center border-2 border-[#1F1D1B] bg-[#FAF7F2] text-[#1F1D1B] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5484D]"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
                <rect x="6" y="4" width="4.5" height="16" rx="1" />
                <rect x="13.5" y="4" width="4.5" height="16" rx="1" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom ultra-quiet controls reminder inside floor margin */}
      <div className="flex items-center justify-center pb-0.5 text-[11px] font-semibold text-[#FAF7F2]/85 drop-shadow-[0_1px_0_#1F1D1B]">
        {hud.onlineMode ? (
          <span>
            A D / ← → chạy · W / ↑ nhảy
            {hud.allowSwap ? ' · Space đổi chỗ' : ''} · T/Enter chat · V mic
            {hud.isHost ? ' · R chơi lại' : ''} · Esc menu
          </span>
        ) : (
          <span>
            P1 Đỏ: A D W · P2 Xanh: ← → ↑
            {hud.allowSwap ? ' · Space: Đổi chỗ' : ''} · R chơi lại · Esc menu
          </span>
        )}
      </div>
    </div>
  );
}
