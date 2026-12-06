// Shared schema, constants and content loader. Used by build, validate and research scripts.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const CONTENT = path.join(ROOT, 'content');

// ---- Claim tags: every statement must carry exactly one (PDF §5, critical research rule) ----
export const TAGS = {
  D: { key: 'documented', label: 'Historically documented', short: 'Documented', help: 'Supported by contemporary records, physical evidence or reliable historical research.' },
  T: { key: 'historical-text', label: 'Found in a historical text', short: 'In a text', help: 'Appears in a named historical text. The text proves the belief or account existed, not that the entity does.' },
  F: { key: 'folklore', label: 'Traditional folklore', short: 'Folklore', help: 'Reported as traditional belief or oral tradition, as recorded by collectors.' },
  E: { key: 'encounter', label: 'Reported encounter', short: 'Encounter', help: 'A claimed personal experience or sighting. Reported, not verified.' },
  M: { key: 'modern', label: 'Modern interpretation', short: 'Modern', help: 'A later scholarly, religious, psychological or popular reinterpretation.' },
  X: { key: 'fiction', label: 'Fictional representation', short: 'Fiction', help: 'Appears in novels, films, games or other fiction. Evidence of reception only.' },
  U: { key: 'disputed', label: 'Disputed or unverified', short: 'Disputed', help: 'Contested by scholars, contradicted by sources, or not yet verified.' }
};
export const TAG_BY_KEY = Object.fromEntries(Object.values(TAGS).map(t => [t.key, t]));
export const TAG_CODES = Object.keys(TAGS);

// ---- The 25 dossier sections (PDF §2) ----
export const GROUPS = [
  { n: 1, title: 'Identity & classification' },
  { n: 2, title: 'Origin and historical evolution' },
  { n: 3, title: 'Physical descriptions' },
  { n: 4, title: 'Behaviour and characteristics' },
  { n: 5, title: 'Powers and attributed abilities' },
  { n: 6, title: 'Weaknesses and protection beliefs' },
  { n: 7, title: 'Encounters and reported sightings' },
  { n: 8, title: 'Cultural variations' },
  { n: 9, title: 'Historical manuscripts' },
  { n: 10, title: 'Academic interpretations' },
  { n: 11, title: 'References and source documents' }
];
export const SECTIONS = [
  [1, 'identity', 'Identity', 'Names, aliases, translations, classification', 1],
  [2, 'etymology', 'Etymology', 'Meaning and origin of the name', 1],
  [3, 'origin', 'Origin', 'Earliest known appearance and origin traditions', 2],
  [4, 'history', 'History', 'Historical development through centuries', 2],
  [5, 'geography', 'Geography', 'Countries, regions and communities', 8],
  [6, 'appearance', 'Appearance', 'Body, face, clothing, sounds, smell', 3],
  [7, 'nature', 'Nature', 'What kind of entity it is believed to be', 1],
  [8, 'behaviour', 'Behaviour', 'Habits, patterns, actions and temperament', 4],
  [9, 'powers', 'Powers', 'Abilities attributed in different traditions', 5],
  [10, 'weaknesses', 'Weaknesses', 'Vulnerabilities described in folklore', 6],
  [11, 'manifestations', 'Manifestations', 'Signs associated with its appearance', 4],
  [12, 'habitat', 'Habitat', 'Places associated with it', 4],
  [13, 'victims', 'Victims', 'Who it is traditionally believed to target', 4],
  [14, 'encounters', 'Encounters', 'Folklore accounts and reported experiences', 7],
  [15, 'famous-cases', 'Famous cases', 'Important historical and modern cases', 7],
  [16, 'rituals', 'Rituals', 'Associated ceremonies and practices', 6],
  [17, 'protection', 'Protection', 'Traditional protective beliefs', 6],
  [18, 'variations', 'Variations', 'Different versions across regions', 8],
  [19, 'related-entities', 'Related entities', 'Similar beings and related mythology', 8],
  [20, 'religious-context', 'Religious context', 'Role within relevant belief systems', 8],
  [21, 'literature', 'Literature', 'Mentions in books, texts and manuscripts', 9],
  [22, 'historical-records', 'Historical records', 'Newspapers, archival accounts and documents', 9],
  [23, 'academic-research', 'Academic research', 'Scholarly theories and interpretations', 10],
  [24, 'modern-culture', 'Modern culture', 'Films, games, stories and contemporary references', 8],
  [25, 'bibliography', 'Bibliography', 'Original sources, references and further reading', 11]
].map(([n, key, title, info, group]) => ({ n, key, title, info, group }));
export const SECTION_KEYS = SECTIONS.map(s => s.key);

// ---- Origin timeline eras (PDF §2) ----
export const ERAS = [
  { key: 'ancient', title: 'Ancient / earliest tradition', info: 'Earliest traceable oral tradition or historical reference.' },
  { key: 'early-written', title: 'Early written documentation', info: 'First identifiable written account, where available.' },
  { key: 'medieval', title: 'Medieval / early modern era', info: 'How religious, literary and regional interpretations developed.' },
  { key: 'c19-20', title: '19th–20th century', info: 'Folklore collections, colonial-era records, books and newspapers.' },
  { key: 'modern', title: 'Modern era', info: 'Modern sightings, internet folklore, films and contemporary reinterpretations.' }
];
export const ERA_KEYS = ERAS.map(e => e.key);
export const ERA_STATUS = ['documented', 'disputed', 'unknown'];

// ---- Source hierarchy (PDF §5) + an extra class for fiction/media ----
export const LEVELS = {
  1: { title: 'Primary historical sources', info: 'Original manuscripts, historical books, oral recordings, letters, archival newspapers and contemporary records.' },
  2: { title: 'Academic sources', info: 'Peer-reviewed research, folklore journals, historical research, anthropology and religious studies.' },
  3: { title: 'Established reference sources', info: 'Museum catalogues, university databases, national libraries and curated folklore collections.' },
  4: { title: 'Books and specialist publications', info: 'Published folklore collections, historical compilations, regional studies and specialist books.' },
  5: { title: 'Modern accounts', info: 'Newspaper articles, interviews, documented personal accounts and paranormal investigations.' },
  6: { title: 'Community and internet folklore', info: 'Forums, social media, personal stories and contemporary urban legends. Useful for discovering claims, not automatically reliable evidence.' },
  F: { title: 'Fiction & media (outside the evidence ladder)', info: 'Novels, films, games and plays. Evidence of how an entity was imagined and received, never of the entity itself.' }
};
export const RELIABILITY = {
  high: { label: 'Strong', info: 'Strong evidence for what the source claims to record (the belief, practice or object).' },
  medium: { label: 'Moderate', info: 'Useful, but filtered through bias, hindsight, editing or missing provenance.' },
  low: { label: 'Weak', info: 'Treat as a lead or an anecdote collection, not as support for a claim.' },
  fiction: { label: 'Fiction', info: 'A creative work. Documents reception, not belief.' }
};
export const SOURCE_TYPES = {
  manuscript: 'Manuscript / early text', book: 'Historical book', newspaper: 'Newspaper report', illustration: 'Historical illustration',
  'folklore-collection': 'Folklore collection', translation: 'Translation / transcription', academic: 'Academic publication',
  reference: 'Reference work', artifact: 'Artefact / museum object', film: 'Film / media', website: 'Web resource', oral: 'Oral recording'
};
// How library tabs group types (PDF Template D)
export const LIBRARY_GROUPS = [
  { key: 'manuscript', title: 'Scanned manuscripts & early texts', types: ['manuscript'] },
  { key: 'book', title: 'Historical books', types: ['book'] },
  { key: 'newspaper', title: 'Old newspaper reports', types: ['newspaper'] },
  { key: 'illustration', title: 'Historical illustrations & artefacts', types: ['illustration', 'artifact'] },
  { key: 'folklore-collection', title: 'Folklore collections', types: ['folklore-collection'] },
  { key: 'translation', title: 'Translations & transcriptions', types: ['translation'] },
  { key: 'academic', title: 'Academic publications', types: ['academic', 'reference'] },
  { key: 'media', title: 'Films & modern media', types: ['film', 'website', 'oral'] }
];
export const REL_TYPES = {
  variant: 'Regional variant', related: 'Related being', 'shared-origin': 'Shared origin', 'alt-name': 'Alternative name',
  opposed: 'Opposing / protective', adapted: 'Adapted into', influenced: 'Influenced by', 'literary-descendant': 'Literary descendant'
};
export const PERIODS = Object.fromEntries(ERAS.map(e => [e.key, e.title]));

const REPO_SEARCH = {
  ia: q => `https://archive.org/search?query=${q}`,
  gutenberg: q => `https://www.gutenberg.org/ebooks/search/?query=${q}`,
  hathi: q => `https://babel.hathitrust.org/cgi/ls?q1=${q}&a=srchls&anyall1=phrase&lmt=ft`,
  jstor: q => `https://www.jstor.org/action/doBasicSearch?Query=${q}`,
  loc: q => `https://www.loc.gov/search/?q=${q}`,
  worldcat: q => `https://search.worldcat.org/search?q=${q}`
};

export const readJSON = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const listJSON = dir => fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort().map(f => ({ file: f, path: path.join(dir, f) })) : [];

export function normClaim(c) {
  if (Array.isArray(c)) {
    const [code, text, src, opts] = c;
    const tag = TAGS[code]?.key ?? code;
    return { tag, text, src: Array.isArray(src) ? src : (src ? String(src).split(',').map(s => s.trim()) : []), ...(opts || {}) };
  }
  const tag = TAGS[c.tag]?.key ?? c.tag;
  return { ...c, tag, src: c.src || [] };
}
export function normSection(v) {
  if (v == null) return { claims: [] };
  if (Array.isArray(v)) return { claims: v.map(normClaim) };
  return { ...v, claims: (v.claims || []).map(normClaim) };
}

export function sourceLink(s) {
  if (s.url) return { url: s.url, kind: s.url_kind || 'direct' };
  if (s.repo && REPO_SEARCH[s.repo]) {
    const q = encodeURIComponent(`${s.title.replace(/\(.*?\)/g, '').slice(0, 90)} ${(s.author || '').split(/[;,&]/)[0]}`.trim());
    return { url: REPO_SEARCH[s.repo](q), kind: 'search' };
  }
  return { url: null, kind: 'none' };
}

export function loadContent({ includeDrafts = false } = {}) {
  const classifications = readJSON(path.join(CONTENT, 'taxonomy/classifications.json'));
  const sourcesRaw = readJSON(path.join(CONTENT, 'sources.json'));
  const sources = sourcesRaw.map(s => ({ ...s, link: sourceLink(s) }));
  const sourceById = Object.fromEntries(sources.map(s => [s.id, s]));
  const stubs = fs.existsSync(path.join(CONTENT, 'stubs.json')) ? readJSON(path.join(CONTENT, 'stubs.json')) : [];
  const queue = fs.existsSync(path.join(CONTENT, 'queue.json')) ? readJSON(path.join(CONTENT, 'queue.json')) : [];

  const entities = listJSON(path.join(CONTENT, 'entities')).map(({ file, path: p }) => {
    const raw = readJSON(p);
    const sections = {};
    for (const k of SECTION_KEYS) sections[k] = normSection(raw.sections?.[k]);
    const origin_timeline = (raw.origin_timeline || []).map(e => ({ ...e, claims: (e.claims || []).map(normClaim) }));
    const e = { ...raw, _file: file, sections, origin_timeline };
    e.versions = (raw.versions || []).map(v => ({ ...v, src: v.src || [] }));
    e.encounters = raw.encounters || [];
    e.timeline = raw.timeline || [];
    e.features = raw.features || [];
    e.relationships = raw.relationships || [];
    e.leads = raw.leads || [];
    e.passages = raw.passages || [];
    e.names = raw.names || [];
    const sp = path.join(CONTENT, 'stories', `${raw.slug}.json`), ap = path.join(CONTENT, 'audio', `${raw.slug}.json`);
    e.story = fs.existsSync(sp) ? readJSON(sp) : null;
    e.audio = fs.existsSync(ap) ? readJSON(ap) : null;
    e.regions = raw.regions || [];
    // derived
    const used = new Set();
    const tagCount = Object.fromEntries(Object.values(TAGS).map(t => [t.key, 0]));
    let claimTotal = 0, needsSource = 0;
    const eatClaims = cl => cl.forEach(c => { claimTotal++; tagCount[c.tag] = (tagCount[c.tag] || 0) + 1; c.src.forEach(s => used.add(s)); if (c.needs_source) needsSource++; });
    SECTION_KEYS.forEach(k => eatClaims(sections[k].claims));
    origin_timeline.forEach(o => eatClaims(o.claims));
    e.versions.forEach(v => v.src.forEach(s => used.add(s)));
    e.encounters.forEach(x => (x.src || []).forEach(s => used.add(s)));
    e.timeline.forEach(x => (x.src || []).forEach(s => used.add(s)));
    e.features.forEach(x => (x.src || []).forEach(s => used.add(s)));
    e.passages.forEach(x => x.source && used.add(x.source));
    e.source_ids = [...used].filter(id => sourceById[id]);
    e.counts = {
      sources: e.source_ids.length, claims: claimTotal, needs_source: needsSource, tags: tagCount,
      sections_filled: SECTION_KEYS.filter(k => sections[k].claims.length || sections[k].gap || k === 'bibliography').length,
      primary_sources: e.source_ids.filter(id => sourceById[id].level === 1).length,
      academic_sources: e.source_ids.filter(id => sourceById[id].level === 2).length,
      passages: e.passages.length
    };
    return e;
  });
  const entityBySlug = Object.fromEntries(entities.map(e => [e.slug, e]));

  const cases = listJSON(path.join(CONTENT, 'cases')).map(({ file, path: p }) => {
    const c = readJSON(p);
    const used = new Set();
    (c.witnesses || []).forEach(w => (w.src || []).forEach(s => used.add(s)));
    (c.explanations || []).forEach(w => (w.src || []).forEach(s => used.add(s)));
    (c.timeline || []).forEach(w => (w.src || []).forEach(s => used.add(s)));
    (c.src || []).forEach(s => used.add(s));
    return { ...c, _file: file, source_ids: [...used].filter(id => sourceById[id]), witnesses: c.witnesses || [], explanations: c.explanations || [], timeline: c.timeline || [], leads: c.leads || [], entities: c.entities || [] };
  });

  const drafts = includeDrafts ? listJSON(path.join(CONTENT, 'drafts')).map(({ file, path: p }) => ({ ...readJSON(p), _file: file })) : [];

  // reverse indexes for sources
  for (const s of sources) {
    s.cited_by = entities.filter(e => e.source_ids.includes(s.id)).map(e => e.slug);
    s.cited_in_cases = cases.filter(c => c.source_ids.includes(s.id)).map(c => c.slug);
    s.passages = entities.flatMap(e => e.passages.filter(p => p.source === s.id).map(p => ({ ...p, entity: e.slug })));
  }
  return { classifications, sources, sourceById, entities, entityBySlug, cases, stubs, queue, drafts };
}

export const slugify = s => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
