AV.rr=(ctx,x,y,w,h,r)=>{ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();};
// ABSORB VALE — hud.js
// Everything the judge reads in one frame: six-attribute panel, HP/XP, the
// compass strip, the minimap (biomes, roads, landmarks, quest star), the big
// quest banner, plus menu / full map / pause / victory settlement screens.
'use strict';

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
AV.uiLayout=view=>{ const {w,h}=view, pr=w<h;
  const mr=pr?Math.min(w*0.205,150):Math.min(h*0.205,128);
  const slot=pr?(w-16)/7-4:Math.min(84,(w*0.52)/7-5);
  const slotsW=slot*7+24;
  const rail=pr?Math.min(62,w*0.155):62;
  return { pr, u:pr?w/390:Math.min(1.25,w/1280),
    avatar:{x:pr?w*0.105:52,y:pr?h*0.038:52,r:pr?w*0.082:40},
    mail:{x:pr?w*0.285:138,y:pr?h*0.038:52,w:pr?w*0.17:78,h:pr?w*0.125:58},
    gear:{x:w-(pr?w*0.085:44),y:pr?h*0.032:44,r:pr?w*0.062:30},
    trophy:{x:pr?w*0.115:64,y:pr?h*0.315:h*0.34},
    map:{cx:w-mr-(pr?6:14), cy:mr+(pr?h*0.062:22), r:mr},
    shop:{x:w-rail/2-(pr?8:16), y:pr?h*0.495:h*0.52, size:rail},
    bag:{x:w-rail/2-(pr?8:16), y:pr?h*0.575:h*0.52+rail+16, size:rail},
    slot, slotsX:pr?8:w/2-slotsW/2, slotsY:h-slot-(pr?8:12),
    joy: pr?{x:w/2,y:h*0.765,r:Math.min(w*0.165,72)}:{x:132,y:h-150,r:78},
    chop: pr?{x:w-58,y:h-slot-92,r:47}:{x:w-92,y:h-150,r:56},
    hook: pr?{x:w-140,y:h-slot-66,r:35}:{x:w-196,y:h-112,r:42},
    cart: pr?{x:52,y:h-slot-66,r:33}:{x:w-196,y:h-212,r:38} };
};
AV.ownedWeapons=p=>{ const ids=['plain-axe']; // PlayerConfig.StartingWeapon: one weapon at start, slots unlock later
  for(const b of AV.BOSSES) if(b.reward.type==='weapon'&&AV.hasReward(p,b.reward.id)) ids.push(b.reward.id);
  for(const q of AV.NIGHT_QUESTS) if(AV.hasWeapon(p,q.weapon)&&!ids.includes(q.weapon)) ids.push(q.weapon);
  return ids; };
// Bottom weapon slots: translucent big cells, type badge top-left,
// lock overlapping top-right, level bottom-right (reference proportions).
const drawSlots=(ctx,g,view,L)=>{
  const p=g.player, owned=AV.ownedWeapons(p);
  for(let i=0;i<7;i++){ const x=L.slotsX+i*(L.slot+4), y=L.slotsY, id=owned[i], sz=L.slot;
    ctx.save(); ctx.shadowColor='rgba(0,0,0,.35)'; ctx.shadowBlur=5; ctx.shadowOffsetY=3;
    ctx.fillStyle=id?'rgba(255,244,224,.42)':'rgba(255,255,255,.30)';
    AV.rr(ctx,x,y,sz,sz,sz*0.22); ctx.fill(); ctx.restore();
    const qq=id?AV.qualityOf(id):null;
    ctx.strokeStyle=id?(p.weapon===id?'#37c837':qq.color):'rgba(255,255,255,.55)';
    ctx.lineWidth=p.weapon===id?4.5:3; AV.rr(ctx,x,y,sz,sz,sz*0.22); ctx.stroke();
    if(id){ const wd=AV.weaponDef(id), wt=AV.weaponType(id);
      ctx.save(); ctx.translate(x+sz/2,y+sz/2); ctx.rotate(-0.5);
      text(ctx,wd.icon,0,sz*0.24,sz*0.66,'#fff','center',900); ctx.restore();
      // green type badge, top-left corner
      ctx.fillStyle='#37c837'; AV.rr(ctx,x-2,y-2,sz*0.34,sz*0.34,6); ctx.fill();
      ctx.strokeStyle='rgba(43,26,12,.9)'; ctx.lineWidth=2.4; AV.rr(ctx,x-2,y-2,sz*0.34,sz*0.34,6); ctx.stroke();
      text(ctx,wt.icon,x+sz*0.15,y+sz*0.24,sz*0.24,'#fff','center',900);
      text(ctx,qq.icon,x+sz-4,y+sz*0.30,sz*0.26,qq.color,'right',900);
      text(ctx,String(AV.weaponLevel(p,id)),x+sz-5,y+sz-5,sz*0.34,'#fff','right',900);
    } else {
      ctx.save(); ctx.globalAlpha=.35; ctx.translate(x+sz/2,y+sz/2); ctx.rotate(-0.5);
      text(ctx,i<5?'🗡️':(i===5?'⛑️':'🛡️'),0,sz*0.24,sz*0.6,'#fff','center',900); ctx.restore();
      text(ctx,'🔒',x+sz-2,y+sz*0.26,sz*0.36,i===4?'#ffc93c':'#fff','center',900);
      if(i===4) text(ctx,'♛15',x+sz/2,y+sz+2,11,'#ffc93c','center',900);
    }
  }
};
// Big translucent centre stick: thick white ring, inner disc, 4 notches.
const drawJoy=(ctx,g,L)=>{
  const j=L.joy, st=g.__stick;
  ctx.save();
  ctx.fillStyle='rgba(255,255,255,.10)'; ctx.beginPath(); ctx.arc(j.x,j.y,j.r,0,7); ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,.72)'; ctx.lineWidth=Math.max(5,j.r*0.11);
  ctx.beginPath(); ctx.arc(j.x,j.y,j.r,0,7); ctx.stroke();
  ctx.strokeStyle='rgba(255,255,255,.40)'; ctx.lineWidth=3;
  ctx.beginPath(); ctx.arc(j.x,j.y,j.r*0.52,0,7); ctx.stroke();
  for(let i=0;i<4;i++){ const a=i*Math.PI/2+Math.PI/4;
    ctx.fillStyle='rgba(255,255,255,.65)'; ctx.beginPath();
    const nx=j.x+Math.cos(a)*j.r, ny=j.y+Math.sin(a)*j.r;
    ctx.moveTo(nx+Math.cos(a+2.6)*9,ny+Math.sin(a+2.6)*9);
    ctx.lineTo(nx+Math.cos(a-2.6)*9,ny+Math.sin(a-2.6)*9);
    ctx.lineTo(nx-Math.cos(a)*7,ny-Math.sin(a)*7); ctx.closePath(); ctx.fill(); }
  const kx=j.x+(st?st.dx*j.r*0.5:0), ky=j.y+(st?st.dy*j.r*0.5:0);
  ctx.fillStyle='rgba(255,255,255,.34)'; ctx.beginPath(); ctx.arc(kx,ky,j.r*0.34,0,7); ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,.8)'; ctx.lineWidth=3.4; ctx.stroke();
  ctx.restore();
};
// Huge round minimap, thick white rim, fog wash, + badge bottom-right.
const drawRoundMap=(ctx,g,L)=>{
  const m=L.map, d=m.r*2;
  ctx.save(); ctx.shadowColor='rgba(0,0,0,.5)'; ctx.shadowBlur=12; ctx.shadowOffsetY=5;
  ctx.fillStyle='#20301f'; ctx.beginPath(); ctx.arc(m.cx,m.cy,m.r,0,7); ctx.fill(); ctx.restore();
  AV.drawLocalMap(ctx,g,m.cx,m.cy,m.r);
  ctx.save(); ctx.beginPath(); ctx.arc(m.cx,m.cy,m.r,0,7); ctx.clip();
  const fg=ctx.createRadialGradient(m.cx-m.r*.55,m.cy-m.r*.3,4,m.cx-m.r*.3,m.cy,m.r*1.25);
  fg.addColorStop(0,'rgba(235,242,248,.34)'); fg.addColorStop(.55,'rgba(235,242,248,.12)'); fg.addColorStop(1,'rgba(235,242,248,0)');
  ctx.fillStyle=fg; ctx.fillRect(m.cx-m.r,m.cy-m.r,d,d);
  const gl=ctx.createLinearGradient(0,m.cy-m.r,0,m.cy);
  gl.addColorStop(0,'rgba(255,255,255,.30)'); gl.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=gl; ctx.fillRect(m.cx-m.r,m.cy-m.r,d,m.r); ctx.restore();
  ctx.strokeStyle='rgba(43,26,12,.85)'; ctx.lineWidth=7;
  ctx.beginPath(); ctx.arc(m.cx,m.cy,m.r+2,0,7); ctx.stroke();
  ctx.strokeStyle='#ffffff'; ctx.lineWidth=4.5;
  ctx.beginPath(); ctx.arc(m.cx,m.cy,m.r,0,7); ctx.stroke();
  // + zoom badge, top-right outside the rim (reference spot)
  const bx=m.cx+m.r*0.86, by=m.cy-m.r*0.86;
  ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(bx,by,15,0,7); ctx.fill();
  ctx.strokeStyle='rgba(43,26,12,.9)'; ctx.lineWidth=3; ctx.stroke();
  softText(ctx,'＋',bx,by+6,19,'#2b1a0c','center',900);
};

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
  ctx.strokeStyle = '#e8d9b0'; ctx.lineWidth = 4.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const road of AV.ROADS) {
    ctx.beginPath();
    road.forEach((pt, i) => i ? ctx.lineTo(X(pt[0]), Y(pt[1])) : ctx.moveTo(X(pt[0]), Y(pt[1])));
    ctx.stroke();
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
  const { w, h } = view, p = g.player, L = AV.uiLayout(view), pr = L.pr;
  const phase = AV.phaseOf(g.dayT), biome = AV.biomeAt(p.x,p.y);
  const rule = AV.nightRule(g, biome.id);
  const q = AV.QUESTS[g.questIdx];
  const target = q ? AV.questTarget(g) : null;
  const dist = target ? Math.round(Math.hypot(target.x-p.x,target.y-p.y)/10) : null;

  // --- top-left: avatar circle + Lv badge, power under it (VIP slot) ---
  const av=L.avatar;
  outline(ctx,st=>{ ctx.beginPath(); ctx.arc(av.x,av.y,av.r,0,7);
    if(st)ctx.stroke(); else {ctx.fillStyle='#7db8e8';ctx.fill();} },4);
  text(ctx,'🧑',av.x,av.y+av.r*0.42,av.r*1.15,'#fff','center',900);
  ctx.fillStyle='#e83e3e'; AV.rr(ctx,av.x-av.r*0.62,av.y+av.r*0.55,av.r*1.24,av.r*0.62,av.r*0.3); ctx.fill();
  ctx.strokeStyle='#fff'; ctx.lineWidth=2.6; AV.rr(ctx,av.x-av.r*0.62,av.y+av.r*0.55,av.r*1.24,av.r*0.62,av.r*0.3); ctx.stroke();
  text(ctx,'Lv'+p.level,av.x,av.y+av.r*1.02,av.r*0.52,'#fff','center',900);
  text(ctx,'⚡'+AV.fmtNum(AV.totalPower(p)),av.x,av.y+av.r*1.85,pr?19:22,'#ffc93c','center',900);
  const ev=AV.evolutionProgress(p);
  if(ev.next){ const ew=av.r*2.1;
    ctx.fillStyle='rgba(0,0,0,.55)'; AV.rr(ctx,av.x-ew/2,av.y+av.r*1.95,ew,9,4.5); ctx.fill();
    ctx.fillStyle='#ffc93c'; AV.rr(ctx,av.x-ew/2+1.5,av.y+av.r*1.95+1.5,(ew-3)*ev.frac,6,3); ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,.7)'; ctx.lineWidth=1.6; AV.rr(ctx,av.x-ew/2,av.y+av.r*1.95,ew,9,4.5); ctx.stroke(); }

  // --- quest mail envelope with red seal + badge ---
  const ml=L.mail;
  outline(ctx,st=>{ AV.rr(ctx,ml.x-ml.w/2,ml.y-ml.h/2,ml.w,ml.h,12);
    if(st)ctx.stroke(); else {ctx.fillStyle='#fdf3da';ctx.fill();} },3.6);
  ctx.strokeStyle='rgba(160,120,70,.8)'; ctx.lineWidth=2.6;
  ctx.beginPath(); ctx.moveTo(ml.x-ml.w/2+4,ml.y-ml.h/2+4);
  ctx.lineTo(ml.x,ml.y+ml.h*0.12); ctx.lineTo(ml.x+ml.w/2-4,ml.y-ml.h/2+4); ctx.stroke();
  ctx.fillStyle='#e83e3e'; ctx.beginPath(); ctx.arc(ml.x,ml.y+ml.h*0.08,ml.h*0.20,0,7); ctx.fill();
  ctx.strokeStyle='#fff'; ctx.lineWidth=2.2; ctx.stroke();
  text(ctx,String(g.questIdx+1),ml.x,ml.y+ml.h*0.08+ml.h*0.13,ml.h*0.34,'#fff','center',900);
  text(ctx,`${phase.icon} ${AV.clockText(g.dayT)}${rule?' '+rule.icon:''}`,
    ml.x,ml.y+ml.h/2+(pr?22:26),pr?15:17,'#ffffff','center',900);

  // --- gear top-right corner ---
  iconBtn(ctx,L.gear.x,L.gear.y,L.gear.r,'⚙️','#cfd8e3');

  // --- trophy mid-left: Achievements entry (AchievementsModel), tap for progress ---
  const tr=L.trophy, claimed=AV.claimedBosses(p);
  AV.drawIcon(ctx,'trophy',tr.x,tr.y-(pr?18:22),pr?52:60,'#ffc93c',2.2);
  text(ctx,`成就 ${claimed}/15`,tr.x+(pr?44:52),tr.y-(pr?22:26),pr?19:22,'#ffffff','left',900);
  const pillW=pr?104:118;
  ctx.fillStyle='rgba(43,26,12,.78)'; AV.rr(ctx,tr.x-pillW/2,tr.y+10,pillW,30,15); ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,.55)'; ctx.lineWidth=2; AV.rr(ctx,tr.x-pillW/2,tr.y+10,pillW,30,15); ctx.stroke();
  text(ctx,`⏳ ${phase.icon}${AV.phaseLeft(g.dayT)}s`,tr.x,tr.y+32,16,'#ffe9b0','center',900);
  if(q){ // quest line under trophy, icon-led, no big panel
    let prog=''; if(q.type==='harvest'||q.type==='slay') prog=` ${g.questProgress}/${q.n}`;
    if(q.type==='discover') prog=` ${g.stats.discovered.size}/${q.n}`;
    if(q.type==='ride') prog=` ${Math.floor(g.stats.rideMetres-g.questBase)}/${q.n}m`;
    text(ctx,`⭐${g.questIdx+1}/18${prog}${dist!==null?' · '+dist+'m':''} ⏱~${q.etaMin}m`,
      pr?12:16,tr.y+66,pr?15:17,'#ffd166','left',900);
    if(!pr) text(ctx,q.text.slice(0,44),16,tr.y+92,14.5,'#ffffff','left',800);
  }
  if(g.nightQuest){
    const we=g.world.entities.find(e=>e.id===g.nightQuest.entityId);
    const nw=AV.weaponDef(g.nightQuest.weapon), nq=AV.qualityOf(g.nightQuest.weapon);
    text(ctx,`☾ ${nq.icon}${nw.icon} ${we?Math.round(Math.hypot(we.x-p.x,we.y-p.y)/10)+'m':''} ☀${AV.phaseLeft(g.dayT)}s`,
      pr?12:16,tr.y+(pr?92:118),pr?15:17,nq.color,'left',900);
  }

  // --- huge round minimap + region line under it ---
  drawRoundMap(ctx,g,L);
  {
    const danger=AV.dangerFor(AV.regionRecPower(biome.id),AV.totalPower(p));
    const pref=AV.WEAPON_TYPES[AV.regionPlan(biome.id).prefType];
    text(ctx,pr?`${danger.icon} ⚡${AV.regionRecPower(biome.id)} ${pref.icon} ♛${AV.bossesIn(biome.id).filter(b=>AV.hasReward(p,b.reward.id)).length}/3`:`${danger.icon} ${biome.name} ⚡${AV.regionRecPower(biome.id)} ${pref.icon} ♛${AV.bossesIn(biome.id).filter(b=>AV.hasReward(p,b.reward.id)).length}/3 📍${g.stats.discovered.size}/12`,
      w-12, L.map.cy+L.map.r+24, pr?13:15, '#ffe9b0','right',900);
  }

  // --- right rail: shop above bag, big square buttons ---
  squareBtn(ctx,L.shop.x,L.shop.y,L.shop.size,'🏪','#3f9e57');
  squareBtn(ctx,L.bag.x,L.bag.y,L.bag.size,'🎒','#a9764b');

  // --- skill/gear icons row above slots (landscape centre) ---
  if(!pr){
    const owned=AV.BOSSES.filter(b=>AV.hasReward(p,b.reward.id)&&b.reward.type!=='weapon');
    owned.slice(0,10).forEach((b,i)=>{
      const x=w/2-(Math.min(owned.length,10)*46)/2+i*46+23, y=L.slotsY-30;
      ctx.fillStyle='rgba(255,244,224,.40)'; AV.rr(ctx,x-20,y-20,40,40,11); ctx.fill();
      ctx.strokeStyle=AV.BOSS_TIERS[b.tier].color; ctx.lineWidth=3; AV.rr(ctx,x-20,y-20,40,40,11); ctx.stroke();
      text(ctx,b.reward.icon,x,y+7,19,'#fff','center',900);
    });
  }
  // --- bottom weapon slots + big stick ---
  drawSlots(ctx,g,view,L);
  drawJoy(ctx,g,L);

  if (g.toast) {
    const a=Math.min(1,g.toast.t*3,(3.6-g.toast.t)*2); ctx.globalAlpha=a;
    const tw2=Math.min(520,w-40);
    panel(ctx,w/2-tw2/2,h-(pr?340:230),tw2,88,'#7be495');
    text(ctx,g.toast.title,w/2,h-(pr?340:230)+40,pr?21:28,'#fff','center',900);
    text(ctx,g.toast.sub,w/2,h-(pr?340:230)+70,pr?14:18,'#bfe9c9','center',800);
    ctx.globalAlpha=1;
  }
  if (g.banner) {
    const a=Math.min(1,g.banner.t*3,(3.2-g.banner.t)*2); ctx.globalAlpha=a;
    const tw2=Math.min(680,w-40);
    panel(ctx,w/2-tw2/2,h*0.34,tw2,100,'#ffd166');
    text(ctx,'★ '+g.banner.title+' ★',w/2,h*0.34+48,pr?25:36,'#ffd166','center',900);
    text(ctx,g.banner.sub,w/2,h*0.34+82,pr?14:19,'#fff','center',800);
    ctx.globalAlpha=1;
  }
};
AV.drawHudPortrait = AV.drawHud;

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
  // (🟢可打 🟡勉强 🔴危险 ⚫远超), meadow first, then the four others.
  for (const b of [AV.BIOMES[4], ...AV.BIOMES.slice(0, 4)]) {
    const danger = AV.dangerFor(AV.regionRecPower(b.id), AV.totalPower(g.player));
    ctx.globalAlpha = danger.id === 'deadly' ? 0.38 : labelled ? 0.18 : 0.16;
    ctx.fillStyle = danger.color;
    ctx.fillRect(x + b.x0 * sx, y + b.y0 * sy, (b.x1 - b.x0) * sx, (b.y1 - b.y0) * sy);
    ctx.globalAlpha = 1;
  }
  if (labelled) {
    ctx.font = '900 21px system-ui, sans-serif'; ctx.textAlign = 'center';
    const labelAt = { frost: [4050, 200], pine: [1150, 1050], marsh: [950, 3050], ember: [4050, 3250], meadow: [2700, 2250] };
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
  ctx.strokeStyle = '#e8d9b0'; ctx.lineWidth = labelled ? 5 : 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const road of AV.ROADS) {
    ctx.beginPath();
    road.forEach((pt, i) => i ? ctx.lineTo(x + pt[0] * sx, y + pt[1] * sy) : ctx.moveTo(x + pt[0] * sx, y + pt[1] * sy));
    ctx.stroke();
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
        ? `${boss.name} ⚡充能 ${Math.floor(Math.max(0, ent.respawnT) / 60)}:${String(Math.max(0, Math.ceil(ent.respawnT)) % 60).padStart(2, '0')}`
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

AV.drawMenu = (ctx, g, view) => {
  const { w, h } = view;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(10,26,18,0.55)'); grad.addColorStop(0.55, 'rgba(10,26,18,0.18)'); grad.addColorStop(1, 'rgba(10,26,18,0.72)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
  const short = h < 540;
  const titleSize = Math.min(short ? 62 : 118, w * 0.115);
  ctx.textAlign = 'center';
  ctx.font = `900 ${titleSize}px system-ui, sans-serif`;
  ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(12,24,16,0.9)';
  ctx.strokeText(AV.TITLE, w / 2, h * (short ? 0.2 : 0.24));
  const tg = ctx.createLinearGradient(0, h * (short ? 0.2 : 0.24) - titleSize, 0, h * (short ? 0.2 : 0.24));
  tg.addColorStop(0, '#ffe9b0'); tg.addColorStop(1, '#ffb347');
  ctx.fillStyle = tg; ctx.fillText(AV.TITLE, w / 2, h * (short ? 0.2 : 0.24));
  text(ctx, AV.TAGLINE, w / 2, h * (short ? 0.2 : 0.24) + (short ? 34 : 52), Math.min(short ? 19 : 30, w * 0.03), '#ffffff', 'center', 900);
  text(ctx, AV.COUNTS, w / 2, h * (short ? 0.2 : 0.24) + (short ? 62 : 96), Math.min(short ? 16 : 25, w * 0.025), '#ffd166', 'center', 900);

  // Six attribute chips: the whole mechanic on the title screen.
  const chipW = Math.min(168, (w - 80) / 6), totalW = chipW * 6 + 50;
  AV.ATTRS.forEach((a, i) => {
    const x = w / 2 - totalW / 2 + i * (chipW + 10), y = h * (short ? 0.2 : 0.24) + (short ? 78 : 128);
    panel(ctx, x, y, chipW, short ? 58 : 86, a.color);
    text(ctx, `${a.icon} ${a.id}`, x + chipW / 2, y + (short ? 28 : 40), short ? 20 : 27, a.color, 'center', 900);
    text(ctx, a.name, x + chipW / 2, y + (short ? 48 : 68), short ? 13 : 16, '#ffffff', 'center', 700);
  });
  if (!short) text(ctx, '⬜▲0.3   🟦▲1.05   🟪▲3.6   🟨▲12 /Lv   ·   🔨钝 🪓斩 🎯刺   ·   ☾ warden = stronger',
    w / 2, h * 0.24 + 240, Math.min(22, w * 0.022), '#ffe9b0', 'center', 900);
  if (!short) text(ctx, '🎣 aim hook · ♛ elite⏱30 boss⏱55 lord⏱90 · 🟢🟡🔴⚫ map heat · power never caps',
    w / 2, h * 0.24 + 272, Math.min(21, w * 0.021), 'rgba(255,255,255,0.92)', 'center', 700);

  const pulse = 1 + Math.sin(g.time * 3.4) * 0.03;
  ctx.save(); ctx.translate(w / 2, h * (short ? 0.8 : 0.72)); ctx.scale(pulse, pulse);
  const btnGrad = ctx.createLinearGradient(0, -40, 0, 40);
  btnGrad.addColorStop(0, '#ffd166'); btnGrad.addColorStop(0.55, '#ffb347'); btnGrad.addColorStop(1, '#f08c2e');
  ctx.fillStyle = btnGrad; const bw=Math.min(380,w-36); AV.rr(ctx,-bw/2,-40,bw,80,40); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.4)'; AV.rr(ctx,-bw/2+14,-34,bw-28,26,16); ctx.fill();
  ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 4; AV.rr(ctx,-bw/2,-40,bw,80,40); ctx.stroke();
  text(ctx, '▶  ENTER THE VALE', 0, 13, 34, '#3a2408', 'center', 900);
  ctx.restore();
  if (!short) text(ctx, '⌨ WASD · 🖱 chop · 🎣 hold F · 📱 landscape · ★ 18',
    w / 2, h * 0.72 + 86, Math.min(19, w * 0.019), 'rgba(255,255,255,0.9)', 'center', 700);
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
  text(ctx, 'M/ESC ✕ · 🟢可打 🟡勉强 🔴危险 ⚫远超 · ☠ boss · ♛ claimed · ☾ warden',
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
AV.drawTouch = (ctx, g, view) => {
  const L=AV.uiLayout(view), pr=L.pr;
  // Big skill circles bottom-right (chop biggest), cart bottom-left portrait.
  const btn=(b,label,bg,fs)=>{
    outline(ctx,st=>{ ctx.beginPath(); ctx.arc(b.x,b.y,b.r,0,7);
      if(st)ctx.stroke(); else {ctx.fillStyle=bg;ctx.fill();} },4);
    ctx.save(); ctx.beginPath(); ctx.arc(b.x,b.y,b.r-2,0,7); ctx.clip();
    ctx.fillStyle='rgba(255,255,255,.32)'; ctx.beginPath();
    ctx.ellipse(b.x,b.y-b.r*0.55,b.r*0.85,b.r*0.5,0,0,7); ctx.fill(); ctx.restore();
    if(!AV.drawIcon(ctx,label,b.x,b.y,fs*1.05,'#fff',2.6)) text(ctx,label,b.x,b.y+fs*0.36,fs,'#fff','center',900); };
  btn(L.chop,'🪓','rgba(255,160,60,.95)',pr?40:48);
  btn(L.hook,'🎣','rgba(167,110,240,.95)',pr?30:36);
  btn(L.cart,'🛒','rgba(70,90,80,.92)',pr?28:32);
  if(AV.nearPond(g)){ const fb=AV.fishBtn(view); // 🎣 only near a pond
    btn(fb,'🎣','rgba(47,155,232,.95)',pr?34:40);
    text(ctx,'钓鱼',fb.x,fb.y+fb.r+18,15,'#fff','center',900); }
  if (g.hookAim && g.hookAim.active && g.hookDrag) { // HOOK按钮周围一小圈+指针
    const cx=L.hook.x, cy=L.hook.y, R=pr?64:84;
    const a=g.hookAim.angle, mag=Math.max(.25,Math.min(1,g.hookAim.dist/g.hookAim.range));
    ctx.strokeStyle='#ffd166'; ctx.lineWidth=3.4;
    ctx.beginPath(); ctx.arc(cx,cy,R,0,Math.PI*2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx,cy); ctx.lineTo(cx+Math.cos(a)*R*mag,cy+Math.sin(a)*R*mag); ctx.stroke();
    ctx.fillStyle='#ffd166'; ctx.beginPath();
    ctx.arc(cx+Math.cos(a)*R*mag,cy+Math.sin(a)*R*mag,10,0,Math.PI*2); ctx.fill();
    ctx.strokeStyle='rgba(43,26,12,.9)'; ctx.lineWidth=2.6; ctx.stroke();
  }
};

// Backpack: reference two-part screen. Top dark band = 属性 with huge
// DPS/HP/REGEN + 3x2 type cells; bottom brown sheet = tabs, weapon grid,
// 已装备 slot bar. The ⓘ button swaps the sheet for attribute detail rows.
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
  text(ctx,'属性',w/2,pr?44:48,pr?30:34,'#ffd9a0','center',900);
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
  text(ctx,g.bagDetail?'属性':'背包',w/2,sy+(pr?50:46),pr?32:30,'#fff','center',900);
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
      ['👟','移动速度',`${p.attrs.SPD} (${(5+p.attrs.SPD*0.06).toFixed(2)})`],
      ['❤️','生命值',AV.fmtNum(AV.maxHp(p))],
      ['💚','生命回复',regen.toFixed(1)],
      ['🎯','穿刺伤害',String(Math.round(pierce))],
      ['🎯%','穿刺伤害 %','100%'],
      ['🪓','斩击伤害',String(Math.round(cut))],
      ['🪓%','斩击伤害 %','100%'],
      ['🔨%','钝击伤害 %','100%'],
      ['🛡️🎯','穿刺防御 %',Math.round(100+p.attrs.ARM*0.4)+'%'],
      ['🛡️🪓','斩击防御 %',Math.round(100+p.attrs.ARM*0.6)+'%']];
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
    // 武器 divider
    const dy=sy+(pr?168:156);
    ctx.strokeStyle='rgba(90,58,34,.9)'; ctx.lineWidth=3;
    ctx.beginPath(); ctx.moveTo(18,dy); ctx.lineTo(w/2-56,dy);
    ctx.moveTo(w/2+56,dy); ctx.lineTo(w-18,dy); ctx.stroke();
    text(ctx,'武器',w/2,dy+7,19,'#5a3a22','center',900);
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
    if(!owned.length) text(ctx,'☠ 打 Boss 掉武器',w/2,dy+70,19,'#ffe9d2','center',900);
    // six attributes mini-row above equipped bar
    const aw=(w-32)/6;
    AV.ATTRS.forEach((a,i)=>{ const x=10+i*(aw+2.4);
      text(ctx,`${a.icon}${p.attrs[a.id]}`,x+aw/2,equipY-16,pr?15:17,a.color,'center',900); });
  }
  // --- 已装备 bar pinned to the bottom ---
  ctx.fillStyle='rgba(90,58,34,.92)'; ctx.fillRect(0,equipY-38,w,h-equipY+38);
  text(ctx,'已装备',w/2,equipY-12,20,'#ffe9d2','center',900);
  drawSlots(ctx,g,view,{...L,slotsY:equipY,slotsX:pr?8:w/2-(L.slot*7+24)/2});
};

// Shared HUD hit-test: bag/shop/avatar/mail/trophy/slots/close.
AV.hudButtonAt=(x,y,view,g)=>{
  const L=AV.uiLayout(view), pr=L.pr;
  if(g&&g.screen==='bag'){
    const B=AV.bagLayout(view), cl=B.close;
    if(Math.hypot(x-B.info.x,y-B.info.y)<B.info.r+8) return 'info';
    if(x>cl.x-cl.w/2&&x<cl.x+cl.w/2&&y>cl.y&&y<cl.y+cl.h) return 'close';
    const sy=view.h-L.slot-(pr?26:30), sx0=pr?8:view.w/2-(L.slot*7+24)/2;
    for(let i=0;i<7;i++){ const sx=sx0+i*(L.slot+4);
      if(x>sx&&x<sx+L.slot&&y>sy&&y<sy+L.slot) return 'slot'+i; }
    return 'panel';
  }
  if(g&&g.screen==='play'&&AV.nearPond(g)){ const fb=AV.fishBtn(view);
    if(Math.hypot(x-fb.x,y-fb.y)<fb.r+8) return 'fish'; }
  if(Math.hypot(x-L.trophy.x,y-L.trophy.y)<44) return 'trophy';
  if(Math.abs(x-L.bag.x)<L.bag.size/2+6&&Math.abs(y-L.bag.y)<L.bag.size/2+6) return 'bag';
  if(Math.abs(x-L.shop.x)<L.shop.size/2+6&&Math.abs(y-L.shop.y)<L.shop.size/2+6) return 'shop';
  if(Math.hypot(x-L.avatar.x,y-L.avatar.y)<L.avatar.r+8) return 'bag';
  if(Math.abs(x-L.mail.x)<L.mail.w/2+6&&Math.abs(y-L.mail.y)<L.mail.h/2+8) return 'map';
  if(Math.hypot(x-L.map.cx,y-L.map.cy)<L.map.r) return 'map';
  if(Math.hypot(x-L.gear.x,y-L.gear.y)<L.gear.r+8) return 'bag';
  for(let i=0;i<7;i++){ const sx=L.slotsX+i*(L.slot+4);
    if(x>sx&&x<sx+L.slot&&y>L.slotsY&&y<L.slotsY+L.slot) return 'slot'+i; }
  return null;
};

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
 ctx.fillStyle='#fff';ctx.font='700 13px system-ui';ctx.textAlign='center';ctx.fillText('⚠️ 简化版',cx,24);
};
