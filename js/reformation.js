'use strict';
/* The Reformation, 1517 to 1700.

   In 1517 Luther posts his theses at Wittenberg. Zwingli preaches at Zürich from 1519 and Calvin at Geneva from 1536.
   The new faith spreads from town to town along the roads of trade. It goes fastest where the printing press has
   come and where the old church is most resented, which is to say in the north. Each town holds a share of
   Protestants, and the larger that share grows the faster it grows, as neighbours convert neighbours.

   Crowns choose. Denmark and Sweden turn Lutheran in the 1520s and 1530s, Henry VIII breaks with Rome in 1534, and the
   Dutch become Calvinist. A crown that breaks with Rome seizes the church's lands (a windfall for the treasury, and a
   blow to the clergy in its estates), and its established church slowly converts its own towns.

   The Catholic crowns answer with the Inquisition in Spain, Portugal and the Papal States, and with the
   Counter-Reformation after the Council of Trent (1545), whose Jesuit colleges win back Poland, Austria and Bohemia.
   Persecution sends refugees abroad: Flemish weavers to England, Huguenots to the Netherlands, Puritans to New
   England. They take their skills and their savings with them.

   A town whose people do not share its crown's faith is restless. France has its Wars of Religion from 1562 to 1598,
   with the Massacre of St Bartholomew's Day in 1572, until the Edict of Nantes brings toleration; Louis XIV revokes
   it in 1685. The Empire has the Peace of Augsburg (1555), the Defenestration of Prague (1618) and the Thirty Years'
   War, until the Peace of Westphalia in 1648 ends the age of religious war. Until then Catholic and Protestant
   crowns find cause for war in faith alone, and allies within their own camp. */

const FAITH_NAME = { catholic: 'Catholic', lutheran: 'Lutheran', reformed: 'Calvinist', anglican: 'Church of England' };
const relCiv = c => !!CIV[c] && CIV[c].european && !MUSLIM.has(c) && !VOLUNTEERS.has(c) && c !== 'pirate';
const faithOf = civ => (S.crowns && S.crowns[civ] && S.crowns[civ].faith) || 'catholic';
const protestantCrown = civ => relCiv(civ) && faithOf(civ) !== 'catholic';
const faithCamp = civ => !relCiv(civ) ? null : protestantCrown(civ) ? 'protestant' : 'catholic';
const relEra = () => yearNow() >= 1525 && yearNow() < 1648;          // the age of the wars of religion
const relFlags = () => S.flags.ref || (S.flags.ref = {});
// the share of a town's people not of its crown's faith
const dissentOf = K => relCiv(K.civ) ? (protestantCrown(K.civ) ? 1 - (K.prot || 0) : K.prot || 0) : 0;
// which crowns broke with Rome, and how readily: the first year it might happen, the church they founded, the yearly pull
// [first year, church, yearly pull, share of the realm that must be Protestant first]
const REF_LEAN = { kalmar: [1523, 'lutheran', .45, 0], british: [1531, 'anglican', .4, 0], dutch: [1560, 'reformed', .35, .3], hre: [1526, 'lutheran', 0, 1], polish: [1550, 'reformed', .01, .7], french: [1560, 'reformed', .005, .7], austrian: [1560, 'lutheran', .005, .75] };
const REF_SEEDS = [[1517, 'Wittenberg', 51.9, 12.6, 'lutheran', .35], [1519, 'Zürich', 47.4, 8.5, 'reformed', .25], [1536, 'Geneva', 46.2, 6.1, 'reformed', .35]];

// how hard a crown presses its faith on dissenters (0 to 1), and what that is called
function relPolicy(civ) {
  const y = yearNow(), F = relFlags(), cath = !protestantCrown(civ), trent = y >= 1545;
  if (!relCiv(civ)) return { s: 0, name: '' };
  if (cath) {
    if (civ === 'spanish' || civ === 'portuguese' || civ === 'papal') return { s: 1, name: 'the Inquisition hunts out heresy' };
    if (civ === 'french') return F.revoked ? { s: .9, name: 'the Edict of Nantes is revoked: the dragonnades' } : F.nantes ? { s: .3, name: 'the Edict of Nantes: Huguenots tolerated in their own towns' } : { s: .5, name: 'heresy is a crime against the king' };
    if (civ === 'austrian') return y >= 1600 ? { s: .95, name: 'the Counter-Reformation: the Jesuits reconvert the land' } : { s: .15, name: 'the Protestant nobles are tolerated' };
    if (civ === 'hre') return F.augsburg ? { s: .1, name: 'the Peace of Augsburg: each prince chooses his faith' } : { s: .4, name: 'the Edict of Worms outlaws Luther' };
    if (civ === 'polish') return y >= 1570 ? { s: .9, name: 'the Jesuits win back the nobility' } : { s: .3, name: 'religious peace: no one is persecuted for faith, but the old church keeps its hold' };
    return { s: trent ? .5 : .3, name: 'heresy is punished' };
  }
  if (civ === 'dutch') return { s: .1, name: 'freedom of conscience: Catholics worship in private' };
  if (civ === 'british') return { s: .45, name: 'recusants are fined and priests hunted' };
  return { s: .4, name: 'the established church is enforced' };
}
const realmShare = civ => { const ts = S.kingdoms.filter(K => K.civ === civ && !K.abandoned), p = ts.reduce((s, K) => s + K.pop, 0); return p ? ts.reduce((s, K) => s + K.pop * (K.prot || 0), 0) / p : 0; };
const realmDissent = civ => { const ts = S.kingdoms.filter(K => K.civ === civ && !K.abandoned), p = ts.reduce((s, K) => s + K.pop, 0); return p ? ts.reduce((s, K) => s + K.pop * dissentOf(K), 0) / p : 0; };
function nearestTown(lat, lon) {
  let best = null, bd = 1e9;
  for (const K of S.kingdoms) { if (K.abandoned || !relCiv(K.civ) || regionOf(K) !== 'europe') continue; const d = Math.hypot(tLat(K.fire.ty) - lat, (tLon(K.fire.tx) - lon) * .7); if (d < bd) { bd = d; best = K; } }
  return best;
}
const townFaith = K => (K.prot || 0) >= .5 ? (K.pkind === 'reformed' && K.civ === 'french' ? 'Huguenot' : FAITH_NAME[K.pkind || 'lutheran']) : 'Catholic';

// ---------- the faith of the crowns ----------
function breakWithRome(civ, kind) {
  const C = S.crowns[civ]; if (!C) return;
  C.faith = kind; C.faithAt = dayNum();
  const ts = S.kingdoms.filter(K => K.civ === civ && !K.abandoned), chapels = S.buildings.filter(b => b.type === 'chapel' && ts.some(K => K.id === b.k)).length;
  const lands = Math.round(30 + chapels * 10);
  toCrown(civ, lands, 'church lands');
  const E = DIETS[civ] && dietOf(civ); if (E) E.sat.clergy = Math.max(0, E.sat.clergy - 25);
  stabHit(civ, -8);
  for (const K of ts) if (!K.pkind) K.pkind = kind;
  const how = kind === 'anglican' ? `breaks with Rome by the Act of Supremacy and makes itself head of the Church of ${CV(seatOf(civ) || ts[0]).adj === 'English' ? 'England' : 'the realm'}` : kind === 'lutheran' ? 'embraces the Lutheran confession' : 'adopts the Reformed faith of Geneva';
  log(`THE REFORMATION! ${capFirst(CIV[civ].crown)} ${how}. The monasteries are dissolved and their lands seized, bringing the crown ${lands} gold. The Pope excommunicates ${rulerFull(civ)}.`, true, seatOf(civ));
  if (S.kingdoms.some(K => K.civ === 'papal')) for (const K of S.kingdoms) if (K.civ === 'papal') { const o = seatOf(civ); if (o) K.grudge[o.id] = (K.grudge[o.id] || 0) + 2; }
}
function crownChoices() {
  const y = yearNow();
  for (const civ in REF_LEAN) {
    const C = S.crowns && S.crowns[civ]; if (!C || !relCiv(civ) || !seatOf(civ)) continue;
    const [from, kind, lean, need] = REF_LEAN[civ];
    if (C.faith && C.faith !== 'catholic') {
      // a Catholic restoration, as under Mary Tudor, where the new faith never took hold among the people
      if (realmShare(civ) < .25 && dayNum() - (C.faithAt || 0) > YEAR * 6 && Math.random() < .04) {
        C.faith = 'catholic'; C.faithAt = dayNum(); stabHit(civ, -6);
        log(`A Catholic restoration: ${rulerFull(civ)} reconciles ${CIV[civ].crown} with Rome, and the Protestant bishops are deposed.`, true, seatOf(civ));
      }
      continue;
    }
    if (y < from || realmShare(civ) < need) continue;
    const C0 = treasuryOf(civ), broke = C0 && debtOf(C0) > C0.chest * 2 ? 1.3 : 1;
    if (Math.random() < lean * (.5 + realmShare(civ) * 2) * broke) breakWithRome(civ, kind);
  }
}

// ---------- the faith of the towns ----------
function spreadFaith() {
  const y = yearNow(), trent = y >= 1545, towns = S.kingdoms.filter(K => !K.abandoned && relCiv(K.civ));
  const pol = {}; for (const K of towns) if (!pol[K.civ]) pol[K.civ] = relPolicy(K.civ);
  const next = new Map();
  for (const K of towns) {
    let p = K.prot || 0;
    const prot = protestantCrown(K.civ), s = pol[K.civ].s;
    if (regionOf(K) !== 'europe') {
      // colonies take the faith of their crown, but a refuge for dissenters keeps theirs
      const goal = prot ? 1 : 0, keep = (K.refuge || 0) > dayNum() ? .2 : 1;
      next.set(K, p + (goal - p) * .04 * keep); continue;
    }
    // neighbours convert neighbours, along the roads of trade
    let P = 0, W = 0, kind = null, kw = 0;
    for (const O of towns) {
      if (O === K || regionOf(O) !== 'europe') continue;
      const d = Math.hypot(O.fire.tx - K.fire.tx, O.fire.ty - K.fire.ty); if (d > 80 * GS) continue;
      const w = Math.sqrt(O.pop) / (1 + d / 18); P += w * (O.prot || 0); W += w;
      if ((O.prot || 0) * w > kw && O.pkind) { kw = (O.prot || 0) * w; kind = O.pkind; }
    }
    const c = W ? P / W : 0, lat = tLat(K.fire.ty), g = clamp((lat - 40) / 16, .1, 1);
    const press = has(K, 'press') || instAt(K, 'printing') > 40 ? 1.5 : .7;
    let dp = .006 * c * g * press * (1 - p) + .013 * g * p * (1 - p);
    if (prot) dp += .008 * (1 - p) * (s + .2);                                          // the established church
    else dp -= (y >= 1600 ? .004 : 0) * p + (s >= 1 ? .03 : s * .012) * (trent ? 1.5 : 1) * (1 + built(K, 'college').length * .25) * p;  // the Inquisition, the Jesuits
    if (p + dp > .02 && !K.pkind) K.pkind = kind || (prot ? faithOf(K.civ) : 'lutheran');
    if (prot && p > .5) K.pkind = faithOf(K.civ);
    next.set(K, clamp(p + dp, 0, 1));
  }
  for (const [K, p] of next) {
    const was = (K.prot || 0) >= .5; K.prot = p;
    if (was !== p >= .5 && K.pop >= 30 && regionOf(K) === 'europe' && dayNum() > 2) log(p >= .5 ? `${K.name} goes over to the new faith: its churches are stripped of their images, and the mass is said no more.` : `${K.name} returns to the old faith.`, false, K);
  }
}

// ---------- persecution and refuge ----------
function refugeFor(K, protestant) {
  let best = null, bs = 0;
  for (const O of S.kingdoms) {
    if (O.abandoned || O === K || !relCiv(O.civ) || O.pop < 25) continue;
    const ok = protestant ? protestantCrown(O.civ) || relPolicy(O.civ).s < .2 : !protestantCrown(O.civ);
    if (!ok || (O.civ === K.civ && relPolicy(O.civ).s >= .2 && regionOf(O) === 'europe')) continue;
    const d = Math.hypot(O.fire.tx - K.fire.tx, O.fire.ty - K.fire.ty);
    // the persecuted of England sail for its own colonies, where the crown lets them be
    const colony = O.civ === K.civ && regionOf(O) !== 'europe' && yearNow() >= 1600 ? 2 : 1;
    const sc = Math.sqrt(O.pop) * colony / (1 + d / 60) * (protestant ? (protestantCrown(O.civ) ? 3 : 1) * (1 + 2 * (O.prot || 0)) : 1);   // to Geneva, Amsterdam, London
    if (sc > bs) { bs = sc; best = O; }
  }
  return best;
}
function persecute() {
  const F = relFlags();
  for (const K of S.kingdoms) {
    if (K.abandoned || !relCiv(K.civ) || regionOf(K) !== 'europe') continue;
    const { s } = relPolicy(K.civ), d = dissentOf(K); if (s < .3 || d < .06 || K.pop < 20) continue;
    const protestant = !protestantCrown(K.civ);
    // the fires: a few burned or hanged for their faith
    if (s >= .7 && K.civ !== 'polish' && Math.random() < .05 * d * 10) {   // Poland was 'a state without stakes'
      const v = pick(S.villagers.filter(v => v.k === K.id && v.role === 'peasant' && age(v) >= 18 && !v.hidden));
      if (v) { K.graves++; removeVillager(v); F.martyrs = (F.martyrs || 0) + 1; if (dayNum() >= (F.fireNews || 0)) { F.fireNews = dayNum() + 4; log(K.civ === 'spanish' || K.civ === 'portuguese' ? `An auto-da-fé in ${K.name}: ${fullName(v)} is burned as a heretic before the crowds.` : protestant ? `${fullName(v)} is burned at the stake in ${K.name} for heresy.` : `${fullName(v)}, a Catholic priest, is hanged, drawn and quartered at ${K.name}.`, false, K); } }
    }
    // flight: whole families leave for a land where they may worship
    const n = Math.min(5, Math.round(K.pop * d * s * .25 * R(.5, 1.5))); if (n < 1) continue;
    const to = refugeFor(K, protestant); if (!to) continue;
    const go = S.villagers.filter(v => v.k === K.id && v.role !== 'soldier' && v.role !== 'enslaved' && v.state !== 'defend' && age(v) >= 14 && age(v) < 55).slice(0, n);
    for (const v of go) { interrupt(v); v.k = to.id; v.home = null; v.guard = null; [v.x, v.y] = gatePos(to); v.path = []; v.state = 'idle'; v.hidden = false; event(v, `fled ${K.name} for ${to.name}, for the sake of conscience`); }
    if (!go.length) continue;
    const m = go.length, cash = Math.min(Math.max(0, K.gold) * .1, m * 2);
    K.gold -= cash; to.gold += cash; to.refugees = (to.refugees || 0) + m;
    // the refugees take their faith with them
    if (protestant) { K.prot = Math.max(0, ((K.prot || 0) * K.pop - m) / Math.max(1, K.pop - m)); to.prot = Math.min(1, ((to.prot || 0) * to.pop + m) / (to.pop + m)); if (!to.pkind) to.pkind = K.pkind; }
    else { K.prot = Math.min(1, ((K.prot || 0) * K.pop) / Math.max(1, K.pop - m)); to.prot = Math.max(0, ((to.prot || 0) * to.pop) / (to.pop + m)); }
    if (to.civ === K.civ) to.refuge = dayNum() + YEAR * 3;
    if (m >= 2 && Math.random() < .3) log(`${capFirst(plural(m, protestant ? (K.civ === 'french' ? 'Huguenot' : 'Protestant') : 'Catholic'))} flee ${K.name} for ${to.name}${to.civ !== K.civ ? `, in ${CIV[to.civ].crown.replace(/^the /, 'the lands of the ')}` : ''}, taking their crafts and their savings with them.`, false, to);
    countPop();
  }
}

// ---------- the great events of the age ----------
function refEvents() {
  const y = yearNow(), F = relFlags();
  for (const [yr, place, lat, lon, kind, p] of REF_SEEDS) {
    if (y < yr || F['seed' + place]) continue;
    F['seed' + place] = true; const K = nearestTown(lat, lon); if (!K) continue;
    K.prot = Math.max(K.prot || 0, p); K.pkind = kind;
    log(place === 'Wittenberg' ? `In ${K.name}, the monk Martin Luther nails ninety-five theses against the sale of indulgences to the church door. The printers carry his words across Christendom.` : place === 'Zürich' ? `In ${K.name}, Ulrich Zwingli preaches a purer reform: the images are taken down and the mass abolished.` : `John Calvin comes to ${K.name} and makes it the Protestant Rome. Its preachers go out to France, the Netherlands and Scotland.`, true, K);
  }
  if (y >= 1545 && !F.trent) { F.trent = true; log('The Council of Trent opens. The Catholic Church answers the Protestants with reform of its own, and the Jesuits go out to win back the lost lands: the Counter-Reformation has begun.', true, seatOf('papal')); }
  if (y >= 1555 && !F.augsburg && S.kingdoms.some(K => K.civ === 'hre')) { F.augsburg = true; log('The Peace of Augsburg: cuius regio, eius religio. In the Empire, each prince decides the faith of his own lands.', true, seatOf('hre')); }
  // the Wars of Religion in France
  if (y >= 1562 && !F.frWars && !F.nantes && seatOf('french') && !protestantCrown('french') && realmShare('french') >= .08) { F.frWars = dayNum(); log('The Wars of Religion begin in France. Huguenot and Catholic take up arms against each other, and the kingdom tears itself apart.', true, seatOf('french')); }
  if (F.frWars && !F.nantes) {
    const hug = S.kingdoms.filter(K => K.civ === 'french' && (K.prot || 0) >= .35 && !K.abandoned);
    if (hug.length && Math.random() < .12) { const K = pick(hug); log(`The Huguenots of ${K.name} rise in arms.`, true, K); rising(K, 'french'); }
    if (y >= 1572 && !F.bartholomew && seatOf('french')) {
      F.bartholomew = true; const P = seatOf('french'), vs = S.villagers.filter(v => v.k === P.id && v.role === 'peasant' && age(v) >= 14), n = Math.min(vs.length, Math.max(2, Math.round(vs.length * (P.prot || 0) * .6 + 2)));
      for (const v of shuffle(vs).slice(0, n)) { P.graves++; removeVillager(v); }
      P.prot = (P.prot || 0) * .4; countPop();
      log(`The Massacre of St Bartholomew's Day: in ${P.name} the Catholic mob falls on the Huguenots gathered for a royal wedding. ${n} are murdered in the streets.`, true, P);
    }
    if (y >= 1598 && (realmShare('french') < .5)) { F.nantes = true; log(`The Edict of Nantes: ${rulerFull('french')} grants the Huguenots freedom of worship and fortified towns of their own. The Wars of Religion are over.`, true, seatOf('french')); }
  }
  if (F.nantes && !F.revoked && y >= 1680 && (absolOf('french') || 0) > 60 && Math.random() < .08) { F.revoked = true; log(`${capFirst(rulerFull('french'))} revokes the Edict of Nantes. The Huguenots' temples are pulled down and dragoons are quartered in their houses, and they flee in their thousands to the Netherlands, England and Prussia.`, true, seatOf('french')); }
  // the Defenestration of Prague and the Thirty Years' War
  if (y >= 1618 && !F.prague) {
    const lands = S.kingdoms.filter(K => (K.civ === 'austrian' || K.civ === 'hre') && !protestantCrown(K.civ) && (K.prot || 0) >= .4 && seatOf(K.civ) !== K && !K.abandoned);
    if (lands.length) {
      F.prague = dayNum(); const K = lands.sort((a, b) => (b.civ === 'austrian') - (a.civ === 'austrian') || b.prot - a.prot)[0];   // Bohemia first
      log(`The Defenestration of ${K.name}! The Protestant estates throw the Emperor's regents out of a castle window and rise against ${CIV[K.civ].crown}. The Thirty Years' War has begun.`, true, K);
      K.loyal = Math.min(K.loyal || 50, 5); rising(K, K.civ);
    }
  }
  if (y >= 1648 && !F.westphalia && F.prague) { F.westphalia = true; log('The Peace of Westphalia. After thirty years of war the princes agree that faith shall no longer be a cause of war between them.', true); }
}

// ---------- effects on the rest of the world ----------
// a town of the wrong faith is restless; toleration takes the edge off, persecution sharpens it
function faithLoyal(K) {
  const d = dissentOf(K); if (d < .05) return 0;
  const { s } = relPolicy(K.civ), F = relFlags();
  let m = s < .2 ? .35 : .8 + s * .6;
  if (F.augsburg && (K.civ === 'hre' || K.civ === 'austrian') && !(yearNow() >= 1600 && K.civ === 'austrian')) m *= .5;
  return Math.min(25, d * 24 * m);
}
function faithStab(civ) {
  const F = relFlags(); let t = -realmDissent(civ) * 18;
  if (civ === 'french' && F.frWars && !F.nantes) t -= 12;
  return t;
}
// faith as a cause of war, and as a bond between allies
function faithWar(a, b) {
  if (!relCiv(a) || !relCiv(b) || yearNow() < 1525) return null;
  const ca = faithCamp(a), cb = faithCamp(b), late = yearNow() >= 1648;
  if (ca === cb) return ca === 'protestant' ? { mul: .6 } : null;
  return { mul: late ? 1.1 : 1.5, why: late ? null : ca === 'protestant' ? 'the Protestant cause' : 'the true faith' };
}

function reformationDaily() {
  if (!S.crowns) return;
  safely(refEvents);
  if (yearNow() < 1517) return;
  safely(spreadFaith);
  if (dayNum() % 2 === 0) safely(persecute);
  // the crowns weigh the new faith once a year
  if (dayNum() % YEAR === 0 && dayNum() !== relFlags().choseAt) { relFlags().choseAt = dayNum(); safely(crownChoices); }
}
