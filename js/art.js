// art.js: every picture, sculpture and surface in the museum, all drawn in code.
window.MH = window.MH || {};
(() => {
const T = window.THREE;
MH.col = hex => new T.Color(hex).convertSRGBToLinear();

/* ---------- helpers ---------- */
const TAU = Math.PI * 2;
const rng = s => { let a = (s * 2654435761 + 1013904223) >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const hx = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const toHex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const p = hx(a), q = hx(b); return toHex(p.map((v, i) => v + (q[i] - v) * t)); };
const dark = (c, t) => mix(c, '#1c0a1c', t), light = (c, t) => mix(c, '#fff6e4', t);
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d', { willReadFrequently: true }); return c; }; // in plain memory, see canvas in world.js

/* ---------- brush and grain, made once ---------- */
let brushC, grainC;
function brush() {
  if (brushC) return brushC;
  const S = 256, c = brushC = canvas(S, S), g = c.getContext('2d'), r = rng(77);
  g.lineCap = 'round';
  for (let i = 0; i < 260; i++) {
    const x = r() * S, y = r() * S, l = 30 + r() * 90, w = 2 + r() * 9, b = (r() - .5) * 10, lt = r() < .5;
    g.strokeStyle = lt ? `rgba(255,246,225,${.04 + r() * .1})` : `rgba(40,10,40,${.04 + r() * .1})`; g.lineWidth = w;
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + l / 2, y + oy + b, x + ox + l, y + oy); g.stroke(); }
  }
  return c;
}
function grain() {
  if (grainC) return grainC;
  const S = 128, c = grainC = canvas(S, S), g = c.getContext('2d'), d = g.createImageData(S, S), r = rng(5);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4, weave = ((x >> 1) + (y >> 1)) % 2 ? 1 : -1, v = weave * 9 + (r() - .5) * 26;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v > 0 ? 255 : 20; d.data[i + 3] = Math.abs(v);
  }
  g.putImageData(d, 0, 0); return c;
}

/* ---------- painter: origin in the middle, the short side is 100 units ---------- */
function Painter(w, h, seed) {
  const cv = canvas(w, h), c = cv.getContext('2d'), u = Math.min(w, h) / 100, r = rng(seed + 11);
  c.setTransform(u, 0, 0, u, w / 2, h / 2); c.lineJoin = c.lineCap = 'round';
  const X = w / u / 2, Y = h / u / 2, pat = c.createPattern(brush(), 'repeat');
  const P = {
    cv, c, X, Y, r,
    fill(p, col, o = {}) {
      c.fillStyle = col; c.fill(p);
      pat.setTransform(new DOMMatrix().rotate(o.ang === undefined ? r() * 50 - 25 : o.ang).scale(.32)); c.fillStyle = pat; c.fill(p);
      if (o.sh) { // a crisp shadow along one side gives the shape some body
        const q = new Path2D(); q.addPath(p, new DOMMatrix().translate(-o.sh, -Math.abs(o.sh) * .7));
        c.save(); c.clip(p); c.fillStyle = o.shc || 'rgba(45,8,50,.24)'; c.fill(p); c.clip(q); c.fillStyle = col; c.fill(p); c.fillStyle = pat; c.fill(p); c.restore();
      }
      return p;
    },
    path(f, col, o) { const p = new Path2D(); f(p); return P.fill(p, col, o); },
    poly(a, col, o) { return P.path(p => { a.forEach((q, i) => i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1])); p.closePath(); }, col, o); },
    circ(x, y, R, col, o) { return P.path(p => p.arc(x, y, R, 0, TAU), col, o); },
    ell(x, y, a, b, col, o = {}) { return P.path(p => p.ellipse(x, y, a, b, o.rot || 0, 0, TAU), col, o); },
    rect(x, y, a, b, col, o) { return P.path(p => p.rect(x, y, a, b), col, o); },
    line(a, wd, col) { c.strokeStyle = col; c.lineWidth = wd; c.beginPath(); a.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.stroke(); },
    arc(x, y, R, a, b, wd, col) { c.strokeStyle = col; c.lineWidth = wd; c.beginPath(); c.arc(x, y, R, a, b); c.stroke(); },
    curve(a, wd, col) { c.strokeStyle = col; c.lineWidth = wd; c.beginPath(); c.moveTo(a[0], a[1]); for (let i = 2; i < a.length; i += 6) c.bezierCurveTo(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4], a[i + 5]); c.stroke(); },
    // layered horizontal strokes from one colour to another
    bg(a, b, y0 = -Y, y1 = Y) {
      c.fillStyle = mix(a, b, .5); c.fillRect(-X - 2, y0, X * 2 + 4, y1 - y0);
      c.save(); c.beginPath(); c.rect(-X - 2, y0, X * 2 + 4, y1 - y0); c.clip();
      const n = Math.ceil((y1 - y0) / 4.5);
      for (let i = 0; i <= n; i++) for (let k = 0; k < 3; k++) {
        const y = y0 + (i + r() * .6) / n * (y1 - y0), x = -X + k * X * .7 - r() * 12, col = mix(a, b, Math.max(0, Math.min(1, i / n + (r() - .5) * .12)));
        c.strokeStyle = mix(col, r() < .5 ? '#fff3d8' : '#2a0a30', r() * .06); c.lineWidth = 7 + r() * 3;
        c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + X * .4, y + (r() - .5) * 5, x + X * .9, y + (r() - .5) * 3); c.stroke();
      }
      c.restore();
    },
    hill(y, amp, ph, col, o) { return P.path(p => { p.moveTo(-X - 2, Y + 2); for (let x = -X - 2; x <= X + 4; x += 3) p.lineTo(x, y + Math.sin(x * .045 + ph) * amp + Math.sin(x * .019 + ph * 2) * amp * .7); p.lineTo(X + 4, Y + 2); p.closePath(); }, col, o); },
    stars(n, col, y1 = 0) { for (let i = 0; i < n; i++) { c.fillStyle = col; c.beginPath(); c.arc((r() * 2 - 1) * X, -Y + r() * (y1 + Y), .5 + r() * .8, 0, TAU); c.fill(); } },
    cloud(x, y, s, col, o) { return P.path(p => { for (const [a, b, R] of [[-14, 0, 7], [-5, -5, 9], [6, -4, 8], [15, 0, 6]]) { p.moveTo(x + (a + R) * s, y + b * s); p.arc(x + a * s, y + b * s, R * s, 0, TAU); } p.rect(x - 14 * s, y - 2 * s, 29 * s, 8 * s); }, col, o); },
    at(x, y, s, rot, f) { c.save(); c.translate(x, y); c.rotate(rot || 0); c.scale(s, Math.abs(s)); f(); c.restore(); },
    doze(x, y, s, col, wd = 1.2) { P.arc(x - s * 2, y, s, .2, Math.PI - .2, wd, col); P.arc(x + s * 2, y, s, .2, Math.PI - .2, wd, col); }
  };
  return P;
}
const INK = '#2b0a26';

/* ---------- the collection. Each: title, palettes, draw(P, palette, variant) ---------- */
const WORKS = [
  ['Harbour, Lamps Out', [
    ['#1d2a5c', '#4f6fa8', '#17324f', '#ffe9b0', '#e2604f', '#f2b04a', '#2fa7a0'],
    ['#4a1f4f', '#d9736a', '#3a2450', '#ffd79a', '#2fa7a0', '#fbeee3', '#e8a33d'],
    ['#0f3b3f', '#4fa08f', '#0c2c36', '#fdf3cf', '#e8a33d', '#d9534a', '#8c5aa8']], (P, p, v) => {
    const mx = v % 2 ? 20 : -18, hz = 4; P.bg(p[0], p[1], -P.Y, hz + 1); P.stars(22, light(p[3], .3), -10);
    P.circ(mx, -24, 21, mix(p[1], p[3], .3)); P.circ(mx, -24, 15, p[3], { sh: 3, shc: 'rgba(220,150,80,.35)' });
    for (let x = -P.X - 4; x < P.X; x += 9) { const h = 7 + P.r() * 11, k = dark(p[0], .35); P.poly([[x, hz + 1], [x, hz - h], [x + 4.7, hz - h - 5], [x + 9.4, hz - h], [x + 9.4, hz + 1]], k); if (P.r() < .7) P.rect(x + 3.4, hz - h + 2, 2.6, 3.2, p[5]); }
    P.bg(p[2], dark(p[2], .35), hz, P.Y);
    for (let i = 0; i < 13; i++) { const y = hz + 3 + i * 3.6, w = 15 - i * .55 + P.r() * 5; P.line([[mx - w * .6 + P.r() * 6, y], [mx + w * .6 - P.r() * 6, y]], 1.6, light(p[3], .1)); }
    const boat = (x, y, s, h) => P.at(x, y, s, 0, () => {
      P.poly([[-1, -2], [-1, -34], [16, -4]], '#fbeee3', { sh: 2 }); P.poly([[-3, -4], [-3, -27], [-14, -4]], p[5]); P.line([[-2, 2], [-2, -36]], 1.3, INK);
      P.path(q => { q.moveTo(-20, 0); q.lineTo(21, 0); q.quadraticCurveTo(17, 11, 9, 11); q.lineTo(-11, 11); q.quadraticCurveTo(-18, 9, -20, 0); }, h, { sh: -3 }); P.line([[-19, 2.4], [20, 2.4]], 1.4, light(h, .6)); P.line([[-14, 14.5], [12, 14.5]], 1.5, h);
    });
    boat(-mx * 1.45, 14, .7, p[6]); boat(mx * .55 + 6, 30, 1.15, p[4]);
  }],
  ['Teapot With a Guest', [
    ['#f0b64f', '#e2604f', '#fbeee3', '#2fa7a0', '#f6d65c', '#5a7fc4'],
    ['#7fc2b4', '#3d4f8c', '#fbeee3', '#e2604f', '#f6c84c', '#8c4f8f'],
    ['#e58a86', '#5b2a55', '#fdf0d5', '#3f79b8', '#f5cf58', '#2f9a7c']], (P, p, v) => {
    P.bg(light(p[0], .15), p[0], -P.Y, 14); const s = 9;
    for (let j = 0, y = 12; y < P.Y + 6; j++, y += s * .8) for (let i = -9, x; i < 10; i++) { x = i * s * (1 + j * .14); const w = s * (1 + j * .14), w2 = s * (1.14 + j * .14); P.poly([[x, y], [x + w, y], [(i + 1) * w2, y + s * .82], [i * w2, y + s * .82]], (i + j) & 1 ? p[1] : p[2]); }
    P.ell(-6, 32, 34, 5, 'rgba(45,8,50,.35)');
    P.curve([-31, -6, -56, -16, -54, 26, -27, 20], 6, dark(p[3], .15)); P.path(q => { q.moveTo(14, 16); q.quadraticCurveTo(30, 12, 30, -10); q.lineTo(39, -14); q.quadraticCurveTo(40, 22, 14, 28); }, p[3], { sh: 3 });
    P.ell(-8, 9, 29, 23, p[3], { sh: 6 }); P.ell(-8, -11, 16, 5, dark(p[3], .4)); 
    for (let i = 0; i < 5; i++) P.circ(-28 + i * 10, 12 + Math.sin(i * .8) * 3, 2.6, p[2]);
    // the guest: a small fish peering out of the pot
    P.path(q => { q.moveTo(-19, -10); q.bezierCurveTo(-24, -44, 9, -46, 3, -10); }, p[4], { sh: 4 }); P.poly([[-18, -26], [-29, -34], [-27, -19]], dark(p[4], .18)); P.poly([[-11, -36], [-4, -47], [1, -33]], dark(p[4], .18));
    P.circ(-3, -27, 4.6, '#fffaf0'); P.circ(-2, -27, 2.3, INK); P.arc(-3, -19, 3, .3, 2.6, 1.3, INK);
    P.ell(33, 27, 12, 9, p[4], { sh: 3 }); P.ell(44, 26, 3, 2.4, dark(p[4], .12)); P.circ(-41, 27, 7.5, p[5], { sh: 2.5 }); P.line([[-41, 20], [-39, 15]], 1.3, INK);
  }],
  ['The Honourable Heron', [
    ['#1f6f74', '#124449', '#dfe9e6', '#f0a23b', '#2b0a26', '#e2604f'],
    ['#c9503f', '#7d2638', '#fbeee3', '#f6c84c', '#23345f', '#2fa7a0'],
    ['#e4b04a', '#b87326', '#9fb9d9', '#d9534a', '#3b1d4a', '#fbeee3']], (P, p) => {
    P.bg(p[0], p[1]); P.ell(0, -4, 40, 46, mix(p[0], '#fff1cf', .2));
    P.path(q => { q.moveTo(-44, P.Y + 2); q.bezierCurveTo(-42, 26, -20, 20, -4, 20); q.bezierCurveTo(20, 20, 36, 30, 38, P.Y + 2); }, p[4], { sh: 5 });
    P.path(q => { q.moveTo(-16, 26); q.bezierCurveTo(-24, 6, 2, 2, -8, -12); q.bezierCurveTo(-16, -30, 16, -34, 15, -14); q.bezierCurveTo(14, 2, -2, 8, 10, 26); }, p[2], { sh: 4 });
    P.poly([[12, -20], [47, -11], [12, -9]], p[3], { sh: 0 }); P.line([[13, -14.5], [42, -11.5]], 1, dark(p[3], .45));
    P.path(q => { q.moveTo(-10, -17); q.quadraticCurveTo(-24, -14, -31, -4); q.quadraticCurveTo(-22, -8, -7, -10); }, p[4]);
    P.circ(6, -17, 5.6, '#fffaf0'); P.circ(7, -17, 2.8, INK); P.arc(6, -17, 7, 0, TAU, 1.5, p[3]); P.curve([-1, -14, -10, 0, -4, 14, 4, 24], 1, p[3]);
    P.at(2, -27, 1, -.1, () => { P.rect(-13, -21, 25, 21, p[4], { sh: 5 }); P.rect(-13, -7, 25, 5, p[5]); P.ell(0, 0, 21, 4, p[4]); });
    P.poly([[-3, 27], [-17, 19], [-17, 36]], p[5], { sh: 2 }); P.poly([[-3, 27], [12, 19], [12, 36]], p[5], { sh: 2 }); P.circ(-3, 27, 3.6, dark(p[5], .25));
  }],
  ['Stairs, Mostly Up', [
    ['#f4c9b4', '#ef9a86', '#2f6f8f', '#fbeee3', '#f2b04a', '#7a2f55'],
    ['#2b2358', '#5a4a94', '#f08a6b', '#fbe3b9', '#2fd0c4', '#e2526a'],
    ['#bfe0d2', '#74b8a8', '#d9534a', '#fff4dc', '#f2b04a', '#2c3f70']], (P, p, v) => {
    P.bg(p[0], p[1]); P.circ(27, -27, 14, p[4], { sh: 3 });
    const st = (x, y, n, a, b, col, dir) => { const q = [[x, y]]; for (let i = 0; i < n; i++) q.push([x + dir * i * a, y - (i + 1) * b], [x + dir * (i + 1) * a, y - (i + 1) * b]); const ex = x + dir * n * a; q.push([ex, y - n * b + 11], [x + dir * 9, y + 9], [x, y + 9]); P.poly(q, col, { sh: dir * 3 }); for (let i = 0; i < n; i++) P.line([[x + dir * i * a, y - (i + 1) * b], [x + dir * (i + 1) * a, y - (i + 1) * b]], 1.8, p[3]); return [ex, y - n * b]; };
    const door = (x, y, f) => P.at(x, y, 1, f ? Math.PI : 0, () => { P.path(q => { q.moveTo(-7, 0); q.lineTo(-7, -14); q.arc(0, -14, 7, Math.PI, 0); q.lineTo(7, 0); }, p[3]); P.path(q => { q.moveTo(-5, 0); q.lineTo(-5, -14); q.arc(0, -14, 5, Math.PI, 0); q.lineTo(5, 0); }, p[5]); P.circ(3, -7, .9, p[4]); });
    const flight = (x, y, n, a, b, w, col) => { const e = st(x, y, n, a, b, col, 1); P.rect(e[0] - 1, e[1], w + 1, 11, col); P.line([[e[0], e[1]], [e[0] + w, e[1]]], 1.8, p[3]); return e; };
    let e = flight(-51, 45, 6, 8, 6.2, 34, p[2]); door(e[0] + 23, e[1]); P.circ(e[0] - 19, e[1] + 7, 5, p[4], { sh: 2 });
    P.c.save(); P.c.scale(1, -1); e = flight(-51, 45, 4, 8, 5, 18, p[5]); P.path(q => { q.moveTo(e[0] + 2, e[1]); q.lineTo(e[0] + 2, e[1] - 13); q.arc(e[0] + 9, e[1] - 13, 7, Math.PI, 0); q.lineTo(e[0] + 16, e[1]); }, p[3]); P.path(q => { q.moveTo(e[0] + 4, e[1]); q.lineTo(e[0] + 4, e[1] - 13); q.arc(e[0] + 9, e[1] - 13, 5, Math.PI, 0); q.lineTo(e[0] + 14, e[1]); }, p[2]); P.c.restore();
    P.cloud(26, 40, .8, p[3]); 
  }],
  ['Good Balance', [
    ['#fbeee3', '#f6dcc0', '#e2604f', '#2fa7a0', '#f2b04a', '#33345f', '#f3a7a0'],
    ['#24495c', '#173443', '#f2b04a', '#e2526a', '#fbeee3', '#7fd0bf', '#d9534a'],
    ['#f2c14e', '#e8a636', '#33345f', '#d9534a', '#fbeee3', '#1f7f78', '#f3a7a0']], (P, p, v) => {
    P.bg(p[0], p[1]); P.rect(-P.X - 2, 38, P.X * 2 + 4, P.Y, p[5]); const o = { sh: 4 };
    P.path(q => { q.arc(0, 38, 21, Math.PI, 0); q.closePath(); }, p[2], o); P.at(0, 14, 1, -.06, () => P.rect(-36, -5, 72, 8, p[3], { sh: 0 }));
    P.circ(-24, 1, 10.5, p[4], o); P.poly([[8, 7], [34, 5.5], [20, -17]], p[5], o); P.at(-24, -13, 1, .05, () => P.rect(-15, -6, 30, 9, p[6], { sh: 0 }));
    P.path(q => { q.arc(-24, -19, 13, 0, Math.PI, true); q.closePath(); }, p[3], o); P.path(q => { q.arc(-24, -19, 6, 0, Math.PI, true); q.closePath(); }, p[0]);
    P.ell(20, -23, 13, 6, p[2], { rot: .1, sh: 2 }); P.circ(22, -36, 7, p[4], { sh: 3 }); for (let i = 0; i < 3; i++) P.circ(-10 + i * 10 - 13, -40, 2.4, p[5]);
  }],
  ['One Private Shower', [
    ['#f2d28a', '#eeb067', '#5a78b4', '#e2604f', '#2f8f78', '#fbeee3'],
    ['#cfe3e8', '#8fbccb', '#6b4f94', '#f2b04a', '#d9736a', '#fffaf0'],
    ['#4b2f63', '#8f4a72', '#f0c4b8', '#2fd0c4', '#33254f', '#fbeee3']], (P, p, v) => {
    P.bg(p[0], p[1]); P.hill(30, 4, v + 1, p[4], { sh: 0 });
    const D = [p[3], p[2], p[5], dark(p[2], .25)]; for (let i = 0; i < 44; i++) { const x = -40 + (i * 17.3) % 82, y = -6 + (i * 11) % 34; if (Math.abs(x - 1) < 24 && y > -9) continue; P.path(q => { q.moveTo(x, y - 5); q.quadraticCurveTo(x + 3.6, y + 1, x, y + 2.6); q.quadraticCurveTo(x - 3.6, y + 1, x, y - 5); }, D[i % 4]); }
    P.cloud(0, -26, 2.05, dark(p[2], .1), { sh: 7 }); P.cloud(-3, -30, 1.5, p[2]); P.doze(1, -26, 3, INK, 1.4); 
    P.line([[1, 8], [1, 33]], 1.6, INK); P.path(q => { q.moveTo(-19, 14); q.quadraticCurveTo(-17, -6, 1, -7); q.quadraticCurveTo(19, -6, 21, 14); q.quadraticCurveTo(14, 9, 8, 14); q.quadraticCurveTo(1, 9, -6, 14); q.quadraticCurveTo(-13, 9, -19, 14); }, p[3], { sh: 5 });
    P.path(q => { q.moveTo(-6, 14); q.quadraticCurveTo(-6, 0, 1, -7); q.quadraticCurveTo(8, 0, 8, 14); q.quadraticCurveTo(1, 9, -6, 14); }, light(p[3], .35));
    P.path(q => { q.moveTo(-10, 37); q.quadraticCurveTo(-9, 21, 0, 21); q.quadraticCurveTo(9, 21, 11, 37); }, p[5], { sh: 3 }); P.circ(-3, 27, 1.2, INK); P.poly([[-6, 28], [-11, 30], [-5, 31]], p[3]);
  }],
  ['The Lighthouse Nods Off', [
    ['#24345f', '#7f6aa8', '#e2604f', '#fbeee3', '#f6cf62', '#1b4a5c'],
    ['#f0a07c', '#f6d9a0', '#2f7f8c', '#fffaf0', '#fff0a8', '#7a3a5c'],
    ['#123f44', '#3f8f86', '#f2b04a', '#fbeee3', '#ffe08a', '#33254f']], (P, p) => {
    P.bg(p[0], p[1]); P.stars(18, '#fff3d0', 5); P.c.globalAlpha = .4; P.poly([[4, -21], [-P.X - 5, -36], [-P.X - 5, -4]], p[4]); P.c.globalAlpha = 1;
    P.bg(p[5], dark(p[5], .3), 27, P.Y); for (let i = 0; i < 9; i++) { const x = -P.X + P.r() * P.X * 2, y = 31 + P.r() * (P.Y - 32); P.arc(x, y, 4, 3.5, 5.9, 1.3, light(p[5], .4)); }
    P.path(q => { q.moveTo(-26, 34); q.quadraticCurveTo(-18, 20, 0, 22); q.quadraticCurveTo(26, 18, 36, 34); }, dark(p[5], .5), { sh: 4 });
    const b = [[-9, -12], [15, -12], [21, 24], [-15, 24]]; P.poly(b, p[3], { sh: 6 }); P.poly([[-10.5, -3], [16.5, -3], [17.8, 5], [-11.8, 5]], p[2]); P.poly([[-13, 13], [19, 13], [20.4, 21], [-14.4, 21]], p[2]); P.poly([[9, -12], [15, -12], [21, 24], [13, 24]], 'rgba(45,8,50,.22)');
    P.rect(-12, -15, 30, 4, p[2]); P.rect(-7, -28, 20, 13, p[4]); P.doze(3, -23, 2.7, INK, 1.4); P.circ(3, -18.4, 1.3, INK); 
    P.path(q => { q.moveTo(-10, -27); q.quadraticCurveTo(-4, -46, 16, -42); q.quadraticCurveTo(30, -38, 29, -22); q.quadraticCurveTo(22, -32, 16, -27); }, p[2], { sh: 3 }); P.rect(-11, -29.5, 28, 4.6, p[3]); P.circ(29, -20, 4, p[3], { sh: 1 });
  }],
  ['Volcano, Four O\'Clock', [
    ['#f7c98b', '#f08f78', '#7a3a5c', '#ff6b4a', '#2fa7a0', '#fbeee3'],
    ['#8fd0cc', '#cfe8d2', '#40406f', '#f2803c', '#e2526a', '#fffaf0'],
    ['#33214f', '#7a3a6c', '#c9705a', '#ffb43c', '#2fd0c4', '#fbeee3']], (P, p) => {
    P.bg(p[0], p[1]); P.hill(26, 4, 2, mix(p[2], p[1], .5));
    P.cloud(-6, -37, 1.1, p[5], { sh: 3 }); P.cloud(9, -44, .8, p[5]); P.circ(2, -27, 4, p[5]);
    P.path(q => { q.moveTo(-47, 44); q.bezierCurveTo(-24, 34, -22, -8, -15, -21); q.quadraticCurveTo(0, -16, 15, -21); q.bezierCurveTo(22, -8, 26, 34, 48, 44); }, p[2], { sh: 8 }); P.ell(0, -20.5, 15, 4, p[3]);
    P.path(q => { q.moveTo(-15, -21); q.quadraticCurveTo(-14, -4, -9, -4); q.quadraticCurveTo(-5, -5, -5, -11); q.quadraticCurveTo(-1, 3, 3, -9); q.quadraticCurveTo(7, -2, 11, -8); q.quadraticCurveTo(14, -12, 15, -21); q.quadraticCurveTo(0, -15, -15, -21); }, p[3]);
    P.doze(-1, 9, 3.6, '#fff3d8', 1.8); P.circ(-14, 15, 3.4, mix(p[2], p[3], .55)); P.circ(12, 15, 3.4, mix(p[2], p[3], .55)); P.arc(-1, 15, 3, .3, 2.8, 1.6, '#fff3d8');
    P.rect(-P.X - 2, 37, P.X * 2 + 4, P.Y, p[4], { sh: 0 }); for (let x = -P.X; x < P.X + 6; x += 9) P.circ(x, 37.5, 4.7, p[5]); P.rect(-P.X - 2, 31, P.X * 2 + 4, 5.5, p[4]);
    P.curve([22, 14, 34, 12, 38, 18, 33, 21], 5.4, dark(p[2], .15)); P.ell(26, 32, 15, 3, p[5], { sh: 1 }); P.arc(37, 23, 4.4, -1.6, 1.8, 2.2, p[5]); P.path(q => { q.moveTo(14, 16); q.lineTo(38, 16); q.quadraticCurveTo(37, 31, 26, 31); q.quadraticCurveTo(15, 31, 14, 16); }, p[5], { sh: 4 }); P.ell(26, 16, 12, 2.6, '#8a4a2a'); P.circ(26, 24, 2.6, p[3]);
    P.curve([23, 11, 19, 7, 27, 4, 23, -1], 1.6, '#fffaf0'); P.curve([30, 11, 26, 7, 34, 4, 30, -1], 1.6, '#fffaf0');
  }],
  ['Fish Over the Rooftops', [
    ['#f6b26b', '#e2607a', '#2fa7a0', '#fbeee3', '#4a2558', '#f6d65c'],
    ['#1f2f63', '#4f6fb0', '#f08a5b', '#fbe3b9', '#131b3c', '#f6cf62'],
    ['#a9d8cf', '#f3e2b5', '#d9534a', '#fffaf0', '#2f4f6f', '#f2b04a']], (P, p, v) => {
    P.bg(p[0], p[1]); P.cloud(-P.X + 14, -34, .7, mix(p[0], '#ffffff', .4)); P.cloud(P.X - 12, 10, .55, mix(p[1], '#ffffff', .3));
    P.at(0, -8, 1, -.12, () => {
      P.path(q => { q.moveTo(-26, 0); q.lineTo(-47, -17); q.quadraticCurveTo(-39, 0, -46, 18); }, p[5], { sh: 0 }); P.path(q => { q.moveTo(-6, -17); q.quadraticCurveTo(4, -34, 20, -26); q.lineTo(14, -14); }, p[5]);
      const b = P.path(q => { q.moveTo(-31, 0); q.bezierCurveTo(-14, -27, 28, -26, 42, 0); q.bezierCurveTo(28, 25, -14, 25, -31, 0); }, p[2], { sh: 5 });
      P.c.save(); P.c.clip(b); for (let i = 0; i < 5; i++) for (let j = -3; j < 4; j++) P.arc(-20 + i * 8.5, j * 7.5 + (i % 2) * 3.7, 4.6, -1.4, 1.4, 1.7, p[3]); P.path(q => { q.moveTo(20, -30); q.quadraticCurveTo(10, 0, 20, 30); q.lineTo(60, 30); q.lineTo(60, -30); }, light(p[2], .3)); P.c.restore();
      P.circ(29, -4, 5, '#fffaf0'); P.circ(30, -4, 2.6, INK); P.arc(35, 5, 4, 1.4, 3, 1.5, INK); P.poly([[8, 4], [-5, 13], [8, 13]], dark(p[2], .25));
    });
    let x = -P.X - 3, i = 0; while (x < P.X) { const w = 13 + P.r() * 7, h = 12 + P.r() * 13, y = P.Y - h, k = [p[4], mix(p[4], p[1], .3), dark(p[4], .25)][i++ % 3]; P.rect(x, y, w + .5, h + 3, k); P.poly([[x - 1.5, y], [x + w / 2, y - 8], [x + w + 1.5, y]], dark(k, .3)); P.rect(x + w * .3, y + 4, 3.4, 4.6, p[5]); if (P.r() < .6) P.rect(x + w * .62, y + 4, 3.4, 4.6, p[5]); x += w; }
  }],
  ['Snail Moving House', [
    ['#cfe6d8', '#f5e3ab', '#e2604f', '#f2b04a', '#4a9a78', '#5b2a55'],
    ['#3b2a63', '#e2807a', '#2fa7a0', '#fbe3b9', '#2b2350', '#f2b04a'],
    ['#f7d9c4', '#f3a98f', '#3f6fa8', '#fbeee3', '#8f3f5c', '#f6cf62']], (P, p) => {
    P.bg(p[0], p[1]); P.hill(16, 5, 3, mix(p[4], p[1], .45)); P.hill(33, 3, 1, p[4], { sh: 0 });
    P.path(q => { q.moveTo(-40, 37); q.quadraticCurveTo(-26, 26, 0, 28); q.bezierCurveTo(20, 28, 20, 12, 23, 2); q.bezierCurveTo(26, -10, 43, -4, 40, 9); q.bezierCurveTo(37, 24, 40, 37, 22, 37); }, p[3], { sh: 4 });
    P.line([[29, -2], [26, -17]], 2, p[3]); P.line([[36, 0], [40, -14]], 2, p[3]); P.circ(26, -18, 3.4, '#fffaf0'); P.circ(26.8, -18, 1.7, INK); P.circ(40, -15, 3.4, '#fffaf0'); P.circ(40.8, -15, 1.7, INK); P.arc(34, 8, 3, .2, 2, 1.4, INK);
    P.circ(-7, 8, 25, p[2], { sh: 6 }); P.c.strokeStyle = light(p[2], .55); P.c.lineWidth = 2.6; P.c.beginPath(); for (let a = 0; a < 13; a += .2) { const R = 23.5 - a * 1.05; P.c.lineTo(-7 + Math.cos(a + .6) * R, 8 + Math.sin(a + .6) * R); if (a > 5.9) break; } P.c.stroke();
    P.path(q => { q.moveTo(-13, 23); q.lineTo(-13, 11); q.arc(-7, 11, 6, Math.PI, 0); q.lineTo(-1, 23); }, p[5]); P.circ(-3, 17, .9, p[3]); for (const [x, y] of [[-20, 2], [6, 2], [-7, -6]]) { P.circ(x, y, 4.2, '#ffe9a0'); P.line([[x - 4, y], [x + 4, y]], 1, p[5]); P.line([[x, y - 4], [x, y + 4]], 1, p[5]); }
    P.rect(-20, -29, 7, 14, p[5]); P.circ(-15, -34, 3, '#fffaf0'); P.circ(-10, -39, 4, '#fffaf0'); P.circ(-3, -43, 5, '#fffaf0');
  }],
  ['Last Train to the Moon', [
    ['#2b1f55', '#a8527c', '#f6e2a8', '#e2604f', '#1b1238', '#2fd0c4'],
    ['#0f4a52', '#6fb8a0', '#fff3cf', '#f2b04a', '#0b2c36', '#e2526a'],
    ['#f3b98a', '#f7e2b8', '#e2604f', '#2f6f8f', '#5b2a4f', '#f2b04a']], (P, p, v) => {
    P.bg(p[0], p[1]); P.stars(20, '#fff3d0', 0); P.circ(8, -9, 33, p[2], { sh: 5, shc: 'rgba(210,120,90,.28)' }); for (const [x, y, R] of [[-7, -20, 4], [20, -26, 3], [24, -2, 3]]) P.circ(x, y, R, mix(p[2], p[1], .22));
    P.path(q => { q.rect(-P.X - 2, 12, P.X * 2 + 4, P.Y); for (let x = -P.X - 14; x < P.X + 20; x += 24) { q.moveTo(x, P.Y + 3); q.lineTo(x, 30); q.arc(x + 8.5, 30, 8.5, Math.PI, 0, false); q.lineTo(x + 17, P.Y + 3); q.closePath(); } }, p[4]);
    // arches: paint the openings
    for (let x = -P.X - 14; x < P.X + 20; x += 24) P.path(q => { q.moveTo(x, P.Y + 3); q.lineTo(x, 30); q.arc(x + 8.5, 30, 8.5, Math.PI, 0, false); q.lineTo(x + 17, P.Y + 3); }, mix(p[1], p[0], .3)); P.line([[-P.X, 13], [P.X, 13]], 2, light(p[4], .3));
    const car = (x, k) => { P.rect(x, -4, 21, 13, k, { sh: 2 }); P.rect(x - 1, -6.5, 23, 3.4, dark(k, .35)); for (let i = 0; i < 3; i++) P.rect(x + 2.5 + i * 6, -1, 4, 5, '#ffe9a0'); P.circ(x + 5, 10, 2.8, INK); P.circ(x + 16, 10, 2.8, INK); };
    car(-49, p[5]); car(-25, p[5]); P.rect(0, -7, 11, 16, p[3], { sh: 0 }); P.rect(-2, -10, 15, 3.6, dark(p[3], .4)); P.rect(2.5, -4, 6, 6, '#ffe9a0'); P.rect(10, -1, 19, 10, p[3], { sh: 0 }); P.circ(29, 4, 5, dark(p[3], .2)); P.rect(20, -11, 5, 11, dark(p[3], .4)); P.poly([[28, 12], [37, 12], [30, 5]], INK); for (const x of [4, 14, 24]) P.circ(x, 10, 3.6, INK);
    P.circ(21, -16, 3.5, '#fbeee3'); P.circ(15, -21, 5, '#fbeee3'); P.circ(6, -25, 6.6, '#fbeee3'); P.circ(-6, -27, 5, '#fbeee3');
  }],
  ['Three Birds, Best Hats', [
    ['#f6cf7a', '#f2a95f', '#e2604f', '#2fa7a0', '#40406f', '#fbeee3'],
    ['#2f6f7a', '#1f4f63', '#f2b04a', '#f08a86', '#fbeee3', '#e2526a'],
    ['#f3c4c0', '#e58f98', '#2f8f78', '#f2b04a', '#6b3f7f', '#fffaf0']], (P, p) => {
    P.bg(p[0], p[1]); P.line([[-P.X, 24], [P.X, 26]], 2, INK); 
    const bird = (x, y, s, k, face, hat) => P.at(x, y, s, 0, () => { P.poly([[-face * 9, 3], [-face * 23, 15], [-face * 14, 17]], dark(k, .3)); P.line([[-3, 12], [-3, 18]], 1.4, INK); P.line([[3, 12], [3, 18]], 1.4, INK); P.circ(0, 0, 14, k, { sh: 4 }); P.ell(face * 4, 6, 8, 7, light(k, .55)); P.ell(-face * 6, 3, 5.5, 8, dark(k, .22), { rot: face * .5 }); P.poly([[face * 12, -5], [face * 21, -1.5], [face * 12, 2]], '#f6b73c'); P.circ(face * 6, -4.5, 2.6, '#fffaf0'); P.circ(face * 6.7, -4.5, 1.5, INK); hat(); });
    bird(-27, 7, .95, p[2], 1, () => { P.path(q => { q.arc(0, -12, 9, Math.PI, 0); q.closePath(); }, p[4], { sh: 3 }); P.rect(-9, -15.4, 18, 3.4, p[5]); P.ell(0, -12, 15, 2.6, p[4]); });
    bird(29, 9, .9, p[4], -1, () => { P.ell(0, -12, 21, 4, p[5], { sh: 1 }); P.path(q => { q.arc(0, -13, 9, Math.PI, 0); q.closePath(); }, p[5], { sh: 2 }); P.rect(-9, -16, 18, 3, p[2]); P.circ(-8, -18, 3.4, p[2]); P.circ(-3, -20, 2.8, p[3]); });
    bird(1, 3, 1.18, p[3], 1, () => { P.path(q => { q.moveTo(-11, -10); q.quadraticCurveTo(-10, -32, 0, -33); q.quadraticCurveTo(10, -32, 11, -10); }, p[2], { sh: 3 }); for (const y of [-17, -23]) P.line([[-8, y], [8, y]], 2, p[5]); P.rect(-12.5, -13, 25, 5, p[5]); P.circ(0, -35, 4.6, p[5], { sh: 1.5 }); });
  }],
  ['The Hill That Purrs', [
    ['#263a6b', '#7f9ac4', '#e88f4f', '#fbeee3', '#2f7f6f', '#f6e2a8'],
    ['#f6d29a', '#f3a58f', '#7a5a9c', '#fbeee3', '#3f7f8c', '#fffaf0'],
    ['#12393f', '#3f8a80', '#d8b48c', '#fffaf0', '#1f5a4a', '#fbf0cf']], (P, p) => {
    P.bg(p[0], p[1]); P.stars(16, '#fff6dc', -8); P.circ(-26, -31, 9, p[5]); P.circ(-22, -33, 8, mix(p[0], p[1], .15)); P.hill(8, 5, 4, mix(p[4], p[1], .45));
    const b = P.path(q => { q.moveTo(-50, 42); q.bezierCurveTo(-46, -6, -12, -24, 14, -14); q.bezierCurveTo(38, -4, 48, 22, 48, 42); }, p[2], { sh: 6 }); P.c.save(); P.c.clip(b); for (let i = 0; i < 5; i++) P.curve([-24 + i * 13, -28, -20 + i * 13, -12, -22 + i * 14, -4, -26 + i * 15, 3 + (i % 2) * 5], 4.4, dark(p[2], .3)); P.c.restore();
    P.poly([[-40, 12], [-37, -6], [-26, 6]], p[2]); P.poly([[-14, 6], [-4, -6], [-1, 13]], p[2]); P.poly([[-37, 8], [-36, 0], [-30, 6]], '#f3a0a0'); P.poly([[-10, 6], [-5, 0], [-4, 10]], '#f3a0a0'); P.ell(-20, 21, 23, 17, p[2], { sh: 4 }); P.ell(-20, 27, 10, 7, p[3]);
    P.doze(-20, 18, 4.4, INK, 1.7); P.poly([[-22.5, 23], [-17.5, 23], [-20, 26]], '#e2607a'); for (const s of [-1, 1]) for (const k of [0, 1]) P.line([[-20 + s * 11, 26 + k * 3], [-20 + s * 27, 24 + k * 6]], .9, '#fffaf0');
    P.curve([44, 34, 30, 28, 8, 30, 3, 38], 9, dark(p[2], .15)); P.hill(41, 2, 1, p[4]); for (let i = 0; i < 7; i++) { const x = -P.X + 6 + i * (P.X * 2 - 8) / 6; P.rect(x - .7, 38, 1.4, 6, INK); P.poly([[x - 4, 40], [x, 28 + (i % 3) * 3], [x + 4, 40]], dark(p[4], .25)); }
    P.rect(16, -23, 9, 9, p[3], { sh: 2 }); P.poly([[14, -22], [20.5, -30], [27, -22]], '#d9534a'); P.rect(19, -20, 3, 6, INK);
  }],
  ['Orchard Regatta', [
    ['#8fcfd8', '#fbe8c0', '#d6c447', '#e2604f', '#6b3f7f', '#5aa06a', '#f2b04a'],
    ['#f3a98f', '#fbe3b9', '#e2526a', '#f2b04a', '#2f8f78', '#7a4f8f', '#3f6fa8'],
    ['#33417a', '#c9a0c0', '#f2b04a', '#6fc0a0', '#e2607a', '#23504f', '#fbeee3']], (P, p) => {
    P.bg(p[0], p[1]); P.cloud(-P.X + 12, 8, .6, '#fffaf0'); P.cloud(P.X - 10, -40, .6, '#fffaf0');
    for (let i = 0; i < 9; i++) { const a = -P.X * 1.4 + i * P.X * .35, k = [p[5], mix(p[5], p[6], .45), dark(p[5], .2)][i % 3]; P.poly([[a * .35, 26], [(a + P.X * .35) * .35, 26], [(a + P.X * .35) * 1.6, P.Y + 2], [a * 1.6, P.Y + 2]], k); } P.rect(-P.X - 2, 24, P.X * 2 + 4, 3.4, dark(p[5], .3)); P.poly([[-P.X - 2, 27], [-P.X * .5, 27], [-P.X - 2, P.Y]], p[5]); P.poly([[P.X + 2, 27], [P.X * .5, 27], [P.X + 2, P.Y]], dark(p[5], .2));
    const basket = (y, w) => { P.line([[-w, y - 13], [-4, y]], .9, INK); P.line([[w, y - 13], [4, y]], .9, INK); P.rect(-5, y, 10, 7, '#a8683a', { sh: 1.5 }); P.line([[-5.5, y], [5.5, y]], 1.8, '#d9a066'); };
    const leaf = y => { P.line([[0, y], [2, y - 6]], 1.8, '#6b3a22'); P.ell(7, y - 5, 6, 2.6, p[5], { rot: -.4 }); };
    P.at(-15, -10, 1.12, -.05, () => { basket(28, 9); P.path(q => { q.moveTo(0, -27); q.bezierCurveTo(12, -27, 8, -11, 16, -3); q.bezierCurveTo(26, 12, 12, 23, 0, 22); q.bezierCurveTo(-12, 23, -26, 12, -16, -3); q.bezierCurveTo(-8, -11, -12, -27, 0, -27); }, p[2], { sh: 6 }); leaf(-26); P.arc(0, -10, 24, 1, 2.14, 2.6, light(p[2], .6)); });
    P.at(25, -21, .78, .06, () => { basket(24, 9); P.path(q => { q.moveTo(0, -14); q.bezierCurveTo(16, -24, 27, -4, 16, 11); q.quadraticCurveTo(8, 21, 0, 17); q.quadraticCurveTo(-8, 21, -16, 11); q.bezierCurveTo(-27, -4, -16, -24, 0, -14); }, p[3], { sh: 5 }); leaf(-13); });
    P.at(26, 15, .5, 0, () => { basket(24, 9); P.circ(0, 0, 18, p[4], { sh: 5 }); leaf(-17); });
  }],
  ['Storm, With Sugar', [
    ['#f3b9a4', '#e88a7c', '#fbeee3', '#1f5f86', '#e2604f', '#f2b04a', '#4a3f66'],
    ['#f2c14e', '#e89f3a', '#fffaf0', '#1f7f78', '#d9534a', '#33345f', '#5b4a6f'],
    ['#2f4f6f', '#1f3550', '#f7d9c4', '#2f8f9f', '#f2b04a', '#e2526a', '#c4b8d4']], (P, p) => {
    P.bg(p[0], p[1]); P.rect(-P.X - 2, 34, P.X * 2 + 4, P.Y, p[5]); P.ell(-2, 39, 41, 6.5, dark(p[2], .15)); P.ell(-2, 37, 41, 6, p[2]);
    P.arc(33, 12, 10, -1.5, 1.9, 6, dark(p[2], .1)); const cup = q => { q.moveTo(-36, 2); q.lineTo(32, 2); q.bezierCurveTo(31, 26, 18, 37, -2, 37); q.bezierCurveTo(-22, 37, -35, 26, -36, 2); };
    P.cloud(-6, -33, 1.65, p[6], { sh: 5 }); P.poly([[-20, -26], [-12, -26], [-15, -17], [-10, -17], [-22, -2], [-19, -13], [-24, -13]], '#ffe27a'); for (let i = 0; i < 9; i++) P.line([[-2 + i * 3.4, -21 + (i % 3) * 4], [-4 + i * 3.4, -15 + (i % 3) * 4]], 1.2, light(p[6], .5));
    P.at(5, -4, .8, .22, () => { P.line([[0, 4], [0, -27]], 1.8, INK); P.path(q => { q.moveTo(1, -25); q.quadraticCurveTo(21, -16, 17, -1); q.lineTo(1, -1); }, '#fffaf0', { sh: 3 }); P.poly([[-2, -20], [-2, -1], [-14, -1]], p[5]); P.path(q => { q.moveTo(-18, 1); q.lineTo(20, 1); q.quadraticCurveTo(14, 13, 0, 13); q.quadraticCurveTo(-13, 13, -18, 1); }, p[4], { sh: 3 }); });
    P.path(q => { q.moveTo(-36, 6); q.quadraticCurveTo(-34, -13, -22, -10); q.quadraticCurveTo(-29, -4, -20, 0); q.quadraticCurveTo(-10, 6, -4, -1); q.quadraticCurveTo(4, 7, 12, 0); q.quadraticCurveTo(18, -13, 29, -8); q.quadraticCurveTo(22, -4, 32, 6); }, p[3], { sh: 0 }); P.curve([-32, -2, -32, -10, -26, -12, -22, -9.6], 2, '#fffaf0'); P.curve([14, -2, 18, -11, 24, -11, 28.5, -7.8], 2, '#fffaf0');
    P.path(cup, p[2], { sh: 8 }); for (let i = 0; i < 5; i++) P.arc(-25 + i * 11.5, 15, 5, Math.PI, TAU, 2.4, i % 2 ? p[4] : p[3]); P.line([[-36, 2.6], [32, 2.6]], 2.4, p[5]);
  }],
  ['Fox Among the Birches', [
    ['#1f4a52', '#5f9a86', '#fbeee3', '#ef7a3c', '#173338', '#f6d98a'],
    ['#f6c46b', '#ef8f5a', '#fffaf0', '#c43f3f', '#7a2f45', '#fff0b8'],
    ['#4f3f7a', '#b07fae', '#f3ead8', '#f2a03c', '#2b2350', '#fbe3b9']], (P, p) => {
    P.bg(p[0], p[1]); P.circ(14, -22, 15, p[5]); for (let i = 0; i < 9; i++) { const x = -P.X + (i + .3) * P.X * 2 / 9; P.rect(x, -P.Y - 1, 2.6, P.Y * 2, mix(p[1], p[2], .35), { ang: 90 }); } P.hill(29, 3, 2, p[4]);
    const tree = (x, w) => { P.rect(x, -P.Y - 1, w, P.Y + 38, p[2], { ang: 90, sh: 2.4 }); for (let y = -P.Y + 4 + P.r() * 5; y < 34; y += 8 + P.r() * 6) { const s = P.r() < .5; P.poly(s ? [[x, y], [x + w * .6, y + 1], [x, y + 2.6]] : [[x + w, y], [x + w * .35, y + 1], [x + w, y + 2.6]], INK); } };
    tree(-39, 8); tree(-19, 5.5); tree(32, 9);
    P.path(q => { q.moveTo(-6, 38); q.bezierCurveTo(-34, 44, -40, 18, -22, 8); q.bezierCurveTo(-25, 20, -16, 28, -2, 28); }, p[3], { sh: 3 }); P.path(q => { q.moveTo(-22, 8); q.bezierCurveTo(-30, 13, -31, 20, -30, 24); q.lineTo(-24, 19); q.lineTo(-21.5, 21); q.quadraticCurveTo(-23.5, 14, -22, 8); }, '#fffaf0');
    P.path(q => { q.moveTo(-9, 39); q.bezierCurveTo(-13, 16, -1, 7, 8, 3); q.bezierCurveTo(21, 12, 21, 28, 19, 39); }, p[3], { sh: 5 }); P.path(q => { q.moveTo(4, 12); q.quadraticCurveTo(12, 26, 17, 11); }, '#fffaf0');
    P.poly([[-3, -5], [-3, -20], [7, -10]], dark(p[3], .15)); P.poly([[23, -5], [23, -20], [13, -10]], dark(p[3], .15)); P.path(q => { q.moveTo(-6, -6); q.quadraticCurveTo(10, -15, 26, -6); q.quadraticCurveTo(22, 6, 10, 14); q.quadraticCurveTo(-2, 6, -6, -6); }, p[3], { sh: 0 }); P.path(q => { q.moveTo(-6, -6); q.quadraticCurveTo(4, -2, 10, 14); q.quadraticCurveTo(-2, 6, -6, -6); q.moveTo(26, -6); q.quadraticCurveTo(16, -2, 10, 14); q.quadraticCurveTo(22, 6, 26, -6); }, '#fffaf0'); P.circ(10, 12.6, 2.4, INK); P.circ(4, -2.6, 1.8, INK); P.circ(16, -2.6, 1.8, INK);
    P.hill(41, 2, 5, dark(p[4], .3));
  }],
  ['What the Rower Missed', [
    ['#fbe3b9', '#f6c08a', '#2fa7a0', '#14485c', '#33416f', '#e2604f'],
    ['#33254f', '#8f4a72', '#4f5fa8', '#1b1f4a', '#e88f86', '#f6cf62'],
    ['#cfe8e0', '#f6e8c4', '#e8806a', '#8f2f45', '#fbeee3', '#1f6f74']], (P, p) => {
    P.bg(p[0], p[1], -P.Y, -20); P.circ(26, -34, 7.5, p[5]); P.bg(p[2], p[3], -21, P.Y); P.c.strokeStyle = light(p[2], .6); P.c.lineWidth = 1.8; P.c.beginPath(); for (let x = -P.X - 2; x < P.X + 4; x += 2) P.c.lineTo(x, -21 + Math.sin(x * .5) * 1); P.c.stroke();
    P.path(q => { q.moveTo(-25, -26); q.lineTo(-3, -26); q.quadraticCurveTo(-6, -18, -14, -18); q.quadraticCurveTo(-22, -18, -25, -26); }, p[5], { sh: 0 }); P.path(q => { q.moveTo(-19, -26); q.quadraticCurveTo(-18, -36, -14, -36); q.quadraticCurveTo(-10, -36, -9, -26); }, INK); P.circ(-14, -38, 3.6, '#f3c49a'); P.path(q => { q.arc(-14, -39, 4, Math.PI, 0); q.closePath(); }, p[5]); P.line([[-19, -39], [-9, -39]], 1.6, p[5]); P.line([[-13, -31], [1, -17]], 1.3, INK);
    P.path(q => { q.moveTo(-34, 12); q.bezierCurveTo(-46, 10, -49, 2, -47, -6); q.bezierCurveTo(-41, -5, -38, -2, -36, 2); q.bezierCurveTo(-34, -4, -30, -8, -24, -8); q.bezierCurveTo(-24, 0, -27, 6, -30, 9); }, p[4], { sh: 0 });
    const b = P.path(q => { q.moveTo(-36, 6); q.bezierCurveTo(-22, 16, -14, -6, 14, -6); q.bezierCurveTo(38, -6, 47, 8, 45, 19); q.bezierCurveTo(41, 36, 10, 40, -8, 32); q.bezierCurveTo(-22, 26, -32, 18, -36, 6); }, p[4], { sh: 5 });
    P.c.save(); P.c.clip(b); P.path(q => { q.moveTo(50, 17); q.bezierCurveTo(30, 21, 10, 22, -16, 27); q.lineTo(-10, 46); q.lineTo(50, 46); }, light(p[4], .65)); for (let i = 0; i < 4; i++) P.curve([46, 22 + i * 4, 32, 25 + i * 4, 18, 26 + i * 3.6, 8, 26 + i * 3.4], 1, mix(p[4], '#fff6e4', .3)); P.c.restore();
    P.circ(27, 10, 3, '#fffaf0'); P.circ(27.4, 9.6, 1.7, INK); P.path(q => { q.moveTo(10, 24); q.quadraticCurveTo(4, 42, -8, 42); q.quadraticCurveTo(-6, 32, 0, 23); }, dark(p[4], .25)); for (let i = 0; i < 7; i++) P.arc(-P.X + 6 + P.r() * (P.X * 2 - 12), 40 - P.r() * 50, 1 + P.r() * 1.4, 0, TAU, .8, light(p[2], .5));
  }],
  ['Cactus Birthday', [
    ['#f7a98a', '#fbd9a0', '#2f8f6f', '#e2526a', '#d98a4f', '#3f6fa8'],
    ['#3f2f6b', '#c4607f', '#4fae94', '#f6cf62', '#5b2a4f', '#fbeee3'],
    ['#a8dcd8', '#fbeec4', '#3f7a4f', '#f0803c', '#e8b46b', '#7a3f7a']], (P, p, v) => {
    P.bg(p[0], p[1]); P.circ(-24, -20, 13, mix(p[1], '#ffffff', .5)); P.path(q => { q.moveTo(-P.X - 2, 24); q.lineTo(-P.X + 10, 6); q.lineTo(-P.X + 30, 6); q.lineTo(-P.X + 38, 24); }, mix(p[4], p[0], .4)); P.hill(27, 3, 1, p[4], { sh: 0 });
    P.ell(2, 40, 21, 4, dark(p[4], .25)); const arm = (a, wd, k) => { P.curve(a, wd, k); P.curve(a.map((q, i) => i % 2 ? q : q - wd * .22), wd * .13, light(k, .35)); };
    arm([4, 12, 24, 14, 25, 8, 25, -7], 9, dark(p[2], .12)); arm([-2, 18, -20, 20, -21, 12, -21, 2], 9, p[2]); 
    P.path(q => { q.moveTo(-10, 40); q.lineTo(-10, -12); q.arc(2, -12, 12, Math.PI, 0); q.lineTo(14, 40); }, p[2], { ang: 90, sh: 5 }); for (const x of [-5, 0]) P.line([[x, 20], [x, 36]], 1.2, light(p[2], .4)); P.circ(-3, -8, 2, INK); P.circ(6, -8, 2, INK); P.arc(1.5, -5, 4.6, .3, 2.84, 1.6, INK); P.circ(-6.5, -3, 2.2, p[3]); P.circ(9.5, -3, 2.2, p[3]);
    const hat = (x, y, s, a) => P.at(x, y, s, a, () => { const h = P.poly([[-8, 0], [8, 0], [0, -21]], p[3], { sh: 3 }); P.c.save(); P.c.clip(h); for (let i = 0; i < 3; i++) P.line([[-10, -1 - i * 7], [10, -6 - i * 7]], 2.4, p[5]); P.c.restore(); P.circ(0, -21, 3.4, p[5]); }); hat(3, -23, 1, .12); hat(25, -11, .6, .2); hat(-21, -2, .6, -.2);
    for (let i = 0; i < 26; i++) { const x = (P.r() * 2 - 1) * P.X, y = -P.Y + P.r() * (P.Y + 18); if (Math.abs(x - 2) < 15 && y > -48) continue; P.at(x, y, 1, P.r() * 3, () => P.rect(-1.5, -.8, 3, 1.8, [p[3], p[5], '#fffaf0', p[2]][i % 4])); }
    P.rect(24, 31, 16, 10, p[5], { sh: 3 }); P.rect(24, 31, 16, 3.6, p[3]); P.line([[32, 31], [32, 25]], 1.6, '#fbeee3'); P.ell(32, 22.6, 1.4, 2.4, '#ffb43c');
  }]
];


/* ---------- bunny versions of old masters, seeds 100 and up. They hang where a level's `pics` field says so ---------- */
// head: x,y centre, s size, fur; o.ear: 'up' | 'down' | 'back', o.look: eye style 'sly' | 'shut' | 'wide', o.dir: -1 | 1 to look aside
const bun = (P, x, y, s, fur, o = {}) => P.at(x, y, s, o.rot || 0, () => {
  const d = o.dir || 0, k = dark(fur, .16), pink = '#e9a39a';
  if (o.ear === 'down') for (const e of [-1, 1]) P.path(q => { q.moveTo(e * 3, -9); q.bezierCurveTo(e * 15, -12, e * 16, 6, e * 13, 17); q.bezierCurveTo(e * 11, 22, e * 7, 19, e * 7, 12); q.bezierCurveTo(e * 7, 2, e * 6, -4, e * 3, -9); }, k, { sh: e });
  else for (const e of [-1, 1]) { const a = o.ear === 'back' ? e * .3 + .75 : e * .22; P.ell(e * 4 + (o.ear === 'back' ? 6 : 0) + d, -17 + (o.ear === 'back' ? 4 : 0), 3.2, 10, fur, { rot: a, sh: 1 }); P.ell(e * 4 + (o.ear === 'back' ? 6 : 0) + d, -16.4 + (o.ear === 'back' ? 4 : 0), 1.5, 6.6, pink, { rot: a }); }
  P.ell(0, 0, 9.6, 10, fur, { sh: 3 }); P.ell(d * 2, 4.4, 5.6, 4.4, light(fur, .5)); P.ell(d * 2.4, 2, 1.5, 1.1, pink);
  for (const e of [-1, 1]) { const X = e * 4.1 + d * 1.6, Y = -1.8; if (o.look === 'shut') P.arc(X, Y, 1.7, .2, Math.PI - .2, 1, INK); else { P.ell(X, Y, 1.9, o.look === 'wide' ? 2.3 : 1.5, '#fffaf0'); P.circ(X + d * .8, Y + .1, 1.05, INK); if (o.look === 'sly') { P.line([[X - 2.1, Y - 1], [X + 2.1, Y - .9]], 1.3, k); } } }
  if (o.mouth !== 'o') P.curve([-2.4 + d * 2, 5.4, -1 + d * 2, 6.8, 1 + d * 2, 6.7, 3 + d * 2, 5], .8, INK); else P.ell(d * 2.4, 6, 1.4, 1.9, INK);
});
const MASTERS = [
  ['Half a Smile, Both Ears', [['#8fa58e', '#c9b070', '#5c6b4a', '#3d2f22', '#c98f5a', '#2f2a22', '#7f8f6a']], (P, p) => { // the famous portrait
    P.bg(p[0], p[1], -P.Y, 8); P.hill(-6, 7, 1, mix(p[2], p[0], .55)); P.path(q => { q.moveTo(-P.X, 4); q.quadraticCurveTo(-34, -6, -22, 2); q.lineTo(-18, 12); q.lineTo(-P.X, 14); }, '#9fb8a8'); P.path(q => { q.moveTo(P.X, -8); q.quadraticCurveTo(30, -4, 24, 8); q.lineTo(P.X, 12); }, mix(p[2], p[1], .3)); P.curve([P.X, 2, 30, 4, 40, 12, 22, 16], 2.6, p[1]); P.hill(16, 3, 4, p[2]); P.rect(-P.X - 2, 26, P.X * 2 + 4, 6, dark(p[2], .5));
    P.path(q => { q.moveTo(-40, P.Y + 2); q.bezierCurveTo(-42, 30, -26, 20, -11, 12); q.lineTo(11, 12); q.bezierCurveTo(28, 20, 42, 30, 40, P.Y + 2); }, p[3], { sh: 5 }); P.path(q => { q.moveTo(-11, 12); q.quadraticCurveTo(0, 26, 11, 12); q.lineTo(6, -2); q.lineTo(-6, -2); }, p[4]); P.curve([-13, 14, -6, 27, 6, 27, 13, 14], 1.6, '#a8843c');
    bun(P, 0, -8, 1.75, p[4], { ear: 'down', look: 'sly', dir: .5 });
    P.path(q => { q.moveTo(-34, 50); q.bezierCurveTo(-20, 38, 0, 40, 12, 46); q.lineTo(10, 55); q.bezierCurveTo(-8, 56, -24, 60, -34, 60); }, dark(p[3], .2), { sh: 3 }); P.path(q => { q.moveTo(34, 48); q.bezierCurveTo(22, 40, 6, 42, -8, 47); q.lineTo(-7, 55); q.bezierCurveTo(8, 56, 24, 58, 34, 58); }, dark(p[3], .1), { sh: 3 }); P.ell(-7, 50, 9, 4.6, p[4], { rot: .1, sh: 2 }); for (let i = 0; i < 3; i++) P.line([[-14 + i * 2.6, 48 + i], [-14.5 + i * 2.6, 52 + i]], .7, dark(p[4], .4)); }],
  ['The Wedding at the Salad Bar', [['#8fb4d6', '#dfe6e0', '#e8dcc2', '#b5483c', '#3f7a5a', '#e8a33d', '#5a3a6a']], (P, p) => { // a banquet far too big for its room
    P.bg(p[0], p[1], -P.Y, 0); P.cloud(-20, -34, 1.2, '#fff8ea'); P.cloud(30, -28, .9, '#fff8ea'); const W = P.X; P.poly([[-14, 2], [-14, -30], [0, -40], [14, -30], [14, 2]], mix(p[2], p[0], .4));
    for (const e of [-1, 1]) { P.poly([[e * W, -P.Y], [e * W * .55, -P.Y + 12], [e * W * .55, 4], [e * W, 10]], p[2], { sh: 3 }); for (let i = 0; i < 4; i++) P.rect(e * (W * .6 + i * W * .11) - 1.6, -P.Y + 14 - i * 3, 3.6, 40 + i * 4, light(p[2], .5), { ang: 90, sh: 1 }); }
    P.rect(-W, -4, W * 2, 3, light(p[2], .3)); for (let x = -W; x < W; x += 4.4) P.rect(x, -1, 1.7, 7, light(p[2], .4)); P.rect(-W, 6, W * 2, 3, p[2]); P.bg(mix(p[2], p[3], .2), mix(p[2], '#8a6a5a', .5), 9, P.Y + 1);
    const fur = ['#fbf3e6', '#c98f5a', '#8a7a74', '#e8cfa8', '#6a4a3a'], coat = [p[3], p[4], p[6], p[5], '#3f6fa8'], n = Math.max(7, Math.round(W / 8)); let i = 0;
    for (let x = -W + 9; x < W - 4; x += (W * 2 - 14) / n) { const k = i++; P.ell(x, 22, 6.5, 9, coat[k % 5], { sh: 2 }); bun(P, x, 10 + (k % 2) * 2.5, .62, fur[(k * 3) % 5], { dir: k % 3 - 1, look: k % 4 === 2 ? 'shut' : 'wide', mouth: k % 5 === 1 ? 'o' : '' }); }
    P.poly([[-W + 1, 23], [W - 1, 23], [W + 2, 31], [-W - 2, 31]], '#fffaf0', { sh: 2 }); P.rect(-W - 2, 31, W * 2 + 4, 9, '#efe4d0', { sh: 3 }); for (let k = 0; k < 12; k++) { const x = -W + 8 + k * (W * 2 - 14) / 11; k % 3 ? P.ell(x, 25.6, 3.4, 1.5, k % 2 ? p[5] : p[4]) : P.poly([[x - 1.8, 26], [x + 1.8, 26], [x, 14]], '#ef7f33'); P.line([[x + 3, 26], [x + 3, 21]], .9, '#cfe0e0'); }
    P.poly([[-6, 25], [6, 25], [0, 4]], '#ef7f33', { sh: 2 }); P.poly([[-3, 5], [3, 5], [0, -4]], p[4]); for (const e of [-1, 1]) { P.ell(e * 16, 42, 6, 8, coat[e + 2], { sh: 2 }); bun(P, e * 16, 32, .6, fur[e + 1], { dir: -e }); P.ell(e * 9, 40, 4, 5.4, '#8a5a34', { rot: e * .3 }); } }],
  ['Lettuce Leading the People', [['#c9b48a', '#6f7f8f', '#4a3a30', '#f0c65a', '#8fc25a', '#d9534a', '#fbeee3']], (P, p) => { // smoke, a barricade and one very big leaf
    P.bg(p[1], p[0]); for (let i = 0; i < 6; i++) P.cloud(-40 + i * 18, -20 + (i % 3) * 14, 1.5, mix(p[0], p[6], .3 + (i % 2) * .3)); for (let i = 0; i < 5; i++) P.rect(P.X - 26 + i * 6, -4 - (i % 3) * 7, 6, 26, mix(p[1], p[2], .4));
    P.poly([[-P.X - 2, P.Y + 2], [-P.X - 2, 32], [-30, 26], [-12, 30], [6, 24], [28, 31], [P.X + 2, 26], [P.X + 2, P.Y + 2]], p[2], { sh: 4 }); for (let i = 0; i < 9; i++) P.poly([[-44 + i * 10, 40], [-40 + i * 10, 30 + (i % 3) * 3], [-34 + i * 10, 38]], mix(p[2], p[0], .3));
    const mate = (x, y, s, fur, coat, o) => { P.ell(x, y + 16 * s, 8 * s, 14 * s, coat, { sh: 2 }); bun(P, x, y, s, fur, o); }; mate(-32, 8, 1, '#8a7a74', '#2f3a4a', { dir: 1, look: 'wide' }); P.rect(-40, -9, 16, 3, INK); P.rect(-37, -20, 10, 12, INK, { sh: 2 }); P.line([[-22, 34], [-14, 2]], 2, '#7a5a3a'); mate(30, 10, .85, '#e8cfa8', '#5a6a4a', { dir: -1, mouth: 'o' }); P.line([[36, 22], [42, 0]], 1.6, '#4a4a52'); mate(-48, 18, .7, '#c98f5a', '#7a4a3a', { dir: 1 }); mate(46, 20, .7, '#fbf3e6', '#4a5a7a', { dir: -1, look: 'wide' });
    P.path(q => { q.moveTo(-9, 6); q.bezierCurveTo(-16, 22, -14, 34, -18, 42); q.lineTo(15, 42); q.bezierCurveTo(16, 28, 12, 16, 9, 6); }, p[3], { sh: 5 }); P.path(q => { q.moveTo(-10, 18); q.quadraticCurveTo(4, 26, 12, 16); q.lineTo(12, 21); q.quadraticCurveTo(4, 31, -11, 23); }, p[5]);
    P.line([[7, 8], [17, -8], [18, -20]], 4.6, '#fbf3e6'); P.line([[-7, 9], [-15, 18], [-12, 27]], 4.2, '#fbf3e6'); P.line([[17, 4], [20, -46]], 2, '#7a5a3a'); bun(P, 0, -5, 1.05, '#fbf3e6', { dir: -1, mouth: 'o' }); P.path(q => { q.arc(0, -13, 7, Math.PI, 0); q.lineTo(9, -11); q.lineTo(-9, -11); }, p[5]);
    P.path(q => { q.moveTo(20, -46); q.bezierCurveTo(6, -54, -8, -40, -24, -47); q.bezierCurveTo(-32, -40, -26, -32, -30, -24); q.bezierCurveTo(-14, -20, 4, -30, 19, -22); }, p[4], { sh: 3 }); P.curve([19, -34, 4, -40, -10, -30, -26, -36], 1.6, '#d8efb0'); for (let i = 0; i < 4; i++) P.curve([12 - i * 9, -35, 8 - i * 9, -39, 6 - i * 9, -42, 5 - i * 9, -45], .9, '#d8efb0'); }],
  ['The Raft of the Soggy Biscuit', [['#8a8a5a', '#d8c07a', '#2f4a48', '#c98a4a', '#e8dcc0', '#7a3a2a', '#5a7a6a']], (P, p) => { // everyone waves, nobody rows
    P.bg(p[0], p[1], -P.Y, 6); P.cloud(-26, -32, 1.7, mix(p[0], '#3a3a2a', .4)); P.cloud(24, -36, 1.3, mix(p[1], '#fff8ea', .4)); P.bg(p[6], p[2], 4, P.Y + 1); P.path(q => { q.moveTo(-P.X - 2, 12); q.quadraticCurveTo(-P.X * .7, -14, -P.X * .4, 10); q.lineTo(-P.X * .3, 26); q.lineTo(-P.X - 2, 30); }, p[2], { sh: 3 }); P.path(q => { q.moveTo(P.X * .45, 14); q.quadraticCurveTo(P.X * .8, -4, P.X + 2, 10); q.lineTo(P.X + 2, 30); q.lineTo(P.X * .4, 26); }, dark(p[6], .3), { sh: 3 });
    P.at(0, 24, 1, -.07, () => { P.path(q => { q.moveTo(-46, 0); for (let i = 0; i < 12; i++) q.arc(-42 + i * 7.6, 0, 3.8, Math.PI, 0); q.lineTo(46, 9); for (let i = 11; i >= 0; i--) q.arc(-42 + i * 7.6, 9, 3.8, 0, Math.PI); }, p[3], { sh: 4 }); for (let i = 0; i < 16; i++) P.circ(-40 + i * 5.4, 3 + (i % 3) * 2, .9, dark(p[3], .35)); });
    P.line([[-20, 24], [-16, -44]], 2.6, '#5a3a24'); P.path(q => { q.moveTo(-15, -40); q.quadraticCurveTo(-46, -24, -38, 6); q.lineTo(-18, 2); }, p[4], { sh: 5 }); P.line([[-16, -42], [22, 20]], .7, '#5a3a24');
    const b = (x, y, s, fur, coat, o) => { P.ell(x, y + 11 * s, 9 * s, 10 * s, coat, { sh: 2, rot: o.lean || 0 }); bun(P, x + (o.lean || 0) * -6, y, s, fur, o); }; b(-34, 20, .7, '#8a7a74', '#6a5a4a', { look: 'shut', rot: -.5 }); b(-8, 15, .75, '#e8cfa8', p[5], { look: 'shut', dir: -1 }); b(6, 9, .8, '#c98f5a', '#4a5a5a', { dir: 1, mouth: 'o' }); b(19, 1, .8, '#fbf3e6', '#8a6a3a', { dir: 1, look: 'wide' }); b(32, -10, .9, '#6a4a3a', p[5], { dir: 1, mouth: 'o' }); P.line([[36, 0], [43, -20], [41, -30]], 4, '#6a4a3a'); P.path(q => { q.moveTo(41, -31); q.quadraticCurveTo(52, -42, 58, -34); q.quadraticCurveTo(52, -30, 44, -24); }, '#fbf3e6', { sh: 2 }); P.line([[25, 10], [36, 4]], 4, '#fbf3e6');
    P.poly([[P.X - 13, 1], [P.X - 8, 1], [P.X - 10, -5]], '#5a4a3a'); for (let i = 0; i < 12; i++) P.line([[-P.X + i * P.X / 6, 38 + (i % 3) * 3], [-P.X + i * P.X / 6 + 9, 37 + (i % 3) * 3]], 1.2, light(p[6], .5)); }],
  ['The Cheat With the Ace of Carrots', [['#2a201c', '#4a342a', '#a83a34', '#e8c07a', '#3f6a7a', '#6a8a4a', '#f0e0c0']], (P, p) => { // candlelight and one card too many
    P.bg(p[0], p[1]); const b = (x, y, s, fur, coat, o) => { P.path(q => { q.moveTo(x - 17 * s, 44); q.bezierCurveTo(x - 20 * s, y + 12 * s, x - 8 * s, y + 9 * s, x, y + 8 * s); q.bezierCurveTo(x + 9 * s, y + 9 * s, x + 20 * s, y + 12 * s, x + 17 * s, 44); }, coat, { sh: 5 }); P.path(q => q.ellipse(x, y + 11 * s, 7 * s, 2.6 * s, 0, 0, TAU), p[6]); bun(P, x, y, s, fur, o); };
    b(31, -4, 1.25, '#e8cfa8', p[2], { dir: -1, look: 'wide' }); b(2, -10, 1.3, '#fbf3e6', p[5], { dir: -1, look: 'sly' }); P.poly([[2, -30], [-6, -24], [14, -23]], p[3]); P.ell(9, -33, 2, 7, '#d9534a', { rot: .5 }); b(-31, -3, 1.25, '#c98f5a', p[4], { dir: 1, look: 'sly' });
    P.rect(-P.X - 2, 30, P.X * 2 + 4, P.Y - 28, '#7a4a34', { sh: 3 }); const card = (x, y, a, k) => P.at(x, y, 1, a, () => { P.rect(-4, -6, 8, 12, '#fffaf0', { sh: 1 }); if (k) { P.poly([[-1.8, -2], [1.8, -2], [0, 4]], '#ef7f33'); P.line([[0, -2], [0, -4.4]], 1.2, '#4f9a4a'); } }); for (const [x, y, a] of [[22, 25, -.3], [28, 24, 0], [34, 25, .3], [-8, 33, .2], [-2, 34, -.1], [6, 33, .3]]) card(x, y, a, x < 0); for (let i = 0; i < 7; i++) P.ell(-20 + (i % 4) * 5, 36 + (i % 2) * 3, 2.2, 1.4, p[3]);
    P.path(q => { q.moveTo(-42, 14); q.bezierCurveTo(-52, 24, -48, 34, -43, 34); q.lineTo(-37, 29); q.lineTo(-38, 18); }, dark(p[4], .15), { sh: 2 }); card(-45, 29, .5, 1); }],
  ['Bather, Drying Her Ears', [['#6a7a6a', '#8a9a80', '#efe6d4', '#d9b48a', '#b5483c', '#4a5a4a', '#c9a86a']], (P, p) => { // seen from behind, minding her own business
    P.bg(p[0], p[1]); P.path(q => { q.moveTo(-P.X - 2, -P.Y - 2); q.lineTo(-P.X + 26, -P.Y - 2); q.bezierCurveTo(-P.X + 18, -10, -P.X + 30, 14, -P.X + 20, P.Y + 2); q.lineTo(-P.X - 2, P.Y + 2); }, p[5], { ang: 90, sh: 5 }); P.rect(-P.X, 36, P.X * 2, P.Y - 34, mix(p[1], '#5a4a3a', .5));
    P.path(q => { q.moveTo(-26, 44); q.lineTo(-28, 24); q.quadraticCurveTo(6, 14, P.X + 2, 24); q.lineTo(P.X + 2, 44); }, p[2], { sh: 4 }); for (let i = 0; i < 5; i++) P.curve([-20 + i * 14, 26, -18 + i * 14, 32, -24 + i * 14, 38, -20 + i * 14, 43], .9, dark(p[2], .2));
    P.path(q => { q.moveTo(-3, -14); q.bezierCurveTo(-26, -8, -20, 6, -17, 14); q.bezierCurveTo(-24, 24, -16, 32, 4, 32); q.bezierCurveTo(26, 32, 28, 22, 20, 13); q.bezierCurveTo(23, 2, 22, -10, 5, -14); }, p[3], { sh: 7 }); P.curve([1, -8, -2, 4, 3, 14, 1, 26], .9, dark(p[3], .22)); P.circ(3, 27, 5.4, '#fff6e6', { sh: 2 });
    P.line([[-15, -4], [-25, -20], [-13, -36]], 6, p[3]); P.circ(1, -23, 10, p[3], { sh: 3 }); P.path(q => { q.moveTo(-10, -24); q.bezierCurveTo(-12, -40, 12, -44, 13, -25); q.quadraticCurveTo(2, -31, -10, -24); }, p[2], { sh: 3 }); for (let i = 0; i < 4; i++) P.line([[-7 + i * 5, -27 - (i % 2)], [-5 + i * 5, -36]], 1.4, p[4]); P.ell(-6, -45, 3.4, 11, p[3], { rot: -.35, sh: 1 }); P.ell(9, -44, 3.4, 11, p[3], { rot: .3, sh: 1 }); P.path(q => { q.moveTo(-18, -44); q.quadraticCurveTo(-4, -50, 2, -40); q.lineTo(-3, -34); q.quadraticCurveTo(-10, -42, -17, -36); }, '#fffaf0', { sh: 2 }); }]
];

// which painting a seed means: the picture, its simple copy, its colours, and v (odd ones are mirrored)
const ref = seed => { const m = seed > 99, L = m ? MASTERS : WORKS, i = m ? (seed - 100) % L.length : seed % L.length, v = m ? 0 : Math.floor(seed / L.length); return { work: L[i], copy: () => (m ? COPYM : COPY)[i], v, p: L[i][1][v % L[i][1].length] }; };

// canvas weave and a touch of old varnish
function finish(P, w, h) {
  const c = P.c;
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = c.createPattern(grain(), 'repeat'); c.fillRect(0, 0, w, h);
  const g = c.createRadialGradient(w * .42, h * .36, Math.min(w, h) * .3, w / 2, h / 2, Math.hypot(w, h) * .56); g.addColorStop(0, 'rgba(255,240,210,.07)'); g.addColorStop(1, 'rgba(40,8,40,.2)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
}
const cache = new Map();
function paint(seed, w, h) {
  seed = Math.abs(Math.floor(seed || 0)); w = Math.max(8, Math.round(w || 256)); h = Math.max(8, Math.round(h || 256));
  const key = seed + '|' + w + '|' + h; if (cache.has(key)) return cache.get(key);
  const { work: [, , draw], v, p } = ref(seed), P = Painter(w, h, seed), c = P.c;
  if (v % 2) c.scale(-1, 1); // every other printing is mirrored
  draw(P, p, v);
  finish(P, w, h);
  if (cache.size > 80) cache.delete(cache.keys().next().value); cache.set(key, P.cv); return P.cv;
}

/* ---------- copycat: each work boiled down to five bold shapes, and the bunny's forgery of it ----------
   Everything here is written in the painter's units (origin in the middle, short side 100), then handed out in 0..1.
   A coordinate on the rim of the square (0 or 1) means "carries on to the edge of the canvas". */
const E = (x, y, a, b = a, rot = 0, n = 30) => Array.from({ length: n }, (_, i) => { const t = i / n * TAU, p = Math.cos(t) * a, q = Math.sin(t) * b; return [x + p * Math.cos(rot) - q * Math.sin(rot), y + p * Math.sin(rot) + q * Math.cos(rot)]; });
const F = (...segs) => { const o = [segs[0]]; for (const s of segs.slice(1)) { const [x, y] = o[o.length - 1]; if (s.length === 2) o.push(s); else for (let i = 1; i <= 10; i++) { const t = i / 10, u = 1 - t; o.push(s.length === 4 ? [u * u * x + 2 * u * t * s[0] + t * t * s[2], u * u * y + 2 * u * t * s[1] + t * t * s[3]] : [u * u * u * x + 3 * u * u * t * s[0] + 3 * u * t * t * s[2] + t * t * t * s[4], u * u * u * y + 3 * u * u * t * s[1] + 3 * u * t * t * s[3] + t * t * t * s[5]]); } } return o; };
const BX = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const TR = (a, x, y, s = 1, rot = 0) => a.map(([p, q]) => [x + (p * Math.cos(rot) - q * Math.sin(rot)) * s, y + (p * Math.sin(rot) + q * Math.cos(rot)) * s]);
const ARCH = (x, y, w, h) => F([x - w, y], [x - w, y - h], ...E(x, y - h, w).slice(16, 30), [x + w, y - h], [x + w, y]);
const CL = F([-15, 6], [-25, 5, -23, -8, -13, -7], [-12, -17, 2, -17, 3, -10], [9, -16, 17, -10, 14, -6], [25, -6, 23, 6, 15, 6]);
const HILL = y => F([-50, y], [-25, y - 5, 0, y], [25, y + 4, 50, y - 1], [50, 50], [-50, 50]);
const LOW = y => BX(-50, y, 100, 50 - y);
const steps = (x, y, n, a, b, w) => { const o = [[x, y]]; for (let i = 0; i < n; i++) o.push([x + i * a, y - (i + 1) * b], [x + (i + 1) * a, y - (i + 1) * b]); const ex = x + n * a, ey = y - n * b; o.push([ex + w, ey], [ex + w, ey + 11], [ex, ey + 11], [x + 9, y + 9], [x, y + 9]); return o; };
const W1 = '#fffaf0';
// each entry: s(p, v) -> five [points, colour] back to front; d(K, p, i, v) paints the small stuff just after shape i (-1 = before them all)
const COPY = [
  { s: (p, v) => { const x = (v % 2 ? 20 : -18) * .55 + 6; return [[LOW(4), p[2]], [E(v % 2 ? 20 : -18, -24, 15), p[3]], [TR([[-3, -4], [-3, -27], [-14, -4]], x, 30, 1.15), p[5]], [TR([[-1, -2], [-1, -34], [16, -4]], x, 30, 1.15), p[3]], [TR(F([-20, 0], [21, 0], [17, 11, 9, 11], [-11, 11], [-18, 9, -20, 0]), x, 30, 1.15), p[4]]]; },
    d(K, p, i, v) { const m = v % 2 ? 20 : -18, x = m * .55 + 6; if (i < 0) K.disc(m, -24, 21, mix(p[1], p[3], .3)); if (i === 1) for (let k = -K.X - 4; k < K.X; k += 9) { const h = 8 + (Math.abs(k * 7.3) % 9); K.poly([[k, 5], [k, 4 - h], [k + 4.7, -1 - h], [k + 9.4, 4 - h], [k + 9.4, 5]], dark(p[0], .35)); if (K.r() < .6) K.box(k + 3.4, 6 - h, 2.6, 3.2, p[5]); }
      if (i === 1) { for (let k = 0; k < 9; k++) K.line([[m - 9 + k * .3, 8 + k * 4.6], [m + 9 - k * .3, 8 + k * 4.6]], 1.6, light(p[3], .1)); const a = -m * 1.45; K.poly([[a - 1, 12], [a - 1, -9], [a + 11, 11]], W1); K.poly([[a - 14, 14], [a + 14, 14], [a + 7, 21], [a - 8, 21]], p[6]); } if (i === 4) { K.line([[x - 2, 32], [x - 2, -11]], 1.4, INK); K.line([[x - 21, 33], [x + 22, 33]], 1.5, light(p[4], .6)); } } },
  { s: p => [[LOW(12), p[1]], [F([14, 16], [30, 12, 30, -10], [39, -14], [40, 22, 14, 28]), p[3]], [F([-19, -6], [-24, -44, 9, -46, 3, -6]), p[4]], [E(-8, 9, 29, 23), p[3]], [E(33, 27, 12, 9), p[4]]],
    d(K, p, i) { if (i === 0) { for (let j = 0; j < 7; j++) for (let k = -9; k < 9; k++) if ((k + j) & 1) { const s = 9 * (1 + j * .14), y = 12 + j * 7.2; if (y < K.Y) K.poly([[k * s, y], [k * s + s, y], [k * s + s, y + 7.2], [k * s, y + 7.2]], p[2]); } K.line(F([-31, -6], [-56, -16, -54, 26, -27, 20]), 6, dark(p[3], .15)); } if (i === 1) { K.poly([[-18, -26], [-29, -34], [-27, -19]], dark(p[4], .18)); K.poly([[-11, -36], [-4, -47], [1, -33]], dark(p[4], .18)); } if (i === 3) { K.poly(E(-8, -11, 16, 4), dark(p[3], .4)); K.poly(F([-19, -11], [-22, -26, -8, -30], [6, -26, 3, -11]), p[4]); K.eye(-3, -27, 4.6); K.smile(-3, -20, 3); for (let k = 0; k < 5; k++) K.disc(-28 + k * 10, 12 + Math.sin(k * .8) * 3, 2.6, p[2]); K.disc(-41, 27, 7.5, p[5]); K.line([[-41, 20], [-39, 15]], 1.3, INK); } } },
  { s: p => [[F([-44, 50], [-42, 26, -20, 20, -4, 20], [20, 20, 36, 30, 38, 50]), p[4]], [F([-16, 26], [-24, 6, 2, 2, -8, -12], [-16, -30, 16, -34, 15, -14], [14, 2, -2, 8, 10, 26]), p[2]], [[[11, -20], [47, -11], [11, -8]], p[3]], [TR(F([-13, -21], [12, -21], [12, -3], [21, -2, 21, 1], [0, 6, -21, 1], [-21, -2, -13, -3]), 2, -27, 1, -.1), p[4]], [[[-17, 19], [-3, 25], [12, 19], [12, 36], [-3, 29], [-17, 36]], p[5]]],
    d(K, p, i) { if (i < 0) K.poly(E(0, -4, 40, 46), mix(p[0], '#fff1cf', .2)); if (i === 2) { K.poly(F([-10, -17], [-24, -14, -31, -4], [-22, -8, -7, -10]), p[4]); K.line([[13, -14.5], [42, -11.5]], 1, dark(p[3], .45)); K.disc(6, -17, 7.6, p[3]); K.eye(6, -17, 5.8); K.line(F([-1, -14], [-10, 0, -4, 14, 4, 24]), 1, p[3]); } if (i === 3) K.poly(TR(BX(-13, -7, 25, 5), 2, -27, 1, -.1), p[5]); if (i === 4) K.disc(-3, 27, 3.6, dark(p[5], .25)); } },
  { s: p => [[E(27, -27, 14), p[4]], [steps(-51, 45, 6, 8, 6.2, 34), p[2]], [steps(-51, 45, 4, 8, 5, 18).map(q => [q[0], -q[1]]), p[5]], [ARCH(20, 7.8, 6, 14), p[5]], [ARCH(-10, 25, 6, 13).map(q => [q[0], -q[1]]), p[2]]],
    d(K, p, i) { if (i === 2) { K.poly(ARCH(20, 7.8, 8, 14), p[3]); K.poly(ARCH(-10, 25, 8, 13).map(q => [q[0], -q[1]]), p[3]); for (let k = 0; k < 6; k++) K.line([[-51 + k * 8, 38.8 - k * 6.2], [-43 + k * 8, 38.8 - k * 6.2]], 1.8, p[3]); for (let k = 0; k < 4; k++) K.line([[-51 + k * 8, -40 + k * 5], [-43 + k * 8, -40 + k * 5]], 1.8, p[3]); K.line([[-3, 7.8], [31, 7.8]], 1.8, p[3]); K.disc(-22, 15, 5, p[4]); K.poly(TR(CL, 26, 40, .8), p[3]); } if (i === 3) K.disc(23, 1, .9, p[4]); } },
  { s: p => [[F([-21, 38], ...E(0, 38, 21).slice(15, 30), [21, 38]), p[2]], [TR(BX(-36, -5, 72, 8), 0, 14, 1, -.06), p[3]], [E(-24, 1, 10.5), p[4]], [[[8, 7], [34, 5.5], [20, -17]], p[5]], [F([-37, -19], ...E(-24, -19, 13).slice(15, 30), [-11, -19]), p[3]]],
    d(K, p, i) { if (i < 0) K.poly(LOW(38), p[5]); if (i === 4) { K.poly(F([-30, -19], ...E(-24, -19, 6).slice(15, 30), [-18, -19]), p[0]); K.poly(TR(BX(-15, -6, 30, 9), -24, -13, 1, .05), p[6]); K.poly(E(20, -23, 13, 6, .1), p[2]); K.disc(22, -36, 7, p[4]); for (let k = 0; k < 3; k++) K.disc(-23 + k * 10, -40, 2.4, p[5]); } } },
  { s: p => [[HILL(30), p[4]], [TR(CL, 0, -26, 2.05), p[2]], [F([-10, 37], [-9, 21, 0, 21], [9, 21, 11, 37]), p[5]], [F([-19, 14], [-17, -6, 1, -7], [19, -6, 21, 14], [14, 9, 8, 14], [1, 9, -6, 14], [-13, 9, -19, 14]), p[3]], [F([-31, -8], [-22, 8, -31, 12], [-40, 8, -31, -8]), p[2]]],
    d(K, p, i) { if (i === 1) { K.poly(TR(CL, -3, -30, 1.5), light(p[2], .12)); K.doze(1, -24, 3); K.line([[1, 8], [1, 33]], 1.6, INK); } if (i === 2) { K.eye(-3, 27, 1.6, 1); K.poly([[-6, 27], [-12, 30], [-5, 31]], p[3]); } if (i === 3) K.poly(F([-6, 14], [-6, 0, 1, -7], [8, 0, 8, 14], [1, 9, -6, 14]), light(p[3], .35)); if (i === 4) for (const [x, y, k] of [[-23, 8, 3], [-38, 20, 5], [28, -2, 5], [36, 8, 3], [27, 16, 2], [38, 24, 5]]) K.poly(F([x, y - 5], [x + 3.6, y + 1, x, y + 2.6], [x - 3.6, y + 1, x, y - 5]), p[k]); } },
  { s: p => [[LOW(27), p[5]], [[[-9, -13], [15, -13], [21, 24], [-15, 24]], p[3]], [BX(-7, -29, 20, 14), p[4]], [[[-13, 13], [19, 13], [20.4, 21], [-14.4, 21]], p[2]], [F([-10, -27], [-4, -46, 16, -42], [30, -38, 29, -22], [22, -32, 16, -27]), p[2]]],
    d(K, p, i) { if (i < 0) K.poly([[4, -21], [-50, -36], [-50, -5]], mix(p[4], mix(p[0], p[1], .5), .6)); if (i === 0) K.poly(F([-26, 34], [-18, 20, 0, 22], [26, 18, 36, 34]), dark(p[5], .5)); if (i === 3) { K.poly([[-10.5, -3], [16.5, -3], [17.8, 5], [-11.8, 5]], p[2]); K.box(-12, -15, 30, 4, p[2]); K.doze(3, -23, 2.7); K.disc(3, -18.4, 1.3, INK); } if (i === 4) { K.box(-11, -29.5, 28, 4.6, p[3]); K.disc(29, -20, 4, p[3]); for (let k = 0; k < 6; k++) K.line([[-44 + k * 16, 40 - (k % 2) * 5], [-38 + k * 16, 40 - (k % 2) * 5]], 1.3, light(p[5], .4)); } } },
  { s: p => [[TR(CL, -5, -38, 1.15), p[5]], [F([-47, 44], [-24, 34, -22, -8, -15, -21], [0, -16, 15, -21], [22, -8, 26, 34, 48, 44]), p[2]], [F([-15, -21], [-14, -4, -9, -4], [-5, -5, -5, -11], [-1, 3, 3, -9], [7, -2, 11, -8], [14, -12, 15, -21], [0, -27, -15, -21]), p[3]], [LOW(31), p[4]], [F([14, 16], [38, 16], [37, 31, 26, 31], [15, 31, 14, 16]), p[5]]],
    d(K, p, i) { if (i < 0) K.poly(HILL(26), mix(p[2], p[1], .5)); if (i === 2) { K.doze(-1, 9, 3.6, '#fff3d8', 1.8); K.disc(-14, 15, 3.4, mix(p[2], p[3], .55)); K.disc(12, 15, 3.4, mix(p[2], p[3], .55)); K.smile(-1, 15, 3, '#fff3d8'); } if (i === 3) { for (let x = -K.X; x < K.X + 6; x += 9) K.disc(x, 37.5, 4.4, p[5]); K.poly(BX(-50, 31, 100, 5.5), p[4]); K.poly(E(26, 32, 15, 3), p[5]); K.line(F([37, 19], [44, 20, 41, 26], [38, 28, 34, 27]), 2.2, p[5]); } if (i === 4) { K.poly(E(26, 16, 12, 2.6), '#8a4a2a'); K.disc(26, 24, 2.6, p[3]); K.line(F([23, 11], [19, 7, 27, 4, 23, -1]), 1.6, W1); K.line(F([30, 11], [26, 7, 34, 4, 30, -1]), 1.6, W1); } } },
  { s: p => [[TR(CL, 36, 11, .62), p[3]], [F([-50, 34], [-42, 27], [-34, 33], [-34, 27], [-25, 19], [-16, 27], [-16, 33], [-8, 26], [0, 33], [0, 28], [9, 20], [18, 28], [18, 34], [27, 27], [35, 33], [42, 26], [50, 32], [50, 50], [-50, 50]), p[4]], [TR(F([-26, 0], [-47, -17], [-39, 0, -46, 18]), 0, -8, 1, -.12), p[5]], [TR(F([-10, -14], [4, -34, 22, -26], [16, -10]), 0, -8, 1, -.12), p[5]], [TR(F([-31, 0], [-14, -27, 28, -26, 42, 0], [28, 25, -14, 25, -31, 0]), 0, -8, 1, -.12), p[2]]],
    d(K, p, i) { if (i < 0) K.poly(TR(CL, -36, -34, .7), mix(p[0], '#ffffff', .4)); if (i === 1) for (const x of [-43, -27, -22, -9, 7, 12, 26, 41]) K.box(x, 37, 3.4, 4.6, p[5]); if (i === 4) { K.poly(TR(F([21, -20], [36, -14, 42, 0], [36, 14, 21, 19], [12, 0, 21, -20]), 0, -8, 1, -.12), light(p[2], .3)); for (let a = 0; a < 5; a++) for (let b = -2; b < 3; b++) { const x = -18 + a * 7.6, y = b * 7 + (a % 2) * 3.5; if (Math.abs(y) < 9 + a * 2) K.line(TR(F([x, y - 4], [x + 6, y, x, y + 4]), 0, -8, 1, -.12), 1.7, p[3]); } K.poly(TR([[8, 4], [-5, 13], [8, 13]], 0, -8, 1, -.12), dark(p[2], .25)); K.eye(28, -15.5, 5); K.smile(33, -8, 4); } } },
  { s: p => [[HILL(33), p[4]], [F([-40, 37], [-26, 26, 0, 28], [20, 28, 20, 12, 23, 2], [26, -10, 43, -4, 40, 9], [37, 24, 40, 37, 22, 37]), p[3]], [BX(-20, -29, 7, 16), p[5]], [E(-7, 8, 25), p[2]], [ARCH(-7, 23, 6, 12), p[5]]],
    d(K, p, i) { if (i < 0) K.poly(HILL(16), mix(p[4], p[1], .45)); if (i === 1) { K.line([[29, -2], [26, -17]], 2, p[3]); K.line([[36, 0], [40, -14]], 2, p[3]); K.eye(26, -18, 3.4); K.eye(40, -15, 3.4); K.smile(34, 8, 3); } if (i === 3) { const a = []; for (let t = .6; t < 6.5; t += .2) a.push([-7 + Math.cos(t) * (24 - t * 1.05), 8 + Math.sin(t) * (24 - t * 1.05)]); K.line(a, 2.6, light(p[2], .55)); for (const [x, y] of [[-20, 2], [6, 2], [-7, -6]]) { K.disc(x, y, 4.2, '#ffe9a0'); K.line([[x - 4, y], [x + 4, y]], 1, p[5]); K.line([[x, y - 4], [x, y + 4]], 1, p[5]); } } if (i === 4) { K.disc(-3, 17, .9, p[3]); K.disc(-15, -34, 3, W1); K.disc(-10, -39, 4, W1); K.disc(-3, -43, 5, W1); } } },
  { s: p => [[E(8, -9, 33), p[2]], [LOW(12), p[4]], [BX(-49, -6, 21, 15), p[5]], [BX(-25, -6, 21, 15), p[5]], [F([-1, -10], [12, -10], [12, -1], [28, -1], [35, 4, 28, 9], [-1, 9]), p[3]]],
    d(K, p, i) { if (i === 0) for (const [x, y, R] of [[20, -26, 3], [24, -2, 3]]) K.disc(x, y, R, mix(p[2], p[1], .22)); if (i === 1) { for (let x = -K.X - 14 + (K.X % 1); x < K.X + 20; x += 24) K.poly(F([x, K.Y + 2], [x, 30], ...E(x + 8.5, 30, 8.5).slice(16, 30), [x + 17, 30], [x + 17, K.Y + 2]), mix(p[1], p[0], .3), 1); K.poly([[28, 12], [37, 12], [30, 5]], INK); K.box(20, -11, 5, 11, dark(p[3], .4)); } if (i === 4) { for (const x of [-49, -25]) { K.box(x - 1, -6.5, 23, 3.4, dark(p[5], .35)); for (let k = 0; k < 3; k++) K.box(x + 2.5 + k * 6, -1, 4, 5, '#ffe9a0'); K.disc(x + 5, 10, 2.8, INK); K.disc(x + 16, 10, 2.8, INK); } K.box(-2, -10, 15, 3.6, dark(p[3], .4)); K.box(2.5, -4, 6, 6, '#ffe9a0'); for (const x of [4, 14, 24]) K.disc(x, 10, 3.6, INK); K.disc(21, -16, 3.5, '#fbeee3'); K.disc(15, -21, 5, '#fbeee3'); K.disc(6, -25, 6.6, '#fbeee3'); K.disc(-6, -27, 5, '#fbeee3'); } } },
  { s: p => [[E(-27, 7, 13.3), p[2]], [E(29, 9, 12.6), p[4]], [E(1, 3, 16.5), p[3]], [TR(F([-11, -9], [-10, -32, 0, -33], [10, -32, 11, -9]), 1, 3, 1.18), p[2]], [F([10, -3], [20, -6], [22, -13, 29, -12], [36, -13, 38, -6], [48, -3], [29, 3, 10, -3]), p[5]]],
    d(K, p, i) { const B = (x, y, s, f, k) => { K.poly(E(x + f * 4 * s, y + 6 * s, 8 * s, 7 * s), light(k, .55)); K.poly(E(x - f * 6 * s, y + 3 * s, 5.5 * s, 8 * s, f * .5), dark(k, .22)); K.poly([[x + f * 12 * s, y - 5 * s], [x + f * 21 * s, y - 1.5 * s], [x + f * 12 * s, y + 2 * s]], '#f6b73c'); K.eye(x + f * 6 * s, y - 4.5 * s, 2.8 * s); }; const tail = (x, y, s, f, k) => { K.poly([[x - f * 9 * s, y + 3 * s], [x - f * 23 * s, y + 15 * s], [x - f * 14 * s, y + 17 * s]], dark(k, .3)); K.line([[x - 3, y + 11 * s], [x - 3, y + 17 * s]], 1.4, INK); K.line([[x + 3, y + 11 * s], [x + 3, y + 17 * s]], 1.4, INK); };
      if (i < 0) { K.line([[-K.X - 2, 24], [K.X + 2, 26]], 2, INK); tail(-27, 7, .95, 1, p[2]); tail(29, 9, .9, -1, p[4]); tail(1, 3, 1.18, 1, p[3]); } if (i === 0) { B(-27, 7, .95, 1, p[2]); K.poly(F([-36, -5], ...E(-27, -5, 8.6).slice(16, 30), [-18, -5]), p[4]); K.line([[-40, -4.4], [-14, -4.4]], 3.4, p[4]); K.line([[-35, -7.5], [-19, -7.5]], 2.6, p[5]); } if (i === 1) B(29, 9, .9, -1, p[4]); if (i === 2) B(1, 3, 1.18, 1, p[3]); if (i === 3) { K.line([[-8, -17], [10, -17]], 2.2, p[5]); K.line([[-7, -25], [9, -25]], 2.2, p[5]); K.box(-13.7, -12.5, 29.5, 6, p[5]); K.disc(1, -38, 5.4, p[5]); } if (i === 4) { K.line([[21, -5.6], [37, -5.6]], 2.4, p[2]); K.disc(22, -8, 3, p[2]); } } },
  { s: p => [[F([-28, -39], [-17, -36, -18, -27], [-21, -20, -30, -23], [-36, -28, -33, -36], [-31, -39, -28, -39]), p[5]], [F([-50, 42], [-46, -6, -12, -24, 14, -14], [38, -4, 48, 22, 48, 42]), p[2]], [[[13, -21], [20.5, -31], [28, -21]], '#d9534a'], [E(-20, 27, 10, 7), p[3]], [HILL(42), p[4]]],
    d(K, p, i) { if (i < 0) K.poly(HILL(9), mix(p[4], p[1], .45)); if (i === 1) { for (let k = 0; k < 5; k++) K.line(F([-20 + k * 13, -16 + Math.abs(k - 1.6) * 3], [-17 + k * 13.5, -6, -24 + k * 14.5, 3 + (k % 2) * 5]), 4.2, dark(p[2], .3)); K.box(16, -22, 9, 9, p[3]); K.box(19, -19, 3, 6, INK); } if (i === 2) { K.poly([[-40, 12], [-37, -6], [-26, 6]], p[2]); K.poly([[-14, 6], [-4, -6], [-1, 13]], p[2]); K.poly([[-37, 8], [-36, 0], [-30, 6]], '#f3a0a0'); K.poly([[-10, 6], [-5, 0], [-4, 10]], '#f3a0a0'); K.poly(E(-20, 21, 23, 17), light(p[2], .1)); } if (i === 3) { K.doze(-20, 18, 4.4, INK, 1.7); K.poly([[-22.5, 23], [-17.5, 23], [-20, 26]], '#e2607a'); for (const s of [-1, 1]) for (const k of [0, 1]) K.line([[-20 + s * 11, 26 + k * 3], [-20 + s * 27, 24 + k * 6]], .9, W1); K.line(F([44, 34], [30, 28, 8, 30, 3, 38]), 8, dark(p[2], .15)); } if (i === 4) for (let k = 0; k < 7; k++) { const x = -K.X + 6 + k * (K.X * 2 - 8) / 6; K.poly([[x - 4, 41], [x, 28 + (k % 3) * 3], [x + 4, 41]], dark(p[4], .25)); } } },
  { s: p => [[LOW(24), p[5]], [[[-7, 27], [7, 27], [28, 50], [-28, 50]], p[2]], [TR(F([0, -27], [12, -27, 8, -11, 16, -3], [26, 12, 12, 23, 0, 22], [-12, 23, -26, 12, -16, -3], [-8, -11, -12, -27, 0, -27]), -15, -10, 1.12, -.05), p[2]], [TR(F([0, -14], [16, -24, 27, -4, 16, 11], [8, 21, 0, 17], [-8, 21, -16, 11], [-27, -4, -16, -24, 0, -14]), 25, -21, .78), p[3]], [E(26, 15, 9.4), p[4]]],
    d(K, p, i) { const bk = (x, y, s) => { K.line([[x - 9 * s, y - 13 * s], [x - 4 * s, y]], .9, INK); K.line([[x + 9 * s, y - 13 * s], [x + 4 * s, y]], .9, INK); K.box(x - 5 * s, y, 10 * s, 7 * s, '#a8683a'); }; if (i < 0) K.poly(TR(CL, -38, 8, .6), W1); if (i === 1) { K.poly([[-28, 50], [-7, 27], [-15, 27], [-50, 50]], dark(p[5], .2)); K.poly([[28, 50], [7, 27], [15, 27], [50, 50]], dark(p[5], .2)); bk(-14, 21, 1.1); bk(25, -2, .8); bk(26, 27, .5); } if (i === 4) for (const [x, y, s] of [[-17, -40, 1.1], [25, -31, .8], [26, 6, .5]]) { K.line([[x, y], [x + 2 * s, y - 6 * s]], 1.8 * s, '#6b3a22'); K.poly(E(x + 7 * s, y - 5 * s, 6 * s, 2.6 * s, -.4), p[5]); } } },
  { s: p => [[TR(CL, -5, -34, 1.7), p[6]], [TR(F([1, -27], [21, -16, 17, -1], [1, -1]), 5, -4, .9, .22), p[2]], [TR(F([-18, 1], [20, 1], [14, 13, 0, 13], [-13, 13, -18, 1]), 5, -4, .9, .22), p[4]], [F([-36, 8], [-34, -13, -22, -10], [-29, -4, -20, 0], [-10, 6, -4, -1], [4, 7, 12, 0], [18, -13, 29, -8], [22, -4, 32, 8]), p[3]], [F([-36, 2], [32, 2], [31, 26, 18, 37, -2, 37], [-22, 37, -35, 26, -36, 2]), p[2]]],
    d(K, p, i) { if (i < 0) { K.poly(LOW(34), p[5]); K.poly(E(-2, 38, 41, 6.4), light(p[2], .1)); K.line(F([32, 4], [45, 2, 44, 14], [40, 22, 30, 21]), 6, dark(p[2], .1)); } if (i === 0) { K.poly([[-20, -26], [-12, -26], [-15, -17], [-10, -17], [-22, -2], [-19, -13], [-24, -13]], '#ffe27a'); for (let k = 0; k < 7; k++) K.line([[1 + k * 3.6, -20 + (k % 3) * 4], [-1 + k * 3.6, -14 + (k % 3) * 4]], 1.2, light(p[6], .5)); K.poly(TR([[-2, -20], [-2, -1], [-14, -1]], 5, -4, .9, .22), p[5]); K.line(TR([[0, 4], [0, -28]], 5, -4, .9, .22), 1.8, INK); } if (i === 3) { K.line(F([-33, -2], [-32, -10, -22, -10]), 2, W1); K.line(F([14, -2], [18, -12, 28, -8]), 2, W1); } if (i === 4) { for (let k = 0; k < 5; k++) K.line(E(-25 + k * 11.5, 15, 5).slice(15, 30).concat([[-20 + k * 11.5, 15]]), 2.4, k % 2 ? p[4] : p[3]); K.line([[-36, 2.6], [32, 2.6]], 2.4, p[5]); } } },
  { s: p => [[E(14, -22, 15), p[5]], [HILL(30), p[4]], [BX(-39, -50, 8, 88), p[2]], [F([-2, 28], [-16, 28, -25, 20, -22, 8], [-40, 18, -34, 44, -6, 39], [19, 39], [21, 28, 21, 12, 8, 3], [-1, 7, -6, 16, -6, 29]), p[3]], [F([-3, -8], [-3, -20], [6, -11], [14, -11], [23, -20], [23, -8], [27, -4, 26, -6], [22, 6, 10, 14], [-2, 6, -6, -6]), p[3]]],
    d(K, p, i) { if (i < 0) for (let k = 0; k < 9; k++) { const x = -K.X + (k + .3) * K.X * 2 / 9; K.poly([[x, -50], [x + 2.6, -50], [x + 2.6, 34], [x, 34]], mix(p[1], p[2], .35)); } if (i === 2) { K.poly(BX(-19, -50, 5.5, 88), p[2]); K.poly(BX(32, -50, 9, 88), p[2]); for (const [x, w] of [[-39, 8], [-19, 5.5], [32, 9]]) for (let y = -44; y < 34; y += 11) K.poly((y + 44) % 22 ? [[x, y], [x + w * .6, y + 1], [x, y + 2.6]] : [[x + w, y + 3], [x + w * .35, y + 4], [x + w, y + 5.6]], INK); } if (i === 3) { K.poly(F([-22, 8], [-30, 13, -30, 24], [-24, 19], [-21.5, 21], [-23.5, 14, -22, 8]), W1); K.poly(F([4, 12], [12, 26, 17, 11]), W1); } if (i === 4) { K.poly(F([-6, -6], [4, -2, 10, 14], [-2, 6, -6, -6]), W1); K.poly(F([26, -6], [16, -2, 10, 14], [22, 6, 26, -6]), W1); K.disc(10, 12.6, 2.4, INK); K.eye(4, -2.6, 2.1, 1); K.eye(16, -2.6, 2.1, 1); } } },
  { s: p => [[E(26, -34, 7.5), p[5]], [LOW(-21), p[2]], [F([-25, -26], [-3, -26], [-6, -18, -14, -18], [-22, -18, -25, -26]), p[5]], [F([-34, 12], [-46, 10, -49, 2, -47, -6], [-41, -5, -38, -2, -36, 2], [-34, -4, -30, -8, -24, -8], [-24, 0, -27, 6, -30, 9]), p[4]], [F([-36, 6], [-22, 16, -14, -6, 14, -6], [38, -6, 47, 8, 45, 19], [41, 36, 10, 40, -8, 32], [-22, 26, -32, 18, -36, 6]), p[4]]],
    d(K, p, i) { if (i === 1) { K.poly([[-50, 14], [50, 14], [50, 50], [-50, 50]], mix(p[2], p[3], .7)); K.poly(F([-19, -26], [-18, -36, -14, -36], [-10, -36, -9, -26]), INK); K.disc(-14, -38, 3.6, '#f3c49a'); K.line([[-19, -39.5], [-9, -39.5]], 2.6, p[5]); } if (i === 2) K.line([[-13, -31], [1, -17]], 1.3, INK); if (i === 4) { K.poly(F([44, 21], [30, 22, 10, 23, -12, 28], [8, 38, 40, 38, 44, 21]), light(p[4], .65)); for (let k = 0; k < 3; k++) K.line(F([40, 25 + k * 3.4], [24, 26 + k * 3, 6, 28 + k * 2.4]), 1, mix(p[4], '#fff6e4', .3)); K.eye(27, 10, 3); K.poly(F([10, 24], [4, 42, -8, 42], [-6, 32, 0, 23]), dark(p[4], .25)); for (const [x, y] of [[-30, -4], [36, -12], [-10, -10], [-42, 26], [40, 40]]) K.line(E(x, y, 1.6, 1.6, 0, 12), .8, light(p[2], .5)); } } },
  { s: p => [[HILL(27), p[4]], [F([-25, 1], [-21, -4, -17, 1], [-17, 10, -14, 14, -2, 14], [18, 9, 21, 12, 20.5, -6], [25, -11, 29.5, -6], [31, 12, 30, 16, 6, 18], [-2, 23], [-24, 23, -25, 14, -25, 1]), p[2]], [F([-10, 40], [-10, -12], ...E(2, -12, 12).slice(16, 30), [14, -12], [14, 40]), p[2]], [TR([[-8.5, 1], [8.5, 1], [0, -21]], 3, -23, 1.05, .12), p[3]], [BX(24, 31, 16, 10), p[5]]],
    d(K, p, i) { if (i < 0) K.disc(-24, -20, 13, mix(p[1], '#ffffff', .5)); if (i === 2) { for (const x of [-5, 0]) K.line([[x, 20], [x, 36]], 1.2, light(p[2], .4)); K.eye(-3, -8, 2.2, 1); K.eye(6, -8, 2.2, 1); K.smile(1.5, -5, 4.6); K.disc(-6.5, -3, 2.2, p[3]); K.disc(9.5, -3, 2.2, p[3]); for (const [x, y, a] of [[25, -11, .2], [-21, -2, -.2]]) { K.poly(TR([[-5, 0], [5, 0], [0, -13]], x, y, 1, a), p[3]); K.disc(x + a * 12, y - 13, 2, p[5]); } } if (i === 3) { K.line([[-3, -29], [9, -31]], 2.4, p[5]); K.line([[0, -36], [8, -38]], 2.4, p[5]); K.disc(5.6, -45, 3.6, p[5]); } if (i === 4) { K.box(24, 31, 16, 3.6, p[3]); K.line([[32, 31], [32, 25]], 1.6, '#fbeee3'); K.poly(E(32, 22.6, 1.4, 2.4), '#ffb43c'); for (let k = 0; k < 18; k++) { const x = (K.r() * 2 - 1) * K.X, y = -K.Y + K.r() * (K.Y + 14); if (Math.abs(x - 2) > 15) K.box(x, y, 2.8, 2, [p[3], p[5], W1][k % 3]); } } } }
];
const EARS = (x, y, s, fur, K) => { for (const e of [-1, 1]) K.poly(E(x + e * 4 * s, y - 17 * s, 3.2 * s, 10 * s, e * .22), fur); };
const COPYM = [
  { s: p => [[LOW(14), p[2]], [F([-42, 50], [-40, 26, -14, 16], [14, 16], [40, 26, 42, 50]), p[3]], [F([-10, -24], [-28, -22, -24, 18], [-14, 22, -8, 4], [8, 4], [14, 22, 24, 18], [28, -22, 10, -24]), dark(p[4], .25)], [E(0, -8, 16.5, 17.5), p[4]], [E(-3, 42, 13, 6), p[4]]],
    d(K, p, i) { if (i < 0) K.poly(HILL(-4), mix(p[2], p[0], .55)); if (i === 3) { K.eye(-7, -11, 3.2); K.eye(8, -11, 3.2); K.disc(1, -4, 2, '#e9a39a'); K.smile(2, 2, 5); } if (i === 4) K.line([[-14, 41], [8, 43]], 1, INK); } },
  { s: p => [[LOW(4), mix(p[2], p[3], .3)], [E(-25, 12, 12, 15), p[3]], [E(25, 12, 12, 15), p[4]], [BX(-50, 22, 100, 15), W1], [[[-8, 26], [8, 26], [0, -8]], '#ef7f33']],
    d(K, p, i) { if (i < 0) for (const x of [-44, -34, 32, 42]) K.box(x, -50, 5, 54, p[2]); if (i === 2) for (const x of [-25, 25]) { EARS(x, 0, .8, '#e8cfa8', K); K.disc(x, 0, 9, '#e8cfa8'); K.eye(x - 3.4, -1, 1.9); K.eye(x + 3.4, -1, 1.9); K.smile(x, 4, 2.4); } if (i === 4) { K.poly([[-4, -7], [4, -7], [0, -17]], p[4]); for (const x of [-38, -18, 18, 38]) K.disc(x, 26, 3.4, p[5]); } } },
  { s: p => [[F([-50, 34], [-20, 24, 0, 28], [25, 32, 50, 26], [50, 50], [-50, 50]), p[2]], [F([-9, 6], [-18, 24, -18, 42], [15, 42], [16, 22, 9, 6]), p[3]], [E(0, -5, 10.5), '#fbf3e6'], [F([20, -46], [0, -54, -26, -47], [-32, -36, -30, -24], [-6, -22, 19, -22]), p[4]], [E(-32, 18, 9, 16), p[5]]],
    d(K, p, i) { if (i === 0) K.line([[17, 6], [20, -47]], 2.2, '#7a5a3a'); if (i === 2) { EARS(0, -5, .9, '#fbf3e6', K); K.eye(-4, -7, 2); K.eye(4, -7, 2); K.disc(0, 0, 1.8, INK); K.line([[7, 8], [18, -14]], 4, '#fbf3e6'); } if (i === 3) K.line([[18, -34], [-26, -36]], 1.5, '#d8efb0'); if (i === 4) { K.disc(-32, -2, 8, '#8a7a74'); K.box(-38, -24, 12, 15, INK); K.eye(-35, -3, 1.8); K.eye(-29, -3, 1.8); } } },
  { s: p => [[LOW(8), p[2]], [F([-15, -40], [-46, -24, -38, 6], [-18, 2]), p[4]], [TR(BX(-44, -5, 88, 12), 0, 28, 1, -.07), p[3]], [E(4, 14, 11, 12), p[5]], [E(31, -2, 9, 13), p[6]]],
    d(K, p, i) { if (i === 1) K.line([[-20, 24], [-16, -44]], 2.6, '#5a3a24'); if (i === 3) { EARS(4, 0, .75, '#e8cfa8', K); K.disc(4, 0, 8, '#e8cfa8'); K.eye(1, -1, 1.7); K.eye(7, -1, 1.7); } if (i === 4) { EARS(31, -17, .7, '#fbf3e6', K); K.disc(31, -17, 7.6, '#fbf3e6'); K.eye(28, -18, 1.7); K.eye(34, -18, 1.7); K.line([[36, -6], [43, -30]], 3, '#fbf3e6'); K.poly([[42, -32], [50, -40], [50, -28]], W1); } } },
  { s: p => [[F([-48, 40], [-48, 8, -30, 8], [-13, 8, -13, 40]), p[4]], [F([-16, 40], [-14, 4, 2, 4], [18, 4, 20, 40]), p[5]], [F([14, 40], [14, 8, 32, 8], [48, 8, 49, 40]), p[2]], [LOW(30), '#7a4a34'], [TR(BX(-6, -8, 12, 16), -44, 28, 1, .4), W1]],
    d(K, p, i) { if (i === 2) for (const [x, y, f] of [[-31, -3, '#c98f5a'], [2, -9, '#fbf3e6'], [32, -3, '#e8cfa8']]) { EARS(x, y, 1, f, K); K.disc(x, y, 11, f); K.eye(x - 4, y - 2, 2.2); K.eye(x + 4, y - 2, 2.2); K.smile(x, y + 4, 2.6); } if (i === 4) K.poly([[-46, 25], [-41, 27], [-46, 33]], '#ef7f33'); } },
  { s: p => [[F([-28, 44], [-28, 24], [6, 14, 50, 24], [50, 44]), p[2]], [F([-3, -14], [-26, -8, -17, 14], [-24, 32, 4, 32], [28, 30, 20, 13], [24, -10, 5, -14]), p[3]], [E(1, -23, 10), p[3]], [F([-10, -24], [-12, -42, 1, -40], [14, -40, 13, -25]), p[4]], [E(3, 27, 6), W1]],
    d(K, p, i) { if (i < 0) K.poly([[-50, -50], [-26, -50], [-30, 50], [-50, 50]], p[5]); if (i === 2) { K.poly(E(-6, -44, 3.4, 10, -.35), p[3]); K.poly(E(9, -43, 3.4, 10, .3), p[3]); } if (i === 1) { K.line([[-15, -4], [-25, -20], [-10, -36]], 5, p[3]); K.line([[1, -8], [2, 20]], 1, dark(p[3], .25)); } } }
];
const gap = (a, b) => { const p = hx(a), q = hx(b), m = (p[0] + q[0]) / 2; return Math.sqrt((2 + m / 256) * (p[0] - q[0]) ** 2 + 4 * (p[1] - q[1]) ** 2 + (2 + (255 - m) / 256) * (p[2] - q[2]) ** 2); };
const norm = seed => Math.abs(Math.floor(seed || 0));
function copyShapes(seed) {
  seed = norm(seed); const R = ref(seed), { v, p } = R, flip = v % 2 ? -1 : 1, s = R.copy().s(p, v); let pots, colors; const near = c => pots.reduce((a, b) => gap(c, b) < gap(c, a) ? b : a);
  // colours that would be hard to tell apart in the pots share one pot
  for (const apart of [100, 75, 50, 30]) { pots = []; colors = s.map(q => { if (pots.length && (gap(q[1], near(q[1])) < apart || pots.length === 4)) return near(q[1]); pots.push(q[1]); return q[1]; }); if (pots.length > 2) break; }
  const spare = p.concat(['#2fa7a0', '#e2604f', '#f2b04a', '#6b3f7f', '#fbeee3', '#2b3f6f']); while (pots.length < 4) pots.push(spare.reduce((a, b) => Math.min(...pots.map(c => gap(b, c))) > Math.min(...pots.map(c => gap(a, c))) + (p.includes(b) ? 0 : 120) ? b : a));
  const r = rng(seed + 501); for (let i = 3; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pots[i], pots[j]] = [pots[j], pots[i]]; }
  const bg = R.work === WORKS[1] ? light(p[0], .1) : mix(p[0], p[1], .4);
  return { shapes: s.map(q => q[0].map(([x, y]) => [+Math.max(0, Math.min(1, x * flip / 100 + .5)).toFixed(4), +Math.max(0, Math.min(1, y / 100 + .5)).toFixed(4)])), colors, pots, answers: colors.map(c => pots.indexOf(c)), bg, title: R.work[0] };
}

/* ---------- the player's own drawing ----------
   One string, A-Z a-z 0-9 _ - only. Each stroke: colour + 8 * brush (one letter), the number of points (two letters), the first point (three), then a step
   for each further point: two letters (-31 to 31 each), or A and a whole point (three) for a longer way. Points lie on a grid of 512 by 512 over the paper.
   The paper has the shape of the painting on the wall; brushes are measured against its short side (100). The mini-game and the wall both draw with strokes(). */
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-', FULL = 3000, PAPER = '#fbf4e6', BRUSH = [2.2, 6.5, 15];
const SHAPE = [.678, 1.768, 1.493, 1.612, 1.539, .697]; // inside the frames of the masters, as they hang (PIC in world.js; the second has a wall of three metres only)
const aspect = seed => { seed = norm(seed); return seed > 99 ? SHAPE[(seed - 100) % MASTERS.length] || 1.5 : 1.7065; };
const okDraw = t => typeof t === 'string' && t.length > 0 && t.length <= FULL && /^[A-Za-z0-9_-]+$/.test(t);
const pair = v => ABC[v >> 6 & 63] + ABC[v & 63], spot = p => { const v = p[0] * 512 + p[1]; return ABC[v >> 12 & 63] + pair(v & 4095); };
function encode(list) { // list: [{ c: 0..3 pots or 4 ink, b: brush, pts: [[x, y] whole numbers 0..511] }]
  return list.map(({ c, b, pts }) => { let o = ABC[c + b * 8] + pair(pts.length) + spot(pts[0]); for (let i = 1; i < pts.length; i++) { const x = pts[i][0] - pts[i - 1][0], y = pts[i][1] - pts[i - 1][1]; o += Math.abs(x) < 32 && Math.abs(y) < 32 ? ABC[x + 32] + ABC[y + 32] : 'A' + spot(pts[i]); } return o; }).join('');
}
function decode(t) { // never throws: whatever makes no sense is left out
  const out = []; if (!okDraw(t)) return out; let i = 0; const next = () => i < t.length ? ABC.indexOf(t[i++]) : (i++, 0), whole = () => { const v = next() * 4096 + next() * 64 + next(); return [v >> 9 & 511, v & 511]; }, lim = v => Math.max(0, Math.min(511, v));
  while (i + 6 <= t.length) {
    const k = next(), n = next() * 64 + next(), pts = [whole()];
    while (pts.length < n && i + 2 <= t.length) { const a = next(); if (!a) { if (i + 3 > t.length) { i = t.length; break; } pts.push(whole()); } else { const p = pts[pts.length - 1]; pts.push([lim(p[0] + a - 32), lim(p[1] + (next() || 1) - 32)]); } }
    if ((k & 7) < 5 && k >> 3 < BRUSH.length) out.push({ c: k & 7, b: k >> 3, pts });
  }
  return out;
}
// strokes on a paper X by Y units around no centre: a soft curve through every point, but a real corner stays a corner
function strokes(c, list, cols, X, Y) {
  c.lineCap = c.lineJoin = 'round';
  for (const { c: k, b, pts } of list) {
    const P = pts.map(p => [p[0] / 511 * X, p[1] / 511 * Y]), n = P.length; c.strokeStyle = c.fillStyle = cols[k]; c.beginPath();
    if (n < 2) { c.arc(P[0][0], P[0][1], BRUSH[b] / 2, 0, TAU); c.fill(); continue; }
    const T = P.map((p, i) => { if (!i || i === n - 1) return [0, 0]; const a = P[i - 1], d = P[i + 1], x1 = p[0] - a[0], y1 = p[1] - a[1], x2 = d[0] - p[0], y2 = d[1] - p[1], l1 = Math.hypot(x1, y1) || 1, l2 = Math.hypot(x2, y2) || 1, x = x1 / l1 + x2 / l2, y = y1 / l1 + y2 / l2, l = Math.hypot(x, y) || 1, s = Math.max(0, Math.min(1, ((x1 * x2 + y1 * y2) / l1 / l2 + .1) / .6)) * .36; return [x / l * s, y / l * s]; });
    c.lineWidth = BRUSH[b]; c.moveTo(P[0][0], P[0][1]);
    for (let i = 1; i < n; i++) { const a = P[i - 1], d = P[i], l = Math.hypot(d[0] - a[0], d[1] - a[1]); c.bezierCurveTo(a[0] + T[i - 1][0] * l, a[1] + T[i - 1][1] * l, d[0] - T[i][0] * l, d[1] - T[i][1] * l, d[0], d[1]); }
    c.stroke();
  }
}
const paper = seed => { const a = aspect(seed); return a > 1 ? [100 * a, 100] : [100, 100 / a]; }, inks = seed => copyShapes(seed).pots.concat(INK);
function paintDrawing(c, t, seed, x, y, w, h) {
  const [X, Y] = paper(seed); c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = PAPER; c.fillRect(x, y, w, h);
  c.translate(x, y); c.scale(w / X, h / Y); strokes(c, decode(t), inks(seed), X, Y); c.restore();
}
// the five shapes as they lie on that paper, 0..1 each way
function onPaper(seed) { const [X, Y] = paper(seed); return copyShapes(seed).shapes.map(s => s.map(([x, y]) => [x <= 0 ? 0 : x >= 1 ? 1 : ((x - .5) * 100 + X / 2) / X, y <= 0 ? 0 : y >= 1 ? 1 : ((y - .5) * 100 + Y / 2) / Y])); }
const plans = new Map();
function plan(seed) { // which shape lies on top where, on a coarse grid
  if (plans.has(seed)) return plans.get(seed); const [X, Y] = paper(seed), N = Math.round(X * .36), M = Math.round(Y * .36), S = onPaper(seed), at = new Int8Array(N * M).fill(-1);
  const inside = (s, x, y) => { let o = false; for (let i = 0, j = s.length - 1; i < s.length; j = i++) { const [a, b] = s[i], [p, q] = s[j]; if (b > y !== q > y && x < (p - a) * (y - b) / (q - b) + a) o = !o; } return o; };
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) S.forEach((s, k) => { if (inside(s, (i + .5) / N, (j + .5) / M)) at[j * N + i] = k; });
  const o = { X, Y, N, M, at, C: copyShapes(seed) }; if (plans.size > 40) plans.clear(); plans.set(seed, o); return o;
}
function judge(seed, t) { // { score, picks: the colour that rules each shape, or null }
  seed = norm(seed); const { X, Y, N, M, at, C } = plan(seed), got = new Int8Array(N * M).fill(-1), list = decode(t), want = C.colors.map(c => C.pots.indexOf(c));
  for (const { c, b, pts } of list) { const R = BRUSH[b] / 2 + .4; pts.forEach((p, n) => { // like the real brush, only coarser
    const q = pts[n ? n - 1 : 0], ax = q[0] / 511 * X, ay = q[1] / 511 * Y, dx = p[0] / 511 * X - ax, dy = p[1] / 511 * Y - ay, L = dx * dx + dy * dy || 1, u = X / N, v = Y / M;
    for (let j = Math.max(0, Math.floor((Math.min(ay, ay + dy) - R) / v)); j <= Math.min(M - 1, (Math.max(ay, ay + dy) + R) / v); j++) for (let i = Math.max(0, Math.floor((Math.min(ax, ax + dx) - R) / u)); i <= Math.min(N - 1, (Math.max(ax, ax + dx) + R) / u); i++) {
      const x = (i + .5) * u - ax, y = (j + .5) * v - ay, k = Math.max(0, Math.min(1, (x * dx + y * dy) / L)); if (Math.hypot(x - k * dx, y - k * dy) <= R) got[j * N + i] = c; } }); }
  let used = 0, ink = 0, rim = 0, traced = 0; for (const c of got) { if (c >= 0) used++; if (c === 4) ink++; }
  const all = [0, 0, 0, 0, 0, 0], hit = [0, 0, 0, 0, 0, 0], tally = C.colors.map(() => [0, 0, 0, 0, 0]), bg = C.pots.reduce((a, c, i) => gap(c, C.bg) < gap(C.pots[a], C.bg) ? i : a, 0), few = ink < N * M * .15;
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
    const n = j * N + i, k = at[n], c = got[n]; let edge = false, near = false; // on the border between two shapes either colour is fine
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const x = i + b, y = j + a; if (x < 0 || y < 0 || x >= N || y >= M) continue; const m = at[y * N + x]; if (m !== k) { edge = true; if (c === (m < 0 ? -1 : want[m])) near = true; } }
    if (edge) { rim++; if (c === 4) traced++; }
    if (k >= 0 && c >= 0) tally[k][c]++;
    const good = k < 0 ? c < 0 || c === bg : c === want[k]; if (!good && (near && c >= 0 || c === 4 && (edge || few))) continue; // ink lines and eyes are welcome
    const z = k < 0 ? 5 : k; all[z]++; if (good) hit[z]++;
  }
  let sum = 0, of = 0; for (let k = 0; k < 5; k++) if (all[k] > 3) { const w = Math.sqrt(all[k]); of += w; sum += w * hit[k] / all[k]; }
  let v = of ? sum / of : 0; if (all[5] > 3) { const w = Math.sqrt(all[5]) * .5; v = (sum + w * hit[5] / all[5] * Math.min(1, v * 1.5)) / (of + w); }
  v = Math.min(1, v / .86); if (ink) v = Math.max(v, .55 * Math.min(1, traced / (rim * .5 || 1)) * traced / ink); // outlines alone are half the job
  const picks = tally.map(a => { const m = Math.max(...a.slice(0, 4)); return m > 0 && m >= a[4] ? C.pots[a.indexOf(m)] : a[4] ? C.pots[(want[0] + 1) % 4] : null; });
  return { score: !used ? 0 : Math.max(used > N * M * .012 ? .15 : .05, v), picks };
}
const drawing = { MAX: FULL, PAPER, BRUSH, ok: okDraw, paint: paintDrawing, score: (seed, t) => judge(seed, t).score, judge, encode, decode, strokes, paper, inks, shapes: onPaper };

/* The forgery. draw: the player's own drawing, hung exactly as it is. Without it q is neatness 0..1 and picks are five pot numbers (or colours), null = never painted.
   With picks the shapes stay clean and only the colours tell, so that copycat's card and the wall show one and the same picture. No picks at all = a bot, invented from the score. */
const fakes = new Map(), keepFake = (key, cv) => { if (fakes.size > 60) fakes.delete(fakes.keys().next().value); fakes.set(key, cv); return cv; };
function fake(seed, score, picks, w, h, draw) {
  seed = norm(seed); w = Math.max(8, Math.round(w || 320)); h = Math.max(8, Math.round(h || w));
  if (okDraw(draw)) { const key = [seed, draw, w, h].join('|'); if (fakes.has(key)) return fakes.get(key); const cv = canvas(w, h); paintDrawing(cv.getContext('2d'), draw, seed, 0, 0, w, h); return keepFake(key, cv); }
  const mine = Array.isArray(picks) && picks.length > 0; if (!mine) picks = null;
  const q = mine ? 1 : Math.round(Math.max(0, Math.min(1, +score || 0)) * 20) / 20, C = copyShapes(seed);
  const r = rng(seed * 31 + Math.round(q * 20) * 7 + 3);
  const cols = C.colors.map((c, i) => { let k = Array.isArray(picks) ? picks[i] : (r() < .3 + q * .75 ? c : C.pots[Math.floor(r() * 4)]); if (typeof k === 'number') k = C.pots[k]; return /^#[0-9a-f]{6}$/i.test(k) ? k : null; });
  const key = [seed, q, cols.join(), w, h].join('|'); if (fakes.has(key)) return fakes.get(key);
  const { v, p, copy } = ref(seed), P = Painter(w, h, seed), c = P.c, X = P.X, Y = P.Y, j = Math.pow(1 - q, 1.25), drips = [];
  const N = () => { const a = r() * TAU, b = r() * TAU, d = r() * TAU; return t => (Math.sin(t * 2 + a) * .5 + Math.sin(t * 5 + b) * .32 + Math.sin(t * 11 + d) * .22); };
  const ext = ([x, y]) => [x === -50 ? -X - 2 : x === 50 ? X + 2 : x, y === -50 ? -Y - 2 : y === 50 ? Y + 2 : y];
  // redraw an outline with an unsteady paw: drift, stretch, tilt, then a wobble along the line
  const wob = (pts, amp, close, drift = 1) => {
    if (j < .01) return pts; const dense = [], m = pts.length; for (let i = 0; i < (close ? m : m - 1); i++) { const a = pts[i], b = pts[(i + 1) % m], k = Math.min(24, Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5))); for (let t = 0; t < k; t++) dense.push([a[0] + (b[0] - a[0]) * t / k, a[1] + (b[1] - a[1]) * t / k]); } if (!close) dense.push(pts[m - 1]);
    let cx = 0, cy = 0; for (const d of dense) { cx += d[0]; cy += d[1]; } cx /= dense.length; cy /= dense.length; const nx = N(), ny = N(), dx = (r() - .5) * 7 * j * drift, dy = (r() - .5) * 6 * j * drift, ro = (r() - .5) * .3 * j * drift, sx = 1 + (r() - .5) * .4 * j * drift, sy = 1 + (r() - .5) * .4 * j * drift, L = dense.length, A = amp * j;
    return dense.map(([x, y], i) => { const t = i / L * TAU, a = (x - cx) * sx, b = (y - cy) * sy; return [cx + dx + a * Math.cos(ro) - b * Math.sin(ro) + nx(t) * A, cy + dy + a * Math.sin(ro) + b * Math.cos(ro) + ny(t) * A]; });
  };
  const path = (pts, close = true) => { const o = new Path2D(); pts.forEach((a, i) => i ? o.lineTo(a[0], a[1]) : o.moveTo(a[0], a[1])); if (close) o.closePath(); return o; };
  const box = pts => { let a = 1e9, b = 1e9, d = -1e9, e = -1e9; for (const [x, y] of pts) { a = Math.min(a, x); b = Math.min(b, y); d = Math.max(d, x); e = Math.max(e, y); } return [a, b, d, e]; };
  // impatient zigzag scribble across a shape
  const scrib = (pts, col, gapW, wd) => { const [a, b, d, e] = box(pts), an = -.5 + r() * .5, R = Math.hypot(d - a, e - b) / 2 + 2; c.save(); c.clip(path(pts)); c.translate((a + d) / 2, (b + e) / 2); c.rotate(an); c.strokeStyle = col; c.lineWidth = wd; c.beginPath(); let s = 1; for (let y = -R; y < R; y += gapW * (.7 + r() * .6)) { c.lineTo(s * R * (.96 + r() * .1), y); s = -s; c.lineTo(s * R * (.96 + r() * .1), y + gapW * .4); s = -s; s = -s; } c.stroke(); c.restore(); };
  const lay = (pts, col, sh, big) => {
    const a = wob(pts, big ? 4.4 : 2.6, true), o = path(a);
    if (q >= .8) P.fill(o, col, { sh });
    else if (q >= .42) { P.fill(o, col, { sh: big && q > .6 ? sh : 0 }); if (big) scrib(a, dark(col, .16), 6, 1.1 + j); }
    else { c.globalAlpha = big ? .38 + q * .8 : .85; c.fillStyle = col; c.fill(o); c.globalAlpha = 1; if (big) { const k = wob(a, 2.5, true, .3); scrib(k, col, 5.4 - q * 4, 3.6); scrib(k, dark(col, .14), 9, 1.2); } }
    if (big && q < .8) { c.globalAlpha = Math.min(.95, j * 1.9); c.strokeStyle = INK; c.lineWidth = .7 + j * 1.5; c.stroke(path(wob(a, 1.8, true, .25))); if (q < .35) { c.globalAlpha = .5; c.lineWidth = .8; c.stroke(path(wob(a, 3, true, .5))); } c.globalAlpha = 1; }
    return a;
  };
  if (v % 2) c.scale(-1, 1);
  c.fillStyle = '#f7ecd9'; c.fillRect(-X - 2, -Y - 2, X * 2 + 4, Y * 2 + 4);
  if (q >= .6) P.bg(p[0], p[1]);
  else { const m = mix(p[0], p[1], .4), i = 1 + j * 5, R = [[-X + i, -Y + i], [X - i, -Y + i * .6], [X - i * .7, Y - i], [-X + i, Y - i * .6]], a = wob(R, 5, true, .3); c.globalAlpha = .45 + q * .7; c.fillStyle = m; c.fill(path(a)); c.globalAlpha = 1; scrib(a, m, 8.5 - q * 7, 6.4); scrib(a, mix(p[0], p[1], .75), 15, 2.4); }
  const wig = (x, y, k = 3.4) => [x + (r() - .5) * k * 2 * j, y + (r() - .5) * k * 2 * j];
  const K = {
    X, Y, r: P.r, keep: () => r() < .45 + q,
    poly(a, col, must) { if (must || K.keep()) lay(a.map(ext), col, 2, false); }, disc(x, y, R, col) { if (K.keep()) lay(E(x, y, R * (1 + (r() - .3) * j * .9)), col, R > 6 ? 2 : 0, false); }, box(x, y, a, b, col) { K.poly(BX(x, y, a, b), col); },
    line(a, wd, col) { if (K.keep()) { c.strokeStyle = col; c.lineWidth = wd * (1 + j * (r() - .2) * .8); c.stroke(path(wob(a, 3.4, false), false)); } },
    // eyes are where a hurried forger goes wrong first: one grows, and they stop agreeing about where to look
    eye(x, y, R, plain) { [x, y] = wig(x, y); const k = 1 + r() * j * (plain ? 2.4 : 1.5); if (plain && j < .2) { P.circ(x, y, R, INK); return; } P.path(o => { wob(E(x, y, R * k * 1.05), 1.4, true, .3).forEach((a, i) => i ? o.lineTo(a[0], a[1]) : o.moveTo(a[0], a[1])); }, W1); if (j > .12) { c.strokeStyle = INK; c.lineWidth = .5 + j; c.beginPath(); c.arc(x, y, R * k * 1.05, 0, TAU); c.stroke(); } const a = r() * TAU, d = R * k * .5 * Math.min(1, j * 1.4); P.circ(x + R * .2 * (1 - j) + Math.cos(a) * d, y + Math.sin(a) * d, R * k * (.5 - j * .16), INK); },
    doze(x, y, s, col = INK, wd = 1.4) { [x, y] = wig(x, y, 2); if (j > .62) { K.lid(x - s * 2, y, s * 1.2, col, wd); K.eye(x + s * 2.2, y, s * .8); } else { K.lid(x - s * 2, y, s, col, wd); K.lid(x + s * 2, y + (r() - .5) * 5 * j, s * (1 + r() * j * .7), col, wd); } },
    lid(x, y, s, col, wd) { c.strokeStyle = col; c.lineWidth = wd; c.stroke(path(wob(E(x, y, s, s, 0, 24).slice(1, 12), 1.5, false, .5), false)); },
    smile(x, y, s, col = INK) { [x, y] = wig(x, y, 2); if (j > .55) { const a = []; for (let i = 0; i <= 8; i++) a.push([x - s * 1.7 + i * s * .42, y + 1 + (i % 2 ? 1.6 : -1)]); c.strokeStyle = col; c.lineWidth = 1.5; c.stroke(path(a, false)); } else K.lid(x, y, s * (1 + j * .5), col, 1.4); }
  };
  const D = copy().d, S = copy().s(p, v); D(K, p, -1, v);
  S.forEach(([pts], i) => {
    const col = cols[i], a = pts.map(ext);
    if (col) { const o = lay(a, col, 4, true), wrong = col !== C.colors[i], m = mine ? 0 : wrong ? 3 : q < .3 ? 2 : q < .55 ? 1 : 0, low = o.filter(t => Math.abs(t[0]) < X - 3 && t[1] < Y - 8), b = box(o); const ed = low.filter(t => t[1] > (b[1] + b[3]) / 2); for (let k = 0; k < m && low.length; k++) { const t = (ed.length ? ed : low)[Math.floor(r() * (ed.length || low.length))]; drips.push([t[0], t[1] - 1, (wrong ? 11 : 6) + r() * (6 + j * 16), 1.1 + r() * 1.1 + j * .6, col]); } }
    else { c.setLineDash([2.5, 3]); c.strokeStyle = INK; c.lineWidth = 1; c.stroke(path(wob(a, 3, true))); c.setLineDash([]); }
    D(K, p, i, v);
  });
  for (const [x, y, l, wd, col] of drips) { c.strokeStyle = c.fillStyle = col; c.lineWidth = wd; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - .5), y + l); c.stroke(); c.beginPath(); c.ellipse(x, y + l, wd * .95, wd * 1.35, 0, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,250,235,.55)'; c.beginPath(); c.arc(x - wd * .3, y + l - .3, wd * .28, 0, TAU); c.fill(); }
  if (q < .5) { const paw = (x, y, s, a, col) => P.at(x, y, s, a, () => { c.globalAlpha = .82; c.fillStyle = col; c.beginPath(); c.ellipse(0, 2, 5, 4, 0, 0, TAU); c.fill(); for (let i = -1; i <= 1; i++) { c.beginPath(); c.ellipse(i * 4.3, -4 + Math.abs(i) * 1.4, 1.8, 2.5, i * .4, 0, TAU); c.fill(); } c.globalAlpha = 1; }); const col = () => cols[Math.floor(r() * 5)] || C.pots[0]; const e = r() < .5 ? -1 : 1; paw(e * (X - 12), Y - 13, 1, e * .4, col()); if (q < .25) { paw(e * (X - 27), Y - 9, .85, e * -.2, col()); for (let i = 0; i < 16; i++) { c.fillStyle = col(); const a = r() * TAU, d = 4 + r() * 13; c.beginPath(); c.arc(-e * (X - 20) + Math.cos(a) * d, -Y + 20 + Math.sin(a) * d, .5 + r() * 1.6, 0, TAU); c.fill(); } } }
  finish(P, w, h); return keepFake(key, P.cv);
}

/* ---------- materials ---------- */
const tex = (c, rep) => { const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; if (rep) t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t; };
const once = f => { let v; return () => v || (v = f()); };
const env = once(() => { // a tiny pretend room for the shiny things to reflect
  const c = canvas(256, 128), g = c.getContext('2d'), l = g.createLinearGradient(0, 0, 0, 128);
  l.addColorStop(0, '#fff2dc'); l.addColorStop(.3, '#f3cdb2'); l.addColorStop(.5, '#b56a5c'); l.addColorStop(.58, '#7a4a3c'); l.addColorStop(1, '#c08a58'); g.fillStyle = l; g.fillRect(0, 0, 256, 128);
  g.filter = 'blur(2px)'; g.fillStyle = '#ffffff'; for (const x of [22, 92, 156, 216]) g.fillRect(x, 16, 20, 32); g.fillStyle = '#3f8f8c'; g.fillRect(122, 34, 18, 34);
  const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.mapping = T.EquirectangularReflectionMapping; return t;
});
const marbleC = once(() => {
  const S = 256, c = canvas(S, S), g = c.getContext('2d'), r = rng(9); g.fillStyle = '#f6ebe0'; g.fillRect(0, 0, S, S); g.filter = 'blur(1.2px)';
  for (let i = 0; i < 9; i++) { let x = r() * S, y = r() * S, a = .7 + r() * .5; const q = [[x, y]]; for (let k = 0; k < 14; k++) { a += (r() - .5) * .8; x += Math.cos(a) * 14; y += Math.sin(a) * 14; q.push([x, y]); } g.strokeStyle = `rgba(150,105,115,${.12 + r() * .24})`; g.lineWidth = 1 + r() * 3; for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.beginPath(); q.forEach(p => g.lineTo(p[0] + ox, p[1] + oy)); g.stroke(); } }
  return c;
});
const std = (hex, rough, metal, envI, more) => new T.MeshStandardMaterial(Object.assign({ color: MH.col(hex), roughness: rough, metalness: metal, envMap: env(), envMapIntensity: envI }, more));
const M = {
  marble: once(() => std('#ffffff', .42, 0, .35, { map: tex(marbleC(), true) })),
  brass: once(() => std('#e3ad45', .3, .72, 1.15, { emissive: MH.col('#5a3208'), emissiveIntensity: .5 })),
  teal: once(() => std('#1f9d96', .2, .05, .6)),
  coral: once(() => std('#ea6650', .32, 0, .4)),
  cream: once(() => std('#fbeee3', .5, 0, .3)),
  ink: once(() => std('#3a1430', .45, 0, .4)),
  gem: once(() => std('#2fd0c4', .08, .25, 1.3, { flatShading: true, emissive: MH.col('#0c6f6c'), emissiveIntensity: .6 })),
  fire: once(() => std('#ff8a2a', .06, .2, 1.4, { flatShading: true, emissive: MH.col('#b03c00'), emissiveIntensity: .75 })),
  potato: once(() => std('#c08a52', .85, 0, .1)), twig: once(() => std('#7a4a2c', .8, 0, .1)), sprout: once(() => std('#8fc25a', .6, 0, .2)),
  paper: once(() => std('#fdf3e6', .7, 0, .25, { flatShading: true, side: T.DoubleSide }))
};

/* ---------- builder: many primitives in, one mesh per material out ---------- */
function Build() {
  const parts = {}, m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler();
  const B = {
    add(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) { const g = geo.clone(); m.compose(new T.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), new T.Vector3(sx, sy, sz)); g.applyMatrix4(m); (parts[mat] = parts[mat] || []).push(g); return B; },
    turn(a) { m.makeRotationY(a); for (const k in parts) for (const g of parts[k]) g.applyMatrix4(m); return B; },
    done() {
      return Object.keys(parts).map(k => {
        let n = 0, ni = 0; for (const g of parts[k]) { n += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
        const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = n > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let o = 0, oi = 0;
        for (const g of parts[k]) {
          const c = g.attributes.position.count; pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
          if (g.index) for (let i = 0; i < g.index.count; i++) idx[oi++] = g.index.array[i] + o; else for (let i = 0; i < c; i++) idx[oi++] = i + o;
          o += c; g.dispose();
        }
        for (let i = 0; i < n; i++) { uv[i * 2] = pos[i * 3] * 1.3 + pos[i * 3 + 2] * .9; uv[i * 2 + 1] = pos[i * 3 + 1] * 1.2 + pos[i * 3 + 2] * .35; }
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex(new T.BufferAttribute(idx, 1)); return [g, k];
      });
    }
  };
  return B;
}
const group = (protos, name) => { const g = new T.Group(); g.name = name; for (const [geo, k] of protos) { const o = new T.Mesh(geo, typeof k === 'string' ? M[k]() : k); o.castShadow = true; o.receiveShadow = k !== 'paper'; g.add(o); } return g; };
const V2 = a => a.map(p => new T.Vector2(p[0], p[1])), V3 = a => a.map(p => new T.Vector3(p[0], p[1], p[2]));
const lathe = (a, n = 32) => new T.LatheGeometry(V2(a), n);
const smooth = (a, n) => new T.SplineCurve(V2(a)).getSpacedPoints(n).map(p => [Math.max(0, p.x), p.y]);
const tube = (a, R, n = 48, closed) => new T.TubeGeometry(new T.CatmullRomCurve3(V3(a), !!closed), n, R, 12, !!closed);
const ball = once(() => new T.SphereGeometry(1, 28, 18)), sball = once(() => new T.SphereGeometry(1, 14, 10));
const disc = (B, mat, r, h, y) => B.add(lathe([[0, 0], [r, 0], [r, h - .015], [r - .015, h], [0, h]], 36), mat, 0, y || 0, 0);
// flat ribbon swept around a closed curve; phi rolls it about its own tangent
function ribbon(f, phi, a, b, N = 160, K = 14) {
  const pos = [], idx = [], p = new T.Vector3(), q = new T.Vector3(), t = new T.Vector3(), w = new T.Vector3(), n = new T.Vector3(), s = Math.sign;
  for (let i = 0; i < N; i++) {
    const u = i / N; f(u, p); f(u + .001, q); t.subVectors(q, p).normalize(); w.set(0, 0, 1).addScaledVector(t, -t.z).normalize(); n.crossVectors(t, w); const F = phi(u), c = Math.cos(F), d = Math.sin(F);
    for (let k = 0; k < K; k++) { const th = k / K * TAU, C = Math.cos(th), S = Math.sin(th), A = a * s(C) * Math.pow(Math.abs(C), .6), D = b * s(S) * Math.pow(Math.abs(S), .6); pos.push(p.x + w.x * (A * c - D * d) + n.x * (A * d + D * c), p.y + w.y * (A * c - D * d) + n.y * (A * d + D * c), p.z + w.z * (A * c - D * d) + n.z * (A * d + D * c)); }
  }
  for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) { const i2 = (i + 1) % N, k2 = (k + 1) % K, A = i * K + k, B = i2 * K + k, C = i2 * K + k2, D = i * K + k2; idx.push(A, B, C, A, C, D); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function flat(tris) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(tris.flat(2), 3)); g.computeVertexNormals(); return g; }

/* ---------- eight sculptures, about 1 unit tall, facing +x ---------- */
const SCULPT = [
  B => { // looping ribbon
    disc(B, 'marble', .25, .08); B.add(ball(), 'brass', 0, .12, 0, 0, 0, 0, .07);
    B.add(ribbon((u, v) => { const a = u * TAU; v.set(Math.sin(2 * a) * .27, .575 - Math.cos(a) * .4, Math.sin(a) * .17); }, u => .7 * Math.sin(u * TAU * 2), .135, .034), 'coral', 0, 0, 0, 0, Math.PI / 2, 0);
  },
  B => { // stacked pebbles
    disc(B, 'brass', .27, .05); const P = [['marble', .27, .13, 0, .1], ['teal', .2, .115, .03, -.13], ['coral', .225, .09, -.025, .1], ['marble', .14, .095, .03, -.16], ['brass', .085, .075, 0, 0]]; let y = .045;
    for (const [m, r, h, x, t] of P) { B.add(ball(), m, x, y + h, x * .6, t * .6, 0, t, r, h, r * .9); y += h * 1.86; }
  },
  B => { // moon on a stalk
    disc(B, 'teal', .24, .07); B.add(tube([[0, .06, 0], [0, .2, .05], [0, .34, -.03], [0, .47, 0]], .03, 28), 'brass'); B.add(ball(), 'brass', 0, .1, 0, 0, 0, 0, .075, .05, .075);
    const s = new T.Shape(); s.absarc(0, 0, .27, .62, TAU - .62, false); s.absarc(.135, 0, .176, TAU - 1.1, 1.1, true); const g = new T.ExtrudeGeometry(s, { depth: .07, bevelEnabled: true, bevelThickness: .035, bevelSize: .025, bevelSegments: 4, curveSegments: 40 }); g.translate(0, 0, -.035);
    B.add(g, 'marble', 0, .71, 0, 0, Math.PI / 2, .5); B.add(sball(), 'coral', 0, .73, -.1, 0, 0, 0, .062); B.add(tube([[0, .3, -.03], [0, .37, .06], [0, .36, .14]], .012, 10), 'brass'); B.add(sball(), 'teal', 0, .36, .16, 0, 0, 0, .035, .06, .045);
  },
  B => { // giant key
    disc(B, 'coral', .24, .08); const c = new T.CylinderGeometry(.042, .05, .56, 20), t = new T.TorusGeometry(.09, .035, 12, 28);
    B.add(c, 'brass', 0, .34, 0); for (const [a, k] of [[Math.PI / 2, 1], [Math.PI * 7 / 6, 1], [-Math.PI / 6, 1]]) B.add(t, 'brass', 0, .775 + Math.sin(a) * .1, Math.cos(a) * .115, 0, Math.PI / 2, 0, k);
    B.add(ball(), 'teal', 0, .775, 0, 0, 0, 0, .05); for (const y of [.58, .6, .17]) B.add(new T.TorusGeometry(.052, .02, 8, 20), 'brass', 0, y, 0, Math.PI / 2);
    B.add(new T.BoxGeometry(.05, .06, .17), 'brass', 0, .39, .1); B.add(new T.BoxGeometry(.05, .06, .12), 'brass', 0, .3, .08); B.add(new T.BoxGeometry(.05, .05, .19), 'brass', 0, .22, .11); B.add(new T.BoxGeometry(.05, .2, .035), 'brass', 0, .3, .17, 0, 0, 0, 1, .6, 1);
  },
  B => { // sleeping whale on a pillow
    const pl = ball().clone(), a = pl.attributes.position; for (let i = 0; i < a.count; i++) { const f = v => Math.sign(v) * Math.pow(Math.abs(v), .55); a.setXYZ(i, f(a.getX(i)) * .36, a.getY(i) * .1 * (1 - .25 * Math.abs(f(a.getX(i)) * f(a.getZ(i)))), f(a.getZ(i)) * .28); } pl.computeVertexNormals(); B.add(pl, 'coral', 0, .1, 0); for (const x of [-1, 1]) for (const z of [-1, 1]) B.add(sball(), 'brass', x * .33, .1, z * .255, 0, 0, 0, .035);
    const w = new T.SphereGeometry(1, 40, 26), p = w.attributes.position, lift = x => x < 0 ? .56 * x * x * Math.abs(x) : 0; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = x < 0 ? 1 - .5 * -x : 1; p.setXYZ(i, x * .39 + (x < -.7 ? (-x - .7) * .16 : 0), y * (y < 0 ? .19 : .25) * k + lift(x), z * .235 * k); } w.computeVertexNormals(); B.add(w, 'teal', .03, .35, 0);
    B.add(ball(), 'cream', .1, .29, 0, 0, 0, .06, .275, .13, .205); for (const s of [-1, 1]) { B.add(ball(), 'teal', -.33, .915, s * .1, s * -.35, s * .5, .35, .075, .026, .13); B.add(ball(), 'teal', .06, .27, s * .235, s * .5, s * .5, -.2, .1, .024, .06); B.add(new T.TorusGeometry(.046, .013, 8, 18, Math.PI), 'ink', .245, .41, s * .203, s * .25, s * .62, Math.PI); }
    B.add(new T.CylinderGeometry(.035, .06, .14, 14), 'teal', -.325, .86, 0); B.add(new T.TorusGeometry(.028, .012, 8, 16), 'brass', .06, .6, 0, Math.PI / 2); B.turn(-1.05);
  },
  B => { // knotted column
    disc(B, 'marble', .25, .07); B.add(lathe(smooth([[.19, .065], [.16, .12], [.1, .2], [.078, .36], [.074, .5], [.08, .64], [.11, .8], [.17, .88], [.19, .93]], 40).concat([[0, .93]])), 'marble'); disc(B, 'brass', .215, .06, .93); B.add(new T.TorusGeometry(.17, .022, 10, 32), 'brass', 0, .12, 0, Math.PI / 2);
    B.add(new T.TorusKnotGeometry(.215, .062, 150, 14, 2, 3), 'coral', 0, .5, 0, Math.PI / 2, 0, 0, 1, 1, 1.35);
  },
  B => { // paper boat on a brass wave
    disc(B, 'ink', .27, .06); const L = .43, W = .17, y0 = .33, k = [[-.2, y0, 0], [.2, y0, 0]], tip = [[-L, .66, 0], [L, .66, 0]], pk = [0, .98, 0];
    const tr = []; for (const s of [-1, 1]) { const m = [0, .52, s * W], a = [-.13, .545, s * W * .8], b = [.13, .545, s * W * .8], t = s > 0 ? (x, y, z) => tr.push([x, y, z]) : (x, y, z) => tr.push([x, z, y]); t(k[0], k[1], m); t(tip[0], k[0], a); t(k[0], m, a); t(tip[1], b, k[1]); t(k[1], b, m); }
    const sail = []; for (const s of [-1, 1]) { const f = [-.21, .47, 0], g = [.21, .47, 0], m = [0, .46, s * .1]; s > 0 ? sail.push([f, m, pk], [m, g, pk]) : sail.push([m, f, pk], [g, m, pk]); }
    B.add(flat(tr), 'paper'); B.add(flat(sail), 'paper');
    const w = new T.Shape(); w.moveTo(-.4, .3); w.bezierCurveTo(-.34, .2, -.2, .16, 0, .16); w.bezierCurveTo(.2, .16, .34, .2, .4, .3); for (let i = 1; i <= 48; i++) { const x = .4 - i / 60; w.lineTo(x, .335 + .035 * Math.sin(x * 23.6) + .12 * x * x); }
    const g = new T.ExtrudeGeometry(w, { depth: .2, bevelEnabled: true, bevelThickness: .03, bevelSize: .022, bevelSegments: 4, curveSegments: 10 }); g.translate(0, 0, -.1); B.add(g, 'teal'); B.add(new T.CylinderGeometry(.045, .085, .14, 20), 'brass', 0, .12, 0); B.turn(Math.PI / 2);
  },
  B => { // bell flower
    disc(B, 'brass', .24, .06); B.add(ball(), 'teal', 0, .06, 0, 0, 0, 0, .15, .07, .15); const st = [[-.1, .06, 0], [-.17, .34, 0], [-.15, .68, 0], [-.02, .93, 0], [.11, .9, 0], [.14, .79, 0]]; B.add(tube(st, .03, 48), 'teal');
    const bell = lathe(smooth([[.012, .3], [.075, .285], [.115, .2], [.13, .1], [.17, .02], [.225, -.015]], 22).concat(smooth([[.215, -.026], [.15, .01], [.115, .1], [.095, .19], [.03, .25]], 14)), 48), a = bell.attributes.position; for (let i = 0; i < a.count; i++) { const y = a.getY(i), t = Math.max(0, 1 - (y + .03) / .16), n = Math.cos(Math.atan2(a.getZ(i), a.getX(i)) * 6), f = 1 + n * .13 * t * t; a.setXYZ(i, a.getX(i) * f, y - n * .022 * t * t, a.getZ(i) * f); } bell.computeVertexNormals(); B.add(bell, 'coral', .15, .5, 0, 0, 0, .1);
    B.add(ball(), 'teal', .135, .79, 0, 0, 0, .1, .062, .035, .062); B.add(new T.CylinderGeometry(.01, .01, .24, 8), 'brass', .155, .58, 0, 0, 0, .1); B.add(sball(), 'brass', .165, .455, 0, 0, 0, 0, .045);
    for (const [y, r, s] of [[.24, .5, 1], [.36, -2.4, .8]]) { const l = ball().clone(); l.translate(1, 0, 0); const q = l.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i); q.setY(i, q.getY(i) + .9 * Math.sin(x * 1.5)); } l.computeVertexNormals(); B.add(l, 'teal', -.16, y, 0, 0, r, .15, .12 * s, .05 * s, .06 * s); }
  }
];

/* ---------- large stone figures for the big museums: [[geometry, colour name], ...], standing at y=0, facing +x ---------- */
const lowBall = once(() => new T.SphereGeometry(1, 14, 9)), rbox = once(() => new T.BoxGeometry(1, 1, 1)), can = once(() => new T.CylinderGeometry(1, 1, 1, 12)), taper = (a, b, h, n = 12) => new T.CylinderGeometry(a, b, h, n);
const limb = (B, m, a, b, r0, r1) => { const A = new T.Vector3(...a), Q = new T.Vector3(...b), d = Q.clone().sub(A), L = d.length(), e = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize())); A.add(Q).multiplyScalar(.5); B.add(taper(r1, r0, L, 9), m, A.x, A.y, A.z, e.x, e.y, e.z); B.add(lowBall(), m, ...b, 0, 0, 0, r1); return B; };
const bhead = (B, m, x, y, z, s, ears = 'up') => { B.add(lowBall(), m, x, y, z, 0, 0, 0, .16 * s, .17 * s, .15 * s); B.add(lowBall(), m, x + .1 * s, y - .05 * s, z, 0, 0, 0, .09 * s, .07 * s, .09 * s); for (const e of [-1, 1]) { B.add(lowBall(), m, x + .13 * s, y + .035 * s, z + e * .065 * s, 0, 0, 0, .025 * s, .03 * s, .025 * s); if (ears === 'up') B.add(lowBall(), m, x - .03 * s, y + .3 * s, z + e * .07 * s, e * .14, 0, .12, .035 * s, .19 * s, .055 * s); if (ears === 'back') B.add(lowBall(), m, x - .2 * s, y + .1 * s, z + e * .07 * s, e * .2, 0, 1.15, .035 * s, .19 * s, .055 * s); } return B; };
const robe = (h, r, folds, amp = .1) => { const g = new T.CylinderGeometry(.55 * r, r, h, 36, 6, false), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), z = a.getZ(i), y = a.getY(i) / h + .5, k = 1 + amp * (1 - y * .7) * Math.sin(Math.atan2(z, x) * folds + y * 1.6); a.setX(i, x * k); a.setZ(i, z * k); } g.computeVertexNormals(); return g; };
const wing = (B, m, x, y, z, s, side, up = 1) => { for (let i = 0; i < 7; i++) { const t = i / 6; B.add(lowBall(), m, x - (.18 + t * .5) * s, y + (.62 - t * .5) * s * up, z + side * (.16 + t * .05) * s, side * -.1, 0, .5 + t * .75, .075 * s, (.52 - t * .13) * s, .03 * s); } for (let i = 0; i < 4; i++) B.add(lowBall(), m, x - (.1 + i * .11) * s, y + (.32 - i * .06) * s * up, z + side * .16 * s, 0, 0, .55 + i * .16, .07 * s, .27 * s, .05 * s); return B; };
const horseBody = (B, m, rear) => { // about 1.5 long; rear: up on the back legs
  const c = rear ? .62 : 0, P = (x, y, z) => [x * Math.cos(c) - y * Math.sin(c), .62 + x * Math.sin(c) + y * Math.cos(c), z]; const [bx, by] = P(.12, .12, 0);
  B.add(lowBall(), m, bx, by, 0, 0, 0, c, .5, .25, .22); B.add(lowBall(), m, ...P(-.3, .1, 0), 0, 0, c, .28, .28, .23); B.add(lowBall(), m, ...P(.5, .16, 0), 0, 0, c, .24, .27, .2);
  limb(B, m, P(.55, .22, 0), P(.86, .68, 0), .17, .11); const h = P(.98, .66, 0); B.add(lowBall(), m, h[0], h[1], 0, 0, 0, c - .7, .23, .1, .09); for (const e of [-1, 1]) B.add(new T.ConeGeometry(.035, .13, 6), m, h[0] - .15, h[1] + .16, e * .05); for (let i = 0; i < 6; i++) B.add(lowBall(), m, ...P(.5 + i * .07, .34 + i * .09, 0), 0, 0, c + .4, .1, .09, .045);
  for (const e of [-1, 1]) { if (rear) { const k = P(-.36, -.08, e * .13); limb(B, m, k, [k[0] + .12, .36, e * .15], .12, .06); limb(B, m, [k[0] + .12, .36, e * .15], [k[0] - .04, .04, e * .15], .06, .045); const s = P(.5, -.02, e * .12); limb(B, m, s, [s[0] + .28, s[1] + (e > 0 ? .02 : -.1), e * .13], .09, .05); limb(B, m, [s[0] + .28, s[1] + (e > 0 ? .02 : -.1), e * .13], [s[0] + .26, s[1] - .26, e * .13], .05, .04); }
    else { limb(B, m, [.46, .56, e * .12], [.48 + (e > 0 ? .16 : 0), .3, e * .12], .09, .05); limb(B, m, [.48 + (e > 0 ? .16 : 0), .3, e * .12], [.46 + (e > 0 ? .04 : 0), .03 + (e > 0 ? .09 : 0), e * .12], .05, .04); limb(B, m, [-.38, .56, e * .13], [-.44 - (e < 0 ? .08 : 0), .3, e * .13], .12, .05); limb(B, m, [-.44 - (e < 0 ? .08 : 0), .3, e * .13], [-.36, .03, e * .13], .05, .04); } }
  const t = P(-.56, .2, 0); for (let i = 0; i < 4; i++) B.add(lowBall(), m, t[0] - .05 - i * .035, t[1] - .02 - i * .11, 0, 0, 0, .25, .06, .12, .06); return P; };
const STAT = {
  victory(B) { // a winged bunny on a ship's prow. The head has been missing for ages; the ears turned up later and lie at her feet
    const s = new T.Shape(); s.moveTo(-1.05, 0); s.lineTo(.75, 0); s.quadraticCurveTo(1.05, .35, 1.3, .95); s.lineTo(1.12, 1); s.lineTo(-1.05, .8); const g = new T.ExtrudeGeometry(s, { depth: .5, bevelEnabled: true, bevelThickness: .2, bevelSize: .1, bevelSegments: 2, curveSegments: 6 }); g.translate(0, .1, -.25); B.add(g, 'grey');
    for (const e of [-1, 1]) { B.add(rbox(), 'grey', .1, .55, e * .5, 0, 0, .1, 1.7, .1, .14); B.add(rbox(), 'grey', .35, .72, e * .48, 0, 0, .1, .9, .07, .1); } B.add(rbox(), 'grey', -.1, 1.0, 0, 0, 0, 0, .9, .16, .62);
    B.add(robe(1.05, .36, 9, .16), 'marble', -.06, 1.58, 0, 0, 0, -.1); for (let i = 0; i < 5; i++) limb(B, 'marble', [.05, 2.0, -.16 + i * .08], [-.42 - i * .04, 1.15, -.24 + i * .12], .06, .1);
    limb(B, 'marble', [.06, 1.95, .1], [.3, 1.1, .12], .16, .1); B.add(lowBall(), 'marble', .04, 2.14, 0, 0, 0, -.12, .2, .24, .22); B.add(lowBall(), 'marble', .08, 2.34, 0, 0, 0, -.1, .19, .2, .24); for (const e of [-1, 1]) B.add(lowBall(), 'marble', .22, 2.33, e * .09, 0, 0, 0, .085); B.add(taper(.06, .09, .1, 9), 'marble', .09, 2.53, 0); for (const e of [-1, 1]) B.add(lowBall(), 'marble', .06, 2.42, e * .22, 0, 0, 0, .09);
    for (const e of [-1, 1]) wing(B, 'marble', -.02, 2.3, e * .06, 1.5, e); for (const e of [-1, 1]) B.add(lowBall(), 'marble', .62, 1.12, e * .14, 0, e * .5, 1.45, .05, .24, .08); },
  goddess(B) { // no arms, both ears, very calm about it
    B.add(taper(.5, .56, .5, 24), 'grey', 0, .25, 0); B.add(taper(.52, .52, .06, 24), 'marble', 0, .53, 0); B.add(robe(1.0, .34, 7, .13), 'marble', 0, 1.05, 0, .04); limb(B, 'marble', [.05, 1.5, -.1], [.26, 1.12, -.13], .15, .13); limb(B, 'marble', [.26, 1.12, -.13], [.2, .62, -.14], .12, .1); B.add(new T.TorusGeometry(.2, .055, 8, 20), 'marble', 0, 1.54, 0, Math.PI / 2 + .12, .1, 0, 1, 1.1, 1);
    B.add(lowBall(), 'marble', 0, 1.66, .01, .06, 0, 0, .17, .24, .19); B.add(lowBall(), 'marble', 0, 1.9, -.01, -.06, 0, 0, .16, .18, .23); for (const e of [-1, 1]) { B.add(lowBall(), 'marble', .12, 1.89, e * .085, 0, 0, 0, .075); B.add(lowBall(), 'marble', 0, 1.98, e * .22, 0, 0, e * .3, .075, .1, .07); } B.add(taper(.055, .07, .16, 9), 'marble', 0, 2.1, 0); bhead(B, 'marble', .02, 2.27, 0, 1, 'back'); B.add(lowBall(), 'marble', -.12, 2.36, 0, 0, 0, 0, .09); },
  caryatid(B) { // four of these hold up the balcony and have opinions about it
    B.add(rbox(), 'grey', 0, .2, 0, 0, 0, 0, .7, .4, .7); B.add(robe(1.45, .27, 12, .12), 'marble', 0, 1.12, 0); B.add(robe(.4, .27, 9, .1), 'marble', .01, 1.62, 0); B.add(lowBall(), 'marble', 0, 1.86, 0, 0, 0, 0, .17, .22, .22); for (const e of [-1, 1]) { B.add(lowBall(), 'marble', .12, 1.86, e * .085, 0, 0, 0, .07); limb(B, 'marble', [0, 1.98, e * .2], [.02, 1.72, e * .27], .07, .06); } B.add(taper(.06, .08, .14, 9), 'marble', 0, 2.08, 0); bhead(B, 'marble', .01, 2.24, 0, 1, 'back'); B.add(taper(.24, .16, .16, 16), 'marble', 0, 2.44, 0); B.add(rbox(), 'grey', 0, 2.56, 0, 0, 0, 0, .56, .1, .56); },
  sphinx(B) { // pink granite, one ear chipped, will not answer questions
    B.add(rbox(), 'grey', 0, .22, 0, 0, 0, 0, 2.5, .44, .98); B.add(lowBall(), 'pink', -.2, .74, 0, 0, 0, 0, .86, .32, .32); B.add(lowBall(), 'pink', -.75, .76, 0, 0, 0, 0, .36, .36, .4); B.add(lowBall(), 'pink', .42, .86, 0, 0, 0, 0, .34, .42, .32); for (const e of [-1, 1]) { B.add(rbox(), 'pink', .72, .54, e * .24, 0, 0, 0, .9, .2, .2); B.add(lowBall(), 'pink', 1.14, .55, e * .24, 0, 0, 0, .13, .11, .12); B.add(rbox(), 'pink', -.8, .53, e * .36, 0, 0, 0, .6, .18, .2); }
    B.add(taper(.2, .3, .3, 12), 'pink', .5, 1.18, 0); bhead(B, 'pink', .56, 1.42, 0, 1.5, 'up'); const n = new T.CylinderGeometry(.2, .42, .56, 14, 1, false, Math.PI * .92, Math.PI * 1.16); B.add(n, 'pink', .46, 1.38, 0, 0, 0, 0); for (const e of [-1, 1]) B.add(rbox(), 'pink', .52, 1.18, e * .28, e * .12, 0, 0, .16, .5, .1); B.add(taper(.03, .05, .22, 8), 'pink', .74, 1.14, 0); },
  horse(B) { // rearing, with a groom who has had enough
    B.add(rbox(), 'grey', 0, .3, 0, 0, 0, 0, .95, .6, .9); const C = Build(); horseBody(C, 'marble', true); for (const [g, k] of C.done()) B.add(g, k, -.08, .6, 0, 0, 0, 0, 1.25); B.add(lowBall(), 'marble', -.1, .72, 0, 0, 0, 0, .34, .2, .3);
    limb(B, 'marble', [.3, .62, .3], [.24, .95, .28], .07, .07); limb(B, 'marble', [.12, .62, .32], [.2, .95, .28], .07, .07); B.add(lowBall(), 'marble', .22, 1.12, .28, 0, 0, 0, .12, .2, .12); limb(B, 'marble', [.24, 1.24, .26], [.46, 1.55, .12], .05, .04); limb(B, 'marble', [.18, 1.22, .34], [-.02, 1.4, .36], .05, .04); bhead(B, 'marble', .24, 1.42, .3, .72, 'back'); },
  king(B) { // on the paving by the pyramid, in lead
    B.add(rbox(), 'stone', 0, .1, 0, 0, 0, 0, 1.0, .2, .96); B.add(rbox(), 'stone', 0, .6, 0, 0, 0, 0, .86, .8, .8); B.add(rbox(), 'stone', 0, 1.03, 0, 0, 0, 0, .98, .1, .92); const C = Build(); horseBody(C, 'lead', true); C.add(robe(.5, .2, 5), 'lead', -.12, 1.12, 0, 0, 0, .1); C.add(lowBall(), 'lead', -.12, 1.36, 0, 0, 0, 0, .15, .19, .18); limb(C, 'lead', [-.06, 1.42, -.14], [.26, 1.6, -.22], .06, .045); limb(C, 'lead', [-.06, 1.42, .14], [.2, 1.24, .1], .06, .045); for (const e of [-1, 1]) limb(C, 'lead', [-.08, .98, e * .16], [.08, .66, e * .25], .09, .05); bhead(C, 'lead', -.09, 1.62, 0, 1, 'up'); C.add(taper(.13, .1, .1, 8), 'lead', -.12, 1.8, 0); for (const [g, k] of C.done()) B.add(g, k, .02, 1.06, 0, 0, 0, 0, 1.15); },
  guardian(B) { // winged, bearded and very proud of the hat
    B.add(rbox(), 'sand', -.02, .06, 0, 0, 0, 0, .98, .12, .8); for (const e of [-1, 1]) { limb(B, 'sand', [.26, 1.2, e * .2], [.3, .16, e * .2], .17, .12); limb(B, 'sand', [-.3, 1.2, e * .2], [-.32, .16, e * .2], .19, .12); wing(B, 'sand', .1, 1.62, e * .12, 1.25, e); } B.add(lowBall(), 'sand', -.05, 1.3, 0, 0, 0, 0, .5, .34, .3); B.add(lowBall(), 'sand', .24, 1.52, 0, 0, 0, 0, .28, .4, .28); bhead(B, 'sand', .32, 2.02, 0, 1.5, 'none'); for (let i = 0; i < 4; i++) B.add(rbox(), 'sand', .47 - i * .01, 1.84 - i * .1, 0, 0, 0, 0, .12, .085, .26 - i * .03); B.add(taper(.21, .24, .34, 14), 'sand', .28, 2.38, 0); B.add(taper(.25, .25, .05, 14), 'gold', .28, 2.27, 0); for (const e of [-1, 1]) B.add(lowBall(), 'sand', .2, 2.52, e * .2, e * .5, 0, 0, .04, .24, .07); },
  tree(B) { // clipped into a bunny, more or less
    B.add(rbox(), 'crate', 0, .26, 0, 0, 0, 0, .66, .52, .66); for (const a of [-1, 1]) for (const b of [-1, 1]) { B.add(rbox(), 'iron', a * .32, .3, b * .32, 0, 0, 0, .07, .6, .07); } B.add(taper(.045, .055, .5, 8), 'bark', 0, .74, 0); B.add(new T.IcosahedronGeometry(.5, 1), 'leaf', 0, 1.32, 0); B.add(new T.IcosahedronGeometry(.3, 1), 'leaf2', 0, 1.95, 0); for (const e of [-1, 1]) B.add(new T.IcosahedronGeometry(.16, 1), 'leaf', 0, 2.36, e * .14, e * .14, 0, 0, .8, 1.9, .8); }
};
const statC = {};
const statue = k => { if (!statC[k]) { const B = Build(); STAT[k](B); statC[k] = B.done(); } return statC[k]; };
// the Louvre's prize: a crown on a cushion with one unreasonable orange diamond
const regent = () => { if (!protos.regent) { const B = Build(); B.add(ball(), 'coral', 0, .07, 0, 0, 0, 0, .27, .075, .27); B.add(new T.TorusGeometry(.17, .025, 8, 28), 'brass', 0, .15, 0, Math.PI / 2); B.add(new T.CylinderGeometry(.175, .165, .1, 24, 1, true), 'brass', 0, .2, 0); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; B.add(new T.ConeGeometry(.04, .16, 4), 'brass', Math.cos(a) * .17, .32, Math.sin(a) * .17); B.add(sball(), i % 2 ? 'gem' : 'coral', Math.cos(a) * .172, .41, Math.sin(a) * .172, 0, 0, 0, .024); } B.add(new T.ConeGeometry(.085, .3, 7), 'fire', 0, .34, 0, Math.PI); B.add(new T.CylinderGeometry(.06, .085, .05, 7), 'fire', 0, .515, 0); for (const e of [-1, 0, 1]) B.add(new T.ConeGeometry(.026, .14, 5), 'gem', e * .02, .6, e * .035, e * .4, 0, 0); protos.regent = B.done(); } return group(protos.regent, 'regent'); };
const TRINK = [
  B => { B.add(lathe(smooth([[.1, 0], [.09, .03], [.03, .06], [.035, .1], [.09, .15]], 16)), 'brass'); disc(B, 'brass', .11, .025); B.add(new T.ConeGeometry(.17, .2, 8), 'gem', 0, .21, 0, Math.PI); B.add(new T.CylinderGeometry(.1, .17, .075, 8), 'gem', 0, .347, 0); },
  B => { disc(B, 'ink', .15, .035); B.add(lathe(smooth([[.17, .05], [.165, .07], [.125, .12], [.105, .22], [.075, .285], [0, .3]], 26).concat()), 'brass'); B.add(new T.TorusGeometry(.163, .014, 8, 32), 'brass', 0, .06, 0, Math.PI / 2); B.add(new T.TorusGeometry(.122, .009, 8, 32), 'coral', 0, .135, 0, Math.PI / 2); B.add(lathe(smooth([[.02, .29], [.02, .32], [.042, .37], [.036, .42], [0, .435]], 16)), 'coral'); },
  B => {
    B.add(ball(), 'coral', 0, .07, 0, 0, 0, 0, .2, .07, .2); B.add(lathe([[.15, .1], [.17, .1], [.172, .16], [.186, .235], [.166, .235], [.152, .16], [.15, .1]], 36), 'brass'); B.add(new T.TorusGeometry(.163, .017, 8, 36), 'brass', 0, .115, 0, Math.PI / 2); B.add(ball(), 'teal', 0, .17, 0, 0, 0, 0, .145, .11, .145);
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, x = Math.cos(a), z = Math.sin(a); B.add(new T.ConeGeometry(.05, .13, 4), 'brass', x * .182, .285, z * .182, z * .16, -a, -x * .16, .55, 1, 1.35); B.add(sball(), 'coral', x * .194, .36, z * .194, 0, 0, 0, .024); B.add(sball(), i % 2 ? 'gem' : 'cream', x * .175, .165, z * .175, 0, 0, 0, .02); }
  },
  B => {
    disc(B, 'teal', .14, .04); B.add(tube([[-.05, .03, 0], [-.07, .1, 0], [-.045, .16, 0]], .018, 12), 'brass'); const c = new T.CylinderGeometry(1, 1, 1, 36), z = Math.PI / 2; B.add(c, 'brass', 0, .21, 0, 0, 0, z, .155, .05, .155); B.add(c, 'cream', .027, .21, 0, 0, 0, z, .125, .006, .125); B.add(new T.TorusGeometry(.142, .019, 10, 36), 'brass', .02, .21, 0, 0, z);
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; B.add(new T.BoxGeometry(.006, i % 3 ? .014 : .028, .009), 'ink', .032, .21 + Math.cos(a) * .102, Math.sin(a) * .102, a); } B.add(new T.BoxGeometry(.006, .075, .014), 'ink', .034, .235, -.021, -.7); B.add(new T.BoxGeometry(.006, .095, .01), 'coral', .036, .24, .034, .85); B.add(sball(), 'brass', .034, .21, 0, 0, 0, 0, .013);
    B.add(new T.CylinderGeometry(.02, .02, .035, 12), 'brass', 0, .378, 0); B.add(new T.TorusGeometry(.036, .01, 8, 20), 'brass', 0, .42, 0, 0, z);
  },
  B => {
    disc(B, 'brass', .12, .025); B.add(lathe(smooth([[.05, .02], [.03, .05], [.05, .09], [.1, .13]], 14)), 'brass'); B.add(lathe(smooth([[0, .08], [.09, .1], [.142, .19], [.125, .29], [.07, .375], [0, .4]], 36)), 'teal');
    const R = y => new T.SplineCurve(V2([[.142, .19], [.125, .29], [.07, .375]])).getPoint(y); for (const u of [.04, .56]) { const p = R(u); B.add(new T.TorusGeometry(p.x + .002, .01, 8, 36), 'brass', 0, p.y, 0, Math.PI / 2); } for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, p = R(.3); B.add(sball(), i % 2 ? 'coral' : 'cream', Math.cos(a) * p.x, p.y, Math.sin(a) * p.x, 0, 0, 0, .021); } B.add(sball(), 'coral', 0, .41, 0, 0, 0, 0, .025);
  }
];
const protos = {};
const make = (list, name, i) => { i = ((Math.floor(i || 0) % list.length) + list.length) % list.length; const k = name + i; if (!protos[k]) { const B = Build(); list[i](B); protos[k] = B.done(); } return group(protos[k], k); };

/* ---------- vases: about .62 tall, six profiles, banded paint ---------- */
const PROF = [
  [[.11, 0], [.2, .1], [.235, .24], [.17, .4], [.08, .48], [.085, .55], [.13, .61]],
  [[.09, 0], [.1, .06], [.17, .2], [.235, .38], [.2, .5], [.1, .55], [.12, .6]],
  [[.14, 0], [.21, .08], [.215, .17], [.12, .28], [.065, .38], [.062, .52], [.11, .62]],
  [[.12, 0], [.15, .06], [.175, .2], [.18, .36], [.165, .48], [.15, .54], [.19, .6]],
  [[.1, 0], [.185, .07], [.2, .16], [.12, .26], [.155, .36], [.16, .43], [.09, .52], [.115, .6]],
  [[.13, 0], [.09, .06], [.12, .14], [.22, .26], [.24, .36], [.225, .46], [.19, .52], [.215, .57]]
];
const vgeo = [], vmat = {};
const VP = [['#1f8f8a', '#fbeee3', '#e2604f', '#f2b04a'], ['#e2604f', '#fbeee3', '#33345f', '#f6cf62'], ['#fbeee3', '#1f7f8c', '#e2604f', '#e8a33d'], ['#2f3f7a', '#fbe3b9', '#2fd0c4', '#f08a6b'], ['#f2b04a', '#7a2f55', '#fbeee3', '#1f8f8a']];
function vaseMat(s) {
  const p = VP[s % VP.length], r = rng(s + 40), W = 512, H = 256, c = canvas(W, H), g = c.getContext('2d'); g.fillStyle = p[0]; g.fillRect(0, 0, W, H); g.lineCap = g.lineJoin = 'round';
  // canvas top is the lip, bottom is the foot; the part above Y=54 is the inside
  const band = (y, h, k) => { g.fillStyle = k; g.fillRect(0, y, W, h); }, st = (k, w) => { g.strokeStyle = k; g.lineWidth = w; };
  band(0, 50, dark(p[0], .45)); band(50, 13, p[3]); band(74, 5, p[1]); band(236, 20, p[3]); band(224, 5, p[1]);
  const m = Math.floor(s / 1) % 6, y = 150, n = [10, 8, 9, 12, 8, 7][m], d = W / n; band(92, 118, m % 2 ? p[1] : dark(p[0], .22)); const A = m % 2 ? p[0] : p[1], B = p[2];
  if (dark(p[0], 0) === B) g.fillStyle = p[1];
  for (let i = 0; i < n; i++) {
    const x = (i + .5) * d; g.fillStyle = i % 2 ? B : A;
    if (m === 0) { st(A, 13); g.beginPath(); g.moveTo(x - d / 2, y + 28); g.lineTo(x, y - 28); g.lineTo(x + d / 2, y + 28); g.stroke(); g.fillStyle = B; g.beginPath(); g.arc(x, y + 32, 10, 0, TAU); g.fill(); g.beginPath(); g.arc(x - d / 2, y - 32, 10, 0, TAU); g.fill(); if (!i) { g.beginPath(); g.arc(W, y - 32, 10, 0, TAU); g.fill(); } }
    if (m === 1) { g.beginPath(); g.arc(x, y, 26, 0, TAU); g.fill(); g.fillStyle = p[1]; g.beginPath(); g.arc(x, y, 12, 0, TAU); g.fill(); g.fillStyle = p[3]; for (const o of [-46, 46]) { g.beginPath(); g.arc(x + d / 2, y + o, 7, 0, TAU); g.arc(x - d / 2, y + o, 7, 0, TAU); g.fill(); } }
    if (m === 2) { st(A, 9); for (const o of [-30, 0, 30]) { g.strokeStyle = o ? A : B; g.beginPath(); g.moveTo(x - d / 2, y + o); g.quadraticCurveTo(x - d / 4, y + o - 26, x, y + o); g.quadraticCurveTo(x + d / 4, y + o + 26, x + d / 2, y + o); g.stroke(); } }
    if (m === 3) { g.save(); g.translate(x, y); g.beginPath(); g.moveTo(0, 48); g.quadraticCurveTo(-30, 0, 0, -48); g.quadraticCurveTo(30, 0, 0, 48); g.fill(); st(p[1], 4); g.beginPath(); g.moveTo(0, 36); g.lineTo(0, -30); g.stroke(); g.restore(); }
    if (m === 4) { g.beginPath(); g.ellipse(x - 4, y + (i % 2 ? 16 : -16), 20, 12, 0, 0, TAU); g.fill(); g.beginPath(); g.moveTo(x + 12, y + (i % 2 ? 16 : -16)); g.lineTo(x + 28, y + (i % 2 ? 2 : -30)); g.lineTo(x + 28, y + (i % 2 ? 30 : -2)); g.fill(); g.fillStyle = INK; g.beginPath(); g.arc(x - 14, y + (i % 2 ? 13 : -19), 3, 0, TAU); g.fill(); }
    if (m === 5) { g.beginPath(); g.arc(x, y + 50, d * .46, Math.PI, 0); g.fill(); g.fillStyle = p[3]; g.beginPath(); g.arc(x, y + 50, d * .24, Math.PI, 0); g.fill(); g.fillStyle = B; g.beginPath(); g.arc(x, y - 34, 8, 0, TAU); g.fill(); }
  }
  g.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 40; i++) g.fillRect(r() * W, 60 + r() * 190, 40 + r() * 80, 1 + r() * 2);
  return std('#ffffff', .24, 0, .45, { map: tex(c, true) });
}
function vase(seed) {
  const s = Math.abs(Math.floor(seed || 0)), i = (s * 5 + Math.floor(s / 6)) % PROF.length, k = s % 30;
  if (!vgeo[i]) { const a = PROF[i], e = a[a.length - 1], out = [[0, 0]].concat(smooth(a, 34)); vgeo[i] = lathe(out.concat(smooth([[e[0] - .004, e[1] + .012], [e[0] - .03, e[1] - .01], [Math.max(.03, a[a.length - 2][0] - .03), a[a.length - 2][1] - .02], [.02, e[1] - .22]], 8)), 40); }
  return group([[vgeo[i], vmat[k] || (vmat[k] = vaseMat(k))]], 'vase');
}

/* ---------- dummies left on plinths: a stuffed sock for a vase, a gilded potato for a statuette ---------- */
function sock(q, seed) {
  const j = 1 - q, p = VP[seed % VP.length], r = rng(seed * 9 + 5 + Math.round(q * 4)), rad = [];
  // the leg stands up, the foot sticks out in front: tucked in when neat, flopping about when not
  const foot = .1 + j * .24, sl = j * j * .2, pts = V3([[foot + .03, .075, j * .07], [foot * .55, .085, j * .03], [.02, .1, 0], [-.03 - j * .02, .2, 0], [-.01 - sl * .3, .34, sl * .15], [.02 - sl * .7, .47 - j * .03, sl * .6], [.02 - sl * 1.5, .59 - j * .09, sl * 1.2]]), cv = new T.CatmullRomCurve3(pts), n = 60, m = 24, geo = new T.TubeGeometry(cv, n, 1, m), a = geo.attributes.position, L = 1 / n;
  const prof = new T.SplineCurve(V2([[0, .02], [.05, .066], [.16, .085], [.32, .13], [.48, .185 - j * .05], [.62, .165 - j * .045], [.76, .092 + j * .025], [.88, .086 + j * .03], [1, .125]]));
  for (let i = 0; i <= n; i++) { const c = cv.getPointAt(i * L), R = prof.getPoint(i * L).y; for (let k = 0; k <= m; k++) { const id = i * (m + 1) + k, t = k / m * TAU, lump = 1 + j * .11 * Math.sin(i * .5 + t * 2 + seed) + j * .06 * Math.sin(i * 1.3 - t * 3); a.setXYZ(id, c.x + (a.getX(id) - c.x) * R * lump, Math.max(.004, c.y + (a.getY(id) - c.y) * R * lump), c.z + (a.getZ(id) - c.z) * R * lump); } }
  geo.computeVertexNormals(); for (let i = 0; i <= n; i++) { const N = geo.attributes.normal, x = i * (m + 1), y = x + m, v = new T.Vector3(N.getX(x) + N.getX(y), N.getY(x) + N.getY(y), N.getZ(x) + N.getZ(y)).normalize(); N.setXYZ(x, v.x, v.y, v.z); N.setXYZ(y, v.x, v.y, v.z); }
  // knitted stripes, then vase paint on top (u runs toe to cuff)
  const W = 512, H = 256, c = canvas(W, H), g = c.getContext('2d'), wv = (x, f) => (Math.sin(x * f + seed) + Math.sin(x * f * 2.7)) * j * 9; g.fillStyle = mix(p[0], '#fbeee3', j * .25); g.fillRect(0, 0, W, H);
  const ring = (x, wd, k) => { g.strokeStyle = k; g.lineWidth = wd; g.beginPath(); for (let y = -6; y <= H + 6; y += 6) g.lineTo(x + Math.sin(y / H * TAU + x) * j * 9, y); g.stroke(); };
  ring(0, 70, p[2]); ring(120, 60, dark(p[0], .15)); for (const [x, wd, k] of [[178, 8, p[3]], [330, 8, p[3]], [352, 12, p[1]], [440, 10, p[1]]]) ring(x, wd, k); g.fillStyle = p[2]; g.fillRect(462, 0, 50, H); 
  g.strokeStyle = p[1]; g.lineWidth = 12 - j * 3; g.lineJoin = g.lineCap = 'round'; g.beginPath(); for (let i = 0; i <= 16; i++) g.lineTo((i % 2 ? 296 : 214) + (r() - .5) * 46 * j, i * 16); g.stroke(); g.fillStyle = p[3]; for (let i = 0; i < 8; i++) { g.beginPath(); g.arc(i * 32 + 16 < H ? 226 + (r() - .5) * 30 * j : 226, i * 32 + 16, 7 + r() * 6 * j, 0, TAU); g.fill(); }
  for (let x = 0; x < W; x += 5) { g.fillStyle = x > 455 ? (x % 10 ? 'rgba(60,10,30,.05)' : 'rgba(255,255,255,.1)') : x % 10 ? 'rgba(40,10,30,.07)' : 'rgba(255,255,255,.07)'; g.fillRect(x, 0, 2.5, H); } g.fillStyle = 'rgba(40,10,30,.13)'; for (let y = 0; y < H; y += 8) g.fillRect(462, y, 50, 3);
  const B = Build(), e = cv.getPointAt(1), t = cv.getTangentAt(1), qn = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), t), eu = new T.Euler().setFromQuaternion(qn);
  B.add(new T.TorusGeometry(.118, .021, 10, 30), 'cream', e.x, e.y, e.z, eu.x, eu.y, eu.z); B.add(new T.CircleGeometry(.112, 24), 'ink', e.x - t.x * .012, e.y - t.y * .012, e.z - t.z * .012, eu.x, eu.y, eu.z);
  if (q < .7) B.add(new T.BoxGeometry(.012, .1, .1), 'coral', .115 - j * .03, .33, .02, 0, 0, .1 - j * .2); // a hopeful patch
  if (q < .4) for (let i = 0; i < 7; i++) B.add(sball(), 'cream', e.x + (r() - .5) * .12, e.y + .015 + r() * .035, e.z + (r() - .5) * .12, 0, 0, 0, .035 + r() * .02); // the stuffing is getting out
  return [[geo, std('#ffffff', .85, 0, .12, { map: tex(c) })]].concat(B.done());
}
function potato(q, seed) {
  const j = 1 - q, r = rng(seed * 5 + 2), B = Build(), G = (x, y, z) => 1 + .09 * Math.sin(x * 3.1 + seed) + .08 * Math.sin(y * 3.7 + 1 + z) + .06 * Math.sin(z * 4.3 + 2 + x * 2);
  const spud = f => { const s = new T.SphereGeometry(1, 40, 28), a = s.attributes.position; for (let i = 0; i < a.count; i++) { let x = a.getX(i), y = a.getY(i), z = a.getZ(i), k = G(x, y, z) * f(x, y, z); a.setXYZ(i, x * k * .125 + y * y * .018, y * k * .175, z * k * .12); } s.computeVertexNormals(); return s; };
  const lean = j * .42, y = .285 - j * .03; disc(B, q < .3 ? 'paper' : 'marble', .15, .045); disc(B, 'brass', .1, .028, .045); B.add(spud(() => 1), 'potato', 0, y, 0, lean * .5, 0, -lean);
  // gold paint starts at the top and gets as far down as time allowed, with runs
  const line = .82 - q * 2, paint = spud((x, yy, z) => { const a = Math.atan2(z, x), edge = line + .1 * Math.sin(a * 3 + 1) - .34 * Math.pow(Math.max(0, Math.sin(a * 5 + .6)), 6); return yy > edge ? 1.035 : .9; }); B.add(paint, 'brass', 0, y, 0, lean * .5, 0, -lean);
  // potato eyes, of the vegetable kind
  for (const [a, h] of [[.3, .2], [-.75, -.25], [2.1, .35], [3.6, -.1], [.9, -.45]]) { const k = Math.sqrt(1 - h * h) * 1.02, x = Math.cos(a) * k, z = Math.sin(a) * k, s = G(x, h, z) * 1.02, px = x * s * .125 + h * h * .018, py = h * s * .175, C = Math.cos(-lean), S = Math.sin(-lean); B.add(sball(), 'ink', px * C - py * S, y + px * S + py * C, z * s * .12, 0, -a, 0, .006, .009, .016); }
  // a heroic pose in twigs
  const arm = (s, hy, hx, sag) => B.add(tube([[0, y + .05 - s * lean * .06, s * .1], [.01, y + .02 + hy * .3 - sag, s * .175], [hx, y + hy - sag * 2, s * (.2 + sag * .4)]], .011, 16), 'twig');
  arm(1, .21, .04, j * .1); if (q > .2) arm(-1, .03, .08, j * .07); else B.add(tube([[.12, .06, -.13], [.2, .055, -.08]], .011, 6), 'twig');
  if (q > .55) { B.add(ball(), 'gem', .04, y + .225, .2 + j * .02, 0, 0, 0, .03); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; B.add(sball(), 'teal', Math.cos(a) * .073 + .012 + lean * .13, y + .137, Math.sin(a) * .07, 0, -a, .7, .02, .034, .012); } } // laurels
  else for (const [x, z, k] of [[.02, .02, 1], [-.03, -.02, .7]]) { B.add(tube([[x + lean * .15, y + .15, z], [x + lean * .19, y + .19 * 1.05, z * 1.4]], .008, 6), 'sprout'); B.add(sball(), 'sprout', x + lean * .19 + .012, y + .2 + k * .01, z * 1.4, 0, 0, .6, .024 * k, .01, .014); } // it has started to grow
  if (q < .35) for (let i = 0; i < 5; i++) B.add(sball(), 'brass', .11 + r() * .05, .05 * (i > 2 ? 0 : 1) + .004, (r() - .5) * .22, 0, 0, 0, .012 + r() * .012, .004, .014 + r() * .01);
  return B.done();
}
const dums = {};
function dummy(kind, score, seed) {
  const q = Math.round(Math.max(0, Math.min(1, +score || 0)) * 4) / 4, s = norm(seed) % 5, k = (kind === 's' ? 's' : 'v') + q + '|' + s;
  return group(dums[k] || (dums[k] = (kind === 's' ? potato : sock)(q, s)), 'dummy');
}

/* ---------- the clay clone of a relic, in numbers: world.js builds it, and the clay game takes its outline from here ---------- */
const TRIM = [[.44, [.62, .3, .34, .95, 1]], [.39, [1, .85, .62, .45, .28]], [.52, [.92, .86, .88, 1, .8]], [.42, [.8, .3, .92, 1, .7]]]; // the trinkets: widest radius for a height of 1, then five bands from foot to top
const outline = (kind, seed, prize) => { // [[radius, height]...] for a height of 1
  if (kind === 's') { const [m, r] = TRIM[prize ? 2 : norm(seed) % 4]; return [[r[0] * m, 0]].concat(r.map((v, i) => [v * m, .1 + i * .2]), [[r[4] * m * .85, 1]]); }
  const s = norm(seed), a = PROF[(s * 5 + Math.floor(s / 6)) % PROF.length], h = a[a.length - 1][1]; return a.map(p => [p[0] / h, p[1] / h]);
};
const wide = (a, y) => { let i = 1; while (i < a.length - 1 && a[i][1] < y) i++; const p = a[i - 1], q = a[i]; return p[0] + (q[0] - p[0]) * Math.min(1, Math.max(0, (y - p[1]) / (q[1] - p[1]))); };
const cloneShape = (kind, seed, prize) => { const a = outline(kind, seed, prize), m = Math.max(...a.map(p => p[0])); return { r: [.1, .3, .5, .7, .9].map(y => wide(a, y) / m) }; };
// the piece itself, shared and cached: the worse the score, the more it leans, sags, bulges and shows bare clay. Same size and origin as vase, trinket and regent
const clones = {}, clayM = once(() => std('#b8785a', .92, 0, .1));
function clone(kind, seed, score, prize) {
  const s = norm(seed), q = Math.round(Math.max(0, Math.min(1, +score || 0)) * 5) / 5, K = kind === 's' ? prize ? 'p' : 's' : 'v', key = [K, s % 180, q].join('|');
  if (!clones[key]) {
    const from = K === 'v' ? vase(s) : K === 'p' ? regent() : make(TRINK, 'trinket', s), j = .03 + .97 * (1 - q), r = rng(s % 180 * 13 + 7), b = r() * TAU, f = [r() * TAU, r() * TAU]; let H = 0;
    for (const o of from.children) { const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) H = Math.max(H, a.getY(i)); }
    const bend = g => { const a = g.attributes.position; for (let i = 0; i < a.count; i++) {
      const x = a.getX(i), y = a.getY(i), z = a.getZ(i), u = Math.max(0, y / H), t = Math.atan2(z, x), k = 1 + j * (.13 * Math.sin(t * 2 + u * 7 + f[0]) + .1 * Math.sin(t * 3 - u * 11 + f[1]) + .26 * Math.exp(-Math.pow((u - .16) / .16, 2))), l = j * j * .42 * H * Math.pow(u, 1.5), w = j * .07 * H * Math.sin(u * 6 + f[1]) * u;
      a.setXYZ(i, x * k + Math.cos(b) * l - Math.sin(b) * w, y * (1 - .17 * j) + j * .05 * H * u * Math.sin(t + f[0]), z * k + Math.sin(b) * l + Math.cos(b) * w); } g.computeVertexNormals(); return g; };
    const parts = from.children.map(o => { const g = bend(o.geometry.clone()), n = g.attributes.normal, p = g.attributes.position, seen = {}; // vertices in one place share a normal where the lathe closes
      if (K === 'v') { for (let i = 0; i < p.count; i++) { const id = [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 2e4)).join(), e = seen[id] = seen[id] || [0, 0, 0, []]; e[0] += n.getX(i); e[1] += n.getY(i); e[2] += n.getZ(i); e[3].push(i); } for (const id in seen) { const e = seen[id], l = Math.hypot(e[0], e[1], e[2]) || 1; if (e[3].length > 1) for (const i of e[3]) n.setXYZ(i, e[0] / l, e[1] / l, e[2] / l); } }
      return [g, q < .3 ? clayM() : o.material]; });
    const n = Math.round((1 - q) * 10), B = Build(); // dabs of clay that the paint did not reach, each on a real spot of the surface
    for (let i = 0; i < n; i++) { const p = from.children[i % from.children.length].geometry.attributes.position, v = Math.floor(r() * p.count), z = H * (.04 + r() * .05); B.add(sball(), 'potato', p.getX(v), Math.max(H * .03, p.getY(v)), p.getZ(v), 0, -Math.atan2(p.getZ(v), p.getX(v)), 0, H * .03, z, z); }
    if (n) for (const [g] of B.done()) parts.push([bend(g), clayM()]); clones[key] = parts;
  }
  return group(clones[key], 'clone');
}

/* ---------- a relic as a flat picture, for the little games: the very triangles, colours and paint of the piece in the museum, drawn here once without WebGL ---------- */
const pieceOf = (kind, seed, prize) => { // which piece it is, in plain numbers: 'key' names the picture, 'r' its width in five bands from foot to top
  const s = norm(seed), k = kind === 'S' ? 'S' : kind === 's' ? prize ? 'p' : 's' : 'v', key = k === 'v' ? `v${(s * 5 + Math.floor(s / 6)) % PROF.length}|${s % 30}` : k === 's' ? 's' + s % TRINK.length : k;
  return { k, key, r: k === 'S' ? [.5, 1, .9, .5, .2] : cloneShape(kind, seed, prize).r };
};
const relicC = new Map(), RH = 300, RS = 1.6; // RH: height of the picture, enough for a card on a phone with a very sharp screen. RS: drawn that much larger first, for smooth edges
function relic(kind, seed, prize) {
  if (!T || typeof document === 'undefined') return null;
  const { k, key } = pieceOf(kind, seed, prize), old = relicC.get(key); if (old) return old;
  const from = k === 'v' ? vase(norm(seed)) : k === 'p' ? regent() : k === 's' ? make(TRINK, 'trinket', norm(seed)) : group([[new T.OctahedronGeometry(.17, 0).scale(1, 1.25, 1), 'gem']], 'safe');
  // seen from the front (+x) as a visitor sees it, turned a little and from slightly above
  const ya = k === 'S' ? .5 : .32, pt = .2, ca = Math.cos(ya), sa = Math.sin(ya), cp = Math.cos(pt), sp = Math.sin(pt), see = (x, y, z) => { const a = x * ca - z * sa, b = -(x * sa + z * ca); return [b, y * cp - a * sp, a * cp + y * sp]; };
  const parts = from.children.map(o => { const g = o.geometry, p = g.attributes.position, n = g.attributes.normal, V = new Float32Array(p.count * 3), N = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { V.set(see(p.getX(i), p.getY(i), p.getZ(i)), i * 3); N.set(see(n.getX(i), n.getY(i), n.getZ(i)), i * 3); } return { o, g, V, N, ix: g.index ? g.index.array : null }; });
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const { V } of parts) for (let i = 0; i < V.length; i += 3) { x0 = Math.min(x0, V[i]); x1 = Math.max(x1, V[i]); y0 = Math.min(y0, V[i + 1]); y1 = Math.max(y1, V[i + 1]); }
  const K = RH * RS / (y1 - y0), W = Math.ceil((x1 - x0) * K) + 2, H = Math.ceil(RH * RS) + 2, big = canvas(W, H), bg = big.getContext('2d'), im = bg.createImageData(W, H), d = im.data, out = v => 255 * Math.pow(v < 0 ? 0 : v > 1 ? 1 : v, 1 / 2.2), L = [-.42, .72, .55], Q = [-.24, .41, .88];
  // first only which triangle is in front at every dot, then colour each dot once
  const Z = new Float32Array(W * H).fill(-1e9), tri = new Int32Array(W * H).fill(-1), own = new Uint8Array(W * H), wa = new Float32Array(W * H), wb = new Float32Array(W * H);
  parts.forEach(({ V, ix }, pi) => { const n = ix ? ix.length : V.length / 3; for (let t = 0; t < n; t += 3) {
    const i = (ix ? ix[t] : t) * 3, j = (ix ? ix[t + 1] : t + 1) * 3, k = (ix ? ix[t + 2] : t + 2) * 3, ax = (V[i] - x0) * K + 1, ay = (y1 - V[i + 1]) * K + 1, bx = (V[j] - x0) * K + 1, by = (y1 - V[j + 1]) * K + 1, cx = (V[k] - x0) * K + 1, cy = (y1 - V[k + 1]) * K + 1, az = V[i + 2], ar = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(ar) < 1e-6) continue;
    const u = (cy - ay) / ar, v = -(by - ay) / ar, X0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), X1 = Math.min(W - 1, Math.floor(Math.max(ax, bx, cx))), Y1 = Math.min(H - 1, Math.floor(Math.max(ay, by, cy))), dz1 = V[j + 2] - az, dz2 = V[k + 2] - az;
    for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy))); y <= Y1; y++) { let w1 = ((X0 - ax) * (cy - ay) - (cx - ax) * (y - ay)) / ar, w2 = ((bx - ax) * (y - ay) - (X0 - ax) * (by - ay)) / ar; for (let x = X0, id = y * W + X0; x <= X1; x++, id++, w1 += u, w2 += v) if (w1 > -1e-4 && w2 > -1e-4 && w1 + w2 < 1.0001) { const z = az + w1 * dz1 + w2 * dz2; if (z > Z[id]) { Z[id] = z; tri[id] = t; own[id] = pi; wa[id] = w1; wb[id] = w2; } } }
  } });
  parts.forEach(({ o, g, V, N, ix }, pi) => {
    const m = o.material, c = m.color, e = m.emissive, ei = m.emissiveIntensity * .55, mt = m.metalness, sh = 4 + 70 * Math.pow(1 - m.roughness, 2), ks = (1 - m.roughness) * .8, uv = g.attributes.uv && g.attributes.uv.array, src = m.map && m.map.image, tx = uv && src && src.getContext && src.getContext('2d').getImageData(0, 0, src.width, src.height).data;
    for (let id = 0, f = 0; id < tri.length; id++, f += 4) { if (tri[id] < 0 || own[id] !== pi) continue;
      const t = tri[id], w1 = wa[id], w2 = wb[id], w0 = 1 - w1 - w2, i = ix ? ix[t] : t, j = ix ? ix[t + 1] : t + 1, k = ix ? ix[t + 2] : t + 2, I = i * 3, J = j * 3, S3 = k * 3; let a, b, q;
      if (m.flatShading) { const u0 = V[J] - V[I], u1 = V[J + 1] - V[I + 1], u2 = V[J + 2] - V[I + 2], v0 = V[S3] - V[I], v1 = V[S3 + 1] - V[I + 1], v2 = V[S3 + 2] - V[I + 2]; a = u1 * v2 - u2 * v1; b = u2 * v0 - u0 * v2; q = u0 * v1 - u1 * v0; }
      else { a = w0 * N[I] + w1 * N[J] + w2 * N[S3]; b = w0 * N[I + 1] + w1 * N[J + 1] + w2 * N[S3 + 1]; q = w0 * N[I + 2] + w1 * N[J + 2] + w2 * N[S3 + 2]; }
      const l = (q < 0 ? -1 : 1) / (Math.sqrt(a * a + b * b + q * q) || 1); a *= l; b *= l; q *= l; let R = c.r, G = c.g, S = c.b;
      if (tx) { const u = w0 * uv[i * 2] + w1 * uv[j * 2] + w2 * uv[k * 2], v = w0 * uv[i * 2 + 1] + w1 * uv[j * 2 + 1] + w2 * uv[k * 2 + 1], X = Math.floor((u - Math.floor(u)) * src.width) % src.width, Y = Math.max(0, Math.min(src.height - 1, Math.floor((1 - v) * src.height))), h = (Y * src.width + X) * 4; R *= Math.pow(tx[h] / 255, 2.2); G *= Math.pow(tx[h + 1] / 255, 2.2); S *= Math.pow(tx[h + 2] / 255, 2.2); }
      const df = Math.max(0, a * L[0] + b * L[1] + q * L[2]), sky = .5 + .5 * b, sp = Math.pow(Math.max(0, a * Q[0] + b * Q[1] + q * Q[2]), sh) * ks, r2 = 2 * q * b, env = .3 + .75 * Math.max(0, r2) + (r2 > -.35 && r2 < -.05 ? .35 : 0), li = (.34 + .3 * sky + .72 * df) * (1 - mt * .6) + env * mt * .75; // metal mirrors a bright ceiling and a strip of floor
      d[f] = out(R * li + e.r * ei + sp * (mt ? 1 : .9)); d[f + 1] = out(G * li + e.g * ei + sp * (mt ? .85 : .9)); d[f + 2] = out(S * li + e.b * ei + sp * (mt ? .55 : .9)); d[f + 3] = 255;
    }
  });
  bg.putImageData(im, 0, 0); const b = 5, w = Math.ceil(W / RS) + b * 2, h = RH + b * 2 + 1, ink = canvas(w, h), ig = ink.getContext('2d'), cv = canvas(w, h), cg = cv.getContext('2d'); // the ink line round it, like everything else on the cards
  ig.drawImage(big, b, b, W / RS, H / RS); ig.globalCompositeOperation = 'source-in'; ig.fillStyle = INK; ig.fillRect(0, 0, w, h); for (let i = 0; i < 20; i++) cg.drawImage(ink, Math.cos(i * TAU / 20) * (b - .5), Math.sin(i * TAU / 20) * (b - .5)); cg.imageSmoothingQuality = 'high'; cg.drawImage(big, b, b, W / RS, H / RS);
  if (relicC.size > 40) relicC.delete(relicC.keys().next().value); relicC.set(key, cv); return cv;
}

/* ---------- tileable surfaces, one map tile per repeat ---------- */
const wallC = () => {
  const S = 512, c = canvas(S, S), g = c.getContext('2d'), r = rng(3); g.fillStyle = '#e2705c'; g.fillRect(0, 0, S, S);
  g.fillStyle = 'rgba(255,214,190,.10)'; g.fillRect(S / 4, 0, S / 2, S); g.fillStyle = 'rgba(120,20,40,.10)'; for (const x of [S / 4 - 3, S * 3 / 4 - 3]) g.fillRect(x, 0, 6, S); g.fillStyle = 'rgba(255,230,205,.13)'; for (const x of [S / 4 + 3, S * 3 / 4 - 6]) g.fillRect(x, 0, 3, S);
  const fan = (x, y, s, a) => { g.save(); g.translate(x, y); g.scale(s, s); for (let i = -2; i <= 2; i++) { g.save(); g.rotate(i * .48); g.fillStyle = `rgba(255,226,200,${a})`; g.beginPath(); g.moveTo(0, 6); g.quadraticCurveTo(-11, -26, 0, -46 + Math.abs(i) * 5); g.quadraticCurveTo(11, -26, 0, 6); g.fill(); g.restore(); } g.beginPath(); g.arc(0, 14, 5, 0, TAU); g.fillStyle = `rgba(255,226,200,${a})`; g.fill(); g.restore(); };
  for (const [x, y] of [[S / 2, S * .29], [S / 2, S * .79]]) fan(x, y, 1.15, .17); for (const x of [0, S]) for (const y of [S * .04, S * .54, S * 1.04]) fan(x, y, 1.15, .11);
  for (let i = 0; i < 500; i++) { g.fillStyle = r() < .5 ? 'rgba(255,235,215,.05)' : 'rgba(90,10,40,.035)'; const x = r() * S, y = r() * S; g.fillRect(x, y, 2, 14 + r() * 30); } return c;
};
const floorC = () => { // basket parquet: four blocks of four planks, turned about
  const S = 512, c = canvas(S, S), g = c.getContext('2d'), r = rng(21), h = S / 2, n = 4, w = h / n, K = ['#d9a066', '#dfa96f', '#d3985d', '#e3b078', '#d69c62'];
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) for (let k = 0; k < n; k++) {
    g.save(); g.translate(i * h + h / 2, j * h + h / 2); if ((i + j) & 1) g.rotate(Math.PI / 2); g.translate(-h / 2, -h / 2 + k * w); g.beginPath(); g.rect(0, 0, h, w); g.clip();
    g.fillStyle = K[Math.floor(r() * 5)]; g.fillRect(0, 0, h, w); for (let q = 0; q < 9; q++) { const y = r() * w; g.strokeStyle = r() < .6 ? 'rgba(130,70,30,.11)' : 'rgba(255,225,170,.16)'; g.lineWidth = 1 + r() * 2.5; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(h * .3, y + r() * 12 - 6, h * .6, y + r() * 12 - 6, h, y); g.stroke(); }
    g.fillStyle = 'rgba(255,236,196,.28)'; g.fillRect(0, 0, h, 2.5); g.fillStyle = 'rgba(105,50,25,.34)'; g.fillRect(0, w - 2.5, h, 2.5); g.fillRect(0, 0, 1.5, w); g.fillRect(h - 1.5, 0, 1.5, w); g.restore();
  } return c;
};
const rugC = () => { // teal rug: feather-and-bead border round a small sun of feathers
  const S = 512, c = canvas(S, S), g = c.getContext('2d'), r = rng(8), m = S / 2; g.fillStyle = '#2fa7a0'; g.fillRect(0, 0, S, S); g.fillStyle = '#26928c'; g.fillRect(16, 16, S - 32, S - 32); g.fillStyle = '#2fa7a0'; g.fillRect(74, 74, S - 148, S - 148); g.strokeStyle = '#e8c27a'; g.lineWidth = 4; g.strokeRect(16, 16, S - 32, S - 32); g.strokeRect(74, 74, S - 148, S - 148);
  const leaf = (x, y, a, l, w, k) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = k; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -w, l, 0); g.quadraticCurveTo(0, w, -l, 0); g.fill(); g.restore(); };
  for (let s = 0; s < 4; s++) { g.save(); g.translate(m, m); g.rotate(s * Math.PI / 2); g.translate(-m, -m); for (let i = 0; i < 7; i++) { const x = 98 + i * 52.7; leaf(x, 45, i % 2 ? .55 : -.55, 21, 15, i % 2 ? '#8fd6c8' : '#f3dcb0'); if (i < 6) { g.fillStyle = '#e2705c'; g.beginPath(); g.arc(x + 26, 45, 5.5, 0, TAU); g.fill(); } } g.fillStyle = '#e2705c'; g.fillRect(30, 30, 30, 30); g.fillStyle = '#f3dcb0'; g.beginPath(); g.arc(45, 45, 7, 0, TAU); g.fill(); g.restore(); }
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; leaf(m + Math.cos(a) * 76, m + Math.sin(a) * 76, a, 40, i % 2 ? 17 : 24, i % 2 ? '#1f7f7a' : '#7fcfc2'); } g.fillStyle = '#e8c27a'; g.beginPath(); g.arc(m, m, 25, 0, TAU); g.fill(); g.fillStyle = '#e2705c'; g.beginPath(); g.arc(m, m, 13, 0, TAU); g.fill();
  for (let y = 0; y < S; y += 4) { g.fillStyle = y % 8 ? 'rgba(10,50,60,.07)' : 'rgba(255,255,255,.045)'; g.fillRect(0, y, S, 2); } for (let i = 0; i < 900; i++) { g.fillStyle = r() < .5 ? 'rgba(255,255,255,.06)' : 'rgba(0,30,40,.07)'; g.fillRect(r() * S, r() * S, 3, 5); } return c;
};

// stone blocks, big square paving, herringbone, black and white squares, glazed tiles: all near white where a level tints them
const speck = (g, S, r, n, a) => { for (let i = 0; i < n; i++) { g.fillStyle = r() < .5 ? `rgba(255,255,255,${a})` : `rgba(70,50,40,${a})`; g.fillRect(r() * S, r() * S, 1 + r() * 4, 1 + r() * 2); } };
const ashlarC = () => { const S = 256, c = canvas(S, S), g = c.getContext('2d'), r = rng(31), h = S / 4; g.fillStyle = '#efefec'; g.fillRect(0, 0, S, S); for (let j = 0; j < 4; j++) for (let i = -1; i < 2; i++) { const x = i * S / 2 * 1 + (j % 2 ? S / 4 : 0), b = 226 + r() * 26; if (i < 1 || j % 2 === 0 || true) for (const o of [0, S]) { g.fillStyle = `rgb(${b},${b - 2},${b - 6})`; g.fillRect(x + o + 1.5, j * h + 1.5, S / 2 - 3, h - 3); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x + o + 1.5, j * h + 1.5, S / 2 - 3, 2); g.fillStyle = 'rgba(90,75,60,.3)'; g.fillRect(x + o + 1.5, j * h + h - 3, S / 2 - 3, 2); } } speck(g, S, r, 900, .06); return c; };
const slabC = () => { const S = 256, c = canvas(S, S), g = c.getContext('2d'), r = rng(12), h = S / 2; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const b = 222 + r() * 24; g.fillStyle = `rgb(${b},${b - 1},${b - 4})`; g.fillRect(i * h, j * h, h, h); g.strokeStyle = 'rgba(80,70,65,.4)'; g.lineWidth = 2; g.strokeRect(i * h, j * h, h, h); g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(i * h + 2, j * h + 2, h - 4, 2); } speck(g, S, r, 1400, .05); return c; };
const herringC = () => { const S = 512, c = canvas(S, S), g = c.getContext('2d'), r = rng(44), w = S / 8, L = w * 4, K = ['#c98d55', '#d29a62', '#bd8049', '#d8a46d', '#c4874f']; g.fillStyle = K[0]; g.fillRect(0, 0, S, S);
  for (let j = -4; j < 13; j++) for (let i = -2; i < 4; i++) for (const up of [0, 1]) { const x = i * L * 2 / 1 + (j % 8) * w, y = j * w; g.save(); g.translate(up ? x + L : x, up ? y - L + w : y); const a = up ? w : L, b = up ? L : w; g.beginPath(); g.rect(0, 0, a, b); g.clip(); g.fillStyle = K[((i * 7 + j * 3 + up * 2) % 5 + 5) % 5]; g.fillRect(0, 0, a, b); for (let q = 0; q < 5; q++) { g.strokeStyle = q % 2 ? 'rgba(110,60,25,.14)' : 'rgba(255,225,170,.14)'; g.lineWidth = 2; const t = ((q * 37 + j * 13 + i * 5) % 64 + 64) % 64 / 64 * w; g.beginPath(); up ? (g.moveTo(t, 0), g.lineTo(t, L)) : (g.moveTo(0, t), g.lineTo(L, t)); g.stroke(); } g.strokeStyle = 'rgba(80,40,20,.5)'; g.lineWidth = 2.4; g.strokeRect(0, 0, a, b); g.restore(); } return c; };
const checkC = () => { const S = 256, c = canvas(S, S), g = c.getContext('2d'), r = rng(6), h = S / 2; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { g.fillStyle = (i + j) & 1 ? '#4a4648' : '#f3eee6'; g.fillRect(i * h, j * h, h, h); } for (let i = 0; i < 26; i++) { g.strokeStyle = i % 2 ? 'rgba(255,255,255,.12)' : 'rgba(120,110,110,.16)'; g.lineWidth = 1 + r() * 2; g.beginPath(); let x = r() * S, y = r() * S; g.moveTo(x, y); for (let k = 0; k < 5; k++) g.lineTo(x += (r() - .5) * 50, y += (r() - .5) * 50); g.stroke(); } return c; };
const damaskC = () => { const S = 256, c = canvas(S, S), g = c.getContext('2d'); g.fillStyle = '#dcdcdc'; g.fillRect(0, 0, S, S); g.fillStyle = 'rgba(255,255,255,.55)'; const m = (x, y) => { for (const e of [-1, 1]) { g.beginPath(); g.ellipse(x + e * 13, y - 30, 7, 24, e * .3, 0, TAU); g.fill(); g.beginPath(); g.ellipse(x + e * 24, y + 20, 10, 20, e * -.8, 0, TAU); g.fill(); } g.beginPath(); g.arc(x, y, 17, 0, TAU); g.fill(); g.beginPath(); g.ellipse(x, y + 38, 7, 16, 0, 0, TAU); g.fill(); }; m(64, 70); m(192, 198); m(192, -58); m(64, 326); return c; };
const glyphC = () => { const S = 256, c = canvas(S, S), g = c.getContext('2d'), r = rng(15); g.fillStyle = '#e8e2d6'; g.fillRect(0, 0, S, S); speck(g, S, r, 900, .08); g.strokeStyle = g.fillStyle = 'rgba(96,58,30,.62)'; g.lineWidth = 4; g.lineCap = 'round'; for (let x = 0; x < 4; x++) { g.fillRect(x * 64, 0, 2, S); for (let y = 0; y < 5; y++) { const X = x * 64 + 33, Y = y * 51 + 26, k = (x * 3 + y * 5) % 6; g.beginPath(); if (k === 0) { g.ellipse(X, Y + 6, 12, 9, 0, 0, TAU); g.ellipse(X - 5, Y - 10, 3, 10, -.2, 0, TAU); g.ellipse(X + 6, Y - 10, 3, 10, .2, 0, TAU); g.fill(); } else if (k === 1) { g.moveTo(X - 9, Y - 12); g.lineTo(X + 9, Y - 12); g.lineTo(X, Y + 16); g.fill(); } else if (k === 2) { for (let i = 0; i < 3; i++) { g.moveTo(X - 16, Y - 8 + i * 9); for (let j = 1; j < 5; j++) g.lineTo(X - 16 + j * 8, Y - 8 + i * 9 + (j % 2 ? -5 : 0)); } g.stroke(); } else if (k === 3) { g.ellipse(X, Y, 17, 8, 0, 0, TAU); g.stroke(); g.beginPath(); g.arc(X, Y, 4, 0, TAU); g.fill(); } else if (k === 4) { g.moveTo(X, Y - 14); g.lineTo(X, Y + 15); g.moveTo(X - 10, Y); g.lineTo(X + 10, Y); g.stroke(); g.beginPath(); g.arc(X, Y - 13, 6, 0, TAU); g.stroke(); } else { g.arc(X, Y + 8, 13, Math.PI, 0); g.fill(); } } } return c; };
const tilesC = () => { const S = 128, c = canvas(S, S), g = c.getContext('2d'), h = S / 4; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const b = 236 + ((i * 7 + j * 11) % 5) * 4; g.fillStyle = `rgb(${b - 4},${b},${b})`; g.fillRect(i * h, j * h, h, h); g.strokeStyle = 'rgba(90,110,115,.4)'; g.lineWidth = 1.6; g.strokeRect(i * h, j * h, h, h); g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(i * h + 3, j * h + 3, h - 8, 2); } return c; };
const SURF = { stone: ashlarC, slab: slabC, herring: herringC, check: checkC, damask: damaskC, glyph: glyphC, tiles: tilesC }, surfT = {};

MH.art = {
  paint, copyShapes, fake, drawing, aspect, dummy, clone, cloneShape, outline, piece: pieceOf, relic, vaseColors: s => VP[norm(s) % 30 % VP.length], title: s => ref(Math.abs(Math.floor(s || 0))).work[0], works: WORKS.length,
  sculpture: k => make(SCULPT, 'sculpture', k), trinket: s => make(TRINK, 'trinket', s), vase, mats: M, env,
  wallTex: once(() => tex(wallC(), true)), floorTex: once(() => tex(floorC(), true)), rugTex: once(() => tex(rugC(), true)),
  statue, regent, surface: k => surfT[k] || (surfT[k] = tex(SURF[k](), true)), masters: MASTERS.length
};
})();
