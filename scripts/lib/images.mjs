// Collects openly licensed images for one entity. Pure apart from the injected `get(url)` (JSON fetcher), so it is
// unit-tested offline. Priority: Wikidata lead image > images used in the entity's own Wikipedia article >
// the Commons category > strict Commons text search. Anything from the first three is "trusted" (it was chosen by
// editors for THIS subject); search results must also pass the name + folklore-context test.
import { nameVariants, summaryIsAbout, pickWikipediaHit, imageIsRelevant, IMG_DENY } from './relevance.mjs';

const OK = /^(cc0|public domain|pd[- ]|pd$|cc[- ]by(?![- ]?(nc|nd))|cc[- ]by[- ]sa(?![- ]?(nc|nd)))/i;
const BAD = /(nc|nd|non-?commercial|no derivatives|fair use|copyrighted)/i;
const FILE_DENY = /\b(logo|map|flag|icon|stamp|coa|coat of arms|signature|symbol|ambox|question book|wiktionary|wikisource|wikiquote|disambig|edit-clear|padlock|folder|loupe|nuvola|crystal|gnome|oojs|screenshot|poster|cover)\b|\.(svg|webm|ogv|ogg|oga|mp3|pdf|tiff?|gif)$/i;
export const strip = h => String(h ?? '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const API = 'https://commons.wikimedia.org/w/api.php', ENW = 'https://en.wikipedia.org/w/api.php';
const qs = o => Object.entries(o).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
export const cleanTitle = t => String(t).replace(/^File:/i, '').replace(/\.(jpe?g|png|webp)$/i, '').replace(/_/g, ' ').replace(/\s*\(\d{6,}\)\s*$/, '').trim();

export function toCandidate(page, { trusted, name, aliases = [], source }) {
  const ii = page?.imageinfo?.[0]; if (!ii) return null;                      // not on Commons (e.g. non-free, en-wiki only)
  const m = ii.extmetadata || {};
  const lic = strip(m.LicenseShortName?.value);
  if (!OK.test(lic) || BAD.test(lic)) return null;
  if (!/^image\/(jpeg|png)$/.test(ii.mime) || (ii.width || 0) < (trusted ? 500 : 1000)) return null;
  if (FILE_DENY.test(page.title)) return null;
  const description = strip(m.ImageDescription?.value), categories = strip(m.Categories?.value).replace(/\|/g, ' ');
  if (IMG_DENY.test(page.title) || IMG_DENY.test(categories)) return null;
  if (!trusted && !imageIsRelevant({ title: page.title, description, categories }, name, aliases)) return null;
  return { title: page.title, caption: cleanTitle(page.title), description: description.slice(0, 200), url: ii.thumburl || ii.url, page: ii.descriptionurl, author: strip(m.Artist?.value) || 'Unknown', license: lic, licenseUrl: m.LicenseUrl?.value || '', width: ii.width, mime: ii.mime, source };
}

async function fileInfo(get, titles) {
  const out = [];
  for (let i = 0; i < titles.length; i += 40) {
    const chunk = titles.slice(i, i + 40);
    const r = await get(`${API}?${qs({ action: 'query', titles: chunk.join('|'), prop: 'imageinfo', iiprop: 'url|extmetadata|size|mime', iiurlwidth: 1100, format: 'json' })}`);
    out.push(...Object.values(r?.query?.pages || {}));
  }
  const order = new Map(titles.map((t, i) => [t.replace(/_/g, ' '), i]));
  return out.sort((a, b) => (order.get(a.title) ?? 999) - (order.get(b.title) ?? 999));
}

export async function resolveWikiTitle(get, names) {
  const variants = nameVariants(names[0], names.slice(1));
  for (const n of names) {
    try { const s = await get(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(n.replace(/ /g, '_'))}`); if (summaryIsAbout({ ...s, title: s.title || n }, variants)) return s.title || n; } catch { /* try next */ }
  }
  try { const s = await get(`${ENW}?${qs({ action: 'query', list: 'search', srsearch: `${names[0]} folklore OR mythology OR legend`, srlimit: 5, format: 'json', origin: '*' })}`); return pickWikipediaHit(s.query?.search, variants)?.title || null; } catch { return null; }
}

export async function collectImages({ get, name, aliases = [], wikiTitle = null, max = 8, log = () => {} }) {
  const seen = new Set(), out = [];
  const add = (cands, why) => { for (const c of cands) { if (!c || seen.has(c.title.replace(/_/g, ' ')) || out.length >= max) continue; seen.add(c.title.replace(/_/g, ' ')); out.push(c); } log(`   ${why}: total ${out.length}`); };
  const trusted = (pages, source) => pages.map(p => toCandidate(p, { trusted: true, name, aliases, source }));
  const attempt = async (label, fn) => { try { await fn(); } catch (e) { log(`   ${label} skipped: ${e.message}`); } };

  if (wikiTitle) {
    await attempt('wikidata lead image', async () => {
      const pp = await get(`${ENW}?${qs({ action: 'query', prop: 'pageprops', ppprop: 'wikibase_item', titles: wikiTitle, redirects: 1, format: 'json' })}`);
      const qid = Object.values(pp?.query?.pages || {})[0]?.pageprops?.wikibase_item; if (!qid) return;
      const c = await get(`https://www.wikidata.org/w/api.php?${qs({ action: 'wbgetclaims', entity: qid, property: 'P18', format: 'json' })}`);
      const files = (c?.claims?.P18 || []).map(x => 'File:' + x.mainsnak?.datavalue?.value).filter(f => f !== 'File:undefined');
      if (files.length) add(trusted(await fileInfo(get, files), 'wikidata'), 'wikidata lead image');
    });
    await attempt('wikipedia article images', async () => {
      const r = await get(`${ENW}?${qs({ action: 'query', prop: 'images', titles: wikiTitle, imlimit: 60, redirects: 1, format: 'json' })}`);
      const files = (Object.values(r?.query?.pages || {})[0]?.images || []).map(i => i.title).filter(t => !FILE_DENY.test(t));
      if (files.length) add(trusted(await fileInfo(get, files), 'wikipedia'), 'wikipedia article images');
    });
  }
  for (const cat of [...new Set([wikiTitle, name].filter(Boolean))]) {
    if (out.length >= max) break;
    await attempt(`commons category ${cat}`, async () => {
      const r = await get(`${API}?${qs({ action: 'query', list: 'categorymembers', cmtitle: `Category:${cat}`, cmtype: 'file', cmlimit: 40, format: 'json' })}`);
      const files = (r?.query?.categorymembers || []).map(x => x.title).filter(t => !FILE_DENY.test(t));
      if (files.length) add(trusted(await fileInfo(get, files), 'commons-category'), `commons category ${cat}`);
    });
  }
  if (out.length < max) await attempt('commons search', async () => {
    for (const q of [`${name} folklore`, name]) {
      const r = await get(`${API}?${qs({ action: 'query', generator: 'search', gsrnamespace: 6, gsrsearch: `${q} filetype:bitmap`, gsrlimit: 20, prop: 'imageinfo', iiprop: 'url|extmetadata|size|mime', iiurlwidth: 1100, format: 'json' })}`);
      add(Object.values(r?.query?.pages || {}).map(p => toCandidate(p, { trusted: false, name, aliases, source: 'commons-search' })), `commons search "${q}"`);
      if (out.length >= max) break;
    }
  });
  return out;
}
