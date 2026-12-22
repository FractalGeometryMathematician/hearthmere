'use strict';
/* The economy of the age. Every town works one raw good from its land. Goods are sold into the nearest market hub,
   where supply and the needs of the people set the price. Merchants carry goods from cheap markets to dear ones,
   and workshops buy raw goods and turn them into finished wares by the best production method the crown knows.
   Minting silver and gold brings in coin but feeds inflation, which raises the cost of everything. */
const WARES = {
  grain: { base: 2, raw: 1 }, fish: { base: 2, raw: 1 }, livestock: { base: 3, raw: 1 }, wine: { base: 4, raw: 1 }, wool: { base: 3, raw: 1 }, salt: { base: 3, raw: 1 },
  iron: { base: 4, raw: 1 }, copper: { base: 4, raw: 1 }, silver: { base: 8, raw: 1 }, gold: { base: 12, raw: 1 }, furs: { base: 6, raw: 1 }, sugar: { base: 6, raw: 1 },
  tobacco: { base: 5, raw: 1 }, cotton: { base: 4, raw: 1 }, dyes: { base: 6, raw: 1 }, cocoa: { base: 6, raw: 1 }, ivory: { base: 8, raw: 1 }, pepper: { base: 7, raw: 1 },
  horses: { base: 6, raw: 1 }, timber: { base: 2, raw: 1 },
  cloth: { base: 6 }, fine_cloth: { base: 11 }, tools: { base: 7 }, guns: { base: 10 }, beer: { base: 4 }, rum: { base: 7 }, books: { base: 9 },
};
const WARE_NAME = { fine_cloth: 'fine cloth', livestock: 'livestock' };
const wName = g => WARE_NAME[g] || g;
const WARE_COL = { grain: [222, 190, 90], fish: [150, 190, 210], livestock: [170, 120, 80], wine: [140, 40, 70], wool: [236, 230, 214], salt: [240, 240, 236], iron: [110, 110, 120], copper: [200, 120, 70],
  silver: [210, 214, 224], gold: [246, 200, 60], furs: [130, 90, 60], sugar: [246, 244, 236], tobacco: [150, 110, 60], cotton: [250, 250, 250], dyes: [200, 40, 60], cocoa: [110, 70, 40], ivory: [240, 230, 200],
  pepper: [60, 50, 40], horses: [140, 100, 70], timber: [140, 100, 60], cloth: [60, 96, 170], fine_cloth: [190, 30, 60], tools: [150, 150, 160], guns: [60, 60, 66], beer: [210, 150, 50], rum: [150, 80, 40], books: [170, 40, 40] };
// what each kind of people buy, per ten souls a day
const NEEDS = {
  euro: { grain: .5, fish: .25, livestock: .25, wine: .25, salt: .15, cloth: .3, fine_cloth: .04, tools: .1, beer: .15, sugar: .06, tobacco: .05, pepper: .05, furs: .05, books: .03, guns: .03, horses: .03, timber: .2, cocoa: .02, rum: .03, dyes: .02 },
  islam: { grain: .5, fish: .2, livestock: .3, salt: .15, cloth: .3, fine_cloth: .05, tools: .1, sugar: .06, pepper: .07, horses: .05, books: .02, guns: .03, timber: .15, dyes: .03, cotton: .06, ivory: .02 },
  native: { grain: .5, fish: .25, salt: .12, cloth: .12, tools: .1, guns: .04, rum: .05, cocoa: .08, cotton: .06, horses: .03, furs: .04, dyes: .02 },
};
// the needs above are scaled to what the land can actually yield: the world as a whole produces about what it wants,
// so scarcity and glut show in particular goods and places rather than everywhere at once
const NEED_SCALE = .3;
const needsOf = K => MUSLIM.has(K.civ) ? NEEDS.islam : CV(K).european ? NEEDS.euro : NEEDS.native;
// industries and their production methods, best last; a crown uses the best one it has the advance for
const INDUSTRY = {
  weaver: { name: "weaver's workshop", out: 'cloth', alt: { wool: 'cotton' }, pms: [{ n: 'hand looms', in: { wool: 2 }, q: 3 }, { n: 'Flemish broadlooms', in: { wool: 2 }, q: 5, req: 'broadloom' }, { n: 'the putting-out system', in: { wool: 3 }, q: 9, req: 'putting_out' }, { n: 'a cloth manufactory', in: { wool: 4 }, q: 16, req: 'manufactory' }] },
  dyer: { name: "dyer's works", out: 'fine_cloth', pms: [{ n: 'dye vats', in: { cloth: 2, dyes: 1 }, q: 2 }, { n: 'Venetian scarlet', in: { cloth: 2, dyes: 1 }, q: 3, req: 'humanism' }] },
  ironworks: { name: 'ironworks', out: 'tools', pms: [{ n: 'a bloomery', in: { iron: 2 }, wood: 4, q: 2 }, { n: 'a blast furnace', in: { iron: 2 }, wood: 6, q: 4, req: 'blast' }, { n: 'a slitting mill', in: { iron: 3 }, wood: 6, q: 7, req: 'manufactory' }] },
  gunsmith: { name: 'gun foundry', out: 'guns', pms: [{ n: 'bronze casting', in: { iron: 1, copper: 1 }, q: 2, req: 'gun' }, { n: 'matchlock shops', in: { iron: 1, copper: 1 }, q: 3, req: 'pike_shot' }, { n: 'flintlock manufactory', in: { iron: 2, copper: 1 }, q: 6, req: 'flintlock' }] },
  brewery: { name: 'brewery', out: 'beer', pms: [{ n: 'a brewhouse', in: { grain: 2 }, q: 3 }, { n: 'hopped brewing', in: { grain: 2 }, q: 4, req: 'agri' }] },
  distillery: { name: 'distillery', out: 'rum', pms: [{ n: 'a still', in: { sugar: 2 }, q: 2 }, { n: 'pot stills', in: { sugar: 2 }, q: 4, req: 'distill' }] },
  printer: { name: 'printing house', out: 'books', pms: [{ n: 'a printing press', in: { cloth: 1 }, wood: 1, q: 1, req: 'press' }, { n: 'a paper mill and press', in: { cloth: 1 }, wood: 2, q: 3, req: 'scientific' }] },
  mint: { name: 'mint', out: 'coin', alt: { silver: 'gold' }, pms: [{ n: 'hammered coinage', in: { silver: 2 }, q: 1 }, { n: 'the screw press', in: { silver: 3 }, q: 1, req: 'central_bank' }] },
};
// the goods worked where the real towns stood
const HIST_RGO = { Sevilla: 'wine', Toledo: 'iron', Barcelona: 'wine', Lisboa: 'salt', Porto: 'wine', London: 'wool', York: 'wool', Paris: 'grain', Lyon: 'wine', Bordeaux: 'wine', Amsterdam: 'fish', Antwerpen: 'livestock', København: 'fish', Stockholm: 'iron', Wien: 'wine', Graz: 'iron', Kraków: 'salt', Wilno: 'furs', Lwów: 'livestock', Gdańsk: 'grain', Konstantiniyye: 'fish', Selanik: 'wool', Sofya: 'livestock', Ankara: 'wool', Roma: 'wine', Bologna: 'grain', Frankfurt: 'wine', Köln: 'wine', Prag: 'silver', Lübeck: 'fish', Augsburg: 'copper', 'al-Qahira': 'grain', 'al-Iskandariya': 'cotton', Tunis: 'grain', Qustantina: 'grain', Tarabulus: 'salt', Fas: 'livestock', Marrakush: 'sugar', Tenochtitlan: 'dyes', "Ti'ho": 'cocoa', Maguá: 'cotton', Onondaga: 'furs', Coosa: 'furs', Kirymurê: 'dyes', 'Yang-Yang': 'horses', Gao: 'gold', 'Bono Manso': 'gold', Edo: 'pepper', 'Mbanza Kongo': 'ivory', 'São Jorge da Mina': 'gold', Ceuta: 'fish', 'Tânger': 'fish' };
const MARKET_SEEDS = ['Sevilla', 'Lisboa', 'London', 'Paris', 'Amsterdam', 'Lübeck', 'Wien', 'Kraków', 'Roma', 'Konstantiniyye', 'al-Qahira', 'Tunis', 'Fas', 'Gao', 'Edo', 'Mbanza Kongo', 'Tenochtitlan', "Ti'ho", 'Maguá', 'Onondaga', 'Coosa', 'Kirymurê', 'Yang-Yang', 'Bono Manso', 'København'];
function rgoFor(K) {
  if (HIST_RGO[K.name]) return HIST_RGO[K.name];
  const la = tLat(K.fire.ty), reg = regionOf(K), coast = coastDist[idx(K.fire.tx, K.fire.ty)] <= 4, eu = CV(K).european, r = (K.id * 7919 % 100) / 100;
  if (coast && r < .3) return 'fish';
  if (reg === 'americas') { if (la < 27) return eu ? (r < .7 ? 'sugar' : 'dyes') : r < .5 ? 'cotton' : 'cocoa'; if (la < 40) return eu ? 'tobacco' : 'furs'; return 'furs'; }
  if (reg === 'africa') { if (la > 27) return r < .5 ? 'grain' : 'livestock'; return ['ivory', 'pepper', 'gold', 'cotton', 'grain'][Math.floor(r * 5)]; }
  if (la > 54) return ['iron', 'timber', 'fish', 'furs'][Math.floor(r * 4)];
  if (la > 46) return ['grain', 'grain', 'livestock', 'wool', 'timber', 'iron', 'copper'][Math.floor(r * 7)];
  return ['grain', 'wine', 'wool', 'livestock', 'salt'][Math.floor(r * 5)];
}
// ---------- supply and demand ----------
// staples are bought whatever they cost; luxuries are bought by those who can afford them, and less when dear
const STAPLE_W = new Set(['grain', 'fish', 'salt', 'timber', 'livestock']);
const LUXURY = new Set(['sugar', 'tobacco', 'pepper', 'fine_cloth', 'wine', 'cocoa', 'rum', 'furs', 'books', 'dyes', 'ivory', 'horses']);
function demandMul(K, m, g) {
  const rel = clamp(realPrice(m, g) / WARES[g].base, .35, 3), e = STAPLE_W.has(g) ? .25 : LUXURY.has(g) ? 1.1 : .6;
  let d = Math.pow(rel, -e);
  if (LUXURY.has(g)) d *= clamp(.5 + K.gold / Math.max(10, K.pop) * .4, .5, 1.6);   // a rich town buys more of the good things
  return d;
}
// what else a town's land could yield, if its own trade stopped paying
function rgoOptions(K) {
  const la = tLat(K.fire.ty), reg = regionOf(K), coast = coastDist[idx(K.fire.tx, K.fire.ty)] <= 4, eu = CV(K).european, L = lodeOf(K);
  let o;
  if (reg === 'americas') o = la < 27 ? (eu ? ['sugar', 'dyes', 'cotton', 'cocoa', 'tobacco'] : ['cotton', 'cocoa', 'dyes', 'grain']) : la < 40 ? (eu ? ['tobacco', 'cotton', 'livestock', 'grain', 'furs'] : ['furs', 'grain', 'cotton']) : ['furs', 'timber', 'grain'];
  else if (reg === 'africa') o = la > 27 ? ['grain', 'livestock', 'wool', 'salt', 'horses'] : ['ivory', 'pepper', 'cotton', 'grain', 'dyes'];
  else o = la > 54 ? ['iron', 'timber', 'furs', 'grain'] : la > 46 ? ['grain', 'livestock', 'wool', 'timber', 'iron', 'copper', 'horses'] : ['grain', 'wine', 'wool', 'livestock', 'salt', 'horses'];
  if (coast) o.push('fish'); if (L) o.push(L.ware);
  return o;
}
// a trade that has paid badly for a long season is given up for whatever the market wants instead
function reconsiderTrade(K, m) {
  const rel = realPrice(m, K.rgo) / WARES[K.rgo].base;
  K.rgoRel = K.rgoRel === undefined ? rel : lerp(K.rgoRel, rel, .15);
  K.slump = K.rgoRel < .65 ? (K.slump || 0) + 1 : Math.max(0, (K.slump || 0) - 1);
  if (K.slump < 8 || dayNum() < (K.rgoSince || 0) + 12) return;
  let best = null, bv = K.rgoRel + .35;
  for (const g of rgoOptions(K)) { if (g === K.rgo) continue; const v = realPrice(m, g) / WARES[g].base; if (v > bv) { bv = v; best = g; } }
  K.slump = 0; if (!best) return;
  log(`The ${wName(K.rgo)} of ${K.name} fetches next to nothing in the ${m.name} market. Its people turn to ${wName(best)}, which sells dear.`, false, K);
  K.rgo = best; K.rgoSince = dayNum(); K.rgoRel = bv;
}

// ---------- mercantilism ----------
// The sea powers of Europe ran their empires for the crown: colonies sold only to their own crown's ports, which
// took customs and the royal fifth of all bullion; foreign merchants were barred from colonial markets and taxed
// at home; royal houses and chartered companies held the trade. Everyone else traded freely.
const mercantile = civ => !!CIV[civ] && CIV[civ].european && !CIV[civ].landPower && civ !== 'pirate' && !MUSLIM.has(civ);
const COMPANY = { spanish: 'the Casa de Contratación', portuguese: 'the Casa da Índia', british: 'the East India Company', dutch: 'the Dutch East India Company', french: 'the Compagnie des Indes' };
const ROYAL_HOUSE = new Set(['spanish', 'portuguese']);   // royal trading houses from the start; the others charter companies later
const companyOf = civ => S.companies && S.companies[civ];
// how a merchant of `civ` may sell into the market held by town H: freely, against a tariff, or only by smuggling
function tradeRule(civ, H) {
  if (!H || H.civ === civ || !mercantile(H.civ)) return 'open';
  return regionOf(H) === 'europe' ? 'tariff' : 'closed';
}
const TARIFF = .25, SEIZE = .25, EXCISE = .12;
const seizeChance = H => SEIZE * (companyOf(H.civ) ? 1.6 : 1);   // a company's armed ships watch its coasts closely
function charterCompanies() {
  S.companies = S.companies || {};
  for (const civ in COMPANY) {
    if (S.companies[civ] || !S.kingdoms.some(K => K.civ === civ && !K.abandoned)) continue;
    if (ROYAL_HOUSE.has(civ) || S.kingdoms.some(K => K.civ === civ && has(K, 'jointstock'))) {
      S.companies[civ] = { name: COMPANY[civ], since: dayNum() };
      if (!ROYAL_HOUSE.has(civ)) log(`${capFirst(COMPANY[civ])} is chartered: its merchants alone may carry the ${CV({ civ }).adj} trade, and its ships go armed.`, true, seatOf(civ) || S.kingdoms.find(K => K.civ === civ));
    }
  }
}
const mktOf = K => S.markets && S.markets[K.mkt];
const priceIn = (M, g) => M ? (M.price[g] ?? WARES[g].base) : WARES[g].base;
function newMarket(K) { const m = { k: K.id, name: K.name, price: {}, stock: {}, inflow: {}, demand: {}, vol: 0 }; for (const g in WARES) { m.price[g] = WARES[g].base; m.stock[g] = 0; } S.markets[K.id] = m; K.hub = true; return m; }
const crownInfl = K => (rwOf(K) - 1) * 100;   // wages trail prices (pricerev.js): soldiers' pay is worth less as the price level climbs
// which hub each town trades into, and how much of its goods' value reaches it
function assignMarkets() {
  if (!S.markets) { S.markets = {}; for (const n of MARKET_SEEDS) { const K = S.kingdoms.find(k => k.name === n); if (K) newMarket(K); } }
  for (const id in S.markets) if (!S.kingdoms[id] || S.kingdoms[id].abandoned || S.kingdoms[id].name !== S.markets[id].name && !S.kingdoms[id].hub) delete S.markets[id];
  const hubs = Object.values(S.markets).map(m => S.kingdoms[m.k]);
  for (const K of S.kingdoms) {
    let best = null, bd = 1e9;
    // a colony of a mercantile crown may sell only into its own crown's markets: the staple port at home, or a
    // colonial market of its own crown. With none in reach, its trade is contraband
    const colony = mercantile(K.civ) && regionOf(K) !== 'europe';
    if (colony) for (const H of hubs) { if (H.civ !== K.civ) continue; const d = Math.hypot(H.fire.tx - K.fire.tx, H.fire.ty - K.fire.ty) * (H.comp === K.comp ? 1 : 1.5); if (d < bd) { bd = d; best = H; } }
    K.staple = colony && !!best; K.contraband = colony && !best;
    if (!best) for (const H of hubs) { if (bloodFeud(H, K)) continue; const d = Math.hypot(H.fire.tx - K.fire.tx, H.fire.ty - K.fire.ty) * (H.comp === K.comp ? 1 : 1.5); if (d < bd) { bd = d; best = H; } }
    // a big town far from any hub grows a market of its own
    if ((!best || bd > 150) && K.pop >= 60 && built(K, 'market').length) { newMarket(K); log(`A great market grows up at ${K.name}: merchants from all the country around now come to trade there.`, false, K); best = K; bd = 0; }
    K.mkt = best ? best.id : null; K.access = best ? clamp(1.1 - bd / 380 + (has(K, 'canals') ? .1 : 0), .25, 1) : .2;
    if (K.staple && best.id !== K.id) K.access = Math.max(K.access, .5);   // the crown's fleets carry it home
    if (K.contraband) K.access *= .6;                                     // sold furtively, to whoever will buy
  }
}
// once a day: work the land, sell, consume, set prices, and let merchants move goods between markets
function econDaily() {
  assignMarkets();
  const M = S.markets, customs = new Map(); charterCompanies();
  for (const id in M) { const m = M[id]; for (const g in WARES) { m.inflow[g] = 0; m.demand[g] = 0; } m.vol = 0; m.trade = 0; m.civ = S.kingdoms[m.k] && S.kingdoms[m.k].civ; }
  for (const K of S.kingdoms) {
    K.rgo = K.rgo || rgoFor(K); K.stock = K.stock || {}; K.inc = { tax: 0, prod: 0, trade: 0, craft: 0, mint: 0, wages: 0 };
    const m = mktOf(K); if (!m) continue;
    const ens = S.villagers.filter(v => v.k === K.id && v.role === 'enslaved').length;
    const units = (.6 + K.pop / 45 + ens / 12) * admMul(K) * stabMul(K) * (has(K, 'agri') && ['grain', 'wine', 'sugar', 'tobacco', 'cotton'].includes(K.rgo) ? 1.15 : 1);
    reconsiderTrade(K, m);
    const excise = !!treasuryOf(K.civ) && !VOLUNTEERS.has(K.civ);
    // a trade that pays well is worked harder, one that pays badly is neglected
    const rel = realPrice(m, K.rgo) / WARES[K.rgo].base;
    K.stock[K.rgo] = (K.stock[K.rgo] || 0) + units * clamp(.75 + .25 * rel, .7, 1.3) * (K.rgo === 'grain' || K.rgo === 'wine' ? clamp(K.harvestQ ?? 1, .3, 1.4) : 1);   // the year's harvest
    mineLode(K, m);
    // the town sells what it has made into its market
    for (const g in K.stock) {
      const q = K.stock[g]; if (q < .05) continue;
      const got = q * realPrice(m, g) * K.access * .6;
      if (BULLION.has(g)) addCoin(K, got * lvl(m) * (holdsBullion(K) ? .15 : CV(K).european ? .4 : .12));   // mined silver is struck into coin
      if (BULLION.has(g) && holdsBullion(K)) { K.bullion = (K.bullion || 0) + got; K.stock[g] = 0; continue; }   // it waits for the treasure fleet (fleets.js)
      m.inflow[g] += q * K.access; m.stock[g] += q * K.access; m.vol += got; K.stock[g] = 0;
      K.gold += got; if (g === K.rgo) K.inc.prod += got; else K.inc.craft += got;
      // the excise on every sale (the Castilian alcabala, the French aides) goes to the crown
      if (excise) { const ex = got * EXCISE; K.gold -= ex; if (g === K.rgo) K.inc.prod -= ex; else K.inc.craft -= ex; toCrown(K.civ, ex, 'excise'); }
      // the crown's share of colonial trade: customs on everything, and the royal fifth of gold and silver
      if (K.staple) { const seat = seatOf(K.civ); if (seat && seat !== K) { const cut = got * (g === 'silver' || g === 'gold' ? .2 : .1); K.gold -= cut; if (g === K.rgo) K.inc.prod -= cut; else K.inc.craft -= cut; customs.set(seat, (customs.get(seat) || 0) + cut); } }
    }
    const need = needsOf(K); for (const g in need) m.demand[g] += K.pop / 10 * need[g] * NEED_SCALE * demandMul(K, m, g) * (g === 'grain' ? dearthMul(K) : 1);
  }
  for (const id in M) {
    const m = M[id];
    for (const g in WARES) {
      const use = Math.min(m.stock[g], m.demand[g]), D = m.demand[g] + (m.arms && m.arms[g] || 0);   // the crown's orders for muskets, guns and remounts (tactics.js) raise the price
      m.stock[g] = (m.stock[g] - use) * .85;   // what is not eaten or worn spoils or slips away
      const ratio = (D + .2) / (m.inflow[g] + m.stock[g] * .5 + .2);
      const target = WARES[g].base * clamp(ratio, .35, 3) * Math.pow(lvl(m), nomExp(g));
      m.price[g] = +lerp(m.price[g], target, .25).toFixed(2);
    }
  }
  for (const id in M) if (M[id].arms) for (const g in M[id].arms) M[id].arms[g] *= .5;
  for (const [seat, v] of customs) { toCrown(seat.civ, v, 'customs'); seat.inc.customs = (seat.inc.customs || 0) + v; }
  tradeFlows();
  inflationDaily();
}
// overland and coastal merchants, beyond the merchantmen we can see: goods flow from cheap markets to dear ones
function tradeFlows() {
  const hubs = Object.values(S.markets);
  for (const A of hubs) {
    const KA = S.kingdoms[A.k]; if (!KA) continue;
    let cap = (4 + S.ships.filter(s => s.type === 'merchant' && s.k >= 0 && S.kingdoms[s.k] && S.kingdoms[s.k].mkt === A.k).length * 4) * (companyOf(KA.civ) ? 1.5 : 1);
    const mult = (has(KA, 'bills') ? 1.25 : 1) * (has(KA, 'jointstock') ? 1.25 : 1) * (S.inst && civEmbraced(KA.civ, 'global_trade') ? 1.2 : 1);
    for (const B of hubs) {
      if (A === B || cap <= 0) continue; const KB = S.kingdoms[B.k]; if (!KB) continue;
      const d = Math.hypot(KA.fire.tx - KB.fire.tx, KA.fire.ty - KB.fire.ty), reach = GS * (KA.comp === KB.comp ? 260 : (built(KA, 'dock').length && built(KB, 'dock').length ? (has(KA, 'nav') ? 900 : 200) : 0));
      if (d > reach || atWar(KA.id, KB.id)) continue;
      const rule = tradeRule(KA.civ, KB);
      for (const g in WARES) {
        // a closed colonial market is worth breaking into only when the margin is wide
        const pa = A.price[g], pb = B.price[g]; if (pb < pa * (rule === 'closed' ? 1.6 : rule === 'tariff' ? 1.45 : 1.3) || A.stock[g] < 1) continue;
        const q = Math.min(A.stock[g] * .35, cap); cap -= q;
        A.stock[g] -= q;
        if (rule === 'closed' && Math.random() < seizeChance(KB)) {   // the contraband is seized, and the crown sells it
          toCrown(KB.civ, q * pb * .1, 'customs'); KB.inc.customs = (KB.inc.customs || 0) + q * pb * .1; B.stock[g] += q * .9; B.inflow[g] += q * .9;
          smuggleNews(`${CV(KB).adj} customs men seize a smuggled cargo of ${wName(g)} from ${KA.name} merchants off ${KB.name}.`, KB);
          if (cap <= 0) break; continue;
        }
        B.stock[g] += q * .9; B.inflow[g] += q * .9;
        moveCoin(KB, KA, q * pb * .3);   // the dear market pays in coin, and its silver drains to the cheap one
        let profit = q * (pb - pa) * .15 * mult * (1 - d / 2000) / lvl(A);
        if (rule === 'tariff') { const duty = profit * TARIFF; profit -= duty; toCrown(KB.civ, duty, 'customs'); KB.inc.customs = (KB.inc.customs || 0) + duty; }
        else if (rule === 'closed') { profit *= 1.3; smuggleNews(`${KA.name} merchants run ${wName(g)} into ${KB.name} under the noses of the ${CV(KB).adj} customs.`, KA); }
        KA.gold += profit; KA.inc.trade += profit; A.trade += profit;
        if (cap <= 0) break;
      }
    }
  }
}
function smuggleNews(t, K) { if (flavorCooldown <= 0 && Math.random() < .25) { flavorCooldown = R(50, 100); log(t, false, K); } }
function inflationDaily() {
  // the price level is kept by pricerev.js
}
// ---------- industry ----------
function pmOf(K, ind) { const I = INDUSTRY[ind]; if (!I) return null; let best = I.pms[0]; for (const p of I.pms) if (!p.req || has(K, p.req)) best = p; return best.req && !has(K, best.req) ? null : best; }
// which input actually feeds the workshop: its own, or the alternative (cotton for wool, gold for silver)
function inputsFor(K, ind, pm) { const I = INDUSTRY[ind], m = mktOf(K), out = {}; for (const g in pm.in) { const alt = I.alt && I.alt[g]; out[alt && (K.rgo === alt || (m && m.stock[alt] > m.stock[g])) ? alt : g] = pm.in[g]; } return out; }
function margin(K, ind) {
  const pm = pmOf(K, ind), m = mktOf(K); if (!pm || !m) return -1;
  const ins = inputsFor(K, ind, pm); let cost = (pm.wood || 0) * 1.2;
  for (const g in ins) { const own = K.rgo === g; if (!own && m.stock[g] < ins[g]) return -1; cost += ins[g] * realPrice(m, g) * (own ? .6 : 1) * .3; }
  const out = INDUSTRY[ind].out, val = (out === 'coin' ? Object.keys(ins).reduce((s, g) => s + ins[g] * WARES[g].base * 1.5, 0) : pm.q * realPrice(m, out)) * .3;
  return val - cost;
}
function bestWorkshop(K) {
  let best = null, bv = .6;
  for (const ind in INDUSTRY) { const n = bOfType(K, 'workshop').filter(b => b.k === K.id && b.type === 'workshop' && b.make === ind).length; if (n >= (K.pop > 90 && ind !== 'printer' ? 2 : 1)) continue; const v = margin(K, ind) / (1 + n); if (v > bv) { bv = v; best = ind; } }
  return best;
}
// one shift's work in a workshop: buy the inputs, make the goods
function runWorkshop(b, v) {
  const K = kOf(b), ind = b.make, pm = pmOf(K, ind), m = mktOf(K); if (!pm || !m) return;
  const ins = inputsFor(K, ind, pm);
  if ((pm.wood || 0) > K.wood) return;
  let cost = 0;
  for (const g in ins) { const fromOwn = Math.min(K.stock[g] || 0, ins[g]), buy = ins[g] - fromOwn; if (buy > m.stock[g]) return; cost += buy * realPrice(m, g) * .3; }
  if (cost > K.gold) return;
  for (const g in ins) { const fromOwn = Math.min(K.stock[g] || 0, ins[g]); K.stock[g] = (K.stock[g] || 0) - fromOwn; m.stock[g] -= ins[g] - fromOwn; }
  K.gold -= cost; K.wood -= pm.wood || 0;
  const boost = (S.inst && civEmbraced(K.civ, 'manufactories') ? 1.25 : 1) * (has(K, 'steam') ? 1.25 : 1) * (hasT(v, 'Diligent') ? 1.2 : 1) * (hasT(v, 'Lazy') ? .8 : 1);
  const q = pm.q * boost * clamp(1 + (1 / rwOf(K) - 1) * .6, 1, 1.25), out = INDUSTRY[ind].out;
  b.made = (b.made || 0) + q; b.pm = pm.n;
  if (out === 'coin') {
    const val = Object.keys(ins).reduce((s, g) => s + ins[g] * WARES[g].base * .6, 0); K.gold += val; K.inc.mint = (K.inc.mint || 0) + val;
    addCoin(K, val * lvl(m));
    return;
  }
  K.stock[out] = (K.stock[out] || 0) + q;
  if (out === 'books') addSci(K, q * .6, v);
  if (out === 'guns') goodsOf(K).guns += q * .5;
  if (out === 'cloth' || out === 'fine_cloth') goodsOf(K).cloth += q * .5;
}
function jobCraft(v) {
  const K = kOf(v), ws = built(K, 'workshop'); if (!ws.length) return false;
  const b = pick(ws), I = INDUSTRY[b.make];
  return goTo(v, adjRect(b.tx, b.ty, 2, 2), () => { faceTo(v, (b.tx + 1) * T); work(v, b.make === 'printer' ? 'study' : 'smith', R(8, 12), () => { runWorkshop(b, v); idle(v, R(1, 3)); }); }, `off to the ${I ? I.name : 'workshop'}`);
}
// ---------- merchantmen carry the market goods too ----------
function wareRun(s, K) {
  const b0 = s.berth, m = mktOf(K); if (!b0 || !m) return false;
  const wc = wComp[idx(b0[2], b0[3])], cap = has(K, 'galleon') ? 14 : 9;
  let best = null, bv = 3;
  for (const id in S.markets) {
    const O = S.markets[id], OK = S.kingdoms[O.k]; if (O === m || !OK || atWar(OK.id, K.id) || outlaw(OK, K)) continue;
    const d = built(OK, 'dock').find(d => d.progress >= 1); if (!d) continue; const b = visitBerth(d); if (!b || wComp[idx(b[2], b[3])] !== wc) continue;
    const rule = tradeRule(K.civ, OK), keep = rule === 'tariff' ? 1 - TARIFF : rule === 'closed' ? 1.25 * (1 - seizeChance(OK)) : 1;   // what a captain expects to keep
    for (const g in WARES) { const amt = Math.min(cap, m.stock[g]); if (amt < 2) continue; const v = (O.price[g] * keep - m.price[g]) * amt * .45 - Math.hypot(b[0] - b0[0], b[1] - b0[1]) / 400 / GS; if (v > bv) { bv = v; best = { O, OK, b, g, amt, rule }; } }
  }
  if (!best) return false;
  const route = seaRoute(b0[2], b0[3], best.b[2], best.b[3]); if (!route) return false;
  const { O, OK, g, amt, rule } = best, cost = amt * m.price[g] * .45 / lvl(m);
  if (K.gold < cost * .5) return false;
  m.stock[g] -= amt; K.gold -= cost * .5; s.hold = { g, amt, ware: true };
  shipTrip(s, route, 'trade', () => {
    moveCoin(OK, K, amt * O.price[g] * .45 * .5); let pay = amt * O.price[g] * .45 / lvl(m) * (has(K, 'jointstock') ? 1.15 : 1); O.stock[g] += amt; O.inflow[g] = (O.inflow[g] || 0) + amt;
    if (rule === 'closed' && Math.random() < seizeChance(OK)) { // caught: ship searched, cargo confiscated
      toCrown(OK.civ, pay * .3, 'customs'); if (OK.inc) OK.inc.customs = (OK.inc.customs || 0) + pay * .3; pay = 0;
      log(`The ${CV(K).adj} merchantman ${s.name} is boarded by ${CV(OK).adj} customs at ${OK.name}, and its smuggled ${wName(g)} confiscated.`, false, OK);
    } else if (rule === 'tariff') { const duty = pay * TARIFF; pay -= duty; toCrown(OK.civ, duty, 'customs'); if (OK.inc) OK.inc.customs = (OK.inc.customs || 0) + duty; }
    else if (rule === 'closed') pay *= 1.25;
    K.gold += pay; K.inc && (K.inc.trade += pay - cost * .5);
    s.hold = null; diffuse(K, OK); diffuse(OK, K); carryDisease(K, OK, .08);
    if (S.inst) carryInst(K, OK);
    if (flavorCooldown <= 0 && Math.random() < .35) { flavorCooldown = R(50, 100); log(`The merchantman ${s.name} sells ${Math.round(amt)} loads of ${wName(g)} in ${OK.name} for ${Math.round(pay)} gold.`, false, K); }
    s.task = 'in port'; s.done = true;
    setTimeoutSim(s, R(8, 16), () => { const back = route.slice().reverse(); shipTrip(s, back, 'home', () => { s.task = 'moored'; s.wait = R(20, 50); }); });
  });
  return true;
}

// ---------- the riches of the land ----------
// where the earth itself is rich: the silver of New Spain, the gold of the Akan and of Bambuk, the silver of Bohemia
// and the Tyrol. A town on such ground digs it out on top of its ordinary trade, merchants flock to buy, and
// every crown with ships and soldiers covets it.
const LODES = [
  { name: 'the silver and gold of Mexico', ware: 'silver', also: 'gold', rich: 2.4, lat: [15, 25], lon: [-106, -94] },
  { name: 'the silver of the Andes', ware: 'silver', rich: 2.8, lat: [-24, -12], lon: [-72, -62] },
  { name: 'the gold of the Akan', ware: 'gold', rich: 2.2, lat: [4, 9.5], lon: [-4, 1.5] },
  { name: 'the gold of Bambuk and Bure', ware: 'gold', rich: 1.6, lat: [10, 15.5], lon: [-12, -6] },
  { name: 'the emeralds and gold of New Granada', ware: 'gold', rich: 1.8, lat: [2, 11], lon: [-77, -71] },
  { name: 'the gold of the Minas', ware: 'gold', rich: 1.5, lat: [-22, -16], lon: [-46, -40] },
  { name: 'the brazilwood coast', ware: 'dyes', rich: 1.1, lat: [-24, -5], lon: [-49, -34] },
  { name: 'the cod banks', ware: 'fish', rich: 1, lat: [43, 52], lon: [-61, -50] },
  { name: 'the beaver country', ware: 'furs', rich: 1.1, lat: [42, 55], lon: [-80, -64] },
  { name: 'the ivory coast', ware: 'ivory', rich: 1, lat: [4, 7], lon: [-8, -4] },
  { name: 'the silver of the Erzgebirge and Kutná Hora', ware: 'silver', rich: 1.2, lat: [49.5, 51], lon: [12, 16] },
  { name: 'the silver of the Tyrol', ware: 'silver', rich: 1, lat: [46.8, 47.6], lon: [10.5, 12.5] },
  { name: 'the copper of Falun', ware: 'copper', rich: 1.1, lat: [59.5, 61], lon: [14.5, 16.5] },
  { name: 'the salt of Wieliczka', ware: 'salt', rich: 1, lat: [49.8, 50.2], lon: [19.6, 20.4] },
];
function lodeAt(tx, ty) { const la = tLat(ty), lo = tLon(tx); return LODES.find(L => la >= L.lat[0] && la <= L.lat[1] && lo >= L.lon[0] && lo <= L.lon[1]) || null; }
const lodeOf = K => K.lode === undefined ? (K.lode = lodeAt(K.fire.tx, K.fire.ty)) : K.lode;
// how much a town's ground is worth to a crown that might take it
const lodeWorth = K => { const L = lodeOf(K); return L ? L.rich * (WARES[L.ware].base / 6) : 0; };
// the mines: dug by the townsfolk, and far harder by the enslaved
function mineLode(K, m) {
  const L = lodeOf(K); if (!L) return;
  const ens = S.villagers.filter(v => v.k === K.id && v.role === 'enslaved').length;
  const q = (.4 + K.pop / 60 + ens / 10) * L.rich * .5;
  K.stock[L.ware] = (K.stock[L.ware] || 0) + q;
  if (L.also) K.stock[L.also] = (K.stock[L.also] || 0) + q * .3;
  if (!K.toldLode && K.pop > 0) { K.toldLode = true; if (CV(K).european && !VOLUNTEERS.has(K.civ)) log(['gold', 'silver', 'copper', 'salt'].includes(L.ware) ? `${K.name} sits on ${L.name}: the mines are opened, and the treasure begins to flow.` : `${K.name} grows rich on ${L.name}.`, true, K); }
}
