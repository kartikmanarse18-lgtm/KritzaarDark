// "write" fills a research draft and its story for you to read; "publish" puts the approved draft live.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const { SLUG: slug, ACTION: action = 'write', FAKE } = process.env;
if (!/^[a-z0-9-]+$/.test(slug || '')) throw new Error('Give a draft slug.');
const draftFile = `content/drafts/${slug}.json`, storyFile = `content/draft-stories/${slug}.json`, reportFile = `content/draft-stories/${slug}.report.json`;
const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const write = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v, null, 1) + '\n'); };
const sh = (cmd, ...a) => execFileSync(cmd, a, { stdio: 'pipe' }).toString();

async function gemini(prompt) {
  const keys = ['', '_2', '_3', '_4'].map(s => process.env[`GEMINI_API_KEY${s}`]).filter(Boolean);
  if (!keys.length) throw new Error('Add the GEMINI_API_KEY secret first.');
  for (let t = 0; t < 15; t++) {
    const model = ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-flash-latest'][t % 3];
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: 'POST', headers: { 'x-goog-api-key': keys[t % keys.length].trim(), 'content-type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json' } }) });
    if (r.ok) return JSON.parse((await r.json()).candidates[0].content.parts.filter(p => p.text && !p.thought).map(p => p.text).join(''));
    console.warn(model, r.status);
    await new Promise(done => setTimeout(done, 20000));
  }
  throw new Error('Gemini did not answer. Try again later.');
}

async function fill() {
  const d = read(draftFile), brief = `content/drafts/${slug}.brief.md`;
  const material = JSON.stringify(d.research).slice(0, 30000) + (fs.existsSync(brief) ? fs.readFileSync(brief, 'utf8').slice(0, 12000) : '');
  const out = FAKE ? { name: 'Bhangarh Fort', entity_type: 'Haunted place', traditions: ['Rajasthani'], region_label: 'Rajasthan, India', regions: [{ country: 'India', iso: '356', lat: 27.1, lon: 76.3 }], tagline: 'A test tagline for this place', summary: 'A test summary that is long enough to read.', versions: [1, 2, 3].map(n => ({ label: `Version ${n}`, summary: 'One way the tale is told.' })), story: { title: 'T', subtitle: 'S', hook: 'H', intro_note: 'Invented.', rules: ['a', 'b', 'c'], paragraphs: Array(14).fill(['A line of the story.', 2]) } } : await gemini(`You draft a folklore dossier about "${d.name}" (an entity or haunted place). Use ONLY facts in MATERIAL. Never say anything is proven. Tag each claim F (folklore), M (modern) or U (unverified). For every section key give 1 to 3 claims of at least 15 characters, or claims [] and a "gap" stating why nothing reliable is known (never the words pending, todo or tbd). Also give the properly capitalised name, what kind of thing it is, and where it belongs. Reply as JSON {"name":"","entity_type":"","traditions":[""],"region_label":"","regions":[{"country":"","iso":"3-digit ISO-3166 numeric","lat":0,"lon":0}],"tagline":"","summary":"","sections":{"<key>":{"claims":[["F","text"]],"gap":""}},"origin":{"<era>":"one sentence"},"versions":[{"label":"","summary":""}],"story":{"title":"","subtitle":"","hook":"","intro_note":"","rules":["","",""],"paragraphs":[["text",1]]}}. Give at least 3 differently attributed versions. The story is an eerie, clearly invented tale of at least 14 paragraphs, each with a dread level 1 to 5.\nSECTION KEYS: ${Object.keys(d.sections)}\nERAS: ${d.origin_timeline.map(o => o.era)}\nMATERIAL: ${material}`);
  d.name = out.name || d.name.replace(/\b\w/g, c => c.toUpperCase());
  if (d.names?.[0]) d.names[0].name = d.name;
  if (d.entity_type === 'TO DECIDE') d.entity_type = out.entity_type || 'Unexplained case';
  if (out.traditions?.length) d.traditions = out.traditions;
  const regions = (out.regions || []).filter(r => r.country && /^\d{3}$/.test(String(r.iso))).map(r => ({ country: r.country, iso: String(r.iso), lat: +r.lat || 0, lon: +r.lon || 0 }));
  if (regions.length) d.regions = regions;
  if (d.region_label === 'TO DECIDE') d.region_label = out.region_label || regions[0]?.country || 'Not established';
  if (d.earliest_documented?.year == null) d.earliest_documented = { year: null, label: 'Not established' };
  if (d.sensitivity?.note?.startsWith('Review')) d.sensitivity.note = '';
  d.leads = []; // editor instructions must not appear on the public page
  d.tagline = out.tagline || d.tagline; d.summary = out.summary || d.summary;
  for (const key of Object.keys(d.sections)) {
    const s = out.sections?.[key] || {};
    const claims = (s.claims || []).filter(c => c?.[1]?.length >= 15).map(([t, text]) => [['F', 'M', 'U'].includes(t) ? t : 'U', text, []]); // never "documented"
    d.sections[key] = claims.length ? { claims } : { claims: [], gap: s.gap && !/pending|todo|tbd/i.test(s.gap) ? s.gap : 'The research gathered so far says nothing reliable about this.' };
  }
  for (const o of d.origin_timeline) if (out.origin?.[o.era]?.length >= 15) o.claims = [['U', out.origin[o.era], []]];
  d.versions = (out.versions || []).filter(v => v.label && v.summary).map(v => ({ label: v.label, summary: v.summary, src: [] }));
  write(draftFile, d);
  write(storyFile, { ...out.story, paragraphs: (out.story?.paragraphs || []).map(([t, n]) => [t, Math.min(5, Math.max(1, Math.round(n) || 2))]), anchors: [['X', 'The people and scenes in this telling are invented.', []]] });
}

// moves the draft into place and runs your validator; returns '' when it passes
function tryPublish() {
  const d = read(draftFile);
  d.verification = { ...d.verification, status: 'in-review' };
  write(draftFile, d);
  try {
    sh('node', 'scripts/promote.mjs', slug);
    fs.mkdirSync('content/stories', { recursive: true });
    fs.copyFileSync(storyFile, `content/stories/${slug}.json`);
    sh('node', 'scripts/validate.mjs');
    return '';
  } catch (e) { return `${e.stdout || ''}${e.stderr || e.message}`.slice(-1500); }
}
const undo = () => { sh('git', 'checkout', '--', 'content'); sh('git', 'clean', '-fdq', 'content'); };

if (action === 'write') {
  await fill();
  sh('git', 'add', draftFile, storyFile);
  const errors = tryPublish(); // a rehearsal, so problems show before you approve
  undo();
  write(reportFile, { errors });
} else {
  if (!fs.existsSync(storyFile)) throw new Error('Write the draft first.');
  const errors = tryPublish();
  if (errors) { undo(); write(reportFile, { errors }); }
  else {
    fs.rmSync(storyFile); fs.rmSync(reportFile, { force: true });
    sh('node', 'scripts/queue.mjs', 'mark', slug, 'published');
  }
  console.log(errors || `${slug} is published.`);
}
