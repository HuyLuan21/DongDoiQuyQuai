import { LevelDef, PLAYER_SIZE, WORLD_H, WORLD_W } from './types';
import { CHAPTER_2_LEVELS } from './levels_ch2';
import { CHAPTER_3_LEVELS } from './levels_ch3';
import { CHAPTER_4_LEVELS } from './levels_ch4';
import { CHAPTER_5_LEVELS } from './levels_ch5';

export interface ChapterMeta {
  id: number;
  shortLabel: string;
  name: string;
  mechanicSummary: string;
  startIndex: number;
  endIndex: number;
}

export const CHAPTERS: ChapterMeta[] = [
  {
    id: 1,
    shortLabel: 'C1',
    name: 'Khởi Đầu Rạn Nứt',
    mechanicSummary: 'Cổ điển · Chồng đầu & Cầu phản bội',
    startIndex: 0,
    endIndex: 9,
  },
  {
    id: 2,
    shortLabel: 'C2',
    name: 'Sợi Dây Ràng Buộc',
    mechanicSummary: 'Dây cáp nối 2 người · Kéo nhau qua vực',
    startIndex: 10,
    endIndex: 19,
  },
  {
    id: 3,
    shortLabel: 'C3',
    name: 'Hoán Đổi Không Gian',
    mechanicSummary: 'Phím Space đổi chỗ · Sàn khóa màu Đỏ/Xanh',
    startIndex: 20,
    endIndex: 29,
  },
  {
    id: 4,
    shortLabel: 'C4',
    name: 'Trọng Lực Lật Ngược',
    mechanicSummary: 'Đi bộ trên trần nhà · Đệm bật lò xo',
    startIndex: 30,
    endIndex: 39,
  },
  {
    id: 5,
    shortLabel: 'C5',
    name: 'Địa Ngục Tình Bạn',
    mechanicSummary: 'Băng trơn · Gió bão · Đảo phím & Tổng hợp',
    startIndex: 40,
    endIndex: 49,
  },
];

export const TROLL_QUOTES: string[] = [
  'Tình bạn rạn nứt!',
  'Cứu đồng đội kiểu gì đấy?',
  'Đẩy bạn xuống hố là có thật...',
  'Đồng đội kiểu này cần gì kẻ thù!',
  'Ơ kìa, sao bỏ chạy sớm thế?!',
  'Tin người quá rồi bạn ơi!',
  'Bấm nút giữ cầu cơ mà!!',
  'Kỹ năng phối hợp: 0 điểm!',
  'Tình nghĩa anh em có chắc bền lâu?',
  'Sàn nhà phản bội hay bạn phản bội?',
  'Ai cho nhảy trước không báo?!',
  'Một pha xử lý đi vào lòng đất!',
  'Nghi ngờ nhân sinh chưa bạn ơi?',
  'Nhìn thấy yên bình là phải nghi ngay!',
  'Đỉnh cao hủy diệt tình bạn!',
  'Thôi giải tán, ai về nhà nấy đi!',
  'Trần nhà cũng không tha cho hai đứa!',
  'Chơi xong màn này còn nhìn mặt nhau không?',
  '50 màn lận đó, bình tĩnh lại bạn ơi!',
  'Đừng la nữa, bàn phím có tội tình gì!',
];

const FRAME_WALLS = () => [
  { id: 'frame-top', x: 0, y: 0, w: WORLD_W, h: 24, kind: 'wall' as const },
  { id: 'frame-left', x: 0, y: 24, w: 24, h: WORLD_H - 24, kind: 'wall' as const },
  { id: 'frame-right', x: WORLD_W - 24, y: 24, w: 24, h: WORLD_H - 24, kind: 'wall' as const },
];

const CHAPTER_1_LEVELS: LevelDef[] = [
  // =========================================================================
  // MÀN 1: CÂY CẦU PHẢN BỘI (Exact Spec — Button Spike Betrayal!)
  // =========================================================================
  {
    index: 0,
    name: 'Cây cầu phản bội',
    subtitle: 'Giữ nút mở cầu — nhưng coi chừng dưới chân!',
    hint: 'Đứng lên nút trái để mở cầu ẩn. Cẩn thận cú lật mặt giữa cầu!',
    spawns: [
      { x: 56, y: 430 - PLAYER_SIZE },
      { x: 106, y: 430 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'left-cliff', x: 24, y: 430, w: 246, h: 130, kind: 'wall' },
      { id: 'right-cliff', x: 660, y: 430, w: 276, h: 130, kind: 'wall' },
      // 390px pit — completely impossible to jump without the bridge
      {
        id: 'main-bridge',
        x: 270,
        y: 430,
        w: 390,
        h: 22,
        kind: 'bridge',
        controlledByButtons: ['btn-left', 'btn-right'],
        graceDuration: 0.08,
        accentColor: '#D9480F',
      },
    ],
    buttons: [
      {
        id: 'btn-left',
        x: 186,
        y: 418,
        w: 50,
        h: 12,
        color: '#D9480F',
        latch: false,
        targetId: 'main-bridge',
      },
      {
        id: 'btn-right',
        x: 700,
        y: 418,
        w: 50,
        h: 12,
        color: '#D9480F',
        latch: false,
        targetId: 'main-bridge',
      },
    ],
    spikes: [
      {
        id: 'btn-left-betrayal-spike',
        x: 188,
        y: 404,
        w: 46,
        h: 26,
        direction: 'up',
        mode: 'bridge_mid_troll',
        watchBridgeId: 'main-bridge',
        triggerRatio: 0.5,
        warningDuration: 0.3,
      },
    ],
    key: { x: 794, y: 382 },
    door: { x: 858, y: 362, w: 58, h: 68 },
  },

  // =========================================================================
  // MÀN 2: CÚ LỪA TÂM LÝ
  // (Button is 100% SAFE! Real trolls: fake crumble bridge + sliding ambush spike!)
  // =========================================================================
  {
    index: 1,
    name: 'Cú lừa tâm lý',
    subtitle: 'Nút bấm lần này an toàn đấy... hoặc thứ khác mới là bẫy!',
    hint: 'Đứng lên đầu nhau để trèo bậc cao, rồi bấm nút mở bậc thang cho bạn.',
    spawns: [
      { x: 68, y: 430 - PLAYER_SIZE },
      { x: 122, y: 430 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm2-floor-left', x: 24, y: 430, w: 316, h: 130, kind: 'wall' },
      // Tall step (430 -> 314 = 116px: impossible solo, smooth with head-stack!)
      { id: 'm2-high-left', x: 340, y: 314, w: 195, h: 246, kind: 'wall' },
      // Safe helper bridge unlocked by top button
      {
        id: 'm2-step-bridge',
        x: 246,
        y: 372,
        w: 94,
        h: 18,
        kind: 'bridge',
        controlledByButtons: ['m2-btn-step'],
        graceDuration: 0.1,
        accentColor: '#0B7285',
      },
      // Fake solid floor under the Key -> shudders & drops!
      {
        id: 'm2-crumble',
        x: 535,
        y: 314,
        w: 118,
        h: 22,
        kind: 'crumble',
        triggerDelay: 0.22,
      },
      { id: 'm2-pit-bottom', x: 535, y: 468, w: 118, h: 92, kind: 'wall' },
      { id: 'm2-high-right', x: 653, y: 314, w: 283, h: 246, kind: 'wall' },
    ],
    buttons: [
      // Safe button! Subverts the fear created in Level 1
      {
        id: 'm2-btn-step',
        x: 374,
        y: 302,
        w: 50,
        h: 12,
        color: '#0B7285',
        latch: true,
        targetId: 'm2-step-bridge',
      },
    ],
    spikes: [
      {
        id: 'm2-pit-spikes',
        x: 541,
        y: 444,
        w: 106,
        h: 24,
        direction: 'up',
        mode: 'proximity_troll',
        triggerZone: { x: 535, y: 340, w: 118, h: 130 },
      },
      // Classic Level Devil mind-game: looks like a harmless static spike,
      // then suddenly SLIDES RIGHT (+56px) right when you jump over it!
      {
        id: 'm2-sliding-spike',
        x: 734,
        y: 288,
        w: 42,
        h: 26,
        direction: 'up',
        mode: 'moving_troll',
        triggerZone: { x: 720, y: 185, w: 72, h: 125 },
        warningDuration: 0.14,
        slideDx: 58,
        slideSpeed: 420,
      },
    ],
    key: { x: 594, y: 266 },
    door: { x: 862, y: 246, w: 58, h: 68 },
  },

  // =========================================================================
  // MÀN 3: ĐƯỜNG THẲNG BÌNH YÊN
  // (100% disguised! Looks like a peaceful head-stack-for-key room with a flat
  //  solid road to the door — zero visible buttons/wires/bridges until the
  //  285px floor drops into the abyss and reveals the rescue buttons!)
  // =========================================================================
  {
    index: 2,
    name: 'Đường thẳng bình yên',
    subtitle: 'Một màn nghỉ tay nhẹ nhàng cho đôi bạn',
    hint: 'Chồng đầu nhặt chìa khóa trên kệ rồi đi thẳng vào cửa nhé!',
    spawns: [
      { x: 54, y: 424 - PLAYER_SIZE },
      { x: 106, y: 424 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      // Left solid shore (x: 24..500)
      { id: 'm3-left', x: 24, y: 424, w: 476, h: 136, kind: 'wall' },
      // Innocent-looking Key shelf (424 -> 304 = 120px: totem jump with plenty of clearance!)
      { id: 'm3-shelf', x: 326, y: 304, w: 132, h: 18, kind: 'wall' },
      // Completely disguised 285px floor slab (500..785) — impossible to jump over once dropped!
      {
        id: 'm3-fake-floor',
        x: 500,
        y: 424,
        w: 285,
        h: 136,
        kind: 'slider',
        triggerMode: 'proximity',
        triggerX: 548,
        triggerRadius: 36,
        warningDelay: 0.26,
        targetDx: 0,
        targetDy: 160,
        slideSpeed: 560,
      },
      // Rescue bridge stays 100% invisible until m3-fake-floor drops!
      {
        id: 'm3-rescue-bridge',
        x: 500,
        y: 424,
        w: 285,
        h: 22,
        kind: 'bridge',
        controlledByButtons: ['m3-btn-shelf', 'm3-btn-right'],
        graceDuration: 0.1,
        accentColor: '#0B7285',
        revealAfterPlatformId: 'm3-fake-floor',
      },
      // Right door island (785..936)
      { id: 'm3-right', x: 785, y: 424, w: 151, h: 136, kind: 'wall' },
    ],
    buttons: [
      // Hidden until the fake floor collapses! Sits safely on the left half of the shelf away from the key spike
      {
        id: 'm3-btn-shelf',
        x: 338,
        y: 292,
        w: 46,
        h: 12,
        color: '#0B7285',
        latch: false,
        targetId: 'm3-rescue-bridge',
        revealAfterPlatformId: 'm3-fake-floor',
      },
      {
        id: 'm3-btn-right',
        x: 796,
        y: 412,
        w: 44,
        h: 12,
        color: '#0B7285',
        latch: true,
        targetId: 'm3-rescue-bridge',
        revealAfterPlatformId: 'm3-fake-floor',
      },
    ],
    spikes: [
      // Surprise spike right beneath the Key on the shelf!
      {
        id: 'm3-key-ambush',
        x: 412,
        y: 278,
        w: 42,
        h: 26,
        direction: 'up',
        mode: 'proximity_troll',
        triggerZone: { x: 392, y: 215, w: 72, h: 90 },
        warningDuration: 0.3,
      },
      // Surprise spike pops up near the end of the rescue bridge when crossing!
      {
        id: 'm3-bridge-ambush',
        x: 684,
        y: 398,
        w: 42,
        h: 26,
        direction: 'up',
        mode: 'proximity_troll',
        triggerZone: { x: 646, y: 340, w: 94, h: 86 },
        warningDuration: 0.32,
      },
    ],
    // Key sits on the right half of the high shelf — right above the surprise spike!
    key: { x: 432, y: 258 },
    door: { x: 872, y: 356, w: 58, h: 68 },
  },

  // =========================================================================
  // MÀN 4: CHÌA KHÓA CHẠY TRỐN
  // (Wide 295px un-cheesable pit + SAFE left button + edge ambush + Runaway Key
  //  that floats straight up requiring a 2-player head-stack on the right cliff!)
  // =========================================================================
  {
    index: 3,
    name: 'Chìa khóa chạy trốn',
    subtitle: 'Nút bấm không có gai đâu... nhưng chìa khóa thì biết chạy!',
    hint: 'Giữ nút mở cầu dài sang đảo giữa, rồi cùng nhau trèo lên bắt chìa khóa!',
    spawns: [
      { x: 46, y: 430 - PLAYER_SIZE },
      { x: 94, y: 430 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm4-left', x: 24, y: 430, w: 186, h: 130, kind: 'wall' },
      // 295px pit (210..505) — 100% IMPOSSIBLE to jump without using the bridge!
      {
        id: 'm4-bridge-1',
        x: 210,
        y: 430,
        w: 295,
        h: 22,
        kind: 'bridge',
        controlledByButtons: ['m4-btn-1', 'm4-btn-mid'],
        graceDuration: 0.1,
        accentColor: '#D9480F',
      },
      // Mid island (505..635)
      { id: 'm4-mid', x: 505, y: 430, w: 130, h: 130, kind: 'wall' },
      // Helper step unlocked from high right cliff so P1 climbs up easily
      {
        id: 'm4-step-right',
        x: 622,
        y: 372,
        w: 84,
        h: 18,
        kind: 'bridge',
        controlledByButtons: ['m4-btn-high'],
        graceDuration: 0.1,
        accentColor: '#0B7285',
      },
      // High right cliff (706..936, y: 314 — 116px above mid island -> requires totem jump!)
      { id: 'm4-right-high', x: 706, y: 314, w: 230, h: 246, kind: 'wall' },
    ],
    buttons: [
      // Completely SAFE left button (pure reverse psychology after Level 1!)
      {
        id: 'm4-btn-1',
        x: 138,
        y: 418,
        w: 48,
        h: 12,
        color: '#D9480F',
        latch: false,
        targetId: 'm4-bridge-1',
      },
      // Latching mid button keeps Bridge 1 open permanently
      {
        id: 'm4-btn-mid',
        x: 568,
        y: 418,
        w: 46,
        h: 12,
        color: '#D9480F',
        latch: true,
        targetId: 'm4-bridge-1',
      },
      // Latching high button brings out helper step so both players stand on right cliff
      {
        id: 'm4-btn-high',
        x: 726,
        y: 302,
        w: 46,
        h: 12,
        color: '#0B7285',
        latch: true,
        targetId: 'm4-step-right',
      },
    ],
    spikes: [
      // Instead of a button spike, a sneaky spike pops up right on the LANDING EDGE of Mid Island!
      {
        id: 'm4-landing-ambush',
        x: 510,
        y: 404,
        w: 40,
        h: 26,
        direction: 'up',
        mode: 'bridge_mid_troll',
        watchBridgeId: 'm4-bridge-1',
        triggerRatio: 0.72,
        warningDuration: 0.32,
      },
    ],
    // Troll Runaway Key! Starts at easy walking height (y=272), then shoots UP to y=166
    // (148px above floor 314 -> unreachable solo, requires 2-player head-stack!)
    key: {
      x: 816,
      y: 272,
      trollMoveTo: {
        x: 804,
        y: 166,
        triggerRadius: 56,
      },
    },
    door: { x: 866, y: 246, w: 58, h: 68 },
  },

  // =========================================================================
  // MÀN 5: ĐẠI LỘ LẬT MẶT (FIXED GEOMETRY + ULTIMATE RUNAWAY DOOR FINALE!)
  // - Upper shelf flush left (24..140) with huge 92px clearance before gate (232)!
  // - 280px central abyss (260..540) — impossible to cheese, must ride mover!
  // - Mover reaches x=526 -> only 100px from solid floor x=626 even after crumble falls!
  // - Finale: Runaway Door slides +148px across the mini spike pit!
  // =========================================================================
  {
    index: 4,
    name: 'Đại lộ lật mặt',
    subtitle: 'Đến sát cửa rồi vẫn chưa chắc sống!',
    hint: 'Chồng đầu bên phải kệ để trèo mở cổng, đi bục qua vực — và coi chừng cái cửa!',
    spawns: [
      { x: 52, y: 430 - PLAYER_SIZE },
      { x: 152, y: 430 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      // Generous start chamber (24..260)
      { id: 'm5-start', x: 24, y: 430, w: 236, h: 130, kind: 'wall' },
      // Upper shelf flush left (24..140, y: 316) -> 92px open jump shaft (140..232) for clean head-stack!
      { id: 'm5-upper-shelf', x: 24, y: 316, w: 116, h: 18, kind: 'wall' },
      // Retracting gate blocking exit (232..260)
      {
        id: 'm5-gate',
        x: 232,
        y: 268,
        w: 28,
        h: 162,
        kind: 'gate',
        controlledByButtons: ['m5-btn-gate'],
        retractDy: 164,
        accentColor: '#7C3AED',
      },
      // Moving platform across 280px un-cheesable abyss (260..540)
      // Travels cleanly between x=274..384 and x=416..526
      {
        id: 'm5-mover',
        x: 274,
        y: 426,
        w: 110,
        h: 22,
        kind: 'mover',
        moveDx: 142,
        moveDy: 0,
        period: 4.2,
        phase: 0,
      },
      // Anchor block for overhead hanging spike (bottom at y=304, spike tip at y=330 -> 96px above mover)
      { id: 'm5-spike-anchor', x: 378, y: 276, w: 50, h: 28, kind: 'wall' },
      // Crumble landing tile (540..626, w=86): even after it drops, 526->626 is only 100px (easy jump!)
      {
        id: 'm5-crumble',
        x: 540,
        y: 430,
        w: 86,
        h: 22,
        kind: 'crumble',
        triggerDelay: 0.36,
      },
      // Seamless right floor (626..936) hiding the Runaway Door ambush spike!
      { id: 'm5-right', x: 626, y: 430, w: 310, h: 130, kind: 'wall' },
    ],
    buttons: [
      {
        id: 'm5-btn-gate',
        x: 56,
        y: 304,
        w: 48,
        h: 12,
        color: '#7C3AED',
        latch: true,
        targetId: 'm5-gate',
      },
    ],
    spikes: [
      // Overhead hanging spike punishes blind jumping on the mover
      {
        id: 'm5-overhead-spike',
        x: 382,
        y: 304,
        w: 42,
        h: 26,
        direction: 'down',
        mode: 'static',
      },
      // Hidden ambush spike pops out of the flat floor when chasing the Runaway Door!
      {
        id: 'm5-pit-spike',
        x: 780,
        y: 404,
        w: 40,
        h: 26,
        direction: 'up',
        mode: 'proximity_troll',
        triggerZone: { x: 778, y: 360, w: 54, h: 72 },
      },
    ],
    key: { x: 660, y: 382 },
    // Door starts at x=714 right before the spike pit, then runs away +148px to x=862!
    door: {
      x: 714,
      y: 362,
      w: 58,
      h: 68,
      trollSlideDx: 148,
      trollWarningDuration: 0.28,
    },
  },

  // =========================================================================
  // MÀN 6: TRỜI SẬP GIỮA CẦU (Twin 275px Un-cheesable Pits + Falling Ceiling Spikes + Mid-Bridge Totem Key!)
  // =========================================================================
  {
    index: 5,
    name: 'Trời sập giữa cầu',
    subtitle: 'Nút bấm vô hại, chỉ có trần nhà biết rơi thôi!',
    hint: 'Chuyền cầu qua 2 vực sâu, coi chừng gai rơi từ trần, rồi chồng đầu trên cầu 2 lấy chìa!',
    spawns: [
      { x: 36, y: 434 - PLAYER_SIZE },
      { x: 74, y: 434 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm6-left', x: 24, y: 434, w: 136, h: 126, kind: 'wall' },
      // Pit 1: 275px (160..435) — impossible to jump without bridge!
      {
        id: 'm6-bridge-1',
        x: 160,
        y: 434,
        w: 275,
        h: 22,
        kind: 'bridge',
        controlledByButtons: ['m6-btn-left', 'm6-btn-mid', 'm6-btn-right'],
        graceDuration: 0.1,
        accentColor: '#D9480F',
      },
      { id: 'm6-mid', x: 435, y: 434, w: 105, h: 126, kind: 'wall' },
      // Pit 2: 275px (540..815) — impossible to jump without bridge!
      {
        id: 'm6-bridge-2',
        x: 540,
        y: 434,
        w: 275,
        h: 22,
        kind: 'bridge',
        controlledByButtons: ['m6-btn-mid', 'm6-btn-right'],
        graceDuration: 0.1,
        accentColor: '#0B7285',
      },
      { id: 'm6-right', x: 815, y: 434, w: 121, h: 126, kind: 'wall' },
    ],
    buttons: [
      {
        id: 'm6-btn-left',
        x: 112,
        y: 422,
        w: 44,
        h: 12,
        color: '#D9480F',
        latch: false,
        targetId: 'm6-bridge-1',
      },
      {
        id: 'm6-btn-mid',
        x: 465,
        y: 422,
        w: 46,
        h: 12,
        color: '#0B7285',
        latch: false,
        targetId: 'm6-bridge-2',
      },
      {
        id: 'm6-btn-right',
        x: 822,
        y: 422,
        w: 42,
        h: 12,
        color: '#0B7285',
        latch: true,
        targetId: 'm6-bridge-2',
      },
    ],
    spikes: [
      // Falling ceiling spike #1 over Bridge 1
      {
        id: 'm6-fall-1',
        x: 278,
        y: 24,
        w: 44,
        h: 28,
        direction: 'down',
        mode: 'falling_troll',
        triggerZone: { x: 266, y: 24, w: 68, h: 420 },
        warningDuration: 0.24,
        fallSpeed: 580,
      },
      // Falling ceiling spike #2 directly above the high Key on Bridge 2
      {
        id: 'm6-fall-2',
        x: 656,
        y: 24,
        w: 44,
        h: 28,
        direction: 'down',
        mode: 'falling_troll',
        triggerZone: { x: 644, y: 24, w: 68, h: 420 },
        warningDuration: 0.24,
        fallSpeed: 600,
      },
      // Sneaky Falling ceiling spike #3 right before the Right Shore!
      {
        id: 'm6-fall-3',
        x: 750,
        y: 24,
        w: 44,
        h: 28,
        direction: 'down',
        mode: 'falling_troll',
        triggerZone: { x: 740, y: 24, w: 64, h: 420 },
        warningDuration: 0.24,
        fallSpeed: 620,
      },
    ],
    // High Key above Bridge 2 (434 -> 280 = 154px -> requires head-standing together on the bridge!)
    key: { x: 678, y: 280 },
    door: { x: 872, y: 366, w: 58, h: 68 },
  },

  // =========================================================================
  // MÀN 7: THANG MÁY TỬ THẦN (3-Tier Vertical Climb + Sky Mover Backtrack!)
  // =========================================================================
  {
    index: 6,
    name: 'Thang máy tử thần',
    subtitle: 'Lên tầng 3 lấy chìa rồi quay ngược bầu trời về cửa',
    hint: 'Đi thang máy lên tầng 2, chồng đầu lên tầng 3 lấy chìa rồi đi bục trên không quay về trái!',
    spawns: [
      { x: 48, y: 468 - PLAYER_SIZE },
      { x: 100, y: 468 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      // Tier 1 Bottom Left
      { id: 'm7-start', x: 24, y: 468, w: 226, h: 92, kind: 'wall' },
      // Vertical Elevator (y=460 -> y=308)
      {
        id: 'm7-lift',
        x: 264,
        y: 460,
        w: 94,
        h: 20,
        kind: 'mover',
        moveDx: 0,
        moveDy: -152,
        period: 4.8,
        phase: 0,
      },
      // Tier 2 Mid Floor
      { id: 'm7-mid-a', x: 374, y: 308, w: 182, h: 24, kind: 'wall' },
      // Crumble gap (108px — jumpable even after falling!)
      {
        id: 'm7-crumble',
        x: 556,
        y: 308,
        w: 108,
        h: 22,
        kind: 'crumble',
        triggerDelay: 0.24,
      },
      // Tier 2 Right Ledge (76px open floor 664..740 for head-stack!)
      { id: 'm7-mid-b', x: 664, y: 308, w: 272, h: 24, kind: 'wall' },
      // Helper step unlocked by Tier 3 button so bottom player climbs cleanly
      {
        id: 'm7-step',
        x: 666,
        y: 250,
        w: 74,
        h: 18,
        kind: 'bridge',
        controlledByButtons: ['m7-btn-step'],
        graceDuration: 0.1,
        accentColor: '#0B7285',
      },
      // Tier 3 Right Platform (308 -> 192 = 116px climb!)
      { id: 'm7-top-right', x: 740, y: 192, w: 196, h: 22, kind: 'wall' },
      // Sky Horizontal Mover returning from Right (618..726) to Left (254..362)
      {
        id: 'm7-sky-mover',
        x: 618,
        y: 192,
        w: 108,
        h: 20,
        kind: 'mover',
        moveDx: -364,
        moveDy: 0,
        period: 5.4,
        phase: 0,
      },
      // Ceiling anchors for overhead sky spikes (74px clearance above mover y=192)
      { id: 'm7-anchor-1', x: 420, y: 24, w: 46, h: 70, kind: 'wall' },
      { id: 'm7-anchor-2', x: 528, y: 24, w: 46, h: 70, kind: 'wall' },
      // Tier 3 Left Door Ledge
      { id: 'm7-top-left', x: 24, y: 192, w: 216, h: 24, kind: 'wall' },
    ],
    buttons: [
      {
        id: 'm7-btn-step',
        x: 754,
        y: 180,
        w: 46,
        h: 12,
        color: '#0B7285',
        latch: true,
        targetId: 'm7-step',
      },
    ],
    spikes: [
      // Sliding spike ambush on Tier 2
      {
        id: 'm7-slide-spike',
        x: 446,
        y: 282,
        w: 42,
        h: 26,
        direction: 'up',
        mode: 'moving_troll',
        triggerZone: { x: 432, y: 190, w: 72, h: 118 },
        warningDuration: 0.15,
        slideDx: 54,
        slideSpeed: 420,
      },
      // Falling ceiling spike guarding the Key on Tier 3 Right
      {
        id: 'm7-top-fall-key',
        x: 822,
        y: 24,
        w: 42,
        h: 26,
        direction: 'down',
        mode: 'falling_troll',
        triggerZone: { x: 810, y: 24, w: 66, h: 180 },
        warningDuration: 0.24,
        fallSpeed: 540,
      },
      // Static overhead sky spikes punishing panic jumps on sky mover
      {
        id: 'm7-sky-spike-1',
        x: 422,
        y: 94,
        w: 42,
        h: 24,
        direction: 'down',
        mode: 'static',
      },
      {
        id: 'm7-sky-spike-2',
        x: 530,
        y: 94,
        w: 42,
        h: 24,
        direction: 'down',
        mode: 'static',
      },
      // Final Falling ceiling spike right when stepping onto Tier 3 Left Door Ledge!
      {
        id: 'm7-top-fall-door',
        x: 164,
        y: 24,
        w: 42,
        h: 26,
        direction: 'down',
        mode: 'falling_troll',
        triggerZone: { x: 152, y: 24, w: 66, h: 180 },
        warningDuration: 0.24,
        fallSpeed: 540,
      },
    ],
    key: { x: 888, y: 146 },
    door: { x: 56, y: 124, w: 58, h: 68 },
  },

  // =========================================================================
  // MÀN 8: MÊ CUNG SÀN RỖNG (Disguised Floor + Falling Pillar + PTSD Button Spike!)
  // =========================================================================
  {
    index: 7,
    name: 'Mê cung sàn rỗng',
    subtitle: 'Tưởng hết bẫy nút rồi sao? Nhầm to!',
    hint: 'Vượt chuỗi sàn sập & trụ đá hẹp, rồi phối hợp mở cầu dài cuối cùng.',
    spawns: [
      { x: 42, y: 430 - PLAYER_SIZE },
      { x: 88, y: 430 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm8-start', x: 24, y: 430, w: 128, h: 130, kind: 'wall' },
      // Disguised solid floor #1 (104px wide — jumpable once dropped!)
      {
        id: 'm8-fake-1',
        x: 152,
        y: 430,
        w: 104,
        h: 130,
        kind: 'slider',
        triggerMode: 'proximity',
        triggerX: 196,
        triggerRadius: 34,
        warningDelay: 0.24,
        targetDx: 0,
        targetDy: 155,
        slideSpeed: 560,
      },
      // Tiny Safe Pillar 1
      { id: 'm8-pillar-1', x: 256, y: 430, w: 66, h: 130, kind: 'wall' },
      // Crumble Tile 2 (102px wide)
      {
        id: 'm8-crumble-2',
        x: 322,
        y: 430,
        w: 102,
        h: 22,
        kind: 'crumble',
        triggerDelay: 0.22,
      },
      // Pillar 2: safe dodge ledge on left (424..474 = 50px) + button on right (474..520)
      { id: 'm8-pillar-2', x: 424, y: 430, w: 102, h: 130, kind: 'wall' },
      // Un-cheesable 284px final chasm (526..810)!
      {
        id: 'm8-bridge',
        x: 526,
        y: 430,
        w: 284,
        h: 22,
        kind: 'bridge',
        controlledByButtons: ['m8-btn-mid', 'm8-btn-end'],
        graceDuration: 0.09,
        accentColor: '#D9480F',
      },
      { id: 'm8-right', x: 810, y: 430, w: 126, h: 130, kind: 'wall' },
    ],
    buttons: [
      {
        id: 'm8-btn-mid',
        x: 474,
        y: 418,
        w: 46,
        h: 12,
        color: '#D9480F',
        latch: false,
        targetId: 'm8-bridge',
      },
      {
        id: 'm8-btn-end',
        x: 816,
        y: 418,
        w: 42,
        h: 12,
        color: '#D9480F',
        latch: true,
        targetId: 'm8-bridge',
      },
    ],
    spikes: [
      // Falling ceiling spike directly above Pillar 1!
      {
        id: 'm8-fall-p1',
        x: 268,
        y: 24,
        w: 42,
        h: 26,
        direction: 'down',
        mode: 'falling_troll',
        triggerZone: { x: 256, y: 24, w: 66, h: 420 },
        warningDuration: 0.26,
        fallSpeed: 600,
      },
      // Level 1 PTSD returns when players finally lowered their guard on buttons!
      {
        id: 'm8-btn-betrayal',
        x: 476,
        y: 404,
        w: 42,
        h: 26,
        direction: 'up',
        mode: 'bridge_mid_troll',
        watchBridgeId: 'm8-bridge',
        triggerRatio: 0.54,
        warningDuration: 0.28,
      },
    ],
    key: { x: 840, y: 368 },
    door: { x: 872, y: 362, w: 58, h: 68 },
  },

  // =========================================================================
  // MÀN 9: PHẢN XẠ ÁNH SÁNG (Gate + Ceiling Drop + Moving Spike + Runaway Key + Door Ambush!)
  // =========================================================================
  {
    index: 8,
    name: 'Phản xạ ánh sáng',
    subtitle: 'Mọi thứ trong căn phòng này đều muốn hãm hại hai bạn',
    hint: 'Mở cổng trên cao, vượt cầu dưới mưa gai, rồi cùng chồng đầu bắt chìa khóa!',
    spawns: [
      { x: 48, y: 446 - PLAYER_SIZE },
      { x: 158, y: 446 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm9-start', x: 24, y: 446, w: 256, h: 114, kind: 'wall' },
      // Tall step flush left (446 -> 332 = 114px climb, 104px open jump shaft 148..252!)
      { id: 'm9-step-top', x: 24, y: 332, w: 124, h: 18, kind: 'wall' },
      // Gate wall blocking exit
      {
        id: 'm9-gate',
        x: 252,
        y: 278,
        w: 28,
        h: 168,
        kind: 'gate',
        controlledByButtons: ['m9-btn-gate'],
        retractDy: 170,
        accentColor: '#7C3AED',
      },
      // Un-cheesable 285px central chasm (280..565)
      {
        id: 'm9-bridge',
        x: 280,
        y: 446,
        w: 285,
        h: 22,
        kind: 'bridge',
        controlledByButtons: ['m9-btn-left', 'm9-btn-right'],
        graceDuration: 0.1,
        accentColor: '#0B7285',
      },
      // Right arena (565..936)
      { id: 'm9-right', x: 565, y: 446, w: 371, h: 114, kind: 'wall' },
    ],
    buttons: [
      {
        id: 'm9-btn-gate',
        x: 56,
        y: 320,
        w: 46,
        h: 12,
        color: '#7C3AED',
        latch: true,
        targetId: 'm9-gate',
      },
      {
        id: 'm9-btn-left',
        x: 196,
        y: 434,
        w: 46,
        h: 12,
        color: '#0B7285',
        latch: false,
        targetId: 'm9-bridge',
      },
      {
        id: 'm9-btn-right',
        x: 580,
        y: 434,
        w: 44,
        h: 12,
        color: '#0B7285',
        latch: true,
        targetId: 'm9-bridge',
      },
    ],
    spikes: [
      // Falling ceiling spike right over the open gate threshold (only triggers once passing through open gate!)
      {
        id: 'm9-fall-gate',
        x: 248,
        y: 24,
        w: 44,
        h: 26,
        direction: 'down',
        mode: 'falling_troll',
        triggerZone: { x: 256, y: 260, w: 42, h: 190 },
        warningDuration: 0.24,
        fallSpeed: 600,
      },
      // Falling ceiling spike halfway across the bridge!
      {
        id: 'm9-fall-bridge',
        x: 408,
        y: 24,
        w: 44,
        h: 26,
        direction: 'down',
        mode: 'falling_troll',
        triggerZone: { x: 396, y: 24, w: 68, h: 430 },
        warningDuration: 0.22,
        fallSpeed: 620,
      },
      // Moving ambush spike on Right Arena
      {
        id: 'm9-slide-spike',
        x: 672,
        y: 420,
        w: 42,
        h: 26,
        direction: 'up',
        mode: 'moving_troll',
        triggerZone: { x: 658, y: 315, w: 72, h: 130 },
        warningDuration: 0.14,
        slideDx: 56,
        slideSpeed: 440,
      },
      // Final sneaky pop-up spike right before the Door!
      {
        id: 'm9-door-spike',
        x: 814,
        y: 420,
        w: 40,
        h: 26,
        direction: 'up',
        mode: 'proximity_troll',
        triggerZone: { x: 788, y: 360, w: 80, h: 90 },
        warningDuration: 0.3,
      },
    ],
    // Runaway Key flees straight up (446 -> 294 = 152px -> requires head-stack!)
    key: {
      x: 774,
      y: 400,
      trollMoveTo: {
        x: 750,
        y: 294,
        triggerRadius: 54,
      },
    },
    door: { x: 868, y: 378, w: 58, h: 68 },
  },

  // =========================================================================
  // MÀN 10: ĐỊA NGỤC TÌNH BẠN (THE GRAND LEVEL DEVIL BOSS STAGE!)
  // Combines EVERYTHING: Disguised Fake Floor + 288px Betrayal Bridge +
  // Button Spike + Ceiling Drops + Runaway Sky Key + Runaway Door Finale!
  // =========================================================================
  {
    index: 9,
    name: 'Địa ngục tình bạn',
    subtitle: 'Bài kiểm tra cuối cùng xem hai bạn còn chơi với nhau không',
    hint: 'Tổng hợp mọi cú lừa: sàn giả, cầu phản bội, gai rơi, chìa bay và cửa bỏ chạy!',
    spawns: [
      { x: 40, y: 440 - PLAYER_SIZE },
      { x: 88, y: 440 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm10-start', x: 24, y: 440, w: 132, h: 120, kind: 'wall' },
      // Disguised solid floor #1 (98px wide)
      {
        id: 'm10-fake-1',
        x: 156,
        y: 440,
        w: 98,
        h: 120,
        kind: 'slider',
        triggerMode: 'proximity',
        triggerX: 196,
        triggerRadius: 34,
        warningDelay: 0.24,
        targetDx: 0,
        targetDy: 155,
        slideSpeed: 580,
      },
      // Mid Island (safe dodge 254..318 = 64px, button 318..364)
      { id: 'm10-mid', x: 254, y: 440, w: 122, h: 120, kind: 'wall' },
      // Un-cheesable 288px chasm (376..664)
      {
        id: 'm10-bridge',
        x: 376,
        y: 440,
        w: 288,
        h: 22,
        kind: 'bridge',
        controlledByButtons: ['m10-btn-1', 'm10-btn-2'],
        graceDuration: 0.08,
        accentColor: '#D9480F',
      },
      // Seamless Right Platform (664..936) — hides the Runaway Door ambush spike!
      { id: 'm10-right', x: 664, y: 440, w: 272, h: 120, kind: 'wall' },
    ],
    buttons: [
      {
        id: 'm10-btn-1',
        x: 318,
        y: 428,
        w: 46,
        h: 12,
        color: '#D9480F',
        latch: false,
        targetId: 'm10-bridge',
      },
      {
        id: 'm10-btn-2',
        x: 672,
        y: 428,
        w: 44,
        h: 12,
        color: '#D9480F',
        latch: true,
        targetId: 'm10-bridge',
      },
    ],
    spikes: [
      // Betrayal button spike at 50% of the bridge!
      {
        id: 'm10-btn-spike',
        x: 320,
        y: 414,
        w: 42,
        h: 26,
        direction: 'up',
        mode: 'bridge_mid_troll',
        watchBridgeId: 'm10-bridge',
        triggerRatio: 0.5,
        warningDuration: 0.28,
      },
      // Falling ceiling spike over the second half of the bridge!
      {
        id: 'm10-fall-bridge',
        x: 540,
        y: 24,
        w: 44,
        h: 26,
        direction: 'down',
        mode: 'falling_troll',
        triggerZone: { x: 528, y: 24, w: 68, h: 420 },
        warningDuration: 0.24,
        fallSpeed: 620,
      },
      // Hidden ambush spike pops straight out of the flat floor when chasing the Runaway Door!
      {
        id: 'm10-pit-spike',
        x: 798,
        y: 414,
        w: 36,
        h: 26,
        direction: 'up',
        mode: 'proximity_troll',
        triggerZone: { x: 796, y: 370, w: 48, h: 72 },
      },
      // Final insult: falling ceiling spike over the final landing edge!
      {
        id: 'm10-fall-final',
        x: 826,
        y: 24,
        w: 42,
        h: 26,
        direction: 'down',
        mode: 'falling_troll',
        triggerZone: { x: 816, y: 24, w: 64, h: 420 },
        warningDuration: 0.26,
        fallSpeed: 600,
      },
    ],
    // Runaway Key shoots sky-high (440 -> 288 = 152px -> requires 2-player head-stack!)
    key: {
      x: 766,
      y: 392,
      trollMoveTo: {
        x: 738,
        y: 288,
        triggerRadius: 50,
      },
    },
    // Runaway Door zips +138px across the mini spike pit to x=872!
    door: {
      x: 734,
      y: 372,
      w: 58,
      h: 68,
      trollSlideDx: 138,
      trollWarningDuration: 0.26,
    },
  },
];

export const LEVELS: LevelDef[] = [
  ...CHAPTER_1_LEVELS,
  ...CHAPTER_2_LEVELS,
  ...CHAPTER_3_LEVELS,
  ...CHAPTER_4_LEVELS,
  ...CHAPTER_5_LEVELS,
];
