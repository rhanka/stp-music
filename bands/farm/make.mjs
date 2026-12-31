// Writes the requests of a batch: several works and several methods at once. node bands/farm/make.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
const dir = new URL('./requests/', import.meta.url); mkdirSync(dir, { recursive: true });
const base = { task_type: 'text2music', timesignature: '4', output_format: 'mp3', mp3_bitrate: 192, peak_clip: 10, inference_steps: 30, guidance_scale: 5, seed: 7 };
const punk = 'punk rock, 1977 punk, raw distorted electric guitar power chords, fast downstrokes, driving bass guitar, pounding fast drums, crash cymbals, garage recording, aggressive, rebellious, energetic, short and loud';
const sung = `${punk}, shouted gang vocals, raspy male singer`, alone = `${punk}, instrumental, no vocals, loud lead guitar melody`;
const shape = ', stop and go, quiet breakdown with bass and toms, build-up, faster frantic final chorus';
const song = (a, b) => `[Intro - Drum fill]\n\n[Verse]\n${a}\n\n[Chorus]\n${b}\n\n[Breakdown - bass and toms]\n${a}\n\n[Final Chorus - faster, gang vocals]\n${b}\n${b}\n\n[Outro - Final chord]`;
const F = 'Il court, il court, le furet\nLe furet du bois, mesdames\nIl court, il court, le furet\nLe furet du bois joli', G = 'Il est passé par ici\nIl repassera par là';
const out = {
  // the ferret, sung: free, then following the tune played by the guitars
  'furet-sung-7': { duration: 45, bpm: 180, keyscale: 'Bb major', caption: sung + shape, lyrics: song(F, G), vocal_language: 'fr', seed: 21 },
  'furet-sung-tune-soft': { task_type: 'cover-nofsq', src: 'furet-riff.mp3', bpm: 185, keyscale: 'A major', caption: sung, lyrics: `[Verse]\n${F}\n\n[Chorus]\n${G}\n\n[Verse]\n${F}`, vocal_language: 'fr', audio_cover_strength: 0.25 },
  'furet-sung-tune-strong': { task_type: 'cover-nofsq', src: 'furet-riff.mp3', bpm: 185, keyscale: 'A major', caption: sung, lyrics: `[Verse]\n${F}\n\n[Chorus]\n${G}\n\n[Verse]\n${F}`, vocal_language: 'fr', audio_cover_strength: 0.6 },
  'furet-sung-cover': { task_type: 'cover', src: 'furet-riff.mp3', bpm: 185, keyscale: 'A major', caption: sung, lyrics: `[Verse]\n${F}\n\n[Chorus]\n${G}\n\n[Verse]\n${F}`, vocal_language: 'fr', audio_cover_strength: 0.7 },
  // the ferret without a voice, three sources
  'furet-band-three-parts': { task_type: 'cover-nofsq', src: 'furet-three-parts.mp3', bpm: 185, keyscale: 'A major', caption: alone + shape, lyrics: '[Instrumental]', audio_cover_strength: 0.4 },
  'furet-band-flowing': { task_type: 'cover-nofsq', src: 'furet-flowing.mp3', bpm: 185, keyscale: 'A major', caption: alone, lyrics: '[Instrumental]', audio_cover_strength: 0.4 },
  // other old songs, sung
  'cadet-rousselle': { duration: 45, bpm: 176, keyscale: 'G major', caption: sung + shape, vocal_language: 'fr', lyrics: song('Cadet Rousselle a trois maisons\nQui n\'ont ni poutres ni chevrons\nC\'est pour loger les hirondelles\nQue direz-vous d\'Cadet Rousselle', 'Ah, ah, ah, oui vraiment\nCadet Rousselle est bon enfant') },
  alouette: { duration: 45, bpm: 184, keyscale: 'G major', caption: sung + shape, vocal_language: 'fr', lyrics: song('Alouette, gentille alouette\nAlouette, je te plumerai\nJe te plumerai la tête\nEt la tête, et la tête', 'Alouette, alouette, oh\nAlouette, gentille alouette') },
  dagobert: { duration: 45, bpm: 180, keyscale: 'D major', caption: sung + shape, vocal_language: 'fr', lyrics: song('Le bon roi Dagobert\nA mis sa culotte à l\'envers\nLe grand saint Éloi\nLui dit : ô mon roi', 'Votre Majesté est mal culottée\nC\'est vrai, lui dit le roi\nJe vais la remettre à l\'endroit') },
  avignon: { duration: 45, bpm: 188, keyscale: 'A major', caption: sung + shape, vocal_language: 'fr', lyrics: song('Sur le pont d\'Avignon\nL\'on y danse, l\'on y danse\nSur le pont d\'Avignon\nL\'on y danse tous en rond', 'Les beaux messieurs font comme ça\nEt puis encore comme ça') },
  // race pieces without a voice, with a shape
  'race-stop-and-go': { duration: 45, bpm: 190, keyscale: 'E minor', seed: 11, caption: `${punk}, instrumental, no vocals, catchy two-note guitar riff, simple singable lead guitar hook repeated${shape}`, lyrics: '[Intro - Drum fill]\n\n[Riff]\n\n[Lead Guitar - catchy hook]\n\n[Stop]\n\n[Breakdown - bass and toms]\n\n[Build-up]\n\n[Lead Guitar - catchy hook, faster]\n\n[Outro - Final chord]' },
  'race-surf-punk': { duration: 45, bpm: 176, keyscale: 'E minor', seed: 12, caption: `${punk}, instrumental, no vocals, twangy surf lead guitar melody with spring reverb, tom rolls${shape}`, lyrics: '[Intro - Tom roll]\n\n[Lead Guitar - catchy melody]\n\n[Breakdown - bass and toms]\n\n[Lead Guitar - catchy melody, faster]\n\n[Outro - Final chord]' },
  // pinball tables for teenagers and adults
  'pinball-nine-worlds': { duration: 45, bpm: 150, keyscale: 'D minor', caption: 'nordic folk metal, epic, heavy distorted guitars, double bass drums, war drums, hurdy-gurdy and nyckelharpa melody, dark, powerful, instrumental, no vocals, breakdown, gallop finale', lyrics: '[Instrumental]' },
  'pinball-treasure-island': { duration: 45, bpm: 160, keyscale: 'D minor', caption: 'pirate folk punk, accordion and fiddle lead melody, distorted guitars, upright bass, stomping drums, rowdy, sea shanty, instrumental, no vocals, stops, accelerating finale', lyrics: '[Instrumental]' },
};
for (const [n, o] of Object.entries(out)) writeFileSync(new URL(`${n}.json`, dir), JSON.stringify({ ...base, ...o }, null, 1) + '\n');
console.log(Object.keys(out).length);
