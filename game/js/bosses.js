// ABSORB VALE — bosses.js
// Five regions, fifteen named bosses: every biome is ruled by an ELITE, a
// BOSS and a LORD. Killing one pays a permanent reward that really changes
// the numbers — a skill, a weapon or a piece of gear (plus a fat attribute
// absorb). Rewards are claimed once; bosses respawn later for attribute
// farming, so the vale never runs dry.
'use strict';

// LINEAR DIFFICULTY LADDER (see BALANCE.md for the full table):
//   D = regionIndex*3 + tierIndex        (0..14, meadow elite -> ember lord)
//   recommended power  P = 55 + 14*D     (55 -> 251; gates sit below elite)
//   boss HP            = (300 + 95*D + 80*tier) x tierMult
//                        tierMult elite 3.6 / boss 5.6 / lord 7.6
//   boss bite damage   = round(8 + 1.6*D)  (longer fight, softer bite)
//   attribute gain     = 11 + 2*D + 5*tier
//   respawn            = elite/boss NEVER (one-time) · lord 420s (repeatable)
// Fight-length targets at recommended power, real play (dodging charges,
// ~55% swing uptime, hook bites mixed in): elite ~30s, boss ~55s,
// lord ~90s. At 75%/50%/25% HP a ruler staggers for 2.2s and takes
// +25% damage — long fights have phases, not just a longer bar.
//
// tier: elite (small boss) -> gear · boss (big boss) -> weapon · lord -> skill
AV.BOSS_TIERS = {
  elite: { label: 'ELITE', icon: '◆', scale: 1.45, color: '#7be495' },
  boss:  { label: 'BOSS',  icon: '★', scale: 1.85, color: '#ffd166' },
  lord:  { label: 'LORD',  icon: '♛', scale: 2.35, color: '#ff5d8f' },
};

AV.BOSSES = [
  // ---- Verdant Meadow (heartland, no gate) ----
  { id: 'meadow-elite', biome: 'meadow', tier: 'elite', kind: 'boar', name: 'Brambleback',
    x: 1420, y: 2260, attr: 'VIT', speed: 105, r: 34,
    reward: { type: 'gear', id: 'bramble-vest', name: 'Bramble Vest', icon: '⛨',
      desc: 'bites hurt 4 less, +10 ARM', attrBonus: { ARM: 10 } } },
  { id: 'meadow-boss', biome: 'meadow', tier: 'boss', kind: 'boar', name: 'Old Tusk King',
    x: 2620, y: 1980, attr: 'STR', speed: 112, r: 40,
    reward: { type: 'weapon', id: 'bramble-axe', name: 'Bramble Axe', icon: '⚔',
      desc: '⬜ white weapon, meadow-attuned' } },
  { id: 'meadow-lord', biome: 'meadow', tier: 'lord', kind: 'boar', name: 'VERDANT LORD',
    x: 3050, y: 2320, attr: 'VIT', speed: 118, r: 48,
    reward: { type: 'skill', id: 'verdant-nova', name: 'Verdant Nova', icon: '✿',
      desc: 'every 5th swing blasts everything around you' } },
  // ---- Pinewood (gate 80) ----
  { id: 'pine-elite', biome: 'pine', tier: 'elite', kind: 'wolf', name: 'Resin Fang',
    x: 620, y: 1080, attr: 'SPD', speed: 168, r: 32,
    reward: { type: 'gear', id: 'resin-boots', name: 'Resin Boots', icon: '➤',
      desc: '+12 SPD, run 8% faster', attrBonus: { SPD: 12 } } },
  { id: 'pine-boss', biome: 'pine', tier: 'boss', kind: 'wolf', name: 'Packmother',
    x: 1520, y: 420, attr: 'SPD', speed: 178, r: 38,
    reward: { type: 'weapon', id: 'fang-hook', name: 'Wolf Fang Hook', icon: '⚓',
      desc: '🟦 blue · hook +30%, devour +35%' } },
  { id: 'pine-lord', biome: 'pine', tier: 'lord', kind: 'wolf', name: 'PINEWOOD LORD',
    x: 420, y: 380, attr: 'LUK', speed: 190, r: 46,
    reward: { type: 'skill', id: 'phantom-step', name: 'Phantom Step', icon: '◐',
      desc: 'hook recharges 45% faster, +10% move speed' } },
  // ---- Sunken Marsh (gate 115) ----
  { id: 'marsh-elite', biome: 'marsh', tier: 'elite', kind: 'marshbeast', name: 'Lantern Lurker',
    x: 560, y: 2920, attr: 'MAG', speed: 128, r: 36,
    reward: { type: 'gear', id: 'lantern-charm', name: 'Lantern Charm', icon: '☘',
      desc: '+15 LUK, +8% crit', attrBonus: { LUK: 15 } } },
  { id: 'marsh-boss', biome: 'marsh', tier: 'boss', kind: 'marshbeast', name: 'Bell Drowner',
    x: 1280, y: 3560, attr: 'MAG', speed: 134, r: 42,
    reward: { type: 'weapon', id: 'venom-reaver', name: 'Venom Reaver', icon: '☠',
      desc: '🟦 blue · poison 3s' } },
  { id: 'marsh-lord', biome: 'marsh', tier: 'lord', kind: 'marshbeast', name: 'MARSH LORD',
    x: 360, y: 3520, attr: 'VIT', speed: 140, r: 50,
    reward: { type: 'skill', id: 'marsh-leech', name: 'Marsh Leech', icon: '♥',
      desc: 'chopping and devouring steal health' } },
  // ---- Frostmere (gate 155) ----
  { id: 'frost-elite', biome: 'frost', tier: 'elite', kind: 'frostwolf', name: 'Rime Runner',
    x: 3520, y: 520, attr: 'ARM', speed: 176, r: 34,
    reward: { type: 'gear', id: 'frostweave-cloak', name: 'Frostweave Cloak', icon: '❄',
      desc: '+20 VIT, +60 max HP', attrBonus: { VIT: 20 } } },
  { id: 'frost-boss', biome: 'frost', tier: 'boss', kind: 'frostwolf', name: 'Glacier Alpha',
    x: 4780, y: 880, attr: 'ARM', speed: 184, r: 40,
    reward: { type: 'weapon', id: 'glacier-edge', name: 'Glacier Edge', icon: '❄',
      desc: '🟪 purple · +12% crit, slow' } },
  { id: 'frost-lord', biome: 'frost', tier: 'lord', kind: 'frostwolf', name: 'FROSTMERE LORD',
    x: 4920, y: 340, attr: 'MAG', speed: 192, r: 48,
    reward: { type: 'skill', id: 'frost-armor', name: 'Frost Armor', icon: '✦',
      desc: 'biters are frozen slow, HP regenerates' } },
  // ---- Ember Badlands (gate 205) ----
  { id: 'ember-elite', biome: 'ember', tier: 'elite', kind: 'imp', name: 'Cinder Imp',
    x: 3920, y: 2560, attr: 'MAG', speed: 150, r: 32,
    reward: { type: 'gear', id: 'ember-scale', name: 'Ember Scale Mail', icon: '♨',
      desc: '+15 ARM, thorns +10', attrBonus: { ARM: 15 } } },
  { id: 'ember-boss', biome: 'ember', tier: 'boss', kind: 'imp', name: 'Forge Tyrant',
    x: 4720, y: 2380, attr: 'STR', speed: 158, r: 40,
    reward: { type: 'weapon', id: 'magma-cleaver', name: 'Magma Cleaver', icon: '♨',
      desc: '🟨 gold · burning hits' } },
  { id: 'ember-lord', biome: 'ember', tier: 'lord', kind: 'imp', name: 'EMBER LORD',
    x: 4920, y: 3520, attr: 'STR', speed: 166, r: 50,
    reward: { type: 'skill', id: 'ember-meteor', name: 'Ember Meteor', icon: '☄',
      desc: 'crits explode in a fire blast' } },
];
// Fill the linear ladder numbers into every boss entry.
AV.REGION_ORDER = { meadow: 0, pine: 1, marsh: 2, frost: 3, ember: 4 };
AV.TIER_ORDER = { elite: 0, boss: 1, lord: 2 };
AV.BOSSES.forEach(b => {
  const D = AV.REGION_ORDER[b.biome] * 3 + AV.TIER_ORDER[b.tier];
  b.difficulty = D;
  b.recommendedPower = 55 + 14 * D;
  b.targetSec = { elite: 30, boss: 55, lord: 90 }[b.tier];
  b.hp = Math.round((300 + 95 * D + 80 * AV.TIER_ORDER[b.tier])
    * { elite: 3.6, boss: 5.6, lord: 7.6 }[b.tier]);
  b.dmg = Math.round(8 + 1.6 * D);
  b.gain = 11 + 2 * D + 5 * AV.TIER_ORDER[b.tier];
  b.oneTime = b.tier !== 'lord'; // elites+bosses live once; lords are farmable
  b.respawn = b.oneTime ? Infinity : 420;
});
AV.bossById = id => AV.BOSSES.find(b => b.id === id);
AV.bossesIn = biomeId => AV.BOSSES.filter(b => b.biome === biomeId);

// Region colours for borders, arenas and map plates.
AV.REGION_COLORS = {
  meadow: '#8fe388', pine: '#3f9d63', marsh: '#4fd8c9', frost: '#aee6ff', ember: '#ff8a4a',
};

// Reward state lives on the player: claimed reward ids + the equipped weapon
// (latest boss weapon wins the axe slot; gear and skills always stack).
AV.hasReward = (p, id) => !!(p.rewards && p.rewards.has(id));
AV.claimedBosses = p => AV.BOSSES.filter(b => AV.hasReward(p, b.reward.id)).length;

// Hook reach: MAG stretches it, the Wolf Fang Hook stretches it further.
// The aim circle in the world is exactly this radius.
AV.hookRange = (p, g) =>
  (430 + p.attrs.MAG * 3.2) * (p.weapon === 'nightfang-hook' ? 1.45
    : p.weapon === 'fang-hook' || AV.hasReward(p, 'fang-hook') ? 1.3 : 1);

// ---- Region weapon attunement ----
// Every boss weapon is attuned to its home region (+35% damage there) and
// counters one other region (+50%: magma melts frost, glacier quenches
// ember, bramble drains marsh, venom wilts meadow, fang runs down pine's
// prey in the meadow). Anywhere else it is weakened (-20%) — carrying last
// region's weapon into the next region is a real choice, and the plain axe
// (Tab to cycle, including no weapon) is always neutral.
AV.WEAPON_REGIONS = {
  'bramble-axe':   { home: 'meadow', counter: 'marsh' },
  'fang-hook':     { home: 'pine',   counter: 'meadow' },
  'venom-reaver':  { home: 'marsh',  counter: 'meadow' },
  'glacier-edge':  { home: 'frost',  counter: 'ember' },
  'magma-cleaver': { home: 'ember',  counter: 'frost' },
};
AV.weaponMult = (p, biomeId) => {
  if (!p.weapon) return 1;
  const w = AV.WEAPON_REGIONS[p.weapon];
  if (!w) return 1;
  if (biomeId === w.counter) return 1.50;
  if (biomeId === w.home) return 1.35;
  return 0.80;
};
AV.weaponState = (p, biomeId) => {
  const q = AV.qualityOf(p.weapon);
  if (!p.weapon) return { label: '⬜ neutral', mult: 1, color: q.color, quality: q };
  const m = AV.weaponMult(p, biomeId);
  if (m >= 1.5) return { label: '🎯 +50%', mult: m, color: '#ffd166', quality: q };
  if (m > 1) return { label: '🏠 +35%', mult: m, color: '#7be495', quality: q };
  return { label: '⬇ -20%', mult: m, color: '#ff8a7a', quality: q };
};
// Best owned weapon for a region (for auto-equip on region entry).
AV.bestWeaponFor = (p, biomeId) => {
  // Score = quality tier x region attunement: a gold weapon weakened
  // (-20%) still beats a white weapon at home (+35%).
  let best = null, bestScore = 1;
  for (const id of Object.keys(AV.WEAPON_REGIONS)) {
    if (!AV.hasWeapon(p, id)) continue;
    // Quality x attunement x region type preference x growth slope so far.
    const score = AV.qualityMult(id) * AV.weaponMult({ weapon: id }, biomeId)
      * AV.typePrefMult({ weapon: id }, biomeId)
      * (1 + AV.weaponGrowth(p, id) / 60);
    if (score > bestScore) { bestScore = score; best = id; }
  }
  return best;
};

// ---- Respawn charge timers ----
// Everything regrows on a charge timer after it is chopped/devoured:
// common harvestables 45s, blue rarities 75s, purple/gold rarities 120s
// (clover 180s), beasts 60s + 15s per region rung, lords 420s. A ghost
// sprout, a charge bar and a countdown show where it will return, so
// waiting is a choice, not a mystery. startRespawn stamps the total so
// the charge bar/ring can show real progress.
AV.respawnFor = e => {
  if (e.boss) { const b = AV.bossById(e.bossId); return b ? b.respawn : Infinity; }
  const region = AV.REGION_ORDER[AV.biomeAt(e.homeX, e.homeY).id] || 0;
  if (e.beast) return 60 + region * 15;
  if (e.kind === 'clover') return 180;
  const rarity = AV.rarityOf(e);
  if (rarity === 'purple' || rarity === 'gold') return 120;
  if (rarity === 'blue') return 75;
  return 45;
};
AV.startRespawn = e => {
  e.respawnT = AV.respawnFor(e);
  e.respawnTotal = e.respawnT;
  e.staggerT = 0; e.phaseStage = 0;
  return e.respawnT;
};
AV.respawnProgress = e => {
  const total = e.respawnTotal || AV.respawnFor(e);
  if (!isFinite(total) || total <= 0) return 0;
  return Math.max(0, Math.min(1, 1 - (e.respawnT || 0) / total));
};

// ---- Weapon / skill / gear levels ----
// Farming grows your gear, not just your attributes. Every absorb feeds:
//   equipped weapon XP  (x2 in its home/counter region)
//   owned skill XP      (full in the skill's home region, quarter elsewhere;
//                        refighting that region's lord pays a fat shard)
//   owned gear XP       (full when the material matches, quarter otherwise)
// Levels are capped: weapons Lv10 (flat growth slope per level by
// quality — white 0.3 / blue 1.05 / purple 3.6 / gold 12, see growth.js),
// skills Lv5 (effect scales per skill, see systems.js), gear Lv5
// (+2 to its attribute per level beyond the first).
AV.WEAPON_MAX_LV = 10; AV.SKILL_MAX_LV = 5; AV.GEAR_MAX_LV = 5;
AV.levelOf = (table, id) => (table && table[id] ? (table[id].lv || table[id]) : 1);
AV.weaponLevel = (p, id) => AV.levelOf(p.weaponLv, id || p.weapon);
AV.skillLevel = (p, id) => AV.levelOf(p.skillLv, id);
AV.gearLevel = (p, id) => AV.levelOf(p.gearLv, id);
AV.xpNeed = (kind, lv) => lv * (kind === 'weapon' ? 40 : 60);
// Returns list of level-ups [{kind,id,lv}] for announcements.
AV.grantFarmXp = (p, e) => {
  const ups = [];
  const region = AV.biomeAt(e.homeX, e.homeY).id;
  const grant = (table, kind, id, xp, maxLv) => {
    if (!id || xp <= 0) return;
    table[id] = table[id] || { lv: 1, xp: 0 };
    const rec = table[id];
    if (rec.lv >= maxLv) return;
    rec.xp += xp;
    while (rec.lv < maxLv && rec.xp >= AV.xpNeed(kind, rec.lv)) {
      rec.xp -= AV.xpNeed(kind, rec.lv); rec.lv++;
      ups.push({ kind, id, lv: rec.lv });
    }
  };
  p.weaponLv = p.weaponLv || {}; p.skillLv = p.skillLv || {}; p.gearLv = p.gearLv || {};
  if (p.weapon) {
    const w = AV.WEAPON_REGIONS[p.weapon];
    const match = w && (region === w.home || region === w.counter);
    grant(p.weaponLv, 'weapon', p.weapon, e.gain * 2 * (match ? 2 : 1), AV.WEAPON_MAX_LV);
  }
  for (const b of AV.BOSSES) {
    if (!AV.hasReward(p, b.reward.id)) continue;
    if (b.reward.type === 'skill') {
      const lordShard = e.boss && e.bossId === b.id ? 120 : 0;
      grant(p.skillLv, 'skill', b.reward.id,
        lordShard + e.gain * (region === b.biome ? 1 : 0.25), AV.SKILL_MAX_LV);
    } else if (b.reward.type === 'gear') {
      const meta = AV.KIND_META[e.kind];
      const gearMaterial = { 'bramble-vest': 'hide', 'resin-boots': 'resin',
        'lantern-charm': 'spore', 'frostweave-cloak': 'ice', 'ember-scale': 'ember' }[b.reward.id];
      grant(p.gearLv, 'gear', b.reward.id,
        e.gain * (meta && meta.material === gearMaterial ? 1 : 0.25), AV.GEAR_MAX_LV);
    }
  }
  return ups;
};
