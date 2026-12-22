'use strict';
/* War score, occupation, war exhaustion, peace treaties and truces, after the way wars run in the grand strategy
   games of the period: a war is won by beating armies in the field and occupying the enemy's towns. Both raise the
   war score, which runs from -100% to +100%. Each crown grows weary as the war drags on: casualties, defeats,
   blockades, occupied towns, plague and an empty treasury all add to its war exhaustion. A crown that is losing
   and exhausted sues for peace. The victor spends the war score on the treaty: occupied towns are ceded first,
   then gold. Every other occupied town goes back to its owner, and a truce keeps the two crowns apart for years. */

const TRUCE_DAYS = [8, 12];
// what a town is worth at the peace table, in war score
function townValue(K) { const seat = seatOf(K.occ ? K.occ.civ : K.civ) === K || (K.occ && K.occ.seat); return clamp(Math.round(6 + K.pop / 7 + (seat ? 18 : 0)), 6, 45); }
const occupiedBy = (w, civ) => S.kingdoms.filter(K => K.occ && K.occ.war === w.id && K.civ === civ && !K.abandoned);
function initWarScore(w) {
  if (w.bs) return;
  w.bs = { [w.a]: 0, [w.b]: 0 }; w.ex = { [w.a]: 0, [w.b]: 0 }; w.tick = 0; w.dead = { [w.a]: 0, [w.b]: 0 };
}
// the war score, seen from the side that declared the war: positive when the attacker is winning
function warScore(w) {
  initWarScore(w);
  const occ = civ => occupiedBy(w, civ).reduce((s, K) => s + townValue(K), 0);
  return clamp(Math.round(w.bs[w.a] - w.bs[w.b] + occ(w.a) - occ(w.b) + w.tick), -100, 100);
}
const scoreFor = (w, civ) => civ === w.a ? warScore(w) : -warScore(w);
const fmtScore = (w, civ) => { const s = scoreFor(w, civ); return (s > 0 ? '+' : '') + s + '%'; };
// a battle is worth more the more men were in it
function scoreBattle(w0, winCiv, loseCiv, size, dead) {
  // an ally's battle counts for the side it fights on in the war it joined
  const { root: w, A } = warCoalition(w0); initWarScore(w);
  const side = c => c in w.bs ? c : A.includes(c) ? w.a : w.b; winCiv = side(winCiv); loseCiv = side(loseCiv); if (winCiv === loseCiv) return;
  w.bs[winCiv] += Math.round(2 + Math.min(10, size / 4));
  w.ex[loseCiv] += .35 + Math.min(.7, size / 50); w.ex[winCiv] += .1 + Math.min(.3, size / 100);
  if (dead) { w.dead[loseCiv] += dead.lose || 0; w.dead[winCiv] += dead.win || 0; }
}
// a town taken in a war between crowns is occupied, not annexed: the treaty decides who keeps it
function occupy(D, A, w) {
  const from = D.occ && D.occ.war === w.id ? D.occ : { civ: D.civ, war: w.id, seat: seatOf(D.civ) === D };
  if (from.civ === A.civ) { releaseOcc(D, 'liberated'); return; }   // its own crown takes it back
  annex(D, A, true); D.occ = from;
  log(`${D.name} has fallen to the ${CV(A).adj}, and is under occupation. Who keeps it will be settled at the peace.`, true, A);
}
// an occupied town goes back to the crown that held it before the war
function releaseOcc(D, how) {
  const o = D.occ; if (!o) return; D.occ = null;
  const back = seatOf(o.civ) || S.kingdoms.find(K => K.civ === o.civ && !K.abandoned);
  if (!back) return;
  D.civ = o.civ; crownsChanged(); D.banner = CIV[o.civ].banner; D.parent = back.id; D.grudge = {};
  log(how === 'liberated' ? `${D.name} is liberated: the ${CIV[o.civ].adj} flag flies over it again.` : `${D.name} is handed back to ${CIV[o.civ].crown} under the peace.`, false, D);
  territorySoon();
}
function warsDaily() {
  for (const w of S.wars) {
    if (w.joint) continue; initWarScore(w);
    const days = dayNum() - w.start;
    // the war goal: holding the town the war was declared over ticks the score up, a little each day
    const T0 = S.kingdoms[w.target];
    if (T0) { if (T0.civ === w.a && T0.occ && T0.occ.war === w.id) w.tick = Math.min(25, w.tick + 2); else if (days >= 6 && w.bs[w.a] <= w.bs[w.b]) w.tick = Math.max(-25, w.tick - 1); }
    // war exhaustion: the long grind of the war, enemy boots on home soil, empty harbours, empty treasuries, plague
    for (const civ of [w.a, w.b]) {
      const mine = S.kingdoms.filter(K => K.civ === civ && !K.abandoned), lostTowns = S.kingdoms.filter(K => K.occ && K.occ.war === w.id && K.occ.civ === civ).length;
      const gold = mine.reduce((s, K) => s + K.gold, 0), seat = seatOf(civ), wk = seat ? weakness(seat).w : 1;
      w.ex[civ] += .15 + lostTowns * .4 + Math.min(3, mine.filter(K => built(K, 'dock').length && blockaded(K)).length) * .2 + (gold < mine.length * 12 ? .2 : 0) + (wk >= 1.6 ? .25 : 0);
    }
    if (w.sue) continue;
    // will either side make peace? the side that is behind and worn out sues; a crushed side capitulates
    const ws = warScore(w), lose = ws > 0 ? w.b : w.a, win = lose === w.a ? w.b : w.a, s = Math.abs(ws);
    let why = null;
    if (s >= 100) why = 'capitulates';
    // a war runs for a season at the least: neither crown talks peace in its first months unless crushed
    else if (days >= 10 && s >= 15 && w.ex[lose] >= 14) why = 'sues';
    else if (days >= 6 && s >= 60) why = 'sues';
    else if (days >= 12 && w.ex[w.a] >= 16 && w.ex[w.b] >= 16) why = 'exhausted';
    else if (days >= 40) why = 'exhausted';
    if (!why) continue;
    w.sue = { why, win: s >= 5 ? win : null, lose };
    log(why === 'capitulates' ? `${capFirst(CIV[lose].crown)} capitulates! Its armies beaten and its towns occupied, it must accept whatever terms are put to it.`
      : why === 'sues' ? `${capFirst(CIV[lose].crown)} sues for peace in the ${warName(w)}, ${s}% behind and worn out by the war.`
      : `Both crowns are exhausted by the ${warName(w)}. Their envoys meet to talk peace.`, true, seatOf(lose));
  }
}
// the treaty: the victor spends its war score on the towns it holds, then on gold
function settlePeace(w) {
  initWarScore(w);
  const ws = warScore(w), win = w.sue && w.sue.win !== undefined ? w.sue.win : ws > 4 ? w.a : ws < -4 ? w.b : null, lose = win === w.a ? w.b : w.a;
  let budget = win ? Math.abs(ws) : 0; const terms = [];
  const held = win ? occupiedBy(w, win).sort((a, b) => townValue(b) - townValue(a)) : [];
  for (const K of held) {
    const v = townValue(K);
    if (v <= budget && mayHold(K, { civ: K.occ.civ }, K.fire.tx, K.fire.ty)) { budget -= v; K.occ = null; terms.push(K.name); log(`By the treaty, ${K.name} passes to ${CIV[win].crown}.`, true, K); }
  }
  // everything else goes back to its owner
  for (const K of S.kingdoms) if (K.occ && K.occ.war === w.id) releaseOcc(K, 'returned');
  let gold = 0;
  if (win && budget >= 8) {
    const want = Math.round(budget * 2.5), from = S.kingdoms.filter(K => K.civ === lose && !K.abandoned), to = seatOf(win) || S.kingdoms.find(K => K.civ === win);
    const tot = from.reduce((s, K) => s + K.gold, 0);
    if (to && tot > 0) for (const K of from) { const n = Math.floor(Math.min(K.gold, want * K.gold / tot)); K.gold -= n; to.gold += n; gold += n; }
    if (gold) terms.push(`${gold} gold in reparations`);
  }
  innsAtPeace(w, win);
  const head = win ? `Peace! The ${warName(w)} is over, and the ${CIV[win].folk || CIV[win].adj} have won, ${fmtScore(w, win)}.` : `The ${warName(w)} ends in a white peace: no town changes hands.`;
  log(head + (terms.length ? ` ${capFirst(CIV[lose].crown)} gives up ${terms.join(', ')}.` : ''), true, win ? seatOf(win) : null);
  if (win) { for (const K of S.kingdoms) if (K.civ === lose) for (const V of S.kingdoms) if (V.civ === win) K.grudge[V.id] = (K.grudge[V.id] || 0) + 1; if (S.crowns && S.crowns[lose]) stabHit(lose, -Math.round(4 + Math.abs(ws) / 8)); }
  (S.truces = S.truces || []).push({ a: w.a, b: w.b, until: dayNum() + RI(...TRUCE_DAYS) });
  territorySoon();
}
const inTruce = (a, b) => (S.truces || []).some(t => t.until > dayNum() && ((t.a === a && t.b === b) || (t.a === b && t.b === a)));
