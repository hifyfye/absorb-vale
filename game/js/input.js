// ABSORB VALE — input.js
// Keyboard + mouse + touch. Desktop is the judged form (WASD/arrows, mouse
// aim, click or SPACE to swing); touch gets a virtual stick and big CHOP /
// CART buttons so the same build is playable on a phone.
'use strict';

AV.createInput = canvas => {
  const input = {
    keys: {}, mouseX: 0, mouseY: 0, mouseDown: false, rightPressed: false, touchHook: false,
    hookAimHeld: false, hookReleased: false, hookDrag: null, // HOOK按钮周围小圈拖动选方向
    pressed: {}, stick: null, touchChop: false, touchMount: false, wheelDelta: 0,
    consume(code) { const v = !!this.pressed[code]; this.pressed[code] = false; return v; },
    axis() {
      let x = (this.keys.KeyD || this.keys.ArrowRight ? 1 : 0) - (this.keys.KeyA || this.keys.ArrowLeft ? 1 : 0);
      let y = (this.keys.KeyS || this.keys.ArrowDown ? 1 : 0) - (this.keys.KeyW || this.keys.ArrowUp ? 1 : 0);
      if (this.stick) { x += this.stick.dx; y += this.stick.dy; }
      const m = Math.hypot(x, y);
      return m > 1 ? { x: x / m, y: y / m } : { x, y };
    },
  };
  addEventListener('keydown', e => {
    if (!input.keys[e.code]) input.pressed[e.code] = true;
    input.keys[e.code] = true;
    if (e.code === 'KeyF') input.hookAimHeld = true;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
  });
  addEventListener('keyup', e => {
    input.keys[e.code] = false;
    if (e.code === 'KeyF' && input.hookAimHeld) { input.hookAimHeld = false; input.hookReleased = true; }
  });
  canvas.addEventListener('mousemove', e => { input.mouseX = e.clientX; input.mouseY = e.clientY; });
  canvas.addEventListener('mousedown', e => {
    input.mouseX = e.clientX; input.mouseY = e.clientY;
    const hb = AV.hudButtonAt && AV.hudButtonAt(e.clientX, e.clientY,
      { w: canvas.clientWidth, h: canvas.clientHeight }, window.__game);
    if (hb && window.__game && window.__game.screen !== 'menu') {
      input.hudAction = hb; return;
    }
    if (e.button === 2) { input.rightPressed = true; input.hookAimHeld = true; }
    else input.mouseDown = true;
  });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('mouseup', e => {
    input.mouseDown = false;
    if (e.button === 2 && input.hookAimHeld && !input.keys.KeyF) {
      input.hookAimHeld = false; input.hookReleased = true;
    }
  });
  addEventListener('wheel', e => { input.wheelDelta = e.deltaY; }, { passive: true });

  // Touch: left half is a floating stick, right-side buttons are drawn by the
  // HUD and hit-tested here against the same layout constants.
  const touches = new Map();
  canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      const hb = AV.hudButtonAt && AV.hudButtonAt(t.clientX, t.clientY,
        { w: canvas.clientWidth, h: canvas.clientHeight }, window.__game);
      if (hb && window.__game && window.__game.screen !== 'menu') {
        input.hudAction = hb; touches.set(t.identifier, 'hud'); continue;
      }
      const btn = AV.touchButtonAt(t.clientX, t.clientY, canvas.clientWidth, canvas.clientHeight);
      if (btn === 'chop') { input.touchChop = true; touches.set(t.identifier, 'chop'); }
      else if (btn === 'mount') { input.pressed.KeyE = true; touches.set(t.identifier, 'mount'); }
      else if (btn === 'weapon') { input.pressed.Tab = true; touches.set(t.identifier, 'weapon'); }
      else if (btn === 'hook') {
        input.touchHook = true; input.hookAimHeld = true;
        const L=AV.uiLayout({w:canvas.clientWidth,h:canvas.clientHeight});
        const cx=L.hook.x, cy=L.hook.y;
        input.hookDrag={cx,cy,dx:0,dy:-1,mag:0.72};
        touches.set(t.identifier, 'hook');
      }
      else if (btn === 'start') { input.pressed.Enter = true; touches.set(t.identifier, 'start'); }
      else { touches.set(t.identifier, 'stick');
        const L=AV.uiLayout({w:canvas.clientWidth,h:canvas.clientHeight});
        const nearJoy = Math.hypot(t.clientX-L.joy.x, t.clientY-L.joy.y) < L.joy.r*1.7;
        input.stick = { ox: nearJoy?L.joy.x:t.clientX, oy: nearJoy?L.joy.y:t.clientY, dx: 0, dy: 0 };
        if (nearJoy) { let dx=(t.clientX-L.joy.x)/55, dy=(t.clientY-L.joy.y)/55;
          const m=Math.hypot(dx,dy); if(m>1){dx/=m;dy/=m;} input.stick.dx=dx; input.stick.dy=dy; } }
    }
  }, { passive: false });
  canvas.addEventListener('touchmove', e => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (touches.get(t.identifier) === 'hook' && input.hookDrag) {
        // 只在HOOK按钮周围一小圈内拖动：方向=指针方向，距离=抛距
        const pr=canvas.clientWidth<canvas.clientHeight, R=pr?64:84;
        let dx=t.clientX-input.hookDrag.cx, dy=t.clientY-input.hookDrag.cy;
        const m=Math.hypot(dx,dy);
        if(m>R){dx*=R/m;dy*=R/m;}
        if(m>6) input.hookDrag={...input.hookDrag,dx:dx/R,dy:dy/R,mag:Math.min(1,m/R)};
      }
      if (touches.get(t.identifier) === 'stick' && input.stick) {
        let dx = (t.clientX - input.stick.ox) / 55, dy = (t.clientY - input.stick.oy) / 55;
        const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; }
        input.stick.dx = dx; input.stick.dy = dy;
      }
    }
  }, { passive: false });
  const endTouch = e => {
    for (const t of e.changedTouches) {
      const role = touches.get(t.identifier);
      if (role === 'stick') input.stick = null;
      if (role === 'chop') input.touchChop = false;
      if (role === 'hook') {
        input.touchHook = false;
        if (input.hookAimHeld) { input.hookAimHeld = false; input.hookReleased = true; }
      }
      touches.delete(t.identifier);
    }
  };
  canvas.addEventListener('touchend', endTouch);
  canvas.addEventListener('touchcancel', endTouch);
  return input;
};

// Shared touch-button geometry (HUD draws exactly these circles).
AV.touchButtonAt = (x, y, w, h) => {
  const L = AV.uiLayout({ w, h });
  if (Math.hypot(x - L.chop.x, y - L.chop.y) < L.chop.r + 6) return 'chop';
  if (Math.hypot(x - L.cart.x, y - L.cart.y) < L.cart.r + 6) return 'mount';
  if (Math.hypot(x - L.hook.x, y - L.hook.y) < L.hook.r + 8) return 'hook';
  if (Math.abs(x - w / 2) < 190 && Math.abs(y - h * (h < 540 ? 0.8 : 0.72)) < 42) return 'start';
  return null;
};
