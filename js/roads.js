'use strict';
/* Roads. Every town has its streets: lanes that branch out from the square before the keep to every door, the way
   a market town grows along the roads that meet at its centre. Between neighbouring towns run the highways, the
   king's roads and old Roman ways that carriers, drovers and posts travel. Roads are laid deliberately, not worn by
   feet: a road tile carries the directions it joins its neighbours in, and is drawn as a clean band of packed earth
   (cobbles in the streets). Footpaths worn by everyday comings and goings still show, faintly, where traffic is heavy.

   The network is not saved: it is laid out again from the towns and buildings whenever a game is begun or loaded. */

// per tile: bits 0-7 join the eight neighbours (in util.js's DX/DY order), ROAD marks a road, HIGH a highway
const ROAD = 256, HIGH = 512;
let roadMask = null, roadLinks = new Set(), roadsBuilt = false, roadTiles = [];   // roadTiles: every tile with a road, as laid
const OPP = [1, 0, 3, 2, 7, 6, 5, 4];          // the opposite of each direction in DX/DY
const isRoad = i => roadMask && (roadMask[i] & ROAD);
// an army off the road, over fields, heath and forest, with its baggage, guns and carts, makes half the way it would on a road
const offRoadMul = (x, y) => { const tx = Math.floor(x / T), ty = Math.floor(y / T); if (!inB(tx, ty)) return 1; const i = idx(tx, ty); return isRoad(i) ? 1 : river[i] ? .15 : .5; };
const plaza = K => [K.fire.tx, K.fire.ty - 1];   // the open square between the keep and the hearth

function joinTiles(a, b, high) {
  const ax = a % S.W, ay = (a / S.W) | 0, bx = b % S.W, by = (b / S.W) | 0;
  for (let d = 0; d < 8; d++) if (ax + DX[d] === bx && ay + DY[d] === by) {
    roadMask[a] |= ROAD | (1 << d) | (high ? HIGH : 0); roadMask[b] |= ROAD | (1 << OPP[d]) | (high ? HIGH : 0); return;
  }
}
function layRoad(tiles, high) {   // tiles: a run of adjacent tile indices
  for (let k = 0; k < tiles.length; k++) {
    const i = tiles[k]; if (occ[i] === 1) clearTile(i % S.W, (i / S.W) | 0);   // the way is cut through the woods
    if (!(roadMask[i] & ROAD)) roadTiles.push(i);
    roadMask[i] |= ROAD | (high ? HIGH : 0); if (k) joinTiles(tiles[k - 1], i, high);
  }
}

// ---------- streets ----------
// one shortest-path tree grown out from the town square over open ground: every door is joined to the square by
// following the tree back, so the lanes share their trunk and branch as they near the houses, instead of each
// house cutting its own path across the town
let stDist = null, stPrev = null;
function townStreets(K) {
  const [px, py] = plaza(K), R0 = 34, x0 = Math.max(1, px - R0), y0 = Math.max(1, py - R0), x1 = Math.min(S.W - 2, px + R0), y1 = Math.min(S.H - 2, py + R0);
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, N = bw * bh;
  if (!stDist || stDist.length < N) { stDist = new Float32Array(N); stPrev = new Int32Array(N); }
  stDist.fill(1e9, 0, N); stPrev.fill(-1, 0, N);
  const open = (x, y) => { const i = idx(x, y), t = tile[i]; if (t < 2 || t === 5) return false; const o = occ[i]; return !(o === 2 || o === 3 || o === 5); };
  const li = (x, y) => (y - y0) * bw + (x - x0);
  if (!open(px, py)) return;
  heap.n = 0; stDist[li(px, py)] = 0; heapPush(li(px, py), 0);
  while (heap.n > 0) {
    const c = heapPop(), cx = c % bw + x0, cy = ((c / bw) | 0) + y0, dc = stDist[c];
    for (let d = 0; d < 8; d++) {
      const nx = cx + DX[d], ny = cy + DY[d]; if (nx < x0 || ny < y0 || nx > x1 || ny > y1 || !open(nx, ny)) continue;
      if (d >= 4 && (!open(cx + DX[d], cy) || !open(cx, cy + DY[d]))) continue;
      // straight lanes are cheaper than diagonal ones, and an existing road is cheaper still
      const n = li(nx, ny), step = (d >= 4 ? 1.5 : 1) * (isRoad(idx(nx, ny)) ? .6 : river[idx(nx, ny)] ? 8 : 1), nd = dc + step;
      if (nd < stDist[n] - 1e-6) { stDist[n] = nd; stPrev[n] = c; heapPush(n, Math.round(nd * 64)); }
    }
  }
  const lane = (sx, sy) => {
    if (sx < x0 || sy < y0 || sx > x1 || sy > y1) return;
    let c = li(sx, sy); if (stDist[c] >= 1e9) return;
    const run = []; while (c >= 0) { run.push(idx(c % bw + x0, ((c / bw) | 0) + y0)); c = stPrev[c]; }
    layRoad(run, false);
  };
  const reach = townR(K) * 1.15;   // the town proper: farmsteads and mills out in the fields get no lane of their own
  for (const b of S.buildings) {
    if (b.k !== K.id || b.type === 'fort' || b.type === 'fortress' || b.type === 'tower' || b.estate) continue;
    if (Math.hypot(b.tx + 1 - px, b.ty + 1 - py) > reach) continue;
    // the door is on the front (south) face; a dock's lane runs to its landward side
    lane(b.tx + (b.w >> 1), b.ty + b.h);
  }
  // the wall's gate is joined to the square too
  if (K.walls && K.walls.segs.length) { const g = K.walls.segs.find(s => s.t === 'gate'); if (g) lane(Math.floor(g.x / T), Math.floor(g.y / T) - 1); }
}
// a house finished after the streets were laid: a lane from its door to the nearest street
function streetFor(b) {
  if (!roadMask || b.type === 'fort' || b.type === 'fortress' || b.type === 'tower') return;
  const K = S.kingdoms[b.k]; if (!K || b.estate) return;
  const sx = b.tx + (b.w >> 1), sy = b.ty + b.h; if (!inB(sx, sy)) return;
  const [px, py] = plaza(K); if (Math.hypot(b.tx + 1 - px, b.ty + 1 - py) > townR(K) * 1.15) return;
  const p = survey(sx, sy, boxed((x, y) => isRoad(idx(x, y)) || (x === px && y === py), px - 40, py - 40, px + 40, py + 40), 6000);
  if (p) layRoad([idx(sx, sy), ...p.map(([x, y]) => idx(x, y))], false);
}

// ---------- highways ----------
// each town is joined to its two nearest neighbours on its landmass, whoever holds them, if they lie within a few
// days' travel: the road runs from square to square, and two roads that meet run on as one
const HIGH_MAX = 100;
// a road is surveyed with rivers to be bridged, not walked round
function survey(sx, sy, goal, n) { bridging = true; try { return findPath(sx, sy, goal, n); } finally { bridging = false; } }
// ---------- road works, a little at a time ----------
// Surveying a highway is a long search across the country, and done all at once it stalls the world for a moment. So
// road works are kept in a list and carried on a few milliseconds a tick: each job is a generator that yields while
// it surveys. The same jobs run straight through (now) where the whole network is laid out at once, in a new world.
// The search has arrays of its own, so a survey left half done keeps its place while the townsfolk find their ways.
let rsPrev = null, rsG = null, rsSeen = null, rsDone = null, rsStamp = 0, rsId = new Int32Array(4096), rsKey = new Float64Array(4096), rsN = 0;
function rsPush(i, k) {
  if (rsN === rsId.length) { const a = new Int32Array(rsN * 2), b = new Float64Array(rsN * 2); a.set(rsId); b.set(rsKey); rsId = a; rsKey = b; }
  let j = rsN++; while (j > 0) { const p = (j - 1) >> 1; if (rsKey[p] <= k) break; rsId[j] = rsId[p]; rsKey[j] = rsKey[p]; j = p; } rsId[j] = i; rsKey[j] = k;
}
function rsPop() {
  const top = rsId[0], n = --rsN, li = rsId[n], lk = rsKey[n]; let j = 0;
  while (true) { let c = 2 * j + 1; if (c >= n) break; if (c + 1 < n && rsKey[c + 1] < rsKey[c]) c++; if (rsKey[c] >= lk) break; rsId[j] = rsId[c]; rsKey[j] = rsKey[c]; j = c; }
  rsId[j] = li; rsKey[j] = lk; return top;
}
// the same search as survey() (findPathA with rivers to be bridged), a few thousand tiles at a time
function* surveyG(sx, sy, goal, maxNodes) {
  const W = S.W, H = S.H, N = W * H, s = clamp(sy, 0, H - 1) * W + clamp(sx, 0, W - 1);
  if (!boxReachable(s, goal.box)) return null;
  if (!rsPrev || rsPrev.length !== N) { rsPrev = new Int32Array(N); rsG = new Int32Array(N); rsSeen = new Uint16Array(N); rsDone = new Uint16Array(N); rsStamp = 0; }
  if (++rsStamp > 65000) { rsSeen.fill(0); rsDone.fill(0); rsStamp = 1; }
  const st = rsStamp, prev = rsPrev, G = rsG, seen = rsSeen, done = rsDone, tl = tile, oc = occ, rm = roadMask, rv = river;
  const [bx0, by0, bx1, by1] = goal.box;
  const hOf = (x, y) => Math.max(x < bx0 ? bx0 - x : x > bx1 ? x - bx1 : 0, y < by0 ? by0 - y : y > by1 ? y - by1 : 0);
  const solid = i => { const tt = tl[i]; if (tt < 2 || tt === 5) return true; const o = oc[i]; return o === 2 || o === 3 || o === 5; };
  const cost = (i, diag) => (rm && (rm[i] & 256) ? 2 : rv[i] ? 16 : 5) + (diag ? 1 : 0);
  rsN = 0; prev[s] = -1; seen[s] = st; G[s] = 0; rsPush(s, hOf(s % W, (s / W) | 0) * 16384);
  let opened = 0;
  while (rsN > 0) {
    const c = rsPop(); if (done[c] === st) continue; done[c] = st;
    if (++opened > maxNodes) return null;
    if ((opened & 2047) === 0) { yield; if (rsStamp !== st) return null; }   /* another survey took the arrays meanwhile */
    const cx = c % W, cy = (c / W) | 0;
    if (c !== s && goal(cx, cy)) { const p = []; let k = c; while (k !== s) { p.push([k % W, (k / W) | 0]); k = prev[k]; } return p.reverse(); }
    for (let d = 0; d < 8; d++) {
      const nx = cx + DX[d], ny = cy + DY[d]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const ni = ny * W + nx; if (done[ni] === st || solid(ni)) continue;
      const g = G[c] + cost(ni, d >= 4); if (seen[ni] === st && G[ni] <= g) continue;
      if (d >= 4 && (solid(cy * W + nx) || solid(ny * W + cx)) && !(rm && (rm[c] & (1 << d)) && bankOK(cy * W + nx) && bankOK(ny * W + cx))) continue;
      seen[ni] = st; G[ni] = g; prev[ni] = c; const h = hOf(nx, ny) * 3; rsPush(ni, (g + h) * 16384 + h * 2 + (d >= 4 ? 1 : 0));
    }
  }
  return null;
}
// a survey: at once (now), or a little at a time
function* srv(now, sx, sy, goal, n) { if (now) return survey(sx, sy, goal, n); return yield* surveyG(sx, sy, goal, n); }
// is the voyage between two harbours short enough that they are joined by sea? In the background, the job waits
// (a tick at a time) while the voyage is charted
function* bySeaG(A, B, now) {
  if (now) return bySea(A, B);
  let r = bySea(A, B, true);
  for (let k = 0; !r && k < 3000 && seaWaiting(A, B); k++) { yield 'wait'; r = bySea(A, B, true); }
  return r;
}
function seaWaiting(A, B) {
  const da = dockOf(A), db = dockOf(B); if (!da || !db) return false;
  const [, , ax, ay] = dockBerths(da)[0], [, , bx, by] = dockBerths(db)[0]; return seaCharting(ax, ay, bx, by);
}
function runG(g) { let r; do r = g.next(); while (!r.done); return r.value; }
let roadJobs = [], roadsDailyBusy = false;
function roadJob(g) { if (roadJobs.length < 40) roadJobs.push(g); }
function roadJobsReset() { roadJobs = []; roadsDailyBusy = false; }
// carried on each tick: 4 ms at most, and a job waiting on a voyage being charted lets the tick go
function roadWorkTick() {
  if (!roadJobs.length) return; const t0 = performance.now();
  while (roadJobs.length && performance.now() - t0 < 4) {
    let r; try { r = roadJobs[0].next(); } catch (e) { console.error(e); r = { done: true }; }
    if (r.done) roadJobs.shift(); else if (r.value === 'wait') { roadJobs.push(roadJobs.shift()); if (roadJobs.length === 1) return; }
  }
}
// a highway between two towns. Each is recorded (highroads.js) so it is laid again as it was whenever the network is
// rebuilt, even after its towns have fallen. When the world is first laid out, a highway that would run across land
// no crown holds is never made; one built later is kept by its towns' crowns, or by the crown that paid for it (by)
function linkTowns(A, B, by) { return runG(linkTownsG(A, B, by, true)); }
function* linkTownsG(A, B, by, now) {
  const key = A.id < B.id ? A.id + '|' + B.id : B.id + '|' + A.id; if (roadLinks.has(key)) return 0;
  const hr = HR(), rec = hr.links[key];
  if (rec === 0 && !by) return 0;
  roadLinks.add(key);
  const [ax, ay] = plaza(A), [bx, by2] = plaza(B);
  const p = yield* srv(now, ax, ay, boxed((x, y) => Math.abs(x - bx) <= 1 && Math.abs(y - by2) <= 1, bx - 1, by2 - 1, bx + 1, by2 + 1), 60000);
  if (!p || !roadMask) return 0;
  if (rec === undefined || rec === 0) {
    if (!by && !hr.init && !roadHeld(p)) { hr.links[key] = 0; roadLinks.delete(key); return 0; }
    hr.links[key] = by ? [A.id, B.id, by] : [A.id, B.id];
  }
  const tiles = [idx(ax, ay), ...p.map(([x, y]) => idx(x, y))];
  layRoad(tiles, true); innsAlong(p, A, B); linkTiles.set(key, tiles);
  return 1;
}
// ---------- crown roads ----------
// a crown builds proper roads out to what it newly plants, an estate in the country or a town founded since 1492,
// joining it to the crown's own roads. The nearest town of that crown pays for the labour and the timber, and the
// country a few miles either side of the road answers to the crown that built it. The roads a crown has built are kept
// with the town (K.crownRoads) and laid again, free, whenever the network is rebuilt.
const CROWN_CLAIM = 5;
function crownRoad(K, gx, gy, what, free) { return runG(crownRoadG(K, gx, gy, what, free, true)); }
function* crownRoadG(K, gx, gy, what, free, now) {
  if (!roadMask || K.abandoned || !inB(gx, gy) || !isLand(gx, gy)) return 0;
  const slot = typeof free === 'number' ? free : -1;
  const own = i => { if (!owner) return false; const o = owner[i]; return o >= 0 && S.kingdoms[o] && S.kingdoms[o].civ === K.civ; };
  // the crown's nearest road: any road on its own land, other than the streets of the place being joined
  const mine = (x, y) => { const i = idx(x, y); return isRoad(i) && own(i) && Math.hypot(x - gx, y - gy) > (what === 'town' ? townR(K) + 2 : 4); };
  const home = S.kingdoms.filter(O => O !== K && !O.abandoned && O.civ === K.civ && O.comp === K.comp).sort((a, b) => Math.hypot(a.fire.tx - gx, a.fire.ty - gy) - Math.hypot(b.fire.tx - gx, b.fire.ty - gy))[0];
  const ref = home || K, mx = (gx + ref.fire.tx) / 2, my = (gy + ref.fire.ty) / 2, hw = Math.max(Math.abs(gx - ref.fire.tx), Math.abs(gy - ref.fire.ty)) / 2 + 40;
  const p = yield* srv(now, gx, gy, boxed(mine, Math.round(mx - hw), Math.round(my - hw), Math.round(mx + hw), Math.round(my + hw)), 40000);
  if (!p || p.length < 3 || p.length > 160 || !roadMask || K.abandoned) return 0;
  const payer = what === 'town' && home ? home : K, wood = p.length * .5, gold = p.length * .3;
  const tiles = [idx(gx, gy), ...p.map(([x, y]) => idx(x, y))];
  if (!free) { if (payer.wood < wood + 20 || payer.gold < gold + 5) return 0; payer.wood -= wood; payer.gold -= gold; (K.crownRoads || (K.crownRoads = [])).push([gx, gy, what, tiles]); }
  else if (slot >= 0 && K.crownRoads[slot]) K.crownRoads[slot][3] = tiles;   // kept, to be laid again as it is
  linkTiles.set('cr:' + K.id + ':' + (slot >= 0 ? slot : K.crownRoads.length - 1), tiles);
  layRoad(tiles, true);
  for (const [x, y] of [[gx, gy], ...p]) staleChunk(Math.floor(y * T / CS) * 4096 + Math.floor(x * T / CS));
  // the land along it: every third tile is a claim, unless it runs near a town of another crown
  claimAlong(K, tiles.slice(1));
  if (!free) { log(what === 'frontier' ? `The ${CV(K).adj} crown builds a road ${p.length > 60 ? 'many miles ' : ''}out from ${K.name} into the open country ${dirWord(gx - K.fire.tx, gy - K.fire.ty)}, where settlers mean to found a new town.` : `The ${CV(K).adj} crown builds a road ${p.length > 60 ? 'many miles ' : ''}out to ${what === 'town' ? 'the new town of ' + K.name : `${K.name}'s new ${what}`}, and the country along it comes under ${CV(K).adj} rule.`, false, K); territorySoon(); }
  return 1;
}
function claimAlong(K, tiles) {
  const cl = K._rclaim || (K._rclaim = []);
  for (let k = 0; k < tiles.length; k += 3) { const t = tiles[k], x = t % S.W, y = (t / S.W) | 0; if (S.kingdoms.some(O => !O.abandoned && O.civ !== K.civ && Math.hypot(O.fire.tx - x, O.fire.ty - y) < townR(O) + 8)) continue; cl.push(t); }
}
// the crown roads laid again as they were built: those of a fallen town too, unkept now, but still there
function crownRoadsRelay() {
  let n = 0;
  for (const K of S.kingdoms) {
    if (!K.crownRoads) continue; K._rclaim = [];
    K.crownRoads.forEach((e, j) => {
      const [x, y, w, tl] = e;
      if (tl && tl.length) { layRoad(tl, true); linkTiles.set('cr:' + K.id + ':' + j, tl); if (!K.abandoned) claimAlong(K, tl.slice(1)); n++; }
      else n += crownRoad(K, x, y, w, j);
    });
  }
  if (n) territorySoon();
}
// a town on the sea or a navigable river with no harbour of its own: a landing is built at its waterfront, and one
// small vessel keeps a service from it, so it is joined to its neighbours by water rather than by a highway; more
// ships follow if the passengers come
function waterService(K) {
  if (K.abandoned || K._wsDone || dockOf(K)) { K._wsDone = true; return false; }
  K._wsDone = true;
  const s = findDockSite(K, townR(K) + 10); if (!s) return false;
  const d = addBuilding(K, 'dock', s.tx, s.ty, 1, { dir: s.dir });
  if (!dockBerths(d).length) return false;
  launchShip(K, d, 'merchant', true);
  if (typeof streetFor === 'function') streetFor(d);
  return true;
}
// two harbour towns with open water between them are joined by the ships of the coastal service, not by a road
function bySea(A, B, later) {   // (later: a passing question, answered once the voyage is charted)
  if (outlaw(A, B)) return false;
  const da = dockOf(A), db = dockOf(B); if (!da || !db) return false;
  const [, , ax, ay] = dockBerths(da)[0], [, , bx, by] = dockBerths(db)[0], r = seaRoute(ax, ay, bx, by, !later);
  return !!r && r.length < Math.hypot(A.fire.tx - B.fire.tx, A.fire.ty - B.fire.ty) * 3 + 20;
}
function townHighways(K) { return runG(townHighwaysG(K, true)); }
function* townHighwaysG(K, now) {
  // one highway to the nearest town not joined to it by sea: the rest of the world is reached by sea
  const near = S.kingdoms.filter(O => O !== K && !O.abandoned && O.comp === K.comp).map(O => [O, Math.hypot(O.fire.tx - K.fire.tx, O.fire.ty - K.fire.ty)]).filter(a => a[1] < HIGH_MAX).sort((a, b) => a[1] - b[1]);
  for (const [O] of near) { if (O.abandoned || (yield* bySeaG(K, O, now))) continue; yield* linkTownsG(K, O, undefined, now); break; }
  K.roadsDone = true;
}

// ---------- tracks ----------
// beaten cart tracks run out from the town's streets to its quarry and its woods, so masons and woodcutters go to
// work along a track instead of across the open fields; as the quarry is worked out and the woods recede, new tracks
// are laid to where the work has moved
function workTracks(K) { return runG(workTracksG(K, true)); }
function* workTracksG(K, now) {
  if (!roadMask || K.abandoned) return 0;
  const [px, py] = plaza(K), tr = townR(K) * 1.1, done = K._trk || (K._trk = []);
  const far = (x, y) => Math.hypot(x - px, y - py) > tr;
  const targets = [];
  const RR = woodR(K) + 6;
  const rk = S.rocks.filter(o => landComp[idx(o.tx, o.ty)] === K.comp && far(o.tx, o.ty) && (o.tx - px) ** 2 + (o.ty - py) ** 2 < RR * RR)
    .sort((a, b) => (a.tx - px) ** 2 + (a.ty - py) ** 2 - ((b.tx - px) ** 2 + (b.ty - py) ** 2))[0];
  if (rk) targets.push([rk.tx, rk.ty, 'q']);
  const wr = woodR(K), t = nearTrees({ x: px * T, y: py * T }, 1, o => o.g >= 1 && landComp[idx(o.tx, o.ty)] === K.comp && far(o.tx, o.ty) && (o.tx - px) ** 2 + (o.ty - py) ** 2 < wr * wr);
  if (t) targets.push([t.tx, t.ty, 'w']);
  let laid = 0;
  for (const [tx, ty, kind] of targets) {
    if (done.some(([x, y, k]) => k === kind && Math.hypot(x - tx, y - ty) < 8)) continue;
    // from the work back to the nearest street of the town
    const p = yield* srv(now, tx, ty, boxed((x, y) => isRoad(idx(x, y)) && Math.hypot(x - px, y - py) < tr + 4, px - 40, py - 40, px + 40, py + 40), 9000);
    if (!p || !p.length || !roadMask) continue;
    layRoad(p.map(([x, y]) => idx(x, y)), false);   // the path starts beside the rock or tree, which is left standing
    done.push([tx, ty, kind]); if (done.length > 6) done.shift(); laid++;
  }
  K._trkDay = dayNum();
  return laid;
}

// ---------- tracks out to wherever the work is ----------
// a cart track from a place out in the country back to the nearest road: laid to a site as building begins, and to
// any place the townsfolk keep walking to across open ground
function trackTo(K, gx, gy) { return runG(trackToG(K, gx, gy, true)); }
function* trackToG(K, gx, gy, now) {
  if (!inB(gx, gy) || K.abandoned || !roadMask) return 0;
  if (nearAnyRoad(gx, gy, 3)) return 0;
  const p = yield* srv(now, gx, gy, boxed((x, y) => isRoad(idx(x, y)), gx - 60, gy - 60, gx + 60, gy + 60), 14000);
  if (!p || !p.length || p.length > 90 || !roadMask) return 0;
  layRoad([idx(gx, gy), ...p.map(([x, y]) => idx(x, y))], false);
  // only the patches of map the track runs through are painted afresh
  for (const [x, y] of [[gx, gy], ...p]) staleChunk(Math.floor(y * T / CS) * 4096 + Math.floor(x * T / CS));
  K.trackLen = (K.trackLen || 0) + p.length;
  return 1;
}
function nearAnyRoad(tx, ty, r) { for (let y = ty - r; y <= ty + r; y++) for (let x = tx - r; x <= tx + r; x++) if (inB(x, y) && isRoad(idx(x, y))) return true; return false; }
// a town keeps only so many miles of track: once it has them, its people walk out from the nearest one
function* townTracksG(K, most = 3) {
  const q = K._trq; if (!q || !q.length) return 0; let n = 0;
  if ((K.trackLen || 0) > 120 + K.pop * 4) { K._trq = null; return 0; }
  while (q.length && most-- > 0) { const [x, y] = q.shift(); n += yield* trackToG(K, x, y, false); }
  return n;
}
// tracks are beaten out through the day, a few at a time, as the want of them shows; the map is redrawn once
let trackT = 0, trackK = 0;
function tracksTick(dt) {
  if (!roadMask) return;
  trackT += dt; if (trackT < 2) return; trackT = 0;
  const L = S.kingdoms; if (!L.length) return;
  for (let k = 0; k < 4; k++) { const K = L[trackK++ % L.length]; if (K && !K.abandoned && K._trq && K._trq.length) roadJob(townTracksG(K, 1)); }
}

// ---------- bridges ----------
// where the townsfolk keep walking far round a river to reach somewhere just across it, the town throws a timber
// bridge over it, with a short lane each side; the timber comes out of the town's stock, so a poor or treeless town
// waits, and a town has only so many bridges in it
function* townBridgesG(K) {
  const q = K._brq || K._brqKeep; K._brq = null; K._brqKeep = null; if (!q || !q.length || K.abandoned) return 0;
  const most = 2 + Math.floor(K.pop / 40); if ((K.bridges || 0) >= most) return 0;
  q.sort((a, b) => (b[4] - Math.hypot(b[2] - b[0], b[3] - b[1])) - (a[4] - Math.hypot(a[2] - a[0], a[3] - a[1])));
  const [sx, sy, gx, gy, len] = q[0];
  const p = yield* surveyG(sx, sy, boxed((x, y) => Math.abs(x - gx) <= 1 && Math.abs(y - gy) <= 1, gx - 1, gy - 1, gx + 1, gy + 1), 12000);
  if (!p || p.length > len * .6 || !roadMask || K.abandoned) return 0;
  const tiles = [idx(sx, sy), ...p.map(([x, y]) => idx(x, y))];
  let a = -1, b = -1; for (let k = 0; k < tiles.length; k++) if (river[tiles[k]] && !isRoad(tiles[k])) { if (a < 0) a = k; b = k; }
  if (a < 0 || b - a > 10) return 0;   // no river in the way after all, or too broad a water for a timber bridge
  const timber = 4 * (b - a + 1); if (K.wood < timber + 8) { K._brqKeep = q; return 0; }
  K.wood -= timber;
  layRoad(tiles.slice(Math.max(0, a - 5), Math.min(tiles.length, b + 6)), false);
  K.bridges = (K.bridges || 0) + 1;
  log(`${K.name} throws a timber bridge over the river.`, false, K);
  return 1;
}

// ---------- building and keeping the network ----------
function buildRoads() {
  roadJobsReset();
  roadMask = new Uint16Array(S.W * S.H); roadTiles = []; roadLinks = new Set(); roadInns = []; roadsBuilt = true; linkTiles = new Map(); bandits = [];
  const live = S.kingdoms.filter(K => !K.abandoned), hr = HR();
  for (const K of live) waterService(K);
  // the highways as they were laid; in a new world (or one from before the roads were kept), laid afresh
  for (const key in hr.links) { const r = hr.links[key]; if (Array.isArray(r) && S.kingdoms[r[0]] && S.kingdoms[r[1]]) linkTowns(S.kingdoms[r[0]], S.kingdoms[r[1]], r[2]); }
  if (!hr.init) for (const K of live) townHighways(K);
  hr.init = true;
  for (const K of live) townStreets(K);
  for (const K of live) workTracks(K);
  crownRoadsRelay();
  assignRoadOwners();
  // the old trampled squares fade: footpaths are worn afresh by the traffic that uses them
  S.wear.fill(0);
  if (typeof clearChunks === 'function') clearChunks();
}
// a town founded since the network was laid gets its highways and streets; a few a day
// (the surveying is done as road works, a little each tick, through the day)
function roadsDaily() {
  if (!roadsBuilt) return buildRoads();
  packetsDaily(); repairRoadsDaily();
  if (roadsDailyBusy) return; roadsDailyBusy = true;
  roadJob((function* () { try { yield* roadsDailyG(); } finally { roadsDailyBusy = false; } })());
}
function* roadsDailyG() {
  let n = 0;
  for (const K of S.kingdoms.slice()) {
    if (K.abandoned || K.roadsDone || n >= 3) continue;
    waterService(K); townStreets(K); if (yield* crownRoadG(K, ...plaza(K), 'town', undefined, false)) K.roadsDone = true; else yield* townHighwaysG(K, false); yield* workTracksG(K, false); n++;
  }
  for (const K of S.kingdoms.slice()) if ((K._brq || K._brqKeep) && (yield* townBridgesG(K))) n++;
  if (yield* buildHighwayDailyG()) n++;
  // every few days a town looks again to where its stone and timber now come from
  let t = 0;
  for (const K of S.kingdoms.slice()) { if (t >= 6) break; if (K.abandoned || !K.roadsDone || dayNum() - (K._trkDay ?? -99) < 3) continue; t++; if (yield* workTracksG(K, false)) n++; }
  if (n && roadMask) { assignRoadOwners(); clearChunks(); }
}

// ---------- drawing ----------
// the colour of the road at world pixel (px, py) in tile ti, or null: a band along each join, rounded at the bends
function roadAt(px, py, ti) {
  if (!roadMask) return null;
  const tx = ti % S.W, ty = (ti / S.W) | 0;
  let best = 9, high = false;
  for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
    const nx = tx + ox, ny = ty + oy; if (nx < 0 || ny < 0 || nx >= S.W || ny >= S.H) continue;
    const m = roadMask[ny * S.W + nx]; if (!(m & ROAD)) continue;
    const cx = nx * T + 4, cy = ny * T + 4, hw = m & HIGH ? 2.2 : 1.6;
    for (let d = 0; d < 8; d++) {
      if (!(m & (1 << d))) continue;
      // the half of the join that belongs to this tile's neighbour (n): from its centre to the shared edge
      const ex = DX[d] * 4, ey = DY[d] * 4, qx = px + .5 - cx, qy = py + .5 - cy, L = ex * ex + ey * ey;
      const t = clamp((qx * ex + qy * ey) / L, 0, 1), dx = qx - ex * t, dy = qy - ey * t, dd = Math.sqrt(dx * dx + dy * dy) - hw;
      if (dd < best) { best = dd; high = !!(m & HIGH); }
    }
    if (!(m & 255)) { const qx = px + .5 - cx, qy = py + .5 - cy, dd = Math.sqrt(qx * qx + qy * qy) - hw; if (dd < best) best = dd; }
  }
  if (best > .7) return null;
  return { edge: best > 0, high };
}

// ---------- travelling by road ----------
// the way along the roads from one tile to another, following only the joins that are laid, or null: a small A*
// over the road tiles alone (a few thousand at most), kept in maps so it costs nothing where there are no roads
function roadPath(sx, sy, gx, gy, maxNodes = 20000) {
  if (!roadMask) return null;
  const W = S.W, s = sy * W + sx, g = gy * W + gx; if (!isRoad(s) || !isRoad(g)) return null;
  const G = new Map([[s, 0]]), prev = new Map([[s, -1]]), done = new Set(), h = i => { const dx = Math.abs(i % W - gx), dy = Math.abs(((i / W) | 0) - gy); return Math.max(dx, dy) + .41 * Math.min(dx, dy); };
  heap.n = 0; heapPush(s, h(s));
  while (heap.n > 0) {
    const c = heapPop(); if (done.has(c)) continue; done.add(c);
    if (c === g) { const p = []; let k = c; while (k !== -1) { p.push(k); k = prev.get(k); } return p.reverse(); }
    if (done.size > maxNodes) return null;
    const m = roadMask[c], cx = c % W, cy = (c / W) | 0, gc = G.get(c);
    for (let d = 0; d < 8; d++) {
      if (!(m & (1 << d))) continue;
      const n = (cy + DY[d]) * W + cx + DX[d], ng = gc + (d >= 4 ? 1.41 : 1);
      if (done.has(n) || (G.has(n) && G.get(n) <= ng) || wallStop(n)) continue;   // a highway runs to the gate, never through a shut one
      G.set(n, ng); prev.set(n, c); heapPush(n, ng + h(n));
    }
  }
  return null;
}
// a long walk goes by the roads where they serve: to the nearest road, along it, and off it again near the goal,
// unless that is far out of the way (half as long again as going straight)
function nearRoad(tx, ty, r = 10) {
  let best = -1, bd = 1e9;
  for (let y = Math.max(0, ty - r); y <= Math.min(S.H - 1, ty + r); y++) for (let x = Math.max(0, tx - r); x <= Math.min(S.W - 1, tx + r); x++) {
    const i = y * S.W + x; if (!(roadMask[i] & HIGH)) continue; const d = Math.hypot(x - tx, y - ty); if (d < bd) { bd = d; best = i; } }
  return best;
}
function byRoad(sx, sy, p, goal, slack = 1.5) {
  if (!roadMask) return null;
  const [ex, ey] = p[p.length - 1], a = nearRoad(sx, sy), b = nearRoad(ex, ey); if (a < 0 || b < 0 || a === b) return null;
  const ax = a % S.W, ay = (a / S.W) | 0, bx = b % S.W, by = (b / S.W) | 0;
  const rp = roadPath(ax, ay, bx, by); if (!rp || rp.length < 5) return null;
  const l1 = ax === sx && ay === sy ? [] : findPath(sx, sy, atTile(ax, ay), 3000), l3 = goal(bx, by) ? [] : findPath(bx, by, goal, 3000);
  if (!l1 || !l3) return null;
  const all = l1.concat(rp.slice(1).map(i => [i % S.W, (i / S.W) | 0]), l3);
  return all.length <= p.length * slack ? all : null;
}
// a journey between two towns by the highway: walk to the home square, take the road to the other town's square,
// then go on to the errand there; with no road between them, the traveller goes cross-country as before
function roadTrip(v, A, B, goal, onArrive, doing) {
  const [ax, ay] = plaza(A), [bx, by] = plaza(B), rp = A !== B ? roadPath(ax, ay, bx, by) : null;
  const dd = Math.hypot(A.fire.tx - B.fire.tx, A.fire.ty - B.fire.ty);
  // with no highway, or only a long way round by land, the traveller takes ship from the town's harbour
  if (A !== B && (!rp || rp.length < 8 || rp.length > dd * 2.2) && seaPassage(v, A, B, goal, onArrive, doing)) return true;
  if (!rp || rp.length < 8) return A === B || dd < TRIP_MIN ? goTo(v, goal, onArrive, doing) : false;   // no road and no ship, no journey
  return goTo(v, atTile(ax, ay), () => {
    v.path = rp.map(i => [(i % S.W) * T + 4 + R(-1, 1), ((i / S.W) | 0) * T + 4 + R(-.5, 1.5)]);
    v.trip = rp.length; v.state = 'walk'; v.doing = doing;
    v.onArrive = () => { if (!goTo(v, goal, onArrive, doing)) idle(v, 1); };
  }, doing) || goTo(v, goal, onArrive, doing);
}

// ---------- passage by sea ----------
// Most journeys of any length went by water: along the coast, across a strait, down a river to the sea. A traveller
// walks down to the harbour and takes passage on one of the town's merchantmen or boats that lies at its berth; the
// ship carries him to the other town's quay and sails home again.
function landBeside(b) {
  for (let r = 1; r <= 3; r++) for (let dy = -r; dy <= b.h - 1 + r; dy++) for (let dx = -r; dx <= b.w - 1 + r; dx++) {
    const x = b.tx + dx, y = b.ty + dy; if (inB(x, y) && isLand(x, y) && !blocked(x, y)) return [x, y];
  }
  return null;
}
// the fare for a passage: a little for boarding, and more by the length of the voyage
const paxFare = route => Math.round((1 + route.length / 90) * 10) / 10;
function seaPassage(v, A, B, goal, onArrive, doing) {
  const da = dockOf(A), db = dockOf(B); if (!da || !db || !v.role || blockaded(A) || outlaw(A, B)) return false;
  const [, , bx, by] = dockBerths(db)[0], [, , ax, ay] = dockBerths(da)[0];
  if (!seaRoute(ax, ay, bx, by)) return false;
  let tries = 0, counted = false;
  const board = () => {
    if (!counted) { counted = true; A._paxDay = (A._paxDay || 0) + 1; }   // demand: every traveller who comes down to the quay
    const free = s => s.home === da && s.task === 'moored' && s.sinking === undefined && !s.battle && !s.seaBattle && s.berth;
    // a merchantman at her berth, else a fishing boat willing to take a passenger
    const ship = S.ships.find(s => free(s) && s.type === 'merchant') || S.ships.find(s => free(s) && s.type === 'fisher');
    const route = ship && seaRoute(ship.berth[2], ship.berth[3], bx, by);
    if (!ship || !route) {
      if (++tries > 4) { A._paxLost = (A._paxLost || 0) + 1; idle(v, 1); v.quay = null; return; }
      v.quay = { B: B.id, da, go: () => { if (!goTo(v, goal, onArrive, doing)) idle(v, 1); } }; v.doing = `waiting on the quay for a ship to ${B.name}`; work(v, 'rest', R(3, 6), board); return;
    }
    // everyone on the quay bound the same way goes aboard with him, as many as the vessel holds
    const cap = ship.type === 'merchant' ? 8 : 2;
    ship.pax = [];
    function sail(u, go) {
      const fare = paxFare(route), payer = kOf(u), owner = S.kingdoms[ship.k];
      if (payer && owner && payer !== owner) { const f = Math.min(fare, Math.max(0, payer.gold)); payer.gold -= f; owner.gold += f; }
      if (owner) owner._fares = (owner._fares || 0) + fare;
      u.hidden = true; u.state = 'aboard'; u.path = []; u.quay = null; u.doing = `aboard the ${ship.name}, bound for ${B.name}`; u.passage = ship.id;
      event(u, `took passage on the ${ship.name} from ${A.name} to ${B.name}`);
      ship.pax.push([u, go]);
    }
    sail(v, () => { if (!goTo(v, goal, onArrive, doing)) idle(v, 1); });
    for (const u of S.villagers) {
      if (ship.pax.length >= cap) break;
      if (u !== v && u.quay && u.quay.B === B.id && u.quay.da === da && u.state === 'work') { const go = u.quay.go; sail(u, go); }
    }
    ship.voy = { to: B.name, from: A.name, mail: ship.type === 'merchant' ? RI(10, 80) : 0, freight: ship.type === 'merchant' ? packetFreight(A) : null };
    shipTrip(ship, route, 'passage', () => {
      const land = landBeside(db) || gatePos(B).map(c => Math.floor(c / T));
      for (const [u, go] of ship.pax) {
        if (u.passage !== ship.id) continue;
        u.hidden = false; u.passage = null; u.x = land[0] * T + 4 + R(-3, 3); u.y = land[1] * T + 4 + R(-2, 2); u._gx = undefined; idle(u, .5);
        if (go) go(); else idle(u, 1);
      }
      ship.pax = null;
      ship.task = 'moored'; ship.voy = { at: B.name, next: ship.type === 'merchant' ? { from: B.name, mail: RI(10, 60) } : {} }; ship.wait = R(4, 12); setTimeoutSim(ship, R(3, 8), () => goHome(ship));
    });
  };
  return goTo(v, adjRect(da.tx, da.ty, da.w, da.h), board, `going down to the harbour to take ship for ${B.name}`);
}

// ---------- the coastal service: supply and demand ----------
// merchantmen carry passengers and the post between ports as well as cargo. Each port counts the travellers who
// came down to its quay these last days; a ship makes some three sailings a day, and the shipyard lays a keel when
// the quays are crowded. Ships beyond what the crown's trade alone would keep cost their crews' wages; when the
// passengers fall away and the fares no longer pay them, one is laid up and sold
const PACKET_WAGE = .2;
// the ports a town's merchantmen carry passengers and the post to: friendly harbours within a few days' sail that no short road joins to it
function packetPorts(K) {
  if (K._pkD === dayNum() && K._pkP) return K._pkP;
  // each port looks over its neighbours a few milliseconds at a time (a voyage not yet charted is a long search):
  // until the day's survey is done, yesterday's list stands
  const da = dockOf(K); if (!K._pkW || K._pkW.d !== dayNum()) K._pkW = { d: dayNum(), j: 0, out: [] };
  const Wk = K._pkW, out = Wk.out, t0 = performance.now();
  if (da) for (; Wk.j < S.kingdoms.length; Wk.j++) {
    if (performance.now() - t0 > 4) return K._pkP || [];
    const O = S.kingdoms[Wk.j];
    if (O === K || O.abandoned || atWar(O.id, K.id) || outlaw(O, K)) continue;
    const dd = Math.hypot(O.fire.tx - K.fire.tx, O.fire.ty - K.fire.ty); if (dd > 260) continue;
    const db = dockOf(O); if (!db || !bySea(K, O, true)) continue;   // a voyage not far longer than the way overland
    if (O.comp === K.comp) { const [ax, ay] = plaza(K), [bx, by] = plaza(O), rp = roadPath(ax, ay, bx, by); if (rp && rp.length < dd * 2.2) continue; }
    out.push(O);
  }
  K._pkD = dayNum(); K._pkP = out; K._pkW = null; return out;
}
// a port with harbours to serve keeps one ship for the post and whoever wants passage; more as the passengers grow
function packetWant(K) { const base = K.pop >= 30 && packetPorts(K).length ? 1 : 0; return Math.min(built(K, 'dock').length * 2, Math.max(base, Math.ceil((K.paxD || 0) / 3 - .3))); }
function packetsDaily() {
  for (const K of S.kingdoms) {
    if (K.abandoned) continue;
    K.paxD = (K.paxD || 0) * .6 + ((K._paxDay || 0) + (K._paxLost || 0)) * .4; K._paxDay = 0; K._paxLost = 0;
    K.faresD = (K.faresD || 0) * .6 + (K._fares || 0) * .4; K._fares = 0;
    const own = S.ships.filter(s => s.k === K.id && s.type === 'merchant' && s.sinking === undefined && s.home);
    const base = has(K, 'nav') ? built(K, 'dock').length : 0, extra = own.length - base;
    if (extra <= 0) continue;
    K.gold -= extra * PACKET_WAGE * (typeof WAGE === 'number' ? WAGE / .25 : 1);
    // more ships than trade and passengers want: one idle at her berth is laid up and sold for her timber
    if (own.length > Math.max(base, 1, packetWant(K)) && K.faresD < extra * PACKET_WAGE * 2) {
      const idle = own.find(s => s.task === 'moored' && !s.pax); if (idle) { idle.remove = true; K.wood += SHIP.merchant.wood * .4; log(`${K.name} lays up the merchantman ${idle.name}: there is too little passage trade to keep her crew.`, false, K); }
    }
  }
}

// ---------- wayside inns ----------
// along every highway, about a short day's slow travel apart, stands an inn (a caravanserai in the lands of Islam)
// where carriers and merchants put up for the night; they are laid out with the roads and drawn beside them
const INN_EVERY = 22;
const INN_NAMES = ['the Red Lion', 'the White Hart', 'the Crown', 'the Bell', 'the Swan', 'the Golden Fleece', 'the Plough', 'the Star', 'the Black Bull', 'the Rose', 'the Three Kings', 'the Angel', 'the Pilgrim', 'the Green Man', 'the Cross Keys', 'the Ship'];
let roadInns = [];
function innSpot(tx, ty) {   // a free 3x2 plot (the inn and its stable yard) beside the road at (tx, ty)
  for (const [ox, oy] of [[1, -2], [-3, -2], [1, 1], [-3, 1], [2, -1], [-4, -1]]) {
    const x = tx + ox, y = ty + oy; let ok = true;
    for (let j = -1; j <= 2 && ok; j++) for (let i = -1; i <= 3 && ok; i++) { if (!inB(x + i, y + j)) { ok = false; break; } const k = idx(x + i, y + j), t = tile[k];
      if ((i >= 0 && i < 3 && j >= 0 && j < 2) && (t < 2 || t === 5 || river[k] || occ[k] >= 2 || isRoad(k))) ok = false;
      if (occ[k] >= 3) ok = false; }
    if (ok && !roadInns.some(n => Math.abs(n.tx - x) < 8 && Math.abs(n.ty - y) < 8)) return [x, y];
  }
  return null;
}
function innsAlong(p, A, B) {
  for (let k = INN_EVERY; k < p.length - 12; k += INN_EVERY) {
    const [tx, ty] = p[k], s = innSpot(tx, ty); if (!s) { k -= INN_EVERY - 3; continue; }   // try a little further on
    const near = Math.hypot(tx - A.fire.tx, ty - A.fire.ty) < Math.hypot(tx - B.fire.tx, ty - B.fire.ty) ? A : B, C = CV(near);
    const sarai = /muslim|ottoman|mamluk|moroccan|tunis|algier/i.test(near.civ + ' ' + (C.faith || ''));
    for (let j = 0; j < 3; j++) for (let i = -1; i < 3; i++) if (inB(s[0] + i, s[1] + j) && occ[idx(s[0] + i, s[1] + j)] === 1) clearTile(s[0] + i, s[1] + j);
    roadInns.push({ tx: s[0], ty: s[1], w: 3, h: 2, road: [tx, ty], sarai, roof: C.roofs[0], wall: C.european ? [226, 214, 186] : C.walls[0],
      name: sarai ? `the caravanserai of ${near.name}` : INN_NAMES[(s[0] * 7 + s[1] * 13) % INN_NAMES.length], guests: 0 });
  }
}
const innOn = (x, y) => roadInns.some(n => x >= n.tx - 1 && x <= n.tx + 3 && y >= n.ty - 1 && y <= n.ty + 2);
function innNear(px, py, r) { let best = null, bd = r; for (const n of roadInns) { if (n.closed) continue; const d = Math.hypot((n.tx + 1) * T - px, (n.ty + 2) * T - py) / T; if (d < bd) { bd = d; best = n; } } return best; }
function drawInn(n, time) {
  const x0 = n.tx * T, y0 = n.ty * T;

  // the stable yard beside it: a lean-to on posts, a horse, a cart waiting in the yard, a fence
  const sx = x0 + 16;
  fill(sx + 1, y0 + 16, 8, 1, 'rgba(20,30,30,.22)');
  fill(sx, y0 + 7, 8, 2, n.sarai ? '#b8a47c' : '#8a5a3a'); fill(sx, y0 + 9, 8, 1, 'rgba(0,0,0,.25)');
  fill(sx + 1, y0 + 9, 1, 7, '#5a3e2c'); fill(sx + 6, y0 + 9, 1, 7, '#5a3e2c'); fill(sx + 2, y0 + 10, 4, 6, '#3a2c22');
  fill(sx + 2, y0 + 12, 4, 2, '#7a5236'); fill(sx + 5, y0 + 11, 1, 2, '#7a5236'); fill(sx + 2, y0 + 14, 1, 2, '#5a3a26'); fill(sx + 4, y0 + 14, 1, 2, '#5a3a26');
  fill(sx - 2, y0 + 17, 5, 2, '#9a6a40'); fill(sx - 2, y0 + 19, 1, 1, '#3a2a1c'); fill(sx + 2, y0 + 19, 1, 1, '#3a2a1c'); fill(sx - 1, y0 + 16, 3, 1, '#d8c890');
  for (let k = 0; k < 8; k += 3) fill(sx + k, y0 + 17, 1, 3, '#7a5a3a'); fill(sx + 3, y0 + 18, 5, 1, '#7a5a3a');
  drawInnHouse(n, x0, y0);
  // the flag of the crown that holds the inn, and the road by it, on a staff above the roof where it shows over the
  // trees: hauled down and run up anew when soldiers take the house
  if (n.civ && CIV[n.civ]) flagPole(x0 + 9, y0 - 9, 12, time || 0, { civ: n.civ, banner: CIV[n.civ].banner }, 5);   // (a plain flag in the crown's colours needs its banner)
}
function drawInnHouse(n, x0, y0) {
  const lit = n.guests > 0 || (dark > .12 && (hour() > 17 || hour() < 6)), wall = n.wall, roof = n.roof;
  shadowFor(x0, y0, 16, 16);
  if (n.sarai) {
    stoneWall(x0, y0 + 5, 16, 11, [206, 190, 156], n.tx);
    fill(x0, y0 + 4, 16, 1, '#b8a47c'); for (let k = 0; k < 16; k += 3) fill(x0 + k, y0 + 3, 2, 1, '#cbb88e');
    fill(x0 + 6, y0 + 9, 4, 7, '#4a3424'); fill(x0 + 6, y0 + 8, 4, 1, '#cbb88e'); fill(x0 + 7, y0 + 7, 2, 1, '#cbb88e');
    win(x0 + 2, y0 + 8, 2, 2, lit); win(x0 + 12, y0 + 8, 2, 2, lit);
  } else {
    plaster(x0 + 1, y0 + 7, 14, 9, wall);
    const bm = '#5a3e2c'; fill(x0 + 1, y0 + 7, 1, 9, bm); fill(x0 + 14, y0 + 7, 1, 9, bm); fill(x0 + 1, y0 + 11, 14, 1, bm);
    fill(x0 + 6, y0 + 11, 4, 5, '#5a3a26'); fill(x0 + 8, y0 + 13, 1, 1, '#d0a050');
    win(x0 + 2, y0 + 8, 3, 2, lit); win(x0 + 11, y0 + 8, 3, 2, lit); win(x0 + 11, y0 + 12, 2, 2, lit);
    roofRows(x0, y0, ROOF16, roof, 'tile', n.tx * 31 + n.ty);
    fill(x0 + 3, y0 + 3, 2, 3, '#8c5a44');   // a second chimney: the kitchen and the common-room fire
    // the sign on its bracket, and a lantern by the door at night
    fill(x0 - 3, y0 + 8, 4, 1, '#3a2a1c'); fill(x0 - 3, y0 + 9, 1, 1, '#3a2a1c'); fill(x0 - 4, y0 + 10, 4, 4, '#e0c060'); fill(x0 - 3, y0 + 11, 2, 2, '#a8402c');
    fill(x0 + 12, y0 - 2, 2, 4, '#8c5a44');
  }
  if (lit) { fill(x0 + 5, y0 + 11, 1, 1, '#ffd27a'); lights.push([x0 + 5, y0 + 12, 14, .55]); }
}
