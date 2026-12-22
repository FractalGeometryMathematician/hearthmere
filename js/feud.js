'use strict';
/* The blood feud between the maroons and the Europeans. There is no peace and no trade between them: a maroon
   town is outside every crown's law, and to the maroons every white man is a slaver or a slave-catcher. Their
   markets are closed to each other, their ships fight wherever they meet, and their people kill each other on sight:
   a woodcutter met in the forest, a hunter on the road, a fisherman on the shore. Children and the old run;
   everyone else fights. */

// the crowns of Europe: a European town whose crown sits in Europe (not pirates, not the sultanates of North Africa)
const whiteCiv = civ => civ !== 'pirate' && CIV[civ] && CIV[civ].european && (() => { const s = seatOf(civ); return !!s && regionOf(s) === 'europe'; })();
function bloodFeud(A, B) { return (A.civ === 'maroon' && whiteCiv(B.civ)) || (B.civ === 'maroon' && whiteCiv(A.civ)); }

let feudT = 0;
const FEUD_R = 44;
function feudScan(dt) {
  if ((feudT -= dt) > 0) return; feudT = .5;
  const mar = [], white = [];
  const wc = {}; const isW = civ => (wc[civ] ??= whiteCiv(civ));
  for (const v of S.villagers) {
    if (v.hidden || v.state === 'defend' || v.state === 'feud' || v.state === 'refuge' || v.state === 'sleep') continue;
    const K = S.kingdoms[v.k]; if (!K || K.abandoned) continue;
    if (K.civ === 'maroon') mar.push(v);
    else if (isW(K.civ) && regionOf(K) !== 'europe' && !v.enslaved) white.push(v);
  }
  if (!mar.length || !white.length) return;
  for (const m of mar) {
    if (m.state === 'feud') continue;
    let w = null, bd = FEUD_R;
    for (const o of white) { if (o.state === 'feud') continue; const d = Math.abs(o.x - m.x) + Math.abs(o.y - m.y); if (d < bd) { bd = d; w = o; } }
    if (!w) continue;
    startFeud(m, w); startFeud(w, m);
    const MK = S.kingdoms[m.k], WK = S.kingdoms[w.k];
    if (Math.random() < .35) log(`${fullName(m)} of ${MK.name} and ${fullName(w)} of ${WK.name} meet near ${battlePlace(m.x, m.y)}, and draw their blades.`, false, MK);
  }
}
function startFeud(v, foe) { interrupt(v); v.state = 'feud'; v.feudFoe = foe; v.feudT = 0; v.path = []; }
function updFeud(v, dt) {
  const f = v.feudFoe, K = kOf(v);
  v.feudT += dt;
  if (!f || !S.villagers.includes(f) || f.hidden || f.state !== 'feud' || v.feudT > 40 || Math.hypot(f.x - v.x, f.y - v.y) > 140) { v.feudFoe = null; idle(v, R(.5, 2)); return; }
  // the young and the old run for home
  if (age(v) < 14 || age(v) > 60) {
    const dx = v.x - f.x, dy = v.y - f.y, d = Math.hypot(dx, dy) || 1;
    if (!moveToward(v, v.x + dx / d * 20, v.y + dy / d * 20, dt, (v.speed || 11) * 1.1)) { v.feudFoe = null; goRefuge(v); }
    v.anim = (v.anim || 0) + dt; return;
  }
  engage(v, f, dt, K, armsMul(K) * fightMul(v) * (v.role === 'soldier' ? 1.4 : 1));
  if (f.hp <= 0) {
    const FK = kOf(f); FK.graves++;
    event(v, `killed ${fullName(f)} of ${FK.name}`); event(f, `was killed by ${fullName(v)} of ${K.name}`);
    if (Math.random() < .5) log(`${fullName(f)} of ${FK.name} was killed by ${fullName(v)} of ${K.name}.`, true, FK);
    removeVillager(f); v.feudFoe = null; idle(v, R(1, 3));
  }
}
