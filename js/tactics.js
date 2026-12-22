'use strict';
/* Tactics: the military revolution of the 16th and 17th centuries.
   An army is horse, pike and shot, with a train of field guns. Its mix and its drill follow its crown's doctrine:
   the French gendarmes, the Landsknechte, the Spanish tercios, the Polish winged hussars, the Janissaries,
   Maurice of Nassau's volley fire, the Swedish brigade of Gustavus Adolphus, the New Model Army.
   Muskets, powder, cannon and horses are bought in the crown's markets, so a war drives up the price of guns
   and horses, and the gunsmiths and horse breeders who supply it prosper. An army that cannot buy muskets
   fights with pikes and bills; one without remounts fights on foot.
   A battle runs through a cannonade, the exchange of musketry, and the push of pike and the charge of horse;
   a side breaks when its morale fails, and the victor's horse cuts down the beaten in the pursuit. */

const ARM_ORDER = { horse: 0, shot: 1, pike: 2, gun: 3 };
// each doctrine: from year, name, the share of horse and shot (the rest pike), field guns per hundred men,
// fire (musketry), shock of pike and of horse, discipline (morale), and the battle a commander prefers
const DOCTRINES = {
  spanish: [
    [1492, 'the host of the Reconquista: jinetes and crossbowmen', { horse: .3, shot: .25, guns: 1, fire: 1, pike: 1, hshock: 1.15, disc: 1.05 }],
    [1503, "Gonzalo de Córdoba's coronelías: arquebusiers behind earthworks", { horse: .15, shot: .4, guns: 1.5, fire: 1.15, pike: 1.1, hshock: 1, disc: 1.15, entrench: true }],
    [1534, 'the tercios: squares of pike with sleeves of shot', { horse: .1, shot: .45, guns: 1.5, fire: 1.15, pike: 1.25, hshock: 1, disc: 1.3, entrench: true }],
    [1643, 'the tercios, broken at Rocroi', { horse: .15, shot: .55, guns: 2, fire: 1.1, pike: 1.1, hshock: 1, disc: 1.05 }],
  ],
  french: [
    [1492, 'the gendarmes: armoured lancers and Swiss pike', { horse: .4, shot: .2, guns: 2.5, fire: 1, pike: 1.1, hshock: 1.45, disc: 1.05 }],
    [1560, 'the reiters and the Huguenot horse', { horse: .35, shot: .4, guns: 2, fire: 1.05, pike: 1, hshock: 1.3, disc: 1 }],
    [1635, 'the regiments of Louis XIII', { horse: .3, shot: .55, guns: 2, fire: 1.15, pike: 1, hshock: 1.25, disc: 1.1 }],
    [1667, "Louvois's standing army: drill, magazines and the bayonet", { horse: .25, shot: .7, guns: 3, fire: 1.3, pike: 1, hshock: 1.25, disc: 1.3 }],
  ],
  hre: [
    [1492, 'the Landsknechte: the great pike squares of the Empire', { horse: .2, shot: .2, guns: 1.5, fire: 1, pike: 1.35, hshock: 1.1, disc: 1.15 }],
    [1550, 'the Schwarze Reiter: pistoleers in black armour', { horse: .3, shot: .35, guns: 1.5, fire: 1.05, pike: 1.2, hshock: 1.15, disc: 1.05 }],
    [1620, "Wallenstein's army, which feeds war with war", { horse: .3, shot: .5, guns: 2, fire: 1.1, pike: 1.1, hshock: 1.2, disc: 1.05 }],
  ],
  austrian: [
    [1492, 'the Landsknechte of Maximilian', { horse: .2, shot: .2, guns: 1.5, fire: 1, pike: 1.3, hshock: 1.1, disc: 1.1 }],
    [1530, 'the Military Frontier: hussars and hajduks against the Turk', { horse: .35, shot: .35, guns: 1.5, fire: 1.05, pike: 1.1, hshock: 1.25, disc: 1.1 }],
    [1620, 'the Imperial regiments', { horse: .3, shot: .5, guns: 2, fire: 1.1, pike: 1.1, hshock: 1.2, disc: 1.1 }],
  ],
  dutch: [
    [1492, 'burgher militia and hired pike', { horse: .15, shot: .3, guns: 1.5, fire: 1, pike: 1, hshock: 1, disc: .95 }],
    [1594, 'the reforms of Maurice of Nassau: drill, and volley fire by countermarch', { horse: .1, shot: .55, guns: 2.5, fire: 1.4, pike: 1.05, hshock: 1, disc: 1.3, volley: true }],
  ],
  kalmar: [
    [1492, 'the peasant levies of the North', { horse: .15, shot: .25, guns: 1, fire: 1, pike: 1.05, hshock: 1, disc: 1 }],
    [1611, 'the Swedish brigade of Gustavus Adolphus: salvoes, light guns and the charge', { horse: .25, shot: .5, guns: 4, fire: 1.35, pike: 1.15, hshock: 1.35, disc: 1.3, volley: true }],
  ],
  british: [
    [1492, 'the longbow and the bill', { horse: .15, shot: .4, guns: 1, fire: 1.15, pike: 1.05, hshock: 1, disc: 1.05, bow: true }],
    [1560, 'the trained bands of the shires', { horse: .15, shot: .45, guns: 1.5, fire: 1.05, pike: 1, hshock: 1, disc: 1 }],
    [1645, 'the New Model Army: Ironsides and godly discipline', { horse: .3, shot: .5, guns: 2, fire: 1.2, pike: 1.1, hshock: 1.4, disc: 1.35 }],
  ],
  polish: [
    [1492, 'the noble levy of the Crown', { horse: .45, shot: .15, guns: 1, fire: .95, pike: 1, hshock: 1.3, disc: 1 }],
    [1576, 'the winged hussars', { horse: .45, shot: .3, guns: 1, fire: 1, pike: 1, hshock: 1.75, disc: 1.2 }],
  ],
  portuguese: [
    [1492, 'the ordenanças', { horse: .2, shot: .3, guns: 2, fire: 1.05, pike: 1.05, hshock: 1, disc: 1.05 }],
  ],
  papal: [
    [1492, 'the Swiss Guard and the condottieri', { horse: .25, shot: .2, guns: 1.5, fire: 1, pike: 1.3, hshock: 1.1, disc: 1.05 }],
  ],
  ottoman: [
    [1492, 'the Janissaries and the sipahis, with the greatest guns in the world', { horse: .45, shot: .35, guns: 4, fire: 1.25, pike: 1, hshock: 1.3, disc: 1.3, entrench: true }],
    [1610, 'the Janissaries, grown fat on privilege', { horse: .45, shot: .4, guns: 3, fire: 1.05, pike: 1, hshock: 1.2, disc: 1 }],
  ],
  mamluk: [
    [1492, 'the Mamluk horse, who scorn the handgun', { horse: .7, shot: .05, guns: .5, fire: .6, pike: .9, hshock: 1.5, disc: 1.15 }],
  ],
};
const DOCTRINE_ISLAM = [[1492, 'tribal horse and the sultan\'s guard', { horse: .5, shot: .25, guns: 1, fire: .9, pike: .9, hshock: 1.25, disc: 1 }]];
const DOCTRINE_EURO = [[1492, 'pike and shot', { horse: .2, shot: .25, guns: 1.5, fire: 1, pike: 1, hshock: 1.1, disc: 1 }]];
const DOCTRINE_NATIVE = [[1492, 'the war band', { horse: 0, shot: 0, guns: 0, fire: .6, pike: 1, hshock: 1, disc: 1 }]];
// the year the socket bayonet ends the pike
const BAYONET = 1690;
function doctrineOf(civ) {
  const y = yearNow(), C = CIV[civ];
  const list = DOCTRINES[civ] || (MUSLIM.has(civ) ? DOCTRINE_ISLAM : C && C.european ? DOCTRINE_EURO : DOCTRINE_NATIVE);
  let d = list[0]; for (const e of list) if (e[0] <= y) d = e;
  const m = Object.assign({}, d[2]), K = seatOf(civ);
  // the handgun spreads through every army that can buy it: shot rises from a quarter to two-thirds of the foot
  if (C && (C.european || MUSLIM.has(civ))) {
    // the handgun's share of the foot: a third in 1492, over half by 1600, two-thirds by 1650
    const foot = clamp(.3 + (y - 1492) / 160 * .4, .3, .72) * (civ === 'mamluk' ? .2 : 1);
    m.shot = Math.max(m.shot, (1 - m.horse) * foot);
    if (K && has(K, 'flintlock')) m.fire *= 1.15;
    if (K && has(K, 'pike_shot')) { m.pike *= 1.1; m.disc *= 1.05; }
    if (K && has(K, 'standing')) m.disc *= 1.1;
    if (y >= BAYONET && K && has(K, 'flintlock')) { m.shot = 1 - m.horse; m.bayonet = true; }
  }
  if (!K || !has(K, 'gun')) { m.guns = 0; if (C && C.european) m.fire *= .8; }   // crossbows and the first hand-cannon
  return { name: d[1], from: d[0], ...m };
}

// ---------- arms: muskets, horses and field guns from the market ----------
const KIT_GUNS = .5, KIT_HORSE = .6, KIT_CANNON = 3;   // units of the market's 'guns' and 'horses' wares each
function armsMarket(A) {
  const towns = S.kingdoms.filter(K => K.civ === A.civ && K.comp === A.comp && !K.abandoned && mktOf(K));
  return towns.sort((a, b) => Math.hypot(a.fire.tx * T - A.x, a.fire.ty * T - A.y) - Math.hypot(b.fire.tx * T - A.x, b.fire.ty * T - A.y)).slice(0, 3).map(mktOf);
}
// buy n units of a ware for the army: from its own markets first, then from the arms dealers abroad at a premium
function buyArms(A, g, n) {
  if (n <= 0) return 0;
  const ms = [...new Set(armsMarket(A))], C = treasuryOf(A.civ), K = armySeat(A); let got = 0;
  // in peacetime the arsenal is stocked out of surplus, never on credit; at war the crown buys whatever it must
  if (C && !crownAtWar(A.civ)) { const bud = peaceBudget(A.civ) * .5, p0 = ms[0] ? priceIn(ms[0], g) : WARES[g].base; n = Math.min(n, bud / Math.max(.1, p0 * ARMY_COST)); if (n < .05) return 0; }
  for (const m of ms) {
    m.arms = m.arms || {}; m.arms[g] = (m.arms[g] || 0) + (n - got) / ms.length;   // the crown's demand, felt in the price
    const q = Math.min(n - got, Math.max(0, m.stock[g] || 0)); if (q <= 0) continue;
    const cost = q * priceIn(m, g) * ARMY_COST, paid = C ? crownPay(A.civ, cost) : Math.min(cost, Math.max(0, K ? K.gold : 0));
    if (!C && K) K.gold -= paid;
    const take = cost > 0 ? q * paid / cost : q; m.stock[g] -= take; got += take;
    if (paid < cost * .97) return got;
  }
  if (got < n && C && crownAtWar(A.civ)) {
    // the arms dealers of Liège, Nuremberg and Amsterdam, or the horse fairs of the steppe
    const q = n - got, price = ARMY_COST * Math.max(WARES[g].base * 1.7 * Math.pow(lvl(ms[0]), .8), ms[0] ? priceIn(ms[0], g) * 1.1 : 0);   // dearer than buying at home, with the carriage
    const room = C.chest + creditRoom(A.civ), can = Math.min(q, Math.max(0, room * .3) / price);
    if (can > .05) { got += can * crownPay(A.civ, can * price) / (can * price); }
  }
  return got;
}
function equipArmy(A) {
  const D = doctrineOf(A.civ), n = A.men.length; A.doc = D.name;
  const kit = A.kit || (A.kit = { muskets: 0, horses: 0, cannon: 0, powder: 0 });
  if (!n) return;
  const crews = D.guns > 0 && n >= 12 ? Math.min(Math.max(1, Math.round(n * D.guns / 40)), Math.floor(n / 8)) : 0, rest = n - crews * 2, wantH = Math.round(rest * D.horse), wantS = Math.round(rest * D.shot);
  // the market's answer: muskets, remounts and guns bought as the treasury allows; at war the crown buys in haste
  const war = crownAtWar(A.civ), pace = war ? 1 : .35;
  const needM = Math.max(0, wantS - kit.muskets), needH = Math.max(0, wantH - kit.horses), needC = Math.max(0, crews - kit.cannon);
  if (needM) kit.muskets += buyArms(A, 'guns', Math.ceil(needM * pace) * KIT_GUNS) / KIT_GUNS;
  if (needH) kit.horses += buyArms(A, 'horses', Math.ceil(needH * pace) * KIT_HORSE) / KIT_HORSE;
  if (needC && Math.random() < pace) kit.cannon += buyArms(A, 'guns', KIT_CANNON) / KIT_CANNON;
  // powder and shot: little in peace, a great deal at war
  const burn = (Math.min(kit.muskets, wantS) * (war ? .02 : .004) + kit.cannon * (war ? .15 : .02));
  kit.powder = Math.max(0, kit.powder - burn);
  const want = burn * 6 - kit.powder; if (want > 0) kit.powder += buyArms(A, 'guns', want);
  A.powderShort = war && kit.powder < burn * 1.5;
  // the men take up the arms there are: the rest carry pikes and bills
  const nC = Math.min(Math.floor(kit.cannon), crews), nH = Math.min(Math.floor(kit.horses), wantH), nS = Math.min(Math.floor(kit.muskets), wantS);
  A.guns = nC;
  const order = A.men.slice().sort((a, b) => (ARM_ORDER[a.arm] ?? 2) - (ARM_ORDER[b.arm] ?? 2) || (b.vet || 0) - (a.vet || 0));
  let i = 0;
  for (const v of order) v.arm = i < nH ? 'horse' : i < nH + nS ? 'shot' : i < n - nC * 2 ? 'pike' : 'gun', i++;
  A.men.sort((a, b) => ARM_ORDER[a.arm] - ARM_ORDER[b.arm]);
}
// an army's men, counted by arm
function armyArms(A) {
  const c = { horse: 0, shot: 0, pike: 0, gun: 0 }; for (const v of A.men) c[v.arm || 'pike']++;
  return c;
}
// when a soldier falls, his musket or his horse may be lost with him
function loseKit(A, v) {
  const k = A.kit; if (!k) return;
  if (v.arm === 'horse' && Math.random() < .7) k.horses = Math.max(0, k.horses - 1);
  if (v.arm === 'shot' && Math.random() < .5) k.muskets = Math.max(0, k.muskets - 1);
}

// ---------- the field of battle ----------
function battleGround(x, y) {
  const tx = Math.floor(x / T), ty = Math.floor(y / T); let n = 0, wood = 0, hill = 0, wet = 0;
  for (let dy = -6; dy <= 6; dy += 2) for (let dx = -8; dx <= 8; dx += 2) {
    const X = tx + dx, Y = ty + dy; if (!inB(X, Y)) continue; const i = idx(X, Y); n++;
    if (occ[i] === 1) wood++; if (tile[i] === 4 || tile[i] === 5) hill++; if (river[i] || tile[i] < 2) wet++;
  }
  const rough = n ? (wood + hill * 1.5 + wet) / n : 0;
  return { rough, horse: clamp(1 - rough * 1.6, .35, 1), name: wood / Math.max(1, n) > .35 ? 'thickly wooded ground' : rough > .45 ? 'broken, wooded ground' : hill / Math.max(1, n) > .2 ? 'the hills' : wet / Math.max(1, n) > .15 ? 'a river crossing' : wood / Math.max(1, n) > .15 ? 'open ground broken by woods' : 'open ground' };
}
const rainNow = () => S.weather && S.weather.kind === 'rain' && precipAmt() > .2;
// the commander chooses how to fight
function chooseTactic(A, O, D, DO, ground) {
  const a = armyArms(A), o = armyArms(O), n = Math.max(1, A.men.length), m = Math.max(1, O.men.length);
  if (A.inFort) return 'walls';
  if (D.entrench && armyStr(A) < armyStr(O) * 1.05 && A.state !== 'march' && a.shot / n > .3) return 'entrench';
  if (a.horse / n > .3 && ground.horse > .7 && a.horse / n > o.pike / m + .1) return 'charge';
  if (D.volley && a.shot / n > .4) return 'volley';
  if (a.shot / n > o.shot / m + .15 && a.pike / n > .2) return 'firefight';
  return 'push';
}
const TACTIC_TEXT = {
  entrench: n => `${n} throws up earthworks and waits behind them, shot ready`,
  charge: n => `${n} sends its horse against the enemy flanks`,
  volley: n => `${n} fires by ranks in countermarch, rank after rank`,
  firefight: n => `${n} stands off and trusts to its shot`,
  push: n => `${n} levels its pikes and comes on`,
  walls: n => `${n} fights from behind its walls`,
};
// the damage one side does the other in a second of battle
function battleHarm(bt, i, dt) {
  const X = i ? bt.b : bt.a, Y = i ? bt.a : bt.b, D = bt.doc[i], DY = bt.doc[1 - i], t = bt.tac[i], ty = bt.tac[1 - i];
  const x = armyArms(X), y = armyArms(Y), ny = Math.max(1, Y.men.length), q = armyQuality(X, true), ph = bt.phase;
  let h = 0; const src = bt.src[i];
  // the guns, from the first sight of the enemy until the lines close
  if (ph !== 'approach') { const g = (X.guns || 0) * .05 * (D.guns >= 3 ? 1.2 : 1) * (ph === 'melee' ? .4 : 1); h += g; src.guns += g; }
  // musketry: matchlocks fail in the rain, and an army short of powder fires little
  if (ph === 'fire' || ph === 'melee') {
    const wet = rainNow() ? (D.bow ? .8 : D.bayonet ? .7 : .35) : 1;
    let f = x.shot * .012 * D.fire * wet * (X.powderShort ? .5 : 1) * (t === 'volley' ? 1.2 : 1) * (t === 'firefight' ? 1.1 : 1);
    if (ty === 'entrench' || ty === 'walls') f *= .55;              // behind the earthworks
    if (t === 'entrench') f *= 1.3;
    f *= ph === 'melee' ? .5 : 1; h += f; src.fire += f;
  }
  // the push of pike and the charge of horse: pikes keep the horse off the shot
  if (ph === 'melee') {
    const pikeGuard = clamp(y.pike / ny * 2.2, 0, 1), cover = t === 'charge' ? 1.25 : 1;
    let horse = x.horse * .02 * D.hshock * bt.ground.horse * (1.4 - pikeGuard) * cover;
    let pike = x.pike * .014 * D.pike + x.shot * (D.bayonet ? .011 : .004);
    if (ty === 'entrench') { horse *= .4; pike *= .7; }
    if (ty === 'walls') { horse *= .2; pike *= .5; }
    h += horse + pike; src.horse += horse; src.pike += pike;
  }
  return h * q * R(.75, 1.25) * dt;
}

// ---------- camp fever ----------
// typhus and the bloody flux killed more soldiers than battle: a large army long in one camp rots
function campFever(A) {
  const n = A.men.length; if (n < 18) return;
  A.still = A.state === 'march' ? 0 : (A.still || 0) + 1;
  if (A.still < 3 && !A.siege) return;
  const summer = SI && (SI.i === 1 || SI.i === 2) ? 1.6 : SI && SI.i === 3 ? .6 : 1, K = armySeat(A);
  const rate = .004 * Math.min(3, n / 40) * summer * (A.hungry ? 2 : 1) * (A.siege ? 1.6 : 1) * (K && has(K, 'standing') ? .7 : 1) * Math.min(2, A.still / 6 + .5);
  const lose = shuffle(A.men.slice()).slice(0, Math.floor(n * rate + Math.random()));
  for (const v of lose) armyKill(A, v, Math.random() < .3);
  if (lose.length >= 3 && Math.random() < .35) log(`Camp fever runs through ${A.name}: ${plural(lose.length, 'man', 'men')} are carried off by the bloody flux and the spotted fever.`, false, K);
}

// ---------- the doctrines arrive ----------
function doctrineNews() {
  const F = S.flags || (S.flags = {}), seen = F.doctrines || (F.doctrines = {});
  for (const civ of Object.keys(DOCTRINES)) {
    if (!seatOf(civ)) continue; const D = doctrineOf(civ), key = civ + D.from;
    if (seen[civ] === key) continue;
    const first = !seen[civ]; seen[civ] = key; if (first && D.from <= 1492) continue;
    log(`THE MILITARY REVOLUTION: ${capFirst(crownName(civ))} remakes its armies. ${capFirst(D.name)}.`, true, seatOf(civ));
  }
}

// ---------- drawing ----------
// a field gun on its carriage: bronze barrel, spoked wheels, the trail behind
function drawFieldGun(X, Y, f, recoil) {
  const x = Math.round(X - f * recoil * 2);
  fill(x - 6, Y, 13, 1, 'rgba(0,0,0,.22)');
  fill(x - f * 6, Y - 2, 6, 1, '#5a3e24'); fill(x - f * 7, Y - 1, 2, 1, '#4a3420');            // the trail
  const bx = f > 0 ? x - 2 : x - 7; fill(bx, Y - 5, 9, 2, '#a8823e'); fill(bx, Y - 5, 9, 1, '#d0aa5c'); fill(f > 0 ? bx + 9 : bx - 1, Y - 5, 1, 2, '#2a2018');
  fill(x - 2, Y - 4, 4, 4, '#3a2a1a'); fill(x - 1, Y - 3, 2, 2, '#7a5a34'); fill(x - 2, Y - 2, 4, 1, '#2a1e12');
}
// a horse, seen from the side, with its rider's saddle cloth in the crown's colours
function drawHorse(X, Y, f, step, moving, coat, cloth) {
  const c = rgb(coat), d = rgb(mul(coat, .75)), leg = moving ? Math.floor(step / 2) % 2 : 2;
  fill(X - 5, Y, 11, 1, 'rgba(0,0,0,.2)');
  for (const [lx, ph] of [[-4, 0], [-2, 1], [2, 0], [4, 1]]) fill(X + lx * f, Y - 3 + (leg === ph ? 1 : 0), 1, 3 - (leg === ph ? 1 : 0), d);
  fill(X - 5, Y - 6, 11, 3, c); fill(X - 5, Y - 6, 11, 1, rgb(mix(coat, [255, 240, 210], .2)));
  const nx = f > 0 ? X + 5 : X - 6, hx = f > 0 ? X + 6 : X - 8;
  fill(nx, Y - 9, 2, 4, c); fill(hx, Y - 10, 3, 2, c); fill(f > 0 ? hx + 2 : hx, Y - 9, 1, 1, '#1a1410');   // neck and head
  fill(f > 0 ? nx - 1 : nx + 2, Y - 9, 1, 3, d);         // mane
  fill(X - f * 6, Y - 6, 1, 4, d);                       // tail
  fill(X - 2, Y - 7, 5, 3, rgb(cloth));                  // saddle cloth
}
const HORSE_COATS = [[120, 80, 50], [70, 50, 36], [150, 110, 70], [200, 196, 186], [40, 34, 30]];

// a soldier of a field army, by his arm
function drawArmyMan(r, time) {
  const A = S.kingdoms[r.k], civ = A.civ, look = soldierLook(civ, A, r), X = Math.round(r.x), Y = Math.round(r.y), f = r.face;
  const fighting = r.fightT > 0, euro = CV(A).european;
  if (r.arm === 'horse') {
    const moving = r.state === 'march';
    drawHorse(X, Y, f, r.step, moving, HORSE_COATS[r.v.id % HORSE_COATS.length], A.banner);
    const rider = Object.create(r); rider.y = r.y - 5; rider.state = 'sit'; rider.path = [];
    drawPerson(rider, time, look);
    const ry = Y - 5, thrust = fighting && r.melee && Math.floor(r.anim * 3) % 2 ? 2 * f : 0;
    if (fighting && r.melee) fill((f > 0 ? X + 3 : X - 9) + thrust, ry - 8, 7, 1, '#c8ccd4');   // the levelled lance or sabre
    else { fill(X + 2 * f, ry - 15, 1, 12, '#6a4a30'); fill(X + 2 * f, ry - 16, 1, 1, '#c8ccd4'); if (r.v.id % 3 === 0) fill(X + 2 * f + f, ry - 15, 1, 2, rgb(A.banner)); }   // lance upright, with pennon
    if (civ === 'polish' && yearNow() >= 1576) { fill(X - 3 * f, ry - 14, 1, 7, '#e8e4dc'); fill(X - 3 * f - f, ry - 13, 1, 5, '#b8b4ac'); }   // the hussar's wings
  } else {
    drawPerson(r, time, look);
    if (!euro) { drawWeapon(r, civ, false, time, fighting); return; }
    if (r.arm === 'pike') {
      if (r.melee) {   // the push of pike: levelled at the enemy, wherever he stands
        const [dx, dy] = r.dir || [f, 0], L = Math.hypot(dx, dy * .8) || 1, ux = dx / L, uy = dy * .8 / L, push = Math.floor(r.anim * 2) % 2 ? 1 : 0;
        for (let k = 1; k <= 14; k++) fill(Math.round(X + ux * (k + push)), Math.round(Y - 8 + uy * (k + push)), 1, 1, k === 14 ? '#d8dce4' : '#7a5a38');
      }
      else { fill(X + 2 * f, Y - 20, 1, 18, '#7a5a38'); fill(X + 2 * f, Y - 22, 1, 2, '#d8dce4'); }   // shouldered
    } else if (r.arm === 'shot') {
      const aim = fighting;
      if (aim) { fill(f > 0 ? X + 1 : X - 7, Y - 8, 7, 1, '#5a3a24'); fill(f > 0 ? X + 8 : X - 8, Y - 8, 1, 1, '#2a2a2e'); if (r.flash > 0) { fill(f > 0 ? X + 9 : X - 10, Y - 9, 2, 2, '#ffd060'); emissive.push([f > 0 ? X + 9 : X - 10, Y - 9, 2, 2, '#ffe090']); lights.push([X + f * 9, Y - 8, 10, .8]); } }
      else drawWeapon(r, civ, true, time, false);
      fill(X - f, Y - 6, 1, 2, '#c8a860');                // the bandolier of powder charges
    } else {
      const sw = fighting && Math.floor(r.anim * 2) % 2; fill(X + 2 * f, Y - 11 + (sw ? 2 : 0), 1, 9, '#6a4a30'); fill(X + 2 * f, Y - 12 + (sw ? 2 : 0), 1, 1, '#3a3028');   // rammer and sponge
    }
  }
  if (r.isGen && r.state !== 'dead') { const gy = Y - (r.arm === 'horse' ? 5 : 0); flagPole(X - 4, gy - 22, 14, time, A, 5); fill(X - 1, gy - 15, 3, 1, '#f4d050'); fill(X, gy - 16, 1, 1, '#fff2a0'); }
}
