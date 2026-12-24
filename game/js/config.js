// ABSORB VALE — config.js
// Static design data: the six absorbable attributes, five biomes, twelve named
// landmarks, the road network and the eighteen-quest chain. Every number shown
// on the cover, in the HUD and in the dossier comes from these tables.
'use strict';
const AV = window.AV = window.AV || {};

AV.WORLD = { w: 5200, h: 3800 };

// Chop it, gain it: every harvestable and beast in the vale carries one of
// these six attributes over its head. Cutting it down adds that attribute to
// the player permanently, and each attribute does real work (see systems.js).
AV.ATTRS = [
  { id: 'STR', name: 'Strength', icon: '⚔', color: '#ff7a59', desc: 'damage' },
  { id: 'VIT', name: 'Vitality', icon: '♥', color: '#ff5d8f', desc: 'health' },
  { id: 'SPD', name: 'Speed',    icon: '➤', color: '#ffd166', desc: 'speed' },
  { id: 'ARM', name: 'Armor',    icon: '⛨', color: '#9db4ff', desc: 'defense' },
  { id: 'MAG', name: 'Magic',    icon: '✦', color: '#c792ff', desc: 'reach' },
  { id: 'LUK', name: 'Luck',     icon: '☘', color: '#7be495', desc: 'crits' },
];
AV.attrById = id => AV.ATTRS.find(a => a.id === id);

// Five biomes. Rects are tested in order; the meadow is the fallback heartland.
AV.BIOMES = [
  { id: 'frost',  name: 'Frostmere',      x0: 2700, y0: 0,    x1: 5200, y1: 1050, ground: '#cfe6ef', ground2: '#b7d6e4', speck: '#ffffff', dark: '#8fb8c9' },
  { id: 'pine',   name: 'Pinewood',       x0: 0,    y0: 0,    x1: 2050, y1: 1500, ground: '#3e6b46', ground2: '#35603d', speck: '#2c5233', dark: '#24452b' },
  { id: 'marsh',  name: 'Sunken Marsh',   x0: 0,    y0: 2450, x1: 1900, y1: 3800, ground: '#4a6b5a', ground2: '#40604f', speck: '#5d8268', dark: '#2f4a3c' },
  { id: 'ember',  name: 'Ember Badlands', x0: 3350, y0: 2050, x1: 5200, y1: 3800, ground: '#b4713f', ground2: '#a5653a', speck: '#8a4f2c', dark: '#6e3d22' },
  { id: 'meadow', name: 'Verdant Meadow', x0: 0,    y0: 0,    x1: 5200, y1: 3800, ground: '#69a84f', ground2: '#5d9a45', speck: '#7cba5e', dark: '#4a7d38' },
];
AV.biomeAt = (x, y) => AV.BIOMES.find(b => x >= b.x0 && x < b.x1 && y >= b.y0 && y < b.y1) || AV.BIOMES[4];

// Twelve named landmarks: discovery targets, map labels, compass ticks and
// the destinations the road network (and the quest chain) points at.
AV.LANDMARKS = [
  { id: 'hearthollow', name: 'Hearthollow Village',  x: 850,  y: 1980, kind: 'village',  color: '#e8b04b' },
  { id: 'dawnspire',   name: 'Dawnspire Tower',      x: 2450, y: 1420, kind: 'tower',    color: '#ffd166' },
  { id: 'pinewatch',   name: 'Pinewatch Lodge',      x: 950,  y: 720,  kind: 'lodge',    color: '#7be495' },
  { id: 'barrow',      name: "Old King's Barrow",    x: 2150, y: 620,  kind: 'barrow',   color: '#c9b18c' },
  { id: 'crystal',     name: 'Crystal Hollow',       x: 3220, y: 980,  kind: 'crystal',  color: '#c792ff' },
  { id: 'frostshrine', name: 'Frostmere Shrine',     x: 4250, y: 620,  kind: 'shrine',   color: '#aee6ff' },
  { id: 'windmill',    name: 'Windmill of Bells',    x: 1780, y: 2420, kind: 'windmill', color: '#f2e3c6' },
  { id: 'echoes',      name: 'Stone Circle of Echoes', x: 2950, y: 2720, kind: 'stones', color: '#b8c4ce' },
  { id: 'skybridge',   name: 'Skybridge Arch',       x: 3720, y: 1720, kind: 'arch',     color: '#ffb37a' },
  { id: 'emberforge',  name: 'Emberforge Ruin',      x: 4450, y: 2920, kind: 'forge',    color: '#ff7a59' },
  { id: 'dock',        name: 'Marsh Lantern Dock',   x: 920,  y: 3220, kind: 'dock',     color: '#ffe29a' },
  { id: 'chapel',      name: 'Sunken Bell Chapel',   x: 1580, y: 3320, kind: 'chapel',   color: '#9fd8c9' },
];
AV.landmarkById = id => AV.LANDMARKS.find(l => l.id === id);

// Roads: polylines the player can follow (and run faster on). Route choice is
// real — the long road is safe and quick, the straight line crosses beasts,
// marsh water and badland heat. Drawn identically on the world, the minimap
// and the full map, so the three always agree.
AV.ROADS = [
  [[850,1980],[1300,1880],[1780,1780],[2150,1600],[2450,1420]],            // Hearthollow -> Dawnspire
  [[2450,1420],[2900,1500],[3350,1620],[3720,1720],[4100,2050],[4450,2920]], // Dawnspire -> Skybridge -> Emberforge
  [[850,1980],[880,1450],[950,720]],                                        // Hearthollow -> Pinewatch
  [[950,720],[1550,660],[2150,620],[2700,760],[3220,980]],                  // Pinewatch -> Barrow -> Crystal Hollow
  [[3220,980],[3750,760],[4250,620]],                                       // Crystal Hollow -> Frostmere Shrine
  [[850,1980],[1200,2220],[1780,2420],[2350,2620],[2950,2720],[3700,2820],[4450,2920]], // south road
  [[1780,2420],[1500,2900],[1580,3320]],                                    // Windmill -> Sunken Bell Chapel
  [[920,3220],[1250,3300],[1580,3320]],                                     // Dock -> Chapel
  [[2450,1420],[2620,2050],[2950,2720]],                                    // Dawnspire -> Stone Circle (shortcut)
];

// The eighteen-quest chain. Types: harvest (chop N of an attribute source),
// reach (stand at a landmark), slay (defeat N beasts), discover (find N new
// landmarks), ride (travel N metres mounted). Targets feed the quest banner,
// the compass marker, the minimap star and the dashed route line.
AV.QUESTS = [
  { type: 'harvest', attr: 'STR', n: 5,  etaMin: 0.5, text: 'Chop 5 STR sources — oaks and pines' },
  { type: 'reach',   at: 'windmill',   etaMin: 1, text: 'Follow the south road to the Windmill of Bells' },
  { type: 'harvest', attr: 'VIT', n: 5,  etaMin: 1, text: 'Gather 5 VIT sources — herbs and boars' },
  { type: 'slay',    n: 3,               etaMin: 1.5, text: 'Defeat 3 beasts of the vale' },
  { type: 'reach',   at: 'dawnspire',  etaMin: 1.5, text: 'Take the east road to Dawnspire Tower' },
  { type: 'harvest', attr: 'MAG', n: 4,  etaMin: 1.5, text: 'Harvest 4 MAG sources — crystals and shrooms' },
  { type: 'discover', n: 5,              etaMin: 2, text: 'Discover 5 landmarks in total' },
  { type: 'reach',   at: 'pinewatch',  etaMin: 1.5, text: 'Climb north to Pinewatch Lodge' },
  { type: 'harvest', attr: 'SPD', n: 4,  etaMin: 1.5, text: 'Hunt 4 SPD sources — wolves run fast' },
  { type: 'ride',    n: 600,            etaMin: 2, text: 'Ride the trail cart 600 m (E to mount)' },
  { type: 'reach',   at: 'crystal',    etaMin: 2.5, text: 'Cross to the Crystal Hollow' },
  { type: 'harvest', attr: 'ARM', n: 6,  etaMin: 2.5, text: 'Break 6 ARM sources — stone and ore' },
  { type: 'reach',   at: 'frostshrine', etaMin: 2.5, text: 'Reach the Frostmere Shrine in the snow' },
  { type: 'slay',    n: 8,               etaMin: 2.5, text: 'Defeat 8 more beasts' },
  { type: 'reach',   at: 'echoes',     etaMin: 2, text: 'Stand in the Stone Circle of Echoes' },
  { type: 'harvest', attr: 'LUK', n: 3,  etaMin: 2.5, text: 'Find 3 LUK sources — golden clover is rare' },
  { type: 'reach',   at: 'emberforge', etaMin: 4, text: 'Cross the badlands to the Emberforge Ruin' },
  { type: 'discover', n: 12,             etaMin: 6.5, text: 'Discover all 12 landmarks — complete the vale' },
];

// Harvestable / beast archetypes. `attr` is what floats over its head and what
// the player absorbs; `gain` is the attribute points one kill pays.
AV.KINDS = {
  oak:      { label: 'Oak',          attr: 'STR', gain: 2, hp: 30,  r: 26 },
  pine:     { label: 'Pine',         attr: 'STR', gain: 2, hp: 26,  r: 24 },
  deadtree: { label: 'Ember Tree',   attr: 'STR', gain: 3, hp: 40,  r: 24 },
  herb:     { label: 'Heart Herb',   attr: 'VIT', gain: 2, hp: 10,  r: 16 },
  cactus:   { label: 'Sun Cactus',   attr: 'VIT', gain: 3, hp: 24,  r: 20 },
  boar:     { label: 'Meadow Boar',  attr: 'VIT', gain: 3, hp: 55,  r: 24, beast: true, dmg: 8,  speed: 95 },
  wolf:     { label: 'Pine Wolf',    attr: 'SPD', gain: 3, hp: 45,  r: 22, beast: true, dmg: 9,  speed: 150 },
  frostwolf:{ label: 'Frost Wolf',   attr: 'SPD', gain: 4, hp: 65,  r: 22, beast: true, dmg: 12, speed: 165 },
  marshbeast:{ label: 'Marsh Lurker',attr: 'SPD', gain: 4, hp: 80,  r: 26, beast: true, dmg: 13, speed: 120 },
  stone:    { label: 'Standing Stone', attr: 'ARM', gain: 2, hp: 45, r: 24 },
  ore:      { label: 'Ember Ore',    attr: 'ARM', gain: 3, hp: 55,  r: 22 },
  iceshard: { label: 'Ice Shard',    attr: 'ARM', gain: 3, hp: 40,  r: 20 },
  crystal:  { label: 'Vale Crystal', attr: 'MAG', gain: 3, hp: 35,  r: 20 },
  shroom:   { label: 'Glow Shroom',  attr: 'MAG', gain: 2, hp: 12,  r: 16 },
  imp:      { label: 'Ember Imp',    attr: 'MAG', gain: 4, hp: 50,  r: 20, beast: true, dmg: 11, speed: 135 },
  clover:   { label: 'Golden Clover',attr: 'LUK', gain: 3, hp: 8,   r: 15 },
};

// Fixed spawn counts per biome — the title count is this table summed, and
// worldgen spawns exactly these numbers (verified by the headless check).
AV.SPAWNS = [
  // biome, kind, count
  ['meadow', 'oak', 34], ['meadow', 'herb', 22], ['meadow', 'boar', 10],
  ['meadow', 'stone', 14], ['meadow', 'clover', 5], ['meadow', 'shroom', 8],
  ['pine', 'pine', 44], ['pine', 'wolf', 10], ['pine', 'shroom', 12],
  ['pine', 'herb', 10], ['pine', 'clover', 4], ['pine', 'stone', 8],
  ['frost', 'pine', 26], ['frost', 'iceshard', 20], ['frost', 'frostwolf', 9],
  ['frost', 'crystal', 12], ['frost', 'clover', 3],
  ['marsh', 'shroom', 16], ['marsh', 'herb', 16], ['marsh', 'marshbeast', 8],
  ['marsh', 'oak', 14], ['marsh', 'clover', 4], ['marsh', 'crystal', 6],
  ['ember', 'deadtree', 18], ['ember', 'cactus', 16], ['ember', 'ore', 18],
  ['ember', 'imp', 9], ['ember', 'clover', 3],
];
AV.TOTAL_SPAWNS = AV.SPAWNS.reduce((s, r) => s + r[2], 0); // 379

AV.TITLE = 'ABSORB VALE';
AV.TAGLINE = 'AIM THE HOOK · DEVOUR BY DAY · HUNT BY NIGHT';
AV.COUNTS = '5 REGIONS · 15 BOSSES · ⏱39 MIN · 🔨🪓🎯 TYPES · ⬜🟦🟪🟨 ▲GROWTH';
