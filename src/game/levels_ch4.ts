import { LevelDef, PLAYER_SIZE, WORLD_H, WORLD_W } from './types';

const FRAME_WALLS = () => [
  { id: 'frame-top', x: 0, y: 0, w: WORLD_W, h: 24, kind: 'wall' as const },
  { id: 'frame-left', x: 0, y: 24, w: 24, h: WORLD_H - 24, kind: 'wall' as const },
  { id: 'frame-right', x: WORLD_W - 24, y: 24, w: 24, h: WORLD_H - 24, kind: 'wall' as const },
];

// =========================================================================
// CHƯƠNG 4 (MÀN 31–40): TRỌNG LỰC LẬT NGƯỢC
// Signature Mechanic: Gravity Flip Orbs (walk on ceiling!) + Spring Bounce Pads!
// =========================================================================
export const CHAPTER_4_LEVELS: LevelDef[] = [
  // MÀN 31: ĐI TRÊN TRẦN NHÀ (Intro to Gravity Flip Orbs — flip to ceiling, walk over huge abyss, flip back down!)
  {
    index: 30,
    name: 'Đi trên trần nhà',
    subtitle: 'Chạm cầu tím để lật ngược trọng lực và đi bộ trên trần!',
    hint: 'Chạm cầu tím bên trái bay lên trần nhà, đi qua vực rồi chạm cầu tím bên phải hạ cánh!',
    spawns: [
      { x: 46, y: 430 - PLAYER_SIZE },
      { x: 96, y: 430 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm31-l', x: 24, y: 430, w: 236, h: 130, kind: 'wall' },
      // Huge 430px abyss — must walk upside-down on the ceiling (frame-top y=24)!
      { id: 'm31-r', x: 690, y: 430, w: 246, h: 130, kind: 'wall' },
    ],
    gravityOrbs: [
      { id: 'm31-orb-up', x: 210, y: 374, r: 18, mode: 'self' },
      { id: 'm31-orb-down', x: 750, y: 58, r: 18, mode: 'self' },
    ],
    buttons: [],
    spikes: [
      // Ceiling spike to hop downward over while walking upside-down!
      { id: 'm31-c1', x: 446, y: 24, w: 42, h: 24, direction: 'down', mode: 'static' },
      { id: 'm31-s1', x: 786, y: 404, w: 42, h: 26, direction: 'up', mode: 'proximity_troll', triggerZone: { x: 762, y: 340, w: 86, h: 90 }, warningDuration: 0.3 },
    ],
    key: { x: 468, y: 92 },
    door: { x: 864, y: 362, w: 58, h: 68 },
  },

  // MÀN 32: ĐỆM BẬT LÒ XO (Intro to Bounce Pads + Disguised Drop Floor!)
  {
    index: 31,
    name: 'Đệm bật lò xo',
    subtitle: 'Lò xo bật siêu cao — nhưng coi chừng gai treo trên trần!',
    hint: 'Nhảy lên đệm lò xo để bật lên tầng cao, vượt gạch nứt và hạ cánh về cửa!',
    spawns: [
      { x: 46, y: 446 - PLAYER_SIZE },
      { x: 96, y: 446 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm32-l', x: 24, y: 446, w: 240, h: 114, kind: 'wall' },
      { id: 'm32-b1', x: 186, y: 424, w: 68, h: 22, kind: 'bounce', bounceVel: 690 },
      // High cliff (446 -> 276 = 170px: impossible even with totem, effortless with bounce pad!)
      { id: 'm32-high1', x: 264, y: 276, w: 206, h: 284, kind: 'wall' },
      { id: 'm32-crumble', x: 470, y: 276, w: 96, h: 22, kind: 'crumble', triggerDelay: 0.24 },
      { id: 'm32-high2', x: 566, y: 276, w: 120, h: 284, kind: 'wall' },
      { id: 'm32-r', x: 760, y: 446, w: 176, h: 114, kind: 'wall' },
    ],
    buttons: [],
    spikes: [
      { id: 'm32-s1', x: 356, y: 250, w: 42, h: 26, direction: 'up', mode: 'moving_troll', triggerZone: { x: 342, y: 160, w: 72, h: 120 }, warningDuration: 0.14, slideDx: 56, slideSpeed: 430 },
      { id: 'm32-fall', x: 604, y: 24, w: 44, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 592, y: 24, w: 68, h: 260 }, warningDuration: 0.24, fallSpeed: 600 },
    ],
    key: { x: 518, y: 226 },
    door: { x: 866, y: 378, w: 58, h: 68 },
  },

  // MÀN 33: CÔNG TẮC TRẦN NHÀ (One player walks upside-down on ceiling to press inverted button opening bridge below!)
  {
    index: 32,
    name: 'Công tắc trần nhà',
    subtitle: 'Người đi trên trần bấm nút ngược mở cầu cho người dưới đất!',
    hint: 'Một người lật trọng lực lên trần bấm nút ngược, người kia qua cầu dưới đất đón nhau!',
    spawns: [
      { x: 46, y: 436 - PLAYER_SIZE },
      { x: 96, y: 436 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm33-l', x: 24, y: 436, w: 220, h: 124, kind: 'wall' },
      // 330px pit below — bridge opened by CEILING inverted button!
      {
        id: 'm33-bridge',
        x: 244,
        y: 436,
        w: 330,
        h: 22,
        kind: 'bridge',
        controlledByButtons: ['m33-btn-ceil', 'm33-btn-r'],
        graceDuration: 0.1,
        accentColor: '#7C3AED',
      },
      { id: 'm33-r', x: 574, y: 436, w: 362, h: 124, kind: 'wall' },
    ],
    gravityOrbs: [
      { id: 'm33-orb1', x: 186, y: 382, r: 17, mode: 'self' },
      { id: 'm33-orb2', x: 686, y: 58, r: 17, mode: 'self' },
    ],
    buttons: [
      { id: 'm33-btn-ceil', x: 392, y: 24, w: 54, h: 12, color: '#7C3AED', latch: false, inverted: true, targetId: 'm33-bridge' },
      { id: 'm33-btn-r', x: 602, y: 424, w: 46, h: 12, color: '#7C3AED', latch: true, targetId: 'm33-bridge' },
    ],
    spikes: [
      { id: 'm33-c1', x: 286, y: 24, w: 42, h: 24, direction: 'down', mode: 'static' },
      { id: 'm33-c2', x: 546, y: 24, w: 42, h: 24, direction: 'down', mode: 'static' },
      { id: 'm33-s-r', x: 754, y: 410, w: 42, h: 26, direction: 'up', mode: 'moving_troll', triggerZone: { x: 740, y: 315, w: 72, h: 125 }, warningDuration: 0.14, slideDx: 54, slideSpeed: 440 },
    ],
    key: { x: 418, y: 388 },
    door: { x: 866, y: 368, w: 58, h: 68 },
  },

  // MÀN 34: QUẢ CẦU ĐỒNG BỘ (Red Gravity Orb flips BOTH players at once!)
  {
    index: 33,
    name: 'Lật cùng một nhịp',
    subtitle: 'Cầu Đỏ lật trọng lực CẢ HAI NGƯỜI cùng lúc — nhớ báo trước nhé!',
    hint: 'Chạm cầu đỏ sẽ lật cả hai đứa! Đứng đúng chỗ rồi mới chạm để không rơi xuống hố!',
    spawns: [
      { x: 46, y: 430 - PLAYER_SIZE },
      { x: 96, y: 430 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm34-l', x: 24, y: 430, w: 246, h: 130, kind: 'wall' },
      // Mid island floor + ceiling cover
      { id: 'm34-mid', x: 416, y: 430, w: 128, h: 130, kind: 'wall' },
      { id: 'm34-r', x: 686, y: 430, w: 250, h: 130, kind: 'wall' },
    ],
    gravityOrbs: [
      { id: 'm34-sync-1', x: 214, y: 374, r: 18, mode: 'both' },
      { id: 'm34-sync-2', x: 480, y: 58, r: 18, mode: 'both' },
      { id: 'm34-sync-3', x: 512, y: 374, r: 18, mode: 'both' },
      { id: 'm34-sync-4', x: 746, y: 58, r: 18, mode: 'both' },
    ],
    buttons: [],
    spikes: [
      { id: 'm34-c1', x: 334, y: 24, w: 42, h: 24, direction: 'down', mode: 'static' },
      { id: 'm34-c2', x: 604, y: 24, w: 42, h: 24, direction: 'down', mode: 'static' },
      { id: 'm34-s-r', x: 782, y: 404, w: 42, h: 26, direction: 'up', mode: 'proximity_troll', triggerZone: { x: 760, y: 340, w: 86, h: 90 }, warningDuration: 0.3 },
    ],
    key: { x: 480, y: 382 },
    door: { x: 866, y: 362, w: 58, h: 68 },
  },

  // MÀN 35: BẬT QUA VỰC SÂU (Chain of 3 Bounce Pads + Ceiling Drops!)
  {
    index: 34,
    name: 'Nhảy điệu lò xo',
    subtitle: 'Nảy liên hoàn qua 3 bục lò xo — coi chừng đầu chạm gai trần!',
    hint: 'Canh hướng trên không từ lò xo này sang lò xo khác để tới bờ phải.',
    spawns: [
      { x: 44, y: 446 - PLAYER_SIZE },
      { x: 92, y: 446 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm35-l', x: 24, y: 446, w: 176, h: 114, kind: 'wall' },
      { id: 'm35-b1', x: 224, y: 446, w: 84, h: 22, kind: 'bounce', bounceVel: 660 },
      { id: 'm35-mid', x: 386, y: 364, w: 96, h: 24, kind: 'wall' },
      { id: 'm35-b2', x: 540, y: 446, w: 84, h: 22, kind: 'bounce', bounceVel: 690 },
      { id: 'm35-r', x: 694, y: 346, w: 242, h: 214, kind: 'wall' },
    ],
    buttons: [],
    spikes: [
      { id: 'm35-f1', x: 412, y: 24, w: 42, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 400, y: 24, w: 66, h: 350 }, warningDuration: 0.24, fallSpeed: 600 },
      { id: 'm35-s1', x: 742, y: 320, w: 42, h: 26, direction: 'up', mode: 'moving_troll', triggerZone: { x: 728, y: 225, w: 72, h: 125 }, warningDuration: 0.14, slideDx: 52, slideSpeed: 440 },
    ],
    key: { x: 434, y: 316 },
    door: { x: 866, y: 278, w: 58, h: 68 },
  },

  // MÀN 36: CỬA BỎ CHẠY TRÊN KHÔNG (Gravity Flip to grab ceiling Key + Runaway Door below!)
  {
    index: 35,
    name: 'Trần nhà giấu chìa',
    subtitle: 'Chìa khóa nằm tít trên trần, còn cửa dưới đất lại biết chạy trốn!',
    hint: 'Bật lò xo chạm cầu tím lấy chìa trên trần, hạ cánh rồi đuổi theo cánh cửa!',
    spawns: [
      { x: 46, y: 428 - PLAYER_SIZE },
      { x: 96, y: 428 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm36-l', x: 24, y: 428, w: 220, h: 132, kind: 'wall' },
      { id: 'm36-b1', x: 162, y: 406, w: 64, h: 22, kind: 'bounce', bounceVel: 660 },
      // Fake floor in the middle that drops once you step on it!
      {
        id: 'm36-fake',
        x: 244,
        y: 428,
        w: 360,
        h: 132,
        kind: 'slider',
        triggerMode: 'proximity',
        triggerX: 300,
        triggerRadius: 36,
        warningDelay: 0.24,
        targetDx: 0,
        targetDy: 160,
        slideSpeed: 580,
      },
      { id: 'm36-r', x: 604, y: 428, w: 332, h: 132, kind: 'wall' },
    ],
    gravityOrbs: [
      { id: 'm36-orb-up', x: 194, y: 224, r: 18, mode: 'self' },
      { id: 'm36-orb-dn', x: 654, y: 58, r: 18, mode: 'self' },
    ],
    buttons: [],
    spikes: [
      { id: 'm36-c1', x: 350, y: 24, w: 42, h: 24, direction: 'down', mode: 'static' },
      { id: 'm36-c2', x: 500, y: 24, w: 42, h: 24, direction: 'down', mode: 'static' },
      { id: 'm36-pit-s', x: 800, y: 402, w: 38, h: 26, direction: 'up', mode: 'proximity_troll', triggerZone: { x: 794, y: 358, w: 54, h: 72 } },
    ],
    key: { x: 436, y: 66 },
    door: { x: 726, y: 360, w: 58, h: 68, trollSlideDx: 138, trollWarningDuration: 0.26 },
  },

  // MÀN 37: ĐỈNH CAO LÒ XO (Two-tier bounce climb + crumble tiles!)
  {
    index: 36,
    name: 'Đỉnh cao lò xo',
    subtitle: 'Bật lò xo lên tầng 2 rồi nhảy nhanh qua dãy gạch nứt!',
    hint: 'Bật lò xo trái lên bục cao, lướt qua gạch vỡ và né gai rơi!',
    spawns: [
      { x: 48, y: 454 - PLAYER_SIZE },
      { x: 96, y: 454 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm37-bot', x: 24, y: 454, w: 266, h: 106, kind: 'wall' },
      { id: 'm37-b1', x: 204, y: 432, w: 68, h: 22, kind: 'bounce', bounceVel: 690 },
      { id: 'm37-t1', x: 290, y: 292, w: 126, h: 268, kind: 'wall' },
      { id: 'm37-c1', x: 416, y: 292, w: 96, h: 22, kind: 'crumble', triggerDelay: 0.24 },
      { id: 'm37-t2', x: 512, y: 292, w: 86, h: 268, kind: 'wall' },
      { id: 'm37-c2', x: 598, y: 292, w: 96, h: 22, kind: 'crumble', triggerDelay: 0.24 },
      { id: 'm37-t3', x: 694, y: 292, w: 242, h: 268, kind: 'wall' },
    ],
    buttons: [],
    spikes: [
      { id: 'm37-f1', x: 534, y: 24, w: 42, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 522, y: 24, w: 66, h: 280 }, warningDuration: 0.24, fallSpeed: 600 },
      { id: 'm37-s2', x: 750, y: 266, w: 42, h: 26, direction: 'up', mode: 'moving_troll', triggerZone: { x: 736, y: 175, w: 72, h: 120 }, warningDuration: 0.14, slideDx: 52, slideSpeed: 440 },
    ],
    key: { x: 646, y: 242 },
    door: { x: 866, y: 224, w: 58, h: 68 },
  },

  // MÀN 38: ĐẢO TRỌNG LỰC ĐỐI XỨNG (Split paths: Floor & Ceiling Gates!)
  {
    index: 37,
    name: 'Thế giới lộn ngược',
    subtitle: 'Người đi dưới đất, người đi trên trần — mở cổng giúp nhau!',
    hint: 'Một người đi đường trần bấm nút mở cổng dưới đất, rồi hạ cánh ở bờ phải hội ngộ!',
    spawns: [
      { x: 44, y: 446 - PLAYER_SIZE },
      { x: 92, y: 446 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm38-floor', x: 24, y: 446, w: 912, h: 114, kind: 'wall' },
      // Central divider bar leaving huge upper ceiling lane (y: 24..230) and lower floor lane (y: 254..446)
      { id: 'm38-mid-beam', x: 260, y: 230, w: 420, h: 24, kind: 'wall' },
      // Gate blocking lower floor exit (opened by ceiling button!)
      { id: 'm38-gate', x: 460, y: 254, w: 28, h: 192, kind: 'gate', controlledByButtons: ['m38-btn-ceil'], retractDy: 194, accentColor: '#7C3AED' },
    ],
    gravityOrbs: [
      { id: 'm38-orb1', x: 186, y: 392, r: 18, mode: 'self' },
      { id: 'm38-orb2', x: 760, y: 58, r: 18, mode: 'self' },
    ],
    buttons: [
      { id: 'm38-btn-ceil', x: 448, y: 24, w: 54, h: 12, color: '#7C3AED', latch: true, inverted: true, targetId: 'm38-gate' },
    ],
    spikes: [
      { id: 'm38-c1', x: 320, y: 24, w: 42, h: 24, direction: 'down', mode: 'static' },
      { id: 'm38-c2', x: 580, y: 24, w: 42, h: 24, direction: 'down', mode: 'static' },
      { id: 'm38-s1', x: 340, y: 420, w: 42, h: 26, direction: 'up', mode: 'proximity_troll', triggerZone: { x: 316, y: 356, w: 86, h: 90 }, warningDuration: 0.3 },
      { id: 'm38-s2', x: 646, y: 420, w: 42, h: 26, direction: 'up', mode: 'moving_troll', triggerZone: { x: 632, y: 325, w: 72, h: 125 }, warningDuration: 0.14, slideDx: 56, slideSpeed: 440 },
    ],
    key: { x: 474, y: 184 },
    door: { x: 866, y: 378, w: 58, h: 68 },
  },

  // MÀN 39: LÒ XO TRÊN BỤC DI CHUYỂN (Bounce + Mover + Gravity Flip Shortcut!)
  {
    index: 38,
    name: 'Nhịp điệu phi trọng lực',
    subtitle: 'Bật lò xo, lướt trần nhà rồi hạ cánh lên bờ phải bắt chìa bay!',
    hint: 'Đi đường trần bằng cầu tím hoặc nhảy qua bục di chuyển, rồi cùng chồng đầu bắt chìa!',
    spawns: [
      { x: 44, y: 436 - PLAYER_SIZE },
      { x: 92, y: 436 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm39-l', x: 24, y: 436, w: 186, h: 124, kind: 'wall' },
      { id: 'm39-b1', x: 136, y: 414, w: 62, h: 22, kind: 'bounce', bounceVel: 660 },
      { id: 'm39-m1', x: 240, y: 432, w: 110, h: 20, kind: 'mover', moveDx: 210, moveDy: 0, period: 4.0, phase: 0 },
      { id: 'm39-r', x: 640, y: 436, w: 296, h: 124, kind: 'wall' },
    ],
    gravityOrbs: [
      { id: 'm39-orb1', x: 168, y: 226, r: 18, mode: 'self' },
      { id: 'm39-orb2', x: 700, y: 58, r: 18, mode: 'self' },
    ],
    buttons: [],
    spikes: [
      { id: 'm39-c1', x: 320, y: 24, w: 42, h: 24, direction: 'down', mode: 'static' },
      { id: 'm39-c2', x: 510, y: 24, w: 42, h: 24, direction: 'down', mode: 'static' },
      { id: 'm39-f1', x: 412, y: 24, w: 42, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 400, y: 260, w: 66, h: 180 }, warningDuration: 0.24, fallSpeed: 620 },
    ],
    key: {
      x: 786,
      y: 388,
      trollMoveTo: { x: 774, y: 286, triggerRadius: 52 },
    },
    door: { x: 868, y: 368, w: 58, h: 68 },
  },

  // MÀN 40: TRÙM CHƯƠNG 4 — ĐẢO LỘN CÀN KHÔN
  {
    index: 39,
    name: 'Đảo lộn càn khôn',
    subtitle: 'Trùm Chương 4: Lò xo, công tắc trần nhà, cầu phản bội và mưa gai!',
    hint: 'Một người bật lò xo lên trần giữ công tắc ngược mở cầu, người kia vượt cầu bật nút khóa!',
    spawns: [
      { x: 38, y: 440 - PLAYER_SIZE },
      { x: 82, y: 440 - PLAYER_SIZE },
    ],
    platforms: [
      ...FRAME_WALLS(),
      { id: 'm40-start', x: 24, y: 440, w: 224, h: 120, kind: 'wall' },
      { id: 'm40-b1', x: 158, y: 418, w: 64, h: 22, kind: 'bounce', bounceVel: 660 },
      {
        id: 'm40-bridge',
        x: 248,
        y: 440,
        w: 360,
        h: 22,
        kind: 'bridge',
        controlledByButtons: ['m40-btn-ceil', 'm40-btn-r'],
        graceDuration: 0.08,
        accentColor: '#7C3AED',
      },
      { id: 'm40-r1', x: 608, y: 440, w: 128, h: 120, kind: 'wall' },
      { id: 'm40-c1', x: 736, y: 440, w: 86, h: 22, kind: 'crumble', triggerDelay: 0.24 },
      { id: 'm40-r2', x: 822, y: 440, w: 114, h: 120, kind: 'wall' },
    ],
    gravityOrbs: [
      { id: 'm40-orb1', x: 190, y: 224, r: 18, mode: 'self' },
      { id: 'm40-orb2', x: 672, y: 58, r: 18, mode: 'self' },
    ],
    buttons: [
      { id: 'm40-btn-ceil', x: 400, y: 24, w: 54, h: 12, color: '#7C3AED', latch: false, inverted: true, targetId: 'm40-bridge' },
      { id: 'm40-btn-r', x: 626, y: 428, w: 46, h: 12, color: '#7C3AED', latch: true, targetId: 'm40-bridge' },
    ],
    spikes: [
      { id: 'm40-c1-s', x: 294, y: 24, w: 42, h: 24, direction: 'down', mode: 'static' },
      { id: 'm40-c2-s', x: 544, y: 24, w: 42, h: 24, direction: 'down', mode: 'static' },
      { id: 'm40-f1', x: 472, y: 24, w: 44, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 460, y: 310, w: 68, h: 136 }, warningDuration: 0.22, fallSpeed: 640 },
      { id: 'm40-f2', x: 834, y: 24, w: 42, h: 26, direction: 'down', mode: 'falling_troll', triggerZone: { x: 822, y: 24, w: 66, h: 420 }, warningDuration: 0.24, fallSpeed: 620 },
    ],
    key: { x: 778, y: 388 },
    door: { x: 870, y: 372, w: 58, h: 68 },
  },
];
