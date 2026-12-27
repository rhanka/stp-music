# Sound listening page

Static page (`index.html` + `catalogue.json` + `audio/`) to say go / no go on game sounds, on a phone.

## Publishing
Public static page (GitHub Pages): publish `index.html`, `catalogue.json`, `audio/*.mp3` and `prompts/*`. Keep it free of quotes, names of people involved and local paths; only the credit lines required by the licences name authors. Rejected pieces are not published.

## Verdicts
Kept in the browser (`localStorage`) only. The "Copier ma réponse" button produces one line per verdict (`Son <id> : go|no go — comment`); a verdict is recorded once it is pasted in the conversation and carried into `catalogue.json` (`initialVerdict`: `{"verdict":"go"}`).

## Adding a batch (3 steps)
1. Copy the mp3 files into `audio/` (and any prompt into `prompts/`).
2. Add the entries to `catalogue.json` with a new `batch` date (and new styles if needed). Raise `version` when a sound's file changes.
3. Run `node build-fragment.mjs && engram build --fragment engram.fragment.json --graph engram.graph.json`, then republish.

## Traceability and limits
- Style labels are **provisional**: no sound-style ontology exists yet in the design system. They are unverified by a listening analysis.
- `engram.fragment.json` / `engram.graph.json`: sounds, styles, models/authors, licences, prompts.
- Third-party excerpts keep their licence; the credit line is shown under each item.
