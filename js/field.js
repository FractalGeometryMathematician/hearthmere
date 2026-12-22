'use strict';
/* Field battles. When an army marches on a town, the defending crown may gather a relief army from its other towns
   and stand across the invader's road. The two hosts meet in open country, in lines, and fight until one side's
   nerve breaks: an army runs once it has lost about two men in five. A beaten relief army flees home, losing more
   men in the rout, and the invaders march on to the siege. A beaten invading army is driven off and the war turns.
   A crown too weak to meet the enemy in the field keeps behind its walls and waits for the siege. */

const FIELD_MIN = 6, BREAK_AT = .5;   // a formed army stands until half its men are down
const reliefLive = rd => rd.relief ? rd.relief.units.filter(u => !u.routed && u.state !== 'dead' && u.state !== 'home' && u.state !== 'flee') : [];
const fieldFoes = (rd, r) => rd.relief && rd.relief.engaged && !rd.relief.over && r.landWar ? reliefLive(rd) : null;

function battlePlace(x, y) {
  let best = null, bd = 1e9; for (const K of S.kingdoms) { const d = Math.hypot(K.fire.tx * T - x, K.fire.ty * T - y); if (d < bd) { bd = d; best = K; } }
  return best ? best.name : 'the road';
}
// the defending crown decides whether to meet the enemy in the field, and where
// atWalls: the invaders are already before a walled town. A field army has no room inside a town's walls, so it
// draws up in the open before them and fights there; only if it is beaten may the invaders dig in for a siege
function raiseRelief(rd, atWalls) {
  const w = S.wars.find(x => x.id === rd.war), A = S.kingdoms[rd.att], D = S.kingdoms[rd.def], L = rd.marchers[0] || rd.raiders.find(r => r.landWar && fighting(r));
  if (!w || !L || rd.relief) return;
  const close = !L.path || L.path.length < 18;
  if (close && !(atWalls && wallUp(D))) return;      // too close to an open town: the fight will be at its gates
  const foeN = rd.raiders.filter(r => r.landWar && !r.routed && r.state === 'march').length; if (foeN < 6) return;
  // every town of the crown on that landmass sends what it can spare; the town under threat keeps a garrison
  const towns = S.kingdoms.filter(K => K.civ === D.civ && K.comp === D.comp && !S.raids.some(o => o !== rd && o.def === K.id)).sort((a, b) => Math.hypot(a.fire.tx - D.fire.tx, a.fire.ty - D.fire.ty) - Math.hypot(b.fire.tx - D.fire.tx, b.fire.ty - D.fire.ty));
  const pool = [];
  // the crown's field army marches to bar the road first (armies.js)
  const fa = armyFor(D), det = []; if (fa) det.push(...armyDetach(fa, Math.min(Math.ceil(fa.men.length * .9), Math.max(Math.ceil(foeN * 1.5), Math.ceil(fa.men.length * .6))))); pool.push(...det);
  // the towns' garrisons make up the numbers only where the army is too thin to stand alone
  for (const K of towns) {
    if (pool.length >= foeN) break;
    const ss = soldiersOf(K).filter(v => !v.hidden && !v.wounded && v.state !== 'defend'), keep = garrisonKeep(K) + (K === D ? 2 : 0);
    pool.push(...ss.slice(0, Math.max(0, ss.length - keep))); if (pool.length >= foeN * 1.5) break;
  }
  // short of men at home, the crown turns its own army around: it is recalled from its campaign to meet the invaders
  let recalled = null;
  if (pool.length < foeN) {
    const o = S.raids.find(o => o !== rd && o.war && o.kind === 'land' && o.att >= 0 && S.kingdoms[o.att] && S.kingdoms[o.att].civ === D.civ && S.kingdoms[o.att].comp === D.comp && (o.phase === 'land' || o.phase === 'muster') && !o.recalled && !(o.relief && o.relief.engaged));
    // an army still mustering, on the march or sitting before an enemy town: all can be turned around
    const men = o ? o.raiders.filter(r => r.landWar && r.v && !r.routed && ['muster', 'ready', 'march', 'seek', 'attack', 'siege'].includes(r.state)) : [];
    if (men.length >= 4 && pool.length + men.length >= Math.max(FIELD_MIN, foeN * .6)) { recalled = { o, men }; pool.unshift(...men); }
  }
  const n = Math.min(pool.length, Math.max(Math.ceil(foeN * 1.5), det.length));
  if (n < Math.max(FIELD_MIN, foeN * (close ? .45 : .6))) {   // with its own walls at its back an army will offer battle against longer odds
    for (const v of det) if (!fa.men.includes(v)) fa.men.push(v);   // the army stays in its camp
    if (rd.weakTold) return; rd.weakTold = true;
    log(fa ? `${capFirst(fa.name)} is too weak to meet the ${fieldAdj(A)} army in the field and keeps to its camp. ${D.name} must stand alone behind its own garrison.` : `The ${CV(D).adj} have no army to meet the ${fieldAdj(A)} in the field. ${D.name} must stand alone behind its own garrison.`, false, D);
    return;
  }
  let rx, ry, bx, by;
  if (close) {
    // before the walls, between the town and the enemy, out of bowshot of neither
    const gx = (D.fire.tx + .5) * T, gy = D.fire.ty * T, ux = L.x - gx, uy = L.y - gy, ud = Math.hypot(ux, uy) || 1, out = (wallRAt(D, Math.atan2(uy, ux)) + 8) * T;
    rx = gx + ux / ud * out; ry = gy + uy / ud * out; bx = gx + ux / ud * (out + 80); by = gy + uy / ud * (out + 80);
  } else {
    // the blocking position: a stretch of the invaders' road a good way short of the town, on the most open ground
    // along it (a commander who means to fight in line wants a field, not a wood)
    const p = L.path; let i = Math.floor(p.length * .55), bs = 1e9;
    for (let j = Math.floor(p.length * .4); j <= Math.floor(p.length * .7); j += 2) { const s = battleGround(p[j][0], p[j][1]).rough + Math.abs(j - p.length * .55) / p.length; if (s < bs) { bs = s; i = j; } }
    [rx, ry] = p[i]; [bx, by] = p[Math.max(0, i - 10)];
  }
  const d = Math.hypot(bx - rx, by - ry) || 1;
  const army = pool.slice(0, n);
  for (const v of det) if (!army.includes(v) && !fa.men.includes(v)) fa.men.push(v);
  const rl = rd.relief = { units: [], rally: [rx, ry], fx: (bx - rx) / d, fy: (by - ry) / d, t: 0, n0: n, engaged: false, over: false };
  if (recalled) {
    const { o, men } = recalled, taken = new Set(army.filter(x => men.includes(x)));
    o.raiders = o.raiders.filter(r => !taken.has(r)); o.recalled = true;
    for (const r of o.raiders) if (r.landWar && (fighting(r) || r.state === 'muster' || r.state === 'ready')) { r.state = 'flee'; r.path = null; }   // the rest go home
    if (o.phase === 'muster') o.phase = 'land';
    for (const r of taken) { Object.assign(r, { rd, relief: true, wallAware: true, state: 'march', path: null, target: null, foe: null, rep: R(0, 1.5), t: 0 }); r.slot = rl.units.length; rl.units.push(r); }
    log(`The ${CV(D).adj} army marching on ${S.kingdoms[o.def].name} is recalled, and turns back to meet the ${fieldAdj(A)} invaders.`, true, D);
  }
  for (const v of army) {
    if (v.rd) continue;   // a recalled soldier, already in the field
    interrupt(v); v.guard = null; const j = S.villagers.indexOf(v); if (j >= 0) S.villagers.splice(j, 1);
    const K = S.kingdoms[v.k];
    const u = { v, k: v.k, rd, relief: true, wallAware: true, landWar: true, x: v.x, y: v.y, hp: v.hp, state: 'march', path: null, target: null, face: 1, step: 0, rep: R(0, 1.5), fightT: 0, loot: 0, routed: false, fails: 0, anim: 0, speed: v.speed, skin: v.skin, t: 0, ranged: rangedKind(K) };
    u.slot = rl.units.length; rl.units.push(u); raiders.push(u); event(v, `marched out to meet the ${fieldAdj(A)} in the field`);
  }
  rl.where = battlePlace(rx, ry);
  log(close ? `${fa ? capFirst(fa.name) : `The ${CV(D).adj} army`}, ${n} strong, draws up in battle order before the walls of ${D.name} to offer battle to the ${fieldAdj(A)}.`
    : `${capFirst(CIV[D.civ].crown)} gathers ${plural(n, CV(D).soldier)} to bar the road to ${D.name}. They take up their position near ${rl.where}.`, true, D);
}
const fieldAdj = K => CV(K).adj;
// a place in the line: ranged men in front, facing the enemy's road
function reliefSlot(rl, j, front) {
  const cols = 12, rank = Math.floor(j / cols) + (front ? 0 : 1), file = (j % cols) - (cols - 1) / 2;
  return [rl.rally[0] - rl.fy * file * 3.5 - rl.fx * rank * 4, rl.rally[1] + rl.fx * file * 3.5 - rl.fy * rank * 4];
}
function updField(rd, dt) {
  if (rd.wantRelief) { const L = rd.marchers[0]; if (L && L.path && L.path.length) { rd.wantRelief = false; raiseRelief(rd); } else if (rd.t > 20) rd.wantRelief = false; }
  const rl = rd.relief; if (!rl) return;
  rl.t += dt; rl.eng0 = rl.eng1 || new Map(); rl.eng1 = new Map();
  const D = S.kingdoms[rd.def], A = S.kingdoms[rd.att], live = reliefLive(rd), enemy = rd.raiders.filter(r => r.landWar && fighting(r));
  for (const u of rl.units) {
    if (u.state === 'dead' || u.state === 'home') continue;
    if (u.hp <= 0 && !u.routed) {
      u.routed = true; u.state = 'flee'; u.path = null;
      if (Math.random() < .7) { u.state = 'dead'; fallAt(u); const K = S.kingdoms[u.k]; if (K) K.graves++; rl.dead = (rl.dead || 0) + 1; if (Math.random() < .3) log(`${fullName(u.v)} of ${K ? K.name : 'the army'} fell at the battle near ${rl.where}.`, true, K); continue; }
    }
    if (u.state === 'flee') { updRaider(u, dt); continue; }
    if (u.bFoe && !rl.engaged && banditFight(u, dt)) continue;   // robbers met on the road (highroads.js)
    if (rl.over) continue;
    // in the battle: the army keeps its formation until the lines meet
    const px = u.x, py = u.y;
    if (rl.engaged) { u.state = 'seek'; fieldStep(u, rl, 'd', enemy, dt, S.kingdoms[u.k]); wallBlock(u, px, py); continue; }
    // on the road to the field: a column of threes behind the head, which takes the road (roads.js) to the rally point
    if (!rl.formed) {
      const H = rl.head && rl.head.state !== 'dead' && rl.head.state !== 'flee' && !rl.head.routed ? rl.head : (rl.head = u);
      if (u === H) {
        if (!u.path && !rl.noPath) { u.wallAware = true; u.path = pathFor(u, boxed((x, y) => Math.hypot(x * T - rl.rally[0], y * T - rl.rally[1]) < 24, Math.floor((rl.rally[0] - 24) / T), Math.floor((rl.rally[1] - 24) / T), Math.ceil((rl.rally[0] + 24) / T), Math.ceil((rl.rally[1] + 24) / T))); if (!u.path) rl.noPath = true; }
        if (!u.path || stepPath(u, dt, u.speed * .6)) { u.path = null; rl.formed = true; }
        const C = rl.col || (rl.col = { x: u.x, y: u.y, trail: [], men: rl.units, guns: 0, path: null });
        C.x = u.x; C.y = u.y; C.men = rl.units; C.path = u.path; trailPush(C); u.state = 'march'; u.anim += dt;
      } else if (rl.col) {
        const j = rl.units.indexOf(u) - (rl.units.indexOf(H) < rl.units.indexOf(u) ? 1 : 0), [sx, sy, fc] = marchSlot(rl.col, j + COL_FILES), dd = Math.hypot(sx - u.x, sy - u.y);
        if (dd < 5) { const st = Math.min(dd, PACE * GS * u.speed * dt); if (dd > .01) { u.x += (sx - u.x) / dd * st; u.y += (sy - u.y) / dd * st; } u.face = fc; } else toSlot(u, sx, sy, dt, u.speed * TRIP_PACE * .75 * 1.6);
        u.state = 'march'; u.anim += dt;
      }
      wallBlock(u, px, py); continue;
    }
    // at the field: deploy from column into line and hold it
    const [x, y] = reliefSlot(rl, u.slot, !!u.ranged);
    if (toSlot(u, x, y, dt, GS * u.speed * .9)) { u.state = 'ready'; u.face = rl.fx > 0 ? 1 : -1; } else { u.state = 'march'; u.anim += dt; }
    wallBlock(u, px, py);
  }
  if (rl.over) return;
  // the armies come in sight of each other: battle is joined
  if (!rl.engaged) {
    const close = enemy.some(r => live.some(u => Math.hypot(r.x - u.x, r.y - u.y) < 160));
    // if the invaders reach the town first, the relief army comes on to lift the siege
    if (close || (rd.arrived && rl.t > 10)) {
      rl.engaged = true; rl.fa0 = Math.max(1, enemy.length); rl.fd0 = Math.max(1, live.length);
      // named for the town nearest where the two armies actually meet, not where the first man of either stands
      const near = enemy.filter(r => live.some(u => Math.hypot(r.x - u.x, r.y - u.y) < 160)), meet = near.length ? near.concat(live.filter(u => enemy.some(r => Math.hypot(r.x - u.x, r.y - u.y) < 160))) : live.concat(enemy);
      const all = live.concat(enemy), gx = meet.reduce((s, u) => s + u.x, 0) / meet.length, gy = meet.reduce((s, u) => s + u.y, 0) / meet.length;
      rl.where = battlePlace(gx, gy);
      log(`The Battle of ${rl.where}! ${plural(rl.fa0, CV(A).adj + ' ' + CV(A).soldier)} against ${plural(rl.fd0, CV(D).adj + ' ' + CV(D).soldier)}, on ${battleGround(gx, gy).name}.`, true, D);
      for (const r of enemy) if (r.state === 'march') { r.state = 'seek'; r.path = null; r.target = null; }
      makeForm(rl, enemy, live, A, D);
    } else if (rl.formed && (rl.waitT = (rl.waitT || 0) + dt) > 360) { endRelief(rd, null); }
    return;
  }
  if (rl.form) formPhase(rd, rl, dt, A, D);
  // morale: an army breaks once it has lost about two men in five; a great captain holds his men longer
  const lossA = 1 - enemy.length / rl.fa0, lossD = 1 - live.length / rl.fd0;
  const brkA = BREAK_AT + (rd.gen ? .15 : 0), brkD = BREAK_AT;
  if (lossD >= brkD || !live.length) endRelief(rd, 'att');
  else if (lossA >= brkA || !enemy.length) endRelief(rd, 'def');
}
function endRelief(rd, winner) {
  const rl = rd.relief; if (!rl || rl.over) return; rl.over = true;
  const D = S.kingdoms[rd.def], A = S.kingdoms[rd.att], w = S.wars.find(x => x.id === rd.war);
  const live = reliefLive(rd), enemy = rd.raiders.filter(r => r.landWar && fighting(r));
  const size = rl.fa0 + rl.fd0;
  if (winner === 'att') {
    // the beaten army runs, and the victors' horse cuts down the stragglers
    let cut = 0; for (const u of live) { u.state = 'flee'; u.path = null; if (Math.random() < .3) { u.state = 'dead'; fallAt(u); cut++; const K = S.kingdoms[u.k]; if (K) K.graves++; } }
    log(`Victory for the ${CV(A).adj} at ${rl.where}! The ${CV(D).adj} army breaks and runs, leaving ${(rl.dead || 0) + cut} ${(rl.dead || 0) + cut === 1 ? 'man' : 'men'} dead on the field. The road to ${D.name} lies open.`, true, A);
    if (w) { w.wins[A.civ] = (w.wins[A.civ] || 0) + 1; w.battles++; scoreBattle(w, A.civ, D.civ, size); }
    if (typeof stabHit === 'function' && S.crowns && S.crowns[D.civ]) stabHit(D.civ, -3);
    for (const r of enemy) { r.state = 'march'; r.path = null; r.target = null; r.foe = null; }
    rd.col = null;   // the column forms afresh from where the battle left it, not on the road it marched before
    rd.arrived = false; rd.t = Math.min(rd.t, 100);   // the campaign goes on
  } else if (winner === 'def') {
    log(`The ${CV(D).adj} win the battle at ${rl.where}! The ${CV(A).adj} army breaks and flees for home.`, true, D);
    for (const r of rd.raiders) if (fighting(r) || r.state === 'muster' || r.state === 'ready') { r.state = 'flee'; r.path = null; if (r.landWar && Math.random() < .15) r.state = 'dead'; }
    rd.broken = true;
    for (const u of live) { u.state = 'flee'; u.path = null; }
  } else {
    log(`The ${CV(D).adj} army near ${rl.where} never met the enemy, and goes home.`, false, D);
    for (const u of live) { u.state = 'flee'; u.path = null; }
  }
}
// when the campaign ends, whatever is left of the relief army goes home
function disbandRelief(rd) { if (!rd.relief) return; for (const u of rd.relief.units) if (u.state !== 'dead' && u.state !== 'home' && u.state !== 'flee') { u.state = 'flee'; u.path = null; } rd.relief.over = true; }

/* ---------- battle order ----------
   How an army draws up depends on who it is. Pike-and-shot armies, and the older armies of Europe before guns,
   stand in dense blocks of pikes or halberds with their shooters out on the wings. An army of muskets stands in a
   long two-deep line. Everyone else fights as skirmishers, loose and spread out, hard to hit and quick to close.
   The battle has three stages: the armies deploy facing each other, they close in volleys of shot and arrows,
   and when the lines meet it becomes a melee. */
function formStyle(K) { if (!K) return 'skirmish'; if (!CV(K).european) return 'skirmish'; return has(K, 'pike_shot') || !has(K, 'gun') ? 'block' : 'line'; }
function makeForm(rl, au, du, A, D) {
  const c = us => [us.reduce((s, u) => s + u.x, 0) / us.length, us.reduce((s, u) => s + u.y, 0) / us.length];
  const [ax, ay] = c(au), [dx, dy] = c(du), d = Math.hypot(dx - ax, dy - ay) || 1;
  let mx = (ax + dx) / 2, my = (ay + dy) / 2;
  // a battlefield wants open ground: the clearest stretch of country near where the armies meet
  const cx0 = Math.floor(mx / T), cy0 = Math.floor(my / T), comp = landComp[idx(cx0, cy0)], nx0 = (dx - ax) / d, ny0 = (dy - ay) / d;
  // the field is scored over the ground the two ranks will actually stand on and the strip between them: a river
  // (other than at a bridge) under a rank or between the lines rules the place out, rough ground counts against it
  const px0 = -ny0, py0 = nx0, hw = Math.max(6, Math.ceil(Math.max(au.length, du.length) * 3.5 / 2 / T) + 1), gh = Math.ceil(clamp(d * .8, 60, 110) / 2 / T) + 1;
  const wet = (x, y) => { if (!inB(x, y)) return true; const i = idx(x, y); return tile[i] < 2 || (river[i] && !isRoad(i)); };
  // nor within or hard under a town's walls: a rank laid out there would leave its men pressed against the masonry at the
  // gate (the invaders, come up to the walls before the relief arrived, march back out to meet it in the open)
  const walled = S.kingdoms.filter(K => !K.abandoned && wallUp(K) && Math.hypot(K.fire.tx - cx0, K.fire.ty - cy0) < 80).map(K => [K.fire.tx, K.fire.ty, wallRMax(K) + 4]);
  const walls = (x, y) => walled.some(([wx, wy, wr]) => Math.abs(x - wx) < wr && Math.hypot(x - wx, y - wy) < wr);
  let best = 1e9;
  for (let oy = -30; oy <= 30; oy += 3) for (let ox = -30; ox <= 30; ox += 3) {
    const tx = cx0 + ox, ty = cy0 + oy; if (!inB(tx, ty) || blocked(tx, ty) || wet(tx, ty) || (comp && landComp[idx(tx, ty)] !== comp)) continue;
    let bad = 0;
    for (let k = -hw; k <= hw; k++) for (const s of [-gh, gh]) {           // the two ranks
      const x = Math.round(tx + px0 * k + nx0 * s), y = Math.round(ty + py0 * k + ny0 * s);
      if (wet(x, y) || walls(x, y)) bad += 10; else if (blocked(x, y)) bad += 2;
    }
    for (let s = -gh; s <= gh; s++) for (const k of [-hw >> 1, 0, hw >> 1]) {   // the ground they cross to close
      const x = Math.round(tx + px0 * k + nx0 * s), y = Math.round(ty + py0 * k + ny0 * s); if (wet(x, y) || walls(x, y)) bad += 12;
    }
    const sc = bad * 4 + Math.hypot(ox, oy) * .5; if (sc < best) { best = sc; mx = (tx + .5) * T; my = (ty + .5) * T; }
  }
  const F = rl.form = { mx, my, nx: (dx - ax) / d, ny: (dy - ay) / d, gap: clamp(d * .8, 60, 110), phase: 'deploy', t: 0, style: { a: formStyle(A), d: formStyle(D) } };
  for (const [side, us] of [['a', au], ['d', du]]) {
    const r = us.filter(u => u.ranged), m = us.filter(u => !u.ranged);
    F[side + 'n'] = { r: r.length, m: m.length };
    r.forEach((u, i) => { u.fs = i; u.fr = true; u.jx = R(-3, 3); u.jy = R(-3, 3); });
    m.forEach((u, i) => { u.fs = i; u.fr = false; u.jx = R(-3, 3); u.jy = R(-3, 3); });
    rankFiles(F, side, us);
  }
  // the order of battle as it really stands: how many carry firearms or bows, how many fight hand to hand
  const say = (K, us) => {
    const m = us.filter(u => u.ranged === 'musket').length, b = us.filter(u => u.ranged && u.ranged !== 'musket').length, h = us.length - m - b;
    const parts = []; if (m) parts.push(plural(m, gameYear() < 1550 ? 'arquebusier' : 'musketeer'));   /* (the arquebus until the musket came in, about 1550) */ if (b) parts.push(plural(b, 'archer')); if (h) parts.push(`${plural(h, CV(K).soldier)} with pike and blade`);
    return `in a single rank of ${parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts[0] || 'men'}`;
  };
  log(`The armies draw up for battle: the ${CV(A).adj} ${say(A, au)}, the ${CV(D).adj} ${say(D, du)}.`, false, D);
}
// the single rank: the shot spread evenly along it so the whole front can fire, the pikes and blades between them
function rankFiles(F, side, us) {
  const r = us.filter(u => u.ranged), m = us.filter(u => !u.ranged), n = us.length, order = new Array(n).fill(null);
  r.forEach((u, j) => { let f = Math.min(n - 1, Math.round((j + .5) * n / r.length - .5)); while (order[f]) f = (f + 1) % n; order[f] = u; });
  let k = 0; for (let f = 0; f < n; f++) if (!order[f]) order[f] = m[k++];
  order.forEach((u, f) => { if (u) u.ff = f; }); F[side + 'w'] = n;
}
// where a man stands in his army's order of battle
function formSlot(F, side, u) {
  const s = side === 'a' ? -1 : 1, bx = F.nx * s, by = F.ny * s, px = -F.ny, py = F.nx;   // back (away from the enemy) and along the line
  const off = F.gap / 2 - ((F.adv && F.adv[side]) || 0), cx = F.mx + F.nx * s * off, cy = F.my + F.ny * s * off, st = F.style[side], N = F[side + 'n'];   // (adv: a side that formed first and went straight in)
  let file, rank;
  // every army draws up in a single rank, shoulder to shoulder, facing the enemy's rank across the field: the shot
  // where they can fire, the pikes and blades between them. Native warriors stand a little looser
  if (u.ff !== undefined) {
    const n = F[side + 'w'] || 1, sp = st === 'skirmish' ? 5 : 3.5;
    file = (u.ff - (n - 1) / 2) * sp;
    return [cx + px * file, cy + py * file];
  }
  if (st === 'line') {
    // shooters in the front rank, the rest behind them, two deep
    const n = N.r + N.m, cols = Math.max(6, Math.ceil(n / 2)), i = u.fr ? u.fs : N.r + u.fs;
    file = (i % cols - (cols - 1) / 2) * 3.5; rank = Math.floor(i / cols) * 4;   // shoulder to shoulder, as on the drill ground
  } else if (st === 'block') {
    // blocks of pikes four wide, shot on both wings
    const nb = Math.max(1, Math.ceil(N.m / 16)), bw = 4 * 3.5 + 6;
    if (!u.fr) { const b = u.fs % nb, j = Math.floor(u.fs / nb); file = (b - (nb - 1) / 2) * bw + (j % 4 - 1.5) * 3.5; rank = Math.floor(j / 4) * 3.5; }
    else { const w = u.fs % 2 ? 1 : -1, j = Math.floor(u.fs / 2); file = w * (nb * bw / 2 + 3 + (j % 3) * 4); rank = Math.floor(j / 3) * 4; }
  } else {
    // skirmishers: a wide, ragged screen
    const n = N.r + N.m, cols = Math.max(5, Math.ceil(n / 3)), i = u.fr ? u.fs : N.r + u.fs;
    file = (i % cols - (cols - 1) / 2) * 11 + u.jx; rank = Math.floor(i / cols) * 10 + u.jy + (i % 2) * 4;
  }
  return [cx + px * file + bx * rank, cy + py * file + by * rank];
}
function fieldStep(u, rl, side, foes, dt, K) {
  if (rl.form && u.fs === undefined) { const N = rl.form[side + 'n']; u.fr = !!u.ranged; u.fs = u.fr ? N.r++ : N.m++; u.jx = R(-3, 3); u.jy = R(-3, 3); u.ff = rl.form[side + 'w'] = (rl.form[side + 'w'] || 0) + 1; u.ff--; }
  const F = rl.form, block = F && F.style[side] === 'block' && !u.ranged, loose = F && F.style[side] === 'skirmish';
  const mul = (K ? armsMul(K) : 1) * (u.v ? fightMul(u.v) : 1) * (block ? 1.15 : 1);
  u.loose = loose;
  const hit = f => { u.foe = f; rl.eng1.set(f, (rl.eng1.get(f) || 0) + 1); engage(u, f, dt, K, mul); };
  if (!F || (F.phase === 'melee' && F.t > 30)) {   // no order of battle, or the lines have broken up after long fighting
    const f = pickFoe(u, foes, u.ranged ? 66 : 54, rl.eng0); if (f) return hit(f);
    // pursuit stays on the field: men do not chase a straggler across the country to the walls of another town
    const n = nearestOf(foes, u, 26 * T); if (n) { u.foe = null; toSlot(u, n.x, n.y, dt, u.speed * 1.1); u.anim += dt; }
    else if (rl.rally) { u.foe = null; const [rx, ry] = rl.rally; if (Math.hypot(rx - u.x, ry - u.y) > 20) { toSlot(u, rx, ry, dt, u.speed); u.anim += dt; } }
    return;
  }
  // shooters fire as soon as the enemy is in range, from where they stand
  // (they hold their fire until they stand in the rank: a line that halts man by man as each comes in range is no line)
  // (in the line means near his place in it: the ranks are jostled by the men either side and never stand to the inch)
  if (u.ranged && (F.phase === 'fire' || F.phase === 'charge') && Math.hypot(...formSlot(F, side, u).map((c, k) => c - (k ? u.y : u.x))) < 16) { const f = pickFoe(u, foes, 70, rl.eng0); if (f && Math.hypot(f.x - u.x, f.y - u.y) > 15) return hit(f); }
  // anyone the enemy reaches fights where he stands
  const close = nearestOf(foes, u, F.phase === 'melee' ? 11 : 9); if (close) return hit(close);
  if (F.phase === 'melee' && u.ranged) { const f = pickFoe(u, foes, 40, rl.eng0); if (f) return hit(f); }
  const [x, y] = formSlot(F, side, u);
  u.foe = null;
  if (toSlot(u, x, y, dt, F.phase === 'deploy' ? u.speed * 1.4 : F.phase === 'charge' ? u.speed * 1.1 : u.speed * (loose ? .8 : .55))) { u.atSlot = true; u.face = (side === 'a' ? F.nx : -F.nx) >= 0 ? 1 : -1; }
  else { u.atSlot = false; u.anim += dt; }
}
function formPhase(rd, rl, dt, A, D) {
  const F = rl.form; F.t += dt;
  const dl = reliefLive(rd), al = rd.raiders.filter(r => r.landWar && fighting(r)), all = dl.concat(al);
  // the ranks close up over the fallen, so the line stays unbroken
  if (F.phase !== 'melee' && (F.rk = (F.rk || 0) - dt) <= 0) { F.rk = 3; rankFiles(F, 'd', dl); rankFiles(F, 'a', al); }
  // how far apart the two bodies of men really stand: the narration waits for the men, not the other way round
  const ctr = us => us.length ? [us.reduce((s, u) => s + u.x, 0) / us.length, us.reduce((s, u) => s + u.y, 0) / us.length] : null;
  const ca = ctr(al), cd = ctr(dl), sep = ca && cd ? Math.hypot(ca[0] - cd[0], ca[1] - cd[1]) : 0;
  // and how many of the smaller side actually have an enemy within musket shot, or within arm's reach
  const share = rr => { const [s, o] = al.length <= dl.length ? [al, dl] : [dl, al]; if (!s.length) return 0; let n = 0; for (const u of s) if (o.some(e => Math.abs(e.x - u.x) < rr && Math.abs(e.y - u.y) < rr && Math.hypot(e.x - u.x, e.y - u.y) < rr)) n++; return n / s.length; };
  // the firefight is told when the men are truly within range of each other, not when the order is given
  if (F.meleeLog && share(14) >= .3) { F.meleeLog = false; log(`The lines meet at ${rl.where}, and it comes to ${F.style.a === 'block' || F.style.d === 'block' ? 'push of pike' : 'hand to hand'}.`, false, D); }
  if (F.fireLog && ((sep < 90 && share(66) >= .3) || F.phase === 'charge' || F.phase === 'melee')) { F.fireLog = false; if (F.phase === 'fire') log(`At ${rl.where} the two lines halt within range and open fire on each other, rank against rank.`, false, D); }
  if (F.phase === 'deploy') {
    // each army must be in line, not just the two together: a column still coming up the road is not deployed
    const inLine = (u, side) => Math.hypot(...formSlot(F, side, u).map((c, k) => c - (k ? u.y : u.x))) < 16;
    const formed = (us, side) => !us.length || us.filter(u => inLine(u, side)).length >= us.length * .75;
    // no army waits on the enemy's convenience: the side in line first goes straight in, to catch the other still
    // filing out of column
    F.adv = F.adv || { a: 0, d: 0 }; const fa = F.adv.a > 0 || formed(al, 'a'), fd = F.adv.d > 0 || formed(dl, 'd');   // (a side already going in is in line)
    const fold = () => {   // fold the two sides' advances back into one field: the midpoint moves toward the slower side
      const s0 = F.gap / 2 - F.adv.a, s1 = F.gap / 2 - F.adv.d; F.mx += F.nx * (s1 - s0) / 2; F.my += F.ny * (s1 - s0) / 2; F.gap = s0 + s1; F.adv = { a: 0, d: 0 };
    };
    for (const [side, ok, other] of [['a', fa, fd], ['d', fd, fa]]) if (ok && !other) {
      if (!F.adv[side] && !F['goLog' + side]) { F['goLog' + side] = true; const K = side === 'a' ? A : D; log(`At ${rl.where} the ${CV(K).adj} are in line first, and go straight in before the ${CV(side === 'a' ? D : A).adj} have finished deploying.`, false, D); }
      F.adv[side] = Math.min(F.gap - F.adv.a - F.adv.d > 46 ? F.adv[side] + 4 * dt : F.adv[side], F.gap);
    }
    if (F.gap - F.adv.a - F.adv.d <= 46) { fold(); F.phase = 'fire'; F.t = 0; F.fireFor = R(35, 60); F.fireLog = true; }
    else if ((fa && fd) || F.t > 90) { fold(); F.phase = 'advance'; F.t = 0; log(`At ${rl.where} the lines advance on each other, ${has(A, 'gun') || has(D, 'gun') ? 'muskets crackling' : 'arrows and bolts flying'}.`, false, D); }
  } else if (F.phase === 'melee') {
    F.gap = Math.max(3, F.gap - 3 * dt);   // the lines press into each other, rank on rank
  } else if (F.phase === 'advance') {
    // the lines march to within musket shot of each other and halt
    F.gap = Math.max(46, F.gap - 4 * dt);
    if (F.gap <= 46 && ((sep < 80 && share(70) >= .3) || F.t > 120)) { F.phase = 'fire'; F.t = 0; F.fireFor = R(50, 80); F.fireLog = true; }
  } else if (F.phase === 'fire') {
    // the long firefight: volley answers volley until one side charges home
    if (F.t > F.fireFor) { F.phase = 'charge'; F.t = 0; log(`At ${rl.where} the drums beat the charge: the lines close with ${F.style.a === 'block' || F.style.d === 'block' ? 'levelled pikes' : 'blade and bayonet'}.`, false, D); }
  } else if (F.phase === 'charge') {
    // the charge goes in at a steady pace, under fire the whole way, and only the last yards at a run
    F.gap = Math.max(10, F.gap - (F.gap > 20 ? 2.5 : 5) * dt);
    if (F.gap <= 12 && ((sep < 30 && share(14) >= .3) || F.t > 50)) { F.phase = 'melee'; F.t = 0; F.meleeLog = true; }
  }
}

/* ---------- street fighting ----------
   Once the enemy is inside a town and its defenders are badly outnumbered, they stop standing in a line to be cut
   down. They scatter into the streets and fight from house to house: each man holds a doorway or a corner near the
   enemy, strikes whoever comes close, and slips away to another house before he is surrounded. Men in cover are
   hard to hit with shot, and a blow from an ambush lands harder. */
function checkUrban(rd) {
  if (rd.urban || rd.revolt || rd.kind === 'pirate' || rd.t < 5 || !rd.defs.length || (rd.relief && rd.relief.engaged && !rd.relief.over)) return;   // not while the armies are still fighting it out in the field
  // street fighting begins once a real part of the enemy is among the houses, not when his vanguard reaches the outskirts
  const D = S.kingdoms[rd.def], inside = rd.live.filter(r => Math.hypot(r.x / T - D.fire.tx, r.y / T - D.fire.ty) < 10);
  if (inside.length >= Math.max(3, rd.live.length * .4) && rd.defs.length < rd.live.length * .75) {
    rd.urban = true;
    log(`Outnumbered, the defenders of ${D.name} melt into the streets and fight from house to house.`, true, D);
  }
}
function guerrilla(v, rd, dt, K) {
  v.inCover = false;
  const f = pickFoe(v, rd.live, v.ranged ? 50 : 22, rd.engD);
  if (f) { v.foe = f; rd.engDn.set(f, (rd.engDn.get(f) || 0) + 1); v.inCover = v.ranged && v.atCover; engage(v, f, dt, K, armsMul(K) * fightMul(v) * (v.atCover ? 1.3 : 1)); return; }
  v.foe = null;
  const D = S.kingdoms[rd.def], n = nearestOf(rd.live, v, 1e9);
  // pick a house near the enemy, but not right under his nose; move on every so often
  v.coverT = (v.coverT || 0) - dt;
  if (!v.coverPt || v.coverT <= 0 || (n && Math.hypot(n.x - v.coverPt[0], n.y - v.coverPt[1]) < 14)) {
    const hs = S.buildings.filter(b => b.k === D.id && b.progress >= 1 && b.hp > 0 && b.type !== 'well'), ref = n || v;
    hs.sort((a, b) => Math.hypot((a.tx + 1) * T - ref.x, (a.ty + 1) * T - ref.y) - Math.hypot((b.tx + 1) * T - ref.x, (b.ty + 1) * T - ref.y));
    const ok = hs.filter(b => !n || Math.hypot((b.tx + 1) * T - n.x, (b.ty + 1) * T - n.y) > 24).slice(0, 5), b = ok.length ? pick(ok) : hs[0];
    if (!b) { v.coverPt = null; return; }
    const side = Math.random() < .5 ? -2 : b.w * T + 2;
    v.coverPt = [b.tx * T + side, (b.ty + b.h) * T - R(1, 4)]; v.coverT = R(7, 14); v.path = null;
  }
  v.atCover = toSlot(v, v.coverPt[0], v.coverPt[1], dt, v.speed * 1.15);
  if (v.atCover) { v.inCover = true; if (n) v.face = n.x > v.x ? 1 : -1; } else v.anim = (v.anim || 0) + dt;
}

// ---------- the fallen ----------
// the dead lie where they fell for a day and a half, until they are buried: a battlefield is strewn with them
let fallen = [];
function fallAt(u) {
  if (!u) return;
  const K = S.kingdoms[u.k]; let col = [120, 44, 40];
  try { if (u.v && K) { const L = soldierLook(K.civ, K, u); if (L && L.body) col = L.body; } } catch (e) {}
  fallen.push({ x: u.x, y: u.y, t: S.t, col, skin: u.skin || [200, 160, 120], f: Math.random() < .5 ? 1 : -1 });
  if (fallen.length > 600) fallen.shift();
}
function drawFallen(b) {
  const X = Math.round(b.x), Y = Math.round(b.y), f = b.f;
  fill(X - 4, Y, 9, 1, '#5a1a14');                       // blood soaking the ground
  fill(X - 3 * f - (f < 0 ? 2 : 0), Y - 2, 5, 2, rgb(b.col)); // the body, laid on its side
  fill(X + (f > 0 ? 2 : -4), Y - 2, 2, 2, rgb(b.skin));      // the head
  fill(X - (f > 0 ? 5 : -3), Y - 1, 2, 1, '#3a3028');         // boots
}
