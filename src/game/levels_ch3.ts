import { LevelDef, PLAYER_SIZE, WORLD_H, WORLD_W } from './types';

const FRAME_WALLS = () => [
  { id: 'frame-top', x: 0, y: 0, w: WORLD_W, h: 24, kind: 'wall' as const },
  { id: 'frame-left', x: 0, y: 24, w: 24, h: WORLD_H - 24, kind: 'wall' as const },
  { id: 'frame-right', x: WORLD_W - 24, y: 24, w: 24, h: WORLD_H - 24, kind: 'wall' as const },
];

// =========================================================================
// CHƯƠNG 3 (MÀN 21–30): HOÁN ĐỔI KHÔNG GIAN
// Signature Mechanic: Instant Position Swap (Space) + Color-Locked Red (P1) / Blue (P2) Platforms!
// =========================================================================
export const CHAPTER_3_LEVELS: LevelDef[] = [
  // MÀN 21: HOÁN ĐỔI NHẬP MÔN (Pure Red P1 Bridge -> Space Swap ferries P2 across!)
  {
    index: 20,
    name: 'Hoán đổi nhập môn',
    subtitle: 'Bấm Space để đổi vị trí tức thì — sàn Đỏ chỉ dành cho P1!',
    hint: 'P1 Đỏ chạy qua sàn Đỏ sang bờ phải -> bấm Space đổi P2 qua -> P1 đi qua lần nữa!',
    allowSwap: true,
    spawns: [
      { x: 52, y: 430 - PLAYER_SIZE },
      { x: 106, y: 430 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm21-l', x: 24, y: 430, w: 226, h: 130, kind: 'wall' },
      // 330px Red-only bridge: P2 Blue falls straight through!
      { id: 'm21-red', x: 250, y: 430, w: 330, h: 24, kind: 'wall', ownerId: 0 },
      { id: 'm21-r', x: 580, y: 430, w: 356, h: 130, kind: 'wall' },
    ],
    buttons: [],
    spikes: [
      { id: 'm21-s1', x: 686, y: 404, w: 42, h: 26, direction: 'up', mode: 'moving_troll', triggerZone: { x: 672, y: 310, w: 72, h: 125 }, warningDuration: 0.14, slideDx: 56, slideSpeed: 430 },
    ],
    key: { x: 414, y: 382 },
    door: { x: 864, y: 362, w: 58, h: 68 },
  },

  // MÀN 22: ĐỎ ĐƯA XANH, XANH ĐƯA ĐỎ (Two-stage alternating Red & Blue relay!)
  {
    index: 21,
    name: 'Đỏ đưa Xanh, Xanh đưa Đỏ',
    subtitle: 'Vực 1 của Đỏ, vực 2 của Xanh — đổi chỗ luân phiên để qua!',
    hint: 'P1 đưa P2 qua vực Đỏ tới đảo giữa, rồi P2 đưa P1 qua vực Xanh về cửa!',
    allowSwap: true,
    spawns: [
      { x: 40, y: 436 - PLAYER_SIZE },
      { x: 86, y: 436 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm22-l', x: 24, y: 436, w: 126, h: 124, kind: 'wall' },
      { id: 'm22-red', x: 150, y: 436, w: 280, h: 22, kind: 'wall', ownerId: 0 },
      { id: 'm22-mid', x: 430, y: 436, w: 112, h: 124, kind: 'wall' },
      { id: 'm22-blue', x: 542, y: 436, w: 280, h: 22, kind: 'wall', ownerId: 1 },
      { id: 'm22-r', x: 822, y: 436, w: 114, h: 124, kind: 'wall' },
    ],
    buttons: [],
    spikes: [
      { id: 'm22-f1', x: 268, y: 24, w: 42, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 256, y: 24, w: 66, h: 420 }, warningDuration: 0.24, fallSpeed: 600 },
      { id: 'm22-f2', x: 662, y: 24, w: 42, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 650, y: 24, w: 66, h: 420 }, warningDuration: 0.24, fallSpeed: 620 },
    ],
    key: { x: 486, y: 386 },
    door: { x: 872, y: 368, w: 58, h: 68 },
  },

  // MÀN 23: CHUYẾN TÀU KHÓA MÀU (Red Mover 1 + Blue Mover 2 across huge sky abyss!)
  {
    index: 22,
    name: 'Chuyến tàu khóa màu',
    subtitle: 'Tàu Đỏ chỉ chở P1, tàu Xanh chỉ chở P2 — nhớ bấm Space đúng lúc!',
    hint: 'P1 đi tàu Đỏ sang đảo giữa đổi chỗ P2, rồi P2 đi tàu Xanh chở nhau qua bờ phải!',
    allowSwap: true,
    spawns: [
      { x: 42, y: 430 - PLAYER_SIZE },
      { x: 92, y: 430 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm23-l', x: 24, y: 430, w: 156, h: 130, kind: 'wall' },
      { id: 'm23-m1', x: 194, y: 426, w: 110, h: 22, kind: 'mover', ownerId: 0, moveDx: 120, moveDy: 0, period: 3.8, phase: 0 },
      { id: 'm23-mid', x: 440, y: 426, w: 80, h: 134, kind: 'wall' },
      { id: 'm23-m2', x: 536, y: 426, w: 110, h: 22, kind: 'mover', ownerId: 1, moveDx: 120, moveDy: 0, period: 3.8, phase: 1.9 },
      { id: 'm23-a1', x: 294, y: 280, w: 48, h: 28, kind: 'wall' },
      { id: 'm23-a2', x: 636, y: 280, w: 48, h: 28, kind: 'wall' },
      { id: 'm23-r', x: 782, y: 430, w: 154, h: 130, kind: 'wall' },
    ],
    buttons: [],
    spikes: [
      { id: 'm23-s1', x: 298, y: 308, w: 40, h: 24, direction: 'down', mode: 'static' },
      { id: 'm23-s2', x: 640, y: 308, w: 40, h: 24, direction: 'down', mode: 'static' },
      { id: 'm23-fmid', x: 458, y: 24, w: 44, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 446, y: 24, w: 68, h: 410 }, warningDuration: 0.26, fallSpeed: 600 },
    ],
    key: { x: 480, y: 378 },
    door: { x: 866, y: 362, w: 58, h: 68 },
  },

  // MÀN 24: THÁP HOÁN ĐỔI (Color-locked Blue stairs up to high Key & Gate button!)
  {
    index: 23,
    name: 'Tháp cầu thang Xanh',
    subtitle: 'Bậc thang Xanh dẫn lên tầng 2 — P2 leo mở cổng hay Space cứu bồ?',
    hint: 'P2 leo bậc Xanh mở cổng và nhặt chìa trên cao; có thể bấm Space đổi chỗ bất cứ lúc nào!',
    allowSwap: true,
    spawns: [
      { x: 48, y: 462 - PLAYER_SIZE },
      { x: 102, y: 462 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm24-bot-l', x: 24, y: 462, w: 420, h: 98, kind: 'wall' },
      { id: 'm24-gate', x: 416, y: 304, w: 28, h: 158, kind: 'gate', controlledByButtons: ['m24-btn-top'], retractDy: 160, accentColor: '#7C3AED' },
      { id: 'm24-bot-r', x: 444, y: 462, w: 492, h: 98, kind: 'wall' },
      // Blue-only stair steps (462 -> 384 -> 306 -> 268, each <= 78px jump!)
      { id: 'm24-bs1', x: 186, y: 384, w: 86, h: 20, kind: 'wall', ownerId: 1 },
      { id: 'm24-bs2', x: 286, y: 312, w: 86, h: 20, kind: 'wall', ownerId: 1 },
      { id: 'm24-top', x: 384, y: 256, w: 186, h: 20, kind: 'wall' },
      { id: 'm24-red-sky', x: 570, y: 256, w: 118, h: 20, kind: 'wall', ownerId: 0 },
      { id: 'm24-top-r', x: 688, y: 256, w: 146, h: 20, kind: 'wall' },
    ],
    buttons: [
      { id: 'm24-btn-top', x: 412, y: 244, w: 48, h: 12, color: '#7C3AED', latch: true, targetId: 'm24-gate' },
    ],
    spikes: [
      { id: 'm24-s1', x: 492, y: 230, w: 42, h: 26, direction: 'up', mode: 'proximity_troll', triggerZone: { x: 470, y: 175, w: 86, h: 86 }, warningDuration: 0.3 },
      { id: 'm24-s2', x: 580, y: 436, w: 42, h: 26, direction: 'up', mode: 'moving_troll', triggerZone: { x: 566, y: 345, w: 72, h: 120 }, warningDuration: 0.14, slideDx: 58, slideSpeed: 440 },
      { id: 'm24-f3', x: 774, y: 24, w: 42, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 762, y: 280, w: 66, h: 186 }, warningDuration: 0.24, fallSpeed: 620 },
    ],
    key: { x: 752, y: 210 },
    door: { x: 866, y: 394, w: 58, h: 68 },
  },

  // MÀN 25: ĐUỔI BẮT KHÔNG GIAN (Red/Blue alternating stepping blocks + Runaway Key!)
  {
    index: 24,
    name: 'Đuổi bắt không gian',
    subtitle: 'Sàn Đỏ rồi lại sàn Xanh giữa vực — đổi chỗ nhịp nhàng giữa không trung!',
    hint: 'P1 nhảy lên sàn Đỏ, bấm Space cho P2 nhảy tiếp sang bờ phải, rồi đón P1 sang!',
    allowSwap: true,
    spawns: [
      { x: 44, y: 436 - PLAYER_SIZE },
      { x: 94, y: 436 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm25-l', x: 24, y: 436, w: 166, h: 124, kind: 'wall' },
      // 310px abyss with Red safe pad + Blue safe pad + universal center island!
      { id: 'm25-red1', x: 236, y: 436, w: 120, h: 22, kind: 'wall', ownerId: 0 },
      { id: 'm25-blue1', x: 400, y: 436, w: 120, h: 22, kind: 'wall', ownerId: 1 },
      { id: 'm25-r', x: 566, y: 436, w: 370, h: 124, kind: 'wall' },
      // Latchable rescue bridge unlocked once someone reaches the right cliff!
      { id: 'm25-rescue', x: 190, y: 436, w: 376, h: 20, kind: 'bridge', controlledByButtons: ['m25-btn-r'], graceDuration: 0.1, accentColor: '#0B7285' },
    ],
    buttons: [
      { id: 'm25-btn-r', x: 586, y: 424, w: 46, h: 12, color: '#0B7285', latch: true, targetId: 'm25-rescue' },
    ],
    spikes: [
      { id: 'm25-f1', x: 438, y: 24, w: 44, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 426, y: 24, w: 68, h: 416 }, warningDuration: 0.24, fallSpeed: 600 },
      { id: 'm25-s2', x: 752, y: 410, w: 42, h: 26, direction: 'up', mode: 'moving_troll', triggerZone: { x: 738, y: 315, w: 72, h: 125 }, warningDuration: 0.14, slideDx: -56, slideSpeed: 440 },
    ],
    key: {
      x: 704,
      y: 388,
      trollMoveTo: { x: 688, y: 284, triggerRadius: 56 },
    },
    door: { x: 866, y: 368, w: 58, h: 68 },
  },

  // MÀN 26: LỘN NGƯỢC ĐƯỜNG VỀ (Key far right, Door upper left — Blue Lift + Red Sky Bridge!)
  {
    index: 25,
    name: 'Lộn ngược đường về',
    subtitle: 'Bấm Space để dịch chuyển thẳng từ góc phải về cửa bên trái!',
    hint: 'Một người đứng đợi sẵn ở cửa trên trái, người kia lấy chìa rồi bấm Space đổi chỗ!',
    allowSwap: true,
    spawns: [
      { x: 48, y: 456 - PLAYER_SIZE },
      { x: 102, y: 456 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm26-bot', x: 24, y: 456, w: 912, h: 104, kind: 'wall' },
      // Blue-only lift up to top right
      { id: 'm26-lift', x: 760, y: 446, w: 96, h: 22, kind: 'mover', ownerId: 1, moveDx: 0, moveDy: -222, period: 4.6, phase: 0 },
      { id: 'm26-tr', x: 586, y: 224, w: 158, h: 20, kind: 'wall' },
      // Red-only sky bridge back left! (P2 swaps P1 onto top-right -> P1 runs across Red sky bridge to Door!)
      { id: 'm26-sky-red', x: 216, y: 224, w: 370, h: 20, kind: 'wall', ownerId: 0 },
      { id: 'm26-tl', x: 24, y: 224, w: 192, h: 22, kind: 'wall' },
    ],
    buttons: [],
    spikes: [
      { id: 'm26-bs1', x: 320, y: 430, w: 42, h: 26, direction: 'up', mode: 'moving_troll', triggerZone: { x: 306, y: 335, w: 72, h: 125 }, warningDuration: 0.14, slideDx: 58, slideSpeed: 440 },
      { id: 'm26-bs2', x: 560, y: 430, w: 42, h: 26, direction: 'up', mode: 'proximity_troll', triggerZone: { x: 536, y: 370, w: 86, h: 90 }, warningDuration: 0.3 },
      { id: 'm26-ts1', x: 382, y: 24, w: 42, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 370, y: 24, w: 66, h: 210 }, warningDuration: 0.24, fallSpeed: 560 },
      { id: 'm26-ts2', x: 152, y: 24, w: 42, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 140, y: 24, w: 66, h: 210 }, warningDuration: 0.24, fallSpeed: 560 },
    ],
    key: { x: 890, y: 408 },
    door: { x: 54, y: 156, w: 58, h: 68 },
  },

  // MÀN 27: TẦNG THƯỢNG HOÁN ĐỔI (Blue Step Up + Runaway Door across Red Bridge over spike pit!)
  {
    index: 26,
    name: 'Tầng thượng bất ổn',
    subtitle: 'Leo bậc Xanh lên tầng cao, nhặt chìa và đuổi theo cánh cửa bỏ chạy!',
    hint: 'P2 leo bậc Xanh rồi bấm Space kéo P1 lên — cẩn thận cú lật mặt của cánh cửa!',
    allowSwap: true,
    spawns: [
      { x: 50, y: 440 - PLAYER_SIZE },
      { x: 102, y: 440 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm27-bot', x: 24, y: 440, w: 280, h: 120, kind: 'wall' },
      { id: 'm27-bstep', x: 204, y: 376, w: 92, h: 20, kind: 'wall', ownerId: 1 },
      { id: 'm27-top', x: 304, y: 324, w: 632, h: 236, kind: 'wall' },
    ],
    buttons: [],
    spikes: [
      { id: 'm27-s1', x: 464, y: 298, w: 42, h: 26, direction: 'up', mode: 'moving_troll', triggerZone: { x: 450, y: 210, w: 72, h: 120 }, warningDuration: 0.14, slideDx: 56, slideSpeed: 440 },
      { id: 'm27-pits', x: 754, y: 298, w: 40, h: 26, direction: 'up', mode: 'proximity_troll', triggerZone: { x: 748, y: 254, w: 54, h: 72 } },
      { id: 'm27-fall', x: 806, y: 24, w: 42, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 794, y: 24, w: 66, h: 310 }, warningDuration: 0.24, fallSpeed: 600 },
    ],
    key: { x: 610, y: 276 },
    door: { x: 682, y: 256, w: 58, h: 68, trollSlideDx: 178, trollWarningDuration: 0.26 },
  },

  // MÀN 28: ĐƯỜNG BAY ĐỎ XANH (Red Diagonal Mover + Gate + Runaway Sky Key!)
  {
    index: 27,
    name: 'Đường bay xiên chéo',
    subtitle: 'Bục bay chéo chỉ chở P1 Đỏ — bấm Space để đón P2 sang bờ cao!',
    hint: 'Mở cổng trên cao, P1 cưỡi bục Đỏ sang bờ phải rồi bấm Space đổi chỗ đón P2!',
    allowSwap: true,
    spawns: [
      { x: 46, y: 454 - PLAYER_SIZE },
      { x: 152, y: 454 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm28-l', x: 24, y: 454, w: 236, h: 106, kind: 'wall' },
      { id: 'm28-sh', x: 24, y: 338, w: 112, h: 18, kind: 'wall' },
      { id: 'm28-gate', x: 232, y: 284, w: 28, h: 170, kind: 'gate', controlledByButtons: ['m28-btn'], retractDy: 172, accentColor: '#7C3AED' },
      // Red-only diagonal mover: P1 rides across, swaps P2 over, then P1 rides across again!
      { id: 'm28-diag', x: 276, y: 446, w: 108, h: 22, kind: 'mover', ownerId: 0, moveDx: 192, moveDy: -120, period: 4.4, phase: 0 },
      { id: 'm28-r', x: 590, y: 326, w: 346, h: 234, kind: 'wall' },
    ],
    buttons: [
      { id: 'm28-btn', x: 54, y: 326, w: 46, h: 12, color: '#7C3AED', latch: true, targetId: 'm28-gate' },
    ],
    spikes: [
      { id: 'm28-f1', x: 396, y: 24, w: 42, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 384, y: 24, w: 66, h: 420 }, warningDuration: 0.24, fallSpeed: 600 },
      { id: 'm28-s2', x: 650, y: 300, w: 42, h: 26, direction: 'up', mode: 'proximity_troll', triggerZone: { x: 626, y: 240, w: 86, h: 90 }, warningDuration: 0.3 },
    ],
    key: {
      x: 774,
      y: 278,
      trollMoveTo: { x: 758, y: 176, triggerRadius: 54 },
    },
    door: { x: 866, y: 258, w: 58, h: 68 },
  },

  // MÀN 29: PHÁO ĐÀI HOÁN ĐỔI (Blue Mover under Overhead Spike + Crumble Finale!)
  {
    index: 28,
    name: 'Pháo đài hoán đổi',
    subtitle: 'Bục Xanh chở P2 qua gai treo — đổi chỗ nhịp nhàng trước khi gạch vỡ!',
    hint: 'P2 đưa P1 sang đảo giữa bằng Space, rồi chạy nhảy nhanh qua gạch nứt về đích!',
    allowSwap: true,
    spawns: [
      { x: 44, y: 436 - PLAYER_SIZE },
      { x: 92, y: 436 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm29-l', x: 24, y: 436, w: 156, h: 124, kind: 'wall' },
      { id: 'm29-m1', x: 196, y: 432, w: 108, h: 22, kind: 'mover', ownerId: 1, moveDx: 156, moveDy: 0, period: 4.0, phase: 0 },
      { id: 'm29-a1', x: 312, y: 290, w: 50, h: 26, kind: 'wall' },
      { id: 'm29-mid', x: 476, y: 436, w: 88, h: 124, kind: 'wall' },
      { id: 'm29-c1', x: 564, y: 436, w: 96, h: 22, kind: 'crumble', triggerDelay: 0.26 },
      { id: 'm29-r1', x: 660, y: 436, w: 80, h: 124, kind: 'wall' },
      { id: 'm29-c2', x: 740, y: 436, w: 86, h: 22, kind: 'crumble', triggerDelay: 0.26 },
      { id: 'm29-r2', x: 826, y: 436, w: 110, h: 124, kind: 'wall' },
    ],
    buttons: [],
    spikes: [
      { id: 'm29-oh1', x: 316, y: 316, w: 42, h: 24, direction: 'down', mode: 'static' },
      { id: 'm29-f1', x: 498, y: 24, w: 42, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 486, y: 24, w: 66, h: 416 }, warningDuration: 0.24, fallSpeed: 620 },
      { id: 'm29-f2', x: 678, y: 24, w: 42, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 666, y: 24, w: 66, h: 416 }, warningDuration: 0.24, fallSpeed: 620 },
    ],
    key: { x: 612, y: 384 },
    door: { x: 868, y: 368, w: 58, h: 68 },
  },

  // MÀN 30: TRÙM CHƯƠNG 3 — THÁP HOÁN ĐỔI QUỶ VƯƠNG
  {
    index: 29,
    name: 'Tháp Hoán Đổi Quỷ Vương',
    subtitle: 'Trùm Chương 3: Thang máy Đỏ, cầu Xanh trên trời và chìa khóa bỏ trốn!',
    hint: 'P1 đi thang Đỏ lên đảo giữa đổi chỗ P2 -> P2 qua cầu Xanh đưa P1 sang cửa!',
    allowSwap: true,
    spawns: [
      { x: 46, y: 460 - PLAYER_SIZE },
      { x: 152, y: 460 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm30-l', x: 24, y: 460, w: 236, h: 100, kind: 'wall' },
      { id: 'm30-sh', x: 24, y: 344, w: 110, h: 18, kind: 'wall' },
      { id: 'm30-gate', x: 232, y: 290, w: 28, h: 170, kind: 'gate', controlledByButtons: ['m30-b-gate'], retractDy: 172, accentColor: '#7C3AED' },
      // Red-only vertical lift up to upper mid landing!
      { id: 'm30-lift', x: 274, y: 452, w: 90, h: 22, kind: 'mover', ownerId: 0, moveDx: 0, moveDy: -176, period: 4.2, phase: 0 },
      { id: 'm30-mid', x: 380, y: 276, w: 96, h: 22, kind: 'wall' },
      // Blue-only sky bridge across 280px chasm!
      { id: 'm30-blue-sky', x: 476, y: 276, w: 280, h: 22, kind: 'wall', ownerId: 1 },
      { id: 'm30-r', x: 756, y: 276, w: 180, h: 22, kind: 'wall' },
    ],
    buttons: [
      { id: 'm30-b-gate', x: 54, y: 332, w: 46, h: 12, color: '#7C3AED', latch: true, targetId: 'm30-gate' },
    ],
    spikes: [
      { id: 'm30-fall1', x: 536, y: 24, w: 44, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 524, y: 24, w: 68, h: 260 }, warningDuration: 0.24, fallSpeed: 580 },
      { id: 'm30-fall2', x: 660, y: 24, w: 44, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 648, y: 24, w: 68, h: 260 }, warningDuration: 0.24, fallSpeed: 600 },
    ],
    key: {
      x: 842,
      y: 228,
      trollMoveTo: { x: 834, y: 128, triggerRadius: 52 },
    },
    door: { x: 874, y: 208, w: 58, h: 68 },
  },
];
