// Aurora Banner — static game data: terrain, unit classes, the map, rosters.
// The Ember Covenant holds the west bank of a frozen river at dusk; the
// Rimeborn are crossing to take the village. Rout them before full dark.

export const BOARD_W = 14;
export const BOARD_H = 10;
export const ROUND_LIMIT = 12;

// Terrain table. cost = movement points to enter (Infinity = impassable),
// def = damage shaved off physical hits, evade = hit-chance penalty for
// whoever attacks a unit standing here, heal = HP restored when a unit
// starts its activation on the tile, rangeBonus extends a ranged weapon.
export const TERRAIN = {
  snow:    { name: 'Snowfield',    cost: 1,        def: 0,  evade: 0,   heal: 0, rangeBonus: 0,
             blurb: 'Open snow. No cover either way.' },
  forest:  { name: 'Pine Forest',  cost: 2,        def: 1,  evade: 20,  heal: 0, rangeBonus: 0,
             blurb: 'Thick pines: +1 DEF, attackers −20 Hit. Costs 2 to enter.' },
  mountain:{ name: 'Crag',         cost: Infinity, def: 0,  evade: 0,   heal: 0, rangeBonus: 0,
             blurb: 'Sheer rock. Impassable.' },
  ice:     { name: 'Frozen River', cost: 1,        def: -1, evade: -10, heal: 0, rangeBonus: 0,
             blurb: 'Glass-smooth ice: −1 DEF, attackers +10 Hit. Cross anywhere, exposed.' },
  bridge:  { name: 'Stone Bridge', cost: 1,        def: 1,  evade: 0,   heal: 0, rangeBonus: 0,
             blurb: 'Old stonework and a rail: +1 DEF. The safe crossing.' },
  village: { name: 'Village Hut',  cost: 1,        def: 2,  evade: 10,  heal: 3, rangeBonus: 0,
             blurb: 'Warm walls: +2 DEF, attackers −10 Hit, restores 3 HP each round.' },
  brazier: { name: 'Ember Shrine', cost: 1,        def: 1,  evade: 0,   heal: 2, rangeBonus: 0,
             blurb: 'A tended fire: +1 DEF, restores 2 HP each round.' },
  tower:   { name: 'Watchtower',   cost: 2,        def: 2,  evade: 10,  heal: 0, rangeBonus: 1,
             blurb: 'High ruin: +2 DEF, attackers −10 Hit, ranged weapons +1 range.' },
};

const GLYPH = {
  '.': 'snow', f: 'forest', M: 'mountain', '~': 'ice',
  '=': 'bridge', v: 'village', b: 'brazier', t: 'tower',
};

// The crossing at dusk. West bank (left) is the Covenant village side,
// east bank (right) is Rimeborn ground; the river runs between them.
export const MAP_ROWS = [
  '..f..M~~M.f...',
  '.v.f..~~..f.t.',
  '....f.~~.f....',
  'f..b..~~...f..',
  '..f...==..b...',
  '....f.==.f....',
  '.f....~~...fv.',
  '...b.f~~f.....',
  '..t...~~..f...',
  'M...f.~~....fM',
];

export function terrainAt(x, y) {
  if (x < 0 || y < 0 || x >= BOARD_W || y >= BOARD_H) return null;
  return TERRAIN[GLYPH[MAP_ROWS[y][x]]];
}
export function terrainKindAt(x, y) {
  if (x < 0 || y < 0 || x >= BOARD_W || y >= BOARD_H) return null;
  return GLYPH[MAP_ROWS[y][x]];
}

// Unit classes. range is [min, max] in Manhattan tiles; magic attacks test
// RES instead of DEF. ability is a short id combat.js knows how to apply.
export const CLASSES = {
  knight: {
    title: 'Knight', hp: 32, atk: 12, def: 5, res: 2, mov: 4, spd: 5,
    range: [1, 1], magic: false, ability: 'bulwark',
    abilityName: 'Bulwark', abilityText: 'Allies beside her take −2 damage.',
    weapon: 'Oathblade',
  },
  spearwarden: {
    title: 'Spearwarden', hp: 28, atk: 11, def: 4, res: 2, mov: 4, spd: 6,
    range: [1, 1], magic: false, ability: 'pierce',
    abilityName: 'Pierce', abilityText: 'Her spear ignores 2 DEF.',
    weapon: 'Ash Spear',
  },
  longbow: {
    title: 'Longbow', hp: 21, atk: 11, def: 2, res: 3, mov: 4, spd: 7,
    range: [2, 3], magic: false, ability: 'deadeye',
    abilityName: 'Deadeye', abilityText: '+15 Hit when she shoots without moving.',
    weapon: 'Yew Longbow',
  },
  outrider: {
    title: 'Outrider', hp: 26, atk: 11, def: 3, res: 2, mov: 7, spd: 9,
    range: [1, 1], magic: false, ability: 'charge',
    abilityName: 'Charge', abilityText: '+1 ATK per 2 tiles ridden, up to +3.',
    weapon: 'Cavalry Lance',
  },
  pyromancer: {
    title: 'Pyromancer', hp: 19, atk: 13, def: 1, res: 4, mov: 4, spd: 6,
    range: [1, 2], magic: true, ability: 'splash',
    abilityName: 'Emberburst', abilityText: 'Blast splashes neighbours and sets the target burning.',
    weapon: 'Ember Staff',
  },
  cleric: {
    title: 'Dawn Cleric', hp: 20, atk: 6, def: 2, res: 5, mov: 4, spd: 7,
    range: [1, 1], magic: true, ability: 'mend',
    abilityName: 'Mend', abilityText: 'Heal an ally for 12 HP at range 1–2 instead of attacking.',
    weapon: 'Dawn Mace', healPower: 12, healRange: [1, 2],
  },
  brute: {
    title: 'Rime Brute', hp: 28, atk: 11, def: 4, res: 1, mov: 4, spd: 4,
    range: [1, 1], magic: false, ability: 'thickhide',
    abilityName: 'Thick Hide', abilityText: 'Takes −2 damage from magic.',
    weapon: 'Frost Maul',
  },
  skirmisher: {
    title: 'Skirmisher', hp: 19, atk: 9, def: 3, res: 2, mov: 5, spd: 8,
    range: [1, 1], magic: false, ability: 'flank',
    abilityName: 'Flank', abilityText: '+2 ATK when an ally stands beside the target.',
    weapon: 'Twin Hooks',
  },
  frostarcher: {
    title: 'Frost Archer', hp: 17, atk: 9, def: 2, res: 3, mov: 4, spd: 7,
    range: [2, 3], magic: false, ability: 'deadeye',
    abilityName: 'Deadeye', abilityText: '+15 Hit when shooting without moving.',
    weapon: 'Rime Bow',
  },
  wargrider: {
    title: 'Warg Rider', hp: 22, atk: 10, def: 3, res: 2, mov: 7, spd: 9,
    range: [1, 1], magic: false, ability: 'charge',
    abilityName: 'Charge', abilityText: '+1 ATK per 2 tiles ridden, up to +3.',
    weapon: 'Bone Lance',
  },
  hexer: {
    title: 'Hexer', hp: 16, atk: 10, def: 1, res: 5, mov: 4, spd: 6,
    range: [1, 2], magic: true, ability: 'chill',
    abilityName: 'Grave Chill', abilityText: 'Hits sap 1 MOV from the target next round.',
    weapon: 'Antler Staff',
  },
  warlord: {
    title: 'Rime Warlord', hp: 34, atk: 12, def: 5, res: 3, mov: 4, spd: 5,
    range: [1, 1], magic: false, ability: 'aura',
    abilityName: 'Dread Aura', abilityText: 'Allies beside him +2 ATK; enemies beside him −10 Hit.',
    weapon: 'Winterfang', boss: true,
  },
};

// Starting rosters: [classId, name, x, y].
export const PLAYER_ROSTER = [
  ['knight', 'Ser Brannoc', 3, 4],
  ['spearwarden', 'Tova', 3, 5],
  ['longbow', 'Wren', 2, 3],
  ['outrider', 'Kael', 2, 6],
  ['pyromancer', 'Sef', 1, 5],
  ['cleric', 'Mira', 1, 4],
];

export const ENEMY_ROSTER = [
  ['skirmisher', 'Skarn', 10, 3],
  ['skirmisher', 'Yrsa', 10, 6],
  ['brute', 'Hrokk', 11, 4],
  ['frostarcher', 'Liss', 12, 1],
  ['wargrider', 'Morg', 11, 7],
  ['hexer', 'Old Fenna', 12, 5],
  ['warlord', 'Varg the Rimebound', 12, 4],
];

export const DIFFICULTIES = {
  story:    { label: 'Story',    enemyHp: 0.85, enemyAtk: -1, note: 'A gentler crossing.' },
  frontier: { label: 'Frontier', enemyHp: 1.0,  enemyAtk: 0,  note: 'The battle as intended.' },
  brutal:   { label: 'Brutal',   enemyHp: 1.1, enemyAtk: 1,  note: 'The Rimeborn come hungry.' },
};

export const FACTION_NAMES = { player: 'Ember Covenant', enemy: 'Rimeborn' };
