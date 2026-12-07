#!/usr/bin/env node
// Finds openly licensed images (Wikimedia Commons) for each entity and saves them with credits.
// Runs in GitHub Actions (the build sandbox has no access to Commons). A human reviews the PR before anything is published.
// Usage: node scripts/fetch-images.mjs [slug]   |   env IMAGE_FIXTURE=file.json to test offline
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, loadContent, readJSON } from '../src/lib/schema.mjs';
import { imageIsRelevant } from './lib/relevance.mjs';

const OK = /^(cc0|public domain|pd[- ]|cc[- ]by(?![- ]?(nc|nd))|cc[- ]by[- ]sa(?![- ]?(nc|nd)))/i;
const BAD = /(nc|nd|non-?commercial|no derivatives|fair use|copyrighted)/i;
const strip = h => String(h || '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

export function pick(pages, name, aliases = []) {
  const words = name.toLowerCase().replace(/^the /, '').split(/\s+/);
  return Object.values(pages || {}).map(p => {
    const ii = p.imageinfo?.[0]; if (!ii) return null; const m = ii.extmetadata || {};
    const lic = strip(m.LicenseShortName?.value); if (!OK.test(lic) || BAD.test(lic)) return null;
    if (!/^image\/(jpeg|png)$/.test(ii.mime) || ii.width < 1000) return null;
    if (/\b(logo|map|flag|diagram|icon|stamp|coa)\b/i.test(p.title)) return null;
    // must really be a picture OF the entity (name present + folklore/art context, no memes/cosplay/wildlife)
    if (!imageIsRelevant({ title: p.title, description: strip(m.ImageDescription?.value), categories: strip(m.Categories?.value).replace(/\|/g, ' ') }, name, aliases)) return null;
    const hit = words.filter(w => p.title.toLowerCase().includes(w)).length;
    return { title: p.title, url: ii.thumburl || ii.url, page: ii.descriptionurl, author: strip(m.Artist?.value) || 'Unknown', license: lic, licenseUrl: m.LicenseUrl?.value || '', score: hit * 1000 + Math.min(ii.width, 3000) / 10 };
  }).filter(Boolean).sort((a, b) => b.score - a.score)[0] || null;
}

async function search(q) {
  const u = new URL('https://commons.wikimedia.org/w/api.php');
  Object.entries({ action: 'query', generator: 'search', gsrnamespace: 6, gsrsearch: `${q} filetype:bitmap`, gsrlimit: 12, prop: 'imageinfo', iiprop: 'url|extmetadata|size|mime', iiurlwidth: 1600, format: 'json' }).forEach(([k, v]) => u.searchParams.set(k, v));
  const repo = process.env.GITHUB_REPOSITORY || readJSON(path.join(ROOT, 'site.config.json')).repo;
  const headers = { 'User-Agent': `KritzaarArchive/1.0 (https://github.com/${repo}; image research for a folklore archive)` };
  for (let attempt = 0; attempt < 4; attempt++) {
    const r = await fetch(u, { headers });
    if (r.status === 429 || r.status >= 500) { await new Promise(res => setTimeout(res, (+r.headers.get('retry-after') || 3 * 2 ** attempt) * 1000)); continue; }
    if (!r.ok) throw new Error(`Commons ${r.status}`);
    return (await r.json()).query?.pages;
  }
  throw new Error('Commons kept rate-limiting; try again later');
}

const dir = path.join(ROOT, 'content/images'); fs.mkdirSync(dir, { recursive: true });
const credFile = path.join(dir, 'credits.json'); const credits = fs.existsSync(credFile) ? JSON.parse(fs.readFileSync(credFile, 'utf8')) : {};
const fixture = process.env.IMAGE_FIXTURE ? JSON.parse(fs.readFileSync(process.env.IMAGE_FIXTURE, 'utf8')) : null;
const only = process.argv[2];
const { entities } = loadContent();
for (const e of entities.filter(e => !only || e.slug === only)) {
  if (fs.readdirSync(dir).some(f => f.startsWith(e.slug + '.') && !f.endsWith('.json'))) { console.log(`${e.slug}: already has an image, skipping`); continue; }
  let best = null;
  for (const q of [e.name, `${e.name} folklore`, ...(e.names || []).filter(n => n.kind === 'primary').map(n => n.name)]) {
    try { best = pick(fixture ? fixture[q] || fixture.default : await search(q), e.name, (e.names || []).map(n => n.name)); await new Promise(r => setTimeout(r, fixture ? 0 : 1200)); } catch (err) { console.warn(`${e.slug}: ${err.message}`); }
    if (best) break;
  }
  if (!best) { console.log(`${e.slug}: no openly licensed image found — add content/images/${e.slug}.jpg yourself`); continue; }
  if (fixture) { console.log(`${e.slug}: would use ${best.title} (${best.license})`); continue; }
  const res = await fetch(best.url, { headers: { 'User-Agent': 'KritzaarArchive/1.0 (image download)' } }); if (!res.ok) { console.warn(`${e.slug}: download failed`); continue; }
  fs.writeFileSync(path.join(dir, `${e.slug}.jpg`), Buffer.from(await res.arrayBuffer()));
  credits[e.slug] = { title: best.title, author: best.author, license: best.license, licenseUrl: best.licenseUrl, source: best.page };
  console.log(`${e.slug}: saved ${best.title} (${best.license})`);
}
fs.writeFileSync(credFile, JSON.stringify(credits, null, 1) + '\n');
