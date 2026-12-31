// One episode per entity, told by a grandmother in English and Hindi. Only missing audio is made; nothing is redone.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT, loadContent } from '../src/lib/schema.mjs';
import { buildEpisodes } from '../src/lib/episodes.mjs';
import { loadTales } from '../src/lib/tales.mjs';

const FAKE = process.env.FAKE;
// extra keys add capacity only when each belongs to a different Google project: limits are per project
const KEYS = ['', '_2', '_3', '_4'].map(n => process.env[`GEMINI_API_KEY${n}`]).filter(Boolean);
const MODELS = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'], TEXT_MODEL = 'gemini-3.8-flash';
const PERSONA = 'A very old Indian grandmother, about 85, with a thin, cracked, breathy voice and a slight tremor, an expressive and eerie storyteller.';
const STYLE = 'telling a frightening story to children late at night: hushed, slow, full of dread and feeling, sometimes almost a whisper';
const AUDIO = path.join(ROOT, 'content/audio'), EPISODES = path.join(ROOT, 'content/episodes'), HINDI = path.join(ROOT, 'content/hindi');
const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const write = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof v === 'string' ? v : JSON.stringify(v, null, 1) + '\n'); };
const report = note => write(path.join(AUDIO, 'status.json'), { note });
if (!KEYS.length) { report('Waiting for the GEMINI_API_KEY secret.'); process.exit(0); }

const fake = url => url === 'voices' ? { id: 'voice_test' } : { candidates: [{ content: { parts: [url.includes('tts')
  ? { inlineData: { data: Buffer.concat([Buffer.from('data0000'), Buffer.alloc(4800)]).toString('base64') } }
  : { text: '{"title":"T","hook":"h","hi_title":"शीर्षक","en":["One.","Two."],"hi":["एक।"],"paragraphs":["कहानी"]}' }] } }] };
async function call(w, url, body) {
  if (FAKE) return fake(url);
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/${url}`, { method: 'POST', headers: { 'x-goog-api-key': w.key, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw Object.assign(new Error(`${r.status} ${(await r.text()).slice(0, 300)}`), { status: r.status });
  return r.json();
}
const ask = async (w, prompt) => {
  const r = await call(w, `models/${TEXT_MODEL}:generateContent`, { contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json' } });
  return JSON.parse(r.candidates[0].content.parts.filter(p => p.text && !p.thought).map(p => p.text).join(''));
};

// a designed voice belongs to one project, so each key keeps its own grandmother
async function voiceOf(w) {
  const file = path.join(AUDIO, 'granny-voices.json'), first = path.join(AUDIO, 'granny-voice.json');
  if (w.n === 1 && fs.existsSync(first)) return read(first).id;
  if (fs.existsSync(file) && read(file)[w.n]) return read(file)[w.n];
  try {
    const v = await call(w, 'voices', { store: true, voice: { model: MODELS[0], type: 'prompted', display_name: 'Dadi', gender: 'female', language_code: 'hi-IN', prompted: { input: PERSONA } } });
    write(file, { ...(fs.existsSync(file) ? read(file) : {}), [w.n]: v.id });
    return v.id;
  } catch (e) { console.warn('Voice design failed, using Gacrux:', e.message); return 'Gacrux'; }
}

async function tell(w, lines, mp3) {
  w.voice ||= await voiceOf(w);
  const chunks = lines.filter(Boolean).reduce((a, s) => { if (a.length && (a.at(-1) + s).length < 4500) a[a.length - 1] += ` <long pause> ${s}`; else a.push(s); return a; }, []);
  const pcm = [];
  for (const text of chunks) {
    for (;;) {
      try {
        const r = await call(w, `models/${MODELS[w.model]}:generateContent`, { contents: [{ role: 'user', parts: [{ text, speech_metadata: { style: STYLE } }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { voice: w.voice } } } });
        const wav = Buffer.from(r.candidates[0].content.parts[0].inlineData.data, 'base64');
        pcm.push(wav.subarray(wav.indexOf('data') + 8));
        break;
      } catch (e) { if (e.status !== 429 || w.model + 1 >= MODELS.length) throw e; w.model++; }
    }
    if (!FAKE) await new Promise(r => setTimeout(r, 31000));
  }
  fs.mkdirSync(path.dirname(mp3), { recursive: true });
  const part = `${mp3}.part.mp3`; // a half-written file must never look finished
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', 'pipe:0', '-af', 'aecho=0.8:0.85:70:0.18', '-b:a', '64k', part], { input: Buffer.concat(pcm) });
  fs.renameSync(part, mp3);
}

// after the new episode has both voices, the older duplicate audio goes (human recordings, which have no hash, stay)
function tidy(slug) {
  const file = path.join(AUDIO, `${slug}.json`), cfg = fs.existsSync(file) ? read(file) : null;
  const human = Object.fromEntries(Object.entries(cfg?.episodes || {}).filter(([, x]) => !x.hash));
  const keep = Object.values(human).map(x => x.file);
  for (const f of fs.readdirSync(path.join(AUDIO, slug))) if (/^ep\d+\.mp3$/.test(f) && !keep.includes(f)) fs.rmSync(path.join(AUDIO, slug, f));
  if (cfg) { if (keep.length) write(file, { ...cfg, episodes: human }); else fs.rmSync(file); }
  for (const f of [`${slug}.mp3`, `${slug}.mp3.sha`]) fs.rmSync(path.join(AUDIO, 'hindi', f), { force: true });
}

const { entities, entityBySlug, cases, stubs } = loadContent();
const stubBy = Object.fromEntries(stubs.map(s => [s.slug, s]));

async function entity(w, e) {
  const en = path.join(AUDIO, e.slug, 'episode-en.mp3'), hi = path.join(AUDIO, e.slug, 'episode-hi.mp3');
  if (fs.existsSync(en) && fs.existsSync(hi)) return tidy(e.slug);
  const file = path.join(EPISODES, `${e.slug}.json`);
  if (!fs.existsSync(file)) {
    const source = [e.sensitivity?.note, ...buildEpisodes(e, { sections: e.sections, cases, entityBySlug, stubBy, srcLabel: x => x }).flatMap(p => p.beats.map(b => b.say))].filter(Boolean).join('\n').slice(0, 30000);
    const out = await ask(w, `You are a very old Indian grandmother telling one long, frightening bedtime story about ${e.name}. Write ONE continuous episode: open with a chilling hook; tell two realistic stories of ordinary people today (invented people and places, such as a night nurse or a hostel student) woven with the old telling; along the way explain where the belief comes from, how people describe it, how they protect themselves and what was actually recorded, using only facts from the source and saying when something is only legend; end on a chilling last line. Never say the invented stories really happened. Be respectful of living traditions. About 1100 words in short spoken paragraphs. Then the same episode in simple spoken Hindi (Devanagari). Reply as JSON {"title":"","hi_title":"","en":[""],"hi":[""]}.\nSOURCE:\n${source}`);
    if (!out.en?.length || !out.hi?.length) throw new Error('incomplete episode');
    write(file, out);
  }
  const ep = read(file);
  if (!fs.existsSync(en)) await tell(w, ep.en, en);
  if (!fs.existsSync(hi)) await tell(w, ep.hi, hi);
  tidy(e.slug);
  console.log(`episode ready: ${e.slug}`);
}

async function tale(w, t) {
  const mp3 = path.join(AUDIO, 'tales', `${t.slug}.mp3`), lines = [t.title, t.hook, ...t.paras];
  if (!fs.existsSync(`${mp3}.granny`)) { await tell(w, lines, mp3); write(`${mp3}.granny`, 'yes'); }
  const hiMp3 = path.join(AUDIO, 'hindi', `tale-${t.slug}.mp3`), file = path.join(HINDI, `tale-${t.slug}.json`);
  if (fs.existsSync(hiMp3)) return;
  if (!fs.existsSync(file)) write(file, await ask(w, `Retell this scary story in simple spoken Hindi (Devanagari), the way a dadi tells it at night. Add nothing. Reply as JSON {"title":"","hook":"","paragraphs":[""]}.\n${JSON.stringify({ title: t.title, hook: t.hook, paragraphs: t.paras })}`));
  const h = read(file);
  await tell(w, [h.title, h.hook, ...h.paragraphs], hiMp3);
}

const jobs = [...loadTales(ROOT).map(t => w => tale(w, t)), ...entities.filter(e => e.story).map(e => w => entity(w, e))];
let trouble = '';
await Promise.all(KEYS.map(async (key, i) => { // one worker per key, all at the same time
  const w = { key, n: i + 1, model: 0 };
  while (jobs.length) {
    const job = jobs.shift();
    try { await job(w); }
    catch (e) {
      console.warn(`key ${w.n}: ${e.message}`);
      trouble = e.status === 429 ? 'Daily limit reached. It continues on the next run.' : `Paused by an error (${e.status || 'see the Actions log'}).`;
      if (e.status) { jobs.unshift(job); return; } // this key stops; the others carry on
    }
  }
}));
report(trouble || 'All episodes are up to date.');
