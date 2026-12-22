'use strict';
/* National field armies and the great frontier fortresses.

   Every town keeps a small garrison of its own. Above that, a crown gathers its soldiers into one to three field
   armies on each landmass where it is strong: the Army of Flanders, the Armée de Picardie, the Army of Rumelia.
   An army is paid from the crown's treasury, every day, at double pay in wartime. It eats bread bought from its own
   towns at home, and it lives off the enemy's fields abroad. When the pay stops, the arrears mount against the crown.
   Before standing armies, a crown at peace sends most of its men home and keeps only a cadre under arms.

   An army marches slowly with its baggage train and pitches its tents at each halt. In peacetime it garrisons the
   fortress facing the most feared neighbour, or camps on that frontier. In wartime it seeks out the enemy's army
   when it is the stronger, falls back on its own fortresses when it is the weaker, and lays siege to the fortresses
   that bar its road. In the north it goes into winter quarters beside a town. The men who march on a town in a
   campaign are drawn from the army, and they come back to it afterwards.

   The fortresses themselves are not built beside towns. A crown that fears a neighbour picks a spot on the road
   between them, on its own side of the border and well away from any town: a mountain pass or a neck of land between
   two seas if there is one. There it raises a bastioned fortress (a trace italienne), which takes most of a year
   to build and can hold out for months. No army can march past one. It must stop and take it first. */

const GARRISON = K => clamp(2 + Math.floor(K.pop / 40), 2, 6);           // the town's own watch, never drawn off
const garrisonKeep = K => GARRISON(K);
// an army marches no faster than a traveller on the highway between two towns (sim.js: speed × TRIP_PACE × .75)
const ARMY_SP = 11.5 * .28 * .75;                                                   // pixels a second: a column with its baggage
const ARMY_NAMES = {
  spanish: ['the Army of Granada', 'the Army of Naples', 'the Army of Navarre', 'the Army of Flanders'],   /* (the host of the Granada war of 1492; Gonzalo de Córdoba's army in Naples, 1495; Flanders only from 1567) */ french: ['the Armée de Picardie', 'the Armée de Champagne', 'the Armée d\'Italie'],
  british: ['the Army of the North', 'the Army of the South'], hre: ['the Reichsarmee', 'the Army of the Circles'], austrian: ['the Imperial Army', 'the Army of Hungary'],
  ottoman: ['the Army of Rumelia', 'the Army of Anatolia', 'the Army of the Danube'], polish: ['the Crown Army', 'the Lithuanian Army'], portuguese: ['the Army of the Alentejo', 'the Army of the Beira'],
  dutch: ['the States Army', 'the Army of Brabant'], kalmar: ['the Army of Denmark', 'the Army of Norway'], papal: ['the Papal Army'], mamluk: ['the Army of Egypt', 'the Army of Syria'],
  wattasid: ['the Army of Fez', 'the Army of the Sous'], hafsid: ['the Army of Ifriqiya'],
};
const liveArmies = () => S.armies || (S.armies = []);
const armyById = id => id ? liveArmies().find(A => A.id === id) : null;
const armyTile = A => [Math.floor(A.x / T), Math.floor(A.y / T)];
const armySeat = A => seatOf(A.civ) || S.kingdoms.find(K => K.civ === A.civ && !K.abandoned);
const fortFoes = civ => S.wars.filter(w => w.a === civ || w.b === civ).map(w => w.a === civ ? w.b : w.a);
// the soldiers of this army out on a campaign or a relief, still on its rolls
const armyAway = A => raiders.filter(r => r.v && r.v.army === A.id && r.state !== 'dead' && r.state !== 'home').length;
// the quality of an army's men: its general, its veterans, its drill. In battle (tactics.js) its arms are counted apart
function armyQuality(A, field) {
  const K = armySeat(A); if (!K) return 1;
  const vet = A.men.length ? A.men.reduce((s, v) => s + Math.min(5, v.vet || 0), 0) / A.men.length : 0;
  const q = (A.gen ? 1.3 : 1) * (1 + vet * .05) * (1 + Math.min(.15, (A.wins || 0) * .03)) * (A.hungry ? .85 : 1) * (A.unpaid ? .9 : 1);
  return field ? q : q * (has(K, 'gun') ? 1.3 : 1) * (has(K, 'standing') ? 1.15 : 1) * (A.inFort ? 1.7 : 1);
}
// strength as a commander reckons it: horse and shot count for more than raw pike, and guns for much
const armyStr = A => { const c = armyArms(A); return (c.pike + c.shot * 1.15 + c.horse * 1.4 + c.gun * .5 + (A.guns || 0) * 3) * armyQuality(A); };
// the army a crown would draw on near town K
function armyFor(K) {
  if (!K) return null; let best = null, bd = 1e9;
  for (const A of liveArmies()) { if (A.civ !== K.civ || A.comp !== K.comp || A.battle || A.siege || A.men.length < 4) continue; const d = Math.hypot(A.x / T - K.fire.tx, A.y / T - K.fire.ty); if (d < bd) { bd = d; best = A; } }
  return best;
}
// men leave the army for a campaign, marching out from its camp
function armyDetach(A, n) {
  if (!A) return []; const got = A.men.splice(0, Math.max(0, Math.min(n, A.men.length - 2)));
  // each steps out from where he stood in the ranks
  for (const v of got) { const u = v._au; v.x = u ? u.x : A.x + R(-12, 12); v.y = u ? u.y : A.y + R(-6, 6); v.army = A.id; v.hidden = false; v.state = 'idle'; }
  return got;
}
// a soldier coming back from a campaign rejoins his army, if it still stands and serves his crown
function armyRejoin(v, wounded) {
  const A = armyById(v.army); if (!A || wounded || !S.kingdoms[v.k] || S.kingdoms[v.k].civ !== A.civ) { v.army = null; return false; }
  if (!A.men.includes(v)) A.men.push(v); v.hidden = false; v.wounded = false;
  if (v._au && v.x !== undefined) { v._au.x = v.x; v._au.y = v.y; }   // he falls in from where he is, not from where he stood when he left
  return true;
}
// where a soldier of an army heads when the fighting is done: back to its camp
function armyHome(v) { const A = v && armyById(v.army); return A ? armyTile(A) : null; }
// a soldier leaves the army for home: still a soldier of the town's garrison, or a peasant again
function armyRelease(A, v, how) {
  const i = A.men.indexOf(v); if (i >= 0) A.men.splice(i, 1);
  v.army = null; restoreSoldier(v, false, v.hp);
  // a man who leaves the ranks in sight of the player walks away from where he stood, not from his town's gate
  const u = v._au, ax = u ? u.x : A.x, ay = u ? u.y : A.y;
  if (inCamView(ax, ay)) { v.x = ax; v.y = ay; v.path = []; }
  if (how === 'peasant') v.role = 'peasant';
}
function armyKill(A, v, wounded) {
  const i = A.men.indexOf(v); if (i >= 0) A.men.splice(i, 1);
  loseKit(A, v); v.army = null; const H = S.kingdoms[v.k];
  if (wounded) { restoreSoldier(v, true, 3); return; }
  if (H) H.graves++;
  if (v._au) fallAt(v._au);
  if (cam.follow === v) { cam.follow = null; cam.next = 2; }
}

// ---------- raising, paying and feeding ----------
function armySlots(civ, comp) {
  const ts = S.kingdoms.filter(K => K.civ === civ && K.comp === comp && !K.abandoned), pop = ts.reduce((s, K) => s + K.pop, 0);
  // standing armies are an Old World matter: in the Americas war stays a business of garrisons, militia and raids
  if (!ts.length || regionOf(ts[0]) === 'americas' || VOLUNTEERS.has(civ)) return { n: 0, pop };   // (nor do pirates or maroons keep one)
  // the African kingdoms raise a host only when they are large; the crowns of Europe and the sultanates always keep one
  const crown = CV(ts[0]).european || MUSLIM.has(civ);
  if (crown ? pop < 110 : ts.length < 2 || pop < 150) return { n: 0, pop };
  return { n: pop < 450 ? 1 : pop < 1000 ? 2 : 3, pop };
}
// a crown keeps a large army under arms in peace as in war: about one soul in five of its people on that landmass
// serves in the field army at war, seven tenths of that in peacetime (all of it once the crown has a true standing army)
const ARMY_SHARE = .32;
function armyWant(A) {
  const { n, pop } = armySlots(A.civ, A.comp); if (!n) return 0;
  const full = clamp(Math.round(pop * ARMY_SHARE / n), 36, 220), K = armySeat(A);
  if (crownAtWar(A.civ)) {
    // war feeds on itself: every crown raises beyond its peacetime strength, more as the war drags on, and more again
    // when it is losing; the bills fall due on credit, and a long war ends in bankruptcy as often as in victory
    let push = 1.35;
    for (const w of S.wars) if (w.a === A.civ || w.b === A.civ) {
      const long = clamp((dayNum() - (w.start ?? dayNum())) / (YEAR * 2), 0, .4), losing = clamp(-scoreFor(w, A.civ) / 100, 0, .5);
      push = Math.max(push, 1.35 + long + losing);
    }
    return Math.round(full * push);
  }
  // in peace a crown keeps what its revenue pays for, shared among its armies, between half and seven tenths of its
  // war strength (all of it with a standing army); the core of the army is never let go, whatever the treasury says
  const mine = liveArmies().filter(o => o.civ === A.civ).length || 1, pays = Math.floor(peaceArmyMen(A.civ) / mine);
  const top = K && has(K, 'standing') ? full : Math.round(full * .85);
  return clamp(pays, Math.round(full * .7), top);
}
function raiseArmy(civ, comp) {
  const ts = S.kingdoms.filter(K => K.civ === civ && K.comp === comp && !K.abandoned).sort((a, b) => b.pop - a.pop), base = ts[0]; if (!base) return null;
  const used = new Set(liveArmies().filter(A => A.civ === civ).map(A => A.name));
  const name = (ARMY_NAMES[civ] || []).find(n => !used.has(n)) || `the ${CV(base).adj} Army of ${base.name}`;
  const [cx, cy] = campBy(base, R(-1, 1), 1), land = isLand(cx, cy) && landComp[idx(cx, cy)] === comp, [gx, gy] = gatePos(base);
  const A = { id: nextId++, civ, comp, name, men: [], x: land ? cx * T + 4 : gx, y: land ? cy * T + 4 : gy + 6, path: null, trail: [], state: 'camp', plan: null, planAt: -1, wins: 0, made: dayNum(), unpaid: 0 };
  liveArmies().push(A); clearCamp(A);
  return A;
}
function recruitArmy(A, want) {
  const towns = S.kingdoms.filter(K => K.civ === A.civ && K.comp === A.comp && !K.abandoned && !underAttack(K)).sort((a, b) => Math.hypot(a.fire.tx * T - A.x, a.fire.ty * T - A.y) - Math.hypot(b.fire.tx * T - A.x, b.fire.ty * T - A.y));
  // in wartime the drums beat in every town: the spare garrison men are marched off and the levies pressed fast
  const war0 = crownAtWar(A.civ), draw = war0 ? 18 : 8;
  let got = 0;
  for (const K of towns) {
    if (A.men.length >= want || got >= draw) break;
    const ss = S.villagers.filter(v => v.k === K.id && v.role === 'soldier' && !v.wounded && v.state !== 'defend' && !v.guard && (!v.hidden || v.state === 'sleep') && age(v) < 48 && v.sex === 'm' && !inCamView(v.x, v.y));   // (drawn off only out of sight)
    for (const v of ss.slice(0, Math.max(0, ss.length - GARRISON(K)))) {
      if (A.men.length >= want || got >= draw) break;
      interrupt(v); v.hidden = false; v.guard = null; const i = S.villagers.indexOf(v); if (i >= 0) S.villagers.splice(i, 1);
      v.army = A.id; A.men.push(v); got++; event(v, `joined ${A.name}`);
    }
  }
  // the rest of the ranks are filled with young men enlisted from the towns for pay (pressed, in wartime), as long
  // as the crown can pay them and no town gives up more than a share of its people
  const war = crownAtWar(A.civ), C = treasuryOf(A.civ), K0 = armySeat(A);
  const can = C ? C.chest + creditRoom(A.civ) > (A.men.length + 4) * WAGE * 5 : K0 && K0.gold > (A.men.length + 4) * WAGE * 3;
  if (can && A.men.length < want) {
    const served = {}; for (const B of liveArmies()) for (const v of B.men) served[v.k] = (served[v.k] || 0) + 1;
    const cap = war ? 40 : 16;
    for (const K of towns) {
      if (got >= cap || A.men.length >= want) break;
      if (K.pop < 25 || (served[K.id] || 0) >= K.pop * (war ? .38 : .3)) continue;
      const cand = S.villagers.filter(v => v.k === K.id && v.role === 'peasant' && !v.enslaved && !v.post && !v.wounded && !v.sick && v.state !== 'defend' && v.state !== 'refuge' && (!v.hidden || v.state === 'sleep') && age(v) >= 17 && age(v) < 40 && v.sex === 'm' && !hasT(v, 'Craven') && !inCamView(v.x, v.y)).slice(0, war ? 8 : 3);   // (taken where no one is looking: the man in the street does not vanish into a distant army)
      for (const v of cand) { if (got >= cap || A.men.length >= want) break; makeSoldier(v, true); interrupt(v); const i = S.villagers.indexOf(v); if (i >= 0) S.villagers.splice(i, 1); v.army = A.id; A.men.push(v); got++; event(v, war ? `was pressed into ${A.name}` : `enlisted in ${A.name}`); }
    }
  }
  // when the towns have no more men to give, a crown at war hires them: a company of Landsknechte, Swiss or Scots joins
  // the army each day it is short, on a bounty and full pay, and the bankers are asked for the money
  if (war && A.men.length < want && got < 6 && K0 && CV(K0).european && !NO_MERCS.has(A.civ) && Math.random() < .7) {
    const w = S.wars.find(w => (w.a === A.civ || w.b === A.civ) && !(w.broke || {})[A.civ]), room = C ? Math.max(0, C.chest) + creditRoom(A.civ) : 0;
    const n = w ? Math.min(want - A.men.length, RI(28, 55), Math.floor((room - 10) / (MERC_BOUNTY + MERC_PAY))) : 0;
    if (n >= 15) {
      const co = pick(COMPANIES.filter(c => c[1] !== A.civ && !warOf(c[1], A.civ))) || COMPANIES[0];
      crownPay(A.civ, n * MERC_BOUNTY);
      for (let i = 0; i < n; i++) {
        const v = makeVillager(K0, A.x + R(-12, 12), A.y + R(-8, 8), { age: R(19, 40), civ: co[1], sex: 'm' });
        makeSoldier(v, true); v.merc = co[0]; v.mercWar = w.id; v.army = A.id; A.men.push(v); got++;
        event(v, `signed on with a company of ${co[0]} in ${A.name}`);
      }
      countPop();
      log(`${capFirst(CIV[A.civ].crown)} hires ${n} ${co[0]} for ${A.name}: ${n * MERC_BOUNTY} gold down and ${Math.round(n * MERC_PAY)} a day while they serve.`, false, K0);
    }
  }
  return got;
}
// a field army costs a fraction of what the same men cost on a town's rolls: the crown pays in kind, in arrears and in
// promises, the men live in camp, and the captains carry part of the cost of their companies
const ARMY_COST = .35;
function payArmy(A) {
  const war = crownAtWar(A.civ), K = armySeat(A), n = A.men.length; if (!n || !K) return;
  // the crown's own men are cheap; the hired companies are paid in full, every day, or they walk
  const nm = A.men.reduce((s, v) => s + (v.merc ? 1 : 0), 0);
  const bill = ARMY_COST * (n - nm) * WAGE * (war ? 2 : 1) * (1 + crownInfl(K) / 100) * (has(K, 'standing') ? 1.1 : 1) + nm * MERC_PAY;
  const paid = treasuryOf(A.civ) ? crownPay(A.civ, bill) : Math.min(bill, Math.max(0, K.gold));
  if (!treasuryOf(A.civ)) K.gold -= paid;
  if (K.inc) K.inc.wages += paid;
  if (paid >= bill * .97) { A.unpaid = 0; return; }
  A.unpaid++;
  // (no desertion: the arrears are owed, and the crown's credit and the war-weariness pay for them: treasury.js, campaign.js)
}
function feedArmy(A) {
  const n = A.men.length; if (!n) return;
  let need = n * .45;
  // abroad, the army lives off the land: the enemy's fields are stripped bare for miles around
  const [tx, ty] = armyTile(A), o = inB(tx, ty) ? owner[idx(tx, ty)] : -1, here = o >= 0 ? S.kingdoms[o] : null;
  if (here && here.civ !== A.civ && warOf(here.civ, A.civ)) {
    let stripped = 0;
    for (const f of S.farms) { if (stripped >= Math.ceil(n / 8)) break; if (f.state === 'bare' || f.k === undefined || !S.kingdoms[f.k] || S.kingdoms[f.k].civ === A.civ) continue; if (Math.hypot(f.tx - tx, f.ty - ty) > 22) continue; f.state = 'bare'; f.g = 0; stripped++; }
    here.food = Math.max(0, here.food - n * .2); need *= stripped ? .2 : .6;
  }
  const towns = S.kingdoms.filter(K => K.civ === A.civ && K.comp === A.comp && !K.abandoned && K.food > 10).sort((a, b) => Math.hypot(a.fire.tx * T - A.x, a.fire.ty * T - A.y) - Math.hypot(b.fire.tx * T - A.x, b.fire.ty * T - A.y)).slice(0, 4);
  for (const K of towns) {
    if (need <= 0) break;
    const take = Math.min(need, K.food * .25), price = (S.prices && S.prices.grain) || 1; K.food -= take; need -= take;
    crownPay(A.civ, take * price * .3 * ARMY_COST);    // the purveyors are paid, after a fashion
  }
  if (need > n * .1) {
    A.hungry = (A.hungry || 0) + 1;
    const lose = shuffle(A.men.slice()).slice(0, Math.ceil(n * .05 * Math.min(3, A.hungry)));
    const dead = lose.filter(() => Math.random() < .5); for (const v of dead) armyKill(A, v);
    if (dead.length >= 3 && A.hungry % 2 === 1) log(`${capFirst(A.name)} is starving: ${plural(dead.length, 'man', 'men')} die of hunger and the flux.`, false, armySeat(A));
  } else A.hungry = 0;
}

// ---------- strategy ----------
// open ground for the tents: on the town's landmass, clear of houses, fields and water, and outside every town
function openGround(tx, ty, comp) {
  if (!inB(tx, ty) || landComp[idx(tx, ty)] !== comp) return false;
  let bad = 0;
  for (let y = ty - 3; y <= ty + 4; y++) for (let x = tx - 5; x <= tx + 5; x++) { if (!inB(x, y)) return false; const i = idx(x, y), t = tile[i], o = occ[i]; if (t < 2 || t === 5 || o === 2 || o === 3 || o === 4 || o === 5) bad++; }
  return bad <= 4 && !S.kingdoms.some(K => !K.abandoned && Math.hypot(K.fire.tx - tx, K.fire.ty - ty) < Math.max(11, (K.walls ? wallRMax(K) : 0) + 6));
}
// a camp near (tx, ty): the nearest open ground, searched outward in rings
// no army pitches its tents under the noses of another crown's: a camp keeps a good distance from foreign armies and
// from the ground they are marching to camp on
const CAMP_GAP = 30;
function clearOfForeign(x, y, civ) {
  for (const B of liveArmies()) {
    if (B.civ === civ || !B.men.length) continue;
    if (Math.hypot(B.x / T - x, B.y / T - y) < CAMP_GAP) return false;
    if (B.plan && B.plan.tx !== undefined && Math.hypot(B.plan.tx - x, B.plan.ty - y) < CAMP_GAP) return false;
  }
  return true;
}
function armyCampSpot(tx, ty, comp, civ) {
  if (comp === undefined) comp = inB(tx, ty) ? landComp[idx(tx, ty)] : -1;
  if (civ) for (let r = 0; r <= 44; r += 3) for (let a = 0; a < (r ? 16 : 1); a++) { const x = Math.round(tx + Math.cos(a * Math.PI / 8) * r), y = Math.round(ty + Math.sin(a * Math.PI / 8) * r); if (openGround(x, y, comp) && clearOfForeign(x, y, civ)) return [x, y]; }
  for (let r = 0; r <= 16; r += 2) for (let a = 0; a < (r ? 12 : 1); a++) { const x = Math.round(tx + Math.cos(a * Math.PI / 6) * r), y = Math.round(ty + Math.sin(a * Math.PI / 6) * r); if (openGround(x, y, comp)) return [x, y]; }
  return [tx, ty];
}
// a camp outside town K, on the side facing (dx, dy)
function campBy(K, dx = 0, dy = 1) {
  const d = Math.hypot(dx, dy) || 1, r = Math.max(14, (K.walls ? wallRAt(K, Math.atan2(dy, dx)) : 10) + 6);
  return armyCampSpot(Math.round(K.fire.tx + dx / d * r), Math.round(K.fire.ty + dy / d * r), K.comp, K.civ);
}
function setDest(A, tx, ty, kind, ref, radius = 3) {
  const [sx, sy] = armyTile(A);
  if (Math.hypot(sx - tx, sy - ty) <= radius) { A.path = null; A.plan = { kind, ref, tx, ty }; arrive(A); return true; }
  const goal = boxed((x, y) => Math.hypot(x - tx, y - ty) <= radius, tx - radius, ty - radius, tx + radius, ty + radius);
  // the road goes round walled towns, or through the gate of one of the crown's own; never over a wall
  wallMask(A.civ); avoidOn = true; let p = null;
  try { p = findPath(sx, sy, goal, 70000); } finally { avoidOn = false; }
  if (!p) p = findPath(sx, sy, goal, 70000);
  if (!p) return false;
  if (p.length > TRIP_MIN) p = byRoad(sx, sy, p, goal, 2) || p;     // an army marches by the highway where there is one
  const same = A.plan && A.plan.kind === kind && A.plan.ref === ref;   // (the same plan, re-routed: its start date stands)
  A.path = p.map(([x, y]) => [x * T + T / 2, y * T + T / 2]); A.plan = { kind, ref, tx, ty, at: same && A.plan.at !== undefined ? A.plan.at : dayNum() }; A.state = 'march'; A.inFort = null;
  return true;
}
function wallMask(civ) {
  const N = S.W * S.H; if (!avoidMask || avoidMask.length !== N) avoidMask = new Uint32Array(N); avoidId++;
  for (const D of walledTowns()) if (D.walls) for (const s of D.walls.segs) { if (s.t === 'gate' && D.civ === civ) continue; const x = Math.floor(s.x / T), y = Math.floor(s.y / T); if (inB(x, y)) avoidMask[idx(x, y)] = avoidId; }
}
function ownFortresses(civ, comp) { return S.buildings.filter(b => (b.type === 'fortress' || b.type === 'fort') && fortCiv(b) === civ && S.kingdoms[b.k].comp === comp && b.hp > 0); }
// the place in its own land nearest a foe: a fortress if one faces them, else a camp short of the border
function frontierPost(A, foeCivs) {
  const mine = S.kingdoms.filter(K => K.civ === A.civ && K.comp === A.comp && !K.abandoned), foes = S.kingdoms.filter(E => foeCivs.includes(E.civ) && E.comp === A.comp && !E.abandoned);
  if (!mine.length) return null;
  if (!foes.length) { const K = armySeat(A) && armySeat(A).comp === A.comp ? armySeat(A) : mine[0]; return { kind: 'camp', at: campBy(K, 0, 1) }; }
  const dFoe = (x, y) => Math.min(...foes.map(E => Math.hypot(E.fire.tx - x, E.fire.ty - y)));
  const fs = ownFortresses(A.civ, A.comp).sort((a, b) => (dFoe(a.tx, a.ty) + (a.type === 'fortress' ? -20 : 0)) - (dFoe(b.tx, b.ty) + (b.type === 'fortress' ? -20 : 0)));
  if (fs.length && dFoe(fs[0].tx, fs[0].ty) < 150) return { kind: 'fort', F: fs[0], at: [fs[0].tx + (fs[0].w >> 1), fs[0].ty + fs[0].h + 2] };
  const K = mine.sort((a, b) => dFoe(a.fire.tx, a.fire.ty) - dFoe(b.fire.tx, b.fire.ty))[0], E = foes.sort((a, b) => Math.hypot(a.fire.tx - K.fire.tx, a.fire.ty - K.fire.ty) - Math.hypot(b.fire.tx - K.fire.tx, b.fire.ty - K.fire.ty))[0];
  return { kind: 'camp', at: campBy(K, E.fire.tx - K.fire.tx, E.fire.ty - K.fire.ty) };
}
// is the army's current plan still worth holding to? (planArmy: true means leave it be)
function keepPlan(A, enemies, d) {
  const P = A.plan; if (!P || !A.path || !A.path.length || P.at === undefined || dayNum() - P.at >= 3) return false;
  const s = armyStr(A);
  if (enemies.some(X => d(X) < 50 && armyStr(X) > s * 1.5 && !(P.kind === 'hunt' && P.ref === X && s >= armyStr(X) * .75))) return P.kind === 'fort' || P.kind === 'retreat';   // danger: replan, unless already falling back
  if (P.kind === 'hunt') {
    const X = P.ref; if (!X || !liveArmies().includes(X) || X.battle || d(X) > 240 || s < armyStr(X) * .75) return false;
    const [xt, yt] = armyTile(X); if (Math.hypot(xt - P.tx, yt - P.ty) > 14) setDest(A, xt, yt, 'hunt', X, 6);   // follow it if it has moved well off
    return true;
  }
  if (P.kind === 'siege') return !!(P.ref && S.buildings.includes(P.ref) && P.ref.hp > 0 && hostileFort(P.ref, A.civ) && !P.ref.armySiege);
  if (P.kind === 'burn') return !!(P.ref && liveArmies().includes(P.ref) && P.ref.men.length < 6 && !P.ref.inFort && armyAway(P.ref) > 0);
  if (P.kind === 'advance') return !!(P.ref && !P.ref.abandoned && S.kingdoms.includes(P.ref) && warOf(A.civ, P.ref.civ));
  return P.kind === 'fort' || P.kind === 'camp' || P.kind === 'retreat';
}
function planArmy(A) {
  if (A.battle || A.siege || A.men.length < 3) return;
  if (armyAway(A) > A.men.length) return;            // the bulk of it is out on campaign: the camp holds
  const [ax, ay] = armyTile(A), foes = fortFoes(A.civ), d = o => Math.hypot(o.x / T - ax, o.y / T - ay);
  // winter quarters in the north
  if (isWinterAt(ay) && !(A.plan && A.plan.kind === 'quarters')) {
    const K = S.kingdoms.filter(o => o.civ === A.civ && o.comp === A.comp && !o.abandoned).sort((a, b) => Math.hypot(a.fire.tx - ax, a.fire.ty - ay) - Math.hypot(b.fire.tx - ax, b.fire.ty - ay))[0];
    if (K && setDest(A, ...campBy(K, A.x / T - K.fire.tx, A.y / T - K.fire.ty), 'quarters', K)) { if (crownAtWar(A.civ)) log(`Winter closes the roads: ${A.name} goes into winter quarters at ${K.name}.`, false, K); return; }
  }
  if (isWinterAt(ay)) return;
  if (foes.length) {
    const enemies = liveArmies().filter(E => E !== A && foes.includes(E.civ) && E.comp === A.comp && E.men.length >= 4);
    const E = enemies.sort((a, b) => d(a) - d(b))[0];
    // a commander holds to the plan he has set out on: an army that turns about every morning wears its men out on the
    // roads and wins nothing. Only a real danger (a much stronger enemy closing on it) or the plan going void changes it
    if (keepPlan(A, enemies, d)) return;
    // an enemy army in the crown's own country is met in the field unless it is plainly the stronger
    const own = S.kingdoms.filter(K => K.civ === A.civ && K.comp === A.comp && !K.abandoned);
    const intruder = enemies.find(X => own.some(K => Math.hypot(X.x / T - K.fire.tx, X.y / T - K.fire.ty) < 60));
    if (intruder && armyStr(A) >= armyStr(intruder) * .75 && d(intruder) < 220) {
      if (!(A.plan && A.plan.kind === 'hunt' && A.plan.ref === intruder)) log(`${capFirst(A.name)} marches out to meet ${intruder.name}, which has crossed into ${CIV[A.civ].crown}'s lands.`, false, armySeat(A));
      setDest(A, ...armyTile(intruder), 'hunt', intruder, 6); return;
    }
    // an enemy camp left with a handful of men while its army is off on campaign: fall on it and burn it
    const weakCamp = liveArmies().filter(X => X !== A && foes.includes(X.civ) && X.comp === A.comp && !X.inFort && !X.battle && X.state !== 'march' && X.men.length < 6 && armyAway(X) > X.men.length && !(X.campBurnt && S.t - X.campBurnt < 6) && d(X) < 140).sort((a, b) => d(a) - d(b))[0];
    if (weakCamp && A.men.length >= 8 && !(E && E !== weakCamp && d(E) < 40 && armyStr(E) > armyStr(A))) {
      if (!(A.plan && A.plan.kind === 'burn' && A.plan.ref === weakCamp)) log(`${capFirst(A.name)} learns that the camp of ${weakCamp.name} is held by only ${plural(weakCamp.men.length, 'man', 'men')} while its army is away, and marches to burn it.`, false, armySeat(A));
      setDest(A, ...armyTile(weakCamp), 'burn', weakCamp, 5); return;
    }
    const hunting = A.plan && A.plan.kind === 'hunt' && A.plan.ref === E;   // (one already on the enemy's trail keeps after it unless clearly outmatched)
    if (E && armyStr(A) >= armyStr(E) * (hunting ? .75 : 1.05) && d(E) < (hunting ? 220 : 170)) { setDest(A, ...armyTile(E), 'hunt', E, 6); return; }
    if (E && armyStr(A) < armyStr(E) * .8 && d(E) < 90) { const post = frontierPost(A, foes); if (post && post.kind === 'fort') { setDest(A, ...post.at, 'fort', post.F); return; } }
    // a hostile fortress within reach: lay siege
    const hf = FORTS.filter(F => F.progress >= 1 && F.hp > 0 && hostileFort(F, A.civ) && !fortInOpenTown(F) && S.kingdoms[F.k] && S.kingdoms[F.k].comp === A.comp && Math.hypot(F.tx - ax, F.ty - ay) < 150 && !F.armySiege)
      .sort((a, b) => (Math.hypot(a.tx - ax, a.ty - ay) - (a.type === 'fortress' ? 15 : 0)) - (Math.hypot(b.tx - ax, b.ty - ay) - (b.type === 'fortress' ? 15 : 0)))[0];
    if (hf && A.men.length >= 12 && (!E || armyStr(A) >= armyStr(E) * .9)) { setDest(A, hf.tx + (hf.w >> 1), hf.ty + hf.h + 4, 'siege', hf, 4); return; }
    // no enemy army worth fighting near and no fortress to take: carry the war to the enemy. The army advances to a
    // camp a day's march short of the nearest enemy town, and the campaign against it sets out from there
    if (A.men.length >= 10 && (!E || armyStr(A) >= armyStr(E) * .9)) {
      if (A.plan && A.plan.kind === 'advance' && S.kingdoms.includes(A.plan.ref) && foes.includes(A.plan.ref.civ) && !A.plan.ref.abandoned) return;
      const T0 = S.kingdoms.filter(K => foes.includes(K.civ) && K.comp === A.comp && !K.abandoned && !isWinterAt(K.fire.ty)).map(K => [K, Math.hypot(K.fire.tx - ax, K.fire.ty - ay)]).filter(a => a[1] < 260).sort((a, b) => a[1] - b[1])[0];
      if (T0) {
        const [K, dd] = T0, back = Math.min(28, dd * .5), ux = (ax - K.fire.tx) / (dd || 1), uy = (ay - K.fire.ty) / (dd || 1);
        const [vx, vy] = armyCampSpot(Math.round(K.fire.tx + ux * back), Math.round(K.fire.ty + uy * back), A.comp, A.civ);
        if (setDest(A, vx, vy, 'advance', K, 5)) { log(`${capFirst(A.name)} advances into ${CIV[K.civ].crown}'s country, making for ${K.name}.`, false, armySeat(A)); return; }
      }
    }
    const post = frontierPost(A, foes); if (post && !(A.plan && A.plan.kind === post.kind && A.plan.ref === post.F && !A.path)) setDest(A, ...post.at, post.kind, post.F);
    return;
  }
  // peace: hold the frontier facing the most feared neighbour; change station only now and then
  if (A.plan && !['quarters', 'retreat', 'siege', 'hunt'].includes(A.plan.kind) && dayNum() - A.planAt < 6) return;
  const civs = [...new Set(S.kingdoms.filter(K => K.comp === A.comp && K.civ !== A.civ && !K.abandoned && !VOLUNTEERS.has(K.civ)).map(K => K.civ))];
  const feared = civs.sort((a, b) => rivalry(A.civ, b) * (frontier(A.civ, b) + 1) - rivalry(A.civ, a) * (frontier(A.civ, a) + 1))[0];
  const post = frontierPost(A, feared ? [feared] : []); if (!post) return;
  A.planAt = dayNum(); setDest(A, ...post.at, post.kind, post.F);
}
// the campground is cleared of trees for the tents and the drill
function clearCamp(A) {
  const [tx, ty] = armyTile(A);
  for (let y = ty - 4; y <= ty + 5; y++) for (let x = tx - 6; x <= tx + 6; x++) if (inB(x, y) && occ[idx(x, y)] === 1) clearTile(x, y);
}
// the army reaches the end of its march
function arrive(A) {
  const p = A.plan; A.state = 'camp'; A.path = null; A.inFort = null; clearCamp(A);
  if (!p) return;
  if (p.kind === 'fort' && p.ref && S.buildings.includes(p.ref) && fortCiv(p.ref) === A.civ) { A.state = 'fort'; A.inFort = p.ref; }
  else if (p.kind === 'siege' && p.ref && S.buildings.includes(p.ref) && hostileFort(p.ref, A.civ)) beginSiege(A, p.ref);
  else if (p.kind === 'quarters') A.state = 'quarters';
  else if (p.kind === 'burn' && p.ref && liveArmies().includes(p.ref) && !p.ref.inFort && !p.ref.battle && Math.hypot(p.ref.x - A.x, p.ref.y - A.y) < 10 * T) {
    // the camp guard is cut down or taken, and the tents, powder and stores go up in flames
    const X = p.ref, g = X.men.slice(); let slain = 0;
    for (const v of g) { if (Math.random() < .6) { slain++; armyKill(X, v, false); } else { event(v, `was taken when ${A.name} burned the camp of ${X.name}`); armyRelease(X, v, 'peasant'); } }
    burnCamp(X, A, true); A.wins = (A.wins || 0) + 1;
    log(`${capFirst(A.name)} falls on the camp of ${X.name}${g.length ? `, cuts down ${slain} of its ${g.length} guards` : ''} and burns it: tents, powder and stores go up in flames.`, true, armySeat(A));
  }
  else if (p.kind === 'advance' && p.ref) { const w = warOf(A.civ, p.ref.civ); if (w) w.next = Math.min(w.next, 1); }   // in position: the campaign sets out
}

// ---------- battles between armies ----------
function startBattle(A, B) {
  const w = warOf(A.civ, B.civ); if (!w) return;
  const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;
  // a defender in its fortress fights from behind the walls; one outside comes out to meet them
  if (A.inFort && Math.hypot(A.x - B.x, A.y - B.y) > 60) A.inFort = null;
  if (B.inFort && Math.hypot(A.x - B.x, A.y - B.y) > 60) B.inFort = null;
  const ground = battleGround(mx, my), doc = [doctrineOf(A.civ), doctrineOf(B.civ)];
  const bt = { a: A, b: B, t: 0, n0a: A.men.length, n0b: B.men.length, acc: [0, 0], dead: [0, 0], x: mx, y: my, w, where: battlePlace(mx, my), ground, doc, phase: 'approach', mor: [1, 1], fireT: 0, src: [{ guns: 0, fire: 0, horse: 0, pike: 0 }, { guns: 0, fire: 0, horse: 0, pike: 0 }] };
  bt.tac = [chooseTactic(A, B, doc[0], doc[1], ground), chooseTactic(B, A, doc[1], doc[0], ground)];
  A.battle = B.battle = bt; A.path = B.path = null; A.state = B.state = 'battle';
  const desc = (X, cap) => { const c = armyArms(X); return `${cap ? capFirst(X.name) : X.name} (${[c.pike && c.pike + ' pike', c.shot && c.shot + ' shot', c.horse && c.horse + ' horse', X.guns && plural(X.guns, 'gun')].filter(Boolean).join(', ')})`; };
  log(`Battle near ${bt.where}, on ${ground.name}${rainNow() ? ', in the rain' : ''}! ${desc(A, true)} meets ${desc(B)}. ${capFirst(TACTIC_TEXT[bt.tac[0]](A.name))}; ${TACTIC_TEXT[bt.tac[1]](B.name)}.`, true, armySeat(A));
}
function updArmyBattle(bt, dt) {
  const { a: A, b: B } = bt; bt.t += dt;
  const As = liveArmies(); if (!As.includes(A) || !As.includes(B)) { A.battle = B.battle = null; A.state = B.state = 'camp'; return; }
  // the lines close under the guns to musket range; an army that has dug in or holds walls waits to be attacked
  const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || 1;
  const holdA = !!A.inFort || bt.tac[0] === 'entrench', holdB = !!B.inFort || bt.tac[1] === 'entrench';
  if (d > 40) {
    bt.phase = d > 110 ? 'approach' : 'cannonade';
    const s = Math.min((d - 40) / 2, ARMY_SP * (bt.phase === 'cannonade' ? .5 : .8) * dt);
    if (!holdA || holdB) { const k = holdB && !holdA ? 2 : 1; A.x += dx / d * s * k; A.y += dy / d * s * k; }
    if (!holdB || holdA) { const k = holdA && !holdB ? 2 : 1; B.x -= dx / d * s * k; B.y -= dy / d * s * k; }
  } else {
    // musketry first, then the push of pike and the charge; a charging army closes quickly
    if (bt.phase !== 'melee') { bt.phase = 'fire'; bt.fireT += dt; }
    const fireFor = (bt.tac.includes('firefight') || bt.tac.includes('volley') ? 70 : 50) * (bt.tac.includes('charge') ? .6 : 1);   // a long exchange of fire before anyone charges
    if (bt.phase === 'fire' && bt.fireT > fireFor) bt.phase = 'melee';
  }
  if (bt.phase !== 'approach') {
    bt.acc[1] += battleHarm(bt, 0, dt); bt.acc[0] += battleHarm(bt, 1, dt);
    for (const [i, X] of [[0, A], [1, B]]) while (bt.acc[i] >= 1 && X.men.length) {
      bt.acc[i]--; bt.dead[i]++;
      // the guns strike the deep pike squares; the charge falls on the shot; otherwise anyone
      const opp = bt.tac[1 - i], pool = X.men.filter(v => bt.phase === 'melee' && opp === 'charge' ? v.arm === 'shot' || v.arm === 'gun' : bt.phase === 'cannonade' ? v.arm === 'pike' : true);
      armyKill(X, pick(pool.length ? pool : X.men), Math.random() < .4);
      bt.mor[i] -= 2.4 / Math.max(8, i ? bt.n0b : bt.n0a) / bt.doc[i].disc / (X.gen ? 1.2 : 1);
    }
    // a charge that rolls up a flank unnerves the whole line
    if (bt.phase === 'melee') for (const i of [0, 1]) {
      const X = i ? B : A, O = i ? A : B, xo = armyArms(O), xx = armyArms(X);
      if (xo.horse > xx.horse * 1.5 && xo.horse > 4 && bt.ground.horse > .6) bt.mor[i] -= .024 * dt * (xo.horse / Math.max(1, O.men.length)) / bt.doc[i].disc;
    }
  }
  if (inView(bt.x, bt.y, 160)) {
    if (bt.phase !== 'approach' && (A.guns || B.guns) && Math.random() < dt * 1.5) {
      const X = (A.guns && Math.random() < .5) || !B.guns ? A : B, g = (X._guns || [])[0];
      if (g) spawnP('puff', g.x + g.face * 7, g.y - 5, g.face * R(2, 6), R(-8, -3), R(.8, 1.5), [230, 230, 224]); if (Math.random() < .5) Music.boom();
    }
    if ((bt.phase === 'fire' || bt.phase === 'melee') && Math.random() < dt * 8) {
      const X = Math.random() < .5 ? A : B, shots = X.men.filter(v => v.arm === 'shot');
      if (shots.length) { const u = pick(shots)._au; if (u) { spawnP('puff', u.x + u.face * 5, u.y - 9, u.face * R(2, 6), R(-6, -2), R(.5, 1), [236, 236, 230]); u.flash = .15; } }
    }
  }
  const broke = i => (i ? B : A).men.length < 4 || bt.mor[i] < .35;
  if (broke(0) || broke(1) || bt.t > DAY_SEC * .5) endBattle(bt, broke(0) && !broke(1) ? B : broke(1) && !broke(0) ? A : bt.mor[0] >= bt.mor[1] ? A : B);
}
// ---------- burnt camps ----------
// the victors overrun the beaten army's camp and baggage and put it to the torch; a raiding force does the same to a camp
// left with only a few men to guard it. Powder, stores and tents go up; the charred frames stand for a day or so
let burntCamps = [];
function burnCamp(L, W, raid) {
  const n = clamp(Math.ceil((L.men.length + armyAway(L)) / 4), 3, 14), tents = [];
  for (let k = 0; k < n; k++) { const r = Math.floor(k / 7), c = k % 7, side = c < 3 ? c - 3 : c - 2; tents.push([L.x + side * 11 + (r % 2) * 5, L.y - 10 + r * 11]); }
  tents.push([L.x, L.y - 16]);
  burntCamps.push({ tents, t: S.t }); if (burntCamps.length > 12) burntCamps.shift();
  if (L.kit) { L.kit.powder = (L.kit.powder || 0) * .3; if (raid) L.kit.cannon = Math.floor((L.kit.cannon || 0) * .5); }
  L.food = 0; L.campBurnt = S.t;
  for (const [x, y] of tents) for (let q = 0; q < 3; q++) spawnP('smoke', x + R(-4, 4), y - 4, R(-3, 3), R(-10, -4), R(1.5, 3), [90, 84, 78]);
}
function endBattle(bt, W) {
  const L = W === bt.a ? bt.b : bt.a; W.battle = L.battle = null; W.state = L.state = 'camp';
  const wa = armyArms(W), la = armyArms(L), wn = Math.max(1, W.men.length), ln = Math.max(1, L.men.length);
  // the pursuit: the victor's horse cuts down the beaten as they run, unless their own horse covers the retreat
  const cut = L.inFort ? .03 : clamp(R(.05, .1) + .35 * wa.horse / wn * bt.ground.horse - .15 * la.horse / ln, .03, .45);
  const lost = shuffle(L.men.slice()).slice(0, Math.floor(L.men.length * cut));
  let taken = 0, slain = 0;
  for (const v of lost) { if (Math.random() < .4) { taken++; event(v, `was taken prisoner at ${bt.where}, and later ransomed`); armyRelease(L, v, 'peasant'); } else { slain++; armyKill(L, v, false); } }
  // the beaten army's guns are lost, and the muskets of its dead picked up from the field
  const guns = L.inFort || !L.kit ? 0 : Math.floor(L.kit.cannon * R(.5, 1));
  W.kit = W.kit || { muskets: 0, horses: 0, cannon: 0, powder: 0 };
  if (guns) { L.kit.cannon -= guns; W.kit.cannon += guns; }
  W.kit.muskets += (L === bt.a ? bt.dead[0] : bt.dead[1]) * .25;
  // ransoms for the officers taken
  if (taken && treasuryOf(L.civ) && treasuryOf(W.civ)) toCrown(W.civ, crownPay(L.civ, taken * 2), 'ransoms');
  for (const v of W.men) v.vet = (v.vet || 0) + 1;
  W.wins = (W.wins || 0) + 1;
  const w = bt.w, size = bt.n0a + bt.n0b, lDead = (L === bt.a ? bt.dead[0] : bt.dead[1]) + slain;
  if (S.wars.includes(w)) { if (w.wins) w.wins[W.civ] = (w.wins[W.civ] || 0) + 1; scoreBattle(w, W.civ, L.civ, size + guns * 3, { win: W === bt.a ? bt.dead[0] : bt.dead[1], lose: lDead + taken }); }
  // what won the day: whatever did the most harm
  const wi = W === bt.a ? 0 : 1, how = bt.tac[wi], src = bt.src[wi], top = Object.keys(src).sort((a, b) => src[b] - src[a])[0];
  const why = how === 'entrench' ? 'The enemy breaks against its earthworks' : how === 'walls' ? 'The walls hold' : { guns: 'Its guns cut great lanes through the enemy ranks', fire: how === 'volley' ? 'Its volleys tear the enemy ranks apart' : 'Its shot outfights the enemy', horse: 'Its horse rides down the enemy flank', pike: 'Its pikes drive the enemy back' }[top];
  log(`The Battle of ${bt.where} is won by ${W.name}! ${why}, and ${L.name} breaks and flees, leaving ${plural(lDead, 'man', 'men')} killed or wounded${taken ? `, ${taken} taken prisoner` : ''}${guns ? ` and ${plural(guns, 'gun')} taken` : ''}.`, true, armySeat(W));
  if (L.inFort) return;              // beaten back inside its walls
  burnCamp(L, W); log(`${capFirst(W.name)} overruns the camp and baggage of ${L.name} and burns it.`, false, armySeat(W));
  const post = frontierPost(L, fortFoes(L.civ)), home = S.kingdoms.filter(K => K.civ === L.civ && K.comp === L.comp && !K.abandoned).sort((a, b) => Math.hypot(a.fire.tx * T - L.x, a.fire.ty * T - L.y) - Math.hypot(b.fire.tx * T - L.x, b.fire.ty * T - L.y))[0];
  if (post && post.kind === 'fort') setDest(L, ...post.at, 'fort', post.F); else if (home) setDest(L, ...campBy(home, L.x / T - home.fire.tx, L.y / T - home.fire.ty), 'retreat', home);
}

// ---------- sieges of fortresses ----------
function beginSiege(A, F) {
  if (F.armySiege && F.armySiege !== A) return;
  A.siege = F; F.armySiege = A; A.state = 'siege'; A.siegeT = 0;
  const FK = S.kingdoms[F.k];
  log(`${capFirst(A.name)} lays siege to ${F.name}. Trenches are dug and the guns brought up against its bastions.`, true, FK);
}
function updArmySiege(A, dt) {
  const F = A.siege;
  if (!F || !S.buildings.includes(F) || F.hp <= 0 && fortCiv(F) === A.civ || !hostileFort(F, A.civ)) { if (F) F.armySiege = null; A.siege = null; A.state = 'camp'; return; }
  A.siegeT += dt;
  const K = armySeat(A), gun = K && has(K, 'gun'), FK = S.kingdoms[F.k], big = F.type === 'fortress';
  // the defenders: the fortress's guns, and any army inside
  const inside = liveArmies().find(o => o.inFort === F && o.civ === fortCiv(F) && !o.battle);
  if (inside && armyStr(inside) > armyStr(A) * 1.2) { startBattle(inside, A); return; }       // a sally
  F.hp -= (A.men.length * .03 + (A.guns || 0) * .6) * (gun ? 1.3 : 1) * (A.gen ? 1.6 : 1) * (A.powderShort ? .4 : 1) / (inside ? 1.5 : 1) * dt;   // the siege train does the work
  A.sAcc = (A.sAcc || 0) + .02 * (big ? 1.5 : 1) * (FK && has(FK, 'gun') ? 1.3 : 1) * (1 + (inside ? inside.men.length : 0) / 20) * dt;
  while (A.sAcc >= 1 && A.men.length) { A.sAcc--; armyKill(A, pick(A.men), Math.random() < .5); }
  const [cx, cy] = fortCentre(F);
  if (inView(cx, cy, 120) && Math.random() < dt * 3) { spawnP('puff', cx + R(-20, 20), cy + R(-14, 8), R(-8, 8), R(-10, 0), R(.5, 1), [200, 190, 170]); if (Math.random() < .2) Music.boom(); }
  if (A.men.length < 6) { log(`${capFirst(A.name)} is bled white before ${F.name}, and raises the siege.`, true, FK); F.armySiege = null; A.siege = null; A.state = 'camp'; planArmy(A); return; }
  if (isWinterAt(Math.floor(A.y / T)) && A.siegeT > 30) { log(`Winter comes and ${A.name} raises the siege of ${F.name}.`, false, FK); F.armySiege = null; A.siege = null; A.state = 'camp'; planArmy(A); return; }
  if (F.hp > 0) return;
  // the breach is stormed
  const near = S.kingdoms.filter(o => o.civ === A.civ && o.comp === FK.comp && !o.abandoned).sort((a, b) => Math.hypot(a.fire.tx - F.tx, a.fire.ty - F.ty) - Math.hypot(b.fire.tx - F.tx, b.fire.ty - F.ty))[0] || armySeat(A);
  if (inside) { for (const v of shuffle(inside.men.slice()).slice(0, Math.ceil(inside.men.length * .5))) armyKill(inside, v); inside.inFort = null; inside.state = 'camp'; planArmy(inside); }
  const was = F.name;
  F.k = near.id; F.hp = BT[F.type].hp * .3; F.armySiege = null; F.name = fortNameFor(A.civ, near.name); A.siege = null; A.state = 'camp'; A.wins++;
  territorySoon();
  const w = warOf(A.civ, FK.civ); if (w) scoreBattle(w, A.civ, FK.civ, big ? 40 : 20, null);
  log(`${capFirst(was)} has fallen! ${capFirst(A.name)} storms the breach, and the ${CV(near).adj} flag flies over the fortress, renamed ${F.name}.`, true, near);
}

// ---------- the frontier fortresses ----------
// how shut in a spot is by sea and mountain: a pass or a neck of land scores high
function narrowness(x, y) {
  let n = 0, b = 0;
  for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) { if (dx * dx + dy * dy > 49) continue; n++; const tx = x + dx, ty = y + dy; if (!inB(tx, ty)) { b++; continue; } const t = tile[idx(tx, ty)]; if (t < 2 || t === 5) b++; }
  return b / n;
}
function strategicSite(civ, foeCivs) {
  const mine = S.kingdoms.filter(K => K.civ === civ && !K.abandoned), pairs = [];
  for (const K of mine) for (const E of S.kingdoms) {
    if (!foeCivs.includes(E.civ) || E.comp !== K.comp || E.abandoned) continue;
    const d = Math.hypot(E.fire.tx - K.fire.tx, E.fire.ty - K.fire.ty); if (d < 28 || d > 190) continue;
    pairs.push([d, K, E]);
  }
  pairs.sort((a, b) => a[0] - b[0]);
  const forts = S.buildings.filter(b => b.type === 'fort' || b.type === 'fortress');
  let best = null;
  for (const [, K, E] of pairs.slice(0, 4)) {
    const path = findPath(K.fire.tx, K.fire.ty, boxed((x, y) => Math.hypot(x - E.fire.tx, y - E.fire.ty) < 5, E.fire.tx - 5, E.fire.ty - 5, E.fire.tx + 5, E.fire.ty + 5), 50000);
    if (!path) continue;
    let border = path.length; for (let i = 0; i < path.length; i++) { const o = owner[idx(...path[i])]; if (!(o >= 0 && S.kingdoms[o] && S.kingdoms[o].civ === civ)) { border = i; break; } }
    for (let i = 0; i < border - 3; i += 2) {
      const [x, y] = path[i];
      if (S.kingdoms.some(o => !o.abandoned && Math.hypot(o.fire.tx - x, o.fire.ty - y) < 15)) continue;     // not beside a town
      if (forts.some(f => Math.hypot(f.tx - x, f.ty - y) < 26)) continue;
      const nw = narrowness(x, y), pass = tile[idx(x, y)] === 4, sc = nw * 12 + (pass ? 3 : 0) + (1 - (border - i) / Math.max(12, border)) * 5;
      if (!best || sc > best.sc) best = { sc, x, y, K, E, nw, pass };
    }
  }
  return best;
}
function fortressesDaily() {
  const crowns = [...new Set(liveArmies().map(A => A.civ))];
  for (const civ of shuffle(crowns)) {
    const C = treasuryOf(civ); if (!C) continue;
    const mine = S.kingdoms.filter(K => K.civ === civ && !K.abandoned), have = S.buildings.filter(b => b.type === 'fortress' && fortCiv(b) === civ).length;
    if (have >= Math.min(4, 1 + Math.floor(mine.length / 4))) continue;
    const civs = [...new Set(S.kingdoms.filter(E => !E.abandoned && E.civ !== civ && !VOLUNTEERS.has(E.civ)).map(E => E.civ))];
    const foes = civs.filter(o => warOf(civ, o) || (frontier(civ, o) > 0 && rivalry(civ, o) >= 1.2));
    if (!foes.length || Math.random() > (foes.some(o => warOf(civ, o)) ? .25 : .1)) continue;
    const cost = 110, atWar = foes.some(o => warOf(civ, o)); if (atWar ? C.chest + creditRoom(civ) < cost : peaceBudget(civ) < cost) continue;   // a fortress in peacetime is built from savings
    const site = strategicSite(civ, foes); if (!site) continue;
    const spot = clearSpot(site.x - 2, site.y - 2, 5); if (!spot) continue;
    const o = owner[idx(spot[0], spot[1])], holder = o >= 0 && S.kingdoms[o] && S.kingdoms[o].civ === civ ? S.kingdoms[o] : site.K;
    if (crownPay(civ, cost) < cost * .9) continue;
    // stone and timber from the towns of the province, as far as they have it
    let wood = 90, stone = 120;
    for (const K of mine.filter(K => K.comp === holder.comp).sort((a, b) => b.stone - a.stone)) { const s = Math.min(stone, K.stone * .4), w = Math.min(wood, K.wood * .4); K.stone -= s; K.wood -= w; stone -= s; wood -= w; }
    const b = addBuilding(holder, 'fortress', spot[0], spot[1], 0, { name: fortNameFor(civ, holder.name), slow: 1 + (stone + wood) / 140 });
    // never plug the only road: if no way through remains, the works are given up at once
    if (!findPath(site.K.fire.tx, site.K.fire.ty, boxed((x, y) => Math.hypot(x - site.E.fire.tx, y - site.E.fire.ty) < 5, site.E.fire.tx - 5, site.E.fire.ty - 5, site.E.fire.tx + 5, site.E.fire.ty + 5), 50000)) {
      setOcc(b, 0); S.buildings.splice(S.buildings.indexOf(b), 1); continue;
    }
    const where = site.pass ? 'the mountain pass' : site.nw > .4 ? 'the neck of land' : 'the road';
    log(`${capFirst(crownName(civ))} begins the great fortress of ${b.name}, to hold ${where} between ${site.K.name} and ${site.E.name}.`, true, holder);
    return;
  }
}

// ---------- the daily round ----------
function armiesDaily() {
  const As = liveArmies();
  // crowns raise the armies their strength allows
  const keys = new Set(); for (const K of S.kingdoms) if (!K.abandoned && treasuryOf(K.civ) && !VOLUNTEERS.has(K.civ)) keys.add(K.civ + '|' + K.comp);
  for (const key of keys) {
    const [civ, c] = key.split('|'), comp = +c, { n } = armySlots(civ, comp), have = As.filter(A => A.civ === civ && A.comp === comp);
    if (have.length < n && Math.random() < .5) { const A = raiseArmy(civ, comp); if (A) { recruitArmy(A, armyWant(A)); if (A.men.length >= 6) log(`${capFirst(crownName(civ))} raises ${A.name}: ${plural(A.men.length, CV(armySeat(A)).soldier)} gather under its standards.`, false, armySeat(A)); } }
  }
  for (const A of As.slice()) {
    // men whose town has changed hands are found a new home in the realm
    const towns = S.kingdoms.filter(K => K.civ === A.civ && K.comp === A.comp && !K.abandoned);
    if (!towns.length) { disband(A); continue; }
    if (!armySlots(A.civ, A.comp).n && !A.battle && !A.siege && !armyAway(A)) { disband(A); continue; }   // no army is kept here: the men go home to their garrisons
    for (const v of A.men) if (!S.kingdoms[v.k] || S.kingdoms[v.k].civ !== A.civ || S.kingdoms[v.k].abandoned) v.k = towns[0].id;
    // companies whose war is over are paid off and march away (campaign.js removes them once they are back in town)
    for (const v of A.men.filter(v => v.merc && !S.wars.some(w => w.id === v.mercWar))) armyRelease(A, v);
    // veterans past fifty go home
    for (const v of A.men.filter(v => age(v) >= 50)) { event(v, `left ${A.name} after long service`); armyRelease(A, v, 'peasant'); }
    if (!A.battle) {
      const want = armyWant(A);
      if (A.men.length < want) recruitArmy(A, want);
      else if (A.men.length > want + 2 && !crownAtWar(A.civ)) for (const v of A.men.slice(want, want + 6)) armyRelease(A, v);
    }
    payArmy(A); feedArmy(A); equipArmy(A); campFever(A);
    A.gen = !!genOf(A.civ) && As.filter(o => o.civ === A.civ).sort((a, b) => b.men.length - a.men.length)[0] === A;
    if (A.men.length < 3 && !armyAway(A) && !A.battle && dayNum() - A.made > 4) { disband(A); continue; }
    planArmy(A);
  }
  safely(fortressesDaily); safely(doctrineNews);
}
function disband(A) {
  if (A.battle) { const O = A.battle.a === A ? A.battle.b : A.battle.a; O.battle = null; O.state = 'camp'; A.battle = null; }
  for (const v of A.men.slice()) armyRelease(A, v);
  if (A.siege) A.siege.armySiege = null;
  const i = liveArmies().indexOf(A); if (i >= 0) liveArmies().splice(i, 1);
}

// ---------- every frame ----------
let armyScanT = 0;
function updArmies(dt) {
  const As = liveArmies(); if (!As.length) return;
  for (const A of As) {
    if (A.battle) { if (A.battle.a === A || !As.includes(A.battle.a)) updArmyBattle(A.battle, dt); continue; }
    if (A.siege) { updArmySiege(A, dt); continue; }
    if (A.path && A.path.length) {
      let dist = ARMY_SP * dt * (isWinterAt(Math.floor(A.y / T)) ? .7 : 1) * fortSlow(A.x, A.y, A.civ) * (A.gen ? 1.2 : 1) * offRoadMul(A.x, A.y);
      while (dist > 0 && A.path.length) { const [px, py] = A.path[0], dx = px - A.x, dy = py - A.y, d = Math.hypot(dx, dy); if (d <= dist) { A.x = px; A.y = py; A.path.shift(); dist -= d; trailPush(A); } else { A.x += dx / d * dist; A.y += dy / d * dist; dist = 0; } }
      trailPush(A);
      // an enemy fortress bars the road: it must be taken before the army goes on
      const F = FORTS.find(f => f.progress >= 1 && f.hp > 0 && hostileFort(f, A.civ) && Math.hypot(fortCentre(f)[0] - A.x, fortCentre(f)[1] - A.y) < (fortR(f) - 2) * T);
      if (F && !F.armySiege && A.men.length >= 8 && !isWinterAt(Math.floor(A.y / T))) { A.path = null; beginSiege(A, F); continue; }
      if (F && (A.men.length < 8 || isWinterAt(Math.floor(A.y / T)))) { A.path = null; A.state = 'camp'; A.plan = null; continue; }
      if (!A.path.length) arrive(A);
    }
  }
  // armies that come within a few miles of an enemy army at war join battle
  armyScanT -= dt; if (armyScanT > 0) return; armyScanT = 1;
  for (let i = 0; i < As.length; i++) for (let j = i + 1; j < As.length; j++) {
    const A = As[i], B = As[j];
    if (A.battle || B.battle || A.inFort || B.inFort || A.comp !== B.comp || A.men.length < 4 || B.men.length < 4 || !warOf(A.civ, B.civ)) continue;   // an army behind walls must be besieged
    if (Math.hypot(A.x - B.x, A.y - B.y) < 10 * T) startBattle(A, B);
  }
}

// ---------- drawing ----------
// the road behind the head of the column, kept as points at least 3 pixels apart, long enough for the whole column
function trailPush(A) {
  const t0 = A.trail[0]; if (t0 && Math.hypot(t0[0] - A.x, t0[1] - A.y) < 3) return;
  A.trail.unshift([A.x, A.y]);
  let len = 0, keep = A.trail.length; const need = colLength(A) + 40;
  for (let k = 1; k < A.trail.length; k++) { len += Math.hypot(A.trail[k][0] - A.trail[k - 1][0], A.trail[k][1] - A.trail[k - 1][1]); if (len > need) { keep = k + 1; break; } }
  A.trail.length = keep;
}
const COL_FILES = 3, COL_RANK = 5, COL_FILE = 4;
const colLength = A => Math.ceil(A.men.length / COL_FILES) * COL_RANK + 8 + (A.guns || 0) * 13;
// a point s pixels back along the road, with the way the road runs there; past the end of the road the column
// forms up straight behind its last bend
function trailAt(A, s) {
  const tr = A.trail; let px = A.x, py = A.y, hx = 0, hy = 0;
  for (let k = 0; k < tr.length; k++) {
    const [qx, qy] = tr[k], dx = qx - px, dy = qy - py, d = Math.hypot(dx, dy);
    if (d > .01) { hx = -dx / d; hy = -dy / d; if (s <= d) return [px + dx / d * s, py + dy / d * s, hx, hy]; s -= d; }
    px = qx; py = qy;
  }
  if (!hx && !hy) { const p = A.path && A.path[0]; if (p) { const d = Math.hypot(p[0] - A.x, p[1] - A.y) || 1; hx = (p[0] - A.x) / d; hy = (p[1] - A.y) / d; } else hx = 1; }
  return [px - hx * s, py - hy * s, hx, hy];
}
// a man's place in the column of march: three files, the horse leading as a vanguard, then the shot, the pike
// and the gun crews, each man keeping his rank and file
function marchSlot(A, i) {
  const rank = Math.floor(i / COL_FILES), file = (i % COL_FILES) - (COL_FILES - 1) / 2;
  const [x, y, hx, hy] = trailAt(A, 3 + rank * COL_RANK);
  return [x - hy * file * COL_FILE, y + hx * file * COL_FILE, hx < -.15 ? -1 : hx > .15 ? 1 : (A._face || 1), false];
}
function armyUnit(A, v) {
  // a man new to the ranks starts from where he stood (a villager pressed in the street marches to his place in the
  // line; one taken in a town out of sight is simply in his place when the army is next seen)
  let u = v._au;
  if (!u) { const at = v.x !== undefined && v.y !== undefined; u = v._au = { v, k: v.k, x: at ? v.x : A.x, y: at ? v.y : A.y, face: 1, step: 0, anim: 0, state: 'march', path: [], fightT: 0, routed: false, hp: v.hp, skin: v.skin, hair: v.hair }; u._walkIn = at && inCamView(v.x, v.y); }
  u.k = v.k; return u;
}
// where a man stands: in battle, the pike square in the centre with sleeves of shot on either side, the horse
// on the wings and the guns before the line; on the march, the horse ahead and the guns behind; in camp, at drill
function armySlot(A, i, n, night, arm, gi, gn) {
  if (A.battle) {
    const bt = A.battle, O = bt.a === A ? bt.b : bt.a, dx = O.x - A.x, dy = O.y - A.y, d = Math.hypot(dx, dy) || 1, fx = dx / d, fy = dy / d;
    const side = (l, f) => [A.x - fy * l + fx * f, A.y + fx * l + fy * f, fx >= 0 ? 1 : -1];
    // one rank, shoulder to shoulder, parallel to the enemy's: the guns a few paces in front of it
    if (arm !== 'gun') return [...side((i - (n - 1) / 2) * 3.5, bt.phase === 'melee' ? 8 : 0), true];
    const c = A._lay, pw = Math.max(3, Math.ceil(Math.sqrt(c.pike * 1.6))), pikeW = pw * 3.5, melee = bt.phase === 'melee';
    if (arm === 'pike') { const col = gi % pw, row = Math.floor(gi / pw); return [...side((col - (pw - 1) / 2) * 3.5, -row * 3.5 + (melee ? 6 : 0)), row === 0]; }
    if (arm === 'shot') { const l = gi % 2 ? 1 : -1, k = gi >> 1, cols = Math.max(2, Math.ceil(gn / 6)), col = k % cols, row = Math.floor(k / cols); return [...side(l * (pikeW / 2 + 4 + col * 4), -row * 4 + 3 + (melee ? 2 : 0)), true]; }
    if (arm === 'horse') { const l = gi % 2 ? 1 : -1, k = gi >> 1, col = k % 4, row = Math.floor(k / 4), sw = Math.ceil(c.shot / 2 / Math.max(2, Math.ceil(c.shot / 6))) * 4; const charge = melee && bt.tac[bt.a === A ? 0 : 1] === 'charge' ? 22 : melee ? 8 : 0; return [...side(l * (pikeW / 2 + 10 + Math.max(sw, 8) + col * 6), -row * 6 + charge), true]; }
    const g = Math.floor(gi / 2), gw = Math.max(1, A.guns || 1); return [...side((g - (gw - 1) / 2) * 12 + (gi % 2 ? 3 : -3), 12 - (gi % 2) * 2), true];
  }
  if (A.siege) {
    const [cx, cy] = fortCentre(A.siege), r = A.siege.w * T / 2 + 22 + (i % 3) * 5, a = i / n * Math.PI * 2 + (i % 3) * .1;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r * .75, Math.cos(a) > 0 ? -1 : 1, true];
  }
  if (A.state === 'march') return marchSlot(A, i);
  // (a fifth element marks a place the man goes in at: he walks to the door and is then indoors, out of sight)
  if (A.inFort) { const F = A.inFort; return [(F.tx + F.w / 2) * T + ((i % 5) - 2), (F.ty + F.h) * T + 1, 1, false, true]; }   // into the fort, by its gate
  if (night && i >= 4) {                     // to bed: each man to the flap of his own tent
    const n = clamp(Math.ceil((A.men.length + armyAway(A)) / 4), 3, 14), k = i % n, r = Math.floor(k / 7), c = k % 7, side = c < 3 ? c - 3 : c - 2;
    return [A.x + side * 11 + (r % 2) * 5, A.y - 10 + r * 11 + 2, 1, false, true];
  }
  if (arm === 'horse') return [A.x + 34 + Math.floor(gi / 4) * 8, A.y - 8 + (gi % 4) * 6, -1, false];   // the horse lines
  if (arm === 'gun') return [A.x - 30 - Math.floor(gi / 2) * 12 + (gi % 2) * 4, A.y + 12 + (gi % 2) * 3, 1, false];   // the gun park
  return [A.x - 22 + (i % 10) * 4.5, A.y + 26 + Math.floor(i / 10) * 5, 1, false];
}
// the guns of the train: before the line in battle, parked by the camp, at the tail of the column on the march
function armyGuns(A, night) {
  const out = []; if (!A.guns || A.inFort) return out;
  const crews = A.men.filter(v => v.arm === 'gun');
  for (let g = 0; g < A.guns; g++) {
    const v = crews[g * 2], u = v && v._au; let x, y, face;
    if (A.battle) { if (!u) continue; x = u.x + u.face * 6; y = u.y + 1; face = u.face; }
    else if (A.siege) { const [cx, cy] = fortCentre(A.siege), a = g / A.guns * Math.PI * 2 + .4, r = A.siege.w * T / 2 + 34; x = cx + Math.cos(a) * r; y = cy + Math.sin(a) * r * .75; face = Math.cos(a) > 0 ? -1 : 1; }
    else if (A.state === 'march') { const t = trailAt(A, 3 + Math.ceil(A.men.length / COL_FILES) * COL_RANK + 6 + g * 13); x = t[0]; y = t[1] + 1; face = t[2] < -.15 ? -1 : t[2] > .15 ? 1 : (A._face || 1); }
    else { x = A.x - 26 - g * 12; y = A.y + 13; face = 1; }
    const o = { A, kind: 'gun', x, y, face, recoil: 0 }; out.push(o);
  }
  if (A.battle) {
    const bt = A.battle; A._gunT = (A._gunT || 0) - 1 / 30;
    if (bt.phase !== 'approach' && A._gunT <= 0 && out.length) { const o = pick(out); o.recoil = 1; A._recoilG = out.indexOf(o); A._recoilT = .3; A._gunT = R(.6, 1.6); spawnP('puff', o.x + o.face * 8, o.y - 5, o.face * R(4, 10), R(-6, -2), R(.9, 1.6), [232, 232, 226]); if (inView(o.x, o.y, 60) && Math.random() < .4) Music.boom(); }
    if (A._recoilT > 0) { A._recoilT -= 1 / 30; if (out[A._recoilG]) out[A._recoilG].recoil = A._recoilT / .3; }
  }
  A._guns = out;
  return out;
}
function armyTents(A) {
  if (A.state === 'march' || A.battle || A.inFort) return [];
  if (A.campBurnt && S.t - A.campBurnt < 1.5 && burntCamps.some(c => c.t === A.campBurnt && Math.hypot(c.tents[0][0] - A.x, c.tents[0][1] - A.y) < 60)) return [];   // its tents are the burnt ones there
  const n = clamp(Math.ceil((A.men.length + armyAway(A)) / 4), 3, 14), out = [{ A, kind: 'pavilion', x: A.x, y: A.y - 16 }];
  for (let k = 0; k < n; k++) { const r = Math.floor(k / 7), c = k % 7, side = c < 3 ? c - 3 : c - 2; out.push({ A, kind: 'tent', x: A.x + side * 11 + (r % 2) * 5, y: A.y - 10 + r * 11 }); }
  out.push({ A, kind: 'fire', x: A.x + 2, y: A.y + 7 });
  return out;
}
let armyCam = null;
function armyRender(list, vis) {
  const night = hour() < 5.5 || hour() > 21.5;
  // did the view itself jump (a click on the map, a zoom)? then whatever is in it was there all along
  const camJump = !armyCam || armyCam.s !== SCALE || Math.hypot(cam.x - armyCam.x, cam.y - armyCam.y) > Math.max(VW, VH) * .3, pc = armyCam; armyCam = { x: cam.x, y: cam.y, s: SCALE, vw: VW, vh: VH };
  // was this spot on screen last frame? (a place the view has just scrolled onto was not)
  const shownBefore = (x, y) => !!pc && x > pc.x && x < pc.x + pc.vw && y > pc.y && y < pc.y + pc.vh;
  // the charred frames of burnt camps, smoking for a while
  burntCamps = burntCamps.filter(c => S.t - c.t < 1.5 && c.t <= S.t);
  for (const c of burntCamps) for (const [x, y] of c.tents) if (inCamView(x, y, 30)) list.push([y + 4, 11, { kind: 'burnt', x, y, c }]);
  for (const A of liveArmies()) {
    const dsim = A._rt !== undefined && S.t >= A._rt ? Math.min((S.t - A._rt) * DAY_SEC, 5) : 0; A._rt = S.t;
    const spread = A.state === 'march' ? A.men.length * 2.5 + 30 : 80;
    // in sight, or near enough to come into it: the whole length of a column on the march, not only its head, so its
    // men are in their places before any of them can be seen
    const near = (x, y) => inCamView(x, y, 90), tail = A.state === 'march' && A.men.length ? marchSlot(A, A.men.length - 1) : null, mid = A.state === 'march' && A.men.length > 2 ? marchSlot(A, A.men.length >> 1) : null;
    if (!near(A.x, A.y) && !near(A.x - spread, A.y) && !near(A.x + spread, A.y) && !(tail && near(tail[0], tail[1])) && !(mid && near(mid[0], mid[1])) && !(A.siege && near(...fortCentre(A.siege)))) { A.seen = false; continue; }
    for (const t of armyTents(A)) list.push([t.y + 4, 11, t]);
    if (A.state === 'march') { const h = trailAt(A, 0); if (Math.abs(h[2]) > .15) A._face = h[2] > 0 ? 1 : -1; }
    const n = A.men.length, lay = A._lay = { horse: 0, shot: 0, pike: 0, gun: 0 }, gi = { horse: 0, shot: 0, pike: 0, gun: 0 };
    for (const v of A.men) lay[v.arm || 'pike']++;
    for (let i = 0; i < n; i++) {
      const v = A.men[i], arm = v.arm || 'pike', u = armyUnit(A, v), s = armySlot(A, i, n, night, arm, gi[arm]++, lay[arm]); if (!s) continue;
      u.arm = arm; u.melee = !!(A.battle && A.battle.phase === 'melee');
      if (A.battle) { const O = A.battle.a === A ? A.battle.b : A.battle.a, dd = Math.hypot(O.x - A.x, O.y - A.y) || 1; u.dir = [(O.x - A.x) / dd, (O.y - A.y) / dd]; } if (u.flash > 0) u.flash -= 1 / 30;
      if (!A.seen && !u._walkIn) {
        // an army come into sight: men whose place is out of view, or all of them if the view jumped, are simply in
        // their places; the rest march into view from its edge, not out of thin air
        if (camJump || !inCamView(s[0], s[1], 0) || !shownBefore(s[0], s[1])) { u.x = s[0]; u.y = s[1]; }
        else if (inCamView(u.x, u.y, 0)) { const l = s[0] - cam.x, r = cam.x + VW - s[0], t = s[1] - cam.y, b = cam.y + VH - s[1], m = Math.min(l, r, t, b); if (m === l) { u.x = cam.x - 10; u.y = s[1]; } else if (m === r) { u.x = cam.x + VW + 10; u.y = s[1]; } else if (m === t) { u.x = s[0]; u.y = cam.y - 4; } else { u.x = s[0]; u.y = cam.y + VH + 20; } u._walkIn = true; }
        else u._walkIn = true;
      }
      const dx = s[0] - u.x, dy = s[1] - u.y, d = Math.hypot(dx, dy), inStep = A.state === 'march' && d < 6, mv = Math.min(d, ARMY_SP * (inStep ? 2.2 : 1.8) * dsim + .04);   // (in step, or closing up: never faster than a quick march)
      if (d > 300 && !inCamView(u.x, u.y) && !inCamView(s[0], s[1])) { u.x = s[0]; u.y = s[1]; }   /* (set in his place only out of sight) */ else if (d > .05) { u.x += dx / d * mv; u.y += dy / d * mv; u.step += mv; if (!inStep) u.face = dx > .2 ? 1 : dx < -.2 ? -1 : u.face; }
      const walking = inStep ? A.path && A.path.length && speed > 0 : d > 1;
      u.state = walking ? 'march' : 'idle'; u.path = walking ? [1] : [];
      if (d <= 1 || inStep) { u.face = s[2]; u._walkIn = false; }
      u.fightT = s[3] && (A.battle || A.siege) ? 1 : 0; u.anim += 1 / 30; u.isGen = A.gen && i === 0;
      // at the door of his tent (or the fort): he goes in, and is not drawn until he comes out again by it
      if (s[4] && Math.hypot(s[0] - u.x, s[1] - u.y) <= 1.2) { u._inTent = true; continue; }
      u._inTent = u._inTent === true ? 'out' : false;   // (the frame he steps out, the guard knows he came by a door)
      list.push([u.y, 6, u]);
    }
    for (const g of armyGuns(A, night)) list.push([g.y, 11, g]);
    A.seen = true;
  }
}
function drawArmyBit(o, time) {
  if (o.kind === 'burnt') {
    // a burnt tent: the blackened poles and ridge, a ring of ash, embers and smoke while it is fresh
    const X = Math.round(o.x), Y = Math.round(o.y), age = S.t - o.c.t;
    fill(X - 6, Y, 13, 2, 'rgba(40,34,30,.55)'); fill(X - 4, Y - 1, 9, 1, '#4a4038');
    for (let r = 0; r < 6; r += 2) { fill(X - r, Y - 6 + r, 1, 1, '#2a221c'); fill(X + r, Y - 6 + r, 1, 1, '#2a221c'); }
    fill(X, Y - 7, 1, 7, '#2a221c');
    if (age < .5) { const fl = Math.floor(time * 7 + o.x) % 2; fill(X - 2, Y - 2 - fl, 2, 2 + fl, '#ff8a2a'); fill(X + 1, Y - 3 + fl, 2, 2, '#ffb040'); if (dark > .1) { emissive.push([X - 2, Y - 4, 4, 4, '#ff9a3a']); lights.push([X, Y - 2, 18, .7]); } }
    if (Math.random() < (age < .5 ? .08 : .02)) spawnP('smoke', X + R(-3, 3), Y - 5, R(-2, 2), R(-8, -4), R(1.5, 3), [110, 104, 98]);
    return;
  }
  const A = o.A, K = armySeat(A) || S.kingdoms[A.men[0] ? A.men[0].k : 0], X = Math.round(o.x), Y = Math.round(o.y);
  if (o.kind === 'gun') return drawFieldGun(X, Y, o.face, o.recoil);
  if (o.kind === 'fire') {
    const nt = dark > .1; fill(X - 2, Y, 5, 1, '#3a2a1c'); fill(X - 1, Y - 1, 3, 1, '#5a3a22');
    if (nt || Math.sin(time * 3) > -2) { const fl = Math.floor(time * 8) % 2; fill(X - 1, Y - 3 - fl, 3, 2 + fl, '#ff9a3a'); fill(X, Y - 4 - fl, 1, 1, '#ffd060'); if (nt) { emissive.push([X - 1, Y - 4, 3, 3, '#ffb050']); lights.push([X, Y - 2, 22, .9]); } }
    if (Math.random() < .05) spawnP('smoke', X, Y - 5, R(-2, 2), R(-8, -4), R(1.5, 3), [150, 150, 150]);
    return;
  }
  const cv = [230, 222, 198], sh = mul(cv, .78);
  if (o.kind === 'tent') {
    // a ridge tent of sailcloth, seen end-on: lit flank, shaded flank, an open flap
    fill(X - 5, Y + 1, 12, 2, 'rgba(0,0,0,.22)');
    for (let r = 0; r < 7; r++) { fill(X - r, Y - 6 + r, r, 1, rgb(mix(cv, [255, 255, 255], .15))); fill(X, Y - 6 + r, r + 1, 1, rgb(sh)); fill(X - r - 1, Y - 6 + r, 1, 1, '#7a6c56'); fill(X + r + 1, Y - 6 + r, 1, 1, '#6a5c48'); }
    fill(X - 1, Y - 2, 3, 3, '#3a3026'); fill(X, Y - 3, 1, 1, '#3a3026');
    fill(X, Y - 8, 1, 2, '#5a4030'); fill(X + 1, Y - 8, 2, 1, rgb(K ? K.banner : [200, 40, 40]));
    return;
  }
  // the commander's pavilion, striped in the crown's colours, the standard before it
  const b1 = K ? K.banner : [200, 40, 40], b2 = (K && CV(K).banner2) || [240, 240, 230];
  fill(X - 7, Y + 2, 15, 1, 'rgba(0,0,0,.22)');
  for (let r = 0; r < 4; r++) fill(X - 2 - r * 2, Y - 6 + r, 5 + r * 4, 1, rgb(r % 2 ? b1 : b2));
  for (let c = -6; c <= 6; c += 2) fill(X + c, Y - 2, 2, 4, rgb((c / 2) % 2 ? b1 : cv)); fill(X - 6, Y - 2, 13, 1, rgb(mul(b1, .8)));
  fill(X - 1, Y, 3, 2, '#2a221c');
  if (K) flagPole(X + 10, Y - 14, 16, time, K, 7);
}
// the bastioned fortress: a five-pointed star of low, thick ramparts behind a ditch and a sloping glacis
function polyFill(p, col) {
  let y0 = 1e9, y1 = -1e9; for (const [, y] of p) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  for (let y = Math.ceil(y0); y <= Math.floor(y1); y++) {
    const xs = [];
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i], [xj, yj] = p[j]; if ((yi > y) !== (yj > y)) xs.push(xi + (y - yi) * (xj - xi) / (yj - yi)); }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) { const a = Math.round(xs[k]), b = Math.round(xs[k + 1]); if (b > a) fill(a, y, b - a, 1, col); }
  }
}
function drawFortress(b, time) {
  const K = kOf(b), C = CV(K), x0 = b.tx * T, y0 = b.ty * T, cx = x0 + 20, cy = y0 + 21, hurt = b.hp < BT.fortress.hp * .45;
  const st = C.stone || [168, 160, 148], lt = rgb(mix(st, [255, 255, 255], .28)), md = rgb(st), dk = rgb(mul(st, .66));
  const star = (R1, R0, sy, oy = 0) => { const p = []; for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? R0 : R1; p.push([cx + Math.cos(a) * r, cy + oy + Math.sin(a) * r * sy]); } return p; };
  // the glacis and the ditch
  for (let dy = -19; dy <= 19; dy++) { const hw = Math.round(25 * Math.sqrt(1 - (dy / 19.5) ** 2)); fill(cx - hw, cy + dy, hw * 2, 1, dy > 14 ? '#68764a' : '#7c8a52'); }
  polyFill(star(23, 15, .8), '#5a6a62'); polyFill(star(22, 14, .8, 1), '#46606a');
  // the rampart's outer face, then its top, then the earthen walk behind the parapet
  polyFill(star(19, 11, .78, 3), dk); polyFill(star(19, 11, .78), md); polyFill(star(17.5, 10, .78), lt); polyFill(star(15.5, 8.5, .78), '#9c8c66');
  // within: the parade ground, the barracks, the chapel and the magazine
  fill(cx - 6, cy - 4, 12, 8, '#b0a07a');
  fill(cx - 6, cy - 6, 7, 3, rgb(C.roofs[0])); fill(cx - 6, cy - 3, 7, 2, rgb(C.walls[0]));
  fill(cx + 2, cy - 5, 4, 3, rgb(mul(st, .9))); fill(cx + 3, cy - 7, 2, 2, rgb(mul(st, .9))); fill(cx + 3, cy - 8, 2, 1, lt);
  fill(cx + 1, cy + 1, 4, 2, '#5a4a3a');
  // the gate in the southern curtain, and a bridge over the ditch
  const gy = Math.round(cy + 11 * .78); fill(cx - 1, gy - 1, 3, 4, '#2a2018'); fill(cx - 1, gy + 3, 3, 5, '#7a5a38');
  // guns on the bastions
  for (let k = 0; k < 10; k += 2) {
    const a = -Math.PI / 2 + k * Math.PI / 5, bx = Math.round(cx + Math.cos(a) * 14), by = Math.round(cy + Math.sin(a) * 14 * .78);
    fill(bx, by, 2, 1, has(K, 'gun') ? '#2a2826' : dk); if (has(K, 'gun')) fill(bx + (Math.cos(a) > 0 ? 2 : -1), by, 1, 1, '#141210');
  }
  if (hurt) { for (const [ox, oy] of [[-12, -6], [9, 4], [-4, 9], [13, -9]]) { fill(cx + ox, cy + oy, 3, 2, '#4a463e'); fill(cx + ox + 1, cy + oy - 1, 1, 1, '#2e2c28'); } }
  // sentries on the walls, the crown's flag over all
  if (!b.armySiege || Math.floor(time * 2) % 2) { fill(cx - 13, cy - 3, 1, 2, rgb(K.banner)); fill(cx + 12, cy + 2, 1, 2, rgb(K.banner)); }
  flagPole(cx - 1, cy - 22, 18, time, K, 8);
}

// ---------- skirmishes ----------
// a handful of enemy soldiers caught in the open by a column or a war party far stronger than they are is simply
// ridden down: no set battle, no siege. Soldiers inside their own town (its garrison, at the walls) are left to the
// assault; only stragglers, scouts and small parties out in the country are cut down. Each such kill may cost the
// stronger side a man
let skirT = 0;
const skirLog = new Map();
function skirmishTick(dt) {
  if ((skirT -= dt) > 0) return; skirT = 1;
  if (!S.wars.length) return;
  const dead = new Set(['dead', 'home', 'aboard', 'board']);
  const civOf = k => (S.kingdoms[k] || {}).civ;
  // the loose enemy soldiers that could be caught: raiders on land, and soldiers out beyond their own town
  const loose = [];
  // men already in a fight (at a town under attack, or drawn up in a set battle) are left to that fight
  // (men in flight are fair game: a beaten force is ridden down as it runs)
  const inFight = r => r.state !== 'flee' && r.rd && S.raids.includes(r.rd) && (r.rd.arrived || r.rd.phase === 'siege' || (r.rd.relief && r.rd.relief.engaged && !r.rd.relief.over) || r.state === 'attack' || r.foe);
  for (const r of raiders) { if (dead.has(r.state) || r.hp <= 0 || r.k < 0 || inFight(r)) continue; const c = civOf(r.k); if (c) loose.push({ o: r, raid: true, civ: c, x: r.x, y: r.y, rd: r.rd }); }
  for (const v of S.villagers) {
    if (v.role !== 'soldier' || v.hidden || (v.state === 'defend' && v.guard)) continue; const K = S.kingdoms[v.k];   // a man sent to defend a town is in that town's fight if (!K || K.abandoned) continue;
    if (Math.hypot(v.x / T - K.fire.tx, v.y / T - K.fire.ty) < townR(K) + 3) continue;
    loose.push({ o: v, civ: K.civ, x: v.x, y: v.y });
  }
  if (!loose.length) return;
  // the strong bodies: field armies on the move or in camp, and the war parties out of their ships
  const groups = [];
  for (const A of liveArmies()) if (!A.battle && !A.siege && A.state !== 'quarters' && A.men.length >= 4) groups.push({ civ: A.civ, pts: [[A.x, A.y]], R: 8 * T, n: A.men.length, A });
  const byRd = new Map();
  for (const L of loose) if (L.raid && L.rd && S.raids.includes(L.rd) && !L.o.routed && L.o.state !== 'muster') { const g = byRd.get(L.rd) || { civ: L.civ, pts: [], R: 4 * T, n: 0, rd: L.rd }; if (g.civ !== L.civ) continue; g.pts.push([L.x, L.y]); g.n++; byRd.set(L.rd, g); }
  for (const g of byRd.values()) if (g.n >= 3) groups.push(g);
  const gone = new Set();
  for (const g of groups) {
    const foes = fortFoes(g.civ); if (!foes.length) continue;
    const near = loose.filter(L => !gone.has(L.o) && foes.includes(L.civ) && (!g.rd || L.rd !== g.rd) && g.pts.some(([x, y]) => Math.hypot(L.x - x, L.y - y) < g.R));
    if (!near.length || near.length > Math.max(3, g.n / 4)) continue;   // a real force is met by a real battle, elsewhere
    let lost = 0;
    for (const L of near) {
      gone.add(L.o); fallAt(L.o);
      if (L.raid) { const r = L.o; r.hp = 0; r.routed = true; r.state = 'dead'; if (r.rd && S.raids.includes(r.rd)) r.rd.routed++; if (r.v && S.kingdoms[r.v.k]) S.kingdoms[r.v.k].graves++; }
      else { const v = L.o; if (S.kingdoms[v.k]) S.kingdoms[v.k].graves++; event(v, `was cut down in the open by ${g.A ? g.A.name : `a ${CIV[g.civ].adj || g.civ} war party`}`); removeVillager(v); }
      if (Math.random() < .15) {   // a man of the stronger side falls in the scuffle
        if (g.A && g.A.men.length > 4) { armyKill(g.A, g.A.men[RI(0, g.A.men.length - 1)]); lost++; }
        else if (g.rd) { const own = raiders.find(r => r.rd === g.rd && !dead.has(r.state) && r.hp > 0 && !r.routed); if (own) { own.hp = 0; lost++; } }
      }
    }
    const [x, y] = g.pts[0], K = S.kingdoms.filter(K => !K.abandoned).sort((a, b) => Math.hypot(a.fire.tx - x / T, a.fire.ty - y / T) - Math.hypot(b.fire.tx - x / T, b.fire.ty - y / T))[0];
    const who = g.A ? capFirst(g.A.name) : `${aAn(CV(S.kingdoms.find(k => k.civ === g.civ) || K).adj, 1)} ${CV(S.kingdoms.find(k => k.civ === g.civ) || K).adj} war party`, them = CV(S.kingdoms.find(k => k.civ === near[0].civ) || K).adj;
    // one line for a run of such kills by the same party near the same town, not one a second (each man's own
    // history still records how he fell)
    const key = who + '|' + K.name, last = skirLog.get(key);
    if (last !== undefined && S.t >= last && S.t - last < .08) { skirLog.set(key, S.t); continue; }
    skirLog.set(key, S.t);
    log(`${who} catches ${plural(near.length, them + ' soldier')} in the open near ${K.name} and cuts ${near.length === 1 ? 'him' : 'them'} down${lost ? `, losing ${lost === 1 ? 'a man' : lost + ' men'}` : ''}.`, false, K);
  }
  if (gone.size && typeof countPop === 'function') countPop();
}
