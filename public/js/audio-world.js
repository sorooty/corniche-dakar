// Everything the driver hears except the radio: engine, tyres, wind, weather, traffic, police, metro, tunnels and one-shot effects.
// ac may be an OfflineAudioContext (tools/test-audio.mjs).
import { clamp, damp, smooth } from './core.js';
import { createSamples } from './audio-samples.js';
import { INST, buffer, noise, impulse } from './audio-instruments.js';

const SOUND = 343, VOICES = 5, HEAR = 85;
const COMBO = [74, 76, 79, 81, 84, 86, 88, 91];        // rising major pentatonic, one step per near miss
// Per camera: engine exhaust and intake level, engine low-pass Hz, low-pass of the outside world, wind, rain on the roof.
const VIEWS = {
  chase: { ex: 1, inn: 0.3, tone: 7500, cabin: 16000, wind: 0.8, roof: 0.25 },
  bonnet: { ex: 0.6, inn: 0.9, tone: 6000, cabin: 14000, wind: 1.1, roof: 0.3 },
  cockpit: { ex: 0.62, inn: 0.75, tone: 2300, cabin: 1900, wind: 0.55, roof: 1 },
  outside: { ex: 1.1, inn: 0.12, tone: 8500, cabin: 18000, wind: 0.3, roof: 0 },
};

export async function createWorld(ac, ctx, out) {
  const { route, bus } = ctx;
  const gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const filter = (type, f, q, to) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; };
  /** Smoothed setter that skips the call when nothing changed: param automation is not free. */
  const knob = (param, tau = 0.06) => { let last = param.value; return (v) => { if (Math.abs(v - last) <= 1e-5 + 0.004 * Math.abs(last)) return; last = v; param.setTargetAtTime(v, ac.currentTime, tau); }; };

  // ---------- buses ----------
  const sim = gain(0, out), cabin = filter('lowpass', 16000, 0.5, sim), outside = filter('highpass', 55, 0.5, cabin);
  const engine = gain(1), engineTone = filter('lowpass', 7500, 0.5, sim); engine.connect(engineTone);
  const hall = ac.createConvolver(); hall.buffer = impulse(ac, 1.3, 0.3, 0.018); hall.connect(sim);
  const hallIn = gain(0, hall); engine.connect(hallIn); outside.connect(hallIn);
  const set = { sim: knob(sim.gain, 0.08), cabin: knob(cabin.frequency, 0.1), tone: knob(engineTone.frequency, 0.12), engine: knob(engine.gain, 0.1), hall: knob(hallIn.gain, 0.07) };

  /** A looping noise layer with its own filter and level. */
  function layer(kind, type, f, q, to, rate = 1) {
    const s = ac.createBufferSource(), pan = ac.createStereoPanner(), g = gain(0, pan), b = filter(type, f, q, g);
    s.buffer = noise(ac, kind); s.loop = true; s.playbackRate.value = rate; s.connect(b); pan.connect(to); s.start(0, Math.random() * 3);
    return { level: knob(g.gain), freq: knob(b.frequency), pan: knob(pan.pan), rate: knob(s.playbackRate, 0.04) };
  }
  const roar = layer('brown', 'bandpass', 160, 0.7, outside), surface = layer('pink', 'bandpass', 800, 0.8, outside, 0.9), wind = layer('pink', 'bandpass', 480, 0.55, outside, 0.7);
  const hiss = layer('pink', 'bandpass', 3600, 0.45, outside), rainAir = layer('pink', 'highpass', 1500, 0.4, outside), dust = layer('brown', 'bandpass', 320, 0.7, outside, 1.3), whistle = layer('pink', 'bandpass', 900, 9, outside);
  const squealA = layer('white', 'bandpass', 700, 16, outside), squealB = layer('white', 'bandpass', 1080, 20, outside), scrub = layer('pink', 'bandpass', 420, 0.9, outside);
  const grindA = layer('white', 'bandpass', 950, 5, sim), grindB = layer('white', 'bandpass', 2700, 7, sim), nitro = layer('pink', 'bandpass', 900, 0.8, engine), city = layer('brown', 'lowpass', 260, 0.4, outside, 0.8);
  const metroHum = layer('pink', 'bandpass', 520, 1.6, outside, 0.8);
  const roof = ac.createBufferSource(), roofGain = gain(0, sim), roofLevel = knob(roofGain.gain, 0.3);
  roof.loop = true; roof.buffer = buffer(ac, 'roof', 5, (d, sr, r) => {      // drops on sheet metal: short damped knocks, wrapped around the loop end
    for (let k = 0; k < 900; k++) { const a = Math.floor(r() * d.length), f = 500 + 1500 * r() * r(), v = 0.05 + 0.3 * r() ** 4, len = 0.03 * sr; for (let i = 0; i < len; i++) d[(a + i) % d.length] += v * Math.sin((6.283 * f * i) / sr) * Math.exp(-i / (0.006 * sr)); }
  });
  roof.connect(roofGain); roof.start();

  // ---------- engine ----------
  const police = ac.createStereoPanner(), train = ac.createStereoPanner();
  police.connect(outside); train.connect(outside);
  const trainPan = knob(train.pan), exhaust = gain(1, engine);
  const samples = createSamples(ac, { exhaust, outside, engine, sim, police, train }, knob, gain);
  const setExhaust = knob(exhaust.gain, 0.12);
  let flatSix = null, exGain = null, inGain = null;
  try {
    await ac.audioWorklet.addModule(new URL('./audio-engine.js', import.meta.url));
    const node = new AudioWorkletNode(ac, 'flat-six', { numberOfInputs: 0, numberOfOutputs: 2, outputChannelCount: [2, 1] });
    exGain = gain(1, exhaust); inGain = gain(0.3, engine); node.connect(exGain, 0); node.connect(inGain, 1);
    flatSix = { ex: knob(exGain.gain, 0.12), inn: knob(inGain.gain, 0.12), rpm: knob(node.parameters.get('rpm'), 0.012), load: knob(node.parameters.get('load'), 0.02), pitch: knob(node.parameters.get('pitch'), 0.05), shift: (d) => node.port.postMessage(d) };
  } catch (e) { console.warn('audio: using sampled engine only', e); }

  function shift(direction) { samples.shift(direction); flatSix?.shift(direction); }

  // ---------- one-shots ----------
  const panned = (pan, to) => { const p = ac.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); p.connect(to); return p; };
  function burst(to, kind, type, f0, f1, q, attack, length, peak, delay = 0) {
    const t = ac.currentTime + delay, s = ac.createBufferSource(), b = filter(type, f0, q), g = gain(0, to);
    s.buffer = noise(ac, kind); s.loop = true; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + attack + length);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.setTargetAtTime(0, t + attack, length / 4);
    s.connect(b).connect(g); s.start(t, Math.random() * 3); s.stop(t + attack + length * 1.6);
  }
  function tone(to, type, f0, f1, attack, length, peak, delay = 0) {
    const t = ac.currentTime + delay, o = ac.createOscillator(), g = gain(0, to); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + length);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.setTargetAtTime(0, t + attack, length / 4); o.connect(g); o.start(t); o.stop(t + attack + length * 1.6);
  }
  /** Two-tone car horn. */
  function horn(to, root, length, peak, delay = 0) {
    const t = ac.currentTime + delay, g = gain(0, to), b = filter('lowpass', 2600, 0.7, g);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + 0.015); g.gain.setValueAtTime(peak, t + length); g.gain.linearRampToValueAtTime(0, t + length + 0.05);
    for (const r of [1, 1.26, 2.003]) { const o = ac.createOscillator(), a = gain(r === 2.003 ? 0.15 : 0.4, b); o.type = 'sawtooth'; o.frequency.value = root * r; o.connect(a); o.start(t); o.stop(t + length + 0.06); }
  }
  function crash({ force = 0.5, with: other, side = 0 } = {}) {
    const to = panned(side * 0.4, sim), f = clamp(force, 0.08, 1), wall = other === 'wall';
    if (samples.impact(to, f, wall)) {
      tone(to, 'sine', 125, 38, 0.003, 0.3, 0.38 * f);
      return;
    }
    tone(to, 'sine', 125, 38, 0.003, 0.3 + 0.25 * f, 0.55 * f); burst(to, 'brown', 'lowpass', 1500 + 3500 * f, 200, 0.5, 0.002, 0.25 + 0.3 * f, 0.8 * f);
    burst(to, 'white', 'bandpass', wall ? 1500 : 2300, 700, 0.8, 0.002, 0.12 + 0.12 * f, 0.4 * f);
    [211, 347, 563, 911, 1427].forEach((h, i) => tone(to, 'triangle', h * (wall ? 0.8 : 1.1), h * 0.78, 0.002, 0.4 - i * 0.05, (0.09 * f) / (1 + i * 0.5)));   // bent sheet metal: inharmonic modes
    if (f > 0.55) for (let i = 0; i < 9; i++) { const p = 2600 + Math.random() * 3800; tone(to, 'sine', p, p * 0.98, 0.001, 0.07, 0.022 * f, 0.05 + Math.random() * 0.4); }   // glass
  }
  function thunder({ delay = 1 } = {}) {
    const near = clamp(1.3 - delay * 0.35, 0.35, 1), to = panned(Math.random() - 0.5, sim);
    if (near > 0.7) burst(to, 'white', 'lowpass', 3800, 300, 0.5, 0.004, 0.45, 0.16 * near, delay);
    for (let i = 0; i < 4; i++) burst(to, 'brown', 'lowpass', 420 * near, 60, 0.5, 0.12 + 0.2 * i, 1.6 + i * 0.6, 0.6 * near / (1 + i * 0.4), delay + i * (0.25 + Math.random() * 0.4));
  }

  const play = {
    ui(kind, to) {
      if (kind === 'hover') tone(to, 'sine', 1750, 1700, 0.002, 0.03, 0.02);
      else if (kind === 'back') tone(to, 'sine', 740, 440, 0.002, 0.09, 0.09);
      else { tone(to, 'sine', 1080, 760, 0.002, 0.06, 0.1); burst(to, 'white', 'highpass', 3500, 3000, 0.5, 0.001, 0.015, 0.03); }
    },
    fanfare(bus) {       // bVI - bVII - I, then a bell run up the major chord
      const to = gain(0.5, bus), t = ac.currentTime + 0.15;
      [[0, [56, 60, 63], 0.4], [0.42, [58, 62, 65], 0.4], [0.84, [60, 64, 67, 72], 2.6]].forEach(([at, notes, d]) => { notes.forEach((m) => { INST.synth(ac, to, t + at, m, d, 0.55); INST.strings(ac, to, t + at, m, d, 1); }); INST.bass(ac, to, t + at, notes[0] - 24, d, 0.6); });
      [72, 76, 79, 84, 88].forEach((m, i) => INST.vibes(ac, to, t + 1.05 + i * 0.16, m, 1.4, 0.55));
    },
  };

  // ---------- events ----------
  const alive = () => ctx.game.state === 'drive';
  let scrape = 0, scrapeSide = 0, hornFree = 0;
  bus.on('horn', () => { if (ac.currentTime < hornFree) return; hornFree = ac.currentTime + 0.3; horn(sim, 392, 0.42, 0.17); });
  bus.on('crash', (e) => alive() && crash(e));
  bus.on('scrape', (e) => { scrape = 0.16; scrapeSide = e?.side || 0; });
  bus.on('land', ({ force = 0.5 }) => { tone(sim, 'sine', 90, 40, 0.004, 0.2, 0.3 * force); burst(sim, 'brown', 'lowpass', 900, 200, 0.5, 0.004, 0.15, 0.35 * force); });
  bus.on('tampon', () => { tone(sim, 'sine', 120, 52, 0.002, 0.16, 0.5); burst(sim, 'brown', 'lowpass', 1400, 260, 0.6, 0.002, 0.09, 0.5); });
  bus.on('cone', () => { tone(sim, 'triangle', 330, 170, 0.002, 0.07, 0.14); burst(sim, 'pink', 'bandpass', 900, 500, 1, 0.002, 0.06, 0.2); });
  bus.on('lightning', thunder);
  bus.on('toll', () => { tone(sim, 'sine', 1568, 1568, 0.004, 0.09, 0.06); tone(sim, 'sine', 2093, 2093, 0.004, 0.14, 0.06, 0.11); });
  bus.on('flash', () => { for (const d of [0, 0.07]) burst(sim, 'white', 'bandpass', 3800, 2400, 1.2, 0.001, 0.035, 0.16, d); });
  bus.on('nearmiss', ({ side = 1, combo = 1, car }) => {
    const p = panned(side * 0.75, sim), root = COMBO[Math.min(combo, COMBO.length) - 1];
    burst(p, 'pink', 'bandpass', 1500, 380, 0.9, 0.05, 0.3, 0.34);
    INST.vibes(ac, sim, ac.currentTime + 0.05, root, 0.7, 0.32); if (combo > 2) INST.vibes(ac, sim, ac.currentTime + 0.15, root + (combo > 5 ? 12 : 7), 0.8, 0.22);
    if (car && !car.police && Math.random() < 0.28) horn(panned(side * 0.6, outside), car.len > 7 ? 185 : 330 + Math.random() * 90, 0.35 + Math.random() * 0.4, 0.07, 0.3);
  });
  bus.on('nitro', ({ on }) => { if (on && alive()) { burst(engine, 'pink', 'bandpass', 500, 2600, 0.8, 0.12, 0.4, 0.3); tone(engine, 'sine', 70, 48, 0.02, 0.4, 0.25); } });

  // ---------- traffic voices ----------
  const voices = Array.from({ length: VOICES }, () => {
    const tyres = layer('pink', 'bandpass', 700, 0.7, outside), o = ac.createOscillator(), pan = ac.createStereoPanner(), g = gain(0, pan), b = filter('lowpass', 500, 0.6, g);
    o.type = 'sawtooth'; o.frequency.value = 80; o.connect(b); pan.connect(outside); o.start();
    return { car: null, dist: 0, tyres, pass: samples.traffic(pan), level: knob(g.gain), freq: knob(o.frequency, 0.04), pan: knob(pan.pan) };
  });
  const so = ac.createOscillator(), sg = gain(0, police), sb = filter('bandpass', 1150, 0.7, sg);
  so.type = 'sawtooth'; so.connect(sb); so.start();
  const siren = { level: knob(sg.gain, 0.12), freq: knob(so.frequency, 0.02), pan: knob(police.pan), car: null, dist: 0, t: 0 };

  // ---------- per frame ----------
  const f = {}, ear = { s: 0, d: 0, h: 1.2, rs: 0, rd: 1 };
  const last = { gear: 1, rpm: 0, gas: 0, dist: 0, under: false };
  let liftArmed = false, steady = 0, clock = 0, honk = 15, hush = 0;
  const near = (s, d, h) => Math.hypot(s - ear.s, d - ear.d, h - ear.h);
  const side = (s, d, dist) => clamp(((s - ear.s) * ear.rs + (d - ear.d) * ear.rd) / Math.max(4, dist), -0.9, 0.9);
  const doppler = (now, was, dt) => { const v = (now - was) / dt; return Math.abs(v) > 200 ? 1 : clamp(SOUND / (SOUND + v), 0.72, 1.4); };   // a jump is a cut, not a speed
  const taken = (car) => { for (const v of voices) if (v.car === car) return true; return false; };

  function traffic(dt, on) {
    const cars = (on && ctx.traffic?.cars) || [];
    for (const v of voices) {
      if (v.car && (!cars.includes(v.car) || near(v.car.s, v.car.d, 0.8) > HEAR + 12)) v.car = null;
      if (!v.car) {
        let best = HEAR;
        for (const c of cars) { if (Math.abs(c.s - ear.s) > HEAR || taken(c)) continue; const q = near(c.s, c.d, 0.8); if (q < best) { best = q; v.car = c; } }
        if (!v.car) { v.level(0); v.tyres.level(0); v.pass(0, 1); continue; }
        v.dist = best;
      }
      const c = v.car, q = near(c.s, c.d, 0.8), k = doppler(q, v.dist, dt), heavy = c.len > 7, fade = 1 - smooth(HEAR * 0.6, HEAR, q), size = heavy ? 1.7 : 1;
      const rel = Math.abs((c.speed || 0) * (c.dir || 1) - ctx.player.speed * ctx.player.dir), a = fade / (1 + (q / 5.5) ** 1.5), p = side(c.s, c.d, q);
      v.dist = q; v.pan(p); v.tyres.pan(p);
      v.tyres.level(a * size * (0.12 * smooth(0, 25, c.speed || 0) + 0.4 * smooth(4, 60, rel))); v.tyres.freq((heavy ? 380 : 720) * k); v.tyres.rate((heavy ? 0.6 : 0.95) * k);
      const rush = a * smooth(6, 52, rel) * (heavy ? 1.1 : 0.77);
      const sampled = v.pass(rush, k * (heavy ? 0.72 : 1.08));
      v.level(a * (sampled ? 0.3 : 1) * (heavy ? 0.2 : 0.09) * (0.35 + 0.65 * smooth(0, 30, c.speed || 0))); v.freq((heavy ? 38 + (c.speed || 0) * 0.9 : 62 + (c.speed || 0) * 2.1) * k);
    }
    // One siren: the nearest car that has it on.
    let who = null, best = 420; for (const c of cars) if (c.siren) { const q = near(c.s, c.d, 1.4); if (q < best) { best = q; who = c; } }
    if (!who) {
      if (siren.car) { samples.siren(0, 0, 1); siren.level(0); siren.car = null; }
      return;
    }
    const pitch = who === siren.car ? doppler(best, siren.dist, dt) : 1;
    siren.car = who; siren.dist = best;
    siren.pan(side(who.s, who.d, best) * 0.8);
    // Units spawn 170 m behind the player. Keep the call audible throughout a pursuit.
    const level = (1 - smooth(230, 420, best)) / (1 + (best / 82) ** 1.35);
    const urgency = 1 - smooth(28, 65, best);
    if (samples.siren(level, urgency, pitch)) { siren.level(0); return; }
    // Procedural fallback while the two samples load.
    const yelp = urgency > 0.5;
    siren.t = (siren.t + dt / (yelp ? 0.36 : 3.6)) % 1;
    const up = siren.t < 0.55 ? smooth(0, 0.55, siren.t) : 1 - smooth(0.55, 1, siren.t);
    siren.freq((yelp ? 720 + 520 * up : 560 + 640 * up) * pitch);
    siren.level(0.22 * level);
  }

  let lastTrain = null, trainDist = 0;
  function metro(dt) {
    let best = 200, who = null, ws = 0;
    for (const t of ctx.metro?.trains ?? []) {
      if (!Number.isFinite(t.s) || !Number.isFinite(t.d) || !t.speed) continue;
      // Use the nearest carriage, so the sound stays alongside until the tail passes.
      const half = (t.len || 90) / 2, ns = clamp(ear.s, t.s - half, t.s + half);
      const q = near(ns, t.d, 9);
      if (q < best) { best = q; who = t; ws = ns; }
    }
    if (!who) {
      if (lastTrain) { samples.metro(0, 0, 1); metroHum.level(0); lastTrain = null; }
      return;
    }
    const pitch = who === lastTrain ? doppler(best, trainDist, dt) : 1;
    lastTrain = who; trainDist = best;
    const pan = side(ws, who.d, best) * 0.85, speed = Math.abs(who.speed);
    const level = (1 - smooth(85, 200, best)) / (1 + (best / 49) ** 1.6);
    trainPan(pan);
    const sampled = samples.metro(level, speed, pitch);
    metroHum.level((sampled ? 0.08 : 0.36) * smooth(0, 16, speed) * level);
    metroHum.pan(pan); metroHum.freq((330 + speed * 11) * pitch);
  }

  return {
    play, fade: set.sim, samplesReady: samples.ready,
    update(dt) {
      const p = ctx.player, st = ctx.game.state, E = ctx.env, cam = ctx.camera; if (!p || dt <= 0) return;
      const drive = st === 'drive', replay = st === 'replay', menu = st === 'menu', live = drive || replay;
      clock += dt;
      set.sim(drive ? 1 : replay ? 0.9 : menu ? 0.45 : st === 'finish' ? 0.5 : 0);
      if (st === 'pause' || st === 'photo') return;

      // ---- where the ears are: in the car, or at the camera for outside shots
      const name = String(ctx.cameras?.names?.[ctx.cameras.mode] ?? 'chase').toLowerCase();
      const view = replay || menu || /cine/.test(name) ? VIEWS.outside : /cockpit/.test(name) ? VIEWS.cockpit : /bonnet/.test(name) ? VIEWS.bonnet : VIEWS.chase;
      const away = view === VIEWS.outside, m = cam.matrixWorld.elements;
      if (away) { const q = route.project(cam.position.x, cam.position.z, p.s); ear.s = q.s; ear.d = q.d; } else { ear.s = p.s; ear.d = p.d; }
      route.at(ear.s, f); ear.h = away ? clamp(cam.position.y - f.y, 0, 60) : 1.2;
      ear.rs = m[0] * f.tx + m[2] * f.tz; ear.rd = m[0] * f.nx + m[2] * f.nz;
      const speed = Math.abs(p.speed || 0), v = live ? speed : 0;
      set.cabin(view.cabin);

      // ---- bridges above us and underpasses
      const cover = Math.max(f.kind === 2 ? 1 : 0, 0.7 * (E.cover || 0)), under = cover > 0.2;
      set.hall(cover * 0.55);
      if (under && !last.under && v > 14) burst(outside, 'pink', 'bandpass', 420, 900, 0.7, 0.07, 0.35, 0.3 * smooth(14, 70, v));
      last.under = under;

      // ---- engine
      const dist = away ? Math.hypot(cam.position.x - p.pos.x, cam.position.y - p.pos.y, cam.position.z - p.pos.z) : 0;
      {
        const gas = live ? p.throttle ?? 0 : 0, rpm = live ? p.rpm : 0.11, gear = p.gear;
        if (live && gear !== last.gear) {
          if (gear > last.gear && gear > 1) shift(1);
          else if (gear >= 1 && gear < last.gear && speed > 8) shift(-1);
        }
        if (live && liftArmed && gas < 0.25 && rpm > 0.45) {
          samples.lift(rpm);
          burst(engine, 'white', 'bandpass', 3000, 1500, 0.7, 0.012, 0.22, 0.05);
        }
        // Hysteresis keeps a gradual gamepad release to one burst.
        liftArmed = live && gas > (liftArmed ? 0.25 : 0.6);
        // A long pull at constant revs fades back, so 10 minutes at top speed stay comfortable.
        const calm = live && rpm > 0.4 && Math.abs(rpm - last.rpm) / dt < 0.045 && gear === last.gear && Math.abs(gas - last.gas) < 0.1;
        steady = damp(steady, calm ? 1 : 0, calm ? 0.42 : 5, dt);
        last.gear = gear; last.rpm = rpm; last.gas = gas;
        const pitch = (away && live ? doppler(dist, last.dist, dt) : 1) * (replay && ctx.replay?.rate < 1 ? 0.8 : 1);
        const blend = samples.engine(rpm, gas, pitch);
        setExhaust(view.ex);
        if (flatSix) {
          flatSix.rpm(rpm); flatSix.load(gas); flatSix.pitch(pitch);
          flatSix.ex(blend); flatSix.inn(view.inn * (0.45 + 0.55 * blend));
        }
        set.tone(view.tone * (1 - 0.42 * steady) * (0.58 + 0.42 * gas));
        set.engine(menu ? 0 : (0.28 + 0.06 * gas + 0.3 * (1 - smooth(0.12, 0.4, rpm))) * (1 - 0.38 * steady) * (away ? 1.3 / (1 + (dist / 11) ** 1.4) : 1));
      }
      last.dist = dist;
      const boosting = live && !!p.nitroOn, boostLevel = samples.nitro(boosting, v);
      nitro.level(boosting ? boostLevel : 0); nitro.freq(700 + 9 * v);

      // ---- road, wind, weather. Outside shots hear the car's tyres from a distance.
      const far = away ? 1 / (1 + (dist / 9) ** 1.4) : 1, fast = clamp(v / 90, 0, 1.1), gust = 1 + 0.18 * Math.sin(clock * 0.9) + 0.12 * Math.sin(clock * 2.3 + 1);
      const wet = E.wet || 0, rain = E.rain || 0, storm = E.dust || 0, ground = p.air ? 0.15 : 1;
      const roadMix = samples.surface(fast, far * ground, wet), roofRain = rain * view.roof * (1 - cover);
      roar.level(roadMix * 0.42 * fast ** 1.1 * far * ground); roar.freq(110 + 150 * fast);
      surface.level(roadMix * 0.075 * fast ** 1.2 * far * ground * (1 - 0.4 * wet)); surface.freq(600 + 500 * fast);
      wind.level(0.17 * fast ** 2 * view.wind * gust); wind.freq(330 + 330 * fast);
      hiss.level(0.16 * wet * smooth(3, 45, v) * far * ground);
      rainAir.level(0.075 * rain * (1 - 0.75 * cover)); roofLevel(samples.rain(roofRain) * 0.5 * roofRain);
      dust.level(0.45 * storm * gust * (1 - 0.5 * cover)); dust.freq(290 + 130 * Math.sin(clock * 0.37)); whistle.level(1 * storm * Math.max(0, gust - 0.95)); whistle.freq(780 + 260 * Math.sin(clock * 0.53) + 90 * Math.sin(clock * 1.7));
      city.level((menu ? 0.2 : 0.09) * (1 - smooth(4, 30, v)));

      // ---- tyres sliding: the squeal rises with slip, water turns it into a hiss
      const slip = live && !p.air ? smooth(0.12, 0.8, Math.max(p.slip || 0, (p.brake > 0.95 && v > 12 ? 0.22 : 0))) * smooth(3, 12, speed) : 0, dry = 1 - 0.8 * wet, wob = 1 + 0.03 * Math.sin(clock * 31) + 0.02 * Math.sin(clock * 47);
      const held = live && !!p.handbrake;
      const lock = held && !p.air ? smooth(1, 11, speed) : 0;
      const lever = !live ? 0 : view === VIEWS.cockpit ? 1.1 : 0.86 * far;
      const rear = samples.handbrake(held, lever, lock * dry * far, fast);
      const tyreLevel = Math.max(slip, lock * (rear ? 0.68 : 1)) * dry * far;
      const squeal = samples.skid(slip, tyreLevel) * tyreLevel;
      squealA.level(4 * squeal); squealA.freq((600 + 330 * slip) * wob); squealB.level(3 * slip * squeal); squealB.freq((930 + 480 * slip) * wob); scrub.level(0.28 * Math.max(slip, lock) * far);
      scrape = Math.max(0, scrape - dt); const sc = scrape > 0 && live ? smooth(2, 40, speed) : 0;
      const grind = sc * samples.scrape(sc, scrapeSide, fast);
      grindA.level(2.4 * grind); grindB.level(1.4 * grind); grindA.freq(700 + 5 * v); if (sc) { grindA.pan(scrapeSide * 0.6); grindB.pan(scrapeSide * 0.6); }

      traffic(dt, drive || menu || st === 'finish'); metro(dt);     // replay moves its own copies of the cars, so the live ones are silent there
      if ((honk -= dt) < 0) { honk = 18 + Math.random() * 40; if (v < 12) for (const d of [0, 0.28]) horn(panned(Math.random() * 1.6 - 0.8, filter('lowpass', 700, 0.5, outside)), 350, 0.12, 0.018, d); }   // somewhere in the city
    },
  };
}
