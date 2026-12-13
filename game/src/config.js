// Emberline — static game data: board geometry, terrain, unit classes,
// the three encounters of the Ashen Ford, and the boons between them.

export const VIEW = { w: 1280, h: 720 };
export const BOARD = { cols: 12, rows: 9, tile: 64, x: 28, y: 86 };
export const PANEL = { x: 820, w: 432 };

// Terrain letters used by the encounter maps below.
// cost: movement points to enter. cover: hit penalty for attackers.
// high: attacker bonus. blocked: nobody may stand there.
export const TERRAIN = {
  '.': { name: 'Ash plain', cost: 1, cover: 0, high: false },
  '^': { name: 'Basalt high ground', cost: 1, cover: 0, high: true },
  'T': { name: 'Ash thicket', cost: 2, cover: 25, high: false },
  '~': { name: 'The ford', cost: 2, cover: 0, high: false },
  'V': { name: 'Ember vent', cost: 1, cover: 0, high: false },
  'S': { name: 'Lantern shrine', cost: 1, cover: 10, high: false },
  '#': { name: 'Basalt crag', cost: 99, cover: 0, high: false, blocked: true },
};

export const HEROES = [
  {
    id: 'kael', name: 'Kael', role: 'Warden', shape: 'warden',
    hp: 40, move: 4, speed: 6, dmg: 9, range: [1, 1], color: '#e8b34b',
    ability: { name: 'Shield Slam', cd: 3, range: [1, 1], blurb: 'Strike, push 1 tile, stun. Shove foes into vents!' },
    trait: 'Bulwark: adjacent allies take 2 less damage.',
  },
  {
    id: 'sera', name: 'Sera', role: 'Ember Archer', shape: 'archer',
    hp: 28, move: 4, speed: 9, dmg: 8, range: [2, 4], color: '#ff7a45',
    ability: { name: 'Rain of Embers', cd: 3, range: [2, 4], aoe: 1, blurb: '3x3 ember rain: 6 damage and Burn.' },
    trait: 'High ground adds +2 damage and +10 hit.',
  },
  {
    id: 'mira', name: 'Mira', role: 'Tidecaller', shape: 'tide',
    hp: 30, move: 4, speed: 7, dmg: 7, range: [1, 3], color: '#4fc3d9',
    ability: { name: 'Mend the Line', cd: 3, range: [0, 3], heal: 14, blurb: 'Heal an ally 14 and cleanse Burn/Slow.' },
    trait: 'Her tide-lash Slows: -2 move next turn.',
  },
  {
    id: 'orin', name: 'Orin', role: 'Lantern Sage', shape: 'sage',
    hp: 30, move: 4, speed: 8, dmg: 7, range: [1, 2], color: '#ffe9a3',
    ability: { name: 'Dawnflare', cd: 3, range: [1, 3], aoe: 1, blurb: '3x3 flare: Blind foes (-25 hit), shield allies +6.' },
    trait: 'Lantern aura: adjacent allies +10 hit.',
  },
  {
    id: 'nyx', name: 'Nyx', role: 'Ash Skirmisher', shape: 'skirmisher',
    hp: 32, move: 6, speed: 11, dmg: 8, range: [1, 1], color: '#b48ce8',
    ability: { name: 'Shadowstep', cd: 3, range: [1, 4], blurb: 'Blink to a tile, then strike an adjacent foe +4.' },
    trait: 'Flanking: +3 damage, +15 crit from the side or back.',
  },
];

export const FOES = {
  imp: {
    role: 'Cinder Imp', shape: 'imp', hp: 18, move: 4, speed: 8, dmg: 7,
    range: [1, 1], color: '#ff5a3c', trait: 'Hits may set you Burning.',
  },
  hound: {
    role: 'Ash Hound', shape: 'hound', hp: 20, move: 6, speed: 10, dmg: 8,
    range: [1, 1], color: '#c96f4a', trait: 'Fast. Flanks for +3 damage.',
  },
  spitter: {
    role: 'Ember Spitter', shape: 'spitter', hp: 17, move: 3, speed: 5, dmg: 7,
    range: [2, 3], color: '#e04f7a', trait: 'Lobs embers; keeps its distance.',
  },
  brute: {
    role: 'Basalt Brute', shape: 'brute', hp: 38, move: 3, speed: 3, dmg: 11,
    range: [1, 1], color: '#8d7d6b', trait: 'Too heavy to push. Slam hits all adjacent.',
  },
  wraith: {
    role: 'Cinder Wraith', shape: 'wraith', hp: 22, move: 5, speed: 9, dmg: 9,
    range: [1, 2], color: '#7fe0c3', trait: 'Drifts over terrain at cost 1.',
  },
  herald: {
    role: 'Herald of Cinders', shape: 'herald', hp: 46, move: 4, speed: 7, dmg: 10,
    range: [1, 3], color: '#ffd23c', trait: 'Boss. Its hits Burn; fall of the Herald ends it.',
  },
};

// Maps read row by row. Heroes muster on the west bank, foes on the east.
export const ENCOUNTERS = [
  {
    title: 'Encounter I — First Embers',
    objective: 'Defeat the cinder-spawn crossing the ford.',
    map: [
      '....T...^...',
      '..^....T..#.',
      '...T.~~...V.',
      '.S...~~..T..',
      '....V~~.....',
      '..T..~~.^...',
      '....T~~..T..',
      '.^....~~..#.',
      '....T...V...',
    ],
    heroes: [[1, 2], [0, 4], [1, 6], [0, 3], [2, 4]],
    foes: [
      ['imp', 9, 2], ['imp', 10, 5], ['hound', 8, 4], ['spitter', 11, 3],
      ['imp', 9, 7], ['hound', 10, 1],
    ],
  },
  {
    title: 'Encounter II — The Vent Fields',
    objective: 'Vents erupt every 3rd round. Push foes onto them.',
    map: [
      '..^..V...T..',
      '.T....#.....',
      '....V...^...',
      '.S..T....V..',
      '......##....',
      '..V....T..S.',
      '....^....T..',
      '.T....V.....',
      '...T....^...',
    ],
    heroes: [[1, 2], [0, 4], [1, 6], [0, 3], [2, 4]],
    foes: [
      ['imp', 9, 1], ['hound', 8, 3], ['spitter', 11, 2], ['brute', 9, 5],
      ['wraith', 10, 7], ['imp', 8, 6], ['hound', 11, 5],
    ],
  },
  {
    title: 'Encounter III — Herald of Cinders',
    objective: 'Bring down the Herald and its court. Hold the ford!',
    map: [
      '...T....^...',
      '.^....T...#.',
      '....~~..V...',
      '.S..~~...T..',
      '..T.~~..S...',
      '....~~.V....',
      '.^..~~...T..',
      '...T~~....#.',
      '....V...^...',
    ],
    heroes: [[1, 2], [0, 4], [1, 6], [0, 3], [2, 4]],
    foes: [
      ['herald', 10, 4], ['brute', 8, 4], ['wraith', 9, 2], ['spitter', 11, 1],
      ['hound', 8, 6], ['imp', 9, 7], ['spitter', 11, 7], ['imp', 8, 1],
    ],
  },
];

export const BOONS = [
  { id: 'hearts', name: 'Ember Hearts', blurb: 'All wardens +6 max HP and heal 10.' },
  { id: 'boots', name: 'Ashwalker Boots', blurb: 'All wardens +1 movement.' },
  { id: 'edge', name: 'Sharpened Dawn', blurb: 'All wardens +2 damage, +10 crit.' },
  { id: 'lantern', name: 'Brighter Lanterns', blurb: 'Shrines heal double; abilities cool down 1 faster.' },
];

export const STATUS_INFO = {
  burn: { label: 'Burn', color: '#ff7a45', blurb: '3 damage at turn start' },
  slow: { label: 'Slow', color: '#4fc3d9', blurb: '-2 movement' },
  blind: { label: 'Blind', color: '#ffe9a3', blurb: '-25 hit' },
  stun: { label: 'Stun', color: '#ffd23c', blurb: 'loses next turn' },
  shield: { label: 'Shield', color: '#9fd8ff', blurb: 'absorbs damage' },
};
