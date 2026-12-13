// Ashen Ward Tactics — config.js
// One job: every tunable number, class, terrain and mission layout of the game.
// Nothing here touches the DOM, the canvas or the network.

export const GRID_W = 12;
export const GRID_H = 10;
export const TILE = 58;
export const GRID_X = 36;
export const GRID_Y = 108;
export const VIEW_W = 1280;
export const VIEW_H = 720;

// Terrain ids used in mission maps.
export const TERRAIN = {
  PLAIN: 0,
  FOREST: 1,
  ROCK: 2,
  SCORCHED: 3,
};

export const TERRAIN_NAME = {
  0: 'Plain',
  1: 'Forest (+1 DEF)',
  2: 'Rock (blocks)',
  3: 'Scorched (1 dmg)',
};

// Unit classes. Every class has a distinct silhouette, colour and role so the
// board stays readable at a glance. hit is the base accuracy in percent.
export const CLASSES = {
  vanguard: {
    name: 'Vanguard', short: 'VAN', color: '#4f8ef7', dark: '#274b8f',
    hp: 26, atk: 8, def: 2, move: 4, range: 1, hit: 90, init: 8,
    weapon: 'sword', blurb: 'Front-line blade. High HP, close range.',
    ability: { id: 'guard', name: 'Bulwark', desc: '+2 DEF until next turn.' },
  },
  ranger: {
    name: 'Ranger', short: 'RNG', color: '#58c96b', dark: '#2c6b38',
    hp: 16, atk: 7, def: 0, move: 4, range: 4, hit: 80, init: 9,
    weapon: 'bow', blurb: 'Long bow. Strikes from four tiles away.',
    ability: { id: 'aimed', name: 'Aimed Shot', desc: 'Next shot +20 HIT, +4 DMG.' },
  },
  embermage: {
    name: 'Embermage', short: 'EMB', color: '#f0783a', dark: '#8a3d16',
    hp: 15, atk: 9, def: 0, move: 3, range: 3, hit: 75, init: 7,
    weapon: 'staff', blurb: 'Fireball bursts a 3x3 area.',
    ability: { id: 'fireball', name: 'Fireball', desc: 'Blast a 3x3 area in range 3.' },
  },
  cleric: {
    name: 'Cleric', short: 'CLR', color: '#e8d44d', dark: '#8a7a1d',
    hp: 18, atk: 5, def: 1, move: 4, range: 2, hit: 85, init: 6,
    weapon: 'mace', blurb: 'Mends allies for +8 HP.',
    ability: { id: 'mend', name: 'Mend', desc: 'Heal an ally in range 3 for +8 HP.' },
  },
  imp: {
    name: 'Cinder Imp', short: 'IMP', color: '#c94f4f', dark: '#7a2626',
    hp: 12, atk: 5, def: 0, move: 4, range: 1, hit: 80, init: 5,
    weapon: 'claw', blurb: 'Small, quick, and everywhere.',
    ability: null,
  },
  hound: {
    name: 'Ash Hound', short: 'HND', color: '#b06a3a', dark: '#6e3f1e',
    hp: 14, atk: 6, def: 0, move: 5, range: 1, hit: 85, init: 10,
    weapon: 'fang', blurb: 'Fast hunter that closes the gap.',
    ability: null,
  },
  brute: {
    name: 'Ember Brute', short: 'BRT', color: '#8a4fd0', dark: '#4d2a7a',
    hp: 24, atk: 8, def: 2, move: 3, range: 1, hit: 75, init: 4,
    weapon: 'club', blurb: 'Slow wall of burning muscle.',
    ability: null,
  },
  archer: {
    name: 'Cinder Archer', short: 'ARC', color: '#d0538a', dark: '#7a2a4d',
    hp: 12, atk: 6, def: 0, move: 3, range: 3, hit: 80, init: 7,
    weapon: 'bow', blurb: 'Ranged ember shots from the back line.',
    ability: null,
  },
};

// Mission maps. Each row is a string, one character per tile:
// '.' plain, 'F' forest, '#' rock, 'S' scorched.
// Wardens spawn on the left, the horde on the right.
export const MISSIONS = [
  {
    id: 1,
    name: 'Mission 1 — Ashen Crossing',
    desc: 'A small horde guards the crossing. Learn the ropes.',
    map: [
      '............',
      '..F....#....',
      '............',
      '....S.......',
      '......#.....',
      '............',
      '....F.......',
      '.......S....',
      '..#.........',
      '............',
    ],
    wardens: [
      { cls: 'vanguard', x: 1, y: 4 },
      { cls: 'ranger', x: 1, y: 2 },
      { cls: 'embermage', x: 1, y: 6 },
      { cls: 'cleric', x: 0, y: 4 },
    ],
    horde: [
      { cls: 'imp', x: 10, y: 2 },
      { cls: 'imp', x: 10, y: 5 },
      { cls: 'imp', x: 9, y: 7 },
      { cls: 'hound', x: 10, y: 8 },
      { cls: 'hound', x: 9, y: 3 },
    ],
  },
  {
    id: 2,
    name: 'Mission 2 — The Burned Grove',
    desc: 'Forest cover and scorched earth. Mind your footing.',
    map: [
      '...F........',
      '.F...#...F..',
      '....S....#..',
      '..#.........',
      '......F.....',
      '....S...F...',
      '..........#.',
      '..F....S....',
      '.....#......',
      '...F........',
    ],
    wardens: [
      { cls: 'vanguard', x: 1, y: 4 },
      { cls: 'ranger', x: 1, y: 2 },
      { cls: 'embermage', x: 1, y: 6 },
      { cls: 'cleric', x: 0, y: 4 },
    ],
    horde: [
      { cls: 'imp', x: 10, y: 2 },
      { cls: 'imp', x: 10, y: 5 },
      { cls: 'imp', x: 9, y: 7 },
      { cls: 'hound', x: 10, y: 8 },
      { cls: 'hound', x: 9, y: 3 },
      { cls: 'archer', x: 11, y: 4 },
      { cls: 'brute', x: 10, y: 6 },
    ],
  },
  {
    id: 3,
    name: 'Mission 3 — Cinder Keep',
    desc: 'The full horde, led by a brute. Hold the line.',
    map: [
      '...F....#...',
      '.F...S......',
      '....#....F..',
      '..S.........',
      '......F..#..',
      '...#....S...',
      '....F.......',
      '..S.....#...',
      '.....F......',
      '...#....F...',
    ],
    wardens: [
      { cls: 'vanguard', x: 1, y: 4 },
      { cls: 'ranger', x: 1, y: 2 },
      { cls: 'embermage', x: 1, y: 6 },
      { cls: 'cleric', x: 0, y: 4 },
    ],
    horde: [
      { cls: 'imp', x: 10, y: 2 },
      { cls: 'imp', x: 10, y: 5 },
      { cls: 'imp', x: 9, y: 7 },
      { cls: 'hound', x: 10, y: 8 },
      { cls: 'hound', x: 9, y: 3 },
      { cls: 'archer', x: 11, y: 4 },
      { cls: 'archer', x: 11, y: 7 },
      { cls: 'brute', x: 10, y: 6 },
    ],
  },
];

export const WARDEN_NAMES = ['Aldric', 'Sera', 'Pyra', 'Liora'];
export const HORDE_NAMES = ['Snarl', 'Cinder', 'Gnasher', 'Ember', 'Ash', 'Soot', 'Rubble', 'Flint'];

// Panel layout (canvas 1280x720).
export const PANEL_X = 776;
export const PANEL_W = 468;
export const LOG_LINES = 6;
