# Narration & the listening experience

Every entity with a file in `content/stories/<slug>.json` gets a **listen page** at `/entity/<slug>/listen/` with 8 episodes:

| # | Episode | Source of the words |
|---|---|---|
| 1 | The Telling | `content/stories/<slug>.json` (hand-written horror, `dread` 1–5 per paragraph) — ends by sorting what was real from what was invented |
| 2 | Where It Came From | dossier: etymology, origin, history, origin timeline |
| 3 | What It Looks Like | identity, appearance, manifestations |
| 4 | What It Does | nature, behaviour, powers, victims, habitat, weaknesses, protection, rituals |
| 5 | Those Who Met It | encounters, famous cases + case-file explanations |
| 6 | Every Version | variations, geography, religious context, preserved versions |
| 7 | Its Kin, and Its Afterlife | related entities, modern culture |
| 8 | The Evidence and the Truth | literature, historical records, academic research, open leads, verification status |

Episodes 2–8 are generated from the dossier at build time. Each claim is spoken with an honest lead-in ("This part is documented.", "The folklore says:", "In fiction:", "This is disputed.") and shows its sources in the evidence panel as it is read. Nothing new is invented, and no API is called.

## How narration plays
1. **Recorded narration** (best): if `content/audio/<slug>.json` exists and lists a file for an episode, that file plays and the subtitles follow it.
2. **Browser voice**: otherwise the visitor's own text-to-speech voice reads each line.
3. **Silent reading mode**: if no voice exists, lines advance on a timer.
Nothing plays until the visitor presses a button. Position and finished episodes are remembered in the browser (localStorage), and "Continue" appears on the home page.

## Adding your voice later
1. `npm run narration` writes a recording script per episode to `narration/<slug>/ep-N.txt` (one line per beat, with the dread level and `[pause]` cues) and an `audio.template.json`.
2. Record each episode and save as `content/audio/<slug>/ep1.mp3 … ep8.mp3`.
3. Copy `narration/<slug>/audio.template.json` to `content/audio/<slug>.json`, set `narrator`, and fill the `file` names. Optionally fill `beats` with each beat's start time in seconds for exact subtitle sync (if left out, sync is estimated from word counts).
4. Commit. The build copies the audio into `dist/audio/<slug>/` and the player uses it.

Mp3 files are large for git; keep episodes ~64–96 kbps mono, or host them in Cloudflare R2 and set `file` to a full URL path you control.

## Adding a telling for a new entity
Create `content/stories/<slug>.json` (see an existing one): `title, subtitle, hook, rules[], intro_note, paragraphs[[text, dread]], anchors[[tag, text, srcIds, note]]`. Anchors must include an `X` entry naming what is invented. `npm run validate` enforces this. Keep living traditions respectful (set `sensitivity` on the entity).

## Limits
Audio does not continue across full page loads (it is a static site); everything — evidence, transcript, other tellings — is on the listen page so listeners do not need to leave.
