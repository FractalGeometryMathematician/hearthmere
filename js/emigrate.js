'use strict';
/* Emigration. A colony of settlers ages fast and bears few children in its first decades; what kept the colonies of
   the Atlantic alive was a steady stream of young people from home: younger sons, servants under indenture,
   soldiers, convicts, families looking for land. Every day the ships bring them over, more to a colony that is
   dying out or held by a handful of masters over many enslaved, fewer to one that stands on its own feet. The
   crown's great cities give up some of their people to send them. */
function emigrationDaily() {
  if (dayNum() < 2) return;
  for (const C of S.kingdoms) {
    if (C.abandoned || !CV(C).european || VOLUNTEERS.has(C.civ) || C.civ === 'pirate' || regionOf(C) === 'europe' || S.raids.some(r => r.def === C.id)) continue;
    const home = S.kingdoms.filter(K => K.civ === C.civ && regionOf(K) === 'europe' && !K.abandoned).sort((a, b) => b.pop - a.pop)[0];
    if (!home) continue;
    const vs = S.villagers.filter(v => v.k === C.id), eu = vs.filter(v => isEuro(v)), young = eu.filter(v => age(v) >= 16 && age(v) <= 40).length;
    const ens = vs.length - eu.length;
    let n = 0;
    if (eu.length < 8 || young < 4) n = RI(3, 6);                // dying out: the crown sends a shipload
    else if (eu.length < ens * .8 || young < 8) n = RI(2, 4);     // too few masters for those they hold
    else if (Math.random() < .4) n = RI(1, 3);                    // the ordinary trickle
    n = Math.min(n, Math.max(0, capacity(C) + 6 - C.pop));
    if (n <= 0) continue;
    const [gx, gy] = gatePos(C);
    let came = 0;
    for (let i = 0; i < n; i++) {
      const v = makeVillager(C, gx + R(-8, 8), gy + R(0, 6), { age: R(17, 32), civ: C.civ, sex: i % 2 ? 'f' : 'm' });
      event(v, `crossed from ${home.name} to make a new life in ${C.name}`); S.villagers.push(v); came++;
      // the old country is the poorer by one, while it has people to spare
      // most emigrants come from the villages and small towns of the whole kingdom, which the map does not show;
      // only now and then does the great port itself lose one, and never while it is still recovering from a loss
      if (home.pop > Math.max(70, (home.peakPop || 0) * .85) && Math.random() < .2) { const leave = S.villagers.find(o => o.k === home.id && !o.hidden && o.role !== 'soldier' && age(o) >= 17 && age(o) <= 32 && !o.enslaved); if (leave) removeVillager(leave, true); }
    }
    if (came) {
      countPop(); assignHomes(); assignRoles(C);
      if (Math.random() < .35) log(`An emigrant ship from ${home.name} lands ${plural(came, 'settler')} at ${C.name}.`, false, C);
    }
  }
}
