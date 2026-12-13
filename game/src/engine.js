// Emberline battle engine: initiative turns, terrain movement, damage
// forecasts with named modifiers, abilities, status effects, vent
// eruptions, enemy AI, and the three-encounter campaign flow.

import { BOARD, ENCOUNTERS, FOES, HEROES, TERRAIN, BOONS } from './config.js';
import { clamp, keyOf, makeRng, manhattan, randInt } from './random.js';
import { sfx } from './audio.js';

let uid = 1;

function makeUnit(template, side, x, y) {
  return {
    uid: uid++, side, x, y, px: x, py: y,
    name: template.name || template.role, role: template.role,
    shape: template.shape, color: template.color, trait: template.trait,
    hp: template.hp, maxHp: template.hp, move: template.move,
    speed: template.speed, dmg: template.dmg, range: template.range,
    ability: template.ability || null, cd: 0,
    status: {}, shield: 0, moved: false, acted: false, alive: true,
    flash: 0, lunge: 0, lungeDir: [0, 0],
  };
}

export function newGame(seed = 7) {
  const game = {
    seed, rng: makeRng(seed), screen: 'title', // title|battle|boon|end
    encounter: 0, round: 1, units: [], order: [], turnIdx: 0,
    log: [], floaters: [], particles: [], shake: 0, time: 0,
    hover: null, cursor: { x: 1, y: 4 }, targeting: null, // 'ability'
    boonChoices: [], boonsTaken: [], kills: 0, roundsTotal: 0,
    winner: null, message: '', messageT: 0, aiTimer: 0, shotMode: false,
    stats: { dealt: 0, taken: 0, crits: 0, misses: 0 },
    heroBonus: { hp: 0, move: 0, dmg: 0, crit: 0, cd: 0, shrine: 1 },
    heroState: null, // carried hp between encounters
  };
  startEncounter(game, 0, true);
  return game;
}

export function terrainAt(game, x, y) {
  const enc = ENCOUNTERS[game.encounter];
  if (x < 0 || y < 0 || x >= BOARD.cols || y >= BOARD.rows) return null;
  return TERRAIN[enc.map[y][x]];
}
export const terrainChar = (game, x, y) => ENCOUNTERS[game.encounter].map[y][x];
export const unitAt = (game, x, y) =>
  game.units.find((u) => u.alive && u.x === x && u.y === y) || null;
export const activeUnit = (game) => game.order[game.turnIdx] || null;
export const heroesAlive = (game) => game.units.filter((u) => u.alive && u.side === 'hero');
export const foesAlive = (game) => game.units.filter((u) => u.alive && u.side === 'foe');

export function startEncounter(game, index, fresh = false) {
  game.encounter = index;
  game.round = 1;
  game.units = [];
  const enc = ENCOUNTERS[index];
  HEROES.forEach((template, i) => {
    const [x, y] = enc.heroes[i];
    const unit = makeUnit(template, 'hero', x, y);
    unit.maxHp += game.heroBonus.hp;
    unit.move += game.heroBonus.move;
    unit.dmg += game.heroBonus.dmg;
    if (!fresh && game.heroState && game.heroState[template.id] !== undefined) {
      unit.hp = clamp(game.heroState[template.id], 1, unit.maxHp);
    } else {
      unit.hp = unit.maxHp;
    }
    game.units.push(unit);
  });
  for (const [kind, x, y] of enc.foes) {
    const unit = makeUnit(FOES[kind], 'foe', x, y);
    unit.kind = kind;
    game.units.push(unit);
  }
  game.log = [`${enc.title}. ${enc.objective}`];
  buildOrder(game);
  game.turnIdx = 0;
  beginTurn(game, true);
}

function buildOrder(game) {
  game.order = game.units
    .filter((u) => u.alive)
    .sort((a, b) => b.speed - a.speed || (a.side === 'hero' ? -1 : 1) || a.uid - b.uid);
}

function log(game, text) {
  game.log.unshift(text);
  game.log = game.log.slice(0, 6);
}

export function floater(game, x, y, text, color = '#fff', big = false) {
  game.floaters.push({ x, y, text, color, big, t: 0, life: big ? 1.5 : 1.1 });
}

export function burst(game, x, y, color, count = 14, speed = 1.6) {
  for (let i = 0; i < count; i++) {
    const angle = game.rng() * Math.PI * 2;
    const v = (0.4 + game.rng() * 0.6) * speed;
    game.particles.push({
      x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 0.7,
      t: 0, life: 0.5 + game.rng() * 0.6, color, size: 2 + game.rng() * 3,
    });
  }
}

// --- movement ---------------------------------------------------------------

export function reachable(game, unit) {
  const budget = Math.max(1, unit.move - (unit.status.slow ? 2 : 0));
  const dist = new Map([[keyOf(unit.x, unit.y), 0]]);
  const prev = new Map();
  const queue = [[unit.x, unit.y, 0]];
  while (queue.length) {
    queue.sort((a, b) => a[2] - b[2]);
    const [x, y, d] = queue.shift();
    if (d > dist.get(keyOf(x, y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      const terrain = terrainAt(game, nx, ny);
      if (!terrain || terrain.blocked) continue;
      const occupant = unitAt(game, nx, ny);
      if (occupant && occupant.side !== unit.side) continue; // foes block
      let cost = terrain.cost;
      if (unit.shape === 'wraith') cost = 1;
      const nd = d + cost;
      if (nd > budget) continue;
      if (nd < (dist.get(keyOf(nx, ny)) ?? Infinity)) {
        dist.set(keyOf(nx, ny), nd);
        prev.set(keyOf(nx, ny), keyOf(x, y));
        queue.push([nx, ny, nd]);
      }
    }
  }
  // Cannot end on another unit's tile.
  for (const u of game.units) {
    if (u.alive && u !== unit) dist.delete(keyOf(u.x, u.y));
  }
  return { dist, prev, budget };
}

export function pathTo(reach, x, y) {
  const path = [];
  let cur = keyOf(x, y);
  while (cur) {
    const [cx, cy] = cur.split(',').map(Number);
    path.unshift({ x: cx, y: cy });
    cur = reach.prev.get(cur);
  }
  return path;
}

// --- combat -----------------------------------------------------------------

function isFlank(game, attacker, defender) {
  // Flanked when an ally of the attacker stands on the opposite side,
  // or the attacker strikes from high ground behind the line.
  const dx = Math.sign(attacker.x - defender.x);
  const dy = Math.sign(attacker.y - defender.y);
  const opposite = unitAt(game, defender.x - dx, defender.y - dy);
  if (opposite && opposite.side === attacker.side && opposite !== attacker) return true;
  const sideA = unitAt(game, defender.x + dy, defender.y + dx);
  const sideB = unitAt(game, defender.x - dy, defender.y - dx);
  return Boolean(
    (sideA && sideA.side === attacker.side && sideA !== attacker) ||
    (sideB && sideB.side === attacker.side && sideB !== attacker));
}

export function forecast(game, attacker, defender, bonusDmg = 0) {
  const mods = [];
  let hit = 85;
  const atkTerrain = terrainAt(game, attacker.x, attacker.y);
  const defTerrain = terrainAt(game, defender.x, defender.y);
  let dmg = attacker.dmg + bonusDmg;
  if (atkTerrain.high) { hit += 10; dmg += 2; mods.push(['High ground', '+10 hit, +2 dmg', true]); }
  if (defTerrain.cover) { hit -= defTerrain.cover; mods.push([defTerrain.name + ' cover', `-${defTerrain.cover} hit`, false]); }
  if (attacker.status.blind) { hit -= 25; mods.push(['Blinded', '-25 hit', false]); }
  const flank = manhattan(attacker, defender) === 1 && isFlank(game, attacker, defender);
  let crit = 10 + (attacker.side === 'hero' ? game.heroBonus.crit : 0);
  if (flank) { hit += 10; dmg += 3; crit += 15; mods.push(['Flanking', '+10 hit, +3 dmg, +15 crit', true]); }
  const sageNear = game.units.some((u) => u.alive && u.shape === 'sage' &&
    u.side === attacker.side && manhattan(u, attacker) <= 1 && u !== attacker);
  if (sageNear) { hit += 10; mods.push(['Lantern aura', '+10 hit', true]); }
  if (terrainChar(game, defender.x, defender.y) === '~') {
    dmg += 2; mods.push(['Caught in the ford', '+2 dmg', true]);
  }
  hit = clamp(hit, 35, 98);
  const counter = defender.alive &&
    manhattan(attacker, defender) >= defender.range[0] &&
    manhattan(attacker, defender) <= defender.range[1];
  return {
    hit, crit, dmgMin: Math.max(1, dmg - 2), dmgMax: dmg + 2, dmg,
    mods, flank, counter,
    missReason: mods.filter((m) => !m[2]).sort((a, b) => 0)[0]?.[0] || 'a clean dodge',
  };
}

function applyDamage(game, target, amount, source, label = '') {
  let left = amount;
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, left);
    target.shield -= absorbed;
    left -= absorbed;
    if (absorbed) floater(game, target.x, target.y - 0.55, `Shield -${absorbed}`, '#9fd8ff');
  }
  target.hp -= left;
  target.flash = 0.35;
  if (source && source.side === 'hero') game.stats.dealt += left;
  if (target.side === 'hero') game.stats.taken += left;
  floater(game, target.x, target.y - 0.35, `${label}${left}`, '#ffd9a0', left >= 12);
  burst(game, target.x, target.y, target.side === 'hero' ? '#ffb37a' : '#ff8a5c', 10);
  if (target.hp <= 0 && target.alive) killUnit(game, target, source);
  return left;
}

function killUnit(game, unit, source) {
  unit.alive = false;
  unit.hp = 0;
  burst(game, unit.x, unit.y, unit.color, 26, 2.4);
  floater(game, unit.x, unit.y - 0.6, unit.side === 'foe' ? 'Defeated!' : 'Fallen!', '#fff', true);
  log(game, `${unit.name} ${unit.side === 'foe' ? 'is defeated' : 'has fallen'}${source ? ' by ' + source.name : ''}.`);
  sfx.death();
  if (unit.side === 'foe') game.kills++;
  game.order = game.order.filter((u) => u.alive);
  checkEnd(game);
}

export function attack(game, attacker, defender, bonusDmg = 0, opts = {}) {
  const fc = forecast(game, attacker, defender, bonusDmg);
  attacker.lunge = 0.28;
  attacker.lungeDir = [Math.sign(defender.x - attacker.x), Math.sign(defender.y - attacker.y)];
  if (attacker.range[1] > 1 && manhattan(attacker, defender) > 1) sfx.bow(); else sfx.swing();
  const roll = game.rng() * 100;
  if (roll > fc.hit) {
    game.stats.misses++;
    floater(game, defender.x, defender.y - 0.4, `Miss — ${fc.missReason}!`, '#cfe8ff', true);
    log(game, `${attacker.name} misses ${defender.name} (${fc.missReason}).`);
    sfx.miss();
    return { hit: false };
  }
  const crit = game.rng() * 100 < fc.crit;
  let dmg = randInt(game.rng, fc.dmgMin, fc.dmgMax);
  if (crit) { dmg = Math.round(dmg * 1.6); game.stats.crits++; sfx.crit(); }
  else sfx.hit();
  // Warden bulwark: heroes beside Kael take less.
  if (defender.side === 'hero' && defender.shape !== 'warden' &&
      game.units.some((u) => u.alive && u.shape === 'warden' && manhattan(u, defender) <= 1)) {
    dmg = Math.max(1, dmg - 2);
    floater(game, defender.x, defender.y - 0.8, 'Bulwark -2', '#e8b34b');
  }
  if (crit) floater(game, defender.x, defender.y - 0.85, 'CRITICAL!', '#ffd23c', true);
  applyDamage(game, defender, dmg, attacker);
  log(game, `${attacker.name} hits ${defender.name} for ${dmg}${crit ? ' (crit)' : ''}.`);
  // On-hit riders by class.
  if (defender.alive && attacker.shape === 'tide') {
    defender.status.slow = 1;
    floater(game, defender.x, defender.y - 0.75, 'Slowed', '#4fc3d9');
  }
  if (defender.alive && (attacker.kind === 'imp' || attacker.kind === 'herald') && game.rng() < 0.55) {
    defender.status.burn = 2;
    floater(game, defender.x, defender.y - 0.75, 'Burning!', '#ff7a45');
  }
  if (opts.push && defender.alive && defender.kind !== 'brute' && defender.kind !== 'herald') {
    pushUnit(game, attacker, defender);
  }
  // Counterattack when the defender survives in range.
  if (!opts.noCounter && defender.alive && fc.counter && game.screen === 'battle') {
    const back = forecast(game, defender, attacker);
    if (game.rng() * 100 <= back.hit) {
      const cd = Math.max(1, Math.round(randInt(game.rng, back.dmgMin, back.dmgMax) * 0.6));
      floater(game, attacker.x, attacker.y - 0.75, 'Counter!', '#ffb3a0');
      applyDamage(game, attacker, cd, defender);
      log(game, `${defender.name} counters for ${cd}.`);
    } else {
      floater(game, attacker.x, attacker.y - 0.4, 'Counter missed', '#cfe8ff');
    }
  }
  return { hit: true, dmg, crit };
}

function pushUnit(game, attacker, defender) {
  const dx = Math.sign(defender.x - attacker.x);
  const dy = Math.sign(defender.y - attacker.y);
  const nx = defender.x + dx, ny = defender.y + dy;
  const terrain = terrainAt(game, nx, ny);
  if (!terrain || terrain.blocked || unitAt(game, nx, ny)) {
    floater(game, defender.x, defender.y - 0.8, 'Slammed into stone +3', '#ffd9a0');
    applyDamage(game, defender, 3, attacker);
    return;
  }
  defender.x = nx; defender.y = ny;
  floater(game, nx, ny - 0.5, 'Pushed!', '#e8b34b', true);
  log(game, `${defender.name} is shoved onto ${terrain.name}.`);
  if (terrainChar(game, nx, ny) === 'V') {
    floater(game, nx, ny - 0.9, 'On a vent!', '#ff7a45', true);
  }
}

// --- abilities --------------------------------------------------------------

export function abilityTargets(game, unit) {
  const ability = unit.ability;
  const tiles = [];
  for (let y = 0; y < BOARD.rows; y++) {
    for (let x = 0; x < BOARD.cols; x++) {
      const d = manhattan(unit, { x, y });
      if (d < ability.range[0] || d > ability.range[1]) continue;
      if (terrainAt(game, x, y).blocked) continue;
      tiles.push({ x, y });
    }
  }
  return tiles;
}

export function useAbility(game, unit, tx, ty) {
  const ability = unit.ability;
  unit.cd = Math.max(1, ability.cd - game.heroBonus.cd);
  unit.acted = true;
  game.targeting = null;
  const target = unitAt(game, tx, ty);
  if (unit.shape === 'warden' && target) {
    log(game, `${unit.name} uses Shield Slam on ${target.name}.`);
    const result = attack(game, unit, target, 2, { push: true, noCounter: true });
    if (result.hit && target.alive) {
      target.status.stun = 1;
      floater(game, target.x, target.y - 0.95, 'Stunned!', '#ffd23c', true);
    }
  } else if (unit.shape === 'archer') {
    log(game, `${unit.name} calls a Rain of Embers.`);
    sfx.fire();
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = tx + dx, y = ty + dy;
      if (x < 0 || y < 0 || x >= BOARD.cols || y >= BOARD.rows) continue;
      burst(game, x, y, '#ff7a45', 8, 1.2);
      const victim = unitAt(game, x, y);
      if (victim && victim.side === 'foe') {
        applyDamage(game, victim, 6, unit);
        if (victim.alive) victim.status.burn = 2;
      }
    }
    floater(game, tx, ty - 0.7, 'Rain of Embers!', '#ff9a5c', true);
  } else if (unit.shape === 'tide' && target) {
    const healed = Math.min(ability.heal, target.maxHp - target.hp);
    target.hp += healed;
    delete target.status.burn;
    delete target.status.slow;
    floater(game, target.x, target.y - 0.5, `+${healed} HP`, '#7fe8a8', true);
    burst(game, target.x, target.y, '#4fc3d9', 16, 1.1);
    log(game, `${unit.name} mends ${target.name} for ${healed}.`);
    sfx.heal();
  } else if (unit.shape === 'sage') {
    log(game, `${unit.name} raises a Dawnflare.`);
    sfx.shield();
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const victim = unitAt(game, tx + dx, ty + dy);
      if (!victim) continue;
      if (victim.side === 'foe') {
        victim.status.blind = 2;
        floater(game, victim.x, victim.y - 0.6, 'Blinded', '#ffe9a3');
      } else {
        victim.shield += 6;
        floater(game, victim.x, victim.y - 0.6, 'Shield +6', '#9fd8ff');
      }
    }
    burst(game, tx, ty, '#ffe9a3', 30, 2.2);
  } else if (unit.shape === 'skirmisher') {
    burst(game, unit.x, unit.y, '#b48ce8', 16, 1.4);
    unit.x = tx; unit.y = ty; unit.px = tx; unit.py = ty;
    unit.moved = true;
    burst(game, tx, ty, '#b48ce8', 16, 1.4);
    log(game, `${unit.name} shadowsteps across the ash.`);
    sfx.select();
    const adjacent = game.units
      .filter((u) => u.alive && u.side === 'foe' && manhattan(u, unit) === 1)
      .sort((a, b) => a.hp - b.hp)[0];
    if (adjacent) attack(game, unit, adjacent, 4, { noCounter: true });
  }
  afterAction(game, unit);
}

export function basicAttack(game, unit, target) {
  unit.acted = true;
  attack(game, unit, target);
  afterAction(game, unit);
}

function afterAction(game, unit) {
  if (game.screen !== 'battle') return;
  if (unit.side === 'hero' && unit.moved && unit.acted) advanceTurn(game);
  else if (unit.side === 'hero' && unit.acted && !unit.moved) {
    game.message = `${unit.name} may still move, or press Space to end turn.`;
    game.messageT = 2.4;
  }
}

export function moveUnit(game, unit, x, y) {
  unit.x = x; unit.y = y;
  unit.moved = true;
  sfx.move();
  const terrain = terrainAt(game, x, y);
  log(game, `${unit.name} moves to ${terrain.name}.`);
  if (terrainChar(game, x, y) === 'S' && unit.side === 'hero') {
    const healed = Math.min(4 * game.heroBonus.shrine, unit.maxHp - unit.hp);
    if (healed > 0) {
      unit.hp += healed;
      floater(game, x, y - 0.5, `Shrine +${healed}`, '#7fe8a8', true);
      sfx.heal();
    }
  }
  if (unit.side === 'hero' && unit.acted) advanceTurn(game);
}

// --- turn flow --------------------------------------------------------------

function beginTurn(game, first = false) {
  const unit = activeUnit(game);
  if (!unit || game.screen !== 'battle' && !first) return;
  unit.moved = false;
  unit.acted = false;
  if (unit.cd > 0) unit.cd--;
  game.targeting = null;
  game.cursor = { x: unit.x, y: unit.y };
  if (unit.status.burn) {
    floater(game, unit.x, unit.y - 0.5, 'Burn -3', '#ff7a45', true);
    log(game, `${unit.name} burns for 3.`);
    applyDamage(game, unit, 3, null);
    unit.status.burn--;
    if (!unit.status.burn) delete unit.status.burn;
    if (!unit.alive) { advanceTurn(game, true); return; }
  }
  if (unit.status.blind) {
    unit.status.blind--;
    if (!unit.status.blind) delete unit.status.blind;
  }
  if (unit.status.stun) {
    delete unit.status.stun;
    floater(game, unit.x, unit.y - 0.6, 'Stunned — turn lost', '#ffd23c', true);
    log(game, `${unit.name} is stunned and loses the turn.`);
    game.aiTimer = 0.8;
    unit.acted = true; unit.moved = true;
    return;
  }
  if (unit.status.slow) {
    // Slow applies to this turn's movement, then clears.
    setTimeout(() => {}, 0);
  }
  game.message = unit.side === 'hero'
    ? `${unit.name}'s turn — move, then strike.`
    : `${unit.name} advances…`;
  game.messageT = 2.2;
  if (unit.side === 'foe') game.aiTimer = 0.75;
  else sfx.turn();
}

export function endTurn(game) {
  const unit = activeUnit(game);
  if (!unit || unit.side !== 'hero') return;
  log(game, `${unit.name} waits, watching the ford.`);
  advanceTurn(game);
}

export function advanceTurn(game, fromDeath = false) {
  if (game.screen !== 'battle') return;
  const current = activeUnit(game);
  if (current && current.status.slow && current.moved) delete current.status.slow;
  game.turnIdx++;
  // Skip the dead (order is pruned on kill, but be safe).
  while (game.turnIdx < game.order.length && !game.order[game.turnIdx].alive) game.turnIdx++;
  if (game.turnIdx >= game.order.length) {
    game.round++;
    game.roundsTotal++;
    if (game.round % 3 === 0) eruptVents(game);
    if (game.screen !== 'battle') return;
    buildOrder(game);
    game.turnIdx = 0;
    log(game, `— Round ${game.round} —`);
    if (game.round % 3 === 2) log(game, 'The ember vents rumble… they erupt next round!');
  }
  beginTurn(game);
}

function eruptVents(game) {
  game.shake = 0.55;
  sfx.vent();
  log(game, 'The ember vents erupt!');
  for (let y = 0; y < BOARD.rows; y++) {
    for (let x = 0; x < BOARD.cols; x++) {
      if (terrainChar(game, x, y) !== 'V') continue;
      burst(game, x, y, '#ff6a35', 22, 2.6);
      floater(game, x, y - 0.5, 'ERUPTION!', '#ff9a5c', true);
      const victim = unitAt(game, x, y);
      if (victim) applyDamage(game, victim, 8, null);
    }
  }
}

function checkEnd(game) {
  if (game.screen !== 'battle') return;
  if (!heroesAlive(game).length) {
    game.screen = 'end';
    game.winner = 'foe';
    sfx.defeat();
    return;
  }
  if (!foesAlive(game).length) {
    game.heroState = {};
    for (const hero of game.units.filter((u) => u.side === 'hero')) {
      game.heroState[HEROES.find((h) => h.shape === hero.shape).id] =
        hero.alive ? Math.min(hero.maxHp, hero.hp + 6) : 8;
    }
    if (game.encounter >= ENCOUNTERS.length - 1) {
      game.screen = 'end';
      game.winner = 'hero';
      sfx.victory();
    } else {
      game.screen = 'boon';
      const pool = [...BOONS];
      game.boonChoices = [];
      while (game.boonChoices.length < 3 && pool.length) {
        const i = Math.floor(game.rng() * pool.length);
        game.boonChoices.push(pool.splice(i, 1)[0]);
      }
      sfx.victory();
    }
  }
}

export function chooseBoon(game, boon) {
  game.boonsTaken.push(boon.name);
  if (boon.id === 'hearts') { game.heroBonus.hp += 6; }
  if (boon.id === 'boots') { game.heroBonus.move += 1; }
  if (boon.id === 'edge') { game.heroBonus.dmg += 2; game.heroBonus.crit += 10; }
  if (boon.id === 'lantern') { game.heroBonus.shrine = 2; game.heroBonus.cd += 1; }
  if (boon.id === 'hearts' && game.heroState) {
    for (const id of Object.keys(game.heroState)) game.heroState[id] += 10;
  }
  game.screen = 'battle';
  startEncounter(game, game.encounter + 1);
  log(game, `Boon taken: ${boon.name}.`);
}

// --- enemy AI ---------------------------------------------------------------

export function aiTakeTurn(game) {
  const unit = activeUnit(game);
  if (!unit || unit.side !== 'foe' || game.screen !== 'battle') return;
  if (unit.acted && unit.moved) { advanceTurn(game); return; }
  const heroes = heroesAlive(game);
  if (!heroes.length) return;
  const reach = reachable(game, unit);
  let best = null;
  // Score every (destination, target) pair: expected damage, kill bonus,
  // vent danger, exposure to counters, and distance closed.
  for (const [tileKey] of reach.dist) {
    const [x, y] = tileKey.split(',').map(Number);
    const ghost = { ...unit, x, y };
    let score = -Math.min(...heroes.map((h) => manhattan(ghost, h))) * 1.2;
    if (terrainChar(game, x, y) === 'V' && game.round % 3 === 2) score -= 30;
    if (terrainAt(game, x, y).high) score += 3;
    if (terrainAt(game, x, y).cover) score += 2;
    for (const hero of heroes) {
      const d = manhattan(ghost, hero);
      if (d < unit.range[0] || d > unit.range[1]) continue;
      const fc = forecast(game, ghost, hero);
      let value = (fc.hit / 100) * fc.dmg + (hero.hp <= fc.dmg ? 40 : 0);
      if (fc.counter) value -= 3;
      if (unit.kind === 'spitter' && d === 2) value += 2;
      if (!best || score + value > best.score) {
        best = { x, y, target: hero, score: score + value, canHit: true };
      }
    }
    if (!best || score > best.score) {
      if (!best?.canHit || score > best.score) {
        if (!best || !best.canHit) best = { x, y, target: null, score, canHit: false };
      }
    }
  }
  if (!best) { advanceTurn(game); return; }
  if (best.x !== unit.x || best.y !== unit.y) moveUnit(game, unit, best.x, best.y);
  else unit.moved = true;
  if (best.target && best.target.alive && game.screen === 'battle') {
    if (unit.kind === 'brute') {
      // Slam: main target plus splash on adjacent heroes.
      attack(game, unit, best.target, 0, { noCounter: false });
      for (const hero of heroesAlive(game)) {
        if (hero !== best.target && manhattan(hero, unit) === 1) {
          floater(game, hero.x, hero.y - 0.6, 'Slam splash', '#ffb37a');
          applyDamage(game, hero, 4, unit);
        }
      }
    } else {
      attack(game, unit, best.target);
    }
    unit.acted = true;
  } else {
    log(game, `${unit.name} prowls closer.`);
    unit.acted = true;
  }
  if (game.screen === 'battle') advanceTurn(game);
}

// --- per-frame update -------------------------------------------------------

export function update(game, dt) {
  game.time += dt;
  game.shake = Math.max(0, game.shake - dt);
  game.messageT = Math.max(0, game.messageT - dt);
  for (const unit of game.units) {
    unit.px += (unit.x - unit.px) * Math.min(1, dt * 7);
    unit.py += (unit.y - unit.py) * Math.min(1, dt * 7);
    unit.flash = Math.max(0, unit.flash - dt);
    unit.lunge = Math.max(0, unit.lunge - dt);
  }
  for (const f of game.floaters) { f.t += dt; f.y -= dt * 0.55; }
  game.floaters = game.floaters.filter((f) => f.t < f.life);
  for (const p of game.particles) {
    p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += dt * 1.4;
  }
  game.particles = game.particles.filter((p) => p.t < p.life);
  if (game.screen === 'battle' && !game.shotMode) {
    const unit = activeUnit(game);
    if (unit && (unit.side === 'foe' || (unit.acted && unit.moved))) {
      game.aiTimer -= dt;
      if (game.aiTimer <= 0) {
        if (unit.side === 'foe') aiTakeTurn(game);
        else advanceTurn(game);
      }
    }
  }
}
