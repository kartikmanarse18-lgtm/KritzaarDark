#!/usr/bin/env node
// Builds an image gallery (up to MAX per entity) from openly licensed Wikimedia files, with credits.
// Runs in GitHub Actions (the build sandbox cannot reach Wikimedia). A human reviews the PR first.
//   node scripts/fetch-images.mjs [slug]        MAX_IMAGES=8 (default)
// To REJECT a picture: delete its file in content/images/. The build ignores entries whose file is missing and a
// later run will not fetch that title again.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, loadContent, readJSON } from '../src/lib/schema.mjs';
import { collectImages, resolveWikiTitle } from './lib/images.mjs';

const MAX = +process.env.MAX_IMAGES || 8;
const repo = process.env.GITHUB_REPOSITORY || readJSON(path.join(ROOT, 'site.config.json')).repo;
const HEAD = { 'User-Agent': `KritzaarArchive/1.0 (https://github.com/${repo}; image research for a folklore archive)`, Accept: 'application/json' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
let last = 0;
async function get(url) {
  const wait = 700 - (Date.now() - last); if (wait > 0) await sleep(wait); last = Date.now();   // be polite to Wikimedia
  for (let attempt = 0; attempt < 4; attempt++) {
    const r = await fetch(url, { headers: HEAD });
    if (r.status === 429 || r.status >= 500) { await sleep((+r.headers.get('retry-after') || 3 * 2 ** attempt) * 1000); continue; }
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  }
  throw new Error('rate-limited');
}

const dir = path.join(ROOT, 'content/images'); fs.mkdirSync(dir, { recursive: true });
const galFile = path.join(dir, 'gallery.json');
const gallery = fs.existsSync(galFile) ? JSON.parse(fs.readFileSync(galFile, 'utf8')) : {};
const only = process.argv[2];
const { entities } = loadContent();
const review = [];

for (const e of entities.filter(e => !only || e.slug === only)) {
  const have = (gallery[e.slug] ||= []);
  const rejected = new Set(have.filter(g => !fs.existsSync(path.join(dir, g.file))).map(g => g.title));   // deleted file = rejected
  const live = have.filter(g => fs.existsSync(path.join(dir, g.file)));
  if (live.length >= MAX) { console.log(`${e.slug}: already has ${live.length} images`); continue; }
  const names = [e.name.replace(/^The /, ''), ...(e.names || []).filter(n => /^(primary|alias|transliteration)/.test(n.kind || 'primary') && /^[\p{Script=Latin}\s'’-]+$/u.test(n.name)).map(n => n.name)];
  const uniq = [...new Set(names)];
  const draftFile = path.join(ROOT, 'content/drafts', `${e.slug}.json`);
  let wikiTitle = null;
  try { wikiTitle = fs.existsSync(draftFile) ? JSON.parse(fs.readFileSync(draftFile, 'utf8')).research?.wikipedia?.title : null; } catch { /* ignore */ }
  wikiTitle ||= await resolveWikiTitle(get, uniq);
  console.log(`${e.slug}: wikipedia article = ${wikiTitle || 'none found'}`);
  const found = await collectImages({ get, name: uniq[0], aliases: uniq.slice(1), wikiTitle, max: MAX + rejected.size, log: console.log });
  const have2 = new Set(live.map(g => g.title));
  const fresh = found.filter(c => !rejected.has(c.title) && !have2.has(c.title)).slice(0, MAX - live.length);
  let n = live.length;
  for (const c of fresh) {
    try {
      const res = await fetch(c.url, { headers: { 'User-Agent': HEAD['User-Agent'] } }); if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer()); if (buf.length > 1_500_000) { console.log(`   skip ${c.title}: ${Math.round(buf.length / 1024)} KB is too large`); continue; }
      let idx = ++n; while (fs.existsSync(path.join(dir, `${e.slug}-${idx}.${c.mime === 'image/png' ? 'png' : 'jpg'}`))) idx = ++n;
      const file = `${e.slug}-${idx}.${c.mime === 'image/png' ? 'png' : 'jpg'}`;
      fs.writeFileSync(path.join(dir, file), buf);
      have.push({ file, title: c.title, caption: c.caption, alt: c.description || c.caption, author: c.author, license: c.license, licenseUrl: c.licenseUrl, source: c.page, via: c.source });
      review.push({ slug: e.slug, name: e.name, file, c });
      console.log(`   saved ${file} <- ${c.title} (${c.license}, via ${c.source})`);
    } catch (err) { console.warn(`   download failed for ${c.title}: ${err.message}`); }
  }
  if (!fresh.length && !live.length) console.log(`   no suitable open images; add some to content/images/ and gallery.json by hand`);
}

fs.writeFileSync(galFile, JSON.stringify(gallery, null, 1) + '\n');
if (review.length) {
  let md = `# Image review\n\nGenerated ${new Date().toISOString().slice(0, 10)}. **To reject a picture, delete its file** (open it in "Files changed" or the repo, tap the trash icon). Everything else is kept.\n\nCheck each one: is it really this entity? Is the credit right?\n`;
  for (const [slug, items] of Object.entries(review.reduce((a, r) => ((a[r.slug] ||= []).push(r), a), {}))) {
    md += `\n## ${items[0].name}\n`;
    for (const r of items) md += `\n<img src="${r.file}" width="260" alt="">\n\n\`${r.file}\` · ${r.c.license} · ${r.c.author.slice(0, 60)} · found via ${r.c.source} · [source](${r.c.page})\n`;
  }
  fs.writeFileSync(path.join(dir, 'REVIEW.md'), md);
}
console.log(`\n${review.length} new image(s) saved.`);
