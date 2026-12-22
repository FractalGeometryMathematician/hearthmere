'use strict';
/* Post-processing in the spirit of a Minecraft shader pack: the finished 2D frame is run through a WebGL pass
   that adds bloom, soft contact shading, drifting cloud shadows, warm-highlight/cool-shadow grading, golden-hour
   light shafts, rippling water with glints, moonlit nights, filmic tone mapping and a vignette.
   It renders at the game's own pixel resolution, so the pixel art stays crisp. G toggles it. */
const Post = (() => {
  let gl = null, fx = null, prog = null, tex = null, tex2 = null, U = {}, on = store.get('hearthmere-shaders') !== 'off', failed = false;
  const VS = `attribute vec2 p; varying vec2 v; void main(){ v = vec2((p.x + 1.) * .5, (1. - p.y) * .5); gl_Position = vec4(p, 0., 1.); }`;
  const FS = `
precision mediump float;
uniform sampler2D u_tex, u_pol; uniform float u_polOn; uniform vec2 u_res, u_cam; uniform float u_time, u_dark, u_golden, u_sunX, u_oc, u_wet, u_bloomK;
varying vec2 v;
vec3 S(vec2 uv) { return texture2D(u_tex, uv).rgb; }
float lum(vec3 c) { return dot(c, vec3(.299, .587, .114)); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
float water(vec3 c) { return step(c.r * 1.35 + .02, c.b) * step(c.g * .8, c.b); }
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
void main() {
  vec2 px = 1. / u_res, uv = v, world = u_cam + uv * u_res;
  vec3 c = S(uv);
  float day = 1. - u_dark;
  // water: a gentle refracting ripple, then sky reflection and sun glints
  float w = water(c);
  if (w > .5) {
    vec2 off = vec2(sin(world.y * .45 + u_time * 1.7), cos(world.x * .38 + u_time * 1.3)) * px * .9;
    vec3 cw = S(uv + off); c = mix(c, cw, water(cw));
    float sky = fbm(world * .02 + vec2(u_time * .03, 0.));
    c = mix(c, c * vec3(.92, 1.02, 1.12) + vec3(.05, .07, .09) * day, .5 * sky);
    float gl = smoothstep(.9, .99, noise(floor(world) * .21 + vec2(u_time * .35, u_time * .15))) * smoothstep(.6, .9, noise(world * .03 + u_time * .05));
    c += vec3(1., .94, .8) * gl * (.45 * day + .2 * u_golden);
  }
  // contact shading: pixels darker than their surroundings (the feet of walls, the shade under trees) deepen
  float l = lum(c), ln = 0.;
  ln += lum(S(uv + vec2(px.x * 2., 0.))) + lum(S(uv - vec2(px.x * 2., 0.))) + lum(S(uv + vec2(0., px.y * 2.))) + lum(S(uv - vec2(0., px.y * 2.)));
  ln += lum(S(uv + px * 3.)) + lum(S(uv - px * 3.)) + lum(S(uv + vec2(px.x, -px.y) * 3.)) + lum(S(uv + vec2(-px.x, px.y) * 3.));
  ln *= .125;
  c *= 1. - clamp((ln - l) * 1.3, 0., .3) * .7;
  // cloud shadows drifting over the land and sea
  float cs = fbm(world * .0045 + vec2(u_time * .011, u_time * .004));
  c *= 1. - smoothstep(.48, .78, cs) * (.14 + u_oc * .22) * day;
  // bloom: bright pixels bleed light, far more at night when lamps and fires are the only light
  vec3 bl = vec3(0.); float th = mix(.8, .38, u_dark);
  for (int i = 0; i < 14; i++) { float a = float(i) * 2.39996, r = 1.2 + float(i) * .85; vec3 s = S(uv + vec2(cos(a), sin(a)) * r * px); bl += max(s - th, 0.) / (1. + r * .12); }
  bl *= 1. / 7.;
  // grading: cool, blue-green shadows and warm, sunlit highlights; a little more colour by day
  float L = lum(c);
  c *= mix(vec3(.84, .96, 1.14), vec3(1.1, 1.02, .86), smoothstep(.12, .72, L));
  c = mix(vec3(lum(c)), c, 1.2 - u_dark * .3 - u_oc * .15);
  // golden hour: warm the world and throw shafts of light from the low sun
  c = mix(c, c * vec3(1.2, 1., .76), u_golden * .55);
  vec2 sun = vec2(u_sunX > 0. ? 1.2 : -.2, -.35), rel = (uv - sun) * vec2(u_res.x / u_res.y, 1.);
  float ang = atan(rel.y, rel.x), dist = length(rel);
  float ray = pow(noise(vec2(ang * 22., u_time * .06)), 2.5) * smoothstep(2.2, .1, dist);
  c += vec3(1., .76, .42) * (ray * .28 + smoothstep(1.8, 0., dist) * .07) * u_golden * (1. - u_oc * .8);
  // moonlight: night is blue, not just dark
  c = mix(c, c * vec3(.72, .86, 1.25) + vec3(.0, .01, .03), u_dark * .7);
  // rain darkens and cools
  c *= 1. - u_wet * .12; c = mix(c, c * vec3(.94, .98, 1.04), u_wet);
  c += u_bloomK * bl * mix(vec3(1., .92, .78), vec3(1., .72, .4), u_dark) * mix(.35, 1.3, u_dark);
  // filmic tone mapping, vignette and a whisper of grain
  c = mix(c, aces(c * 1.12), .65);
  vec2 q = uv - .5; c *= mix(.74, 1., smoothstep(.95, .3, length(q * vec2(1.1, 1.3))));
  // the political map, laid over the finished picture so that no country's colour is taken for water
  if (u_polOn > .5) { vec4 pm = texture2D(u_pol, uv); c = mix(c, pm.rgb, pm.a); }
  c += (hash(uv * u_res + fract(u_time) * 61.) - .5) * .008;
  gl_FragColor = vec4(c, 1.);
}`;
  function init() {
    fx = document.createElement('canvas'); fx.id = 'fx';
    fx.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;image-rendering:pixelated;image-rendering:crisp-edges;will-change:transform';
    cv.after(fx);
    gl = fx.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: false });
    if (!gl) return fail('no WebGL');
    const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; } return s; };
    const vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS); if (!vs || !fs) return fail('shader');
    prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return fail('link');
    gl.useProgram(prog);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const [k, val] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
    tex2 = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex2);
    for (const [k, val] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
    gl.activeTexture(gl.TEXTURE0);
    for (const n of ['u_tex', 'u_pol', 'u_polOn', 'u_res', 'u_cam', 'u_time', 'u_dark', 'u_golden', 'u_sunX', 'u_oc', 'u_wet', 'u_bloomK']) U[n] = gl.getUniformLocation(prog, n);
    fx.addEventListener('webglcontextlost', e => { e.preventDefault(); fail('context lost'); });
    resize(); show();
  }
  function fail(why) { failed = true; console.warn('shaders off:', why); if (fx) fx.style.display = 'none'; cv.style.visibility = ''; return false; }
  function show() { if (!fx) return; const use = on && !failed; fx.style.display = use ? '' : 'none'; cv.style.visibility = use ? 'hidden' : ''; }
  function resize() { if (!gl || failed) return; fx.width = cv.width; fx.height = cv.height; fx.style.width = cv.style.width; fx.style.height = cv.style.height; gl.viewport(0, 0, fx.width, fx.height); }
  const bump = (h, c, w) => Math.exp(-(((h - c) / w) ** 2));
  function frame(time) {
    if (!on || failed) return;
    if (!gl) { init(); if (failed) return; }
    if (fx.width !== cv.width || fx.height !== cv.height) resize();
    fx.style.transform = cv.style.transform;
    const hr = hour();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, cv);
    gl.uniform1i(U.u_tex, 0);
    const pol = typeof polCv !== 'undefined' && polCv && polCv.width === cv.width && polCv.height === cv.height ? polCv : null;
    if (pol) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex2); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pol); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); }
    gl.uniform1i(U.u_pol, 1); gl.uniform1f(U.u_polOn, pol ? 1 : 0);
    gl.uniform2f(U.u_res, cv.width, cv.height);
    gl.uniform2f(U.u_cam, Math.floor(cam.x), Math.floor(cam.y));
    gl.uniform1f(U.u_time, time % 1000);
    gl.uniform1f(U.u_dark, clamp(dark, 0, 1));
    gl.uniform1f(U.u_golden, Math.max(bump(hr, 6.6, 1.3), bump(hr, 18.4, 1.4)) * (1 - clamp(dark - .35, 0, 1)));
    gl.uniform1f(U.u_sunX, hr < 12.5 ? 1 : -1);
    gl.uniform1f(U.u_oc, S ? overcast() : 0);
    gl.uniform1f(U.u_wet, S ? precipAmt() : 0);
    gl.uniform1f(U.u_bloomK, typeof clearView !== 'undefined' && clearView ? .3 : 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function toggle() { on = !on; store.set('hearthmere-shaders', on ? 'on' : 'off'); if (on && !gl) init(); show(); return on; }
  return { frame, resize, toggle, get on() { return on && !failed; } };
})();
