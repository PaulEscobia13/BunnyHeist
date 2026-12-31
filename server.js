'use strict';
// BunnyHeist: web server and match server in one file. Node 18 or newer, no dependencies.
//   node server.js          then open http://localhost:8080
// The settings (all optional) are listed in HOSTING.md. Everything a client sends is untrusted.
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');

const TICK = 30, DT = 1 / TICK, SNAPS = 12, SEATS = 8;
const MAX_MSG = 4096;                    // biggest message we accept, in bytes: room for one drawing of 3000 characters
const LONG_MSG = 1024;                   // only a drawing is longer than this, and a player may send few of those
const HOP = 6;                           // ticks a jump may wait for the ground, when the line was slow
const GRACE = 30e3;                      // how long a dropped player's seat is kept
const MIN = 2;                           // people needed for a round: thieves and Sergeants are never played by the computer
const AWAY = 10, GONE = 45;              // seconds without any input (a sleeping phone): the bunny potters about, then the seat is given up
const LETTERS = 'CDFGHJKMNPRTVWXY';      // room codes: no lookalikes, and no vowels so no words
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const KICKED = 'The host removed you from the room.';
const JUMP = 6;                          // starved ticks we fill in with the last input
const now = () => performance.now();
const isObj = o => o !== null && typeof o === 'object' && !Array.isArray(o);

// ---------- game rules, run here so that players cannot cheat ----------
function loadGame(root, partyFile) {
  const MH = {}, win = { MH };
  const js = f => path.join(root, 'js', f), maps = js('maps.js'); // the big museums come first, core.js adds them to its list
  for (const f of [...(fs.existsSync(maps) ? [maps] : []), js('core.js'), partyFile || js('party.js'), ...(fs.existsSync(js('replay.js')) ? [js('replay.js')] : [])])
    new Function('window', 'MH', fs.readFileSync(f, 'utf8') + '\n//# sourceURL=' + path.basename(f))(win, MH);
  if (!MH.party || typeof MH.party.create !== 'function') throw new Error('party.js did not define MH.party');
  return MH;
}

// ---------- cleaning up what clients send ----------
function cleanName(s) {
  if (typeof s !== 'string') return 'Bunny';
  s = s.slice(0, 200).normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}<>&"`]/gu, '').replace(/\s+/g, ' ').trim();
  s = s.replace(/(\p{M}{2})\p{M}+/gu, '$1'); // no towers of accents
  return Array.from(s).slice(0, 16).join('').slice(0, 32).trim() || 'Bunny';
}
// A random number the browser made up for itself, so that somebody who was removed cannot walk straight back in. It says nothing about who that is.
const cleanDev = s => typeof s === 'string' && /^[a-z0-9]{8,40}$/.test(s) ? s : '';
const cleanWho = s => typeof s === 'string' && /^[a-z][a-z0-9_-]{0,15}$/.test(s) ? s : 'dibs';
const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : 0;
function cleanAction(a) { // a flat object of short strings, finite numbers and booleans, or null
  if (!isObj(a) || typeof a.type !== 'string' || !/^[a-zA-Z]{1,16}$/.test(a.type) || a.type in {}) return null;
  const o = { type: a.type }; let n = 0;
  for (const k of Object.keys(a)) {
    if (k === 'type') continue;
    if (++n > 8 || !/^[a-zA-Z][a-zA-Z0-9]{0,11}$/.test(k) || k in {}) return null;
    const v = a[k]; if (v === null) continue; // the same as leaving it out
    if (typeof v === 'number') { if (!Number.isFinite(v) || Math.abs(v) > 1e6) return null; o[k] = v; }
    else if (typeof v === 'boolean') o[k] = v;
    else if (k === 'draw') { if (a.type !== 'job' || typeof v !== 'string' || !/^[A-Za-z0-9_-]{1,3000}$/.test(v)) return null; o[k] = v; }
    else if (typeof v === 'string') { if (!/^[\w -]{0,24}$/.test(v) || v in {}) return null; o[k] = v; }
    else return null;
  }
  return o;
}
class Bucket { // allows `burst` at once and `rate` a second after that
  constructor(rate, burst) { this.rate = rate; this.burst = burst; this.n = burst; this.t = now(); }
  fill() { const t = now(); this.n = Math.min(this.burst, this.n + (t - this.t) / 1000 * this.rate); this.t = t; return this.n; }
  take() { this.fill(); return --this.n; }
}

// ---------- WebSocket (RFC 6455), text messages only ----------
const TAIL = Buffer.from([0, 0, 255, 255]);
// Take the first offer of compression that asks nothing special of us.
const squeeze = h => String(h || '').slice(0, 500).split(',').some(o => { const [n, ...p] = o.split(';').map(s => s.trim().toLowerCase()); return n === 'permessage-deflate' && p.every(q => /^(client_max_window_bits(="?(8|9|1[0-5])"?)?|client_no_context_takeover)$/.test(q)); });
class WS {
  constructor(sock, onText, onClose, small, own) {
    // own: the page unpacks messages itself (/ws?z=1), because some hosts strip the standard compression on the way.
    // small: both sides agreed on permessage-deflate (RFC 7692). What we send is squeezed against our earlier messages, which
    // suits snapshots that hardly change; what we receive is squeezed one message at a time, so nothing is kept for it.
    this.own = !!own; this.small = !!small && !own; this.packed = false; this.z = null; this.line = []; this.zout = [];
    this.sock = sock; this.onText = onText; this.onClose = onClose;
    this.buf = Buffer.alloc(0); this.parts = null; this.size = 0;
    this.closing = false; this.dead = false; this.heard = now();
    this.rate = new Bucket(60, 240);
    this.utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
    sock.setNoDelay(true); sock.setTimeout(0);
    sock.on('data', d => this.data(d));
    sock.on('error', () => this.kill());
    sock.on('end', () => this.kill());
    sock.on('close', () => this.gone());
  }
  gone() { if (this.dead) return; this.dead = this.closing = true; clearTimeout(this.timer); this.buf = this.parts = null; this.line = []; if (this.z) { this.z.close(); this.z = null; } this.onClose(); }
  kill() { this.sock.destroy(); this.gone(); }
  frame(op, body, packed) {
    if (this.dead) return;
    if (this.sock.writableLength > 262144) return this.kill(); // far too slow to keep up
    const n = body.length, h = Buffer.allocUnsafe(n < 126 ? 2 : n < 65536 ? 4 : 10);
    h[0] = 0x80 | (packed ? 0x40 : 0) | op;
    if (n < 126) h[1] = n; else if (n < 65536) { h[1] = 126; h.writeUInt16BE(n, 2); } else { h[1] = 127; h.writeUInt32BE(0, 2); h.writeUInt32BE(n, 6); }
    this.sock.cork(); this.sock.write(h); if (n) this.sock.write(body); this.sock.uncork();
  }
  send(o) {
    if (this.closing) return;
    const b = Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)); if (!this.small && !this.own) return this.frame(1, b);
    if (this.line.length > 200) return this.kill(); // far too slow to keep up
    if (this.line.push(b) === 1) this.pack();
  }
  pack() { // one message at a time, in order
    if (this.closing || !this.line.length) return;
    if (!this.z) {
      this.z = zlib.createDeflateRaw({ level: 4, windowBits: 13, memLevel: 6 }); // about 64 KB a player
      this.z.on('data', d => this.zout.push(d)); this.z.on('error', () => this.kill());
    }
    this.z.write(this.line[0]);
    this.z.flush(zlib.constants.Z_SYNC_FLUSH, () => {
      const out = Buffer.concat(this.zout); this.zout = []; this.line.shift(); if (this.closing) return;
      if (this.own) this.frame(2, out); else this.frame(1, out.subarray(0, out.length - 4), true);
      this.pack(); // the last four bytes are always 00 00 ff ff
    });
  }
  ping() { if (!this.closing) this.frame(9, Buffer.alloc(0)); }
  close(code, why) {
    if (this.closing) return;
    const b = Buffer.alloc(code ? 2 + Buffer.byteLength(why || '') : 0);
    if (code) { b.writeUInt16BE(code, 0); b.write(why || '', 2); }
    this.frame(8, b); this.closing = true; this.buf = Buffer.alloc(0); this.parts = null;
    if (this.dead) return;
    this.sock.end(); this.timer = setTimeout(() => this.kill(), 1000);
    this.onClose(); // the player is gone as far as the game is concerned
  }
  data(d) {
    if (this.closing) return;
    this.heard = now();
    let b = this.buf.length ? Buffer.concat([this.buf, d]) : d;
    while (!this.closing && b.length >= 2) {
      const op = b[0] & 15, fin = b[0] & 128, ctl = op & 8; let n = b[1] & 127, h = 2;
      if (b[0] & 0x30 || (b[0] & 0x40 && (!this.small || op !== 1))) return this.close(1002, 'reserved bits');
      if (!(b[1] & 128)) return this.close(1002, 'frame not masked');
      if (op > 10 || (op > 2 && op < 8)) return this.close(1002, 'unknown opcode');
      if (ctl && (!fin || n > 125)) return this.close(1002, 'bad control frame');
      if (!ctl && (op === 0) === (this.parts === null)) return this.close(1002, 'bad fragment');
      if (n === 126) { if (b.length < 4) break; n = b.readUInt16BE(2); h = 4; if (n < 126) return this.close(1002, 'bad length'); }
      else if (n === 127) { if (b.length < 10) break; const hi = b.readUInt32BE(2); n = b.readUInt32BE(6); h = 10; if (hi || n > MAX_MSG) return this.close(1009, 'message too big'); return this.close(1002, 'bad length'); }
      if (!ctl && this.size + n > MAX_MSG) return this.close(1009, 'message too big');
      if (b.length < h + 4 + n) break;
      const left = this.rate.take(); // every frame counts, even empty ones
      if (left < -240) return this.close(1008, 'too many messages');
      if (op === 1) this.packed = !!(b[0] & 0x40);
      const body = Buffer.allocUnsafe(n);
      for (let i = 0; i < n; i++) body[i] = b[h + 4 + i] ^ b[h + (i & 3)];
      b = b.subarray(h + 4 + n);
      this.got(op, fin, body, left < 0);
    }
    if (!this.closing) this.buf = b.length ? Buffer.from(b) : Buffer.alloc(0);
  }
  got(op, fin, body, drop) {
    if (op === 8) {
      if (!body.length) return this.close(0);
      const c = body.length > 1 ? body.readUInt16BE(0) : 0;
      if (!((c >= 1000 && c <= 1014 && c !== 1004 && c !== 1005 && c !== 1006) || (c >= 3000 && c < 5000))) return this.close(1002, 'bad close');
      try { this.utf8.decode(body.subarray(2)); } catch { return this.close(1007, 'bad text'); }
      return this.close(c);
    }
    if (op === 9) { if (!drop && this.sock.writableLength < 65536) this.frame(10, body); return; }
    if (op === 10) return;
    if (op === 2) return this.close(1003, 'text only');
    if (op === 1) { this.parts = []; this.size = 0; }
    if (body.length) this.parts.push(body); this.size += body.length;
    if (!fin) return;
    let all = this.parts.length === 1 ? this.parts[0] : Buffer.concat(this.parts); this.parts = null; this.size = 0;
    if (this.packed) {
      if (drop) return;
      try { all = zlib.inflateRawSync(Buffer.concat([all, TAIL]), { finishFlush: zlib.constants.Z_SYNC_FLUSH, maxOutputLength: MAX_MSG }); }
      catch (e) { return e.code === 'ERR_BUFFER_TOO_LARGE' ? this.close(1009, 'message too big') : this.close(1007, 'bad data'); }
    }
    let s; try { s = this.utf8.decode(all); } catch { return this.close(1007, 'bad text'); }
    if (!drop) this.onText(s);
  }
}

// ---------- the server ----------
async function start(opt) {
  opt = opt || {};
  const env = process.env, int = (v, d) => { const n = parseInt(v, 10); return Number.isFinite(n) && n >= 0 ? n : d; };
  const root = __dirname, quiet = !!opt.quiet, log = (...a) => { if (!quiet) console.log(new Date().toISOString(), ...a); };
  const cfg = Object.assign({
    port: int(env.PORT, 8080), host: env.HOST || undefined,
    origins: (env.ORIGIN || '').split(',').map(s => s.trim().replace(/\/+$/, '').toLowerCase()).filter(Boolean),
    proxies: int(env.TRUST_PROXY, 0),    // how many proxies of yours sit in front
    maxRooms: int(env.MAX_ROOMS, 60), maxConns: int(env.MAX_PLAYERS, 400), maxPerIp: int(env.MAX_PER_ADDRESS, 16),
    grace: GRACE, idle: 15 * 60e3, count: [3e3, 15e3, 20e3], // countdowns: all ready, all of a small public room ready (more may come), half ready in public
  }, opt);
  let MH = null; // without the match rules we still serve the solo game
  try { MH = loadGame(root, cfg.partyFile); } catch (e) { log('Online play is off, solo only:', e && e.message); }
  const P = MH && MH.party;
  const rooms = new Map(), tokens = new Map(), conns = new Set(), hosts = new Map();
  let tick = 0, stopping = false, warned = false;

  // ----- files: only index.html and plain .js files directly inside js/ -----
  const cache = new Map();
  const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com data:; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self' ws: wss: https:; object-src 'none'; base-uri 'none'; form-action 'none'";
  const BASE = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
  const EXTRA = { __proto__: null, '/manifest.webmanifest': 'application/manifest+json; charset=utf-8', '/icon-192.png': 'image/png', '/icon-512.png': 'image/png' }; // for the Home Screen icon
  async function file(name) { // name is '/index.html' or '/js/x.js', already checked for shape
    const full = path.join(root, name.slice(1));
    if (name !== '/index.html' && !EXTRA[name] && !(await fs.promises.readdir(path.join(root, 'js'))).includes(name.slice(4))) return null;
    const st = await fs.promises.stat(full); if (!st.isFile() || st.size > 8e6) return null;
    let f = cache.get(name);
    if (!f || f.m !== st.mtimeMs || f.n !== st.size) {
      const raw = await fs.promises.readFile(full);
      f = { m: st.mtimeMs, n: st.size, raw, gz: zlib.gzipSync(raw), tag: '"' + crypto.createHash('sha1').update(raw).digest('hex').slice(0, 20) + '"' };
      cache.set(name, f);
    }
    return f;
  }
  function plain(res, code, text, extra) {
    if (res.headersSent) return res.destroy();
    res.writeHead(code, { ...BASE, 'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': Buffer.byteLength(text), ...extra });
    res.end(res.req.method === 'HEAD' ? undefined : text);
  }
  async function serve(req, res) {
    const p = String(req.url).split('?', 1)[0], name = p === '/' ? '/index.html' : p;
    if (req.method !== 'GET' && req.method !== 'HEAD') { plain(res, 405, 'Not allowed', { Allow: 'GET, HEAD', Connection: 'close' }); return; }
    if (name === '/healthz') return plain(res, 200, 'ok', { 'Cache-Control': 'no-store' });
    if (name === '/net') return plain(res, 200, P ? '{"dibs":1}' : '{"dibs":0}', { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
    if (name !== '/index.html' && !EXTRA[name] && !/^\/js\/[a-zA-Z0-9][a-zA-Z0-9_-]{0,40}\.js$/.test(name)) return plain(res, 404, 'Not found');
    const f = await file(name); if (!f) return plain(res, 404, 'Not found');
    const h = { ...BASE, 'Content-Type': EXTRA[name] ? EXTRA[name] : name.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', ETag: f.tag, Vary: 'Accept-Encoding' };
    if (name === '/index.html') h['Content-Security-Policy'] = CSP;
    if (req.headers['if-none-match'] === f.tag) { res.writeHead(304, h); return res.end(); }
    let body = f.raw;
    if (/\bgzip\b/.test(req.headers['accept-encoding'] || '')) { body = f.gz; h['Content-Encoding'] = 'gzip'; }
    h['Content-Length'] = body.length; res.writeHead(200, h); res.end(req.method === 'HEAD' ? undefined : body);
  }
  // A proxy keeps its connections and reuses them. If we hang up first, a visitor now and then gets a 502, so there we outwait it.
  const web = http.createServer({ maxHeaderSize: 8192, ...(cfg.proxies ? { keepAliveTimeout: 120e3, headersTimeout: 125e3, requestTimeout: 130e3 } : { headersTimeout: 10e3, requestTimeout: 15e3, keepAliveTimeout: 5e3 }), connectionsCheckingInterval: 5e3 }, (req, res) => {
    req.on('error', () => {}); res.on('error', () => {}); req.resume();
    serve(req, res).catch(e => plain(res, e && e.code === 'ENOENT' ? 404 : 500, e && e.code === 'ENOENT' ? 'Not found' : 'Error'));
  });
  web.maxConnections = cfg.maxConns * 3 + 200;
  web.on('clientError', (e, s) => { if (s.writable && !s.writableLength && e.code !== 'ECONNRESET') s.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\nContent-Length: 0\r\n\r\n'); s.destroy(); });

  // ----- who is calling: kept in memory only while needed, for the limits, and never logged -----
  function address(req) {
    let a = req.socket.remoteAddress || '?'; const f = req.headers['x-forwarded-for'];
    if (cfg.proxies && f) { const l = String(f).split(',').map(s => s.trim()); a = l[Math.max(0, l.length - cfg.proxies)] || a; }
    else if (f && !warned) { warned = true; log('NOTE: requests come through a proxy but TRUST_PROXY is not set, so all players share one address limit. See HOSTING.md.'); }
    a = a.slice(0, 64).replace(/^::ffff:(?=\d+\.)/i, '');
    if (a.includes(':')) { // one home usually has a whole /64 of IPv6
      const [l, r] = a.split('%')[0].split('::'), x = l ? l.split(':') : [], y = r ? r.split(':') : [];
      if (r !== undefined) while (x.length + y.length < 8) x.push('0');
      a = x.concat(y).slice(0, 4).map(s => s.replace(/^0+(?=.)/, '').toLowerCase()).join(':');
    }
    return a;
  }
  function hostOf(a) { let h = hosts.get(a); if (!h) { h = { n: 0, dial: new Bucket(1, 40), rooms: new Bucket(.2, 12), miss: new Bucket(1 / 6, 10) }; hosts.set(a, h); } return h; }

  web.on('upgrade', (req, sock, head) => {
    sock.on('error', () => sock.destroy());
    const no = (code, text, extra) => { sock.end(`HTTP/1.1 ${code} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n${extra || ''}\r\n`); setTimeout(() => sock.destroy(), 500).unref(); };
    try {
      const h = req.headers, key = h['sec-websocket-key'];
      if (String(req.url).split('?', 1)[0] !== '/ws') return no(404, 'Not Found');
      if (req.method !== 'GET' || !/^websocket$/i.test(h.upgrade || '') || !/(^|,)\s*upgrade\s*(,|$)/i.test(h.connection || '') || typeof key !== 'string' || !/^[A-Za-z0-9+/]{22}==$/.test(key)) return no(400, 'Bad Request');
      if (h['sec-websocket-version'] !== '13') return no(426, 'Upgrade Required', 'Sec-WebSocket-Version: 13\r\n');
      if (cfg.origins.length && !cfg.origins.includes(String(h.origin || '').toLowerCase())) return no(403, 'Forbidden');
      const host = hostOf(address(req));
      if (!P || stopping || conns.size >= cfg.maxConns) return no(503, 'Service Unavailable');
      if (host.n >= cfg.maxPerIp || host.dial.take() < 0) return no(429, 'Too Many Requests');
      const own = /^\/ws\?z=1$/.test(req.url), small = !own && squeeze(h['sec-websocket-extensions']);
      sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + crypto.createHash('sha1').update(key + GUID).digest('base64') + (small ? '\r\nSec-WebSocket-Extensions: permessage-deflate; client_no_context_takeover' : '') + '\r\n\r\n');
      const c = { ws: null, host, me: null, room: null, active: now(), acts: new Bucket(10, 20), wigs: new Bucket(10, 10), meta: new Bucket(3, 12), long: new Bucket(.2, 6) };
      host.n++; conns.add(c);
      let shut = false;
      c.ws = new WS(sock, s => { try { message(c, s); } catch (e) { log('message error', e && e.stack); } },
        () => { if (shut) return; shut = true; host.n--; conns.delete(c); try { dropped(c); } catch (e) { log('close error', e && e.stack); } }, small, own);
      c.ws.send({ t: 'hello', v: 1 });
      if (head && head.length) c.ws.data(head);
    } catch (e) { log('upgrade error', e && e.stack); sock.destroy(); }
  });

  // ----- messages -----
  const fail = (c, code, text) => c.ws.send({ t: 'err', code, text });
  function message(c, s) {
    if (s.length > LONG_MSG && c.long.take() < -20) return c.ws.close(1008, 'too many long messages');
    let m; try { m = JSON.parse(s); } catch { return strike(c); }
    if (!isObj(m) || typeof m.t !== 'string') return strike(c);
    if (m.t === 'in') return c.me && input(c, m);
    if (m.t === 'ping') { if (c.meta.take() >= 0) c.ws.send({ t: 'pong', c: num(m.c, 0, 1e15) }); return; }
    c.active = now();
    if (m.t === 'act') return c.me && act(c, m, s.length > LONG_MSG && c.long.n < 0);
    if (s.length > LONG_MSG) return strike(c);
    if (c.meta.take() < 0) return fail(c, 'slow', 'Slow down a little and try again.');
    switch (m.t) {
      case 'quick': case 'create': case 'join': return enter(c, m);
      case 'resume': return resume(c, m);
      case 'ready': if (c.me) { c.me.ready = m.b === true; lobby(c.room); } return;
      case 'set': if (c.me && (c.room.state === 'lobby' || !c.me.playing)) { const p = c.me; if ('name' in m) p.name = cleanName(m.name); if ('who' in m) { p.who = cleanWho(m.who); p.any = false; } if ('role' in m || 'pick' in m) roles(c, m); lobby(c.room); } return; // whoever plays keeps the name for the round
      case 'kick': return c.me && kick(c, m);
      case 'leave': if (c.me) { const r = c.room, p = c.me; p.conn = null; c.me = c.room = null; remove(r, p); c.ws.send({ t: 'left' }); } return;
      default: return strike(c);
    }
  }
  // Random roles, or everybody says what they want to be. The first one in the room decides which; rooms with strangers are always random.
  const wants = (list, w) => list.filter(p => p.want === w).length, guardsFor = r => P.maxGuards ? P.maxGuards(r.players.size) : 1, bossOf = r => [...r.players.values()].find(p => p.conn);
  function roles(c, m) {
    const r = c.room, p = c.me;
    if ('pick' in m && !r.pub && r.state === 'lobby' && bossOf(r) === p && r.pick !== (m.pick === true)) { r.pick = m.pick === true; for (const q of r.players.values()) q.ready = false; } // time to choose
    if (!('role' in m) || !r.pick) return;
    const w = m.role === 'thief' || m.role === 'sergeant' ? m.role : null;
    if (w === 'sergeant' && p.want !== w && wants([...r.players.values()], w) >= guardsFor(r)) return fail(c, 'guards', 'Somebody else is the Guard already.');
    p.want = w;
  }
  // The host of a room of friends may remove somebody who came in later, before or during a round. No way back into that room.
  function kick(c, m) {
    const r = c.room, all = [...r.players.values()], p = typeof m.pid === 'string' ? r.players.get(m.pid) : null;
    if (!p) return; // gone already
    if (r.pub || bossOf(r) !== c.me || all.indexOf(p) <= all.indexOf(c.me)) return fail(c, 'nokick', 'Only the host can remove players.');
    if (r.out.size < 500) { r.out.add(p.token); if (p.dev) r.out.add(p.dev); }
    const k = p.conn; p.conn = null;
    if (k) { k.me = k.room = null; k.ws.send(p.dev ? { t: 'left', why: 'kicked' } : { t: 'err', code: 'gone', text: KICKED }); } // older pages only know the second one
    remove(r, p);
  }
  function strike(c) { if ((c.bad = (c.bad || 0) + 1) > 10) c.ws.close(1008, 'nonsense'); }

  // ----- rooms -----
  const anyWho = () => { const w = P.WHO || ['dibs']; return w[crypto.randomInt(w.length)]; }; // nobody chooses a bunny any more; old pages still send one
  function enter(c, m) {
    if (c.me) return fail(c, 'inroom', 'You are already in a room.');
    let r = null;
    if (m.t === 'join') {
      const code = typeof m.code === 'string' ? m.code.slice(0, 12).toUpperCase().replace(/[^A-Z]/g, '') : '';
      if (c.host.miss.fill() < 1) return fail(c, 'tries', 'Too many wrong codes. Wait a minute and try again.');
      r = rooms.get(code);
      if (!r) { c.host.miss.take(); return fail(c, 'nocode', 'No room has that code. Check the four letters.'); }
      if (r.out.has(cleanDev(m.dev))) return fail(c, 'kicked', KICKED);
      if (r.players.size >= SEATS) return fail(c, 'full', 'That room is full.');
    } else {
      if (m.t === 'quick') for (const q of rooms.values()) if (q.pub && q.state === 'lobby' && q.players.size < SEATS && (!r || q.players.size > r.players.size)) r = q;
      if (!r) {
        if (rooms.size >= cfg.maxRooms) return fail(c, 'busy', 'The museum is full right now. Try again in a few minutes.');
        if (c.host.rooms.take() < 0) return fail(c, 'slow', 'Too many new rooms from here. Wait a little.');
        let code; do { code = Array.from({ length: 4 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join(''); } while (rooms.has(code));
        r = { code, pub: m.t === 'quick', state: 'lobby', pick: false, lack: '', out: new Set(), players: new Map(), G: null, round: 0, turn: crypto.randomInt(4), startAt: 0, mode: 0, phase: Math.random(), born: now() };
        rooms.set(code, r);
      }
    }
    let i = 1; while (r.players.has('p' + i) || (r.G && r.seats.has('p' + i))) i++;
    const p = { pid: 'p' + i, name: cleanName(m.name), who: m.who ? cleanWho(m.who) : anyWho(), any: !m.who, dev: cleanDev(m.dev), want: null, ready: false, token: crypto.randomBytes(16).toString('hex'), conn: null, dropAt: 0, playing: false };
    r.players.set(p.pid, p); tokens.set(p.token, { r, p }); attach(c, r, p); lobby(r);
  }
  function attach(c, r, p) {
    p.conn = c; p.dropAt = 0; c.me = p; c.room = r; c.active = now();
    c.ws.send({ t: 'joined', code: r.code, pid: p.pid, token: p.token });
  }
  function resume(c, m) {
    const e = typeof m.token === 'string' ? tokens.get(m.token) : null;
    if (c.me) return fail(c, 'inroom', 'You are already in a room.');
    if (!e) return fail(c, 'gone', typeof m.token === 'string' && [...rooms.values()].some(r => r.out.has(m.token)) ? KICKED : 'That game has moved on without you.');
    const old = e.p.conn; if (old) { old.me = old.room = null; e.p.conn = null; old.ws.close(4001, 'opened elsewhere'); }
    attach(c, e.r, e.p);
    if (e.r.state === 'play' && e.p.playing) { away(e.r, e.p, false); e.p.queue = []; e.p.starve = 0; begin(e.r, e.p, true); }
    lobby(e.r);
  }
  function dropped(c) { // the connection went away without a goodbye
    const p = c.me, r = c.room; c.me = c.room = null; if (!p) return;
    p.conn = null; p.dropAt = now(); p.ready = false;
    if (r.state === 'play' && p.playing) away(r, p, true);
    lobby(r);
  }
  function remove(r, p) {
    r.players.delete(p.pid); tokens.delete(p.token);
    if (r.state === 'play' && p.playing) P.leave(r.G, p.pid); // for good: the round goes on without that bunny, or ends if one side is empty
    if (!r.players.size) rooms.delete(r.code); else lobby(r);
  }
  function lobby(r) { // work out the countdown, then tell everyone
    if (r.state === 'lobby') {
      const on = [...r.players.values()].filter(p => p.conn), k = on.filter(p => p.ready).length;
      r.lack = '';
      if (r.pick) {
        let n = guardsFor(r); for (const p of r.players.values()) if (p.want === 'sergeant' && --n < 0) p.want = null; // somebody left, so there is one Guard too many
        const t = wants(on, 'thief'), s = wants(on, 'sergeant'); if (on.length >= MIN) r.lack = t === on.length ? 'sergeant' : s === on.length ? 'thief' : '';
      }
      const mode = k < MIN || r.lack ? 0 : k === on.length ? (r.pub && k < 4 ? 2 : 1) : r.pub && k * 2 >= on.length ? 3 : 0;
      if (mode !== r.mode) { r.mode = mode; r.startAt = mode ? now() + cfg.count[mode - 1] : 0; }
    }
    r.dirty = true;
  }
  function tellLobby(r) {
    r.dirty = false;
    const host = bossOf(r), players = [...r.players.values()].map(p => ({ pid: p.pid, name: p.name, who: p.who, want: r.pick ? p.want : null, ready: p.ready, on: !!p.conn, playing: r.state === 'play' && p.playing }));
    for (const p of r.players.values()) if (p.conn) p.conn.ws.send({ t: 'lobby', code: r.code, pub: r.pub, state: r.state, pick: r.pick, lack: r.lack, host: host ? host.pid : null, guards: guardsFor(r), max: SEATS, need: Math.max(0, MIN - players.filter(q => q.on).length), startIn: r.state === 'lobby' && r.startAt ? Math.max(0, Math.round((r.startAt - now()) / 100) / 10) : null, players });
  }

  // ----- rounds -----
  function away(r, p, on) { if (!r.G || p.away === on) return; p.away = on; P.away(r.G, p.pid, on); }
  function begin(r, p, again) { p.have = new Set(); p.conn.ws.send({ t: 'start', r: r.round, level: r.G.level, time: r.G.time, pid: p.pid, seq: p.seq, act: p.lastAct, again: !!again }); }
  function startRound(r) {
    const go = [...r.players.values()].filter(p => p.conn && p.ready); if (go.length < MIN) { r.startAt = r.mode = 0; return; }
    // Two museums, each by day and by night. Rounds change museum every time, and go through all four before one comes back.
    const maps = P.MAPS || [1, 2], k = r.turn++, level = maps[k % maps.length], time = k % 4 === 1 || k % 4 === 2 ? 'day' : 'night';
    for (const p of go) if (p.any) p.who = anyWho(); // another one every round
    const s = wants(go, 'sergeant'), any = wants(go, null), chosen = r.pick ? { guards: Math.max(s, 1, Math.min(go.length > 5 ? 2 : 1, s + any)) } : {};
    r.G = P.create({ level, time, seed: crypto.randomInt(1, 2 ** 31 - 1), ...chosen, players: go.map(p => ({ pid: p.pid, name: p.name, who: p.who, ...(r.pick && p.want ? { want: p.want } : {}) })) });
    r.seats = new Set(go.map(p => p.pid)); r.state = 'play'; r.round++; r.startAt = 0; r.mode = 0; r.errs = 0; r.began = now();
    for (const p of r.players.values()) { p.playing = go.includes(p); p.ready = false; p.away = false; p.queue = []; p.hop = 0; p.seq = 0; p.starve = 0; p.lastAct = 0; p.last = { mx: 0, mz: 0, a: 0, sneak: false, jump: false }; }
    for (const p of go) begin(r, p);
    lobby(r); log('round started', 'rooms=' + rooms.size, 'players=' + conns.size);
  }
  function endRound(r, broken) {
    let res = null; if (!broken) try { res = P.results(r.G); } catch (e) { log('results error', e && e.stack); }
    r.state = 'lobby'; r.G = null; r.seats = null;
    for (const p of r.players.values()) { if (p.conn && p.playing) { if (broken) fail(p.conn, 'broken', 'Something went wrong in that round. Back to the lobby.'); p.conn.active = now(); p.conn.ws.send({ t: 'end', r: r.round, results: res }); } p.playing = false; p.ready = false; }
    lobby(r); log('round ended', broken ? '(error)' : '');
  }
  function input(c, m) {
    const p = c.me, r = c.room; if (r.state !== 'play' || !p.playing || m.r !== r.round) return;
    if (!Number.isInteger(m.s) || m.s < 1 || m.s > 1e8) return;
    let mx = num(m.x, -1, 1), mz = num(m.z, -1, 1); const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
    const i = { mx, mz, a: num(m.a, -10, 10), sneak: m.k === 1 || m.k === 3, jump: m.k === 2 || m.k === 3, seq: m.s };
    if (mx || mz) c.active = now();
    if (p.away) away(r, p, false);
    p.starve = Math.min(p.starve, JUMP);
    if (m.s <= p.seq) { p.last = i; if (i.jump) p.hop = HOP; return; } // we already filled this tick in, but keep its direction and its jump
    const q = p.queue; if (q.length && m.s <= q[q.length - 1].seq) return;
    q.push(i); if (q.length > 10 && q.splice(0, q.length - 4).some(o => o.jump)) p.hop = HOP; // never let anyone bank up time
  }
  function act(c, m, tooMany) {
    const p = c.me, r = c.room, id = m.id; if (!Number.isInteger(id) || id < 1 || id > 1e8) return strike(c);
    let ok = false;
    if (r.state === 'play' && p.playing && m.r === r.round) {
      if (id <= p.lastAct) return c.ws.send({ t: 'ack', id, ok: true, dup: true });
      const b = isObj(m.a) && m.a.type === 'wiggle' ? c.wigs : c.acts; // wiggling has its own allowance, so that it never uses up the other buttons
      if (b.take() < 0 || tooMany) { if (b === c.wigs && b.n < 0) b.n++; return c.ws.send({ t: 'ack', id, ok: false, why: 'slow' }); } // hitting too fast costs nothing extra
      const a = cleanAction(m.a); p.lastAct = id;
      if (a) try { ok = P.action(r.G, p.pid, a) !== false; } catch (e) { r.errs++; log('action error', e && e.stack); }
    }
    c.ws.send({ t: 'ack', id, ok });
  }
  function stepRoom(r) {
    const G = r.G;
    if (![...r.players.values()].some(p => p.playing)) { r.state = 'lobby'; r.G = r.seats = null; return lobby(r); } // everyone who was playing has left
    for (const p of r.players.values()) {
      if (!p.playing || !p.conn) continue;
      const i = p.queue.shift();
      if (i && i.jump) p.hop = HOP;
      if (p.hop > 0) p.hop = P.action(G, p.pid, { type: 'jump' }) ? 0 : p.hop - 1;
      if (i) { p.last = i; p.seq = i.seq; p.starve = 0; P.input(G, p.pid, i); }
      else { // nothing arrived in time: carry on with the last input for a moment, then stand still
        p.starve++;
        if (p.starve <= JUMP && p.seq) { p.seq++; P.input(G, p.pid, { ...p.last, jump: false, seq: p.seq }); }
        else if (!p.away) P.input(G, p.pid, { mx: 0, mz: 0, a: p.last.a, sneak: p.last.sneak, seq: p.seq });
        if (p.starve > TICK * AWAY) away(r, p, true);
        if (p.starve > TICK * GONE) { const c = p.conn; c.me = c.room = p.conn = null; remove(r, p); c.ws.close(4002, 'idle'); if (!r.G) return; }
      }
    }
    P.step(G, DT);
    let c; const k = SNAPS / TICK, over = P.over ? P.over(G) : G.status !== 'play';
    if (over || Math.floor((tick + r.phase) * k) !== Math.floor((tick - 1 + r.phase) * k))
      for (const p of r.players.values()) if (p.conn && p.playing && p.conn.ws.sock.writableLength < 24576)
        p.conn.ws.send({ t: 'v', r: r.round, n: tick, a: p.seq, q: p.queue.length, v: P.viewFor(G, p.pid, c || (c = P.common && P.common(G)), p.have) });
    if (over) endRound(r); else if (now() - r.began > 20 * 60e3) endRound(r, true);
  }
  let last = now(), owed = 0;
  const loop = setInterval(() => {
    const t = now(); owed += (t - last) / 1000; last = t;
    if (owed > .25) owed = .25; // after a stall, do not try to catch up on everything
    while (owed >= DT) {
      owed -= DT; tick++;
      for (const r of [...rooms.values()]) if (r.state === 'play') try { stepRoom(r); } catch (e) { log('round error', e && e.stack); if (++r.errs > 5) endRound(r, true); }
    }
    for (const r of [...rooms.values()]) {
      try { if (r.state === 'lobby' && r.startAt && t >= r.startAt) startRound(r); if (r.dirty) tellLobby(r); }
      catch (e) { log('room error', e && e.stack); r.G = null; r.state = 'lobby'; r.startAt = r.mode = 0; for (const p of r.players.values()) p.ready = false; r.dirty = true; }
    }
  }, 8);
  const tidy = setInterval(() => {
    const t = now();
    for (const c of [...conns]) {
      if (t - c.ws.heard > 20e3) c.ws.kill(); // no answer to our pings
      else if (t - c.active > (c.me ? cfg.idle : cfg.idle / 3) && !(c.me && c.room.state === 'play')) c.ws.close(4002, 'idle');
      else c.ws.ping();
    }
    for (const r of [...rooms.values()]) for (const p of [...r.players.values()]) if (!p.conn && t - p.dropAt > cfg.grace) remove(r, p);
    for (const [a, h] of hosts) if (!h.n && h.dial.fill() === h.dial.burst && h.rooms.fill() === h.rooms.burst && h.miss.fill() === h.miss.burst) hosts.delete(a);
  }, Math.min(5e3, cfg.grace / 3));

  function stop() {
    if (stopping) return Promise.resolve(); stopping = true; clearInterval(loop); clearInterval(tidy);
    for (const c of [...conns]) c.ws.close(1001, 'server restarting');
    return new Promise(done => { web.close(() => done()); web.closeIdleConnections(); setTimeout(() => web.closeAllConnections(), 1200).unref(); });
  }
  return new Promise((ok, bad) => {
    web.once('error', bad);
    web.listen(cfg.port, cfg.host, () => { web.off('error', bad); web.on('error', e => log('server error', e.code)); const port = web.address().port; log('BunnyHeist is open at http://localhost:' + port); ok({ port, stop, rooms, conns, hosts, tokens, web }); });
  });
}
module.exports = { start, WS, cleanName, cleanAction, loadGame };

if (require.main === module) {
  process.on('uncaughtException', e => console.error('unexpected error', e && e.stack));
  process.on('unhandledRejection', e => console.error('unexpected error', e && e.stack));
  start().then(s => { for (const g of ['SIGINT', 'SIGTERM']) process.on(g, () => s.stop().then(() => process.exit(0))); })
    .catch(e => { console.error(e.code === 'EADDRINUSE' ? 'That port is already in use. Try another, for example PORT=8090.' : 'Could not start: ' + e.message); process.exit(1); });
}
