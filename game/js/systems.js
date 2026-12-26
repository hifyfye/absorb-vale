
// ABSORB VALE — systems.js
// The simulation: player movement (foot + trail cart, road bonus, pond drag),
// axe swings, the absorb rule (chop it, gain its attribute), beast AI,
// discovery, the eighteen-quest chain, day/night and weather.
'use strict';

AV.newGame = seed => {
  const start = AV.landmarkById('hearthollow');
  return {
    world: AV.buildWorld(seed),
    screen: 'menu', // menu | play | paused | map | victory
    time: 0, playTime: 0,
    dayT: 0.32,            // 0..1, 0.25 = dawn, 0.5 = noon, 0.75 = dusk
    weather: 'clear', weatherT: 55,
    player: {
      x: (AV.SPAWN_CAMP ? AV.SPAWN_CAMP.x : 820), y: (AV.SPAWN_CAMP ? AV.SPAWN_CAMP.y : 2500), vx: 0, vy: 0, angle: -0.5, face: 1,
      hp: 100, swingT: 0, swingCd: 0, hurtT: 0, mounted: false, cart: null,
      attrs: { STR: 10, VIT: 10, SPD: 10, ARM: 10, MAG: 10, LUK: 10 },
      level: 1, xp: 0, materials: {}, upgrades: new Set(),
      st: { maxHp: 100, regen: 0.5, cut: 0, pierce: 0, smash: 0, defCut: 0, defPierce: 0, defSmash: 0,
            critCh: 1, critDmg: 100, lifesteal: 0, evasion: 0, atkRange: 82 },
      equip: ['plain-axe', null, null, null], unlockedSlots: 1, activeSlot: 0,
      wstate: [0,1,2,3].map(() => ({ cd: 0.2 + Math.random()*0.3, cdMax: 1, fly: 0, flyDur: 0.32, tx: 0, ty: 0, targetId: -1, weak: false })),
      hook: null, hookCd: 0, formId: 'sprout', walkPhase: 0,
      rewards: new Set(), nightWeapons: new Set(), weapon: null, swingCount: 0, weaponLv: {}, skillLv: {}, gearLv: {},
    },
    questIdx: 0, questProgress: 0, questBase: 0, nightQuest: null, nightCount: 0, wasNight: false,
    stats: { chopped: 0, slain: 0, absorbed: 0, nightQuests: 0, discovered: new Set(['hearthollow']), rideMetres: 0, bosses: 0 },
    hookAim: { x: 0, y: 0, angle: -0.5, dist: 320, range: 460, active: false },
    currentBiome: 'meadow',
    particles: [], floaters: [], orbs: [], combo: 0, comboT: 0, toast: null, banner: null,
    cam: { x: (AV.SPAWN_CAMP ? AV.SPAWN_CAMP.x : 820), y: (AV.SPAWN_CAMP ? AV.SPAWN_CAMP.y : 2500), zoom: 1.25, yaw: 0, pitch: 1.0472, zoomF: 1, sx: 0, sy: 0 },
    shake: 0, muted: false, demo: false, inSpring: null, unlockedGates: new Set(), gateWarnT: 0,
    knightChests: (AV.KNIGHT_CHESTS || []).map(c => ({ ...c, opened: false, openT: 0 })),
  };
};

AV.maxHp = p => {
  const base = p.st ? p.st.maxHp : 100;
  return Math.max(1, Math.round(base * (AV.hasReward(p, 'frostweave-cloak') ? 1.15 : 1)));
};
AV.statRegen = p => (p.st ? p.st.regen : 0.5);
AV.moveSpeed = p => (205 + p.attrs.SPD * 1.8 + (p.st.moveBonus || 0))
  * (AV.hasReward(p, 'resin-boots') ? 1.08 : 1)
  * (AV.hasReward(p, 'phantom-step') ? 1.06 : 1);
AV.playerReach = p => (p.st ? p.st.atkRange : 82) * (1 + ((AV.formFor(p).scale || 1) - 1) * 0.35);
AV.weaponBaseDmg = (p, wid) => {
  const wd = AV.weaponDef(wid), wb = AV.weaponBase ? AV.weaponBase(wid) : { base: 16, cd: 1 };
  const typeBonus = (p.st && p.st[wd.type] !== undefined) ? p.st[wd.type] : 0;
  return (wb.base + typeBonus) * (AV.qualityMult ? AV.qualityMult(wid) : 1) * AV.formFor(p).dmgMult
    * (1 + (wd.atkBonus || 0));
};
AV.weaponCdBase = (p, wid) => {
  const wb = AV.weaponBase ? AV.weaponBase(wid) : { cd: 1 };
  return wb.cd * (p.upgrades && p.upgrades.has('ember') ? 0.9 : 1);
};
AV.weaponHitDamage = (p, wid, e, g) => {
  const wd = AV.weaponDef(wid);
  const res = e && e.res ? (e.res[wd.type] || 0) : 0;
  let dmg = AV.weaponBaseDmg(p, wid) * Math.max(0.05, 1 - res);
  if (g && AV.hasUpgrade(g, 'fang')) dmg *= 1.12;
  if (e && e.staggerT > 0) dmg *= 1.25;
  if (p.upgrades && p.upgrades.has('stone')) dmg *= 1.06;
  return Math.max(1, dmg * (0.92 + Math.random() * 0.16));
};
AV.axeDamage = (p, g) => {
  const wid = (p.equip && p.equip[p.activeSlot || 0]) || p.weapon || 'plain-axe';
  return AV.weaponHitDamage(p, wid, null, g);
};
AV.weaponDpsOne = (p, wid, g) => AV.weaponBaseDmg(p, wid) * 1.05 / AV.weaponCdBase(p, wid);
AV.weaponDps = (p, g) => {
  let sum = 0;
  for (const w of AV.equippedList(p)) sum += AV.weaponDpsOne(p, w.wid, g);
  return sum || AV.axeDamage(p, g);
};
AV.typeDps = (p, g, typeId) => AV.weaponDps(p, g);
AV.equippedList = p => {
  const out = [];
  const eq = p.equip || ['plain-axe'];
  const n = p.unlockedSlots || 1;
  for (let i = 0; i < Math.min(4, n); i++) if (eq[i]) out.push({ slot: i, wid: eq[i] });
  if (!out.length) out.push({ slot: 0, wid: 'plain-axe' });
  return out;
};
const maybeStagger = (g, e) => {
  if (!e.boss && !e.nightWarden) return;
  const stage = e.hp <= e.maxHp * 0.25 ? 3 : e.hp <= e.maxHp * 0.5 ? 2
    : e.hp <= e.maxHp * 0.75 ? 1 : 0;
  if (stage > (e.phaseStage || 0) && e.hp > 0) {
    e.phaseStage = stage; e.staggerT = 2.2; e.chargeCd = Math.max(e.chargeCd || 0, 2.6);
    floater(g, e.x, e.y - 220, '💫 GUARD BREAK! +25%', '#ffd166', true);
    burst(g, e.x, e.y - 60, '#ffd166', 34, 300); g.shake = Math.min(10, g.shake + 3);
  }
};
AV.swingReach = (p, g) => 118 + p.attrs.MAG * 1.6 + AV.formFor(p).reachBonus + (g && AV.hasUpgrade(g, 'crystal') ? 35 : 0) + (p.weapon === 'glacier-edge' || p.weapon === 'aurora-edge' ? 22 : 0);

AV.questTarget = g => {
  const q = AV.QUESTS[g.questIdx];
  if (!q) return null;
  if (q.type === 'reach') { const l = AV.landmarkById(q.at); return { x: l.x, y: l.y, label: l.name }; }
  if (q.type === 'harvest' || q.type === 'slay') {
    let best = null, bd = 1e18;
    for (const e of g.world.entities) {
      if (!e.alive) continue;
      if (q.type === 'harvest' && e.attr !== q.attr) continue;
      if (q.type === 'slay' && !e.beast) continue;
      const d = Math.hypot(e.x - g.player.x, e.y - g.player.y);
      if (d < bd) { bd = d; best = e; }
    }
    return best ? { x: best.x, y: best.y, label: best.label } : null;
  }
  if (q.type === 'discover') {
    let best = null, bd = 1e18;
    for (const l of AV.LANDMARKS) {
      if (g.stats.discovered.has(l.id)) continue;
      const d = Math.hypot(l.x - g.player.x, l.y - g.player.y);
      if (d < bd) { bd = d; best = l; }
    }
    return best ? { x: best.x, y: best.y, label: best.name } : null;
  }
  return null; // ride: anywhere
};

const burst = (g, x, y, color, n, speed) => {
  // Layered particles: sparks (fast, small), chips (tumbling rects) and a
  // soft glow puff — chop/devour/level-up all read at thumbnail size.
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = (0.3 + Math.random() * 0.7) * (speed || 160);
    const kind = i % 5 === 0 ? 'glow' : i % 3 === 0 ? 'chip' : 'spark';
    g.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60,
      vz: 90 + Math.random() * 190, z: 30 + Math.random() * 60,
      rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 14, kind,
      life: kind === 'glow' ? 0.8 : 0.55 + Math.random() * 0.45, t: 0, color,
      r: kind === 'glow' ? 13 + Math.random() * 12 : 2.5 + Math.random() * 4.5 });
  }
};
AV.burst = burst;

const floater = (g, x, y, text, color, big) =>
  g.floaters.push({ x: x + (Math.random()-0.5)*36, y, text, color, big: !!big,
    vx: (Math.random()-0.5)*46, t: 0, life: big ? 1.55 : 1.05 });

AV.absorb = (g, e, audio) => {
  const p = g.player;
  if (!p.st) p.st = { maxHp: 100, regen: 0.5, cut: 0, pierce: 0, smash: 0, defCut: 0, defPierce: 0, defSmash: 0, critCh: 1, critDmg: 100, lifesteal: 0, evasion: 0, atkRange: 82 };
  const rw = e.reward || { stat: 'hp', val: 5 };
  const meta = AV.STAT_META ? (AV.STAT_META[rw.stat] || AV.STAT_META.hp) : { icon: 'heart', color: '#ff6b78' };
  const val = rw.val;
  if (rw.stat === 'hp') {
    p.st.maxHp += val; p.hp = Math.min(AV.maxHp(p), p.hp + val);
    p.attrs.VIT += Math.max(1, Math.round(val * 0.45));
  } else if (rw.stat === 'cut' || rw.stat === 'pierce' || rw.stat === 'smash') {
    p.st[rw.stat] = (p.st[rw.stat] || 0) + val;
    p.attrs.STR += Math.max(1, Math.round(val * 0.5));
  } else if (rw.stat === 'regen') {
    p.st.regen = Math.round((p.st.regen + val) * 100) / 100;
    p.attrs.VIT += 1;
  } else if (rw.stat === 'def') {
    p.st.defCut += val; p.st.defPierce += val; p.st.defSmash += val; p.attrs.ARM += Math.max(1, Math.round(val));
  } else if (rw.stat === 'critCh') {
    p.st.critCh = Math.min(80, Math.round((p.st.critCh + val) * 10) / 10); p.attrs.LUK += 1;
  } else if (rw.stat === 'lifesteal') {
    p.st.lifesteal += val; p.attrs.ARM += 1;
  }
  g.stats.absorbed += 1;
  g.stats.chopped++;
  if (e.beast) g.stats.slain++;
  const iconCh = { heart: '♥', regen: '💚', axe: '🪓', sword: '⚔', hammer: '🔨', shield: '🛡', star: '⭐', flame: '🔥' }[meta.icon] || '♥';
  const valStr = rw.stat === 'regen' ? String(val) : String(Math.round(val));
  g.floaters.push({ x: e.x, y: e.y, text: `${iconCh} +${valStr}`, color: meta.color, big: !!e.boss, t: 0, life: 1.1, screenRise: true, eid: e.id, ox: 18 });
  const orbN = e.boss ? 10 : 4;
  for (let i = 0; i < orbN; i++)
    g.orbs.push({ x: e.x + (Math.random()-0.5)*50, y: e.y + (Math.random()-0.5)*40, z: 28 + Math.random()*24,
      vx: (Math.random()-0.5)*140, vy: -80 - Math.random()*80, delay: i * 0.03, t: 0, color: meta.color, r: 4 });
  burst(g, e.x, e.y - 10, meta.color, e.boss ? 22 : 8, 150);
  const km = AV.KIND_META[e.kind];
  if (km) {
    p.materials[km.material] = (p.materials[km.material] || 0) + 1;
    const up = AV.MATERIAL_UPGRADES.find(u => u.id === km.material);
    if (up && p.materials[km.material] >= up.need && !p.upgrades.has(up.id)) {
      p.upgrades.add(up.id);
      g.toast = { title: up.name, sub: up.desc, icon: 'star', t: 0 };
    }
  }
  if (e.nightWarden) {
    const w = AV.weaponDef(e.weaponId);
    p.rewards.add(e.weaponId); g.bagNew = true; g.skillsNew = false;
    g.toast = { title: w.name, sub: 'New weapon in your chest — tap a slot to equip', icon: AV.iconKeyForWeapon(e.weaponId), t: 0 };
    if (audio && audio.bossLoot) audio.bossLoot();
  }
  if (e.boss && e.bossId && AV.handleBossKill) {
    const before = new Set(AV.ownedWeapons ? AV.ownedWeapons(p) : []);
    AV.handleBossKill(g, e, audio);
    const after = AV.ownedWeapons ? AV.ownedWeapons(p) : [];
    const added = after.find(id => !before.has(id));
    if (added) {
      let targetSlot = p.equip.findIndex((v, idx) => idx < p.unlockedSlots && v === added);
      if (targetSlot < 0) targetSlot = p.equip.findIndex((v, idx) => idx < p.unlockedSlots && (v === 'plain-axe' || v === 'iron-sword' || v === 'war-hammer'));
      if (targetSlot < 0) targetSlot = 0;
      p.equip[targetSlot] = added; p.weapon = added;
      const wd = AV.weaponDef(added);
      g.toast = { title: wd.name, sub: `Equipped to Orbit Slot ${targetSlot + 1}`, icon: AV.iconKeyForWeapon(added), t: 0 };
    }
    g.banner = null;
  }
  if (typeof AV.checkOrbitSlots === 'function') AV.checkOrbitSlots(g, audio);
  if (AV.checkQuest) AV.checkQuest(g, audio);
};
;

AV.questEvent = (g, e, audio) => {
  const q = AV.QUESTS[g.questIdx];
  if (!q) return;
  if (q.type === 'harvest' && e.attr === q.attr) g.questProgress++;
  if (q.type === 'slay' && e.beast) g.questProgress++;
  AV.checkQuest(g, audio);
};

AV.checkQuest = (g, audio) => {
  const q = AV.QUESTS[g.questIdx];
  if (!q) return;
  let done = false;
  if (q.type === 'harvest' || q.type === 'slay') done = g.questProgress >= q.n;
  if (q.type === 'discover') done = g.stats.discovered.size >= q.n;
  if (q.type === 'ride') done = g.stats.rideMetres - g.questBase >= q.n;
  if (q.type === 'reach') {
    const l = AV.landmarkById(q.at);
    done = Math.hypot(l.x - g.player.x, l.y - g.player.y) < 190;
  }
  if (!done) return;
  g.banner = { title: `★ ${g.questIdx + 1}/18 ✓`, sub: q.text, t: 0 };
  audio.quest();
  g.questIdx++; g.questProgress = 0; g.questBase = g.stats.rideMetres;
  if (g.questIdx >= AV.QUESTS.length) { g.screen = 'victory'; audio.victory(); }
};

AV.checkOrbitSlots = (g, audio) => {
  const p = g.player;
  const kills = g.stats.chopped || 0;
  for (let i = 0; i < 4; i++) {
    const need = (AV.SLOT_UNLOCK_KILLS && AV.SLOT_UNLOCK_KILLS[i]) || 0;
    if ((p.unlockedSlots || 1) <= i && kills >= need) {
      p.unlockedSlots = i + 1;
      if (!p.equip[i]) p.equip[i] = (AV.SLOT_GIFT_WEAPONS && AV.SLOT_GIFT_WEAPONS[i]) || 'plain-axe';
      const wid = p.equip[i], wd = AV.weaponDef(wid);
      g.toast = { title: `Slot ${i + 1} Unlocked`, sub: `${wd.name} now orbits you and attacks on its own`, icon: 'unlock', t: 0 };
      if (audio && audio.evolve) audio.evolve();
    }
  }
};

// Plan A: each equipped weapon orbits hero, flies out to a SINGLE target on its own cooldown.
// Weakness hit (resist <= -0.2): attack cooldown / 2.5 and attack range x3 (official constants).
AV.updateOrbitWeapons = (g, dt, audio) => {
  const p = g.player;
  AV.checkOrbitSlots(g, audio);
  const R0 = AV.playerReach(p);
  const eq = p.equip || ['plain-axe'];
  const nSlots = p.unlockedSlots || 1;
  let anySwing = false;
  for (let i = 0; i < 4; i++) {
    const ws = p.wstate[i];
    ws.fly = Math.max(0, (ws.fly || 0) - dt);
    if (i >= nSlots || !eq[i]) continue;
    ws.cd = (ws.cd || 0) - dt;
    if (ws.cd > 0) continue;
    const wid = eq[i], wd = AV.weaponDef(wid);
    const wtype = wd.type || 'cut';
    let best = null, bestScore = Infinity, bestWeak = false;
    for (const e of g.world.entities) {
      if (!e.alive || e.hooked) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d > R0 * 3 + e.r + 40) continue;
      const res = e.res ? (e.res[wtype] || 0) : 0;
      const weak = res <= -0.2;
      const rngW = weak ? R0 * 3 : R0;
      if (d > rngW + e.r) continue;
      const score = d * (weak ? 0.78 : 1);
      if (score < bestScore) { bestScore = score; best = e; bestWeak = weak; }
    }
    if (!best) { ws.cd = 0.06; continue; }
    const cdBase = AV.weaponCdBase(p, wid) * (bestWeak ? 0.4 : 1);
    ws.cd = cdBase; ws.cdMax = cdBase; ws.weak = bestWeak;
    ws.fly = 0.32; ws.flyDur = 0.32;
    ws.tx = best.x; ws.ty = best.y; ws.targetId = best.id;
    let raw = AV.weaponHitDamage(p, wid, best, g);
    const crit = Math.random() * 100 < (p.st.critCh || 1);
    if (crit) raw *= (p.st.critDmg || 100) / 100;
    const dmg = Math.max(1, Math.round(raw));
    best.hp -= dmg; best.flash = 0.14;
    if (!best.boss) {
      const dd = Math.hypot(best.x - p.x, best.y - p.y) || 1;
      best.x += (best.x - p.x) / dd * 3; best.y += (best.y - p.y) / dd * 3;
    }
    if (wid === 'venom-reaver' || wid === 'moonbell-reaver') { best.dotT = 3; best.dotDps = Math.max(best.dotDps || 0, raw * 0.32); best.dotColor = '#7be495'; }
    if (wid === 'magma-cleaver' || wid === 'eclipse-cleaver') { best.dotT = 3; best.dotDps = Math.max(best.dotDps || 0, raw * 0.38); best.dotColor = '#ff8a4a'; }
    if (p.st.lifesteal > 0) p.hp = Math.min(AV.maxHp(p), p.hp + p.st.lifesteal);
    maybeStagger(g, best);
    g.floaters.push({ x: best.x, y: best.y, text: crit ? dmg + '!' : String(dmg), color: crit ? '#ffd166' : bestWeak ? '#fff0a8' : '#ffffff',
      big: !!crit, t: 0, life: crit ? 0.85 : 0.62, screenRise: true, eid: best.id, ox: (Math.random()-0.5)*20 });
    burst(g, best.x, best.y - 16, crit ? '#ffd166' : '#ffffff', crit ? 7 : 4, 90);
    if (Math.random() < 0.45 && audio && audio.hit) audio.hit(best.beast);
    if ((p.movingAmt || 0) < 0.15) p.angle = Math.atan2(best.y - p.y, best.x - p.x);
    anySwing = true;
    if (best.hp <= 0 && best.alive) { best.alive = false; AV.startRespawn(best); AV.absorb(g, best, audio); }
  }
  if (anySwing && (p.movingAmt || 0) < 0.15) { p.swingT = 0.22; p.swingDir = -(p.swingDir || 1); }
};


AV.update = (g, input, dt, audio, view) => {
  g.time += dt;
  if (g.screen !== 'play') return;
  g.playTime += dt;
  const p = g.player;

  // Day/night: a full cycle is four minutes. Weather turns over slower.
  // Nightfall rolls the side-quest wardens; dawn despawns them. Daytime
  // beasts are untouched — night rules live in night.js per region.
  g.dayT = (g.dayT + dt / AV.DAY_LENGTH) % 1;
  {
    const night = AV.isNight(g.dayT);
    if (night && !g.wasNight) {
      g.nightCount++;
      const quest = AV.startNightQuest(g);
      const rule = AV.NIGHT_RULES[AV.biomeAt(p.x, p.y).id];
      if (quest) {
        const w = AV.weaponDef(quest.weapon), q = AV.qualityOf(quest.weapon);
        g.banner = { title: `☾ ${quest.warden}`, sub: `${q.icon} ${w.icon} ${w.name} · 🗺 marked · ☀ before dawn`, t: 0 };
      } else {
        g.banner = { title: `☾ Night ${g.nightCount}`, sub: `${rule.icon} ${rule.name} · 👀 check the other regions too`, t: 0 };
      }
      if (audio.gate) audio.gate();
    } else if (!night && g.wasNight) {
      AV.endNightQuest(g);
      if (!g.toast) g.toast = { title: '☀ Dawn', sub: '🐗 calmed down', t: 0 };
    }
    g.wasNight = night;
  }
  g.weatherT -= dt;
  if (g.weatherT <= 0) {
    g.weatherT = 45 + Math.random() * 40;
    const biome = AV.biomeAt(p.x, p.y).id;
    g.weather = biome === 'frost' ? 'snow' : (Math.random() < 0.38 ? 'rain' : 'clear');
  }

  // Knight panoply chests scattered round the camp: walk up, lid flies
  // open, the piece is absorbed for a flat attribute gain.
  if (g.knightChests) for (const c of g.knightChests) {
    if (c.opened) { c.openT = Math.min(1, c.openT + dt * 1.6); continue; }
    if (Math.hypot(p.x - c.x, p.y - c.y) < 105) {
      c.opened = true; c.openT = 0.01;
      p.attrs[c.attr] += c.gain; g.stats.absorbed += c.gain;
      const meta = AV.attrById(c.attr);
      g.toast = { title: `🗝 ${c.name}`, sub: `${c.en} · ${meta.icon} ${c.attr} +${c.gain}`, icon: 'chest', t: 0 };
      g.floaters.push({ x: c.x, y: c.y, text: `${meta.icon} +${c.gain}`, color: '#ffd166', big: true, t: 0, life: 1.4, screenRise: true, ox: 0 });
      if (audio && audio.gate) audio.gate();
    }
  }
  const hpCap = AV.maxHp(p);
  p.hp = Math.min(hpCap, p.hp + AV.statRegen(p) * dt);
  const spr = AV.inHealSpring ? AV.inHealSpring(p.x, p.y) : null;
  g.inSpring = spr;
  if (spr) {
    p.hp = Math.min(hpCap, p.hp + hpCap * 0.12 * dt);
    if (Math.random() < dt * 2.5) g.floaters.push({ x: p.x, y: p.y, text: '♥', color: '#6cff7a', t: 0, life: 0.85, screenRise: true, ox: 0 });
  }
  // Region crossing: name the region and how many of its bosses still rule.
  {
    const here = AV.biomeAt(p.x, p.y).id;
    if (here !== g.currentBiome) {
      g.currentBiome = here;
      const left = AV.bossesIn(here).filter(b => !AV.hasReward(p, b.reward.id)).length;
      const biomeName = AV.BIOMES.find(b => b.id === here).name;
      const best = AV.bestWeaponFor(p, here);
      let weaponNote = '';
      if (best && best !== p.weapon) {
        // keep player's chosen orbit weapons unchanged
        weaponNote = ` · ${AV.qualityOf(best).icon}${AV.weaponDef(best).icon} ${AV.weaponState(p, here).label}`;
      } else if (p.weapon) {
        weaponNote = ` · ${AV.qualityOf(p.weapon).icon} ${AV.weaponState(p, here).label} ⇥`;
      }
      const rule = AV.nightRule(g, here);
      const danger = AV.dangerFor(AV.regionRecPower(here), AV.totalPower(p));
      const pref = AV.WEAPON_TYPES[AV.regionPlan(here).prefType];
      g.toast = { title: `${danger.icon} ${biomeName.toUpperCase()}`,
        sub: `♛ ${3 - left}/3 · ⚡${AV.regionRecPower(here)} ${danger.label} · ${pref.icon}${pref.label}+10%`
          + (rule ? ` · ☾ ${rule.icon} ${rule.name}` : '') + weaponNote, t: 0 };
    }
  }
  g.gateWarnT = Math.max(0, g.gateWarnT - dt);
  // God-view camera: Q/R rotate, mouse wheel zooms (input.wheelDelta).
  if (input.keys.KeyQ) g.cam.yaw -= dt * 1.5;
  if (input.keys.KeyR) g.cam.yaw += dt * 1.5;
  if (input.wheelDelta) { g.cam.zoomF = Math.max(0.50, Math.min(1.7, g.cam.zoomF * (input.wheelDelta < 0 ? 1.12 : 0.89))); input.wheelDelta = 0; }

  // --- movement: foot or trail cart, road bonus, pond drag, marsh slow ---
  const ax = input.axis();
  const moving = Math.hypot(ax.x, ax.y) > 0.05;
  let speed = AV.moveSpeed(p) * (p.mounted ? 1.85 : 1);
  const onRoad = AV.roadDist(p.x, p.y) < 62;
  if (onRoad) speed *= 1.22;
  
  if (g.weather === 'rain') speed *= 0.94;
  const accel = p.mounted ? 3.2 : 9;
  p.vx += (ax.x * speed - p.vx) * Math.min(1, accel * dt);
  p.vy += (ax.y * speed - p.vy) * Math.min(1, accel * dt);
  const ox = p.x, oy = p.y;
  const B0 = (AV.BOUND || 320) + 14;
  let nx = Math.max(B0, Math.min(AV.WORLD.w - B0, p.x + p.vx * dt));
  let ny = Math.max(B0, Math.min(AV.WORLD.h - B0, p.y + p.vy * dt));
  for (const c of (AV.CLIFFS || [])) { // slide around cliff massifs
    const cdx = nx - c.x, cdy = ny - c.y, cd = Math.hypot(cdx, cdy) || 1;
    if (cd < c.r + 24) { nx = c.x + cdx / cd * (c.r + 24); ny = c.y + cdy / cd * (c.r + 24); }
  }
  const destBiome = AV.biomeAt(nx, ny).id;
  if (!AV.gateOpen(g, destBiome) && AV.biomeAt(ox, oy).id !== destBiome) {
    const gate = AV.gateFor(destBiome);
    nx = ox; ny = oy; p.vx *= -0.25; p.vy *= -0.25;
    if (g.gateWarnT <= 0) {
      g.gateWarnT = 1.6;
      floater(g, p.x, p.y - 170, '💪 NOT ENOUGH', '#ff5d5d', true);
      floater(g, p.x, p.y - 122, `🔒 ${gate.need} · you ${AV.totalPower(p)}`, '#ffffff', false);
      audio.denied && audio.denied(); g.shake = Math.min(8, g.shake + 3);
    }
  }
  p.x = nx; p.y = ny;
  p.walkPhase += Math.hypot(p.vx, p.vy) * dt * 0.055;
  if (p.mounted) {
    g.stats.rideMetres += Math.hypot(p.x - ox, p.y - oy) / 10;
    if (p.cart) { p.cart.x = p.x; p.cart.y = p.y + 6; p.cart.angle = p.angle; }
    AV.checkQuest(g, audio);
  }
  if (moving) { p.angle = Math.atan2(ax.y, ax.x); if (ax.x) p.face = ax.x > 0 ? 1 : -1; }
  // Mouse aims the axe when it is over the world.
  if (!g.demo && (input.mouseX || input.mouseY)) {
    const gp = AV.screenToGround ? AV.screenToGround(g, view, input.mouseX, input.mouseY)
      : { x: g.cam.x + (input.mouseX - view.w / 2) / g.cam.zoom, y: g.cam.y + (input.mouseY - view.h / 2) / g.cam.zoom };
    const wx = gp.x, wy = gp.y;
    if (Math.hypot(wx - p.x, wy - p.y) > 40) p.aim = Math.atan2(wy - p.y, wx - p.x);
  }
  if (p.aim === undefined) p.aim = p.angle;

  // --- weapon cycle: Tab / V swaps owned boss weapons (plain axe included) ---
  if (input.consume('Tab') || input.consume('KeyV')) {
    const owned = AV.ownedWeapons(p);
    const idx = owned.indexOf(p.weapon);
    p.weapon = owned[(idx + 1) % owned.length];
    const here = AV.biomeAt(p.x, p.y).id;
    const wd = AV.weaponDef(p.weapon), q = AV.qualityOf(p.weapon);
    floater(g, p.x, p.y - 175,
      `${q.icon} ${wd.icon} ${wd.name} Lv${AV.weaponLevel(p)} ▲${AV.growthSlope(p.weapon)} ${AV.weaponType(p.weapon).icon}${AV.weaponType(p.weapon).label} · ${AV.weaponState(p, here).label}`,
      q.color, true);
    audio.hook && audio.hook();
  }

  // --- mount / dismount the trail cart ---
  if (input.consume('KeyE')) {
    if (p.mounted) { p.mounted = false; if (p.cart) { p.cart.x = p.x + 40; p.cart.y = p.y + 30; } p.cart = null; }
    else {
      const cart = g.world.carts.find(c => Math.hypot(c.x - p.x, c.y - p.y) < 150);
      if (cart) { p.mounted = true; p.cart = cart; audio.mount(); floater(g, p.x, p.y - 90, '🛒 E dismount', '#ffd166', false); }
    }
  }

  // --- hook aim ring + pointer: hold F / right-click / HOOK, drag the
  p.swingCd = Math.max(0, p.swingCd - dt); p.swingT = Math.max(0, p.swingT - dt); p.hurtT = Math.max(0, p.hurtT - dt);
  // --- Butcher Hero auto single-target orbit attacks (no AOE, no attack button) ---
  AV.updateOrbitWeapons(g, dt, audio);

  for (const e of g.world.entities) {
    e.flash = Math.max(0, e.flash - dt);
    if (!e.alive) {
      e.respawnT -= dt;
      if (e.respawnT <= 0 && Math.hypot(e.homeX - p.x, e.homeY - p.y) > 130) {
        e.alive = true; e.hp = e.maxHp; e.x = e.homeX; e.y = e.homeY; e.z = 0; e.dotT = 0;
        burst(g, e.x, e.y - 30, AV.attrById(e.attr).color, e.boss ? 40 : 12, 180);
        if (e.boss) floater(g, e.x, e.y - 210, `${e.label} RETURNS`, '#ff5d8f', true);
      }
      continue;
    }
    if (e.dotT > 0 && e.alive) {
      e.dotT -= dt; e.hp -= (e.dotDps || 0) * dt;
      if (Math.random() < dt * 6) burst(g, e.x, e.y - 40, e.dotColor || '#7be495', 3, 90);
      if (e.hp <= 0) { e.alive = false; AV.startRespawn(e); AV.absorb(g, e, audio); continue; }
    }
    if (!e.beast || e.hooked) continue;
    e.slowT = Math.max(0, (e.slowT || 0) - dt);
    if (e.staggerT > 0) { e.staggerT -= dt; e.vx = 0; e.vy = 0; continue; } // 💫 broken guard
    const d = Math.hypot(p.x - e.x, p.y - e.y);
    e.biteCd -= dt;
    const nRule = e.boss ? null : AV.nightRule(g, AV.biomeAt(e.homeX, e.homeY).id);
    const home0 = AV.landmarkById('hearthollow');
    const inSafe = Math.hypot(p.x-(home0.x+60), p.y-(home0.y+150)) < 520;
    // Daytime beasts are docile; frenzy at night. Spawn camp is safe.
    const dayAggro = e.hp < e.maxHp ? 290 : 95;
    const aggro = inSafe && !e.boss && !e.nightWarden ? 0 :
      (e.boss ? (e.tier === 'lord' ? 640 : e.tier === 'boss' ? 520 : 420) : e.nightWarden ? 480 : dayAggro)
      * (nRule ? nRule.aggro : 1);
    const leash = (e.boss ? 780 : e.nightWarden ? 720 : 260) * (nRule ? nRule.leash : 1);
    if (d < aggro && g.screen === 'play' && Math.hypot(e.x - e.homeX, e.y - e.homeY) < leash + 260) {
      const a = Math.atan2(p.y - e.y, p.x - e.x);
      let slow = AV.hasUpgrade(g, 'ice') && d < 300 ? 0.62 : 1;
      if (e.slowT > 0) slow *= 0.45;
      // Boss charge: telegraphed burst when you keep your distance.
      e.chargeCd = Math.max(0, (e.chargeCd || 0) - dt);
      e.chargeT = Math.max(0, (e.chargeT || 0) - dt);
      if ((e.boss || e.nightWarden) && e.chargeCd <= 0 && d > 210 && d < 560) {
        e.chargeCd = 4.2; e.chargeT = 0.55;
        floater(g, e.x, e.y - 210, '⚠ CHARGE!', '#ff5d5d', true);
      }
      const chargeMult = e.chargeT > 0 ? 2.6 : 1;
      const nightSpeed = nRule ? nRule.speed : 1; // meadow frenzy: faster, wider roaming
      e.vx = Math.cos(a) * e.speed * slow * chargeMult * nightSpeed;
      e.vy = Math.sin(a) * e.speed * slow * chargeMult * nightSpeed;
      if (d < (e.boss ? e.r + 40 : e.r * 0.55 + 28) && e.biteCd <= 0) {
        e.biteCd = 1.0;
        if (Math.random() * 100 < (p.st.evasion || 0)) { floater(g, p.x, p.y - 60, 'MISS', '#aee6ff', false); continue; }
        const avgDef = ((p.st.defCut || 0) + (p.st.defPierce || 0) + (p.st.defSmash || 0)) / 3;
        let dmg = Math.max(1, e.dmg * (nRule ? nRule.dmg : 1) * 100 / (100 + avgDef) - (AV.hasReward(p, 'bramble-vest') ? 2 : 0));
        const thorns = AV.formFor(p).thorns + (AV.hasUpgrade(g, 'ore') ? 7 : 0) + (AV.hasReward(p, 'ember-scale') ? 10 : 0);
        if (AV.hasReward(p, 'frost-armor')) { e.slowT = Math.max(e.slowT || 0, 1.2 + AV.skillLevel(p, 'frost-armor') * 0.6); floater(g, e.x, e.y - 140, '❄ FROZEN', '#aee6ff', false); }
        if (thorns > 0) { e.hp -= thorns; e.flash = 0.14; floater(g, e.x, e.y - 96, `THORNS ${thorns}`, '#ff8a4a', false);
          if (e.hp <= 0) { e.alive = false; AV.startRespawn(e); AV.absorb(g, e, audio); continue; } }
        p.hp -= dmg; g.shake = Math.min(9, g.shake + 4); audio.bite();
        floater(g, p.x, p.y - 86, `-${Math.round(dmg)} HP`, '#ff5d5d', false);
        if (p.hp <= 0) { // wake up back at Hearthollow, attributes kept
          const home = AV.landmarkById('hearthollow');
          p.x = home.x + 60; p.y = home.y + 150; p.hp = AV.maxHp(p); p.mounted = false; p.cart = null;
          g.toast = { title: '💀→🏠', sub: 'stats kept, no worries', t: 0 };
        }
      }
    } else {
      e.wanderT -= dt;
      if (e.wanderT <= 0) { e.wanderT = 2 + Math.random() * 3; const a = Math.random() * Math.PI * 2; e.vx = Math.cos(a) * 34; e.vy = Math.sin(a) * 34; }
      if (Math.hypot(e.x - e.homeX, e.y - e.homeY) > leash) { const a = Math.atan2(e.homeY - e.y, e.homeX - e.x); e.vx = Math.cos(a) * (e.boss ? 130 : 60); e.vy = Math.sin(a) * (e.boss ? 130 : 60); }
    }
    if (e.boss && d > 900 && e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.008 * dt);
    e.x += e.vx * dt; e.y += e.vy * dt;
  }

  // --- discovery ---
  for (const l of AV.LANDMARKS) {
    if (!g.stats.discovered.has(l.id) && Math.hypot(l.x - p.x, l.y - p.y) < 260) {
      g.stats.discovered.add(l.id);
      g.toast = { title: `📍 ${l.name}`, sub: `${g.stats.discovered.size}/12`, t: 0 };
      audio.discover(); burst(g, l.x, l.y - 80, l.color, 30, 240);
      AV.checkQuest(g, audio);
    }
  }
  AV.checkQuest(g, audio); // reach quests

  // --- particles / floaters / toast / banner ---
  for (const pt of g.particles) { pt.t += dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 320 * dt;
    pt.z = Math.max(4, (pt.z || 40) + (pt.vz || 0) * dt); pt.vz = (pt.vz || 0) - 620 * dt;
    pt.rot = (pt.rot || 0) + (pt.vr || 0) * dt; }
  g.particles = g.particles.filter(pt => pt.t < pt.life);
  for (const f of g.floaters) { f.t += dt; if (!f.screenRise) { f.y -= 22 * dt; f.x += (f.vx || 0) * dt * 0.4; } }
  g.floaters = g.floaters.filter(f => f.t < f.life);
  g.comboT = Math.max(0, (g.comboT || 0) - dt); if (!g.comboT) g.combo = 0;
  // Absorb orbs: pop out, hang a beat, then home into the hero and pop.
  for (const o of g.orbs) {
    o.t += dt;
    if (o.t < o.delay) continue;
    const dx = p.x - o.x, dy = (p.y - 46) - o.y, d = Math.hypot(dx, dy) || 1;
    const pull = 260 + o.t * 2600;
    o.vx += dx / d * pull * dt * 3.2; o.vy += dy / d * pull * dt * 3.2;
    o.vx *= 0.86; o.vy *= 0.86; o.x += o.vx * dt; o.y += o.vy * dt;
    o.z += (58 - o.z) * Math.min(1, 6 * dt);
    if (d < 42) { o.done = true;
      burst(g, p.x, p.y - 46, o.color, 3, 90); }
  }
  g.orbs = g.orbs.filter(o => !o.done && o.t < 1.6);
  if (g.toast) { g.toast.t += dt; if (g.toast.t > 2.8) g.toast = null; }
  if (g.banner) { g.banner.t += dt; if (g.banner.t > 3.2) g.banner = null; }
  g.shake = Math.max(0, g.shake - dt * 26);

  // Camera follow (Butcher Hero CameraFollowSystem: Yaw=0, tight follow, mild lead when moving)
  p.movingAmt = Math.hypot(p.vx, p.vy) > 6 ? 1 : 0;
  const leadDist = 24 * (p.movingAmt || 0);
  const tx = p.x + Math.cos(p.angle || 0) * leadDist, ty = p.y + Math.sin(p.angle || 0) * leadDist;
  const k = Math.min(1, dt * 11);
  g.cam.x += (tx - g.cam.x) * k;
  g.cam.y += (ty - g.cam.y) * k;
};;

