'use strict';
/* Great captains. Now and then a war throws up a soldier of genius, a Cortés or a Napoleon, who takes command of the
   crown's armies: they march faster, fight harder and break walls sooner, and the towns they beat fall to them outright.
   A captain serves until killed in battle or retired, laden with honours, after some years. */
const EPITHETS = ['the Thunderbolt', 'the Conqueror', 'the Lion', 'the Great', 'Iron-Arm', 'the Unconquered', 'the Hammer', 'the Lightning', 'the Sword of the Crown', 'the Terrible', 'the Fortunate', 'the Wolf'];
const CIV_EPITHETS = { ottoman: ['Yavuz, the Grim', 'the Ghazi', 'the Lawgiver of War'], spanish: ['el Gran Capitán', 'the Scourge of the Moors', 'the Marqués of the Indies'], portuguese: ['the Terrible', 'the Lion of the Sea'], french: ['le Chevalier sans Peur', 'the Fury of France'],
  british: ['the Black Prince', 'the Hammer of the Scots'], hre: ['the Last Knight', 'the Father of the Landsknechts'], austrian: ['the Shield of Christendom'], polish: ['the Winged Hussar'], mamluk: ['the Sword of the Sultan'], wattasid: ['the Lion of the Atlas'],
  aztec: ['the Eagle of Anahuac', 'the Smoking Mirror'], maya: ['the Jaguar Lord'], songhai: ['the Askia\'s Lance'] };
const GEN_LIFE = 48;
const vics = n => `${n} ${n === 1 ? 'victory' : 'victories'}`;                                   // days of service before a captain retires
const genOf = civ => S.flags.gen && S.flags.gen[civ];
const genName = G => `${G.name}, ${G.epithet}`;
// once a day a crown at war may find its great captain
function generalsDaily() {
  S.flags.gen = S.flags.gen || {};
  for (const civ in S.flags.gen) {
    const G = S.flags.gen[civ];
    if (dayNum() - G.since > GEN_LIFE) {
      const K = S.kingdoms.find(k => k.civ === civ);
      log(`${genName(G)} lays down command after ${vics(G.wins)}, the most famous ${CIV[civ].adj} soldier of the age.`, true, K);
      delete S.flags.gen[civ];
    }
  }
  if (Object.keys(S.flags.gen).length >= 2) return;
  for (const w of shuffle(S.wars.filter(w => !w.joint && dayNum() - w.start >= 1))) {
    for (const civ of shuffle([w.a, w.b])) {
      if (genOf(civ) || civ === 'maroon' || Math.random() > .035) continue;
      const towns = S.kingdoms.filter(K => K.civ === civ); if (!towns.length) continue;
      const pool = S.villagers.filter(v => towns.some(K => K.id === v.k) && v.role === 'soldier' && age(v) >= 20 && age(v) < 45);
      const v = pool.find(v => hasT(v, 'Brave') || hasT(v, 'Gifted')) || pool[0]; if (!v) continue;
      const K = kOf(v), epithet = pick([...(CIV_EPITHETS[civ] || []), ...(CIV_EPITHETS[civ] ? [] : EPITHETS), pick(EPITHETS)]);
      S.flags.gen[civ] = { vid: v.id, name: fullName(v), epithet, wins: 0, since: dayNum(), from: K.name };
      event(v, `was given command of the ${CV(K).adj} armies`);
      log(`A GREAT CAPTAIN RISES: ${fullName(v)} of ${K.name}, ${aAn(CV(K).soldier)} ${CV(K).soldier} of rare genius, is given command of ${CIV[civ].crown}'s armies. Men already call them ${epithet}.`, true, K);
      if (!cam.locked) { cam.follow = v; cam.manualUntil = 0; cam.next = 30; }
      return;
    }
  }
}
// the captain takes command of the crown's next land army; while they lead it, it is far deadlier
function updGenerals() {
  if (!S.flags.gen) return;
  for (const rd of S.raids) {
    if (rd.genChecked || rd.att < 0 || rd.kind === 'pirate' || !rd.raiders.length) continue;
    rd.genChecked = true;
    const A = S.kingdoms[rd.att], G = A && genOf(A.civ); if (!G || S.raids.some(o => o !== rd && o.gen === G)) continue;
    const land = rd.raiders.filter(r => r.v); if (!land.length) continue;   // the army overland or the troops aboard ship
    rd.gen = G;
    const me = land.find(r => r.v && r.v.id === G.vid) || land[0]; me.isGen = true;
    for (const r of rd.raiders) { r.hp *= 1.4; r.speed *= 1.2; }
    log(`${genName(G)} leads the ${CV(A).adj} army against ${S.kingdoms[rd.def].name}.`, true, A);
  }
  // a captain struck down in battle
  for (const rd of S.raids) if (rd.gen) for (const r of rd.raiders) if (r.isGen && r.state === 'dead' && !r.genMourned) {
    r.genMourned = true; const A = S.kingdoms[rd.att], civ = A && A.civ;
    if (civ && genOf(civ) === rd.gen) {
      log(`${genName(rd.gen)} has fallen before ${S.kingdoms[rd.def].name}! The ${folk(A)} lose their greatest captain after ${vics(rd.gen.wins)}, and the army's heart goes out of it.`, true, A);
      delete S.flags.gen[civ]; rd.gen = null;
      for (const o of rd.raiders) if (!o.routed && o.state !== 'dead' && Math.random() < .3) { o.routed = true; rd.routed++; o.state = 'flee'; o.path = null; }
    }
  }
}
// after a battle: the captain's tally, and a quicker next blow
function generalAfter(rd, won, w) {
  if (!rd.gen || won) return;
  const G = rd.gen, A = S.kingdoms[rd.att]; G.wins++;
  if (G.wins === 3 || G.wins === 6 || G.wins % 10 === 0) log(`${genName(G)} wins a ${G.wins === 3 ? 'third' : G.wins === 6 ? 'sixth' : G.wins + 'th'} victory at ${S.kingdoms[rd.def].name}. Their name is feared across ${regionOf(S.kingdoms[rd.def]) === 'americas' ? 'the Indies' : 'the world'}.`, true, A);
  if (w) w.next = Math.min(w.next, R(18, 32));          // a great captain does not let the enemy rest
}
const genMul = (u, foe) => (u.rd && u.rd.gen && !u.relief ? 1.8 : 1) * (foe.rd && foe.rd.gen && !foe.relief ? .6 : 1);
