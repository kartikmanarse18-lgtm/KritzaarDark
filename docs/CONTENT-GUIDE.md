# Content guide

## Claim tags (one per statement)
| Code | Tag | Meaning |
|---|---|---|
| `D` | Historically documented | Contemporary records, physical evidence or reliable research |
| `T` | Found in a historical text | A named text; proves the *belief/account* existed |
| `F` | Traditional folklore | Reported oral tradition |
| `E` | Reported encounter | A claimed experience; never verified |
| `M` | Modern interpretation | Later scholarly, religious, psychological or popular reading |
| `X` | Fictional representation | Novels, films, games |
| `U` | Disputed or unverified | Contested, contradicted or not yet checked |

Claims are tuples: `["F", "Text of at least 15 characters.", ["source-id"], {"note":"...", "needs_source":true, "case":"case-slug"}]`.
`D`/`T` claims **must** cite a source or carry `needs_source`. `T` cannot rest only on fiction.

## Dossier file (`content/entities/<slug>.json`)
Required: `id` (KTZ-ENT-####), `slug`, `name`, `names[]` (multilingual, with script), `tagline`, `summary`, `classifications[]`, `primary_classification`, `entity_type`, `traditions[]`, `region_label`, `regions[]` (ISO-3166 numeric `iso`, optional `lat`/`lon`), `earliest_period` (`ancient|early-written|medieval|c19-20|modern`), `earliest_documented`, `verification`, `sensitivity`, `origin_timeline[5]`, `sections{25}`, `versions[≥3]`, `features[]`, `timeline[]`, `passages[]`, `relationships[]`, `leads[]`.

Section keys: identity, etymology, origin, history, geography, appearance, nature, behaviour, powers, weaknesses, manifestations, habitat, victims, encounters, famous-cases, rituals, protection, variations, related-entities, religious-context, literature, historical-records, academic-research, modern-culture, bibliography (auto-built from citations).
If the record is empty use `{"gap": "Reason, e.g. no archival account located; NewspaperSG is the first lead.", "claims": []}`. The word "pending/TODO" is rejected.

## Source record (`content/sources.json`)
`id, title, author, type, level (1–6 or "F"), date, date_status, language, translation, repository, repo (ia|gutenberg|hathi|jstor|loc|worldcat → auto search link) or url, page_ref, copyright, reliability (high|medium|low|fiction), doc_note, context, citation_status`.
Never invent a URL. If you have no direct link, use `repo` for an honest repository search link.

## Verification checklist (plan step 5)
Source quality · attribution · copyright · cultural accuracy. For living indigenous or religious traditions use community sources first and set `sensitivity.level` to `living-tradition`. When fully checked set `verification.status` to `verified` and `citation_status` to `checked`.

## Original passages
`passages[]` entries stay `original: null` until text is transcribed from a named, rights-cleared scan. Public-domain text only, or short attributed quotes.
