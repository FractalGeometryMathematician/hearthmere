'use strict';
/* Drawing: terrain, buildings in five national styles, people, ships, light. */
let drawErr = false;

// ---------- terrain, painted in chunks as they come into view ----------
const CS = 128, CHUNK_MAX = 300, chunks = new Map();
let chunkPal = null, chunkPalAt = -9, chunkFrame = 0, borderFill = [], borderEdge = [];
function terrPalette() { return { grass: palColor('grass'), hill: palColor('hill') }; }
// a change to the map (a new road, a repaired bridge) marks the painted chunks out of date rather than throwing them
// away: the old picture stays on screen until each chunk is quietly repainted, a couple a frame, so the view never
// empties and fills in again from the top. A new world starts afresh (resetChunks).
function clearChunks() { for (const c of chunks.values()) c.dirty = true; }
function resetChunks() { chunks.clear(); }
function staleChunk(key) { const c = chunks.get(key); if (c) c.dirty = true; }
// the whole map at a pixel a tile, in the terrain's own colours: drawn smoothed beneath any chunk not painted yet, so
// a jump or a zoom shows the lie of the land at once rather than bare sea
let ovCv = null, ovOf = null;
function terrOverview() {
  if (ovOf === tile && ovCv) return ovCv;
  const W = S.W, H = S.H; if (!ovCv) ovCv = document.createElement('canvas'); ovCv.width = W; ovCv.height = H; ovOf = tile;
  const g = ovCv.getContext('2d'), im = g.createImageData(W, H), d = im.data, P = terrPalette(), gr = P.grass, hl = P.hill;
  for (let i = 0, o = 0; i < W * H; i++, o += 4) {
    const h = tileH[i]; let r, gg, b;
    if (h < 0) { const k = smooth(clamp(-h / .32, 0, 1)); r = SEA0[0] + (SEA1[0] - SEA0[0]) * k; gg = SEA0[1] + (SEA1[1] - SEA0[1]) * k; b = SEA0[2] + (SEA1[2] - SEA0[2]) * k; }
    else if (h < .05) { r = 240; gg = 230; b = 200; }
    else if (desert[i] && h < .5) { r = 234; gg = 212; b = 164; }
    else { const t = clamp((h - .3) / .35, 0, 1); r = 218 - 10 * t; gg = 210 - 24 * t; b = 166 - 18 * t; if (h > .72) { r -= 26; gg -= 30; b -= 28; } }
    if (h >= 0 && river[i]) { const x = i % W, y = (i / W) | 0; if (rAt(x * T + 4, y * T + 4) > .5) { r = 130; gg = 148; b = 150; } }
    d[o] = r; d[o + 1] = gg; d[o + 2] = b; d[o + 3] = 255;
  }
  g.putImageData(im, 0, 0); return ovCv;
}
function makeChunk(cx, cy) {
  const x0 = cx * CS, y0 = cy * CS, w = Math.min(CS, CW - x0), h = Math.min(CS, CH - y0), W1 = w + 1;
  const hh = new Float32Array(W1 * (h + 1)), vv = new Uint8Array(w * h), rr = new Uint8Array(w * h);
  for (let y = -1; y < h; y++) for (let x = -1; x < w; x++) hh[(y + 1) * W1 + x + 1] = hAt(Math.max(0, x0 + x), Math.max(0, y0 + y));
  const coast = [], cH = [], cP = [], spark = [], stars = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const j = y * w + x, px = x0 + x, py = y0 + y, ht = hh[(y + 1) * W1 + x + 1], v = vAt(px, py);
    vv[j] = v * 255;
    if (ht >= 0) { const r = rAt(px, py); if (r > .25) rr[j] = Math.min(255, r * 255); }
    else if (ht > -.075) { coast.push(j); cH.push(ht); cP.push(v * 12); }
    else if (ht < -.08) { const k = hash2(px * 3 + 7, py * 5 + 1); if (k < .006) { spark.push(j); if (k < .0018) stars.push(j); } }
  }
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c = { cx, cy, x0, y0, w, h, hh, vv, rr, cv, g: cv.getContext('2d'), img: null, painted: -1, used: 0, fx: null, fxg: null, fxImg: null, bcv: null, bver: -1,
    coast: Int32Array.from(coast), cH: Float32Array.from(cH), cP: Float32Array.from(cP), spark: Int32Array.from(spark), stars: Int32Array.from(stars) };
  c.img = c.g.createImageData(w, h);
  if (coast.length) {
    c.fx = document.createElement('canvas'); c.fx.width = w; c.fx.height = h; c.fxg = c.fx.getContext('2d'); c.fxImg = c.fxg.createImageData(w, h);
    const d = c.fxImg.data; for (const j of coast) { d[j * 4] = INK[0]; d[j * 4 + 1] = INK[1]; d[j * 4 + 2] = INK[2]; }
  }
  chunks.set(cy * 4096 + cx, c);
  return c;
}
// ---------- the look of a chart of the 1500s ----------
// The land is parchment, tinted by its climate; coasts are inked; hills and mountains are engraved with hachure
// strokes on their shadowed sides; the water off every coast is drawn in fine concentric lines, the open sea with
// engraved wave-dashes; roads and rivers are sepia and blue-grey ink; and compass roses send their rhumb lines out
// across the ocean, black for the eight winds, green for the half-winds, red for the quarter-winds, as on a portolan.
// All of it is painted once into each chunk, so it costs nothing a frame.
const PAPER = [236, 222, 186], INK = [58, 42, 30], SEA0 = [204, 210, 188], SEA1 = [150, 174, 168];
const ROSES = [[-38, 38, 64], [-60, 17, 56], [-24, 2, 56], [-82, 24, 40], [-14, 47, 40], [-48, -12, 44], [6, 37.5, 26]];
let rosePx = null, roseOf = null;
function roses() {
  if (roseOf === S) return rosePx; roseOf = S;
  return (rosePx = ROSES.map(([lo, la, R]) => [lonTile(lo) * T, latTile(la) * T, R]).filter(([x, y]) => { const i = idx(Math.floor(x / T), Math.floor(y / T)); return tile[i] < 2; }));
}
const RH_STEP = Math.PI / 16, RH_FAR = 2600;
// the ink of a rose or its rhumb lines at (px, py) on open water: [r, g, b, alpha] or null
function roseInk(px, py) {
  for (const [rx, ry, R] of rosePx) {
    const dx = px - rx, dy = py - ry, d2 = dx * dx + dy * dy; if (d2 > RH_FAR * RH_FAR) continue;
    const d = Math.sqrt(d2), th = Math.atan2(dy, dx), k = Math.round(th / RH_STEP), dt = th - k * RH_STEP, n = ((k % 32) + 32) % 32;
    if (d < R + 4) {
      // the rose: a ring, and a star of 32 points, each shaded dark on one flank and light on the other
      if (d < 3) return [198, 156, 60, 1];
      if (d > R + 1 && d < R + 3) return [...INK, .85];
      const cls = n % 4 === 0 ? 0 : n % 2 === 0 ? 1 : 2, L = [R, R * .64, R * .42][cls], w = [RH_STEP * 2.4, RH_STEP * 1.4, RH_STEP * .8][cls];
      const reach = L * Math.max(0, 1 - Math.abs(dt) / w);
      if (d < reach) { const dark = dt > 0; return cls === 0 ? (dark ? [...INK, 1] : [238, 226, 192, 1]) : cls === 1 ? (dark ? [52, 88, 60, 1] : [206, 214, 172, 1]) : (dark ? [150, 52, 36, 1] : [236, 196, 168, 1]); }
      if (d < R) continue;
    }
    if (d * Math.abs(Math.sin(dt)) < .55) { const f = .34 * (1 - d / RH_FAR); return n % 4 === 0 ? [...INK, f] : n % 2 === 0 ? [40, 96, 60, f] : [168, 48, 36, f]; }
  }
  return null;
}
// which rhumb lines cross a chunk (a handful at most), and whether a rose itself stands in it: worked out once per
// chunk, so the pixels of the open sea only test those few lines
function chunkRhumbs(c) {
  const L = [], cx = c.x0 + c.w / 2, cy = c.y0 + c.h / 2, half = Math.hypot(c.w, c.h) / 2 + 1; let rose = false;
  for (const [rx, ry, R] of roses()) {
    const dx = cx - rx, dy = cy - ry, dd = Math.hypot(dx, dy); if (dd > RH_FAR + half) continue; if (dd < R + 4 + half) rose = true;
    for (let n = 0; n < 32; n++) { const a = n * RH_STEP, co = Math.cos(a), si = Math.sin(a); if (Math.abs(dx * si - dy * co) > half || dx * co + dy * si < -half) continue;
      L.push([rx, ry, co, si, R, n % 4 === 0 ? INK : n % 2 === 0 ? [40, 96, 60] : [168, 48, 36]]); }
  }
  return { L, rose };
}
function paintChunk(c, P) {
  const d = c.img.data, W = S.W, wear = S.wear, w = c.w, W1 = w + 1; roses(); const RL = chunkRhumbs(c), rl = RL.L;
  const isWinter = SI && SI.i === 3, isAut = SI && SI.i === 2;
  const road = [150, 98, 62], road2 = [112, 72, 46], foot = [168, 126, 84];
  for (let y = 0; y < c.h; y++) {
    const py = c.y0 + y, trow = ((py / T) | 0) * W, lat = fracLat(py / CH), north = clamp((lat - 34) / 14, 0, 1), snow = isWinter ? clamp((lat - 45) / 9, 0, 1) * .6 : 0, autumn = isAut ? north * .3 : 0, savBand = lat > 5 && lat < 19 ? 1 - Math.abs(lat - 12) / 7 : 0;
    const waveRow = py % 6 === 0, waveOff = hash2(py, 77) * 40;
    for (let x = 0; x < w; x++) {
      const px = c.x0 + x, j = y * w + x, hi = (y + 1) * W1 + x + 1, h = c.hh[hi], v = c.vv[j] / 255, nz = hash2(px, py) * 2 - 1;
      const hl = c.hh[hi - 1], hu = c.hh[hi - W1], hr = x < w - 1 ? c.hh[hi + 1] : h, hd = y < c.h - 1 ? c.hh[hi + W1] : h;
      let r, g, b, rd = null;
      if (h < 0) {
        // the sea: a pale wash, deeper offshore
        const k = smooth(clamp(-h / .32, 0, 1)); r = SEA0[0] + (SEA1[0] - SEA0[0]) * k; g = SEA0[1] + (SEA1[1] - SEA0[1]) * k; b = SEA0[2] + (SEA1[2] - SEA0[2]) * k;
        // water-lining: fine lines following the coast, closer and darker near it
        if (h > -.12) { const q = Math.floor(-h / .016), ql = Math.floor(-hl / .016), qu = Math.floor(-hu / .016); if ((q !== ql && hl < 0) || (q !== qu && hu < 0)) { const f = .42 * (1 + h / .12); r += (INK[0] - r) * f; g += (INK[1] - g) * f; b += (INK[2] - b) * f; } }
        else if (waveRow && ((px + waveOff) % 22) < 7 + v * 4) { r -= 16; g -= 12; b -= 10; }   // engraved swell on the open sea
        if (h < -.02) {
          if (RL.rose) { const ink = roseInk(px, py); if (ink) { const f = ink[3]; r += (ink[0] - r) * f; g += (ink[1] - g) * f; b += (ink[2] - b) * f; } }
          else for (let q = 0; q < rl.length; q++) { const l = rl[q], dx = px - l[0], dy = py - l[1], al = dx * l[2] + dy * l[3]; if (al > l[4] && al < RH_FAR && Math.abs(dx * l[3] - dy * l[2]) < .55) { const f = .34 * (1 - al / RH_FAR), k = l[5]; r += (k[0] - r) * f; g += (k[1] - g) * f; b += (k[2] - b) * f; break; } }
        }
        r += nz * 3; g += nz * 3; b += nz * 3;
      } else {
        const ti = trow + ((px / T) | 0);
        // the coast itself, in ink: a firm line where land meets water, a softer one inside it
        const shore = hl < 0 || hu < 0 || hr < 0 || hd < 0, shore2 = !shore && (c.hh[hi - 2] < 0 || c.hh[hi - 2 * W1] < 0 || (x < w - 2 && c.hh[hi + 2] < 0) || (y < c.h - 2 && c.hh[hi + 2 * W1] < 0));
        if (h + nz * .005 < .05) {   // beaches and strands: bare paper, stippled
          if (desert[ti]) { r = 234; g = 214; b = 168; } else { r = 240; g = 230; b = 200; }
          if (hash2(px * 3, py * 7) < .06) { r -= 40; g -= 36; b -= 30; }
        } else {
          const t = clamp((h - .3) / .35, 0, 1);
          // the climate's tint over the parchment: olive in the green country, grey-green in the north, ochre in the dry
          let tint = [204, 200, 150], tk = .55;
          if (desert[ti] && h < .5) { tint = [232, 204, 150]; tk = .7; }
          else if (savBand > 0 && fracLon(px / CW) > -18) { tint = mix(tint, [222, 202, 140], savBand); }
          if (north > 0) tint = mix(tint, [180, 188, 150], north * .7);
          if (autumn > 0 && v > .5) tint = mix(tint, [210, 170, 110], autumn);
          r = PAPER[0] + (tint[0] - PAPER[0]) * tk; g = PAPER[1] + (tint[1] - PAPER[1]) * tk; b = PAPER[2] + (tint[2] - PAPER[2]) * tk;
          r += (v - .5) * 10; g += (v - .5) * 10; b += (v - .5) * 8;
          // hills: a brown wash rising with the ground, then hachures, the engraver's short strokes, on the slopes
          // turned from the light (which falls from the north-west)
          if (t > 0) { r += (198 - r) * t * .5; g += (178 - g) * t * .5; b += (138 - b) * t * .5; }
          if (h > .3) {
            const slope = (h - c.hh[hi - W1 - 1]) * 40, gap = h > .72 ? 3 : h > .5 ? 4 : 6;
            if (slope < -.08 && (px - py + 1000000) % gap === 0) { const f = clamp(-slope * .8, .2, .7); r += (INK[0] - r) * f; g += (INK[1] - g) * f; b += (INK[2] - b) * f; }
            if (h > .72 && slope < -.25 && (px + py) % 3 === 0) { r += (INK[0] - r) * .45; g += (INK[1] - g) * .45; b += (INK[2] - b) * .45; }   // cross-hatched peaks
          }
          if (snow > 0) { const q = snow * (.7 + v * .3); r += (246 - r) * q; g += (244 - g) * q; b += (238 - b) * q; }
          // roads in sepia ink, the highways with a darker edge; a road no crown keeps is half lost; worn footpaths
          // a faint dotted brown
          rd = roadMask && roadMask[ti] !== undefined && (roadMask[ti] || (roadMask[ti - 1] | roadMask[ti + 1] | roadMask[ti - W] | roadMask[ti + W] | roadMask[ti - W - 1] | roadMask[ti - W + 1] | roadMask[ti + W - 1] | roadMask[ti + W + 1])) ? roadAt(px, py, ti) : null;
          if (rd) {
            const wildR = roadOwn && roadOwn[ti] < 0, pc = rd.edge ? road2 : road, f = (rd.edge ? .7 : rd.high ? .62 : .5) * (wildR ? (nz > .1 ? .15 : .5) : 1);
            r += (pc[0] - r) * f; g += (pc[1] - g) * f; b += (pc[2] - b) * f;
          } else {
            const wv = wear[ti];
            if (wv > 150 && (px + py) % 3 === 0) { const f = clamp((wv - 150) / 100, 0, 1) * .5; r += (foot[0] - r) * f; g += (foot[1] - g) * f; b += (foot[2] - b) * f; }
          }
        }
        // rivers in blue-grey ink with a dark edge, frozen pale in the northern winter; bridges in brown
        const rv = c.rr[j] / 255;
        if (rv > .25) {
          const thr = .5 + nz * .06;
          if (rv > thr) {
            const deep = clamp((rv - thr) * 3, 0, 1), ice = snow > .3; r = ice ? 222 : 150 - deep * 40; g = ice ? 226 : 168 - deep * 36; b = ice ? 222 : 166 - deep * 24;
            if (rd) { if (rd.edge) { r = 92; g = 64; b = 42; } else { const pl = (px + py) % 3 === 0; r = pl ? 132 : 164; g = pl ? 98 : 124; b = pl ? 64 : 84; } }
          } else if (rv > thr - .14) { r += (86 - r) * .55; g += (96 - g) * .55; b += (100 - b) * .55; }
        }
        if (shore) { r += (INK[0] - r) * .82; g += (INK[1] - g) * .82; b += (INK[2] - b) * .82; }
        else if (shore2) { r += (INK[0] - r) * .25; g += (INK[1] - g) * .25; b += (INK[2] - b) * .25; }
        // the grain of the paper
        r += nz * 4; g += nz * 4; b += nz * 3;
      }
      const o = j * 4; d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
    }
  }
  c.painted = performance.now(); bakeBorder(c);
}
// the political borders are baked into the chunk's terrain image, so a chunk is one image to draw;
// when borders move, the chunk is re-stamped from its kept terrain pixels
function bakeBorder(c) {
  c.g.putImageData(c.img, 0, 0);
  c.baked = borderVer;
}
function chunkFx(c, time) {
  const d = c.fxImg.data, n = c.coast.length;
  for (let k = 0; k < n; k++) {
    const j = c.coast[k], h = c.cH[k], ph = c.cP[k];
    const cc = -.045 + .035 * (.5 + .5 * Math.sin(time * .6 + ph)), dd = Math.abs(h - cc);
    let a = dd < .0035 ? 90 * (1 - dd / .0035) : 0;   // a line of ink that comes and goes with the swell
    if (h > -.008) a = Math.max(a, 30 + 22 * Math.sin(time * 1.2 + ph * 2));
    d[j * 4 + 3] = a;
  }
  c.fxg.putImageData(c.fxImg, 0, 0);
}
// a country's land: a light wash of its colour, with a fine diagonal hatch like an old atlas. The hatch also keeps
// the layer from being one flat colour, which some browsers composite as if it were opaque
function hatchOf(g, col) {
  const p = document.createElement('canvas'); p.width = p.height = 8; const h = p.getContext('2d');
  h.fillStyle = rgba(col, .08); h.fillRect(0, 0, 8, 8);
  h.fillStyle = rgba(col, .22); for (const [x, y] of [[1, 2], [5, 6], [6, 1], [2, 5]]) h.fillRect(x, y, 1, 1);   // a watercolour wash, faintly grainy
  return g.createPattern(p, 'repeat');
}
// a frontier on an old map is a dotted line of ink
let dotInk = null;
function dottedInk(g) { if (!dotInk) { const p = document.createElement('canvas'); p.width = p.height = 4; const h = p.getContext('2d'); h.fillStyle = 'rgba(58,42,30,.85)'; h.fillRect(0, 0, 2, 2); h.fillRect(2, 2, 2, 2); dotInk = p; } return g.createPattern(dotInk, 'repeat'); }
function chunkBorder(c) {
  if (c.bver === borderVer) return c.bcv;
  c.bver = borderVer;
  if (!owner) return (c.bcv = null);
  const tx0 = c.x0 / T, ty0 = c.y0 / T, tw = c.w / T, th = c.h / T; let any = false;
  for (let y = 0; y < th && !any; y++) for (let x = 0; x < tw; x++) if (owner[idx(tx0 + x, ty0 + y)] >= 0) { any = true; break; }
  if (!any) return (c.bcv = null);
  if (!c.bcv) { c.bcv = document.createElement('canvas'); c.bcv.width = c.w; c.bcv.height = c.h; }
  const g = c.bcv.getContext('2d'); g.clearRect(0, 0, c.w, c.h);
  for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
    const tx = tx0 + x, ty = ty0 + y, k = owner[idx(tx, ty)]; if (k < 0) continue;
    const K = S.kingdoms[k]; if (!K) continue;
    // borders are drawn between countries, not between the towns of one country
    const civ = K.civ, C = CIV[civ];
    if (!borderFill[civ]) { borderFill[civ] = hatchOf(g, C.banner); borderEdge[civ] = rgba(C.banner, .55); borderFill[civ + ':d'] = dottedInk(g); }
    const px = x * T, py = y * T; g.fillStyle = borderFill[civ]; g.fillRect(px, py, T, T); g.fillStyle = borderEdge[civ];
    const edge = (nx, ny) => { if (!inB(nx, ny) || tile[idx(nx, ny)] < 2) return false; const o = owner[idx(nx, ny)]; return o < 0 || !S.kingdoms[o] || S.kingdoms[o].civ !== civ; };
    // a solid frontier: a dark hairline on the outside, the country's colour three pixels wide inside it
    const eR = edge(tx + 1, ty), eL = edge(tx - 1, ty), eD = edge(tx, ty + 1), eU = edge(tx, ty - 1);
    if (eR) g.fillRect(px + T - 4, py, 3, T); if (eL) g.fillRect(px + 1, py, 3, T); if (eD) g.fillRect(px, py + T - 4, T, 3); if (eU) g.fillRect(px, py + 1, T, 3);
    g.fillStyle = borderFill[civ + ':d'];
    if (eR) g.fillRect(px + T - 1, py, 1, T); if (eL) g.fillRect(px, py, 1, T); if (eD) g.fillRect(px, py + T - 1, T, 1); if (eU) g.fillRect(px, py, T, 1);
  }
  return c.bcv;
}
// paint every chunk in view now (a new world, a load, a jump)
function renderTerrainAll() { SI = seasonInfo(); chunkPal = terrPalette(); chunkPalAt = performance.now(); const ix = Math.floor(cam.x), iy = Math.floor(cam.y); for (let cy = Math.max(0, Math.floor(iy / CS)); cy <= Math.floor((iy + VH) / CS) && cy * CS < CH; cy++) for (let cx = Math.max(0, Math.floor(ix / CS)); cx <= Math.floor((ix + VW) / CS) && cx * CS < CW; cx++) { const c = chunks.get(cy * 4096 + cx) || makeChunk(cx, cy); paintChunk(c, chunkPal); } }
function drawTerrain(time, ix, iy) {
  const now = performance.now(); let deadline = now + 9; chunkFrame++;
  if (!chunkPal || now - chunkPalAt > 3000) { chunkPal = terrPalette(); chunkPalAt = now; }
  if (borderFill.ver !== borderVer) { borderFill = []; borderEdge = []; borderFill.ver = borderVer; }
  const cx0 = Math.max(0, Math.floor(ix / CS)), cy0 = Math.max(0, Math.floor(iy / CS)), cx1 = Math.min(Math.ceil(CW / CS) - 1, Math.floor((ix + VW) / CS)), cy1 = Math.min(Math.ceil(CH / CS) - 1, Math.floor((iy + VH) / CS));
  const vis = []; let stale = null, rebake = 12, ov = null, made = 0, redo = 2;
  // after a jump most of the view is new: take a little longer over it, and show the rest in outline meanwhile. A
  // close view needs only a chunk or two, and those are always painted in full, so no outline is ever seen up close
  const wide = (cx1 - cx0 + 1) * (cy1 - cy0 + 1) > 9;   // only a far view ever shows the outline; a close one is painted whole
  { let miss = 0; for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) if (!chunks.has(cy * 4096 + cx)) miss++; if (miss > 3) deadline += 8; }
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    let c = chunks.get(cy * 4096 + cx);
    if (!c) {
      if (wide && made >= 4 && performance.now() > deadline) {
        ov = ov || terrOverview(); const x0 = cx * CS, y0 = cy * CS, w = Math.min(CS, CW - x0), h = Math.min(CS, CH - y0);
        ctx.imageSmoothingEnabled = true; ctx.drawImage(ov, x0 / T, y0 / T, w / T, h / T, x0 - ix, y0 - iy, w, h);
        continue;
      }
      c = makeChunk(cx, cy); paintChunk(c, chunkPal); made++;
    }
    else if (c.dirty && redo > 0 && performance.now() < deadline) { redo--; c = makeChunk(cx, cy); paintChunk(c, chunkPal); }
    c.used = chunkFrame; vis.push(c);
    if (c.baked !== borderVer && rebake-- > 0) bakeBorder(c);
    if (!stale || c.painted < stale.painted) stale = c;
    ctx.drawImage(c.cv, c.x0 - ix, c.y0 - iy);
  }
  // surf: each coastal chunk refreshes every third frame, staggered
  for (const c of vis) if (c.fx) { if (c.fxAt === undefined || (chunkFrame + c.cx + c.cy) % (farView() ? 15 : 6) === 0) { chunkFx(c, time); c.fxAt = chunkFrame; } ctx.drawImage(c.fx, c.x0 - ix, c.y0 - iy); }
  // glints on open water, drawn straight onto the view
  ctx.fillStyle = 'rgb(250,244,224)';
  for (const c of vis) for (let k = 0; k < c.spark.length; k++) { const q = k + c.cx * 7 + c.cy * 13, s = Math.sin(time * (.7 + (q % 7) * .15) + q * 1.7); if (s > .92) { const j = c.spark[k]; ctx.globalAlpha = (s - .92) * 9.3; ctx.fillRect(c.x0 - ix + j % c.w, c.y0 - iy + ((j / c.w) | 0), 1, 1); } }
  ctx.globalAlpha = 1;
  // keep paths and seasons fresh: repaint the oldest chunk in view
  if (stale && now - stale.painted > 6000 && performance.now() < deadline) paintChunk(stale, chunkPal);
  // prepare the ring just outside the view while there is time
  if (performance.now() < deadline - 4) {
    outer: for (let cy = cy0 - 1; cy <= cy1 + 1; cy++) for (let cx = cx0 - 1; cx <= cx1 + 1; cx++) {
      if (cx < 0 || cy < 0 || cx * CS >= CW || cy * CS >= CH || chunks.has(cy * 4096 + cx)) continue;
      const c = makeChunk(cx, cy); paintChunk(c, chunkPal); c.used = chunkFrame; break outer;
    }
  }
  if (chunks.size > CHUNK_MAX) {
    const old = [...chunks.values()].filter(c => c.used < chunkFrame - 2).sort((a, b) => a.used - b.used);
    for (let k = 0; k < old.length && chunks.size > CHUNK_MAX * .85; k++) chunks.delete(old[k].cy * 4096 + old[k].cx);
  }
  return vis;
}

// ---------- sprite helpers ----------
const CIRC = []; for (let r = 0; r <= 10; r++) { const a = []; for (let i = 0; i <= 2 * r; i++) a.push(Math.floor(Math.sqrt(r * r - (i - r) ** 2) + .5)); CIRC.push(a); }
function disc(cx, cy, r, c) { ctx.fillStyle = c; const rows = CIRC[Math.max(0, r)]; for (let i = 0; i < rows.length; i++) { const w = rows[i]; ctx.fillRect(cx - w, cy - r + i, 2 * w + 1, 1); } }
function stoneWall(x, y, w, h, base, seed) {
  fill(x, y, w, h, rgb(base));
  const dk = rgb(mul(base, .8)), lt = rgb(mix(base, [255, 255, 255], .18));
  for (let r = 0; r < h; r += 3) { fill(x, y + r, w, 1, dk); const off = (r / 3) % 2 ? 2 : 0; for (let c = off; c < w; c += 4) { fill(x + c, y + r + 1, 1, 2, dk); if (hash2(seed + c, r) > .6) fill(x + c + 1, y + r + 1, 2, 1, lt); } }
}
function brickWall(x, y, w, h, base, seed) {
  fill(x, y, w, h, rgb(base)); const dk = rgb(mul(base, .78)), lt = rgb(mix(base, [255, 220, 200], .15));
  for (let r = 1; r < h; r += 2) { fill(x, y + r, w, 1, dk); for (let c = (r % 4 === 1 ? 0 : 2); c < w; c += 4) fill(x + c, y + r - 1, 1, 1, dk); }
  for (let k = 0; k < w; k += 3) if (hash2(seed + k, 3) > .7) fill(x + k, y + (k % h), 2, 1, lt);
}
function plaster(x, y, w, h, base) { fill(x, y, w, h, rgb(base)); fill(x, y + h - 1, w, 1, rgb(mul(base, .8))); fill(x, y + h - 2, w, 1, rgb(mul(base, .9))); fill(x, y, w, 1, rgb(mix(base, [255, 255, 255], .25))); }
function roofRows(x0, y0, rows, base, kind, seed) {
  for (let k = 0; k < rows.length; k++) {
    const [ox, rw] = rows[k], last = k === rows.length - 1, c = last ? mul(base, .6) : mul(base, 1.12 - k * .05);
    fill(x0 + ox, y0 + k, rw, 1, rgb(c));
    if (last) continue;
    if (kind === 'thatch') for (let c2 = 0; c2 < rw; c2++) { const hv = hash2(seed + c2, k); if (hv > .72) fill(x0 + ox + c2, y0 + k, 1, 1, rgb(mul(c, .82))); else if (hv < .12) fill(x0 + ox + c2, y0 + k, 1, 1, rgb(mix(c, [255, 240, 200], .25))); }
    else if (kind === 'barrel') { for (let c2 = 1; c2 < rw; c2 += 2) fill(x0 + ox + c2, y0 + k, 1, 1, rgb(mul(c, .8))); }
    else if (k % 2 === 1) for (let c2 = (k % 4 === 1 ? 0 : 2); c2 < rw; c2 += 3) fill(x0 + ox + c2, y0 + k, 1, 1, rgb(mul(c, .82)));
  }
  fill(x0 + rows[0][0], y0, rows[0][1], 1, rgb(mix(base, [255, 240, 220], .3)));
}
const ROOF16 = [[4, 8], [3, 10], [2, 12], [1, 14], [0, 16], [0, 16], [0, 16], [0, 16]];
const ROOF_LOW = [[2, 12], [1, 14], [0, 16], [0, 16], [0, 16]];
const ROOF_STEEP = [[6, 4], [5, 6], [4, 8], [3, 10], [3, 10], [2, 12], [1, 14], [1, 14], [0, 16], [0, 16]];
function win(x, y, w, h, lit, frame) { if (frame) fill(x - 1, y - 1, w + 2, h + 2, frame); fill(x, y, w, h, lit ? '#ffd27a' : '#4a6078'); if (w > 1) fill(x + (w >> 1), y, 1, h, lit ? '#e8b860' : '#3a4a5c'); if (lit) { emissive.push([x, y, w, h]); lights.push([x + w / 2, y + h, 12, .45]); } }
function shadowFor(x0, y0, w, h) { fill(x0 + 2, y0 + h, w - 1, 1, 'rgba(20,30,30,.25)'); fill(x0 + w, y0 + 8, 1, h - 8, 'rgba(20,30,30,.15)'); }

// ---------- flags ----------
function drawFlag(x, y, time, K, w = 6) {
  const civ = CIV[K.civ].flag, ph = Math.floor(time * 4 + x * .1) % 2, h = 4;
  const rows = { spain: [[196, 32, 40], [244, 196, 40], [244, 196, 40], [196, 32, 40]], dutch: [[232, 120, 30], [244, 244, 240], [36, 72, 150], [36, 72, 150]], france: [[36, 64, 150], [36, 64, 150], [36, 64, 150], [36, 64, 150]], england: [[244, 244, 240], [200, 30, 40], [244, 244, 240], [244, 244, 240]], aztec: [[30, 150, 140], [30, 150, 140], [30, 150, 140], [30, 150, 140]], portugal: [[30, 120, 60], [200, 30, 40], [200, 30, 40], [200, 30, 40]] }[civ] || ((b = K.banner || CIV[K.civ].banner) => [b, b, CIV[K.civ].banner2 || b, b])();
  for (let r = 0; r < h; r++) { const c = rows[r]; fill(x, y + r, w, 1, rgb(c)); fill(x + w, y + r + (ph ? 0 : 1), 1, 1, rgb(mul(c, .85))); }
  if (civ === 'england') fill(x + (w >> 1) - 1, y, 1, h, 'rgb(200,30,40)');
  if (civ === 'france') { fill(x + 1, y + 1, 1, 1, '#ecc846'); fill(x + 4, y + 1, 1, 1, '#ecc846'); fill(x + 2, y + 2, 1, 1, '#ecc846'); }
  if (civ === 'aztec') { fill(x + 2, y + 1, 2, 2, '#ecbe32'); fill(x + w - 1, y + h, 1, 2, '#3c9c4c'); fill(x, y + h, 1, 2, '#3c9c4c'); }
  if (civ === 'spain') fill(x + 1, y + 1, 1, 2, '#a8282e');
  if (civ === 'portugal') fill(x + 1, y + 1, 2, 2, '#ecc846');
  if (civ === 'pirate') { for (let r = 0; r < h; r++) fill(x, y + r, w, 1, '#1e1c20'); fill(x + (w >> 1) - 1, y + 1, 2, 1, '#ece8dc'); fill(x + (w >> 1) - 1, y + 2, 1, 1, '#ece8dc'); fill(x + (w >> 1), y + 2, 1, 1, '#ece8dc'); fill(x + (w >> 1) - 2, y + 3, 4, 1, '#bdb8aa'); }
}
function flagPole(x, y, len, time, K, w) { fill(x, y, 1, len, '#4a3a2c'); fill(x, y - 1, 1, 1, '#d8c070'); drawFlag(x + 1, y, time, K, w); }

// ---------- trees ----------
function foliage(t) {
  if (t.kind === 'pine') return { base: [128, 140, 100], dark: [72, 78, 52], light: [170, 176, 132] };
  const dry = Math.round((SI.i === 3 ? SI.f * .6 : SI.i === 0 ? (1 - SI.f) * .3 : 0) * 10) / 10; // stepped, so tree sprites can be reused
  const c = mix([[152, 158, 104], [160, 160, 100], [144, 154, 108], [166, 164, 104]][t.v], [176, 150, 90], dry * (t.r < .5 ? 1 : .3));
  const flame = t.r < .1 && (SI.i === 0 || (SI.i === 1 && SI.f < .5));
  return { base: c, dark: mix(c, INK, .6), light: mix(c, [244, 236, 200], .35), blossom: flame ? [232, 82, 40] : (t.r > .94 && SI.i < 2 ? [246, 214, 80] : null) };
}
function drawPalm(t, time) {
  const g = t.g, x = t.tx * T + 4 + t.ox, y = t.ty * T + T - 1 + t.oy, h = Math.round(4 + g * 9), lean = t.r < .5 ? 1 : -1;
  if (g < .15) { fill(x, y - 2, 1, 2, '#6e7a48'); fill(x - 1, y - 3, 1, 1, '#8c9658'); fill(x + 1, y - 3, 1, 1, '#8c9658'); return; }
  fill(x - 3, y, 8, 1, 'rgba(70,50,30,.18)');
  let tx = x; for (let k = 0; k < h; k++) { if (k > h * .4 && k % 3 === 0) tx += lean; fill(tx, y - k, 2, 1, k % 2 ? '#8a6a48' : '#a07e58'); }
  const cx = tx, cy = y - h, sway = t.sway !== undefined ? t.sway : Math.sin(time * 1.3 + t.id) * .6;
  const fronds = [[-1, -.35], [1, -.35], [-1, .3], [1, .3], [-.4, -1], [.5, -1]];
  for (const [dx, dy] of fronds) {
    const L = 3 + Math.round(g * 4);
    for (let k = 1; k <= L; k++) { const fx = Math.round(cx + dx * k + (dy > 0 ? 0 : sway * k / L)), fy = Math.round(cy + dy * k + k * k * .09); fill(fx, fy, 1, 1, k % 2 ? '#6e7c48' : '#8c9658'); if (k > 1 && k < L) fill(fx, fy + 1, 1, 1, '#3e4230'); }
  }
  fill(cx, cy, 2, 1, '#a4a870');
  if (g >= 1 && t.r > .3) { fill(cx, cy + 1, 1, 1, '#7a5a2a'); fill(cx + 1, cy + 1, 1, 1, '#6a4a22'); }
}
// a tree is drawn once into a small sprite per distinct look (kind, size, season colour, speckle variant), then stamped
const treeSprites = new Map();
// the season's colouring changes in steps; trees remember their sprite key until the step or their size changes
let treeLookAt = -1, treeLook = '';
function drawTree(t, time) {
  if (t.g < .15 || t.shake > 0) return drawTree0(t, time);
  const sec = time | 0; if (sec !== treeLookAt) { treeLookAt = sec; treeLook = SI.i + ':' + foliage({ kind: 'oak', v: 0, r: .3 }).base.map(Math.round).join() + ':' + (SI.i === 1 && SI.f < .5); }
  let key, sway = 0;
  if (t.kind === 'palm') { // palms sway, so a few frames of each
    sway = Math.round(Math.sin(time * 1.3 + t.id) * 2) * .3;
    key = 'palm' + Math.round(4 + t.g * 9) + '|' + Math.round(t.g * 4) + '|' + (t.r < .5) + '|' + (t.g >= 1 && t.r > .3) + '|' + sway;
  } else {
    if (t._look !== treeLook || t._g !== t.g) {
      const f = foliage(t), sz = t.kind === 'pine' ? Math.round(5 + t.g * 9) : Math.min(6, Math.round(2 + t.g * 3.8)) * 10 + 2 + Math.round(t.g * 3);
      t._key = t.kind + sz + '|' + f.base.map(Math.round).join() + '|' + (f.blossom || '') + '|' + (t.id % 6); t._look = treeLook; t._g = t.g;
    }
    key = t._key;
  }
  let c = treeSprites.get(key);
  if (!c) {
    if (treeSprites.size > 3000) treeSprites.clear();
    c = document.createElement('canvas'); c.width = 30; c.height = 34; const g = c.getContext('2d'); g.translate(11, 24);
    const main = ctx; ctx = g; try { drawTree0(Object.assign({}, t, { tx: 0, ty: 0, ox: 0, oy: 0, id: t.id % 6, shake: 0, sway }), time); } finally { ctx = main; }
    treeSprites.set(key, c);
  }
  ctx.drawImage(c, t.tx * T + t.ox - 11, t.ty * T + t.oy - 24);
}
function drawTree0(t, time) {
  if (t.kind === 'palm') return drawPalm(t, time);
  const x = t.tx * T + 4 + t.ox + (t.shake > 0 ? (Math.floor(time * 20) % 2 ? 1 : -1) : 0), y = t.ty * T + T - 1 + t.oy, g = t.g;
  if (g < .15) { fill(x, y - 2, 1, 2, '#6e7a48'); fill(x - 1, y - 3, 1, 1, '#8c9658'); fill(x + 1, y - 3, 1, 1, '#8c9658'); fill(x, y - 4, 1, 1, '#a0a868'); return; }
  // trees as a map-maker drew them: an inked outline, a pale olive crown, the shadowed side hatched
  const f = foliage(t), ink = rgb(mix(f.dark, INK, .5)), bs = rgb(f.base), lt = rgb(f.light), hat = rgb(f.dark);
  if (t.kind === 'pine') {
    const h = Math.round(5 + g * 9); fill(x - 2, y, 6, 1, 'rgba(70,50,30,.2)'); fill(x, y - 2, 1, 2, ink);
    for (let i = 0; i < h; i++) {
      const hw = Math.max(0, Math.round((h - 1 - i) * .4 + (i % 3 === 0 ? .7 : 0))), row = y - 2 - i;
      if (hw === 0) { fill(x, row, 1, 1, ink); continue; }
      fill(x - hw, row, 1, 1, ink); fill(x + hw + 1, row, 1, 1, ink); fill(x - hw + 1, row, 2 * hw, 1, bs);
      for (let k = 1; k <= hw; k++) if ((k + i) % 2 === 0) fill(x + k, row, 1, 1, hat);   // the shaded flank
      if (i % 3 === 0) fill(x - hw, row, 2 * hw + 2, 1, ink);   // the tiers of the boughs
    }
    return;
  }
  const r = Math.min(6, Math.round(2 + g * 3.8)), th = 2 + Math.round(g * 3);
  fill(x - r, y, 2 * r + 2, 1, 'rgba(70,50,30,.2)');
  fill(x, y - th, 1, th, ink); fill(x + 1, y - th, 1, th, hat);
  const cy = y - th - r + 1;
  disc(x, cy, r, ink); disc(x, cy, r - 1, bs);
  // hatching on the side away from the light, a fleck of light on the near side
  for (let yy = -r + 1; yy < r; yy++) for (let xx = 0; xx < r; xx++) if (xx * xx + yy * yy < (r - 1) * (r - 1) && xx + yy > 0 && (xx + yy) % 2 === 0) fill(x + xx, cy + yy, 1, 1, hat);
  if (r >= 3) fill(x - Math.round(r / 2), cy - Math.round(r / 2), 2, 1, lt);
  if (f.blossom) { const bc = rgb(f.blossom); for (let k = 0; k < r * 2; k++) fill(x - r + 2 + Math.floor(hash2(t.id, k + 30) * (2 * r - 3)), cy - r + 2 + Math.floor(hash2(k + 30, t.id) * (2 * r - 3)), 1, 1, bc); }
}
function drawRock(rk) {
  const s = rk.size, w = 3 + s * 2, h = 2 + s, x = rk.tx * T + 4 - (w >> 1), y = rk.ty * T + T - 1;
  fill(x, y, w + 1, 1, 'rgba(20,30,30,.22)');
  fill(x + 1, y - h, w - 2, 1, '#aa9e88'); fill(x, y - h + 1, w, h - 1, '#5a4a3a'); fill(x, y - h + 1, w - 1, h - 2, '#aa9e88');
  fill(x + 1, y - h + 1, Math.max(1, w - 3), 1, '#c6baa0'); fill(x + 1, y - h, 1, 1, '#ddd2b8');
  if (s > 1) fill(x + (w >> 1), y - h + 2, 1, h - 2, '#5a4a3a');
  if (s > 1 && hash2(rk.id, 1) > .5) fill(x, y - 1, 2, 1, '#7a8048');
}

// ---------- houses ----------
function houseLit(b) { return b.lit; }
function drawTimberHouse(b, K, C) {
  const x0 = b.tx * T, y0 = b.ty * T, roof = C.roofs[b.roof % C.roofs.length], beam = '#5a3e2c', lit = houseLit(b);
  shadowFor(x0, y0, 16, 16);
  if (b.stone) stoneWall(x0 + 1, y0 + 7, 14, 9, [176, 172, 162], b.tx); else { fill(x0 + 1, y0 + 7, 14, 9, '#ecdfc0'); fill(x0 + 1, y0 + 15, 14, 1, '#bfae8a'); fill(x0 + 1, y0 + 7, 1, 9, beam); fill(x0 + 14, y0 + 7, 1, 9, beam); fill(x0 + 1, y0 + 11, 14, 1, beam); fill(x0 + 5, y0 + 7, 1, 9, beam); fill(x0 + 10, y0 + 7, 1, 9, beam); fill(x0 + 2, y0 + 13, 1, 1, beam); fill(x0 + 13, y0 + 13, 1, 1, beam); }
  fill(x0 + 6, y0 + 11, 4, 5, '#6a4430'); fill(x0 + 7, y0 + 10, 2, 1, '#6a4430'); fill(x0 + 8, y0 + 13, 1, 1, '#c8a060');
  win(x0 + 2, y0 + 8, 3, 2, lit); win(x0 + 11, y0 + 8, 3, 2, lit);
  if (SI.i < 3 && b.roof === 0) { fill(x0 + 2, y0 + 15, 2, 1, '#d86a8a'); fill(x0 + 12, y0 + 15, 2, 1, '#e0c040'); }
  roofRows(x0, y0, ROOF16, roof, b.roof === 0 ? 'thatch' : 'tile', b.tx * 31 + b.ty);
  fill(x0 + 11, y0 - 2, 2, 4, '#8c5a44'); fill(x0 + 11, y0 - 2, 2, 1, '#6c4434');
}
function drawStuccoHouse(b, K, C) {
  const x0 = b.tx * T, y0 = b.ty * T, wall = C.walls[b.wall % C.walls.length], roof = C.roofs[b.roof % C.roofs.length], lit = houseLit(b);
  shadowFor(x0, y0, 16, 16);
  if (b.stone) stoneWall(x0 + 1, y0 + 6, 14, 10, C.stone, b.tx); else plaster(x0 + 1, y0 + 6, 14, 10, wall);
  fill(x0 + 1, y0 + 14, 14, 2, rgb(mul(wall, .82)));
  fill(x0 + 6, y0 + 10, 4, 6, '#5a3424'); fill(x0 + 7, y0 + 9, 2, 1, '#5a3424'); fill(x0 + 6, y0 + 10, 1, 1, rgb(wall)); fill(x0 + 9, y0 + 10, 1, 1, rgb(wall)); fill(x0 + 8, y0 + 13, 1, 1, '#d0a050');
  win(x0 + 2, y0 + 9, 2, 3, lit); win(x0 + 12, y0 + 9, 2, 3, lit);
  fill(x0 + 1, y0 + 9, 1, 3, '#3c7a5a'); fill(x0 + 4, y0 + 9, 1, 3, '#3c7a5a'); fill(x0 + 11, y0 + 9, 1, 3, '#3c7a5a'); fill(x0 + 14, y0 + 9, 1, 3, '#3c7a5a');
  fill(x0 + 11, y0 + 12, 4, 1, '#3a3430');
  if (SI.i < 3) { fill(x0 + 11, y0 + 11, 1, 1, '#e04a5a'); fill(x0 + 13, y0 + 11, 1, 1, '#f08ab0'); fill(x0 + 12, y0 + 11, 1, 1, '#4a9a4a'); }
  roofRows(x0, y0 + 2, ROOF_LOW, roof, 'barrel', b.tx);
  fill(x0, y0 + 6, 16, 1, rgb(mul(roof, .55)));
}
function drawFrenchHouse(b, K, C) {
  const x0 = b.tx * T, y0 = b.ty * T, wall = C.walls[b.wall % C.walls.length], roof = C.roofs[b.roof % C.roofs.length], lit = houseLit(b);
  shadowFor(x0, y0, 16, 16);
  if (b.stone) stoneWall(x0 + 1, y0 + 8, 14, 8, C.stone, b.tx); else plaster(x0 + 1, y0 + 8, 14, 8, wall);
  fill(x0 + 1, y0 + 15, 14, 1, '#a8a090');
  fill(x0 + 7, y0 + 11, 3, 5, '#3c5a7a'); fill(x0 + 7, y0 + 11, 3, 1, '#2c4a6a');
  win(x0 + 3, y0 + 10, 2, 3, lit); win(x0 + 12, y0 + 10, 2, 3, lit);
  fill(x0 + 2, y0 + 10, 1, 3, '#4a74a8'); fill(x0 + 5, y0 + 10, 1, 3, '#4a74a8'); fill(x0 + 11, y0 + 10, 1, 3, '#4a74a8'); fill(x0 + 14, y0 + 10, 1, 3, '#4a74a8');
  roofRows(x0, y0 - 2, ROOF_STEEP, roof, 'tile', b.ty);
  fill(x0 + 6, y0 + 2, 4, 4, rgb(wall)); fill(x0 + 7, y0 + 3, 2, 2, lit ? '#ffd27a' : '#4a6078'); fill(x0 + 5, y0 + 1, 6, 1, rgb(mul(roof, .7))); fill(x0 + 6, y0, 4, 1, rgb(mul(roof, .85)));
  if (lit) emissive.push([x0 + 7, y0 + 3, 2, 2]);
  fill(x0 + 12, y0 - 3, 2, 4, '#c8b8a0'); fill(x0 + 12, y0 - 3, 2, 1, '#8a7a6a');
}
function drawDutchHouse(b, K, C) {
  const x0 = b.tx * T, y0 = b.ty * T, wall = C.walls[b.wall % C.walls.length], lit = houseLit(b), roof = C.roofs[b.roof % C.roofs.length];
  shadowFor(x0, y0, 16, 16);
  roofRows(x0, y0, ROOF16, roof, 'tile', b.tx);
  brickWall(x0 + 2, y0 + 6, 12, 10, wall, b.tx);
  for (let k = 0; k < 4; k++) brickWall(x0 + 2 + k * 2, y0 + 4 - k * 2, 12 - k * 4, 2, wall, b.ty + k);
  fill(x0 + 7, y0 - 4, 2, 1, '#f0ece0'); for (let k = 0; k < 4; k++) { fill(x0 + 2 + k * 2, y0 + 4 - k * 2, 2, 1, '#f0ece0'); fill(x0 + 12 - k * 2, y0 + 4 - k * 2, 2, 1, '#f0ece0'); }
  win(x0 + 7, y0 + 2, 2, 2, lit, '#f0ece0');
  win(x0 + 4, y0 + 8, 2, 3, lit, '#f0ece0'); win(x0 + 10, y0 + 8, 2, 3, lit, '#f0ece0');
  fill(x0 + 7, y0 + 11, 3, 5, '#2e5a3a'); fill(x0 + 7, y0 + 11, 3, 1, '#f0ece0'); fill(x0 + 9, y0 + 13, 1, 1, '#d0a050');
  fill(x0 + 2, y0 + 15, 12, 1, rgb(mul(wall, .6)));
}
function drawAdobeHouse(b, K, C) {
  const x0 = b.tx * T, y0 = b.ty * T, wall = C.walls[b.wall % C.walls.length], lit = houseLit(b);
  shadowFor(x0, y0, 16, 16);
  if (b.stone) stoneWall(x0 + 1, y0 + 6, 14, 10, [206, 192, 160], b.tx); else plaster(x0 + 1, y0 + 6, 14, 10, wall);
  fill(x0, y0 + 5, 16, 2, rgb(mul(wall, .86))); fill(x0, y0 + 5, 16, 1, rgb(mix(wall, [255, 255, 255], .2)));
  const band = (b.tx + b.ty) % 3 === 0 ? [178, 52, 44] : (b.tx + b.ty) % 3 === 1 ? [36, 140, 130] : [220, 170, 50];
  fill(x0 + 1, y0 + 8, 14, 1, rgb(band)); for (let k = 2; k < 15; k += 3) fill(x0 + k, y0 + 9, 1, 1, rgb(band));
  for (let k = 2; k < 15; k += 4) fill(x0 + k, y0 + 7, 1, 1, '#6a4a30');
  fill(x0 + 6, y0 + 11, 4, 5, '#3a2a20'); fill(x0 + 6, y0 + 11, 4, 2, rgb(mix(band, [240, 230, 210], .3)));
  win(x0 + 12, y0 + 11, 2, 2, lit);
  fill(x0 + 2, y0 + 4, 3, 2, '#b8a070');
  if (SI.i !== 3) { const ax = x0 + 1, ay = y0 + 16; fill(ax, ay - 3, 1, 3, '#5a9a6a'); fill(ax - 1, ay - 2, 1, 2, '#4a8a5a'); fill(ax + 1, ay - 2, 1, 2, '#4a8a5a'); }
}
const HUT_ROOF = [[7, 3], [6, 5], [5, 7], [4, 9], [3, 11], [2, 13], [1, 15], [1, 15], [2, 13]];
function drawHut(b) {
  const C = CV(kOf(b)), x0 = b.tx * T, y0 = b.ty * T, c = C.european ? [196, 164, 98] : C.roofs[0];
  fill(x0 + 2, y0 + 16, 13, 1, 'rgba(20,30,30,.25)');
  const wall = C.european ? '#bc9e74' : rgb(C.walls[b.wall % C.walls.length]);
  fill(x0 + 3, y0 + 9, 11, 7, wall); fill(x0 + 2, y0 + 10, 13, 5, wall); fill(x0 + 3, y0 + 15, 11, 1, '#8e7454');
  for (let k = 0; k < 4; k++) fill(x0 + 4 + k * 3, y0 + 10, 1, 5, '#a48862');
  fill(x0 + 7, y0 + 11, 3, 5, '#4a3424'); fill(x0 + 7, y0 + 11, 3, 1, '#3a281c');
  fill(x0 + 11, y0 + 11, 2, 2, b.lit ? '#ffd27a' : '#3a4a5c');
  if (b.lit) { emissive.push([x0 + 11, y0 + 11, 2, 2]); lights.push([x0 + 12, y0 + 13, 11, .5]); }
  for (let k = 0; k < HUT_ROOF.length; k++) {
    const [ox, w] = HUT_ROOF[k], col = k === HUT_ROOF.length - 1 ? mul(c, .62) : mul(c, 1.12 - k * .05);
    fill(x0 + ox, y0 + 1 + k, w, 1, rgb(col));
    for (let i = 0; i < w; i++) { const hv = hash2(b.tx * 7 + i, k + b.ty); if (hv > .78) fill(x0 + ox + i, y0 + 1 + k, 1, 1, rgb(mul(col, .8))); }
  }
  fill(x0 + 8, y0 + 1, 1, 1, '#5a4a3a');
}
const STOREY = 6;
function drawHouse(b, time) {
  const K = kOf(b), C = CV(K);
  if (b.roof === 9 || C.style === 'hut') return drawHut(b);
  const n = b.storeys || 1, draw = ({ timber: drawTimberHouse, stucco: drawStuccoHouse, french: drawFrenchHouse, dutch: drawDutchHouse, adobe: drawAdobeHouse })[C.style];
  if (n === 1) return draw(b, K, C);
  // a townhouse: the ground floor with its door, the upper floors stacked above it, the roof on top
  const x0 = b.tx * T, y0 = b.ty * T, up = (n - 1) * STOREY, lit = houseLit(b);
  const wall = C.style === 'timber' ? [236, 223, 192] : C.walls[b.wall % C.walls.length];
  ctx.save(); ctx.translate(0, -up); draw(b, K, C); ctx.restore();
  for (let s = 0; s < n - 1; s++) {
    const y = y0 + 16 - up + s * STOREY;
    if (b.stone) stoneWall(x0 + 1, y, 14, STOREY, C.style === 'timber' ? [176, 172, 162] : C.stone, b.tx + s); else plaster(x0 + 1, y, 14, STOREY, wall);
    if (C.style === 'timber' && !b.stone) { const bm = '#5a3e2c'; fill(x0 + 1, y, 14, 1, bm); fill(x0 + 1, y, 1, STOREY, bm); fill(x0 + 14, y, 1, STOREY, bm); fill(x0 + 7, y, 1, STOREY, bm); }
    else fill(x0 + 1, y, 14, 1, rgb(mul(wall, .78)));   // the string course between floors
    win(x0 + 3, y + 2, 2, 3, lit && (s + b.tx) % 2 === 0); win(x0 + 11, y + 2, 2, 3, lit);
  }
  fill(x0 + 15, y0 + 16 - up, 1, up, 'rgba(20,30,30,.18)');
}

// ---------- other buildings ----------
function drawConstruction(b, time) {
  const K = kOf(b), C = CV(K), x0 = b.tx * T, y0 = b.ty * T, W = b.w * T, H = b.h * T, p = b.progress, wood = '#8a6040';
  fill(x0 + 1, y0 + H - 1, W - 1, 1, 'rgba(20,30,30,.25)');
  if (b.charred) { fill(x0 + 1, y0 + H - 4, W - 2, 3, '#3a3634'); for (let k = 0; k < W - 2; k += 3) fill(x0 + 1 + k, y0 + H - 5 - (k % 2), 2, 1, '#2a2624'); fill(x0 + 3, y0 + H - 8, 1, 4, '#2a2220'); fill(x0 + W - 4, y0 + H - 7, 1, 3, '#2a2220'); }
  else fill(x0 + 1, y0 + H - 3, W - 2, 2, '#a8a49c');
  const ph = Math.round(Math.min(1, p / .3) * (H - 4)), wh = Math.round(clamp((p - .3) / .4, 0, 1) * (H - 8));
  const wc = C.style === 'dutch' ? rgb(C.walls[0]) : C.style === 'timber' ? '#eadbb6' : rgb(C.walls[b.wall % C.walls.length]);
  if (wh) fill(x0 + 1, y0 + H - 2 - wh, W - 2, wh, b.type === 'house' ? wc : rgb(C.stone));
  for (let c = 1; c < W; c += Math.max(4, (W - 2) / 3)) fill(x0 + Math.round(c), y0 + H - 2 - ph, 1, ph, wood);
  if (ph >= H - 4 && H > 8) { fill(x0 + 1, y0 + 4, W - 2, 1, wood); fill(x0 + 1, y0 + 9, W - 2, 1, wood); }
  if (p > .7 && b.w === 2 && C.style !== 'adobe') { const n = Math.round((p - .7) / .3 * 8); if (n > 0) roofRows(x0, y0 + 8 - n, ROOF16.slice(8 - n), C.roofs[0], 'tile', 1); }
  fill(x0 + W, y0 + H - 2, 4, 1, '#a07048'); fill(x0 + W, y0 + H - 3, 4, 1, '#8a6040');
  if (!b.charred && p < .95 && Math.floor(time * 1.5 + b.tx) % 4 === 0) fill(x0 + W + 1, y0 + H - 5, 2, 2, '#c8c0b0');
}
function drawFire(b, time) {
  const x0 = b.tx * T, y0 = b.ty * T, W = b.w * T, n = Math.max(1, Math.round(b.fire * b.w * 3));
  for (let k = 0; k < n; k++) {
    const fx = x0 + 2 + Math.floor(hash2(k, 9) * (W - 4)), hgt = 3 + Math.floor((Math.sin(time * 9 + k * 2) * .5 + .5) * 4 * b.fire);
    fill(fx - 1, y0 + 5 - hgt, 3, hgt - 1, '#e8582a'); fill(fx, y0 + 2 - hgt + 1, 1, hgt, '#ffb43a'); fill(fx, y0 + 2, 1, 2, '#fff0a0');
    emissive.push([fx, y0 + 3 - hgt, 1, hgt, '#ffc050']);
  }
  lights.push([x0 + W / 2, y0 + 2, 18 + 10 * b.fire, .9 * b.fire + .3]);
}
function drawSmithy(b, time) {
  const K = kOf(b), x0 = b.tx * T, y0 = b.ty * T, hr = hour(), working = hr > 7 && hr < 18 && !underAttack(K), az = !CV(K).european;
  fill(x0 + 2, y0 + 16, 15, 1, 'rgba(20,30,30,.25)');
  if (az) plaster(x0 + 1, y0 + 7, 14, 9, [200, 170, 130]); else stoneWall(x0 + 1, y0 + 7, 14, 9, [130, 124, 118], 5);
  fill(x0 + 2, y0 + 10, 6, 6, '#2a2220');
  const gl = working ? (Math.sin(time * 6) * .5 + .5) : 0;
  fill(x0 + 3, y0 + 13, 4, 2, working ? rgb(mix([200, 80, 30], [255, 180, 60], gl)) : '#4a2a20');
  if (working) { emissive.push([x0 + 3, y0 + 13, 4, 2, rgb(mix([230, 110, 40], [255, 200, 90], gl))]); lights.push([x0 + 5, y0 + 13, 14, .7]); }
  fill(x0 + 10, y0 + 9, 3, 2, '#4a6078');
  if (az) { fill(x0, y0 + 5, 16, 2, '#b89a70'); for (let k = 1; k < 16; k += 3) fill(x0 + k, y0 + 7, 1, 1, '#5a3a2a'); }
  else roofRows(x0, y0, ROOF16, [78, 86, 100], 'tile', 9);
  fill(x0 + 3, y0 - 4, 3, 9, '#6e6a66'); fill(x0 + 3, y0 - 4, 3, 1, '#4e4a46');
  fill(x0 + 17, y0 + 13, 4, 2, az ? '#1e1a22' : '#3e3e44'); fill(x0 + 18, y0 + 15, 2, 1, '#2e2e34'); fill(x0 + 17, y0 + 13, 4, 1, az ? '#4a4458' : '#6a6a72');
}
function drawBarracks(b, time) {
  const K = kOf(b), C = CV(K), x0 = b.tx * T, y0 = b.ty * T, hr = hour(), az = !C.european;
  fill(x0 + 2, y0 + 16, 15, 1, 'rgba(20,30,30,.25)');
  const lit = !K.abandoned && dark > .12 && hr > 17 && hr < 23.5;
  if (az) {
    plaster(x0 + 1, y0 + 6, 14, 10, [214, 180, 130]); fill(x0, y0 + 5, 16, 2, '#c09a6a');
    for (let k = 1; k < 15; k += 2) fill(x0 + k, y0 + 8, 1, 1, k % 4 === 1 ? '#e0b040' : '#3a2a20');
    fill(x0 + 6, y0 + 11, 4, 5, '#3a2a20'); win(x0 + 2, y0 + 10, 2, 2, lit); win(x0 + 12, y0 + 10, 2, 2, lit);
  } else {
    if (C.style === 'dutch') brickWall(x0 + 1, y0 + 7, 14, 9, C.walls[0], 3); else if (C.style === 'stucco' || C.style === 'french') plaster(x0 + 1, y0 + 7, 14, 9, C.walls[0]);
    else { fill(x0 + 1, y0 + 7, 14, 9, '#8a6444'); for (let r = 8; r < 16; r += 2) fill(x0 + 1, y0 + r, 14, 1, '#76543a'); }
    fill(x0 + 6, y0 + 11, 4, 5, '#4a3020'); win(x0 + 2, y0 + 9, 2, 2, lit); win(x0 + 12, y0 + 9, 2, 2, lit);
    roofRows(x0, y0, ROOF16, C.roofs[0], 'tile', 3);
  }
  flagPole(x0 - 2, y0 - 6, 22, time, K, 5);
  for (let k = 0; k < 3; k++) { fill(x0 + 17 + k * 2, y0 + 7, 1, 9, '#7a5a3a'); fill(x0 + 17 + k * 2, y0 + 6, 1, 1, az ? '#2a2430' : '#b8bcc4'); }
  fill(x0 + 16, y0 + 12, 7, 1, '#5a4030');
}
const CHAPEL_ROOF = [[5, 10], [4, 11], [4, 11], [3, 12], [3, 12], [2, 13], [2, 13], [2, 13]];
function drawTemple(x0, y0, w, tiers, time, big) {
  const st = [200, 182, 146];
  for (let k = 0; k < tiers; k++) { const ins = k * 2, ty = y0 - k * 3; stoneWall(x0 + ins, ty, w - ins * 2, 3, mul(st, 1 - k * .03), x0 + k); fill(x0 + ins, ty, w - ins * 2, 1, rgb(mix(st, [255, 255, 255], .25))); }
  const cx = x0 + (w >> 1), top = y0 - (tiers - 1) * 3;
  fill(cx - 2, top, 4, tiers * 3, '#c8b898'); for (let k = 0; k < tiers * 3; k += 1) fill(cx - 2, top + k, 4, 1, k % 2 ? '#b0a080' : '#d8c8a8');
  fill(cx - 3, top, 1, tiers * 3, '#8a3a2a'); fill(cx + 2, top, 1, tiers * 3, '#8a3a2a');
  return top;
}
function drawShrine(x, y, c, time, lit) {
  fill(x, y - 5, 6, 5, rgb(c)); fill(x + 2, y - 3, 2, 3, '#2a1a14'); fill(x - 1, y - 7, 8, 2, rgb(mul(c, .75))); fill(x, y - 8, 6, 1, rgb(mix(c, [255, 255, 255], .3)));
  for (let k = 0; k < 6; k += 2) fill(x + k, y - 9, 1, 1, '#f0e0c0');
  if (lit) { emissive.push([x + 2, y - 3, 2, 2, '#ff9a3a']); lights.push([x + 3, y - 2, 14, .6]); }
}
function drawChapel(b, time) {
  const K = kOf(b), C = CV(K), x0 = b.tx * T, y0 = b.ty * T, hr = hour(), lit = !K.abandoned && dark > .1 && (hr > 17 || hr < 6.5);
  fill(x0 + 1, y0 + 16, 16, 1, 'rgba(20,30,30,.25)');
  if (C.dress === 'meso') { const top = drawTemple(x0, y0 + 13, 16, 4, time); drawShrine(x0 + 5, top, [190, 50, 40], time, lit); return; }
  if (!C.european) { drawHut({ tx: b.tx, ty: b.ty, k: b.k, wall: 0, lit }); fill(x0 + 14, y0 - 4, 1, 18, '#6a4a30'); fill(x0 + 13, y0 - 4, 3, 2, rgb(K.banner)); fill(x0 + 13, y0 - 1, 3, 1, rgb(CIV[K.civ].banner2)); if (lit) { emissive.push([x0 + 14, y0 - 5, 1, 1, '#ffb050']); lights.push([x0 + 14, y0 - 4, 12, .5]); } return; }
  if (C.style === 'stucco') {
    plaster(x0 + 2, y0 + 7, 13, 9, [244, 238, 224]); roofRows(x0, y0 + 3, [[2, 12], [1, 14], [1, 14], [0, 16]], C.roofs[0], 'barrel', 4);
    plaster(x0 + 3, y0 - 2, 8, 18, [248, 244, 232]);
    fill(x0 + 4, y0 - 4, 6, 2, '#f8f4e8'); fill(x0 + 5, y0 - 5, 4, 1, '#f8f4e8'); fill(x0 + 6, y0 - 7, 2, 2, '#f8f4e8'); fill(x0 + 6, y0 - 9, 1, 2, '#c8a040'); fill(x0 + 5, y0 - 8, 3, 1, '#c8a040');
    fill(x0 + 5, y0 - 1, 2, 3, '#2a2a30'); fill(x0 + 5, y0 + 1, 2, 1, '#c8a040'); fill(x0 + 8, y0, 2, 2, '#2a2a30');
    fill(x0 + 5, y0 + 10, 4, 6, '#5a3424'); fill(x0 + 6, y0 + 9, 2, 1, '#5a3424');
    win(x0 + 12, y0 + 9, 1, 3, lit); win(x0 + 6, y0 + 4, 2, 2, lit);
    return;
  }
  const wall = C.style === 'dutch' ? [168, 92, 70] : C.style === 'french' ? [226, 220, 206] : [196, 190, 176];
  (C.style === 'dutch' ? brickWall : stoneWall)(x0 + 3, y0 + 7, 12, 9, wall, 11);
  const glass = ['#c04040', '#3060c0', '#e0c040', '#40a060'];
  for (let k = 0; k < 4; k++) fill(x0 + 9 + (k % 2), y0 + 9 + (k >> 1), 1, 1, lit ? glass[k] : rgb(mul([60, 70, 100], .8 + k * .05)));
  win(x0 + 13, y0 + 9, 1, 3, lit); if (lit) { emissive.push([x0 + 9, y0 + 9, 2, 2, '#ffb070']); lights.push([x0 + 10, y0 + 11, 14, .55]); }
  roofRows(x0, y0, CHAPEL_ROOF, [70, 78, 96], 'tile', 4);
  (C.style === 'dutch' ? brickWall : stoneWall)(x0, y0 - 2, 6, 18, mul(wall, .95), 21);
  fill(x0 + 2, y0 + 11, 2, 5, '#5a3a28'); fill(x0 + 2, y0 + 10, 2, 1, '#5a3a28');
  fill(x0 + 1, y0 + 1, 4, 3, '#2a2a30'); fill(x0 + 2, y0 + 2, 2, 2, '#d0a840');
  for (let k = 0; k < 6; k++) { const w = 1 + Math.floor(k / 2) * 2; fill(x0 + 3 - Math.floor(k / 2), y0 - 8 + k, w, 1, rgb(mul([70, 78, 96], 1.1 - k * .05))); }
  fill(x0 + 3, y0 - 10, 1, 2, '#d0a840');
}
function drawMill(b, time) {
  const K = kOf(b), x0 = b.tx * T, y0 = b.ty * T;
  fill(x0 + 3, y0 + 16, 12, 1, 'rgba(20,30,30,.25)');
  if (!CV(K).european) {
    for (let k = 0; k < 3; k++) { const gx = x0 + 1 + k * 5, gy = y0 + 9 + (k % 2) * 2; fill(gx, gy, 5, 5, '#c8a878'); fill(gx, gy + 4, 5, 1, '#9a7a54'); fill(gx + 1, gy - 1, 3, 1, '#d8c070'); fill(gx + 2, gy - 2, 1, 1, '#c8a050'); fill(gx, gy, 5, 1, '#d8b888'); }
    fill(x0 + 2, y0 + 15, 12, 1, '#7a5a3a'); return;
  }
  const dutch = K.civ === 'dutch', body = dutch ? [96, 80, 66] : [200, 192, 172];
  for (let r = 0; r < 14; r++) { const hw = 3 + Math.floor(r / 4); fill(x0 + 8 - hw, y0 + 2 + r, hw * 2, 1, rgb(r % 3 === 0 ? mul(body, .9) : body)); fill(x0 + 8 + hw - 1, y0 + 2 + r, 1, 1, rgb(mul(body, .8))); }
  fill(x0 + 7, y0 + 12, 2, 4, '#5a3a28'); fill(x0 + 7, y0 + 7, 2, 2, '#4a6078');
  const capW = [4, 6, 6, 4]; for (let k = 0; k < 4; k++) fill(x0 + 8 - capW[k] / 2, y0 - 2 + k, capW[k], 1, rgb(mul(dutch ? [80, 90, 100] : [150, 66, 54], 1.1 - k * .08)));
  const cx = x0 + 8, cy = y0 + 1, ang = time * (.6 + overcast() * 1.4);
  for (let k = 0; k < 4; k++) {
    const a = ang + k * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
    for (let r = 1; r <= 10; r++) { fill(Math.round(cx + ca * r), Math.round(cy + sa * r * .9), 1, 1, '#6a4a30'); if (r > 3) fill(Math.round(cx + ca * r - sa * 2), Math.round(cy + sa * r * .9 + ca * 1.8), 1, 1, '#e8e0cc'); }
  }
  fill(cx, cy, 1, 1, '#3a2a20');
}
function drawCollege(b, time) {
  const K = kOf(b), C = CV(K), x0 = b.tx * T, y0 = b.ty * T, hr = hour(), lit = !K.abandoned && dark > .1 && (hr > 16.5 || hr < 6);
  fill(x0 + 1, y0 + 16, 16, 1, 'rgba(20,30,30,.25)');
  if (!CV(K).european) {
    plaster(x0, y0 + 6, 16, 10, [222, 196, 150]); fill(x0 - 1, y0 + 4, 18, 2, '#c8a878');
    for (let k = 0; k < 16; k += 2) { fill(x0 + k, y0 + 7 + (k % 4 ? 0 : 1), 1, 1, '#2a8a80'); fill(x0 + k + 1, y0 + 8 - (k % 4 ? 0 : 1), 1, 1, '#b23a2a'); }
    for (let k = 1; k < 16; k += 4) fill(x0 + k, y0 + 10, 2, 6, '#9a7a54');
    fill(x0 + 6, y0 + 11, 4, 5, '#3a2a20'); win(x0 + 12, y0 + 11, 2, 2, lit); win(x0 + 2, y0 + 11, 2, 2, lit); return;
  }
  const wall = C.style === 'dutch' ? C.walls[0] : C.style === 'timber' ? [190, 184, 172] : [236, 230, 214];
  (C.style === 'dutch' ? brickWall : C.style === 'timber' ? stoneWall : plaster)(x0, y0 + 6, 16, 10, wall, 7);
  for (let k = 1; k < 16; k += 3) fill(x0 + k, y0 + 7, 1, 8, rgb(mix(wall, [255, 255, 255], .35)));
  fill(x0 - 1, y0 + 5, 18, 1, rgb(mul(wall, .8))); fill(x0, y0 + 4, 16, 1, rgb(mix(wall, [255, 255, 255], .2)));
  for (let k = 2; k < 15; k += 3) win(x0 + k, y0 + 8, 1, 3, lit);
  fill(x0 + 7, y0 + 12, 2, 4, '#4a3424');
  for (let r = 0; r < 5; r++) { const hw = [2, 3, 4, 4, 4][r]; fill(x0 + 8 - hw, y0 - 1 + r, hw * 2, 1, rgb(mul([90, 120, 110], 1.15 - r * .06))); }
  fill(x0 + 7, y0 - 3, 2, 2, '#d0a840'); fill(x0 + 8, y0 - 5, 1, 2, '#d0a840');
}
function drawDock(b, time) {
  const K = kOf(b), x0 = b.tx * T, y0 = b.ty * T, [dx, dy] = b.dir || [0, 1], az = !CV(K).european;
  const plank = '#9a7450', plankD = '#7a5434', post = '#5a3e28';
  // pier out into the water
  const px = x0 + 8 + dx * 12, py = y0 + 8 + dy * 12;
  if (dx) { const x1 = dx > 0 ? x0 + 16 : x0 - 28; for (let k = 0; k < 28; k++) { fill(x1 + k, y0 + 9, 1, 4, k % 3 ? plank : plankD); } for (let k = 0; k < 28; k += 6) { fill(x1 + k, y0 + 13, 1, 2, post); } }
  else { const y1 = dy > 0 ? y0 + 16 : y0 - 28; for (let k = 0; k < 28; k++) fill(x0 + 6, y1 + k, 4, 1, k % 3 ? plank : plankD); for (let k = 0; k < 28; k += 6) fill(x0 + 5, y1 + k, 1, 2, post); }
  fill(x0 + 1, y0 + 15, 15, 1, 'rgba(20,30,30,.25)');
  if (az) { plaster(x0 + 2, y0 + 8, 12, 7, [200, 170, 126]); roofRows(x0, y0 + 2, [[3, 10], [2, 12], [1, 14], [0, 16], [0, 16], [0, 16]], [196, 164, 98], 'thatch', 2); }
  else { fill(x0 + 2, y0 + 8, 12, 7, '#8a6444'); for (let r = 9; r < 15; r += 2) fill(x0 + 2, y0 + r, 12, 1, '#76543a'); fill(x0 + 6, y0 + 10, 4, 5, '#3a281c'); roofRows(x0, y0 + 2, [[3, 10], [2, 12], [1, 14], [0, 16], [0, 16], [0, 16]], [120, 96, 70], 'tile', 2); }
  fill(x0 + 13, y0 + 12, 3, 3, '#7a5232'); fill(x0 + 13, y0 + 12, 3, 1, '#9a7048');
  fill(x0, y0 + 13, 2, 2, '#6a4a30');
  if (b.ship) {
    const bs = dockBerths(b).filter(q => Math.max(Math.abs(q[2] - b.tx), Math.abs(q[3] - b.ty)) <= 5), be = bs[bs.length - 1] || [px, py], X = Math.round(be[0]), Y = Math.round(be[1]), p = b.ship.progress, len = b.ship.type === 'warship' ? 22 : b.ship.type === 'merchant' ? 18 : 11;
    fill(X - (len >> 1), Y + 2, len, 1, '#6a4428');
    const ribs = Math.ceil(p * len / 2);
    for (let k = 0; k < ribs; k++) fill(X - (len >> 1) + k * 2, Y - 2, 1, 4, '#8a5c34');
    if (p > .5) fill(X - (len >> 1), Y, Math.round(len * (p - .5) * 2), 2, '#7a5236');
    if (p > .8) fill(X, Y - 10, 1, 10, '#5e3e28');
  }
}
// a workshop: a stout house with a striped awning in the colour of its wares, a hanging sign, and a smoking chimney where fire is used
function drawWorkshop(b, time) {
  const K = kOf(b), C = CV(K), x0 = b.tx * T, y0 = b.ty * T, hr = hour(), working = hr > 7 && hr < 18 && !underAttack(K), az = !C.european;
  const ind = INDUSTRY[b.make] || INDUSTRY.weaver, col = WARE_COL[ind.out] || [246, 200, 60], hot = ['ironworks', 'gunsmith', 'brewery', 'distillery', 'mint'].includes(b.make);
  fill(x0 + 1, y0 + 16, 16, 1, 'rgba(20,30,30,.25)');
  if (az) plaster(x0 + 1, y0 + 6, 14, 10, C.walls[0]); else if (C.style === 'dutch') brickWall(x0 + 1, y0 + 6, 14, 10, C.walls[0], 3); else plaster(x0 + 1, y0 + 6, 14, 10, C.walls[b.tx % C.walls.length]);
  // wide workshop door, lit from inside when at work
  fill(x0 + 3, y0 + 10, 5, 6, working ? '#5a3a22' : '#2e2420'); fill(x0 + 3, y0 + 10, 5, 1, '#3a2a1c');
  if (working && hot) { const gl = Math.sin(time * 5 + b.tx) * .5 + .5; fill(x0 + 4, y0 + 13, 3, 2, rgb(mix([210, 90, 30], [255, 190, 70], gl))); emissive.push([x0 + 4, y0 + 13, 3, 2, rgb(mix([230, 110, 40], [255, 200, 90], gl))]); lights.push([x0 + 5, y0 + 13, 12, .6]); }
  fill(x0 + 10, y0 + 9, 3, 3, hr > 18 || hr < 6 ? '#f0c060' : '#4a6078');
  // roof
  if (az) { fill(x0, y0 + 4, 16, 2, rgb(C.roofs[0])); for (let k = 1; k < 16; k += 3) fill(x0 + k, y0 + 6, 1, 1, '#5a3a2a'); }
  else roofRows(x0, y0, ROOF16, C.roofs[b.ty % C.roofs.length], 'tile', 9);
  // striped awning over the door
  for (let i = 0; i < 8; i++) fill(x0 + 2 + i, y0 + 8, 1, 2, i % 2 ? '#f2ead8' : rgb(col));
  fill(x0 + 2, y0 + 10, 8, 1, rgb(mul(col, .65)));
  // the hanging sign with its ware
  fill(x0 + 14, y0 + 8, 4, 1, '#4a3a2c'); fill(x0 + 15, y0 + 9, 3, 3, '#d8c8a0'); fill(x0 + 16, y0 + 10, 1, 1, rgb(col));
  if (ind.out === 'books') { fill(x0 + 15, y0 + 10, 3, 1, rgb(col)); }
  if (ind.out === 'coin') { fill(x0 + 15, y0 + 10, 3, 1, '#f4d050'); }
  // goods stacked outside
  if (working) { fill(x0 + 11, y0 + 14, 2, 2, rgb(col)); fill(x0 + 13, y0 + 15, 2, 1, rgb(mul(col, .8))); }
  if (hot) { fill(x0 + 11, y0 - 3, 3, 8, '#6e6a66'); fill(x0 + 11, y0 - 3, 3, 1, '#4e4a46'); if (working && Math.random() < .12) spawnP('puff', x0 + 12.5, y0 - 4, R(-3, 3), R(-12, -6), R(1.2, 2.2), [170, 166, 160]); }
}
// a frontier fort: a stone star fort with bastions and guns for the Europeans and the Ottomans, a timber stockade for other peoples
function drawFort(b, time) {
  const K = kOf(b), C = CV(K), x0 = b.tx * T, y0 = b.ty * T, hurt = b.hp < BT.fort.hp * .45;
  fill(x0 - 3, y0 + 23, 31, 2, 'rgba(20,30,30,.28)');
  if (C.european || K.civ === 'ottoman') {
    const st = C.stone || [168, 160, 148], lt = rgb(mix(st, [255, 255, 255], .25)), dk = rgb(mul(st, .7)), md = rgb(st);
    // the glacis: a sloping earthen apron
    fill(x0 - 3, y0 + 4, 31, 19, '#7c8a52'); fill(x0 - 1, y0 + 2, 27, 23, '#7c8a52'); fill(x0 - 3, y0 + 20, 31, 3, '#68764a');
    // curtain walls and four arrowhead bastions
    fill(x0 + 2, y0 + 5, 20, 15, md); fill(x0 + 2, y0 + 5, 20, 2, lt); fill(x0 + 2, y0 + 18, 20, 2, dk);
    for (const [bx, by] of [[x0 - 1, y0 + 2], [x0 + 19, y0 + 2], [x0 - 1, y0 + 15], [x0 + 19, y0 + 15]]) {
      fill(bx + 1, by, 4, 1, lt); fill(bx, by + 1, 6, 4, md); fill(bx + 1, by + 5, 4, 1, md); fill(bx + 2, by + 6, 2, 1, dk); fill(bx, by + 4, 6, 1, dk);
      fill(bx + 2, by + 2, 2, 1, '#2a2a2e');  // a gun port
      if (has(K, 'gun')) { const out = bx < x0 + 8 ? -3 : 6; fill(bx + out, by + 2, 3, 1, '#3a3632'); fill(bx + out + (out < 0 ? 0 : 2), by + 2, 1, 1, '#1a1816'); } // a cannon run out
    }
    // the parade ground, a barracks and the gate
    fill(x0 + 5, y0 + 8, 14, 9, '#a89878'); fill(x0 + 6, y0 + 9, 6, 4, rgb(C.roofs[0])); fill(x0 + 6, y0 + 13, 6, 2, rgb(C.walls[0]));
    fill(x0 + 10, y0 + 18, 4, 2, '#3a2a1c');
    if (hurt) { fill(x0 + 15, y0 + 5, 3, 3, '#4a463e'); fill(x0 + 3, y0 + 12, 2, 4, '#4a463e'); fill(x0 + 20, y0 + 9, 2, 2, '#4a463e'); }
    flagPole(x0 + 16, y0 - 5, 13, time, K, 6);
  } else {
    const wood = '#8a6440', dk = '#5e4028';
    fill(x0 + 1, y0 + 8, 22, 14, '#9a8a60');
    for (let x = 0; x < 24; x += 2) { const h = 9 + ((x * 7) % 3); fill(x0 + x, y0 + 22 - h, 1, h, wood); fill(x0 + x + 1, y0 + 22 - h, 1, h, dk); fill(x0 + x, y0 + 21 - h, 1, 1, '#b08858'); }
    for (let y = 6; y < 20; y += 2) { fill(x0, y0 + y, 1, 2, wood); fill(x0 + 23, y0 + y, 1, 2, dk); }
    fill(x0 + 9, y0 + 15, 6, 7, '#3a2a1c');
    plaster(x0 + 7, y0 + 5, 10, 6, C.walls[0]); fill(x0 + 6, y0 + 3, 12, 3, rgb(C.roofs[0]));
    if (hurt) { fill(x0 + 4, y0 + 12, 3, 8, '#9a8a60'); fill(x0 + 17, y0 + 14, 2, 6, '#9a8a60'); }
    flagPole(x0 + 18, y0 - 6, 12, time, K, 5);
  }
  if (b.sieged && Math.random() < .08) spawnP('puff', x0 + R(0, 24), y0 + R(4, 20), R(-6, 6), R(-10, 0), R(.5, 1), [190, 180, 160]);
}
function drawTower(b, time) {
  const K = kOf(b), x0 = b.tx * T, y0 = b.ty * T, wood = '#7a5638', dk = '#5a3e28', alarm = underAttack(K);
  fill(x0, y0 + 8, 10, 1, 'rgba(20,30,30,.25)');
  if (has(K, 'fort') && CV(K).european) {
    stoneWall(x0, y0 - 8, 8, 16, CV(K).stone, b.tx); fill(x0 - 1, y0 - 10, 10, 2, rgb(mul(CV(K).stone, .9)));
    for (let k = 0; k < 10; k += 3) fill(x0 - 1 + k, y0 - 12, 2, 2, rgb(mul(CV(K).stone, .85)));
    fill(x0 + 3, y0 - 4, 2, 2, '#2a2a30'); fill(x0 + 7, y0 - 8, 3, 1, '#2a2a2e');
    flagPole(x0 + 4, y0 - 19, 8, time, K, 4);
  } else {
    if (!CV(K).european) plaster(x0, y0 + 3, 8, 5, CV(K).walls[0]); else stoneWall(x0, y0 + 3, 8, 5, [150, 146, 138], b.tx);
    fill(x0 + 1, y0 - 10, 1, 13, wood); fill(x0 + 6, y0 - 10, 1, 13, dk);
    for (let k = 0; k < 6; k++) { fill(x0 + 1 + k, y0 - 9 + k * 2, 1, 1, dk); fill(x0 + 6 - k, y0 - 9 + k * 2, 1, 1, wood); }
    fill(x0 - 1, y0 - 12, 10, 2, '#8a6444'); fill(x0 - 1, y0 - 14, 1, 2, wood); fill(x0 + 8, y0 - 14, 1, 2, wood); fill(x0 - 1, y0 - 14, 10, 1, wood);
    const rc = !CV(K).european ? [190, 160, 90] : CV(K).roofs[0];
    for (let k = 0; k < 6; k++) fill(x0 + 4 - k, y0 - 20 + k, 1 + k * 2, 1, rgb(mul(rc, 1.1 - k * .06)));
    if (!alarm) flagPole(x0 + 4, y0 - 24, 4, time, K, 3);
  }
  if (alarm) { fill(x0 + 3, y0 - 17, 3, 3, '#e2b88a'); fill(x0 + 3, y0 - 18, 3, 1, '#3a3a40'); }
  if (dark > .3) { emissive.push([x0 + 4, y0 - 12, 1, 1, '#ffb050']); lights.push([x0 + 4, y0 - 12, 10, .5]); }
}
function drawMarket(b, time) {
  const K = kOf(b), x0 = b.tx * T, y0 = b.ty * T, hr = hour(), open = hr > 7 && hr < 18 && !underAttack(K);
  const cols = !CV(K).european ? [[30, 150, 140], [214, 80, 50], [226, 180, 50], [150, 60, 130]] : [[196, 60, 56], [60, 96, 170], [214, 170, 60], [70, 140, 80]];
  fill(x0 + 1, y0 + 15, 16, 1, 'rgba(20,30,30,.22)');
  for (let k = 0; k < 2; k++) {
    const sx = x0 + 1 + k * 8, sy = y0 + 3 + k * 4, c = cols[(b.tx + b.ty + k) % 4];
    fill(sx, sy + 1, 1, 7, '#5a4030'); fill(sx + 6, sy + 1, 1, 7, '#5a4030');
    fill(sx, sy + 5, 7, 3, '#8a6040'); fill(sx, sy + 5, 7, 1, '#a87a50');
    for (let i = -1; i < 8; i++) fill(sx + i, sy, 1, 2, i % 2 ? '#f2ead8' : rgb(c));
    fill(sx - 1, sy + 2, 9, 1, rgb(mul(c, .7)));
    if (open) { fill(sx + 1, sy + 4, 2, 1, '#e2c060'); fill(sx + 4, sy + 4, 2, 1, k ? '#c04a3a' : '#7ab04c'); fill(sx + 3, sy + 4, 1, 1, '#d88a40'); }
  }
  fill(x0 + 12, y0 + 4, 3, 3, '#7a5232'); fill(x0 + 12, y0 + 4, 3, 1, '#9a7048');
  fill(x0 + 1, y0 + 12, 2, 3, '#7a5232'); fill(x0 + 1, y0 + 12, 2, 1, '#9a7048');
}
function drawWell(b) {
  const x0 = b.tx * T, y0 = b.ty * T;
  fill(x0, y0 + 8, 9, 1, 'rgba(20,30,30,.22)');
  stoneWall(x0 + 1, y0 + 3, 7, 5, [160, 154, 144], b.tx);
  fill(x0 + 2, y0 + 3, 5, 1, '#24384a');
  fill(x0 + 1, y0 - 4, 1, 7, '#5a4030'); fill(x0 + 7, y0 - 4, 1, 7, '#5a4030');
  fill(x0 + 2, y0 - 2, 5, 1, '#6a4a30'); fill(x0 + 4, y0 - 1, 1, 3, '#b0a890'); fill(x0 + 4, y0 + 1, 2, 2, '#7a5a3a');
  const rc = CV(kOf(b)).roofs[0]; fill(x0, y0 - 5, 9, 1, rgb(mul(rc, .8))); fill(x0 + 1, y0 - 6, 7, 1, rgb(rc)); fill(x0 + 3, y0 - 7, 3, 1, rgb(rc));
}
// ---------- the far view: when zoomed all the way out, details are too small to see change frame to frame,
// so buildings are drawn into sprites refreshed a couple of times a second, and trees into one image per map chunk
const farView = () => SCALE <= 1;
function drawBuildingFar(b, time) {
  if (b.progress < 1 || b.fire > 0) return drawBuilding(b, time);
  const now = performance.now();
  if (!b.spr || now - b.sprAt > 500 + (b.id % 9) * 40) {
    const w = b.w * T + 32, h = b.h * T + 56;
    if (!b.spr) { b.spr = document.createElement('canvas'); b.spr.width = w; b.spr.height = h; }
    const g = b.spr.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.translate(16 - b.tx * T, 48 - b.ty * T);
    const main = ctx; ctx = g; try { drawBuilding(b, time); } finally { ctx = main; }
    b.sprAt = now;
  }
  ctx.drawImage(b.spr, b.tx * T - 16, b.ty * T - 48);
}
const treeLayers = new Map(); let treeLayerBudget = 0;
function drawTreeLayers(ix, iy, m, time) {
  const g = treeCells(), C = TG * T, c0 = Math.floor((ix - m) / C), c1 = Math.floor((ix + VW + m) / C), r0 = Math.floor((iy - m) / C), r1 = Math.floor((iy + VH + m + 30) / C);
  const look = SI.i + ':' + foliage({ kind: 'oak', v: 0, r: .3 }).base.join(), now = performance.now(); treeLayerBudget = 6;
  for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) {
    const key = cy * 4096 + cx, cell = g.get(key); if (!cell || !cell.length) continue;
    let L = treeLayers.get(key);
    const stale = !L || L.n !== cell.length || L.look !== look || now - L.at > 9000 + (key % 13) * 300;
    if (stale && (treeLayerBudget-- > 0 || !L)) {
      if (!L) { L = { cv: document.createElement('canvas') }; L.cv.width = C + 32; L.cv.height = C + 40; treeLayers.set(key, L); }
      const lg = L.cv.getContext('2d'); lg.setTransform(1, 0, 0, 1, 0, 0); lg.clearRect(0, 0, C + 32, C + 40); lg.translate(16 - cx * C, 34 - cy * C);
      const main = ctx; ctx = lg; try { for (const t of cell.slice().sort((a, b) => a.ty - b.ty)) drawTree(t, time); } finally { ctx = main; }
      L.n = cell.length; L.look = look; L.at = now;
    }
    ctx.drawImage(L.cv, cx * C - 16, cy * C - 34);
  }
}
function drawBuilding(b, time) {
  if (b.progress < 1) { drawConstruction(b, time); if (b.fire > 0) drawFire(b, time); return; }
  ({ house: drawHouse, smithy: drawSmithy, barracks: drawBarracks, chapel: drawChapel, mill: drawMill, tower: drawTower, market: drawMarket, well: drawWell, college: drawCollege, dock: drawDock, fort: drawFort, fortress: drawFortress, workshop: drawWorkshop })[b.type](b, time);
  if (b.fire > 0) drawFire(b, time);
}

// ---------- keeps ----------
function drawKeep(K, time) {
  const k = keepRect(K), x0 = k.tx * T, y0 = k.ty * T, hr = hour(), lit = !K.abandoned && dark > .12 && (hr > 16 || hr < 7), C = CV(K);
  fill(x0 + 1, y0 + 24, 24, 2, 'rgba(20,30,30,.25)');
  switch (C.keep) {
    case 'castle': {
      stoneWall(x0 + 7, y0 - 8, 10, 20, [150, 146, 140], 3); for (let c = 0; c < 10; c += 2) fill(x0 + 7 + c, y0 - 10, 1, 2, '#96928c'); fill(x0 + 7, y0 - 9, 10, 1, '#96928c');
      win(x0 + 11, y0 - 4, 2, 3, lit); flagPole(x0 + 12, y0 - 18, 9, time, K, 7);
      stoneWall(x0 + 2, y0 + 10, 20, 14, [170, 166, 158], 7); for (let c = 0; c < 20; c += 3) fill(x0 + 2 + c, y0 + 8, 2, 2, '#aaa69e');
      for (const tx of [x0, x0 + 18]) { stoneWall(tx, y0 + 4, 6, 20, [158, 154, 146], tx); fill(tx + 2, y0 + 10, 1, 3, '#2a2a30'); for (let r = 0; r < 7; r++) { const w = 1 + r; fill(tx + 3 - Math.ceil(w / 2), y0 - 3 + r, w + 1, 1, rgb(mul([84, 96, 116], 1.05 - r * .05))); } }
      fill(x0 + 9, y0 + 16, 6, 8, '#2a221c'); fill(x0 + 10, y0 + 15, 4, 1, '#2a221c'); for (let c = 0; c < 6; c += 2) fill(x0 + 9 + c, y0 + 16, 1, 8, '#5a5a60');
      fill(x0 + 4, y0 + 13, 3, 6, rgb(K.banner)); fill(x0 + 18, y0 + 13, 3, 6, rgb(K.banner));
      break;
    }
    case 'fort': {
      const st = C.stone;
      stoneWall(x0 + 1, y0 + 10, 22, 14, st, 9); fill(x0 + 1, y0 + 9, 22, 2, rgb(mix(st, [255, 255, 255], .2)));
      for (const bx of [x0 - 2, x0 + 20]) { for (let r = 0; r < 12; r++) { const w = 6 - Math.abs(r - 6) * .5; fill(bx + 3 - Math.round(w / 2), y0 + 11 + r, Math.round(w), 1, rgb(mul(st, .95 - (r % 3 === 0 ? .08 : 0)))); } fill(bx + 1, y0 + 7, 4, 4, rgb(mix(st, [255, 255, 255], .3))); fill(bx + 2, y0 + 6, 2, 1, rgb(mix(st, [255, 255, 255], .4))); fill(bx + 2, y0 + 8, 2, 2, '#3a3030'); }
      plaster(x0 + 8, y0 - 6, 8, 16, mix(st, [255, 255, 255], .2)); fill(x0 + 7, y0 - 7, 10, 2, rgb(mul(st, .9))); for (let c = 0; c < 10; c += 3) fill(x0 + 7 + c, y0 - 9, 2, 2, rgb(mul(st, .9)));
      win(x0 + 11, y0 - 2, 2, 3, lit); flagPole(x0 + 12, y0 - 18, 9, time, K, 7);
      for (const cx of [x0 + 4, x0 + 17]) { fill(cx, y0 + 12, 3, 1, '#2a2a2e'); fill(cx + 3, y0 + 12, 1, 1, '#1a1a1e'); }
      fill(x0 + 9, y0 + 16, 6, 8, '#3a2a1c'); fill(x0 + 10, y0 + 15, 4, 1, '#3a2a1c'); fill(x0 + 9, y0 + 15, 6, 1, rgb(mix(st, [255, 255, 255], .3)));
      fill(x0 + 11, y0 + 12, 2, 2, '#c4202a'); fill(x0 + 11, y0 + 13, 2, 1, '#f4c428');
      break;
    }
    case 'chateau': {
      const w = [242, 238, 228], sl = [70, 82, 108];
      plaster(x0 + 3, y0 + 6, 18, 18, w); roofRows(x0 + 2, y0 - 4, [[5, 10], [4, 12], [3, 14], [2, 16], [2, 16], [1, 18], [1, 18], [0, 20], [0, 20], [0, 20]], sl, 'tile', 5);
      for (let k = 6; k < 18; k += 5) { fill(x0 + k, y0 - 1, 3, 3, rgb(w)); fill(x0 + k + 1, y0, 1, 2, lit ? '#ffd27a' : '#4a6078'); }
      for (let r = 0; r < 2; r++) for (let k = 5; k < 21; k += 4) win(x0 + k, y0 + 9 + r * 6, 2, 3, lit);
      for (const tx of [x0, x0 + 19]) { plaster(tx, y0 + 4, 6, 20, w); for (let r = 0; r < 9; r++) { const ww = 1 + Math.floor(r * .7); fill(tx + 3 - ww, y0 - 6 + r, ww * 2, 1, rgb(mul(sl, 1.1 - r * .05))); } fill(tx + 3, y0 - 8, 1, 2, '#d0a840'); win(tx + 2, y0 + 10, 2, 3, lit); }
      fill(x0 + 10, y0 + 18, 4, 6, '#3c5a7a'); fill(x0 + 10, y0 + 18, 4, 1, '#d0a840');
      flagPole(x0 + 12, y0 - 14, 9, time, K, 7);
      break;
    }
    case 'brickfort': {
      const br = C.stone;
      brickWall(x0 + 1, y0 + 10, 22, 14, br, 3); fill(x0 + 1, y0 + 9, 22, 1, '#f0ece0'); for (let c = 0; c < 22; c += 3) fill(x0 + 1 + c, y0 + 7, 2, 2, rgb(mul(br, .95)));
      brickWall(x0 + 6, y0 - 2, 12, 12, br, 7); for (let k = 0; k < 4; k++) { brickWall(x0 + 6 + k * 2, y0 - 4 - k * 2, 12 - k * 4, 2, br, k); fill(x0 + 6 + k * 2, y0 - 4 - k * 2, 2, 1, '#f0ece0'); fill(x0 + 16 - k * 2, y0 - 4 - k * 2, 2, 1, '#f0ece0'); }
      win(x0 + 9, y0 + 1, 2, 3, lit, '#f0ece0'); win(x0 + 13, y0 + 1, 2, 3, lit, '#f0ece0'); win(x0 + 11, y0 - 7, 2, 2, lit, '#f0ece0');
      flagPole(x0 + 12, y0 - 20, 8, time, K, 7);
      fill(x0 + 9, y0 + 16, 6, 8, '#2e5a3a'); fill(x0 + 9, y0 + 15, 6, 1, '#f0ece0');
      for (const tx of [x0 - 1, x0 + 20]) { brickWall(tx, y0 + 6, 5, 18, mul(br, .95), tx); fill(tx, y0 + 5, 5, 1, '#f0ece0'); }
      break;
    }
    case 'palisade': {
      const bark = [120, 92, 62];
      for (let r = 0; r < 12; r++) { const w = 18 - Math.max(0, 4 - r) * 2; fill(x0 + 12 - (w >> 1), y0 + 4 + r, w, 1, rgb(mul(bark, 1.08 - r * .02 - (r % 3 === 0 ? .06 : 0)))); }
      fill(x0 + 4, y0 + 15, 16, 2, rgb(mul(bark, .7))); fill(x0 + 11, y0 + 11, 3, 6, '#2a1c14');
      if (lit) { emissive.push([x0 + 11, y0 + 12, 3, 4, '#ff9a3a']); lights.push([x0 + 12, y0 + 15, 16, .7]); }
      for (let k = 0; k <= 24; k += 2) { if (k >= 10 && k <= 14) continue; const hgt = 8 + (k % 4 ? 0 : 1); fill(x0 + k, y0 + 24 - hgt, 1, hgt, '#7a5a3a'); fill(x0 + k, y0 + 23 - hgt, 1, 1, '#9a7a52'); }
      fill(x0, y0 + 19, 25, 1, '#5a4028');
      flagPole(x0 + 21, y0 - 4, 14, time, K, 5);
      break;
    }
    case 'palace': {
      const st = C.stone, lt = mix(st, [255, 240, 210], .18);
      plaster(x0 + 1, y0 + 11, 22, 13, st); fill(x0 + 1, y0 + 10, 22, 1, rgb(lt));
      for (let k = 2; k < 22; k += 4) fill(x0 + 1 + k, y0 + 8, 2, 2, rgb(lt));
      plaster(x0 + 7, y0 - 2, 10, 13, mul(st, 1.04)); for (let k = 0; k < 3; k++) fill(x0 + 8 + k * 3, y0 - 5, 2, 3, rgb(lt));
      for (const [px, py] of [[x0 + 6, y0 + 1], [x0 + 17, y0 + 3], [x0 + 6, y0 + 6], [x0 + 17, y0 - 1], [x0, y0 + 14], [x0 + 23, y0 + 16]]) fill(px, py, 1, 1, '#5a3a22');
      for (const tx of [x0 - 1, x0 + 20]) { plaster(tx, y0 + 5, 5, 19, mul(st, .96)); for (let r = 0; r < 4; r++) fill(tx + 2 - (r >> 1), y0 + 1 + r, 1 + (r >> 1) * 2, 1, rgb(lt)); }
      fill(x0 + 9, y0 + 16, 6, 8, '#3a2618'); fill(x0 + 10, y0 + 15, 4, 1, '#3a2618'); fill(x0 + 9, y0 + 15, 6, 1, rgb(K.banner));
      win(x0 + 11, y0 + 2, 2, 3, lit);
      flagPole(x0 + 12, y0 - 18, 12, time, K, 6);
      break;
    }
    case 'mound': {
      const earth = [110, 140, 70];
      for (let r = 0; r < 10; r++) { const w = 16 + r * 1.2; fill(x0 + 12 - Math.round(w / 2), y0 + 14 + r, Math.round(w), 1, rgb(mul(r < 1 ? earth : [140, 110, 76], 1.05 - r * .02))); }
      fill(x0 + 11, y0 + 14, 2, 10, '#a88a60');
      drawHut({ tx: k.tx, ty: k.ty - .2, k: K.id, wall: 0, lit });
      flagPole(x0 + 20, y0 - 2, 14, time, K, 5);
      break;
    }
    case 'pyramid': {
      const top = drawTemple(x0 - 2, y0 + 21, 28, 6, time, true);
      drawShrine(x0 + 2, top, [36, 96, 170], time, lit); drawShrine(x0 + 15, top, [190, 50, 40], time, lit);
      const fl = Math.floor(time * 8) % 2;
      for (const bx of [x0 + 9, x0 + 13]) { fill(bx, top - 2, 2, 2, '#5a4a3a'); fill(bx, top - 4 - fl, 2, 2 + fl, '#ff8a2a'); emissive.push([bx, top - 4, 2, 2, '#ffc04a']); lights.push([bx + 1, top - 3, 16, .8]); }
      flagPole(x0 - 3, y0 + 2, 18, time, K, 5); flagPole(x0 + 25, y0 + 2, 18, time, K, 5);
      break;
    }
  }
  if (lit && C.keep !== 'pyramid' && C.keep !== 'palisade' && C.keep !== 'mound') { emissive.push([x0 + 8, y0 + 14, 1, 1, '#ffb050'], [x0 + 15, y0 + 14, 1, 1, '#ffb050']); lights.push([x0 + 8, y0 + 15, 10, .7], [x0 + 15, y0 + 15, 10, .7]); }
}
function drawCamp(K, time) {
  const cx = K.fire.tx * T + 4, cy = K.fire.ty * T + 5, hr = hour(), burning = !K.abandoned && (hr > 17.5 || hr < 7);
  fill(cx - 3, cy, 7, 2, '#5a4838');
  for (const [dx, dy] of [[-3, 0], [3, 0], [-2, 1], [0, 2], [2, 1], [-2, -1], [2, -1], [-1, 2], [1, 2]]) fill(cx + dx, cy + dy, 1, 1, dy > 0 ? '#7a7a80' : '#9a9aa0');
  fill(cx - 2, cy, 5, 1, '#6a4a30');
  if (burning) {
    const fl = Math.floor(time * 9) % 3;
    fill(cx - 2, cy - 1, 5, 1, '#e86a2a'); fill(cx - 1, cy - 3, 3, 2, '#ff8a2a'); fill(cx, cy - 4 - (fl === 1 ? 1 : 0), 1, 3 + (fl === 1 ? 1 : 0), '#ffc04a'); fill(cx + (fl === 2 ? 1 : -1), cy - 4, 1, 1, '#ffd070');
    emissive.push([cx - 1, cy - 3, 3, 2, '#ff9a3a'], [cx, cy - 4, 1, 3, '#ffe080']);
    lights.push([cx, cy - 2, 34 + Math.sin(time * 7) * 2.5 + Math.sin(time * 13) * 1.5, .9]);
  } else if (!K.abandoned) fill(cx, cy - 1, 1, 1, '#c25a2a');   // embers; a dead town's hearth is cold ash
  else fill(cx - 1, cy, 3, 1, '#8a8680');
  const sx = (K.fire.tx + 1) * T, sy = K.fire.ty * T + 7, logs = Math.min(12, Math.ceil(K.wood / 8)), stones = Math.min(8, Math.ceil(K.stone / 6));
  for (let i = 0; i < logs; i++) { const row = Math.floor(i / 4), col = i % 4, lx = sx + col * 2 - (row % 2), ly = sy - row; fill(lx, ly, 2, 1, '#8a5c38'); fill(lx, ly, 1, 1, '#c09868'); }
  for (let i = 0; i < stones; i++) fill(sx + 1 + (i % 4) * 2 - Math.floor(i / 4), sy - 5 - Math.floor(i / 4), 2, 1, i % 2 ? '#9a9ca2' : '#7c8086');
  if (K.food > 10) { fill(sx + 8, sy - 2, 3, 3, '#b48a50'); fill(sx + 8, sy - 3, 3, 1, K.food > 60 ? '#e2c060' : '#c8a050'); }
  if (K.gold > 30) { fill(sx + 8, sy - 6, 2, 2, '#6a4a30'); fill(sx + 8, sy - 7, 2, 1, '#f0d050'); }
}

// ---------- people ----------
function drawPerson(u, time, look) {
  const X = Math.round(u.x), Y = Math.round(u.y), f = u.face;
  if (u.lying) { fill(X - 4, Y - 2, 8, 3, rgb(look.body)); fill(X + (f > 0 ? 3 : -5), Y - 2, 2, 2, rgb(u.skin)); fill(X - 4, Y - 2, 8, 1, rgb(mul(look.body, 1.15))); return; }
  fill(X - 2, Y, 5, 1, 'rgba(0,0,0,.2)');
  const sit = u.state === 'sit', crouch = (u.state === 'work' && (u.workKind === 'farm' || u.workKind === 'douse' || u.workKind === 'pray') && Math.floor(u.anim * 2) % 2 === 0), by = sit ? 2 : crouch ? 1 : 0;
  const moving = u.state === 'walk' || ((u.state === 'defend' || u.state === 'seek' || u.state === 'flee' || u.state === 'march') && u.path && u.path.length);
  const leg = moving ? Math.floor(u.step / 2.5) % 2 : 2, pc = rgb(look.legs);
  if (!sit) { fill(X - 1, Y - 3 + by, 1, (leg === 0 ? 2 : 3) - by, pc); fill(X + 1, Y - 3 + by, 1, (leg === 1 ? 2 : 3) - by, look.legs2 ? rgb(look.legs2) : pc); if (!look.bare) { fill(X - 1 + (leg === 0 ? -f : 0), Y - 1, 1, 1, '#3a2a20'); fill(X + 1 + (leg === 1 ? -f : 0), Y - 1, 1, 1, '#3a2a20'); } }
  else fill(X - 1, Y - 1, 3, 1, pc);
  const sc = look.body;
  if (look.robe) { fill(X - 2, Y - 7 + by, 5, 6 - by, rgb(sc)); fill(X - 2 * f, Y - 7 + by, 1, 6 - by, rgb(mul(sc, .8))); }
  else { fill(X - 2, Y - 7 + by, 5, 4, rgb(sc)); fill(X - 2 * f, Y - 7 + by, 1, 4, rgb(mul(sc, .82))); fill(X - 2, Y - 4 + by, 5, 1, rgb(look.belt || mul(sc, .6))); }
  // a doublet in vertical bands of colour, column by column (the papal guard's Medici livery)
  if (look.vstripes) look.vstripes.forEach((c, i) => fill(X - 2 + i, Y - 7 + by, 1, 3, rgb(i === (f > 0 ? 0 : 4) ? mul(c, .8) : c)));
  if (look.ruff) fill(X - 1, Y - 7 + by, 3, 1, '#f4f2ec');
  if (look.stripe) fill(X, Y - 7 + by, 1, 3, rgb(look.stripe));
  // a pirate's dress: a broad stripe across the shirt, a coloured sash knotted at the hip, slops to the knee over
  // bare shins, perhaps a patch over one eye and a gold ring in the ear
  if (look.hstripe) fill(X - 2, Y - 6 + by, 5, 1, rgb(look.hstripe));
  if (look.sash) { fill(X - 2, Y - 4 + by, 5, 1, rgb(look.sash)); fill(X - 2 * f, Y - 3 + by, 1, 1, rgb(look.sash)); }
  if (look.slops && !sit) { fill(X - 1, Y - 2 + by, 1, 1, rgb(u.skin)); fill(X + 1, Y - 2 + by, 1, 1, rgb(u.skin)); }
  if (look.spots) { fill(X - 1, Y - 6 + by, 1, 1, '#3a2a1a'); fill(X + 1, Y - 5 + by, 1, 1, '#3a2a1a'); }
  fill(X + 2 * f, Y - 4 + by, 1, 1, rgb(u.skin));
  fill(X - 1, Y - 10 + by, 3, 3, rgb(u.skin)); fill(X + f, Y - 9 + by, 1, 1, '#2a2020');
  const hy = Y - 11 + by;
  switch (look.hat) {
    case 'morion': fill(X - 2, hy + 1, 5, 1, '#c8ccd4'); fill(X - 1, hy, 3, 1, '#b0b4bc'); fill(X, hy - 1, 1, 1, '#d8dce4'); if (look.plume) { fill(X - f, hy - 2, 1, 2, look.plume); fill(X - 2 * f, hy - 2, 1, 1, look.plume); } break;
    case 'tricorn': fill(X - 2, hy + 1, 5, 1, '#1e1e24'); fill(X - 1, hy, 3, 1, '#2a2a30'); fill(X - 2, hy, 1, 1, '#1e1e24'); fill(X + 2, hy, 1, 1, '#1e1e24'); if (look.trim) fill(X - 2, hy + 1, 5, 1, look.trim); break;
    case 'brim': fill(X - 3, hy + 1, 7, 1, '#1e1e24'); fill(X - 1, hy - 1, 3, 2, '#2a2a30'); break;
    case 'feathers': fill(X - 1, hy, 3, 2, '#d8a830'); fill(X - 1, hy + 1, 1, 1, '#3a2a1a'); fill(X - 1, hy - 2, 1, 2, '#2a9a6a'); fill(X, hy - 3, 1, 3, '#1e8a8a'); fill(X + 1, hy - 2, 1, 2, '#2a9a6a'); fill(X + 2, hy - 1, 1, 1, '#c83a2a'); break;
    case 'bandana': fill(X - 1, hy, 3, 2, rgb(look.band)); fill(X - 2 * f, hy + 1, 1, 2, rgb(look.band)); break;
    case 'headband': fill(X - 1, hy, 3, 1, rgb(look.hair)); fill(X - f, hy + 1, 1, 2, rgb(look.hair)); fill(X - 1, hy + 1, 3, 1, rgb(look.band)); break;
    case 'hood': fill(X - 1, hy, 3, 1, rgb(look.hood)); fill(X - f, hy + 1, 1, 3, rgb(look.hood)); fill(X - 2 * f, hy + 2, 1, 2, rgb(mul(look.hood, .8))); break;
    case 'cap': fill(X - 1, hy, 3, 1, rgb(look.capc)); fill(X - f, hy + 1, 1, 1, rgb(look.hair)); break;
    case 'kettle': fill(X - 2, hy + 1, 5, 1, '#9aa0a8'); fill(X - 1, hy, 3, 1, '#b8bcc4'); break;
    case 'plume': fill(X - 2, hy + 1, 5, 1, '#2a2a30'); fill(X - 1, hy, 3, 1, '#3a2a30'); fill(X + f, hy - 2, 1, 2, '#f0e8e0'); fill(X + 2 * f, hy - 1, 1, 1, '#d83a3a'); break;
    case 'fur': fill(X - 1, hy - 1, 3, 2, '#c83a3a'); fill(X - 2, hy + 1, 5, 1, '#5a4030'); break;
    case 'bork': fill(X - 1, hy - 2, 3, 3, '#f0ece2'); fill(X - 2, hy + 1, 5, 1, '#c8a040'); fill(X - 2 * f, hy - 1, 1, 3, '#e8e2d4'); break;
    default: fill(X - 1, hy, 3, 1, rgb(look.hair || [60, 40, 30])); fill(X - f, hy + 1, 1, 2, rgb(look.hair || [60, 40, 30]));
  }
  if (look.beard) fill(X - 1 + (f > 0 ? 1 : 0), Y - 8 + by, 2, 2, rgb(look.beard));
  if (look.patch) { fill(X - 1, Y - 9 + by, 3, 1, '#2a1e18'); fill(X + f, Y - 9 + by, 1, 1, '#0c0a0a'); }
  if (look.earring) fill(X - f, Y - 8 + by, 1, 1, '#f0c840');
}
// the Brethren of the Coast: every one dressed to his own taste, out of what was taken at sea
const PIRATE_KERCH = [[178, 30, 40], [30, 28, 34], [206, 196, 170], [44, 64, 130], [150, 40, 96], [214, 160, 40]];
function pirateLook(u, id, sex, hair) {
  const h = Math.imul(id + 7, 2654435761) >>> 0, at = s => (h >>> s) % 1e3;
  const body = u.shirt || PIRATE_TUNIC[at(2) % PIRATE_TUNIC.length];
  const hat = ['bandana', 'bandana', 'bandana', 'tricorn', 'cap', null][at(5) % 6];
  return {
    body, hstripe: at(9) % 3 === 0 ? (body[0] > 190 ? [40, 50, 100] : [226, 220, 204]) : null, sash: PIRATE_KERCH[at(12) % 6], belt: null,
    legs: [[70, 60, 50], [120, 104, 80], [60, 64, 84]][at(15) % 3], slops: true, hat, band: PIRATE_KERCH[at(18) % 6], capc: [168, 40, 40], hair,
    beard: sex === 'm' && at(21) % 3 ? mul(hair || [60, 40, 30], .85) : null, patch: at(24) % 7 === 0, earring: at(27) % 3 === 0,
  };
}
// a cutlass: at the hip in the street, up and swinging in a fight
function drawCutlass(u, fighting) {
  const X = Math.round(u.x), Y = Math.round(u.y), f = u.face;
  if (fighting) { const sw = Math.floor(u.anim * 4) % 2 ? 2 : 0; fill(X + 3 * f, Y - 8 + sw, 1, 1, '#6a4a30'); fill(X + 3 * f, Y - 11 + sw, 1, 3, '#d8dce4'); fill(X + 4 * f, Y - 12 + sw, 1, 1, '#d8dce4'); }
  else { fill(X - 3 * f, Y - 5, 1, 1, '#c8a040'); fill(X - 3 * f, Y - 4, 1, 3, '#c8ccd4'); }
}
function drawChild(v, time) {
  const X = Math.round(v.x), Y = Math.round(v.y), f = v.face, moving = v.state === 'walk', leg = moving ? Math.floor(v.step / 2) % 2 : 2;
  fill(X - 1, Y, 4, 1, 'rgba(0,0,0,.18)');
  if (v.state === 'sleep' && v.lying) { fill(X - 3, Y - 2, 6, 2, rgb(v.shirt)); fill(X + (f > 0 ? 2 : -4), Y - 2, 2, 2, rgb(v.skin)); return; }
  fill(X - 1, Y - 2, 1, leg === 0 ? 1 : 2, rgb(mul(v.shirt, .55))); fill(X + 1, Y - 2, 1, leg === 1 ? 1 : 2, rgb(mul(v.shirt, .55)));
  fill(X - 1, Y - 5, 3, 3, rgb(v.shirt)); fill(X - 1, Y - 7, 3, 2, rgb(v.skin)); fill(X - 1, Y - 8, 3, 1, rgb(v.hair)); fill(X + f, Y - 6, 1, 1, '#2a2020');
}
function soldierLook(civ, K, u) {
  const C = CIV[civ], L = C.look;
  if (!C.european) return { body: C.dress === 'bare' ? u.skin : L.body, legs: u.skin, bare: true, belt: L.sash, hat: L.helm === 'band' ? 'headband' : L.helm, band: L.sash, hair: u.hair || [30, 26, 24], spots: civ === 'aztec' };
  // the papal guard: the Swiss in their striped livery of blue, yellow and red, a white ruff, a steel morion with a red plume
  if (civ === 'papal') { const B = [40, 70, 170], Y = [236, 190, 40], Rd = [200, 40, 40]; return { body: B, vstripes: [B, Y, Rd, Y, B], ruff: true, belt: [60, 40, 30], legs: Y, legs2: B, hat: 'morion', plume: '#d02828' }; }
  if (L.helm === 'morion') return { body: [178, 182, 190], stripe: L.sash, belt: [90, 60, 40], legs: [120, 60, 50], hat: 'morion' };
  return { body: L.body, stripe: L.sash, belt: [236, 230, 214], legs: civ === 'british' ? [236, 230, 214] : [60, 60, 70], hat: L.helm, trim: civ === 'french' ? '#e8d8a0' : null };
}
function drawWeapon(u, civ, gun, time, fighting) {
  const X = Math.round(u.x), Y = Math.round(u.y), f = u.face, by = u.state === 'sit' ? 2 : 0, thrust = fighting && Math.floor(u.anim * 3) % 2 ? 2 * f : 0;
  if (!CIV[civ].european) {
    const sw = fighting && Math.floor(u.anim * 4) % 2;
    fill(X + 3 * f, Y - 10 + (sw ? 3 : 0) + by, 1, 6, '#6a4a30'); for (let k = 0; k < 5; k += 2) fill(X + 3 * f + f, Y - 10 + k + (sw ? 3 : 0) + by, 1, 1, '#1a1a22');
    disc(X - 3 * f, Y - 6 + by, 2, '#e8d8b0'); fill(X - 3 * f, Y - 6 + by, 1, 1, '#c83a2a'); fill(X - 3 * f - 1, Y - 4 + by, 1, 2, '#2a9a6a');
    return;
  }
  if (gun) { fill(X + 2 * f + thrust, Y - 12 + by, 1, 9, '#5a3a24'); fill(X + 2 * f + thrust, Y - 14 + by, 1, 2, '#c8ccd4'); fill(X + 2 * f + thrust, Y - 6 + by, 1, 1, '#2a2a2e'); }
  else { fill(X + 3 * f + thrust, Y - 14 + by, 1, 12, '#6a4a30'); fill(X + 3 * f + thrust, Y - 16 + by, 1, 2, '#c8ccd4'); }
}
function drawVillager(v, time) {
  const K = kOf(v), a = age(v);
  if (a < 12) return drawChild(v, time);
  const X = Math.round(v.x), Y = Math.round(v.y), f = v.face, VC = CIV[v.civ] || CIV.spanish, az = !VC.european, dress = VC.dress;
  const soldier = v.role === 'soldier', grey = a > 58, hair = grey ? [196, 196, 192] : v.hair;
  let look;
  const pk = K && K.civ === 'pirate' && a >= 14 && v.role !== 'enslaved' && v.role !== 'priest';
  if (pk) look = pirateLook(v, v.id, v.sex, hair);
  else if (soldier) look = soldierLook(K.civ, K, v);
  else if (v.role === 'priest') look = { body: az ? [40, 36, 40] : [58, 46, 40], legs: [40, 36, 36], hair, robe: true, hat: az ? null : 'hood', hood: [58, 46, 40] };
  else if (v.role === 'scholar') look = { body: az ? [236, 228, 206] : [52, 56, 76], legs: [50, 50, 60], hair, robe: true, hat: az ? 'headband' : 'cap', capc: [30, 30, 36], band: [30, 150, 140] };
  else if (v.role === 'enslaved') look = { body: [204, 194, 168], legs: [150, 140, 120], hair, hat: v.sex === 'f' && v.id % 2 ? 'headband' : null, band: [220, 214, 196] };
  else if (dress === 'bare') look = { body: v.sex === 'f' ? v.shirt : v.skin, legs: v.skin, bare: true, belt: v.shirt, hair, hat: v.id % 3 ? null : 'headband', band: pick2(v.id) };
  else if (dress === 'buck') look = { body: v.shirt, legs: mul(v.shirt, .85), hair, hat: v.id % 4 ? null : 'headband', band: pick2(v.id) };
  else if (dress === 'wrap') look = { body: v.shirt, legs: v.skin, bare: true, hair, hat: v.sex === 'f' && v.id % 2 ? 'headband' : null, band: pick2(v.id) };
  else if (dress === 'robe') look = { body: v.shirt, legs: mul(v.shirt, .8), robe: true, hair, hat: v.id % 2 ? 'headband' : null, band: [236, 232, 220] };
  else look = { body: v.shirt, legs: az ? v.skin : mul(v.shirt, .55), bare: az, hair, hat: az ? (v.id % 3 ? 'headband' : null) : v.hood ? 'hood' : (v.id % 4 === 0 ? 'cap' : null), hood: v.hood, capc: [200, 186, 150], band: az ? pick2(v.id) : [190, 60, 50] };
  drawPerson(v, time, look);
  if (v.sick) { fill(X - 1, Y - 10, 1, 1, 'rgba(150,190,90,.95)'); fill(X + 1, Y - 9, 1, 1, 'rgba(150,190,90,.95)'); }
  if (v.lying) return;
  const by = v.state === 'sit' ? 2 : 0;
  if (pk) drawCutlass(v, v.state === 'defend');
  else if (soldier) { drawWeapon(v, K.civ, CV(K).european && has(K, 'gun'), time, v.state === 'defend'); if (v.state === 'work' && v.workKind === 'train') fill(X + 3 * f + (Math.floor(v.anim * 3) % 2) * f, Y - 15, 1, 2, '#e8ecf4'); if (v.hp < v.maxhp * .5) fill(X - 1, Y - 13, 3, 1, '#e06050'); }
  if (v.carry) {
    const c = { wood: ['#9a6a40', 5, 2], stone: ['#c8c4b8', 3, 3], fish: ['#a8c4d4', 4, 2], wheat: ['#e2c060', 3, 3], goods: ['#b07a4a', 4, 3], cash: ['#ece2c8', 4, 3], coin: ['#e8c040', 2, 2] }[v.carry] || ['#b07a4a', 4, 3];
    fill(X - (c[1] >> 1), Y - 12 - c[2], c[1], c[2], c[0]); fill(X - (c[1] >> 1), Y - 12 - c[2], c[1], 1, 'rgba(255,255,255,.25)');
  }
  if (v.state === 'work') {
    const sw = Math.floor(v.anim * 4) % 2;
    if (v.workKind === 'chop' || v.workKind === 'mine' || v.workKind === 'build') {
      const hx = X + f * 3, hy = Y - 9 + sw * 3;
      fill(hx, hy, 1, 3, '#6a4a30'); fill(hx + (v.workKind === 'chop' ? f : 0), hy, v.workKind === 'mine' ? 2 : 1, 1, v.workKind === 'chop' ? '#c8ccd4' : v.workKind === 'mine' ? '#8a8c92' : '#5a5a60');
      if (v.workTarget && v.workKind === 'chop') v.workTarget.shake = sw ? .1 : 0;
    } else if (v.workKind === 'douse') fill(X + f * 3, Y - 7, 2, 2, '#7a7a80');
    else if (v.workKind === 'study') { fill(X + f * 2, Y - 7, 3, 2, '#e8e0c8'); fill(X + f * 2 + 1, Y - 7, 1, 2, '#8a6a4a'); }
    else if (v.workKind === 'trade' && sw) fill(X + f * 3, Y - 8, 1, 1, '#f0d050');
    else if (v.workKind === 'fish' && v.bob) {
      const rx = X + f * 3, ry = Y - 10, [bx, by2] = v.bob, bob = Math.sin(time * 3 + v.id) > .6 ? 1 : 0;
      fill(X + f * 2, Y - 8, 1, 1, '#6b4a32'); fill(X + f * 3, Y - 10, 1, 2, '#6b4a32');
      ctx.fillStyle = 'rgba(240,240,240,.5)';
      for (let k = 1; k < 12; k++) { const t = k / 12; ctx.fillRect(Math.round(lerp(rx, bx, t)), Math.round(lerp(ry, by2, t) + Math.sin(t * Math.PI) * 3), 1, 1); }
      fill(Math.round(bx), Math.round(by2) + bob, 1, 1, '#e04a3a'); fill(Math.round(bx), Math.round(by2) + bob - 1, 1, 1, '#f4f4f4');
    }
  }
}
const pick2 = id => [[30, 150, 140], [190, 60, 50], [226, 180, 50]][id % 3];
function drawRaider(r, time) {
  if (r.arm && r.v) return drawArmyMan(r, time);
  const fighting = r.state === 'attack' || r.fightT > 0;
  if (r.v && !r.pirate) {
    const A = S.kingdoms[r.k], civ = r.v.civ === 'aztec' || A.civ === 'aztec' ? A.civ : A.civ;
    drawPerson(r, time, soldierLook(civ, A, r)); drawWeapon(r, civ, CV(A).european && has(A, 'gun'), time, fighting);
    if (r.isGen && r.state !== 'dead') { const gx = Math.round(r.x), gy = Math.round(r.y); flagPole(gx - 4, gy - 22, 14, time, A, 5); fill(gx - 1, gy - 15, 3, 1, '#f4d050'); fill(gx, gy - 16, 1, 1, '#fff2a0'); }
  } else {
    const pv = r.v; if (!r.pid) r.pid = pv ? pv.id : RI(1, 1e6);
    drawPerson(r, time, pirateLook(r, r.pid, pv ? pv.sex : (r.beard ? 'm' : 'f'), pv ? pv.hair : r.beard || [40, 30, 24]));
    const X = Math.round(r.x), Y = Math.round(r.y), f = r.face, sw = fighting && Math.floor(r.anim * 4) % 2;
    fill(X + 3 * f, Y - 8 + (sw ? 2 : 0), 1, 1, '#6a4a30'); fill(X + 3 * f, Y - 11 + (sw ? 2 : 0), 1, 3, '#d8dce4'); fill(X + 3 * f + f, Y - 12 + (sw ? 2 : 0), 1, 1, '#d8dce4');
    if (r.name) { fill(X - 1, Y - 13, 3, 1, '#1e1e24'); fill(X + f * 2, Y - 13, 1, 1, '#f0f0f0'); }
  }
  const X = Math.round(r.x), Y = Math.round(r.y), f = r.face;
  if (r.state === 'attack') { fill(X - 3 * f, Y - 12, 1, 2, '#ffb040'); emissive.push([X - 3 * f, Y - 12, 1, 2, '#ffd060']); lights.push([X - 3 * f, Y - 11, 8, .7]); }
  if (r.routed) fill(X - 1, Y - 15, 3, 1, '#ffffff');
}
function drawSheep(s, time) {
  const X = Math.round(s.x), Y = Math.round(s.y), f = s.face, w = s.lamb ? 4 : 6, h = s.lamb ? 3 : 4, graze = !s.moving && Math.sin(time * .7 + X) > 0;
  fill(X - 3, Y, w + 1, 1, 'rgba(0,0,0,.18)');
  const lx = X - (w >> 1);
  fill(lx + 1, Y - 2, 1, 2, '#3e3838'); fill(lx + w - 2, Y - 2, 1, 2, '#3e3838');
  fill(lx, Y - 2 - h, w, h, '#f0ece2'); fill(lx + 1, Y - 3 - h, w - 2, 1, '#f6f4ee'); fill(lx, Y - 2 - h, w - 1, 1, '#ffffff'); fill(lx + 1, Y - 3, w - 2, 1, '#d8d4ca');
  const hx = f > 0 ? lx + w : lx - 2;
  fill(hx, Y - 2 - h + (graze ? 2 : 0), 2, 3, '#3e3838'); fill(hx + (f > 0 ? 1 : 0), Y - 1 - h + (graze ? 2 : 0), 1, 1, '#1e1818');
}
const CROPS = {
  sugar: { young: [110, 180, 80], ripe: [170, 200, 96], tip: [220, 230, 160], tall: 4 },
  tobacco: { young: [80, 150, 60], ripe: [150, 170, 70], tip: [196, 180, 90], tall: 2 },
  indigo: { young: [70, 140, 90], ripe: [60, 120, 110], tip: [90, 90, 180], tall: 2 },
  maize: { young: [96, 164, 72], ripe: [200, 186, 90], tip: [240, 210, 110], tall: 3 },
  wheat: { young: [110, 170, 80], ripe: [214, 190, 100], tip: [236, 214, 130], tall: 2 },
  millet: { young: [120, 160, 70], ripe: [190, 160, 90], tip: [150, 110, 70], tall: 3 },
  yam: { young: [70, 140, 60], ripe: [90, 150, 60], tip: [120, 170, 80], tall: 1 },
};
function drawFarms(ix, iy) {
  for (const f of S.farms) {
    const x0 = f.tx * T + 1, y0 = f.ty * T + 1, w = f.w * T - 2, h = f.h * T - 2;
    if (!inView(x0, y0, 30)) continue;
    fill(x0 - 1, y0 - 1, w + 2, h + 2, '#8a7050'); fill(x0, y0, w, h, '#7a5838');
    for (let r = 1; r < h; r += 3) fill(x0, y0 + r, w, 1, '#644630');
    if (f.state !== 'bare') {
      const cp = CROPS[f.crop] || CROPS.maize, g = f.state === 'ripe' ? 1 : f.g, ht = 1 + Math.floor(g * cp.tall);
      const col = rgb(mix(cp.young, cp.ripe, g)), hl = rgb(cp.tip);
      for (let yy = 2; yy < h + 1; yy += 3) for (let xx = 1; xx < w; xx += 2) { fill(x0 + xx, y0 + yy - ht + 1, 1, ht, col); if (f.crop === 'tobacco' && g > .4) fill(x0 + xx - 1, y0 + yy - ht + 2, 3, 1, col); if (g > .7) fill(x0 + xx, y0 + yy - ht + 1, 1, 1, hl); }
    }
    for (let k = 0; k < w; k += 4) fill(x0 + k, y0 + h + 1, 1, 1, '#6a5038');
  }
}

// ---------- ships ----------
function drawShip(s, time) {
  const X = Math.round(s.x), K = s.k >= 0 ? S.kingdoms[s.k] : null, f = s.face, az = K && !CV(K).european;
  let Y = Math.round(s.y + Math.sin(time * 1.6 + s.id) * .6), a = s.a;
  if (s.sinking !== undefined) { Y += Math.round(s.sinking * 2); a *= Math.max(0, 1 - s.sinking / 5); }
  if (a <= .02) return;
  ctx.globalAlpha = a;
  const hull = s.type === 'slaver' ? [74, 58, 48] : s.type === 'pirate' ? [40, 36, 36] : s.type === 'warship' || s.type === 'transport' ? [92, 60, 40] : [122, 82, 54];
  const H = rgb(hull), Hd = rgb(mul(hull, .75)), Hl = rgb(mix(hull, [255, 230, 190], .2));
  const sail = s.type === 'pirate' ? [34, 32, 34] : K && K.civ === 'british' && s.type === 'warship' ? [244, 240, 230] : [238, 230, 210];
  const Sl = rgb(sail), Sd = rgb(mul(sail, .88));
  if (az) {
    const len = s.type === 'fisher' ? 12 : 20;
    fill(X - len / 2, Y + 2, len + 1, 1, 'rgba(10,30,50,.3)'); fill(X - len / 2, Y, len, 2, '#6a4428'); fill(X - len / 2 + 1, Y - 1, len - 2, 1, '#8a5c34');
    for (let k = -len / 2 + 3; k < len / 2 - 2; k += 4) { fill(X + k, Y - 5, 2, 4, rgb(pick2(k + s.id))); fill(X + k, Y - 7, 2, 2, '#a87850'); const pad = Math.floor(time * 3 + k) % 2; fill(X + k + (pad ? 2 : -1), Y - 2, 1, 4, '#7a5a3a'); }
    if (s.type !== 'fisher') { fill(X + f * (len / 2 - 2), Y - 10, 1, 9, '#5a3a24'); drawFlag(X + f * (len / 2 - 2) + 1, Y - 10, time, K, 4); }
  } else if (s.type === 'fisher') {
    fill(X - 6, Y + 3, 13, 1, 'rgba(10,30,50,.3)'); fill(X - 6, Y, 12, 3, H); fill(X - 5, Y + 2, 10, 1, Hd); fill(X - 6, Y - 1, 12, 1, Hl);
    fill(f > 0 ? X + 6 : X - 7, Y - 2, 1, 2, H); fill(X, Y - 10, 1, 10, '#5e3e28');
    for (let k = 0; k < 7; k++) { const w = 1 + Math.floor(k * .8); fill(f > 0 ? X + 1 : X - w, Y - 9 + k, w, 1, k % 3 ? Sl : Sd); }
    if (s.task === 'fishing') { const sw = Math.sin(time * 2 + s.id); fill(X - f * 4, Y - 3, 1, 1, '#3a2a20'); fill(X - f * (7 + Math.round(sw)), Y + 1, 1, 1, '#e04a3a'); }
  } else {
    const len = (s.type === 'merchant' && !s.treasure) || s.type === 'settlers' || s.type === 'slaver' ? 18 : 24, masts = len > 20 ? 3 : 2, galleon = K && has(K, 'galleon') && s.type === 'warship';
    fill(X - len / 2, Y + 4, len + 1, 1, 'rgba(10,30,50,.3)');
    for (let r = 0; r < 4; r++) { const ins = r === 3 ? 2 : r === 2 ? 1 : 0; fill(X - len / 2 + ins, Y + r, len - ins * 2, 1, r === 0 ? Hl : r === 3 ? Hd : H); }
    fill(f > 0 ? X + len / 2 : X - len / 2 - 2, Y - 1, 2, 2, H); fill(f > 0 ? X + len / 2 + 2 : X - len / 2 - 4, Y - 2, 2, 1, Hd);
    const sternX = f > 0 ? X - len / 2 : X + len / 2 - (galleon ? 6 : 4);
    fill(sternX, Y - (galleon ? 4 : 2), galleon ? 6 : 4, galleon ? 4 : 2, H); fill(sternX, Y - (galleon ? 4 : 2), galleon ? 6 : 4, 1, Hl);
    if (s.type === 'warship' || s.type === 'transport' || s.type === 'pirate') { fill(X - len / 2 + 2, Y + 1, len - 4, 1, s.type === 'pirate' ? '#6a2a2a' : '#c8a040'); for (let k = -len / 2 + 3; k < len / 2 - 2; k += 3) fill(X + k, Y + 1, 1, 1, '#1a1a1e'); }
    for (let m = 0; m < masts; m++) {
      const mx = X + Math.round((m - (masts - 1) / 2) * (len / (masts + .5))), mh = m === Math.floor(masts / 2) ? 17 : 13;
      fill(mx, Y - mh, 1, mh, '#4e3018');
      for (let r = 0; r < 2; r++) { const sy = Y - mh + 1 + r * 6, sw = 7 - r; for (let q = 0; q < 5; q++) fill(mx - (sw >> 1), sy + q, sw, 1, q % 2 ? Sd : Sl); }
      if (s.type === 'pirate' && m === Math.floor(masts / 2)) { fill(mx - 1, Y - mh + 2, 3, 2, '#f0f0f0'); fill(mx - 1, Y - mh + 3, 1, 1, '#222'); fill(mx + 1, Y - mh + 3, 1, 1, '#222'); fill(mx - 1, Y - mh + 5, 1, 1, '#f0f0f0'); fill(mx + 1, Y - mh + 5, 1, 1, '#f0f0f0'); }
    }
    const fx = f > 0 ? X - len / 2 : X + len / 2;
    fill(fx, Y - 9, 1, 7, '#4e3018');
    if (K) drawFlag(fx + (f > 0 ? -6 : 1), Y - 9, time, K, 5);
    else { fill(fx - (f > 0 ? 5 : -1), Y - 9, 5, 4, '#141414'); fill(fx - (f > 0 ? 3 : -3), Y - 8, 1, 1, '#f0f0f0'); }
  }
  if (s.sinking !== undefined) { const n = 3; for (let k = 0; k < n; k++) { const fx = X - 6 + k * 5, hh = 2 + Math.floor((Math.sin(time * 9 + k) * .5 + .5) * 3); fill(fx, Y - hh - 2, 2, hh, '#ff8a2a'); emissive.push([fx, Y - hh - 2, 1, hh, '#ffc050']); } lights.push([X, Y - 4, 22, .8]); }
  else if (dark > .2) { emissive.push([X - f * 6, Y - 3, 1, 1, '#ffd27a']); lights.push([X - f * 6, Y - 3, 10, .6]); }
  ctx.globalAlpha = 1;
}

// ---------- main draw ----------
const glow = document.createElement('canvas'); glow.width = glow.height = 64;
{ const g = glow.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,190,110,1)'); gr.addColorStop(.35, 'rgba(255,150,70,.45)'); gr.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
const glowG = document.createElement('canvas'); glowG.width = glowG.height = 32;
{ const g = glowG.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(210,255,140,1)'); gr.addColorStop(1, 'rgba(160,255,80,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); }
const blob = document.createElement('canvas'); blob.width = blob.height = 64;
{ const g = blob.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(14,26,48,1)'); gr.addColorStop(1, 'rgba(14,26,48,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }

// ---------- the continuity guard ----------
// Whatever the simulation does with them, no one on screen jumps from place to place or blinks out of existence. Each
// person drawn keeps a place on screen of their own: when the simulation moves them further than a man can walk, the
// figure walks there instead; one who appears in the open out of nowhere walks in from the edge of the view; one who
// is gone without going indoors, aboard ship or down dead walks away out of sight, and the dead leave a body.
// A person is followed through what becomes of them (a villager turned soldier of a column or of an army is the same man).
const VC = new Map(); let vcGhosts = [], vcN = 0, vcLast = null;
const VC_WALK = 6.5, VC_CATCH = 9, VC_STEP = 15;   // px a sim second: a villager's walk, the brisk walk at which a displaced figure catches up, and the most anyone is seen to cover (a soldier at the double)
const vcKey = o => o.v || o;
const vcInView = (x, y, m) => x > cam.x + m && x < cam.x + VW - m && y > cam.y + m && y < cam.y + VH - m;
function vcEdge(x, y) {
  const l = x - cam.x, r = cam.x + VW - x, t = y - cam.y, b = cam.y + VH - y, m = Math.min(l, r, t, b);
  return m === l ? [cam.x - 14, y] : m === r ? [cam.x + VW + 14, y] : m === t ? [x, cam.y - 6] : [x, cam.y + VH + 24];
}
// at a door: beside a building, or at a town's keep
function vcDoor(x, y) {
  for (const b of S.buildings) if (x > b.tx * T - 10 && x < (b.tx + b.w) * T + 10 && y > b.ty * T - 4 && y < (b.ty + b.h) * T + 14) return [(b.tx + b.w / 2) * T, (b.ty + b.h) * T];
  for (const K of S.kingdoms) { if (K.merged !== undefined) continue; const k = keepRect(K); if (x > k.tx * T - 10 && x < (k.tx + k.w) * T + 10 && y > k.ty * T - 4 && y < (k.ty + k.h) * T + 14) return [(k.tx + k.w / 2) * T, (k.ty + k.h) * T]; }
  return null;
}
const vcShip = (x, y) => S.ships.some(s => Math.hypot(s.x - x, s.y - y) < 44);
function vcFrame(list) {
  if (!vcLast || vcLast.S !== S || S.t < vcLast.t) { VC.clear(); vcGhosts = []; vcLast = null; }
  const dsim = vcLast ? (S.t - vcLast.t) * DAY_SEC : 0, n = ++vcN;
  // the view itself jumped (a click on the map, a new zoom): whatever is now in sight was there all along
  const reset = !vcLast || vcLast.scale !== SCALE || Math.hypot(cam.x - vcLast.cx, cam.y - vcLast.cy) > Math.max(VW, VH) * .3;
  if (reset) vcGhosts = [];
  const seen = new Set(), allow = VC_STEP * dsim + 3;
  for (const e of list) {
    const kind = e[1]; if (kind !== 3 && kind !== 6 && kind !== 14) continue;
    const o = e[2]; if (o._ghost) continue;
    const k = vcKey(o); if (seen.has(k)) continue; seen.add(k);
    let rec = VC.get(k); o._vcOn = false;
    if (!rec || rec.n !== n - 1) {
      // an appearance: from the edge of the view, out of a door, off a ship, or (the dead) where they fell, is natural
      // a spot the last frame did not show (the view was scrolled onto it) is no appearance at all: he was there all along
      const shownBefore = vcLast && o.x > vcLast.cx + 22 && o.x < vcLast.cx + vcLast.vw - 22 && o.y > vcLast.cy + 22 && o.y < vcLast.cy + vcLast.vh - 22;
      const fresh = reset || !shownBefore || o._inTent || !vcInView(o.x, o.y, 22) || o.lying || o.state === 'dead' || vcShip(o.x, o.y) || vcDoor(o.x, o.y);
      if (!rec) rec = { x: o.x, y: o.y, glide: false };
      if (fresh) { rec.x = o.x; rec.y = o.y; rec.glide = false; }
      else {
        const gi = vcGhosts.findIndex(g => g.k === k);
        if (gi >= 0) { rec.x = vcGhosts[gi].o.x; rec.y = vcGhosts[gi].o.y; vcGhosts.splice(gi, 1); }
        else [rec.x, rec.y] = vcEdge(o.x, o.y);
        rec.glide = true;
      }
      VC.set(k, rec);
    }
    const d = Math.hypot(o.x - rec.x, o.y - rec.y);
    if (!rec.glide && d <= allow) { rec.x = o.x; rec.y = o.y; }
    else {
      // too far for a step: the figure walks (briskly) to where the man now is
      const step = Math.max(VC_CATCH * dsim, 1.2);
      if (d <= step) { rec.x = o.x; rec.y = o.y; rec.glide = false; }
      else { rec.x += (o.x - rec.x) / d * step; rec.y += (o.y - rec.y) / d * step; rec.glide = true; o.face = o.x > rec.x ? 1 : -1; rec.step = (rec.step || 0) + step; }
    }
    rec.n = n; rec.o = o; rec.kind = kind;
    if (rec.glide) { o._vcOn = true; o._vcx = rec.x; o._vcy = rec.y; e[0] += rec.y - o.y; }
  }
  // the vanished
  for (const [k, rec] of VC) {
    if (rec.n < n - 900) { VC.delete(k); continue; }
    if (rec.n !== n - 1 || seen.has(k) || reset) continue;
    const o = rec.o;
    if (!vcInView(rec.x, rec.y, 14)) continue;   // walked out of sight
    if (o.hidden && !rec.glide && vcDoor(rec.x, rec.y)) continue;   // indoors
    if (o._inTent === true && !rec.glide) continue;   // into his tent, or a fort, by its door
    if ((o.state === 'aboard' || o.state === 'board' || o.state === 'home') && vcShip(rec.x, rec.y)) continue;   // aboard
    const v = o.v || (rec.kind === 3 ? o : null);
    const dead = o.state === 'dead' || o.hp <= 0 || (v && !S.villagers.includes(v) && v.goneAt !== undefined && S.t - v.goneAt < .02 && !v.goneAlive);
    if (dead) {
      // a body where the figure was seen to fall (moving the one the simulation left at the true spot, if it differs)
      const b = fallen.find(b => S.t - b.t < .02 && Math.hypot(b.x - o.x, b.y - o.y) < 4);
      if (b) { b.x = rec.x; b.y = rec.y; } else if (!fallen.some(b => S.t - b.t < .02 && Math.hypot(b.x - rec.x, b.y - rec.y) < 4)) fallAt({ x: rec.x, y: rec.y, k: o.k !== undefined ? o.k : v ? v.k : -1, v: o.v, skin: o.skin });
      continue;
    }
    // alive and gone: a figure walks away, indoors (if he was to be indoors) or out of sight
    const g = Object.assign({}, o, { _ghost: true, _vcOn: false, x: rec.x, y: rec.y, hidden: false, lying: false, state: rec.kind === 3 ? 'walk' : 'march', path: [1], fightT: 0, sleeping: false });
    const door = o.hidden ? vcDoor(o.x, o.y) : null, [tx, ty] = door && Math.hypot(door[0] - rec.x, door[1] - rec.y) < 160 ? door : vcEdge(rec.x, rec.y);
    vcGhosts.push({ k, o: g, kind: rec.kind, tx, ty });
  }
  for (const gh of vcGhosts) {
    const g = gh.o, d = Math.hypot(gh.tx - g.x, gh.ty - g.y), step = VC_WALK * dsim;
    if (d <= step + .5 || !vcInView(g.x, g.y, -30)) { gh.done = true; continue; }
    g.x += (gh.tx - g.x) / d * step; g.y += (gh.ty - g.y) / d * step; g.step = (g.step || 0) + step; g.anim = (g.anim || 0) + dsim; g.face = gh.tx > g.x ? 1 : -1;
    list.push([g.y, gh.kind, g]);
  }
  vcGhosts = vcGhosts.filter(g => !g.done);
  vcLast = { t: S.t, cx: cam.x, cy: cam.y, scale: SCALE, S, vw: VW, vh: VH };
}
function draw(time) {
  const hr = hour();
  const ix = Math.floor(cam.x), iy = Math.floor(cam.y), vw = Math.min(VW + 1, CW - ix), vh = Math.min(VH + 1, CH - iy);
  cv.style.transform = `translate(${(-(cam.x - ix) * SCALE).toFixed(2)}px,${(-(cam.y - iy) * SCALE).toFixed(2)}px)`;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  fill(0, 0, VW + 1, VH + 1, '#9cb2aa');
  const visChunks = drawTerrain(time, ix, iy);
  ctx.setTransform(1, 0, 0, 1, -ix, -iy);
  emissive.length = 0; lights.length = 0;
  drawFarms();
  for (const q of particles) if (q.k === 'ring' || q.k === 'wake') {
    if (!inView(q.x, q.y)) continue;
    const a = q.life / q.max;
    if (q.k === 'wake') { fill(Math.round(q.x), Math.round(q.y), 1, 1, rgba(q.c, a * .7)); continue; }
    const r = Math.round((1 - a) * 5) + 1; ctx.fillStyle = rgba(q.c, a * .8);
    ctx.fillRect(q.x - r, q.y, 1, 1); ctx.fillRect(q.x + r, q.y, 1, 1); ctx.fillRect(q.x, q.y - Math.ceil(r * .6), 1, 1); ctx.fillRect(q.x, q.y + Math.ceil(r * .6), 1, 1);
  }
  if (whale) {
    const k = whale.t < 3 ? whale.t / 3 : whale.t > 12 ? Math.max(0, (16 - whale.t) / 4) : 1, X = Math.round(whale.x), Y = Math.round(whale.y);
    ctx.fillStyle = `rgba(30,44,60,${.75 * k})`; ctx.fillRect(X - 9, Y - 1, 19, 4); ctx.fillRect(X - 6, Y - 2, 13, 1);
    ctx.fillStyle = `rgba(80,100,120,${.6 * k})`; ctx.fillRect(X - 4, Y - 2, 7, 1);
    if (whale.t > 9 && whale.t < 13) { const fx = X - whale.face * 13; ctx.fillStyle = `rgba(30,44,60,${.8 * k})`; ctx.fillRect(fx - 2, Y - 4, 2, 2); ctx.fillRect(fx + 1, Y - 4, 2, 2); ctx.fillRect(fx, Y - 2, 1, 2); }
  }
  const home = new Set(); for (const v of S.villagers) if (v.hidden && v.home && v.state !== 'refuge') home.add(v.home);
  const late = hr < 6 ? hr + 24 : hr;
  for (const h of S.buildings) if (h.type === 'house') h.lit = home.has(h) && dark > .12 && (late < h.out || late > 29.3);
  const list = [], m = 40;
  const vis = (x, y) => x > ix - m && x < ix + VW + m && y > iy - m && y < iy + VH + m + 30;
  if (farView()) drawTreeLayers(ix, iy, m, time); else { const g = treeCells(), c0 = Math.floor((ix - m) / T / TG), c1 = Math.floor((ix + VW + m) / T / TG), r0 = Math.floor((iy - m) / T / TG), r1 = Math.floor((iy + VH + m + 30) / T / TG);
    for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) { const cell = g.get(cy * 4096 + cx); if (cell) for (const t of cell) { if (t.shake > 0) t.shake -= 1 / 30; const y = t.ty * T + T - 1 + t.oy; if (vis(t.tx * T, y)) list.push([y, 0, t]); } } }
  for (const r of S.rocks) { const y = r.ty * T + T - 1; if (vis(r.tx * T, y)) list.push([y, 1, r]); }
  for (const b of S.buildings) { const y = (b.ty + b.h) * T - 1; if (vis(b.tx * T, y)) list.push([y, 2, b]); }
  for (const n of roadInns) { if (n.closed) continue; const y = (n.ty + 2) * T - 1; if (vis(n.tx * T, y)) list.push([y, 12, n]); }
  if (fallen.length) { fallen = fallen.filter(b => S.t - b.t < 1.5 && b.t <= S.t); for (const b of fallen) if (vis(b.x, b.y)) list.push([b.y - 4, 13, b]); }
  for (const v of S.villagers) if (!v.hidden && vis(v.x, v.y)) list.push([v.y, 3, v]);
  for (const r of raiders) if ((r.state === 'embark' || r.state === 'seek' || r.state === 'attack' || r.state === 'flee' || r.state === 'march' || r.state === 'muster' || r.state === 'ready' || r.state === 'siege' || r.state === 'siegecamp') && vis(r.x, r.y)) list.push([r.y, 6, r]);
  armyRender(list, vis);
  for (const s of S.sheep) if (vis(s.x, s.y)) list.push([s.y, 4, s]);
  for (const b of bandits) if (vis(b.x, b.y)) list.push([b.y, 14, b]);
  // a ship passing through a water gate is in the opening, not behind the masonry beside it: it is drawn over the
  // gate's piers and towers
  const wg = []; for (const K of S.kingdoms) if (K.walls && K.walls.segs && Math.abs(K.fire.tx * T - ix - VW / 2) < VW / 2 + 260 && Math.abs(K.fire.ty * T - iy - VH / 2) < VH / 2 + 260) for (const s of K.walls.segs) if (s.t === 'water') wg.push(s);
  for (const s of S.ships) if (vis(s.x, s.y)) { let key = s.y + 3; for (const g of wg) if (Math.abs(g.x - s.x) < 22 && Math.abs(g.y - s.y) < 20) key = Math.max(key, g.y + 26); list.push([key, 8, s]); }
  for (const K of S.kingdoms) if (K.walls) for (const s of K.walls.segs) if (vis(s.x, s.y)) list.push([s.y, 9, s]);
  if (leftGuns.length) { leftGuns = leftGuns.filter(g => S.t - g.left < 1.5 && g.left <= S.t); for (const g of leftGuns) if (vis(g.x, g.y)) list.push([g.y, 10, g]); }
  for (const rd of S.raids) if (rd.guns && !rd.gunsLost) for (const g of rd.guns) if (!g.dead && vis(g.x, g.y)) list.push([g.y, 10, g]);
  for (const K of S.kingdoms) { if (K.merged !== undefined) continue; const k = keepRect(K); if (vis(k.tx * T, k.ty * T + 24)) list.push([K.fire.ty * T + 5, 5, K], [(k.ty + 3) * T - 1, 7, K]); }
  drawSiegeWorks(vis);
  vcFrame(list);
  list.sort((a, b) => a[0] - b[0]);
  // soldiers in the woods: a tree that stands in front of a soldier is drawn see-through, so a column on a forest road
  // or a fight among the trees can still be followed
  // (every man under arms: the raiding and field armies, the soldiers of the towns about their duties and on patrol,
  // the robbers in the woods)
  const armed = e => e[1] === 6 || e[1] === 14 || (e[1] === 3 && (e[2].role === 'soldier' || e[2].state === 'defend' || e[2].army != null || e[2].guard));
  const sg = new Map(); for (const e of list) if (armed(e)) { const o = e[2]; if (o.state === 'dead' || o.state === 'home' || o.lying) continue; const k = (o.y >> 4) * 4096 + (o.x >> 4); let c = sg.get(k); if (!c) sg.set(k, c = []); c.push(o); }
  const screened = t => {
    if (!sg.size) return false; const X = t.tx * T + 4 + t.ox, Y = t.ty * T + T - 1 + t.oy;
    for (let cy = (Y - 24) >> 4; cy <= (Y >> 4); cy++) for (let cx = (X - 8) >> 4; cx <= (X + 8) >> 4; cx++) { const c = sg.get(cy * 4096 + cx); if (c) for (const o of c) if (o.y < Y && o.y > Y - 24 && Math.abs(o.x - X) < 8) return true; }
    return false;
  };
  for (const [, kk, o] of list) try { if (o._vcOn) { o._sx = o.x; o._sy = o.y; o.x = o._vcx; o.y = o._vcy; } if (kk === 0) { if (screened(o)) { ctx.globalAlpha = .32; drawTree(o, time); ctx.globalAlpha = 1; } else drawTree(o, time); } else if (kk === 1) drawRock(o); else if (kk === 2) (farView() ? drawBuildingFar : drawBuilding)(o, time); else if (kk === 3) drawVillager(o, time); else if (kk === 4) drawSheep(o, time); else if (kk === 5) drawCamp(o, time); else if (kk === 6) drawRaider(o, time); else if (kk === 8) drawShip(o, time); else if (kk === 9) drawWallSeg(o); else if (kk === 10) drawCannon(o); else if (kk === 11) drawArmyBit(o, time); else if (kk === 12) drawInn(o, time); else if (kk === 13) drawFallen(o); else if (kk === 14) drawBandit(o, time); else drawKeep(o, time); } catch (e) { ctx.globalAlpha = 1; if (!drawErr) { drawErr = true; console.error(e); } } finally { if (o._vcOn) { o.x = o._sx; o.y = o._sy; } }
  if (typeof cardTarget !== 'undefined' && cardTarget && !cardTarget.hidden) { // the one followed: a bobbing pointer above, pale on a dark outline so it stands out on sand, grass or sea
    const X = Math.round(cardTarget.x), Y = Math.round(cardTarget.y) - (cardTarget.pts ? 24 : 19) + Math.floor(time * 2) % 2, dk = 'rgba(16,14,12,.85)', lt = '#fff6e4';
    fill(X - 3, Y - 1, 7, 2, dk); fill(X - 2, Y + 1, 5, 1, dk); fill(X - 1, Y + 2, 3, 1, dk); fill(X, Y + 3, 1, 1, dk);
    fill(X - 2, Y, 5, 1, lt); fill(X - 1, Y + 1, 3, 1, lt); fill(X, Y + 2, 1, 1, lt); }
  for (const q of particles) {
    if (q.k === 'ring' || q.k === 'wake' || !inView(q.x, q.y)) continue;
    const a = q.k === 'smoke' || q.k === 'puff' ? (q.life / q.max) * .55 : q.k === 'leaf' ? Math.min(1, q.life) : q.life / q.max;
    const sz = (q.k === 'smoke' && q.life / q.max < .6) || q.k === 'puff' ? 2 : 1;
    fill(Math.round(q.x), Math.round(q.y), sz, sz, rgba(q.c, a));
    if (q.k === 'spark') emissive.push([Math.round(q.x), Math.round(q.y), 1, 1, '#ffe090']);
  }
  for (const a of shots) {
    const x = Math.round(a.x), y = Math.round(a.y);
    if (a.kind === 'ball') { fill(x, y, 2, 2, '#1e1e22'); continue; }
    if (a.kind === 'musket') { fill(x, y, 1, 1, '#fff4c0'); continue; }
    fill(x, y, 1, 1, '#d8d8dc'); fill(Math.round(a.x - (a.dx || 0) * 2), Math.round(a.y - (a.dy || 0) * 2), 1, 1, '#7a5a3a'); fill(Math.round(a.x - (a.dx || 0) * 3), Math.round(a.y - (a.dy || 0) * 3), 1, 1, '#f0f0f0');
  }
  const oc = overcast();
  ctx.globalAlpha = .1 + oc * .12;
  for (const c of clouds) { if (c.x < ix - 120 || c.x > ix + VW + 120 || c.y < iy - 80 || c.y > iy + VH + 80) continue; for (const [dx, dy, r] of c.parts) ctx.drawImage(blob, c.x + dx - r, c.y + dy - r * .7, r * 2, r * 1.4); }
  ctx.globalAlpha = 1;
  for (const f of flocks) for (const b of f.birds) {
    const x = Math.round(f.x + b.ox), y = Math.round(f.y + b.oy), up = Math.sin(time * 8 + b.ph) > 0;
    ctx.fillStyle = 'rgba(10,25,40,.16)'; ctx.fillRect(x + 14, y + 22, 4, 1);
    ctx.fillStyle = '#2e3440'; ctx.fillRect(x, y, 1, 1); ctx.fillRect(x - 1, y - (up ? 1 : 0), 1, 1); ctx.fillRect(x + 1, y - (up ? 1 : 0), 1, 1); ctx.fillRect(x - 2, y - (up ? 2 : -1), 1, 1); ctx.fillRect(x + 2, y - (up ? 2 : -1), 1, 1);
  }
  for (const g of gulls) {
    const x = Math.round(g.cx + Math.cos(g.a) * g.r), y = Math.round(g.cy + Math.sin(g.a) * g.r * .6), up = Math.sin(time * 5 + g.r) > .3;
    ctx.fillStyle = 'rgba(10,25,40,.14)'; ctx.fillRect(x + 10, y + 16, 4, 1);
    ctx.fillStyle = '#f4f4f0'; ctx.fillRect(x, y, 1, 1); ctx.fillRect(x - 1, y - (up ? 1 : 0), 1, 1); ctx.fillRect(x + 1, y - (up ? 1 : 0), 1, 1); ctx.fillRect(x - 2, y - (up ? 2 : 0), 1, 1); ctx.fillRect(x + 2, y - (up ? 2 : 0), 1, 1);
  }
  const tt = mul(lightTint(hr), 1 - .2 * oc);
  dark = 1 - (tt[0] * .3 + tt[1] * .59 + tt[2] * .11) / 255;
  // clear view (V): the night is lifted a good deal and the glow of fires softened, so men and walls can be told apart
  const tv = clearView ? mix(tt, [255, 255, 255], .45) : tt;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = rgb(tv); ctx.fillRect(0, 0, VW + 1, VH + 1);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = `rgba(206,220,240,${(.25 + (1 - dark) * .35).toFixed(2)})`;
  for (const d of precip) ctx.fillRect(Math.round(d.x), Math.round(d.y), 1, 4);
  ctx.setTransform(1, 0, 0, 1, -ix, -iy);
  if (dark > .3) {
    const kk = (dark - .3) * 1.6 * (1 - oc);
    for (const c of visChunks) for (let k = 0; k < c.stars.length; k++) { const j = c.stars[k], q = k + c.cx * 5 + c.cy * 11, tw = Math.sin(time * (.4 + (q % 5) * .23) + q * 2.1); if (tw > .2) { ctx.fillStyle = `rgba(220,230,255,${((tw - .2) * kk).toFixed(3)})`; ctx.fillRect(c.x0 + j % c.w, c.y0 + ((j / c.w) | 0), 1, 1); } }
  }
  for (const e of emissive) fill(e[0], e[1], e[2], e[3], e[4] || '#ffd27a');
  for (const l of lanterns) { if (!inView(l.x, l.y)) continue; const fl = .8 + Math.sin(time * 4 + l.ph) * .2, a = Math.min(1, l.life / 8); fill(Math.round(l.x), Math.round(l.y), 2, 2, rgba([255, 200, 110], a)); fill(Math.round(l.x), Math.round(l.y), 2, 1, rgba([255, 236, 180], a)); lights.push([l.x + 1, l.y + 1, 9 * fl, .8 * a]); }
  ctx.globalCompositeOperation = 'lighter';
  const lk = clamp(dark * 1.5, .05, 1) * (clearView ? .35 : 1);
  for (const [x, y, r, a] of lights) { if (!inView(x, y, r)) continue; ctx.globalAlpha = clamp(a * lk, 0, 1); ctx.drawImage(glow, x - r, y - r, r * 2, r * 2); }
  for (const f of fireflies) { const b = Math.sin(time * 2.2 + f.ph); if (b > 0) { ctx.globalAlpha = b * clamp(dark * 1.4, 0, 1); ctx.drawImage(glowG, f.x - 4, f.y - 4, 8, 8); ctx.fillStyle = '#eaffb0'; ctx.fillRect(Math.round(f.x), Math.round(f.y), 1, 1); } }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.setTransform(1, 0, 0, 1, 0, 0);
  drawPolitical(visChunks, ix, iy);
}
// The political map lies over the land and its forests, so each country reads as one region of its colour.
// It is drawn to a canvas of its own: with the shaders on it is laid over their finished picture (they read blue
// as water, and a blue country is not a lake); with them off it goes straight over the frame.
let polCv = null, polG = null;
function drawPolitical(visChunks, ix, iy) {
  if (!polCv) { polCv = document.createElement('canvas'); polG = polCv.getContext('2d'); }
  if (polCv.width !== cv.width || polCv.height !== cv.height) { polCv.width = cv.width; polCv.height = cv.height; }
  polG.setTransform(1, 0, 0, 1, 0, 0); polG.globalAlpha = 1; polG.clearRect(0, 0, polCv.width, polCv.height);
  polG.globalAlpha = 1 - clamp(dark, 0, 1) * .45;   // dimmer by night, like the land beneath
  for (const c of visChunks) { const b = chunkBorder(c); if (b) polG.drawImage(b, c.x0 - ix, c.y0 - iy); }
  ctx.drawImage(polCv, 0, 0);
}
