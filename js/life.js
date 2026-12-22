'use strict';
/* Bread and death: the farming year, hunger and famine, epidemics that pass from person to person,
   and the markets and merchants that move grain, timber and stone to wherever they fetch the most. */

// ---------- the farming year ----------
// Temperate fields are sown in spring and reaped once, at summer's end or in autumn. Tropical fields
// grow all year round and give two harvests. Each harvest is large, and it has to last until the next.
const isTrop = f => f.trop ?? (f.trop = Math.abs(tLat(f.ty)) < 23);
function sowable(f) { return isTrop(f) || SI.i === 0 || (SI.i === 1 && SI.f < .4); }
function cropRate(f) {
  if (isTrop(f)) return 1 / 5.2;                               // two crops a year
  return [1 / 4.6, 1 / 4.6, 1 / 7, 0][SI.i];                  // spring and summer growth; nothing in winter
}
function growCrop(f, dt) {
  if (f.state === 'growing') { f.g += dt / DAY_SEC * cropRate(f); if (f.g >= 1) { f.g = 1; f.state = 'ripe'; f.left = farmYield(f); } }
  // ripe grain left standing into winter rots in the field
  else if (f.state === 'ripe' && !isTrop(f) && SI.i === 3 && f.left > 0) { f.left -= dt / DAY_SEC * 6; if (f.left <= 0) { f.state = 'bare'; f.g = 0; f.left = 0; } }
}
function farmYield(f) {
  const K = S.kingdoms[f.k]; if (!K) return 20;
  const base = (isTrop(f) ? 12 : 20) * FIELD_YIELD, q = K.harvestQ ?? 1;
  return Math.round(base * q * (built(K, 'mill').length ? 1.2 : 1) * (has(K, 'agri') ? 1.3 : 1) * newCrops(K) * R(.85, 1.15));
}
// one farmer's load from a ripe field; the field stays ripe until it is all brought in
function reap(f) {
  if (f.left === undefined) f.left = farmYield(f);
  const K = S.kingdoms[f.k], load = Math.min(f.left, 9 + (K && built(K, 'mill').length ? 2 : 0));
  f.left -= load; if (f.left <= .5) { f.state = 'bare'; f.g = 0; f.left = 0; }
  return Math.max(1, Math.round(load));
}
// every spring each land draws its weather for the year; neighbours share much of their luck
function rollHarvests() {
  const reg = {}; for (const r of ['europe', 'africa', 'americas']) reg[r] = R(-.25, .2);
  for (const K of S.kingdoms) {
    if (K.abandoned) continue;
    const r = Math.random(); let q = 1 + reg[regionOf(K)] + R(-.15, .15) + climateShift(K), why = null;   // grain.js: the Little Ice Age
    if (r < .07) { q = R(.2, .4); why = pick(regionOf(K) === 'africa' ? ['Locusts strip the fields', 'The rains fail'] : ['Blight blackens the fields', 'Hail flattens the young crops', 'A wet spring rots the seed']); }
    else if (r < .16) { q = Math.min(q, R(.55, .75)); why = pick(['A dry spring stunts the crops', 'Late frosts nip the young wheat', 'Rust spreads through the fields']); }
    else if (r > .9) { q = Math.max(q, R(1.25, 1.4)); why = 'Perfect weather promises a bumper harvest'; }
    K.harvestQ = clamp(q, .2, 1.45);
    if (why && (q < .5 || Math.random() < .35)) log(`${why} around ${K.name}${q < .5 ? '. Famine threatens.' : '.'}`, q < .5, K);
    for (const f of S.farms) if (f.k === K.id && f.state === 'ripe' && f.left > 0) f.left = Math.round(f.left * clamp(q, .5, 1.2));
  }
  safely(harvestNews);
}
// a blight or a hailstorm can wipe out standing crops mid-season
function cropDisaster() {
  const K = pick(S.kingdoms.filter(K => S.farms.some(f => f.k === K.id && f.state === 'growing'))); if (!K) return;
  const fs = S.farms.filter(f => f.k === K.id && f.state === 'growing'), n = Math.ceil(fs.length * R(.3, .7));
  for (const f of shuffle(fs).slice(0, n)) { f.state = 'bare'; f.g = 0; }
  log(`${pick(['A hailstorm', 'Blight', 'A plague of locusts', 'Flooding'])} destroys ${n} of the fields of ${K.name}.`, true, K);
}

// ---------- hunger ----------
const hungerOf = v => v.hunger || 0;
function feedPeople() {
  const deaths = [];
  for (const K of S.kingdoms) {
    K.food *= .985; // stores spoil, rats get in
    const mine = S.villagers.filter(v => v.k === K.id), need = mine.length * .45;
    if (K.food >= need) { K.food -= need; K.famine = 0; for (const v of mine) if (v.hunger) v.hunger = Math.max(0, v.hunger - .6); continue; }
    // not enough to go round: grain is bought at ruinous prices while the gold lasts, then people go hungry
    const price = 2 + grainDear(K) * 1.5, short = need - K.food, buy = Math.min(short, Math.max(0, K.gold) / price); K.gold -= buy * price; K.food += buy;   // famine prices (grain.js)
    const share = need > 0 ? K.food / need : 1; K.food = 0; K.famine = (K.famine || 0) + 1; K.faminedAt = dayNum();
    let died = 0;
    for (const v of mine) {
      // the enslaved are fed last; soldiers first
      const gets = v.role === 'enslaved' ? share * .6 : v.role === 'soldier' ? Math.min(1, share * 1.3) : share;
      v.hunger = hungerOf(v) + (1 - gets);
      const a = age(v), frail = a < 6 || a > 60 ? 1.8 : 1;
      if (v.hunger > 1.6 && Math.random() < (v.hunger - 1.4) * .12 * frail) { deaths.push(v); died++; }
    }
    if (died) { K.graves += died; log(`Famine in ${K.name}: ${died === 1 ? `${fullName(deaths[deaths.length - 1])} starved to death` : `${died} people starved to death`} this day.`, true, K); }
    else if (K.famine === 1) log(`The granaries of ${K.name} are empty. People are going hungry.`, true, K);
  }
  for (const v of deaths) { event(v, 'starved in a famine'); removeVillager(v); }
  if (deaths.length) assignHomes();
}

// ---------- epidemics ----------
const DISEASES = {
  plague: { name: 'plague', mort: .38, spread: 1, days: [1.4, 2.6] },
  smallpox: { name: 'smallpox', mort: .22, spread: 1.25, days: [1.4, 2.4], virgin: .55 },
  measles: { name: 'measles', mort: .06, spread: 1.5, days: [.9, 1.6], virgin: .3 },
  typhus: { name: 'camp fever', mort: .2, spread: .85, days: [1.3, 2.4] },
  sweat: { name: 'the sweating sickness', mort: .3, spread: 1.2, days: [.25, .6] },
  fever: { name: 'yellow fever', mort: .28, spread: .75, days: [.8, 1.8] },
  // the great pandemics: they sweep a whole town in a day or two and kill within hours
  pest: { name: 'the Great Pestilence', mort: .55, spread: 2.2, days: [.3, .7], pandemic: true, sweep: .7, jump: .4 },
  cocoliztli: { name: 'the great smallpox', mort: .35, spread: 2.5, days: [.35, .8], virgin: .75, pandemic: true, sweep: 1.3, jump: .5 },
};
// ---------- pandemics: rare, fast and terrible
function startPandemic(K, d) {
  const D = DISEASES[d];
  S.pandemic = { d, start: dayNum(), until: dayNum() + RI(5, 8), dead: 0, towns: [K.id], pop0: S.villagers.length };
  outbreak(K, d, Math.max(6, Math.round(K.pop * .25)));
  log(`PANDEMIC! ${capFirst(D.name)} has appeared in ${K.name}. ${d === 'pest' ? 'The sick turn black and die within the day; whole streets fall silent.' : 'It runs through the villages faster than anyone can flee, and the healers fall with the sick.'}`, true, K);
}
// once a day the pandemic leaps along roads, rivers and sea lanes to the towns around each stricken one
function spreadPandemic() {
  const P = S.pandemic; if (!P) return;
  const D = DISEASES[P.d];
  if (dayNum() <= P.until) {
    const hit = S.kingdoms.filter(K => K.epi && K.epi.d === P.d);
    for (const K of S.kingdoms) {
      if (K.epi || P.d === 'cocoliztli' && !NEW_WORLD.has(K.civ) && K.civ !== 'maroon') continue;
      for (const O of hit) {
        const d = Math.hypot(O.fire.tx - K.fire.tx, O.fire.ty - K.fire.ty), port = built(O, 'dock').length && built(K, 'dock').length;
        const reach = O.comp === K.comp ? 90 : port ? 220 : 0; if (d > reach) continue;
        if (Math.random() < D.jump * (1 - d / (reach + 40))) { outbreak(K, P.d, RI(3, 6)); if (!P.towns.includes(K.id)) P.towns.push(K.id); log(`${capFirst(D.name)} has reached ${K.name}, carried from ${O.name}.`, true, K); break; }
      }
    }
  } else if (!S.villagers.some(v => v.sick && v.sick.d === P.d)) {
    const share = P.dead / Math.max(1, P.pop0);
    log(`${capFirst(D.name)} has passed. In ${P.until - P.start + 1} days it struck ${plural(P.towns.length, 'town')} and killed ${P.dead} people, ${share > .1 ? 'one in every ' + Math.round(1 / share) + ' souls in the world' : Math.round(share * 100) + '% of all people'}.`, true);
    S.pandemic = null; S.flags.boom = dayNum() + 24; // the survivors inherit land and food: a wave of marriages and births follows
  }
}
const NEW_WORLD = new Set(['aztec', 'maya', 'taino', 'iroquois', 'muskogee', 'tupi']);
// share of a person's ancestry from peoples who had never met the Old World's diseases
const virginShare = v => { let s = 0; for (const c in v.anc || { [v.civ]: 1 }) if (NEW_WORLD.has(c)) s += (v.anc || { [v.civ]: 1 })[c]; return s; };
function infect(v, d) {
  if (v.sick || (v.immune && v.immune.includes(d)) || v.role === undefined) return false;
  const D = DISEASES[d]; v.sick = { d, t: R(...D.days) * DAY_SEC };
  const K = kOf(v); if (!K) return true;
  if (!K.epi || K.epi.d !== d) { K.epi = { d, cases: 0, deaths: 0, start: dayNum() }; log(`${capFirst(D.name)} has broken out in ${K.name}!`, true, K); }
  K.epi.cases++; return true;
}
function outbreak(K, d, n) { const ppl = shuffle(S.villagers.filter(v => v.k === K.id && !v.sick)); let c = 0; for (const v of ppl) { if (c >= n) break; if (infect(v, d)) c++; } return c; }
// once a day or so, a new sickness appears somewhere: the Old World breeds its own; the New World only catches them
function newOutbreaks() {
  spreadPandemic();
  if (!S.pandemic && dayNum() > 4 && Math.random() < .012) {
    const natives = S.kingdoms.filter(K => NEW_WORLD.has(K.civ) && K.pop > 15 && S.kingdoms.some(O => CIV[O.civ].european && O.comp === K.comp && Math.hypot(O.fire.tx - K.fire.tx, O.fire.ty - K.fire.ty) < 120 * GS));
    if (natives.length && Math.random() < .45) startPandemic(pick(natives), 'cocoliztli');
    else { const old = S.kingdoms.filter(K => K.pop > 40 && !NEW_WORLD.has(K.civ) && built(K, 'dock').length); if (old.length) startPandemic(pick(old), 'pest'); }
  }
  if (Math.random() < .09) {
    const ks = S.kingdoms.filter(K => K.pop > 25 && !K.epi && !NEW_WORLD.has(K.civ)); const K = ks.length ? pick(ks) : null;
    if (K) { const reg = regionOf(K), r = Math.random(); const d = reg === 'africa' ? (r < .4 ? 'fever' : r < .7 ? 'smallpox' : 'measles') : reg === 'americas' ? (r < .5 ? 'fever' : r < .8 ? 'smallpox' : 'measles') : (r < .4 ? 'plague' : r < .6 ? 'typhus' : r < .7 && K.civ === 'british' ? 'sweat' : r < .88 ? 'smallpox' : 'measles'); outbreak(K, d, RI(2, 4)); }
  }
  // contact: native towns near Old World settlers, soldiers or sailors catch what they carry
  for (const K of S.kingdoms) {
    if (!NEW_WORLD.has(K.civ) || K.epi || Math.random() > .05) continue;
    const near = S.kingdoms.some(O => !NEW_WORLD.has(O.civ) && O.civ !== 'maroon' && O.comp === K.comp && Math.hypot(O.fire.tx - K.fire.tx, O.fire.ty - K.fire.ty) < 70 * GS)
      || S.ships.some(s => s.k >= 0 && !NEW_WORLD.has(S.kingdoms[s.k].civ) && Math.hypot(s.x / T - K.fire.tx, s.y / T - K.fire.ty) < 45 * GS);
    if (near) outbreak(K, Math.random() < .7 ? 'smallpox' : 'measles', RI(1, 3));
  }
  // armies in the field breed camp fever
  for (const rd of S.raids) if (rd.att >= 0 && Math.random() < .04) { const A = S.kingdoms[rd.att]; if (A && !A.epi) outbreak(A, 'typhus', 2); }
}
// sickness travels with people: merchants, soldiers and settlers carry it to the next town
function carryDisease(from, to, p = .1) { if (!from || !to || !from.epi || to.epi || from.epi.cases < 4 || Math.random() > p) return; outbreak(to, from.epi.d, RI(1, 2)); }
let epiT = 0;
function updDisease(dt) {
  epiT -= dt; if (epiT > 0) return; const step = .5 - epiT; epiT = .5;
  const sick = S.villagers.filter(v => v.sick); if (!sick.length && !S.kingdoms.some(K => K.epi)) return;
  // a coarse grid of who is out and about, for contact
  const cell = 16, grid = new Map(), key = (x, y) => (x / cell | 0) * 4096 + (y / cell | 0);
  if (sick.length) for (const v of S.villagers) if (!v.hidden) { const k = key(v.x, v.y); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(v); }
  const byHome = new Map(); if (sick.length) for (const v of S.villagers) if (v.home) { let a = byHome.get(v.home); if (!a) byHome.set(v.home, a = []); a.push(v); }
  const P = S.pandemic, PD = P && DISEASES[P.d];
  if (P) for (const v of S.villagers) {
    if (v.sick) continue; const K = S.kingdoms[v.k];
    if (K && K.epi && K.epi.d === P.d && Math.random() < PD.sweep * step / DAY_SEC * (has(K, 'med') ? .75 : 1)) infect(v, P.d);
  }
  const dead = [];
  for (const v of sick) {
    const D = DISEASES[v.sick.d], K = kOf(v);
    if (!v.hidden) {
      const cx = v.x / cell | 0, cy = v.y / cell | 0;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const o of grid.get((cx + dx) * 4096 + cy + dy) || []) if (o !== v && !o.sick && Math.abs(o.x - v.x) < 9 && Math.abs(o.y - v.y) < 9 && Math.random() < .0028 * D.spread * step / .5) infect(o, v.sick.d);
    }
    if (v.home) for (const o of byHome.get(v.home) || []) if (o !== v && !o.sick && Math.random() < .4 * D.spread * step / DAY_SEC) infect(o, v.sick.d);
    v.sick.t -= step;
    if (v.sick.t <= 0) {
      const a = age(v), vs = D.virgin ? virginShare(v) : 0;
      let p = lerp(D.mort, D.virgin || D.mort, vs) * (a < 5 || a > 60 ? 1.6 : 1) * (K && has(K, 'med') ? .7 : 1) * (hungerOf(v) > .8 ? 1.5 : 1) * (hasT(v, 'Hardy') ? .6 : 1);
      // the Great Pestilence burns itself out in a town: the more it has already killed there, the less likely it is to
      // kill the next one it strikes, for those left are the hardy and the lucky
      if (v.sick.d === 'pest' && K && K.epi) { const share = K.epi.deaths / Math.max(1, K.epi.deaths + K.pop); p *= Math.max(.06, Math.pow(1 - share, 4)); }
      if (Math.random() < p) dead.push(v);
      else { (v.immune || (v.immune = [])).push(v.sick.d); v.sick = null; }
    }
  }
  for (const v of dead) { const K = kOf(v); if (P && v.sick.d === P.d) P.dead++; if (K) { K.graves++; if (K.epi) K.epi.deaths++; } if (Math.random() < .12) log(`${fullName(v)} of ${K ? K.name : 'the town'} died of ${DISEASES[v.sick.d].name}.`, false, K); event(v, `died of ${DISEASES[v.sick.d].name}`); removeVillager(v); }
  if (dead.length) assignHomes();
  // an outbreak is over when no one in the town is still sick
  for (const K of S.kingdoms) if (K.epi && !S.villagers.some(v => v.k === K.id && v.sick)) {
    const e = K.epi; K.epi = null; if (e.deaths >= 3) K.plaguedAt = dayNum();
    if (DISEASES[e.d].pandemic) { if (e.deaths) log(`${capFirst(DISEASES[e.d].name)} has burnt itself out in ${K.name}: ${e.deaths} of ${e.cases} who fell sick are dead.`, true, K); }
    else if (e.cases > 2) log(`The ${DISEASES[e.d].name} in ${K.name} has run its course: ${e.cases} fell sick and ${e.deaths} died.`, e.deaths > 5, K);
  }
}
// the sick take to their beds; some keep working, and spread it
function sickRest(v) {
  if (!v.sick || Math.random() > .65 || !v.home || v.home.progress < 1) return false;
  const h = v.home; return goTo(v, atTile(h.tx, h.ty + 2), () => { v.state = 'shelter'; v.hidden = true; v.timer = R(20, 50); }, 'sick, going home to bed');
}

// ---------- markets ----------
// every town prices grain, timber and stone by how much it has against how much it needs
const STAPLES = { food: 1, wood: 1, stone: 1.4 };
function priceOf(K, g) {
  const need = g === 'food' ? 20 + K.pop * 2.7 : g === 'wood' ? 50 + K.pop * .6 : 30 + K.pop * .4;
  return clamp(STAPLES[g] * need / (Math.max(0, K[g]) + need * .25), STAPLES[g] * .25, STAPLES[g] * 6);
}
const surplusOf = (K, g) => Math.max(0, K[g] - (g === 'food' ? 20 + K.pop * 2.7 : g === 'wood' ? 60 + K.pop * .5 : 40 + K.pop * .3));
// an enemy man-of-war lying off the harbour keeps fishermen and merchants in port
function blockaded(K) { const bs = built(K, 'dock').map(d => dockBerths(d)[0]).filter(Boolean); return bs.length > 0 && S.ships.some(o => o.type === 'warship' && o.sinking === undefined && o.k >= 0 && atWar(o.k, K.id) && bs.some(b => Math.hypot(o.x - b[0], o.y - b[1]) < 220)); }
// a merchantman looks for the best cargo it can carry from home to a port that will pay more for it
function tradeRun(s, K) {
  const b0 = s.berth; if (!b0) return false;
  if (S.markets && Math.random() < .6 && wareRun(s, K)) return true;   // market goods first, staples otherwise
  const wc = wComp[idx(b0[2], b0[3])], cap = has(K, 'galleon') ? 45 : 30;
  let best = null, bv = 4;
  for (const d of S.buildings) {
    if (d.type !== 'dock' || d.k === K.id || d.progress < 1) continue; const O = kOf(d); if (!O || atWar(O.id, K.id) || outlaw(O, K)) continue;
    const b = visitBerth(d); if (!b || wComp[idx(b[2], b[3])] !== wc) continue;
    const dist = Math.hypot(b[0] - b0[0], b[1] - b0[1]);
    for (const g in STAPLES) { const amt = Math.min(cap, surplusOf(K, g)); if (amt < 8) continue; const v = (priceOf(O, g) - priceOf(K, g)) * amt - dist / 500; if (v > bv && O.gold + 10 > priceOf(O, g) * amt * .3) { bv = v; best = { d, b, O, g, amt }; } }
  }
  if (!best || blockaded(best.O)) return false;
  const route = seaRoute(b0[2], b0[3], best.b[2], best.b[3]); if (!route) return false;
  const { O, g, amt } = best; K[g] -= amt; s.hold = { g, amt };
  shipTrip(s, route, 'trade', () => {
    const pay = Math.min(O.gold, priceOf(O, g) * amt); O[g] += amt; O.gold -= pay; K.gold += pay * (has(K, 'bank') ? 1.2 : 1); s.hold = null; diffuse(K, O); diffuse(O, K);
    carryDisease(K, O, .08); carryDisease(O, K, .05);
    if (g === 'food' && O.famine) log(`The ${CV(K).adj} merchantman ${s.name} brings ${Math.round(amt)} sacks of grain to hungry ${O.name}.`, false, O);
    else if (flavorCooldown <= 0 && Math.random() < .4) { flavorCooldown = R(50, 100); log(`The merchantman ${s.name} sells ${Math.round(amt)} ${g === 'food' ? 'sacks of grain' : g === 'wood' ? 'loads of timber' : 'loads of stone'} in ${O.name} for ${Math.round(pay)} gold.`, false, K); }
    s.task = 'in port'; s.done = true;
    setTimeoutSim(s, R(8, 16), () => { const back = route.slice().reverse(); shipTrip(s, back, 'home', () => { s.task = 'moored'; s.wait = R(20, 50); }); });
  });
  return true;
}
// a merchant on foot carries home's surplus to the neighbouring market that pays best, and walks back with the coin
function caravanGood(K, O) { let best = null, bv = .3; for (const g in STAPLES) { if (surplusOf(K, g) < 8) continue; const m = priceOf(O, g) - priceOf(K, g); if (m > bv) { bv = m; best = g; } } return best; }

// ---------- runaways ----------
// people escaping slavery slip away toward the nearest free maroon village, or into the deep forest,
// where enough of them together build a village of their own
function hideoutFor(K) {
  if (K.hideout && Math.random() > .02) return K.hideout;
  let best = null, bs = -1e9;
  for (let k = 0; k < 400; k++) {
    const tx = K.fire.tx + RI(-50 * GS, 50 * GS), ty = K.fire.ty + RI(-50 * GS, 50 * GS); if (!inB(tx, ty)) continue; const i = idx(tx, ty);
    const d = Math.hypot(tx - K.fire.tx, ty - K.fire.ty); if (d < 18 || landComp[i] !== K.comp || tile[i] < 3 || tile[i] > 4 || river[i] || (owner && owner[i] !== -1 && owner[i] !== K.id)) continue;   // the colony's own backcountry will do
    let trees = 0; for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (inB(tx + x, ty + y) && occ[idx(tx + x, ty + y)] === 1) trees++;
    let md = 1e9; for (const O of S.kingdoms) if (O.civ !== 'maroon') md = Math.min(md, Math.hypot(tx - O.fire.tx, ty - O.fire.ty));
    const sc = trees * 1.5 + Math.min(md, 40) * .6 + (tile[i] === 4 ? 6 : 0) - d * .1; if (md > 14 && sc > bs) { bs = sc; best = [tx, ty]; }
  }
  return (K.hideout = best);
}
function escape(v, K) {
  let M = S.kingdoms.filter(M => M.civ === 'maroon' && M.comp === K.comp).map(M => [M, Math.hypot(M.fire.tx - K.fire.tx, M.fire.ty - K.fire.ty)]).filter(a => a[1] < 90 * GS && !(a[0].pop > 30 && Math.random() < .45)).sort((a, b) => a[1] - b[1])[0];   // a crowded village sends some to strike out anew
  const spot = M ? [M[0].fire.tx, M[0].fire.ty + 2] : hideoutFor(K); if (!spot) return false;
  interrupt(v); const sp = v.speed; v.speed = sp * 1.35; v.runaway = true;
  const arrive = () => {
    v.speed = sp; v.runaway = false;
    if (Math.random() < .1) { log(`${fullName(v)} was run down by slave-catchers and dragged back to ${K.name}.`, false, K); event(v, 'tried to escape, and was caught'); [v.x, v.y] = gatePos(K); idle(v, 2); return; }
    S.trade.fled++;
    // a village may have been built since they set out: they make for it
    if (!M) { const N = S.kingdoms.filter(O => O.civ === 'maroon' && O.comp === K.comp && !O.abandoned).map(O => [O, Math.hypot(O.fire.tx - K.fire.tx, O.fire.ty - K.fire.ty)]).filter(a => a[1] < 90 * GS && a[0].pop < 30).sort((a, b) => a[1] - b[1])[0]; if (N) M = N; }
    if (M && S.kingdoms.includes(M[0])) {
      const H = M[0]; noteRunaway(K, H); v.k = H.id; v.role = 'peasant'; v.enslaved = false; v.home = null; v.shirt = pick(CIV.maroon.tunic); event(v, `escaped slavery in ${K.name} and found freedom in ${H.name}`);
      if (Math.random() < .5) log(`${fullName(v)} escaped from ${K.name} and reached the free village of ${H.name}.`, false, H); idle(v, 2); assignHomes(); return;
    }
    (K.fled || (K.fled = [])).push({ first: v.first, last: v.last, sex: v.sex, tone: v.tone, anc: v.anc, civ: v.civ, born: v.born, life: v.life, traits: v.traits, events: v.events.slice(), hairG: v.hairG });
    if (Math.random() < .4) log(`${fullName(v)} escaped from bondage in ${K.name} and vanished into the forest.`, false, K);
    removeVillager(v, true);
    if (K.fled.length >= 3) foundMaroon(K);
  };
  if (!goTo(v, boxed((x, y) => Math.abs(x - spot[0]) <= 2 && Math.abs(y - spot[1]) <= 2, spot[0] - 2, spot[1] - 2, spot[0] + 2, spot[1] + 2), arrive, 'running for freedom')) { v.speed = sp; v.runaway = false; return false; }
  return true;
}

// ---------- the daily round ----------
function lifeDaily() {
  if (SI.i === 0 && S.flags.harvestYear !== Math.floor(S.t / (SEASON_DAYS * 4))) { S.flags.harvestYear = Math.floor(S.t / (SEASON_DAYS * 4)); rollHarvests(); }
  if ((SI.i === 1 || SI.i === 0) && Math.random() < .12) cropDisaster();
  newOutbreaks();
  for (const K of S.kingdoms) { K.price = { food: priceOf(K, 'food'), wood: priceOf(K, 'wood'), stone: priceOf(K, 'stone') }; }
}
