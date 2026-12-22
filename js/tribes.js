'use strict';
/* The peoples between the kingdoms. Most of the captives sold on the African coast were not taken in wars between
   the great states, but in raids on smaller, stateless peoples of the interior: villages without a king or an
   army, governed by their elders. Benin, Akan, Jolof and Songhai raid the Igbo villages of the forest and the
   Niger; Kongo raids the Mbundu to its south. Those taken are marched to the coast and sold to the slave ships.
   The villages regrow, and new ones are cleared in the forest. */

CIV.igbo = Object.assign({}, CIV.benin, {
  adj: 'Igbo', folk: 'Igbo', crown: 'their elders', flag: 'igbo', banner: [120, 150, 70], banner2: [230, 210, 150], style: 'hut', keep: 'palisade',
  soldier: 'age-grade warrior', look: { body: [150, 130, 90], sash: [120, 150, 70], helm: 'band' },
  towns: ['Nri', 'Igbo-Ukwu', 'Awka', 'Arochukwu', 'Nsukka', 'Owerri', 'Ibibio', 'Ikwerre', 'Ezza', 'Abiriba', 'Ohafia', 'Nkwerre', 'Tiv', 'Idoma', 'Igala', 'Nupe'],
});
CIV.mbundu = Object.assign({}, CIV.kongo, {
  adj: 'Mbundu', folk: 'Mbundu', crown: 'their elders', flag: 'mbundu', banner: [140, 110, 60], banner2: [220, 200, 160], style: 'hut', keep: 'palisade',
  soldier: 'hunter', look: { body: [150, 120, 80], sash: [140, 110, 60], helm: 'band' },
  towns: ['Kabasa', 'Matamba', 'Libolo', 'Kisama', 'Teke', 'Yaka', 'Lunda', 'Ovimbundu', 'Bailundo', 'Bié', 'Songo', 'Holo', 'Imbangala', 'Kasanje'],
});
const TRIBES = new Set(['igbo', 'mbundu']);
for (const t of TRIBES) VOLUNTEERS.add(t);           // no crown, no formal wars, no diplomacy
const tribeOf = civ => civ === 'kongo' ? 'mbundu' : 'igbo';

function tribeSite(H) {
  let best = null, bs = -1e9;
  for (let k = 0; k < 140; k++) {
    const a = R(0, Math.PI * 2), d = R(28, 75) * GS, tx = Math.round(H.fire.tx + Math.cos(a) * d), ty = Math.round(H.fire.ty + Math.sin(a) * d);
    if (!inB(tx, ty) || tx < 3 || ty < 6 || tx > S.W - 4 || ty > S.H - 3) continue;
    const i = idx(tx, ty); if (landComp[i] !== H.comp || desert[i] || !seatOK(tx, ty)) continue;
    if (owner && owner[i] >= 0 && S.kingdoms[owner[i]] && !S.kingdoms[owner[i]].abandoned && !TRIBES.has(S.kingdoms[owner[i]].civ)) continue;
    let md = 1e9; for (const O of S.kingdoms) if (!O.abandoned) md = Math.min(md, Math.hypot(tx - O.fire.tx, ty - O.fire.ty)); if (md < 18) continue;
    const sc = Math.min(md, 50) + Math.random() * 10 - d * .1; if (sc > bs) { bs = sc; best = { tx, ty }; }
  }
  return best;
}
function foundTribe(H) {
  const s = tribeSite(H); if (!s) return null;
  const civ = tribeOf(H.civ), K = makeKingdom(civ, s.tx, s.ty, { techs: ['agri'] });
  K.rc = 999;   // no realm of their own: they hold only the land they farm
  settle(K, RI(18, 30), Math.random);
  K.food = 80; K.wood = 40;
  countPop(); assignHomes(); assignRoles(K); territorySoon();
  log(`In the country beyond ${H.name}, ${CV(K).adj} families have cleared the forest for a new village: ${K.name}.`, false, K);
  return K;
}
// each kingdom that trades in captives keeps a few villages within its reach to raid; when they thin out, new ones appear
function tribesDaily() {
  for (const H of S.kingdoms) {
    if (H.abandoned || !AFRICAN.has(H.civ) || H.pop < 25) continue;
    const near = S.kingdoms.filter(T => TRIBES.has(T.civ) && !T.abandoned && T.comp === H.comp && Math.hypot(T.fire.tx - H.fire.tx, T.fire.ty - H.fire.ty) < 90 * GS);
    if (near.length < 3 && Math.random() < (near.length ? .25 : .8)) foundTribe(H);
    // the raids: a war band sets out against a village, to bring back as many people as it can
    if (underAttack(H) || S.raids.some(r => r.att === H.id) || Math.random() > .3) continue;
    const prey = near.filter(T => T.pop >= 8 && !underAttack(T) && Math.hypot(T.fire.tx - H.fire.tx, T.fire.ty - H.fire.ty) <= MARCH).sort((a, b) => b.pop - a.pop)[0];
    if (!prey) continue;
    if (launchBattle(null, H, prey, { goal: 'slaves', cap: RI(18, 30) })) log(`${aAn(CV(H).adj, 1)} ${CV(H).adj} war band sets out from ${H.name} to raid the ${CV(prey).adj} village of ${prey.name} for captives.`, false, H);
  }
}
function slaveRaidResult(rd, won, A, D) {
  if (won) { log(`The people of ${D.name} drove off the ${CV(A).adj} raiders.`, false, D); return; }
  const pool = shuffle(S.villagers.filter(v => v.k === D.id && age(v) >= 8 && age(v) < 45)), n = Math.min(pool.length, RI(6, 14) + Math.floor(rd.raiders.filter(r => !r.routed && r.state !== 'dead').length / 2));
  for (const v of pool.slice(0, n)) removeVillager(v, true);
  A.captives = (A.captives || 0) + n; S.trade.taken = (S.trade.taken || 0) + n;
  const burn = S.buildings.filter(b => b.k === D.id && b.progress >= 1 && Math.random() < .3); for (const b of burn) b.fire = Math.max(b.fire || 0, .5);
  countPop(); assignHomes();
  log(`The ${CV(A).adj} raiders fall on ${D.name} and carry off ${n} of its people in chains, to be sold on the coast at ${A.name}.`, true, A);
}
