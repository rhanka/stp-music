# Bands: one of our scores played in another style

How we turn a free tune into a version that sounds like a band. State on 30 December 2026: the style is found, the instrumental version is being made. No band version is published yet.

## Tools

| Part | What | Licence |
|---|---|---|
| Music model | [ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5), variant `acestep-v15-sft`, Q8_0 | MIT |
| Text encoder | Qwen3-Embedding-0.6B, Q8_0 | Apache 2.0 |
| Runner | [acestep.cpp](https://github.com/ServeurpersoCom/acestep.cpp) at `dea01b490beb0a58dfd6d4b8d37bfb8392236176` | MIT |
| Files | `Serveurperso/ACE-Step-1.5-GGUF` on Hugging Face, revision `666ac70204440867d8c01ba4b119cc79c95b370a`; sizes and SHA-256 in [files.tsv](files.tsv) | MIT, Apache 2.0 |

It runs on our own computer, on the processor: 20 s of music took 80 s without style guidance, and the most memory measured was 2.8 GB. With guidance each step is computed twice. The model card allows commercial use of the music. Its authors state that the training data is licensed, royalty-free, public domain or synthetic: this is their statement, we have not verified it.

The gentle versions use no model: they are notes played with recorded instruments.

## Method

1. Read an old score of the tune ([catalogue](../catalogue/WORKS.md)) and write its notes.
2. Render our own arrangement. It is the only audio ever given to the model: never a recording of others.
3. Describe the style in words. No name of a band or an artist.
4. Play the request: `bash play.sh <acestep.cpp> <models> requests/punk-instrumental.json <our render>`.
5. Check that the tune is there: `node tune-check.mjs <audio>` (part of the time when the note of the tune is the strongest).
6. Blind listening by a model that hears audio (Gemini), under a neutral file name: it must name the style by itself. A model that is told the answer agrees with it.
7. The owner listens and decides. Nothing is published before.

Build of the runner: `cmake -S . -B build -DCMAKE_BUILD_TYPE=Release && cmake --build build`.

## What we learned with "Le furet"

| Trial | Settings | Blind listening | Owner |
|---|---|---|---|
| Sampled guitars, no model | | | refused: not realistic |
| Cover of our guitar version | guidance off, strength 0.6 | blues rock | heavy metal, not punk |
| Cover of our gentle version, 1977 punk | guidance off, strength 0.7; tune strongest 41 % of the time (gentle version: 85 %) | jazz funk | refused |
| Same, pop punk (20 %) and ska punk (35 %) | guidance off | not done | refused, style not wanted |
| From words only, no singer | guidance 7 | funk rock | not sent |
| From words only, shouted lyrics ([request](requests/punk-sung.json)) | guidance 5 | punk rock, tune recognised | "this is punk", but no lyrics wanted |
| Cover of our gentle version, instrumental ([request](requests/punk-instrumental.json)) | guidance 5, strength 0.6 | running | |

- `guidance_scale` is off by default in this runner. Without it the description of the style hardly counts. Use about 5.
- One seed each: these are single trials, not statistics.
- Known defects: metallic cymbals and shouts, silent letters pronounced ("furette"), hard start and end. A loop for a game is still to be made.
- Not tried: the part of the model that plans the piece (`acestep-5Hz-lm`).

## Credits to show

"Music: traditional, score of 1870. Arrangement: STP Games. Band version generated with ACE-Step 1.5."
