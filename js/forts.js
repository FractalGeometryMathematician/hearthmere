'use strict';
/* Frontier fortifications. A crown that fears a neighbour raises forts where its land meets theirs.
   A finished fort commands the ground around it: enemy armies in its zone of control move at a crawl under its guns,
   and an army cannot march past it at all. It must stop and lay siege until the walls are breached and the fort falls.
   Its guns also fire on enemy ships within range. */
const FORT_R = 11;                 // zone of control, in tiles
let FORTS = [];
const FORT_PREFIX = { spanish: 'Castillo de San ', portuguese: 'Forte de São ', french: 'Fort Saint-', british: 'Fort ', dutch: 'Fort ', hre: 'Festung ', austrian: 'Festung ', polish: 'Twierdza ', ottoman: 'Palanka ', kalmar: 'Fästning ', papal: 'Rocca di ', mamluk: 'Qal\'at ', hafsid: 'Borj ', wattasid: 'Borj ' };
const SAINTS = { spanish: ['Felipe', 'Miguel', 'Marcos', 'Lorenzo', 'Carlos', 'Jerónimo'], portuguese: ['Jorge', 'Sebastião', 'Julião', 'Brás', 'Filipe'], french: ['Louis', 'Jean', 'Michel', 'Pierre', 'Denis'] };
const fortR = F => F.type === 'fortress' ? 15 : FORT_R;   // a great fortress commands more ground
const fortMax = F => BT[F.type].hp * (S.kingdoms[F.k] && has(S.kingdoms[F.k], 'trace') ? 1.5 : 1);   // the trace italienne
const fortCiv = F => S.kingdoms[F.k] && S.kingdoms[F.k].civ;
// how far the fort's fire reaches, in tiles, with a tile to spare: its cannon (updForts) or its bows and swivel guns
const fortReach = F => fortR(F) + (S.kingdoms[F.k] && has(S.kingdoms[F.k], 'gun') ? 8 : 3);
const fortCentre = F => [(F.tx + F.w / 2) * T, (F.ty + F.h / 2) * T];
// a fresh name: a saint for the Iberian and French crowns, otherwise a town of the realm; never one already in use
const SAINT_PREFIX = { spanish: 'Castillo de San ', portuguese: 'Forte de São ', french: 'Fort Saint-' }, PLACE_PREFIX = { spanish: 'Castillo de ', portuguese: 'Forte de ', french: 'Fort de ' };
function fortNameFor(c, near) {
  const C = CIV[c], used = new Set(S.buildings.filter(b => b.type === 'fort').map(b => b.name));
  const opts = [...shuffle((SAINTS[c] || []).slice()).map(n => (SAINT_PREFIX[c] || '') + n), ...[near, ...shuffle((C.towns || []).slice())].map(n => FORT_PREFIX[c] ? (PLACE_PREFIX[c] || FORT_PREFIX[c]) + n : `the ${C.adj} stockade at ${n}`)];
  for (const n of opts) if (!used.has(n)) return n;
  return `${opts[0]} ${['II', 'III', 'IV', 'V'][RI(0, 3)]}`;
}
// a fort standing inside an unwalled town is no fortress to besiege: the town is carried by assault and the fort with it
function fortInOpenTown(F) { const K = S.kingdoms[F.k]; return !!K && !wallUp(K) && Math.hypot(F.tx + F.w / 2 - K.fire.tx, F.ty + F.h / 2 - K.fire.ty) < townR(K) + 6; }
function hostileFort(F, civ) { const fc = fortCiv(F); return !!fc && fc !== civ && !!warOf(fc, civ); }
// how much an enemy fort's zone of control slows an army at (x, y)
function fortSlow(x, y, civ) {
  for (const F of FORTS) {
    if (F.progress < 1 || F.hp <= 0 || !hostileFort(F, civ)) continue;
    const [cx, cy] = fortCentre(F); if (Math.hypot(cx - x, cy - y) < fortR(F) * T) return .4;
  }
  return 1;
}
// ---------- forts bar the way: no army may pass within a fort's zone. It goes wide around, or it stops and besieges.
let avoidMask = null, avoidId = 0, avoidOn = false;
function fortZoneMask(civ) {
  const N = S.W * S.H; if (!avoidMask || avoidMask.length !== N) avoidMask = new Uint32Array(N); avoidId++;
  for (const F of FORTS) {
    if (F.progress < 1 || F.hp <= 0 || !hostileFort(F, civ)) continue;
    const cx = F.tx + (F.w >> 1), cy = F.ty + (F.h >> 1);
    const Rm = fortReach(F);   // out of reach of its guns, not merely out of its zone
    for (let dy = -Rm; dy <= Rm; dy++) for (let dx = -Rm; dx <= Rm; dx++) if (dx * dx + dy * dy <= Rm * Rm && inB(cx + dx, cy + dy)) avoidMask[idx(cx + dx, cy + dy)] = avoidId;
  }
}
const inZone = (x, y, F) => Math.hypot(x / T - (F.tx + F.w / 2), y / T - (F.ty + F.h / 2)) < fortR(F);
// the road an army's head takes: straight if no enemy fort commands it; around the fort's zone if the detour is
// worth the extra days; otherwise straight at the fort, to take it
// an army plans its road around the walls of every town but the one it marches on: on the ground a wall stops it
// (walls.js wallBlock), so a road drawn through one would leave the column pressed against the masonry. Shut gates
// count as wall. If no road can be found that way, the old straight line is used rather than none.
// a search with the walls heeded, but with the gates of the towns in `own` open to him (his own crown's gates are
// opened to its soldiers, by night or with the enemy about) and the whole wall of `gone` (the town he marches on) left out
function pathOpenGates(u, goal, own, gone) {
  wallMaskUpdate();
  const Ks = own.concat(gone ? [gone] : []).filter(K => K && K.walls), saved = [], rings = shutRings;
  if (Ks.length) for (const i of wallTiles) { const x = i % S.W, y = (i / S.W) | 0, K = Ks.find(K => Math.hypot(x - K.fire.tx, y - K.fire.ty) < wallRMax(K) + 3); if (K && (K === gone || wallSolid[i] === 2)) { saved.push(i, wallSolid[i]); wallSolid[i] = 0; } }
  shutRings = rings.filter(([cx, cy]) => !Ks.some(K => Math.abs(K.fire.tx + .5 - cx) < .6 && Math.abs(K.fire.ty - cy) < .6));
  const wa = u.wallAware; let p = null; u.wallAware = true;
  try { p = pathFor(u, goal); } finally { u.wallAware = wa; shutRings = rings; for (let k = 0; k < saved.length; k += 2) wallSolid[saved[k]] = saved[k + 1]; }
  return p;
}
function armyPathFor(u, goal, D) {
  // the target's walls are where the army is going; the walls of his own crown's towns near him he passes by the gate
  const civ = u.k >= 0 && S.kingdoms[u.k] ? S.kingdoms[u.k].civ : null;
  const own = S.kingdoms.filter(K => K.walls && K !== D && (K.civ === civ || Math.hypot(u.x / T - K.fire.tx, u.y / T - K.fire.ty) < wallRMax(K) + 2));
  // (only when no way at all is found does he fall back on a search that takes no notice of walls)
  return pathOpenGates(u, goal, own, D) || (u.pfT = 0, pathFor(u, goal));
}
// can this column take a fort? A siege train and a few hundred men to work it, or a large force without one
const canInvest = rd => { const n = rd.raiders.filter(x => fighting(x)).length; return rd.guns && !rd.gunsLost && rd.guns.some(g => !g.dead) ? n >= 8 : n >= 16; };
function marchPath(r, rd, goal) {
  const pathFor = (u, g) => armyPathFor(u, g, S.kingdoms[rd.def]);
  const A = S.kingdoms[r.k], civ = A.civ, direct = pathFor(r, goal);
  const hostile = FORTS.filter(F => F.progress >= 1 && F.hp > 0 && hostileFort(F, civ) && !fortInOpenTown(F));
  if (!direct || !hostile.length) return direct;
  // an army that has resolved to take a fort holds to it while the fort stands
  const sg = rd.siegeGoal;
  if (sg && sg.hp > 0 && hostile.includes(sg)) return pathFor(r, boxed((x, y) => Math.hypot(x - (sg.tx + sg.w / 2), y - (sg.ty + sg.h / 2)) < fortR(sg) - 3, sg.tx - fortR(sg), sg.ty - fortR(sg), sg.tx + fortR(sg) + 5, sg.ty + fortR(sg) + 5)) || direct;
  const inRange = (x, y, F) => Math.hypot(x / T - (F.tx + F.w / 2), y / T - (F.ty + F.h / 2)) < fortReach(F);
  const inside = hostile.find(F => inZone(r.x, r.y, F)), block = inside || hostile.find(F => direct.some(([x, y]) => inRange(x, y, F)));
  if (!block) return direct;
  // no commander leaves an enemy fortress astride his road: its garrison would rake his column going by and fall on
  // his convoys after. A column strong enough to invest it does so; only a raiding party too small to try goes round
  const strong = canInvest(rd);
  if (!inside && !strong) {
    fortZoneMask(civ); avoidOn = true; let detour = null;
    try { detour = pathFor(r, goal); } finally { avoidOn = false; }
    if (detour && detour.length <= direct.length * 1.8 + 30) {
      if (rd.detour !== block) { rd.detour = block; log(`The ${CV(A).adj} army swings wide around ${block.name}, out of reach of its guns.`, false, A); }
      return detour;
    }
  }
  if (rd.siegeGoal !== block) { rd.siegeGoal = block; log(strong ? `The ${CV(A).adj} army will not leave ${block.name} on its flank, and marches on it to lay siege.` : `There is no way round ${block.name}: the ${CV(A).adj} army marches on it to lay siege.`, false, A); }
  return pathFor(r, boxed((x, y) => Math.hypot(x - (block.tx + block.w / 2), y - (block.ty + block.h / 2)) < fortR(block) - 3, block.tx - fortR(block), block.ty - fortR(block), block.tx + fortR(block) + 5, block.ty + fortR(block) + 5)) || direct;
}
// a marching army that comes within reach of an enemy fort must stop and take it before going on
function fortSiege(rd, dt) {
  if (rd.kind === 'pirate' || rd.att < 0) return false;
  const A = S.kingdoms[rd.att]; if (!A) return false;
  let F = rd.siege;
  const lift = () => { if (rd.siege && rd.siege.sieged === rd) rd.siege.sieged = null; rd.siege = null; for (const r of rd.raiders) if (r.state === 'siege') { r.state = 'march'; r.path = null; } };
  if (F && (!S.buildings.includes(F) || fortCiv(F) === A.civ)) { lift(); F = null; }
  else if (F && F.hp <= 0) F.hp = .01, F.fallNow = true;   // battered to nothing between ticks: it falls below
  if (!F) {
    const L = rd.marchers[0]; if (!L) return false;
    F = FORTS.find(f => f.progress >= 1 && f.hp > 0 && hostileFort(f, A.civ) && !fortInOpenTown(f) && Math.hypot(fortCentre(f)[0] - L.x, fortCentre(f)[1] - L.y) < (fortR(f) - 2) * T);
    // a fort whose guns are tearing at the column as it passes: the column turns and invests it
    const raked = !F && rd.shotBy && S.t - rd.shotAt < .02 && rd.shotBy.hp > 0 && S.buildings.includes(rd.shotBy) && hostileFort(rd.shotBy, A.civ) && !fortInOpenTown(rd.shotBy) && rd.marchers.length >= 6 && canInvest(rd);
    if (raked) F = rd.shotBy;
    if (!F) return false;
    rd.siege = F; F.sieged = rd; rd.siegeGoal = F;
    const FK = S.kingdoms[F.k];
    log(raked ? `Raked by the guns of ${F.name} as it marches past, the ${CV(A).adj} army turns on the fort and lays siege to it. The ${folk(FK)} hold the walls.` : `The ${CV(A).adj} army is stopped by ${F.name} and lays siege to it. The ${folk(FK)} hold the walls.`, true, FK);
    for (const r of rd.raiders) if (r.state === 'march') { r.state = 'siege'; r.path = null; }
  }
  // the besiegers ring the walls and batter them
  const [cx, cy] = fortCentre(F), ring = rd.raiders.filter(r => r.state === 'siege' && !r.routed);
  ring.forEach((r, j) => { const a = j / Math.max(1, ring.length) * Math.PI * 2, rr = F.w * T / 2 + 18 + (j % 3) * 5; if (toSlot(r, cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * .75, dt, r.speed)) r.face = r.x < cx ? 1 : -1; });
  const near = ring.filter(r => Math.hypot(r.x - cx, r.y - cy) < 50).length;
  // the siege train does most of the work: each gun brought up batters the walls (the men dig the approaches and storm the breach)
  const guns = near && rd.guns && !rd.gunsLost ? rd.guns.filter(g => !g.dead).length : 0;
  F.hp -= (near * .3 * (has(A, 'gun') ? 1.6 : 1) + guns * 2.2) * (rd.gen ? 2.5 : 1) * dt;
  if (Math.random() < dt * near * .08) spawnP('puff', cx + R(-12, 12), cy + R(-12, 6), R(-8, 8), R(-10, 0), R(.5, 1), [200, 190, 170]);
  if (!ring.length) { lift(); return false; }
  if (F.hp <= 0 || F.fallNow) {
    F.fallNow = false;
    const FK = S.kingdoms[F.k];
    log(`${capFirst(F.name)} has fallen! The ${folk(A)} storm the breach and raise their flag over it.`, true, A);
    F.k = A.id; F.hp = BT[F.type].hp * .3; F.sieged = null; F.name = fortNameFor(A.civ, FK ? FK.name : A.name); rd.siege = null;
    territorySoon();
    for (const r of rd.raiders) if (r.state === 'siege') { r.state = 'march'; r.path = null; }
  }
  return true;
}
function updForts(dt) {
  FORTS = S.buildings.filter(b => b.type === 'fort' || b.type === 'fortress');
  for (const F of FORTS) {
    const K = S.kingdoms[F.k]; if (!K) continue;
    if (F.sieged && !S.raids.includes(F.sieged)) F.sieged = null;
    // the garrison and labourers raise the fort themselves, over most of a day
    if (F.progress < 1) { if (!F.sieged && !F.armySiege) { F.progress = Math.min(1, F.progress + dt / (DAY_SEC * (F.type === 'fortress' ? 4 * (F.slow || 1) : .7))); if (F.progress >= 1) { F.hp = fortMax(F); log(F.type === 'fortress' ? `The great fortress of ${F.name} is finished. Its bastions and guns now bar the road into ${crownName(K.civ).replace(/^the /, 'the lands of the ')}.` : `${capFirst(F.name)} is finished: ${CV(K).adj} guns now watch the frontier.`, F.type === 'fortress', K); } } continue; }
    if (!F.sieged && !F.armySiege && F.hp < fortMax(F)) F.hp = Math.min(fortMax(F), F.hp + dt * .4);
    F.cd = (F.cd || 0) - dt; if (F.cd > 0 || F.hp <= 0) continue;
    const [cx, cy0] = fortCentre(F), cy = cy0 - 8, civ = K.civ, big = CV(K).european || has(K, 'gun');
    // a fort with gunpowder mounts true artillery: it reaches farther, and it silences the besiegers' guns first
    const arty = has(K, 'gun'); let tgt = null, bd = (fortR(F) + (arty ? 7 : 2)) * T;
    if (arty) { let gd = (fortR(F) + 10) * T; for (const rd of S.raids) if (rd.guns && !rd.gunsLost) for (const g of rd.guns) { if (g.dead) continue; const E = S.kingdoms[g.k]; if (!E || E.civ === civ || !warOf(E.civ, civ)) continue; const d = Math.hypot(g.x - cx, g.y - cy); if (d < gd) { gd = d; tgt = g; } } }
    if (!tgt) for (const r of raiders) {
      if (r.routed || r.k < 0 || !(r.state === 'march' || r.state === 'siege' || r.state === 'seek' || r.state === 'attack' || r.state === 'muster')) continue;
      const E = S.kingdoms[r.k]; if (!E || E.civ === civ || !warOf(E.civ, civ)) continue;
      const d = Math.hypot(r.x - cx, r.y - cy); if (d < bd) { bd = d; tgt = r; }
    }
    if (!tgt && big) for (const s of S.ships) {
      if (s.sinking !== undefined || s.k < 0) continue; const E = S.kingdoms[s.k]; if (!E || E.civ === civ || !warOf(E.civ, civ)) continue;
      const d = Math.hypot(s.x - cx, s.y - cy); if (d < bd + 3 * T) { bd = d; tgt = s; }
    }
    if (!tgt) continue;
    if (tgt.rd && tgt.k !== undefined) { tgt.rd.shotBy = F; tgt.rd.shotAt = S.t; }   // (the column it fires on knows whose guns they are: fortSiege)
    F.cd = (big ? R(2, 3) : R(1.3, 1.9)) * (tgt.state === 'siege' ? 1.8 : 1);   // besiegers in their trenches and approaches are hard to hit
    for (let q = 0; q < (big ? 2 : 3); q++) shots.push({ x: cx + R(-9, 9), y: cy, tgt, kind: big ? 'ball' : 'arrow', sp: big ? 110 : 120, from: F, delay: q * .2 });
    if (big) { for (let q = 0; q < 6; q++) spawnP('puff', cx + R(-8, 8), cy, R(-10, 10), R(-12, 2), R(.6, 1.2), [230, 230, 226]); if (inView(cx, cy)) Music.boom(); }
  }
}
// where a crown's land meets a feared neighbour's, a few tiles back on its own side
function clearSpot(x0, y0, n) {
  for (let r = 0; r < 6; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const tx = x0 + dx, ty = y0 + dy; let ok = true;
    for (let y = ty; y < ty + n && ok; y++) for (let x = tx; x < tx + n; x++) { if (!inB(x, y)) { ok = false; break; } const i = idx(x, y); if (tile[i] < 2 || tile[i] === 5 || isSail(x, y) || (occ[i] !== 0 && occ[i] !== 1)) { ok = false; break; } }
    if (ok) return [tx, ty];
  }
  return null;
}
function frontierSite(c, foes, forts) {
  let best = null, bd = 1e9;
  for (const K of S.kingdoms) {
    if (K.civ !== c) continue;
    for (const E of S.kingdoms) {
      if (!foes.includes(E.civ) || E.comp !== K.comp) continue;
      const d = Math.hypot(E.fire.tx - K.fire.tx, E.fire.ty - K.fire.ty); if (d > MARCH || d >= bd) continue;
      const steps = Math.ceil(d), at = s => [Math.round(K.fire.tx + (E.fire.tx - K.fire.tx) * s / steps), Math.round(K.fire.ty + (E.fire.ty - K.fire.ty) * s / steps)];
      let last = -1;
      for (let s = 8; s < steps; s++) { const [x, y] = at(s), o = owner[idx(x, y)]; if (o >= 0 && S.kingdoms[o] && S.kingdoms[o].civ === c) last = s; else if (o >= 0) break; }
      if (last < 12) continue;
      const [x0, y0] = at(Math.max(10, last - 4));
      if (forts.some(f => Math.hypot(f.tx - x0, f.ty - y0) < 22)) continue;
      const spot = clearSpot(x0, y0, 3); if (!spot) continue;
      const o = owner[idx(spot[0], spot[1])];
      bd = d; best = { K: o >= 0 && S.kingdoms[o] && S.kingdoms[o].civ === c ? S.kingdoms[o] : K, tx: spot[0], ty: spot[1], E };
    }
  }
  return best;
}
// once a day a crown facing an enemy or a hostile neighbour may begin a fort on that frontier
function fortsDaily() {
  const civs = [...new Set(S.kingdoms.map(K => K.civ))].filter(c => c !== 'maroon' && c !== 'pirate');
  for (const c of shuffle(civs)) {
    const mine = S.kingdoms.filter(K => K.civ === c), forts = S.buildings.filter(b => b.type === 'fort' && fortCiv(b) === c);
    if (forts.length >= Math.min(6, 1 + Math.floor(mine.length / 2))) continue;
    const foes = civs.filter(o => o !== c && (warOf(c, o) || (frontier(c, o) > 0 && rivalry(c, o) >= 1.8)));
    if (!foes.length || Math.random() > (foes.some(o => warOf(c, o)) ? .5 : .2)) continue;
    const site = frontierSite(c, foes, forts); if (!site) continue;
    const pay = mine.filter(K => K.comp === site.K.comp && K.wood >= 60 && K.stone >= 45).sort((a, b) => (b.wood + b.stone) - (a.wood + a.stone))[0]; if (!pay) continue;
    pay.wood -= 60; pay.stone -= 45;
    const b = addBuilding(site.K, 'fort', site.tx, site.ty, 0, { name: fortNameFor(c, site.K.name) });
    log(`${capFirst(crownName(c))} begins ${b.name} on the frontier facing ${crownName(site.E.civ)}.`, false, site.K);
    return;
  }
}
