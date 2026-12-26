
// ABSORB VALE — main.js
// Boot, the frame loop, screen flow (menu -> play -> map/pause -> victory
// settlement -> play again) and the staged ?shot= scenes used for the four
// submission screenshots. Shots are real renders of this same code with the
// hero placed mid-quest; nothing is composited.
'use strict';

const boot = () => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  const seed = Number.parseInt(params.get('seed') || '20261224', 10) || 20261224;
  const input = AV.createInput(canvas);
  const audio = AV.createAudio();
  let g = AV.newGame(seed);
  const view = { w: 1280, h: 720 };

  const resize = () => {
    const dpr = Math.min(matchMedia('(pointer: coarse)').matches ? 1.25 : 1.5, window.devicePixelRatio || 1);
    view.w = window.innerWidth; view.h = window.innerHeight;
    canvas.width = Math.round(view.w * dpr); canvas.height = Math.round(view.h * dpr);
    canvas.style.width = view.w + 'px'; canvas.style.height = view.h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Zoom so roughly 1500 world units span a desktop frame; phones see less
    // width but keep the hero and the chips readable.
    g.cam.zoomF = g.cam.zoomF || 1;
  };
  addEventListener('resize', resize);
  resize();

  const startRun = () => {
    // First start reuses the menu world (scene already built) — rebuilding
    // the whole 3D scene here was the enter-game freeze on phones.
    if (g.screen !== 'menu' || g.stats.absorbed > 0 || g.playTime > 0) g = AV.newGame(seed);
    else { const sp = AV.newGame(seed); g.player.x = sp.player.x; g.player.y = sp.player.y; g.cam.x = sp.cam.x; g.cam.y = sp.cam.y; g.camSet = false;
      g.cam.pitch = 1.0472; g.cam.yaw = 0; g.cam.zoomF = 1; }
    window.__game = g;
    g.screen = 'play'; g.statsOpen = false; g.cam.pitch = 1.0472; g.cam.yaw = 0; g.cam.zoomF = 1;
    g.cam.x = g.player.x; g.cam.y = g.player.y; g.camSet = true;
    resize();
    audio.unlock();
    // Landscape-first: on touch devices ask for fullscreen landscape
    // (best-effort — browsers may decline, portrait stays playable).
    try {
      if (window.matchMedia && matchMedia('(pointer: coarse)').matches
          && document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen()
          .then(() => screen.orientation && screen.orientation.lock
            && screen.orientation.lock('landscape').catch(() => {}))
          .catch(() => {});
      }
    } catch (e) { /* portrait fallback */ }
  };

  // --- staged screenshot scenes (real state, hero placed mid-quest) ---
  const stage = name => {
    g.demo = true;
    const p = g.player;
    const setAttrs = v => AV.ATTRS.forEach(a => { p.attrs[a.id] = v[a.id]; });
    if (name === 'cover') {
      // On the east road below Dawnspire: hero foreground, route running to
      // the named tower, attribute chips overhead, quest banner up top.
      g.screen = 'play'; g.questIdx = 4; g.dayT = 0.42; g.weather = 'clear';
      p.x = 1990; p.y = 1635; p.aim = 0.5; g.cam.x = 2145; g.cam.y = 1565; g.cam.zoomF = 1.12; g.camSet = true; p.angle = 0.5; p.face = 1; p.level = 7;
      setAttrs({ STR: 52, VIT: 42, SPD: 38, ARM: 36, MAG: 46, LUK: 28 }); p.formId = 'giant';
      p.upgrades = new Set(['timber','fang','crystal','resin']);
      p.rewards = new Set(['bramble-vest', 'bramble-axe', 'resin-boots', 'fang-hook', 'glacier-edge', 'magma-cleaver']);
      p.weapon = 'magma-cleaver'; p.weaponLv = { 'magma-cleaver': { lv: 4, xp: 0 } };
      AV.refreshGates(g, null, null);
      p.hp = AV.maxHp(p) * 0.86;
      ['hearthollow', 'windmill', 'dawnspire'].forEach(id => g.stats.discovered.add(id));
      g.stats.chopped = 96; g.stats.absorbed = 182;
      // A few neighbours close enough to show their chips in frame.
      const near = [[1660, 1380, 'oak'], [2330, 1300, 'crystal'], [1700, 1860, 'boar'], [2380, 1880, 'stone']];
      near.forEach(([x, y, kind], i) => {
        const e = g.world.entities.find(en => en.kind === kind && !en.staged);
        if (e) { e.staged = true; e.x = x; e.y = y; e.homeX = x; e.homeY = y; e.hp = e.maxHp * (i === 2 ? 0.55 : 1); }
      });
      g.floaters.push({ x: 1600, y: 1700, text: '⚔️ +6', color: '#ff7a59', big: true, t: 0.2, life: 2 });
      const boarE = g.world.entities.find(en => en.kind === 'boar' && en.staged);
      if (boarE) { boarE.x = 2180; boarE.y = 1745; boarE.z = 56; boarE.hooked = true; }
      // The Meadow lord in frame, hook aim ring + pointer locked onto it.
      const tusk = g.world.entities.find(en => en.bossId === 'meadow-boss');
      if (tusk) { tusk.x = 3050; tusk.y = 1500; tusk.homeX = tusk.x; tusk.homeY = tusk.y; }
      const lord = g.world.entities.find(en => en.bossId === 'meadow-lord');
      if (lord) {
        lord.x = 2360; lord.y = 1730; lord.homeX = lord.x; lord.homeY = lord.y;
        lord.hp = lord.maxHp * 0.72; lord.vx = -60; lord.vy = -30;
        const aimA = Math.atan2(lord.y - p.y, lord.x - p.x);
        p.aim = aimA; p.angle = aimA;
        g.hookAim = { x: lord.x, y: lord.y, angle: aimA,
          dist: Math.hypot(lord.x - p.x, lord.y - p.y), range: AV.hookRange(p, g), active: true };
        g.floaters.push({ x: 2320, y: 1620, text: '♛', color: '#ff5d8f', big: true, t: 0.15, life: 2 });
      }
      p.swingT = 0.12;
      // absorb orbs mid-flight into the hero (kill payoff, video style)
      for (let i = 0; i < 9; i++) g.orbs.push({ x: 2075 + i * 26, y: 1660 - i * 7,
        z: 52 + (i % 3) * 14, vx: 0, vy: 0, delay: 0, t: 0.3, color: '#ff7a59', r: 7 });
      AV.burst(g, 2075, 1620, '#ff7a59', 30, 260);
      AV.burst(g, 2180, 1700, '#ffd166', 22, 220);
      for (const pt of g.particles) pt.t = 0.18;
    } else if (name === 'map') {
      g.screen = 'map'; g.questIdx = 10; g.dayT = 0.45;
      p.x = 3220; p.y = 1180; p.aim = -1.2; p.level = 11;
      setAttrs({ STR: 48, VIT: 40, SPD: 38, ARM: 36, MAG: 44, LUK: 27 }); p.formId = 'giant'; AV.refreshGates(g, null, null);
      p.rewards = new Set(['bramble-vest','bramble-axe','resin-boots','fang-hook']); p.weapon = 'fang-hook';
      ['hearthollow', 'windmill', 'dawnspire', 'pinewatch', 'barrow', 'crystal', 'echoes']
        .forEach(id => g.stats.discovered.add(id));
    } else if (name === 'night') {
      // Frostmere Shrine at night in snowfall, lantern glow, frost wolves.
      g.screen = 'play'; g.questIdx = 12; g.dayT = 0.02; g.weather = 'snow';
      p.x = 3850; p.y = 880; p.aim = -0.7; g.cam.x = 4080; g.cam.y = 770; g.cam.zoomF = 0.92; g.camSet = true; p.angle = 2.05; p.face = 1; p.level = 14;
      setAttrs({ STR: 62, VIT: 54, SPD: 50, ARM: 48, MAG: 58, LUK: 34 }); p.formId = 'giant'; AV.refreshGates(g, null, null);
      p.hp = AV.maxHp(p) * 0.92;
      ['hearthollow', 'windmill', 'dawnspire', 'pinewatch', 'barrow', 'crystal', 'echoes', 'frostshrine']
        .forEach(id => g.stats.discovered.add(id));
      p.rewards = new Set(['bramble-vest','bramble-axe','verdant-nova','resin-boots','fang-hook','phantom-step','lantern-charm','venom-reaver','glacier-edge']);
      p.weapon = 'glacier-edge'; p.weaponLv = { 'glacier-edge': { lv: 3, xp: 0 } };
      g.wasNight = true; g.nightCount = 3;
      AV.startNightQuest(g, 'frost', true);
      const warden = g.world.entities.find(en => en.nightWarden && en.biome === 'frost');
      if (warden) { warden.x = 4380; warden.y = 900; warden.homeX = warden.x; warden.homeY = warden.y; warden.hp = warden.maxHp * 0.68; }
      g.toast = { title: '☾ Aurora Warden', sub: '🟨 🌌 Aurora Edge · ☀ before dawn', t: 0.6 };
      const frostLord = g.world.entities.find(en => en.bossId === 'frost-lord');
      if (frostLord) { frostLord.x = 4460; frostLord.y = 760; frostLord.homeX = frostLord.x; frostLord.homeY = frostLord.y; frostLord.hp = frostLord.maxHp * 0.85; }
      g.hookAim = { x: 4460, y: 760, angle: Math.atan2(760 - p.y, 4460 - p.x),
        dist: Math.hypot(4460 - p.x, 760 - p.y), range: AV.hookRange(p, g), active: true };
      p.aim = g.hookAim.angle;
      const near = [[4020, 800, 'frostwolf'], [4480, 820, 'iceshard'], [3900, 1060, 'pine'], [4400, 1040, 'crystal']];
      near.forEach(([x, y, kind]) => {
        const e = g.world.entities.find(en => en.kind === kind && !en.staged);
        if (e) { e.staged = true; e.x = x; e.y = y; e.homeX = x; e.homeY = y; }
      });
      g.toast = { title: '☾ Aurora Warden', sub: '🟨 🌌 Aurora Edge · ☀ before dawn', t: 0.6 };
    } else if (name === 'victory') {
      g.screen = 'victory'; g.questIdx = 18; g.dayT = 0.66; g.weather = 'clear';
      p.x = 4450; p.y = 3100; p.aim = -1.4; p.level = 19;
      setAttrs({ STR: 84, VIT: 72, SPD: 66, ARM: 64, MAG: 78, LUK: 45 }); p.formId = 'giant';
      p.upgrades = new Set(AV.MATERIAL_UPGRADES.map(u => u.id)); AV.refreshGates(g, null, null);
      p.rewards = new Set(AV.BOSSES.map(b => b.reward.id));
      p.nightWeapons = new Set(AV.NIGHT_QUESTS.map(q => q.weapon)); p.weapon = 'eclipse-cleaver';
      g.stats.bosses = 15;
      AV.LANDMARKS.forEach(l => g.stats.discovered.add(l.id));
      g.stats.chopped = 214; g.stats.slain = 37; g.stats.absorbed = 349; g.playTime = 1732;
    } else if (name === 'knight') {
      // Far view over the camp: the eight knight panoply chests scattered
      // round the spawn, gold beams up, village and road behind.
      g.screen = 'play'; g.questIdx = 0; g.dayT = 0.44; g.weather = 'clear';
      p.x = 820; p.y = 2565; p.aim = -Math.PI / 2; p.angle = -Math.PI / 2; p.face = 1; p.level = 3;
      g.cam.x = 820; g.cam.y = 2405; g.cam.zoomF = 0.78; g.camSet = true;
      setAttrs({ STR: 22, VIT: 18, SPD: 16, ARM: 20, MAG: 14, LUK: 12 });
      g.toast = { title: '🗝 Knight gear chests x8', sub: 'scattered around camp · walk up to open', icon: 'chest', t: 0.4 };
    } else if (name === 'mountain') {
      // Boundary ranges: hero on the north road, layered ridges behind.
      g.screen = 'play'; g.questIdx = 4; g.dayT = 0.42; g.weather = 'clear';
      p.x = 2600; p.y = 920; p.aim = -Math.PI / 2; p.angle = -Math.PI / 2; p.face = 1; p.level = 7;
      g.cam.x = 2600; g.cam.y = 880; g.cam.zoomF = 0.62; g.cam.pitchOverride = 0.38; g.camSet = true;
      setAttrs({ STR: 40, VIT: 34, SPD: 30, ARM: 30, MAG: 36, LUK: 22 });
    } else if (name === 'bag' || name === 'bagdetail') {
      g.screen = 'bag'; g.questIdx = 6; g.dayT = 0.45; g.weather = 'clear';
      p.x = 2400; p.y = 1700; p.aim = 0.4; p.level = 9;
      setAttrs({ STR: 46, VIT: 38, SPD: 34, ARM: 32, MAG: 42, LUK: 26 }); AV.refreshGates(g, null, null);
      p.rewards = new Set(['bramble-vest','bramble-axe','resin-boots','fang-hook','verdant-nova','phantom-step']);
      p.weapon = 'fang-hook'; p.weaponLv = { 'fang-hook': { lv: 5, xp: 0 }, 'bramble-axe': { lv: 3, xp: 0 } };
      p.hp = AV.maxHp(p) * 0.9;
      if (name === 'bagdetail') g.bagDetail = true;
    } else { // menu
      g.screen = 'menu'; g.dayT = 0.4;
      p.x = 1500; p.y = 1820; p.aim = -0.5;
    }
    if (!g.camSet) { g.cam.x = p.x; g.cam.y = p.y - 40; }
    resize();
  };
  if (shot) stage(shot);

  const draw = () => {
    ctx.clearRect(0, 0, view.w, view.h);
    AV.drawWorld(ctx, g, view);
    if(g.loading) return;
    if (g.screen === 'menu') AV.drawMenu(ctx, g, view);
    else if (g.screen === 'map') AV.drawMapScreen(ctx, g, view);
    else if (g.screen === 'victory') AV.drawVictory(ctx, g, view);
    else if (g.screen === 'bag') { AV.drawHud(ctx, g, view); AV.drawBag(ctx, g, view); }
    else {
      AV.drawHud(ctx, g, view);
      if (g.statsOpen && AV.drawStatsOverlay) AV.drawStatsOverlay(ctx, g, view);
      if (g.screen === 'paused') AV.drawPaused(ctx, g, view);
      if (g.screen === 'play') AV.drawTouch(ctx, g, view);
    }
  };

  if (shot) {
    let frames = 0;
    const shotFrame = () => {
      g.time += 1 / 60;
      draw();
      if (++frames < 30 || g.loading) requestAnimationFrame(shotFrame);
      else window.__shotReady = true;
    };
    requestAnimationFrame(shotFrame);
    window.__game = g;
    return;
  }

  let last = performance.now();
  const frame = now => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    if (g.screen === 'menu') {
      g.time += dt;
      // Title showcase: hero posed front and centre under a low cinematic camera.
      const hp0 = g.player;
      hp0.x = 820; hp0.y = 2500; hp0.vx = 0; hp0.vy = 0; hp0.scaleMult = 1;
      hp0.aim = Math.PI / 2; hp0.angle = Math.PI / 2 + Math.sin(g.time * 0.7) * 0.07;
      g.dayT = 0.42;
      g.cam.yaw = 0; g.cam.pitch = 0.32; g.cam.menuMode = true;
      g.cam.x = hp0.x; g.cam.y = hp0.y;
      // Start pressed while the world is still building is queued, not
      // dropped: the run begins the moment loading finishes.
      if (input.consume('Enter') || input.consume('Space')) g.wantStart = true;
      if (g.wantStart && !g.loading) { g.wantStart = false; startRun(); }
      g.cam.menuMode = true;
      canvas.onclick = e => {
        if (AV.touchButtonAt(e.clientX, e.clientY, view.w, view.h) === 'start') {
          if (g.loading) g.wantStart = true; else startRun();
        }
      };
    } else if (g.screen === 'bag') {
      g.time += dt;
      if (input.consume('KeyB') || input.consume('KeyI') || input.consume('Escape') || input.consume('Enter')) g.screen = 'play';
      if (input.hudAction) { const a = input.hudAction; input.hudAction = null;
        if (a === 'close') { if (g.bagDetail) g.bagDetail = false; else g.screen = 'play'; }
        else if (a === 'info') g.bagDetail = !g.bagDetail;
        else if (a.startsWith('slot')) {
          const idx = Number(a.slice(4)), wid = AV.ownedWeapons(g.player)[idx];
          const p = g.player;
          if (wid) {
            let sl = Number.isInteger(p.equipTargetSlot) ? p.equipTargetSlot : (p.activeSlot || 0);
            if (sl < 0 || sl >= (p.unlockedSlots || 1)) sl = 0;
            p.equip[sl] = wid; p.activeSlot = sl; p.weapon = wid; p.equipTargetSlot = null;
            g.toast = { title: AV.weaponDef(wid).name, sub: `Equipped to Orbit Slot ${sl + 1}`, icon: AV.iconKeyForWeapon(wid), t: 0 };
            g.screen = 'play';
          }
        } }
    } else if (g.screen === 'play') {
      canvas.onclick = null;
      if (input.hudAction) { const a = input.hudAction; input.hudAction = null;
        if (a === 'bag') { g.screen = 'bag'; g.player.equipTargetSlot = g.player.activeSlot || 0; }
        else if (a === 'map') g.screen = 'map';
        else if (a === 'pause') g.screen = 'paused';
        else if (a === 'stats' || a === 'trophy') g.statsOpen = !g.statsOpen;
        else if (a.startsWith('slot')) {
          const sl = Number(a.slice(4)), p = g.player;
          if (sl < (p.unlockedSlots || 1)) { p.activeSlot = sl; p.equipTargetSlot = sl; g.screen = 'bag'; }
          else { const need = AV.SLOT_UNLOCK_KILLS[sl] || 0;
            g.toast = { title: 'Locked Weapon Slot', sub: `Chop ${need} targets to unlock (${g.stats.chopped || 0}/${need})`, icon: 'lock', t: 0 }; }
        } }
      else if (g.statsOpen) {
        g.time += dt;
        if (input.consume('Escape') || input.consume('KeyC') || input.consume('KeyP') || input.consume('Space') || input.consume('Enter')) g.statsOpen = false;
        canvas.onclick = e => {
          // close button drawn at top-right of stats card, or click outside card
          const w = view.w, h = view.h, cw = Math.min(560, w - 32), ch = Math.min(520, h - 40);
          const cx = w / 2 - cw / 2, cy = h / 2 - ch / 2;
          if (e.clientX < cx || e.clientX > cx + cw || e.clientY < cy || e.clientY > cy + ch ||
              (e.clientX > cx + cw - 48 && e.clientY < cy + 48)) { g.statsOpen = false; canvas.onclick = null; }
        };
      }
      else {
        canvas.onclick = null;
        if (input.consume('KeyB') || input.consume('KeyI')) { g.screen = 'bag'; g.player.equipTargetSlot = g.player.activeSlot || 0; }
        else if (input.consume('KeyC')) g.statsOpen = true;
        else if (input.consume('KeyM')) g.screen = 'map';
        else if (input.consume('KeyP') || input.consume('Escape')) g.screen = 'paused';
        else if (input.consume('KeyN')) g.muted = audio.toggleMute();
        else AV.update(g, input, dt, audio, view);
      }
    } else if (g.screen === 'map') {
      g.time += dt;
      if (input.consume('KeyM') || input.consume('Escape') || input.consume('Enter')) g.screen = 'play';
    } else if (g.screen === 'paused') {
      g.time += dt;
      if (input.consume('KeyP') || input.consume('Escape') || input.consume('Enter')) g.screen = 'play';
      if (input.consume('KeyM')) g.screen = 'map';
    } else if (g.screen === 'victory') {
      g.time += dt;
      if (input.consume('Enter') || input.consume('Space')) startRun();
    }
    g.__stick = input.stick;
    // A throwing draw (WebGL hiccup on a phone) must never kill the loop:
    // a dead loop leaves the menu button and Enter permanently unanswered.
    try { draw(); } catch (err) {
      if (!g.__drawErr) { g.__drawErr = true; console.error('draw', err); }
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  window.__game = g;
  if(params.get('autostart')) startRun();
};
new Promise(res=>{const t0=Date.now();const chk=()=>{if(AV.drawWorld)return res(true);if(Date.now()-t0>7000)return res(false);setTimeout(chk,50);};chk();}).then(ok=>{
  if(!ok && !AV.drawWorld){ AV.drawWorld=AV.drawWorldFallback; }
  const L=document.getElementById('loading'); if(L && !AV.drawWorld) L.style.display='none';
  boot();
});

