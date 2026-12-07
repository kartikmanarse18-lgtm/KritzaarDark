// Builds <slug>.brief.md: everything an editor (or the chat assistant of their choice) needs to turn a research
// draft into a dossier that passes `npm run validate`. Deterministic, no AI, no network.
import { SECTIONS, ERAS, TAGS, LEVELS, SOURCE_TYPES } from '../../src/lib/schema.mjs';

const row = (...c) => `| ${c.map(x => String(x ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ')).join(' | ')} |`;

export function buildBrief(draft, { classifications = [], sources = [], profile = null } = {}) {
  const r = draft.research || {}, c = r.candidates || {};
  const cls = classifications.find(x => x.slug === draft.primary_classification);
  const cand = Object.values(c).flat().filter(x => x && x.url);
  const aliasNames = (draft.names || []).slice(1).map(n => `${n.name} (${n.lang || '?'})`).join(', ') || '—';
  return `# Writing brief: ${draft.name}

> Fill **content/entities/${draft.slug}.json** (after \`npm run promote -- ${draft.slug}\`) so that \`npm run check\` passes.
> Nothing below is verified. Candidate sources are leads, not citations: open each one, read it, and cite what it actually says.

## 0. Ground rules (enforced by the validator)
1. Every statement is a claim: \`["<TAG>", "text", ["source-id", ...]]\`. Tags: ${Object.entries(TAGS).map(([k, t]) => `**${k}** ${t.short.toLowerCase()}`).join(' · ')}.
2. \`D\` (documented) and \`T\` (in a text) claims **must** cite a source, or carry \`{"needs_source": true}\` as a 4th element.
3. Fill **all 25 sections**. If a section truly has no evidence, give \`"gap": "<a real reason>"\`. Never "pending/TBD".
4. At least **3 separately attributed versions**. Never merge them into one "definitive" story.
5. Five-era origin timeline. \`"unknown"\` is allowed. **Never invent an ancient date.**
6. Source reliability grades the *document*, not whether the supernatural claim is true. Never write that an entity is proven to exist.
7. Each claim is ≥ 15 characters of original prose. Do not paste Wikipedia or other copyrighted text.

## 1. What the research found
- **Classification:** ${cls ? `${cls.name} (\`${cls.slug}\`)` : draft.primary_classification} · **Tradition:** ${draft.region_label}
- **Aliases found (verify each):** ${aliasNames}
- **Wikipedia discovery note:** ${r.wikipedia ? `${r.wikipedia.title} — ${r.wikipedia.url} (use only to find real sources)` : 'no confident article match; research from primary and academic sources'}
- **Wikidata:** ${(r.wikidata || []).map(w => `${w.id} (${w.description || w.label})`).join('; ') || 'no confident match'}
- **Public-domain passage snippets found:** ${(r.passage_snippets || []).length}

## 2. Candidate sources (${cand.length})
${cand.length ? [row('Title', 'Author / date', 'Repository', 'Suggested level', 'Link'), row('---', '---', '---', '---', '---'), ...cand.slice(0, 40).map(x => row(x.title, [x.author, x.date].filter(Boolean).join(', '), x.repository, x.suggested_level, x.url))].join('\n') : '_No on-topic candidates were found automatically. Search the manual links in the draft (HathiTrust, JSTOR, Open Folklore, sacred-texts) before writing._'}

${(r.candidates_weak && Object.values(r.candidates_weak).flat().length) ? `Lower-confidence full-text hits (name not in the title) are stored under \`research.candidates_weak\` in the draft JSON.\n` : ''}
### Source record template (add each cited work to \`content/sources.json\`)
\`\`\`json
{ "id": "author-year", "title": "", "author": "", "type": "book", "level": 4, "date": "", "date_status": "to-verify",
  "language": "English", "translation": "n/a", "repository": "Internet Archive", "repo": "ia", "url": "",
  "page_ref": "chapter/pages, to confirm against a named scan", "copyright": "Public domain (published YYYY). Check the scan's terms.",
  "reliability": "medium", "doc_note": "What this document is, who made it, its bias and limits.", "context": "" }
\`\`\`
\`type\`: ${Object.keys(SOURCE_TYPES).join(' | ')} · \`level\`: ${Object.entries(LEVELS).map(([k, l]) => `${k}=${l.title.split(/[,(]/)[0].toLowerCase()}`).join(', ')} · \`reliability\`: high | medium | low | fiction

**Already in the archive (reuse these ids instead of duplicating):**
${sources.map(s => `\`${s.id}\``).join(' ')}

${profile?.libraries?.length ? `### Tradition-specific leads (${profile.keys.join(', ')})
Libraries and collections to search by hand. These are leads, not citations; open the text and cite what it says.
${profile.libraries.map(l => `- [${l.name}](${l.url}): ${l.note}`).join('\n')}
${profile.text_leads.length ? `\nTexts to check:\n${profile.text_leads.map(t => `- ${t}`).join('\n')}` : ''}
${profile.cautions.length ? `\n> **Care:** ${profile.cautions.join(' ')}` : ''}
` : ''}
## 3. The 25 sections to fill
${[row('#', 'key', 'cover'), row('---', '---', '---'), ...SECTIONS.map(s => row(s.n, '`' + s.key + '`', s.info))].join('\n')}

## 4. Origin timeline (exactly these five eras, in order)
${ERAS.map(e => `- \`${e.key}\` — ${e.title}: ${e.info} Status: \`documented | disputed | unknown\`; at least one claim, even if it says "no evidence found yet".`).join('\n')}

## 5. Other required fields
\`names\` (with language + script), \`tagline\`, \`summary\`, \`entity_type\`, \`traditions\`, \`regions\` (**3-digit ISO-3166 numeric** \`iso\`, lat/lon), \`earliest_period\`, \`earliest_documented\`, \`versions\` (≥ 3), \`timeline\`, \`features\`, \`passages\` (status \`pending-transcription\` is fine), \`relationships\` (targets must exist or be added to \`content/stubs.json\`), \`leads\`, \`sensitivity\` (check living traditions), \`verification.status\`: \`draft\`.

## 6. Finish
\`\`\`bash
npm run promote -- ${draft.slug}     # moves the draft into content/entities/
# write the dossier + add sources
npm run check                          # validate + build + link check
npm run quality                        # see what is still weak
\`\`\`
`;
}
