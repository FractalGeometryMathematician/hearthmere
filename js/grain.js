'use strict';
/* Harvests and the grain trade. Bread was most of what an ordinary household spent, and the harvest decided
   whether a year was good or a time of dearth.
   - The Little Ice Age: the climate cools from the 1560s. The 1590s bring hunger across Europe, the eruption of
     Huaynaputina makes 1601 a year without a summer, and the cold 1640s and the Maunder Minimum (1660s–1690s)
     follow, with the great famines of 1693–97 in France and the North. The colder the land, the harder it is hit.
   - Harvests feed the markets: a bad year empties the grain markets, and bread prices soar at once.
   - The Baltic "mother trade": the rye of Poland comes down the Vistula to Gdańsk and is carried west by Dutch
     fluyts to the dear markets of the Low Countries, Iberia and, from the 1590s, Italy. The Dutch earn the freight,
     the Polish lords grow rich on their estates, and Denmark collects the Sound Toll on every ship at Helsingør,
     unless war closes the Sound. A crown with its own towns starving forbids the export of grain.
   - New crops from the Indies: maize spreads through southern Europe and Africa after the 1530s, and the potato
     reaches the cold North after 1700. */
const CLIMATE = [   // [from year, shift in harvest]: the Little Ice Age, as the record has it
  [1492, .03], [1560, -.03], [1570, -.05], [1590, -.1], [1600, -.04], [1601, -.3], [1602, -.05], [1640, -.08],
  [1653, -.03], [1660, -.07], [1690, -.12], [1693, -.22], [1698, -.08], [1700, -.05], [1709, -.32], [1710, -.04], [1740, -.22], [1741, -.04], [1760, 0],
];
const CLIMATE_NEWS = {
  1590: 'Cold, wet summers return year after year: the 1590s are a decade of dearth across Europe.',
  1601: 'A great mountain has burst in the Indies, and its ash darkens the sky: the summer never comes, and the harvests of the North fail.',
  1640: 'The winters grow longer and the summers wet. Frost fairs are held on frozen rivers.',
  1660: 'The sun seems weaker than in the old days. The glaciers creep down the Alpine valleys and swallow farms.',
  1693: 'Rain and frost ruin the harvest across France and the North. The great famine begins.',
  1709: 'The Great Frost: the sea freezes along the coasts, the vines and the winter wheat die in the ground.',
  1740: 'A bitter winter and a cold spring: the harvests fail across Europe.',
};
function climateNow() { const y = yearNow(); let v = 0; for (const [from, d] of CLIMATE) if (y >= from) v = d; return v; }
// how much the cold weighs on a town's fields: the North and the high lands most, the tropics not at all
function climateShift(K) {
  const lat = Math.abs(tLat(K.fire.ty)); if (lat < 25) return 0;
  const w = lat > 52 ? 1.35 : lat > 44 ? 1 : lat > 36 ? .6 : .3;
  return climateNow() * w * (regionOf(K) === 'europe' ? 1 : .6);
}
// maize and potatoes, the gifts of the Columbian exchange
function newCrops(K) {
  const y = yearNow(), lat = Math.abs(tLat(K.fire.ty)), reg = regionOf(K);
  if (reg === 'americas') return 1;
  let m = 1;
  if (y >= 1530 && lat < 46 && (reg === 'europe' || reg === 'africa')) m *= reg === 'africa' ? 1.12 : 1.08;
  if (y >= 1700 && lat >= 46 && reg === 'europe') m *= 1.12;
  return m;
}
// how dear bread is in a town's market, against the price of 1492 in real terms
function grainDear(K) { const m = mktOf(K); return m ? clamp(realPrice(m, 'grain') / WARES.grain.base, .5, 4) : 1; }
// a town short of bread buys more of what grain there is, whatever it costs
const dearthMul = K => K.famine ? 1.8 : K.food < K.pop * .9 ? 1.4 : (K.harvestQ ?? 1) < .7 ? 1.2 : 1;

// once a spring, after the weather has been drawn
function harvestNews() {
  S.flags = S.flags || {}; const y = yearNow();
  for (const from in CLIMATE_NEWS) if (y >= +from && y < +from + 2 && !(S.flags.clim || {})[from]) {
    (S.flags.clim || (S.flags.clim = {}))[from] = true; log(CLIMATE_NEWS[from], true);
  }
  const eu = S.kingdoms.filter(K => !K.abandoned && regionOf(K) === 'europe'); if (!eu.length) return;
  const q = eu.reduce((s, K) => s + (K.harvestQ ?? 1), 0) / eu.length;
  if (q < .78) log(`The harvest of ${y} fails across much of Europe. Bread doubles in price, and the poor eat bran and acorns.`, true);
  else if (q > 1.15) log(`A bountiful harvest in ${y}: bread is cheap from Lisboa to Kraków.`, false);
  for (const K of S.kingdoms) if (!K.toldCrops && newCrops(K) > 1 && !K.abandoned && K.pop > 20) {
    K.toldCrops = true;
    if (S.flags.cropNews !== y && Math.random() < .3) S.flags.cropNews = y, log(`${yearNow() >= 1700 && Math.abs(tLat(K.fire.ty)) >= 46 ? 'Potatoes' : 'Maize'} from the Indies ${yearNow() >= 1700 ? 'are' : 'is'} planted in the fields around ${K.name}: it yields where wheat would fail.`, false, K);
  }
}

// ---------- the Baltic grain trade ----------
const kbh = () => S.kingdoms.find(K => K.name === 'København' && !K.abandoned);
function baltic(K) {
  if (regionOf(K) !== 'europe') return false;
  const lat = tLat(K.fire.ty); return lat >= 53.3 && K.fire.tx >= 1995 && K.fire.tx < 2400;
}
// a Baltic port with a grain-growing country behind it
function exporterOf(K) { return baltic(K) && built(K, 'dock').length > 0 && (K.civ === 'polish' || K.rgo === 'grain') && !underAttack(K); }
// the grain that comes down the rivers from the lords' estates in the interior
function hinterland(E) {
  const inland = crownTowns(E.civ).filter(T => T !== E && landOf(T) === landOf(E) && tdist(T, E) < 180 * GS && !portOf(T));
  const q = inland.concat([E]).reduce((s, T) => s + (T.harvestQ ?? 1), 0) / (inland.length + 1);
  return (8 + inland.reduce((s, T) => s + T.pop, 0) * .2 + E.pop * .1) * q;
}
// who carries it: the Dutch above all, the Hanse before them
function carrierFor(E, I) {
  for (const civ of ['dutch', 'hre']) {
    const seat = civ === 'hre' ? S.kingdoms.find(K => K.name === 'Lübeck' && K.civ === 'hre') || seatOf(civ) : seatOf(civ);
    if (seat && !atWar(seat.id, E.id) && !atWar(seat.id, I.id)) return seat;
  }
  return E;
}
function grainTradeDaily() {
  if (dayNum() % 2) return;
  const exp = S.kingdoms.filter(K => !K.abandoned && exporterOf(K)); if (!exp.length) return;
  const toll = kbh(), dane = toll && toll.civ;
  for (const E of exp) {
    // a crown whose own towns are starving forbids the export of grain
    if (crownTowns(E.civ).some(T => T.famine)) { if (!E.banned) { E.banned = true; log(`${rulerFull(E.civ)} forbids the export of grain while ${CIV[E.civ].crown}'s own people go hungry. The fluyts lie empty at ${E.name}.`, false, E); } continue; }
    E.banned = false;
    let spare = hinterland(E) + Math.max(0, E.food - (E.pop * 3 + 40)) * .5;
    // the dearest markets in reach bid for it
    const buyers = S.kingdoms.filter(I => !I.abandoned && I.civ !== E.civ && !baltic(I) && regionOf(I) === 'europe' && portOf(I) && I.food < I.pop * 1.6 && I.gold > 5 && !atWar(I.id, E.id) && reachBy(E, I) === 'sea')
      .map(I => ({ I, bid: grainDear(I) * dearthMul(I) * (1 - tdist(E, I) / (4000 * GS)) })).sort((a, b) => b.bid - a.bid).slice(0, 3);
    for (const { I } of buyers) {
      if (spare < 6) break;
      // the Sound: closed to the ships of Denmark's enemies
      const sound = dane && E.civ !== dane && I.civ !== dane;
      if (sound && (atWar(toll.id, E.id) || atWar(toll.id, I.id))) continue;
      const want = I.pop * 2.2 - I.food, amt = Math.min(spare, Math.max(0, want), 40); if (amt < 6) continue;
      const unit = .32 * grainDear(I) * (I.famine ? 1.5 : 1), pay = Math.min(I.gold * .2, amt * unit), q = pay / unit; if (q < 6) continue;
      spare -= q; E.food += q;   // the hinterland's grain reaches the port, and goes straight on board
      const C = carrierFor(E, I);
      I.gold -= pay;
      E.gold += pay * .64; E.inc && (E.inc.trade += pay * .64);
      if (C !== E) { C.gold += pay * .25; C.inc && (C.inc.trade += pay * .25); } else E.gold += pay * .25;
      if (sound) toCrown(dane, pay * .04, 'toll');
      const CE = S.crowns[E.civ]; if (CE) CE.grainOut = (CE.grainOut || 0) + q;
      const CI = S.crowns[I.civ]; if (CI) CI.grainIn = (CI.grainIn || 0) + q;
      if (C !== E) moveCoin(I, C, pay * .25 * lvl(mktOf(I)));
      moveCoin(I, E, pay * .64 * lvl(mktOf(I)));
      sendRelief(E, I, { food: q }, true);
      if (I.famine || Math.random() < .08) log(`${C !== E ? `${CV(C).adj} fluyts` : `${CV(E).adj} ships`} carry ${Math.round(q)} sacks of Baltic rye from ${E.name} to ${I.famine ? 'starving ' : ''}${I.name}${sound ? `, paying the Sound Toll at Helsingør as they pass` : ''}.`, false, I);
    }
  }
  for (const civ in S.crowns) { const C = S.crowns[civ]; if (C.grainOut) C.grainOut *= .97; if (C.grainIn) C.grainIn *= .97; }
}
