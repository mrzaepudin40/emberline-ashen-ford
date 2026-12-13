// Emberline entry point: canvas setup, mouse and keyboard input,
// screen flow (title, battle, boon, end), and the frame loop.

import { BOARD, VIEW } from './config.js';
import {
  abilityTargets, activeUnit, basicAttack, chooseBoon, endTurn, moveUnit,
  newGame, reachable, startEncounter, unitAt, update, useAbility,
} from './engine.js';
import { buttons, draw } from './render.js';
import { stageShot } from './shots.js';
import { manhattan } from './random.js';
import { sfx, toggleMute, unlockAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);

let game = newGame(seed);
game.help = false;
const shot = params.get('shot');
if (shot) stageShot(game, shot);

function startBattle() {
  game = newGame(seed);
  game.help = false;
  game.screen = 'battle';
  startEncounter(game, 0, true);
  sfx.turn();
}

function tileFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (VIEW.w / rect.width);
  const py = (event.clientY - rect.top) * (VIEW.h / rect.height);
  const x = Math.floor((px - BOARD.x) / BOARD.tile);
  const y = Math.floor((py - BOARD.y) / BOARD.tile);
  return {
    px, py,
    tile: x >= 0 && y >= 0 && x < BOARD.cols && y < BOARD.rows ? { x, y } : null,
  };
}

function pressButton(id) {
  if (id === 'start' || id === 'restart') { startBattle(); return true; }
  if (id.startsWith('boon')) {
    const boon = game.boonChoices[Number(id.slice(4))];
    if (boon) { chooseBoon(game, boon); sfx.heal(); }
    return true;
  }
  if (id === 'end') { endTurn(game); return true; }
  if (id === 'ability') { toggleAbility(); return true; }
  return false;
}

function toggleAbility() {
  const unit = activeUnit(game);
  if (!unit || unit.side !== 'hero' || unit.acted || !unit.ability || unit.cd > 0) return;
  game.targeting = game.targeting === 'ability' ? null : 'ability';
  sfx.select();
}

function clickTile(tile) {
  if (game.screen !== 'battle' || !tile) return;
  const unit = activeUnit(game);
  if (!unit || unit.side !== 'hero') return;
  game.cursor = tile;
  if (game.targeting === 'ability' && unit.ability) {
    const valid = abilityTargets(game, unit)
      .some((t) => t.x === tile.x && t.y === tile.y);
    if (!valid) { game.targeting = null; return; }
    const target = unitAt(game, tile.x, tile.y);
    // Targeted abilities need the right kind of victim; area ones do not.
    if (unit.shape === 'warden' && (!target || target.side !== 'foe')) return;
    if (unit.shape === 'tide' && (!target || target.side !== 'hero')) return;
    if (unit.shape === 'skirmisher' && target) return;
    useAbility(game, unit, tile.x, tile.y);
    return;
  }
  const clicked = unitAt(game, tile.x, tile.y);
  if (clicked && clicked.side === 'foe' && !unit.acted) {
    const d = manhattan(unit, clicked);
    if (d >= unit.range[0] && d <= unit.range[1]) {
      basicAttack(game, unit, clicked);
      return;
    }
  }
  if (!unit.moved) {
    const reach = reachable(game, unit);
    if (reach.dist.has(tile.x + ',' + tile.y) &&
        !(tile.x === unit.x && tile.y === unit.y)) {
      moveUnit(game, unit, tile.x, tile.y);
      return;
    }
  }
  sfx.select();
}

canvas.addEventListener('mousemove', (event) => {
  const { tile } = tileFromEvent(event);
  game.hover = tile;
  if (tile) game.cursor = tile;
});
canvas.addEventListener('mouseleave', () => { game.hover = null; });
canvas.addEventListener('click', (event) => {
  unlockAudio();
  const { px, py, tile } = tileFromEvent(event);
  for (const button of buttons) {
    if (button.enabled && px >= button.x && px <= button.x + button.w &&
        py >= button.y && py <= button.y + button.h) {
      pressButton(button.id);
      return;
    }
  }
  if (game.help) { game.help = false; return; }
  clickTile(tile);
});

window.addEventListener('keydown', (event) => {
  unlockAudio();
  const key = event.key.toLowerCase();
  if (key === 'm') { toggleMute(); return; }
  if (key === 'h') { game.help = !game.help; return; }
  if (key === 'escape') {
    if (game.help) game.help = false;
    else game.targeting = null;
    return;
  }
  if (game.screen === 'title' && (key === 'enter' || key === ' ')) {
    event.preventDefault();
    startBattle();
    return;
  }
  if (game.screen === 'end' && key === 'enter') { startBattle(); return; }
  if (game.screen === 'boon' && ['1', '2', '3'].includes(key)) {
    const boon = game.boonChoices[Number(key) - 1];
    if (boon) chooseBoon(game, boon);
    return;
  }
  if (game.screen !== 'battle') return;
  const moves = {
    arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
  };
  if (moves[key]) {
    event.preventDefault();
    const [dx, dy] = moves[key];
    game.cursor = {
      x: Math.max(0, Math.min(BOARD.cols - 1, game.cursor.x + dx)),
      y: Math.max(0, Math.min(BOARD.rows - 1, game.cursor.y + dy)),
    };
    game.hover = game.cursor;
  } else if (key === 'enter') {
    clickTile(game.cursor);
  } else if (key === '1') {
    toggleAbility();
  } else if (key === ' ') {
    event.preventDefault();
    endTurn(game);
  } else if (key === 'tab') {
    event.preventDefault();
    const unit = activeUnit(game);
    if (unit) {
      game.cursor = { x: unit.x, y: unit.y };
      game.hover = game.cursor;
    }
  }
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(game, dt);
  draw(ctx, game);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small handle for automated play-testing.
window.__emberline = {
  get game() { return game; },
  startBattle,
};
