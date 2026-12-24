'use strict';
/* HUD, labels, info card, camera direction, music, saving, input and the main loop. */

// ---------- view ----------
function coalitionText(w) { const { A, B } = warCoalition(w); return A.length + B.length > 2 ? ` · ${A.map(c => CIV[c].adj).join(' & ')} against ${B.map(c => CIV[c].adj).join(' & ')}` : ''; }
// what a crown has thrown into a battle: its army, a landing force, its fleet
function armsOf(rd, A) { const a = rd.arms || {}, p = []; if (a.army) p.push('army'); if (a.landing) p.push('landing'); if (a.fleet) p.push('fleet'); if (!p.length) p.push(rd.kind === 'land' ? 'army' : 'landing'); return `${CV(A).adj} ${p.length > 1 ? p.slice(0, -1).join(', ') + ' and ' + p[p.length - 1] : p[0]}`; }
function sizeView(paint = true) {
  VW = Math.ceil(innerWidth / SCALE); VH = Math.ceil(innerHeight / SCALE);
  cv.width = VW + 1; cv.height = VH + 1; cv.style.width = (VW + 1) * SCALE + 'px'; cv.style.height = (VH + 1) * SCALE + 'px';
  // resizing a canvas blanks it: paint the view again at once, so no empty frame reaches the screen
  if (paint) repaintNow();
}
function repaintNow() { if (!S || typeof draw !== 'function') return; const t = performance.now() / 1000; try { draw(t); updLabels(); } catch (e) { console.error(e); } }
const ZOOMS = [1, 2, 3, 4, 5, 6, 7, 8];
function setZoom(z, sx = innerWidth / 2, sy = innerHeight / 2) {
  z = clamp(z, ZOOMS[0], ZOOMS[ZOOMS.length - 1]); if (z === SCALE || !S) return;
  const wx = cam.x + sx / SCALE, wy = cam.y + sy / SCALE, ctx_ = cam.tx - (cam.x + VW / 2), cty_ = cam.ty - (cam.y + VH / 2);
  SCALE = z; sizeView(false);
  cam.x = wx - sx / SCALE; cam.y = wy - sy / SCALE; clampCam();
  cam.tx = cam.x + VW / 2 + ctx_; cam.ty = cam.y + VH / 2 + cty_;
  repaintNow();
  store.set('hearthmere-zoom', String(z)); toast(`zoom ×${z}`);
}
function resetTransient() {
  if (typeof roadJobsReset === 'function') { roadJobsReset(); roadsBuilt = false; }   /* a new world or a load lays out its own roads */
  if (typeof WB !== 'undefined') { WB.cur = null; WB.until = 0; $('warbar').classList.remove('on', 'flash'); } particles = []; lanterns = []; clouds = []; precip = []; flocks = []; gulls = []; fireflies = []; raiders = []; shots = []; morningQ = []; whale = null; cardTarget = null; }

// ---------- log ----------
// every event is kept in a short history (L) and, where it has a place, is a link to it: click to go there
const logHist = [];
const kOfPoint = p => { if (!owner || !p) return null; const i = idx(clamp(Math.floor(p[0] / T), 0, S.W - 1), clamp(Math.floor(p[1] / T), 0, S.H - 1)), o = owner[i]; return o >= 0 ? S.kingdoms[o] : null; };
function eventPlace(K) {
  if (!K || !K.fire) return null;
  // a battle under way at that town is shown where the fighting is, not at the town square
  const rd = S && S.raids.find(r => r.def === K.id && r.phase !== 'sail' && r.phase !== 'muster');
  const lr = rd ? rd.raiders.filter(r => fighting(r) || r.state === 'siegecamp') : [];
  if (lr.length) return [lr.reduce((s, r) => s + r.x, 0) / lr.length, lr.reduce((s, r) => s + r.y, 0) / lr.length];
  return [(K.fire.tx + .5) * T, (K.fire.ty - 1) * T];
}
function logLine(h, withDay) {
  const el = document.createElement('div');
  if (withDay) { const d = document.createElement('span'); d.className = 'd'; d.textContent = h.when; el.appendChild(d); }
  if (h.col) { const d = document.createElement('span'); d.className = 'dot'; d.style.background = h.col; el.appendChild(d); }
  el.appendChild(document.createTextNode(h.msg)); if (h.alarm) el.className = 'alarm';
  if (h.at) { el.dataset.x = h.at[0]; el.dataset.y = h.at[1]; el.title = 'go there'; }
  // a campaign's event links both ends: the line goes to the army, this to the town it marches on
  if (h.at2) { const t = document.createElement('span'); t.textContent = ` → ${h.toName}`; t.style.cssText = 'font-style:normal;font-size:.8em;opacity:.75;margin-left:4px'; t.dataset.x = h.at2[0]; t.dataset.y = h.at2[1]; t.title = 'view the target'; el.appendChild(t); }
  return el;
}
function log(msg, alarm, K, to) {
  const h = { msg, alarm: !!alarm, col: K && K.banner ? rgb(K.banner) : null, at: eventPlace(K), at2: to ? eventPlace(to) : null, toName: to ? to.name : '', when: S ? `${yearNow()} · day ${dayOfYear()}` : '' };
  logHist.push(h); if (logHist.length > 60) logHist.shift();
  // an open history panel is never reshuffled under the pointer: new events wait behind a badge until asked for
  if ($('history').classList.contains('on')) { histNew++; const b = $('history').querySelector('.new'); if (b) b.textContent = `${histNew} new event${histNew > 1 ? 's' : ''} · click to show`; }
  const el = logLine(h, false);
  $('log').appendChild(el);
  while ($('log').children.length > 5) $('log').firstChild.remove();
  setTimeout(() => el.classList.add('old'), 30000); setTimeout(() => el.remove(), 34500);
}
function clearLog() { $('log').innerHTML = ''; logHist.length = 0; }
let histNew = 0;
function showHistory() {
  histNew = 0;
  const box = $('history'); box.innerHTML = '<h3>Recent events · click one to go there · L to close <span class="new" style="cursor:pointer;color:#ffd27a;margin-left:10px"></span></h3>';
  box.querySelector('.new').addEventListener('pointerup', e => { e.stopPropagation(); showHistory(); });
  for (let i = logHist.length - 1; i >= 0; i--) box.appendChild(logLine(logHist[i], true));
}
// go to a place at once (a long glide across the ocean at ×8 is wasted time); short hops still glide
function jumpTo(x, y) {
  cam.follow = null; cam.locked = false; cam.goal = false; cam.tx = x; cam.ty = y; cam.vx = cam.vy = 0;
  cam.x = x - VW / 2; cam.y = y - VH / 2; clampCam(); cam.next = 40; cam.manualUntil = 0;
}
function goPlace(x, y) { if (Math.hypot(x - (cam.x + VW / 2), y - (cam.y + VH / 2)) > VW * 1.5 || speed >= 4) jumpTo(x, y); else lookAt(x, y); }
// a panel acts only on a click that both began and ended on it: a drag of the map that happens to be let go over
// the event list or the nations must not send the view across the world
let tapOn = null;
function panelTap(el, fn) {
  el.addEventListener('pointerdown', e => { e.stopPropagation(); tapOn = el; });
  el.addEventListener('pointerup', e => {
    e.stopPropagation(); const ok = tapOn === el; tapOn = null;
    if (drag) { drag = null; document.body.classList.remove('drag'); }   /* the end of a drag begun on the map */
    if (ok) fn(e);
  });
}
for (const id of ['log', 'history']) panelTap($(id), e => { const el = e.target.closest('[data-x]'); if (!el) return; goPlace(+el.dataset.x, +el.dataset.y); if (id === 'history') $('history').classList.remove('on'); });
// text size and clear view, kept between visits
let uiScale = +(store.get('hearthmere-uiscale') || 1.15), clearView = store.get('hearthmere-clearview') === '1';
function setUiScale(s) { uiScale = clamp(Math.round(s * 20) / 20, .8, 2); document.documentElement.style.setProperty('--uis', uiScale); store.set('hearthmere-uiscale', String(uiScale)); }
setUiScale(uiScale);
let focus = null, focusDone = 0, toastT = 0;
function toast(msg, ms = 1800) { const t = $('toast'); t.textContent = msg; t.style.opacity = .9; clearTimeout(toastT); toastT = setTimeout(() => t.style.opacity = 0, ms); }

// ---------- camera ----------
function clampCam() { cam.x = CW <= VW ? (CW - VW) / 2 : clamp(cam.x, 0, CW - VW - 1); cam.y = CH <= VH ? (CH - VH) / 2 : clamp(cam.y, 0, CH - VH - 1); }
function viewKingdom() {
  const cx = (cam.x + VW / 2) / T, cy = (cam.y + VH / 2) / T;
  if (owner) { const o = owner[idx(clamp(Math.floor(cx), 0, S.W - 1), clamp(Math.floor(cy), 0, S.H - 1))]; if (o >= 0) return S.kingdoms[o]; }
  let best = null, bd = 1e9; for (const K of S.kingdoms) { const d = Math.hypot(K.fire.tx - cx, K.fire.ty - cy); if (d < bd) { bd = d; best = K; } }
  return best;
}
// a place the player asked to see: the camera goes there and stays a while before the auto camera wanders on
function lookAt(x, y) { cam.follow = null; cam.locked = false; cam.tx = x; cam.ty = y; cam.goal = true; cam.next = Math.max(cam.next, 40); }
function pickPOI() {
  const r = Math.random(); cam.follow = null;
  if (r < .38) { const sites = S.buildings.filter(b => b.progress < 1 && !b.charred); if (sites.length) { const b = pick(sites); lookAt((b.tx + 1) * T, (b.ty + 1) * T); return; } }
  if (r < .52) { const v = S.villagers.filter(v => !v.hidden && (v.state === 'walk' || v.state === 'work')); if (v.length) { cam.follow = pick(v); return; } }
  if (r < .64) { const s = S.ships.filter(s => s.i < s.pts.length && s.sinking === undefined); if (s.length) { cam.follow = pick(s); return; } }
  if (r < .78) { const K = pick(S.kingdoms); lookAt((K.fire.tx + .5) * T, (K.fire.ty - 1) * T); return; }
  if (r < .9 && S.buildings.length) { const b = pick(S.buildings); lookAt((b.tx + 1) * T, (b.ty + 1) * T); return; }
  const K = pick(S.kingdoms), s = pick(shoreTiles.filter(s => s[4] === K.comp && Math.hypot(s[0] - K.fire.tx, s[1] - K.fire.ty) < 30) || []);
  if (s) lookAt(s[0] * T, s[1] * T); else lookAt(K.fire.tx * T, K.fire.ty * T);
}
function camUpdate(dt, now) {
  if (now < cam.manualUntil) return;
  // the camera holds still unless the player moved it, or turned on the auto camera (A): no wandering, no jumping to battles
  if (!cam.auto) {
    if (cam.follow && !cam.locked) cam.follow = null;
    if (cam.locked && cam.follow) { const f = cam.follow, alive = f.pts ? S.ships.includes(f) && f.sinking === undefined : cardLive(f); if (alive && !f.hidden) { cam.tx = f.x; cam.ty = f.y; } else { cam.follow = null; cam.locked = false; } }
    else if (!cam.goal) { cam.tx = cam.x + VW / 2; cam.ty = cam.y + VH / 2; cam.vx = cam.vy = 0; return; }
  }
  if (cam.follow === 'raid') {
    const rd = S.raid;
    if (!rd) cam.follow = null;
    else {
      const lr = rd.raiders.filter(r => r.state === 'seek' || r.state === 'attack' || r.state === 'march' || r.state === 'muster' || r.state === 'ready');
      if (rd.phase === 'sail' && rd.ship) { cam.tx = rd.ship.x; cam.ty = rd.ship.y; }
      else if (lr.length) { cam.tx = lr.reduce((s, r) => s + r.x, 0) / lr.length; cam.ty = lr.reduce((s, r) => s + r.y, 0) / lr.length; }
      else if (rd.ship) { cam.tx = rd.ship.x; cam.ty = rd.ship.y; }
    }
  } else {
    if (!cam.locked) { cam.next -= dt; if (cam.next <= 0) { cam.next = R(25, 50); pickPOI(); } }
    if (cam.follow) {
      const f = cam.follow, alive = f.pts ? S.ships.includes(f) && f.sinking === undefined : cardLive(f);
      if (!alive) { cam.follow = null; cam.locked = false; cam.next = Math.min(cam.next, 3); } else if (!f.hidden) { cam.tx = f.x; cam.ty = f.y; } else if (!cam.locked) { cam.follow = null; cam.next = Math.min(cam.next, 3); }
    }
  }
  let dx = cam.tx - VW / 2 - cam.x, dy = cam.ty - VH / 2 - cam.y, d = Math.hypot(dx, dy);
  // a target more than a few screens off (a battle across the sea, a town picked from the list) is cut to, not glided to
  if (d > VW * 3 || (speed >= 4 && d > VW * 1.2)) { cam.x += dx; cam.y += dy; clampCam(); cam.vx = cam.vy = 0; dx = dy = d = 0; }
  if (cam.goal && d < 2) cam.goal = false;
  const maxV = d > 500 ? 340 : cam.locked ? 120 : cam.follow === 'raid' ? 45 : 24, want = Math.min(maxV, d * (d > 500 ? .9 : .35));
  const wvx = d > .5 ? dx / d * want : 0, wvy = d > .5 ? dy / d * want : 0;
  cam.vx += (wvx - cam.vx) * Math.min(1, dt * 1.2); cam.vy += (wvy - cam.vy) * Math.min(1, dt * 1.2);
  cam.x += cam.vx * dt; cam.y += cam.vy * dt;
  // whatever the zoom and game speed, a followed ship or soldier is never let out of the middle of the view: the glide
  // above is for looking, this leash is for keeping up
  if (cam.follow && cam.follow !== 'raid' && !cam.follow.hidden) {
    const f = cam.follow, mx = VW * .22, my = VH * .22, ox = f.x - (cam.x + VW / 2), oy = f.y - (cam.y + VH / 2);
    if (Math.abs(ox) > mx) cam.x += ox - Math.sign(ox) * mx;
    if (Math.abs(oy) > my) cam.y += oy - Math.sign(oy) * my;
  }
  clampCam();
}

// ---------- labels over capitals ----------
const labelEls = new Map();
function updLabels() {
  const box = $('labels'), seen = new Set();
  for (const K of S.kingdoms) {
    if (K.abandoned) continue;
    let el = labelEls.get(K.id);
    if (!el) { el = document.createElement('div'); el.className = 'label'; el.innerHTML = '<b></b><small></small>'; box.appendChild(el); labelEls.set(K.id, el); }
    seen.add(K.id);
    const x = (K.fire.tx * T + 4 - cam.x) * SCALE, y = ((K.fire.ty - 4) * T - 26 - cam.y) * SCALE;
    if (x < -200 || y < -60 || x > innerWidth + 200 || y > innerHeight + 60) { el.style.display = 'none'; continue; }
    el.style.display = ''; el.style.transform = `translate(${x.toFixed(0)}px,${y.toFixed(0)}px) translate(-50%,-100%)`;
    if (el.dataset.k !== K.name + K.pop + K.civ) { el.dataset.k = K.name + K.pop + K.civ; el.firstChild.textContent = K.name; el.firstChild.style.borderColor = rgb(K.banner); el.lastChild.textContent = `${CV(K).adj} · ${K.pop}`; }
  }
  for (const [id, el] of labelEls) if (!seen.has(id)) { el.remove(); labelEls.delete(id); }
}

// where a ship is bound and what she carries: passengers by name, the post, and any small freight
function voyageLines(t) {
  const v = t.voy; let h = '';
  if (t.task === 'moored') return t.type === 'merchant' && !t.relief ? `<span class="tr">at her berth, taking cargo, passengers and the post</span>` : '';
  if (!v) return '';
  if (v.at || t.task === 'in port') return `<span class="tr">in port at ${v.at || v.to}</span>`;
  if (v.to) h += `<span class="tr">bound for ${v.to}${v.from && v.from !== v.to ? ` from ${v.from}` : ''}</span>`;
  const pax = (t.pax || []).map(p => p[0]).filter(u => u.passage === t.id);
  if (pax.length) h += `<span class="tr">${pax.length} passenger${pax.length > 1 ? 's' : ''}: ${pax.slice(0, 4).map(u => fullName(u)).join(', ')}${pax.length > 4 ? ` and ${pax.length - 4} more` : ''}</span>`;
  const goods = [];
  if (v.mail) goods.push(`the post (${v.mail} letters)`);
  if (v.freight) goods.push(...[].concat(v.freight));
  if (goods.length) h += `<span class="tr">carrying ${goods.join(', ')}</span>`;
  return h;
}
// ---------- info card ----------
let cardTarget = null;
function cardFor(t, doing) {
  if (t.pts) {
    const K = t.k >= 0 ? S.kingdoms[t.k] : null;
    const task = { moored: 'at anchor', out: 'heading out to the fishing grounds', fishing: 'fishing', home: 'sailing home', trade: 'on a trading voyage', 'in port': 'unloading in a foreign port', patrol: 'on patrol', post: 'carrying the post', passage: 'carrying passengers', relief: 'carrying grain and supplies to a sister town', hunt: 'engaging the enemy', escort: 'escorting the troop ship', sail: t.type === 'pirate' ? 'hunting for plunder' : t.type === 'settlers' ? 'searching for new land' : 'under way', leave: 'fleeing with the loot', outbound: `bound for ${t.dest}`, middle: `on the Middle Passage to ${t.dest}` }[t.task] || t.task || 'under way';
    return `<b>${K ? 'The ' : ''}${t.name}</b><span>${K ? `${CV(K).adj} ${shipLabel(t)} of ${K.name}` : 'pirate ship'}</span><span>hull ${Math.max(0, t.hp)}/${SHIP[t.type].hp}${t.cargo ? ` · ${t.cargo.length} ${t.type === 'slaver' ? 'captives' : ''} aboard` : ''}</span><i>${task}</i>${voyageLines(t)}`;
  }
  // a man under arms: what he is doing is what his army or his war party is doing, not his errand of before
  if (t.v) { const base = cardFor(t.v, soldierActivity(t)); return base.replace('</span>', `</span><span class="tr">${soldierDoing(t)}</span>`); }
  const K = kOf(t), a = Math.floor(age(t));
  const ev = t.events.slice(-2).reverse().map(e => `<em>${e}</em>`).join('');
  const par = t.parents && t.parents.length ? `<span class="tr">child of ${t.parents.join(' and ')}</span>` : '', fam = t.kids ? ` · ${t.kids} ${t.kids === 1 ? 'child' : 'children'}` : '';
  return `<b>${fullName(t)} <small>${t.sex === 'f' ? '♀' : '♂'}</small></b><span>${roleName(t)}, ${a} · ${K.name}${fam}</span><span class="tr">${ancestryText(t)}${t.gen ? ` · generation ${t.gen + 1}` : ''}</span>${par}<span class="tr">${t.traits.join(' · ')}</span><i>${doing || doingText(t)}</i>${ev}`;
}
// a soldier under arms is drawn as a figure of his army or his campaign (t), and is himself the person t.v
function cardLive(t) {
  if (t.pts) return S.ships.includes(t);
  if (t.v && t.v._au === t) return liveArmies().some(A => A.men.includes(t.v));
  if (t.v) return raiders.includes(t) && t.state !== 'dead' && t.state !== 'home';
  return S.villagers.includes(t);
}
function soldierDoing(t) {
  if (t.v._au === t) { const A = liveArmies().find(A => A.men.includes(t.v)); if (!A) return ''; return `${A.name} · ${A.battle ? 'in the line of battle' : A.siege ? 'at the siege' : A.state === 'march' ? 'on the march' : 'in camp'}`; }
  const st = { muster: 'mustering for the campaign', march: 'on the march', seek: 'advancing on the enemy', attack: 'in the thick of the fighting', siege: 'at the siege', siegecamp: 'in the siege lines', flee: t.routed ? 'in flight' : t.laden ? 'laden with plunder' : 'withdrawing', ready: 'drawn up for battle' }[t.state] || 'on campaign';
  return `${st}${t.routed ? ' · routed' : ''} · ${t.hp > 0 ? Math.max(1, Math.round(t.hp)) : 0} hp`;   // a man still standing is never shown at 0
}
const rd0 = t => t.rd && S.raids.includes(t.rd) ? t.rd : null;
function soldierActivity(t) {
  if (t.v._au === t) {
    const A = liveArmies().find(A => A.men.includes(t.v)); if (!A) return 'under arms';
    return A.battle ? 'fighting in the line of battle' : A.siege ? `in the siege lines before ${A.siege.name}` : A.inFort ? `holding ${A.inFort.name}` : A.state === 'march' ? (A.plan && A.plan.kind === 'retreat' ? 'falling back with the army' : A.plan && A.plan.kind === 'hunt' ? 'marching after the enemy' : 'marching with the army') : A.state === 'quarters' ? 'in winter quarters' : 'in camp with the army';
  }
  if (t.routed) return 'running for his life';
  if (t.state === 'flee') return t.laden ? 'carrying off the plunder' : rd0(t) && rd0(t).recalled ? 'recalled with the army' : 'falling back in good order';
  return { muster: 'mustering for the campaign', march: 'marching with the war party', seek: 'advancing on the enemy', attack: 'fighting hand to hand', siege: 'battering at the walls', siegecamp: 'in the siege lines', ready: 'drawn up for battle', aboard: 'aboard a transport' }[t.state] || 'on campaign';
}
function updCard() {
  const el = $('card'), t = cardTarget;
  if (!t || !cardLive(t)) { cardTarget = null; el.style.opacity = 0; return; }
  el.innerHTML = cardFor(t); el.style.opacity = .92;
}

// ---------- HUD ----------
function hudUpdate() {
  if (!S) return;
  const hr = hour(), si = SI, p = precipAmt(), oc = overcast();
  const tod = hr < 5 ? 'night' : hr < 8 ? 'early morning' : hr < 12 ? 'morning' : hr < 17 ? 'afternoon' : hr < 20.5 ? 'evening' : 'night';
  const sky = p > .65 ? (si.i === 2 ? 'a tropical storm' : 'steady rain') : p > 0 ? 'a passing shower' : oc > .3 ? 'overcast' : (hr > 20.5 || hr < 5) ? 'starry' : 'clear skies';
  const phase = si.f < .34 ? 'early ' : si.f > .67 ? 'late ' : '';
  const year = 1492 + Math.floor(S.t / (SEASON_DAYS * 4));
  const pr = S.raids.find(r => r.kind === 'pirate'), PD = pr ? S.kingdoms[pr.def] : null;
  const wars = S.wars.map(w => w.joint ? `${warName(w)}` : `${warName(w)} ${fmtScore(w, w.a)}`).concat(pr ? [pr.phase === 'sail' ? `pirates approaching ${PD.name}` : `pirates ashore at ${PD.name}!`] : []);
  const raid = wars.length ? ` &nbsp;·&nbsp; <span class="warn">⚔ ${wars.join(' · ')}</span>` : '';
  const plagues = S.kingdoms.filter(k => k.epi && k.epi.cases > 2).map(k => `${DISEASES[k.epi.d].name} in ${k.name}`), famines = S.kingdoms.filter(k => k.famine).map(k => k.name);
  const pand = S.pandemic ? ` &nbsp;·&nbsp; <span class="warn">☠ PANDEMIC: ${DISEASES[S.pandemic.d].name}, ${S.pandemic.dead} dead in ${plural(S.pandemic.towns.length, 'town')}</span>` : '';
  const woes = pand + (plagues.length ? ` &nbsp;·&nbsp; <span class="warn">☠ ${plagues.slice(0, 3).join(' · ')}${plagues.length > 3 ? ` +${plagues.length - 3}` : ''}</span>` : '') + (famines.length ? ` &nbsp;·&nbsp; <span class="warn">famine in ${famines.slice(0, 3).join(', ')}${famines.length > 3 ? ` +${famines.length - 3}` : ''}</span>` : '');
  const K = viewKingdom();
  $('status').innerHTML = `<b style="border-color:${rgb(K.banner)}">${K.name}</b> <span class="sub">${CV(K).adj}</span> &nbsp;·&nbsp; ${year}, day ${dayOfYear()} &nbsp;·&nbsp; ${phase}${SEASONS[si.i]} &nbsp;·&nbsp; ${tod} &nbsp;·&nbsp; ${sky}${raid}${woes}`;
  const houses = built(K, 'house').length, guards = S.villagers.filter(v => v.k === K.id && (v.role === 'soldier' || pirateHand(v))).length, ships = S.ships.filter(s => s.k === K.id && s.sinking === undefined).length;
  const CR = crownOf(K), res = CR && CR.research && TECH[CR.research] ? ` · learning ${TECH[CR.research].name} ${Math.floor(clamp((CR.sci || 0) / advCost(K.civ, TECH[CR.research]), 0, 1) * 100)}%` : '';
  const G = goodsOf(K), gl = Object.keys(GOODS).filter(g => G[g] >= 1).map(g => `${g} ${Math.floor(G[g])}`).join(' · '), ens = S.villagers.filter(v => v.k === K.id && v.role === 'enslaved').length;
  $('res').textContent = `${K.pop} people${ens ? ` (${ens} enslaved)` : ''} · ${houses} houses · ${guards} ${CV(K).soldier}s · ${ships} ship${ships === 1 ? '' : 's'} · wood ${Math.floor(K.wood)} · stone ${Math.floor(K.stone)} · food ${Math.floor(K.food)} (grain ×${(K.price ? K.price.food : priceOf(K, 'food')).toFixed(1)}) · gold ${Math.floor(K.gold)}${relCiv(K.civ) && yearNow() >= 1517 && regionOf(K) === 'europe' ? ` · ${(K.prot || 0) >= .5 ? `${Math.round(K.prot * 100)}% ${townFaith(K)}` : (K.prot || 0) >= .03 ? `${Math.round(K.prot * 100)}% Protestant` : 'Catholic'}` : ''}${K.loyal !== undefined && seatOf(K.civ) !== K ? ` · loyalty ${Math.round(K.loyal)}` : ''}${gl ? ' · ' + gl : ''}${K.captives >= 1 ? ` · ${Math.floor(K.captives)} captives held` : ''}${res}${speed !== 1 ? ` · speed ×${speed}` : ''}`;
  updNations(K);
  updCard();
  updRealm();
  const fe = $('focus');
  if (focus) {
    const left = Math.max(0, focus.end - Date.now()), mm = Math.floor(left / 60000), ss = Math.floor(left / 1000) % 60;
    fe.innerHTML = `${mm}:${String(ss).padStart(2, '0')}<small>${focus.kind === 'focus' ? 'focus' : 'break'} · P to stop</small>`; fe.style.opacity = .85;
    if (left <= 0) {
      if (focus.kind === 'focus') { focusDone++; log(`Focus session ${focusDone} complete. ${K.name} lights lanterns in your honour.`, false, K); releaseLanterns(14, K); Music.bell(1); focus = { kind: 'break', end: Date.now() + 5 * 60000 }; }
      else { log('Your break is over. Press P when you are ready for another round.'); Music.bell(.7); focus = null; }
    }
  } else fe.style.opacity = 0;
}

// ---------- war banner + victory bar ----------
const WB = { cur: null, until: 0, att0: 1, def0: 1 };
function raidPhase(rd) {
  const D = S.kingdoms[rd.def], live = rd.raiders.filter(r => fighting(r) || r.state === 'siegecamp' || r.state === 'muster' || r.state === 'ready' || r.state === 'aboard');
  const backs = rd.raiders.filter(r => (r.state === 'flee' || r.state === 'board') && !r.routed), back = backs.length, laden = backs.filter(r => r.laden).length;
  const fieldOn = rd.relief && !rd.relief.over, relN = fieldOn ? reliefLive(rd).length : 0, guards = S.villagers.filter(v => v.guard === rd && !v.hidden && (!v.wounded || v.state === 'defend')).length;   // a wounded man still at his post is still a defender
  const garrison = S.villagers.filter(v => v.k === D.id && v.role === 'soldier' && !v.wounded).length;
  const hit = rd.raiders.filter(r => (r.state === 'attack' || r.foe) && !r.routed).length;
  let verb, engaged = false, def = guards + relN, dverb = 'defending';
  if (rd.phase === 'muster') { verb = `gathering at ${rd.stage ? 'the muster' : 'home'}`; def = garrison; dverb = 'in garrison'; }
  else if (rd.phase === 'sail') { verb = 'at sea'; def = garrison; dverb = 'in garrison'; }
  else if (rd.phase === 'siege') { verb = 'besieging'; def = garrison; dverb = 'holding the walls'; }
  else if (fieldOn && rd.relief.engaged) { verb = 'in battle'; engaged = true; dverb = 'in the field'; }   // (counted below from the men on the field only)
  else if (fieldOn) { verb = 'marching'; dverb = 'barring the road'; }
  else if (hit || rd.arrived) { verb = hit ? `engaged${hit < live.length ? ` (of ${live.length})` : ''}` : 'before the town'; engaged = true; if (!def && rd.arrived) verb = rd.keepHp !== undefined && !rd.keepTaken ? `storming the ${keepWord(D)}` : `sacking ${D.name}`; }   // nobody left to fight: the men are in the streets, not before them
  else { verb = rd.sighted ? 'approaching' : 'on the march'; if (!rd.sighted) { def = garrison; dverb = 'in garrison'; } }
  // with the soldiers gone, the townsfolk the raiders fall on still fight for their lives
  if (engaged && !def) { const folkIn = new Set(rd.raiders.filter(r => r.prey && !r.routed && r.state !== 'dead').map(r => r.prey)).size; if (folkIn) { def = folkIn; dverb = 'townsfolk fighting back'; } }
  const onField = verb === 'in battle' ? rd.raiders.filter(r => r.landWar && fighting(r)).length : -1;
  return { n: onField >= 0 ? onField : hit && verb.startsWith('engaged') ? hit : live.length, verb, back, laden, def, dverb, engaged };
}
// where to look for a battle now: the fighting, the column on the march, the ship, or the town
function raidScene(rd) {
  const lr = rd.raiders.filter(r => fighting(r) || r.state === 'siegecamp' || r.state === 'muster' || r.state === 'ready');
  if (rd.phase === 'sail' && rd.ship) return [rd.ship.x, rd.ship.y];
  if (lr.length) { const H = rd.marchers && rd.marchers[0]; if (H && !rd.arrived) return [H.x, H.y]; return [lr.reduce((s, r) => s + r.x, 0) / lr.length, lr.reduce((s, r) => s + r.y, 0) / lr.length]; }
  const D = S.kingdoms[rd.def]; return [(D.fire.tx + .5) * T, (D.fire.ty - 1) * T];
}
panelTap($('warbar'), () => { if (S && S.raid && S.raids.includes(S.raid)) goPlace(...raidScene(S.raid)); });
function warSides(rd) {
  const att = rd.raiders.filter(r => r.state !== 'dead' && r.state !== 'home' && !r.routed).reduce((s, r) => s + Math.max(0, r.hp), 0);
  const def = (rd.sighted ? S.villagers.filter(v => v.guard === rd && !v.wounded) : S.villagers.filter(v => v.k === rd.def && v.role === 'soldier' && !v.wounded)).reduce((s, v) => s + Math.max(0, v.hp), 0);
  return [att, def];
}
// a raid is a strike with no war declared: no land changes hands, the raiders want loot, captives or the freedom of
// those held in bondage; a war is fought between crowns, battle after battle, for towns and provinces
function raidTitle(rd, A, D) {
  if (rd.revolt) return `Slave revolt in ${D.name}!`;
  if (!A) return rd.haven != null ? `Pirate raid on ${D.name}!` : `Pirates off ${D.name}!`;
  // a war's campaign is named for what is happening now: the march on the town, a battle on the road where the
  // defenders bar the way (named, like the log, for the town nearest the field), then the fight for the town itself
  if (rd.war) { const rl = rd.relief; return rl && rl.engaged && !rl.over && rl.where ? `The Battle of ${rl.where}` : rd.phase === 'siege' ? `The siege of ${D.name}` : rd.kind === 'land' && !rd.arrived && rd.phase !== 'sail' ? `The march on ${D.name}` : `The Battle of ${D.name}`; }
  return rd.catchers ? `Slave-catchers at ${D.name}` : rd.expedition && D.freedAt != null ? `The retaking of ${D.name}` : rd.expedition ? `Expedition against ${D.name}` : rd.hunt ? `Pirate hunt at ${D.name}` : rd.maroonRaid ? `Maroon raid on ${D.name}` : `Raid on ${D.name}`;
}
const raidKind = rd => rd.revolt ? 'the enslaved rise against their masters' : rd.expedition ? 'a slave-catching expedition · no war, no quarter' : rd.hunt ? 'a punitive squadron against a pirate nest' : rd.maroonRaid ? 'a raid to free the enslaved · no war declared' : 'a raid · no war declared';
function warResult(rd, won, D, A) {
  const el = $('warbar'), them = A ? A.name : (rd.captain || 'The pirates');
  if (rd.revolt) { el.querySelector('.wt').textContent = won ? `The revolt in ${D.name} is crushed` : `${D.name} is free!`; el.querySelector('.wg').textContent = won ? 'the rebels are hanged or put back in chains' : 'the colony belongs to those it held in chains'; el.querySelector('i.a').style.width = won ? '0%' : '100%'; el.classList.add('on', 'flash'); WB.cur = null; WB.until = performance.now() + 9000; return; }
  if (A && !rd.war) { const t = won ? `${D.name} holds` : rd.catchers ? `Captives taken from ${D.name}` : rd.expedition ? `${D.name} burns` : rd.hunt ? `${D.name} is taken` : rd.maroonRaid ? `Freedom raid on ${D.name} succeeds` : `${D.name} plundered`; el.querySelector('.wt').textContent = t; el.querySelector('.wg').textContent = won ? 'the raiders are driven off' : 'a raid, not a war: no land changes hands'; el.querySelector('i.a').style.width = won ? '0%' : '100%'; el.querySelector('.na').textContent = CV(A).adj; el.querySelector('.nd').textContent = CV(D).adj; el.classList.add('on', 'flash'); WB.cur = null; WB.until = performance.now() + 9000; return; }
  const fa = A ? folk(A) : 'pirates';
  el.querySelector('.wt').textContent = won ? (A ? `The ${folk(D)} hold ${D.name}!` : `${D.name} drives off the pirates!`) : rd.annexed ? `${D.name} falls to the ${fa}!` : rd.ceded ? `The ${fa} seize land around ${D.name}!` : `The ${fa} plunder ${D.name}`;
  el.querySelector('.wg').textContent = won ? 'victory for the defenders' : rd.annexed ? 'the town changes flags' : rd.ceded ? 'a district changes hands' : 'the raiders carry off their loot';
  const a = el.querySelector('i.a'); a.style.width = won ? '0%' : '100%';
  el.querySelector('.na').textContent = A ? CV(A).adj : 'pirates'; el.querySelector('.nd').textContent = A ? CV(D).adj : D.name;
  el.classList.add('on', 'flash'); WB.cur = null; WB.until = performance.now() + 9000;
}
function updWarBar() {
  const el = $('warbar'), rd = S.raid;
  if (!rd) { if (WB.until && performance.now() > WB.until) { el.classList.remove('on', 'flash'); WB.until = 0; } return; }
  const D = S.kingdoms[rd.def], A = rd.att >= 0 ? S.kingdoms[rd.att] : null, [att, def] = warSides(rd);
  if (WB.cur !== rd) {
    WB.cur = rd; WB.until = 0;
    const w = rd.war ? S.wars.find(x => x.id === rd.war) : null;
    el.querySelector('.wt').textContent = raidTitle(rd, A, D);
    el.querySelector('.wg').textContent = rd.revolt ? `led by ${rd.captain} · ${raidKind(rd)}` : A && !w ? `${armsOf(rd, A)} · ${raidKind(rd)}` : A ? `${armsOf(rd, A)} against the ${folk(D)} · ${w ? 'the ' + warName(w) + (w.cause ? (w.joint ? ', by ' : ', over ') + w.cause : '') + coalitionText(w) : ''}` : `${rd.captain || 'a pirate crew'} · raiding for loot`;
    el.querySelector('i.a').style.background = A ? rgb(A.banner) : '#6b6158';
    el.querySelector('i.d').style.background = rgb(D.banner);
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('on', 'flash');
  }
  // the name follows the campaign: the march, then the battle on the road, then the fight for the town
  { const tt = raidTitle(rd, A, D), te = el.querySelector('.wt'); if (te.textContent !== tt) te.textContent = tt; }
  // the counts say what is really happening: men still fighting, men falling back, a town with no one left to hold it
  // the labels follow what the men are really doing: gathering, on the march, engaged, besieging or falling back
  const ph = raidPhase(rd), n = ph.n, aName = rd.revolt ? 'rebels' : A ? CV(A).adj : 'pirates', dName = A ? CV(D).adj : D.name;
  el.querySelector('.na').textContent = n ? `${aName} · ${n} ${ph.verb}` : `${aName} · ${ph.back ? (ph.laden * 2 >= ph.back ? `${ph.back} carrying off the plunder` : `${ph.back} withdrawing`) : 'none left in the field'}`;
  el.querySelector('.nd').textContent = ph.def ? `${ph.def} ${ph.dverb} · ${dName}` : n && ph.engaged ? (wallUp(D) ? `no defenders left · the walls of ${D.name} still stand` : `no defenders left · ${D.name} is at their mercy`) : `0 defending · ${dName}`;
  el.querySelector('i.a').style.width = (att + def > 0 ? 100 * att / (att + def) : 50).toFixed(1) + '%';
}
// ---------- scoreboard ----------
function updNations(cur) {
  const sol = new Map(), shp = new Map(), ens = new Map(), inc = (M, k) => M.set(k, (M.get(k) || 0) + 1);
  for (const v of S.villagers) { if (v.role === 'soldier') inc(sol, v.k); if (v.role === 'enslaved') inc(ens, v.k); }
  for (const v of awayVillagers()) inc(sol, v.k);
  for (const s of S.ships) if (s.sinking === undefined) inc(shp, s.k);
  const rows = S.kingdoms.filter(k => !k.abandoned).sort((a, b) => b.pop - a.pop).map(k => {
    const soldiers = sol.get(k.id) || 0, ships = shp.get(k.id) || 0;
    const war = S.wars.some(w => w.a === k.civ || w.b === k.civ) ? ' ⚔' : '';
    return `<tr data-k="${k.id}" class="${k === cur ? 'cur' : ''}"><td><i style="background:${rgb(k.banner)}"></i>${k.name}${war}<small>${CV(k).adj}</small></td><td>${k.pop}</td><td>${built(k, 'house').length}</td><td>${ens.get(k.id) || ''}</td><td>${S.buildings.filter(b => b.k === k.id && b.progress < 1).length}</td><td>${soldiers}</td><td>${ships}</td><td>${k.techs.length}</td></tr>`;
  }).join('');
  const total = S.kingdoms.reduce((s, k) => s + k.pop, 0);
  const html = `<tr class="hd"><th>${S.kingdoms.length} nations · ${total} people</th><th title="people">ppl</th><th title="houses">hse</th><th title="enslaved people">ens</th><th title="buildings under construction">bld</th><th title="soldiers">sol</th><th title="ships">shp</th><th title="technologies">tec</th></tr>${rows}`;
  if (html !== updNations.last) { updNations.last = html; $('nations').innerHTML = html; }
  if (S.prices) { const P = S.prices, tr = S.trade; $('market').innerHTML = `<b>Atlantic market</b> ${Object.keys(GOODS).map(g => `${g} <i>${P[g].toFixed(1)}</i>`).join(' · ')}<br>${tr.captives} people carried into slavery · ${tr.died} died at sea · ${tr.fled} escaped${tr.maroons ? ` · ${tr.maroons} maroon town${tr.maroons > 1 ? 's' : ''}` : ''}`; }
}
// ---------- music: sweeping orchestral pieces (free recordings in ./music, see music/CREDITS.txt) ----------
const TRACKS = [
  ['01-borodin-steppes.m4a', 'Borodin', 'In the Steppes of Central Asia'],
  ['02-scheherazade-baghdad.m4a', 'Rimsky-Korsakov', 'Scheherazade · Festival at Baghdad'],
  ['03-verdi-aida-march.m4a', 'Verdi', 'Triumphal March from Aida'],
  ['04-holst-mars.m4a', 'Holst', 'Mars, the Bringer of War'],
  ['05-mussorgsky-great-gate.m4a', 'Mussorgsky', 'The Great Gate of Kiev'],
  ['06-mussorgsky-bald-mountain.m4a', 'Mussorgsky', 'Night on Bald Mountain'],
  ['07-tchaikovsky-marche-slave.m4a', 'Tchaikovsky', 'Marche Slave'],
  ['08-wagner-valkyries.m4a', 'Wagner', 'Ride of the Valkyries'],
];
const Music = {
  ac: null, on: store.get('hearthmere-music') !== 'off', started: false, audio: null, order: [], ti: 0, vol: 0, gapT: 0, fails: 0, missing: false, lastBoom: 0,
  init() {
    const ac = this.ac = new (window.AudioContext || window.webkitAudioContext)();
    this.master = ac.createGain(); this.master.gain.value = 0; this.master.connect(ac.destination);
    const rev = ac.createConvolver(), len = ac.sampleRate * 2.6, ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    rev.buffer = ir; const revG = ac.createGain(); revG.gain.value = .35;
    this.bus = ac.createGain(); this.bus.gain.value = .7; this.bus.connect(this.master); this.bus.connect(rev); rev.connect(revG); revG.connect(this.master);
    const nb = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), nd = nb.getChannelData(0); let last = 0;
    for (let i = 0; i < nd.length; i++) { const w = Math.random() * 2 - 1; last = (last + .02 * w) / 1.02; nd[i] = last * 3.5; }
    const wb = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), wd = wb.getChannelData(0); for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1;
    this.noise = wb;
    const waves = ac.createBufferSource(); waves.buffer = nb; waves.loop = true; const wlp = ac.createBiquadFilter(); wlp.type = 'lowpass'; wlp.frequency.value = 420;
    this.waveG = ac.createGain(); this.waveG.gain.value = .02; waves.connect(wlp); wlp.connect(this.waveG); this.waveG.connect(this.master); waves.start();
    const rain = ac.createBufferSource(); rain.buffer = wb; rain.loop = true; const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900; const rlp = ac.createBiquadFilter(); rlp.type = 'lowpass'; rlp.frequency.value = 5000;
    this.rainG = ac.createGain(); this.rainG.gain.value = 0; rain.connect(hp); hp.connect(rlp); rlp.connect(this.rainG); this.rainG.connect(this.master); rain.start();
  },
  start() {
    if (this.started) return; this.started = true;
    try { if (!this.ac) this.init(); this.ac.resume(); this.master.gain.setTargetAtTime(this.on ? .6 : 0, this.ac.currentTime, 1.2); } catch (e) { console.warn(e); }
    $('music').style.opacity = 0;
    this.next(); setInterval(() => this.tick(), 200);
  },
  next() {
    if (this.ti >= this.order.length) { const o = shuffle(TRACKS.map((_, i) => i)); if (o[0] === this.cur && o.length > 1) o.push(o.shift()); this.order = o; this.ti = 0; }
    const k = this.order[this.ti++], a = this.audio || (this.audio = new Audio());
    this.cur = k; this.vol = 0; this.gapT = 0; a.volume = 0; a.preload = 'auto'; a.src = 'music/' + TRACKS[k][0];
    a.onended = () => { this.gapT = R(5, 10); };
    a.onerror = () => { if (++this.fails >= TRACKS.length) { this.missing = true; return; } this.next(); };
    a.onplaying = () => { this.fails = 0; };
    if (this.on) a.play().then(() => toast('♪ ' + TRACKS[k][1] + ' — ' + TRACKS[k][2], 6000)).catch(() => {});
  },
  tick() {
    const dt = .2;
    if (this.ac && S) {
      this.rainG.gain.setTargetAtTime(precipAmt() * .06, this.ac.currentTime, 1.5);
      this.waveG.gain.setTargetAtTime(.014 + .01 * Math.sin(this.ac.currentTime * .35), this.ac.currentTime, 1);
    }
    if (this.gapT > 0) { this.gapT -= dt; if (this.gapT <= 0) this.next(); }
    const a = this.audio; if (!a) return;
    this.vol += clamp((this.on ? .5 : 0) - this.vol, -dt * .25, dt * .12);
    a.volume = clamp(this.vol, 0, 1);
    if (!this.on && this.vol <= .001 && !a.paused) a.pause();
  },
  toggle() {
    if (!this.started) { this.on = true; this.start(); }
    else {
      this.on = !this.on;
      if (this.ac) { this.ac.resume(); this.master.gain.setTargetAtTime(this.on ? .6 : 0, this.ac.currentTime, .6); }
      if (this.on && this.audio) { if (this.missing) { this.missing = false; this.fails = 0; this.next(); } else if (this.audio.ended) this.next(); else this.audio.play().catch(() => {}); }
    }
    store.set('hearthmere-music', this.on ? 'on' : 'off'); $('music').style.opacity = 0;
    toast(this.on ? 'music on' : 'music off');
    if (this.on) setTimeout(() => { if (this.missing) toast('no music found: keep the music folder next to index.html', 5000); }, 1500);
  },
  bell(vol = 1, t) {
    if (!this.ac || !this.on) return; const ac = this.ac; t = t ?? ac.currentTime + .05;
    for (const [r, a, d] of [[1, .06, 4], [2.0, .03, 3], [2.76, .02, 2.4], [5.4, .01, 1.2], [.5, .025, 4.5]]) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 330 * r; g.gain.setValueAtTime(a * vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g); g.connect(this.bus); o.start(t); o.stop(t + d + .1); }
  },
  alarm() { if (!this.ac || !this.on) return; const t = this.ac.currentTime + .05; for (let k = 0; k < 3; k++) this.bell(.7, t + k * 1.4); },
  clang() { if (!this.ac || !this.on || Math.random() < .6) return; const ac = this.ac, t = ac.currentTime + .01, o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = R(1800, 2600); g.gain.setValueAtTime(.008, t); g.gain.exponentialRampToValueAtTime(.0001, t + .12); o.connect(g); g.connect(this.bus); o.start(t); o.stop(t + .15); },
  boom() {
    if (!this.ac || !this.on) return; const ac = this.ac; if (ac.currentTime - this.lastBoom < .4) return; this.lastBoom = ac.currentTime;
    const t = ac.currentTime + .01, src = ac.createBufferSource(), lp = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = this.noise; lp.type = 'lowpass'; lp.frequency.value = 180; g.gain.setValueAtTime(.06, t); g.gain.exponentialRampToValueAtTime(.0001, t + .9);
    src.connect(lp); lp.connect(g); g.connect(this.master); src.start(t, R(0, 2)); src.stop(t + 1);
  },
};

// ---------- save & load ----------
const KIND_CODE = { oak: 'o', palm: 'p', pine: 'n' }, CODE_KIND = { o: 'oak', p: 'palm', n: 'pine' };
// trees, sorted by tile, as gaps from the last: base-26 digits, capitals for all but the final lowercase one,
// then the kind and the growth, so a forest of a third of a million fits in a browser's storage
// the forest in the save: only the patches that are no longer as the wild map has them (felled, replanted, grown,
// built over), each as its key and four letters a tree: where in the patch, what kind, how grown
function packForest() {
  const out = [];
  for (const k of matCells) { const ci = tgCell(k); if (ci < 0 || cellWild(k, ci)) continue; let s = '';
    for (const t of treeGrid.raw(k) || []) s += String.fromCharCode(97 + t.tx % TG, 97 + t.ty % TG) + KIND_CODE[t.kind] + Math.round(t.g * 35).toString(36);
    out.push([k, s]); }
  return out;
}
function plantCell(k, list) {
  const ci = tgCell(k); if (ci < 0 || treeMat[ci]) return; const c = wakeCell(k, ci, true);
  for (const [tx, ty, kind, g] of list) { if (river[idx(tx, ty)] || tile[idx(tx, ty)] < 2) continue; const t = makeTree(tx, ty, kind, g); t.si = S.trees.length; S.trees.push(t); c.push(t); }
}
function unpackForest(cells) {
  for (const [k, s] of cells) { const x0 = (k % 4096) * TG, y0 = ((k / 4096) | 0) * TG, list = [];
    for (let j = 0; j + 3 < s.length; j += 4) list.push([x0 + s.charCodeAt(j) - 97, y0 + s.charCodeAt(j + 1) - 97, CODE_KIND[s[j + 2]] || 'oak', parseInt(s[j + 3], 36) / 35]);
    plantCell(k, list); }
}
// a world saved before the forest was one fixed map: its woods about the towns are kept as they were, and the far
// wilderness becomes the wild forest
function unpackOldTrees(str, near) {
  const by = new Map(); let k = 0, i = 0;
  while (k < str.length) {
    let g = 0, c; while ((c = str.charCodeAt(k++)) < 97) g = g * 26 + (c - 65); g = g * 26 + (c - 97); i += g;
    const tx = i % S.W, ty = (i / S.W) | 0, key = tgKey(tx, ty);
    if (near.has(key)) { let l = by.get(key); if (!l) by.set(key, l = []); l.push([tx, ty, CODE_KIND[str[k]] || 'oak', parseInt(str[k + 1], 36) / 35]); }
    k += 2;
  }
  for (const key of near) plantCell(key, by.get(key) || []);
}
// the autosave packs the world on the page (a few milliseconds) and compresses it on a worker thread (the long
// part), so play never stops for it. Leaving the page saves at once, the old way: there is no time to wait
let saveWk = null, saveSeq = 0;
function saveWorker() {
  if (saveWk !== null) return saveWk;
  try {
    const src = `const LZ_CAP = ${LZ_CAP}, lzWidth = ${lzWidth.toString()};\n${lzPack.toString()}\nonmessage = e => postMessage([e.data[0], lzPack(e.data[1])]);`;
    saveWk = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    saveWk.onmessage = e => { if (e.data[0] === saveSeq) store.set(SAVE_KEY, e.data[1]); };
    saveWk.onerror = () => { saveWk = false; };
  } catch (e) { saveWk = false; }
  return saveWk;
}
function autoSave() { save(true); }
function save(bg) {
  if (!S) return;
  try {
    const bi = new Map(S.buildings.map((b, i) => [b, i]));
    const people = S.villagers.slice();
    for (const v of awayVillagers()) if (!people.includes(v)) { const K = S.kingdoms[v.k]; const c = Object.assign({}, v); [c.x, c.y] = gatePos(K); people.push(c); }
    const out = {
      v: 3, seed: S.seed, t: S.t, nextId, prices: S.prices, mktStock: S.mktStock, companies: S.companies, bankers: S.bankers, fleets: S.fleets, trade: S.trade, nextConflict: S.nextConflict, wars: S.wars, warSeq: S.warSeq, pacts: S.pacts, truces: S.truces, pandemic: S.pandemic, flags: S.flags, crowns: S.crowns, markets: S.markets, inst: S.inst, age: S.age, weather: S.weather,
      kingdoms: S.kingdoms.map(K => { const c = Object.assign({}, K); delete c.beach; delete c.beachAt; for (const k in c) if (k[0] === '_') delete c[k]; return c; }),
      tcells: packForest(),
      rocks: S.rocks.map(r => [r.tx, r.ty, r.size, r.hp]),
      buildings: S.buildings.map(b => ({ type: b.type, k: b.k, tx: b.tx, ty: b.ty, progress: +b.progress.toFixed(3), hp: Math.round(b.hp), roof: b.roof, wall: b.wall, stone: b.stone, out: b.out, charred: b.charred, estate: b.estate, estateK: b.estateK, storeys: b.storeys, ship: b.ship, dir: b.dir, upgrade: b.upgrade, name: b.name, make: b.make, made: b.made && Math.round(b.made) })),
      farms: S.farms.map(f => [f.k, f.tx, f.ty, f.state, +f.g.toFixed(2), f.crop, f.estate ? 1 : 0]),
      villagers: people.map(v => ({ id: v.id, k: v.k, civ: v.civ, first: v.first, last: v.last, x: Math.round(v.x), y: Math.round(v.y), skin: v.skin, hair: v.hair, shirt: v.shirt, hood: v.hood, role: v.role, occ: v.occ, hp: Math.round(v.hp), maxhp: v.maxhp, wounded: v.wounded, speed: +v.speed.toFixed(2), born: +v.born.toFixed(3), life: Math.round(v.life), traits: v.traits, events: v.events, sex: v.sex, tone: v.tone, anc: v.anc, hairG: v.hairG, enslaved: v.enslaved, mother: v.mother, father: v.father, parents: v.parents, gen: v.gen, kids: v.kids, spouse: v.spouse, from: v.from, home: v.home ? bi.get(v.home) ?? -1 : -1 })),
      sheep: S.sheep.map(s => [Math.round(s.x), Math.round(s.y), s.lamb ? 1 : 0]),
      ships: S.ships.filter(s => s.home && s.sinking === undefined && (s.type === 'fisher' || s.type === 'merchant' || s.type === 'warship')).map(s => [s.type, s.k, s.name, bi.get(s.home), s.hp]),
      wear: (() => { const o = []; for (let i = 0; i < S.wear.length; i++) if (S.wear[i]) o.push(i, S.wear[i]); return o; })(),
    };
    const json = JSON.stringify(out), wk = bg === true && saveWorker();
    if (wk) wk.postMessage([++saveSeq, json]); else { ++saveSeq; store.set(SAVE_KEY, lzPack(json)); }   // (a save at once outdates one still being packed)
  } catch (e) { console.warn('save failed', e); }
}
function load() {
  const raw = store.get(SAVE_KEY); if (!raw) return false;
  try {
    const d = JSON.parse(raw[0] === 'Z' ? lzUnpack(raw) : raw); if (d.v !== 3) return false;
    resetTransient();
    S = { seed: d.seed, W: WORLD_W, H: WORLD_H, t: d.t, trees: [], rocks: [], buildings: [], farms: [], villagers: [], sheep: [], ships: [], kingdoms: [], wear: null, weather: d.weather, flags: d.flags || {}, nextConflict: d.nextConflict, raid: null, raids: [], wars: d.wars || [], warSeq: d.warSeq || 0, pacts: d.pacts || null, truces: d.truces || [], pandemic: d.pandemic || null };
    buildTerrain(d.seed, S.W, S.H);
    S.wear = new Uint8Array(S.W * S.H); for (let k = 0; k < d.wear.length; k += 2) S.wear[d.wear[k]] = d.wear[k + 1];
    nextId = d.nextId || 1;
    S.crowns = d.crowns || null; S.markets = d.markets || null; S.inst = d.inst || null; S.age = d.age || 0;
    S.prices = d.prices; S.mktStock = d.mktStock || null; S.companies = d.companies || null; S.bankers = d.bankers || null; S.fleets = (d.fleets || []).map(f => Object.assign(f, { restored: true })); S.trade = d.trade || { captives: 0, died: 0, fled: 0, maroons: 0 };
    S.kingdoms = d.kingdoms.map(K => Object.assign(K, { comp: landComp[idx(K.fire.tx, K.fire.ty)] }));
    forestReset(); genWild(false);
    if (d.tcells) unpackForest(d.tcells);
    else if (d.trees) { const near = new Set(), mark = (tx, ty, r) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) near.add(tgKey(clamp(tx, 0, S.W - 1) + x * TG, clamp(ty, 0, S.H - 1) + y * TG)); };
      for (const K of d.kingdoms) mark(K.fire.tx, K.fire.ty, 3); for (const b of d.buildings) mark(b.tx, b.ty, 1); for (const f of d.farms) mark(f[1], f[2], 1);
      for (const key of [...near]) if (tgCell(key) < 0) near.delete(key); unpackOldTrees(d.trees, near); }
    for (const [tx, ty, size, hp] of d.rocks) if (!river[idx(tx, ty)] && tile[idx(tx, ty)] >= 2) S.rocks.push({ id: nextId++, tx, ty, size, hp, res: 0 });
    for (const b of d.buildings) { const bt = BT[b.type]; if (b.ship && !SHIP[b.ship.type]) b.ship.type = 'merchant'; S.buildings.push(Object.assign({ w: bt.w, h: bt.h, fire: 0, cd: 0 }, b)); }   // a packet's keel, from before packets were merchantmen
    for (const [k, tx, ty, state, g, crop, est] of d.farms) S.farms.push({ k, tx, ty, w: 3, h: 2, state, g, res: 0, crop, estate: !!est });
    for (const s of d.sheep) { const sh = makeSheep(s[0], s[1]); sh.lamb = !!s[2]; S.sheep.push(sh); }
    rebuildOcc();
    for (const o of d.villagers) {
      const v = Object.assign(makeVillager(S.kingdoms[o.k], o.x, o.y), o);
      v.home = o.home >= 0 ? S.buildings[o.home] || null : null; v.state = 'idle'; v.timer = R(0, 3); v.path = []; v.hidden = false;
      const tx = Math.floor(v.x / T), ty = Math.floor(v.y / T); if (blocked(tx, ty)) [v.x, v.y] = gatePos(S.kingdoms[v.k]);
      S.villagers.push(v);
    }
    // a settlers' voyage under way is not saved (its people come home to their town): the crown that sent it sends
    // another, rather than waiting years for a colony that never landed
    for (const K of S.kingdoms) if (K.pendingSite) { K.pendingSite = null; K.nextFound = 0; if (S.crowns && S.crowns[K.civ]) S.crowns[K.civ].nextColony = 0; }
    for (const [type, k, name, hi, hp] of d.ships || []) { const dock = S.buildings[hi], K = S.kingdoms[k]; if (!dock || !K) continue; const s = launchShip(K, dock, type === 'packet' ? 'merchant' : type, true); if (s) { s.name = name; s.hp = hp; } }
    // a world saved before a strait was cut through: whatever stood where the water now runs is gone, and walls that
    // crossed it are traced afresh along the shore
    const wet = b => { if (b.type === 'dock') return false; for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (tile[idx(b.tx + x, b.ty + y)] < 2) return true; return false; };
    const drowned = new Set(S.buildings.filter(wet));
    if (drowned.size) {
      for (const b of drowned) setOcc(b, 0);
      S.buildings = S.buildings.filter(b => !drowned.has(b));
      for (const v of S.villagers) if (drowned.has(v.home)) v.home = null;
      S.ships = S.ships.filter(s => !drowned.has(s.home));
      rebuildOcc();
    }
    for (const K of S.kingdoms) if (K.walls && K.walls.segs && K.walls.segs.some(g => tile[idx(Math.floor(g.x / T), Math.floor(g.y / T))] < 2)) K.walls.rs = null;
    countPop(); assignHomes(); computeTerritory();
    clearLog();
    const K = S.kingdoms.reduce((a, b) => (a.pop > b.pop ? a : b));
    cam.x = K.fire.tx * T - VW / 2; cam.y = K.fire.ty * T - VH / 2; clampCam();
    SI = seasonInfo(); renderTerrainAll();
    log(`The Atlantic world, day ${dayNum()}. Welcome back.`);
    return true;
  } catch (e) { console.warn('load failed', e); store.del(SAVE_KEY); return false; }
}

// ---------- loop & input ----------
let last = performance.now(), hudT = 0, saveT = 0, labelT = 0;
// saving is the costliest thing the game does, so it happens rarely, and whenever the page is put away
addEventListener('visibilitychange', () => { if (document.hidden && S) save(); });
addEventListener('pagehide', () => { if (S) save(); });
function frame(now) {
  requestAnimationFrame(frame);
  const el = now - last; if (el < 1000 / 31) return; last = now;
  const dt = Math.min(el / 1000, .1);
  // the game runs faster by taking longer steps, not more of them: one step of at most 0.3 seconds of game time
  // covers what speed asks for; and if the simulation eats more than its share of the frame, the rest of the
  // frame's game time is let go, so a busy world slows down instead of freezing the page
  { let left = dt * speed; const t0 = performance.now();
    while (left > 1e-4) { const st = Math.min(left, .3); update(st); left -= st; if (performance.now() - t0 > 45) break; } }
  camUpdate(dt, now);
  cardTarget = cam.follow && cam.follow !== 'raid' ? cam.follow : cardTarget && now < cam.manualUntil ? cardTarget : null;
  draw(now / 1000);
  updLabels();
  hudT -= dt; if (hudT <= 0) { hudT = .5; hudUpdate(); updWarBar(); }
  saveT -= dt; if (saveT <= 0) { saveT = 120; autoSave(); }
}
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || !S) return;
  const k = e.key.toLowerCase();
  if (k !== 'm' && Music.on) Music.start();
  if (k === 'f') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); }
  else if (k === 'h') document.body.classList.toggle('nohud');
  else if (k === 'a') { cam.auto = !cam.auto; cam.goal = false; cam.next = 2; store.set('hearthmere-autocam', cam.auto ? '1' : '0'); toast(cam.auto ? 'auto camera on' : 'camera stays put'); }
  else if (k === 'c') { realmOn = !realmOn; realmCiv = null; updRealm(); }
  else if (k === 'l') { const b = $('history'); if (b.classList.toggle('on')) showHistory(); }
  else if (k === 'v') { clearView = !clearView; store.set('hearthmere-clearview', clearView ? '1' : '0'); toast(clearView ? 'clear view: softer night and glow, so soldiers and walls stand out' : 'full atmosphere'); }
  else if (k === '[' || k === ']') { setUiScale(uiScale + (k === ']' ? .1 : -.1)); toast(`text size ${Math.round(uiScale * 100)}%`); }
  else if (k === 'm') Music.toggle();
  else if (k === 'p') { if (focus) { focus = null; toast('focus timer stopped'); } else { focus = { kind: 'focus', end: Date.now() + 25 * 60000 }; toast('25 minute focus session started'); } hudUpdate(); }
  else if (k === 'r') { if (!startConflict(true)) toast('the seas are quiet for now'); }
  else if (k === 'k') { const K = S.kingdoms[cam.kIdx++ % S.kingdoms.length]; lookAt((K.fire.tx + .5) * T, (K.fire.ty - 1) * T); cam.next = 40; cam.manualUntil = 0; toast(K.name); }
  else if (k === '=' || k === '+') setZoom(SCALE + 1);
  else if (k === '-' || k === '_') setZoom(SCALE - 1);
  else if (k === 'arrowright' || k === 'arrowleft') { const sp = [1, 2, 4, 8], i = sp.indexOf(speed); speed = sp[clamp(i + (k === 'arrowright' ? 1 : -1), 0, sp.length - 1)]; toast(`speed ×${speed}`); hudUpdate(); }
  else if (k === 'n') { if (!genBusy && confirm('Begin a new world? This one will be lost to legend.')) beginNewWorld(); }
});
let idleT = 0, drag = null;
panelTap($('nations'), e => {
  const tr = e.target.closest('tr[data-k]'); if (!tr || !S) return;
  const K = S.kingdoms[+tr.dataset.k]; if (realmOn) { realmCiv = K.civ; updRealm(); } goPlace((K.fire.tx + .5) * T, (K.fire.ty - 1) * T); cam.next = 40; cam.manualUntil = 0; hudUpdate();
});
addEventListener('pointerdown', e => { if (Music.on) Music.start(); drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false }; });
addEventListener('pointerup', e => {
  tapOn = null;
  if (drag && !drag.moved && S) { // a click: look closer at whoever is there
    const wx = cam.x + e.clientX / SCALE, wy = cam.y + e.clientY / SCALE; let best = null, bd = 12;
    for (const v of S.villagers) if (!v.hidden) { const d = Math.hypot(v.x - wx, v.y - 5 - wy); if (d < bd) { bd = d; best = v; } }
    // soldiers too: those marching on campaign, and the men of the standing armies in camp, on the march or in line
    for (const r of raiders) if (r.v && r.state !== 'dead' && r.state !== 'home' && r.state !== 'aboard') { const d = Math.hypot(r.x - wx, r.y - 5 - wy); if (d < bd) { bd = d; best = r; } }
    for (const A of liveArmies()) for (const v of A.men) { const a = v._au; if (!a) continue; const d = Math.hypot(a.x - wx, a.y - 5 - wy); if (d < bd) { bd = d; best = a; } }
    for (const s of S.ships) { const d = Math.hypot(s.x - wx, s.y - 5 - wy); if (d < bd + 4) { bd = d; best = s; } }
    if (best) { cam.follow = best; cam.locked = true; cam.manualUntil = 0; hudUpdate(); } else if (cam.locked) { cam.locked = false; cam.follow = null; cam.next = 2; }
  }
  drag = null; document.body.classList.remove('drag');
});
addEventListener('pointermove', e => {
  document.body.classList.remove('idle'); $('hint').style.opacity = .75; clearTimeout(idleT);
  idleT = setTimeout(() => { document.body.classList.add('idle'); $('hint').style.opacity = 0; }, 3500);
  if (drag && e.buttons && S) {
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 4) drag.moved = true;
    if (!drag.moved) return;
    document.body.classList.add('drag');
    cam.x -= (e.clientX - drag.x) / SCALE; cam.y -= (e.clientY - drag.y) / SCALE; clampCam();
    drag.x = e.clientX; drag.y = e.clientY; cam.vx = cam.vy = 0; cam.manualUntil = performance.now() + 25000; cam.locked = false; cam.goal = false; if (cam.follow !== 'raid') cam.follow = null;
  }
});
let wheelAcc = 0;
addEventListener('wheel', e => {
  if (e.target.closest && e.target.closest('#nwrap')) return;
  e.preventDefault(); if (!S) return;
  wheelAcc += e.deltaY * (e.deltaMode === 1 ? 30 : 1);
  if (Math.abs(wheelAcc) >= 60) { setZoom(SCALE + (wheelAcc < 0 ? 1 : -1), e.clientX, e.clientY); wheelAcc = 0; }
}, { passive: false });
addEventListener('resize', () => { sizeView(); if (S) clampCam(); });
addEventListener('beforeunload', save);
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

// charting a world takes a few seconds: say so on a dimmed screen first, and let that be painted before the work begins
let genBusy = false;
function beginNewWorld() {
  genBusy = true; const el = $('loading'); el.textContent = 'Charting a new world…'; el.style.transition = 'none'; el.style.opacity = .95; document.body.classList.add('charting');
  requestAnimationFrame(() => setTimeout(() => {
    try { store.del(SAVE_KEY); for (const [, el2] of labelEls) el2.remove(); labelEls.clear(); newWorld((Math.random() * 2147483647) | 0); for (let i = 0; i < 120; i++) clouds.push(newCloud(R(-40, CW))); save(); }
    finally { genBusy = false; document.body.classList.remove('charting'); el.style.transition = ''; el.style.opacity = 0; }
  }, 30));
}
function boot() {
  SCALE = clamp(parseInt(store.get('hearthmere-zoom')) || 2, 1, 8);
  cam.auto = store.get('hearthmere-autocam') === '1';
  sizeView();
  if (VW < 60 || VH < 60) { setTimeout(boot, 250); return; }
  if (!load()) newWorld((Math.random() * 2147483647) | 0);
  SI = seasonInfo();
  for (let i = 0; i < 120; i++) clouds.push(newCloud(R(-40, CW)));
  $('loading').style.opacity = 0;
  $('hint').style.opacity = .75; setTimeout(() => $('hint').style.opacity = 0, 8000);
  if (Music.on) { $('music').style.opacity = .85; setTimeout(() => { if (!Music.started) $('music').style.opacity = 0; }, 15000); }
  requestAnimationFrame(frame);
}
setTimeout(boot, 60);
