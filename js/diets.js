'use strict';
/* Estates and parliaments. A Christian crown of Europe could not simply tax as it pleased: new taxes had to be granted
   by an assembly of its estates (the clergy, the nobility and the towns): the Cortes of Castile, the English
   Parliament, the States General of the Netherlands, the Imperial Diet, the Polish Sejm. Each estate is more or less
   content with the crown. When the crown needs money (above all for a war, and as the price revolution erodes the
   old assessments) it summons the assembly and asks for a grant. A content assembly votes it and has its
   grievances heard. A discontented one refuses, and the crown must either back down or levy the money anyway.
   - Levying without consent builds absolutism, but it angers the estates, and where their power is still real
     they take up arms: the Comuneros of 1520, the Dutch Revolt of 1568, the English Civil War, the Fronde.
   - The winner of such a war decides the realm's future: a crown that wins rules without its estates, as in France
     after 1614. Estates that win hold the purse, and because the money is now voted by the taxpayers themselves,
     bankers lend more cheaply, as the Dutch and later the English found.
   - In the Age of Absolutism, standing armies tilt the balance toward the crown. Poland's nobles hold the liberum
     veto after 1652, and a single deputy can break up the Sejm. */
const DIETS = {
  spanish: { name: 'the Cortes of Castile', pl: true, grant: 'servicio', absol: 45, w: { clergy: .15, nobles: .25, towns: .6 } },
  portuguese: { name: 'the Cortes of Portugal', pl: true, grant: 'pedido', absol: 45, w: { clergy: .25, nobles: .35, towns: .4 } },
  british: { name: 'Parliament', grant: 'subsidy', absol: 38, w: { clergy: .15, nobles: .35, towns: .5 } },
  french: { name: 'the Estates-General', pl: true, grant: 'aid', absol: 62, w: { clergy: .3, nobles: .4, towns: .3 } },
  dutch: { name: 'the States General', pl: true, grant: 'bede', absol: 22, w: { clergy: .1, nobles: .25, towns: .65 } },
  hre: { name: 'the Imperial Diet', grant: 'Common Penny', absol: 15, w: { clergy: .3, nobles: .45, towns: .25 } },
  austrian: { name: 'the Estates of Austria', pl: true, grant: 'contribution', absol: 35, w: { clergy: .25, nobles: .5, towns: .25 } },
  polish: { name: 'the Sejm', grant: 'pobór', absol: 10, w: { clergy: .15, nobles: .75, towns: .1 } },
  kalmar: { name: 'the Rigsdag', grant: 'land tax', absol: 32, w: { clergy: .25, nobles: .5, towns: .25 } },
};
const ESTATE_NAME = { clergy: 'clergy', nobles: 'nobles', towns: 'towns' };
// the calendar: the year, and the day within it (both the status line and the history read it the same way)
const yearNow = () => 1492 + Math.floor((dayNum() - 1) / YEAR), dayOfYear = () => (dayNum() - 1) % YEAR + 1;
function dietOf(civ) {
  const D = DIETS[civ], C = S.crowns && S.crowns[civ]; if (!D || !C) return null;
  if (!C.est) C.est = { absol: D.absol, sat: { clergy: 60, nobles: 58, towns: 56 }, last: null, next: dayNum() + RI(YEAR, YEAR * 3), grants: 0, refused: 0, forced: 0, reign: rulerName(civ) };
  return C.est;
}
const absolOf = civ => { const E = S.crowns && S.crowns[civ] && S.crowns[civ].est; return E ? E.absol : DIETS[civ] ? DIETS[civ].absol : 90; };
const dietAvg = (civ, E) => { const w = DIETS[civ].w; return E.sat.clergy * w.clergy + E.sat.nobles * w.nobles + E.sat.towns * w.towns; };
// a word for where the realm stands between crown and estates
function regimeWord(a) { return a >= 80 ? 'absolute monarchy' : a >= 60 ? 'the crown rules largely without its estates' : a >= 35 ? 'crown and estates share power' : a >= 15 ? 'the estates hold the purse' : 'the estates rule'; }

// what each estate wants, and how content it would settle
function satTarget(civ, C, E, e) {
  const r = C.ruler, ts = crownTowns(civ), wars = S.wars.filter(w => w.a === civ || w.b === civ).length;
  let t = 55 + C.stab * .12 - E.forced * 9 - Math.max(0, E.absol - 45) * .55;
  if (e === 'nobles') { t += (r.mil - 3) * 4 + (r.dip - 3) * 2 + Math.min(8, (C.grainOut || 0) / 40); if (C.regency) t += 6; }   // a minority is the great lords' chance
  if (e === 'towns') {
    const burden = ts.reduce((s, K) => s + (K.burden || 0), 0) / Math.max(1, ts.length);
    t -= Math.min(18, burden * 1.5) + wars * 6 - (r.adm - 3) * 3;
    t -= clamp((1 - (C.rwage || 1)) * 30, 0, 12);                               // dear bread and stagnant wages
    if (C.lastDefault !== undefined && dayNum() - C.lastDefault < YEAR * 2) t -= 10;   // the towns' merchants were among the lenders
    if (companyOf(civ)) t += 4;
  }
  if (e === 'clergy') { t += 5 + (r.dip - 3) * 2; if (has0(civ, 'humanism')) t -= 3; }
  return clamp(t, 0, 100);
}

function dietsDaily() {
  for (const civ in DIETS) {
    const C = S.crowns && S.crowns[civ], seat = seatOf(civ); if (!C || !seat) continue;
    const E = dietOf(civ);
    for (const e in E.sat) E.sat[e] = clamp(lerp(E.sat[e], satTarget(civ, C, E, e), .05), 0, 100);
    E.forced *= .995;
    // the Age of Absolutism: drilled standing armies, paid by the crown, need no lords to raise them
    if (S.age >= 3) E.absol = Math.min(95, E.absol + (has0(civ, 'standing') ? .06 : .025));
    // an able ruler builds up the crown's own officers, courts and revenues, and leans less on the estates
    if (C.ruler.adm >= 5 && !C.regency) E.absol = Math.min(95, E.absol + .01);
    if (C.regency) E.absol = Math.max(0, E.absol - .02);
    newReign(civ, C, E);
    if (E.revolt) { revoltRuns(civ, C, E, seat); continue; }
    if (dayNum() >= E.next || needsGrant(civ, C, E)) session(civ, C, E, seat);
    else if (E.absol > 25 && E.absol < 85 && Math.min(E.sat.nobles, E.sat.towns) < 25 && Math.random() < .008) takeUpArms(civ, C, E, seat);
  }
}
// a new ruler swears to the realm's privileges, and the estates take the measure of the new reign
function newReign(civ, C, E) {
  const now = rulerName(civ); if (E.reign === now) return;
  E.reign = now;
  for (const e in E.sat) E.sat[e] = lerp(E.sat[e], 60, .4);
  E.forced *= .5;
  if (E.absol < 55 && Math.random() < .5) log(`${rulerFull(civ)} swears before ${DIETS[civ].name} to uphold the ancient liberties of the realm.`, false, seatOf(civ));
}
// a crown at war with an empty chest cannot wait for the next regular session
function needsGrant(civ, C, E) {
  if (E.last !== null && dayNum() - E.last < YEAR) return false;
  return crownAtWar(civ) && (C.chest || 0) < 20 + crownTowns(civ).length * 4 && E.absol < 80;
}
// where the assembly meets: the seat, or another great town of the realm
function dietTown(civ) { const seat = seatOf(civ), ts = crownTowns(civ).filter(K => regionOf(K) === regionOf(seat)).sort((a, b) => b.pop - a.pop).slice(0, 3); return pick(ts); }

function session(civ, C, E, seat) {
  const D = DIETS[civ], war = crownAtWar(civ), rev = C.rev || 0, L = C.plevel || 1;
  E.last = dayNum();
  // a crown that has learned to rule without its estates seldom calls them
  E.next = dayNum() + Math.round(YEAR * (E.absol >= 70 ? R(8, 14) : R(2, 4)));
  if (E.absol >= 85 && !war) return;
  const where = dietTown(civ) || seat;
  const ask = Math.max(15, rev * YEAR * (war ? .45 : .2)), gap = Math.max(0, L - (C.assess || 1));
  // the vote: how content the estates are, how able the ruler's diplomacy, and whether the realm itself is in danger
  const defensive = S.wars.some(w => w.b === civ);
  let p = dietAvg(civ, E) / 100 * 1.4 - .3 + (C.ruler.dip - 3) * .05 + (defensive ? .15 : 0) - (war && !defensive ? .05 : 0) + E.absol / 400;
  if (civ === 'polish' && yearNow() >= 1652) p *= .5;   // the liberum veto: one deputy's objection dissolves the Sejm
  p = clamp(p, .05, .95);
  if (Math.random() < p) {
    const got = levyTowns(civ, ask);
    C.chest = (C.chest || 0) + got; C.tin && (C.tin.grant = (C.tin.grant || 0) + got);
    if (gap > .05) C.assess = (C.assess || 1) + gap * .5;   // new assessments to keep pace with prices
    E.grants++; E.absol = Math.max(0, E.absol - .3);
    for (const e in E.sat) E.sat[e] = Math.min(100, E.sat[e] + 3);   // their grievances are heard
    if (war || gap > .05 || Math.random() < .35) log(`${capFirst(D.name)} meet${D.pl ? '' : 's'} at ${where.name} and vote${D.pl ? '' : 's'} ${rulerFull(civ)} a ${D.grant} of ${Math.round(got)} gold${war ? ' for the war' : ''}${gap > .05 ? ', and the old tax assessments are raised to keep pace with prices' : ''}. In return the crown hears their grievances.`, false, where);
    return;
  }
  E.refused++;
  const sore = Object.keys(E.sat).sort((a, b) => E.sat[a] - E.sat[b])[0];
  // refused: the crown backs down, or takes the money anyway
  const bold = E.absol >= 50 || (war && (C.chest || 0) < 10) || C.ruler.mil >= 5 && Math.random() < .5;
  if (!bold) {
    stabHit(civ, -3); E.absol = Math.max(0, E.absol - .8);
    log(`${capFirst(D.name)}, led by the ${ESTATE_NAME[sore]}, refuse${D.pl ? '' : 's'} ${rulerFull(civ)} the ${D.grant} asked of them at ${where.name}. The crown gives way, and must make do.`, true, where);
    return;
  }
  const got = levyTowns(civ, ask * .8);
  C.chest = (C.chest || 0) + got; E.forced += 1; E.absol = Math.min(95, E.absol + 6);
  E.sat.towns = Math.max(0, E.sat.towns - 12); E.sat.nobles = Math.max(0, E.sat.nobles - 8);
  for (const K of crownTowns(civ)) K.burden = (K.burden || 0) + 4;
  log(`${capFirst(D.name)} refuse${D.pl ? '' : 's'} the ${D.grant}, and ${rulerFull(civ)} dissolves ${D.pl ? 'them' : 'it'} and collects ${Math.round(got)} gold anyway, by forced loans and royal decree. The ${ESTATE_NAME[sore]} cry tyranny.`, true, where);
  // where the estates still have teeth, they bite
  if (E.absol < 85 && Math.random() < (85 - E.absol) / 110 * (1 - dietAvg(civ, E) / 80)) takeUpArms(civ, C, E, seat);
}
// a grant is raised from the towns, in proportion to their wealth
function levyTowns(civ, amt) {
  const ts = crownTowns(civ), tot = ts.reduce((s, K) => s + Math.max(0, K.gold), 0); if (tot <= 0) return 0;
  let got = 0;
  for (const K of ts) { const v = Math.min(Math.max(0, K.gold) * .2, amt * Math.max(0, K.gold) / tot); K.gold -= v; got += v; }
  return got;
}

// the estates take up arms against the crown: the disaffected towns rise, and the war decides who rules
function takeUpArms(civ, C, E, seat) {
  const D = DIETS[civ], lead = E.sat.towns < E.sat.nobles ? 'towns' : 'nobles';
  const ts = crownTowns(civ).filter(K => K !== seat && !underAttack(K)).sort((a, b) => (a.loyal ?? 60) - (b.loyal ?? 60));
  const n = Math.min(ts.length, Math.max(1, Math.round(ts.length / 3)));
  if (!n) return;
  E.revolt = { at: dayNum(), lead, towns: ts.slice(0, n).map(K => K.id) };
  log(`REBELLION OF THE ESTATES! The ${lead === 'towns' ? 'towns and their militias' : 'great nobles and their retainers'} of ${CIV[civ].crown} take up arms against ${rulerFull(civ)} in defence of ${D.name} and the liberties of the realm. ${ts.slice(0, n).map(K => K.name).join(', ')} declare${n === 1 ? 's' : ''} for the rebels.`, true, seat);
  for (const K of ts.slice(0, n)) { K.loyal = Math.min(K.loyal ?? 50, 15); rising(K, civ); }
  stabHit(civ, -12, 'the estates are in arms');
}
// after a year or two of fighting, one side prevails
function revoltRuns(civ, C, E, seat) {
  const R0 = E.revolt; if (dayNum() - R0.at < YEAR * 1.5) return;
  const lost = R0.towns.filter(id => !S.kingdoms[id] || S.kingdoms[id].civ !== civ).length;
  const sol = S.villagers.filter(v => v.role === 'soldier' && S.kingdoms[v.k] && S.kingdoms[v.k].civ === civ).length;
  let crownOdds = .35 + (C.ruler.mil - 3) * .07 + E.absol / 250 + (has0(civ, 'standing') ? .15 : 0) + Math.min(.15, sol / 200) - lost * .08 + C.stab / 400;
  const D = DIETS[civ]; E.revolt = null;
  if (Math.random() < clamp(crownOdds, .1, .9)) {
    E.absol = Math.min(95, E.absol + 22); E.forced = 0;
    for (const e in E.sat) E.sat[e] = 40;
    log(`The rebellion of the estates is crushed. ${rulerFull(civ)} rules henceforth without ${D.name}, which ${D.pl ? 'are' : 'is'} seldom summoned again: taxes are now raised by royal decree.`, true, seat);
    stabHit(civ, 8);
  } else {
    E.absol = Math.max(0, E.absol - 25); E.forced = 0;
    for (const e in E.sat) E.sat[e] = 65;
    if (C.credit !== undefined && canBorrow(civ)) C.credit = Math.min(100, C.credit + 12);
    log(`The estates prevail. ${rulerFull(civ)} must accept that no tax may be raised without the consent of ${D.name}, and that ${D.pl ? 'they' : 'it'} will meet regularly. The bankers take note: a debt voted by the taxpayers will be paid.`, true, seat);
    stabHit(civ, -5);
  }
}

// ---------- what the balance of power does elsewhere ----------
// money voted by the taxpayers themselves is the safest loan in Europe
function estatesRate(civ) {
  const E = S.crowns && S.crowns[civ] && S.crowns[civ].est; if (!E) return 0;
  return E.absol < 30 && E.grants >= 2 ? -.02 : E.absol > 80 ? .01 : 0;
}
// how fast a crown can raise the old assessments on its own authority (the rest needs a grant)
function assessRate(civ) {
  if (!DIETS[civ]) return .004;
  const a = absolOf(civ); return a >= 60 ? .002 + (a - 60) / 40 * .004 : .0006;
}
// the towns' estate speaks for them: a town is more loyal to a crown that respects its liberties
const estatesLoyal = civ => { const E = S.crowns && S.crowns[civ] && S.crowns[civ].est; return E ? ((E.sat.towns - 50) * .12 - E.forced * 3) * (1 - E.absol / 130) : 0; };
const estatesStab = civ => { const E = S.crowns && S.crowns[civ] && S.crowns[civ].est; return E ? (dietAvg(civ, E) - 50) * .25 * (1 - E.absol / 130) - (E.revolt ? 20 : 0) : 0; };
