'use strict';
/* The realm panel (C): the crown of the town in view — its ruler and stability, its treasury and markets,
   its workshops, and its place in the ages of learning. */
let realmOn = false, realmCiv = null;
const pips = n => '●'.repeat(n) + '<span class="dim">' + '●'.repeat(Math.max(0, 6 - n)) + '</span>';
function stabBar(s) { const w = Math.abs(s) / 2; return `<span class="bar"><i style="${s >= 0 ? `left:50%;width:${w}%;background:#8fd07a` : `right:50%;width:${w}%;background:#e07a5a`}"></i></span>`; }
const arrow = (p, base) => p > base * 1.15 ? '<em class="up">▲</em>' : p < base * .87 ? '<em class="dn">▼</em>' : '';
function realmHTML(civ) {
  const C = S.crowns && S.crowns[civ]; if (!C) return '';
  const ts = crownTowns(civ), seat = seatOf(civ), r = C.ruler, CI = CIV[civ];
  const pop = ts.reduce((s, K) => s + K.pop, 0), gold = ts.reduce((s, K) => s + K.gold, 0);
  const inc = k => ts.reduce((s, K) => s + ((K.inc && K.inc[k]) || 0), 0);
  const sol = S.villagers.filter(v => ts.some(K => K.id === v.k) && v.role === 'soldier').length;
  const wage = sol * WAGE * (crownAtWar(civ) ? 2 : 1) * (C.rwage || 1);
  const wars = S.wars.filter(w => w.a === civ || w.b === civ).map(w => warName(w));
  // ruler
  let h = `<div class="rh"><i style="background:${rgb(CI.banner)}"></i>${capFirst(CI.crown)}</div>`;
  h += `<div class="rs">${ts.length} town${ts.length === 1 ? '' : 's'} · ${pop} people${seat ? ` · seat ${seat.name}` : ''}</div>`;
  h += `<div class="ru">${rulerFull(civ)}<small>${Math.floor(r.age)} years · reigning since ${1492 + Math.floor((C.since || 0) / (SEASON_DAYS * 4))}${C.regency ? ' · under a regent' : ''}</small></div>`;
  h += `<table class="sk"><tr><td>administration</td><td>${pips(r.adm)}</td></tr><tr><td>diplomacy</td><td>${pips(r.dip)}</td></tr><tr><td>military</td><td>${pips(r.mil)}</td></tr></table>`;
  h += `<div class="ln">${C.elective ? 'elective crown: the next ruler is chosen' : C.heir ? `heir: ${C.heir.name}, ${Math.floor(C.heir.age)}` : '<span class="warn">no heir: the succession is in doubt</span>'}</div>`;
  const G = genOf(civ); if (G) h += `<div class="ln">great captain: ${genName(G)} · ${vics(G.wins)}</div>`;
  h += `<div class="ln">stability ${Math.round(C.stab) > 0 ? '+' : ''}${Math.round(C.stab)} ${stabBar(C.stab)}</div>`;
  if (wars.length) h += `<div class="ln warn">at war: ${wars.join(', ')}</div>`;
  // treasury
  h += `<div class="sec">Treasury</div>`;
  const TR = treasuryOf(civ), debt = debtOf(TR), lg = (TR && TR.ledger) || {};
  h += `<div class="ln">royal chest ${Math.round(TR ? TR.chest : 0)} gold · the towns hold ${Math.round(gold)}</div>`;
  if (C.plevel) h += `<div class="ln">prices ×${C.plevel.toFixed(2)} since 1492 · a day's wage buys ${Math.round((C.rwage || 1) * 100)}% of what it did${C.assess && C.assess < C.plevel * .85 ? ` · <span class="warn">taxes assessed at old rates (${Math.round(C.assess / C.plevel * 100)}%)</span>` : ''}${C.debased ? ` · coinage debased ${C.debased === 1 ? 'once' : C.debased + ' times'}` : ''}</div>`;
  if (canBorrow(civ)) {
    const cr = TR.credit, word = dayNum() < (TR.shutUntil || 0) ? '<span class="warn">no banker will lend</span>' : cr >= 75 ? 'excellent' : cr >= 55 ? 'good' : cr >= 35 ? 'doubtful' : '<span class="warn">ruined</span>';
    const by = TR.debt.slice().sort((a, b) => b.amt - a.amt).map(l => `${(houseOf(l.b) || { name: l.b }).name.replace(/^the /, '')} ${Math.round(l.amt)}`).join(', ');
    h += `<div class="ln">${debt >= 1 ? `debt ${Math.round(debt)} gold${by ? ` (${by})` : ''}` : 'no debts'} · credit ${word} · loans at ${Math.round(rateFor(civ) * 100)}%</div>`;
    if (TR.defaults) h += `<div class="ln dim2">has defaulted ${TR.defaults === 1 ? 'once' : TR.defaults + ' times'}${TR.lastDefault !== undefined ? `, last in ${1492 + Math.floor(TR.lastDefault / YEAR)}` : ''}</div>`;
  } else h += `<div class="ln dim2">the bankers do not lend to ${CI.crown}</div>`;
  const rows = [['taxes', inc('tax')], ['production', inc('prod')], ['workshops', inc('craft')], ['trade', inc('trade')], ['customs', inc('customs')], ['minting', inc('mint')], ['excise', lg.excise || 0], ['army wages', -wage], ['interest', -(lg.interest || 0)], ['treasure', lg.treasure || 0], ['prizes', lg.prizes || 0], ['Sound Toll', lg.toll || 0]].filter(x => Math.abs(x[1]) >= .05);
  h += `<table class="bd">${rows.map(([n, v]) => `<tr><td>${n}</td><td class="${v < 0 ? 'neg' : ''}">${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}</td></tr>`).join('')}<tr class="tot"><td>a day</td><td>${(rows.reduce((s, x) => s + x[1], 0) >= 0 ? '+' : '−') + Math.abs(rows.reduce((s, x) => s + x[1], 0)).toFixed(1)}</td></tr></table>`;
  // the towns' loyalty
  const lt = ts.filter(K => K.loyal !== undefined), avg = lt.length ? lt.reduce((s, K) => s + K.loyal, 0) / lt.length : 0;
  if (lt.length) {
    const why = K => [K.origCiv && K.origCiv !== K.civ ? 'conquered' : '', seat && regionOf(K) !== regionOf(seat) ? 'overseas' : '', (K.burden || 0) > 8 ? 'levies' : '', K.famine ? 'hungry' : '', K.unpaid > 1 ? 'unpaid garrison' : ''].filter(Boolean).join(', ');
    const rest = lt.filter(K => K.loyal < 45).sort((a, b) => a.loyal - b.loyal).slice(0, 4);
    h += `<div class="ln">loyalty of the towns ${Math.round(avg)}${rest.length ? ` · <span class="warn">restless: ${rest.map(K => `${K.name} ${Math.round(K.loyal)}${why(K) ? ` (${why(K)})` : ''}`).join(', ')}</span>` : ''}</div>`;
  }
  // the field armies and the great fortresses (armies.js)
  const As = liveArmies().filter(A => A.civ === civ), Fs = S.buildings.filter(b => b.type === 'fortress' && fortCiv(b) === civ);
  if (As.length || Fs.length) {
    h += `<div class="sec">Armies & fortresses</div>`;
    h += `<div class="ln dim2">Doctrine: ${doctrineOf(civ).name}</div>`;
    const doing = A => A.battle ? '<span class="warn">in battle</span>' : A.siege ? `besieging ${A.siege.name}` : A.inFort ? `holding ${A.inFort.name}` : A.state === 'march' ? `on the march${A.plan && A.plan.kind === 'hunt' ? ' after the enemy' : A.plan && A.plan.kind === 'retreat' ? ', in retreat' : ''}` : A.state === 'quarters' ? 'in winter quarters' : 'in camp';
    for (const A of As) { const away = armyAway(A), c = armyArms(A), mix = [c.pike && c.pike + ' pike', c.shot && c.shot + ' shot', c.horse && c.horse + ' horse', A.guns && plural(A.guns, 'gun')].filter(Boolean).join(', '); h += `<div class="ln">${capFirst(A.name)}: ${A.men.length}${away ? ` (+${away} on campaign)` : ''} men${mix ? ` (${mix})` : ''} · ${doing(A)}${A.powderShort ? ' · <span class="warn">short of powder</span>' : ''}${A.unpaid ? ' · <span class="warn">unpaid</span>' : ''}${A.hungry ? ' · <span class="warn">hungry</span>' : ''}</div>`; }
    if (Fs.length) h += `<div class="ln dim2">${Fs.map(F => F.progress < 1 ? `${F.name} (building, ${Math.round(F.progress * 100)}%)` : `${F.name}${F.armySiege ? ' <span class="warn">besieged</span>' : ''}`).join(' · ')}</div>`;
  }
  // faith (reformation.js)
  if (relCiv(civ) && yearNow() >= 1517) {
    const pol = relPolicy(civ), sh = realmShare(civ), dv = ts.filter(K => dissentOf(K) >= .25 && regionOf(K) === 'europe').sort((a, b) => dissentOf(b) - dissentOf(a)).slice(0, 4);
    h += `<div class="sec">Faith: ${FAITH_NAME[faithOf(civ)]}</div>`;
    h += `<div class="ln">${capFirst(pol.name)} · ${Math.round(sh * 100)}% of the realm Protestant</div>`;
    if (dv.length) h += `<div class="ln"><span class="warn">divided: ${dv.map(K => `${K.name} (${Math.round((K.prot || 0) * 100)}% Protestant)`).join(', ')}</span></div>`;
  }
  // estates and parliament
  const E = DIETS[civ] && dietOf(civ);
  if (E) {
    const D = DIETS[civ], bar = (e) => `<tr><td>${ESTATE_NAME[e]}</td><td><span class="bar"><i style="left:0;width:${Math.round(E.sat[e])}%;background:${E.sat[e] < 30 ? '#e07a5a' : E.sat[e] < 50 ? '#d8b860' : '#8fd07a'}"></i></span> ${Math.round(E.sat[e])}</td></tr>`;
    h += `<div class="sec">${capFirst(D.name)}</div>`;
    h += `<div class="ln">${regimeWord(E.absol)}${E.revolt ? ' · <span class="warn">the estates are in arms</span>' : ''}</div>`;
    h += `<table class="sk">${['clergy', 'nobles', 'towns'].map(bar).join('')}</table>`;
    h += `<div class="ln dim2">${E.last !== null ? `last met in ${1492 + Math.floor(E.last / YEAR)}` : 'not yet summoned'} · ${E.grants} grant${E.grants === 1 ? '' : 's'} voted, ${E.refused} refused${E.forced > .5 ? ' · <span class="warn">taxes levied without consent</span>' : ''}${estatesRate(civ) < 0 ? ' · bankers trust its voted taxes' : ''}</div>`;
  }
  // trade policy
  if (mercantile(civ)) {
    const col = ts.filter(K => regionOf(K) !== 'europe'), cb = col.filter(K => K.contraband).length, co = companyOf(civ);
    h += `<div class="ln dim2">mercantile: ${co ? `${co.name} holds the trade; ` : ''}colonies sell only through ${civ === 'spanish' ? 'Sevilla' : 'the crown\'s own ports'}, foreign goods pay a ${Math.round(TARIFF * 100)}% duty${cb ? ` · <span class="warn">${cb} colon${cb === 1 ? 'y lives' : 'ies live'} by smuggling</span>` : ''}</div>`;
    const wait = ts.reduce((s, K) => s + (K.bullion || 0), 0), sea = fleets().find(f => f.civ === civ && !f.done), lf = C.lastFleet;
    if (wait >= 1 || sea || lf) h += `<div class="ln">${sea ? `${capFirst(sea.name)} is at sea with ${Math.round(sea.left)} gold` : `${capFirst(fleetName(civ))}: ${Math.round(wait)} gold of treasure waits in the colonies`}${lf ? ` · last fleet brought ${lf.got}${lf.lost ? `, lost ${lf.lost}` : ''}` : ''}</div>`;
  } else h += `<div class="ln dim2">free trade: any merchant may buy and sell in its markets</div>`;
  // markets
  const mk = [...new Set(ts.map(K => K.mkt).filter(id => id != null))].map(id => S.markets[id]).filter(Boolean);
  if (mk.length) {
    const m = mk.sort((a, b) => ts.filter(K => K.mkt === b.k).length - ts.filter(K => K.mkt === a.k).length)[0];
    h += `<div class="sec">The ${m.name} market${lvl(m) > 1.05 || lvl(m) < .95 ? ` <small>prices ×${lvl(m).toFixed(2)}</small>` : ''}</div>`;
    const goods = Object.keys(WARES).filter(g => m.stock[g] > .5 || m.demand[g] > .5).sort((a, b) => m.price[b] / WARES[b].base - m.price[a] / WARES[a].base);
    const nb = g => WARES[g].base * Math.pow(lvl(m), nomExp(g));
    h += `<div class="goods">${goods.slice(0, 14).map(g => `<span><i style="background:${rgb(WARE_COL[g])}"></i>${wName(g)} <b>${m.price[g].toFixed(1)}</b>${arrow(m.price[g], nb(g))}</span>`).join('')}</div>`;
    const prod = {}; for (const K of ts) if (K.rgo) prod[K.rgo] = (prod[K.rgo] || 0) + 1;
    h += `<div class="ln dim2">the realm works ${Object.entries(prod).sort((a, b) => b[1] - a[1]).map(([g, n]) => `${wName(g)}${n > 1 ? ` (${n})` : ''}`).join(', ')}${mk.length > 1 ? ` · trades in ${mk.length} markets` : ''}</div>`;
    const hq = ts.reduce((s, K) => s + (K.harvestQ ?? 1), 0) / Math.max(1, ts.length), hw = hq < .5 ? '<span class="warn">the harvest has failed</span>' : hq < .8 ? '<span class="warn">a poor harvest</span>' : hq > 1.15 ? 'a bumper harvest' : hq > .95 ? 'a good harvest' : 'a middling harvest';
    h += `<div class="ln">${hw} · bread ${grainDear(seat || ts[0]) > 1.3 ? '<span class="warn">dear</span>' : grainDear(seat || ts[0]) < .8 ? 'cheap' : 'at its usual price'}${climateNow() < -.06 ? ' · the cold years' : ''}${(C.grainOut || 0) > 10 ? ` · ships ${Math.round(C.grainOut)} sacks of grain west` : ''}${(C.grainIn || 0) > 10 ? ` · buys ${Math.round(C.grainIn)} sacks of Baltic grain` : ''}</div>`;
  }
  // industry
  const ws = S.buildings.filter(b => b.type === 'workshop' && ts.some(K => K.id === b.k));
  h += `<div class="sec">Industry</div>`;
  if (!ws.length) h += `<div class="ln dim2">no workshops yet</div>`;
  else { const by = {}; for (const b of ws) { const k = b.make; (by[k] = by[k] || []).push(b); } h += Object.entries(by).map(([ind, bs]) => { const pm = pmOf(kOf(bs[0]), ind); return `<div class="ln"><i class="sw" style="background:${rgb(WARE_COL[INDUSTRY[ind].out] || [246, 200, 60])}"></i>${bs.length} ${INDUSTRY[ind].name}${bs.length > 1 ? 's' : ''}<small>${pm ? pm.n : 'idle'} · ${Math.round(bs.reduce((s, b) => s + (b.made || 0), 0))} made</small></div>`; }).join(''); }
  // learning
  h += `<div class="sec">Learning · ${capFirst(curAge().name.replace('the ', ''))}</div>`;
  const t = C.research && TECH[C.research];
  h += `<div class="ln">${t ? `studying ${t.name} <span class="bar"><i style="left:0;width:${Math.min(100, (C.sci || 0) / advCost(civ, t) * 100)}%;background:#f0d070"></i></span>` : 'no advance to study'}</div>`;
  const cur = curAge().id, inAge = TECHS.filter(x => x.age === cur), got = seat ? inAge.filter(x => has(seat, x.id)) : [];
  h += `<div class="ln dim2">${got.length} of ${inAge.length} advances of this age${got.length ? `: ${got.slice(-4).map(x => x.name).join(', ')}` : ''}</div>`;
  h += `<div class="inst">${Object.keys(S.inst || {}).map(id => { const sh = C.instShare && C.instShare[id] || 0, em = C.inst && C.inst[id]; return `<span class="${em ? 'em' : ''}">${INSTITUTIONS[id].name.replace('the ', '')} <b>${em ? 'embraced' : Math.round(sh * 100) + '%'}</b></span>`; }).join('')}</div>`;
  return h;
}
function updRealm() {
  const el = $('realm'); if (!el) return;
  if (!realmOn || !S) { el.classList.remove('on'); document.body.classList.remove('realm'); return; }
  const civ = realmCiv || viewKingdom().civ;
  el.innerHTML = realmHTML(civ) + `<div class="ft">C to close · click a nation to see its realm</div>`;
  el.classList.add('on'); document.body.classList.add('realm');
}
