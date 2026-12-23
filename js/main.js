window.MH = window.MH || {};
// On a shaky connection one of the files may not arrive. Try again a few times instead of showing half a game.
{
  const tries = +(sessionStorage.getItem('retry') || 0), whole = window.THREE && ['art', 'core', 'actors', 'audio', 'games', 'ui', 'world'].every(k => MH[k]);
  if (whole) sessionStorage.removeItem('retry');
  else if (tries < 4) { sessionStorage.setItem('retry', tries + 1); setTimeout(() => location.reload(), 400 + tries * 900); }
}
{
  const KEY = 'magpie-hour', UPS = { claw: 300, talon: 400, bag: 350, pocket: 250 };
  const cv = document.getElementById('gl');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- saves (damaged or missing data falls back to a fresh start) ----------
  const save = { who: 'dibs', time: 'night', cash: 0, best: {}, up: { claw: 0, talon: 0, bag: 0, pocket: 0 } };
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s) {
      if ((MH.CAST || []).some(c => c.id === s.who)) save.who = s.who;
      save.cash = Math.max(0, +s.cash || 0); if (s.time === 'day') save.time = 'day';
      for (const i in MH.LEVELS) { const b = s.best?.[i]; if (b) save.best[i] = { s: clamp(b.s | 0, 1, 3), t: +b.t || 0 }; }
      for (const k in save.up) save.up[k] = clamp(s.up?.[k] | 0, 0, 2);
    }
  } catch {}
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch {} };

  // ---------- renderer ----------
  const ren = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
  ren.outputEncoding = THREE.sRGBEncoding;
  ren.shadowMap.enabled = true;
  ren.shadowMap.autoUpdate = false;
  ren.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = MH.col('#2b0a26');
  const cam = new THREE.PerspectiveCamera(60, 1, .05, 140);
  let vw = 1, vh = 1, scale = Math.min(1.5, devicePixelRatio || 1);
  function size() {
    vw = cv.clientWidth || innerWidth; vh = cv.clientHeight || innerHeight;
    ren.setPixelRatio(scale); ren.setSize(vw, vh, false);
    cam.aspect = vw / vh; cam.fov = vw < vh ? 72 : 60; cam.updateProjectionMatrix();
  }
  new ResizeObserver(size).observe(cv); size();

  // ---------- state ----------
  let W = null, world = null, actors = null, hero = null, mode = 'menu', time = 0;
  let yaw = 0, pitch = .3, camD = 3, camY = 0, shake = 0, kick = 0, endT = 0;
  const look = new THREE.Vector3(), keys = {}, stick = { x: 0, y: 0 };
  let sneakT = false, holdT = false, locked = false, noLock = false;
  const isTouch = () => document.body.classList.contains('touch');
  const live = () => mode === 'play' || mode === 'team'; // 'team', 'teampause' and 'teamend' are a round of online play (team.js)
  const inTeam = () => mode.startsWith('team'), rules = () => inTeam() ? MH.team : MH.core;

  function clear() {
    endGame(false);
    for (const o of [world, actors]) if (o) { scene.remove(o.group); o.dispose(); }
    if (hero) { scene.remove(hero.group); hero.dispose?.(); }
    world = actors = hero = null;
  }
  function build(i) {
    clear();
    W = MH.core.create(i, save.up, save.time); missed.clear(); if (MH.fun?.dares) W.dares = MH.fun.dares(W, Date.now() % 1e6);
    world = MH.world.build(W); actors = MH.actors.create(W, save.who);
    scene.add(world.group, actors.group);
    yaw = W.start.a; pitch = .3; camD = 3; camY = W.p.y; shake = kick = endT = 0;
    look.set(W.p.x, W.p.y + .9, W.p.z);
  }
  function resetInput() { for (const k in keys) keys[k] = 0; stick.x = stick.y = 0; holdT = false; ptr.down = ptr.fresh = pressed = false; ptr.id = null; ptr.num = 0; }

  // ---------- stealing mini-games ----------
  // core sets W.job; the game runs on the overlay card while the museum carries on, then its score goes back to core.
  const missed = new Map();
  let game = null, gameJob = null, relock = false, soft = false, still = 0, pressed = false;
  const ptr = { x: NaN, y: NaN, down: false, fresh: false, id: null, num: 0 };
  function endGame(back) {
    if (game && !game.over) game.cancel();
    const had = !!gameJob; game = gameJob = null; pressed = false; ptr.down = ptr.fresh = false; ptr.id = null;
    if (!had) return;
    still = .25; // a key still held from the game must not send the bunny running
    if (back && relock && live() && !document.hidden) { soft = true; lock(); }
    relock = false;
  }
  function syncGame() {
    if (mode === 'pause' || mode === 'teampause') return; // the game waits on its card
    const job = live() ? W.job : null; if (job === gameJob) return;
    if (!job) return endGame(true);
    if (game && !game.over) game.cancel();
    const w = W, copy = /^(copycat|snap|sketch|cut)$/.test(job.game) && MH.art.copyShapes ? MH.art.copyShapes(job.seed) : null;
    pressed = false; ptr.num = 0; gameJob = job;
    game = MH.games.start(job.game, {
      seed: job.seed, ease: Math.min(1, job.ease + .2 * (missed.get(job.id) || 0)), // kinder after each miss
       touch: isTouch(), ...(copy ? { shapes: copy.shapes, palette: copy } : {}), photo: job.photo, picks: job.picks, tilt: job.tilt,
      onNoise: r => { if (w === W) rules().jobNoise(W, r); },
      onDone: (score, extra) => { if (score < 0) missed.set(job.id, (missed.get(job.id) || 0) + 1); if (w === W && W.job === job) rules().finishJob(W, score, extra); }
    });
    if (!game) return rules().cancelJob(W);
    if (locked) { relock = true; unlock(); } // the mouse is needed on the card
  }
  function leaveGame() { if (live() && W.job && !(game && game.result !== null)) rules().cancelJob(W); }
  const gameInput = { ax: 0, ay: 0, act: false, hold: false, px: null, py: null, pdown: false, num: 0 };
  function readGame() {
    const i = gameInput;
    i.ax = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    i.ay = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
    i.act = pressed; i.hold = holdT; i.num = ptr.num; i.px = ptr.x; i.py = ptr.y; i.pdown = ptr.down || ptr.fresh;
    pressed = ptr.fresh = false; ptr.num = 0; // a quick tap counts for one frame even if it is already over
    return i;
  }
  const onCard = (x, y) => { const c = MH.ui.card && MH.ui.card(); return !!c && x > c.x - 12 && x < c.x + c.w + 12 && y > c.y - 12 && y < c.y + c.h + 12; };
  addEventListener('pointerdown', e => {
    if (!live() || !gameJob || ptr.id !== null || e.button > 0 || !onCard(e.clientX, e.clientY) || e.target.closest?.('button')) return;
    ptr.id = e.pointerId; ptr.x = e.clientX; ptr.y = e.clientY; ptr.down = ptr.fresh = true;
  }, true);
  addEventListener('pointermove', e => { if (gameJob && (ptr.id === e.pointerId || (ptr.id === null && e.pointerType === 'mouse'))) { ptr.x = e.clientX; ptr.y = e.clientY; } }, true);
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (e.pointerId === ptr.id) { ptr.id = null; ptr.down = false; } }, true);

  // ---------- flow ----------
  const refused = () => { if (soft) soft = false; else noLock = true; }; // after a mini-game the browser may want a click first
  const lock = () => {
    if (noLock || isTouch() || !cv.requestPointerLock) return;
    try { cv.requestPointerLock()?.catch?.(refused); } catch { refused(); }
  };
  const unlock = () => { if (document.pointerLockElement) document.exitPointerLock(); };
  // Full screen: asked for when a job starts on a phone, and by the button. iPhones refuse, so the button explains the way round.
  let windowed = false;
  function goFull(refused) {
    const d = document.documentElement, f = d.requestFullscreen || d.webkitRequestFullscreen; if (!f) return refused();
    try { f.call(d, { navigationUI: 'hide' })?.catch?.(refused); } catch { refused(); }
  }
  function fill() { if (isTouch() && !windowed && !MH.ui.isFull()) goFull(() => {}); }
  function full() {
    if (document.fullscreenElement || document.webkitFullscreenElement) { windowed = true; (document.exitFullscreen || document.webkitExitFullscreen).call(document)?.catch?.(() => {}); }
    else { windowed = false; goFull(() => MH.ui.fullHelp()); }
  }
  // Building a map takes a moment, so the loading screen goes up first and stays until the first picture is ready.
  const loadEl = document.getElementById('load')?.cloneNode(true);
  let loadN = Date.now() % 997, starting = 0;
  function loading() {
    if (!loadEl || document.getElementById('load')) return;
    const e = loadEl.cloneNode(true), b = e.querySelector('b'); if (b) b.textContent = MH.fun?.line?.('loading', loadN++) || 'Tiptoeing in...';
    document.body.append(e);
  }
  function begin(i) {
    if (starting) return; fill(); MH.audio.unlock(); loading();
    starting = setTimeout(() => { starting = 0; start(i); tick(.001); }, 90);
  }
  function start(i) {
    fill(); MH.audio.unlock(); build(i); resetInput(); sneakT = false;
    mode = 'play'; MH.ui.play(W); document.activeElement?.blur?.(); lock();
  }
  function pause() {
    if (mode === 'team') { mode = 'teampause'; resetInput(); unlock(); return MH.team.pause(); } // the round itself does not stop
    if (mode !== 'play') return; mode = 'pause'; resetInput(); unlock(); MH.ui.pause(W);
  }
  function resume() {
    if (mode === 'teampause') { mode = 'team'; resetInput(); MH.ui.kit.show(); if (W.job) relock = !isTouch(); else lock(); return; }
    if (mode !== 'pause') return; mode = 'play'; resetInput(); MH.ui.play(W); document.activeElement?.blur?.(); if (W.job) relock = !isTouch(); else lock();
  }
  function addHero() {
    if (hero) { scene.remove(hero.group); hero.dispose?.(); }
    hero = MH.actors.hero(save.who); hero.group.position.set(W.p.x, W.p.y, W.p.z); scene.add(hero.group);
  }
  function pick(id) { // swap the bunny in the menu scene
    if (mode !== 'menu' || !(MH.CAST || []).some(c => c.id === id)) return;
    save.who = id; store(); addHero(); MH.ui.menu(save);
  }
  // ---------- online play: team.js decides what happens, this file shows it ----------
  function enterTeam(w, a) {
    clear(); W = w; missed.clear(); world = MH.world.build(W); actors = MH.team.actors(); scene.add(world.group, actors.group);
    yaw = a; pitch = .3; camD = 3; camY = W.p.y; shake = kick = endT = 0; look.set(W.p.x, W.p.y + .9, W.p.z);
    MH.audio.unlock(); resetInput(); sneakT = false; mode = 'team'; lock();
  }
  const teamHost = {
    enter: enterTeam, menu, resume, pick, fill, who: () => save.who, menuShown: () => mode === 'menu', live: () => mode === 'team' || mode === 'teampause',
    shake: () => { shake = .4; }, face: a => { yaw = a; pitch = .3; }, wait: () => { unlock(); loading(); }, freeze: () => { if (inTeam()) { mode = 'teamend'; resetInput(); unlock(); MH.ui.kit.card(false); } }, over: () => { if (inTeam()) mode = 'teamend'; }
  };
  function menu() {
    if (MH.team && inTeam()) MH.team.quit();
    mode = 'menu'; unlock(); resetInput(); build(0);
    actors.group.visible = false;
    addHero();
    MH.ui.menu(save);
  }
  function finish(won) {
    mode = 'end'; resetInput(); endT = 0;
    if (!won) { shake = .5; return; }
    const r = MH.core.result(W), b = save.best[W.i];
    r.dares = (W.dares || []).filter(d => d.done).reduce((n, d) => n + (d.coins || 0), 0); r.sum += r.dares; r.rank = MH.fun?.rank?.(r); save.cash += r.sum;
    save.best[W.i] = { s: Math.max(r.stars, b?.s || 0), t: Math.min(W.t, b?.t || 1e9) };
    store(); W.res = r;
  }
  function buy(k) {
    const cost = UPS[k] * (save.up[k] + 1);
    if (!(k in UPS) || save.up[k] > 1 || save.cash < cost) return;
    save.cash -= cost; save.up[k]++; store(); MH.audio.play('take'); MH.ui.menu(save);
  }
  const setTime = t => { save.time = t === 'day' ? 'day' : 'night'; store(); };
  const mute = () => MH.audio.setMuted(!MH.audio.muted);
  const turn = (dx, dy) => { yaw += dx; pitch = clamp(pitch + dy, -.05, 1.05); };
  const act = down => { if (down && !holdT && live()) { if (W.job) pressed = true; else rules().act(W); } holdT = down; };
  const toss = () => { if (mode === 'play') MH.core.toss(W, yaw); else if (mode === 'team' && !W.job) MH.team.first(); };
  const smoke = () => { if (mode === 'play') MH.core.smoke(W); else if (mode === 'team' && !W.job) MH.team.second(); };
  const jump = () => { if (mode === 'play') MH.core.jump?.(W); else if (mode === 'team') MH.team.jump(); };
  const phone = () => { if (mode === 'team') MH.team.togglePhone(); };
  const nextCam = d => { if (mode === 'team') MH.team.nextCam(d); };
  const tap = () => { if (mode === 'team') { act(true); act(false); } else toss(); }; // a click in the 3D view

  // ---------- keyboard and mouse ----------
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input')) return;
    const c = e.code === 'Space' && (W.job || W.crack) ? 'KeyE' : e.code;
    if (c === 'KeyM' && !e.repeat) return mute();
    if (!live()) {
      if (c === 'KeyP' && !e.repeat) resume();
      else if (e.repeat && e.code === 'Space') e.preventDefault(); // a key still held from play must not press a button
      return;
    }
    if (W.job && (c === 'Escape' || c === 'KeyX')) return leaveGame();
    if (c === 'Escape' || c === 'KeyP') return pause();
    if (/^(Space|Arrow|Shift|Digit[1-4]|Key[WASDEFQRC])/.test(c)) e.preventDefault();
    if (e.repeat) return;
    keys[c] = 1;
    if (c === 'KeyE') act(true);
    if (c === 'Space') jump();
    if (W.job && /^Digit[1-4]$/.test(c)) ptr.num = +c[5];
    if (c === 'KeyC') phone();
    if (mode === 'team' && MH.team.phone?.() && /^(ArrowLeft|ArrowRight|KeyA|KeyD)$/.test(c)) nextCam(/Left|A$/.test(c) ? -1 : 1);
    if (c === 'KeyF') toss();
    if (c === 'KeyQ') smoke();
    if (c === 'KeyR' && !W.job && mode === 'play') begin(W.i);
  });
  addEventListener('keyup', e => { const c = e.code; keys[c] = 0; if (c === 'Space') keys.KeyE = 0; if (c === 'KeyE' || c === 'Space') act(false); });
  addEventListener('blur', resetInput);
  document.addEventListener('visibilitychange', () => { if (document.hidden) mode === 'team' ? resetInput() : pause(); });
  document.addEventListener('pointerlockchange', () => {
    const was = locked; locked = document.pointerLockElement === cv;
    if (locked) soft = false;
    if (was && !locked && !(live() && W.job)) pause();
  });
  document.addEventListener('pointerlockerror', () => { if (!soft) noLock = true; });
  let drag = null;
  cv.addEventListener('pointerdown', e => {
    if (!live() || e.pointerType === 'touch' || (gameJob && onCard(e.clientX, e.clientY))) return;
    if (locked) { if (e.button === 0) tap(); return; }
    drag = { x: e.clientX, y: e.clientY, far: 0 }; cv.setPointerCapture(e.pointerId);
  });
  addEventListener('pointermove', e => {
    if (!live()) return;
    if (locked) turn(clamp(e.movementX, -120, 120) * .0026, clamp(e.movementY, -120, 120) * .0022);
    else if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY; drag.far += Math.abs(dx) + Math.abs(dy);
      turn(dx * .006, dy * .005);
    }
  });
  addEventListener('pointerup', () => {
    if (drag && drag.far < 6 && live() && !W.job) { if (noLock) tap(); else lock(); }
    drag = null;
  });
  cv.addEventListener('contextmenu', e => e.preventDefault());

  // ---------- camera ----------
  const want = new THREE.Vector3(), pt = new THREE.Vector3();
  function clearDist(px, py, pz, dx, dy, dz, max) { // furthest free distance along a ray, with some padding
    const R = .16;
    for (let d = .25; d <= max; d += .08) {
      const x = px + dx * d, y = py + dy * d, z = pz + dz * d;
      if (MH.world.blocks(W, x, y, z) || MH.world.blocks(W, x + R, y, z) || MH.world.blocks(W, x - R, y, z) ||
          MH.world.blocks(W, x, y, z + R) || MH.world.blocks(W, x, y, z - R) || MH.world.blocks(W, x, y - R, z)) return Math.max(.3, d - .1);
    }
    return max;
  }
  function chaseCam(dt) {
    const p = W.p, chased = W.gs.some(g => g.st === 'chase');
    camY += (p.y - camY) * Math.min(1, dt * 9);
    const st = p.stall || (W.stalls || []).find(q => Math.abs(q.x - p.x) < .5 && Math.abs(q.z - p.z) < .5); // in a cubicle the only room for a camera is outside the door
    if (st && (p.stall || camD < 1.6)) { yaw += MH.core.adiff(yaw, Math.atan2(-st.dz, -st.dx)) * (p.stall ? 1 : Math.min(1, dt * 8)); pitch = Math.min(pitch, .35); }
    const max = p.sneak ? 2.9 : 3.5, hy = camY + 1.02;
    const cp = Math.cos(pitch), dx = -Math.cos(yaw) * cp, dy = Math.sin(pitch), dz = -Math.sin(yaw) * cp;
    const free = clearDist(p.x, hy, p.z, dx, dy, dz, max);
    camD += (free - camD) * Math.min(1, dt * (free < camD ? 22 : 4)); // pull in fast, ease out slowly
    want.set(p.x + dx * camD, hy + dy * camD + (max - camD) * .12, p.z + dz * camD);
    if (shake > 0 && !calm) { shake -= dt; want.y += Math.sin(time * 70) * shake * .06; }
    cam.position.copy(want);
    const near = camD / max; // aim closer to the bird when a wall pushes the camera in
    look.set(p.x - dx / cp * (.3 + .5 * near), hy - .42 + .1 * near, p.z - dz / cp * (.3 + .5 * near));
    cam.lookAt(look);
    kick += ((chased && !calm ? 5 : 0) - kick) * Math.min(1, dt * 3);
    const fov = (vw < vh ? 72 : 60) + kick;
    if (Math.abs(fov - cam.fov) > .05) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
  // The Sergeant's phone: team.js says which camera, the whole view is drawn from there and the phone frame goes round it.
  let shown = null;
  function phoneCam() {
    const c = mode.startsWith('team') && MH.team.phone ? MH.team.phone() : null, key = c ? c.i : null;
    if (key !== shown) { shown = key; MH.ui.phone?.(!!c, c ? { list: c.list, i: c.i, live: true } : null); if (c) MH.audio.play('phone'); else { cam.fov = vw < vh ? 72 : 60; cam.updateProjectionMatrix(); } }
    if (!c) return false;
    const a = c.a + (calm ? 0 : Math.sin(time * .5) * .35), y = Math.min(c.y + 3.1, (W.L.tall || MH.WALL) - .5 > c.y + 1.8 ? (W.L.tall || MH.WALL) - .5 : c.y + 3.1);
    cam.position.set(c.x, y, c.z); cam.lookAt(c.x + Math.cos(a) * 3, y - 1.7, c.z + Math.sin(a) * 3);
    if (cam.fov !== 78) { cam.fov = 78; cam.updateProjectionMatrix(); }
    return true;
  }
  function menuCam() {
    const p = W.p, a = W.start.a + (calm ? .45 : .45 + Math.sin(time * .25) * .22), wide = vw > 820 || vw > vh * 1.3;
    let d = clearDist(p.x, p.y + .9, p.z, Math.cos(a), .12, Math.sin(a), wide ? 2.7 : 2.9);
    cam.position.set(p.x + Math.cos(a) * d, p.y + 1.05, p.z + Math.sin(a) * d);
    // put the bird right of the title on wide screens, above it on narrow ones
    const r = MH.ui.room?.() || { x: 0, y: 0 }, t = Math.tan(cam.fov * Math.PI / 360), side = r.x * d * t * cam.aspect;
    cam.lookAt(p.x - Math.sin(a) * side, p.y + (r.y ? (r.y > .7 ? .8 : .62) - r.y * d * t : .6), p.z + Math.cos(a) * side);
    hero.group.rotation.y = -(a - .25);
  }

  // ---------- loop ----------
  const project = (x, y, z) => { pt.set(x, y, z).project(cam); return { x: (pt.x + 1) / 2 * vw, y: (1 - pt.y) / 2 * vh, behind: pt.z > 1 }; };
  const view = { project, yaw: 0, w: 0, h: 0, touch: false, locked: false, near: null };
  const input = { mx: 0, mz: 0, sneak: false, hold: false };
  function readInput(dt) {
    if (W.job || still > 0) { still -= dt; input.mx = input.mz = 0; input.sneak = false; input.hold = false; return; } // the keys belong to the mini-game
    turn(((keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0)) * dt * 2.4 + stick.x * dt * .9, 0);
    let r = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + stick.x, f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - stick.y;
    const m = Math.hypot(r, f); if (m > 1) { r /= m; f /= m; }
    input.mx = Math.cos(yaw) * f - Math.sin(yaw) * r;
    input.mz = Math.sin(yaw) * f + Math.cos(yaw) * r;
    input.sneak = !!(keys.ShiftLeft || keys.ShiftRight || sneakT);
    input.hold = holdT;
  }
  function drain() {
    if (W.events.length) MH.fun?.events?.(W, W.events);
    for (const e of W.events.splice(0)) {
      if (e.type === 'say') MH.ui.say(e.text);
      else if (e.type === 'sfx') MH.audio.play(e.name);
      else if (e.type === 'spotted') shake = .25;
      else if (e.type === 'won' || e.type === 'caught') { if (mode === 'play') finish(e.type === 'won'); }
    }
  }
  let last = 0, slow = 0, frames = 0, tickN = 0;
  function tune(raw) { // lower the resolution if the device cannot keep up
    if (!live() || raw > .25) return;
    slow += raw; if (++frames < 90) return;
    const fps = frames / slow; slow = frames = 0;
    if (fps < 48 && scale > .75) { scale = Math.max(.75, scale * .8); size(); }
    else if (fps < 26 && ren.shadowMap.enabled) { ren.shadowMap.enabled = false; scene.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; }); }
  }
  function tick(raw) {
    const dt = Math.min(.1, raw); time += dt;
    if (mode === 'play') {
      readInput(dt);
      for (let left = dt; left > 1e-5 && mode === 'play'; left -= 1 / 60) { MH.core.step(W, Math.min(left, 1 / 60), input); MH.fun?.tick?.(W, Math.min(left, 1 / 60)); drain(); }
    }
    if (mode === 'team' || mode === 'teampause') {
      if (mode === 'team') readInput(dt); else { input.mx = input.mz = 0; input.sneak = false; }
      MH.team.tick(input, yaw, dt);
    }
    syncGame();
    if (mode === 'end') {
      endT += dt;
      if (endT > .7 && !W.shown) { W.shown = true; unlock(); W.res ? MH.ui.win(W, W.res) : MH.ui.lose(W); }
    }
    if (mode !== 'pause') { world.sync(W, dt, time); if (hero) hero.sync(time); else actors.sync(W, dt, time); }
    if (hero) menuCam(); else if (!phoneCam()) chaseCam(mode === 'pause' ? 0 : dt);
    MH.audio.music(inTeam() ? MH.team.mood() : mode !== 'play' ? (mode === 'menu' ? 'calm' : null) : W.gs.some(g => g.st === 'chase') ? 'chase' : W.gs.some(g => g.st === 'look' || g.sus > .2) ? 'alert' : 'calm');
    ren.shadowMap.needsUpdate = (tickN++ & 1) === 0; // shadows every other frame
    ren.render(scene, cam);
    view.yaw = yaw; view.w = vw; view.h = vh; view.touch = isTouch(); view.locked = locked;
    view.near = mode === 'play' ? MH.core.near(W) : null;
    view.game = game && !game.over ? game : null; view.team = inTeam() ? MH.team : null;
    MH.ui.frame(mode === 'menu' ? null : W, view);
    if (view.game) game.frame(MH.ui.ctx, MH.ui.card(), live() ? dt : 0, live() ? readGame() : null);
  }
  function frame(now) { const raw = Math.max(0, (now - last) / 1000); last = now; tick(raw); tune(raw); requestAnimationFrame(frame); }

  MH.ui.init({
    start: begin, time: setTime, resume, menu, pick, buy, pause, mute, act, jump, phone, cam: nextCam, toss, smoke, leave: leaveGame, full,
    sneak: on => { sneakT = on; }, stick: (x, y) => { stick.x = x; stick.y = y; }, look: (dx, dy) => { if (live() && !(gameJob && ptr.id !== null)) turn(dx * .0062, dy * .005); }
  });
  menu();
  if (MH.team) MH.team.init(teamHost);
  requestAnimationFrame(t => { last = t; frame(t); });
  // Handle for testing from the console
  MH.dbg = { get W() { return W; }, get mode() { return mode; }, get game() { return game; }, start, tick, turn, setYaw: a => { yaw = a; }, setPitch: a => { pitch = a; }, keys, save, ren, scene, cam, resize: size };
}
