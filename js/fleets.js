'use strict';
/* The treasure fleets and the privateers.

   The gold and silver of a sea power's colonies was not sold where it was mined. It waited in the colonial ports for
   the fleet. Twice a year (in spring, and again in autumn, in the season of hurricanes) the galleons gathered at the
   colonial port nearest the mines and sailed home in convoy under escort: the Spanish Flota de Indias to Sevilla, the
   Brazil fleet to Lisboa. On arrival the crown took the royal fifth and the convoy tax (the avería), and the rest went
   to the colonists who had sent it. American silver flooded Europe and drove prices up: the price revolution.

   In war, the crowns licensed private captains to prey on the enemy's shipping: privateers, carrying letters of marque
   (Drake, Piet Heyn, the Dunkirkers). A privateer cruises off the enemy's ports and takes whatever it can catch; a
   treasure galleon taken is a fortune for the captor's town and a disaster for the crown that lost it. When peace comes
   the letters are revoked, and some privateers simply carry on as pirates. */
const BULLION = new Set(['silver', 'gold']);
const FLEET_NAME = { spanish: 'the Flota de Indias', portuguese: 'the Brazil fleet' };
const HOME_PORT = { spanish: 'Sevilla', portuguese: 'Lisboa', british: 'London', dutch: 'Amsterdam', french: 'La Rochelle' };
const ROYAL_CUT = .26;   // the royal fifth and the avería
const fleets = () => S.fleets || (S.fleets = []);
const fleetById = id => fleets().find(f => f.id === id);
// a sea power's colonial bullion waits in the colony for the fleet rather than being sold on the spot
const holdsBullion = K => mercantile(K.civ) && regionOf(K) !== 'europe';
const dockOf = K => bOfType(K, 'dock').find(d => d.progress >= 1 && dockBerths(d).length);
// where ships load at a town: its dock, or failing that the open roadstead off its shore
function portOf(K) {
  const d = dockOf(K); if (d) return dockBerths(d)[0];
  if (K._road !== undefined && K._roadAt === K.fire.tx) return K._road;
  let best = null, bd = 1e9; const { tx, ty } = K.fire;
  for (let dy = -14; dy <= 14; dy++) for (let dx = -14; dx <= 14; dx++) {
    const x = tx + dx, y = ty + dy; if (!inB(x, y) || !isSail(x, y)) continue;
    const dd = dx * dx + dy * dy; if (dd < bd) { bd = dd; best = [x * T + 4, y * T + 4, x, y]; }
  }
  K._road = best; K._roadAt = tx; return best;
}
const tdist = (a, b) => Math.hypot(a.fire.tx - b.fire.tx, a.fire.ty - b.fire.ty);
const fleetName = (civ, from) => civ === 'portuguese' && from && regionOf(from) === 'africa' ? 'the Mina fleet' : FLEET_NAME[civ] || `the ${CIV[civ].adj} treasure fleet`;

function homePort(civ) {
  const seat = seatOf(civ);
  const ds = crownTowns(civ).filter(K => regionOf(K) === 'europe').map(K => [K, portOf(K)]).filter(x => x[1]);
  ds.sort((a, b) => (b[0].name === HOME_PORT[civ]) - (a[0].name === HOME_PORT[civ]) || (b[0] === seat) - (a[0] === seat) || b[0].pop - a[0].pop);
  return ds[0] || null;
}
function sailFleet(civ) {
  const cols = crownTowns(civ).filter(K => holdsBullion(K) && K.bullion > 0);
  const total = cols.reduce((s, K) => s + K.bullion, 0); if (total < 30) return;
  const hp = homePort(civ); if (!hp) return;                       // nowhere to land it: the treasure waits
  // the fleet gathers at the colonial port nearest the richest mines
  const big = cols.reduce((a, b) => a.bullion > b.bullion ? a : b);
  const ports = crownTowns(civ).filter(K => regionOf(K) !== 'europe').map(K => [K, portOf(K)]).filter(x => x[1]).sort((a, b) => tdist(a[0], big) - tdist(b[0], big));
  if (!ports.length) return;
  const [FK, fb] = ports[0], [HK, hb] = hp;
  const route = wComp[idx(fb[2], fb[3])] === wComp[idx(hb[2], hb[3])] ? seaRoute(fb[2], fb[3], hb[2], hb[3]) : null;
  const shares = {}; for (const K of cols) { shares[K.id] = K.bullion; K.bullion = 0; }
  const f = { id: nextId++, civ, name: fleetName(civ, FK), value: total, left: total, got: 0, lost: 0, taken: [], shares, from: FK.id, to: HK.id, at: dayNum(), ships: 0, home: 0 };
  fleets().push(f);
  if (!route || route.length < 2) { deliverTreasure(f, total); finishFleet(f); return; }
  // the escort: a squadron of the crown's guard, stronger in wartime
  const esc = 1 + (has0(civ, 'galleon') ? 1 : 0) + (crownAtWar(civ) ? 1 : 0);
  for (let i = 0; i < esc; i++) {
    const s = makeShip([[fb[0], fb[1]]], 'warship', HK, { berth: hb, escort: f.id, task: 'gather', a: 0 });
    setTimeoutSim(s, .5 + i * 2.2, () => shipTrip(s, route, 'convoy', () => { s.task = 'moored'; }));
  }
  const n = clamp(Math.round(total / 70), 2, 6);
  for (let i = 0; i < n; i++) {
    const s = makeShip([[fb[0], fb[1]]], 'merchant', HK, { berth: hb, treasure: f.id, silver: total / n, task: 'gather', a: 0 });
    f.ships++;
    setTimeoutSim(s, 1.5 + i * 2.2, () => shipTrip(s, route, 'convoy', () => galleonHome(s)));
  }
  // a fleet that sails late from the Caribbean runs into the hurricanes
  const carib = regionOf(FK) === 'americas' && tLat(FK.fire.ty) < 32;
  if (carib && SI.i === 2 && Math.random() < .3) f.storm = dayNum() + 1;
  log(`${capFirst(f.name)} weighs anchor at ${FK.name}: ${plural(n, 'galleon')} carrying ${Math.round(total)} gold in ${cols.some(K => lodeOf(K) && lodeOf(K).ware === 'gold') ? 'gold and silver' : 'silver'}, under the guns of ${plural(esc, 'man-of-war').replace('man-of-wars', 'men-of-war')}, bound for ${HK.name}.`, true, FK);
}
// the treasure comes ashore: the crown's share into its chest, the rest to the colonists who sent it
function deliverTreasure(f, v) {
  if (v <= 0) return;
  f.left -= v; f.got += v;
  const royal = v * ROYAL_CUT; toCrown(f.civ, royal, 'treasure');
  const rest = v - royal;
  for (const id in f.shares) { const K = S.kingdoms[id]; if (K && !K.abandoned) K.gold += rest * f.shares[id] / f.value; else toCrown(f.civ, rest * f.shares[id] / f.value, 'treasure'); }
  // the price revolution: bullion pours into the home country and prices rise with it
  const H = S.kingdoms[f.to], m = H && mktOf(H);
  addCoin(H, v * lvl(m) * .35 * manilaShare());   // the silver is struck into coin at the home mint (pricerev.js)
 if (m) { const q = v / WARES.silver.base * .3; m.stock.silver += q; m.inflow.silver += q; }
}
function galleonHome(s) {
  const f = fleetById(s.treasure); s.fadeOut = true; s.task = 'in port'; setTimeoutSim(s, 6, () => { s.remove = true; });
  if (!f) return;
  deliverTreasure(f, s.silver); s.silver = 0; f.home++;
  if (f.home + f.taken.length + (f.sunk || 0) >= f.ships) finishFleet(f);
}
function finishFleet(f) {
  if (f.done) return; f.done = true;
  const H = S.kingdoms[f.to], C = S.crowns && S.crowns[f.civ];
  if (C) C.lastFleet = { at: dayNum(), got: Math.round(f.got), lost: Math.round(f.lost) };
  if (f.got > 0) log(`${capFirst(f.name)} drops anchor at ${H ? H.name : 'home'} with ${Math.round(f.got)} gold of treasure${f.lost > 0 ? ` (${Math.round(f.lost)} more was lost on the way)` : ''}. The crown takes its fifth, ${Math.round(f.got * ROYAL_CUT)} gold, and prices rise in the markets.`, true, H);
  else if (f.lost > 0) { log(`DISASTER! The whole of ${f.name} is lost: ${Math.round(f.lost)} gold of treasure will never reach ${H ? H.name : 'home'}.`, true, H); stabHit(f.civ, -10); }
}
// a treasure galleon goes down or is taken
function treasureLost(s, by) {
  const f = fleetById(s.treasure), v = s.silver || 0; s.silver = 0; if (!f || !v) return;
  s.prized = true;   // its own message says what became of it
  f.left -= v; f.lost += v;
  const K = by && by.k >= 0 ? S.kingdoms[by.k] : null;
  if (K) {
    f.taken.push(s.id);
    const prize = v * .85;
    if (VOLUNTEERS.has(K.civ)) K.gold += prize; else { toCrown(K.civ, prize * .2, 'prizes'); K.gold += prize * .8; }
    log(`${by.privateer ? `The ${CV(K).adj} privateer ${by.name} under Captain ${by.captain}` : K.civ === 'pirate' ? `The pirates of ${K.name}` : `The ${CV(K).adj} ${by.name}`} take${by.privateer || K.civ !== 'pirate' ? 's' : ''} the treasure galleon ${s.name} of ${f.name}! ${Math.round(prize)} gold of silver is carried off to ${K.name}.`, true, K);
  } else { f.sunk = (f.sunk || 0) + 1; log(`The treasure galleon ${s.name} of ${f.name} goes down with ${Math.round(v)} gold of silver aboard.`, true, S.kingdoms[f.from]); }
  if (f.home + f.taken.length + (f.sunk || 0) >= f.ships) finishFleet(f);
}
// prize money for an ordinary merchantman taken by a privateer
function prizeTaken(s, by) {
  const K = S.kingdoms[by.k], V = s.k >= 0 ? S.kingdoms[s.k] : null; if (!K) return;
  const v = s.type === 'slaver' ? 30 : 18;
  toCrown(K.civ, v * .2, 'prizes'); K.gold += v * .8;
  if (flavorCooldown <= 0 || Math.random() < .3) { flavorCooldown = R(30, 60); log(`Captain ${by.captain}'s privateer ${by.name} takes the ${V ? CV(V).adj + ' ' : ''}${shipLabel(s)} ${s.name} as a prize, worth ${v} gold to ${K.name}.`, false, K); }
}

// ---------- privateers ----------
function captainName(civ) { const C = CIV[civ], m = C.first.filter((_, i) => i % 2 === 0); return `${pick(m.length ? m : C.first)} ${pick(C.last.filter(Boolean)) || ''}`.trim(); }
function commission(w, me, foe) {
  const foeDocks = crownTowns(foe).map(K => [K, portOf(K)]).filter(x => x[1]); if (!foeDocks.length) return false;
  // the richest hunting grounds: the enemy's colonial ports, and above all the port its treasure sails from
  const sailing = fleets().find(f => f.civ === foe && !f.done);
  foeDocks.sort((a, b) => ((sailing && b[0].id === sailing.from) - (sailing && a[0].id === sailing.from)) || ((regionOf(b[0]) !== 'europe') - (regionOf(a[0]) !== 'europe')) || Math.random() - .5);
  const [TK, tb] = pick(foeDocks.slice(0, 2)), wc = wComp[idx(tb[2], tb[3])];
  const mine = crownTowns(me).map(K => [K, portOf(K)]).filter(x => x[1] && wComp[idx(x[1][2], x[1][3])] === wc).sort((a, b) => tdist(a[0], TK) - tdist(b[0], TK));
  if (!mine.length) return false;
  const [K, b] = mine[0], route = seaRoute(b[2], b[3], tb[2], tb[3]); if (!route || route.length < 3) return false;
  const s = makeShip([[b[0], b[1]]], 'warship', K, { berth: b, privateer: w.id, captain: captainName(me), task: 'gather', a: 0 });
  // cruise off the enemy port for a while, taking what comes by, then run home with the prizes
  const off = route.slice(0, Math.max(2, route.length - 2));
  shipTrip(s, off, 'cruise', () => { s.done = true; s.task = 'patrol'; setTimeoutSim(s, R(70, 140), () => goHome(s, () => { s.fadeOut = true; setTimeoutSim(s, 6, () => { s.remove = true; }); })); });
  w.marque = w.marque || {};
  if (!w.marque[me]) { w.marque[me] = true; log(`${capFirst(CIV[me].crown)} issues letters of marque against the ${folk({ civ: foe })}. Captain ${s.captain} fits out the ${s.name} at ${K.name} to prey on their shipping off ${TK.name}.`, true, K); }
  return true;
}
function privateersDaily() {
  for (const w of S.wars) {
    if (w.joint) continue;
    for (const [me, foe] of [[w.a, w.b], [w.b, w.a]]) {
      if (!CIV[me] || !CIV[me].european || VOLUNTEERS.has(me) || MUSLIM.has(me) || !CIV[foe] || !CIV[foe].european) continue;
      const out = S.ships.filter(s => s.privateer === w.id && !s.fadeOut && S.kingdoms[s.k] && S.kingdoms[s.k].civ === me).length;
      if (out >= 3 || Math.random() > .4) continue;
      commission(w, me, foe);
    }
  }
  // the letters of a war that is over are revoked; some crews carry on as pirates
  for (const s of S.ships) if (s.privateer && !s.fadeOut && s.sinking === undefined && !S.wars.some(w => w.id === s.privateer)) {
    const K = S.kingdoms[s.k]; s.fadeOut = true; s.task = 'flee'; s.hunt = null; setTimeoutSim(s, 8, () => { s.remove = true; });
    if (K && Math.random() < .3) { S.flags.exPriv = (S.flags.exPriv || 0) + 1; log(`With the peace, the privateer ${s.name} of ${K.name} has no more letters of marque. Captain ${s.captain} and the crew sail off to go on the account as pirates.`, false, K); }
  }
}

function fleetsDaily() {
  // a fleet in progress when the game was saved has arrived in the meantime
  for (const f of fleets()) if (f.restored && !f.done) { deliverTreasure(f, f.left); finishFleet(f); }
  // twice a year, spring and autumn, the treasure sails
  const slot = Math.floor(dayNum() / (YEAR / 2));
  if (S.flags.fleetSlot !== slot) {
    S.flags.fleetSlot = slot;
    for (const civ of new Set(S.kingdoms.map(K => K.civ))) if (mercantile(civ) && !fleets().some(f => f.civ === civ && !f.done)) sailFleet(civ);
  }
  for (const f of fleets()) {
    if (f.done) continue;
    // the hurricane
    if (f.storm && dayNum() >= f.storm) {
      f.storm = 0;
      const at = S.ships.filter(s => s.treasure === f.id && s.sinking === undefined && !s.fadeOut && tLat(s.y / T) < 35);
      const hit = shuffle(at).slice(0, Math.max(1, Math.ceil(at.length * R(.3, .7))));
      if (hit.length) { log(`A hurricane falls on ${f.name} in the Caribbean. ${plural(hit.length, 'galleon')} ${hit.length === 1 ? 'is' : 'are'} driven onto the reefs.`, true, S.kingdoms[f.from]); for (const s of hit) { treasureLost(s, null); sinkShip(s, null); } }
    }
    // galleons that have vanished without trace (lost in a way nothing else accounted for)
    const live = S.ships.filter(s => s.treasure === f.id && !s.remove);
    if (!live.length && f.left > .5 && dayNum() - f.at > 1) { f.lost += f.left; f.left = 0; finishFleet(f); }
  }
  // the escorts of a fleet that is home stand down
  for (const s of S.ships) if (s.escort && s.task === 'moored') { const f = fleetById(s.escort); if (!f || f.done) { s.fadeOut = true; s.task = 'in port'; setTimeoutSim(s, 6, () => { s.remove = true; }); } }
  if (fleets().length > 12) S.fleets = fleets().filter(f => !f.done).concat(fleets().filter(f => f.done).slice(-6));
  privateersDaily();
}
