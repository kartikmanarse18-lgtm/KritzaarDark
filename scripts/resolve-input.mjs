#!/usr/bin/env node
// Turns a workflow trigger (issue form, manual dispatch, scheduled queue) into clean outputs.
// All untrusted text arrives via environment variables, never via shell interpolation.
import fs from 'node:fs';
import { readJSON, slugify } from '../src/lib/schema.mjs';
import path from 'node:path';
import { ROOT } from '../src/lib/schema.mjs';

const classes = readJSON(path.join(ROOT, 'content/taxonomy/classifications.json'));
const env = process.env;
let name = '', tradition = '', classification = '', aliases = '', notes = '';

if (env.EVENT === 'issues') {
  const body = env.ISSUE_BODY || '';
  const field = label => { const m = body.match(new RegExp(`###\\s+${label}\\s*\\n+([\\s\\S]*?)(?=\\n###|$)`, 'i')); const v = (m?.[1] || '').trim(); return v === '_No response_' ? '' : v; };
  name = field('Entity name'); tradition = field('Tradition / region'); aliases = field('Known aliases'); notes = field('Why this entity, and any sources you already know');
  const cl = field('Classification'); classification = classes.find(c => cl.toLowerCase().includes(c.name.toLowerCase()))?.slug || '';
} else {
  name = env.IN_NAME || ''; tradition = env.IN_TRADITION || ''; classification = env.IN_CLASSIFICATION || ''; aliases = env.IN_ALIASES || '';
}
// sanitise: letters, digits, spaces and a few punctuation marks only
const clean = s => s.replace(/[^\p{L}\p{N} .,'()\/&-]/gu, '').trim().slice(0, 120);
name = clean(name); tradition = clean(tradition); aliases = clean(aliases);
if (!name) { console.error('No entity name supplied.'); process.exit(1); }
if (!classes.some(c => c.slug === classification)) classification = 'unexplained-cases';
const slug = env.IN_SLUG?.trim() ? slugify(env.IN_SLUG) : slugify(name);
if (!slug) { console.error('Could not derive a slug.'); process.exit(1); }

const out = { name, slug, tradition, classification, aliases };
console.log(out);
if (env.GITHUB_OUTPUT) fs.appendFileSync(env.GITHUB_OUTPUT, Object.entries(out).map(([k, v]) => `${k}=${v}`).join('\n') + '\n');
