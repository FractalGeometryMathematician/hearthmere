'use strict';
/* War as it was fought in the sixteenth and seventeenth centuries.

   Money. "The sinews of war are infinite money" (Cicero, much quoted by Renaissance princes). A crown's own soldiers are
   paid by their towns; for a campaign the crown also hires mercenary companies (Landsknechte, Swiss pike, Scots,
   Walloons, Italian condottieri) at a bounty down and pay every day after. When the treasury runs dry the bankers
   stop lending, the crown declares bankruptcy, and the war grinds to a halt for want of pay.
   Wars ended as often in bankruptcy as in defeat.

   Seasons. Armies march in spring and summer. In northern lands no army takes the field in winter, and a siege still
   unfinished when winter comes is raised while the army goes into winter quarters.

   Sieges. The siege, not the battle, was the heart of war in the age of the bastion. An army that reaches an enemy
   town invests it: lines are drawn around it, the roads are cut and the town is shut off from its fields. Approach
   trenches zig-zag toward the walls; once they are close enough, batteries are raised and the guns batter a breach
   (without guns, sappers mine the walls). The besiegers forage the town's fields, and camp fever kills more of them
   than the defenders do. Once a breach is practicable, or the town is starving, it is summoned to surrender. By the
   custom of war a town that yields in time is spared: its garrison marches out with the honours of war, drums beating
   and colours flying. A town that refuses is stormed, and a town taken by storm is sacked.

   Battles. A crown fights in the open only when it is strong enough to relieve a threatened town (field.js), and the
   side that loses the battle loses its army. Pitched battles are rare, and decisive.  */

const SIEGE_MAX = DAY_SEC * 2.6;         // about two months of campaigning
const MERC_BOUNTY = 4, MERC_PAY = 1.2, FIELD_PAY = .3;
const COMPANIES = [['Landsknechte', 'hre'], ['Swiss pikemen', 'hre'], ['Scots', 'british'], ['Walloons', 'dutch'], ['Italian condottieri', 'papal'], ['Gascons', 'french'], ['Irish kern', 'british']];
const NO_MERCS = new Set(['ottoman', 'mamluk', 'hafsid', 'wattasid', 'pirate', 'maroon']);   // the sultans have their own slave-soldiers

// ---------- the crown's purse ----------
// what the crown can lay its hands on: its chest, its towns' purses, and what the bankers will still lend (treasury.js)
const crownGold = civ => { const C = treasuryOf(civ); return (C ? Math.max(0, C.chest) + creditRoom(civ) : 0) + crownTowns(civ).reduce((s, K) => s + Math.max(0, K.gold), 0); };
const payCrown = (civ, amt) => crownPay(civ, amt);
const mercsIn = civ => S.villagers.filter(v => v.merc && S.kingdoms[v.k] && S.kingdoms[v.k].civ === civ);
const mercsAfield = civ => raiders.filter(r => r.v && r.v.merc && r.state !== 'dead' && r.state !== 'home' && S.kingdoms[r.k] && S.kingdoms[r.k].civ === civ);

// a company is hired for the campaign about to begin
function hireMercs(w, A) {
  if (!CV(A).european || NO_MERCS.has(A.civ)) return 0;
  if (mercsIn(A.civ).length + mercsAfield(A.civ).length >= 45 || (w.broke || {})[A.civ]) return 0;
  const n = Math.min(RI(20, 32), Math.floor((crownGold(A.civ) - 60) / 10)); if (n < 8) return 0;
  const co = pick(COMPANIES.filter(c => c[1] !== A.civ)), [gx, gy] = gatePos(A);
  payCrown(A.civ, n * MERC_BOUNTY);
  for (let i = 0; i < n; i++) {
    const v = makeVillager(A, gx + R(-10, 10), gy + R(4, 14), { age: R(19, 40), civ: co[1], sex: 'm' });
    makeSoldier(v, true); v.merc = co[0]; v.mercWar = w.id; S.villagers.push(v);
    event(v, `signed on with a company of ${co[0]} in the pay of ${CIV[A.civ].crown}`);
  }
  countPop();
  log(`${capFirst(CIV[A.civ].crown)} hires a company of ${n} ${co[0]} for the campaign: ${n * MERC_BOUNTY} gold down, and pay every day they serve.`, false, A);
  return n;
}
// every morning the crowns at war pay their companies and their armies in the field
function campaignDaily() {
  for (const w of S.wars) {
    if (w.joint) continue;
    initWarScore(w); w.arrears = w.arrears || {}; w.broke = w.broke || {};
    for (const civ of [w.a, w.b]) {
      const ms = mercsIn(civ).length + mercsAfield(civ).length;
      const field = raiders.filter(r => r.landWar && r.rd && r.rd.war === w.id && r.state !== 'dead' && r.state !== 'home' && S.kingdoms[r.k] && S.kingdoms[r.k].civ === civ && !(r.v && r.v.merc)).length;
      const bill = ms * MERC_PAY + field * FIELD_PAY; if (!bill) { w.arrears[civ] = 0; continue; }
      const paid = payCrown(civ, bill);
      if (paid < bill * .9) { w.arrears[civ] = (w.arrears[civ] || 0) + bill - paid; w.ex[civ] += .6; }
      else w.arrears[civ] = Math.max(0, (w.arrears[civ] || 0) - paid * .15);
      if (!w.broke[civ] && !canBorrow(civ) && crownGold(civ) < 8) {   // the crowns that borrow go bankrupt in treasury.js
        w.broke[civ] = true; w.ex[civ] += 5;
        log(`The treasury of ${CIV[civ].crown} is empty, and there is no one to lend to it. The ${warName(w)} can hardly be fought.`, true, seatOf(civ));
      }
      // (no mutinies and no desertion: arrears only wear the crown down)
    }
  }
  // companies whose war is over are paid off and march away
  const gone = {};
  for (const v of S.villagers.slice()) if (v.merc && !S.wars.some(w => w.id === v.mercWar)) { const K = S.kingdoms[v.k]; if (K) gone[K.civ] = (gone[K.civ] || 0) + 1; removeVillager(v, true); }
  for (const civ in gone) log(`With the war over, ${CIV[civ].crown} pays off its ${gone[civ]} mercenar${gone[civ] === 1 ? 'y' : 'ies'}, who march away in search of the next war.`, false, seatOf(civ));
  if (Object.keys(gone).length) countPop();
}

// ---------- the campaign ----------
// Each crown keeps one field army in a war. In the campaigning season it marches on the enemy town nearest its own
// frontier, the fortress that guards the road, rather than striking deep into enemy country.
function campaign(w) {
  const opts = [];
  for (const [ca, cb] of [[w.a, w.b], [w.b, w.a]]) {
    if (S.raids.some(r => r.war === w.id && r.att >= 0 && S.kingdoms[r.att] && S.kingdoms[r.att].civ === ca && r.kind !== 'pirate')) continue;
    if ((w.broke || {})[ca] && Math.random() < .7) continue;      // a bankrupt crown can hardly put an army in the field
    // with the enemy before its own towns, a crown keeps its men at home to meet them rather than marching off
    if (S.raids.some(r => r.war === w.id && r.kind === 'land' && r.phase !== 'muster' && S.kingdoms[r.def] && S.kingdoms[r.def].civ === ca) && Math.random() < .85) continue;
    const mine = S.kingdoms.filter(K => K.civ === ca && !K.abandoned && !underAttack(K));
    for (const D of S.kingdoms) {
      if (D.civ !== cb || D.abandoned || underAttack(D) || isWinterAt(D.fire.ty)) continue;
      let best = 0, bestA = null;
      for (const A of mine) {
        const dist = Math.hypot(A.fire.tx - D.fire.tx, A.fire.ty - D.fire.ty), byLand = A.comp === D.comp && dist <= MARCH, bySea = dist < 320 * GS && has(A, 'nav') && built(A, 'dock').length && sameSea(A, D);
        if (!byLand && !bySea) continue;
        const sc = (byLand ? 1.5 : 1) / (1 + dist / (byLand ? 40 : 90)) * (wallUp(D) ? .8 : 1.2) * (1 + soldiersOf(A).length / 20);
        if (sc > best) { best = sc; bestA = A; }
      }
      // the town the crown's field army has advanced on is the object of the campaign
      const aimed = liveArmies().some(X => X.civ === ca && X.plan && X.plan.kind === 'advance' && X.plan.ref === D && !X.path);
      if (bestA) opts.push([best * (1 + Math.max(0, (w.wins[ca] || 0) - (w.wins[cb] || 0)) * .15) * (aimed ? 6 : 1), bestA, D]);
    }
  }
  for (let tries = 0; tries < 5 && opts.length; tries++) {
    let tot = 0; for (const p of opts) tot += p[0]; let r = Math.random() * tot, ch = opts[0];
    for (const p of opts) { r -= p[0]; if (r <= 0) { ch = p; break; } }
    hireMercs(w, ch[1]);
    if (launchBattle(w, ch[1], ch[2], { goal: 'land', cap: 70 })) return true;
    opts.splice(opts.indexOf(ch), 1);
  }
  return false;
}

// ---------- the siege ----------
const siegeR = D => (D.walls ? wallRMax(D) : 8) + 12;
const breachOpen = (D, sg) => sg.walls ? !wallUp(D) : sg.dig >= 1;
const garrisonOf = D => S.villagers.filter(v => v.k === D.id && v.role === 'soldier' && !v.wounded);
function wantsSiege(rd) {
  if (rd.sg || rd.sgDone || !rd.war || rd.kind === 'pirate' || rd.revolt || rd.expedition || rd.hunt || rd.maroonRaid || rd.goal === 'slaves') return false;
  if (rd.relief && !rd.relief.over) return false;                    // the battle for the road comes first
  if (rd.left > 0) return false;                                      // troops still coming ashore
  const D = S.kingdoms[rd.def]; if (!D || !wallUp(D)) return false;   // an open town is stormed, not besieged: no trenches without a wall
  const cx = (D.fire.tx + .5) * T, cy = D.fire.ty * T, R0 = siegeR(D) * T;
  // the army is before the walls, whether it came up still in column or already deployed to attack
  if (!rd.raiders.some(r => (r.state === 'march' || r.state === 'seek' || r.state === 'attack') && !r.routed && Math.hypot(r.x - cx, r.y - cy) < R0)) return false;
  // before any trench is dug, the defenders' field army offers battle outside the walls; the siege waits on it
  if (!rd.wallBattle) { rd.wallBattle = true; if (!rd.relief) { raiseRelief(rd, true); if (rd.relief) return false; } }   // (beaten in that battle, the invaders flee and the raid is broken: no siege)
  // too few to invest the place: they try their luck with an assault instead
  const n = rd.raiders.filter(fighting).length;
  if (n < Math.max(6, garrisonOf(D).length * .8)) { rd.sgDone = true; return false; }
  return true;
}
function startSiege(rd) {
  const D = S.kingdoms[rd.def], A = S.kingdoms[rd.att];
  rd.invested = true;   // the town has been besieged: however this ends, it was no march that never arrived
  if (!rd.sighted) alarmAll(D, rd);
  const camp = rd.raiders.filter(r => fighting(r));
  rd.phase = 'siege';
  rd.sg = { t: 0, dig: 0, summon: 30, tick: 0, food: camp.length * 4, n0: camp.length, walls: wallUp(D), wallHp: D.walls ? D.walls.hp : 0, fever: 0, starved: 0, refused: 0, ang: [], told: {} };
  const k = 4 + Math.floor(Math.random() * 3), a0 = Math.random() * Math.PI * 2;
  for (let i = 0; i < k; i++) rd.sg.ang.push(a0 + i / k * Math.PI * 2 + R(-.25, .25));
  camp.forEach(r => { r.state = 'siegecamp'; r.path = null; });
  sendHomeRouted(rd);
  log(`The ${CV(A).adj} army, ${camp.length} strong, invests ${rd.sg.walls ? `the walls and bastions of ${D.name}` : D.name}. Lines are drawn round the town, the roads are cut, and the siege begins.`, true, D);
}
function updSiege(rd, dt) {
  const D = S.kingdoms[rd.def], A = S.kingdoms[rd.att], sg = rd.sg, w = S.wars.find(x => x.id === rd.war);
  sg.t += dt; rd.t = 0; rd.live = []; rd.marchers = [];
  rd.defs = S.villagers.filter(v => v.state === 'defend' && v.guard === rd && !v.hidden);
  const camp = rd.raiders.filter(r => r.state === 'siegecamp'), gar = garrisonOf(D);
  if (!w || !A) return liftSiege(rd, 'peace');
  if (camp.length < Math.max(4, gar.length * .7)) return liftSiege(rd, 'weak');
  if (isWinterAt(D.fire.ty) && sg.dig < .8 && !breachOpen(D, sg)) return liftSiege(rd, 'winter');
  if (sg.t > SIEGE_MAX) return liftSiege(rd, 'time');
  // the crown's field army (called back from its own campaign if need be) comes to raise the siege: the besiegers
  // must leave their lines and fight it in the open before the walls. If they win, they dig in again
  if (sg.t > 8 && (sg.relT = (sg.relT || 0) - dt) <= 0) { sg.relT = 40; if (relieveSiege(rd)) return; }

  // the lines close in as the approach trenches are dug forward
  // the approaches close in on the wall where it actually runs, at each one's bearing
  const R0 = siegeR(D), rrAt = a => lerp(R0, (D.walls ? wallRAt(D, a) : 5) + 4, Math.min(1, sg.dig));
  const cx = (D.fire.tx + .5) * T, cy = (D.fire.ty + .5) * T;
  camp.forEach((r, j) => {
    // most hold the lines; a party at the head of each approach digs it forward
    const lane = j % (sg.ang.length * 3), a = lane < sg.ang.length ? sg.ang[lane] : j / camp.length * Math.PI * 2, rad = lane < sg.ang.length ? rrAt(a) : R0 - 1;
    const x = cx + Math.cos(a) * rad * T, y = cy + Math.sin(a) * rad * T;
    // a man whose post is round the far side of the town finds his way there on foot: round the walls (never over
    // them, never through a shut gate), round the houses outside them, along the shore
    if (r.path && r.path.length) { if (stepPath(r, dt, r.speed * .7)) r.path = null; r.anim = (r.anim || 0) + dt; return; }
    if ((r.wallChk = (r.wallChk || 0) - dt) <= 0 && Math.hypot(x - r.x, y - r.y) > 14) {
      r.wallChk = R(2, 3); wallMaskUpdate();
      if (lineCrossesWall(r.x, r.y, x, y) || !seaLineLand(r.x, r.y, x, y)) {
        const gx = Math.floor(x / T), gy = Math.floor(y / T); walkWalls = true; gatesIgnore = false; let p = null;
        const goal = boxed((a, b) => Math.abs(a - gx) <= 2 && Math.abs(b - gy) <= 2, gx - 2, gy - 2, gx + 2, gy + 2), sx = Math.floor(r.x / T), sy = Math.floor(r.y / T);
        try {
          p = findPath(sx, sy, goal, 12000);
        } finally { walkWalls = false; gatesIgnore = false; }
        if (p && p.length) { r.path = p.map(([a, b]) => [a * T + T / 2, b * T + T / 2]); return; }
        r.wallChk = 20; return;   // his post lies in the water or beyond reach: he holds where he is
      }
    }
    if (toSlot(r, x, y, dt, r.speed * .7)) { r.face = r.x < cx ? 1 : -1; if (lane < sg.ang.length) r.anim = (r.anim || 0) + dt; }
  });
  const digRate = (.5 + camp.length / 30) * (has(A, 'fort') ? 1.3 : 1) / (DAY_SEC * (sg.walls ? 1 : .5));
  sg.dig = Math.min(1, sg.dig + dt * digRate);
  if (sg.dig >= .5 && !sg.told.batt) { sg.told.batt = true; log(sg.walls ? `The ${CV(A).adj} approaches have reached the glacis before ${D.name}. ${rd.guns && !rd.gunsLost && rd.guns.some(g => !g.dead) ? 'Batteries are raised, and the guns open fire on the walls.' : 'With no guns, the sappers begin to mine under the walls.'}` : `The ${CV(A).adj} trenches are close under the palisade of ${D.name}.`, false, D); }

  // walls: the guns only reach them once the batteries are built, and every night the defenders patch the damage
  if (D.walls && sg.walls) {
    if (sg.dig < .5) D.walls.hp = Math.max(D.walls.hp, sg.wallHp);
    else if (wallUp(D)) D.walls.hp = Math.min(D.walls.max, D.walls.hp + dt * (gar.length ? .4 : 0));
    if (wallUp(D) && sg.dig >= .8 && (!rd.guns || rd.gunsLost || rd.guns.every(g => g.dead)))   /* (no guns, or all of them smashed: the sappers mine) */ { D.walls.hp -= dt * camp.length * .25; if (D.walls.hp <= 0) breachWall(D, A, cx, cy + wallRAt(D, Math.PI / 2) * T); }
    sg.wallHp = D.walls.hp;
  }

  if ((sg.tick -= dt) <= 0) {
    sg.tick = 5;
    clearWorks(rd, D);
    // camp fever: crowded, wet and filthy lines kill more men than the enemy's shot
    const hungry = sg.food <= 0, p = .0022 * (hungry ? 2 : 1) * (has(A, 'med') ? .6 : 1);
    for (const r of camp) if (Math.random() < p) { r.state = 'dead'; sg.fever++; if (r.v) event(r.v, `died of camp fever before ${D.name}`); }
    if (sg.fever >= 3 && !sg.told.fever) { sg.told.fever = true; log(`Camp fever is loose in the ${CV(A).adj} lines before ${D.name}. The sick lie in rows in the wet trenches.`, false, A); }
    // the defenders' musketeers pick off the men digging at the head of the approaches
    if (sg.dig > .35 && gar.length && Math.random() < Math.min(.15, gar.length / 80)) { const r = pick(camp); r.state = 'dead'; if (r.v) event(r.v, `was shot in the trenches before ${D.name}`); }
    // the army eats what it brought, and strips the town's fields
    sg.food -= camp.length * 4 / (DAY_SEC / 5);
    const fld = S.farms.find(f => f.k === D.id && (f.state === 'ripe' || f.state === 'growing') && Math.hypot((f.tx + 1.5) * T - cx, (f.ty + 1) * T - cy) < (R0 + 10) * T);
    if (fld) { sg.food += fld.state === 'ripe' ? 14 : 6; fld.state = 'bare'; fld.g = 0; fld.left = 0; }
    // the town is cut off: it eats its stores, and then it starves
    D.food -= D.pop * .55 / (DAY_SEC / 5);   // a little more than its usual bread, with no fields or markets to draw on
    if (D.food <= 0) {
      D.food = 0; sg.starved += 5;
      if (!sg.told.hunger) { sg.told.hunger = true; log(`The granaries of ${D.name} are empty. Its people boil leather and eat the horses.`, true, D); }
      const civs = S.villagers.filter(v => v.k === D.id && v.role !== 'soldier');
      // hunger kills slowly: a few in a hundred each day, the old and the very young first
      if (civs.length && Math.random() < Math.min(.35, civs.length * .03 / (DAY_SEC / 5))) { const frail = civs.filter(o => age(o) < 8 || age(o) > 55), v = frail.length && Math.random() < .6 ? pick(frail) : pick(civs); event(v, `starved during the siege of ${D.name}`); removeVillager(v); D.graves = (D.graves || 0) + 1; countPop(); }
    }
  }

  // the summons: a town may yield on terms once a breach is open or hunger has done its work
  if ((sg.summon -= dt) <= 0) {
    sg.summon = R(30, 45);
    const open = breachOpen(D, sg), starving = sg.starved > 25, seat = seatOf(D.civ) === D;
    const hopeless = camp.length >= Math.max(6, gar.length * 4) && sg.dig >= .8;
    if (open || starving || hopeless || (!sg.walls && camp.length >= gar.length * 3 && sg.dig > .5)) {
      const pYield = (open ? .45 : .2) + (starving ? .35 : 0) + (camp.length > gar.length * 2.5 ? .15 : 0) + sg.refused * .1 - (seat ? .2 : 0) - (gar.length > camp.length * .6 ? .3 : 0) + Math.min(.5, sg.starved / 600);   // long hunger breaks any governor's will
      if (Math.random() < pYield) return capitulate(rd);
      sg.refused++;
      if (open && (camp.length >= gar.length * 1.2 || sg.refused >= 2)) return storm(rd);
      log(`The ${CV(A).adj} summon ${D.name} to surrender. Its governor refuses.`, false, D);
    }
  }
  if (rd.guns && !rd.gunsLost) rd.live = [];
}
// men routed before the siege began are still on the road; they go home
function sendHomeRouted(rd) { for (const r of rd.raiders) if (r.routed && (r.state === 'march' || r.state === 'seek' || r.state === 'attack' || r.state === 'siege')) { r.state = 'flee'; r.path = null; } }
function relieveSiege(rd) {
  const D = S.kingdoms[rd.def]; if (!D || !wallUp(D) || (rd.relief && !rd.relief.over)) return false;
  const camp = rd.raiders.filter(r => r.state === 'siegecamp'); if (camp.length < 6) return false;
  rd.col = null; for (const r of camp) { r.state = 'march'; r.path = null; }
  const old = rd.relief; rd.relief = null; rd.phase = 'land'; rd.marchers = camp.slice();
  raiseRelief(rd, true);
  if (!rd.relief) { rd.relief = old; rd.phase = 'siege'; for (const r of camp) { r.state = 'siegecamp'; r.path = null; } return false; }
  log(`The ${CV(S.kingdoms[rd.att]).adj} leave their trenches before ${D.name} to face the army come to relieve it.`, true, D);
  rd.sg = null; rd.wallBattle = true; rd.t = 0;
  return true;
}
function liftSiege(rd, why) {
  const D = S.kingdoms[rd.def], A = S.kingdoms[rd.att];
  rd.sgDone = true; rd.phase = 'land'; rd.broken = why !== 'peace';
  for (const r of rd.raiders) if (r.state === 'siegecamp') { r.state = 'flee'; r.path = null; }
  sendHomeRouted(rd);
  const msg = { weak: `Wasted by camp fever and hunger, the ${CV(A).adj} army raises the siege of ${D.name} and marches away.`,
    winter: `Winter is coming. The ${CV(A).adj} raise the siege of ${D.name} and march back into winter quarters.`,
    time: `After two months in the trenches the ${CV(A).adj} give up the siege of ${D.name}.`,
    peace: `Word of the peace reaches the lines before ${D.name}, and the ${CV(A).adj} army marches home.` }[why];
  if (A && D && !(rd.stranded && !rd.ship)) log(msg, why !== 'peace', D);   // (stranded, they cannot march anywhere: war.js has them yield)
}
function storm(rd) {
  const D = S.kingdoms[rd.def], A = S.kingdoms[rd.att];
  rd.phase = 'land'; rd.stormed = true; rd.sgDone = true; rd.t = 0;
  rd.col = null; for (const r of rd.raiders) if (r.state === 'siegecamp') { r.state = 'march'; r.path = null; r.rep = R(0, .5); }
  log(`The governor of ${D.name} refuses terms. The ${CV(A).adj} storm the ${breachOpen(D, rd.sg) && rd.sg.walls ? 'breach' : 'defences'}! A town taken by storm can expect no mercy.`, true, D);
}
// the town yields on terms: the garrison marches out with the honours of war, and the town is spared
function capitulate(rd) {
  const D = S.kingdoms[rd.def], A = S.kingdoms[rd.att], w = S.wars.find(x => x.id === rd.war), sg = rd.sg;
  S.raids.splice(S.raids.indexOf(rd), 1); rd.sgDone = true;
  disbandRelief(rd);
  for (const v of S.villagers) if (v.guard === rd) { v.guard = null; v.slot = undefined; v.coverPt = null; v.inCover = v.atCover = false; if (v.state === 'defend') idle(v, R(.5, 2)); }
  const F = S.kingdoms.filter(K => K !== D && K.civ === D.civ && !K.abandoned && K.comp === D.comp).sort((a, b) => Math.hypot(a.fire.tx - D.fire.tx, a.fire.ty - D.fire.ty) - Math.hypot(b.fire.tx - D.fire.tx, b.fire.ty - D.fire.ty))[0];
  const gar = garrisonOf(D);
  if (F) for (const v of gar) { interrupt(v); v.k = F.id; v.home = null; event(v, `marched out of ${D.name} with the honours of war`); }
  const conquest = CV(A).european && !CV(D).european;
  if (w && (!conquest || !mayHold(A, D, D.fire.tx, D.fire.ty))) occupy(D, A, w); else annex(D, A);
  rd.annexed = true;
  // part of the army stays as the new garrison; the rest marches home
  const camp = rd.raiders.filter(r => r.state === 'siegecamp'), stay = Math.min(8, Math.ceil(camp.length * .3));
  camp.forEach((r, j) => {
    if (j < stay && r.v) { r.v.k = D.id; r.v.army = null; restoreSoldier(r.v, false, r.hp); event(r.v, `stayed to garrison ${D.name}`); r.state = 'home'; }
    else { r.state = 'flee'; r.path = null; }
  });
  sendHomeRouted(rd);
  if (w) { w.wins[A.civ] = (w.wins[A.civ] || 0) + 1; scoreBattle(w, A.civ, D.civ, sg.n0 + gar.length); }
  generalAfter(rd, false, w); crownBattle(rd, false);
  for (const ws of S.ships) if (ws.battle === rd) ws.battle = null;
  slightWalls(D, A);
  log(`${D.name} surrenders on terms after ${Math.max(1, Math.round(sg.t / DAY_SEC * 30))} days of siege. ${gar.length ? `The garrison of ${gar.length} marches out with drums beating and colours flying${F ? `, bound for ${F.name}` : ''}` : 'The last of its defenders lay down their arms'}, and the ${CV(A).adj} march in. The town is spared.`, true, A);
  countPop(); assignHomes();
  warResult(rd, false, D, A);
  if (S.raid === rd) { S.raid = null; if (cam.follow === 'raid') { cam.follow = null; cam.next = 8; } }
}
// a town taken by storm is given over to the soldiers
function sack(rd) {
  const D = S.kingdoms[rd.def], A = S.kingdoms[rd.att]; if (!D || !A || rd.savage) return;
  const civs = S.villagers.filter(v => v.k === D.id && v.role !== 'soldier' && age(v) >= 12), n = Math.floor(civs.length * R(.08, .2));
  for (const v of shuffle(civs).slice(0, n)) { event(v, `was killed in the sack of ${D.name}`); removeVillager(v); }
  const gold = Math.floor(Math.max(0, D.gold) * .6); D.gold -= gold; A.gold += gold;
  let burnt = 0; for (const b of S.buildings) if (b.k === D.id && b.progress >= 1 && b.type === 'house' && Math.random() < .3) { b.fire = Math.max(b.fire || 0, .7); burnt++; }
  D.graves = (D.graves || 0) + n; countPop(); assignHomes();
  const parts = [n ? `${n} of its people are killed` : null, burnt ? `${burnt} house${burnt === 1 ? '' : 's'} burn${burnt === 1 ? 's' : ''}` : null, gold ? `${gold} gold is carried off` : null].filter(Boolean);
  log(`${D.name} is sacked. For three days the ${CV(A).adj} soldiers plunder the town${parts.length ? ': ' + (parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts[0]) : ''}.`, true, D);
}
const endRaid0 = endRaid;
endRaid = function (rd) {
  const defWon = rd.revolt ? !rd.rebelsWon : rd.routed >= rd.total * .5 || rd.sunk || rd.broken;
  endRaid0(rd);
  if (rd.stormed && !defWon) { sack(rd); slightWalls(S.kingdoms[rd.def], S.kingdoms[rd.att]); }
};
// the victors of a siege slight the walls they took, pulling down the curtain and blowing the towers, so the town
// cannot be held against them again; it may not raise new walls for a couple of years
function slightWalls(D, A) {
  if (!D || !D.walls) return;
  const cx = (D.fire.tx + .5) * T, cy = D.fire.ty * T;
  for (let k = 0; k < 24; k++) { const a = Math.random() * Math.PI * 2, r = wallRAt(D, a) * T; spawnP('smoke', cx + Math.cos(a) * r, cy + Math.sin(a) * r, R(-4, 4), R(-10, -4), R(1.5, 3), [150, 140, 120]); }
  D.walls = null; D.slighted = dayNum();
  log(`The ${A ? CV(A).adj : 'victors'} slight the walls of ${D.name}: the curtain is pulled down and the towers blown up, so the town can never again be held against them.`, true, D);
}
// a breach made by siege guns is a breach, not a flood of soldiers into the streets
const breachWall0 = breachWall;
breachWall = function (D, A, x, y) {
  const rd = S.raids.find(r => r.def === D.id && r.phase === 'siege');
  if (!rd) return breachWall0(D, A, x, y);
  if (D.walls.breached && D.walls.hp <= 0) return;
  D.walls.hp = 0; D.walls.breached = true;
  log(`A practicable breach is opened in the walls of ${D.name}. The ${A ? CV(A).adj : ''} summon the town to surrender before they storm it.`, true, D);
  rd.sg.summon = Math.min(rd.sg.summon, 3);
  for (let k = 0; k < 16; k++) spawnP('smoke', x + R(-12, 12), y + R(-10, 4), R(-4, 4), R(-10, -4), R(1.5, 3), [150, 140, 120]);
};

// the points of one zig-zag approach, from the lines of investment in to its head
function approachPts(cx, cy, a, R0, head) {
  const nx = -Math.sin(a), ny = Math.cos(a), pts = [];
  for (let d = R0, k = 0; d >= head - .01; d -= 1.5, k++) { const side = (k % 2 ? 1 : -1) * 1.6; pts.push([cx + (Math.cos(a) * d + nx * side) * T, cy + (Math.sin(a) * d + ny * side) * T]); }
  return pts;
}
// the besiegers fell the woods and orchards round the town for fascines, gabions and firewood
function clearWorks(rd, D) {
  const sg = rd.sg, cx = (D.fire.tx + .5) * T, cy = (D.fire.ty + .5) * T, R0 = siegeR(D), headAt = a => lerp(R0, (D.walls ? wallRAt(D, a) : 5) + 4, Math.min(1, sg.dig));
  const cut = (x, y) => { const tx = Math.floor(x / T), ty = Math.floor(y / T); for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) if (inB(tx + ox, ty + oy) && occ[idx(tx + ox, ty + oy)] === 1) clearTile(tx + ox, ty + oy); };
  if (!sg.ringCut) { sg.ringCut = true; for (let a = 0; a < Math.PI * 2; a += 1 / R0) cut(cx + Math.cos(a) * R0 * T, cy + Math.sin(a) * R0 * T); }
  for (const a of sg.ang) for (const [x, y] of approachPts(cx, cy, a, R0, headAt(a))) cut(x, y);
}
// ---------- drawing the siege works ----------
function drawSiegeWorks(vis) {
  for (const rd of S.raids) {
    if (rd.phase !== 'siege' || !rd.sg) continue;
    const D = S.kingdoms[rd.def]; if (!D) continue;
    const sg = rd.sg, cx = (D.fire.tx + .5) * T, cy = (D.fire.ty + .5) * T, R0 = siegeR(D);
    if (!vis(cx, cy) && !vis(cx + R0 * T, cy) && !vis(cx - R0 * T, cy)) continue;
    const dirt = '#5b4a35', lip = '#8b7655';
    // the line of circumvallation
    for (let a = 0; a < Math.PI * 2; a += 4 / (R0 * T)) {
      const x = Math.round(cx + Math.cos(a) * R0 * T), y = Math.round(cy + Math.sin(a) * R0 * T);
      if (!isLand(x >> 3, y >> 3)) continue;
      fill(x - 1, y - 1, 5, 1, lip); fill(x - 1, y, 5, 2, dirt);
    }
    // the approaches zig-zag in toward the walls, so the defenders cannot fire straight down them
    for (const a of sg.ang) {
      let px = null, py = null; const head = lerp(R0, (D.walls ? wallRAt(D, a) : 5) + 4, Math.min(1, sg.dig));
      for (const [x, y] of approachPts(cx, cy, a, R0, head)) {
        if (px !== null) { const steps = Math.ceil(Math.hypot(x - px, y - py) / 2); for (let s = 0; s <= steps; s++) { const qx = Math.round(px + (x - px) * s / steps), qy = Math.round(py + (y - py) * s / steps); if (isLand(qx >> 3, qy >> 3)) { fill(qx - 1, qy - 1, 4, 1, lip); fill(qx - 1, qy, 4, 2, dirt); } } }
        px = x; py = y;
      }
      // a battery at the head of each approach once the guns are brought up
      if (sg.dig >= .5 && px !== null) { fill(Math.round(px) - 4, Math.round(py) - 2, 9, 4, lip); fill(Math.round(px) - 3, Math.round(py) - 1, 7, 2, dirt); }
    }
  }
}
