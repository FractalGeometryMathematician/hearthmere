'use strict';
/* Technology in ages. Research is done by the crown, pooled from the study of all its towns. Each age opens a new set of
   advances, and some can only be taken by a crown that has embraced an institution: the Renaissance, the Printing Press,
   Global Trade, Manufactories, the Enlightenment. Institutions are born in one town and spread to its neighbours,
   its market and its trading partners; a crown embraces one once it has taken root in half its towns.
   An age begins at its date, or sooner if the leading crown has already mastered most of the last one. */
const AGES = [
  { id: 'renaissance', name: 'the Age of Renaissance', year: 1492 },
  { id: 'discovery', name: 'the Age of Discovery', year: 1510 },
  { id: 'reformation', name: 'the Age of Reformation', year: 1540 },
  { id: 'absolutism', name: 'the Age of Absolutism', year: 1600 },
  { id: 'revolutions', name: 'the Age of Revolutions', year: 1700 },
];
const AGE_OF = { agri: 'renaissance', masonry: 'renaissance', ships: 'renaissance', nav: 'renaissance', gun: 'renaissance', press: 'renaissance', steel: 'renaissance', med: 'discovery', fort: 'discovery', galleon: 'discovery', bank: 'discovery', astro: 'discovery' };
for (const t of TECHS) t.age = AGE_OF[t.id] || 'renaissance';
const NEW_ADVANCES = [
  { id: 'humanism', name: 'Humanism', age: 'renaissance', cost: 70, req: ['press'], inst: 'renaissance', note: 'steadier realms and Venetian scarlet dyes' },
  { id: 'broadloom', name: 'Flemish Broadlooms', age: 'renaissance', cost: 60, req: [], note: 'weavers make more cloth' },
  { id: 'trace', name: "Trace Italienne", age: 'renaissance', cost: 90, req: ['masonry', 'gun'], inst: 'renaissance', note: 'star forts half again as strong' },
  { id: 'bills', name: 'Bills of Exchange', age: 'renaissance', cost: 80, req: ['press'], note: 'merchants earn more' },
  { id: 'putting_out', name: 'The Putting-Out System', age: 'discovery', cost: 110, req: ['broadloom'], note: 'cottage weavers triple the cloth' },
  { id: 'blast', name: 'Blast Furnaces', age: 'discovery', cost: 120, req: ['steel'], note: 'ironworks make twice the tools' },
  { id: 'pike_shot', name: 'Pike and Shot', age: 'discovery', cost: 120, req: ['gun', 'steel'], note: 'armies fight harder' },
  { id: 'jointstock', name: 'Joint-Stock Companies', age: 'discovery', cost: 130, req: ['bills', 'nav'], inst: 'global_trade', note: 'trade and shipping profits rise' },
  { id: 'cartography', name: 'Cartography', age: 'discovery', cost: 100, req: ['nav'], note: 'swifter voyages' },
  { id: 'distill', name: 'Distilling', age: 'discovery', cost: 90, req: [], note: 'pot stills double the rum' },
  { id: 'manufactory', name: 'Manufactories', age: 'reformation', cost: 180, req: ['putting_out'], inst: 'manufactories', note: 'great workshops under one roof' },
  { id: 'flintlock', name: 'Flintlocks', age: 'reformation', cost: 170, req: ['pike_shot'], note: 'armies fight harder still' },
  { id: 'central_bank', name: 'Central Banking', age: 'reformation', cost: 160, req: ['bank'], note: 'inflation melts away; the screw press' },
  { id: 'scientific', name: 'The Scientific Method', age: 'reformation', cost: 170, req: ['astro', 'press'], inst: 'printing', note: 'faster research; paper mills' },
  { id: 'line_ships', name: 'Ships of the Line', age: 'reformation', cost: 160, req: ['galleon'], note: 'stouter warships' },
  { id: 'standing', name: 'Standing Armies', age: 'absolutism', cost: 230, req: ['flintlock'], note: 'drilled regiments' },
  { id: 'canals', name: 'Canals', age: 'absolutism', cost: 210, req: ['manufactory'], note: 'goods reach market more cheaply' },
  { id: 'enlight', name: 'Enlightenment Thought', age: 'absolutism', cost: 240, req: ['scientific'], inst: 'enlightenment', note: 'steadier realms, faster research' },
  { id: 'steam', name: 'Steam Engines', age: 'revolutions', cost: 320, req: ['manufactory', 'enlight'], note: 'every workshop makes a quarter more' },
];
for (const a of NEW_ADVANCES) if (!TECH[a.id]) { TECHS.push(a); TECH[a.id] = a; }
const INSTITUTIONS = {
  renaissance: { name: 'the Renaissance', age: 'renaissance', bonus: 'research +10%' },
  printing: { name: 'the Printing Press', age: 'renaissance', bonus: 'research +15%' },
  global_trade: { name: 'Global Trade', age: 'discovery', bonus: 'trade +20%' },
  manufactories: { name: 'Manufactories', age: 'reformation', bonus: 'workshops +25%' },
  enlightenment: { name: 'the Enlightenment', age: 'absolutism', bonus: 'stability, research +15%' },
};
const curAge = () => AGES[S.age || 0];
const ageIdx = id => AGES.findIndex(a => a.id === id);
const civEmbraced = (civ, id) => !!(S.crowns && S.crowns[civ] && S.crowns[civ].inst && S.crowns[civ].inst[id]);
const instAt = (K, id) => (K.inst && K.inst[id]) || 0;
function crownSciMul(civ) {
  return 1 + (civEmbraced(civ, 'renaissance') ? .1 : 0) + (civEmbraced(civ, 'printing') ? .15 : 0) + (civEmbraced(civ, 'enlightenment') ? .15 : 0) + (has0(civ, 'scientific') ? .3 : 0)
    + (S.crowns && S.crowns[civ] ? (S.crowns[civ].ruler.adm - 3) * .04 : 0);
}
function advCost(civ, t) {
  const C = S.crowns[civ], n = C.adv ? C.adv.length : 0, behind = ageIdx(t.age) < (S.age || 0) ? .65 : 1;
  return t.cost * (1 + n * .06) * behind * 3.5;
}
function availableAdv(civ) {
  const K = seatOf(civ); if (!K) return [];
  return TECHS.filter(t => !has(K, t.id) && ageIdx(t.age) <= (S.age || 0) && t.req.every(r => has(K, r)) && (!t.inst || civEmbraced(civ, t.inst)));
}
// research flows to the crown; the crown chooses what to study next, favouring what serves its economy
function crownResearch(K, pts, who) {
  const civ = K.civ, C = S.crowns && S.crowns[civ]; if (!C) return false;
  C.sci = (C.sci || 0) + pts * crownSciMul(civ);
  if (!C.research || !TECH[C.research] || has(K, C.research)) {
    const av = availableAdv(civ); if (!av.length) { C.research = null; return true; }
    const wantInd = S.buildings.some(b => b.type === 'workshop' && S.kingdoms[b.k] && S.kingdoms[b.k].civ === civ);
    av.sort((a, b) => (a.cost - (wantInd && /loom|putting|blast|manufactory|distill/.test(a.id) ? 40 : 0)) - (b.cost - (wantInd && /loom|putting|blast|manufactory|distill/.test(b.id) ? 40 : 0)));
    C.research = (Math.random() < .6 ? av[0] : pick(av)).id;
  }
  const t = TECH[C.research];
  if (C.sci >= advCost(civ, t)) {
    C.sci = 0; C.adv = C.adv || []; C.adv.push(t.id); C.research = null;
    for (const T2 of crownTowns(civ)) if (!T2.techs.includes(t.id)) T2.techs.push(t.id);
    if (who) event(who, `credited with the discovery of ${t.name}`);
    log(`${capFirst(CIV[civ].crown)} masters ${t.name}: ${t.note}.${who ? ` Credit goes to ${fullName(who)} of ${kOf(who).name}.` : ''}`, false, K);
    if (Music.ac) Music.bell(.35);
  }
  for (const T2 of crownTowns(civ)) { T2.research = C.research; T2.sci = C.sci; }
  return true;
}
function advancesDaily() {
  S.age = S.age || 0;
  // crowns keep every town current with the advances it has mastered
  for (const civ in S.crowns || {}) { const seat = seatOf(civ); if (!seat) continue; const all = new Set(crownTowns(civ).flatMap(K => K.techs)); for (const K of crownTowns(civ)) for (const t of all) if (!K.techs.includes(t)) K.techs.push(t); S.crowns[civ].adv = [...all]; }
  // the turning of the ages
  const year = 1492 + Math.floor(S.t / (SEASON_DAYS * 4)), next = AGES[S.age + 1];
  if (next) {
    const cur = AGES[S.age].id, inAge = TECHS.filter(t => t.age === cur), lead = Math.max(0, ...Object.keys(S.crowns || {}).map(c => { const K = seatOf(c); return K ? inAge.filter(t => has(K, t.id)).length / inAge.length : 0; }));
    if (year >= next.year || (lead >= .8 && dayNum() >= 36 * (S.age + 1))) { S.age++; log(`A NEW AGE: the world enters ${next.name}. New advances lie open to every crown.`, true); birthInstitutions(); }
  }
  instDaily();
}
// ---------- institutions ----------
function birthInstitutions() {
  S.inst = S.inst || {};
  const born = (id, K) => { if (S.inst[id] || !K) return; S.inst[id] = { origin: K.name, day: dayNum() }; K.inst = K.inst || {}; K.inst[id] = 100; log(`${capFirst(INSTITUTIONS[id].name)} is born in ${K.name}, and begins to spread across the world.`, true, K); };
  if (!S.inst.renaissance) { const R0 = S.kingdoms.find(k => k.name === 'Roma') || seatOf('papal'); born('renaissance', R0); for (const K of S.kingdoms) if (K.civ === 'papal' || (Math.hypot(K.fire.tx - R0.fire.tx, K.fire.ty - R0.fire.ty) < 60 * GS)) { K.inst = K.inst || {}; K.inst.renaissance = Math.max(K.inst.renaissance || 0, 60); } }
  if (!S.inst.printing) { const F = S.kingdoms.find(k => k.name === 'Frankfurt') || seatOf('hre'); born('printing', F); for (const K of S.kingdoms) if (K.civ === 'hre' || K.civ === 'dutch') { K.inst = K.inst || {}; K.inst.printing = Math.max(K.inst.printing || 0, 55); } }
  const a = S.age || 0;
  if (a >= 1 && !S.inst.global_trade) { const hubs = Object.values(S.markets || {}).filter(m => S.kingdoms[m.k]); hubs.sort((x, y) => (y.trade || 0) - (x.trade || 0)); born('global_trade', hubs.length ? S.kingdoms[hubs[0].k] : seatOf('spanish')); }
  if (a >= 2 && !S.inst.manufactories) { const by = S.kingdoms.slice().sort((x, y) => S.buildings.filter(b => b.k === y.id && b.type === 'workshop').length - S.buildings.filter(b => b.k === x.id && b.type === 'workshop').length); born('manufactories', by[0]); }
  if (a >= 3 && !S.inst.enlightenment) { const by = S.kingdoms.slice().sort((x, y) => built(y, 'college').length - built(x, 'college').length); born('enlightenment', by[0]); }
}
function carryInst(K, O) { for (const id in S.inst || {}) { const p = instAt(K, id); if (p > 30) { O.inst = O.inst || {}; O.inst[id] = Math.min(100, instAt(O, id) + p * .05); } } }
function instDaily() {
  if (!S.inst) birthInstitutions();
  for (const id in S.inst) {
    const grow = new Map();
    for (const K of S.kingdoms) {
      let g = built(K, 'college').length * .6 + (civEmbraced(K.civ, id) ? 1.2 : 0);
      for (const O of S.kingdoms) { if (O === K) continue; const p = instAt(O, id); if (p < 10) continue; const d = Math.hypot(O.fire.tx - K.fire.tx, O.fire.ty - K.fire.ty); if (d < 90 * GS) g += p * .02 * (1 - d / 90 / GS) * (O.civ === K.civ ? 1.4 : 1); }
      const m = mktOf(K); if (m && S.kingdoms[m.k]) g += instAt(S.kingdoms[m.k], id) * .012;
      grow.set(K, g);
    }
    for (const [K, g] of grow) if (g > 0) { K.inst = K.inst || {}; K.inst[id] = Math.min(100, instAt(K, id) + g); }
  }
  // embracing: once an institution has taken root in half a crown's towns (by people), the crown adopts it
  for (const civ in S.crowns || {}) {
    const C = S.crowns[civ], ts = crownTowns(civ), pop = ts.reduce((s, K) => s + K.pop, 0) || 1; C.inst = C.inst || {};
    for (const id in S.inst) {
      if (C.inst[id]) continue;
      const share = ts.reduce((s, K) => s + K.pop * instAt(K, id) / 100, 0) / pop;
      C.instShare = C.instShare || {}; C.instShare[id] = share;
      if (share >= .5) { C.inst[id] = dayNum(); log(`${capFirst(CIV[civ].crown)} embraces ${INSTITUTIONS[id].name}.`, false, seatOf(civ)); stabHit(civ, 4); }
    }
  }
}
