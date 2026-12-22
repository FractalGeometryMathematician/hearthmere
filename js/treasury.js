'use strict';
/* The crown's treasury and its credit.

   Taxes, customs and the royal fifth go into the crown's own chest, not the towns'. The crown pays the soldiers, the
   mercenary companies and the armies in the field from it, sends relief to towns struck by famine or siege, and
   spends what is left over on its towns.

   When the chest runs dry the crown borrows from the great banking houses: the Fuggers and Welsers of Augsburg, the
   Genoese of San Giorgio, the Medici, and later the public banks of Amsterdam and London. A crown with good credit
   borrows cheaply; one at war, or one that has defaulted before, pays dearly. The debt is serviced every day. When the
   interest eats up the revenue, the crown suspends its payments, as Spain did in 1557, 1575, 1596 and 1607: the loans
   are forcibly converted into long bonds at low interest, the bankers lose half of what they lent, some houses are
   ruined, and no one will lend to that crown for a year. Only the European Christian crowns borrow from the bankers. */
const YEAR = SEASON_DAYS * 4;
const BANK_HOUSES = [
  { id: 'fugger', name: 'the Fuggers of Augsburg', home: 'hre', cap: 900 },
  { id: 'genoa', name: 'the Genoese bankers of San Giorgio', home: null, cap: 800 },
  { id: 'welser', name: 'the Welsers of Augsburg', home: 'hre', cap: 450 },
  { id: 'medici', name: 'the Medici bank', home: 'papal', cap: 400 },
];
const LATER_BANKS = { dutch: { id: 'wissel', name: 'the Bank of Amsterdam', cap: 1200 }, british: { id: 'boe', name: 'the Bank of England', cap: 1100 } };
const canBorrow = civ => !!CIV[civ] && CIV[civ].european && !MUSLIM.has(civ) && !VOLUNTEERS.has(civ);
const bankersOf = () => S.bankers || (S.bankers = BANK_HOUSES.map(b => Object.assign({ lent: 0, failed: false }, b)));
const houseOf = id => bankersOf().find(b => b.id === id);

function treasuryOf(civ) {
  const C = S.crowns && S.crowns[civ]; if (!C) return null;
  if (C.chest === undefined) { C.chest = 40 + crownTowns(civ).length * 8; C.debt = []; C.credit = canBorrow(civ) ? 70 : 0; C.rev = 0; C.defaults = 0; C.missed = 0; C.tin = {}; C.ledger = {}; }
  return C;
}
// the working balance a crown keeps before it spends on anything it could put off: about two days of revenue
const peaceReserve = C => 20 + (C.rev || 0) * 2;
// what a crown can spend in peacetime on things that can wait (arms, fortresses): only its surplus, never borrowed money
const peaceBudget = civ => { const C = treasuryOf(civ); return C ? Math.max(0, C.chest - peaceReserve(C)) : 0; };
// the soldiers a crown's revenue keeps in peacetime, after its garrisons are paid: a field soldier costs his wage and his bread
function peaceArmyMen(civ) {
  const C = treasuryOf(civ); if (!C) return Infinity;
  if (C.pam && C.pam.d === dayNum()) return C.pam.n;
  const seat = seatOf(civ), infl = seat ? 1 + crownInfl(seat) / 100 : 1;
  const garr = S.villagers.reduce((s, v) => s + (v.role === 'soldier' && !v.army && S.kingdoms[v.k] && S.kingdoms[v.k].civ === civ ? 1 : 0), 0);
  const debtLoad = interestOf(C), room = (C.rev || 0) * .7 - debtLoad - garr * WAGE * infl;
  const n = Math.max(0, Math.floor(room / ((WAGE * infl + .15) * ARMY_COST)));
  C.pam = { d: dayNum(), n }; return n;
}
const debtOf = C => C && C.debt ? C.debt.reduce((s, l) => s + l.amt, 0) : 0;
const interestOf = C => C && C.debt ? C.debt.reduce((s, l) => s + l.amt * l.rate, 0) / YEAR : 0;
const book = (C, kind, v) => { C.tin[kind] = (C.tin[kind] || 0) + v; };
// revenue into the crown's chest; a town with no crown keeps it
function toCrown(civ, v, kind) {
  const C = treasuryOf(civ);
  if (!C || VOLUNTEERS.has(civ)) { const s = seatOf(civ); if (s) s.gold += v; return; }
  C.chest += v; book(C, kind, v);
}
// the yearly rate a banker asks of this crown
function rateFor(civ) {
  const C = treasuryOf(civ);
  const base = has0(civ, 'central_bank') ? .04 : has0(civ, 'bank') ? .07 : .09;
  return base + (100 - C.credit) / 100 * .22 + (crownAtWar(civ) ? .03 : 0) + C.defaults * .015 + estatesRate(civ);
}
// how much more the bankers will lend: a few years of revenue, scaled by the crown's credit
function creditRoom(civ) {
  const C = treasuryOf(civ); if (!C || !canBorrow(civ) || C.credit < 20 || dayNum() < (C.shutUntil || 0)) return 0;
  const limit = (C.rev * YEAR * 1.6 + 40) * C.credit / 100;
  return Math.max(0, limit - debtOf(C));
}
function borrow(civ, want) {
  const C = treasuryOf(civ), room = creditRoom(civ); if (room <= 1 || want <= 0) return 0;
  const enemyOf = h => h.home && (h.home === civ ? false : !!warOf(h.home, civ));
  const hs = bankersOf().filter(h => !h.failed && h.cap - h.lent > 20 && !enemyOf(h)).sort((a, b) => (b.home === civ) - (a.home === civ) || (b.cap - b.lent) - (a.cap - a.lent));
  const h = hs[0]; if (!h) return 0;
  const amt = Math.min(room, Math.max(want, 10), (h.cap - h.lent) * .5); if (amt < 1) return 0;
  const rate = rateFor(civ), L = C.debt.find(l => l.b === h.id);
  if (L) { L.rate = (L.rate * L.amt + rate * amt) / (L.amt + amt); L.amt += amt; } else C.debt.push({ b: h.id, amt, rate });
  h.lent += amt; C.chest += amt; book(C, 'borrowed', amt);
  C.fresh = (C.fresh || 0) + amt;
  if (C.fresh >= 50 && dayNum() >= (C.loanNews || 0)) { C.loanNews = dayNum() + 4; log(`${capFirst(h.name)} advance ${CIV[civ].crown} another ${Math.round(C.fresh)} gold at ${Math.round(rate * 100)}% a year. The crown now owes ${Math.round(debtOf(C))}.`, false, seatOf(civ)); C.fresh = 0; }
  return amt;
}
// the crown pays: from its chest, then on credit, then by squeezing its towns
function crownPay(civ, amt) {
  if (amt <= 0) return 0;
  const C = treasuryOf(civ); if (!C) return 0;
  let paid = Math.min(amt, Math.max(0, C.chest)); C.chest -= paid;
  if (paid < amt && borrow(civ, amt - paid)) { const p = Math.min(amt - paid, C.chest); C.chest -= p; paid += p; }
  if (paid < amt) {
    const ts = crownTowns(civ), total = ts.reduce((s, K) => s + Math.max(0, K.gold), 0);
    // forced loans and extraordinary levies, at most a seventh of the towns' wealth in a day
    if (C.sqDay !== dayNum()) { C.sqDay = dayNum(); C.sq = 0; C.sqCap = total * .15; }
    const p = Math.min(amt - paid, total, Math.max(0, C.sqCap - C.sq));
    if (p > 0) { for (const K of ts) if (K.gold > 0) { const t = p * K.gold / total; K.gold -= t; K.burden = (K.burden || 0) + t * .5; } paid += p; C.sq += p; book(C, 'levied', p); }
  }
  return paid;
}
// a crown suspends its payments to the bankers
function bankruptcy(civ) {
  const C = treasuryOf(civ), tot = debtOf(C), lost = {};
  for (const L of C.debt) {
    const h = houseOf(L.b), cut = L.amt * .5; L.amt -= cut; L.rate = Math.min(L.rate, .05);
    if (h) { h.cap -= cut; h.lent -= cut; lost[h.name] = (lost[h.name] || 0) + cut; }
  }
  C.defaults++; C.credit = 8; C.missed = 0; C.shutUntil = dayNum() + YEAR; C.lastDefault = dayNum();
  stabHit(civ, -15);
  for (const w of S.wars) if (w.a === civ || w.b === civ) { w.broke = w.broke || {}; w.broke[civ] = true; initWarScore(w); w.ex[civ] += 5; }
  const hit = Object.entries(lost).sort((a, b) => b[1] - a[1]).map(([n, v]) => `${n} lose ${Math.round(v)}`).join(', ');
  log(`BANKRUPTCY! ${rulerFull(civ)} suspends all payments to the bankers. ${Math.round(tot)} gold of debt is forced into long bonds at 5%: ${hit}. No banker will lend to ${CIV[civ].crown} for a year.`, true, seatOf(civ));
  for (const h of bankersOf()) if (!h.failed && h.cap < 120) {
    h.failed = true;
    log(`Ruined by the defaults of the crowns, ${h.name} close their counting-house for good.`, true);
    for (const c in S.crowns) { const D = S.crowns[c]; if (D.debt) D.debt = D.debt.filter(l => l.b !== h.id); }   // a failed house's claims die with it
  }
}

function treasuryDaily() {
  if (!S.crowns) return;
  bankersOf();
  for (const civ in LATER_BANKS) {
    const nb = LATER_BANKS[civ];
    if (!houseOf(nb.id) && S.kingdoms.some(K => K.civ === civ && has(K, 'central_bank'))) {
      S.bankers.push({ id: nb.id, name: nb.name, home: civ, cap: nb.cap, lent: 0, failed: false });
      log(`${capFirst(nb.name)} is founded: a public bank that lends to ${CIV[civ].crown} cheaply and to the whole of Europe besides.`, true, seatOf(civ));
    }
  }
  for (const h of bankersOf()) if (!h.failed) h.cap *= 1 + .02 / YEAR;   // their trade and their other loans bring in a little
  for (const civ in S.crowns) {
    const C = treasuryOf(civ); if (!C || VOLUNTEERS.has(civ)) continue;
    const ts = crownTowns(civ); if (!ts.length) continue;
    const income = (C.tin.tax || 0) + (C.tin.customs || 0) + (C.tin.excise || 0);
    C.rev = C.rev ? lerp(C.rev, income, .1) : income;
    // the debt is serviced every day; interest goes to the houses that lent it
    const due = interestOf(C);
    if (due > 0) {
      let paid = Math.min(due, Math.max(0, C.chest)); C.chest -= paid;
      if (paid < due * .99) { const b = borrow(civ, due - paid); if (b) { const p = Math.min(due - paid, C.chest); C.chest -= p; paid += p; } }
      book(C, 'interest', paid);
      const tot = debtOf(C);
      for (const L of C.debt) { const h = houseOf(L.b); if (h) h.cap += paid * L.amt / tot; }
      const shut = dayNum() < (C.shutUntil || 0);
      if (paid < due * .9) {
        if (shut) { const owed = due - paid; for (const L of C.debt) L.amt += owed * L.amt / tot; }   // while no one lends, arrears are added to the bonds
        else { C.missed++; C.credit = Math.max(0, C.credit - 6); }
      } else C.missed = 0;
      // the crown can no longer pay, or the interest swallows most of what it takes in
      if (canBorrow(civ) && !shut && (C.missed >= 3 || (due > C.rev * .7 && C.chest < due * 2 && creditRoom(civ) < due * 3))) { bankruptcy(civ); }
    }
    // good payers earn good credit; the memory of a default fades slowly
    if (canBorrow(civ) && !C.missed) {
      const load = debtOf(C) / Math.max(1, C.rev * YEAR);
      const cap = has0(civ, 'central_bank') ? 100 : 85;
      C.credit = clamp(C.credit + (load < 1 ? .5 : load < 2 ? .15 : -.3) * (C.defaults ? .5 : 1), 0, cap);
    }
    // relief for the crown's own towns: grain money for the starving, pay for besieged garrisons
    for (const K of ts) {
      if (C.chest < 5) break;
      const want = (K.famine || K.food < K.pop * .3) && K.gold < 15 ? 20 : underAttack(K) && K.gold < 20 ? 15 : K.unpaid ? 10 : 0;
      if (!want) continue;
      const g = Math.min(want, C.chest * .25); C.chest -= g; K.gold += g; K.helped = (K.helped || 0) + g * .4; book(C, 'relief', g);
      if (Math.random() < .08) log(`${capFirst(CIV[civ].crown)} sends ${Math.round(g)} gold to ${K.name}, ${K.famine ? 'where the people are starving' : underAttack(K) ? 'to hold out against the siege' : 'to pay its garrison'}.`, false, K);
    }
    // what is left beyond a reserve goes first to the bankers, then to the towns
    const reserve = 25 + C.rev * YEAR * .2;
    if (C.chest > reserve) {
      let spare = C.chest - reserve;
      const debt = debtOf(C);
      if (debt > 0) {
        const rep = Math.min(debt, spare * .6); spare -= rep; C.chest -= rep; book(C, 'repaid', rep);
        for (const L of C.debt) { const p = rep * L.amt / debt, h = houseOf(L.b); L.amt -= p; if (h) h.lent -= p; }
        C.debt = C.debt.filter(l => l.amt > .5);
        if (!C.debt.length && debt > 60) log(`${capFirst(CIV[civ].crown)} has paid off the last of its debts to the bankers.`, false, seatOf(civ));
      }
      const give = spare * .35, pop = ts.reduce((s, K) => s + K.pop, 0);
      if (give > 1 && pop) { C.chest -= give; for (const K of ts) K.gold += give * K.pop / pop; book(C, 'spent', give); }
    }
    C.ledger = C.tin; C.tin = {};
  }
}
