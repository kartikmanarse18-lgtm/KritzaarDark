// Image galleries: content/images/gallery.json maps entity slug -> [{file,title,caption,alt,author,license,licenseUrl,source}].
// Entries whose file is missing are ignored (that is how an editor rejects a picture: delete the file).
// A legacy single image content/images/<slug>.jpg|webp|png is still honoured as the first image.
import fs from 'node:fs';
import path from 'node:path';

export function loadGallery({ ROOT, DIST, u, credits = {} }) {
  const dir = path.join(ROOT, 'content/images');
  const out = {};
  if (!fs.existsSync(dir)) return out;
  const raw = fs.existsSync(path.join(dir, 'gallery.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'gallery.json'), 'utf8')) : {};
  const publish = file => { fs.mkdirSync(path.join(DIST, 'images'), { recursive: true }); fs.copyFileSync(path.join(dir, file), path.join(DIST, 'images', file)); return u(`/images/${file}`); };
  for (const [slug, items] of Object.entries(raw)) {
    const ok = items.filter(g => g.file && fs.existsSync(path.join(dir, g.file)));
    if (ok.length) out[slug] = ok.map(g => ({ ...g, src: publish(g.file) }));
  }
  for (const f of fs.readdirSync(dir)) {                         // legacy <slug>.<ext>
    const m = f.match(/^([a-z0-9-]+)\.(jpe?g|webp|png)$/); if (!m || out[m[1]]?.some(g => g.file === f)) continue;
    const c = credits[m[1]] || {};
    (out[m[1]] ||= []).unshift({ file: f, src: publish(f), title: c.title || m[1], caption: c.title ? c.title.replace(/^File:/, '') : m[1], author: c.author, license: c.license, licenseUrl: c.licenseUrl, source: c.source });
  }
  return out;
}

export const creditHtml = (g, esc) => `${g.author ? esc(String(g.author).slice(0, 80)) : 'Unknown author'}${g.license ? ` · ${g.licenseUrl ? `<a href="${esc(g.licenseUrl)}" rel="noopener">${esc(g.license)}</a>` : esc(g.license)}` : ''}${g.source ? ` · <a href="${esc(g.source)}" rel="noopener">source</a>` : ''}`;
