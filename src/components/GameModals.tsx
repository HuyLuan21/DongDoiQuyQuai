import { useMemo, useState } from 'react';
import { CHAPTERS, LEVELS } from '../game/levels';
import { FPS_OPTIONS, FpsLimit, HudSnapshot } from '../game/types';

interface PauseModalProps {
  hud: HudSnapshot;
  fpsLimit: FpsLimit;
  onChangeFpsLimit: (fps: FpsLimit) => void;
  onResume: () => void;
  onRestart: () => void;
  onSelectLevel: (idx: number) => void;
  onReturnLobby?: () => void;
  onTitle: () => void;
}

export function PauseModal({
  hud,
  fpsLimit,
  onChangeFpsLimit,
  onResume,
  onRestart,
  onSelectLevel,
  onReturnLobby,
  onTitle,
}: PauseModalProps) {
  const initialChapter = Math.min(CHAPTERS.length - 1, Math.floor(hud.levelIndex / 10));
  const [chapterIdx, setChapterIdx] = useState(initialChapter);
  const clearedSet = useMemo(() => new Set(hud.clearedLevels), [hud.clearedLevels]);

  const chapter = CHAPTERS[chapterIdx] ?? CHAPTERS[0];
  const chapterLevels = LEVELS.slice(chapter.startIndex, chapter.endIndex + 1);
  const canControlRoom = !hud.onlineMode || hud.isHost;

  return (
    <div className="absolute inset-0 flex items-center justify-center bg-[#1F1D1B]/45 p-4">
      <div className="hard-shadow w-full max-w-md border-[3px] border-[#1F1D1B] bg-[#FAF7F2] p-5 sm:p-6">
        <div className="flex items-baseline justify-between border-b-2 border-[#1F1D1B]/12 pb-3">
          <h2 className="font-display text-2xl font-extrabold text-[#1F1D1B]">
            {hud.onlineMode ? `Menu Phòng ${hud.roomCode ?? ''}` : 'Tạm dừng'}
          </h2>
          <span className="font-mono-num text-xs font-bold text-[#1F1D1B]/60">
            Màn {hud.levelIndex + 1}/{hud.totalLevels}
            {hud.onlineMode ? ` · ${hud.totalPlayers}P` : ''} · Chết {hud.deaths}
          </span>
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-[#1F1D1B]/65">
              {canControlRoom ? 'Chuyển nhanh màn chơi' : 'Chỉ chủ phòng mới đổi màn được'}
            </span>
            <span className="font-mono-num text-xs font-bold text-[#2B8A3E]">
              Đã qua {hud.clearedLevels.length}/{hud.totalLevels}
            </span>
          </div>

          {/* 5 Chapter Tabs */}
          <div className="grid grid-cols-5 gap-1.5 mb-2" role="tablist" aria-label="Chọn chương">
            {CHAPTERS.map((ch, idx) => {
              const active = idx === chapterIdx;
              return (
                <button
                  key={ch.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setChapterIdx(idx)}
                  title={`Chương ${ch.id}: ${ch.name}`}
                  className={`hard-btn h-8 border-2 border-[#1F1D1B] font-mono-num text-xs font-extrabold cursor-pointer ${
                    active
                      ? 'bg-[#1F1D1B] text-[#FAF7F2]'
                      : 'bg-white text-[#1F1D1B] hover:bg-[#FFF4D6]'
                  }`}
                >
                  {ch.shortLabel}
                </button>
              );
            })}
          </div>

          <div className="text-xs font-semibold text-[#1F1D1B]/75 mb-2">
            Chương {chapter.id}: <strong className="text-[#1F1D1B]">{chapter.name}</strong>
            <div className="text-[11px] font-semibold text-[#6741D9] mt-0.5">
              {chapter.mechanicSummary}
            </div>
          </div>

          <div className="grid grid-cols-5 gap-2">
            {chapterLevels.map((lvl) => {
              const active = lvl.index === hud.levelIndex;
              const cleared = clearedSet.has(lvl.index);
              return (
                <button
                  key={lvl.index}
                  type="button"
                  disabled={!canControlRoom}
                  onClick={() => onSelectLevel(lvl.index)}
                  title={`Màn ${lvl.index + 1}: ${lvl.name}`}
                  className={`hard-btn relative h-9 border-2 border-[#1F1D1B] font-mono-num text-sm font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    active
                      ? 'bg-[#1F1D1B] text-[#FAF7F2]'
                      : cleared
                        ? 'bg-[#EBFBEE] text-[#2B8A3E] hover:bg-[#D3F9D8]'
                        : 'bg-white text-[#1F1D1B] hover:bg-[#FFF4D6]'
                  }`}
                >
                  {lvl.index + 1}
                  {cleared && !active && (
                    <span
                      aria-hidden="true"
                      className="absolute right-0.5 top-0.5 block h-1.5 w-1.5 bg-[#2B8A3E]"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-2 text-xs font-medium text-[#1F1D1B]/70">
            Hiện tại: <strong className="text-[#1F1D1B]">{hud.levelName}</strong>
          </div>
        </div>

        {/* FPS Limit Configuration (Locked 60 FPS default + customizable) */}
        <div className="mt-3.5 border-t-2 border-[#1F1D1B]/12 pt-3">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-xs font-bold text-[#1F1D1B]/75">Giới hạn FPS</span>
            <span className="font-mono-num text-xs font-extrabold text-[#2E7CF6]">
              {fpsLimit === 0 ? 'Không giới hạn' : `${fpsLimit} FPS`}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {FPS_OPTIONS.map((opt) => {
              const active = opt.value === fpsLimit;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChangeFpsLimit(opt.value)}
                  className={`hard-btn h-7 border-2 border-[#1F1D1B] font-mono-num text-xs font-extrabold cursor-pointer ${
                    active
                      ? 'bg-[#1F1D1B] text-[#FAF7F2]'
                      : 'bg-white text-[#1F1D1B] hover:bg-[#FFF4D6]'
                  }`}
                >
                  {opt.shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-3.5 flex flex-col gap-2">
          <button
            type="button"
            onClick={onResume}
            className="hard-btn hard-shadow-sm w-full border-2 border-[#1F1D1B] bg-[#E5484D] py-2.5 font-display text-base font-bold text-white cursor-pointer whitespace-nowrap"
          >
            Tiếp tục chơi (Esc)
          </button>

          {hud.onlineMode ? (
            <div className={`grid gap-2 ${hud.isHost ? 'grid-cols-3' : 'grid-cols-1'}`}>
              {hud.isHost && (
                <>
                  <button
                    type="button"
                    onClick={onRestart}
                    className="hard-btn hard-shadow-sm border-2 border-[#1F1D1B] bg-white py-2 text-xs font-bold text-[#1F1D1B] cursor-pointer whitespace-nowrap"
                  >
                    Chơi lại (R)
                  </button>
                  <button
                    type="button"
                    onClick={onReturnLobby}
                    className="hard-btn hard-shadow-sm border-2 border-[#1F1D1B] bg-[#FFF4D6] py-2 text-xs font-bold text-[#1F1D1B] cursor-pointer whitespace-nowrap"
                  >
                    Về phòng chờ
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={onTitle}
                className="hard-btn hard-shadow-sm border-2 border-[#1F1D1B] bg-[#EDE6DA] py-2 text-xs font-bold text-[#1F1D1B] cursor-pointer whitespace-nowrap"
              >
                Rời phòng
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onRestart}
                className="hard-btn hard-shadow-sm border-2 border-[#1F1D1B] bg-white py-2 text-sm font-bold text-[#1F1D1B] cursor-pointer whitespace-nowrap"
              >
                Chơi lại màn (R)
              </button>
              <button
                type="button"
                onClick={onTitle}
                className="hard-btn hard-shadow-sm border-2 border-[#1F1D1B] bg-[#EDE6DA] py-2 text-sm font-bold text-[#1F1D1B] cursor-pointer whitespace-nowrap"
              >
                Màn hình chính
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface VictoryModalProps {
  hud: HudSnapshot;
  onPlayAgain: () => void;
  onReturnLobby?: () => void;
  onTitle: () => void;
}

function getFriendshipVerdict(deaths: number, totalLevels: number): { title: string; desc: string } {
  if (deaths <= 30) {
    return {
      title: 'Tri kỷ trời ban',
      desc: `Qua sạch ${totalLevels} màn mà chết ít thế này — quỷ cũng phải quỳ lạy!`,
    };
  }
  if (deaths <= 80) {
    return {
      title: 'Tình bạn thép tôi luyện',
      desc: `Sống sót qua cả ${totalLevels} màn quỷ quái mà vẫn còn cười được với nhau là quá bản lĩnh!`,
    };
  }
  if (deaths <= 160) {
    return {
      title: 'Chuẩn bị hủy kết bạn',
      desc: 'Số pha đẩy nhau xuống hố hơi nhiều, đề nghị đi uống trà sữa giảng hòa ngay lập tức.',
    };
  }
  return {
    title: 'Kẻ thù truyền kiếp',
    desc: `Phá đảo ${totalLevels} màn bằng sức mạnh của sự cay cú và kiên trì bất diệt!`,
  };
}

function formatTime(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function VictoryModal({ hud, onPlayAgain, onReturnLobby, onTitle }: VictoryModalProps) {
  const verdict = getFriendshipVerdict(hud.deaths, hud.totalLevels);
  const canControlRoom = !hud.onlineMode || hud.isHost;

  return (
    <div className="absolute inset-0 flex items-center justify-center bg-[#1F1D1B]/50 p-4">
      <div className="hard-shadow w-full max-w-md border-[3px] border-[#1F1D1B] bg-[#FAF7F2] p-6 text-center">
        <div className="text-xs font-bold text-[#2B8A3E]">
          Hoàn thành cả {hud.totalLevels} màn{hud.onlineMode ? ` · Đội ${hud.totalPlayers} người` : ''}
        </div>
        <h2 className="mt-1 font-display text-3xl font-extrabold text-[#1F1D1B] text-balance">
          Chiến thắng!
        </h2>

        <div className="mt-4 border-y-2 border-[#1F1D1B]/12 py-4">
          <div className="font-display text-lg font-bold text-[#C92A2A]">{verdict.title}</div>
          <p className="mt-1 text-sm text-[#1F1D1B]/75">{verdict.desc}</p>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-3 text-center">
          <div>
            <div className="text-xs font-semibold text-[#1F1D1B]/55">Tổng số lần chết</div>
            <div className="mt-0.5 font-mono-num text-2xl font-extrabold text-[#C92A2A]">
              {hud.deaths}
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold text-[#1F1D1B]/55">Thời gian</div>
            <div className="mt-0.5 font-mono-num text-2xl font-extrabold text-[#1F1D1B]">
              {formatTime(hud.elapsedSeconds)}
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold text-[#1F1D1B]/55">Kỷ lục ít chết</div>
            <div className="mt-0.5 font-mono-num text-2xl font-extrabold text-[#2B8A3E]">
              {hud.bestDeaths ?? hud.deaths}
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2.5">
          {canControlRoom ? (
            <>
              <button
                type="button"
                onClick={onPlayAgain}
                className="hard-btn hard-shadow-sm w-full border-2 border-[#1F1D1B] bg-[#2E7CF6] py-3 font-display text-base font-bold text-white cursor-pointer whitespace-nowrap"
              >
                Chơi lại từ đầu{hud.onlineMode ? '' : ' (Enter)'}
              </button>
              {hud.onlineMode && onReturnLobby && (
                <button
                  type="button"
                  onClick={onReturnLobby}
                  className="hard-btn hard-shadow-sm w-full border-2 border-[#1F1D1B] bg-[#FFF4D6] py-2 text-sm font-bold text-[#1F1D1B] cursor-pointer whitespace-nowrap"
                >
                  Về phòng chờ Online
                </button>
              )}
            </>
          ) : (
            <div className="text-xs font-bold text-[#2E7CF6]">
              Đang chờ chủ phòng chọn ván tiếp theo...
            </div>
          )}

          <button
            type="button"
            onClick={onTitle}
            className="hard-btn hard-shadow-sm w-full border-2 border-[#1F1D1B] bg-[#EDE6DA] py-2 text-sm font-bold text-[#1F1D1B] cursor-pointer whitespace-nowrap"
          >
            {hud.onlineMode ? 'Rời phòng Online' : 'Về màn hình chính'}
          </button>
        </div>
      </div>
    </div>
  );
}
