
// ABSORB VALE — growth.js
// Target-time planning, danger heat, weapon types and rarity growth slopes.
// The vale is paced like a short idle-RPG season: the first region is a
// few minutes, later regions stretch out, and every boss tier has a fight
// length it is tuned to (elite ~30s, boss ~55s, lord ~90s of real play).
'use strict';

// Region plan in ladder order. targetMin is the intended clear time for a
// first visit (farm + elite/boss/lord); cumulative is where a steady run
// should be. prefType is the weapon type the region rewards (+10%).
// fog/sun/hemi/near/far give each region its own air and light.
AV.REGION_PLAN = [
  { biome: 'meadow', targetMin: 3,  cumulativeMin: 3,  prefType: 'cut',
    fog: '#bfe3c8', sun: '#fff2d8', hemi: '#5a7d4a', near: 420, far: 1020 },
  { biome: 'pine',   targetMin: 5,  cumulativeMin: 8,  prefType: 'pierce',
    fog: '#9fc8a8', sun: '#e8f2c8', hemi: '#2c5233', near: 320, far: 860 },
  { biome: 'marsh',  targetMin: 7,  cumulativeMin: 15, prefType: 'pierce',
    fog: '#8fd8c9', sun: '#d8f2e2', hemi: '#2f4a3c', near: 260, far: 760 },
  { biome: 'frost',  targetMin: 10, cumulativeMin: 25, prefType: 'cut',
    fog: '#d8f2ff', sun: '#eaf6ff', hemi: '#8fb8c9', near: 340, far: 900 },
  { biome: 'ember',  targetMin: 14, cumulativeMin: 39, prefType: 'smash',
    fog: '#ffb37a', sun: '#ffd9a8', hemi: '#6e3d22', near: 300, far: 820 },
];
AV.regionPlan = biomeId => AV.REGION_PLAN.find(r => r.biome === biomeId) || AV.REGION_PLAN[0];
// Recommended power for entering a region's ladder (its elite).
AV.regionRecPower = biomeId => 55 + 42 * (AV.REGION_ORDER[biomeId] || 0);

// Danger heat: recommended power vs yours. Green you outgrow it, yellow is
// a fair fight, red will hurt, black is not for you yet.
AV.dangerFor = (recPower, playerPower) => {
  const ratio = recPower / Math.max(1, playerPower);
  if (ratio <= 0.85) return { id: 'safe',   icon: '🟢', label: 'SAFE', color: '#37c837', ratio };
  if (ratio <= 1.15) return { id: 'fair',   icon: '🟡', label: 'FAIR', color: '#ffd166', ratio };
  if (ratio <= 1.60) return { id: 'danger', icon: '🔴', label: 'DANGEROUS', color: '#ff5d5d', ratio };
  return { id: 'deadly', icon: '⚫', label: 'DEADLY', color: '#23272e', ratio };
};

// Three weapon types. Per-hit damage spreads smash > cut > pierce
// (1.30 : 1.00 : 0.78); swing speed compensates the other way, so DPS
// stays close (1.10 : 1.00 : 0.95) but the feel is different: smash
// chunks, pierce stitches. Matching a region's preferred type pays +10%.
AV.WEAPON_TYPES = {
  smash:  { icon: '🔨', label: 'SMASH', en: 'SMASH',  hit: 1.30, cd: 1.18, color: '#ffb37a' },
  cut:    { icon: '🪓', label: 'CUT', en: 'CUT',    hit: 1.00, cd: 1.00, color: '#ff7a59' },
  pierce: { icon: '🎯', label: 'PIERCE', en: 'PIERCE', hit: 0.78, cd: 0.82, color: '#5aa9ff' },
};
AV.weaponType = id => AV.WEAPON_TYPES[(AV.weaponDef(id) || {}).type || 'cut'];
AV.typePrefMult = (p, biomeId) =>
  (AV.weaponDef(p.weapon).type || 'cut') === AV.regionPlan(biomeId).prefType ? 1.10 : 1;

// Rarity growth slope: flat damage added per weapon level, by quality.
// White 0.3 / blue 1.05 / purple 3.6 / gold 12 is a 1 : 3.5 : 12 : 40
// slope ladder — a gold weapon does not just hit harder today, it pulls
// away every level. The base quality multiplier still applies on top.
AV.GROWTH_SLOPE = { white: 0.3, blue: 1.05, purple: 3.6, gold: 12 };
AV.growthSlope = id => AV.GROWTH_SLOPE[AV.weaponDef(id).quality] || 0.3;
AV.weaponGrowth = (p, id) =>
  (AV.weaponLevel(p, id || p.weapon) - 1) * AV.growthSlope(id || p.weapon);

// Entity rarity: colour, overhead ring and body scale. Rare harvestables
// and later-region beasts read bigger before you read their chip.
AV.RARITY = {
  common: { icon: '⬜', color: '#f2f2f2', scale: 1.00 },
  blue:   { icon: '🟦', color: '#5aa9ff', scale: 1.08 },
  purple: { icon: '🟪', color: '#c792ff', scale: 1.16 },
  gold:   { icon: '🟨', color: '#ffd166', scale: 1.26 },
};
AV.KIND_RARITY = {
  crystal: 'purple', clover: 'gold', ore: 'purple', iceshard: 'purple',
  herb: 'blue', shroom: 'blue', cactus: 'blue', deadtree: 'blue',
};
AV.rarityOf = e => {
  if (e.boss) return e.tier === 'lord' ? 'gold' : e.tier === 'boss' ? 'purple' : 'blue';
  if (e.nightWarden) return AV.weaponDef(e.weaponId).quality;
  if (e.beast) {
    const R = AV.REGION_ORDER[AV.biomeAt(e.homeX, e.homeY).id] || 0;
    return R >= 4 ? 'purple' : R >= 2 ? 'blue' : 'common';
  }
  return AV.KIND_RARITY[e.kind] || 'common';
};

