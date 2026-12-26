import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/gltf-loader.min.js';
// ABSORB VALE — render.js
// WebGL world layer (Three.js r160, vendored MIT under game/vendor/):
// OrthographicCamera god view, real shadow-mapped sun, fog, day/night
// lighting, procedural low-poly hero with articulated joints, 379 entity
// models, 12 landmark buildings, 1500 instanced decor pieces, terrain
// heightfield with biome vertex colours, roads, ponds, border mountains.
// The 2D canvas above it draws HUD + floating attribute chips (projected
// from the same camera), so chips stay crisp at any zoom.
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
  if (!camera) return { x: g.cam.x, y: g.cam.y };
  const v = new THREE.Vector3((sx / view.w) * 2 - 1, -(sy2 / view.h) * 2 + 1, 0.5);
  v.unproject(camera);
  const dir = v.sub(camera.position).normalize();
  const planeY = H3(g.cam.x, g.cam.y);
  const t = Math.abs(dir.y) > 1e-5 ? (planeY - camera.position.y) / dir.y : 0;
  if (t < 0) return { x: g.cam.x, y: g.cam.y };
  return { x: (camera.position.x + dir.x * t) / S, y: (camera.position.z + dir.z * t) / S };
};;

// Deterministic rolling height (game units), flattened near roads/landmarks.
// Layered value-noise hills + carved river valley + raised rim.
const vnoise = (x, y) => {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const h = (a, b) => { const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n); };
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return h(xi, yi) * (1 - u) * (1 - v) + h(xi + 1, yi) * u * (1 - v) +
         h(xi, yi + 1) * (1 - u) * v + h(xi + 1, yi + 1) * u * v;
};
AV.fbm = (x, y) => vnoise(x, y) * 0.55 + vnoise(x * 2.3, y * 2.3) * 0.28 + vnoise(x * 5.1, y * 5.1) * 0.17;
AV.groundH = (x, y) => {
  let h = (AV.fbm(x * 0.00055, y * 0.00055) - 0.5) * 300
        + (AV.fbm(x * 0.0022 + 9, y * 0.0022) - 0.5) * 85;
  const b = AV.biomeAt(x, y).id;
  if (b === 'frost') h += 85; else if (b === 'ember') h += 55;
  else if (b === 'marsh') h -= 55; else if (b === 'pine') h += 30;
  const edge = Math.min(x, y, AV.WORLD.w - x, AV.WORLD.h - y);
  // Sink the heightfield toward the vale floor as it nears the boundary so
  // it slides UNDER the layered mountain ranges (the old rim lift towered
  // 130+ units over them as a smooth green wall). Fully damped at the world
  // edge (sea level), untouched 660+ units inside.
  if (edge < (AV.BOUND || 320) + 340) {
    const t = Math.max(0, Math.min(1, edge / ((AV.BOUND || 320) + 340)));
    const sm = t * t * (3 - 2 * t);
    h = h * (0.05 + 0.95 * Math.pow(sm, 1.5)) - (1 - sm) * 140;
  }
  const rv = AV.riverDist(x, y);
  if (rv < 330) { const t = Math.min(1, rv / 330); h = h * t - 58 * (1 - t); }
  const rd = AV.roadDist(x, y);
  if (rd < 300) h *= Math.max(0.10, (rd - 70) / 230);
  for (const l of AV.LANDMARKS) {
    const d = Math.hypot(l.x - x, l.y - y);
    if (d < 380) h *= Math.max(0.06, (d - 130) / 250);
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
const MODEL_FOR = { oak:'oak', deadtree:'deadtree', pine:'pine', stone:'rock', ore:'ore_mineral',
  crystal:'crystal', iceshard:'iceshard', shroom:'mushroom', herb:'herb', cactus:'cactus', clover:'clover',
  boar:'boar', wolf:'wolf', frostwolf:'frostwolf', marshbeast:'marshbeast', imp:'imp' };
// 15 regional bosses, each with its own model
const BOSS_MODEL = {
  'meadow-elite':'boar', 'meadow-boss':'triceratops', 'meadow-lord':'stegosaurus',
  'pine-elite':'wolf', 'pine-boss':'fox', 'pine-lord':'deer',
  'marsh-elite':'spider', 'marsh-boss':'snake', 'marsh-lord':'apatosaurus',
  'frost-elite':'frostwolf', 'frost-boss':'wolf', 'frost-lord':'yeti',
  'ember-elite':'demon', 'ember-boss':'orc', 'ember-lord':'trex' };
const BOSS_TINT = {
  'meadow-elite':'#a8e07a', 'meadow-boss':'#e8cf86', 'meadow-lord':'#8fe07a',
  'pine-elite':'#b7c8b0', 'pine-boss':'#f0a35a', 'pine-lord':'#d8c48f',
  'marsh-elite':'#7fc7a2', 'marsh-boss':'#7fd0a8', 'marsh-lord':'#6fc79a',
  'frost-elite':'#cfe8ff', 'frost-boss':'#d6ecff', 'frost-lord':'#eaf6ff',
  'ember-elite':'#ff8a6a', 'ember-boss':'#ffa050', 'ember-lord':'#ff7a4a' };
const MODEL_H = { hero:4.4, boar:3.4, wolf:3.1, frostwolf:3.4, marshbeast:2.4, imp:2.6, snake:2.8, spider:3.2, fox:3.2, deer:4.6,
  trex:5.4, triceratops:4.2, stegosaurus:4.4, velociraptor:3.4, apatosaurus:6.2, demon:3.4, orc:3.8, yeti:4.6,
  oak:6.4, pine:8.0, pine_snow:8.0, deadtree:7.2, rock:2.8, rock_moss:2.8, rock_snow:2.8, ore_mineral:3.2, mushroom:2.6, shroomlet:1.8,
  crystal:3.6, crystal2:3.4, iceshard:3.4, herb:2.2, cactus:3.2, clover:2.4, grass:1.8, bush:2.4, stump:2.0, flower:2.0, pebble:1.2, fern:1.9, column:6,
  lm_village:21, lm_tower:30, lm_lodge:16, lm_barrow:13, lm_shrine:20, lm_windmill:22, lm_arch:22, lm_forge:14, lm_dock:6, lm_boat:5, lm_chapel:26,
  cart:4.6, crate:2.4, barrel:2.8, village_house:18, village_house2:20, village_inn:22, village_well:5, village_market:5, mtn_a:24, mtn_b:24, mtn_c:24 };
function modelNameFor(e) {
  if (e.boss && e.bossId && BOSS_MODEL[e.bossId]) return BOSS_MODEL[e.bossId];
  const k = e.kind;
  let b = null;
  try { const bx = e.homeX !== undefined ? e.homeX : e.x, by = e.homeY !== undefined ? e.homeY : e.y; b = AV.biomeAt(bx, by).id; } catch (_) {}
  if (k === 'pine') return b === 'frost' ? 'pine_snow' : 'pine';
  if (k === 'stone') return b === 'frost' ? 'rock_snow' : (b === 'meadow' || b === 'marsh') ? 'rock_moss' : 'rock';
  return MODEL_FOR[k] || null;
}
// SkeletonUtils.clone lite: skinned models must clone by bone map
function cloneSkinned(source) {
  const sourceLookup = new Map(), cloneLookup = new Map();
  const clone = source.clone(true);
  const walk = (a, b) => { sourceLookup.set(b, a); cloneLookup.set(a, b); for (let i = 0; i < a.children.length; i++) walk(a.children[i], b.children[i]); };
  walk(source, clone);
  clone.traverse(node => {
    if (!node.isSkinnedMesh) return;
    const src = sourceLookup.get(node); if (!src) return;
    node.skeleton = src.skeleton.clone();
    node.bindMatrix.copy(src.bindMatrix);
    node.skeleton.bones = src.skeleton.bones.map(b => cloneLookup.get(b) || b);
    node.bind(node.skeleton, node.bindMatrix);
  });
  return clone;
}
function cloneModel(name, tint) {
  const t = modelTemplates[name]; if (!t) return null;
  const c = name === 'hero' ? t.scene : cloneSkinned(t.scene);
  c.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(c);
  const h = Math.max(0.001, box.max.y - box.min.y);
  const sc = (MODEL_H[name] || 5) / h;
  const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
  c.scale.setScalar(sc);
  c.position.set(name === 'hero' ? 0 : -cx * sc, -box.min.y * sc, name === 'hero' ? 0 : -cz * sc);
  const wrap = new THREE.Group(); wrap.add(c);
  wrap.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
    if (o.material && o.material.color) {
      o.material = o.material.clone(); const m = o.material;
      if (m.metalness !== undefined) { m.metalness = 0; m.roughness = 0.85; }
      if (!m.map) m.color.multiplyScalar(1.35); // brighten untextured Quaternius materials to match scene light
      if (tint) { m.color.lerp(new THREE.Color(tint), 0.5); if (m.emissive) m.emissive.set(tint).multiplyScalar(0.12); }
    } } });
  const clips = t.animations || [];
  if (clips.length && name !== 'hero') {
    const mixer = new THREE.AnimationMixer(c);
    const actions = {};
    for (const clip of clips) actions[clip.name] = mixer.clipAction(clip);
    const first = actions.idle || actions.walk || actions.run || actions.attack || actions[Object.keys(actions)[0]];
    if (first) first.play();
    wrap.userData.mixer = mixer; wrap.userData.actions = actions; wrap.userData.anim = first ? first.getClip().name : 'idle';
  }
  return wrap;
}
// bake static GLBs into one vertex-colored geometry for InstancedMesh
const _avgColCache = new WeakMap();
function _texAvgColor(map) {
  if (!map || !map.image) return null;
  if (_avgColCache.has(map)) return _avgColCache.get(map);
  try {
    const cv = document.createElement('canvas'); cv.width = cv.height = 1;
    const cx = cv.getContext('2d'); cx.drawImage(map.image, 0, 0, 1, 1);
    const d = cx.getImageData(0, 0, 1, 1).data;
    const c = new THREE.Color(); c.setRGB(d[0] / 255, d[1] / 255, d[2] / 255, THREE.SRGBColorSpace);
    _avgColCache.set(map, c); return c;
  } catch (e) { _avgColCache.set(map, null); return null; }
}
function bakedGeometry(name) {
  const t = modelTemplates[name]; if (!t) return null;
  t.scene.updateMatrixWorld(true);
  const P = [], N = [], C = [];
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, minZ = 1e9, maxZ = -1e9;
  t.scene.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    const mat = Array.isArray(o.material) ? o.material[0] : o.material;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    if (!g.attributes.normal) g.computeVertexNormals();
    const col = new THREE.Color(1, 1, 1);
    if (mat && mat.color) col.copy(mat.color);
    const ac = mat ? _texAvgColor(mat.map) : null; if (ac) col.multiply(ac);
    col.multiplyScalar(1.18);
    const pa = g.attributes.position.array, na = g.attributes.normal.array;
    const ca = g.attributes.color ? g.attributes.color.array : null, ci = g.attributes.color ? g.attributes.color.itemSize : 3;
    const n = g.attributes.position.count;
    for (let i = 0; i < n; i++) {
      const x = pa[i * 3], y = pa[i * 3 + 1], z = pa[i * 3 + 2];
      P.push(x, y, z); N.push(na[i * 3], na[i * 3 + 1], na[i * 3 + 2]);
      const cr = ca ? ca[i * ci] : 1, cg = ca ? ca[i * ci + 1] : 1, cb = ca ? ca[i * ci + 2] : 1;
      C.push(col.r * cr, col.g * cg, col.b * cb);
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    g.dispose();
  });
  if (!P.length) return null;
  const h = Math.max(0.001, maxY - minY), sc = 1 / h, cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  for (let i = 0; i < P.length; i += 3) { P[i] = (P[i] - cx) * sc; P[i + 1] = (P[i + 1] - minY) * sc; P[i + 2] = (P[i + 2] - cz) * sc; }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
  out.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N), 3));
  out.setAttribute('color', new THREE.BufferAttribute(new Float32Array(C), 3));
  out.computeBoundingSphere(); out.computeBoundingBox();
  return out;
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
      hero.add(heroGLB); hero.add(blobShadow(2.4, 0.20));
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
      const name = modelNameFor(e);
      if (!name || !modelTemplates[name]) continue;
      const m = buildEntity(e);
      m.position.copy(old.position); m.userData.dynamic = true; m.userData.entity = e;
      scene.remove(old); scene.add(m); entityMeshes.set(id, m);
    }
  }
  // landmarks: rebuild with real fantasy building models
  if (scene && landmarkMeshes.length) {
    for (let i = 0; i < landmarkMeshes.length; i++) {
      const old = landmarkMeshes[i]; const l = old.userData.landmark; if (!l) continue;
      const m = buildLandmark(l); m.userData.landmark = l; m.visible = old.visible;
      scene.remove(old); scene.add(m); landmarkMeshes[i] = m;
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
    renderer.shadowMap.autoUpdate = true;
    renderer.shadowMap.needsUpdate = true;
    renderer.setPixelRatio(Math.min(q.dpr, window.devicePixelRatio || 1));
    renderer.setSize(innerWidth, innerHeight, false);
    if (scene) scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  }
  if (sun) { sun.castShadow = q.shadow > 0; if (q.shadow) { sun.shadow.mapSize.set(q.shadow, q.shadow); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } }
  if (cloudGroup) cloudGroup.visible = false; // overhead clouds read as giant white boulders from the tilted camera
  window.__quality = q.name; window.__renderer = renderer; window.__scene = scene; window.__camera = camera; window.__THREE = THREE;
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
  const glbName = modelNameFor(e);
  if (glbName && modelTemplates[glbName]) {
    const tint = e.boss && e.bossId ? BOSS_TINT[e.bossId] : e.kind === 'clover' ? '#ffe066' : e.kind === 'deadtree' ? '#c09a78' : null;
    const model = cloneModel(glbName, tint);
    if (model) {
      if (e.beast) { model.rotation.y = Math.PI / 2; g.userData.beast = model; Object.assign(model.userData, { legs: [], head: model }); }
      g.add(model);
      g.add(blobShadow(e.boss ? 4.4 : e.beast ? 2.7 : 3.2, 0.20));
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

const LANDMARK_MODEL = {
  village: [['village_inn', -15.4, 7.2, 0.9, 0.42], ['village_house', -3.0, 16.7, 2.5, 0.44], ['village_house2', -12.0, -12.0, -0.7, 0.42], ['village_market', 10.9, -13.0, 2.8, 0.62], ['village_well', 7.2, 15.4, 0.2, 0.7]],
  tower: [['lm_tower', 0, 0, 0]],
  lodge: [['lm_lodge', 0, 0, 0.95]],
  barrow: [['lm_barrow', 0, 0, 0]],
  shrine: [['lm_shrine', 0, 0, 0]],
  windmill: [['lm_windmill', 0, 0, 0.95]],
  arch: [['lm_arch', 0, 0, 0]],
  forge: [['lm_forge', 0, 0, 0.8]],
  dock: [['lm_dock', 0, 0, 0.36], ['lm_boat', 6, 10, 0.9]],
  chapel: [['lm_chapel', 0, 0, 0]],
  crystal: [['crystal', 0, 0, 0, 2.6], ['crystal', 6, 2, 1.1, 1.7], ['crystal', -5.5, 4, 2.7, 1.45], ['crystal', 3, -6, 0.6, 1.3], ['crystal', -4, -5, 4, 1.15], ['crystal2', 8, -3, 0.4, 1.15], ['crystal2', -8, 0.5, 2, 1.0], ['iceshard', 0, 4, 0.3, 1.2]],
  stones: [['column', 10, 0, 0, 1.05], ['column', 7.07, 7.07, 0.6, 1.0], ['column', 0, 10, 1.2, 0.62], ['column', -7.07, 7.07, 0.3, 1.02], ['column', -10, 0, 2.0, 0.98], ['column', -7.07, -7.07, 0.9, 0.55], ['column', 0, -10, 1.6, 1.04], ['column', 7.07, -7.07, 2.4, 1.0], ['crystal', 0, 0, 0, 1.05]],
};
function tryModelLandmark(g, l) {
  const list = LANDMARK_MODEL[l.kind];
  if (!list || !list.every(m => modelTemplates[m[0]])) return false;
  for (const [name, x, z, ry, k] of list) {
    const m = cloneModel(name, null); if (!m) continue;
    if (k) m.scale.multiplyScalar(k);
    m.position.set(x, 0, z); m.rotation.y = ry || 0;
    g.add(m);
  }
  return true;
}
function buildLandmark(l) {
  const g = new THREE.Group();
  if (tryModelLandmark(g, l)) { const [lx, ly] = W2(l.x, l.y); g.position.set(lx, H3(l.x, l.y), ly); return g; }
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


// ---- Knight panoply chests --------------------------------------------
// The knight set (helmet / cuirass / pauldrons / gauntlets / greaves /
// longsword / kite shield / wine cape), split into eight self-built
// treasure chests scattered round the spawn camp. Generation flow mirrors
// the standalone knight viewer: Lathe/Extrude curved surfaces, Canvas
// procedural textures on PBR (MeshStandard) materials, a PMREM room
// environment for reflections, ACES tone mapping (set in drawWorld) and
// a warm/cool/gold three-point rig over the camp. Chests are moderate
// size (~half hero height) but gold-lit with a light beam + ground ring
// so they read from a far screenshot.
let knightChestMeshes = [];
const KC = (() => {
  let mats = null;
  const canvasTex = (size, draw, rx, ry) => {
    const c = document.createElement('canvas'); c.width = c.height = size;
    draw(c.getContext('2d'), size);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx || 1, ry || 1);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  };
  const rng = seed => { let s = seed; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; };
  const buildMats = () => {
    const r = rng(4242);
    const steelTex = canvasTex(256, (g, s) => {
      g.fillStyle = '#8d97a3'; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 900; i++) { // brushed grain
        g.strokeStyle = `rgba(${r() > .5 ? '225,235,245' : '70,80,92'},${0.05 + r() * 0.13})`;
        const y = r() * s; g.beginPath(); g.moveTo(0, y); g.lineTo(s, y + (r() - .5) * 6); g.stroke();
      }
      for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(60,66,74,${0.05 + r() * 0.1})`; g.beginPath(); g.arc(r() * s, r() * s, 2 + r() * 9, 0, 7); g.fill(); }
    }, 2, 2);
    const woodTex = canvasTex(256, (g, s) => {
      g.fillStyle = '#7c4f28'; g.fillRect(0, 0, s, s);
      for (let p = 0; p < 4; p++) { // planks
        g.fillStyle = ['#86582e', '#7a4e26', '#8d6034', '#744a24'][p];
        g.fillRect(0, p * s / 4, s, s / 4 - 3);
        for (let i = 0; i < 34; i++) { // grain
          g.strokeStyle = `rgba(46,26,10,${0.12 + r() * 0.25})`; g.lineWidth = 1 + r() * 1.6;
          const y = p * s / 4 + r() * s / 4; g.beginPath(); g.moveTo(0, y);
          g.bezierCurveTo(s * .3, y + (r() - .5) * 7, s * .7, y + (r() - .5) * 7, s, y); g.stroke();
        }
        g.fillStyle = 'rgba(30,16,6,.85)'; g.fillRect(0, (p + 1) * s / 4 - 3, s, 3);
      }
      for (let i = 0; i < 7; i++) { const x = r() * s, y = r() * s; g.strokeStyle = 'rgba(40,22,8,.7)'; g.beginPath(); g.ellipse(x, y, 5 + r() * 5, 3 + r() * 3, 0, 0, 7); g.stroke(); }
    }, 1, 1);
    const chainTex = canvasTex(128, (g, s) => {
      g.fillStyle = '#565e68'; g.fillRect(0, 0, s, s);
      g.strokeStyle = 'rgba(215,226,238,.75)'; g.lineWidth = 2;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        g.beginPath(); g.arc(x * 16 + (y % 2) * 8, y * 16, 6.5, 0, 7); g.stroke();
      }
    }, 3, 2);
    const clothTex = canvasTex(128, (g, s) => {
      g.fillStyle = '#6e1423'; g.fillRect(0, 0, s, s);
      for (let i = 0; i < s; i += 3) {
        g.fillStyle = i % 6 ? 'rgba(255,180,190,.06)' : 'rgba(20,0,6,.16)';
        g.fillRect(i, 0, 1.5, s); g.fillRect(0, i, s, 1.5);
      }
    }, 2, 2);
    const std = (o) => new THREE.MeshStandardMaterial(o);
    mats = {
      steel: std({ map: steelTex, color: '#c7d2dd', metalness: 0.92, roughness: 0.34, envMapIntensity: 1.15 }),
      steelBright: std({ map: steelTex, color: '#eef4fa', metalness: 0.95, roughness: 0.2, envMapIntensity: 1.35 }),
      steelDark: std({ map: steelTex, color: '#6d7681', metalness: 0.9, roughness: 0.46, envMapIntensity: 0.9 }),
      chain: std({ map: chainTex, color: '#aeb9c4', metalness: 0.85, roughness: 0.52, envMapIntensity: 0.8 }),
      bronze: std({ color: '#b08a4f', metalness: 0.95, roughness: 0.32, envMapIntensity: 1.2 }),
      gold: std({ color: '#e8b64c', metalness: 1, roughness: 0.24, envMapIntensity: 1.4, emissive: '#5a3405', emissiveIntensity: 0.55 }),
      wood: std({ map: woodTex, color: '#c99a68', metalness: 0.04, roughness: 0.82, envMapIntensity: 0.35 }),
      woodDark: std({ map: woodTex, color: '#8a6238', metalness: 0.04, roughness: 0.88, envMapIntensity: 0.3 }),
      leather: std({ color: '#5a3a22', metalness: 0.05, roughness: 0.9, envMapIntensity: 0.3 }),
      cloth: std({ map: clothTex, color: '#a52a3c', metalness: 0, roughness: 0.96, envMapIntensity: 0.25, side: THREE.DoubleSide }),
      plume: std({ color: '#b02334', metalness: 0, roughness: 0.92, envMapIntensity: 0.3 }),
      gem: std({ color: '#d81f3c', metalness: 0.2, roughness: 0.15, emissive: '#8a0a20', emissiveIntensity: 0.9, envMapIntensity: 1.5 }),
      dark: std({ color: '#14181d', metalness: 0.4, roughness: 0.8 }),
      glow: new THREE.MeshBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.92 }),
    };
    return mats;
  };
  const M = () => mats || buildMats();
  const mesh = (parent, geo, mat, x, y, z, sx, sy, sz, rx, ry, rz) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.scale.set(sx === undefined ? 1 : sx, sy === undefined ? 1 : sy, sz === undefined ? 1 : sz);
    m.rotation.set(rx || 0, ry || 0, rz || 0);
    m.castShadow = true; parent.add(m); return m;
  };
  const box = (p, mat, x, y, z, w, h, d, rx, ry, rz) => mesh(p, new THREE.BoxGeometry(1, 1, 1), mat, x, y, z, w, h, d, rx, ry, rz);
  const sph = (p, mat, x, y, z, rx, ry, rz) => mesh(p, new THREE.SphereGeometry(0.5, 18, 13), mat, x, y, z, rx * 2, ry * 2, rz * 2);
  const cyl = (p, mat, x, y, z, r0, r1, h, seg, rx, ry, rz) =>
    mesh(p, new THREE.CylinderGeometry(r0, r1, h, seg || 18), mat, x, y, z, 1, 1, 1, rx, ry, rz);
  const lathe = (p, mat, pts, seg) => {
    const v = pts.map(q => new THREE.Vector2(Math.max(0.001, q[0]), q[1]));
    return mesh(p, new THREE.LatheGeometry(v, seg || 26), mat);
  };
  const extrude = (p, mat, shape, depth, bevel) => {
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel !== false, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, curveSegments: 14 });
    geo.translate(0, 0, -depth / 2);
    return mesh(p, geo, mat);
  };
  const rivets = (p, mat, pts, s) => { for (const q of pts) sph(p, mat, q[0], q[1], q[2], s || 0.055, s || 0.055, s || 0.055); };

  // ---- the eight pieces, each a curved-surface build in its own right --
  const piece = id => {
    const m = M(), g = new THREE.Group();
    if (id === 'helmet') {
      lathe(g, m.steel, [[0.58, -0.52], [0.62, -0.18], [0.60, 0.18], [0.50, 0.52], [0.30, 0.76], [0.02, 0.86]]);
      cyl(g, m.chain, 0, -0.66, 0, 0.60, 0.70, 0.34, 22); // chainmail curtain
      mesh(g, new THREE.TorusGeometry(0.60, 0.055, 10, 28), m.bronze, 0, -0.46, 0, 1, 1, 1, Math.PI / 2);
      box(g, m.dark, 0, 0.14, 0.565, 0.62, 0.10, 0.08); // visor slit
      box(g, m.steelDark, 0, -0.14, 0.60, 0.10, 0.44, 0.07); // nasal guard
      for (let i = -2; i <= 2; i++) if (i) cyl(g, m.dark, i * 0.15, -0.30, 0.575, 0.032, 0.032, 0.06, 8, Math.PI / 2);
      const plumeShape = new THREE.Shape(); // extruded crest, front to back
      plumeShape.moveTo(-0.62, 0); plumeShape.quadraticCurveTo(-0.2, 0.52, 0.30, 0.46);
      plumeShape.quadraticCurveTo(0.66, 0.40, 0.62, 0.02); plumeShape.quadraticCurveTo(0, 0.20, -0.62, 0);
      const plume = extrude(g, m.plume, plumeShape, 0.13);
      plume.rotation.y = Math.PI / 2; plume.position.y = 0.72;
      rivets(g, m.bronze, [[-0.45, -0.46, 0.40], [0.45, -0.46, 0.40], [0, -0.46, 0.62]], 0.05);
    } else if (id === 'cuirass') {
      const body = lathe(g, m.steel, [[0.52, -0.78], [0.60, -0.42], [0.66, 0.02], [0.62, 0.42], [0.46, 0.72], [0.30, 0.84]]);
      body.scale.z = 0.74;
      box(g, m.steelBright, 0, 0.02, 0.47, 0.09, 1.30, 0.10); // central ridge
      mesh(g, new THREE.TorusGeometry(0.30, 0.06, 10, 24), m.bronze, 0, 0.84, 0, 1, 1, 0.74, Math.PI / 2);
      const belt = cyl(g, m.leather, 0, -0.66, 0, 0.565, 0.545, 0.20, 24); belt.scale.z = 0.76;
      box(g, m.gold, 0, -0.66, 0.44, 0.24, 0.17, 0.07);
      sph(g, m.gem, 0, 0.42, 0.52, 0.09, 0.11, 0.06);
      rivets(g, m.bronze, [[-0.42, 0.55, 0.36], [0.42, 0.55, 0.36], [-0.5, -0.1, 0.34], [0.5, -0.1, 0.34]], 0.05);
    } else if (id === 'pauldrons') {
      for (const s of [-1, 1]) {
        for (let i = 0; i < 4; i++) // layered lames stepping down the arm
          sph(g, i % 2 ? m.steelDark : m.steel, s * (0.34 + i * 0.13), 0.42 - i * 0.24, 0, 0.42 - i * 0.03, 0.30, 0.44 - i * 0.03);
        mesh(g, new THREE.TorusGeometry(0.34, 0.045, 8, 22), m.bronze, s * 0.38, 0.48, 0, 1, 1, 1, Math.PI / 2.4, 0, s * 0.5);
        rivets(g, m.bronze, [[s * 0.36, 0.62, 0.34], [s * 0.62, 0.30, 0.36], [s * 0.84, 0.02, 0.32]], 0.045);
      }
      box(g, m.leather, 0, 0.55, 0, 0.55, 0.14, 0.30);
    } else if (id === 'gauntlets') {
      for (const s of [-1, 1]) {
        const hand = new THREE.Group(); hand.position.x = s * 0.42; hand.rotation.z = s * -0.16; g.add(hand);
        cyl(hand, m.steelDark, 0, 0.62, 0, 0.30, 0.24, 0.52, 16); // flared cuff
        mesh(hand, new THREE.TorusGeometry(0.30, 0.04, 8, 20), m.bronze, 0, 0.88, 0, 1, 1, 1, Math.PI / 2);
        sph(hand, m.steel, 0, 0.08, 0, 0.27, 0.34, 0.20); // palm
        for (let f = 0; f < 4; f++) { // articulated fingers, two joints each
          const fx = -0.17 + f * 0.115, fl = 0.34 - Math.abs(f - 1.5) * 0.045;
          cyl(hand, m.steel, fx, -0.28, 0.02, 0.048, 0.042, fl, 8);
          cyl(hand, m.steelDark, fx, -0.28 - fl * 0.72, 0.07, 0.040, 0.032, fl * 0.62, 8, 0.5);
        }
        cyl(hand, m.steel, s * -0.27, -0.08, 0.08, 0.055, 0.045, 0.34, 8, 0.4, 0, s * 0.65); // thumb
        rivets(hand, m.bronze, [[-0.16, 0.30, 0.20], [0.16, 0.30, 0.20], [0, 0.08, 0.24]], 0.04);
      }
    } else if (id === 'boots') {
      for (const s of [-1, 1]) {
        const leg = new THREE.Group(); leg.position.x = s * 0.34; g.add(leg);
        lathe(leg, m.steel, [[0.20, -0.28], [0.24, 0.10], [0.27, 0.52], [0.30, 0.82]]);
        sph(leg, m.steelBright, 0, 0.86, 0.05, 0.24, 0.22, 0.24); // knee cop
        box(leg, m.steelDark, 0, -0.52, 0.16, 0.36, 0.30, 0.72); // foot
        mesh(leg, new THREE.ConeGeometry(0.17, 0.55, 12), m.steel, 0, -0.54, 0.72, 1, 1, 1, Math.PI / 2); // pointed toe
        box(leg, m.leather, 0, -0.70, 0.22, 0.40, 0.09, 1.05); // sole
        mesh(leg, new THREE.TorusGeometry(0.295, 0.04, 8, 20), m.bronze, 0, 0.80, 0, 1, 1, 1, Math.PI / 2);
        box(leg, m.steelBright, 0, 0.28, 0.245, 0.07, 0.85, 0.06); // shin ridge
      }
    } else if (id === 'sword') {
      const bladeShape = new THREE.Shape();
      bladeShape.moveTo(-0.11, -0.55); bladeShape.lineTo(0.11, -0.55); bladeShape.lineTo(0.085, 0.72);
      bladeShape.lineTo(0, 1.08); bladeShape.lineTo(-0.085, 0.72); bladeShape.closePath();
      extrude(g, m.steelBright, bladeShape, 0.045);
      box(g, m.steelDark, 0, 0.08, 0.045, 0.035, 1.18, 0.02); // fuller
      box(g, m.steelDark, 0, 0.08, -0.045, 0.035, 1.18, 0.02);
      for (const s of [-1, 1]) { // swept bronze guard
        box(g, m.bronze, s * 0.24, -0.60, 0, 0.42, 0.09, 0.13, 0, 0, s * -0.28);
        sph(g, m.bronze, s * 0.44, -0.66, 0, 0.075, 0.075, 0.075);
      }
      box(g, m.bronze, 0, -0.58, 0, 0.20, 0.14, 0.17);
      cyl(g, m.leather, 0, -0.82, 0, 0.065, 0.075, 0.38, 12);
      for (let i = 0; i < 3; i++) mesh(g, new THREE.TorusGeometry(0.072, 0.016, 6, 14), m.bronze, 0, -0.70 - i * 0.12, 0, 1, 1, 1, Math.PI / 2);
      sph(g, m.bronze, 0, -1.08, 0, 0.115, 0.115, 0.115);
      mesh(g, new THREE.OctahedronGeometry(0.075), m.gem, 0, -1.08, 0.10);
      g.rotation.z = 0.10;
    } else if (id === 'shield') {
      const shape = new THREE.Shape(); // kite shield
      shape.moveTo(-0.58, 0.72); shape.quadraticCurveTo(0, 0.88, 0.58, 0.72);
      shape.quadraticCurveTo(0.64, 0.05, 0.44, -0.48); shape.quadraticCurveTo(0.24, -0.86, 0, -1.02);
      shape.quadraticCurveTo(-0.24, -0.86, -0.44, -0.48); shape.quadraticCurveTo(-0.64, 0.05, -0.58, 0.72);
      const rim = extrude(g, m.bronze, shape, 0.07); rim.scale.set(1.07, 1.05, 1); rim.position.z = -0.045;
      extrude(g, m.steel, shape, 0.09);
      box(g, m.cloth, 0, 0.02, 0.085, 0.30, 1.52, 0.05); // wine cross
      box(g, m.cloth, 0, 0.34, 0.085, 1.02, 0.30, 0.05);
      sph(g, m.gold, 0, 0.34, 0.14, 0.15, 0.15, 0.09); // boss
      rivets(g, m.bronze, [[-0.5, 0.66, 0.09], [0.5, 0.66, 0.09], [-0.55, 0.05, 0.09], [0.55, 0.05, 0.09], [0, -0.88, 0.09]], 0.05);
    } else if (id === 'cape') {
      const geo = new THREE.PlaneGeometry(1.55, 2.05, 14, 10);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) { // cloth drape: belly + hem wave
        const x = pos.getX(i), y = pos.getY(i);
        pos.setZ(i, 0.34 * (1 - Math.pow(x / 0.78, 2)) + Math.sin(x * 5.2) * 0.05 * (0.6 - y * 0.4));
      }
      geo.computeVertexNormals();
      mesh(g, geo, m.cloth, 0, -0.08, 0);
      box(g, m.gold, 0, 1.02, 0.16, 1.30, 0.10, 0.08); // clasp bar
      sph(g, m.gold, -0.62, 1.02, 0.20, 0.11, 0.11, 0.11);
      sph(g, m.gold, 0.62, 1.02, 0.20, 0.11, 0.11, 0.11);
      sph(g, m.gem, 0, 1.02, 0.24, 0.09, 0.11, 0.06);
      box(g, m.gold, 0, -1.06, 0.30, 1.42, 0.07, 0.05); // hem trim
    }
    return g;
  };

  // ---- self-built treasure chest: arc lid, iron bands, lock, rivets ---
  const chest = def => {
    const m = M(), g = new THREE.Group();
    const W = 3.4, D = 2.25, bodyH = 1.5;
    // ground ring + soft shadow disc: conspicuous from far, still small
    const ring = mesh(g, new THREE.TorusGeometry(2.65, 0.10, 8, 40),
      new THREE.MeshBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.85 }),
      0, 0.10, 0, 1, 1, 1, Math.PI / 2);
    ring.castShadow = false;
    const disc = mesh(g, new THREE.CircleGeometry(2.35, 32),
      new THREE.MeshBasicMaterial({ color: '#1c2a16', transparent: true, opacity: 0.34 }),
      0, 0.05, 0, 1, 1, 1, -Math.PI / 2);
    disc.castShadow = false;
    box(g, m.wood, 0, bodyH / 2 + 0.12, 0, W, bodyH, D); // body
    box(g, m.woodDark, 0, 0.16, 0, W + 0.18, 0.30, D + 0.18); // plinth trim
    box(g, m.woodDark, 0, bodyH + 0.16, 0, W + 0.18, 0.24, D + 0.18); // top rim
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) // corner brackets
      box(g, m.steelDark, sx * (W / 2 - 0.02), bodyH / 2 + 0.12, sz * (D / 2 - 0.02), 0.30, bodyH + 0.06, 0.30);
    for (const bx of [-1.12, 0, 1.12]) { // vertical iron bands, front + back
      box(g, m.steelDark, bx, bodyH / 2 + 0.12, D / 2 + 0.035, 0.30, bodyH, 0.07);
      box(g, m.steelDark, bx, bodyH / 2 + 0.12, -D / 2 - 0.035, 0.30, bodyH, 0.07);
    }
    box(g, m.steelDark, 0, 0.52, D / 2 + 0.04, W, 0.20, 0.07); // waist band
    // arc lid on a rear hinge pivot: five planks following the curve
    const lid = new THREE.Group(); lid.position.set(0, bodyH + 0.26, -D / 2); g.add(lid);
    const R = 1.32;
    for (let i = 0; i < 5; i++) {
      const a = (i / 4 - 0.5) * 1.72; // -49..49 degrees
      const plank = box(lid, i % 2 ? m.woodDark : m.wood, 0, Math.cos(a) * R - R + 0.62, D / 2 + Math.sin(a) * R,
        W + 0.10, 0.20, 0.62, a, 0, 0);
      plank.castShadow = true;
    }
    for (const bx of [-1.12, 0, 1.12]) for (let i = 0; i < 5; i++) { // lid bands follow arc
      const a = (i / 4 - 0.5) * 1.72;
      box(lid, m.steelDark, bx, Math.cos(a) * R - R + 0.74, D / 2 + Math.sin(a) * R, 0.30, 0.10, 0.64, a, 0, 0);
    }
    for (const sx of [-1, 1]) { // lid end cheeks
      const cheekShape = new THREE.Shape();
      cheekShape.moveTo(-D / 2, 0); cheekShape.quadraticCurveTo(0, 1.05, D / 2, 0); cheekShape.lineTo(-D / 2, 0);
      const cheek = extrude(lid, m.woodDark, cheekShape, 0.12);
      cheek.rotation.y = Math.PI / 2; cheek.position.set(sx * (W / 2 - 0.02), 0.02, D / 2);
    }
    // lock plate, shackle, keyhole
    box(g, m.gold, 0, bodyH + 0.05, D / 2 + 0.10, 0.62, 0.78, 0.13);
    mesh(g, new THREE.TorusGeometry(0.21, 0.055, 8, 18), m.steelBright, 0, bodyH + 0.48, D / 2 + 0.12);
    cyl(g, m.dark, 0, bodyH + 0.12, D / 2 + 0.18, 0.085, 0.085, 0.06, 12, Math.PI / 2);
    box(g, m.dark, 0, bodyH - 0.08, D / 2 + 0.18, 0.09, 0.24, 0.06);
    const rivetPts = [];
    for (const bx of [-1.12, 0, 1.12]) for (const ry of [0.42, 0.92, 1.42]) rivetPts.push([bx, ry, D / 2 + 0.09]);
    rivets(g, m.bronze, rivetPts, 0.052);
    // inner gold glow + light beam
    const glowPlane = box(g, m.glow, 0, bodyH + 0.30, 0, W - 0.45, 0.10, D - 0.45);
    glowPlane.castShadow = false;
    const beam = mesh(g, new THREE.CylinderGeometry(0.62, 1.02, 6.8, 18, 1, true),
      new THREE.MeshBasicMaterial({ color: '#ffcf6e', transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      0, bodyH + 3.9, 0);
    beam.castShadow = false;
    const pc = piece(def.id);
    pc.position.y = bodyH + 1.55;
    g.add(pc);
    lid.rotation.x = -0.38; // ajar: piece peeks out, readable in a far shot
    return { grp: g, lid, piece: pc, beam, ring, glowPlane, def, baseY: bodyH + 1.55 };
  };

  const buildAll = (scene, camp) => {
    knightChestMeshes = [];
    // PMREM room environment: bright window panels in a dark room, the
    // same reflection source as the standalone knight viewer.
    try {
      const env = new THREE.Scene();
      env.background = new THREE.Color(0x1a1d22);
      const panel = (color, x, y, z, w, h, ry) => {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
          new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
        p.position.set(x, y, z); p.rotation.y = ry; env.add(p);
      };
      panel(0xfff3d8, -6, 5, -4, 7, 5, Math.PI / 3);   // warm key window
      panel(0xbcd6ff, 7, 4, 2, 6, 4, -Math.PI / 2);    // cool fill
      panel(0xffd166, 0, 8, 7, 8, 3, Math.PI);         // gold rim strip
      panel(0x3a4a3a, 0, -4, 0, 16, 16, 0);            // ground bounce
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(env, 0.06).texture;
      pmrem.dispose();
    } catch (e) { /* PBR still lit by sun + three-point rig */ }
    // Three-point rig over the camp (key / fill / rim), short range so
    // only the chests and the menu hero pick it up.
    const cx = camp.x * S, cz = camp.y * S, cy = H3(camp.x, camp.y);
    const key = new THREE.PointLight(0xffe2b0, 1500, 105, 2); key.position.set(cx - 26, cy + 24, cz + 30);
    const fill = new THREE.PointLight(0xbcd6ff, 650, 105, 2); fill.position.set(cx + 32, cy + 15, cz + 18);
    const rim = new THREE.PointLight(0xffc45e, 950, 105, 2); rim.position.set(cx + 4, cy + 20, cz - 34);
    scene.add(key, fill, rim);
    for (const def of (AV.KNIGHT_CHESTS || [])) {
      const c = chest(def);
      c.grp.position.set(def.x * S, H3(def.x, def.y) + 0.06, def.y * S);
      c.grp.scale.setScalar(1.45); // moderate, but reads from a far shot
      c.grp.rotation.y = Math.atan2(camp.x - def.x, camp.y - def.y); // face camp
      scene.add(c.grp);
      knightChestMeshes.push(c);
    }
    window.__knightChests = knightChestMeshes.length;
  };

  const animate = (g, t) => {
    for (let i = 0; i < knightChestMeshes.length; i++) {
      const c = knightChestMeshes[i];
      const st = g.knightChests && g.knightChests[i];
      const openT = st ? st.openT : 0;
      const ease = 1 - Math.pow(1 - openT, 3);
      c.lid.rotation.x = -0.38 - ease * 1.55;
      const taken = Math.max(0, (openT - 0.68) / 0.32);
      c.piece.position.y = c.baseY + Math.sin(t * 1.7 + i * 1.3) * 0.13 + ease * 1.15;
      c.piece.rotation.y = t * 0.55 + i * 0.8;
      const sc = Math.max(0.001, 1.38 * (1 - taken));
      c.piece.scale.setScalar(sc);
      c.piece.visible = taken < 1;
      c.beam.material.opacity = 0.13 * (1 - ease) * (0.85 + Math.sin(t * 2.4 + i) * 0.15);
      c.beam.visible = openT < 0.98;
      c.ring.material.opacity = (0.62 + Math.sin(t * 2.8 + i * 1.7) * 0.28) * (1 - ease * 0.75);
      c.glowPlane.material.opacity = 0.92 * (1 - ease * 0.85);
    }
  };
  return { buildAll, animate };
})();


function* buildScene(g) {
  if (window.AV_MODELS) { window.__load && window.__load(0.03, '📦 Loading models…'); while (!modelsReady) yield; }
  scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xcfe8ff, 260, 1600); // near enough to haze the far ranges, far enough to keep gameplay crisp
  hemi = new THREE.HemisphereLight(0xcfe6ff, 0x5a7d4a, 0.85); scene.add(hemi);
  sun = new THREE.DirectionalLight(0xfff2d8, 1.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(QUALITY[qLevel].shadow || 1024, QUALITY[qLevel].shadow || 1024); sun.castShadow = QUALITY[qLevel].shadow > 0;
  sun.shadow.camera.left = -75; sun.shadow.camera.right = 75;
  sun.shadow.camera.top = 75; sun.shadow.camera.bottom = -75;
  sun.shadow.camera.near = 10; sun.shadow.camera.far = 520;
  sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.22; sun.shadow.radius = 3;
  scene.add(sun); scene.add(sun.target);

  // ---- terrain: high-res heightfield, blended biome colours (no hard
  // rectangle borders), field patches, slope rock, sandy river banks ----
  const segX = qLevel === 0 ? 64 : 208, segY = qLevel === 0 ? 48 : 152;
  const tg = new THREE.PlaneGeometry(AV.WORLD.w * S, AV.WORLD.h * S, segX, segY);
  tg.rotateX(-Math.PI / 2);
  const pos = tg.attributes.position, colors = new Float32Array(pos.count * 3);
  const cTmp = new THREE.Color(), cTmp2 = new THREE.Color(), cRock = new THREE.Color('#7c7668'),
        cSand = new THREE.Color('#d9c28e'), cSnow = new THREE.Color('#f4fafd'),
        cFieldA = new THREE.Color('#93d363'), cFieldB = new THREE.Color('#e8cc66');
  const biomeColor = (wx, wy, out) => {
    // 5-tap blend across biome borders => soft ecological transitions
    out.set(0, 0, 0); let wsum = 0;
    for (const [ox, oy, w] of [[0,0,2],[-190,0,1],[190,0,1],[0,-190,1],[0,190,1]]) {
      const b = AV.biomeAt(wx + ox, wy + oy);
      const n = AV.fbm((wx + ox) * 0.0016, (wy + oy) * 0.0016);
      cTmp2.set(b.ground).lerp(new THREE.Color(b.ground2), n * 0.9);
      cTmp2.lerp(new THREE.Color(b.dark), Math.max(0, AV.fbm(wx * 0.004 + 31, wy * 0.004) - 0.62) * 1.4);
      out.r += cTmp2.r * w; out.g += cTmp2.g * w; out.b += cTmp2.b * w; wsum += w;
    }
    out.r /= wsum; out.g /= wsum; out.b /= wsum;
    return out;
  };
  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i) / S + AV.WORLD.w / 2, wy = pos.getZ(i) / S + AV.WORLD.h / 2;
    const h = AV.groundH(wx, wy);
    pos.setY(i, h * S);
    biomeColor(wx, wy, cTmp);
    // patchwork fields on meadow lowland (cell noise, rotated feel via fbm warp)
    const cell = AV.fbm(wx * 0.00085 + 7, wy * 0.00085);
    if (AV.biomeAt(wx, wy).id === 'meadow' && Math.abs(h) < 70 && cell > 0.60)
      cTmp.lerp(cFieldA, 0.10);
    // slope -> exposed rock; height -> snow dusting
    const slope = Math.abs(AV.groundH(wx + 55, wy) - h) + Math.abs(AV.groundH(wx, wy + 55) - h);
    if (slope > 145) cTmp.lerp(cRock, Math.min(0.75, (slope - 145) / 90));
    if (h > 215 && AV.biomeAt(wx, wy).id !== 'meadow') cTmp.lerp(cSnow, Math.min(0.8, (h - 215) / 160));
    // sandy banks along the river, dirt shoulder under roads
    const rv = AV.riverDist(wx, wy);
    if (rv < 150) cTmp.lerp(cSand, (1 - rv / 150) * 0.75);
    const rd = AV.roadDist(wx, wy);
    if (rd < 86) cTmp.lerp(new THREE.Color('#b99a62'), (1 - rd / 86) * 0.6);
    colors[i * 3] = cTmp.r; colors[i * 3 + 1] = cTmp.g; colors[i * 3 + 2] = cTmp.b;
  }
  tg.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  tg.computeVertexNormals();
  const groundTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const c = cv.getContext('2d'); c.fillStyle = '#ffffff'; c.fillRect(0, 0, 256, 256);
    const rr3 = AV.makeRng(777);
    for (let i = 0; i < 5200; i++) { // grass-blade speckle, two tones + rare flower dot
      const r = rr3();
      c.fillStyle = r > 0.97 ? 'rgba(255,240,180,0.5)' : r > 0.5 ? 'rgba(0,40,0,0.13)' : 'rgba(255,255,240,0.10)';
      c.fillRect(rr3() * 256, rr3() * 256, 1.6, 3.4); }
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(120, 88); return t; })();
  const terrain = new THREE.Mesh(tg, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, map: groundTex }));
  terrain.position.set(AV.WORLD.w * S / 2, 0, AV.WORLD.h * S / 2);
  terrain.receiveShadow = true;
  terrain.userData.dynamic = true; // huge mesh centered on world origin: must never be distance-culled
  scene.add(terrain);

  yield;
  // ---- roads: smooth Catmull-Rom ribbons hugging terrain (curved like a
  // real map, not straight box segments), cobble texture, dark shoulder ----
  const roadTex = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const c = cv.getContext('2d');
    c.fillStyle = '#c9a86a'; c.fillRect(0, 0, 256, 256);
    const rr2 = AV.makeRng(4242);
    for (let i = 0; i < 900; i++) {
      c.fillStyle = ['#b8945a','#dbbc7e','#a8834e','#e6cc96'][(rr2() * 4) | 0];
      c.beginPath(); c.ellipse(rr2() * 256, rr2() * 256, 2 + rr2() * 7, 1.5 + rr2() * 4, rr2() * 3, 0, 7); c.fill();
    }
    for (let i = 0; i < 130; i++) {
      const x = 18 + rr2() * 220, y = rr2() * 256, r = 4 + rr2() * 8;
      c.fillStyle = ['#b8a888','#cabd9c','#a39478'][(rr2() * 3) | 0];
      c.beginPath(); c.ellipse(x, y, r, r * 0.72, rr2() * 3, 0, 7); c.fill();
      c.strokeStyle = 'rgba(90,70,40,.45)'; c.lineWidth = 1.4; c.stroke();
      c.fillStyle = 'rgba(255,255,255,.20)';
      c.beginPath(); c.ellipse(x - r * 0.3, y - r * 0.3, r * 0.4, r * 0.25, 0, 0, 7); c.fill();
    }
    c.fillStyle = 'rgba(120,90,50,.35)';
    c.fillRect(62, 0, 16, 256); c.fillRect(178, 0, 16, 256);
    c.fillStyle = '#8d7a56'; c.fillRect(0, 0, 12, 256); c.fillRect(244, 0, 12, 256);
    c.fillStyle = '#6e5c3e';
    for (let y = 0; y < 256; y += 22) { c.fillRect(0, y, 12, 3); c.fillRect(244, y + 11, 12, 3); }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  })();
  const ribbon = (pts, width, yOff, mat, uvScale, clipRiver) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, 'catmullrom', 0.35);
    const n = Math.max(24, Math.floor(curve.getLength() / 55));
    const verts = [], uvs = [], idx = [];
    let prevRow = -1;
    for (let i = 0; i <= n; i++) {
      const t = i / n, p = curve.getPoint(t), tan = curve.getTangent(t);
      if (clipRiver && AV.riverDist(p.x, p.y) < 132) { prevRow = -1; continue; } // bridge deck carries the road across
      const nx = -tan.y, ny = tan.x;
      const row = verts.length / 3;
      for (const side of [-1, 1]) {
        const x = p.x + nx * width / 2 * side, y = p.y + ny * width / 2 * side;
        verts.push(x * S, H3(x, y) + yOff, y * S);
        uvs.push(side < 0 ? 0 : 1, t * curve.getLength() / (uvScale || 150));
      }
      if (prevRow >= 0) idx.push(prevRow, prevRow + 1, row, prevRow + 1, row + 1, row);
      prevRow = row;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };
  const shoulderMat = new THREE.MeshLambertMaterial({ color: '#8a6f45' });
  const roadMat = new THREE.MeshLambertMaterial({ map: roadTex });
  for (const road of AV.ROADS) {
    ribbon(road, 118, 0.30, shoulderMat, 150, true);
    ribbon(road, 96, 0.48, roadMat, 150, true);
  }
  yield;
  // ---- river: animated water ribbon in the carved valley + bridges ----
  const riverTex = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const c = cv.getContext('2d');
    c.fillStyle = '#2e7fa8'; c.fillRect(0, 0, 256, 256);
    const rr4 = AV.makeRng(99);
    for (let i = 0; i < 260; i++) {
      c.strokeStyle = rr4() > 0.5 ? 'rgba(190,235,255,0.35)' : 'rgba(20,80,120,0.35)';
      c.lineWidth = 1.5 + rr4() * 2.5;
      const x = rr4() * 256, y = rr4() * 256, l = 18 + rr4() * 46;
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 5, y + l / 2, x, y + l); c.stroke();
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  })();
  window.__riverTex = riverTex;
  const riverMat = new THREE.MeshLambertMaterial({ map: riverTex, transparent: true, opacity: 0.92, emissive: '#0d3550' });
  waterMats = [riverMat];
  ribbon(AV.RIVER, 150, 0.92, riverMat, 190);
  // bridges: deck sits on the bank height (flush ramps meet the road), the
  // road ribbon is clipped over the water so nothing clips through the planks
  {
    const segInt = (a, b, c2, d) => {
      const r = [b[0] - a[0], b[1] - a[1]], s2 = [d[0] - c2[0], d[1] - c2[1]];
      const den = r[0] * s2[1] - r[1] * s2[0]; if (!den) return null;
      const t = ((c2[0] - a[0]) * s2[1] - (c2[1] - a[1]) * s2[0]) / den;
      const u = ((c2[0] - a[0]) * r[1] - (c2[1] - a[1]) * r[0]) / den;
      return (t >= 0 && t <= 1 && u >= 0 && u <= 1) ? [a[0] + r[0] * t, a[1] + r[1] * t, Math.atan2(r[1], r[0])] : null;
    };
    let bridges = 0;
    for (const road of AV.ROADS) for (let i = 0; i + 1 < road.length; i++)
      for (let j = 0; j + 1 < AV.RIVER.length; j++) {
        const hit = segInt(road[i], road[i + 1], AV.RIVER[j], AV.RIVER[j + 1]);
        if (!hit) continue;
        bridges++;
        const dx = Math.cos(hit[2]), dy = Math.sin(hit[2]);
        const bankY = Math.max(H3(hit[0] + dx * 160, hit[1] + dy * 160), H3(hit[0] - dx * 160, hit[1] - dy * 160));
        const deckY = Math.max(bankY + 0.52, H3(hit[0], hit[1]) + 0.92 + 0.34);
        const grp = new THREE.Group();
        for (let k = -5; k <= 5; k++) {
          const arch = 0.26 * (1 - Math.abs(k) / 5.5);
          part(grp, GEO.box, k % 2 ? '#9a6b3d' : '#b07c44', k * 3.1, arch, 0, 3.0, 0.55, 12.6);
        }
        for (const sgn of [-1, 1]) { // two-step ramps down to road level
          part(grp, GEO.box, '#9a6b3d', sgn * 17.3, -0.20, 0, 3.2, 0.5, 12.6);
          part(grp, GEO.box, '#8a5f38', sgn * 19.9, -0.44, 0, 3.2, 0.5, 12.6);
        }
        for (const pz of [-5.95, 5.95]) {
          part(grp, GEO.box, '#7a5230', 0, 2.32, pz, 32, 0.5, 0.5); // handrail
          for (let px = -15; px <= 15; px += 5) {
            const arch = 0.26 * (1 - Math.abs(px / 3.1) / 5.5);
            part(grp, GEO.box, '#6b4a2e', px, 1.15 + arch * 0.6, pz, 0.5, 2.4, 0.5);
          }
        }
        for (const px of [-10, 10]) for (const pz of [-4.5, 4.5])
          part(grp, GEO.cyl, '#5a3a22', px, -2.9, pz, 1.0, 8.6, 1.0); // piers into the riverbed
        grp.position.set(hit[0] * S, deckY, hit[1] * S);
        grp.rotation.y = -hit[2];
        scene.add(grp);
      }
    window.__bridges = bridges;
  }
  yield;
  // ponds with sandy shore ring + reeds
  for (const p of g.world.ponds) {
    const shore = new THREE.Mesh(new THREE.CircleGeometry(1, 26),
      new THREE.MeshLambertMaterial({ color: p.ice ? '#e8f4fa' : '#d9c28e' }));
    shore.rotation.x = -Math.PI / 2;
    shore.scale.set(p.rx * S * 1.14, p.ry * S * 1.14, 1);
    shore.position.set(p.x * S, H3(p.x, p.y) + 0.26, p.y * S);
    shore.receiveShadow = true; scene.add(shore);
    const m = new THREE.MeshLambertMaterial({ color: p.ice ? '#cfeaf6' : '#3f8fb5', transparent: true, opacity: p.ice ? 0.94 : 0.84, emissive: p.ice ? '#274b5e' : '#123c50' });
    waterMats.push(m);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 26), m);
    disc.rotation.x = -Math.PI / 2;
    disc.scale.set(p.rx * S, p.ry * S, 1);
    disc.position.set(p.x * S, H3(p.x, p.y) + 0.42, p.y * S);
    disc.receiveShadow = true;
    scene.add(disc);
  }
  yield;
  // ---- background forest + cliffs + grass: instanced, clustered by noise
  // (normal game maps are dense; empty lawn was the biggest tell) ----
  {
    const frng = AV.makeRng(31337);
    const treePts = [], rockPts = [], grassPts = [];
    const clear = (x, y, roadD) => AV.roadDist(x, y) > roadD && AV.riverDist(x, y) > 125 &&
      AV.LANDMARKS.every(l => Math.hypot(l.x - x, l.y - y) > 300) &&
      (AV.KNIGHT_CHESTS || []).every(c => Math.hypot(c.x - x, c.y - y) > 165) &&
      x > AV.BOUND + 40 && y > AV.BOUND + 40 && x < AV.WORLD.w - AV.BOUND - 40 && y < AV.WORLD.h - AV.BOUND - 40 &&
      !AV.CLIFFS.some(c => Math.hypot(c.x - x, c.y - y) < c.r + 120) &&
      !g.world.ponds.some(p => Math.hypot((x - p.x) / p.rx, (y - p.y) / p.ry) < 1.25);
    let guard = 0;
    const treeTarget = qLevel === 0 ? 260 : 1450;
    while (treePts.length < treeTarget && guard++ < treeTarget * 14) {
      const x = 365 + frng() * (AV.WORLD.w - 730), y = 365 + frng() * (AV.WORLD.h - 730);
      const b = AV.biomeAt(x, y).id;
      const density = { pine: 0.92, meadow: 0.42, marsh: 0.5, frost: 0.55, ember: 0.16 }[b];
      if (AV.fbm(x * 0.0011 + 53, y * 0.0011) < 1 - density) continue; // forest clusters, clearings between
      if (!clear(x, y, 125)) continue;
      if (treePts.some(p => Math.hypot(p[0] - x, p[1] - y) < 60)) continue;
      treePts.push([x, y, b, 0.75 + frng() * 0.85, frng()]);
    }
    guard = 0;
    while (rockPts.length < (qLevel === 0 ? 70 : 300) && guard++ < 6000) {
      const x = 365 + frng() * (AV.WORLD.w - 730), y = 365 + frng() * (AV.WORLD.h - 730);
      if (!clear(x, y, 85)) continue;
      rockPts.push([x, y, 0.6 + frng() * 2.4, frng()]);
    }
    guard = 0;
    const grassTarget = qLevel === 0 ? 460 : 2500;
    while (grassPts.length < grassTarget && guard++ < 6500) {
      const cx = 365 + frng() * (AV.WORLD.w - 730), cy = 365 + frng() * (AV.WORLD.h - 730);
      if (AV.roadDist(cx, cy) < 96 || AV.riverDist(cx, cy) < 112) continue;
      if (g.world.ponds.some(p => Math.hypot((cx - p.x) / (p.rx + 60), (cy - p.y) / (p.ry + 60)) < 1)) continue;
      if (AV.LANDMARKS.some(l => Math.hypot(l.x - cx, l.y - cy) < 240)) continue;
      const dens = { pine: 0.78, meadow: 0.62, marsh: 0.66, frost: 0.58, ember: 0.34 }[AV.biomeAt(cx, cy).id] || 0.6;
      if (AV.fbm(cx * 0.0021 + 29, cy * 0.0021) < 1 - dens * 0.78) continue; // open lawns between tufts
      const n = 3 + ((frng() * 4) | 0), hue = frng();
      for (let k = 0; k < n; k++) {
        const a = frng() * 6.283, d = 5 + frng() * 30;
        const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
        if (AV.roadDist(x, y) < 70 || AV.riverDist(x, y) < 88) continue;
        if (AV.CLIFFS.some(c => Math.hypot(c.x - x, c.y - y) < c.r + 115)) continue;
        grassPts.push([x, y, 0.45 + frng() * 0.62, Math.max(0, Math.min(1, hue + (frng() - 0.5) * 0.06))]);
      }
    }
    const dummy2 = new THREE.Object3D(), col = new THREE.Color();
    // instanced trees/rocks/grass by biome (oak/pine/cedar/dead)
    const baked = {};
    const geoOf = n => { if (!(n in baked)) baked[n] = bakedGeometry(n); return baked[n]; };
    const instMat = new THREE.MeshLambertMaterial({ color: '#ffffff', vertexColors: true });
    const treeBuckets = {};
    for (const t of treePts) {
      const [x, y, b, sc, hue] = t;
      const kind = b === 'frost' ? 'pine_snow' : b === 'ember' ? 'deadtree' : b === 'pine' ? (hue > 0.74 ? 'oak' : 'pine') : b === 'marsh' ? (hue > 0.66 ? 'deadtree' : 'oak') : (hue > 0.9 ? 'pine' : 'oak');
      (treeBuckets[kind] = treeBuckets[kind] || []).push(t);
    }
    const treeTint = { pine: '#eef7ea', pine_snow: '#f2faff', oak: '#f4fce8', deadtree: '#f5ead8' };
    for (const [kind, pts] of Object.entries(treeBuckets)) {
      const geo = geoOf(kind); if (!geo) continue;
      const inst = new THREE.InstancedMesh(geo, instMat, pts.length);
      pts.forEach(([x, y, b, sc, hue], i) => {
        const k = 5.2 + sc * 3.6; // bigger trees: scenery reads at the right scale vs the hero
        dummy2.position.set(x * S, H3(x, y) - 0.15, y * S);
        dummy2.scale.set(k, k, k);
        dummy2.rotation.set(0, hue * 6.28, 0);
        dummy2.updateMatrix(); inst.setMatrixAt(i, dummy2.matrix);
        col.set(treeTint[kind] || '#ffffff').offsetHSL((hue - 0.5) * 0.02, (hue - 0.5) * 0.08, (hue - 0.5) * 0.06);
        inst.setColorAt(i, col);
      });
      inst.castShadow = qLevel > 0; inst.receiveShadow = false;
      inst.computeBoundingSphere(); scene.add(inst);
    }
    const rockGeo = geoOf('rock');
    if (rockGeo) {
      const rockI = new THREE.InstancedMesh(rockGeo, instMat, rockPts.length);
      rockPts.forEach(([x, y, sc, hue], i) => {
        dummy2.position.set(x * S, H3(x, y) - 0.3, y * S);
        const k = 2.8 + sc * 2.4;
        dummy2.scale.set(k * 1.15, k, k * 1.1);
        dummy2.rotation.set(0, hue * 6.28, 0);
        dummy2.updateMatrix(); rockI.setMatrixAt(i, dummy2.matrix);
        col.set('#ffffff').offsetHSL(0, 0, (hue - 0.5) * 0.12); rockI.setColorAt(i, col);
      });
      rockI.castShadow = qLevel > 0; rockI.receiveShadow = true; rockI.computeBoundingSphere(); scene.add(rockI);
    }
    const grassGeo = geoOf('grass');
    if (grassGeo) {
      const grassI = new THREE.InstancedMesh(grassGeo, instMat, grassPts.length);
      grassPts.forEach(([x, y, sc, hue], i) => {
        dummy2.position.set(x * S, H3(x, y) - 0.1, y * S);
        const k = 1.5 + sc * 1.3;
        dummy2.scale.set(k, k, k);
        dummy2.rotation.set(0, hue * 6.28, 0);
        dummy2.updateMatrix(); grassI.setMatrixAt(i, dummy2.matrix);
        const b = AV.biomeAt(x, y).id;
        col.set(b === 'frost' ? '#dcecf2' : b === 'ember' ? '#d8b480' : '#dcf2c8').offsetHSL((hue - 0.5) * 0.03, 0, (hue - 0.5) * 0.1);
        grassI.setColorAt(i, col);
      });
      grassI.computeBoundingSphere(); scene.add(grassI);
    }
    window.__forest = treePts.length;
  }
  yield;
  // landmark plazas: cobbled disc + fence ring + crates/barrels
  for (const l of AV.LANDMARKS) {
    const plaza = new THREE.Mesh(new THREE.CircleGeometry(13.5, 32),
      new THREE.MeshLambertMaterial({ map: roadTex, color: '#e8dcc2' }));
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.set(l.x * S, H3(l.x, l.y) + 0.34, l.y * S);
    plaza.receiveShadow = true; scene.add(plaza);
    const frng2 = AV.makeRng(l.x + l.y);
    for (let k = 0; k < 7; k++) {
      const a = frng2() * 6.28, d = 15 + frng2() * 7;
      const px = l.x + Math.cos(a) * d * 10, py = l.y + Math.sin(a) * d * 10;
      if (AV.roadDist(px, py) < 80) continue;
      if (modelTemplates.crate) {
        const crate = cloneModel('crate'); crate.position.set(px * S, H3(px, py), py * S);
        crate.rotation.y = frng2() * 3; crate.scale.multiplyScalar(0.85 + frng2() * 0.3); scene.add(crate);
      } else {
        const crate = part(scene, GEO.box, k % 2 ? '#a8763e' : '#8a5a33', px * S, H3(px, py) + 1.5, py * S, 3, 3, 3);
        crate.rotation.y = frng2() * 3;
      }
      if (modelTemplates.barrel) {
        const barrel = cloneModel('barrel'); barrel.position.set((px + 42) * S, H3(px + 42, py), py * S);
        barrel.rotation.y = frng2() * 3; barrel.scale.multiplyScalar(0.9 + frng2() * 0.25); scene.add(barrel);
      } else {
        const barrel = part(scene, GEO.cyl, '#7a5230', (px + 42) * S, H3(px + 42, py) + 1.7, py * S, 2.4, 3.4, 2.4);
        barrel.castShadow = true;
      }
    }
  }
  yield;
  KC.buildAll(scene, AV.SPAWN_CAMP || { x: 820, y: 2500 });
  yield;
  const rng = AV.makeRng(777);
  // ---- Natural boundary ranges: layered, noise-displaced mountain ridges
  // wrapping all four sides of the vale (no flat cliff wall, no bare cones).
  // Each side is a ribbon heightfield: 11 cross-section rows climb from a
  // grassy foothill toe inside the play clamp, through scrub and stratified
  // rock, to snow-dusted summits and two far silhouette ranges whose vertex
  // colours are pre-faded toward sky blue (baked aerial perspective), so the
  // horizon reads as ridge behind ridge dissolving into haze. Pine forest
  // and boulders are instanced onto the slopes up to the vegetation line.
  window.__springFx = [];
  {
    const B = AV.BOUND || 320, W = AV.WORLD.w, Hh = AV.WORLD.h;
    const mrng = AV.makeRng(20261227);
    // cross-section: [outward game units from the boundary line, base height
    // in three units, aerial-perspective fade toward sky blue]
    const ROWS = [
      [-150, -7, 0], [-70, -2.5, 0], [-18, 1.6, 0], [34, 7, 0.02],
      [92, 15, 0.05], [152, 25, 0.10], [218, 36, 0.17], [300, 47, 0.27],
      [410, 58, 0.40], [560, 70, 0.55], [760, 82, 0.70],
    ];
    const cGrass = new THREE.Color('#55883c'), cGrassDry = new THREE.Color('#8aa653'),
      cScrub = new THREE.Color('#5f7340'), cRockD = new THREE.Color('#59503f'),
      cRockL = new THREE.Color('#8f8672'), cRockWarm = new THREE.Color('#8a6f56'),
      cSnow = new THREE.Color('#f4f9fc'), cAerial = new THREE.Color('#bcd6ec');
    const mtnTrees = [], mtnRocks = []; // {x,z (three units), y height, k scale, hue, snow}
    // Ridge height at (side, distance along side, row): long undulation +
    // crag noise + occasional summits on the high rows.
    const ridgeH = (si, t, ri) => {
      const base = ROWS[ri][1];
      if (ri < 2) return base;
      const n1 = AV.fbm(t * 0.0011 + si * 17.3, ri * 3.7 + si * 5.1);
      const n2 = AV.fbm(t * 0.0042 + si * 29.7, ri * 7.9 + si * 2.3);
      const peak = Math.pow(Math.max(0, AV.fbm(t * 0.0016 + si * 41.2, 9.4 + ri * 1.3) - 0.42) / 0.58, 1.6);
      const h = base * (0.60 + n1 * 0.66) + (n2 - 0.5) * (2.4 + ri * 1.6)
        + peak * (ri >= 4 ? (ri - 3) * 4.4 : 0);
      return Math.max(base * 0.36, h);
    };
    // World position (game units) of a ribbon vertex; lateral + along-track
    // noise breaks the grid so spurs and gullies wander like real ranges.
    const sidePt = (si, t, ri) => {
      let s = ROWS[ri][0];
      if (ri >= 2) s += (AV.fbm(t * 0.0028 + si * 13.1, ri * 11.7) - 0.5) * 58;
      const tt = ri >= 2 ? t + (AV.fbm(t * 0.0035 + si * 7.9, ri * 5.3) - 0.5) * 30 : t;
      if (si === 0) return [B - s, B + tt];
      if (si === 1) return [W - B + s, Hh - B - tt];
      if (si === 2) return [B + tt, B - s];
      return [W - B - tt, Hh - B + s];
    };
    const sideLen = si => (si < 2 ? Hh - 2 * B : W - 2 * B);
    const _c = new THREE.Color();
    const mtnColor = (si, t, ri, h, gx, gy, out) => {
      const n = AV.fbm(t * 0.006 + si * 7.7, ri * 4.3 + h * 0.05);
      const nBig = AV.fbm(t * 0.0013 + si * 3.1, ri * 1.7);
      const biome = AV.biomeAt(Math.max(0, Math.min(W - 1, gx)), Math.max(0, Math.min(Hh - 1, gy))).id;
      // vegetation / snow lines wander with noise and biome (frost side is
      // snowier, ember side warmer bare rock, marsh side greener)
      let veg = 17.5 + (nBig - 0.5) * 10, snowLine = 53 + (nBig - 0.5) * 12;
      if (biome === 'frost') { veg -= 6; snowLine -= 14; }
      else if (biome === 'ember') { veg -= 4; snowLine += 9; }
      else if (biome === 'marsh' || biome === 'meadow') { veg += 2.5; }
      if (h < veg) {
        out.copy(cGrass).lerp(cGrassDry, n * 0.85);
        const scrubT = Math.max(0, (h - (veg - 5)) / 5);
        out.lerp(cScrub, scrubT * 0.75);
      } else {
        const band = 0.5 + 0.5 * Math.sin(h * 0.82 + n * 4.5); // strata
        out.copy(cRockD).lerp(cRockL, band * 0.5 + n * 0.35);
        if (biome === 'ember') out.lerp(cRockWarm, 0.45);
        out.lerp(cScrub, Math.max(0, 1 - (h - veg) / 6) * 0.4); // scree fringe
      }
      if (h > snowLine)
        out.lerp(cSnow, Math.min(1, (h - snowLine) / 9) * (0.5 + 0.5 * n));
      out.lerp(cAerial, ROWS[ri][2]); // far ranges dissolve into haze
      const shade = 0.92 + n * 0.16;
      out.r *= shade; out.g *= shade; out.b *= shade;
      return out;
    };
    const posArr = [], colArr = [];
    const pushV = (gx, gy, h, col) => {
      posArr.push(gx * S, h, gy * S);
      colArr.push(col.r, col.g, col.b);
    };
    for (let si = 0; si < 4; si++) {
      const len = sideLen(si), ext = 640, step = 46;
      const cols = Math.ceil((len + ext * 2) / step) + 1;
      // vertex grid [col][row] so neighbouring quads share displaced verts
      const grid = [];
      for (let ci = 0; ci < cols; ci++) {
        const t = -ext + ci * step, colVerts = [];
        for (let ri = 0; ri < ROWS.length; ri++) {
          const [gx, gy] = sidePt(si, t, ri);
          let h = ridgeH(si, t, ri);
          // corner massifs: ranges swell where they wrap the corners
          const cornerD = Math.min(Math.abs(t), Math.abs(t - len));
          if (ri >= 3 && cornerD < 420) h *= 1 + (1 - cornerD / 420) * 0.22;
          colVerts.push([gx, gy, h, t]);
        }
        grid.push(colVerts);
      }
      for (let ci = 0; ci < cols - 1; ci++) {
        for (let ri = 0; ri < ROWS.length - 1; ri++) {
          const a = grid[ci][ri], b = grid[ci + 1][ri], c = grid[ci + 1][ri + 1], d = grid[ci][ri + 1];
          const ft = 0.92 + (((Math.sin(ci * 127.1 + ri * 311.7 + si * 74.7) * 43758.5453) % 1) + 1) % 1 * 0.16;
          const ca = mtnColor(si, a[3], ri, a[2], a[0], a[1], new THREE.Color()).multiplyScalar(ft);
          const cb = mtnColor(si, b[3], ri, b[2], b[0], b[1], new THREE.Color()).multiplyScalar(ft);
          const cc = mtnColor(si, c[3], ri + 1, c[2], c[0], c[1], new THREE.Color()).multiplyScalar(ft);
          const cd = mtnColor(si, d[3], ri + 1, d[2], d[0], d[1], new THREE.Color()).multiplyScalar(ft);
          // alternate diagonal so facets don't stripe along the range
          if ((ci + ri) % 2) { pushV(...a.slice(0, 3), ca); pushV(...b.slice(0, 3), cb); pushV(...c.slice(0, 3), cc);
                               pushV(...a.slice(0, 3), ca); pushV(...c.slice(0, 3), cc); pushV(...d.slice(0, 3), cd); }
          else { pushV(...a.slice(0, 3), ca); pushV(...b.slice(0, 3), cb); pushV(...d.slice(0, 3), cd);
                 pushV(...b.slice(0, 3), cb); pushV(...c.slice(0, 3), cc); pushV(...d.slice(0, 3), cd); }
        }
      }
    }
    const mtnGeo = new THREE.BufferGeometry();
    mtnGeo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
    mtnGeo.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3));
    mtnGeo.computeVertexNormals();
    const mtnMesh = new THREE.Mesh(mtnGeo,
      new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }));
    mtnMesh.castShadow = true; mtnMesh.receiveShadow = true;
    mtnMesh.userData.dynamic = true;
    scene.add(mtnMesh);

    // Slope dressing: pines below the vegetation line, boulders above it,
    // sampled from the same ridge function so they sit on the surface.
    const treeTarget = qLevel === 0 ? 340 : 980, rockTarget = qLevel === 0 ? 150 : 430;
    let guard = 0;
    while (mtnTrees.length < treeTarget && guard++ < treeTarget * 16) {
      const si = (mrng() * 4) | 0, len = sideLen(si);
      const t = -160 + mrng() * (len + 320);
      const ri = 2 + Math.floor(Math.pow(mrng(), 1.35) * 4); // rows 2..5, denser low
      const [gx, gy] = sidePt(si, t, ri);
      const h = ridgeH(si, t, ri);
      const biome = AV.biomeAt(Math.max(0, Math.min(W - 1, gx)), Math.max(0, Math.min(Hh - 1, gy))).id;
      const veg = biome === 'frost' ? 11.5 : biome === 'ember' ? 12.5 : 19;
      if (h > veg || h < 0.4) continue;
      if (AV.fbm(gx * 0.0016 + 71, gy * 0.0016) < 0.34) continue; // forest clumps + clearings
      mtnTrees.push({ x: gx * S, z: gy * S, y: h - 0.35, k: 3.1 + mrng() * 3.3,
        hue: mrng(), snow: biome === 'frost', fade: ROWS[ri][2] });
    }
    guard = 0;
    while (mtnRocks.length < rockTarget && guard++ < rockTarget * 16) {
      const si = (mrng() * 4) | 0, len = sideLen(si);
      const t = -120 + mrng() * (len + 240);
      const ri = 3 + Math.floor(mrng() * 5); // rows 3..7
      const [gx, gy] = sidePt(si, t, ri);
      const h = ridgeH(si, t, ri);
      if (h < 3.5) continue;
      mtnRocks.push({ x: gx * S, z: gy * S, y: h - 1.15, k: 1.4 + mrng() * 2.4,
        hue: mrng(), fade: ROWS[ri][2] });
    }

    // Far sea plane around the whole vale (outside the mountain ring)
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(16000, 16000),
      new THREE.MeshLambertMaterial({ color: '#5b93c4' }));
    sea.rotation.x = -Math.PI / 2; sea.position.set(W * S / 2, -13, Hh * S / 2);
    scene.add(sea);

    // Interior cliff massifs: noise-displaced polar heightfields with grassy
    // or snowy tops, stratified rock flanks and trees on the shoulders —
    // the same language as the boundary ranges, not bare grey cylinders.
    const cliffPos = [], cliffCol = [];
    for (const c of (AV.CLIFFS || [])) {
      const isSnow = AV.biomeAt(c.x, c.y).id === 'frost';
      const Hc = (c.h || 24) * 0.8, baseY = H3(c.x, c.y) - 0.4;
      const seed = c.x * 0.013 + c.y * 0.007;
      const RF = [0, 0.24, 0.45, 0.64, 0.81, 0.95, 1.08, 1.22];
      const HF = [1, 0.98, 0.91, 0.77, 0.56, 0.31, 0.11, -0.07];
      const SECT = 34, rings = [];
      for (let ri = 0; ri < RF.length; ri++) {
        const ring = [];
        for (let si2 = 0; si2 < SECT; si2++) {
          const a = (si2 / SECT) * Math.PI * 2;
          const wob = ri === 0 ? 0 : (AV.fbm(Math.cos(a) * 1.9 + seed, Math.sin(a) * 1.9 + ri * 2.6) - 0.5) * 0.52;
          const r = c.r * RF[ri] * (1 + wob);
          const spur = AV.fbm(Math.cos(a) * 2.7 + seed * 3, Math.sin(a) * 2.7 + ri * 1.4);
          let h = Hc * HF[ri] + (ri === 0 || ri === RF.length - 1 ? 0 : (spur - 0.5) * Hc * 0.44);
          ring.push([c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, baseY + h, a, spur]);
        }
        rings.push(ring);
      }
      const cliffColor = (ri, v, out) => {
        const hf = HF[ri], n = v[4];
        if (hf > 0.72) { // top: meadow grass or snowfield, patchy
          out.copy(isSnow ? cSnow : cGrass).lerp(isSnow ? cRockL : cGrassDry, n * (isSnow ? 0.35 : 0.7));
          out.lerp(cRockL, Math.max(0, n - 0.56) * 1.15); // exposed rock patches on the top
          if (!isSnow) out.lerp(cScrub, Math.max(0, 0.85 - hf) * 1.6);
        } else if (hf > 0.2) { // rock flank with strata + scrub ledges
          const band = 0.5 + 0.5 * Math.sin(v[2] * 0.9 + n * 4);
          out.copy(cRockD).lerp(cRockL, band * 0.5 + n * 0.35);
          out.lerp(isSnow ? cSnow : cScrub, Math.max(0, n - 0.58) * (isSnow ? 0.45 : 1.1));
        } else { // foot: scrubby apron blending into the vale floor
          out.copy(cScrub).lerp(cGrass, n * 0.8);
          out.lerp(cRockL, Math.max(0, n - 0.66) * 1.4);
        }
        const shade = 0.92 + n * 0.16;
        out.r *= shade; out.g *= shade; out.b *= shade;
        return out;
      };
      const pushC = (v, col) => { cliffPos.push(v[0] * S, v[2], v[1] * S); cliffCol.push(col.r, col.g, col.b); };
      for (let ri = 0; ri < RF.length - 1; ri++) {
        for (let si2 = 0; si2 < SECT; si2++) {
          const sj = (si2 + 1) % SECT;
          const a = rings[ri][si2], b = rings[ri][sj], cc = rings[ri + 1][sj], d = rings[ri + 1][si2];
          const ft2 = 0.92 + (((Math.sin(si2 * 157.3 + ri * 269.5 + seed * 91.7) * 28001.8384) % 1) + 1) % 1 * 0.16;
          const ca = cliffColor(ri, a, new THREE.Color()).multiplyScalar(ft2), cb = cliffColor(ri, b, new THREE.Color()).multiplyScalar(ft2);
          const ccc = cliffColor(ri + 1, cc, new THREE.Color()).multiplyScalar(ft2), cd = cliffColor(ri + 1, d, new THREE.Color()).multiplyScalar(ft2);
          if ((si2 + ri) % 2) { pushC(a, ca); pushC(b, cb); pushC(cc, ccc); pushC(a, ca); pushC(cc, ccc); pushC(d, cd); }
          else { pushC(a, ca); pushC(b, cb); pushC(d, cd); pushC(b, cb); pushC(cc, ccc); pushC(d, cd); }
        }
      }
      // shoulder + summit trees and boulders (visual only; collision circle
      // in systems.js still guards the whole massif)
      const nTrees = qLevel === 0 ? 9 : 26;
      for (let k = 0; k < nTrees; k++) {
        const ri = 1 + ((mrng() * 4) | 0), si2 = (mrng() * SECT) | 0;
        const v = rings[ri][si2];
        mtnTrees.push({ x: v[0] * S, z: v[1] * S, y: v[2] - 0.35, k: 2.7 + mrng() * 2.6,
          hue: mrng(), snow: isSnow, fade: 0 });
      }
      for (let k = 0; k < (qLevel === 0 ? 4 : 11); k++) {
        const ri = 3 + ((mrng() * 3) | 0), si2 = (mrng() * SECT) | 0;
        const v = rings[ri][si2];
        mtnRocks.push({ x: v[0] * S, z: v[1] * S, y: v[2] - 0.5, k: 1.3 + mrng() * 2.2,
          hue: mrng(), fade: 0 });
      }
    }
    if (cliffPos.length) {
      const cliffGeo = new THREE.BufferGeometry();
      cliffGeo.setAttribute('position', new THREE.Float32BufferAttribute(cliffPos, 3));
      cliffGeo.setAttribute('color', new THREE.Float32BufferAttribute(cliffCol, 3));
      cliffGeo.computeVertexNormals();
      const cliffMesh = new THREE.Mesh(cliffGeo,
        new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }));
      cliffMesh.castShadow = true; cliffMesh.receiveShadow = true;
      cliffMesh.userData.dynamic = true;
      scene.add(cliffMesh);
    }

    // One instanced draw each for all mountain pines / snow pines / boulders
    const dummyM = new THREE.Object3D(), colM = new THREE.Color();
    const instMatM = new THREE.MeshLambertMaterial({ color: '#ffffff', vertexColors: true });
    const buildInst = (pts, geoName, fallbackGeo, fallbackMat) => {
      if (!pts.length) return null;
      const geo = bakedGeometry(geoName);
      const inst = new THREE.InstancedMesh(geo || fallbackGeo, geo ? instMatM : fallbackMat, pts.length);
      pts.forEach((p, i) => {
        dummyM.position.set(p.x, p.y, p.z);
        dummyM.scale.set(p.k, p.k * (0.9 + p.hue * 0.3), p.k);
        dummyM.rotation.set(0, p.hue * 6.283, 0);
        dummyM.updateMatrix(); inst.setMatrixAt(i, dummyM.matrix);
        colM.set('#ffffff').offsetHSL((p.hue - 0.5) * 0.02, 0, (p.hue - 0.5) * 0.07);
        colM.lerp(cAerial, (p.fade || 0) * 0.55);
        inst.setColorAt(i, colM);
      });
      inst.castShadow = qLevel > 0; inst.receiveShadow = false;
      inst.computeBoundingSphere(); scene.add(inst);
      return inst;
    };
    const pineI = buildInst(mtnTrees.filter(p => !p.snow), 'pine', GEO.cone, MAT('#2f6b3a'));
    const snowPineI = buildInst(mtnTrees.filter(p => p.snow), 'pine_snow', GEO.cone, MAT('#7fae9d'));
    const rockI2 = buildInst(mtnRocks, 'rock', GEO.dod, MAT('#8d97a3'));
    window.__mtnInsts = [mtnMesh, pineI, snowPineI, rockI2].filter(Boolean);
    window.__mtnStats = { trees: mtnTrees.length, rocks: mtnRocks.length, tris: posArr.length / 9 };

    // Circular healing springs (circle + fountain water column + rings + rising drops)
    const rimMat = new THREE.MeshLambertMaterial({ color: '#eef3f8' });
    const apronMat = new THREE.MeshLambertMaterial({ color: '#d7d1c1' });
    const waterMat = new THREE.MeshLambertMaterial({ color: '#2ee6b8', emissive: '#17b890', emissiveIntensity: 0.65 });
    const colMat = new THREE.MeshLambertMaterial({ color: '#d9fbff', emissive: '#5de8e0', emissiveIntensity: 0.45, transparent: true, opacity: 0.84 });
    const dropMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.88 });
    const rippleGeo = new THREE.RingGeometry(0.86, 1.0, 36);
    for (const sp of (AV.HEAL_SPRINGS || [])) {
      const R = sp.r * S, gy = H3(sp.x, sp.y);
      const grp = new THREE.Group();
      const rim = new THREE.Mesh(new THREE.TorusGeometry(R * 0.94, R * 0.075, 10, 40), rimMat);
      rim.rotation.x = Math.PI / 2; rim.position.y = 0.5; rim.castShadow = true; rim.receiveShadow = true; grp.add(rim);
      const water = new THREE.Mesh(new THREE.CircleGeometry(R * 0.88, 36), waterMat);
      water.rotation.x = -Math.PI / 2; water.position.y = 0.32; grp.add(water);
      // centre fountain stone + water jet
      const base = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.15, R * 0.19, 1.7, 14), rimMat);
      base.position.y = 0.85; base.castShadow = true; grp.add(base);
      const jetH = R * 0.88;
      const jet = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.06, R * 0.12, jetH, 12), colMat);
      jet.position.y = 1.5 + jetH / 2; grp.add(jet);
      const crown = new THREE.Mesh(new THREE.SphereGeometry(R * 0.14, 12, 10), colMat);
      crown.position.y = 1.6 + jetH; grp.add(crown);
      const rip1 = new THREE.Mesh(rippleGeo, new THREE.MeshBasicMaterial({ color: '#eafffb', transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
      const rip2 = new THREE.Mesh(rippleGeo, new THREE.MeshBasicMaterial({ color: '#eafffb', transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
      rip1.rotation.x = rip2.rotation.x = -Math.PI / 2; rip1.position.y = rip2.position.y = 0.38;
      grp.add(rip1); grp.add(rip2);
      const drops = [];
      for (let k = 0; k < 10; k++) {
        const dm = new THREE.Mesh(new THREE.SphereGeometry(0.3, 6, 5), dropMat);
        grp.add(dm); drops.push(dm);
      }
      grp.position.set(sp.x * S, gy, sp.y * S);
      scene.add(grp);
      window.__springFx.push({ grp, rip1, rip2, drops, jet, crown, R, jetH, seed: sp.x * 0.01 });
    }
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
  const decorBaked = {};
  const decorGeo = n => { if (!(n in decorBaked)) decorBaked[n] = bakedGeometry(n); return decorBaked[n]; };
  const decorInstMat = new THREE.MeshLambertMaterial({ color: '#ffffff', vertexColors: true });
  const DECOR_GLB = { grass:['grass', 2.2], flower:['flower', 2.0], bush:['bush', 4.8], rock:['rock', 3.8], shroomlet:['shroomlet', 1.8], stump:['stump', 2.8], fern:['fern', 2.4], pebble:['pebble', 1.2] };
  for (const [kindKey, list] of Object.entries(byKind)) { const kind = kindKey.split('|')[0];
    const gdef = DECOR_GLB[kind]; const ggeo = gdef ? decorGeo(gdef[0]) : null;
    if (ggeo) {
      const inst = new THREE.InstancedMesh(ggeo, decorInstMat, list.length);
      list.forEach((d, i) => {
        const k = gdef[1] * d.s;
        dummy.position.set(d.x * S, H3(d.x, d.y) - 0.08, d.y * S);
        dummy.scale.set(k, k, k);
        dummy.rotation.set(0, (d.seed % 6.28), 0);
        dummy.updateMatrix(); inst.setMatrixAt(i, dummy.matrix);
      });
      inst.castShadow = qLevel > 0 && (kind === 'bush' || kind === 'rock' || kind === 'stump'); inst.receiveShadow = false; inst.computeBoundingSphere();
      scene.add(inst); decorMeshes.push(inst);
      continue;
    }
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
    inst.castShadow = qLevel > 0 && (kind === 'bush' || kind === 'rock' || kind === 'stump'); inst.receiveShadow = false; inst.computeBoundingSphere();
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
    if (modelTemplates.cart) {
      const m = cloneModel('cart'); m.rotation.y = Math.PI / 2; grp.add(m);
      grp.userData.wheels = [];
    } else {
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
    }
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
    part(grp, GEO.box, '#9aa5b2', -7, 6.5, 0, 2.8, 13, 2.8);
    part(grp, GEO.box, '#9aa5b2', 7, 6.5, 0, 2.8, 13, 2.8);
    part(grp, GEO.box, '#6b7682', -7, 13.4, 0, 3.4, 1.2, 3.4);
    part(grp, GEO.box, '#6b7682', 7, 13.4, 0, 3.4, 1.2, 3.4);
    const barrier = new THREE.Mesh(GEO.box,
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false }));
    barrier.scale.set(12, 11, 0.5); barrier.position.y = 5.5;
    // iron bars + gold padlock mounted as children of barrier so visible toggle hides them together
    for (let b = -5; b <= 5; b += 2) {
      const bar = new THREE.Mesh(GEO.box, new THREE.MeshLambertMaterial({ color: '#4b5563' }));
      bar.scale.set(0.14, 1.0, 0.24); bar.position.set(b / 12, 0, 0); barrier.add(bar);
    }
    for (const yy of [-0.32, 0.32]) {
      const cross = new THREE.Mesh(GEO.box, new THREE.MeshLambertMaterial({ color: '#374151' }));
      cross.scale.set(0.96, 0.07, 0.32); cross.position.set(0, yy, 0); barrier.add(cross);
    }
    const lockBody = new THREE.Mesh(GEO.box, new THREE.MeshLambertMaterial({ color: '#f5b82e', emissive: '#5a3a00', emissiveIntensity: 0.25 }));
    lockBody.scale.set(0.24, 0.20, 0.45); lockBody.position.set(0, 0, 0.35); barrier.add(lockBody);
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
// ---- Orbit weapon 3D models (Butcher Hero orbiting arsenal) ----
let orbitMeshes = [null, null, null, null], orbitBuiltFor = ['', '', '', ''];
const buildOrbitWeaponMesh = (type, qColor) => {
  const grp = new THREE.Group();
  const mat = c => new THREE.MeshLambertMaterial({ color: c });
  const glow = c => new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: 0.7 });
  const box = (w, h, d, x, y, z, m) => {
    const ms = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    ms.position.set(x, y, z); ms.castShadow = true; grp.add(ms); return ms;
  };
  const cone = (r, h, x, y, m) => {
    const t = new THREE.Mesh(new THREE.ConeGeometry(r, h, 4), m);
    t.rotation.y = Math.PI / 4; t.position.set(x, y, 0); t.castShadow = true; grp.add(t); return t;
  };
  const wood = mat('#6b4423'), woodDark = mat('#4a2e18'), gold = mat('#e7b64a'),
        steel = mat('#c7d3e0'), steelLight = mat('#eef4fb'), dark = mat('#48525f'), gem = glow(qColor || '#e8eef5');
  if (type === 'pierce') { // Sword
    box(0.46, 2.5, 0.14, 0, 0.52, 0, steel);
    box(0.14, 2.4, 0.16, 0, 0.52, 0, steelLight);
    cone(0.32, 0.85, 0, 2.15, steel).scale.set(1, 1, 0.3);
    box(1.3, 0.24, 0.3, 0, -0.82, 0, gold);          // crossguard
    box(0.26, 0.26, 0.4, 0, -0.82, 0, gem);          // gem
    box(0.22, 0.85, 0.22, 0, -1.32, 0, woodDark);    // grip
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 6), gold); pom.position.set(0, -1.84, 0); grp.add(pom);
  } else if (type === 'smash') { // War hammer
    box(0.26, 3.2, 0.26, 0, -0.2, 0, wood);
    box(0.3, 0.16, 0.3, 0, 0.72, 0, gold);
    box(1.6, 0.98, 0.98, 0, 1.2, 0, steel);
    box(0.28, 1.1, 1.1, -0.82, 1.2, 0, dark);
    box(0.28, 1.1, 1.1, 0.82, 1.2, 0, dark);
    box(0.4, 0.38, 1.02, 0, 1.2, 0, gem);
    cone(0.2, 0.5, 0, 1.94, steel);
  } else { // Axe (cut)
    box(0.26, 3.3, 0.26, 0, -0.15, 0, wood);
    box(0.32, 0.18, 0.32, 0, -1.45, 0, gold);       // butt band
    box(0.5, 0.62, 0.46, 0, 1.28, 0, dark);         // socket
    box(0.28, 0.26, 0.52, 0, 1.28, 0, gem);
    for (const side of [-1, 1]) {
      const b1 = box(1.15, 1.0, 0.14, side * 0.7, 1.28, 0, steel);
      b1.rotation.z = side * 0.16;
      const b2 = box(0.34, 1.22, 0.16, side * 1.24, 1.22, 0, steelLight);
      b2.rotation.z = side * 0.3;
    }
    cone(0.16, 0.5, 0, 1.9, steel);
  }
  grp.scale.setScalar(0.82);
  return grp;
};
const updateOrbitWeapons3D = (g, heroScale) => {
  const p = g.player;
  if (!scene) return;
  const active = [];
  for (let i = 0; i < 4; i++) {
    const on = g.screen !== 'menu' && i < (p.unlockedSlots || 1) && p.equip && p.equip[i];
    if (on) active.push(i); else if (orbitMeshes[i]) orbitMeshes[i].visible = false;
  }
  const count = Math.max(1, active.length), R = 3.3 + Math.min(1.1, Math.max(0, (heroScale || 1) - 1) * 1.4);
  const hx = p.x * S, hz = p.y * S, hy = H3(p.x, p.y);
  active.forEach((i, k) => {
    const wid = p.equip[i], type = (AV.weaponDef(wid) || {}).type || 'cut';
    if (!orbitMeshes[i] || orbitBuiltFor[i] !== wid) {
      if (orbitMeshes[i]) scene.remove(orbitMeshes[i]);
      const qc = (AV.QUALITY[(AV.weaponDef(wid) || {}).quality || 'white'] || {}).color || '#e8eef5';
      orbitMeshes[i] = buildOrbitWeaponMesh(type, qc);
      orbitBuiltFor[i] = wid; scene.add(orbitMeshes[i]);
    }
    const m = orbitMeshes[i]; m.visible = true;
    const ang = -Math.PI / 2 + g.time * 1.15 + k * (Math.PI * 2 / count);
    const oyScale = (hero.scale.y || 1.15) / 1.15;
    const orbPos = new THREE.Vector3(
      hx + Math.cos(ang) * R,
      hy + 3.0 * oyScale + Math.sin(g.time * 2.7 + i * 1.9) * 0.22,
      hz + Math.sin(ang) * R);
    const ws = p.wstate ? p.wstate[i] : null;
    if (ws && ws.fly > 0) {
      let tp = new THREE.Vector3(ws.tx * S, H3(ws.tx, ws.ty) + 2.3, ws.ty * S);
      const tm = ws.targetId && entityMeshes ? entityMeshes.get(ws.targetId) : null;
      if (tm && tm.position) tp.set(tm.position.x, tm.position.y + 2.6, tm.position.z);
      // hover slightly toward hero side of target rather than inside the model
      const dirH = new THREE.Vector3().subVectors(orbPos, tp); dirH.y = 0;
      if (dirH.lengthSq() > 0.001) tp.add(dirH.normalize().multiplyScalar(1.1));
      const u = 1 - ws.fly / (ws.flyDur || 0.32);
      if (u < 0.44) {
        const q = u / 0.44, e = 1 - (1 - q) * (1 - q);
        m.position.lerpVectors(orbPos, tp, e);
      } else {
        const q = (u - 0.44) / 0.56;
        m.position.lerpVectors(tp, orbPos, q);
      }
      m.rotation.set(0.5, -ang, -1.5 + u * 4.2);
    } else {
      m.position.copy(orbPos);
      m.rotation.set(0.22, -ang + Math.PI * 0.5, 0.42 + Math.sin(g.time * 2.1 + i * 1.4) * 0.13);
    }
  });
};

const text2d = (ctx, str, x, y, size, color) => {
  ctx.font = `900 ${size}px system-ui, "Segoe UI", sans-serif`;
  ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  ctx.strokeStyle = '#1b110a'; ctx.lineWidth = Math.max(2.5, size * 0.3); ctx.strokeText(str, x, y);
  ctx.fillStyle = color || '#ffffff'; ctx.fillText(str, x, y);
};
AV.drawWorld = (ctx, g, view) => {
  if (webglFailed) { const L=document.getElementById('loading'); if(L)L.style.display='none'; AV.drawWorldFallback(ctx,g,view); return; }
  try {
  if (!renderer) {
    const glCanvas = document.getElementById('gl');
    renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: qLevel >= 2, stencil: false, powerPreference: qLevel===0?'low-power':'high-performance', failIfMajorPerformanceCaveat:false });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.14;
    camera = new THREE.PerspectiveCamera(50, view.w / Math.max(1, view.h), 0.5, 2200);
    glCanvas.addEventListener('webglcontextlost',e=>{e.preventDefault();webglFailed=true;});
  }
  if (built !== g.world) {
    if(!buildGen){buildGen=buildScene(g);buildStep=0;}
    const t0=performance.now();
    while(performance.now()-t0<(qLevel===0?7:10)){
      const r=buildGen.next(); buildStep++;
      if(r.done){buildGen=null;applyQuality();break;}
    }
    if(buildGen){ g.loading=true; const pr=Math.min(.95,.08+buildStep/28); window.__load&&window.__load(pr,'🌿 Planting trees… '+Math.round(pr*100)+'%');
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
  const portrait = view.w < view.h;
  const isMenu = g.screen === 'menu';
  const pitch = isMenu ? 0.12 : (cam.pitchOverride ?? (portrait ? 1.02 : 1.0472));
  const yaw = isMenu ? 0 : (cam.yaw || 0);
  const fov = isMenu ? 42 : 50;
  camera.fov = fov; camera.aspect = view.w / Math.max(1, view.h);
  let dist = (portrait ? 80 : 70) / (cam.zoomF || 1);
  // visible half-height at target (game units) for entity culling compatibility
  const halfH = (dist * Math.tan((fov * Math.PI / 180) / 2)) / S * 1.35;
  const halfW = halfH * view.w / Math.max(1, view.h);
  camera.updateProjectionMatrix();
  const shakeX = g.shake ? (Math.random() - 0.5) * g.shake : 0;
  const shakeY = g.shake ? (Math.random() - 0.5) * g.shake : 0;
  let tx, ty, tz;
  let menuDistOverride = null;
  if (isMenu) {
    // Face +Z (toward camera at yaw=0, pitch low)
    tx = p.x * S; tz = p.y * S; ty = H3(p.x, p.y) + 2.5;
    if (hero) {
      hero.updateMatrixWorld(true);
      const hb = new THREE.Box3().setFromObject(hero);
      if (!hb.isEmpty()) {
        const hh = hb.max.y - hb.min.y;
        // distance so hero height occupies ~46% of screen height, centred => feet ~73%, head ~27%
        menuDistOverride = (hh / 0.46) / (2 * Math.tan((fov * Math.PI / 180) / 2)) * 0.95;
        ty = hb.min.y + hh * 0.50;
        tz = (hb.min.z + hb.max.z) * 0.5;
      }
    }
  } else {
    const lookAhead = dist * 0.075;
    tx = (cam.x + shakeX) * S - Math.sin(yaw) * lookAhead;
    tz = (cam.y + shakeY) * S - Math.cos(yaw) * lookAhead;
    ty = H3(cam.x, cam.y) + 1.2;
  }
  if (isMenu && menuDistOverride) dist = menuDistOverride;
  if (isMenu) {
    // camera looks slightly up/level at hero: yaw=0 camera sits at +Z relative to target
  }
  camera.position.set(
    tx - Math.sin(yaw) * Math.cos(pitch) * dist,
    ty + Math.sin(pitch) * dist,
    tz + Math.cos(yaw) * Math.cos(pitch) * dist);
  camera.lookAt(tx, ty, tz);
  camera.updateMatrixWorld();
  cam.zoom = (view.h / (2 * dist * Math.tan((fov * Math.PI / 180) / 2))) * S;

  // day/night lighting + fog (fog pushed far away => crisp unfogged scene like Butcher Hero)
  const { i, t } = dayMix(g.dayT);
  const sky = DAY.sky[i].clone().lerp(DAY.sky[i + 1], t);
  scene.background = sky;
  const sunI = DAY.sun[i] + (DAY.sun[i + 1] - DAY.sun[i]) * t;
  sun.intensity = Math.min(2.05, sunI * 0.95 + 0.55);
  hemi.intensity = 1.28;
  {
    const plan = AV.regionPlan(AV.biomeAt(p.x, p.y).id);
    if (!atmoFog) { atmoFog = new THREE.Color(plan.fog); atmoSun = new THREE.Color(plan.sun); atmoHemi = new THREE.Color(plan.hemi); }
    atmoSun.lerp(new THREE.Color(plan.sun), 0.04);
    atmoHemi.lerp(new THREE.Color(plan.hemi), 0.04);
    scene.fog.color.copy(sky).lerp(new THREE.Color('#dceeff'), 0.25);
    scene.fog.near = 260; scene.fog.far = 1600;
    sun.color.copy(atmoSun).lerp(new THREE.Color('#fff5e6'), 0.45);
    hemi.color.set('#dcecff'); hemi.groundColor.set('#78a85e');
  }
  const sunA = (g.dayT - 0.25) * Math.PI * 2;
  sun.position.set(tx - 115, 285, tz + 140);
  if (window.__riverTex) window.__riverTex.offset.y = -(g.time * 0.045 % 1);
  sun.target.position.set(tx, 0, tz);
  starMat.opacity = Math.max(0, 0.9 - sunI * 1.6); if (starPoints) starPoints.visible = starMat.opacity > 0.02;

  // hero transform + joint animation
  const form = AV.formFor(p);
  const heroScale = form.scale; // sprout 1.0 -> thorn 1.15 -> giant 1.35 -> elder 1.55
  hero.position.set(p.x * S, H3(p.x, p.y) + (p.mounted ? 3.4 : 0), p.y * S);
  hero.rotation.y = -p.angle + Math.PI / 2;
  hero.scale.setScalar(heroScale * 1.15 * (g.screen === 'menu' ? 2.85 : 1)); // balanced against larger trees & wider camera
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
  if (window.__mtnInsts) for (const mi of window.__mtnInsts) mi.visible = g.screen !== 'menu';
  const cullR = Math.hypot(halfW, halfH) / S + 420;
  for (const lm of landmarkMeshes) { const l = lm.userData.landmark; lm.visible = Math.hypot(l.x - cam.x, l.y - cam.y) < cullR + 500; }
  for (const sc of staticCull) sc.o.visible = Math.hypot(sc.x - cam.x, sc.y - cam.y) < cullR + 350;
  for (const e of g.world.entities) {
    const m = entityMeshes.get(e.id);
    if (!m) continue;
    if (g.screen === 'menu') { m.visible = false; continue; } // clean hero showcase on the title screen
    const eDist = Math.hypot(e.x - cam.x, e.y - cam.y);
    if (eDist > cullR && Math.hypot(e.homeX - cam.x, e.homeY - cam.y) > cullR) { m.visible = false; continue; }
    if (!e.boss && m.children.length > 3) { const lod = eDist > 680; if (m.userData.lod !== lod) { m.userData.lod = lod; m.children.forEach((c, ci) => { c.visible = !lod || ci < 3; }); } }
    if (!m.userData.topGame) {
      try {
        const bb = new THREE.Box3().setFromObject(m);
        const hWorld = Math.max(2, bb.max.y - bb.min.y) / Math.max(0.01, m.scale.y);
        m.userData.topGame = hWorld / S;
      } catch (err) { m.userData.topGame = e.beast ? 40 : 110; }
    }
    if (!e.alive) { m.visible = false; continue; }
    m.visible = true;
    m.position.set(e.x * S, H3(e.x, e.y) + (e.z || 0) * S, e.y * S);
    if (e.beast) {
      const mv = Math.hypot(e.vx, e.vy);
      if (mv > 4) m.rotation.y = -Math.atan2(e.vy, e.vx) + Math.PI / 2 - Math.PI / 2 + Math.atan2(1, 0) * 0; // face travel
      m.rotation.y = mv > 4 ? -Math.atan2(e.vy, e.vx) : m.rotation.y;
      const b = m.userData.beast;
      if (b && b.userData.mixer) {
        // GLB skeletal anim: idle/walk/run/attack
        const acts = b.userData.actions || {};
        const bc = e.biteCd || 0;
        if (b.userData.lastBite !== undefined && bc > b.userData.lastBite + 0.05) b.userData.biteAt = g.time;
        b.userData.lastBite = bc;
        const biting = b.userData.biteAt !== undefined && g.time - b.userData.biteAt < 0.6;
        const want = (biting && acts.attack) ? 'attack' : (mv > 70 && acts.run) ? 'run' : (mv > 8 && acts.walk) ? 'walk' : 'idle';
        if (b.userData.anim !== want && acts[want]) {
          const prev = acts[b.userData.anim]; if (prev) prev.fadeOut(0.14);
          acts[want].reset().fadeIn(0.14).play();
          b.userData.anim = want;
        }
        b.userData.mixer.update(1 / 60);
      } else if (b) {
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
    if (m.userData.rarityRing) m.userData.rarityRing.visible = false;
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
    gm.userData.barrier.material.opacity = 0;
  }
  // hook chain
  if (p.hook) {
    const hk = p.hook;
    const pts = hookLine.geometry.attributes.position;
    pts.setXYZ(0, p.x * S, H3(p.x, p.y) + 3.3 * heroScale, p.y * S);
    pts.setXYZ(1, hk.x * S, H3(hk.x, hk.y) + (hk.z || 62) * S, hk.y * S);
    pts.needsUpdate = true;
    hookLine.visible = true; hookMesh.visible = true;
    hookMesh.position.set(hk.x * S, H3(hk.x, hk.y) + (hk.z || 62) * S, hk.y * S);
    hookMesh.rotation.z = g.time * 9;
  } else { hookLine.visible = false; hookMesh.visible = false; }
  // quest beam + flags + clouds + windmill
  const target = AV.questTarget(g);
  if (target && g.screen === 'play') {
    questBeam.visible = false;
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

  updateOrbitWeapons3D(g, heroScale);
  // Heal spring animated ripples & water drops
  if (window.__springFx) {
    for (const fx of window.__springFx) {
      for (const [rip, off] of [[fx.rip1, 0], [fx.rip2, 0.5]]) {
        const t = (g.time * 0.55 + off) % 1;
        const sc = fx.R * (0.12 + t * 0.74);
        rip.scale.set(sc, sc, 1);
        rip.material.opacity = (1 - t) * 0.55;
      }
      fx.jet.scale.y = 1 + Math.sin(g.time * 7 + fx.seed) * 0.06;
      fx.drops.forEach((dm, k) => {
        const u = (g.time * 1.25 + k / fx.drops.length) % 1;
        const a = k * 0.628 + g.time * 0.9;
        const rr = fx.R * (0.08 + u * u * 0.62);
        dm.position.set(Math.cos(a) * rr, 1.8 + Math.sin(u * Math.PI) * fx.jetH * 0.92, Math.sin(a) * rr);
        dm.scale.setScalar(Math.max(0.4, 1.1 - u * 0.7));
      });
    }
  }
  KC.animate(g, g.time || 0);
  renderer.render(scene, camera);

  // ---- 2D overlay: compact labels, city-game style ----
  // Like Butcher Hero / Devour and low-poly city open worlds: overhead tags
  // are a tiny icon + number, only for the nearest few targets, fading with
  // distance. Far entities show nothing, so the hero stays the biggest thing.
  if (g.screen === 'menu') return;
  const bw = portrait ? 54 : 58, bh = 11.5;
  ctx.textAlign = 'center'; ctx.lineJoin = 'round';

  // Helper: project top of entity using measured model height
  const topOf = (e, m) => (m && m.userData && m.userData.topGame) ? m.userData.topGame : (e.beast ? 40 : 115);
  const drawRewardTag = (e, s, bwLocal) => {
    const rw = e.reward || (AV.makeReward ? AV.makeReward(e.kind, e.beast, e.boss, AV.REGION_ORDER[AV.biomeAt(e.x, e.y).id] || 0, () => 0.5) : null);
    if (!rw) return;
    const meta = (AV.STAT_META && AV.STAT_META[rw.stat]) || { icon: 'star', color: '#ffd166' };
    const iconPx = 13, num = '+' + AV.fmtNum(rw.val);
    ctx.font = '900 10px system-ui, "Segoe UI", sans-serif';
    const nw = ctx.measureText(num).width;
    const total = iconPx + 2 + nw;
    const x0 = s.x - bwLocal / 2, y0 = s.y - bh / 2 - 8;
    AV.drawBhIcon(ctx, meta.icon, x0 + iconPx / 2, y0, iconPx);
    ctx.textAlign = 'left'; ctx.font = '900 10px system-ui, "Segoe UI", sans-serif';
    ctx.strokeStyle = '#1b110a'; ctx.lineWidth = 3; ctx.strokeText(num, x0 + iconPx + 3, y0 + 3.4);
    ctx.fillStyle = '#ffffff'; ctx.fillText(num, x0 + iconPx + 3, y0 + 3.4);
    ctx.textAlign = 'center';
    // weak-point school icon to the right of HP bar
    const res = e.res || { cut: 0, pierce: 0, smash: 0 };
    let weakT = null, minV = -0.19;
    for (const k of ['cut', 'pierce', 'smash']) if ((res[k] || 0) < minV) { minV = res[k]; weakT = k; }
    if (weakT) {
      const ik = weakT === 'cut' ? 'axe' : weakT === 'pierce' ? 'sword' : 'hammer';
      AV.drawBhIcon(ctx, ik, s.x + bwLocal / 2 + 10, s.y, 16, { bg: '#2d6f38', bgStroke: '#173d1d', bgLw: 1.4 });
    }
  };

  // Nearby living targets: uniform slim HP bars + overhead reward + weakness hint
  const nearMobs = g.world.entities
    .filter(e => e.alive && Math.hypot(e.x - p.x, e.y - p.y) < (portrait ? 520 : 760))
    .map(e => ({ e, d: Math.hypot(e.x - p.x, e.y - p.y) }))
    .sort((a, b) => (b.e.boss - a.e.boss) || (b.e.nightWarden - a.e.nightWarden) || a.d - b.d)
    .slice(0, 12);
  const placed = [];
  const drawRewardRow = (e, cx, cy) => {
    const rw = e.reward;
    if (!rw) return;
    const meta = (AV.STAT_META && AV.STAT_META[rw.stat]) || { icon: 'star' };
    const num = '+' + AV.fmtNum(rw.val);
    ctx.font = '900 11px system-ui, "Segoe UI", sans-serif';
    const nw = ctx.measureText(num).width, iconPx = 14, total = iconPx + 3 + nw;
    const x0 = cx - total / 2;
    AV.drawBhIcon(ctx, meta.icon, x0 + iconPx / 2, cy, iconPx);
    ctx.textAlign = 'left'; ctx.font = '900 11px system-ui, "Segoe UI", sans-serif';
    ctx.strokeStyle = '#1b110a'; ctx.lineWidth = 3.2; ctx.strokeText(num, x0 + iconPx + 3, cy + 3.8);
    ctx.fillStyle = '#ffffff'; ctx.fillText(num, x0 + iconPx + 3, cy + 3.8);
    ctx.textAlign = 'center';
  };
  const drawWeakIcon = (e, cx, cy) => {
    const res = e.res || { cut: 0, pierce: 0, smash: 0 };
    let weakT = null, minV = -0.19;
    for (const k of ['cut', 'pierce', 'smash']) if ((res[k] || 0) < minV) { minV = res[k]; weakT = k; }
    if (weakT) {
      const ik = weakT === 'cut' ? 'axe' : weakT === 'pierce' ? 'sword' : 'hammer';
      AV.drawBhIcon(ctx, ik, cx, cy, 17, { bg: '#2d6f38', bgStroke: '#173d1d', bgLw: 1.4 });
    }
  };
  for (const { e } of nearMobs) {
    const m = entityMeshes ? entityMeshes.get(e.id) : null;
    const s = toScreen(e.x, e.y, topOf(e, m) + 8, view);
    if (!s || s.behind || s.x < -40 || s.x > view.w + 40 || s.y < 20 || s.y > view.h + 20) continue;
    const isTreeLike = !e.beast;
    const showBar = !isTreeLike || e.hp < e.maxHp || e.hitShowT > 0;
    const hasWeak = e.res && (e.res.cut < -0.19 || e.res.pierce < -0.19 || e.res.smash < -0.19);
    const blockH = showBar ? 32 : (hasWeak ? 30 : 16);
    for (let tries = 0; tries < 3; tries++) {
      const clash = placed.some(q => Math.abs(q.x - s.x) < 44 && Math.abs(q.y - s.y) < blockH - 4);
      if (clash) s.y -= (blockH + 2); else break;
    }
    placed.push({ x: s.x, y: s.y });
    if (showBar) {
      AV.drawBhBar(ctx, s.x, s.y, bw, bh + 0.5, e.hp / e.maxHp, 'enemy', String(Math.ceil(e.hp)), 10);
      drawRewardRow(e, s.x, s.y - bh / 2 - 10);
      if (hasWeak) drawWeakIcon(e, s.x + bw / 2 + 11, s.y);
    } else {
      // clean icon + reward number right above the tree crown, no red bar clutter
      drawRewardRow(e, hasWeak ? s.x - 10 : s.x, s.y + 2);
      if (hasWeak) drawWeakIcon(e, s.x + 34, s.y + 2);
    }
    if (e.boss || e.nightWarden) text2d(ctx, e.name || e.label || 'Boss', s.x, s.y - bh / 2 - 24, 10.5, '#ffe08a');
  }

  // Respawn: ground-level green progress ring + countdown number (nearest 4 only)
  const deadList = g.world.entities
    .filter(e => !e.alive && isFinite(e.respawnT) && Math.hypot(e.homeX - p.x, e.homeY - p.y) < 800)
    .map(e => ({ e, d: Math.hypot(e.homeX - p.x, e.homeY - p.y) }))
    .sort((a, b) => a.d - b.d).slice(0, 4);
  for (const { e } of deadList) {
    const s = toScreen(e.homeX, e.homeY, 3, view);
    if (!s || s.behind || s.x < 20 || s.x > view.w - 20 || s.y < 20 || s.y > view.h - 20) continue;
    const total = e.respawnTotal || AV.respawnFor(e) || 30;
    const prog = Math.max(0, Math.min(1, 1 - (e.respawnT || 0) / total));
    const rx = portrait ? 18 : 21, ry = rx * 0.68;
    ctx.save();
    ctx.strokeStyle = 'rgba(20,60,28,0.65)'; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.ellipse(s.x, s.y, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#45ff55'; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.ellipse(s.x, s.y, rx, ry, 0, -Math.PI / 2, -Math.PI / 2 + Math.max(0.05, prog) * Math.PI * 2); ctx.stroke();
    ctx.restore();
    const sec = Math.max(0, Math.ceil(e.respawnT || 0));
    const ts = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    text2d(ctx, ts, s.x, s.y + 3.5, 10.5, '#ffffff');
  }

  // Hero HP bar: exact same size as everyone else's, green fill + HP number inside
  {
    const topGame = (4.4 * heroScale * 1.15) / S;
    const s = toScreen(p.x, p.y, topGame + 10, view);
    if (s && !s.behind) AV.drawBhBar(ctx, s.x, s.y, bw, bh, p.hp / AV.maxHp(p), 'hero', String(Math.ceil(p.hp)), 10);
  }

  // Particles (projected, subtle)
  for (const pt of (g.particles || [])) {
    const s = toScreen(pt.x, pt.y, pt.z || 40, view);
    if (!s || s.behind) continue;
    ctx.globalAlpha = Math.max(0, 1 - pt.t / pt.life);
    ctx.fillStyle = pt.color;
    const r = Math.min(6.5, (pt.r || 3.5) * (pt.kind === 'glow' ? 0.9 : 0.7));
    ctx.beginPath(); ctx.arc(s.x, s.y, Math.max(1.2, r), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Damage / reward floaters: anchored above target head, rise in screen space
  const fl = (g.floaters || []).slice(-22);
  for (const f of fl) {
    let sx = f.x, sz = 75, syW = f.y;
    if (f.screenRise && f.eid) {
      const te = g.world.entities.find(q => q.id === f.eid);
      if (te) {
        sx = te.x; syW = te.y;
        const tm = entityMeshes ? entityMeshes.get(te.id) : null;
        sz = topOf(te, tm) + 16;
      }
    }
    const s = toScreen(sx, syW, sz, view);
    if (!s || s.behind) continue;
    const u = f.t / f.life;
    const alpha = Math.min(1, (1 - u) * 3.2, f.t * 10 + 0.2);
    ctx.save(); ctx.globalAlpha = Math.max(0, alpha);
    ctx.font = `900 ${f.big ? 15 : 12}px system-ui, "Segoe UI", sans-serif`;
    ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1b110a'; ctx.lineWidth = 3.6;
    const px = s.x + (f.ox || 0), py = s.y - u * 24;
    ctx.strokeText(f.text, px, py);
    ctx.fillStyle = f.color || '#ffffff'; ctx.fillText(f.text, px, py);
    ctx.restore();
  }
  // subtle vignette at night
  const night = Math.max(0, 0.24 - sunI * 0.18);
  if (night > 0.02) { ctx.fillStyle = `rgba(10,16,38,${night})`; ctx.fillRect(0, 0, view.w, view.h); }

};
AV.gradeAndWeather = () => {};

