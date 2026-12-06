# Kritzaar — The Forbidden Archive

*A Global Encyclopedia of Folklore, Spirits, Entities & Unexplained History.*
> Some things are remembered for a reason.

A dark, deeply sourced static website plus a GitHub-only research pipeline. **No servers, no database, no AI API calls, no tokens.**

| What | Where |
|---|---|
| 8 launch dossiers (25 sections each, every claim tagged and sourced) | `content/entities/` |
| 9 case files, 46 source records, 12 classifications | `content/cases/`, `content/sources.json`, `content/taxonomy/` |
| 50-dossier research plan (8 written + 42 queued, incl. Indian-folklore picks) | `content/queue.json` |
| Site generator, dark design system | `src/` |
| Validator, research engine, queue tools | `scripts/` |
| Deploy, validate, research and weekly-queue workflows | `.github/workflows/` |
| Setup, content guide, architecture | `docs/` |

## Quick start
```bash
npm ci
npm run check     # validate content, build, check every internal link
npm run dev       # build and serve at http://localhost:8080
```
**Go live:** follow [`docs/SETUP.md`](docs/SETUP.md) (GitHub repo → Cloudflare Pages → your domain, about 10 minutes).

## The honest status
All launch dossiers are **editorial drafts**. Sources are real works, but bibliographic details and page numbers still need confirming against named scans, so citations show "to be checked", unsourced statements show "source needed", and passages show "awaiting verified transcription". The Editorial dashboard (`/admin/`) lists everything left to verify. See [`docs/CONTENT-GUIDE.md`](docs/CONTENT-GUIDE.md).

## Core rules (enforced by `npm run validate`)
1. Every statement has exactly one of seven tags and a source, or an explicit `needs_source` flag.
2. 25 sections per dossier, each filled or given a real gap reason.
3. Five-era origin timeline; "unknown" is allowed, invented ancient dates are not.
4. At least three separately attributed versions per entity; never one merged "definitive" story.
5. Source reliability grades the *document*, never the supernatural claim.
6. Case files need witnesses and at least two competing explanations.


## Listening experience
Every entity with a `content/stories/<slug>.json` has an 8-episode narrated horror experience at `/entity/<slug>/listen/` (subtitles, dread-driven visuals, evidence panel, resume). See [docs/NARRATION.md](docs/NARRATION.md) for how to add recorded voice-over later.
