'use strict';
/* The hard limits of the age: armies must be paid, fed and kept alive; they do not campaign through a northern winter;
   long wars bankrupt crowns and bleed them until they sue for peace; and the winter Atlantic sinks ships. */
const WAGE = .25;                  // gold a day per soldier in peacetime; doubled when the crown is at war
const isWinterAt = ty => SI.i === 3 && tLat(ty) > 38;
const crownAtWar = civ => S.wars.some(w => w.a === civ || w.b === civ);
const popOfCrown = civ => S.kingdoms.reduce((s, K) => s + (K.civ === civ ? K.pop : 0), 0);
function realismDaily() {
  // taxes in, wages out; an empty chest means unpaid soldiers, and unpaid soldiers go home
  for (const K of S.kingdoms) {
    if (VOLUNTEERS.has(K.civ)) continue;
    const war = crownAtWar(K.civ), tax = K.pop * (war ? .04 : .025) * (has(K, 'bank') ? 1.2 : 1) * admMul(K) * stabMul(K) * loyaltyMul(K) * taxReal(K)
      // the subsidies, servicios and tailles fall on what the town has, not only on how many live there: a rich trading
      // town pays far more than a poor one of the same size, and in wartime the rate is doubled
      + Math.max(0, K.gold - K.pop * .4) * (war ? .03 : .015) * stabMul(K) * loyaltyMul(K);
    const sol = S.villagers.filter(v => v.k === K.id && v.role === 'soldier'), bill = sol.length * WAGE * (war ? 2 : 1) * (1 + crownInfl(K) / 100) * (has(K, 'standing') ? 1.1 : 1);
    // taxes go into the crown's chest and the crown pays the garrison; what it cannot pay falls on the town
    if (K.inc) { K.inc.tax += tax; K.inc.wages += bill; }
    if (treasuryOf(K.civ)) { toCrown(K.civ, tax, 'tax'); K.gold -= bill - crownPay(K.civ, bill); }
    else K.gold += tax - bill;
    if (K.gold < 0) {
      K.unpaid = (K.unpaid || 0) + 1;
      const n = Math.min(sol.length, Math.ceil(-K.gold / (WAGE * 2)), Math.max(1, Math.floor(sol.length * .25)));
      const gone = shuffle(sol.filter(v => !v.hidden || v.state === 'sleep')).slice(0, n);
      for (const v of gone) { interrupt(v); v.role = 'peasant'; v.guard = null; event(v, `left the ${CV(K).adj} garrison unpaid`); }
      if (gone.length) log(`Unpaid for ${plural(K.unpaid, 'day')}, ${plural(gone.length, CV(K).soldier)} of ${K.name} lay down their arms and go home.`, gone.length > 2, K);
      K.gold = 0;
    } else K.unpaid = 0;
  }
  // winter quarters: the northern armies stand down for the winter
  if (SI.i === 3 && S.wars.length && S.flags.winterQ !== Math.floor(S.t / (SEASON_DAYS * 4))) {
    S.flags.winterQ = Math.floor(S.t / (SEASON_DAYS * 4));
    if (S.wars.some(w => [w.a, w.b].some(c => S.kingdoms.some(K => K.civ === c && regionOf(K) === 'europe')))) log('Winter closes the roads. The armies of the north go into winter quarters until spring.', true);
  }
  // war exhaustion: a crown that has bled people grows wearier of the war (see warsDaily)
  for (const w of S.wars) {
    if (w.joint) continue;
    if (!w.pop0) { w.pop0 = { [w.a]: popOfCrown(w.a), [w.b]: popOfCrown(w.b) }; continue; }
    initWarScore(w);
    for (const c of [w.a, w.b]) { const bled = 1 - popOfCrown(c) / Math.max(1, w.pop0[c]); w.ex[c] += clamp(bled * 4, 0, 1.2) * (S.crowns && S.crowns[c] ? 1 - (S.crowns[c].ruler.dip - 3) * .06 : 1); }
  }
  // winter gales on the northern seas
  if (SI.i === 3) for (const s of S.ships) {
    if (s.sinking !== undefined || s.task === 'moored' || s.k < 0 || tLat(s.y / T) < 36) continue;
    const r = Math.random();
    if (r < .03) { log(`The ${CV(S.kingdoms[s.k]).adj} ${shipLabel(s)} ${s.name} was lost with all hands in a winter gale.`, true, S.kingdoms[s.k]); sinkShip(s, null); }
    else if (r < .12 && s.hp > 1) s.hp--;
  }
}
// attrition: every day in the field costs an army men to sickness and hunger
let attrT = 0;
function updAttrition(dt) {
  attrT -= dt; if (attrT > 0) return; const step = 1 - attrT; attrT = 1;
  for (const rd of S.raids) {
    if (rd.att < 0 || rd.kind === 'pirate') continue;
    const A = S.kingdoms[rd.att]; if (!A) continue;
    for (const r of rd.raiders) {
      if (r.routed || !(r.state === 'march' || r.state === 'siege' || r.state === 'muster' || r.state === 'ready' || r.state === 'seek')) continue;
      const far = Math.hypot(r.x / T - A.fire.tx, r.y / T - A.fire.ty), perDay = .03 + (isWinterAt(r.y / T) ? .12 : 0) + (far > 80 * GS ? .04 : 0) + (A.food <= 0 ? .1 : 0), lead = rd.gen ? .4 : 1;
      if (Math.random() < perDay * .5 * lead * step / DAY_SEC) {   // (half what it was: the half that used to desert stays in the ranks)
        r.routed = true; rd.routed++; r.state = 'dead'; A.graves++; if (r.v && Math.random() < .25) log(`${fullName(r.v)} of ${A.name} died of ${isWinterAt(r.y / T) ? 'cold' : 'camp fever'} on campaign.`, false, A);
      }
    }
  }
}
// ---------- canoes: peoples without deep-sea navigation can work the coasts, but the open ocean swallows their boats
const CANOE_SAFE = 7, CANOE_LOST = 18;          // tiles from land: safe within; certain to founder well beyond
let seaDist = null;
function buildSeaDist() {                         // distance of each water tile from the nearest land
  const W = S.W, N = W * S.H, q = new Int32Array(N); seaDist = new Uint8Array(N).fill(255); let h = 0, t = 0;
  for (let i = 0; i < N; i++) if (tile[i] >= 2) { seaDist[i] = 0; q[t++] = i; }
  while (h < t) { const c = q[h++], x = c % W, y = (c / W) | 0, d = seaDist[c] + 1; if (d > 254) continue;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { if (nx < 0 || ny < 0 || nx >= W || ny >= S.H) continue; const n = ny * W + nx; if (seaDist[n] > d) { seaDist[n] = d; q[t++] = n; } } }
}
const offshore = (x, y) => { if (!seaDist) buildSeaDist(); const tx = clamp(Math.floor(x / T), 0, S.W - 1), ty = clamp(Math.floor(y / T), 0, S.H - 1); return seaDist[idx(tx, ty)]; };
// African and American peoples who have not learnt deep-sea navigation; the Mediterranean and inland powers sail real hulls
const isCanoe = s => { const K = s.k >= 0 && S.kingdoms[s.k]; return !!K && s.type !== 'pirate' && !CV(K).european && K.civ !== 'ottoman' && !has(K, 'nav'); };
let canoeT = 0;
function updCanoes(dt) {
  canoeT -= dt; if (canoeT > 0) return; const step = 1 - canoeT; canoeT = 1;
  for (const s of S.ships) {
    if (s.sinking !== undefined || s.task === 'moored' || !isCanoe(s)) continue;
    const d = offshore(s.x, s.y); if (d <= CANOE_SAFE) continue;
    // the further out, the surer the swell takes it: a few seconds' paddling past the line is usually fatal
    const risk = Math.min(1, ((d - CANOE_SAFE) / (CANOE_LOST - CANOE_SAFE)) ** 2) * .35 * step;
    if (d >= CANOE_LOST || Math.random() < risk) {
      const K = S.kingdoms[s.k];
      log(`The ${CV(K).adj} ${/canoe/i.test(s.name) ? s.name : 'canoe ' + s.name} ventured too far from land and was swamped by the ocean swell.`, false, K);
      if (s.cargo) { for (const v of s.cargo) { const H = S.kingdoms[v.k]; if (H) H.graves++; } s.cargo = null; }
      s.sinking = 0; for (let k = 0; k < 10; k++) spawnP('drop', s.x + R(-6, 6), s.y, R(-8, 8), R(-18, -6), R(.4, .8), [220, 236, 250]);
    }
  }
}
