'use strict';
/* The maroon wars. Colonies that hold people in slavery send militia columns into the forest against the free villages
   their runaways fled to. The maroons know the forest: they ambush the column on the march and fight hard at home, so
   many expeditions fail. One that wins burns the village and drags people back into slavery; a village broken
   down to a handful, or beaten again and again, falls to the colony. A village that has thrown back expedition after
   expedition may instead be bought off with a treaty, as Spain made peace with Yanga (1609) and San Basilio de
   Palenque (1713) and Britain with the Jamaican maroons (1739): its people are recognised free and keep their
   land, and in return they accept the crown's rule, fight for the colony and send back the runaways who come to them. */
const harbourers = M => M.harbor || (M.harbor = {});
// runaways who reach a village mark it in the eyes of the colony they fled
function noteRunaway(K, M) { const h = harbourers(M); h[K.civ] = (h[K.civ] || 0) + 1; }
function expeditionsDaily() {
  if (dayNum() < 3) return;
  treatiesDaily();
  for (const M of S.kingdoms.filter(K => K.civ === 'maroon')) {
    if (M.secret) { discoverHideout(M); continue; }
    if (S.raids.some(r => r.def === M.id) || isWinterAt(M.fire.ty)) continue;
    // the slaveholding crowns nearby, keenest first: those whose people fled here, those with the most enslaved
    const near = S.kingdoms.filter(K => !VOLUNTEERS.has(K.civ) && CV(K).european && K.comp === M.comp && Math.hypot(K.fire.tx - M.fire.tx, K.fire.ty - M.fire.ty) <= MARCH && !underAttack(K));
    const civs = [...new Set(near.map(K => K.civ))];
    if (M.formerCiv && CIV[M.formerCiv] && S.kingdoms.some(K => K.civ === M.formerCiv && !K.abandoned) && !civs.includes(M.formerCiv)) civs.push(M.formerCiv);
    if (!civs.length) continue;
    const score = c => (c === M.formerCiv ? 8 : 0) + (harbourers(M)[c] || 0) * 2 + S.villagers.filter(v => v.role === 'enslaved' && S.kingdoms[v.k] && S.kingdoms[v.k].civ === c).length / 6 + (M.grudgeOf && M.grudgeOf[c] || 0);
    const civ = civs.sort((a, b) => score(b) - score(a))[0], sc = score(civ);
    if (sc < 1 || Math.random() > Math.min(.35, .04 + sc * .02)) continue;
    const A = (near.some(K => K.civ === civ) ? near : S.kingdoms).filter(K => K.civ === civ && !K.abandoned).sort((a, b) => Math.hypot(a.fire.tx - M.fire.tx, a.fire.ty - M.fire.ty) - Math.hypot(b.fire.tx - M.fire.tx, b.fire.ty - M.fire.ty))[0];
    if (!A) continue;   // the only towns of that crown nearby lie abandoned
    if (!launchBattle(null, A, M, { goal: 'expedition', need: null, cap: 30, reach: 1100 * GS })) continue;
    const rd = S.raids.find(r => r.def === M.id && r.att >= 0); if (!rd) continue;
    rd.expedition = true;
    log(M.formerCiv === A.civ ? `${capFirst(CIV[A.civ].crown)} sends its soldiers to retake ${M.name} from those who rose there.` : `The ${CV(A).adj} militia of ${A.name} sets out into the forest against the maroon village of ${M.name}, to bring back those who fled.`, true, M);
  }
}
// ---------- treaties ----------
// a colony that cannot beat a free village makes peace with it: the village becomes a free town of the crown
function treatiesDaily() {
  for (const M of S.kingdoms.filter(K => K.civ === 'maroon' && !K.abandoned && !K.secret && K.pop >= 14)) {
    if (S.raids.some(r => r.def === M.id || r.att === M.id)) continue;
    const g = M.grudgeOf || {}, fighters = S.villagers.filter(v => v.k === M.id && v.role === 'soldier').length;
    // the crowns nearby that have tried and failed, or that face a village too strong to try
    // (a crown that has sent its expeditions by sea treats from wherever its nearest town is)
    const near = S.kingdoms.filter(K => colonial(K.civ) && !K.abandoned && !K.freeTown && !underAttack(K) && ((K.comp === M.comp && Math.hypot(K.fire.tx - M.fire.tx, K.fire.ty - M.fire.ty) <= MARCH) || (g[K.civ] || 0) >= 2));
    const civs = [...new Set(near.map(K => K.civ))].filter(c => (g[c] || 0) >= 2 || (fighters >= 8 && M.pop >= 30 && dayNum() - (M.freedAt ?? M.founded ?? 0) > YEAR * 3));
    if (!civs.length) continue;
    const civ = civs.sort((a, b) => (g[b] || 0) - (g[a] || 0))[0];
    // a crown at war elsewhere wants peace in its own backwoods; one whose colony this was wants it back by force
    let p = .02 + Math.min(.04, (g[civ] || 0) * .008) + (crownAtWar(civ) ? .02 : 0);
    if (M.formerCiv === civ) p *= .4;
    if (Math.random() > p) continue;
    const A = near.filter(K => K.civ === civ).sort((a, b) => Math.hypot(a.fire.tx - M.fire.tx, a.fire.ty - M.fire.ty) - Math.hypot(b.fire.tx - M.fire.tx, b.fire.ty - M.fire.ty))[0];
    if (A) makeTreaty(M, A);
  }
}
function makeTreaty(M, A) {
  const tried = (M.grudgeOf && M.grudgeOf[A.civ]) || 0, chief = S.villagers.find(v => v.k === M.id && v.role === 'soldier' && age(v) >= 25) || S.villagers.find(v => v.k === M.id && age(v) >= 25);
  annex(M, A, true);
  Object.assign(M, { freeTown: true, treatyWith: A.civ, treatyAt: dayNum(), freedAt: null, formerCiv: null, harbor: {}, grudgeOf: {}, repulsed: 0, secret: false, loyal: 55 });
  for (const v of S.villagers) if (v.k === M.id) { if (v.enslaved || v.role === 'enslaved') { v.role = 'peasant'; v.enslaved = false; } event(v, `saw ${M.name} recognised free by treaty with ${CIV[A.civ].crown}`); }
  log(`PEACE IN THE FOREST. ${tried >= 2 ? `After ${tried} expeditions thrown back, the` : 'The'} governor of ${A.name} signs a treaty with the maroons of ${M.name}${chief ? `, led by ${fullName(chief)}` : ''}. They are free and keep their land, and in return they accept the rule of ${CIV[A.civ].crown}, will fight for the colony and must send back any runaway who comes to them. ${M.name} now flies the ${CV(A).adj} flag.`, true, M);
  countPop(); assignHomes(); territorySoon();
}
// ---------- slave-catchers ----------
// A free village close to a colony lives under constant threat: catchers work the woods around it, follow runaways
// home, and come back with the local militia to drag people back. The nearer the village, the more often they come.
const CATCH_R = 45 * GS;
function catchersDaily() {
  if (dayNum() < 2) return;
  for (const M of S.kingdoms.filter(K => K.civ === 'maroon' && !K.abandoned && K.freedAt == null)) {
    if (S.raids.some(r => r.def === M.id)) continue;
    const C = S.kingdoms.filter(K => CV(K).european && !VOLUNTEERS.has(K.civ) && !K.abandoned && K.comp === M.comp && !underAttack(K) && K.pop >= 8)
      .map(K => [K, Math.hypot(K.fire.tx - M.fire.tx, K.fire.ty - M.fire.ty)]).sort((a, b) => a[1] - b[1])[0];
    if (!C || C[1] >= CATCH_R) continue;
    const [A, d] = C, p = .45 * (1 - d / CATCH_R);
    if (M.secret) { if (Math.random() < p * .7) reveal(M, `slave-catchers working the woods near ${A.name} followed a runaway's trail`, A); continue; }
    if (Math.random() > p) continue;
    const cap = clamp(4 + Math.floor(M.pop / 4), 4, 14);
    if (!A) continue;   // the only towns of that crown nearby lie abandoned
    if (!launchBattle(null, A, M, { goal: 'expedition', need: null, cap, reach: 1100 * GS })) continue;
    const rd = S.raids.find(r => r.def === M.id && r.att >= 0); if (!rd) continue;
    rd.expedition = true; rd.catchers = true;
    log(`Slave-catchers ride out of ${A.name} with the colony militia, ${rd.total} strong, to raid the maroon village of ${M.name}.`, true, A);
  }
}
// the forest fights for the maroons: shots from the trees thin the column as it closes on the village
let ambushT = 0;
function updAmbush(dt) {
  ambushT -= dt; if (ambushT > 0) return; const step = 1 - ambushT; ambushT = 1;
  for (const rd of S.raids) {
    if (!rd.expedition || rd.phase !== 'land') continue;
    const M = S.kingdoms[rd.def]; if (!M) continue;
    const cx = (M.fire.tx + .5) * T, cy = M.fire.ty * T;
    for (const r of rd.raiders) {
      if (r.routed || !(r.state === 'march' || r.state === 'seek' || r.state === 'muster' || r.state === 'ready')) continue;
      const d = Math.hypot(r.x - cx, r.y - cy) / T; if (d > 45 * GS || d < 6) continue;
      if (Math.random() < .012 * step) {
        r.routed = true; rd.routed++;
        if (Math.random() < .6) { r.state = 'dead'; const A = S.kingdoms[r.k]; if (A) A.graves++; } else { r.state = 'flee'; r.path = null; }
        for (let k = 0; k < 4; k++) spawnP('puff', r.x + R(-14, 14), r.y + R(-10, 4), R(-6, 6), R(-8, 0), R(.4, .8), [220, 220, 210]);
        if (!rd.ambushed) { rd.ambushed = true; log(`Maroon fighters ambush the column from the trees on the road to ${M.name}!`, true, M); }
      }
    }
  }
}
// what follows an expedition
function expeditionResult(rd, won, A, M) {
  if (!A) return;
  if (won) {
    M.grudgeOf = M.grudgeOf || {}; M.grudgeOf[A.civ] = (M.grudgeOf[A.civ] || 0) + 1;
    M.repulsed = (M.repulsed || 0) + 1;
    if (rd.catchers) { log(`The maroons of ${M.name} drive off the slave-catchers of ${A.name}, and the militia with them.`, true, M); return; }
    log(`The maroons of ${M.name} have routed the ${CV(A).adj} militia in the forest! ${M.repulsed > 1 ? `It is the ${M.repulsed === 2 ? 'second' : M.repulsed === 3 ? 'third' : M.repulsed + 'th'} expedition they have thrown back.` : 'The survivors stumble home empty-handed.'}`, true, M);
    for (const v of S.villagers) if (v.k === M.id && v.role === 'soldier' && v.guard === rd) event(v, `fought off the ${CV(A).adj} militia at ${M.name}`);
    return;
  }
  if (rd.catchers) {
    // a catchers' raid takes people, not the village: captives are dragged back in chains, a few huts burned
    const ppl = shuffle(S.villagers.filter(v => v.k === M.id && age(v) >= 8)), live = rd.raiders.filter(r => r.state !== 'dead' && !r.routed).length;
    const n = Math.min(ppl.length, 2 + Math.floor(live * .7) + RI(0, 2)), [gx, gy] = gatePos(A);
    for (const v of ppl.slice(0, n)) { interrupt(v); v.k = A.id; v.role = 'enslaved'; v.enslaved = true; v.hidden = false; v.home = null; v.shirt = [204, 194, 168]; v.x = gx + R(-10, 10); v.y = gy + R(-6, 6); v.state = 'idle'; v.path = []; event(v, `was seized by slave-catchers at ${M.name} and dragged back to ${A.name}`); }
    const b = S.buildings.filter(b => b.k === M.id && b.progress >= 1); for (const x of shuffle(b).slice(0, 2)) x.fire = Math.max(x.fire || 0, .6);
    M.food = Math.floor(M.food * .7);
    log(`The slave-catchers of ${A.name} fall on ${M.name} and drag ${n} people back into slavery.`, true, A);
    countPop(); assignHomes(); return;
  }
  harbourers(M)[A.civ] = 0;
  if (M.freedAt != null) {
    // a colony that rose is taken back: its people go back into chains
    annex(M, A, true); M.freedAt = null; M.formerCiv = null;
    let n = 0; for (const v of S.villagers) if (v.k === M.id && !(CIV[v.civ] && CIV[v.civ].european)) { v.role = 'enslaved'; v.enslaved = true; v.shirt = [204, 194, 168]; event(v, `was put back in chains when ${M.name} was retaken`); n++; }
    log(`${M.name} is retaken by the ${CV(A).adj}. The leaders of the rising are executed, and ${n} people are put back in chains.`, true, A);
    countPop(); assignHomes(); return;
  }
  const b = S.buildings.filter(b => b.k === M.id && b.progress >= 1);
  for (const x of shuffle(b).slice(0, Math.ceil(b.length * .6))) x.fire = Math.max(x.fire || 0, .6);
  M.food = Math.floor(M.food * .3); M.gold = 0;
  const left = S.villagers.filter(v => v.k === M.id).length;
  M.beaten = (M.beaten || 0) + 1;
  if (left <= 10 || (M.beaten >= 2 && left <= 24) || M.beaten >= 3) {
    // the end of the village: the survivors are taken, and the colony claims the clearing
    enslaveDefeated(A, M, left);
    for (const v of S.villagers.filter(v => v.k === M.id)) { const P = S.kingdoms.find(k => k.civ === 'maroon' && k !== M && k.comp === M.comp); if (P) { v.k = P.id; [v.x, v.y] = gatePos(P); v.home = null; } }
    log(`${M.name} falls. The ${CV(A).adj} militia burn it and march its people back into slavery, and ${A.name} takes the clearing for the crown. The name of ${M.name} lives on in the songs of those who escaped.`, true, A);
    annex(M, A, true); M.beaten = 0; M.harbor = {}; M.grudgeOf = {}; M.repulsed = 0;
  } else {
    enslaveDefeated(A, M, RI(3, Math.min(10, Math.floor(left / 3))));
    log(`The ${CV(A).adj} militia break into ${M.name} and set it alight. The survivors slip away into the forest, and will rebuild.`, true, M);
  }
}
// who is fighting: rebels rising with machetes and hoes, maroon fighters, or the trained and armed men of the colonies
const sideCiv = x => x.rebel ? 'rebel' : x.k >= 0 && S.kingdoms[x.k] ? S.kingdoms[x.k].civ : 'pirate';
const colonial = c => CIV[c] && CIV[c].european && !VOLUNTEERS.has(c);
const trained = x => x.role === 'soldier' || !!x.v;
// how hard a blow lands. A colonial soldier with musket and sword is worth about five rebels armed with field tools (a settler about one),
// and about three maroon fighters in the open; in their own forest the maroons close much of that gap, and
// buccaneers fight hardest on their own beach.
const REB = { hit: .4, take: 1.8, hitCiv: .95, takeCiv: .9 };
function expMul(u, foe) {
  const cu = sideCiv(u), cf = sideCiv(foe); let m = 1;
  if (cu === 'rebel' && colonial(cf)) m *= trained(foe) ? REB.hit : REB.hitCiv;
  if (cf === 'rebel' && colonial(cu)) m *= trained(u) ? REB.take : REB.takeCiv;
  if (cu === 'maroon' && colonial(cf)) m *= .55 * (foe.rd && foe.rd.expedition ? (foe.rd.catchers ? 1.15 : 1.6) : 1);   // catchers know these woods
  if (colonial(cu) && cf === 'maroon') m *= 1.7 * (u.rd && u.rd.expedition ? (u.rd.catchers ? .95 : .7) : 1);
  if (foe.rd && foe.rd.hunt) m *= 1.3;
  return m;
}

// ---------- hidden places ----------
// a maroon village or a pirate haven is a secret until someone finds it: slave-catchers comb the forest for the trail
// the runaways leave, and navy captains question every sailor for word of the nest. Only then can it be attacked.
function discoverHideout(P) {
  const pressure = P.civ === 'maroon' ? Object.values(harbourers(P)).reduce((a, b) => a + b, 0) : Object.values(P.infamy || {}).reduce((a, b) => a + b, 0);
  if (Math.random() < Math.min(.25, .01 + pressure * .015 + P.pop / 2000)) reveal(P, P.civ === 'maroon' ? 'slave-catchers found the trail the runaways left' : 'a navy captain learned of it in a dockside tavern');
}
function reveal(P, how, by) {
  if (!P.secret) return; P.secret = false;
  log(`${P.name} is found: ${how}. ${P.civ === 'maroon' ? 'The free village can hide no longer.' : 'The pirate republic is no longer a secret.'}`, true, by || P);
}
// ---------- maroon societies ----------
// a strong maroon village nearby is a beacon: the enslaved hear of it, and more of them run
function maroonPull(K) {
  let pull = 0;
  for (const M of S.kingdoms) if (M.civ === 'maroon' && M.comp === K.comp) { const d = Math.hypot(M.fire.tx - K.fire.tx, M.fire.ty - K.fire.ty); if (d < 140 * GS) pull = Math.max(pull, Math.min(2.5, M.pop / 18) * (1 - d / 170 / GS)); }
  return 1 + pull;
}
// fighters are volunteers, not paid troops: free villages and pirate havens keep a share of their people under arms
function keepFighters(K, share) {
  const want = Math.floor(K.pop * share), have = S.villagers.filter(v => v.k === K.id && v.role === 'soldier').length + awayVillagers().filter(v => v.k === K.id).length;
  if (have >= want || underAttack(K)) return;
  const p = S.villagers.find(v => v.k === K.id && v.role === 'peasant' && !v.hidden && v.state === 'idle' && age(v) >= 16 && age(v) < 50); if (p) makeSoldier(p, true);
}
const VOLUNTEERS = new Set(['maroon', 'pirate']);
// once a village is big enough, its fighters come down from the hills to raid the plantations and free those held there
function maroonsDaily() {
  for (const M of S.kingdoms) {
    if (M.civ === 'maroon') keepFighters(M, .25);
    // a pirate haven keeps no guard: every hand is a fighter (sim.js pirateHand), so no one is set apart as a soldier
    else if (M.civ === 'pirate') for (const v of S.villagers) if (v.k === M.id && v.role === 'soldier') v.role = 'peasant';
  }
  if (dayNum() < 4) return;
  for (const M of S.kingdoms.filter(K => K.civ === 'maroon' && K.pop >= 16)) {
    if (S.raids.some(r => r.att === M.id || r.def === M.id) || isWinterAt(M.fire.ty) || Math.random() > .28) continue;
    if (S.villagers.filter(v => v.k === M.id && v.role === 'soldier').length < 3) continue;
    const prey = S.kingdoms.filter(K => CV(K).european && !VOLUNTEERS.has(K.civ) && K.comp === M.comp && Math.hypot(K.fire.tx - M.fire.tx, K.fire.ty - M.fire.ty) <= MARCH && !underAttack(K))
      .map(K => [K, S.villagers.filter(v => v.k === K.id && v.role === 'enslaved').length]).filter(a => a[1] >= 2).sort((a, b) => b[1] - a[1])[0];
    if (!prey) continue;
    const K = prey[0];
    if (!launchBattle(null, M, K, { goal: 'riches', need: null, cap: Math.min(14, 4 + Math.floor(M.pop / 8)) })) continue;
    const rd = S.raids.find(r => r.att === M.id && r.def === K.id); if (!rd) continue; rd.maroonRaid = true;
    log(`${plural(rd.total, 'maroon fighter')} slip out of ${M.name} by night to raid the plantations of ${K.name}.`, true, M);
  }
}
function maroonRaidResult(rd, won, M, K) {
  if (M.secret && Math.random() < (won ? .7 : .35)) reveal(M, `trackers followed the raiders' trail home from ${K.name}`, K);
  if (won) { log(`${K.name} beats off the maroon raiders from ${M.name}.`, false, K); return; }
  const take = shuffle(S.villagers.filter(v => v.k === K.id && v.role === 'enslaved' && !v.hidden)).slice(0, RI(3, 9));
  for (const v of take) { interrupt(v); v.k = M.id; v.role = 'peasant'; v.enslaved = false; v.home = null; v.shirt = pick(CIV.maroon.tunic); [v.x, v.y] = gatePos(M); v.state = 'idle'; event(v, `was freed by maroon raiders from ${M.name}`); }
  const lf = Math.floor(K.food * .25), lg = Math.floor(K.gold * .15); K.food -= lf; M.food += lf; K.gold -= lg; M.gold += lg;
  const b = shuffle(S.buildings.filter(b => b.k === K.id && b.progress >= 1 && b.type !== 'keep')).slice(0, 2); for (const x of b) x.fire = Math.max(x.fire || 0, .5);
  M.grudgeOf = M.grudgeOf || {}; harbourers(M)[K.civ] = (harbourers(M)[K.civ] || 0) + 3;
  log(`Maroon raiders from ${M.name} fall on the plantations of ${K.name}, set the cane alight and lead ${take.length} enslaved ${take.length === 1 ? 'person' : 'people'} away to freedom.`, true, M);
  countPop(); assignHomes();
  // the chance of a lifetime: the garrison is broken and the enslaved who remain outnumber the free
  const eu = S.villagers.filter(v => v.k === K.id && isEuro(v)), guns = eu.filter(v => v.role === 'soldier' && !v.wounded).length, ens = S.villagers.filter(v => v.k === K.id && v.role === 'enslaved').length;
  if (guns <= 1 && ens + rd.total * 2 >= eu.length * 1.2) liberate(K, `maroon fighters from ${M.name} and the enslaved of ${K.name} rose together and put the colony to the sword`);
}

// ---------- pirate havens ----------
// buccaneers, deserters and runaway sailors set up a little republic on some quiet island: they elect their captain,
// share the plunder by the articles, and send their ships out against the colonies and the shipping lanes

const islandSize = c => compSize[c] || 1e9;
const havens = () => S.kingdoms.filter(K => K.civ === 'pirate');
function piratesDaily() {
  if (dayNum() < 6) return;
  const H = havens();
  if (H.length < 3 && Math.random() < .07 + Math.min(.15, (S.flags.exPriv || 0) * .03)) foundHaven();   // privateers paid off after a war swell the pirate havens
  for (const P of H) {
    P.nextFound = 1e9;
    // the haven's ships go out on the account
    if (!S.raids.some(r => r.haven === P.id) && Math.random() < .25 && P.pop >= 6) havenRaid(P);
    // and a ship to hunt the sea lanes
    if (!S.ships.some(s => s.cruise && s.k === P.id) && Math.random() < .3 && P.pop >= 8) pirateCruise(P);
  }
  huntsDaily();
}
function foundHaven() {
  // pirates prey on colonies and their shipping: no havens until there are colonies across the ocean to rob
  const cols = S.kingdoms.filter(K => CV(K).european && !VOLUNTEERS.has(K.civ) && regionOf(K) === 'americas'); if (cols.length < 2) return;
  // a coast in the Caribbean or along the Atlantic shore of the Americas, far from any town; islands best of all
  // the haven must open onto the Atlantic, the sea the colonies' ships sail
  const L = S.kingdoms.find(K => K.name === 'Lisboa') || S.kingdoms.find(K => isEuroHome(K) && landingFor(K).length);
  const atl = L && landingFor(L).length ? wComp[idx(landingFor(L)[0][0] + landingFor(L)[0][2], landingFor(L)[0][1] + landingFor(L)[0][3])] : -1;
  const onAtl = (tx, ty) => { for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (inB(tx + x, ty + y) && !isLand(tx + x, ty + y) && wComp[idx(tx + x, ty + y)] === atl) return true; return false; };
  let best = null, bs = -1e9;
  for (let ty = 8; ty < S.H - 4; ty += 3) for (let tx = 4; tx < S.W - 5; tx += 3) {
    const i = idx(tx, ty); if (landComp[i] < 0 || coastDist[i] > 2 || desert[i] || (owner && owner[i] !== -1) || !seatOK(tx, ty)) continue;
    if (regionAt(tx, ty) !== 'americas' && !(regionAt(tx, ty) === 'africa' && tLat(ty) < 20)) continue;
    let md = 1e9; for (const O of S.kingdoms) md = Math.min(md, Math.hypot(tx - O.fire.tx, ty - O.fire.ty)); if (md < 45 * GS) continue;
    if (atl >= 0 && !onAtl(tx, ty)) continue;
    let cd = 1e9; for (const C of cols) cd = Math.min(cd, Math.hypot(tx - C.fire.tx, ty - C.fire.ty)); if (cd > 200 * GS) continue;
    const la = tLat(ty), lo = tLon(tx), carib = la > 9 && la < 28 && lo < -59 && lo > -90;
    const sc = Math.min(md, 110 * GS) + (carib ? 60 : 0) + (islandSize(landComp[i]) < 4000 * GS * GS ? 40 : 0) + Math.random() * 20;
    if (sc > bs) { bs = sc; best = { tx, ty }; }
  }
  if (!best) return;
  const P = makeKingdom('pirate', best.tx, best.ty, { techs: ['agri', 'ships', 'nav', 'steel', 'gun'].filter(t => TECH[t]) });
  P.wood = 60; P.stone = 20; P.food = 80; P.gold = 30; P.nextFound = 1e9; P.secret = true;
  const n = RI(10, 15), from = shuffle(S.kingdoms.filter(K => CV(K).european && !VOLUNTEERS.has(K.civ) && regionOf(K) === 'americas'));
  for (let i = 0; i < n; i++) {
    const v = makeVillager(P, (best.tx + R(-2, 3)) * T, (best.ty + R(1, 3)) * T, { age: R(17, 40), civ: from.length && Math.random() < .5 ? pick(from).civ : 'pirate' });
    v.shirt = pick(CIV.pirate.tunic); event(v, `turned pirate and helped found ${P.name}`); S.villagers.push(v);
  }
  const put = (type, a, b, extra) => { const d = BT[type], s = findSite(P, d.w, d.h, type, a, b); return s ? addBuilding(P, type, s.tx, s.ty, 1, extra) : null; };
  for (let i = 0; i < 3; i++) put('house', 3, 10);
  const ds = findDockSite(P, 18); if (ds) addBuilding(P, 'dock', ds.tx, ds.ty, 1, { dir: ds.dir });
  countPop(); assignHomes(); territorySoon();
  const near = cols.slice().sort((a, b) => Math.hypot(a.fire.tx - P.fire.tx, a.fire.ty - P.fire.ty) - Math.hypot(b.fire.tx - P.fire.tx, b.fire.ty - P.fire.ty))[0];
  log(`Buccaneers, deserters and runaway sailors have founded a pirate republic at ${P.name}${near ? `, a few days' sail from ${near.name}` : ''}. They elect their captain and share the plunder by the articles.`, true, P);
}
// send a haven's crew against a town within reach; the plunder comes home to the haven
function havenRaid(P) {
  const prey = S.kingdoms.filter(K => !VOLUNTEERS.has(K.civ) && K.pop >= 8 && !underAttack(K) && Math.hypot(K.fire.tx - P.fire.tx, K.fire.ty - P.fire.ty) < 260 * GS && coastDist[idx(K.fire.tx, K.fire.ty)] <= 12)
    .sort((a, b) => Math.hypot(a.fire.tx - P.fire.tx, a.fire.ty - P.fire.ty) * (1 + Math.random()) - Math.hypot(b.fire.tx - P.fire.tx, b.fire.ty - P.fire.ty) * (1 + Math.random()));
  for (const D of prey.slice(0, 4)) {
    if (S.raids.some(r => r.kind === 'pirate' && r.def === D.id)) continue;
    if (!startPirates(D, P)) continue;
    const rd = S.raids[S.raids.length - 1];
    // every raid risks a prisoner talking, or a ship being followed home
    if (P.secret && Math.random() < .3) reveal(P, `a captured buccaneer from the raid on ${D.name} talked`, D);
    rd.captain = `Captain ${(S.crowns && S.crowns.pirate && S.crowns.pirate.ruler.name) || pick(CIV.pirate.first)} of ${P.name}`; rd.raiders[0].name = rd.captain;
    P.infamy = P.infamy || {}; P.infamy[D.civ] = (P.infamy[D.civ] || 0) + 1;
    return true;
  }
  return false;
}
// ---------- on the account at sea ----------
// a ship out of the harbour (not one at her moorings or loading in port)
const atSea = o => o.sinking === undefined && !o.fadeOut && !o.remove && o.task !== 'moored' && o.task !== 'in port' && o.task !== 'gather';
// besides raiding towns, a haven sends a ship to lie in wait on the sea lanes for whatever sails by; she hunts for some
// days and comes home with her prizes, or with nothing
function pirateCruise(P) {
  const dock = built(P, 'dock').find(d => dockBerths(d).length); if (!dock) return false;
  const b = dockBerths(dock)[0], wc = wComp[idx(b[2], b[3])];
  const hands = shuffle(S.villagers.filter(v => v.k === P.id && pirateHand(v) && !v.hidden && v.state !== 'defend'));
  const n = Math.min(12, hands.length - 2); if (n < 5) return false;
  // the hunting ground: out along the sea lane to some foreign harbour on the same sea
  const ports = S.buildings.filter(d => d.type === 'dock' && d.progress >= 1 && kOf(d) && kOf(d).civ !== 'pirate' && dockBerths(d).length && wComp[idx(dockBerths(d)[0][2], dockBerths(d)[0][3])] === wc).sort((p, q) => Math.hypot(p.tx - b[2], p.ty - b[3]) - Math.hypot(q.tx - b[2], q.ty - b[3]));
  for (const d of shuffle(ports.slice(0, 5)).slice(0, 4)) {
    const tb = dockBerths(d)[0], route = seaRoute(b[2], b[3], tb[2], tb[3]); if (!route || route.length < 4) continue;
    // out along the lane, but not across the ocean: where the far port is over the sea, she waits on its first reaches
    const far = Math.hypot(d.tx - b[2], d.ty - b[3]) > 300 * GS, part = route.slice(0, Math.max(3, Math.ceil(route.length * (far ? R(.15, .25) : R(.4, .7))))), g = part[part.length - 1];
    const crew = hands.slice(0, n);
    for (const v of crew) { interrupt(v); v.hidden = false; v.guard = null; const i = S.villagers.indexOf(v); if (i >= 0) S.villagers.splice(i, 1); event(v, 'went on the account, hunting ships at sea'); }
    const s = makeShip([[b[0], b[1]]], 'pirate', P, { a: 1, home: dock, berth: b, cruise: { until: S.t + R(2.5, 5), ground: [g[0], g[1]], got: 0, loot: 0 } });
    s.cargo = crew; shipTrip(s, part, 'cruise', () => cruiseNext(s));
    log(`The pirate ship ${s.name} slips out of ${P.name} to lie in wait on the sea lanes toward ${kOf(d).name}.`, false, P);
    countPop(); return true;
  }
  return false;
}
// the next leg of the cruise: beat about the hunting ground, or, her time up or her hold full, home
function cruiseNext(s) {
  const c = s.cruise; if (!c || s.sinking !== undefined) return;
  if (S.t > c.until || c.got >= 3 || s.hp <= 4) { s.task = 'home'; goHome(s); return; }
  s.task = 'cruise'; s.done = false;
  const w = waterTileNear(s.x, s.y); if (!w) { goHome(s); return; }
  const gx = Math.floor(c.ground[0] / T), gy = Math.floor(c.ground[1] / T);
  for (let k = 0; k < 12; k++) {
    const tx = gx + RI(-28, 28), ty = gy + RI(-28, 28); if (!inB(tx, ty) || !isSail(tx, ty) || wComp[idx(tx, ty)] !== wComp[idx(w[0], w[1])]) continue;
    const r = seaRoute(w[0], w[1], tx, ty); if (r && r.length >= 2) { shipTrip(s, r, 'cruise', () => cruiseNext(s)); return; }
  }
  setTimeoutSim(s, 4, () => cruiseNext(s));
}
// a man-of-war in sight: the pirate, faster and lighter, runs for home rather than fight her (firing as she goes)
function pirateRun(s, K) {
  const ws = S.ships.find(o => o.type === 'warship' && o.sinking === undefined && !o.remove && Math.hypot(o.x - s.x, o.y - s.y) < 220); if (!ws) return false;
  s.hunt = null; s.task = 'home'; goHome(s);
  log(`The pirate ship ${s.name} sights the ${ws.k >= 0 && S.kingdoms[ws.k] ? CV(S.kingdoms[ws.k]).adj + ' ' : ''}man-of-war ${ws.name}, and runs for ${K.name}.`, false, K);
  return true;
}
// home from a cruise: the crew come ashore with their shares
function cruiseHome(s) {
  const c = s.cruise, P = S.kingdoms[s.k]; s.cruise = null; s.remove = true;
  if (!P || P.abandoned) { s.cargo = null; return; }
  const q = s.home ? [(s.home.tx + s.home.w / 2) * T, (s.home.ty + s.home.h) * T] : null;
  for (const v of s.cargo || []) { v.k = P.id; restoreSoldier(v, v.wounded, v.hp, q && [q[0] + R(-6, 6), q[1] + R(0, 4)]); }
  s.cargo = null; countPop();
  log(c.got ? `The pirate ship ${s.name} comes home to ${P.name} with ${plural(c.got, 'prize')} taken at sea, worth ${Math.round(c.loot)} gold.` : `The pirate ship ${s.name} comes home to ${P.name} empty-handed from her cruise.`, false, P);
}
// a merchantman, slaver or fishing boat beaten nearly to sinking is boarded: the pirates strip her and burn her
// (the treasure galleons, sunk or taken, go by their own rule: fleets.js treasureLost)
const plunderable = t => !t.treasure && (t.type === 'merchant' || t.type === 'slaver' || t.type === 'fisher');
function plunderShip(t, by) {
  const P = S.kingdoms[by.k], V = t.k >= 0 ? S.kingdoms[t.k] : null, h = t.hold;
  let worth = t.type === 'slaver' ? 24 : t.type === 'merchant' ? 14 : 3;
  if (h && h.amt) worth += h.amt * (STAPLES[h.g] && V ? priceOf(V, h.g) : 1) * .5;
  if (P) { P.gold += worth; if (h && h.g === 'food') P.food += h.amt; }
  if (by.cruise) { by.cruise.got++; by.cruise.loot += worth; }
  if (V) { V.graves = (V.graves || 0) + (t.type === 'fisher' ? 1 : 3); }
  log(`Pirates out of ${P ? P.name : 'the islands'} board the ${V ? CV(V).adj + ' ' : ''}${shipLabel(t)} ${t.name}, strip her of ${Math.round(worth)} gold in goods, and set her ablaze.`, true, V);
  t.hold = null; t.prized = true; sinkShip(t, by);
}
// a merchantman, a troopship or a slaver carries a few guns of her own and answers a pirate's fire; merchantmen and
// fishing boats crowd on sail for home when a pirate comes up on them
function preyDefend(s, K, dt) {
  if (!atSea(s) || s.type === 'pirate') return;
  s.pscan = (s.pscan || R(0, .8)) - dt; if (s.pscan > 0) return; s.pscan = .8;
  let o = null, bd = 120; for (const p of S.ships) if (p.type === 'pirate' && p.sinking === undefined && !p.remove) { const d = Math.hypot(p.x - s.x, p.y - s.y); if (d < bd) { bd = d; o = p; } }
  if (!o) return;
  if (s.type !== 'fisher' && bd < 100 && bd > 18 && (s.cd || 0) <= 0) {
    s.cd = R(4.5, 6.5); shots.push({ x: s.x + R(-4, 4), y: s.y - 3, tgt: o, kind: 'ball', from: s, sp: 95 });
    for (let k = 0; k < 5; k++) spawnP('puff', s.x + R(-5, 5), s.y - 2, R(-12, 12), R(-10, 3), R(.7, 1.4), [232, 232, 228]); Music.boom();
  }
  if ((s.type === 'merchant' || s.type === 'fisher') && !s.fled && !s.relief && s.berth && s.home && K && s.task !== 'home' && s.task !== 'convoy') {
    s.fled = true; s.timerF = null; const h = s.hold;
    if (flavorCooldown <= 0 || s.type === 'merchant') { flavorCooldown = R(20, 40); log(`The ${CV(K).adj} ${shipLabel(s)} ${s.name} sights a black flag and crowds on sail for ${K.name}.`, false, K); }
    goHome(s, () => { s.fled = false; if (h && h.amt && typeof K[h.g] === 'number') { K[h.g] += h.amt; s.hold = null; } });
  }
}
function havenLoot(rd, lf, lg) { const P = S.kingdoms[rd.haven]; if (P && P.civ === 'pirate') { P.food += lf; P.gold += lg; rd.lootHome = lf + lg > 0; } }
// the colonies and empires hunt the havens down: a squadron and marines sent against the nest
function huntsDaily() {
  for (const P of havens()) {
    if (P.secret) { discoverHideout(P); continue; }
    if (S.raids.some(r => r.def === P.id)) continue;
    const inf = P.infamy || {};
    const hunters = S.kingdoms.filter(K => CV(K).european && !VOLUNTEERS.has(K.civ) && !underAttack(K) && has(K, 'nav') && built(K, 'dock').length && Math.hypot(K.fire.tx - P.fire.tx, K.fire.ty - P.fire.ty) < 1100 * GS && sameSea(K, P))
      .map(K => [K, ((inf[K.civ] || 0) * 2 + 1) / (1 + Math.hypot(K.fire.tx - P.fire.tx, K.fire.ty - P.fire.ty) / 400)]).sort((a, b) => b[1] - a[1]);
    if (!hunters.length) continue;
    const [A, sc] = hunters[0];
    if (Math.random() > Math.min(.3, .02 + sc * .03)) continue;
    if (!launchBattle(null, A, P, { goal: 'hunt', need: null, cap: 30, reach: 1100 * GS })) continue;
    const rd = S.raids.find(r => r.def === P.id && r.att === A.id); if (!rd) continue;
    rd.hunt = true;
    log(`${capFirst(CIV[A.civ].crown)} has had enough of the pirates: a squadron sails from ${A.name} to root out the nest at ${P.name}.`, true, P);
  }
}
function huntResult(rd, won, A, P) {
  if (!A) return;
  if (won) { P.infamy = P.infamy || {}; P.infamy[A.civ] = (P.infamy[A.civ] || 0) + 2; log(`The buccaneers of ${P.name} beat off the ${CV(A).adj} squadron! Its reputation grows in every tavern on the coast.`, true, P); return; }
  const capt = S.crowns && S.crowns.pirate ? S.crowns.pirate.ruler.name : 'the captain';
  for (const v of S.villagers.filter(v => v.k === P.id && v.role === 'soldier')) { v.role = 'peasant'; }
  log(`The ${CV(A).adj} take ${P.name}! Captain ${capt} and the worst of the crew hang at the harbour mouth, and the pirate republic is no more.`, true, A);
  annex(P, A);
}

// in a rising or a maroon raid there is no hiding behind shutters: every European in the colony is a target, and
// every one of them has to fight for their life with whatever is to hand
// ---------- the fighting of a rising ----------
// masters who have shut themselves in the keep: grown Europeans hidden indoors
const hiddenMasters = rd => S.villagers.some(v => v.k === rd.def && isEuro(v) && v.hidden && age(v) >= 12);
// a rebel goes for the nearest armed master; with none left in the streets, the rebels storm the keep where the
// rest have barricaded themselves, and drag them out once the doors give
function rebelHunt(r, rd, dt) {
  r.target = null; r.state = 'seek';
  const f = nearestOf(rd.defs, r, 1e9);
  if (f) { toSlot(r, f.x, f.y, dt, r.speed * 1.1); r.anim += dt; return true; }
  if (rd.keepBroken || !hiddenMasters(rd)) return false;
  const D = S.kingdoms[rd.def], k = keepRect(D), kx = (k.tx + 1.5) * T, ky = (k.ty + 4) * T;
  const ring = rd.raiders.indexOf(r), a = ring * 2.39, rr = 14 + (ring % 4) * 5;
  toSlot(r, kx + Math.cos(a) * rr, ky + Math.abs(Math.sin(a)) * rr * .6, dt, r.speed * 1.1); r.anim += dt;
  if (Math.hypot(r.x - kx, r.y - ky) < 40) {
    if (rd.keepHp === undefined) { rd.keepHp = 40; log(`The rebels of ${D.name} batter at the doors of the keep, where the last of the ${CV(D).adj} have barred themselves in.`, true, D); }
    rd.keepHp -= dt * .12; faceTo(r, kx);
    if (Math.random() < dt * .3) spawnP('puff', kx + R(-10, 10), ky + R(-14, 0), R(-6, 6), R(-10, 0), R(.5, 1), [190, 180, 160]);
    if (rd.keepHp <= 0) {
      rd.keepBroken = true;
      const out = S.villagers.filter(v => v.k === rd.def && isEuro(v) && v.hidden && age(v) >= 12);
      for (const v of out) { interrupt(v); v.hidden = false; v.x = kx + R(-8, 8); v.y = ky + R(-4, 4); v.state = 'defend'; v.guard = rd; v.slot = undefined; v.rep = 0; v.hp = Math.max(v.hp, 3); }
      log(`The doors of the keep give way! The rebels drag ${out.length} of the ${CV(D).adj} out into the square.`, true, D);
    }
  }
  return true;
}
// a beaten rebel runs for the forest, and is not drawn once among the trees
function rebelFlee(r, rd, dt) {
  if (!r.hideAt) {
    const D = rd && S.kingdoms[rd.def]; let best = null;
    if (D) for (let n = 0; n < 30 && !best; n++) { const a = R(0, Math.PI * 2), d = R(16, 26), tx = Math.round(D.fire.tx + Math.cos(a) * d), ty = Math.round(D.fire.ty + Math.sin(a) * d); if (isLand(tx, ty) && landComp[idx(tx, ty)] === D.comp && occ[idx(tx, ty)] === 1) best = [tx, ty]; }
    r.hideAt = best || [Math.floor(r.x / T) + RI(-12, 12), Math.floor(r.y / T) + RI(8, 14)];
  }
  const x = (r.hideAt[0] + .5) * T, y = (r.hideAt[1] + .5) * T; r.anim += dt;
  if (toSlot(r, x, y, dt, r.speed * 1.25) || Math.hypot(r.x - x, r.y - y) < 6 || (r.fleeT = (r.fleeT || 0) + dt) > 30) { r.state = 'board'; r.hid = true; }
}
function armSettlers(K, rd) {
  for (const v of S.villagers) if (v.k === K.id && isEuro(v) && age(v) >= 12 && v.state !== 'defend') { interrupt(v); v.hidden = false; v.state = 'defend'; v.guard = rd; v.slot = undefined; v.rep = 0; }
}
// ---------- slave revolts ----------
// The enslaved rise when the odds and the hour allow: when they far outnumber the free, when the garrison is thin or
// away at war, when hunger, plague or a weak crown loosens the grip, and when a free maroon village in the hills
// shows that freedom can be held. Rising, they fight to kill every European in the colony. If they win, the town
// becomes their own free society, and the crown that lost it will send its soldiers to take it back.
// Great risings were rare, and came where the plantations had grown large: the first, on Diego Colón's sugar estate on
// Hispaniola, in 1521, a generation after the first enslaved Africans landed; the great ones (Jamaica 1760, Saint-
// Domingue 1791) where the enslaved outnumbered the free ten to one. A young colony with a few dozen in bondage
// and its settlers all armed seldom saw one. Odds are per game day (a month): a colony in ordinary times rises
// about once in a lifetime, one in famine with its garrison gone to war within a few years.
const isEuro = v => CIV[v.civ] && CIV[v.civ].european && !v.enslaved;
function revoltPressure(K) {
  const vs = S.villagers.filter(v => v.k === K.id), E = vs.filter(v => v.role === 'enslaved').length;
  if (E < 12) return 0;
  const free = vs.length - E, sol = vs.filter(v => v.role === 'soldier' && !v.wounded).length, ratio = Math.min(8, E / Math.max(1, free));
  const C = S.crowns && S.crowns[K.civ], hungry = vs.filter(v => v.role === 'enslaved' && hungerOf(v) > .6).length / E;
  let p = .0005 * ratio;
  if (ratio < 1) p *= .3;
  if (K.famine || hungry > .4) p += .004;
  if (K.epi) p += .002;
  if (C && C.stab < -20) p += .002;
  if (sol < E / 6) p += .002;                       // a thin garrison, or one marched off to war
  else if (sol * 7 >= E) p *= .35;                  // a strong one: the enslaved know a rising now would be slaughter
  if (crownAtWar(K.civ)) p += .001;
  p += (maroonPull(K) - 1) * .002;                  // word of a free village in the hills
  if (S.kingdoms.some(O => O.freedAt != null && O.civ === 'maroon' && O.comp === K.comp)) p += .001;   // word of a colony nearby that rose and won
  // the plantation takes years to grow into a place that can rise: newcomers in a strange land, kept apart by tongue
  const yrs = (dayNum() - (K.founded || 0)) / YEAR;
  p *= clamp((yrs - 2) / 10, 0, 1);
  return Math.min(.03, p);
}
function revoltsDaily() {
  if (dayNum() < 3) return;
  for (const K of S.kingdoms) {
    if (K.abandoned || VOLUNTEERS.has(K.civ) || !CV(K).european || S.raids.some(r => r.def === K.id)) continue;
    if (Math.random() < revoltPressure(K)) startRevolt(K);
  }
}
function startRevolt(K) {
  const rise = S.villagers.filter(v => v.k === K.id && v.role === 'enslaved' && age(v) >= 10);   // every soul in bondage who can carry a blade or a torch rises, young and old
  if (rise.length < 5) return false;
  const leader = pick(rise);
  const rd = { id: nextId++, war: 0, kind: 'revolt', revolt: true, att: -1, def: K.id, phase: 'land', sighted: false, ship: null, total: rise.length, left: 0, routed: 0, t: 0, spawnT: 0, land: [K.fire.tx + RI(-10, 10), K.fire.ty + RI(6, 12)], from: null, captain: fullName(leader), raiders: [], defs: [], live: [], marchers: [], slots: 0, engA: new Map(), engD: new Map(), engAn: new Map(), engDn: new Map(), arms: {} };
  rd.from = rd.land;
  for (const v of rise) {
    interrupt(v); const i = S.villagers.indexOf(v); if (i >= 0) S.villagers.splice(i, 1);
    rd.raiders.push({ v: null, slave: v, k: -1, rd, rebel: true, name: v === leader ? fullName(v) : null, x: v.x, y: v.y, hp: age(v) < 15 || age(v) > 55 ? 6 : 9, state: 'seek', path: null, target: null, face: 1, step: 0, rep: 0, fightT: 0, loot: 0, routed: false, fails: 0, anim: 0, speed: v.speed * 1.1, skin: v.skin, shirt: v.shirt, hat: 'bandana', beard: null, land: rd.land, t: 0, ranged: Math.random() < .08 ? 'musket' : null });
  }
  rd.masters = S.villagers.filter(v => v.k === K.id && isEuro(v)).length;
  raiders.push(...rd.raiders); S.raids.push(rd);
  alarmAll(K, rd);
  log(`REVOLT! The enslaved of ${K.name} have risen, ${rise.length} of them, led by ${fullName(leader)}. They mean to kill every ${CV(K).adj} soul in the colony.`, true, K);
  if (!cam.locked) { S.raid = rd; cam.follow = 'raid'; cam.manualUntil = 0; }
  return true;
}
function revoltResult(rd, won, K) {
  const back = [];
  for (const r of rd.raiders) { const v = r.slave; if (!v) continue; if (r.state === 'dead') { K.graves++; continue; } v.hidInWoods = !!r.hid; v.x = r.x; v.y = r.y; v.hidden = false; v.state = 'idle'; v.path = []; v.hp = Math.max(2, Math.min(v.maxhp, r.hp)); back.push(v); S.villagers.push(v); }
  for (const r of rd.raiders) r.state = 'dead';
  if (won) {
    // crushed: the leaders hang, and the rest go back into the fields; a few slip away into the forest
    let hanged = 0, fled = 0;
    for (const v of back) {
      // those who reached the forest keep running, to the maroons if there are any
      if (v.hidInWoods && Math.random() < .8) { v.hidInWoods = false; v.role = 'enslaved'; v.enslaved = true; if (escape(v, K)) { fled++; continue; } }
      v.hidInWoods = false;
      if (Math.random() < .25) { hanged++; removeVillager(v); continue; }
      v.role = 'enslaved'; v.enslaved = true; event(v, `rose in revolt at ${K.name}, and was taken`);
      if (Math.random() < .15 && escape(v, K)) fled++;
    }
    log(`The revolt in ${K.name} is crushed. ${hanged} of the rebels hang in the square${fled ? `, and ${fled} escape into the forest` : ''}.`, true, K);
    countPop(); assignHomes(); return;
  }
  for (const v of back) event(v, `rose in revolt and won freedom at ${K.name}`);
  liberate(K, `the enslaved rose under ${rd.captain} and won`, Math.max(0, rd.masters - S.villagers.filter(v => v.k === K.id && isEuro(v)).length));
}
// a colony overthrown becomes a free town of the people it held in bondage
function liberate(K, how, slain = 0) {
  const old = K.civ, adj = CV(K).adj;
  const towns = S.kingdoms.filter(O => O.civ === old && O !== K && !O.abandoned);
  let killed = 0, fled = 0;
  for (const v of S.villagers.filter(v => v.k === K.id && isEuro(v))) {
    const to = towns.length && Math.random() < .3 ? towns.sort((a, b) => Math.hypot(a.fire.tx - K.fire.tx, a.fire.ty - K.fire.ty) - Math.hypot(b.fire.tx - K.fire.tx, b.fire.ty - K.fire.ty))[0] : null;
    if (to) { interrupt(v); v.k = to.id; v.home = null; v.guard = null; [v.x, v.y] = gatePos(to); event(v, `fled the rising at ${K.name}`); fled++; }
    else { removeVillager(v); killed++; }
  }
  for (const v of S.villagers.filter(v => v.k === K.id)) { if (v.role === 'enslaved') { v.role = 'peasant'; v.enslaved = false; v.shirt = pick(CIV.maroon.tunic); event(v, `was freed when ${K.name} rose`); } if (v.role === 'soldier') v.role = 'peasant'; v.guard = null; }
  Object.assign(K, { civ: 'maroon', banner: CIV.maroon.banner, parent: -1, grudge: {}, formerCiv: old, freedAt: dayNum(), secret: false, research: null, rgo: null });
  harbourers(K)[old] = 12;
  for (const b of S.buildings) if (b.k === K.id && b.type === 'chapel' && Math.random() < .5) b.fire = .5;
  K.graves += killed;
  killed += slain;
  log(`${K.name} IS FREE! ${capFirst(how)}: ${killed} ${adj} settlers are dead${fled ? ` and ${fled} fled to ${towns.length ? 'their own people' : 'the coast'}` : ''}. The town now belongs to those it once held in chains.`, true, K);
  countPop(); assignHomes(); territorySoon();
}
