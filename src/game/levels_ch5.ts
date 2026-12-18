import { LevelDef, PLAYER_SIZE, WORLD_H, WORLD_W } from './types';

const FRAME_WALLS = () => [
  { id: 'frame-top', x: 0, y: 0, w: WORLD_W, h: 24, kind: 'wall' as const },
  { id: 'frame-left', x: 0, y: 24, w: 24, h: WORLD_H - 24, kind: 'wall' as const },
  { id: 'frame-right', x: WORLD_W - 24, y: 24, w: 24, h: WORLD_H - 24, kind: 'wall' as const },
];

// =========================================================================
// CHƯƠNG 5 (MÀN 41–50): ĐỊA NGỤC TÌNH BẠN (ALL-STARS + ICE + WIND + INVERT CURSE!)
// =========================================================================
export const CHAPTER_5_LEVELS: LevelDef[] = [
  // MÀN 41: ĐƯỜNG BĂNG PHẢN BỘI (Slippery Ice + Gate + Betrayal Bridge!)
  {
    index: 40,
    name: 'Đường băng phản bội',
    subtitle: 'Sàn băng trơn trượt — phanh không kịp là trượt thẳng vào gai!',
    hint: 'Kiểm soát đà trượt trên băng, mở cổng, vượt cầu phản bội và bắt chìa bay!',
    spawns: [
      { x: 46, y: 446 - PLAYER_SIZE },
      { x: 152, y: 446 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm41-l', x: 24, y: 446, w: 246, h: 114, kind: 'ice' },
      { id: 'm41-sh', x: 24, y: 330, w: 112, h: 18, kind: 'wall' },
      { id: 'm41-gate', x: 242, y: 276, w: 28, h: 170, kind: 'gate', controlledByButtons: ['m41-b-gate'], retractDy: 172, accentColor: '#7C3AED' },
      { id: 'm41-bridge', x: 270, y: 446, w: 290, h: 22, kind: 'bridge', controlledByButtons: ['m41-b-l', 'm41-b-r'], graceDuration: 0.08, accentColor: '#D9480F' },
      { id: 'm41-r', x: 560, y: 446, w: 376, h: 114, kind: 'ice' },
    ],
    buttons: [
      { id: 'm41-b-gate', x: 54, y: 318, w: 46, h: 12, color: '#7C3AED', latch: true, targetId: 'm41-gate' },
      { id: 'm41-b-l', x: 186, y: 434, w: 46, h: 12, color: '#D9480F', latch: false, targetId: 'm41-bridge' },
      { id: 'm41-b-r', x: 582, y: 434, w: 46, h: 12, color: '#D9480F', latch: true, targetId: 'm41-bridge' },
    ],
    spikes: [
      { id: 'm41-s-btn', x: 188, y: 420, w: 42, h: 26, direction: 'up', mode: 'bridge_mid_troll', watchBridgeId: 'm41-bridge', triggerRatio: 0.52, warningDuration: 0.26 },
      { id: 'm41-fall', x: 406, y: 24, w: 44, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 394, y: 24, w: 68, h: 430 }, warningDuration: 0.22, fallSpeed: 640 },
      { id: 'm41-slide', x: 678, y: 420, w: 42, h: 26, direction: 'up', mode: 'moving_troll', triggerZone: { x: 664, y: 325, w: 72, h: 125 }, warningDuration: 0.14, slideDx: 56, slideSpeed: 450 },
    ],
    key: { x: 786, y: 398, trollMoveTo: { x: 770, y: 294, triggerRadius: 54 } },
    door: { x: 868, y: 378, w: 58, h: 68 },
  },

  // MÀN 42: LÒ XO NGƯỢC CHIỀU (Bounce Pad + Gravity Orb + Ice + Runaway Door!)
  {
    index: 41,
    name: 'Lò xo địa ngục',
    subtitle: 'Bật lò xo lên sàn băng, vượt gạch vỡ rồi đuổi cửa qua hố gai!',
    hint: 'Nhảy lò xo lên tầng cao đóng băng, kiểm soát đà trượt để không lao xuống hố gai!',
    spawns: [
      { x: 44, y: 464 - PLAYER_SIZE },
      { x: 96, y: 464 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm42-start', x: 24, y: 464, w: 236, h: 96, kind: 'wall' },
      { id: 'm42-b1', x: 186, y: 442, w: 66, h: 22, kind: 'bounce', bounceVel: 700 },
      { id: 'm42-t1', x: 294, y: 280, w: 188, h: 24, kind: 'ice' },
      { id: 'm42-c1', x: 482, y: 280, w: 96, h: 22, kind: 'crumble', triggerDelay: 0.22 },
      { id: 'm42-t2', x: 578, y: 280, w: 252, h: 24, kind: 'ice' },
      { id: 'm42-t3', x: 830, y: 280, w: 106, h: 24, kind: 'wall' },
    ],
    buttons: [],
    spikes: [
      { id: 'm42-f1', x: 392, y: 24, w: 42, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 380, y: 24, w: 66, h: 264 }, warningDuration: 0.22, fallSpeed: 600 },
      { id: 'm42-s1', x: 612, y: 254, w: 42, h: 26, direction: 'up', mode: 'moving_troll', triggerZone: { x: 598, y: 160, w: 72, h: 120 }, warningDuration: 0.14, slideDx: 52, slideSpeed: 450 },
      { id: 'm42-pits', x: 788, y: 254, w: 38, h: 26, direction: 'up', mode: 'proximity_troll', triggerZone: { x: 784, y: 210, w: 50, h: 72 } },
      { id: 'm42-f2', x: 838, y: 24, w: 42, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 826, y: 24, w: 66, h: 264 }, warningDuration: 0.24, fallSpeed: 600 },
    ],
    key: { x: 678, y: 232 },
    door: { x: 722, y: 212, w: 58, h: 68, trollSlideDx: 146, trollWarningDuration: 0.25 },
  },

  // MÀN 43: BÃO TỐ TÀNG HÌNH (Strong Headwind + Disguised 300px Collapsing Floor!)
  {
    index: 42,
    name: 'Bão tố tàng hình',
    subtitle: 'Gió giật thổi ngược chiều — cẩn thận đường thẳng phía trước!',
    hint: 'Gió đang thổi mạnh về bên trái! Nhớ giữ tiến khi nhảy và cẩn thận mặt đất!',
    windForce: -135,
    spawns: [
      { x: 46, y: 428 - PLAYER_SIZE },
      { x: 96, y: 428 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm43-l', x: 24, y: 428, w: 416, h: 132, kind: 'wall' },
      { id: 'm43-sh', x: 266, y: 308, w: 136, h: 18, kind: 'wall' },
      {
        id: 'm43-fake',
        x: 440,
        y: 428,
        w: 300,
        h: 132,
        kind: 'slider',
        triggerMode: 'proximity',
        triggerX: 492,
        triggerRadius: 36,
        warningDelay: 0.24,
        targetDx: 0,
        targetDy: 160,
        slideSpeed: 580,
      },
      {
        id: 'm43-bridge',
        x: 440,
        y: 428,
        w: 300,
        h: 22,
        kind: 'bridge',
        controlledByButtons: ['m43-b-sh', 'm43-b-r'],
        graceDuration: 0.08,
        accentColor: '#D9480F',
        revealAfterPlatformId: 'm43-fake',
      },
      { id: 'm43-r', x: 740, y: 428, w: 196, h: 132, kind: 'wall' },
    ],
    buttons: [
      { id: 'm43-b-sh', x: 280, y: 296, w: 46, h: 12, color: '#D9480F', latch: false, targetId: 'm43-bridge', revealAfterPlatformId: 'm43-fake' },
      { id: 'm43-b-r', x: 754, y: 416, w: 46, h: 12, color: '#D9480F', latch: true, targetId: 'm43-bridge', revealAfterPlatformId: 'm43-fake' },
    ],
    spikes: [
      { id: 'm43-key-s', x: 354, y: 282, w: 42, h: 26, direction: 'up', mode: 'proximity_troll', triggerZone: { x: 336, y: 220, w: 70, h: 90 }, warningDuration: 0.28 },
      { id: 'm43-f1', x: 520, y: 24, w: 42, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 508, y: 24, w: 66, h: 416 }, warningDuration: 0.22, fallSpeed: 640 },
      { id: 'm43-f2', x: 646, y: 24, w: 42, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 634, y: 24, w: 66, h: 416 }, warningDuration: 0.22, fallSpeed: 640 },
      { id: 'm43-r-amb', x: 812, y: 402, w: 40, h: 26, direction: 'up', mode: 'proximity_troll', triggerZone: { x: 790, y: 340, w: 80, h: 90 }, warningDuration: 0.3 },
    ],
    key: { x: 374, y: 262 },
    door: { x: 868, y: 360, w: 58, h: 68 },
  },

  // MÀN 44: HOÁN ĐỔI GIỮA BÃO (Space Swap + Color-Locked Sky Movers + Gusting Wind!)
  {
    index: 43,
    name: 'Hoán đổi giữa bão',
    subtitle: 'Gió đổi chiều liên tục giữa bục bay Đỏ & Xanh — bấm Space chuẩn xác!',
    hint: 'P1 đi bục Đỏ sang đảo giữa đổi chỗ P2, rồi P2 đi bục Xanh đón nhau về đích!',
    allowSwap: true,
    windForce: 155,
    windPeriod: 6.0,
    spawns: [
      { x: 46, y: 446 - PLAYER_SIZE },
      { x: 100, y: 446 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm44-start', x: 24, y: 446, w: 186, h: 114, kind: 'wall' },
      { id: 'm44-step', x: 126, y: 388, w: 84, h: 18, kind: 'bridge', controlledByButtons: ['m44-btn'], graceDuration: 0.1, accentColor: '#0B7285' },
      { id: 'm44-t1', x: 210, y: 330, w: 112, h: 230, kind: 'wall' },
      { id: 'm44-m1', x: 338, y: 326, w: 104, h: 22, kind: 'mover', ownerId: 0, moveDx: 106, moveDy: 0, period: 3.8, phase: 0 },
      { id: 'm44-mid', x: 558, y: 326, w: 68, h: 24, kind: 'wall' },
      { id: 'm44-m2', x: 640, y: 326, w: 104, h: 22, kind: 'mover', ownerId: 1, moveDx: 68, moveDy: -64, period: 3.8, phase: 1.8 },
      { id: 'm44-end', x: 816, y: 262, w: 120, h: 298, kind: 'wall' },
    ],
    buttons: [
      { id: 'm44-btn', x: 236, y: 318, w: 46, h: 12, color: '#0B7285', latch: true, targetId: 'm44-step' },
    ],
    spikes: [
      { id: 'm44-f1', x: 422, y: 24, w: 42, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 410, y: 24, w: 66, h: 315 }, warningDuration: 0.22, fallSpeed: 620 },
      { id: 'm44-f2', x: 572, y: 24, w: 42, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 560, y: 24, w: 66, h: 315 }, warningDuration: 0.22, fallSpeed: 620 },
      { id: 'm44-f3', x: 822, y: 24, w: 42, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 810, y: 24, w: 66, h: 250 }, warningDuration: 0.24, fallSpeed: 620 },
    ],
    key: { x: 592, y: 278 },
    door: { x: 868, y: 194, w: 58, h: 68 },
  },

  // MÀN 45: DÂY BĂNG TỬ THẦN (Tether Rope + Ice Pillars + Betrayal Bridge!)
  {
    index: 44,
    name: 'Dây băng tử thần',
    subtitle: 'Bị buộc dây chung trên mặt băng trơn — 1 người trượt là 2 người đi!',
    hint: 'Phanh thật sớm trên trụ băng, né sàn giả rồi giữ cầu dài dưới mưa gai!',
    ropeLength: 425,
    spawns: [
      { x: 36, y: 436 - PLAYER_SIZE },
      { x: 76, y: 436 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm45-s', x: 24, y: 436, w: 112, h: 124, kind: 'ice' },
      { id: 'm45-f1', x: 136, y: 436, w: 96, h: 124, kind: 'slider', triggerMode: 'proximity', triggerX: 174, triggerRadius: 32, warningDelay: 0.22, targetDx: 0, targetDy: 155, slideSpeed: 580 },
      { id: 'm45-p1', x: 232, y: 436, w: 68, h: 124, kind: 'ice' },
      { id: 'm45-c1', x: 300, y: 436, w: 96, h: 22, kind: 'crumble', triggerDelay: 0.22 },
      { id: 'm45-p2', x: 396, y: 436, w: 112, h: 124, kind: 'wall' },
      { id: 'm45-bridge', x: 508, y: 436, w: 286, h: 22, kind: 'bridge', controlledByButtons: ['m45-b1', 'm45-b2'], graceDuration: 0.08, accentColor: '#D9480F' },
      { id: 'm45-r', x: 794, y: 436, w: 142, h: 124, kind: 'ice' },
    ],
    buttons: [
      { id: 'm45-b1', x: 454, y: 424, w: 46, h: 12, color: '#D9480F', latch: false, targetId: 'm45-bridge' },
      { id: 'm45-b2', x: 804, y: 424, w: 42, h: 12, color: '#D9480F', latch: true, targetId: 'm45-bridge' },
    ],
    spikes: [
      { id: 'm45-fall1', x: 244, y: 24, w: 42, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 232, y: 24, w: 68, h: 420 }, warningDuration: 0.24, fallSpeed: 640 },
      { id: 'm45-btn-s', x: 456, y: 410, w: 42, h: 26, direction: 'up', mode: 'bridge_mid_troll', watchBridgeId: 'm45-bridge', triggerRatio: 0.5, warningDuration: 0.26 },
      { id: 'm45-fall2', x: 640, y: 24, w: 44, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 628, y: 24, w: 68, h: 420 }, warningDuration: 0.22, fallSpeed: 650 },
    ],
    key: { x: 832, y: 284 },
    door: { x: 870, y: 368, w: 58, h: 68 },
  },

  // MÀN 46: LỜI NGUYỀN ĐẢO PHÍM (Invert Controls On Key Pickup + Backtrack Sky Return!)
  {
    index: 45,
    name: 'Lời nguyền đảo phím',
    subtitle: 'Nhặt chìa khóa xong là phím Trái ↔ Phải đảo ngược hoàn toàn!',
    hint: 'Lấy chìa ở góc phải (cẩn thận đảo phím!), rồi đi ngược thang máy về cửa trên trái!',
    invertControlsOnKey: true,
    spawns: [
      { x: 46, y: 462 - PLAYER_SIZE },
      { x: 96, y: 462 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm46-b1', x: 24, y: 462, w: 316, h: 98, kind: 'wall' },
      { id: 'm46-bfake', x: 340, y: 462, w: 102, h: 98, kind: 'slider', triggerMode: 'proximity', triggerX: 382, triggerRadius: 34, warningDelay: 0.22, targetDx: 0, targetDy: 140, slideSpeed: 580 },
      { id: 'm46-b2', x: 442, y: 462, w: 494, h: 98, kind: 'wall' },
      { id: 'm46-lift', x: 760, y: 452, w: 96, h: 20, kind: 'mover', moveDx: 0, moveDy: -226, period: 4.4, phase: 0 },
      { id: 'm46-tr', x: 590, y: 226, w: 154, h: 20, kind: 'wall' },
      { id: 'm46-sky', x: 470, y: 226, w: 104, h: 20, kind: 'mover', moveDx: -236, moveDy: 0, period: 4.2, phase: 0 },
      { id: 'm46-tl', x: 24, y: 226, w: 196, h: 22, kind: 'wall' },
    ],
    buttons: [],
    spikes: [
      { id: 'm46-s1', x: 540, y: 436, w: 42, h: 26, direction: 'up', mode: 'moving_troll', triggerZone: { x: 526, y: 345, w: 72, h: 120 }, warningDuration: 0.14, slideDx: 58, slideSpeed: 450 },
      { id: 'm46-s2', x: 642, y: 200, w: 42, h: 26, direction: 'up', mode: 'proximity_troll', triggerZone: { x: 620, y: 145, w: 86, h: 86 }, warningDuration: 0.28 },
      { id: 'm46-f1', x: 394, y: 24, w: 42, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 382, y: 24, w: 66, h: 212 }, warningDuration: 0.22, fallSpeed: 580 },
      { id: 'm46-f2', x: 162, y: 24, w: 42, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 150, y: 24, w: 66, h: 212 }, warningDuration: 0.22, fallSpeed: 580 },
    ],
    key: { x: 886, y: 414 },
    door: { x: 48, y: 158, w: 58, h: 68 },
  },

  // MÀN 47: KHÔNG GIAN HỖN LOẠN (Gravity Orbs + Ceiling Button + Space Swap + Color Bridge!)
  {
    index: 46,
    name: 'Không gian hỗn loạn',
    subtitle: 'Trọng lực ngược + Đổi chỗ Space + Công tắc trần nhà!',
    hint: 'Lật lên trần mở cổng dưới đất, P1 qua cầu Đỏ rồi bấm Space đón P2 sang cửa!',
    allowSwap: true,
    spawns: [
      { x: 46, y: 446 - PLAYER_SIZE },
      { x: 154, y: 446 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm47-l', x: 24, y: 446, w: 246, h: 114, kind: 'wall' },
      { id: 'm47-gate', x: 242, y: 276, w: 28, h: 170, kind: 'gate', controlledByButtons: ['m47-bg'], retractDy: 172, accentColor: '#7C3AED' },
      { id: 'm47-red', x: 270, y: 446, w: 285, h: 22, kind: 'wall', ownerId: 0 },
      { id: 'm47-r1', x: 555, y: 446, w: 125, h: 114, kind: 'wall' },
      { id: 'm47-c', x: 680, y: 446, w: 94, h: 22, kind: 'crumble', triggerDelay: 0.24 },
      { id: 'm47-r2', x: 774, y: 446, w: 162, h: 114, kind: 'wall' },
    ],
    gravityOrbs: [
      { id: 'm47-orb1', x: 110, y: 392, r: 17, mode: 'self' },
      { id: 'm47-orb2', x: 192, y: 58, r: 17, mode: 'self' },
    ],
    buttons: [
      { id: 'm47-bg', x: 94, y: 24, w: 50, h: 12, color: '#7C3AED', latch: true, inverted: true, targetId: 'm47-gate' },
    ],
    spikes: [
      { id: 'm47-fb', x: 404, y: 24, w: 44, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 392, y: 24, w: 68, h: 430 }, warningDuration: 0.22, fallSpeed: 650 },
      { id: 'm47-ms', x: 786, y: 420, w: 40, h: 26, direction: 'up', mode: 'proximity_troll', triggerZone: { x: 766, y: 360, w: 76, h: 90 }, warningDuration: 0.3 },
    ],
    key: { x: 726, y: 396 },
    door: { x: 868, y: 378, w: 58, h: 68 },
  },

  // MÀN 48: CƠN LỐC LÒ XO (Gusting Wind + Bounce Pad + Ice Arena + Runaway Sky Key!)
  {
    index: 47,
    name: 'Cơn lốc lò xo',
    subtitle: 'Bật lò xo giữa gió bão và hạ cánh lên sàn băng đóng cứng!',
    hint: 'Bật lò xo lên bục giữa, đi bục qua vực dưới mưa gai rồi chồng đầu bắt chìa trên băng!',
    windForce: 145,
    windPeriod: 5.5,
    spawns: [
      { x: 46, y: 454 - PLAYER_SIZE },
      { x: 98, y: 454 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm48-b', x: 24, y: 454, w: 226, h: 106, kind: 'wall' },
      { id: 'm48-bp', x: 168, y: 432, w: 66, h: 22, kind: 'bounce', bounceVel: 660 },
      { id: 'm48-m', x: 250, y: 338, w: 120, h: 222, kind: 'wall' },
      { id: 'm48-mov', x: 386, y: 334, w: 104, h: 20, kind: 'mover', moveDx: 140, moveDy: 0, period: 3.8, phase: 0 },
      { id: 'm48-r', x: 646, y: 338, w: 290, h: 222, kind: 'ice' },
    ],
    buttons: [],
    spikes: [
      { id: 'm48-f1', x: 456, y: 24, w: 42, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 444, y: 24, w: 66, h: 320 }, warningDuration: 0.22, fallSpeed: 640 },
      { id: 'm48-f2', x: 556, y: 24, w: 42, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 544, y: 24, w: 66, h: 320 }, warningDuration: 0.22, fallSpeed: 640 },
      { id: 'm48-s1', x: 682, y: 312, w: 42, h: 26, direction: 'up', mode: 'moving_troll', triggerZone: { x: 668, y: 220, w: 72, h: 120 }, warningDuration: 0.14, slideDx: 56, slideSpeed: 450 },
    ],
    key: { x: 794, y: 290, trollMoveTo: { x: 778, y: 186, triggerRadius: 54 } },
    door: { x: 868, y: 270, w: 58, h: 68 },
  },

  // MÀN 49: DÂY CÁP ĐẢO CHIỀU (Tether Rope + Invert Controls On Key + Twin Betrayal Bridges!)
  {
    index: 48,
    name: 'Dây cáp đảo chiều',
    subtitle: 'Bị buộc dây chung, nhặt chìa ở đảo giữa là đảo ngược phím liền!',
    hint: 'Qua cầu 1, nhặt chìa (phím bị đảo!) rồi bình tĩnh giữ cầu 2 dưới mưa đinh!',
    ropeLength: 420,
    invertControlsOnKey: true,
    spawns: [
      { x: 34, y: 436 - PLAYER_SIZE },
      { x: 72, y: 436 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm49-l', x: 24, y: 436, w: 138, h: 124, kind: 'wall' },
      { id: 'm49-b1', x: 162, y: 436, w: 276, h: 22, kind: 'bridge', controlledByButtons: ['m49-btn1', 'm49-btn2', 'm49-btn3'], graceDuration: 0.08, accentColor: '#D9480F' },
      { id: 'm49-mid', x: 438, y: 436, w: 108, h: 124, kind: 'wall' },
      { id: 'm49-b2', x: 546, y: 436, w: 276, h: 22, kind: 'bridge', controlledByButtons: ['m49-btn2', 'm49-btn3'], graceDuration: 0.08, accentColor: '#0B7285' },
      { id: 'm49-r', x: 822, y: 436, w: 114, h: 124, kind: 'wall' },
    ],
    buttons: [
      { id: 'm49-btn1', x: 112, y: 424, w: 44, h: 12, color: '#D9480F', latch: false, targetId: 'm49-b1' },
      { id: 'm49-btn2', x: 492, y: 424, w: 44, h: 12, color: '#0B7285', latch: false, targetId: 'm49-b2' },
      { id: 'm49-btn3', x: 828, y: 424, w: 40, h: 12, color: '#0B7285', latch: true, targetId: 'm49-b2' },
    ],
    spikes: [
      { id: 'm49-s1', x: 114, y: 410, w: 40, h: 26, direction: 'up', mode: 'bridge_mid_troll', watchBridgeId: 'm49-b1', triggerRatio: 0.5, warningDuration: 0.26 },
      { id: 'm49-f1', x: 294, y: 24, w: 44, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 282, y: 24, w: 68, h: 420 }, warningDuration: 0.22, fallSpeed: 640 },
      { id: 'm49-s2', x: 494, y: 410, w: 40, h: 26, direction: 'up', mode: 'bridge_mid_troll', watchBridgeId: 'm49-b2', triggerRatio: 0.52, warningDuration: 0.26 },
      { id: 'm49-f2', x: 660, y: 24, w: 44, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 648, y: 24, w: 68, h: 420 }, warningDuration: 0.22, fallSpeed: 650 },
    ],
    key: { x: 468, y: 386 },
    door: { x: 874, y: 368, w: 58, h: 68 },
  },

  // MÀN 50: VĨNH BIỆT TÌNH BẠN (THE ALL-STAR 50TH GRAND FINALE: Ice + Space Swap + Bounce + Betrayal Bridge + Ceiling Rain + Runaway Key + Runaway Door!)
  {
    index: 49,
    name: 'Vĩnh biệt tình bạn',
    subtitle: 'Màn 50 — Đại tiệc tổng hợp mọi cơ chế của cả 5 chương!',
    hint: 'Băng trơn, sàn giả, đổi chỗ Space, cầu phản bội, lò xo, mưa đinh, chìa bay & cửa chạy!',
    allowSwap: true,
    spawns: [
      { x: 38, y: 440 - PLAYER_SIZE },
      { x: 84, y: 440 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm50-start', x: 24, y: 440, w: 128, h: 120, kind: 'ice' },
      { id: 'm50-fake', x: 152, y: 440, w: 96, h: 120, kind: 'slider', triggerMode: 'proximity', triggerX: 192, triggerRadius: 34, warningDelay: 0.22, targetDx: 0, targetDy: 155, slideSpeed: 600 },
      { id: 'm50-mid', x: 248, y: 440, w: 122, h: 120, kind: 'wall' },
      { id: 'm50-bridge', x: 370, y: 440, w: 280, h: 22, kind: 'bridge', controlledByButtons: ['m50-btn1', 'm50-btn2'], graceDuration: 0.08, accentColor: '#D9480F' },
      { id: 'm50-r1a', x: 650, y: 440, w: 50, h: 120, kind: 'ice' },
      { id: 'm50-bp', x: 700, y: 440, w: 44, h: 22, kind: 'bounce', bounceVel: 620 },
      { id: 'm50-bp-base', x: 700, y: 462, w: 44, h: 98, kind: 'wall' },
      { id: 'm50-r1b', x: 744, y: 440, w: 98, h: 120, kind: 'ice' },
      { id: 'm50-r2', x: 842, y: 440, w: 94, h: 120, kind: 'wall' },
    ],
    buttons: [
      { id: 'm50-btn1', x: 314, y: 428, w: 46, h: 12, color: '#D9480F', latch: false, targetId: 'm50-bridge' },
      { id: 'm50-btn2', x: 654, y: 428, w: 42, h: 12, color: '#D9480F', latch: true, targetId: 'm50-bridge' },
    ],
    spikes: [
      { id: 'm50-s-btn', x: 316, y: 414, w: 42, h: 26, direction: 'up', mode: 'bridge_mid_troll', watchBridgeId: 'm50-bridge', triggerRatio: 0.48, warningDuration: 0.25 },
      { id: 'm50-f1', x: 454, y: 24, w: 42, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 442, y: 24, w: 66, h: 420 }, warningDuration: 0.22, fallSpeed: 640 },
      { id: 'm50-f2', x: 560, y: 24, w: 42, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 548, y: 24, w: 66, h: 420 }, warningDuration: 0.22, fallSpeed: 660 },
      { id: 'm50-pits', x: 804, y: 414, w: 36, h: 26, direction: 'up', mode: 'proximity_troll', triggerZone: { x: 804, y: 370, w: 44, h: 72 } },
      { id: 'm50-f3', x: 832, y: 24, w: 42, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 822, y: 24, w: 64, h: 420 }, warningDuration: 0.24, fallSpeed: 640 },
    ],
    key: {
      x: 722,
      y: 368,
      trollMoveTo: { x: 722, y: 248, triggerRadius: 54 },
    },
    door: {
      x: 744,
      y: 372,
      w: 58,
      h: 68,
      trollSlideDx: 128,
      trollWarningDuration: 0.24,
    },
  },
];
