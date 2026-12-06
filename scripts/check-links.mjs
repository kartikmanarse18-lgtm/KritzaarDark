#!/usr/bin/env node
// Verifies every internal link and asset reference in dist/ resolves to a file.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../src/lib/schema.mjs';
const dist = path.join(ROOT, 'dist'); const base = (process.env.BASE_PATH || '').replace(/\/$/, '');
const files = []; (function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) f.isDirectory() ? walk(path.join(d, f.name)) : files.push(path.join(d, f.name)); })(dist);
let bad = 0, checked = 0;
for (const f of files.filter(f => f.endsWith('.html'))) {
  const html = fs.readFileSync(f, 'utf8');
  for (const m of html.matchAll(/(?:href|src)="(\/[^"#?]*)(?:[#?][^"]*)?"/g)) {
    let p = m[1]; if (base && p.startsWith(base)) p = p.slice(base.length); if (p.startsWith('//')) continue;
    const t = path.join(dist, decodeURIComponent(p)); checked++;
    if (!(fs.existsSync(t) && (fs.statSync(t).isFile() || fs.existsSync(path.join(t, 'index.html'))))) { bad++; console.error(`BROKEN ${path.relative(dist, f)} → ${m[1]}`); }
  }
}
console.log(`Checked ${checked} internal references in ${files.filter(f => f.endsWith('.html')).length} pages: ${bad} broken.`);
process.exit(bad ? 1 : 0);
