# Writing brief: Kuchisake-onna

> Fill **content/entities/kuchisake-onna.json** (after `npm run promote -- kuchisake-onna`) so that `npm run check` passes.
> Nothing below is verified. Candidate sources are leads, not citations: open each one, read it, and cite what it actually says.

## 0. Ground rules (enforced by the validator)
1. Every statement is a claim: `["<TAG>", "text", ["source-id", ...]]`. Tags: **D** documented · **T** in a text · **F** folklore · **E** encounter · **M** modern · **X** fiction · **U** disputed.
2. `D` (documented) and `T` (in a text) claims **must** cite a source, or carry `{"needs_source": true}` as a 4th element.
3. Fill **all 25 sections**. If a section truly has no evidence, give `"gap": "<a real reason>"`. Never "pending/TBD".
4. At least **3 separately attributed versions**. Never merge them into one "definitive" story.
5. Five-era origin timeline. `"unknown"` is allowed. **Never invent an ancient date.**
6. Source reliability grades the *document*, not whether the supernatural claim is true. Never write that an entity is proven to exist.
7. Each claim is ≥ 15 characters of original prose. Do not paste Wikipedia or other copyrighted text.

## 1. What the research found
- **Classification:** Ghosts & Human Spirits (`ghosts-human-spirits`) · **Tradition:** Japanese
- **Aliases found (verify each):** 裂嘴女 (zh), 嘴裂女 (zh), 口裂け女 (zh), 口裂女 (zh), 입 찢어진 여자 (ko), 빨간 마스크 괴담 (ko), 쿠치사케온나 (ko), 빨간마스크 (ko), Máscara Roja (es), Mascarilla Roja (es), Cubrebocas Rojo (es), Boca Cortada (es), Boca Rota (es), Reboca (es), Kuchisakeonna (th), Wanita bermulut robek (id), Ppalgan maseukeu-ui yeo-in (en), Red Mask (en), Slit-Mouthed Woman (en), Chatalie (en), 裂口女 (zh-hans), 빨간 마스크 (ko), Кутисакэ-онна (ru), สาวปากฉีก (th), Kucsiszake-onna (hu)
- **Wikipedia discovery note:** Kuchisake-onna — https://en.wikipedia.org/wiki/Kuchisake-onna (use only to find real sources)
- **Wikidata:** Q482610 (Japanese/korean urban legend)
- **Public-domain passage snippets found:** 0

## 2. Candidate sources (1)
| Title | Author / date | Repository | Suggested level | Link |
| --- | --- | --- | --- | --- |
| URBAN LEGEND KUCHISAKE ONNA | Muhammad Naufal Akbar; Pitri Haryanti, 2022 | Crossref (publisher record) | 2 (academic) if peer-reviewed | https://doi.org/10.34010/mhd.v2i2.8268 |

Lower-confidence full-text hits (name not in the title) are stored under `research.candidates_weak` in the draft JSON.

### Source record template (add each cited work to `content/sources.json`)
```json
{ "id": "author-year", "title": "", "author": "", "type": "book", "level": 4, "date": "", "date_status": "to-verify",
  "language": "English", "translation": "n/a", "repository": "Internet Archive", "repo": "ia", "url": "",
  "page_ref": "chapter/pages, to confirm against a named scan", "copyright": "Public domain (published YYYY). Check the scan's terms.",
  "reliability": "medium", "doc_note": "What this document is, who made it, its bias and limits.", "context": "" }
```
`type`: manuscript | book | newspaper | illustration | folklore-collection | translation | academic | reference | artifact | film | website | oral · `level`: 1=primary historical sources, 2=academic sources, 3=established reference sources, 4=books and specialist publications, 5=modern accounts, 6=community and internet folklore, F=fiction & media  · `reliability`: high | medium | low | fiction

**Already in the archive (reuse these ids instead of duplicating):**
`skeat-1900` `winstedt-1951` `film-pontianak-1957` `film-pontianak-harum-2004` `film-kuntilanak-2006` `lysaght-1986` `croker-1825` `wilde-1887` `odonnell-1920` `fanshawe-memoirs` `cogad-todd-1867` `campbell-1900` `film-darby-1959` `brightman-1988` `marano-1982` `cooper-1933` `johnston-1995` `jesuit-relations` `dcb-fiddler` `blackwood-1910` `film-antlers-2021` `film-ravenous-1999` `heessel-2002` `black-green-1992` `wiggermann-2000` `louvre-pazuzu` `blatty-1971` `film-exorcist-1973` `sahagun-florentine` `kirtley-1960` `loc-llorona-2021` `anaya-1984` `cisneros-1991` `film-curse-llorona-2019` `film-llorona-2019` `anuman-1968` `film-inhuman-kiss-2019` `chajes-2003` `trachtenberg-1939` `vital-gilgulim` `josephus-antiquities` `ansky-dybbuk` `film-dybbuk-1937` `film-possession-2012` `foster-2015` `tsunemitsu-1993`

### Tradition-specific leads (japanese)
Libraries and collections to search by hand. These are leads, not citations; open the text and cite what it says.
- [Aozora Bunko](https://www.aozora.gr.jp/): Public-domain Japanese literature.
- [NDL Digital Collections](https://dl.ndl.go.jp/): National Diet Library scans.
- [Lafcadio Hearn, Kwaidan (1904)](https://www.gutenberg.org/ebooks/search/?query=kwaidan): Public-domain retellings; literary, not field records.

Texts to check:
- Konjaku Monogatari, Kojiki and Nihon Shoki for early yokai and kami; Yanagita Kunio's 'Tono Monogatari' (1910) for folk belief. Check translation rights.


## 3. The 25 sections to fill
| # | key | cover |
| --- | --- | --- |
| 1 | `identity` | Names, aliases, translations, classification |
| 2 | `etymology` | Meaning and origin of the name |
| 3 | `origin` | Earliest known appearance and origin traditions |
| 4 | `history` | Historical development through centuries |
| 5 | `geography` | Countries, regions and communities |
| 6 | `appearance` | Body, face, clothing, sounds, smell |
| 7 | `nature` | What kind of entity it is believed to be |
| 8 | `behaviour` | Habits, patterns, actions and temperament |
| 9 | `powers` | Abilities attributed in different traditions |
| 10 | `weaknesses` | Vulnerabilities described in folklore |
| 11 | `manifestations` | Signs associated with its appearance |
| 12 | `habitat` | Places associated with it |
| 13 | `victims` | Who it is traditionally believed to target |
| 14 | `encounters` | Folklore accounts and reported experiences |
| 15 | `famous-cases` | Important historical and modern cases |
| 16 | `rituals` | Associated ceremonies and practices |
| 17 | `protection` | Traditional protective beliefs |
| 18 | `variations` | Different versions across regions |
| 19 | `related-entities` | Similar beings and related mythology |
| 20 | `religious-context` | Role within relevant belief systems |
| 21 | `literature` | Mentions in books, texts and manuscripts |
| 22 | `historical-records` | Newspapers, archival accounts and documents |
| 23 | `academic-research` | Scholarly theories and interpretations |
| 24 | `modern-culture` | Films, games, stories and contemporary references |
| 25 | `bibliography` | Original sources, references and further reading |

## 4. Origin timeline (exactly these five eras, in order)
- `ancient` — Ancient / earliest tradition: Earliest traceable oral tradition or historical reference. Status: `documented | disputed | unknown`; at least one claim, even if it says "no evidence found yet".
- `early-written` — Early written documentation: First identifiable written account, where available. Status: `documented | disputed | unknown`; at least one claim, even if it says "no evidence found yet".
- `medieval` — Medieval / early modern era: How religious, literary and regional interpretations developed. Status: `documented | disputed | unknown`; at least one claim, even if it says "no evidence found yet".
- `c19-20` — 19th–20th century: Folklore collections, colonial-era records, books and newspapers. Status: `documented | disputed | unknown`; at least one claim, even if it says "no evidence found yet".
- `modern` — Modern era: Modern sightings, internet folklore, films and contemporary reinterpretations. Status: `documented | disputed | unknown`; at least one claim, even if it says "no evidence found yet".

## 5. Other required fields
`names` (with language + script), `tagline`, `summary`, `entity_type`, `traditions`, `regions` (**3-digit ISO-3166 numeric** `iso`, lat/lon), `earliest_period`, `earliest_documented`, `versions` (≥ 3), `timeline`, `features`, `passages` (status `pending-transcription` is fine), `relationships` (targets must exist or be added to `content/stubs.json`), `leads`, `sensitivity` (check living traditions), `verification.status`: `draft`.

## 6. Finish
```bash
npm run promote -- kuchisake-onna     # moves the draft into content/entities/
# write the dossier + add sources
npm run check                          # validate + build + link check
npm run quality                        # see what is still weak
```
