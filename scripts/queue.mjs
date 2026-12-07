#!/usr/bin/env node
// Research queue helper.  node scripts/queue.mjs next   → prints/exports the next queued entity
//                         node scripts/queue.mjs mark <slug> <status>
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, readJSON, loadContent } from '../src/lib/schema.mjs';

const file = path.join(ROOT, 'content/queue.json');
const queue = readJSON(file);
const [cmd, slug, status] = process.argv.slice(2);

if (cmd === 'next') {
  const { entities } = loadContent({ includeDrafts: false });
  const published = new Set(entities.map(e => e.slug));
  const drafted = new Set(fs.existsSync(path.join(ROOT, 'content/drafts')) ? fs.readdirSync(path.join(ROOT, 'content/drafts')).map(f => f.replace(/\.(json|md)$/, '')) : []);
  // slugs whose research branch/PR is still open (one per line in SKIP_SLUGS) must not be researched again
  const skip = new Set((process.env.SKIP_SLUGS || '').split(/\s+/).filter(Boolean));
  const next = queue.filter(q => q.status === 'queued' && !published.has(q.slug) && !drafted.has(q.slug) && !skip.has(q.slug)).sort((a, b) => a.priority - b.priority)[0];
  if (!next) { console.log('Queue empty.'); if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'found=false\n'); process.exit(0); }
  console.log('Next:', next);
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `found=true\nname=${next.name}\nslug=${next.slug}\ntradition=${next.tradition}\nclassification=${next.classification}\n`);
} else if (cmd === 'mark') {
  const it = queue.find(q => q.slug === slug);
  if (!it) { console.log(`"${slug}" is not in the queue; nothing to mark.`); process.exit(0); }
  it.status = status || 'in-review'; fs.writeFileSync(file, JSON.stringify(queue, null, 1) + '\n'); console.log(`Marked ${slug} → ${it.status}`);
} else { console.error('Usage: queue.mjs next | mark <slug> <status>'); process.exit(2); }
