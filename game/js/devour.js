
// ABSORB VALE — devour.js
// The devour-growth layer: hook-and-devour, permanent uncapped attributes,
// specialisation multipliers, material upgrades, weakness counters, evolution
// forms (thornback spikes, then giant), power ratings and the four region
// power gates. Original mechanics, original names and art.
'use strict';

// Every kind drops a material and is weak to one attribute. If your dominant
// (highest) attribute matches a target's weakness, axe and hook-devour hits
// deal 1.6x and the chip over its head says WEAK.
AV.KIND_META = {
  oak:       { material: 'timber',  weak: 'MAG' },
  pine:      { material: 'resin',   weak: 'STR' },
  deadtree:  { material: 'ember',   weak: 'VIT' },
  herb:      { material: 'herb',    weak: 'SPD' },
  cactus:    { material: 'herb',    weak: 'ARM' },
  boar:      { material: 'hide',    weak: 'STR' },
  wolf:      { material: 'fang',    weak: 'ARM' },
  frostwolf: { material: 'fang',    weak: 'MAG' },
  marshbeast:{ material: 'hide',    weak: 'LUK' },
  stone:     { material: 'stone',   weak: 'STR' },
  ore:       { material: 'ore',     weak: 'VIT' },
  iceshard:  { material: 'ice',     weak: 'STR' },
  crystal:   { material: 'crystal', weak: 'LUK' },
  shroom:    { material: 'spore',   weak: 'SPD' },
  imp:       { material: 'ember',   weak: 'ARM' },
  clover:    { material: 'clover',  weak: 'MAG' },
};

// Twelve material upgrades: collect 6 of a material to unlock its perk
// forever. Each perk changes a real number in systems.js.
AV.MATERIAL_UPGRADES = [
  { id: 'timber',  name: 'Barkskin',     need: 6, desc: 'regenerate HP' },
  { id: 'resin',   name: 'Resin Edge',   need: 6, desc: '+8% crit' },
  { id: 'herb',    name: 'Heartbloom',   need: 6, desc: 'VIT heals double' },
  { id: 'hide',    name: 'Thick Hide',   need: 6, desc: 'bites hurt less' },
  { id: 'fang',    name: 'Fang Axe',     need: 6, desc: '+15% damage' },
  { id: 'stone',   name: 'Stoneback',    need: 6, desc: 'extra armor' },
  { id: 'ore',     name: 'Ember Thorns', need: 6, desc: 'biters take damage' },
  { id: 'ice',     name: 'Frost Aura',   need: 6, desc: 'nearby beasts slow' },
  { id: 'crystal', name: 'Crystal Reach',need: 6, desc: '+35 reach' },
  { id: 'spore',   name: 'Spore Mind',   need: 6, desc: '+50% XP' },
  { id: 'clover',  name: 'Golden Touch', need: 6, desc: '+10% crit' },
  { id: 'ember',   name: 'Ember Swing',  need: 6, desc: 'swing 25% faster' },
];

// Four region power gates. Total absorbed power (sum of the six attributes,
// permanent and uncapped) opens each biome forever. Walking into a locked
// biome bounces you back with a NOT ENOUGH POWER warning.
AV.POWER_GATES = [
  { biome: 'pine',  name: 'Pinewood Gate',  need: 80,  x: 880,  y: 1500 },
  { biome: 'marsh', name: 'Marsh Gate',     need: 115, x: 1690, y: 2450 },
  { biome: 'frost', name: 'Frostmere Gate', need: 155, x: 3060, y: 1050 },
  { biome: 'ember', name: 'Ember Gate',     need: 205, x: 4100, y: 2050 },
];
AV.gateFor = biomeId => AV.POWER_GATES.find(gt => gt.biome === biomeId);

// Power is simply everything you have ever absorbed. No cap, no decay:
// respawning harvestables mean the vale can feed you forever.
AV.totalPower = p => AV.ATTRS.reduce((s, a) => s + p.attrs[a.id], 0);

// Specialisation: the more of one attribute you absorb, the more each new
// point of it pays — x1.00 up to x3.00 in +0.25 steps per 25 points.
AV.specMult = (p, attr) =>
  1 + Math.min(2, Math.floor(Math.max(0, p.attrs[attr] - 10) / 25) * 0.25);
AV.gainFor = (p, e, g) => Math.max(1, Math.round(e.gain * AV.specMult(p, e.attr) * AV.nightGainMult(g, e)));

AV.dominantAttr = p =>
  AV.ATTRS.reduce((best, a) => (p.attrs[a.id] > p.attrs[best] ? a.id : best), 'STR');
AV.isWeakToPlayer = (p, e) => {
  const meta = AV.KIND_META[e.kind];
  return !!meta && meta.weak === AV.dominantAttr(p);
};

// A target's power rating, shown on its chip. The hook can only drag prey
// whose power is within reach of yours; stronger prey snaps the chain.
AV.entityPower = e => Math.round(e.maxHp * 0.9 + e.gain * 9);
AV.hookCanDrag = (p, e) => AV.entityPower(e) <= AV.totalPower(p) * 1.15 + 20;

// Evolution forms by total power, on a target-time curve: thresholds
// 95 / 160 / 260 — gaps of 35, 65, 100 from the 60 start, so the first
// evolution lands in the first minutes and later ones stretch out.
// Form changes real numbers: reach, damage, thorn reflect, hero scale.
AV.FORMS = [
  { id: 'sprout', name: 'VALE SPROUT',     need: 0,   scale: 1.00, dmgMult: 1.00, reachBonus: 0,  thorns: 0 },
  { id: 'thorn',  name: 'THORNBACK',       need: 95,  scale: 1.15, dmgMult: 1.15, reachBonus: 12, thorns: 6 },
  { id: 'giant',  name: 'GIANT THORNBACK', need: 160, scale: 1.35, dmgMult: 1.35, reachBonus: 26, thorns: 12 },
  { id: 'elder',  name: 'ELDER THORNBACK', need: 260, scale: 1.55, dmgMult: 1.60, reachBonus: 42, thorns: 20 },
];
AV.formFor = p => {
  const power = AV.totalPower(p);
  let form = AV.FORMS[0];
  for (const f of AV.FORMS) if (power >= f.need) form = f;
  return form;
};
// Progress to the next form, for the HUD evolution bar.
AV.evolutionProgress = p => {
  const power = AV.totalPower(p), form = AV.formFor(p);
  const next = AV.FORMS[AV.FORMS.indexOf(form) + 1] || null;
  if (!next) return { form, next: null, power, frac: 1, left: 0 };
  return { form, next, power, left: next.need - power,
    frac: Math.max(0, Math.min(1, (power - form.need) / (next.need - form.need))) };
};

AV.hasUpgrade = (g, id) => !!(g.player.upgrades && g.player.upgrades.has(id));

// Gate state: a biome is open once your power has ever reached its need.
AV.gateOpen = (g, biomeId) => {
  const gate = AV.gateFor(biomeId);
  if (!gate) return true;
  return g.unlockedGates.has(biomeId) || AV.totalPower(g.player) >= gate.need;
};
AV.refreshGates = (g, audio, floater) => {
  for (const gate of AV.POWER_GATES) {
    if (!g.unlockedGates.has(gate.biome) && AV.totalPower(g.player) >= gate.need) {
      g.unlockedGates.add(gate.biome);
      if (g.stats.chopped > 0) {
        g.toast = { title: `⛩ ${gate.name} OPEN`, sub: `⚡${AV.totalPower(g.player)}/${gate.need} · go!`, t: 0 };
        if (audio && audio.gate) audio.gate();
        if (floater) floater(g, g.player.x, g.player.y - 150, '🔓 OPEN!', '#7be495', true);
      }
    }
  }
};

