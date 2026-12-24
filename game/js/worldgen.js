// ABSORB VALE — worldgen.js
// Deterministic world building: seeded scatter of the 379 harvestables and
// beasts from the SPAWNS table, marsh/frost ponds, ground speckle, and the
// distance helpers (roads, water) that movement and navigation share.
'use strict';

AV.makeRng = seed => {
  let s = (seed >>> 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
};

AV.distToSeg = (px, py, ax, ay, bx, by) => {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  const ex = ax + dx * t - px, ey = ay + dy * t - py;
  return Math.hypot(ex, ey);
};

// Distance to the nearest road centreline — drives the on-road speed bonus,
// spawn clearance and the "follow the route" feel.
AV.roadDist = (x, y) => {
  let best = 1e9;
  for (const road of AV.ROADS)
    for (let i = 0; i + 1 < road.length; i++)
      best = Math.min(best, AV.distToSeg(x, y, road[i][0], road[i][1], road[i + 1][0], road[i + 1][1]));
  return best;
};

AV.buildWorld = seed => {
  const rng = AV.makeRng(seed);
  const entities = [];
  let id = 0;
  const clearOf = (x, y) =>
    AV.roadDist(x, y) > 95 &&
    AV.LANDMARKS.every(l => Math.hypot(l.x - x, l.y - y) > 210) &&
    x > 90 && y > 90 && x < AV.WORLD.w - 90 && y < AV.WORLD.h - 90;

  for (const [biomeId, kind, count] of AV.SPAWNS) {
    const biome = AV.BIOMES.find(b => b.id === biomeId);
    const def = AV.KINDS[kind];
    let placed = 0, guard = 0;
    while (placed < count && guard++ < count * 60) {
      // Meadow is the fallback biome, so sample the whole map and keep only
      // points that actually resolve to the meadow.
      const x = biome.x0 + rng() * (biome.x1 - biome.x0);
      const y = biome.y0 + rng() * (biome.y1 - biome.y0);
      if (AV.biomeAt(x, y).id !== biomeId) continue;
      if (!clearOf(x, y)) continue;
      if (def.beast && Math.hypot(x-910, y-2130) < 560) continue; // 出生安全区
      if (entities.some(e => Math.hypot(e.x - x, e.y - y) < 78)) continue;
      // Linear region scaling: rung R multiplies small-target HP/damage so
      // kill speed stays flat as player power climbs the same ladder.
      const R = AV.REGION_ORDER[biomeId] || 0;
      const hpScale = def.beast ? 1 + R * 0.35 : 1 + R * 0.20;
      entities.push({
        id: id++, kind, label: def.label, attr: def.attr, gain: def.gain + (def.beast ? R : 0),
        x, y, homeX: x, homeY: y, r: def.r,
        hp: Math.round(def.hp * hpScale), maxHp: Math.round(def.hp * hpScale),
        beast: !!def.beast, dmg: Math.round((def.dmg || 0) * (1 + R * 0.25)), speed: def.speed || 0,
        alive: true, seed: rng() * 1000, vx: 0, vy: 0, wanderT: rng() * 3,
        biteCd: 0, flash: 0, respawnT: 0, staggerT: 0, phaseStage: 0,
      });
      // Rarity body scale: later-region beasts and rare harvestables
      // stand bigger (ring colour is drawn from the same rarity).
      const ent = entities[entities.length - 1];
      ent.rarity = AV.rarityOf(ent);
      ent.scaleMult = AV.RARITY[ent.rarity].scale;
      placed++;
    }
  }

  // Fifteen named bosses: an elite, a boss and a lord ruling each region,
  // standing in their own arenas (render.js draws the ring + torches).
  for (const b of AV.BOSSES) {
    entities.push({
      id: id++, kind: b.kind, label: b.name, attr: b.attr, gain: b.gain,
      x: b.x, y: b.y, homeX: b.x, homeY: b.y, r: b.r, hp: b.hp, maxHp: b.hp,
      beast: true, boss: true, bossId: b.id, tier: b.tier, biome: b.biome,
      dmg: b.dmg, speed: b.speed, alive: true, seed: rng() * 1000,
      vx: 0, vy: 0, wanderT: rng() * 3, biteCd: 0, flash: 0, respawnT: 0,
      chargeCd: 2 + rng() * 2, chargeT: 0, dotT: 0, dotDps: 0, slowT: 0,
    });
  }

  // Five Night Wardens: pre-built (so their 3D models exist) but dormant
  // by day. A night side quest wakes one; dawn puts it back to sleep.
  for (const q of AV.NIGHT_QUESTS) {
    const def = AV.KINDS[q.kind], st = AV.wardenStats(q.biome), lm = AV.landmarkById(q.at);
    entities.push({
      id: id++, kind: q.kind, label: q.warden, attr: q.attr, gain: st.gain,
      x: lm.x + 260, y: lm.y + 180, homeX: lm.x + 260, homeY: lm.y + 180,
      r: def.r + 14, hp: st.hp, maxHp: st.hp, beast: true, nightWarden: true,
      biome: q.biome, weaponId: q.weapon, scaleMult: 1.7,
      dmg: st.dmg, speed: (def.speed || 110) + 18,
      alive: false, seed: rng() * 1000, vx: 0, vy: 0, wanderT: 0,
      biteCd: 0, flash: 0, respawnT: Infinity, chargeCd: 2, chargeT: 0, dotT: 0, dotDps: 0, slowT: 0,
    });
  }

  // Ponds: marsh water and frostmere ice — slow to cross, pretty to look at.
  const ponds = [];
  for (let i = 0; i < 26; i++) {
    const marsh = i < 16;
    ponds.push({
      x: marsh ? 150 + rng() * 1650 : 2850 + rng() * 2200,
      y: marsh ? 2550 + rng() * 1100 : 120 + rng() * 820,
      rx: 90 + rng() * 190, ry: 45 + rng() * 80, ice: !marsh, seed: rng() * 100,
    });
  }

  // Ground speckle, precomputed so every frame draws the same vale.
  const speckles = [];
  for (let i = 0; i < 2600; i++)
    speckles.push({ x: rng() * AV.WORLD.w, y: rng() * AV.WORLD.h, r: 3 + rng() * 14, s: rng() });

  // Trail carts wait at four landmarks: mount with E, cross the vale faster.
  const carts = ['hearthollow', 'dawnspire', 'windmill', 'echoes'].map(lid => {
    const l = AV.landmarkById(lid);
    return { x: l.x + 130, y: l.y + 90, angle: 0.6 };
  });

  // Ambient decor (non-interactive): grass tufts, flowers, bushes, rocks,
  // mushrooms, stumps and roadside lanterns/signposts. Exactly 1500 pieces
  // dress every biome so no frame reads empty; render culls to the viewport.
  const decor = [];
  const decorKinds = ['grass','grass','grass','flower','bush','rock','shroomlet','stump','fern','pebble'];
  for (let i = 0; i < 1380; i++) {
    const x = 60 + rng() * (AV.WORLD.w - 120), y = 60 + rng() * (AV.WORLD.h - 120);
    decor.push({ kind: decorKinds[(rng() * decorKinds.length) | 0], x, y,
                 s: 0.7 + rng() * 0.9, seed: rng() * 1000, hue: rng() });
  }
  // 120 lanterns + signposts hugging the roads (route readability at dusk).
  let lampN = 0;
  for (const road of AV.ROADS) {
    for (let i = 0; i + 1 < road.length && lampN < 120; i++) {
      const [ax, ay] = road[i], [bx, by] = road[i + 1];
      const len = Math.hypot(bx - ax, by - ay), steps = Math.max(1, Math.floor(len / 330));
      for (let k = 0; k < steps && lampN < 120; k++, lampN++) {
        const t = (k + 0.5) / steps, side = lampN % 2 ? 1 : -1;
        const nx = -(by - ay) / (len || 1) * 62 * side, ny = (bx - ax) / (len || 1) * 62 * side;
        decor.push({ kind: lampN % 4 === 3 ? 'signpost' : 'lantern',
                     x: ax + (bx - ax) * t + nx, y: ay + (by - ay) * t + ny,
                     s: 1, seed: rng() * 1000, hue: rng() });
      }
    }
  }
  while (decor.length < 1500)
    decor.push({ kind: 'grass', x: 60 + rng() * (AV.WORLD.w - 120),
                 y: 60 + rng() * (AV.WORLD.h - 120), s: 0.8, seed: rng() * 1000, hue: rng() });

  return { entities, ponds, speckles, carts, decor, seed };
};

AV.inPond = (world, x, y) => world.ponds.some(p => {
  const dx = (x - p.x) / p.rx, dy = (y - p.y) / p.ry;
  return dx * dx + dy * dy < 1;
});
