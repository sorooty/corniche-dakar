// Synthesised instruments for the radio, and the noise and reverb buffers all audio modules share.
// Notes are short node chains or cached buffers, so playing costs almost no main-thread time.
import { rng } from './core.js';

export const hz = (m) => 440 * 2 ** ((m - 69) / 12);

const cache = new Map();
/** Cached mono buffer: fill(data, sampleRate, random). */
export function buffer(ac, key, seconds, fill) {
  const id = key + '@' + ac.sampleRate;
  if (!cache.has(id)) {
    const b = ac.createBuffer(1, Math.ceil(seconds * ac.sampleRate), ac.sampleRate);
    fill(b.getChannelData(0), ac.sampleRate, rng(key.length * 77 + key.charCodeAt(key.length - 1)));
    cache.set(id, b);
  }
  return cache.get(id);
}
/** Looping noise: 'white', 'pink' or 'brown'. The end is cross-faded into the start, so the loop has no click. */
export const noise = (ac, kind = 'white') => buffer(ac, 'noise-' + kind, 4, (d, sr, r) => {
  const F = 2048, raw = new Float32Array(d.length + F);
  let b0 = 0, b1 = 0, b2 = 0, br = 0;
  for (let i = 0; i < raw.length; i++) {
    const w = r() * 2 - 1;
    if (kind === 'white') raw[i] = w * 0.5;
    else if (kind === 'pink') { b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; raw[i] = (b0 + b1 + b2 + w * 0.1848) * 0.16; }
    else { br = 0.985 * br + w * 0.1; raw[i] = br; }
  }
  for (let i = 0; i < d.length; i++) { const t = Math.min(1, i / F); d[i] = i < F ? raw[i] * Math.sqrt(t) + raw[d.length + i] * Math.sqrt(1 - t) : raw[i]; }
});
/** Stereo reverb impulse: exponential tail that gets darker with time. */
export function impulse(ac, seconds, bright, pre = 0.012) {
  const sr = ac.sampleRate, b = ac.createBuffer(2, Math.ceil(sr * (seconds + pre)), sr), r = rng(5);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); let lp = 0;
    for (let i = Math.floor(pre * sr); i < d.length; i++) {
      const t = (i / sr - pre) / seconds, a = bright * (1 - 0.8 * t) + 0.03;
      lp += (r() * 2 - 1 - lp) * a; d[i] = lp * 10 ** (-3 * t) * Math.min(1, t * 60);
    }
  }
  return b;
}

/** Plays a buffer once. rate follows pitch; stopAt gives a soft damp. */
function shot(ac, out, buf, t, vel, rate = 1, stopAt = 0) {
  const s = ac.createBufferSource(), g = ac.createGain();
  s.buffer = buf; s.playbackRate.value = rate; g.gain.setValueAtTime(vel, t);
  s.connect(g).connect(out); s.start(t);
  if (stopAt) { g.gain.setTargetAtTime(0, stopAt, 0.09); s.stop(stopAt + 0.6); }
}
const env = (g, t, peak, attack, stop, release) => {
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.setValueAtTime(peak, Math.max(stop, t + attack)); g.gain.linearRampToValueAtTime(0, Math.max(stop, t + attack) + release);
};
const osc = (ac, type, f, t, end, cents = 0) => {
  const o = ac.createOscillator();
  if (typeof type === 'string') o.type = type; else o.setPeriodicWave(type);
  o.frequency.setValueAtTime(f, t); o.detune.setValueAtTime(cents, t); o.start(t); o.stop(end); return o;
};
const waves = new WeakMap();
function wave(ac, name) {
  let m = waves.get(ac); if (!m) waves.set(ac, m = {});
  if (!m[name]) {
    const amp = { warm: (k) => 1 / k ** 1.5, nay: (k) => [0, 1, 0.34, 0.2, 0.07, 0.045, 0.02][k] ?? 0, reed: (k) => 1 / k ** 1.15 }[name];
    const N = 20, re = new Float32Array(N), im = new Float32Array(N); for (let k = 1; k < N; k++) im[k] = amp(k);
    m[name] = ac.createPeriodicWave(re, im);
  }
  return m[name];
}

// ---------- plucked strings (Karplus-Strong) ----------
const STRINGS = {   // bright: pick noise low-pass, damp: loss per round trip, t60 at C3, pos: where the string is plucked
  oud: { bright: 0.42, damp: 0.42, t60: 2.6, pos: 0.13, detune: 5, gap: 0.007 },
  qanun: { bright: 0.75, damp: 0.24, t60: 4.6, pos: 0.09, detune: 4, gap: 0.004 },
  upright: { bright: 0.1, damp: 0.5, t60: 2.4, pos: 0.28, detune: 0, gap: 0 },
};
export function string(ac, kind, midi) {
  const o = STRINGS[kind], m = Math.round(midi), f = hz(m), sr = ac.sampleRate, N = Math.floor(sr / f - o.damp);
  const t60 = o.t60 * 2 ** ((48 - m) / 30);
  const buf = buffer(ac, `${kind}-${m}`, Math.min(3.2, t60 * 0.8), (d, _, r) => {
    const cut = 1 - Math.exp(-2 * Math.PI * Math.max(o.bright * 6000, f * 3) / sr), e = new Float32Array(N);
    let lp = 0, lp2 = 0, mean = 0;
    for (let i = 0; i < N; i++) { lp += (r() * 2 - 1 - lp) * cut; lp2 += (lp - lp2) * cut; e[i] = lp2; mean += lp2 / N; }
    const p = Math.max(1, Math.round(N * o.pos)), x = new Float32Array(N); let pk = 0;
    for (let i = 0; i < N; i++) { x[i] = e[i] - mean - (e[(i - p + N) % N] - mean); pk = Math.max(pk, Math.abs(x[i])); }
    const g = 10 ** (-3 * (N + o.damp) / sr / t60), a = g * (1 - o.damp), b = g * o.damp;
    for (let i = 0; i < d.length; i++) d[i] = (i < N ? x[i] / pk : 0) + (i >= N ? a * d[i - N] : 0) + (i > N ? b * d[i - N - 1] : 0);
    const A = 0.0015 * sr, Z = 0.2 * sr;
    for (let i = 0; i < A; i++) d[i] *= i / A;
    for (let i = 0; i < Z; i++) d[d.length - 1 - i] *= i / Z;
  });
  return { buf, rate: hz(midi) / (sr / (N + o.damp)), detune: o.detune, gap: o.gap };   // the loop is a whole number of samples: the rest of the pitch comes from the rate
}
const pluck = (kind, level) => (ac, out, t, midi, dur, vel) => {
  const s = string(ac, kind, midi), end = t + dur, v = vel * level;
  shot(ac, out, s.buf, t, v, s.rate, end);
  if (s.detune) shot(ac, out, s.buf, t + s.gap, v * 0.7, s.rate * 2 ** (s.detune / 1200), end);   // double course
};

// ---------- keys, pads, winds ----------
export const INST = {
  oud: pluck('oud', 0.5), qanun: pluck('qanun', 0.36), upright: pluck('upright', 0.9),
  /** Electric piano: FM with a short bell-like tine at the start. */
  ep(ac, out, t, midi, dur, vel) {
    const f = hz(midi), end = t + dur + 0.5, g = ac.createGain(), c = osc(ac, 'sine', f, t, end), m = osc(ac, 'sine', f, t, end, 2), mg = ac.createGain(), k = osc(ac, 'sine', f * 7, t, t + 0.4), kg = ac.createGain();
    mg.gain.setValueAtTime(f * (0.5 + 1.1 * vel), t); mg.gain.exponentialRampToValueAtTime(f * 0.12, t + 1.4);
    kg.gain.setValueAtTime(f * 0.45 * vel, t); kg.gain.exponentialRampToValueAtTime(1, t + 0.3);
    const v = vel * 0.2;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.005); g.gain.setTargetAtTime(v * 0.25, t + 0.01, 0.9); g.gain.setTargetAtTime(0, t + dur, 0.09);
    m.connect(mg).connect(c.frequency); k.connect(kg).connect(c.frequency); c.connect(g).connect(out);
  },
  /** Vibraphone: fundamental and the 4th harmonic of the bar. */
  vibes(ac, out, t, midi, dur, vel) {
    const f = hz(midi), end = t + Math.max(dur, 0.6) + 1.2;
    for (const [r, a, d] of [[1, 0.2, 0.75], [4, 0.045, 0.22], [10, 0.012, 0.05]]) {
      const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a * vel, t + 0.004); g.gain.setTargetAtTime(0, t + 0.006, d); if (r === 1) g.gain.setTargetAtTime(0, t + Math.max(dur, 0.6), 0.2);
      osc(ac, 'sine', f * r, t, r === 1 ? end : t + d * 6).connect(g).connect(out);
    }
  },
  pad(ac, out, t, midi, dur, vel) {
    const g = ac.createGain(), rel = Math.min(2.4, dur * 0.5), end = t + dur + rel; env(g, t, vel * 0.09, Math.min(1.6, dur * 0.4), t + dur, rel);
    for (const c of [-6, 5]) osc(ac, wave(ac, 'warm'), hz(midi), t, end, c).connect(g);
    g.connect(out);
  },
  /** Soft synth pluck with a closing filter. */
  synth(ac, out, t, midi, dur, vel) {
    const f = hz(midi), g = ac.createGain(), q = ac.createBiquadFilter(), end = t + dur + 0.6;
    q.type = 'lowpass'; q.Q.value = 0.8; q.frequency.setValueAtTime(Math.min(5200, f * 6), t); q.frequency.setTargetAtTime(f * 1.6, t, 0.16);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel * 0.2, t + 0.008); g.gain.setTargetAtTime(vel * 0.06, t + 0.01, 0.28); g.gain.setTargetAtTime(0, t + dur, 0.12);
    for (const c of [-5, 6]) osc(ac, 'sawtooth', f, t, end, c).connect(q);
    q.connect(g).connect(out);
  },
  bass(ac, out, t, midi, dur, vel) {
    const f = hz(midi), g = ac.createGain(), end = t + dur + 0.2; env(g, t, vel * 0.32, 0.012, t + dur, 0.12);
    osc(ac, 'sine', f, t, end).connect(g); const h = ac.createGain(); h.gain.value = 0.22; osc(ac, 'triangle', f * 2, t, end).connect(h).connect(g); g.connect(out);
  },
  /** Reed flute: slides into the note, vibrato comes late, some breath. */
  nay(ac, out, t, midi, dur, vel) {
    const f = hz(midi), end = t + dur + 0.5, g = ac.createGain(), o = osc(ac, wave(ac, 'nay'), f, t, end), v = osc(ac, 'sine', 4.8, t, end), vg = ac.createGain();
    env(g, t, vel * 0.17, Math.min(0.18, dur * 0.3), t + dur, 0.35);
    o.detune.setValueAtTime(-45, t); o.detune.linearRampToValueAtTime(0, t + 0.14);
    vg.gain.setValueAtTime(0, t + 0.3); vg.gain.linearRampToValueAtTime(dur > 1 ? 13 : 4, t + Math.max(0.6, dur * 0.7)); v.connect(vg).connect(o.detune);
    const n = ac.createBufferSource(), q = ac.createBiquadFilter(), ng = ac.createGain(); n.buffer = noise(ac, 'white'); n.loop = true; q.type = 'bandpass'; q.frequency.value = f * 2; q.Q.value = 2.5; ng.gain.value = 0.16;
    n.start(t, (midi % 7) * 0.5); n.stop(end); n.connect(q).connect(ng).connect(g); o.connect(g); g.connect(out);
  },
  strings(ac, out, t, midi, dur, vel) {
    const g = ac.createGain(), rel = Math.min(1.2, dur * 0.4), end = t + dur + rel; env(g, t, vel * 0.055, Math.min(0.7, dur * 0.3), t + dur, rel);
    for (const c of [-8, 7]) osc(ac, wave(ac, 'reed'), hz(midi), t, end, c).connect(g);
    g.connect(out);
  },
};

// ---------- drums: cached buffers ----------
const TAU = Math.PI * 2;
/** Drum skin: tone modes [hz, level, decay] with a pitch drop, plus noise low-passed by `soft`. */
const skin = (len, modes, drop, noiseLevel, noiseDecay, soft) => [len, (d, sr, r) => {
  const ph = modes.map(() => 0); let lp = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / sr; let y = 0;
    modes.forEach(([f, a, dec], k) => { ph[k] += (f * (1 + drop * Math.exp(-t / 0.028))) / sr; y += a * Math.sin(TAU * ph[k]) * Math.exp(-t / dec); });
    lp += (r() * 2 - 1 - lp) * soft;
    d[i] = (y + lp * noiseLevel * Math.exp(-t / noiseDecay)) * Math.min(1, t / 0.0012) * Math.min(1, (d.length - i) / (0.02 * sr));
  }
}];
/** High-passed noise with an attack and decay. */
const air = (len, attack, decay, hp, soft = 1) => [len, (d, sr, r) => {
  let lo = 0, y = 0; const a = 1 - Math.exp(-TAU * hp / sr);
  for (let i = 0; i < d.length; i++) { const t = i / sr, w = r() * 2 - 1; lo += (w - lo) * a; y += (w - lo - y) * soft; d[i] = y * Math.min(1, t / attack) * Math.exp(-Math.max(0, t - attack) / decay) * Math.min(1, (d.length - i) / (0.02 * sr)); }
}];
const metal = (len, freqs, decay, level) => [len, (d, sr, r) => {
  const p = freqs.map(() => r() * TAU);
  for (let i = 0; i < d.length; i++) { const t = i / sr; let y = 0; for (let k = 0; k < freqs.length; k++) y += Math.sin(p[k] + TAU * freqs[k] * t); d[i] = (y / freqs.length) * level * Math.min(1, t / 0.001) * Math.exp(-t / decay) * Math.min(1, (d.length - i) / (0.02 * sr)); }
}];
const DRUMS = {
  kick: skin(0.42, [[50, 0.9, 0.13]], 1.3, 0.12, 0.004, 0.15),
  rim: skin(0.12, [[420, 0.3, 0.02], [890, 0.22, 0.014]], 0, 0.25, 0.012, 0.3),
  snare: skin(0.32, [[185, 0.35, 0.05], [330, 0.15, 0.03]], 0.2, 0.5, 0.075, 0.35),
  shaker: air(0.12, 0.022, 0.022, 5200, 0.6),
  hat: air(0.1, 0.002, 0.022, 6500, 0.7),
  brush: air(0.3, 0.012, 0.06, 1500, 0.35),
  swish: air(0.75, 0.3, 0.14, 1300, 0.22),
  ride: metal(1.3, [2130, 2870, 3310, 4170, 5030, 5870, 6710], 0.32, 0.5),
  doum: skin(0.55, [[82, 0.85, 0.15], [150, 0.22, 0.07], [231, 0.08, 0.04]], 0.35, 0.18, 0.006, 0.2),
  tek: skin(0.16, [[395, 0.34, 0.035], [668, 0.28, 0.026], [1040, 0.16, 0.016]], 0.04, 0.45, 0.01, 0.55),
  ka: skin(0.12, [[455, 0.26, 0.022], [760, 0.2, 0.016]], 0.03, 0.4, 0.008, 0.4),
  riq: metal(0.3, [4620, 5380, 6110, 7240, 8350, 9120], 0.055, 0.7),
  frame: skin(1.0, [[64, 0.8, 0.26], [103, 0.2, 0.14]], 0.12, 0.12, 0.012, 0.06),
};
for (const [k, [len, fill]] of Object.entries(DRUMS)) INST[k] = (ac, out, t, _m, _d, vel) => shot(ac, out, buffer(ac, 'drum-' + k, len, fill), t, vel * 0.7);
/** Vinyl dust: a loop of rare small ticks. */
export const dust = (ac) => buffer(ac, 'dust', 7, (d, sr, r) => { for (let k = 0; k < 26; k++) { const a = Math.floor(r() * (d.length - 200)), v = 0.1 + 0.5 * r() ** 3, q = 0.86 + 0.1 * r(); let e = v; for (let i = 0; i < 90; i++) { d[a + i] += e * (i % 2 ? -1 : 1) * (0.4 + r() * 0.6); e *= q; } } });
