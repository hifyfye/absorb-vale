
// ABSORB VALE — audio.js
// Every sound is synthesised with WebAudio: chop thock, absorb chime pitched
// per attribute, quest fanfare, discovery bell, beast bite. No audio files.
'use strict';

AV.createAudio = () => {
  let ctx = null, muted = false;
  const ensure = () => {
    if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* silent */ } }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  };
  const tone = (freq, dur, type, vol, slideTo) => {
    if (muted || !ensure()) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol || 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur);
  };
  const ATTR_PITCH = { STR: 196, VIT: 262, SPD: 330, ARM: 165, MAG: 440, LUK: 523 };
  return {
    unlock: ensure,
    toggleMute() { muted = !muted; return muted; },
    swing() { tone(520, 0.09, 'triangle', 0.05, 180); },
    chop() { tone(140, 0.08, 'square', 0.08, 70); },
    absorb(attr) { const f = ATTR_PITCH[attr] || 330; tone(f, 0.22, 'sine', 0.14); tone(f * 1.5, 0.3, 'sine', 0.1); },
    crit() { tone(880, 0.18, 'triangle', 0.14, 1320); },
    bite() { tone(110, 0.14, 'sawtooth', 0.1, 60); },
    quest() { [392, 523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.28, 'triangle', 0.13), i * 95)); },
    discover() { tone(659, 0.5, 'sine', 0.13); tone(988, 0.6, 'sine', 0.09); },
    mount() { tone(247, 0.16, 'triangle', 0.1, 370); },
    hook() { tone(900, 0.16, 'square', 0.06, 1400); },
    devour() { tone(160, 0.28, 'sawtooth', 0.13, 60); tone(523, 0.3, 'sine', 0.11); },
    denied() { tone(196, 0.22, 'square', 0.11, 130); },
    gate() { [330, 440, 554, 659].forEach((f, i) => setTimeout(() => tone(f, 0.34, 'triangle', 0.13), i * 110)); },
    evolve() { [262, 392, 523, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'sine', 0.13), i * 120)); },
    victory() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'triangle', 0.14), i * 140)); },
  };
};

