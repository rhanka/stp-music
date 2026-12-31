// Run from guides/ with Node. Reuses the existing, offline sung guides.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { db, decode, hz, names, rate, rms, schedule } from './audio.mjs';

const arrangement = {
  furet: { bpm: 176, lastNotes: 7 },
  avignon: { bpm: 152, lastNotes: 7 },
  dagobert: { bpm: 132, lastNotes: 8 },
  'cadet-rousselle': { bpm: 132, lastNotes: 8 },
};
const speedup = 1.13;
const kit = '../../../music-kit/library/';
const samples = seconds => Math.round(seconds * rate);
const gain = decibels => 10 ** (decibels / 20);
function edge(i, length, attack, release) {
  return Math.min(1, i / samples(attack), (length - 1 - i) / samples(release));
}

function drum(file, seconds, filter) {
  const pcm = decode(kit + file + '.flac', filter).subarray(0, samples(seconds));
  const scale = 0.17 / rms(pcm);
  return pcm.map((s, i) => s * scale * edge(i, pcm.length, 0.003, 0.025));
}

const kick = drum('kit-kick/005', 0.18, 'lowpass=f=180');
const snare = drum('kit-snare/014', 0.18, 'highpass=f=130');
const hat = drum('kit-hat/010', 0.09, 'highpass=f=650');
const crash = drum('kit-crash/000', 0.50, 'highpass=f=550');
const tom = Float32Array.from({ length: samples(0.24) }, (_, i) => {
  const t = i / rate;
  const phase = 2 * Math.PI * (103 * t + 1.4 * (1 - Math.exp(-30 * t)));
  return 0.55 * Math.exp(-18 * t) * (Math.sin(phase) + 0.22 * Math.sin(phase * 1.59)) *
    edge(i, samples(0.24), 0.005, 0.03);
});

// A band-limited sawtooth with a fixed 1.8 kHz low-pass response.
function tone(midi, length, cutoff = 1800) {
  const fundamental = hz(midi);
  const step = 2 * Math.PI * fundamental / rate;
  const harmonics = Array.from({ length: Math.floor(4 * cutoff / fundamental) }, (_, i) => {
    const n = i + 1;
    return (n % 2 ? 1 : -1) / (n * Math.hypot(1, (n * fundamental / cutoff) ** 3));
  });
  return Float32Array.from({ length }, (_, i) => {
    let sum = 0;
    for (const [j, amplitude] of harmonics.entries()) sum += amplitude * Math.sin((j + 1) * i * step);
    return sum * edge(i, length, 0.009, 0.018);
  });
}

function mix(dest, source, at, scale = 1) {
  for (let i = 0; i < source.length && i + at < dest.length; i++) dest[i + at] += source[i] * scale;
}

function interpolate(x, at) {
  const i = Math.floor(at);
  const fraction = at - i;
  return (x[i] ?? 0) * (1 - fraction) + (x[i + 1] ?? 0) * fraction;
}

// Pitch-synchronous overlap and add on each isolated syllable. Move the grain
// spacing to the new pitch while mapping syllable positions to the new tempo.
function retimeVoice(input, note, length, target) {
  const source = input.subarray(note.start, note.end);
  const oldPeriod = rate / hz(note.midi);
  const newPeriod = rate / hz(target);
  const ratio = newPeriod / oldPeriod;
  const anchor = source.length * 0.45;
  const result = new Float32Array(length);
  const weights = new Float32Array(length);
  for (let center = 0; center < length + newPeriod; center += newPeriod) {
    const at = center / length * source.length;
    const mark = anchor + Math.round((at - anchor) / oldPeriod) * oldPeriod;
    for (let i = Math.max(0, Math.ceil(center - newPeriod)); i < Math.min(length, center + newPeriod); i++) {
      const offset = i - center;
      const weight = 0.5 + 0.5 * Math.cos(Math.PI * offset / newPeriod);
      result[i] += interpolate(source, mark + offset / ratio) * weight;
      weights[i] += weight;
    }
  }
  for (let i = 0; i < length; i++) {
    const position = i / length;
    const voiced = Math.max(0, Math.min(1, (position - 0.08) / 0.18, (0.95 - position) / 0.15));
    const consonant = interpolate(source, position * source.length);
    result[i] = (voiced * result[i] / (weights[i] || 1) + (1 - voiced) * consonant) *
      edge(i, length, 0.004, 0.006);
  }
  return result;
}

function buildSections(score, bpm, lastNotes) {
  const bar = score.barEighths;
  const eighths = score.notes.reduce((sum, note) => sum + note.eighths, 0);
  const timed = score.notes.reduce((events, note) => {
    const offset = events.length ? events.at(-1).offset + events.at(-1).eighths : 0;
    events.push({ ...note, offset });
    return events;
  }, []);
  const tune = timed.filter(note => note.pitch).map((note, i) => ({ ...note, ...score.scheduled[i] }));
  const last = tune.slice(-lastNotes);
  const lineStart = last[0].offset;
  const line = last.map(note => ({ ...note, offset: note.offset - lineStart }));
  const fast = bpm * speedup;
  const section = (name, length, tempo, level, notes = [], shift = 0) => ({
    name, length, tempo, level, notes, shift, unit: 60 / (tempo * score.beatEighths),
  });
  return [
    section('intro', 4 * bar, bpm, -18),
    section('tune', eighths, bpm, -15, tune),
    section('stop', 2 * bar, bpm, -24),
    section('breakdown', eighths, bpm, -27, tune, -12),
    section('build', 2 * bar, bpm, -18),
    section('fast tune', eighths, fast, -13, tune, 2),
    section('last line', Math.ceil((eighths - lineStart) / bar) * bar, fast, -12, line, 2),
    section('chord', 0, fast, -16, [], 2),
  ];
}

function accompaniment(out, s, score) {
  const at = step => samples(step * s.unit);
  const beat = score.beatEighths;
  const root = score.tonic + s.shift + (s.name === 'breakdown' ? 12 : 0);
  if (s.name === 'stop') {
    mix(out, snare, at(s.length * 0.625), 0.8); mix(out, snare, at(s.length * 0.75), 0.9); mix(out, snare, at(s.length * 0.875), 1);
    return;
  }
  if (s.name === 'build') {
    const strokes = [0, 1, 2, 3, 4, 4.5, 5, 5.5, 6, 6.25, 6.5, 6.75, 7, 7.25, 7.5, 7.75];
    strokes.forEach((stroke, i) => mix(out, snare, at(stroke * s.length / 8), 0.08 + 0.92 * (i / 15) ** 1.45));
    return;
  }
  if (s.name === 'chord') {
    for (const [interval, weight] of [[-24, 0.46], [-12, 0.55], [-5, 0.35], [0, 0.24]]) {
      const chord = tone(root + interval, out.length);
      mix(out, chord.map((v, i) => v * Math.exp(-2.65 * i / rate) *
        Math.min(1, (out.length - 1 - i) / samples(0.14))), 0, weight);
    }
    mix(out, kick, 0, 1);
    mix(out, crash, 0, 0.5);
    return;
  }
  const intro = s.name === 'intro';
  const quiet = s.name === 'breakdown';
  const motion = [0, 0, 0, 0, 0, 0, 5, 7];
  for (let step = 0; step < s.length; step += intro ? 1 : beat) {
    const b = Math.floor(step / beat);
    if (intro && step < score.barEighths) {
      if (step % beat === 0) mix(out, snare, at(step), step === 0 ? 0.75 : 1);
      continue;
    }
    if (quiet) {
      if (b % 4 === 0 || b % 4 === 3) mix(out, tom, at(step), b % 4 === 0 ? 0.55 : 0.34);
    } else {
      if (step % beat === 0) mix(out, b % 2 ? snare : kick, at(step), 0.72);
      if (step % beat === 0) mix(out, hat, at(step), 0.27);
      if (!intro && step + 1 < s.length) mix(out, hat, at(step + 1), 0.16);
    }
    const bassLength = at(Math.min(quiet ? beat * 1.8 : intro ? 1 : beat, s.length - step));
    const bass = tone(root - 24 + motion[b % 8], bassLength, 210);
    mix(out, bass, at(step), intro ? 0.48 : 0.21);
    if (intro) mix(out, tone(root - 12 + motion[b % 8], bassLength, 1300), at(step), 0.58);
  }
  if (s.shift === 2) mix(out, crash, 0, 0.38);
}

function pitchCheck(pcm, notes) {
  return notes.map(({ start, end, midi }) => {
    const length = end - start;
    const window = pcm.subarray(start, end).map((value, i) =>
      value * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (length - 1))));
    function power(frequency) {
      const coefficient = 2 * Math.cos(2 * Math.PI * frequency / rate);
      let p = 0, q = 0;
      for (const value of window) {
        const u = value + coefficient * p - q;
        q = p;
        p = u;
      }
      return Math.sqrt(Math.max(0, p * p + q * q - coefficient * p * q));
    }
    const candidates = [];
    for (let offset = -500; offset <= 500; offset += 10) {
      const f = hz(midi + offset / 100);
      candidates.push({ offset, energy: power(f) + 0.7 * power(2 * f) + 0.45 * power(3 * f) });
    }
    const best = candidates.reduce((a, b) => a.energy >= b.energy ? a : b);
    return { at: start / rate, midi, cents: best.energy ? best.offset : null };
  });
}

function reinforceBassVoice(voice, midi) {
  const step = 2 * Math.PI * hz(midi) / rate;
  let real = 0, imaginary = 0;
  for (let i = 0; i < voice.length; i++) {
    const tapered = voice[i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / voice.length));
    real += tapered * Math.cos(step * i);
    imaginary += tapered * Math.sin(step * i);
  }
  const phase = Math.atan2(imaginary, real);
  for (let i = 0; i < voice.length; i++) {
    voice[i] += 0.17 * Math.cos(step * i - phase) * edge(i, voice.length, 0.014, 0.018);
  }
}

function render(score, sections, voice, kind) {
  const buffers = [];
  const notes = [];
  let cursor = 0;
  let time = 0;
  for (const s of sections) {
    const start = samples(time);
    time += s.name === 'chord' ? 3 : s.length * s.unit;
    const length = samples(time) - start;
    const pcm = new Float32Array(length);
    const offset = step => samples(start / rate + step * s.unit) - start;
    accompaniment(pcm, s, score);
    if (s.notes.length) for (let i = 0; i < pcm.length; i++) pcm[i] *= 0.48;
    for (const note of s.notes) {
      // The lead rests for the first half of the band's quiet part.
      if (kind === 'band' && s.name === 'breakdown' && note.offset < s.length / 2) continue;
      const at = offset(note.offset);
      const end = offset(note.offset + note.eighths);
      const midi = note.midi + s.shift + (kind === 'band' ? 12 : 0);
      const lead = kind === 'band' ? tone(midi, end - at) : retimeVoice(voice, note, end - at, midi);
      const scale = 0.19 / Math.max(rms(lead), 0.012);
      const normalized = lead.map(value => value * scale);
      if (kind === 'sung' && s.shift === -12) reinforceBassVoice(normalized, midi);
      mix(pcm, normalized, at);
      notes.push({ start: cursor + at, end: cursor + end, midi });
    }
    const level = gain(s.level) / rms(pcm);
    for (let i = 0; i < length; i++) pcm[i] *= level * edge(i, length, 0.006, 0.013);
    buffers.push({ ...s, start: cursor, end: cursor + length, pcm });
    cursor += length;
  }
  const guide = new Float32Array(cursor);
  for (const { pcm, start } of buffers) guide.set(pcm, start);
  const peak = guide.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
  const scale = Math.min(1, 0.88 / peak);
  return { guide: guide.map(v => v * scale), buffers, notes };
}

function writeGuide(file, pcm) {
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-threads', '1', '-f', 'f32le',
    '-ar', String(rate), '-ac', '1', '-i', '-', '-c:a', 'pcm_s16le', file], {
    input: Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength),
  });
}

mkdirSync('audio/shapes-2', { recursive: true });
const batch = {};
const measurements = {};
for (const song of names) {
  const existing = schedule(song);
  const raw = JSON.parse(readFileSync(song + '.json', 'utf8'));
  const score = { ...raw, scheduled: existing.notes };
  const { bpm, lastNotes } = arrangement[song];
  const sections = buildSections(score, bpm, lastNotes);
  const voice = decode('audio/' + song + '-voice.wav');
  const lyrics = [
    '[Intro]', '[Verse]\n' + score.lyrics.join('\n'), '[Break]',
    '[Bridge]\n' + score.lyrics.join('\n'), '[Build-up]',
    '[Chorus]\n' + [...score.lyrics, score.lyrics.at(-1)].join('\n'), '[Outro]',
  ].join('\n\n');
  batch[song] = { bpm, keyscale: score.keyscale, timesignature: score.beatEighths === 3 ? '6' : '2', lyrics };
  for (const kind of ['sung', 'band']) {
    const name = song + '-' + kind + '-shape';
    const file = 'audio/shapes-2/' + name + '.wav';
    const { guide, buffers, notes } = render(score, sections, voice, kind);
    writeGuide(file, guide);
    const pcm = decode(file);
    const duration = pcm.length / rate;
    const pitches = pitchCheck(pcm, notes);
    const inTune = pitches.filter(note => note.cents !== null && Math.abs(note.cents) <= 50).length;
    const levels = Object.fromEntries(buffers.map(s => [s.name, db(rms(pcm.subarray(s.start, s.end)))]));
    const stop = buffers.find(s => s.name === 'stop');
    const silent = pcm.subarray(stop.start, stop.start + samples(stop.unit * stop.length / 2));
    const chord = buffers.at(-1);
    const boundaryClicks = buffers.slice(1).filter(s => pcm[s.start - 1] !== 0 || pcm[s.start] !== 0);
    measurements[name] = {
      duration, inTune, notes: pitches.length, levels, silence: silent.length / rate,
      finalChordSeconds: (chord.end - chord.start) / rate, pitch: pitches,
      sections: buffers.map(({ name, start, end, tempo }) => ({ name, start: start / rate, end: end / rate, tempo })),
    };
    console.log(name, duration.toFixed(2), inTune + '/' + pitches.length,
      Object.values(levels).map(level => level.toFixed(1)).join(' '));
    if (duration < 50 || duration > 68 || inTune / pitches.length <= 0.9 ||
        Math.abs(levels.tune - levels.breakdown - 12) > 0.3 ||
        silent.some(v => v !== 0) || boundaryClicks.length || chord.end - chord.start !== 3 * rate) {
      process.exitCode = 1;
    }
  }
}
writeFileSync('audio/shapes-2/measurements.json', JSON.stringify(measurements, null, 2) + '\n');
if (!process.exitCode) writeFileSync('audio/shapes-2/batch.json', JSON.stringify(batch, null, 2) + '\n');
