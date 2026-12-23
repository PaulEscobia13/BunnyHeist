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
  const save = { who: 'dibs', time: 'night', role: 'thief', cash: 0, best: {}, guard: {}, up: { claw: 0, talon: 0, bag: 0, pocket: 0 } };
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s) {
      if ((MH.CAST || []).some(c => c.id === s.who)) save.who = s.who;
      save.cash = Math.max(0, +s.cash || 0); if (s.time === 'day') save.time = 'day'; if (s.role === 'guard') save.role = 'guard';
      for (const i in MH.LEVELS) for (const k of ['best', 'guard']) { const b = s[k]?.[i]; if (b) save[k][i] = { s: clamp(b.s | 0, 1, 3), t: +b.t || 0 }; } // guard: the stars earned as the Sergeant, alone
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
  const heroes = new Map(); // the bunnies built for the menu, by name
  let W = null, world = null, actors = null, hero = null, mode = 'menu', time = 0;
  let yaw = 0, pitch = .3, camD = 3, camY = 0, shake = 0, kick = 0, endT = 0;
  const look = new THREE.Vector3(), keys = {}, stick = { x: 0, y: 0 };
  let sneakT = false, holdT = false;
  const isTouch = () => document.body.classList.contains('touch');
  const live = () => mode === 'play' || mode === 'team'; // 'team', 'teampause' and 'teamend' are a round of online play (team.js)
  const solo = () => !!(MH.net && MH.net.local); // a guard round on this device: nobody else is waiting, so it can stop
  const inTeam = () => mode.startsWith('team'), rules = () => inTeam() ? MH.team : MH.core;

  function clear() {
    MH.replay?.stop?.(); endGame(false);
    for (const o of [world, actors]) if (o) { scene.remove(o.group); o.dispose(); }
    for (const h of heroes.values()) { scene.remove(h.group); h.dispose?.(); }
    heroes.clear(); world = actors = hero = null;
  }
  function build(i) {
    clear(); if (aside) { aside = 0; cam.clearViewOffset(); }
    W = MH.core.create(i, save.up, save.time); missed.clear(); if (MH.fun?.dares) W.dares = MH.fun.dares(W, Date.now() % 1e6);
    world = MH.world.build(W); actors = MH.actors.create(W, save.who);
    scene.add(world.group, actors.group);
    yaw = W.start.a; pitch = .3; camD = 3; camY = W.p.y; shake = kick = endT = 0;
    look.set(W.p.x, W.p.y + .9, W.p.z);
  }
  function resetInput() { for (const k in keys) keys[k] = 0; stick.x = stick.y = 0; holdT = false; hop.on = false; hop.t = 0; swing.x = swing.y = 0; ptr.down = false; ptr.id = null; freshKeys(); }

  // ---------- stealing mini-games ----------
  // core sets W.job; the game runs on the overlay card while the museum carries on, then its score goes back to core.
  const missed = new Map();
  let game = null, gameJob = null, still = 0, pressed = false;
  const ptr = { x: NaN, y: NaN, down: false, fresh: false, id: null, num: 0, path: [] };
  const tools = { undo: false, done: false, brush: 0 }; // keys for the drawing board
  function freshKeys() { pressed = ptr.fresh = false; ptr.num = 0; ptr.path.length = 0; tools.undo = tools.done = false; tools.brush = 0; }
  function endGame(back) {
    if (game && !game.over) game.cancel();
    const had = !!gameJob; game = gameJob = null; freshKeys(); ptr.down = false; ptr.id = null;
    if (!had) return;
    still = .25; // a key still held from the game must not send the bunny running
    if (back) lock();
  }
  function syncGame() {
    if (mode === 'pause' || mode === 'teampause') return; // the game waits on its card
    const job = live() ? W.job : null; if (job === gameJob) return;
    if (!job) return endGame(true);
    if (game && !game.over) game.cancel();
    const w = W, copy = /^(copycat|snap|sketch|cut)$/.test(job.game) && MH.art.copyShapes ? MH.art.copyShapes(job.seed) : null;
    freshKeys(); gameJob = job;
    game = MH.games.start(job.game, {
      seed: job.seed, ease: job.step === 'jail' ? 0 : Math.min(1, job.ease + .2 * (missed.get(job.id) || 0)), level: job.level, tries: job.tries, // kinder after each miss, but not in jail
       touch: isTouch(), ...(copy ? { shapes: copy.shapes, palette: copy } : {}), photo: job.photo, picks: job.picks, tilt: job.tilt, draw: job.draw,
      onNoise: r => { if (w === W) rules().jobNoise(W, r); },
      onDone: (score, extra) => { if (score < 0) missed.set(job.id, (missed.get(job.id) || 0) + 1); if (w === W && W.job === job) rules().finishJob(W, score, extra); }
    });
    if (!game) return rules().cancelJob(W);
    unlock(); // the mouse is needed on the card
  }
  function leaveGame() { if (live() && W.job && !(game && game.result !== null)) rules().cancelJob(W); }
  const gameInput = { ax: 0, ay: 0, act: false, hold: false, px: null, py: null, pdown: false, num: 0, path: [], undo: false, done: false, brush: 0 };
  function readGame() {
    const i = gameInput;
    i.ax = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    i.ay = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
    i.act = pressed; i.hold = holdT; i.num = ptr.num; i.px = ptr.x; i.py = ptr.y; i.pdown = ptr.down || ptr.fresh;
    i.path = ptr.path.splice(0); i.undo = tools.undo; i.done = tools.done; i.brush = tools.brush;
    freshKeys(); // a quick tap counts for one frame even if it is already over
    return i;
  }
  const onCard = (x, y) => { const c = MH.ui.card && MH.ui.card(); return !!c && x > c.x - 12 && x < c.x + c.w + 12 && y > c.y - 12 && y < c.y + c.h + 12; };
  addEventListener('pointerdown', e => {
    if (!live() || !gameJob || ptr.id !== null || e.button > 0 || !onCard(e.clientX, e.clientY) || e.target.closest?.('button')) return;
    ptr.id = e.pointerId; ptr.x = e.clientX; ptr.y = e.clientY; ptr.down = ptr.fresh = true; trace(e, 1);
    if (e.cancelable) e.preventDefault(); try { e.target.setPointerCapture?.(e.pointerId); } catch {} // a stroke may leave the paper, even the window
  }, true);
  // Everywhere the pointer has been since the last frame, for the drawing board: a fast curve must not turn into corners.
  const board = () => !!(game && !game.over);
  function trace(e, down) { if (board() && ptr.path.length < 4000) ptr.path.push([e.clientX, e.clientY, down]); }
  addEventListener('pointermove', e => {
    if (!gameJob || !(ptr.id === e.pointerId || (ptr.id === null && e.pointerType === 'mouse'))) return;
    const all = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const q of all.length ? all : [e]) trace(q, ptr.down ? 1 : 0);
    ptr.x = e.clientX; ptr.y = e.clientY;
  }, true);
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (e.pointerId === ptr.id) { trace(t === 'pointerup' ? e : { clientX: ptr.x, clientY: ptr.y }, 0); ptr.id = null; ptr.down = false; } }, true);
  for (const t of ['touchmove', 'gesturestart', 'dblclick']) addEventListener(t, e => { if (board() && e.cancelable) e.preventDefault(); }, { passive: false }); // no scrolling or zooming while you draw

  // ---------- flow ----------
  // The mouse. We ask the browser to catch it whenever you are free to walk about. It may say no (after Escape, or without a fresh
  // click), and says so twice: in the promise and in an event. A no is never the end: the next key or click asks again, and until
  // it works, moving the mouse over the museum turns the camera anyway. Only clicks that never once worked make us stop asking on keys.
  let locked = false, letGo = false, everLocked = false, noLock = false, noes = 0, asking = null;
  const free = () => live() && !W.job && !gameJob && !document.hidden && !isTouch() && !MH.team?.cut;
  const refused = a => { if (!a || a.done) return; a.done = true; if (asking === a) asking = null; if (a.click && !everLocked && ++noes >= 3) setNoLock(true); };
  const setNoLock = v => { noLock = v; document.body.classList.toggle('nolock', v); };
  function lock(click) {
    if (locked || !free() || !cv.requestPointerLock || (noLock && !click)) return;
    if (asking && performance.now() - asking.t < 700) { asking.click = asking.click || click; return; }
    const a = asking = { t: performance.now(), click: !!click, done: false };
    try { cv.requestPointerLock()?.catch?.(() => refused(a)); } catch { refused(a); }
  }
  const unlock = () => { asking = null; if (document.pointerLockElement) { letGo = true; document.exitPointerLock(); } };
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
  const guard = i => save.role === 'guard' && !!MH.LEVELS[i]?.main && !!MH.team?.canSolo();
  function begin(i) {
    if (starting) return; fill(); MH.audio.unlock(); loading();
    starting = setTimeout(() => { starting = 0; if (guard(i)) MH.team.solo(i, save.time); else start(i); tick(.001); }, 90);
  }
  function start(i) {
    fill(); MH.audio.unlock(); build(i); resetInput(); sneakT = false;
    mode = 'play'; MH.ui.play(W); document.activeElement?.blur?.(); lock();
  }
  function pause() {
    if (mode === 'team') { mode = 'teampause'; resetInput(); unlock(); return MH.team.pause(); } // online the round itself does not stop
    if (mode !== 'play') return; mode = 'pause'; resetInput(); unlock(); MH.ui.pause(W);
  }
  function resume() {
    if (mode === 'teampause') { mode = 'team'; resetInput(); MH.team.resume(); MH.ui.kit.show(); lock(); return; }
    if (mode !== 'pause') return; mode = 'play'; resetInput(); MH.ui.play(W); document.activeElement?.blur?.(); lock();
  }
  let asGuard = false; // who stands in the menu: your bunny, or the Sergeant when that is what you are going to play
  function sergeant() {
    const f = MH.actors.figure('sergeant', save.who, {}), q = { x: 0, y: 0, z: 0, a: 0, speed: 0, act: null, air: 0 }; let last = 0;
    return { group: f.group, dispose: () => f.dispose(), sync(t) { f.sync(q, Math.min(.1, Math.max(0, t - last)), t); last = t; } };
  }
  // Every bunny is built once, drawn once into a thimble-sized picture (so that its materials are ready), and kept hidden until it is picked.
  let thimble = null;
  function backstage(key) {
    let h = heroes.get(key); if (h) return h;
    h = key[0] === '#' ? sergeant() : MH.actors.hero(key); h.group.position.set(W.p.x, W.p.y, W.p.z); scene.add(h.group); heroes.set(key, h); h.sync(time);
    if (!thimble) { thimble = new THREE.WebGLRenderTarget(16, 16); thimble.texture.encoding = ren.outputEncoding; }
    if (hero) hero.group.visible = false;
    ren.setRenderTarget(thimble); try { ren.render(scene, cam); } finally { ren.setRenderTarget(null); }
    h.group.visible = false; if (hero) hero.group.visible = true;
    return h;
  }
  function addHero(hello) {
    const h = backstage(asGuard && MH.actors.figure ? '#' + save.who : save.who);
    if (hero && hero !== h) hero.group.visible = false; // the old one stays until this very moment
    hero = h; h.group.visible = true; if (hello) h.hi = time;
  }
  let rehearsing = 0;
  function rehearse() { // on the Bunnies page and in a room: get the others ready too, one at a time, in quiet moments
    if (rehearsing || mode !== 'menu') return; const next = (MH.CAST || []).find(c => !heroes.has(c.id)); if (!next) return;
    rehearsing = 1; const go = () => { rehearsing = 0; if (mode !== 'menu' || !W) return; backstage(next.id); setTimeout(rehearse, 60); };
    window.requestIdleCallback ? requestIdleCallback(go, { timeout: 500 }) : setTimeout(go, 150);
  }
  function pick(id) { // swap the bunny in the menu scene; whoever called draws the new choice
    if (mode !== 'menu' || !(MH.CAST || []).some(c => c.id === id)) return;
    save.who = id; store(); asGuard = false;
    if (heroes.has(id)) addHero(true); else setTimeout(() => { if (mode === 'menu' && save.who === id) addHero(true); }, 30); // show the tap first
  }
  // ---------- online play: team.js decides what happens, this file shows it ----------
  function enterTeam(w, a) {
    clear(); W = w; missed.clear(); world = MH.world.build(W); actors = MH.team.actors(); scene.add(world.group, actors.group);
    yaw = a; pitch = .3; camD = 3; camY = W.p.y; shake = kick = endT = 0; look.set(W.p.x, W.p.y + .9, W.p.z);
    MH.audio.unlock(); resetInput(); sneakT = false; mode = 'team'; lock();
  }
  const teamHost = {
    film: (res, done) => inTeam() && !!MH.replay && !document.hidden && MH.replay.play({ scene, cam, W, world, figures: actors.group, me: MH.net.me, draws: MH.team.view?.draws, size: () => [vw, vh], touch: isTouch(), calm }, res, done), // the replay after a round (replay.js)
    enter: enterTeam, menu, resume, pick, fill, start: begin, reward, rehearse, hands: () => unlock(), grab: () => lock(), who: () => save.who, menuShown: () => mode === 'menu', live: () => mode === 'team' || mode === 'teampause',
    shake: () => { shake = .4; }, face: a => { yaw = a; pitch = .3; }, wait: () => { unlock(); loading(); }, freeze: () => { if (inTeam()) { mode = 'teamend'; resetInput(); unlock(); MH.ui.kit.card(false); } }, over: () => { if (inTeam()) mode = 'teamend'; }
  };
  function menu() {
    if (MH.team && inTeam()) MH.team.quit();
    mode = 'menu'; unlock(); resetInput(); build(0);
    actors.group.visible = false;
    asGuard = save.role === 'guard'; addHero();
    MH.ui.menu(save);
  }
  function reward(i, stars, coins, t) { // a guard round alone is over
    save.cash += coins; const b = save.guard[i];
    if (stars) save.guard[i] = { s: Math.max(stars, b?.s || 0), t: Math.max(t, b?.t || 0) };
    store();
  }
  function finish(won) {
    mode = 'end'; resetInput(); endT = 0;
    if (!won) { shake = .5; return; }
    const r = MH.core.result(W), b = save.best[W.i];
    r.dares = (W.dares || []).filter(d => d.done).reduce((n, d) => n + (d.coins || 0), 0); r.sum += r.dares; r.rank = MH.fun?.rank?.(r); save.cash += r.sum;
    save.best[W.i] = { s: Math.max(r.stars, b?.s || 0), t: Math.min(W.t - (W.drawT || 0), b?.t || 1e9) };
    store(); W.res = r;
  }
  function buy(k) {
    const cost = UPS[k] * (save.up[k] + 1);
    if (!(k in UPS) || save.up[k] > 1 || save.cash < cost) return;
    save.cash -= cost; save.up[k]++; store(); MH.audio.play('take'); MH.ui.menu(save);
  }
  const setRole = r => { save.role = r === 'guard' ? 'guard' : 'thief'; store(); standIn(true); };
  function standIn(g) { g = g && save.role === 'guard'; if (mode === 'menu' && g !== asGuard) { asGuard = g; addHero(); } } // the Bunnies page always shows your bunny
  const setTime = t => { save.time = t === 'day' ? 'day' : 'night'; store(); };
  const mute = () => MH.audio.setMuted(!MH.audio.muted);
  const turn = (dx, dy) => { yaw += dx; pitch = clamp(pitch + dy, -.05, 1.05); };
  const act = down => { if (down && !holdT && live()) { if (W.job) pressed = true; else rules().act(W); } holdT = down; };
  const toss = () => { if (mode === 'play') MH.core.toss(W, yaw); else if (mode === 'team' && !W.job) MH.team.first(); };
  const smoke = () => { if (mode === 'play') MH.core.smoke(W); else if (mode === 'team' && !W.job) MH.team.second(); };
  // Jump: hold it to keep hopping. A press just before landing is remembered for a moment.
  const hop = { on: false, t: 0 };
  const jump = down => { hop.on = down !== false; if (hop.on && live() && !W.job && !W.crack) hop.t = .15; };
  function hopping(dt) {
    if (!hop.on && hop.t <= 0) return; const p = W.p;
    if (W.job || W.crack || p.pose || p.stall || p.held) { hop.t = 0; return; }
    if (mode === 'team') MH.team.jump(); // net.js jumps on the next step that has ground under it
    else if (!p.air && !p.vy && MH.core.jump?.(W)) { hop.t = 0; return; }
    hop.t -= dt;
  }
  const phone = () => { if (mode === 'team') MH.team.togglePhone(); };
  const nextCam = d => { if (mode === 'team') MH.team.nextCam(d); };
  const tap = () => { if (mode === 'team') { act(true); act(false); } else toss(); }; // a click in the 3D view

  // ---------- keyboard and mouse ----------
  addEventListener('keydown', e => {
    if (live() && board() && e.code === 'KeyZ' && !e.altKey) { e.preventDefault(); tools.undo = true; return; } // with or without Ctrl
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input')) return;
    const c = e.code === 'Space' && (W.job || W.crack) ? 'KeyE' : e.code;
    if (c === 'KeyM' && !e.repeat) return mute();
    if (!live()) {
      if (c === 'KeyP' && !e.repeat) resume();
      else if (e.repeat && e.code === 'Space') e.preventDefault(); // a key still held from play must not press a button
      return;
    }
    if (W.job && (c === 'KeyX' || c === 'Escape' && W.job.step !== 'jail')) return leaveGame(); // in jail leaving costs a try, so Escape only pauses
    if (c === 'Escape' || c === 'KeyP') return pause();
    lock(); // a key is as good as a click for asking
    if (/^(Space|Arrow|Shift|Digit[1-9]|Key[WASDEFQRC])/.test(c)) e.preventDefault();
    if (board() && /^(Backspace|Enter|Bracket)/.test(c)) { e.preventDefault(); if (c === 'Backspace') tools.undo = true; else if (e.repeat) return; else if (c[0] === 'E') tools.done = true; else tools.brush = c === 'BracketLeft' ? -1 : 1; return; }
    if (e.repeat) return;
    keys[c] = 1;
    if (c === 'KeyE') act(true);
    if (c === 'Space') jump(true);
    if (W.job && /^Digit[1-9]$/.test(c)) ptr.num = +c[5];
    if (c === 'KeyC') phone();
    if (mode === 'team' && MH.team.phone?.() && /^(ArrowLeft|ArrowRight|KeyA|KeyD)$/.test(c)) nextCam(/Left|A$/.test(c) ? -1 : 1);
    if (mode === 'team' && MH.team.phone?.()?.desk && /^(KeyW|KeyS|ArrowUp|ArrowDown|KeyX)$/.test(c)) phone(); // get up
    if (c === 'KeyF') toss();
    if (c === 'KeyQ') smoke();
    if (c === 'KeyR' && !W.job && (mode === 'play' || mode === 'team' && solo())) begin(mode === 'play' ? W.i : MH.team.level);
  });
  addEventListener('keyup', e => { const c = e.code; keys[c] = 0; if (c === 'Space') { keys.KeyE = 0; jump(false); } if (c === 'KeyE' || c === 'Space') act(false); });
  addEventListener('blur', resetInput);
  document.addEventListener('visibilitychange', () => { if (document.hidden) mode === 'team' && !solo() ? resetInput() : pause(); });
  let drag = null, mouse = null; // mouse: where it was, while it is not caught
  document.addEventListener('pointerlockchange', () => {
    const was = locked; locked = document.pointerLockElement === cv; mouse = null;
    if (locked) { everLocked = true; noes = 0; asking = null; setNoLock(false); if (!free()) unlock(); return; } // it came too late, a card is up
    const ours = letGo; letGo = false; if (!was) return;
    if (ours) lock(); // we let go for a card that has closed again meanwhile
    else if (free()) pause(); // Escape, or another window
  });
  document.addEventListener('pointerlockerror', () => refused(asking));
  cv.addEventListener('pointerleave', () => { mouse = null; });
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
    } else if (e.pointerType === 'mouse' && e.target === cv && free()) {
      if (mouse) turn((e.clientX - mouse.x) * .005, (e.clientY - mouse.y) * .004);
      mouse = { x: e.clientX, y: e.clientY }; return;
    }
    mouse = null;
  });
  addEventListener('pointerup', () => {
    if (drag && drag.far < 6 && live() && !W.job) { if (noLock) tap(); lock(true); } // this click only catches the mouse, it throws nothing
    drag = null;
  });
  cv.addEventListener('contextmenu', e => e.preventDefault());

  // ---------- camera ----------
  const want = new THREE.Vector3(), pt = new THREE.Vector3();
  function clearDist(px, py, pz, dx, dy, dz, max) { // furthest free distance along a ray, with some padding
    const R = .16, j = W.jail && !MH.core.inStall(W.jail, { x: px, z: pz }) ? { ...W.jail, w: W.jail.w + .5, d: W.jail.d + .5 } : null; // the bars let you look in, but the camera stays outside
    for (let d = .25; d <= max; d += .08) {
      const x = px + dx * d, y = py + dy * d, z = pz + dz * d;
      if (j && MH.core.inStall(j, { x, z }) || MH.world.blocks(W, x, y, z) || MH.world.blocks(W, x + R, y, z) || MH.world.blocks(W, x - R, y, z) ||
          MH.world.blocks(W, x, y, z + R) || MH.world.blocks(W, x, y, z - R) || MH.world.blocks(W, x, y - R, z)) return Math.max(.3, d - .1);
    }
    return max;
  }
  let aside = 0; // while the drawing board covers the lower part of an upright screen, your bunny moves up into what is left
  function beside() {
    const c = MH.ui.card?.(), up = c && c.big && vh > vw ? Math.round((vh - c.y) / 2) : 0;
    if (up === aside) return; aside = up; if (up) cam.setViewOffset(vw, vh, 0, up, vw, vh); else cam.clearViewOffset();
  }
  function cellCam(j) { // in jail: from outside, through the bars
    const p = W.p, fx = j.x + j.dx * (j.d / 2 + .4), fz = j.z + j.dz * (j.d / 2 + .4), y = j.y + 1.75, d = clearDist(fx, y, fz, j.dx, .05, j.dz, 2.4), a = calm ? 0 : Math.sin(time * .3) * .5;
    cam.position.set(fx + j.dx * d - j.dz * a, y, fz + j.dz * d + j.dx * a); look.set((p.x + j.x) / 2, j.y + .75, (p.z + j.z) / 2); cam.lookAt(look); beside();
    yaw = Math.atan2(-j.dz, -j.dx); pitch = .3; camD = 2.5; camY = p.y; const fov = vw < vh ? 72 : 60; if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
  function chaseCam(dt) {
    if (W.jail && (W.p.held === 'cell' || W.p.held === 'jailed')) return cellCam(W.jail);
    const p = W.p, chased = W.gs.some(g => g.st === 'chase');
    camY += (p.y - camY) * Math.min(1, dt * 9);
    // Door shut: look in from outside, over your shoulder and a little from above (world.js makes your own door see-through). With the door open the camera is all yours.
    const st = p.stall; if (st) { const k = Math.min(1, dt * 9); yaw += MH.core.adiff(yaw, Math.atan2(-st.dz, -st.dx)) * k; pitch += (.5 - pitch) * k; }
    const max = p.sneak ? 2.9 : 3.5, hy = camY + 1.02;
    const cp = Math.cos(pitch), dx = -Math.cos(yaw) * cp, dy = Math.sin(pitch), dz = -Math.sin(yaw) * cp;
    const free = clearDist(p.x, hy, p.z, dx, dy, dz, max);
    camD += (free - camD) * Math.min(1, dt * (free < camD ? 22 : 4)); // pull in fast, ease out slowly
    want.set(p.x + dx * camD, hy + dy * camD + (max - camD) * .12, p.z + dz * camD);
    if (shake > 0 && !calm) { shake -= dt; want.y += Math.sin(time * 70) * shake * .06; }
    cam.position.copy(want);
    const near = camD / max; // aim closer to the bird when a wall pushes the camera in
    look.set(p.x - dx / cp * (.3 + .5 * near), hy - .42 + .1 * near, p.z - dz / cp * (.3 + .5 * near));
    cam.lookAt(look); beside();
    kick += ((chased && !calm ? 5 : 0) - kick) * Math.min(1, dt * 3);
    const fov = (vw < vh ? 72 : 60) + kick;
    if (Math.abs(fov - cam.fov) > .05) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
  // The Sergeant's phone: team.js says which camera, the whole view is drawn from there and the phone frame goes round it.
  let shown = null, desk = false, miniT = 0, miniN = 0;
  const miniCam = new THREE.PerspectiveCamera(70, 1.6, .05, 60);
  function cctv(cm, c, a) { const top = W.L.tall || MH.WALL, y = Math.min(c.y + 3.1, top - .5 > c.y + 1.8 ? top - .5 : c.y + 3.1); cm.position.set(c.x, y, c.z); cm.lookAt(c.x + Math.cos(a) * 3, y - 1.7, c.z + Math.sin(a) * 3); }
  function minis(dt) { // the small pictures at the Security desk: one of them is drawn anew every now and then
    MH.ui.quick?.(scale >= 1); const list = MH.ui.minis?.(); if (!list || !list.length || (miniT -= dt) > 0) return; miniT = .22;
    const m = list[miniN++ % list.length], c = W.cctv[m.i], w = m.canvas.width, h = m.canvas.height, r = ren.getPixelRatio(), was = ren.shadowMap.needsUpdate; if (!c) return;
    cctv(miniCam, c, c.a); miniCam.aspect = w / h; miniCam.updateProjectionMatrix();
    ren.shadowMap.needsUpdate = false; ren.setViewport(0, 0, w / r, h / r); ren.setScissor(0, 0, w / r, h / r); ren.setScissorTest(true);
    ren.render(scene, miniCam); m.canvas.getContext('2d').drawImage(cv, 0, cv.height - h, w, h, 0, 0, w, h);
    ren.setScissorTest(false); ren.setViewport(0, 0, vw, vh); ren.render(scene, cam); ren.shadowMap.needsUpdate = was; // the big picture goes back on top before anybody sees it
  }
  function phoneCam() {
    const c = mode.startsWith('team') && MH.team.phone ? MH.team.phone() : null, key = c ? c.i + (c.desk ? 'd' : '') : null;
    if (key !== shown) { const was = shown; shown = key; desk = !!(c && c.desk); MH.ui.phone?.(!!c, c ? { list: c.list, i: c.i, live: true, desk } : null); if (c) MH.audio.play(was === null ? 'phone' : 'click'); else { cam.fov = vw < vh ? 72 : 60; cam.updateProjectionMatrix(); } }
    if (!c) return false;
    cctv(cam, c, c.a + (calm ? 0 : Math.sin(time * .5) * .35));
    if (cam.fov !== 78) { cam.fov = 78; cam.updateProjectionMatrix(); }
    return true;
  }
  function menuCam() {
    const p = W.p, a = W.start.a + (calm ? .45 : .45 + Math.sin(time * .25) * .22), wide = vw > 820 || vw > vh * 1.3;
    const r = MH.ui.room?.() || { x: 0, y: 0 }, t = Math.tan(cam.fov * Math.PI / 360), far = r.y ? clamp(.86 / ((1 - r.y) * t), 2.9, 4) : wide ? 2.7 : 2.9; // the whole bunny fits above the panel
    const d = clearDist(p.x, p.y + .9, p.z, Math.cos(a), .12, Math.sin(a), far);
    cam.position.set(p.x + Math.cos(a) * d, p.y + 1.05, p.z + Math.sin(a) * d);
    // put the bird right of the title on wide screens, above it on narrow ones
    const side = r.x * d * t * cam.aspect;
    cam.lookAt(p.x - Math.sin(a) * side, p.y + (r.y ? (r.y > .7 ? .8 : .68) - r.y * d * t : .6), p.z + Math.cos(a) * side);
    hero.group.rotation.y = -(a - .25); const hi = time - (hero.hi ?? -9);
    hero.group.position.y = p.y + (hi < .42 && !calm ? Math.sin(hi / .42 * Math.PI) * .16 : 0); // a little hop, hello
  }

  // ---------- loop ----------
  const project = (x, y, z) => { pt.set(x, y, z).project(cam); return { x: (pt.x + 1) / 2 * vw, y: (1 - pt.y) / 2 * vh, behind: pt.z > 1 }; };
  const view = { project, yaw: 0, w: 0, h: 0, touch: false, locked: false, near: null };
  const input = { mx: 0, mz: 0, sneak: false, hold: false };
  const swing = { x: 0, y: 0 }; // what the looking finger asked for: given out over two or three frames, so that it never jerks
  function sway(dt) {
    const k = Math.abs(swing.x) + Math.abs(swing.y) < .0004 ? 1 : Math.min(1, dt * 34); if (!swing.x && !swing.y) return;
    turn(swing.x * k, swing.y * k); swing.x -= swing.x * k; swing.y -= swing.y * k;
  }
  function touchLook(dx, dy) { // the same turn for the same swipe on every screen, a little quicker on tiny ones
    if (!live() || (gameJob && ptr.id !== null)) return; const k = clamp(390 / Math.min(vw, vh), .85, 1.25); swing.x += dx * .0062 * k; swing.y += dy * .005 * k;
  }
  function readInput(dt) {
    if (W.job || still > 0) { still -= dt; input.mx = input.mz = 0; input.sneak = false; input.hold = false; return; } // the keys belong to the mini-game
    turn(((keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0)) * dt * 2.4 , 0);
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
      else if (e.type === 'sketch') MH.ui.sketched?.(e.score);
      else if (e.type === 'spotted') shake = .25;
      else if (e.type === 'nabbed') { shake = .4; MH.ui.pop('bad', 'Busted!', 'Over the shoulder you go'); }
      else if (e.type === 'cut') MH.ui.fade?.();
      else if (e.type === 'jailed') { shake = .3; MH.ui.pop('', 'Clonk!', 'You are in jail'); }
      else if (e.type === 'jailfail') { if (e.left) MH.ui.pop('bad', 'Nope!', e.left === 1 ? 'One last try' : `${e.left} tries left`); }
      else if (e.type === 'jailout') MH.ui.pop('good', 'Free!', MH.fun?.line?.('jailout', loadN++) || 'Hop away');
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
    if (live()) sway(dt);
    if (mode === 'play') {
      readInput(dt);
      for (let left = dt; left > 1e-5 && mode === 'play'; left -= 1 / 60) { hopping(Math.min(left, 1 / 60)); MH.core.step(W, Math.min(left, 1 / 60), input); MH.fun?.tick?.(W, Math.min(left, 1 / 60)); drain(); }
    }
    const film = mode === 'teamend' && !!MH.replay?.on; // then replay.js moves the camera, the bunnies and the art
    const stopped = mode === 'pause' || mode === 'teampause' && solo(); // time has really stopped
    if (mode === 'team' || mode === 'teampause' && !stopped) {
      if (mode === 'team') { readInput(dt); hopping(dt); } else { input.mx = input.mz = 0; input.sneak = false; }
      MH.team.tick(input, yaw, dt);
    }
    syncGame();
    if (mode === 'end') {
      endT += dt;
      if (endT > .7 && !W.shown) { W.shown = true; unlock(); W.res ? MH.ui.win(W, W.res) : MH.ui.lose(W); }
    }
    if (film) MH.replay.tick(dt, time);
    else if (!stopped) { world.sync(W, dt, time); if (hero) hero.sync(hero.hi === undefined ? time : time - hero.hi + .85); else actors.sync(W, dt, time); }
    if (film) shown = null; else if (hero) menuCam(); else if (!phoneCam()) chaseCam(stopped ? 0 : dt);
    MH.audio.music(stopped ? null : inTeam() ? MH.team.mood() : mode !== 'play' ? (mode === 'menu' ? 'calm' : null) : W.gs.some(g => g.st === 'chase') ? 'chase' : W.gs.some(g => g.st === 'look' || g.sus > .2) ? 'alert' : 'calm');
    ren.shadowMap.needsUpdate = (tickN++ & 1) === 0; // shadows every other frame
    ren.render(scene, cam);
    view.yaw = yaw; view.w = vw; view.h = vh; view.touch = isTouch(); view.locked = locked;
    view.near = mode === 'play' ? MH.core.near(W) : null;
    view.game = game && !game.over ? game : null; view.team = inTeam() ? MH.team : null;
    if (!film) MH.ui.frame(mode === 'menu' ? null : W, view);
    if (shown !== null && desk) minis(dt);
    if (view.game) game.frame(MH.ui.ctx, MH.ui.card(), live() ? dt : 0, live() ? readGame() : null);
  }
  function frame(now) { const raw = Math.max(0, (now - last) / 1000); last = now; tick(raw); tune(raw); requestAnimationFrame(frame); }

  MH.ui.init({
    start: begin, time: setTime, role: setRole, tab: t => { standIn(t !== 'cast'); if (t === 'cast') rehearse(); }, resume, menu, pick, buy, pause, mute, act, jump, phone, cam: nextCam, toss, smoke, leave: leaveGame, full,
    sneak: on => { sneakT = on; }, stick: (x, y) => { stick.x = x; stick.y = y; }, look: touchLook
  });
  menu();
  if (MH.team) MH.team.init(teamHost);
  requestAnimationFrame(t => { last = t; frame(t); });
  // Handle for testing from the console
  MH.dbg = { get W() { return W; }, get mode() { return mode; }, get game() { return game; }, start, tick, turn, get yaw() { return yaw; }, get mouse() { return { locked, letGo, noLock, noes, asking: !!asking }; }, setYaw: a => { yaw = a; }, setPitch: a => { pitch = a; }, keys, save, ren, scene, cam, resize: size, get hero() { return hero; }, heroes, setScale: v => { scale = v; size(); } };
}
