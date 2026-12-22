'use strict';
/* The Atlantic world: inheritance, the plantation economy, the triangle trade in enslaved people, and maroon communities. */

// ---------- inheritance ----------
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.15;
function toneRGB(t) { t = clamp(t, 0, 1) * (SKIN.length - 1); const i = Math.min(SKIN.length - 2, Math.floor(t)); return mix(SKIN[i], SKIN[i + 1], t - i).map(Math.round); }
function blendAnc(a, b) {
  const o = {}; for (const k in a) o[k] = (o[k] || 0) + a[k] / 2; for (const k in b) o[k] = (o[k] || 0) + b[k] / 2;
  for (const k in o) if (o[k] < .03) delete o[k];
  const s = Object.values(o).reduce((x, y) => x + y, 0); for (const k in o) o[k] = +(o[k] / s).toFixed(3);
  return o;
}
function ancestryText(v) {
  const e = Object.entries(v.anc || { [v.civ]: 1 }).sort((a, b) => b[1] - a[1]);
  if (e.length === 1) return `${CIV[e[0][0]].adj} ancestry`;
  return e.slice(0, 3).map(([c, f]) => `${Math.round(f * 100)}% ${CIV[c].adj}`).join(' · ');
}
// children take after their parents: each parental trait has a fair chance of passing on, the rest is chance
function inheritTraits(m, f) {
  const out = [];
  for (const p of [m, f]) if (p) for (const t of p.traits) if (out.length < 2 && Math.random() < .3 && !out.includes(t) && !out.some(o => OPPOSED[o] === t)) out.push(t);
  const want = Math.max(2, Math.min(3, out.length + (Math.random() < .2 ? 2 : 1)));
  while (out.length < want) { const t = pick(TRAITS); if (!out.includes(t) && !out.some(o => OPPOSED[o] === t)) out.push(t); }
  return out;
}
const firstNames = (C, sex) => { const l = C.first.filter((_, i) => (i % 2 === 0) === (sex === 'm')); return l.length ? l : C.first; };

// ---------- economy ----------
const isEuroHome = K => CV(K).european && !CV(K).landPower && regionOf(K) === 'europe';
function rootOf(K) { let r = K, n = 0; while (r.parent >= 0 && S.kingdoms[r.parent] && !isEuroHome(r) && n++ < 8) r = S.kingdoms[r.parent]; return r; }
function cashCrop(K) { if (!CV(K).european || K.civ === 'pirate' || K.freeTown || regionOf(K) !== 'americas') return null;   /* (a maroon town free by treaty grows its own food and holds no one in bondage) */ const la = tLat(K.fire.ty); return la < 27 ? 'sugar' : la < 40 ? 'tobacco' : null; }
function goodsOf(K) { return K.goods || (K.goods = { sugar: 0, tobacco: 0, furs: 0, cloth: 0, guns: 0 }); }
function initEconomy() { S.prices = {}; for (const g in GOODS) S.prices[g] = GOODS[g].base; S.trade = { captives: 0, died: 0, fled: 0, maroons: 0 }; }
function sellCargo(H, hold) {
  let v = 0;
  const st = S.mktStock || (S.mktStock = { sugar: 0, tobacco: 0, furs: 0 });
  for (const g in hold || {}) { const q = hold[g]; if (!q) continue; v += q * S.prices[g]; S.prices[g] = +Math.max(GOODS[g].base * .45, S.prices[g] * (1 - q / 1200)).toFixed(2); if (g in st) st[g] += q; }
  v = Math.round(v * (has(H, 'bank') ? 1.2 : 1)); H.gold += v; return v;
}
function atlanticDaily() {
  if (!S.prices) initEconomy();
  const tot = {}; for (const g in GOODS) tot[g] = 0;
  for (const K of S.kingdoms) {
    const G = goodsOf(K);
    if (isEuroHome(K)) { G.cloth += 3 + built(K, 'market').length * 3 + K.pop * .03; if (has(K, 'gun')) G.guns += 1 + built(K, 'smithy').length * 1.5; }
    if (AFRICAN.has(K.civ) && K.pop > 20) { K.captives = Math.min(200, (K.captives || 0) + .5 + K.pop / 60 + (G.guns > 5 ? 1 : 0)); /* the slow trickle from far inland; the raids bring in far more */ if (K.civ === 'akan') K.gold += 3; }
    if (K.gold > 200) { const sp = K.gold * .04; K.gold -= sp; addSci(K, sp * .3); }
    G.cloth *= .97; G.guns *= .985;
    for (const g in GOODS) tot[g] += G[g];
  }
  // The Atlantic market is Europe's appetite for the colonial goods against what the ships bring home. Cargoes sold
  // in a European port go into the market's stock; every day the people of Europe's home towns eat, smoke and wear
  // some of it, and their taste for sugar and tobacco grows year by year. Scarcity drives the price up, a glut drives
  // it down, a war between the sea powers raises it, and every day brings its own small shocks.
  const st = S.mktStock || (S.mktStock = { sugar: 0, tobacco: 0, furs: 0 });
  const homePop = S.kingdoms.filter(isEuroHome).reduce((s, K) => s + K.pop, 0), taste = 1 + dayNum() / 120;
  const want = { sugar: homePop * .012 * taste, tobacco: homePop * .01 * taste, furs: homePop * .006 * taste };
  const seaWar = S.wars.some(w => !w.joint && CIV[w.a].european && CIV[w.b].european && !VOLUNTEERS.has(w.a) && !VOLUNTEERS.has(w.b));
  const norm = { cloth: 500, guns: 200 };
  for (const g in GOODS) {
    let target;
    if (g in want) {
      const eat = Math.min(st[g], want[g]); st[g] -= eat;
      const ratio = (st[g] + tot[g] * .25) / (want[g] * 3 + 1);       // stock in Europe, and what waits in colonial warehouses
      target = GOODS[g].base * clamp(1.75 - ratio * .8, .45, 2.4);
    } else target = GOODS[g].base * clamp(1.6 - tot[g] / norm[g], .45, 2.2);
    target *= (seaWar ? 1.06 : 1) * (1 + gauss() * .06);
    S.prices[g] = +lerp(S.prices[g], target, .3).toFixed(2);
  }
  updEnslaved(); updSlaveTrade();
}

// ---------- resistance: flight and maroon towns ----------
function updEnslaved() {
  for (const K of S.kingdoms) {
    if (!CV(K).european || VOLUNTEERS.has(K.civ)) continue;
    const pull = maroonPull(K);
    for (const v of S.villagers.filter(v => v.k === K.id && v.role === 'enslaved' && age(v) >= 14 && !v.hidden && v.state !== 'defend')) {
      if (v.runaway || Math.random() > (K.famine ? .06 : .03) * pull) continue;
      escape(v, K);
    }
  }
}
function foundMaroon(K) {
  let best = null, bs = -1e9;
  for (let ty = 6; ty < S.H - 3; ty += 2) for (let tx = 3; tx < S.W - 4; tx += 2) {
    const i = idx(tx, ty); if (landComp[i] !== K.comp || coastDist[i] < 2 || desert[i] || (owner && owner[i] !== -1 && owner[i] !== K.id) || !seatOK(tx, ty)) continue;
    const d = Math.hypot(tx - K.fire.tx, ty - K.fire.ty); if (d > 110 * GS) continue;
    let md = 1e9; for (const O of S.kingdoms) md = Math.min(md, Math.hypot(tx - O.fire.tx, ty - O.fire.ty)); if (md < 10) continue;
    // deep in the forest and up in the hills, as far from any colony as the runaways can get
    let trees = 0; for (let y = -4; y <= 4; y += 2) for (let x = -4; x <= 4; x += 2) if (inB(tx + x, ty + y) && occ[idx(tx + x, ty + y)] === 1) trees++;
    const hd = K.hideout ? Math.hypot(tx - K.hideout[0], ty - K.hideout[1]) : 0;
    const sc = Math.min(md, 70) * 1.2 + trees * 3 + (tile[i] === 4 ? 18 : 0) + Math.min(coastDist[i], 20) * .8 + Math.random() * 6 - hd * .4; if (sc > bs) { bs = sc; best = { tx, ty }; }
  }
  if (!best) { if (K.fled.length > 30) K.fled.length = 30; return; }
  const M = makeKingdom('maroon', best.tx, best.ty, { techs: ['agri'] }); M.secret = true; M.wood = 50; M.stone = 20; M.food = 60; M.gold = 3; K.hideout = null;
  for (const p of K.fled) {
    const v = makeVillager(M, (best.tx + R(-2, 3)) * T, (best.ty + R(1, 3)) * T, {});
    Object.assign(v, p, { hair: p.hairG, skin: toneRGB(p.tone), role: 'peasant', enslaved: false, shirt: pick(CIV.maroon.tunic) });
    if (age(v) > v.life - 3) v.life = age(v) + R(5, 15);
    event(v, `won freedom and helped found ${M.name}`); S.villagers.push(v);
  }
  S.trade.maroons++;
  log(`People who escaped slavery in ${K.name} have built a free maroon village deep in the forest: ${M.name}, home to ${K.fled.length}.`, true, M);
  K.fled = []; M.grudge[K.id] = 3; countPop(); territorySoon();
  if (!cam.locked) { cam.follow = null; cam.tx = M.fire.tx * T; cam.ty = M.fire.ty * T; cam.next = 40; cam.manualUntil = 0; }
}

// ---------- the triangle trade ----------
function landWater(K) { const l = landingFor(K)[0]; return l ? [l[0] + l[2], l[1] + l[3], l] : null; }
function updSlaveTrade() {
  for (const H of S.kingdoms) {
    if (!isEuroHome(H) || !has(H, 'nav') || dayNum() < (H.nextSlaver || 0)) continue;
    if (S.ships.filter(s => s.type === 'slaver' && s.k === H.id).length >= 3) continue;
    const dock = built(H, 'dock').find(d => dockBerths(d).length); if (!dock) continue;
    const colonies = S.kingdoms.filter(P => P !== H && rootOf(P) === H && cashCrop(P) && P.pop >= 10);
    if (!colonies.length) { H.nextSlaver = dayNum() + 2; continue; }
    const sellers = S.kingdoms.filter(A => AFRICAN.has(A.civ) && (A.captives || 0) >= 8 && !atWar(A.id, H.id));
    if (!sellers.length) { H.nextSlaver = dayNum() + 2; continue; }
    H.nextSlaver = dayNum() + RI(1, 3);
    launchSlaver(H, dock, pick(sellers), pick(colonies));
  }
}
function launchSlaver(H, dock, A, P) {
  const b = dockBerths(dock)[0], wa = landWater(A), wp = landWater(P); if (!b || !wa || !wp) return null;
  const r1 = seaRoute(b[2], b[3], wa[0], wa[1]), r2 = r1 && seaRoute(wa[0], wa[1], wp[0], wp[1]), r3 = r2 && seaRoute(wp[0], wp[1], b[2], b[3]);
  if (!r3) return null;
  const G = goodsOf(H), cloth = Math.floor(Math.min(G.cloth, 40)), guns = Math.floor(Math.min(G.guns, 15)); G.cloth -= cloth; G.guns -= guns;
  const s = makeShip(r1, 'slaver', H, { home: dock, berth: b, a: 1 }); s.task = 'outbound'; s.dest = A.name;
  log(`The ${CV(H).adj} slave ship ${s.name} sails from ${H.name} for the coast of ${A.name}, carrying ${cloth} bolts of cloth and ${guns} muskets to trade.`, false, H);
  s.onArrive = () => {
    s.task = 'trading on the coast'; s.done = true;
    setTimeoutSim(s, R(14, 22), () => {
      const n = Math.max(6, Math.min(Math.floor(A.captives), RI(25, 45))); A.captives = Math.max(0, A.captives - n);
      const GA = goodsOf(A); GA.cloth += cloth; GA.guns += guns; A.gold += n * 2;
      if (!has(A, 'gun') && GA.guns > 25) { A.techs.push('gun'); log(`Through the coastal trade, ${A.name} has armed its warriors with European muskets.`, false, A); }
      const c = [];
      for (let i = 0; i < n; i++) {
        const v = makeVillager(A, wa[2][0] * T + 4, wa[2][1] * T + 4, { age: R(10, 34), enslaved: true });
        v.k = P.id; v.from = A.name; event(v, `was captured and sold to ${CV(H).adj} slavers at ${A.name}`); c.push(v);
      }
      s.cargo = c; S.trade.captives += n; s.task = 'the Middle Passage'; s.dest = P.name;
      log(`At ${A.name}, ${n} captives are forced aboard the ${CV(H).adj} slave ship ${s.name}, bound for ${P.name}.`, false, A);
      shipTrip(s, r2, 'middle', () => {
        if (!S.kingdoms[P.id]) return;
        const alive = [], dead = []; for (const v of s.cargo || []) (Math.random() < .14 ? dead : alive).push(v);
        S.trade.died += dead.length;
        // the port rose, or made its peace as a free town, while she was at sea: its people take the ship and free those aboard
        const freed = P.civ === 'maroon' || !!P.freeTown;
        if (freed) {
          for (const v of alive) { [v.x, v.y] = [wp[2][0] * T + 4, wp[2][1] * T + 4]; v.k = P.id; v.role = 'peasant'; v.enslaved = false; v.state = 'idle'; v.timer = R(0, 2); v.hidden = false; v.path = []; v.home = null; v.shirt = pick(CIV.maroon.tunic); event(v, `survived the Middle Passage aboard the ${s.name}`); event(v, `was freed when the ship put in at ${P.name}`); S.villagers.push(v); }
          S.trade.fled += alive.length;
          log(`The slave ship ${s.name} puts in at ${P.name}, not knowing it is free. Its people board her, and the ${alive.length} captives who lived through the Middle Passage walk ashore free.${dead.length ? ` ${dead.length} died on the way.` : ''} The crew are let go with the empty ship.`, true, P);
          alive.length = 0;
        }
        for (const v of alive) {
          [v.x, v.y] = [wp[2][0] * T + 4, wp[2][1] * T + 4]; v.k = P.id; v.role = 'enslaved'; v.enslaved = true; v.state = 'idle'; v.timer = R(0, 2); v.hidden = false; v.path = []; v.home = null;
          event(v, `survived the Middle Passage aboard the ${s.name}`); event(v, `was sold into slavery at ${P.name}`); S.villagers.push(v);
        }
        s.cargo = null; P.gold = Math.max(0, P.gold - alive.length * 2); H.gold += alive.length * 5;
        const crop = cashCrop(P) || 'sugar';
        if (!freed) log(`The ${s.name} reaches ${P.name}. Of ${alive.length + dead.length} captives forced aboard, ${dead.length} died on the Middle Passage; ${alive.length} are sold into slavery on the ${crop} plantations.`, true, P);
        countPop(); assignHomes();
        const GP = goodsOf(P), load = Math.floor(GP[crop] || 0); GP[crop] -= load; s.hold = { [crop]: load };
        s.task = 'loading ' + crop; s.done = true;
        setTimeoutSim(s, R(10, 16), () => {
          s.task = `carrying ${crop} home`;
          shipTrip(s, r3, 'home', () => {
            const val = sellCargo(H, s.hold); s.hold = null; s.task = 'moored'; s.wait = R(20, 50); s.remove = true;
            if (load > 0 && Math.random() < .6) log(`The ${s.name} is home in ${H.name}. Its ${load} ${GOODS[crop].unit} of ${crop} sell for ${val} gold, closing the triangle.`, false, H);
          });
        });
      });
    });
  };
  return s;
}
// plantation colonies ship their crop home; the mother country sends cloth back
function colonyVoyage(s, K) {
  const H = rootOf(K); if (H === K) return false;
  const crop = cashCrop(K), G = goodsOf(K), furs = G.furs >= 10 ? 'furs' : null, good = crop && G[crop] >= 12 ? crop : furs;
  if (!good) return false;
  const hd = built(H, 'dock').find(d => dockBerths(d).length); if (!hd) return false;
  const hb = dockBerths(hd)[0], route = seaRoute(s.berth[2], s.berth[3], hb[2], hb[3]); if (!route) return false;
  const load = Math.floor(G[good]); G[good] -= load;
  shipTrip(s, route, 'trade', () => {
    const val = sellCargo(H, { [good]: load }), share = Math.round(val * .4); H.gold -= share; K.gold += share;
    const GH = goodsOf(H), cl = Math.floor(Math.min(GH.cloth, 20)); GH.cloth -= cl; G.cloth += cl;
    if (flavorCooldown <= 0 && Math.random() < .6) { flavorCooldown = R(50, 100); log(`The ${s.name} unloads ${load} ${GOODS[good].unit} of ${good} from ${K.name} at ${H.name}, worth ${val} gold.`, false, H); }
    s.task = 'in port'; s.done = true;
    setTimeoutSim(s, R(10, 20), () => shipTrip(s, route.slice().reverse(), 'home', () => { s.task = 'moored'; s.wait = R(30, 80); }));
  });
  return true;
}
// conquerors carry off captives from the peoples they defeat
function enslaveDefeated(A, D, n) {
  const pool = shuffle(S.villagers.filter(v => v.k === D.id && v.role === 'peasant' && age(v) >= 12 && age(v) < 45)).slice(0, n);
  const to = S.kingdoms.filter(P => rootOf(P) === rootOf(A) && cashCrop(P)).sort((a, b) => Math.hypot(a.fire.tx - D.fire.tx, a.fire.ty - D.fire.ty) - Math.hypot(b.fire.tx - D.fire.tx, b.fire.ty - D.fire.ty))[0] || A;
  for (const v of pool) {
    interrupt(v); v.k = to.id; v.role = 'enslaved'; v.enslaved = true; v.home = null; v.shirt = [204, 194, 168]; [v.x, v.y] = gatePos(to); v.state = 'idle'; v.hidden = false;
    event(v, `was enslaved by the ${folk(A)} after the fall of ${D.name}`);
  }
  if (pool.length) { log(`The ${folk(A)} carried off ${pool.length} ${CV(D).adj} ${pool.length === 1 ? 'person' : 'people'} from ${D.name} into slavery at ${to.name}.`, true, A); countPop(); assignHomes(); }
}
