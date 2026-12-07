// Content validator. Fails the build on rule violations from the plan (sourcing, tags, 25 sections, no invented dates).
import fs from 'node:fs';
import path from 'node:path';
import { loadContent, TAGS, TAG_BY_KEY, SECTION_KEYS, ERA_KEYS, ERA_STATUS, LEVELS, RELIABILITY, SOURCE_TYPES, REL_TYPES, CONTENT, ROOT, readJSON } from '../src/lib/schema.mjs';

const errors = [], warnings = [];
const err = (w, m) => errors.push(`${w}: ${m}`);
const warn = (w, m) => warnings.push(`${w}: ${m}`);

const data = loadContent({ includeDrafts: true });
const { classifications, sources, sourceById, entities, entityBySlug, cases, stubs, queue, drafts } = data;
const classSlugs = new Set(classifications.map(c => c.slug));
const stubSlugs = new Set(stubs.map(s => s.slug));
const caseSlugs = new Set(cases.map(c => c.slug));
const BANNED = /\b(scientifically proven|proven to exist|definitive(ly)? (true|real)|undeniable proof)\b/i;

// sources
const ids = new Set();
for (const s of sources) {
  const w = `source ${s.id}`;
  if (ids.has(s.id)) err(w, 'duplicate id'); ids.add(s.id);
  for (const k of ['title', 'author', 'type', 'date', 'language', 'copyright', 'reliability', 'doc_note']) if (!s[k]) err(w, `missing ${k}`);
  if (!SOURCE_TYPES[s.type]) err(w, `bad type ${s.type}`);
  if (!LEVELS[s.level]) err(w, `bad level ${s.level}`);
  if (!RELIABILITY[s.reliability]) err(w, `bad reliability ${s.reliability}`);
  if (s.level === 'F' && s.reliability !== 'fiction') err(w, 'fiction-class sources must have reliability "fiction"');
  if (!s.cited_by.length && !s.cited_in_cases.length) warn(w, 'not cited by any entity or case');
}

const seenSlugs = new Set(), seenIds = new Set();
for (const e of entities) {
  const w = `entity ${e.slug}`;
  if (!/^KTZ-ENT-\d{4}$/.test(e.id)) err(w, 'id must look like KTZ-ENT-0001');
  if (seenIds.has(e.id)) err(w, 'duplicate id'); seenIds.add(e.id);
  if (seenSlugs.has(e.slug)) err(w, 'duplicate slug'); seenSlugs.add(e.slug);
  if (e._file !== `${e.slug}.json`) err(w, `file name must be ${e.slug}.json`);
  for (const k of ['name', 'tagline', 'summary', 'primary_classification', 'entity_type', 'region_label', 'earliest_period', 'verification']) if (!e[k]) err(w, `missing ${k}`);
  for (const c of e.classifications) if (!classSlugs.has(c)) err(w, `unknown classification ${c}`);
  if (!e.classifications.includes(e.primary_classification)) err(w, 'primary_classification must be listed in classifications');
  if (!ERA_KEYS.includes(e.earliest_period)) err(w, `bad earliest_period ${e.earliest_period}`);
  if (!['draft', 'in-review', 'verified'].includes(e.verification?.status)) err(w, 'verification.status must be draft | in-review | verified');
  if (!e.regions.length) err(w, 'needs at least one region');

  // 25 sections
  for (const k of SECTION_KEYS) if (!(k in (readJSON(path.join(CONTENT, 'entities', e._file)).sections || {}))) err(w, `missing section ${k}`);
  for (const k of SECTION_KEYS) {
    const s = e.sections[k];
    if (k === 'bibliography') continue;
    if (!s.claims.length && !s.gap) err(w, `section ${k} has no claims and no explicit gap note`);
    if (s.gap && /pending|todo|tbd/i.test(s.gap)) err(w, `section ${k}: gap must state a real reason, not a placeholder`);
  }
  // claims
  const checkClaim = (c, where) => {
    if (!TAG_BY_KEY[c.tag]) return err(w, `${where}: bad tag "${c.tag}"`);
    if (!c.text || c.text.length < 15) err(w, `${where}: claim text too short`);
    if (BANNED.test(c.text)) err(w, `${where}: claims supernatural proof — Kritzaar documents beliefs, it does not prove entities exist`);
    for (const s of c.src) if (!sourceById[s]) err(w, `${where}: unknown source "${s}"`);
    if ((c.tag === 'documented' || c.tag === 'historical-text') && !c.src.length && !c.needs_source) err(w, `${where}: "${c.tag}" claim needs a source (or needs_source:true)`);
    if (c.tag === 'historical-text' && c.src.length && c.src.every(s => sourceById[s]?.level === 'F')) err(w, `${where}: 'found in a historical text' cannot rest only on fiction`);
    if (c.tag === 'fiction' && c.src.length && !c.src.some(s => sourceById[s]?.level === 'F')) warn(w, `${where}: fiction claim cites no fiction/media source`);
    if (c.case && !caseSlugs.has(c.case)) err(w, `${where}: unknown case ${c.case}`);
  };
  for (const k of SECTION_KEYS) e.sections[k].claims.forEach((c, i) => checkClaim(c, `${k}[${i}]`));
  // origin timeline: five eras, never invent ancient dates
  const eras = e.origin_timeline.map(o => o.era);
  if (JSON.stringify(eras) !== JSON.stringify(ERA_KEYS)) err(w, `origin_timeline must contain exactly these eras in order: ${ERA_KEYS.join(', ')}`);
  e.origin_timeline.forEach(o => {
    if (!ERA_STATUS.includes(o.status)) err(w, `origin_timeline ${o.era}: bad status`);
    if (!o.claims.length) err(w, `origin_timeline ${o.era}: needs a claim (state explicitly if unknown)`);
    o.claims.forEach((c, i) => checkClaim(c, `origin ${o.era}[${i}]`));
    if (o.status === 'unknown' && o.claims.some(c => c.tag === 'documented')) err(w, `origin ${o.era}: status unknown but a claim is tagged documented`);
    if (o.status === 'unknown' && o.claims.some(c => /\b(in|around|circa|c\.)\s*\d{3,4}\b/i.test(c.text) && c.tag !== 'disputed')) warn(w, `origin ${o.era}: unknown era contains a year — check you are not inventing a date`);
  });
  if (e.earliest_documented && e.earliest_documented.year == null && !/not established|unknown|not yet/i.test(e.earliest_documented.label)) warn(w, 'earliest_documented has no year; label should say so');
  // versions (critical research rule): preserve distinct attributed versions
  if (e.versions.length < 3) err(w, 'needs at least 3 separately attributed versions (critical research rule)');
  e.versions.forEach(v => { if (!v.label || !v.summary) err(w, 'version needs label and summary'); v.src.forEach(s => !sourceById[s] && err(w, `version "${v.label}": unknown source ${s}`)); });
  // other lists
  e.timeline.forEach(t => { if (t.tag && !TAGS[t.tag] && !TAG_BY_KEY[t.tag]) err(w, `timeline bad tag ${t.tag}`); (t.src || []).forEach(s => !sourceById[s] && err(w, `timeline: unknown source ${s}`)); });
  e.features.forEach(f => (f.src || []).forEach(s => !sourceById[s] && err(w, `feature: unknown source ${s}`)));
  e.passages.forEach(p => { if (!sourceById[p.source]) err(w, `passage ${p.id}: unknown source`); if (p.original && !p.locator) err(w, `passage ${p.id}: transcription needs a locator`); });
  e.relationships.forEach(r => {
    if (!REL_TYPES[r.type]) err(w, `relationship bad type ${r.type}`);
    if (!entityBySlug[r.to] && !stubSlugs.has(r.to)) err(w, `relationship target "${r.to}" is neither an entity nor a listed stub (add it to content/stubs.json)`);
  });
  e.regions.forEach(r => { if (!/^\d{3}$/.test(r.iso)) err(w, `region ${r.country}: iso must be a 3-digit ISO-3166 numeric code`); });
  if (!e.leads.length && e.verification.status !== 'verified') warn(w, 'no research leads recorded');
  if (e.counts.needs_source) warn(w, `${e.counts.needs_source} claims flagged needs_source`);
}

for (const c of cases) {
  const w = `case ${c.slug}`;
  if (!/^KTZ-CASE-\d{4}$/.test(c.id)) err(w, 'bad id');
  if (c._file !== `${c.slug}.json`) err(w, 'file name must match slug');
  if (!classSlugs.has(c.classification)) err(w, 'unknown classification');
  c.entities.forEach(s => !entityBySlug[s] && err(w, `unknown entity ${s}`));
  if (c.explanations.length < 2) err(w, 'needs at least two competing explanations (PDF: Case Files)');
  if (!c.witnesses.length) err(w, 'needs a witness account entry (state who reports it)');
  [...c.witnesses, ...c.explanations].forEach(x => (x.src || []).forEach(s => !sourceById[s] && err(w, `unknown source ${s}`)));
  (c.src || []).forEach(s => !sourceById[s] && err(w, `unknown source ${s}`));
}

// ---- tellings (content/stories) ----
{
  const codes = new Set(['D', 'T', 'F', 'E', 'M', 'X', 'U']);
  for (const e of entities) {
    const st = e.story; if (!st) continue; const w = `story ${e.slug}`;
    for (const k of ['title', 'subtitle', 'hook', 'intro_note']) if (!st[k]) err(w, `missing ${k}`);
    if (!Array.isArray(st.rules) || st.rules.length < 3) err(w, 'needs at least 3 "rules"');
    if (!st.paragraphs?.length || st.paragraphs.length < 12) err(w, 'needs at least 12 narration paragraphs');
    (st.paragraphs || []).forEach(([t, d], i) => { if (!t || !(d >= 1 && d <= 5)) err(w, `paragraph ${i + 1}: needs text and a dread level 1-5`); });
    if (!(st.anchors || []).some(a => a[0] === 'X')) err(w, 'anchors must include an X (invented) entry saying what is fiction');
    (st.anchors || []).forEach((a, i) => { if (!codes.has(a[0])) err(w, `anchor ${i + 1}: unknown tag ${a[0]}`); (a[2] || []).forEach(s => !sourceById[s] && err(w, `anchor ${i + 1}: unknown source ${s}`)); if (a[0] === 'D' && !(a[2] || []).length) err(w, `anchor ${i + 1}: a documented claim needs a source`); });
    if (/\bproven?\b/i.test(JSON.stringify(st.paragraphs))) warn(w, 'the word "proven" appears in the narration');
  }
}

queue.forEach(q => { if (entityBySlug[q.slug]) warn(`queue ${q.slug}`, 'already published — remove from queue'); if (!classSlugs.has(q.classification)) err(`queue ${q.slug}`, 'unknown classification'); });
if (entities.length + queue.length < 50) warn('roadmap', `only ${entities.length + queue.length} entities planned; the plan targets 50`);

// drafts (lenient): schema shape only
for (const d of drafts) {
  const w = `draft ${d._file}`;
  if (!d.slug || !d.name) err(w, 'needs slug and name');
  if (d.verification?.status !== 'research-draft') warn(w, 'drafts should have verification.status = research-draft');
  if (entityBySlug[d.slug]) warn(w, 'a published entity with this slug already exists');
}

// ---- image galleries: every published picture must carry attribution and a recognised open licence ----
{
  const gdir = path.join(ROOT, 'content/images'), gf = path.join(gdir, 'gallery.json');
  if (fs.existsSync(gf)) {
    const gal = JSON.parse(fs.readFileSync(gf, 'utf8')), slugs = new Set(entities.map(e => e.slug));
    for (const [slug, items] of Object.entries(gal)) {
      if (!slugs.has(slug)) warn(`gallery ${slug}`, 'no entity with this slug');
      for (const g of items) {
        if (!fs.existsSync(path.join(gdir, g.file))) continue;                       // deleted = rejected, ignored
        if (!g.author || !g.license || !g.source) err(`gallery ${slug}/${g.file}`, 'needs author, license and source (attribution is a licence condition)');
        if (g.license && !/^(cc0|public domain|pd|cc[- ]by)/i.test(g.license) || /(nc|nd)\b/i.test(g.license || '')) err(`gallery ${slug}/${g.file}`, `licence "${g.license}" is not an allowed open licence`);
      }
    }
  }
}
const lenient = process.argv.includes('--drafts-only');
console.log(`Checked ${entities.length} entities, ${cases.length} cases, ${sources.length} sources, ${drafts.length} drafts.`);
warnings.forEach(x => console.log('  warn  ' + x));
if (errors.length) { errors.forEach(x => console.error('  ERROR ' + x)); console.error(`\n${errors.length} error(s).`); process.exit(lenient ? 0 : 1); }
console.log('Validation passed.');
