// The shaped pieces again, with a real silence and a quiet part led by bass and toms. Run after shapes.mjs.
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
const dir = new URL('./requests/', import.meta.url);
const plan = { 'furet-band': [3, 11, 19, 23], 'avignon-band': [3, 11, 19, 23], 'avignon-sung': [3, 11], 'dagobert-band': [3, 11] };
const base = Object.fromEntries(Object.keys(plan).map(name => [name, JSON.parse(readFileSync(new URL(name + '-s3-08.json', dir), 'utf8'))]));
for (const old of readdirSync(dir)) rmSync(new URL(old, dir));
for (const [name, seeds] of Object.entries(plan)) for (const seed of seeds) {
  const caption = base[name].caption.replace('stop and go, quiet breakdown with bass and toms', 'dead stop, breakdown with bass guitar and floor toms only');
  writeFileSync(new URL(`${name}-rest-s${seed}.json`, dir), JSON.stringify({ ...base[name], caption, seed, src: name + '-rest.mp3' }, null, 1) + '\n');
}
