// Write the sung-guide batch. Run with node bands/farm/make.mjs.
import { mkdirSync, writeFileSync } from 'node:fs';

const dir = new URL('./requests/', import.meta.url);
mkdirSync(dir, { recursive: true });
const base = { output_format: 'mp3', mp3_bitrate: 192, peak_clip: 10, inference_steps: 30, guidance_scale: 5, seed: 7 };
const punk = 'punk rock, 1977 punk, raw distorted electric guitar power chords, fast downstrokes, driving bass guitar, pounding fast drums, crash cymbals, garage recording, aggressive, rebellious, energetic, short and loud';
const caption = `${punk}, shouted gang vocals, raspy male singer`;

// In 6/8, the BPM counts dotted-quarter beats.
const songs = {
  "furet": { bpm: 176, keyscale: "D major", timesignature: "2", lyrics: `[Verse]
Il court, il court, le furet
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
  "cadet-rousselle": { bpm: 180, keyscale: "D major", timesignature: "6", lyrics: `[Verse]
Cadet Rousselle a trois maisons
Cadet Rousselle a trois maisons
Qui n’ont ni poutres ni chevrons
Qui n’ont ni poutres ni chevrons
C’est pour loger les hirondelles
Que direz-vous d’Cadet Rousselle ?
Ah, ah, ah, mais vraiment
Cadet Rousselle est bon enfant !

Cadet Rousselle a trois maisons
Cadet Rousselle a trois maisons
Qui n’ont ni poutres ni chevrons
Qui n’ont ni poutres ni chevrons
C’est pour loger les hirondelles
Que direz-vous d’Cadet Rousselle ?
Ah, ah, ah, mais vraiment
Cadet Rousselle est bon enfant !` },
  "dagobert": { bpm: 180, keyscale: "A major", timesignature: "6", lyrics: `[Verse]
Le bon roi Dagobert
Avait sa culotte à l’envers
Le bon roi Dagobert
Avait sa culotte à l’envers
Le grand saint Éloi
Lui dit : ô mon roi
Votre Majesté est mal culottée
C’est vrai, lui dit le roi
Je vais la remettre à l’endroit

Le bon roi Dagobert
Avait sa culotte à l’envers
Le bon roi Dagobert
Avait sa culotte à l’envers
Le grand saint Éloi
Lui dit : ô mon roi
Votre Majesté est mal culottée
C’est vrai, lui dit le roi
Je vais la remettre à l’endroit` },
  "avignon": { bpm: 184, keyscale: "D major", timesignature: "2", lyrics: `[Verse]
Sur le pont d’Avignon
L’on y danse, l’on y danse
Sur le pont d’Avignon
L’on y danse tout en rond
Les beaux m’sieurs font comm’ ça
Les belles dames font comm’ ça
Sur le pont d’Avignon
L’on y danse, l’on y danse
Sur le pont d’Avignon
L’on y danse tout en rond

Sur le pont d’Avignon
L’on y danse, l’on y danse
Sur le pont d’Avignon
L’on y danse tout en rond
Les beaux m’sieurs font comm’ ça
Les belles dames font comm’ ça
Sur le pont d’Avignon
L’on y danse, l’on y danse
Sur le pont d’Avignon
L’on y danse tout en rond` },
};
const variants = [
  ['nofsq-05', 'cover-nofsq', 0.5],
  ['nofsq-08', 'cover-nofsq', 0.8],
  ['cover-08', 'cover', 0.8],
];

for (const [song, metadata] of Object.entries(songs)) {
  for (const [variant, task_type, audio_cover_strength] of variants) {
    const request = {
      ...base,
      ...metadata,
      task_type,
      src: `${song}-guide.mp3`,
      caption,
      vocal_language: 'fr',
      audio_cover_strength,
    };
    writeFileSync(new URL(`${song}-guide-${variant}.json`, dir), JSON.stringify(request, null, 1) + '\n');
  }
}
console.log(Object.keys(songs).length * variants.length);
