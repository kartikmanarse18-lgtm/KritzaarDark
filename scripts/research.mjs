#!/usr/bin/env node
// Kritzaar Research Engine (no AI, no API keys).
// Steps 1–4 of the plan: entity discovery, multi-source research, source extraction, research synthesis scaffolding.
// Step 5 (human verification) happens in the pull request. Nothing here is published automatically.
//
// Usage: node scripts/research.mjs --name "Vetala" [--slug vetala] [--tradition Indian] [--classification undead-death]
//                                  [--aliases "Baital,Betaal"] [--out content/drafts] [--fixtures test/fixtures.json]
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, SECTIONS, ERAS, slugify, readJSON } from '../src/lib/schema.mjs';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, arr) => x.startsWith('--') ? [...a, [x.slice(2), arr[i + 1]?.startsWith('--') || arr[i + 1] == null ? 'true' : arr[i + 1]]] : a, []));
const name = (args.name || '').trim();
if (!name) { console.error('Missing --name'); process.exit(2); }
const slug = args.slug || slugify(name);
const tradition = args.tradition || '';
const classification = args.classification || 'unexplained-cases';
const aliasesIn = (args.aliases || '').split(',').map(s => s.trim()).filter(Boolean);
const outDir = path.resolve(ROOT, args.out || 'content/drafts');
const repo = process.env.GITHUB_REPOSITORY || 'YOUR-GITHUB-USER/forbidden-archive';
const UA = `KritzaarArchiveResearch/1.0 (+https://github.com/${repo}; research draft generator)`;
const fixtures = args.fixtures ? readJSON(path.resolve(ROOT, args.fixtures)) : null;
const log = (...m) => console.log('[research]', ...m);
const q = encodeURIComponent;
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function http(url, { json = true, text = false, timeout = 25000 } = {}) {
  if (fixtures) { const k = Object.keys(fixtures).find(k => url.includes(k)); if (!k) throw new Error('no fixture for ' + url); return fixtures[k]; }
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeout);
      const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: json ? 'application/json' : '*/*' }, signal: ctl.signal }); clearTimeout(t);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return text ? await r.text() : await r.json();
    } catch (e) { if (attempt) throw e; await sleep(1500); }
  }
}
const safe = async (label, fn, fallback) => { try { const v = await fn(); log(`ok   ${label}`); return v; } catch (e) { log(`skip ${label}: ${e.message}`); return fallback; } };

const searchTerms = [name, ...aliasesIn].filter(Boolean);
const folkloreQ = `("${name}") AND (folklore OR mythology OR legend OR spirit OR demon OR ghost)`;

// ---------- 1. Entity discovery: aliases, regional variants, multilingual names ----------
const wikipedia = await safe('wikipedia', async () => {
  const s = await http(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${q(name + ' folklore OR mythology OR legend')}&srlimit=3&format=json&origin=*`);
  const hit = s.query?.search?.[0]; if (!hit) return null;
  const title = hit.title;
  const sum = await http(`https://en.wikipedia.org/api/rest_v1/page/summary/${q(title.replace(/ /g, '_'))}`);
  const ll = await safe('wikipedia langlinks', () => http(`https://en.wikipedia.org/w/api.php?action=query&prop=langlinks&titles=${q(title)}&lllimit=60&format=json&origin=*`), null);
  const langlinks = Object.values(ll?.query?.pages || {})[0]?.langlinks?.map(l => ({ lang: l.lang, name: l['*'] })) || [];
  return { title, url: sum.content_urls?.desktop?.page, extract: sum.extract, description: sum.description, langlinks, license: 'Text from Wikipedia, CC BY-SA 4.0. Discovery aid only: do not paste into a dossier; locate and cite the underlying sources.' };
}, null);

const wikidata = await safe('wikidata', async () => {
  const s = await http(`https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${q(name)}&language=en&limit=5&format=json&origin=*`);
  const out = [];
  for (const r of (s.search || []).slice(0, 3)) {
    const e = await http(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${r.id}&props=aliases|labels|descriptions&format=json&origin=*`);
    const ent = e.entities?.[r.id]; if (!ent) continue;
    out.push({ id: r.id, label: ent.labels?.en?.value, description: ent.descriptions?.en?.value, aliases: Object.entries(ent.aliases || {}).flatMap(([lang, arr]) => arr.map(a => ({ lang, name: a.value }))).slice(0, 40), labels: Object.entries(ent.labels || {}).map(([lang, v]) => ({ lang, name: v.value })).slice(0, 40) });
  }
  return out;
}, []);

// ---------- 2. Multi-source research ----------
const archive = await safe('internet archive', async () => {
  const j = await http(`https://archive.org/advancedsearch.php?q=${q(folkloreQ + ' AND mediatype:texts')}&fl%5B%5D=identifier&fl%5B%5D=title&fl%5B%5D=creator&fl%5B%5D=date&fl%5B%5D=language&sort%5B%5D=date+asc&rows=20&output=json`);
  return (j.response?.docs || []).map(d => ({ id: d.identifier, title: d.title, author: [].concat(d.creator || []).join('; '), date: d.date?.slice(0, 10), language: [].concat(d.language || []).join(', '), url: `https://archive.org/details/${d.identifier}`, repository: 'Internet Archive', suggested_level: '1 or 4 — decide by date and edition', rights: 'Check item page' }));
}, []);
const loc = await safe('library of congress', async () => {
  const j = await http(`https://www.loc.gov/search/?q=${q(name)}&fo=json&c=15`);
  return (j.results || []).map(r => ({ title: r.title, date: r.date, url: r.url || r.id, repository: 'Library of Congress', type: [].concat(r.original_format || r.format || []).join(', '), suggested_level: '3 (curated national collection); items may be Level 1 primary', rights: r.rights_advisory || r.rights || 'Check item page' }));
}, []);
const gutendex = await safe('gutendex', async () => {
  const j = await http(`https://gutendex.com/books/?search=${q(name)}`);
  return (j.results || []).slice(0, 15).map(b => ({ id: b.id, title: b.title, author: (b.authors || []).map(a => a.name).join('; '), languages: b.languages, downloads: b.download_count, url: `https://www.gutenberg.org/ebooks/${b.id}`, text_url: b.formats?.['text/plain; charset=utf-8'] || b.formats?.['text/plain; charset=us-ascii'] || b.formats?.['text/plain'], repository: 'Project Gutenberg', suggested_level: '4 (public-domain book) — or 1 if a contemporary account', rights: 'Public domain in the US; check other jurisdictions' }));
}, []);
const openlibrary = await safe('open library', async () => {
  const j = await http(`https://openlibrary.org/search.json?q=${q(name + ' folklore')}&limit=10&fields=key,title,author_name,first_publish_year`);
  return (j.docs || []).map(d => ({ title: d.title, author: (d.author_name || []).join('; '), date: d.first_publish_year, url: `https://openlibrary.org${d.key}`, repository: 'Open Library', suggested_level: '4', rights: 'Check edition' }));
}, []);
const wikisource = await safe('wikisource', async () => {
  const j = await http(`https://en.wikisource.org/w/api.php?action=query&list=search&srsearch=${q(name)}&srlimit=8&format=json&origin=*`);
  return (j.query?.search || []).map(r => ({ title: r.title, url: `https://en.wikisource.org/wiki/${q(r.title.replace(/ /g, '_'))}`, repository: 'Wikisource', suggested_level: '1 or 4 — check the underlying work', rights: 'Underlying work is generally public domain; check.' }));
}, []);
const crossref = await safe('crossref', async () => {
  const j = await http(`https://api.crossref.org/works?query.bibliographic=${q(name + ' folklore mythology')}&rows=12&select=DOI,title,author,issued,container-title,type`);
  return (j.message?.items || []).map(w => ({ title: [].concat(w.title || [])[0], author: (w.author || []).map(a => `${a.given || ''} ${a.family || ''}`.trim()).join('; '), date: w.issued?.['date-parts']?.[0]?.[0], journal: [].concat(w['container-title'] || [])[0], url: `https://doi.org/${w.DOI}`, doi: w.DOI, repository: 'Crossref (publisher record)', suggested_level: '2 (academic) if peer-reviewed', rights: 'Publisher rights; link and cite only' }));
}, []);

// ---------- 3. Source extraction: public-domain passages (context snippets for human review) ----------
const snippets = [];
if (!fixtures || fixtures['__gutenberg_text__']) {
  const pat = new RegExp(`\\b${[name, ...aliasesIn].map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')}\\b`, 'gi');
  for (const b of gutendex.filter(b => b.text_url && b.languages?.includes('en')).slice(0, 4)) {
    await safe(`extract ${b.title}`, async () => {
      const txt = fixtures ? fixtures['__gutenberg_text__'] : await http(b.text_url, { json: false, text: true, timeout: 40000 });
      let m, n = 0; const seen = [];
      while ((m = pat.exec(txt)) && n < 5) {
        if (seen.some(p => Math.abs(p - m.index) < 1500)) continue; seen.push(m.index); n++;
        const s = txt.slice(Math.max(0, m.index - 260), m.index + 340).replace(/\s+/g, ' ').trim();
        snippets.push({ source: b.title, author: b.author, gutenberg_id: b.id, url: b.url, offset: m.index, snippet: s, note: 'Context snippet for human review. Locate the page/chapter in a named scan before using. Public-domain text; quote briefly and attribute.' });
      }
    }, null);
    await sleep(800);
  }
}

// ---------- 4. Synthesis scaffolding (deterministic; no model) ----------
const allAliases = new Map();
const addAlias = (n, lang, src) => { if (n && n.toLowerCase() !== name.toLowerCase() && !allAliases.has(n.toLowerCase())) allAliases.set(n.toLowerCase(), { name: n, lang: lang || '', source: src }); };
aliasesIn.forEach(a => addAlias(a, '', 'requested'));
wikidata.forEach(w => { w.aliases.forEach(a => addAlias(a.name, a.lang, 'wikidata')); w.labels.forEach(a => addAlias(a.name, a.lang, 'wikidata label')); });
wikipedia?.langlinks.forEach(l => addAlias(l.name, l.lang, 'wikipedia language link'));

const gapText = 'Pending research — to be written from cited sources by a human editor. Do not publish with this placeholder.';
const sections = Object.fromEntries(SECTIONS.map(s => [s.key, { claims: [], gap: gapText }]));
const draft = {
  id: 'KTZ-ENT-XXXX', slug, name: name, names: [{ name, lang: 'und', script: 'Latin', kind: 'primary' }, ...[...allAliases.values()].slice(0, 25).map(a => ({ name: a.name, lang: a.lang, script: 'to verify', kind: `candidate alias (${a.source})` }))],
  tagline: 'TO WRITE', summary: wikipedia?.description ? `Draft note — ${wikipedia.description}. Replace with an original, sourced summary.` : 'TO WRITE',
  classifications: [classification], primary_classification: classification, entity_type: 'TO DECIDE', traditions: tradition ? [tradition] : [], region_label: tradition || 'TO DECIDE', regions: [], earliest_period: 'c19-20',
  earliest_documented: { year: null, label: 'Not established — fill in only from a cited source. Never invent a date.' },
  added: new Date().toISOString().slice(0, 10),
  verification: { status: 'research-draft', note: 'Generated by the Kritzaar research workflow. Not verified. Requires human review of source quality, attribution, copyright and cultural accuracy.' },
  sensitivity: { level: 'standard', note: 'Review whether this belongs to a living indigenous or religious tradition; if so prioritise community sources.' },
  origin_timeline: ERAS.map(e => ({ era: e.key, status: 'unknown', claims: [['U', `No evidence collected yet for: ${e.title}.`, []]] })),
  sections, versions: [], features: [], timeline: [], passages: [], relationships: [], locations: [],
  leads: [{ text: 'Read the candidate sources in the `research` block and promote the good ones into content/sources.json with full citation details.' }],
  research: {
    generated_at: new Date().toISOString(), engine: 'scripts/research.mjs (no AI)', queries: { name, aliases: aliasesIn, folklore_query: folkloreQ },
    wikipedia, wikidata, candidates: { internet_archive: archive, library_of_congress: loc, project_gutenberg: gutendex.map(({ text_url, ...r }) => r), open_library: openlibrary, wikisource, crossref },
    passage_snippets: snippets,
    manual_search_links: [
      ['HathiTrust full-text', `https://babel.hathitrust.org/cgi/ls?q1=${q(name)}&a=srchls&anyall1=phrase&lmt=ft`], ['JSTOR', `https://www.jstor.org/action/doBasicSearch?Query=${q(name)}`], ['Open Folklore', `https://openfolklore.org/`], ['Internet Sacred Text Archive', 'https://www.sacred-texts.com/'], ['Digital Scriptorium', 'https://www.digital-scriptorium.org/'], ['Library of Congress search', `https://www.loc.gov/search/?q=${q(name)}`], ['Internet Archive full text', `https://archive.org/search?query=${q('"' + name + '"')}&sin=TXT`]
    ].map(([label, url]) => ({ label, url }))
  }
};

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, `${slug}.json`), JSON.stringify(draft, null, 1) + '\n');

// Pull-request brief with the human verification checklist (plan step 5).
const sec = (title, rows) => rows.length ? `\n### ${title} (${rows.length})\n${rows.slice(0, 12).map(r => `- ${r.title || r.label} — ${[r.author, r.date].filter(Boolean).join(', ')} ${r.url ? `[link](${r.url})` : ''}`).join('\n')}\n` : `\n### ${title}\n_No results (or the service was unreachable)._\n`;
const md = `# Research draft: ${name}

Generated ${draft.research.generated_at} by the Kritzaar research workflow (no AI, no API keys). **Nothing here is verified.**

${wikipedia ? `**Discovery note** (Wikipedia, CC BY-SA — a discovery aid only): ${wikipedia.description || wikipedia.title} — ${wikipedia.url}\n` : ''}
**Candidate aliases:** ${[...allAliases.values()].slice(0, 20).map(a => `${a.name} (${a.lang || '?'})`).join(', ') || '_none found_'}
${sec('Internet Archive (oldest first)', archive)}${sec('Library of Congress', loc)}${sec('Project Gutenberg', gutendex)}${sec('Open Library', openlibrary)}${sec('Wikisource', wikisource)}${sec('Academic (Crossref)', crossref)}
### Public-domain passage snippets: ${snippets.length}

## Human verification checklist
- [ ] Source quality: each source graded (level 1–6 or fiction) and reliability assessed *as a document*, not as proof of the claim
- [ ] Attribution: every statement tagged (documented / historical text / folklore / encounter / modern / fiction / disputed) and cited
- [ ] Contradictions and regional versions preserved separately, not merged into one story
- [ ] Earliest date: stated only from a cited source, or explicitly "unknown"
- [ ] Copyright: public-domain status checked; modern translations and scans not copied
- [ ] Cultural accuracy: living indigenous or religious traditions checked against community sources
- [ ] All 25 sections filled or given an explicit, reasoned gap note
- [ ] \`npm run validate\` passes after moving the file to \`content/entities/\` (\`npm run promote -- ${slug}\`)
`;
fs.writeFileSync(path.join(outDir, `${slug}.md`), md);
log(`wrote ${path.relative(ROOT, path.join(outDir, slug + '.json'))} — ${archive.length + loc.length + gutendex.length + openlibrary.length + wikisource.length + crossref.length} candidates, ${snippets.length} snippets, ${allAliases.size} aliases`);
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `slug=${slug}\n`);
