window.MH = window.MH || {};
{
  // The museum: static architecture is written into a handful of merged buffers (one per material),
  // so a whole level costs only a few draw calls. Moving parts are separate small objects.
  const V3 = THREE.Vector3, PI = Math.PI;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const isWall = c => c === '#' || c === 'f';
  const at = (W, x, z) => (W.R[z] && W.R[z][x]) || '#';
  const hash = (a, b, c) => { let h = (a * 374761393 + b * 668265263 + (c || 0) * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const DOOR_H = 2.35, tall = W => W.L && W.L.tall || MH.WALL;

  // ---------- fast lookup used for camera collision ----------
  const grids = new WeakMap();
  function grid(W) {
    let g = grids.get(W); if (g) return g;
    g = { y: new Float32Array(W.w * W.h), kind: new Uint8Array(W.w * W.h), art: [] }; // kind 0 open, 1 wall, 2 column, 3 sculpture, 4 door, 5 glass, 6 van or truck
    const M = W.L && W.L.main ? W.L : null; let n = 0;
    for (let z = 0; z < W.h; z++) for (let x = 0; x < W.w; x++) {
      const c = at(W, x, z), i = z * W.w + x;
      if (isWall(c)) { g.kind[i] = 1; continue; }
      g.y[i] = MH.core.floorY(W, x + .5, z + .5);
      if (c === 'D') g.kind[i] = 4;
      if (c === 'G') g.kind[i] = 5; if (c === 'V' || c === 'T') g.kind[i] = 6;
      if (c === 'C' && M) g.kind[i] = M.theme === 'louvre' || (M.props || []).some(p => p.k === 'statue' && p.x === x && p.z === z) ? 3 : 2;
      else if (c === 'C') {
        // open on every side: every other such tile carries a big sculpture in place of a column
        let open = true;
        for (const [dx, dz] of DIRS) if (isWall(at(W, x + dx, z + dz))) open = false;
        if (open && n++ % 2 === 0 && g.art.length < 3) { g.kind[i] = 3; g.art.push([x, z]); } else g.kind[i] = 2;
      }
    }
    if (M) { // what is overhead: a roof kind for every tile, its height, and lintels over the doorways
      const L = (M.theme === 'louvre'), H = tall(W), N = W.w * W.h; g.roof = Array(N).fill(L ? 'flat' : 'arch'); g.ceil = new Float32Array(N).fill(H); g.lint = new Uint8Array(N); const inside = new Uint8Array(N);
      for (const [x0, z0, x1, z1, k, h] of M.roof || []) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const i = z * W.w + x; g.roof[i] = k; g.ceil[i] = h || H; inside[i] = 1; }
      const span = (x, z, dx, dz) => { let n = 1; for (const s of [-1, 1]) for (let k = 1; ; k++) { if (isWall(at(W, x + dx * k * s, z + dz * k * s))) break; if (++n > 3) return n; } return n; };
      for (let z = 0; z < W.h; z++) for (let x = 0; x < W.w; x++) { const i = z * W.w + x; if (inside[i] || isWall(at(W, x, z)) || (span(x, z, 1, 0) < 4) === (span(x, z, 0, 1) < 4)) continue; const s = W.S[z] && W.S[z][x]; g.lint[i] = 1; g.ceil[i] = Math.min(H, (s ? Math.max(s.y0, s.y1) : g.y[i]) + 2.7); }
    }
    grids.set(W, g); return g;
  }
  function blocks(W, x, y, z) {
    const H = tall(W); if (y > H) return false;
    const tx = Math.floor(x), tz = Math.floor(z);
    if (tx < 0 || tz < 0 || tx >= W.w || tz >= W.h) return true;
    const g = grid(W), i = tz * W.w + tx, k = g.kind[i];
    if (k === 1) return true;
    const st = W.S[tz] && W.S[tz][tx];
    if (y < (st ? MH.core.floorY(W, x, z) : g.y[i]) + .02) return true;
    if (g.ceil && y > g.ceil[i] - .12 && g.roof[i] !== 'open') return true;
    if (k === 0 || k === 5) return false; // glass never stops the camera
    if (k === 6) return y < g.y[i] + 2.3;
    const dx = x - tx - .5, dz = z - tz - .5, r = dx * dx + dz * dz;
    if (k === 2) return r < .13;
    if (k === 3) return r < .3 && y < g.y[i] + 2.5;
    if (y > g.y[i] + DOOR_H) return true;
    const d = W.doors.find(d => Math.floor(d.x) === tx && Math.floor(d.z) === tz);
    return !!d && !d.open && Math.abs(d.axis === 'x' ? dz : dx) < .14;
  }

  // ---------- canvases ----------
  const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d', { willReadFrequently: true }), w, h); return c; }; // kept in plain memory: phones wipe pictures that live on the graphics chip when you switch apps, and the walls came back black
  const tex = (c, srgb) => { const t = new THREE.CanvasTexture(c); if (srgb) t.encoding = THREE.sRGBEncoding; return t; };
  const radial = (g, x, y, r, stops) => { const q = g.createRadialGradient(x, y, 0, x, y, r); stops.forEach(([o, c]) => q.addColorStop(o, c)); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
  const glowCanvas = () => canvas(128, 128, g => radial(g, 64, 64, 64, [[0, 'rgba(255,255,255,1)'], [.25, 'rgba(255,255,255,.55)'], [.6, 'rgba(255,255,255,.14)'], [1, 'rgba(255,255,255,0)']]));
  // left half: a strip that fades from u=0 to u=.5; right half: a round soft blob
  const shadeCanvas = () => canvas(256, 128, g => {
    const q = g.createLinearGradient(0, 0, 124, 0); q.addColorStop(0, 'rgba(60,14,30,.5)'); q.addColorStop(.4, 'rgba(60,14,30,.17)'); q.addColorStop(1, 'rgba(60,14,30,0)');
    g.fillStyle = q; g.fillRect(0, 0, 128, 128);
    radial(g, 192, 64, 62, [[0, 'rgba(60,14,30,.62)'], [.55, 'rgba(60,14,30,.42)'], [1, 'rgba(60,14,30,0)']]);
  });
  const starCanvas = () => canvas(64, 64, g => {
    radial(g, 32, 32, 32, [[0, 'rgba(255,255,255,.5)'], [.3, 'rgba(255,255,255,.1)'], [1, 'rgba(255,255,255,0)']]);
    g.fillStyle = '#fff'; g.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * PI / 4, r = i % 2 ? 4 : 30; g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); }
    g.fill();
  });
  const moonCanvas = () => canvas(512, 512, g => {
    radial(g, 256, 256, 256, [[0, 'rgba(255,226,196,.75)'], [.55, 'rgba(255,205,180,.34)'], [1, 'rgba(255,190,180,0)']]);
    g.fillStyle = '#fff4dd'; g.beginPath(); g.arc(256, 256, 148, 0, PI * 2); g.fill();
    g.save(); g.clip(); g.fillStyle = 'rgba(236,196,170,.5)';
    for (const [x, y, r] of [[205, 205, 38], [300, 180, 22], [318, 290, 46], [230, 320, 27], [168, 278, 17], [262, 246, 13], [350, 225, 14], [280, 366, 16]]) { g.beginPath(); g.ellipse(x, y, r, r * .9, .3, 0, PI * 2); g.fill(); }
    g.fillStyle = 'rgba(214,150,140,.3)'; g.beginPath(); g.arc(256, 256, 170, 0, PI * 2); g.arc(222, 226, 158, 0, PI * 2, true); g.fill(); g.restore();
  });
  // four cloth designs side by side: crescent and dots, feather, waves, chevrons
  const bannerCanvas = () => canvas(1024, 640, (g, w, h) => {
    const bg = ['#1f8f8a', '#6d1f45', '#f4d9b8', '#d2553f'], fg = ['#fbeee3', '#f0b95a', '#1f8f8a', '#fbeee3'];
    for (let i = 0; i < 4; i++) {
      g.save(); g.translate(i * 256, 0); g.beginPath(); g.rect(2, 0, 252, h); g.clip();
      g.fillStyle = bg[i]; g.fillRect(0, 0, 256, h);
      g.strokeStyle = fg[i]; g.lineWidth = 9; g.strokeRect(24, -20, 208, h - 40); g.fillStyle = fg[i];
      if (i === 0) {
        g.beginPath(); g.arc(128, 230, 66, 0, PI * 2); g.fill(); g.fillStyle = bg[i]; g.beginPath(); g.arc(156, 212, 56, 0, PI * 2); g.fill();
        g.fillStyle = fg[i]; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(128, 350 + k * 42, 13 - k * 2, 0, PI * 2); g.fill(); }
      } else if (i === 1) {
        g.beginPath(); g.moveTo(128, 90); g.bezierCurveTo(222, 210, 198, 350, 128, 430); g.bezierCurveTo(58, 350, 34, 210, 128, 90); g.fill();
        g.strokeStyle = bg[i]; g.lineWidth = 7; g.beginPath(); g.moveTo(128, 130); g.lineTo(128, 520);
        for (let k = 0; k < 5; k++) { g.moveTo(128, 230 + k * 40); g.lineTo(82, 190 + k * 40); g.moveTo(128, 230 + k * 40); g.lineTo(174, 190 + k * 40); } g.stroke();
        g.strokeStyle = fg[i]; g.beginPath(); g.moveTo(128, 428); g.lineTo(128, 530); g.stroke();
      } else if (i === 2) {
        g.lineWidth = 20; for (let k = 0; k < 6; k++) { g.strokeStyle = k % 2 ? '#e2705c' : fg[i]; g.beginPath(); g.moveTo(24, 120 + k * 72); for (let x = 24; x <= 232; x += 4) g.lineTo(x, 120 + k * 72 + Math.sin((x - 24) / 208 * PI * 4) * 20); g.stroke(); }
      } else for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(52, 110 + k * 72); g.lineTo(128, 166 + k * 72); g.lineTo(204, 110 + k * 72); g.lineTo(204, 138 + k * 72); g.lineTo(128, 194 + k * 72); g.lineTo(52, 138 + k * 72); g.fill(); }
      g.restore();
    }
  });

  // the coral wall pattern divided by its base colour, so that vertex colours can tint it for each room
  let pale = null;
  function paleWall() {
    if (pale) return pale;
    const src = MH.art.wallTex().image; return pale = canvas(src.width, src.height, (g, w, h) => {
      g.drawImage(src, 0, 0); const d = g.getImageData(0, 0, w, h), a = d.data; for (let i = 0; i < a.length; i += 4) { a[i] = a[i] / 226 * 235; a[i + 1] = a[i + 1] / 112 * 235; a[i + 2] = a[i + 2] / 92 * 235; } g.putImageData(d, 0, 0);
    });
  }

  // ---------- the two big museums: palettes ----------
  const SWAP = { '#8e3446': '#5b3a2a', '#c98a55': '#cbb89a', '#2fa7a0': '#8f2a36', '#a9603c': '#6b4a34', '#175f5e': '#3b4460', '#2f9d96': '#8d97b4', '#e2705c': '#b98f3f', '#f6cbb5': '#e8dcc2', '#e98773': '#e6d9bf', '#1f7f7c': '#3b4460', '#4a1730': '#3a2a26' };
  // upper wall, lower wall, panels, skirting; w wall surface, f floor surface, t floor tint, plain: no panels below, d: what hangs between the paintings
  const sty = (c, o) => Object.assign(c, o), STYLES = {
    facade: sty(['#ead9b4', '#dcc9a0', '#f2e6c8', '#a8946c'], { w: 'stone', f: 'slab', t: '#cfc3aa', plain: 1, d: 'window' }),
    marly: sty(['#f1ece1', '#e4dccb', '#fbf7ee', '#b5aa98'], { w: 'stone', f: 'slab', t: '#e6dfd0', plain: 1, d: 'niche' }),
    galerie: sty(['#a4564c', '#ead9b8', '#f5ead0', '#5a3a2c'], { w: 'damask', f: 'herring', d: 'sconce' }),
    apollon: sty(['#dcb765', '#f3e6c6', '#d9a13a', '#7a5a2a'], { w: 'damask', f: 'herring', d: 'mirror' }),
    etats: sty(['#2e3f70', '#26345e', '#3a4c82', '#161f3e'], { w: 'damask', f: 'herring', t: '#d8c4ac', d: 'sconce' }),
    rouge: sty(['#a5303a', '#7c222c', '#94303a', '#3a1a1c'], { w: 'damask', f: 'herring', d: 'sconce' }),
    stone: sty(['#e2d6bf', '#d3c5a9', '#ebe1cd', '#9a8c74'], { w: 'stone', f: 'slab', t: '#e2d8c4', plain: 1, d: 'win' }),
    crimson: sty(['#b02234', '#f1e2bd', '#e0b052', '#6e1622'], { w: 'damask', f: 'herring', d: 'mirror' }),
    sage: sty(['#8fa58c', '#efe6d2', '#fbf5e6', '#5a6a55'], { w: 'damask', f: 'herring', d: 'win' }),
    tile: sty(['#d9ebe8', '#9accc7', '#bfe0dc', '#5a8f8f'], { w: 'tiles', f: 'check', plain: 1, d: 'sink' }),
    caryatid: sty(['#ddd0b8', '#cbbc9f', '#e8ddc6', '#8d7f69'], { w: 'stone', f: 'check', plain: 1, d: 'win' }),
    moat: sty(['#a08f74', '#8a7a62', '#a3957e', '#5f5344'], { w: 'stone', f: 'slab', t: '#a39782', plain: 1, d: 'torch' }),
    crypt: sty(['#dcb878', '#c99f60', '#e4c48a', '#8a6a3c'], { w: 'glyph', f: 'slab', t: '#d9bd8c', plain: 1, d: 'torch' }),
    security: sty(['#5d7391', '#46587a', '#7d93b0', '#2b3650'], { w: 'paint', f: 'slab', t: '#9aa3b8', plain: 1, d: 'board' }),
    jail: sty(['#8f98a3', '#747d8b', '#a5adb6', '#4d5564'], { w: 'stone', f: 'slab', t: '#a4a7ac', plain: 1, d: 'none' }),
    cellar: sty(['#7f8791', '#5d6570', '#8d959f', '#3c434d'], { w: 'stone', f: 'slab', t: '#8b8f96', plain: 1, d: 'none' }),
    street: sty(['#f0b7a0', '#e2705c', '#ee8873', '#8e3446'], { w: 'stone', f: 'slab', t: '#b9a9a4', plain: 1, d: 'window' })
  };
  const PIC = [[.92, 1.2], [2.95, 1.75], [2.6, 1.85], [2.7, 1.8], [1.9, 1.35], [1.02, 1.32]]; // width and height of the bunny old masters

  function build(W) {
    const H = tall(W), M = W.L && W.L.main ? W.L : null, day = !!M && W.time === 'day', LV = !!M && M.theme === 'louvre', GK = day ? .3 : 1, G = grid(W), group = new THREE.Group(), trash = [], keep = o => (trash.push(o), o);
    const lin = {}, C = hex => lin[hex] || (lin[hex] = MH.col(LV && SWAP[hex] || hex));
    const inkC = '#5b1a33', cream = '#fbeee3', teal = '#2fa7a0', wood = '#a9603c';
    const floorOf = (x, z) => G.y[z * W.w + x], stairOf = (x, z) => W.S[z] && W.S[z][x];
    const add = (o, x, y, z) => { if (x !== undefined) o.position.set(x, y, z); group.add(o); return o; };
    // the big maps are cut into squares of CS tiles; a square that cannot be seen from where the player stands is not drawn
    const CS = 8, CW = Math.ceil(W.w / CS), cells = M ? Array.from({ length: CW * Math.ceil(W.h / CS) }, () => { const g = new THREE.Group(); g.matrixAutoUpdate = false; group.add(g); return g; }) : null;
    const cellOf = (x, z) => Math.max(0, Math.min(CW - 1, Math.floor(x / CS))) + CW * Math.max(0, Math.min(cells.length / CW - 1, Math.floor(z / CS)));
    const put = (o, x, y, z) => { if (!M) return add(o, x, y, z); o.position.set(x, y, z); cells[cellOf(x, z)].add(o); small.push({ o, x, z, on: true, r: o.isMesh ? 34 : 21 }); return o; };
    const small = []; // single things on the big maps: beyond r metres they are too small to matter and are skipped
    const roofAt = (x, z) => G.roof ? G.roof[Math.floor(z) * W.w + Math.floor(x)] : '';
    const lamps = [], light = (x, z, r, hex, k) => { if (M) lamps.push([x, z, r, C(hex), k]); };

    // ---------- merged buffers ----------
    const bufs = {};
    const buf = k => bufs[k] || (bufs[k] = { p: [], n: [], u: [], c: [] });
    const _a = new V3(), _b = new V3(), _n = new V3(), _m = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _s = new V3(), _t = new V3();
    // one quad; col is a Color or four Colors, uv is eight numbers or absent (then taken from world position)
    function quad(k, a, b, c, d, col, uv, out) {
      const B = buf(k);
      _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); _b.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]); _n.crossVectors(_a, _b);
      if (_n.lengthSq() < 1e-12) { _a.set(c[0] - b[0], c[1] - b[1], c[2] - b[2]); _b.set(d[0] - b[0], d[1] - b[1], d[2] - b[2]); _n.crossVectors(_a, _b); if (_n.lengthSq() < 1e-12) return; }
      _n.normalize();
      let P = [a, b, c, d], I = [0, 1, 2, 0, 2, 3];
      if (out && _n.x * out[0] + _n.y * out[1] + _n.z * out[2] < 0) { I = [0, 2, 1, 0, 3, 2]; _n.negate(); }
      for (const i of I) {
        const p = P[i], cc = col.length ? col[i] : col;
        B.p.push(p[0], p[1], p[2]); B.n.push(_n.x, _n.y, _n.z); B.c.push(cc.r, cc.g, cc.b);
        if (uv) B.u.push(uv[i * 2], uv[i * 2 + 1]);
        else if (Math.abs(_n.y) > .6) B.u.push(p[0], p[2]); else B.u.push(Math.abs(_n.x) > Math.abs(_n.z) ? p[2] : p[0], p[1]);
      }
    }
    // six-sided solid from its bottom ring and top ring of four points each
    function solid(k, lo, hi, col, skipBottom) {
      let cx = 0, cy = 0, cz = 0; for (const p of lo.concat(hi)) { cx += p[0] / 8; cy += p[1] / 8; cz += p[2] / 8; }
      const f = (a, b, c, d) => quad(k, a, b, c, d, col, null, [(a[0] + b[0] + c[0] + d[0]) / 4 - cx, (a[1] + b[1] + c[1] + d[1]) / 4 - cy, (a[2] + b[2] + c[2] + d[2]) / 4 - cz]);
      f(hi[0], hi[1], hi[2], hi[3]); if (!skipBottom) f(lo[0], lo[1], lo[2], lo[3]);
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; f(lo[i], lo[j], hi[j], hi[i]); }
    }
    const box = (k, x0, y0, z0, x1, y1, z1, col, noBottom) => solid(k, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], col, noBottom);
    const cbox = (k, x, y, z, sx, sy, sz, col) => box(k, x - sx / 2, y, z - sz / 2, x + sx / 2, y + sy, z + sz / 2, col);
    // a moulding along a wall line A to B, standing out from d0 to d1 along the normal, sheared if the ends differ in height
    const mould = (k, s, d0, d1, h0, h1, col, ext) => {
      const e = ext || 0, L = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1; if (M && L > 5) { const n = Math.ceil(L / 4), at = t => [s.ax + (s.bx - s.ax) * t, s.az + (s.bz - s.az) * t, s.ya + (s.yb - s.ya) * t]; for (let i = 0; i < n; i++) { const p = at(i / n), q = at((i + 1) / n); mould(k, { ...s, ax: p[0], az: p[1], ya: p[2], bx: q[0], bz: q[1], yb: q[2] }, d0, d1, h0, h1, col, i && i < n - 1 ? 0 : e); } return; }
      const ux = (s.bx - s.ax) / L * e, uz = (s.bz - s.az) / L * e;
      const ring = h => [[s.ax - ux + s.nx * d0, s.ya + h, s.az - uz + s.nz * d0], [s.bx + ux + s.nx * d0, s.yb + h, s.bz + uz + s.nz * d0], [s.bx + ux + s.nx * d1, s.yb + h, s.bz + uz + s.nz * d1], [s.ax - ux + s.nx * d1, s.ya + h, s.az - uz + s.nz * d1]];
      solid(k, ring(h0), ring(h1), col);
    };
    const geos = {};
    const G3 = (id, f) => geos[id] || (geos[id] = keep(f()));
    function geo(k, g, col, x, y, z, sx, sy, sz, rx, ry, rz) {
      _m.compose(_t.set(x, y, z), _q.setFromEuler(_e.set(rx || 0, ry || 0, rz || 0)), _s.set(sx, sy === undefined ? sx : sy, sz === undefined ? sx : sz));
      const B = buf(k), src = g.index ? g.toNonIndexed() : g, p = src.attributes.position, n = src.attributes.normal, u = src.attributes.uv, nm = new THREE.Matrix3().getNormalMatrix(_m);
      for (let i = 0; i < p.count; i++) {
        _a.fromBufferAttribute(p, i).applyMatrix4(_m); _b.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
        B.p.push(_a.x, _a.y, _a.z); B.n.push(_b.x, _b.y, _b.z); B.u.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); B.c.push(col.r, col.g, col.b);
      }
    }
    const cyl = n => { if (M) n = Math.max(8, Math.round(n * .6)); return G3('cyl' + n, () => new THREE.CylinderGeometry(1, 1, 1, n)); };
    const ball = () => G3('ball', () => M ? new THREE.SphereGeometry(1, 10, 7) : new THREE.SphereGeometry(1, 14, 10));
    const b1 = () => G3('b1', () => new THREE.BoxGeometry(1, 1, 1)), cone = () => G3('cone', () => new THREE.CylinderGeometry(1, .5, 1, 10)), drop = () => G3('drop', () => new THREE.OctahedronGeometry(1, 0)), pipe = () => G3('pipe', () => new THREE.CylinderGeometry(1, 1, 1, 18, 1, true));
    const ring = () => G3('ring', () => M ? new THREE.TorusGeometry(1, .16, 5, 18) : new THREE.TorusGeometry(1, .16, 8, 24));
    // additive glow card facing (nx,ny,nz), centred at x,y,z
    const glowCard = (x, y, z, nx, nz, w, h, col) => { const tx = -nz * w / 2, tz = nx * w / 2; quad('glow', [x - tx, y - h / 2, z - tz], [x + tx, y - h / 2, z + tz], [x + tx, y + h / 2, z + tz], [x - tx, y + h / 2, z - tz], col, [0, 0, 1, 0, 1, 1, 0, 1], [nx, 0, nz]); };
    const floorCard = (k, x, y, z, w, d, col, uv) => quad(k, [x - w / 2, y, z - d / 2], [x + w / 2, y, z - d / 2], [x + w / 2, y, z + d / 2], [x - w / 2, y, z + d / 2], col, uv || [0, 0, 1, 0, 1, 1, 0, 1], [0, 1, 0]);
    const blob = (x, y, z, w, d) => floorCard('shade', x, y + .016, z, w, d === undefined ? w : d, C('#ffffff'), [.51, .02, .99, .02, .99, .98, .51, .98]);

    // ---------- rooms (flood fill, one-tile gaps between walls count as doorways) ----------
    const zone = new Int16Array(W.w * W.h).fill(-1);
    const span = (x, z, dx, dz) => { let n = 1; for (const s of [-1, 1]) for (let k = 1; ; k++) { if (isWall(at(W, x + dx * k * s, z + dz * k * s))) break; if (++n > 3) return n; } return n; };
    const gap = (x, z) => span(x, z, 1, 0) < 4 !== span(x, z, 0, 1) < 4; // a doorway up to three tiles wide
    let zones = 0;
    for (let z = 0; z < W.h; z++) for (let x = 0; x < W.w; x++) {
      if (isWall(at(W, x, z)) || gap(x, z) || zone[z * W.w + x] >= 0) continue;
      const st = [[x, z]]; zone[z * W.w + x] = zones;
      while (st.length) { const [a, b] = st.pop(); for (const [dx, dz] of DIRS) { const i = (b + dz) * W.w + a + dx; if (!isWall(at(W, a + dx, b + dz)) && !gap(a + dx, b + dz) && zone[i] < 0) { zone[i] = zones; st.push([a + dx, b + dz]); } } }
      zones++;
    }
    const zoneOf = (x, z) => { let v = zone[z * W.w + x]; if (v >= 0) return v; for (const [dx, dz] of DIRS) if (!isWall(at(W, x + dx, z + dz))) { v = zone[(z + dz) * W.w + x + dx]; if (v >= 0) return v; } return 0; };
    // upper wall, lower wall, raised panels, skirting
    const LOOKS = [['#e2705c', '#fbe6d6', '#fff6ec', '#8e3446'], ['#fbeadb', '#e2705c', '#ee8873', '#8e3446'], ['#f2b79c', '#fbeee3', '#fffaf2', '#1f7f7c'], ['#fbeadb', '#3aa39c', '#55b8b0', '#175f5e']];
    const lookOf = (x, z) => {
      if (!M) return LOOKS[zoneOf(x, z) % LOOKS.length];
      const near = (x, z) => { for (const r of M.looks || []) if (x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]) return STYLES[r[4]]; return null; };
      return near(x, z) || (LV ? near(x, z + 1) || near(x, z - 1) || near(x + 1, z) || near(x - 1, z) || near(x, z - 2) || near(x, z + 2) || STYLES.stone : LOOKS[zoneOf(x, z) % LOOKS.length]);
    };

    // ---------- floors ----------
    const rug = c => c === ',', rampAt = (s, t) => s.y0 + (s.y1 - s.y0) * t;
    // height of the floor of tile (x,z) at a point on its border
    function yAt(x, z, px, pz) {
      const s = stairOf(x, z); if (!s) return floorOf(x, z);
      return rampAt(s, Math.max(0, Math.min(1, s.dir === 'r' ? px - x : s.dir === 'l' ? x + 1 - px : s.dir === 'u' ? z + 1 - pz : pz - z)));
    }
    const white = C('#ffffff');
    for (let z = 0; z < W.h; z++) for (let x = 0; x < W.w; x++) {
      const c = at(W, x, z); if (isWall(c)) continue;
      const s = stairOf(x, z), y = floorOf(x, z);
      if (s) { steps(x, z, s); }
      else {
        const L = M && lookOf(x, z); quad(L && L.f || 'floor', [x, y, z], [x + 1, y, z], [x + 1, y, z + 1], [x, y, z + 1], L && L.t ? C(L.t) : white, null, [0, 1, 0]);
      }
      // edges: faces of raised floors, railings, soft contact shade beside walls
      DIRS.forEach(([dx, dz]) => {
        const nx = x + dx, nz = z + dz, cN = at(W, nx, nz);
        const ex = x + .5 + dx * .5, ez = z + .5 + dz * .5, ax = ex - dz * .5, az = ez + dx * .5, bx = ex + dz * .5, bz = ez - dx * .5; // ends of the shared border
        const ya = yAt(x, z, ax, az), yb = yAt(x, z, bx, bz);
        if (isWall(cN)) {
          if (!s) quad('shade', [ax, y + .015, az], [bx, y + .015, bz], [bx - dx * .55, y + .015, bz - dz * .55], [ax - dx * .55, y + .015, az - dz * .55], white, [.01, 0, .01, 1, .47, 1, .47, 0], [0, 1, 0]);
          return;
        }
        const oa = yAt(nx, nz, ax, az), ob = yAt(nx, nz, bx, bz), seg = { ax, az, bx, bz, nx: dx, nz: dz, ya, yb };
        if (!s && stairOf(nx, nz) && oa > y - .05 && ob > y - .05) { mould('paint', seg, -.3, .025, -.14, .003, C('#c98a55')); mould('brass', seg, .0, .03, -.02, .012, white); } // top step
        if (!s && (oa < y - .02 || ob < y - .02)) {
          const lo = Math.min(oa, ob), L = lookOf(x, z);
          quad(L.w === 'stone' ? 'stone' : 'paint', [ax, lo, az], [bx, lo, bz], [bx, y, bz], [ax, y, az], C(L[1]), null, [dx, 0, dz]);
          mould('paint', seg, -.02, .055, -.13, .004, C(wood)); mould('paint', seg, 0, .03, -.19, -.13, C(cream));
          if (!stairOf(nx, nz)) {
            mould('paint', { ...seg, ya: lo, yb: lo }, 0, .04, 0, .16, C(L[3]));
            const t = .16; mould('paint', { ax: ax + (bx - ax) * t, az: az + (bz - az) * t, bx: bx - (bx - ax) * t, bz: bz - (bz - az) * t, nx: dx, nz: dz, ya: lo, yb: lo }, 0, .025, .28, y - lo - .3, C(L[2]));
            quad('shade', [ax, lo + .015, az], [bx, lo + .015, bz], [bx + dx * .5, lo + .015, bz + dz * .5], [ax + dx * .5, lo + .015, az + dz * .5], white, [.01, 0, .01, 1, .47, 1, .47, 0], [0, 1, 0]);
          }
        }
        if (MH.core.edgeBlocked(W, x, z, dx, dz) && ya + yb > oa + ob + .02) railing(seg);
      });
    }
    // carpets: the rug picture is a square with a border, repeated along the long side
    const laid = new Set();
    for (let z = 0; z < W.h; z++) for (let x = 0; x < W.w; x++) {
      if (!rug(at(W, x, z)) || laid.has(z * W.w + x)) continue;
      const y = floorOf(x, z), st = [[x, z]]; let x0 = x, x1 = x, z0 = z, z1 = z; laid.add(z * W.w + x);
      while (st.length) { const [a, b] = st.pop(); x0 = Math.min(x0, a); x1 = Math.max(x1, a); z0 = Math.min(z0, b); z1 = Math.max(z1, b); for (const [dx, dz] of DIRS) { const i = (b + dz) * W.w + a + dx; if (rug(at(W, a + dx, b + dz)) && !laid.has(i) && floorOf(a + dx, b + dz) === y) { laid.add(i); st.push([a + dx, b + dz]); } } }
      const w = x1 - x0 + 1, d = z1 - z0 + 1, nx = Math.max(1, Math.round(w / d)), nz = Math.max(1, Math.round(d / w)), e = .08;
      for (let b = z0; b <= z1; b++) for (let a = x0; a <= x1; a++) {
        const c = at(W, a, b); if (isWall(c) || c === '.' || stairOf(a, b) || floorOf(a, b) !== y) continue;
        const U = v => (v - x0 - e) / (w - e * 2) * nx, V = v => (v - z0 - e) / (d - e * 2) * nz, p0 = Math.max(a, x0 + e), p1 = Math.min(a + 1, x1 + 1 - e), q0 = Math.max(b, z0 + e), q1 = Math.min(b + 1, z1 + 1 - e);
        quad('rug', [p0, y + .012, q0], [p1, y + .012, q0], [p1, y + .012, q1], [p0, y + .012, q1], white, [U(p0), V(q0), U(p1), V(q0), U(p1), V(q1), U(p0), V(q1)], [0, 1, 0]);
      }
    }
    function steps(x, z, s) {
      const n = Math.max(2, Math.round(Math.abs(s.y1 - s.y0) / .15)), dx = s.dir === 'r' ? 1 : s.dir === 'l' ? -1 : 0, dz = s.dir === 'd' ? 1 : s.dir === 'u' ? -1 : 0;
      const sx = -dz, sz = dx, cx = x + .5, cz = z + .5, side = m => !!stairOf(x + sx * m, z + sz * m);
      const P = (t, w, y) => [cx + dx * (t - .5) + sx * w, y, cz + dz * (t - .5) + sz * w];
      const slab = (k, t0, t1, w0, w1, y0, y1, col) => solid(k, [P(t0, w0, y0), P(t1, w0, y0), P(t1, w1, y0), P(t0, w1, y0)], [P(t0, w0, y1), P(t1, w0, y1), P(t1, w1, y1), P(t0, w1, y1)], col, true);
      for (let i = 0; i < n; i++) {
        const t0 = i / n, t1 = (i + 1) / n, top = rampAt(s, (i + .5) / n), w0 = side(-1) ? -.5 : -.34, w1 = side(1) ? .5 : .34;
        slab('paint', t0, t1, -.5, .5, Math.min(0, s.y0, s.y1), top - .045, C(cream)); slab('paint', t0 - .025, t1, -.5, .5, top - .045, top, C('#c98a55'));
        slab('paint', t0 - .034, t1, w0, w1, top - .054, top + .008, C(teal));
        slab('brass', t1 - .03, t1, w0, w1, top, top + .025, white);
      }
    }
    function railing(s) {
      const i = .05, q = { ...s, ax: s.ax - s.nx * i, bx: s.bx - s.nx * i, az: s.az - s.nz * i, bz: s.bz - s.nz * i };
      const w = .018;
      const p = (t, h) => [q.ax + (q.bx - q.ax) * t, q.ya + (q.yb - q.ya) * t + h, q.az + (q.bz - q.az) * t];
      quad('glass', p(.04, .1), p(.96, .1), p(.96, .74), p(.04, .74), C('#8fe6df'), [0, 0, 1, 0, 1, 1, 0, 1]);
      mould('glassEdge', q, -w, w, .725, .75, white); mould('paint', q, -.045, .045, 0, .1, C(cream));
      mould('brass', q, -.045, .045, .8, .885, white, .045); mould('brass', q, -.02, .02, .75, .8, white);
      for (const [px, py, pz] of [[q.ax, q.ya, q.az], [q.bx, q.yb, q.bz]]) { cbox('brass', px, py, pz, .075, .86, .075, white); geo('brass', ball(), white, px, py + .915, pz, .062); }
    }

    // ---------- walls ----------
    const lootAt = {}; for (const l of W.loot) if (l.k === 'f') lootAt[Math.floor(l.x - (l.nx || 0) * .02) + ',' + Math.floor(l.z - (l.nz || 0) * .02)] = l;
    // the street has a low wall towards the town, everything else is as tall as the building
    const lowEdge = (x, z) => !!M && (x === 0 || z === 0 || x === W.w - 1 || z === W.h - 1) && DIRS.some(([a, b]) => x + a >= 0 && z + b >= 0 && x + a < W.w && z + b < W.h && !isWall(at(W, x + a, z + b)) && roofAt(x + a, z + b) === 'open');
    const shadeOf = (hex, k) => { const c = C(hex).clone(); return c.multiplyScalar(k); };
    for (let z = 0; z < W.h; z++) for (let x = 0; x < W.w; x++) if (isWall(at(W, x, z))) {
      if (!LV && !lowEdge(x, z)) quad('paint', [x, H + .004, z], [x + 1, H + .004, z], [x + 1, H + .004, z + 1], [x, H + .004, z + 1], C('#f0cdb4'), null, [0, 1, 0]);
      if (!LV && !(M && (x > 21 && z > 33 || z > 33))) for (const [dx, dz] of DIRS) if (x + dx < 0 || z + dz < 0 || x + dx >= W.w || z + dz >= W.h) { // outside of the building
        const ex = x + .5 + dx * .5, ez = z + .5 + dz * .5;
        quad('paint', [ex - dz * .5, -.6, ez - dx * .5], [ex + dz * .5, -.6, ez + dx * .5], [ex + dz * .5, H, ez + dx * .5], [ex - dz * .5, H, ez - dx * .5], C('#8f4152'), null, [dx, 0, dz]);
      }
    }
    // the wall behind a cubicle has an alcove for the toilet, so it is built by cubicle() and left out of the runs
    const WC = (M && M.wc || []).map((s, i) => ({ i, x: s.x + .5, z: s.z + .5, dx: s.dx, dz: s.dz, w: s.w || 1, d: s.d || 1 })), alcove = new Set();
    for (const s of WC) for (let k = .5; k < s.w; k++) alcove.add([Math.floor(s.x - s.dx * (s.d / 2 + .5) - s.dz * (k - s.w / 2)), Math.floor(s.z - s.dz * (s.d / 2 + .5) + s.dx * (k - s.w / 2)), s.dx, s.dz].join());
    // straight runs of wall seen from one side at one floor height
    function allRuns() {
    for (const [dx, dz] of DIRS) {
      const along = dx ? W.h : W.w, across = dx ? W.w : W.h;
      for (let a = 0; a < across; a++) {
        let run = null;
        const end = () => { if (run) wallRun(run); run = null; };
        for (let b = 0; b <= along; b++) {
          const x = dx ? a : b, z = dx ? b : a, fx = x + dx, fz = z + dz;
          if (b === along || !isWall(at(W, x, z)) || fx < 0 || fz < 0 || fx >= W.w || fz >= W.h || isWall(at(W, fx, fz))) { end(); continue; }
          if (alcove.has([x, z, dx, dz].join())) { end(); continue; }
          const st = stairOf(fx, fz), y = floorOf(fx, fz), look = lookOf(fx, fz);
          const ex = x + .5 + dx * .5, ez = z + .5 + dz * .5;
          const s = dx ? { ax: ex, az: z, bx: ex, bz: z + 1 } : { ax: x, az: ez, bx: x + 1, bz: ez };
          s.nx = dx; s.nz = dz;
          if (M && lowEdge(x, z)) { end(); s.ya = s.yb = y; lowWall(s, x, z); continue; }
          if (st) { end(); s.ya = yAt(fx, fz, s.ax, s.az); s.yb = yAt(fx, fz, s.bx, s.bz); wallFace(s, look, false); continue; }
          if (run && (run.ya !== y || run.look !== look)) end();
          if (!run) run = { ...s, ya: y, yb: y, look, tiles: [] };
          run.bx = s.bx; run.bz = s.bz; run.tiles.push([x, z, fx, fz]);
        }
      }
    }
    }
    function wallFace(s, L, flat) {
      if (M && L.w) return bareFace(s, L, flat);
      if (M && flat && Math.hypot(s.bx - s.ax, s.bz - s.az) > 5) { const len = Math.hypot(s.bx - s.ax, s.bz - s.az), n = Math.ceil(len / 4); for (let i = 0; i < n; i++) wallFace({ ...s, ax: s.ax + (s.bx - s.ax) * i / n, az: s.az + (s.bz - s.az) * i / n, bx: s.ax + (s.bx - s.ax) * (i + 1) / n, bz: s.az + (s.bz - s.az) * (i + 1) / n }, L, flat); return; }
      const d = .8, up = C(L[0]), upLo = shadeOf(L[0], .84), lo = C(L[1]), loD = shadeOf(L[1], .72), low = Math.min(s.ya, s.yb), out = [s.nx, 0, s.nz];
      const A = h => [s.ax, h, s.az], B = h => [s.bx, h, s.bz];
      const loTop = flat ? s.ya + d : 0;
      if (flat) quad('wall', A(low), B(low), B(loTop), A(loTop), [loD, loD, lo, lo], null, out);
      else quad('wall', A(low - .2), B(low - .2), B(s.yb + d), A(s.ya + d), [loD, loD, lo, lo], null, out);
      const mid = Math.max(s.ya, s.yb) + d + .5;
      quad('wall', A(s.ya + d), B(s.yb + d), B(mid), A(mid), [upLo, upLo, up, up], null, out); quad('wall', A(mid), B(mid), B(H), A(H), [up, up, upLo, upLo], null, out);
      const e = flat ? .001 : 0;
      mould('paint', s, 0, .075, 0, .2, C(L[3]), .07 * !!flat); mould('paint', s, 0, .045, .2, .245, C(L[3]), .04 * !!flat);
      mould('paint', s, 0, .05, d - .05, d + .03, C(cream), .045 * !!flat); mould('paint', s, 0, .075, d + .03, d + .065, C(cream), .07 * !!flat);
      const top = { ...s, ya: H, yb: H };
      mould('paint', top, 0, .06, -.42, -.3, C(cream), flat ? .055 : 0); mould('paint', top, 0, .13, -.3, -.16, C('#fff8f0'), flat ? .125 : 0); mould('paint', top, 0, .2, -.16, e, C(cream), flat ? .195 : 0);
    }
    // walls of the big museums that have their own surface: stone, silk, tiles, picture writing
    function bareFace(s, L, flat) {
      const len = Math.hypot(s.bx - s.ax, s.bz - s.az), out = [s.nx, 0, s.nz];
      if (flat && len > 5) { const n = Math.ceil(len / 4); for (let i = 0; i < n; i++) bareFace({ ...s, ax: s.ax + (s.bx - s.ax) * i / n, az: s.az + (s.bz - s.az) * i / n, bx: s.ax + (s.bx - s.ax) * (i + 1) / n, bz: s.az + (s.bz - s.az) * (i + 1) / n }, L, flat); return; }
      const mx = (s.ax + s.bx) / 2 + s.nx * .5, mz = (s.az + s.bz) / 2 + s.nz * .5, open = roofAt(mx, mz) === 'open', T = open ? H : G.ceil[Math.floor(mz) * W.w + Math.floor(mx)], low = Math.min(s.ya, s.yb) - (flat ? 0 : .2), d = L.plain ? .3 : .8, up = C(L[0]), dk = shadeOf(L[0], .8), lo = C(L[1]), loD = shadeOf(L[1], .74);
      const A = h => [s.ax, h, s.az], B = h => [s.bx, h, s.bz], hi = Math.max(s.ya, s.yb), mid = Math.min(T, hi + d + .9);
      quad(L.plain ? L.w : 'paint', A(low), B(low), B(s.yb + d), A(s.ya + d), [loD, loD, lo, lo], null, out);
      quad(L.w, A(s.ya + d), B(s.yb + d), B(mid), A(mid), [dk, dk, up, up], null, out); quad(L.w, A(mid), B(mid), B(T), A(T), [up, up, dk, dk], null, out);
      const c2 = C(L[2]), sk = C(L[3]), f = flat ? 1 : 0;
      mould('paint', s, 0, .08, 0, L.plain ? .3 : .2, sk, .07 * f); if (!L.plain) { mould('paint', s, 0, .05, d - .05, d + .03, c2, .045 * f); mould('brass', s, 0, .06, d + .03, d + .06, white, .05 * f); }
      const top = { ...s, ya: T, yb: T }; mould('paint', top, 0, .1, -.34, -.18, c2, .09 * f); mould('paint', top, 0, .22, -.18, 0, c2, .2 * f); if (!L.plain) mould('brass', top, 0, .12, -.4, -.34, white, .1 * f);
      if (open) { mould('paint', s, 0, .09, 3.42, 3.6, c2, .08 * f); mould('paint', top, 0, .34, 0, .12, c2, .32 * f); }
    }
    function lowWall(s, x, z) { // the edge of the street: a low wall, railings and a hedge, then the town
      const e = { ...s }, y = s.ya; mould('stone', e, -.35, 0, -.4, .85, C('#cbbd9f')); mould('paint', e, -.42, .07, .85, .97, C('#e6dabd')); mould('hedge', e, -.95, -.42, -.4, 1.25, C((x + z) % 2 ? '#3f7a46' : '#4a8850'));
      if ((x + z) % 3 === 0) { cbox('stone', (s.ax + s.bx) / 2 - s.nx * .17, y, (s.az + s.bz) / 2 - s.nz * .17, .5, 1.2, .5, C('#d8caa8')); geo('paint', ball(), C('#efe4c8'), (s.ax + s.bx) / 2 - s.nx * .17, y + 1.38, (s.az + s.bz) / 2 - s.nz * .17, .22); }
    }
    const kit = (x, y, z, a) => { // parts of a thing standing at x,y,z and turned so that its own +x points along heading a
      const c = Math.cos(a), q = Math.sin(a), P = (px, pz) => [x + px * c - pz * q, z + px * q + pz * c], bx = b1();
      const g = (k, gm, col, px, py, pz, sx, sy, sz, rz, ry) => { const [X, Z] = P(px, pz); geo(k, gm, col, X, y + py, Z, sx, sy, sz, 0, -a + (ry || 0), rz || 0); };
      return { P, g, b: (k, sx, sy, sz, col, px, py, pz, rz, ry) => g(k, bx, col, px, py, pz, sx, sy, sz, rz, ry), wheel: (px, py, pz, rad, w, col) => { const [X, Z] = P(px, pz); geo('paint', cyl(24), col, X, y + py, Z, rad, w, rad, PI / 2, 0, a); } };
    };
    const DECO = {
      window(seg, pt, a, b, y, r) { // facades: tall windows between flat pillars, a round one above
        const n = Math.max(1, Math.round((b - a) / 2.5)), w = (b - a) / n, cr = C(r.look[2]);
        for (let i = 0; i < n; i++) {
          const m = a + (i + .5) * w, hw = Math.min(.62, w * .3), [px, pz] = pt(m, 0), lit = hash(Math.round(px * 3), Math.round(pz * 3), 4) < .62, F = (o0, o1, h0, h1) => [[...pt(m + o0, .02)], [...pt(m + o1, .02)], h0, h1];
          const pane = day ? ['#6f9dbb', '#a9d0e6'] : lit ? ['#ffb45c', '#ffd592'] : ['#22315c', '#344a80'], p0 = shadeOf(pane[0], day ? .8 : lit ? .85 : 1), p1 = shadeOf(pane[1], day ? .9 : lit ? .95 : 1), W4 = (o0, o1, h0, h1, c0, c1) => { const [A, B] = F(o0, o1); quad('lamp', [A[0], y + h0, A[1]], [B[0], y + h0, B[1]], [B[0], y + h1, B[1]], [A[0], y + h1, A[1]], [c0, c0, c1, c1], null, [r.nx, 0, r.nz]); };
          W4(-hw, hw, .75, 2.65, p0, p1); for (let k = 0; k < 5; k++) { const t0 = k / 5 * 2 - 1, t1 = (k + 1) / 5 * 2 - 1, [A, B] = F(t0 * hw, t1 * hw); quad('lamp', [A[0], y + 2.65, A[1]], [B[0], y + 2.65, B[1]], [B[0], y + 2.65 + Math.sqrt(1 - t1 * t1) * hw * .8, B[1]], [A[0], y + 2.65 + Math.sqrt(1 - t0 * t0) * hw * .8, A[1]], p1, null, [r.nx, 0, r.nz]); }
          for (const o of [-hw, 0, hw]) mould('paint', seg(m + o - .045, m + o + .045), 0, .07, .72, o ? 2.7 : 3.05, cr); for (const h of [1.35, 2.0, 2.63]) mould('paint', seg(m - hw, m + hw), 0, .05, h, h + .05, cr); mould('paint', seg(m - hw - .14, m + hw + .14), 0, .2, .6, .74, cr); mould('paint', seg(m - .13, m + .13), 0, .12, 3.0, 3.34, cr);
          if (H - y > 4.4) { const R = .3, cy = y + 4.0, tx = r.nz ? 1 : 0, tz = r.nx ? 1 : 0, q = pt(m, .03); geo('lamp', cyl(20), p1, q[0], cy, q[1], R, .02, R, r.nx ? 0 : PI / 2, 0, r.nx ? PI / 2 : 0); geo('paint', ring(), cr, q[0], cy, q[1], R * 1.15, R * 1.15, .3, 0, ry(r), 0); }
          if (!day && lit) light(px + r.nx * 1.0, pz + r.nz * 1.0, 2.6, '#ffb45c', .4);
        }
        for (let i = 0; i <= n; i++) { const m = a + i * w, k = seg(Math.max(a, m - .16), Math.min(b, m + .16)); mould('paint', k, 0, .12, .3, 3.42, cr); if (H - y > 4.4) mould('paint', k, 0, .1, 3.6, H - y - .34, cr); const [px, pz] = pt(m, .5); if (!day && i % 2 === 0) { light(pt(m, .7)[0], pt(m, .7)[1], 3.4, '#ffb866', .85); glowCard(pt(m, .15)[0], y + 1.6, pt(m, .15)[1], r.nx, r.nz, 1.7, 3.6, shadeOf('#ffae55', .5)); cbox('brass', px - r.nx * .2, y, pz - r.nz * .2, .2, .1, .2, white); } }
      },
      win(seg, pt, a, b, y, r) { // windows seen from inside: sky, and a patch of its light on the floor
        const n = Math.max(1, Math.floor((b - a) / 2.8)), w = (b - a) / n, cr = C(r.look[2]), T = r.top;
        for (let i = 0; i < n; i++) {
          const m = a + (i + .5) * w, [px, pz] = pt(m, 0); if (b - a < 2 || (hash(Math.round(px), Math.round(pz), 9) < .34)) { lamp(px, y, pz, r); continue; }
          const hw = .5, h0 = .95, h1 = Math.min(3.1, T - y - .75), lo = shadeOf(day ? '#fff0cf' : '#4a68b8', day ? 1 : .75), hi = shadeOf(day ? '#a9d8f5' : '#22356e', day ? 1 : .8), A = pt(m - hw, .02), B = pt(m + hw, .02);
          quad('lamp', [A[0], y + h0, A[1]], [B[0], y + h0, B[1]], [B[0], y + h1, B[1]], [A[0], y + h1, A[1]], [lo, lo, hi, hi], null, [r.nx, 0, r.nz]); for (const o of [-hw, 0, hw]) mould('paint', seg(m + o - .04, m + o + .04), 0, .08, h0 - .05, h1 + .06, cr); for (let k = 0; k < 4; k++) { const h = h0 + (h1 - h0) * k / 3; mould('paint', seg(m - hw - .06, m + hw + .06), 0, k && k < 3 ? .05 : .14, h - .03, h + .04, cr); }
          const F = (o, d) => pt(m + o + (r.nz ? .35 : .3) * d * .5, d), Q = (d0, d1) => { const c = shadeOf(day ? '#ffe2a8' : '#5f82e0', day ? .34 : .34), p = [F(-hw, d0), F(hw, d0), F(hw, d1), F(-hw, d1)].map(q => [q[0], y + .022, q[1]]); if (Math.floor(p[2][0]) >= 0 && !isWall(at(W, Math.floor(p[2][0]), Math.floor(p[2][2])))) quad('glow', p[0], p[1], p[2], p[3], c, [.42, .42, .58, .42, .58, .58, .42, .58], [0, 1, 0]); }; Q(.5, 1.05); Q(1.12, 1.7); Q(1.77, 2.35);
          light(pt(m, 1.2)[0], pt(m, 1.2)[1], 2.8, day ? '#ffe6b8' : '#4f74e0', day ? .35 : .5);
        }
      },
      sconce(seg, pt, a, b, y, r) { const n = Math.max(1, Math.round((b - a) / 3)), w = (b - a) / n; for (let i = 0; i < n; i++) { const [px, pz] = pt(a + (i + .5) * w, 0); lamp(px, y, pz, r); } },
      mirror(seg, pt, a, b, y, r) { // gilded frames with old mirror glass, sconces between
        const n = Math.max(1, Math.round((b - a) / 2)), w = (b - a) / n; for (let i = 0; i < n; i++) { const m = a + (i + .5) * w, [px, pz] = pt(m, 0); if (i % 2 || w < 1.3) { lamp(px, y, pz, r); continue; }
          const hw = Math.min(.6, w * .32), h0 = 1.05, h1 = Math.min(2.7, r.top - y - .6), A = pt(m - hw, .04), B = pt(m + hw, .04), c0 = shadeOf(day ? '#dfe6e2' : '#8a7a86', day ? .8 : .5), c1 = shadeOf(day ? '#f4f2ea' : '#3f4a78', day ? .95 : .8); quad('lamp', [A[0], y + h0, A[1]], [B[0], y + h0, B[1]], [B[0], y + h1, B[1]], [A[0], y + h1, A[1]], [c0, c1, c1, c0], null, [r.nx, 0, r.nz]);
          for (const o of [-hw, hw]) mould('brass', seg(m + o - .06, m + o + .06), 0, .09, h0 - .06, h1 + .06, white); for (const h of [h0, h1]) mould('brass', seg(m - hw - .1, m + hw + .1), 0, .1, h - .06, h + .06, white); const q = pt(m, .08); geo('brass', ball(), white, q[0], y + h1 + .16, q[1], .2, .13, .2); } },
      niche(seg, pt, a, b, y, r) { // white court: shallow arches with a pot in each
        const n = Math.max(1, Math.round((b - a) / 2.6)), w = (b - a) / n, cr = C(r.look[2]); for (let i = 0; i < n; i++) { const m = a + (i + .5) * w, [px, pz] = pt(m, 0), hw = Math.min(.7, w * .34); if (i % 2) lamp(px, y, pz, r); for (const o of [-hw, hw]) mould('paint', seg(m + o - .07, m + o + .07), 0, .1, .3, 2.7, cr); for (let k = 0; k < 7; k++) { const t = (k + .5) / 7 * PI, q = pt(m - Math.cos(t) * hw, .05); geo('paint', b1(), cr, q[0], y + 2.7 + Math.sin(t) * hw, q[1], r.nx ? .1 : .34, .13, r.nx ? .34 : .1, r.nx ? -(PI / 2 - t) * (1) : 0, 0, r.nx ? 0 : (PI / 2 - t)); } } },
      torch(seg, pt, a, b, y, r) { const n = Math.max(1, Math.round((b - a) / 3.4)), w = (b - a) / n; for (let i = 0; i < n; i++) { const [px, pz] = pt(a + (i + .5) * w, .16), h = y + 1.75; geo('brass', cyl(10), white, px, h - .15, pz, .04, .4, .04); geo('brass', cone(), white, px, h + .08, pz, .12, .12, .12); geo('lamp', ball(), C('#ffcf7a'), px, h + .24, pz, .08, .15, .08); const [qx, qz] = pt(a + (i + .5) * w, .03); glowCard(qx, h + .3, qz, r.nx, r.nz, 2.6, 2.6, shadeOf('#ff9a45', .7)); light(px + r.nx * .7, pz + r.nz * .7, 4.6, '#ff9d4a', 1.25); } },
      none() { },
      board(seg, pt, a, b, y, r) { // security room: a pinboard with notes, photos and a carrot chart
        const [px, pz] = pt((a + b) / 2, .5); if (b - a < 2 || (M.desk && (px - M.desk.x - .5) * Math.cos(M.desk.a) + (pz - M.desk.z - .5) * Math.sin(M.desk.a) > .5)) return; const m = (a + b) / 2, w = .82; mould('paint', seg(m - w - .06, m + w + .06), 0, .05, 1.0, 2.0, C('#8a5a34')); mould('paint', seg(m - w, m + w), .05, .06, 1.06, 1.94, C('#d3a56a'));
        [[-.6, 1.62, .3, .22, '#fff6dc'], [-.2, 1.66, .24, .3, '#f7c6c0'], [.2, 1.58, .3, .2, '#fff6dc'], [.6, 1.66, .26, .3, '#bfe3df'], [-.55, 1.26, .24, .28, '#ffe28a'], [-.12, 1.24, .34, .22, '#ffffff'], [.36, 1.24, .22, .26, '#ffe28a'], [.64, 1.22, .18, .2, '#fff6dc']].forEach(([o, h, sw, sh, c], i) => { mould('paint', seg(m + o - sw / 2, m + o + sw / 2), .06, .066, h - sh / 2, h + sh / 2, C(c)); mould('paint', seg(m + o - .015, m + o + .015), .066, .085, h + sh / 2 - .05, h + sh / 2 - .02, C(i % 2 ? '#d8352f' : '#2f6fb0')); mould('paint', seg(m + o - sw * .3, m + o + sw * .3), .066, .068, h - .03, h - .005, C(i % 3 ? '#8d8a94' : '#ff9a3c')); }); },
      sink(seg, pt, a, b, y, r) { const n = Math.floor((b - a) / 1.25); if (n < 2 || (r.nz > 0 && LV && r.az < 34) && 0) return; const w = (b - a) / n; for (let i = 0; i < n; i++) { const [px, pz] = pt(a + (i + .5) * w, .2), S = (sx, sz) => r.nx ? [sz, sx] : [sx, sz]; let q = S(.62, .4); cbox('paint', px, y + .62, pz, q[0], .16, q[1], C('#fbfaf5')); q = S(.44, .24); cbox('paint', px, y + .765, pz, q[0], .02, q[1], C('#a9c6cc')); q = S(.05, .05); const [tx, tz] = pt(a + (i + .5) * w, .07); cbox('brass', tx, y + .78, tz, q[0], .2, q[1], white); cbox('paint', px - r.nx * .1, y, pz - r.nz * .1, .14, .62, .14, C('#e9eeea')); const A = pt(a + (i + .5) * w - .3, .03), B = pt(a + (i + .5) * w + .3, .03), c0 = C(day ? '#cfe2e6' : '#7f97a8'), c1 = C(day ? '#eef6f6' : '#aebfca'); quad('lamp', [A[0], y + 1.1, A[1]], [B[0], y + 1.1, B[1]], [B[0], y + 1.85, B[1]], [A[0], y + 1.85, A[1]], [c0, c0, c1, c1], null, [r.nx, 0, r.nz]); } const m = pt((a + b) / 2, .1), L2 = Math.min(1.6, b - a - .3); cbox('lamp', m[0], y + 2.15, m[1], r.nx ? .06 : L2, .08, r.nx ? L2 : .06, C('#fff6e2')); light(pt((a + b) / 2, 1)[0], pt((a + b) / 2, 1)[1], 5.5, '#ffeccb', 1); }
    };
    for (const k in STYLES) STYLES[k].deco = DECO[STYLES[k].d];

    const hatchAt = {}; if (M && M.chute) { for (const c of M.chute) hatchAt[[c.x, c.z, c.dx, c.dz].join()] = .85; if (M.bin) for (const e of [-.5, .5]) hatchAt[[M.bin.x + (M.bin.dz ? e : 0), M.bin.z + (M.bin.dx ? e : 0), M.bin.dx, M.bin.dz].join()] = .6; }
    function wallRun(r) {
      if (M) { const [, , fx, fz] = r.tiles[0]; r.top = G.ceil[fz * W.w + fx]; }
      wallFace(r, r.look, true);
      const n = r.tiles.length, y = r.ya, ux = r.nz ? 1 : 0, uz = r.nx ? 1 : 0;
      const seg = (a, b) => ({ ax: r.ax + ux * a, az: r.az + uz * a, bx: r.ax + ux * b, bz: r.az + uz * b, nx: r.nx, nz: r.nz, ya: y, yb: y });
      const pt = (t, d) => [r.ax + ux * t + r.nx * d, r.az + uz * t + r.nz * d];
      // wainscot panels
      const m = Math.max(1, Math.round(n / 1.25)), pw = n / m;
      if (n > .9 && !r.look.plain) for (let i = 0; i < m; i++) mould('paint', seg(i * pw + .13, (i + 1) * pw - .13), 0, .03, .32, .67, C(r.look[2]));
      // paintings take their share of the wall first
      const spans = []; let from = 0;
      r.tiles.forEach(([x, z, fx, fz], i) => {
        const hw = hatchAt[[fx, fz, r.nx, r.nz].join()]; if (hw) { spans.push([from, Math.max(from, i + .5 - hw)]); from = i + .5 + hw; return; } // nothing hangs behind a garbage hatch or over the dumpster
        const l = lootAt[x + ',' + z];
        if (!l || Math.sign(l.nx) !== r.nx || Math.sign(l.nz) !== r.nz) return;
        const room = Math.min(i + .5, n - i - .5) * 2, w = Math.min(l.seed > 99 && PIC[l.seed - 100] ? PIC[l.seed - 100][0] : 1.9, Math.max(.9, room - .16));
        painting(l, pt(i + .5, 0), y, w, r); spans.push([from, i + .5 - w / 2 - .2]); from = i + .5 + w / 2 + .2;
      });
      spans.push([from, n]);
      for (const [a, b] of spans) {
        const len = b - a; if (len < 1.3) continue; if (r.look.deco) { r.look.deco(seg, pt, a, b, y, r); continue; }
        const k = Math.max(1, Math.round(len / 2.6)), w = len / k;
        for (let i = 0; i < k; i++) {
          const s0 = a + i * w + .2, s1 = a + (i + 1) * w - .2, mid = (s0 + s1) / 2, y0 = 1.08, y1 = H - y - .62, t = .055, col = shadeOf(r.look[0], r.look[0] === cream || r.look[0] === '#fbeadb' ? .93 : 1.13);
          if (y1 - y0 > .8) { // picture-rail frame
            mould('paint', seg(s0, s1), 0, .03, y0, y0 + t, col); mould('paint', seg(s0, s1), 0, .03, y1 - t, y1, col);
            mould('paint', seg(s0, s0 + t), 0, .03, y0, y1, col); mould('paint', seg(s1 - t, s1), 0, .03, y0, y1, col);
          }
          const tile = r.tiles[Math.min(n - 1, Math.floor(mid))], [px, pz] = pt(mid, 0), h = hash(tile[2] * 3 + r.nx, tile[3] * 5 + r.nz, W.i || 0);
          if (n < 2) { if (h < .5) lamp(px, y, pz, r); continue; }
          const even = (Math.floor(mid / 2.6) + Math.round(h)) % 2;
          if (even || H - y < 3) lamp(px, y, pz, r); else if (h < .72 && s1 - s0 > 1.05) banner(px, y, pz, r, Math.floor(h * 97) % 4); else plaque(px, y, pz, r, h);
        }
      }
    }

    // ---------- cubicles: everything that does not move. The toilet stands in an alcove in the back wall, so the whole floor stays free ----------
    const DOOR = { lo: .2, hi: 1.76, rail: 1.98 };
    function cubicle(s) {
      const y = floorOf(Math.floor(s.x), Math.floor(s.z)), hw = s.w / 2, back = [s.x - s.dx * s.d / 2, s.z - s.dz * s.d / 2], L = lookOf(Math.floor(s.x), Math.floor(s.z)), T = G.ceil[Math.floor(s.z) * W.w + Math.floor(s.x)];
      const K = kit(back[0], y, back[1], Math.atan2(s.dz, s.dx)), out = [s.dx, 0, s.dz], aw = Math.min(.56, hw - .1), ah = 1.6, ad = .58, trim = C('#fbf7ee'), shell = C('#fffdf6'), hue = LV ? ['#2f8f8a', '#e2a53f', '#d9695a'][s.i % 3] : ['#e2705c', '#2fa7a0', '#e2a53f'][s.i % 3];
      const V = (a, h, b) => { const [X, Z] = K.P(a, b); return [X, y + h, Z]; }, q = (k, a, b, c, d, col, n) => { const [X, Z] = K.P(n[0], n[2]); quad(k, V(...a), V(...b), V(...c), V(...d), col, null, [X - back[0], n[1], Z - back[1]]); };
      const seg = (a, b) => { const A = K.P(0, a), B = K.P(0, b); return { ax: A[0], az: A[1], bx: B[0], bz: B[1], nx: s.dx, nz: s.dz, ya: y, yb: y }; };
      // the wall left, right and above
      bareFace({ ...seg(-hw, -aw) }, L, true); bareFace({ ...seg(aw, hw) }, L, true);
      const up = C(L[0]), dk = shadeOf(L[0], .8), at0 = up.clone().lerp(dk, (ah - 1.2) / (T - y - 1.2)), c2 = C(L[2]), top = { ...seg(-aw, aw), ya: T, yb: T };
      q(L.w || 'paint', [0, ah, -aw], [0, ah, aw], [0, T - y, aw], [0, T - y, -aw], [at0, at0, dk, dk], [1, 0, 0]); mould('paint', top, 0, .1, -.34, -.18, c2); mould('paint', top, 0, .22, -.18, 0, c2);
      // the alcove: coloured tiles, a step of light along the top, a pale frame
      const a0 = shadeOf(hue, .62), a1 = shadeOf(hue, .95), tl = L.w || 'paint';
      q(tl, [-ad, 0, -aw], [-ad, 0, aw], [-ad, ah, aw], [-ad, ah, -aw], [a0, a0, a1, a1], [1, 0, 0]);
      for (const e of [-1, 1]) q(tl, [-ad, 0, e * aw], [0, 0, e * aw], [0, ah, e * aw], [-ad, ah, e * aw], [a0, a0, a1, a1], [0, 0, -e]);
      q('paint', [-ad, ah, -aw], [0, ah, -aw], [0, ah, aw], [-ad, ah, aw], trim, [0, -1, 0]); q(L.f || 'floor', [-ad, 0, -aw], [0, 0, -aw], [0, 0, aw], [-ad, 0, aw], shadeOf('#ffffff', .8), [0, 1, 0]);
      for (const e of [-1, 1]) K.b('paint', .07, ah + .09, .09, trim, .025, (ah + .09) / 2, e * (aw + .035)); K.b('paint', .1, .1, aw * 2 + .3, trim, .04, ah + .05, 0);
      K.b('lamp', .1, .035, aw * 2 - .16, C('#fff1cf'), -.12, ah - .02, 0); { const [X, Z] = K.P(-ad + .015, 0); glowCard(X, y + 1.3, Z, s.dx, s.dz, aw * 2.1, 1.2, shadeOf('#ffd99a', day ? .22 : .5)); }
      // the toilet: a round bowl, a seat, and a lid with ears
      const X = Math.abs(s.dx) > .5, c = K.P(-.29, 0), oval = (r, rz) => X ? [r, rz] : [rz, r];
      { const [a, b] = oval(.6, .5); blob(...[c[0], y, c[1]], a, b); }
      K.g('paint', cyl(18), shell, -.33, .1, 0, .12, .2, .1); K.g('paint', ball(), shell, -.3, .235, 0, .245, .14, .185); K.g('paint', cyl(26), shell, -.3, .315, 0, .26, .05, .2); K.g('paint', cyl(26), C('#7fc4d8'), -.27, .342, 0, .155, .008, .115);
      K.b('paint', .1, .16, .34, shell, -.52, .3, 0); K.g('paint', cyl(26), C(hue).clone().lerp(white, .35), -.505, .56, 0, .22, .035, .19, PI / 2 + .1); for (const e of [-1, 1]) { K.g('paint', ball(), C(hue).clone().lerp(white, .35), -.53, .85, e * .085, .022, .13, .045); K.g('paint', ball(), C('#f7b6b0'), -.512, .845, e * .085, .012, .09, .025); }
      K.g('brass', cyl(18), white, -ad + .015, 1.2, 0, .075, .03, .075, PI / 2); K.g('paint', cyl(18), trim, -ad + .032, 1.2, 0, .04, .02, .04, PI / 2);
      K.wheel(-.13, .78, -aw + .1, .075, .13, trim); K.wheel(-.13, .78, -aw + .1, .02, .2, C('#c9a24a')); K.b('paint', .006, .17, .12, trim, -.056, .7, -aw + .1);
      K.wheel(-.4, .17, aw - .12, .065, .13, trim); K.wheel(-.28, .17, aw - .12, .065, .13, trim); K.wheel(-.34, .285, aw - .12, .065, .13, trim); K.b('paint', .3, .1, .17, C(hue), -.34, .05, aw - .12);
      // a round mat, posts, a rail across the front and a lamp over the alcove
      if (s.d > 1.5) { const m = K.P(s.d / 2, 0); geo('paint', cyl(36), C(hue).clone().lerp(white, .2), m[0], y + .008, m[1], .62, .016, .62); geo('paint', cyl(36), trim, m[0], y + .012, m[1], .48, .016, .48); }
      const fr = C(LV ? '#efe3c6' : '#fbeee3'); for (const e of [-1, 1]) K.b('paint', .1, DOOR.rail, .07, fr, s.d, DOOR.rail / 2, e * (hw - .035)); K.b('paint', .1, .07, s.w, fr, s.d, DOOR.rail, 0); K.b('brass', .12, .02, s.w, white, s.d, DOOR.rail + .045, 0);
      for (const e of [-.3, .3]) K.b('brass', .03, .1, .03, white, s.d, DOOR.rail + .09, e * Math.min(1, s.w * .6));
      K.g('brass', cyl(18), white, .05, ah + .42, 0, .07, .06, .07, PI / 2); K.b('brass', .16, .03, .03, white, .1, ah + .42, 0); K.g('lamp', ball(), C('#ffeab8'), .2, ah + .42, 0, .1, .1, .1); { const [gx, gz] = K.P(.02, 0); glowCard(gx, y + ah + .42, gz, s.dx, s.dz, 1.6, 1.4, shadeOf('#ffcf8a', .55 * GK)); }
      const l = K.P(.55, 0); light(l[0], l[1], 3.4, '#ffe2b0', day ? 1.5 : 1.15);
    }

    // ---------- the security room: a console under a wall of screens, a swivel chair, half a donut and a plant that has seen it all ----------
    const SEAT = .22, SCREENS = []; // SCREENS: middle, width and height of every picture on the wall, beside the console
    function security() {
      const D = M.desk, y = floorOf(D.x, D.z), cx = D.x + .5, cz = D.z + .5, K = kit(cx, y, cz, D.a), dk = C('#2b3246'), md = C('#46506c'), pale = C('#d9dfe8'), wd = C(LV ? '#a9794a' : '#c08450'), [x0, z0, x1, z1] = D.room, CH = .1, G2 = (X, Z) => at(W, X, Z);
      K.b('paint', .8, .06, 2.92, wd, .86, .57, 0); K.b('brass', .02, .03, 2.92, white, .455, .57, 0); for (const e of [-1, 1]) { K.b('paint', .56, .54, .5, md, .95, .27, e * 1.2); for (const h of [.16, .4]) { K.b('paint', .02, .18, .4, pale, .665, h, e * 1.2); K.b('brass', .03, .03, .12, white, .65, h + .03, e * 1.2); } }
      K.b('paint', .3, .54, 1.9, dk, 1.34, .27, 0); K.b('paint', .1, 1.72, 2.9, dk, 1.45, 1.5, 0); K.b('paint', .2, .06, 2.94, md, 1.41, 2.36, 0);
      for (const [z, h, w, ht] of [[0, 1.34, 1.14, .84], [0, 2.03, .56, .4], [-1.0, 1.0, .56, .4], [-1.0, 1.5, .56, .4], [-1.0, 2.0, .56, .4], [1.0, 1.0, .56, .4], [1.0, 1.5, .56, .4], [1.0, 2.0, .56, .4]]) { K.b('paint', .06, ht + .08, w + .08, md, 1.385, h, z); SCREENS.push([z, h, w, ht]); }
      const [gx, gz] = K.P(1.3, 0); glowCard(gx, y + 1.5, gz, -Math.cos(D.a), -Math.sin(D.a), 3.6, 2.8, shadeOf('#58b8d8', day ? .16 : .34)); { const [a, b] = K.P(.35, 0); floorCard('glow', a, y + .02, b, 2.6, 2.6, shadeOf('#58b8d8', day ? .1 : .24)); }
      { const [a, b] = K.P(.45, 0), [c, d] = K.P(-1, 0); light(a, b, 3, '#7fd0ec', day ? 1.5 : 1.2); light(c, d, 3.2, '#ffcf96', day ? 1.5 : .8); }
      // on the desk: keys, a lever, a red button nobody may press, a mug, the donut and the plant
      K.b('paint', .16, .025, .5, pale, .78, .61, 0); K.b('paint', .11, .012, .44, md, .78, .628, 0); K.b('paint', .16, .05, .16, dk, .82, .62, .5); K.g('paint', cyl(18), C('#e8362f'), .82, .655, .5, .05, .04, .05); K.b('paint', .12, .04, .12, dk, .82, .62, -.42); K.b('brass', .02, .14, .02, white, .8, .69, -.42, .3); K.g('paint', ball(), C('#e8362f'), .78, .77, -.42, .028);
      K.g('paint', cyl(20), C('#f7efe0'), .86, .665, .78, .055, .12, .055); K.g('paint', cyl(20), C('#5a3222'), .86, .727, .78, .044, .004, .044); K.b('paint', .02, .07, .05, C('#f7efe0'), .86, .665, .85);
      const bite = G3('donut', () => new THREE.TorusGeometry(1, .5, 7, 14, PI * 1.45)); K.g('paint', cyl(24), C('#ffffff'), .84, .607, -.76, .15, .014, .15); { const [a, b] = K.P(.84, -.76); geo('paint', bite, C('#d99a55'), a, y + .645, b, .068, .068, .06, PI / 2); geo('paint', bite, C('#ff9fbd'), a, y + .66, b, .069, .069, .05, PI / 2); for (let i = 0; i < 6; i++) { const t = .35 + i * .72; geo('paint', b1(), C(['#fff3b0', '#8fe6d8', '#ffffff'][i % 3]), a + Math.cos(t) * .068, y + .688, b + Math.sin(t) * .068, .022, .008, .008, 0, t * 2, 0); } }
      { const g = C('#6f9a55'), g2 = C('#5d8648'), P = (h, r, rt) => K.g('paint', cyl(18), C('#e2705c'), .98, h, -1.16, r, rt, r); P(.67, .085, .14); P(.735, .1, .035); K.b('paint', .02, .2, .02, g2, .98, .82, -1.16, .2); for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2 + .3, [px, pz] = K.P(.98 + Math.cos(a) * .1, -1.16 + Math.sin(a) * .1); geo('paint', ball(), i % 2 ? g : g2, px, y + .86 - (i % 2) * .05, pz, .1, .018, .045, 0, -(a + D.a), -.75); } for (const e of [-1, 1]) K.b('paint', .012, .008, .03, dk, .893, .69, -1.16 + e * .033); K.b('paint', .012, .008, .02, dk, .895, .655, -1.16); }
      // the chair: turned to the screens, its seat SEAT high
      { const [a, b] = K.P(CH, 0); blob(a, y, b, .95); } for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; K.b('paint', .26, .03, .045, dk, CH + Math.cos(a) * .13, .05, Math.sin(a) * .13, 0, -a); K.g('paint', ball(), dk, CH + Math.cos(a) * .26, .03, Math.sin(a) * .26, .032); }
      K.g('brass', cyl(12), white, CH, .1, 0, .03, .12, .03); K.g('paint', cyl(26), C('#b8453f'), CH, SEAT - .04, 0, .29, .08, .29); K.b('paint', .04, .3, .07, dk, -.28, .28, 0, .1); K.b('paint', .07, .4, .46, C('#b8453f'), -.33, .6, 0, .1); K.b('paint', .075, .32, .36, C('#d9695a'), -.322, .6, 0, .1); for (const e of [-1, 1]) K.g('paint', ball(), C('#b8453f'), -.355, .84, e * .13, .045, .15, .06);
      // a window in the wall: thieves can see from outside whether the chair is taken
      for (let z = z0 - 1; z <= z1 + 1; z++) for (let x = x0 - 1; x <= x1 + 1; x++) if ((x < x0 || x > x1 || z < z0 || z > z1) && G2(x, z) === 'G') {
        const X = isWall(G2(x, z - 1)) && isWall(G2(x, z + 1)), wx = x + .5, wz = z + .5, B = (k, t, y0, y1, w, c) => cbox(k, wx, y + y0, wz, X ? t : w, y1 - y0, X ? w : t, c); B('paint', .99, 0, .78, 1, C('#46587a')); B('paint', 1.06, .78, .86, 1, C('#f3e6cf')); B('paint', .99, 2.3, 2.72, 1, C('#5d7391')); B('brass', .06, .86, .9, 1, white); B('brass', .06, 2.26, 2.3, 1, white);
        const p = X ? [[wx, z], [wx, z + 1]] : [[x, wz], [x + 1, wz]]; quad('glass', [p[0][0], y + .88, p[0][1]], [p[1][0], y + .88, p[1][1]], [p[1][0], y + 2.3, p[1][1]], [p[0][0], y + 2.3, p[0][1]], C('#a9e6ee'), [0, 0, 1, 0, 1, 1, 0, 1]);
      }
      return { K, y, doors: (() => { const o = []; for (let z = z0 - 1; z <= z1 + 1; z++) for (let x = x0 - 1; x <= x1 + 1; x++) if ((x < x0 || x > x1) !== (z < z0 || z > z1) && !isWall(G2(x, z)) && G2(x, z) !== 'G') o.push([x + .5, z + .5, x < x0 || x > x1]); return o; })() };
    }

    // ---------- the electricity room: a switchboard on the wall, pipes, a warning sign. Its lights, lever and dial are in dressing() ----------
    function switchboard() {
      const D = M.power, y = floorOf(D.x, D.z), K = kit(D.x + .5, y, D.z + .5, D.a), st = C('#6f8792'), dk = C('#2b3246'), md = C('#4c6470'), pipeC = C('#b9874a'), yl = C('#ffcf3f');
      K.b('paint', .2, 1.5, 1.3, st, .39, 1.25, 0); K.b('paint', .04, 1.34, 1.14, md, .28, 1.25, 0); K.b('paint', .24, .06, 1.38, dk, .38, 2.02, 0); K.b('paint', .24, .06, 1.38, dk, .38, .48, 0);
      for (let i = 0; i < 4; i++) K.b('paint', .03, .2, .1, C(['#e2705c', '#fff3dc', '#8fd8d0', '#fff3dc'][i]), .25, .86, -.36 + i * .24); K.b('paint', .035, .3, .34, dk, .25, 1.18, .3);
      for (const [v, r] of [[-.42, .035], [.1, .05], [.45, .035]]) K.g('paint', cyl(10), pipeC, .42, 2.3, v, r, .6, r); K.b('paint', .05, .05, 2.8, pipeC, .44, 2.5, 0); K.b('paint', .05, .05, 2.8, C('#8f98a3'), .44, 2.62, 0);
      { const P = (u, h, v) => { const [a, b] = K.P(u, v); return [a, y + h, b]; }, w = [-Math.cos(D.a), 0, -Math.sin(D.a)], tri = (u, h, v, s, c) => quad('paint', P(u, h, v - s), P(u, h, v + s), P(u, h + s * 1.7, v), P(u, h + s * 1.7, v), c, null, w); K.b('paint', .02, .5, .5, C('#fff8ea'), .48, 1.5, 1.05); tri(.465, 1.3, 1.05, .2, dk); tri(.462, 1.325, 1.05, .16, yl); K.b('paint', .01, .15, .035, dk, .46, 1.47, 1.065, 0, 0); K.b('paint', .01, .12, .035, dk, .46, 1.38, 1.04, 0, 0); }
      for (const e of [-.35, 0, .35]) for (const u of [-.35, 0]) K.b('paint', .3, .02, .32, C((e + u * 3) % .7 ? '#3a3f4a' : '#444a57'), u, .012, e);
      const [lx, lz] = K.P(-.1, 0); light(lx, lz, 3.4, '#ffd48a', 1.3); for (const [x0, z0, x1, z1] of [D.room]) for (let i = 0; i < 2; i++) { const a = x0 + (x1 + 1 - x0) * (x1 - x0 > z1 - z0 ? .25 + i * .5 : .5), b = z0 + (z1 + 1 - z0) * (x1 - x0 > z1 - z0 ? .5 : .22 + i * .56), T = G.ceil[Math.floor(b) * W.w + Math.floor(a)]; geo('paint', cone(), dk, a, T - .3, b, .2, .16, .2, PI); geo('lamp', ball(), C('#ffe2a0'), a, T - .4, b, .09); geo('paint', cyl(6), dk, a, T - .12, b, .015, .24, .015); light(a, b, 4.4, '#ffcf96', 1.2); }
      return { K, y };
    }

    // ---------- the jail: bars right across the front, a bench, a bucket, somebody's sums on the wall and a very small sky. The cell door is in dressing() ----------
    const BARS = { u: 1.12, top: 2.42 }; // where the bars stand, seen from the middle towards the door, and how high they are
    function jail() {
      const J = M.jail, y = floorOf(J.x, J.z), cx = J.x + .5, cz = J.z + .5, a = Math.atan2(J.dz, J.dx), K = kit(cx, y, cz, a), hw = J.w / 2, bk = -J.d / 2, fr = J.d / 2, T = J.room && G.ceil[J.room[1] * W.w + J.room[0]], ir = C('#3d4560'), dk = C('#2b3246'), wd = C('#8a6242'), wd2 = C('#a27650'), pale = C('#dfe3e2'), U = BARS.u;
      const side = [-J.dz, J.dx], Q = (u, h, v) => { const [X, Z] = K.P(u, v); return [X, y + h, Z]; };
      // the wall over the bars, flush with the walls beside it
      const O = lookOf(Math.floor(cx + J.dx * (fr + .5)), Math.floor(cz + J.dz * (fr + .5))), c2 = C(O[2]), A = K.P(fr, -hw), B = K.P(fr, hw), seg = { ax: A[0], az: A[1], bx: B[0], bz: B[1], nx: J.dx, nz: J.dz, ya: y, yb: y }, top = { ...seg, ya: H, yb: H };
      quad(O.w || 'wall', Q(fr, BARS.top, -hw), Q(fr, BARS.top, hw), Q(fr, H - y, hw), Q(fr, H - y, -hw), shadeOf(O[0], .92), null, [J.dx, 0, J.dz]); K.b('paint', fr - U + .16, T - y - BARS.top, J.w, C('#747d8b'), (fr + U - .16) / 2 - .004, (T - y + BARS.top) / 2 + .001, 0);
      mould('paint', seg, -.02, .1, BARS.top - .02, BARS.top + .2, C('#4d5564')); mould('paint', top, 0, .1, -.34, -.18, c2); mould('paint', top, 0, .22, -.18, 0, c2);
      // bars left and right of the door, and the two posts it hangs between
      for (const e of [-1, 1]) { for (const h of [.05, 1.2, BARS.top - .05]) K.b('paint', .06, h === 1.2 ? .07 : .1, hw - .5, ir, U, h, e * (hw + .5) / 2); for (let i = 0; i < 5; i++) K.g('paint', cyl(8), ir, U, BARS.top / 2, e * (.68 + i * .175), .024, BARS.top, .024); K.b('paint', .11, BARS.top, .09, dk, U, BARS.top / 2, e * .535); for (const h of [.4, 1.9]) if (e < 0) K.b('brass', .13, .12, .05, white, U, h, -.5); }
      K.b('paint', .1, .08, 1.1, dk, U, BARS.top - .04, 0); K.b('paint', .16, .015, .98, dk, U, .008, 0);
      // the bench on chains, a flat grey blanket with a patch, a thin pillow
      const bz = hw - .2; K.b('paint', 1.5, .06, .36, wd, bk + .8, .34, bz); for (const u of [.3, .8, 1.3]) K.b('paint', .02, .064, .36, wd2, bk + u, .341, bz); for (const u of [.12, 1.48]) { K.b('paint', .035, .64, .035, dk, bk + u, .68, bz + .16); K.b('paint', .03, .03, .44, dk, bk + u, .66, bz, 0, 0); K.b('paint', .06, .31, .06, wd, bk + u, .155, bz - .1); }
      K.b('paint', .7, .035, .38, C('#6d7f93'), bk + 1.0, .39, bz); K.b('paint', .14, .008, .13, C('#e2705c'), bk + 1.1, .412, bz - .05); K.g('paint', ball(), pale, bk + .3, .415, bz, .16, .055, .15);
      // the bucket, a heap of straw, ball and chain
      K.g('paint', cone(), C('#8fa0ad'), bk + .3, .13, -hw + .3, .15, .26, .15); K.g('paint', cyl(16), C('#5f7280'), bk + .3, .255, -hw + .3, .125, .012, .125); K.g('paint', ring(), dk, bk + .3, .3, -hw + .3, .13, .13, .1, .5); blob(...K.P(bk + .3, -hw + .3).flatMap((v, i) => i ? [y, v] : [v]), .5);
      for (let i = 0; i < 16; i++) { const t = i * 2.4, q = Math.sqrt(i) * .1; K.b('paint', .3, .012, .02, C(i % 3 ? '#d9b660' : '#b8923f'), bk + .45 + Math.cos(t) * q, .02 + (i % 4) * .008, -.35 + Math.sin(t) * q, 0, i * 1.7); }
      K.g('paint', ball(), dk, .15, .1, -hw + .28, .1, .1, .1); for (let i = 0; i < 5; i++) K.g('paint', ring(), C('#6a7389'), .02 - i * .07, .02, -hw + .33 + (i % 2) * .02, .035, .035, .06, PI / 2 * (i % 2)); 
      // the sums on the left wall: days in fives, and the carrot he is counting for
      const chalk = C('#eef1ee'), wall = (u, h, l, w, t) => K.b('paint', l, w, .008, chalk, bk + u, h, -hw + .006, t); for (let q = 0; q < 5; q++) { const u = .5 + q % 3 * .42, h = 1.42 - Math.floor(q / 3) * .3, n = q === 4 ? 3 : 4; for (let i = 0; i < n; i++) wall(u + i * .065, h + (i % 2) * .012, .014, .19, .08 - i * .05); if (n === 4) wall(u + .1, h, .3, .014, .55); }
      wall(1.45, .98, .2, .014, -1.15); wall(1.54, .98, .2, .014, 1.15); wall(1.5, 1.07, .1, .014, 0); for (const e of [-.4, 0, .4]) wall(1.5 + e * .09, 1.13, .1, .014, PI / 2 - e);
      // the window, much too small and much too high
      { const v = -.2, h = 1.98, ww = .34, hh = .22, c0 = shadeOf(day ? '#9fd6f2' : '#22336c', 1), c1 = shadeOf(day ? '#e8f6ff' : '#4a62ad', 1), P = (o, k) => Q(bk + .012, h + k * hh, v + o * ww); quad('lamp', P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), [c1, c1, c0, c0], null, [J.dx, 0, J.dz]);
        if (day) for (const [o, q, w] of [[-.1, -.05, .1], [.02, -.02, .08], [-.02, -.07, .13]]) K.g('lamp', ball(), C('#ffffff'), bk + .014, h + q, v + o, .003, w * .45, w); else { K.g('lamp', cyl(18), C('#fff3cf'), bk + .015, h + .05, v + .13, .075, .003, .075, PI / 2); for (const [o, q] of [[-.2, .1], [-.08, -.02], [-.25, -.1], [.02, .13]]) K.b('lamp', .003, .014, .014, C('#ffffff'), bk + .015, h + q, v + o); }
        for (const e of [-1, 1]) { K.b('paint', .08, hh * 2 + .16, .07, C('#a5adb6'), bk + .04, h, v + e * (ww + .035)); K.b('paint', e < 0 ? .14 : .08, .07, ww * 2, C('#a5adb6'), bk + .04 + (e < 0 ? .03 : 0), h + e * (hh + .035), v); } for (const o of [-.17, 0, .17]) K.g('paint', cyl(8), dk, bk + .05, h, v + o, .015, hh * 2, .015);
        glowCard(...Q(bk + .02, h, v).slice(0, 3), J.dx, J.dz, 1.5, 1.3, shadeOf(day ? '#cfeaff' : '#7f9bff', day ? .22 : .4)); const f = K.P(-.15, -.1); floorCard('glow', f[0], y + .02, f[1], 1.5, 1.5, shadeOf(day ? '#fff0c8' : '#7f9bff', day ? .16 : .24)); const l = K.P(-.4, -.2); light(l[0], l[1], 3, day ? '#dcecff' : '#8fa8ff', day ? 1.1 : .9); }
      // a bulb in a cage under the ceiling, and the light on the way in front
      K.b('paint', .02, .3, .02, dk, .1, T - y - .15, .3); K.g('lamp', ball(), C('#ffeab8'), .1, T - y - .36, .3, .07, .08, .07); K.g('paint', cyl(10), dk, .1, T - y - .29, .3, .08, .03, .08); { const l = K.P(.1, .3), m = K.P(fr + .8, 0); light(l[0], l[1], 3, '#ffd9a0', day ? 1 : .8); light(m[0], m[1], 3, '#ffcf96', day ? .8 : .7); }
      { const [X, Z] = K.P(.1, .3); glowCard(X, T - .36, Z, J.dx, J.dz, .9, .9, shadeOf('#ffcf8a', .5 * GK)); }
      return { y, K, hw, a };
    }

    // ---------- the garbage chute: two hatches in the walls and the dumpster outside that both end in. The flaps and their puffs are in dressing() ----------
    const HATCH = { u: .2, top: 1.24, h: .76, w: .92 }, GREEN = '#3fa564', DGREEN = '#256b45'; // where the flap hangs (from the wall, from the floor) and its size
    // a rubbish bin with bunny ears, flat on a plane facing +x of the kit; s = half its height
    function binSign(K, y, u, h, v, s, col, hole) {
      const n0 = K.P(0, 0), n1 = K.P(1, 0), out = [n1[0] - n0[0], 0, n1[1] - n0[1]], F = (d, c, pts) => { const P = pts.map(([a, b]) => { const [X, Z] = K.P(u + d, v + a * s); return [X, y + h + b * s, Z]; }); for (let i = 1; i < P.length - 1; i += 2) quad('lamp', P[0], P[i], P[i + 1], P[Math.min(i + 2, P.length - 1)], c, null, out); };
      const oval = (cx, cy, rx, ry, t) => Array.from({ length: 10 }, (_, i) => { const a = i / 10 * PI * 2, x = Math.cos(a) * rx, z = Math.sin(a) * ry; return [cx + x * Math.cos(t) - z * Math.sin(t), cy + x * Math.sin(t) + z * Math.cos(t)]; });
      for (const e of [-1, 1]) { F(0, col, oval(e * .28, .74, .19, .42, -e * .2)); F(.004, hole, oval(e * .29, .73, .08, .28, -e * .2)); }
      F(.002, col, [[-.66, .2], [.66, .2], [.6, .4], [-.6, .4]]); F(.002, col, [[-.44, -.8], [.44, -.8], [.55, .12], [-.55, .12]]); for (const e of [-.26, 0, .26]) F(.006, hole, [[e - .05, -.64], [e + .05, -.64], [e * 1.12 + .05, -.02], [e * 1.12 - .05, -.02]]);
    }
    // slanted black and yellow on a bar, facing +x of the kit
    function hazard(K, y, u, h, v0, v1, w) { const n0 = K.P(0, 0), n1 = K.P(1, 0), out = [n1[0] - n0[0], 0, n1[1] - n0[1]], N = Math.round((v1 - v0) / .2), d = (v1 - v0) / N, P = (v, k) => { const [X, Z] = K.P(u, Math.max(v0, Math.min(v1, v))); return [X, y + h + k * w, Z]; }; for (let i = 0; i <= N; i++) { const a = v0 + i * d; quad('paint', P(a - d * .5, 0), P(a, 0), P(a + d * .5, 1), P(a, 1), C('#2b1a24'), null, out); } }
    function hatches() {
      const g1 = C(GREEN), g2 = C(DGREEN), yl = C('#ffd23f'), crm = C('#fff6e2'), dk = C('#0d070c'), { top, h, w, u } = HATCH;
      return M.chute.map(c => {
        const y = floorOf(c.x, c.z), x = c.x + .5 - c.dx * .5, z = c.z + .5 - c.dz * .5, a = Math.atan2(c.dz, c.dx), K = kit(x, y, z, a), lo = top - h, W2 = w / 2;
        // a deep frame round a black hole; the flap swings into the black, so nothing has to be cut out of the wall
        K.b('paint', .012, h + .1, w + .1, dk, .086, top - h / 2, 0); for (const e of [-1, 1]) { K.b('paint', .28, h + .34, .17, g1, .14, top - h / 2, e * (W2 + .085)); K.g('brass', ball(), white, .28, top + .09, e * (W2 + .085), .035); K.g('brass', ball(), white, .28, lo - .08, e * (W2 + .085), .035); }
        K.b('paint', .3, .2, w + .38, yl, .15, top + .1, 0); hazard(K, y, .302, top, -W2 - .19, W2 + .19, .2); K.b('paint', .34, .055, w + .42, g2, .17, top + .225, 0);
        K.b('paint', .38, .17, w + .38, yl, .19, lo - .085, 0); hazard(K, y, .382, lo - .17, -W2 - .19, W2 + .19, .17); K.b('paint', .4, .04, w + .4, crm, .2, lo + .012, 0); K.b('paint', .24, lo - .17, w + .1, g2, .12, (lo - .17) / 2, 0);
        // the round sign over it, lit like a lamp so that it can be found by night
        const sh = Math.min(2.05, G.ceil[c.z * W.w + c.x] - y - .5); K.g('paint', cyl(30), g2, .1, sh, 0, .46, .08, .46, PI / 2); K.g('lamp', cyl(30), C('#fff6e2'), .125, sh, 0, .43, .05, .43, PI / 2); K.g('lamp', cyl(30), shadeOf('#35b56a', day ? 1 : .8), .15, sh, 0, .37, .02, .37, PI / 2); binSign(K, y, .165, sh - .04, 0, .27, C('#fffaf0'), shadeOf('#1f7d49', .8));
        for (const e of [-1, 1]) K.b('paint', .05, sh - .4 - top - .2, .05, g2, .06, (sh - .4 + top + .25) / 2, e * .2);
        const [gx, gz] = K.P(.09, 0); glowCard(gx, y + sh, gz, c.dx, c.dz, 2.5, 2.3, shadeOf('#7dffb0', .5 * GK)); const [lx, lz] = K.P(.9, 0); light(lx, lz, 3.6, '#e6ffd2', day ? 1.6 : 1.15);
        // a striped mat in front, and what missed the hole
        for (let i = 0; i < 6; i++) K.b('paint', .4, .012, .2, i % 2 ? C('#2b1a24') : yl, .68, .008, -.5 + i * .2); blob(...(q => [q[0], y, q[1]])(K.P(.25, 0)), c.dx ? .9 : 1.7, c.dx ? 1.7 : .9);
        for (const [a2, b2, s] of [[.42, .72, .07], [.3, -.76, .06]]) K.g('paint', G3('scrap', () => new THREE.DodecahedronGeometry(1, 0)), crm, a2, s, b2, s, s * .85, s, .4, a2 * 9);
        return { x, y, z, a };
      });
    }
    function dumpster() {
      const c = M.bin, y = floorOf(Math.floor(c.x + .5), Math.floor(c.z)), K = kit(c.x + .5 - c.dx * .5, y, c.z + .5 - c.dz * .5, Math.atan2(c.dz, c.dx)), g1 = C(GREEN), g2 = C(DGREEN), yl = C('#ffd23f'), dk = C('#2b1a24');
      const V = (u, h, v) => { const [X, Z] = K.P(u, v); return [X, y + h, Z]; }, ring4 = (u0, u1, h, v) => [V(u0, h, -v), V(u1, h, -v), V(u1, h, v), V(u0, h, v)]; blob(...V(.55, 0, 0), c.dx ? 1.8 : 2.8, c.dx ? 2.8 : 1.8);
      solid('paint', ring4(.2, .82, .17, .78), ring4(.12, .96, .95, .92), g1); K.b('paint', .96, .1, 1.98, g2, .54, .98, 0); K.b('paint', .8, .02, 1.78, dk, .54, 1.035, 0); for (const v of [-.6, 0, .6]) K.b('paint', .05, .62, .07, g2, .925, .58, v, -.17); // ribs lean with the front
      for (const v of [-.64, .64]) for (const u of [.3, .74]) K.wheel(u, .09, v, .09, .09, dk); for (const e of [-1, 1]) K.b('paint', .34, .07, .1, yl, .55, .74, e * .95); { const e = K.b; e('paint', .05, .2, 1.9, yl, 1.0, .86, 0); hazard(K, y, 1.027, .76, -.95, .95, .2); }
      K.g('paint', cyl(24), C('#fff6e2'), .925, .45, 0, .25, .05, .25, PI / 2 - .17); binSign(K, y, .985, .43, 0, .18, C(DGREEN), C('#fff6e2'));
      for (const [u, v, s, col] of [[.62, -.5, .27, '#5a3a72'], [.42, .02, .3, '#6b4785'], [.68, .36, .25, '#4b3160'], [.4, .66, .22, '#5a3a72']]) { K.g('paint', ball(), C(col), u, 1.06, v, s, s * .82, s); K.g('paint', cone(), C(col), u, 1.06 + s * .86, v, .06, .1, .06); } // full bags
      { const [X, Z] = K.P(.78, -.02); tmp.rotation.set(0, 0, .5); geo('paint', cone(), C('#ef7f33'), X, y + 1.18, Z, .09, .34, .09, .5, 0, .4); for (const e of [-.4, 0, .4]) geo('paint', ball(), C('#5cb85a'), X - .1 + e * .1, y + 1.42, Z + .1, .025, .13, .025, e, 0, e); }
      for (const e of [-1, 1]) { const v = e * .46; K.g('paint', cyl(18), g1, .16, 2.02, v, .23, 1.36, .23, .42); for (const t of [-.62, .02, .64]) K.g('paint', cyl(18), g2, .16 - Math.sin(.42) * t, 2.02 + Math.cos(.42) * t, v, .265, .08, .265, .42); K.b('paint', .08, .7, .7, g2, .04, 2.5, v); } // one fat pipe for each hatch
      const [lx, lz] = K.P(1.5, 0); light(lx, lz, 3.2, '#e6ffd2', day ? .6 : .9);
    }

    // ---------- wall decoration ----------
    const ry = r => Math.atan2(r.nx, r.nz); // turns something that faces +z to face the room
    function lamp(x, y, z, r) {
      const at2 = d => [x + r.nx * d, z + r.nz * d], h = y + Math.min(2.25, (r.top || H) - y - 1.25);
      let [px, pz] = at2(.03); geo('brass', cyl(16), white, px, h, pz, .12, .06, .17, PI / 2, 0, 0);
      light(x + r.nx * .7, z + r.nz * .7, 4.2, '#ffb066', 1.05);
      cbox('brass', ...[px, h - .22, pz], r.nx ? .06 : .13, .44, r.nx ? .13 : .06, white);
      [px, pz] = at2(.15); cbox('brass', px, h - .14, pz, r.nx ? .26 : .05, .05, r.nx ? .05 : .26, white);
      [px, pz] = at2(.25); geo('brass', cyl(16), white, px, h - .06, pz, .1, .1, .1); geo('lamp', ball(), C('#ffe2ad'), px, h + .11, pz, .145, .17, .145);
      geo('brass', cyl(16), white, px, h + .285, pz, .055, .04, .055);
      [px, pz] = at2(.035); glowCard(px, h + .2, pz, r.nx, r.nz, 2.5, 2.9, shadeOf('#ffb066', .62 * GK));
      [px, pz] = at2(.75); floorCard('glow', px, y + .02, pz, r.nx ? 1.5 : 2.2, r.nx ? 2.2 : 1.5, shadeOf('#ffb066', .2 * GK));
    }
    function banner(x, y, z, r, kind) {
      const w = .92, y1 = H - .72, y0 = Math.max(y + 1.3, y1 - 2), n = 8, tx = r.nz ? 1 : 0, tz = r.nx ? 1 : 0;
      const flip = r.nx > 0 || r.nz < 0 ? -1 : 1; // keep the design unmirrored from the room side
      const wave = t => .09 + Math.sin(t * PI * 3 + kind) * .022;
      const P = (t, h) => { const o = (t - .5) * w, d = wave(t) * (1.15 - .3 * (h - y0) / (y1 - y0)); return [x + tx * o + r.nx * d, h, z + tz * o + r.nz * d]; };
      for (let i = 0; i < n; i++) {
        const a = i / n, b = (i + 1) / n, cut = t => y0 + (.5 - Math.abs(t - .5)) * .42; // swallow tail
        const U = t => (kind + .012 + .976 * (flip > 0 ? t : 1 - t)) / 4, V = h => 1 - (y1 - h) / (y1 - y0);
        quad('banner', P(a, cut(a)), P(b, cut(b)), P(b, y1), P(a, y1), white, [U(a), V(cut(a)), U(b), V(cut(b)), U(b), 1, U(a), 1], [r.nx, 0, r.nz]);
      }
      const rx = x + r.nx * .1, rz = z + r.nz * .1;
      geo('brass', cyl(10), white, rx, y1 + .02, rz, .032, 1.12, .032, r.nx ? PI / 2 : 0, 0, r.nz ? PI / 2 : 0);
      for (const e of [-1, 1]) geo('brass', ball(), white, rx + tx * .58 * e, y1 + .02, rz + tz * .58 * e, .06);
    }
    function plaque(x, y, z, r, h) { // round painted relief, high on the wall
      const a = ry(r), cy = y + Math.min(2.35, (H - y) * .56), o = new THREE.Object3D(); o.position.set(x, cy, z); o.rotation.y = a; o.updateMatrix();
      const put = (k, g, col, lx, ly, lz, sx, sy, sz, rz, rx) => { _t.set(lx, ly, lz).applyMatrix4(o.matrix); const X = _t.x, Y = _t.y, Z = _t.z; tmp.position.set(X, Y, Z); tmp.rotation.set(0, a, 0); tmp.rotateZ(rz || 0); tmp.rotateX(rx || 0); geo(k, g, col, X, Y, Z, sx, sy, sz, tmp.rotation.x, tmp.rotation.y, tmp.rotation.z); };
      put('brass', cyl(28), white, 0, 0, .03, .46, .06, .46, 0, PI / 2); put('paint', cyl(28), C(h > .86 ? '#6d1f45' : '#1f7f7c'), 0, 0, .05, .4, .06, .4, 0, PI / 2);
      for (let i = 0; i < 7; i++) { const t = i * PI * 2 / 7; put('paint', ball(), C('#fbeee3'), Math.sin(t) * .2, Math.cos(t) * .2, .08, .062, .14, .035, -t); }
      put('brass', ball(), white, 0, 0, .09, .085, .085, .05);
    }
    const tmp = new THREE.Object3D(); tmp.rotation.order = 'XYZ';

    // ---------- loot ----------
    const views = {};
    const std = (hex, o) => keep(new THREE.MeshPhongMaterial({ color: C(hex), shininess: 30, specular: 0x221a14, ...o }));
    const brassM = keep(new THREE.MeshPhongMaterial({ color: C('#d99a35'), specular: C('#ffe6a8'), shininess: 60, emissive: C('#5e3510'), emissiveIntensity: .7 }));
    const mesh = (g, m, x, y, z, parent, sh) => { const o = new THREE.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); if (sh !== false) o.castShadow = o.receiveShadow = true; (parent || group).add(o); return o; };
    function painting(l, [x, z], y, w, r) {
      const big = l.seed > 99 && PIC[l.seed - 100], h = big ? Math.min(big[1], w * big[1] / big[0] * 1.2) : Math.min(1.25, w * .72), cy = y + Math.max(1.68, h / 2 + .62), a = ry(r), t = .13, edge = l.prize || l.master ? 'brass' : 'paint';
      light(x + r.nx * .8, z + r.nz * .8, 2.6 + w * .5, '#ffc98a', .85); const col = l.prize ? white : C([inkC, '#175f5e', '#7a3b22'][Math.floor(hash(l.id || 0, 7, W.i) * 3)]);
      const tx = r.nz ? 1 : 0, tz = r.nx ? 1 : 0;
      const S = (o0, o1) => ({ ax: x + tx * o0, az: z + tz * o0, bx: x + tx * o1, bz: z + tz * o1, nx: r.nx, nz: r.nz, ya: cy, yb: cy });
      mould(edge, S(-w / 2, w / 2), 0, .1, h / 2 - t, h / 2, col); mould(edge, S(-w / 2, w / 2), 0, .1, -h / 2, -h / 2 + t, col);
      mould(edge, S(-w / 2, -w / 2 + t), 0, .1, -h / 2 + t, h / 2 - t, col); mould(edge, S(w / 2 - t, w / 2), 0, .1, -h / 2 + t, h / 2 - t, col);
      const q = t - .035, e = .035; // thin inner slip
      mould('paint', S(-w / 2 + q, w / 2 - q), 0, .085, h / 2 - q - e * 2, h / 2 - q, C('#fff3dc')); mould('paint', S(-w / 2 + q, w / 2 - q), 0, .085, -h / 2 + q, -h / 2 + q + e * 2, C('#fff3dc'));
      mould('paint', S(-w / 2 + q, -w / 2 + q + e * 2), 0, .085, -h / 2 + q, h / 2 - q, C('#fff3dc')); mould('paint', S(w / 2 - q - e * 2, w / 2 - q), 0, .085, -h / 2 + q, h / 2 - q, C('#fff3dc'));
      mould('paint', S(-w / 2 + .1, w / 2 - .1), 0, .02, -h / 2 + .1, h / 2 - .1, C('#4a1730')); // bare backing once it is gone
      geo('brass', ball(), white, x + r.nx * .04, cy + h * .22, z + r.nz * .04, .025);
      mould('brass', S(-.16, .16), .05, .07, -h / 2 - .17, -h / 2 - .07, white); // name plate
      // picture light
      mould('brass', S(-.03, .03), 0, .24, h / 2 + .13, h / 2 + .17, white); mould('brass', S(-.42, .42), .18, .28, h / 2 + .1, h / 2 + .19, white); mould('lamp', S(-.38, .38), .2, .265, h / 2 + .085, h / 2 + .1, C('#ffe9c0'));
      glowCard(x + r.nx * .034, cy + h * .25, z + r.nz * .034, r.nx, r.nz, w * 1.7, h * 2.3, shadeOf(l.prize ? '#2fd0c4' : '#ffb066', .55 * GK));
      const iw = w - t * 2 - .07, ih = h - t * 2 - .07, ct = tex(MH.art.paint(l.seed, big && w > 2 ? 768 : big && h > w ? 400 : 512, Math.round((big && w > 2 ? 768 : big && h > w ? 400 : 512) * ih / iw)), true); ct.anisotropy = 4; keep(ct);
      const m = mesh(keep(new THREE.PlaneGeometry(iw, ih)), keep(new THREE.MeshLambertMaterial({ map: ct, emissive: 0xffffff, emissiveMap: ct, emissiveIntensity: M ? day ? .2 : .42 : .1 })), 0, 0, 0, group, false);
      put(m, x + r.nx * .05, cy, z + r.nz * .05);
      m.rotation.y = a; views[l.id] = { l, o: m, pic: { ct, iw, ih }, x: x + r.nx * .3, y: cy, z: z + r.nz * .3, w: w * .5, h: h * .45, tx, tz, nx: r.nx, nz: r.nz };
    }
    // fit a group from art.js into a height and width, standing at y=0, with meshes sharing a material merged
    function fit(g, height, width) {
      const out = new THREE.Group(), by = new Map(); g.updateMatrixWorld(true);
      const bb = new THREE.Box3(); g.traverse(o => { const p = o.isMesh && o.geometry.attributes.position; if (p) for (let i = 0; i < p.count; i++) bb.expandByPoint(_a.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld)); }); // every corner, so that tilted parts still touch the ground
      const size = bb.getSize(new V3()), k = Math.min(height / (size.y || 1), width / (Math.max(size.x, size.z) || 1));
      const M = new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2)), mm = new THREE.Matrix4();
      g.traverse(o => {
        if (!o.isMesh) return;
        const mat = o.material; if (Array.isArray(mat) || o.isInstancedMesh || o.isSkinnedMesh) return;
        let B = by.get(mat); if (!B) by.set(mat, B = { p: [], n: [], u: [], c: [] });
        const s = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, p = s.attributes.position, n = s.attributes.normal, u = s.attributes.uv, c = s.attributes.color; mm.multiplyMatrices(M, o.matrixWorld);
        const nm = new THREE.Matrix3().getNormalMatrix(mm), flip = mm.determinant() < 0;
        for (let i = 0; i < p.count; i++) { const j = flip ? i - i % 3 + [0, 2, 1][i % 3] : i; _a.fromBufferAttribute(p, j).applyMatrix4(mm); if (n) _b.fromBufferAttribute(n, j).applyMatrix3(nm).normalize(); else _b.set(0, 1, 0); B.p.push(_a.x, _a.y, _a.z); B.n.push(_b.x, _b.y, _b.z); B.u.push(u ? u.getX(j) : 0, u ? u.getY(j) : 0); if (c) B.c.push(c.getX(j), c.getY(j), c.getZ(j)); }
        keep(o.geometry);
      });
      for (const [mat, B] of by) { keep(mat); if (mat.map) keep(mat.map); const m = mesh(keep(toGeo(B, mat.vertexColors)), mat, 0, 0, 0, out); if (mat.transparent) m.castShadow = false; }
      return out;
    }
    function toGeo(B, colours) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(B.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(B.u, 2));
      if (colours !== false && B.c.length === B.p.length) g.setAttribute('color', new THREE.Float32BufferAttribute(B.c, 3));
      return g;
    }
    // which way something on a tile should face: towards its open neighbour
    function facing(tx, tz, l) {
      if (l && (l.nx || l.nz)) return [l.nx, l.nz];
      const y = floorOf(tx, tz); let best = [0, 1], bs = -1;
      for (const [dx, dz] of DIRS) { let s = 0; for (let k = 1; k < 5; k++) { if (isWall(at(W, tx + dx * k, tz + dz * k)) || Math.abs(floorOf(tx + dx * k, tz + dz * k) - y) > .1) break; s++; } if (s > bs) { bs = s; best = [dx, dz]; } }
      return best;
    }
    allRuns(); for (const s of WC) cubicle(s); const guardRoom = M && M.desk ? security() : null, cell = M && M.jail ? jail() : null, board = M && M.power ? switchboard() : null, holes = M && M.chute ? hatches() : []; if (M && M.bin) dumpster();
    let safe = null;
    for (const l of W.loot) {
      const tx = Math.floor(l.x), tz = Math.floor(l.z), x = tx + .5, z = tz + .5;
      if (l.k === 'v' || l.k === 's') {
        const y = floorOf(tx, tz), ph = l.k === 'v' ? .72 : .8, trim = l.prize ? 'brass' : 'paint';
        blob(x, y, z, 1.25); floorCard('shade', x, y + ph + (l.k === 'v' ? .047 : .049), z, l.k === 'v' ? .56 : .62, l.k === 'v' ? .56 : .62, white, [.51, .02, .99, .02, .99, .98, .51, .98]); // where the piece touches its stand
        light(x, z, 2.2, '#ffd9a0', .55);
        if (l.k === 'v') { // round drum
          geo('paint', cyl(28), C('#8e3446'), x, y + .06, z, .39, .12, .39); geo('paint', cyl(28), C(cream), x, y + ph / 2, z, .31, ph, .31);
          geo('brass', cyl(28), white, x, y + .14, z, .335, .04, .335); geo('brass', cyl(28), white, x, y + ph - .07, z, .335, .035, .335); geo('paint', cyl(28), C('#fff8f0'), x, y + ph, z, .39, .09, .39);
        } else { // square block
          cbox('paint', x, y, z, .74, .12, .74, C('#8e3446')); cbox('paint', x, y + .12, z, .56, ph - .17, .56, C(cream)); cbox(trim, x, y + ph - .09, z, .64, .04, .64, trim === 'brass' ? white : C('#e2705c')); cbox('paint', x, y + ph - .05, z, .72, .095, .72, C('#fff8f0'));
          for (const [dx, dz] of DIRS) mould('paint', { ax: x + dx * .28 - dz * .19, az: z + dz * .28 - dx * .19, bx: x + dx * .28 + dz * .19, bz: z + dz * .28 + dx * .19, nx: dx, nz: dz, ya: y, yb: y }, 0, .02, .24, ph - .2, C('#f6cbb5'));
        }
        const crown = l.prize && l.k === 's' && LV, o = fit(l.k === 'v' ? MH.art.vase(l.seed) : crown ? MH.art.regent() : MH.art.trinket(l.seed), l.k === 'v' ? .74 : crown ? .8 : .66, .62); put(o, x, y + ph + (l.k === 'v' ? .044 : .045), z);
        const f = facing(tx, tz, l); o.rotation.y = -Math.atan2(f[1], f[0]); views[l.id] = { l, o, x, y: y + ph + .4, z, w: .3, h: .32, spin: l.k === 's' && l.prize, gy: y + ph + .045, top: y + ph + .045, crown };
      } else if (l.k === 'S') {
        const y = floorOf(tx, tz), f = facing(tx, tz, l), a = -Math.atan2(f[1], f[0]), g = new THREE.Group(); put(g, x, y, z); g.rotation.y = a; blob(x, y, z, 1.6); light(x + f[0], z + f[1], 3, '#5fe0d2', .7);
        // body faces +x in its own space
        const steel = std('#4d8b96', { shininess: 70, specular: C('#9fd8dc') }), dark = std('#6d1f45'), inner = keep(new THREE.MeshLambertMaterial({ color: C('#3a1230') })), bx = (sx, sy, sz, m, px, py, pz, p) => mesh(G3(`b${sx},${sy},${sz}`, () => new THREE.BoxGeometry(sx, sy, sz)), m, px, py, pz, p || g);
        bx(.94, .12, .96, dark, 0, .06, 0); bx(.86, .1, .92, steel, -.02, .17, 0); bx(.86, .1, .92, steel, -.02, 1.09, 0); bx(.86, .84, .1, steel, -.02, .63, .41); bx(.86, .84, .1, steel, -.02, .63, -.41); bx(.1, .84, .74, inner, -.38, .63, 0); bx(.9, .07, .98, brassM, -.02, 1.17, 0);
        const cush = bx(.5, .08, .6, std('#e2705c'), -.05, .26, 0); cush.castShadow = false;
        const door = new THREE.Group(); door.position.set(.42, .63, -.36); g.add(door);
        bx(.1, .82, .72, steel, 0, 0, .36, door); bx(.03, .64, .54, std('#69a9b1', { shininess: 70 }), .06, 0, .36, door);
        const dial = new THREE.Group(); dial.position.set(.08, .04, .36); door.add(dial);
        const dc = mesh(cyl(28), brassM, .02, 0, 0, dial); dc.scale.set(.17, .06, .17); dc.rotation.z = PI / 2; const dk = mesh(cyl(20), std('#fff3dc'), .055, 0, 0, dial); dk.scale.set(.12, .02, .12); dk.rotation.z = PI / 2;
        const kn = mesh(G3('knob', () => new THREE.BoxGeometry(.05, .2, .045)), dark, .08, 0, 0, dial); const tip = mesh(ball(), std('#ff4d5e', { emissive: C('#ff4d5e'), emissiveIntensity: .5 }), .075, .09, 0, dial, false); tip.scale.setScalar(.022);
        const bulbs = [0, 1, 2].map(i => { const m = std('#7a4a54'); const b = mesh(ball(), m, .08, .27, .24 + i * .12, door, false); b.scale.setScalar(.034); return m; });
        const hd = mesh(cyl(12), brassM, .1, -.2, .36, door); hd.scale.set(.022, .3, .022); hd.rotation.x = PI / 2;
        for (const s of [-.28, .28]) { const hg = mesh(cyl(12), brassM, .03, s, -.02, door); hg.scale.set(.045, .16, .045); }
        const gem = mesh(G3('gem', () => new THREE.OctahedronGeometry(.17, 0)), std('#2fd0c4', { emissive: C('#2fd0c4'), emissiveIntensity: .55, flatShading: true, shininess: 90, specular: 0xffffff }), 0, .52, 0, g); gem.scale.set(1, 1.25, 1);
        safe = { l, door, dial, bulbs, gem, open: l.got ? 1 : 0 }; views[l.id] = { l, x: x + f[0] * .55, y: y + .7, z: z + f[1] * .55, w: .42, h: .42, tx: Math.abs(f[1]), tz: Math.abs(f[0]) };
      }
    }

    // ---------- columns and large sculptures ----------
    const lathe = pts => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), M ? 14 : 28);
    const lowG = () => G3('colLow', () => lathe([[.4, 0], [.42, .03], [.42, .08], [.37, .12], [.36, .16], [.385, .19], [.385, .23], [.33, .27], [.3, .3]]));
    const capG = () => G3('colCap', () => lathe([[.27, 0], [.31, .02], [.31, .06], [.275, .08], [.285, .14], [.34, .26], [.42, .34], [.44, .4]]));
    const shaftG = () => G3('colShaft', () => { // shallow flutes
      const g = new THREE.CylinderGeometry(.27, .3, 1, M ? 18 : 48, 1, true), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), k = 1 - .045 * (.5 + .5 * Math.cos(Math.atan2(z, x) * 12)); p.setX(i, x * k); p.setZ(i, z * k); } g.computeVertexNormals(); return g;
    });
    for (let z = 0; z < W.h; z++) for (let x = 0; x < W.w; x++) {
      const k = G.kind[z * W.w + x], y = floorOf(x, z), cx = x + .5, cz = z + .5;
      if (k === 2) {
        blob(cx, y, cz, 1.6); cbox('paint', cx, y, cz, .9, .16, .9, C('#8e3446')); geo('paint', lowG(), C('#fff8f0'), cx, y + .16, cz, 1);
        geo('paint', shaftG(), C('#fdeadb'), cx, (y + .45 + H - .56) / 2, cz, 1, H - .56 - y - .45, 1); geo('brass', ring(), white, cx, y + .47, cz, .27, .27, .27, PI / 2);
        geo('paint', capG(), C('#e98773'), cx, H - .58, cz, 1); cbox('paint', cx, H - .19, cz, .94, .2, .94, C('#fff8f0'));
      }
    }
    G.art.forEach(([x, z], i) => {
      const y = floorOf(x, z), cx = x + .5, cz = z + .5; blob(cx, y, cz, 1.9);
      cbox('paint', cx, y, cz, .98, .14, .98, C('#175f5e')); geo('paint', cyl(8), C('#2f9d96'), cx, y + .33, cz, .5, .38, .5, 0, PI / 8); cbox('paint', cx, y + .5, cz, .94, .1, .94, C('#fff8f0'));
      const o = fit(MH.art.sculpture(((W.i || 0) * 3 + i) % 8), 1.95, 1.15); add(o, cx, y + .6, cz); o.rotation.y = hash(x, z) * 6.28;
    });

    if (M) props();
    // ---------- plinths, switch, key, doors ----------
    for (const p of W.plinths) { // empty stand with a brass rim, waiting for a statue; the thief can hop on
      const y = floorOf(Math.floor(p.x), Math.floor(p.z)), T = MH.PLINTH || .45; blob(p.x, y, p.z, 1.5);
      geo('paint', cyl(32), C('#175f5e'), p.x, y + .06, p.z, .47, .12, .47); geo('paint', cyl(32), C('#2f9d96'), p.x, y + T / 2, p.z, .4, T - .1, .4); geo('paint', cyl(32), C('#fff8f0'), p.x, y + T - .045, p.z, .46, .09, .46);
      geo('brass', ring(), white, p.x, y + T - .1, p.z, .425, .425, .2, PI / 2); geo('brass', ring(), white, p.x, y + .13, p.z, .42, .42, .2, PI / 2);
      for (const s of [-1, 1]) for (let i = -1; i < 2; i++) { const a = i * .55, L = .15, c = Math.cos(a), q = Math.sin(a), o = [p.x - .05, p.z + s * .13], n = .018, h = y + T + .004 + i * .0008; quad('paint', [o[0] + q * n, h, o[1] - c * n], [o[0] - q * n, h, o[1] + c * n], [o[0] + c * L - q * n, h, o[1] + q * L + c * n], [o[0] + c * L + q * n, h, o[1] + q * L - c * n], C('#e2705c'), null, [0, 1, 0]); } // bird prints
    }
    let lever = null;
    if (W.sw) {
      const tx = Math.floor(W.sw.x), tz = Math.floor(W.sw.z), y = floorOf(tx, tz), f = facing(tx, tz), g = new THREE.Group(), x = tx + .5, z = tz + .5; put(g, x, y, z); g.rotation.y = -Math.atan2(f[1], f[0]); blob(x, y, z, 1.2); light(x, z, 2.4, '#ff8a4a', .6);
      const plum = std('#6d1f45'), crm = std(cream), B = (sx, sy, sz, m, px, py, pz) => mesh(G3(`b${sx},${sy},${sz}`, () => new THREE.BoxGeometry(sx, sy, sz)), m, px, py, pz, g);
      B(.62, .1, .8, plum, 0, .05, 0); B(.46, .95, .64, std(teal), 0, .55, 0); B(.54, .08, .72, brassM, 0, 1.05, 0); B(.03, .62, .46, crm, .24, .62, 0); B(.04, .4, .07, plum, .25, .66, 0);
      const arm = new THREE.Group(); arm.position.set(.25, .66, 0); g.add(arm); const rod = mesh(cyl(10), brassM, .13, 0, 0, arm); rod.scale.set(.025, .26, .025); rod.rotation.z = PI / 2; const kb = mesh(ball(), std('#ff7a3c', { emissive: C('#ff7a3c'), emissiveIntensity: .35 }), .28, 0, 0, arm); kb.scale.setScalar(.07);
      const bm = std('#ff7a3c', { emissive: C('#ff7a3c') }), bulb = mesh(ball(), bm, 0, 1.14, 0, g, false); bulb.scale.setScalar(.09);
      lever = { arm, bm, k: W.power === false ? 1 : 0 };
    }
    const glowT = keep(tex(glowCanvas())), glowSprite = (hex, s, o) => { const m = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glowT, color: C(hex), transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending }))); m.scale.setScalar(s); return m; };
    let key = null;
    if (W.keyAt) {
      const g = new THREE.Group(), y = floorOf(Math.floor(W.keyAt.x), Math.floor(W.keyAt.z)); key = { g, y: y + .47 }; put(g, W.keyAt.x, key.y, W.keyAt.z); light(W.keyAt.x, W.keyAt.z, 2.4, '#ffc861', .8);
      geo('paint', cyl(24), C('#6d1f45'), W.keyAt.x, y + .05, W.keyAt.z, .24, .1, .24); geo('paint', ball(), C('#e2705c'), W.keyAt.x, y + .13, W.keyAt.z, .23, .07, .23); blob(W.keyAt.x, y, W.keyAt.z, .8);
      const bow = mesh(ring(), brassM, 0, .2, 0, g); bow.scale.set(.13, .13, .22); const sh = mesh(cyl(12), brassM, 0, -.07, 0, g); sh.scale.set(.03, .32, .03);
      for (const [yy, w] of [[-.2, .13], [-.11, .09]]) { const t = mesh(b1(), brassM, w / 2, yy, 0, g); t.scale.set(w, .055, .045); }
      const j = mesh(ball(), std('#2fd0c4', { emissive: C('#2fd0c4'), emissiveIntensity: .5 }), 0, .345, 0, g); j.scale.setScalar(.04); g.add(glowSprite('#ffc861', 1.1, .5));
      geo('brass', ring(), white, W.keyAt.x, y + .02, W.keyAt.z, .3, .3, .12, PI / 2); floorCard('glow', W.keyAt.x, y + .025, W.keyAt.z, 1.5, 1.5, shadeOf('#ffc861', .4));
    }
    const doors = W.doors.map(d => {
      const tx = Math.floor(d.x), tz = Math.floor(d.z), y = floorOf(tx, tz), X = d.axis === 'x', L = lookOf(tx, tz), cx = tx + .5, cz = tz + .5, twin = X ? [at(W, tx - 1, tz) === 'D', at(W, tx + 1, tz) === 'D'] : [at(W, tx, tz - 1) === 'D', at(W, tx, tz + 1) === 'D'], far = twin[0]; // a pair of doors opens from the middle
      box('wall', tx, y + DOOR_H, tz, tx + 1, H, tz + 1, C(L[0])); // wall above the opening
      for (const s of [-1, 1]) { // jambs and head on both faces
        const n = { nx: X ? 0 : s, nz: X ? s : 0 }, e = X ? { ax: tx, bx: tx + 1, az: cz + s * .5, bz: cz + s * .5 } : { az: tz, bz: tz + 1, ax: cx + s * .5, bx: cx + s * .5 };
        const S = { ...e, ...n, ya: y, yb: y }; mould('paint', S, -.02, .09, DOOR_H - .1, DOOR_H + .16, C('#fff8f0'), .16); mould('brass', S, 0, .12, DOOR_H + .16, DOOR_H + .22, white, .2);
        mould('paint', { ...S, ya: H, yb: H }, 0, .2, -.16, 0, C(cream)); mould('paint', { ...S, ya: H, yb: H }, 0, .13, -.3, -.16, C('#fff8f0'));
        for (const t of [0, 1]) if (!twin[t]) { const px = X ? tx + t : e.ax, pz = X ? e.az : tz + t; mould('paint', { ax: px - (X ? .09 : 0), bx: px + (X ? .09 : 0), az: pz - (X ? 0 : .09), bz: pz + (X ? 0 : .09), ...n, ya: y, yb: y }, -.02, .085, 0, DOOR_H - .1, C('#fff8f0')); }
      }
      const g = new THREE.Group(); put(g, X ? tx + (far ? .98 : .02) : cx, y, X ? cz : tz + (far ? .98 : .02)); const base = (X ? 0 : -PI / 2) + (far ? PI : 0); g.rotation.y = base;
      const B = (sx, sy, sz, m, px, py, pz) => mesh(G3(`b${sx},${sy},${sz}`, () => new THREE.BoxGeometry(sx, sy, sz)), m, px, py, pz, g), slab = std('#8e3446'), pan = std('#b4505a');
      B(.96, DOOR_H - .02, .12, slab, .48, DOOR_H / 2, 0); for (const s of [-1, 1]) { B(.7, .8, .03, pan, .48, .58, s * .065); B(.7, .95, .03, pan, .48, 1.62, s * .065); B(.15, .26, .03, brassM, .82, 1.06, s * .085); const kn = mesh(ball(), brassM, .82, 1.12, s * .13, g); kn.scale.setScalar(.055); const kh = mesh(ball(), slab, .82, 1.01, s * .1, g, false); kh.scale.set(.022, .035, .012); }
      return { d, g, base, turn: far ? -1.72 : 1.72, k: d.open ? 1 : 0 };
    });

    // ---------- planters in quiet corners ----------
    const busy = (x, z) => { if (M && (M.wc || []).concat(M.cctv || [], (M.eat || []).map(e => ({ x: e[0], z: e[1] })), M.chute || [], [{ x: M.party.c[0], z: M.party.c[1] }]).some(o => Math.hypot(o.x + .5 - x, o.z + .5 - z) < 1.7)) return true; for (const o of [W.start, W.ex, W.sw, W.keyAt, ...W.loot, ...W.doors, ...W.plinths]) if (o && Math.hypot(o.x - x, o.z - z) < 1.6) return true; return false; };
    let plants = 0;
    for (let z = 1; z < W.h - 1; z++) for (let x = 1; x < W.w - 1; x++) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      if (!'.'.includes(at(W, x, z)) || stairOf(x, z) || !isWall(at(W, x + sx, z)) || !isWall(at(W, x, z + sz)) || isWall(at(W, x - sx, z)) || isWall(at(W, x, z - sz)) || plants > (M ? 24 : 9) || (M && (lookOf(x, z) === STYLES.jail || lookOf(x, z) === STYLES.cellar)) || (M && (roofAt(x, z) === 'low' || /tiles|paint/.test(lookOf(x, z).w))) || hash(x, z, 5) > .7) continue;
      const px = x + .5 + sx * .27, pz = z + .5 + sz * .27, y = floorOf(x, z); if (busy(px, pz)) continue; plants++;
      blob(px, y, pz, .8); geo('paint', G3('pot', () => lathe([[0, 0], [.13, 0], [.14, .03], [.19, .28], [.21, .29], [.21, .35], [.17, .35], [.16, .3], [0, .3]])), C(plants % 2 ? '#e2705c' : '#fff3dc'), px, y, pz, 1);
      const leaf = G3('leaf', () => { const g = new THREE.SphereGeometry(1, 8, 6); g.translate(0, 1, 0); return g; });
      for (let i = 0; i < 9; i++) { const a = i * 2.4, t = i < 3 ? .12 : .42 + (i % 3) * .1; geo('paint', leaf, C(i % 2 ? '#2f9d86' : '#1f7f74'), px, y + .28, pz, .055, .3 + (i % 4) * .05, .02, t * Math.cos(a), a, t * Math.sin(a)); }
    }

    // ---------- glass roof ----------
    const RISE = 2.6, RD = M ? 33.5 : W.h, arcY = x => H + Math.sin(Math.max(0, Math.min(1, x / W.w)) * PI) * RISE, SEG = 14, iron = C(M ? '#9fb4b8' : '#cfe6df');
    const beam = (a, b, w, h) => { // upright bar between two points
      const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz) || 1, ox = -dz / L * w / 2, oz = dx / L * w / 2, R = q => [[a[0] + ox, a[1] + q, a[2] + oz], [b[0] + ox, b[1] + q, b[2] + oz], [b[0] - ox, b[1] + q, b[2] - oz], [a[0] - ox, a[1] + q, a[2] - oz]]; solid('iron', R(0), R(h), iron);
    };
    if (M) ceilings(); if (!LV) {
    const ribs = Math.max(3, Math.round(RD / 2.4));
    for (let i = 0; i <= ribs; i++) { const z = i / ribs * RD, big = i % 2 ? .1 : .17; for (let s = 0; s < SEG; s++) { const x0 = s / SEG * W.w, x1 = (s + 1) / SEG * W.w; beam([x0, arcY(x0), z], [x1, arcY(x1), z], big, big * 1.2); } }
    for (let s = 0; s <= SEG; s += 2) { const x = s / SEG * W.w; beam([x, arcY(x) + .02, 0], [x, arcY(x) + .02, RD], .09, .09); }
    for (let s = 0; s < SEG; s++) { const x0 = s / SEG * W.w, x1 = (s + 1) / SEG * W.w; quad('roof', [x0, arcY(x0) + .1, 0], [x1, arcY(x1) + .1, 0], [x1, arcY(x1) + .1, RD], [x0, arcY(x0) + .1, RD], C('#7fd6d2')); for (const z of [0, RD]) if (s && s % 2 === 0) box('iron', x0 - .04, H, z - .04, x0 + .04, arcY(x0), z + .04, iron); }
    }

    // ---------- beams ----------
    const BH = [.28, .68, 1.08];
    const beams = W.las.map(l => {
      const dx = l.x2 - l.x1, dz = l.z2 - l.z1, len = Math.hypot(dx, dz) || .9, ux = dx / len, uz = dz / len, hex = l.steady ? '#ff7a3c' : '#ff4d5e', mx = (l.x1 + l.x2) / 2, mz = (l.z1 + l.z2) / 2;
      const y = Number.isFinite(l.y) ? l.y : MH.core.floorY(W, mx, mz), g = new THREE.Group(); put(g, mx, y, mz); g.rotation.y = -Math.atan2(dz, dx);
      const core = keep(new THREE.MeshBasicMaterial({ color: C(hex).clone().lerp(white, .12), transparent: true, depthWrite: false })), halo = keep(new THREE.MeshBasicMaterial({ color: C(l.steady ? '#ff6a1f' : '#ff2f4d'), map: glowT, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      const cg = { p: [], n: [], u: [], c: [] }, hg = { p: [], n: [], u: [], c: [] }, q = len / 2;
      const strip = (B, P) => { for (const i of [0, 1, 2, 0, 2, 3]) { B.p.push(...P[i]); B.n.push(0, 1, 0); B.u.push(.5, i < 2 ? 0 : 1); } };
      const bar = (B, h, a, b2) => { strip(B, [[-q, h - a, -b2], [q, h - a, -b2], [q, h + a, b2], [-q, h + a, b2]]); };
      for (const h of BH) { for (const [a, b2] of [[.02, 0], [0, .02], [.014, .014], [.014, -.014]]) bar(cg, h, a, b2); bar(hg, h, .12, 0); bar(hg, h, 0, .12); }
      bar(hg, .03, 0, .55); core.side = THREE.DoubleSide;
      const cm = mesh(keep(toGeo(cg, false)), core, 0, 0, 0, g, false), hm = mesh(keep(toGeo(hg, false)), halo, 0, 0, 0, g, false); hm.renderOrder = 5; cm.renderOrder = 6;
      const lens = std(hex, { emissive: C(hex) });
      for (const s of [-1, 1]) { // posts and brass eyes at both ends
        const e = q - .02, px = mx + ux * s * e, pz = mz + uz * s * e, w = Math.abs(ux) > .5 ? [.11, .2] : [.2, .11]; cbox('paint', px, y, pz, w[0], 1.32, w[1], C('#4a1730'));
        for (const h of BH) { const k = mx + ux * s * (q - .09), j = mz + uz * s * (q - .09); geo('brass', cyl(12), white, k, y + h, j, .06, .05, .06, Math.abs(uz) > .5 ? PI / 2 : 0, 0, Math.abs(ux) > .5 ? PI / 2 : 0); }
        const top = mesh(ball(), lens, s * e, 1.37, 0, g, false); top.scale.setScalar(.055);
      }
      return { l, core, halo, lens, k: l.on ? 1 : 0 };
    });

    const SUN = (M ? new V3(-.42, 1, .46) : new V3(-.42, 1, -.5)).normalize(); // steeper than the moon looks, so rooms stay open and lit
    // ---------- the big museums: roofs ----------
    function strut(k, a, b, w, col, n) { // flat bar from a to b, lying in the plane with normal n
      const d = _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), s = new V3(n[0], n[1], n[2]).cross(d).multiplyScalar(w / 2);
      quad(k, [a[0] - s.x, a[1] - s.y, a[2] - s.z], [b[0] - s.x, b[1] - s.y, b[2] - s.z], [b[0] + s.x, b[1] + s.y, b[2] + s.z], [a[0] + s.x, a[1] + s.y, a[2] + s.z], col, null, n);
    }
    function ceilings() {
      const dn = [0, -1, 0], cr = C('#f1e8d6'), sky0 = C(day ? '#e6f4ff' : '#33478c'), sky1 = shadeOf(day ? '#bfe2f8' : '#22336c', 1), gold = C('#d9a13a');
      const flat = (k, x0, z0, x1, z1, y, col) => { for (let a = x0; a < x1 - .01; a += 4) for (let b = z0; b < z1 - .01; b += 4) { const c = Math.min(x1, a + 4), d = Math.min(z1, b + 4); quad(k, [a, y, b], [c, y, b], [c, y, d], [a, y, d], col, null, dn); } };
      const bar = (k, x0, z0, x1, z1, y, h, col) => { const n = Math.max(1, Math.ceil(Math.max(x1 - x0, z1 - z0) / 4.5)); for (let i = 0; i < n; i++) { const t = i / n, u = (i + 1) / n, X = x1 - x0 > z1 - z0; box(k, X ? x0 + (x1 - x0) * t : x0, y - h, X ? z0 : z0 + (z1 - z0) * t, X ? x0 + (x1 - x0) * u : x1, y, X ? z1 : z0 + (z1 - z0) * u, col); } };
      for (const [a0, b0, a1, b1, kind, ht] of M.roof || []) {
        const x0 = a0, z0 = b0, x1 = a1 + 1, z1 = b1 + 1, w = x1 - x0, d = z1 - z0, y = ht || H;
        if (kind === 'flat') { const t = lookOf(a0 + 1, b0 + 1); flat('paint', x0, z0, x1, z1, y, C(t.w === 'tiles' ? '#e4efec' : '#efe5d0')); if (t.w !== 'tiles') for (let a = x0 + 2.5; a < x1 - 1; a += 2.5) bar('paint', a - .1, z0, a + .1, z1, y, .16, cr); }
        if (kind === 'low') { // heavy round vault on ribs
          const n = 8, half = d / 2, col = C(lookOf(a0 + 1, b0 + 1)[1]); for (let a = x0; a < x1 - .01; a += 3) { const c = Math.min(x1, a + 3); for (let i = 0; i < n; i++) { const t0 = i / n * PI, t1 = (i + 1) / n * PI, P = t => [z0 + half - Math.cos(t) * half, y - .95 + Math.sin(t) * .95]; const [q0, h0] = P(t0), [q1, h1] = P(t1); quad('stone', [a, h0, q0], [c, h0, q0], [c, h1, q1], [a, h1, q1], col, [a, q0, c, q0, c, q1, a, q1], [0, -1, 0]); if (a > x0) solid('stone', [[a - .16, h0 - .14, q0], [a + .16, h0 - .14, q0], [a + .16, h1 - .14, q1], [a - .16, h1 - .14, q1]], [[a - .16, h0, q0], [a + .16, h0, q0], [a + .16, h1, q1], [a - .16, h1, q1]], C('#d8c9aa')); } }
        }
        if (kind === 'lay') { // flat ceiling with a glass panel to the sky
          const m = Math.min(1.5, Math.min(w, d) * .27), A = x0 + m, B = x1 - m, E = z0 + m, F = z1 - m; flat('paint', x0, z0, x1, E, y, cr); flat('paint', x0, F, x1, z1, y, cr); flat('paint', x0, E, A, F, y, cr); flat('paint', B, E, x1, F, y, cr); flat('lamp', A, E, B, F, y + .1, sky0);
          const nx = Math.max(1, Math.round((B - A) / 1.2)), nz = Math.max(1, Math.round((F - E) / 1.2)); for (let i = 0; i <= nx; i++) { const a = A + (B - A) * i / nx, t = i % nx ? .04 : .12; bar(i % nx ? 'paint' : 'brass', a - t, E, a + t, F, y + .09, i % nx ? .1 : .2, i % nx ? iron : white); } for (let i = 0; i <= nz; i++) { const b = E + (F - E) * i / nz, t = i % nz ? .04 : .12; bar(i % nz ? 'paint' : 'brass', A, b - t, B, b + t, y + .09, i % nz ? .1 : .2, i % nz ? iron : white); }
        }
        if (kind === 'glass') { // steel and glass over a court
          const X = w > d, nx = Math.round(w / 1.6), nz = Math.round(d / 1.6), rise = 1.5, hy = t => y + Math.sin(t * PI) * rise; for (let i = 0; i <= nx; i++) for (let j = 0; j < 6; j++) { const a = x0 + w * i / nx, t0 = j / 6, t1 = (j + 1) / 6, big = i % 3 ? .05 : .1; box('paint', a - big, 0, 0, a + big, 0, 0, iron); beam([a, hy(t0), z0 + d * t0], [a, hy(t1), z0 + d * t1], big, big * 1.6); }
          for (let i = 0; i <= nz; i++) { const t = i / nz; for (let a = x0; a < x1 - .01; a += 4) beam([a, hy(t) + .02, z0 + d * t], [Math.min(x1, a + 4), hy(t) + .02, z0 + d * t], .05, .07); }
        }
        if (kind === 'vault') { // round vault, glass along the crown, ribs on paired columns
          const X = w > d, L0 = X ? x0 : z0, L1 = X ? x1 : z1, half = (X ? d : w) / 2, mid = X ? (z0 + z1) / 2 : (x0 + x1) / 2, rise = X ? 1.45 : 1.3, n = 10, paintd = lookOf(a0 + 1, b0 + 1).w === 'damask' && !X, bays = []; for (let l = L0 + (X ? 2.5 : 1.5); l < L1; l += X ? 4 : 3) bays.push(l); bays.push(L1);
          const P = (l, t, r) => { const c = mid - Math.cos(t) * half * r, h = y - .02 + Math.sin(t) * rise * r - (1 - r) * .2; return X ? [l, h, c] : [c, h, l]; }; let a = L0;
          bays.forEach((l, bi) => {
            for (let i = 0; i < n; i++) { const t0 = i / n * PI, t1 = (i + 1) / n * PI, glass = i > 2 && i < 7, c = paintd ? C(['#c98f86', '#e8d3a0', '#7fa3c4', '#e8d3a0', '#a9c4dc', '#a9c4dc', '#e8d3a0', '#7fa3c4', '#e8d3a0', '#c98f86'][i]) : C(i < 1 || i > 8 ? '#d8cbb2' : '#efe6d2');
              const strip = (k, p, q, col) => quad(k, P(p, t0, 1), P(q, t0, 1), P(q, t1, 1), P(p, t1, 1), col, null, dn); if (glass && !paintd) { strip('paint', a, a + .45, c); strip('lamp', a + .45, l - .45, i % 2 ? sky0 : sky1); strip('paint', l - .45, l, c); if (i > 3) quad('paint', P(a, t0 - .02, .985), P(l, t0 - .02, .985), P(l, t0 + .02, .985), P(a, t0 + .02, .985), iron, null, dn); } else if (paintd && (i === 4 || i === 5)) { strip('paint', a, a + .7, c); strip('lamp', a + .7, l - .7, sky0); strip('paint', l - .7, l, c); } else strip('paint', a, l, c);
              if (paintd && i % 2) quad('brass', P(a, t0 - .03, .98), P(l, t0 - .03, .98), P(l, t0 + .03, .98), P(a, t0 + .03, .98), white, null, dn);
              if (bi < bays.length - 1) { const w = .2; quad(paintd ? 'brass' : 'paint', P(l - w, t0, .93), P(l + w, t0, .93), P(l + w, t1, .93), P(l - w, t1, .93), paintd ? white : C('#f7efdd'), null, dn); for (const e of [-1, 1]) quad('paint', P(l + e * w, t0, .93), P(l + e * w, t1, .93), P(l + e * w, t1, 1), P(l + e * w, t0, 1), C('#e0d3b8'), null, X ? [e, 0, 0] : [0, 0, e]); } }
            if (bi < bays.length - 1) for (const side of [-1, 1]) { // the columns that carry the rib
              const c = mid + side * (half - .17), tx = Math.floor(X ? l : mid + side * (half - .5)), tz = Math.floor(X ? mid + side * (half - .5) : l), wall = X ? at(W, tx, tz + side) : at(W, tx + side, tz); if (!isWall(wall) || isWall(at(W, tx, tz))) continue;
              const wx = X ? l : mid + side * half, wz = X ? mid + side * half : l; if (W.loot.some(q => q.k === 'f' && Math.hypot(q.x + (q.nx || 0) * .5 - wx, q.z + (q.nz || 0) * .5 - wz) < 1.35) || W.plinths.some(q => Math.hypot(q.x - wx, q.z - wz) < .8)) continue;
              const fy = floorOf(tx, tz); for (const e of [-.24, .24]) { const cx = X ? l + e : c, cz = X ? c : l + e; cbox('paint', cx, fy, cz, .3, .5, .3, C('#e4d8c0')); geo(paintd ? 'brass' : 'paint', cyl(18), paintd ? white : C('#c98f7a'), cx, fy + .5 + (y - fy - .86) / 2, cz, .115, y - fy - .86, .115); cbox('brass', cx, y - .4, cz, .3, .16, .3, white); }
              cbox('paint', X ? l : c, y - .24, X ? c : l, X ? .84 : .34, .24, X ? .34 : .84, C('#f2e8d2'));
            }
            a = l;
          });
          for (const [l, s] of [[L0, 1], [L1, -1]]) for (let i = 0; i < n; i++) { const p = P(l, i / n * PI, 1), q = P(l, (i + 1) / n * PI, 1), e = v => X ? [l + s * .01, v[1], v[2]] : [v[0], v[1], l + s * .01], f = v => { const g = e(v); g[1] = y - .05; return g; }; quad('paint', f(p), f(q), e(q), e(p), C(paintd ? '#e8d3a0' : '#e6dac2'), null, X ? [s, 0, 0] : [0, 0, s]); } // close the round ends
        }
        if (kind === 'open' && LV) { // slate roofs round the courtyards, with round windows; the west side stays open to the street
          const deep = 1.15, up = 2.1, slate = C(day ? '#6d8299' : '#5c6c8c'), sl2 = shadeOf(day ? '#5d7088' : '#4a5a7c', 1), cap = C('#c9d2d6');
          const side = (ax, az, bx, bz, nx, nz) => { const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 3), ux = (bx - ax) / L, uz = (bz - az) / L; for (let i = 0; i < n; i++) { const p = i / n * L, q = (i + 1) / n * L, P = (l, k) => { const e = i === 0 && l === p ? -k * deep : i === n - 1 && l === q ? k * deep : 0; return [ax + ux * (l + e) - nx * k * deep, y + .12 + k * up, az + uz * (l + e) - nz * k * deep]; }; quad('paint', P(p, 0), P(q, 0), P(q, .92), P(p, .92), [slate, slate, sl2, sl2], null, [nx, .5, nz]); quad('paint', P(p, .92), P(q, .92), P(q, 1), P(p, 1), cap, null, [nx, .5, nz]);
            const m = (p + q) / 2, D = kit(ax + ux * m - nx * .3, y + .1, az + uz * m - nz * .3, Math.atan2(nz, nx)); D.b('paint', .75, 1.0, .95, C('#e6d6b2'), -.1, .5, 0); D.b('paint', .9, .12, 1.15, C('#f0e4c6'), -.06, 1.04, 0); const pane = shadeOf(day ? '#8fb8d2' : hash(i, Math.round(ax + az), 2) < .5 ? '#ffc070' : '#2a3a68', day ? 1 : .9); D.g('lamp', cyl(18), pane, .285, .52, 0, .27, .02, .27, PI / 2); D.g('paint', ring(), C('#f7edd4'), .29, .52, 0, .3, .3, .22, 0, PI / 2); if (i % 3 === 1) D.b('paint', .5, 1.3, .9, C('#cdbb96'), -1.1, 2.2, 1.2); } };
          if (x0 > 1) side(x0, z0, x0, z1, 1, 0); if (z0 > 1) side(x0, z0, x1, z0, 0, 1); side(x1, z0, x1, z1, -1, 0); side(x0, z1, x1, z1, 0, -1);
          if (w > 20) for (const [px, pz, a] of [[17.5, z0, PI / 2], [x1, 18.5, PI], [32.5, z1, -PI / 2]]) { // the domed pavilions in the middle of each side
            const D = kit(px, y, pz, a), S = 2.6; D.b('stone', 1.1, 1.7, S * 2, C('#e6d6b2'), -.35, .85, 0); D.b('paint', 1.5, .2, S * 2 + .4, C('#f4ead0'), -.35, 1.75, 0); for (const e of [-1.5, 0, 1.5]) { D.b('lamp', .04, .95, .6, shadeOf(day ? '#8fb8d2' : '#ffc070', .9), .21, .85, e); D.b('paint', .12, 1.5, .22, C('#f4ead0'), .24, .85, e + .75); } D.b('paint', .12, 1.5, .22, C('#f4ead0'), .24, .85, -2.25);
            const f = (t0, t1) => { const R = t => [S * (1 - Math.pow(t, 2.2) * .72), 1.85 + t * 2.5], [r0, h0] = R(t0), [r1, h1] = R(t1), Q = (r, h, sx, sz) => { const [X, Z] = D.P(-.35 - S * .55 + sx * r * .72, sz * r); return [X, y + h, Z]; }; for (const [p, q] of [[[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, -1], [1, -1]]]) { const c = D.P(1, 0); quad('paint', Q(r0, h0, ...p), Q(r0, h0, ...q), Q(r1, h1, ...q), Q(r1, h1, ...p), t0 < .5 ? slate : sl2, null, p[0] === q[0] ? [c[0] - px, .4, c[1] - pz] : [Math.sin(a) * -p[1], .4, Math.cos(a) * p[1]]); } }; for (let i = 0; i < 6; i++) f(i / 6, (i + 1) / 6);
            D.b('paint', 1.5, .16, 1.9, cap, -.35 - S * .55, 4.36, 0); D.b('brass', .06, .8, .06, white, -.35 - S * .55, 4.8, 0); D.g('brass', ball(), white, -.35 - S * .55, 5.2, 0, .14); }
        }
      }
      // lintels: wall above the doorways, so that rooms read as rooms
      for (let z = 0; z < W.h; z++) for (let x = 0; x < W.w; x++) { const i = z * W.w + x; if (!G.lint[i]) continue; const y = G.ceil[i], c = C('#f1e6cf');
        quad('paint', [x, y, z], [x + 1, y, z], [x + 1, y, z + 1], [x, y, z + 1], c, null, dn);
        for (const [dx, dz] of DIRS) { const nx = x + dx, nz = z + dz; if (isWall(at(W, nx, nz))) continue; const j = nz * W.w + nx, L = lookOf(nx, nz), T = G.lint[j] ? G.ceil[j] : H; if (T <= y + .01) continue; const ex = x + .5 + dx * .5, ez = z + .5 + dz * .5, s = { ax: ex - dz * .5, az: ez + dx * .5, bx: ex + dz * .5, bz: ez - dx * .5, nx: dx, nz: dz, ya: y, yb: y };
          quad(L.w || 'wall', [s.ax, y, s.az], [s.bx, y, s.bz], [s.bx, T, s.bz], [s.ax, T, s.az], shadeOf(L[0], .92), null, [dx, 0, dz]); if (G.lint[j]) continue; mould('paint', s, -.02, .1, -.02, .2, C(L[2])); const top = { ...s, ya: T, yb: T }; mould('paint', top, 0, .1, -.34, -.18, C(L[2])); mould('paint', top, 0, .22, -.18, 0, C(L[2])); if (roofAt(nx, nz) === 'open') { mould('paint', top, 0, .34, 0, .12, C(L[2])); mould('paint', s, 0, .09, Math.max(.2, floorOf(nx, nz) + 3.42 - y), Math.max(.36, floorOf(nx, nz) + 3.6 - y), C(L[2])); } } }
      if (!LV) signBoard(9.5, 3.9, 34.06, 0, 1, 7, .95, 0); // over the street door of the Grand Museum
    }
    // ---------- signs: four boards on one picture ----------
    function signBoard(x, y, z, nx, nz, w, h, i) { const tx = nz * w / 2, tz = -nx * w / 2, v0 = 1 - (i + 1) / 4, v1 = 1 - i / 4; quad('sign', [x - tx, y - h / 2, z - tz], [x + tx, y - h / 2, z + tz], [x + tx, y + h / 2, z + tz], [x - tx, y + h / 2, z - tz], white, [0, v0 + .01, 1, v0 + .01, 1, v1 - .01, 0, v1 - .01], [nx, 0, nz]); }
    function signCanvas() { return canvas(1024, 512, g => { g.textAlign = 'center'; g.textBaseline = 'middle';
      const row = (i, bg, fg, t, font) => { g.fillStyle = bg; g.fillRect(0, i * 128, 1024, 128); g.strokeStyle = fg; g.lineWidth = 5; g.strokeRect(12, i * 128 + 12, 1000, 104); g.fillStyle = fg; g.font = font; g.fillText(t, 512, i * 128 + 68, 940); };
      row(0, '#6d1f45', '#f6d58a', 'THE GRAND MUSEUM', '700 74px Georgia, serif'); row(1, '#fff3dc', '#d9534a', 'THE HUNGRY HOP', '900 82px Verdana, sans-serif'); row(2, '#e9e2cf', '#4a4038', 'just a normal van', 'italic 700 70px "Comic Sans MS", cursive'); row(3, '#2f4f4a', '#fbf3e0', 'soup 3   carrot 1   more carrot 2', '600 52px Verdana, sans-serif'); }); }

    // ---------- the big museums: things standing about ----------
    function figure(kind, x, y, z, a, s) { const K = { marble: '#f2ede4', grey: '#b9b2a6', pink: '#cf948a', stone: '#d8ccb4', lead: '#87939b', sand: '#dcc08c', crate: '#4f7a68', iron: '#3c4044', bark: '#75553a', leaf: '#4f8a4a', leaf2: '#5f9a55' }; for (const [g, c] of MH.art.statue(kind)) geo(c === 'gold' ? 'brass' : 'paint', g, c === 'gold' ? white : C(K[c]), x, y, z, s, s, s, 0, -a, 0); }
    function props() {
      for (const p of M.props || []) {
        const tx = Math.min(W.w - 1, Math.floor(p.x0 !== undefined ? p.x0 : p.x === undefined ? 40 : p.x)), tz = Math.min(W.h - 1, Math.floor(p.z0 !== undefined ? p.z0 : p.z)), y = floorOf(tx, tz), cx = p.x + .5, cz = p.z + .5;
        if (p.k === 'statue') { blob(cx, y, cz, 1.9); cbox('paint', cx, y, cz, .98, .14, .98, C('#175f5e')); geo('paint', cyl(8), C('#2f9d96'), cx, y + .33, cz, .5, .38, .5, 0, PI / 8); cbox('paint', cx, y + .5, cz, .94, .1, .94, C('#fff8f0')); const o = fit(MH.art.sculpture(p.i), 1.95, 1.15); put(o, cx, y + .598, cz); o.rotation.y = hash(p.x, p.z) * 6.28; light(cx, cz, 3, '#ffd9a0', .5); }
        if (['horse', 'tree', 'king', 'guardian'].includes(p.k)) { blob(cx, y, cz, 1.7); figure(p.k, cx, y, cz, p.a || 0, p.k === 'horse' ? 1.05 : p.k === 'king' ? 1.15 : p.k === 'guardian' ? 1.12 : 1); if (p.k !== 'tree') light(cx + Math.cos(p.a || 0), cz + Math.sin(p.a || 0), 3.2, '#ffd9a0', .6); }
        if (p.k === 'victory') { blob(p.x, y, p.z, 2.0, 3); cbox('stone', p.x, y, p.z, 1.3, .3, 2.5, C('#cfc3aa')); figure('victory', p.x, y + .3, p.z, p.a, 1.02); light(p.x, p.z - 1, 5, '#ffe2b0', 1.1); }
        if (p.k === 'goddess') { blob(p.x, y, p.z, 1.9); figure('goddess', p.x, y, p.z, p.a, 1.18); light(p.x, p.z - .6, 4, '#ffe6c0', 1.1); geo('brass', ring(), white, p.x, y + .5, p.z, .85, .85, .14, PI / 2); for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; geo('brass', cyl(8), white, p.x + Math.cos(a) * .85, y + .25, p.z + Math.sin(a) * .85, .025, .5, .025); } }
        if (p.k === 'sphinx') { blob(p.x, y, p.z, 3.2, 1.6); figure('sphinx', p.x, y, p.z, p.a, 1.0); light(p.x - 1, p.z, 4.5, '#ffc27a', .9); }
        if (p.k === 'caryatids') { for (const x of [38.5, 39.5, 41.5, 42.5]) { blob(x, y, p.z + .5, 1.2); figure('caryatid', x, y, p.z + .5, PI / 2, 1); } box('stone', 38, y + 2.6, p.z, 43, y + 2.95, p.z + 1.1, C('#e8ddc6')); box('stone', 38, y + 2.95, p.z - 1, 43, y + 3.02, p.z + 1.1, C('#d6c9ae')); for (let i = 0; i < 16; i++) geo('paint', cyl(8), C('#f2ede4'), 38.2 + i * .307, y + 3.24, p.z + 1, .06, .44, .06); box('paint', 38, y + 3.46, p.z + .88, 43, y + 3.56, p.z + 1.12, C('#e8ddc6')); light(40.5, p.z + 2, 4, '#ffe2b8', .8); }
        if (p.k === 'tower') { // the rough round tower of the old castle
          const g = G3('tower', () => new THREE.CylinderGeometry(1, 1.16, 1, 16, 5, true)); blob(p.x, y, p.z, 3.2); for (let i = 0; i < 7; i++) geo('stone', G3('band', () => new THREE.CylinderGeometry(1, 1.02, 1, 16, 1, true)), C(i % 2 ? '#a7977b' : '#93836a'), p.x, y + .25 + i * .5, p.z, 1.12 - i * .025, .5, 1.12 - i * .025, 0, i * .35); }
        if (p.k === 'pyramid') pyramid(p, y);
        if (p.k === 'spiral') { geo('steel', pipe(), C('#dfe8ea'), cx, y + .06, cz, .5, .12, .5); quad('lamp', [cx - .34, y + .03, cz - .34], [cx + .34, y + .03, cz - .34], [cx + .34, y + .03, cz + .34], [cx - .34, y + .03, cz + .34], C(day ? '#cdbfa6' : '#b98a4e'), null, [0, 1, 0]); geo('steel', cyl(12), C('#c9d4d8'), cx, y + .75, cz, .09, 1.5, .09); for (let i = 0; i < 11; i++) { const a = i * .55; geo('paint', b1(), C('#e8dfcc'), cx + Math.cos(a) * .26, y + .12 + i * .12, cz + Math.sin(a) * .26, .42, .05, .2, 0, -a); } geo('pane', pipe(), white, cx, y + .45, cz, .48, .75, .48); geo('brass', ring(), white, cx, y + .84, cz, .48, .48, .12, PI / 2); light(cx, cz, 3.6, '#ffc070', day ? .2 : .5); }
        if (p.k === 'pool') { const X = p.sx > 0 ? p.x : p.x, Z = p.z, a = [X, Z], b = [X + p.sx * 2.1, Z], c = [X, Z + p.sz * 2.1], tri = (k, q, h, col) => quad(k, [q[0][0], h, q[0][1]], [q[1][0], h, q[1][1]], [q[2][0], h, q[2][1]], [q[2][0], h, q[2][1]], col, [q[0][0], q[0][1], q[1][0], q[1][1], q[2][0], q[2][1], q[2][0], q[2][1]], [0, 1, 0]), rim = (p0, p1) => { const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), m = kit((p0[0] + p1[0]) / 2, y, (p0[1] + p1[1]) / 2, Math.atan2(p1[1] - p0[1], p1[0] - p0[0])); m.b('paint', L + .16, .3, .18, C('#6b6f76'), 0, .15, 0); }; rim(a, b); rim(b, c); rim(c, a); tri('lamp', [a, b, c], y + .2, shadeOf(day ? '#7cc0dc' : '#22407c', day ? .85 : 1)); tri('glow', [a, b, c], y + .21, shadeOf(day ? '#ffffff' : '#6f96ff', .16)); for (const [u, v] of [[.35, .3], [.9, .3], [.35, .9]]) { const fx = X + p.sx * u, fz = Z + p.sz * v; glowCard(fx, y + .55, fz, 1, 0, .22, .9, shadeOf('#e8f6ff', .8)); glowCard(fx, y + .55, fz, 0, 1, .22, .9, shadeOf('#e8f6ff', .8)); floorCard('glow', fx, y + .215, fz, .6, .6, shadeOf('#e8f6ff', .6)); } light(X + p.sx * .8, Z + p.sz * .8, 2.6, '#6f9cff', day ? 0 : .5); }
        if (p.k === 'fountain') { const X = p.x, Z = p.z; blob(X, y, Z, 3); geo('stone', G3('tub', () => lathe([[.86, 0], [.98, .05], [.98, .4], [1.04, .46], [.9, .5], [.86, .3]])), C('#dccfb4'), X, y, Z, 1); geo('lamp', cyl(28), shadeOf(day ? '#7cc0dc' : '#2a4a8c', day ? .85 : 1), X, y + .34, Z, .88, .02, .88); geo('stone', G3('stem', () => lathe([[.2, .3], [.1, .5], [.13, .9], [.42, 1.02], [.46, 1.1], [.1, 1.08], [.07, 1.3], [.12, 1.38], [0, 1.48]])), C('#e4d8be'), X, y, Z, 1); for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; glowCard(X + Math.cos(a) * .5, y + .75, Z + Math.sin(a) * .5, Math.cos(a + 1.57), Math.sin(a + 1.57), .3, .8, shadeOf('#e8f6ff', .55)); } light(X, Z, 3.4, '#8fb4ff', day ? 0 : .6); }
        if (p.k === 'fence') { const n = Math.round((p.z1 - p.z0) / .25), X = p.x + .5; box('stone', X - .14, y, p.z0, X + .14, y + .22, p.z1, C('#cbbd9f')); for (let i = 0; i <= n; i++) { const z = p.z0 + .06 + (p.z1 - p.z0 - .12) * i / n; box('paint', X - .02, y + .22, z - .02, X + .02, y + .66, z + .02, C('#2c343c')); if (i % 2 === 0) geo('brass', G3('spike', () => new THREE.ConeGeometry(1, 1, 4)), white, X, y + .73, z, .04, .15, .04); } for (const h of [.3, .58]) box('paint', X - .025, y + h, p.z0, X + .025, y + h + .05, p.z1, C('#2c343c')); for (const z of [p.z0 + .1, p.z1 - .1]) { cbox('stone', X, y, z, .36, .8, .36, C('#dccfb0')); cbox('paint', X, y + .8, z, .46, .08, .46, C('#efe4c8')); geo('paint', ball(), C('#efe4c8'), X, y + 1, z, .14); } }
        if (p.k === 'lamppost') { blob(cx, y, cz, 1); geo('paint', cyl(12), C('#2f3a42'), cx, y + .12, cz, .2, .24, .2); geo('paint', cyl(10), C('#2f3a42'), cx, y + 1.3, cz, .05, 2.3, .05); geo('brass', ball(), white, cx, y + 2.45, cz, .08); geo('lamp', ball(), C(day ? '#f4eedd' : '#ffdf9e'), cx, y + 2.68, cz, .17, .2, .17); geo('paint', cyl(10), C('#2f3a42'), cx, y + 2.9, cz, .12, .06, .12); if (!day) { for (const n of [[1, 0], [0, 1]]) glowCard(cx, y + 2.68, cz, n[0], n[1], 1.8, 1.8, shadeOf('#ffb45c', .6)); floorCard('glow', cx, y + .02, cz, 4.5, 4.5, shadeOf('#ffb45c', .22)); } light(cx, cz, 6, '#ffbe70', 1.3); }
        if (p.k === 'generator') { const B = kit(cx, y, p.z, p.a || 0), rd = C('#c8483c'), dk = C('#2b3246'); blob(cx, y, p.z, 1.3, 2.3); B.b('paint', .8, .12, 1.8, dk, 0, .06, 0); B.g('paint', cyl(20), rd, 0, .55, .25, .36, 1, .36, 0, 0, PI / 2); for (const e of [-.2, .25, .7]) B.g('paint', cyl(20), C('#e9695a'), 0, .55, e, .385, .07, .385, 0, 0, PI / 2); B.b('paint', .6, .7, .5, C('#5d6b78'), 0, .47, -.6); for (let i = 0; i < 4; i++) B.b('paint', .02, .04, .36, dk, .31, .3 + i * .12, -.6); B.g('paint', cyl(10), C('#8f98a3'), -.12, 1.05, -.6, .06, .5, .06); B.g('brass', ball(), white, .18, .88, -.6, .06); light(cx, p.z, 2.6, '#ffb070', .5); }
        if (p.k === 'boiler') { const g = C('#4f8f8a'); blob(cx, y, cz, 1.3); geo('paint', cyl(20), g, cx, y + .75, cz, .4, 1.1, .4); geo('paint', ball(), g, cx, y + 1.3, cz, .4, .22, .4); geo('paint', cyl(20), C('#2b3246'), cx, y + .1, cz, .42, .2, .42); for (const h of [.45, 1.05]) geo('brass', ring(), white, cx, y + h, cz, .4, .4, .14, PI / 2); geo('paint', cyl(10), C('#b9874a'), cx, y + 1.85, cz, .06, .9, .06); }
        if (p.k === 'crates') { const B = kit(cx, y, p.z === Math.floor(p.z) ? cz : p.z, p.a || 0); const box = (u, h, v, s, c, t) => { B.b('paint', s, s, s, C(c), u, h + s / 2, v, 0, t); B.b('paint', s + .03, .05, s + .03, C('#7a5230'), u, h + s * .9, v, 0, t); B.b('paint', s + .03, .05, s + .03, C('#7a5230'), u, h + s * .1, v, 0, t); }; blob(cx, y, B.P(0, 0)[1], 1.6); box(-.1, 0, 0, .62, '#b98a55', .12); box(.02, .62, .02, .42, '#c79a63', -.3); }
        if (p.k === 'bench') { const B = kit(cx, y, cz, p.a); blob(cx, y, cz, 1.4); for (const e of [-.36, .36]) { B.b('paint', .4, .36, .07, C('#2f3a42'), 0, .18, e); B.b('paint', .06, .4, .07, C('#2f3a42'), -.2, .5, e, .15); } for (const e of [-.13, 0, .13]) B.b('paint', .11, .05, .96, C('#a8683a'), e, .38, 0); for (const e of [0, 1]) B.b('paint', .04, .12, .96, C('#a8683a'), -.24 - e * .03, .54 + e * .16, 0); }
        if (p.k === 'sofa') { blob(cx, y, cz, 1.7); geo('paint', cyl(24), C('#7a1826'), cx, y + .2, cz, .48, .26, .48); geo('paint', cyl(24), C('#c02a3e'), cx, y + .36, cz, .5, .12, .5); geo('paint', cyl(20), C('#a82034'), cx, y + .62, cz, .24, .46, .24); geo('brass', ring(), white, cx, y + .86, cz, .24, .24, .25, PI / 2); geo('brass', ring(), white, cx, y + .08, cz, .47, .47, .2, PI / 2); figure('tree', cx, y + .7, cz, 0, .32); }
        if (p.k === 'chandelier') { const h = y + 2.25, T = H; geo('brass', cyl(8), white, p.x, (h + T) / 2 + .3, p.z, .02, T - h - .6, .02); [[.95, .0, 12], [.62, .42, 8], [.3, .8, 5]].forEach(([R, up, n]) => { geo('brass', ring(), white, p.x, h + up, p.z, R, R, .22, PI / 2); for (let i = 0; i < n; i++) { const a = i / n * PI * 2 + up, x = p.x + Math.cos(a) * R, z = p.z + Math.sin(a) * R; geo('paint', cyl(8), C('#fff8ea'), x, h + up + .13, z, .025, .16, .025); geo('lamp', ball(), C('#ffe6a8'), x, h + up + .26, z, .035, .07, .035); geo('lamp', drop(), C(day ? '#e6f2f4' : '#ffe9c4'), x, h + up - .14, z, .035, .1, .035); } }); geo('lamp', drop(), C('#fff0d0'), p.x, h - .3, p.z, .12, .24, .12); for (const n of [[1, 0], [0, 1]]) glowCard(p.x, h + .4, p.z, n[0], n[1], 4.2, 3.4, shadeOf('#ffbe6a', .45 * GK)); light(p.x, p.z, 7, '#ffc478', 1.5); }
        if (p.k === 'rail') { // the wooden rail that keeps everyone away from the portrait, and its glass
          for (const z of [p.z0 + .5, p.z1 - .5]) { const e = z < 31 ? 0 : 1; for (let i = 0; i < 4; i++) { const t = (i + .5) / 4 - .5, off = -.18 * Math.pow((e ? t + .5 : .5 - t), 2); geo('paint', b1(), C('#7a4a2c'), cx + off * 1.6, y + .86, z + t, .16, .09, .27, 0, (e ? 1 : -1) * .12 * (e ? t + .5 : .5 - t)); } for (const t of [-.36, .36]) geo('paint', cyl(10), C('#7a4a2c'), cx, y + .42, z + t, .05, .84, .05); box('pane', cx - .02, y + .1, z - .45, cx + .02, y + .8, z + .45, white); } light(4.6, 31.5, 3.2, '#ffe6bd', 1.1); }
        if (p.k === 'case') { const n = p.z1 - p.z0, Z = (p.z0 + p.z1) / 2; blob(cx, y, Z, 1.5, n + .8); box('paint', cx - .36, y, p.z0 + .12, cx + .36, y + .62, p.z1 - .12, C('#6b3a2a')); for (const h of [.06, .6]) box('brass', cx - .4, y + h, p.z0 + .08, cx + .4, y + h + .06, p.z1 - .08, white); box('paint', cx - .32, y + .66, p.z0 + .16, cx + .32, y + .7, p.z1 - .16, C('#7a1c30')); box('pane', cx - .35, y + .7, p.z0 + .12, cx + .35, y + 1.22, p.z1 - .12, C('#dff6ff')); for (const X of [-.36, .36]) for (const z of [p.z0 + .12, p.z1 - .12]) box('brass', cx + X - .02, y + .66, z - .02, cx + X + .02, y + 1.24, z + .02, white); for (let i = 0; i < n * 3; i++) { const z = p.z0 + .35 + i * .3, c = ['#2fd0c4', '#ff5a6a', '#ffd35a', '#7a8cff'][i % 4]; geo('brass', ring(), white, cx + (i % 2 ? .1 : -.1), y + .74, z, .08, .08, .12, PI / 2); geo('lamp', drop(), C(c), cx + (i % 2 ? .1 : -.1), y + .78, z, .05, .06, .05); } light(cx, Z, 3, '#ffe2a8', .8); }
      }
      vehicles();
    }
    function pyramid(p, y) { // steel lattice of diamonds with glass between; the big one has a way in at the west and at the east
      const n = p.h > 3 ? 9 : 4, mx = (p.x0 + p.x1) / 2, mz = (p.z0 + p.z1) / 2, R = (p.x1 - p.x0) / 2, big = p.h > 3, st = C(day ? '#e6eef0' : '#b9c9d6'), top = [mx, y + p.h, mz], DW = 1.5, DH = 2.1, w = big ? .05 : .03;
      for (const [nx, nz] of DIRS) {
        const tx = -nz, tz = nx, nn = [nx * p.h / R, 1, nz * p.h / R], door = big && nx, P = (u, v) => [mx + nx * R * (1 - v) + tx * u * R, y + v * p.h, mz + nz * R * (1 - v) + tz * u * R], inDoor = (u, v) => door && Math.abs(u * R) < DW + .02 && v * p.h < DH; // u from -(1-v) to 1-v
        const line = (u0, v0, u1, v1, wd) => { const m = door ? 18 : big ? 3 : 1; for (let i = 0; i < m; i++) { const f = t => [u0 + (u1 - u0) * t, v0 + (v1 - v0) * t], a = f(i / m), b = f((i + 1) / m), c = f((i + .5) / m); if (!inDoor(c[0], c[1])) strut('steel', P(...a), P(...b), wd, st, nn); } };
        for (let i = 1; i < n; i++) { const u = -1 + 2 * i / n; line(u, 0, (u + 1) / 2, (1 - u) / 2, w); line(u, 0, (u - 1) / 2, (1 + u) / 2, w); } line(-1, 0, 0, 1, w * 2.2); line(1, 0, 0, 1, w * 2.2); if (big) for (let i = 1; i < 3; i++) line(-(1 - i / 3), i / 3, 1 - i / 3, i / 3, w); line(-1, .004, 1, .004, w * 2.4);
        // glass, and at night the gold light behind it
        const G0 = shadeOf(day ? '#7fb9cf' : '#e0a860', 1), g0 = shadeOf(day ? '#8fc4dc' : '#ff9430', day ? .03 : big ? .16 : .2), g1 = shadeOf(day ? '#8fc4dc' : '#ffb75c', day ? .01 : big ? .06 : .09), pane = (a, b, c, d) => { quad('pane', P(...a), P(...b), P(...c), P(...d), G0, null, nn); quad('glow', P(...a), P(...b), P(...c), P(...d), [a, b, c, d].map(q => g0.clone().lerp(g1, q[1])), [.5, .5, .5, .5, .5, .5, .5, .5], nn); };
        if (door) { const e = DW / R, hv = DH / p.h; pane([-1, 0], [-e, 0], [-e, hv], [-(1 - hv), hv]); pane([e, 0], [1, 0], [1 - hv, hv], [e, hv]); pane([-(1 - hv), hv], [1 - hv, hv], [0, 1], [0, 1]);
          const ox = mx + nx * (R + .02), back = DH / p.h * R, B = (d, s, h) => [ox - nx * d, y + h, mz + s * DW]; for (const s of [-1, 1]) { box('steel', ox - .06, y, mz + s * DW - .06, ox + .06, y + DH + .06, mz + s * DW + .06, st); quad('pane', B(0, s, 0), B(0, s, DH), B(back, s, DH), B(back, s, DH), G0, null, [0, 0, s]); } box('steel', ox - .06, y + DH, mz - DW, ox + .06, y + DH + .12, mz + DW, st); for (const s of [-1, 0, 1]) { const a = B(0, s, DH + .06), b = B(back, s, DH + .06); strut('steel', a, b, .07, st, [0, 1, 0]); } quad('pane', B(0, -1, DH + .05), B(0, 1, DH + .05), B(back, 1, DH + .05), B(back, -1, DH + .05), G0, null, [0, 1, 0]); }
        else pane([-1, 0], [1, 0], [0, 1], [0, 1]);
        box('stone', nx ? mx + nx * R - .12 : p.x0, y, nz ? mz + nz * R - .12 : p.z0, nx ? mx + nx * R + .12 : p.x1, y + (door ? .02 : .16), nz ? mz + nz * R + .12 : p.z1, C('#8b8f94'));
      }
      geo('steel', G3('spike', () => new THREE.ConeGeometry(1, 1, 4)), st, mx, top[1], mz, .08, .2, .08); light(mx, mz, big ? 9.5 : 3, '#ffa64a', day ? 0 : big ? .5 : .55);
      if (!day) { if (big) floorCard('glow', mx, y + .02, mz, 17, 17, shadeOf('#ff9a3a', .1)); for (const n of [[1, 0], [0, 1]]) glowCard(mx, y + p.h * .42, mz, n[0], n[1], R * 4, p.h * 1.7, shadeOf('#ff9a3a', big ? .1 : .16)); }
    }
    function vehicles() {
      const tiles = c => { let a = 99, b = 99, d = -1, e = -1; for (let z = 0; z < W.h; z++) for (let x = 0; x < W.w; x++) if (at(W, x, z) === c) { a = Math.min(a, x); b = Math.min(b, z); d = Math.max(d, x); e = Math.max(e, z); } return d < 0 ? null : { x: (a + d + 1) / 2, z: (b + e + 1) / 2, y: floorOf(a, b) }; };
      const v = tiles('V'), t = tiles('T'); if (v && M.van) { // a van nobody would look at twice: dull, dented, back doors wide open
        const K = kit(v.x, v.y, v.z, M.van[2]), c = C('#8d9186'), c2 = C('#7a7e74'), dkk = C('#2c2a30'), rust = C('#8a5a3c'); blob(v.x, v.y, v.z, Math.abs(Math.cos(M.van[2])) > .5 ? 5 : 3, Math.abs(Math.cos(M.van[2])) > .5 ? 3 : 5);
        K.b('paint', 3.75, .14, 1.7, dkk, 0, .42, 0); for (const e of [-1, 1]) { K.b('paint', 2.5, 1.5, .08, c, -.6, 1.2, e * .84); K.b('paint', 2.5, .1, .1, c2, -.6, .82, e * .86); K.b('paint', 1.3, .8, .08, c, 1.25, .85, e * .84); K.b('paint', .12, .72, .08, c, 1.05, 1.6, e * .82); K.b('pane', .62, .55, .06, C('#9fc4d0'), 1.36, 1.52, e * .8); K.b('paint', .5, .14, .1, C('#6a6e66'), -1.1, 1.0, e * .87, .06); K.b('paint', .7, .12, .1, rust, .2, .54, e * .85); K.b('paint', .3, .1, .1, rust, -1.5, .56, e * .85); K.g('paint', ball(), c2, -.1, 1.35, e * .865, .26, .17, .025); K.b('paint', .14, .1, .22, dkk, 1.3, 1.28, e * .98); }
        K.b('paint', 2.75, .08, 1.72, c, -.5, 1.97, 0); K.b('paint', .08, 1.5, 1.66, C('#5f635c'), .62, 1.2, 0); K.b('paint', 2.4, .04, 1.56, C('#6b5a48'), -.62, .51, 0); K.b('paint', .72, .5, 1.68, c, 1.56, .78, 0); K.b('paint', .62, .08, 1.66, c, 1.5, 1.06, 0, -.12); K.b('pane', .06, .78, 1.55, C('#a9ccd8'), 1.12, 1.53, 0, .42); K.b('paint', .7, .08, 1.68, c, .82, 1.94, 0); K.b('paint', .12, .2, 1.72, C('#55585a'), 1.93, .5, 0); K.b('paint', .04, .2, .7, dkk, 1.925, .8, 0); for (const e of [-.6, .6]) K.g('lamp', ball(), C('#fff0c8'), 1.92, .84, e, .04, .12, .12); K.b('paint', .1, .14, 1.72, C('#55585a'), -1.92, .42, 0); for (const e of [-.76, .76]) K.b('lamp', .03, .2, .08, C(e > 0 ? '#ff4b3a' : '#d8382c'), -1.88, .72, e);
        for (const x of [-1.15, 1.2]) for (const e of [-1, 1]) { K.wheel(x, .3, e * .78, .3, .2, C('#24232a')); K.wheel(x, .3, e * .885, .15, .02, C('#9a9c9a')); }
        for (const e of [-1, 1]) { const h = kit(...K.P(-1.86, e * .84).reduce((o, q, i) => (o[i * 2] = q, o), [0, v.y, 0]), M.van[2] + PI + e * -.5); h.b('paint', .8, 1.42, .06, c, .4, 1.22, 0); h.b('paint', .3, .3, .07, C('#4c5a62'), .42, 1.62, 0); h.b('paint', .16, .05, .09, dkk, .68, 1.1, 0); } // back doors
        const [sx, sz] = K.P(-.6, .89), sn = [-Math.sin(M.van[2]), Math.cos(M.van[2])]; signBoard(sx, v.y + 1.62, sz, sn[0], sn[1], 1.9, .32, 2); const [s2x, s2z] = K.P(-.6, -.89); signBoard(s2x, v.y + 1.62, s2z, -sn[0], -sn[1], 1.9, .32, 2);
        K.b('lamp', .3, .04, .1, C('#ffe2a8'), -.7, 1.9, 0); const [lx, lz] = K.P(-2.4, 0); light(lx, lz, 3, '#ffd9a0', .7); G.van = { K, y: v.y + .53 };
      }
      if (t && M.truck) { // the food truck: open hatch, striped awning, string lights, one very large carrot
        const K0 = kit(t.x, t.y, t.z, M.truck[2]), e = M.eat && M.eat[0], q = K0.P(0, 1), s = e && (q[0] - t.x) * (e[0] + .5 - t.x) + (q[1] - t.z) * (e[1] + .5 - t.z) < 0 ? -1 : 1, K = kit(t.x, t.y, t.z, M.truck[2]), red = C('#e2503f'), crm = C('#fff3dc'), tl = C('#2fa39c'), dkk = C('#2c2a30'), long = Math.abs(Math.cos(M.truck[2])) > .5; blob(t.x, t.y, t.z, long ? 5 : 3, long ? 3 : 5);
        K.b('paint', 3.8, .16, 1.7, dkk, 0, .42, 0); K.b('paint', 2.75, .62, 1.74, red, -.5, .82, 0); K.b('paint', 2.75, .1, 1.78, crm, -.5, 1.14, 0); K.b('paint', 2.75, 1.25, .08, crm, -.5, 1.75, -s * .83); for (const x of [-1.84, .84]) K.b('paint', .1, 1.25, 1.72, crm, x, 1.75, 0); K.b('paint', 2.85, .1, 1.84, red, -.5, 2.42, 0); K.b('paint', .3, 1.25, .08, crm, -1.72, 1.75, s * .83); K.b('paint', .3, 1.25, .08, crm, .72, 1.75, s * .83); K.b('paint', 2.2, .2, .08, crm, -.5, 2.28, s * .83);
        K.b('lamp', 2.5, 1.0, .02, C(day ? '#b98f62' : '#ffce86'), -.5, 1.7, -s * .76); K.b('paint', 2.3, .06, .36, C('#c98a4a'), -.5, 1.22, s * .98); for (let i = 0; i < 4; i++) K.g('paint', cyl(10), C(['#fbeee3', '#e2503f', '#f2b04a', '#2fa39c'][i]), -1.3 + i * .34, 1.33, s * 1.0, .06, .16, .06); K.b('paint', .5, .3, .3, C('#8a9498'), .1, 1.38, -s * .4);
        for (let i = 0; i < 9; i++) K.g('paint', b1(), i % 2 ? crm : red, -1.6 + i * .275, 2.13, s * 1.18, .275, .04, .78, 0, 0); K.b('paint', .9, .72, 1.7, tl, 1.4, .82, 0); K.b('paint', .8, .08, 1.7, crm, 1.35, 1.2, 0); K.b('pane', .06, .7, 1.5, C('#a9ccd8'), 1.6, 1.55, 0, .3); for (const w of [-1, 1]) K.b('paint', .1, .75, .08, tl, 1.1, 1.55, w * .8); K.b('paint', .85, .08, 1.7, tl, 1.15, 1.92, 0); for (const w of [-.6, .6]) K.g('lamp', ball(), C('#fff0c8'), 1.86, .86, w, .04, .13, .13); K.b('paint', .12, .2, 1.72, crm, 1.9, .5, 0);
        for (const x of [-1.15, 1.25]) for (const w of [-1, 1]) { K.wheel(x, .3, w * .78, .3, .2, C('#24232a')); K.wheel(x, .3, w * .89, .17, .02, crm); }
        K.g('paint', cone(), C('#ef7f33'), -.5, 2.86, 0, .3, 1.7, .3, -PI / 2 - .12); for (const a of [-.5, 0, .5]) K.g('paint', ball(), C('#4f9a4a'), -1.55, 3.0 + a * .3, a * .3, .34, .07, .07, -.3 - a); K.b('paint', .5, .2, .3, C('#c98a4a'), -.5, 2.55, 0);
        const n = [-Math.sin(M.truck[2]) * s, Math.cos(M.truck[2]) * s], [ax, az] = K.P(-.5, s * .9); signBoard(ax, t.y + 2.62, az, n[0], n[1], 2.5, .42, 1); const [bx, bz] = K.P(-.5, s * .9); signBoard(bx, t.y + .82, bz, n[0], n[1], 1.8, .3, 3);
        for (let i = 0; i < 15; i++) { const u = i / 14, [X, Z] = K.P(-1.9 + u * 3.9, s * (.95 + Math.sin(u * PI) * .5)), h = t.y + 2.5 - Math.sin((u * 3 % 1) * PI) * .16; geo('lamp', ball(), C(['#ffd873', '#ff8f6a', '#8fe6d8'][i % 3]), X, h, Z, .055); if (!day) glowCard(X, h, Z, n[0], n[1], .5, .5, shadeOf('#ffbf66', .5)); }
        const [gx, gz] = K.P(-.5, s * 2); light(gx, gz, 6, '#ffbf70', day ? .1 : 1.6); if (!day) floorCard('glow', gx, t.y + .02, gz, long ? 5.5 : 3.6, long ? 3.6 : 5.5, shadeOf('#ffb45c', .3)); G.steam = K.P(-1.2, -s * .3).concat(t.y + 2.6);
        for (const [i, o] of [[6, 0], [5, 1]]) { const q = M.eat[i]; if (q) { const X = q[0] + .5 + (long ? .75 : 0), Z = q[1] + .5 + (long ? 0 : .85); geo('paint', cyl(12), dkk, X, t.y + .45, Z, .035, .9, .035); geo('paint', cyl(18), dkk, X, t.y + .02, Z, .2, .04, .2); geo('paint', cyl(24), o ? red : crm, X, t.y + .92, Z, .33, .05, .33); geo('paint', cyl(10), tl, X + .08, t.y + 1.0, Z, .05, .12, .05); blob(X, t.y, Z, .8); } }
      }
    }
    // ---------- the town outside: far roofs, a tower and an arch ----------
    function town() {
      const g = { p: [], n: [], u: [], c: [] }, save = bufs.town; bufs.town = g; const lo = C(day ? '#c9bda8' : '#1c2850'), hi = C(day ? '#8fa0b0' : '#141d40'), y0 = -.6, far = (a, r) => [cx + Math.cos(a) * r, cz + Math.sin(a) * r], base = Math.max(W.w, W.h) * .62;
      for (let i = 0; i < 90; i++) { const a = i / 90 * PI * 2, r = base + 14 + hash(i, 3) * 26, [x, z] = far(a, r), w = 3 + hash(i, 4) * 3, h = 3 + hash(i, 5) * 3.5, k = .8 + hash(i, 6) * .35; const c = lo.clone().multiplyScalar(k); box('town', x - w / 2, y0, z - w / 2, x + w / 2, h, z + w / 2, c, true); box('town', x - w / 2 + .4, h, z - w / 2 + .4, x + w / 2 - .4, h + 1.4, z + w / 2 - .4, hi, true); if (!day) for (let j = 0; j < 4; j++) if (hash(i, j, 8) < .6) { const l = shadeOf('#ffbe6a', .7), yy = .6 + (j % 2) * 1.5, s = j > 1 ? 1 : -1, d = [cx - x, cz - z], X = Math.abs(d[0]) > Math.abs(d[1]); X ? quad('town', [x + Math.sign(d[0]) * (w / 2 + .02), yy, z + s * .8 - .2], [x + Math.sign(d[0]) * (w / 2 + .02), yy, z + s * .8 + .2], [x + Math.sign(d[0]) * (w / 2 + .02), yy + .7, z + s * .8 + .2], [x + Math.sign(d[0]) * (w / 2 + .02), yy + .7, z + s * .8 - .2], l, null, [Math.sign(d[0]), 0, 0]) : quad('town', [x + s * .8 - .2, yy, z + Math.sign(d[1]) * (w / 2 + .02)], [x + s * .8 + .2, yy, z + Math.sign(d[1]) * (w / 2 + .02)], [x + s * .8 + .2, yy + .7, z + Math.sign(d[1]) * (w / 2 + .02)], [x + s * .8 - .2, yy + .7, z + Math.sign(d[1]) * (w / 2 + .02)], l, null, [0, 0, Math.sign(d[1])]); } }
      if (LV) { // a pink and white arch in the gardens, and the tower everyone knows, far off
        const ac = C(day ? '#e8cfc0' : '#5a6594'), aw = C(day ? '#f7efe2' : '#7f8cb8'), z = 18.5, x = -14; for (const [a, w] of [[-3.6, 1.2], [-1.5, 1.1], [1.5, 1.1], [3.6, 1.2]]) box('town', x - 1, y0, z + a - w / 2, x + 1, 4.4, z + a + w / 2, ac, true); box('town', x - 1, 3.1, z - 4.2, x + 1, 4.4, z - 1, ac); box('town', x - 1, 3.1, z + 1, x + 1, 4.4, z + 4.2, ac); box('town', x - 1.2, 4.4, z - 4.4, x + 1.2, 5, z + 4.4, aw); box('town', x - .9, 5, z - 3.4, x + .9, 6.2, z + 3.4, ac); box('town', x - 1.1, 6.2, z - 3.6, x + 1.1, 6.5, z + 3.6, aw); for (const a of [-3, -2.1, 2.1, 3]) box('town', x + 1, y0, z + a - .14, x + 1.3, 4.4, z + a + .14, aw); const h = kit(x, 6.5, z, 0); for (const e of [-1, 1]) h.b('town', .8, .5, .25, aw, .3, .5, e * .5);
        const tw = C(day ? '#a89a8c' : '#c98f4a'), T = (r, h) => [r, h], X = -58, Z = 30, lv = [[5, -1], [3.1, 6], [2, 11], [1, 18], [.35, 28], [.15, 32]]; for (let i = 0; i < lv.length - 1; i++) { const [r0, h0] = lv[i], [r1, h1] = lv[i + 1]; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const t = Math.max(.3, r0 * .22); solid('town', [[X + a * r0 - t, h0, Z + b * r0 - t], [X + a * r0 + t, h0, Z + b * r0 - t], [X + a * r0 + t, h0, Z + b * r0 + t], [X + a * r0 - t, h0, Z + b * r0 + t]], [[X + a * r1 - t * .7, h1, Z + b * r1 - t * .7], [X + a * r1 + t * .7, h1, Z + b * r1 - t * .7], [X + a * r1 + t * .7, h1, Z + b * r1 + t * .7], [X + a * r1 - t * .7, h1, Z + b * r1 + t * .7]], tw); } if (i < 3) box('town', X - r1 * 1.3, h1 - .4, Z - r1 * 1.3, X + r1 * 1.3, h1 + .3, Z + r1 * 1.3, tw); } }
      const m = add(new THREE.Mesh(keep(toGeo(bufs.town)), keep(new THREE.MeshBasicMaterial({ vertexColors: true })))); m.renderOrder = -7; m.matrixAutoUpdate = false; delete bufs.town;
    }

    // ---------- light: one small picture of the whole floor plan. Colour is lamp light and shade, alpha is where sun or moon gets in ----------
    function bake() {
      const R = 6, w = W.w * R, h = W.h * R, out = new Uint8Array(w * h * 4), acc = new Float32Array(w * h * 3), N = W.w * W.h, amb = new Float32Array(N * 3), wall = new Uint8Array(N), solidC = [];
      const AMB = day ? { open: '#d3dbe6', glass: '#c9cbd0', arch: '#c8c4c6', vault: '#bdb2a4', lay: '#b8b0a6', flat: '#bcb5a8', low: '#857a70' } : { open: '#50659f', glass: '#5a6c9e', arch: '#58669a', vault: '#5c5d86', lay: '#565c88', flat: '#66668a', low: '#5e5556' };
      for (let i = 0; i < N; i++) { const x = i % W.w, z = (i / W.w) | 0; wall[i] = isWall(at(W, x, z)) ? 1 : 0; const c = C(AMB[G.roof[i]] || AMB.flat); amb[i * 3] = c.r; amb[i * 3 + 1] = c.g; amb[i * 3 + 2] = c.b; if (at(W, x, z) === 'C') solidC.push([x + .5, z + .5]); }
      for (let i = 0; i < N; i++) if (wall[i]) { let n = 0, a = [0, 0, 0]; const x = i % W.w, z = (i / W.w) | 0; for (const [dx, dz] of DIRS) { const X = x + dx, Z = z + dz, j = Z * W.w + X; if (X < 0 || Z < 0 || X >= W.w || Z >= W.h || wall[j]) continue; n++; for (let k = 0; k < 3; k++) a[k] += amb[j * 3 + k]; } if (n) for (let k = 0; k < 3; k++) amb[i * 3 + k] = a[k] / n; }
      const see = (x, z, X, Z) => { const n = Math.ceil(Math.hypot(X - x, Z - z) / .3); for (let i = 1; i < n; i++) { const a = Math.floor(x + (X - x) * i / n), b = Math.floor(z + (Z - z) * i / n); if (wall[b * W.w + a]) return false; } return true; };
      for (const [lx, lz, r, c, k] of lamps) { const kk = k * (G.roof[Math.floor(lz) * W.w + Math.floor(lx)] === 'low' ? 1 : day ? .34 : 1); if (!kk) continue; for (let tz = Math.max(0, Math.floor(lz - r)); tz <= Math.min(W.h - 1, lz + r); tz++) for (let tx = Math.max(0, Math.floor(lx - r)); tx <= Math.min(W.w - 1, lx + r); tx++) { if (wall[tz * W.w + tx] || !see(lx, lz, tx + .5, tz + .5)) continue; for (let b = 0; b < R; b++) for (let a = 0; a < R; a++) { const x = tx + (a + .5) / R, z = tz + (b + .5) / R, d = ((x - lx) ** 2 + (z - lz) ** 2) / (r * r); if (d >= 1) continue; const f = kk * (1 - d) * (1 - d), i = ((tz * R + b) * w + tx * R + a) * 3; acc[i] += c.r * f; acc[i + 1] += c.g * f; acc[i + 2] += c.b * f; } } }
      const sx = SUN.x / SUN.y, sz = SUN.z / SUN.y, near = (v, step, wd) => { const t = v / step - Math.round(v / step); return Math.abs(t * step) < wd; }, rib = 33.5 / Math.max(3, Math.round(33.5 / 2.4)), box = M.roof || [];
      const sunAt = (x, z) => { const tx = Math.floor(x), tz = Math.floor(z), y = G.y[tz * W.w + tx]; let i = 0; for (let h = y + .1; h <= H; h += .3) { const X = x + sx * (h - y), Z = z + sz * (h - y), a = Math.floor(X), b = Math.floor(Z); if (a < 0 || b < 0 || a >= W.w || b >= W.h) return 1; i = b * W.w + a; if (wall[i]) { if (h < (lowEdge(a, b) ? 1.2 : H)) return 0; } else if (h > G.ceil[i]) return 0; if (h < y + 2.4) for (const c of solidC) if (Math.abs(c[0] - X) < .3 && Math.abs(c[1] - Z) < .3) return .15; }
        const X = x + sx * (H - y), Z = z + sz * (H - y), k = G.roof[i]; if (wall[i]) return 0; if (k === 'open') return 1; if (k === 'arch') return near(Z, rib, .12) || near(X, W.w / 7, .1) ? .3 : 1;
        for (const [x0, z0, x1, z1, q] of box) if (X >= x0 && X < x1 + 1 && Z >= z0 && Z < z1 + 1) { const w = x1 + 1 - x0, d = z1 + 1 - z0; if (q === 'glass') return near(X - x0, 4.8, .14) || near(Z - z0, 1.6, .07) ? .3 : .95; if (q === 'lay') { const m = Math.min(1.5, Math.min(w, d) * .27); return X > x0 + m && X < x1 + 1 - m && Z > z0 + m && Z < z1 + 1 - m && !near(X - x0 - m, (w - 2 * m) / Math.max(1, Math.round((w - 2 * m) / 1.2)), .07) && !near(Z - z0 - m, (d - 2 * m) / Math.max(1, Math.round((d - 2 * m) / 1.2)), .07) ? .85 : 0; } if (q === 'vault') { const lx = w > d, l = lx ? X - x0 - 2.5 : Z - z0 - 1.5, c = lx ? (Z - z0) / d : (X - x0) / w, st = lx ? 4 : 3; return Math.abs(c - .5) < (lx ? .3 : .16) && Math.abs(l / st - Math.floor(l / st) - .5) < (lx ? .38 : .26) ? .85 : 0; } } return 0; };
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = (i + .5) / R, z = (j + .5) / R, tx = Math.floor(x), tz = Math.floor(z), o = (j * w + i) * 4, q = (j * w + i) * 3, fx = Math.max(0, Math.min(W.w - 1.001, x - .5)), fz = Math.max(0, Math.min(W.h - 1.001, z - .5)), a = Math.floor(fx), b = Math.floor(fz), u = fx - a, v = fz - b, A = b * W.w + a;
        const soft = 1 / (1 + .5 * Math.max(acc[q], acc[q + 1], acc[q + 2])); // many lamps close together do not burn out
        for (let k = 0; k < 3; k++) { const m = (amb[A * 3 + k] * (1 - u) + amb[(A + 1) * 3 + k] * u) * (1 - v) + (amb[(A + W.w) * 3 + k] * (1 - u) + amb[(A + W.w + 1) * 3 + k] * u) * v; out[o + k] = Math.min(255, Math.sqrt((m + acc[q + k] * soft) / 2.5) * 255); }
        out[o + 3] = wall[tz * W.w + tx] ? 0 : sunAt(x, z) * 255; }
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = (j * w + i) * 4; if (!wall[Math.floor(j / R) * W.w + Math.floor(i / R)]) continue; for (const [dx, dz] of DIRS) { const a = i + dx * 2, b = j + dz * 2; if (a < 0 || b < 0 || a >= w || b >= h || wall[Math.floor(b / R) * W.w + Math.floor(a / R)]) continue; for (let k = 0; k < 4; k++) out[o + k] = out[(b * w + a) * 4 + k]; break; } } // the rim of a wall copies the room, so its light does not go grey at the foot
      const t = keep(new THREE.DataTexture(out, w, h, THREE.RGBAFormat)); t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; G.lm = { out, w, h, R }; return { lm: { value: t }, sz: { value: new THREE.Vector2(1 / W.w, 1 / W.h) } };
    }
    const EL = { value: 1 }, NIGHT = { value: day ? new V3(.36, .43, .58) : new V3(.13, .19, .39) }; // EL 1: lamps on, 0: only what comes in from outside
    const deep = m => { m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <color_vertex>', 'vColor=color*color;'); }; }; // carve() keeps colours as square roots, for finer dark tones
    function lit(m, U) { // take the baked light instead of the general light, and let sun or moon in only where the plan says
      m.onBeforeCompile = s => {
        s.uniforms.uLM = U.lm; s.uniforms.uSZ = U.sz; s.uniforms.uEL = EL; s.uniforms.uNT = NIGHT; s.vertexShader = 'varying vec3 vWP;varying vec3 vWN;\n' + s.vertexShader.replace('#include <color_vertex>', 'vColor=color*color;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP=position;vWN=normal;');
        s.fragmentShader = 'uniform sampler2D uLM;uniform vec2 uSZ;uniform float uEL;uniform vec3 uNT;varying vec3 vWP;varying vec3 vWN;\n' + s.fragmentShader.replace('#include <aomap_fragment>', 'vec4 lmT=texture2D(uLM,(vWP.xz+vWN.xz*.32)*uSZ);vec3 lmL=lmT.rgb*lmT.rgb*2.5;reflectedLight.indirectDiffuse=diffuseColor.rgb*mix(uNT*(.8+.5*lmT.a)+lmL*.1,lmL,uEL)*(.86+.14*vWN.y+.07*vWN.x-.05*vWN.z);reflectedLight.directDiffuse*=lmT.a;reflectedLight.directSpecular*=lmT.a;');
      };
    }
    const CW2 = Math.ceil(CW / 2), coarse = c => (c % CW >> 1) + CW2 * (Math.floor(c / CW) >> 1), blocks4 = M ? cells.map(() => { const g = new THREE.Group(); g.matrixAutoUpdate = false; group.add(g); return g; }) : null;
    // cut one merged buffer into the squares of the plan
    function carve(k, mat, take) {
      const B = bufs[k], n = B.p.length / 9, wide = n < 2600 ? 2 : n < 30000 ? 1 : 0, cell = new Uint16Array(n), count = new Uint32Array(cells.length), withU = !!mat.map;
      for (let i = 0; i < n; i++) { const p = i * 9, c = cellOf((B.p[p] + B.p[p + 3] + B.p[p + 6]) / 3 + B.n[p] * .2, (B.p[p + 2] + B.p[p + 5] + B.p[p + 8]) / 3 + B.n[p + 2] * .2); cell[i] = wide === 2 ? 0 : wide ? coarse(c) : c; count[cell[i]]++; }
      const at = [], P = [], Nn = [], U = [], Cc = []; for (let c = 0; c < cells.length; c++) if (count[c]) { P[c] = new Float32Array(count[c] * 9); Nn[c] = new Int8Array(count[c] * 9); U[c] = withU ? new Float32Array(count[c] * 6) : null; Cc[c] = new Uint8Array(count[c] * 9); at[c] = 0; }
      for (let i = 0; i < n; i++) { const c = cell[i], o = at[c]++; for (let j = 0; j < 9; j++) { P[c][o * 9 + j] = B.p[i * 9 + j]; Nn[c][o * 9 + j] = Math.round(B.n[i * 9 + j] * 127); Cc[c][o * 9 + j] = Math.min(255, Math.round(Math.sqrt(Math.max(0, B.c[i * 9 + j])) * 255)); } if (withU) for (let j = 0; j < 6; j++) U[c][o * 6 + j] = B.u[i * 6 + j]; }
      for (const c in P) { const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(P[c], 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn[c], 3, true)); g.setAttribute('color', new THREE.BufferAttribute(Cc[c], 3, true)); if (withU) g.setAttribute('uv', new THREE.BufferAttribute(U[c], 2)); const m = new THREE.Mesh(g, mat); m.name = k; m.matrixAutoUpdate = false; m.receiveShadow = take; m.renderOrder = { shade: 1, glow: 2, glass: 3, pane: 3 }[k] || 0; (wide === 2 ? group : wide ? blocks4[c] : cells[c]).add(m); }
    }
    // which squares can be seen: rays over the plan from the player and from where the camera may stand
    let seenX = -99, seenZ = -99, seenW = false;
    function look(p, wide) {
      if (wide === seenW && Math.abs(p.x - seenX) + Math.abs(p.z - seenZ) < .35) return; seenW = wide; seenX = p.x; seenZ = p.z; const seen = new Uint8Array(cells.length), mark = (x, z) => { for (const a of [-1.6, 1.6]) for (const b of [-1.6, 1.6]) seen[cellOf(x + a, z + b)] = 1; };
      const cast = (x, z, n, far) => { for (let i = 0; i < n; i++) { const a = i / n * PI * 2, dx = Math.cos(a) * .5, dz = Math.sin(a) * .5; let X = x, Z = z; for (let d = 0; d < far; d += .5) { X += dx; Z += dz; if (d % 1.5 === 0) mark(X, Z); if (isWall(at(W, Math.floor(X), Math.floor(Z)))) { mark(X, Z); break; } } } };
      mark(p.x, p.z); cast(p.x, p.z, 110, 60); for (const [dx, dz] of DIRS) { let k = 0; while (k < 3 && !isWall(at(W, Math.floor(p.x + dx * (k + .8)), Math.floor(p.z + dz * (k + .8))))) k += .5; if (k > 1) cast(p.x + dx * k, p.z + dz * k, 80, 60); }
      for (const s of small) { const on = Math.hypot(s.x - p.x, s.z - p.z) < s.r * (wide ? 2 : 1); if (on !== s.on) { s.on = on; s.o.traverse(o => o.layers.set(on ? 0 : 3)); } }
      for (const g of blocks4) g.visible = false; cells.forEach((g, i) => { g.visible = !!seen[i]; if (seen[i]) blocks4[coarse(i)].visible = true; });
    }

    // ---------- doors on the cubicles, cameras, steam and what has been thrown in the van ----------
    function dressing() {
      const box1 = b1(), sign = (bg, t) => keep(tex(canvas(256, 80, g => { g.fillStyle = '#fff8ea'; g.fillRect(0, 0, 256, 80); g.fillStyle = bg; g.fillRect(6, 6, 244, 68); g.fillStyle = '#ffffff'; g.font = '900 44px Verdana, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 128, 43, 226); }), true)), signs = M.wc ? [sign('#2f9e5c', 'FREE'), sign('#d8352f', 'BUSY')] : [];
      // two leaves that shut on one picture: boards, a carrot sign and a scribble. Unturned faces show its left half, turned ones the right half.
      const doorT = keep(tex(canvas(512, 420, g => {
        g.fillStyle = LV ? '#3f8f8a' : '#e2705c'; g.fillRect(0, 0, 512, 420); g.fillStyle = 'rgba(0,0,0,.12)'; for (const o of [0, 256]) for (let x = 50; x < 250; x += 50) g.fillRect(o + x, 0, 4, 420); g.strokeStyle = 'rgba(255,248,230,.8)'; g.lineWidth = 8; for (const o of [0, 256]) g.strokeRect(o + 13, 13, 230, 394);
        g.fillStyle = '#fff6e2'; g.beginPath(); g.arc(256, 150, 92, 0, 7); g.fill(); g.lineWidth = 7; g.strokeStyle = LV ? '#25605c' : '#a5402f'; g.stroke();
        g.save(); g.translate(256, 158); g.rotate(.35); g.scale(1.55, 1.55); g.lineJoin = 'round'; g.fillStyle = '#ff9a3c'; g.strokeStyle = '#2b1a24'; g.lineWidth = 5; g.beginPath(); g.moveTo(-20, -16); g.quadraticCurveTo(0, -30, 20, -16); g.quadraticCurveTo(17, 18, 0, 46); g.quadraticCurveTo(-17, 18, -20, -16); g.fill(); g.stroke(); g.fillStyle = '#5cb85a'; for (const a of [-.5, 0, .5]) { g.beginPath(); g.ellipse(Math.sin(a) * 32, -22 - Math.cos(a) * 13, 5, 15, a, 0, 7); g.fill(); g.stroke(); } g.restore();
        g.fillStyle = 'rgba(255,248,230,.95)'; g.font = '700 27px "Comic Sans MS", cursive'; g.textAlign = 'center'; for (const [x, y, a, t] of [[128, 318, -.06, 'knock knock'], [384, 330, .05, 'who hops there']]) { g.save(); g.translate(x, y); g.rotate(a); g.fillText(t, 0, 0, 196); g.restore(); }
        g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(253, 0, 6, 420); }), true)), phong = o => keep(new THREE.MeshPhongMaterial({ shininess: 30, specular: 0x221a14, ...o }));
      const half = k => G3('leaf' + k, () => { const p = new THREE.PlaneGeometry(1, 1), u = p.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, (u.getX(i) + k) / 2); return p; });
      // a set of materials for all doors, and a second, thin one for the cubicle that the player sits in while the camera looks in from outside
      const DM = [{ pic: phong({ map: doorT }), body: std(LV ? '#2f6f6b' : '#b9503f'), bar: brassM }, { pic: phong({ map: doorT, transparent: true }), body: std(LV ? '#2f6f6b' : '#b9503f', { transparent: true }), bar: keep(brassM.clone()) }]; DM[1].bar.transparent = true; DM[1].pic.depthWrite = DM[1].bar.depthWrite = DM[1].body.visible = false; let thin = 1;
      const stalls = WC.map(s => {
        const y = floorOf(Math.floor(s.x), Math.floor(s.z)), tx = -s.dz, tz = s.dx, g = new THREE.Group(), base = Math.atan2(-tz, tx), w = s.w / 2 - .07, o = { i: s.i, s, k: 0, on: 0, ghost: 0, out: false, leaf: [], parts: [] };
        put(g, s.x + s.dx * s.d / 2, y, s.z + s.dz * s.d / 2); const part = (m, k) => { o.parts.push([m, k]); return m; };
        for (const e of [-1, 1]) { // hinged on both side walls, opening inwards
          const h = new THREE.Group(), lh = DOOR.hi - DOOR.lo, ly = (DOOR.hi + DOOR.lo) / 2; h.position.set(tx * e * (s.w / 2 - .06), 0, tz * e * (s.w / 2 - .06)); g.add(h);
          const d = part(mesh(box1, DM[0].body, w / 2, ly, 0, h), 'body'); d.scale.set(w, lh, .045);
          for (const f of [1, -1]) { const q = part(mesh(half(f > 0 ? 0 : 1), DM[0].pic, w / 2, ly, f * .025, h, false), 'pic'); q.scale.set(w, lh, 1); if (f < 0) q.rotation.y = PI; const c = part(mesh(cyl(12), DM[0].bar, w - .1, ly - .1, f * .07, h, false), 'bar'); c.scale.set(.017, .24, .017); for (const u of [-.1, .1]) { const b = part(mesh(box1, DM[0].bar, w - .1, ly - .1 + u, f * .045, h, false), 'bar'); b.scale.set(.028, .028, .05); } }
          o.leaf.push({ h, base: base + (e > 0 ? PI : 0), turn: e * 1.54 });
        }
        o.parts[0][0].onBeforeRender = (r, sc, cam) => { const c = cam.matrixWorld.elements; o.out = (c[12] - s.x) * s.dx + (c[14] - s.z) * s.dz > s.d / 2 - .12; };
        const lock = o.lock = keep(new THREE.MeshBasicMaterial({ map: signs[0] })), pl = G3('pl', () => new THREE.PlaneGeometry(1, 1)), sw = Math.min(.92, s.w - .1), b = mesh(box1, std('#fff8ea'), 0, DOOR.rail + .27, 0, g); b.rotation.y = base; b.scale.set(sw + .05, .33, .05);
        for (const f of [1, -1]) { const k = mesh(pl, lock, s.dx * f * .03, DOOR.rail + .27, s.dz * f * .03, g, false); k.scale.set(sw, .29, 1); k.rotation.y = Math.atan2(s.dx * f, s.dz * f); }
        return o;
      });
      const doorsOf = ([x0, z0, x1, z1]) => { const o = []; for (const [dx, dz] of DIRS) { let n = 0, sx = 0, sz = 0; for (let k = 0; k <= (dx ? z1 - z0 : x1 - x0); k++) { const x = dx ? (dx > 0 ? x1 + 1 : x0 - 1) : x0 + k, z = dx ? z0 + k : dz > 0 ? z1 + 1 : z0 - 1; if (!isWall(at(W, x, z))) { n++; sx += x + .5; sz += z + .5; } else if (n) { o.push([sx / n, sz / n, !!dx]); n = sx = sz = 0; } } if (n) o.push([sx / n, sz / n, !!dx]); } return o; }, fuseSign = keep(new THREE.MeshBasicMaterial({ map: sign('#c98a1c', 'POWER') }));
      const cams = (M.cctv || []).map(c => { const T = Math.min(G.ceil[c.z * W.w + c.x] - .2, floorOf(c.x, c.z) + 3.5), g = new THREE.Group(); put(g, c.x + .5 - Math.cos(c.a) * .3, T, c.z + .5 - Math.sin(c.a) * .3); g.rotation.y = -c.a; const m = std('#e9e6df'), dk = std('#2f3440'), b = mesh(box1, m, .08, -.1, 0, g, false); b.scale.set(.36, .17, .17); b.rotation.z = -.35; const a = mesh(box1, dk, -.12, .02, 0, g, false); a.scale.set(.06, .28, .06); const l = mesh(cyl(12), dk, .27, -.17, 0, g, false); l.scale.set(.06, .06, .06); l.rotation.z = PI / 2 - .35; const lm = keep(new THREE.MeshBasicMaterial({ color: C('#4a1a20') })), dot = mesh(ball(), lm, .22, -.03, .05, g, false); dot.scale.setScalar(.03); const s = glowSprite('#ff2f3a', .8, .9); s.position.set(.24, -.03, .06); s.visible = false; g.add(s); return { lm, s, x: c.x, z: c.z }; });
      // the wall of screens: one small picture, a patch of it redrawn now and then while the player is near enough to see it
      const wall = guardRoom && (() => {
        const n = SCREENS.length, cw = 128, ch = 96, cv = canvas(cw * 4, ch * 2, () => { }), g = cv.getContext('2d'), names = (M.cctv || []).map(c => c.n), t = keep(tex(cv, true)), B = { p: [], n: [], u: [], c: [] }; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
        const draw = (i, k) => { // a grey-blue room in depth, frames on the wall, sometimes a bunny passing, sometimes just snow
          const X = i % 4 * cw, Y = (i >> 2) * ch, h = (a, b) => hash(i * 7 + a, b, 21), look = Math.floor(k / 9), cam = Math.floor(h(look, 1) * names.length); g.save(); g.beginPath(); g.rect(X, Y, cw, ch); g.clip(); g.translate(X, Y);
          if (h(k, 5) < .06) { for (let j = 0; j < 150; j++) { g.fillStyle = 'rgb(' + [0, 0, 0].fill(Math.floor(60 + 170 * hash(j, k, i))) + ')'; g.fillRect((j % 15) * 9, Math.floor(j / 15) * 10, 9, 10); } g.restore(); return; }
          const a = .28 + h(look, 2) * .2, L0 = cw * a, R0 = cw * (a + .42); g.fillStyle = '#5d7f94'; g.fillRect(0, 0, cw, ch); g.fillStyle = '#3d5a70'; g.beginPath(); g.moveTo(0, 0); g.lineTo(L0, 22); g.lineTo(L0, 56); g.lineTo(0, ch); g.fill(); g.fillStyle = '#466880'; g.beginPath(); g.moveTo(cw, 0); g.lineTo(R0, 22); g.lineTo(R0, 56); g.lineTo(cw, ch); g.fill(); g.fillStyle = '#8fb3bd'; g.beginPath(); g.moveTo(0, ch); g.lineTo(L0, 56); g.lineTo(R0, 56); g.lineTo(cw, ch); g.fill(); g.fillStyle = '#c4dfe2'; g.beginPath(); g.moveTo(0, 0); g.lineTo(L0, 22); g.lineTo(R0, 22); g.lineTo(cw, 0); g.fill();
          g.fillStyle = '#e6d9a8'; g.fillRect(L0 + 12, 29, 15, 12); g.fillStyle = '#a8606a'; g.fillRect(L0 + 14, 31, 11, 8); g.fillStyle = '#22364a'; g.fillRect(R0 - 16, 34, 9, 22);
          if (h(look, 3) < .6) { const x = ((h(look, 4) * cw + k * 11 * (h(look, 6) < .5 ? 1 : -1)) % cw + cw) % cw, b = Math.abs(Math.sin(k * 1.7)) * 3, y = 76 - b; g.fillStyle = '#1d2b3c'; g.beginPath(); g.ellipse(x, y, 7, 9, 0, 0, 7); g.ellipse(x - 3, y - 13, 2, 7, -.15, 0, 7); g.ellipse(x + 3, y - 13, 2, 7, .15, 0, 7); g.fill(); }
          g.fillStyle = 'rgba(0,0,0,.16)'; for (let q = 0; q < ch; q += 4) g.fillRect(0, q, cw, 1.4); g.fillStyle = 'rgba(210,250,255,.16)'; g.fillRect(0, k * 13 % ch, cw, 9); g.fillStyle = '#eafcff'; g.font = '700 10px Verdana, sans-serif'; g.fillText((names[cam] || '').slice(0, 18), 6, 89); if (k % 2) { g.fillStyle = '#ff4a4a'; g.beginPath(); g.arc(cw - 11, 11, 4, 0, 7); g.fill(); } g.restore();
        };
        SCREENS.forEach(([z, h, w, ht], i) => { draw(i, i); const u0 = i % 4 / 4 + .002, u1 = (i % 4 + 1) / 4 - .002, v1 = 1 - (i >> 2) / 2 - .003, v0 = 1 - ((i >> 2) + 1) / 2 + .003, P = (o, k) => { const [X, Z] = guardRoom.K.P(1.352, z + o * w / 2); return [X, guardRoom.y + h + k * ht / 2, Z]; }, q = [P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)], U = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]; for (const j of [0, 1, 2, 0, 2, 3]) { B.p.push(...q[j]); B.n.push(0, 1, 0); B.u.push(...U[j]); } });
        const geoS = keep(toGeo(B, false)), m = keep(new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide })), o = new THREE.Mesh(geoS, m), hold = new THREE.Group(); hold.add(o); const D = M.desk; put(hold, D.x + .5, 0, D.z + .5); o.position.set(-D.x - .5, 0, -D.z - .5); t.needsUpdate = true;
        const lab = keep(new THREE.MeshBasicMaterial({ map: sign('#2b3a5c', 'SECURITY') })), pl = G3('pl', () => new THREE.PlaneGeometry(1, 1)); for (const [x, z, X] of guardRoom.doors) for (const f of [1, -1]) { const s = mesh(pl, lab, 0, 0, 0, null, false); group.remove(s); put(s, x + (X ? f * .03 : 0), guardRoom.y + 2.5, z + (X ? 0 : f * .03)); s.scale.set(.96, .3, 1); s.rotation.y = X ? f * PI / 2 : f > 0 ? 0 : PI; }
        let next = 0, k = 0; return { x: D.x, z: D.z, m, step(time) { if (time < next && next - time < 1) return; next = time + .13; const i = ++k % n; draw(i, Math.floor(k / n) + i * 3); t.needsUpdate = true; } };
      })();
      // the cell door: five bars, a lock plate and a sign that needs no explaining. It swings out of the cell while W.jail.open
      const gate = cell && (() => {
        const J = M.jail, g = new THREE.Group(), [hx, hz] = cell.K.P(BARS.u, -.47); put(g, hx, cell.y, hz); const h = new THREE.Group(), im = std('#4a5474', { metalness: .35, roughness: .5 }), top = BARS.top - .1; h.rotation.y = -cell.a; g.add(h);
        const b = (m, geo, x, y, z, sx, sy, sz) => { const o = mesh(geo, m, x, y, z, h); o.scale.set(sx, sy, sz); return o; }; for (const y of [.09, 1.2, top - .04]) b(im, box1, 0, y, .47, .05, .08, .94); for (let i = 0; i < 6; i++) b(im, cyl(8), 0, top / 2 + .02, .04 + i * .172, .023, top - .06, .023); b(brassM, box1, 0, 1.2, .83, .09, .24, .17); for (const f of [-1, 1]) b(std('#2b1a24'), box1, f * .046, 1.19, .83, .004, .07, .03);
        const lab = keep(new THREE.MeshBasicMaterial({ map: sign('#8a2f38', 'JAIL') })), [sx, sz] = cell.K.P(J.d / 2 + .115, 0), s = mesh(G3('pl', () => new THREE.PlaneGeometry(1, 1)), lab, 0, 0, 0, null, false); group.remove(s); put(s, sx, cell.y + BARS.top + .34, sz); s.scale.set(1.15, .36, 1); s.rotation.y = Math.atan2(J.dx, J.dz);
        return { h, k: 0, v: 0 };
      })();
      // the electricity: lever, needle and three bulbs; the red one keeps blinking in the dark so that a guard finds it
      const fuse = board && (() => {
        const D = M.power, g = new THREE.Group(), [x, z] = board.K.P(0, 0); put(g, x, board.y, z); g.rotation.y = -D.a; const lv = new THREE.Group(); lv.position.set(.23, 1.18, .3); g.add(lv); const b = (m, geo, px, py, pz, sx, sy, sz, p) => { const o = mesh(geo, m, px, py, pz, p || g, false); o.scale.set(sx, sy, sz); return o; };
        b(std('#e6e9ea'), box1, -.03, .12, 0, .05, .28, .06, lv); b(std('#e8362f'), ball(), -.04, .28, 0, .07, .07, .07, lv); const face = b(keep(new THREE.MeshBasicMaterial({ color: C('#fff3dc') })), cyl(20), .25, 1.62, -.28, .17, .02, .17); face.rotation.z = PI / 2; const nd = new THREE.Group(); nd.position.set(.235, 1.56, -.28); g.add(nd); b(keep(new THREE.MeshBasicMaterial({ color: C('#c22a30') })), box1, 0, .07, 0, .01, .17, .02, nd);
        const bulb = [0, 1, 2].map(i => { const m = keep(new THREE.MeshBasicMaterial({ color: C('#ffffff') })); b(m, ball(), .24, 1.72, .12 + i * .16, .045, .045, .045); return m; }), red = glowSprite('#ff3a34', 1.5, 0); red.position.set(.1, 1.72, .28); g.add(red);
        for (const [dx, dz, X] of doorsOf(D.room)) for (const f of [1, -1]) { const s = mesh(G3('pl', () => new THREE.PlaneGeometry(1, 1)), fuseSign, 0, 0, 0, null, false); group.remove(s); const fl = floorOf(Math.floor(dx), Math.floor(dz)); put(s, dx + (X ? f * .52 : 0), (stairOf(Math.floor(dx), Math.floor(dz)) ? 0 : fl) + 2.28, dz + (X ? 0 : f * .52)); s.scale.set(1.05, .33, 1); s.rotation.y = X ? f * PI / 2 : f > 0 ? 0 : PI; }
        const on = C('#7dffb0'), off = C('#1d3a30'), rd = C('#ff4038'), rdo = C('#3a1416');
        return (e, time) => { lv.rotation.z = (1 - e) * 2.5 + .1; nd.rotation.x = (e - .5) * -1.7 + (e > .5 ? Math.sin(time * 9) * .03 : 0); const bl = Math.sin(time * 5) > 0; bulb[0].color.copy(e > .5 ? on : off); bulb[1].color.copy(e > .5 ? on : off); bulb[2].color.copy(e < .5 && bl ? rd : rdo); red.material.opacity = e < .5 ? (bl ? .8 : .25) : 0; };
      })();
      // the flaps of the garbage chute: hung at the top, one kick and they swing in and out until they are tired
      const flapT = holes.length && keep(tex(canvas(256, 212, g => {
        g.fillStyle = '#e9efe6'; g.fillRect(0, 0, 256, 212); g.fillStyle = '#2c8450'; g.fillRect(0, 0, 256, 12); g.fillRect(0, 0, 10, 212); g.fillRect(246, 0, 10, 212); g.fillRect(0, 202, 256, 10); g.fillStyle = 'rgba(20,60,40,.12)'; g.fillRect(10, 150, 236, 52);
        g.fillStyle = '#2b1a24'; for (const x of [88, 168]) { g.beginPath(); g.ellipse(x, 58, 11, 15, 0, 0, 7); g.fill(); } g.fillStyle = '#ffffff'; for (const x of [92, 172]) { g.beginPath(); g.arc(x, 52, 4.5, 0, 7); g.fill(); } g.fillStyle = '#ff9fae'; for (const x of [62, 194]) { g.beginPath(); g.ellipse(x, 80, 15, 9, 0, 0, 7); g.fill(); }
        g.fillStyle = '#e2705c'; g.beginPath(); g.ellipse(128, 72, 9, 6, 0, 0, 7); g.fill(); g.strokeStyle = '#2b1a24'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(128, 78); g.quadraticCurveTo(124, 96, 106, 92); g.moveTo(128, 78); g.quadraticCurveTo(132, 96, 150, 92); g.stroke();
        g.fillStyle = '#1f6b40'; g.font = '900 56px Verdana, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TRASH', 128, 156, 220); }), true)), flapM = flapT && phong({ map: flapT, emissive: C('#ffffff'), emissiveMap: flapT, emissiveIntensity: day ? .12 : .38 });
      const flaps = holes.map((c, id) => {
        const g = new THREE.Group(), h = new THREE.Group(); put(g, c.x, c.y, c.z); g.rotation.y = -c.a; h.position.set(HATCH.u, HATCH.top, 0); g.add(h); const m = mesh(box1, flapM, 0, -HATCH.h / 2, 0, h); m.scale.set(.045, HATCH.h - .02, HATCH.w - .02); const b = mesh(box1, brassM, .045, -HATCH.h + .1, 0, h, false); b.scale.set(.05, .035, .34);
        const N = 18, pg = keep(new THREE.BufferGeometry()), pc = []; for (let j = 0; j < N; j++) { const q = C(j % 4 === 3 ? '#a9e08a' : j % 3 ? '#fff6e2' : '#cdb89c'); pc.push(q.r, q.g, q.b); } pg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(N * 3), 3)); pg.setAttribute('color', new THREE.Float32BufferAttribute(pc, 3));
        const puff = new THREE.Points(pg, keep(new THREE.PointsMaterial({ map: puffT, size: .5, vertexColors: true, transparent: true, depthWrite: false }))); puff.frustumCulled = false; puff.renderOrder = 8; puff.visible = false; add(puff, c.x, c.y, c.z);
        return { id, h, k: 0, v: 0, t: 9, puff, dx: Math.cos(c.a), dz: Math.sin(c.a) };
      });
      kick = id => { const f = flaps[id]; if (f) { f.v = 13; f.t = 0; } };
      let clangT = 0, clangI = -1;
      const swing = (W, dt) => {
        const c = W.clang; if (c && c.t > 0) { if (c.id !== clangI || c.t > clangT + .01) kick(c.id); clangI = c.id; clangT = c.t = Math.max(0, c.t - dt); } else { clangI = -1; clangT = 0; }
        for (const f of flaps) {
          if (f.k || f.v) { for (let s = Math.min(dt, .1); s > 0; s -= .02) { const q = Math.min(s, .02); f.v += (-f.k * 95 - f.v * 3.2) * q; f.k += f.v * q; if (f.k < -.5) { f.k = -.5; f.v *= -.4; } } if (Math.abs(f.k) < .004 && Math.abs(f.v) < .05) f.k = f.v = 0; f.h.rotation.z = -f.k; } // k > 0: into the wall
          if (f.t < 1.1) { f.t += dt; const t = Math.min(1, f.t / 1.1), o = 1 - (1 - t) * (1 - t), p = f.puff.geometry.attributes.position; f.puff.visible = t < 1; f.puff.material.opacity = .85 * (1 - t); f.puff.material.size = .28 + o * .42;
            for (let j = 0; j < p.count; j++) { const a = (hash(j, 3) - .5) * 1.1, r = .3 + o * (.35 + hash(j, 7) * .75), s = Math.sin(a) * r + (hash(j, 9) - .5) * .5; p.setXYZ(j, f.dx * r - f.dz * s, .62 + hash(j, 5) * .5 + o * .45 * (hash(j, 11) - .2), f.dz * r + f.dx * s); } p.needsUpdate = true; }
        }
      };
      const steam = G.steam ? [0, 1, 2, 3].map(i => { const s = add(new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glowT, color: C(day ? '#ffffff' : '#ffe3c0'), transparent: true, depthWrite: false })))); return s; }) : [], van = new Map(), up = new V3();
      const inVan = l => { // how a thrown piece ends up: leaning, a bit crooked, all of it on the van's floor
        const n = van.size, v = views[l.id], K = G.van.K, side = n % 2 ? -1 : 1, row = Math.floor(n / 2) % 6, g = new THREE.Group(); let o;
        if (v && v.pic) { const w = .72, h = w * v.pic.ih / v.pic.iw, fr = mesh(box1, std('#7a4a2a'), 0, h / 2, 0, g, false); fr.scale.set(w + .1, h + .1, .05); const pm = keep(new THREE.MeshBasicMaterial({ map: v.pic.ct, color: C('#d8d0c8') })); const q = mesh(G3('pl', () => new THREE.PlaneGeometry(1, 1)), pm, 0, h / 2, .03, g, false); q.scale.set(w, h, 1); if (l.fake || l.master) q.material.map = v.pic.ct; g.rotation.set(-.22, 0, (hash(n, 5) - .5) * .25, 'YXZ'); g.rotation.y = -M.van[2] + PI + (side > 0 ? -.5 : .5) + (row ? .3 : 0) - PI / 2; }
        else if (l.k === 'S') { o = mesh(G3('gem', () => new THREE.OctahedronGeometry(.17, 0)), std('#2fd0c4', { emissive: C('#2fd0c4'), emissiveIntensity: .55 }), 0, .2, 0, g); }
        else { o = fit(l.prize && LV ? MH.art.regent() : l.k === 'v' ? MH.art.vase(l.seed) : MH.art.trinket(l.seed), .5, .42); g.add(o); g.rotation.z = (hash(n, 6) - .5) * .5; }
        const [x, z] = K.P(-1.45 + row * .36, side * (.3 + (row % 2) * .14)); add(g, x, G.van.y + (n > 11 ? .3 : 0), z); g.userData.t = 0; van.set(l.id, g);
      };
      return (W, dt, time, eye) => {
        const p = W.p, e = eye || p; if (e) { look(e, !!eye); const k = eye ? 7 : 0, fx = Math.round(e.x + Math.cos(eye ? eye.a || 0 : 0) * k), fz = Math.round(e.z + Math.sin(eye ? eye.a || 0 : 0) * k); sun.target.position.set(fx, 1.2, fz); sun.position.copy(dir).multiplyScalar(28).add(sun.target.position); }
        if (wall && p && Math.abs(p.x - wall.x) + Math.abs(p.z - wall.z) < 12) { wall.step(time); const f = .93 + .07 * Math.sin(time * 31) * Math.sin(time * 7.3); wall.m.color.setRGB(f, f, f).multiplyScalar(EL.value); } if (fuse) fuse(EL.value, time);
        if (flaps.length) swing(W, dt);
        if (gate) { const w = W.jail && W.jail.open ? 1 : 0; gate.v += ((w - gate.k) * 90 - gate.v * 11) * Math.min(dt, .04); gate.k += gate.v * Math.min(dt, .04); if (gate.k < 0) { gate.k = 0; gate.v *= -.3; } gate.h.rotation.y = -cell.a + gate.k * 1.45; } // clangs shut with a little bounce
        let peek = false;
        for (const o of stalls) {
          const w = W.stalls && W.stalls[o.i], shut = w && w.shut ? 1 : 0, s = o.s; o.k += (shut - o.k) * Math.min(1, dt * 11); if (Math.abs(shut - o.k) < .002) o.k = shut; for (const l of o.leaf) l.h.rotation.y = l.base + (1 - o.k) * l.turn; if (o.on !== shut) { o.on = shut; o.lock.map = signs[shut]; }
          const mine = shut && p && Math.abs((p.x - s.x) * s.dx + (p.z - s.z) * s.dz) < s.d / 2 && Math.abs((p.x - s.x) * s.dz - (p.z - s.z) * s.dx) < s.w / 2, ghost = mine && (o.out || thin < .99) ? 1 : 0; if (mine && o.out) peek = true;
          if (o.ghost !== ghost) { o.ghost = ghost; for (const [m, k] of o.parts) m.material = DM[ghost][k]; }
        }
        thin += ((peek ? .2 : 1) - thin) * Math.min(1, dt * 9); if (!peek && thin > .985) thin = 1; for (const k in DM[1]) DM[1][k].opacity = thin;
        cams.forEach((c, i) => { const q = W.cctv && W.cctv[i], on = !!(q && q.live) && EL.value > .5; c.lm.color.copy(C(on ? '#ff3a44' : '#4a1a20')); c.s.visible = on; if (on) c.s.material.opacity = .6 + .4 * Math.sin(time * 9); });
        steam.forEach((s, i) => { const t = (time * .32 + i / 4) % 1; s.position.set(G.steam[0] + Math.sin(time + i * 2) * .12 * t, G.steam[2] + t * 1.3, G.steam[1] + t * .3); s.scale.setScalar(.35 + t * .8); s.material.opacity = Math.sin(t * PI) * .28; });
        if (G.van) { for (const l of W.loot) if (l.van && !van.has(l.id)) inVan(l); for (const [id, g] of van) { if (!W.loot[id] || !W.loot[id].van) { g.parent.remove(g); van.delete(id); continue; } if (g.userData.t < 1) { const t = g.userData.t = Math.min(1, g.userData.t + dt * 3); g.scale.setScalar(.3 + .7 * t); g.position.y = G.van.y + Math.sin(t * PI) * .35 + (1 - t) * .2; } } }
      };
    }

    // ---------- turn the buffers into meshes ----------
    const tile = (t, m) => { keep(t); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; m.map = t; return m; };
    const P = { vertexColors: true };
    const mats = {
      paint: new THREE.MeshLambertMaterial(P), wall: tile(tex(paleWall()), new THREE.MeshLambertMaterial({ ...P, color: new THREE.Color(1.2, 1.2, 1.2) })),
      floor: tile(MH.art.floorTex(), new THREE.MeshPhongMaterial({ ...P, shininess: 42, specular: C('#4a3024') })), rug: tile(MH.art.rugTex(), new THREE.MeshLambertMaterial(P)),
      brass: new THREE.MeshPhongMaterial({ ...P, color: brassM.color, specular: brassM.specular, shininess: 60, emissive: brassM.emissive, emissiveIntensity: .7 }),
      iron: new THREE.MeshLambertMaterial(P), lamp: new THREE.MeshBasicMaterial(P), banner: new THREE.MeshLambertMaterial({ ...P, map: keep(tex(bannerCanvas(), true)) }),
      glass: new THREE.MeshPhongMaterial({ ...P, transparent: true, opacity: .26, side: THREE.DoubleSide, depthWrite: false, shininess: 120, specular: 0xffffff }), glassEdge: new THREE.MeshBasicMaterial({ ...P, color: C('#bff5ee') }),
      roof: new THREE.MeshBasicMaterial({ ...P, transparent: true, opacity: .05, side: THREE.DoubleSide, depthWrite: false }),
      shade: new THREE.MeshBasicMaterial({ map: keep(tex(shadeCanvas(), true)), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
      glow: new THREE.MeshBasicMaterial({ ...P, map: glowT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    };
    if (M) {
      for (const k of ['stone', 'damask', 'tiles', 'glyph']) mats[k] = tile(MH.art.surface(k), new THREE.MeshLambertMaterial(P)); for (const k of ['slab', 'herring', 'check']) mats[k] = tile(MH.art.surface(k), new THREE.MeshPhongMaterial({ ...P, shininess: k === 'slab' ? 18 : 40, specular: C(k === 'slab' ? '#2a2622' : '#4a3a2c') }));
      mats.stone.map.repeat.set(.5, .5); mats.damask.map.repeat.set(.62, .62); mats.glyph.map.repeat.set(.42, .42); mats.slab.map.repeat.set(.5, .5); mats.herring.map.repeat.set(.42, .42); mats.check.map.repeat.set(.5, .5); mats.tiles.map.repeat.set(.8, .8);
      mats.hedge = new THREE.MeshLambertMaterial(P); mats.sign = new THREE.MeshLambertMaterial({ ...P, map: keep(tex(signCanvas(), true)), emissive: C('#ffffff'), emissiveIntensity: .25 }); mats.sign.emissiveMap = mats.sign.map;
      mats.pane = new THREE.MeshPhongMaterial({ ...P, transparent: true, opacity: day ? .24 : .15, side: THREE.DoubleSide, depthWrite: false, shininess: 90, specular: 0x3a4a52 }); mats.steel = new THREE.MeshLambertMaterial({ ...P, side: THREE.DoubleSide });
      const lm = bake(); for (const k of ['paint', 'wall', 'floor', 'rug', 'brass', 'iron', 'banner', 'stone', 'damask', 'tiles', 'glyph', 'slab', 'herring', 'check', 'hedge', 'steel']) lit(mats[k], lm);
      for (const k in mats) if (k !== 'roof' && k !== 'shade' && !mats[k].onBeforeCompile.length) deep(mats[k]);
      mats.brass.emissiveIntensity = day ? .6 : .32;
    }
    const noCast = { floor: 1, rug: 1, lamp: 1, glass: 1, glassEdge: 1, roof: 1, shade: 1, glow: 1, iron: 1, pane: 1 }, noTake = { lamp: 1, glass: 1, glassEdge: 1, roof: 1, shade: 1, glow: 1, iron: 1 };
    for (const k in mats) {
      keep(mats[k]); if (!bufs[k]) continue;
      if (M && k !== 'roof') { carve(k, mats[k], !noTake[k]); bufs[k] = null; continue; }
      const m = new THREE.Mesh(keep(toGeo(bufs[k])), mats[k]); m.name = k; m.castShadow = !noCast[k]; m.receiveShadow = !noTake[k]; m.matrixAutoUpdate = false; m.renderOrder = { shade: 1, glow: 2, glass: 3, roof: 4 }[k] || 0; group.add(m); bufs[k] = null;
    }

    // ---------- sky, moon, light ----------
    const cx = W.w / 2, cz = W.h / 2, moonDir = (M ? new V3(-.62, .46, .62) : new V3(-.52, .5, -.78)).normalize();
    {
      const g = new THREE.SphereGeometry(110, 32, 20), p = g.attributes.position, col = [], hi = C(day ? '#3f8fd8' : M ? '#070d26' : '#2b0a26'), md = C(day ? '#8cc7ee' : M ? '#142350' : '#5a1c4a'), lo = C(day ? '#f3ead2' : M ? '#3a4f86' : '#b2506a'), c = new THREE.Color();
      for (let i = 0; i < p.count; i++) { const t = p.getY(i) / 110; if (t > .3) c.copy(md).lerp(hi, Math.min(1, (t - .3) / .45)); else c.copy(lo).lerp(md, Math.max(0, t + .05) / .35); col.push(c.r, c.g, c.b); }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); const m = add(new THREE.Mesh(keep(g), keep(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false, fog: false }))), cx, 0, cz); m.renderOrder = -10;
      const sp = [], sc = []; for (let i = 0; i < 420; i++) { const a = hash(i, 1) * PI * 2, y = .12 + hash(i, 2) * .88, r = Math.sqrt(1 - y * y), b = .35 + hash(i, 3) * .65; if (Math.cos(a) * r * moonDir.x + y * moonDir.y + Math.sin(a) * r * moonDir.z > .985) continue; sp.push(Math.cos(a) * r * 104, y * 104, Math.sin(a) * r * 104); c.set(i % 5 ? 0xfff2e0 : 0xaef0ea).multiplyScalar(b); sc.push(c.r, c.g, c.b); }
      const sg = keep(new THREE.BufferGeometry()); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3));
      const st = add(new THREE.Points(sg, keep(new THREE.PointsMaterial({ map: keep(tex(starCanvas())), size: 2.1, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))), cx, 0, cz); st.renderOrder = -9; st.visible = !day;
      const mo = add(new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: keep(tex(moonCanvas(), true)), transparent: true, depthWrite: false, fog: false })))); mo.position.copy(moonDir).multiplyScalar(96).add(new V3(cx, 0, cz)); mo.scale.setScalar(day ? 60 : M ? 36 : 52); mo.renderOrder = -8; if (day) { mo.material.map = glowT; mo.material.color = C('#fff3c8'); mo.material.blending = THREE.AdditiveBlending; }
      if (M) town();
      const disc = new THREE.Shape(); disc.absarc(0, 0, 108, 0, PI * 2); for (const [x0, z0, x1, z1, n] of M && M.lvl || []) if (n < 0) disc.holes.push(new THREE.Path([[x0 - 2, z0 - 2], [x0 - 2, z1 + 1], [x1 + 1, z1 + 1], [x1 + 1, z0 - 2]].map(([x, z]) => new THREE.Vector2(x - cx, cz - z))));
      const gr = add(new THREE.Mesh(keep(new THREE.ShapeGeometry(disc, 20)), keep(new THREE.MeshBasicMaterial({ color: C(day ? '#9fb08a' : M ? '#101a34' : '#3a1230') }))), cx, -.6, cz); gr.rotation.x = -PI / 2;
    }
    const hemi = add(M ? day ? new THREE.HemisphereLight(C('#ffffff'), C('#e6cfb4'), .78) : new THREE.HemisphereLight(C('#b9c6ff'), C('#8a7396'), .74) : new THREE.HemisphereLight(C('#f4ecff'), C('#d29a90'), .66)); hemi.full = hemi.intensity; hemi.warm = hemi.color.clone(); hemi.cold = C(day ? '#dfe8ff' : '#8fa6ff');
    const sun = add(new THREE.DirectionalLight(C(day ? '#fff0d2' : M ? '#b4c6ff' : '#fff2ea'), day ? .72 : M ? .5 : .5)), dir = SUN; // steeper than the moon looks, so rooms stay open and lit
    sun.position.copy(dir).multiplyScalar(40).add(new V3(cx, 0, cz)); sun.target.position.set(cx, 0, cz); group.add(sun.target);
    sun.castShadow = true; sun.shadow.mapSize.setScalar(M ? 1024 : 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; sun.shadow.radius = 3;
    if (M) { const f = sun.shadow.camera; f.left = f.bottom = -13; f.right = f.top = 13; f.near = 1; f.far = 60; f.updateProjectionMatrix(); sun.shadow.bias = -.002; } // follows the player, see sync
    else { // fit the shadow camera to the building
      const f = sun.shadow.camera, view = new THREE.Matrix4().lookAt(sun.position, sun.target.position, new V3(0, 1, 0)); view.setPosition(sun.position); view.invert(); const b = new THREE.Box3();
      for (const x of [0, W.w]) for (const y of [0, H]) for (const z of [0, W.h]) b.expandByPoint(new V3(x, y, z).applyMatrix4(view));
      f.left = b.min.x - .3; f.right = b.max.x + .3; f.bottom = b.min.y - .3; f.top = b.max.y + .3; f.near = Math.max(.1, -b.max.z - 1); f.far = -b.min.z + 1; f.updateProjectionMatrix();
    }
    const prize = W.loot.find(l => l.prize), prizeV = prize && views[prize.id], prizeL = new THREE.PointLight(C('#2fd0c4'), .7, 4.5, 2); if (!M) add(prizeL); if (prizeV) prizeL.position.set(prizeV.x + (prizeV.nx || 0) * .4, prizeV.y + .2, prizeV.z + (prizeV.nz || 0) * .4);

    // ---------- exit ----------
    const NR = !!M && !!M.van, exY = floorOf(Math.floor(W.ex.x), Math.floor(W.ex.z)), topY = arcY(W.ex.x), exit = {};
    {
      const g = add(new THREE.Group(), W.ex.x, topY, W.ex.z), len = topY - exY - .35, ropeM = std('#f0cf98'); exit.rope = g;
      const pts = []; for (let i = 0; i <= 60; i++) { const a = i * .9; pts.push(new V3(Math.cos(a) * .012, -len * i / 60, Math.sin(a) * .012)); }
      mesh(keep(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, .036, 7)), ropeM, 0, 0, 0, g);
      for (let i = 0; i < 4; i++) { const k = mesh(ball(), ropeM, 0, -len + .02 + i * .62, 0, g); k.scale.set(.07, .06, .07); }
      const tas = mesh(G3('tassel', () => new THREE.ConeGeometry(.07, .2, 10)), std('#2fa7a0'), 0, -len - .08, 0, g);
      const fr = add(new THREE.Group(), W.ex.x, topY + .02, W.ex.z); for (const [dx, dz] of DIRS) { const b = mesh(b1(), brassM, dx * .7, 0, dz * .7, fr, false); b.scale.set(dx ? .09 : 1.49, .12, dx ? 1.49 : .09); }
      const ringM = exit.ringM = keep(new THREE.MeshBasicMaterial({ color: C('#2fd0c4'), transparent: true, opacity: .25, depthWrite: false, side: THREE.DoubleSide })), rg = G3('exRing', () => new THREE.RingGeometry(.9, 1, 40));
      exit.rings = [0, 1].map(i => { const m = mesh(rg, ringM, W.ex.x, exY + .03 + i * .004, W.ex.z, group, false); m.rotation.x = -PI / 2; m.scale.setScalar(.55); return m; });
      const shaft = canvas(8, 128, c => { const q = c.createLinearGradient(0, 0, 0, 128); q.addColorStop(0, 'rgba(255,255,255,.1)'); q.addColorStop(.75, 'rgba(255,255,255,.5)'); q.addColorStop(1, 'rgba(255,255,255,.0)'); c.fillStyle = q; c.fillRect(0, 0, 8, 128); });
      const sm = exit.shaftM = keep(new THREE.MeshBasicMaterial({ map: keep(tex(shaft)), color: C('#2fd0c4'), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })), sh = topY - exY;
      exit.shaft = [1, .62].map(k => { const m = mesh(G3('cone' + k, () => new THREE.CylinderGeometry(.62 * k, 1.05 * k, sh, 28, 1, true)), sm, W.ex.x, exY + sh / 2, W.ex.z, group, false); m.renderOrder = 6; m.visible = false; return m; });
      exit.pool = mesh(G3('pool', () => new THREE.PlaneGeometry(3.6, 3.6)), keep(new THREE.MeshBasicMaterial({ map: glowT, color: C('#2fd0c4'), transparent: true, opacity: .15, depthWrite: false, blending: THREE.AdditiveBlending })), W.ex.x, exY + .024, W.ex.z, group, false); exit.pool.rotation.x = -PI / 2;
      exit.light = new THREE.PointLight(C('#8ff5e6'), 0, 6, 2); if (!M) add(exit.light, W.ex.x, exY + 1.8, W.ex.z); exit.k = 0;
      if (NR) g.visible = fr.visible = false;
    }

    // ---------- smoke, noise rings, thrown trinkets, sparkles ----------
    const PUFF = 26, puffC = [];
    for (let j = 0; j < PUFF; j++) { const c = C('#c99fb4').clone().lerp(C('#fff6f2'), Math.min(1, j / PUFF * .9 + hash(j, 6) * .3)); puffC.push(c.r, c.g, c.b); }
    const puffT = keep(tex(canvas(128, 128, g => radial(g, 64, 64, 64, [[0, 'rgba(255,255,255,1)'], [.45, 'rgba(255,255,255,.85)'], [.75, 'rgba(255,255,255,.3)'], [1, 'rgba(255,255,255,0)']])))), born = new WeakMap();
    const smokes = [0, 1, 2].map(() => {
      const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(PUFF * 3), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(puffC, 3));
      const o = add(new THREE.Points(g, keep(new THREE.PointsMaterial({ map: puffT, size: 1.3, vertexColors: true, transparent: true, depthWrite: false })))); o.frustumCulled = false; o.visible = false; o.renderOrder = 8; return o;
    });
    const ringG = G3('noise', () => new THREE.RingGeometry(.93, 1, 56)), rings = Array.from({ length: 10 }, () => { const m = mesh(ringG, keep(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide })), 0, 0, 0, group, false); m.rotation.x = -PI / 2; m.visible = false; m.renderOrder = 5; return m; });
    const quiet = C('#fff3dc'), loud = C('#ff9a5c');
    const coins = Array.from({ length: 6 }, () => { const g = add(new THREE.Group()); g.visible = false; const a = mesh(cyl(16), brassM, 0, 0, 0, g); a.scale.set(.09, .035, .09); const b = mesh(ball(), std('#2fd0c4', { emissive: C('#2fd0c4'), emissiveIntensity: .4 }), 0, .02, 0, g, false); b.scale.set(.045, .025, .045); const s = glowSprite('#ffc861', .55, .5); g.add(s); return g; });
    const spots = []; for (const id in views) { const v = views[id], n = v.l.prize ? 9 : 3; for (let i = 0; i < n; i++) spots.push({ v, i, n, o: hash(i, v.l.id | 0, 3) * 7 }); }
    let kick = () => { }; const extra = M ? dressing() : null; // kick(id): the flap of a garbage hatch swings
    const spG = keep(new THREE.BufferGeometry()), spP = new Float32Array(spots.length * 3), spC = new Float32Array(spots.length * 3); spG.setAttribute('position', new THREE.BufferAttribute(spP, 3)); spG.setAttribute('color', new THREE.BufferAttribute(spC, 3));
    const starT = keep(tex(starCanvas())), spark = add(new THREE.Points(spG, keep(new THREE.PointsMaterial({ map: starT, size: .26, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })))); spark.frustumCulled = false; spark.renderOrder = 6;
    const cGold = C('#ffe2a0'), cTeal = C('#5ff0e2');
    const halo = prizeV && !prizeV.nx && !prizeV.nz ? add(glowSprite('#2fd0c4', 1.7, .3), prizeV.x, prizeV.y, prizeV.z) : null;
    // slow dust in the moonlight
    const dG = keep(new THREE.BufferGeometry()), dP = []; for (let i = 0; i < 90; i++) dP.push(hash(i, 11) * W.w, .4 + hash(i, 12) * 3.4, hash(i, 13) * W.h); dG.setAttribute('position', new THREE.Float32BufferAttribute(dP, 3));
    const dust = add(new THREE.Points(dG, keep(new THREE.PointsMaterial({ map: glowT, size: .05, color: C('#ffe9d0'), transparent: true, opacity: .4, depthWrite: false }))));

    const ease = t => t * t * (3 - 2 * t);
    // what the thief leaves behind: a hand-painted copy in the frame, or a daft stand-in on the pedestal
    const NOTE = { left: true };
    function hang(v, note) {
      const f = note || v.l.fake; v.fake = f; v.pop = 0; v.draw = f.draw;
      if (v.pic) {
        paintFake(v); v.o.rotation.z = -(f.tilt || 0) * .55; v.copy = v.o;
      } else { const cl = MH.art.clone, V = v.l.k === 'v'; v.copy = f.left ? carrotNote() : f.clay && cl ? fit(cl(v.l.k, v.l.seed, f.score, v.l.prize && LV), v.crown ? .8 : V ? .74 : .66, .62) : fit(MH.art.dummy(v.l.k, f.score, v.l.seed), V ? .7 : .6, .6); put(v.copy, v.o.position.x, v.top, v.o.position.z); v.copy.rotation.y = v.o.rotation.y; }
    }
    // f.draw is the player's own drawing, stroke for stroke; without it (bots) the art file makes up a copy
    function paintFake(v) {
      const f = v.l.fake, { iw, ih } = v.pic, w = f.draw ? 640 : 384, t = tex(MH.art.fake(v.l.seed, f.score, f.picks && f.picks.length ? f.picks : undefined, w, Math.round(w * ih / iw), f.draw || undefined), true); t.anisotropy = 4;
      if (v.sheet) { v.sheet.dispose(); trash.splice(trash.indexOf(v.sheet), 1); } v.sheet = keep(t); v.draw = f.draw; const m = v.o.material; if (v.real === undefined) v.real = m.map; m.map = m.emissiveMap = t; m.needsUpdate = true;
    }
    function unhang(v) { // team mode: a stolen piece went back on show
      if (v.copy === v.o) { const m = v.o.material; m.map = m.emissiveMap = v.real; m.needsUpdate = true; v.o.rotation.z = 0; } else if (v.copy) v.copy.parent.remove(v.copy);
      v.o.scale.setScalar(1); if (!v.pic) v.o.position.y = v.top;
      v.fake = v.copy = null; v.gone = 0; v.o.visible = true;
    }
    // eye {x,z,a}: where the picture is taken from if that is not beside W.p, for museum cameras and the replay
    function sync(W, dt, time, eye) {
      if (M) electricity(W, dt, time); tapes(dt);
      for (const id in views) {
        const v = views[id]; if (!v.o) continue;
        if (!v.pic && v.l.left && !v.l.fake) { if (v.fake !== NOTE) { if (v.fake) unhang(v); hang(v, NOTE); } } else if (v.fake === NOTE) unhang(v);
        if (v.fake && v.l.fake && v.l.state === 'fake' && v.copy === v.o && (v.l.fake !== v.fake || v.l.fake.draw !== v.draw)) { // online the drawing can come a moment after the swap: repaint it where it hangs
          const a = v.fake, b = v.l.fake, same = a === b || a.score === b.score && (a.tilt || 0) === (b.tilt || 0) && String(a.picks || '') === String(b.picks || ''); if (same) { v.fake = b; if (b.draw !== v.draw) paintFake(v); }
        }
        if (v.fake && v.fake !== NOTE && v.l.fake !== v.fake) unhang(v);
        if (W._open && v.pic && v.l.state === 'real' && v.l.tilt !== undefined) v.o.rotation.z = -v.l.tilt * .55;
        if (v.l.state === 'fake' && v.l.fake && v.fake !== v.l.fake) hang(v);
        if (v.fake && v.copy) {
          v.pop = Math.min(1, v.pop + dt * 3.2); const p = v.pop, s = p < 1 ? Math.max(.001, 1 - Math.pow(1 - p, 3) * Math.cos(p * 9)) : 1; // plonks into place
          if (v.copy !== v.o) v.o.visible = false; v.copy.visible = true; v.copy.scale.setScalar(s);
        } else if (v.l.got || v.l.state === 'empty') { // lifted off its stand first, then tucked away
          v.gone = Math.min(1, (v.gone || 0) + dt * 2.6); const t = v.gone, up = Math.min(1, t * 2), k = Math.max(0, t * 2 - 1); if (!v.pic) v.o.position.y = v.top + (1 - (1 - up) * (1 - up)) * .28; v.o.scale.setScalar(Math.max(.001, 1 - k * k)); v.o.visible = t < 1; }
        else { if (v.gone) { v.o.scale.setScalar(1); if (!v.pic) v.o.position.y = v.top; } v.gone = 0; v.o.visible = true; if (v.spin) v.o.rotation.y += dt * .25; }
      }
      if (extra) extra(W, dt, time, eye);
      if (safe) {
        const want = safe.l.got ? 1 : 0; safe.open += (want - safe.open) * Math.min(1, dt * 5); safe.door.rotation.y = safe.open * 1.95; safe.gem.visible = safe.open > .02 && safe.open < .8; safe.gem.rotation.y = time;
        const c = W.crack && W.crack.id === safe.l.id ? W.crack : null; if (c) safe.dial.rotation.x = -c.a;
        const lit = safe.l.got ? 3 : c ? c.i : safe.l.dial || 0; safe.bulbs.forEach((m, i) => { m.emissive.copy(i < lit ? cTeal : C('#5a1c2a')); });
      }
      if (lever) { const on = W.power !== false; lever.k += ((on ? 0 : 1) - lever.k) * Math.min(1, dt * 9); lever.arm.rotation.z = .75 - lever.k * 1.5; lever.bm.emissive.copy(on ? C('#ff7a3c') : C('#174f4d')); lever.bm.emissiveIntensity = on ? .7 + .3 * Math.sin(time * 5) : 1; }
      if (key) { key.g.visible = !W.key; key.g.rotation.y = time * 1.6; key.g.position.y = key.y + Math.sin(time * 2.4) * .025; }
      for (const d of doors) { d.k = Math.max(0, Math.min(1, d.k + (d.d.open ? 1 : -1) * dt * 1.8)); d.g.rotation.y = d.base + ease(d.k) * d.turn; }
      for (const b of beams) {
        b.k += ((b.l.on ? 1 : 0) - b.k) * Math.min(1, dt * 16); const f = b.k * (.86 + .14 * Math.sin(time * 23));
        b.core.opacity = .09 + .91 * f; b.halo.opacity = .7 * f; b.lens.emissiveIntensity = .12 + .88 * b.k;
      }
      const ready = (W._open ? W.rope : NR ? prize && prize.van || (W.p && W.p.bag || []).length : prize && prize.got) ? 1 : 0; exit.k += (ready - exit.k) * Math.min(1, dt * 2.5); const ek = exit.k;
      exit.rope.rotation.x = Math.sin(time * .9) * .012; exit.rope.rotation.z = Math.cos(time * .7) * .014;
      exit.shaftM.opacity = ek * (NR ? .2 : 1) * (.4 + .07 * Math.sin(time * 2)); exit.shaft[0].visible = exit.shaft[1].visible = ek > .01; exit.pool.material.opacity = .12 + ek * .4; exit.light.intensity = ek * .8;
      exit.ringM.opacity = .28 + ek * .5; exit.rings[1].scale.setScalar(ek > .05 ? .55 + (time * .5 % 1) * .7 : .4);
      prizeL.intensity = prize && !prize.got ? (prizeV.nx || prizeV.nz ? .3 : .75) + .2 * Math.sin(time * 2.2) : 0;
      if (halo) { halo.visible = !prize.got; halo.material.opacity = .24 + .08 * Math.sin(time * 2.2); }

      for (let i = 0; i < smokes.length; i++) {
        const o = smokes[i], c = W.clouds[i]; o.visible = !!c; if (!c) continue;
        let a = born.get(c); if (a === undefined) born.set(c, a = time);
        const age = time - a, grow = 1 - Math.pow(1 - Math.min(1, age * 1.8), 3), p = o.geometry.attributes.position, fade = Math.max(0, Math.min(1, c.t / 1.2));
        o.position.set(c.x, c.y, c.z); o.material.opacity = .55 * fade; o.material.size = .5 + grow * 1 + (1 - fade) * .5;
        for (let j = 0; j < PUFF; j++) { const q = j * 2.4 + age * .14, r = Math.sqrt(hash(j, 8)) * 1.7 * grow; p.setXYZ(j, Math.cos(q) * r, .25 + j / PUFF * 1.25 * grow + Math.sin(age * 1.2 + j) * .07, Math.sin(q) * r); }
        p.needsUpdate = true;
      }
      for (let i = 0; i < rings.length; i++) {
        const m = rings[i], r = W.rings[W.rings.length - 1 - i]; m.visible = !!r; if (!r) continue;
        const t = Math.max(0, Math.min(1, r.t)); m.position.set(r.x, (r.y || 0) + .05 + i * .002, r.z); m.scale.setScalar(Math.max(.01, r.r * (1 - (1 - t) * (1 - t)))); m.material.color.copy(r.loud ? loud : quiet); m.material.opacity = (r.loud ? .85 : .35) * (1 - t);
      }
      for (let i = 0; i < coins.length; i++) { const m = coins[i], c = W.thrown[i]; m.visible = !!c; if (!c) continue; m.position.set(c.x, c.y + .06, c.z); m.rotation.set(time * 9, time * 5, 0); }

      for (let i = 0; i < spots.length; i++) {
        const s = spots[i], v = s.v, j = i * 3; let k = 0;
        if (!v.l.got && v.l.state !== 'empty' && !v.l.tape) {
          const T = time * (v.l.prize ? .75 : .42) + s.o + s.i / s.n, cyc = Math.floor(T), f = T - cyc, u = hash(cyc, i, 1) * 2 - 1, w = hash(cyc, i, 2) * 2 - 1; k = Math.pow(Math.sin(f * PI), 3) * (v.l.prize ? 1 : .6);
          if (v.tx !== undefined) { spP[j] = v.x + v.tx * u * v.w * 1.1; spP[j + 2] = v.z + v.tz * u * v.w * 1.1; } else { const a = u * PI; spP[j] = v.x + Math.cos(a) * v.w; spP[j + 2] = v.z + Math.sin(a) * v.w; }
          spP[j + 1] = v.y + w * v.h * 1.1 + f * .12;
        }
        const c = v.l.prize ? cTeal : cGold; spC[j] = c.r * k; spC[j + 1] = c.g * k; spC[j + 2] = c.b * k;
      }
      spG.attributes.position.needsUpdate = spG.attributes.color.needsUpdate = true;
      dust.position.set(Math.sin(time * .11) * .5, Math.sin(time * .17) * .2, Math.cos(time * .09) * .5);
    }
    // the lamps go out with a flicker and come back with one. Only a few numbers change, nothing is built again
    let forced = null; const lampC = M ? [['lamp', .13], ['glow', .1], ['sign', .3], ['glassEdge', .4]].map(([k, d]) => [mats[k], mats[k].color.clone(), d]) : [];
    function electricity(W, dt, time) {
      const on = forced !== null ? forced : !(W.elec && W.elec.on === false), e = EL.k = Math.max(0, Math.min(1, (EL.k === undefined ? 1 : EL.k) + (on ? 1 : -1) * dt * 1.7)); if (e === EL.was) return; EL.was = e;
      const v = EL.value = e === 0 || e === 1 ? e : e * (Math.sin(time * 47) + Math.sin(time * 31) > -.4 ? 1 : .25); for (const [m, c, d] of lampC) m.color.copy(c).multiplyScalar(d + (1 - d) * v);
      hemi.intensity = hemi.full * (.62 + .38 * v); hemi.color.copy(hemi.warm).lerp(hemi.cold, 1 - v); mats.brass.emissiveIntensity = (day ? .6 : .32) * (.2 + .8 * v);
    }

    // ---------- caution tape: posts and a striped band round a piece that a guard found stolen. Only to look at, nobody bumps into it ----------
    const taped = new Map(), wantTape = new Map();
    function tapeKit() {
      const bk = std('#2b2530'), T = keep(tex(canvas(512, 64, g => { g.fillStyle = '#ffd23f'; g.fillRect(0, 0, 512, 64); g.fillStyle = '#2b2530'; for (let i = -1; i < 9; i++) { if (i % 4 === 1 || i % 4 === 2) continue; g.beginPath(); g.moveTo(i * 64, 64); g.lineTo(i * 64 + 32, 64); g.lineTo(i * 64 + 64, 0); g.lineTo(i * 64 + 32, 0); g.fill(); } g.font = '900 30px Verdana, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (const x of [128, 384]) g.fillText('HOP BACK', x, 34, 118); }), true)); T.wrapS = THREE.RepeatWrapping;
      const band = keep(new THREE.MeshLambertMaterial({ map: T, side: THREE.DoubleSide, emissive: C('#ffffff'), emissiveMap: T, emissiveIntensity: .22 })); return tapeKit.k = { bk, band, tip: std('#ffd23f') };
    }
    const strip = (a, b, sag, h) => { const g = keep(new THREE.BufferGeometry()), p = [], u = [], ix = [], n = 8, L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); for (let i = 0; i <= n; i++) { const t = i / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), z = a[2] + (b[2] - a[2]) * t; p.push(x, y, z, x, y + h, z); u.push(-t * L / 1.1, 0, -t * L / 1.1, 1); // written to be read from outside
       if (i) { const k = i * 2; ix.push(k - 2, k, k - 1, k, k + 1, k - 1); } } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals(); return g; };
    function putTape(id, on) {
      const v = views[id]; if (!v) return; let g = taped.get(id); if (!on) { if (g) g.visible = false; return; } if (g) { g.visible = true; g.userData.t = 0; return; }
      const k = tapeKit.k || tapeKit(), l = v.l, wallPiece = !!v.pic, tx = Math.floor(l.x + (l.nx || 0) * .5), tz = Math.floor(l.z + (l.nz || 0) * .5), y = floorOf(tx, tz); g = add(new THREE.Group(), 0, y, 0); g.userData.t = 0; taped.set(id, g);
      const post = (x, z) => { const b = mesh(cyl(14), k.bk, x, .03, z, g); b.scale.set(.13, .06, .13); const q = mesh(cyl(10), k.tip, x, .45, z, g); q.scale.set(.028, .84, .028); const t = mesh(ball(), k.bk, x, .9, z, g); t.scale.setScalar(.05); }, tape = (a, b, s, h = .11) => { const m = mesh(strip(a, b, s, h), k.band, 0, 0, 0, g, false); m.receiveShadow = false; };
      if (wallPiece) { // two posts before the wall, a band between them and back to the wall, and a cross over the picture itself
        const nx = l.nx, nz = l.nz, w = Math.max(.62, (v.w || .5) + .12), P = (u, d) => [l.x + nx * d - nz * u, l.z + nz * d + nx * u], A = P(-w, .62), B = P(w, .62), A0 = P(-w - .1, .05), B0 = P(w + .1, .05); post(...A); post(...B); for (const h of [.42, .76]) { tape([A[0], h, A[1]], [B[0], h, B[1]], .05); tape([A0[0], h + .04, A0[1]], [A[0], h, A[1]], .02); tape([B[0], h, B[1]], [B0[0], h + .04, B0[1]], .02); }
        const c = v.y - y, H2 = v.h || .4, off = Math.abs((v.x - l.x) * nx + (v.z - l.z) * nz) - .1, C1 = P(-(v.w || .5) - .05, off), C2 = P((v.w || .5) + .05, off); tape([C1[0], c - H2 * .8, C1[1]], [C2[0], c + H2 * .7, C2[1]], .02, .13); tape([C1[0], c + H2 * .7, C1[1]], [C2[0], c - H2 * .8, C2[1]], .02, .13);
      } else { const R = l.k === 'S' ? .74 : .62, q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [l.x + a * R, l.z + b * R]).filter(([x, z]) => !isWall(at(W, Math.floor(x), Math.floor(z)))); q.forEach(p => post(...p)); for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; if (q.length < 3 && i) break; if (a[0] !== b[0] && a[1] !== b[1]) continue; const out = (b[0] - a[0]) * ((a[1] + b[1]) / 2 - l.z) - (b[1] - a[1]) * ((a[0] + b[0]) / 2 - l.x) < 0, [f, t] = out ? [a, b] : [b, a]; for (const h of [.42, .76]) tape([f[0], h, f[1]], [t[0], h, t[1]], .05); } }
    }
    function tapes(dt) {
      for (const id in views) { const l = views[id].l, on = !!(l.tape || l.shut > 0 || wantTape.get(+id)), g = taped.get(id); if (on !== !!(g && g.visible)) putTape(id, on); }
      for (const g of taped.values()) if (g.visible && g.userData.t < 1) { const t = g.userData.t = Math.min(1, g.userData.t + dt * 3); g.scale.y = Math.max(.01, 1 - Math.pow(1 - t, 3) * Math.cos(t * 9)); }
    }

    // a carrot on a note, for a thief in a hurry
    function carrotNote() {
      const g = new THREE.Group(), n = mesh(G3('note', () => new THREE.BoxGeometry(.3, .006, .22)), std('#fff8e2'), .03, .004, 0, g); n.rotation.y = .22; const ink = keep(new THREE.MeshBasicMaterial({ map: keep(tex(canvas(256, 188, c => { c.fillStyle = '#fff8e2'; c.fillRect(0, 0, 256, 188); c.fillStyle = '#3a2a4a'; c.textAlign = 'center'; c.font = '700 46px "Comic Sans MS", cursive'; c.save(); c.translate(128, 70); c.rotate(-.05); c.fillText('I O U', 0, 0); c.restore(); c.font = '700 26px "Comic Sans MS", cursive'; c.fillText('one relic', 128, 122); c.strokeStyle = '#e2705c'; c.lineWidth = 4; c.beginPath(); c.moveTo(70, 146); c.quadraticCurveTo(128, 160, 186, 142); c.stroke(); }), true)) })), top = mesh(G3('noteTop', () => { const q = new THREE.PlaneGeometry(.29, .21); q.rotateX(-PI / 2); q.rotateY(PI / 2); return q; }), ink, .03, .009, 0, g, false); top.rotation.y = .22;
      const c = new THREE.Group(); c.position.set(-.05, .06, .03); c.rotation.set(0, -.7, .08); g.add(c); const body = mesh(G3('carrot', () => { const q = new THREE.ConeGeometry(.055, .34, 9); q.rotateZ(-PI / 2); return q; }), std('#ff8a2b'), .02, 0, 0, c); body.scale.set(1, 1, 1); const lf = std('#5cb85a'); for (const a of [-.45, 0, .45]) { const f = mesh(ball(), lf, -.2, Math.abs(a) < .1 ? .03 : .01, a * .1, c, false); f.scale.set(.085, .018, .025); f.rotation.y = a; } return g;
    }
    let gone = false;
    function dispose() {
      if (gone) return; gone = true;
      if (sun.shadow.map) sun.shadow.map.dispose(); if (sun.shadow.mapPass) sun.shadow.mapPass.dispose();
      for (const o of new Set(trash)) o.dispose && o.dispose();
      trash.length = 0; if (group.parent) group.parent.remove(group); group.clear();
    }
    return live = { group, sync, dispose, power(on) { forced = on === undefined ? null : !!on; }, tape(id, on) { wantTape.set(+id, on !== false); }, chute(id) { kick(id); } };
  }
  // power(on): true, false, or nothing to follow W.elec again. tape(id, on): both speak to the museum built last; l.tape and l.shut are read as well
  let live = null;
  MH.world = { build, blocks, power: on => live && live.power(on), tape: (id, on) => live && live.tape(id, on), chute: id => live && live.chute(id) };
}
