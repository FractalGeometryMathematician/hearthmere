'use strict';
/* City walls. A town that has grown large and knows masonry raises a ring of stone around its built-up heart, with
   towers and a gatehouse. The work takes days and stone. While the wall stands, an attacking army must halt
   at it and batter a breach, under fire from the towers, before it can get at the town; cannon and great captains
   breach faster. A wall is repaired in peacetime. Risings start inside the walls, so walls are no help against them. */
const WALL_POP = 40;
function wallRadius(K) {
  const ds = S.buildings.filter(b => b.k === K.id && b.type !== 'fort' && b.type !== 'fortress').map(b => Math.hypot(b.tx + b.w / 2 - K.fire.tx, b.ty + b.h / 2 - K.fire.ty)).sort((a, b) => a - b);
  if (ds.length < 5) return 0;
  return clamp(Math.round(ds[Math.floor(ds.length * .8)] + 2), 9, 24);
}
// the ring, laid out a tile at a time, starting from the gate on the south side; nothing is built in the water
const wallMax = (K, r) => (220 + r * 14) * (seatOf(K.civ) === K ? 2 : 1);  // a crown's seat is girdled with its strongest walls
// The trace of the wall is not a circle: it runs round the built-up town at a little distance, bulging where the
// houses spread out along a road and drawing in where they do not, and it keeps to the town's own ground: it turns
// along the shore rather than leap a strait or a river mouth, and it never strays onto another crown's land.
const WALL_SECT = 48;
function wallProfile(K, base) {
  const cx = K.fire.tx + .5, cy = K.fire.ty, rs = new Array(WALL_SECT).fill(0), seen = new Array(WALL_SECT).fill(0);
  // how far the town reaches in each direction (the houses within a sector either side)
  for (const b of S.buildings) {
    if (b.k !== K.id || b.type === 'fort' || b.type === 'fortress' || b.progress < 1) continue;
    const dx = b.tx + b.w / 2 - cx, dy = b.ty + b.h / 2 - cy, d = Math.hypot(dx, dy); if (d > base + 10) continue;
    const s = Math.floor(((Math.atan2(dy, dx) / (Math.PI * 2)) % 1 + 1) % 1 * WALL_SECT);
    for (let k = -2; k <= 2; k++) { const j = (s + k + WALL_SECT) % WALL_SECT; rs[j] = Math.max(rs[j], d); seen[j]++; }
  }
  let r = rs.map((d, j) => clamp(seen[j] ? d + 2.5 : base * .7, Math.max(6, base * .55), base + 6));
  const smooth = a => a.map((v, j) => (a[(j + WALL_SECT - 1) % WALL_SECT] + v * 2 + a[(j + 1) % WALL_SECT]) / 4);
  r = smooth(smooth(r));
  // the town's own ground: the wall stops short of open water, another landmass or another crown's territory
  const own = (x, y) => { if (!inB(x, y) || !isLand(x, y) || landComp[idx(x, y)] !== K.comp) return false; const o = owner ? owner[idx(x, y)] : -1; return o < 0 || !S.kingdoms[o] || S.kingdoms[o].civ === K.civ; };
  for (let j = 0; j < WALL_SECT; j++) {
    const a = (j + .5) / WALL_SECT * Math.PI * 2; let ok = 0;
    for (let d = 1; d <= r[j] + 1; d += .5) { if (!own(Math.floor(cx + Math.cos(a) * d), Math.floor(cy + Math.sin(a) * d))) break; ok = d; }
    r[j] = Math.max(4, Math.min(r[j], ok - .5));
  }
  // no sharp notch or spike: a stretch is never much further out than its neighbours
  for (let p = 0; p < 2; p++) r = r.map((v, j) => Math.min(v, Math.max(r[(j + WALL_SECT - 1) % WALL_SECT], r[(j + 1) % WALL_SECT]) + 2));
  r = r.map(v => Math.round(v * 10) / 10);
  return { rs: r, mean: Math.round(r.reduce((s, v) => s + v, 0) / WALL_SECT), max: Math.max(...r) };
}
// the wall's distance from the town's centre, in tiles, in the direction a (radians, as Math.atan2 gives it)
function wallRAt(D, a) {
  const W = D.walls; if (!W) return 0; if (!W.rs) return W.r;
  let f = ((a / (Math.PI * 2)) % 1 + 1) % 1 * WALL_SECT - .5; f = (f + WALL_SECT) % WALL_SECT;
  const i = Math.floor(f) % WALL_SECT, j = (i + 1) % WALL_SECT, t = f - Math.floor(f);
  return W.rs[i] * (1 - t) + W.rs[j] * t;
}
const wallRMax = D => D.walls ? (D.walls.rMax || D.walls.r) : 0;
function newWalls(K, r) {
  const P = wallProfile(K, r), W = { r: P.mean, rs: P.rs, rMax: P.max, progress: 0, hp: 0, max: wallMax(K, P.mean), breached: false };
  K.walls = W; W.segs = wallSegs(K); return W;
}
// the ring laid out a tile at a time along the trace, starting on the south side; nothing is built in the water
function wallSegs(K) {
  const cx = K.fire.tx + .5, cy = K.fire.ty, cap = seatOf(K.civ) === K, pts = [];
  const M = Math.ceil(Math.PI * 2 * wallRMax(K) * 3);
  let lx = null, ly = null;
  const add = (tx, ty) => { if (tx === lx && ty === ly) return; if (pts.length && pts[0][0] === tx && pts[0][1] === ty && pts.length > 8) return; pts.push([tx, ty]); lx = tx; ly = ty; };
  for (let m = 0; m <= M; m++) {
    const a = Math.PI / 2 + m / M * Math.PI * 2, rr = wallRAt(K, a), tx = Math.floor(cx + Math.cos(a) * rr), ty = Math.floor(cy + Math.sin(a) * rr);
    // where the trace steps by more than a tile, the gap is filled so the ring stays whole
    if (lx !== null && Math.max(Math.abs(tx - lx), Math.abs(ty - ly)) > 1) { const n = Math.max(Math.abs(tx - lx), Math.abs(ty - ly)), x0 = lx, y0 = ly; for (let k = 1; k < n; k++) add(Math.round(x0 + (tx - x0) * k / n), Math.round(y0 + (ty - y0) * k / n)); }
    add(tx, ty);
  }
  const n = pts.length, segs = [], every = Math.max(5, Math.round(n / (cap ? 15 : 10)));
  pts.forEach(([tx, ty], i) => {
    if (!inB(tx, ty) || !isLand(tx, ty)) return;
    segs.push({ k: K.id, x: tx * T + 4, y: ty * T + 7, i, n, t: i === 0 ? 'gate' : i % every === 0 ? 'tower' : 'wall', cap });
  });
  return segs;
}
function wallsDaily() {
  const started = new Set();
  // the great towns of 1492 are walled already: Paris, Konstantiniyye, Sevilla, Benin City with its earthworks
  if (!S.flags.walls1492) { S.flags.walls1492 = true; for (const K of S.kingdoms) if (!K.abandoned && !K.walls && (K.pop >= 45 || (K.pop >= 30 && seatOf(K.civ) === K)) && has(K, 'masonry') && !VOLUNTEERS.has(K.civ)) { const r = wallRadius(K); if (r) { const W = newWalls(K, r); W.progress = 1; W.hp = W.max; } } return; }
  for (const K of S.kingdoms) {
    if (K.abandoned) continue;
    let W = K.walls;
    // a ring laid out before walls followed the lie of the land is traced again, as it stands: built, half-built or breached
    if (W && !W.rs) { const { progress, hp, breached } = W, r0 = W.r; W.rs = null; const N = newWalls(K, wallRadius(K) || r0); N.progress = progress; N.breached = breached; N.hp = progress >= 1 ? Math.min(N.max, hp * N.max / Math.max(1, wallMax(K, r0))) : hp; W = N; wallStamp = -1; }
    if (!W) {
      if (K.pop < WALL_POP || (K.slighted && dayNum() - K.slighted < YEAR * 2) || !has(K, 'masonry') || VOLUNTEERS.has(K.civ) || started.has(K.civ) || K.stone < 40 || underAttack(K)) continue;
      const r = wallRadius(K); if (!r) continue;
      newWalls(K, r);
      started.add(K.civ);
      log(`${K.name} has begun to raise a stone wall around the town.`, false, K);
      continue;
    }
    // building: about a tenth of the ring a day, paid for in stone and timber
    if (W.progress < 1) {
      const cost = 6 + W.r * .8; if (K.stone < cost || underAttack(K)) continue;
      K.stone -= cost; K.wood = Math.max(0, K.wood - cost * .4);
      W.progress = Math.min(1, W.progress + .1 * (has(K, 'trace') ? 1.2 : 1));
      if (W.progress >= 1) { W.hp = W.max; log(`The walls of ${K.name} are finished: towers, a gatehouse, and a ring of stone ${Math.round(W.r * 2 * Math.PI)} paces round.`, true, K); }
      continue;
    }
    // repair in peacetime
    if (W.hp < W.max && !underAttack(K) && K.stone >= 8) { K.stone -= 8; W.hp = Math.min(W.max, W.hp + W.max * .15); if (W.hp >= W.max * .5 && W.breached) { W.breached = false; log(`The breach in the walls of ${K.name} has been closed.`, false, K); } }
  }
}
const wallUp = K => K && K.walls && K.walls.progress >= 1 && K.walls.hp > 0;
// called for every attacker: one who reaches a standing wall from outside must halt there and batter at it
function wallStops(r, rd, dt) {
  if (rd.revolt || !(r.state === 'seek' || r.state === 'march' || r.state === 'attack')) return false;
  const D = S.kingdoms[rd.def]; if (!wallUp(D)) return false;
  const cx = (D.fire.tx + .5) * T, cy = D.fire.ty * T, dx = r.x - cx, dy = r.y - cy, d = Math.hypot(dx, dy) || 1, R0 = wallRAt(D, Math.atan2(dy, dx)) * T;
  if (r.inWall === undefined) r.inWall = d < R0 - T; // came ashore inside, from the harbour side
  if (r.inWall || d > R0 + 3) return false;
  r.x = cx + dx / d * (R0 + 2); r.y = cy + dy / d * (R0 + 2); r.path = null; r.target = null; r.anim += dt; r.face = dx > 0 ? -1 : 1;
  if (r.state === 'march') rd.arrived = true;
  const A = r.k >= 0 ? S.kingdoms[r.k] : null;
  D.walls.hp -= dt * .15 * (A && has(A, 'gun') ? 1.6 : 1) * (rd.gen ? 2.5 : 1);
  if (Math.random() < dt * .6) spawnP('puff', r.x - dx / d * 6 + R(-3, 3), r.y - dy / d * 6 - 4, R(-4, 4), R(-8, -2), R(.4, .8), [170, 160, 140]);
  const guns = A && has(A, 'gun');
  if (!rd.atWall) { rd.atWall = true; log(`The ${A ? CV(A).adj + ' ' + (rd.war ? 'army' : 'raiders') : 'pirates'} come up against the walls of ${D.name}, and ${guns ? 'bring up their guns to batter a breach' : 'set ladders to the walls to storm them'}.`, true, D); }
  // without guns, men cannot hammer a breach in stone: one storm by ladder, and if the walls hold, they give it up
  if (!guns && rd.wsT !== S.t) { rd.wsT = S.t; if ((rd.atWallT = (rd.atWallT || 0) + dt) > 60 && !rd.repulsed) {
    rd.repulsed = true; rd.broken = true;
    log(`The storm of ${D.name} fails: the ${A ? CV(A).adj : 'pirates'} are thrown down from the ladders, and draw off from the walls.`, true, D);
    for (const q of rd.raiders) if (fighting(q)) { q.state = 'flee'; q.path = null; }
    return true;
  } }
  if (D.walls.hp <= 0) breachWall(D, A, r.x, r.y);
  return true;
}
// ---------- no one walks through a standing wall ----------
let wallList = null, wallListT = -1;
function walledTowns() { if (wallListT !== S.t || !wallList) { wallListT = S.t; wallList = S.kingdoms.filter(K => !K.abandoned && wallUp(K)); } return wallList; }
const wallCentre = D => [(D.fire.tx + .5) * T, D.fire.ty * T];
// the walled town whose ring (x, y) is near, if any
function wallNear(x, y, pad = 24) {
  for (const D of walledTowns()) { if (!D.walls) continue; const [cx, cy] = wallCentre(D), R0 = wallRMax(D) * T + pad; if (Math.abs(x - cx) < R0 && Math.abs(y - cy) < R0 && Math.hypot(x - cx, y - cy) < R0) return D; }
  return null;
}
const wallIn = (D, x, y) => { const [cx, cy] = wallCentre(D); return Math.hypot(x - cx, y - cy) < wallRAt(D, Math.atan2(y - cy, x - cx)) * T; };
// is there masonry where the ring passes (x, y)? the ring is left open only where it meets the water
function wallAt(D, x, y) { for (const s of D.walls.segs) if (Math.abs(s.x - x) < T * 1.6 && Math.abs(s.y - 3 - y) < T * 1.6) return true; return false; }
// two men on opposite sides of a standing wall cannot come to blows; they can only shoot over it
function acrossWall(a, b) {
  const D = wallNear(a.x, a.y) || wallNear(b.x, b.y); if (!D) return false;
  return wallIn(D, a.x, a.y) !== wallIn(D, b.x, b.y);
}
// one who has stepped across the ring where the wall stands is put back on the side he came from
function wallBlock(u, px, py) {
  if (px === u.x && py === u.y) return false;
  const D = wallNear(u.x, u.y, 12); if (!D) return false;
  const [cx, cy] = wallCentre(D), a = Math.atan2(u.y - cy, u.x - cx), R0 = wallRAt(D, a) * T, was = Math.hypot(px - cx, py - cy) < R0, now = Math.hypot(u.x - cx, u.y - cy) < R0;
  if (was === now) return false;
  const wx = cx + Math.cos(a) * R0, wy = cy + Math.sin(a) * R0;
  if (!wallAt(D, wx, wy)) return false;
  // the gatehouse is a way through, not more wall: open to anyone by day, and opened for the town's own soldiers
  // even when it is shut against the enemy (an army mustered in the town marches out through it)
  const own = (u.k >= 0 && S.kingdoms[u.k] && S.kingdoms[u.k].civ === D.civ) || u.captive === D.id;   // (prisoners are led in by the gate)
  if ((own || !gateShut(D)) && D.walls.segs.some(s => s.t === 'gate' && Math.abs(s.x - wx) < T * 1.6 && Math.abs(s.y - 3 - wy) < T * 1.6)) return false;
  const r = was ? R0 - 2.5 : R0 + 2.5; u.x = cx + Math.cos(a) * r; u.y = cy + Math.sin(a) * r;
  return true;
}
function breachWall(D, A, x, y) {
  if (D.walls.breached && D.walls.hp <= 0) return;
  D.walls.hp = 0; D.walls.breached = true;
  log(`The walls of ${D.name} are breached! The ${A ? folk(A) : 'pirates'} pour into the town.`, true, D);
  for (let k = 0; k < 16; k++) spawnP('smoke', x + R(-12, 12), y + R(-10, 4), R(-4, 4), R(-10, -4), R(1.5, 3), [150, 140, 120]);
}
// the towers on a standing wall shoot at those besieging it
function wallShooters(D) {
  if (!wallUp(D)) return [];
  return D.walls.segs.filter(s => s.t === 'tower' || s.t === 'gate').map(s => ({ o: s, x: s.x, y: s.y - 14 }));
}
// ---------- drawing ----------
function drawWallSeg(s) {
  const K = S.kingdoms[s.k], W = K && K.walls; if (!W) return;
  if (s.i / s.n > W.progress) return;                 // not built yet
  const st = CV(K).stone || [168, 160, 148], md = rgb(st), lt = rgb(mix(st, [255, 255, 255], .22)), dk = rgb(mul(st, .68));
  const broken = W.progress >= 1 && W.hp <= 0, ruin = K.abandoned, x = s.x, y = s.y;
  const h = (s.t === 'tower' ? 15 : s.t === 'gate' ? 13 : s.t === 'pier' || (broken && (s.i % 3 === 0)) ? 3 : 8) + (s.cap && !(broken && s.i % 3 === 0) ? 3 : 0);
  const ol = rgb(mul(st, .42));
  if (s.t !== 'water') fill(x - 6, y - 1, 12, 3, 'rgba(20,24,24,.38)');
  if (s.t === 'tower') {
    fill(x - 6, y - h - 1, 12, h + 1, ol); fill(x - 5, y - h, 10, h, md); fill(x - 5, y - h, 2, h, lt); fill(x + 3, y - h, 2, h, dk);
    for (let m = 0; m < 5; m += 2) fill(x - 5 + m * 2, y - h - 2, 2, 2, md);
    fill(x - 1, y - h + 5, 2, 3, '#2a2420');
    if (has(K, 'gun') && !broken) { fill(x - 9, y - h + 4, 4, 2, '#3a3632'); fill(x + 5, y - h + 4, 4, 2, '#3a3632'); fill(x - 9, y - h + 4, 1, 2, '#1a1816'); fill(x + 8, y - h + 4, 1, 2, '#1a1816'); } // guns on the tower
    if (!ruin) { fill(x, y - h - 8, 1, 6, '#5a4632'); fill(x + 1, y - h - 8, 4, 3, rgb(K.banner)); }
  } else if (s.t === 'gate') {
    fill(x - 7, y - h - 1, 14, h + 1, ol); fill(x - 6, y - h, 12, h, md); fill(x - 6, y - h, 2, h, lt); fill(x + 4, y - h, 2, h, dk);
    for (let m = 0; m < 6; m += 2) fill(x - 6 + m * 2, y - h - 2, 2, 2, md);
    fill(x - 2, y - 7, 4, 7, '#2a2018'); fill(x - 1, y - 8, 2, 1, '#2a2018');
  } else if (s.t === 'water' && s.boom) {
    // the boom: a stone post on each bank and a chain sagging across the stream
    fill(x - 5, y - 6, 2, 6, ol); fill(x + 4, y - 6, 2, 6, ol); fill(x - 5, y - 6, 1, 5, md); fill(x + 4, y - 6, 1, 5, md);
    fill(x - 3, y - 4, 2, 1, '#2a2420'); fill(x - 1, y - 3, 3, 1, '#2a2420'); fill(x + 2, y - 4, 2, 1, '#2a2420');
  } else if (s.t === 'water') {
    // the arch over the river: a band of masonry on top, the portcullis drawn up beneath it, open water below
    fill(x - 5, y - h - 1, 11, 6, ol); fill(x - 4, y - h, 9, 5, md); fill(x - 4, y - h, 9, 1, lt); fill(x - 4, y - h + 4, 9, 1, dk);
    if (!broken) for (let m = 0; m < 9; m += 3) fill(x - 4 + m, y - h - 2, 2, 2, md);
    for (let m = 0; m < 9; m += 2) fill(x - 4 + m, y - h + 5, 1, 2, '#2a2420');
  } else {
    fill(x - 5, y - h - 1, 11, h + 1, ol); fill(x - 4, y - h, 9, h, md); fill(x - 4, y - h, 9, 1, lt); fill(x - 4, y - 3, 9, 3, dk);
    if (!broken || s.i % 3) for (let m = 0; m < 9; m += 3) fill(x - 4 + m, y - h - 2, 2, 2, md);
    if (broken && s.i % 3 === 0) for (let k = 0; k < 3; k++) fill(x - 4 + k * 3, y - 1, 2, 1, dk);
  }
  if (ruin) { ctx.globalAlpha = .35; fill(x - 5, y - h - 2, 10, h + 2, '#2a2622'); ctx.globalAlpha = 1; }
}

// ---------- siege guns ----------
// A crown that knows gunpowder drags cannon along with its armies. The guns halt out of reach of the defenders,
// pound the walls of a town or a fort until they are breached, and fire into the defenders in the open.
// If the army breaks, the guns are abandoned where they stand.
function addCannons(rd, A, w) {
  if (!w || !rd.arms || !rd.arms.army || !has(A, 'gun')) return;
  const land = rd.raiders.filter(r => r.landWar); if (!land.length) return;
  const n = Math.min(4, 1 + Math.floor(rd.arms.army / 14) + (has(A, 'blast') ? 1 : 0));
  rd.guns = [];
  for (let i = 0; i < n; i++) { const r = land[land.length - 1 - (i % land.length)]; rd.guns.push({ rd, k: A.id, x: r.x + R(-8, 8), y: r.y + R(-6, 6), face: 1, cd: R(2, 4), recoil: 0, anim: 0, hp: 7, gun: true }); }
  rd.arms.guns = n;
  log(`${n === 1 ? 'A siege gun rolls' : n + ' siege guns roll'} out with the ${CV(A).adj} army.`, false, A);
}
function updCannons(dt) {
  // the walls of 1492 stand from the first moment, not from the first dawn
  if (!S.flags.walls1492 && S.kingdoms.length) { if (!S.crowns) initCrowns(); wallsDaily(); }
  for (const rd of S.raids) {
    if (!rd.guns || rd.gunsLost) continue;
    const D = S.kingdoms[rd.def], A = S.kingdoms[rd.guns[0].k]; if (!D || !A) continue;
    const live = rd.raiders.filter(r => r.landWar && !r.routed && r.state !== 'dead' && r.state !== 'home' && r.state !== 'flee' && r.state !== 'muster');
    if (!live.length) {
      if (rd.raiders.some(r => r.landWar && r.state === 'muster')) { for (const g of rd.guns) follow(g, rd.raiders.filter(r => r.state === 'muster'), dt); continue; }
      // guns still in their own country, the march called off or beaten back before it got far, are dragged home into
      // the nearest town of their crown: no gunner leaves his piece on his own doorstep. They go in by its gate.
      const g0 = rd.guns[0];
      if (rd.gunsHome === undefined) { const own = S.kingdoms.filter(K => K.civ === A.civ && !K.abandoned && K.merged === undefined).map(K => [K, Math.hypot(K.fire.tx - g0.x / T, K.fire.ty - g0.y / T)]).sort((a, b) => a[1] - b[1])[0]; rd.gunsHome = own && own[1] < 40 ? own[0].id : null; if (rd.gunsHome !== null) log(`The ${CV(A).adj} gunners drag their cannon back into ${own[0].name}.`, false, own[0]); }
      if (rd.gunsHome !== null) {
        const H = S.kingdoms[rd.gunsHome], [gx, gy] = H && !H.abandoned ? gatePos(H) : [g0.x, g0.y]; let inside = 0;
        for (const g of rd.guns) { if (g.dead) { inside++; continue; } const d = Math.hypot(gx - g.x, gy - g.y); if (d < 8 || !H || H.abandoned) { inside++; continue; } g.face = gx > g.x ? 1 : -1; stepTo(g, gx, gy, dt, 10); }
        if (inside >= rd.guns.length) rd.gunsLost = true;
        continue;
      }
      // where the guns are left: before the town if they reached it, otherwise on the road, by the nearest town. They
      // stay where they were left, silent, their crews gone, until the victors drag them off
      const atD = Math.hypot(g0.x / T - D.fire.tx, g0.y / T - D.fire.ty) < (D.walls ? wallRMax(D) : 0) + 20;
      rd.gunsLost = true; for (const g of rd.guns) if (!g.dead) leftGuns.push(Object.assign({}, g, { left: S.t, recoil: 0 }));
      log(atD ? `The ${CV(A).adj} gunners abandon their cannon before ${D.name}.` : `The ${CV(A).adj} gunners abandon their cannon on the road near ${battlePlace(g0.x, g0.y)}.`, false, D); continue;
    }
    const cx = (D.fire.tx + .5) * T, cy = D.fire.ty * T, near = live.some(r => Math.hypot(r.x - cx, r.y - cy) < ((D.walls ? wallRMax(D) : 0) + 16) * T);
    for (const g of rd.guns) {
      if (g.dead) continue;
      if (g.hp <= 0) { g.dead = true; for (let q = 0; q < 12; q++) spawnP('smoke', g.x + R(-6, 6), g.y + R(-6, 2), R(-4, 4), R(-10, -4), R(1, 2.5), [80, 74, 68]); const atD = Math.hypot(g.x / T - D.fire.tx, g.y / T - D.fire.ty) < (D.walls ? wallRMax(D) : 0) + 20, Fq = !atD && rd.siege; log(atD ? `${aAn(CV(A).adj, 1)} ${CV(A).adj} siege gun before ${D.name} is smashed by the defenders' cannon.` : `${aAn(CV(A).adj, 1)} ${CV(A).adj} siege gun is smashed by the cannon of ${Fq ? Fq.name : `the enemy near ${battlePlace(g.x, g.y)}`}.`, false, D); continue; }
      g.recoil = Math.max(0, g.recoil - dt * 3);
      // what to fire at: a fort under siege, a standing wall, or the defenders in the open
      let aim = null, range = 0, hit = null;
      const F = rd.siege && rd.siege.hp > 0 ? rd.siege : null;
      if (F) { const [fx, fy] = fortCentre(F); aim = { x: fx, y: fy }; range = 80; hit = () => { F.hp -= 14; }; }
      else if (wallUp(D) && near) {
        const s = D.walls.segs.filter(s => s.i / s.n <= D.walls.progress).reduce((b, s) => !b || Math.hypot(s.x - g.x, s.y - g.y) < Math.hypot(b.x - g.x, b.y - g.y) ? s : b, null);
        if (s) { aim = { x: s.x, y: s.y - 4 }; range = 72; hit = () => { D.walls.hp -= 12; if (D.walls.hp <= 0) breachWall(D, A, s.x, s.y); }; }
      } else if (rd.defs && rd.defs.length) {
        const f = nearestOf(rd.defs, g, 140); if (f) { aim = f; range = 100; }
      }
      if (!aim) { follow(g, live, dt); continue; }
      const d = Math.hypot(aim.x - g.x, aim.y - g.y); g.face = aim.x > g.x ? 1 : -1;
      if (d > range) { stepTo(g, aim.x, aim.y, dt, 9); continue; }
      g.cd -= dt; if (g.cd > 0) continue;
      g.cd = R(3.5, 5) * (has(A, 'blast') ? .85 : 1); g.recoil = 1;
      const mx = g.x + g.face * 7, my = g.y - 6;
      shots.push({ x: mx, y: my, tgt: hit ? { x: aim.x, y: aim.y + 5, hp: 1e9, state: 'target' } : aim, kind: 'ball', sp: 140, by: hit ? null : g });
      for (let q = 0; q < 6; q++) spawnP('puff', mx, my, R(-12, 12) + g.face * 8, R(-12, 2), R(.6, 1.3), [232, 230, 224]);
      Music.boom();
      if (hit) hit();
    }
  }
}
function stepTo(g, x, y, dt, sp) { const dx = x - g.x, dy = y - g.y, d = Math.hypot(dx, dy) || 1, s = Math.min(d, sp * dt); const nx = g.x + dx / d * s, ny = g.y + dy / d * s; if (isLand(Math.floor(nx / T), Math.floor(ny / T))) { g.x = nx; g.y = ny; } g.anim += dt; }
// the guns trail along behind the army
function follow(g, live, dt) { if (!live.length) return; let x = 0, y = 0; for (const r of live) { x += r.x; y += r.y; } x /= live.length; y /= live.length; if (Math.hypot(x - g.x, y - g.y) > 22) { g.face = x > g.x ? 1 : -1; stepTo(g, x, y, dt, 10); } }
let leftGuns = [];   // cannon abandoned in the field: drawn where they stand, without their crews, for a day and a half
function drawCannon(g) {
  const A = S.kingdoms[g.k], x = Math.round(g.x - g.face * g.recoil * 2), y = Math.round(g.y), f = g.face;
  fill(x - 6, y - 1, 12, 2, 'rgba(20,24,24,.3)');
  if (g.left === undefined) {
  // the crew, in the crown's colours
  const ban = A ? rgb(A.banner) : '#555';
  for (const ox of [-8 * f, -11 * f]) { fill(x + ox, y - 7, 2, 5, ban); fill(x + ox, y - 9, 2, 2, '#d8b090'); fill(x + ox, y - 2, 2, 2, '#3a3028'); }
  }
  // carriage, wheels and bronze barrel
  fill(x - 4, y - 5, 8, 2, '#6a4a2a');
  fill(x - 4, y - 4, 3, 3, '#2e2418'); fill(x + 1, y - 4, 3, 3, '#2e2418'); fill(x - 3, y - 3, 1, 1, '#8a6a40'); fill(x + 2, y - 3, 1, 1, '#8a6a40');
  const bx = f > 0 ? x - 3 : x - 6; fill(bx, y - 7, 9, 2, '#b08a44'); fill(bx, y - 7, 9, 1, '#d4ae60'); fill(f > 0 ? bx + 9 : bx - 1, y - 7, 1, 2, '#2a2018');
}

// ---------- gates ----------
// a standing wall can be passed only at its gate, and the gate is shut at night and whenever the enemy is near (an
// enemy army or a campaign against the town within a few days' march, or the town under attack): the watch lets no
// one in or out. Townsfolk find their way round by the gate; those caught outside at nightfall sleep outside.
// wallSolid per tile: 1 masonry, 2 a shut gate (an open gate is 0, like open ground)
let shutRings = [];
// a walk that would have to pass a shut gate is refused at once, without searching the country for a way round
function gateBars(sx, sy, gx, gy) {
  for (const [cx, cy, r] of shutRings) { const a = Math.hypot(sx - cx, sy - cy) < r - .5, b = Math.hypot(gx - cx, gy - cy) < r - .5; if (a !== b) return true; }
  return false;
}
let wallSolid = null, wallTiles = [], wallStamp = -1, gatesIgnore = false, walkWalls = false;
function gateShut(K) {
  const hr = hour(); if (hr >= 21.5 || hr < 5) return true;
  if (underAttack(K) || S.raids.some(r => r.def === K.id && r.war && r.phase !== 'muster' && r.phase !== 'sail')) return true;
  if (!crownAtWar(K.civ)) return false;
  if (liveArmies().some(A => A.civ !== K.civ && warOf(A.civ, K.civ) && A.comp === K.comp && Math.hypot(A.x / T - K.fire.tx, A.y / T - K.fire.ty) < 45)) return true;
  // an enemy campaign marching past, whatever town it is bound for, finds the gates barred against it
  return S.raids.some(rd => rd.war && rd.att >= 0 && S.kingdoms[rd.att] && warOf(S.kingdoms[rd.att].civ, K.civ) && rd.raiders.some(r => fighting(r) && Math.abs(r.x / T - K.fire.tx) < 40 && Math.abs(r.y / T - K.fire.ty) < 40));
}
function wallMaskUpdate(force) {
  const N = S.W * S.H; if (!wallSolid || wallSolid.length !== N) { wallSolid = new Uint8Array(N); wallTiles = []; force = true; }
  const st = Math.floor(S.t * 20); if (!force && st === wallStamp) return; wallStamp = st;   // a few times a game hour
  for (const i of wallTiles) wallSolid[i] = 0; wallTiles = []; shutRings = [];
  for (const K of S.kingdoms) {
    const W = K.walls; if (K.abandoned || !W || W.hp <= 0 || W.progress <= 0) continue;
    // where a highway or street runs out through the wall there is a gate; a town on the shore whose south gate would
    // stand in the sea gets one on its landward side
    // (looked at again whenever the roads grow: a highway laid later through the wall gets its gate cut, or men are walled in)
    const gk = W.segs.length + (roadsBuilt ? 1e5 : 0) + 1e6 + (typeof roadTiles !== 'undefined' ? roadTiles.length * 1e7 : 0);
    if (W.gated !== gk) {
      W.gated = gk;
      for (const s of W.segs) if (s.t === 'wall' && roadMask && isRoad(idx(Math.floor(s.x / T), Math.floor(s.y / T)))) s.t = 'gate';
      // where a river runs in under the wall, a water gate: the wall carried over the stream on an arch, a tower
      // standing on either bank
      for (const s of W.segs) { const tx = Math.floor(s.x / T), ty = Math.floor(s.y / T), i = idx(tx, ty); if (s.t !== 'gate' && (navR[i] || (river[i] && rAt(tx * T + 4, ty * T + 4) > .5))) s.t = 'water'; }
      // (a tower stands only beside or behind the opening, never in front of it where it would hide the water; where
      // the wall runs north and south the opening is closed by a chain boom rather than spanned by an arch)
      W.segs.forEach((s, j) => {
        if (s.t !== 'water') return; const a = W.segs[j - 1], b = W.segs[j + 1];
        s.boom = [a, b].some(o => o && Math.abs(o.i - s.i) === 1 && o.y !== s.y);
        for (const o of [a, b]) if (o && (o.t === 'wall' || o.t === 'tower') && Math.abs(o.i - s.i) === 1) o.t = o.y <= s.y ? 'tower' : 'pier';
      });
      reBerth(K);
      // a wall broken by water runs in several stretches: each stretch gets a gate of its own, or a strip of land it
      // crosses would be cut off from the town
      const runs = []; let cur = [];
      for (const s of W.segs) { if (cur.length && s.i !== cur[cur.length - 1].i + 1) { runs.push(cur); cur = []; } cur.push(s); }
      if (cur.length) { if (runs.length && runs[0][0].i === 0 && cur[cur.length - 1].i === W.segs[0].n - 1) runs[0] = cur.concat(runs[0]); else runs.push(cur); }
      if (runs.length > 1) for (const run of runs) if (!run.some(s => s.t === 'gate')) run[run.length >> 1].t = 'gate';
      if (!W.segs.some(s => s.t === 'gate') && W.segs.length) { const [px, py] = plaza(K), s = W.segs.reduce((b, s) => (isLand(Math.floor(s.x / T), Math.floor(s.y / T) + 1) ? Math.hypot(s.x / T - px, s.y / T - py) : 1e9) < (isLand(Math.floor(b.x / T), Math.floor(b.y / T) + 1) ? Math.hypot(b.x / T - px, b.y / T - py) : 1e9) ? s : b); s.t = 'gate'; }
    }
    const shut = gateShut(K); if (shut && W.progress >= 1) shutRings.push([K.fire.tx + .5, K.fire.ty, W.rMax || W.r]);
    // the gatehouse: the passage through it is the gate tile and the wall tiles hard by it (the drawn ring is a
    // tile or two thick in places, and a gate must lead somewhere)
    const gates = new Set();
    for (const s of W.segs) if (s.t === 'gate') { const gx = Math.floor(s.x / T), gy = Math.floor(s.y / T); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) gates.add(idx(gx + dx, gy + dy)); }
    for (const s of W.segs) {
      if (s.i / s.n > W.progress) continue;
      const i = idx(Math.floor(s.x / T), Math.floor(s.y / T)), g = gates.has(i); if (g && !shut) continue;
      wallSolid[i] = g ? 2 : 1; wallTiles.push(i);
    }
  }
  // which 8x8 patches of map have a wall in or beside them: a step that starts and ends well clear of every wall
  // (any step is under 4 tiles) cannot cross one, and wallGuard need not trace it
  const cw = (S.W >> 3) + 1, ch = (S.H >> 3) + 1;
  if (!wallCell || wallCell.length !== cw * ch) wallCell = new Uint8Array(cw * ch); else wallCell.fill(0);
  for (const i of wallTiles) { const cx = (i % S.W) >> 3, cy = ((i / S.W) | 0) >> 3; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = cx + dx, y = cy + dy; if (x >= 0 && y >= 0 && x < cw && y < ch) wallCell[y * cw + x] = 1; } }
}
let wallCell = null;
const nearWallCell = (px, py) => { const cx = Math.floor(px / T) >> 3, cy = Math.floor(py / T) >> 3, cw = (S.W >> 3) + 1; return cx >= 0 && cy >= 0 && wallCell[cy * cw + cx] === 1; };
// ---------- the one rule ----------
// No one, soldier or civilian, friend or foe, passes a wall except by an open gate or a breach. Every walker's step
// this tick is checked against the wall mask after all of the movement code has run, so no route, formation, chase
// or shove can carry anyone over the masonry, whatever moved them.
function wallStepBlocked(x0, y0, x1, y1, gateOpen) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (T / 2)));
  let pi = Math.floor(x0 / T), pj = Math.floor(y0 / T);
  for (let k = 1; k <= n; k++) {
    const i = Math.floor((x0 + (x1 - x0) * k / n) / T), j = Math.floor((y0 + (y1 - y0) * k / n) / T);
    if (i === pi && j === pj) continue;
    if (!inB(i, j)) return false;
    const s = wallSolid[idx(i, j)]; if (s && !(gateOpen && s === 2) && !wallSolid[idx(pi, pj)]) return true;          // onto the wall or a shut gate
    if (i !== pi && j !== pj && wallSolid[idx(i, pj)] && wallSolid[idx(pi, j)]) return true;   // slipping through a corner
    pi = i; pj = j;
  }
  return false;
}
function wallGuard(u) {
  const px = u._gx, py = u._gy; u._gx = u.x; u._gy = u.y;
  if (px === undefined || u.hidden || u.state === 'aboard' || u.state === 'dead' || (u.rd && u.state === 'home') || u.lying) return;   // (a raider home again is only a record: the man walks as a townsman)
  if (px === u.x && py === u.y) return;
  if (Math.hypot(u.x - px, u.y - py) > T * 4) return;   // set down somewhere by the game (a gate, a ship), not walked
  if (!nearWallCell(px, py) && !nearWallCell(u.x, u.y)) return;
  // a shut gate is opened for the town's own soldiers, coming or going (the same rule as wallBlock)
  const Wn = wallNear(u.x, u.y, 24), own = Wn && ((u.k >= 0 && S.kingdoms[u.k] && S.kingdoms[u.k].civ === Wn.civ && (u.rd || u.relief || u.role === 'soldier' || u.v)) || u.captive === Wn.id);
  if (!wallStepBlocked(px, py, u.x, u.y, own)) return;
  u.x = px; u._gx = px; u.y = py; u._gy = py;
  // the way he meant to go is no good: townsfolk think again what to do, soldiers find a new road
  if (u.rd || !u.role || typeof idle !== 'function' || u.state === 'defend' || u.relief) { if (u.path && u.path.length) u.path = null; }
  else if (u.state === 'walk' || u.state === 'work' || u.state === 'carry' || u.state === 'home') { u.path = []; u.trip = 0; idle(u, R(.5, 2)); }
  else if (u.path && u.path.length) u.path = [];
  // one who has run into a wall plans his way round walls from now on, unless it is the wall he has come to batter
  const D = wallNear(u.x, u.y, 24), rd = u.rd;
  if (u.relief || !(rd && D && rd.def === D.id && wallUp(D)) || u.state === 'flee' || u.state === 'home') u.wallAware = true;   // (the relief army defends that wall: it goes out by the gate)   // (falling back, he goes round them)
}
function wallGuardAll() {
  wallMaskUpdate(); if (!wallTiles.length) return;
  // most people are nowhere near a wall: one look at the 8x8 patch grid, where they are and where they were, and on
  const cw = (S.W >> 3) + 1, wc = wallCell, P = T * 8;
  const far = u => { const x = u.x, y = u.y, gx = u._gx; if (gx === undefined || x < 0 || y < 0 || gx < 0 || u._gy < 0) return false;
    if (wc[((y / P) | 0) * cw + ((x / P) | 0)] === 1 || wc[((u._gy / P) | 0) * cw + ((gx / P) | 0)] === 1) return false; u._gx = x; u._gy = y; return true; };
  for (const v of S.villagers) if (!far(v)) wallGuard(v);
  for (const r of raiders) if (!far(r)) wallGuard(r);
  for (const rd of S.raids) if (rd.relief && rd.relief.units) for (const u of rd.relief.units) wallGuard(u);   // a second check of the same man in a tick is a no-op
}
// does a straight walk from (x0,y0) to (x1,y1), in pixels, pass over a standing wall or a shut gate?
function lineCrossesWall(x0, y0, x1, y1) {
  if (!wallSolid) return false;
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (T / 2));
  for (let k = 1; k < n; k++) { const i = idx(Math.floor((x0 + (x1 - x0) * k / n) / T), Math.floor((y0 + (y1 - y0) * k / n) / T)); if (wallSolid[i]) return true; }
  return false;
}
// is the straight walk clear of water, buildings and rocks?
function seaLineLand(x0, y0, x1, y1) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (T / 2));
  for (let k = 1; k < n; k++) { const tx = Math.floor((x0 + (x1 - x0) * k / n) / T), ty = Math.floor((y0 + (y1 - y0) * k / n) / T); if (!inB(tx, ty) || blocked(tx, ty)) return false; }
  return true;
}
const wallStop = i => walkWalls && wallSolid && wallSolid[i] && (wallSolid[i] === 1 || !gatesIgnore);
