#!/usr/bin/env node
// Writes recording scripts for a human or synthetic narrator: narration/<slug>/ep-N.txt plus a timings template.
// Usage: npm run narration            (all tellings)   |   npm run narration -- pontianak
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, loadContent } from '../src/lib/schema.mjs';
import { buildEpisodes } from '../src/lib/episodes.mjs';
const only = process.argv[2];
const { entities, entityBySlug, cases, stubs } = loadContent();
const stubBy = Object.fromEntries(stubs.map(s => [s.slug, s]));
for (const e of entities.filter(e => e.story && (!only || e.slug === only))) {
  const eps = buildEpisodes(e, { sections: e.sections, cases, entityBySlug, stubBy, srcLabel: x => x });
  const dir = path.join(ROOT, 'narration', e.slug); fs.mkdirSync(dir, { recursive: true });
  const tmpl = { narrator: 'Your narrator name', episodes: {} };
  for (const ep of eps) {
    const lines = [`# ${e.name} — Episode ${ep.n}: ${ep.title}`, `# Direction: dread is 1 (calm) to 5 (terror). Lower and slower as it rises. [pause] marks a held silence.`, ''];
    ep.beats.forEach((b, i) => lines.push(`[${String(i).padStart(2, '0')} · dread ${b.d}] ${b.say}`, b.d >= 4 ? '[pause]' : ''));
    fs.writeFileSync(path.join(dir, `ep-${ep.n}.txt`), lines.join('\n') + '\n');
    tmpl.episodes[ep.n] = { file: `ep${ep.n}.mp3`, beats: ep.beats.map(() => 0) };
  }
  fs.writeFileSync(path.join(dir, 'audio.template.json'), JSON.stringify(tmpl, null, 1) + '\n');
  console.log(`${e.slug}: ${eps.length} episode scripts → narration/${e.slug}/`);
}
