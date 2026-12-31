// The method that keeps the tune: "cover" from a sung guide. Writes sung and instrumental variants from the four *-guide-cover-08 requests.
// node bands/farm/variants.mjs
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
const dir = new URL('./requests/', import.meta.url), all = readdirSync(dir);
const base = Object.fromEntries(all.filter((f) => f.endsWith('-guide-cover-08.json')).map((f) => [f.replace('-guide-cover-08.json', ''), JSON.parse(readFileSync(new URL(f, dir), 'utf8'))]));
for (const f of all) rmSync(new URL(f, dir));
const alone = (c) => c.replace(', shouted gang vocals, raspy male singer', ', instrumental, no vocals, loud lead guitar melody');
const clear = (c) => c + ', clear French words, singer in front';
const plan = { furet: [[3, 0.8], [11, 0.8], [21, 0.8], [7, 0.65], [11, 0.9]], avignon: [[3, 0.8], [11, 0.8], [7, 0.65]], dagobert: [[3, 0.8], [11, 0.9]], 'cadet-rousselle': [[3, 0.8], [11, 0.9]] };
let n = 0; const put = (name, o) => { writeFileSync(new URL(`${name}.json`, dir), JSON.stringify(o, null, 1) + '\n'); n++; };
for (const [song, list] of Object.entries(plan)) {
  for (const [seed, k] of list) put(`${song}-sung-s${seed}-${String(k).replace('.', '')}`, { ...base[song], caption: clear(base[song].caption), seed, audio_cover_strength: k });
  put(`${song}-band-s7-08`, { ...base[song], caption: alone(base[song].caption), lyrics: '[Instrumental]', vocal_language: undefined, seed: 7 });
}
console.log(n);
