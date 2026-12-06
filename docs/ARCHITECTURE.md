# Architecture

**Static site, content as data, GitHub as the whole backend.** The plan's database design maps to files so no database or API is needed:

| Plan table | Here |
|---|---|
| entities, aliases, cultures, versions, sections | `content/entities/*.json` (`names`, `regions`, `versions`, `sections`) |
| claims, claim_sources | `sections.*.claims[]` (tag + `src[]`), many-to-many with the registry |
| sources, passages | `content/sources.json`, `entities[].passages[]` |
| encounters, locations | `content/cases/*.json`, `entities[].locations/regions` |
| relationships | `entities[].relationships[]` (+ `content/stubs.json` for unwritten targets) |
| timeline events, translations | `entities[].timeline/features`, `passages[].translation` |
| search | `dist/data/search.json`, scored in the browser |

Build: `src/build.mjs` reads and normalises content (`src/lib/schema.mjs`), renders ~90 HTML pages, copies fonts from npm (self-hosted, no CDN), pre-renders the world map SVG with d3-geo, and writes sitemap, robots and Cloudflare `_headers`. Runtime JS (`app.js`, no dependencies) only enhances: search, filters, map panel, network layout, ambient sound (WebAudio, off by default).

Why not Supabase/Next.js yet: the plan's own advice is depth before scale. At 50 dossiers a repo is faster, free, reviewable and permanent. If volume grows, `loadContent()` is the single seam to swap for a database.

Automation: see `docs/SETUP.md` §5. Security: issue text only reaches scripts through environment variables, input is sanitised, issue-triggered runs are limited to trusted authors, nothing publishes without a merged PR.
