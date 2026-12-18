'use strict';
const $ = id => document.getElementById(id);
const cv = $('gl'), gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
const floatOK = gl && gl.getExtension('EXT_color_buffer_float');
if (!floatOK) { $('fail').hidden = false; $('ui').hidden = true; throw new Error('WebGL 2 with float targets is unavailable'); }
const calmMotion = matchMedia('(prefers-reduced-motion: reduce)').matches, COARSE = matchMedia('(pointer: coarse)'), SHEET = matchMedia('(max-aspect-ratio: 1/1)'); // same query as the bottom sheet in style.css

/* ---------- small maths ---------- */
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const rnd = n => { const x = Math.sin(n * 91.345 + 47.13) * 47453.5453; return x - Math.floor(x); };
const lin = hex => [1, 3, 5].map(i => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
const toS = c => Math.round(255 * clamp(c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055));
function mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; }
function invert(m) { // Gauss-Jordan is plenty for one matrix a frame
  const a = [0, 1, 2, 3].map(r => [0, 1, 2, 3].map(c => m[c * 4 + r]).concat([0, 1, 2, 3].map(c => +(c === r))));
  for (let i = 0; i < 4; i++) { let p = i; for (let r = i + 1; r < 4; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r;[a[i], a[p]] = [a[p], a[i]]; const d = a[i][i]; a[i] = a[i].map(x => x / d); for (let r = 0; r < 4; r++) if (r !== i) { const f = a[r][i]; a[r] = a[r].map((x, c) => x - f * a[i][c]); } }
  const o = new Float32Array(16); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) o[c * 4 + r] = a[r][c + 4]; return o;
}

/* ---------- programs and meshes ---------- */
function program(vs, fs, def = '') {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const sh = gl.createShader(t); gl.shaderSource(sh, '#version 300 es\n' + def + s); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); gl.attachShader(p, sh);
  }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = [gl.getUniformLocation(p, a.name), a.type, a.size]; }
  return { p, u };
}
const C = GLSL_COMMON, M = GLSL_COMMON + GLSL_MOVE;
const VS_PETAL = M + VS_PETAL_HEAD + VS_PETAL_MAIN, FS_PETAL_FULL = C + PETAL_SHADE + FS_PETAL;
const P = {
  petal: program(VS_PETAL, FS_PETAL_FULL), soft: program(VS_PETAL, FS_PETAL_FULL, '#define SOFT\n'), dots: program(M + VS_PETAL_HEAD + PETAL_SHADE + VS_PETAL_MAIN, FS_DOT, '#define DOTS\n'), pick: program(VS_PETAL, 'precision highp float;' + FS_PICK, '#define PICK\n'),
  stem: program(M + VS_STEM, C + FS_STEM), stamen: program(M + VS_STAMEN, C + FS_STAMEN),
  sky: program(VS_FULL, C + FS_SKY), water: program(C + VS_WATER, C + FS_WATER), mote: program(C + VS_MOTE, C + FS_MOTE), post: program(VS_FULL, C + FS_POST), string: program(M + VS_STRING, C + FS_STRING),
};
const buffer = (data, t = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, data, gl.STATIC_DRAW); return b; };
function grid(nu, nv, f) {
  const v = [], ix = []; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) v.push(...f(i / nu, j / nv));
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
  return { v, ix };
}
function mesh(size, v, ix, mode) { gl.bindVertexArray(null); return { size, vb: buffer(new Float32Array(v)), ib: ix && buffer(new Uint16Array(ix), gl.ELEMENT_ARRAY_BUFFER), n: ix ? ix.length : v.length / size, mode: mode ?? gl.TRIANGLES }; }
const petalGrid = (a, b) => { const g = grid(a, b, (u, v) => [.004 + u * .994, v * 2 - 1, 0, 0]); return mesh(4, g.v, g.ix); };
function threads() {
  const v = [];
  for (let k = 0; k < 46; k++) { const s = (k + .5) / 46 * 2 - 1, j = (rnd(k) - .5) * .03; for (let i = 0; i < 44; i++) for (const q of [i, i + 1]) { const u = q / 44; v.push(.005 + u * .985, clamp(s + j * Math.sin(u * 9 + k), -1, 1), (rnd(k + 60) - .5) * .18, 0); } }
  for (let k = 0; k < 420; k++) { const u = .08 + .9 * rnd(k + 900), sd = k % 2 ? 1 : -1, r = rnd(k + 400); v.push(u, sd, 0, 0, clamp(u + (r - .3) * .07, 0, 1.0), sd * (1.08 + r * .42), (rnd(k + 77) - .5) * 1.6, 0); }
  for (let k = 0; k < 240; k++) { const u = .1 + .85 * rnd(k + 2000), s = (rnd(k + 2500) - .5) * 2, d = s > 0 ? 1 : -1; v.push(u, s, 0, 0, Math.min(u + .035, 1), clamp(s + d * .13, -1, 1), 0, 0); }
  return mesh(4, v, null, gl.LINES);
}
function dust(n) { const v = []; for (let i = 0; i < n; i++) { const e = rnd(i + .3) < .22; v.push(Math.pow(rnd(i), .85), e ? (rnd(i * 3.1) < .5 ? -1 : 1) * (1 - rnd(i * 1.7) ** 2 * .12) : rnd(i * 3.1) * 2 - 1, (rnd(i * 5.7) - .5) * (rnd(i * 2.3) < .08 ? 2.4 : .35), rnd(i * 7.9)); } return mesh(4, v, null, gl.POINTS); }
function hairs() {
  const v = []; for (let k = 0; k < 400; k++) { const u = .06 + .93 * rnd(k + 700) ** .8, s = k % 2 ? 1 : -1, r = rnd(k + 410), l = (.05 + .17 * r) * (rnd(k + 52) < .08 ? 2.3 : 1); v.push(u, s, 0, 0, clamp(u + (rnd(k + 91) - .4) * .09, 0, 1), s * (1 + l * 1.5), (rnd(k + 77) - .5) * 2.6, 0); }
  return mesh(4, v, null, gl.LINES);
}
function scatter(n, size, more = []) { const v = []; for (let i = 0; i < n; i++) v.push(rnd(i + 11), rnd(i + 5001) * 6.28319, ...more); return mesh(size, v, null, gl.POINTS); }
function stamenDust() { const v = []; for (let i = 0; i < 900; i++) { const a = rnd(i + 31) < .5; v.push(a ? rnd(i + 9) * 2 - 1 : rnd(i + 9), rnd(i + 777) * 6.28319, +a, 0); } return mesh(4, v, null, gl.POINTS); }
function stamenMesh(nt, na) {
  const a = grid(nt, 6, (t, k) => [t, k * 6.28319, 0, 0]), b = grid(na, 9, (t, k) => [t * 2 - 1, k * 6.28319, 1, 0]), o = a.v.length / 4;
  return mesh(4, a.v.concat(b.v), a.ix.concat(b.ix.map(i => i + o)));
}
const stemG = (a, b) => { const g = grid(a, b, (t, k) => [t, k * 6.28319]); return mesh(2, g.v, g.ix); };
const G = { petal: petalGrid(56, 22), petalLo: petalGrid(16, 6), threads: threads(), dust: dust(10000), hairs: hairs(), stemDust: scatter(3600, 2), stamenDust: stamenDust(), stamen: stamenMesh(14, 12), stamenLo: stamenMesh(4, 4), stem: stemG(40, 10), stemLo: stemG(10, 5) };
const motes = (() => { const v = []; for (let i = 0; i < 900; i++) v.push(rnd(i), rnd(i + 5e3), rnd(i + 9e3), rnd(i + 2e4)); return mesh(4, v, null, gl.POINTS); })();

const inst = locs => ({ locs, b: gl.createBuffer(), n: 0, vao: new Map() });
const I = { petals: inst(4), leaves: inst(4), stamens: inst(4), stems: inst(3), fPetals: inst(4), fStamens: inst(4), fStems: inst(3) };
const fill = (o, data) => { gl.bindBuffer(gl.ARRAY_BUFFER, o.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW); o.n = data.length / (o.locs * 4); };
function draw(m, o, part = 1) {
  if (o && !o.n) return;
  const key = o || m; key.vao ||= new Map(); let va = key.vao.get(m);
  if (!va) {
    key.vao.set(m, va = gl.createVertexArray()); gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, m.vb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, m.size, gl.FLOAT, false, 0, 0);
    if (m.ib) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib);
    if (o) { gl.bindBuffer(gl.ARRAY_BUFFER, o.b); for (let i = 0; i < o.locs; i++) { gl.enableVertexAttribArray(3 + i); gl.vertexAttribPointer(3 + i, 4, gl.FLOAT, false, o.locs * 16, i * 16); gl.vertexAttribDivisor(3 + i, 1); } }
  }
  gl.bindVertexArray(va); const k = o ? o.n : 1;
  if (m.ib) gl.drawElementsInstanced(m.mode, m.n, gl.UNSIGNED_SHORT, 0, k); else gl.drawArraysInstanced(m.mode, 0, Math.floor(m.n * part / 2) * 2, k);
}
const emptyVAO = gl.createVertexArray();
const full = (mode = gl.TRIANGLES, n = 3) => { gl.bindVertexArray(emptyVAO); gl.drawArrays(mode, 0, n); };

/* ---------- state ---------- */
const store = { get() { try { return localStorage.getItem('lys.2'); } catch { return null; } }, set(v) { try { localStorage.setItem('lys.2', v); } catch { /* private mode */ } } };
let goal = (location.hash.length > 1 && decodeGenome(location.hash.slice(1))) || (store.get() && decodeGenome(store.get())) || { ...START };
const now = {}; const seen = {}; // `now` eases towards `goal`
for (const k in goal) if (k !== 'name') now[k] = COLOURS.has(k) ? lin(goal[k]) : goal[k];
now.life = calmMotion ? goal.life : 0;
const weight = [0, 1, 2, 3].map(i => +(i === goal.matter));
let dirty = true, time = 20, paused = false, calm = calmMotion ? 1 : 0, stillFor = 0, living = false, shedding = 0;

/* ---------- planting ---------- */
const strings = mesh(4, [0, 0, 0, 0], null, gl.LINES);
let flowers = [], heart = [0, 2, 0], rest = [0, 2, 0], fieldFlowers = [], fieldDirty = true, fieldKey = '';
function updateField() { // skip the field flowers that are behind or far outside the view
  const { yaw, pitch, hfov, eye } = view, all = Math.abs(pitch) > .4; // looking steeply up or down, nearly everything can be in view if (!eye) return;
  const key = all + '|' + Math.round(yaw * 80) + '|' + Math.round(hfov * 60) + '|' + Math.round(eye[0] * 8) + '|' + Math.round(eye[2] * 8);
  if (!fieldDirty && key === fieldKey) return; fieldKey = key; fieldDirty = false;
  const fp = [], fs = [], ft = [], cy = Math.sin(yaw), cz = Math.cos(yaw);
  for (const f of fieldFlowers) {
    const p = f.p, ox = p[0] - eye[0], oz = p[2] - eye[2], fwd = -(ox * cy + oz * cz), right = ox * cz - oz * cy, d = Math.hypot(ox, oz) || 1, R = 2.2 * f.sc + .3;
    // test the flower's bounding cylinder against the camera's horizontal field of view
    if (!all && d > R && (fwd < -R || Math.atan2(Math.abs(right), fwd) > hfov + .04 + Math.asin(R / d))) continue;
    ft.push(...f.st);
    for (let l = 0; l < 2; l++) for (let q = 0; q < 3; q++) fp.push(...p, f.sc, ...f.ax, f.a * 5 + q * 2.0944 + l * 1.0472, 0, l, rnd(f.i * 6 + l * 3 + q), 0, f.i, 0, 1, f.hu);
    if (f.near) for (let q = 0; q < 7; q++) fs.push(...p, f.sc, ...f.ax, q * 1.0472 + f.a * 5, +(q === 6), 0, rnd(f.i * 7 + q), 0, f.i, 0, 1, 0);
  }
  fill(I.fPetals, fp); fill(I.fStamens, fs); fill(I.fStems, ft);
}
/* same sway as the vertex shader, so the camera rides with the flower */
function swayed(p) {
  const w = now.wind * (calmMotion ? .25 : 1), h = Math.max(p[1] + .4, 0) ** 2 * w, t = time;
  const a = Math.sin(t * .8 + p[0] * .35 + p[2] * .5) + .45 * Math.sin(t * 1.9 + p[0] * .9), b = Math.sin(t * .63 + p[2] * .4 + 2) + .4 * Math.sin(t * 1.57 + p[0] * .5);
  return add(p, [a * .032 * h, -Math.abs(a) * .006 * h, b * .026 * h]);
}
function plant() {
  const pet = [], lea = [], sta = [], ste = [], g = now, H = g.height;
  const el = mix(.14, g.posture > 0 ? 1.35 : -1.2, Math.abs(g.posture));
  const axisAt = (az, e) => [Math.sin(az) * Math.cos(e), Math.sin(e), Math.cos(az) * Math.cos(e)];
  const root = [.12, -.35, -.45], top = [0, H, 0], ax0 = axisAt(-.12, el), L = g.length * mix(1, .7, clamp((g.count - 2) / 5));
  const bend = add(add(top, ax0, -.75 * L), [0, -.12, 0]); bend[1] = Math.max(bend[1], H * .45);
  const along = t => { const m = 1 - t; return [0, 1, 2].map(i => m * m * root[i] + 2 * m * t * bend[i] + t * t * top[i]); };
  ste.push(...root, .034, ...bend, 1, ...top, 1); flowers = [];
  const n = Math.ceil(g.count - .01);
  for (let i = 0; i < n; i++) {
    const s = clamp(g.count - i), k = .95 - .02 * i; let pos = top, ax = ax0, sc = L;
    if (i) {
      const az = (i % 2 ? 1 : -1) * (1.15 + .55 * rnd(i + 3)) + (i > 3 ? Math.PI * .55 : 0), t = clamp(.9 - i * .085, .3, 1), a = along(t), out = axisAt(az, 0), reach = (.4 + .1 * i) * L;
      ax = norm(axisAt(az * .9, el * (.85 + .3 * rnd(i)) + .12 * (rnd(i + 8) - .5)));
      pos = add(add(a, out, reach), [0, .24 - i * .05 + g.posture * .16, 0]); pos[1] = Math.max(pos[1], .75); sc = L * k * s;
      if (g.ages > 0 && i < 5) { // a loose spray: two more blooms, one past its best, one still to come
        const w = i === 3, to = [0, [-.72 * L, H * .5, .1], [.86 * L, H * .84, .05], [.8 * L, H * .43, 0], [.42 * L, H * 1.04 + .12 * L, -.35]][i];
        pos = mix3(pos, to, g.ages); ax = norm(mix3(ax, [0, [-.45, -.18, .85], [.5, .04, .85], [.22, -.94, .22], [.25, .95, .12]][i], g.ages)); sc *= mix(1, [1, 1, 1, .86, .74][i], g.ages);
      }
      ste.push(...a, .02, ...add(mix3(a, pos, .5), [0, g.posture < -.2 ? .3 : -.02, 0]), i, ...pos, smooth(0, .7, s));
    }
    flowers.push({ pos, ax, sc, i });
    const lo = i ? mix((rnd(i + 20) - .62) * .16, i === 3 ? .42 : i === 4 ? -.46 : 0, g.ages) : 0, az0 = rnd(i + 40) * 6.28, nl = Math.ceil(g.layers - .01);
    for (let l = 0; l < nl; l++) for (let p = 0; p < 3; p++) pet.push(...pos, sc * clamp(g.layers - l) * (1 - .07 * Math.max(0, l - 1)), ...ax, az0 + p * 2.0944 + l * 1.0472 + (l > 1 ? .35 * (l - 1) : 0) + (rnd(i * 9 + l * 3 + p) - .5) * .16, 0, l, rnd(i * 31 + l * 7 + p + .5), lo, i, l * 3 + p, 0, 0);
    for (let p = 0; p < 7; p++) sta.push(...pos, sc, ...ax, p === 6 ? 1 : az0 + p * 1.0472 + (rnd(i * 7 + p) - .5) * .3, +(p === 6), 0, rnd(i * 13 + p), lo, i, 0, 0, 0);
  }
  const nl = Math.ceil(g.leaves - .01);
  for (let i = 0; i < nl; i++) { const t = .16 + .62 * (i + .5) / Math.max(g.leaves, 1), a = along(t), d = norm(sub(along(t + .02), a)); lea.push(...a, (1.02 - .55 * t) * clamp(g.leaves - i), ...d, i * 2.4 + .6, 1, 0, rnd(i + 70), 0, 0, 0, 0, 0); }
  fill(I.petals, pet); fill(I.leaves, lea); fill(I.stamens, sta); fill(I.stems, ste);

  const st = []; for (let k = 0, made = 0; k < 9000 && made < 2600 && flowers.length > 1; k++) {
    const a = flowers[rnd(k + 1) * flowers.length | 0], b = flowers[rnd(k + 2.5) * flowers.length | 0], ang = rnd(k + 7.1) * 6.2832, rad = Math.sqrt(rnd(k + 3.7)) * .72 * L;
    const x = a.pos[0] + a.ax[0] * .4 * L + Math.cos(ang) * rad, y = a.pos[1] + a.ax[1] * .4 * L + Math.sin(ang) * rad, x2 = b.pos[0] + b.ax[0] * .4 * L + (rnd(k + 9.3) - .5) * L, d = Math.abs(x - x2);
    if (d < .25 || d > 1.7 || y < .5 || Math.abs(y - b.pos[1] - b.ax[1] * .4 * L) > .95 * L) continue;
    const z = -.6 - rnd(k + 4.4) * .4, s = .3 + .6 * rnd(k + 6.6); st.push(x, y, z, s, x2, y, z, s); made++;
  }
  strings.n = st.length / 4; gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, strings.vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(st), gl.DYNAMIC_DRAW);

  fieldFlowers = []; fieldDirty = true;
  for (let i = 0, N = Math.round(g.field); i < N; i++) {
    const a = i * 2.39996 + rnd(i) * .7, r = 8.2 + 27 * Math.pow((i + .5) / 160, .75) + rnd(i + 11) * 2, h = H * (.5 + .6 * rnd(i + 33)), p = [Math.sin(a) * r, h, -Math.cos(a) * r];
    const ax = axisAt(rnd(i + 5) * 6.28, el + (rnd(i + 6) - .5) * .5), sc = L * (.8 + .35 * rnd(i + 9)), hu = (rnd(i + 14) - .5) * 4.4 * g.kin;
    fieldFlowers.push({ p, ax, sc, hu, a, i, near: r < 22, st: [p[0] + .2, -.3, p[2] + .1, .028, ...add(p, ax, -.6), i, ...p, 1] });
  }
  rest = add(add(top, ax0, (.32 + .6 * g.tube) * L), norm(cross(ax0, norm(cross([0, 1, 0], ax0)))), .12 * L);
}

/* ---------- light of the hour ---------- */
const HOURS = [[0, '#0d1a38', '#2b4868', '#8fb0ea', .55], [4.6, '#22305e', '#7a6f95', '#b79ac0', .5], [6.2, '#6f86bd', '#e9bdb6', '#ffc8a0', 1], [8.5, '#86b1d6', '#efe2d6', '#fff0d8', 1.15], [13, '#78b0d8', '#dbe8ee', '#fffaf0', 1.25], [17.6, '#6d93c0', '#f2cb98', '#ffbd76', 1.2], [19.8, '#34366f', '#cc6f7e', '#ff8f6c', .95], [21.6, '#141d42', '#41507e', '#a6b2f2', .55], [24, '#0d1a38', '#2b4868', '#8fb0ea', .55]].map(([h, z, o, s, k]) => [h, lin(z), lin(o), lin(s).map(x => x * k)]);
function light(h) {
  let i = 0; while (i < HOURS.length - 2 && h > HOURS[i + 1][0]) i++;
  const a = HOURS[i], b = HOURS[i + 1], t = smooth(0, 1, (h - a[0]) / (b[0] - a[0])), day = clamp(Math.sin((h - 5.5) / 14.5 * Math.PI), -.2, 1), az = -.75 + (h - 12) * .07;
  // in full darkness the flower is lit like a studio still life, from the front, and the sky is plain black
  const D = now.dark, zen = mix3(a[1], b[1], t), hor = mix3(a[2], b[2], t), sun = mix3(a[3], b[3], t), dir = norm([Math.sin(az), .34 + .75 * Math.max(day, .12), -Math.cos(az)]);
  return { uDark: D, uSkyZ: zen.map(x => x * (1 - D)), uSkyH: hor.map(x => x * (1 - D)), uZen: mix3(zen, [.34, .34, .38], D * .85), uHor: mix3(hor, [.46, .45, .46], D * .85), uSun: mix3(sun, [1.15, 1.1, 1.06], D * .75), uSunDir: norm(mix3(dir, [-.42, .62, .72], D)), uNight: 1 - smooth(4.4, 6.2, h) + smooth(19.6, 21.6, h) };
}

/* ---------- targets ---------- */
let W = 1, H = 1, quality = 1; const T = {};
function tex(w, h, f, filter, mips) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, f, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; }
function rb(w, h, f, s) { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, f, w, h); return r; }
function target(w, h, samples, mips) {
  const t = { w, h, tex: tex(w, h, gl.RGBA16F, gl.LINEAR, mips), fb: gl.createFramebuffer() };
  gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
  if (samples) { t.ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, t.ms); t.c = rb(w, h, gl.RGBA16F, samples); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, t.c); }
  t.d = rb(w, h, gl.DEPTH_COMPONENT24, samples); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, t.d); return t;
}
const drop = t => { if (!t) return; gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); gl.deleteFramebuffer(t.ms || null); gl.deleteRenderbuffer(t.c || null); gl.deleteRenderbuffer(t.d); };
const SAMPLES = Math.min(2, gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)[0] || 0);
function size(w, h) { W = cv.width = w; H = cv.height = h; drop(T.scene); drop(T.ref); T.scene = target(w, h, SAMPLES, true); T.ref = target(Math.ceil(w / 2), Math.ceil(h / 2), 0); }
function fit() { // phones and tablets trade a little pixel density for a steady frame rate
  const d = Math.min(devicePixelRatio || 1, 2), px = innerWidth * innerHeight * d * d, k = d * Math.min(1, Math.sqrt((COARSE.matches ? 1.6e6 : 2.6e6) * quality / px));
  const w = Math.max(2, Math.round(innerWidth * k)), h = Math.max(2, Math.round(innerHeight * k)); if (w !== W || h !== H) size(w, h);
}
const pickT = (() => { const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex(1, 1, gl.RGBA8, gl.NEAREST), 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb(1, 1, gl.DEPTH_COMPONENT24, 0)); return fb; })();
const pluckData = new Float32Array(16 * 8 * 4), pluckTex = tex(16, 8, gl.RGBA32F, gl.NEAREST);

/* ---------- camera ---------- */
const cam = { yaw: .25, pitch: .06, dist: 5.9, tYaw: .2, tPitch: .04, tDist: 5.9, look: [0, 1.6, 0], lift: 0, side: 0, fit: 0 };
const FAR = 7.6, NEAR = .04;
let view = {};
function camera(dt) {
  const k = 1 - Math.exp(-dt * 5); cam.yaw += (cam.tYaw - cam.yaw) * k; cam.pitch += (cam.tPitch - cam.pitch) * k; cam.dist *= (cam.tDist / cam.dist) ** k;
  const inside = 1 - smooth(.25, 2.6, cam.dist), aspect = W / H;
  const idle = calmMotion ? 0 : Math.sin(time * .11) * .09 * (1 - inside * .6), far = smooth(1.5, 5, cam.dist);
  heart = add(rest, sub(swayed([0, now.height, 0]), [0, now.height, 0]));
  const aim = mix3(heart, [0, now.height * .74 + now.ages * .02, 0], far); cam.look = cam.look.map((x, i) => x + (aim[i] - x) * (1 - Math.exp(-dt * mix(40, 4, far))));
  const y = cam.yaw + idle, p = cam.pitch, dir = [Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)];
  // on tall screens widen the lens until the whole bouquet fits; with the sheet open, fit it in the space above the controls
  const sheet = SHEET.matches, shown = !$('panel').hidden, free = sheet && shown ? clamp(1 - $('panel').offsetHeight / innerHeight, .3, 1) : 1, column = shown && !sheet ? $('panel').offsetWidth / innerWidth : 0;
  const fit = Math.max(1, 1.2 / (aspect * (1 - column)), free < 1 ? .95 / (free - .03) : 0), dist = cam.dist; cam.fit = cam.fit ? cam.fit + (fit - cam.fit) * k : fit;
  cam.lift += ((free < 1 ? (1 - free) * far : 0) - cam.lift) * k; cam.side += (column - cam.side) * k;
  const eye = add(cam.look, dir, dist); eye[1] = Math.max(eye[1], .16);
  const z = norm(sub(eye, cam.look)), x = norm(cross([0, 1, 0], z)), u = cross(z, x), fov = mix(34, 82, inside), wide = mix(1, cam.fit, far), f = 1 / Math.tan((fov * Math.PI / 180) / 2) / wide, n = .012 + .05 * (1 - inside), F = 120;
  const pr = new Float32Array([f * H / W, 0, 0, 0, 0, f, 0, 0, cam.side, -cam.lift, (F + n) / (n - F), -1, 0, 0, 2 * F * n / (n - F), 0]);
  const V = new Float32Array([x[0], u[0], z[0], 0, x[1], u[1], z[1], 0, x[2], u[2], z[2], 0, -dot(x, eye), -dot(u, eye), -dot(z, eye), 1]);
  const VP = mul(pr, V), mir = new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  view = { eye, VP, IVP: invert(VP), RVP: mul(VP, mir), inside, dist, wide, yaw: y, pitch: p, hfov: Math.atan((1 + Math.abs(cam.side)) * aspect / f), rd: view.rd || [0, 0, -1] };
}
function ray(px, py) { const a = view.IVP, q = [px * 2 - 1, 1 - py * 2, 1, 1], o = [0, 1, 2, 3].map(r => a[r] * q[0] + a[4 + r] * q[1] + a[8 + r] + a[12 + r]); return norm(sub([o[0] / o[3], o[1] / o[3], o[2] / o[3]], view.eye)); }

/* ---------- hand, breath, stillness ---------- */
const hand = { x: .5, y: .5, has: false, speed: 0, last: null };
const ripples = new Float32Array(32).fill(-99); let rip = 0; const landings = [];
const ripple = (x, z, t, a) => { ripples.set([x, z, t, a], (rip++ % 8) * 4); };
function feel(dt) {
  const d = ray(hand.x, hand.y), reach = Math.hypot(...sub(view.eye, heart)), p = add(view.eye, d, Math.max(reach, .25));
  let v = hand.last && hand.has ? sub(p, hand.last).map(x => clamp(x / dt, -6, 6)) : [0, 0, 0]; if (drag.on) v = v.map(x => x * .35); hand.last = p;
  const s = Math.min(Math.hypot(...v), 4); hand.speed += (s - hand.speed) * (1 - Math.exp(-dt * 7));
  stillFor = s > .12 || drag.on ? 0 : stillFor + dt;
  const aim = calmMotion ? 1 : stillFor > 1.6 ? 1 : stillFor > 0 ? calm : 0; calm += (aim - calm) * (1 - Math.exp(-dt * (aim > calm ? .42 : .22)));
  if (d[1] < -.02 && s > 1.2) { const t = -view.eye[1] / d[1], q = add(view.eye, d, t); if (t < reach * .97 && time - (hand.rt || 0) > .35) { hand.rt = time; ripple(q[0], q[2], time, .35); } }
  return d;
}
function pluck(f, p, quiet) {
  const o = (f * 16 + p) * 4, dt = time - pluckData[o]; if (pluckData[o + 1] > 0 && dt < 14) return;
  const fl = flowers[f]; if (!fl) return;
  const h = Math.max(fl.pos[1] + fl.ax[1] * .3 * fl.sc - .05, .05); let t = .1; while (.55 * (t - (1 - Math.exp(-2 * t)) / 2) < h && t < 8.4) t += .02;
  pluckData[o] = time; pluckData[o + 1] = t; landings.push([time + t, fl.pos[0] + fl.ax[0] * .4, fl.pos[2] + fl.ax[2] * .4]);
  gl.bindTexture(gl.TEXTURE_2D, pluckTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 16, 8, gl.RGBA, gl.FLOAT, pluckData);
  if (!quiet || Math.random() < .5) Sound.note(p + f * 2, now.hour);
}
function pick(px, py) {
  const s = [W, 0, 0, 0, 0, H, 0, 0, 0, 0, 1, 0, -(px * 2 - 1) * W, -(1 - py * 2) * H, 0, 1];
  gl.bindFramebuffer(gl.FRAMEBUFFER, pickT); gl.viewport(0, 0, 1, 1); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  use(P.pick, { ...frameU, uVP: mul(s, view.VP) }); draw(G.petal, I.petals);
  const o = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, o); return o[0] ? [o[0] - 1, o[1] - 1] : null;
}

/* ---------- drawing ---------- */
let frameU = {};
function use(pr, vals) {
  gl.useProgram(pr.p); let unit = 0;
  for (const k in pr.u) {
    const [l, t, n] = pr.u[k], v = vals[k]; if (v === undefined) throw new Error('missing uniform ' + k);
    if (t === gl.FLOAT) gl.uniform1f(l, v); else if (t === gl.FLOAT_VEC2) gl.uniform2fv(l, v); else if (t === gl.FLOAT_VEC3) gl.uniform3fv(l, v); else if (t === gl.FLOAT_VEC4) gl.uniform4fv(l, v);
    else if (t === gl.FLOAT_MAT4) gl.uniformMatrix4fv(l, false, v); else { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(l, unit++); }
  }
  gl.activeTexture(gl.TEXTURE0);
}
function world(u, mirror) {
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND);
  const hi = mirror ? G.petalLo : G.petal, w3 = weight[3], field = u.uDark < .99 || u.uCalm > .3, dots = w3 > .5, part = (mirror ? .2 : 1) * Math.min(1, 30 / Math.max(1, I.petals.n)), g = { ...u, uGrain: w3, uPt: u.uPt * 1.95, uGlow: u.uGlow + .38 * u.uNight }; // points and threads keep a faint light of their own at night
  use(P.stem, g); draw(dots ? G.stemDust : mirror ? G.stemLo : G.stem, I.stems); if (field) draw(G.stemLo, I.fStems);
  use(P.stamen, g); draw(dots ? G.stamenDust : mirror ? G.stamenLo : G.stamen, I.stamens); if (field) draw(G.stamenLo, I.fStamens);
  if (w3 < .99) { use(P.petal, { ...u, uWeight: Math.min(1, (1 - w3) * 1.4) }); draw(hi, I.leaves); }
  if (weight[0] + weight[1] > .01) { use(P.petal, { ...u, uWeight: Math.min(1, weight[0] + (weight[1] > .5 ? 1 : weight[1])) }); draw(G.petalLo, I.fPetals); }
  if (weight[0] > .01) { use(P.petal, { ...u, uWeight: weight[0] }); draw(hi, I.petals); }
  if (weight[2] > .01) { use(P.petal, { ...u, uWeight: weight[2], uGlow: u.uGlow + .45 * u.uNight }); draw(G.threads, I.petals); draw(G.petalLoLines, I.fPetals); }
  if (w3 > .01) {
    use(!mirror && w3 > .985 ? P.dots : P.petal, { ...g, uWeight: w3 }); draw(G.dust, I.petals, part); draw(G.dust, I.leaves, mirror ? .1 : .4); if (field) draw(G.dustLo, I.fPetals, mirror ? .4 : 1);
    if (!mirror) {
      use(P.petal, { ...u, uWeight: w3, uGlow: g.uGlow }); draw(G.hairs, I.petals);
    }
  }
}
G.petalLoLines = (() => { const v = []; for (let k = 0; k < 13; k++) for (let i = 0; i < 12; i++) for (const q of [i, i + 1]) v.push(.005 + q / 12 * .985, (k + .5) / 13 * 2 - 1, 0, 0); return mesh(4, v, null, gl.LINES); })();
G.dustLo = dust(500);
function drawStrings(u) { // after the water, which would otherwise cover them
  if (weight[3] < .01 || !strings.n) return;
  gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false);
  use(P.string, { ...u, uWeight: weight[3] * smooth(.15, .45, now.life) }); draw(strings); gl.depthMask(true); gl.disable(gl.BLEND);
}
function softPetals(u) {
  if (weight[1] < .01) return;
  const dark = clamp(1 - (dot(u.uSkyH, [.3, .5, .2]) - .08) / .3); gl.enable(gl.BLEND); gl.depthMask(false); gl.blendEquationSeparate(gl.FUNC_ADD, gl.MIN);
  if (dark < .98) { gl.blendFunc(gl.DST_COLOR, gl.ZERO); use(P.soft, { ...u, uXray: 0, uWeight: weight[1] * (1 - dark) }); draw(G.petal, I.petals); }
  if (dark > .02) { gl.blendFunc(gl.ONE, gl.ONE); use(P.soft, { ...u, uXray: 1, uWeight: weight[1] * dark }); draw(G.petal, I.petals); }
  gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND); gl.depthMask(true);
}
function render() {
  updateField();
  const g = now, L = light(g.hour);
  const pt = H * .0052 * 1.35 / view.wide;
  const base = frameU = {
    ...L, uEye: view.eye, uT: time, uMist: g.mist, uVP: view.VP, uIVP: view.IVP, uWind: g.wind * (calmMotion ? .25 : 1), uLife: g.life, uCalm: calm, uPluck: pluckTex,
    uTube: g.tube, uFlare: g.flare, uWidth: g.width, uPoint: g.point, uRuffle: g.ruffle, uTwist: g.twist, uPt: pt, uGrain: 0, uClip: 0,
    cPetal: g.petal, cEdge: g.edge, cThroat: g.throat, cBack: g.back, cSpot: g.spot, cVein: g.vein, cLeaf: g.leaf, cAnther: g.anther, cFil: g.fil,
    uEdgeW: g.edgeW, uThroatS: g.throatS, uSpots: g.spots, uSpotSize: g.spotSize, uVeins: g.veins, uBand: g.band, uSheen: g.sheen, uGlow: g.glow * (.35 + .65 * L.uNight) * 1.3, uTrans: g.trans, uXray: 0,
    uStam: g.stam, uSpread: g.spread, uAnther: g.antherS, uPollen: g.pollen, uHeart: heart, uRip: ripples, uRes: [W, H], uRef: T.ref.tex, uTex: T.scene.tex,
    uFocus: Math.max(.22, Math.hypot(...sub(view.eye, heart)) - .12), uAper: mix(.95, .55, view.inside) * (1 - .62 * L.uDark), uSeed: (time * 60) % 97,
  };
  gl.bindFramebuffer(gl.FRAMEBUFFER, T.ref.fb); gl.viewport(0, 0, T.ref.w, T.ref.h); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
  const ru = { ...base, uVP: view.RVP, uIVP: invert(view.RVP), uClip: 1, uPt: pt * .5 };
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); use(P.sky, ru); full(); world(ru, true); softPetals(ru);
  gl.bindFramebuffer(gl.FRAMEBUFFER, SAMPLES ? T.scene.ms : T.scene.fb); gl.viewport(0, 0, W, H); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.disable(gl.DEPTH_TEST); use(P.sky, base); full(); world(base, false);
  use(P.water, base); full(gl.TRIANGLE_STRIP, 4); drawStrings(base); softPetals(base);
  gl.enable(gl.BLEND); gl.blendEquationSeparate(gl.FUNC_ADD, gl.MIN); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); use(P.mote, base); draw(motes); gl.depthMask(true); gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND);
  if (SAMPLES) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.scene.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.scene.fb); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST); }
  gl.bindTexture(gl.TEXTURE_2D, T.scene.tex); gl.generateMipmap(gl.TEXTURE_2D);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.disable(gl.DEPTH_TEST); use(P.post, base); full();
  return L;
}

/* ---------- time ---------- */
let prev = performance.now(), slow = 0, warm = 0, pace = .016, paceWas = 0, capped = false, inkWas = '';
function step(dt) {
  if (!paused) time += dt; let moved = false; const k = calmMotion ? 1 : 1 - Math.exp(-dt * 3.2);
  if (living) {
    if (shedding) { if (time > shedding) { shedding = 0; goal.life = 0; now.life = 0; } }
    else { goal.life = Math.min(1, goal.life + dt / 46); if (goal.life >= 1) { shedding = time + 3; flowers.forEach((f, i) => { for (let p = 0; p < Math.ceil(now.layers) * 3; p++) falls.push([time + Math.random() * 2.6, i, p]); }); } }
    $('lifeR').value = goal.life;
  }
  for (let i = falls.length - 1; i >= 0; i--) if (falls[i][0] < time) { const [, f, p] = falls.splice(i, 1)[0]; pluck(f, p, true); }
  for (let i = landings.length - 1; i >= 0; i--) if (landings[i][0] < time) { const [t, x, z] = landings.splice(i, 1)[0]; ripple(x, z, t, 1); }
  for (const key in now) {
    if (key === 'matter') continue; const a = now[key], b = COLOURS.has(key) ? (seen[key]?.[0] === goal[key] ? seen[key][1] : (seen[key] = [goal[key], lin(goal[key])])[1]) : goal[key];
    if (Array.isArray(a)) now[key] = mix3(a, b, k);
    else if (a !== b) { const kk = key === 'life' ? 1 - Math.exp(-dt * (time < 27 ? 1 : 3.2)) : k; now[key] = Math.abs(b - a) < 1e-4 ? b : a + (b - a) * (calmMotion ? 1 : kk); if (key in LAYOUT) moved = true; }
  }
  for (let i = 0; i < 4; i++) weight[i] += (+(i === goal.matter) - weight[i]) * (calmMotion ? 1 : 1 - Math.exp(-dt * 2.6));
  if (moved || dirty) { plant(); dirty = false; }
}
const LAYOUT = { height: 1, posture: 1, length: 1, layers: 1, count: 1, ages: 1, leaves: 1, field: 1, kin: 1 }, falls = [];
function ink(L) {
  const m = L.uSkyH.map(x => toS(x)), lum = dot(L.uSkyH, [.2126, .7152, .0722]), key = m.join(' ') + (lum > .2);
  if (key === inkWas) return; inkWas = key;
  const s = document.documentElement.style; s.setProperty('--mist', m.join(' ')); s.setProperty('--ink', lum > .2 ? '#17152a' : '#ffffff'); s.setProperty('--veil', lum > .02 ? .34 : .82); const tc = document.querySelector('meta[name=theme-color]'); if (tc) tc.content = '#' + m.map(x => x.toString(16).padStart(2, '0')).join('');
}
function loop(t) {
  requestAnimationFrame(loop);
  const raw = (t - prev) / 1000; prev = t; const dt = clamp(raw, .001, .05);
  step(dt); camera(dt); view.rd = feel(dt); const L = render(); ink(L);
  $('name').style.setProperty('--open', Math.round(mix(50, 120, smooth(.02, .5, now.life) * (1 - .6 * smooth(.72, 1, now.life)))) + '%');
  Sound.update(now.hour, hand.speed, now.wind, view.inside);
  // lower the resolution when frames stay slow; skip the first frames, when shaders and textures are still warming up
  if (document.visibilityState !== 'visible' || raw > .12) { warm = 0; slow = 0; }
  else if (++warm > 40) {
    if (raw > .0235) slow++; else slow = Math.max(0, slow - 1);
    pace += (raw - pace) * .1;
    if (slow > 20 && !capped) {
      slow = warm = 0;
      if (quality > .35) { paceWas ||= pace; quality = Math.max(.35, quality * .7); }
      else { capped = true; if (pace > paceWas * .85) quality = 1; } // fewer pixels changed nothing: the screen itself is capped, as in low power mode
      fit();
    }
  }
}
document.addEventListener('visibilitychange', () => { prev = performance.now(); warm = 0; slow = 0; });

/* ---------- input on the scene ---------- */
const drag = { on: false, x: 0, y: 0, moved: 0, t: 0 }, touches = new Map(); let pinch = 0;
const quietHint = () => { if (time > 27) $('hint').classList.add('off'); };
function zoom(f) {
  const was = cam.tDist; cam.tDist = clamp(cam.tDist * f, NEAR, FAR);
  if (cam.tDist < was && cam.tDist < 3.2 && cam.tDist > .25 && flowers[0]) { // line up with the mouth of the flower on the way in
    const a = flowers[0].ax, y = Math.atan2(a[0], a[2]), k = .16; cam.tYaw += Math.atan2(Math.sin(y - cam.tYaw), Math.cos(y - cam.tYaw)) * k; cam.tPitch += (clamp(Math.asin(a[1]), -1.3, 1.3) - cam.tPitch) * k;
  } else if (cam.tDist > was && cam.tDist > 2) cam.tPitch += (clamp(cam.tPitch, -.1, .6) - cam.tPitch) * .2;
  quietHint();
}
cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 16 : 1), -120, 120) * (e.ctrlKey ? .012 : .0022))); }, { passive: false });
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); touches.set(e.pointerId, [e.clientX, e.clientY]); Object.assign(drag, { on: true, x: e.clientX, y: e.clientY, moved: 0, t: performance.now() }); pinch = 0; hand.has = false; move(e); });
function move(e) { hand.x = e.clientX / innerWidth; hand.y = e.clientY / innerHeight; if (!hand.has) { hand.last = null; hand.has = true; } }
cv.addEventListener('pointermove', e => {
  if (touches.has(e.pointerId)) touches.set(e.pointerId, [e.clientX, e.clientY]);
  if (touches.size > 1) { const [a, b] = [...touches.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / d); pinch = d; drag.moved = 99; return; }
  if (drag.on) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy); if (drag.moved > 6) { cam.tYaw -= dx * .0052; cam.tPitch = clamp(cam.tPitch + dy * .004, view.inside > .5 ? -1.4 : -.35, 1.4); quietHint(); } }
  move(e);
});
const up = e => { touches.delete(e.pointerId); if (touches.size) { const [a] = touches.values(); drag.x = a[0]; drag.y = a[1]; pinch = 0; return; } const tap = drag.on && drag.moved < 7 && performance.now() - drag.t < 500 && e.type === 'pointerup'; drag.on = false; if (tap) { const hit = pick(e.clientX / innerWidth, e.clientY / innerHeight); if (hit) pluck(...hit); else { const d = ray(e.clientX / innerWidth, e.clientY / innerHeight); if (d[1] < 0) { const q = add(view.eye, d, -view.eye[1] / d[1]); ripple(q[0], q[2], time, 1); } } quietHint(); } };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); document.addEventListener('pointerleave', () => { hand.has = false; });

/* ---------- controls ---------- */
const past = []; let toastT;
const remember = () => { past.push({ ...goal }); if (past.length > 60) past.shift(); $('undo').hidden = false; };
const keep = () => { clearTimeout(keep.t); keep.t = setTimeout(() => store.set(encodeGenome(goal)), 300); };
const say = s => { $('toast').textContent = s; $('toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('on'), 2400); };
function become(g, fromUndo) { if (!fromUndo) remember(); goal = { ...g }; dirty = true; sync(); keep(); }
function sync() { $('name').value = goal.name; document.title = goal.name || 'Lys'; $('lifeR').value = goal.life; for (const el of $('tray').querySelectorAll('[data-k]')) el.value = goal[el.dataset.k]; for (const b of $('tray').querySelectorAll('[data-m]')) b.setAttribute('aria-pressed', String(+b.dataset.m === goal.matter)); for (const b of $('tray').querySelectorAll('[data-b]')) { const s = BACKGROUNDS[b.dataset.b][1]; b.setAttribute('aria-pressed', String(s.dark === goal.dark && s.hour === goal.hour)); } }
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const TABS = ['Species', 'Background', 'Material', ...Object.keys(TRAITS)]; let open = '';
function showTab(t) { // one thing at a time: the list, or a single section
  const was = open; open = t; const tray = $('tray'); tray.replaceChildren(); $('menu').hidden = !!t; $('section').hidden = !t; $('back').textContent = 'Back'; $('title').textContent = t;
  if (t === 'Species') for (const s of SPECIES) { const g = { ...BASE, ...s }, i = el('i'), b = el('button', { className: 'species' }, i, g.name); i.style.cssText = `--a:${g.edge};--b:${g.petal};--c:${g.throat}`; b.onclick = () => { const n = { ...g }; for (const k of WORLD_KEYS) n[k] = goal[k]; become(n); }; tray.append(b); }
  else if (t === 'Background') BACKGROUNDS.forEach(([name, scene, c], n) => { const i = el('i'), b = el('button', { className: 'species' }, i, name); i.style.cssText = `--a:${c[0]};--b:${c[1]};--c:${c[2]}`; b.dataset.b = n; b.onclick = () => become({ ...goal, ...scene }); tray.append(b); });
  else if (t === 'Material') for (const [i, m] of MATTERS) { const b = el('button', { textContent: m }); b.dataset.m = i; b.onclick = () => { remember(); goal.matter = i; sync(); keep(); }; tray.append(b); }
  else if (t) for (const [k, label, lo, hi, st] of TRAITS[t]) {
    const colour = lo === undefined, inp = el('input', colour ? { type: 'color' } : { type: 'range', min: lo, max: hi, step: st || (hi - lo) / 400 }); inp.dataset.k = k; inp.value = goal[k]; let held = false;
    inp.oninput = () => { if (!held) { remember(); held = true; } goal[k] = colour ? inp.value : +inp.value; keep(); }; inp.onchange = () => { held = false; };
    tray.append(el('label', { className: colour ? 'colour' : 'slide' }, ...(colour ? [inp, label] : [label, inp])));
  }
  sync(); if (t) $('back').focus({ preventScroll: true, focusVisible: false }); else if (was) [...$('tabs').children].find(b => b.textContent === was)?.focus({ preventScroll: true, focusVisible: false });
}
for (const t of TABS) { const b = el('button', { textContent: t }); b.onclick = () => showTab(t); $('tabs').append(b); }
$('back').onclick = () => showTab('');
function panel(v) { $('panel').hidden = !v; $('shape').textContent = v ? 'Done' : 'Shape'; $('shape').setAttribute('aria-expanded', String(v)); showTab(''); $('hint').classList.add('off'); }
$('shape').onclick = () => panel($('panel').hidden);
let lifeHeld = false; $('lifeR').oninput = e => { if (!lifeHeld) { remember(); lifeHeld = true; } setLiving(false); goal.life = +e.target.value; keep(); }; $('lifeR').onchange = () => { lifeHeld = false; };
const setLiving = v => { living = v; shedding = 0; if (!v) falls.length = 0; $('live').textContent = v ? 'Stop' : 'Play'; };
$('live').onclick = () => { setLiving(!living); if (living && goal.life > .95) goal.life = 0; };
$('name').oninput = e => { goal.name = e.target.value; document.title = goal.name || 'Lys'; keep(); }; $('name').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
$('random').onclick = () => become(seedling(goal));
const undo = () => { if (past.length) become(past.pop(), true); if (!past.length) { if (document.activeElement === $('undo')) $('random').focus(); $('undo').hidden = true; } }; $('undo').onclick = undo;
$('share').onclick = async () => { const h = encodeGenome(goal); history.replaceState(null, '', '#' + h); try { await navigator.clipboard.writeText(location.href); say('Link copied'); } catch { say('Copy the link from the address bar'); } };
$('save').onclick = () => {
  const w = W, h = H, side = cam.side, lift = cam.lift, k = Math.min(3840 / Math.max(w, h), gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) / Math.max(w, h)), hidden = $('panel').hidden;
  $('panel').hidden = true; cam.side = cam.lift = cam.fit = 0; size(Math.round(w * k), Math.round(h * k)); camera(0); render(); // centred, without the panel's offset
  cv.toBlob(b => { if (!b) return say('The image could not be saved. Try again with a smaller window.'); const a = el('a', { href: URL.createObjectURL(b), download: (goal.name.trim() || 'lys').replace(/[^\p{L}\p{N}]+/gu, '-') + '.png' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); say('Image saved'); }, 'image/png');
  $('panel').hidden = hidden; cam.side = side; cam.lift = lift; cam.fit = 0; size(w, h); camera(0); render();
};
$('sound').onclick = () => { const on = Sound.toggle(); $('sound').textContent = on ? 'Mute' : 'Sound'; };
addEventListener('keydown', e => {
  wake(); if (e.target.matches('#name')) return; const k = e.key.toLowerCase();
  if ((e.metaKey || e.ctrlKey) && k === 'z') { e.preventDefault(); return undo(); } if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (k === 'escape') return open ? showTab('') : panel(false); if (k === 'h') return panel($('panel').hidden); if (e.target !== cv && e.target !== document.body) return;
  if (k === ' ') { e.preventDefault(); paused = !paused; return; }
  const a = { arrowleft: [-.18, 0], arrowright: [.18, 0], arrowup: [0, .12], arrowdown: [0, -.12] }[k];
  if (a) { cam.tYaw += a[0]; cam.tPitch = clamp(cam.tPitch + a[1], -.35, 1.4); quietHint(); } else if (k === '+' || k === '=') zoom(.8); else if (k === '-') zoom(1.25);
});
/* when nobody is touching anything, only the flower is left */
let sleepT; function wake() { document.body.classList.remove('idle'); clearTimeout(sleepT); sleepT = setTimeout(() => { if ($('panel').hidden) document.body.classList.add('idle'); }, 4000); }
for (const t of ['pointermove', 'pointerdown', 'wheel', 'focusin']) addEventListener(t, wake, { passive: true }); wake(); setTimeout(() => $('hint').classList.add('off'), 14000);
let fitT; const onResize = () => { clearTimeout(fitT); fitT = setTimeout(fit, 110); };
addEventListener('resize', onResize); addEventListener('orientationchange', onResize); if (window.visualViewport) visualViewport.addEventListener('resize', onResize);
addEventListener('hashchange', () => { const g = decodeGenome(location.hash.slice(1)); if (g) become(g); });
cv.addEventListener('webglcontextlost', e => { e.preventDefault(); setTimeout(() => location.reload(), 600); });

if (COARSE.matches) $('hint').textContent = 'Drag to turn, pinch to enter, tap a petal';
document.title = goal.name || 'Lys'; sync(); fit(); gl.bindTexture(gl.TEXTURE_2D, pluckTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 16, 8, gl.RGBA, gl.FLOAT, pluckData);
plant(); camera(.016); requestAnimationFrame(loop);
