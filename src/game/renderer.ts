import { GameEngine } from './engine';
import {
  ButtonState,
  DoorState,
  GravityOrbState,
  KeyState,
  PlatformState,
  PlayerState,
  SpikeState,
  WORLD_H,
  WORLD_W,
} from './types';

const PALETTE = {
  bg: '#F4EFE6',
  bgGrid: 'rgba(31, 29, 27, 0.045)',
  wall: '#1F1D1B',
  wallHighlight: '#36322E',
  wallInner: '#292623',
  crumble: '#433D37',
  crumbleCrack: '#1F1D1B',
  mover: '#2B2825',
  spikeDark: '#1A1817',
  spikeRed: '#E03131',
  warningBg: 'rgba(224, 49, 49, 0.22)',
  warningStroke: '#E03131',
  gold: '#F59F00',
  goldLight: '#FFE066',
  doorWood: '#3A322B',
  doorFrame: '#1F1D1B',
  doorOpenGlow: '#FFF4D6',
  ink: '#1F1D1B',
};

export function renderGame(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
  ctx.save();

  // Camera shake offset
  if (engine.shakeTimer > 0) {
    const decay = Math.min(1, engine.shakeTimer / 0.25);
    const mag = engine.shakeIntensity * decay;
    const ox = (Math.random() * 2 - 1) * mag;
    const oy = (Math.random() * 2 - 1) * mag;
    ctx.translate(ox, oy);
  }

  // 1. Minimalist warm cream backdrop + architectural grid
  drawBackground(ctx);

  if (engine.screen === 'TITLE') {
    drawTitleDemoStage(ctx, engine);
    ctx.restore();
    return;
  }

  // 1.5 Dynamic Wind streaks (Chapter 5)
  if (Math.abs(engine.currentWind) > 10) {
    drawWindStreaks(ctx, engine.currentWind, engine.time);
  }

  // 2. Door (behind players)
  drawDoor(ctx, engine.door, engine.key.collected, engine.time, engine.players.length);

  // 4. Platforms: solid geometry, then active bridges on top
  const isCrowd = engine.players.length > 2;
  for (let i = 0; i < engine.platforms.length; i++) {
    const p = engine.platforms[i];
    if (p.kind !== 'bridge') {
      drawPlatform(ctx, p, engine.time, isCrowd);
    }
  }
  for (let i = 0; i < engine.platforms.length; i++) {
    const p = engine.platforms[i];
    if (p.kind === 'bridge' && p.revealProgress > 0.02) {
      drawPlatform(ctx, p, engine.time, isCrowd);
    }
  }

  // 5. Pressure Buttons
  for (let i = 0; i < engine.buttons.length; i++) {
    drawButton(ctx, engine.buttons[i]);
  }

  // 5.5 Gravity Flip Orbs (Chapter 4+)
  for (let i = 0; i < engine.gravityOrbs.length; i++) {
    drawGravityOrb(ctx, engine.gravityOrbs[i], engine.time);
  }

  // 6. Spikes & Red Warning Telegraphs
  for (let i = 0; i < engine.spikes.length; i++) {
    drawSpike(ctx, engine.spikes[i], engine.time);
  }

  // 7. Subtle Level Hint text engraved lightly in upper arena wall (fades gently, non-intrusive)
  const levelDef = engine.getCurrentLevelDef();
  if (levelDef.hint) {
    ctx.save();
    ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = 'rgba(31, 29, 27, 0.44)';
    ctx.textAlign = 'center';
    ctx.fillText(levelDef.hint, WORLD_W * 0.5, 76);
    ctx.restore();
  }

  // 8. Key (before players if uncollected, or trailing smoothly)
  drawKey(ctx, engine.key, engine.time);

  // 8.5 Elastic Tether Rope chain behind players (Chapter 2+)
  if (levelDef.ropeLength && levelDef.ropeLength > 0) {
    drawTetherRope(ctx, engine, levelDef.ropeLength);
  }

  // 8.7 Swap-target preview arrow so you always know who you'll swap with before pressing Space
  if (levelDef.allowSwap && !engine.dying) {
    drawSwapTargetPreview(ctx, engine);
  }

  // 8.8 Instant Swap lightning beams (Chapter 3+)
  if (engine.swapBeams.length > 0) {
    drawSwapBeams(ctx, engine);
  }

  // 9. Players (cute expressive squares — supports 1..10 players!)
  const showAllTags = engine.onlineMode || engine.levelTime < 3.5;
  for (let i = 0; i < engine.players.length; i++) {
    const p = engine.players[i];
    if (p.alive) {
      const isSelf = engine.onlineMode && engine.myPlayerId === p.id;
      drawPlayer(ctx, p, showAllTags, isSelf);
    }
  }

  // 10. Pooled Square Particles
  drawParticles(ctx, engine);

  // 11. Death or Curse impact flash tint
  if (engine.flashAlpha > 0) {
    ctx.fillStyle = `rgba(${engine.flashColor}, ${engine.flashAlpha.toFixed(3)})`;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  }

  // 12. Troll Quote / Curse Comic Banner
  if (engine.trollBanner) {
    drawTrollBanner(
      ctx,
      engine.trollBanner.text,
      engine.trollBanner.timer,
      engine.trollBanner.maxTimer,
      engine.trollBanner.accent,
    );
  }

  // 12.5 Press-any-key prompt after death
  if (engine.dying && engine.awaitingRestartKey) {
    drawRestartPrompt(ctx, engine.time);
  }

  // 13. Level Clear Banner
  if (engine.levelClearedBanner) {
    drawLevelClearBanner(ctx, engine.levelClearedBanner);
  }

  ctx.restore();
}

function drawBackground(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = PALETTE.bg;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);

  // Crisp subtle minimalist grid (40px squares)
  ctx.strokeStyle = PALETTE.bgGrid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 24; x < WORLD_W; x += 40) {
    ctx.moveTo(x + 0.5, 24);
    ctx.lineTo(x + 0.5, WORLD_H);
  }
  for (let y = 24; y < WORLD_H; y += 40) {
    ctx.moveTo(24, y + 0.5);
    ctx.lineTo(WORLD_W - 24, y + 0.5);
  }
  ctx.stroke();

  // Abyss depth indicator gradient at very bottom of pit
  const abyssGrad = ctx.createLinearGradient(0, WORLD_H - 64, 0, WORLD_H);
  abyssGrad.addColorStop(0, 'rgba(31, 29, 27, 0)');
  abyssGrad.addColorStop(1, 'rgba(31, 29, 27, 0.12)');
  ctx.fillStyle = abyssGrad;
  ctx.fillRect(24, WORLD_H - 64, WORLD_W - 48, 64);
}

function drawTitleDemoStage(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
  // Subtle perimeter frame
  ctx.fillStyle = PALETTE.wall;
  ctx.fillRect(0, 0, WORLD_W, 18);
  ctx.fillRect(0, 0, 18, WORLD_H);
  ctx.fillRect(WORLD_W - 18, 0, 18, WORLD_H);

  // Lower miniature stage floor with a playful pit + button + teasing spike
  ctx.fillStyle = PALETTE.wall;
  ctx.fillRect(18, 456, 330, 90);
  ctx.fillRect(610, 456, 332, 90);

  // Dashed bridge across demo pit
  ctx.fillStyle = 'rgba(217, 72, 15, 0.85)';
  ctx.fillRect(348, 456, 262, 18);
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(348, 456, 262, 18);

  // Demo Button under P1
  const p1OnBtn = Math.abs(engine.players[0].x - 240) < 28 && engine.players[0].y > 416;
  ctx.fillStyle = '#D9480F';
  ctx.fillRect(232, p1OnBtn ? 450 : 445, 50, p1OnBtn ? 6 : 11);
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(232, p1OnBtn ? 450 : 445, 50, p1OnBtn ? 6 : 11);

  // Demo spike popping directly without warning
  if (engine.demoSpikeExtend > 0.02) {
    drawSpikeTriangles(ctx, 234, 456, 46, 24 * engine.demoSpikeExtend, 'up', PALETTE.spikeRed);
  }

  // Demo Golden Key & Door on right side
  drawKeyGraphic(ctx, 730, 412 + Math.sin(engine.time * 4) * 5, 1);
  drawDoor(
    ctx,
    {
      x: 816,
      y: 388,
      w: 58,
      h: 68,
      originX: 816,
      originY: 388,
      trollState: 'idle',
      trollTimer: 0,
      openAnim: 0,
      playersTouching: 0,
    },
    false,
    engine.time,
    2,
  );

  // Demo players hopping around
  if (engine.players[0]) drawPlayer(ctx, engine.players[0], true, false);
  if (engine.players[1]) drawPlayer(ctx, engine.players[1], true, false);
}

function drawPlatform(
  ctx: CanvasRenderingContext2D,
  plat: PlatformState,
  time: number,
  isCrowd = false,
): void {
  // Color-locked platforms (Chapter 3+: P1 Red only / P2 Blue only)
  if (plat.ownerId !== undefined && (plat.kind === 'wall' || plat.kind === 'mover')) {
    if (plat.kind === 'mover') {
      ctx.save();
      ctx.strokeStyle = 'rgba(31, 29, 27, 0.16)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(plat.originX + plat.w * 0.5, plat.originY + plat.h * 0.5);
      ctx.lineTo(
        plat.originX + (plat.moveDx ?? 0) + plat.w * 0.5,
        plat.originY + (plat.moveDy ?? 0) + plat.h * 0.5,
      );
      ctx.stroke();
      ctx.restore();
    }
    const baseColor = plat.ownerId === 0 ? '#E5484D' : '#2E7CF6';
    const lightTint = plat.ownerId === 0 ? 'rgba(255, 224, 224, 0.35)' : 'rgba(219, 234, 254, 0.35)';
    ctx.save();
    ctx.fillStyle = baseColor;
    ctx.fillRect(plat.x, plat.y, plat.w, plat.h);

    // Crisp diagonal stripes so color-locked blocks read unmistakably even at a glance
    ctx.beginPath();
    ctx.rect(plat.x, plat.y, plat.w, plat.h);
    ctx.clip();
    ctx.strokeStyle = lightTint;
    ctx.lineWidth = 5;
    for (let sx = plat.x - plat.h; sx < plat.x + plat.w + plat.h; sx += 16) {
      ctx.beginPath();
      ctx.moveTo(sx, plat.y + plat.h);
      ctx.lineTo(sx + plat.h, plat.y);
      ctx.stroke();
    }
    ctx.restore();

    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.4;
    ctx.strokeRect(plat.x, plat.y, plat.w, plat.h);

    // Small crisp owner badge in center
    if (plat.w >= 44 && plat.h >= 16) {
      ctx.save();
      ctx.font = '800 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFFFFF';
      const label = isCrowd
        ? plat.ownerId === 0
          ? 'Lẻ'
          : 'Chẵn'
        : plat.ownerId === 0
          ? 'P1'
          : 'P2';
      ctx.fillText(label, plat.x + plat.w * 0.5, plat.y + plat.h * 0.5 + 0.5);
      ctx.restore();
    }
    return;
  }

  if (plat.kind === 'bounce') {
    const squash = plat.bounceAnim * 5;
    const capH = 8;
    ctx.save();
    // Dark base strip
    ctx.fillStyle = PALETTE.wall;
    ctx.fillRect(plat.x, plat.y + plat.h - 6, plat.w, 6);

    // Zigzag spring coils
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    const coils = Math.max(2, Math.floor(plat.w / 22));
    const segW = (plat.w - 12) / coils;
    ctx.beginPath();
    for (let c = 0; c < coils; c++) {
      const cx = plat.x + 6 + c * segW;
      ctx.moveTo(cx, plat.y + plat.h - 6);
      ctx.lineTo(cx + segW * 0.5, plat.y + capH + squash);
      ctx.lineTo(cx + segW, plat.y + plat.h - 6);
    }
    ctx.stroke();

    // Bright spring launch cap
    ctx.fillStyle = plat.bounceAnim > 0.1 ? '#FFE066' : '#FAB005';
    ctx.fillRect(plat.x, plat.y + squash, plat.w, capH);
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(plat.x, plat.y + squash, plat.w, capH);
    ctx.restore();
    return;
  }

  if (plat.kind === 'ice') {
    ctx.save();
    ctx.fillStyle = '#A5D8FF';
    ctx.fillRect(plat.x, plat.y, plat.w, plat.h);

    // Frosty top highlight strip
    ctx.fillStyle = '#E7F5FF';
    ctx.fillRect(plat.x, plat.y, plat.w, 5);

    // Subtle crystalline diagonal glints
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 2;
    for (let ix = plat.x + 14; ix < plat.x + plat.w - 10; ix += 28) {
      ctx.beginPath();
      ctx.moveTo(ix, plat.y + 4);
      ctx.lineTo(ix - 8, plat.y + Math.min(plat.h - 4, 18));
      ctx.stroke();
    }

    ctx.strokeStyle = '#1864AB';
    ctx.lineWidth = 2;
    ctx.strokeRect(plat.x, plat.y, plat.w, plat.h);
    ctx.restore();
    return;
  }

  if (plat.kind === 'wall') {
    ctx.fillStyle = PALETTE.wall;
    ctx.fillRect(plat.x, plat.y, plat.w, plat.h);

    // Subtle top architectural edge for clean landing depth
    if (plat.h >= 20 && plat.y > 0) {
      ctx.fillStyle = PALETTE.wallHighlight;
      ctx.fillRect(plat.x, plat.y, plat.w, 4);
    }
    return;
  }

  if (plat.kind === 'bridge') {
    if (!plat.revealed || plat.revealProgress <= 0.02) return;
    const accent = plat.accentColor ?? '#D9480F';

    ctx.save();
    const scaleY = 0.25 + 0.75 * plat.revealProgress;
    const drawH = plat.h * scaleY;
    ctx.globalAlpha = Math.min(1, plat.revealProgress * 1.15);

    ctx.fillStyle = PALETTE.wall;
    ctx.fillRect(plat.x, plat.y, plat.w, drawH);

    // Crisp colored top strip matching its button
    ctx.fillStyle = accent;
    ctx.fillRect(plat.x + 2, plat.y + 2, plat.w - 4, Math.max(3, drawH * 0.28));

    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(plat.x, plat.y, plat.w, drawH);
    ctx.restore();
    return;
  }

  if (plat.kind === 'gate') {
    if (plat.openProgress >= 0.98) return;
    const accent = plat.accentColor ?? '#7C3AED';
    ctx.fillStyle = PALETTE.wall;
    ctx.fillRect(plat.x, plat.y, plat.w, plat.h);
    ctx.fillStyle = accent;
    ctx.fillRect(plat.x + 6, plat.y + 8, plat.w - 12, plat.h - 16);
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(plat.x, plat.y, plat.w, plat.h);
    return;
  }

  if (plat.kind === 'crumble') {
    if (plat.fallen) return;
    // Completely disguised as a normal solid wall with seamless edge overlap until it shatters!
    const drawX = plat.x - 1.5;
    const drawW = plat.w + 3;
    ctx.fillStyle = PALETTE.wall;
    ctx.fillRect(drawX, plat.y, drawW, plat.h);
    if (plat.h >= 20 && plat.y > 0) {
      ctx.fillStyle = PALETTE.wallHighlight;
      ctx.fillRect(drawX, plat.y, drawW, 4);
    }
    return;
  }

  if (plat.kind === 'slider') {
    if (plat.y > WORLD_H + 60) return;
    const isIdle = plat.slideState === 'idle';
    // Overlap adjacent solid walls by 1.5px while idle to completely prevent subpixel seams
    const drawX = isIdle ? plat.x - 1.5 : plat.x;
    const drawW = isIdle ? plat.w + 3 : plat.w;

    ctx.fillStyle = PALETTE.wall;
    ctx.fillRect(drawX, plat.y, drawW, plat.h);
    if (plat.h >= 20 && plat.y > 0) {
      ctx.fillStyle = PALETTE.wallHighlight;
      ctx.fillRect(drawX, plat.y, drawW, 4);
    }
    return;
  }

  if (plat.kind === 'mover') {
    // Track line showing path
    ctx.save();
    ctx.strokeStyle = 'rgba(31, 29, 27, 0.16)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(plat.originX + plat.w * 0.5, plat.originY + plat.h * 0.5);
    ctx.lineTo(
      plat.originX + (plat.moveDx ?? 0) + plat.w * 0.5,
      plat.originY + (plat.moveDy ?? 0) + plat.h * 0.5,
    );
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = PALETTE.mover;
    ctx.fillRect(plat.x, plat.y, plat.w, plat.h);
    ctx.fillStyle = '#F59F00';
    ctx.fillRect(plat.x + 8, plat.y + plat.h * 0.5 - 2, plat.w - 16, 4);
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(plat.x, plat.y, plat.w, plat.h);
  }
}

function drawButton(ctx: CanvasRenderingContext2D, btn: ButtonState): void {
  if (!btn.revealed) return;
  const depressed = btn.pressAnim * 7;
  const drawH = Math.max(4, btn.h - depressed);

  if (btn.inverted) {
    // Upside-down ceiling-mounted button (Chapter 4!)
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(btn.x - 4, btn.y - 2, btn.w + 8, 5);

    ctx.fillStyle = btn.pressed || btn.latched ? '#2F9E44' : btn.color;
    ctx.fillRect(btn.x, btn.y, btn.w, drawH);

    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(btn.x, btn.y, btn.w, drawH);

    if (btn.latch) {
      ctx.fillStyle = '#FAF7F2';
      ctx.fillRect(btn.x + btn.w * 0.5 - 3, btn.y + drawH - 5, 6, 3);
    }
    return;
  }

  const topY = btn.y + depressed;

  // Base plate
  ctx.fillStyle = PALETTE.ink;
  ctx.fillRect(btn.x - 4, btn.y + btn.h - 3, btn.w + 8, 5);

  // Plunger
  ctx.fillStyle = btn.pressed || btn.latched ? '#2F9E44' : btn.color;
  ctx.fillRect(btn.x, topY, btn.w, drawH);

  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(btn.x, topY, btn.w, drawH);

  // Tiny lock dot if latchable
  if (btn.latch) {
    ctx.fillStyle = '#FAF7F2';
    ctx.fillRect(btn.x + btn.w * 0.5 - 3, topY + 2, 6, 3);
  }
}

function drawGravityOrb(ctx: CanvasRenderingContext2D, orb: GravityOrbState, time: number): void {
  ctx.save();
  ctx.translate(orb.x, orb.y);

  const pulse = 1 + Math.sin(time * 5) * 0.08 + orb.pulseAnim * 0.35;

  // Outer rotating dashed ring
  ctx.save();
  ctx.rotate(time * 1.8);
  ctx.strokeStyle = orb.mode === 'both' ? '#E03131' : '#7C3AED';
  ctx.lineWidth = 2.2;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.arc(0, 0, orb.r * pulse + 4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Solid orb core
  ctx.fillStyle = orb.mode === 'both' ? '#FFF0F6' : '#F3F0FF';
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, orb.r * (0.92 + orb.pulseAnim * 0.15), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Crisp double vertical arrow (↕) icon inside orb
  const arrowCol = orb.mode === 'both' ? '#C92A2A' : '#6741D9';
  ctx.strokeStyle = arrowCol;
  ctx.fillStyle = arrowCol;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(0, 8);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(-4.5, -4.5);
  ctx.lineTo(4.5, -4.5);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(0, 10);
  ctx.lineTo(-4.5, 4.5);
  ctx.lineTo(4.5, 4.5);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawTetherRope(
  ctx: CanvasRenderingContext2D,
  engine: GameEngine,
  ropeLength: number,
): void {
  const n = engine.players.length;
  if (n < 2) return;

  for (let i = 0; i < n - 1; i++) {
    const p0 = engine.players[i];
    const p1 = engine.players[i + 1];
    if (!p0.alive || !p1.alive) continue;

    const x0 = p0.x + p0.w * 0.5;
    const y0 = p0.y + p0.h * 0.5;
    const x1 = p1.x + p1.w * 0.5;
    const y1 = p1.y + p1.h * 0.5;

    const dist = Math.hypot(x1 - x0, y1 - y0);
    const tension = Math.min(1, dist / ropeLength);
    const slack = Math.max(0, 1 - tension);
    const sag = slack * 42;

    const midX = (x0 + x1) * 0.5;
    const jitter = tension > 0.92 ? Math.sin(engine.time * 75 + i) * 2.5 : 0;
    const midY = (y0 + y1) * 0.5 + sag + jitter;

    const strokeColor =
      tension > 0.9 ? '#E03131' : tension > 0.74 ? '#D9480F' : '#1F1D1B';

    ctx.save();
    // Crisp outer rope
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = tension > 0.9 ? 4 : 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(midX, midY, x1, y1);
    ctx.stroke();

    // Inner braided highlight
    ctx.strokeStyle = 'rgba(250, 247, 242, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(midX, midY, x1, y1);
    ctx.stroke();
    ctx.restore();
  }
}

function drawSwapBeams(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
  const crowded = engine.swapBeams.length > 2;
  const jitter = crowded ? 5 : 16;
  const alphaMult = crowded ? 0.36 : 1;

  for (let b = 0; b < engine.swapBeams.length; b++) {
    const beam = engine.swapBeams[b];
    const alpha = Math.max(0, beam.timer / beam.maxTimer) * alphaMult;

    ctx.save();
    ctx.globalAlpha = alpha;
    const steps = crowded ? 4 : 7;
    ctx.beginPath();
    ctx.moveTo(beam.x1, beam.y1);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const bx = beam.x1 + (beam.x2 - beam.x1) * t + (Math.random() - 0.5) * jitter;
      const by = beam.y1 + (beam.y2 - beam.y1) * t + (Math.random() - 0.5) * jitter;
      ctx.lineTo(bx, by);
    }
    ctx.lineTo(beam.x2, beam.y2);

    ctx.strokeStyle = '#1F1D1B';
    ctx.lineWidth = crowded ? 3.8 : 7;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.strokeStyle = '#FFE066';
    ctx.lineWidth = crowded ? 1.8 : 3.2;
    ctx.stroke();
    ctx.restore();
  }
}

function drawSwapTargetPreview(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
  const alive = engine.players.filter((p) => p.alive);
  if (alive.length < 2) return;

  const isLocalTwoPlayer = !engine.onlineMode;
  const sourceIdx = isLocalTwoPlayer
    ? 0
    : engine.myPlayerId !== null
      ? alive.findIndex((p) => p.id === engine.myPlayerId)
      : -1;
  if (sourceIdx === -1) return;

  const src = alive[sourceIdx];
  const dst = alive[(sourceIdx + 1) % alive.length];
  if (!src || !dst || src.id === dst.id) return;

  const ready = engine.swapCooldown <= 0.01;
  const accent = ready ? '#F59F00' : '#868E96';
  const pulse = 0.5 + 0.5 * Math.sin(engine.time * 6.5);

  const x1 = src.x + src.w * 0.5;
  const y1 = src.y + src.h * 0.5;
  const x2 = dst.x + dst.w * 0.5;
  const y2 = dst.y + dst.h * 0.5;
  const dist = Math.hypot(x2 - x1, y2 - y1);

  ctx.save();

  // 1. Crisp pulsing 4-corner reticle brackets around ONLY your single swap destination
  const drawTargetBrackets = (target: PlayerState) => {
    const pad = 4 + pulse * 2.2;
    const bx = target.x - pad;
    const by = target.y - pad;
    const bw = target.w + pad * 2;
    const bh = target.h + pad * 2;
    const cornerLen = 7;

    ctx.globalAlpha = ready ? 0.92 : 0.42;
    ctx.lineCap = 'square';
    ctx.lineJoin = 'miter';

    const traceCorners = () => {
      ctx.beginPath();
      ctx.moveTo(bx, by + cornerLen);
      ctx.lineTo(bx, by);
      ctx.lineTo(bx + cornerLen, by);
      ctx.moveTo(bx + bw - cornerLen, by);
      ctx.lineTo(bx + bw, by);
      ctx.lineTo(bx + bw, by + cornerLen);
      ctx.moveTo(bx + bw, by + bh - cornerLen);
      ctx.lineTo(bx + bw, by + bh);
      ctx.lineTo(bx + bw - cornerLen, by + bh);
      ctx.moveTo(bx + cornerLen, by + bh);
      ctx.lineTo(bx, by + bh);
      ctx.lineTo(bx, by + bh - cornerLen);
    };

    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 4.2;
    traceCorners();
    ctx.stroke();

    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.1;
    traceCorners();
    ctx.stroke();
  };

  drawTargetBrackets(dst);

  // 2. Floating compact "⇄" target tag right above the destination player (zero screen-crossing lines!)
  const bob = pulse * 3;
  const badgeX = x2;
  const badgeY = dst.gravityDir === 1 ? dst.y - 27 - bob : dst.y + dst.h + 29 + bob;
  const badgeW = 22;
  const badgeH = 15;

  ctx.globalAlpha = ready ? 0.96 : 0.52;
  ctx.fillStyle = accent;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.8;
  roundRectPath(ctx, badgeX - badgeW * 0.5, badgeY - badgeH * 0.5, badgeW, badgeH, 4);
  ctx.fill();
  ctx.stroke();

  ctx.font = '800 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.ink;
  ctx.fillText('⇄', badgeX, badgeY + 0.5);

  // 3. Compact personal mini-compass chevron orbiting right around YOUR character
  //    Points directly toward your swap target without drawing any messy line across the map!
  if (dist >= 46) {
    const drawCompassArrow = (fromX: number, fromY: number, angle: number) => {
      const orbitR = 26 + pulse * 1.5;
      const tipX = fromX + Math.cos(angle) * (orbitR + 7);
      const tipY = fromY + Math.sin(angle) * (orbitR + 7);
      const baseX = fromX + Math.cos(angle) * orbitR;
      const baseY = fromY + Math.sin(angle) * orbitR;
      const perpX = -Math.sin(angle);
      const perpY = Math.cos(angle);

      ctx.globalAlpha = ready ? 0.92 : 0.38;
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(baseX + perpX * 5.2, baseY + perpY * 5.2);
      ctx.lineTo(baseX - Math.cos(angle) * 2.2, baseY - Math.sin(angle) * 2.2);
      ctx.lineTo(baseX - perpX * 5.2, baseY - perpY * 5.2);
      ctx.closePath();

      ctx.fillStyle = accent;
      ctx.fill();
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    };

    const angleToDst = Math.atan2(y2 - y1, x2 - x1);
    drawCompassArrow(x1, y1, angleToDst);

    // In Local 2P (exact mutual swap), show the matching mini-compass on P2 as well
    if (isLocalTwoPlayer) {
      drawCompassArrow(x2, y2, angleToDst + Math.PI);
    }
  }

  ctx.restore();
}

function drawWindStreaks(ctx: CanvasRenderingContext2D, wind: number, time: number): void {
  const dir = Math.sign(wind);
  const speed = Math.min(480, Math.abs(wind) * 1.9);
  ctx.save();
  ctx.strokeStyle = 'rgba(31, 29, 27, 0.14)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';

  for (let i = 0; i < 14; i++) {
    const rowY = 58 + ((i * 37) % (WORLD_H - 110));
    const len = 38 + (i % 4) * 18;
    const rawX = ((i * 193 + time * speed * dir) % (WORLD_W + 120) + (WORLD_W + 120)) % (WORLD_W + 120) - 60;
    ctx.beginPath();
    ctx.moveTo(rawX, rowY);
    ctx.lineTo(rawX + len * dir, rowY);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSpike(ctx: CanvasRenderingContext2D, spike: SpikeState, _time: number): void {
  if (spike.state !== 'active') return;

  // Active spike triangles extending smoothly
  if (spike.y > WORLD_H + 40) return;
  const drawH = spike.h * spike.extendProgress;
  const baseY = spike.direction === 'up' ? spike.y + spike.h : spike.y;
  const fill = spike.mode === 'static' ? PALETTE.spikeDark : PALETTE.spikeRed;

  drawSpikeTriangles(ctx, spike.x, baseY, spike.w, drawH, spike.direction, fill);
}

function drawSpikeTriangles(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  w: number,
  h: number,
  direction: 'up' | 'down',
  color: string,
): void {
  if (h <= 1) return;
  const count = Math.max(2, Math.round(w / 15));
  const toothW = w / count;

  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'miter';

  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const tx = x + i * toothW;
    const tipY = direction === 'up' ? baseY - h : baseY + h;
    ctx.moveTo(tx, baseY);
    ctx.lineTo(tx + toothW * 0.5, tipY);
    ctx.lineTo(tx + toothW, baseY);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sharp highlight stripe on each spike for crisp Level Devil silhouette
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  for (let i = 0; i < count; i++) {
    const tx = x + i * toothW;
    const tipY = direction === 'up' ? baseY - h : baseY + h;
    ctx.beginPath();
    ctx.moveTo(tx + toothW * 0.5, tipY + (direction === 'up' ? 3 : -3));
    ctx.lineTo(tx + toothW * 0.32, baseY);
    ctx.lineTo(tx + toothW * 0.5, baseY);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawKey(ctx: CanvasRenderingContext2D, key: KeyState, time: number): void {
  const yOff = key.collected ? 0 : Math.sin(key.bobPhase) * 5;
  const scale = key.collected ? 0.78 : 1;

  // Subtle glow ring when uncollected
  if (!key.collected) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 4.5);
    ctx.save();
    ctx.fillStyle = `rgba(245, 159, 0, ${(0.14 + pulse * 0.1).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(key.x, key.y + yOff, 18 + pulse * 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawKeyGraphic(ctx, key.x, key.y + yOff, scale);
}

function drawKeyGraphic(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  ctx.fillStyle = PALETTE.gold;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2.2;

  // Key shaft & teeth
  ctx.beginPath();
  ctx.rect(0, -3, 15, 6);
  ctx.rect(7, 3, 3.5, 5);
  ctx.rect(12, 3, 3.5, 6);
  ctx.fill();
  ctx.stroke();

  // Key bow (ring)
  ctx.beginPath();
  ctx.arc(-6, 0, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Inner hole
  ctx.fillStyle = PALETTE.bg;
  ctx.beginPath();
  ctx.arc(-6, 0, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Specular glint
  ctx.fillStyle = PALETTE.goldLight;
  ctx.fillRect(-9, -5, 4, 2.5);

  ctx.restore();
}

function drawDoor(
  ctx: CanvasRenderingContext2D,
  door: DoorState,
  unlocked: boolean,
  time: number,
  totalPlayers: number,
): void {
  ctx.save();

  const { x, y, w, h } = door;

  // Outer thick frame
  ctx.fillStyle = PALETTE.doorFrame;
  ctx.fillRect(x - 4, y - 4, w + 8, h + 4);

  // Inner doorway cavity (warm glowing cream when unlocked!)
  if (unlocked) {
    ctx.fillStyle = PALETTE.doorOpenGlow;
    ctx.fillRect(x, y, w, h);

    // Warm light beams inside open door
    const pulse = 0.5 + 0.5 * Math.sin(time * 5);
    ctx.fillStyle = `rgba(245, 159, 0, ${(0.16 + pulse * 0.14).toFixed(2)})`;
    ctx.fillRect(x + 4, y + 4, w - 8, h - 4);
  } else {
    ctx.fillStyle = PALETTE.doorWood;
    ctx.fillRect(x, y, w, h);

    // Panel detail
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 7, y + 8, w - 14, h * 0.42);
    ctx.strokeRect(x + 7, y + h * 0.56, w - 14, h * 0.34);

    // Padlock icon centered on locked door
    const lx = x + w * 0.5;
    const ly = y + h * 0.5;
    ctx.strokeStyle = '#FFD43B';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(lx, ly - 5, 5.5, Math.PI, 0);
    ctx.stroke();

    ctx.fillStyle = '#F59F00';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.fillRect(lx - 8, ly - 4, 16, 13);
    ctx.strokeRect(lx - 8, ly - 4, 16, 13);
  }

  // Swinging door leaf visual when unlocked
  if (unlocked && door.openAnim > 0.05) {
    const leafW = Math.max(6, w * (1 - door.openAnim * 0.82));
    ctx.fillStyle = PALETTE.doorWood;
    ctx.fillRect(x, y, leafW, h);
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, leafW, h);
  }

  // Co-op readiness indicator above door when unlocked (0/N .. N/N)
  if (unlocked) {
    const cx = x + w * 0.5;
    const by = y - 16;
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle =
      totalPlayers > 0 && door.playersTouching === totalPlayers ? '#2F9E44' : PALETTE.ink;
    ctx.fillText(`${door.playersTouching}/${totalPlayers}`, cx, by);
  }

  ctx.restore();
}

function drawPlayer(
  ctx: CanvasRenderingContext2D,
  p: PlayerState,
  showTag: boolean,
  isSelf: boolean,
): void {
  ctx.save();

  // Anchor squash & stretch cleanly at the player's feet (bottom when normal, top when gravity-inverted!)
  const pivotX = p.x + p.w * 0.5;
  const pivotY = p.gravityDir === 1 ? p.y + p.h : p.y;
  ctx.translate(pivotX, pivotY);
  ctx.scale(p.scaleX, p.scaleY * p.gravityDir);

  const halfW = p.w * 0.5;
  const h = p.h;

  // Crisp subtle drop shadow on ground when grounded
  if (p.grounded) {
    ctx.fillStyle = 'rgba(31, 29, 27, 0.14)';
    ctx.fillRect(-halfW + 2, -2, p.w - 4, 4);
  }

  // Main cute square body with slight 4px rounded corners
  const radius = 5;
  ctx.fillStyle = p.color;
  roundRectPath(ctx, -halfW, -h, p.w, h, radius);
  ctx.fill();

  // Subtle bottom shading strip for tactile pop
  ctx.fillStyle = p.darkColor;
  ctx.globalAlpha = 0.25;
  ctx.fillRect(-halfW + 2, -6, p.w - 4, 4);
  ctx.globalAlpha = 1;

  // Bold dark ink outline (Pico Park x Level Devil signature)
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2.5;
  roundRectPath(ctx, -halfW, -h, p.w, h, radius);
  ctx.stroke();

  // Expressive Eyes tracking movement direction!
  const eyeOffsetX = p.lookX * 3.8;
  const eyeOffsetY = p.lookY * 2.6;
  const eyeCenterY = -h * 0.56 + eyeOffsetY;
  const leftEyeX = -6.2 + eyeOffsetX;
  const rightEyeX = 6.2 + eyeOffsetX;

  const isBlinking = p.blinkDuration > 0;
  const isSquishedByPartner = p.hasPlayerOnHead;

  if (isBlinking || isSquishedByPartner) {
    // Cute "> <" or closed happy-squint eyes when partner stands on head!
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (isSquishedByPartner) {
      // "> <" effort eyes!
      ctx.moveTo(leftEyeX - 3, eyeCenterY - 2.5);
      ctx.lineTo(leftEyeX + 2, eyeCenterY);
      ctx.lineTo(leftEyeX - 3, eyeCenterY + 2.5);

      ctx.moveTo(rightEyeX + 3, eyeCenterY - 2.5);
      ctx.lineTo(rightEyeX - 2, eyeCenterY);
      ctx.lineTo(rightEyeX + 3, eyeCenterY + 2.5);
    } else {
      ctx.moveTo(leftEyeX - 3.5, eyeCenterY);
      ctx.lineTo(leftEyeX + 3.5, eyeCenterY);
      ctx.moveTo(rightEyeX - 3.5, eyeCenterY);
      ctx.lineTo(rightEyeX + 3.5, eyeCenterY);
    }
    ctx.stroke();
  } else {
    // Big crisp white sclera
    const eyeR = p.worried ? 5.2 : 4.6;
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.6;

    ctx.beginPath();
    ctx.arc(leftEyeX, eyeCenterY, eyeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(rightEyeX, eyeCenterY, eyeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Pupils shifting toward facing & velocity direction
    const pupilShiftX = p.lookX * 1.9;
    const pupilShiftY = p.lookY * 1.5;
    const pupilR = p.worried ? 1.8 : 2.3;

    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.arc(leftEyeX + pupilShiftX, eyeCenterY + pupilShiftY, pupilR, 0, Math.PI * 2);
    ctx.arc(rightEyeX + pupilShiftX, eyeCenterY + pupilShiftY, pupilR, 0, Math.PI * 2);
    ctx.fill();

    // Worried tiny "O" mouth when falling or near warning spike
    if (p.worried) {
      ctx.fillStyle = PALETTE.ink;
      ctx.beginPath();
      ctx.arc(eyeOffsetX * 0.7, eyeCenterY + 8.5, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();

  // Crisp name tag above head (and sharp self-pointer arrow in Online mode)
  if (showTag) {
    ctx.save();
    const cx = p.x + p.w * 0.5;
    const tagY = p.gravityDir === 1 ? p.y - 8 : p.y + p.h + 15;
    const label = p.name.length > 10 ? `${p.name.slice(0, 9)}…` : p.name;

    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';

    // Subtle cream halo behind name tag so every color reads sharply in a 10-player crowd
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(250, 247, 242, 0.92)';
    ctx.strokeText(label, cx, tagY);
    ctx.fillStyle = p.darkColor;
    ctx.fillText(label, cx, tagY);

    if (isSelf) {
      const arrowTipY = p.gravityDir === 1 ? tagY - 11 : tagY + 5;
      const arrowDir = p.gravityDir === 1 ? -1 : 1;
      ctx.fillStyle = p.color;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx, arrowTipY);
      ctx.lineTo(cx - 4.5, arrowTipY + arrowDir * 6);
      ctx.lineTo(cx + 4.5, arrowTipY + arrowDir * 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawParticles(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
  for (let i = 0; i < engine.particles.length; i++) {
    const pt = engine.particles[i];
    if (!pt.active) continue;

    const alpha = Math.max(0, Math.min(1, pt.life / pt.maxLife));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.rotation);

    const half = pt.size * 0.5;
    ctx.fillStyle = pt.color;
    ctx.fillRect(-half, -half, pt.size, pt.size);

    if (pt.outline) {
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-half, -half, pt.size, pt.size);
    }
    ctx.restore();
  }
}

function drawTrollBanner(
  ctx: CanvasRenderingContext2D,
  text: string,
  timer: number,
  maxTimer: number,
  accent: 'danger' | 'curse' = 'danger',
): void {
  const elapsed = maxTimer - timer;
  const popScale = elapsed < 0.12 ? 0.82 + (elapsed / 0.12) * 0.18 : 1;
  const fadeAlpha = timer < 0.25 ? timer / 0.25 : 1;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, fadeAlpha));
  ctx.translate(WORLD_W * 0.5, 134);
  ctx.scale(popScale, popScale);

  ctx.font = '800 22px "Bricolage Grotesque", sans-serif';
  const metrics = ctx.measureText(text);
  const padX = 22;
  const boxW = metrics.width + padX * 2;
  const boxH = 44;

  // Hard offset shadow (Level Devil comic card)
  ctx.fillStyle = PALETTE.ink;
  ctx.fillRect(-boxW * 0.5 + 4, -boxH * 0.5 + 4, boxW, boxH);

  // Cream/violet card with crisp border
  ctx.fillStyle = accent === 'curse' ? '#F3F0FF' : '#FAF7F2';
  ctx.fillRect(-boxW * 0.5, -boxH * 0.5, boxW, boxH);

  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(-boxW * 0.5, -boxH * 0.5, boxW, boxH);

  ctx.fillStyle = accent === 'curse' ? '#6741D9' : '#C92A2A';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 1);

  ctx.restore();
}

function drawRestartPrompt(ctx: CanvasRenderingContext2D, time: number): void {
  const pulse = 0.72 + 0.28 * Math.sin(time * 5.2);
  const text = 'Nhấn phím bất kỳ để chơi lại';

  ctx.save();
  ctx.globalAlpha = pulse;
  ctx.translate(WORLD_W * 0.5, 184);

  ctx.font = '700 14px "Plus Jakarta Sans", sans-serif';
  const metrics = ctx.measureText(text);
  const padX = 16;
  const boxW = metrics.width + padX * 2;
  const boxH = 30;

  ctx.fillStyle = PALETTE.ink;
  ctx.fillRect(-boxW * 0.5 + 3, -boxH * 0.5 + 3, boxW, boxH);

  ctx.fillStyle = '#FFF9DB';
  ctx.fillRect(-boxW * 0.5, -boxH * 0.5, boxW, boxH);

  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(-boxW * 0.5, -boxH * 0.5, boxW, boxH);

  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 1);
  ctx.restore();
}

function drawLevelClearBanner(ctx: CanvasRenderingContext2D, text: string): void {
  ctx.save();
  ctx.translate(WORLD_W * 0.5, WORLD_H * 0.42);

  ctx.font = '800 32px "Bricolage Grotesque", sans-serif';
  const metrics = ctx.measureText(text);
  const boxW = metrics.width + 52;
  const boxH = 62;

  ctx.fillStyle = PALETTE.ink;
  ctx.fillRect(-boxW * 0.5 + 5, -boxH * 0.5 + 5, boxW, boxH);

  ctx.fillStyle = '#FFF9DB';
  ctx.fillRect(-boxW * 0.5, -boxH * 0.5, boxW, boxH);

  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 3;
  ctx.strokeRect(-boxW * 0.5, -boxH * 0.5, boxW, boxH);

  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 2);

  ctx.restore();
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
