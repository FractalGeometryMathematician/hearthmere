'use strict';
/* Fleet battles: in a war, the crowns' men-of-war put to sea to find each other. The fleets meet on open water
   between their ports and fight it out ship against ship. The winner takes command of the sea and blockades the
   loser's nearest port, so its fishing boats and merchantmen stay tied up while the blockade holds. */

const seaBattles = () => S.seaBattles || (S.seaBattles = []);
const afloat = s => S.ships.includes(s) && s.sinking === undefined && !s.fadeOut;
// moored men-of-war of a crown, with the water body they lie in
function navyOf(civ) {
  return S.ships.filter(s => s.type === 'warship' && (s.task === 'moored' || s.task === 'patrol' || s.task === 'home') && s.berth && afloat(s) && !s.seaBattle && !s.battle && S.kingdoms[s.k] && S.kingdoms[s.k].civ === civ);
}
function navalDaily() {
  safely(warCruises);
  for (const w of S.wars) {
    if (seaBattles().some(b => b.war === w.id) || Math.random() > .4) continue;
    const A = navyOf(w.a), B = navyOf(w.b); if (!A.length || !B.length) continue;
    // a pair of fleets that share a sea: the nearest two squadrons
    let pair = null, pd = 1e9;
    for (const a of A) for (const b of B) {
      if (wComp[idx(a.berth[2], a.berth[3])] !== wComp[idx(b.berth[2], b.berth[3])]) continue;
      const d = Math.hypot(a.berth[2] - b.berth[2], a.berth[3] - b.berth[3]); if (d < pd && d < 700 * GS) { pd = d; pair = [a, b]; }
    }
    if (!pair) continue;
    const route = seaRoute(pair[0].berth[2], pair[0].berth[3], pair[1].berth[2], pair[1].berth[3]); if (!route || route.length < 2) continue;
    const mid = route[Math.floor(route.length / 2)], [mx, my] = mid, wc = wComp[idx(pair[0].berth[2], pair[0].berth[3])];
    const near = s => wComp[idx(s.berth[2], s.berth[3])] === wc && Math.hypot(s.x - mx, s.y - my) < 260 * GS * T;
    const fa = A.filter(near).slice(0, 7), fb = B.filter(near).slice(0, 7); if (!fa.length || !fb.length) continue;
    const off = S.kingdoms.filter(K => !K.abandoned).sort((p, q) => Math.hypot(p.fire.tx * T - mx, p.fire.ty * T - my) - Math.hypot(q.fire.tx * T - mx, q.fire.ty * T - my))[0];
    const sb = { id: nextId++, war: w.id, a: w.a, b: w.b, x: mx, y: my, name: off ? off.name : 'the open sea', t: 0, met: false, ships: [] };
    const tx = Math.floor(mx / T), ty = Math.floor(my / T);
    for (const s of fa.concat(fb)) {
      const at = waterTileNear(s.x, s.y) || [s.berth[2], s.berth[3]], r = seaRoute(at[0], at[1], tx + RI(-2, 2), ty + RI(-2, 2)) || seaRoute(at[0], at[1], tx, ty); if (!r) continue; s.timerF = null; s.hunt = null;
      s.seaBattle = sb; s.fleet = S.kingdoms[s.k].civ === w.a ? 'a' : 'b'; sb.ships.push(s);
      shipTrip(s, r, 'sortie', () => { s.done = true; s.task = 'patrol'; });
    }
    const na = sb.ships.filter(s => s.fleet === 'a').length, nb = sb.ships.length - na; if (!na || !nb) { for (const s of sb.ships) { s.seaBattle = null; goHome(s); } continue; }
    sb.start = [na, nb]; seaBattles().push(sb);
    log(`The ${CV(S.kingdoms[fa[0].k]).adj} fleet, ${plural(na, 'man-of-war').replace('man-of-wars', 'men-of-war')}, and the ${CV(S.kingdoms[fb[0].k]).adj} fleet, ${nb}, put to sea to seek each other out off ${sb.name}.`, true, S.kingdoms[fa[0].k]);
  }
}
// any clash of warships at sea becomes a battle of its own, joined by every man-of-war of either crown close by
let clashScan = 0;
function spotClashes(dt) {
  clashScan -= dt; if (clashScan > 0) return; clashScan = 1;
  for (const s of S.ships) {
    if (s.type !== 'warship' || !afloat(s) || seaBattleOf(s) || !s.hunt || s.hunt.type !== 'warship' || !afloat(s.hunt) || seaBattleOf(s.hunt) || s.k < 0 || s.hunt.k < 0) continue;
    const ca = S.kingdoms[s.k].civ, cb = S.kingdoms[s.hunt.k].civ, w = S.wars.find(w => (w.a === ca && w.b === cb) || (w.a === cb && w.b === ca)); if (!w) continue;
    // a skirmish of lone ships is not a battle: a battle wants squadrons, and comes at most every few months
    if (s.struck || s.hunt.struck || (w.lastSea !== undefined && S.t - w.lastSea < 1.5)) continue;
    if (S.ships.filter(o => o.type === 'warship' && afloat(o) && o.k >= 0 && [ca, cb].includes(S.kingdoms[o.k].civ) && Math.hypot(o.x - s.x, o.y - s.y) < 420).length < 3) continue;
    w.lastSea = S.t;
    const mx = (s.x + s.hunt.x) / 2, my = (s.y + s.hunt.y) / 2;
    // a second clash beside a battle already raging joins it
    const join = seaBattles().find(b => b.war === w.id && Math.hypot(b.x - mx, b.y - my) < 600);
    if (join) { for (const o of [s, s.hunt]) { o.seaBattle = join; o.fleet = S.kingdoms[o.k].civ === join.a ? 'a' : 'b'; if (!join.ships.includes(o)) join.ships.push(o); } continue; }
    const off = S.kingdoms.filter(K => !K.abandoned).sort((p, q) => Math.hypot(p.fire.tx * T - mx, p.fire.ty * T - my) - Math.hypot(q.fire.tx * T - mx, q.fire.ty * T - my))[0];
    const sb = { id: nextId++, war: w.id, a: ca, b: cb, x: mx, y: my, name: off ? off.name : 'the open sea', t: 0, met: true, ships: [] };
    for (const o of S.ships) { if (o.type !== 'warship' || !afloat(o) || seaBattleOf(o) || o.k < 0 || Math.hypot(o.x - mx, o.y - my) > 420) continue; const c = S.kingdoms[o.k].civ; if (c !== ca && c !== cb) continue; o.seaBattle = sb; o.fleet = c === ca ? 'a' : 'b'; sb.ships.push(o); }
    const na = sb.ships.filter(o => o.fleet === 'a').length; sb.start = [na, sb.ships.length - na];
    seaBattles().push(sb);
    log(`Battle off ${sb.name}! ${plural(sb.start[0], CV(S.kingdoms[s.k]).adj + ' warship')} against ${sb.start[1]} ${CV(S.kingdoms[s.hunt.k]).adj}, broadside to broadside.`, true, S.kingdoms[s.k]);
  }
}
function updSeaBattles(dt) {
  spotClashes(dt);
  const L = seaBattles(); if (!L.length) return;
  for (const sb of L.slice()) {
    sb.t += dt;
    const live = sb.ships.filter(s => afloat(s) && !s.struck), A = live.filter(s => s.fleet === 'a'), B = live.filter(s => s.fleet === 'b');
    if (!sb.met && A.some(a => B.some(b => Math.hypot(a.x - b.x, a.y - b.y) < 260))) {
      sb.met = true; log(`The fleets meet off ${sb.name}! ${A.length} ${CV(S.kingdoms[A[0].k]).adj} ships against ${B.length} ${CV(S.kingdoms[B[0].k]).adj}, broadside to broadside.`, true, S.kingdoms[A[0].k]);
      if (!cam.locked && !(S.raid && S.raids.includes(S.raid))) { cam.follow = null; cam.tx = sb.x; cam.ty = sb.y; cam.manualUntil = 0; cam.next = 60; }
    }
    // the fleets close on each other once both are at sea
    if (sb.met) for (const s of live) if (!s.hunt && s.task === 'patrol') { const foes = s.fleet === 'a' ? B : A, f = nearestOf(foes, s, 1e9); if (f) s.hunt = f, s.task = 'hunt', s.scan = 0; }
    const over = !sb.met ? sb.t > 400 : (!A.length || !B.length || sb.t > 420);
    if (over) endSeaBattle(sb, A, B);
  }
}
function endSeaBattle(sb, A, B) {
  S.seaBattles = seaBattles().filter(b => b !== sb);
  for (const s of sb.ships) s.seaBattle = null;
  const w = S.wars.find(w => w.id === sb.war);
  if (!sb.met) { for (const s of sb.ships) if (afloat(s)) goHome(s); log(`The fleets missed each other in the haze off ${sb.name}, and put back into port.`, false); return; }
  const lost = side => sb.ships.filter(s => s.fleet === side && !afloat(s)).length, struck = side => sb.ships.filter(s => s.fleet === side && afloat(s) && s.struck).length;
  // the beaten fleet is the one that lost the larger share of its ships, sunk or struck
  const n0 = side => Math.max(1, sb.ships.filter(s => s.fleet === side).length), harm = side => (lost(side) + struck(side) * .5) / n0(side);
  const ha = harm('a'), hb = harm('b'), win = hb > ha + .15 ? 'a' : ha > hb + .15 ? 'b' : null;
  const civOf = side => side === 'a' ? sb.a : sb.b, adj = side => CIV[civOf(side)].adj;
  if (!win) { log(`The battle off ${sb.name} ends with neither fleet beaten: ${lost('a')} ${adj('a')} and ${lost('b')} ${adj('b')} ships lost.`, true); for (const s of sb.ships) if (afloat(s)) goHome(s); return; }
  const lose = win === 'a' ? 'b' : 'a', W = sb.ships.find(s => s.fleet === win), WK = W && S.kingdoms[W.k];
  log(`Victory at sea off ${sb.name}! The ${adj(win)} fleet beats the ${adj(lose)}: ${lost(lose)} of their ships sunk${struck(lose) ? `, ${struck(lose)} limping home` : ''}, for ${lost(win)} of its own. The ${adj(win)} now command those waters.`, true, WK);
  if (w) { w.wins[civOf(win)] = (w.wins[civOf(win)] || 0) + 2; scoreBattle(w, civOf(win), civOf(lose), sb.ships.length * 4); }
  if (S.crowns && S.crowns[civOf(lose)]) S.crowns[civOf(lose)].lostAt = dayNum();
  for (const s of sb.ships) if (afloat(s) && s.fleet === lose) goHome(s);
  // the victors blockade the beaten crown's nearest port
  const ports = S.kingdoms.filter(K => K.civ === civOf(lose) && !K.abandoned && built(K, 'dock').length);
  for (const s of sb.ships) {
    if (s.fleet !== win || !afloat(s) || s.struck) continue;
    const port = ports.sort((p, q) => Math.hypot(p.fire.tx * T - s.x, p.fire.ty * T - s.y) - Math.hypot(q.fire.tx * T - s.x, q.fire.ty * T - s.y))[0];
    const berth = port && dockBerths(built(port, 'dock')[0])[0], from = waterTileNear(s.x, s.y);
    const r = berth && from && seaRoute(from[0], from[1], berth[2] + RI(-2, 2), berth[3] + RI(-2, 2));
    if (!r) { goHome(s); continue; }
    if (!sb.blockLog) { sb.blockLog = true; log(`The ${adj(win)} fleet sails to blockade ${port.name}: no ship will leave it while they hold the sea.`, false, WK); }
    shipTrip(s, r, 'blockade', () => { s.done = true; s.task = 'patrol'; setTimeoutSim(s, R(150, 260), () => goHome(s)); });
  }
}
// a fleet battle in progress, for the camera and the war bar
const seaBattleOf = s => s.seaBattle && seaBattles().includes(s.seaBattle) ? s.seaBattle : null;

// ---------- the war on trade ----------
// In wartime the men-of-war that are not wanted for a fleet action go cruising: some lie off the enemy's harbours
// (river ports too, up the river to the quays) in a standing blockade, the rest cruise the sea lanes for the enemy's
// merchantmen. A merchantman that is overhauled and battered strikes its colours and is carried home as a prize,
// cargo and all; the prize money goes to the captors' town and the crown takes its fifth. A blockaded port's
// fishing boats and merchantmen stay tied up, its trade dries up, and its prices climb (econ.js does the rest).
const prizeable = (s, by) => by && by.type === 'warship' && by.k >= 0 && (s.type === 'merchant' || s.type === 'slaver') && !s.treasure && !s.relief && s.k >= 0 && S.kingdoms[s.k] && atWar(s.k, by.k);
function takePrize(s, by) {
  const K = S.kingdoms[by.k], V = S.kingdoms[s.k]; if (!K || !V) return false;
  const h = s.hold; let worth = s.type === 'slaver' ? 24 : 14;
  if (h && h.amt) { worth += h.amt * (STAPLES[h.g] ? priceOf(K, h.g) : 1) * .5; if (typeof K[h.g] === 'number') K[h.g] += h.amt; }
  K.gold += worth * .8; toCrown(K.civ, worth * .2, 'prizes');
  // the prize crew sails her home under the captors' flag
  s.k = by.k; s.home = by.home; s.berth = by.berth; s.hold = null; s.hunt = null; s.timerF = null; s.hp = Math.max(2, s.hp); s.struck = false; s.prizeOf = V.civ;
  const w = warOf(K.civ, V.civ); if (w) { w.prizes = w.prizes || {}; w.prizes[K.civ] = (w.prizes[K.civ] || 0) + 1; if (typeof scoreBattle === 'function') scoreBattle(w, K.civ, V.civ, 3); }
  log(`The ${CV(V).adj} ${shipLabel(s)} ${s.name} strikes her colours to the ${CV(K).adj} ${by.name}, and is taken as a prize${h && h.amt ? ` with ${Math.round(h.amt)} loads of ${h.g === 'food' ? 'grain' : h.g} in her hold` : ''}. She is carried into ${K.name}.`, false, K);
  if (!goHomeSafe(s)) s.remove = true;
  return true;
}
function goHomeSafe(s) { if (!s.berth) return false; goHome(s); return true; }
// the crowns' warships at sea in wartime: assign each idle man-of-war a cruise or a blockade station
function warCruises() {
  for (const w of S.wars) for (const [me, foe] of [[w.a, w.b], [w.b, w.a]]) {
    const idle = S.ships.filter(s => s.type === 'warship' && s.task === 'moored' && s.berth && afloat(s) && !s.seaBattle && !s.struck && s.hp >= SHIP.warship.hp * .6 && S.kingdoms[s.k] && S.kingdoms[s.k].civ === me);
    if (!idle.length) continue;
    // the enemy's harbours this squadron can reach by sea, nearest first; the busiest get the blockade
    const ports = [];
    for (const E of S.kingdoms) if (E.civ === foe && !E.abandoned) for (const d of built(E, 'dock')) { const b = dockBerths(d)[0]; if (b) ports.push([E, b]); }
    if (!ports.length) continue;
    const foeNavy = S.ships.filter(o => o.type === 'warship' && afloat(o) && o.k >= 0 && S.kingdoms[o.k] && S.kingdoms[o.k].civ === foe).length;
    const mine = S.ships.filter(o => o.type === 'warship' && afloat(o) && o.k >= 0 && S.kingdoms[o.k] && S.kingdoms[o.k].civ === me).length;
    // the stronger navy can afford to blockade; the weaker keeps to commerce raiding, the guerre de course
    const blockFrac = mine > foeNavy * 1.3 ? .6 : mine >= foeNavy ? .35 : 0;
    for (const s of idle) {
      if (Math.random() > .5) continue;                 // a ship refits, waters and waits for orders some days
      const wc = wComp[idx(s.berth[2], s.berth[3])], reach = ports.filter(([E, b]) => wComp[idx(b[2], b[3])] === wc && Math.hypot(b[0] - s.x, b[1] - s.y) < 900 * GS * T / 8);
      if (!reach.length) continue;
      reach.sort((p, q) => (Math.hypot(p[1][0] - s.x, p[1][1] - s.y) - p[0].pop * 6) - (Math.hypot(q[1][0] - s.x, q[1][1] - s.y) - q[0].pop * 6));
      const [E, b] = reach[0], K = S.kingdoms[s.k];
      if (Math.random() < blockFrac) {
        // a standing blockade: lie off the harbour mouth (or the quays of a river port) for a week or more
        const r = seaRoute(s.berth[2], s.berth[3], b[2] + RI(-2, 2), b[3] + RI(-2, 2)) || seaRoute(s.berth[2], s.berth[3], b[2], b[3]); if (!r) continue;
        const told = (E.blockT || -99) < dayNum() - 3; E.blockT = dayNum();
        if (told) log(`${capFirst(CV(K).adj)} men-of-war lie off ${E.name}${river[idx(b[2], b[3])] ? ', up the river to its quays,' : ''} to blockade it: no ship goes in or out while they hold station.`, false, E);
        shipTrip(s, r, 'blockade', () => { s.done = true; s.task = 'patrol'; s.station = [s.x, s.y]; setTimeoutSim(s, R(DAY_SEC * 4, DAY_SEC * 9), () => { s.station = null; goHome(s); }); });
      } else {
        // a cruise: out along the enemy's trade lane, a good way short of its harbour, to wait for a sail
        const r = seaRoute(s.berth[2], s.berth[3], b[2], b[3]); if (!r || r.length < 4) continue;
        const part = r.slice(0, Math.max(2, Math.ceil(r.length * R(.45, .8))));
        shipTrip(s, part, 'cruise', () => { s.done = true; s.task = 'patrol'; setTimeoutSim(s, R(DAY_SEC * 1.5, DAY_SEC * 3), () => goHome(s)); });
      }
    }
  }
}
// a blockading ship that has chased a sail off its station comes back to it
function keepStation(s) {
  if (!s.station || s.task !== 'patrol' || s.hunt || s.i < s.pts.length) return;
  if (Math.hypot(s.x - s.station[0], s.y - s.station[1]) > 60) { const a = waterTileNear(s.x, s.y), b = waterTileNear(...s.station); const r = a && b && seaRoute(a[0], a[1], b[0], b[1]); if (r && r.length > 1) { s.pts = r; s.i = 1; s.done = true; } }
}
