// Staged screenshot scenes: real game states arranged through the same
// engine calls a player makes, so the cover shows the actual board,
// overlays, forecast and turn order at their most readable.

import { activeUnit, burst, floater, startEncounter } from './engine.js';

function place(game, name, x, y, hp = null) {
  const unit = game.units.find((u) => u.name === name || u.role === name);
  if (!unit) return null;
  unit.x = x; unit.y = y; unit.px = x; unit.py = y;
  if (hp !== null) unit.hp = hp;
  return unit;
}

function setActive(game, name) {
  const idx = game.order.findIndex((u) => u.name === name || u.role === name);
  if (idx >= 0) {
    game.turnIdx = idx;
    const unit = activeUnit(game);
    unit.moved = false;
    unit.acted = false;
    unit.cd = 0;
  }
  return activeUnit(game);
}

export function stageShot(game, shot) {
  game.shotMode = true;
  game.screen = 'battle';
  if (shot === 'cover') {
    // Mid-battle on the ford: Sera on high ground, move dots and attack
    // brackets up, forecast open on the hound she is about to drop.
    startEncounter(game, 0, true);
    game.round = 2;
    place(game, 'Kael', 3, 4, 34);
    place(game, 'Sera', 2, 1, 28);
    place(game, 'Mira', 3, 6, 24);
    place(game, 'Orin', 1, 3, 30);
    place(game, 'Nyx', 5, 5, 27);
    place(game, 'Ash Hound', 5, 2, 13);
    const imp = game.units.filter((u) => u.role === 'Cinder Imp');
    if (imp[0]) { imp[0].x = 7; imp[0].y = 3; imp[0].px = 7; imp[0].py = 3; imp[0].hp = 11; imp[0].status.burn = 1; }
    if (imp[1]) { imp[1].x = 8; imp[1].y = 6; imp[1].px = 8; imp[1].py = 6; }
    place(game, 'Ember Spitter', 9, 4, 17);
    setActive(game, 'Sera');
    game.hover = { x: 5, y: 2 };
    game.cursor = { x: 5, y: 2 };
    game.log = [
      'Nyx flanks the Ash Hound for 11 (crit).',
      'Kael shoves a Cinder Imp toward the vent.',
      'Mira slows the Ember Spitter.',
      '— Round 2 —',
    ];
    game.message = "Sera's turn — high ground, clean shot.";
    game.messageT = 99;
  } else if (shot === 'embers') {
    // Rain of Embers targeting: gold range, red 3x3 blast over a cluster.
    startEncounter(game, 1, true);
    game.round = 2;
    place(game, 'Kael', 4, 5, 31);
    place(game, 'Sera', 3, 3, 22);
    place(game, 'Mira', 2, 6, 26);
    place(game, 'Orin', 2, 2, 30);
    place(game, 'Nyx', 6, 4, 25);
    place(game, 'Basalt Brute', 8, 4, 29);
    const imps = game.units.filter((u) => u.role === 'Cinder Imp');
    if (imps[0]) { imps[0].x = 7; imps[0].y = 3; imps[0].px = 7; imps[0].py = 3; }
    if (imps[1]) { imps[1].x = 8; imps[1].y = 5; imps[1].px = 8; imps[1].py = 5; imps[1].hp = 12; }
    place(game, 'Ash Hound', 7, 5, 16);
    place(game, 'Cinder Wraith', 9, 2, 22);
    setActive(game, 'Sera');
    game.targeting = 'ability';
    game.hover = { x: 8, y: 4 };
    game.cursor = { x: 8, y: 4 };
    game.log = [
      'The ember vents rumble… they erupt next round!',
      'Orin blinds the Cinder Wraith.',
      'Kael holds the shrine path.',
    ];
    game.message = 'Rain of Embers — three foes in the blast.';
    game.messageT = 99;
  } else if (shot === 'vents') {
    // Eruption round: vents flashing their warning, a brute shoved onto
    // one, burn and shield statuses up, Nyx mid-flank.
    startEncounter(game, 1, true);
    game.round = 2; // warning round: vents flash ERUPTS
    place(game, 'Kael', 5, 4, 26);
    place(game, 'Sera', 2, 2, 19);
    place(game, 'Mira', 3, 6, 30);
    place(game, 'Orin', 8, 3, 24);
    const nyx = place(game, 'Nyx', 9, 4, 21);
    if (nyx) nyx.shield = 6;
    const brute = place(game, 'Basalt Brute', 9, 3, 24);
    if (brute) brute.status.burn = 1;
    place(game, 'Cinder Wraith', 9, 6, 15);
    place(game, 'Ember Spitter', 10, 2, 17);
    const hounds = game.units.filter((u) => u.role === 'Ash Hound');
    if (hounds[0]) { hounds[0].x = 8; hounds[0].y = 6; hounds[0].px = 8; hounds[0].py = 6; hounds[0].status.slow = 1; }
    setActive(game, 'Nyx');
    game.hover = { x: 9, y: 3 };
    game.cursor = { x: 9, y: 3 };
    burst(game, 9, 3, '#ff7a45', 18, 1.8);
    floater(game, 9, 2.35, 'On a vent!', '#ff9a5c', true);
    game.log = [
      'Kael shoves the Basalt Brute onto a vent!',
      'The ember vents rumble… they erupt next round!',
      'Mira slows the Ash Hound.',
    ];
    game.message = "Nyx's turn — flank the brute before it erupts.";
    game.messageT = 99;
  } else if (shot === 'boon') {
    // Victory boon choice over the second encounter's board.
    startEncounter(game, 1, true);
    game.round = 4;
    place(game, 'Kael', 6, 4, 22);
    place(game, 'Sera', 4, 2, 17);
    place(game, 'Mira', 5, 6, 20);
    place(game, 'Orin', 3, 3, 26);
    place(game, 'Nyx', 7, 5, 18);
    game.kills = 6;
    game.stats.dealt = 148;
    game.stats.crits = 4;
    game.boonChoices = [
      { id: 'hearts', name: 'Ember Hearts', blurb: 'All wardens +6 max HP and heal 10.' },
      { id: 'boots', name: 'Ashwalker Boots', blurb: 'All wardens +1 movement.' },
      { id: 'edge', name: 'Sharpened Dawn', blurb: 'All wardens +2 damage, +10 crit.' },
    ];
    game.screen = 'boon';
    game.encounter = 0;
  }
  return game;
}
