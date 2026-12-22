'use strict';
/* The price revolution. Every town holds a stock of coin. A market's price level is the coin its towns hold against
   the trade they do: when coin pours in, the same goods cost more of it. American silver lands at Sevilla and Lisboa,
   so prices rise there first. The coin then leaks out to the rest of Europe: Spain buys what its dear markets can no
   longer make cheaply, pays its Genoese and German bankers in silver, and its foreign trade drains away the rest.
   Prices in Spain roughly quadrupled over the sixteenth century, and rose two- or threefold across the continent.
   - Wages follow prices years behind, so the labourer's bread costs more of his wage, while the master's profits swell.
   - Fixed dues and old tax assessments lose their worth, and crowns must win new grants to keep up.
   - Debts shrink in real terms, and so does coin hoarded in a royal chest.
   - Silver itself grows cheap against goods, and Europe's own silver mines in the Tyrol and Saxony stop paying.
   - Crowns short of money debase their coin, as Henry VIII did in the Great Debasement of 1544–51.
   - Silver drains east, to the spice and silk trade of Asia, by the Cape and the Levant. */
const COIN_PER = 3;                                   // coin a town needs per head at the prices of 1492
const lvl = m => (m && m.level) || 1;
const realPrice = (m, g) => priceIn(m, g) / lvl(m);
const nomExp = g => g === 'silver' ? 0 : g === 'gold' ? .35 : 1;   // the mint fixes silver's price, so its worth in goods falls
const coinNeed = K => COIN_PER * Math.max(5, K.pop);
function coinOf(K) { if (K.coin === undefined || !isFinite(K.coin)) K.coin = coinNeed(K) * lvl(mktOf(K)); return K.coin; }
function addCoin(K, v) { if (K && !K.abandoned && v > 0 && isFinite(v)) K.coin = coinOf(K) + v; }
function moveCoin(from, to, v) {
  if (!from || from === to || !(v > 0)) return;
  v = Math.min(v, coinOf(from) * .03); from.coin -= v;
  if (to && !to.abandoned) to.coin = coinOf(to) + v;
}
// what a wage buys now, against what it bought in 1492 (1 = the same)
function rwOf(K) { const m = mktOf(K); return m && m.wage ? clamp(m.wage / lvl(m), .4, 1.3) : 1; }
const taxReal = K => { const C = S.crowns && S.crowns[K.civ]; return C && C.assess ? clamp(C.assess / lvl(mktOf(K)), .2, 1.5) : 1; };
// after 1565 the Manila galleon carries American silver from Acapulco straight to China, and less of it reaches Europe
const manilaShare = () => clamp(1 - (dayNum() - (1565 - 1492) * YEAR) / (60 * YEAR) * .4, .6, 1);
const DRAIN_EAST = new Set(['ottoman', 'mamluk']);

function priceRevDaily() {
  const M = S.markets; if (!M) return;
  const agg = {};
  for (const K of S.kingdoms) {
    if (K.abandoned || K.mkt == null || !M[K.mkt]) continue;
    coinOf(K);
    // the wear of coin, and the silver that leaves for Asia to buy spices, silk and calico
    K.coin *= (companyOf(K.civ) || DRAIN_EAST.has(K.civ)) && K.hub ? .9982 : .9996;
    const a = agg[K.mkt] || (agg[K.mkt] = { coin: 0, need: 0, ts: [] });
    a.coin += K.coin; a.need += coinNeed(K); a.ts.push(K);
  }
  for (const id in M) {
    const m = M[id], a = agg[id]; if (!a) continue;
    const H = S.kingdoms[m.k];
    // bills of exchange and banks make the same coin do more work
    const vel = 1 + (H && has(H, 'bills') ? .08 : 0) + (H && has(H, 'bank') ? .08 : 0);
    const prev = lvl(m), target = clamp(Math.pow(a.coin * vel / a.need, .85), .5, 8);
    m.level = +lerp(prev, target, .03).toFixed(4);
    m.wage = +lerp(m.wage || m.level, m.level, .012).toFixed(4);    // wages trail prices by years
    m.peak = Math.max(m.peak || 1, m.level);
    // coin circulates within a market until every town has its share
    const per = a.coin / a.need;
    for (const K of a.ts) K.coin = lerp(K.coin, per * coinNeed(K), .1);
    breadRiot(m, a.ts);
  }
  specieFlow(agg);
  for (const civ in S.crowns || {}) crownPrices(civ);
  priceNews();
}

// Hume's specie flow: where prices are high, merchants sell and carry the coin home, so silver runs from dear markets
// to cheap ones, along every trade route that peace leaves open
function specieFlow(agg) {
  const hs = [];
  for (const id in S.markets) { const m = S.markets[id], K = S.kingdoms[m.k], a = agg[id]; if (K && !K.abandoned && a) hs.push({ m, K, a, L: lvl(m) }); }
  for (let i = 0; i < hs.length; i++) for (let j = i + 1; j < hs.length; j++) {
    const A = hs[i], B = hs[j], KA = A.K, KB = B.K;
    const d = Math.hypot(KA.fire.tx - KB.fire.tx, KA.fire.ty - KB.fire.ty);
    const sea = built(KA, 'dock').length && built(KB, 'dock').length, reach = GS * (KA.comp === KB.comp ? 260 : sea ? (has(KA, 'nav') || has(KB, 'nav') ? 900 : 200) : 0);
    if (d > reach || atWar(KA.id, KB.id)) continue;
    const [hi, lo] = A.L > B.L ? [A, B] : [B, A]; if (hi.L < lo.L * 1.03) continue;
    // a closed colonial market lets less slip out, but the smugglers see to it that some does
    const shut = tradeRule(lo.K.civ, hi.K) === 'closed' || tradeRule(hi.K.civ, lo.K) === 'closed' ? .4 : 1;
    let v = .012 * shut * (hi.L - lo.L) / (hi.L + lo.L) * Math.min(hi.a.coin, lo.a.coin * hi.L / lo.L) * (1 - d / (reach * 1.5));
    v = Math.min(v, coinOf(hi.K) * .2);
    if (v > 0) { hi.K.coin = coinOf(hi.K) - v; lo.K.coin = coinOf(lo.K) + v; hi.a.coin -= v; lo.a.coin += v; }
  }
}

// the crown's books against the price level: its old debts shrink, its chest buys less, its tax assessments lag
function crownPrices(civ) {
  const C = S.crowns[civ], seat = seatOf(civ); if (!seat) return;
  const L = lvl(mktOf(seat)), prev = C.plevel || L;
  C.plevel = L; C.rwage = rwOf(seat); C.infl = (L - 1) * 100;
  if (L > prev && C.debt) { const r = prev / L; for (const l of C.debt) l.amt *= r; if (C.chest > 0) C.chest *= r; }
  // the estates grant new assessments slowly; until then the old rates are paid in cheaper coin
  C.assess = lerp(C.assess || 1, L, assessRate(civ) * (C.ruler && C.ruler.adm >= 4 ? 1.5 : 1));   // diets.js: a constitutional crown needs a grant
  // interest leaves for the bankers' home cities, in silver
  if (C.debt && C.debt.length && !(dayNum() < (C.shutUntil || 0))) for (const l of C.debt) {
    const h = houseOf(l.b), home = h && (h.home || Object.keys(LATER_BANKS).find(c => LATER_BANKS[c].id === l.b));
    moveCoin(seat, home ? seatOf(home) : null, l.amt * l.rate / YEAR * L);
  }
  debase(civ, C, seat, L);
}

// a crown out of money and credit calls in the coin and strikes it again with less silver in it
function debase(civ, C, seat, L) {
  if (VOLUNTEERS.has(civ) || civ === 'pirate' || C.chest === undefined || has0(civ, 'central_bank')) return;
  if (dayNum() - (C.debasedAt ?? -1e9) < YEAR * 4) return;
  const broke = C.chest < 15 && (debtOf(C) > 30 || C.missed > 0 || dayNum() < (C.shutUntil || 0) || (!canBorrow(civ) && crownAtWar(civ)));
  if (!broke || Math.random() > .05) return;
  const ts = crownTowns(civ); let gain = 0;
  for (const K of ts) { const c = coinOf(K) * .18; K.coin += c; gain += c; K.loyal !== undefined && (K.loyal = Math.max(0, K.loyal - 6)); }
  C.chest += gain / L * .5; C.debasedAt = dayNum(); C.debased = (C.debased || 0) + 1;
  if (canBorrow(civ)) C.credit = Math.max(0, C.credit - 8);
  stabHit(civ, -5);
  log(`${capFirst(CIV[civ].crown)} debases the coinage: the mints strike new coin with a fifth less silver in it, and the crown pockets the difference. Prices in ${seat.name} jump, and the people curse the clipped money.`, true, seat);
}

// when bread costs more than a labourer's wage will buy, the market women lead the town into the streets
function breadRiot(m, ts) {
  if (dayNum() < (m.riotAt || 0) + YEAR * 2) return;
  const rw = m.wage / lvl(m), bread = realPrice(m, 'grain') / WARES.grain.base;
  if (rw > .8 || bread < 1.3 || Math.random() > .04) return;
  const K = ts.filter(t => S.crowns[t.civ]).sort((a, b) => b.pop - a.pop)[0]; if (!K) return;
  m.riotAt = dayNum();
  if (K.loyal !== undefined) K.loyal = Math.max(0, K.loyal - 8);
  stabHit(K.civ, -2);
  log(`Bread riot in ${K.name}: a loaf costs ${Math.round(bread * 100 / rw)}% of what it did, measured in a day's wages. The crowd breaks open the granaries and the corn-dealers' shops before the watch restores order.`, true, K);
}

function priceNews() {
  S.flags = S.flags || {}; const F = S.flags.prices || (S.flags.prices = {});
  for (const civ in S.crowns || {}) {
    const seat = seatOf(civ), m = seat && mktOf(seat); if (!m || m.k !== seat.id && m.k !== seat.mkt) continue;
    const L = lvl(m), done = F[civ] || 0;
    for (const [n, word] of [[1.5, 'risen by half'], [2, 'doubled'], [3, 'tripled'], [4, 'quadrupled']]) {
      if (L < n || done >= n) continue;
      F[civ] = n;
      if (CIV[civ].european || n >= 2) log(`Prices in the ${m.name} market have ${word} since the Discovery. ${n >= 2 ? `Those who live on fixed rents and wages grow poorer by the year; ${rwOf(seat) < .8 ? 'a labourer\'s day buys little more than bread' : 'the merchants and tenant farmers prosper'}.` : 'Old men complain that a pound of mutton costs what a whole sheep once did.'}`, false, seat);
      if (n === 2 && !S.flags.bodin) { S.flags.bodin = true; log(`Learned men argue over the dearness of everything. Some blame greedy merchants and the clipping of coin, but a jurist answers that the chief cause is the abundance of gold and silver brought from the Indies.`, false, seat); }
    }
  }
}
