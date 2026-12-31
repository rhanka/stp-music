// Is the tune there? Share of energy on the pitch of each melody note, against the same tune moved in time.
// Usage: node tune-check.mjs <audio>... ; the melody below is "Le furet" at 192 BPM, first bar empty.
import { execFileSync } from 'node:child_process';
const A = `-:4 -:1 F4:1 Bb4:1 C5:1|D5:2 C5:1 C5:1 G4:2 Bb4:1 A4:1|G4:1 F4:1 G4:1 A4:1 Bb4:1 F4:1 Bb4:1 C5:1|D5:2 C5:1 C5:1 G4:2 Bb4:1 A4:1|G4:1 F4:1 G4:1 A4:1 Bb4:2 Bb4:1 A4:1|G4:1 F4:1 G4:1 A4:1 Bb4:2 Bb4:1 A4:1|G4:1 F4:1 G4:1 A4:1 Bb4:1 Bb4:1 Bb4:1 A4:1|G4:1 F4:1 G4:1 A4:1 Bb4:2 Bb4:1 A4:1|G4:1 F4:1 G4:1 A4:1 Bb4:1 F4:1 Bb4:1 C5:1|D5:2 C5:1 C5:1 G4:2 Bb4:1 A4:1|G4:1 F4:1 G4:1 A4:1 Bb4:1 F4:1 Bb4:1 C5:1|D5:2 C5:1 C5:1 G4:2 Bb4:1 A4:1|G4:1 F4:1 G4:1 A4:1 Bb4:2 -:2`;
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, Bb: 10 }, E = 60 / 192 / 2, SR = 22050;
let t = 8; const notes = [];
for (const s of A.split('|').join(' ').split(' ')) { const [n, d] = s.split(':'); if (n !== '-') notes.push({ t: t * E, d: d * E, pc: PC[n.replace(/\d/, '')] }); t += +d; }
const pcm = f => { const b = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', f, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1e9 }); return new Float32Array(b.buffer, b.byteOffset, b.length / 4); };
function chroma(x, from, len) {
  const a = Math.round(from * SR), n = Math.round(len * SR), c = new Float64Array(12);
  if (a < 0 || a + n > x.length) return null;
  for (let m = 60; m < 96; m++) { const w = 2 * Math.PI * 440 * 2 ** ((m - 69) / 12) / SR, k = 2 * Math.cos(w); let p = 0, q = 0;
    for (let i = 0; i < n; i++) { const h = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n), s = x[a + i] * h + k * p - q; q = p; p = s; }
    c[m % 12] += Math.sqrt(Math.max(0, p * p + q * q - k * p * q)); }
  const s = c.reduce((u, v) => u + v, 0) || 1; return c.map(v => v / s);
}
for (const f of process.argv.slice(2)) {
  const x = pcm(f), score = (dt, dp) => { let s = 0, top = 0, n = 0; for (const o of notes) { const c = chroma(x, o.t + dt, Math.max(o.d, 0.15)); if (!c) continue; const v = c[(o.pc + dp + 12) % 12]; s += v; top += c.filter(u => u > v).length === 0; n++; } return [s / n, top / n]; };
  let best = [0]; for (let d = -0.12; d <= 0.121; d += 0.04) { const r = score(d, 0); if (r[0] > best[0]) best = [...r, d]; }
  const other = [-5, -4, -3, 3, 4, 5].map(k => score(best[2] + k * E, 0)[0]), mean = other.reduce((a, b) => a + b) / other.length;
  console.log(f.padEnd(28), 'share', (best[0] * 100).toFixed(1), '| strongest note', (best[1] * 100).toFixed(0) + ' %', '| moved tune', (mean * 100).toFixed(1), '| ratio', (best[0] / mean).toFixed(2), '| delay', best[2].toFixed(2));
}
