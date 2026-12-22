'use strict';
/* Wars of extermination. Between the crowns of Europe, war is fought by soldiers and ends at a peace table. But
   where a crown fights maroons, pirates, the peoples of the Americas or the states of Africa, and where maroons and
   native peoples fight each other, there is no such restraint: each side means to kill the other's people, not just
   its fighters. Raiders cut down anyone caught in the open, storm the keep where the townsfolk have taken refuge,
   and put those inside to the sword. Neither side gives quarter: the wounded and the beaten are killed where they
   fall. */

const isPirate = civ => civ === 'pirate';
function savageWar(A, D) {
  if (!A || !D) return true;
  // the crowns and sultanates of Europe and the Mediterranean fight soldiers' wars among themselves
  const ea = CV(A).european && !isPirate(A.civ), ed = CV(D).european && !isPirate(D.civ);
  if (ea && ed) return false;                                       // between crowns and sultanates: soldiers' war
  if (ea || ed) return true;                                        // a crown against anyone else
  return A.civ === 'maroon' || D.civ === 'maroon' || isPirate(A.civ) || isPirate(D.civ);   // maroons against natives, pirates against anyone
}
function savageRaid(rd) {
  if (rd.revolt || rd.catchers) return false;                       // risings are their own story; catchers want captives alive
  if (rd.kind === 'pirate' || rd.att < 0) return true;
  return savageWar(S.kingdoms[rd.att], S.kingdoms[rd.def]);
}
// who the raiders may kill: everyone of the town who is not fighting; maroons spare those held in bondage
function victimsOf(rd) {
  const D = S.kingdoms[rd.def], A = rd.att >= 0 ? S.kingdoms[rd.att] : null, spare = A && A.civ === 'maroon';
  return S.villagers.filter(v => v.k === D.id && !v.hidden && v.state !== 'defend' && !(spare && v.role === 'enslaved'));
}
function slay(v, rd, how) {
  if (!S.villagers.includes(v)) return;
  const D = S.kingdoms[rd.def]; D.graves++; rd.slain = (rd.slain || 0) + 1;
  event(v, how); removeVillager(v);
}
// one raider's part in the massacre; returns true while busy with it
function slaughter(r, rd, dt) {
  if (r.routed || (r.state !== 'seek' && r.state !== 'attack')) return false;
  const D = S.kingdoms[rd.def], A = rd.att >= 0 ? S.kingdoms[rd.att] : null;
  // anyone caught in the open
  if (r.prey && (r.prey.hidden || !S.villagers.includes(r.prey) || r.prey.k !== D.id)) r.prey = null;
  if (!r.prey) { r.prey = nearestOf((rd.civs || []).filter(v => !v.hidden && S.villagers.includes(v)), r, 90); }
  if (r.prey) {
    const p = r.prey; engage(r, p, dt, A, A ? armsMul(A) : 1.2);
    if (p.hp <= 0) { slay(p, rd, `was cut down in the streets of ${D.name} by the ${A ? folk(A) : 'pirates'}`); r.prey = null; }
    return true;
  }
  // with the garrison gone, the keep where the townsfolk shelter is stormed
  if (rd.defs.length > 1) return false;
  const k = keepRect(D), kx = (k.tx + 1.5) * T, ky = (k.ty + 3) * T + 2;
  const inside = S.villagers.filter(v => v.k === D.id && v.hidden && v.state === 'refuge' && !(A && A.civ === 'maroon' && v.role === 'enslaved'));
  if (!inside.length) return false;
  if (Math.hypot(r.x - kx, r.y - ky) > 12) { r.state = 'seek'; toSlot(r, kx + R(-6, 6), ky + R(-2, 4), dt, r.speed); r.anim += dt; return true; }
  r.anim += dt; r.face = kx > r.x ? 1 : -1;
  if (rd.keepHp === undefined) rd.keepHp = 25;
  if (rd.keepHp > 0) {
    rd.keepHp -= dt * .6; if (Math.random() < dt * 1.5) clash(kx + R(-6, 6), ky - 4);
    if (rd.keepHp <= 0) log(`The ${A ? folk(A) : 'pirates'} break down the doors of the keep of ${D.name}. No one inside is spared.`, true, D);
    return true;
  }
  r.killT = (r.killT || R(0, 1.5)) - dt;
  if (r.killT <= 0) { r.killT = R(1.2, 2.2); const v = pick(inside); slay(v, rd, `was killed in the keep of ${D.name} when the ${A ? folk(A) : 'pirates'} broke in`); clash(kx, ky - 4); }
  return true;
}
function savageEnd(rd) {
  if (!rd.slain) return;
  const D = S.kingdoms[rd.def], A = rd.att >= 0 ? S.kingdoms[rd.att] : null;
  log(`${rd.slain >= 12 ? 'A massacre at ' + D.name + '! ' : ''}${capFirst(plural(rd.slain, 'townsperson'))} of ${D.name} ${rd.slain === 1 ? 'was' : 'were'} killed by the ${A ? folk(A) : 'pirates'}, women and children among them.`, true, D);
}
