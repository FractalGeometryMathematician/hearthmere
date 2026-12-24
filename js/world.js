'use strict';
/* Terrain: the Atlantic world rasterised, eroded with noise, split into islands; territory and sea routes. */
let S = null, CW = 0, CH = 0, VW = 0, VH = 0, SI = null;
let civBorder = new Map(), desert, river, navR, wComp, realm, riverShore = [], tileH, tile, occ, landComp, compSize, coastDist, shoreTiles = [], owner = null, borderVer = 0;
let hAt = null, vAt = null, rAt = null; // per-pixel height, colour variation and river strength, computed on demand

const idx = (x, y) => y * S.W + x;
const inB = (x, y) => x >= 0 && y >= 0 && x < S.W && y < S.H;
const isLand = (x, y) => inB(x, y) && tile[idx(x, y)] >= 2;
const isWater = (x, y) => inB(x, y) && tile[idx(x, y)] < 2;
// water a ship can sail: the sea, lakes, and the broad rivers that reach them
const isSail = (x, y) => inB(x, y) && (tile[idx(x, y)] < 2 || navR[idx(x, y)] === 1);
function blocked(x, y) { if (!isLand(x, y)) return true; const i = idx(x, y); if (tile[i] === 5) return true; const o = occ[i]; return o === 2 || o === 3 || o === 5; }

const tLon = tx => fracLon((tx + .5) / S.W), tLat = ty => fracLat((ty + .5) / S.H);
const lonTile = lon => lonFrac(lon) * S.W, latTile = lat => latFrac(lat) * S.H;
const regionAt = (tx, ty) => { const lo = tLon(tx), la = tLat(ty); return lo > -20 && la > 35 ? 'europe' : lo > -20 ? 'africa' : 'americas'; };
const regionOf = K => regionAt(K.fire.tx, K.fire.ty);
function lonlatPx(lon, lat, w, h) { return [lonFrac(lon) * w, latFrac(lat) * h]; }
// draws the named layers of the map at w×h and returns each as a 0..1 Float32Array
const LAKE_STRAITS = [
  [[[-84.9, 46.6], [-84.3, 46.35], [-83.9, 46.05]], .3],                    // St Marys: Superior to Huron
  [[[-85.3, 45.85], [-84.75, 45.8], [-84.3, 45.75]], .35],                  // Mackinac: Michigan to Huron
  [[[-82.45, 43.15], [-82.5, 42.6], [-82.9, 42.35], [-83.15, 42.0]], .25],  // St Clair and Detroit: Huron to Erie
  [[[-79.0, 42.8], [-79.05, 43.05], [-79.1, 43.35]], .22],                  // Niagara: Erie to Ontario
];
const INLAND_WATERS = new Set(['Lake Superior', 'Lake Michigan', 'Lake Huron', 'Lake Erie', 'Lake Ontario', 'Zuiderzee']);
function rasterGeo(w, h, want) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });
  const ppd = w / (LON1 - LON0), sec = lat => 1 / Math.cos(lat * Math.PI / 180);
  const layer = fn => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.strokeStyle = '#fff'; fn(); const d = g.getImageData(0, 0, w, h).data, out = new Float32Array(w * h); for (let i = 0; i < w * h; i++) out[i] = d[i * 4] / 255; return out; };
  const centre = pts => { let cx = 0, cy = 0; for (const p of pts) { cx += p[0]; cy += p[1]; } return [cx / pts.length, cy / pts.length]; };
  const poly = (pts, sc = 1) => { const [cx, cy] = centre(pts); g.beginPath(); pts.forEach((p, i) => { const [x, y] = lonlatPx(cx + (p[0] - cx) * sc, cy + (p[1] - cy) * sc, w, h); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); g.fill(); };
  const ell = (e, k = 1, mn = 0) => { const [x, y] = lonlatPx(e[0], e[1], w, h); g.beginPath(); g.ellipse(x, y, Math.max(Math.max(e[2] * k, mn) * ppd, 1.2), Math.max(Math.max(e[3] * k, mn) * ppd * sec(e[1]), 1.2), (e[4] || 0) * Math.PI / 180, 0, 6.2832); g.fill(); };
  const line = (pts, wd, minW) => { g.lineWidth = Math.max(minW, wd * ppd * sec(pts[0][1])); g.beginPath(); pts.forEach((p, i) => { const [x, y] = lonlatPx(p[0], p[1], w, h); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); };
  g.lineCap = 'round'; g.lineJoin = 'round';
  const L = {
    // the real coasts, from Natural Earth; it counts lakes as land, so the Great Lakes and the Zuiderzee of 1492
    // are cut back out, with the small lakes
    land: () => {
      for (const P of COAST) { g.beginPath(); for (const r of P) { for (let k = 0; k < r.length; k += 2) { const [x, y] = lonlatPx(r[k], r[k + 1], w, h); k ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); } g.fill('evenodd'); }
      g.fillStyle = '#000'; for (const Wt of WATERS) if (INLAND_WATERS.has(Wt.name)) poly(Wt.pts); for (const e of LAKES) ell(e);
      // the Great Lakes are one sea: the straits between them (St Marys, Mackinac, St Clair and Detroit, Niagara) are cut open
      g.strokeStyle = '#000'; for (const [pts, wd] of LAKE_STRAITS) line(pts, wd, 3); g.strokeStyle = '#fff';
    },
    des: () => { for (const D of DESERTS) poly(D); },
    banks: () => { for (const e of BANKS) ell(e); for (const e of ISLES) ell(e, 2.4); },
    mtn: () => { for (const [pts, wd, ht] of RANGES) { const v = Math.round((ht ?? .55) * 255); g.strokeStyle = `rgb(${v},${v},${v})`; line(pts, wd, 1); } },
    strait: () => { for (const [pts, wd] of STRAITS) line(pts, wd, 4.5); },
    river: () => { for (const [pts, w0, w1] of RIVERS) for (let k = 0; k < pts.length - 1; k++) line([pts[k], pts[k + 1]], lerp(w0, w1, k / Math.max(1, pts.length - 2)), 1.5); },
  };
  const out = {}; for (const k of want) out[k] = layer(L[k]); return out;
}
function boxBlur(src, w, h, r, passes) {
  const a = Float32Array.from(src), b = new Float32Array(w * h), n = 2 * r + 1;
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++) { const o = y * w; let s = 0; for (let x = -r; x <= r; x++) s += a[o + clamp(x, 0, w - 1)]; for (let x = 0; x < w; x++) { b[o + x] = s / n; s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } }
    for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += b[clamp(y, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { a[y * w + x] = s / n; s += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; } }
  }
  return a;
}
// bilinear lookup of a grid stored at 1/k of pixel resolution, in pixel coordinates
function sampler(a, w, h, k) {
  return (x, y) => {
    const fx = (x + .5) / k - .5, fy = (y + .5) / k - .5, x0 = clamp(Math.floor(fx), 0, w - 2), y0 = clamp(Math.floor(fy), 0, h - 2), tx = clamp(fx - x0, 0, 1), ty = clamp(fy - y0, 0, 1), i = y0 * w + x0;
    return (a[i] * (1 - tx) + a[i + 1] * tx) * (1 - ty) + (a[i + w] * (1 - tx) + a[i + w + 1] * tx) * ty;
  };
}

function buildTerrain(seed, W, H) {
  CW = W * T; CH = H * T;
  const q = 4, gw = Math.ceil(CW / q), gh = Math.ceil(CH / q), fine = rasterGeo(gw, gh, ['land', 'river', 'strait']), coarse = rasterGeo(W, H, ['banks', 'mtn', 'des']);
  const sL = sampler(boxBlur(fine.land, gw, gh, 2, 3), gw, gh, q), sL2 = sampler(boxBlur(fine.land, gw, gh, 11, 3), gw, gh, q), sR = sampler(boxBlur(fine.river, gw, gh, 1, 1), gw, gh, q), sSt = sampler(boxBlur(fine.strait, gw, gh, 1, 1), gw, gh, q);
  const sM = sampler(boxBlur(coarse.mtn, W, H, 1, 2), W, H, T), sB = sampler(boxBlur(coarse.banks, W, H, 2, 3), W, H, T), sD = sampler(boxBlur(coarse.des, W, H, 3, 2), W, H, T);
  const n1 = makeNoise(seed), n2 = makeNoise(seed + 101), n3 = makeNoise(seed + 202), n4 = makeNoise(seed + 404), n5 = makeNoise(seed + 505);
  const fs = 1 / (T * 12), cs = 1 / (T * 3.5), vs = 1 / (T * 7), ms = 1 / (T * 5);
  // a strait is always open sea: deep down its middle, shelving to a real shore at its banks
  hAt = (x, y) => {
    const h = baseH(x, y), st = sSt(x, y); if (st < .12) return h;
    const tgt = -.05 - st * .2; return tgt < h ? lerp(h, tgt, smooth(clamp((st - .12) / .26, 0, 1))) : h;
  };
  const baseH = (x, y) => {
    const L = sL(x, y);
    if (L < .06 && sB(x, y) < .04) return (L - .5) * 1.15 - .015;
    const cr = n2(x * cs, y * cs, 3) - .5, edge = 1 - Math.min(1, Math.abs(L - .5) * 2.2);
    const Lp = L + cr * .45 * edge;
    let h;
    if (Lp < .5) {
      h = (Lp - .5) * 1.15 - .015;
      if (h > -.4) { const b = sB(x, y); if (b > .05) { const tgt = -.095 + cr * .04; if (tgt > h) h = lerp(h, tgt, clamp((b - .05) * 1.8, 0, 1)); } }
    } else {
      const inland = clamp((Lp - .5) / .3, 0, 1), det = n1(x * fs, y * fs, 4), I = clamp((sL2(x, y) - .55) / .4, 0, 1);
      h = inland < .2 ? .012 + inland * .15 : .042 + (inland - .2) * (.12 + det * .4) + I * det * .45;
      const m = sM(x, y);
      if (m > .03) { const ridge = 1 - Math.abs(n4(x * ms, y * ms, 4) * 2 - 1); h += smooth(clamp(m * 1.3, 0, 1)) * (.3 + ridge * .75) * (.55 + .45 * m) * clamp(inland * 2.5, 0, 1); }
      const dz = sD(x, y); if (dz > .3 && m < .2) { const k = smooth(clamp((dz - .3) / .3, 0, 1)); h = lerp(h, .03 + det * .018, k); }
    }
    return h;
  };
  vAt = (x, y) => n3(x * vs, y * vs, 2);
  rAt = sR;
  tile = new Uint8Array(W * H); occ = new Uint8Array(W * H); desert = new Uint8Array(W * H); river = new Uint8Array(W * H); tileH = new Float32Array(W * H);
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    const px = tx * T + T / 2, py = ty * T + T / 2, h = hAt(px, py), i = ty * W + tx;
    tileH[i] = h; tile[i] = h < -.12 ? 0 : h < 0 ? 1 : h < .05 ? 2 : h < .6 ? 3 : h < .85 ? 4 : 5;
    if (tile[i] === 5 && n5(tx / 5, ty / 5, 2) < .45) tile[i] = 4; // passes through every range
    if (h >= 0 && sD(px, py) > .45) desert[i] = 1;
    if (h >= 0 && sR(px, py) > .4) river[i] = 1;
  }
  // islands and continents
  landComp = new Int32Array(W * H).fill(-1); compSize = [];
  const pass = i => tile[i] >= 2 && tile[i] <= 4, qu = new Int32Array(W * H);
  for (let s = 0; s < W * H; s++) {
    if (!pass(s) || landComp[s] >= 0) continue;
    const cid = compSize.length; let h = 0, t = 0; qu[t++] = s; landComp[s] = cid;
    while (h < t) { const c = qu[h++], cx = c % W, cy = (c / W) | 0; for (let d = 0; d < 4; d++) { const nx = cx + DX[d], ny = cy + DY[d]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const ni = ny * W + nx; if (pass(ni) && landComp[ni] < 0) { landComp[ni] = cid; qu[t++] = ni; } } }
    compSize.push(t);
  }
  coastDist = new Uint8Array(W * H).fill(255); { let h = 0, t = 0; for (let i = 0; i < W * H; i++) if (tile[i] < 2) { coastDist[i] = 0; qu[t++] = i; } while (h < t) { const c = qu[h++], cx = c % W, cy = (c / W) | 0; for (let d = 0; d < 4; d++) { const nx = cx + DX[d], ny = cy + DY[d]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const ni = ny * W + nx; if (coastDist[ni] === 255) { coastDist[ni] = Math.min(254, coastDist[c] + 1); qu[t++] = ni; } } } }
  shoreTiles = [];
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    const i = ty * W + tx; if (landComp[i] < 0) continue;
    for (let d = 0; d < 4; d++) { const nx = tx + DX[d], ny = ty + DY[d]; if (nx >= 0 && ny >= 0 && nx < W && ny < H && tile[ny * W + nx] < 2) { shoreTiles.push([tx, ty, DX[d], DY[d], landComp[i]]); break; } }
  }
  // navigable rivers: broad river tiles joined to open water
  navR = new Uint8Array(W * H); { let h = 0, t = 0; for (let i = 0; i < W * H; i++) if (river[i] && rAt((i % W) * T + 4, ((i / W) | 0) * T + 4) > .55) navR[i] = 2;
    for (let i = 0; i < W * H; i++) if (navR[i] === 2) { const x = i % W, y = (i / W) | 0; for (let d = 0; d < 8; d++) { const nx = x + DX[d], ny = y + DY[d]; if (nx >= 0 && ny >= 0 && nx < W && ny < H && tile[ny * W + nx] < 2) { navR[i] = 1; qu[t++] = i; break; } } }
    while (h < t) { const c = qu[h++], cx = c % W, cy = (c / W) | 0; for (let d = 0; d < 8; d++) { const nx = cx + DX[d], ny = cy + DY[d]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const ni = ny * W + nx; if (navR[ni] === 2) { navR[ni] = 1; qu[t++] = ni; } } }
    for (let i = 0; i < W * H; i++) if (navR[i] === 2) navR[i] = 0; }
  riverShore = [];
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    const i = ty * W + tx; if (landComp[i] < 0 || navR[i] || river[i]) continue;
    for (let d = 0; d < 4; d++) { const nx = tx + DX[d], ny = ty + DY[d]; if (nx >= 0 && ny >= 0 && nx < W && ny < H && navR[ny * W + nx]) { riverShore.push([tx, ty, DX[d], DY[d], landComp[i]]); break; } }
  }
  // connected bodies of sailable water, so an impossible voyage is known at once instead of searched for
  wComp = new Int32Array(W * H).fill(-1); { let nc = 0; for (let s = 0; s < W * H; s++) { if (wComp[s] >= 0 || !(tile[s] < 2 || navR[s])) continue; let h = 0, t = 0; qu[t++] = s; wComp[s] = nc;
    while (h < t) { const c = qu[h++], cx = c % W, cy = (c / W) | 0; for (let d = 0; d < 4; d++) { const nx = cx + DX[d], ny = cy + DY[d]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const ni = ny * W + nx; if (wComp[ni] < 0 && (tile[ni] < 2 || navR[ni])) { wComp[ni] = nc; qu[t++] = ni; } } } nc++; } }
  buildRealms();
  owner = null; terrJob = null; resetChunks();
}
// which 1492 realm each land tile lies in (an index into CIV_ORDER, or -1); where outlines overlap, the crown listed first keeps the land
let claimMask = null;
const CLAIM_LIST = Object.values(CLAIMS);
// is the tile closed to a new town of this crown? a fallen realm's lands are open to its historical heirs alone
function claimBars(civ, i) {
  const c = claimMask && claimMask[i]; if (!c) return false;
  const C = CLAIM_LIST[c - 1], y = yearNow();
  return !(y >= C.from && y < (C.to || 1e4) && C.heirs.includes(civ));
}
function claimsNews() {
  const y = yearNow(), seen = S.flags.claims || (S.flags.claims = {});
  for (const k in CLAIMS) {
    const C = CLAIMS[k];
    if (y >= C.from && !seen[k]) { seen[k] = 1; log(C.news, true); }
    if (C.to && y >= C.to && seen[k] === 1) { seen[k] = 2; if (C.end) log(C.end, true); }
  }
}
function buildRealms() {
  const W = S.W, H = S.H; realm = new Int8Array(W * H).fill(-1);
  claimMask = new Uint8Array(W * H); Object.values(CLAIMS).forEach((c, ci) => paintPolys(c.polys, W, H, i => { if (!claimMask[i]) claimMask[i] = ci + 1; }));
  CIV_ORDER.forEach((civ, ci) => {
    for (const poly of REALMS[civ] || []) {
      const P = poly.map(([lo, la]) => [lonFrac(lo) * W, latFrac(la) * H]);
      let y0 = 1e9, y1 = -1e9; for (const [, y] of P) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      for (let ty = Math.max(0, Math.floor(y0)); ty <= Math.min(H - 1, Math.ceil(y1)); ty++) {
        const py = ty + .5, xs = [];
        for (let k = 0, j = P.length - 1; k < P.length; j = k++) { const [ax, ay] = P[k], [bx, by] = P[j]; if ((ay > py) !== (by > py)) xs.push(ax + (py - ay) / (by - ay) * (bx - ax)); }
        xs.sort((a, b) => a - b);
        for (let q = 0; q + 1 < xs.length; q += 2) for (let tx = Math.max(0, Math.ceil(xs[q] - .5)); tx <= Math.min(W - 1, Math.floor(xs[q + 1] - .5)); tx++) { const i = ty * W + tx; if (tile[i] >= 2 && realm[i] < 0) realm[i] = ci; }
      }
    }
  });
}

// mark each land tile inside the outlines (given as [lon, lat] points)
function paintPolys(polys, W, H, mark) {
  for (const poly of polys) {
    const P = poly.map(([lo, la]) => [lonFrac(lo) * W, latFrac(la) * H]);
    let y0 = 1e9, y1 = -1e9; for (const [, y] of P) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    for (let ty = Math.max(0, Math.floor(y0)); ty <= Math.min(H - 1, Math.ceil(y1)); ty++) {
      const py = ty + .5, xs = [];
      for (let k = 0, j = P.length - 1; k < P.length; j = k++) { const [ax, ay] = P[k], [bx, by] = P[j]; if ((ay > py) !== (by > py)) xs.push(ax + (py - ay) / (by - ay) * (bx - ax)); }
      xs.sort((a, b) => a - b);
      for (let q = 0; q + 1 < xs.length; q += 2) for (let tx = Math.max(0, Math.ceil(xs[q] - .5)); tx <= Math.min(W - 1, Math.floor(xs[q + 1] - .5)); tx++) { const i = ty * W + tx; if (tile[i] >= 2) mark(i); }
    }
  }
}
// ---------- territory ----------
let terrDD = null, terrQ = null, terrG = null, terrSeen = null, terrStamp = 0, terrGrown = null, terrQ2 = null;
// No-man's-land between the towns of one crown is that crown's: a morphological closing of each crown's
// land (grow it by GAP_R tiles into unclaimed land, then pull back GAP_R from whatever is not that crown's),
// and after it, any pocket of unclaimed land that only one crown's territory (and the sea) surrounds.
const GAP_R = 30, POCKET_MAX = 8000;
function* fillTerritoryGaps(W, H, N) {
  if (!terrG || terrG.length !== N) { terrG = new Int16Array(N).fill(-1); terrSeen = new Uint32Array(N); terrStamp = 0; terrGrown = new Int32Array(N); terrQ2 = new Int32Array(N); }
  const G = terrG, dd = terrDD, q = terrQ, grown = terrGrown, q2 = terrQ2, tl = tile, own = owner, seen = terrSeen;
  const ck = S.kingdoms.map(K => CIV_ORDER.indexOf(K.civ) + 1000 * (K.abandoned ? 1 : 0) + 2000 * (colonialTown(K) && regionOf(K) !== 'americas' ? 1 : 0)), NB =   /* (Africa's forts hold their shore; the American colonies close the gaps between them) */ [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1];
  // growth and pull-back go eight ways (squares, not diamonds), so diagonal gaps close as readily as straight ones
  // grow: each unclaimed tile within GAP_R of a crown's land, by the nearest town (frontier tiles only seed it)
  let h = 0, t = 0, ng = 0;
  const land = landTiles();
  for (let j = 0; j < land.length; j++) { if ((terrYC += 1) > 131072) { terrYC = 0; yield; }  const i = land[j]; if (i < W || i >= N - W) continue; const o = own[i]; if (o < 0 || ck[o] >= 1000) continue; if (own[i - 1] < 0 || own[i + 1] < 0 || own[i - W] < 0 || own[i + W] < 0) { dd[i] = 0; q[t++] = i; } }
  while (h < t) { if ((terrYC += 2) > 131072) { terrYC = 0; yield; } 
    const c = q[h++], k = own[c] >= 0 ? own[c] : G[c], d = dd[c]; if (d >= GAP_R) continue; const x = c % W;
    for (let n = 0; n < 8; n++) { if (x === 0 && (n === 0 || n === 4 || n === 6)) continue; if (x === W - 1 && (n === 1 || n === 5 || n === 7)) continue; const ni = c + NB[n]; if (ni < W || ni >= N - W || own[ni] >= 0 || G[ni] >= 0 || tl[ni] < 2 || !terrOK(k, ni)) continue; G[ni] = k; dd[ni] = d + 1; q[t++] = ni; grown[ng++] = ni; }
  }
  // pull back: grown tiles within GAP_R of land that is neither this crown's nor grown by it
  const st = ++terrStamp; h = 0; t = 0;
  for (let g = 0; g < ng; g++) { if ((terrYC += 2) > 131072) { terrYC = 0; yield; } 
    const i = grown[g], c = ck[G[i]], x = i % W;
    for (let n = 0; n < 4; n++) { if ((n === 0 && x === 0) || (n === 1 && x === W - 1)) continue; const j = i + NB[n]; if (tl[j] < 2) continue; const o = own[j] >= 0 ? own[j] : G[j]; if (o < 0 || ck[o] !== c) { seen[i] = st; dd[i] = 1; q[t++] = i; break; } }
  }
  while (h < t) { if ((terrYC += 2) > 131072) { terrYC = 0; yield; } 
    const c = q[h++], d = dd[c]; if (d >= GAP_R) continue; const x = c % W;
    for (let n = 0; n < 8; n++) { if (x === 0 && (n === 0 || n === 4 || n === 6)) continue; if (x === W - 1 && (n === 1 || n === 5 || n === 7)) continue; const ni = c + NB[n]; if (ni < 0 || ni >= N || G[ni] < 0 || seen[ni] === st) continue; seen[ni] = st; dd[ni] = d + 1; q[t++] = ni; }
  }
  // enclosed pockets: unclaimed land touching only one crown, small enough to be a hole and not the wilderness
  const ps = ++terrStamp, pf = ++terrStamp;
  for (let g = 0; g < ng; g++) { if ((terrYC += 2) > 131072) { terrYC = 0; yield; } 
    const s0 = grown[g]; if (seen[s0] !== st) continue;   // the pulled-back rim is where holes begin
    const k = G[s0], civ = ck[k]; let ok = true; h = 0; t = 0; seen[s0] = ps; q2[t++] = s0;
    while (h < t && ok) { if ((terrYC += 2) > 131072) { terrYC = 0; yield; } 
      const c = q2[h++], x = c % W; if (x === 0 || x === W - 1 || c < 2 * W || c >= N - 2 * W) { ok = false; break; }
      for (let n = 0; n < 4; n++) { const ni = c + NB[n]; if (tl[ni] < 2) continue; const o = own[ni]; if (o >= 0) { if (ck[o] !== civ) { ok = false; break; } continue; }
        const sv = seen[ni]; if (sv === ps) continue; if (sv === pf) { ok = false; break; } if (G[ni] >= 0 && sv !== st) { if (ck[G[ni]] !== civ) { ok = false; break; } continue; } if (!terrOK(k, ni)) { ok = false; break; } seen[ni] = ps; q2[t++] = ni; }
      if (t > POCKET_MAX) ok = false;
    }
    if (ok) for (let j = 0; j < t; j++) own[q2[j]] = k; else for (let j = 0; j < t; j++) seen[q2[j]] = pf;
  }
  for (let g = 0; g < ng; g++) { if ((terrYC += 2) > 131072) { terrYC = 0; yield; }  const i = grown[g]; if (seen[i] !== st && seen[i] !== pf) own[i] = G[i]; G[i] = -1; }
}
// the frontier is tidied as a surveyor would draw it: spurs and notches a tile or two wide are evened out, and
// slivers and pockets of one crown's land stranded inside another's go to the land around them. Towns, buildings and
// fields always stay with their own crown.
let bPin = null, bComp = null;
function* smoothBorders(W, H, N) {
  if (!bPin || bPin.length !== N) { bPin = new Uint8Array(N); bComp = new Int32Array(N); }
  bPin.fill(0);
  for (const K of S.kingdoms) { if (K.abandoned) continue; const k = keepRect(K); for (let y = -1; y < 5; y++) for (let x = -1; x < 4; x++) if (inB(k.tx + x, k.ty + y)) bPin[idx(k.tx + x, k.ty + y)] = 1; }
  for (const b of S.buildings) for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (inB(b.tx + x, b.ty + y)) bPin[idx(b.tx + x, b.ty + y)] = 1;
  for (const f of S.farms) for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) if (inB(f.tx + x, f.ty + y)) bPin[idx(f.tx + x, f.ty + y)] = 1;
  const civs = [...new Set(S.kingdoms.map(K => K.civ))], ck = S.kingdoms.map(K => civs.indexOf(K.civ)), NC = civs.length, land = landTiles();
  const cv = i => owner[i] < 0 ? NC : ck[owner[i]];   // NC stands for no one's land
  const cnt = new Int16Array(NC + 1), rep = new Int32Array(NC + 1);
  // 1. a few passes of a majority vote over each frontier tile's 5x5 neighbourhood
  // the frontier is found once over all the land; after a pass only the tiles a flip touched can join or leave it
  const isEdge = i => { const x = i % W; if (i < 2 * W || i >= N - 2 * W || x < 2 || x >= W - 2 || bPin[i] || tile[i] < 2) return false; const o = owner[i]; return owner[i - 1] !== o || owner[i + 1] !== o || owner[i - W] !== o || owner[i + W] !== o; };
  let edge = []; for (let j = 0; j < land.length; j++) if (isEdge(land[j])) edge.push(land[j]);
  for (let pass = 0; pass < 3; pass++) {
    const next = [];
    for (const i of edge) { if ((terrYC += 16) > 131072) { terrYC = 0; yield; } 
      cnt.fill(0); let land = 0;
      for (let oy = -2; oy <= 2; oy++) for (let ox = -2; ox <= 2; ox++) { const j = i + oy * W + ox; if (tile[j] < 2) continue; land++; const c = cv(j); cnt[c]++; rep[c] = owner[j]; }
      const me = cv(i); let best = me; for (let c = 0; c <= NC; c++) if (cnt[c] > cnt[best]) best = c;
      // flip only on a clear majority, and never hand settled land (inside a realm) to no one
      if (best !== me && cnt[best] >= land * .56 && !(best === NC && realm && realm[i] >= 0) && (best === NC || terrOK(rep[best], i))) next.push(i, rep[best]);
    }
    if (!next.length) break;
    for (let k = 0; k < next.length; k += 2) owner[next[k]] = next[k + 1];
    if (pass === 2) break;
    const cand = new Set(edge); for (let k = 0; k < next.length; k += 2) { const i = next[k]; cand.add(i - 1); cand.add(i + 1); cand.add(i - W); cand.add(i + W); }
    edge = []; for (const i of cand) if (isEdge(i)) edge.push(i);
  }
  // 2. pockets: a patch of one crown's land of fewer than 60 tiles, with no town, building or field in it, goes to
  //    whoever holds most of the land around it
  bComp.fill(-1); const q = terrQ;
  for (let j = 0; j < land.length; j++) { if ((terrYC += 1) > 131072) { terrYC = 0; yield; } 
    const s = land[j]; if (bComp[s] >= 0 || owner[s] < 0) continue;
    const c0 = cv(s); let h = 0, t = 0, pinned = false; q[t++] = s; bComp[s] = s;
    cnt.fill(0);
    while (h < t && t < 60) { if ((terrYC += 2) > 131072) { terrYC = 0; yield; } 
      const c = q[h++], x = c % W, y = (c / W) | 0; if (bPin[c]) pinned = true;
      for (let d = 0; d < 4; d++) { const nx = x + DX[d], ny = y + DY[d]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const n = ny * W + nx; if (tile[n] < 2) continue;
        if (owner[n] >= 0 && cv(n) === c0) { if (bComp[n] < 0) { bComp[n] = s; q[t++] = n; } } else { const cc = cv(n); cnt[cc]++; rep[cc] = owner[n]; } }
    }
    if (t >= 60 || pinned) { // big enough to stand: mark the rest of it so it is not walked again
      while (h < t) { if ((terrYC += 2) > 131072) { terrYC = 0; yield; }  const c = q[h++], x = c % W, y = (c / W) | 0; for (let d = 0; d < 4; d++) { const nx = x + DX[d], ny = y + DY[d]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const n = ny * W + nx; if (bComp[n] < 0 && owner[n] >= 0 && tile[n] >= 2 && cv(n) === c0) { bComp[n] = s; q[t++] = n; } } }
      continue;
    }
    let best = -1; for (let c = 0; c <= NC; c++) if (c !== c0 && cnt[c] > 0 && (best < 0 || cnt[c] > cnt[best])) best = c;
    if (best < 0 || (best === NC && realm && realm[s] >= 0)) continue;
    if (best !== NC) { let held = false; for (let k = 0; k < t && !held; k++) if (!terrOK(rep[best], q[k])) held = true; if (held) continue; }   // held land is not tidied away to a neighbour
    for (let k = 0; k < t; k++) owner[q[k]] = best === NC ? -1 : rep[best];
  }
}
// Land once held is not lost to a neighbour's growing town, a new estate or a road: a crown's claims spread only into
// land that was no one's, or its own, at the last survey (terrPrev). It changes hands only when the town that held it
// does (taken in war, or abandoned). terrOK(k, i): may town k's claim spread onto tile i?
let terrPrev = null;
// to a colonizing crown, the country of the native peoples of the Americas and of the maroons is open land: no claim
// of theirs bars a colony, an estate or a road, and a colony may be planted at the gates of a native town (which the
// settlers burn: sim.js)
const unsettledLand = O => !!O && (O.civ === 'maroon' || (!CV(O).european && regionOf(O) === 'americas'));
const unsettledFor = (civ, O) => !!(CIV[civ] && CIV[civ].european) && unsettledLand(O);
// a crown lives as long as it holds a town; with its last town gone, the crown and all its land are no more.
// (Answered from a set made once a tick; crownsChanged() drops it when a town falls, is merged or changes hands.)
let aliveSet = null, aliveT = -1, aliveN = -1;
const crownsChanged = () => { aliveT = -1; };
function crownAlive(civ) {
  if (aliveT !== S.t || aliveN !== S.kingdoms.length || !aliveSet) { aliveSet = new Set(); for (const K of S.kingdoms) if (!K.abandoned) aliveSet.add(K.civ); aliveT = S.t; aliveN = S.kingdoms.length; }
  return aliveSet.has(civ);
}
// the facts terrOK weighs about each town, made once a survey, so the millions of checks are table lookups
let tCiv = null, tDead = null, tOpen = null, tEuro = null;
function terrTables() {
  const n = S.kingdoms.length, ids = new Map(); tCiv = new Int32Array(n); tDead = new Uint8Array(n); tOpen = new Uint8Array(n); tEuro = new Uint8Array(n);
  for (let k = 0; k < n; k++) { const K = S.kingdoms[k]; if (!ids.has(K.civ)) ids.set(K.civ, ids.size); tCiv[k] = ids.get(K.civ); tDead[k] = K.abandoned && !crownAlive(K.civ) ? 1 : 0; tOpen[k] = unsettledLand(K) ? 1 : 0; tEuro[k] = CV(K).european ? 1 : 0; }
}
// every land tile, in order: the passes over the whole map walk these and skip the sea (no sea tile is ever held)
let landList = null, landSrc = null;
function landTiles() {
  if (landSrc !== tile) { let n = 0; for (let i = 0; i < tile.length; i++) if (tile[i] >= 2) n++; landList = new Int32Array(n); n = 0; for (let i = 0; i < tile.length; i++) if (tile[i] >= 2) landList[n++] = i; landSrc = tile; }
  return landList;
}
// does land of another crown lie within r tiles of (tx, ty)? Europeans settling among a native people (as they did)
// may pass `natives` to count only other crowns that are not native
function foreignNear(civ, tx, ty, r, natives) {
  if (!owner) return false;
  for (let y = -r; y <= r; y += 2) for (let x = -r; x <= r; x += 2) {
    if (x * x + y * y > r * r || !inB(tx + x, ty + y)) continue; const o = owner[idx(tx + x, ty + y)]; if (o < 0) continue;
    const O = S.kingdoms[o]; if (!O || O.civ === civ) continue; if (O.abandoned && !crownAlive(O.civ)) continue; if (natives && unsettledLand(O)) continue;
    return true;
  }
  return false;
}
function terrOK(k, i) {
  if (!terrPrev) return true; const p = terrPrev[i]; if (p < 0 || p === k || p >= tCiv.length || tCiv[p] === tCiv[k]) return true;
  if (tDead[p]) return true;                 // a crown gone from the world leaves no claim
  return tOpen[p] === 1 && tEuro[k] === 1;   // native and maroon country is open to the colonizers
}
// a colony overseas holds the ring of the town itself, the country along the roads its crown has built, the ground round
// its estates, and in the Americas the wide wilderness of its charter (colonyClaim above)
// (a town of a European-style crown outside Europe and outside its crown's own historic realm: Cairo and Fez are no colonies)
// a colony in the Americas claims the wilderness round it by charter, far beyond what it has settled, and the claim
// grows as the colony takes root: the Spanish viceroyalties, New France along its rivers, the sea-to-sea grants of
// the English charters. Africa's forts held only the shore they stood on
function colonyClaim(K) {
  if (regionOf(K) !== 'americas') return 0;
  const yrs = Math.max(0, dayNum() - (K.founded || 0)) / YEAR;
  return Math.round(clamp(22 + yrs * 2 + Math.sqrt(Math.max(K.pop, 0)) * 2, 22, 75));
}
// a native town taken in war is no colony: its conqueror takes the realm it ruled, country and all, as Portugal took
// Ceuta's hinterland and Spain the Valley of Mexico (rc is the realm the town stood in, origCiv the crown that built it)
const conqueredSeat = K => K.origCiv !== undefined && K.rc !== undefined && CIV_ORDER.indexOf(K.origCiv) === K.rc;
const colonialTown = K => !!K && CV(K).european && regionOf(K) !== 'europe' && !conqueredSeat(K) && !(realm && realm[idx(K.fire.tx, K.fire.ty)] === CIV_ORDER.indexOf(K.civ));
// The territory survey is long work over the whole map (some 70 ms), so it is done a few milliseconds a frame: the new
// map is drawn in a second buffer while the game goes on reading the old one, and put in its place when it is done.
// Two maps are kept and used in turn, so no 8 MB buffer is made each time.
let terrJob = null, terrYC = 0;
function territoryBegin(sliced) {
  const N = S.W * S.H, P = owner && owner.length === N ? owner : null, keepPrev = !!P && S.t > 0;
  const work = (keepPrev && terrPrev && terrPrev.length === N && terrPrev !== P ? terrPrev : new Int16Array(N)).fill(-1);
  if (keepPrev) terrPrev = P;
  terrJob = { gen: territoryGen(), work, pub: P }; terrYC = 0;
  territoryStep(!sliced || !P);   // the first survey of a world is done at once: nothing can go on without one
}
function territoryStep(all) {
  const J = terrJob; if (!J) return; owner = J.work; let done = false, ok = true; const t0 = performance.now();
  try { do { done = J.gen.next().done; } while (!done && (all || performance.now() - t0 < 5)); }
  catch (e) { console.error('territory', e); ok = false; }
  if (done && ok) terrJob = null;             // the new map is now the map in use
  else { if (!ok) terrJob = null; owner = J.pub; }   // until then the game sees the old one
}
// at once, from start to finish (a new world, a loaded one); a survey under way is dropped and begun again
function computeTerritory() { if (terrJob) { owner = terrJob.pub; terrJob = null; } territoryBegin(false); }
function* territoryGen() {
  const W = S.W, H = S.H, N = W * H;   // (owner is the new map, being drawn; terrPrev the one in use: territoryBegin)
  terrTables(); const land = landTiles();
  if (!terrDD || terrDD.length !== N) { terrDD = new Uint8Array(N); terrQ = new Int32Array(N); }
  const dd = terrDD, q = terrQ; let h = 0, t = 0;
  const seed = (i, k, d0 = 0) => { if (owner[i] < 0) { owner[i] = k; dd[i] = d0; q[t++] = i; } };
  const rad = S.kingdoms.map(K => colonialTown(K) ? Math.round(townR(K)) + 3 + colonyClaim(K) : 5 + Math.round(Math.sqrt(Math.max(K.pop, 10)) * 1.1));
  for (const K of S.kingdoms) { if (K.abandoned) continue; const k = keepRect(K); for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) if (inB(k.tx + x, k.ty + y)) seed(idx(k.tx + x, k.ty + y), K.id); }
  // a building or field claims the ground about it (6 tiles), and no further from its town than the town's own reach:
  // an estate or a watch-post far out does not carry the town's whole claim with it
  const reachFrom = (k, x, y) => { const K = S.kingdoms[k]; return Math.min(rad[k] - 6, Math.max(0, Math.round(Math.hypot(x - K.fire.tx, y - K.fire.ty)))); };
  for (const b of S.buildings) if (S.kingdoms[b.k] && !S.kingdoms[b.k].abandoned) { const d0 = reachFrom(b.k, b.tx, b.ty); for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) seed(idx(b.tx + x, b.ty + y), b.k, d0); }
  for (const f of S.farms) if (S.kingdoms[f.k] && !S.kingdoms[f.k].abandoned) seed(idx(f.tx + 1, f.ty), f.k, reachFrom(f.k, f.tx, f.ty));
  // the town's own ring, though the land was another's: a colony planted among a native people holds the ground it
  // stands on. Between two crowns of the old order the ring gives way to land already held
  for (const K of S.kingdoms) {
    if (K.abandoned) continue; const cr = Math.round(townR(K)), col = colonialTown(K);
    for (let y = -cr; y <= cr; y++) for (let x = -cr; x <= cr; x++) {
      const tx = K.fire.tx + x, ty = K.fire.ty + y, d = Math.hypot(x, y); if (d > cr || !inB(tx, ty)) continue; const i = idx(tx, ty); if (tile[i] < 2 || landComp[i] !== K.comp || owner[i] >= 0) continue;
      if (!terrOK(K.id, i)) { const P = terrPrev && S.kingdoms[terrPrev[i]]; if (!(col && P && !CV(P).european)) continue; }
      seed(i, K.id, Math.round(d));
    }
  }
  // a town burned and left in ruins is still its crown's land, held through the crown's nearest living town, until the
  // crown itself is gone or the ruin is resettled. Its ground reaches as far as the town's did
  for (const R of S.kingdoms) {
    if (!R.abandoned || R.merged !== undefined || !crownAlive(R.civ)) continue;
    const heir = S.kingdoms.filter(K => K.civ === R.civ && !K.abandoned).sort((a, b) => (a.comp === R.comp ? 0 : 1e6) + Math.hypot(a.fire.tx - R.fire.tx, a.fire.ty - R.fire.ty) - (b.comp === R.comp ? 0 : 1e6) - Math.hypot(b.fire.tx - R.fire.tx, b.fire.ty - R.fire.ty))[0];
    if (!heir) continue; R._heir = heir.id;
    const rr = 5 + Math.round(Math.sqrt(Math.max(R.lastPop || R.startPop || 20, 10)) * 1.1), d0 = Math.max(0, rad[heir.id] - rr), k = keepRect(R);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) if (inB(k.tx + x, k.ty + y)) seed(idx(k.tx + x, k.ty + y), heir.id, d0);
    for (const b of S.buildings) if (b.k === R.id) for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) seed(idx(b.tx + x, b.ty + y), heir.id, Math.max(d0, rad[heir.id] - 6));
  }
  // a crown's roads carry its rule a few miles either side of them
  for (const K of S.kingdoms) if (!K.abandoned && K._rclaim) for (const i of K._rclaim) if (owner[i] < 0 && tile[i] >= 2) { owner[i] = K.id; dd[i] = Math.max(0, rad[K.id] - CROWN_CLAIM); q[t++] = i; }
  while (h < t) { if ((terrYC += 2) > 131072) { terrYC = 0; yield; } 
    const c = q[h++], k = owner[c], cx = c % W, cy = (c / W) | 0; if (dd[c] >= rad[k]) continue;
    for (let d = 0; d < 4; d++) { const nx = cx + DX[d], ny = cy + DY[d]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const ni = ny * W + nx; if (owner[ni] >= 0 || tile[ni] < 2 || !terrOK(k, ni)) continue; owner[ni] = k; dd[ni] = dd[c] + 1; q[t++] = ni; }
  }
  if (realm) {
    const ci = S.kingdoms.map(K => K.rc ?? CIV_ORDER.indexOf(K.civ)); h = 0; t = 0;
    const col = S.kingdoms.map(colonialTown);
    for (let j = 0; j < land.length; j++) { if ((terrYC += 1) > 131072) { terrYC = 0; yield; }  const i = land[j], k = owner[i]; if (k >= 0 && realm[i] >= 0 && realm[i] === ci[k] && !col[k]) q[t++] = i; }
    while (h < t) { if ((terrYC += 2) > 131072) { terrYC = 0; yield; }  const c = q[h++], k = owner[c], cx = c % W, cy = (c / W) | 0; for (let d = 0; d < 4; d++) { const nx = cx + DX[d], ny = cy + DY[d]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const ni = ny * W + nx; if (owner[ni] >= 0 || realm[ni] !== ci[k] || !terrOK(k, ni)) continue; owner[ni] = k; q[t++] = ni; } }
    // islands and exclaves of a realm with no town of their own answer to the crown's first town
    // (a colony inherits no native realm)
    const head = []; for (const K of S.kingdoms) { if (K.abandoned || colonialTown(K)) continue; const r = ci[K.id]; if (head[r] === undefined || (K.civ === CIV_ORDER[r] && S.kingdoms[head[r]].civ !== CIV_ORDER[r])) head[r] = K.id; }
    for (let j = 0; j < land.length; j++) { if ((terrYC += 1) > 131072) { terrYC = 0; yield; }  const i = land[j]; if (owner[i] < 0 && realm[i] >= 0) { const hk = head[realm[i]]; if (hk !== undefined && terrOK(hk, i)) owner[i] = hk; } }
  }
  yield* fillTerritoryGaps(W, H, N);
  yield* smoothBorders(W, H, N);
  // how long a frontier each pair of crowns shares: wars are fought mostly between neighbours
  civBorder = new Map(); const civ = S.kingdoms.map(K => K.civ), cn = [...new Set(civ)], ck = civ.map(c => cn.indexOf(c)), NC = cn.length, cnt = new Int32Array(NC * NC);
  for (let j = 0; j < land.length; j++) { if ((terrYC += 1) > 131072) { terrYC = 0; yield; } 
    const i = land[j]; if (i >= N - W || i % W === W - 1) continue; const o = owner[i]; if (o < 0) continue; const co = ck[o];
    let p = owner[i + 1]; if (p >= 0 && ck[p] !== co) cnt[co * NC + ck[p]]++;
    p = owner[i + W]; if (p >= 0 && ck[p] !== co) cnt[co * NC + ck[p]]++;
  }
  for (let a = 0; a < NC; a++) for (let b = a + 1; b < NC; b++) { const n = cnt[a * NC + b] + cnt[b * NC + a]; if (n) civBorder.set([cn[a], cn[b]].sort().join('|'), n); }
  borderVer++;
  if (typeof assignRoadOwners === 'function' && roadsBuilt) assignRoadOwners();   // the roads follow the borders
}

// ---------- sea routes ----------
let wPrev = null, wQ = null, wD = null, wSeen = null, wStamp = 0;
function waterSearch(sx, sy, stop) {
  const W = S.W, N = W * S.H;
  if (!wPrev || wPrev.length !== N) { wPrev = new Int32Array(N); wQ = new Int32Array(N); wD = new Int32Array(N); wSeen = new Uint32Array(N); wStamp = 0; }
  if (!isSail(sx, sy)) return -1;
  const st = ++wStamp; let h = 0, t = 0; const s = idx(sx, sy); wSeen[s] = st; wPrev[s] = -1; wD[s] = 0; wQ[t++] = s;
  while (h < t) {
    const c = wQ[h++], cx = c % W, cy = (c / W) | 0;
    if (stop(cx, cy, wD[c])) return c;
    for (let d = 0; d < 8; d++) {
      const nx = cx + DX[d], ny = cy + DY[d]; if (!isSail(nx, ny)) continue; const ni = ny * W + nx; if (wSeen[ni] === st) continue;
      if (d >= 4 && (!isSail(nx, cy) || !isSail(cx, ny))) continue;
      wSeen[ni] = st; wPrev[ni] = c; wD[ni] = wD[c] + 1; wQ[t++] = ni;
    }
  }
  return -1;
}
// pixel waypoints from `end` back to the search's start
function waterTrace(end) { const out = []; let k = end; while (k >= 0) { out.push([(k % S.W) * T + 4, ((k / S.W) | 0) * T + 4]); k = wPrev[k]; } return out; }
// a straight run between two points is clear if the water is open along it, judged by the coast as it is drawn and
// wide enough for a hull: a ship is drawn broadside, so its bow and stern stand some way either side of its course
function seaLine(a, b) { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(d / 3); for (let k = 1; k < n; k++) { const x = Math.round(lerp(a[0], b[0], k / n)), y = Math.round(lerp(a[1], b[1], k / n)); const j = idx(x >> 3, y >> 3); if (!navR[j] && (tileH[j] > -.03 || hAt(x, y) > -.025 || hAt(x - 9, y + 3) >= 0 || hAt(x + 9, y + 3) >= 0)) return false; } return true; }
// water tiles that touch land: a ship's course stands a tile off the shore where the sea allows, so hulls don't
// ride up the beach
let wShore = null, wShoreOf = null;
function shoreWater() {
  if (wShoreOf === tile) return wShore;
  const W = S.W, H = S.H; wShore = new Uint8Array(W * H); wShoreOf = tile;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (tile[i] >= 2) continue; for (let d = 0; d < 8; d++) { const j = i + DY[d] * W + DX[d]; if (tile[j] >= 2 && !navR[j]) { wShore[i] = 2; break; } } }
  return wShore;
}
function simplifyRoute(pts) { if (pts.length < 3) return pts; const out = [pts[0]]; let i = 0; while (i < pts.length - 1) { let j = Math.min(pts.length - 1, i + 40); while (j > i + 1 && !seaLine(pts[i], pts[j])) j--; out.push(pts[j]); i = j; } return out; }
// a binary min-heap over typed arrays, for the A* searches by land and by sea
const heap = { n: 0, id: new Int32Array(4096), key: new Float64Array(4096) };
function heapPush(i, k) {
  const H = heap; if (H.n === H.id.length) { const a = new Int32Array(H.n * 2), b = new Float64Array(H.n * 2); a.set(H.id); b.set(H.key); H.id = a; H.key = b; }
  const id = H.id, key = H.key; let j = H.n++; while (j > 0) { const p = (j - 1) >> 1; if (key[p] <= k) break; id[j] = id[p]; key[j] = key[p]; j = p; } id[j] = i; key[j] = k;
}
function heapPop() {
  const H = heap, id = H.id, key = H.key, top = id[0], n = --H.n, li = id[n], lk = key[n]; let j = 0;
  while (true) { let c = 2 * j + 1; if (c >= n) break; if (c + 1 < n && key[c + 1] < key[c]) c++; if (key[c] >= lk) break; id[j] = id[c]; key[j] = key[c]; j = c; }
  id[j] = li; key[j] = lk; return top;
}
// A* across the water from (tx,ty) toward (fx,fy); leaves wPrev pointing back to (tx,ty), as waterSearch does.
// The pull toward the goal is doubled: an ocean is wide, and a route a little longer than the best is still a route
let wDone = null;
function waterAStar(tx, ty, fx, fy) {
  const W = S.W, N = W * S.H;
  if (!wPrev || wPrev.length !== N) { wPrev = new Int32Array(N); wQ = new Int32Array(N); wD = new Int32Array(N); wSeen = new Uint32Array(N); wStamp = 0; }
  if (!wDone || wDone.length !== N) wDone = new Uint32Array(N);
  const st = ++wStamp, s = idx(tx, ty), goal = idx(fx, fy), sail = (x, y) => isSail(x, y), sh = shoreWater();
  const hOf = (x, y) => Math.max(Math.abs(x - fx), Math.abs(y - fy));
  heap.n = 0; wSeen[s] = st; wPrev[s] = -1; wD[s] = 0; heapPush(s, hOf(tx, ty) * 16384);
  while (heap.n > 0) {
    const c = heapPop(); if (wDone[c] === st) continue; wDone[c] = st;
    if (c === goal) return c;
    const cx = c % W, cy = (c / W) | 0, g = wD[c] + 1;
    for (let d = 0; d < 8; d++) {
      const nx = cx + DX[d], ny = cy + DY[d]; if (!sail(nx, ny)) continue; const ni = ny * W + nx;
      const gn = g + sh[ni]; if (wDone[ni] === st || (wSeen[ni] === st && wD[ni] <= gn)) continue;
      if (d >= 4 && (!sail(nx, cy) || !sail(cx, ny))) continue;
      const h = hOf(nx, ny); wSeen[ni] = st; wPrev[ni] = c; wD[ni] = gn; heapPush(ni, (gn + h * 2) * 16384 + h * 2 + (d >= 4 ? 1 : 0));
    }
  }
  return -1;
}
// ---- voyages charted in the background ----
// A long voyage takes 50 to 150 ms to chart, too long for one frame. A route not yet charted is put on a list and
// worked out a few milliseconds a frame, with arrays of its own; meanwhile the ship waits in port and asks again.
// Only where "no way by sea" would change a decision (an invasion, a colony, a road) is the search made at once
let sjPrev = null, sjG = null, sjSeen = null, sjDone = null, sjStamp = 0, sjId = new Int32Array(4096), sjKey = new Float64Array(4096), sjN = 0;
const seaQueue = [], seaQueued = new Set(); let seaJob = null;
function sjPush(i, k) {
  if (sjN === sjId.length) { const a = new Int32Array(sjN * 2), b = new Float64Array(sjN * 2); a.set(sjId); b.set(sjKey); sjId = a; sjKey = b; }
  let j = sjN++; while (j > 0) { const p = (j - 1) >> 1; if (sjKey[p] <= k) break; sjId[j] = sjId[p]; sjKey[j] = sjKey[p]; j = p; } sjId[j] = i; sjKey[j] = k;
}
function sjPop() {
  const top = sjId[0], n = --sjN, li = sjId[n], lk = sjKey[n]; let j = 0;
  while (true) { let c = 2 * j + 1; if (c >= n) break; if (c + 1 < n && sjKey[c + 1] < sjKey[c]) c++; if (sjKey[c] >= lk) break; sjId[j] = sjId[c]; sjKey[j] = sjKey[c]; j = c; }
  sjId[j] = li; sjKey[j] = lk; return top;
}
// the same search as waterAStar, step for step, pausing every few thousand tiles
function* seaSearch(fx, fy, tx, ty) {
  const W = S.W, N = W * S.H;
  if (!sjPrev || sjPrev.length !== N) { sjPrev = new Int32Array(N); sjG = new Int32Array(N); sjSeen = new Uint16Array(N); sjDone = new Uint16Array(N); sjStamp = 0; }
  if (++sjStamp > 65000) { sjSeen.fill(0); sjDone.fill(0); sjStamp = 1; }
  const st = sjStamp, s = idx(tx, ty), goal = idx(fx, fy), sh = shoreWater(), hOf = (x, y) => Math.max(Math.abs(x - fx), Math.abs(y - fy));
  sjN = 0; sjSeen[s] = st; sjPrev[s] = -1; sjG[s] = 0; sjPush(s, hOf(tx, ty) * 16384); let n = 0;
  while (sjN > 0) {
    if ((++n & 4095) === 0) yield;
    const c = sjPop(); if (sjDone[c] === st) continue; sjDone[c] = st;
    if (c === goal) { const out = []; let k = c; while (k >= 0) { out.push([(k % W) * T + 4, ((k / W) | 0) * T + 4]); k = sjPrev[k]; } return out; }
    const cx = c % W, cy = (c / W) | 0, g = sjG[c] + 1;
    for (let d = 0; d < 8; d++) {
      const nx = cx + DX[d], ny = cy + DY[d]; if (!isSail(nx, ny)) continue; const ni = ny * W + nx;
      const gn = g + sh[ni]; if (sjDone[ni] === st || (sjSeen[ni] === st && sjG[ni] <= gn)) continue;
      if (d >= 4 && (!isSail(nx, cy) || !isSail(cx, ny))) continue;
      const h = hOf(nx, ny); sjSeen[ni] = st; sjPrev[ni] = c; sjG[ni] = gn; sjPush(ni, (gn + h * 2) * 16384 + h * 2 + (d >= 4 ? 1 : 0));
    }
  }
  return null;
}
function seaQueueTick() {
  if (!seaJob && !seaQueue.length) return; const t0 = performance.now();
  while (performance.now() - t0 < 4) {
    if (!seaJob) { const q = seaQueue.shift(); if (!q) return; if (routeCache.has(q.key)) { seaQueued.delete(q.key); continue; } seaJob = Object.assign(q, { gen: seaSearch(q.fx, q.fy, q.tx, q.ty) }); }
    const r = seaJob.gen.next(); if (!r.done) continue;
    const J = seaJob; seaJob = null; seaQueued.delete(J.key); routeStore(J.key, J.fx, J.fy, J.tx, J.ty, r.value ? simplifyRoute(r.value) : null);
  }
}
function routeStore(key, fx, fy, tx, ty, r) {
  if (routeCache.size > 30000) routeCache.delete(routeCache.keys().next().value);
  routeCache.set(key, r);
  if (r && r.length) routeCache.set('c' + (fx >> 2) + ',' + (fy >> 2) + '>' + tx + ',' + ty, r);
}
// a route from (fx,fy) to (tx,ty), both water tiles. Ships keep sailing the same few lanes, so routes are kept
const routeCache = new Map(); let routeCacheOf = null;
function seaCharting(fx, fy, tx, ty) { return seaQueued.has(((fy * 4096 + fx) * 4096 + ty) * 4096 + tx); }
function seaRoute(fx, fy, tx, ty, now) {
  if (!isSail(fx, fy) || !isSail(tx, ty) || wComp[idx(fx, fy)] !== wComp[idx(tx, ty)]) return null;
  if (routeCacheOf !== tile) { routeCache.clear(); routeCacheOf = tile; seaQueue.length = 0; seaQueued.clear(); seaJob = null; }
  const key = ((fy * 4096 + fx) * 4096 + ty) * 4096 + tx; let r = routeCache.get(key);
  // a ship setting out from a few tiles off where another set out for the same place follows that one's route, if
  // it can sail straight to where that route begins: the ocean is searched once per passage, not once per ship
  if (r === undefined) {
    const ck = 'c' + (fx >> 2) + ',' + (fy >> 2) + '>' + tx + ',' + ty, c = routeCache.get(ck);
    if (c && c.length) { let ok = true; const [sx, sy] = c[0], n = Math.ceil(Math.hypot(sx / T - fx, sy / T - fy) * 2) + 1; for (let k = 0; k <= n && ok; k++) { const x = Math.floor(fx + .5 + (sx / T - fx - .5) * k / n), y = Math.floor(fy + .5 + (sy / T - fy - .5) * k / n); if (!isSail(x, y)) ok = false; } if (ok) return c.map(p => p.slice()); }
  }
  if (r === undefined && !now) {   // charted in the background (a list of at most 60 voyages, the oldest dropped)
    if (!seaQueued.has(key)) { seaQueued.add(key); seaQueue.push({ key, fx, fy, tx, ty }); if (seaQueue.length > 60) seaQueued.delete(seaQueue.shift().key); }
    return null;
  }
  if (r === undefined) { const end = waterAStar(tx, ty, fx, fy); r = end < 0 ? null : simplifyRoute(waterTrace(end)); routeStore(key, fx, fy, tx, ty, r); }
  return r && r.map(p => p.slice());
}
// a route from open sea, some distance away, to the water tile (wx,wy)
function routeFromOpenSea(wx, wy, depth = 70) {
  let best = -1, bd = -1;
  const end = waterSearch(wx, wy, (x, y, d) => { if (tile[idx(x, y)] === 0 && d > bd) { bd = d; best = idx(x, y); } return d >= depth && tile[idx(x, y)] === 0; });
  const e = end >= 0 ? end : best; if (e < 0 || bd < 12) return null;
  return simplifyRoute(waterTrace(e));
}
