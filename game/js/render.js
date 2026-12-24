// ABSORB VALE — render.js
// WebGL world layer (Three.js r160, vendored MIT under game/vendor/):
// OrthographicCamera god view, real shadow-mapped sun, fog, day/night
// lighting, procedural low-poly hero with articulated joints, 379 entity
// models, 12 landmark buildings, 1500 instanced decor pieces, terrain
// heightfield with biome vertex colours, roads, ponds, border mountains.
// The 2D canvas above it draws HUD + floating attribute chips (projected
// from the same camera), so chips stay crisp at any zoom.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/gltf-loader.min.js';
'use strict';
const AV = window.AV;
const S = 0.1; // game units -> three units
const W2 = (x, y) => [x * S, y * S];

AV.rr = (ctx, x, y, w, h, r) => {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
};
// Analytic inverse of the ortho god-view (mouse aim): yaw rotates the
// ground plane, pitch foreshortens screen-y by sin(pitch).
AV.screenToGround = (g, view, sx, sy2) => {
  const yaw = g.cam.yaw || 0, pitch = g.cam.pitch || 0.92;
  const rx = (sx - view.w / 2) / g.cam.zoom;
  const ry = (sy2 - view.h / 2) / (g.cam.zoom * Math.sin(pitch));
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  return { x: g.cam.x + rx * cy + ry * sy, y: g.cam.y - rx * sy + ry * cy };
};

// Deterministic rolling height (game units), flattened near roads/landmarks.
AV.groundH = (x, y) => {
  let h = Math.sin(x * 0.0016 + 1.7) * Math.cos(y * 0.0019) * 46
        + Math.sin(x * 0.0042) * Math.sin(y * 0.0037 + 2.1) * 20
        + Math.sin((x + y) * 0.0009) * 30;
  const rd = AV.roadDist(x, y);
  if (rd < 260) h *= Math.max(0.08, (rd - 60) / 200);
  for (const l of AV.LANDMARKS) {
    const d = Math.hypot(l.x - x, l.y - y);
    if (d < 340) h *= Math.max(0.05, (d - 120) / 220);
  }
  return h;
};
const H3 = (x, y) => AV.groundH(x, y) * S;

const matCache = new Map();
const MAT = (color, opts) => {
  const key = color + JSON.stringify(opts || {});
  if (!matCache.has(key))
    matCache.set(key, new THREE.MeshLambertMaterial(Object.assign({ color }, opts || {})));
  return matCache.get(key);
};
const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cone: new THREE.ConeGeometry(0.5, 1, 7),
  cone6: new THREE.ConeGeometry(0.5, 1, 6),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 7),
  sph: new THREE.SphereGeometry(0.5, 8, 6),
  ico: new THREE.IcosahedronGeometry(0.5, 0),
  dod: new THREE.DodecahedronGeometry(0.5, 0),
  oct: new THREE.OctahedronGeometry(0.5, 0),
};
function part(parent, geo, color, x, y, z, sx, sy, sz, opts) {
  const m = new THREE.Mesh(geo, MAT(color, opts));
  m.position.set(x, y, z); m.scale.set(sx, sy, sz);
  m.castShadow = sy >= 1.1; m.receiveShadow = false;
  parent.add(m); return m;
}
// limb: pivot group at joint, mesh hanging below
function limb(parent, x, y, z, len, thick, color) {
  const pivot = new THREE.Group(); pivot.position.set(x, y, z); parent.add(pivot);
  part(pivot, GEO.box, color, 0, -len / 2, 0, thick, len, thick);
  return pivot;
}

// Toon outline: an inverted black shell (BackSide, slightly enlarged
// clone) on the chunky parts of hero and beasts. Thin details (eyes,
// gems) are skipped so they do not blob. Clones sit in the same parent
// as the original, so limbs keep animating with their outline on.
const OUTLINE_MAT = new THREE.MeshBasicMaterial({ color: 0x16211a, side: THREE.BackSide });
function addOutline(root, grow) {
  const meshes = [];
  root.traverse(o => { if (o.isMesh && o.geometry !== undefined) meshes.push(o); });
  for (const m of meshes) {
    if (Math.max(m.scale.x, m.scale.z) < 0.75 || m.scale.y < 0.6) continue;
    if (m.material && m.material.transparent) continue;
    const shell = new THREE.Mesh(m.geometry, OUTLINE_MAT);
    shell.position.copy(m.position); shell.rotation.copy(m.rotation);
    shell.scale.copy(m.scale).multiplyScalar(grow || 1.07);
    shell.castShadow = false; shell.receiveShadow = false;
    m.parent.add(shell);
  }
}

// --- CC0 GLB models (Kenney + Quaternius, vendored base64 in
// game/vendor/models.min.js, zero network). Procedural models remain as
// fallback until templates parse; then entities/hero swap in place. ---
const modelTemplates = {}; let modelsReady = false, heroMixer = null, heroActions = {}, heroGLB = null;
const MODEL_FOR = { oak:'oak', deadtree:'tree', pine:'pine', stone:'rock', ore:'rock',
  crystal:'crystal', iceshard:'crystal', shroom:'mushroom',
  boar:'slime', wolf:'skeleton', frostwolf:'skeleton', marshbeast:'slime', imp:'bat' };
const MODEL_H = { hero:4.4, slime:3.6, bat:4.6, skeleton:5.2, dragon:3.4, tree:11, pine:12.5, oak:10, rock:4.6, mushroom:4.2, crystal:5.4, tent:5 };
function cloneModel(name, tint) {
  const t = modelTemplates[name]; if (!t) return null;
  const c = name === 'hero' ? t.scene : t.scene.clone(true);
  const box = new THREE.Box3().setFromObject(c);
  const h = Math.max(0.001, box.max.y - box.min.y);
  const sc = (MODEL_H[name] || 5) / h;
  c.scale.setScalar(sc);
  c.position.y = -box.min.y * sc;
  const wrap = new THREE.Group(); wrap.add(c);
  wrap.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true;
    if (tint && o.material && o.material.color) { o.material = o.material.clone(); o.material.color.lerp(new THREE.Color(tint), 0.65); if (o.material.emissive) o.material.emissive = new THREE.Color(tint).multiplyScalar(0.18); } } });
  return wrap;
}
function blobShadow(r, opacity) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 24),
    new THREE.MeshBasicMaterial({ color: 0x14200f, transparent: true, opacity: opacity || 0.34, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.16; m.renderOrder = 1;
  return m;
}
(function loadModels() {
  if (!window.AV_MODELS) return;
  const loader = new GLTFLoader();
  const names = Object.keys(window.AV_MODELS);
  let done = 0;
  for (const name of names) {
    const bin = atob(window.AV_MODELS[name]);
    const buf = new ArrayBuffer(bin.length); const u8 = new Uint8Array(buf);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    loader.parse(buf, '', gltf => {
      modelTemplates[name] = gltf;
      if (++done === names.length) { modelsReady = true; window.__modelsReady = true; swapModelsIn(); }
    }, err => { console.warn('model', name, err); if (++done === names.length) { modelsReady = true; swapModelsIn(); } });
  }
})();
function swapModelsIn() {
  // hero: hide procedural body, keep evolution spikes, add animated GLB
  if (hero && modelTemplates.hero && !heroGLB) {
    heroGLB = cloneModel('hero');
    if (heroGLB) {
      hero.children.forEach(c => { if (c !== heroParts.spikes) c.visible = false; });
      hero.add(heroGLB); hero.add(blobShadow(2.6, 0.36));
      heroMixer = new THREE.AnimationMixer(heroGLB);
      for (const clip of modelTemplates.hero.animations) heroActions[clip.name] = heroMixer.clipAction(clip);
      if (heroActions.idle) heroActions.idle.play();
      window.__heroGLB = true;
    }
  }
  // entities: rebuild mapped kinds with GLB models in place
  if (scene && entityMeshes.size) {
    for (const [id, old] of [...entityMeshes]) {
      const e = old.userData.entity; if (!e) continue;
      const name = e.boss && e.tier === 'lord' ? 'dragon' : MODEL_FOR[e.kind];
      if (!name || !modelTemplates[name]) continue;
      const m = buildEntity(e);
      m.position.copy(old.position); m.userData.dynamic = true; m.userData.entity = e;
      scene.remove(old); scene.add(m); entityMeshes.set(id, m);
    }
  }
}

let renderer, scene, camera, sun, hemi, built = null;
let atmoFog = null, atmoSun = null, atmoHemi = null; // lerped region air/light
let entityMeshes = new Map(), cartMeshes = [], hero, heroParts = {}, hookLine, hookMesh;
let questBeam, gateMeshes = [], cloudGroup, precip, precipPos, starMat, waterMats = [];
let flagMeshes = [], bladeMeshes = [];
let aimRing, aimReticle, aimArrow, aimLine;
let landmarkMeshes = [], decorMeshes = [], starPoints = null, drawWorldLast = 0, staticCull = [];
// --- adaptive quality: phones start medium-high, slow frames step down ---
const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const QUALITY = [
  { name: 'ultra-lite', dpr: 0.5, shadow: 0, clouds: false, decor: 0.16 },
  { name: 'low', dpr: 0.75, shadow: 0, clouds: false, decor: 0.45 },
  { name: 'medium', dpr: 1.25, shadow: 1024, clouds: true, decor: 0.85 },
  { name: 'high', dpr: 1.5, shadow: 2048, clouds: true, decor: 1 },
];
let qLevel = /[?&]lite=1/.test(location.search) ? 0 : (coarse || innerWidth < 900) ? 2 : 3; let buildGen=null,buildStep=0,webglFailed=/[?&]canvas=1/.test(location.search);
let qEma = 16, qFrames = 0, qCooldown = 0, frameNo = 0;
AV.quality = () => QUALITY[qLevel].name;
function applyQuality() {
  const q = QUALITY[qLevel];
  if (renderer) {
    renderer.shadowMap.enabled = q.shadow > 0;
    renderer.shadowMap.type = qLevel === 3 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.setPixelRatio(Math.min(q.dpr, window.devicePixelRatio || 1));
    renderer.setSize(innerWidth, innerHeight, false);
    if (scene) scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  }
  if (sun) { sun.castShadow = q.shadow > 0; if (q.shadow) { sun.shadow.mapSize.set(q.shadow, q.shadow); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } }
  if (cloudGroup) cloudGroup.visible = q.clouds;
  decorMeshes.forEach((m, i) => { m.visible = (i % 20) / 20 < q.decor; });
  window.__quality = q.name; window.__renderer = renderer; window.__scene = scene;
}

function buildHero() {
  const g = new THREE.Group();
  const skin = '#f2c49b', tunic = '#3f7d5a', pants = '#5a4632', hair = '#3a2a1e';
  const hips = new THREE.Group(); hips.position.y = 3.4; g.add(hips);
  part(hips, GEO.box, pants, 0, 0.2, 0, 1.7, 0.9, 1.0); // pelvis
  const torso = new THREE.Group(); torso.position.y = 0.6; hips.add(torso);
  part(torso, GEO.box, tunic, 0, 1.15, 0, 2.0, 2.3, 1.15);
  part(torso, GEO.box, '#8a5a33', 0, 0.25, 0, 2.05, 0.45, 1.2); // belt
  part(torso, GEO.box, '#ffd166', 0, 0.25, 0.62, 0.5, 0.4, 0.1); // buckle
  part(torso, GEO.sph, '#c8ccd4', -1.15, 2.15, 0, 1.0, 0.8, 1.0); // pauldrons
  part(torso, GEO.sph, '#c8ccd4', 1.15, 2.15, 0, 1.0, 0.8, 1.0);
  const cape = part(torso, GEO.box, '#b03a48', 0, 0.9, -0.75, 1.9, 3.0, 0.14);
  cape.rotation.x = 0.16;
  // head with face
  const head = new THREE.Group(); head.position.y = 3.05; torso.add(head);
  part(head, GEO.sph, skin, 0, 0.55, 0, 1.55, 1.65, 1.5);
  part(head, GEO.sph, hair, 0, 0.95, -0.16, 1.7, 1.25, 1.65); // hair cap
  part(head, GEO.box, '#d8434f', 0, 0.98, 0.62, 1.62, 0.34, 0.3); // headband
  part(head, GEO.sph, '#ffffff', -0.3, 0.55, 0.72, 0.34, 0.4, 0.18); // eyes
  part(head, GEO.sph, '#ffffff', 0.3, 0.55, 0.72, 0.34, 0.4, 0.18);
  part(head, GEO.sph, '#20242c', -0.3, 0.55, 0.84, 0.17, 0.22, 0.1);
  part(head, GEO.sph, '#20242c', 0.3, 0.55, 0.84, 0.17, 0.22, 0.1);
  part(head, GEO.sph, '#e8907a', -0.55, 0.28, 0.66, 0.34, 0.22, 0.12); // blush
  part(head, GEO.sph, '#e8907a', 0.55, 0.28, 0.66, 0.34, 0.22, 0.12);
  part(head, GEO.box, '#a85a4a', 0, 0.16, 0.74, 0.34, 0.1, 0.08); // mouth
  // arms: shoulder -> elbow -> hand(+axe on right)
  const mkArm = side => {
    const sh = limb(torso, side * 1.25, 2.05, 0, 1.5, 0.62, tunic);
    const el = limb(sh, 0, -1.5, 0, 1.35, 0.52, skin);
    return { sh, el };
  };
  const armL = mkArm(-1), armR = mkArm(1);
  const axe = new THREE.Group(); axe.position.set(0, -1.45, 0.15); armR.el.add(axe);
  part(axe, GEO.cyl, '#7a4a26', 0, 0.7, 0, 0.22, 2.6, 0.22);
  const blade = part(axe, GEO.box, '#cfd6de', 0.55, 1.75, 0, 1.25, 1.35, 0.16);
  blade.rotation.z = -0.25;
  part(axe, GEO.oct, '#e83e5a', 0.1, 1.75, 0.14, 0.4, 0.5, 0.2, { emissive: '#7a1020' });
  // legs: hip -> knee -> boot
  const mkLeg = side => {
    const hip = limb(hips, side * 0.48, -0.1, 0, 1.7, 0.68, pants);
    const knee = limb(hip, 0, -1.7, 0, 1.55, 0.56, pants);
    part(knee, GEO.box, '#4a3421', 0, -1.6, 0.22, 0.66, 0.42, 1.15); // boot
    part(knee, GEO.sph, '#c8ccd4', 0, -0.15, 0.3, 0.7, 0.6, 0.5); // knee guard
    return { hip, knee };
  };
  const legL = mkLeg(-1), legR = mkLeg(1);
  // evolution spikes (shown by form)
  const spikes = new THREE.Group(); torso.add(spikes);
  for (let i = 0; i < 5; i++) {
    const sp = part(spikes, GEO.cone, '#e8e2d4', (i - 2) * 0.42, 2.2 - Math.abs(i - 2) * 0.28, -0.72, 0.42, 1.5, 0.42);
    sp.rotation.x = -0.7;
  }
  spikes.visible = false;
  heroParts = { hips, torso, head, armL, armR, legL, legR, cape, spikes, axe, blade };
  addOutline(g, 1.06);
  return g;
}

function buildBeast(kind) {
  const g = new THREE.Group();
  const conf = {
    boar:  { body: '#8a5a44', belly: '#a9765c', ear: '#6e4634', snout: '#c98a7a' },
    wolf:  { body: '#6b7280', belly: '#9aa3b2', ear: '#4b515c', snout: '#565d68' },
    frostwolf: { body: '#cfe0ea', belly: '#ffffff', ear: '#9fc4d8', snout: '#a9c8da' },
    marshbeast: { body: '#4a7d5a', belly: '#6fae7e', ear: '#35603f', snout: '#3c6b4a' },
    imp:   { body: '#c6503c', belly: '#e88a5a', ear: '#8a3226', snout: '#a83e2e' },
  }[kind] || { body: '#888', belly: '#aaa', ear: '#666', snout: '#777' };
  const body = part(g, GEO.sph, conf.body, 0, 1.9, 0, 3.6, 2.5, 2.4);
  part(g, GEO.sph, conf.belly, 0, 1.55, 0.35, 3.0, 1.9, 2.0);
  const head = new THREE.Group(); head.position.set(1.95, 2.5, 0); g.add(head);
  part(head, GEO.sph, conf.body, 0, 0, 0, 1.9, 1.7, 1.7);
  part(head, GEO.box, conf.snout, 0.85, -0.28, 0, 0.95, 0.75, 0.95);
  part(head, GEO.sph, '#2a2a30', 1.32, -0.1, 0, 0.34, 0.3, 0.4); // nose
  part(head, GEO.sph, '#ffffff', 0.62, 0.38, 0.55, 0.36, 0.42, 0.2);
  part(head, GEO.sph, '#ffffff', 0.62, 0.38, -0.55, 0.36, 0.42, 0.2);
  part(head, GEO.sph, '#c22e2e', 0.78, 0.38, 0.6, 0.18, 0.24, 0.12, { emissive: '#5a0d0d' });
  part(head, GEO.sph, '#c22e2e', 0.78, 0.38, -0.6, 0.18, 0.24, 0.12, { emissive: '#5a0d0d' });
  const earL = part(head, GEO.cone, conf.ear, -0.3, 0.95, 0.5, 0.55, 1.0, 0.55);
  const earR = part(head, GEO.cone, conf.ear, -0.3, 0.95, -0.5, 0.55, 1.0, 0.55);
  if (kind === 'boar') { // tusks + mane
    part(head, GEO.cone, '#f2e8d4', 0.95, -0.55, 0.5, 0.22, 0.8, 0.22).rotation.z = -0.5;
    part(head, GEO.cone, '#f2e8d4', 0.95, -0.55, -0.5, 0.22, 0.8, 0.22).rotation.z = -0.5;
    for (let i = 0; i < 4; i++) part(g, GEO.cone, '#5a3a2a', 1.1 - i * 0.75, 3.35 - i * 0.12, 0, 0.5, 1.0, 0.35);
  }
  if (kind === 'imp') { // horns + wings
    part(head, GEO.cone, '#f2e3c6', -0.2, 1.0, 0.62, 0.34, 1.2, 0.34).rotation.x = 0.5;
    part(head, GEO.cone, '#f2e3c6', -0.2, 1.0, -0.62, 0.34, 1.2, 0.34).rotation.x = -0.5;
    const w1 = part(g, GEO.box, '#7a2e3a', -0.7, 3.1, 1.5, 1.9, 0.12, 1.7); w1.rotation.x = 0.55;
    const w2 = part(g, GEO.box, '#7a2e3a', -0.7, 3.1, -1.5, 1.9, 0.12, 1.7); w2.rotation.x = -0.55;
  }
  if (kind === 'marshbeast') for (let i = 0; i < 6; i++)
    part(g, GEO.sph, '#b6ff9e', -1.4 + i * 0.55, 3.0, (i % 2 ? 0.7 : -0.7), 0.4, 0.4, 0.4, { emissive: '#3f7d2a' });
  const legs = [];
  for (const [lx, lz] of [[1.15, 0.75], [1.15, -0.75], [-1.2, 0.75], [-1.2, -0.75]]) {
    const leg = limb(g, lx, 1.35, lz, 1.35, 0.55, conf.ear);
    legs.push(leg);
  }
  part(g, GEO.cyl, conf.ear, -1.95, 2.5, 0, 0.3, 1.5, 0.3).rotation.z = 0.8; // tail
  part(g, GEO.box, '#b03a48', -0.25, 3.05, 0, 1.9, 0.35, 2.15); // war blanket
  part(g, GEO.cyl, '#ffd166', 1.55, 2.45, 0, 0.55, 1.9, 1.9).rotation.x = Math.PI / 2; // collar
  g.userData = { legs, head, body };
  addOutline(g, 1.07);
  return g;
}

function buildEntity(e) {
  const g = new THREE.Group();
  const seed = e.seed || 0;
  const v = 0.9 + ((seed * 37) % 10) / 38;
  g.userData.entity = e;
  const glbName = e.boss && e.tier === 'lord' ? 'dragon' : MODEL_FOR[e.kind];
  if (glbName && modelTemplates[glbName]) {
    const tint = glbName === 'dragon' ? '#c9a0ff' : e.kind === 'boar' ? '#e0a06a' : e.kind === 'wolf' ? '#aeb8c4' : e.kind === 'marshbeast' ? '#7be495' : e.kind === 'imp' ? '#ff9a7a' : e.kind === 'ore' ? '#ffb37a' : e.kind === 'iceshard' ? '#bfe9ff' : e.kind === 'frostwolf' ? '#cfe8ff' : e.kind === 'deadtree' ? '#8a6a4a' : null;
    const model = cloneModel(glbName, tint);
    if (model) {
      if (e.beast) { model.rotation.y = Math.PI / 2; g.userData.beast = model; model.userData = { legs: [], head: model }; }
      g.add(model);
      g.add(blobShadow(e.boss ? 4.6 : e.beast ? 2.9 : 3.4, 0.34));
      if (e.boss) {
        const tier = AV.BOSS_TIERS[e.tier], rc = AV.REGION_COLORS[e.biome];
        part(g, GEO.cyl, '#ffd166', 0, MODEL_H[glbName] + 0.9, 0, 1.3, 0.6, 1.3, { emissive: '#7a5c08' });
        for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2;
          part(g, GEO.cone, '#ffe9b0', Math.cos(a) * 0.55, MODEL_H[glbName] + 1.55, Math.sin(a) * 0.55, 0.32, 0.9, 0.32, { emissive: '#7a5c08' }); }
        const aura = new THREE.Mesh(new THREE.RingGeometry(3.4, 3.9, 40),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(rc), transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false }));
        aura.rotation.x = -Math.PI / 2; aura.position.y = 0.24; g.add(aura); g.userData.aura = aura;
        const halo = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.38, 32),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(tier.color), transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
        halo.position.set(0, MODEL_H[glbName] + 2.3, 0); halo.rotation.x = Math.PI / 2.6;
        g.add(halo); g.userData.halo = halo;
      }
      if (e.beast) {
        const rarity = AV.RARITY[AV.rarityOf(e)];
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.78, 1.02, 28),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(rarity.color), transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false }));
        ring.position.set(0, MODEL_H[glbName] + (e.boss ? 2.6 : 1.2), 0);
        ring.rotation.x = Math.PI / 2.7; g.add(ring); g.userData.rarityRing = ring;
      }
      g.scale.setScalar(v);
      g.rotation.y = e.beast ? 0 : (seed % 6.28);
      return g;
    }
  }
  switch (e.kind) {
    case 'oak': case 'deadtree': {
      const dead = e.kind === 'deadtree';
      part(g, GEO.cyl, dead ? '#4a3428' : '#7a4a26', 0, 2.6, 0, 1.5, 5.2, 1.5);
      part(g, GEO.cyl, dead ? '#4a3428' : '#7a4a26', 1.1, 4.6, 0, 0.7, 2.6, 0.7).rotation.z = -0.8;
      if (!dead) {
        part(g, GEO.ico, '#3e7d3a', 0, 7.6, 0, 7.6, 6.4, 7.6);
        part(g, GEO.ico, '#4c9448', 1.9, 6.3, 1.2, 5.0, 4.2, 5.0);
        part(g, GEO.ico, '#356b32', -1.9, 6.5, -1.0, 4.8, 4.0, 4.8);
        for (let i = 0; i < 5; i++) part(g, GEO.sph, '#e8434f', Math.sin(seed + i * 2.4) * 3, 6.2 + (i % 3), Math.cos(seed + i * 2.4) * 3, 0.55, 0.55, 0.55);
      } else {
        part(g, GEO.cone, '#ff7a3c', 0, 6.4, 0, 2.2, 3.4, 2.2, { emissive: '#8a2e08' });
        part(g, GEO.cyl, '#3a281e', -1.2, 5.2, 0.4, 0.6, 3.0, 0.6).rotation.z = 0.9;
      }
      break; }
    case 'pine': {
      const snowy = AV.biomeAt(e.x, e.y).id === 'frost';
      part(g, GEO.cyl, '#6b4023', 0, 1.8, 0, 1.1, 3.6, 1.1);
      const c1 = snowy ? '#4a7d6b' : '#2c5a38', c2 = snowy ? '#eaf6fb' : '#356b42';
      part(g, GEO.cone, c1, 0, 5.2, 0, 6.4, 5.6, 6.4);
      part(g, GEO.cone, c1, 0, 8.0, 0, 4.8, 4.8, 4.8);
      part(g, GEO.cone, c2, 0, 10.6, 0, 3.0, 3.8, 3.0);
      break; }
    case 'herb':
      for (let i = 0; i < 5; i++) part(g, GEO.cone, '#4cbb6a', Math.sin(i * 2.5) * 0.9, 1.1, Math.cos(i * 2.5) * 0.9, 1.1, 2.4, 1.1);
      part(g, GEO.sph, '#ff5d8f', 0, 2.3, 0, 1.1, 1.1, 1.1, { emissive: '#6e1430' });
      break;
    case 'cactus':
      part(g, GEO.cyl, '#3f9d63', 0, 2.8, 0, 1.7, 5.6, 1.7);
      part(g, GEO.cyl, '#3f9d63', 1.5, 3.6, 0, 0.9, 2.2, 0.9);
      part(g, GEO.cyl, '#357f50', -1.5, 3.0, 0, 0.9, 1.8, 0.9);
      part(g, GEO.sph, '#ffd166', 0, 5.9, 0, 0.9, 0.9, 0.9);
      break;
    case 'stone':
      part(g, GEO.dod, '#8d97a3', 0, 2.4, 0, 4.6, 5.2, 4.2);
      part(g, GEO.dod, '#a7b1bc', 1.6, 1.0, 1.2, 2.2, 2.0, 2.0);
      part(g, GEO.box, '#6e7885', 0, 4.6, 0, 2.6, 0.5, 2.2);
      break;
    case 'ore':
      part(g, GEO.dod, '#5a4638', 0, 2.0, 0, 5.0, 4.2, 4.6);
      for (let i = 0; i < 4; i++) part(g, GEO.oct, '#ff9a3c', Math.sin(seed + i * 1.9) * 1.8, 3.4 + (i % 2), Math.cos(seed + i * 1.9) * 1.8, 1.1, 1.7, 1.1, { emissive: '#8a3c08' });
      break;
    case 'iceshard':
      part(g, GEO.cone, '#aee6ff', 0, 3.4, 0, 3.2, 7.2, 3.2, { emissive: '#2a5a7a', transparent: true, opacity: 0.92 });
      part(g, GEO.cone, '#d6f2ff', 1.7, 2.0, 0.8, 1.9, 4.4, 1.9, { transparent: true, opacity: 0.9 });
      part(g, GEO.cone, '#8fd4f2', -1.6, 1.6, -0.7, 1.6, 3.6, 1.6, { transparent: true, opacity: 0.9 });
      break;
    case 'crystal':
      part(g, GEO.oct, '#c792ff', 0, 3.2, 0, 2.6, 6.8, 2.6, { emissive: '#4a1e7a' });
      part(g, GEO.oct, '#e0b8ff', 1.8, 1.9, 0.9, 1.6, 4.0, 1.6, { emissive: '#4a1e7a' });
      part(g, GEO.oct, '#a86ae8', -1.7, 1.5, -0.8, 1.4, 3.2, 1.4, { emissive: '#38145e' });
      part(g, GEO.dod, '#6b5a7d', 0, 0.6, 0, 4.2, 1.4, 4.2);
      break;
    case 'shroom':
      part(g, GEO.cyl, '#f2e3c6', 0, 1.2, 0, 1.3, 2.4, 1.3);
      part(g, GEO.sph, '#7a4ae8', 0, 2.9, 0, 3.6, 2.0, 3.6, { emissive: '#2e1460' });
      for (let i = 0; i < 4; i++) part(g, GEO.sph, '#b6ff9e', Math.sin(i * 1.7 + seed) * 1.4, 3.5, Math.cos(i * 1.7 + seed) * 1.4, 0.5, 0.35, 0.5, { emissive: '#3f7d2a' });
      break;
    case 'clover':
      for (let i = 0; i < 4; i++) part(g, GEO.sph, '#ffd83c', Math.sin(i * 1.57) * 0.85, 1.5, Math.cos(i * 1.57) * 0.85, 1.5, 0.7, 1.5, { emissive: '#7a5c08' });
      part(g, GEO.cyl, '#4cbb6a', 0, 0.6, 0, 0.35, 1.4, 0.35);
      break;
    default:
      if (e.beast) { const b = buildBeast(e.kind); g.add(b); g.userData.beast = b; }
      if (e.boss) {
        const tier = AV.BOSS_TIERS[e.tier];
        const rc = AV.REGION_COLORS[e.biome];
        // crown + shoulder spikes + glowing aura ring: a ruler, not a mob
        part(g, GEO.cyl, '#ffd166', 1.95, 3.85, 0, 1.15, 0.55, 1.15, { emissive: '#7a5c08' });
        for (let i = 0; i < 5; i++) {
          const a = i / 5 * Math.PI * 2;
          part(g, GEO.cone, '#ffe9b0', 1.95 + Math.cos(a) * 0.5, 4.45, Math.sin(a) * 0.5, 0.3, 0.85, 0.3, { emissive: '#7a5c08' });
        }
        part(g, GEO.oct, rc, 1.95, 4.1, 0, 0.55, 0.8, 0.55, { emissive: rc });
        for (const sz of [-1.25, 1.25]) {
          part(g, GEO.cone, '#e8e2d4', 0.7, 3.6, sz, 0.55, 1.9, 0.55).rotation.x = sz > 0 ? 0.5 : -0.5;
          part(g, GEO.sph, '#c8ccd4', 0.7, 2.9, sz, 1.05, 0.85, 1.05); // pauldrons
        }
        for (let i = 0; i < 6; i++)
          part(g, GEO.cone, '#e8e2d4', 0.9 - i * 0.5, 3.55 - Math.abs(i - 2.5) * 0.14, 0, 0.42, 1.25, 0.42);
        const aura = new THREE.Mesh(new THREE.RingGeometry(3.1, 3.55, 40),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(rc), transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false }));
        aura.rotation.x = -Math.PI / 2; aura.position.y = 0.22;
        g.add(aura); g.userData.aura = aura;
        const halo = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.38, 32),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(tier.color), transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
        halo.position.set(1.95, 5.15, 0); halo.rotation.x = Math.PI / 2.6;
        g.add(halo); g.userData.halo = halo;
      }
  }
  if (e.beast) {
    // Rarity ring overhead: white/blue/purple/gold by region rung or tier.
    const rarity = AV.RARITY[AV.rarityOf(e)];
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.78, 1.02, 28),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(rarity.color),
        transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false }));
    ring.position.set(e.boss || e.nightWarden ? 1.95 : 1.6, e.boss ? 6.1 : 5.0, 0);
    ring.rotation.x = Math.PI / 2.7;
    g.add(ring); g.userData.rarityRing = ring;
  }
  g.scale.setScalar(v);
  g.rotation.y = (seed % 6.28);
  return g;
}

function buildLandmark(l) {
  const g = new THREE.Group();
  const wall = '#e8dcc2', roof = '#b0503c', wood = '#7a4a26', stone = '#9aa3ad';
  const win = (x, y, z, ry) => {
    const w = part(g, GEO.box, '#ffd98a', x, y, z, 0.9, 1.2, 0.14, { emissive: '#a86e14' });
    w.rotation.y = ry || 0; w.castShadow = false;
  };
  const house = (x, z, s, roofC) => {
    part(g, GEO.box, wall, x, 2.2 * s, z, 6 * s, 4.4 * s, 5 * s);
    const r = part(g, GEO.cone6, roofC || roof, x, 6.2 * s, z, 8.6 * s, 3.8 * s, 7.2 * s);
    r.rotation.y = Math.PI / 6;
    part(g, GEO.box, wood, x, 1.5 * s, z + 2.56 * s, 1.4 * s, 3 * s, 0.18);
    win(x - 1.8 * s, 2.8 * s, z + 2.56 * s); win(x + 1.8 * s, 2.8 * s, z + 2.56 * s);
    part(g, GEO.box, stone, x + 1.9 * s, 6.6 * s, z - 1 * s, 0.9 * s, 2.4 * s, 0.9 * s); // chimney
    part(g, GEO.box, '#7a4a26', x, 4.55 * s, z, 6.3 * s, 0.4 * s, 5.3 * s); // eave trim
    const awn = part(g, GEO.box, roofC || roof, x, 3.35 * s, z + 3.15 * s, 3.4 * s, 0.16 * s, 1.7 * s);
    awn.rotation.x = 0.42; // door awning
    part(g, GEO.box, '#8a5a33', x - 1.8 * s, 1.95 * s, z + 2.75 * s, 1.5 * s, 0.5 * s, 0.55 * s); // flower boxes
    part(g, GEO.box, '#8a5a33', x + 1.8 * s, 1.95 * s, z + 2.75 * s, 1.5 * s, 0.5 * s, 0.55 * s);
    for (let i = 0; i < 4; i++) {
      part(g, GEO.sph, i % 2 ? '#ff8fb5' : '#ffd166', x - 2.3 * s + i * 0.34 * s, 2.35 * s, z + 2.8 * s, 0.34 * s, 0.34 * s, 0.34 * s);
      part(g, GEO.sph, i % 2 ? '#ffd166' : '#ff8fb5', x + 1.3 * s + i * 0.34 * s, 2.35 * s, z + 2.8 * s, 0.34 * s, 0.34 * s, 0.34 * s);
    }
    part(g, GEO.cyl, '#a8763e', x + 3.6 * s, 0.85 * s, z + 2.2 * s, 1.15 * s, 1.7 * s, 1.15 * s); // barrel
    part(g, GEO.box, '#b98a52', x - 3.7 * s, 0.7 * s, z + 2.3 * s, 1.5 * s, 1.4 * s, 1.5 * s); // crate
  };
  const flag = (x, y, z, color) => {
    part(g, GEO.cyl, wood, x, y, z, 0.16, 4.6, 0.16);
    const f = part(g, GEO.box, color, x + 1.05, y + 1.9, z, 2.1, 1.05, 0.08);
    f.castShadow = false; flagMeshes.push(f);
  };
  switch (l.kind) {
    case 'village': house(-7, -3, 1.15); house(6, -5, 0.95, '#3f7d8a'); house(0, 6, 1.0, '#7d5aa8');
      part(g, GEO.cyl, stone, 0, 1.0, -1, 3.2, 2.0, 3.2); // well
      part(g, GEO.cone, roof, 0, 3.6, -1, 4.4, 2.0, 4.4); flag(0, 5.4, -1, '#ffd166'); break;
    case 'tower':
      part(g, GEO.cyl, '#d8cdb2', 0, 11, 0, 7.5, 22, 7.5);
      part(g, GEO.cyl, stone, 0, 22.6, 0, 9.2, 1.6, 9.2);
      part(g, GEO.cone, '#3f6d9d', 0, 28.5, 0, 9.6, 10.5, 9.6);
      part(g, GEO.oct, '#ffd166', 0, 35.2, 0, 1.7, 2.6, 1.7, { emissive: '#a86e14' });
      for (let i = 0; i < 4; i++) win(Math.sin(i * 1.57) * 3.8, 8 + i * 4.2, Math.cos(i * 1.57) * 3.8, i * 1.57);
      part(g, GEO.box, wood, 0, 2.4, 3.85, 2.0, 4.8, 0.25); flag(4.6, 24, 0, '#ffd166'); break;
    case 'lodge': house(0, 0, 1.5, '#4a6b3a'); house(-11, 5, 0.8, '#6b4a2e');
      for (let i = 0; i < 3; i++) part(g, GEO.cyl, wood, 8 + i * 1.4, 0.8, 6, 1.1, 3.4, 1.1).rotation.z = Math.PI / 2;
      flag(7, 7, -4, '#7be495'); break;
    case 'barrow':
      part(g, GEO.sph, '#7d9a5a', 0, 0.4, 0, 17, 6.5, 15);
      part(g, GEO.box, stone, 0, 2.6, 7.2, 4.4, 5.2, 0.7);
      part(g, GEO.box, '#3a3f47', 0, 2.2, 7.6, 2.6, 4.0, 0.3);
      for (let i = 0; i < 5; i++) part(g, GEO.box, stone, Math.sin(i * 1.26) * 9.5, 2.2, Math.cos(i * 1.26) * 8.5, 1.3, 4.6, 0.8);
      break;
    case 'crystal':
      for (let i = 0; i < 7; i++) {
        const a = i / 7 * Math.PI * 2;
        part(g, GEO.oct, i % 2 ? '#c792ff' : '#e0b8ff', Math.cos(a) * 5.5, 4.5, Math.sin(a) * 5.5, 2.6, 9.5, 2.6, { emissive: '#4a1e7a' }).rotation.z = Math.cos(a) * 0.24;
      }
      part(g, GEO.oct, '#f0d8ff', 0, 7.5, 0, 3.6, 15, 3.6, { emissive: '#5e2a96' });
      break;
    case 'shrine':
      part(g, GEO.box, '#eaf6fb', 0, 0.7, 0, 13, 1.4, 11);
      for (const [px, pz] of [[-5, -4], [5, -4], [-5, 4], [5, 4]])
        part(g, GEO.cyl, '#cfe6f2', px, 4.6, pz, 1.3, 6.6, 1.3);
      part(g, GEO.cone6, '#5a9dc9', 0, 10.6, 0, 15, 5.6, 13).rotation.y = Math.PI / 6;
      part(g, GEO.oct, '#aee6ff', 0, 4.6, 0, 2.4, 4.4, 2.4, { emissive: '#2a6a96' });
      flag(-7.5, 6, 5.5, '#aee6ff'); flag(7.5, 6, 5.5, '#aee6ff'); break;
    case 'windmill':
      part(g, GEO.cyl, '#e8dcc2', 0, 8, 0, 7.6, 16, 7.6);
      part(g, GEO.cone, '#b0503c', 0, 18.6, 0, 8.8, 5.6, 8.8);
      const blades = new THREE.Group(); blades.position.set(0, 14.5, 4.6); g.add(blades);
      for (let i = 0; i < 4; i++) {
        const b = part(blades, GEO.box, '#f2e3c6', 0, 4.6, 0, 1.7, 9.2, 0.16);
        const holder = new THREE.Group(); holder.rotation.z = i * Math.PI / 2;
        blades.remove(b); holder.add(b); blades.add(holder);
      }
      bladeMeshes.push(blades);
      win(0, 6, 3.9); part(g, GEO.box, wood, 0, 2.2, 3.9, 1.9, 4.4, 0.25); break;
    case 'stones':
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * Math.PI * 2;
        const st = part(g, GEO.box, '#aeb9c2', Math.cos(a) * 10, 4.4, Math.sin(a) * 10, 2.4, 8.8, 1.5);
        st.rotation.y = -a; st.rotation.z = (i % 3 - 1) * 0.05;
      }
      part(g, GEO.box, stone, 0, 1.0, 0, 5.5, 2.0, 3.6); break;
    case 'arch':
      part(g, GEO.box, '#c98a5a', -7.5, 8, 0, 3.6, 16, 4.4);
      part(g, GEO.box, '#c98a5a', 7.5, 8, 0, 3.6, 16, 4.4);
      part(g, GEO.box, '#dda06a', 0, 17.6, 0, 19.5, 3.6, 4.8);
      part(g, GEO.box, '#b4713f', 0, 20.2, 0, 15, 1.8, 5.4);
      flag(0, 22.5, 0, '#ffb37a'); break;
    case 'forge':
      part(g, GEO.box, '#6e5a4e', 0, 4.5, 0, 13, 9, 10);
      part(g, GEO.box, '#54443a', -4, 11, -2, 3.4, 13, 3.4); // chimney stack
      part(g, GEO.box, '#ff7a3c', 0, 3.2, 5.15, 5.6, 4.6, 0.3, { emissive: '#a83c08' }); // furnace mouth
      part(g, GEO.cone, '#8a4a3a', 3.5, 11.6, 1.5, 9.5, 5.4, 9.5);
      for (let i = 0; i < 3; i++) part(g, GEO.dod, '#3a3f47', -8 + i * 2.6, 1.1, 6.5, 2.2, 2.0, 2.2);
      break;
    case 'dock':
      part(g, GEO.box, wood, 0, 1.1, 0, 15, 0.7, 5.5);
      for (const px of [-6.5, -2.2, 2.2, 6.5]) part(g, GEO.cyl, '#5a3a22', px, 0.4, 2.4, 0.8, 3.2, 0.8);
      house(-9, -6, 0.85, '#3f7d8a');
      const boat = new THREE.Group(); boat.position.set(4.5, 0.5, 7.5); boat.rotation.y = 0.5; g.add(boat);
      part(boat, GEO.box, '#8a5a33', 0, 0.8, 0, 6.5, 1.6, 2.6);
      part(boat, GEO.cyl, wood, 0, 3.6, 0, 0.28, 5.6, 0.28);
      part(boat, GEO.box, '#f2e3c6', 1.15, 4.0, 0, 2.3, 3.8, 0.12);
      flag(-7, 5.5, 2.4, '#ffe29a'); flag(7, 5.5, 2.4, '#ffe29a'); break;
    case 'chapel':
      part(g, GEO.box, '#d8e2da', 0, 4.2, 0, 9.5, 8.4, 12);
      part(g, GEO.cone6, '#4a7d74', 0, 11.4, 0, 12.4, 6.4, 15).rotation.y = Math.PI / 6;
      part(g, GEO.box, '#c9d6ce', 0, 9.5, 6.2, 4.2, 19, 4.2); // bell tower
      part(g, GEO.cone, '#3a6b62', 0, 21.5, 6.2, 6.0, 5.4, 6.0);
      part(g, GEO.sph, '#ffd166', 0, 16.8, 8.45, 1.7, 2.0, 0.5, { emissive: '#a86e14' }); // bell
      win(-2.8, 5, 6.1); win(2.8, 5, 6.1);
      part(g, GEO.box, wood, 0, 2.6, 6.15, 2.2, 5.2, 0.25); break;
    default: house(0, 0, 1.1);
  }
  const [lx, ly] = W2(l.x, l.y);
  g.position.set(lx, H3(l.x, l.y), ly);
  return g;
}

function* buildScene(g) {
  scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xa8c8e0, 400, 980);
  hemi = new THREE.HemisphereLight(0xcfe6ff, 0x5a7d4a, 0.85); scene.add(hemi);
  sun = new THREE.DirectionalLight(0xfff2d8, 1.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(QUALITY[qLevel].shadow || 1024, QUALITY[qLevel].shadow || 1024); sun.castShadow = QUALITY[qLevel].shadow > 0;
  sun.shadow.camera.left = -95; sun.shadow.camera.right = 95;
  sun.shadow.camera.top = 95; sun.shadow.camera.bottom = -95;
  sun.shadow.camera.near = 10; sun.shadow.camera.far = 520;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6; sun.shadow.radius = 2;
  scene.add(sun); scene.add(sun.target);

  // terrain heightfield with biome vertex colours
  const segX = qLevel===0?52:130, segY = qLevel===0?38:95;
  const tg = new THREE.PlaneGeometry(AV.WORLD.w * S, AV.WORLD.h * S, segX, segY);
  tg.rotateX(-Math.PI / 2);
  const pos = tg.attributes.position, colors = new Float32Array(pos.count * 3);
  const cTmp = new THREE.Color(), cTmp2 = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i) / S + AV.WORLD.w / 2, wy = pos.getZ(i) / S + AV.WORLD.h / 2;
    pos.setY(i, H3(wx, wy));
    const b = AV.biomeAt(wx, wy);
    const n = 0.5 + 0.5 * Math.sin(wx * 0.021 + Math.sin(wy * 0.017) * 3.1);
    cTmp.set(b.ground); cTmp2.set(b.ground2); cTmp.lerp(cTmp2, n * 0.75);
    if (AV.roadDist(wx, wy) < 58) cTmp.lerp(new THREE.Color('#c9a86a'), 0.55);
    colors[i * 3] = cTmp.r; colors[i * 3 + 1] = cTmp.g; colors[i * 3 + 2] = cTmp.b;
  }
  tg.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  tg.computeVertexNormals();
  const groundTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const c = cv.getContext('2d'); c.fillStyle = '#ffffff'; c.fillRect(0, 0, 128, 128);
    const rr3 = AV.makeRng(777); for (let i = 0; i < 1400; i++) {
      c.fillStyle = rr3() > 0.5 ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.12)';
      c.fillRect(rr3() * 128, rr3() * 128, 2, 3); }
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(90, 66); return t; })();
  tg.setAttribute('uv', tg.attributes.uv);
  const terrain = new THREE.Mesh(tg, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, map: groundTex }));
  terrain.position.set(AV.WORLD.w * S / 2, 0, AV.WORLD.h * S / 2);
  terrain.receiveShadow = true;
  scene.add(terrain);

  yield;
  // roads as textured ribbons: procedural cobble/dirt canvas texture with
  // stone edges and wheel ruts, tiled along each segment (not flat colour)
  const roadTex = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const c = cv.getContext('2d');
    c.fillStyle = '#c9a86a'; c.fillRect(0, 0, 256, 256);
    const rr2 = AV.makeRng(4242);
    for (let i = 0; i < 900; i++) { // dirt speckle
      c.fillStyle = ['#b8945a','#dbbc7e','#a8834e','#e6cc96'][(rr2() * 4) | 0];
      c.beginPath(); c.ellipse(rr2() * 256, rr2() * 256, 2 + rr2() * 7, 1.5 + rr2() * 4, rr2() * 3, 0, 7); c.fill();
    }
    for (let i = 0; i < 130; i++) { // cobbles
      const x = 18 + rr2() * 220, y = rr2() * 256, r = 4 + rr2() * 8;
      c.fillStyle = ['#b8a888','#cabd9c','#a39478'][(rr2() * 3) | 0];
      c.beginPath(); c.ellipse(x, y, r, r * 0.72, rr2() * 3, 0, 7); c.fill();
      c.strokeStyle = 'rgba(90,70,40,.45)'; c.lineWidth = 1.4; c.stroke();
      c.fillStyle = 'rgba(255,255,255,.20)';
      c.beginPath(); c.ellipse(x - r * 0.3, y - r * 0.3, r * 0.4, r * 0.25, 0, 0, 7); c.fill();
    }
    c.fillStyle = 'rgba(120,90,50,.35)'; // wheel ruts
    c.fillRect(62, 0, 16, 256); c.fillRect(178, 0, 16, 256);
    c.fillStyle = '#8d7a56'; c.fillRect(0, 0, 12, 256); c.fillRect(244, 0, 12, 256); // stone edges
    c.fillStyle = '#6e5c3e';
    for (let y = 0; y < 256; y += 22) { c.fillRect(0, y, 12, 3); c.fillRect(244, y + 11, 12, 3); }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  })();
  const roadMat = new THREE.MeshLambertMaterial({ map: roadTex });
  for (const road of AV.ROADS) {
    for (let i = 0; i + 1 < road.length; i++) {
      const [ax, ay] = road[i], [bx, by] = road[i + 1];
      const steps = Math.max(2, Math.floor(Math.hypot(bx - ax, by - ay) / 130));
      for (let k = 0; k < steps; k++) {
        const t0 = k / steps, t1 = (k + 1) / steps;
        const x0 = ax + (bx - ax) * t0, y0 = ay + (by - ay) * t0;
        const x1 = ax + (bx - ax) * t1, y1 = ay + (by - ay) * t1;
        const len = Math.hypot(x1 - x0, y1 - y0) * S;
        const seg = new THREE.Mesh(GEO.box, roadMat);
        seg.scale.set(len + 1.2, 0.22, 10.5);
        seg.position.set((x0 + x1) / 2 * S, (H3(x0, y0) + H3(x1, y1)) / 2 + 0.14, (y0 + y1) / 2 * S);
        seg.rotation.y = -Math.atan2(y1 - y0, x1 - x0);
        seg.receiveShadow = true; seg.castShadow = false;
        scene.add(seg);
      }
    }
  }
  yield;
  // ponds
  waterMats = [];
  for (const p of g.world.ponds) {
    const m = new THREE.MeshLambertMaterial({ color: p.ice ? '#cfeaf6' : '#3f8fb5', transparent: true, opacity: p.ice ? 0.94 : 0.82, emissive: p.ice ? '#274b5e' : '#123c50' });
    waterMats.push(m);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 26), m);
    disc.rotation.x = -Math.PI / 2;
    disc.scale.set(p.rx * S, p.ry * S, 1);
    disc.position.set(p.x * S, H3(p.x, p.y) + 0.32, p.y * S);
    disc.receiveShadow = true;
    scene.add(disc);
  }
  yield;
  // border mountains
  const rng = AV.makeRng(777);
  const mtnN=qLevel===0?24:64; for (let i = 0; i < mtnN; i++) {
    const t = i / mtnN, per = t * 2 * (AV.WORLD.w + AV.WORLD.h);
    let mx, my;
    if (per < AV.WORLD.w) { mx = per; my = -260 - rng() * 320; }
    else if (per < AV.WORLD.w + AV.WORLD.h) { mx = AV.WORLD.w + 260 + rng() * 320; my = per - AV.WORLD.w; }
    else if (per < 2 * AV.WORLD.w + AV.WORLD.h) { mx = AV.WORLD.w - (per - AV.WORLD.w - AV.WORLD.h); my = AV.WORLD.h + 260 + rng() * 320; }
    else { mx = -260 - rng() * 320; my = AV.WORLD.h - (per - 2 * AV.WORLD.w - AV.WORLD.h); }
    const hgt = 46 + rng() * 52;
    const mtn = new THREE.Mesh(GEO.cone6, MAT('#7d8a96'));
    mtn.scale.set(85 + rng() * 70, hgt, 85 + rng() * 70);
    mtn.position.set(mx * S, hgt / 2 - 6, my * S);
    mtn.rotation.y = rng() * 3;
    scene.add(mtn);
    const cap = new THREE.Mesh(GEO.cone6, MAT('#f4fafd'));
    cap.scale.set(mtn.scale.x * 0.42, hgt * 0.4, mtn.scale.z * 0.42);
    cap.position.set(mx * S, hgt * 0.8 - 6, my * S);
    cap.rotation.y = mtn.rotation.y;
    scene.add(cap);
  }
  yield;
  // decor: instanced by kind (1500 pieces)
  const decorDefs = {
    grass: [GEO.cone, '#4c9448', 1.7, 2.0], flower: [GEO.sph, '#ff8fb5', 0.85, 0.85],
    bush: [GEO.ico, '#3e7d46', 2.6, 2.0], rock: [GEO.dod, '#8d97a3', 1.9, 1.5],
    shroomlet: [GEO.sph, '#e88a5a', 1.0, 0.8], stump: [GEO.cyl, '#8a5a33', 1.5, 1.1],
    fern: [GEO.cone, '#356b4a', 2.2, 1.7], pebble: [GEO.dod, '#a7b1bc', 0.9, 0.6],
    lantern: [GEO.box, '#ffd98a', 0.85, 1.15], signpost: [GEO.box, '#a8763e', 1.9, 0.55],
  };
  const byKind = {};
  decorMeshes = [];
  for (const d of g.world.decor) { if(qLevel===0 && (d.seed%100)>22) continue; const k = d.kind + '|' + (d.x > AV.WORLD.w/2 ? 1 : 0) + (d.y > AV.WORLD.h/2 ? 2 : 0); (byKind[k] = byKind[k] || []).push(d); }
  const dummy = new THREE.Object3D();
  for (const [kindKey, list] of Object.entries(byKind)) { const kind = kindKey.split('|')[0];
    const def = decorDefs[kind] || decorDefs.grass;
    const emissive = kind === 'lantern' ? { emissive: '#a86e14' } : undefined;
    const inst = new THREE.InstancedMesh(def[0], MAT(def[1], emissive), list.length);
    list.forEach((d, i) => {
      const lift = kind === 'lantern' ? 2.6 : kind === 'signpost' ? 2.0 : def[3] * d.s / 2;
      dummy.position.set(d.x * S, H3(d.x, d.y) + lift, d.y * S);
      dummy.scale.set(def[2] * d.s * 1.7, def[3] * d.s * 1.7, def[2] * d.s * 1.7);
      dummy.rotation.set(0, (d.seed % 6.28), 0);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.receiveShadow = false; inst.computeBoundingSphere();
    scene.add(inst); decorMeshes.push(inst);
    if (kind === 'lantern' || kind === 'signpost') { // posts
      const posts = new THREE.InstancedMesh(GEO.cyl, MAT('#6b4a2e'), list.length);
      list.forEach((d, i) => {
        dummy.position.set(d.x * S, H3(d.x, d.y) + 1.3, d.y * S);
        dummy.scale.set(0.3, 2.8, 0.3); dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix(); posts.setMatrixAt(i, dummy.matrix);
      });
      scene.add(posts); decorMeshes.push(posts);
    }
  }
  yield;
  // Region borders: glowing boundary ribbons + banner posts where the five
  // regions meet, coloured per region so the division reads at a glance.
  {
    const borders = [
      // [x0,y0,x1,y1,region] — pine south, frost south, marsh north, ember west+north
      [0, 1500, 2050, 1500, 'pine'], [2050, 0, 2050, 1500, 'pine'],
      [2700, 1050, 5200, 1050, 'frost'], [2700, 0, 2700, 1050, 'frost'],
      [0, 2450, 1900, 2450, 'marsh'], [1900, 2450, 1900, 3800, 'marsh'],
      [3350, 2050, 3350, 3800, 'ember'], [3350, 2050, 5200, 2050, 'ember'],
    ];
    for (const [x0, y0, x1, y1, region] of borders) {
      const rc = AV.REGION_COLORS[region];
      const len = Math.hypot(x1 - x0, y1 - y0);
      const ribbon = new THREE.Mesh(GEO.box,
        new THREE.MeshBasicMaterial({ color: new THREE.Color(rc), transparent: true, opacity: 0.34, depthWrite: false }));
      ribbon.scale.set(len * S, 0.5, 1.15);
      ribbon.position.set((x0 + x1) / 2 * S, H3((x0 + x1) / 2, (y0 + y1) / 2) + 0.7, (y0 + y1) / 2 * S);
      ribbon.rotation.y = -Math.atan2(y1 - y0, x1 - x0);
      scene.add(ribbon);
      const posts = Math.floor(len / 330);
      for (let i = 0; i <= posts; i++) {
        const px = x0 + (x1 - x0) * i / Math.max(1, posts);
        const py = y0 + (y1 - y0) * i / Math.max(1, posts);
        const post = new THREE.Group();
        part(post, GEO.cyl, '#6b4a2e', 0, 3.4, 0, 0.42, 6.8, 0.42);
        const banner = part(post, GEO.box, rc, 1.15, 5.6, 0, 2.3, 1.7, 0.1, { emissive: rc });
        banner.castShadow = false; flagMeshes.push(banner);
        part(post, GEO.oct, rc, 0, 7.3, 0, 0.7, 1.05, 0.7, { emissive: rc });
        post.position.set(px * S, H3(px, py), py * S);
        post.rotation.y = -Math.atan2(y1 - y0, x1 - x0);
        scene.add(post);
      }
    }
  }
  yield;
  // Boss arenas: stone ring, torches and banners around every ruler's home.
  for (const b of AV.BOSSES) {
    const rc = AV.REGION_COLORS[b.biome];
    const arena = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CircleGeometry(15.5, 36),
      new THREE.MeshLambertMaterial({ color: '#8d8474', transparent: true, opacity: 0.5 }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.18; disc.receiveShadow = true;
    arena.add(disc);
    const ring = new THREE.Mesh(new THREE.RingGeometry(15.0, 15.9, 44),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(rc), transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.34;
    arena.add(ring);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      const px = Math.cos(a) * 15.4, pz = Math.sin(a) * 15.4;
      part(arena, GEO.box, '#7d8794', px, 2.1, pz, 1.5, 4.2, 1.5);
      part(arena, GEO.cone, '#ffb347', px, 5.1, pz, 1.05, 1.9, 1.05, { emissive: '#a85a08' });
      if (i % 2 === 0) {
        const banner = part(arena, GEO.box, rc, px * 1.04, 3.4, pz * 1.04, 0.14, 3.0, 1.7, { emissive: rc });
        banner.castShadow = false; flagMeshes.push(banner);
      }
    }
    arena.position.set(b.x * S, H3(b.x, b.y), b.y * S);
    scene.add(arena);
  }
  yield;
  // landmarks + entities + carts
  flagMeshes = [];
  landmarkMeshes = [];
  for (const l of AV.LANDMARKS) { const m = buildLandmark(l); m.userData.landmark = l; scene.add(m); landmarkMeshes.push(m); }
  entityMeshes = new Map();
  let _ei=0; for (const e of g.world.entities) { if(++_ei%45===0) yield;
    const m = buildEntity(e);
    m.position.set(e.x * S, H3(e.x, e.y), e.y * S);
    m.userData.dynamic = true; m.userData.entity = e; scene.add(m); entityMeshes.set(e.id, m);
  }
  cartMeshes = g.world.carts.map(c => {
    const grp = new THREE.Group();
    part(grp, GEO.box, '#a8763e', 0, 1.7, 0, 6.4, 1.1, 4.0);
    part(grp, GEO.box, '#8a5a33', -2.6, 2.7, 0, 0.5, 1.6, 4.0);
    part(grp, GEO.box, '#8a5a33', 2.6, 2.7, 0, 0.5, 1.6, 4.0);
    part(grp, GEO.box, '#e8dcc2', 0, 4.3, 0, 5.6, 0.35, 4.4); // canopy
    for (const [px, pz] of [[-2.5, -1.9], [2.5, -1.9], [-2.5, 1.9], [2.5, 1.9]])
      part(grp, GEO.cyl, '#6b4a2e', px, 3.2, pz, 0.28, 2.6, 0.28);
    const wheels = [];
    for (const [px, pz] of [[-2.2, -2.15], [2.2, -2.15], [-2.2, 2.15], [2.2, 2.15]]) {
      const w = part(grp, GEO.cyl, '#5a3a22', px, 1.15, pz, 2.3, 0.5, 2.3);
      w.rotation.x = Math.PI / 2; wheels.push(w);
    }
    grp.userData.wheels = wheels;
    grp.position.set(c.x * S, H3(c.x, c.y), c.y * S); grp.userData.dynamic = true;
    scene.add(grp);
    return grp;
  });
  yield;
  // power gates: twin pillars + translucent barrier at road crossings
  gateMeshes = [];
  const gateSpots = [
    { biome: 'pine', x: 880, y: 1500 }, { biome: 'frost', x: 3350, y: 1050 },
    { biome: 'marsh', x: 1500, y: 2450 }, { biome: 'ember', x: 3720, y: 2050 },
  ];
  for (const gs of gateSpots) {
    const grp = new THREE.Group();
    part(grp, GEO.box, '#8d97a3', -7, 6, 0, 2.6, 12, 2.6);
    part(grp, GEO.box, '#8d97a3', 7, 6, 0, 2.6, 12, 2.6);
    part(grp, GEO.oct, '#ff5d5d', -7, 13.2, 0, 1.6, 2.4, 1.6, { emissive: '#7a1020' });
    part(grp, GEO.oct, '#ff5d5d', 7, 13.2, 0, 1.6, 2.4, 1.6, { emissive: '#7a1020' });
    const barrier = new THREE.Mesh(GEO.box,
      new THREE.MeshBasicMaterial({ color: 0xff5d5d, transparent: true, opacity: 0.22, depthWrite: false }));
    barrier.scale.set(12, 11, 0.5); barrier.position.y = 5.5;
    grp.add(barrier);
    grp.position.set(gs.x * S, H3(gs.x, gs.y), gs.y * S);
    grp.userData = { biome: gs.biome, barrier };
    scene.add(grp); gateMeshes.push(grp);
  }
  yield;
  hero = buildHero(); scene.add(hero); if (modelsReady) swapModelsIn();
  // hook chain
  hookLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
    new THREE.LineBasicMaterial({ color: 0xd8dee6 }));
  hookLine.visible = false; scene.add(hookLine);
  hookMesh = new THREE.Group();
  part(hookMesh, GEO.cone, '#cfd6de', 0, 0, 0, 1.1, 2.0, 1.1);
  part(hookMesh, GEO.oct, '#ffd166', 0, 1.0, 0, 0.8, 1.0, 0.8, { emissive: '#a86e14' });
  hookMesh.visible = false; scene.add(hookMesh);
  // quest beam
  questBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.5, 60, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }));
  scene.add(questBeam);
  // Hook aim: range circle around the hero + pointer reticle + direction arrow.
  aimRing = new THREE.Mesh(new THREE.RingGeometry(0.975, 1.0, 72),
    new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
  aimRing.rotation.x = -Math.PI / 2; scene.add(aimRing);
  aimReticle = new THREE.Group();
  const ret = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.75, 36),
    new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false }));
  ret.rotation.x = -Math.PI / 2; aimReticle.add(ret);
  const dot = new THREE.Mesh(GEO.sph,
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 }));
  dot.scale.set(0.85, 0.4, 0.85); dot.position.y = 0.3; aimReticle.add(dot);
  scene.add(aimReticle);
  aimArrow = new THREE.Mesh(GEO.cone,
    new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.9, depthWrite: false }));
  aimArrow.scale.set(3.2, 7.5, 3.2); scene.add(aimArrow);
  aimLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
    new THREE.LineDashedMaterial({ color: 0xffd166, dashSize: 2.2, gapSize: 1.5, transparent: true, opacity: 0.85 }));
  scene.add(aimLine);
  yield;
  // clouds
  cloudGroup = new THREE.Group();
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.72 });
  for (let i = 0; i < 26; i++) {
    const cl = new THREE.Group();
    for (let j = 0; j < 4; j++) {
      const puff = new THREE.Mesh(GEO.sph, cloudMat);
      puff.position.set(j * 7 - 10 + rng() * 4, rng() * 2.4, rng() * 6 - 3);
      puff.scale.set(15 + rng() * 12, 5.5 + rng() * 3, 10 + rng() * 7);
      cl.add(puff);
    }
    cl.position.set(rng() * AV.WORLD.w * S, 150 + rng() * 55, rng() * AV.WORLD.h * S);
    cloudGroup.add(cl);
  }
  scene.add(cloudGroup);
  yield;
  // stars
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(420 * 3);
  for (let i = 0; i < 420; i++) {
    starPos[i * 3] = rng() * AV.WORLD.w * S;
    starPos[i * 3 + 1] = 150 + rng() * 90;
    starPos[i * 3 + 2] = rng() * AV.WORLD.h * S;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, transparent: true, opacity: 0, sizeAttenuation: false });
  starPoints = new THREE.Points(starGeo, starMat); starPoints.visible = false; scene.add(starPoints);
  yield;
  // precipitation pool around camera
  precipPos = new Float32Array(700 * 3);
  for (let i = 0; i < 700; i++) {
    precipPos[i * 3] = (rng() - 0.5) * 260;
    precipPos[i * 3 + 1] = rng() * 90;
    precipPos[i * 3 + 2] = (rng() - 0.5) * 260;
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(precipPos, 3));
  precip = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xd6ecff, size: 0.55, transparent: true, opacity: 0.85 }));
  precip.visible = false;
  scene.add(precip);
  staticCull = [];
  for (const o of scene.children) {
    if (o.userData.dynamic || o.isInstancedMesh || o.isLight || o.isPoints) continue;
    if (!o.position || (o.position.x === 0 && o.position.z === 0)) continue;
    if ([hero, cloudGroup, questBeam, hookLine, hookMesh, aimRing, aimReticle, aimArrow, aimLine, precip].includes(o)) continue;
    staticCull.push({ o, x: o.position.x / S, y: o.position.z / S });
  }
  built = g.world;
  if (renderer && qLevel>0) renderer.compile(scene, camera);
}

const DAY = {
  sky: [new THREE.Color('#101a33'), new THREE.Color('#f2b183'), new THREE.Color('#8ec9ee'), new THREE.Color('#f7c489'), new THREE.Color('#101a33')],
  sun: [0.12, 0.85, 1.95, 0.95, 0.12], hemi: [0.34, 0.62, 0.88, 0.66, 0.34],
};
function dayMix(dayT) {
  const stops = [0, 0.25, 0.5, 0.75, 1];
  for (let i = 0; i < 4; i++) if (dayT <= stops[i + 1]) {
    const t = (dayT - stops[i]) / (stops[i + 1] - stops[i]);
    return { i, t };
  }
  return { i: 3, t: 1 };
}

const projV = new THREE.Vector3();
function toScreen(x, y, zGame, view) {
  projV.set(x * S, H3(x, y) + (zGame || 0) * S, y * S).project(camera);
  return { x: (projV.x * 0.5 + 0.5) * view.w, y: (-projV.y * 0.5 + 0.5) * view.h, behind: projV.z > 1 };
}

AV.ready=Promise.resolve(true);
AV.drawWorld = (ctx, g, view) => {
  if (webglFailed) { const L=document.getElementById('loading'); if(L)L.style.display='none'; AV.drawWorldFallback(ctx,g,view); return; }
  try {
  if (!renderer) {
    const glCanvas = document.getElementById('gl');
    renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: qLevel >= 2, stencil: false, powerPreference: qLevel===0?'low-power':'high-performance', failIfMajorPerformanceCaveat:false });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 900);
    glCanvas.addEventListener('webglcontextlost',e=>{e.preventDefault();webglFailed=true;});
  }
  if (built !== g.world) {
    if(!buildGen){buildGen=buildScene(g);buildStep=0;}
    const t0=performance.now();
    while(performance.now()-t0<(qLevel===0?7:10)){
      const r=buildGen.next(); buildStep++;
      if(r.done){buildGen=null;applyQuality();break;}
    }
    if(buildGen){ g.loading=true; const pr=Math.min(.95,.08+buildStep/28); window.__load&&window.__load(pr,'🌿 种树中… '+Math.round(pr*100)+'%');
      ctx.fillStyle='#20301f';ctx.fillRect(0,0,view.w,view.h); return; }
    g.loading=false; window.__load&&window.__load(1,'Ready'); const L=document.getElementById('loading'); if(L)L.style.display='none';
  }
  } catch(err){ console.error(err); webglFailed=true; const L=document.getElementById('loading'); if(L)L.style.display='none'; AV.drawWorldFallback(ctx,g,view); return; }
  const q = QUALITY[qLevel];
  const dpr = Math.min(q.dpr, window.devicePixelRatio || 1);
  if (renderer.domElement.width !== Math.round(view.w * dpr) || renderer.domElement.height !== Math.round(view.h * dpr)) {
    renderer.setPixelRatio(dpr); renderer.setSize(view.w, view.h, false);
  }
  // adaptive downgrade: sustained slow frames -> drop a tier (never upgrade mid-run)
  const nowMs = performance.now();
  if (drawWorldLast) { const fd = nowMs - drawWorldLast; if (fd < 500) qEma = qEma * 0.95 + fd * 0.05; }
  drawWorldLast = nowMs; frameNo++;
  if (++qFrames > 45 && qCooldown-- <= 0 && qEma > 26 && qLevel > 0) {
    qLevel--; qFrames = 0; qCooldown = 240; qEma = 16; applyQuality();
  }
  if (renderer.shadowMap.enabled && frameNo % (qLevel === 3 ? 2 : 4) === 0) renderer.shadowMap.needsUpdate = true;

  const p = g.player, cam = g.cam;
  const halfH = (view.h / 2 / cam.zoom) * S;
  const halfW = halfH * view.w / view.h;
  camera.left = -halfW; camera.right = halfW; camera.top = halfH; camera.bottom = -halfH;
  camera.updateProjectionMatrix();
  const pitch = cam.pitch || 0.92, yaw = cam.yaw || 0;
  const dist = 340;
  const shakeX = g.shake ? (Math.random() - 0.5) * g.shake : 0;
  const shakeY = g.shake ? (Math.random() - 0.5) * g.shake : 0;
  const tx = (cam.x + shakeX) * S, tz = (cam.y + shakeY) * S, ty = H3(cam.x, cam.y);
  camera.position.set(
    tx - Math.sin(yaw) * Math.cos(pitch) * dist,
    ty + Math.sin(pitch) * dist,
    tz + Math.cos(yaw) * Math.cos(pitch) * dist);
  camera.lookAt(tx, ty, tz);

  // day/night lighting + fog + sky
  const { i, t } = dayMix(g.dayT);
  const sky = DAY.sky[i].clone().lerp(DAY.sky[i + 1], t);
  scene.background = sky;
  const sunI = DAY.sun[i] + (DAY.sun[i + 1] - DAY.sun[i]) * t;
  sun.intensity = sunI;
  hemi.intensity = DAY.hemi[i] + (DAY.hemi[i + 1] - DAY.hemi[i]) * t;
  // Region air: fog colour/distance, sun tint and ground bounce lerp to
  // the current region's own palette (marsh close teal fog, frost pale
  // blue, ember orange haze...), stronger by day than by night.
  {
    const plan = AV.regionPlan(AV.biomeAt(p.x, p.y).id);
    if (!atmoFog) { atmoFog = new THREE.Color(plan.fog); atmoSun = new THREE.Color(plan.sun); atmoHemi = new THREE.Color(plan.hemi); }
    atmoFog.lerp(new THREE.Color(plan.fog), 0.035);
    atmoSun.lerp(new THREE.Color(plan.sun), 0.035);
    atmoHemi.lerp(new THREE.Color(plan.hemi), 0.035);
    scene.fog.color.copy(sky).lerp(atmoFog, 0.16 + Math.min(0.30, sunI * 0.18));
    scene.fog.near += (plan.near - scene.fog.near) * 0.035;
    scene.fog.far += (plan.far - scene.fog.far) * 0.035;
    sun.color.copy(atmoSun);
    hemi.groundColor.copy(atmoHemi);
  }
  const sunA = (g.dayT - 0.25) * Math.PI * 2;
  sun.position.set(tx + Math.cos(sunA) * 190, 230, tz + Math.sin(sunA) * 130);
  sun.target.position.set(tx, 0, tz);
  starMat.opacity = Math.max(0, 0.9 - sunI * 1.6); if (starPoints) starPoints.visible = starMat.opacity > 0.02;

  // hero transform + joint animation
  const form = AV.formFor(p);
  const heroScale = form.scale; // sprout 1.0 -> thorn 1.15 -> giant 1.35 -> elder 1.55
  hero.position.set(p.x * S, H3(p.x, p.y) + (p.mounted ? 3.4 : 0), p.y * S);
  hero.rotation.y = -p.angle + Math.PI / 2;
  hero.scale.setScalar(heroScale * 1.75);
  const speed = Math.hypot(p.vx, p.vy);
  const run = Math.min(1, speed / 260);
  const ph = p.walkPhase;
  const hp = heroParts;
  hp.legL.hip.rotation.x = Math.sin(ph) * 0.85 * run;
  hp.legR.hip.rotation.x = Math.sin(ph + Math.PI) * 0.85 * run;
  hp.legL.knee.rotation.x = Math.max(0, -Math.sin(ph)) * 1.05 * run;
  hp.legR.knee.rotation.x = Math.max(0, Math.sin(ph)) * 1.05 * run;
  hp.armL.sh.rotation.x = Math.sin(ph + Math.PI) * 0.75 * run;
  hp.armL.el.rotation.x = -0.35 - Math.max(0, Math.sin(ph + Math.PI)) * 0.5 * run;
  hp.hips.position.y = 3.4 + Math.abs(Math.sin(ph)) * 0.32 * run + Math.sin(g.time * 2.2) * 0.05;
  hp.torso.rotation.x = 0.12 * run;
  hp.cape.rotation.x = 0.16 + run * 0.5 + Math.sin(g.time * 3.1) * 0.07;
  hp.spikes.visible = form.id !== 'sprout';
  if (p.swingT > 0) { // axe arc
    const k = 1 - p.swingT / 0.22;
    hp.armR.sh.rotation.x = -2.5 + k * 3.1;
    hp.armR.el.rotation.x = -0.5 + k * 0.7;
    hp.torso.rotation.y = -0.5 + k * 1.0;
  } else if (p.hook) {
    hp.armR.sh.rotation.x = -1.65; hp.armR.el.rotation.x = -0.12; hp.torso.rotation.y = 0.3;
  } else {
    hp.armR.sh.rotation.x = Math.sin(ph) * 0.75 * run - 0.25;
    hp.armR.el.rotation.x = -0.55;
    hp.torso.rotation.y = 0;
  }
  if (p.hurtT > 0) hero.position.y += Math.sin(p.hurtT * 22) * 0.14;
  if (heroMixer) {
    heroMixer.update(1 / 60);
    const want = p.swingT > 0 ? 'attack-melee-right' : run > 0.55 ? 'sprint' : run > 0.08 ? 'walk' : 'idle';
    if (heroMixer.__cur !== want && heroActions[want]) {
      if (heroActions[heroMixer.__cur]) heroActions[heroMixer.__cur].fadeOut(0.12);
      heroActions[want].reset().fadeIn(0.12).play();
      heroMixer.__cur = want;
    }
  }

  // entities
  const cullR = Math.hypot(halfW, halfH) / S + 420;
  for (const lm of landmarkMeshes) { const l = lm.userData.landmark; lm.visible = Math.hypot(l.x - cam.x, l.y - cam.y) < cullR + 500; }
  for (const sc of staticCull) sc.o.visible = Math.hypot(sc.x - cam.x, sc.y - cam.y) < cullR + 350;
  for (const e of g.world.entities) {
    const m = entityMeshes.get(e.id);
    if (!m) continue;
    const eDist = Math.hypot(e.x - cam.x, e.y - cam.y);
    if (eDist > cullR && Math.hypot(e.homeX - cam.x, e.homeY - cam.y) > cullR) { m.visible = false; continue; }
    if (!e.boss && m.children.length > 3) { const lod = eDist > 680; if (m.userData.lod !== lod) { m.userData.lod = lod; m.children.forEach((c, ci) => { c.visible = !lod || ci < 3; }); } }
    if (!e.alive) {
      // Respawn ghost: a small sprout of the model regrowing on its timer.
      const total = AV.respawnFor(e);
      const prog = Math.max(0, Math.min(1, 1 - (e.respawnT || 0) / total));
      const near = isFinite(e.respawnT) && Math.hypot(e.homeX - p.x, e.homeY - p.y) < 1000;
      m.visible = near;
      if (near) {
        m.position.set(e.homeX * S, H3(e.homeX, e.homeY) - (1 - prog) * 1.6, e.homeY * S);
        const baseS2 = 0.9 + (((e.seed || 0) * 37) % 10) / 38;
        m.scale.setScalar(baseS2 * 1.28 * (e.boss ? AV.BOSS_TIERS[e.tier].scale : e.scaleMult || 1) * (0.22 + prog * 0.6));
        m.rotation.y = g.time * 0.7 + e.seed;
      }
      continue;
    }
    m.visible = true;
    m.position.set(e.x * S, H3(e.x, e.y) + (e.z || 0) * S, e.y * S);
    if (e.beast) {
      const mv = Math.hypot(e.vx, e.vy);
      if (mv > 4) m.rotation.y = -Math.atan2(e.vy, e.vx) + Math.PI / 2 - Math.PI / 2 + Math.atan2(1, 0) * 0; // face travel
      m.rotation.y = mv > 4 ? -Math.atan2(e.vy, e.vx) : m.rotation.y;
      const b = m.userData.beast;
      if (b) {
        const lp = g.time * (4 + mv * 0.045) + e.seed;
        (b.userData.legs || []).forEach((leg, li) => { leg.rotation.z = Math.sin(lp + (li % 2) * Math.PI) * Math.min(0.7, mv / 160); });
        b.position.y = Math.abs(Math.sin(lp)) * 0.22 * Math.min(1, mv / 90);
        if (b.userData.head && b.userData.head !== b) b.userData.head.rotation.z = Math.sin(g.time * 2 + e.seed) * 0.06;
      }
      if (e.hooked) m.rotation.z = Math.sin(g.time * 18) * 0.24; else m.rotation.z = 0;
    }
    const flashS = e.flash > 0 ? 1.14 : 1;
    const baseS = 0.9 + (((e.seed || 0) * 37) % 10) / 38;
    m.scale.setScalar(baseS * flashS * 1.28 * (e.boss ? AV.BOSS_TIERS[e.tier].scale : e.scaleMult || 1));
    if (m.userData.rarityRing) {
      m.userData.rarityRing.rotation.z = g.time * 2.2 + e.seed;
      const rp = 1 + Math.sin(g.time * 3 + e.seed) * 0.08;
      m.userData.rarityRing.scale.setScalar(rp);
    }
    if (e.staggerT > 0) m.rotation.z = Math.sin(g.time * 16) * 0.07; // 💫 wobble
    if (e.boss && m.userData.aura) {
      const pulse = 1 + Math.sin(g.time * 3.2 + e.seed) * 0.09;
      m.userData.aura.scale.setScalar(pulse);
      m.userData.aura.material.opacity = 0.55 + Math.sin(g.time * 3.2 + e.seed) * 0.25;
      if (m.userData.halo) { m.userData.halo.rotation.z = g.time * 1.8; m.userData.halo.position.y = 5.15 + Math.sin(g.time * 2.4 + e.seed) * 0.22; }
    }
  }
  // carts
  g.world.carts.forEach((c, i) => {
    const m = cartMeshes[i];
    m.position.set(c.x * S, H3(c.x, c.y), c.y * S);
    m.rotation.y = -c.angle;
    if (p.mounted && p.cart === c) m.userData.wheels.forEach(w => { w.rotation.y += speed * 0.0022; });
  });
  // gates
  for (const gm of gateMeshes) {
    const open = AV.gateOpen(g, gm.userData.biome);
    gm.userData.barrier.visible = !open;
    if (!open) gm.userData.barrier.material.opacity = 0.16 + Math.sin(g.time * 3.4) * 0.08;
  }
  // hook chain
  if (p.hook) {
    const hk = p.hook;
    const pts = hookLine.geometry.attributes.position;
    pts.setXYZ(0, p.x * S, H3(p.x, p.y) + 6.2 * heroScale, p.y * S);
    pts.setXYZ(1, hk.x * S, H3(hk.x, hk.y) + (hk.z || 62) * S, hk.y * S);
    pts.needsUpdate = true;
    hookLine.visible = true; hookMesh.visible = true;
    hookMesh.position.set(hk.x * S, H3(hk.x, hk.y) + (hk.z || 62) * S, hk.y * S);
    hookMesh.rotation.z = g.time * 9;
  } else { hookLine.visible = false; hookMesh.visible = false; }
  // quest beam + flags + clouds + windmill
  const target = AV.questTarget(g);
  if (target && g.screen === 'play') {
    questBeam.visible = true;
    questBeam.position.set(target.x * S, H3(target.x, target.y) + 30, target.y * S);
    questBeam.material.opacity = 0.13 + Math.sin(g.time * 3) * 0.06;
    questBeam.rotation.y = g.time * 1.4;
  } else questBeam.visible = false;
  flagMeshes.forEach((f, i) => { f.rotation.y = Math.sin(g.time * 2.6 + i * 1.7) * 0.34; });
  cloudGroup.children.forEach((cl, i) => {
    cl.position.x += 0.016 + (i % 5) * 0.004;
    if (cl.position.x > (AV.WORLD.w + 700) * S) cl.position.x = -70;
  });
  bladeMeshes.forEach(b => { b.rotation.z = g.time * 0.55; });
  // precipitation
  if (g.weather !== 'clear') {
    precip.visible = true;
    precip.material.color.set(g.weather === 'snow' ? 0xffffff : 0x9fd0ee);
    precip.material.size = g.weather === 'snow' ? 0.8 : 0.45;
    precip.position.set(tx, ty, tz);
    const fall = g.weather === 'snow' ? 0.55 : 2.6;
    for (let i2 = 0; i2 < 700; i2++) {
      precipPos[i2 * 3 + 1] -= fall;
      if (g.weather === 'snow') precipPos[i2 * 3] += Math.sin(g.time * 2 + i2) * 0.06;
      if (precipPos[i2 * 3 + 1] < 0) precipPos[i2 * 3 + 1] = 90;
    }
    precip.geometry.attributes.position.needsUpdate = true;
  } else precip.visible = false;

  // Equipped boss weapon recolours the axe blade.
  if (heroParts.blade) {
    const wc = { 'bramble-axe': ['#7be495', '#1e5a2a'], 'fang-hook': ['#e8e2d4', '#5a4a2a'],
      'venom-reaver': ['#7be495', '#145a1e'], 'glacier-edge': ['#aee6ff', '#2a6a96'],
      'magma-cleaver': ['#ff8a4a', '#a83c08'], 'starfall-axe': ['#bcd8ff', '#2a4a8a'],
      'nightfang-hook': ['#c792ff', '#4a1e7a'], 'moonbell-reaver': ['#9fe8c9', '#145a3a'],
      'aurora-edge': ['#ffe9a8', '#8a6a14'], 'eclipse-cleaver': ['#ffb37a', '#7a2a08'] }[p.weapon];
    heroParts.blade.material = wc ? MAT(wc[0], { emissive: wc[1] }) : MAT('#cfd6de');
    const wl = p.weapon ? AV.weaponLevel(p) : 1;
    const qScale = { white: 1, blue: 1.12, purple: 1.26, gold: 1.42 }[AV.weaponDef(p.weapon).quality];
    heroParts.blade.scale.set(1.25 * qScale * (1 + (wl - 1) * 0.05), 1.35 * qScale * (1 + (wl - 1) * 0.07), 0.16);
  }
  // Hook aim ring + pointer (faint at rest, bright while aiming).
  {
    const aim = g.hookAim || { x: p.x, y: p.y, angle: p.aim, dist: 320, range: 460, active: false };
    const showAim = g.screen === 'play' && !p.mounted && !p.hook;
    aimRing.visible = false; aimReticle.visible = aimArrow.visible = aimLine.visible = showAim && aim.active;
    if (showAim) {
      const R = aim.range * S;
      aimRing.scale.set(R, R, 1);
      aimRing.position.set(p.x * S, H3(p.x, p.y) + 0.55, p.y * S);
      aimRing.material.opacity = aim.active ? 0.95 : 0.30;
      aimRing.material.color.set(aim.active ? 0xffd166 : 0xffffff);
      aimReticle.position.set(aim.x * S, H3(aim.x, aim.y) + 0.7, aim.y * S);
      const rs = aim.active ? 1.25 + Math.sin(g.time * 9) * 0.14 : 0.9;
      aimReticle.scale.setScalar(rs);
      const mx = p.x + Math.cos(aim.angle) * aim.dist * 0.55;
      const my = p.y + Math.sin(aim.angle) * aim.dist * 0.55;
      aimArrow.position.set(mx * S, H3(mx, my) + 1.1, my * S);
      aimArrow.rotation.set(0, -aim.angle, -Math.PI / 2, 'YXZ');
      aimArrow.material.opacity = aim.active ? 0.95 : 0.45;
      const lp = aimLine.geometry.attributes.position;
      lp.setXYZ(0, p.x * S, H3(p.x, p.y) + 1.0, p.y * S);
      lp.setXYZ(1, aim.x * S, H3(aim.x, aim.y) + 1.0, aim.y * S);
      lp.needsUpdate = true;
      aimLine.computeLineDistances();
      aimLine.material.opacity = aim.active ? 0.95 : 0.4;
    }
  }

  renderer.render(scene, camera);

  // ---- 2D overlay: compact labels, city-game style ----
  // Like Butcher Hero / Devour and low-poly city open worlds: overhead tags
  // are a tiny icon + number, only for the nearest few targets, fading with
  // distance. Far entities show nothing, so the hero stays the biggest thing.
  if (g.screen === 'menu') return;
  const portrait = view.w < view.h;
  const chipFont = portrait ? 10 : 11;
  const nearR = portrait ? 430 : 520, fadeR = portrait ? 760 : 920;
  const maxChips = portrait ? 6 : 8;
  ctx.textAlign = 'center';
  const labelled = g.world.entities
    .filter(e => e.alive && !e.boss && !e.nightWarden)
    .map(e => ({ e, d: Math.hypot(e.x - p.x, e.y - p.y) }))
    .filter(o => o.d < fadeR && (o.e.beast || o.e.hp < o.e.maxHp || o.d < 280 || AV.rarityOf(o.e) !== 'common'))
    .sort((a, b) => a.d - b.d)
    .slice(0, maxChips);
  for (const { e, d } of labelled) {
    const alpha = d <= nearR ? 1 : Math.max(0, 1 - (d - nearR) / (fadeR - nearR));
    if (alpha <= 0.03) continue;
    const topZ = e.beast ? 62 : 118;
    const s = toScreen(e.x, e.y, topZ, view);
    if (s.behind || s.x < -40 || s.x > view.w + 40 || s.y < -30 || s.y > view.h + 30) continue;
    const a = AV.attrById(e.attr);
    const rarityId = AV.rarityOf(e), rarity = AV.RARITY[rarityId];
    const label = `${rarityId === 'purple' || rarityId === 'gold' ? rarity.icon : ''}${a.icon}+${AV.gainFor(p, e, g)}`;
    ctx.globalAlpha = alpha;
    ctx.font = `900 ${chipFont}px system-ui, sans-serif`;
    const tw = ctx.measureText(label).width + 12, th = portrait ? 15 : 16;
    ctx.fillStyle = 'rgba(10,16,12,0.78)';
    AV.rr(ctx, s.x - tw / 2, s.y - th + 4, tw, th, th / 2); ctx.fill();
    const frenzy = e.beast && AV.nightRule(g, AV.biomeAt(e.homeX, e.homeY).id);
    ctx.strokeStyle = frenzy ? '#ff5d5d' : rarityId !== 'common' ? rarity.color : a.color;
    ctx.lineWidth = frenzy || rarityId !== 'common' ? 2.2 : 1.4;
    AV.rr(ctx, s.x - tw / 2, s.y - th + 4, tw, th, th / 2); ctx.stroke();
    ctx.fillStyle = a.color;
    ctx.fillText(label, s.x, s.y);
    if (e.beast && (e.hp < e.maxHp || d < 340)) {
      // enemy HP bar: red (HealthBar.get_IsEnemy), big white number inside
      const bw2 = portrait ? 48 : 56, bh2 = portrait ? 12 : 13;
      ctx.fillStyle = 'rgba(0,0,0,0.62)'; AV.rr(ctx, s.x-bw2/2, s.y+7, bw2, bh2, bh2/2); ctx.fill();
      const gg2=ctx.createLinearGradient(0,s.y+7,0,s.y+7+bh2);
      gg2.addColorStop(0,'#ff8a7a'); gg2.addColorStop(.5,'#e83e3e'); gg2.addColorStop(1,'#b81f2d');
      ctx.fillStyle = gg2;
      AV.rr(ctx, s.x-bw2/2+2, s.y+9, (bw2-4)*Math.max(0,e.hp/e.maxHp), bh2-4, (bh2-4)/2); ctx.fill();
      ctx.strokeStyle='rgba(43,26,12,.92)'; ctx.lineWidth=2.8; AV.rr(ctx,s.x-bw2/2,s.y+7,bw2,bh2,bh2/2); ctx.stroke();
      ctx.font = `900 ${portrait?10:11}px system-ui, sans-serif`;
      ctx.lineWidth=4; ctx.strokeStyle='rgba(80,0,0,.9)'; ctx.lineJoin='round';
      ctx.strokeText(AV.fmtNum(e.hp), s.x, s.y+7+bh2-2.5);
      ctx.fillStyle='#fff'; ctx.fillText(AV.fmtNum(e.hp), s.x, s.y+7+bh2-2.5);
      const weak = AV.isWeakToPlayer(p, e);
      if (weak && d < 380) { ctx.font = '900 10px system-ui, sans-serif';
        ctx.fillStyle = '#ffd166'; ctx.fillText('🎯', s.x + bw2/2 + 9, s.y + 7 + bh2 - 2); }
    }
    ctx.globalAlpha = 1;
  }
  // Respawn countdowns for the nearest few regrowing targets.
  {
    const dead = g.world.entities
      .filter(e => !e.alive && isFinite(e.respawnT))
      .map(e => ({ e, d: Math.hypot(e.homeX - p.x, e.homeY - p.y) }))
      .filter(o => o.d < (o.e.boss ? 1300 : 540))
      .sort((a, b) => a.d - b.d).slice(0, 8);
    for (const { e } of dead) {
      const s = toScreen(e.homeX, e.homeY, e.boss ? 200 : 80, view);
      if (s.behind || s.x < -60 || s.x > view.w + 60 || s.y < 50 || s.y > view.h) continue;
      const t = Math.max(0, Math.ceil(e.respawnT || 0));
      const prog = AV.respawnProgress(e);
      const rarity = AV.RARITY[AV.rarityOf(e)];
      const label = e.boss ? `♛⚡ ${e.label} ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
        : `⚡↻ ${t}s`;
      ctx.font = `900 ${e.boss ? 12 : 10}px system-ui, sans-serif`;
      const tw = ctx.measureText(label).width + 14;
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = 'rgba(10,16,12,0.72)';
      AV.rr(ctx, s.x - tw / 2, s.y - 14, tw, 18, 9); ctx.fill();
      ctx.strokeStyle = e.boss ? '#ff5d8f' : rarity.color; ctx.lineWidth = 1.6;
      AV.rr(ctx, s.x - tw / 2, s.y - 14, tw, 18, 9); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, s.x, s.y - 1);
      // charge bar under the chip (lord also gets a filling ring)
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      AV.rr(ctx, s.x - tw / 2, s.y + 6, tw, 5, 2.5); ctx.fill();
      ctx.fillStyle = e.boss ? '#ff5d8f' : rarity.color;
      AV.rr(ctx, s.x - tw / 2, s.y + 6, tw * prog, 5, 2.5); ctx.fill();
      if (e.boss) {
        ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(s.x, s.y + 30, 13, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#ff5d8f';
        ctx.beginPath(); ctx.arc(s.x, s.y + 30, 13, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2); ctx.stroke();
        ctx.font = '900 11px system-ui, sans-serif'; ctx.fillStyle = '#fff';
        ctx.fillText('♛', s.x, s.y + 34);
      }
      ctx.globalAlpha = 1;
    }
  }
  // Boss plates: tier, name, reward and HP — rulers always read as rulers.
  for (const e of g.world.entities) {
    if (!e.boss || !e.alive) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d > 1300) continue;
    const boss = AV.bossById(e.bossId), tier = AV.BOSS_TIERS[e.tier];
    const s = toScreen(e.x, e.y, 235 * tier.scale, view);
    if (s.behind || s.x < -120 || s.x > view.w + 120 || s.y < 60 || s.y > view.h + 40) continue;
    const claimed = AV.hasReward(p, boss.reward.id);
    const danger = AV.dangerFor(boss.recommendedPower, AV.totalPower(p));
    const label = `${tier.icon} ${e.label} ${boss.reward.icon}${claimed ? ' ✓' : ''}${e.staggerT > 0 ? ' 💫' : ''}`;
    ctx.globalAlpha = Math.max(0.35, 1 - d / 1500);
    ctx.font = `900 ${portrait ? 11 : 13}px system-ui, sans-serif`;
    const tw = ctx.measureText(label).width + 20;
    s.x = Math.max(tw / 2 + 6, Math.min(view.w - tw / 2 - 6, s.x)); s.y = Math.max(portrait ? 336 : 120, s.y);
    ctx.fillStyle = 'rgba(16,10,14,0.82)';
    AV.rr(ctx, s.x - tw / 2, s.y - 17, tw, 21, 10); ctx.fill();
    ctx.strokeStyle = tier.color; ctx.lineWidth = 2;
    AV.rr(ctx, s.x - tw / 2, s.y - 17, tw, 21, 10); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, s.x, s.y - 2);
    const bw = Math.max(150, tw - 10);
    ctx.fillStyle = 'rgba(0,0,0,0.65)'; AV.rr(ctx, s.x - bw / 2, s.y + 7, bw, 16, 8); ctx.fill();
    const bgr=ctx.createLinearGradient(0,s.y+7,0,s.y+23);
    bgr.addColorStop(0,'#ff8a7a'); bgr.addColorStop(.5,'#e83e3e'); bgr.addColorStop(1,'#b81f2d');
    ctx.fillStyle = bgr;
    AV.rr(ctx, s.x - bw / 2 + 2, s.y + 9, (bw - 4) * Math.max(0, e.hp / e.maxHp), 12, 6); ctx.fill();
    ctx.strokeStyle='rgba(43,26,12,.92)'; ctx.lineWidth=3; AV.rr(ctx,s.x-bw/2,s.y+7,bw,16,8); ctx.stroke();
    ctx.font = '900 12px system-ui, sans-serif'; ctx.lineWidth=3.5; ctx.strokeStyle='rgba(80,0,0,.9)'; ctx.lineJoin='round';
    ctx.strokeText(AV.fmtNum(e.hp), s.x, s.y + 19.5);
    ctx.fillStyle = '#fff'; ctx.fillText(AV.fmtNum(e.hp), s.x, s.y + 19.5);
    ctx.globalAlpha = 1;
  }
  // ☾ Night Warden plate: quality weapon on offer, HP bar, dawn timer.
  for (const e of g.world.entities) {
    if (!e.nightWarden || !e.alive) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d > 1500) continue;
    const wd = AV.weaponDef(e.weaponId), qq = AV.qualityOf(e.weaponId);
    const s = toScreen(e.x, e.y, 300, view);
    if (s.behind || s.x < -120 || s.x > view.w + 120 || s.y < 60 || s.y > view.h + 40) continue;
    const label = `☾ ${e.label} · ${qq.icon} ${wd.icon} ${wd.name}`;
    ctx.font = `900 ${portrait ? 11 : 13}px system-ui, sans-serif`;
    const tw = ctx.measureText(label).width + 20;
    s.x = Math.max(tw / 2 + 6, Math.min(view.w - tw / 2 - 6, s.x)); s.y = Math.max(portrait ? 336 : 120, s.y);
    ctx.fillStyle = 'rgba(12,10,28,0.86)';
    AV.rr(ctx, s.x - tw / 2, s.y - 17, tw, 21, 10); ctx.fill();
    ctx.strokeStyle = qq.color; ctx.lineWidth = 2.2;
    AV.rr(ctx, s.x - tw / 2, s.y - 17, tw, 21, 10); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.fillText(label, s.x, s.y - 2);
    const bw = Math.max(150, tw - 10);
    ctx.fillStyle = 'rgba(0,0,0,0.65)'; AV.rr(ctx, s.x - bw / 2, s.y + 7, bw, 16, 8); ctx.fill();
    const bgr=ctx.createLinearGradient(0,s.y+7,0,s.y+23);
    bgr.addColorStop(0,'#ff8a7a'); bgr.addColorStop(.5,'#e83e3e'); bgr.addColorStop(1,'#b81f2d');
    ctx.fillStyle = bgr;
    AV.rr(ctx, s.x - bw / 2 + 2, s.y + 9, (bw - 4) * Math.max(0, e.hp / e.maxHp), 12, 6); ctx.fill();
    ctx.strokeStyle='rgba(43,26,12,.92)'; ctx.lineWidth=3; AV.rr(ctx,s.x-bw/2,s.y+7,bw,16,8); ctx.stroke();
    ctx.font = '900 12px system-ui, sans-serif'; ctx.lineWidth=3.5; ctx.strokeStyle='rgba(80,0,0,.9)'; ctx.lineJoin='round';
    ctx.strokeText(AV.fmtNum(e.hp), s.x, s.y + 19.5);
    ctx.fillStyle = '#fff'; ctx.fillText(AV.fmtNum(e.hp), s.x, s.y + 19.5);
  }
  // landmark plates: nearest two only, small
  const plates = AV.LANDMARKS
    .map(l => ({ l, d: Math.hypot(l.x - p.x, l.y - p.y) }))
    .filter(o => o.d < 1500).sort((a, b) => a.d - b.d).slice(0, 2);
  for (const { l, d } of plates) {
    const s = toScreen(l.x, l.y, 300, view);
    if (s.behind || s.x < -90 || s.x > view.w - (portrait ? 110 : 230) || s.y < 120 || s.y > view.h) continue;
    ctx.globalAlpha = Math.max(0.25, 1 - d / 1700);
    ctx.font = `900 ${portrait ? 11 : 12}px system-ui, sans-serif`;
    const tw = ctx.measureText(l.name).width + 16;
    ctx.fillStyle = 'rgba(10,16,12,0.66)';
    AV.rr(ctx, s.x - tw / 2, s.y - 13, tw, 18, 9); ctx.fill();
    ctx.strokeStyle = l.color; ctx.lineWidth = 1.4;
    AV.rr(ctx, s.x - tw / 2, s.y - 13, tw, 18, 9); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(l.name, s.x, s.y);
    ctx.globalAlpha = 1;
  }
  // hero plate: one short line, smaller than the hero
  {
    const s = toScreen(p.x, p.y, 108 * heroScale, view);
    // player HP bar: green, Lv + heart on top with number inside
    ctx.font = `900 ${portrait ? 19 : 22}px system-ui, sans-serif`;
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(10,14,10,0.9)'; ctx.lineJoin='round';
    const lv = `${p.level} ❤️`;
    ctx.strokeText(lv, s.x, s.y - 24);
    ctx.fillStyle = '#fff'; ctx.fillText(lv, s.x, s.y - 24);
    const bw3 = portrait ? 62 : 72, bh3 = portrait ? 13 : 14;
    ctx.fillStyle = 'rgba(0,0,0,0.65)'; AV.rr(ctx, s.x-bw3/2, s.y-18, bw3, bh3, bh3/2); ctx.fill();
    const hgr=ctx.createLinearGradient(0,s.y-18,0,s.y-18+bh3);
    hgr.addColorStop(0,'#7be495'); hgr.addColorStop(.5,'#37c837'); hgr.addColorStop(1,'#1d9e4b');
    ctx.fillStyle = hgr;
    AV.rr(ctx, s.x-bw3/2+2, s.y-16, (bw3-4)*Math.max(0,p.hp/AV.maxHp(p)), bh3-4, (bh3-4)/2); ctx.fill();
    ctx.strokeStyle='rgba(43,26,12,.92)'; ctx.lineWidth=2.8; AV.rr(ctx,s.x-bw3/2,s.y-18,bw3,bh3,bh3/2); ctx.stroke();
    ctx.font = `900 ${portrait?10:11}px system-ui, sans-serif`;
    ctx.lineWidth=4; ctx.strokeStyle='rgba(0,60,0,.9)'; ctx.lineJoin='round';
    ctx.strokeText(AV.fmtNum(p.hp), s.x, s.y-18+bh3-5);
    ctx.fillStyle='#fff'; ctx.fillText(AV.fmtNum(p.hp), s.x, s.y-18+bh3-5);
  }
  // particles (projected)
  for (const pt of g.particles) {
    const s = toScreen(pt.x, pt.y, pt.z || 40, view);
    if (s.behind) continue;
    const alpha = Math.max(0, 1 - pt.t / pt.life);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color;
    const r = Math.min(9, (pt.r || 4) * cam.zoom * (pt.kind === 'glow' ? 0.55 : 0.8));
    ctx.beginPath(); ctx.arc(s.x, s.y, Math.max(1.2, r), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // absorb orbs flying into the hero (kill payoff made visible)
  for (const o of (g.orbs || [])) {
    if (o.t < o.delay) continue;
    const s = toScreen(o.x, o.y, o.z || 52, view);
    if (s.behind) continue;
    ctx.globalAlpha = 0.95; ctx.fillStyle = o.color;
    ctx.shadowColor = o.color; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(s.x, s.y, o.r || 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(255,255,255,.9)';
    ctx.beginPath(); ctx.arc(s.x - 2, s.y - 2, (o.r || 6.5) * 0.38, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // floaters
  for (const f of g.floaters) {
    const s = toScreen(f.x, f.y, 90, view);
    if (s.behind) continue;
    const alpha = Math.min(1, (f.life - f.t) * 2.4, f.t * 6 + 0.2);
    ctx.globalAlpha = Math.max(0, alpha);
    const pop = 1 + 0.55 * Math.exp(-f.t * 9);
    ctx.font = `900 ${Math.round((f.big ? (portrait ? 17 : 21) : (portrait ? 12.5 : 14)) * pop)}px system-ui, sans-serif`;
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(10,14,10,0.9)'; ctx.lineJoin='round';
    ctx.strokeText(f.text, s.x, s.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, s.x, s.y);
  }
  ctx.globalAlpha = 1;
  // Off-screen quest target: edge arrow + distance (video maps guide by
  // direction, not by a banner you have to read).
  {
    const qt = AV.questTarget(g);
    if (qt) {
      const s = toScreen(qt.x, qt.y, 60, view);
      const off = s.behind || s.x < 34 || s.x > view.w - 34 || s.y < 90 || s.y > view.h - 120;
      if (off) {
        const cx = view.w / 2, cy = view.h / 2;
        let dx = s.x - cx, dy = s.y - cy;
        if (s.behind) { dx = -dx; dy = Math.abs(dy) + 40; }
        const m = Math.max(Math.abs(dx) / (cx - 44), Math.abs(dy) / (cy - 110), 1e-6);
        const ex = cx + dx / m, ey = cy + dy / m;
        const dist = Math.round(Math.hypot(qt.x - p.x, qt.y - p.y) / 10);
        ctx.save(); ctx.translate(ex, ey); ctx.rotate(Math.atan2(dy, dx));
        ctx.fillStyle = '#ffd166'; ctx.strokeStyle = 'rgba(43,26,12,.9)'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(17, 0); ctx.lineTo(-9, -11); ctx.lineTo(-4, 0); ctx.lineTo(-9, 11);
        ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
        ctx.font = '900 12px system-ui, sans-serif'; ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(10,14,10,.9)'; ctx.lineJoin = 'round';
        ctx.strokeText(`★${dist}m`, ex, ey + 26);
        ctx.fillStyle = '#ffd166'; ctx.fillText(`★${dist}m`, ex, ey + 26);
      }
    }
  }
  // night vignette / weather grade
  const night = Math.max(0, 0.34 - sunI * 0.24);
  if (night > 0.02) { ctx.fillStyle = `rgba(8,12,38,${night})`; ctx.fillRect(0, 0, view.w, view.h); }
  if (g.weather === 'rain') { ctx.fillStyle = 'rgba(70,100,140,0.10)'; ctx.fillRect(0, 0, view.w, view.h); }
};
AV.gradeAndWeather = () => {};
