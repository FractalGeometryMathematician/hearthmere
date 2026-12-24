'use strict';
/* The living world: kingdoms, people, jobs, growth, learning and colonies. */
// the territory map is redrawn on the next tick, once, however many towns and estates changed in this one
// (but not more than once in 15 seconds of game time: a busy morning of new estates asks for it again and again)
const territorySoon = () => { terrTimer = Math.min(terrTimer, Math.max(0, 15 - (S.t - (S._terrAt ?? -1)) * DAY_SEC)); };
let nextId = 1, planTimer = 1, planIdx = 0, terrTimer = 0, speed = 1, dark = 0, flavorCooldown = 40, whaleDue = -1;
let particles = [], lanterns = [], clouds = [], flocks = [], gulls = [], fireflies = [], whale = null, precip = [], raiders = [], shots = [];
let flockTimer = R(10, 30), fishTimer = 5;
const emissive = [], lights = [];
const cam = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, next: 0, follow: null, manualUntil: 0, kIdx: 0, auto: false, goal: false };

// ---------- time & season ----------
const hour = () => (S.t % 1) * 24;
const dayNum = () => Math.floor(S.t) + 1;
function seasonInfo() { const sp = (S.t / SEASON_DAYS) % 4, i = Math.floor(sp), f = sp - i; return { i, f, b: smooth(clamp((f - .75) / .25, 0, 1)), next: (i + 1) % 4 }; }
function palColor(k) { return mix(PAL[SI.i][k], PAL[SI.next][k], SI.b); }
const TINT = [[0, [52, 62, 122]], [4.6, [52, 62, 122]], [5.6, [112, 102, 152]], [6.6, [255, 182, 152]], [8, [255, 240, 226]], [11, [255, 255, 255]], [16, [255, 250, 238]], [18, [255, 204, 152]], [19.3, [224, 134, 122]], [20.5, [82, 84, 146]], [24, [52, 62, 122]]];
function lightTint(h) { for (let k = 0; k < TINT.length - 1; k++) { const [a, ca] = TINT[k], [b, cb] = TINT[k + 1]; if (h >= a && h <= b) return mix(ca, cb, smooth((h - a) / (b - a))); } return TINT[0][1]; }
const overcast = () => clamp(S.weather.int, 0, 1);
const precipAmt = () => clamp((S.weather.int - .42) / .5, 0, 1);

// ---------- kingdoms ----------
const kOf = o => S.kingdoms[o.k];
const CV = K => CIV[K.civ];
const has = (K, t) => K.techs.includes(t);
const keepRect = K => ({ tx: K.fire.tx - 1, ty: K.fire.ty - 4, w: 3, h: 3 });
// each town's buildings by type, gathered once a tick (and again whenever a building is added or pulled down):
// "how many markets has this town" is asked thousands of times a tick, and the world has thousands of buildings
let bIdx = new Map(), bIdxAt = -1, bIdxLen = -1, bIdxOf = null, tickNo = 0;
const NO_B = { all: [], t: {} };
function bIndex() {
  if (bIdxAt !== tickNo || bIdxLen !== S.buildings.length || bIdxOf !== S.buildings) {
    bIdx = new Map();
    for (const b of S.buildings) { let m = bIdx.get(b.k); if (!m) bIdx.set(b.k, m = { all: [], t: {} }); m.all.push(b); (m.t[b.type] || (m.t[b.type] = [])).push(b); }
    bIdxAt = tickNo; bIdxLen = S.buildings.length; bIdxOf = S.buildings;
  }
  return bIdx;
}
const bOf = K => (bIndex().get(K.id) || NO_B).all;
const bOfType = (K, type) => (bIndex().get(K.id) || NO_B).t[type] || NO_B.all;
const built = (K, type) => bOfType(K, type).filter(b => b.progress >= 1 && b.k === K.id && b.type === type);
// four souls to a storey: a town's tall houses near the square hold two and three families each
const homeRoom = b => 4 * (b.storeys || 1);
const capacity = K => built(K, 'house').reduce((s, b) => s + homeRoom(b), 0);
// how many storeys a new house rises to: in a town of any size the houses nearest the square go up, as land there
// grows dear (the timber-framed and stone townhouses of every European city); huts and the outlying farmsteads stay low
function houseStoreys(K, tx, ty) {
  const C = CV(K); if (C.style === 'hut' || C.style === 'adobe' && !C.european) return 1;
  const P = Math.max(K.pop || 0, (K.startPop || 0) * 1.5), d = Math.hypot(tx + 1 - K.fire.tx, ty + 1 - K.fire.ty), r = townR(K);
  if (P >= 80 && d < r * .65) return Math.random() < .7 ? 3 : 2;
  if (P >= 30 && d < r * .9) return 2;
  return 1;
}
const label = (K, type) => { const C = CV(K); return (K.civ === 'ottoman' ? LABELS.ottoman : MUSLIM.has(K.civ) ? LABELS.maghreb : C.european ? LABELS.european : C.dress === 'meso' ? LABELS.aztec : AFRICAN.has(K.civ) || K.civ === 'maroon' ? LABELS.african : LABELS.native)[type] || type; };
function underAttack(K) { return S.raids.some(r => r.def === K.id && r.sighted); }
function atWar(a, b) { const A = S.kingdoms[a], B = S.kingdoms[b]; return !!(A && B && A.civ !== B.civ && (bloodFeud(A, B) || S.wars.some(w => (w.a === A.civ && w.b === B.civ) || (w.a === B.civ && w.b === A.civ)))); }
function gatePos(K) { return [K.fire.tx * T + 4, (K.fire.ty - 1) * T + 5]; }

// ---------- people ----------
const age = v => (S.t - v.born) * AGE_PER_DAY;
const isChild = v => age(v) < 12;
const hasT = (v, t) => v.traits.includes(t);
const fullName = v => v.last ? `${v.first} ${v.last}` : v.first;
const workMul = v => (hasT(v, 'Diligent') ? .75 : 1) * (hasT(v, 'Lazy') ? 1.35 : 1) * (hasT(v, 'Clumsy') ? 1.15 : 1) * (age(v) > 62 ? 1.25 : 1);
const fightMul = v => (hasT(v, 'Brave') ? 1.35 : 1) * (hasT(v, 'Craven') ? .7 : 1) * (hasT(v, 'Strong') ? 1.2 : 1);
function event(v, text) { v.events.push(`${text}, ${yearNow()} day ${dayOfYear()}`); if (v.events.length > 5) v.events.shift(); }
function makeVillager(K, x, y, o = {}) {
  const civ = o.civ || K.civ, C = CIV[civ], m = o.mother || null, f = o.father || null, sex = o.sex || (Math.random() < .5 ? 'm' : 'f');
  let tone, hair, anc;
  if (m || f) {
    const a = m || f, b = f || m;
    tone = clamp(((m ? m.tone : C.tone[0]) + (f ? f.tone : C.tone[0])) / 2 + gauss() * .025, 0, 1);
    hair = Math.random() < .5 ? (a.hairG || a.hair) : (b.hairG || b.hair); if (Math.random() < .05) hair = pick(C.hair);
    anc = blendAnc(m ? m.anc || { [m.civ]: 1 } : { [civ]: 1 }, f ? f.anc || { [f.civ]: 1 } : { [civ]: 1 });
  } else { tone = clamp(C.tone[0] + gauss() * C.tone[1], 0, 1); hair = pick(C.hair); anc = { [civ]: 1 }; }
  const v = {
    id: nextId++, k: K.id, civ, sex, first: pick(firstNames(C, sex)), last: o.last ?? pick(C.last), x, y,
    tone, anc, skin: toneRGB(tone), hairG: hair, hair, shirt: o.enslaved ? pick([[204, 194, 168], [190, 178, 150], [214, 206, 186]]) : pick(C.tunic), hood: C.european && Math.random() < .3 ? pick(HOOD) : null,
    enslaved: !!o.enslaved, mother: m ? m.id : null, father: f ? f.id : null, parents: m || f ? [m && fullName(m), f && fullName(f)].filter(Boolean) : null, gen: m || f ? Math.max(m ? m.gen || 0 : 0, f ? f.gen || 0 : 0) + 1 : 0, kids: 0, spouse: null,
    role: o.enslaved ? 'enslaved' : 'peasant', occ: '', hp: 6, maxhp: 6, wounded: false, speed: R(10, 13), state: 'idle', timer: R(0, 2), path: [], face: 1, step: 0, carry: null, amt: 0,
    home: null, hidden: false, lying: false, anim: 0, wake: 6, bed: 22, lastTi: -1, resv: null, rep: 0, fightT: 0,
    born: S.t - (o.age ?? R(16, 50)) / AGE_PER_DAY, life: R(56, 82), traits: o.traits || inheritTraits(m, f), events: [], doing: '',
  };
  if (o.age !== undefined && o.age > 30) v.life = Math.max(v.life, o.age + R(8, 24));
  if (hasT(v, 'Hardy')) v.life += 12;
  if (hasT(v, 'Strong')) v.hp = v.maxhp = 7;
  return v;
}
// in a pirate haven there are no soldiers set apart: every able hand, man or woman, is a fighter when the town is attacked
function pirateHand(v) { const K = kOf(v); return !!K && K.civ === 'pirate' && v.role !== 'enslaved' && age(v) >= 15 && age(v) < 60 && !v.wounded && !v.sick; }
function fightsFor(v) { return (v.role === 'soldier' && !v.wounded) || pirateHand(v); }
function makeSoldier(v, quiet) { const K = kOf(v); v.role = 'soldier'; v.hp = v.maxhp = hasT(v, 'Strong') ? 14 : 12; event(v, `took up arms for ${K.name}`); if (!quiet && Math.random() < .18) log(`${fullName(v)} joined the ${CV(K).adj} garrison of ${K.name}.`, false, K); }
// alive: the person leaves (emigrates, is carried off, runs away) rather than dies; on screen they walk away, where the
// dead leave a body (render.js, the continuity guard)
function removeVillager(v, alive) {
  v.goneAlive = !!alive; v.goneAt = S.t;
  interrupt(v); const i = S.villagers.indexOf(v); if (i >= 0) S.villagers.splice(i, 1);
  if (cam.follow === v) { cam.follow = null; cam.next = 2; }
  if (typeof cardTarget !== 'undefined' && cardTarget === v) cardTarget = null;
}
function roleName(v) {
  const K = kOf(v), a = age(v);
  if (a < 12) return 'child';
  if (v.role === 'enslaved') return 'enslaved ' + (v.occ || 'labourer');
  if (v.role === 'soldier') return CV(K).soldier;
  if (v.role === 'scholar') return 'scholar';
  if (v.role === 'priest') return 'priest';
  if (a > 64 && !v.occ) return 'elder';
  return v.occ || 'villager';
}

// ---------- entities ----------
function setOcc(b, v) { for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) occ[idx(b.tx + x, b.ty + y)] = v; walkRect(b.tx, b.ty, b.w, b.h); }
function addBuilding(K, type, tx, ty, progress, extra) {
  const d = BT[type], C = CV(K);
  const b = { type, k: K.id, tx, ty, w: d.w, h: d.h, progress, hp: d.hp, fire: 0, roof: RI(0, C.roofs.length - 1), wall: RI(0, C.walls.length - 1), stone: has(K, 'masonry') && Math.random() < .5, out: R(22.4, 25.4), charred: false, cd: 0, ship: null };
  Object.assign(b, extra || {});
  if (type === 'house' && b.roof !== 9 && b.storeys === undefined) b.storeys = houseStoreys(K, tx, ty);
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) clearTile(tx + x, ty + y);
  S.buildings.push(b); setOcc(b, 3); return b;
}
const makeTree = (tx, ty, kind, g) => ({ id: nextId++, tx, ty, ox: Math.floor(hash2(tx, ty) * 3) - 1, oy: hash2(ty, tx) < .5 ? -1 : 0, kind, g, r: hash2(tx + 11, ty), v: Math.floor(hash2(tx, ty + 7) * 4), res: 0, shake: 0 });
function addTree(tx, ty, kind, g) { if ((river && river[idx(tx, ty)]) || tile[idx(tx, ty)] < 2) return null;   // nothing grows in a river's bed
  const k = tgKey(tx, ty), c0 = treeCells().get(k);   // (the cell is brought to life first, from the wild forest)
  const t = makeTree(tx, ty, kind, g); t.si = S.trees.length; S.trees.push(t); occ[idx(tx, ty)] = 1;
  let c = c0; if (!c) treeGrid.set(k, c = []); c.push(t); return t; }
// ---------- the forest ----------
// The wild forest is one map, the same in every world: which tiles hold a tree, and of what kind, kept as a byte a
// tile (wildKind) and never saved. Trees become things of their own (in S.trees) only a 16x16 patch at a time, when
// something there needs them: a woodcutter looking for timber, a house going up, the camera passing. A patch that is
// still just as the wild map has it is let go again when it is out of sight, so only the woods around the towns,
// which are felled, replanted and grown, are kept track of and saved.
const TG = 16, tgKey = (tx, ty) => ((ty / TG) | 0) * 4096 + ((tx / TG) | 0);
const KINDS = ['oak', 'palm', 'pine'], KIND_NO = { oak: 1, palm: 2, pine: 3 }, FOREST_SEED = 1492;
let treeGrid = null, treeGridOf = null, treeMat = null, matCells = [], wildKind = null, wildCnt = null;
const tgW = () => Math.ceil(S.W / TG), tgH = () => Math.ceil(S.H / TG);
function tgCell(k) { if (k < 0) return -1; const cx = k % 4096, cy = (k / 4096) | 0; return cx >= tgW() || cy >= tgH() ? -1 : cy * tgW() + cx; }
class TreeGrid extends Map {
  get(k) { const c = super.get(k); if (c !== undefined) return c; const ci = tgCell(k); return ci < 0 || treeMat[ci] ? undefined : wakeCell(k, ci); }
  raw(k) { return super.get(k); }
}
function forestReset() { treeGridOf = S; treeGrid = new TreeGrid(); treeMat = new Uint8Array(tgW() * tgH()); matCells = []; }
function treeCells() { if (treeGridOf !== S) forestReset(); return treeGrid; }
// a patch comes to life: its wild trees, wherever the ground is still theirs, become trees of their own
function wakeCell(k, ci, empty) {
  treeMat[ci] = 1; matCells.push(k); const c = []; Map.prototype.set.call(treeGrid, k, c); if (empty) return c;
  const x0 = (k % 4096) * TG, y0 = ((k / 4096) | 0) * TG, W = S.W;
  for (let y = y0; y < Math.min(y0 + TG, S.H); y++) for (let x = x0; x < Math.min(x0 + TG, W); x++) {
    const i = y * W + x, w = wildKind[i]; if (!w || occ[i] !== 1) continue;
    const t = makeTree(x, y, KINDS[w - 1], 1); t.si = S.trees.length; S.trees.push(t); c.push(t);
  }
  return c;
}
// is a patch just as the wild map has it (and no one about to fell a tree in it)?
function cellWild(k, ci) {
  const c = treeGrid.raw(k) || []; if (c.length !== wildCnt[ci]) return false;
  for (const t of c) if (t.g !== 1 || t.res || t.shake > 0 || wildKind[t.ty * S.W + t.tx] !== KIND_NO[t.kind]) return false;
  return true;
}
// now and then, once many patches are awake, those out of sight and still wild are let go
let forestT = 0;
function forestTrim(dt) {
  if ((forestT -= dt) > 0) return; forestT = 10; if (S.trees.length < 60000) return;
  const keep = [], P = TG * T;
  for (const k of matCells) {
    const ci = tgCell(k), x = (k % 4096) * P, y = ((k / 4096) | 0) * P;
    if (ci < 0 || inView(x + P / 2, y + P / 2, P * 2) || !cellWild(k, ci)) { keep.push(k); continue; }
    for (const t of treeGrid.raw(k)) { const i = S.trees[t.si] === t ? t.si : S.trees.indexOf(t); if (i >= 0) { const last = S.trees.pop(); if (last !== t) { S.trees[i] = last; last.si = i; } } }
    Map.prototype.delete.call(treeGrid, k); treeMat[ci] = 0;   // (its tiles keep their mark in occ: the trees are still there)
  }
  matCells = keep;
}
// the wild forest of 1492, from the climate and the lie of the land alone (the same map, whatever the world's seed).
// Rocks are strewn as the world is made (rocks: true), and kept in the save as before
function genWild(rocks) {
  const W = S.W, H = S.H, N = W * H; wildKind = new Uint8Array(N); wildCnt = new Uint16Array(tgW() * tgH());
  const forest = makeNoise(FOREST_SEED), ch = (x, y, s) => hash2(x + s * 7919, y + s * 104729);
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    const i = ty * W + tx, t = tile[i]; if (t < 2 || occ[i] || river[i]) continue;
    const f = forest(tx / 9, ty / 9, 3), r = ch(tx, ty, 1), r2 = ch(tx, ty, 2), cd = coastDist[i], lat = tLat(ty), trop = lat < 27, palm = trop ? 'palm' : lat < 45 ? 'oak' : 'pine';
    let kind = null, rock = 0;
    if (desert[i]) { if (r < .004) kind = 'palm'; else if (r < .012) rock = RI(1, 2); }
    else if (t === 5) { if (r < .3) kind = lat > 40 ? 'pine' : 'oak'; }
    else if (t === 2) { if (r < (trop ? .22 : .05)) kind = palm; else if (r < .25) rock = 1; }
    else if (t === 4) { if (r < .15) rock = RI(1, 3); else if (r < .5) kind = r2 < .4 ? 'pine' : 'oak'; }
    else if (cd <= 2 && r < (trop ? .3 : .08)) kind = palm;
    else {
      // the forests of 1492 follow the climate: rainforest along the equator, the great oak and beech woods of
      // the temperate north, pine and spruce taiga, and only scrub and olive groves around the Mediterranean
      const lo = tLon(tx), reg = regionAt(tx, ty), sav = lat > 6 && lat < 17 && lo > -18;
      const rain = (reg !== 'europe' && lat > -18 && lat < 12 && !sav) || (reg === 'americas' && lat < 22);
      const med = reg !== 'americas' && lat > 29 && lat < 44.5, boreal = lat > 55;
      const ring = n => f > .52 ? n[0] : f > .42 ? n[1] : n[2];
      const p = rain ? ring([.85, .62, .3]) : sav ? ring([.2, .06, .02]) : med ? ring([.4, .14, .03]) : boreal ? ring([.8, .55, .2]) : ring([.75, .45, .12]);
      if (r < p) kind = boreal || lat > 47 && r2 < .55 ? 'pine' : rain ? (r2 < .35 ? 'palm' : 'oak') : med && r2 < .3 ? 'pine' : 'oak';
      else if (r < p + .012) rock = RI(1, 2);
    }
    if (kind) { wildKind[i] = KIND_NO[kind]; occ[i] = 1; wildCnt[((ty / TG) | 0) * tgW() + ((tx / TG) | 0)]++; }
    else if (rock && rocks) addRock(tx, ty, rock);
  }
}
function nearTrees(v, n, pred) {
  const g = treeCells(), cx = (v.x / T / TG) | 0, cy = (v.y / T / TG) | 0, vx = v.x / T, vy = v.y / T, best = [];
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
    const c = g.get((cy + dy) * 4096 + cx + dx); if (!c) continue;
    for (const o of c) { if (!pred(o)) continue; const d = (o.tx - vx) ** 2 + (o.ty - vy) ** 2; if (best.length < n) { best.push([d, o]); best.sort((a, b) => a[0] - b[0]); } else if (d < best[n - 1][0]) { best[n - 1] = [d, o]; best.sort((a, b) => a[0] - b[0]); } }
  }
  return best.length ? best[Math.floor(Math.random() * best.length)][1] : null;
}
// swap the last tree into the gap: the forest has hundreds of thousands of trees, too many to shift along
function removeTree(t) { const i = S.trees[t.si] === t ? t.si : S.trees.indexOf(t); if (i >= 0) { const last = S.trees.pop(); if (last !== t) { S.trees[i] = last; last.si = i; } } if (treeGridOf === S) { const c = treeGrid.get(tgKey(t.tx, t.ty)); if (c) { const j = c.indexOf(t); if (j >= 0) c.splice(j, 1); } } if (occ[idx(t.tx, t.ty)] === 1) occ[idx(t.tx, t.ty)] = 0; }
function addRock(tx, ty, size) { if (river && river[idx(tx, ty)]) return null; const r = { id: nextId++, tx, ty, size, hp: size * 2, res: 0 }; S.rocks.push(r); occ[idx(tx, ty)] = 2; walkRect(tx, ty, 1, 1); return r; }
function addFarm(K, tx, ty, st) {
  st = st || 'bare';
  for (let y = 0; y < 2; y++) for (let x = 0; x < 3; x++) clearTile(tx + x, ty + y); const f = { k: K.id, tx, ty, w: 3, h: 2, state: st, g: 0, res: 0, crop: cashCrop(K) || CV(K).crop }; S.farms.push(f); for (let y = 0; y < 2; y++) for (let x = 0; x < 3; x++) occ[idx(tx + x, ty + y)] = 4; return f; }
function makeSheep(x, y) { return { x, y, gx: x, gy: y, moving: false, timer: R(0, 8), face: 1, lamb: false }; }
function clearTile(x, y) { const i = idx(x, y); if (occ[i] === 1) { const c = treeCells().get(tgKey(x, y)), t = c && c.find(t => t.tx === x && t.ty === y); if (t) removeTree(t); } else if (occ[i] === 2) { const r = S.rocks.findIndex(r => r.tx === x && r.ty === y); if (r >= 0) S.rocks.splice(r, 1); occ[i] = 0; walkRect(x, y, 1, 1); } }
function rebuildOcc() {
  occ.fill(0);
  // the wild forest where no patch has come to life, then the trees of the patches that have
  const W = S.W; for (let i = 0; i < wildKind.length; i++) if (wildKind[i] && !treeMat[((((i / W) | 0) / TG) | 0) * tgW() + (((i % W) / TG) | 0)]) occ[i] = 1;
  for (const t of S.trees) occ[idx(t.tx, t.ty)] = 1;
  for (const r of S.rocks) occ[idx(r.tx, r.ty)] = 2;
  for (const f of S.farms) for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) occ[idx(f.tx + x, f.ty + y)] = 4;
  for (const b of S.buildings) setOcc(b, 3);
  for (const K of S.kingdoms) if (K.merged === undefined) keepOcc(K);
  wlab = null;
}
// a town folded into another leaves no keep behind
function clearKeep(K) { const k = keepRect(K); for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) occ[idx(k.tx + x, k.ty + y)] = 0; occ[idx(K.fire.tx, K.fire.ty)] = 0; occ[idx(K.fire.tx + 1, K.fire.ty)] = 0; walkRect(k.tx, k.ty, 3, 3); walkRect(K.fire.tx, K.fire.ty, 2, 1); }
function keepOcc(K) { const k = keepRect(K); for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) occ[idx(k.tx + x, k.ty + y)] = 5; occ[idx(K.fire.tx, K.fire.ty)] = 5; occ[idx(K.fire.tx + 1, K.fire.ty)] = 5; walkRect(k.tx, k.ty, 3, 3); walkRect(K.fire.tx, K.fire.ty, 2, 1); }
function assignHomes() {
  const bset = new Set(S.buildings), cnt = new Map(), free = new Map();
  for (const v of S.villagers) { if (v.home && (!bset.has(v.home) || v.home.k !== v.k)) v.home = null; if (v.home) cnt.set(v.home, (cnt.get(v.home) || 0) + 1); }
  for (const v of S.villagers) {
    if (v.home) continue;
    let list = free.get(v.k); if (!list) { list = S.buildings.filter(b => b.type === 'house' && b.k === v.k && b.progress >= 1 && b.estate !== 'quarters'); free.set(v.k, list); }
    while (list.length && (cnt.get(list[0]) || 0) >= homeRoom(list[0])) list.shift();
    if (list.length) { v.home = list[0]; cnt.set(list[0], (cnt.get(list[0]) || 0) + 1); }
  }
}

// ---------- siting ----------
let pgrid = null;
function peopleGrid() { const N = S.W * S.H; if (!pgrid || pgrid.length !== N) pgrid = new Uint8Array(N); else pgrid.fill(0); for (const v of S.villagers) { const tx = Math.floor(v.x / T), ty = Math.floor(v.y / T); if (inB(tx, ty)) pgrid[idx(tx, ty)] = 1; } return pgrid; }
function siteOK(tx, ty, w, h, kind, comp, pg, clear) {
  let trees = 0;
  for (let y = ty; y < ty + h; y++) for (let x = tx; x < tx + w; x++) {
    if (!inB(x, y)) return false; const i = idx(x, y);
    if (landComp[i] !== comp || pg[i]) return false;
    if (occ[i] !== 0) { if (clear && occ[i] <= 2) trees++; else return false; }
    const t = tile[i]; if (!(t === 3 || (t === 4 && kind !== 'farm')) || river[i]) return false;
    if ((kind !== 'farm' && S.wear[i] > 110) || isRoad(i) || innOn(x, y)) return false;
  }
  // a clear strip all round, except that houses may share a party wall with the houses beside them, in terraced rows
  const terrace = kind === 'house';
  for (let y = ty - 1; y <= ty + h; y++) for (let x = tx - 1; x <= tx + w; x++) {
    if (!inB(x, y)) return false; const o = occ[idx(x, y)];
    if (o >= 3) { if (terrace && (x === tx - 1 || x === tx + w) && y >= ty && y < ty + h && o === 3 && sideHouse(x, y, ty)) continue; return false; }
  }
  if (kind !== 'farm' && kind !== 'tower' && kind !== 'well') for (let x = tx; x < tx + w; x++) if (blocked(x, ty + h) && occ[idx(x, ty + h)] !== 1) return false;
  return 1 + trees;
}
// fields: each worked by many hands and yielding as much as several of the old strips, so a town is ringed by a few
// broad fields rather than a sprawl of small ones (life.js's farmYield scales the harvest to match)
const FIELD_YIELD = 3.5;
const farmWant = (K, pop) => Math.min(24, cashCrop(K) ? Math.floor(pop / 9) + 2 : Math.floor(pop / 18) + 1);
// a town with more fields than it needs (a save from before the fields grew richer) lets the farthest go to grass
function trimFarms() {
  for (const K of S.kingdoms) {
    if (K.abandoned) continue;
    const mine = S.farms.filter(f => f.k === K.id && !f.estate), want = farmWant(K, K.pop);
    if (mine.length <= want + 1) continue;
    mine.sort((a, b) => Math.hypot(b.tx - K.fire.tx, b.ty - K.fire.ty) - Math.hypot(a.tx - K.fire.tx, a.ty - K.fire.ty));
    for (const f of mine.slice(0, Math.min(mine.length - want - 1, 6))) {
      if (f.res) continue;
      for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) occ[idx(f.tx + x, f.ty + y)] = 0;
      S.farms.splice(S.farms.indexOf(f), 1);
    }
  }
}
// is the building at (x, y) a finished house standing level with a row at ty, so a new one can join it wall to wall?
function sideHouse(x, y, ty) { for (const b of S.buildings) if (x >= b.tx && x < b.tx + b.w && y >= b.ty && y < b.ty + b.h) return b.type === 'house' && b.ty === ty && b.roof !== 9; return false; }
function closerToOther(K, tx, ty, dd) { for (const O of S.kingdoms) if (O !== K && Math.hypot(tx - O.fire.tx, ty - O.fire.ty + 1) < dd + 2) return true; return false; }
function findSite(K, w, h, kind, minR, maxR, loose) {
  const fx = K.fire.tx, fy = K.fire.ty - 1, pg = peopleGrid(); let best = null, bs = 1e9;
  for (let ty = Math.max(1, fy - maxR); ty <= Math.min(S.H - 2, fy + maxR); ty++) for (let tx = Math.max(1, fx - maxR); tx <= Math.min(S.W - 2, fx + maxR); tx++) {
    const cx = tx + w / 2 - .5 - fx, cy = ty + h / 2 - .5 - fy, dd = Math.hypot(cx, cy * 1.25);
    if (dd < minR || dd > maxR) continue;
    if (owner) { const o = owner[ty * S.W + tx]; if (o >= 0 && o !== K.id) continue; }
    if (closerToOther(K, tx, ty, loose ? dd * .5 : dd)) continue;
    const ok = siteOK(tx, ty, w, h, kind, K.comp, pg, kind !== 'dock'); if (!ok) continue;
    const tight = kind !== 'farm' && kind !== 'tower' && kind !== 'dock';
    let sc = (kind === 'tower' ? R(0, 10) : tight ? dd * 1.7 : dd) + (kind === 'farm' || kind === 'tower' ? R(0, 3.5) : R(0, 1.2)) + (ok - 1) * 2.5;
    if (kind !== 'farm' && kind !== 'tower' && kind !== 'dock') { let nb = 0; for (let y = ty - 2; y <= ty + h + 1; y++) for (let x = tx - 2; x <= tx + w + 1; x++) if (inB(x, y) && occ[idx(x, y)] === 3) nb++; sc -= Math.min(nb, 10) * .5;
      if (kind === 'house' && ((inB(tx - 1, ty) && occ[idx(tx - 1, ty)] === 3) || (inB(tx + w, ty) && occ[idx(tx + w, ty)] === 3))) sc -= 4; }   // join a terrace
    if (sc < bs) { bs = sc; best = { tx, ty }; }
  }
  return best;
}
function findDockSite(K, maxR) {
  const pg = peopleGrid(); let best = null, bs = 1e9;
  for (const s of shoreTiles.concat(riverShore)) {
    if (s[4] !== K.comp) continue; const rv = !isWater(s[0] + s[2], s[1] + s[3]);
    const dd = Math.hypot(s[0] - K.fire.tx, s[1] - K.fire.ty); if (dd > maxR || dd < 4) continue;
    const [dx, dy] = [s[2], s[3]];
    const tx = dx === 1 ? s[0] - 1 : s[0], ty = dy === 1 ? s[1] - 1 : s[1];
    let ok = true;
    for (let y = ty; y < ty + 2 && ok; y++) for (let x = tx; x < tx + 2; x++) { if (!inB(x, y)) { ok = false; break; } const i = idx(x, y); if (landComp[i] !== K.comp || occ[i] !== 0 || pg[i] || river[i] || !(tile[i] === 2 || tile[i] === 3)) { ok = false; break; } }
    if (!ok) continue;
    // open water in front, two deep
    for (let k = 0; k < 2 && ok; k++) for (let r = 1; r <= (rv ? 1 : 3); r++) { const x = dx ? (dx > 0 ? tx + 1 + r : tx - r) : tx + k, y = dy ? (dy > 0 ? ty + 1 + r : ty - r) : ty + k; if (!(rv ? isSail(x, y) : isWater(x, y))) { ok = false; break; } }
    if (!ok) continue;
    if (owner) { const o = owner[idx(tx, ty)]; if (o >= 0 && o !== K.id) continue; }
    if (closerToOther(K, tx, ty, dd)) continue;
    const sc = dd + R(0, 4); if (sc < bs) { bs = sc; best = { tx, ty, dir: [dx, dy] }; }
  }
  return best;
}
// the moorings off a dock: the water before it, then further out along the stream or the shore, spaced so that the
// hulls lying there do not lie on one another (a ship is drawn broadside, so berths side by side stand well apart),
// and kept clear of the town wall, so that none lies in a water gate
function dockBerths(b) {
  if (b._berths) return b._berths;
  const [dx, dy] = b.dir || [0, 1], near = [];
  for (let r = 1; r <= 4; r++) for (let k = 0; k < 2; k++) {
    const x = dx ? (dx > 0 ? b.tx + 1 + r : b.tx - r) : b.tx + k, y = dy ? (dy > 0 ? b.ty + 1 + r : b.ty - r) : b.ty + k;
    if (isSail(x, y)) near.push([x, y]);
  }
  if (!near.length) return (b._berths = []);
  const K = S.kingdoms[b.k], wall = new Set();
  if (K && K.walls && K.walls.segs) for (const s of K.walls.segs) { const sx = Math.floor(s.x / T), sy = Math.floor(s.y / T); for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) wall.add((sy + oy) * S.W + sx + ox); }
  const out = [], apart = (x, y) => out.every(o => Math.abs(o[2] - x) >= 3 || Math.abs(o[3] - y) >= 2);
  const seen = new Set(), q = near.map(([x, y]) => [x, y, 0]); for (const [x, y] of near) seen.add(y * S.W + x);
  for (let h = 0; h < q.length && out.length < 6; h++) {
    const [x, y, d] = q[h];
    if (!wall.has(y * S.W + x) && apart(x, y)) out.push([x * T + 4, y * T + 4, x, y]);
    if (d < 8) for (let k = 0; k < 4; k++) { const nx = x + DX[k], ny = y + DY[k], j = ny * S.W + nx; if (!seen.has(j) && isSail(nx, ny)) { seen.add(j); q.push([nx, ny, d + 1]); } }
  }
  if (!out.length) { const [x, y] = near[0]; out.push([x * T + 4, y * T + 4, x, y]); }
  // the berths on the dock's own side of the wall first; when those are full, ships lie in the river below the walls
  if (K && K.walls && K.walls.segs && typeof wallIn === 'function') { const ins = wallIn(K, b.tx * T + 8, b.ty * T + 8); out.sort((p, q) => (wallIn(K, q[0], q[1]) === ins) - (wallIn(K, p[0], p[1]) === ins)); }
  return (b._berths = out);
}
// where a visiting ship ties up: the berth with the fewest hulls lying at it or bound for it
function visitBerth(d) {
  const bs = dockBerths(d); if (bs.length < 2) return bs[0];
  let best = bs[0], bn = 1e9;
  for (const b of bs) {
    let n = 0;
    for (const s of S.ships) { if (Math.abs(s.x - b[0]) < 14 && Math.abs(s.y - b[1]) < 10) n++; else if (s.pts && s.pts.length && s.i < s.pts.length) { const e = s.pts[s.pts.length - 1]; if (Math.abs(e[0] - b[0]) < 4 && Math.abs(e[1] - b[1]) < 4) n++; } }
    if (n < bn) { bn = n; best = b; }
  }
  return best;
}
// once a town's wall is laid out, its docks' moorings are drawn again clear of it, and the ships lying there move
function reBerth(K) {
  for (const d of built(K, 'dock')) {
    d._berths = null; const bs = dockBerths(d); if (!bs.length) continue; let n = 0;
    for (const s of S.ships) if (s.home === d) { const b = bs[n++ % bs.length]; s.berth = b; if (s.task === 'moored') { s.x = b[0]; s.y = b[1]; } }
  }
}
function seatOK(tx, ty) { if (!inB(tx - 1, ty - 4) || !inB(tx + 2, ty)) return false; const c = landComp[idx(tx, ty)]; if (c < 0) return false; for (let y = ty - 4; y <= ty; y++) for (let x = tx - 1; x <= tx + 2; x++) { const i = idx(x, y); if ((tile[i] !== 3 && tile[i] !== 4) || river[i] || landComp[i] !== c || occ[i] >= 2) return false; } return true; }
// a capital on a strait could fall on either shore: the land it must stand on, named by a point well inland
const ANCHOR_LAND = { ottoman: [28.5, 41.3] };   // Konstantiniyye on the European side, not at Üsküdar
function findSeat(lon, lat, taken, maxD = 16, sep = 14, ref) {
  const ax = lonTile(lon), ay = latTile(lat); let best = null, bs = -1e9;
  const rx = Math.round(ref ? lonTile(ref[0]) : ax), ry = Math.round(ref ? latTile(ref[1]) : ay);
  const ac = inB(rx, ry) ? landComp[idx(rx, ry)] : -1;
  for (let ty = Math.max(5, Math.floor(ay - maxD)); ty < Math.min(S.H - 2, ay + maxD); ty++) for (let tx = Math.max(2, Math.floor(ax - maxD)); tx < Math.min(S.W - 3, ax + maxD); tx++) {
    const d = Math.hypot(tx - ax, ty - ay); if (d > maxD || !seatOK(tx, ty)) continue;
    const i = idx(tx, ty); if (coastDist[i] < 2 || (ac >= 0 && landComp[i] !== ac)) continue;
    if (taken.some(s => Math.hypot(s.tx - tx, s.ty - ty) < sep)) continue;
    const sc = -d + Math.min(coastDist[i], 4) * .4 + Math.random() * .5;
    if (sc > bs) { bs = sc; best = { tx, ty }; }
  }
  return best || (maxD < 70 ? findSeat(lon, lat, taken, maxD + 18, sep, ref) : null);
}

// ---------- founding ----------
function placeName(civ, tx, ty, used) { const L = PLACES[civ]; if (!L || !S.kingdoms.some(k => k.civ === civ)) return null; const lo = tLon(tx), la = tLat(ty); let best = null, bd = 14; for (const n in L) { if (used.has(n)) continue; const d = Math.hypot(L[n][0] - lo, L[n][1] - la); if (d < bd) { bd = d; best = n; } } return best; }
function makeKingdom(civ, tx, ty, opts = {}) {
  const C = CIV[civ], used = new Set(S.kingdoms.map(k => k.name));
  // a spare name from the crown's list, but never one whose real place lies across the ocean (no Québec in France)
  const fits = t => { const p = PLACES[civ] && PLACES[civ][t]; return !p || (p[0] > -20 && p[1] > 35 ? 'europe' : p[0] > -20 ? 'africa' : 'americas') === regionAt(tx, ty); };
  const name = opts.name || placeName(civ, tx, ty, used) || C.towns.find(t => !used.has(t) && fits(t)) || (({ spanish: 'Nueva ', portuguese: 'Nova ', british: 'New ', french: 'Nouveau ', dutch: 'Nieuw ' }[civ] || 'New ') + pick(C.towns.filter(fits).length ? C.towns.filter(fits) : C.towns));
  const K = { id: S.kingdoms.length, civ, name, banner: C.banner, fire: { tx, ty }, comp: landComp[idx(tx, ty)], wood: 0, stone: 0, food: 0, gold: 0, sci: 0,
    goods: { sugar: 0, tobacco: 0, furs: 0, cloth: 0, guns: 0 }, captives: 0, fled: [], nextSlaver: RI(3, 7),
    rc: realm && realm[idx(tx, ty)] >= 0 ? realm[idx(tx, ty)] : CIV_ORDER.indexOf(civ),
    techs: opts.techs ? [...opts.techs] : [...START_TECH[civ]], research: null, flags: {}, grudge: {}, cd: 0, pop: 0, founded: dayNum(), graves: 0, nextFound: 0, shipSeq: RI(0, 5), parent: opts.parent ?? -1 };
  S.kingdoms.push(K);
  for (let y = K.fire.ty - 4; y <= K.fire.ty; y++) for (let x = K.fire.tx - 1; x <= K.fire.tx + 2; x++) clearTile(x, y);
  keepOcc(K);
  return K;
}
function settle(K, pop, rng) {
  const put = (type, minR, maxR, extra) => { const d = BT[type], s = findSite(K, d.w, d.h, type, minR, maxR); return s ? addBuilding(K, type, s.tx, s.ty, 1, extra) : null; };
  put('well', 2, 5); put('chapel', 2, 7); put('smithy', 3, 8); put('barracks', 3, 9); put('mill', 6, 13);
  if (pop >= 40) put('market', 2, 8);
  if (pop >= 55) put('college', 3, 11);
  if (has(K, 'ships')) { const s = findDockSite(K, 30); if (s) addBuilding(K, 'dock', s.tx, s.ty, 1, { dir: s.dir }); }
  // a town of 1492 huddles close around its square: only a few farmsteads stand out among the fields. Enough houses
  // to lodge everyone and a few more, counting the upper storeys of the townhouses by the square
  K.pop = pop;
  const houses = Math.ceil(pop / 4) + 1;
  for (let n = 0, room = 0; n < houses && room < pop + 4; n++) { const far = n > houses * .93; const h = put('house', far ? 7 : 2, far ? 12 : 8, far && rng() < .6 ? { roof: 9 } : undefined) || put('house', 2, 11) || put('house', 2, 15); if (h) room += homeRoom(h); }
  const fieldR = clamp(Math.round((4 + Math.sqrt(Math.max(pop, 8)) * .9) * .75), 6, 12);   // the fields lie outside the houses, not among them
  for (let n = 0; n < 1 + Math.floor(pop / 30); n++) put('tower', 9, 18);
  for (let n = 0; n < Math.ceil(pop / 18); n++) { const s = findSite(K, 3, 2, 'farm', fieldR, fieldR + 12) || findSite(K, 3, 2, 'farm', 6, 24); if (!s) break; const f = addFarm(K, s.tx, s.ty, isTrop(s) ? pick(['growing', 'growing', 'ripe', 'bare']) : pick(['growing', 'growing', 'bare'])); f.g = f.state === 'ripe' ? 1 : f.state === 'growing' ? R(0, isTrop(s) ? .9 : .3) : 0; }
  K.wood = 90 + pop * .6; K.stone = 50 + pop * .4; K.food = pop * 4.5; K.gold = (K.civ === 'aztec' || K.civ === 'akan' || K.civ === 'songhai' ? 60 : 20) + pop * .3;
  if (AFRICAN.has(K.civ)) K.captives = RI(6, 14);
  const spots = [];
  for (let ty = K.fire.ty - 9; ty <= K.fire.ty + 7; ty++) for (let tx = K.fire.tx - 10; tx <= K.fire.tx + 10; tx++) if (inB(tx, ty) && landComp[idx(tx, ty)] === K.comp && !blocked(tx, ty) && occ[idx(tx, ty)] !== 4) spots.push([tx, ty]);
  const people = [];
  for (let n = 0; n < pop && spots.length; n++) {
    const [tx, ty] = pick(spots), r = rng(), a = r < .15 ? R(1, 11) : r < .85 ? R(16, 50) : R(50, 68);
    const v = makeVillager(K, tx * T + R(2, 6), ty * T + R(3, 7), { age: a }); v.timer = R(0, 5); people.push(v); S.villagers.push(v);
  }
  const adults = people.filter(v => age(v) >= 16 && v.sex === 'm');   // soldiering was men's work
  adults.sort((a, b) => (hasT(b, 'Brave') + hasT(b, 'Strong')) - (hasT(a, 'Brave') + hasT(a, 'Strong')));
  for (const v of adults.slice(0, Math.round(pop * .15))) makeSoldier(v, true);
  assignRoles(K);
}
function assignRoles(K) {
  const mine = S.villagers.filter(v => v.k === K.id && age(v) >= 14 && v.role === 'peasant');
  const scholars = S.villagers.filter(v => v.k === K.id && v.role === 'scholar').length, wantS = built(K, 'college').length * 4;
  for (const v of mine.filter(v => hasT(v, 'Curious') || hasT(v, 'Gifted')).slice(0, Math.max(0, wantS - scholars))) { v.role = 'scholar'; event(v, `began studies at the ${label(K, 'college')}`); }
  const priests = S.villagers.filter(v => v.k === K.id && v.role === 'priest').length, wantP = built(K, 'chapel').length * 2;
  for (const v of mine.filter(v => v.role === 'peasant' && hasT(v, 'Devout')).slice(0, Math.max(0, wantP - priests))) { v.role = 'priest'; event(v, `took holy orders at the ${label(K, 'chapel')}`); }
}

function newWorld(seed) {
  resetTransient();
  const W = WORLD_W, H = WORLD_H;
  S = { seed, W, H, t: 7 / 24, trees: [], rocks: [], buildings: [], farms: [], villagers: [], sheep: [], ships: [], kingdoms: [], wear: new Uint8Array(W * H),
    weather: { kind: 'clear', int: .1, target: .1, timer: R(80, 200) }, flags: {}, nextConflict: RI(4, 7), raid: null, raids: [], wars: [] };
  buildTerrain(seed, W, H);
  const rng = mulberry32(seed + 7), seats = [];
  for (const c of CIV_ORDER) { const s = findSeat(...ANCHORS[c], seats, undefined, undefined, ANCHOR_LAND[c]); if (!s) continue; seats.push(s); const K = makeKingdom(c, s.tx, s.ty); K.coreR = 12 + Math.sqrt(START_POP[c]) * 1.7; K.startPop = START_POP[c]; }
  for (const o of OUTPOSTS) { const s = findSeat(...o.at, seats, 10, 8); const P = S.kingdoms.find(k => k.civ === o.civ); if (!s || !P) continue; seats.push(s); const K = makeKingdom(o.civ, s.tx, s.ty, { name: o.name, parent: P.id }); K.coreR = 9; K.startPop = o.pop; }
  forestReset(); genWild(true);
  // each town's own ground is cleared, and its core thinned to the odd tree (those patches come to life, and are kept)
  for (const K of S.kingdoms) { const cr = Math.ceil(Math.max(7, K.coreR * .6));
    for (let y = -cr; y <= cr; y++) for (let x = -cr; x <= cr; x++) { const tx = K.fire.tx + x, ty = K.fire.ty + y; if (!inB(tx, ty)) continue; const i = idx(tx, ty), o = occ[i]; if (o !== 1 && o !== 2) continue;
      const d = Math.hypot(x, (y + 1) * 1.15); if (d < 7) clearTile(tx, ty); else if (o === 1 && d < K.coreR * .6 && landComp[i] === K.comp && tile[i] !== 2 && hash2(tx + 31, ty + 57) > .05) clearTile(tx, ty); } }
  for (const K of S.kingdoms) settle(K, Math.round(K.startPop * 1.5), rng);   // half as many again as the old towns, to people the larger map
  initEconomy();
  countPop(); assignHomes(); computeTerritory();
  const grass = []; for (let i = 0; i < W * H; i++) if (tile[i] === 3 && !occ[i] && compSize[landComp[i]] > 300 && owner[i] < 0) grass.push(i);
  for (let n = 0; n < 160 && grass.length; n++) { const i = pick(grass); S.sheep.push(makeSheep((i % W) * T + 4, ((i / W) | 0) * T + 5)); }
  for (const K of S.kingdoms) for (const d of built(K, 'dock')) { launchShip(K, d, 'fisher', true); launchShip(K, d, 'fisher', true); if (has(K, 'nav')) { launchShip(K, d, 'merchant', true); if (K.pop >= 60) launchShip(K, d, 'warship', true); } }
  clearLog();
  log(`The Atlantic world, 1492. ${S.kingdoms.length} peoples on three continents, and an ocean the Europeans are about to cross.`);
  const big = S.kingdoms.find(K => K.civ === 'spanish') || S.kingdoms[0];
  cam.x = big.fire.tx * T - VW / 2; cam.y = big.fire.ty * T - VH / 2; clampCam();
  SI = seasonInfo(); renderTerrainAll();
}
function countPop() {
  for (const K of S.kingdoms) K.pop = 0;
  for (const v of S.villagers) S.kingdoms[v.k].pop++;
  for (const v of awayVillagers()) S.kingdoms[v.k].pop++;
}

// ---------- pathfinding ----------
let pathPrev = null, pathQ = null, pathSeen = null, pathStamp = 0;
// breadth-first over walkable tiles, with the walkability test inlined; capped so a search for
// something unreachable gives up instead of flooding the whole continent
// which pocket of walkable land each tile belongs to (4-connected, which is the same as the search's
// 8 directions with no corner cutting). A search for a place in another pocket fails at once instead of
// flooding the whole continent. Rebuilt a slice at a time after buildings, walls or rocks change;
// between rebuilds it can only be out of date, and then it is consulted no further than it is sure.
const WL_UNKNOWN = 65535;
let wlab = null, wlabJob = null, wlabQ = null, walkDirty = 0, wlabT = 0;
// tiles that changed: ones made solid leave their pocket (which may now be split in two: a rebuild will tell,
// and until then the labels only claim too much); ones opened join the pocket around them, and where they
// join two pockets the labels are rebuilt soon
function walkRect(x0, y0, w, h) {
  const lab = wlab, W = S.W, H = S.H; if (!lab || lab.length !== W * H) return;
  if (wlabJob) walkDirty = Math.max(walkDirty, 1);
  const tl = tile, oc = occ, walk = i => { const tt = tl[i]; if (tt < 2 || tt === 5) return false; const o = oc[i]; return o !== 2 && o !== 3 && o !== 5; };
  let open = [];
  for (let y = Math.max(0, y0); y < Math.min(H, y0 + h); y++) for (let x = Math.max(0, x0); x < Math.min(W, x0 + w); x++) {
    const i = y * W + x; if (!walk(i)) { if (lab[i]) { lab[i] = 0; walkDirty = Math.max(walkDirty, 1); } } else if (!lab[i]) open.push(i);
  }
  for (let pass = 0; pass < 4 && open.length; pass++) {
    const rest = [];
    for (const i of open) {
      const x = i % W; let a = 0, join = false;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) { if (j < 0 || j >= W * H) continue; const l = lab[j]; if (!l) continue; if (!a) a = l; else if (l !== a) join = true; }
      if (!a) { rest.push(i); continue; }
      lab[i] = join ? WL_UNKNOWN : a; if (join) walkDirty = 2;
    }
    open = rest;
  }
  for (const i of open) lab[i] = WL_UNKNOWN;
}
function wlabStep(budget) {
  const W = S.W, N = W * S.H, J = wlabJob, lab = J.lab, q = wlabQ, tl = tile, oc = occ;
  const walk = i => { const tt = tl[i]; if (tt < 2 || tt === 5) return false; const o = oc[i]; return o !== 2 && o !== 3 && o !== 5; };
  let { i, h, t, nc } = J;
  while (budget > 0) {
    if (h < t) {
      const c = q[h++], x = c % W; budget--;
      if (x > 0 && !lab[c - 1] && walk(c - 1)) { lab[c - 1] = nc; q[t++] = c - 1; }
      if (x < W - 1 && !lab[c + 1] && walk(c + 1)) { lab[c + 1] = nc; q[t++] = c + 1; }
      if (c >= W && !lab[c - W] && walk(c - W)) { lab[c - W] = nc; q[t++] = c - W; }
      if (c < N - W && !lab[c + W] && walk(c + W)) { lab[c + W] = nc; q[t++] = c + W; }
      continue;
    }
    if (i >= N) { wlab = lab; wlabJob = null; return true; }
    for (const end = Math.min(N, i + budget * 8); i < end; i++) if (!lab[i] && walk(i)) break;
    budget -= 64;
    if (i < N && !lab[i] && walk(i)) { nc = Math.min(nc + 1, WL_UNKNOWN); h = t = 0; lab[i] = nc; q[t++] = i; i++; }
  }
  Object.assign(J, { i, h, t, nc }); return false;
}
function wlabStart() { const N = S.W * S.H; if (!wlabQ || wlabQ.length !== N) wlabQ = new Int32Array(N); wlabJob = { lab: new Uint16Array(N), i: 0, h: 0, t: 0, nc: 0 }; walkDirty = 0; wlabT = 0; }
function updWalkLabels(dt) {
  if (!wlab || wlab.length !== S.W * S.H) { if (!wlabJob) wlabStart(); while (!wlabStep(1e9)); return; }
  wlabT += dt;
  if (!wlabJob && walkDirty && wlabT > (walkDirty === 2 ? 3 : 60)) wlabStart();
  if (wlabJob) wlabStep(200000);
}
// can the search starting at s reach any tile of the box [x0,y0,x1,y1]? false only when the labels are sure
function boxReachable(s, box) {
  const lab = wlab; if (!lab || lab.length !== S.W * S.H) return true;
  const W = S.W, H = S.H; let a = lab[s], b = 0, c = 0;
  if (a === WL_UNKNOWN) return true;
  if (!a) { // standing on something solid: whatever pockets lie around
    const sx = s % W, sy = (s / W) | 0;
    for (let d = 0; d < 8; d++) { const nx = sx + DX[d], ny = sy + DY[d]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const l = lab[ny * W + nx]; if (!l) continue; if (l === WL_UNKNOWN) return true; if (!a) a = l; else if (l !== a && !b) b = l; else if (l !== a && l !== b) c = l; }
    if (!a) return true;
  }
  const x0 = Math.max(0, Math.floor(box[0])), y0 = Math.max(0, Math.floor(box[1])), x1 = Math.min(W - 1, Math.ceil(box[2])), y1 = Math.min(H - 1, Math.ceil(box[3]));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const l = lab[y * W + x]; if (l && (l === a || l === b || l === c || l === WL_UNKNOWN)) return true; }
  return false;
}
const boxed = (g, x0, y0, x1, y1) => { g.box = [x0, y0, x1, y1]; return g; };
function findPath(sx, sy, goal, maxNodes = 90000) {
  const av = avoidOn ? avoidMask : null, avId = avoidId;
  const W = S.W, H = S.H, N = W * H;
  if (!pathPrev || pathPrev.length !== N) { pathPrev = new Int32Array(N); pathQ = new Int32Array(N); pathSeen = new Uint32Array(N); pathStamp = 0; }
  const s = clamp(sy, 0, H - 1) * W + clamp(sx, 0, W - 1);
  if (goal.box) {
    if (!boxReachable(s, goal.box)) return null;
    // first a way that crosses rivers only by bridges; a ford only where there is no bridge within reach at all
    if (!dryOnly && !bridging) { dryOnly = true; let p; try { p = findPathA(s, goal, Math.min(maxNodes, 15000)); } finally { dryOnly = false; } if (p) return p; }
    return findPathA(s, goal, maxNodes);
  }
  // an open search has no costs to weigh: it first looks for a way that crosses rivers only by a bridge, and wades
  // only if there is none
  if (!dryOnly) { dryOnly = true; let p; try { p = findPath(sx, sy, goal, Math.min(maxNodes, 15000)); } finally { dryOnly = false; } if (p) return p; }
  const dry = dryOnly, rv = river, rm = roadMask;
  const prev = pathPrev, q = pathQ, seen = pathSeen, st = ++pathStamp, tl = tile, oc = occ, wl = walkWalls ? wallSolid : null, gi = gatesIgnore;
  const solid = i => { const tt = tl[i]; if (tt < 2 || tt === 5) return true; if (dry && rv[i] && !(rm && (rm[i] & 256))) return true; const o = oc[i]; return o === 2 || o === 3 || o === 5 || (av !== null && av[i] === avId) || (wl !== null && wl[i] !== 0 && (wl[i] === 1 || !gi)); };
  let h = 0, t = 0; prev[s] = -1; seen[s] = st; q[t++] = s;
  while (h < t) {
    if (h > maxNodes) return null;
    const c = q[h++], cx = c % W, cy = (c / W) | 0;
    if (c !== s && goal(cx, cy)) { const p = []; let k = c; while (k !== s) { p.push([k % W, (k / W) | 0]); k = prev[k]; } return p.reverse(); }
    for (let d = 0; d < 8; d++) {
      const nx = cx + DX[d], ny = cy + DY[d]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const ni = ny * W + nx; if (seen[ni] === st || solid(ni)) continue;
      if (d >= 4 && (solid(cy * W + nx) || solid(ny * W + cx)) && !(rm && (rm[c] & (1 << d)) && bankOK(cy * W + nx) && bankOK(ny * W + cx))) continue;   // a road bridge may run aslant over a river
      seen[ni] = st; prev[ni] = c; q[t++] = ni;
    }
  }
  return null;
}
// a search toward a known place: A*, steered by the distance in steps to the goal's box, so a walk of
// two hundred tiles opens a few thousand tiles rather than a flood of every one within two hundred
let aG = null, aDone = null, dryOnly = false;
// set while a road is being surveyed: a river is no wall but a bridge to build, dearer than a few tiles of open ground
// but far cheaper than a day's march upstream to find a way round
let bridging = false;
// the cost of a step over open ground: townsfolk going about their day keep to the roads and tracks (8, four times a
// road), and strike across country only in an emergency, as soldiers, raiders and everyone else do (5)
let openCost = 5;
// a corner beside a diagonal step of road is no obstacle if it is only river (the bridge spans it), or open ground
const bankOK = i => { const t = tile[i]; if (t < 2 || t === 5) return false; const o = occ[i]; return !(o === 2 || o === 3 || o === 5) && !(walkWalls && wallSolid && wallSolid[i]); };
function findPathA(s, goal, maxNodes) {
  const av = avoidOn ? avoidMask : null, avId = avoidId, W = S.W, H = S.H, N = W * H, tl = tile, oc = occ;
  if (!aG || aG.length !== N) { aG = new Int32Array(N); aDone = new Uint32Array(N); }
  const prev = pathPrev, seen = pathSeen, st = ++pathStamp, G = aG, done = aDone;
  const [bx0, by0, bx1, by1] = goal.box;
  const hOf = (x, y) => Math.max(x < bx0 ? bx0 - x : x > bx1 ? x - bx1 : 0, y < by0 ? by0 - y : y > by1 ? y - by1 : 0);
  const wl = walkWalls ? wallSolid : null, gi = gatesIgnore;
  const dry = dryOnly, rv0 = river, rm0 = roadMask;
  const solid = i => { const tt = tl[i]; if (tt < 2 || tt === 5) return true; if (dry && rv0[i] && !(rm0 && (rm0[i] & 256))) return true; const o = oc[i]; return o === 2 || o === 3 || o === 5 || (av !== null && av[i] === avId) || (wl !== null && wl[i] !== 0 && (wl[i] === 1 || !gi)); };
  // what a step costs: along a road 2, over open ground 5, through a river (where no road bridges it) 150, so walkers
  // keep to the roads where they lead their way and wade a river only when there is no bridge or ford near
  const rm = roadMask, rv = river, ford = bridging ? 16 : 150, oc5 = openCost, cost = (i, diag) => (rm && (rm[i] & 256) ? 2 : rv[i] ? ford : oc5) + (diag ? 1 : 0);
  heap.n = 0; prev[s] = -1; seen[s] = st; G[s] = 0; heapPush(s, hOf(s % W, (s / W) | 0) * 16384);
  let opened = 0;
  while (heap.n > 0) {
    const c = heapPop(); if (done[c] === st) continue; done[c] = st;
    if (++opened > maxNodes) return null;
    const cx = c % W, cy = (c / W) | 0;
    if (c !== s && goal(cx, cy)) { const p = []; let k = c; while (k !== s) { p.push([k % W, (k / W) | 0]); k = prev[k]; } return p.reverse(); }
    for (let d = 0; d < 8; d++) {
      const nx = cx + DX[d], ny = cy + DY[d]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const ni = ny * W + nx; if (done[ni] === st || solid(ni)) continue;
      const g = G[c] + cost(ni, d >= 4); if (seen[ni] === st && G[ni] <= g) continue;
      if (d >= 4 && (solid(cy * W + nx) || solid(ny * W + cx)) && !(rm && (rm[c] & (1 << d)) && bankOK(cy * W + nx) && bankOK(ny * W + cx))) continue;   // a road bridge may run aslant over a river
      // straight steps first among equals, so paths don't wander in needless zig-zags
      seen[ni] = st; G[ni] = g; prev[ni] = c; const h = hOf(nx, ny) * 3; heapPush(ni, (g + h) * 16384 + h * 2 + (d >= 4 ? 1 : 0));
    }
  }
  return null;
}
const adjTo = (tx, ty) => boxed((x, y) => Math.max(Math.abs(x - tx), Math.abs(y - ty)) === 1, tx - 1, ty - 1, tx + 1, ty + 1);
const adjRect = (rx, ry, w, h) => boxed((x, y) => x >= rx - 1 && x <= rx + w && y >= ry - 1 && y <= ry + h && !(x >= rx && x < rx + w && y >= ry && y < ry + h), rx - 1, ry - 1, rx + w, ry + h);
const atTile = (tx, ty) => boxed((x, y) => x === tx && y === ty, tx, ty, tx, ty);
function pathFor(u, goal) {
  const sx = Math.floor(u.x / T), sy = Math.floor(u.y / T); let calm = false;
  if (goal(sx, sy)) return [];
  // one who has just failed to find a way somewhere does not search the whole country again a moment later
  if (u.pfT && S.t < u.pfT) return null;
  // a tick has only so much time for searching out ways: past it, ordinary townsfolk about their business wait a
  // moment and ask again (not counted as a failure). Soldiers, raiders and anyone in danger are never kept waiting
  pathBusy = false;
  if (pathMsTick > 8 && u.role && !u.rd && !u.relief && !u.landWar && u.state !== 'refuge' && !(u.k !== undefined && S.kingdoms[u.k] && underAttack(S.kingdoms[u.k]))) { pathBusy = true; return null; }
  // townsfolk are never sent to stand in a river
  if (u.role && !u.rd && goal.box && goal.box[0] === goal.box[2] && goal.box[1] === goal.box[3]) { const gi = idx(goal.box[0], goal.box[1]); if (inB(goal.box[0], goal.box[1]) && river[gi] && !isRoad(gi)) return null; }
  // townsfolk keep to the gates of walled towns (walls.js): no climbing walls, no passing a shut gate
  wallMaskUpdate(); walkWalls = (!!u.role && !u.rd && !u.relief) || !!u.wallAware;
  if (walkWalls && goal.box && gateBars(sx, sy, (goal.box[0] + goal.box[2]) / 2, (goal.box[1] + goal.box[3]) / 2)) { walkWalls = false; return null; }
  let p;
  try {
    // shut in behind a closed gate, a search need not look beyond the walls
    const pent = walkWalls && shutRings.some(([cx, cy, r]) => Math.hypot(sx - cx, sy - cy) < r);
    // the search is sized to the trip: a walk across town need not look a hundred miles round for a way that is not there
    const gd = goal.box ? Math.hypot((goal.box[0] + goal.box[2]) / 2 - sx, (goal.box[1] + goal.box[3]) / 2 - sy) : 400;
    const Ku = u.k !== undefined ? S.kingdoms[u.k] : null;
    calm = !!(u.role && !u.rd && !u.relief && Ku && !underAttack(Ku) && u.state !== 'refuge' && !/fleeing|douse|fire/.test(u.doing || ''));
    if (calm) openCost = 8;
    const t0 = performance.now(); p = findPath(sx, sy, goal, pent ? 5000 : clamp(Math.round(gd * gd * 12), 8000, 90000)); pathMsTick += performance.now() - t0;
    // long journeys keep to the highways: townsfolk, traders and armies alike (maroons, settlers and estate hands
    // are the ones who strike out across open country, and they do not path through here as townsfolk)
    if (p && (u.role || u.landWar) && !u.post && !(u.rd && u.rd.maroonRaid) && p.length > ROAD_MIN && Math.hypot(p[p.length - 1][0] - sx, p[p.length - 1][1] - sy) > ROAD_MIN * .8) p = byRoad(sx, sy, p, goal) || p;
  } finally { walkWalls = false; openCost = 5; }
  if (!p) { u.pfT = S.t + R(.02, .04); return null; }   // a few game minutes before trying again
  u.pfT = 0;
  // townsfolk who must still go a long way over open ground outside the town: the town notes the want of a track there
  if (calm && goal.box && p.length > 12 && roadMask) {
    const K = S.kingdoms[u.k], [px, py] = plaza(K), tr = townR(K) * 1.1; let off = 0, far = null, fd = 0;
    // the track is wanted out at the far end of the walk over open ground, wherever the walk begins
    for (const [x, y] of [[sx, sy], ...p]) { if (isRoad(idx(x, y))) continue; const d = Math.hypot(x - px, y - py); if (d > tr) { off++; if (d > fd) { fd = d; far = [x, y]; } } }
    // only for work out in the town's own country: a walk to another town goes by the highway or the ships, and its
    // traffic never wears a road of its own between them
    if (off > 10 && far && !u.trip && fd < tr + 35 && !S.kingdoms.some(O => O !== K && !O.abandoned && Math.hypot(O.fire.tx - far[0], O.fire.ty - far[1]) < townR(O) + 12)) { const [gx, gy] = far, q = K._trq || (K._trq = []); if (q.length < 12 && !q.some(([x, y]) => Math.abs(x - gx) + Math.abs(y - gy) < 6)) q.push([gx, gy]); }
  }
  // townsfolk who must go far round a river to reach somewhere close by: the town notes the want of a bridge there
  if (u.role && !u.rd && u.k !== undefined && goal.box && p.length > 12) {
    const gx = (goal.box[0] + goal.box[2]) >> 1, gy = (goal.box[1] + goal.box[3]) >> 1, gd = Math.hypot(gx - sx, gy - sy);
    if (gd < 45 && p.length > gd * 1.8 + 8) { const K = S.kingdoms[u.k]; if (K && !K.abandoned) { K._brq = K._brq || []; if (K._brq.length < 8) K._brq.push([sx, sy, gx, gy, p.length]); } }
  }
  return p.map(([x, y]) => [x * T + T / 2 + R(-1.5, 1.5), y * T + T / 2 + R(0, 2.5)]);
}
// the ground sets the pace, as it sets the cost of a route: a road is easiest, open ground slower, and a river with
// no bridge is waded slowly, waist-deep, against the current
// everyone afoot goes at this share of their old pace: a man walking the open road makes about 4 (half a tile a second)
const PACE = .58;
// within a town the lanes are narrow and crowded, carts and stalls and folk at their doors: no one, soldier or
// townsman, goes faster there than over open ground. Which tiles lie in a town is kept on a coarse grid of 4-tile
// cells, redrawn now and then as towns grow
let townGrid = null, townGridT = -1;
function inTownAt(tx, ty) {
  if (!townGrid || S.t - townGridT > .1 || townGridT > S.t) {
    const gw = Math.ceil(S.W / 4), gh = Math.ceil(S.H / 4); if (!townGrid || townGrid.length !== gw * gh) townGrid = new Uint8Array(gw * gh); else townGrid.fill(0);
    townGridT = S.t;
    for (const K of S.kingdoms) { if (K.abandoned || !K.fire) continue; const r = townR(K) + 1, cx = K.fire.tx / 4, cy = K.fire.ty / 4, rc = r / 4;
      for (let y = Math.max(0, Math.floor(cy - rc)); y <= Math.min(gh - 1, Math.ceil(cy + rc)); y++) for (let x = Math.max(0, Math.floor(cx - rc)); x <= Math.min(gw - 1, Math.ceil(cx + rc)); x++)
        if (Math.hypot(x + .5 - cx, y + .5 - cy) <= rc + .35) townGrid[y * gw + x] = 1; }
  }
  return townGrid[(ty >> 2) * Math.ceil(S.W / 4) + (tx >> 2)] === 1;
}
function groundMul(x, y, army) {
  const tx = Math.floor(x / T), ty = Math.floor(y / T); if (!inB(tx, ty)) return 1;
  const i = idx(tx, ty); if (river[i] && !(roadMask && (roadMask[i] & 256))) return .15;
  if (inTownAt(tx, ty)) return .6;
  if (roadMask && (roadMask[i] & 256)) return roadOwn && roadOwn[i] < 0 ? .8 : 1;   // an unkept road is rutted and overgrown
  return army ? .5 : .6;   // an army's carts and guns are slower off the road than a man on foot
}
function stepPath(u, dt, sp) {
  let dist = PACE * (sp || u.speed * (u.k !== undefined && isChild(u) ? .85 : 1)) * dt * groundMul(u.x, u.y, u.landWar && u.state === 'march');
  while (dist > 0 && u.path && u.path.length) {
    const [tx, ty] = u.path[0], dx = tx - u.x, dy = ty - u.y, d = Math.hypot(dx, dy);
    if (Math.abs(dx) > .2) u.face = dx > 0 ? 1 : -1;
    if (d <= dist) { u.x = tx; u.y = ty; u.path.shift(); dist -= d; u.step += d; }
    else { u.x += dx / d * dist; u.y += dy / d * dist; u.step += dist; dist = 0; }
  }
  return !u.path || !u.path.length;
}
// a walk of more than a few miles is a journey: once out on the open road a traveller goes at a carter's pace,
// stops for the night at an inn or under a hedge, and a trip between two towns takes days, not an afternoon
// townsfolk go about at an unhurried walk, burdened and in no rush: six tenths of the old pace
const WALK = .6;
// any walk of more than a few hundred paces goes by the roads and streets where they lead; only the last stretch, to the
// woods, the quarry or the field itself, is over open ground
const ROAD_MIN = 15;
const TRIP_MIN = 45, TRIP_PACE = .28, TRIP_EDGE = 14;
let pathMsTick = 0, pathBusy = false;
function goTo(v, goal, onArrive, doing) { const p = pathFor(v, goal); if (!p) { if (!pathBusy) v.pathFails = (v.pathFails || 0) + 1; return false; } v.pathFails = 0; v.path = p; v.trip = p.length > TRIP_MIN && p.length && Math.hypot(p[p.length - 1][0] - v.x, p[p.length - 1][1] - v.y) > TRIP_MIN * .85 * T ? p.length : 0; /* a journey is measured as the crow flies, not by a long way round the walls */ v.state = 'walk'; v.onArrive = onArrive; if (doing) v.doing = doing; return true; }
function idle(v, t) { v.state = 'idle'; v.timer = t; }
function work(v, kind, time, cb) { v.state = 'work'; v.workKind = kind; v.timer = time * workMul(v); v.anim = 0; v.onDone = cb; }
function faceTo(v, px) { v.face = px > v.x ? 1 : -1; }
function reserve(v, o) { o.res = v.id; v.resv = o; }
function release(v) { if (v.resv) { if (v.resv.res === v.id) v.resv.res = 0; v.resv = null; } }
// a worker who died, was carried off, sailed away or was called to fight leaves a claim on a field, tree or rock;
// every few seconds the claims whose holder is gone or busy with something else are freed
let resSweepT = 0;
function sweepReservations(dt) {
  if ((resSweepT -= dt) > 0) return; resSweepT = 5;
  const held = new Map(); for (const v of S.villagers) if (v.resv) held.set(v.id, v.resv);
  for (const list of [S.farms, S.trees, S.rocks]) for (const o of list) if (o.res && held.get(o.res) !== o) o.res = 0;
}
function interrupt(v) { release(v); v.path = []; v.onArrive = null; v.onDone = null; v.workTarget = null; v.bob = null; v.carry = null; v.lying = false; v.state = 'idle'; v.timer = 0; }

// ---------- jobs ----------
const stockGoal = K => { const fx = K.fire.tx, fy = K.fire.ty; return boxed((x, y) => y >= fy - 1 && y <= fy + 1 && x >= fx - 1 && x <= fx + 2 && !(y === fy && (x === fx || x === fx + 1)), fx - 1, fy - 1, fx + 2, fy + 1); };
function deliver(v) {
  const K = kOf(v);
  const ok = goTo(v, stockGoal(K), () => {
    faceTo(v, (K.fire.tx + 1.5) * T);
    const a = v.amt;
    if (v.carry === 'wood') K.wood += a; else if (v.carry === 'stone') K.stone += a; else if (v.carry === 'fish' || v.carry === 'wheat') K.food += a; else if (v.carry === 'coin') K.gold += a; else if (v.carry === 'goods') { K.food += a; K.gold += a * .5 * (has(K, 'bank') ? 1.5 : 1); } else if (v.carry === 'cash') { const G = goodsOf(K); G[v.cashKind] = (G[v.cashKind] || 0) + a * .8; K.food += a * .4; }
    if (v.carry === 'wood' && CV(K).european && regionOf(K) === 'americas' && tLat(K.fire.ty) > 40) goodsOf(K).furs += a * .25;
    v.carry = null; v.amt = 0; idle(v, R(1, 3));
  }, 'carrying goods home');
  if (!ok) { v.carry = null; idle(v, 1); }
}
function nearestOf2(list, v, n, pred) {
  const vx = v.x / T, vy = v.y / T, best = [];
  for (const o of list) { if (!pred(o)) continue; const d = (o.tx - vx) ** 2 + (o.ty - vy) ** 2; if (best.length < n) { best.push([d, o]); best.sort((a, b) => a[0] - b[0]); } else if (d < best[n - 1][0]) { best[n - 1] = [d, o]; best.sort((a, b) => a[0] - b[0]); } }
  return best.length ? best[Math.floor(Math.random() * best.length)][1] : null;
}
const extra = v => hasT(v, 'Strong') ? 1 : 0;
function jobChop(v) {
  // timber comes from the woods at the town's edge, which are being cleared for its fields and houses anyway, and
  // from the coppices it replants there; no one tramps off into the far wilderness for a log
  const K = kOf(v), cx = K.fire.tx, cy = K.fire.ty, RR = woodR(K), ok2 = t => t.g >= 1 && !t.res && landComp[idx(t.tx, t.ty)] === K.comp && (t.tx - cx) ** 2 + (t.ty - cy) ** 2 < RR * RR;
  const wt = K._trk && K._trk.filter(t => t[2] === 'w').pop();   // the woods the town's track leads to, if it has one
  // timber felled beside a road or track first, so the woodcutter walks out and carts it home along the way
  const byWay = t => ok2(t) && roadMask && nearAnyRoad(t.tx, t.ty, 2);
  const tr = nearTrees({ x: (cx + .5) * T, y: cy * T }, 6, byWay) || (wt && nearTrees({ x: (wt[0] + .5) * T, y: wt[1] * T }, 6, ok2)) || nearTrees({ x: (cx + .5) * T, y: cy * T }, 6, ok2); if (!tr) return false;
  reserve(v, tr); v.occ = 'woodcutter';
  const ok = goTo(v, adjTo(tr.tx, tr.ty), () => {
    faceTo(v, tr.tx * T + T / 2); v.workTarget = tr;
    work(v, 'chop', R(4, 6.5), () => {
      release(v); v.workTarget = null;
      if (S.trees[tr.si] !== tr) return idle(v, 1);
      removeTree(tr);
      for (let k = 0; k < 7; k++) spawnP('chip', tr.tx * T + 4, tr.ty * T, R(-10, 10), R(-18, -5), R(.4, .8), [150, 110, 70]);
      if (Math.random() < .72) addTree(tr.tx, tr.ty, tr.kind, .03);
      v.carry = 'wood'; v.amt = (tr.kind === 'oak' ? 3 : 2) + extra(v); deliver(v);
    });
  }, 'heading out to fell timber');
  if (!ok) release(v); return ok;
}
// how far out a town's woodcutters and quarrymen go: the edge of town and the fields beyond, no further
const woodR = K => townR(K) + 16;
function jobMine(v) {
  // stone is cut at the town's own quarry, the rock nearest the town; a town with no rock within reach buys its
  // stone, or gets it from a mining estate whose own hands live out there
  const K = kOf(v), RR = woodR(K) + 6, fx = K.fire.tx, fy = K.fire.ty;
  // the rocks within reach of the town are listed once a day, not sought among every rock in the world each time
  if (!K._rk || K._rk.d !== dayNum() || K._rk.n !== S.rocks.length || K._rk.R !== RR) K._rk = { d: dayNum(), n: S.rocks.length, R: RR, l: S.rocks.filter(r => (r.tx - fx) ** 2 + (r.ty - fy) ** 2 < RR * RR) };
  const q = K._trk && K._trk.filter(t => t[2] === 'q').pop(), qp = q ? { x: (q[0] + .5) * T, y: q[1] * T } : { x: (fx + .5) * T, y: fy * T };
  const okR = r => !r.res && landComp[idx(r.tx, r.ty)] === K.comp && (r.tx - fx) ** 2 + (r.ty - fy) ** 2 < RR * RR;
  const rk = nearestOf2(K._rk.l, qp, 4, r => okR(r) && roadMask && nearAnyRoad(r.tx, r.ty, 2)) || nearestOf2(K._rk.l, qp, 4, okR);
  v.occ = 'mason';
  if (!rk) { // no rock on this island: cut coral stone on the beach
    const c = shoresNear(K.fire.tx, K.fire.ty, 40).filter(s => s[4] === K.comp && tile[idx(s[0], s[1])] === 2 && !blocked(s[0], s[1]) && Math.hypot(s[0] - K.fire.tx, s[1] - K.fire.ty) < 40); if (!c.length) return false;
    const s = pick(c);
    return goTo(v, atTile(s[0], s[1]), () => { if (s[2]) v.face = s[2]; work(v, 'mine', R(6, 8), () => { v.carry = 'stone'; v.amt = 1 + extra(v); deliver(v); }); }, 'off to cut coral stone');
  }
  reserve(v, rk);
  const ok = goTo(v, adjTo(rk.tx, rk.ty), () => {
    faceTo(v, rk.tx * T + T / 2); v.workTarget = rk;
    work(v, 'mine', R(5, 7), () => {
      release(v); v.workTarget = null;
      if (!S.rocks.includes(rk)) return idle(v, 1);
      rk.hp--; for (let k = 0; k < 6; k++) spawnP('chip', rk.tx * T + 4, rk.ty * T + 4, R(-12, 12), R(-18, -5), R(.3, .6), [170, 170, 176]);
      if (rk.hp <= 0) rk.hp = 4;   // a quarry face: cut back, and a fresh face opened
      rk.size = Math.max(1, Math.ceil(rk.hp / 2));
      v.carry = 'stone'; v.amt = 2 + extra(v); deliver(v);
    });
  }, 'off to the quarry');
  if (!ok) release(v); return ok;
}
// shore tiles bucketed by place, so a fisher looks only at the water near them
let shoreGrid = null, shoreGridOf = null;
function shoresNear(x, y, r) {
  if (shoreGridOf !== shoreTiles) { shoreGrid = new Map(); shoreGridOf = shoreTiles; for (const s of shoreTiles) { const k = ((s[1] / SB) | 0) * 4096 + ((s[0] / SB) | 0); let a = shoreGrid.get(k); if (!a) shoreGrid.set(k, a = []); a.push(s); } }
  const out = [], x0 = Math.floor((x - r) / SB), x1 = Math.floor((x + r) / SB), y0 = Math.floor((y - r) / SB), y1 = Math.floor((y + r) / SB);
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) { const a = shoreGrid.get(cy * 4096 + cx); if (a) for (const s of a) out.push(s); }
  return out;
}
function jobFish(v) {
  const K = kOf(v), vx = v.x / T, vy = v.y / T;
  const c = shoresNear(vx, vy, 26).filter(s => s[4] === K.comp && Math.abs(s[0] - vx) < 26 && Math.abs(s[1] - vy) < 26 && occ[idx(s[0], s[1])] === 0); if (!c.length) return false;
  const s = pick(c); v.occ = 'fisher';
  return goTo(v, atTile(s[0], s[1]), () => {
    v.bob = [s[0] * T + 4 + s[2] * R(9, 14), s[1] * T + 4 + s[3] * R(8, 13) + (s[2] ? R(-3, 3) : 0)];
    v.face = s[2] || (Math.random() < .5 ? 1 : -1);
    work(v, 'fish', R(10, 20), () => {
      v.bob = null;
      if (Math.random() < (hasT(v, 'Seafaring') ? .85 : .65)) {
        v.carry = 'fish'; v.amt = 2;
        if (Math.random() < .03) { v.amt = 6; event(v, 'landed a great tarpon'); log(`${fullName(v)} of ${K.name} landed a tarpon as long as a man.`, false, K); }
        deliver(v);
      } else idle(v, R(1, 2));
    });
  }, 'walking down to fish');
}
// a field that wants work: ripe ones first, chosen at random so the whole town does not queue for one unreachable plot
function farmToWork(K) {
  const ripe = [], bare = [];
  // a broad ripe field takes a whole gang of reapers; one sower is enough for a bare one
  for (const f of S.farms) if (f.k === K.id && !f.estate && (!f.res || f.state === 'ripe')) { if (f.state === 'ripe') ripe.push(f); else if (f.state === 'bare' && sowable(f)) bare.push(f); }
  return ripe.length ? pick(ripe) : bare.length ? pick(bare) : null;
}
// night falls on the road: the traveller turns in at the inn ahead and comes out at first light; with none within
// reach (a road too new to have one yet), they make camp by the roadside
function travellerNight(v, dt) {
  if (!v.inn && !v.camp) {
    const n = innNear(v.x, v.y, 24), tx0 = Math.floor(v.x / T), ty0 = Math.floor(v.y / T);
    // a path on foot to the inn door (never a beeline over a river or a bay); none, and they camp
    const p = n && findPath(tx0, ty0, atTile(n.tx + 1, n.ty + 2), 4000);
    if (p) { v.inn = n; v.innPath = p.map(([x, y]) => [x * T + 4, y * T + 4]); v.roadPath = v.path; v.path = v.innPath.slice(); }
    else {   // close by a town, they walk on and sleep there; only out in the country do they camp
      const tx = v.x / T, ty = v.y / T, town = S.kingdoms.some(K => !K.abandoned && Math.hypot(K.fire.tx - tx, K.fire.ty - ty) < 34);
      v.camp = town ? -1 : true;
    }
  }
  if (v.camp === -1) return false;
  if (v.camp) { if (hr0() >= 21.5 || hr0() < 5.5) { v.doing = 'camped by the roadside'; return true; } return false; }
  const n = v.inn;
  if (!v.hidden) {
    if (v.path.length) { stepPath(v, dt, v.speed * WALK); v.doing = `making for ${n.name}`; return true; }
    v.hidden = true; n.guests++; v.doing = `lodging at ${n.name}`; event(v, `put up for the night at ${n.name}`);
  }
  return true;
}
// back out of the inn: retrace the way to the road and go on where the journey left off
function leaveInn(v) {
  if (v.state === 'walk' && /lodging|camped|making for/.test(v.doing || '')) v.doing = 'on the road';
  if (v.inn) {
    if (v.hidden) { v.hidden = false; v.inn.guests = Math.max(0, v.inn.guests - 1); }
    if (v.state === 'walk' && v.roadPath) v.path = v.innPath.slice(0, v.innPath.length - v.path.length).reverse().concat(v.roadPath);
  }
  v.inn = null; v.innPath = v.roadPath = null; v.camp = false;
}
const hr0 = () => hour();
function jobFarm(v, f) {
  const K = kOf(v); if (f.state !== 'ripe') reserve(v, f); v.occ = 'farmer';
  const ok = goTo(v, boxed((x, y) => x >= f.tx && x < f.tx + f.w && y >= f.ty && y < f.ty + f.h, f.tx, f.ty, f.tx + f.w - 1, f.ty + f.h - 1), () => {
    const harvest = f.state === 'ripe';
    work(v, 'farm', R(5, 8), () => {
      release(v);
      if (harvest && f.state === 'ripe') { const amt = reap(f); if (GOODS[f.crop]) { v.carry = 'cash'; v.cashKind = f.crop; v.amt = Math.max(4, amt * .7); } else { v.carry = 'wheat'; v.amt = amt; } deliver(v); }
      else { if (f.state === 'bare' && sowable(f)) { f.state = 'growing'; f.g = 0; } idle(v, R(1, 3)); }
    });
  }, `off to the ${f.crop} fields`);
  if (!ok) release(v); return ok;
}
// a building out in the country (a watchtower, an estate's barns) is put up by a small crew, not the whole town
const farSite = (K, b) => Math.hypot(b.tx - K.fire.tx, b.ty - K.fire.ty) > woodR(K);
const crewOf = b => S.villagers.reduce((n, u) => n + (u.site === b && u.occ === 'builder' && (u.state === 'walk' || u.state === 'work') ? 1 : 0), 0);
function jobBuild(v, b) {
  const K = kOf(v); v.occ = 'builder'; v.site = b;
  if (!b._trk && roadMask) { b._trk = 1; const [px, py] = plaza(K); if (Math.hypot(b.tx - px, b.ty - py) > townR(K) * 1.1) roadJob(trackToG(K, b.tx + (b.w >> 1), b.ty + b.h, false)); }
  const ok = goTo(v, adjRect(b.tx, b.ty, b.w, b.h), () => {
    faceTo(v, (b.tx + b.w / 2) * T);
    work(v, 'build', 6, () => {
      if (!S.buildings.includes(b) || b.progress >= 1) return idle(v, 1);
      b.progress = Math.min(1, b.progress + 6 / BT[b.type].work);
      if (b.progress >= 1) completeBuilding(b);
      idle(v, R(.5, 2));
    });
  }, `going to build a ${label(K, b.type)}`);
  // a site nobody can reach (across water, walled in by rocks) is given up instead of being tried forever
  if (ok) b.noReach = 0;
  else if ((b.noReach = (b.noReach || 0) + 1) >= 6) {
    b.noReach = 0;
    if (b.progress < .3 && !b.charred && !b.upgrade) { setOcc(b, 0); const i = S.buildings.indexOf(b); if (i >= 0) S.buildings.splice(i, 1); }
    else b.skipUntil = dayNum() + 3;
  }
  return ok;
}
function completeBuilding(b) {
  const K = kOf(b), where = dirWord(b.tx - K.fire.tx, b.ty - K.fire.ty), wasRuin = b.charred, up = b.upgrade, L = label(K, b.type);
  b.charred = false; b.upgrade = false; b.hp = BT[b.type].hp * (b.stone ? 1.4 : 1); b.fire = 0;
  if (b.type === 'house' || b.type === 'college' || b.type === 'chapel') { assignHomes(); assignRoles(K); }
  if (!wasRuin && !up) streetFor(b);
  if (wasRuin) return log(`The ${L} ${where} of ${K.name} has been rebuilt.`, false, K);
  if (up) return Math.random() < .12 && log(`In ${K.name}, a family moved into their new ${b.stone ? 'stone ' : ''}house.`, false, K);
  if (b.type === 'house') { if (Math.random() < .2) log(`A new house is finished in ${K.name}.`, false, K); return; }
  if (b.type === 'dock') b._berths = null;
  const msg = { smithy: `The forge of ${K.name} is lit.`, barracks: `New ${L} raised in ${K.name}.`, chapel: `The ${L} of ${K.name} is consecrated.`, mill: `The ${L} of ${K.name} is complete.`, tower: `A ${L} now guards the ${where}ern approach to ${K.name}.`, market: `Merchants set out their wares in the new ${L} of ${K.name}.`, well: `A new ${L} in ${K.name}.`, college: `The ${L} of ${K.name} opens its doors to scholars.`, dock: `The ${L} of ${K.name} is ready to lay keels.` }[b.type];
  if (msg) log(msg, false, K);
}
function jobDouse(v, b) {
  return goTo(v, adjRect(b.tx, b.ty, b.w, b.h), () => {
    faceTo(v, (b.tx + b.w / 2) * T);
    work(v, 'douse', R(3, 5), () => { b.fire = Math.max(0, b.fire - .45); for (let k = 0; k < 6; k++) spawnP('drop', v.x + v.face * 5, v.y - 8, R(-6, 6) + v.face * 8, R(-14, -6), R(.3, .5), [150, 190, 230]); idle(v, R(.3, 1)); });
  }, 'running to fight a fire');
}
function jobPlant(v) {
  const K = kOf(v); if (S.trees.length > S.W * S.H * .24) return false;
  for (let k = 0; k < 20; k++) {
    const a = R(0, 6.28), d = R(8, 20), tx = Math.round(K.fire.tx + Math.cos(a) * d), ty = Math.round(K.fire.ty + Math.sin(a) * d * .8);
    if (!inB(tx, ty) || landComp[idx(tx, ty)] !== K.comp || tile[idx(tx, ty)] !== 3 || occ[idx(tx, ty)] !== 0 || S.wear[idx(tx, ty)] > 40) continue;
    return goTo(v, adjTo(tx, ty), () => { faceTo(v, tx * T + 4); work(v, 'farm', 3, () => { if (occ[idx(tx, ty)] === 0) addTree(tx, ty, coastDist[idx(tx, ty)] <= 3 ? 'palm' : 'oak', .03); idle(v, R(1, 3)); }); }, 'off to plant a sapling');
  }
  return false;
}
// the built-up heart of a town, in tiles: where its people pass the time between work and sleep
const townR = K => clamp(4 + Math.sqrt(Math.max(K.pop, 8)) * .9, 6, 17);
function jobWander(v, far) {
  const K = kOf(v), r = Math.round(townR(K) * (far ? 1.3 : .85)), cx = K.fire.tx, cy = K.fire.ty;
  for (let k = 0; k < 12; k++) {
    const tx = cx + RI(-r, r), ty = cy + RI(-Math.round(r * .8), Math.round(r * .8));
    if (Math.hypot(tx - cx, (ty - cy) * 1.25) > r) continue;
    if (!inB(tx, ty) || landComp[idx(tx, ty)] !== K.comp || blocked(tx, ty) || (river[idx(tx, ty)] && !isRoad(idx(tx, ty)))) continue;
    // a stroll keeps to the streets and lanes, or the heart of the town; no one rambles off over the open fields
    if (!isRoad(idx(tx, ty)) && Math.hypot(tx - cx, ty - cy) > townR(K) * .55) continue;
    return goTo(v, atTile(tx, ty), () => {
      idle(v, R(3, 9)); v.doing = 'taking it easy';
      if (flavorCooldown <= 0 && Math.random() < .07) {
        flavorCooldown = R(70, 140);
        const tr = v.traits.find(t => FLAVOR_TRAIT[t]);
        log(`${fullName(v)} of ${K.name} ${tr && Math.random() < .6 ? pick(FLAVOR_TRAIT[tr]) : pick(v.role === 'soldier' ? FLAVOR_GUARD : FLAVOR_IDLE)}`, false, K);
      }
    }, 'out for a stroll');
  }
  return false;
}
function jobPlay(v) {
  const K = kOf(v);
  for (let k = 0; k < 8; k++) { const tx = K.fire.tx + RI(-6, 7), ty = K.fire.ty + RI(-2, 6); if (inB(tx, ty) && !blocked(tx, ty) && !river[idx(tx, ty)]) return goTo(v, atTile(tx, ty), () => idle(v, R(1, 4)), pick(['playing tag', 'chasing chickens', 'playing at sailors', 'running errands'])); }
  return false;
}
function jobBeach(v) {
  const K = kOf(v), vx = v.x / T, vy = v.y / T;
  // each town keeps a list of its nearby beaches, refreshed daily, instead of searching the whole coastline
  if (!K.beachAt || K.beachAt !== dayNum()) { const fx = K.fire.tx, fy = K.fire.ty; K.beachAt = dayNum(); K.beach = shoreTiles.filter(s => s[4] === K.comp && Math.abs(s[0] - fx) < 30 && Math.abs(s[1] - fy) < 22); }
  // only the town's own waterfront, not a strand a mile off across the fields
  const tr = townR(K) * 1.1, c = K.beach.filter(s => Math.hypot(s[0] - K.fire.tx, s[1] - K.fire.ty) < tr && tile[idx(s[0], s[1])] === 2 && !blocked(s[0], s[1])); if (!c.length) return false;
  const s = pick(c);
  return goTo(v, atTile(s[0], s[1]), () => {
    if (s[2]) v.face = s[2]; idle(v, R(6, 14)); v.doing = 'gazing out to sea';
    if (flavorCooldown <= 0 && Math.random() < .12) { flavorCooldown = R(70, 140); log(`${fullName(v)} of ${K.name} ${pick(FLAVOR_BEACH)}`, false, K); }
  }, 'walking to the beach');
}
function jobStudy(v) {
  const K = kOf(v), c = built(K, 'college'); if (!c.length) return false; const b = pick(c);
  return goTo(v, adjRect(b.tx, b.ty, 2, 2), () => { faceTo(v, (b.tx + 1) * T); work(v, 'study', R(9, 13), () => { addSci(K, 1.2 * (hasT(v, 'Gifted') ? 2 : 1), v); idle(v, R(1, 3)); }); }, `off to the ${label(K, 'college')}`);
}
function jobPray(v) {
  const K = kOf(v), c = built(K, 'chapel'); if (!c.length) return false; const b = pick(c);
  return goTo(v, adjRect(b.tx, b.ty, 2, 2), () => { faceTo(v, (b.tx + 1) * T); work(v, 'pray', R(6, 10), () => { addSci(K, .2, null); idle(v, R(1, 3)); }); }, `walking to the ${label(K, 'chapel')}`);
}
function jobShipwright(v, d) {
  const K = kOf(v); v.occ = 'shipwright';
  return goTo(v, adjRect(d.tx, d.ty, 2, 2), () => {
    faceTo(v, (d.tx + 1) * T);
    work(v, 'build', 6, () => {
      if (d.ship && S.buildings.includes(d)) { d.ship.progress += 6 / SHIP[d.ship.type].work; if (d.ship.progress >= 1) { const t = d.ship.type; d.ship = null; launchShip(K, d, t); } }
      idle(v, R(.5, 2));
    });
  }, `going to the ${label(K, 'dock')}`);
}
// a journey to another town: kin to visit, a fair, a shrine, a lawsuit before the crown's court; by the highway where
// one runs, else by ship from the quay
function jobTravel(v) {
  const K = kOf(v), port = dockOf(K);
  const towns = S.kingdoms.filter(O => O !== K && !O.abandoned && !atWar(O.id, K.id) && !underAttack(O) && O.pop > 10 && (O.comp === K.comp ? Math.hypot(O.fire.tx - K.fire.tx, O.fire.ty - K.fire.ty) < 120 : port && dockOf(O) && Math.hypot(O.fire.tx - K.fire.tx, O.fire.ty - K.fire.ty) < 260));
  if (!towns.length) return false;
  const O = pick(towns), [ox, oy] = plaza(O), why = O.civ === K.civ ? pick(['to visit kin in', 'to the fair at', 'on business to', 'to the court at']) : pick(['to the fair at', 'on business to', 'to see the sights of']);
  return roadTrip(v, K, O, atTile(ox, oy), () => {
    v.doing = `visiting ${O.name}`; event(v, `went ${why} ${O.name}`); carryDisease(K, O, .01); diffuse(O, K);
    work(v, 'rest', R(6, 12), () => { const [hx, hy] = plaza(K); if (!roadTrip(v, O, K, atTile(hx, hy), () => idle(v, 1), `on the way home to ${K.name}`)) { [v.x, v.y] = gatePos(K); idle(v, 1); } });
  }, `travelling ${why} ${O.name}`);
}
function jobTrade(v) {
  const K = kOf(v);
  // a market on the same land within a few days' travel, or one overseas that a ship from the town's quay can reach
  const port = dockOf(K);
  const mk = S.buildings.filter(b => b.type === 'market' && b.progress >= 1 && b.k !== v.k && !atWar(b.k, v.k) && !underAttack(kOf(b)) && (kOf(b).comp === K.comp ? Math.hypot(b.tx - v.x / T, b.ty - v.y / T) < 120 : port && dockOf(kOf(b)) && Math.hypot(b.tx - v.x / T, b.ty - v.y / T) < 240));
  if (!mk.length) return false;
  // a town sends out only a few carriers at a time, each with a full cart, not a stream of pedlars
  const out = S.villagers.reduce((n, u) => n + (u.k === v.k && u.trader && S.t - u.trader < 6 && u !== v ? 1 : 0), 0);
  if (out >= 1 + Math.floor(K.pop / 90)) return false;
  const m = pick(mk), O = kOf(m); v.occ = 'merchant'; v.trader = S.t;
  return roadTrip(v, K, O, adjRect(m.tx, m.ty, 2, 2), () => {
    faceTo(v, (m.tx + 1) * T);
    work(v, 'trade', R(4, 8), () => {
      const g = caravanGood(K, O); carryDisease(K, O, .025); carryDisease(O, K, .025);
      if (g) { const amt = Math.min(24, surplusOf(K, g)), pay = Math.min(O.gold, priceOf(O, g) * amt) * (has(K, 'bank') ? 1.2 : 1); K[g] -= amt; O[g] += amt; O.gold -= Math.min(O.gold, pay); diffuse(K, O); event(v, `sold ${g === 'food' ? 'grain' : g === 'wood' ? 'timber' : 'stone'} in the market of ${O.name}`); v.carry = 'coin'; v.amt = pay; deliver(v); return; }
      O.gold += 1; diffuse(K, O);
      if (flavorCooldown <= 0 && Math.random() < .4) { flavorCooldown = R(60, 120); log(`${fullName(v)}, a merchant of ${K.name}, ${pick(['sold cloth', 'traded salt fish', 'bartered honey', 'sold fine pottery', 'traded cacao'])} in the market of ${O.name}.`, false, K); }
      event(v, `traded in the market of ${O.name}`); v.carry = 'coin'; v.amt = 7 * (has(K, 'bank') ? 1.3 : 1);
      const [hx, hy] = plaza(K); if (!roadTrip(v, O, K, atTile(hx, hy), () => { v.trader = 0; deliver(v); }, `on the road home to ${K.name}`)) deliver(v);
    });
  }, `travelling to trade in ${O.name}`);
}
function campSpot(K) {
  const fx = K.fire.tx, fy = K.fire.ty;
  for (let k = 0; k < 14; k++) { const a = R(-.3, 3.44), tx = Math.round(fx + .5 + Math.cos(a) * 2.2), ty = Math.round(fy + Math.sin(a) * 1.7); if (!blocked(tx, ty)) return atTile(tx, ty); }
  return boxed((x, y) => { const d = Math.hypot(x - fx - .5, y - fy); return d > 1.2 && d < 3.2; }, fx - 3, fy - 4, fx + 4, fy + 4);
}
function goCampfire(v) { const K = kOf(v); v.bed = R(21, 22.8); return goTo(v, campSpot(K), () => { v.state = 'sit'; faceTo(v, (K.fire.tx + .5) * T); }, 'heading to the evening fire'); }
function goSleep(v) {
  const K = kOf(v); v.wake = R(5.6, 7.6); v.carry = null;
  const h = v.home;
  if (h && h.progress >= 1 && S.buildings.includes(h)) {
    const sleepIn = () => { v.state = 'sleep'; v.hidden = true; };
    if (goTo(v, atTile(h.tx + RI(0, 1), h.ty + 2), sleepIn, 'going home to bed')) return;
    if (goTo(v, adjRect(h.tx, h.ty, 2, 2), sleepIn, 'going home to bed')) return;
  }
  if (!goTo(v, campSpot(K), () => { v.state = 'sleep'; v.lying = true; }, 'looking for somewhere to sleep')) { v.state = 'sleep'; v.lying = true; }
}
// ---------- life under siege ----------
// while the enemy sits in its lines round a town, its people stay within the walls: the gates are shut, no one goes
// out to the fields, the woods or the boats, and no one comes calling. Those who are not soldiers keep indoors, at
// home if home is inside the walls, else in the keep (goRefuge); the soldiers man the walls
const besieged = K => !!K && S.raids.some(r => r.def === K.id && r.phase === 'siege');
function inWalls(K, tx, ty) {
  const dx = tx + .5 - (K.fire.tx + .5), dy = ty + .5 - (K.fire.ty + .5), d = Math.hypot(dx, dy);
  return wallUp(K) ? d < wallRAt(K, Math.atan2(dy, dx)) - 1 : d < townR(K) * .7;
}
// caught outside when the gates are shut against the enemy: the watch will not open them. Such a one runs for the
// nearest town of the crown, or a friendly one, and makes a new life there; with nowhere to run, or the enemy close by,
// they are taken by the besiegers and killed
function shutOut(v, K) {
  if (v.shutOut === K.id && v.state === 'walk') return true;   // already on the road away
  v.shutOut = K.id;
  const rd = S.raids.find(r => r.def === K.id && r.war);
  const foeNear = rd && rd.raiders.some(r => r.hp > 0 && !r.routed && r.state !== 'aboard' && Math.hypot(r.x - v.x, r.y - v.y) < 3 * T);
  const O = foeNear ? null : S.kingdoms.filter(O => O !== K && !O.abandoned && O.comp === K.comp && !underAttack(O) && !besieged(O) && !atWar(O.id, K.id) && Math.hypot(O.fire.tx - K.fire.tx, O.fire.ty - K.fire.ty) < 150)
    .sort((a, b) => (a.civ === K.civ ? 0 : 40) + Math.hypot(a.fire.tx - K.fire.tx, a.fire.ty - K.fire.ty) - (b.civ === K.civ ? 0 : 40) - Math.hypot(b.fire.tx - K.fire.tx, b.fire.ty - K.fire.ty))[0];
  if (O) {
    const [ox, oy] = plaza(O);
    if (goTo(v, atTile(ox, oy), () => {   // overland, never by the harbour: the quays are in the enemy's hands
      v.k = O.id; v.home = null; v.shutOut = null; v.doing = `a refugee from ${K.name}`; event(v, `fled to ${O.name} when the gates of ${K.name} were shut against the enemy`);
      if (typeof countPop === 'function') countPop(); idle(v, R(2, 5));
    }, `fleeing to ${O.name}: the gates of ${K.name} are shut`)) { event(v, `found the gates of ${K.name} shut against the enemy and ran for ${O.name}`); return true; }
  }
  if (rd) { slay(v, rd, `was caught outside the walls of ${K.name} by the ${CV(S.kingdoms[rd.att] || K).adj} and killed`); return true; }
  v.shutOut = null; return false;
}
function goRefuge(v) {
  const K = kOf(v);
  if (wallUp(K) && gateShut(K) && !inWalls(K, Math.floor(v.x / T), Math.floor(v.y / T)) && v.role !== 'soldier' && shutOut(v, K)) return;
  // townsfolk bar themselves in at home if home stands within the town (within the walls, if it has them); the
  // wounded, and those with no house of their own in the town, crowd into the keep
  const h = v.home, homeOK = h && h.progress >= 1 && h.hp > 0 && !v.wounded && v.role !== 'soldier' && (wallUp(K) ? inWalls(K, h.tx, h.ty) : Math.hypot(h.tx - K.fire.tx, h.ty - K.fire.ty) < townR(K) * 1.1);
  if (homeOK && v.state === 'sleep' && v.hidden) { v.state = 'refuge'; v.refugeAt = 'home'; v.lying = false; return; }   // asleep at home already: the door is barred
  interrupt(v);
  const k = keepRect(K), inside = at => () => { v.state = 'refuge'; v.hidden = true; v.refugeAt = at; };
  if (homeOK && goTo(v, atTile(h.tx, h.ty + h.h), inside('home'), 'running home to bar the door')) return;
  if (!goTo(v, adjRect(k.tx, k.ty, 3, 3), inside('keep'), 'fleeing to the keep')) inside('keep')();
}
// every townsman who is not a soldier goes indoors while the town is under attack or siege, even one who comes in
// from the fields or the road after the alarm was raised
function shelterCheck(v, K, dt) {
  if (fightsFor(v)) return false;
  if (v.hidden || v.state === 'refuge' || v.state === 'aboard' || v.state === 'feud' || v.shutOut === K.id || v.inn || v.camp) return false;
  if ((v.alarmT = (v.alarmT || 0) - dt) > 0) return false; v.alarmT = 1;
  if (!underAttack(K)) return false;
  if (/^(running home to bar|fleeing to the keep|fleeing to )/.test(v.doing || '') && v.state === 'walk') return false;   // on the way already
  goRefuge(v); return true;
}
function chooseJob(v) {
  const K = kOf(v), hr = hour(), a = age(v);
  if (underAttack(K)) { if (fightsFor(v)) { v.state = 'defend'; v.rep = 0; return; } return goRefuge(v); }   // (siege or storm, the townsfolk keep indoors)
  if (v.sick && sickRest(v)) return;
  if (v.post && estateJob(v)) return;
  if (hr >= 21.4 || hr < 5.5) return goSleep(v);
  if (hr >= 18.6) { if (Math.random() < .65 && goCampfire(v)) return; return goSleep(v); }
  const opts = [];
  if (a < 12) opts.push([3, () => jobPlay(v)], [1, () => jobBeach(v)], [1, () => jobWander(v)]);
  else if (v.role === 'soldier') {
    const bar = built(K, 'barracks'), posts = bOf(K).filter(b => b.k === K.id && b.progress >= 1);
    opts.push([3, () => { const b = pick(posts.length ? posts : [keepRect(K)]); return goTo(v, adjRect(b.tx, b.ty, b.w || 3, b.h || 3), () => { idle(v, R(4, 10)); v.doing = 'standing guard'; }, 'on patrol'); }]);
    opts.push([2, () => goTo(v, atTile(K.fire.tx + pick([-1, 1]), K.fire.ty - 1), () => { v.face = 1; idle(v, R(12, 30)); v.doing = 'guarding the gate'; }, 'heading to the gate')]);
    if (roadInns.length || (K.crownRoads && K.crownRoads.length)) opts.push([1.5, () => jobPatrol(v)]);   // out along the crown's road
    if (bar.length) opts.push([2, () => { const b = pick(bar); return goTo(v, adjRect(b.tx, b.ty, 2, 2), () => work(v, 'train', R(6, 12), () => idle(v, 1)), 'off to drill'); }]);
    opts.push([1, () => jobWander(v, true)], [.6, () => jobBeach(v)]);
  } else if (v.role === 'enslaved') {
    const sites = bOf(K).filter(b => b.k === K.id && b.progress < 1 && b.type !== 'fort' && b.type !== 'fortress' && !(b.skipUntil > dayNum()) && (!farSite(K, b) || crewOf(b) < 3)); if (sites.length) opts.push([4, () => jobBuild(v, pick(sites))]);
    const farm = farmToWork(K); if (farm) opts.push([10, () => jobFarm(v, farm)]);
    opts.push([2.5, () => jobChop(v)], [1.5, () => jobMine(v)], [.8, () => jobFish(v)], [.4, () => jobWander(v)]);
  } else {
    const mine = bOf(K), burning = mine.find(b => b.k === K.id && b.fire > 0);
    if (burning) opts.push([hasT(v, 'Kind') ? 20 : 10, () => jobDouse(v, burning)]);
    if (v.role === 'scholar') opts.push([7, () => jobStudy(v)]);
    if (v.role === 'priest') opts.push([6, () => jobPray(v)]);
    const sites = mine.filter(b => b.k === K.id && b.progress < 1 && b.type !== 'fort' && b.type !== 'fortress' && !(b.skipUntil > dayNum()) && (!farSite(K, b) || crewOf(b) < 3)); if (sites.length) opts.push([6, () => jobBuild(v, pick(sites))]);
    const yard = bOfType(K, 'dock').find(b => b.k === K.id && b.type === 'dock' && b.ship && b.progress >= 1); if (yard) opts.push([4, () => jobShipwright(v, yard)]);
    const p = K.pop;
    if (K.wood < 60 + p * .6) opts.push([K.wood < 20 ? 6 : 2.5, () => jobChop(v)]);
    if (K.stone < 40 + p * .4) opts.push([K.stone < 12 ? 4.5 : 2, () => jobMine(v)]);
    const farm = farmToWork(K);
    if (farm) opts.push([5, () => jobFarm(v, farm)]);
    if (K.food < 60 + p * .8) opts.push([(K.food < 14 ? 6 : 2.5) * (hasT(v, 'Seafaring') ? 2 : 1), () => jobFish(v)]);
    if (built(K, 'workshop').length) opts.push([3, () => jobCraft(v)]);
    if (p > 20) opts.push([.06 * (hasT(v, 'Greedy') ? 4 : 1), () => jobTrade(v)]);
    if (p > 15 && a >= 18) opts.push([.12 * (hasT(v, 'Wanderer') ? 3 : 1), () => jobTravel(v)]);
    if (hasT(v, 'Devout')) opts.push([.6, () => jobPray(v)]);
    opts.push([1.4, () => jobWander(v)], [hasT(v, 'Wanderer') ? 2 : .5, () => jobWander(v, true)], [.7, () => jobPlant(v)], [.6, () => jobBeach(v)]);
    if (a > 62) opts.push([3, () => goCampfire(v)]);
  }
  if (precipAmt() > .6 && Math.random() < .3 && v.home && v.home.progress >= 1) { const h = v.home; if (goTo(v, atTile(h.tx, h.ty + 2), () => { v.state = 'shelter'; v.hidden = true; v.timer = R(15, 40); }, 'hurrying home out of the rain')) return; }
  for (let tries = 0; tries < 4; tries++) {
    let tot = 0; for (const o of opts) tot += o[0]; let r = Math.random() * tot;
    for (const o of opts) { r -= o[0]; if (r <= 0) { if (o[1]()) return; break; } }
  }
  idle(v, R(1, 3));
}
function updVillager(v, dt) {
  const hr = hour(), K = kOf(v);
  if ((v.inn || v.camp) && v.state !== 'walk') leaveInn(v);   // called away in the night
  if (K && shelterCheck(v, K, dt)) return;
  if (v.bFoe && banditFight(v, dt)) return;   // robbers met on the road (highroads.js)
  switch (v.state) {
    case 'aboard': { const sh = S.ships.find(s => s.id === v.passage); if (!sh || sh.sinking !== undefined) { v.hidden = false; v.passage = null; [v.x, v.y] = gatePos(K); idle(v, 1); } else { v.x = sh.x; v.y = sh.y; } return; }   // at sea, a passenger
    case 'sleep': if (hr >= v.wake && hr < 12) { v.hidden = false; v.lying = false; idle(v, R(.5, 3)); } return;
    case 'shelter': v.timer -= dt; if (v.timer <= 0 || (precipAmt() < .3 && !v.sick)) { v.hidden = false; idle(v, R(.5, 2)); } return;
    case 'refuge':
      v.hp = Math.min(v.maxhp, v.hp + dt * .15);
      if (!underAttack(K) && v.hp >= v.maxhp * .8) {
        // out again by the door they went in at: their own house, or the keep's
        v.wounded = false; v.hidden = false; const h = v.home;
        if (v.refugeAt === 'home' && h && S.buildings.includes(h)) { v.x = (h.tx + h.w / 2) * T; v.y = (h.ty + h.h) * T + 4; } else { [v.x, v.y] = gatePos(K); v.x += R(-6, 6); }
        v.refugeAt = null; idle(v, R(.5, 4));
      }
      else if (underAttack(K) && fightsFor(v)) { v.hidden = false; [v.x, v.y] = gatePos(K); v.state = 'defend'; v.rep = 0; }
      return;
    case 'walk': {
      // on a journey, between the towns at either end: slow going by day, and a halt for the night
      const pl = v.inn && v.roadPath ? v.roadPath.length : v.path.length;   // on the way into an inn, the journey's own path is set aside
      const road = v.trip && pl > TRIP_EDGE && v.trip - pl > TRIP_EDGE;
      if (road && (hr >= 20.5 || hr < 5.5) && travellerNight(v, dt)) return;
      if ((v.inn || v.camp) && !(hr >= 20.5 || hr < 5.5)) leaveInn(v);
      stepPath(v, dt, v.speed * WALK * (isChild(v) ? .85 : 1) * (road ? TRIP_PACE / WALK * .75 / PACE : 1));   // a journey keeps the carter's pace it always had
      const ti = idx(clamp(Math.floor(v.x / T), 0, S.W - 1), clamp(Math.floor(v.y / T), 0, S.H - 1));
      if (ti !== v.lastTi) { v.lastTi = ti; if (!isRoad(ti)) S.wear[ti] = Math.min(255, S.wear[ti] + 2); }
      if (!v.path.length) { v.state = 'busy'; const f = v.onArrive; v.onArrive = null; if (f) f(); if (v.state === 'busy') idle(v, 1); }
      return;
    }
    case 'work':
      v.timer -= dt; v.anim += dt;
      if (v.workKind === 'build' && Math.random() < dt * 2) spawnP('spark', v.x + v.face * 4, v.y - 6, R(-8, 8), R(-12, -3), .3, [255, 220, 120]);
      if (v.timer <= 0) { v.state = 'busy'; const f = v.onDone; v.onDone = null; if (f) f(); if (v.state === 'busy') idle(v, 1); }
      return;
    case 'sit': if (hr >= v.bed || hr < 5) goSleep(v); return;
    case 'defend': return updDefender(v, dt);
    case 'feud': return updFeud(v, dt);
    // someone who keeps failing to find a way (an island town, a hemmed-in yard) waits a while before trying again
    case 'idle': v.timer -= dt; if (v.timer <= 0) { if (v.pathFails >= 3) { v.pathFails = 0; v.timer = R(4, 9); return; } chooseJob(v); } return;
    default: idle(v, 1);
  }
}
function doingText(v) {
  const K = kOf(v);
  switch (v.state) {
    case 'sleep': return v.lying ? 'asleep under the stars' : 'asleep at home';
    case 'shelter': return v.sick ? `sick in bed with ${DISEASES[v.sick.d].name}` : 'sheltering from the rain';
    case 'refuge': return v.wounded ? 'recovering from wounds in the keep' : 'sheltering in the keep';
    case 'sit': return 'resting by the evening fire';
    case 'defend': return `defending ${K.name}`;
    case 'feud': return v.feudFoe ? `fighting ${fullName(v.feudFoe)} of ${kOf(v.feudFoe).name} to the death` : 'fighting';
    case 'work': return { chop: 'felling a tree', mine: 'cutting stone', farm: `tending the ${S.farms.find(f => f.k === K.id)?.crop || 'crops'}`, fish: 'fishing', build: 'hard at work building', douse: 'fighting a fire', train: 'drilling with the garrison', study: 'deep in study', pray: 'at prayer', trade: 'haggling at market' }[v.workKind] || 'working';
    case 'walk': return v.doing || 'walking';
    default: return v.doing || 'idling';
  }
}

// ---------- sheep ----------
function updSheep(s, dt) {
  const hr = hour(), night = hr > 21 || hr < 6;
  if (s.moving) {
    const dx = s.gx - s.x, dy = s.gy - s.y, d = Math.hypot(dx, dy), st = 4 * dt;
    if (d <= st) { s.moving = false; s.timer = R(3, 12); return; }
    const nx = s.x + dx / d * st, ny = s.y + dy / d * st;
    if (blocked(Math.floor(nx / T), Math.floor(ny / T))) { s.moving = false; s.timer = R(1, 4); return; }
    s.x = nx; s.y = ny; if (Math.abs(dx) > .2) s.face = dx > 0 ? 1 : -1; return;
  }
  s.timer -= dt;
  if (s.timer <= 0 && !night) {
    for (let k = 0; k < 8; k++) { const gx = s.x + R(-28, 28), gy = s.y + R(-20, 20), tx = Math.floor(gx / T), ty = Math.floor(gy / T); if (inB(tx, ty) && tile[idx(tx, ty)] >= 3 && !blocked(tx, ty) && occ[idx(tx, ty)] !== 4) { s.gx = gx; s.gy = gy; s.moving = true; return; } }
    s.timer = R(2, 5);
  }
}

// ---------- learning ----------
const techCost = (K, t) => t.cost * (1 + K.techs.length * .12);
function addSci(K, pts, who) {
  if (typeof crownResearch === 'function' && crownResearch(K, pts, who)) return;   // research belongs to the crown
  K.sci += pts * (has(K, 'press') ? 1.5 : 1) * (has(K, 'astro') ? 1.3 : 1);
  if (!K.research) { const av = TECHS.filter(t => !has(K, t.id) && t.req.every(r => has(K, r))); if (!av.length) return; K.research = pick(av).id; }
  const t = TECH[K.research];
  if (K.sci >= techCost(K, t)) discover(K, t, who);
}
function discover(K, t, who) {
  K.techs.push(t.id); K.sci = 0; K.research = null;
  if (who) event(who, `credited with the discovery of ${t.name}`);
  log(`${K.name} has mastered ${t.name}: ${t.note}.${who ? ` Credit goes to the scholar ${fullName(who)}.` : ''}`, false, K);
  if (Music.ac) Music.bell(.35);
}
function diffuse(K, O) { if (!K.research) return; if (has(O, K.research)) K.sci += 3; }

// ---------- events ----------
function onNewDay() {
  for (let i = 0; i < S.wear.length; i++) { const w = S.wear[i]; S.wear[i] = w > 180 ? w - 3 : (w * .88) | 0; }
  const prevSeason = Math.floor((S.t - 1) / SEASON_DAYS) % 4;
  if (prevSeason !== SI.i) {
    log(['Spring across the Atlantic world. Fields are sown from Sevilla to Tenochtitlan.', 'High summer. Long golden evenings and calm seas.', 'Autumn. Harvests come in, and storms gather over the Caribbean.', 'Winter. Snow in the north; the trade winds blow steady in the south.'][SI.i]);
    if (SI.i === 0) { S.flags.midsummer = false; S.flags.harvest = false; for (const s of S.sheep.slice(0, 6)) if (S.sheep.length < 70 && Math.random() < .6) { const l = makeSheep(s.x + 4, s.y + 1); l.lamb = true; S.sheep.push(l); } }
    if (SI.i === 1) for (const s of S.sheep) s.lamb = false;
  }
  // the old pass on
  const gone = [];
  for (const v of S.villagers) { const K = kOf(v); if (age(v) > v.life + (has(K, 'med') ? 10 : 0) && v.state !== 'defend') gone.push(v); }
  for (const v of gone) {
    const K = kOf(v), a = Math.floor(age(v)); K.graves++;
    if (v.events.length > 2 || Math.random() < .25) log(`${fullName(v)} of ${K.name} passed away peacefully at ${a}${v.events.length > 2 ? `, remembered as one who ${v.events[v.events.length - 1].split(',')[0]}` : ''}.`, false, K);
    removeVillager(v);
  }
  if (gone.length) assignHomes();
  for (const v of S.villagers) if (age(v) >= 12 && age(v) - AGE_PER_DAY < 12) event(v, 'came of age');
  if (Math.random() < .3) whaleDue = R(.2, .7);
}
// a fault in one of the day's systems must not stop the rest of the morning (births above all)
function safely(f) { try { f(); } catch (e) { console.error(f.name, e); } }
// the day's business is done in turn over the next few ticks, a few milliseconds of it a frame, rather than all in one
// frame (which showed as a stutter every morning). In game time the whole of it still takes only a few seconds
const MORNING = () => [crownsDaily, econDaily, advancesDaily, atlanticDaily, lifeDaily, alliancesDaily, fortsDaily, realismDaily, generalsDaily, expeditionsDaily, catchersDaily, maroonsDaily, piratesDaily, revoltsDaily, abandonDaily, emigrationDaily, estatesDaily, tribesDaily, campaignDaily, treasuryDaily, fleetsDaily, unityDaily, priceRevDaily, dietsDaily, grainTradeDaily, armiesDaily, reformationDaily, claimsNews, nwNews, retireOutposts, roadsDaily, trimFarms, mergeCloseTowns, wallsDaily, navalDaily, warsDaily];
let morningQ = [];
function morningTick(all) { const t0 = performance.now(); while (morningQ.length && (all || performance.now() - t0 < 5)) safely(morningQ.shift()); }
function onMorning() {
  morningTick(true); morningQ = MORNING();
  if (S.buildings.some(b => b.type === 'chapel' && b.progress >= 1 && CV(kOf(b)).european)) Music.bell(.45);
  // the world can hold only so many people (for speed). Near that limit births slow everywhere, but a town that has
  // fallen well below its own recent peak keeps its children, so old cities refill rather than wither
  const crowd = S.villagers.length / POP_SAFETY; if (crowd >= 1.04) return;
  for (const K of S.kingdoms) {
    K.peakPop = Math.max((K.peakPop || 0) * .998, K.pop);
    const ref = regionOf(K) === 'europe' ? Math.max(K.peakPop, capacity(K) * .6) : K.peakPop;   // empty houses remember a bigger city
    const behind = K.pop < ref * .85, room0 = behind ? (crowd < 1 ? 1 : clamp((1.04 - crowd) / .04, 0, 1)) : crowd < .8 ? 1 : clamp((1 - crowd) / .2, 0, 1);
    if (room0 <= 0) continue;
    const room = Math.max(capacity(K) - K.pop, K.pop < 24 ? 2 : 0);
    if (room <= 0 || K.food < K.pop * .5 + 10) continue;
    const homes = built(K, 'house'); if (!homes.length) continue;
    // a life runs about 35 days at two years a day, so a town must bear about a 35th of its number each day just to
    // hold steady; in good times a little more, so it grows; hunger and sickness put an end to births
    // colonies start with fewer families than the old country, but within a few decades they bear children as freely
    const colo = CV(K).european && !VOLUNTEERS.has(K.civ) && regionOf(K) !== 'europe' ? Math.min(1, .75 + dayNum() / 200) : 1;
    // Europe, with its wars, plagues and emigrants, needs more children just to hold its own
    const e = colo * Math.max(K.pop < 30 ? 1.1 : 0, K.pop / (regionOf(K) === 'europe' ? 14 : 25)) * (has(K, 'med') ? 1.25 : 1) * (K.famine ? .15 : 1) * (K.epi ? .5 : 1) * (K.food < K.pop * 2 ? .5 : 1) * (S.flags.boom > dayNum() ? 1.8 : 1) * room0;
    const n = Math.min(room, Math.floor(e) + (Math.random() < e % 1 ? 1 : 0)); if (n <= 0) continue; let first = null;
    const mine = S.villagers.filter(o => o.k === K.id && age(o) >= 16); // asleep or at work indoors, they still have children
    const moms = mine.filter(o => o.sex === 'f' && age(o) <= 44), men = mine.filter(o => o.sex === 'm' && age(o) <= 62);
    for (let i = 0; i < n && moms.length; i++) {
      const m = moms.splice(Math.floor(Math.random() * moms.length), 1)[0];
      let f = m.spouse ? men.find(o => o.id === m.spouse) : null;
      if (!f) { const free = men.filter(o => !o.spouse && o.enslaved === m.enslaved); f = free.length ? pick(free) : men.length && Math.random() < .3 ? pick(men) : null; if (f && !f.spouse && f.enslaved === m.enslaved) { m.spouse = f.id; f.spouse = m.id; event(m, `married ${fullName(f)}`); event(f, `married ${fullName(m)}`); } }
      const h = m.home || pick(homes), euroDad = f && CIV[f.civ].european && !m.enslaved;
      const v = makeVillager(K, (h.tx + 1) * T, (h.ty + 2) * T + 4, { age: 0, mother: m, father: f, civ: m.civ, last: euroDad ? f.last : m.last, enslaved: m.enslaved });
      m.kids = (m.kids || 0) + 1; if (f) f.kids = (f.kids || 0) + 1;
      event(v, `born ${v.enslaved ? 'into slavery ' : ''}in ${K.name} to ${fullName(m)}${f ? ` and ${fullName(f)}` : ''}`); event(m, `gave birth to ${v.first}`);
      v.home = h; S.villagers.push(v); K.food -= 4; first = first || v;
    }
    if (first && Math.random() < .5) log(n === 1 ? `A child named ${first.first} was born in ${K.name}.` : `${n} children were born in ${K.name} this morning, ${first.first} among them.`, false, K);
  }
}
function onDusk() { feedPeople(); }
function onNight() {
  if (SI.i === 1 && !S.flags.midsummer && SI.f > .3) { S.flags.midsummer = true; log('Midsummer night. Every town sends paper lanterns out over the sea.'); for (const K of S.kingdoms) releaseLanterns(8, K); }
  if (SI.i === 3 && !S.flags.harvest && SI.f > .4) { S.flags.harvest = true; log('The harvest is in. Feasts and lanterns in every square.'); for (const K of S.kingdoms) releaseLanterns(6, K); }
  for (const K of S.kingdoms) if (K.flags.victory) { K.flags.victory = false; log(`Tonight ${K.name} feasts in honour of its defenders.`, false, K); releaseLanterns(10, K); }
}

// ---------- the planner ----------
// a town whose last people have died or gone is abandoned: its houses burn or fall in, and it leaves the map's politics
function abandonDaily() {
  const away = new Set(awayVillagers().map(v => v.k)), shipping = new Set(S.ships.flatMap(s => (s.cargo || []).map(v => v.k)));
  const live = new Set(S.villagers.map(v => v.k));
  for (const K of S.kingdoms) {
    if (K.abandoned || live.has(K.id) || away.has(K.id) || shipping.has(K.id) || S.raids.some(r => r.def === K.id || r.att === K.id) || dayNum() - (K.founded || 0) < 1) continue;
    abandon(K);
  }
}
// the ruins of an abandoned town are good ground for settlers: cleared land, wells, foundations to build on
function ruinSite(P) {
  const land = !!CV(P).landPower, home = isEuroHome(P);
  let best = null, bd = 1e9;
  for (const R of S.kingdoms) {
    if (!R.abandoned || R.merged !== undefined || R === P || S.kingdoms.some(K => K.pendingSite && K.pendingSite.ruin === R)) continue;
    if (R.civ !== P.civ && crownAlive(R.civ) && !unsettledFor(P.civ, R)) continue;   // a ruin is still its crown's land
    if (!colonySiteOK(P, R.fire.tx, R.fire.ty) || nearOwnTown(P.civ, R.fire.tx, R.fire.ty, R)) continue;
    const d = Math.hypot(R.fire.tx - P.fire.tx, R.fire.ty - P.fire.ty);
    const ok = R.comp === P.comp ? d <= 150 * GS : !land && has(P, 'nav') && d < 900 * GS && seaReach(P, R.fire.tx, R.fire.ty);
    if (ok && d < bd) { bd = d; best = R; }
  }
  return best ? { tx: best.fire.tx, ty: best.fire.ty, comp: best.comp, ruin: best } : null;
}
function reclaim(R, P) {
  const old = CV(R).adj;
  crownsChanged(); Object.assign(R, { abandoned: false, civ: P.civ, banner: CIV[P.civ].banner, parent: P.id, techs: [...P.techs], research: null, grudge: {}, founded: dayNum(), nextFound: dayNum() + 12, rgo: null, secret: false, harbor: null, infamy: null, repulsed: 0, cramped: false });
  R.rgo = rgoFor(R);
  for (const b of S.buildings) if (b.k === R.id) b.fire = 0;
  R.reclaimedFrom = old;
  return R;
}
// settlers burn a native or maroon town that stands where they mean to settle: a third of its people are killed, the
// rest flee to the nearest town of their own people (or are all killed, with none to flee to). Its ruins and its land
// stay its people's (world.js), though the colonizers count that land open
function burnTown(O, P, K) {
  const folk = S.villagers.filter(v => v.k === O.id);
  const kin = S.kingdoms.filter(o => o !== O && !o.abandoned && o.civ === O.civ && o.comp === O.comp).sort((a, b) => Math.hypot(a.fire.tx - O.fire.tx, a.fire.ty - O.fire.ty) - Math.hypot(b.fire.tx - O.fire.tx, b.fire.ty - O.fire.ty))[0];
  let killed = 0, fled = 0, scattered = 0;
  for (const v of folk) {
    if (Math.random() < .35) { fallAt(v); event(v, `was killed when the ${CV(P).adj} burned ${O.name}`); removeVillager(v); killed++; continue; }
    if (!kin) { removeVillager(v, true); scattered++; continue; }   // no town of their own people left: they scatter into the country
    interrupt(v); v.k = kin.id; v.home = null; v.hidden = false; v.lying = false; event(v, `fled to ${kin.name} when the ${CV(P).adj} burned ${O.name}`); fled++;
    const [kx, ky] = plaza(kin); if (!goTo(v, atTile(kx, ky), () => idle(v, R(1, 3)), `fleeing to ${kin.name}`)) idle(v, 1);
  }
  O.graves = (O.graves || 0) + killed;
  for (const b of S.buildings) if (b.k === O.id) { b.charred = true; b.progress = Math.min(b.progress, .3); b.fire = 0; b.ship = null; for (let k = 0; k < 6; k++) spawnP('smoke', b.tx * T + R(0, b.w * T), b.ty * T + R(0, b.h * T), R(-4, 4), R(-10, -4), R(2, 4), [60, 56, 54]); }
  for (const f of S.farms) if (f.k === O.id) { f.state = 'bare'; f.g = 0; f.left = 0; }
  O.lastPop = Math.max(O.lastPop || 0, folk.length); O.abandoned = true; crownsChanged(); O.pop = 0; O.food = O.wood = O.stone = O.gold = 0; O.walls = null;
  if (S.markets && S.markets[O.id]) delete S.markets[O.id];
  log(`Settlers from ${P.name} found ${K.name} at the gates of the ${CV(O).adj} town of ${O.name}, and burn it to the ground: ${killed} of its people ${killed === 1 ? 'is' : 'are'} killed${fled ? `, and ${fled} flee to ${kin.name}` : ''}${scattered ? `, and the ${scattered} left alive scatter into the country` : ''}.`, true, K);
  countPop(); assignHomes(); territorySoon();
}
function abandon(K) {
  K.lastPop = Math.max(K.lastPop || 0, K.peakPop || 0, K.startPop || 0);
  K.abandoned = true; crownsChanged(); K.pop = 0; K.food = K.wood = K.stone = K.gold = 0;
  for (const b of S.buildings) if (b.k === K.id) { b.charred = true; b.progress = Math.min(b.progress, .3); b.fire = 0; b.ship = null; }   // a dead town is cold: nothing burns there
  for (const f of S.farms) if (f.k === K.id) { f.state = 'bare'; f.g = 0; f.left = 0; }
  log(`${K.name} stands empty. The last of its people are gone, and the ${CV(K).adj} town falls to ruin.`, true, K);
  if (S.markets && S.markets[K.id]) delete S.markets[K.id];
  territorySoon();
}
function plan(K) {
  if (K.abandoned) return;
  const pop = K.pop, cap = capacity(K), mine = bOf(K).filter(b => b.k === K.id), cnt = t => mine.filter(b => b.type === t).length;
  const sites = mine.filter(b => b.progress < 1 && b.type !== 'fort' && b.type !== 'fortress').length, farms = S.farms.filter(f => f.k === K.id).length, maxR = Math.round(7 + Math.sqrt(Math.max(pop, 10)) * .95);
  let want = null;
  const houseSites = mine.filter(b => b.type === 'house' && b.progress < 1 && !b.charred).length;
  const wantHouse = pop >= cap - 2 || (houseSites < 1 + Math.floor(pop / 70) && cap - pop < 8 + pop * .15);
  if (!cnt('barracks') && pop >= 6 && K.civ !== 'pirate') want = 'barracks';   // (a haven has no soldiers to quarter)
  else if (!cnt('well') && pop >= 10) want = 'well';
  else if (!cnt('chapel') && pop >= 9) want = 'chapel';
  else if (!cnt('smithy') && pop >= 12) want = 'smithy';
  else if (!cnt('mill') && farms >= 2) want = 'mill';
  else if (!cnt('market') && pop >= 20) want = 'market';
  else if (!cnt('college') && pop >= 25) want = 'college';
  else if (has(K, 'ships') && cnt('dock') < 1 + Math.floor(pop / 90) && !(K.noDock > dayNum())) want = 'dock';
  else if (K.civ !== 'pirate' && cnt('barracks') < 1 + Math.floor(pop / 140)) want = 'barracks';
  else if (cnt('mill') < 1 + Math.floor(pop / 120)) want = 'mill';
  else if (cnt('college') < 1 + Math.floor(pop / 150)) want = 'college';
  else if (cnt('chapel') < 1 + Math.floor(pop / 160)) want = 'chapel';
  else if (pop >= 22 && cnt('workshop') < Math.min(5, Math.floor(pop / 26)) && S.markets && (K.planMake = bestWorkshop(K))) want = 'workshop';
  else if (cnt('tower') < Math.min(12, 1 + Math.floor(pop / 14))) want = 'tower';
  const plans = [wantHouse ? 'house' : null, want].filter(Boolean);
  let started = 0;
  for (const want of plans) {
    if (sites + started >= Math.min(6, 2 + Math.floor(pop / 30))) break;
    const d = BT[want];
    if (K.wood >= d.wood && K.stone >= d.stone) {
      let site = null;
      if (want === 'dock') { site = findDockSite(K, maxR + 6); if (!site) K.noDock = dayNum() + 8; }
      else if (want === 'tower') site = findSite(K, 1, 1, 'tower', 9, maxR + 2);
      else site = findSite(K, d.w, d.h, want, 2, 9) || findSite(K, d.w, d.h, want, 2, maxR) || (want === 'house' ? findSite(K, d.w, d.h, want, 5, maxR + 3, true) : null);
      if (site) {
        K.wood -= d.wood; K.stone -= d.stone;
        const b = addBuilding(K, want, site.tx, site.ty, 0, site.dir ? { dir: site.dir } : want === 'workshop' ? { make: K.planMake } : undefined);
        if (want === 'house' && Math.hypot(site.tx - K.fire.tx, site.ty - K.fire.ty) > 11 && Math.random() < .5) b.roof = 9;
        if (want !== 'house') log(`Work began on a ${want === 'workshop' ? INDUSTRY[b.make].name : label(K, want)} ${dirWord(site.tx - K.fire.tx, site.ty - K.fire.ty)} of ${K.name}.`, false, K);
        if (want === 'house') K.cramped = false; started++;
      } else if (want === 'house') K.cramped = true;
    }
  }
  if (!plans.length && sites === 0 && K.wood > 50 && K.stone > 25 && Math.random() < .35) {
    const hut = mine.find(b => b.type === 'house' && (b.roof === 9 || (!b.stone && has(K, 'masonry') && Math.random() < .1)) && b.progress >= 1);
    if (hut) { hut.roof = RI(0, CV(K).roofs.length - 1); hut.stone = has(K, 'masonry') && Math.random() < .6; hut.progress = .55; hut.upgrade = true; if (hut.roof !== 9) hut.storeys = Math.max(hut.storeys || 1, houseStoreys(K, hut.tx, hut.ty)); K.wood -= 10; K.stone -= 6; if (Math.random() < .1) log(`In ${K.name}, a family is rebuilding their home${hut.stone ? ' in stone' : ''}.`, false, K); }
  }
  if (farms < farmWant(K, pop)) {
    const fr = clamp(Math.round(townR(K) * .75), 6, 12);
    const site = findSite(K, 3, 2, 'farm', fr, fr + 10) || findSite(K, 3, 2, 'farm', 6, maxR + 4) || findSite(K, 3, 2, 'farm', 6, maxR + 8, true);
    if (site) addFarm(K, site.tx, site.ty);
  }
  // shipyards lay keels
  const docks = built(K, 'dock');
  if (docks.length) {
    const fleet = S.ships.filter(s => s.k === K.id && !s.sinking), n = t => fleet.filter(s => s.type === t).length + docks.filter(d => d.ship && d.ship.type === t).length;
    const d = docks.find(d => !d.ship);
    if (d) {
      let t = null;
      // merchantmen: as many as the crown's navigation allows for trade, or as the passengers and the post want
      const merch = Math.max(has(K, 'nav') ? docks.length : 0, packetWant(K));
      if (n('fisher') >= 1 && n('merchant') < merch && n('merchant') < packetWant(K)) t = 'merchant';
      else if (n('fisher') < docks.length * 2) t = 'fisher';
      else if (n('merchant') < merch) t = 'merchant';
      else if (has(K, 'nav') && n('warship') < Math.min(docks.length * (has(K, 'galleon') ? 3 : 2), 1 + Math.floor(K.pop / 35)) && !docks.some(d => d.ship && d.ship.type === 'warship')) t = 'warship';
      if (K.civ === 'pirate' && (t === 'merchant' || t === 'warship')) t = null;   // a haven keeps no merchantmen and no navy: its ships are the pirate ships of its raids
      const c = t && SHIP[t];
      if (c && K.wood >= c.wood + 10 && K.gold >= c.gold) { K.wood -= c.wood; K.gold -= c.gold; d.ship = { type: t, progress: 0 }; if (t === 'warship' && Math.random() < .3) log(`The shipwrights of ${K.name} have laid the keel of a warship.`, false, K); }
    }
  }
  // garrison
  const bars = built(K, 'barracks').length;
  const want2 = bars ? Math.min(bars * 8 + built(K, 'tower').length * 2, Math.floor(pop / 5)) : 0;
  const soldiers = S.villagers.filter(v => v.k === K.id && v.role === 'soldier').length + awayVillagers().filter(v => v.k === K.id).length;
  if (K.civ !== 'pirate' && soldiers < want2 && !underAttack(K) && K.gold > soldiers * WAGE * 3) { // only as many soldiers as the town can pay
    const cand = S.villagers.filter(v => v.k === K.id && v.role === 'peasant' && !v.hidden && v.state === 'idle' && age(v) >= 16 && age(v) < 50 && (v.sex === 'm' || !CV(K).european));
    const p = cand.find(v => hasT(v, 'Brave') || hasT(v, 'Strong')) || cand.find(v => !hasT(v, 'Craven')); if (p) makeSoldier(p);
  }
  assignRoles(K);
  if (!K.research) addSci(K, 0, null);
  // colonies of forty souls or more send their own settlers out to plant new towns for the crown
  const colonial = CV(K).european && !CV(K).landPower && K.civ !== 'pirate' && regionOf(K) !== 'europe' && pop > 40;
  const eager = (isEuroHome(K) && has(K, 'nav') && pop > 60 && built(K, 'dock').length > 0) || (CV(K).landPower && pop > 46) || colonial;
  if ((pop > 170 || (K.cramped && pop > 36) || eager) && dayNum() >= (eager ? 2 : 7) && !underAttack(K) && dayNum() >= K.nextFound && Math.random() < (colonial ? .1 : eager ? .08 : .05)) foundKingdom(K);
}
// how close a site lies to a real town of that crown (0..14)
function nearPlace(civ, tx, ty) { const L = PLACES[civ]; if (!L) return 0; const lo = tLon(tx), la = tLat(ty); let bd = 9; for (const n in L) bd = Math.min(bd, Math.hypot(L[n][0] - lo, L[n][1] - la)); return Math.max(0, 14 - bd * 10); }
// the shores of each sea, bucketed by place: built once per sea, since coasts and seas never change
let shoreBuckets = new Map(), shoreBucketsOf = null;
const SB = 15;
function shoresOf(wc) {
  if (shoreBucketsOf !== shoreTiles) { shoreBuckets = new Map(); shoreBucketsOf = shoreTiles; }
  let m = shoreBuckets.get(wc); if (m) return m;
  m = new Map(); shoreBuckets.set(wc, m);
  for (const s of shoreTiles) if (wComp[idx(s[0] + s[2], s[1] + s[3])] === wc) { const k = ((s[1] / SB) | 0) * 4096 + ((s[0] / SB) | 0); let a = m.get(k); if (!a) m.set(k, a = []); a.push(s); }
  return m;
}
function seaReach(P, tx, ty) {
  const d = built(P, 'dock').map(d => dockBerths(d)[0]).find(Boolean); if (!d) return false;
  const m = shoresOf(wComp[idx(d[2], d[3])]), c = landComp[idx(tx, ty)], bx = (tx / SB) | 0, by = (ty / SB) | 0;
  for (let y = by - 1; y <= by + 1; y++) for (let x = bx - 1; x <= bx + 1; x++) { const a = m.get(y * 4096 + x); if (a) for (const s of a) if (s[4] === c && Math.abs(s[0] - tx) <= 14 && Math.abs(s[1] - ty) <= 14) return true; }
  return false;
}
// how far apart two towns of one crown must stand, in tiles: the Old World's great towns were days' ride apart, each
// the market and seat of its own country round about; in the New World the settlements were fewer still, scattered
// ports and missions with weeks of wilderness between them
const sameSep = (tx, ty) => regionAt(tx, ty) === 'americas' ? 150 : 62;
function nearOwnTown(civ, tx, ty, skip) {
  const sep = sameSep(tx, ty);
  for (const K of S.kingdoms) {
    if (K === skip || K.civ !== civ) continue;
    if (!K.abandoned && Math.abs(K.fire.tx - tx) < sep && Math.hypot(K.fire.tx - tx, K.fire.ty - ty) < sep) return true;
    if (K.pendingSite && Math.abs(K.pendingSite.tx - tx) < sep && Math.hypot(K.pendingSite.tx - tx, K.pendingSite.ty - ty) < sep) return true;
  }
  return false;
}
// a crown that comes to hold two towns side by side (a ceded quarter and then the town it was cut from) folds the
// smaller into the greater: one town, one market, one magistracy
const MERGE_R = 30;
function mergeCloseTowns() {
  const busy = new Set(); for (const rd of S.raids) { busy.add(rd.def); busy.add(rd.att); }
  const ks = S.kingdoms.filter(K => !K.abandoned && !busy.has(K.id) && !K.occ);
  for (const a of ks) for (const b of ks) {
    if (a === b || a.civ !== b.civ || a.abandoned || b.abandoned || a.comp !== b.comp) continue;
    if (Math.hypot(a.fire.tx - b.fire.tx, a.fire.ty - b.fire.ty) >= MERGE_R) continue;
    // the town that goes on is the crown's seat if either is, then the old town of 1492 over a newer foundation (a
    // colony set down beside Marrakush is absorbed into Marrakush, not the other way round), then the larger
    const rank = K => (seatOf(K.civ) === K ? 4 : 0) + ((K.founded || 0) <= 1 ? 2 : 0);
    const [big, small] = rank(a) !== rank(b) ? (rank(a) > rank(b) ? [a, b] : [b, a]) : a.pop >= b.pop ? [a, b] : [b, a];
    if (seatOf(small.civ) === small) continue;
    for (const x of S.buildings) if (x.k === small.id) x.k = big.id;
    for (const f of S.farms) if (f.k === small.id) f.k = big.id;
    for (const v of S.villagers) if (v.k === small.id) v.k = big.id;
    for (const v of awayVillagers()) if (v.k === small.id) v.k = big.id;
    for (const sh of S.ships) if (sh.k === small.id) sh.k = big.id;
    for (const g of ['food', 'wood', 'stone', 'gold']) { big[g] += small[g] || 0; small[g] = 0; }
    small.abandoned = true; crownsChanged(); small.merged = big.id; small.pop = 0; small.walls = null; clearKeep(small);
    if (S.markets && S.markets[small.id]) delete S.markets[small.id];
    log(`${small.name} has grown into ${big.name}: the two are one town now, under one ${CV(big).adj} magistracy.`, false, big);
    countPop(); assignHomes(); territorySoon();
    return;   // one a day
  }
}
// the second towns dropped from the 1492 map for standing too close to their crown's other towns: in a game saved
// before, each is wound up the first morning it is at peace, its people moving to the nearest town of the crown
const RETIRED = { 'Graz': 'austrian', 'Lwów': 'polish', 'Sofya': 'ottoman', 'Tânger': 'portuguese', 'Antwerpen': 'dutch', 'Köln': 'hre', 'al-Iskandariya': 'mamluk' };
function retireOutposts() {
  const done = S.flags.retired || (S.flags.retired = {});
  for (const K of S.kingdoms) {
    const civ = RETIRED[K.name];
    if (!civ || done[K.name] || K.abandoned || K.civ !== civ || (K.founded || 0) > 1 || seatOf(civ) === K) continue;
    if (S.raids.some(rd => rd.def === K.id || rd.att === K.id) || (S.armies || []).some(A => A.men.some(v => v.k === K.id) && A.battle)) continue;
    const to = S.kingdoms.filter(O => O !== K && !O.abandoned && O.civ === civ).sort((a, b) => Math.hypot(a.fire.tx - K.fire.tx, a.fire.ty - K.fire.ty) - Math.hypot(b.fire.tx - K.fire.tx, b.fire.ty - K.fire.ty))[0];
    if (!to) continue;
    done[K.name] = 1;
    const [gx, gy] = gatePos(to);
    for (const v of S.villagers) if (v.k === K.id) { interrupt(v); v.k = to.id; v.home = null; v.hidden = false; v.state = 'idle'; v.timer = R(0, 3); v.path = []; v.x = gx + R(-10, 10); v.y = gy + R(0, 8); }
    for (const v of awayVillagers()) if (v.k === K.id) v.k = to.id;
    for (const sh of S.ships) if (sh.k === K.id) sh.k = to.id;
    const dock = built(to, 'dock')[0];
    for (const b of S.buildings.slice()) if (b.k === K.id) { setOcc(b, 0); S.buildings.splice(S.buildings.indexOf(b), 1); for (const sh of S.ships) if (sh.home === b) { if (dock) sh.home = dock; else sh.remove = true; } }
    for (const f of S.farms.slice()) if (f.k === K.id) { for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) occ[idx(f.tx + x, f.ty + y)] = 0; S.farms.splice(S.farms.indexOf(f), 1); }
    for (const g of ['food', 'wood', 'stone', 'gold']) { to[g] += K[g] || 0; K[g] = 0; }
    K.abandoned = true; crownsChanged(); K.merged = to.id; K.pop = 0; K.walls = null; clearKeep(K);
    if (S.markets && S.markets[K.id]) delete S.markets[K.id];
    log(`The people of ${K.name} have moved to ${to.name}.`, false, to);
    countPop(); assignHomes(); territorySoon();
  }
}
// A new town springs up only where people can reach it and no one holds the land: on an unclaimed waterfront (a coast or
// a river bank, where the settlers' boats put in), or at the end of a road its crown has built out into the country.
// Inland country with no road is not settled until the crown builds one there (foundKingdom then lays it)
function waterfront(tx, ty) {
  if (coastDist[idx(tx, ty)] <= 5) return true;
  for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (inB(tx + x, ty + y) && river[idx(tx + x, ty + y)]) return true;
  return false;
}
function roadEnd(civ, tx, ty) {
  for (const K of S.kingdoms) if (K.civ === civ && K.crownRoads) for (const [x, y, w] of K.crownRoads) if (w === 'frontier' && Math.abs(x - tx) <= 4 && Math.abs(y - ty) <= 4) return true;
  return false;
}
function findColonySite(P) {
  let best = null, bs = -1e9, road = null, rs = -1e9; const land = !!CV(P).landPower, home = isEuroHome(P), euro = !!CV(P).european;
  const westward = P.civ === 'ottoman' && Math.random() < .5;   // half the time the Porte looks across the sea to Africa
  const tw = []; for (const K of S.kingdoms) { if (K.abandoned || unsettledFor(P.civ, K)) continue; tw.push(K.fire.tx, K.fire.ty); if (K.pendingSite) tw.push(K.pendingSite.tx, K.pendingSite.ty); }
  for (let ty = 6; ty < S.H - 3; ty += 3) for (let tx = 3; tx < S.W - 4; tx += 3) {
    const i = idx(tx, ty), c = landComp[i]; if (c < 0 || compSize[c] < 120 * GS * GS || coastDist[i] < 3) continue;
    const mine = realm[i] >= 0 && CIV_ORDER[realm[i]] === P.civ;
    // the Old World was long since settled: within any crown's lands its towns and villages already stood, so no new
    // town is planted there; only unclaimed country (the Livonian marches, the steppe, the open coasts) is free
    if (regionAt(tx, ty) !== 'americas' && (realm[i] >= 0 || claimBars(P.civ, i) || (owner && owner[i] !== -1))) continue;
    // in the Americas the newcomers settled within the native peoples' lands (La Isabela on Taíno Hispaniola),
    // though not at the gates of a native town
    const ow = owner && owner[i] !== -1 ? S.kingdoms[owner[i]] : null;
    // unclaimed land only, but for the end of the crown's own road (whose verge it already holds), and for the native
    // peoples' and the maroons' country, which the colonizers treat as open land (world.js: unsettledFor)
    if (ow && !unsettledFor(P.civ, ow) && !(ow.civ === P.civ && (roadEnd(P.civ, tx, ty) || (colonialTown(ow) && regionAt(tx, ty) === 'americas')))) continue;   // (a crown settles within the wilderness it claims overseas)
    // the one land power that crossed the sea: the Ottomans, who planted their corsair beylerbeyliks along the Barbary coast
    const barbary = land && P.civ === 'ottoman' && has(P, 'nav') && c !== P.comp && dayNum() >= 8 && tLat(ty) > 29 && tLon(tx) > -2 && coastDist[i] <= 8 && regionAt(tx, ty) !== 'americas';
    const heir = !!(claimMask && claimMask[i]);   // a fallen realm this crown is free to settle (claimBars let it through): Swedes cross the Baltic to Reval
    if (c !== P.comp && (!has(P, 'nav') || land) && !barbary && !(heir && has(P, 'nav'))) continue;
    if (land && !barbary && Math.hypot(tx - P.fire.tx, ty - P.fire.ty) > (mine || heir ? 150 : 45) * GS) continue; // land powers fill their own realm, and only push a little beyond it
    if (desert[i] || !seatOK(tx, ty)) continue;
    if (!colonySiteOK(P, tx, ty)) continue;   // colonize.js: charters, Tordesillas, the coast
    if (nearOwnTown(P.civ, tx, ty)) continue;
    const reg = regionAt(tx, ty); if (home && !mine && !heir && (reg === 'europe' || coastDist[i] > 9)) continue;
    let md2 = 1e18; for (let k = 0; k < tw.length; k += 2) { const dx = tx - tw[k], dy = ty - tw[k + 1], q = dx * dx + dy * dy; if (q < md2) { md2 = q; if (q < 676) break; } } if (md2 < 676) continue; const md = Math.sqrt(md2); if (regionAt(tx, ty) === 'americas' && md < 60) continue;   // the New World's towns stood far apart
    // never in another crown's country, nor so near it that the new town's ring would reach into it
    if (foreignNear(P.civ, tx, ty, 16, euro)) continue;
    const reach = waterfront(tx, ty) || roadEnd(P.civ, tx, ty);
    const lo0 = home && CV(P).european ? lodeAt(tx, ty) : null;
    const la = tLat(ty), sc = (lo0 ? 25 * lo0.rich : 0) + Math.min(md, 80 * GS) * .8 + Math.min(coastDist[i], 8) - Math.hypot(tx - P.fire.tx, ty - P.fire.ty) * (home ? .03 : .13) / GS + Math.random() * 14 + (home && reg === 'americas' ? 30 : 0) + (home && P.civ === 'portuguese' && reg === 'africa' ? 22 : 0) + (home && reg === 'americas' && la < 38 ? 12 : 0) + (heir ? 25 : 0) + (mine ? (land ? 30 : 4) + (placeName(P.civ, tx, ty, new Set()) ? 0 : -6) + nearPlace(P.civ, tx, ty) : 0) + (barbary ? (westward ? 220 : 40) + Math.hypot(tx - P.fire.tx, ty - P.fire.ty) * .13 : 0);
    // across the sea, the settlers' ship must be able to reach the site's shore from the home port
    const sc2 = sc + colonyScore(P, tx, ty);
    if (!reach) { if (c === P.comp && Math.hypot(tx - P.fire.tx, ty - P.fire.ty) <= sameSep(tx, ty) + 45 && sc2 > rs) { rs = sc2; road = { tx, ty, comp: c, needRoad: true }; } continue; }   // good land with no way to it yet
    if (sc2 > bs && (c === P.comp || seaReach(P, tx, ty))) { bs = sc2; best = { tx, ty, comp: c }; }
  }
  // the inland site wins only if it is plainly the better: a crown builds a road out to it before anyone settles there
  if (road && (!best || rs > bs + 15)) return road;
  return best;
}
function foundKingdom(P) {
  P.nextFound = dayNum() + 1;
  if (colonizer(P.civ) && regionOf(P) !== 'europe' && !colonyDue(P.civ)) { P.nextFound = dayNum() + RI(3, 6); return; }   // the crown's colonial pace (colonize.js)
  const site = (Math.random() < .75 && ruinSite(P)) || findColonySite(P); if (!site) { P.nextFound = dayNum() + 3; return; }
  if (site.needRoad) { P.nextFound = dayNum() + 3; roadJob((function* () { if (yield* crownRoadG(P, site.tx, site.ty, 'frontier', undefined, false)) P.nextFound = dayNum() + RI(2, 4); })()); return; }   // roads.js: the road goes out first, the settlers follow
  // Europe was already a settled land: once the world is full, no new towns are carved out of it, only overseas
  const near = regionAt(site.tx, site.ty) === regionOf(P), full = S.villagers.length / POP_SAFETY;
  if (near && full > .8) { P.nextFound = dayNum() + RI(6, 12); return; }
  if (P.pop < (P.peakPop || 0) * .85) { P.nextFound = dayNum() + RI(4, 8); return; }   // a town still refilling sends no one away
  const over = overseasFor(P, site.tx, site.ty); if (over && !colonyDue(P.civ)) { P.nextFound = dayNum() + RI(3, 6); return; }
  // those at home or at work indoors answer the call too: the boarding below brings them out
  const settlers = shuffle(S.villagers.filter(v => v.k === P.id && age(v) >= 16 && age(v) < 50 && v.state !== 'defend' && v.role !== 'scholar' && v.role !== 'enslaved')).sort((a, b) => age(a) - age(b)).slice(0, Math.min(near ? 16 : 14, Math.max(6, Math.floor(P.pop * (near ? .15 : .12)))));   // a town sends out a fraction of its young, never half of them
  if (settlers.length < 6) return;
  if (over) colonyPlanted(P.civ);
  P.nextFound = dayNum() + (isEuroHome(P) || CV(P).landPower ? RI(7, 12) : 12);
  const give = { wood: Math.min(P.wood, 50), stone: Math.min(P.stone, 30), food: Math.min(P.food, 100), gold: Math.min(P.gold, 20) };
  for (const k in give) P[k] -= give[k];
  const found = (lx, ly) => {
    const K = site.ruin && site.ruin.abandoned ? reclaim(site.ruin, P) : makeKingdom(P.civ, site.tx, site.ty, { techs: P.techs, parent: P.id }); Object.assign(K, give);
    for (const v of settlers) { if (lx !== undefined) { v.x = lx * T + R(1, 7); v.y = ly * T + R(2, 7); v.hidden = false; v.state = 'idle'; v.timer = R(0, 2); S.villagers.push(v); } else { interrupt(v); v.hidden = false; } v.k = K.id; v.home = null; event(v, `helped found ${K.name}`); }
    log(site.ruin ? `Settlers from ${P.name} have moved into the ruins of ${K.name} and raised the ${CV(P).adj} flag over it. They set to rebuilding the burnt-out houses.` : `Settlers from ${P.name} raised the ${CV(P).adj} flag over a new town: ${K.name}.`, false, K);
    countPop(); territorySoon(); if (!cam.locked) { cam.follow = null; cam.tx = K.fire.tx * T; cam.ty = K.fire.ty * T; cam.next = 40; cam.manualUntil = 0; }
    // a native or maroon town at the new colony's gates is burned and its people killed or driven off
    if (CV(P).european) for (const O of S.kingdoms.filter(O => !O.abandoned && O.comp === K.comp && unsettledLand(O) && Math.hypot(O.fire.tx - K.fire.tx, O.fire.ty - K.fire.ty) < townR(O) + townR(K) + 10)) burnTown(O, P, K);
    return K;
  };
  if (site.comp === P.comp) { found(); return; }
  const dock = built(P, 'dock')[0]; if (!dock) return;
  const b = dockBerths(dock)[0]; if (!b) return;
  const wc = wComp[idx(b[2], b[3])], land = shoreTiles.filter(s => s[4] === site.comp && wComp[idx(s[0] + s[2], s[1] + s[3])] === wc).map(s => [s, Math.hypot(s[0] - site.tx, s[1] - site.ty)]).sort((a, c) => a[1] - c[1]).slice(0, 12).map(a => a[0]);
  for (const s of land) {
    const route = seaRoute(b[2], b[3], s[0] + s[2], s[1] + s[3], true); if (!route) continue;
    // the ship lies at the quay while the settlers come down to it: those in sight walk to the dock and go aboard (the
    // rest, out of sight, are aboard already); she sails when all are aboard, or after a while for any held up
    const aboard = v => { const i = S.villagers.indexOf(v); if (i >= 0) S.villagers.splice(i, 1); v.state = 'aboard'; v.path = []; v.onArrive = null; };
    const dcx = dock.tx + (dock.w >> 1), dcy = dock.ty + (dock.h >> 1), quay = boxed((x, y) => Math.abs(x - dcx) <= 2 && Math.abs(y - dcy) <= 2, dcx - 2, dcy - 2, dcx + 2, dcy + 2);
    const walking = [];
    for (const v of settlers) {
      interrupt(v);
      if (!v.hidden && inCamView(v.x, v.y, -10) && goTo(v, quay, () => aboard(v), 'going down to the settler ship')) walking.push(v);
      else aboard(v);
    }
    const sh = makeShip([route[0]], 'settlers', P, { done: true, task: 'boarding' }); sh.cargo = settlers; sh.a = 1; P.pendingSite = site;
    let waited = 0;
    const sail = () => {
      for (const v of walking) if (S.villagers.includes(v)) aboard(v);
      sh.pts = route; sh.route = route; sh.i = 1; sh.done = false; sh.task = 'sail';
      sh.onArrive = () => { P.pendingSite = null; found(s[0], s[1]); sh.cargo = []; sh.pts.reverse(); sh.i = 1; sh.done = false; sh.fadeOut = true; sh.onArrive = () => { sh.remove = true; }; };
      log(`A ship of settlers sets sail from ${P.name} in search of new land.`, false, P);
      if (!cam.locked) { cam.follow = sh; cam.manualUntil = 0; cam.next = 60; }   // never over the one the player is following
    };
    const board = () => {
      waited += 3;
      // still coming: wait for them (a man held up in plain sight a little longer, so no one is seen to vanish)
      const late = walking.filter(v => S.villagers.includes(v));
      if (late.length && (waited < 150 || (waited < 400 && late.some(v => inCamView(v.x, v.y))))) { setTimeoutSim(sh, 3, board); return; }
      sail();
    };
    if (walking.length) setTimeoutSim(sh, 3, board); else sail();
    return;
  }
}

// ---------- ambient life ----------
function spawnP(k, x, y, vx, vy, life, c) { if (particles.length < 1200) particles.push({ k, x, y, vx, vy, life, max: life, c }); }
function releaseLanterns(n, K) { const fx = (K.fire.tx + 1) * T, fy = K.fire.ty * T + 4; for (let i = 0; i < n; i++) setTimeout(() => lanterns.push({ x: fx + R(-18, 18), y: fy + R(-8, 8), vx: R(-2, 2), vy: R(-7, -3.5), life: R(40, 70), ph: R(0, 6) }), i * R(300, 900)); }
const inView = (x, y, m = 30) => x > cam.x - m && x < cam.x + VW + m && y > cam.y - m && y < cam.y + VH + m;
function randomSparkInView(maxH) { for (let k = 0; k < 40; k++) { const x = Math.floor(cam.x + 10 + Math.random() * (VW - 20)), y = Math.floor(cam.y + 10 + Math.random() * (VH - 20)), tx = x >> 3, ty = y >> 3; if (inB(tx, ty) && tileH[idx(tx, ty)] < maxH) return y * CW + x; } return -1; }
function newCloud(x) { const parts = [], n = RI(3, 6), s = R(14, 30); for (let i = 0; i < n; i++) parts.push([R(-s, s) * 1.4, R(-s, s) * .5, R(s * .6, s * 1.1)]); return { x: x ?? -90, y: R(0, CH), parts, sp: R(.7, 1.3) }; }
function updAmbient(dt) {
  const hr = hour(), oc = overcast(), wind = 3 + oc * 6;
  const w = S.weather; w.timer -= dt;
  if (w.timer <= 0) { const r = Math.random(), rain = [.2, .25, .45, .08][SI.i]; w.kind = r < rain ? 'rain' : r < rain + .25 ? 'cloudy' : 'clear'; w.target = w.kind === 'clear' ? R(0, .15) : w.kind === 'cloudy' ? R(.3, .42) : R(.6, SI.i === 2 ? 1.1 : .9); w.timer = R(100, 260); }
  w.int += clamp(w.target - w.int, -dt * .008, dt * .008);
  const p = precipAmt();
  const want = Math.round(p * 650 * (VW * VH) / (960 * 540));
  for (let k = 0; k < want * dt * 2.5 && precip.length < want; k++) precip.push({ x: R(0, VW + 40), y: R(-20, VH), vx: -24 - oc * 20, vy: R(130, 170), life: R(.25, .6) });
  for (let i = precip.length - 1; i >= 0; i--) { const d = precip[i]; d.life -= dt; d.x += d.vx * dt; d.y += d.vy * dt; if (d.life <= 0) precip.splice(i, 1); }
  const target = Math.round((2 + oc * 12) * (CW * CH) / (960 * 540));
  for (const c of clouds) c.x += wind * c.sp * dt;
  clouds = clouds.filter(c => c.x < CW + 100);
  if (clouds.length < target && Math.random() < dt * .6) clouds.push(newCloud());
  flockTimer -= dt;
  if (flockTimer <= 0 && hr > 6 && hr < 19 && p < .5) {
    flockTimer = R(25, 70); const dir = Math.random() < .5 ? 1 : -1, n = RI(3, 9), birds = [];
    for (let i = 0; i < n; i++) { const k = Math.ceil(i / 2), side = i % 2 ? 1 : -1; birds.push({ ox: -dir * k * 5, oy: side * k * 4, ph: R(0, 6) }); }
    flocks.push({ x: dir > 0 ? cam.x - 40 : cam.x + VW + 40, y: cam.y + R(15, VH - 15), vx: dir * R(15, 22), vy: R(-4, 4), birds });
  }
  for (const f of flocks) { f.x += f.vx * dt; f.y += f.vy * dt; }
  flocks = flocks.filter(f => f.x > cam.x - 300 && f.x < cam.x + VW + 300);
  const gullsWanted = (hr > 6 && hr < 19.5 && p < .6) ? 5 : 0;
  if (gulls.length < gullsWanted && Math.random() < dt * .15) { const c = shoreTiles.filter(s => inView(s[0] * T, s[1] * T)); if (c.length) { const s = pick(c); gulls.push({ cx: s[0] * T + s[2] * 16, cy: s[1] * T + s[3] * 16, r: R(10, 26), a: R(0, 6), sp: R(.3, .6) * (Math.random() < .5 ? 1 : -1), life: R(30, 90) }); } }
  for (const g of gulls) { g.a += g.sp * dt; g.cx += Math.sin(g.a * .3) * dt * 2; g.life -= dt; }
  gulls = gulls.filter(g => g.life > 0);
  if (whaleDue >= 0 && !whale && hour() / 24 > whaleDue) { whaleDue = -1; const i = randomSparkInView(-.18); if (i >= 0) whale = { x: i % CW, y: (i / CW) | 0, t: 0, face: Math.random() < .5 ? 1 : -1 }; }
  if (whale) { whale.t += dt; whale.x += whale.face * dt * 2; if (whale.t > 5 && whale.t < 8 && Math.random() < dt * 30) spawnP('spout', whale.x + whale.face * 3, whale.y - 3, R(-4, 4), R(-28, -16), R(.6, 1), [235, 245, 255]); if (whale.t > 16) whale = null; }
  fishTimer -= dt; if (fishTimer <= 0) { fishTimer = R(3, 9); const i = randomSparkInView(-.08); if (i >= 0) { const x = i % CW, y = (i / CW) | 0; spawnP('ring', x, y, 0, 0, 1.6, [230, 245, 255]); for (let k = 0; k < 5; k++) spawnP('drop', x, y, R(-8, 8), R(-20, -10), R(.3, .5), [220, 240, 255]); } }
  if ((SI.i === 1 || SI.i === 0) && Math.random() < dt * 2) { const t = S.trees[Math.floor(Math.random() * S.trees.length)]; if (t && t.kind === 'oak' && inView(t.tx * T, t.ty * T)) { const f = foliage(t); if (f && f.blossom) spawnP('leaf', t.tx * T + 4 + R(-4, 4), t.ty * T - 6, wind * R(.6, 1.4), R(3, 6), R(3, 6), f.blossom); } }
  for (const h of S.buildings) {
    if (h.progress < 1 || !inView(h.tx * T, h.ty * T)) continue;
    if (h.type === 'house' && h.lit && Math.random() < dt * .8) spawnP('smoke', h.tx * T + (h.roof === 9 ? 8 : 12), h.ty * T + (h.roof === 9 ? 1 : -3), wind * .6 + R(-1, 1), R(-8, -5), R(2.5, 4.5), [210, 210, 214]);
    if (h.type === 'smithy' && hr > 7 && hr < 18 && Math.random() < dt * 2.5) spawnP('smoke', h.tx * T + 4, h.ty * T - 4, wind * .6 + R(-1, 1), R(-9, -5), R(2.5, 4.5), [150, 150, 154]);
  }
  for (const K of S.kingdoms) if (inView(K.fire.tx * T, K.fire.ty * T) && Math.random() < dt * (hr > 17 || hr < 7 ? 2 : .5)) spawnP('smoke', K.fire.tx * T + 4, K.fire.ty * T + 2, wind * .5 + R(-1, 1), R(-9, -5), R(2, 4), [200, 200, 204]);
  for (let i = particles.length - 1; i >= 0; i--) {
    const q = particles[i]; q.life -= dt; if (q.life <= 0) { particles.splice(i, 1); continue; }
    if (q.k === 'leaf') { q.x += (q.vx + Math.sin(q.life * 3) * 5) * dt; q.y += q.vy * dt; }
    else if (q.k === 'chip' || q.k === 'drop' || q.k === 'spout') { q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 50 * dt; }
    else if (q.k !== 'ring') { q.x += q.vx * dt; q.y += q.vy * dt; if (q.k === 'puff') { q.vx *= .96; q.vy *= .96; } }
  }
  for (const l of lanterns) { l.x += (l.vx + wind * .3) * dt; l.y += l.vy * dt; l.life -= dt; }
  lanterns = lanterns.filter(l => l.life > 0 && l.y > -10);
  const ffWanted = (hr > 20.3 || hr < 4.5) && p < .3 ? 50 : 0;
  if (fireflies.length < ffWanted && Math.random() < dt * 4) { const t = S.trees[Math.floor(Math.random() * S.trees.length)]; if (t && inView(t.tx * T, t.ty * T)) fireflies.push({ x: t.tx * T + R(-8, 12), y: t.ty * T + R(-8, 12), vx: 0, vy: 0, ph: R(0, 6), life: R(20, 60) }); }
  for (const f of fireflies) { f.vx += R(-8, 8) * dt; f.vy += R(-8, 8) * dt; f.vx *= .97; f.vy *= .97; f.x += f.vx * dt; f.y += f.vy * dt; f.life -= dt; }
  fireflies = fireflies.filter(f => f.life > 0 && (ffWanted > 0 || Math.random() > dt * .3));
}

// ---------- main update ----------
function update(dt) {
  const prevHr = hour(), prevDay = Math.floor(S.t); tickNo++; pathMsTick = 0;
  S.t += dt / DAY_SEC; SI = seasonInfo();
  const hr = hour();
  if (!roadsBuilt) buildRoads();
  countPop(); sweepReservations(dt); updWalkLabels(dt); tracksTick(dt);
  if (Math.floor(S.t) !== prevDay) onNewDay();
  if (prevHr < 7 && hr >= 7) onMorning(); else if (morningQ.length) morningTick();
  if (prevHr < 19 && hr >= 19) onDusk();
  if (prevHr < 21 && hr >= 21) onNight();
  flavorCooldown -= dt;
  planTimer -= dt; if (planTimer <= 0) { planTimer = 4 / S.kingdoms.length; plan(S.kingdoms[planIdx++ % S.kingdoms.length]); }
  if (terrJob) territoryStep(); terrTimer -= dt; if (terrTimer <= 0 && !terrJob) { terrTimer = 60; S._terrAt = S.t; territoryBegin(true);   /* towns grow slowly; a conquest or a new town asks for a survey at once (territorySoon) */ }
  if (dayNum() >= S.nextConflict && hr > 8 && hr < 15) { if (startConflict()) S.nextConflict = dayNum() + RI(3, 6); else S.nextConflict++; }
  const gr = [1.2, 1, .9, .7][SI.i];
  // saplings grow in turns: a twentieth of the forest each tick, by twenty ticks' worth
  { const n = S.trees.length, step = Math.ceil(n / 20), a = (S.treeCur = ((S.treeCur || 0) + step) % Math.max(1, n)), dg = dt * 20 / DAY_SEC * .3 * gr;
    for (let k = 0; k < step; k++) { const t = S.trees[(a + k) % n]; if (t && t.g < 1) t.g = Math.min(1, t.g + dg); } }
  for (const f of S.farms) growCrop(f, dt);
  if (Math.random() < dt * .08 && S.trees.length && S.trees.length < S.W * S.H * .24) {
    const t = pick(S.trees); if (t.g >= 1) { const tx = t.tx + RI(-2, 2), ty = t.ty + RI(-2, 2); if (inB(tx, ty) && tile[idx(tx, ty)] === 3 && occ[idx(tx, ty)] === 0 && !river[idx(tx, ty)] && S.wear[idx(tx, ty)] < 30 && !isRoad(idx(tx, ty)) && (!owner || owner[idx(tx, ty)] < 0)) addTree(tx, ty, t.kind, .02); }
  }
  if (S.rocks.length < 900 && Math.random() < dt * .02) { const tx = RI(0, S.W - 1), ty = RI(0, S.H - 1); if (tile[idx(tx, ty)] === 4 && occ[idx(tx, ty)] === 0) addRock(tx, ty, RI(1, 3)); }
  for (const K of S.kingdoms) { K.gold += built(K, 'market').length * .02 * dt * (has(K, 'bank') ? 1.5 : 1); addSci(K, dt * (.008 + built(K, 'chapel').length * .006), null); }
  const p = precipAmt();
  for (const b of S.buildings) {
    if (b.fire > 0) {
      b.hp -= dt * .45 * b.fire; if (p > 0) b.fire = Math.max(0, b.fire - dt * .03 * p);
      if (Math.random() < dt * 6 * b.fire) spawnP('smoke', b.tx * T + R(2, b.w * T - 2), b.ty * T + R(-2, 4), R(-2, 2) + 2, R(-12, -6), R(2, 4), [70, 64, 60]);
      if (b.hp <= 0) ruin(b);
    } else if (b.progress >= 1 && b.hp < BT[b.type].hp && !underAttack(kOf(b))) b.hp = Math.min(BT[b.type].hp, b.hp + dt * .3);
  }
  updRaid(dt); feudScan(dt); updForts(dt); updArmies(dt); skirmishTick(dt); innFlagsTick(dt); banditTick(dt); updBandits(dt); updAttrition(dt); updCanoes(dt); updGenerals(); updAmbush(dt); updCannons(dt); updSeaBattles(dt); updDefenses(dt); updShips(dt); updShots(dt); updDisease(dt);
  // people out of sight, going about ordinary business, are looked after every other tick with twice the time:
  // the same day's work and walking, at half the cost. Anyone fighting, robbed or in sight is run every tick
  { const odd = tickNo & 1;
    for (const v of S.villagers) {
      if (v.state === 'defend' || v.state === 'feud' || v.bFoe || inView(v.x, v.y, 60)) { v._lod = 0; updVillager(v, dt); continue; }
      if (((v.id & 1) === odd) && !v._lod) { v._lod = 1; continue; }   // its turn is the next tick
      updVillager(v, v._lod ? dt * 2 : dt); v._lod = 0;
    } }
  wallGuardAll();
  for (const s of S.sheep) updSheep(s, dt);
  updAmbient(dt); forestTrim(dt); seaQueueTick(); roadWorkTick();
}
