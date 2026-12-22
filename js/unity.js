'use strict';
/* A realm's towns stand by each other, and each town weighs what its crown is worth to it.

   Grain. A town in want is sent grain by its sister towns: by cart where a road joins them, by ship where they share a
   sea. The mother country sends timber, stone and grain to its young colonies.

   Soldiers. In a war the crown draws companies from its safe towns to garrison those on the frontier and those under
   siege, rather than leaving each town to defend itself alone.

   Loyalty. A town's loyalty to its crown rises with the help it is given and the stability of the crown, and falls with
   distance from the seat, with conquest, with forced levies, war taxes, unpaid garrisons and hunger left unrelieved.
   A disloyal town evades its taxes. A town pushed past bearing rises (the Comuneros of Castile in 1520, the Dutch in
   1568, Catalonia and Portugal in 1640), and where a rival crown is near it may throw off its allegiance and offer itself
   to that crown instead. */
const landOf = K => landComp[idx(K.fire.tx, K.fire.ty)];
const reliefShips = () => S.ships.filter(s => s.relief && s.sinking === undefined).length;

// ---------- grain and supplies ----------
function sendRelief(D, R, what, sea) {
  // what: { food, wood, stone }
  for (const g in what) D[g] -= what[g];
  const loss = sea ? .95 : .85, land = () => { for (const g in what) R[g] = (R[g] || 0) + what[g] * loss; R.helped = (R.helped || 0) + (what.food || 0) * .3 + ((what.wood || 0) + (what.stone || 0)) * .1; };
  if (!sea || reliefShips() >= 8) { land(); return; }
  // the grain ship can be watched on its way
  const a = portOf(D), b = portOf(R), route = a && b ? seaRoute(a[2], a[3], b[2], b[3], true) : null;
  if (!route || route.length < 2) { land(); return; }
  const s = makeShip([[a[0], a[1]]], 'merchant', D, { berth: a, relief: true, task: 'relief', a: 0 });
  shipTrip(s, route, 'relief', () => { land(); s.task = 'in port'; s.fadeOut = true; setTimeoutSim(s, 6, () => { s.remove = true; }); });
}
function reachBy(D, R) {
  if (landOf(D) >= 0 && landOf(D) === landOf(R) && tdist(D, R) < 160 * GS) return 'land';
  const a = portOf(D), b = portOf(R);
  if (a && b && wComp[idx(a[2], a[3])] === wComp[idx(b[2], b[3])]) return 'sea';
  return null;
}
function shareGrain(civ, ts) {
  const need = ts.filter(K => !K.abandoned && (K.famine || K.food < K.pop * .9));
  if (!need.length) return;
  const spare = ts.filter(K => !underAttack(K) && !K.famine && K.food > K.pop * 3 + 40);
  for (const R of need) {
    const want = K => K.pop * 2.5 - K.food;
    let best = null, bd = 1e9, how = null;
    for (const D of spare) { if (D === R || D.food <= D.pop * 3 + 40) continue; const h = reachBy(D, R); if (!h) continue; const d = tdist(D, R) * (h === 'sea' ? .6 : 1); if (d < bd) { bd = d; best = D; how = h; } }
    if (!best) continue;
    const amt = Math.min(want(R), (best.food - best.pop * 3 - 40) * .5); if (amt < 8) continue;
    sendRelief(best, R, { food: amt }, how === 'sea');
    if (R.famine || Math.random() < .15) log(`${best.name} sends ${Math.round(amt)} sacks of grain ${how === 'sea' ? 'by ship' : 'by cart'} to ${R.name}${R.famine ? ', where the people are starving' : ''}.`, false, R);
  }
}
// the mother country keeps its young colonies supplied
function supplyColonies(civ, ts) {
  if (!CIV[civ].european || VOLUNTEERS.has(civ)) return;
  const home = ts.filter(K => regionOf(K) === 'europe' && portOf(K)).sort((a, b) => b.pop - a.pop)[0]; if (!home) return;
  for (const C of ts) {
    if (C === home || regionOf(C) === 'europe' || C.pop > 40 || (C.wood > 40 && C.food > C.pop * 2)) continue;
    if ((C.suppliedAt || -9) > dayNum() - 2 || reachBy(home, C) !== 'sea') continue;
    const what = { wood: Math.min(30, Math.max(0, home.wood - 60)), stone: Math.min(15, Math.max(0, home.stone - 30)), food: Math.min(40, Math.max(0, home.food - home.pop * 3)) };
    for (const g in what) if (what[g] < 1) delete what[g];
    if (!Object.keys(what).length) continue;
    C.suppliedAt = dayNum(); sendRelief(home, C, what, true);
  }
}

// ---------- soldiers ----------
function threatOf(K, foes) {
  if (underAttack(K)) return 3;
  let d = 1e9; for (const O of S.kingdoms) if (foes.has(O.civ) && !O.abandoned) d = Math.min(d, tdist(K, O));
  return d < 50 * GS ? 2 : d < 90 * GS ? 1 : 0;
}
function reinforce(civ, ts) {
  const foes = new Set(S.wars.filter(w => w.a === civ || w.b === civ).map(w => w.a === civ ? w.b : w.a)); if (!foes.size) return;
  const away = new Set(awayVillagers()), sol = new Map();
  for (const v of S.villagers) if (v.role === 'soldier' && !v.hidden && !v.guard && !v.merc && !away.has(v)) { const a = sol.get(v.k); if (a) a.push(v); else sol.set(v.k, [v]); }
  const thr = new Map(ts.map(K => [K.id, threatOf(K, foes)]));
  const needy = ts.filter(K => thr.get(K.id) >= 2 && (sol.get(K.id) || []).length < K.pop * (thr.get(K.id) === 3 ? .25 : .15)).sort((a, b) => thr.get(b.id) - thr.get(a.id));
  let moves = 0;
  for (const R of needy) {
    if (moves >= 2) break;
    const donors = ts.filter(D => D !== R && thr.get(D.id) === 0 && (sol.get(D.id) || []).length > D.pop * .05 + 3 && landOf(D) === landOf(R) && tdist(D, R) < 140 * GS).sort((a, b) => tdist(a, R) - tdist(b, R));
    const D = donors[0]; if (!D) continue;
    const pool = sol.get(D.id), n = Math.min(4, pool.length - Math.ceil(D.pop * .05 + 3)); if (n <= 0) continue;
    const [gx, gy] = gatePos(R);
    for (const v of pool.splice(0, n)) { interrupt(v); v.k = R.id; v.home = null; v.x = gx + R_(-8, 8); v.y = gy + R_(2, 8); event(v, `marched from ${D.name} to strengthen the garrison of ${R.name}`); }
    R.helped = (R.helped || 0) + n * 3; moves++;
    log(`${capFirst(CIV[civ].crown)} sends ${plural(n, CV(D).soldier)} from ${D.name} to ${underAttack(R) ? 'relieve the siege of' : 'garrison the frontier town of'} ${R.name}.`, underAttack(R), R);
  }
  if (moves) { assignHomes(); countPop(); }
}
const R_ = (a, b) => R(a, b);

// ---------- loyalty ----------
function loyalTarget(K, C, seat) {
  let t = 62;
  if (K === seat) t += 25;
  else {
    t -= Math.min(22, tdist(K, seat) / (30 * GS));
    if (regionOf(K) !== regionOf(seat)) t -= 8;
  }
  if (K.origCiv && K.origCiv !== K.civ) t -= Math.max(0, 25 - (dayNum() - (K.conqAt || 0)) * .6);   // the memory of conquest fades over a few decades
  t += C.stab * .15 + (C.ruler.adm - 3) * 2 + (C.ruler.dip - 3) * 2;
  t += Math.min(15, (K.helped || 0) * .6);
  t -= Math.min(20, (K.burden || 0) * .5);
  if (K.unpaid > 1) t -= 8;
  if (K.famine > 1 && !(K.helped > 2)) t -= 12;
  t -= S.wars.filter(w => w.a === K.civ || w.b === K.civ).length * 4;
  if (C.lastDefault !== undefined && dayNum() - C.lastDefault < YEAR) t -= 6;
  t -= clamp((1 - rwOf(K)) * 40, 0, 12);
  t += estatesLoyal(K.civ);
  t -= faithLoyal(K);   // reformation.js: a town not of its crown's faith   // wages that buy less each year
  if (dayNum() - (C.debasedAt ?? -1e9) < YEAR * 2) t -= 5;
  return clamp(t, 0, 100);
}
const loyaltyMul = K => K.loyal === undefined ? 1 : .55 + .45 * K.loyal / 100;   // a disloyal town hides what it can from the tax-farmers
function rivalFor(K) {
  let best = null, bd = 1e9;
  for (const O of S.kingdoms) {
    if (O.abandoned || O.civ === K.civ || VOLUNTEERS.has(O.civ) || O.civ === 'pirate' || allied(O.civ, K.civ) || !S.crowns[O.civ]) continue;
    if (landOf(O) !== landOf(K)) continue;
    const d = tdist(K, O); if (d < bd && d < 90 * GS) { bd = d; best = O; }
  }
  return best;
}
function rising(K, civ) {
  const C = S.crowns[civ], R = rivalFor(K), old = CIV[civ].crown;
  // throwing off the crown: the town goes over to the nearest rival, the more readily if it was once theirs
  if (R && (K.loyal < 10 || K.origCiv === R.civ) && seatOf(civ) !== K && Math.random() < .6) {
    const back = K.origCiv === R.civ;
    annex(K, R, true); K.loyal = 55; K.burden = 0; K.helped = 0;
    log(`REVOLT! ${K.name} throws off the rule of ${old} and ${back ? `returns to its old allegiance, to ${CIV[R.civ].crown}` : `offers itself to ${CIV[R.civ].crown}`}.`, true, K);
    stabHit(civ, -10);
    for (const T2 of S.kingdoms) if (T2.civ === civ) T2.grudge[R.id] = (T2.grudge[R.id] || 0) + 2;
    return;
  }
  // a rising: the tax rolls are burnt, the garrison melts away, and the crown must make concessions
  const lost = Math.floor(Math.max(0, K.gold) * .3); K.gold -= lost;
  const sol = S.villagers.filter(v => v.k === K.id && v.role === 'soldier');
  for (const v of sol.slice(0, Math.ceil(sol.length / 2))) { v.role = 'peasant'; v.guard = null; event(v, `joined the rising in ${K.name}`); }
  K.burden = 0; K.loyal = Math.min(100, K.loyal + 25); K.liberties = dayNum() + YEAR;   // the crown confirms the town's old liberties
  log(`RISING! The people of ${K.name} rise against ${rulerFull(civ)}: the tax rolls are burnt and the garrison goes over to them. The crown confirms the town's old liberties to buy peace.`, true, K);
  stabHit(civ, -6);
}
function loyaltyDaily(civ, ts) {
  const C = S.crowns[civ], seat = seatOf(civ); if (!C || !seat) return;
  for (const K of ts) {
    if (K.origCiv === undefined) K.origCiv = K.civ;
    if (K.loyal === undefined) K.loyal = K === seat ? 90 : 70;
    K.loyal = clamp(K.loyal + (loyalTarget(K, C, seat) - K.loyal) * .08 + (K.liberties > dayNum() ? .5 : 0), 0, 100);
    K.helped = (K.helped || 0) * .9; K.burden = (K.burden || 0) * .9;
    if (K !== seat && K.loyal < 22 && !underAttack(K) && Math.random() < (22 - K.loyal) / 160) rising(K, civ);
  }
}

function unityDaily() {
  if (!S.crowns || dayNum() < 1) return;
  for (const civ in S.crowns) {
    if (VOLUNTEERS.has(civ)) continue;
    const ts = crownTowns(civ); if (!ts.length) continue;
    shareGrain(civ, ts);
    supplyColonies(civ, ts);
    reinforce(civ, ts);
    loyaltyDaily(civ, ts);
  }
}
