// AudioWorklet: a flat-six with two exhaust banks. Each combustion is a pressure pulse sent into a resonating pipe, so the
// harmonics follow the firing order while the pipe resonances stay fixed, as in a real car.
// Output 0 = exhaust (stereo), output 1 = intake (mono).
const TAU = Math.PI * 2, REDLINE = 8800, IDLE = 950;
const CYL = [1.06, 0.95, 1.0, 1.08, 0.91, 1.0];   // no two cylinders are equal: this gives the half-order growl

class EngineProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'rpm', defaultValue: 0.1, minValue: 0, maxValue: 1.3, automationRate: 'k-rate' },
      { name: 'load', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'pitch', defaultValue: 1, minValue: 0.5, maxValue: 2, automationRate: 'k-rate' },   // Doppler in replay
    ];
  }
  constructor() {
    super();
    this.phase = 0; this.rpm = 0.1; this.load = 0; this.heat = 0; this.cut = 0; this.flare = 0; this.limit = 0; this.limitT = 0; this.reignite = false;
    this.seed = 1234567;
    this.banks = [0.0036, 0.0039].map((d) => ({ buf: new Float32Array(1024), n: Math.round(d * sampleRate), w: 0, lp: 0, k: -1, amp: 0, pop: 0, nz: 0, dcx: 0, dcy: 0, l1: 0, l2: 0, b1: 0, b2: 0 }));
    this.i1 = 0; this.i2 = 0;
    this.port.onmessage = ({ data }) => { if (data > 0) { this.cut = 0.065; this.reignite = true; } else this.flare = 1; };   // +1 shift up, -1 shift down
  }
  rand() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0; return this.seed / 2147483648; }
  process(_, outputs, params) {
    const [ex, it] = outputs, L = ex[0], R = ex[1] ?? ex[0], I = it[0], n = L.length, dt = 1 / sampleRate, block = n * dt;
    const rpmT = params.rpm[0], loadT = params.load[0], pitch = params.pitch[0];
    const kR = 1 - Math.exp(-dt / 0.03), kL = 1 - Math.exp(-dt / 0.035);
    // Rev limiter: stutters for a moment only, so a long run at top speed does not become a machine gun.
    const top = rpmT > 0.985 && loadT > 0.5;
    this.limitT = top ? this.limitT + block : Math.max(0, this.limitT - block * 3);
    this.limit = (this.limit + block) % 0.062;
    const limited = top && this.limitT > 0.05 && this.limitT < 1.3 && this.limit < 0.026;
    this.cut = Math.max(0, this.cut - block);
    this.flare *= Math.exp(-block / 0.13);
    const dead = limited || this.cut > 0;
    const hot = loadT * rpmT;
    this.heat += (hot - this.heat) * (1 - Math.exp(-block / (hot > this.heat ? 1.0 : 0.75)));

    const load0 = Math.max(this.load, this.flare * 0.7), rev = this.rpm + this.flare * 0.07;
    const revs = Math.max(IDLE, rev * REDLINE) * pitch, bankHz = (revs / 60) * 1.5;
    const w = Math.min(0.24, Math.max(0.02, 0.00082 * bankHz)), inc = revs / 120 / sampleRate;
    const fLow = TAU * Math.min(0.12, (700 + 2000 * rev + 2800 * load0 * (0.35 + 0.65 * rev)) * pitch / sampleRate);   // opens with throttle and revs
    const fBand = TAU * 1080 * pitch / sampleRate, drive = 0.8 + 0.9 * load0, howl = 0.55 * rev * rev * (0.3 + 0.7 * load0);
    const fIn = TAU * 330 * pitch / sampleRate, inGain = load0 * load0 * (0.35 + 0.65 * rev);
    const popP = (1 - Math.min(1, load0 * 2.5)) * (rev > 0.33 ? 1 : 0) * this.heat * 0.035;

    for (let i = 0; i < n; i++) {
      this.rpm += (rpmT - this.rpm) * kR; this.load += (loadT - this.load) * kL;
      this.phase += inc; if (this.phase >= 1) this.phase -= 1;
      for (let b = 0; b < 2; b++) {
        const s = this.banks[b];
        let u = this.phase * 3 + b * 0.5; if (u >= 3) u -= 3;
        const k = u | 0; u -= k;
        if (k !== s.k) {
          s.k = k;
          const uneven = 1 + (CYL[k * 2 + b] - 1) * (2.4 - 0.9 * load0);
          s.amp = dead ? 0.05 : uneven * (1 + 0.09 * this.rand()) * (0.5 + 0.5 * load0);
          if (!dead && this.reignite) { this.reignite = false; s.pop = 0.7 * this.heat; }
          if (Math.abs(this.rand()) < popP) s.pop = (0.5 + Math.abs(this.rand())) * this.heat;
        }
        const x = u / w, pulse = s.amp * x * Math.exp(1 - x) * (1 - u);
        s.nz += (this.rand() - s.nz) * 0.45;
        s.pop *= 0.9915;
        let inp = pulse * (1 + 0.35 * s.nz) + s.pop * (0.9 * s.nz + 0.5);
        // Pipe: the open end reflects with inverted sign, high frequencies are lost on the way.
        const back = s.buf[(s.w - s.n) & 1023];
        s.lp += (back - s.lp) * 0.42;
        inp -= 0.56 * s.lp;
        s.buf[s.w] = inp; s.w = (s.w + 1) & 1023;
        s.dcy = 0.9955 * (s.dcy + inp - s.dcx); s.dcx = inp;
        // Two state-variable filters: muffler low-pass and the flat-six "howl" band.
        const h = s.dcy - s.l2 - 1.25 * s.l1; s.l1 += fLow * h; s.l2 += fLow * s.l1;
        const hb = s.dcy - s.b2 - 0.7 * s.b1; s.b1 += fBand * hb; s.b2 += fBand * s.b1;
        s.out = Math.tanh((s.l2 + s.b1 * howl + s.pop * s.nz * 1.6) * drive);   // crackle leaves the pipe unmuffled
      }
      // Leave headroom for the intake when both exhaust banks peak together.
      const a = 0.85 * this.banks[0].out, c = 0.85 * this.banks[1].out;
      L[i] = 0.68 * a + 0.26 * c; R[i] = 0.46 * a + 0.48 * c;   // unequal banks keep the 1.5-order exhaust growl
      const p = this.phase * TAU;
      const suck = (Math.sin(p * 6) * 0.6 + Math.sin(p * 3) * 0.5 + Math.sin(p * 12) * 0.22 + this.banks[0].nz * 0.7 * (1 + Math.sin(p * 6))) * inGain * (dead ? 0.3 : 1);
      const hi = suck - this.i2 - 0.8 * this.i1; this.i1 += fIn * hi; this.i2 += fIn * this.i1;
      I[i] = 0.85 * (this.i1 * 0.7 + suck * 0.12);
    }
    return true;
  }
}
registerProcessor('flat-six', EngineProcessor);
