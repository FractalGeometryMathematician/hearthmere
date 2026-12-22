'use strict';
/* Hearthmere: The Atlantic. Shared constants and small helpers. */
let SCALE = 2;
const T = 8, DAY_SEC = 240, SEASON_DAYS = 3, AGE_PER_DAY = 2, SAVE_KEY = 'hearthmere-atlantic-v4', POP_SAFETY = 5200;
const $ = id => document.getElementById(id);
const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }, del(k) { try { localStorage.removeItem(k); } catch (e) { } } };
const cv = $('c'); let ctx = cv.getContext('2d');

const R = (a, b) => a + Math.random() * (b - a), RI = (a, b) => Math.floor(R(a, b + 1)), pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, smooth = t => t * t * (3 - 2 * t);
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const rgb = c => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(3)})`;
function fill(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hash2(x, y) { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
function makeNoise(seed) {
  const r = mulberry32(seed), P = new Uint16Array(512), G = new Float32Array(256);
  for (let i = 0; i < 256; i++) { P[i] = i; G[i] = r(); }
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = P[i]; P[i] = P[j]; P[j] = t; }
  for (let i = 0; i < 256; i++) P[i + 256] = P[i];
  const n2 = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, X = xi & 255, Y = yi & 255;
    const a = G[P[P[X] + Y]], b = G[P[P[X + 1] + Y]], c = G[P[P[X] + Y + 1]], d = G[P[P[X + 1] + Y + 1]];
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return a + (b - a) * u + (c - a + (a - b - c + d) * u) * v;
  };
  return (x, y, oct = 4) => { let s = 0, amp = 1, f = 1, tot = 0; for (let o = 0; o < oct; o++) { s += n2(x * f, y * f) * amp; tot += amp; amp *= .5; f *= 2; } return s / tot; };
}
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];
function dirWord(dx, dy) { const n = ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'north', 'northeast']; return n[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8]; }

// ---------- save compression ----------
// LZW over the UTF-8 bytes, codes packed 15 bits to a character (kept clear of the surrogate range), so a large
// world's save fits in the browser's few megabytes of local storage. Packed strings start with 'Z'.
const LZ_CAP = 1 << 20, lzWidth = n => { let w = 9; while (w < 20 && n > (1 << w)) w++; return w; };
function lzPack(str) {
  const b = new TextEncoder().encode(str), dict = new Map(), out = [];
  let next = 256, acc = 0, nb = 0;
  const emit = (code, wd) => { acc = acc * (1 << wd) + code; nb += wd; while (nb >= 15) { nb -= 15; const p = 2 ** nb, ch = Math.floor(acc / p); out.push(String.fromCharCode(ch + 32)); acc -= ch * p; } };
  if (!b.length) return 'Z0:';
  let w = b[0];
  for (let i = 1; i < b.length; i++) {
    const c = b[i], key = w * 256 + c, hit = dict.get(key);
    if (hit !== undefined) { w = hit; continue; }
    emit(w, lzWidth(next)); if (next < LZ_CAP) dict.set(key, next++); w = c;
  }
  emit(w, lzWidth(next));
  if (nb > 0) out.push(String.fromCharCode(acc * 2 ** (15 - nb) + 32));
  // join in slices: one giant join of millions of one-character strings is slow
  let s = ''; for (let i = 0; i < out.length; i += 65536) s += out.slice(i, i + 65536).join('');
  return 'Z' + b.length + ':' + s;
}
function lzUnpack(z) {
  const colon = z.indexOf(':'), n = +z.slice(1, colon), src = z.slice(colon + 1); if (!n) return '';
  const pre = new Int32Array(LZ_CAP), suf = new Uint8Array(LZ_CAP), fst = new Uint8Array(LZ_CAP), len = new Int32Array(LZ_CAP);
  for (let c = 0; c < 256; c++) { pre[c] = -1; suf[c] = c; fst[c] = c; len[c] = 1; }
  const out = new Uint8Array(n); let pos = 0, next = 256, k = 0, acc = 0, nb = 0;
  const read = wd => { while (nb < wd) { acc = acc * 32768 + (src.charCodeAt(k++) - 32); nb += 15; } nb -= wd; const p = 2 ** nb, v = Math.floor(acc / p); acc -= v * p; return v; };
  const put = code => { const L = len[code]; let c = code; for (let j = pos + L - 1; j >= pos; j--) { out[j] = suf[c]; c = pre[c]; } pos += L; };
  let prev = read(lzWidth(next)); put(prev);
  while (pos < n) {
    const code = read(lzWidth(Math.min(next + 1, LZ_CAP)));
    const fb = code < next ? fst[code] : fst[prev];
    if (next < LZ_CAP) { pre[next] = prev; suf[next] = fb; fst[next] = fst[prev]; len[next] = len[prev] + 1; next++; }
    put(code); prev = code;
  }
  return new TextDecoder().decode(out);
}

// 'a' or 'an' before a word, as it is said: an Imperial gun, an arquebusier, a Spanish ship
const aAn = (w, cap) => { const a = /^[aeiouAEIOU]/.test(String(w)) && !/^(Eu|eu|U[nr]i|uni|One)/.test(String(w)) ? 'an' : 'a'; return cap ? a[0].toUpperCase() + a.slice(1) : a; };
