
// ABSORB VALE — config.js
// Static design data: the six absorbable attributes, five biomes, twelve named
// landmarks, the road network and the eighteen-quest chain. Every number shown
// on the cover, in the HUD and in the dossier comes from these tables.
'use strict';
const AV = window.AV = window.AV || {};

AV.WORLD = { w: 5200, h: 3800 };
// Playable area stops at the mountain rim; interior cliff massifs block movement too.
AV.BOUND = 320;
AV.CLIFFS = [
  { x: 1560, y: 1250, r: 195, h: 25 },
  { x: 2250, y: 1120, r: 175, h: 23 },
  { x: 4250, y: 1300, r: 195, h: 26 },
  { x: 3520, y: 2270, r: 200, h: 26 },
  { x: 3120, y: 480,  r: 170, h: 24 },
  { x: 540,  y: 3230, r: 180, h: 24 },
];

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
  { id: 'pine',   name: 'Pinewood',       x0: 0,    y0: 0,    x1: 2050, y1: 1500, ground: '#437f50', ground2: '#3a7146', speck: '#376e44', dark: '#2b5839' },
  { id: 'marsh',  name: 'Sunken Marsh',   x0: 0,    y0: 2750, x1: 1900, y1: 3800, ground: '#4f7f6d', ground2: '#447160', speck: '#6b9a82', dark: '#345a4c' },
  { id: 'ember',  name: 'Ember Badlands', x0: 3350, y0: 2050, x1: 5200, y1: 3800, ground: '#c07c48', ground2: '#b06d3f', speck: '#995a32', dark: '#7a4527' },
{ id: 'meadow', name: 'Verdant Meadow', x0: 0, y0: 0, x1: 5200, y1: 3800, ground: '#74c64b', ground2: '#6cc047', speck: '#a2de7a', dark: '#569a44' },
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
  oak:      { label: 'Oak',          attr: 'STR', gain: 2, hp: 38,  r: 26 },
  pine:     { label: 'Pine',         attr: 'STR', gain: 2, hp: 42,  r: 24 },
  deadtree: { label: 'Ember Tree',   attr: 'STR', gain: 3, hp: 46,  r: 24 },
  herb:     { label: 'Heart Herb',   attr: 'VIT', gain: 2, hp: 22,   r: 16 },
  cactus:   { label: 'Sun Cactus',   attr: 'VIT', gain: 3, hp: 44,  r: 20 },
  boar:     { label: 'Meadow Boar',  attr: 'VIT', gain: 3, hp: 88,  r: 24, beast: true, dmg: 6,  speed: 82 },
  wolf:     { label: 'Pine Wolf',    attr: 'SPD', gain: 3, hp: 78,  r: 22, beast: true, dmg: 8,  speed: 104 },
  frostwolf:{ label: 'Frost Wolf',   attr: 'SPD', gain: 4, hp: 102,  r: 22, beast: true, dmg: 9,  speed: 118 },
  marshbeast:{ label: 'Marsh Lurker',attr: 'SPD', gain: 4, hp: 110,  r: 26, beast: true, dmg: 9,  speed: 74 },
  stone:    { label: 'Standing Stone', attr: 'ARM', gain: 2, hp: 52, r: 24 },
  ore:      { label: 'Ember Ore',    attr: 'ARM', gain: 3, hp: 56,  r: 22 },
  iceshard: { label: 'Ice Shard',    attr: 'ARM', gain: 3, hp: 54,  r: 20 },
  crystal:  { label: 'Vale Crystal', attr: 'MAG', gain: 3, hp: 54,  r: 20 },
  shroom:   { label: 'Glow Shroom',  attr: 'MAG', gain: 2, hp: 22,  r: 16 },
  imp:      { label: 'Ember Imp',    attr: 'MAG', gain: 4, hp: 112,  r: 20, beast: true, dmg: 10,  speed: 98 },
  clover:   { label: 'Golden Clover',attr: 'LUK', gain: 3, hp: 20,   r: 15 },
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

// The Vale River: snowmelt from Frostmere, past Dawnspire, down to the
// marsh dock. Terrain carves a valley along it, roads bridge it, and the
// minimap draws the same polyline so navigation reads like a real map.
AV.RIVER = [[4520,180],[3980,520],[3520,900],[3120,1280],[2820,1680],[2520,2080],[2180,2420],[1820,2720],[1420,3000],[1020,3260],[560,3560],[180,3780]];
AV.TITLE = 'ABSORB VALE';
AV.TAGLINE = 'AIM THE HOOK · DEVOUR BY DAY · HUNT BY NIGHT';
AV.COUNTS = '5 REGIONS · 15 BOSSES · ⏱39 MIN · 🔨🪓🎯 TYPES · ⬜🟦🟪🟨 ▲GROWTH';



// ---- BUTCHER HERO STATTYPE & BALANCE TABLES (reverse-engineered reference) ----
AV.STAT_META = {
  hp:       { icon: 'heart',  label: 'Max HP', color: '#ff6b78' },
  regen:    { icon: 'regen',  label: 'HP Regen/s', color: '#6cf07a' },
  cut:      { icon: 'axe',    label: 'Cut Damage', color: '#ffd27a' },
  pierce:   { icon: 'sword',  label: 'Pierce Damage', color: '#bfe3ff' },
  smash:    { icon: 'hammer', label: 'Smash Damage', color: '#e2d6ff' },
  def:      { icon: 'shield', label: 'Defense',     color: '#8fd0ff' },
  critCh:   { icon: 'star',   label: 'Crit Chance',   color: '#ffd43b' },
  lifesteal:{ icon: 'flame',  label: 'Lifesteal',     color: '#ff7b9c' },
  moveSpd:  { icon: 'boot',   label: 'Move Speed',     color: '#ffd9a8' },
};
AV.RW_HP   = [5, 12, 28, 65, 150];
AV.RW_ATK  = [1, 2, 5, 12, 30];
AV.RW_REG  = [0.5, 1, 2, 4, 8];

// Three damage schools matching official ArmorConfig tiers (+0.9/+0.5/0/-0.2/-0.5/-0.9)
AV.resFor = (kind, isBoss) => {
  if (kind === 'stone' || kind === 'ore') return { cut: 0.5, pierce: 0, smash: -0.5 };
  if (kind === 'crystal' || kind === 'iceshard') return { cut: 0.5, pierce: -0.5, smash: 0 };
  if (kind === 'herb' || kind === 'shroom') return { cut: -0.2, pierce: 0, smash: 0 };
  if (kind === 'boar') return { cut: 0.5, pierce: -0.5, smash: 0.2 };
  if (kind === 'wolf') return { cut: -0.5, pierce: 0.2, smash: 0 };
  if (kind === 'frostwolf') return { cut: 0.5, pierce: 0, smash: -0.5 };
  if (kind === 'marshbeast') return { cut: 0, pierce: -0.5, smash: 0.5 };
  if (kind === 'imp') return { cut: -0.5, pierce: 0.5, smash: 0 };
  if (isBoss) return { cut: 0.2, pierce: 0.2, smash: -0.2 };
  return { cut: 0, pierce: 0, smash: 0 };
};

// Official reward tiers: chop it, gain it (flat StatRewards)
AV.makeReward = (kind, beast, isBoss, R, rand) => {
  R = Math.max(0, Math.min(4, R | 0));
  rand = rand === undefined ? Math.random() : rand;
  if (isBoss) return R % 2 ? { stat: 'cut', val: AV.RW_ATK[R] * 5 } : { stat: 'hp', val: AV.RW_HP[R] * 8 };
  if (!beast) {
    if (rand < 0.55) return { stat: 'hp', val: AV.RW_HP[R] * (rand < 0.15 ? 2 : 1) };
    if (rand < 0.92) {
      const st = kind === 'oak' || kind === 'pine' || kind === 'deadtree' ? 'cut' : (kind === 'stone' || kind === 'ore') ? 'smash' : 'pierce';
      return { stat: st, val: AV.RW_ATK[R] };
    }
    return { stat: 'regen', val: AV.RW_REG[R] };
  }
  if (rand < 0.42) return { stat: 'hp', val: Math.round(AV.RW_HP[R] * 1.4) };
  if (rand < 0.78) {
    const st = (kind === 'boar' || kind === 'marshbeast') ? 'pierce' : (kind === 'wolf' || kind === 'imp') ? 'cut' : 'smash';
    return { stat: st, val: AV.RW_ATK[R] };
  }
  if (rand < 0.88) return { stat: 'regen', val: AV.RW_REG[R] };
  if (R >= 1 && rand < 0.94) return { stat: 'critCh', val: 1 };
  return { stat: 'hp', val: AV.RW_HP[R] * 3 };
};

AV.SPAWN_CAMP = { x: 820, y: 2500 };
// The knight's panoply, broken up and scattered in eight self-built
// treasure chests around the spawn camp (moderate size, gold-lit so they
// read from afar). Walk up to a chest to claim the piece and its attribute.
AV.KNIGHT_CHESTS = [
  { id: 'helmet',    name: 'Plumed Helm', en: 'Plumed Helm',    x: 820,  y: 2175, attr: 'ARM', gain: 6 },
  { id: 'cuirass',   name: 'Steel Cuirass', en: 'Steel Cuirass',  x: 1085, y: 2275, attr: 'ARM', gain: 6 },
  { id: 'sword',     name: 'Knight Longsword', en: 'Knight Longsword', x: 1185, y: 2520, attr: 'STR', gain: 6 },
  { id: 'shield',    name: 'Kite Shield', en: 'Kite Shield',    x: 1060, y: 2765, attr: 'VIT', gain: 6 },
  { id: 'cape',      name: 'Wine Cape', en: 'Wine Cape',      x: 820,  y: 2865, attr: 'LUK', gain: 6 },
  { id: 'boots',     name: 'Iron Greaves', en: 'Iron Greaves',   x: 555,  y: 2765, attr: 'SPD', gain: 6 },
  { id: 'gauntlets', name: 'Steel Gauntlets', en: 'Steel Gauntlets', x: 475, y: 2500, attr: 'STR', gain: 6 },
  { id: 'pauldrons', name: 'Layered Pauldrons', en: 'Layered Pauldrons', x: 565, y: 2255, attr: 'MAG', gain: 6 },
];
AV.HEAL_SPRINGS = [
  { x: 765, y: 2405, r: 56, main: true, name: 'Camp Spring' },
  { x: 960,  y: 860,  r: 60, main: false, name: 'Pinewatch Spring' },
  { x: 4120, y: 760,  r: 60, main: false, name: 'Frost Spring' },
  { x: 2350, y: 1470, r: 60, main: false, name: 'Crossroads Spring' },
];
AV.inHealSpring = (x, y) => {
  for (const s of AV.HEAL_SPRINGS) if (Math.hypot(x - s.x, y - s.y) < s.r) return s;
  return null;
};

AV.SLOT_UNLOCK_KILLS = [0, 8, 25, 60];
AV.SLOT_GIFT_WEAPONS = ['plain-axe', 'iron-sword', 'war-hammer', 'knight-axe'];
