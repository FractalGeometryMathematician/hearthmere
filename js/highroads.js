// ---------- whose road it is: keepers, inns, the wild roads and the men who rob on them ----------
// Every road is some crown's. A highway is kept by the crowns of the towns it joins (each the half nearer its own
// town), a crown road by the crown that built it; within a crown's own country the road is that crown's, and a
// stretch around an inn answers to the flag over the inn. When the world was laid out no road was made across land
// that no crown held. A crown that falls leaves its roads behind it, unkept: their inns shut, the ruts grow over, and
// travellers on them are fair game for robbers until a neighbouring crown pays to repair them and takes them as its own.
// Armies at war haul down the enemy's flag over the inns they pass, and the road with it; at the peace the victor
// keeps the inns it took. Soldiers ride out along their crown's roads on patrol, and robbers keep away from them.
let roadOwn = null;              // per tile: index in CIV_ORDER of the crown that keeps the road there, or -1: wild
let linkTiles = new Map();       // a highway's or crown road's key -> its tiles
let wildSig = 0;
const HR = () => S.flags.hr || (S.flags.hr = { links: {}, inns: {}, kept: {} });
const innKey = n => n.tx + ',' + n.ty;
const roadCiv = i => roadOwn && roadOwn[i] >= 0 ? CIV_ORDER[roadOwn[i]] : null;
const wildRoad = i => !!roadOwn && roadOwn[i] < 0 && isRoad(i);

// the crowns that keep a highway's tiles: the crown that repaired it, else each town's crown its own half
function linkKeepers(key) {
  const hr = HR(), kept = hr.kept[key]; if (kept && crownAlive(kept)) return { all: kept };
  if (key.startsWith('cr:')) { const K = S.kingdoms[+key.split(':')[1]]; return { all: K && crownAlive(K.civ) ? K.civ : null }; }
  const rec = hr.links[key]; if (!Array.isArray(rec)) return { all: null };
  const A = S.kingdoms[rec[0]], B = S.kingdoms[rec[1]]; if (!A || !B) return { all: null };
  const a = crownAlive(A.civ) ? A.civ : null, b = crownAlive(B.civ) ? B.civ : null;
  if (rec[2] && crownAlive(rec[2])) return { all: rec[2] };   // a crown that built the highway across open country
  return { A, B, a, b };
}
// at the founding of the world, a highway that would cross more than a few miles of land no crown holds is not made
function roadHeld(p) {
  if (!owner) return true; let open = 0;
  for (const [x, y] of p) { const o = owner[idx(x, y)]; if (o < 0 || !S.kingdoms[o] || S.kingdoms[o].abandoned) open++; }
  return open <= 4;
}

// the town nearest each street and track tile (within 60), kept until a town is founded: towns never move
let roadNear = null, roadNearN = -1, linkMark = null, linkStamp = 0;
function assignRoadOwners() {
  if (!roadMask || !owner) return;
  const N = S.W * S.H, ci = c => CIV_ORDER.indexOf(c), rt = roadTiles;
  if (!roadOwn || roadOwn.length !== N) roadOwn = new Int16Array(N);
  roadOwn.fill(-1);
  if (!linkMark || linkMark.length !== N) { linkMark = new Uint32Array(N); linkStamp = 0; }
  const ls = ++linkStamp; for (const tiles of linkTiles.values()) for (const t of tiles) linkMark[t] = ls;
  if (!roadNear || roadNear.length !== N || roadNearN !== S.kingdoms.length) { roadNear = new Int16Array(N).fill(-2); roadNearN = S.kingdoms.length; }
  // streets and cart tracks belong to the town that wore them, so long as its crown lives
  for (let j = 0; j < rt.length; j++) {
    const i = rt[j]; if (linkMark[i] === ls) continue;
    let b = roadNear[i];
    if (b === -2) {
      const x = i % S.W, y = (i / S.W) | 0; let bd = 60; b = -1;
      for (const K of S.kingdoms) { const dx = Math.abs(K.fire.tx - x); if (dx >= bd) continue; const d = Math.hypot(dx, K.fire.ty - y); if (d < bd) { bd = d; b = K.id; } }
      roadNear[i] = b;
    }
    if (b >= 0 && crownAlive(S.kingdoms[b].civ)) roadOwn[i] = ci(S.kingdoms[b].civ);
  }
  // the crowns that built and keep each highway and crown road
  for (const [key, tiles] of linkTiles) {
    const kp = linkKeepers(key);
    if (kp.all) { const c = ci(kp.all); for (const t of tiles) roadOwn[t] = c; continue; }
    if (!kp.A) continue;
    for (const t of tiles) { const x = t % S.W, y = (t / S.W) | 0, nearA = Math.hypot(x - kp.A.fire.tx, y - kp.A.fire.ty) <= Math.hypot(x - kp.B.fire.tx, y - kp.B.fire.ty), c = nearA ? kp.a : kp.b; if (c) roadOwn[t] = ci(c); }
  }
  // within a living crown's own country the road is that crown's (a town taken, by storm or by treaty, takes its roads)
  for (let j = 0; j < rt.length; j++) {
    const i = rt[j], o = owner[i]; if (o < 0) continue; const O = S.kingdoms[o];
    if (O && crownAlive(O.civ)) roadOwn[i] = ci(O.civ);
  }
  // the inns: a flag run up by a conqueror stands; otherwise the inn flies the flag of whoever keeps its road. An inn
  // on a road no crown keeps any longer is shut and falls to ruin
  const hr = HR();
  for (const n of roadInns) {
    const k = innKey(n), s = hr.inns[k];
    if (s && !crownAlive(s.c)) delete hr.inns[k];
    const at = idx(n.road[0], n.road[1]);
    n.civ = hr.inns[k] ? hr.inns[k].c : roadCiv(at);
    n.closed = !n.civ;
    if (n.civ) { const C = CIV[n.civ]; if (C) { n.roof = C.roofs[0]; n.wall = C.european ? [226, 214, 186] : C.walls[0]; } }
  }
  // the stretch of road on either side of an inn (a dozen tiles along the road) answers to its flag
  for (const n of roadInns) {
    if (n.closed || !hr.inns[innKey(n)]) continue;
    const c = ci(n.civ), start = idx(n.road[0], n.road[1]), seen = new Set([start]); let front = [start];
    for (let step = 0; step < 12 && front.length; step++) {
      const nx = [];
      for (const t of front) {
        roadOwn[t] = c; const m = roadMask[t], x = t % S.W, y = (t / S.W) | 0;
        for (let d = 0; d < 8; d++) if (m & (1 << d)) { const j = idx(x + DX[d], y + DY[d]); if (!seen.has(j) && !inTownAt(x + DX[d], y + DY[d])) { seen.add(j); nx.push(j); } }
      }
      front = nx;
    }
  }
  // repaint the map only when the wild roads have changed
  let sig = 0; for (let j = 0; j < rt.length; j++) if (roadOwn[rt[j]] < 0) sig = (sig * 31 + rt[j]) | 0;
  if (sig !== wildSig) { wildSig = sig; if (typeof clearChunks === 'function') clearChunks(); }
}

// ---------- the wild roads repaired ----------
// a crown with a town near a road nobody keeps pays for the labour and the timber, and the road and its inns are its
function repairRoadsDaily() {
  if (!roadOwn || Math.random() > .35) return;
  const hr = HR();
  for (const [key, tiles] of linkTiles) {
    let wild = 0; for (const t of tiles) if (roadOwn[t] < 0 && !inTownAt(t % S.W, (t / S.W) | 0)) wild++;
    if (wild < 6) continue;
    const mid = tiles[tiles.length >> 1], mx = mid % S.W, my = (mid / S.W) | 0;
    const P = S.kingdoms.filter(K => !K.abandoned && K.comp === landComp[mid] && K.pop >= 25 && Math.hypot(K.fire.tx - mx, K.fire.ty - my) < 90)
      .sort((a, b) => Math.hypot(a.fire.tx - mx, a.fire.ty - my) - Math.hypot(b.fire.tx - mx, b.fire.ty - my))[0];
    if (!P) continue;
    const wood = Math.round(wild * .4), gold = Math.round(wild * .25);
    if (P.wood < wood + 30 || P.gold < gold + 10) continue;
    P.wood -= wood; P.gold -= gold; hr.kept[key] = P.civ;
    log(`The ${CV(P).adj} crown repairs ${wild > 40 ? 'many miles of ' : ''}the old road ${dirWord(mx - P.fire.tx, my - P.fire.ty)} of ${P.name}, left to the weeds and the robbers. Its ruts are filled and its inns open again under the ${CV(P).adj} flag.`, false, P);
    assignRoadOwners();
    return;   // one road a day across the world
  }
}

// ---------- the flags over the inns, in war and at the peace ----------
let innFlagT = 0;
function innFlagsTick(dt) {
  if ((innFlagT -= dt) > 0) return; innFlagT = 2;
  if (!roadInns.length) return;
  const hr = HR(); let changed = false;
  const forces = [];
  for (const A of liveArmies()) if (!A.battle && A.men.length >= 4) forces.push([A.civ, A.x, A.y, A]);
  for (const rd of S.raids) { if (rd.att < 0 || rd.phase === 'sail') continue; const A = S.kingdoms[rd.att], r = rd.raiders && rd.raiders.find(r => !r.routed && r.hp > 0 && r.state !== 'aboard'); if (A && r) forces.push([A.civ, r.x, r.y, null]); }
  for (const [civ, x, y, army] of forces) for (const n of roadInns) {
    if (n.civ === civ || civ === 'pirate' || !CIV[civ]) continue;
    if (Math.hypot((n.tx + 1) * T - x, (n.ty + 1) * T - y) > 5 * T) continue;
    const town = S.kingdoms.filter(K => !K.abandoned).sort((a, b) => Math.hypot(a.fire.tx - n.tx, a.fire.ty - n.ty) - Math.hypot(b.fire.tx - n.tx, b.fire.ty - n.ty))[0];
    if (!n.civ) {
      // an inn no crown holds (shut, on a road nobody keeps) is anyone's for the taking, in peace as in war: the army
      // runs up its flag, the house is opened again, and the road by it answers to that crown from now on
      hr.inns[innKey(n)] = { c: civ }; changed = true;
      log(`${army ? capFirst(army.name || `the ${CIV[civ].adj} army`) : `${capFirst(CIV[civ].adj)} soldiers`} come upon ${n.name}${town ? ` on the road near ${town.name}` : ''}, standing empty on a road no crown keeps, and run up the ${CIV[civ].adj} flag over it. The inn opens again, and the road there answers to the ${CIV[civ].adj} crown.`, false, town || null);
      continue;
    }
    if (n.closed) continue;
    const w = warOf(civ, n.civ); if (!w) continue;
    const from = n.civ; hr.inns[innKey(n)] = { c: civ, war: w.id, from }; changed = true;
    log(`${army ? capFirst(army.name || `the ${CIV[civ].adj} army`) : `${capFirst(CIV[civ].adj)} soldiers`} haul down the ${CIV[from].adj} flag over ${n.name}${town ? ` on the road near ${town.name}` : ''} and run up their own. The road there answers to the ${CIV[civ].adj} crown now.`, true, town || null);
  }
  if (changed) assignRoadOwners();
}
// at the peace: the victor keeps the inns it took; the loser's seizures, and all of them in a white peace, go back
function innsAtPeace(w, win) {
  const hr = HR(); let kept = 0;
  for (const k in hr.inns) { const s = hr.inns[k]; if (s.war !== w.id) continue; if (win && s.c === win) { delete s.war; kept++; } else delete hr.inns[k]; }
  if (kept) log(`By the treaty, ${plural(kept, 'roadside inn')} and the roads by them stay with the ${CIV[win].adj} crown.`, false);
  assignRoadOwners();
}

// ---------- robbers on the road ----------
// A traveller between towns may be set on by robbers: seldom on a road its crown keeps, seldomer still near an inn or
// a patrol, and all too often on a road that no one keeps. Robbers take what a carrier has, and kill some who resist.
let banditT = 0;
function banditTick(dt) {
  if ((banditT -= dt) > 0) return; const step = 2 - banditT; banditT = 2;
  if (!roadOwn) return;
  const patrols = S.villagers.filter(v => v.patrol && S.t - v.patrol < .8 && !v.hidden);
  for (const v of S.villagers.slice()) {
    if (v.state !== 'walk' || !v.trip || v.hidden || v.patrol) continue;
    const tx = Math.floor(v.x / T), ty = Math.floor(v.y / T); if (!inB(tx, ty)) continue;
    const i = idx(tx, ty); if (!isRoad(i) || inTownAt(tx, ty)) continue;
    const K = S.kingdoms[v.k]; if (!K) continue;
    if (S.kingdoms.some(O => !O.abandoned && Math.abs(O.fire.tx - tx) < 30 && Math.hypot(O.fire.tx - tx, O.fire.ty - ty) < townR(O) + 8)) continue;   // too near a town
    const wild = roadOwn[i] < 0;
    let perDay = wild ? 1.4 : .05;
    const rc = roadCiv(i); if (rc && S.wars.some(w => w.a === rc || w.b === rc)) perDay *= 2.5;   // the soldiers are away at the war
    const inn = innNear(v.x, v.y, 5); if (inn) perDay *= .3;
    const guard = patrols.find(p => Math.hypot(p.x - v.x, p.y - v.y) < 30 * T);
    if (guard) perDay *= .2;
    if (Math.random() > perDay * step / DAY_SEC) continue;
    robbed(v, K, wild, guard, tx, ty);
  }
}
function robbed(v, K, wild, guard, tx, ty) {
  if (bandits.some(b => b.prey === v)) return;
  const where = S.kingdoms.filter(O => !O.abandoned).sort((a, b) => Math.hypot(a.fire.tx - tx, a.fire.ty - ty) - Math.hypot(b.fire.tx - tx, b.fire.ty - ty))[0];
  const place = where ? `on the road ${dirWord(tx - where.fire.tx, ty - where.fire.ty)} of ${where.name}` : 'on the road';
  // the robbers: a band already lurking by this road comes running, else they break from the cover beside it
  let band = bandits.filter(b => b.state === 'lurk' && Math.hypot(b.x - v.x, b.y - v.y) < 25 * T);
  if (!band.length) {
    const n = RI(2, 5), a0 = R(0, 6.283);
    for (let k = 0; k < n; k++) { const a = a0 + R(-.5, .5), d = R(4, 7) * T, bx = v.x + Math.cos(a) * d, by = v.y + Math.sin(a) * d; if (isLand(Math.floor(bx / T), Math.floor(by / T))) band.push(newBandit(bx, by)); }
    if (!band.length) band.push(newBandit(v.x + 3 * T, v.y));
  }
  const job = { v, K, wild, guard, place, where, n: band.length, done: false };
  for (const b of band) { b.state = 'rush'; b.prey = v; b.job = job; b.t = 0; }
  // the traveller stops dead, seeing them come
  interrupt(v); idle(v, 12); v.doing = 'set on by robbers';
}
// the robbers reach the traveller: what happens is decided now
function robbery(job) {
  if (job.done) return; job.done = true;
  const { v, K, wild, guard, place, where, n } = job, band = bandits.filter(b => b.job === job);
  const flee = (dead) => { let k = 0; for (const b of band) { if (k++ < dead) { b.state = 'dead'; b.lying = true; b.t = 0; } else { b.state = 'flee'; b.t = 0; const a = Math.atan2(b.y - v.y, b.x - v.x) + R(-.6, .6); b.gx = b.x + Math.cos(a) * 30 * T; b.gy = b.y + Math.sin(a) * 30 * T; } } };
  HR().robberies = (HR().robberies || 0) + 1;
  if (!S.villagers.includes(v) || v.hidden) return flee(0);
  // a patrol close by rides to the noise and the robbers run, or hang
  if (guard && S.villagers.includes(guard) && Math.hypot(guard.x - v.x, guard.y - v.y) < 12 * T) {
    event(v, `was set on by robbers ${place}, and saved by a patrol`); event(guard, `drove off robbers ${place}`);
    log(`${n} robbers fall on a traveller ${place}, but ${aAn(CV(kOf(guard)).adj)} ${CV(kOf(guard)).adj} patrol rides up and drives them into the woods${n > 2 ? ', cutting one down' : ''}.`, false, where);
    idle(v, 2); return flee(n > 2 ? 1 : 0);
  }
  // a soldier set on by robbers fights it out there and then (banditClash below)
  if (fightsFor(v)) { for (const b of band) { b.state = 'brawl'; b.foe = v; b.t = 0; } v.bFoe = band[0]; event(v, `was set on by ${n} robbers ${place}`); return; }
  const had = v.carry === 'coin' ? Math.round(v.amt || 0) : 0, goods = v.carry && v.carry !== 'coin' ? v.carry : null;
  v.carry = null; v.amt = 0; if (v.trader) v.trader = 0;
  const what = had ? `${had} gold` : goods ? `the ${goods}` : 'the little they carried';
  if (Math.random() < (wild ? .45 : .3)) {
    K.graves = (K.graves || 0) + 1;
    event(v, `was robbed and murdered by ${n} robbers ${place}`);
    log(`Robbers murder ${fullName(v)} of ${K.name} ${place} and make off with ${what}.${wild ? ' No crown keeps that road now.' : ''}`, wild, where);
    fallAt(v); removeVillager(v); countPop();
  } else {
    event(v, `was robbed of ${what} by ${n} robbers ${place}`); idle(v, 3);
    if (Math.random() < .35) log(`${fullName(v)} of ${K.name} is robbed of ${what} by ${n} robbers ${place}.`, false, where);
  }
  for (const b of band) { b.state = 'loot'; b.t = 0; }
}

// ---------- the robbers to be seen: ragged men in hoods and old cloaks, with cudgels and knives ----------
let bandits = [];
const BANDIT_CLOTH = [[92, 78, 60], [70, 66, 58], [86, 70, 52], [60, 64, 54], [104, 88, 70], [76, 58, 48]];
const BANDIT_SKIN = [[230, 190, 160], [206, 160, 120], [176, 128, 92], [140, 98, 70]];
function newBandit(x, y) {
  const b = { x, y, face: 1, step: 0, anim: 0, state: 'lurk', t: 0, hp: R(7, 10), k: -1, skin: pick(BANDIT_SKIN), body: pick(BANDIT_CLOTH), hood: mul(pick(BANDIT_CLOTH), .7),
    legs: [62, 54, 46], beard: Math.random() < .6 ? [58, 44, 34] : null, knife: Math.random() < .4, hx: x, hy: y };
  bandits.push(b); return b;
}
// bands lurk beside the wild roads, a few miles apart, and on the long empty stretches of kept roads now and then
let gangT = 0, clashT = 0;
function gangsTick() {
  if (!roadOwn) return;
  const lurk = bandits.filter(b => b.state === 'lurk');
  for (const [key, tiles] of linkTiles) {
    const wild = tiles.filter(t => roadOwn[t] < 0 && !inTownAt(t % S.W, (t / S.W) | 0));
    if (wild.length < 10) continue;
    for (let k = 0; k < wild.length; k += 40) {
      const t = wild[Math.min(wild.length - 1, k + 10)], x = (t % S.W) * T + 4, y = ((t / S.W) | 0) * T + 4;
      if (lurk.some(b => Math.hypot(b.x - x, b.y - y) < 20 * T)) continue;
      const n = RI(2, 4), a = R(0, 6.283);
      for (let j = 0; j < n; j++) { const bx = x + Math.cos(a) * 2.5 * T + R(-10, 10), by = y + Math.sin(a) * 2.5 * T + R(-8, 8); if (isLand(Math.floor(bx / T), Math.floor(by / T))) lurk.push(newBandit(bx, by)); }
    }
  }
  // a band whose road is kept again, by a crown that has repaired it, melts away
  for (const b of lurk) { const tx = Math.floor(b.hx / T), ty = Math.floor(b.hy / T); let wildNear = false; for (let y = ty - 4; y <= ty + 4 && !wildNear; y++) for (let x = tx - 4; x <= tx + 4; x++) if (inB(x, y) && wildRoad(idx(x, y))) { wildNear = true; break; } if (!wildNear) { b.state = 'flee'; b.gx = b.x + R(-200, 200); b.gy = b.y + R(-200, 200); b.t = 0; } }
}
// ---------- soldiers and robbers ----------
// men under arms who come upon a band of robbers fall on them where they are: a column on the march, a town's
// soldiers on the road, the army come out to relieve a town, a field army on campaign. Cornered, the robbers fight;
// once as many of them are down as still stand, the rest run for the woods
const BANDIT_SIGHT = 12 * T;
function armedMen() {
  const L = [];
  for (const r of raiders) if (!r.routed && !r.hidden && r.hp > 0 && (r.state === 'march' || r.state === 'seek' || r.state === 'muster' || r.state === 'ready') && !r.foe && !(r.rd && r.rd.phase === 'siege')) L.push(r);
  for (const rd of S.raids) if (rd.relief && !rd.relief.engaged && !rd.relief.over) for (const u of rd.relief.units) if (!u.routed && u.hp > 0 && u.state !== 'dead' && u.state !== 'flee' && u.state !== 'home') L.push(u);
  for (const v of S.villagers) if (!v.hidden && v.state !== 'defend' && v.state !== 'refuge' && v.hp > 0 && fightsFor(v)) L.push(v);
  return L;
}
function banditClash() {
  const live = bandits.filter(b => b.state !== 'dead' && b.state !== 'flee' && b.state !== 'loot' && b.hp > 0); if (!live.length) return;
  const men = armedMen();
  for (const b of live) {
    // the nearest armed man in sight is his enemy; up to two of them come at each robber
    let best = null, bd = BANDIT_SIGHT;
    for (const u of men) { const d = Math.hypot(u.x - b.x, u.y - b.y); if (d < bd) { bd = d; best = u; } }
    if (!best) continue;
    if (b.state !== 'brawl') { b.state = 'brawl'; b.t = 0; b.foe = best; if (!b.told) banditTell(b, best); }
    else if (!b.foe || b.foe.hp <= 0 || b.foe.hidden) b.foe = best;
    let n = men.filter(u => u.bFoe === b).length;
    for (const u of men.filter(u => !u.bFoe && Math.hypot(u.x - b.x, u.y - b.y) < BANDIT_SIGHT).sort((p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y))) { if (n >= 2) break; u.bFoe = b; n++; }
  }
  // the army in the field, which marches as one body, rides down any robbers in its way
  if (typeof liveArmies === 'function') for (const A of liveArmies()) {
    const near = live.filter(b => Math.hypot(b.x - A.x, b.y - A.y) < BANDIT_SIGHT); if (!near.length || !A.men.length) continue;
    for (const b of near) { b.state = 'brawl'; b.foe = null; b.armyAt = A; b.hp -= R(2, 5) * Math.min(4, A.men.length / 6); if (Math.random() < .4) clash(b.x, b.y); if (b.hp <= 0) banditDown(b); }
    if (Math.random() < .25 * near.length / 3) { const v = pick(A.men); v.hp -= R(1, 3); if (v.hp <= 0) { if (typeof armyKill === 'function') armyKill(A, v); } }
    if (!near.some(b => b.hp > 0) && !A.toldBandits) { A.toldBandits = S.t; log(`${A.name} falls on ${plural(near.length, 'robber')} by the road and cuts them down.`, false, null); }
    if (A.toldBandits && S.t - A.toldBandits > .5) A.toldBandits = 0;
  }
}
function banditTell(b, u) {
  const band = bandits.filter(o => o.state !== 'dead' && Math.hypot(o.x - b.x, o.y - b.y) < 8 * T); for (const o of band) o.told = true;
  const K = u.k >= 0 ? S.kingdoms[u.k] : null, tx = Math.floor(b.x / T), ty = Math.floor(b.y / T);
  const where = S.kingdoms.filter(O => !O.abandoned).sort((p, q) => Math.hypot(p.fire.tx - tx, p.fire.ty - ty) - Math.hypot(q.fire.tx - tx, q.fire.ty - ty))[0];
  const who = u.rd ? (K ? `The ${CV(K).adj} column` : 'The pirates') : u.relief ? (K ? `The ${CV(K).adj} army` : 'Soldiers') : (K ? `${CV(K).adj} soldiers` : 'Soldiers');
  // one word of it a day from each stretch of road, however many bands try their luck there
  const key = (where ? where.id : -1) + who; banditTell.at = banditTell.at || {}; if (S.t - (banditTell.at[key] ?? -9) < 1) { b.band = band; return; } banditTell.at[key] = S.t;
  log(`${who} on the road ${where ? dirWord(tx - where.fire.tx, ty - where.fire.ty) + ' of ' + where.name : ''} come upon ${plural(band.length, 'robber')}, and fall on them.`, false, where);
  b.band = band;
}
function banditDown(b) {
  b.state = 'dead'; b.lying = true; b.t = 0; b.foe = null;
  // when as many of the band are down as still stand, the rest run for it
  const band = (b.band || bandits).filter(o => Math.hypot(o.x - b.x, o.y - b.y) < 10 * T), up = band.filter(o => o.state !== 'dead'), down = band.length - up.length;
  if (up.length && down >= up.length) for (const o of up) { o.state = 'flee'; o.t = 0; o.foe = null; const a = R(0, 6.283); o.gx = o.x + Math.cos(a) * 30 * T; o.gy = o.y + Math.sin(a) * 30 * T; }
}
// a soldier at grips with a robber: shoot if he has a gun and room, else close and strike (the usual blows, war.js engage)
function banditFight(u, dt) {
  const b = u.bFoe;
  if (!b || b.state === 'dead' || b.state === 'flee' || !bandits.includes(b) || Math.hypot(b.x - u.x, b.y - u.y) > BANDIT_SIGHT * 1.5) { u.bFoe = null; u.foe = null; if (S.villagers.includes(u)) { u.path = []; idle(u, R(.5, 2)); } else u.path = null; return false; }
  const K = u.k >= 0 ? S.kingdoms[u.k] : kOf(u);
  if (u.state === 'idle' || u.state === 'walk' || u.state === 'work') { u.state = 'walk'; u.doing = 'fighting robbers'; }
  u.step = (u.step || 0); engage(u, b, dt, K, K ? armsMul(K) : 1);
  if (b.hp <= 0 && b.state !== 'dead') banditDown(b);
  return true;
}
function updBandits(dt) {
  if ((gangT -= dt) <= 0) { gangT = 20; gangsTick(); }
  if ((clashT -= dt) <= 0) { clashT = .5; banditClash(); }
  for (const b of bandits) {
    b.t += dt; b.anim += dt;
    let gx = null, gy = null, sp = 0;
    if (b.state === 'brawl') {
      const f = b.foe;
      if (b.hp <= 0) { banditDown(b); continue; }
      if (b.armyAt) { b.armyAt = null; continue; }   // (being ridden down by an army: dealt with in banditClash)
      if (!f || f.hp <= 0 || f.hidden || f.state === 'dead' || f.state === 'home' || (!raiders.includes(f) && !S.villagers.includes(f) && !(f.relief && f.relief.units && f.relief.units.includes(f)))) { b.foe = null; if (b.t > 4) { b.state = 'flee'; b.t = 0; const a = R(0, 6.283); b.gx = b.x + Math.cos(a) * 30 * T; b.gy = b.y + Math.sin(a) * 30 * T; } continue; }
      const d = Math.hypot(f.x - b.x, f.y - b.y);
      if (d > 6) { gx = f.x; gy = f.y; sp = 7; }
      else {
        b.face = f.x > b.x ? 1 : -1; b.ft = (b.ft || R(0, 1)) - dt;
        if (b.ft <= 0) { b.ft = R(1, 1.6); if (Math.random() < .45) { f.hp -= R(.8, 1.8) * (b.knife ? 1.2 : 1); clash((f.x + b.x) / 2, (f.y + b.y) / 2); if (f.hp <= 0 && S.villagers.includes(f)) banditKill(f); } }
        b.path = null; continue;
      }
    }
    else if (b.state === 'lurk') { if (b.t > b.next || !b.next) { b.next = b.t + R(4, 12); b.wx = b.hx + R(-10, 10); b.wy = b.hy + R(-8, 8); } gx = b.wx; gy = b.wy; sp = 2; }
    else if (b.state === 'rush') { const v = b.prey; if (!v || !S.villagers.includes(v)) { b.job && robbery(b.job); continue; } gx = v.x - b.face * 0; gy = v.y; sp = 7; if (Math.hypot(v.x - b.x, v.y - b.y) < 7 || b.t > 25) { b.state = 'fight'; b.t = 0; robbery(b.job); } }
    else if (b.state === 'loot') { if (b.t > 3) { b.state = 'flee'; b.t = 0; const a = R(0, 6.283); b.gx = b.x + Math.cos(a) * 30 * T; b.gy = b.y + Math.sin(a) * 30 * T; } }
    else if (b.state === 'flee') { gx = b.gx; gy = b.gy; sp = 8; }
    if (gx !== null) {
      const dx = gx - b.x, dy = gy - b.y, d = Math.hypot(dx, dy), st = Math.min(d, PACE * sp * dt * groundMul(b.x, b.y));
      if (d > 1) { const nx = b.x + dx / d * st, ny = b.y + dy / d * st; if (isLand(Math.floor(nx / T), Math.floor(ny / T)) || b.state === 'flee') { b.x = nx; b.y = ny; } b.step += st; b.face = dx >= 0 ? 1 : -1; b.path = [[gx, gy]]; }
      else b.path = null;
    } else b.path = null;
  }
  bandits = bandits.filter(b => !((b.state === 'flee' && b.t > 30) || (b.state === 'dead' && b.t > 60) || (b.state === 'fight' && b.t > 8)));
}
// a townsman killed by robbers on the road (raiders and the army's men fall by their own rules)
function banditKill(v) {
  const K = kOf(v); if (K) K.graves = (K.graves || 0) + 1;
  event(v, 'was killed fighting robbers on the road'); if (Math.random() < .6) log(`${fullName(v)} of ${K ? K.name : 'the road'} is killed fighting robbers on the road.`, false, K);
  v.bFoe = null; fallAt(v); removeVillager(v); countPop();
}
function drawBandit(b, time) {
  const moving = b.path && b.path.length && b.state !== 'loot' && b.state !== 'fight';
  const u = { x: b.x, y: b.y, face: b.face, step: b.step, skin: b.skin, lying: b.lying, state: moving ? 'walk' : 'idle', path: moving ? b.path : null };
  drawPerson(u, time, { body: b.body, legs: b.legs, hat: 'hood', hood: b.hood, beard: b.beard, belt: [48, 36, 28] });
  if (b.lying) return;
  const X = Math.round(b.x), Y = Math.round(b.y), f = b.face, sw = (b.state === 'fight' || b.state === 'rush') && Math.floor(b.anim * 5) % 2;
  if (b.knife) { fill(X + 3 * f, Y - 6 + (sw ? 1 : 0), 1, 1, '#4a3424'); fill(X + 3 * f, Y - 8 + (sw ? 1 : 0), 1, 2, '#c8ccd4'); }
  else { fill(X + 3 * f, Y - 6 + (sw ? 2 : 0), 1, 1, '#4a3424'); fill(X + 3 * f + (sw ? f : 0), Y - 10 + (sw ? 2 : 0), 1, 4, '#6a4a2e'); fill(X + 3 * f + (sw ? f : 0), Y - 11 + (sw ? 2 : 0), 1, 1, '#4a3424'); }
}

// ---------- patrols ----------
// a soldier rides out along his crown's road to the next inn, or a few miles out, and back
function jobPatrol(v) {
  const K = kOf(v), [px, py] = plaza(K), mine = CIV_ORDER.indexOf(K.civ);
  if (!roadOwn) return false;
  let goal = null;
  const inns = roadInns.filter(n => !n.closed && n.civ === K.civ && Math.hypot(n.tx - K.fire.tx, n.ty - K.fire.ty) < 50 && Math.hypot(n.tx - K.fire.tx, n.ty - K.fire.ty) > townR(K) + 6);
  if (inns.length) { const n = pick(inns); goal = n.road; }
  else {
    // the farthest road tile of the crown's own within a day's ride
    const r = Math.round(townR(K) + 24);
    for (let k = 0; k < 40 && !goal; k++) { const a = R(0, 6.283), d = R(townR(K) + 10, r), x = Math.round(K.fire.tx + Math.cos(a) * d), y = Math.round(K.fire.ty + Math.sin(a) * d); if (inB(x, y) && isRoad(idx(x, y)) && roadOwn[idx(x, y)] === mine) goal = [x, y]; }
  }
  if (!goal) return false;
  const rp = roadPath(px, py, goal[0], goal[1], 12000); if (!rp || rp.length < 10) return false;
  return goTo(v, atTile(px, py), () => {
    v.patrol = S.t; v.path = rp.map(i => [(i % S.W) * T + 4 + R(-1, 1), ((i / S.W) | 0) * T + 4 + R(-.5, 1.5)]);
    v.trip = 0; v.state = 'walk'; v.doing = 'patrolling the road';
    v.onArrive = () => {
      v.patrol = S.t; v.doing = 'keeping watch on the road';
      const back = roadPath(goal[0], goal[1], px, py, 12000);
      work(v, 'rest', R(4, 9), () => { if (back) { v.patrol = S.t; v.path = back.map(i => [(i % S.W) * T + 4 + R(-1, 1), ((i / S.W) | 0) * T + 4 + R(-.5, 1.5)]); v.state = 'walk'; v.doing = 'riding back from patrol'; v.onArrive = () => { v.patrol = 0; idle(v, 1); }; } else { v.patrol = 0; [v.x, v.y] = gatePos(K); idle(v, 1); } });
    };
  }, 'riding out on patrol');
}

// ---------- new highways ----------
// a highway never made at the founding of the world, across land no crown then held, may be built later by a crown
// that will pay for it; it keeps the road it built, all of it
function* buildHighwayDailyG() {
  if (Math.random() > .2) return 0;
  const hr = HR();
  const keys = Object.keys(hr.links).filter(k => hr.links[k] === 0);
  for (let tries = 0; tries < 4 && keys.length; tries++) {
    const key = keys.splice(RI(0, keys.length - 1), 1)[0], [a, b] = key.split('|').map(Number), A = S.kingdoms[a], B = S.kingdoms[b];
    if (!A || !B || A.abandoned || B.abandoned || A.comp !== B.comp || atWar(A.id, B.id)) continue;
    const d = Math.hypot(A.fire.tx - B.fire.tx, A.fire.ty - B.fire.ty), P = A.pop >= B.pop ? A : B;
    const wood = Math.round(d * .55), gold = Math.round(d * .35);
    if (P.pop < 40 || P.wood < wood + 40 || P.gold < gold + 15) continue;
    if (!(yield* linkTownsG(A, B, P.civ, false))) { hr.links[key] = 0; continue; }
    P.wood -= wood; P.gold -= gold;
    const O = P === A ? B : A;
    log(`The ${CV(P).adj} crown builds a highway from ${P.name} to ${O.name}${O.civ !== P.civ ? `, in the ${CV(O).adj} country` : ''}, and keeps the road across the open country: its inns there fly the ${CV(P).adj} flag.`, false, P);
    return 1;
  }
  return 0;
}
