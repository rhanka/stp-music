// "Redline District" - original drum and bass loop, 168 BPM, F minor, 28 bars = exactly 40 s.
// Everything is written into circular buffers (tails wrap to the start), so the file loops seamlessly.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SR = 44100, N = SR * 40, STEP = 3937.5, BAR = STEP * 16; // 28 bars * 16 steps * 3937.5 = N
const TAU = Math.PI * 2;
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const at = (bar, step = 0) => Math.round(bar * BAR + step * STEP);
let seed = 0x5eed1e55;
const rnd = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const noise = () => rnd() * 2 - 1;

// ---------- DSP blocks ----------
const stereo = (n = N) => [new Float32Array(n), new Float32Array(n)];
const bus = { kick: stereo(), snare: stereo(), hats: stereo(), sub: stereo(), mid: stereo(), lead: stereo(), pad: stereo(), arp: stereo(), fx: stereo() };
const sendVerb = stereo(), sendDelay = stereo();

function add(b, pos, l, r, verb = 0, delay = 0) {
  const i = ((pos % N) + N) % N;
  b[0][i] += l; b[1][i] += r;
  if (verb) { sendVerb[0][i] += l * verb; sendVerb[1][i] += r * verb; }
  if (delay) { sendDelay[0][i] += l * delay; sendDelay[1][i] += r * delay; }
}
class SVF { // zero-delay state variable filter
  constructor(sr = SR) { this.sr = sr; this.a = 0; this.b = 0; this.lp = this.bp = this.hp = 0; this.set(1000, 0.7); }
  set(f, q) {
    this.g = Math.tan(Math.PI * clamp(f, 15, this.sr * 0.45) / this.sr); this.k = 1 / q;
    this.a1 = 1 / (1 + this.g * (this.g + this.k));
  }
  run(x) {
    const v3 = x - this.b, v1 = this.a1 * (this.a + this.g * v3), v2 = this.b + this.g * v1;
    this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b;
    this.lp = v2; this.bp = v1 * this.k; this.hp = x - this.k * v1 - v2;
    return v2;
  }
}
class Saw { // band-limited (polyBLEP)
  constructor(p = rnd()) { this.p = p; }
  run(dt) {
    let p = this.p + dt; if (p >= 1) p -= 1; this.p = p;
    let y = 2 * p - 1;
    if (p < dt) { const t = p / dt; y -= t + t - t * t - 1; }
    else if (p > 1 - dt) { const t = (p - 1) / dt; y -= t * t + t + t + 1; }
    return y;
  }
}
const inOut = (i, n, a, r) => Math.min(1, i / a, (n - i) / r);
function filterBus(b, mode, freq, q = 0.707) { // two passes so the state is periodic
  for (const ch of b) {
    const f = new SVF(); f.set(freq, q);
    for (let i = N - SR; i < N; i++) f.run(ch[i]);
    for (let i = 0; i < N; i++) { f.run(ch[i]); ch[i] = f[mode]; }
  }
}

// ---------- harmony and hook ----------
const CH = {
  Fm: { sub: 29, notes: [53, 60, 63, 68] }, Db: { sub: 37, notes: [53, 61, 65, 68] },
  Ab: { sub: 32, notes: [51, 60, 63, 68] }, C: { sub: 36, notes: [52, 60, 64, 67] },
};
const chordOf = (bar) => {
  if (bar < 2) return bar ? 'C' : 'Fm';
  if (bar < 10) return ['Fm', 'Fm', 'Db', 'C'][(bar - 2) % 4];
  if (bar < 16) return ['Fm', 'Ab', 'Db', 'Db', 'C', 'C'][bar - 10];
  return ['Fm', 'Fm', 'Db', 'C'][(bar - 16) % 4];
};
const HOOK = [ // [step, length, midi]
  [[0, 3, 72], [3, 3, 77], [6, 2, 75], [8, 4, 72], [12, 2, 68], [14, 2, 70]],
  [[0, 5, 72], [6, 2, 67], [8, 7, 65]],
  [[0, 3, 68], [3, 3, 73], [6, 2, 77], [8, 4, 75], [12, 2, 73], [14, 2, 72]],
  [[0, 5, 72], [6, 3, 76], [9, 7, 79]],
];
const HARMONY = [[68, 72, 72, 68, 65, 65], [68, 63, 60], [65, 68, 73, 72, 68, 68], [67, 72, 76]];

// ---------- drums ----------
const kicks = [], snares = [];
function kick(pos, v = 1) {
  kicks.push([pos, v]);
  let ph = 0; const click = new SVF(); click.set(3400, 0.9);
  const n = SR * 0.24;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    ph += (50 + 135 * Math.exp(-t * 42) + 420 * Math.exp(-t * 260)) / SR;
    const body = Math.tanh(2.1 * Math.sin(TAU * ph)) * Math.exp(-t * 13) * inOut(i, n, 20, 900);
    click.run(noise()); const top = click.bp * Math.exp(-t * 260) * 0.75;
    const x = v * (body * 0.9 + top);
    add(bus.kick, pos + i, x, x, 0.015);
  }
}
function snare(pos, v = 1, ghost = false) {
  if (!ghost) snares.push([pos, v]);
  const bp = new SVF(), hpL = new SVF(), hpR = new SVF(); bp.set(1900, 0.8); hpL.set(ghost ? 2600 : 1500, 0.7); hpR.set(ghost ? 2600 : 1500, 0.7);
  let p1 = 0, p2 = 0; const n = SR * (ghost ? 0.09 : 0.26), dec = ghost ? 45 : 15;
  for (let i = 0; i < n; i++) {
    const t = i / SR; const c = noise();
    p1 += (196 + 130 * Math.exp(-t * 70)) / SR; p2 += (331 + 160 * Math.exp(-t * 90)) / SR;
    const body = (Math.sin(TAU * p1) * Math.exp(-t * 24) + 0.5 * Math.sin(TAU * p2) * Math.exp(-t * 34)) * (ghost ? 0.35 : 1);
    bp.run(c); hpL.run(c * 0.6 + noise() * 0.7); hpR.run(c * 0.6 + noise() * 0.7);
    // three-hit clap-like transient on top of the sustained noise
    const flam = Math.exp(-t * 180) + 0.7 * (t > 0.009 ? Math.exp(-(t - 0.009) * 170) : 0);
    const env = Math.exp(-t * dec), fade = inOut(i, n, 12, 500);
    const m = body * 0.85 + bp.bp * flam * 0.8;
    const l = Math.tanh(1.7 * (m + hpL.hp * env * 0.42)) * fade * v * 0.75, r = Math.tanh(1.7 * (m + hpR.hp * env * 0.42)) * fade * v * 0.75;
    add(bus.snare, pos + i, l, r, ghost ? 0.05 : 0.13);
  }
}
const METAL = [2.03, 3.41, 5.17, 6.73, 7.91, 9.37];
function hat(pos, v, dec, pan = 0, tone = 7800, metal = 0.35) {
  const f = new SVF(); f.set(tone, 0.8); const n = Math.min(SR * 1.6, SR * 6 / dec);
  const ph = METAL.map(() => rnd());
  for (let i = 0; i < n; i++) {
    let m = 0; for (let k = 0; k < 6; k++) { ph[k] += METAL[k] * 1130 / SR; m += Math.sin(TAU * ph[k]) > 0 ? 1 : -1; }
    f.run(noise() * (1 - metal) + m / 6 * metal * 1.5);
    const x = f.hp * Math.exp(-i / SR * dec) * inOut(i, n, 14, 200) * v;
    add(bus.hats, pos + i, x * (1 - pan * 0.6), x * (1 + pan * 0.6), 0.03);
  }
}
function crash(pos, v = 0.5) {
  const l = new SVF(), r = new SVF(); l.set(3800, 0.7); r.set(4100, 0.7); const n = SR * 2.2;
  for (let i = 0; i < n; i++) {
    const e = Math.exp(-i / SR * 2.3) * inOut(i, n, 20, 4000) * v; l.run(noise()); r.run(noise());
    add(bus.hats, pos + i, l.hp * e, r.hp * e, 0.15);
  }
}
const inDrop = (b) => (b >= 2 && b < 10) || b >= 16;
for (let b = 0; b < 28; b++) {
  const big = b >= 16, peak = b >= 20;
  if (inDrop(b)) {
    const rel = b < 10 ? b - 2 : b - 16, fill = b === 9 || b === 19 || b === 23 || b === 27;
    const kp = rel % 2 === 0 ? [0, 10] : (big ? [0, 3, 10] : [0, 7, 10]);
    kp.forEach((s, i) => kick(at(b, s), i ? 0.92 : 1));
    if (fill) {
      snare(at(b, 4)); snare(at(b, 10), 0.6);
      [[12, 1], [13, 0.45], [14, 0.75], [14.5, 0.5], [15, 0.85], [15.5, 0.6]].forEach(([s, v]) => snare(at(b, s), v));
    } else { snare(at(b, 4)); snare(at(b, 12)); }
    for (const [s, v] of [[2, 0.2], [7, 0.4], [9, 0.45], [15, rel % 2 ? 0.45 : 0.25]]) if (!(fill && s > 9)) snare(at(b, s) + 180, v, true);
    for (let s = 0; s < 16; s++) {
      const swing = s % 2 ? 260 : 0, acc = s % 4 === 2 ? 0.36 : s % 2 ? 0.13 + rnd() * 0.07 : 0.24;
      hat(at(b, s) + swing, acc, s % 4 === 2 ? 26 : 65, s % 2 ? 0.7 : -0.35);
    }
    if (peak) for (let s = 0; s < 16; s += 2) hat(at(b, s), s % 4 ? 0.13 : 0.2, 9, 0.4, 5200, 0.4);
  }
}
// intro: machine-gun hats and a pickup fill
for (let s = 0; s < 28; s++) hat(at(0, s), 0.07 + 0.2 * s / 28 + (s % 4 === 2 ? 0.08 : 0), 60, s % 2 ? 0.7 : -0.7);
kick(at(0, 0)); kick(at(0, 10), 0.8); kick(at(1, 0), 0.9); snare(at(1, 4), 0.7);
[[8, 0.45], [10, 0.55], [12, 0.8], [13, 0.5], [14, 0.9], [15, 0.7]].forEach(([s, v]) => snare(at(1, s), v));
// break: half-time pulse, then accelerating roll with a hole before the drop
kick(at(10, 0)); kick(at(11, 0), 0.8); kick(at(12, 0), 0.8); kick(at(13, 0), 0.8);
snare(at(11, 8), 0.5); snare(at(12, 8), 0.6);
for (let b = 10; b < 14; b++) for (let s = 2; s < 16; s += 4) hat(at(b, s), 0.16, 30, s % 8 === 2 ? -0.6 : 0.6);
for (let s = 0; s < 16; s += 4) { snare(at(13, s), 0.3 + s / 100); kick(at(14, s), 0.75); }
for (let s = 0; s < 16; s += 2) snare(at(14, s), 0.38 + s / 90);
for (let s = 0; s < 8; s++) snare(at(15, s), 0.5 + s / 40);
for (let s = 8; s < 12; s += 0.5) snare(at(15, s), 0.55 + (s - 8) / 10);
for (const b of [0, 2, 16, 24]) crash(at(b), 0.42);
crash(at(6), 0.25); crash(at(10), 0.3); crash(at(20), 0.35);

// ---------- sidechain curve ----------
function duckCurve(depthK, depthS, rel) {
  const g = new Float32Array(N).fill(1);
  const apply = (pos, d) => {
    const hold = 0.03 * SR, len = hold + rel * SR;
    for (let i = -90; i < len; i++) {
      const e = i < 0 ? 1 + i / 90 : i < hold ? 1 : 0.5 + 0.5 * Math.cos(Math.PI * (i - hold) / (len - hold));
      const k = (pos + i + N) % N; g[k] = Math.min(g[k], 1 - d * e);
    }
  };
  kicks.forEach(([p, v]) => apply(p, depthK * v)); snares.forEach(([p, v]) => apply(p, depthS * v));
  return g;
}
const duckBass = duckCurve(0.88, 0.55, 0.085), duckMusic = duckCurve(0.62, 0.35, 0.15);

// ---------- bass ----------
function subNote(pos, len, m, v = 1, glideFrom = m) {
  let ph = 0; const n = Math.round(len);
  for (let i = 0; i < n; i++) {
    const g = Math.exp(-i / (SR * 0.018)); ph += hz(m + (glideFrom - m) * g) / SR;
    const s = Math.sin(TAU * ph); const x = (s * 0.84 + 0.2 * Math.tanh(3 * s)) * v * inOut(i, n, 220, 420);
    add(bus.sub, pos + i, x, x);
  }
}
const SR2 = SR * 2, mid2 = stereo(N * 2); // the distorted bass runs at 2x to limit aliasing
function midNote(pos, len, m, o) { // o: type, v, lo, hi, rate (LFO cycles per beat), drive
  const n = Math.round(len * 2), f = hz(m), beat = STEP * 8;
  const start = rnd();
  for (let c = 0; c < 2; c++) {
    const side = c ? 1 : -1, det = [1, 1.0065 + side * 0.0015, 0.9935 + side * 0.0015, 2.004 * (1 + side * 0.001)];
    const os = det.map((_, k) => new Saw((start + k * 0.27 + c * 0.04) % 1));
    const lp = new SVF(SR2), f1 = new SVF(SR2), f2 = new SVF(SR2), post = new SVF(SR2); post.set(9500, 0.7);
    let fm = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n; fm += f * 2 / SR2;
      const lfo = o.rate ? 0.5 - 0.5 * Math.cos(TAU * o.rate * i / beat) : o.type === 'rise' ? t : Math.exp(-t * 2.6);
      if (i % 8 === 0) {
        lp.set(o.lo * (o.hi / o.lo) ** lfo, 1.6);
        f1.set(320 + 620 * lfo, 4.5); f2.set(1050 + 1500 * (o.type === 'growl' ? 1 - lfo * 0.75 : lfo), 5);
      }
      const bend = o.type === 'growl' ? 1 + 0.01 * Math.sin(TAU * fm) * 4 : 1;
      let x = 0; for (let k = 0; k < 4; k++) x += os[k].run(f * det[k] * bend / SR2) * (k === 3 ? 0.28 : 0.42);
      x = Math.tanh(x * (o.drive ?? 2.2)); lp.run(x);
      let y = lp.lp;
      if (o.type === 'growl') { f1.run(x); f2.run(x); y = y * 0.5 + f1.bp * 0.9 + f2.bp * 0.65; }
      y = Math.tanh(y * 1.9 + 0.12) - 0.119; post.run(y);
      mid2[c][(pos * 2 + i) % (N * 2)] += post.lp * o.v * inOut(i, n, 260, 500);
    }
  }
}
const ROLL = [ // rolling pattern: [step, length, semitone offset]
  [[0, 2.6, 0], [3, 2.6, 0], [6, 1.6, 12], [8, 2.6, 0], [11, 1.6, 0], [13, 1.4, 3], [14.5, 1.3, 0]],
  [[0, 2.6, 0], [3, 1.6, 0], [5, 2.6, 7], [8, 1.6, 0], [10, 1.6, 0], [12, 1.8, 10], [14, 1.8, 7]],
];
for (let b = 2; b < 10; b++) {
  const root = CH[chordOf(b)].sub, minor = chordOf(b) === 'Fm'; let last = root;
  ROLL[b % 2].forEach(([s, l, off], k) => {
    const o = minor ? off : off === 3 || off === 10 ? 7 : off, m = root + o;
    const subM = m > 41 ? m - 12 : m;
    subNote(at(b, s), l * STEP, subM < 29 ? subM + 12 : subM, 1, last); last = subM < 29 ? subM + 12 : subM;
    const second = b >= 6;
    midNote(at(b, s), l * STEP, m + 12, { type: second && k % 3 === 2 ? 'growl' : 'reese', v: 0.8, lo: 240, hi: k % 3 === 0 ? 1700 : 2900, drive: 2 });
  });
}
const NEURO = [ // [step, length, offset, type, LFO rate]
  [[0, 2.8, 0, 'growl', 0], [3, 2.8, 0, 'reese', 0], [6, 3.7, 0, 'growl', 4], [10, 1.7, 12, 'reese', 0], [12, 1.7, 0, 'growl', 0], [14, 1.8, 3, 'growl', 8]],
  [[0, 1.7, 0, 'growl', 0], [2, 1.5, 0, 'growl', 0], [4, 3.7, 0, 'reese', 4], [8, 1.7, 7, 'growl', 0], [10, 5.7, 0, 'growl', 3]],
  [[0, 2.8, 0, 'growl', 0], [3, 2.8, 0, 'growl', 0], [6, 1.7, 12, 'reese', 0], [8, 3.7, 0, 'growl', 6], [12, 3.7, 0, 'reese', 8]],
  [[0, 2.8, 0, 'growl', 0], [3, 2.8, 0, 'reese', 0], [6, 1.7, 7, 'growl', 0], [8, 1.7, 0, 'growl', 0], [10, 1.7, 4, 'growl', 0], [12, 3.7, 7, 'growl', 8]],
];
for (let b = 16; b < 28; b++) {
  const root = CH[chordOf(b)].sub; let last = root;
  NEURO[(b - 16) % 4].forEach(([s, l, off, type, rate]) => {
    const m = root + off; let sm = off === 12 ? root : m; if (sm > 40) sm -= 12;
    subNote(at(b, s), l * STEP, sm, 1, last); last = sm;
    midNote(at(b, s), l * STEP, m + 12, { type, rate, v: b < 20 ? 0.95 : 0.8, lo: 260, hi: b >= 24 ? 4200 : 3400, drive: 2.8 });
  });
}
// intro and break basses
midNote(at(0), 15.8 * STEP, 41, { type: 'rise', v: 0.75, lo: 140, hi: 1500, drive: 2 });
midNote(at(1), 11.8 * STEP, 36, { type: 'growl', rate: 4, v: 0.7, lo: 300, hi: 2600, drive: 2.4 });
subNote(at(0), 15.5 * STEP, 29, 0.9); subNote(at(1), 11.5 * STEP, 36, 0.8);
[10, 11, 12].forEach((b) => subNote(at(b), (b === 12 ? 31 : 15.6) * STEP, CH[chordOf(b)].sub, 0.75));
subNote(at(14), 15.7 * STEP, 36, 0.6);
midNote(at(12), 32 * STEP, 49, { type: 'rise', v: 0.28, lo: 130, hi: 700 });
midNote(at(14), 28 * STEP, 48, { type: 'rise', v: 0.5, lo: 250, hi: 4200, drive: 2.6 });
{ // half-band decimation
  const T = 47, h = []; let s = 0;
  for (let k = 0; k < T; k++) { const x = k - 23, w = 0.42 - 0.5 * Math.cos(TAU * (k + 0.5) / T) + 0.08 * Math.cos(2 * TAU * (k + 0.5) / T); h[k] = (x ? Math.sin(Math.PI * x * 0.47) / (Math.PI * x) : 0.47) * w; s += h[k]; }
  for (let c = 0; c < 2; c++) for (let i = 0; i < N; i++) { let y = 0; for (let k = 0; k < T; k++) y += h[k] * mid2[c][(i * 2 + k - 23 + N * 2) % (N * 2)]; bus.mid[c][i] = y / s; }
}
filterBus(bus.mid, 'hp', 115); filterBus(bus.sub, 'lp', 190);

// ---------- synths ----------
function superNote(b, pos, len, m, { v = 0.2, voices = 5, det = 0.011, lo = 900, hi = 5000, dec = 5, q = 0.9, a = 60, r = 1500, verb = 0.2, delay = 0, vib = 0, glide = 0, open = 0, width = 0.8 } = {}) {
  const n = Math.round(len + r), f = hz(m), os = [], fl = new SVF(), fr = new SVF();
  for (let k = 0; k < voices; k++) { const x = voices > 1 ? k / (voices - 1) * 2 - 1 : 0; os.push({ o: new Saw(), d: 1 + x * det, l: 1 - Math.max(0, x * (k % 2 ? 1 : -1)) * width, r: 1 - Math.max(0, -x * (k % 2 ? 1 : -1)) * width }); }
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    if (i % 16 === 0) { const c = open ? lo * (hi / lo) ** (i / n) : lo + (hi - lo) * Math.exp(-t * dec); fl.set(c, q); fr.set(c * 1.04, q); }
    const p = f * (1 + vib * Math.min(1, t * 5) * Math.sin(TAU * 5.8 * t)) * 2 ** (glide * Math.exp(-t * 60) / 12) / SR;
    let l = 0, rr = 0; for (const k of os) { const y = k.o.run(p * k.d); l += y * k.l; rr += y * k.r; }
    const e = inOut(i, n, a, r) * v / Math.sqrt(voices);
    add(b, pos + i, fl.run(l) * e, fr.run(rr) * e, verb, delay);
  }
}
function leadHook(bar, idx, o = {}) {
  HOOK[idx].forEach(([s, l, m], k) => {
    const p = at(bar, s), len = l * STEP * 0.86;
    superNote(bus.lead, p, len, m, { v: 0.4, voices: 7, det: 0.009, lo: 2300, hi: 7500, dec: 7, verb: 0.16, delay: 0.24, vib: l > 3 ? 0.004 : 0, glide: -2, ...o });
    superNote(bus.lead, p, len, m - 12, { v: 0.25, voices: 3, det: 0.005, lo: 1300, hi: 4200, dec: 8, verb: 0.08, ...(o.soft ? { v: 0.12 } : {}) });
    if (o.harmony) superNote(bus.lead, p, len, HARMONY[idx][k], { v: 0.22, voices: 5, lo: 1700, hi: 5200, verb: 0.16, delay: 0.1 });
  });
}
for (let b = 2; b < 10; b++) leadHook(b, (b - 2) % 4, { harmony: b >= 6 });
for (let b = 20; b < 28; b++) leadHook(b, (b - 20) % 4, { harmony: true, v: b >= 24 ? 0.46 : 0.42 });
{ // break: the hook as a distant soft pluck; second drop opens with cut-up hook answers
  for (let b = 10; b < 12; b++) leadHook(b, b - 10, { soft: true, v: 0.26, lo: 500, hi: 3200, dec: 9, verb: 0.6, delay: 0.5 });
  leadHook(12, 2, { soft: true, v: 0.28, lo: 700, hi: 3800, dec: 8, verb: 0.55, delay: 0.5 });
  leadHook(13, 3, { soft: true, v: 0.3, lo: 900, hi: 4600, dec: 6, verb: 0.5, delay: 0.5 });
  for (const b of [16, 18]) HOOK[b - 16].slice(0, 3).forEach(([s, l, m]) => superNote(bus.lead, at(b, s), l * STEP * 0.6, m, { v: 0.36, voices: 7, lo: 1200, hi: 8000, dec: 14, verb: 0.25, delay: 0.55 }));
}
// chord stabs in the drops, pads elsewhere
for (let b = 2; b < 28; b++) {
  const c = CH[chordOf(b)].notes;
  if (inDrop(b)) for (const s of b % 2 ? [6, 11] : [3, 14]) c.forEach((m) => superNote(bus.pad, at(b, s), STEP * 0.9, m, { v: 0.17, voices: 5, lo: 500, hi: 4800, dec: 16, verb: 0.35, delay: 0.12 }));
  if (b >= 20) c.forEach((m) => superNote(bus.pad, at(b), BAR - 1200, m, { v: 0.085, voices: 5, lo: 1700, hi: 1800, a: 900, r: 1200, verb: 0.3 }));
  if (b >= 10 && b < 14) c.forEach((m) => superNote(bus.pad, at(b), BAR - 2000, m, { v: 0.2, voices: 7, det: 0.013, lo: 450 + (b - 10) * 250, hi: 900 + (b - 10) * 420, open: 1, a: 3500, r: 3500, verb: 0.45 }));
  if (b === 14) c.forEach((m) => superNote(bus.pad, at(b), STEP * 28, m, { v: 0.2, voices: 7, det: 0.014, lo: 900, hi: 8500, open: 1, a: 1500, r: 300, verb: 0.3 }));
}
CH.Fm.notes.forEach((m) => superNote(bus.pad, at(0), BAR, m, { v: 0.15, voices: 7, lo: 350, hi: 1600, open: 1, a: 800, r: 2000, verb: 0.4 }));
CH.C.notes.forEach((m) => superNote(bus.pad, at(1), STEP * 14, m, { v: 0.16, voices: 7, lo: 1600, hi: 5000, open: 1, a: 800, r: 1500, verb: 0.3 }));
// neon arpeggio: 3-against-4 plucks
for (let b = 0; b < 28; b++) {
  if (b >= 2 && b < 6) continue;
  const c = CH[chordOf(b)].notes, up = [c[1] + 12, c[2] + 12, c[3] + 12, c[1] + 24, c[3] + 12, c[2] + 12];
  const level = b < 2 ? 0.1 + b * 0.05 : b < 10 ? 0.11 : b < 14 ? 0.1 + (b - 10) * 0.02 : b < 16 ? 0.2 : b < 20 ? 0.17 : 0.12;
  for (let s = 0; s < (b === 15 ? 12 : 16); s++) {
    if (s % 3 === 2 && b < 14) continue;
    superNote(bus.arp, at(b, s), STEP * 0.5, up[(b * 16 + s) % 6], { v: level * (s % 3 ? 0.8 : 1.15), voices: 3, det: 0.007, lo: 500, hi: b >= 14 && b < 16 ? 3000 + (b * 16 + s - 224) * 170 : 3600, dec: 24, q: 1.6, r: 1000, verb: 0.2, delay: 0.35 });
  }
}

// ---------- effects: impacts, risers, and an engine running up through its gears ----------
function impact(pos, v = 1) {
  let ph = 0; const f = new SVF(); const n = SR * 1.9;
  for (let i = 0; i < n; i++) {
    const t = i / SR; ph += (34 + 70 * Math.exp(-t * 7)) / SR; if (i % 32 === 0) f.set(200 + 3500 * Math.exp(-t * 5), 0.8);
    const x = (Math.tanh(1.8 * Math.sin(TAU * ph)) * Math.exp(-t * 3) * 0.5 + f.run(noise()) * Math.exp(-t * 4) * 0.5) * inOut(i, n, 30, 5000) * v;
    add(bus.fx, pos + i, x, x, 0.35);
  }
}
function riser(pos, len, v, f0, f1) {
  const l = new SVF(), r = new SVF(), n = Math.round(len);
  for (let i = 0; i < n; i++) {
    const t = i / n; if (i % 32 === 0) { const f = f0 * (f1 / f0) ** t; l.set(f, 2.2); r.set(f * 1.12, 2.2); }
    l.run(noise()); r.run(noise()); const e = t * t * v * inOut(i, n, 100, 250);
    add(bus.fx, pos + i, l.bp * e, r.bp * e, 0.2);
  }
}
function engine(pos, len, gears, v) {
  const n = Math.round(len), a = new Saw(0), b = new Saw(0.5), c = new Saw(0.2), f = new SVF(), body = new SVF(); let rpm = 60;
  for (let i = 0; i < n; i++) {
    const g = i / n * gears, k = Math.floor(g), u = g - k;
    const target = (62 + k * 16) * (1 + 1.25 * u ** 0.75);
    rpm += (target - rpm) * 0.0012; const cut = k > 0 && u < 0.05 ? 0.35 : 1; // throttle lifts at each shift
    if (i % 16 === 0) { f.set(500 + rpm * 13, 1.4); body.set(rpm * 4, 2.5); }
    const firing = a.run(rpm / SR) * 0.6 + b.run(rpm * 1.5 / SR) * 0.4 + c.run(rpm * 3.01 / SR) * 0.35;
    const x = Math.tanh(firing * 2.4 * (0.9 + noise() * 0.18)); body.run(x);
    const pan = Math.sin(i / n * Math.PI * 1.5) * 0.45, y = (f.run(x) * 0.6 + body.bp * 0.55) * cut * v * (0.35 + 0.65 * i / n) * inOut(i, n, 5000, 900);
    add(bus.fx, pos + i, y * (1 - pan), y * (1 + pan), 0.15);
  }
}
impact(at(0), 0.8); impact(at(2), 0.6); impact(at(10), 0.8); impact(at(16), 1); impact(at(24), 0.55);
riser(at(0, 8), STEP * 24, 0.5, 500, 9000); riser(at(13), STEP * 44, 0.8, 350, 11000); riser(at(9, 8), STEP * 8, 0.35, 900, 7000);
riser(at(19, 4), STEP * 12, 0.35, 700, 9000); riser(at(27), STEP * 16, 0.5, 500, 9000);
engine(at(12), STEP * 60, 4, 0.34); engine(at(26), STEP * 32, 2, 0.12); engine(at(0, 4), STEP * 26, 2, 0.24);
// tyre-screech style downward glide filling the hole before the second drop
{ let p = 0; const n = STEP * 3.6; for (let i = 0; i < n; i++) { p += (1750 - 1350 * (i / n) ** 0.6 + 60 * Math.sin(i * 0.011)) / SR; const x = Math.tanh(2 * Math.sin(TAU * p + 1.4 * Math.sin(TAU * p * 1.51))) * 0.12 * (1 - i / n) * inOut(i, n, 150, 600); add(bus.fx, at(15, 12) + i, x, x, 0.7, 0.3); } }

// ---------- delay (ping-pong, dotted eighth) and reverb ----------
filterBus(sendDelay, 'hp', 450); filterBus(sendVerb, 'hp', 230);
const delayOut = stereo();
{
  const D = Math.round(STEP * 3), buf = stereo(D), fl = new SVF(), fr = new SVF(); fl.set(4200, 0.7); fr.set(4200, 0.7);
  for (let i = -SR * 6; i < N; i++) {
    const k = (i + N) % N, j = (i + SR * 60) % D, l = buf[0][j], r = buf[1][j];
    buf[0][j] = fl.run((sendDelay[0][k] + sendDelay[1][k]) * 0.6 + r * 0.45); buf[1][j] = fr.run(l * 0.9);
    if (i >= 0) { delayOut[0][k] = l; delayOut[1][k] = r; }
  }
  for (let i = 0; i < N; i++) for (let c = 0; c < 2; c++) sendVerb[c][i] += delayOut[c][i] * 0.25;
}
const verbOut = stereo();
{ // 8-line feedback delay network, Hadamard mixing, 22 ms pre-delay
  const L = [1433, 1601, 1867, 2053, 2251, 2399, 2617, 2797], buf = L.map((n) => new Float32Array(n)), idx = L.map(() => 0), lp = new Float64Array(8), g = L.map((n) => 10 ** (-3 * n / SR / 1.5)), v = new Float64Array(8);
  const pre = Math.round(SR * 0.022);
  for (let i = -SR * 4; i < N; i++) {
    const k = (i + N - pre + N) % N, il = sendVerb[0][k], ir = sendVerb[1][k];
    for (let n = 0; n < 8; n++) { const x = buf[n][idx[n]]; lp[n] += (x - lp[n]) * 0.52; v[n] = lp[n] * g[n]; }
    if (i >= 0) { verbOut[0][i] = (v[0] - v[2] + v[4] - v[6]) * 0.6; verbOut[1][i] = (v[1] - v[3] + v[5] - v[7]) * 0.6; }
    for (let h = 1; h < 8; h <<= 1) for (let a = 0; a < 8; a++) if (!(a & h)) { const x = v[a], y = v[a | h]; v[a] = x + y; v[a | h] = x - y; }
    for (let n = 0; n < 8; n++) { buf[n][idx[n]] = v[n] * 0.35355 + (n % 2 ? ir : il) * 0.5; idx[n] = (idx[n] + 1) % L[n]; }
  }
}

// ---------- mix ----------
const G = { kick: 1.12, snare: 1.12, hats: 1.75, sub: 0.42, mid: 0.4, lead: 0.74, pad: 0.95, arp: 1.1, fx: 0.58, verb: 1.0, delay: 0.75 };
// section level (dB) at bar positions, linearly interpolated: the break breathes, the build climbs, the drops hit
const AUTO = [[0, -3], [1.75, -1], [2, 0], [9.99, 0], [10, -4], [13, -4.5], [15.75, -1.5], [16, 0.4], [28, 0.4]];
const section = (bar) => { let k = 0; while (k < AUTO.length - 2 && AUTO[k + 1][0] <= bar) k++; const [a, x] = AUTO[k], [b, y] = AUTO[k + 1]; return 10 ** ((x + (y - x) * (bar - a) / (b - a)) / 20); };
filterBus(bus.lead, 'hp', 220); filterBus(bus.pad, 'hp', 200); filterBus(bus.arp, 'hp', 350);
filterBus(bus.hats, 'lp', 11500); filterBus(bus.snare, 'lp', 10000);
const out = stereo();
for (let i = 0; i < N; i++) {
  const step = i / STEP, auto = section(i / BAR), db = duckBass[i], dm = duckMusic[i];
  // the last beat before the second drop is cut to a hole
  const h = step - (15 * 16 + 12), hole = h >= 0 && h < 4 ? Math.max(0.0, 1 - h * 6) : 1;
  for (let c = 0; c < 2; c++) {
    const drums = Math.tanh((bus.kick[c][i] * G.kick + bus.snare[c][i] * G.snare) * 1.25) * 0.86 + bus.hats[c][i] * G.hats * (0.6 + 0.4 * dm);
    const bass = bus.sub[c][i] * G.sub * db + bus.mid[c][i] * G.mid * db;
    const music = (bus.lead[c][i] * G.lead + bus.pad[c][i] * G.pad + bus.arp[c][i] * G.arp) * dm;
    const wet = (verbOut[c][i] * G.verb + delayOut[c][i] * G.delay) * (0.25 + 0.75 * dm);
    out[c][i] = (drums + (bass + music) * hole + wet * (0.35 + 0.65 * hole) + bus.fx[c][i] * G.fx) * auto;
  }
}
filterBus(out, 'hp', 28); filterBus(out, 'lp', 16000);
for (const ch of out) { // broad presence lift
  const f = new SVF(); f.set(4200, 0.5);
  for (let i = N - SR; i < N; i++) f.run(ch[i]);
  for (let i = 0; i < N; i++) { f.run(ch[i]); ch[i] += f.bp * 0.35; }
}

// ---------- master: glue compression, soft clip, look-ahead limiter ----------
{
  let env = 0; const A = Math.exp(-1 / (SR * 0.02)), R = Math.exp(-1 / (SR * 0.16));
  for (let i = -SR * 2; i < N; i++) {
    const k = (i + N) % N, p = i < 0 ? 0 : 1;
    const x = (out[0][k] ** 2 + out[1][k] ** 2) / 2; env = x > env ? x + (env - x) * A : x + (env - x) * R;
    if (p) { const dB = 10 * Math.log10(env + 1e-9), red = Math.max(0, dB + 12) * 0.25, g = 10 ** (-red / 20) * 1.08;
      for (let c = 0; c < 2; c++) { const y = out[c][k] * g; out[c][k] = Math.abs(y) < 0.6 ? y : Math.sign(y) * (0.6 + 0.55 * Math.tanh((Math.abs(y) - 0.6) / 0.55)); } }
  }
  const CEIL = 10 ** (-1.6 / 20), W = 96, need = new Float32Array(N), low = new Float32Array(N);
  for (let i = 0; i < N; i++) { // include midpoints as an inter-sample peak estimate
    let p = 0; for (let c = 0; c < 2; c++) { const o = out[c], a = o[(i + N - 1) % N], b = o[i], d = o[(i + 1) % N], e = o[(i + 2) % N]; p = Math.max(p, Math.abs(b), Math.abs((b + d) * 0.5625 - (a + e) * 0.0625)); }
    need[i] = Math.min(1, CEIL / p);
  }
  let g = 1; const rel = 1 - Math.exp(-1 / (SR * 0.06));
  for (let i = -SR; i < N; i++) { let m = 1; for (let k = 0; k <= W; k++) { const x = need[(i + k + N) % N]; if (x < m) m = x; } g = m < g ? m : Math.min(m, g + (1 - g) * rel); if (i >= 0) low[i] = g; }
  let sum = 0; for (let k = 0; k < W; k++) sum += low[(N - k) % N];
  const gain = new Float32Array(N); for (let i = 0; i < N; i++) { gain[i] = sum / W; sum += low[(i + 1) % N] - low[(i + 1 - W + N) % N]; }
  for (let i = 0; i < N; i++) { out[0][i] *= gain[i]; out[1][i] *= gain[i]; }
}

// ---------- WAV ----------
const buf = Buffer.alloc(44 + N * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(N * 4, 40);
let peak = 0;
for (let i = 0; i < N; i++) for (let c = 0; c < 2; c++) {
  const x = out[c][i]; if (!Number.isFinite(x)) throw new Error(`non-finite sample at ${i}`);
  peak = Math.max(peak, Math.abs(x)); buf.writeInt16LE(clamp(Math.round(x * 32767 + rnd() - rnd()), -32768, 32767), 44 + i * 4 + c * 2);
}
const file = join(dirname(fileURLToPath(import.meta.url)), 'track.wav');
writeFileSync(file, buf);

if (process.env.STATS) {
  const secs = { intro: [0, 2], dropA: [2, 10], break: [10, 14], build: [14, 16], dropB: [16, 20], peak: [20, 28] };
  const rms = (f, [a, b]) => { let s = 0; for (let i = at(a); i < at(b); i++) s += f(i) ** 2; return (10 * Math.log10(s / (at(b) - at(a)) + 1e-12)).toFixed(1); };
  for (const [k, r] of Object.entries(secs)) console.log(k, 'mix', rms((i) => out[0][i], r), ...Object.entries(bus).map(([n, b]) => `${n} ${rms((i) => b[0][i] * G[n], r)}`), 'verb', rms((i) => verbOut[0][i] * G.verb, r), 'side', rms((i) => (out[0][i] - out[1][i]) / 2, r));
}
console.log(`track.wav written: ${N / SR} s, peak ${(20 * Math.log10(peak)).toFixed(2)} dBFS`);
