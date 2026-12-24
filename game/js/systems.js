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
      x: start.x + 60, y: start.y + 150, vx: 0, vy: 0, angle: -0.5, face: 1,
      hp: 100, swingT: 0, swingCd: 0, hurtT: 0, mounted: false, cart: null,
      attrs: { STR: 10, VIT: 10, SPD: 10, ARM: 10, MAG: 10, LUK: 10 },
      level: 1, xp: 0, materials: {}, upgrades: new Set(),
      hook: null, hookCd: 0, formId: 'sprout', walkPhase: 0,
      rewards: new Set(), nightWeapons: new Set(), weapon: null, swingCount: 0, weaponLv: {}, skillLv: {}, gearLv: {},
    },
    questIdx: 0, questProgress: 0, questBase: 0, nightQuest: null, nightCount: 0, wasNight: false,
    stats: { chopped: 0, slain: 0, absorbed: 0, nightQuests: 0, discovered: new Set(['hearthollow']), rideMetres: 0, bosses: 0 },
    hookAim: { x: 0, y: 0, angle: -0.5, dist: 320, range: 460, active: false },
    currentBiome: 'meadow',
    particles: [], floaters: [], orbs: [], combo: 0, comboT: 0, toast: null, banner: null,
    cam: { x: start.x, y: start.y, zoom: 0.85, yaw: -0.35, pitch: 0.92, zoomF: 1 },
    shake: 0, muted: false, demo: false, unlockedGates: new Set(), gateWarnT: 0,
  };
};

AV.maxHp = p => 70 + p.attrs.VIT * 3 + (AV.hasReward(p, 'frostweave-cloak') ? 60 : 0);
AV.moveSpeed = p => (235 + p.attrs.SPD * 3.2)
  * (AV.hasReward(p, 'resin-boots') ? 1.08 : 1)
  * (AV.hasReward(p, 'phantom-step') ? 1 + AV.skillLevel(p, 'phantom-step') * 0.03 : 1);
// Per-hit damage: base + rarity growth slope (flat per weapon level,
// white ▲0.3 / blue ▲1.05 / purple ▲3.6 / gold ▲12), then form, quality,
// weapon type (🔨钝 x1.30 / 🪓斩 x1.00 / 🎯刺 x0.78), region attunement
// and the region's preferred-type bonus (+10%).
AV.axeDamage = (p, g) => (9 + p.attrs.STR * 0.9 + AV.weaponGrowth(p)) * AV.formFor(p).dmgMult
  * (g && AV.hasUpgrade(g, 'fang') ? 1.15 : 1)
  * AV.qualityMult(p.weapon) // ⬜x1.00 🟦x1.12 🟪x1.28 🟨x1.50
  * AV.weaponType(p.weapon).hit
  * AV.weaponMult(p, AV.biomeAt(p.x, p.y).id) // region attunement/counter/weakened
  * AV.typePrefMult(p, AV.biomeAt(p.x, p.y).id);
AV.swingInterval = (p, g) =>
  (g && AV.hasUpgrade(g, 'ember') ? 0.26 : 0.34) * AV.weaponType(p.weapon).cd;
AV.weaponDps = (p, g) => AV.axeDamage(p, g) / AV.swingInterval(p, g);
// Hypothetical DPS if the same build swung as another type (bag breakdown).
AV.typeDps = (p, g, typeId) => {
  const cur = AV.weaponType(p.weapon), t = AV.WEAPON_TYPES[typeId];
  return AV.weaponDps(p, g) * (t.hit / t.cd) / (cur.hit / cur.cd);
};
// Boss/warden phases: at 75/50/25% HP the ruler staggers 2.2s and takes
// +25% damage, so a 30-90s fight breathes instead of grinding.
const maybeStagger = (g, e) => {
  if (!e.boss && !e.nightWarden) return;
  const stage = e.hp <= e.maxHp * 0.25 ? 3 : e.hp <= e.maxHp * 0.5 ? 2
    : e.hp <= e.maxHp * 0.75 ? 1 : 0;
  if (stage > (e.phaseStage || 0) && e.hp > 0) {
    e.phaseStage = stage; e.staggerT = 2.2; e.chargeCd = Math.max(e.chargeCd || 0, 2.6);
    floater(g, e.x, e.y - 220, '💫 破防! +25%', '#ffd166', true);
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
  const mult = AV.specMult(p, e.attr);
  const gained = AV.gainFor(p, e, g);
  p.attrs[e.attr] += gained; // permanent, uncapped
  g.stats.absorbed += gained;
  g.stats.chopped++;
  if (e.beast) g.stats.slain++;
  const a = AV.attrById(e.attr);
  // Video teardown (Butcher Hero gameplay frames): kill payoff is ONE small
  // icon+N floater drifting up-left, no name plate, no centre toast; the
  // absorbed stat visibly flies into the hero as glowing orbs.
  floater(g, e.x - 26, e.y - 88, `${a.icon} +${gained}`, a.color, e.beast);
  g.combo = (g.comboT > 0 ? g.combo : 0) + 1; g.comboT = 2.5;
  if (g.combo > 0 && g.combo % 8 === 0)
    floater(g, p.x, p.y - 168, `🔥 x${g.combo}`, '#ffd166', true);
  const orbN = e.boss ? 16 : e.beast ? 8 : 5;
  for (let i = 0; i < orbN; i++)
    g.orbs.push({ x: e.x + (Math.random()-0.5)*70, y: e.y - 30 + (Math.random()-0.5)*50,
      z: 46 + Math.random()*46, vx: (Math.random()-0.5)*260, vy: -120 - Math.random()*160,
      delay: i * 0.045, t: 0, color: a.color, r: e.boss ? 9 : 6.5 });
  burst(g, e.x, e.y - 20, a.color, e.beast ? 18 : 12, 190);
  const meta = AV.KIND_META[e.kind];
  if (meta) {
    p.materials[meta.material] = (p.materials[meta.material] || 0) + 1;
    const up = AV.MATERIAL_UPGRADES.find(u => u.id === meta.material);
    if (up && p.materials[meta.material] >= up.need && !p.upgrades.has(up.id)) {
      p.upgrades.add(up.id);
      g.toast = { title: `⬆ ${up.name}`, sub: `${up.need}× ${up.id} · ${up.desc}`, t: 0 };
      floater(g, p.x, p.y - 150, up.name.toUpperCase() + '!', '#ffd166', true);
      if (audio.gate) audio.gate();
    }
  }
  // Night side quest: the warden drops its stronger quality weapon.
  if (e.nightWarden) {
    const w = AV.weaponDef(e.weaponId), q = AV.qualityOf(e.weaponId);
    if (!AV.hasWeapon(p, e.weaponId)) {
      p.nightWeapons.add(e.weaponId); p.weapon = e.weaponId; g.stats.nightQuests++;
      g.banner = { title: `${q.icon} ${w.icon} ${w.name.toUpperCase()}`, sub: `☾ ${q.label} ×${q.mult.toFixed(2)} · ⚔ 换上了`, t: 0 };
      floater(g, p.x, p.y - 190, `${q.icon} ${w.name.toUpperCase()}!`, q.color, true);
      burst(g, e.x, e.y - 40, q.color, 70, 360); g.shake = Math.min(11, g.shake + 5);
      if (audio.evolve) audio.evolve();
    }
    if (g.nightQuest && g.nightQuest.entityId === e.id) g.nightQuest = null;
  }
  // Boss reward: claimed once, announced big, changes real numbers.
  if (e.boss) {
    g.stats.bosses++;
    const boss = AV.bossById(e.bossId);
    if (boss && !AV.hasReward(p, boss.reward.id)) {
      p.rewards.add(boss.reward.id);
      if (boss.reward.type === 'weapon') p.weapon = boss.reward.id;
      if (boss.reward.attrBonus)
        for (const [k, v] of Object.entries(boss.reward.attrBonus)) p.attrs[k] += v;
      const tier = AV.BOSS_TIERS[boss.tier];
      g.banner = { title: `${tier.icon} ${boss.reward.icon} ${boss.reward.name.toUpperCase()}`,
        sub: `${boss.reward.desc} · ♛ ${AV.claimedBosses(p)}/15`, t: 0 };
      floater(g, p.x, p.y - 190, boss.reward.name.toUpperCase() + '!', '#ffd166', true);
      burst(g, e.x, e.y - 40, '#ffd166', 60, 340);
      burst(g, e.x, e.y - 40, AV.REGION_COLORS[boss.biome], 40, 260);
      g.shake = Math.min(11, g.shake + 5);
      if (audio.evolve) audio.evolve();
    } else if (boss) {
      floater(g, e.x, e.y - 150, `♛ ${boss.name} ✓`, '#ffe9b0', true);
    }
  }
  const newForm = AV.formFor(p);
  if (newForm.id !== p.formId) {
    p.formId = newForm.id;
    if (!e.boss) g.banner = { title: `🧬 ${newForm.name}`, sub: `⚡${AV.totalPower(p)} · ⚔×${newForm.dmgMult} · 🌵${newForm.thorns}`, t: 0 };
    if (audio.evolve) audio.evolve();
    burst(g, p.x, p.y - 60, '#ffd166', 46, 300);
  }
  AV.refreshGates(g, audio, floater);
  p.xp += (e.beast ? 14 : 8) * (AV.hasUpgrade(g, 'spore') ? 1.5 : 1);
  if (p.xp >= p.level * 60) { p.xp -= p.level * 60; p.level++; p.hp = AV.maxHp(p); floater(g, p.x, p.y - 110, `LEVEL ${p.level}!`, '#ffd166', true); }
  if (e.attr === 'VIT') p.hp = Math.min(AV.maxHp(p), p.hp + (AV.hasUpgrade(g, 'herb') ? 36 : 18));
  // Farming levels gear too: weapon / skill / gear XP from every absorb.
  for (const up of AV.grantFarmXp(p, e)) {
    const rb = AV.BOSSES.find(b => b.reward.id === up.id);
    const name = rb ? rb.reward.name : up.id;
    floater(g, p.x, p.y - 205, `${name} Lv${up.lv}!`, '#ffd166', true);
    if (up.kind === 'gear' && rb && rb.reward.attrBonus)
      for (const k of Object.keys(rb.reward.attrBonus)) p.attrs[k] += 2;
    burst(g, p.x, p.y - 50, '#ffd166', 26, 240);
    if (audio.evolve) audio.evolve();
  }
  audio.absorb(e.attr);
  AV.questEvent(g, e, audio);
};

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
        g.banner = { title: `☾ ${quest.warden}`, sub: `${q.icon} ${w.icon} ${w.name} · 🗺 已标 · ☀ 天亮前`, t: 0 };
      } else {
        g.banner = { title: `☾ 第 ${g.nightCount} 夜`, sub: `${rule.icon} ${rule.name} · 👀 别处也看看`, t: 0 };
      }
      if (audio.gate) audio.gate();
    } else if (!night && g.wasNight) {
      AV.endNightQuest(g);
      if (!g.toast) g.toast = { title: '☀ 天亮了', sub: '🐗 消停了', t: 0 };
    }
    g.wasNight = night;
  }
  g.weatherT -= dt;
  if (g.weatherT <= 0) {
    g.weatherT = 45 + Math.random() * 40;
    const biome = AV.biomeAt(p.x, p.y).id;
    g.weather = biome === 'frost' ? 'snow' : (Math.random() < 0.38 ? 'rain' : 'clear');
  }

  if (AV.hasUpgrade(g, 'timber')) p.hp = Math.min(AV.maxHp(p), p.hp + dt * 1.6);
  if (AV.hasReward(p, 'frost-armor')) p.hp = Math.min(AV.maxHp(p), p.hp + dt * (1.2 + AV.skillLevel(p, 'frost-armor') * 1.2));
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
        p.weapon = best;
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
  if (input.wheelDelta) { g.cam.zoomF = Math.max(0.55, Math.min(1.9, g.cam.zoomF * (input.wheelDelta < 0 ? 1.12 : 0.89))); input.wheelDelta = 0; }

  // --- movement: foot or trail cart, road bonus, pond drag, marsh slow ---
  const ax = input.axis();
  const moving = Math.hypot(ax.x, ax.y) > 0.05;
  let speed = AV.moveSpeed(p) * (p.mounted ? 1.85 : 1);
  const onRoad = AV.roadDist(p.x, p.y) < 62;
  if (onRoad) speed *= 1.22;
  if (AV.inPond(g.world, p.x, p.y) && !p.mounted) speed *= 0.55;
  if (g.weather === 'rain') speed *= 0.94;
  const accel = p.mounted ? 3.2 : 9;
  p.vx += (ax.x * speed - p.vx) * Math.min(1, accel * dt);
  p.vy += (ax.y * speed - p.vy) * Math.min(1, accel * dt);
  const ox = p.x, oy = p.y;
  let nx = Math.max(50, Math.min(AV.WORLD.w - 50, p.x + p.vx * dt));
  let ny = Math.max(50, Math.min(AV.WORLD.h - 50, p.y + p.vy * dt));
  const destBiome = AV.biomeAt(nx, ny).id;
  if (!AV.gateOpen(g, destBiome) && AV.biomeAt(ox, oy).id !== destBiome) {
    const gate = AV.gateFor(destBiome);
    nx = ox; ny = oy; p.vx *= -0.25; p.vy *= -0.25;
    if (g.gateWarnT <= 0) {
      g.gateWarnT = 1.6;
      floater(g, p.x, p.y - 170, '💪 还差点', '#ff5d5d', true);
      floater(g, p.x, p.y - 122, `🔒 ${gate.need} · 你 ${AV.totalPower(p)}`, '#ffffff', false);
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
      if (cart) { p.mounted = true; p.cart = cart; audio.mount(); floater(g, p.x, p.y - 90, '🛒 E 下车', '#ffd166', false); }
    }
  }

  // --- hook aim ring + pointer: hold F / right-click / HOOK, drag the
  // pointer inside the range circle, release to throw exactly there ---
  p.hookCd = Math.max(0, p.hookCd - dt);
  {
    const range = AV.hookRange(p, g);
    let gx = p.x + Math.cos(p.aim) * range * 0.72;
    let gy = p.y + Math.sin(p.aim) * range * 0.72;
    if (input.touchHook && input.hookDrag) {
      gx = p.x + input.hookDrag.dx * range; gy = p.y + input.hookDrag.dy * range;
    } else if (!g.demo && (input.mouseX || input.mouseY) && AV.screenToGround) {
      const gp = AV.screenToGround(g, view, input.mouseX, input.mouseY);
      gx = gp.x; gy = gp.y;
    }
    const dx = gx - p.x, dy = gy - p.y;
    const rawDist = Math.hypot(dx, dy);
    const dist = input.touchHook && input.hookDrag ? Math.max(110, range*(0.25+0.75*input.hookDrag.mag)) : Math.max(110, Math.min(range, rawDist || range * 0.72));
    const angle = rawDist > 24 ? Math.atan2(dy, dx) : p.aim;
    g.hookAim = { x: p.x + Math.cos(angle) * dist, y: p.y + Math.sin(angle) * dist,
                  angle, dist, range, active: !!input.hookAimHeld && !p.hook && !p.mounted };
    if (g.hookAim.active) p.aim = angle;
  }
  const wantHook = input.hookReleased;
  input.hookReleased = false; input.rightPressed = false;
  if (wantHook && !p.hook && p.hookCd <= 0 && !p.mounted) {
    p.hookCd = AV.hasReward(p, 'phantom-step') ? 0.85 - AV.skillLevel(p, 'phantom-step') * 0.09 : 0.85;
    const a = g.hookAim.angle;
    p.hook = { x: p.x, y: p.y, z: 62, vx: Math.cos(a) * 1080, vy: Math.sin(a) * 1080,
               state: 'out', target: null, t: 0, range: g.hookAim.range,
               maxDist: g.hookAim.dist + 46, travelled: 0 };
    audio.hook && audio.hook();
  }
  if (p.hook) {
    const hk = p.hook; hk.t += dt;
    if (hk.state === 'out') {
      hk.x += hk.vx * dt; hk.y += hk.vy * dt;
      hk.travelled = (hk.travelled || 0) + Math.hypot(hk.vx, hk.vy) * dt;
      let hit = null;
      for (const e of g.world.entities) {
        if (!e.alive) continue;
        if (Math.hypot(e.x - hk.x, e.y - hk.y) < e.r + 22) { hit = e; break; }
      }
      if (hit) {
        if (hit.boss) {
          // Too heavy to drag: the chain latches and reels YOU in for a bite.
          hk.state = 'bossbite'; hk.target = hit;
          floater(g, hit.x, hit.y - 190, '🎣 咬住了!', '#ffd166', true);
        } else if (hit.beast && !AV.hookCanDrag(p, hit)) {
          floater(g, hit.x, hit.y - 150, '💪 还差点', '#ff5d5d', true);
          floater(g, hit.x, hit.y - 104, `⚡${AV.entityPower(hit)} > 你 ${AV.totalPower(p)}`, '#ffffff', false);
          audio.denied && audio.denied(); g.shake = Math.min(8, g.shake + 3);
          hk.state = 'back';
        } else if (hit.beast) {
          hk.state = 'pull'; hk.target = hit; hit.hooked = true;
          floater(g, hit.x, hit.y - 140, '🎣 过来吧!', '#ffd166', true);
        } else {
          hk.state = 'grapple'; hk.target = hit; // rooted: pull yourself to it
        }
      } else if (hk.travelled > (hk.maxDist || hk.range)) hk.state = 'back';
    } else if (hk.state === 'pull' && hk.target && hk.target.alive) {
      const e = hk.target, d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
      e.x += (p.x - e.x) / d * 660 * dt; e.y += (p.y - e.y) / d * 660 * dt;
      e.z = Math.min(70, (e.z || 0) + 260 * dt);
      hk.x = e.x; hk.y = e.y; hk.z = 62 + (e.z || 0);
      if (d < 86) { // devour bite
        const weak = AV.isWeakToPlayer(p, e);
        const dmg = AV.axeDamage(p, g) * 2.3 * (e.staggerT > 0 ? 1.25 : 1) * (weak ? 1.6 : 1) * (p.weapon === 'nightfang-hook' ? 1.5 : AV.hasReward(p, 'fang-hook') ? 1.35 : 1);
        e.hp -= dmg; e.flash = 0.16; e.z = 0; e.hooked = false;
        floater(g, e.x, e.y - 120, weak ? `🎯 ${Math.round(dmg)}` : `🍖 ${Math.round(dmg)}`, '#ffd166', true);
        maybeStagger(g, e);
        burst(g, e.x, e.y - 30, AV.attrById(e.attr).color, 26, 240);
        audio.devour && audio.devour(); g.shake = Math.min(9, g.shake + 3.5);
        if (AV.hasReward(p, 'marsh-leech')) p.hp = Math.min(AV.maxHp(p), p.hp + dmg * (0.06 + AV.skillLevel(p, 'marsh-leech') * 0.04));
        if (e.hp <= 0) { e.alive = false; AV.startRespawn(e); AV.absorb(g, e, audio); }
        p.hook = null;
      }
    } else if (hk.state === 'bossbite' && hk.target && hk.target.alive) {
      const e = hk.target, d = Math.hypot(e.x - p.x, e.y - p.y) || 1;
      hk.x = e.x; hk.y = e.y; hk.z = 120;
      if (d > e.r + 74) { p.x += (e.x - p.x) / d * 780 * dt; p.y += (e.y - p.y) / d * 780 * dt; }
      else {
        const weak = AV.isWeakToPlayer(p, e);
        const dmg = AV.axeDamage(p, g) * 1.9 * (e.staggerT > 0 ? 1.25 : 1) * (weak ? 1.6 : 1) * (p.weapon === 'nightfang-hook' ? 1.5 : AV.hasReward(p, 'fang-hook') ? 1.35 : 1);
        e.hp -= dmg; e.flash = 0.16;
        floater(g, e.x, e.y - 170, weak ? `🎯 ${Math.round(dmg)}` : `🍖 ${Math.round(dmg)}`, '#ffd166', true);
        maybeStagger(g, e);
        burst(g, e.x, e.y - 40, AV.attrById(e.attr).color, 30, 260);
        audio.devour && audio.devour(); g.shake = Math.min(10, g.shake + 4);
        if (AV.hasReward(p, 'marsh-leech')) p.hp = Math.min(AV.maxHp(p), p.hp + dmg * (0.06 + AV.skillLevel(p, 'marsh-leech') * 0.04));
        if (e.hp <= 0) { e.alive = false; AV.startRespawn(e); AV.absorb(g, e, audio); }
        p.hook = null;
      }
    } else if (hk.state === 'grapple' && hk.target) {
      const e = hk.target, d = Math.hypot(e.x - p.x, e.y - p.y) || 1;
      hk.x = e.x; hk.y = e.y;
      if (d > 92) { p.x += (e.x - p.x) / d * 720 * dt; p.y += (e.y - p.y) / d * 720 * dt; }
      else p.hook = null;
    } else { // back
      const d = Math.hypot(p.x - hk.x, p.y - hk.y) || 1;
      hk.x += (p.x - hk.x) / d * 1150 * dt; hk.y += (p.y - hk.y) / d * 1150 * dt;
      if (d < 46 || hk.t > 1.4) p.hook = null;
    }
    if (p.hook && p.hook.t > 2.2) { if (p.hook.target) { p.hook.target.hooked = false; p.hook.target.z = 0; } p.hook = null; }
  }

  // --- axe swing: an arc in the aim direction; MAG widens it, LUK crits ---
  p.swingCd -= dt; p.swingT = Math.max(0, p.swingT - dt); p.hurtT = Math.max(0, p.hurtT - dt);
  const wantSwing = input.mouseDown || input.keys.Space || input.touchChop;
  if (wantSwing && p.swingCd <= 0 && !p.mounted) {
    p.swingCd = AV.swingInterval(p, g); p.swingT = 0.22; audio.swing();
    p.swingCount = (p.swingCount || 0) + 1;
    if (AV.hasReward(p, 'verdant-nova') && p.swingCount % 5 === 0) {
      burst(g, p.x, p.y - 30, '#8fe388', 46, 380);
      floater(g, p.x, p.y - 170, `✿ VERDANT NOVA Lv${AV.skillLevel(p, 'verdant-nova')}`, '#8fe388', true);
      g.shake = Math.min(10, g.shake + 4);
      for (const o of g.world.entities) {
        if (!o.alive) continue;
        if (Math.hypot(o.x - p.x, o.y - p.y) < 210 + AV.skillLevel(p, 'verdant-nova') * 40) {
          o.hp -= AV.axeDamage(p, g) * (0.9 + AV.skillLevel(p, 'verdant-nova') * 0.3); o.flash = 0.16;
          if (o.hp <= 0) { o.alive = false; AV.startRespawn(o); AV.absorb(g, o, audio); }
        }
      }
    }
    const reach = AV.swingReach(p, g);
    let hitAny = false;
    for (const e of g.world.entities) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d > reach + e.r) continue;
      let da = Math.atan2(e.y - p.y, e.x - p.x) - p.aim;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      if (Math.abs(da) > 1.25 && d > 60) continue;
      const critChance = p.attrs.LUK * 0.55 + (AV.hasUpgrade(g, 'resin') ? 8 : 0) + (AV.hasUpgrade(g, 'clover') ? 10 : 0)
        + (p.weapon === 'glacier-edge' ? 12 : p.weapon === 'aurora-edge' ? 16 : p.weapon === 'starfall-axe' ? 8 : 0) + (AV.hasReward(p, 'lantern-charm') ? 8 : 0);
      const crit = Math.random() * 100 < critChance;
      const weak = AV.isWeakToPlayer(p, e);
      const dmg = AV.axeDamage(p, g) * (crit ? 2.1 : 1) * (weak ? 1.6 : 1) * (e.staggerT > 0 ? 1.25 : 1) * (0.85 + Math.random() * 0.3);
      e.hp -= dmg; e.flash = 0.14; hitAny = true;
      if (p.weapon === 'venom-reaver' || p.weapon === 'moonbell-reaver') { e.dotT = 3; e.dotDps = Math.max(e.dotDps || 0, AV.axeDamage(p, g) * (p.weapon === 'moonbell-reaver' ? 0.5 : 0.35)); e.dotColor = '#7be495'; }
      if (p.weapon === 'magma-cleaver' || p.weapon === 'eclipse-cleaver') { e.dotT = 3; e.dotDps = Math.max(e.dotDps || 0, AV.axeDamage(p, g) * (p.weapon === 'eclipse-cleaver' ? 0.6 : 0.45)); e.dotColor = '#ff8a4a'; }
      if (p.weapon === 'glacier-edge' || p.weapon === 'aurora-edge') e.slowT = Math.max(e.slowT || 0, p.weapon === 'aurora-edge' ? 2.4 : 1.6);
      if (p.weapon === 'moonbell-reaver') p.hp = Math.min(AV.maxHp(p), p.hp + dmg * 0.05);
      if (AV.hasReward(p, 'marsh-leech')) p.hp = Math.min(AV.maxHp(p), p.hp + dmg * (0.02 + AV.skillLevel(p, 'marsh-leech') * 0.02));
      if (crit && (AV.hasReward(p, 'ember-meteor') || p.weapon === 'eclipse-cleaver')) {
        burst(g, e.x, e.y - 30, '#ff8a4a', 34, 320);
        floater(g, e.x, e.y - 130, `☄ METEOR Lv${AV.skillLevel(p, 'ember-meteor')}`, '#ff8a4a', true);
        for (const o of g.world.entities) {
          if (!o.alive || o === e) continue;
          if (Math.hypot(o.x - e.x, o.y - e.y) < 190) {
            o.hp -= AV.axeDamage(p, g) * (0.7 + AV.skillLevel(p, 'ember-meteor') * 0.3); o.flash = 0.14;
            if (o.hp <= 0) { o.alive = false; AV.startRespawn(o); AV.absorb(g, o, audio); }
          }
        }
      }
      floater(g, e.x, e.y - 58, crit ? `✦${Math.round(dmg)}` : `${Math.round(dmg)}`, crit ? '#ffd166' : weak ? '#ffe9b0' : '#ffffff', crit);
      maybeStagger(g, e);
      if (crit) audio.crit();
      burst(g, e.x, e.y - 24, AV.attrById(e.attr).color, crit ? 16 : 8, 150);
      if (e.hp <= 0) { e.alive = false; AV.startRespawn(e); AV.absorb(g, e, audio); }
    }
    if (hitAny) { audio.chop(); g.shake = Math.min(7, g.shake + 2.4); }
  }

  // Verdant Nova skill: every 5th swing blasts the whole ring around you.
  if (wantSwing && p.swingCd > 0.3) { /* swing just fired above */ }
  // (counted in the swing block via p.swingCount below)

  // --- beasts: wander, chase inside aggro range, bite with ARM mitigation ---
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
    if (!e.beast || e.hooked) continue;
    // Poison / burn from boss weapons.
    if (e.dotT > 0) {
      e.dotT -= dt; e.hp -= (e.dotDps || 0) * dt;
      if (Math.random() < dt * 6) burst(g, e.x, e.y - 40, e.dotColor || '#7be495', 3, 90);
      if (e.hp <= 0) { e.alive = false; AV.startRespawn(e); AV.absorb(g, e, audio); continue; }
    }
    e.slowT = Math.max(0, (e.slowT || 0) - dt);
    if (e.staggerT > 0) { e.staggerT -= dt; e.vx = 0; e.vy = 0; continue; } // 💫 broken guard
    const d = Math.hypot(p.x - e.x, p.y - e.y);
    e.biteCd -= dt;
    const nRule = e.boss ? null : AV.nightRule(g, AV.biomeAt(e.homeX, e.homeY).id);
    const home0 = AV.landmarkById('hearthollow');
    const inSafe = Math.hypot(p.x-(home0.x+60), p.y-(home0.y+150)) < 520;
    // 白天小怪温顺：近身才理你；夜晚才狂暴。出生安全区不仇恨。
    const dayAggro = e.hp < e.maxHp ? 300 : 145;
    const aggro = inSafe && !e.boss && !e.nightWarden ? 0 :
      (e.boss ? (e.tier === 'lord' ? 820 : e.tier === 'boss' ? 680 : 560) : e.nightWarden ? 620 : dayAggro)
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
      if (d < (e.boss ? e.r + 46 : 62) && e.biteCd <= 0 && p.hurtT <= 0) {
        e.biteCd = e.boss ? 1.3 : e.nightWarden ? 1.15 : 0.9; p.hurtT = 0.45;
        let dmg = Math.max(1, e.dmg * (nRule ? nRule.dmg : 1) - p.attrs.ARM * 0.22 - (AV.hasUpgrade(g, 'stone') ? 3 : 0)
          - (AV.hasReward(p, 'bramble-vest') ? 4 : 0) - (AV.hasReward(p, 'ember-scale') ? 3 : 0));
        if (AV.hasUpgrade(g, 'hide')) dmg *= 0.78;
        const thorns = AV.formFor(p).thorns + (AV.hasUpgrade(g, 'ore') ? 7 : 0) + (AV.hasReward(p, 'ember-scale') ? 10 : 0);
        if (AV.hasReward(p, 'frost-armor')) { e.slowT = Math.max(e.slowT || 0, 1.2 + AV.skillLevel(p, 'frost-armor') * 0.6); floater(g, e.x, e.y - 140, '❄ FROZEN', '#aee6ff', false); }
        if (thorns > 0) { e.hp -= thorns; e.flash = 0.14; floater(g, e.x, e.y - 96, `THORNS ${thorns}`, '#ff8a4a', false);
          if (e.hp <= 0) { e.alive = false; AV.startRespawn(e); AV.absorb(g, e, audio); continue; } }
        p.hp -= dmg; g.shake = Math.min(9, g.shake + 4); audio.bite();
        floater(g, p.x, p.y - 86, `-${Math.round(dmg)} HP`, '#ff5d5d', false);
        if (p.hp <= 0) { // wake up back at Hearthollow, attributes kept
          const home = AV.landmarkById('hearthollow');
          p.x = home.x + 60; p.y = home.y + 150; p.hp = AV.maxHp(p); p.mounted = false; p.cart = null;
          g.toast = { title: '💀→🏠', sub: '属性没丢，放心', t: 0 };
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
  for (const f of g.floaters) { f.t += dt; f.y -= 58 * dt; f.x += (f.vx || 0) * dt; }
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
  if (g.toast) { g.toast.t += dt; if (g.toast.t > 3.6) g.toast = null; }
  if (g.banner) { g.banner.t += dt; if (g.banner.t > 3.2) g.banner = null; }
  g.shake = Math.max(0, g.shake - dt * 26);

  // Camera: lead the player toward the aim so the route ahead is visible.
  const lead = 90;
  const tx = p.x + Math.cos(p.aim) * lead * 0.35, ty = p.y + Math.sin(p.aim) * lead * 0.35;
  g.cam.x += (tx - g.cam.x) * Math.min(1, 5 * dt);
  g.cam.y += (ty - g.cam.y) * Math.min(1, 5 * dt);
};
