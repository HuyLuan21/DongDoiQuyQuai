import { useMemo, useState } from 'react';
import { CHAPTERS, LEVELS } from '../game/levels';
import { FPS_OPTIONS, FpsLimit } from '../game/types';

interface TitleOverlayProps {
  bestDeaths: number | null;
  clearedLevels: number[];
  muted: boolean;
  fpsLimit: FpsLimit;
  onStart: (levelIndex?: number) => void;
  onOpenOnline: () => void;
  onToggleMute: () => void;
  onChangeFpsLimit: (fps: FpsLimit) => void;
}

export function TitleOverlay({
  bestDeaths,
  clearedLevels,
  muted,
  fpsLimit,
  onStart,
  onOpenOnline,
  onToggleMute,
  onChangeFpsLimit,
}: TitleOverlayProps) {
  const clearedSet = useMemo(() => new Set(clearedLevels), [clearedLevels]);
  const [chapterIdx, setChapterIdx] = useState(0);
  const [fpsMenuOpen, setFpsMenuOpen] = useState(false);

  const chapter = CHAPTERS[chapterIdx] ?? CHAPTERS[0];
  const chapterLevels = LEVELS.slice(chapter.startIndex, chapter.endIndex + 1);
  const chapterClearedCount = chapterLevels.reduce(
    (acc, lvl) => acc + (clearedSet.has(lvl.index) ? 1 : 0),
    0,
  );

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-4 sm:p-6">
      {/* Top corner sound control & progress/record as clean unboxed text */}
      <div className="flex items-center justify-between">
        <div className="text-xs sm:text-sm font-medium text-[#1F1D1B]/65">
          {bestDeaths !== null ? (
            <span>
              Kỷ lục ít chết nhất:{' '}
              <strong className="font-mono-num text-[#1F1D1B]">{bestDeaths}</strong>
              {' · '}
              Đã qua:{' '}
              <strong className="font-mono-num text-[#2B8A3E]">
                {clearedLevels.length}/{LEVELS.length}
              </strong>
            </span>
          ) : (
            <span>
              2–10 Người · Online &amp; 1 Bàn Phím ·{' '}
              <strong className="font-mono-num text-[#1F1D1B]">{LEVELS.length} Màn Chơi</strong>
              {clearedLevels.length > 0 && (
                <>
                  {' · Đã qua '}
                  <strong className="font-mono-num text-[#2B8A3E]">
                    {clearedLevels.length}/{LEVELS.length}
                  </strong>
                </>
              )}
            </span>
          )}
        </div>

        <div className="pointer-events-auto relative flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFpsMenuOpen((prev) => !prev)}
            title="Cài đặt giới hạn khung hình (FPS)"
            className="hard-btn hard-shadow-sm flex h-9 sm:h-10 items-center justify-center border-2 border-[#1F1D1B] bg-[#FAF7F2] px-2.5 font-mono-num text-xs font-extrabold text-[#1F1D1B] cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5484D]"
          >
            {fpsLimit === 0 ? 'FPS: Tối đa' : `${fpsLimit} FPS`}
          </button>

          {fpsMenuOpen && (
            <div className="hard-shadow-sm absolute right-0 top-11 z-30 w-44 border-2 border-[#1F1D1B] bg-[#FAF7F2] p-1.5">
              <div className="px-2 py-1 text-[10px] font-extrabold text-[#1F1D1B]/60">
                GIỚI HẠN KHUNG HÌNH
              </div>
              <div className="flex flex-col gap-1">
                {FPS_OPTIONS.map((opt) => {
                  const active = opt.value === fpsLimit;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        onChangeFpsLimit(opt.value);
                        setFpsMenuOpen(false);
                      }}
                      className={`w-full border-2 border-[#1F1D1B] px-2.5 py-1.5 text-left font-mono-num text-xs font-bold cursor-pointer ${
                        active
                          ? 'bg-[#1F1D1B] text-[#FAF7F2]'
                          : 'bg-white text-[#1F1D1B] hover:bg-[#FFF4D6]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            className="hard-btn hard-shadow-sm flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center border-2 border-[#1F1D1B] bg-[#FAF7F2] text-[#1F1D1B] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5484D]"
          >
            {muted ? (
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            ) : (
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Center-upper bespoke SVG title lockup & Start CTA + 5-Chapter Level Selector */}
      <div className="mx-auto -mt-10 sm:-mt-14 flex max-w-2xl flex-col items-center text-center">
        {/* Bespoke inline SVG Title Lockup with Red/Blue cube mascots & devil spike motif */}
        <svg
          viewBox="0 0 680 142"
          className="w-full max-w-[440px] sm:max-w-[530px] h-auto"
          role="img"
          aria-label="Đồng Đội Quỷ Quái"
        >
          {/* Red P1 cube peeking top-left */}
          <g transform="translate(86, 12) rotate(-8)">
            <rect x="3" y="3" width="38" height="38" rx="6" fill="#1F1D1B" />
            <rect
              x="0"
              y="0"
              width="38"
              height="38"
              rx="6"
              fill="#E5484D"
              stroke="#1F1D1B"
              strokeWidth="2.8"
            />
            <circle cx="14" cy="17" r="4.5" fill="#FFFFFF" stroke="#1F1D1B" strokeWidth="1.6" />
            <circle cx="27" cy="17" r="4.5" fill="#FFFFFF" stroke="#1F1D1B" strokeWidth="1.6" />
            <circle cx="15.5" cy="17" r="2.1" fill="#1F1D1B" />
            <circle cx="28.5" cy="17" r="2.1" fill="#1F1D1B" />
          </g>

          {/* Blue P2 cube peeking top-right with tiny devil horns */}
          <g transform="translate(556, 10) rotate(7)">
            <polygon
              points="4,4 11,-8 16,2"
              fill="#E03131"
              stroke="#1F1D1B"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <polygon
              points="34,4 27,-8 22,2"
              fill="#E03131"
              stroke="#1F1D1B"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <rect x="3" y="3" width="38" height="38" rx="6" fill="#1F1D1B" />
            <rect
              x="0"
              y="0"
              width="38"
              height="38"
              rx="6"
              fill="#2E7CF6"
              stroke="#1F1D1B"
              strokeWidth="2.8"
            />
            <circle cx="12" cy="17" r="4.5" fill="#FFFFFF" stroke="#1F1D1B" strokeWidth="1.6" />
            <circle cx="25" cy="17" r="4.5" fill="#FFFFFF" stroke="#1F1D1B" strokeWidth="1.6" />
            <circle cx="10.5" cy="17" r="2.1" fill="#1F1D1B" />
            <circle cx="23.5" cy="17" r="2.1" fill="#1F1D1B" />
          </g>

          {/* Hard offset shadow title text */}
          <text
            x="344"
            y="98"
            textAnchor="middle"
            fontFamily="'Bricolage Grotesque', system-ui, sans-serif"
            fontWeight="800"
            fontSize="62"
            letterSpacing="-1.5"
            fill="#1F1D1B"
            opacity="0.16"
          >
            ĐỒNG ĐỘI QUỶ QUÁI
          </text>

          {/* Crisp main title */}
          <text
            x="340"
            y="94"
            textAnchor="middle"
            fontFamily="'Bricolage Grotesque', system-ui, sans-serif"
            fontWeight="800"
            fontSize="62"
            letterSpacing="-1.5"
            fill="#1F1D1B"
          >
            ĐỒNG ĐỘI <tspan fill="#E03131">QUỶ QUÁI</tspan>
          </text>

          {/* Minimalist spike underline accent */}
          <path
            d="M 184 118 L 496 118"
            stroke="#1F1D1B"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <polygon
            points="325,118 332,105 339,118"
            fill="#E03131"
            stroke="#1F1D1B"
            strokeWidth="2"
          />
          <polygon
            points="341,118 348,105 355,118"
            fill="#1F1D1B"
            stroke="#1F1D1B"
            strokeWidth="2"
          />
        </svg>

        <p className="mt-0.5 text-xs sm:text-sm font-medium text-[#1F1D1B]/75 max-w-md text-balance">
          Đứng lên đầu nhau để leo cao, giữ nút mở cầu — và đừng tin bất kỳ cái bẫy nào.
        </p>

        {/* Primary CTAs + 5-Chapter Level Picker */}
        <div className="pointer-events-auto mt-3 flex flex-col items-center gap-2.5">
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => onStart(0)}
              className="hard-btn hard-shadow border-2 border-[#1F1D1B] bg-[#E5484D] px-5 sm:px-6 py-2 sm:py-2.5 font-display text-sm sm:text-base font-extrabold text-white whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F1D1B]"
            >
              Chơi 1 máy (2P)
            </button>

            <button
              type="button"
              onClick={onOpenOnline}
              className="hard-btn hard-shadow border-2 border-[#1F1D1B] bg-[#2E7CF6] px-5 sm:px-6 py-2 sm:py-2.5 font-display text-sm sm:text-base font-extrabold text-white whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F1D1B]"
            >
              Chơi Online (2–10P)
            </button>
          </div>

          <div className="flex flex-col items-center gap-1.5">
            {/* 5 Chapter Tabs */}
            <div className="flex items-center gap-1" role="tablist" aria-label="Chọn chương">
              {CHAPTERS.map((ch, idx) => {
                const active = idx === chapterIdx;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setChapterIdx(idx)}
                    title={`Chương ${ch.id}: ${ch.name} (Màn ${ch.startIndex + 1}–${ch.endIndex + 1})`}
                    className={`hard-btn px-2.5 py-1 border-2 border-[#1F1D1B] font-mono-num text-[11px] sm:text-xs font-extrabold cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#1F1D1B] text-[#FAF7F2]'
                        : 'bg-[#FAF7F2] text-[#1F1D1B] hover:bg-[#FFF4D6]'
                    }`}
                  >
                    {ch.shortLabel}
                  </button>
                );
              })}
            </div>

            <div className="text-[11px] sm:text-xs font-semibold text-[#1F1D1B]/75">
              Chương {chapter.id}: <strong className="text-[#1F1D1B]">{chapter.name}</strong>
              <span className="font-mono-num text-[#1F1D1B]/55">
                {' '}
                ({chapterClearedCount}/{chapterLevels.length})
              </span>
              <span className="text-[#6741D9]"> · {chapter.mechanicSummary}</span>
            </div>

            {/* 2×5 Grid for the 10 levels in the selected Chapter */}
            <div className="grid grid-cols-5 gap-1.5">
              {chapterLevels.map((lvl) => {
                const cleared = clearedSet.has(lvl.index);
                return (
                  <button
                    key={lvl.index}
                    type="button"
                    onClick={() => onStart(lvl.index)}
                    title={`Màn ${lvl.index + 1}: ${lvl.name}`}
                    className={`hard-btn hard-shadow-sm relative h-7 w-9 sm:h-8 sm:w-10 border-2 border-[#1F1D1B] font-mono-num text-xs font-bold cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5484D] ${
                      cleared
                        ? 'bg-[#EBFBEE] text-[#2B8A3E] hover:bg-[#D3F9D8]'
                        : 'bg-[#FAF7F2] text-[#1F1D1B] hover:bg-[#FFF4D6]'
                    }`}
                  >
                    {lvl.index + 1}
                    {cleared && (
                      <span
                        aria-hidden="true"
                        className="absolute right-0.5 top-0.5 block h-1.5 w-1.5 bg-[#2B8A3E]"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Single flat control-hint line at the very bottom */}
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs sm:text-[13px] font-semibold text-[#FAF7F2] drop-shadow-[0_1px_0_#1F1D1B]">
        <span>
          <strong className="text-[#FF8787]">P1 Đỏ:</strong> A / D di chuyển · W nhảy
        </span>
        <span aria-hidden="true">·</span>
        <span>
          <strong className="text-[#74C0FC]">P2 Xanh:</strong> ← / → di chuyển · ↑ nhảy
        </span>
        <span aria-hidden="true">·</span>
        <span>R chơi lại · Esc tạm dừng</span>
      </div>
    </div>
  );
}
