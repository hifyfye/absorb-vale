/* BUTCHER HERO STYLE ICON ENGINE (Plan B: saturated flat fills + thick dark-brown ink outline)
   - Exposes AV.drawBhIcon(ctx, key, cx, cy, size, opts)
   - Replaces legacy AV.drawIcon
   - Intercepts fillText/strokeText to render any stray emoji glyphs as colored vector icons (never OS emoji). */
(() => {
  if (typeof AV === 'undefined') return;
  const INK = '#2b1d14';

  // Build gear outline path once (8 teeth)
  const gearPts = [];
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2 - Math.PI / 2;
    const r = (i % 4 === 1 || i % 4 === 2) ? 10.2 : 7.6;
    gearPts.push((12 + Math.cos(a) * r).toFixed(2) + ' ' + (12 + Math.sin(a) * r).toFixed(2));
  }
  const gearPath = 'M' + gearPts.join(' L') + ' Z';
  const heartPath = 'M12 21.2 C7.2 17.2 2.4 12.8 2.4 7.9 C2.4 4.7 4.8 2.6 7.6 2.6 C9.5 2.6 11.1 3.5 12 5 C12.9 3.5 14.5 2.6 16.4 2.6 C19.2 2.6 21.6 4.7 21.6 7.9 C21.6 12.8 16.8 17.2 12 21.2 Z';
  const starPath = 'M12 2.1 L14.95 8.2 L21.6 9.05 L16.7 13.75 L17.95 20.45 L12 17.3 L6.05 20.45 L7.3 13.75 L2.4 9.05 L9.05 8.2 Z';
  const circ = (cx, cy, r) => {
    return `M${(cx-r).toFixed(2)} ${cy.toFixed(2)} a${r} ${r} 0 1 0 ${2*r} 0 a${r} ${r} 0 1 0 ${-2*r} 0 Z`;
  };

  // Each icon: list of ops { p: svgPathData, f: fill, rot?: deg around 12,12, lw?: lineWidth }
  const DEF = {
    axe: { rot: 0, ops: [
      { p: 'M3.4 18.4 L6.1 21.1 L17.6 9.6 L14.9 6.9 Z', f: '#a86a38' },
      { p: 'M11.2 7.2 L16.9 12.9 L15.0 14.8 L9.3 9.1 Z', f: '#7f8e9e' },
      { p: 'M13.6 2.6 C17.4 1.4 21.2 3.4 22.4 6.8 C20.6 11.2 18.2 14.0 14.2 15.2 L10.6 11.6 C11.4 8.2 12.2 4.6 13.6 2.6 Z', f: '#dfe7f0' },
      { p: 'M14.6 3.8 C18.0 2.9 20.5 4.3 21.4 6.7 C19.9 10.1 17.7 12.4 14.5 13.4 L12.1 11.0 C12.8 8.0 13.5 5.2 14.6 3.8 Z', f: '#f6faff' },
    ]},
    sword: { rot: -42, ops: [
      { p: 'M9.1 4.4 L12 1.5 L14.9 4.4 L14.9 14.4 L9.1 14.4 Z', f: '#c1cddb' },
      { p: 'M9.1 4.4 L12 1.5 L12 14.4 L9.1 14.4 Z', f: '#eef4fb' },
      { p: 'M10.4 15.2 L13.6 15.2 L13.6 20.3 L10.4 20.3 Z', f: '#8e5530' },
      { p: 'M5.7 13.4 Q12 12.0 18.3 13.4 L17.7 16.1 Q12 15.0 6.3 16.1 Z', f: '#ffca38' },
      { p: circ(12, 20.8, 2.0), f: '#ffca38' },
    ]},
    spear: { rot: -45, ops: [
      { p: 'M10.8 8.0 L13.2 8.0 L13.2 22.5 L10.8 22.5 Z', f: '#a86a38' },
      { p: 'M8.6 7.8 L15.4 7.8 L14.2 9.9 L9.8 9.9 Z', f: '#e84949' },
      { p: 'M12 1.2 L15.8 7.8 L12 8.8 L8.2 7.8 Z', f: '#e5edf6' },
    ]},
    hammer: { rot: -38, ops: [
      { p: 'M10.4 8.5 L13.6 8.5 L13.6 22.2 L10.4 22.2 Z', f: '#a86a38' },
      { p: 'M3.0 2.6 L21.0 2.6 Q21.8 2.6 21.8 3.4 L21.8 9.4 Q21.8 10.2 21.0 10.2 L3.0 10.2 Q2.2 10.2 2.2 9.4 L2.2 3.4 Q2.2 2.6 3.0 2.6 Z', f: '#cfd8e4' },
      { p: 'M2.2 3.4 L5.4 3.4 L5.4 10.2 L2.2 10.2 Z', f: '#8d9cac' },
      { p: 'M18.6 3.4 L21.8 3.4 L21.8 10.2 L18.6 10.2 Z', f: '#8d9cac' },
      { p: 'M6.0 4.0 L18.0 4.0 L18.0 5.4 L6.0 5.4 Z', f: '#f2f6fa' },
    ]},
    heart: { rot: 0, ops: [
      { p: heartPath, f: '#ff4357' },
      { p: 'M5.4 7.4 C5.4 5.6 6.6 4.7 8.0 4.7 C8.8 4.7 9.0 5.8 8.2 6.2 C7.4 6.6 7.0 7.3 6.7 8.2 C6.4 9.0 5.4 8.6 5.4 7.4 Z', f: 'rgba(255,255,255,0.7)', nw: true },
    ]},
    regen: { rot: 0, ops: [
      { p: heartPath, f: '#3fd35a' },
      { p: 'M10.7 8.2 L13.3 8.2 L13.3 10.7 L15.8 10.7 L15.8 13.3 L13.3 13.3 L13.3 15.8 L10.7 15.8 L10.7 13.3 L8.2 13.3 L8.2 10.7 L10.7 10.7 Z', f: '#ffffff' },
    ]},
    lock: { rot: 0, ops: [
      { p: 'M6.8 11.0 L6.8 7.0 C6.8 1.8 17.2 1.8 17.2 7.0 L17.2 11.0 L14.8 11.0 L14.8 7.0 C14.8 4.8 9.2 4.8 9.2 7.0 L9.2 11.0 Z', f: '#cfd8e4' },
      { p: 'M4.4 9.8 L19.6 9.8 Q20.8 9.8 20.8 11.0 L20.8 20.2 Q20.8 21.4 19.6 21.4 L4.4 21.4 Q3.2 21.4 3.2 20.2 L3.2 11.0 Q3.2 9.8 4.4 9.8 Z', f: '#ffc633' },
      { p: 'M12 12.6 a1.7 1.7 0 1 0 0.01 0 Z', f: INK },
      { p: 'M10.9 14.6 L13.1 14.6 L13.6 18.4 L10.4 18.4 Z', f: INK },
    ]},
    unlock: { rot: 0, ops: [
      { p: 'M6.8 11.0 L6.8 7.0 C6.8 2.0 15.8 1.6 16.8 5.8 L14.4 6.3 C13.8 4.6 9.2 4.8 9.2 7.0 L9.2 11.0 Z', f: '#cfd8e4' },
      { p: 'M4.4 9.8 L19.6 9.8 Q20.8 9.8 20.8 11.0 L20.8 20.2 Q20.8 21.4 19.6 21.4 L4.4 21.4 Q3.2 21.4 3.2 20.2 L3.2 11.0 Q3.2 9.8 4.4 9.8 Z', f: '#ffc633' },
      { p: 'M12 12.6 a1.7 1.7 0 1 0 0.01 0 Z', f: INK },
    ]},
    gear: { rot: 0, ops: [
      { p: gearPath, f: '#c3cfde' },
      { p: circ(12, 12, 3.3), f: '#5a6573' },
    ]},
    trophy: { rot: 0, ops: [
      { p: 'M5.8 5.2 C2.2 4.8 2.0 10.6 6.0 11.4 L5.6 9.4 C4.4 9.0 4.4 7.2 5.8 7.2 Z', f: '#f0b42e' },
      { p: 'M18.2 5.2 C21.8 4.8 22.0 10.6 18.0 11.4 L18.4 9.4 C19.6 9.0 19.6 7.2 18.2 7.2 Z', f: '#f0b42e' },
      { p: 'M5.2 3.4 L18.8 3.4 C18.8 10.0 16.3 13.4 12 13.4 C7.7 13.4 5.2 10.0 5.2 3.4 Z', f: '#ffca36' },
      { p: 'M6.9 4.8 L9.0 4.8 L9.0 10.8 L7.4 9.8 Z', f: '#ffe680' },
      { p: 'M10.4 13.0 L13.6 13.0 L14.5 17.2 L9.5 17.2 Z', f: '#d99b1c' },
      { p: 'M6.4 17.0 L17.6 17.0 L18.5 21.2 L5.5 21.2 Z', f: '#b87b2a' },
    ]},
    chest: { rot: 0, ops: [
      { p: 'M3 10.2 L21 10.2 L21 20.3 Q21 21.2 20 21.2 L4 21.2 Q3 21.2 3 20.3 Z', f: '#b46f38' },
      { p: 'M3 10.2 L3 6.4 Q3 3.2 6.4 3.2 L17.6 3.2 Q21 3.2 21 6.4 L21 10.2 Z', f: '#cf8545' },
      { p: 'M4.5 10.4 L19.5 10.4 L19.5 11.8 L4.5 11.8 Z', f: '#8f5325' },
      { p: 'M4.8 3.2 L7.2 3.2 L7.2 21.2 L4.8 21.2 Z', f: '#ffcf42' },
      { p: 'M16.8 3.2 L19.2 3.2 L19.2 21.2 L16.8 21.2 Z', f: '#ffcf42' },
      { p: 'M10.1 9.4 L13.9 9.4 L13.9 13.8 L10.1 13.8 Z', f: '#ffcf42' },
    ]},
    star: { rot: 0, ops: [{ p: starPath, f: '#ffd43b' }] },
    crown: { rot: 0, ops: [
      { p: 'M3.4 18.4 L2.2 6.4 L7.8 11.4 L12 4.2 L16.2 11.4 L21.8 6.4 L20.6 18.4 Z', f: '#ffd43b' },
      { p: 'M4 18.4 L20 18.4 L20 20.8 L4 20.8 Z', f: '#e0a328' },
      { p: circ(12, 14.6, 1.4), f: '#ff4d5e' },
    ]},
    shield: { rot: 0, ops: [
      { p: 'M12 2.6 L20.5 5.6 L19.8 13.8 C19.2 18 15.8 20.4 12 21.8 C8.2 20.4 4.8 18 4.2 13.8 L3.5 5.6 Z', f: '#6cb4ff' },
      { p: 'M12 2.6 L20.5 5.6 L19.8 13.8 C19.2 18 15.8 20.4 12 21.8 Z', f: '#4788d4' },
      { p: 'M12 5.2 L12 18.6 C9.4 17.4 7.2 15.6 6.7 12.8 L6.2 7.2 Z', f: '#a6d5ff' },
    ]},
    boot: { rot: 0, ops: [
      { p: 'M7 3 L13.6 3 L14.2 11.4 L20.6 15.4 Q21.6 16.2 21.6 18.4 L21.6 19.4 L4 19.4 L4 13.6 L7 11.8 Z', f: '#b97843' },
      { p: 'M3.4 19.2 L21.8 19.2 L21.8 21.2 L3.4 21.2 Z', f: '#5c3b22' },
    ]},
    magic: { rot: 0, ops: [
      { p: 'M12 2 L19.2 9 L15.6 21 L8.4 21 L4.8 9 Z', f: '#7cc0ff' },
      { p: 'M12 2 L12 21 L8.4 21 L4.8 9 Z', f: '#bfe3ff' },
      { p: 'M12 2 L19.2 9 L4.8 9 Z', f: '#d8f0ff' },
    ]},
    sun: { rot: 0, ops: [
      ...[0,1,2,3,4,5,6,7].map(i => { const a = i * Math.PI / 4, c = Math.cos(a), s = Math.sin(a); return { p: `M${12+c*6.8} ${12+s*6.8} L${12+c*10.2} ${12+s*10.2}`, stroke: '#ffbe2e', lw: 2.6 }; }),
      { p: circ(12, 12, 5.4), f: '#ffca36' },
    ]},
    moon: { rot: 0, ops: [
      { p: 'M19.6 14.8 C15.0 17.8 8.6 14.6 8.6 8.6 C8.6 5.8 9.8 3.6 11.8 2.3 C6.2 2.8 2.4 7.4 2.4 12.6 C2.4 18.1 7 22.3 12.7 22.3 C16.8 22.3 20.2 19.8 21.5 16.3 Z', f: '#ffe082' },
    ]},
    skull: { rot: 0, ops: [
      { p: 'M12 2.5 C6.8 2.5 3.5 6.2 3.5 10.8 C3.5 13.6 5 15.4 7 16.4 L7 21 L17 21 L17 16.4 C19 15.4 20.5 13.6 20.5 10.8 C20.5 6.2 17.2 2.5 12 2.5 Z', f: '#f2ede2' },
      { p: circ(8.5, 11.2, 2.1), f: INK },
      { p: circ(15.5, 11.2, 2.1), f: INK },
      { p: 'M12 13.6 L13.2 15.8 L10.8 15.8 Z', f: INK },
    ]},
    flame: { rot: 0, ops: [
      { p: 'M12 2 C13.5 6 19 8.5 19.5 14 C20 19 16.5 22 12 22 C7.2 22 4 18.8 4.4 14.2 C4.8 10.5 8 8.5 8.2 5.5 C10 6.5 10.8 8.2 11 9 C11.6 6.8 11.2 4.2 12 2 Z', f: '#ff7b29' },
      { p: 'M12 10.5 C13.8 12.5 15.5 14 15.5 16.6 C15.5 19 13.8 20.6 12 20.6 C10.2 20.6 8.5 19 8.5 16.6 C8.5 14.4 10.5 12.6 12 10.5 Z', f: '#ffd34d' },
    ]},
    bolt: { rot: 0, ops: [{ p: 'M13.6 2 L4.6 13.4 L11.2 13.4 L9.4 22 L19.6 9.8 L12.8 9.8 Z', f: '#ffd93b' }] },
    hourglass: { rot: 0, ops: [
      { p: 'M6 4 L18 4 L15 11.4 L18 19.6 L6 19.6 L9 11.4 Z', f: '#dff3ff' },
      { p: 'M8.2 18 L12 13.6 L15.8 18 Z', f: '#f5c242' },
      { p: 'M4.5 2.2 L19.5 2.2 L19.5 4.4 L4.5 4.4 Z', f: '#c9922e' },
      { p: 'M4.5 19.6 L19.5 19.6 L19.5 21.8 L4.5 21.8 Z', f: '#c9922e' },
    ]},
    pin: { rot: 0, ops: [
      { p: 'M12 2.4 C7.6 2.4 4.4 5.6 4.4 9.8 C4.4 14.8 12 21.8 12 21.8 C12 21.8 19.6 14.8 19.6 9.8 C19.6 5.6 16.4 2.4 12 2.4 Z', f: '#ff5252' },
      { p: circ(12, 9.6, 2.6), f: '#ffe9e9' },
    ]},
    refresh: { rot: 0, ops: [
      { p: 'M19.5 12 a7.5 7.5 0 1 1 -3.0 -6.0', stroke: '#46ff52', lw: 3.4 },
      { p: 'M14.2 2.6 L17.4 6.4 L12.6 7.6 Z', f: '#46ff52' },
    ]},
  };
  // extra composite icons
  DEF.swords = { custom: (ctx, draw) => {
    ctx.save(); ctx.translate(12, 12); ctx.scale(0.82, 0.82); ctx.translate(-12, -12);
    draw('sword'); ctx.restore();
  }};
  // alias table for legacy names and emoji glyphs
  const ALIAS = {
    cut: 'axe', axe: 'axe', pierce: 'spear', spear: 'spear', sword: 'sword', swords: 'sword',
    smash: 'hammer', hammer: 'hammer', mag: 'magic', magic: 'magic', regen: 'regen', heart: 'heart',
    hp: 'heart', lock: 'lock', lockUnlock: 'unlock', unlock: 'unlock', star: 'star', hook: 'axe',
    '🪓': 'axe', '⚔': 'sword', '⚔️': 'sword', '🗡': 'spear', '🗡️': 'spear', '🎯': 'spear',
    '🔨': 'hammer', '♥': 'heart', '❤': 'heart', '❤️': 'heart', '💚': 'regen', '💙': 'magic',
    '🔒': 'lock', '🔓': 'unlock', '⚙': 'gear', '⚙️': 'gear', '🏆': 'trophy', '🎒': 'chest', '🏪': 'chest',
    '⭐': 'star', '★': 'star', '✦': 'magic', '♛': 'crown', '👑': 'crown', '☠': 'skull', '☠️': 'skull',
    '💀': 'skull', '☀': 'sun', '☀️': 'sun', '☾': 'moon', '🌙': 'moon', '🛡': 'shield', '🛡️': 'shield',
    '⛨': 'shield', '👟': 'boot', '💎': 'magic', '⏳': 'hourglass', '⏱': 'hourglass', '⏱️': 'hourglass',
    '✿': 'regen', '☘': 'regen', '🌿': 'regen', '🔥': 'flame', '♨': 'flame', '♨️': 'flame', '⚡': 'bolt',
    '📍': 'pin', '🧭': 'pin', '↻': 'refresh', '✉': 'star', '✉️': 'star', '🔔': 'star', '⚓': 'hook',
    '🎣': 'hook', '🛒': 'chest', '🧬': 'star', '🍄': 'regen', '🪨': 'shield', '🌲': 'regen',
  };

  const p2dCache = new Map();
  const getP = d => { if (!p2dCache.has(d)) p2dCache.set(d, new Path2D(d)); return p2dCache.get(d); };

  function renderDef(ctx, key) {
    const def = DEF[key] || DEF.star;
    if (def.custom) { def.custom(ctx, renderDef); return; }
    ctx.save();
    if (def.rot) { ctx.translate(12, 12); ctx.rotate(def.rot * Math.PI / 180); ctx.translate(-12, -12); }
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const op of def.ops) {
      if (op.stroke) {
        ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = (op.lw || 2.4) + 2.6;
        ctx.beginPath();
        const m = op.p.match(/M([\d.]+) ([\d.]+) L([\d.]+) ([\d.]+)/);
        if (m) { ctx.moveTo(+m[1], +m[2]); ctx.lineTo(+m[3], +m[4]); }
        ctx.stroke(); ctx.strokeStyle = op.stroke; ctx.lineWidth = op.lw || 2.4; ctx.stroke(); ctx.restore();
        continue;
      }
      const p = getP(op.p);
      ctx.fillStyle = op.f || '#fff'; ctx.fill(p);
      if (!op.nw) { ctx.strokeStyle = INK; ctx.lineWidth = op.lw || 2.1; ctx.stroke(p); }
    }
    ctx.restore();
  }

  AV.drawBhIcon = (ctx, key, cx, cy, size, opts) => {
    opts = opts || {};
    key = ALIAS[key] || (DEF[key] ? key : 'star');
    ctx.save();
    if (opts.bg) {
      const r = size * 0.5;
      ctx.fillStyle = opts.bg;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
      ctx.strokeStyle = opts.bgStroke || INK; ctx.lineWidth = opts.bgLw || 2; ctx.stroke();
    }
    const pad = opts.bg ? 0.80 : 1;
    const s = size * pad;
    ctx.translate(cx - s / 2, cy - s / 2);
    ctx.scale(s / 24, s / 24);
    renderDef(ctx, key);
    ctx.restore();
  };

  AV.iconKeyForWeapon = wid => {
    const wd = AV.weaponDef ? AV.weaponDef(wid) : null;
    if (wd) return wd.type === 'cut' ? 'axe' : wd.type === 'pierce' ? 'sword' : wd.type === 'smash' ? 'hammer' : 'magic';
    return 'axe';
  };
  AV.drawIcon = (ctx, kind, cx, cy, size, opts) => AV.drawBhIcon(ctx, ALIAS[kind] || kind, cx, cy, size, opts);

  // Butcher Hero style thin HP bar with crisp white number filling the bar height
  AV.drawBhBar = (ctx, cx, cy, w, h, frac, kind, label, fontPx) => {
    ctx.save();
    ctx.translate(Math.round(cx - w / 2), Math.round(cy - h / 2));
    const r = h / 2;
    const rr = (x, y, ww, hh, rad) => { ctx.beginPath(); ctx.roundRect(x, y, Math.max(0.1, ww), hh, Math.min(rad, hh / 2, Math.max(0.1, ww) / 2)); };
    ctx.fillStyle = '#1c1410'; rr(-1.5, -1.5, w + 3, h + 3, r + 1.5); ctx.fill();
    ctx.fillStyle = kind === 'hero' ? '#3c241c' : '#2d1417'; rr(0, 0, w, h, r); ctx.fill();
    const f = Math.max(0, Math.min(1, frac));
    if (f > 0.01) {
      const fw = Math.max(h, w * f);
      const gr = ctx.createLinearGradient(0, 0, 0, h);
      if (kind === 'hero') { gr.addColorStop(0, '#b9ff8e'); gr.addColorStop(0.45, '#6be54a'); gr.addColorStop(1, '#2ea838'); }
      else if (kind === 'boss') { gr.addColorStop(0, '#ffd27a'); gr.addColorStop(0.45, '#ff8a3d'); gr.addColorStop(1, '#d1432b'); }
      else { gr.addColorStop(0, '#ff8a7a'); gr.addColorStop(0.45, '#f2483d'); gr.addColorStop(1, '#b92328'); }
      ctx.save(); rr(0, 0, fw, h, r); ctx.clip();
      ctx.fillStyle = gr; ctx.fillRect(0, 0, fw, h);
      ctx.restore();
    }
    if (label !== undefined && label !== null && label !== '') {
      const fs = fontPx || Math.round(h * 0.86);
      ctx.font = `900 ${fs}px system-ui, "Segoe UI", Arial, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.strokeStyle = '#1e120c'; ctx.lineWidth = Math.max(2, fs * 0.22);
      ctx.strokeText(String(label), w / 2, h / 2 + 0.5);
      ctx.fillStyle = '#ffffff'; ctx.fillText(String(label), w / 2, h / 2 + 0.5);
    }
    ctx.restore();
  };
  AV.hpBar = (ctx, cx, cy, w, h, frac, kind, label) =>
    AV.drawBhBar(ctx, cx, cy, w, h, frac, kind, label !== undefined ? label : undefined, Math.round(h * 0.86));
  AV.drawHpNum = (ctx, label, x, y, fs) => {
    ctx.save(); ctx.font = `900 ${Math.max(9, Math.round(fs))}px system-ui, Arial, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1e120c'; ctx.lineWidth = Math.max(2.4, fs * 0.24);
    ctx.strokeText(String(label), x, y);
    ctx.fillStyle = '#ffffff'; ctx.fillText(String(label), x, y);
    ctx.restore();
  };

  // Solid rounded button with 3D bottom lip (Butcher Hero / Plan B look)
  AV.bhBtn = (ctx, x, y, s, iconKey, opts) => {
    opts = opts || {};
    const r = s * 0.22, lip = Math.max(3, s * 0.085);
    ctx.save();
    ctx.beginPath(); ctx.roundRect(x - s / 2, y - s / 2 - lip * 0.5, s, s + lip, r);
    ctx.fillStyle = opts.dark ? '#261b14' : '#3a281d'; ctx.fill();
    ctx.beginPath(); ctx.roundRect(x - s / 2, y - s / 2, s, s - lip * 0.2, r);
    const gr = ctx.createLinearGradient(0, y - s / 2, 0, y + s / 2);
    if (opts.active) { gr.addColorStop(0, '#7cc95e'); gr.addColorStop(1, '#4c9b39'); }
    else if (opts.tint) { gr.addColorStop(0, opts.tint[0]); gr.addColorStop(1, opts.tint[1]); }
    else { gr.addColorStop(0, '#8b7a67'); gr.addColorStop(1, '#665646'); }
    ctx.fillStyle = gr; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = Math.max(2, s * 0.045); ctx.stroke();
    if (iconKey) AV.drawBhIcon(ctx, iconKey, x, y - lip * 0.35, s * (opts.iconScale || 0.68));
    ctx.restore();
  };

  // Global fillText/strokeText interception so any leftover emoji strings render as colored icons
  const off = document.createElement('canvas'); off.width = 64; off.height = 64;
  const offCtx = off.getContext('2d');
  const iconGlyphs = new Set(Object.keys(ALIAS));
  let ownDepth = 0;
  function tokenize(str) {
    const s = String(str);
    if (![...iconGlyphs].some(g => s.includes(g))) return null;
    const out = []; let buf = '';
    for (let i = 0; i < s.length; i++) {
      let ch = s[i];
      if (ch.charCodeAt(0) === 0xd83d || (ch.charCodeAt(0) >= 0xd800 && ch.charCodeAt(0) <= 0xdbff)) { ch += (s[i + 1] || ''); i++; }
      if (s[i + 1] === '\ufe0f') { ch += '\ufe0f'; i++; }
      if (iconGlyphs.has(ch)) { if (buf) { out.push({ t: 's', v: buf }); buf = ''; } out.push({ t: 'i', v: ch }); }
      else buf += ch;
    }
    if (buf) out.push({ t: 's', v: buf });
    return out;
  }
  function runWidth(ctx, toks, fs) {
    let w = 0;
    for (const tk of toks) {
      if (tk.t === 'i') w += fs * 1.08;
      else { offCtx.font = ctx.font; w += offCtx.measureText(tk.v).width; }
    }
    return w;
  }
  function drawRun(ctx, method, str, x, y, opts, measureOnly) {
    const toks = tokenize(str);
    if (!toks) return false;
    const fs = (Number((/(\d+(?:\.\d+)?)px/.exec(ctx.font) || [0, 16])[1]) || 16);
    const width = runWidth(ctx, toks, fs);
    let startX = x;
    const align = ctx.textAlign;
    if (align === 'center') startX -= width / 2;
    else if (align === 'right' || align === 'end') startX -= width;
    if (measureOnly) return width;
    ctx.save();
    ctx.textAlign = 'left';
    const curBaseline = ctx.textBaseline;
    ctx.textBaseline = 'middle';
    let cx = startX;
    for (const tk of toks) {
      if (tk.t === 'i') {
        AV.drawBhIcon(ctx, ALIAS[tk.v] || 'star', cx + fs * 0.5, y, fs * 1.06);
        cx += fs * 1.08;
      } else {
        offCtx.font = ctx.font;
        const w = offCtx.measureText(tk.v).width;
        const yy = curBaseline === 'alphabetic' ? y - fs * 0.34 : y;
        if (method === 'stroke') {
          const lw = opts && opts.lw !== undefined ? opts.lw : ctx.lineWidth;
          if (lw > 0) ctx.strokeText(tk.v, cx, yy);
        } else ctx.fillText(tk.v, cx, yy);
        cx += w;
      }
    }
    ctx.restore();
    return width;
  }
  if (!CanvasRenderingContext2D.prototype.__bhIconHook) {
    CanvasRenderingContext2D.prototype.__bhIconHook = true;
    const origFill = CanvasRenderingContext2D.prototype.fillText;
    const origStroke = CanvasRenderingContext2D.prototype.strokeText;
    const origMeasure = CanvasRenderingContext2D.prototype.measureText;
    CanvasRenderingContext2D.prototype.fillText = function (str, x, y, maxW) {
      if (ownDepth === 0 && typeof str === 'string' && str.length < 120) {
        ownDepth++;
        try { const ok = drawRun(this, 'fill', str, x, y, {}); if (ok) return; } finally { ownDepth--; }
      }
      return origFill.apply(this, arguments);
    };
    CanvasRenderingContext2D.prototype.strokeText = function (str, x, y, maxW) {
      if (ownDepth === 0 && typeof str === 'string' && str.length < 120) {
        ownDepth++;
        try { const ok = drawRun(this, 'stroke', str, x, y, { lw: this.lineWidth }); if (ok) return; } finally { ownDepth--; }
      }
      return origStroke.apply(this, arguments);
    };
    CanvasRenderingContext2D.prototype.measureText = function (str) {
      if (ownDepth === 0 && typeof str === 'string') {
        const toks = tokenize(str);
        if (toks) {
          const self = this;
          return { width: runWidth(self, toks, parseFloat(self.font) || 16) };
        }
      }
      return origMeasure.apply(this, arguments);
    };
  }
})();
