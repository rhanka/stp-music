// Rebuild the shaped-guide batch. Run with node bands/farm/shapes.mjs.
import { accessSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';

const songs = {
  'furet': { bpm: 176, keyscale: 'D major', timesignature: '2', verse: `Il court, il court, le furet
Le furet du bois, mesdames
Il court, il court, le furet
Le furet du bois joli
Il a passé par ici
Le furet du bois, mesdames
Il a passé par ici
Le furet du bois joli
Il court, il court, le furet
Le furet du bois, mesdames
Il court, il court, le furet
Le furet du bois joli` },
  'avignon': { bpm: 152, keyscale: 'D major', timesignature: '2', verse: `Sur le pont d’Avignon
L’on y danse, l’on y danse
Sur le pont d’Avignon
L’on y danse tout en rond
Les beaux m’sieurs font comm’ ça
Les belles dames font comm’ ça
Sur le pont d’Avignon
L’on y danse, l’on y danse
Sur le pont d’Avignon
L’on y danse tout en rond` },
  'dagobert': { bpm: 132, keyscale: 'A major', timesignature: '6', verse: `Le bon roi Dagobert
Avait sa culotte à l’envers
Le bon roi Dagobert
Avait sa culotte à l’envers
Le grand saint Éloi
Lui dit : ô mon roi
Votre Majesté est mal culottée
C’est vrai, lui dit le roi
Je vais la remettre à l’endroit` },
  'cadet-rousselle': { bpm: 132, keyscale: 'D major', timesignature: '6', verse: `Cadet Rousselle a trois maisons
Cadet Rousselle a trois maisons
Qui n’ont ni poutres ni chevrons
Qui n’ont ni poutres ni chevrons
C’est pour loger les hirondelles
Que direz-vous d’Cadet Rousselle ?
Ah, ah, ah, mais vraiment
Cadet Rousselle est bon enfant !` },
};
const base = {
  output_format: 'mp3',
  mp3_bitrate: 192,
  peak_clip: 10,
  inference_steps: 30,
  guidance_scale: 5,
  task_type: 'cover',
  audio_cover_strength: 0.8,
};
const style = 'punk rock, 1977 punk, raw distorted electric guitar power chords, fast downstrokes, driving bass guitar, pounding drums, garage recording, rebellious and energetic';
const shape = 'stop and go, quiet breakdown with bass and toms, build-up, faster final chorus';
const bandCaption = [style, 'instrumental, no vocals, loud lead guitar melody', shape].join(', ');
const sungCaption = [style, 'raspy male singer, clear French words, singer in front', shape].join(', ');
const requests = new Map();
for (const [song, { verse, ...metadata }] of Object.entries(songs)) {
  const lastLine = verse.split('\n').at(-1);
  const sungLyrics = [
    '[Intro]', '[Verse]\n' + verse, '[Break]', '[Bridge]\n' + verse,
    '[Build-up]', '[Chorus]\n' + verse + '\n' + lastLine, '[Outro]',
  ].join('\n\n');
  for (const [kind, seeds] of [['band', [7, 3]], ['sung', [3, 7]]]) {
    const src = song + '-' + kind + '-shape.mp3';
    accessSync(new URL('./sources/' + src, import.meta.url));
    const vocals = kind === 'sung'
      ? { caption: sungCaption, lyrics: sungLyrics, vocal_language: 'fr' }
      : { caption: bandCaption, lyrics: '[Instrumental]' };
    for (const seed of seeds) {
      const file = song + '-' + kind + '-s' + seed + '-08.json';
      requests.set(file, { ...base, ...metadata, ...vocals, seed, src });
    }
  }
}

const directory = new URL('./requests/', import.meta.url);
mkdirSync(directory, { recursive: true });
for (const old of readdirSync(directory)) rmSync(new URL(encodeURIComponent(old), directory), { recursive: true });
for (const [file, request] of requests) {
  writeFileSync(new URL(file, directory), JSON.stringify(request, null, 1) + '\n');
}
console.log(requests.size);
