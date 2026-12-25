// Five invented radio stations. The music is composed in code, bar by bar: real chord progressions, two motifs per track that
// return, vary and resolve, and a song form. It is sparse on purpose (about 2-4 onsets per second).
import { rng } from './core.js';
import { INST, noise, impulse, dust } from './audio-instruments.js';

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const n = (s) => { const m = /^([A-G])([#b]?)(\d)$/.exec(s); return PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (+m[3] + 1); };
const mod = (a, b) => ((a % b) + b) % b;
const pick = (r, a) => a[Math.floor(r() * a.length)];

// Semitones above the tonic. Bayati has the real three-quarter tone second.
const SCALES = { hijaz: [0, 1, 4, 5, 7, 8, 10], nahawand: [0, 2, 3, 5, 7, 8, 10], bayati: [0, 1.5, 3, 5, 7, 8, 10], kurd: [0, 1, 3, 5, 7, 8, 10], ajam: [0, 2, 4, 5, 7, 9, 11] };

/** "D2: A3 D4 F#4" → bass, voicing and the melody scale over this chord (chord tones outside the scale replace their neighbour, e.g. the leading tone over a dominant). */
function chord(text, tonic, scale) {
  const [b, v] = text.split(':'), bass = n(b.trim()), notes = v.trim().split(/\s+/).map(n);
  const pcs = [...new Set([bass, ...notes].map((m) => mod(m - tonic, 12)))], sc = [...scale];
  for (const p of pcs) if (!sc.some((x) => mod(x, 12) === p)) {
    const k = [p - 1, p + 1].map((q) => sc.findIndex((x) => mod(x, 12) === mod(q, 12) && !pcs.includes(mod(x, 12)))).find((i) => i >= 0);
    if (k >= 0) sc[k] = sc[k] < p - 6 ? p - 12 : p;
  }
  return { bass, notes, pcs, sc };
}

// ---------- melody ----------
/** A motif: a rhythm cell over two bars, with an arch-shaped line that moves mostly by step. */
function motif(r, cells) {
  const cell = pick(r, cells); let deg = pick(r, [0, 2, 4, 4]);
  return cell.map(([beat, dur], i) => {
    if (i) { const up = r() < (i < cell.length / 2 ? 0.75 : 0.25) ? 1 : -1; deg += up * pick(r, [1, 1, 1, 1, 2, 0]); deg = Math.max(-2, Math.min(8, deg)); }
    return { beat, dur, deg };
  });
}
/** Four two-bar phrases per section: statement, short echo, contrast, cadence on the tonic. */
function phrase(T, k) {
  const { A, B } = T.motifs, p = k % 4;
  if (p === 0) return A;
  if (p === 1) return A.filter((x) => x.beat >= 4).map((x) => ({ ...x, deg: x.deg + 1 }));
  if (p === 2) return B;
  const head = A.filter((x) => x.beat < 3), last = head.at(-1).deg;
  return [...head, { beat: 3.5, dur: 0.5, deg: last > 2 ? 2 : 1 }, { beat: 4, dur: 3, deg: last > 5 ? 7 : 0 }];
}
/** Pitch of a scale degree over a chord. Notes on a strong beat, long ones and held clashes go to the nearest chord tone. */
function pitch(T, ch, { deg, beat, dur }) {
  const at = (d) => T.tonic + ch.sc[mod(d, 7)] + 12 * Math.floor(d / 7);
  const isIn = (m) => ch.pcs.includes(mod(m - T.tonic, 12)), rub = dur >= 1 && !isIn(at(deg)) && isIn(at(deg) - 1);   // a held note a semitone above a chord tone rubs
  if (beat % 2 === 0 || dur >= 1.5 || rub) for (const o of [0, -1, 1, -2, 2]) if (isIn(at(deg + o))) return at(deg + o);
  return at(deg);
}
/** Calls fn(midi, beat in bar, dur, index) for the melody notes of bar i of a section. */
function melody(T, sec, ch, fn, shift = 0) {
  const half = sec.k % 2;
  phrase(T, (sec.k >> 1)).forEach((x, i) => { if ((x.beat >= 4) === !!half) fn(pitch(T, ch, x) + shift, x.beat % 4, x.dur, i); });
}
const roll = (hit, inst, ch, beat, dur, vel, gap = 0.02) => ch.notes.forEach((m, i) => hit(inst, beat + i * gap, m, dur, vel * (1 - i * 0.04)));

// ---------- stations ----------
// strips: instrument → [gain, pan, reverb send, low-pass Hz, delay send]. form: [section, bars].
const STATIONS = [
  {
    name: 'Creek FM 88.2', trim: 0.87, swing: 0.07, dust: 0.05, hold: 1,
    form: [['intro', 4], ['A', 8], ['B', 8], ['A2', 8], ['break', 4], ['B', 8], ['A2', 8], ['outro', 2]],
    strips: { ep: [0.9, -0.15, 0.25, 2600], oud: [1, 0.18, 0.3, 5200], bass: [0.5, 0, 0], kick: [0.55, 0, 0.03, 2400], rim: [0.9, 0.1, 0.25, 4200], shaker: [0.7, -0.35, 0.1, 9000] },
    cells: [[[0.5, 0.5], [1, 1], [2, 0.5], [2.5, 1.5], [4.5, 0.5], [5, 0.5], [5.5, 2]], [[0, 1.5], [1.5, 0.5], [2, 2], [4.5, 0.5], [5, 1], [6, 2]], [[1, 0.5], [1.5, 0.5], [2, 1.5], [3.5, 0.5], [4, 2.5]]],
    tracks: [
      { title: 'Abra at Dusk', bpm: 74, tonic: 'D4', scale: 'hijaz', A: ['D2: F#3 A3 D4', 'Eb2: G3 Bb3 D4', 'C2: Eb3 G3 Bb3 D4', 'D2: F#3 A3 C4'], B: ['G2: Bb3 D4 A4', 'Eb2: G3 Bb3 D4', 'C2: G3 Bb3 Eb4', 'D2: F#3 C4 Eb4'] },
      { title: 'Spice Boat', bpm: 70, tonic: 'G3', scale: 'nahawand', A: ['G2: Bb3 D4 F4 A4', 'Eb2: G3 Bb3 D4 F4', 'C2: Eb3 G3 Bb3 D4', 'D2: F#3 A3 C4 Eb4'], B: ['Eb2: G3 Bb3 D4', 'F2: A3 C4 G4', 'C2: G3 Bb3 Eb4', 'D2: F#3 A3 C4'] },
      { title: 'Old Harbour Lights', bpm: 76, tonic: 'A3', scale: 'hijaz', A: ['A2: C#4 E4 A4', 'Bb2: D4 F4 A4', 'G2: Bb3 D4 F4', 'A2: C#4 E4 G4'], B: ['D2: F3 A3 D4 E4', 'Bb2: D4 F4 A4', 'G2: Bb3 D4 E4', 'A2: C#4 E4 G4 Bb4'] },
    ],
    bar(T, sec, ch, hit, r) {
      const beat = !['intro', 'break'].includes(sec.name), lead = sec.name !== 'intro';
      roll(hit, 'ep', ch, 0, 2.2, 0.62); if (sec.k % 2) roll(hit, 'ep', ch, 2.5, 1.2, 0.4);
      hit('bass', 0, ch.bass, 1.8, 0.8); if (beat) hit('bass', 2.5, sec.k % 4 === 3 ? ch.bass + 7 : ch.bass, 1.2, 0.6);
      if (beat) { hit('kick', 0, 0, 0, 0.9); hit('kick', 2.5, 0, 0, 0.6); hit('rim', 1, 0, 0, 0.55); hit('rim', 3, 0, 0, 0.65); }
      if (sec.name === 'B') for (const b of [0.5, 1.5, 3.5]) hit('shaker', b, 0, 0, 0.5 + r() * 0.2);
      if (lead) melody(T, sec, ch, (m, b, d, i) => {
        if (sec.name === 'A2' && i === 2) hit('oud', b - 0.12, m + 2 - (mod(m - T.tonic, 12) === 7 ? 1 : 0), 0.12, 0.35);   // grace note from above
        hit('oud', b, m, d + 0.8, 0.62 + r() * 0.2);
      });
      if (sec.name === 'break' && sec.k === 3) [0, 1, 2, 3].forEach((q) => hit('oud', 2.5 + q * 0.375, ch.notes[q % ch.notes.length] - 12 * (q > 2 ? 0 : 1) + (q > 2 ? 0 : 12), 1, 0.4));
    },
  },
  {
    name: 'Marina Nights 98.4', trim: 0.72, swing: 0.02, hold: 2, pump: true,
    form: [['intro', 4], ['A', 8], ['B', 16], ['A', 8], ['break', 8], ['B', 16], ['outro', 2]],
    strips: { pad: [0.72, 0, 0.35, 1500], bass: [0.72, 0, 0], synth: [0.85, 0.15, 0.3, 4200, 0.4], ep: [1, -0.2, 0.35, 3000, 0.25], kick: [0.7, 0, 0], snare: [0.85, 0, 0.45, 5000], hat: [0.55, 0.3, 0.1] },
    cells: [[[0, 1.5], [1.5, 1.5], [3, 1], [4, 3]], [[0.5, 1], [1.5, 0.5], [2, 2], [5.5, 0.5], [6, 2]], [[0, 0.5], [1.5, 0.5], [3, 1], [4.5, 0.5], [6, 2]]],
    tracks: [
      { title: 'Neon Dhow', bpm: 98, tonic: 'A4', scale: 'nahawand', A: ['A1: G3 C4 E4 B4', 'F1: A3 C4 E4 G4', 'C2: G3 B3 E4', 'G1: B3 D4 G4'], B: ['D2: F3 C4 E4 A4', 'E2: G3 B3 D4', 'F1: A3 C4 E4', 'G1: C4 D4 G4'] },
      { title: 'After Midnight, Windows Down', bpm: 94, tonic: 'F4', scale: 'nahawand', A: ['F1: Ab3 C4 Eb4 G4', 'Db2: F3 C4 Eb4 Ab4', 'Ab1: G3 C4 Eb4', 'Eb2: G3 Bb3 F4'], B: ['Bb1: Db4 F4 Ab4 C4', 'C2: Bb3 Eb4 G4', 'Db2: F3 Ab3 C4', 'Eb2: Ab3 Bb3 Eb4'] },
      { title: 'Mirror Towers', bpm: 102, tonic: 'E4', scale: 'nahawand', A: ['E2: G3 B3 D4 F#4', 'C2: G3 B3 E4', 'G1: B3 D4 A4', 'D2: A3 D4 F#4'], B: ['A1: G3 C4 E4 B4', 'B1: A3 D4 F#4', 'C2: B3 D4 E4 G4', 'D2: A3 D4 G4'] },
    ],
    bar(T, sec, ch, hit) {
      const beat = !['intro', 'break'].includes(sec.name), top = [...ch.notes].sort((a, b) => a - b);
      if (sec.k % 2 === 0) ch.notes.forEach((m) => hit('pad', 0, m, 7.6, 0.8));
      hit('bass', 0, ch.bass, 1.2, 0.85); if (beat) hit('bass', 1.5, ch.bass, 0.9, 0.7); if (beat && sec.k % 2) hit('bass', 3.5, ch.bass + 12, 0.4, 0.45);
      if (beat) { hit('kick', 0, 0, 0, 0.9); hit('kick', 2, 0, 0, 0.85); hit('snare', 1, 0, 0, 0.6); hit('snare', 3, 0, 0, 0.65); }
      if (sec.name === 'B') { hit('hat', 1.5, 0, 0, 0.6); hit('hat', 3.5, 0, 0, 0.7); }
      if (sec.name === 'B') melody(T, sec, ch, (m, b, d) => hit('synth', b, m, d, 0.72));
      else (sec.k % 2 ? [0.5, 2] : [0, 1.5, 3]).forEach((b, i) => hit('ep', b, top[(i + sec.k) % top.length] + 12, 1, 0.45));   // the delay fills the gaps
    },
  },
  {
    name: 'Dune Radio', trim: 0.62, swing: 0, hold: 2,
    form: [['intro', 4], ['A', 8], ['B', 8], ['A', 8], ['break', 4], ['B', 8], ['outro', 2]],
    strips: { pad: [0.8, 0, 0.5, 1100], nay: [1.1, 0.1, 0.65, 4200, 0.2], oud: [1.2, -0.25, 0.5, 3200], frame: [0.7, 0, 0.35], bass: [0.45, 0, 0.1] },
    cells: [[[0, 2], [2, 1], [3, 1], [4, 3.5]], [[0.5, 0.5], [1, 2.5], [3.5, 0.5], [4, 3.5]], [[0, 3], [3, 0.5], [3.5, 0.5], [4, 3]]],
    tracks: [
      { title: 'Liwa by Starlight', bpm: 58, tonic: 'D4', scale: 'bayati', A: ['D2: A3 D4 F4', 'Bb1: F3 Bb3 D4', 'G1: G3 Bb3 D4', 'C2: G3 C4 F4'], B: ['F2: F3 A3 C4', 'G1: G3 Bb3 D4', 'Bb1: F3 Bb3 D4', 'D2: A3 D4'] },
      { title: 'The Long Empty Quarter', bpm: 55, tonic: 'E4', scale: 'kurd', A: ['E2: G3 B3 E4', 'F2: A3 C4 E4', 'D2: F3 A3 C4', 'E2: G3 B3 E4'], B: ['C2: G3 C4 E4', 'A1: E3 A3 C4', 'F2: A3 C4 E4', 'E2: A3 B3 E4'] },
      { title: 'Wind on the Crest', bpm: 60, tonic: 'G4', scale: 'nahawand', A: ['G2: G3 Bb3 D4', 'Eb2: G3 Bb3 Eb4', 'C2: G3 C4 Eb4', 'D2: G3 A3 D4'], B: ['Eb2: G3 Bb3 D4', 'F2: A3 C4 F4', 'C2: G3 Bb3 Eb4', 'D2: F#3 A3 D4'] },
    ],
    bar(T, sec, ch, hit) {
      if (sec.k % 2 === 0) { ch.notes.forEach((m) => hit('pad', 0, m, 7.4, 0.8)); hit('bass', 0, ch.bass, 7, 0.6); }
      if (sec.name === 'B') { hit('frame', 0, 0, 0, 0.7); hit('frame', 2.5, 0, 0, 0.4); }
      if (sec.name === 'A' || sec.name === 'B') melody(T, sec, ch, (m, b, d) => hit('nay', b, m, d * 0.94, 0.75));
      const low = [ch.bass + 12, ch.notes[0], ch.notes[1]];
      if (sec.name !== 'A' || sec.k % 4 === 3) (sec.k % 2 ? [[1, 1], [3, 2]] : [[2, 0], [3, 1]]).forEach(([b, i]) => hit('oud', b, low[i], 3, 0.5));
    },
  },
  {
    name: 'Souk Classics', trim: 1.18, swing: 0, hold: 1,
    form: [['intro', 4], ['A', 8], ['B', 8], ['A', 8], ['break', 4], ['B', 8], ['A', 8], ['B', 8], ['outro', 2]],
    strips: { qanun: [1.1, 0.2, 0.35, 7000], oud: [0.75, -0.25, 0.25, 4500], strings: [0.75, 0, 0.45, 2200], bass: [0.35, 0, 0], doum: [0.5, 0, 0.12], tek: [0.75, 0.12, 0.2, 6000], ka: [0.6, -0.12, 0.2, 5000], riq: [0.32, 0.4, 0.2, 9000] },
    cells: [[[0, 1], [1, 0.5], [1.5, 0.5], [2, 1.5], [4, 1], [5, 0.5], [5.5, 0.5], [6, 1.5]], [[0.5, 0.5], [1, 0.5], [1.5, 0.5], [2, 2], [4.5, 0.5], [5, 1], [6, 2]], [[0, 1.5], [1.5, 0.5], [2, 1], [3, 1], [4, 2.5]]],
    tracks: [
      { title: 'Gold Souk Gate', bpm: 86, tonic: 'D4', scale: 'hijaz', beat: 'khaleeji', A: ['D2: A3 D4 F#4', 'D2: A3 D4 F#4', 'Eb2: Bb3 Eb4 G4', 'D2: A3 D4 F#4'], B: ['G2: Bb3 D4 G4', 'C2: G3 C4 Eb4', 'Eb2: Bb3 Eb4 G4', 'D2: A3 D4 F#4'] },
      { title: 'Saffron and Cardamom', bpm: 82, tonic: 'C4', scale: 'nahawand', beat: 'maqsum', A: ['C2: G3 C4 Eb4', 'F2: Ab3 C4 F4', 'G2: G3 B3 D4', 'C2: G3 C4 Eb4'], B: ['Eb2: G3 Bb3 Eb4', 'Ab2: Ab3 C4 Eb4', 'F2: Ab3 C4 F4', 'G2: G3 B3 D4'] },
      { title: 'Weavers Lane', bpm: 90, tonic: 'F4', scale: 'ajam', beat: 'khaleeji', A: ['F2: A3 C4 F4', 'Bb2: Bb3 D4 F4', 'C2: G3 C4 E4', 'F2: A3 C4 F4'], B: ['D2: A3 D4 F4', 'Bb2: Bb3 D4 F4', 'G2: Bb3 D4 G4', 'C2: G3 C4 E4'] },
    ],
    bar(T, sec, ch, hit, r) {
      const beat = !['intro', 'break'].includes(sec.name), full = sec.name === 'B';
      // khaleeji: doum doum tek as 3+3+2, twice per bar. maqsum: D T . T D . T .
      const P = T.beat === 'khaleeji' ? [['doum', 0], ['doum', 0.75], ['tek', 1.5], ['doum', 2], ['tek', 3.5]] : [['doum', 0], ['tek', 0.5], ['tek', 1.5], ['doum', 2], ['tek', 3]];
      if (beat) { P.forEach(([d, b]) => hit(d, b, 0, 0, b === 0 ? 0.85 : 0.62)); if (full) for (const b of [1, 3]) hit('riq', b, 0, 0, 0.6); if (full && sec.k % 4 === 3) hit('ka', 3.75, 0, 0, 0.5); }
      else hit('doum', 0, 0, 0, 0.6);
      ch.notes.slice(0, 2).forEach((m) => hit('strings', 0, m, 3.9, full ? 0.8 : 0.6));
      hit('bass', 0, ch.bass, 1.6, 0.75); if (beat) hit('bass', 2, ch.bass, 1.4, 0.6);
      if (sec.name === 'intro') return ch.notes.forEach((m, i) => hit('qanun', 1 + i * 0.5, m, 3, 0.55));
      if (sec.name === 'break') return melody(T, sec, ch, (m, b, d) => hit('oud', b, m, d + 0.7, 0.7), T.tonic > 62 ? -12 : 0);
      const answer = (sec.k >> 1) % 4 === 1;           // the oud answers the qanun
      melody(T, sec, ch, (m, b, d) => {
        if (answer) return hit('oud', b, m, d + 0.6, 0.75);
        hit('qanun', b, m, d + 1, 0.7 + r() * 0.15);
        if (d >= 2.5) for (let q = 1; q < 6; q++) hit('qanun', b + 1 + q * 0.125, m, 0.6, 0.16 + 0.05 * Math.sin(q));   // quiet tremolo on the held last note
      }, T.tonic < 65 ? 12 : 0);
    },
  },
  {
    name: 'Sky 1 Jazz', trim: 1.05, swing: 0.15, hold: 1,
    form: [['intro', 4], ['A', 8], ['B', 8], ['A2', 8], ['B', 8], ['break', 4], ['A2', 8], ['outro', 2]],
    strips: { ep: [1.05, -0.2, 0.25, 3200], vibes: [1.1, 0.25, 0.35, 6000], upright: [0.5, 0, 0.06, 1500], swish: [0.42, 0.15, 0.12], brush: [0.6, 0.1, 0.15], ride: [0.3, 0.4, 0.2, 8000] },
    cells: [[[0.5, 0.5], [1, 1.5], [2.5, 0.5], [3, 1], [5.5, 0.5], [6, 2]], [[1.5, 0.5], [2, 0.5], [2.5, 1.5], [4.5, 0.5], [5, 0.5], [5.5, 2]], [[0, 2], [2.5, 0.5], [3, 1], [4, 2.5]]],
    tracks: [
      { title: 'Last Table by the Window', bpm: 68, tonic: 'C5', scale: 'ajam', home: 2, A: ['D2: F3 A3 C4 E4', 'G1: F3 A3 B3 E4', 'C2: E3 G3 B3 D4', 'A1: G3 C#4 F4'], B: ['F2: E3 A3 C4 G4', 'Bb1: Ab3 C4 D4 G4', 'E2: G3 B3 D4', 'A1: G3 Bb3 C#4 E4'] },
      { title: 'Blue Hour, 48th Floor', bpm: 72, tonic: 'Eb4', scale: 'ajam', home: 2, A: ['F2: Ab3 C4 Eb4 G4', 'Bb1: Ab3 C4 D4 G4', 'Eb2: G3 Bb3 D4 F4', 'C2: Bb3 E4 Ab4'], B: ['Ab1: G3 C4 Eb4', 'Db2: F3 B3 Eb4 Bb4', 'G1: F3 Bb3 D4', 'C2: E3 Bb3 Db4 G4'] },
      { title: 'Slow Elevator', bpm: 64, tonic: 'G4', scale: 'nahawand', home: 2, A: ['A1: G3 C4 Eb4', 'D2: F#3 C4 Eb4', 'G1: F3 Bb3 D4 A4', 'G1: F3 B3 D4 Ab4'], B: ['C2: Eb3 G3 Bb3 D4', 'F1: Eb3 A3 D4', 'Bb1: D3 F3 A3 C4', 'Eb2: D3 G3 Bb3'] },
    ],
    bar(T, sec, ch, hit, r, next) {
      const quiet = ['intro', 'break'].includes(sec.name);
      hit('upright', 0, ch.bass + 12 * (ch.bass < 33), 1.9, 0.8);
      hit('upright', 2, ch.bass + 12 * (ch.bass < 33) + (ch.pcs.includes(mod(ch.bass - T.tonic + 6, 12)) && !ch.pcs.includes(mod(ch.bass - T.tonic + 7, 12)) ? 6 : 7) - (ch.bass > 38 ? 12 : 0), 1.6, 0.62);
      if (sec.k % 2 && !quiet) hit('upright', 3.5, next.bass + 12 * (next.bass < 33) + 1, 0.45, 0.45);   // chromatic approach to the next root
      roll(hit, 'ep', ch, sec.k % 2 ? 0.5 : 0, 2.6, 0.5, 0.015); if (sec.k % 4 === 2) roll(hit, 'ep', ch, 3.5, 0.6, 0.34, 0.01);
      if (!quiet) { hit('swish', 0.9, 0, 0, 0.6); hit('swish', 2.9, 0, 0, 0.7); hit('brush', 1, 0, 0, 0.4); hit('brush', 3, 0, 0, 0.5); }
      if (sec.name === 'B') { hit('ride', 0, 0, 0, 0.6); hit('ride', 2, 0, 0, 0.6); }
      if (sec.name === 'A2' || sec.name === 'break') melody(T, sec, ch, (m, b, d) => hit('ep', b, m + (T.tonic > 65 ? 0 : 12), d, 0.62));
      else if (!quiet) melody(T, sec, ch, (m, b, d) => hit('vibes', b, m + (T.tonic > 65 ? 0 : 12), d + 0.4, 0.62 + r() * 0.15));
    },
  },
];
export const STATION_NAMES = [...STATIONS.map((s) => s.name), 'Radio off'];

/** Turns a track description into something the scheduler can play. `take` changes the melody when a track comes back. */
function compose(st, idx, take) {
  const src = st.tracks[idx], tonic = n(src.tonic), scale = SCALES[src.scale], r = rng(1000 * (STATIONS.indexOf(st) + 1) + idx * 31 + take * 7 + 3);
  const bars = []; for (const [name, len] of st.form) for (let k = 0; k < len; k++) bars.push({ name, k, len });
  const cs = (a) => a.map((c) => chord(c, tonic, scale));
  const T = { ...src, tonic, bars, A: cs(src.A), B: cs(src.B), beatLen: 60 / src.bpm, seed: idx * 101 + take };
  T.motifs = { A: motif(r, st.cells), B: motif(r, st.cells) };
  T.chordAt = (i) => { const s = bars[Math.min(i, bars.length - 1)]; if (s.name === 'outro') return s.k === s.len - 1 ? T.A[src.home ?? 0] : T.A[Math.max(0, (src.home ?? 0) - 1)]; const P = s.name === 'B' ? T.B : T.A; return P[Math.floor(s.k / st.hold) % P.length]; };
  return T;
}

/**
 * ac may be an OfflineAudioContext (tools/test-audio.mjs). onTrack({station,name,title}) is called when a track starts.
 * Call pump() often: it writes whole bars ahead of time, so slow frames do not disturb the music.
 */
export function createRadio(ac, out, onTrack, onHit) {
  const reverb = ac.createConvolver(); reverb.buffer = impulse(ac, 2.3, 0.35, 0.02); reverb.connect(out);
  let chan = null, st = null, index = -1, T = null, bar = 0, time = 0, order = 0, plays = 0;

  function open(s) {
    const c = { fade: ac.createGain(), pump: ac.createGain(), send: ac.createGain(), delay: ac.createDelay(2), strips: {}, loops: [] };
    c.fade.gain.value = s.trim; c.fade.connect(out); c.pump.connect(c.fade);
    c.send.gain.value = s.trim; c.send.connect(reverb);
    const fb = ac.createGain(), lp = ac.createBiquadFilter(); fb.gain.value = 0.38; lp.frequency.value = 2200; c.delay.connect(lp).connect(fb).connect(c.delay); lp.connect(c.fade); lp.connect(c.send);
    for (const [k, [g, pan, rev, cut, del]] of Object.entries(s.strips)) {
      const i = ac.createGain(), p = ac.createStereoPanner(); i.gain.value = g; p.pan.value = pan;
      let node = i; if (cut) { const f = ac.createBiquadFilter(); f.frequency.value = cut; f.Q.value = 0.4; node = i.connect(f); }
      node.connect(p).connect(s.pump && (k === 'pad' || k === 'bass') ? c.pump : c.fade);
      if (rev) { const g2 = ac.createGain(); g2.gain.value = rev; p.connect(g2).connect(c.send); }
      if (del) { const g3 = ac.createGain(); g3.gain.value = del; p.connect(g3).connect(c.delay); }
      c.strips[k] = i;
    }
    if (s.dust) { const b = ac.createBufferSource(), g = ac.createGain(); b.buffer = dust(ac); b.loop = true; g.gain.value = s.dust; b.connect(g).connect(c.fade); b.start(); c.loops.push(b); }
    return c;
  }
  function close(c) {
    const t = ac.currentTime;
    for (const g of [c.fade.gain, c.send.gain]) { g.cancelScheduledValues(t); g.setTargetAtTime(0, t, 0.08); }
    setTimeout(() => { c.loops.forEach((l) => l.stop()); c.fade.disconnect(); c.send.disconnect(); }, 900);
  }
  function tuning(t) {   // short sweep between stations
    const s = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain(), w = ac.createOscillator(), wg = ac.createGain();
    s.buffer = noise(ac, 'white'); q.type = 'bandpass'; q.Q.value = 1.6; q.frequency.setValueAtTime(900, t); q.frequency.exponentialRampToValueAtTime(3200, t + 0.2); q.frequency.exponentialRampToValueAtTime(1400, t + 0.5);
    for (const [p, v] of [[g, 0.11], [wg, 0.012]]) { p.gain.setValueAtTime(0, t); p.gain.linearRampToValueAtTime(v, t + 0.04); p.gain.setValueAtTime(v, t + 0.3); p.gain.linearRampToValueAtTime(0, t + 0.55); }
    w.frequency.setValueAtTime(2100, t); w.frequency.exponentialRampToValueAtTime(420, t + 0.4);
    s.connect(q).connect(g).connect(out); w.connect(wg).connect(out); s.start(t); w.start(t); s.stop(t + 0.6); w.stop(t + 0.6);
  }
  function load(k) { T = compose(st, k % st.tracks.length, Math.floor(plays / st.tracks.length)); order = k; plays++; }

  function writeBar() {
    const sec = T.bars[bar], ch = T.chordAt(bar), last = bar === T.bars.length - 1, r = rng(T.seed * 997 + bar), at = (b) => time + (b + (Math.abs((b % 1) - 0.5) < 0.01 ? st.swing : 0)) * T.beatLen;
    const hit = (k, b, midi, dur, vel) => {
      const t = Math.max(ac.currentTime, at(b) + (midi ? (r() - 0.5) * 0.012 : 0));
      INST[k](ac, chan.strips[k], t, midi, dur * T.beatLen, vel); onHit?.({ t, k, midi, dur, chord: ch.pcs.map((p) => (p + T.tonic) % 12) });
    };
    if (bar === 0) { chan.fade.gain.cancelScheduledValues(time); chan.fade.gain.setValueAtTime(0.0001, time); chan.fade.gain.linearRampToValueAtTime(st.trim, time + 1.2); }
    const lead = st.strips.oud ? 'oud' : 'ep';
    if (last) {          // home chord, left to ring
      hit(st.strips.bass ? 'bass' : 'upright', 0, ch.bass, 4, 0.7);
      ch.notes.forEach((m, i) => hit(st.strips.pad ? 'pad' : st.strips.ep ? 'ep' : 'strings', st.strips.pad ? 0 : i * 0.06, m, 5, 0.6));
      hit(lead, 0.5, T.tonic + (T.tonic < 60 ? 12 : 0), 5, 0.5);
      chan.fade.gain.setValueAtTime(st.trim, time + 3 * T.beatLen); chan.fade.gain.linearRampToValueAtTime(0.0001, time + 7 * T.beatLen);
    } else st.bar(T, sec, ch, hit, r, T.chordAt(bar + 1));
    if (st.pump && !last && !['intro', 'break'].includes(sec.name)) for (const b of [0, 2]) { const g = chan.pump.gain, t = at(b); g.setValueAtTime(1, Math.max(0, t - 0.001)); g.linearRampToValueAtTime(0.62, t + 0.02); g.linearRampToValueAtTime(1, t + 0.34); }
  }
  return {
    get index() { return index; },
    get title() { return T?.title ?? ''; },
    get duration() { return T ? T.bars.length * 4 * T.beatLen + 4 : 0; },
    /** Switches station (5 = off). track: which song to start with; fromTop plays its intro. */
    tune(i, { track = Math.floor(Math.random() * 3), fromTop = false, sweep = true } = {}) {
      if (i === index) return;
      if (chan) close(chan);
      if (sweep) tuning(ac.currentTime + 0.02);
      index = i; st = STATIONS[i] ?? null; chan = null; T = null; plays = 0;
      if (!st) return onTrack?.({ station: i, name: STATION_NAMES[i] ?? 'Radio off', title: '' });
      chan = open(st); load(track); time = ac.currentTime + (sweep ? 0.45 : 0.05); bar = fromTop ? 0 : st.form[0][1];   // tuning in lands inside the song
      onTrack?.({ station: i, name: st.name, title: T.title });
    },
    pump(ahead = 1.5) {
      while (T && time < ac.currentTime + ahead) {
        if (time < ac.currentTime) time = ac.currentTime + 0.05;   // after a long stall: carry on, never a burst of late notes
        writeBar(); time += 4 * T.beatLen; bar++;
        if (bar >= T.bars.length) { time += 3.5 * T.beatLen; bar = 0; load(order + 1); const e = { station: index, name: st.name, title: T.title }, c = chan; setTimeout(() => { if (chan === c) onTrack?.(e); }, Math.max(0, (time - ac.currentTime) * 1000)); }
      }
    },
  };
}
