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
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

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
    ['#24495c', '#173443', '#f2b04a', '#f08a6b', '#fbeee3', '#7fd0bf', '#d9534a'],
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
      P.path(q => { q.moveTo(-26, 0); q.lineTo(-47, -17); q.quadraticCurveTo(-39, 0, -46, 18); }, dark(p[2], .2), { sh: 0 }); P.path(q => { q.moveTo(-6, -17); q.quadraticCurveTo(4, -34, 20, -26); q.lineTo(14, -14); }, dark(p[2], .2));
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
    ['#12393f', '#3f8a80', '#d8d2c4', '#fffaf0', '#1f5a4a', '#f6cf62']], (P, p) => {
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
    P.rect(24, 31, 16, 10, '#fbeee3', { sh: 3 }); P.rect(24, 31, 16, 3.6, p[3]); P.line([[32, 31], [32, 25]], 1.6, p[5]); P.ell(32, 22.6, 1.4, 2.4, '#ffb43c');
  }]
];

const cache = new Map();
function paint(seed, w, h) {
  seed = Math.abs(Math.floor(seed || 0)); w = Math.max(8, Math.round(w || 256)); h = Math.max(8, Math.round(h || 256));
  const key = seed + '|' + w + '|' + h; if (cache.has(key)) return cache.get(key);
  const [, pals, draw] = WORKS[seed % WORKS.length], v = Math.floor(seed / WORKS.length), P = Painter(w, h, seed), c = P.c;
  if (v % 2) c.scale(-1, 1); // every other printing is mirrored
  draw(P, pals[v % pals.length], v);
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = c.createPattern(grain(), 'repeat'); c.fillRect(0, 0, w, h);
  const g = c.createRadialGradient(w * .42, h * .36, Math.min(w, h) * .3, w / 2, h / 2, Math.hypot(w, h) * .56); g.addColorStop(0, 'rgba(255,240,210,.07)'); g.addColorStop(1, 'rgba(40,8,40,.2)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  if (cache.size > 80) cache.delete(cache.keys().next().value); cache.set(key, P.cv); return P.cv;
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

MH.art = {
  paint, title: s => WORKS[Math.abs(Math.floor(s || 0)) % WORKS.length][0], works: WORKS.length,
  sculpture: k => make(SCULPT, 'sculpture', k), trinket: s => make(TRINK, 'trinket', s), vase, mats: M, env,
  wallTex: once(() => tex(wallC(), true)), floorTex: once(() => tex(floorC(), true)), rugTex: once(() => tex(rugC(), true))
};
})();
