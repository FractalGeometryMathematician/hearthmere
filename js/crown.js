'use strict';
/* Crowns: the state above the towns. Each has a ruler with administrative, diplomatic and military skill (0 to 6),
   an heir, a dynasty and regnal numbers, and a stability from -100 to +100 that rises under able rulers and in peace,
   and falls with defeat, plague, famine and disputed successions. Unstable crowns tax poorly and their towns revolt. */
// the real monarchs of 1492, where the record keeps them
const RULERS_1492 = {
  spanish: { name: 'Isabel', n: 1, dyn: 'Trastámara', title: 'Queen', age: 41, adm: 6, dip: 5, mil: 4, heir: ['Juan', 14] },
  portuguese: { name: 'João', n: 2, dyn: 'Avis', title: 'King', age: 37, adm: 6, dip: 5, mil: 4, heir: ['Manuel', 23] },
  british: { name: 'Henry', n: 7, dyn: 'Tudor', title: 'King', age: 35, adm: 6, dip: 4, mil: 3, heir: ['Arthur', 5] },
  french: { name: 'Charles', n: 8, dyn: 'Valois', title: 'King', age: 22, adm: 2, dip: 3, mil: 4, heir: ['Louis', 30] },
  dutch: { name: 'Philip', n: 1, dyn: 'Habsburg', title: 'Duke', age: 14, adm: 3, dip: 3, mil: 2, heir: ['Charles', 0] },
  kalmar: { name: 'Hans', n: 1, dyn: 'Oldenburg', title: 'King', age: 36, adm: 3, dip: 3, mil: 3, heir: ['Christian', 11] },
  austrian: { name: 'Maximilian', n: 1, dyn: 'Habsburg', title: 'Archduke', age: 33, adm: 3, dip: 5, mil: 5, heir: ['Philip', 14] },
  polish: { name: 'Jan Olbracht', n: 1, dyn: 'Jagiellon', title: 'King', age: 32, adm: 3, dip: 2, mil: 4, heir: ['Aleksander', 31] },
  ottoman: { name: 'Bayezid', n: 2, dyn: 'Osman', title: 'Sultan', age: 45, adm: 5, dip: 3, mil: 3, heir: ['Selim', 22] },
  papal: { name: 'Alexander', n: 6, dyn: 'Borgia', title: 'Pope', age: 61, adm: 4, dip: 6, mil: 3, elective: true },
  hre: { name: 'Friedrich', n: 3, dyn: 'Habsburg', title: 'Emperor', age: 77, adm: 3, dip: 3, mil: 1, heir: ['Maximilian', 33] },
  mamluk: { name: 'Qaytbay', n: 1, dyn: 'Burji', title: 'Sultan', age: 76, adm: 5, dip: 4, mil: 4, heir: ['al-Nasir Muhammad', 16] },
  hafsid: { name: 'Abu Zakariya Yahya', n: 2, dyn: 'Hafsid', title: 'Caliph', age: 30, adm: 2, dip: 2, mil: 2, heir: ['Abu Abdallah Muhammad', 6] },
  wattasid: { name: 'Muhammad al-Shaykh', n: 1, dyn: 'Wattasid', title: 'Sultan', age: 50, adm: 3, dip: 3, mil: 4, heir: ['Muhammad al-Burtuqali', 20] },
  aztec: { name: 'Ahuitzotl', n: 1, dyn: 'Acamapichtli', title: 'Huey Tlatoani', age: 40, adm: 4, dip: 2, mil: 6, heir: ['Moctezuma', 26] },
  songhai: { name: 'Sonni Ali', n: 1, dyn: 'Sonni', title: 'Sunni', age: 58, adm: 4, dip: 2, mil: 6, heir: ['Sonni Baru', 25] },
  kongo: { name: 'Nzinga a Nkuwu', n: 1, dyn: 'Kilukeni', title: 'Manikongo', age: 52, adm: 3, dip: 4, mil: 3, heir: ['Mvemba a Nzinga', 36] },
  benin: { name: 'Ozolua', n: 1, dyn: 'Eweka', title: 'Oba', age: 40, adm: 3, dip: 3, mil: 6, heir: ['Esigie', 18] },
  taino: { name: 'Guacanagarí', n: 1, dyn: 'Marién', title: 'Cacique', age: 35, adm: 2, dip: 4, mil: 2 },
  iroquois: { name: 'Tadodaho', n: 1, dyn: 'Onondaga', title: 'Firekeeper', age: 50, adm: 3, dip: 5, mil: 3, elective: true },
};
// how many of each name had already reigned, so that a new Louis in France is Louis XII
const HIST_REGNAL = {
  french: { Louis: 11, Charles: 8, Philippe: 6, Jean: 2, Henri: 1, François: 0 }, british: { Henry: 7, Edward: 4, Richard: 3, John: 1, Arthur: 0 },
  spanish: { Juan: 2, Enrique: 4, Alfonso: 11, Fernando: 4, Pedro: 1, Carlos: 0, Felipe: 0 }, portuguese: { João: 2, Afonso: 5, Manuel: 0, Pedro: 1, Duarte: 1, Sebastião: 0 },
  kalmar: { Christian: 1, Hans: 1, Erik: 7, Christoffer: 1, Frederik: 0 }, ottoman: { Mehmed: 2, Murad: 2, Bayezid: 2, Selim: 0, Süleyman: 0, Ahmed: 0, Mustafa: 0 },
  hre: { Friedrich: 3, Karl: 4, Heinrich: 7, Otto: 4, Konrad: 3, Maximilian: 0, Albrecht: 2, Rudolf: 1 }, austrian: { Albrecht: 6, Friedrich: 5, Leopold: 4, Rudolf: 4, Ferdinand: 0, Maximilian: 0, Philip: 0 },
  polish: { Kazimierz: 4, Władysław: 3, Bolesław: 5, Aleksander: 0, Zygmunt: 0, Jan: 0 }, dutch: { Philip: 1, Charles: 0, Willem: 0 },
};
const PAPAL = { Pius: 2, Julius: 0, Leo: 9, Adrian: 5, Clement: 7, Paul: 2, Gregory: 12, Sixtus: 4, Innocent: 8, Urban: 6, Marcellus: 1, Benedict: 13 };
const SOLO = new Set(['Isabel', 'Sonni Ali', 'Qaytbay', 'Ahuitzotl', 'Guacanagarí', 'Ozolua', 'Nzinga a Nkuwu']);
const crownTowns = civ => S.kingdoms.filter(K => K.civ === civ && !K.abandoned);
const crownOf = K => S.crowns && S.crowns[K.civ];
const seatOf = civ => { const ts = crownTowns(civ); return ts.length ? ts.reduce((a, b) => a.id < b.id ? a : b) : null; };
const ROMAN = n => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI'][n] || n;
const yearsPerDay = 1 / (SEASON_DAYS * 4);
function rulerTitle(civ) { const C = S.crowns[civ]; return C.ruler.title || ({ pirate: 'Captain', maroon: 'Headman', ottoman: 'Sultan', mamluk: 'Sultan', wattasid: 'Sultan', hafsid: 'Caliph', papal: 'Pope', hre: 'Emperor', aztec: 'Huey Tlatoani' })[civ] || (CIV[civ].european ? 'King' : 'Chief'); }
function rulerName(civ) { const C = S.crowns[civ], r = C.ruler; return `${r.name}${r.n && !r.single ? ' ' + ROMAN(r.n) : ''}`; }
function rulerFull(civ) { const C = S.crowns[civ], r = C.ruler; return `${rulerTitle(civ)} ${rulerName(civ)}${r.dyn ? ` of the house of ${r.dyn}` : ''}`; }
const skill = () => clamp(Math.round(gauss() * 1.6 + 3), 0, 6);
function makeHeir(civ, name, age) {
  const C = CIV[civ], m = C.first.filter((_, i) => i % 2 === 0);
  return { name: name || pick(m.length ? m : C.first), age: age ?? RI(0, 12), adm: skill(), dip: skill(), mil: skill() };
}
function initCrowns() {
  S.crowns = S.crowns || {};
  for (const civ of new Set(S.kingdoms.map(K => K.civ))) {
    if (S.crowns[civ]) continue;
    const H = RULERS_1492[civ], C = CIV[civ];
    const ruler = H ? { name: H.name, n: H.n, dyn: H.dyn, title: H.title, age: H.age, adm: H.adm, dip: H.dip, mil: H.mil, single: SOLO.has(H.name) } : { name: pick(C.first.filter((_, i) => i % 2 === 0)), n: 1, dyn: null, title: null, age: RI(25, 55), adm: skill(), dip: skill(), mil: skill(), single: true };
    const regnal = Object.assign({}, civ === 'papal' ? PAPAL : HIST_REGNAL[civ] || {}); regnal[ruler.name] = ruler.n;
    S.crowns[civ] = { ruler, heir: H && H.elective ? null : H && H.heir ? makeHeir(civ, H.heir[0], H.heir[1]) : makeHeir(civ), stab: 20, regnal, since: dayNum(), elective: !!(H && H.elective) || civ === 'pirate' || civ === 'maroon', log: [] };
  }
}
// what drags a crown's stability up or down, and where it settles
function stabTarget(civ) {
  const C = S.crowns[civ], r = C.ruler, towns = crownTowns(civ);
  let t = (r.adm - 3) * 12 + (r.dip - 3) * 4;
  const wars = S.wars.filter(w => w.a === civ || w.b === civ).length; t -= wars * 14;
  if (towns.some(K => K.famine)) t -= 15;
  if (towns.some(K => K.epi && K.epi.cases > 3)) t -= 12;
  if (C.regency) t -= 20;
  if (has0(civ, 'humanism')) t += 10;
  if (S.inst && civEmbraced(civ, 'renaissance')) t += 5;
  const unpaid = towns.filter(K => K.unpaid > 1).length; t -= unpaid * 6;
  t += estatesStab(civ);
  t += faithStab(civ);
  return clamp(t + 10, -80, 90);
}
const has0 = (civ, t) => { const K = seatOf(civ); return !!K && has(K, t); };
function stabHit(civ, n, why) {
  const C = S.crowns && S.crowns[civ]; if (!C) return;
  C.stab = clamp(C.stab + n, -100, 100);
  if (why && Math.abs(n) >= 10) log(`${capFirst(CIV[civ].crown)} ${n > 0 ? 'grows more stable' : 'is shaken'}: ${why}.`, n < 0, seatOf(civ));
}
// a crown's yield from its towns: taxes, levies, research
const stabMul = K => { const C = crownOf(K); return C ? 1 + C.stab / 250 : 1; };
const admMul = K => { const C = crownOf(K); return C ? 1 + (C.ruler.adm - 3) * .04 : 1; };
const milMul = K => { const C = crownOf(K); return C ? 1 + (C.ruler.mil - 3) * .035 : 1; };
function crownsDaily() {
  if (!S.crowns) initCrowns(); else initCrowns();
  for (const civ in S.crowns) {
    const C = S.crowns[civ], towns = crownTowns(civ);
    if (!towns.length) { delete S.crowns[civ]; continue; }
    const r = C.ruler; r.age += yearsPerDay; if (C.heir) C.heir.age += yearsPerDay;
    C.stab += (stabTarget(civ) - C.stab) * .06;
    if (C.regency && C.heir == null) C.regency = false;
    if (C.regency && r.age >= 16) { C.regency = false; log(`${rulerFull(civ)} comes of age and rules in their own right.`, false, seatOf(civ)); }
    // mortality: a ruler's year is a twelfth of a day here
    const py = r.age < 30 ? .012 : r.age < 45 ? .02 : r.age < 60 ? .045 : r.age < 70 ? .09 : r.age < 80 ? .17 : .3;
    if (Math.random() < py * yearsPerDay) { succession(civ, r.age > 60 ? 'old age' : pick(['a fever', 'a fall from a horse', 'a sudden illness', 'the flux', 'a wound that festered'])); continue; }
    if (C.heir && Math.random() < (C.heir.age < 5 ? .06 : .012) * yearsPerDay) { log(`The heir of ${CIV[civ].crown}, ${C.heir.name}, has died. The court is in mourning.`, true, seatOf(civ)); C.heir = null; stabHit(civ, -8); }
    if (!C.heir && !C.elective && r.age < 55 && Math.random() < .25 * yearsPerDay) { C.heir = makeHeir(civ); log(`An heir is born to ${rulerFull(civ)}: ${C.heir.name}.`, false, seatOf(civ)); stabHit(civ, 5); }
    // unrest: a deeply unstable crown's lesser towns rise against it
    if (C.stab < -40 && towns.length > 1 && Math.random() < (-C.stab - 30) / 900) revolt(civ, towns);
  }
}
function succession(civ, cause) {
  const C = S.crowns[civ], old = rulerFull(civ), seat = seatOf(civ);
  let next, crisis = false;
  if (C.elective) next = { name: civ === 'papal' ? pick(Object.keys(PAPAL)) : pick(CIV[civ].first.filter((_, i) => i % 2 === 0)), age: RI(45, 70), adm: skill(), dip: skill(), mil: skill(), dyn: pick(CIV[civ].last) };
  else if (C.heir) next = Object.assign({ dyn: C.ruler.dyn }, C.heir);
  else { crisis = true; next = Object.assign(makeHeir(civ, null, RI(18, 50)), { dyn: Math.random() < .5 ? C.ruler.dyn : pick(CIV[civ].last.filter(Boolean)) || C.ruler.dyn }); }
  C.regnal[next.name] = (C.regnal[next.name] || 0) + 1;
  C.ruler = { name: next.name, n: C.regnal[next.name], dyn: next.dyn, title: C.ruler.title, age: next.age, adm: next.adm, dip: next.dip, mil: next.mil, single: false };
  if (crisis) C.crisisAt = dayNum();
  C.heir = C.elective ? null : makeHeir(civ, null, RI(0, 6)); C.since = dayNum(); C.regency = !C.elective && next.age < 16;
  log(`${old} has died of ${cause}. ${crisis ? `With no heir, the succession is disputed: ${rulerFull(civ)} seizes the throne.` : `Long live ${rulerFull(civ)}${C.regency ? `, a child of ${Math.floor(next.age)}, under a regent` : ''}!`}`, true, seat);
  stabHit(civ, crisis ? -35 : C.regency ? -15 : -8);
  // a disputed throne invites a neighbour's claim
  if (crisis) { const foe = [...new Set(S.kingdoms.map(K => K.civ))].filter(o => o !== civ && !allied(civ, o) && casusBelli(o, civ)).sort((a, b) => frontier(civ, b) - frontier(civ, a))[0]; if (foe && !warOf(foe, civ) && Math.random() < .6) { declareWar(foe, civ); const w = warOf(foe, civ); if (w) w.cause = 'a disputed succession'; } }
}
function revolt(civ, towns) {
  const seat = seatOf(civ), K = pick(towns.filter(k => k !== seat)); if (!K) return;
  const lost = Math.floor(K.gold * .4); K.gold -= lost;
  const sol = S.villagers.filter(v => v.k === K.id && v.role === 'soldier');
  for (const v of sol.slice(0, Math.ceil(sol.length / 3))) { v.role = 'peasant'; v.guard = null; }
  const b = pick(S.buildings.filter(b => b.k === K.id && b.progress >= 1 && b.type !== 'fort' && b.type !== 'fortress')); if (b) b.fire = Math.max(b.fire || 0, .5);
  log(`REVOLT! The people of ${K.name} rise against ${rulerFull(civ)}: the tax rolls are burnt and the garrison melts away.`, true, K);
  stabHit(civ, 6);    // the outburst releases some of the pressure
}
// victories steady a crown; defeats shake it
function crownBattle(rd, won) {
  { const D = S.kingdoms[rd.def], A = rd.att >= 0 ? S.kingdoms[rd.att] : null, loser = won ? A : D; if (loser && S.crowns && S.crowns[loser.civ]) S.crowns[loser.civ].lostAt = dayNum(); }
  if (!S.crowns || rd.att < 0) return;
  const A = S.kingdoms[rd.att], D = S.kingdoms[rd.def]; if (!A || !D) return;
  if (won) { stabHit(A.civ, -4); stabHit(D.civ, 3); } else { stabHit(A.civ, 3); stabHit(D.civ, rd.annexed ? -10 : -4); }
}
