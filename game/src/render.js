// Emberline renderer: the ash-ford board, distinct unit silhouettes,
// movement and range overlays that never hide the board, the initiative
// strip, and the side panel with unit card, forecast, abilities and log.

import { BOARD, ENCOUNTERS, PANEL, STATUS_INFO, TERRAIN, VIEW } from './config.js';
import {
  abilityTargets, activeUnit, forecast, foesAlive, heroesAlive,
  pathTo, reachable, terrainAt, terrainChar, unitAt,
} from './engine.js';
import { clamp, manhattan, tileHash } from './random.js';
import { isMuted } from './audio.js';

export const tileCenter = (x, y) => ({
  x: BOARD.x + x * BOARD.tile + BOARD.tile / 2,
  y: BOARD.y + y * BOARD.tile + BOARD.tile / 2,
});

// Clickable regions rebuilt every frame; input.js reads this list.
export const buttons = [];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size = 14, color = '#f3e9d7', align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function wrap(ctx, str, x, y, maxWidth, size, color, lineHeight = 17) {
  ctx.font = `600 ${size}px Georgia, serif`;
  const words = str.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxWidth && line) {
      text(ctx, line.trim(), x, cy, size, color);
      line = '';
      cy += lineHeight;
    }
    line += word + ' ';
  }
  if (line.trim()) text(ctx, line.trim(), x, cy, size, color);
  return cy + lineHeight;
}

export function draw(ctx, game) {
  buttons.length = 0;
  ctx.save();
  if (game.shake > 0) {
    const s = game.shake * 10;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  drawBackdrop(ctx, game);
  drawBoard(ctx, game);
  drawOverlays(ctx, game);
  drawUnits(ctx, game);
  drawEffects(ctx, game);
  ctx.restore();
  if (game.screen === 'battle' || game.screen === 'title') {
    drawTopBar(ctx, game);
    drawPanel(ctx, game);
  }
  if (game.screen === 'title') drawTitle(ctx, game);
  if (game.screen === 'boon') drawBoon(ctx, game);
  if (game.screen === 'end') drawEnd(ctx, game);
  if (game.help) drawHelp(ctx);
}

function drawBackdrop(ctx, game) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  grad.addColorStop(0, '#241a2e');
  grad.addColorStop(0.45, '#3a2333');
  grad.addColorStop(1, '#1c141f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Distant volcano silhouettes and drifting embers.
  ctx.fillStyle = '#2c1e33';
  ctx.beginPath();
  ctx.moveTo(0, 90); ctx.lineTo(180, 18); ctx.lineTo(360, 90); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(560, 90); ctx.lineTo(760, 8); ctx.lineTo(960, 90); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,122,69,0.8)';
  ctx.beginPath(); ctx.ellipse(760, 14, 13, 3, 0, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 42; i++) {
    const x = (tileHash(i, 3, 9) * VIEW.w + game.time * (6 + i % 5)) % VIEW.w;
    const y = (tileHash(i, 7, 4) * VIEW.h + Math.sin(game.time + i) * 8 + VIEW.h) % VIEW.h;
    ctx.fillStyle = `rgba(255,${140 + (i % 60)},70,${0.25 + 0.3 * Math.abs(Math.sin(game.time * 0.7 + i))})`;
    ctx.beginPath(); ctx.arc(x, y, 1.4, 0, Math.PI * 2); ctx.fill();
  }
}

const TILE_COLORS = {
  '.': ['#66525c', '#5c4a54'],
  '^': ['#7d6870', '#71606a'],
  'T': ['#44513f', '#3d4939'],
  '~': ['#2e5f74', '#2a576b'],
  'V': ['#4a3436', '#423032'],
  'S': ['#5f5540', '#574e3a'],
  '#': ['#3c333d', '#352d36'],
};

function drawBoard(ctx, game) {
  // Board frame with a warm rim.
  ctx.fillStyle = '#171019';
  roundRect(ctx, BOARD.x - 8, BOARD.y - 8, BOARD.cols * BOARD.tile + 16, BOARD.rows * BOARD.tile + 16, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(232,179,75,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  for (let y = 0; y < BOARD.rows; y++) {
    for (let x = 0; x < BOARD.cols; x++) {
      const ch = terrainChar(game, x, y);
      const px = BOARD.x + x * BOARD.tile;
      const py = BOARD.y + y * BOARD.tile;
      const [a, b] = TILE_COLORS[ch];
      ctx.fillStyle = (x + y) % 2 ? a : b;
      ctx.fillRect(px + 1, py + 1, BOARD.tile - 2, BOARD.tile - 2);
      // Deterministic ash speckle.
      ctx.fillStyle = 'rgba(255,240,220,0.10)';
      for (let i = 0; i < 4; i++) {
        const sx = px + 6 + tileHash(x, y, i) * (BOARD.tile - 12);
        const sy = py + 6 + tileHash(y, x, i + 8) * (BOARD.tile - 12);
        ctx.fillRect(sx, sy, 2.4, 2.4);
      }
      drawTerrainMark(ctx, game, ch, px, py, x, y);
    }
  }
}

function drawTerrainMark(ctx, game, ch, px, py, x, y) {
  const cx = px + BOARD.tile / 2;
  const cy = py + BOARD.tile / 2;
  if (ch === '^') {
    ctx.fillStyle = 'rgba(255,225,180,0.20)';
    ctx.beginPath();
    ctx.moveTo(px + 8, py + BOARD.tile - 10);
    ctx.lineTo(cx, py + 12);
    ctx.lineTo(px + BOARD.tile - 8, py + BOARD.tile - 10);
    ctx.closePath(); ctx.fill();
    text(ctx, '▲', cx, py + 16, 13, '#ffd9a0', 'center');
  } else if (ch === 'T') {
    for (let i = 0; i < 5; i++) {
      const tx = px + 12 + tileHash(x, y, i + 20) * 46;
      const ty = py + 16 + tileHash(y, x, i + 30) * 38;
      ctx.fillStyle = '#5d7350';
      ctx.beginPath();
      ctx.moveTo(tx, ty - 13); ctx.lineTo(tx - 8, ty + 8); ctx.lineTo(tx + 8, ty + 8);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#33402c';
      ctx.fillRect(tx - 1.5, ty + 8, 3, 6);
    }
  } else if (ch === '~') {
    ctx.strokeStyle = 'rgba(160,225,245,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 18 + i * 18;
      const off = Math.sin(game.time * 1.6 + x + i * 2) * 4;
      ctx.beginPath();
      ctx.moveTo(px + 10 + off, wy);
      ctx.quadraticCurveTo(cx, wy - 6, px + BOARD.tile - 10 + off, wy);
      ctx.stroke();
    }
  } else if (ch === 'V') {
    const warn = game.round % 3 === 2;
    const pulse = 0.55 + 0.45 * Math.sin(game.time * (warn ? 7 : 2.4) + x);
    const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 30);
    glow.addColorStop(0, `rgba(255,${warn ? 90 : 140},50,${0.75 * pulse})`);
    glow.addColorStop(1, 'rgba(255,90,40,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, cy, 30, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2b1d1f';
    ctx.beginPath(); ctx.ellipse(cx, cy + 4, 17, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = warn ? '#ff5a3c' : '#ff9a5c';
    ctx.beginPath(); ctx.ellipse(cx, cy + 3, 11, 5.5, 0, 0, Math.PI * 2); ctx.fill();
    if (warn) text(ctx, '⚠ ERUPTS', cx, py + 12, 11, '#ffb37a', 'center', 800);
  } else if (ch === 'S') {
    const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 34);
    glow.addColorStop(0, 'rgba(255,220,140,0.5)');
    glow.addColorStop(1, 'rgba(255,220,140,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a2f22';
    ctx.fillRect(cx - 2, cy - 4, 4, 22);
    ctx.fillStyle = '#ffe9a3';
    roundRect(ctx, cx - 8, cy - 20, 16, 18, 4); ctx.fill();
    ctx.strokeStyle = '#8a6a35'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, '✦', cx, cy - 11, 13, '#b5791f', 'center', 800);
  } else if (ch === '#') {
    ctx.fillStyle = '#574b58';
    ctx.beginPath();
    ctx.moveTo(px + 10, py + BOARD.tile - 8);
    ctx.lineTo(px + 22, py + 20); ctx.lineTo(cx + 6, py + 10);
    ctx.lineTo(px + BOARD.tile - 12, py + 30);
    ctx.lineTo(px + BOARD.tile - 8, py + BOARD.tile - 8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,230,200,0.16)';
    ctx.beginPath();
    ctx.moveTo(cx + 6, py + 10); ctx.lineTo(px + BOARD.tile - 12, py + 30);
    ctx.lineTo(cx, py + 34); ctx.closePath(); ctx.fill();
  }
}

function drawOverlays(ctx, game) {
  if (game.screen !== 'battle') return;
  const unit = activeUnit(game);
  if (!unit || unit.side !== 'hero') {
    drawCursor(ctx, game);
    return;
  }
  if (game.targeting === 'ability' && unit.ability) {
    for (const tile of abilityTargets(game, unit)) {
      const px = BOARD.x + tile.x * BOARD.tile;
      const py = BOARD.y + tile.y * BOARD.tile;
      ctx.fillStyle = 'rgba(255,210,90,0.20)';
      ctx.fillRect(px + 2, py + 2, BOARD.tile - 4, BOARD.tile - 4);
      ctx.strokeStyle = 'rgba(255,210,90,0.65)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px + 3, py + 3, BOARD.tile - 6, BOARD.tile - 6);
    }
    if (game.hover && unit.ability.aoe) {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = game.hover.x + dx, y = game.hover.y + dy;
        if (x < 0 || y < 0 || x >= BOARD.cols || y >= BOARD.rows) continue;
        ctx.fillStyle = 'rgba(255,90,50,0.35)';
        ctx.fillRect(BOARD.x + x * BOARD.tile + 2, BOARD.y + y * BOARD.tile + 2,
          BOARD.tile - 4, BOARD.tile - 4);
      }
    }
  } else {
    if (!unit.moved) {
      const reach = reachable(game, unit);
      game._reach = reach;
      for (const tileKey of reach.dist.keys()) {
        const [x, y] = tileKey.split(',').map(Number);
        if (x === unit.x && y === unit.y) continue;
        const c = tileCenter(x, y);
        ctx.fillStyle = 'rgba(110,190,255,0.22)';
        ctx.beginPath(); ctx.arc(c.x, c.y, 11, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(190,230,255,0.95)';
        ctx.beginPath(); ctx.arc(c.x, c.y, 4.5, 0, Math.PI * 2); ctx.fill();
      }
      // Path preview to the hovered tile.
      if (game.hover && reach.dist.has(game.hover.x + ',' + game.hover.y)) {
        const path = pathTo(reach, game.hover.x, game.hover.y);
        ctx.strokeStyle = 'rgba(190,230,255,0.95)';
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        path.forEach((step, i) => {
          const c = tileCenter(step.x, step.y);
          if (i === 0) ctx.moveTo(c.x, c.y); else ctx.lineTo(c.x, c.y);
        });
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    if (!unit.acted) {
      // Attack range: red corner brackets, board stays readable.
      for (let y = 0; y < BOARD.rows; y++) {
        for (let x = 0; x < BOARD.cols; x++) {
          const d = manhattan(unit, { x, y });
          if (d < unit.range[0] || d > unit.range[1]) continue;
          const foe = unitAt(game, x, y);
          const px = BOARD.x + x * BOARD.tile;
          const py = BOARD.y + y * BOARD.tile;
          ctx.strokeStyle = foe && foe.side === 'foe'
            ? 'rgba(255,80,55,0.98)' : 'rgba(255,110,80,0.38)';
          ctx.lineWidth = foe && foe.side === 'foe' ? 3.4 : 2;
          const L = 13;
          for (const [cx, cy, sx, sy] of [
            [px + 3, py + 3, 1, 1], [px + BOARD.tile - 3, py + 3, -1, 1],
            [px + 3, py + BOARD.tile - 3, 1, -1],
            [px + BOARD.tile - 3, py + BOARD.tile - 3, -1, -1],
          ]) {
            ctx.beginPath();
            ctx.moveTo(cx + sx * L, cy);
            ctx.lineTo(cx, cy);
            ctx.lineTo(cx, cy + sy * L);
            ctx.stroke();
          }
        }
      }
    }
  }
  drawCursor(ctx, game);
}

function drawCursor(ctx, game) {
  const tile = game.hover || game.cursor;
  if (!tile) return;
  const px = BOARD.x + tile.x * BOARD.tile;
  const py = BOARD.y + tile.y * BOARD.tile;
  ctx.strokeStyle = 'rgba(255,240,200,0.9)';
  ctx.lineWidth = 2;
  roundRect(ctx, px + 2, py + 2, BOARD.tile - 4, BOARD.tile - 4, 8);
  ctx.stroke();
}

// --- unit silhouettes --------------------------------------------------------

function drawUnits(ctx, game) {
  const sorted = [...game.units].filter((u) => u.alive).sort((a, b) => a.py - b.py);
  const active = activeUnit(game);
  for (const unit of sorted) {
    const c = tileCenter(unit.px, unit.py);
    let ox = 0, oy = Math.sin(game.time * 2.2 + unit.uid * 1.7) * 1.6;
    if (unit.lunge > 0) {
      const k = Math.sin((0.28 - unit.lunge) / 0.28 * Math.PI) * 13;
      ox = unit.lungeDir[0] * k;
      oy += unit.lungeDir[1] * k;
    }
    const x = c.x + ox, y = c.y + oy;
    // Ground ring: gold for the active unit, blue/red by side.
    ctx.strokeStyle = unit === active ? '#ffd23c'
      : unit.side === 'hero' ? 'rgba(110,190,255,0.75)' : 'rgba(255,90,60,0.75)';
    ctx.lineWidth = unit === active ? 3.4 : 2;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y + 24, 24, 9, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(c.x, c.y + 25, 19, 7, 0, 0, Math.PI * 2); ctx.fill();
    drawFigure(ctx, unit, x, y, game.time);
    if (unit.flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${unit.flash * 1.5})`;
      ctx.beginPath(); ctx.arc(x, y, 24, 0, Math.PI * 2); ctx.fill();
    }
    drawUnitBars(ctx, unit, c.x, c.y);
  }
}

function drawUnitBars(ctx, unit, cx, cy) {
  const w = 46;
  const x = cx - w / 2;
  const y = cy + 30;
  ctx.fillStyle = 'rgba(10,6,12,0.75)';
  roundRect(ctx, x - 1, y - 1, w + 2, 8, 3); ctx.fill();
  const frac = clamp(unit.hp / unit.maxHp, 0, 1);
  ctx.fillStyle = unit.side === 'hero'
    ? (frac > 0.35 ? '#69d97a' : '#ffb03a') : '#ff6a4a';
  roundRect(ctx, x, y, w * frac, 6, 3); ctx.fill();
  if (unit.shield > 0) {
    ctx.fillStyle = '#9fd8ff';
    roundRect(ctx, x, y - 5, Math.min(w, unit.shield * 3), 3.5, 2); ctx.fill();
  }
  text(ctx, `${unit.hp}`, cx, y + 3.5, 10, '#fff', 'center', 800);
  // Status pips above the head.
  let sx = cx - 16;
  for (const status of Object.keys(unit.status)) {
    const info = STATUS_INFO[status];
    if (!info) continue;
    ctx.fillStyle = info.color;
    ctx.beginPath(); ctx.arc(sx, cy - 34, 7, 0, Math.PI * 2); ctx.fill();
    text(ctx, info.label[0], sx, cy - 33.5, 9, '#241a12', 'center', 800);
    sx += 16;
  }
}

function drawFigure(ctx, unit, x, y, time) {
  const c = unit.color;
  const dark = '#2a1f2b';
  ctx.lineCap = 'round';
  switch (unit.shape) {
    case 'warden': {
      ctx.fillStyle = '#7a5a2e';
      ctx.beginPath(); ctx.moveTo(x - 13, y + 22); ctx.lineTo(x - 9, y - 8);
      ctx.lineTo(x + 9, y - 8); ctx.lineTo(x + 13, y + 22); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c; // great shield
      ctx.beginPath();
      ctx.moveTo(x - 20, y - 14); ctx.lineTo(x - 4, y - 18); ctx.lineTo(x - 4, y + 16);
      ctx.lineTo(x - 12, y + 24); ctx.lineTo(x - 20, y + 16); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#8a6a35'; ctx.lineWidth = 2; ctx.stroke();
      text(ctx, '✦', x - 12, y, 15, '#7a4d12', 'center', 800);
      ctx.strokeStyle = '#d9c9a8'; ctx.lineWidth = 3.4; // spear
      ctx.beginPath(); ctx.moveTo(x + 13, y + 20); ctx.lineTo(x + 19, y - 24); ctx.stroke();
      ctx.fillStyle = '#e8e2d2';
      ctx.beginPath(); ctx.moveTo(x + 19, y - 32); ctx.lineTo(x + 15, y - 22);
      ctx.lineTo(x + 23, y - 22); ctx.closePath(); ctx.fill();
      head(ctx, x, y - 17, '#e8b98a', '#5a4632');
      break;
    }
    case 'archer': {
      cloak(ctx, x, y, '#8a4a2e');
      head(ctx, x, y - 16, '#e8b98a', '#6e3a24');
      ctx.strokeStyle = '#5a3a22'; ctx.lineWidth = 3.4; // bow
      ctx.beginPath(); ctx.arc(x + 15, y - 2, 19, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,240,210,0.85)'; ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x + 15 + 19 * Math.cos(-1.25), y - 2 + 19 * Math.sin(-1.25));
      ctx.lineTo(x + 15 + 19 * Math.cos(1.25), y - 2 + 19 * Math.sin(1.25));
      ctx.stroke();
      ctx.fillStyle = c; // ember arrow nocked
      ctx.beginPath(); ctx.arc(x + 13, y - 2, 4, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'tide': {
      cloak(ctx, x, y, '#256a7d');
      head(ctx, x, y - 16, '#d9a878', '#1d4a5a');
      ctx.strokeStyle = '#7a5a3a'; ctx.lineWidth = 3.4; // wave staff
      ctx.beginPath(); ctx.moveTo(x + 14, y + 22); ctx.lineTo(x + 14, y - 18); ctx.stroke();
      ctx.strokeStyle = c; ctx.lineWidth = 3.6;
      ctx.beginPath(); ctx.arc(x + 14, y - 24, 8, Math.PI * 0.9, Math.PI * 2.15); ctx.stroke();
      ctx.fillStyle = '#bdeffb';
      ctx.beginPath(); ctx.arc(x + 14, y - 24, 3.6, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'sage': {
      cloak(ctx, x, y, '#8a7434');
      head(ctx, x, y - 16, '#e8c49a', '#e8e2d2');
      ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 3.2; // lantern pole
      ctx.beginPath(); ctx.moveTo(x + 15, y + 22); ctx.lineTo(x + 15, y - 26);
      ctx.lineTo(x + 24, y - 26); ctx.stroke();
      const glow = ctx.createRadialGradient(x + 24, y - 16, 2, x + 24, y - 16, 22);
      glow.addColorStop(0, 'rgba(255,233,163,0.85)');
      glow.addColorStop(1, 'rgba(255,233,163,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(x + 24, y - 16, 22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe9a3';
      roundRect(ctx, x + 18, y - 24, 12, 15, 3); ctx.fill();
      ctx.strokeStyle = '#8a6a35'; ctx.lineWidth = 1.8; ctx.stroke();
      break;
    }
    case 'skirmisher': {
      cloak(ctx, x, y, '#4a3566');
      head(ctx, x, y - 15, '#c98f66', '#2e2140');
      ctx.strokeStyle = '#e8e2f2'; ctx.lineWidth = 3; // twin blades
      ctx.beginPath(); ctx.moveTo(x - 12, y + 4); ctx.lineTo(x - 24, y - 10); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + 12, y + 4); ctx.lineTo(x + 24, y - 10); ctx.stroke();
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc(x, y - 2, 4, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'imp': {
      ctx.fillStyle = '#7d2e22';
      ctx.beginPath(); ctx.ellipse(x, y + 6, 14, 17, 0, 0, Math.PI * 2); ctx.fill();
      head(ctx, x, y - 14, '#c9553a', null);
      ctx.fillStyle = '#3a2018'; // horns
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(x + s * 7, y - 20); ctx.lineTo(x + s * 16, y - 30);
        ctx.lineTo(x + s * 12, y - 16); ctx.closePath(); ctx.fill();
      }
      eyes(ctx, x, y - 14, '#ffd23c');
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc(x, y + 4, 5 + Math.sin(time * 5 + unit.uid) * 1.2, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'hound': {
      ctx.fillStyle = '#6e4530';
      ctx.beginPath(); ctx.ellipse(x, y + 8, 21, 11, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x - 20, y + 1, 10, 8, -0.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#54331f'; // ears + legs
      ctx.beginPath(); ctx.moveTo(x - 26, y - 6); ctx.lineTo(x - 30, y - 17);
      ctx.lineTo(x - 19, y - 9); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#54331f'; ctx.lineWidth = 4;
      for (const lx of [-13, -5, 9, 16]) {
        ctx.beginPath(); ctx.moveTo(x + lx, y + 15); ctx.lineTo(x + lx, y + 25); ctx.stroke();
      }
      ctx.strokeStyle = c; ctx.lineWidth = 3.4; // ember tail
      ctx.beginPath(); ctx.moveTo(x + 20, y + 4);
      ctx.quadraticCurveTo(x + 30, y - 6, x + 27, y - 15); ctx.stroke();
      eyes(ctx, x - 22, y, '#ffd23c', 5);
      break;
    }
    case 'spitter': {
      ctx.fillStyle = '#6e2e44';
      ctx.beginPath(); ctx.ellipse(x, y + 8, 15, 16, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = c; // glowing throat sac
      ctx.beginPath(); ctx.arc(x, y - 4, 10 + Math.sin(time * 3.4 + unit.uid) * 1.6, 0, Math.PI * 2); ctx.fill();
      head(ctx, x, y - 19, '#a04a63', null);
      eyes(ctx, x, y - 19, '#ffe9a3');
      ctx.strokeStyle = '#6e2e44'; ctx.lineWidth = 4;
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(x + s * 12, y + 2);
        ctx.lineTo(x + s * 22, y + 14); ctx.stroke();
      }
      break;
    }
    case 'brute': {
      ctx.fillStyle = '#5c5044';
      roundRect(ctx, x - 21, y - 16, 42, 40, 10); ctx.fill();
      ctx.fillStyle = '#6e6050';
      roundRect(ctx, x - 21, y - 16, 42, 14, 8); ctx.fill();
      head(ctx, x, y - 20, '#8d7d6b', null, 10);
      eyes(ctx, x, y - 20, '#ff7a45', 5);
      ctx.strokeStyle = '#4a4038'; ctx.lineWidth = 8; // slab arms
      ctx.beginPath(); ctx.moveTo(x - 20, y - 6); ctx.lineTo(x - 27, y + 18); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + 20, y - 6); ctx.lineTo(x + 27, y + 18); ctx.stroke();
      ctx.strokeStyle = '#ff7a45'; ctx.lineWidth = 2; // magma cracks
      ctx.beginPath(); ctx.moveTo(x - 10, y - 2); ctx.lineTo(x - 2, y + 8);
      ctx.lineTo(x - 8, y + 18); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + 8, y + 2); ctx.lineTo(x + 14, y + 12); ctx.stroke();
      break;
    }
    case 'wraith': {
      const hover = Math.sin(time * 2.6 + unit.uid) * 3;
      ctx.fillStyle = 'rgba(70,120,110,0.88)';
      ctx.beginPath();
      ctx.moveTo(x - 14, y + 24 + hover);
      ctx.quadraticCurveTo(x - 17, y - 14 + hover, x, y - 22 + hover);
      ctx.quadraticCurveTo(x + 17, y - 14 + hover, x + 14, y + 24 + hover);
      ctx.lineTo(x + 7, y + 16 + hover); ctx.lineTo(x, y + 25 + hover);
      ctx.lineTo(x - 7, y + 16 + hover);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#16211f';
      ctx.beginPath(); ctx.ellipse(x, y - 12 + hover, 8, 10, 0, 0, Math.PI * 2); ctx.fill();
      eyes(ctx, x, y - 13 + hover, c, 4.5);
      break;
    }
    case 'herald': {
      cloak(ctx, x, y, '#7d2e1e');
      head(ctx, x, y - 18, '#e8b98a', null);
      ctx.fillStyle = '#ffd23c'; // cinder crown
      ctx.beginPath();
      ctx.moveTo(x - 11, y - 24); ctx.lineTo(x - 11, y - 36); ctx.lineTo(x - 4, y - 28);
      ctx.lineTo(x, y - 40); ctx.lineTo(x + 4, y - 28); ctx.lineTo(x + 11, y - 36);
      ctx.lineTo(x + 11, y - 24); ctx.closePath(); ctx.fill();
      eyes(ctx, x, y - 18, '#ff5a3c');
      ctx.strokeStyle = '#8a6a35'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(x + 16, y + 22); ctx.lineTo(x + 16, y - 20); ctx.stroke();
      ctx.fillStyle = '#ff7a45';
      ctx.beginPath(); ctx.arc(x + 16, y - 27, 7 + Math.sin(time * 4) * 1.4, 0, Math.PI * 2); ctx.fill();
      break;
    }
    default:
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc(x, y, 15, 0, Math.PI * 2); ctx.fill();
  }
  void dark;
}

function cloak(ctx, x, y, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - 14, y + 24);
  ctx.quadraticCurveTo(x - 15, y - 10, x, y - 12);
  ctx.quadraticCurveTo(x + 15, y - 10, x + 14, y + 24);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.moveTo(x, y - 12); ctx.quadraticCurveTo(x + 15, y - 10, x + 14, y + 24);
  ctx.lineTo(x, y + 24); ctx.closePath(); ctx.fill();
}

function head(ctx, x, y, skin, hair, r = 9) {
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  if (hair) {
    ctx.fillStyle = hair;
    ctx.beginPath(); ctx.arc(x, y - 2, r, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();
    ctx.fillRect(x - r, y - 4, 3.4, 9);
    ctx.fillRect(x + r - 3.4, y - 4, 3.4, 9);
  }
}

function eyes(ctx, x, y, color, gap = 4) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x - gap, y, 1.9, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + gap, y, 1.9, 0, Math.PI * 2); ctx.fill();
}

function drawEffects(ctx, game) {
  for (const p of game.particles) {
    const c = tileCenter(p.x, p.y);
    ctx.globalAlpha = clamp(1 - p.t / p.life, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(c.x, c.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of game.floaters) {
    const c = tileCenter(f.x, f.y);
    ctx.globalAlpha = clamp(1 - f.t / f.life, 0, 1);
    ctx.font = `800 ${f.big ? 19 : 15}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(20,10,16,0.85)';
    ctx.strokeText(f.text, c.x, c.y - 18);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, c.x, c.y - 18);
  }
  ctx.globalAlpha = 1;
}

// --- chrome: top bar, panel --------------------------------------------------

function shortName(unit) {
  if (unit.side === 'hero') return unit.name;
  if (unit.role.startsWith('Herald')) return 'Herald';
  return unit.role.split(' ').pop();
}

function drawTopBar(ctx, game) {
  const enc = ENCOUNTERS[game.encounter];
  text(ctx, '🔥 EMBERLINE', 28, 30, 26, '#ffd9a0', 'left', 800);
  text(ctx, 'Wardens of the Ashen Ford', 28, 56, 13.5, '#c9b8a6');
  text(ctx, enc.title, 412, 30, 17, '#f3e9d7', 'center', 800);
  text(ctx, enc.objective, 412, 54, 13, '#c9b8a6', 'center');
  const ventNote = game.round % 3 === 2 ? ' · ⚠ vents erupt next round'
    : game.round % 3 === 0 ? ' · vents erupting!' : '';
  text(ctx, `Round ${game.round} · Foes left ${foesAlive(game).length}${ventNote}`,
    412, 72, 12.5, game.round % 3 === 2 ? '#ffb37a' : '#9d8fa8', 'center', 700);
  // Initiative strip: who acts next, left to right.
  const stripY = BOARD.y + BOARD.rows * BOARD.tile + 18;
  text(ctx, 'TURN ORDER', 28, stripY + 11, 11, '#9d8fa8', 'left', 800);
  game.order.forEach((unit, i) => {
    const x = 108 + i * 49;
    const isActive = i === game.turnIdx;
    const done = i < game.turnIdx;
    ctx.globalAlpha = done ? 0.38 : 1;
    ctx.fillStyle = isActive ? 'rgba(255,210,60,0.22)' : 'rgba(255,255,255,0.06)';
    roundRect(ctx, x, stripY - 4, 45, 34, 8); ctx.fill();
    ctx.strokeStyle = isActive ? '#ffd23c'
      : unit.side === 'hero' ? 'rgba(110,190,255,0.6)' : 'rgba(255,90,60,0.6)';
    ctx.lineWidth = isActive ? 2.4 : 1.4;
    ctx.stroke();
    ctx.fillStyle = unit.color;
    ctx.beginPath(); ctx.arc(x + 13, stripY + 13, 7, 0, Math.PI * 2); ctx.fill();
    text(ctx, shortName(unit), x + 22, stripY + 7, 9.5, '#f3e9d7', 'left', 800);
    text(ctx, `${unit.hp}♥`, x + 22, stripY + 20, 10, '#c9b8a6');
    ctx.globalAlpha = 1;
    if (isActive) text(ctx, '▼', x + 22, stripY - 11, 11, '#ffd23c', 'center', 800);
  });
}

function panelCard(ctx, x, y, w, h, title) {
  ctx.fillStyle = 'rgba(24,16,28,0.88)';
  roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(232,179,75,0.30)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  if (title) text(ctx, title, x + 14, y + 16, 11.5, '#c9a86a', 'left', 800);
}

function drawPanel(ctx, game) {
  const x = PANEL.x;
  const w = PANEL.w;
  const unit = activeUnit(game);
  const hovered = game.hover ? unitAt(game, game.hover.x, game.hover.y) : null;
  const focus = hovered || unit;

  // Active / inspected unit card.
  panelCard(ctx, x, 86, w, 150, hovered && hovered !== unit ? 'INSPECTING' : unit && unit.side === 'hero' ? 'YOUR TURN' : 'NOW ACTING');
  if (focus) {
    ctx.fillStyle = focus.color;
    ctx.beginPath(); ctx.arc(x + 34, 132, 17, 0, Math.PI * 2); ctx.fill();
    text(ctx, focus.role[0], x + 34, 133, 17, '#241a12', 'center', 800);
    text(ctx, focus.side === 'hero' ? `${focus.name} · ${focus.role}` : focus.role, x + 60, 122, 18, '#fff3df', 'left', 800);
    text(ctx, `HP ${focus.hp}/${focus.maxHp}${focus.shield ? `  Shield ${focus.shield}` : ''}   Move ${focus.move}   Dmg ${focus.dmg}   Range ${focus.range[0]}-${focus.range[1]}`,
      x + 60, 144, 13, '#d9c9b0');
    const terrain = terrainAt(game, focus.x, focus.y);
    text(ctx, `On ${terrain.name}${terrain.cover ? ` (cover -${terrain.cover} hit)` : ''}${terrain.high ? ' (+10 hit, +2 dmg)' : ''}`,
      x + 16, 168, 12.5, '#a8d8b8');
    wrap(ctx, focus.trait, x + 16, 188, w - 32, 12.5, '#c9b8a6', 16);
    const statuses = Object.keys(focus.status);
    if (statuses.length) {
      text(ctx, statuses.map((s) => `${STATUS_INFO[s].label}: ${STATUS_INFO[s].blurb}`).join(' · '),
        x + 16, 222, 12, '#ffb37a');
    }
  }

  // Forecast or terrain readout.
  panelCard(ctx, x, 246, w, 168, game.targeting ? 'CHOOSE A TARGET' : 'FORECAST');
  drawForecast(ctx, game, x, w, unit, hovered);

  // Ability + end turn buttons.
  const by = 426;
  const canAct = unit && unit.side === 'hero' && !unit.acted && game.screen === 'battle';
  if (unit && unit.ability) {
    const ready = canAct && unit.cd === 0;
    const label = unit.cd > 0
      ? `✦ ${unit.ability.name}  (ready in ${unit.cd})`
      : `✦ ${unit.ability.name}  [1]`;
    drawButton(ctx, x, by, w - 118, 44, label, ready, game.targeting === 'ability');
    buttons.push({ id: 'ability', x, y: by, w: w - 118, h: 44, enabled: ready });
    wrap(ctx, unit.ability.blurb, x + 4, by + 58, w - 126, 12, '#c9b8a6', 15);
  }
  const endEnabled = unit && unit.side === 'hero' && game.screen === 'battle';
  drawButton(ctx, x + w - 106, by, 106, 44, 'End Turn ⏭', endEnabled, false);
  buttons.push({ id: 'end', x: x + w - 106, y: by, w: 106, h: 44, enabled: endEnabled });
  text(ctx, 'Space = end turn · Tab = cursor · H = help · M = ' + (isMuted() ? 'unmute' : 'mute'),
    x + 4, by + 92, 11.5, '#9d8fa8');

  // Battle log.
  panelCard(ctx, x, 532, w, 156, 'BATTLE LOG');
  game.log.slice(0, 6).forEach((line, i) => {
    wrap(ctx, '• ' + line, x + 14, 562 + i * 21, w - 28, 12.5,
      i === 0 ? '#f3e9d7' : '#b8a894', 15);
  });

  if (game.messageT > 0 && game.screen === 'battle') {
    ctx.fillStyle = 'rgba(20,12,22,0.82)';
    const msgW = Math.min(560, 30 + game.message.length * 7.4);
    roundRect(ctx, 412 - msgW / 2, BOARD.y + 8, msgW, 30, 15); ctx.fill();
    text(ctx, game.message, 412, BOARD.y + 24, 14, '#ffe9c9', 'center', 700);
  }
}

function drawForecast(ctx, game, x, w, unit, hovered) {
  const top = 286;
  if (game.targeting === 'ability' && unit?.ability) {
    text(ctx, unit.ability.name, x + 16, top, 17, '#ffe9a3', 'left', 800);
    wrap(ctx, unit.ability.blurb, x + 16, top + 24, w - 32, 13.5, '#f3e9d7', 18);
    if (game.hover) {
      const victims = [];
      const r = unit.ability.aoe ? 1 : 0;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const v = unitAt(game, game.hover.x + dx, game.hover.y + dy);
        if (v) victims.push(v.name);
      }
      wrap(ctx, victims.length ? `Hits: ${victims.join(', ')}` : 'No one in the blast.',
        x + 16, top + 78, w - 32, 13.5, victims.length ? '#ffb37a' : '#9d8fa8', 18);
    }
    text(ctx, 'Click a gold tile · Esc to cancel', x + 16, top + 106, 12.5, '#9d8fa8');
    return;
  }
  if (unit && unit.side === 'hero' && hovered && hovered.side === 'foe' && !unit.acted) {
    const d = manhattan(unit, hovered);
    if (d >= unit.range[0] && d <= unit.range[1]) {
      const fc = forecast(game, unit, hovered);
      text(ctx, `${unit.name} → ${hovered.name}`, x + 16, top, 17, '#fff3df', 'left', 800);
      text(ctx, `Hit ${fc.hit}%    Damage ${fc.dmgMin}-${fc.dmgMax}    Crit ${fc.crit}%`,
        x + 16, top + 26, 15.5, '#ffd9a0', 'left', 800);
      let my = top + 50;
      for (const [name, effect, good] of fc.mods) {
        text(ctx, `${good ? '▲' : '▼'} ${name}: ${effect}`, x + 16, my, 13,
          good ? '#8fe3a8' : '#ff9a7a');
        my += 19;
      }
      if (!fc.mods.length) {
        text(ctx, 'Clean shot — no terrain modifiers.', x + 16, my, 13, '#c9b8a6');
        my += 19;
      }
      text(ctx, fc.counter
        ? `⚠ ${hovered.name} will counterattack if it survives.`
        : 'No counterattack from this range.',
        x + 16, Math.max(my + 4, top + 96), 13, fc.counter ? '#ffb37a' : '#8fe3a8', 'left', 700);
      text(ctx, 'Click the foe to strike.', x + 16, top + 120, 12.5, '#9d8fa8');
      return;
    }
    text(ctx, `${hovered.name} is out of range (${d} tiles, need ${unit.range[0]}-${unit.range[1]}).`,
      x + 16, top + 8, 13.5, '#ffb37a');
    wrap(ctx, 'Move onto a blue dot first — high ground and flanks raise hit and damage.',
      x + 16, top + 34, w - 32, 13, '#c9b8a6', 18);
    return;
  }
  if (game.hover) {
    const terrain = terrainAt(game, game.hover.x, game.hover.y);
    text(ctx, terrain.name, x + 16, top, 16, '#fff3df', 'left', 800);
    const notes = {
      '.': 'Open ash. No cover, no bonus.',
      '^': 'Attacking from here: +10 hit, +2 damage.',
      'T': 'Cover: attackers suffer -25 hit. Costs 2 to enter.',
      '~': 'The ford: costs 2 to enter; caught here, +2 damage taken.',
      'V': 'Erupts every 3rd round for 8 damage to whoever stands here.',
      'S': 'Lantern shrine: wardens heal here; cover -10 hit.',
      '#': 'Basalt crag. Impassable.',
    };
    wrap(ctx, notes[terrainChar(game, game.hover.x, game.hover.y)],
      x + 16, top + 26, w - 32, 13.5, '#d9c9b0', 18);
  }
  if (unit && unit.side === 'hero') {
    const steps = [];
    steps.push(unit.moved ? '✓ Moved' : '① Click a blue dot to move');
    steps.push(unit.acted ? '✓ Acted' : '② Click a red-bracketed foe, or use [1] ability');
    steps.forEach((step, i) => {
      text(ctx, step, x + 16, top + 76 + i * 22, 13.5,
        step.startsWith('✓') ? '#8fe3a8' : '#f3e9d7', 'left', 700);
    });
  } else if (unit) {
    text(ctx, `${unit.name} is acting…`, x + 16, top + 80, 14, '#ffb37a', 'left', 700);
  }
}

function drawButton(ctx, x, y, w, h, label, enabled, active) {
  ctx.fillStyle = active ? 'rgba(255,210,60,0.35)'
    : enabled ? 'rgba(232,179,75,0.22)' : 'rgba(255,255,255,0.05)';
  roundRect(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = enabled || active ? '#e8b34b' : 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, 14.5,
    enabled || active ? '#ffe9c9' : '#8d7f8f', 'center', 800);
}

// --- overlays ----------------------------------------------------------------

function overlayCard(ctx, w, h) {
  ctx.fillStyle = 'rgba(14,8,18,0.62)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const x = (VIEW.w - w) / 2;
  const y = (VIEW.h - h) / 2;
  ctx.fillStyle = 'rgba(30,20,36,0.96)';
  roundRect(ctx, x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(232,179,75,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  return { x, y };
}

function drawTitle(ctx, game) {
  const { x, y } = overlayCard(ctx, 720, 520);
  text(ctx, '🔥 EMBERLINE 🔥', VIEW.w / 2, y + 62, 52, '#ffd9a0', 'center', 800);
  text(ctx, 'Wardens of the Ashen Ford', VIEW.w / 2, y + 104, 21, '#e8b34b', 'center', 700);
  wrap(ctx, 'Five wardens hold a volcanic ford against the cinder-spawn. ' +
    'Claim the high ground, hide in the thickets, shove brutes onto erupting ' +
    'vents, and read every forecast before you strike — cover, flanks and ' +
    'lantern-light decide who walks away.',
    x + 60, y + 142, 600, 16, '#f3e9d7', 23);
  const lines = [
    '🖱  Click blue dots to move · click red-bracketed foes to attack',
    '✦  [1] ability · Space end turn · arrows + Enter also play',
    '⚠  Ember vents erupt every 3rd round — the board warns you first',
    '🏆  Three encounters, a boon after each victory. Hold the ford!',
  ];
  lines.forEach((line, i) => text(ctx, line, x + 70, y + 248 + i * 34, 15.5, '#d9c9b0'));
  drawButton(ctx, VIEW.w / 2 - 150, y + 404, 300, 56, '⚔  Begin the Defence', true, false);
  buttons.push({ id: 'start', x: VIEW.w / 2 - 150, y: y + 404, w: 300, h: 56, enabled: true });
  text(ctx, 'Enter also starts · H for full help', VIEW.w / 2, y + 488, 12.5, '#9d8fa8', 'center');
  void game;
}

function drawBoon(ctx, game) {
  const { x, y } = overlayCard(ctx, 880, 430);
  text(ctx, '🏆 Encounter Won!', VIEW.w / 2, y + 56, 38, '#ffd9a0', 'center', 800);
  text(ctx, `The ford holds. Wardens recover +6 HP. Choose a boon before ${ENCOUNTERS[game.encounter + 1].title}:`,
    VIEW.w / 2, y + 98, 15.5, '#d9c9b0', 'center');
  game.boonChoices.forEach((boon, i) => {
    const bx = x + 36 + i * 276;
    const by = y + 140;
    ctx.fillStyle = 'rgba(232,179,75,0.13)';
    roundRect(ctx, bx, by, 252, 190, 14); ctx.fill();
    ctx.strokeStyle = '#e8b34b';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    text(ctx, ['✦', '◆', '☀'][i] || '✦', bx + 126, by + 44, 34, '#ffd23c', 'center', 800);
    text(ctx, boon.name, bx + 126, by + 92, 19, '#fff3df', 'center', 800);
    // Centered wrap for the blurb.
    ctx.font = '600 14px Georgia, serif';
    const words = boon.blurb.split(' ');
    let line = '';
    let ly = by + 124;
    for (const word of words) {
      if (ctx.measureText(line + word).width > 210 && line) {
        text(ctx, line.trim(), bx + 126, ly, 14, '#d9c9b0', 'center');
        line = '';
        ly += 20;
      }
      line += word + ' ';
    }
    if (line.trim()) text(ctx, line.trim(), bx + 126, ly, 14, '#d9c9b0', 'center');
    text(ctx, `Press ${i + 1}`, bx + 126, by + 168, 12.5, '#9d8fa8', 'center', 700);
    buttons.push({ id: 'boon' + i, x: bx, y: by, w: 252, h: 190, enabled: true });
  });
  text(ctx, `Foes defeated so far: ${game.kills} · Damage dealt ${game.stats.dealt} · Crits ${game.stats.crits}`,
    VIEW.w / 2, y + 382, 14, '#c9b8a6', 'center');
}

function drawEnd(ctx, game) {
  const won = game.winner === 'hero';
  const { x, y } = overlayCard(ctx, 680, 470);
  text(ctx, won ? '🏆 THE FORD HOLDS!' : '🌋 THE FORD FALLS', VIEW.w / 2, y + 66, 42,
    won ? '#ffd9a0' : '#ff9a7a', 'center', 800);
  wrap(ctx, won
    ? 'The Herald of Cinders breaks against your line, and lantern-light ' +
      'spreads back across the ash. The wardens stand — scarred, soot-stained, unbowed.'
    : 'The last lantern gutters out and the cinder-spawn pour across the ford. ' +
      'Reclaim the high ground, mind the vents, and try the line again.',
    x + 60, y + 116, 560, 16, '#f3e9d7', 23);
  const survivors = heroesAlive(game).length;
  const rows = [
    ['Encounters cleared', `${won ? 3 : game.encounter} / 3`],
    ['Foes defeated', `${game.kills}`],
    ['Wardens standing', `${survivors} / 5`],
    ['Rounds fought', `${game.roundsTotal + game.round}`],
    ['Damage dealt / taken', `${game.stats.dealt} / ${game.stats.taken}`],
    ['Critical hits · misses', `${game.stats.crits} · ${game.stats.misses}`],
    ['Boons taken', game.boonsTaken.join(', ') || 'none'],
  ];
  rows.forEach(([label, value], i) => {
    text(ctx, label, x + 90, y + 196 + i * 27, 15, '#c9b8a6');
    text(ctx, value, x + 590, y + 196 + i * 27, 15, '#fff3df', 'right', 800);
  });
  drawButton(ctx, VIEW.w / 2 - 150, y + 398, 300, 52, '↻  Play Again', true, false);
  buttons.push({ id: 'restart', x: VIEW.w / 2 - 150, y: y + 398, w: 300, h: 52, enabled: true });
}

function drawHelp(ctx) {
  const { x, y } = overlayCard(ctx, 820, 560);
  text(ctx, 'How to hold the ford', VIEW.w / 2, y + 48, 32, '#ffd9a0', 'center', 800);
  const lines = [
    ['Turn order', 'Units act by speed, shown in the strip under the board. Each turn: move once and act once, in either order.'],
    ['Moving', 'Blue dots are reachable tiles (terrain costs apply). Hover to preview the path. Thickets and the ford cost 2.'],
    ['Attacking', 'Red brackets mark your range. Hover a foe for the forecast: hit %, damage, crit, and every modifier by name.'],
    ['Positioning', 'High ground +10 hit/+2 dmg · thicket cover -25 hit · flanking +3 dmg/+15 crit · ford +2 dmg taken.'],
    ['Abilities [1]', 'Shield Slam pushes and stuns · Rain of Embers burns a 3x3 · Mend heals · Dawnflare blinds/shields · Shadowstep blinks.'],
    ['Vents', 'Ember vents erupt at the start of every 3rd round for 8 damage. The round before, they flash a warning.'],
    ['Status', 'Burn ticks 3 · Slow -2 move · Blind -25 hit · Stun skips a turn · Shield absorbs damage.'],
    ['Campaign', 'Three encounters. Win one, choose a boon, wardens recover +6 HP. Lose if all five fall.'],
    ['Keys', 'Arrows/WASD cursor · Enter confirm · 1 ability · Space end turn · Esc cancel · H help · M mute.'],
  ];
  lines.forEach(([head, body], i) => {
    text(ctx, head, x + 48, y + 96 + i * 50, 15.5, '#e8b34b', 'left', 800);
    wrap(ctx, body, x + 210, y + 96 + i * 50, 560, 14, '#f3e9d7', 18);
  });
  text(ctx, 'Press H or Esc to close', VIEW.w / 2, y + 528, 13, '#9d8fa8', 'center');
}
