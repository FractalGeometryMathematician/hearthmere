'use strict';
/* Estates: how a realm reaches out beyond its towns. A town of some size sends people and money out into the
   country around it to plant a plantation or a farmstead, open a mine, set up a timber camp, or raise a lonely
   watch-post on the edge of its lands. Each estate is worked from the town, yields its goods every day, and
   carries the realm's claim out to where it stands. */

const ESTATE = {
  plantation: { name: c => `${c} plantation`, main: 'mill', farms: 6, cost: { wood: 30, stone: 8, gold: 12 } },
  farmstead: { name: () => 'farmstead', main: 'mill', farms: 4, cost: { wood: 24, stone: 6, gold: 6 } },
  mine: { name: () => 'mine', main: 'smithy', farms: 0, cost: { wood: 26, stone: 6, gold: 10 } },
  timber: { name: () => 'timber camp', main: 'mill', farms: 0, cost: { wood: 10, stone: 4, gold: 6 } },
  outpost: { name: () => 'watch-post', main: 'tower', farms: 0, cost: { wood: 18, stone: 10, gold: 6 } },
};
const freeTile = (x, y) => inB(x, y) && isLand(x, y) && tile[idx(x, y)] !== 5 && (occ[idx(x, y)] === 0 || occ[idx(x, y)] === 1);
function areaFree(x0, y0, w, h) { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (!freeTile(x, y)) return false; return true; }
function estatesOf(K) { return S.buildings.filter(b => b.estateK === K.id && b.estate); }
function estateKind(K, tx, ty) {
  let trees = 0, rocks = 0;
  for (let y = -5; y <= 5; y++) for (let x = -6; x <= 6; x++) { const o = inB(tx + x, ty + y) ? occ[idx(tx + x, ty + y)] : 0; if (o === 1) trees++; else if (o === 2) rocks++; }
  const have = new Set(estatesOf(K).map(b => b.estate)), r = Math.random();
  if (rocks >= 3 && r < .7) return 'mine';
  if (cashCrop(K) && r < .75) return 'plantation';
  if (trees >= 40 && r < .5 && !have.has('timber')) return 'timber';
  if (r < .2) return 'outpost';
  return cashCrop(K) ? 'plantation' : 'farmstead';
}
function estateSite(K) {
  const maxR = Math.round(10 + Math.sqrt(Math.max(K.pop, 10)) * 1.6);
  for (let k = 0; k < 50; k++) {
    const a = R(0, Math.PI * 2), d = R(maxR + 6, maxR + 30), tx = Math.round(K.fire.tx + Math.cos(a) * d), ty = Math.round(K.fire.ty + Math.sin(a) * d);
    if (!inB(tx, ty) || landComp[idx(tx, ty)] !== K.comp) continue;
    const o = owner ? owner[idx(tx, ty)] : -1; if (o >= 0 && S.kingdoms[o] && S.kingdoms[o].civ !== K.civ && !unsettledFor(K.civ, S.kingdoms[o])) continue;
    if (foreignNear(K.civ, tx, ty, 7, CV(K).european)) continue;   // an estate is laid out in the crown's own country, clear of its neighbours
    if (S.kingdoms.some(O => O !== K && !O.abandoned && Math.hypot(O.fire.tx - tx, O.fire.ty - ty) < 16)) continue;
    if (S.buildings.some(b => b.estate && Math.abs(b.tx - tx) < 10 && Math.abs(b.ty - ty) < 8)) continue;
    if (!areaFree(tx - 1, ty - 1, 6, 4)) continue;
    return { tx, ty, d };
  }
  return null;
}
function buildEstate(K) {
  const s = estateSite(K); if (!s) return false;
  const kind = estateKind(K, s.tx, s.ty), E = ESTATE[kind];
  for (const r in E.cost) if (K[r] < E.cost[r] + 10) return false;
  for (const r in E.cost) K[r] -= E.cost[r];
  const crop = cashCrop(K);
  const main = addBuilding(K, E.main, s.tx, s.ty, 1, { estate: kind, estateK: K.id });
  if (kind !== 'outpost') addBuilding(K, 'house', s.tx + 3, s.ty, 1, { estate: 'quarters', estateK: K.id });
  let fields = 0;
  for (let j = 0; j < (E.farms ? Math.max(1, Math.round(E.farms / 2.5)) : 0); j++) {   // broad fields: a few do the work of many
    const fx = s.tx - 3 + (j % 3) * 4, fy = s.ty + 3 + Math.floor(j / 3) * 3;
    if (areaFree(fx, fy, 3, 2)) { const f = addFarm(K, fx, fy, 'growing'); f.estate = true; fields++; }
  }
  main.estateFields = fields;
  if (typeof roadJob === 'function') roadJob(crownRoadG(K, s.tx - 1, s.ty + 1, 'estate', undefined, false));
  territorySoon(); countPop(); assignHomes();
  const what = E.name(crop || CV(K).crop), where = dirWord(s.tx - K.fire.tx, s.ty - K.fire.ty);
  log(`${K.name} lays out a ${what} out in the country to the ${where}${fields ? `, with ${fields} fields` : ''}. The ${CV(K).adj} claim reaches a little further.`, false, K);
  return true;
}
// every estate is kept by a few hands who live out on it: a steward and labourers at a farmstead, miners at a mine,
// sawyers at a timber camp, a watch at a post; on a plantation, the enslaved. They sleep in its quarters.
const STAFF = { plantation: 3, farmstead: 3, mine: 3, timber: 2, outpost: 2 };
const staffOf = b => S.villagers.filter(v => v.post === b);
function quartersOf(b) { return S.buildings.find(q => q.estate === 'quarters' && q.k === b.k && q.tx === b.tx + 3 && q.ty === b.ty) || null; }
function staffEstates(K, mine) {
  for (const b of mine) {
    if (b.progress < 1) continue;
    const have = staffOf(b), want = STAFF[b.estate] || 2; if (have.length >= want) continue;
    const slave = b.estate === 'plantation' && S.villagers.some(v => v.k === K.id && v.role === 'enslaved' && !v.post);
    const cand = S.villagers.filter(v => v.k === K.id && !v.post && !v.hidden && age(v) >= 16 && age(v) < 55 && (slave ? v.role === 'enslaved' : v.role === 'peasant') && v.state !== 'defend' && v.state !== 'refuge')
      .sort((a, c) => Math.hypot(a.x / T - b.tx, a.y / T - b.ty) - Math.hypot(c.x / T - b.tx, c.y / T - b.ty));
    const q = quartersOf(b);
    for (const v of cand.slice(0, want - have.length)) {
      v.post = b; if (q) v.home = q;
      event(v, b.estate === 'plantation' && slave ? `was sent to labour on the ${E_NAME(b)}` : `went out to live and work on the ${E_NAME(b)}`);
    }
  }
}
const E_NAME = b => b.estate === 'mine' ? 'mine' : b.estate === 'timber' ? 'timber camp' : b.estate === 'outpost' ? 'watch-post' : b.estate === 'plantation' ? 'plantation' : 'farmstead';
// a day's round for an estate hand: out to the work about the estate, and back to its quarters at night
function estateJob(v) {
  const b = v.post;
  if (!S.buildings.includes(b) || b.charred || b.k !== v.k) { v.post = null; return false; }
  const hr = hour();
  if (hr >= 20 || hr < 5.5) {
    const q = v.home && v.home.estate === 'quarters' ? v.home : null;
    const bed = () => { v.state = 'sleep'; v.wake = R(5.4, 6.6); if (q) v.hidden = true; else v.lying = true; };
    return goTo(v, q ? atTile(q.tx + RI(0, 1), q.ty + 2) : adjRect(b.tx, b.ty, b.w, b.h), bed, 'going back to the estate for the night') || (bed(), true);
  }
  const kind = b.estate === 'mine' ? 'mine' : b.estate === 'timber' ? 'chop' : b.estate === 'outpost' ? null : 'farm';
  const tx = b.tx + RI(-3, b.w + 3), ty = b.ty + RI(-1, b.h + 4);
  const goal = inB(tx, ty) && !blocked(tx, ty) ? atTile(tx, ty) : adjRect(b.tx, b.ty, b.w, b.h);
  return goTo(v, goal, () => { if (kind) work(v, kind, R(6, 12), () => idle(v, R(1, 3))); else { idle(v, R(8, 16)); v.doing = 'keeping watch'; } }, `at work on the ${E_NAME(b)}`);
}
function estatesDaily() {
  for (const K of S.kingdoms) {
    if (K.abandoned || K.civ === 'maroon' || K.civ === 'pirate' || TRIBES.has(K.civ) || K.pop < 30 || underAttack(K)) continue;
    const mine = estatesOf(K).filter(b => b.estate !== 'quarters' && !b.charred);
    // what the estates bring in each day
    staffEstates(K, mine);
    for (const b of mine) {
      if (b.progress < 1 || !staffOf(b).length) continue;   // an estate with no one living on it brings in nothing
      if (b.estate === 'mine') { K.stone += 5; K.gold += 1.5; }
      else if (b.estate === 'timber') K.wood += 6;
      else if (b.estate === 'farmstead') K.food += 6;
      else if (b.estate === 'plantation') { K.gold += 1.5; const c = cashCrop(K); if (c) goodsOf(K)[c] += 2; }
    }
    // the estate's own hands (tenants, or on a plantation the enslaved) sow and reap its fields
    for (const f of S.farms) {
      if (!f.estate || f.k !== K.id) continue;
      if (f.state === 'bare' && sowable(f)) { f.state = 'growing'; f.g = 0; }
      else if (f.state === 'ripe') {
        const amt = (f.left ?? farmYield(f)) * .7; f.state = 'bare'; f.g = 0; f.left = 0;
        if (GOODS[f.crop]) goodsOf(K)[f.crop] += amt * .5; else K.food += amt;
      }
    }
    // a town of any size keeps reaching out: one estate for every thirty or so of its people, more for a crown's seat
    const room = Math.min(7, 1 + Math.floor(K.pop / 30));
    if (mine.length < room && Math.random() < .18) buildEstate(K);
  }
}
