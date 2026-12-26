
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

AV.riverDist = (x, y) => {
  let best = 1e9;
  for (let i = 0; i + 1 < AV.RIVER.length; i++)
    best = Math.min(best, AV.distToSeg(x, y, AV.RIVER[i][0], AV.RIVER[i][1], AV.RIVER[i + 1][0], AV.RIVER[i + 1][1]));
  return best;
};
AV.buildWorld = seed => {
  const rng = AV.makeRng(seed);
  const entities = [];
  let id = 0;
  const BD = AV.BOUND + 50;
  const clearOf = (x, y) =>
    Math.hypot(x - 820, y - 2500) > 232 &&
    AV.roadDist(x, y) > 95 && AV.riverDist(x, y) > 120 &&
    AV.LANDMARKS.every(l => Math.hypot(l.x - x, l.y - y) > 210) &&
    (AV.KNIGHT_CHESTS || []).every(c => Math.hypot(c.x - x, c.y - y) > 130) &&
    !(AV.HEAL_SPRINGS && AV.HEAL_SPRINGS.some(s => Math.hypot(x - s.x, y - s.y) < s.r + 55)) &&
    !AV.CLIFFS.some(c => Math.hypot(c.x - x, c.y - y) < c.r + 70) &&
    x > BD && y > BD && x < AV.WORLD.w - BD && y < AV.WORLD.h - BD;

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
      if (def.beast && Math.hypot(x-820, y-2500) < 660) continue; // spawn camp safe zone
      if (entities.some(e => Math.hypot(e.x - x, e.y - y) < 78)) continue;
      // Linear region scaling: rung R multiplies small-target HP/damage so
      // kill speed stays flat as player power climbs the same ladder.
      const R = AV.REGION_ORDER[biomeId] || 0;
      const hpMulTree = [1, 3.2, 9.5, 30, 100][R] || 1;
      const hpMulBeast = [1, 3.8, 12, 36, 115][R] || 1;
      const dmgMul = [1, 2.8, 7.5, 22, 68][R] || 1;
      const ehp = Math.round(def.hp * (def.beast ? hpMulBeast : hpMulTree) * (0.88 + rng() * 0.24));
      entities.push({
        id: id++, kind, label: def.label, attr: def.attr, gain: def.gain + (def.beast ? R : 0),
        x, y, homeX: x, homeY: y, r: def.r,
        hp: ehp, maxHp: ehp,
        beast: !!def.beast, dmg: Math.round((def.dmg || 0) * dmgMul), speed: def.speed || 0,
        alive: true, seed: rng() * 1000, vx: 0, vy: 0, wanderT: rng() * 3,
        biteCd: 0, flash: 0, respawnT: 0, staggerT: 0, phaseStage: 0,
        res: AV.resFor(kind, false), reward: AV.makeReward(kind, !!def.beast, false, R, rng()),
      });
      // Rarity body scale: later-region beasts and rare harvestables
      // stand bigger (ring colour is drawn from the same rarity).
      const ent = entities[entities.length - 1];
      ent.rarity = AV.rarityOf(ent);
      ent.scaleMult = AV.RARITY[ent.rarity].scale;
      placed++;
    }
  }

  // Starter camp ring: a clean circular meadow clearing ringed by 12 low-HP oaks (Butcher Hero camp loop)
  for (let k = 0; k < 12; k++) {
    const a = k * (Math.PI * 2 / 12) + 0.26;
    const rx = 820 + Math.cos(a) * 212, ry = 2500 + Math.sin(a) * 212;
    if (AV.roadDist(rx, ry) < 90) continue;
    const ehp = 30 + (k % 3) * 2;
    const e = {
      id: id++, kind: 'oak', label: AV.KINDS.oak.label, attr: AV.KINDS.oak.attr, gain: AV.KINDS.oak.gain,
      x: rx, y: ry, homeX: rx, homeY: ry, r: AV.KINDS.oak.r,
      hp: ehp, maxHp: ehp, beast: false, dmg: 0, speed: 0,
      alive: true, seed: (k * 137.3) % 997, vx: 0, vy: 0, wanderT: 2 + k,
      biteCd: 0, flash: 0, respawnT: 0, staggerT: 0, phaseStage: 0,
      res: (k % 3 === 0) ? { cut: -0.25, pierce: 0.05, smash: 0.1 } : AV.resFor('oak', false),
      reward: (k % 4 === 0) ? { stat: 'cut', val: 1 } : AV.makeReward('oak', false, false, 0, (k * 0.17) % 1),
    };
    e.rarity = 'common'; e.scaleMult = 0.94 + (k % 3) * 0.03;
    entities.push(e);
  }

  // Fifteen named bosses: an elite, a boss and a lord ruling each region,
  // standing in their own arenas (render.js draws the ring + torches).
  for (const b of AV.BOSSES) {
    const R = AV.REGION_ORDER[b.biome] || 0, tierMul = b.tier === 'elite' ? 3.2 : b.tier === 'boss' ? 7 : 13;
    const bhp = Math.round(95 * ([1, 3.8, 12, 36, 115][R] || 1) * tierMul);
    const bdmg = Math.round(8 * ([1, 2.8, 7.5, 22, 68][R] || 1) * (b.tier === 'elite' ? 1.6 : b.tier === 'boss' ? 2.4 : 3.4));
    entities.push({
      id: id++, kind: b.kind, label: b.name, attr: b.attr, gain: b.gain,
      x: b.x, y: b.y, homeX: b.x, homeY: b.y, r: b.r, hp: bhp, maxHp: bhp,
      res: AV.resFor(b.kind, true), reward: AV.makeReward(b.kind, true, true, R, 0.3),
      beast: true, boss: true, bossId: b.id, tier: b.tier, biome: b.biome,
      dmg: bdmg, speed: Math.min(112, b.speed), alive: true, seed: rng() * 1000,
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
      x: marsh ? 320 + rng() * 1450 : 2900 + rng() * 1800,
      y: marsh ? 2600 + rng() * 880 : 360 + rng() * 440,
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
  // Grass grows in soft patches with clean lawn between them, and nothing
  // sprouts on cobbles, in water or on landmark plazas.
  const decorFree = (x, y, pad) => Math.hypot(x - 820, y - 2500) < 310 + pad ? false : AV.roadDist(x, y) > 78 + pad && AV.riverDist(x, y) > 118 + pad &&
    x > 70 && y > 70 && x < AV.WORLD.w - 70 && y < AV.WORLD.h - 70 &&
    AV.LANDMARKS.every(l => Math.hypot(l.x - x, l.y - y) > 255 + pad) &&
    !ponds.some(p => { const dx = (x - p.x) / (p.rx + 85 + pad), dy = (y - p.y) / (p.ry + 85 + pad); return dx * dx + dy * dy < 1; });
  const addGrassClump = (cx, cy, n, hue) => {
    for (let k = 0; k < n; k++) {
      const a = rng() * 6.283, d = 6 + rng() * 34;
      const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
      if (!decorFree(x, y, -24)) continue;
      decor.push({ kind: 'grass', x, y, s: 0.72 + rng() * 0.55, seed: rng() * 1000, hue: hue + (rng() - 0.5) * 0.05 });
    }
  };
  let dGuard = 0, clumps = 0;
  while (clumps < 260 && dGuard++ < 7000) {
    const x = 80 + rng() * (AV.WORLD.w - 160), y = 80 + rng() * (AV.WORLD.h - 160);
    const dens = { pine: 0.72, meadow: 0.60, marsh: 0.62, frost: 0.55, ember: 0.30 }[AV.biomeAt(x, y).id] || 0.55;
    if (AV.fbm(x * 0.0019 + 17, y * 0.0019) < 1 - dens * 0.78) continue; // clean lawns between patches
    if (!decorFree(x, y, 0)) continue;
    addGrassClump(x, y, 4 + ((rng() * 4) | 0), rng());
    clumps++;
  }
  const scatter = (kind, count, pad) => {
    let placed = 0, g = 0;
    while (placed < count && g++ < count * 40) {
      const x = 80 + rng() * (AV.WORLD.w - 160), y = 80 + rng() * (AV.WORLD.h - 160);
      if (!decorFree(x, y, pad)) continue;
      decor.push({ kind, x, y, s: 0.72 + rng() * 0.78, seed: rng() * 1000, hue: rng() });
      placed++;
    }
  };
  scatter('flower', 54, 0); scatter('bush', 66, 20); scatter('rock', 46, 14);
  scatter('shroomlet', 30, 0); scatter('stump', 20, 14); scatter('fern', 56, 0); scatter('pebble', 36, 0);
  { const n0 = decor.length; // a few blossoms tucked beside grass patches
    for (let i = 0; i < n0; i += 17) if (decor[i].kind === 'grass') {
      const x = decor[i].x + 12, y = decor[i].y + 9;
      if (decorFree(x, y, -24)) decor.push({ kind: 'flower', x, y, s: 0.8, seed: rng() * 1000, hue: rng() });
    } }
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
  let fillGuard = 0;
  while (decor.length < 1500 && fillGuard++ < 900) {
    const x = 80 + rng() * (AV.WORLD.w - 160), y = 80 + rng() * (AV.WORLD.h - 160);
    if (!decorFree(x, y, 0)) continue;
    addGrassClump(x, y, 4, rng());
  }
  while (decor.length < 1500)
    decor.push({ kind: 'grass', x: 80 + rng() * (AV.WORLD.w - 160),
                 y: 80 + rng() * (AV.WORLD.h - 160), s: 0.8, seed: rng() * 1000, hue: rng() });

  return { entities, ponds, speckles, carts, decor: decor.filter(d => d.kind !== 'grass'), seed };
};

AV.inPond = (world, x, y) => world.ponds.some(p => {
  const dx = (x - p.x) / p.rx, dy = (y - p.y) / p.ry;
  return dx * dx + dy * dy < 1;
});

