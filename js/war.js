'use strict';
/* Ships at sea, and the occasional war or pirate raid. */
const PIRATE_SHIPS = ['Black Gull', 'Revenge', 'Sea Wolf', 'Crimson Tide', 'Widow\'s Wail', 'Night Heron', 'Kraken', 'Salt Jackal'];
const PIRATE_CAPTAINS = ['Captain Silas Crowe', 'Red Meg Harrow', 'One-Eyed Tomas', 'Gentleman Rook', 'Anneke the Wolf', 'Bastien Noir', 'Old Ezekiel Pike'];
const PIRATE_TUNICS = PIRATE_TUNIC;
const folk = K => CV(K).folk || CV(K).adj;

// ---------- ships ----------
function shipName(K) { const L = CV(K).ships, n = L[K.shipSeq % L.length], gen = Math.floor(K.shipSeq / L.length); K.shipSeq++; return gen ? `${n} ${['II', 'III', 'IV', 'V', 'VI'][Math.min(4, gen - 1)]}` : n; }
const shipLabel = s => s.treasure ? 'treasure galleon' : s.privateer ? 'privateer' : ({ fisher: 'fishing boat', merchant: 'merchantman', warship: 'warship', transport: 'troop ship', pirate: 'pirate ship', settlers: 'settler ship', slaver: 'slave ship' })[s.type];
// no honest ship trades with a pirate haven, nor carries its passengers or post
const outlaw = (A, B) => !!A && !!B && A !== B && (A.civ === 'pirate' || B.civ === 'pirate');
function makeShip(pts, type, K, extra) {
  const s = { id: nextId++, k: K ? K.id : -1, type, x: pts[0][0], y: pts[0][1], pts, route: pts, i: 1, a: 0, face: 1, hp: SHIP[type].hp + (K && type === 'warship' && has(K, 'line_ships') ? 4 : 0), done: false, task: 'sail', wait: 0, name: K ? shipName(K) : pick(PIRATE_SHIPS), cargo: null, cd: R(0, 2) };
  Object.assign(s, extra || {}); S.ships.push(s); return s;
}
function launchShip(K, d, type, initial) {
  if (K.civ === 'pirate' && (type === 'merchant' || type === 'warship')) return null;   // (see the shipyard in sim.js)
  const bs = dockBerths(d); if (!bs.length) return null;
  const n = S.ships.filter(s => s.home === d).length, b = bs[n % bs.length];
  const s = makeShip([[b[0], b[1]]], type, K, { home: d, berth: b, task: 'moored', wait: R(2, 25), a: 1, face: d.dir && d.dir[0] ? d.dir[0] : 1 });
  if (!initial) log(type === 'fisher' ? `A new fishing boat, the ${s.name}, slides down the slipway at ${K.name}.` : `The ${CV(K).adj} ${type === 'warship' ? (has(K, 'galleon') ? 'galleon' : 'warship') : 'merchantman'} ${s.name} is launched at ${K.name}.`, false, K);
  return s;
}
function waterTileNear(x, y) { const tx = Math.floor(x / T), ty = Math.floor(y / T); for (let r = 0; r <= 2; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (isSail(tx + dx, ty + dy)) return [tx + dx, ty + dy]; return null; }
// a few small packages a merchantman on the coastal service carries besides letters, drawn from what the sending town has to spare
function packetFreight(K) { const L = []; if (K.gold > 60) L.push('bills of exchange'); if (K.food > 80) L.push('a few casks of provisions'); if (K.wood > 120) L.push('bundles of staves'); L.push(pick(['dispatches for the governor', 'parcels of books', 'a chest of spices', 'bolts of lace', 'a crate of glassware', 'news-sheets'])); return L.slice(-2); }
function postRun(s, K) {
    // the coastal service: with no passengers waiting, she carries the post and small freight to one of the
    // harbours her port serves, and comes home again
    const ports = packetPorts(K); if (!ports.length) return false;
    const O = pick(ports), db = dockOf(O); if (!db) return false;
    const pb = visitBerth(db), route = seaRoute(s.berth[2], s.berth[3], pb[2], pb[3]); if (!route) return false;
    s.voy = { to: O.name, from: K.name, mail: RI(30, 160), freight: packetFreight(K) };
    shipTrip(s, route, 'post', () => {
      O.gold += .4; K.gold += .4; diffuse(K, O); diffuse(O, K);
      s.task = 'in port'; s.done = true; s.voy = { at: O.name };
      setTimeoutSim(s, R(6, 14), () => { const back = route.slice().reverse(); s.voy = { to: K.name, from: O.name, mail: RI(20, 120), freight: packetFreight(O) }; shipTrip(s, back, 'home', () => { s.task = 'moored'; s.wait = R(15, 40); s.voy = null; }); });
    });
  return true;
}
function shipTrip(s, route, task, onArrive) { if (!route || route.length < 2) return false; s.pts = route; s.route = route; s.i = 1; s.done = false; s.task = task; s.onArrive = onArrive; return true; }
function homeRoute(s) { const w = waterTileNear(s.x, s.y); if (!w) return null; const b = s.berth; return seaRoute(w[0], w[1], b[2], b[3]); }
function goHome(s, then) { const r = homeRoute(s); if (s.berth && s.home && s.k >= 0 && S.kingdoms[s.k]) s.voy = Object.assign({ to: S.kingdoms[s.k].name }, s.voy && s.voy.next || {}); if (!shipTrip(s, r, 'home', () => { s.voy = null; s.task = 'moored'; s.wait = R(10, 40); then && then(); })) { s.x = s.berth[0]; s.y = s.berth[1]; s.task = 'moored'; s.wait = R(10, 40); then && then(); } }
function outTrip(s, minD, maxD) {
  const b = s.berth, want = RI(minD, maxD);
  // a canoe's crew keep to the coast, where the swell cannot reach them
  const coastal = isCanoe(s), end = waterSearch(b[2], b[3], (x, y, d) => d >= want && Math.random() < .2 && (!coastal || offshore(x * T, y * T) <= CANOE_SAFE - 2)); if (end < 0) return null;
  return simplifyRoute(waterTrace(end).reverse());
}
function sinkShip(s, by) {
  if (s.sinking !== undefined) return; s.sinking = 0;
  if (s.treasure) treasureLost(s, by);
  else if (by && by.privateer && (s.type === 'merchant' || s.type === 'slaver')) prizeTaken(s, by);
  for (let k = 0; k < 16; k++) spawnP('drop', s.x + R(-8, 8), s.y, R(-10, 10), R(-22, -8), R(.4, .8), [220, 236, 250]);
  const K = s.k >= 0 ? S.kingdoms[s.k] : null;
  if (s.type === 'pirate') log(`The pirate ship ${s.name} goes down in flames${by ? `, sunk by the ${by.name}` : ''}!`, false, by ? kOf(by) : null);
  else if (!s.prized) log(`The ${K ? CV(K).adj + ' ' : ''}${shipLabel(s)} ${s.name} has been sunk${by ? ` by the ${by.type === 'pirate' ? 'pirates' : by.name}` : ''}.`, true, K);
  if (s.cargo) { for (const v of s.cargo) { const H = S.kingdoms[v.k]; if (H) H.graves++; } s.cargo = null; }
  for (const rd of S.raids) if (rd.ship2 === s) { for (const r of rd.raiders) if (r.state === 'aboard') { r.state = 'dead'; if (r.v) S.kingdoms[r.v.k].graves++; } rd.left = 0; rd.ship2 = null; }
  for (const rd of S.raids) if (rd.ship === s) {
    let lost = 0; for (const r of rd.raiders) if (r.state === 'aboard' || r.state === 'board') { r.state = 'dead'; lost++; if (r.v) S.kingdoms[r.v.k].graves++; }
    // troops already ashore are not lost with their transport: they are stranded, and must take the town or yield
    const ashore = rd.landed && rd.raiders.some(r => fighting(r) || r.state === 'flee' || r.state === 'siegecamp' || r.state === 'muster' || r.state === 'ready');
    if (ashore) {
      rd.ship = null; rd.left = 0; rd.routed += lost; rd.stranded = true;
      const A = S.kingdoms[rd.att], D = S.kingdoms[rd.def];
      if (A && D) log(`With the ${s.name} gone, the ${folk(A)} ashore at ${D.name} have no way home: they must take the town or surrender.`, true, D);
    } else if (rd.raiders.some(r => r.landWar && fighting(r))) {
      // a campaign by land and sea loses its seaborne half: the column on the road marches on without it
      rd.ship = null; rd.left = 0; rd.routed += lost; rd.shipLost = true;
      const A = S.kingdoms[rd.att], D = S.kingdoms[rd.def];
      if (A && D) log(`${capFirst(plural(lost, CV(A).soldier))} went down with the ${s.name}; the ${CV(A).adj} column on the road to ${D.name} marches on alone.`, true, A);
    } else { rd.left = 0; rd.routed = rd.total; rd.sunk = true; rd.shipName = 'the ' + s.name; }
  }
}
// the open ocean is crossed slowly: weeks of contrary winds, calms and storms between the coasts, while a ship
// running along a shore makes good time. Galleons cross better than caravels.
// a ship under sail makes the same slow way everywhere, on the open ocean, along the coasts and up the rivers
// (it used to race along at four times its ocean speed near land); the galleon's lines make it a little faster
function oceanMul(s, K) { return K && has(K, 'galleon') ? .31 : .25; }
function updShips(dt) {
  const day = hour() > 6.2 && hour() < 18;
  for (const s of S.ships) {
    if (s.sinking !== undefined) { s.sinking += dt; if (s.sinking > 5) s.remove = true; continue; }
    const K = s.k >= 0 ? S.kingdoms[s.k] : null;
    if (s.fadeOut) s.a = Math.max(0, s.a - dt * .15); else s.a = Math.min(1, s.a + dt * .5);
    s.cd -= dt;
    if (s.i < s.pts.length) {
      let dist = (s.type === 'fisher' ? 1 : GS) * oceanMul(s, K) * SHIP[s.type].speed * (s.type === 'fisher' ? 1 : 1.6) * (K && has(K, 'cartography') ? 1.1 : 1) * (K && has(K, 'astro') ? 1.2 : 1) * dt;
      while (dist > 0 && s.i < s.pts.length) {
        const [tx, ty] = s.pts[s.i], dx = tx - s.x, dy = ty - s.y, d = Math.hypot(dx, dy);
        if (Math.abs(dx) > .3) s.face = dx > 0 ? 1 : -1;
        if (d <= dist) { s.x = tx; s.y = ty; s.i++; dist -= d; } else { s.x += dx / d * dist; s.y += dy / d * dist; dist = 0; }
      }
      if (inView(s.x, s.y) && Math.random() < dt * 10) spawnP('wake', s.x - s.face * R(6, 10), s.y + R(1, 3), 0, 0, R(1.5, 3), [230, 240, 245]);
    } else if (!s.done) { s.done = true; const f = s.onArrive; s.onArrive = null; if (f) f(); }
    else shipBrain(s, K, dt, day);
    if (s.type === 'warship' && K) { warshipCombat(s, K, dt); if (s.station) keepStation(s); }
    if (s.type === 'pirate') { if (s.cruise && K && (s.task === 'cruise' || s.task === 'hunt') && !pirateRun(s, K)) warshipCombat(s, K, dt); else pirateGuns(s, dt); if (s.cruise && s.task === 'moored') cruiseHome(s); }
    else if (s.type !== 'warship') preyDefend(s, K, dt);
  }
  S.ships = S.ships.filter(s => !s.remove);
}
function shipBrain(s, K, dt, day) {
  if (!K || s.task !== 'moored') return;
  if (s.berth) { s.x += (s.berth[0] - s.x) * Math.min(1, dt); s.y += (s.berth[1] - s.y) * Math.min(1, dt); }
  s.wait -= dt; if (s.wait > 0) return;
  s.wait = R(8, 20);
  if (underAttack(K) || ((s.type === 'fisher' || s.type === 'merchant') && blockaded(K))) return;
  if (s.type === 'fisher') {
    if (!day) return;
    shipTrip(s, outTrip(s, 5, 15), 'out', () => { s.task = 'fishing'; s.done = true; setTimeoutSim(s, R(20, 45), () => goHome(s, () => { K.food += SI.i === 3 && tLat(K.fire.ty) > 45 ? 1 : 4; })); });
  } else if (s.type === 'merchant') {
    if (!day && Math.random() < .5) return;
    // a merchantman in a port that is wanted for passengers and the post keeps a regular service along the coast
    // between her trading voyages
    if (packetPorts(K).length && Math.random() < .45 && postRun(s, K)) return;
    if (Math.random() < .7 && tradeRun(s, K)) return;
    if (Math.random() < .75 && colonyVoyage(s, K)) return;
    const ports = S.buildings.filter(b => b.type === 'dock' && b.k !== K.id && b.progress >= 1 && !atWar(b.k, K.id) && !outlaw(kOf(b), K) && dockBerths(b).length);
    if (!ports.length) return;
    const p = pick(ports), O = kOf(p), pb = visitBerth(p), route = seaRoute(s.berth[2], s.berth[3], pb[2], pb[3]);
    if (!route) { s.wait = 90; return; }
    s.voy = { to: O.name, from: K.name, freight: pick(['bales of cloth', 'casks of wine', 'salt fish', 'iron tools', 'grain', 'timber', 'hides', 'olive oil']) };
    shipTrip(s, route, 'trade', () => {
      const g = 6 * (has(K, 'bank') ? 1.5 : 1); K.gold += g; O.gold += 4; O.food += 4; diffuse(K, O); diffuse(O, K); carryDisease(K, O, .06); carryDisease(O, K, .04);
      if (flavorCooldown <= 0 && Math.random() < .5) { flavorCooldown = R(60, 120); log(`The ${CV(K).adj} merchantman ${s.name} unloads ${pick(['silks and spices', 'barrels of wine', 'iron tools', 'bolts of linen', 'crates of books'])} at ${O.name}, and takes on ${pick(['sugar', 'cacao', 'tobacco', 'indigo', 'hides', 'coffee'])}.`, false, K); }
      s.task = 'in port'; s.done = true;
      setTimeoutSim(s, R(10, 20), () => { const back = route.slice().reverse(); s.voy = { to: K.name, from: O.name, freight: pick(['silks and spices', 'sugar', 'wine', 'dyestuffs', 'silver', 'cotton cloth', 'pepper']) }; shipTrip(s, back, 'home', () => { s.task = 'moored'; s.wait = R(30, 80); s.voy = null; }); });
    });
  } else if (s.type === 'warship') {
    if (Math.random() < .5) shipTrip(s, outTrip(s, 10, 28), 'patrol', () => { s.done = true; s.task = 'patrol'; setTimeoutSim(s, R(5, 15), () => goHome(s)); });
  }
}
// tiny timers that live on the ship (so they pause with the simulation)
function setTimeoutSim(s, t, f) { s.timerT = t; s.timerF = f; }
function tickShipTimers(dt) { for (const s of S.ships) if (s.timerF && s.sinking === undefined) { s.timerT -= dt; if (s.timerT <= 0) { const f = s.timerF; s.timerF = null; f(); } } }

// ---------- naval combat ----------
// pirates are everyone's enemy; otherwise any armed or trading ship of a crown at war with this one
function enemyShipsOf(K) {
  // to a pirate, every merchant sail is a prize; a man-of-war or a troopship full of soldiers he leaves well alone
  if (K.civ === 'pirate') return S.ships.filter(o => o.type !== 'pirate' && o.type !== 'warship' && o.type !== 'transport' && atSea(o));
  return S.ships.filter(o => o.sinking === undefined && !o.fadeOut && (o.type === 'pirate' || (o.k >= 0 && o.k !== K.id && o.type !== 'fisher' && o.type !== 'settlers' && atWar(o.k, K.id)))); }
function warshipCombat(s, K, dt) {
  if (s.sinking !== undefined || s.task === 'flee') return;
  s.scan = (s.scan || 0) - dt;
  if (s.scan <= 0 || (s.hunt && (s.hunt.sinking !== undefined || s.hunt.remove || s.hunt.fadeOut))) {
    s.scan = R(.8, 1.2);
    // pick a foe, preferring men-of-war and ships nobody else is engaging, so fleets pair off instead of piling on one
    const foes = enemyShipsOf(K), busy = new Map(); for (const o of S.ships) if (o !== s && o.hunt) busy.set(o.hunt, (busy.get(o.hunt) || 0) + 1);
    let best = null, bs = 1e9;
    for (const o of foes) { const d = Math.hypot(o.x - s.x, o.y - s.y); if (d > (s.task === 'hunt' ? 520 : 380)) continue; const sc = d + (o.type === 'warship' || o.type === 'pirate' ? 0 : 70) + (busy.get(o) || 0) * 55; if (sc < bs) { bs = sc; best = o; } }
    if (!best) { if (s.task === 'hunt' && s.cruise) { s.hunt = null; s.task = 'cruise'; cruiseNext(s); return; } if (s.task === 'hunt') { s.task = 'patrol'; s.hunt = null; s.done = true; s.pts = [[s.x, s.y]]; s.i = 1; setTimeoutSim(s, R(4, 10), () => goHome(s)); } return; }
    if (s.task !== 'hunt') {
      s.task = 'hunt'; s.timerF = null; s.side = Math.random() < .5 ? 1 : -1; s.rep = 0;
      if (flavorCooldown <= 0 || best.type === 'warship') { flavorCooldown = R(20, 40); log(K.civ === 'pirate' ? `A sail! The pirate ship ${s.name} out of ${K.name} gives chase to the ${best.k >= 0 && S.kingdoms[best.k] ? CV(S.kingdoms[best.k]).adj + ' ' : ''}${shipLabel(best)} ${best.name}.` : best.type === 'pirate' ? `The ${s.name} of ${K.name} gives chase to the pirate ship ${best.name}.` : `Sails on the horizon! The ${CV(K).adj} ${s.name} beats to quarters against the ${CV(kOf(best)).adj} ${shipLabel(best)} ${best.name}.`, false, K); }
    }
    s.hunt = best;
  }
  if (s.task !== 'hunt' || !s.hunt) return;
  const o = s.hunt, d = Math.hypot(o.x - s.x, o.y - s.y);
  // a shattered ship strikes for home
  if (s.hp <= 1 && SHIP[s.type].hp > 2 && !s.struck) { s.struck = true; s.task = 'flee'; s.hunt = null; log(`The battered ${s.name} breaks off the fight and limps for ${K.name}.`, false, K); goHome(s, () => { s.hp = SHIP[s.type].hp; s.struck = false; }); return; }
  s.rep = (s.rep || 0) - dt;
  if (s.rep <= 0) {
    if (d > 150) { s.rep = 3; if (seaLine([s.x, s.y], [o.x, o.y])) { s.pts = [[s.x, s.y], [o.x, o.y]]; s.i = 1; s.done = true; } else { const a = waterTileNear(s.x, s.y), b = waterTileNear(o.x, o.y); if (a && b) { const r = seaRoute(a[0], a[1], b[0], b[1]); if (r) { s.pts = r; s.i = 1; s.done = true; } else { s.hunt = null; s.scan = 0; } } } }
    else {
      // take station on the enemy's beam and wheel around it, guns bearing, instead of sailing straight at it
      s.rep = R(.7, 1.1);
      const a = Math.atan2(s.y - o.y, s.x - o.x) + .55 * s.side, rr = 58 + R(-6, 6), px = o.x + Math.cos(a) * rr, py = o.y + Math.sin(a) * rr * .85;
      if (seaLine([s.x, s.y], [px, py])) { s.pts = [[s.x, s.y], [px, py]]; s.i = 1; s.done = true; } else s.side = -s.side;
    }
  }
  if (d < 110 && d > 18 && s.cd <= 0) broadside(s, o, K);
}
function broadside(s, o, K) {
  const n = s.type === 'pirate' ? 2 : has(K, 'galleon') ? 4 : 3;
  s.cd = R(3.4, 4.8);
  for (let k = 0; k < n; k++) shots.push({ x: s.x + R(-6, 6), y: s.y - 3, tgt: o, kind: 'ball', from: s, sp: 95, delay: k * .22 });
  for (let k = 0; k < 10; k++) spawnP('puff', s.x + R(-7, 7), s.y - 2, R(-16, 16), R(-14, 4), R(.9, 1.8), [232, 232, 228]);
  spawnP('spark', s.x, s.y - 3, 0, 0, .15, [255, 220, 140]);
  Music.boom();
}
function pirateGuns(s, dt) {
  if (s.sinking !== undefined || s.cd > 0) return;
  let best = null, bd = 80; for (const o of S.ships) if (o.type !== 'pirate' && atSea(o)) { const d = Math.hypot(o.x - s.x, o.y - s.y); if (d < bd) { bd = d; best = o; } }
  if (best) broadside(s, best, null);
}
// a crown's men-of-war put to sea toward the enemy's ports, where they are likely to meet the enemy's fleet
function sortieFleet(K, foes) {
  const ws = S.ships.filter(w => w.k === K.id && w.type === 'warship' && w.task === 'moored' && w.berth && w.sinking === undefined); if (!ws.length) return;
  let best = null, bd = 1e9;
  for (const E of foes) for (const d of built(E, 'dock')) { const b = dockBerths(d)[0]; if (!b) continue; const dd = Math.hypot(b[0] - ws[0].x, b[1] - ws[0].y); if (dd < bd) { bd = dd; best = b; } }
  if (!best) return;
  for (const w of ws) {
    const r = seaRoute(w.berth[2], w.berth[3], best[2], best[3]); if (!r || r.length < 2) continue;
    const part = r.slice(0, Math.max(2, Math.ceil(r.length * R(.5, .8))));
    shipTrip(w, part, 'sortie', () => { w.done = true; w.task = 'patrol'; setTimeoutSim(w, R(40, 80), () => goHome(w)); });
  }
}

function updShots(dt) {
  for (const a of shots) {
    if (a.delay > 0) { a.delay -= dt; continue; }
    const t = a.tgt, gone = t.sinking !== undefined || t.state === 'board' || t.state === 'dead' || t.state === 'home' || t.hidden;
    const tx = t.x, ty = t.y - (t.pts ? 2 : 5), dx = tx - a.x, dy = ty - a.y, d = Math.hypot(dx, dy), sp = (a.sp || 120) * dt;
    if (d <= sp || gone) {
      a.done = true; if (gone) continue;
      if (t.pts) { // a ship
        if (Math.random() < .42) {
          t.hp -= 1; for (let k = 0; k < 6; k++) spawnP('chip', tx, ty, R(-10, 10), R(-16, -4), R(.3, .6), [120, 90, 60]);
          // a battered merchantman strikes rather than be sunk under her crew: she is taken as a prize
          if (t.hp <= 2 && a.from && a.from.type === 'pirate' && plunderable(t) && Math.random() < .8) { plunderShip(t, a.from); continue; }
          if (t.hp <= 2 && !t.prizeOf && prizeable(t, a.from) && Math.random() < .8 && takePrize(t, a.from)) continue;
          if (t.hp <= 0) sinkShip(t, a.from);
        }
        else for (let k = 0; k < 7; k++) spawnP('drop', tx + R(-12, 12), ty + R(2, 8), R(-6, 6), R(-24, -10), R(.4, .8), [220, 236, 250]);
      } else if (a.kind === 'ball' || Math.random() < (a.kind === 'musket' ? .45 : .4) * (t.inCover ? .45 : t.loose ? .7 : 1) * (t.ff !== undefined && t.rd && t.rd.relief && t.rd.relief.form ? .6 : 1)) {   // volleys at a rank across the field: many balls go wide, but a close-packed rank is hard to miss
        t.hp -= (a.kind === 'ball' ? 3 : a.kind === 'musket' ? 2.2 : 1.6) * (a.by ? expMul(a.by, t) : 1);   // a musket ball's wound is grave
        // and in a rank on the field, a man struck squarely is out of the fight at once, however strong he is
        if (t.ff !== undefined && t.hp > 0 && Math.random() < (a.kind === 'musket' ? .1 : .06)) t.hp = 0;
        if (a.kind === 'ball') for (let k = 0; k < 5; k++) spawnP('puff', tx, ty, R(-10, 10), R(-8, 2), R(.5, 1), [200, 190, 170]);
      }
      continue;
    }
    a.dx = dx / d; a.dy = dy / d; a.x += a.dx * sp; a.y += a.dy * sp;
  }
  shots = shots.filter(a => !a.done);
}

// ---------- land combat ----------
const fighting = r => (r.state === 'seek' || r.state === 'attack' || r.state === 'march' || r.state === 'siege') && !r.routed;
function awayVillagers() { const out = []; for (const r of raiders) if (r.v && r.state !== 'dead' && r.state !== 'home') out.push(r.v); for (const s of S.ships) if (s.cargo) for (const v of s.cargo) out.push(v); if (S.armies) for (const A of S.armies) for (const v of A.men) out.push(v); return out; }
function nearestOf(list, u, maxD) { let best = null, bd = maxD; for (const o of list) { const d = Math.hypot(o.x - u.x, o.y - u.y); if (d < bd) { bd = d; best = o; } } return best; }
// the nearest foe that is not already beset by others, so a battle spreads along the line instead of piling into one scrum
function pickFoe(u, list, maxD, eng) { let best = null, bs = 1e9; const W = !u.ranged && wallNear(u.x, u.y, maxD), wi = W && wallIn(W, u.x, u.y); for (const o of list) { const d = Math.hypot(o.x - u.x, o.y - u.y); if (d > maxD || (W && wallIn(W, o.x, o.y) !== wi)) continue; const sc = d + (eng.get(o) || 0) * 16 - (o === u.foe ? 10 : 0); if (sc < bs) { bs = sc; best = o; } } return best; }
function clash(x, y) { for (let k = 0; k < 4; k++) spawnP('spark', x, y - 6, R(-14, 14), R(-16, -4), .25, [255, 240, 200]); Music.clang(); }
function moveToward(u, x, y, dt, sp) {
  const dx = x - u.x, dy = y - u.y, d = Math.hypot(dx, dy); if (d < .8) return true;
  const st = Math.min(d, PACE * sp * dt * groundMul(u.x, u.y)), nx = u.x + dx / d * st, ny = u.y + dy / d * st;
  const ti = Math.floor(nx / T), tj = Math.floor(ny / T); if (blocked(ti, tj)) return false;
  // no one strides into a river: it is crossed at a bridge, or forded only where the pathfinder finds no better way
  const ni = idx(ti, tj); if (river[ni] && !isRoad(ni) && !river[idx(Math.floor(u.x / T), Math.floor(u.y / T))]) return false;
  u.x = nx; u.y = ny; u.step += st; if (Math.abs(dx) > .4) u.face = dx > 0 ? 1 : -1; return true;
}
function chase(u, tgt, dt) {
  const d = Math.hypot(tgt.x - u.x, tgt.y - u.y);
  // straight at him only when no wall stands between: else round by the road, through a gate (u.wallAware: pathFor heeds walls)
  if (d < 40 && !lineCrossesWall(u.x, u.y, tgt.x, tgt.y) && moveToward(u, tgt.x, tgt.y, dt, u.speed)) { u.path = []; return; }
  if (d < 40) u.wallAware = true;
  u.rep -= dt;
  if (u.rep <= 0 || !u.path || !u.path.length) { u.rep = 1.2; const tx = Math.floor(tgt.x / T), ty = Math.floor(tgt.y / T); u.path = pathFor(u, boxed((x, y) => Math.max(Math.abs(x - tx), Math.abs(y - ty)) <= 1, tx - 1, ty - 1, tx + 1, ty + 1)) || []; }
  stepPath(u, dt);
}
// walk to a formation slot: straight across open ground, by path around obstacles
function toSlot(u, x, y, dt, sp) {
  const d = Math.hypot(x - u.x, y - u.y); if (d < 1.5) return true;
  if (d < 70 && !lineCrossesWall(u.x, u.y, x, y) && moveToward(u, x, y, dt, sp)) { u.path = null; return false; }
  u.rep -= dt;
  const tx = Math.floor(x / T), ty = Math.floor(y / T), stale = !u.pathTo || Math.abs(u.pathTo[0] - tx) + Math.abs(u.pathTo[1] - ty) > 3;
  // re-plan only when the slot has moved, and back off when no way can be found
  if ((!u.path || !u.path.length || stale) && u.rep <= 0) { u.path = pathFor(u, boxed((a, b) => Math.abs(a - tx) <= 1 && Math.abs(b - ty) <= 1, tx - 1, ty - 1, tx + 1, ty + 1)) || []; u.pathTo = [tx, ty]; u.rep = u.path.length ? 1.5 : R(4, 7); }
  stepPath(u, dt, sp); return false;
}
const armsMul = K => (built(K, 'smithy').length ? 1.25 : 1) * (has(K, 'steel') ? 1.2 : 1) * (has(K, 'gun') ? 1.15 : 1) * (has(K, 'pike_shot') ? 1.12 : 1) * (has(K, 'flintlock') ? 1.12 : 1) * (has(K, 'standing') ? 1.1 : 1) * milMul(K);
// some of every army fight at range: arquebusiers where a crown has guns, crossbowmen where it doesn't, archers among the other peoples
const rangedKind = K => has(K, 'gun') ? (Math.random() < .4 ? 'musket' : null) : CV(K).european ? (Math.random() < .2 ? 'arrow' : null) : (Math.random() < .35 ? 'arrow' : null);
// one blow, shot or step of a fight; returns true while engaged
function engage(u, foe, dt, K, mul) {
  const d = Math.hypot(foe.x - u.x, foe.y - u.y);
  u.face = foe.x > u.x ? 1 : -1;
  const wall = acrossWall(u, foe);
  if (wall && !(u.ranged && d < 64)) { u.anim += dt * .2; return; }   // a wall between them: only shot can cross it
  if (u.ranged && (d > 15 || wall) && d < 72) {
    u.fireT = (u.fireT || R(0, 2)) - dt; u.anim += dt * .3;
    if (u.fireT <= 0) {
      u.fireT = u.ranged === 'musket' ? R(3, 4.5) : R(2, 3);
      const mx = u.x + u.face * 4, my = u.y - 6;
      shots.push({ x: mx, y: my, tgt: foe, kind: u.ranged, sp: u.ranged === 'musket' ? 200 : 120, by: u });
      if (u.ranged === 'musket') { for (let k = 0; k < 3; k++) spawnP('puff', mx, my, R(-6, 6), R(-8, 0), R(.5, .9), [232, 232, 228]); if (Math.random() < .3) Music.boom(); }
    }
    return;
  }
  if (d < 6) {
    u.anim += dt; u.fightT -= dt;
    if (u.fightT <= 0) { u.fightT = R(.9, 1.4); if (Math.random() < .52) { foe.hp -= R(1, 2.1) * mul * genMul(u, foe) * expMul(u, foe); clash((u.x + foe.x) / 2, (u.y + foe.y) / 2); } }
    return;
  }
  chase(u, foe, dt);
}
function battleOf(v) { if (v.inCover && (!v.guard || !S.raids.includes(v.guard))) v.inCover = false;
  return battleOf0(v); }
function battleOf0(v) { if (v.guard && S.raids.includes(v.guard)) return v.guard; v.guard = S.raids.find(r => r.def === v.k && r.sighted) || null; return v.guard; }
function updDefender(v, dt) { const px = v.x, py = v.y; updDefender0(v, dt); if (v.state === 'defend') wallBlock(v, px, py); }
function updDefender0(v, dt) {
  const rd = battleOf(v);
  if (!rd || !rd.sighted) { v.guard = null; v.slot = undefined; idle(v, R(1, 3)); return; }
  const K = kOf(v), D = S.kingdoms[rd.def];
  if (v.hp <= 2) {
    if (rd.revolt && rd.keepBroken) { K.graves++; removeVillager(v); return; }   // there is nowhere left to hide
    v.wounded = true; v.guard = null;
    if (Math.random() < (rd.savage ? .55 : .12)) { K.graves++; log(`${fullName(v)} fell defending ${D.name}. ${hasT(v, 'Brave') ? 'They never took a step back.' : 'They will be remembered.'}`, true, K); removeVillager(v); return; }
    if (Math.random() < .4) log(`${fullName(v)} was wounded and carried from the field.`, false, K);
    event(v, `was wounded defending ${D.name}`); goRefuge(v); return;
  }
  // a coward runs once in a fight: once gone he is not called back to the line, nor told of twice
  if (hasT(v, 'Craven') && Math.random() < dt * .01 && !(rd.nerve && rd.nerve.includes(v.id))) { (rd.nerve || (rd.nerve = [])).push(v.id); log(`${fullName(v)} lost their nerve and fled the line.`, false, K); v.guard = null; goRefuge(v); return; }
  if (rd.nerve && rd.nerve.includes(v.id)) { v.guard = null; goRefuge(v); return; }
  if (rd.urban) return guerrilla(v, rd, dt, K);
  if (v.slot === undefined) { v.slot = rd.slots++; if (v.ranged === undefined) v.ranged = v.role === 'soldier' || pirateHand(v) ? rangedKind(K) : null; } // townsfolk who take up arms fight with what is to hand
  const foe = pickFoe(v, rd.live, v.ranged ? 66 : 54, rd.engD) || (rd.live.some(r => r.state === 'attack') ? nearestOf(rd.live.filter(r => r.state === 'attack'), v, 1e9) : null);
  if (foe) { v.foe = foe; rd.engDn.set(foe, (rd.engDn.get(foe) || 0) + 1); engage(v, foe, dt, K, armsMul(K) * fightMul(v)); return; }
  v.foe = null;
  // in a rising there is no battle line: the masters hunt the rebels down through the streets
  if (rd.revolt) { const f = nearestOf(rd.live, v, 1e9); if (f) { toSlot(v, f.x, f.y, dt, (v.speed || 12) * 1.05); v.anim = (v.anim || 0) + dt; return; } }
  // hold a place in the battle line, facing the enemy: musketeers and archers in the front rank
  const [x, y] = lineSlot(rd, v.slot, !!v.ranged);
  if (toSlot(v, x, y, dt, v.speed)) v.face = rd.fx > 0 ? 1 : -1;
}
function lineSlot(rd, j, front) {
  if (!rd.rally) {
    const D = S.kingdoms[rd.def], [ox, oy] = rd.from, gx = D.fire.tx + .5, gy = D.fire.ty + 1, dx = ox - gx, dy = oy - gy, d = Math.hypot(dx, dy) || 1;
    rd.fx = dx / d; rd.fy = dy / d;
    const out = wallUp(D) ? wallRAt(D, Math.atan2(rd.fy, rd.fx)) - 2 : 7;   // behind the wall, where there is one, else a few tiles out from the keep toward the enemy
    let rx = gx + rd.fx * out, ry = gy + rd.fy * out;
    for (let k = 0, st = wallUp(D) ? -1 : 1; k < 6 && blocked(Math.round(rx), Math.round(ry)); k++) { rx += rd.fx * st; ry += rd.fy * st; }
    rd.rally = [rx * T, ry * T];
  }
  const cols = 12, rank = Math.floor(j / cols) + (front ? 0 : 1), file = (j % cols) - (cols - 1) / 2;
  return [rd.rally[0] - rd.fy * file * 3.5 - rd.fx * rank * 4, rd.rally[1] + rd.fx * file * 3.5 - rd.fy * rank * 4];
}
// a crown's soldiers in a town they mean to hold sack it: they strip the houses and the church of what can be carried,
// and fire only a few (in drink, in spite, or to smoke out a defender). Raiders, pirates and savage wars burn what they rob.
const sacking = rd => !!(rd && rd.war && !rd.savage && !rd.revolt && rd.kind !== 'pirate');
function pickRaidTarget(r) {
  const D = r.rd ? r.rd.def : -1;
  // in a crown's war a building already sacked is passed over: the soldiers move on to the next house worth stripping
  const sack = sacking(r.rd);
  const c = S.buildings.filter(b => b.k === D && b.progress >= 1 && b.hp > 0 && b.type !== 'well' && b.type !== 'fortress' && b.type !== 'fort' && !(sack && b.sackedAt !== undefined && S.t - b.sackedAt < 2));
  if (!c.length) return null;
  c.sort((a, b) => Math.hypot(a.tx * T - r.x, a.ty * T - r.y) - Math.hypot(b.tx * T - r.x, b.ty * T - r.y));
  return c[Math.floor(Math.random() * Math.min(3, c.length))];
}
// the citadel: when the town's defenders are beaten in the streets, its last soldiers and its notables hold out in the
// keep, and a town is not taken until its keep is (a lower town can be sacked while the castle above it holds)
const STONE_KEEP = new Set(['fort', 'castle', 'chateau', 'brickfort', 'palace', 'pyramid']);
function citadelHolds(rd) { return !!(rd && rd.war && !rd.revolt && !rd.savage && rd.kind !== 'pirate' && !rd.keepTaken); }
function stormCitadel(r, rd, dt) {
  if (!citadelHolds(rd) || !rd.arrived || r.routed) return false;
  if ((rd.defs || []).some(v => v.hp > 0 && !v.hidden && !v.wounded && S.villagers.includes(v))) return false;   // the streets first
  const D = S.kingdoms[rd.def], A = S.kingdoms[rd.att]; if (!D || !A) return false;
  // most of the army turns on the keep; the rest go on plundering the lower town
  if (r.keepMan === undefined) r.keepMan = Math.random() < .65;
  if (!r.keepMan) return false;
  const k = keepRect(D), kx = (k.tx + 1.5) * T, ky = (k.ty + 3) * T + 3;
  if (rd.keepHp === undefined) {
    const C = CV(D), stone = STONE_KEEP.has(C.keep);
    rd.keepHp = rd.keepMax = (stone ? 45 : 18) + Math.min(40, D.pop * .25);
    log(`The ${CV(A).adj} ${rd.gen ? 'under ' + rd.gen : 'army'} has the streets of ${D.name}, but the last of its defenders hold out in the ${keepWord(D)}. The ${CV(A).soldier}s set about storming it.`, true, D);
  }
  if (Math.hypot(r.x - kx, r.y - ky) > 14) { r.target = null; toSlot(r, kx + R(-10, 10), ky + R(-2, 6), dt, r.speed); r.anim += dt; return true; }
  r.path = null; r.anim += dt; r.face = kx > r.x ? 1 : -1;
  // a battery brought up breaks the gate far sooner than axes and a ram
  rd.keepHp -= dt * .035 * (has(A, 'gun') ? 2 : 1) * (rd.gen ? 1.5 : 1);
  if (Math.random() < dt * .8) clash(kx + R(-7, 7), ky - 3);
  if (has(A, 'gun') && Math.random() < dt * .15) for (let q = 0; q < 4; q++) spawnP('puff', kx + R(-6, 6), ky - 8, R(-6, 6), R(-10, -2), R(.5, 1), [200, 196, 186]);
  if (rd.keepHp <= 0) {
    rd.keepTaken = true;
    log(`The ${keepWord(D)} of ${D.name} is stormed! Its gate broken, the last of the ${CV(D).adj} ${CV(D).soldier}s lay down their arms.`, true, D);
    for (const q of rd.raiders) q.keepMan = false;
  }
  return true;
}
const keepWord = D => ({ fort: 'citadel', castle: 'castle', chateau: 'château', brickfort: 'citadel', palace: 'palace', pyramid: 'temple', palisade: 'stockade', mound: 'mound-top hall' })[CV(D).keep] || 'citadel';
// is a point on screen (or just off it)? men are never seen to jump: shortcuts are taken only out of sight
const inCamView = (x, y, m = 40) => typeof cam !== 'undefined' && x > cam.x - m && x < cam.x + VW + m && y > cam.y - m && y < cam.y + VH + m;
// a prisoner led into the town he failed to take: through its gates to the door of its keep, and in
function captiveWalk(r, dt) {
  const D = S.kingdoms[r.captive];
  const inside = () => { r.hidden = true; r.state = 'dead'; r.path = null; };
  if (!D || D.abandoned) { if (!inCamView(r.x, r.y)) inside(); else if (!r.path) walkOutOfSight(r); if (r.path) stepPath(r, dt, GS * r.speed * .7); return; }
  const k = keepRect(D), gx = Math.floor(k.tx + k.w / 2), gy = k.ty + k.h;
  if (!r.path) {
    if ((r.homeRep = (r.homeRep || 0) - dt) > 0) return;
    r.wallAware = true; r.pfT = 0; r.path = pathOpenGates(r, boxed((x, y) => Math.hypot(x - gx, y - gy) < 2, gx - 2, gy - 2, gx + 2, gy + 2), [D]);
    if (!r.path) { r.homeRep = R(3, 6); if (!inCamView(r.x, r.y)) inside(); return; }
    if (!r.path.length) return inside();
  }
  if (stepPath(r, dt, GS * r.speed * .7)) inside();
}
// a path for a man to a spot just out of the camera's view, the nearest way first (see the flight home above)
function walkOutOfSight(u) {
  const x0 = cam.x - 48, x1 = cam.x + VW + 48, y0 = cam.y - 48, y1 = cam.y + VH + 48, tx = u.x / T, ty = u.y / T;
  const opts = [[x0 / T, ty], [x1 / T, ty], [tx, y0 / T], [tx, y1 / T]].sort((a, b) => Math.hypot(a[0] - tx, a[1] - ty) - Math.hypot(b[0] - tx, b[1] - ty));
  for (const [ex, ey] of opts) {
    const gx = Math.round(ex), gy = Math.round(ey); if (!inB(gx, gy)) continue;
    u.pfT = 0; const p = pathFor(u, boxed((x, y) => !inCamView(x * T, y * T, 40), gx - 12, gy - 12, gx + 12, gy + 12));
    if (p && p.length) { u.path = p; u.stage = true; u.homeFails = 0; return true; }
  }
  return false;
}
function restoreSoldier(v, wounded, hpLeft, at) {
  // he is where his figure stands (or at the quay his ship came in to); only a man nowhere to be seen is set down at
  // his town's gate, and not in sight of anyone
  const body = raiders.find(r => r.v === v && r.state !== 'aboard' && r.state !== 'board' && r.state !== 'dead');
  if (at) { v.x = at[0]; v.y = at[1]; } else if (body) { v.x = body.x; v.y = body.y; }
  if (v.army && armyRejoin(v, wounded)) { v.hp = Math.max(3, Math.min(v.maxhp, hpLeft)); return; }   // armies.js: back to its field army
  const K = S.kingdoms[v.k];
  if (!at && !body) { const g = gatePos(K); if (!inCamView(g[0], g[1]) || v.x === undefined) { [v.x, v.y] = g; v.x += R(-6, 6); v.y += R(0, 4); } }
  v.hp = Math.max(3, Math.min(v.maxhp, hpLeft)); v.wounded = !!wounded; v.hidden = false; v.lying = false; v.path = []; v.state = 'idle'; v.timer = R(1, 4); v.guard = null; v.slot = undefined;
  if (!S.villagers.includes(v)) S.villagers.push(v);
}
// where men going aboard at a dock stand to step onto the ship: open ground beside the dock, nearest her berth
function quaySpot(dock, b) {
  let best = null, bd = 1e9; const cx = dock.tx + dock.w / 2, cy = dock.ty + dock.h / 2;
  for (let y = Math.floor(cy) - 4; y <= Math.ceil(cy) + 4; y++) for (let x = Math.floor(cx) - 4; x <= Math.ceil(cx) + 4; x++) {
    if (!inB(x, y) || !isLand(x, y) || blocked(x, y)) continue;
    const d = Math.hypot(x * T + 4 - b[0], y * T + 4 - b[1]); if (d < bd) { bd = d; best = [x * T + 4, y * T + 4]; }
  }
  return best || gatePos(S.kingdoms[dock.k]);
}
function updRaider(r, dt) { const px = r.x, py = r.y; updRaider0(r, dt); if (r.state !== 'board' && r.state !== 'aboard' && r.state !== 'dead' && r.state !== 'home') wallBlock(r, px, py); }
function updRaider0(r, dt) {
  const rd = r.rd && S.raids.includes(r.rd) ? r.rd : null;
  if (r.state === 'embark') {   // marching down to the troop ship at the quay
    if (toSlot(r, r.ex, r.ey, dt, GS * r.speed * .8) || Math.hypot(r.x - r.ex, r.y - r.ey) < 5) { r.state = 'aboard'; r.path = null; }
    else r.anim = (r.anim || 0) + dt;
    return;
  }
  if (r.state === 'board' || r.state === 'aboard' || r.state === 'home' || r.state === 'dead') return;
  r.t = (r.t || 0) + dt;
  // a fleeing man cut down again does not get up a second time
  if (r.hp <= 0 && r.routed && r.state === 'flee') { r.state = 'dead'; fallAt(r); if (r.v) { const A = S.kingdoms[r.v.k]; if (A) A.graves++; } return; }
  if (r.hp <= 0 && !r.routed) {
    r.routed = true; r.state = 'flee'; r.path = null; if (rd) rd.routed++;
    r.hp = Math.max(r.hp, 1);   // a man who gets away is wounded, not dead on his feet
    if (r.v && Math.random() < (rd && rd.savage ? .8 : r.landWar ? .7 : .45)) { r.state = 'dead'; fallAt(r); const A = S.kingdoms[r.v.k]; A.graves++; if (Math.random() < .5) log(`${fullName(r.v)} of ${A.name} fell in battle${rd ? (rd.relief && rd.relief.engaged && !rd.arrived ? ` near ${rd.relief.where}` : ` at ${S.kingdoms[rd.def].name}`) : ''}.`, true, A); return; }
  }
  const ti = Math.floor(r.x / T), tj = Math.floor(r.y / T);
  if (inB(ti, tj) && occ[idx(ti, tj)] === 4) for (const f of S.farms) if (ti >= f.tx && ti < f.tx + f.w && tj >= f.ty && tj < f.ty + f.h && f.state !== 'bare' && f.k !== r.k) { f.state = 'bare'; f.g = 0; }
  if (r.state !== 'flee' && rd) {
    // in a field battle the army fights the enemy's host where it stands, not the town
    const ff = fieldFoes(rd, r);
    if (ff && ff.length) { r.state = 'seek'; if (!rd.relief.eng0) rd.relief.eng0 = rd.relief.eng1 = new Map(); fieldStep(r, rd.relief, 'a', ff, dt, r.k >= 0 ? S.kingdoms[r.k] : null); return; }
    const foe = pickFoe(r, rd.defs, r.state === 'march' ? 40 : r.ranged ? 66 : 54, rd.engA);
    if (foe) { r.foe = foe; rd.engAn.set(foe, (rd.engAn.get(foe) || 0) + 1); const A = r.k >= 0 ? S.kingdoms[r.k] : null; engage(r, foe, dt, A, (A ? armsMul(A) : 1.1) * (r.v ? fightMul(r.v) : 1)); if (r.state === 'march') r.state = 'seek'; return; }
    r.foe = null;
    // rebels hunt their masters down before they think of loot
    if (wallStops(r, rd, dt)) return;
    if (rd.savage && slaughter(r, rd, dt)) return;
    if (r.rebel && (r.state === 'seek' || r.state === 'attack') && rebelHunt(r, rd, dt)) return;
  }
  if (r.bFoe && banditFight(r, dt)) return;   // robbers met on the road (highroads.js)
  switch (r.state) {
    case 'march': {
      if (!rd) { r.state = 'flee'; r.path = null; break; }
      const D = S.kingdoms[rd.def], gx = D.fire.tx, gy = D.fire.ty - 1, L = rd.marchers[0];
      if (L === r) {
        // the column's head picks the road; everyone else keeps their place in the ranks behind
        r.rep -= dt;
        if (!r.path && r.rep <= 0) { r.path = marchPath(r, rd, boxed((x, y) => Math.hypot(x - gx, y - gy) < 9, gx - 9, gy - 9, gx + 9, gy + 9)) || []; if (!r.path.length) { r.state = 'flee'; r.path = null; rd.noRoad = true; } }
        // an enemy fort's zone of control slows the whole column to a crawl
        if (r.path && stepPath(r, dt, (rd.colSp = r.speed * .6 * fortSlow(r.x, r.y, S.kingdoms[r.k].civ)))) { r.path = null; if (Math.hypot(r.x / T - gx, r.y / T - gy) < 14) rd.arrived = true; }   // a stage of the road ends short of the town: the next is found
        // a column that has made no headway for a while (a blocked road, a jam in its own files) re-forms and re-plans
        if (r.path && r.path.length) { const pr = rd.prog || (rd.prog = { x: r.x, y: r.y, t: 0 }); pr.t += dt; if (Math.hypot(r.x - pr.x, r.y - pr.y) > 16) { pr.x = r.x; pr.y = r.y; pr.t = 0; } else if (pr.t > 20) { rd.col = null; r.path = null; r.rep = 0; pr.t = 0; } }
        const C = rd.col || (rd.col = { x: r.x, y: r.y, trail: [], men: rd.marchers, guns: 0, path: null });
        C.x = r.x; C.y = r.y; C.men = rd.marchers; C.path = r.path; trailPush(C);
      } else if (L && rd.col) {
        // everyone else keeps his place in the column of threes, on the very road the head has trodden
        const j = rd.marchers.indexOf(r) - 1, [sx, sy, f] = marchSlot(rd.col, j + COL_FILES), d = Math.hypot(sx - r.x, sy - r.y);
        if (d < 5) { const st = Math.min(d, PACE * GS * r.speed * dt); if (d > .01) { r.x += (sx - r.x) / d * st; r.y += (sy - r.y) / d * st; } r.face = f; r.anim = (r.anim || 0) + dt; } else toSlot(r, sx, sy, dt, Math.min((rd.colSp || GS * r.speed) * 1.25, GS * r.speed));   /* closing up the column at the double, no faster */
      }
      if (rd.arrived) { r.state = 'seek'; r.path = null; }
      break;
    }
    case 'seek': {
      if (r.field || (!r.target && !r.burnt && Math.random() < .4 && (r.field = enemyField(r, rd)))) { burnField(r, dt); break; }
      if (stormCitadel(r, rd, dt)) break;
      if (!r.target || r.target.progress < 1 || !S.buildings.includes(r.target)) { r.target = pickRaidTarget(r); r.path = null; if (!r.target) { if (citadelHolds(rd) && rd.keepHp !== undefined) { r.keepMan = true; break; } r.state = 'flee'; break; } }
      if (!r.path) { const t = r.target; r.path = pathFor(r, adjRect(t.tx, t.ty, t.w, t.h)); if (!r.path) { r.target = null; if (++r.fails > 3) r.state = 'flee'; break; } }
      if (stepPath(r, dt)) { r.state = 'attack'; r.path = null; }
      break;
    }
    case 'attack': {
      const t = r.target; if (!t || t.progress < 1) { r.state = 'seek'; r.target = null; break; }
      faceTo(r, (t.tx + t.w / 2) * T); r.anim += dt;
      if (r.torchFor !== t) { r.torchFor = t; r.torch = !sacking(rd) || Math.random() < .12; r.sackT = 0; }
      if (r.torch) { t.fire = Math.min(1, t.fire + dt * .18); t.hp -= dt * 1.1; r.loot += dt * .05; }
      else { r.loot += dt * .05; r.sackT += dt; t.hp -= dt * .08; if (r.sackT > R(18, 30)) { t.sackedAt = S.t; r.target = null; r.state = 'seek'; r.path = null; } }
      if (r.loot > 1.6 && Math.random() < dt * .08) { r.state = 'flee'; r.laden = true; r.path = null; }   // off back to the ships or the road home with his plunder, not in flight
      break;
    }
    case 'flee': {
      if (r.rebel) { rebelFlee(r, rd, dt); break; }
      // stranded, his ship gone, beaten back: there is no beach to fall back to, and he gives himself up
      if (r.captive === undefined && !r.landWar && rd && rd.stranded && !rd.ship && rd.att >= 0) {
        if (!rd.yielded) { rd.yielded = true; const A = S.kingdoms[rd.att], D = S.kingdoms[rd.def]; if (A && D) log(`With no ship to carry them off, the ${folk(A)} before ${D.name} lay down their arms, and are marched into the town as prisoners.`, true, D); }
        r.captive = rd.def; r.path = null; r.homeRep = 0; r.routed = true; if (r.v) event(r.v, `was taken prisoner at ${S.kingdoms[rd.def].name}`); }
      if (r.captive !== undefined) { captiveWalk(r, dt); break; }
      const land = r.landWar;
      // he walks home: he is only spirited there if no road can be found after several tries, or he is stuck fast
      const goHome = (why) => {
        // never spirited away in plain sight: a man who cannot find his way first walks out of view, and only then
        // is counted home (or aboard); one with nowhere at all to walk waits, and looks again
        if (why !== 'arrived' && why !== 'empty' && inCamView(r.x, r.y)) { if (!walkOutOfSight(r)) { r.homeRep = R(3, 6); r.path = null; } return; }
        r.homeWhy = why; r.state = land ? 'home' : 'board'; if (land && r.v) restoreSoldier(r.v, r.routed, r.hp);
      };
      if (!r.path) {
        if ((r.homeRep = (r.homeRep || 0) - dt) > 0) break;
        r.wallAware = true;   // falling back: round the walls, not into them
        // back to his army's camp only if the army will take him back (whole, and of the same crown); else to his town
        const FA = r.v && typeof armyById === 'function' ? armyById(r.v.army) : null, Kv = r.v && S.kingdoms[r.v.k], camp = FA && !r.routed && Kv && Kv.civ === FA.civ ? armyTile(FA) : null;
        if (land) { const A = Kv || S.kingdoms[r.k], [gx, gy] = camp || [A.fire.tx, A.fire.ty - 1]; r.path = pathOpenGates(r, boxed((x, y) => Math.hypot(x - gx, y - gy) < 3, gx - 3, gy - 3, gx + 3, gy + 3), S.kingdoms.filter(K => K.walls && K.civ === A.civ)); }   // his own gates open to him
        else { const [lx, ly] = r.land; r.path = pathFor(r, atTile(lx, ly)); }
        if (!r.path && land) {
          // too far for one search: walk a stage of the way toward home, and look again from there
          const A = Kv || S.kingdoms[r.k], [hx, hy] = camp || [A.fire.tx, A.fire.ty - 1], sx = r.x / T, sy = r.y / T, dd = Math.hypot(hx - sx, hy - sy);
          if (dd > 50) for (const f of [.35, .25, .15]) { const wx = Math.round(sx + (hx - sx) * f), wy = Math.round(sy + (hy - sy) * f); if (!inB(wx, wy) || tile[idx(wx, wy)] < 2) continue; r.pfT = 0; const p = pathOpenGates(r, boxed((x, y) => Math.hypot(x - wx, y - wy) < 4, wx - 4, wy - 4, wx + 4, wy + 4), S.kingdoms.filter(K => K.walls && K.civ === A.civ)); if (p && p.length) { r.path = p; r.stage = true; break; } }
        }
        if (!r.path) { r.path = null; r.homeRep = R(4, 8); if ((r.homeFails = (r.homeFails || 0) + 1) > (inCamView(r.x, r.y) ? 25 : 5)) goHome('nopath'); break; }   // the search rests a while after a failure: try again later
        if (!r.path.length) { goHome('empty'); break; }
        r.stuckT = 0;
      }
      const hx = r.x, hy = r.y, arrivedHome = stepPath(r, dt, GS * r.speed * (r.routed ? 1.08 : 1));
      r.stuckT = Math.hypot(r.x - hx, r.y - hy) < .05 ? (r.stuckT || 0) + dt : 0;
      if (arrivedHome && r.stage) { r.stage = false; r.path = null; r.homeFails = 0; break; }   // a stage of the road walked: plan the next
      if (arrivedHome || r.stuckT > 40) goHome(arrivedHome ? 'arrived' : 'stuck');
      break;
    }
  }
}
// soldiers on the same side shoulder each other apart, so a battle is two lines and a scatter of duels rather than one knot
function spread(units) {
  // a column on the march keeps its own spacing (marchSlot): jostling it only shoves the head back into the files
  units = units.filter(u => u.state !== 'march');
  for (let a = 0; a < units.length; a++) for (let b = a + 1; b < units.length; b++) {
    const u = units[a], w = units[b], dx = w.x - u.x, dy = w.y - u.y, d2 = dx * dx + dy * dy; if (d2 > 20 || d2 < .01) continue;
    const d = Math.sqrt(d2), p = (4.5 - d) * .25, px = dx / d * p, py = dy / d * p;
    if (!blocked(Math.floor((u.x - px) / T), Math.floor((u.y - py) / T))) { u.x -= px; u.y -= py; }
    if (!blocked(Math.floor((w.x + px) / T), Math.floor((w.y + py) / T))) { w.x += px; w.y += py; }
  }
}
// raiders put the enemy's standing crops to the torch: hunger is a weapon
function enemyField(r, rd) { if (!rd) return null; const fs = S.farms.filter(f => f.k === rd.def && (f.state === 'growing' || f.state === 'ripe') && Math.hypot(f.tx * T - r.x, f.ty * T - r.y) < 200); return fs.length ? nearestOf(fs.map(f => ({ f, x: f.tx * T + 12, y: f.ty * T + 8 })), r, 1e9).f : null; }
function burnField(r, dt) {
  const f = r.field; if (!S.farms.includes(f) || f.state === 'bare') { r.field = null; r.path = null; return; }
  if (!r.path) { r.path = pathFor(r, adjRect(f.tx, f.ty, f.w, f.h)); if (!r.path) { r.field = null; r.burnt = true; return; } }
  if (!stepPath(r, dt)) return;
  r.anim += dt; r.burnT = (r.burnT || 0) + dt;
  if (Math.random() < dt * 4) spawnP('smoke', f.tx * T + R(0, 24), f.ty * T + R(0, 16), R(-4, 4), R(-10, -4), R(1.5, 3), [70, 64, 58]);
  if (r.burnT > 3) { f.state = 'bare'; f.g = 0; f.left = 0; f.burnt = dayNum(); r.field = null; r.path = null; r.burnT = 0; r.burnt = true; const D = S.kingdoms[f.k]; if (D && Math.random() < .3) log(`Raiders set fire to the ${f.crop} fields of ${D.name}.`, true, D); }
}
function ruin(b) {
  const K = kOf(b);
  b.progress = .3; b.charred = true; b.fire = 0; b.hp = BT[b.type].hp; b.ship = null;
  for (const v of S.villagers) if (v.hidden && v.home === b && (v.state === 'sleep' || v.state === 'shelter')) { v.hidden = false; [v.x, v.y] = [b.tx * T + 8, (b.ty + 2) * T + 4]; idle(v, 1); }
  log(`The ${label(K, b.type)} ${dirWord(b.tx - K.fire.tx, b.ty - K.fire.ty)} of ${K.name} burned to the ground.`, true, K);
  for (let k = 0; k < 14; k++) spawnP('smoke', b.tx * T + R(0, b.w * T), b.ty * T + R(0, b.h * T), R(-4, 4), R(-10, -4), R(2, 4), [60, 56, 54]);
}

// ---------- wars between crowns ----------
// A war is fought crown against crown: every town of each side can march, sail, muster or be attacked,
// and several battles run at once. S.raids holds the battles under way; S.wars the wars.
const soldiersOf = K => S.villagers.filter(v => v.k === K.id && v.role === 'soldier' && !v.wounded && v.state !== 'defend');
const MARCH = 150 * GS; // the farthest an army marches overland, in tiles
// can A's ships reach water near D?
function sameSea(A, D) { const b = built(A, 'dock').map(d => dockBerths(d)[0]).find(Boolean); if (!b) return false; const c = wComp[idx(b[2], b[3])]; return landingFor(D).some(s => wComp[idx(s[0] + s[2], s[1] + s[3])] === c); }
const warOf = (a, b) => S.wars.find(w => (w.a === a && w.b === b) || (w.a === b && w.b === a));
const warName = w => `${CIV[w.a].adj}–${CIV[w.b].adj} War`;

// ---------- alliances: crowns bound to come to each other's defence
// the standing treaties of 1492: Windsor (England and Portugal), the Habsburg house compact, the Pope and the Catholic Monarchs
const ALLY_SEED = [['british', 'portuguese', 'the Treaty of Windsor'], ['austrian', 'hre', 'the Habsburg house compact'], ['papal', 'spanish', 'a holy league'], ['austrian', 'spanish', 'a Habsburg marriage']];
const allied = (a, b) => (S.pacts || []).some(p => (p.a === a && p.b === b) || (p.a === b && p.b === a));
const alliesOf = c => (S.pacts || []).filter(p => p.a === c || p.b === c).map(p => p.a === c ? p.b : p.a).filter(o => S.kingdoms.some(K => K.civ === o));
const crownName = c => CIV[c].crown;
function alliancesDaily() {
  const civs = [...new Set(S.kingdoms.map(K => K.civ))].filter(c => c !== 'maroon' && c !== 'pirate');
  if (!S.pacts) S.pacts = ALLY_SEED.filter(([a, b]) => civs.includes(a) && civs.includes(b)).map(([a, b, name]) => ({ a, b, name, since: 0 }));
  // treaties lapse when a crown is gone, or now and then when old friends have drifted into rivalry
  for (const p of S.pacts.slice()) {
    const gone = !civs.includes(p.a) || !civs.includes(p.b), sour = rivalry(p.a, p.b) >= 2 && Math.random() < .08;
    if (gone || sour || (dayNum() - p.since > 30 && Math.random() < .015)) { S.pacts.splice(S.pacts.indexOf(p), 1); if (!gone) log(`The alliance between ${crownName(p.a)} and ${crownName(p.b)} has lapsed.`, false); }
  }
  // two crowns facing the same enemy make common cause
  if (Math.random() > .1 || S.pacts.length >= 10) return;
  const opts = [];
  for (const a of civs) for (const b of civs) {
    if (a >= b || allied(a, b) || warOf(a, b) || rivalry(a, b) > 1.6 || casusBelli(a, b) && rivalry(a, b) > 1.2) continue;
    if (alliesOf(a).length >= 2 || alliesOf(b).length >= 2) continue;
    if (CIV[a].european !== CIV[b].european && Math.random() < .7) continue;
    if (relEra() && faithCamp(a) && faithCamp(b) && faithCamp(a) !== faithCamp(b) && Math.random() < .75) continue;   // allies of one faith
    for (const c of civs) {
      if (c === a || c === b || allied(a, c) || allied(b, c) || !casusBelli(a, c) || !casusBelli(b, c)) continue;
      const fear = (rivalry(a, c) + rivalry(b, c)) * (warOf(a, c) || warOf(b, c) ? 2 : 1) * S.kingdoms.filter(K => K.civ === c).reduce((s, K) => s + K.pop, 0) / 100;
      opts.push([fear, a, b, c]);
    }
  }
  if (!opts.length) return;
  let tot = 0; for (const o of opts) tot += o[0]; let r = Math.random() * tot, ch = opts[0]; for (const o of opts) { r -= o[0]; if (r <= 0) { ch = o; break; } }
  const [, a, b, c] = ch;
  S.pacts.push({ a, b, against: c, since: dayNum(), name: 'a defensive alliance' });
  const K = S.kingdoms.find(k => k.civ === a);
  log(`ALLIANCE: ${capFirst(crownName(a))} and ${crownName(b)} sign a defensive alliance against ${crownName(c)}.`, true, K);
}
// when war breaks out, the defender's allies are bound to join it, and the attacker's may
function callAllies(w) {
  const join = (ally, friend, foe, bound) => {
    if (warOf(ally, foe) || allied(ally, foe) || ally === foe) return;
    if (!bound && (!casusBelli(ally, foe) || Math.random() > .45)) return;
    const j = { id: (S.warSeq = (S.warSeq || 0) + 1), a: ally, b: foe, joint: w.id, cause: `its alliance with ${crownName(friend)}`, start: dayNum(), until: w.until, wins: { [ally]: 0, [foe]: 0 }, battles: 0, next: R(25, 50), sortie: R(10, 30), goal: 'land', need: null };
    S.wars.push(j);
    log(`${capFirst(crownName(ally))} honours ${bound ? 'its alliance' : 'its treaty'} with ${crownName(friend)} and declares war on ${crownName(foe)}!`, true, S.kingdoms.find(k => k.civ === ally));
    for (const K of S.kingdoms.filter(k => k.civ === ally)) sortieFleet(K, S.kingdoms.filter(k => k.civ === foe));
  };
  for (const c of alliesOf(w.b)) join(c, w.b, w.a, true);
  for (const c of alliesOf(w.a)) join(c, w.a, w.b, false);
}
// everyone fighting on each side of a war, allies included
function warCoalition(w) {
  const root = w.joint ? S.wars.find(x => x.id === w.joint) || w : w, A = new Set([root.a]), B = new Set([root.b]);
  for (const x of S.wars) if (x.joint === root.id) { if (B.has(x.b) || x.b === root.b) A.add(x.a); else B.add(x.a); }
  return { root, A: [...A], B: [...B] };
}
const capFirst = s => s[0].toUpperCase() + s.slice(1);
const plural = (n, w) => `${n} ${n === 1 ? w : /man$/.test(w) && !/(German|Ottoman|Roman)$/.test(w) ? w.slice(0, -3) + 'men' : w === 'townsperson' ? 'townsfolk' : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : w + 's'}`;
const landCache = new Map();
function landingFor(D) {
  const sx = D.fire.tx, sy = D.fire.ty, key = D.id + ':' + sx + ':' + sy;
  // the coast near the town, or a river bank: troop ships go upriver to inland towns
  let c = landCache.get(key);
  if (!c || c.day !== dayNum()) { c = { day: dayNum(), list: shoreTiles.concat(riverShore).filter(s => s[4] === D.comp && Math.abs(s[0] - sx) < 30 && Math.abs(s[1] - sy) < 30 && !blocked(s[0], s[1]) && isSail(s[0] + s[2], s[1] + s[3])).map(s => [s, Math.hypot(s[0] - sx, s[1] - sy)]).filter(a => a[1] > 6 && a[1] < 30) }; landCache.set(key, c); }
  // an enemy lands outside a walled town's walls, never on its quays inside them
  const wr = wallUp(D) ? wallRMax(D) + 3 : 0;
  return shuffle(c.list.filter(a => !wr || Math.hypot(a[0][0] - sx, a[0][1] - sy) > wr).slice()).sort((a, b) => a[1] - b[1]).slice(0, 14).map(a => a[0]);
}
function alarmAll(D, rd) {
  rd.sighted = true; Music.alarm();
  for (const v of S.villagers) { if (v.k !== D.id) continue; if (fightsFor(v)) { interrupt(v); v.hidden = false;   // the alarm bell turns out the whole garrison, sleepers too
      v.state = 'defend'; v.guard = rd; v.slot = undefined; v.rep = 0; } else if (!v.hidden || v.state === 'sleep') goRefuge(v); }
  if (rd.revolt || rd.maroonRaid) armSettlers(D, rd);
  // towns of the same crown nearby send their soldiers to the fight
  if (rd.att < 0) return;
  const help = [];
  for (const K of S.kingdoms) {
    if (K === D || K.civ !== D.civ || K.comp !== D.comp || underAttack(K) || Math.hypot(K.fire.tx - D.fire.tx, K.fire.ty - D.fire.ty) > MARCH) continue;
    const ss = soldiersOf(K).filter(v => !v.hidden), n = Math.max(0, ss.length - 2); if (n < 1) continue;
    // troops from distant towns are already on the road: they come into view a day's march out
    const far = Math.hypot(K.fire.tx - D.fire.tx, K.fire.ty - D.fire.ty) > 24 * GS, ang = Math.atan2(K.fire.ty - D.fire.ty, K.fire.tx - D.fire.tx);
    let ex = 0, ey = 0;
    if (far) for (let rr = 20; rr > 8; rr -= 2) { const tx = Math.round(D.fire.tx + Math.cos(ang) * rr), ty = Math.round(D.fire.ty + Math.sin(ang) * rr); if (inB(tx, ty) && tile[idx(tx, ty)] >= 2 && !isSail(tx, ty)) { ex = tx; ey = ty; break; } }
    for (const v of ss.slice(0, n)) { interrupt(v); v.hidden = false; v.state = 'defend'; v.guard = rd; v.slot = undefined; v.rep = 0; if (ex && !inCamView(v.x, v.y) && !inCamView(ex * T, ey * T)) { v.hidden = false; v.x = ex * T + R(-10, 10); v.y = ey * T + R(-10, 10); v.path = null; }   /* (set down on the road only where no one is looking) */ event(v, `marched to the relief of ${D.name}`); }
    help.push(K.name);
  }
  // the crown's field army, if it lies within a few days' march, comes to the relief with most of its men: it does not
  // sit in camp while a town of its own is attacked
  const FA = typeof armyFor === 'function' ? armyFor(D) : null;
  if (FA && !FA.plan?.kind?.startsWith('quarters') && Math.hypot(FA.x / T - D.fire.tx, FA.y / T - D.fire.ty) < MARCH) {
    const men = armyDetach(FA, Math.ceil(FA.men.length * .8)), ang = Math.atan2(FA.y / T - D.fire.ty, FA.x / T - D.fire.tx), far = Math.hypot(FA.x / T - D.fire.tx, FA.y / T - D.fire.ty) > 24 * GS;
    let ex = 0, ey = 0;
    if (far) for (let rr = 20; rr > 8; rr -= 2) { const tx = Math.round(D.fire.tx + Math.cos(ang) * rr), ty = Math.round(D.fire.ty + Math.sin(ang) * rr); if (inB(tx, ty) && tile[idx(tx, ty)] >= 2 && !isSail(tx, ty)) { ex = tx; ey = ty; break; } }
    for (const v of men) { v.state = 'defend'; v.guard = rd; v.slot = undefined; v.rep = 0; v.path = null; if (ex && !inCamView(v.x, v.y) && !inCamView(ex * T, ey * T)) { v.x = ex * T + R(-10, 10); v.y = ey * T + R(-10, 10); } if (!S.villagers.includes(v)) S.villagers.push(v); event(v, `marched with ${FA.name} to the relief of ${D.name}`); }
    if (men.length >= 3) { help.push(FA.name); }
  }
  if (help.length) log(`The ${CV(D).adj} army comes to the relief of ${D.name}, with soldiers from ${help.length > 3 ? help.slice(0, 3).join(', ') + ` and ${help.length - 3} more towns` : help.join(' and ')}.`, false, D);
}
// a crown laid low is an invitation: enemies watch for plague, famine, a child on the throne, a crown already at war
// or reeling from a lost battle, a realm in turmoil or a land emptied of its people, and strike while it is down
function weakness(D) {
  const C = S.crowns && S.crowns[D.civ], towns = S.kingdoms.filter(k => k.civ === D.civ && !k.abandoned), why = [];
  let w = 1;
  if (C && C.stab < -10) { w += -C.stab / 60; why.push('torn by unrest'); }
  if (C && C.regency) { w += .5; why.push('ruled by a regent for a child king'); }
  if (C && C.crisisAt != null && dayNum() - C.crisisAt < 4) { w += .4; why.push('shaken by a disputed succession'); }
  // a blow is felt for some days after it lands: the dead are not replaced, the granaries are not refilled
  const recent = (k, f) => k[f] != null && dayNum() - k[f] <= 4;
  const sick = towns.filter(k => k.epi).length, scarred = towns.filter(k => !k.epi && recent(k, 'plaguedAt')).length;
  if (sick) { w += .9 * sick / towns.length + .3; why.push('stricken by plague'); } else if (scarred) { w += .6 * scarred / towns.length + .2; why.push('still burying their plague dead'); }
  if (towns.some(k => k.famine)) { w += .6; why.push('starving'); } else if (towns.some(k => recent(k, 'faminedAt'))) { w += .35; why.push('ravaged by famine'); }
  const pop = towns.reduce((a, k) => a + k.pop, 0), P = C || D;
  if (P.peakDay !== dayNum()) { P.peakDay = dayNum(); P.peak = Math.max(pop, (P.peak || 0) * .96); } // the memory of better days fades
  const loss = P.peak ? 1 - pop / P.peak : 0;
  if (loss > .15) { w += loss * 2; why.push('dwindling in number'); }
  if (S.wars.some(x => !x.joint && (x.a === D.civ || x.b === D.civ))) { w += .7; why.push('already at war'); }
  if (C && C.lostAt && dayNum() - C.lostAt < 3) { w += .4; why.push('reeling from a defeat'); }
  return { w, why };
}
function startConflict(force) {
  const ks = S.kingdoms.filter(K => K.pop >= 8 && !VOLUNTEERS.has(K.civ)); if (!ks.length) return false;
  // pirate ships sail only from the pirate havens, and come home to them
  const tryPirates = () => { for (const P of shuffle(havens().filter(P => P.pop >= 6 && !S.raids.some(r => r.haven === P.id)))) if (havenRaid(P)) return true; return false; };
  if ((!force && Math.random() < .2) || S.wars.filter(w => !w.joint).length >= 3) return tryPirates();
  const pairs = [], busy = civ => S.wars.some(w => w.a === civ || w.b === civ);
  // counted once per town, not once per pair of towns
  const sold = new Map(); for (const v of S.villagers) if (v.role === 'soldier' && !v.wounded && v.state !== 'defend') sold.set(v.k, (sold.get(v.k) || 0) + 1);
  const weak = new Map(), seaOf = new Map(), shoreSeas = new Map();
  const portSea = A => { if (!seaOf.has(A.id)) { const b = built(A, 'dock').map(d => dockBerths(d)[0]).find(Boolean); seaOf.set(A.id, b ? wComp[idx(b[2], b[3])] : null); } return seaOf.get(A.id); };
  const landSeas = D => { let st = shoreSeas.get(D.id); if (!st) { st = new Set(landingFor(D).map(s => wComp[idx(s[0] + s[2], s[1] + s[3])])); shoreSeas.set(D.id, st); } return st; };
  for (const A of ks) {
    const sa0 = sold.get(A.id) || 0; if (sa0 < 3) continue;
    for (const D of ks) {
      if (A.civ === D.civ || warOf(A.civ, D.civ)) continue;
      const dist = Math.hypot(A.fire.tx - D.fire.tx, A.fire.ty - D.fire.ty);
      const byLand = A.comp === D.comp && dist <= MARCH, bySea = !byLand && dist < 320 * GS && has(A, 'nav') && portSea(A) !== null && landSeas(D).has(portSea(A)); if (!byLand && !bySea) continue;
      const why = casusBelli(A.civ, D.civ); if (!why || allied(A.civ, D.civ)) continue;
      const m = warMotive(A, D), sa = sa0 + A.pop * .05 + (has(A, 'gun') ? 4 : 0), sd = (sold.get(D.id) || 0) + D.pop * .05 + (has(D, 'gun') ? 4 : 0), odds = Math.pow(clamp(sa / Math.max(1, sd), .25, 4), 1.4);
      const CA = CV(A), CD = CV(D), prey = CA.european && !CD.european ? (CA.landPower ? .3 : 3.5) : !CA.european && CD.european ? .5 : 1;
      // the land powers of Europe are the colonisers' great threat at home
      const threat = CA.landPower && CD.european && !CD.landPower ? 2.2 : CA.landPower && CD.landPower ? 1.6 : 1;
      const deter = 1 / (1 + alliesOf(D.civ).filter(c => !warOf(c, A.civ)).length * .6);
      if (!weak.has(D.id)) weak.set(D.id, weakness(D).w);
      const wk = weak.get(D.id);
      const w = m.w * odds * prey * threat * rivalry(A.civ, D.civ) * why.w * deter * (1 + (A.grudge[D.id] || 0)) * (busy(A.civ) ? .25 : 1) * wk / (1 + dist / 120) / (byLand ? 1 + dist / 90 : 1);
      pairs.push([w, A, D, m]);
    }
  }
  for (let tries = 0; tries < 4 && pairs.length; tries++) {
    let tot = 0; for (const p of pairs) tot += p[0]; let r = Math.random() * tot, ch = pairs[0];
    for (const p of pairs) { r -= p[0]; if (r <= 0) { ch = p; break; } }
    if (declareWar(ch[1], ch[2], ch[3])) return true;
    pairs.splice(pairs.indexOf(ch), 1);
  }
  return tryPirates();
}
// a practical reason to fight: a shared frontier, or towns crowding each other in the same corner of the world
function frontier(a, b) { return civBorder.get([a, b].sort().join('|')) || 0; }
// towns across a narrow sea (the Channel, the Baltic) count as neighbours too, at a little more distance
function nearestTowns(a, b) { let best = 1e9; for (const K of S.kingdoms) if (K.civ === a) for (const O of S.kingdoms) if (O.civ === b) best = Math.min(best, Math.hypot(K.fire.tx - O.fire.tx, K.fire.ty - O.fire.ty) * (O.comp === K.comp ? 1 : 1.6)); return best; }
const CHRISTIAN = c => CIV[c].european && !MUSLIM.has(c);
// rivals across a narrow sea, who fought whatever the water between them: the Ottomans and the Mamluks and Hafsids, Iberia and the Maghreb
const SEA_FOES = new Set(['mamluk|ottoman', 'hafsid|ottoman', 'hafsid|spanish', 'portuguese|wattasid', 'spanish|wattasid']);
let cbMemo = { at: -1, m: new Map() };
function casusBelli(a, b) {
  if (cbMemo.at !== borderVer) cbMemo = { at: borderVer, m: new Map() };
  if (inTruce(a, b)) return null;   // a truce holds until it runs out
  const key = a + '|' + b; if (cbMemo.m.has(key)) return cbMemo.m.get(key);
  const r = casusBelli0(a, b); cbMemo.m.set(key, r); return r;
}
function casusBelli0(a, b) {
  const fr = frontier(a, b), near = nearestTowns(a, b), A = CIV[a], B = CIV[b];
  const sea = SEA_FOES.has([a, b].sort().join('|'));
  if (!fr && near > (sea ? 220 : 70)) return null;                            // no contact, no war
  const home = c => S.kingdoms.some(K => K.civ === c && regionOf(K) === 'europe');
  const colonial = A.european && B.european && (!fr || !home(a) || !home(b)) && S.kingdoms.some(K => (K.civ === a || K.civ === b) && regionOf(K) !== 'europe' && S.kingdoms.some(O => O.civ === (K.civ === a ? b : a) && O.comp === K.comp && Math.hypot(K.fire.tx - O.fire.tx, K.fire.ty - O.fire.ty) < 70));
  const w = (fr ? 1 + Math.min(fr, 300) / 60 : 1.2) * (near < 40 ? 1.5 : 1);
  if ((MUSLIM.has(a) && CHRISTIAN(b)) || (MUSLIM.has(b) && CHRISTIAN(a))) {
    const iberia = ['spanish', 'portuguese'].includes(MUSLIM.has(a) ? b : a) && !(a === 'ottoman' || b === 'ottoman');
    return { w: w * (sea ? 1.6 : 1.3), why: iberia ? pick(['the crusade in Africa', 'the war against the Moors', 'holy war']) : 'holy war' };
  }
  if (MUSLIM.has(a) && MUSLIM.has(b)) return { w: w * (sea ? 1.6 : 1), why: a === 'ottoman' || b === 'ottoman' ? pick(['mastery of the Islamic world', 'the Sultan\'s claim to North Africa', 'the protection of the Holy Cities']) : pick(['a border dispute', 'tribute', 'a disputed succession']) };
  const fw = faithWar(a, b);   // reformation.js: Catholic against Protestant, until Westphalia
  if (fw) return { w: w * fw.mul, why: fw.why || (colonial ? 'colonial rivalry' : pick(['a border dispute', 'a disputed succession', 'a contested province', 'a border dispute'])) };
  if (colonial) return { w, why: 'colonial rivalry' };
  if (A.european && !B.european) return { w, why: 'conquest' };
  if (!A.european && B.european) return { w: w * .7, why: 'resistance to the invaders' };
  if (A.european && B.european) return { w, why: pick(['a border dispute', 'a disputed succession', 'a contested province', 'a border dispute']) };
  return { w, why: pick(['a border dispute', 'tribute', 'hunting grounds', 'captives and tribute']) };
}
function declareWar(A, D, m) {
  const cb = casusBelli(A.civ, D.civ); if (!cb) return false;
  const w = { id: (S.warSeq = (S.warSeq || 0) + 1), a: A.civ, b: D.civ, cause: cb.why, start: dayNum(), until: dayNum() + 30, target: D.id, wins: { [A.civ]: 0, [D.civ]: 0 }, battles: 0, next: R(20, 40), sortie: 0, goal: m.goal, need: m.need };
  if (!launchBattle(w, A, D, m)) return false;
  const wk = weakness(D); if (wk.w >= 1.6 && wk.why.length) log(`The ${folk(D)} are ${wk.why.slice(0, 2).join(' and ')}: ${CIV[A.civ].crown} sees its chance and strikes while they are down.`, true, A);
  S.wars.push(w);
  const na = S.kingdoms.filter(k => k.civ === A.civ).length, nd = S.kingdoms.filter(k => k.civ === D.civ).length;
  log(`WAR! ${capFirst(CIV[A.civ].crown)} declares war on ${CIV[D.civ].crown} over ${w.cause}. ${plural(na, CV(A).adj + ' town')} against ${plural(nd, CV(D).adj + ' town')}: the ${warName(w)} has begun.`, true, A);
  // both sides arm their fleets and put to sea
  const sideA = S.kingdoms.filter(k => k.civ === w.a), sideB = S.kingdoms.filter(k => k.civ === w.b);
  for (const K of sideA.concat(sideB)) {
    const d = built(K, 'dock')[0]; if (!d || !has(K, 'ships') || K.pop < 30) continue;
    const have = S.ships.filter(s => s.k === K.id && s.type === 'warship' && s.sinking === undefined).length, want = K.pop >= 80 ? 2 : 1;
    for (let n = have; n < want && K.wood >= 20; n++) { K.wood -= 20; launchShip(K, d, 'warship'); }
  }
  for (const K of sideA) sortieFleet(K, sideB); for (const K of sideB) sortieFleet(K, sideA);
  w.sortie = R(70, 120);
  callAllies(w);
  return true;
}
function warMotive(A, D) {
  const need = A.wood < 45 ? 'timber' : A.stone < 30 ? 'stone' : A.food < A.pop * 1.5 ? 'grain' : A.gold < 25 ? 'gold' : null;
  const lode = lodeWorth(D), worth = K => K.food + K.wood * 2 + K.stone * 2 + K.gold * 3, rich = worth(D) > worth(A) * 1.2 || lode > 1;
  const hungry = A.cramped || (A.pop > 60 && A.pop >= capacity(A) - 2);
  const goal = (CV(A).european && !CV(D).european) || CV(A).landPower ? (Math.random() < .7 ? 'land' : 'riches') : hungry && built(D, 'house').length >= 6 ? 'land' : need || rich ? 'riches' : Math.random() < .5 ? 'land' : 'riches';
  // gold and silver in the ground: a crown wants the mines themselves, not a season's plunder
  const g2 = lode > 1 && CV(A).european && Math.random() < .6 ? 'land' : goal;
  return { goal: g2, need, w: (g2 === 'land' && hungry ? 2.2 : 1) * (need ? 1.6 : 1) * (rich ? 1.3 : 1) * (1 + lode * (CV(A).european ? .9 : .3)) };
}
// an army mustered from a town and the towns of the same crown around it
// The crown raises one army from all its towns on the landmass, leaving each a small garrison
function muster(A, cap, minArmy) {
  const pool = [], from = [];
  // the crown's field army does the campaigning: most of it marches, leaving a guard on its camp. The towns' own
  // garrisons stay at home; they turn out only where the crown has no army there, or to top up a thin one
  const fa = armyFor(A);
  if (fa) { const got = armyDetach(fa, Math.min(cap, Math.ceil(fa.men.length * .85))); if (got.length) { pool.push(...got); from.push(fa.name); } }
  const townCap = pool.length >= (minArmy || 8) ? Math.floor(pool.length * .15) : cap - pool.length;
  const towns = S.kingdoms.filter(K => K.civ === A.civ && K.comp === A.comp && !underAttack(K)).sort((a, b) => Math.hypot(a.fire.tx - A.fire.tx, a.fire.ty - A.fire.ty) - Math.hypot(b.fire.tx - A.fire.tx, b.fire.ty - A.fire.ty));
  let fromTowns = 0;
  for (const K of towns) {
    if (fromTowns >= townCap || pool.length >= cap) break;
    const ss = soldiersOf(K).filter(v => !v.hidden || v.state === 'sleep').sort((a, b) => hasT(b, 'Brave') - hasT(a, 'Brave')), n = Math.min(Math.max(0, ss.length - garrisonKeep(K)), townCap - fromTowns);
    if (n < 1) continue; pool.push(...ss.slice(0, n)); from.push(K.name); fromTowns += n;
  }
  return { army: pool.slice(0, cap), from };
}
function launchBattle(w, A, D, m) {
  m = m || { goal: w.goal, need: w.need };
  if (isWinterAt(D.fire.ty)) return false; // no campaigning through a northern winter
  if (S.raids.some(r => r.def === D.id)) return false;
  // every arm the crown can bring to bear: an army overland, troops by sea, and the fleet
  const marcher = S.kingdoms.filter(K => K.civ === A.civ && K.comp === D.comp && !underAttack(K) && Math.hypot(K.fire.tx - D.fire.tx, K.fire.ty - D.fire.ty) <= MARCH).sort((a, b) => Math.hypot(a.fire.tx - D.fire.tx, a.fire.ty - D.fire.ty) - Math.hypot(b.fire.tx - D.fire.tx, b.fire.ty - D.fire.ty))[0];
  let sea = null;
  for (const B of S.kingdoms.filter(K => K.civ === A.civ && !underAttack(K) && has(K, 'nav') && Math.hypot(K.fire.tx - D.fire.tx, K.fire.ty - D.fire.ty) < (m.reach || 320 * GS)).sort((a, b) => Math.hypot(a.fire.tx - D.fire.tx, a.fire.ty - D.fire.ty) - Math.hypot(b.fire.tx - D.fire.tx, b.fire.ty - D.fire.ty))) {
    const dock = built(B, 'dock').find(d => dockBerths(d).length); if (!dock || !sameSea(B, D)) continue; const b = dockBerths(dock)[0];
    for (const l of landingFor(D)) { const route = seaRoute(b[2], b[3], l[0] + l[2], l[1] + l[3], true); if (route) { sea = { B, dock, b, l, route }; break; } }
    if (sea) break;
  }
  if (!marcher && !sea) return false;
  A = marcher || sea.B;
  const rd = { id: nextId++, war: w ? w.id : 0, kind: marcher ? 'land' : 'naval', goal: m.goal, need: m.need, att: A.id, def: D.id, phase: marcher ? 'muster' : 'sail', sighted: false, total: 0, left: 0, routed: 0, t: 0, spawnT: 0, raiders: [], defs: [], live: [], marchers: [], engA: new Map(), engAn: new Map(), engD: new Map(), engDn: new Map(), hx: 0, hy: 1, arms: { army: 0, landing: 0, fleet: 0 }, from: [A.fire.tx, A.fire.ty] };
  const mk = (v, extra) => { const r = Object.assign({ v, k: A.id, rd, x: v.x, y: v.y, hp: v.hp, state: 'march', path: null, target: null, face: 1, step: 0, rep: R(0, 1), fightT: 0, loot: 0, routed: false, fails: 0, anim: 0, speed: v.speed, skin: v.skin, t: 0, ranged: rangedKind(A) }, extra); return r; };
  // men drawn from a field army for a march that is then called off go back to it (they are not in any town)
  const unmuster = army => { for (const v of army) { const F = v.army != null && armyById(v.army); if (F && !S.villagers.includes(v) && !F.men.includes(v)) { F.men.push(v); v.hidden = false; } } };
  const take = army => { for (const v of army) { interrupt(v); v.hidden = false; v.guard = null; const i = S.villagers.indexOf(v); if (i >= 0) S.villagers.splice(i, 1); } };
  const whoOf = from => from.length > 3 ? `from ${from.slice(0, 3).join(', ')} and ${from.length - 3} other town${from.length > 4 ? 's' : ''}` : from.length > 1 ? `from ${from.slice(0, -1).join(', ')} and ${from[from.length - 1]}` : `from ${from[0]}`;
  const parts = [];
  if (marcher) {
    const { army, from } = muster(marcher, m.cap || 160);
    if (army.length >= (w ? 8 : 3)) {
      take(army); marcher.food -= Math.min(marcher.food, army.length * 3);
      // the soldiers walk in from their towns and gather outside the mustering town before the host marches off
      // the host gathers at the gate of the mustering town, or at the field army's forward camp if it has advanced
      const fa0 = armyFor(marcher), fwd = fa0 && fa0.plan && fa0.plan.kind === 'advance' && Math.hypot(fa0.x / T - D.fire.tx, fa0.y / T - D.fire.ty) < MARCH;
      const [gx, gy] = fwd ? [fa0.x, fa0.y - 10] : gatePos(marcher); rd.stage = [gx, gy + 10];
      rd.raiders.push(...army.map(v => { const far = (Math.hypot(v.x - gx, v.y - gy) > 50 * GS * T || v.hidden) && !inCamView(gx, gy) && !inCamView(v.x, v.y);   /* (set down at the muster only where no one is looking) */ return mk(v, { landWar: true, state: 'muster', x: far ? gx + R(-16, 16) : v.x, y: far ? gy + 10 + R(-8, 8) : v.y }); }));
      rd.arms.army = army.length; parts.push(`an army of ${plural(army.length, CV(A).soldier)} ${whoOf(from)} gathers at ${marcher.name}`);
      for (const v of army) event(v, w ? `marched to war against ${D.name}` : rd.expedition || m.goal === 'expedition' ? `marched into the forest against ${D.name}` : `went raiding against ${D.name}`);
    } else { unmuster(army); rd.kind = 'naval'; rd.phase = 'sail'; }
  }
  if (sea && !(m.goal === 'expedition' && rd.arms.army)) {   // a forest expedition that can march needs no troop ship
    // with no enemy on its own shores, a crown can ship most of its army across; with one at the door, a detachment
    const safeHome = !fortFoes(A.civ).some(c => S.kingdoms.some(K => K.civ === c && K.comp === sea.B.comp && !K.abandoned)) && !liveArmies().some(X => fortFoes(A.civ).includes(X.civ) && X.comp === sea.B.comp);
    const { army, from } = muster(sea.B, Math.min(m.cap || 99, rd.arms.army ? 18 : safeHome ? 60 : 30));
    if (army.length >= (rd.arms.army ? 3 : Math.min(8, m.cap || 8))) {
      take(army); sea.B.food -= Math.min(sea.B.food, army.length * 3);
      const { l, route, dock, b } = sea, ship = makeShip([route[0]], 'transport', sea.B, { a: 1, home: dock, berth: b, done: true, task: 'boarding' });
      // the men march down to the quay and go aboard, the ship lying at her berth till they are all in (those out of
      // sight are aboard already); then she sails
      const q = quaySpot(dock, b), men = army.map(v => mk(v, !v.hidden && inCamView(v.x, v.y, -10) && Math.hypot(v.x - q[0], v.y - q[1]) < 90 * T ? { state: 'embark', ex: q[0] + R(-4, 4), ey: q[1] + R(-2, 2), land: [l[0], l[1]] } : { state: 'aboard', land: [l[0], l[1]] }));
      rd.raiders.push(...men);
      let waited = 0; const embarking = men.filter(r => r.state === 'embark');
      const sail = () => { for (const r of embarking) if (r.state === 'embark') { r.state = 'aboard'; r.path = null; } ship.pts = route; ship.route = route; ship.i = 1; ship.done = false; ship.task = 'sail'; };
      const board = () => { waited += 3; const late = embarking.filter(r => r.state === 'embark'); if (late.length && S.raids.includes(rd) && (waited < 150 || (waited < 400 && late.some(r => inCamView(r.x, r.y))))) { setTimeoutSim(ship, 3, board); return; } sail(); };
      if (embarking.length) setTimeoutSim(ship, 3, board); else sail();
      rd.left = army.length; rd.arms.landing = army.length;
      if (rd.kind === 'naval') { rd.ship = ship; rd.land = [l[0], l[1]]; rd.from = [l[0], l[1]]; ship.onArrive = () => { if (S.raids.includes(rd) && rd.ship === ship) { rd.phase = 'land'; rd.landed = true; if (!rd.sighted) alarmAll(D, rd); } }; }
      else { rd.ship2 = ship; ship.onArrive = () => { if (S.raids.includes(rd) && rd.ship2 === ship) rd.landed = true; }; }
      parts.push(`the troop ship ${ship.name} sails ${whoOf(from)} with ${plural(army.length, CV(A).soldier)}`);
      for (const v of army) event(v, `sailed to war against ${D.name}`);
    } else unmuster(army);
  }
  if (!rd.raiders.length || (rd.kind === 'naval' && !rd.ship)) { for (const r of rd.raiders) if (r.v) restoreSoldier(r.v, false, r.hp); return false; }
  rd.total = rd.raiders.length;
  // the war fleet sails for the enemy's waters, and the defenders' fleet puts out to meet it
  const lw = landingFor(D)[0];
  if (lw && (w || m.goal === 'hunt')) {
    const wx = lw[0] + lw[2], wy = lw[1] + lw[3]; rd.sea = [wx, wy];
    for (const ws of S.ships) {
      if (ws.type !== 'warship' || ws.task !== 'moored' || !ws.berth || ws.sinking !== undefined) continue; const K = S.kingdoms[ws.k]; if (!K) continue;
      const side = K.civ === A.civ ? 'att' : K.civ === D.civ ? 'def' : null; if (!side || Math.hypot(ws.x / T - wx, ws.y / T - wy) > 300 * GS) continue;
      const r = seaRoute(ws.berth[2], ws.berth[3], wx + RI(-3, 3), wy + RI(-3, 3)); if (!r) continue;
      ws.battle = rd; ws.side = side; if (side === 'att') rd.arms.fleet++; else rd.defFleet = (rd.defFleet || 0) + 1;
      shipTrip(ws, r, side === 'att' ? 'escort' : 'sortie', () => { ws.done = true; ws.task = 'patrol'; setTimeoutSim(ws, R(60, 110), () => { ws.battle = null; goHome(ws); }); });
    }
    if (rd.arms.fleet) parts.push(`${plural(rd.arms.fleet, 'warship')} sail${rd.arms.fleet === 1 ? 's' : ''} to command the waters`);
  }
  const list = parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts[0];
  if (w) log(`${capFirst(CIV[A.civ].crown)} strikes at ${D.name}: ${list}.`, true, rd.stage ? kOfPoint(rd.stage) || A : A, D);
  if (rd.defFleet) log(`${capFirst(plural(rd.defFleet, CV(D).adj + ' warship'))} put${rd.defFleet === 1 ? 's' : ''} out to defend ${D.name}.`, false, D);
  raiders.push(...rd.raiders); S.raids.push(rd); if (w) w.battles++;
  addCannons(rd, A, w);
  if (!cam.locked && (!S.raid || !S.raids.includes(S.raid) || cam.follow !== 'raid')) { S.raid = rd; cam.follow = 'raid'; cam.manualUntil = 0; }
  return true;
}
// warships at a battle bombard the enemy on the shore when no enemy ship is near
function bombard(rd, dt) {
  for (const ws of S.ships) {
    if (ws.battle !== rd || ws.sinking !== undefined || ws.hunt || (ws.cd || 0) > 0) continue;
    const foes = ws.side === 'att' ? rd.defs : rd.live; let best = null, bd = 120;
    for (const o of foes) { const d = Math.hypot(o.x - ws.x, o.y - ws.y); if (d < bd) { bd = d; best = o; } }
    if (best) { broadside(ws, best, S.kingdoms[ws.k]); ws.cd = R(4.5, 6.5); }
  }
}
// the next blow of a war: the side with the upper hand strikes more often, from wherever it can reach
function campaign(w) {
  const sides = [[w.a, w.b], [w.b, w.a]], opts = [];
  for (const [ca, cb] of sides) {
    if (S.raids.filter(r => r.war === w.id && r.att >= 0 && S.kingdoms[r.att] && S.kingdoms[r.att].civ === ca).length >= 2) continue;
    const mom = 1 + Math.max(0, w.wins[ca] - w.wins[cb]) * .2, mine = S.kingdoms.filter(K => K.civ === ca);
    for (const D of S.kingdoms) {
      if (D.civ !== cb || underAttack(D)) continue;
      let best = 0, bestA = null;
      for (const A of mine) {
        const dist = Math.hypot(A.fire.tx - D.fire.tx, A.fire.ty - D.fire.ty), byLand = A.comp === D.comp && dist <= MARCH, bySea = dist < 320 * GS && has(A, 'nav') && built(A, 'dock').length && sameSea(A, D);
        if (!byLand && !bySea) continue;
        const sa = S.kingdoms.filter(K => K.civ === ca && K.comp === A.comp).reduce((s, K) => s + soldiersOf(K).length, 0);
        const sc = mom * (sa + 2) / (1 + dist / (byLand ? 70 : 140)) * (byLand && bySea ? 1.5 : 1); if (sc > best) { best = sc; bestA = A; }
      }
      if (bestA) opts.push([best, bestA, D]);
    }
  }
  for (let tries = 0; tries < 6 && opts.length; tries++) {
    let tot = 0; for (const p of opts) tot += p[0]; let r = Math.random() * tot, ch = opts[0];
    for (const p of opts) { r -= p[0]; if (r <= 0) { ch = p; break; } }
    if (ch[0] > 0 && launchBattle(w, ch[1], ch[2], null)) return true;
    opts.splice(opts.indexOf(ch), 1);
  }
  return false;
}
function updWars(dt) {
  for (const w of S.wars.slice()) {
    const sideA = S.kingdoms.filter(k => k.civ === w.a && !k.abandoned), sideB = S.kingdoms.filter(k => k.civ === w.b && !k.abandoned), active = S.raids.filter(r => r.war === w.id).length;
    const lopsided = Math.abs(w.wins[w.a] - w.wins[w.b]) >= 5;
    const parentGone = w.joint && !S.wars.some(x => x.id === w.joint);
    // a war ends at the peace table, once one side sues and the last battle in progress is over
    const done = w.joint ? parentGone : !!w.sue;
    if (!sideA.length || !sideB.length || (done && !active)) { makePeace(w); continue; }
    if (done) continue;
    w.next -= dt;
    // (the cap on raids at once counts only campaigns of war, not pirates and border forays, so wars never stall)
    const wars = S.raids.filter(r => r.war).length;
    if (w.next <= 0) { w.next = active >= 2 || wars >= 12 ? 15 : R(30, 60); if (active < 2 && wars < 12 && campaign(w)) w.next = R(60, 100); }
    w.sortie -= dt; if (w.sortie <= 0) { w.sortie = R(80, 140); for (const K of sideA) sortieFleet(K, sideB); for (const K of sideB) sortieFleet(K, sideA); }
  }
}
function makePeace(w) {
  S.wars.splice(S.wars.indexOf(w), 1);
  if (w.joint && !w.battles) { log(`${capFirst(crownName(w.a))} makes peace with ${crownName(w.b)}.`, false); return; }
  if (!w.joint) { settlePeace(w); S.nextConflict = Math.max(S.nextConflict, dayNum() + RI(2, 4)); return; }
  const wa = w.wins[w.a], wb = w.wins[w.b], winner = wa > wb ? w.a : wb > wa ? w.b : null, loser = winner === w.a ? w.b : w.a;
  if (!winner) { log(`The ${warName(w)} ends in exhaustion after ${plural(w.battles, 'battle')}, with neither crown the stronger.`, true); }
  else {
    const W = S.kingdoms.find(k => k.civ === winner), L = S.kingdoms.filter(k => k.civ === loser);
    log(`Peace! The ${warName(w)} is over: the ${CIV[winner].folk || CIV[winner].adj} prevail, ${Math.max(wa, wb)} victories to ${Math.min(wa, wb)}.`, true, W);
    innsAtPeace(w, winner);
    // a clear victory is sealed by a treaty that hands over the loser's town nearest the victor
    if (W && L.length > 1 && Math.abs(wa - wb) >= 2) {
      const head = L.reduce((a, b) => a.id < b.id ? a : b), Ws = S.kingdoms.filter(k => k.civ === winner);
      let best = null, bd = 1e9; for (const K of L) { if (K === head || !mayHold(W, K, K.fire.tx, K.fire.ty)) continue; for (const V of Ws) { const d = Math.hypot(K.fire.tx - V.fire.tx, K.fire.ty - V.fire.ty) * (K.comp === V.comp ? 1 : 2.5); if (d < bd) { bd = d; best = [K, V]; } } }
      if (best) { log(`By the treaty, ${best[0].name} passes to ${CIV[winner].crown}.`, true, best[1]); annex(best[0], best[1]); }
    }
    for (const K of S.kingdoms) if (K.civ === loser) for (const V of S.kingdoms) if (V.civ === winner) K.grudge[V.id] = (K.grudge[V.id] || 0) + 1;
  }
  S.nextConflict = Math.max(S.nextConflict, dayNum() + RI(2, 4));
}
function startPirates(D, P) {
  // the ship sails from the haven's own quay, crewed by its own people, every able hand of them but a few left behind
  const dock = built(P, 'dock').find(d => dockBerths(d).length); if (!dock || !sameSea(P, D)) return false;
  const b = dockBerths(dock)[0];
  const hands = shuffle(S.villagers.filter(v => v.k === P.id && pirateHand(v) && !v.hidden && v.state !== 'aboard' && v.state !== 'defend'));
  for (const s of landingFor(D)) {
    if (!isWater(s[0] + s[2], s[1] + s[3])) continue;
    const route = seaRoute(b[2], b[3], s[0] + s[2], s[1] + s[3], true); if (!route || route.length < 3) continue;
    const n = Math.min(clamp(4 + Math.floor(D.pop / 12) + RI(0, 2), 4, 14), hands.length - 2), cap = pick(PIRATE_CAPTAINS);
    if (n < 4) return false;
    const crew = hands.slice(0, n);
    for (const v of crew) { interrupt(v); v.hidden = false; v.guard = null; const i = S.villagers.indexOf(v); if (i >= 0) S.villagers.splice(i, 1); event(v, `sailed on the account against ${D.name}`); }
    const ship = makeShip(route, 'pirate', P, { a: 1, home: dock, berth: b });
    const rd = { id: nextId++, war: 0, kind: 'pirate', att: -1, def: D.id, phase: 'sail', sighted: false, ship, total: n, left: n, routed: 0, t: 0, spawnT: 0, land: [s[0], s[1]], from: [s[0], s[1]], captain: cap, haven: P.id, raiders: [], defs: [], live: [], marchers: [], slots: 0, engA: new Map(), engD: new Map(), engAn: new Map(), engDn: new Map(), hx: 1, hy: 0 };
    for (let i = 0; i < n; i++) rd.raiders.push({ v: crew[i], k: P.id, rd, pirate: true, name: i === 0 ? cap : null, x: 0, y: 0, hp: Math.max(8, crew[i].hp), state: 'aboard', path: null, target: null, face: 1, step: 0, rep: 0, fightT: 0, loot: 0, routed: false, fails: 0, anim: 0, speed: crew[i].speed || R(10, 12), skin: crew[i].skin, shirt: crew[i].shirt || pick(PIRATE_TUNICS), hat: Math.random() < .35 ? 'tricorn' : 'bandana', beard: Math.random() < .6 ? pick([[60, 40, 30], [30, 26, 24], [150, 90, 40], [120, 110, 100]]) : null, land: [s[0], s[1]], t: 0, ranged: Math.random() < .3 ? 'musket' : null });
    ship.onArrive = () => { if (S.raids.includes(rd) && rd.ship === ship) { rd.phase = 'land'; if (!rd.sighted) alarmAll(D, rd); } };
    raiders.push(...rd.raiders); S.raids.push(rd);
    log(`A black sail on the horizon: ${cap} and the ${ship.name} are bearing down on ${D.name}.`, true, D);
    if (!cam.locked && (!S.raid || !S.raids.includes(S.raid))) { S.raid = rd; cam.follow = 'raid'; cam.manualUntil = 0; }
    return true;
  }
  return false;
}

// ---------- running the battles ----------
function updRaid(dt) {
  tickShipTimers(dt);
  updWars(dt);
  // a battle that throws is ended there and then, rather than throwing again every tick and stalling the world
  for (const rd of S.raids.slice()) try { updBattle(rd, dt); } catch (e) {
    console.error(e); const i = S.raids.indexOf(rd); if (i >= 0) S.raids.splice(i, 1);
    for (const r of rd.raiders || []) if (r.state !== 'dead' && r.state !== 'home') { r.state = 'flee'; r.path = null; }
    for (const v of S.villagers) if (v.guard === rd) v.guard = null;
  }
  for (const r of raiders) if (!r.rd || !S.raids.includes(r.rd)) updRaider(r, dt); // stragglers walking home
  if (raiders.length) raiders = raiders.filter(r => r.state !== 'home' && r.state !== 'dead' && !(r.state === 'board' && !(r.rd && S.raids.includes(r.rd))));
  if (S.raid && !S.raids.includes(S.raid)) S.raid = null;
  if (!S.raid && S.raids.length) S.raid = S.raids.find(r => r.phase === 'land') || S.raids[0];
}
function updBattle(rd, dt) {
  const D = S.kingdoms[rd.def];
  rd.t += dt;
  if (rd.phase === 'muster') {
    const [sx, sy] = rd.stage; let ready = 0;
    for (const r of rd.raiders) {
      if (r.state === 'embark') { updRaider(r, dt); ready++; continue; }   // (the sea-borne part of the host, going aboard)
      if (r.state !== 'muster') { ready++; continue; }
      if (Math.hypot(r.x - sx, r.y - sy) < 24) { r.state = 'ready'; r.path = null; ready++; continue; }
      r.rep -= dt; if (!r.path && r.rep <= 0) { r.rep = 2; r.path = pathFor(r, boxed((x, y) => Math.hypot(x * T - sx, y * T - sy) < 20, Math.floor((sx - 20) / T), Math.floor((sy - 20) / T), Math.ceil((sx + 20) / T), Math.ceil((sy + 20) / T))); if (!r.path && !inCamView(r.x, r.y) && !inCamView(sx, sy)) { r.x = sx + R(-10, 10); r.y = sy + R(-6, 6); } }   // one in sight keeps trying for a road
      if (r.path && stepPath(r, dt)) r.path = null;
    }
    if (ready >= rd.raiders.length || rd.t > 45) {
      // a straggler still far from the muster is brought up to it only out of sight; one in view walks to catch up with the column
      for (const r of rd.raiders) { if (r.state !== 'muster' && r.state !== 'ready') continue;   /* (those going by sea stay with their ship) */ if (Math.hypot(r.x - sx, r.y - sy) > 60 && !inCamView(r.x, r.y) && !inCamView(sx, sy)) { r.x = sx + R(-12, 12); r.y = sy + R(-6, 6); } r.state = 'march'; r.path = null; r.rep = R(0, .5); }
      rd.phase = 'land'; rd.t = 0; if (rd.war && rd.kind === 'land') rd.wantRelief = true;
      log(`The ${CV(S.kingdoms[rd.att]).adj} ${rd.war ? 'army' : rd.expedition ? 'militia' : rd.hunt ? 'landing party' : 'raiding band'}, ${rd.raiders.length} strong, ${rd.war ? 'marches' : 'sets'} out of ${S.kingdoms[rd.att].name} against ${D.name}.`, false, S.kingdoms[rd.att]);
    }
    return;
  }
  if (rd.phase === 'sail') {
    const sh = rd.ship;
    for (const r of rd.raiders) if (r.state === 'embark') updRaider(r, dt);   // still marching down to the ship
    if (!rd.sighted && sh && Math.hypot(sh.x - D.fire.tx * T, sh.y - D.fire.ty * T) < 320 * GS) { alarmAll(D, rd); log(rd.kind === 'pirate' ? `Pirates sighted off ${D.name}! The bells ring out.` : `Enemy sails sighted off ${D.name}! To arms!`, true, D); }
    if (rd.sunk) return endRaid(rd);
    if (rd.t > 1500) { if (sh) { sh.fadeOut = true; sh.pts = [[sh.x, sh.y]]; } for (const r of rd.raiders) if (r.v) restoreSoldier(r.v, false, r.hp); for (const r of rd.raiders) r.state = 'dead'; S.raids.splice(S.raids.indexOf(rd), 1); return; }
    return;
  }
  // an army before a town it has invested: the slow work of the siege
  if (rd.phase === 'siege') return updSiege(rd, dt);
  // who is on the field this frame, and who is fighting whom
  rd.live = rd.raiders.filter(fighting);
  rd.defs = S.villagers.filter(v => v.state === 'defend' && v.guard === rd && !v.hidden);
  if (rd.savage === undefined) rd.savage = savageRaid(rd);
  if (rd.savage && (rd.civT = (rd.civT || 0) - dt) <= 0) { rd.civT = .5; rd.civs = victimsOf(rd); }
  if (rd.revolt && rd.t > 3 && !rd.defs.length && rd.live.length && (rd.keepBroken || !hiddenMasters(rd))) rd.rebelsWon = true;
  [rd.engA, rd.engAn] = [rd.engAn, rd.engA]; rd.engAn.clear(); [rd.engD, rd.engDn] = [rd.engDn, rd.engD]; rd.engDn.clear();
  rd.marchers = rd.raiders.filter(r => r.state === 'march' && !r.routed);
  const L = rd.marchers[0];
  if (L) { const dx = L.x - (rd.lx ?? L.x), dy = L.y - (rd.ly ?? L.y), d = Math.hypot(dx, dy); if (d > .05) { rd.hx = lerp(rd.hx, dx / d, Math.min(1, dt * 2)); rd.hy = lerp(rd.hy, dy / d, Math.min(1, dt * 2)); const n = Math.hypot(rd.hx, rd.hy) || 1; rd.hx /= n; rd.hy /= n; } rd.lx = L.x; rd.ly = L.y; }
  if (rd.kind === 'land' && !rd.sighted && rd.live.some(r => Math.hypot(r.x / T - D.fire.tx, r.y / T - D.fire.ty) < 45 * GS)) { alarmAll(D, rd); log(`The ${folk(S.kingdoms[rd.att])} have been sighted approaching ${D.name}! To arms!`, true, D); }
  rd.spawnT -= dt;
  if (rd.ship2 && !rd.landed && rd.ship2.sinking !== undefined) { rd.left = 0; rd.ship2 = null; }
  if (rd.left > 0 && rd.spawnT <= 0 && (rd.landed || rd.kind === 'pirate')) {
    rd.spawnT = .35; rd.left--;
    const r = rd.raiders.find(r => r.state === 'aboard'); if (r) { const [lx, ly] = r.land || rd.land; r.x = lx * T + 4 + R(-3, 3); r.y = ly * T + 5 + R(-2, 2); r.state = rd.kind === 'pirate' ? 'seek' : 'march'; r.path = null; }
  }
  if (rd.sunk) return endRaid(rd);
  // a rising that has killed or driven off every master is over: the town is theirs
  if (rd.revolt && rd.rebelsWon && (rd.wonT = (rd.wonT || 0) + dt) > 4) return endRaid(rd);
  // the clock on a campaign's fighting runs only once the column has arrived (a march at a walking pace takes days)
  // (an army closing on the town in battle order is still on its way: the clock waits for it to arrive)
  if ((rd.kind === 'land' || rd.landed) && !rd.arrived && !(rd.relief && rd.relief.engaged && !rd.relief.over) && rd.live.some(r => Math.hypot(r.x / T - D.fire.tx, r.y / T - D.fire.ty) < 16)) rd.arrived = true;   // the column is at the town, whether it came marching or fighting
  if (rd.kind === 'land' && !rd.arrived) rd.marchT = (rd.marchT || 0) + dt;
  if (!rd.timedOut && rd.t - (rd.marchT || 0) > (rd.kind === 'land' ? 340 : 220)) { rd.timedOut = true; for (const r of rd.raiders) if (fighting(r)) { r.state = 'flee'; r.path = null; } }
  if (wantsSiege(rd)) return startSiege(rd);
  checkUrban(rd);
  bombard(rd, dt);
  fortSiege(rd, dt);
  // men waiting on the beach for a ship that is gone come back up it (and give themselves up, above)
  if (rd.stranded && !rd.ship) for (const r of rd.raiders) if (r.state === 'board' && !r.landWar) { r.state = 'flee'; r.path = null; }
  for (const r of rd.raiders) updRaider(r, dt);
  if (rd.relief || rd.wantRelief) updField(rd, dt);
  spread(rd.relief && rd.relief.engaged && !rd.relief.over ? rd.live.concat(rd.defs, reliefLive(rd)) : rd.live.concat(rd.defs));
  const settled = r => r.state === 'board' || r.state === 'dead' || r.state === 'home' || (r.landWar && r.state === 'flee');
  // a battle with no one left fighting on the attacking side is over: the stragglers (a landing party whose boat is
  // gone, men still waiting in the ranks, a transport that never came in) are sent home and the day is ended
  if (rd.left > 0 && !rd.landed && rd.t > 150) { for (const r of rd.raiders) if (r.state === 'aboard') { if (r.v) restoreSoldier(r.v, false, r.hp); r.state = 'home'; } rd.left = 0; }
  const fightOn = rd.raiders.some(r => fighting(r) || r.state === 'muster' || r.state === 'ready') || (rd.relief && rd.relief.engaged && !rd.relief.over) || rd.left > 0;
  rd.stall = fightOn ? 0 : (rd.stall || 0) + dt;
  // stragglers who cannot get home on foot are spirited home only out of sight, and only once they have had their
  // chance: men on their way back to the boats or the road are left to walk it
  if (rd.stall > 4) for (const r of rd.raiders) if (!settled(r)) {
    if (r.state === 'flee' && rd.stall < 150) continue;
    if (inCamView(r.x, r.y)) continue;
    if (r.v) restoreSoldier(r.v, r.routed, r.hp); r.state = 'home';
  }
  if (rd.left === 0 && rd.raiders.every(settled)) endRaid(rd);
}
function endRaid(rd) {
  const D = S.kingdoms[rd.def], A = rd.att >= 0 ? S.kingdoms[rd.att] : null, w = rd.war ? S.wars.find(x => x.id === rd.war) : null;
  S.raids.splice(S.raids.indexOf(rd), 1);
  // an army recalled to fight elsewhere: its campaign is simply over
  if (rd.recalled) { for (const ws of S.ships) if (ws.battle === rd) ws.battle = null; for (const r of rd.raiders) if (fighting(r)) { r.state = 'flee'; r.path = null; } disbandRelief(rd); if (S.raid === rd) S.raid = null; return; }
  // a rising is won by whoever is left standing: once no colonist can still fight, the town is the rebels'
  // an attack that wore itself out against a garrison still under arms is a defence held, not a town plundered
  const holding = rd.defs ? rd.defs.filter(v => S.villagers.includes(v) && v.state === 'defend' && !v.wounded).length : 0;
  // (once the keep is stormed the town is lost, whatever the attackers paid for it)
  const won = rd.revolt ? !rd.rebelsWon : rd.keepTaken ? false : rd.routed >= rd.total * .5 || rd.sunk || rd.broken || (rd.timedOut && holding >= 2)
    || (rd.war && (rd.kind === 'land' || rd.landed) && !rd.arrived && !rd.invested && !(rd.relief && rd.relief.engaged));   // a town never reached cannot have been plundered
  disbandRelief(rd);
  generalAfter(rd, won, w);
  if (rd.savage) savageEnd(rd);
  crownBattle(rd, won);
  if (rd.revolt) revoltResult(rd, won, D);
  else if (rd.expedition) expeditionResult(rd, won, A, D);
  else if (rd.hunt) huntResult(rd, won, A, D);
  else if (rd.maroonRaid) maroonRaidResult(rd, won, A, D);
  else if (rd.goal === 'slaves') slaveRaidResult(rd, won, A, D);
  else if (won && A && rd.kind === 'land' && !rd.arrived && rd.relief && rd.relief.engaged && rd.relief.where) {
    // beaten in the field on the road: the town was saved by its crown's army, not by its own walls
    log(rd.invested ? `The ${CV(D).adj} relief army beats the besiegers near ${rd.relief.where}: the siege of ${D.name} is lifted, and the ${folk(A)} fall back.` : `The ${folk(A)} are beaten in the field near ${rd.relief.where} and fall back. ${D.name} is saved.`, false, D);
    D.flags.victory = true; A.grudge[D.id] = (A.grudge[D.id] || 0) * .5; D.grudge[A.id] = (D.grudge[A.id] || 0) + 1;
  } else if (won && A && rd.sunk && !rd.stranded) {
    // the transport went down before its men could fight: the campaign is lost at sea, not on any road
    log(`With ${rd.shipName || 'the troop ship'} lost, the ${CV(A).adj} campaign against ${D.name} is over before it began.`, false, A);
    A.grudge[D.id] = (A.grudge[D.id] || 0) * .5;
  } else if (won && A && rd.kind === 'land' && rd.invested && !rd.arrived) {
    // a siege abandoned when the besiegers turned to face a relief army, and wasted away before the battle came
    log(`The siege of ${D.name} is broken: the ${CV(A).adj} besiegers, worn down before a relief army that outnumbers them, give up the campaign and fall back.`, false, D);
    D.flags.victory = true; A.grudge[D.id] = (A.grudge[D.id] || 0) * .5; D.grudge[A.id] = (D.grudge[A.id] || 0) + 1;
  } else if (won && A && rd.war && (rd.kind === 'land' || rd.landed) && !rd.arrived && !rd.invested && !rd.sgDone && !(rd.relief && rd.relief.engaged)) {
    // a campaign that broke up on the road, never reaching the town nor meeting its army: no defence to celebrate
    log(rd.noRoad ? `The ${CV(A).adj} army can find no road to ${D.name} and turns back.` : `The ${CV(A).adj} march on ${D.name} comes to nothing: the army breaks up on the road and its ${CV(A).soldier}s straggle home.`, false, A);
    A.grudge[D.id] = (A.grudge[D.id] || 0) * .5;
  } else if (won) {
    const caught = rd.raiders.filter(r => r.captive !== undefined).length;
    if (caught && A) log(`${D.name} has beaten the ${folk(A)}: ${plural(caught, 'man', 'men')} of their stranded army are prisoners in its keep.`, false, D);
    else if (!rd.sunk) log(A ? `${D.name} has thrown back the ${folk(A)}! The ${CV(A).soldier}s retreat in disarray.` : `The pirates were driven back into the sea. ${D.name} stands!`, false, D);
    D.flags.victory = true; if (A) { A.grudge[D.id] = (A.grudge[D.id] || 0) * .5; D.grudge[A.id] = (D.grudge[A.id] || 0) + 1; }
    for (const v of S.villagers) if ((v.role === 'soldier' || pirateHand(v)) && v.state === 'defend' && v.guard === rd) event(v, `defended ${D.name} against ${A ? 'the ' + folk(A) : 'pirates'}`);
  } else {
    if (A) {
      const goal = rd.goal || 'riches', f = goal === 'riches' ? .35 : .15, take = (k, extra) => { const n = Math.floor(D[k] * (f + extra)); D[k] -= n; A[k] += n; return n; };
      const lf = take('food', rd.need === 'grain' ? .2 : 0), lw = take('wood', rd.need === 'timber' ? .2 : 0), ls = take('stone', rd.need === 'stone' ? .2 : 0), lg = take('gold', rd.need === 'gold' ? .2 : 0);
      A.grudge[D.id] = 0; D.grudge[A.id] = (D.grudge[A.id] || 0) + 2;
      const left = S.villagers.filter(v => v.k === D.id && fightsFor(v)).length;
      const conquest = CV(A).european && !CV(D).european;
      if (conquest) enslaveDefeated(A, D, RI(3, 8)); else if (AFRICAN.has(A.civ)) { A.captives = (A.captives || 0) + RI(5, 12); log(`${A.name} returns from ${D.name} with prisoners of war.`, false, A); }
      // a crown's seat never falls in a single battle; lesser towns fall only when small and stripped of defenders
      const seat = D === S.kingdoms.filter(k => k.civ === D.civ).reduce((a, b) => a.id < b.id ? a : b), alone = !S.kingdoms.some(k => k !== D && k.civ === D.civ);
      // a great captain takes towns outright that would only be plundered by a lesser commander, even a crown's seat
      const g = !!rd.gen;
      // between crowns, a town whose garrison is broken is occupied until the peace, whatever the war goal
      // a town whose keep still holds is not taken: the lower town is plundered and the castle stands
      const keepHeld = rd.war && !rd.keepTaken;
      if (keepHeld && rd.keepHp !== undefined) log(`The ${keepWord(D)} of ${D.name} holds out to the last: the ${CV(A).adj} cannot take the town, and march off with what they have plundered.`, true, D);
      if (!keepHeld && w && CV(A).european && CV(D).european && !conquest && (rd.keepTaken || (left <= (g ? 3 : 1) && rd.routed < rd.total * (g ? .5 : .35)))) { occupy(D, A, w); rd.annexed = true; }
      else if (!keepHeld && goal === 'land' && mayHold(A, D, D.fire.tx, D.fire.ty) && (!seat || (alone && conquest) || (g && D.pop < 90)) && D.pop < (conquest ? (g ? 140 : 70) : (g ? 80 : 32)) && left <= (g ? 3 : 1) && rd.routed < rd.total * (g ? .45 : .25)) { annex(D, A); rd.annexed = true; }
      else if (goal === 'land' && cedeDistrict(A, D, rd)) { }
      else log(`The ${folk(A)} carried off ${lf} sacks of food, ${lw} timber, ${ls} stone and ${lg} gold from ${D.name}.`, true, D);
    } else {
      const lf = Math.min(Math.floor(D.food), RI(10, 30)), lg = Math.min(Math.floor(D.gold), RI(4, 14)); D.food -= lf; D.gold -= lg; if (rd.haven) havenLoot(rd, lf, lg);
      log(`${rd.captain || 'The pirates'} sailed away with ${lf} sacks of food and ${lg} gold from ${D.name}.`, true, D);
    }
  }
  if (w && A) { w.wins[won ? D.civ : A.civ] = (w.wins[won ? D.civ : A.civ] || 0) + 1; scoreBattle(w, won ? D.civ : A.civ, won ? A.civ : D.civ, rd.total + (rd.defs ? rd.defs.length : 0)); }
  if (!w && rd.goal !== 'slaves') S.nextConflict = Math.max(S.nextConflict, dayNum() + RI(2, 5));
  if (rd.sunk) {
    for (const r of rd.raiders) if (r.state === 'aboard' || r.state === 'board') r.state = 'dead';
    // any still ashore are not lost with her: they are stranded (below)
    if (rd.landed && rd.raiders.some(r => r.state !== 'dead' && r.state !== 'home' && !r.landWar)) rd.stranded = true;
  }
  for (const sh of [rd.ship, rd.ship2]) if (sh && sh.sinking === undefined) {
    const aboard = rd.raiders.filter(r => r.state === 'board' || r.state === 'aboard');
    sh.cargo = aboard.filter(r => r.v).map(r => { r.v.hp = Math.max(3, r.hp); r.v.wounded = r.routed; return r.v; });
    const back = sh.route.slice().reverse();
    if (rd.kind === 'pirate') {
      // home to the haven: the crew come ashore with their share of the plunder
      const P = S.kingdoms[rd.haven];
      shipTrip(sh, back, 'home', () => { const q = sh.home ? [(sh.home.tx + sh.home.w / 2) * T, (sh.home.ty + sh.home.h) * T] : null; for (const v of sh.cargo || []) { if (P && !P.abandoned) { v.k = P.id; restoreSoldier(v, v.wounded, v.hp, q && [q[0] + R(-6, 6), q[1] + R(0, 4)]); } } sh.cargo = null; sh.remove = true; if (P && !P.abandoned) log(`The pirate ship ${sh.name} drops anchor at ${P.name} again${rd.lootHome ? ', low in the water with plunder' : ''}.`, false, P); });
    }
    else shipTrip(sh, back, 'home', () => { const q = sh.home ? [(sh.home.tx + sh.home.w / 2) * T + R(-6, 6), (sh.home.ty + sh.home.h) * T + R(0, 4)] : null; for (const v of sh.cargo || []) restoreSoldier(v, v.wounded, v.hp, q); sh.cargo = null; sh.remove = true; log(`The ${sh.name} is home, and ${A.name} welcomes back its ${CV(A).soldier}s.`, false, A); });
    for (const r of aboard) r.state = 'dead';
  }
  for (const ws of S.ships) if (ws.battle === rd) ws.battle = null;
  // a landing force that lost its transport: beaten, the men left ashore lay down their arms; victorious, they hold
  // the town until the fleet can bring them home
  if (rd.stranded) {
    const ashore = rd.raiders.filter(r => r.state !== 'dead' && r.state !== 'home');
    // the prisoners are marched into the town under guard (they are gone from the field only behind its doors)
    if (won && ashore.length) { for (const r of ashore) { r.state = 'flee'; r.captive = D.id; r.path = null; r.routed = true; r.homeRep = 0; if (r.v) event(r.v, `was taken prisoner at ${D.name}`); } log(`The ${A ? folk(A) : 'raiders'} stranded at ${D.name} lay down their arms: ${plural(ashore.length, 'man', 'men')} taken prisoner.`, true, D); }
    // the victors make their own way home, overland if they can, and out of sight before they are counted home
    else for (const r of ashore) { r.state = 'flee'; r.landWar = true; r.path = null; r.homeRep = 0; r.stage = false; }
  }
  for (const r of rd.raiders) if (fighting(r)) { r.state = 'flee'; r.path = null; }
  for (const v of S.villagers) if (v.guard === rd) { v.guard = null; v.slot = undefined; v.coverPt = null; v.inCover = v.atCover = false; }
  warResult(rd, won, D, A);
  if (S.raid === rd) { S.raid = null; if (cam.follow === 'raid') { const nx = S.raids.find(r => r.phase === 'land') || S.raids[0]; if (nx) S.raid = nx; else { cam.follow = null; cam.next = 8; } } }
}
// the losing town gives up a district on the side the enemy came from; it becomes a new town under the victor's flag
function cedeDistrict(A, D, rd) {
  const [ox, oy] = rd.kind === 'land' ? [A.fire.tx, A.fire.ty] : rd.land, fx = D.fire.tx, fy = D.fire.ty, a0 = Math.atan2(oy - fy, ox - fx);
  const inSector = (x, y, wide) => { const d = Math.hypot(x - fx, y - fy); if (d < 9) return false; let da = Math.abs(Math.atan2(y - fy, x - fx) - a0); if (da > Math.PI) da = 2 * Math.PI - da; return da < wide; };
  let wide = 1, district = [];
  for (; wide <= 1.8; wide += .4) { district = S.buildings.filter(b => b.k === D.id && inSector(b.tx, b.ty, wide)); if (district.filter(b => b.type === 'house').length >= 3) break; }
  wide = Math.min(wide, 1.8);
  if (district.filter(b => b.type === 'house').length < 3) return false;
  const cx = Math.round(district.reduce((s, b) => s + b.tx, 0) / district.length), cy = Math.round(district.reduce((s, b) => s + b.ty, 0) / district.length) + 2;
  let best = null, bs = 1e9;
  for (let ty = cy - 7; ty <= cy + 7; ty++) for (let tx = cx - 7; tx <= cx + 7; tx++) {
    let ok = true, cost = 0;
    for (let y = ty - 4; y <= ty && ok; y++) for (let x = tx - 1; x <= tx + 2; x++) { if (!inB(x, y)) { ok = false; break; } const i = idx(x, y); if (tile[i] < 2 || tile[i] === 5 || landComp[i] !== D.comp || occ[i] === 5) { ok = false; break; } if (occ[i] >= 3) cost += 3; else if (occ[i]) cost++; }
    if (!ok || S.kingdoms.some(K => Math.hypot(K.fire.tx - tx, K.fire.ty - ty) < 13)) continue;
    const sc = cost + Math.hypot(tx - cx, ty - cy) * .5; if (sc < bs) { bs = sc; best = { tx, ty }; }
  }
  if (!best || !mayHold(A, D, best.tx, best.ty)) return false;   // colonize.js: no European town in the fever country
  if (nearOwnTown(A.civ, best.tx, best.ty)) return false;   // the victor already has a town hard by: no second one is carved out beside it
  const x0 = best.tx - 1, x1 = best.tx + 2, y0 = best.ty - 4, y1 = best.ty, hit = (bx, by, bw, bh) => bx <= x1 && bx + bw - 1 >= x0 && by <= y1 && by + bh - 1 >= y0;
  for (const b of S.buildings.slice()) if (hit(b.tx, b.ty, b.w, b.h)) { setOcc(b, 0); S.buildings.splice(S.buildings.indexOf(b), 1); for (const v of S.villagers) if (v.home === b) v.home = null; for (const s of S.ships) if (s.home === b) s.remove = true; }
  for (const f of S.farms.slice()) if (hit(f.tx, f.ty, f.w, f.h)) { for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) occ[idx(f.tx + x, f.ty + y)] = 0; S.farms.splice(S.farms.indexOf(f), 1); }
  const where = dirWord(cx - fx, cy - fy);
  const K = makeKingdom(A.civ, best.tx, best.ty, { techs: A.techs, parent: A.id });
  const give = (k, n) => { const m = Math.min(D[k], n); D[k] -= m; K[k] += m; }; give('wood', 40); give('stone', 25); give('food', 80); give('gold', 15);
  const moved = new Set();
  for (const b of S.buildings) if (b.k === D.id && inSector(b.tx, b.ty, wide)) { b.k = K.id; moved.add(b); b._berths = null; }
  for (const f of S.farms) if (f.k === D.id && inSector(f.tx, f.ty, wide)) f.k = K.id;
  for (const s of S.ships) if (s.home && moved.has(s.home)) s.k = K.id;
  let people = 0;
  for (const v of S.villagers) if (v.k === D.id && v.home && moved.has(v.home)) { v.k = K.id; people++; event(v, `came under the flag of ${CIV[A.civ].crown}`); if (v.state === 'refuge' || v.state === 'defend') { v.hidden = false; v.state = 'idle'; v.guard = null; v.timer = R(1, 3); [v.x, v.y] = gatePos(K); } }
  for (const r of rd.raiders) if (r.v && r.state !== 'dead' && r.state !== 'home' && r.v.k === A.id && !r.routed && Math.random() < .5) { r.v.k = K.id; r.v.army = null; restoreSoldier(r.v, r.routed, r.hp); event(r.v, `took ${K.name} for ${A.name}`); r.state = 'home'; }
  rd.ceded = true;
  countPop(); assignHomes(); assignRoles(K); territorySoon();
  log(`${D.name} has ceded its ${where}ern district to ${A.name}. ${people} people now live under the ${CV(A).adj} flag in the new town of ${K.name}.`, true, A);
  if (!cam.locked) { cam.follow = null; cam.tx = K.fire.tx * T; cam.ty = K.fire.ty * T; cam.next = 45; cam.manualUntil = 0; }
  return true;
}
function annex(D, A, quiet) {
  const old = CV(D).adj;
  if (D.origCiv === undefined) D.origCiv = D.civ;
  D.conqAt = dayNum(); D.loyal = Math.min(D.loyal ?? 40, 40);
  D.civ = A.civ; crownsChanged(); D.banner = CIV[A.civ].banner; D.parent = A.id; D.grudge = {};
  if (!CIV[A.civ].european) for (const v of S.villagers) if (v.k === D.id && v.role === 'enslaved') { v.role = 'peasant'; v.enslaved = false; event(v, `was freed when ${D.name} fell to ${A.name}`); }
  for (const t of A.techs) if (!D.techs.includes(t)) D.techs.push(t);
  for (const rd of S.raids.slice()) if (rd.def === D.id && rd.att >= 0 && S.kingdoms[rd.att].civ === A.civ) { for (const r of rd.raiders) if (fighting(r)) { r.state = 'flee'; r.path = null; } }
  if (!quiet) log(`${D.name} has fallen! The ${old} town now flies the flag of ${CIV[A.civ].crown}.`, true, A);
  territorySoon();
}
function updDefenses(dt) {
  for (const rd of S.raids) {
    if (!rd.sighted) continue;
    // in a rising the towers are only manned while some of the colonists still stand, and the fight is in the streets
    if (rd.revolt && !(rd.defs && rd.defs.length)) continue;
    const targets = (rd.live || []).concat((rd.guns || []).filter(g => !g.dead && !rd.gunsLost)); if (!targets.length) continue;
    const D = S.kingdoms[rd.def], gun = has(D, 'gun'), fort = has(D, 'fort');
    const shooters = built(D, 'tower').map(b => ({ o: b, x: b.tx * T + 4, y: b.ty * T - 10 }));
    const k = keepRect(D); shooters.push({ o: D.flags, x: (k.tx + 1.5) * T, y: k.ty * T - 4 }, ...wallShooters(D));
    for (const s of shooters) {
      s.o.cd = (s.o.cd || 0) - dt * (rd.revolt ? .5 : 1); if (s.o.cd > 0) continue;
      const onWall = s.o && s.o.t, tgt = nearestOf(targets, s, fort || (onWall && gun) ? 110 : 80); if (!tgt) continue;
      if (fort || (onWall && gun)) { s.o.cd = R(3, 4); shots.push({ x: s.x, y: s.y, tgt, kind: 'ball', sp: 110 }); for (let q = 0; q < 5; q++) spawnP('puff', s.x, s.y, R(-10, 10), R(-12, 2), R(.6, 1.2), [230, 230, 226]); Music.boom(); }
      else { s.o.cd = R(2, 3) * (gun ? .8 : 1); shots.push({ x: s.x, y: s.y, tgt, kind: gun ? 'musket' : 'arrow', sp: gun ? 200 : 120 }); if (gun) spawnP('puff', s.x, s.y, R(-4, 4), R(-6, 0), .6, [230, 230, 226]); }
    }
  }
}
