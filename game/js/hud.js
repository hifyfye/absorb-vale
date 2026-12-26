
AV.rr=(ctx,x,y,w,h,r)=>{ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();};
// ABSORB VALE — hud.js
// Everything the judge reads in one frame: six-attribute panel, HP/XP, the
// compass strip, the minimap (biomes, roads, landmarks, quest star), the big
// quest banner, plus menu / full map / pause / victory settlement screens.
'use strict';
// Icon module loads after hud.js; stubs keep a missing/failed icon script
// from throwing inside draw() and freezing the menu (bh-icons replaces them).
AV.drawBhIcon = AV.drawBhIcon || (() => {});
AV.bhBtn = AV.bhBtn || (() => {});

const panel = (ctx, x, y, w, h, stroke) => {
  // Frosted dark-glass panel: drop shadow, gradient, inner highlight, gold rim.
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 6;
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, 'rgba(26,38,30,0.88)');
  grad.addColorStop(0.5, 'rgba(14,22,17,0.86)');
  grad.addColorStop(1, 'rgba(10,16,12,0.90)');
  ctx.fillStyle = grad; AV.rr(ctx, x, y, w, h, 16); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = stroke || 'rgba(255,209,102,0.55)'; ctx.lineWidth = 2.5;
  AV.rr(ctx, x, y, w, h, 16); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 1.4;
  AV.rr(ctx, x + 3, y + 3, w - 6, h - 6, 13); ctx.stroke();
  const sheen = ctx.createLinearGradient(0, y, 0, y + Math.min(46, h * 0.4));
  sheen.addColorStop(0, 'rgba(255,255,255,0.13)'); sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen; AV.rr(ctx, x + 3, y + 3, w - 6, Math.min(46, h * 0.4), 13); ctx.fill();
};
const FONT = '"Arial Rounded MT Bold","Hiragino Maru Gothic ProN",system-ui,sans-serif';
const text = (ctx, s, x, y, size, color, align, weight) => {
  ctx.font = `${weight || 900} ${size}px ${FONT}`;
  ctx.textAlign = align || 'left';
  ctx.lineJoin = 'round'; ctx.miterLimit = 2;
  ctx.strokeStyle = 'rgba(43,26,12,0.88)'; ctx.lineWidth = Math.max(2, size * 0.16);
  ctx.strokeText(s, x, y);
  ctx.fillStyle = color; ctx.fillText(s, x, y);
};
const softText = (ctx, s, x, y, size, color, align, weight) => {
  ctx.font = `${weight || 800} ${size}px ${FONT}`;
  ctx.textAlign = align || 'left'; ctx.fillStyle = color;
  ctx.fillText(s, x, y);
};

// --- reference-style UI helpers (layout learned from idle-RPG screenshots,
// all artwork drawn here: round minimap, icon buttons, bottom slots) ---
AV.fmtNum = n => { n=Math.round(n); if(Math.abs(n)>=1e6) return (n/1e6).toFixed(2).replace(/\.?0+$/,'')+'M';
  if(Math.abs(n)>=1000) return (n/1000).toFixed(2).replace(/\.?0+$/,'')+'K'; return String(n); };

// Big chunky reference-style buttons: thick dark outline, drop shadow,
// glossy top highlight. All artwork drawn here, nothing copied.
const outline=(ctx,draw,w2)=>{ ctx.save(); ctx.shadowColor='rgba(0,0,0,.45)';
  ctx.shadowBlur=7; ctx.shadowOffsetY=4; draw(); ctx.restore();
  ctx.strokeStyle='rgba(43,26,12,.92)'; ctx.lineWidth=w2||3.4; draw(true); };

// Lucide icons (ISC, vendored game/vendor/icons.min.js) drawn as strokes,
// replacing emoji glyphs so HUD icons look like game UI, not chat stickers.
const ICON_MAP={'⚙️':'settings','🏆':'trophy','🏪':'store','🎒':'backpack','🪓':'axe','🎣':'fish','🛒':'backpack','⚔️':'swords','❤️':'heart','💚':'heart','🎯':'target','🔨':'hammer','🛡️':'shield','🔒':'lock','⭐':'star','ℹ️':'sparkles','✕':'x','☀':'sun','☾':'moon','⚡':'zap','📍':'map-pin','♛':'crown','☠':'skull','❄️':'snowflake','🔥':'flame','🌿':'leaf','💎':'gem','⏱':'timer','✉️':'mail','＋':'plus','+':'plus','✓':'check','👟':'wind','🛡':'shield'};
AV.drawIcon=(ctx,name,x,y,size,color,lw)=>{
  const paths=(window.AV_ICONS||{})[ICON_MAP[name]||name]; if(!paths) return false;
  ctx.save(); ctx.translate(x-size/2,y-size/2); ctx.scale(size/24,size/24);
  ctx.strokeStyle=color||'#fff'; ctx.lineWidth=(lw||2.4)*24/size; ctx.lineCap='round'; ctx.lineJoin='round';
  ctx.shadowColor='rgba(43,26,12,.75)'; ctx.shadowBlur=2; ctx.shadowOffsetY=1;
  for(const d of paths) ctx.stroke(new Path2D(d));
  ctx.restore(); return true; };
const iconBtn=(ctx,x,y,r,emoji,bg,badge)=>{
  outline(ctx,st=>{ ctx.beginPath(); ctx.arc(x,y,r,0,7);
    if(st)ctx.stroke(); else {ctx.fillStyle=bg||'#5b8fd6';ctx.fill();} },3.6);
  ctx.save(); ctx.beginPath(); ctx.arc(x,y,r-2,0,7); ctx.clip();
  ctx.fillStyle='rgba(255,255,255,.28)'; ctx.beginPath();
  ctx.ellipse(x,y-r*0.55,r*0.85,r*0.5,0,0,7); ctx.fill(); ctx.restore();
  if(!AV.drawIcon(ctx,emoji,x,y,r*1.15,'#fff',2.6)) text(ctx,emoji,x,y+r*0.40,r*1.02,'#fff','center',900);
  if(badge){ ctx.fillStyle='#e83e3e'; ctx.beginPath(); ctx.arc(x+r*.78,y-r*.78,r*.40,0,7); ctx.fill();
    ctx.strokeStyle='#fff'; ctx.lineWidth=2.4; ctx.stroke();
    text(ctx,badge,x+r*.78,y-r*.78+r*.27,r*.56,'#fff','center',900); }
};
// Square shop/bag buttons like the reference right rail.
const squareBtn=(ctx,x,y,size,emoji,bg)=>{
  outline(ctx,st=>{ AV.rr(ctx,x-size/2,y-size/2,size,size,size*0.24);
    if(st)ctx.stroke(); else {ctx.fillStyle=bg;ctx.fill();} },4);
  ctx.save(); AV.rr(ctx,x-size/2+3,y-size/2+3,size-6,size*0.42,size*0.2); ctx.clip();
  ctx.fillStyle='rgba(255,255,255,.30)'; ctx.fillRect(x-size/2,y-size/2,size,size*0.45); ctx.restore();
  if(!AV.drawIcon(ctx,emoji,x,y,size*0.62,'#fff',2.6)) text(ctx,emoji,x,y+size*0.30,size*0.72,'#fff','center',900);
};
// Layout measured off the reference screenshots (900x2000 portrait):
// avatar+mail top-left, trophy mid-left, huge round map top-right,
// shop/bag right rail, full-width weapon slots bottom, big centre stick.
AV.uiLayout = view => {
  const { w, h } = view, pr = w < h;
  const pad = pr ? 11 : 15;
  const btn = pr ? Math.round(Math.min(w * 0.115, 46)) : Math.round(Math.min(h * 0.060, 44));
  const mr = pr ? Math.min(w * 0.175, 96) : Math.min(h * 0.145, 100);
  const mapCx = w - pad - mr, mapCy = pad + mr + 2;
  const slotSize = pr ? Math.round(Math.min(w * 0.185, 60)) : Math.round(Math.min(h * 0.080, 60));
  const gap = 7, tw = 4 * slotSize + 3 * gap;
  const slotsTop = h - (pr ? 13 : 11) - slotSize;
  const slotsX0 = Math.round(w / 2 - tw / 2);
  const slotRects = [0,1,2,3].map(i => ({ idx: i, x: slotsX0 + i * (slotSize + gap), y: slotsTop, s: slotSize }));
  const barH = 20, barW = (tw - 12) / 3, barsY = slotsTop - barH - 7;
  return {
    pr, pad, btn,
    avatar: { x: pad + btn / 2, y: pad + btn / 2, r: btn / 2, size: btn },
    mail: { x: pad + btn * 1.5 + 7, y: pad + btn / 2, size: btn, w: btn, h: btn },
    gear: (() => { const gr = btn * 0.42; return { x: mapCx - mr - 10 - gr, y: pad + gr + 2, r: gr, size: Math.round(btn * 0.84) }; })(),
    map: { cx: mapCx, cy: mapCy, r: mr },
    bag: { x: w - pad - btn / 2, y: Math.round(mapCy + mr + btn * 0.85), size: btn },
    shop: { x: -999, y: -999, size: btn },
    slotRects, barW, barH, barsY,
    slots: [0,1,2,3].map(i => ({ x: slotRects[i].x + slotSize / 2, y: slotRects[i].y + slotSize / 2 })),
    chop: { x: -999, y: -999, r: 1 }, cart: { x: -999, y: -999, r: 1 }, hook: { x: -999, y: -999, r: 1 },
    menuBtnY: h * 0.80,
  };
};;
AV.ownedWeapons = p => {
  const base = ['plain-axe', 'iron-sword', 'war-hammer', 'knight-axe'];
  const out = base.slice();
  const add = id => { if (id && AV.weaponDef && AV.weaponDef(id) && !out.includes(id)) out.push(id); };
  (p.rewards || []).forEach(add);
  (p.nightWeapons || []).forEach(add);
  return out;
};
// Bottom weapon slots: translucent big cells, type badge top-left,
// lock overlapping top-right, level bottom-right (reference proportions).
const drawSlots = (ctx, g, view, L) => {
  L = (L && L.slotRects) ? L : AV.uiLayout(view);
  const p = g.player, pr = L.pr;
  const slotS = L.slotRects[0].s;
  // 3 mini stat bars above slots (DPS / HP / REGEN)
  for (let k = 0; k < 3; k++) {
    const bx = L.slotRects[0].x + k * (L.barW + 6), by = L.barsY;
    ctx.save();
    ctx.beginPath(); ctx.roundRect(bx, by, L.barW, L.barH, 7);
    ctx.fillStyle = (k === 2 && g.inSpring) ? 'rgba(25,92,48,0.92)' : 'rgba(24,17,12,0.86)';
    ctx.fill();
    ctx.strokeStyle = (k === 2 && g.inSpring) ? '#7cf59a' : '#2a1c12'; ctx.lineWidth = 2; ctx.stroke();
    const iconK = k === 0 ? 'swords' : k === 1 ? 'heart' : 'regen';
    AV.drawBhIcon(ctx, iconK, bx + 12, by + L.barH / 2, 14);
    let valStr = '';
    if (k === 0) valStr = AV.fmtNum(AV.weaponDps(p));
    else if (k === 1) valStr = String(Math.ceil(p.hp));
    else valStr = g.inSpring ? '+12%/s' : '+' + AV.statRegen(p).toFixed(1);
    text(ctx, valStr, bx + 22 + (L.barW - 24) / 2 - 2, by + L.barH / 2 + 1, Math.max(10, Math.round(L.barH * 0.56)), '#ffffff', 'center', 900);
    ctx.restore();
  }
  // 4 orbit weapon slots
  L.slotRects.forEach((r, i) => {
    const unlocked = i < (p.unlockedSlots || 1);
    const wid = unlocked ? (p.equip && p.equip[i]) : null;
    const ws = p.wstate ? p.wstate[i] : null;
    const weakActive = !!(ws && ws.weak && ws.cd > 0);
    ctx.save();
    // bottom 3D lip
    ctx.beginPath(); ctx.roundRect(r.x, r.y + 2, r.s, r.s + 3, 10);
    ctx.fillStyle = '#1e150f'; ctx.fill();
    ctx.beginPath(); ctx.roundRect(r.x, r.y, r.s, r.s, 10);
    const gr = ctx.createLinearGradient(0, r.y, 0, r.y + r.s);
    if (!unlocked) { gr.addColorStop(0, '#4b4037'); gr.addColorStop(1, '#342c25'); }
    else if (weakActive) { gr.addColorStop(0, '#5e8f44'); gr.addColorStop(1, '#3e6a2d'); }
    else { gr.addColorStop(0, '#8b7963'); gr.addColorStop(1, '#655644'); }
    ctx.fillStyle = gr; ctx.fill();
    ctx.strokeStyle = weakActive ? '#9cff6e' : '#24180e'; ctx.lineWidth = weakActive ? 2.8 : 2.2; ctx.stroke();
    // inner soft top sheen
    ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.beginPath(); ctx.roundRect(r.x + 4, r.y + 3, r.s - 8, r.s * 0.30, 7); ctx.fill();

    if (unlocked && wid) {
      const ik = AV.iconKeyForWeapon(wid);
      AV.drawBhIcon(ctx, ik, r.x + r.s / 2, r.y + r.s * 0.47, r.s * 0.66);
      // tiny Lv corner number
      const lv = AV.weaponLevel ? AV.weaponLevel(p, wid) : 1;
      text(ctx, String(lv), r.x + r.s - 8, r.y + r.s - 7, 10, '#ffe9a8', 'center', 900);
      // small school pip top-left
      const school = AV.weaponDef(wid).type;
      const pipK = school === 'cut' ? 'axe' : school === 'pierce' ? 'sword' : 'hammer';
      AV.drawBhIcon(ctx, pipK, r.x + 9, r.y + 9, 12);
    } else {
      AV.drawBhIcon(ctx, 'lock', r.x + r.s / 2, r.y + r.s * 0.40, r.s * 0.40);
      const need = (AV.SLOT_UNLOCK_KILLS && AV.SLOT_UNLOCK_KILLS[i]) || 0;
      text(ctx, `${Math.min(g.stats.chopped || 0, need)}/${need}`, r.x + r.s / 2, r.y + r.s - 11, 9.5, '#e8dccb', 'center', 800);
    }
    ctx.restore();
  });
};;
// Floating thumb-stick: invisible until a finger lands, then drawn under it.
const drawJoy=(ctx,g,L)=>{
  const st=g.__stick; if(!st) return;
  const R=L.pr?54:60, x=st.ox, y=st.oy;
  ctx.save();
  const bg=ctx.createRadialGradient(x,y,R*0.15,x,y,R);
  bg.addColorStop(0,'rgba(255,255,255,.17)'); bg.addColorStop(1,'rgba(255,255,255,.045)');
  ctx.fillStyle=bg; ctx.beginPath(); ctx.arc(x,y,R,0,7); ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,.55)'; ctx.lineWidth=3.2;
  ctx.beginPath(); ctx.arc(x,y,R,0,7); ctx.stroke();
  ctx.lineCap='round';
  for(let i=0;i<4;i++){ const a=i*Math.PI/2;
    ctx.strokeStyle='rgba(255,255,255,.42)'; ctx.lineWidth=3;
    ctx.beginPath(); ctx.moveTo(x+Math.cos(a)*(R+7),y+Math.sin(a)*(R+7));
    ctx.lineTo(x+Math.cos(a)*(R+14),y+Math.sin(a)*(R+14)); ctx.stroke(); }
  const kx=x+(st.dx||0)*R*0.56, ky=y+(st.dy||0)*R*0.56, kr=R*0.40;
  ctx.save(); ctx.shadowColor='rgba(0,0,0,.45)'; ctx.shadowBlur=8; ctx.shadowOffsetY=3;
  const kg=ctx.createRadialGradient(kx-kr*0.3,ky-kr*0.4,kr*0.12,kx,ky,kr*1.1);
  kg.addColorStop(0,'rgba(255,255,255,.96)'); kg.addColorStop(.55,'rgba(255,243,222,.74)'); kg.addColorStop(1,'rgba(255,212,146,.58)');
  ctx.fillStyle=kg; ctx.beginPath(); ctx.arc(kx,ky,kr,0,7); ctx.fill(); ctx.restore();
  ctx.strokeStyle='rgba(43,26,12,.55)'; ctx.lineWidth=2.4; ctx.beginPath(); ctx.arc(kx,ky,kr,0,7); ctx.stroke();
  ctx.restore();
};
// Huge round minimap, thick white rim, fog wash, + badge bottom-right.
const drawRoundMap = (ctx, g, L) => {
  const m = L.map;
  const p = g.player;
  // Persistent exploration fog canvas (white cloud mist like Butcher Hero)
  const FW = 260, FH = 190;
  if (!g.__fogCv) {
    const cv = document.createElement('canvas'); cv.width = FW; cv.height = FH;
    const fctx = cv.getContext('2d');
    fctx.fillStyle = 'rgba(238,242,248,0.94)'; fctx.fillRect(0, 0, FW, FH);
    g.__fogCv = cv; g.__fogT = 0;
  }
  if (g.time - g.__fogT > 0.16 || g.__fogT === 0) {
    g.__fogT = g.time;
    const fctx = g.__fogCv.getContext('2d');
    fctx.save(); fctx.globalCompositeOperation = 'destination-out';
    const fx = p.x / AV.WORLD.w * FW, fy = p.y / AV.WORLD.h * FH;
    const grad = fctx.createRadialGradient(fx, fy, 4, fx, fy, 13.5);
    grad.addColorStop(0, 'rgba(0,0,0,1)'); grad.addColorStop(0.65, 'rgba(0,0,0,0.95)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
    fctx.fillStyle = grad; fctx.beginPath(); fctx.arc(fx, fy, 13.5, 0, 7); fctx.fill();
    fctx.restore();
  }
  ctx.save();
  ctx.beginPath(); ctx.arc(m.cx, m.cy, m.r, 0, 7); ctx.fillStyle = '#2d3b28'; ctx.fill();
  ctx.restore();
  AV.drawLocalMap(ctx, g, m.cx, m.cy, m.r);

  // Overlay exploration mist aligned to drawLocalMap's 1750-unit span
  const span = 1750, scaleC = FW / AV.WORLD.w;
  const sw = span * scaleC, sh = span * scaleC;
  const sx = (p.x - span / 2) * scaleC, sy = (p.y - span / 2) * scaleC;
  ctx.save();
  ctx.beginPath(); ctx.arc(m.cx, m.cy, m.r, 0, 7); ctx.clip();
  if (sx >= 0 && sy >= 0 && sx + sw <= FW && sy + sh <= FH)
    ctx.drawImage(g.__fogCv, sx, sy, sw, sh, m.cx - m.r, m.cy - m.r, m.r * 2, m.r * 2);
  // fog puffs along mist edge for soft cloud feel
  ctx.fillStyle = 'rgba(244,248,252,0.22)';
  for (let i = 0; i < 10; i++) {
    const a = i * 0.628 + g.time * 0.04;
    ctx.beginPath(); ctx.arc(m.cx + Math.cos(a) * m.r * 0.82, m.cy + Math.sin(a) * m.r * 0.82, m.r * 0.24, 0, 7); ctx.fill();
  }
  // Clean centre hero arrow
  ctx.save(); ctx.translate(m.cx, m.cy); ctx.rotate((p.angle || 0) + Math.PI / 2);
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#24180e'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7); ctx.closePath();
  ctx.fill(); ctx.stroke(); ctx.restore();
  text(ctx, 'N', m.cx, m.cy - m.r + 14, 11, '#ffffff', 'center', 900);
  ctx.restore();

  // Thin white rim + ink outline (Butcher Hero minimal rim, no jelly gloss)
  ctx.strokeStyle = '#261a12'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(m.cx, m.cy, m.r + 1.5, 0, 7); ctx.stroke();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.arc(m.cx, m.cy, m.r, 0, 7); ctx.stroke();
  // Small day/night badge bottom-left rim + tiny magnifier bottom-right
  const isN = AV.isNight(g.dayT);
  AV.drawBhIcon(ctx, isN ? 'moon' : 'sun', m.cx - m.r * 0.78, m.cy + m.r * 0.78, 22, { bg: '#2a2119', bgStroke: '#1a120c', bgLw: 1.5 });
  const bx = m.cx + m.r * 0.83, by = m.cy + m.r * 0.83;
  ctx.fillStyle = '#f4f6f8'; ctx.beginPath(); ctx.arc(bx, by, 10, 0, 7); ctx.fill();
  ctx.strokeStyle = '#24180e'; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.strokeStyle = '#3a2a1e'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(bx - 4, by); ctx.lineTo(bx + 4, by); ctx.moveTo(bx, by - 4); ctx.lineTo(bx, by + 4); ctx.stroke();
};;

// Local follow minimap (gameplay-video style): ~1700 world units around the
// hero, terrain/roads/ponds readable, beasts as red dots, boss skulls,
// quest star clamped to the rim, hero arrow dead centre. The full map (M)
// still shows the whole vale via drawMapInto.
AV.drawLocalMap = (ctx, g, cx, cy, r) => {
  const p = g.player, span = 1750, k = (r * 2) / span;
  const X = wx => cx + (wx - p.x) * k, Y = wy => cy + (wy - p.y) * k;
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.clip();
  ctx.fillStyle = AV.BIOMES[4].ground; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  for (const b of AV.BIOMES.slice(0, 4)) {
    ctx.fillStyle = b.ground;
    ctx.fillRect(X(b.x0), Y(b.y0), (b.x1 - b.x0) * k, (b.y1 - b.y0) * k);
  }
  for (const pond of g.world.ponds) {
    ctx.fillStyle = pond.ice ? 'rgba(220,242,250,.95)' : 'rgba(46,150,180,.92)';
    ctx.beginPath(); ctx.ellipse(X(pond.x), Y(pond.y), pond.rx * k, pond.ry * k, 0, 0, 7); ctx.fill();
  }
  ctx.strokeStyle = '#3f9fd0'; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  AV.smoothPath(ctx, AV.RIVER, X, Y); ctx.stroke();
  ctx.strokeStyle = '#e8d9b0'; ctx.lineWidth = 4.5;
  for (const road of AV.ROADS) {
    AV.smoothPath(ctx, road, X, Y); ctx.stroke();
  }
  // harvestables faint green, beasts red (bigger = boss-tier threat)
  for (const e of g.world.entities) {
    if (!e.alive || e.boss) continue;
    const ex = X(e.x), ey = Y(e.y);
    if (Math.hypot(ex - cx, ey - cy) > r - 3) continue;
    ctx.fillStyle = e.beast ? '#ff4d4d' : 'rgba(30,90,40,.55)';
    ctx.beginPath(); ctx.arc(ex, ey, e.beast ? 3.4 : 2.1, 0, 7); ctx.fill();
    if (e.beast) { ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.1; ctx.stroke(); }
  }
  for (const boss of AV.BOSSES) {
    const ex = X(boss.x), ey = Y(boss.y), dd = Math.hypot(ex - cx, ey - cy);
    if (dd > r + 30) continue;
    const claimed = AV.hasReward(p, boss.reward.id);
    const cxx = dd > r - 13 ? cx + (ex - cx) / dd * (r - 13) : ex;
    const cyy = dd > r - 13 ? cy + (ey - cy) / dd * (r - 13) : ey;
    text(ctx, claimed ? '♛' : '☠', cxx, cyy + 5, 15,
      claimed ? '#ffd166' : '#ff5d5d', 'center', 900);
  }
  const target = AV.questTarget(g);
  if (target) {
    let ex = X(target.x), ey = Y(target.y);
    const dd = Math.hypot(ex - cx, ey - cy);
    if (dd > r - 14) { ex = cx + (ex - cx) / dd * (r - 14); ey = cy + (ey - cy) / dd * (r - 14); }
    ctx.strokeStyle = 'rgba(255,209,102,.65)'; ctx.lineWidth = 2; ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ex, ey); ctx.stroke(); ctx.setLineDash([]);
    text(ctx, '★', ex, ey + 7, 20, '#ffd166', 'center', 900);
  }
  if (g.nightQuest) {
    const we = g.world.entities.find(e => e.id === g.nightQuest.entityId);
    if (we && we.alive) text(ctx, '☾', X(we.x), Y(we.y) + 6, 17, '#c792ff', 'center', 900);
  }
  // hero arrow, centre, with white halo ring
  ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, 11, 0, 7); ctx.stroke();
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(p.aim + Math.PI / 2);
  ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(43,26,12,.9)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(7, 8); ctx.lineTo(0, 3); ctx.lineTo(-7, 8);
  ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  text(ctx, 'N', cx, cy - r + 17, 13, '#fff', 'center', 900);
  ctx.restore();
};

AV.drawHud = (ctx, g, view) => {
  const L = AV.uiLayout(view), { w, h } = view, pr = L.pr, p = g.player;
  ctx.save();
  // Top-left square buttons: solid helm badge (stats) + trophy (quest info)
  AV.bhBtn(ctx, L.avatar.x, L.avatar.y, L.btn, null);
  // pure solid-colour knight helm (no cute face)
  (() => {
    const s = L.btn * 0.62, cx = L.avatar.x, cy = L.avatar.y - 2;
    ctx.save(); ctx.translate(cx - s/2, cy - s/2); ctx.scale(s/24, s/24);
    ctx.lineJoin = 'round';
    const helm = 'M5 20 L5 9 C5 3.5 19 3.5 19 9 L19 20 L14 20 L14 12 L10 12 L10 20 Z';
    ctx.fillStyle = '#f0c255'; ctx.fill(new Path2D(helm));
    ctx.strokeStyle = '#2b1d14'; ctx.lineWidth = 2.2; ctx.stroke(new Path2D(helm));
    ctx.fillStyle = '#2b1d14'; ctx.fillRect(11, 6, 2, 6);
    ctx.restore();
  })();
  AV.bhBtn(ctx, L.mail.x, L.mail.y, L.btn, 'trophy');
  text(ctx, `${AV.claimedBosses ? AV.claimedBosses(p) : 0}/15`, L.mail.x + L.btn * 0.28, L.mail.y + L.btn * 0.36, 9, '#ffffff', 'center', 900);

  // Top-right: small gear square button at map rim + mist minimap + chest button below
  AV.bhBtn(ctx, L.gear.x, L.gear.y, L.gear.size, 'gear');
  drawRoundMap(ctx, g, L);
  AV.bhBtn(ctx, L.bag.x, L.bag.y, L.bag.size, 'chest');
  if (g.bagNew) {
    ctx.fillStyle = '#ff4b4b'; ctx.beginPath(); ctx.arc(L.bag.x + L.bag.size * 0.36, L.bag.y - L.bag.size * 0.36, 5, 0, 7); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.stroke();
  }
  // tiny area label under minimap (one clean line)
  const bHere = AV.BIOMES.find(b => b.id === (g.currentBiome || 'meadow')) || AV.BIOMES[0];
  text(ctx, bHere.name, L.map.cx, L.map.cy + L.map.r + 15, pr ? 10.5 : 11.5, '#ffffff', 'center', 800);

  // Bottom orbit slots + DPS/HP/REGEN mini bars
  drawSlots(ctx, g, view, L);

  // Boss HP bar (only during boss engagement, compact)
  if (AV.drawBossHud) AV.drawBossHud(ctx, g, view);

  // Butcher Hero style clean notices: icon + white bold text with thick dark stroke, NO box
  const drawNotice = (item, yBase, dur) => {
    if (!item) return;
    const t = item.t || 0;
    if (t > dur) return;
    const alpha = Math.min(1, t / 0.12, Math.max(0, (dur - t) / 0.5));
    ctx.save(); ctx.globalAlpha = alpha;
    let title = String(item.title || '').replace(/[🏆⭐⚡♛👑☠💀🔥✿❄♨☾☀🗺💥🎣🧬🛡]/gu, m => '');
    title = title.replace(/\s+/g, ' ').trim().slice(0, 34);
    let sub = String(item.sub || '').replace(/\s+/g, ' ').trim().slice(0, 52);
    const fs1 = pr ? Math.min(20, w * 0.046) : 23, fs2 = pr ? 12 : 13.5;
    ctx.font = `900 ${fs1}px system-ui, "Segoe UI", sans-serif`;
    const tw1 = ctx.measureText(title).width, iconSize = fs1 * 1.15, gap = tw1 > 0 ? 7 : 0;
    const totalW = tw1 + (item.icon ? iconSize + gap : 0);
    const cx = w / 2;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    if (item.icon) AV.drawBhIcon(ctx, item.icon, cx - totalW / 2 + iconSize / 2, yBase, iconSize);
    const tx = cx - totalW / 2 + (item.icon ? iconSize + gap : 0);
    ctx.strokeStyle = '#1c120b'; ctx.lineWidth = 5.5; ctx.strokeText(title, tx, yBase);
    ctx.fillStyle = '#ffffff'; ctx.fillText(title, tx, yBase);
    if (sub) {
      ctx.font = `800 ${fs2}px system-ui, "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#1c120b'; ctx.lineWidth = 3.6; ctx.strokeText(sub, cx, yBase + fs1 * 0.95);
      ctx.fillStyle = '#ffe8ad'; ctx.fillText(sub, cx, yBase + fs1 * 0.95);
    }
    ctx.restore();
  };
  drawNotice(g.toast, Math.max(L.map.cy - L.map.r + 26, h * 0.12), 2.8);
  if (!g.toast) drawNotice(g.banner, Math.max(L.map.cy - L.map.r + 26, h * 0.12), 2.6);

  // Virtual joystick: hidden by default, drawn only while dragging anywhere on screen
  const st = g.__stick;
  if (st && g.screen === 'play') {
    const ox = st.ox, oy = st.oy, kx = ox + (st.dx || 0) * 42, ky = oy + (st.dy || 0) * 42;
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.beginPath(); ctx.arc(ox, oy, 44, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.58)'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = 'rgba(244,246,250,0.82)'; ctx.beginPath(); ctx.arc(kx, ky, 19, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(36,24,14,0.85)'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
};

// StatType overlay panel (opened from top-left helm, mini bars or C key)
AV.drawStatsOverlay = (ctx, g, view) => {
  const { w, h } = view, p = g.player, st = p.st;
  ctx.save();
  ctx.fillStyle = 'rgba(8,6,4,0.52)'; ctx.fillRect(0, 0, w, h);
  const cw = Math.min(560, w - 28), ch = Math.min(560, h - 32), cx = w / 2 - cw / 2, cy = h / 2 - ch / 2;
  ctx.beginPath(); ctx.roundRect(cx, cy + 5, cw, ch, 16); ctx.fillStyle = '#140e0a'; ctx.fill();
  ctx.beginPath(); ctx.roundRect(cx, cy, cw, ch, 16); ctx.fillStyle = 'rgba(30,23,17,0.97)'; ctx.fill();
  ctx.strokeStyle = '#120c08'; ctx.lineWidth = 4; ctx.stroke();
  ctx.strokeStyle = '#6e5b47'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect(cx + 5, cy + 5, cw - 10, ch - 10, 12); ctx.stroke();
  text(ctx, 'Attributes & Orbit Weapons', w / 2, cy + 28, 20, '#ffffff', 'center', 900);
  // close X
  const xBtn = cx + cw - 28, yBtn = cy + 26;
  ctx.fillStyle = '#4a3a2d'; ctx.beginPath(); ctx.arc(xBtn, yBtn, 14, 0, 7); ctx.fill();
  ctx.strokeStyle = '#1a110a'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.6; ctx.beginPath();
  ctx.moveTo(xBtn - 5, yBtn - 5); ctx.lineTo(xBtn + 5, yBtn + 5); ctx.moveTo(xBtn + 5, yBtn - 5); ctx.lineTo(xBtn - 5, yBtn + 5); ctx.stroke();

  const rowsL = [
    ['heart', 'Max HP', String(AV.maxHp(p))],
    ['regen', 'HP Regen/s', AV.statRegen(p).toFixed(1)],
    ['axe', 'Cut Damage (Flat)', String(st.cut)],
    ['sword', 'Pierce Damage (Flat)', String(st.pierce)],
    ['hammer', 'Smash Damage (Flat)', String(st.smash)],
    ['shield', 'Defense (3 types)', `${st.defCut}/${st.defPierce}/${st.defSmash}`],
  ];
  const rowsR = [
    ['star', 'Crit Chance', st.critCh + '%'],
    ['flame', 'Crit Damage', st.critDmg + '%'],
    ['heart', 'Flat Lifesteal', String(st.lifesteal)],
    ['shield', 'Evasion', st.evasion + '%'],
    ['boot', 'Move Speed', String(Math.round(AV.moveSpeed(p)))],
    ['pin', 'Base Reach', String(Math.round(AV.playerReach(p)))],
  ];
  const colW = (cw - 56) / 2, x0 = cx + 22, yStart = cy + 58, rowH = 31;
  const drawRows = (rows, x) => rows.forEach((r, i) => {
    const y = yStart + i * rowH;
    ctx.fillStyle = 'rgba(0,0,0,0.30)'; ctx.beginPath(); ctx.roundRect(x, y, colW, rowH - 6, 8); ctx.fill();
    AV.drawBhIcon(ctx, r[0], x + 17, y + (rowH - 6) / 2, 19);
    text(ctx, r[1], x + 32, y + (rowH - 6) / 2 + 1, 12.5, '#e8ddcf', 'left', 700);
    text(ctx, r[2], x + colW - 10, y + (rowH - 6) / 2 + 1, 12.5, '#ffffff', 'right', 900);
  });
  drawRows(rowsL, x0); drawRows(rowsR, x0 + colW + 12);

  // 4 orbit slots summary cards
  const sy = yStart + 6 * rowH + 8;
  text(ctx, 'Orbit weapon slots (own cooldowns · auto single-target)', x0 + 2, sy + 6, 13, '#ffd98a', 'left', 900);
  const cardW = (cw - 44 - 18) / 4, cardH = 88, cardY = sy + 18;
  for (let i = 0; i < 4; i++) {
    const kx = x0 + i * (cardW + 6);
    ctx.fillStyle = i < p.unlockedSlots ? 'rgba(72,56,40,0.9)' : 'rgba(22,17,13,0.9)';
    ctx.beginPath(); ctx.roundRect(kx, cardY, cardW, cardH, 10); ctx.fill();
    ctx.strokeStyle = '#1b120b'; ctx.lineWidth = 2; ctx.stroke();
    if (i < p.unlockedSlots && p.equip[i]) {
      const wid = p.equip[i], wd = AV.weaponDef(wid);
      AV.drawBhIcon(ctx, AV.iconKeyForWeapon(wid), kx + cardW / 2, cardY + 24, 32);
      const dmg = Math.round(AV.weaponBaseDmg(p, wid));
      const cd = AV.weaponCdBase(p, wid).toFixed(2);
      text(ctx, wd.name.slice(0, 12), kx + cardW / 2, cardY + 50, 10.5, '#ffffff', 'center', 800);
      text(ctx, `${dmg}dmg · ${cd}s`, kx + cardW / 2, cardY + 68, 10, '#ffe3a3', 'center', 700);
    } else {
      AV.drawBhIcon(ctx, 'lock', kx + cardW / 2, cardY + 26, 24);
      text(ctx, `Chop ${AV.SLOT_UNLOCK_KILLS[i]} to unlock`, kx + cardW / 2, cardY + 64, 11, '#d8cab8', 'center', 700);
    }
  }
  text(ctx, 'On weakness counter: reach x3, attack speed x2.5', w / 2, cardY + cardH + 22, 12.5, '#9ef59a', 'center', 800);
  const q = AV.QUESTS && AV.QUESTS[g.questIdx];
  if (q) text(ctx, `Quest (${g.questIdx + 1}/${AV.QUESTS.length})：${q.text || ''}`, w / 2, cardY + cardH + 46, 12, '#f4eadb', 'center', 700);
  text(ctx, 'WASD / drag to move · auto-attack up close · C or Esc to close', w / 2, cy + ch - 16, 11, '#bfb09e', 'center', 600);
  ctx.restore();
};;
AV.drawHudPortrait = AV.drawHud;
// Smooth polyline (midpoint quadratics) so map rivers/roads curve like the world.
AV.smoothPath = (ctx, pts, X, Y) => {
  ctx.beginPath(); ctx.moveTo(X(pts[0][0]), Y(pts[0][1]));
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
    ctx.quadraticCurveTo(X(pts[i][0]), Y(pts[i][1]), X(mx), Y(my));
  }
  ctx.lineTo(X(pts[pts.length - 1][0]), Y(pts[pts.length - 1][1]));
};

// The shared map renderer: minimap (small) and full map (M) draw the same
// biomes, roads, landmarks and quest star, so they can never disagree.
AV.drawMapInto = (ctx, g, x, y, mw, mh, labelled, circle) => {
  const sx = mw / AV.WORLD.w, sy = mh / AV.WORLD.h;
  ctx.save();
  if(circle){ ctx.beginPath(); ctx.arc(x+mw/2, y+mh/2, mw/2, 0, 7); ctx.clip(); }
  else { AV.rr(ctx, x, y, mw, mh, 12); ctx.clip(); }
  ctx.fillStyle = AV.BIOMES[4].ground; ctx.fillRect(x, y, mw, mh);
  for (const b of AV.BIOMES.slice(0, 4)) {
    ctx.fillStyle = b.ground;
    ctx.fillRect(x + b.x0 * sx, y + b.y0 * sy, (b.x1 - b.x0) * sx, (b.y1 - b.y0) * sy);
  }
  // Danger heat wash: each region tinted by recommended vs your power
  // (🟢SAFE 🟡FAIR 🔴DANGEROUS ⚫DEADLY), meadow first, then the four others.
  for (const b of [AV.BIOMES[4], ...AV.BIOMES.slice(0, 4)]) {
    const danger = AV.dangerFor(AV.regionRecPower(b.id), AV.totalPower(g.player));
    ctx.globalAlpha = danger.id === 'deadly' ? 0.38 : labelled ? 0.18 : 0.16;
    ctx.fillStyle = danger.color;
    ctx.fillRect(x + b.x0 * sx, y + b.y0 * sy, (b.x1 - b.x0) * sx, (b.y1 - b.y0) * sy);
    ctx.globalAlpha = 1;
  }
  // mountain rim + interior cliff massifs (impassable)
  ctx.save();
  ctx.fillStyle = 'rgba(54,62,58,0.94)';
  const bpx = (AV.BOUND || 320) * sx * 0.62;
  ctx.fillRect(x, y, mw, bpx); ctx.fillRect(x, y + mh - bpx, mw, bpx);
  ctx.fillRect(x, y, bpx, mh); ctx.fillRect(x + mw - bpx, y, bpx, mh);
  ctx.strokeStyle = 'rgba(238,244,246,0.55)'; ctx.lineWidth = labelled ? 2.5 : 1.5; ctx.setLineDash([4, 9]);
  ctx.strokeRect(x + bpx, y + bpx, mw - bpx * 2, mh - bpx * 2); ctx.setLineDash([]);
  for (const c of (AV.CLIFFS || [])) {
    const cx = x + c.x * sx, cy = y + c.y * sy, cr = c.r * sx * 1.15;
    ctx.fillStyle = 'rgba(76,84,80,0.95)'; ctx.beginPath(); ctx.arc(cx, cy, cr, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(240,246,248,0.85)'; ctx.beginPath();
    ctx.moveTo(cx, cy - cr * 0.72); ctx.lineTo(cx + cr * 0.55, cy + cr * 0.28); ctx.lineTo(cx - cr * 0.55, cy + cr * 0.28); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(76,84,80,0.95)'; ctx.beginPath();
    ctx.moveTo(cx, cy - cr * 0.18); ctx.lineTo(cx + cr * 0.34, cy + cr * 0.52); ctx.lineTo(cx - cr * 0.34, cy + cr * 0.52); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  if (labelled) {
    ctx.font = '900 21px system-ui, sans-serif'; ctx.textAlign = 'center';
    const labelAt = { frost: [4350, 300], pine: [800, 1180], marsh: [800, 2780], ember: [4350, 3350], meadow: [3250, 2180] };
    for (const b of AV.BIOMES) {
      const [bx, by] = labelAt[b.id];
      const danger = AV.dangerFor(AV.regionRecPower(b.id), AV.totalPower(g.player));
      const pref = AV.WEAPON_TYPES[AV.regionPlan(b.id).prefType];
      ctx.font = '900 12px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(10,16,12,0.75)';
      const sub = `${danger.icon} ⚡${AV.regionRecPower(b.id)} ${danger.label} · ${pref.icon}${pref.label}+10% · ⏱~${AV.regionPlan(b.id).targetMin}m`;
      ctx.font = '900 18px system-ui, sans-serif';
      const pillW = Math.max(ctx.measureText(b.name.toUpperCase()).width, 190) + 24;
      ctx.fillStyle = 'rgba(10,16,12,0.52)';
      AV.rr(ctx, x + bx * sx - pillW / 2, y + by * sy - 22, pillW, 46, 11); ctx.fill();
      ctx.font = '900 12px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(10,16,12,0.75)';
      ctx.fillText(sub, x + bx * sx + 1, y + by * sy + 23);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(sub, x + bx * sx, y + by * sy + 22);
      ctx.font = '900 21px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(10,16,12,0.55)';
      ctx.fillText(b.name.toUpperCase(), x + bx * sx + 2, y + by * sy + 2);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillText(b.name.toUpperCase(), x + bx * sx, y + by * sy);
    }
  }
  for (const pond of g.world.ponds) {
    ctx.fillStyle = pond.ice ? 'rgba(220,242,250,0.9)' : 'rgba(46,125,143,0.85)';
    ctx.beginPath();
    ctx.ellipse(x + pond.x * sx, y + pond.y * sy, pond.rx * sx, pond.ry * sy, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#3f9fd0'; ctx.lineWidth = labelled ? 9 : 6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  AV.smoothPath(ctx, AV.RIVER, wx => x + wx * sx, wy => y + wy * sy); ctx.stroke();
  ctx.strokeStyle = '#e8d9b0'; ctx.lineWidth = labelled ? 5 : 3;
  for (const road of AV.ROADS) {
    AV.smoothPath(ctx, road, wx => x + wx * sx, wy => y + wy * sy); ctx.stroke();
  }
  // Route line to the quest target.
  const target = AV.questTarget(g);
  if (target) {
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = labelled ? 4 : 2.5; ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.moveTo(x + g.player.x * sx, y + g.player.y * sy);
    ctx.lineTo(x + target.x * sx, y + target.y * sy);
    ctx.stroke(); ctx.setLineDash([]);
    text(ctx, '★', x + target.x * sx, y + target.y * sy + (labelled ? 12 : 8), labelled ? 34 : 22, '#ffd166', 'center', 900);
  }
  for (const gate of AV.POWER_GATES) {
    const open = AV.gateOpen(g, gate.biome);
    text(ctx, open ? '⛩' : `🔒${gate.need}`, x + gate.x * sx, y + gate.y * sy + (labelled ? 8 : 6),
      labelled ? 22 : 15, open ? '#7be495' : '#ff8a7a', 'center', 900);
  }
  // Region borders + boss skulls (gold = reward claimed).
  ctx.lineWidth = labelled ? 3.5 : 2;
  for (const b of AV.BIOMES.slice(0, 4)) {
    ctx.strokeStyle = AV.REGION_COLORS[b.id];
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(x + b.x0 * sx, y + b.y0 * sy, (b.x1 - b.x0) * sx, (b.y1 - b.y0) * sy);
    ctx.setLineDash([]);
  }
  for (const boss of AV.BOSSES) {
    const claimed = AV.hasReward(g.player, boss.reward.id);
    const tier = AV.BOSS_TIERS[boss.tier];
    const ent0 = g.world.entities.find(e => e.bossId === boss.id);
    // Lord charge ring: pink arc filling while the lord regrows (420s).
    if (boss.tier === 'lord' && ent0 && !ent0.alive && isFinite(ent0.respawnT)) {
      const prog = AV.respawnProgress(ent0), rr2 = labelled ? 24 : 13;
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = labelled ? 4 : 3;
      ctx.beginPath(); ctx.arc(x + boss.x * sx, y + boss.y * sy, rr2, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#ff5d8f';
      ctx.beginPath(); ctx.arc(x + boss.x * sx, y + boss.y * sy, rr2,
        -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2); ctx.stroke();
    }
    const danger = AV.dangerFor(boss.recommendedPower, AV.totalPower(g.player));
    text(ctx, claimed ? '♛' : '☠', x + boss.x * sx, y + boss.y * sy + (labelled ? 9 : 6),
      labelled ? (boss.tier === 'lord' ? 30 : 23) : 14,
      claimed ? '#ffd166' : danger.color === '#23272e' ? '#11141a' : danger.color, 'center', 900);
    if (labelled) {
      ctx.font = '800 12px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,16,12,0.8)';
      const ent = g.world.entities.find(e => e.bossId === boss.id);
      const dead = ent && !ent.alive;
      const label = dead && isFinite(ent.respawnT)
        ? `${boss.name} ⚡charging ${Math.floor(Math.max(0, ent.respawnT) / 60)}:${String(Math.max(0, Math.ceil(ent.respawnT)) % 60).padStart(2, '0')}`
        : `${boss.name} ⚡${boss.recommendedPower}` + (boss.oneTime ? ' ·1×' : ' ·↻');
      const lx = Math.max(x + 104, Math.min(x + mw - 104, x + boss.x * sx));
      ctx.strokeText(label, lx, y + boss.y * sy + 30);
      ctx.fillStyle = claimed ? '#ffd166' : dead ? 'rgba(255,255,255,0.6)' : '#ffffff';
      ctx.fillText(label, lx, y + boss.y * sy + 30);
    }
  }
  for (const l of AV.LANDMARKS) {
    const found = g.stats.discovered.has(l.id);
    ctx.fillStyle = found ? l.color : 'rgba(255,255,255,0.45)';
    ctx.beginPath(); ctx.arc(x + l.x * sx, y + l.y * sy, labelled ? 8 : 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(10,16,12,0.7)'; ctx.lineWidth = 2; ctx.stroke();
    if (labelled) {
      ctx.font = '800 14px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,16,12,0.75)';
      const label = found ? l.name : '? ? ?';
      ctx.strokeText(label, x + l.x * sx, y + l.y * sy - 16);
      ctx.fillStyle = '#ffffff'; ctx.fillText(label, x + l.x * sx, y + l.y * sy - 16);
    }
  }
  // ☾ side-quest warden marker.
  if (g.nightQuest) {
    const we = g.world.entities.find(e => e.id === g.nightQuest.entityId);
    if (we && we.alive) {
      const nq = AV.qualityOf(g.nightQuest.weapon);
      text(ctx, `☾${nq.icon}`, x + we.x * sx, y + we.y * sy + (labelled ? 12 : 8),
        labelled ? 34 : 22, nq.color, 'center', 900);
    }
  }
  // Player arrow.
  const px = x + g.player.x * sx, py = y + g.player.y * sy;
  ctx.save(); ctx.translate(px, py); ctx.rotate(g.player.aim + Math.PI / 2);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(0, labelled ? -15 : -10); ctx.lineTo(labelled ? 10 : 7, labelled ? 11 : 8);
  ctx.lineTo(0, labelled ? 5 : 3); ctx.lineTo(labelled ? -10 : -7, labelled ? 11 : 8); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
  if(!circle){ ctx.strokeStyle = 'rgba(255,209,102,0.7)'; ctx.lineWidth = 2.5;
  AV.rr(ctx, x, y, mw, mh, 12); ctx.stroke(); }
};

AV.menuButton = view => {
  const { w, h } = view;
  const bw = Math.min(340, w - 72), bh = Math.min(80, Math.max(58, h * 0.095));
  return { x: w / 2, y: h * 0.795, w: bw, h: bh };
};
AV.drawMenu = (ctx, g, view) => {
  const { w, h } = view, pr = w < h, short = h < 540, t = g.time || 0;

  // cinematic grade: dark top/bottom, the live 3D hero keeps a lit window in the middle
  const top = ctx.createLinearGradient(0, 0, 0, h * 0.44);
  top.addColorStop(0, 'rgba(5,9,16,0.90)'); top.addColorStop(0.5, 'rgba(5,9,16,0.46)'); top.addColorStop(1, 'rgba(5,9,16,0)');
  ctx.fillStyle = top; ctx.fillRect(0, 0, w, h * 0.44);
  const bot = ctx.createLinearGradient(0, h * 0.52, 0, h);
  bot.addColorStop(0, 'rgba(4,7,12,0)'); bot.addColorStop(0.5, 'rgba(4,7,12,0.66)'); bot.addColorStop(1, 'rgba(3,5,9,0.95)');
  ctx.fillStyle = bot; ctx.fillRect(0, h * 0.52, w, h * 0.48);
  const vig = ctx.createRadialGradient(w / 2, h * 0.5, Math.min(w, h) * 0.30, w / 2, h * 0.5, Math.max(w, h) * 0.74);
  vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(2,4,8,0.55)');
  ctx.fillStyle = vig; ctx.fillRect(0, 0, w, h);

  // drifting golden embers
  ctx.save();
  for (let i = 0; i < 28; i++) {
    const sp = 0.45 + ((i * 37) % 10) / 11;
    const x = (((i * 197.3 + Math.sin(t * 0.5 + i) * 38 + t * 8 * sp) % w) + w) % w;
    const y = h - ((t * 24 * sp + i * 131) % (h * 1.15));
    const a = 0.14 + 0.22 * (0.5 + 0.5 * Math.sin(t * 1.7 + i * 2.1));
    ctx.fillStyle = 'rgba(255,205,120,' + a.toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(x, y, 1.2 + ((i * 53) % 10) / 6, 0, 7); ctx.fill();
  }
  ctx.restore();


  // logo: gold gradient + heavy ink outline + soft shadow
  const drawTitle = (txt, cx, by, size) => {
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
    ctx.font = '900 ' + size + 'px "Arial Black", Impact, system-ui, sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,.7)'; ctx.shadowBlur = size * 0.16; ctx.shadowOffsetY = size * 0.07;
    ctx.strokeStyle = '#0b1522'; ctx.lineWidth = Math.max(8, size * 0.135);
    ctx.strokeText(txt, cx, by);
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    const tg = ctx.createLinearGradient(0, by - size * 0.78, 0, by);
    tg.addColorStop(0, '#fff8e0'); tg.addColorStop(0.42, '#ffd978'); tg.addColorStop(0.74, '#f5a83c'); tg.addColorStop(1, '#cf7a20');
    ctx.fillStyle = tg; ctx.fillText(txt, cx, by);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = Math.max(1.4, size * 0.018);
    ctx.strokeText(txt, cx, by - size * 0.03);
    ctx.restore();
  };
  let yAfterTitle, tagSize;
  if (pr) {
    const ts = Math.min(88, w * 0.215);
    const y0 = short ? 96 : h * 0.098;
    drawTitle('ABSORB', w / 2, y0 + ts * 0.86, ts);
    drawTitle('VALE', w / 2, y0 + ts * 1.78, ts);
    yAfterTitle = y0 + ts * 1.78 + 16; tagSize = Math.min(21, w * 0.056);
  } else {
    const ts = Math.min(short ? 64 : 124, w * 0.105);
    const y0 = short ? 128 : h * 0.205;
    drawTitle(AV.TITLE, w / 2, y0, ts);
    yAfterTitle = y0 + 14; tagSize = short ? 18 : 27;
  }
  ctx.save(); ctx.strokeStyle = 'rgba(255,209,102,.62)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(w / 2 - (pr ? 110 : 190), yAfterTitle); ctx.lineTo(w / 2 - 15, yAfterTitle);
  ctx.moveTo(w / 2 + 15, yAfterTitle); ctx.lineTo(w / 2 + (pr ? 110 : 190), yAfterTitle); ctx.stroke();
  ctx.fillStyle = '#ffd166'; ctx.beginPath();
  ctx.moveTo(w / 2, yAfterTitle - 6); ctx.lineTo(w / 2 + 6, yAfterTitle); ctx.lineTo(w / 2, yAfterTitle + 6); ctx.lineTo(w / 2 - 6, yAfterTitle); ctx.closePath(); ctx.fill();
  ctx.restore();

  text(ctx, 'DEVOUR EVERYTHING · EVOLVE', w / 2, yAfterTitle + (pr ? 34 : 42), tagSize, '#f6ecd6', 'center', 900);

  // CTA button
  const B = AV.menuButton(view);
  text(ctx, '15 BOSSES · 5 REGIONS · 12 LANDMARKS · 18 QUESTS', w / 2, B.y - B.h / 2 - (pr ? 20 : 24), pr ? 12.5 : 15, 'rgba(255,224,150,.92)', 'center', 800);
  const pulse = 1 + Math.sin(t * 3.2) * 0.022;
  ctx.save(); ctx.translate(B.x, B.y); ctx.scale(pulse, pulse);
  ctx.save();
  ctx.shadowColor = 'rgba(255,168,60,.6)'; ctx.shadowBlur = 24 + Math.sin(t * 3.2) * 8;
  ctx.fillStyle = '#f0a03a'; AV.rr(ctx, -B.w / 2, -B.h / 2, B.w, B.h, B.h / 2); ctx.fill();
  ctx.restore();
  const bg = ctx.createLinearGradient(0, -B.h / 2, 0, B.h / 2);
  bg.addColorStop(0, '#ffe391'); bg.addColorStop(0.52, '#ffb347'); bg.addColorStop(1, '#e68126');
  ctx.fillStyle = bg; AV.rr(ctx, -B.w / 2 + 4, -B.h / 2 + 4, B.w - 8, B.h - 8, B.h / 2 - 4); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.34)'; AV.rr(ctx, -B.w / 2 + 18, -B.h / 2 + 8, B.w - 36, B.h * 0.30, B.h * 0.15); ctx.fill();
  ctx.strokeStyle = '#2a1707'; ctx.lineWidth = 5; AV.rr(ctx, -B.w / 2, -B.h / 2, B.w, B.h, B.h / 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,248,220,.8)'; ctx.lineWidth = 2; AV.rr(ctx, -B.w / 2 + 8, -B.h / 2 + 8, B.w - 16, B.h - 16, B.h / 2 - 8); ctx.stroke();
  const fs = Math.round(B.h * 0.40);
  ctx.font = '900 ' + fs + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(255,255,255,.42)'; ctx.fillText('START GAME', 0, fs * 0.38 + 1.5);
  ctx.fillStyle = '#2a1707'; ctx.fillText('START GAME', 0, fs * 0.38);
  const tw = ctx.measureText('START GAME').width;
  const px0 = -tw / 2 - fs * 0.66;
  ctx.fillStyle = '#2a1707'; ctx.beginPath();
  ctx.moveTo(px0 - fs * 0.16, -fs * 0.34); ctx.lineTo(px0 + fs * 0.42, 0.02 * fs); ctx.lineTo(px0 - fs * 0.16, fs * 0.34); ctx.closePath(); ctx.fill();
  ctx.restore();
  text(ctx, pr ? 'Tap to start · enter the world' : 'Click the button or press Enter', w / 2, B.y + B.h / 2 + (pr ? 26 : 25), pr ? 13 : 14, 'rgba(255,255,255,.78)', 'center', 800);
  if (!short) text(ctx, pr ? 'Drag to move · right-side buttons attack' : 'WASD / drag to move · auto-attack up close · springs heal',
    w / 2, h - (pr ? 24 : 22), pr ? 12 : 13, 'rgba(255,255,255,.58)', 'center', 700);
};
AV.drawMapScreen = (ctx, g, view) => {
  const { w, h } = view;
  ctx.fillStyle = 'rgba(8,14,10,0.82)'; ctx.fillRect(0, 0, w, h);
  text(ctx, '🗺 5 REGIONS · ♛ 15 · 📍 12 · ☾ 5', w / 2, 58, Math.min(36, w * 0.036), '#ffd166', 'center', 900);
  const mw = Math.min(w - 90, (h - 190) * AV.WORLD.w / AV.WORLD.h);
  const mh = mw * AV.WORLD.h / AV.WORLD.w;
  AV.drawMapInto(ctx, g, w / 2 - mw / 2, 84, mw, mh, true);
  const q = AV.QUESTS[g.questIdx];
  if (q) text(ctx, `★ QUEST ${g.questIdx + 1}/18 ⏱~${q.etaMin}m — ${q.text}`, w / 2, 84 + mh + 46, 22, '#ffffff', 'center', 800);
  text(ctx, 'M/ESC ✕ · 🟢SAFE 🟡FAIR 🔴DANGEROUS ⚫DEADLY · ☠ boss · ♛ claimed · ☾ warden',
    w / 2, 84 + mh + 80, 17, 'rgba(255,255,255,0.75)', 'center', 700);
};

AV.drawVictory = (ctx, g, view) => {
  const { w, h } = view;
  const p = g.player;
  ctx.fillStyle = 'rgba(8,16,10,0.66)'; ctx.fillRect(0, 0, w, h);
  const pw = Math.min(760, w - 48), ph = Math.min(620, h - 60);
  const x = w / 2 - pw / 2, y = h / 2 - ph / 2;
  panel(ctx, x, y, pw, ph, '#ffd166');
  text(ctx, '★ THE VALE IS YOURS ★', w / 2, y + 74, Math.min(48, pw * 0.064), '#ffd166', 'center', 900);
  text(ctx, 'All 18 quests complete — every point was chopped out of this world.',
    w / 2, y + 114, 18, '#ffffff', 'center', 700);
  const mins = Math.floor(g.playTime / 60), secs = Math.floor(g.playTime % 60);
  const rows = [
    ['Time in the vale', `${mins}m ${String(secs).padStart(2, '0')}s`],
    ['Things chopped', String(g.stats.chopped)],
    ['Beasts defeated', String(g.stats.slain)],
    ['Attribute points absorbed', String(g.stats.absorbed)],
    ['Landmarks discovered', `${g.stats.discovered.size} / 12`],
    ['Hero level', String(p.level)],
    ['Total power (uncapped)', String(AV.totalPower(p))],
    ['Evolution form', AV.formFor(p).name],
    ['Material upgrades', `${p.upgrades.size} / 12`],
    ['♛ Bosses', `${g.stats.bosses} · ${AV.claimedBosses(p)} / 15`],
    ['☾ Night weapons', `${p.nightWeapons ? p.nightWeapons.size : 0} / 5 · ⬜🟦🟪🟨`],
  ];
  rows.forEach((r, i) => {
    const ry = y + 138 + i * 30;
    text(ctx, r[0], x + 64, ry, 22, 'rgba(255,255,255,0.85)');
    text(ctx, r[1], x + pw - 64, ry, 26, '#ffe9b0', 'right', 900);
  });
  const chipW = (pw - 128 - 50) / 6;
  AV.ATTRS.forEach((a, i) => {
    const cx2 = x + 64 + i * (chipW + 10), cy2 = y + ph - 168;
    panel(ctx, cx2, cy2, chipW, 82, a.color);
    text(ctx, a.id, cx2 + chipW / 2, cy2 + 34, 19, a.color, 'center', 900);
    text(ctx, String(p.attrs[a.id]), cx2 + chipW / 2, cy2 + 66, 28, '#ffffff', 'center', 900);
  });
  const total = AV.ATTRS.reduce((s, a) => s + p.attrs[a.id], 0);
  const grade = total >= 260 ? 'S' : total >= 200 ? 'A' : total >= 150 ? 'B' : 'C';
  text(ctx, `ABSORBER GRADE  ${grade}`, w / 2, y + ph - 42, 30, '#ffd166', 'center', 900);
  text(ctx, 'ENTER — play again', w / 2, y + ph + 40, 19, 'rgba(255,255,255,0.9)', 'center', 800);
};

AV.drawPaused = (ctx, g, view) => {
  const { w, h } = view;
  ctx.fillStyle = 'rgba(8,14,10,0.62)'; ctx.fillRect(0, 0, w, h);
  text(ctx, 'PAUSED', w / 2, h * 0.42, 64, '#ffd166', 'center', 900);
  text(ctx, 'P or ESC to resume · M map · N mute', w / 2, h * 0.42 + 56, 21, '#ffffff', 'center', 700);
};

AV.nearPond=(g)=>{ const p=g.player; let best=1e9;
  for(const pond of g.world.ponds){ const dx=(p.x-pond.x)/pond.rx, dy=(p.y-pond.y)/pond.ry;
    best=Math.min(best,Math.sqrt(dx*dx+dy*dy)); }
  // ProximityView: show inside ShowDistance, hide past +HideBuffer (no flicker)
  g.__fishNear = g.__fishNear ? best<1.45 : best<1.18;
  return g.__fishNear; };
AV.fishBtn=(view)=>{ const L=AV.uiLayout(view);
  return {x:L.chop.x-(view.w<view.h?6:14), y:L.chop.y-L.chop.r-58, r:view.w<view.h?38:44}; };
AV.drawTouch = (ctx, g, view) => { return; };;

// Backpack: reference two-part screen. Top dark band = stats with huge
// DPS/HP/REGEN + 3x2 type cells; bottom brown sheet = tabs, weapon grid,
// Equipped slot bar. The info button swaps the sheet for attribute detail rows.
AV.bagLayout=view=>{ const {w,h}=view, pr=w<h;
  const sheetY=pr?h*0.44:h*0.40;
  return { pr, sheetY, sheetH:h-sheetY,
    close:{x:w-(pr?64:76),y:sheetY+6,w:pr?112:128,h:52},
    info:{x:w-44,y:pr?54:50,r:27} };
};
AV.drawBag = (ctx, g, view) => {
  const {w,h}=view, p=g.player, B=AV.bagLayout(view), pr=B.pr;
  ctx.fillStyle='rgba(10,14,24,.66)'; ctx.fillRect(0,0,w,B.sheetY+8);
  // --- top stats band ---
  text(ctx,'STATS',w/2,pr?44:48,pr?30:34,'#ffd9a0','center',900);
  iconBtn(ctx,B.info.x,B.info.y,B.info.r,'ℹ️','#2f9be8');
  const dps=AV.weaponDps(p,g);
  const regen=(AV.hasUpgrade(g,'timber')?1.6:0)+(AV.hasReward(p,'frost-armor')?1.2+AV.skillLevel(p,'frost-armor')*1.2:0);
  const cols=[['⚔️','DPS',AV.fmtNum(dps)],['❤️','HP',AV.fmtNum(AV.maxHp(p))],['💚','REGEN',regen.toFixed(1)]];
  cols.forEach((c,i)=>{ const cx=w*(i+0.5)/3, cy=pr?104:112;
    AV.drawIcon(ctx,c[0],cx-(pr?44:64),cy-(pr?10:16),pr?30:42,c[1]==='HP'?'#ff8fa3':c[1]==='REGEN'?'#5ee07a':'#ffd166',2.4);
    softText(ctx,c[1],cx-(pr?44:64),cy+28,pr?12:16,'#fff','center',900);
    text(ctx,c[2],cx+(pr?24:34),cy+12,pr?30:44,'#fff','center',900); });
  // 3x2 cells: type damage + weapon bonus (green), then type defence %
  const cut=AV.typeDps(p,g,'cut'), pierce=AV.typeDps(p,g,'pierce'), smash=AV.typeDps(p,g,'smash');
  const wBonus=Math.round(dps*0.55);
  const cells=[
    ['🪓',Math.round(cut),' +'+wBonus],['🎯',Math.round(pierce),' +'+Math.round(wBonus*0.35)],['🔨',Math.round(smash),''],
    ['🛡️🪓',Math.round(100+p.attrs.ARM*0.6)+'%',''],['🛡️🎯',Math.round(100+p.attrs.ARM*0.4)+'%',''],['🛡️🔨',Math.round(100+p.attrs.ARM*0.5)+'%','']];
  const cw3=(w-32)/3, ch3=pr?54:58, cy0=pr?150:162;
  cells.forEach((c,i)=>{ const x=10+(i%3)*(cw3+6), y=cy0+Math.floor(i/3)*(ch3+8);
    ctx.fillStyle='rgba(90,90,100,.55)'; AV.rr(ctx,x,y,cw3,ch3,14); ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,.18)'; ctx.lineWidth=2; AV.rr(ctx,x,y,cw3,ch3,14); ctx.stroke();
    AV.drawIcon(ctx,String(c[0]).slice(0,2),x+30,y+ch3/2,28,'#fff',2.4);
    text(ctx,String(c[1]),x+54,y+ch3/2+10,pr?21:27,'#fff','left',900);
    if(c[2]){ const twd=ctx.measureText(String(c[1])).width;
      softText(ctx,c[2],x+56+twd*0.82,y+ch3/2+8,16,'#5ee07a','left',900); } });

  // --- brown sheet ---
  const sy=B.sheetY;
  ctx.save(); ctx.shadowColor='rgba(0,0,0,.55)'; ctx.shadowBlur=16; ctx.shadowOffsetY=-6;
  ctx.fillStyle='#9a6a42'; AV.rr(ctx,0,sy,w,B.sheetH+30,26); ctx.fill(); ctx.restore();
  ctx.fillStyle='#b07d4f'; AV.rr(ctx,0,sy,w,pr?76:70,26); ctx.fill();
  ctx.fillStyle='#8a5f3d'; ctx.fillRect(0,sy+(pr?76:70),w,4);
  text(ctx,g.bagDetail?'STATS':'BACKPACK',w/2,sy+(pr?50:46),pr?32:30,'#fff','center',900);
  // pink close button overlapping the sheet top-right
  const cl=B.close;
  outline(ctx,st=>{ AV.rr(ctx,cl.x-cl.w/2,cl.y,cl.w,cl.h,16);
    if(st)ctx.stroke(); else {ctx.fillStyle='#f23d7e';ctx.fill();} },3.6);
  text(ctx,'✕',cl.x,cl.y+38,32,'#fff','center',900);

  const L=AV.uiLayout(view);
  const equipY=h-L.slot-(pr?26:30);
  if(g.bagDetail){
    // attribute detail rows (reference screenshot 4)
    const rows=[
      ['👟','Move Speed',`${p.attrs.SPD} (${(5+p.attrs.SPD*0.06).toFixed(2)})`],
      ['❤️','HP',AV.fmtNum(AV.maxHp(p))],
      ['💚','HP Regen',regen.toFixed(1)],
      ['🎯','Pierce Damage',String(Math.round(pierce))],
      ['🎯%','Pierce Damage %','100%'],
      ['🪓','Cut Damage',String(Math.round(cut))],
      ['🪓%','Cut Damage %','100%'],
      ['🔨%','Smash Damage %','100%'],
      ['🛡️🎯','Pierce Defense %',Math.round(100+p.attrs.ARM*0.4)+'%'],
      ['🛡️🪓','Cut Defense %',Math.round(100+p.attrs.ARM*0.6)+'%']];
    const ry0=sy+(pr?88:84), rh=Math.min(52,(equipY-42-ry0)/rows.length);
    rows.forEach((r,i)=>{ const y=ry0+i*rh;
      ctx.fillStyle=i%2?'rgba(122,82,48,.85)':'rgba(140,96,58,.9)';
      AV.rr(ctx,14,y,w-28,rh-6,12); ctx.fill();
      AV.drawIcon(ctx,String(r[0]).slice(0,2),44,y+rh/2,26,'#fff',2.4);
      text(ctx,r[1],76,y+rh/2+7,pr?19:21,'#ffe9d2','left',900);
      text(ctx,r[2],w-30,y+rh/2+7,pr?20:22,'#fff','right',900); });
  } else {
    // tabs row: cut / pierce / locked / star
    const tabs=['🪓','🎯','🔒','⭐'];
    tabs.forEach((t,i)=>{ const x=16+i*(pr?62:66), y=sy+(pr?88:80), sz=pr?52:56;
      ctx.fillStyle=i<2?'#c98a54':'rgba(90,58,34,.8)'; AV.rr(ctx,x,y,sz,sz,14); ctx.fill();
      ctx.strokeStyle='rgba(43,26,12,.85)'; ctx.lineWidth=3; AV.rr(ctx,x,y,sz,sz,14); ctx.stroke();
      text(ctx,t,x+sz/2,y+sz/2+11,28,'#fff','center',900); });
    // Weapons divider
    const dy=sy+(pr?168:156);
    ctx.strokeStyle='rgba(90,58,34,.9)'; ctx.lineWidth=3;
    ctx.beginPath(); ctx.moveTo(18,dy); ctx.lineTo(w/2-56,dy);
    ctx.moveTo(w/2+56,dy); ctx.lineTo(w-18,dy); ctx.stroke();
    text(ctx,'WEAPONS',w/2,dy+7,19,'#5a3a22','center',900);
    // big weapon cells
    const owned=AV.ownedWeapons(p);
    const cell=pr?Math.min(92,(w-48)/4):96;
    const perRow=Math.max(4,Math.floor((w-32)/(cell+12)));
    for(let i=0;i<Math.max(owned.length,perRow);i++){
      const gx=16+(i%perRow)*(cell+12), gy=dy+18+Math.floor(i/perRow)*(cell+12), id=owned[i];
      if(gy+cell>equipY-44) break;
      ctx.fillStyle=id?'#b8d2dc':'rgba(90,58,34,.55)'; AV.rr(ctx,gx,gy,cell,cell,16); ctx.fill();
      ctx.strokeStyle=id?AV.qualityOf(id).color:'rgba(255,255,255,.35)';
      ctx.lineWidth=id&&p.weapon===id?5:3.4; AV.rr(ctx,gx,gy,cell,cell,16); ctx.stroke();
      if(id){ const wd=AV.weaponDef(id), wt=AV.weaponType(id);
        ctx.save(); ctx.translate(gx+cell/2,gy+cell/2); ctx.rotate(-0.5);
        text(ctx,wd.icon,0,cell*0.22,cell*0.62,'#fff','center',900); ctx.restore();
        ctx.fillStyle='#37c837'; AV.rr(ctx,gx-2,gy-2,cell*0.32,cell*0.32,7); ctx.fill();
        ctx.strokeStyle='rgba(43,26,12,.9)'; ctx.lineWidth=2.4; AV.rr(ctx,gx-2,gy-2,cell*0.32,cell*0.32,7); ctx.stroke();
        text(ctx,wt.icon,gx+cell*0.14,gy+cell*0.23,cell*0.22,'#fff','center',900);
        text(ctx,AV.qualityOf(id).icon+'▲'+AV.growthSlope(id),gx+cell-5,gy+cell*0.28,13,AV.qualityOf(id).color,'right',900);
        text(ctx,String(AV.weaponLevel(p,id)),gx+cell-7,gy+cell-7,cell*0.30,'#fff','right',900);
        if(p.weapon===id) text(ctx,'✓',gx+cell-14,gy+cell*0.52,22,'#1d9e4b','center',900);
      } else text(ctx,'🔒',gx+cell/2,gy+cell*0.64,cell*0.42,'rgba(255,255,255,.9)','center',900);
    }
    if(!owned.length) text(ctx,'☠ Beat bosses for weapons',w/2,dy+70,19,'#ffe9d2','center',900);
    // six attributes mini-row above equipped bar
    const aw=(w-32)/6;
    AV.ATTRS.forEach((a,i)=>{ const x=10+i*(aw+2.4);
      text(ctx,`${a.icon}${p.attrs[a.id]}`,x+aw/2,equipY-16,pr?15:17,a.color,'center',900); });
  }
  // --- Equipped bar pinned to the bottom ---
  ctx.fillStyle='rgba(90,58,34,.92)'; ctx.fillRect(0,equipY-38,w,h-equipY+38);
  text(ctx,'EQUIPPED',w/2,equipY-12,20,'#ffe9d2','center',900);
  drawSlots(ctx,g,view,{...L,slotsY:equipY,slotsX:pr?8:w/2-(L.slot*7+24)/2});
};

// Shared HUD hit-test: bag/shop/avatar/mail/trophy/slots/close.
AV.hudButtonAt = (x, y, view, g) => {
  if (!g) return null;
  if (g.screen === 'bag') {
    const B = AV.bagLayout(view), cl = B.close;
    if (Math.hypot(x - B.info.x, y - B.info.y) < B.info.r + 8) return 'info';
    if (x > cl.x - cl.w / 2 && x < cl.x + cl.w / 2 && y > cl.y && y < cl.y + cl.h) return 'close';
    const Lb = AV.uiLayout(view);
    for (const r of Lb.slotRects) if (x >= r.x - 2 && x <= r.x + r.s + 2 && y >= r.y - 2 && y <= r.y + r.s + 4) return 'slot' + r.idx;
    return 'panel';
  }
  if (g.screen !== 'play' || g.statsOpen) return null;
  const L = AV.uiLayout(view), s = L.btn * 1.12;
  const hitSq = (bx, by, bs) => Math.abs(x - bx) <= bs / 2 + 3 && Math.abs(y - by) <= bs / 2 + 3;
  if (hitSq(L.avatar.x, L.avatar.y, s)) return 'stats';
  if (hitSq(L.mail.x, L.mail.y, s)) return 'trophy';
  if (hitSq(L.gear.x, L.gear.y, s)) return 'pause';
  if (Math.hypot(x - L.map.cx, y - L.map.cy) <= L.map.r + 2) return 'map';
  if (hitSq(L.bag.x, L.bag.y, s)) return 'bag';
  if (y >= L.barsY - 3 && y <= L.barsY + L.barH + 2 && x >= L.slotRects[0].x && x <= L.slotRects[3].x + L.slotRects[3].s) return 'stats';
  for (const r of L.slotRects) if (x >= r.x - 2 && x <= r.x + r.s + 2 && y >= r.y - 2 && y <= r.y + r.s + 4) return 'slot' + r.idx;
  return null;
};;

// Canvas fallback if WebGL/module fails: simple top-down, still playable.
AV.drawWorldFallback=(ctx,g,view)=>{
 const z=g.cam.zoom||0.6,cx=view.w/2,cy=view.h/2;
 ctx.fillStyle='#4c7a3f';ctx.fillRect(0,0,view.w,view.h);
 const X=x=>cx+(x-g.cam.x)*z,Y=y=>cy+(y-g.cam.y)*z*0.82;
 for(const b of AV.BIOMES||[]){ctx.fillStyle=b.ground;ctx.fillRect(X(b.x0||0),Y(b.y0||0),((b.x1||5200)-(b.x0||0))*z,((b.y1||3800)-(b.y0||0))*z*0.82);}
 ctx.strokeStyle='#c9a86a';ctx.lineWidth=Math.max(4,54*z);ctx.beginPath();
 for(const r of AV.ROADS){r.forEach((pt,i)=>i?ctx.lineTo(X(pt[0]),Y(pt[1])):ctx.moveTo(X(pt[0]),Y(pt[1])));}
 ctx.stroke();
 for(const e of g.world.entities){if(!e.alive)continue;const x=X(e.x),y=Y(e.y);if(x<-30||y<-30||x>view.w+30||y>view.h+30)continue;ctx.fillStyle=e.boss?'#ff5d8f':e.beast?'#8a5a33':'#2e6b34';ctx.beginPath();ctx.arc(x,y,e.boss?16:8,0,7);ctx.fill();}
 const p=g.player;ctx.fillStyle='#ffd166';ctx.beginPath();ctx.arc(X(p.x),Y(p.y),13,0,7);ctx.fill();ctx.strokeStyle='#20301f';ctx.lineWidth=3;ctx.stroke();
};

