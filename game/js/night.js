
// ABSORB VALE — night.js
// Day/night rules + weapon quality tiers (white/blue/purple/gold).
//
// The clock: one full day is 240 seconds. dayT 0.25 = 06:00 dawn,
// 0.5 = noon, 0.75 = 18:00 dusk, 0 = midnight. Daytime beasts behave
// exactly as before; at night (18:43-05:17) every region changes:
//   meadow Meadow FRENZY  — beasts frenzy: +60% bite, +25% speed, aggro and
//                          roaming leash roughly double, +50% absorb gain
//   pine   Pinewood NIGHT HUNT — wolves +35% speed, +45% aggro, +50% gain
//   marsh  Marsh GLOWTIDE — beasts sluggish (-20% speed), glow harvest
//                          (shroom/crystal/herb) pays double
//   frost  Frostmere AURORA   — beasts +35% bite, crystal/ice pays double
//   ember  Ember EMBER SURGE — imps +45% bite, ore/ember-tree pays x1.75
// Each nightfall every region whose night weapon is still unclaimed rolls
// its chance (30-50%); one success spawns a Night Warden side quest —
// kill it before dawn to take its stronger weapon. Dawn despawns it.
//
// Weapon quality WHITE/BLUE/PURPLE/GOLD is real damage: white x1.00, blue x1.12,
// purple x1.28, gold x1.50, multiplied with region attunement, weapon
// type (🔨SMASH/🪓CUT/🎯PIERCE) and the rarity growth slope per level
// (▲0.3/1.05/3.6/12 flat damage, growth.js). Boss weapons climb the
// tiers by region; night weapons sit one tier above their boss weapon.
'use strict';

AV.DAY_LENGTH = 240;
AV.isNight = dayT => dayT >= 0.78 || dayT < 0.22;
AV.clockText = dayT => {
  const mins = Math.floor(dayT * 24 * 60) % (24 * 60);
  return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
};
AV.phaseOf = dayT => AV.isNight(dayT) ? { id: 'night', icon: '☾', label: 'Night' }
  : dayT < 0.32 ? { id: 'dawn', icon: '☀', label: 'Dawn' }
  : dayT > 0.68 ? { id: 'dusk', icon: '☀', label: 'Dusk' }
  : { id: 'day', icon: '☀', label: 'Day' };
// Seconds until the next phase flip (dawn 0.22 / nightfall 0.78).
AV.phaseLeft = dayT => {
  const edge = AV.isNight(dayT) ? (dayT < 0.22 ? 0.22 - dayT : 1.22 - dayT) : 0.78 - dayT;
  return Math.max(0, Math.round(edge * AV.DAY_LENGTH));
};

AV.NIGHT_RULES = {
  meadow: { icon: '🔥', name: 'FRENZY',        dmg: 1.60, speed: 1.25, aggro: 1.70, leash: 2.00, beastGain: 1.5 },
  pine:   { icon: '🌙', name: 'NIGHT HUNT',    dmg: 1.15, speed: 1.35, aggro: 1.45, leash: 1.50, beastGain: 1.5 },
  marsh:  { icon: '✨', name: 'GLOWTIDE',      dmg: 0.90, speed: 0.80, aggro: 0.90, leash: 1.00, beastGain: 1.25,
            harvestKinds: ['shroom', 'crystal', 'herb'], harvestGain: 2 },
  frost:  { icon: '🌌', name: 'AURORA FROST',  dmg: 1.35, speed: 1.10, aggro: 1.30, leash: 1.30, beastGain: 1.5,
            harvestKinds: ['crystal', 'iceshard'], harvestGain: 2 },
  ember:  { icon: '🌋', name: 'EMBER SURGE',   dmg: 1.45, speed: 1.15, aggro: 1.35, leash: 1.40, beastGain: 1.5,
            harvestKinds: ['ore', 'deadtree'], harvestGain: 1.75 },
};
AV.nightRule = (g, biomeId) => (g && AV.isNight(g.dayT)) ? AV.NIGHT_RULES[biomeId] : null;
AV.nightGainMult = (g, e) => {
  const rule = AV.nightRule(g, AV.biomeAt(e.homeX, e.homeY).id);
  if (!rule) return 1;
  if (e.beast) return rule.beastGain || 1;
  if (rule.harvestKinds && rule.harvestKinds.includes(e.kind)) return rule.harvestGain || 1;
  return 1;
};

// ---- Weapon quality tiers WHITE / BLUE / PURPLE / GOLD ----
AV.QUALITY = {
  white:  { icon: '⬜', label: 'WHITE',  color: '#f2f2f2', mult: 1.00 },
  blue:   { icon: '🟦', label: 'BLUE',   color: '#5aa9ff', mult: 1.12 },
  purple: { icon: '🟪', label: 'PURPLE', color: '#c792ff', mult: 1.28 },
  gold:   { icon: '🟨', label: 'GOLD',   color: '#ffd166', mult: 1.50 },
};
// Every weapon in the vale: plain axe, 5 boss weapons, 5 night weapons.
AV.WEAPONS = {
  'plain-axe':     { name: 'Plain Axe',      icon: '🪓', quality: 'white', type: 'cut',  home: null,     counter: null,     desc: 'neutral everywhere' },
  'bramble-axe':   { name: 'Bramble Axe',    icon: '⚔',  quality: 'white', type: 'cut',  home: 'meadow', counter: 'marsh',  desc: 'meadow-attuned' },
  'fang-hook':     { name: 'Wolf Fang Hook', icon: '⚓',  quality: 'blue', type: 'pierce',   home: 'pine',   counter: 'meadow', desc: 'hook +30% range, devour +35%' },
  'venom-reaver':  { name: 'Venom Reaver',   icon: '☠',  quality: 'blue', type: 'pierce',   home: 'marsh',  counter: 'meadow', desc: 'poison 3s' },
  'glacier-edge':  { name: 'Glacier Edge',   icon: '❄',  quality: 'purple', type: 'cut', home: 'frost',  counter: 'ember',  desc: '+12% crit, hits slow' },
  'magma-cleaver': { name: 'Magma Cleaver',  icon: '♨',  quality: 'gold', type: 'smash',   home: 'ember',  counter: 'frost',  desc: 'hits set beasts burning' },
  'starfall-axe':  { name: 'Starfall Axe',   icon: '🌠', quality: 'blue', type: 'smash',   home: 'meadow', counter: 'pine',   desc: '+8% crit' },
  'nightfang-hook':{ name: 'Nightfang Hook', icon: '🌙', quality: 'purple', type: 'pierce', home: 'pine',   counter: 'marsh',  desc: 'hook +45% range, devour +50%' },
  'moonbell-reaver':{ name: 'Moonbell Reaver',icon: '🔔',quality: 'purple', type: 'cut', home: 'marsh',  counter: 'frost',  desc: 'moon-poison + lifesteal' },
  'aurora-edge':   { name: 'Aurora Edge',    icon: '🌌', quality: 'gold', type: 'pierce',   home: 'frost',  counter: 'ember',  desc: '+16% crit, deep freeze slow' },
  'eclipse-cleaver':{ name: 'Eclipse Cleaver',icon: '🌑', quality: 'gold', type: 'smash',   home: 'ember',  counter: 'frost',  desc: 'eclipse burn, crits blast' },
};
AV.weaponDef = id => AV.WEAPONS[id || 'plain-axe'];
AV.WEAPONS['iron-sword'] = { id:'iron-sword', name:'Iron Sword', icon:'⚔', quality:'white', type:'pierce', home:null, counter:null, desc:'Balanced piercing blade' };
AV.WEAPONS['war-hammer'] = { id:'war-hammer', name:'War Hammer', icon:'🔨', quality:'white', type:'smash', home:null, counter:null, desc:'Heavy blunt crusher' };
AV.WEAPONS['knight-axe'] = { id:'knight-axe', name:'Knight Axe', icon:'🪓', quality:'blue', type:'cut', home:null, counter:null, desc:'Forged knightly cleaver' };
AV.weaponBase = wid => {
  const wd = AV.weaponDef(wid);
  if (wid === 'plain-axe' || wid === 'none' || !wid) return { base: 16, cd: 0.95 };
  if (wid === 'iron-sword') return { base: 14, cd: 0.85 };
  if (wid === 'war-hammer') return { base: 24, cd: 1.30 };
  if (wid === 'knight-axe') return { base: 28, cd: 0.92 };
  const q = wd.quality || 'white';
  const qm = q === 'blue' ? 1.18 : q === 'purple' ? 1.36 : q === 'gold' ? 1.6 : 1.0;
  const baseByType = wd.type === 'cut' ? 18 : wd.type === 'pierce' ? 15 : wd.type === 'smash' ? 26 : 15;
  const cdByType = wd.type === 'cut' ? 0.95 : wd.type === 'pierce' ? 0.85 : wd.type === 'smash' ? 1.25 : 0.95;
  return { base: Math.round(baseByType * qm), cd: cdByType };
};
AV.qualityOf = id => AV.QUALITY[AV.weaponDef(id).quality];
AV.qualityMult = id => AV.qualityOf(id).mult;
AV.hasWeapon = (p, id) => AV.hasReward(p, id) || !!(p.nightWeapons && p.nightWeapons.has(id));
AV.ownedWeapons = p => [null, ...Object.keys(AV.WEAPONS).filter(id => id !== 'plain-axe' && AV.hasWeapon(p, id))];
// Night weapons join the attunement table so region bonuses, auto-equip
// and farm XP all treat them like boss weapons.
for (const [id, w] of Object.entries(AV.WEAPONS))
  if (w.home) AV.WEAPON_REGIONS[id] = { home: w.home, counter: w.counter };

// ---- Night side quests: one warden, one stronger weapon, before dawn ----
AV.NIGHT_QUESTS = [
  { biome: 'meadow', chance: 0.30, kind: 'boar',       attr: 'STR', at: 'windmill',
    warden: 'Moonmane Boar',    weapon: 'starfall-axe' },
  { biome: 'pine',   chance: 0.40, kind: 'wolf',       attr: 'SPD', at: 'pinewatch',
    warden: 'Nightfang Alpha',  weapon: 'nightfang-hook' },
  { biome: 'marsh',  chance: 0.45, kind: 'marshbeast', attr: 'MAG', at: 'dock',
    warden: 'Moonbell Lurker',  weapon: 'moonbell-reaver' },
  { biome: 'frost',  chance: 0.40, kind: 'frostwolf',  attr: 'ARM', at: 'frostshrine',
    warden: 'Aurora Warden',    weapon: 'aurora-edge' },
  { biome: 'ember',  chance: 0.50, kind: 'imp',        attr: 'MAG', at: 'emberforge',
    warden: 'Eclipse Imp Lord', weapon: 'eclipse-cleaver' },
];
AV.nightQuestFor = biomeId => AV.NIGHT_QUESTS.find(q => q.biome === biomeId);
// Warden ladder by region rung R: HP (420+260R) x4.0 for a ~45s night
// fight, bite 12+3R, gain 20+6R. Staggers at 75/50/25% like a boss.
AV.wardenStats = biomeId => {
  const R = AV.REGION_ORDER[biomeId] || 0;
  return { hp: Math.round((240 + 120 * R) * 2.2), dmg: 5 + 2 * R, gain: 14 + 4 * R };
};

// Spawn (or force) tonight's side quest. Returns the quest or null.
AV.startNightQuest = (g, biomeId, force) => {
  const p = g.player;
  const candidates = AV.NIGHT_QUESTS.filter(q =>
    (!biomeId || q.biome === biomeId) &&
    !AV.hasWeapon(p, q.weapon) &&
    (force || AV.gateOpen(g, q.biome)) &&
    (force || Math.random() < q.chance));
  if (!candidates.length) return null;
  const q = candidates[(Math.random() * candidates.length) | 0];
  const e = g.world.entities.find(en => en.nightWarden && en.biome === q.biome);
  if (!e) return null;
  const lm = AV.landmarkById(q.at);
  e.x = lm.x + 260; e.y = lm.y + 180; e.homeX = e.x; e.homeY = e.y;
  e.hp = e.maxHp; e.alive = true; e.z = 0; e.dotT = 0; e.hooked = false;
  g.nightQuest = { biome: q.biome, weapon: q.weapon, entityId: e.id, warden: q.warden };
  return g.nightQuest;
};
AV.endNightQuest = (g, silent) => {
  if (!g.nightQuest) return;
  const e = g.world.entities.find(en => en.id === g.nightQuest.entityId);
  if (e && e.alive) { e.alive = false; e.respawnT = Infinity; e.hooked = false; }
  if (!silent) g.toast = { title: '☀ Dawn', sub: '☾ gone — try again tomorrow night', t: 0 };
  g.nightQuest = null;
};

