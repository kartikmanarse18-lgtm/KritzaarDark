#!/usr/bin/env node
// Content quality report. Usage: node scripts/quality.mjs [--strict]   (--strict exits 1 if a "verified" dossier misses the bar)
import fs from 'node:fs';
import path from 'node:path';
import { loadContent, ROOT } from '../src/lib/schema.mjs';

const { entities, sourceById } = loadContent();
const rows = entities.map(e => {
  const lvl12 = e.source_ids.filter(id => [1, 2].includes(sourceById[id].level)).length;
  const gaps = Object.values(e.sections).filter(s => !s.claims.length && s.gap).length;
  const pending = e.passages.filter(p => !p.original).length;
  const checks = {
    'no needs_source claims': e.counts.needs_source === 0,
    'all passages transcribed': pending === 0,
    '>=2 primary/academic sources': lvl12 >= 2,
    '>=3 versions': e.versions.length >= 3,
    '<=5 gap sections': gaps <= 5,
    'has narrated story': !!e.story,
    'has image': fs.readdirSync(path.join(ROOT, 'content')).includes('images') && fs.readdirSync(path.join(ROOT, 'content/images')).some(f => f.startsWith(e.slug + '.') && !f.endsWith('.json'))
  };
  const score = Object.values(checks).filter(Boolean).length;
  return { e, checks, score, total: Object.keys(checks).length, pending, gaps, lvl12 };
});
let md = `### Content quality\n\n| Dossier | Status | Score | Claims | needs_source | Pending passages | Gap sections | L1-2 sources |\n|---|---|---|---|---|---|---|---|\n`;
for (const r of rows) md += `| ${r.e.name} | ${r.e.verification.status} | ${r.score}/${r.total} | ${r.e.counts.claims} | ${r.e.counts.needs_source} | ${r.pending} | ${r.gaps} | ${r.lvl12} |\n`;
md += `\n**Weakest checks:** ${Object.entries(rows.reduce((a, r) => { Object.entries(r.checks).forEach(([k, v]) => { if (!v) a[k] = (a[k] || 0) + 1; }); return a; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, n]) => `${k} (${n} dossiers)`).join(', ') || 'none'}\n`;
console.log(md);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
const bad = rows.filter(r => r.e.verification.status === 'verified' && r.score < r.total - 2);
if (process.argv.includes('--strict') && bad.length) { console.error('Marked verified but below the bar: ' + bad.map(r => r.e.slug).join(', ')); process.exit(1); }
