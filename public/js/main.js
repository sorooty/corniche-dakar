// Boot, game state and frame loop. Each world module exports create(ctx) and may return
// { update(dt), reset(), resize(w,h) }. A module that fails is reported and skipped, so the rest still runs.
import * as THREE from 'three';
import { createBus, createSettings, createAutoQuality, clamp } from './core.js';
import { createRoute } from './route.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const progress = (p, t) => { $('boot').style.setProperty('--p', p + '%'); if (t) $('boot-text').textContent = t; };
const errors = [];
const fail = (where, e) => { errors.push(`${where}: ${e?.stack || e}`); console.error(where, e); };

const json = async (f) => { const r = await fetch(`data/${f}.json`); if (!r.ok) throw new Error(`data/${f}.json ${r.status}`); return r.json(); };

async function boot() {
  progress(5, 'Chargement de la carte');
  const [routeJson, city, env, metro, map, relief] = await Promise.all(['route', 'city', 'env', 'metro', 'map', 'relief'].map(json));
  progress(30, 'Construction de la route');
  const bus = createBus(), settings = createSettings(bus);
  const canvas = $('view');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 14000);
  const route = createRoute(routeJson, relief);

  const ctx = {
    THREE, scene, camera, renderer, route, bus, settings, canvas,
    data: { city, env, metro, map },
    // Shared shader uniforms. js/sky.js owns the values; every custom shader may read them (pass the same object, never copy the value).
    uniforms: {
      uTime: { value: 0 }, uNight: { value: 0 }, uWet: { value: 0 }, uRain: { value: 0 }, uDust: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.4, 0.5, 0.3).normalize() }, uSunColor: { value: new THREE.Color(1, 0.9, 0.75) },
      uSkyColor: { value: new THREE.Color(0.5, 0.65, 0.85) }, uFogColor: { value: new THREE.Color(0.75, 0.8, 0.85) },
      uSpeed: { value: 0 },
    },
    env: { time: 'golden', weather: 'clear', night: 0, wet: 0, rain: 0, dust: 0, lamps: 0, grip: 1 },   // sky.js keeps this current
    quality: { level: 2, scale: 1, shadows: true },   // level 0 fast, 1 medium, 2 best
    player: null, traffic: null, police: null, metro: null, fleet: null, hero: null, cameras: null, audio: null, score: null, input: null, replay: null, post: null, ui: null,
    game: null, dt: 0, time: 0, errors,
  };

  // ---------- game state ----------
  const game = ctx.game = {
    state: 'menu',            // menu | garage | drive | pause | finish | photo | replay
    elapsed: 0, dir: 1, startS: 0, distance: 0, topSpeed: 0,
    set(state) { const from = game.state; if (from === state) return; game.state = state; document.body.dataset.state = state; bus.emit('state', { state, from }); },
    /** Puts the car on the road and starts the run. */
    start() { game.place(); game.elapsed = 0; game.distance = 0; game.topSpeed = 0; bus.emit('run:start', { s: ctx.player.s, dir: game.dir }); game.set('drive'); },
    /** Moves the car to the start chosen in settings, without starting. */
    place(s) {
      game.dir = settings.get('dir');
      const D = route.districts, i = clamp(settings.get('start') | 0, 0, D.length - 1);
      const at = s ?? (game.dir > 0 ? D[i].s + 60 : (D[i + 1]?.s ?? route.length) - 60);
      game.startS = clamp(at, 40, route.length - 40);
      ctx.player.place(game.startS, game.dir);
      worldFlush = true;
      bus.emit('teleport', { s: game.startS, dir: game.dir });
    },
    pause() { if (game.state === 'drive') game.set('pause'); },
    resume() { if (['pause', 'photo', 'replay'].includes(game.state)) game.set('drive'); },
    /** Écran de choix de la voiture, depuis le menu. */
    garage() { if (game.state === 'menu') game.set('garage'); },
    toMenu() { game.set('menu'); game.place(); },
    /** Mètres jusqu'à l'arrivée, dans le sens de la marche. */
    get remaining() { return Math.max(0, (game.dir > 0 ? route.length - ctx.player.s : ctx.player.s) - route.FINISH); },
  };
  document.body.dataset.state = 'menu';

  // ---------- modules, in update order ----------
  const MODULES = [
    ['input', './input.js'], ['sky', './sky.js'], ['vehicles', './vehicles.js'], ['player', './player.js'],
    ['traffic', './traffic.js'], ['police', './police.js'], ['score', './score.js'], ['cameras', './cameras.js'],
    ['road', './road.js'], ['signs', './signs-dakar.js'], ['nature', './nature.js'], ['city', './city.js'],
    ['landmarks', './landmarks-dakar.js'],
    ['effects', './effects.js'], ['replay', './replay.js'], ['audio', './audio.js'], ['ui', './ui.js'], ['post', './post.js'],
  ];
  const only = params.get('only')?.split(',');           // ?only=road,sky : load a subset while developing
  const skip = params.get('skip')?.split(',') ?? [];
  const live = [];
  const wanted = MODULES.filter(([name]) => !skip.includes(name) && (!only || only.includes(name) || ['input', 'player', 'vehicles', 'cameras'].includes(name)));
  // Download everything at once; create() still runs in order. The empty catch only silences early rejections: `await` below reports them.
  const files = new Map(wanted.map(([name, file]) => { const p = import(file); p.catch(() => {}); return [name, p]; }));
  let worldFlush = true, flushSeen = false;
  ctx.flush = () => { worldFlush = true; };               // rebuild the roadside at once, without a teleport (replay)
  ctx.flushing = () => worldFlush;                        // streamers pass this to update(..., flush)
  let k = 0;
  for (const [name] of wanted) {
    k++;
    try {
      const m = await files.get(name);
      const t0 = performance.now();
      const inst = (await m.create(ctx)) || {};
      ctx[name] ??= inst;
      live.push({ name, inst, ms: 0, boot: performance.now() - t0 });
    } catch (e) { fail(`module ${name}`, e); }
    progress(30 + (k / wanted.length) * 65, 'Construction de Dakar');
    await new Promise((r) => setTimeout(r));
  }
  if (!ctx.player) throw new Error('The player module did not load');

  // ---------- size and quality ----------
  function resize() {
    const w = innerWidth, h = innerHeight, max = ctx.quality.level === 0 ? 1 : ctx.quality.level === 1 ? 1.25 : 2;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, max) * ctx.quality.scale);
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    for (const m of live) try { m.inst.resize?.(w, h); } catch (e) { fail(`resize ${m.name}`, e); }
  }
  addEventListener('resize', resize);
  // Réglage auto : on repart du palier trouvé la dernière fois sur cette machine.
  const auto = createAutoQuality();
  const applyQuality = () => {
    const mode = settings.get('quality'), q = ctx.quality;
    Object.assign(q, mode === 'auto' ? auto.reset(settings.get('auto')) : { level: mode === 'fast' ? 0 : 2, scale: 1 });
    bus.emit('quality', q); resize();
  };
  bus.on('setting:quality', applyQuality);
  function autoQuality(ms) {
    if (settings.get('quality') !== 'auto' || document.hidden || params.has('fixed') || !['drive', 'menu'].includes(game.state)) return;
    pending ??= auto.frame(ms, game.state === 'menu');
  }
  // Changer la taille vide l'image : on le fait avant de dessiner, jamais après, sinon un écran noir passe.
  let pending = null;
  function newQuality() {
    const q = ctx.quality, from = q.level, next = pending; pending = null;
    if (settings.get('quality') !== 'auto') return;
    Object.assign(q, next); settings.set('auto', next);
    if (q.level !== from) bus.emit('quality', q);
    resize();
  }

  // ---------- loop ----------
  let last = performance.now(), frames = 0, fpsT = last, frozen = false;
  const perf = { fps: 0, ms: 0, calls: 0, tris: 0 };
  function step(dt) {
    flushSeen = worldFlush;
    ctx.dt = dt; ctx.time += dt; ctx.uniforms.uTime.value = ctx.time;
    if (game.state === 'drive') {
      game.elapsed += dt;
      const v = Math.abs(ctx.player.speed); game.distance += v * dt; game.topSpeed = Math.max(game.topSpeed, v);
      if (game.remaining <= 0) { game.set('finish'); bus.emit('finish', { time: game.elapsed, distance: game.distance, topSpeed: game.topSpeed }); }
    }
    ctx.uniforms.uSpeed.value = ctx.player.speed;
    for (const m of live) {
      const t0 = performance.now();
      try { if (!m.dead) m.inst.update?.(dt); } catch (e) { m.errs = (m.errs | 0) + 1; if (m.errs === 1) fail(`update ${m.name}`, e); if (m.errs > 20) m.dead = true; }
      m.ms += (performance.now() - t0 - m.ms) * 0.05;
    }
    if (flushSeen) worldFlush = false;   // a flush requested during this step stays for the next one
  }
  function render() {
    renderer.info.reset();
    if (ctx.post?.render) ctx.post.render(); else renderer.render(scene, camera);
    perf.calls = renderer.info.render.calls; perf.tris = renderer.info.render.triangles;
  }
  function frame(now) {
    requestAnimationFrame(frame);
    // Fenêtre visible mais inactive (un autre programme devant) : dix images par seconde suffisent.
    const idle = !['drive', 'replay'].includes(game.state) && !document.hasFocus();
    if (idle && now - last < 95) return;
    const raw = Math.max(0, now - last); last = now;
    if (frozen) return;
    if (pending) newQuality();
    step(Math.min(raw / 1000, 0.05));
    render();
    if (!idle) autoQuality(raw);
    frames++;
    if (now - fpsT > 500) { perf.fps = Math.round((frames * 1000) / (now - fpsT)); perf.ms = +(live.reduce((a, m) => a + m.ms, 0)).toFixed(2); frames = 0; fpsT = now; }
  }

  applyQuality();
  game.place();
  addEventListener('blur', () => game.pause());
  document.addEventListener('visibilitychange', () => { if (document.hidden) game.pause(); });

  // Test and debug API (tools/shot.mjs uses it).
  window.__game = {
    ctx, errors, perf,
    modules: () => live.map((m) => ({ name: m.name, updateMs: +m.ms.toFixed(2), bootMs: Math.round(m.boot), dead: !!m.dead })),
    /** Jump to s (metres) in direction dir. state 'drive' by default. */
    goto(s, dir = 1, state = 'drive') { settings.set('dir', dir); game.dir = dir; game.place(s); game.set(state); },
    freeze(v = true) { frozen = v; last = performance.now(); },
    /** Runs n fixed steps of dt seconds without rendering, then renders one frame. */
    step(n = 1, dt = 1 / 60) { for (let i = 0; i < n; i++) step(dt); render(); },
  };
  // Compile shaders and upload textures behind the loading screen: the first seconds of driving must not stutter.
  progress(97, 'Démarrage du moteur');
  step(1 / 60);
  await renderer.compileAsync(scene, camera);
  for (let i = 0; i < 12; i++) { step(1 / 60); render(); await new Promise((r) => setTimeout(r)); }
  document.body.classList.add('ready');
  bus.emit('ready');
  requestAnimationFrame((t) => { last = t; frame(t); });
}

boot().catch((e) => { fail('boot', e); $('boot-text').textContent = 'Le jeu n’a pas pu démarrer : ' + (e.message || e); });
