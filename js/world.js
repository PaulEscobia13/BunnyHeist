window.MH = window.MH || {};
{
  // The museum: static architecture is written into a handful of merged buffers (one per material),
  // so a whole level costs only a few draw calls. Moving parts are separate small objects.
  const V3 = THREE.Vector3, PI = Math.PI;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const isWall = c => c === '#' || c === 'f';
  const at = (W, x, z) => (W.R[z] && W.R[z][x]) || '#';
  const hash = (a, b, c) => { let h = (a * 374761393 + b * 668265263 + (c || 0) * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const DOOR_H = 2.35;

  // ---------- fast lookup used for camera collision ----------
  const grids = new WeakMap();
  function grid(W) {
    let g = grids.get(W); if (g) return g;
    g = { y: new Float32Array(W.w * W.h), kind: new Uint8Array(W.w * W.h), art: [] }; // kind 0 open, 1 wall, 2 column, 3 sculpture, 4 door
    let n = 0;
    for (let z = 0; z < W.h; z++) for (let x = 0; x < W.w; x++) {
      const c = at(W, x, z), i = z * W.w + x;
      if (isWall(c)) { g.kind[i] = 1; continue; }
      g.y[i] = MH.core.floorY(W, x + .5, z + .5);
      if (c === 'D') g.kind[i] = 4;
      if (c === 'C') {
        // open on every side: every other such tile carries a big sculpture in place of a column
        let open = true;
        for (const [dx, dz] of DIRS) if (isWall(at(W, x + dx, z + dz))) open = false;
        if (open && n++ % 2 === 0 && g.art.length < 3) { g.kind[i] = 3; g.art.push([x, z]); } else g.kind[i] = 2;
      }
    }
    grids.set(W, g); return g;
  }
  function blocks(W, x, y, z) {
    if (y > MH.WALL) return false;
    const tx = Math.floor(x), tz = Math.floor(z);
    if (tx < 0 || tz < 0 || tx >= W.w || tz >= W.h) return true;
    const g = grid(W), i = tz * W.w + tx, k = g.kind[i];
    if (k === 1) return true;
    const st = W.S[tz] && W.S[tz][tx];
    if (y < (st ? MH.core.floorY(W, x, z) : g.y[i]) + .02) return true;
    if (k === 0) return false;
    const dx = x - tx - .5, dz = z - tz - .5, r = dx * dx + dz * dz;
    if (k === 2) return r < .13;
    if (k === 3) return r < .3 && y < g.y[i] + 2.5;
    if (y > g.y[i] + DOOR_H) return true;
    const d = W.doors.find(d => Math.floor(d.x) === tx && Math.floor(d.z) === tz);
    return !!d && !d.open && Math.abs(d.axis === 'x' ? dz : dx) < .14;
  }

  // ---------- canvases ----------
  const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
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

  function build(W) {
    const H = MH.WALL, G = grid(W), group = new THREE.Group(), trash = [], keep = o => (trash.push(o), o);
    const lin = {}, C = hex => lin[hex] || (lin[hex] = MH.col(hex));
    const inkC = '#5b1a33', cream = '#fbeee3', teal = '#2fa7a0', wood = '#a9603c';
    const floorOf = (x, z) => G.y[z * W.w + x], stairOf = (x, z) => W.S[z] && W.S[z][x];
    const add = (o, x, y, z) => { if (x !== undefined) o.position.set(x, y, z); group.add(o); return o; };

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
      const e = ext || 0, L = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1, ux = (s.bx - s.ax) / L * e, uz = (s.bz - s.az) / L * e;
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
    const cyl = n => G3('cyl' + n, () => new THREE.CylinderGeometry(1, 1, 1, n));
    const ball = () => G3('ball', () => new THREE.SphereGeometry(1, 14, 10));
    const ring = () => G3('ring', () => new THREE.TorusGeometry(1, .16, 8, 24));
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
    const lookOf = (x, z) => LOOKS[zoneOf(x, z) % LOOKS.length];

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
        quad('floor', [x, y, z], [x + 1, y, z], [x + 1, y, z + 1], [x, y, z + 1], white, null, [0, 1, 0]);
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
          quad('paint', [ax, lo, az], [bx, lo, bz], [bx, y, bz], [ax, y, az], C(L[1]), null, [dx, 0, dz]);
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
        slab('paint', t0, t1, -.5, .5, 0, top - .045, C(cream)); slab('paint', t0 - .025, t1, -.5, .5, top - .045, top, C('#c98a55'));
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
        const shadeOf = (hex, k) => { const c = C(hex).clone(); return c.multiplyScalar(k); };
    for (let z = 0; z < W.h; z++) for (let x = 0; x < W.w; x++) if (isWall(at(W, x, z))) {
      quad('paint', [x, H + .004, z], [x + 1, H + .004, z], [x + 1, H + .004, z + 1], [x, H + .004, z + 1], C('#f0cdb4'), null, [0, 1, 0]);
      for (const [dx, dz] of DIRS) if (x + dx < 0 || z + dz < 0 || x + dx >= W.w || z + dz >= W.h) { // outside of the building
        const ex = x + .5 + dx * .5, ez = z + .5 + dz * .5;
        quad('paint', [ex - dz * .5, -.6, ez - dx * .5], [ex + dz * .5, -.6, ez + dx * .5], [ex + dz * .5, H, ez + dx * .5], [ex - dz * .5, H, ez - dx * .5], C('#8f4152'), null, [dx, 0, dz]);
      }
    }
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
          const st = stairOf(fx, fz), y = floorOf(fx, fz), look = lookOf(fx, fz);
          const ex = x + .5 + dx * .5, ez = z + .5 + dz * .5;
          const s = dx ? { ax: ex, az: z, bx: ex, bz: z + 1 } : { ax: x, az: ez, bx: x + 1, bz: ez };
          s.nx = dx; s.nz = dz;
          if (st) { end(); s.ya = yAt(fx, fz, s.ax, s.az); s.yb = yAt(fx, fz, s.bx, s.bz); wallFace(s, look, false); continue; }
          if (run && (run.ya !== y || run.look !== look)) end();
          if (!run) run = { ...s, ya: y, yb: y, look, tiles: [] };
          run.bx = s.bx; run.bz = s.bz; run.tiles.push([x, z, fx, fz]);
        }
      }
    }
    }
    function wallFace(s, L, flat) {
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
    function wallRun(r) {
      wallFace(r, r.look, true);
      const n = r.tiles.length, y = r.ya, ux = r.nz ? 1 : 0, uz = r.nx ? 1 : 0;
      const seg = (a, b) => ({ ax: r.ax + ux * a, az: r.az + uz * a, bx: r.ax + ux * b, bz: r.az + uz * b, nx: r.nx, nz: r.nz, ya: y, yb: y });
      const pt = (t, d) => [r.ax + ux * t + r.nx * d, r.az + uz * t + r.nz * d];
      // wainscot panels
      const m = Math.max(1, Math.round(n / 1.25)), pw = n / m;
      if (n > .9) for (let i = 0; i < m; i++) mould('paint', seg(i * pw + .13, (i + 1) * pw - .13), 0, .03, .32, .67, C(r.look[2]));
      // paintings take their share of the wall first
      const spans = []; let from = 0;
      r.tiles.forEach(([x, z, fx, fz], i) => {
        const l = lootAt[x + ',' + z];
        if (!l || Math.sign(l.nx) !== r.nx || Math.sign(l.nz) !== r.nz) return;
        const room = Math.min(i + .5, n - i - .5) * 2, w = Math.min(1.9, Math.max(.9, room - .16));
        painting(l, pt(i + .5, 0), y, w, r); spans.push([from, i + .5 - w / 2 - .2]); from = i + .5 + w / 2 + .2;
      });
      spans.push([from, n]);
      for (const [a, b] of spans) {
        const len = b - a; if (len < 1.3) continue;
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

    // ---------- wall decoration ----------
    const ry = r => Math.atan2(r.nx, r.nz); // turns something that faces +z to face the room
    function lamp(x, y, z, r) {
      const at2 = d => [x + r.nx * d, z + r.nz * d], h = y + Math.min(2.25, H - y - 1.25);
      let [px, pz] = at2(.03); geo('brass', cyl(16), white, px, h, pz, .12, .06, .17, PI / 2, 0, 0);
      cbox('brass', ...[px, h - .22, pz], r.nx ? .06 : .13, .44, r.nx ? .13 : .06, white);
      [px, pz] = at2(.15); cbox('brass', px, h - .14, pz, r.nx ? .26 : .05, .05, r.nx ? .05 : .26, white);
      [px, pz] = at2(.25); geo('brass', cyl(16), white, px, h - .06, pz, .1, .1, .1); geo('lamp', ball(), C('#ffe2ad'), px, h + .11, pz, .145, .17, .145);
      geo('brass', cyl(16), white, px, h + .285, pz, .055, .04, .055);
      [px, pz] = at2(.035); glowCard(px, h + .2, pz, r.nx, r.nz, 2.5, 2.9, shadeOf('#ffb066', .62));
      [px, pz] = at2(.75); floorCard('glow', px, y + .02, pz, r.nx ? 1.5 : 2.2, r.nx ? 2.2 : 1.5, shadeOf('#ffb066', .2));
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
      const h = Math.min(1.25, w * .72), cy = y + 1.68, a = ry(r), t = .13, edge = l.prize ? 'brass' : 'paint', col = l.prize ? white : C([inkC, '#175f5e', '#7a3b22'][Math.floor(hash(l.id || 0, 7, W.i) * 3)]);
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
      glowCard(x + r.nx * .034, cy + h * .25, z + r.nz * .034, r.nx, r.nz, w * 1.7, h * 2.3, shadeOf(l.prize ? '#2fd0c4' : '#ffb066', .55));
      const iw = w - t * 2 - .07, ih = h - t * 2 - .07, ct = tex(MH.art.paint(l.seed, 512, Math.round(512 * ih / iw)), true); ct.anisotropy = 4; keep(ct);
      const m = mesh(keep(new THREE.PlaneGeometry(iw, ih)), keep(new THREE.MeshLambertMaterial({ map: ct, emissive: 0xffffff, emissiveMap: ct, emissiveIntensity: .1 })), x + r.nx * .05, cy, z + r.nz * .05, group, false);
      m.rotation.y = a; views[l.id] = { l, o: m, pic: { ct, iw, ih }, x: x + r.nx * .3, y: cy, z: z + r.nz * .3, w: w * .5, h: h * .45, tx, tz, nx: r.nx, nz: r.nz };
    }
    // fit a group from art.js into a height and width, standing at y=0, with meshes sharing a material merged
    function fit(g, height, width) {
      const out = new THREE.Group(), by = new Map(); g.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(g), size = bb.getSize(new V3()), k = Math.min(height / (size.y || 1), width / (Math.max(size.x, size.z) || 1));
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
    allRuns();
    let safe = null;
    for (const l of W.loot) {
      const tx = Math.floor(l.x), tz = Math.floor(l.z), x = tx + .5, z = tz + .5;
      if (l.k === 'v' || l.k === 's') {
        const y = floorOf(tx, tz), ph = l.k === 'v' ? .72 : .8, trim = l.prize ? 'brass' : 'paint';
        blob(x, y, z, 1.25);
        if (l.k === 'v') { // round drum
          geo('paint', cyl(28), C('#8e3446'), x, y + .06, z, .39, .12, .39); geo('paint', cyl(28), C(cream), x, y + ph / 2, z, .31, ph, .31);
          geo('brass', cyl(28), white, x, y + .14, z, .335, .04, .335); geo('brass', cyl(28), white, x, y + ph - .07, z, .335, .035, .335); geo('paint', cyl(28), C('#fff8f0'), x, y + ph, z, .39, .09, .39);
        } else { // square block
          cbox('paint', x, y, z, .74, .12, .74, C('#8e3446')); cbox('paint', x, y + .12, z, .56, ph - .17, .56, C(cream)); cbox(trim, x, y + ph - .09, z, .64, .04, .64, trim === 'brass' ? white : C('#e2705c')); cbox('paint', x, y + ph - .05, z, .72, .095, .72, C('#fff8f0'));
          for (const [dx, dz] of DIRS) mould('paint', { ax: x + dx * .28 - dz * .19, az: z + dz * .28 - dx * .19, bx: x + dx * .28 + dz * .19, bz: z + dz * .28 + dx * .19, nx: dx, nz: dz, ya: y, yb: y }, 0, .02, .24, ph - .2, C('#f6cbb5'));
        }
        const o = fit(l.k === 'v' ? MH.art.vase(l.seed) : MH.art.trinket(l.seed), l.k === 'v' ? .74 : .66, .62); add(o, x, y + ph + .045, z);
        const f = facing(tx, tz, l); o.rotation.y = -Math.atan2(f[1], f[0]); views[l.id] = { l, o, x, y: y + ph + .4, z, w: .3, h: .32, spin: l.k === 's', gy: y + ph + .045, top: y + ph + .045 };
      } else if (l.k === 'S') {
        const y = floorOf(tx, tz), f = facing(tx, tz, l), a = -Math.atan2(f[1], f[0]), g = new THREE.Group(); add(g, x, y, z); g.rotation.y = a; blob(x, y, z, 1.6);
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
    const lathe = pts => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 28);
    const lowG = () => G3('colLow', () => lathe([[.4, 0], [.42, .03], [.42, .08], [.37, .12], [.36, .16], [.385, .19], [.385, .23], [.33, .27], [.3, .3]]));
    const capG = () => G3('colCap', () => lathe([[.27, 0], [.31, .02], [.31, .06], [.275, .08], [.285, .14], [.34, .26], [.42, .34], [.44, .4]]));
    const shaftG = () => G3('colShaft', () => { // shallow flutes
      const g = new THREE.CylinderGeometry(.27, .3, 1, 48, 1, true), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), k = 1 - .045 * (.5 + .5 * Math.cos(Math.atan2(z, x) * 12)); p.setX(i, x * k); p.setZ(i, z * k); } g.computeVertexNormals(); return g;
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

    // ---------- plinths, switch, key, doors ----------
    for (const p of W.plinths) { // empty stand with a brass rim, waiting for a statue; the thief can hop on
      const y = floorOf(Math.floor(p.x), Math.floor(p.z)), T = MH.PLINTH || .45; blob(p.x, y, p.z, 1.5);
      geo('paint', cyl(32), C('#175f5e'), p.x, y + .06, p.z, .47, .12, .47); geo('paint', cyl(32), C('#2f9d96'), p.x, y + T / 2, p.z, .4, T - .1, .4); geo('paint', cyl(32), C('#fff8f0'), p.x, y + T - .045, p.z, .46, .09, .46);
      geo('brass', ring(), white, p.x, y + T - .1, p.z, .425, .425, .2, PI / 2); geo('brass', ring(), white, p.x, y + .13, p.z, .42, .42, .2, PI / 2);
      for (const s of [-1, 1]) for (let i = -1; i < 2; i++) { const a = i * .55, L = .15, c = Math.cos(a), q = Math.sin(a), o = [p.x - .05, p.z + s * .13], n = .018, h = y + T + .004 + i * .0008; quad('paint', [o[0] + q * n, h, o[1] - c * n], [o[0] - q * n, h, o[1] + c * n], [o[0] + c * L - q * n, h, o[1] + q * L + c * n], [o[0] + c * L + q * n, h, o[1] + q * L - c * n], C('#e2705c'), null, [0, 1, 0]); } // bird prints
    }
    let lever = null;
    if (W.sw) {
      const tx = Math.floor(W.sw.x), tz = Math.floor(W.sw.z), y = floorOf(tx, tz), f = facing(tx, tz), g = new THREE.Group(), x = tx + .5, z = tz + .5; add(g, x, y, z); g.rotation.y = -Math.atan2(f[1], f[0]); blob(x, y, z, 1.2);
      const plum = std('#6d1f45'), crm = std(cream), B = (sx, sy, sz, m, px, py, pz) => mesh(G3(`b${sx},${sy},${sz}`, () => new THREE.BoxGeometry(sx, sy, sz)), m, px, py, pz, g);
      B(.62, .1, .8, plum, 0, .05, 0); B(.46, .95, .64, std(teal), 0, .55, 0); B(.54, .08, .72, brassM, 0, 1.05, 0); B(.03, .62, .46, crm, .24, .62, 0); B(.04, .4, .07, plum, .25, .66, 0);
      const arm = new THREE.Group(); arm.position.set(.25, .66, 0); g.add(arm); const rod = mesh(cyl(10), brassM, .13, 0, 0, arm); rod.scale.set(.025, .26, .025); rod.rotation.z = PI / 2; const kb = mesh(ball(), std('#ff7a3c', { emissive: C('#ff7a3c'), emissiveIntensity: .35 }), .28, 0, 0, arm); kb.scale.setScalar(.07);
      const bm = std('#ff7a3c', { emissive: C('#ff7a3c') }), bulb = mesh(ball(), bm, 0, 1.14, 0, g, false); bulb.scale.setScalar(.09);
      lever = { arm, bm, k: W.power === false ? 1 : 0 };
    }
    const glowT = keep(tex(glowCanvas())), glowSprite = (hex, s, o) => { const m = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glowT, color: C(hex), transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending }))); m.scale.setScalar(s); return m; };
    let key = null;
    if (W.keyAt) {
      const g = new THREE.Group(), y = floorOf(Math.floor(W.keyAt.x), Math.floor(W.keyAt.z)); key = { g, y: y + .62 }; add(g, W.keyAt.x, key.y, W.keyAt.z);
      const bow = mesh(ring(), brassM, 0, .2, 0, g); bow.scale.set(.13, .13, .22); const sh = mesh(cyl(12), brassM, 0, -.07, 0, g); sh.scale.set(.03, .32, .03);
      for (const [yy, w] of [[-.2, .13], [-.11, .09]]) { const t = mesh(G3('b1', () => new THREE.BoxGeometry(1, 1, 1)), brassM, w / 2, yy, 0, g); t.scale.set(w, .055, .045); }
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
      const g = new THREE.Group(); add(g, X ? tx + (far ? .98 : .02) : cx, y, X ? cz : tz + (far ? .98 : .02)); const base = (X ? 0 : -PI / 2) + (far ? PI : 0); g.rotation.y = base;
      const B = (sx, sy, sz, m, px, py, pz) => mesh(G3(`b${sx},${sy},${sz}`, () => new THREE.BoxGeometry(sx, sy, sz)), m, px, py, pz, g), slab = std('#8e3446'), pan = std('#b4505a');
      B(.96, DOOR_H - .02, .12, slab, .48, DOOR_H / 2, 0); for (const s of [-1, 1]) { B(.7, .8, .03, pan, .48, .58, s * .065); B(.7, .95, .03, pan, .48, 1.62, s * .065); B(.15, .26, .03, brassM, .82, 1.06, s * .085); const kn = mesh(ball(), brassM, .82, 1.12, s * .13, g); kn.scale.setScalar(.055); const kh = mesh(ball(), slab, .82, 1.01, s * .1, g, false); kh.scale.set(.022, .035, .012); }
      return { d, g, base, turn: far ? -1.72 : 1.72, k: d.open ? 1 : 0 };
    });

    // ---------- planters in quiet corners ----------
    const busy = (x, z) => { for (const o of [W.start, W.ex, W.sw, W.keyAt, ...W.loot, ...W.doors, ...W.plinths]) if (o && Math.hypot(o.x - x, o.z - z) < 1.6) return true; return false; };
    let plants = 0;
    for (let z = 1; z < W.h - 1; z++) for (let x = 1; x < W.w - 1; x++) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      if (!'.'.includes(at(W, x, z)) || stairOf(x, z) || !isWall(at(W, x + sx, z)) || !isWall(at(W, x, z + sz)) || isWall(at(W, x - sx, z)) || isWall(at(W, x, z - sz)) || plants > 9 || hash(x, z, 5) > .7) continue;
      const px = x + .5 + sx * .27, pz = z + .5 + sz * .27, y = floorOf(x, z); if (busy(px, pz)) continue; plants++;
      blob(px, y, pz, .8); geo('paint', G3('pot', () => lathe([[0, 0], [.13, 0], [.14, .03], [.19, .28], [.21, .29], [.21, .35], [.17, .35], [.16, .3], [0, .3]])), C(plants % 2 ? '#e2705c' : '#fff3dc'), px, y, pz, 1);
      const leaf = G3('leaf', () => { const g = new THREE.SphereGeometry(1, 8, 6); g.translate(0, 1, 0); return g; });
      for (let i = 0; i < 9; i++) { const a = i * 2.4, t = i < 3 ? .12 : .42 + (i % 3) * .1; geo('paint', leaf, C(i % 2 ? '#2f9d86' : '#1f7f74'), px, y + .28, pz, .055, .3 + (i % 4) * .05, .02, t * Math.cos(a), a, t * Math.sin(a)); }
    }

    // ---------- glass roof ----------
    const RISE = 2.6, arcY = x => H + Math.sin(Math.max(0, Math.min(1, x / W.w)) * PI) * RISE, SEG = 14, iron = C('#cfe6df');
    const beam = (a, b, w, h) => { // upright bar between two points
      const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz) || 1, ox = -dz / L * w / 2, oz = dx / L * w / 2, R = q => [[a[0] + ox, a[1] + q, a[2] + oz], [b[0] + ox, b[1] + q, b[2] + oz], [b[0] - ox, b[1] + q, b[2] - oz], [a[0] - ox, a[1] + q, a[2] - oz]]; solid('iron', R(0), R(h), iron);
    };
    const ribs = Math.max(3, Math.round(W.h / 2.4));
    for (let i = 0; i <= ribs; i++) { const z = i / ribs * W.h, big = i % 2 ? .1 : .17; for (let s = 0; s < SEG; s++) { const x0 = s / SEG * W.w, x1 = (s + 1) / SEG * W.w; beam([x0, arcY(x0), z], [x1, arcY(x1), z], big, big * 1.2); } }
    for (let s = 0; s <= SEG; s += 2) { const x = s / SEG * W.w; beam([x, arcY(x) + .02, 0], [x, arcY(x) + .02, W.h], .09, .09); }
    for (let s = 0; s < SEG; s++) { const x0 = s / SEG * W.w, x1 = (s + 1) / SEG * W.w; quad('roof', [x0, arcY(x0) + .1, 0], [x1, arcY(x1) + .1, 0], [x1, arcY(x1) + .1, W.h], [x0, arcY(x0) + .1, W.h], C('#7fd6d2')); for (const z of [0, W.h]) if (s && s % 2 === 0) box('iron', x0 - .04, H, z - .04, x0 + .04, arcY(x0), z + .04, iron); }

    // ---------- beams ----------
    const BH = [.28, .68, 1.08];
    const beams = W.las.map(l => {
      const dx = l.x2 - l.x1, dz = l.z2 - l.z1, len = Math.hypot(dx, dz) || .9, ux = dx / len, uz = dz / len, hex = l.steady ? '#ff7a3c' : '#ff4d5e', mx = (l.x1 + l.x2) / 2, mz = (l.z1 + l.z2) / 2;
      const y = Number.isFinite(l.y) ? l.y : MH.core.floorY(W, mx, mz), g = new THREE.Group(); add(g, mx, y, mz); g.rotation.y = -Math.atan2(dz, dx);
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
    const noCast = { floor: 1, rug: 1, lamp: 1, glass: 1, glassEdge: 1, roof: 1, shade: 1, glow: 1, iron: 1 }, noTake = { lamp: 1, glass: 1, glassEdge: 1, roof: 1, shade: 1, glow: 1, iron: 1 };
    for (const k in mats) {
      keep(mats[k]); if (!bufs[k]) continue;
      const m = new THREE.Mesh(keep(toGeo(bufs[k])), mats[k]); m.name = k; m.castShadow = !noCast[k]; m.receiveShadow = !noTake[k]; m.matrixAutoUpdate = false; m.renderOrder = { shade: 1, glow: 2, glass: 3, roof: 4 }[k] || 0; group.add(m); bufs[k] = null;
    }

    // ---------- sky, moon, light ----------
    const cx = W.w / 2, cz = W.h / 2, moonDir = new V3(-.52, .5, -.78).normalize();
    {
      const g = new THREE.SphereGeometry(110, 32, 20), p = g.attributes.position, col = [], hi = C('#2b0a26'), md = C('#5a1c4a'), lo = C('#b2506a'), c = new THREE.Color();
      for (let i = 0; i < p.count; i++) { const t = p.getY(i) / 110; if (t > .3) c.copy(md).lerp(hi, Math.min(1, (t - .3) / .45)); else c.copy(lo).lerp(md, Math.max(0, t + .05) / .35); col.push(c.r, c.g, c.b); }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); const m = add(new THREE.Mesh(keep(g), keep(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false, fog: false }))), cx, 0, cz); m.renderOrder = -10;
      const sp = [], sc = []; for (let i = 0; i < 420; i++) { const a = hash(i, 1) * PI * 2, y = .12 + hash(i, 2) * .88, r = Math.sqrt(1 - y * y), b = .35 + hash(i, 3) * .65; if (Math.cos(a) * r * moonDir.x + y * moonDir.y + Math.sin(a) * r * moonDir.z > .985) continue; sp.push(Math.cos(a) * r * 104, y * 104, Math.sin(a) * r * 104); c.set(i % 5 ? 0xfff2e0 : 0xaef0ea).multiplyScalar(b); sc.push(c.r, c.g, c.b); }
      const sg = keep(new THREE.BufferGeometry()); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3));
      const st = add(new THREE.Points(sg, keep(new THREE.PointsMaterial({ map: keep(tex(starCanvas())), size: 2.1, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))), cx, 0, cz); st.renderOrder = -9;
      const mo = add(new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: keep(tex(moonCanvas(), true)), transparent: true, depthWrite: false, fog: false })))); mo.position.copy(moonDir).multiplyScalar(96).add(new V3(cx, 0, cz)); mo.scale.setScalar(52); mo.renderOrder = -8;
      const gr = add(new THREE.Mesh(keep(new THREE.CircleGeometry(108, 40)), keep(new THREE.MeshBasicMaterial({ color: C('#3a1230') }))), cx, -.6, cz); gr.rotation.x = -PI / 2;
    }
    add(new THREE.HemisphereLight(C('#fff6f4'), C('#e0a898'), .8));
    const sun = add(new THREE.DirectionalLight(C('#fff2ea'), .58)), dir = new V3(-.42, 1, -.5).normalize(); // steeper than the moon looks, so rooms stay open and lit
    sun.position.copy(dir).multiplyScalar(40).add(new V3(cx, 0, cz)); sun.target.position.set(cx, 0, cz); group.add(sun.target);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; sun.shadow.radius = 3;
    { // fit the shadow camera to the building
      const f = sun.shadow.camera, view = new THREE.Matrix4().lookAt(sun.position, sun.target.position, new V3(0, 1, 0)); view.setPosition(sun.position); view.invert(); const b = new THREE.Box3();
      for (const x of [0, W.w]) for (const y of [0, H]) for (const z of [0, W.h]) b.expandByPoint(new V3(x, y, z).applyMatrix4(view));
      f.left = b.min.x - .3; f.right = b.max.x + .3; f.bottom = b.min.y - .3; f.top = b.max.y + .3; f.near = Math.max(.1, -b.max.z - 1); f.far = -b.min.z + 1; f.updateProjectionMatrix();
    }
    const prize = W.loot.find(l => l.prize), prizeV = prize && views[prize.id], prizeL = add(new THREE.PointLight(C('#2fd0c4'), .7, 4.5, 2)); if (prizeV) prizeL.position.set(prizeV.x + (prizeV.nx || 0) * .4, prizeV.y + .2, prizeV.z + (prizeV.nz || 0) * .4);

    // ---------- exit ----------
    const exY = floorOf(Math.floor(W.ex.x), Math.floor(W.ex.z)), topY = arcY(W.ex.x), exit = {};
    {
      const g = add(new THREE.Group(), W.ex.x, topY, W.ex.z), len = topY - exY - .35, ropeM = std('#f0cf98'); exit.rope = g;
      const pts = []; for (let i = 0; i <= 60; i++) { const a = i * .9; pts.push(new V3(Math.cos(a) * .012, -len * i / 60, Math.sin(a) * .012)); }
      mesh(keep(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, .036, 7)), ropeM, 0, 0, 0, g);
      for (let i = 0; i < 4; i++) { const k = mesh(ball(), ropeM, 0, -len + .02 + i * .62, 0, g); k.scale.set(.07, .06, .07); }
      const tas = mesh(G3('tassel', () => new THREE.ConeGeometry(.07, .2, 10)), std('#2fa7a0'), 0, -len - .08, 0, g);
      const fr = add(new THREE.Group(), W.ex.x, topY + .02, W.ex.z); for (const [dx, dz] of DIRS) { const b = mesh(G3('b1', () => new THREE.BoxGeometry(1, 1, 1)), brassM, dx * .7, 0, dz * .7, fr, false); b.scale.set(dx ? .09 : 1.49, .12, dx ? 1.49 : .09); }
      const ringM = exit.ringM = keep(new THREE.MeshBasicMaterial({ color: C('#2fd0c4'), transparent: true, opacity: .25, depthWrite: false, side: THREE.DoubleSide })), rg = G3('exRing', () => new THREE.RingGeometry(.9, 1, 40));
      exit.rings = [0, 1].map(i => { const m = mesh(rg, ringM, W.ex.x, exY + .03 + i * .004, W.ex.z, group, false); m.rotation.x = -PI / 2; m.scale.setScalar(.55); return m; });
      const shaft = canvas(8, 128, c => { const q = c.createLinearGradient(0, 0, 0, 128); q.addColorStop(0, 'rgba(255,255,255,.1)'); q.addColorStop(.75, 'rgba(255,255,255,.5)'); q.addColorStop(1, 'rgba(255,255,255,.0)'); c.fillStyle = q; c.fillRect(0, 0, 8, 128); });
      const sm = exit.shaftM = keep(new THREE.MeshBasicMaterial({ map: keep(tex(shaft)), color: C('#2fd0c4'), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })), sh = topY - exY;
      exit.shaft = [1, .62].map(k => { const m = mesh(G3('cone' + k, () => new THREE.CylinderGeometry(.62 * k, 1.05 * k, sh, 28, 1, true)), sm, W.ex.x, exY + sh / 2, W.ex.z, group, false); m.renderOrder = 6; m.visible = false; return m; });
      exit.pool = mesh(G3('pool', () => new THREE.PlaneGeometry(3.6, 3.6)), keep(new THREE.MeshBasicMaterial({ map: glowT, color: C('#2fd0c4'), transparent: true, opacity: .15, depthWrite: false, blending: THREE.AdditiveBlending })), W.ex.x, exY + .024, W.ex.z, group, false); exit.pool.rotation.x = -PI / 2;
      exit.light = add(new THREE.PointLight(C('#8ff5e6'), 0, 6, 2), W.ex.x, exY + 1.8, W.ex.z); exit.k = 0;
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
    const spG = keep(new THREE.BufferGeometry()), spP = new Float32Array(spots.length * 3), spC = new Float32Array(spots.length * 3); spG.setAttribute('position', new THREE.BufferAttribute(spP, 3)); spG.setAttribute('color', new THREE.BufferAttribute(spC, 3));
    const starT = keep(tex(starCanvas())), spark = add(new THREE.Points(spG, keep(new THREE.PointsMaterial({ map: starT, size: .26, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })))); spark.frustumCulled = false; spark.renderOrder = 6;
    const cGold = C('#ffe2a0'), cTeal = C('#5ff0e2');
    const halo = prizeV && !prizeV.nx && !prizeV.nz ? add(glowSprite('#2fd0c4', 1.7, .3), prizeV.x, prizeV.y, prizeV.z) : null;
    // slow dust in the moonlight
    const dG = keep(new THREE.BufferGeometry()), dP = []; for (let i = 0; i < 90; i++) dP.push(hash(i, 11) * W.w, .4 + hash(i, 12) * 3.4, hash(i, 13) * W.h); dG.setAttribute('position', new THREE.Float32BufferAttribute(dP, 3));
    const dust = add(new THREE.Points(dG, keep(new THREE.PointsMaterial({ map: glowT, size: .05, color: C('#ffe9d0'), transparent: true, opacity: .4, depthWrite: false }))));

    const ease = t => t * t * (3 - 2 * t);
    // what the thief leaves behind: a hand-painted copy in the frame, or a daft stand-in on the pedestal
    function hang(v) {
      const f = v.l.fake; v.fake = f; v.pop = 0;
      if (v.pic) {
        const { iw, ih } = v.pic, t = tex(MH.art.fake(v.l.seed, f.score, f.picks && f.picks.length ? f.picks : undefined, 384, Math.round(384 * ih / iw)), true); t.anisotropy = 4; keep(t);
        const m = v.o.material; if (v.real === undefined) v.real = m.map; m.map = m.emissiveMap = t; m.needsUpdate = true; v.o.rotation.z = -(f.tilt || 0) * .55; v.copy = v.o;
      } else if (MH.art.dummy) { v.copy = fit(MH.art.dummy(v.l.k, f.score, v.l.seed), v.l.k === 'v' ? .7 : .6, .6); add(v.copy, v.o.position.x, v.top, v.o.position.z); v.copy.rotation.y = v.o.rotation.y; }
    }
    function unhang(v) { // team mode: a stolen piece went back on show
      if (v.copy === v.o) { const m = v.o.material; m.map = m.emissiveMap = v.real; m.needsUpdate = true; v.o.scale.setScalar(1); } else if (v.copy) group.remove(v.copy);
      v.fake = v.copy = null; v.gone = 0; v.o.visible = true;
    }
    function sync(W, dt, time) {
      for (const id in views) {
        const v = views[id]; if (!v.o) continue;
        if (v.fake && v.l.fake !== v.fake) unhang(v);
        if (W._open && v.pic && v.l.state === 'real' && v.l.tilt !== undefined) v.o.rotation.z = -v.l.tilt * .55;
        if (v.l.state === 'fake' && v.l.fake && v.fake !== v.l.fake) hang(v);
        if (v.fake && v.copy) {
          v.pop = Math.min(1, v.pop + dt * 3.2); const p = v.pop, s = p < 1 ? Math.max(.001, 1 - Math.pow(1 - p, 3) * Math.cos(p * 9)) : 1; // plonks into place
          if (v.copy !== v.o) v.o.visible = false; v.copy.visible = true; v.copy.scale.setScalar(s);
        } else if (v.l.got) { v.gone = Math.min(1, (v.gone || 0) + dt * 5); v.o.scale.setScalar(Math.max(.001, 1 - v.gone)); v.o.visible = v.gone < 1; }
        else { if (v.gone) v.o.scale.setScalar(1); v.gone = 0; v.o.visible = true; if (v.spin) v.o.rotation.y += dt * .25; }
      }
      if (safe) {
        const want = safe.l.got ? 1 : 0; safe.open += (want - safe.open) * Math.min(1, dt * 5); safe.door.rotation.y = safe.open * 1.95; safe.gem.visible = safe.open > .02 && safe.open < .8; safe.gem.rotation.y = time;
        const c = W.crack && W.crack.id === safe.l.id ? W.crack : null; if (c) safe.dial.rotation.x = -c.a;
        const lit = safe.l.got ? 3 : c ? c.i : safe.l.dial || 0; safe.bulbs.forEach((m, i) => { m.emissive.copy(i < lit ? cTeal : C('#5a1c2a')); });
      }
      if (lever) { const on = W.power !== false; lever.k += ((on ? 0 : 1) - lever.k) * Math.min(1, dt * 9); lever.arm.rotation.z = .75 - lever.k * 1.5; lever.bm.emissive.copy(on ? C('#ff7a3c') : C('#174f4d')); lever.bm.emissiveIntensity = on ? .7 + .3 * Math.sin(time * 5) : 1; }
      if (key) { key.g.visible = !W.key; key.g.rotation.y = time * 1.6; key.g.position.y = key.y + Math.sin(time * 2.4) * .06; }
      for (const d of doors) { d.k = Math.max(0, Math.min(1, d.k + (d.d.open ? 1 : -1) * dt * 1.8)); d.g.rotation.y = d.base + ease(d.k) * d.turn; }
      for (const b of beams) {
        b.k += ((b.l.on ? 1 : 0) - b.k) * Math.min(1, dt * 16); const f = b.k * (.86 + .14 * Math.sin(time * 23));
        b.core.opacity = .09 + .91 * f; b.halo.opacity = .7 * f; b.lens.emissiveIntensity = .12 + .88 * b.k;
      }
      const ready = (W._open ? W.rope : prize && prize.got) ? 1 : 0; exit.k += (ready - exit.k) * Math.min(1, dt * 2.5); const ek = exit.k;
      exit.rope.rotation.x = Math.sin(time * .9) * .012; exit.rope.rotation.z = Math.cos(time * .7) * .014;
      exit.shaftM.opacity = ek * (.4 + .07 * Math.sin(time * 2)); exit.shaft[0].visible = exit.shaft[1].visible = ek > .01; exit.pool.material.opacity = .12 + ek * .4; exit.light.intensity = ek * .8;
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
        if (!v.l.got) {
          const T = time * (v.l.prize ? .75 : .42) + s.o + s.i / s.n, cyc = Math.floor(T), f = T - cyc, u = hash(cyc, i, 1) * 2 - 1, w = hash(cyc, i, 2) * 2 - 1; k = Math.pow(Math.sin(f * PI), 3) * (v.l.prize ? 1 : .6);
          if (v.tx !== undefined) { spP[j] = v.x + v.tx * u * v.w * 1.1; spP[j + 2] = v.z + v.tz * u * v.w * 1.1; } else { const a = u * PI; spP[j] = v.x + Math.cos(a) * v.w; spP[j + 2] = v.z + Math.sin(a) * v.w; }
          spP[j + 1] = v.y + w * v.h * 1.1 + f * .12;
        }
        const c = v.l.prize ? cTeal : cGold; spC[j] = c.r * k; spC[j + 1] = c.g * k; spC[j + 2] = c.b * k;
      }
      spG.attributes.position.needsUpdate = spG.attributes.color.needsUpdate = true;
      dust.position.set(Math.sin(time * .11) * .5, Math.sin(time * .17) * .2, Math.cos(time * .09) * .5);
    }
    let gone = false;
    function dispose() {
      if (gone) return; gone = true;
      if (sun.shadow.map) sun.shadow.map.dispose(); if (sun.shadow.mapPass) sun.shadow.mapPass.dispose();
      for (const o of new Set(trash)) o.dispose && o.dispose();
      trash.length = 0; if (group.parent) group.parent.remove(group); group.clear();
    }
    return { group, sync, dispose };
  }
  MH.world = { build, blocks };
}
