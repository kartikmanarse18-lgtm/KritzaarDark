#!/usr/bin/env node
// Moves a reviewed research draft into content/entities/ so the editor can finish it and run the validator.
// The validator refuses placeholder gaps, so a half-written draft cannot be published by accident.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, readJSON, loadContent } from '../src/lib/schema.mjs';

const slug = process.argv[2];
if (!slug) { console.error('Usage: npm run promote -- <slug>'); process.exit(2); }
const from = path.join(ROOT, 'content/drafts', `${slug}.json`), to = path.join(ROOT, 'content/entities', `${slug}.json`);
if (!fs.existsSync(from)) { console.error(`No draft at ${from}`); process.exit(1); }
if (fs.existsSync(to)) { console.error(`${to} already exists`); process.exit(1); }
const d = readJSON(from);
const { entities } = loadContent();
const next = Math.max(0, ...entities.map(e => +e.id.slice(-4))) + 1;
d.id = `KTZ-ENT-${String(next).padStart(4, '0')}`;
d.verification = { status: 'draft', note: 'Promoted from a research draft. Awaiting human verification.' };
const notes = path.join(ROOT, 'content/research-notes'); fs.mkdirSync(notes, { recursive: true });
fs.writeFileSync(path.join(notes, `${slug}.json`), JSON.stringify(d.research, null, 1) + '\n'); delete d.research;
fs.writeFileSync(to, JSON.stringify(d, null, 1) + '\n');
fs.rmSync(from); fs.rmSync(from.replace('.json', '.md'), { force: true });
console.log(`Moved to content/entities/${slug}.json as ${d.id}. Research notes kept in content/research-notes/${slug}.json.\nNow fill all 25 sections, add sources to content/sources.json, then run: npm run validate`);
