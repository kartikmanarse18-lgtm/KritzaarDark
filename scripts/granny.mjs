// One episode per entity, told by a grandmother in English and Hindi. Only missing audio is made; nothing is redone.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT, loadContent } from '../src/lib/schema.mjs';
import { buildEpisodes } from '../src/lib/episodes.mjs';
import { loadTales } from '../src/lib/tales.mjs';

const FAKE = process.env.FAKE;
// extra keys add capacity only when each belongs to a different Google project: limits are per project
const KEYS = ['', '_2', '_3', '_4'].map((s, i) => ({ n: i + 1, name: `GEMINI_API_KEY${s}`, key: (process.env[`GEMINI_API_KEY${s}`] || '').trim() })).filter(k => k.key);
const MODELS = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'], TEXT_MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-flash-latest'];
const PERSONA = 'A very old Indian grandmother, about 85, with a thin, cracked, breathy voice and a slight tremor, an expressive and eerie storyteller.';
const STYLE = 'telling a frightening story to children late at night: hushed, slow, full of dread and feeling, sometimes almost a whisper';
const AUDIO = path.join(ROOT, 'content/audio'), EPISODES = path.join(ROOT, 'content/episodes'), HINDI = path.join(ROOT, 'content/hindi');
const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const write = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof v === 'string' ? v : JSON.stringify(v, null, 1) + '\n'); };
const health = Object.fromEntries(KEYS.map(k => [k.name, 'nothing to do yet']));
const report = note => write(path.join(AUDIO, 'status.json'), { note: `${KEYS.length} key(s) found. ${note}`, keys: health });
const sleep = s => new Promise(r => setTimeout(r, process.env.FAST ? 0 : s * 1000));
const END = Date.now() + (+process.env.MINUTES || 320) * 60000; // GitHub ends a job at 6 hours
if (!KEYS.length) { report('Waiting for the GEMINI_API_KEY secret.'); process.exit(0); }

const fake = url => url === 'voices' ? { id: 'voice_test' } : { candidates: [{ content: { parts: [url.includes('tts')
  ? { inlineData: { data: Buffer.concat([Buffer.from('data0000'), Buffer.alloc(4800)]).toString('base64') } }
  : { text: '{"title":"T","hook":"h","hi_title":"शीर्षक","en":["One.","Two."],"hi":["एक।"],"paragraphs":["कहानी"]}' }] } }] };
// busy servers and per-minute limits pass, so wait and retry; a daily limit or a rejected key does not
async function call(w, url, body) {
  if (FAKE) return fake(url);
  for (let t = 1; ; t++) {
    if (Date.now() > END) throw Object.assign(new Error('time for this run is up'), { status: 408 });
    let status, text;
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/${url}`, { method: 'POST', signal: AbortSignal.timeout(600000), headers: { 'x-goog-api-key': w.key, 'content-type': 'application/json' }, body: JSON.stringify(body) });
      if (r.ok) return await r.json();
      status = r.status; text = await r.text();
    } catch (e) { status = 503; text = e.message; }
    const busy = status >= 500 || (status === 429 && !/PerDay|limit: 0\b/i.test(text));
    if (busy && t < 5) { await sleep(Math.min(20 * 2 ** (t - 1), 180)); continue; }
    const why = /"message":\s*"([^"]+)/.exec(text)?.[1] || text;
    throw Object.assign(new Error(`${status} ${why.slice(0, 200)}`), { status, busy });
  }
}
const ask = async (w, prompt) => {
  for (let i = 0, failed = 0; ; i++) {
    try {
      const r = await call(w, `models/${TEXT_MODELS[i % TEXT_MODELS.length]}:generateContent`, { contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json' } });
      return JSON.parse(r.candidates[0].content.parts.filter(p => p.text && !p.thought).map(p => p.text).join(''));
    } catch (e) { if (!e.busy && ++failed >= TEXT_MODELS.length) throw e; } // a busy server never counts as a failure
  }
};

// a designed voice belongs to one project, so each key keeps its own grandmother
async function voiceOf(w, fresh) {
  const file = path.join(AUDIO, 'granny-voices.json'), first = path.join(AUDIO, 'granny-voice.json');
  if (!fresh && fs.existsSync(file) && read(file)[w.n]) return read(file)[w.n];
  if (!fresh && w.n === 1 && fs.existsSync(first)) return read(first).id;
  try {
    const v = await call(w, 'voices', { store: true, voice: { model: MODELS[0], type: 'prompted', display_name: 'Dadi', gender: 'female', language_code: 'hi-IN', prompted: { input: PERSONA } } });
    write(file, { ...(fs.existsSync(file) ? read(file) : {}), [w.n]: v.id });
    return v.id;
  } catch (e) { console.warn('Voice design failed, using Gacrux:', e.message); return 'Gacrux'; }
}

// the delivery follows the words, paragraph by paragraph
const MOODS = [
  [/!|scream|knock|suddenly|\bran\b|अचानक|चीख|दस्तक|भाग/i, 'startled and urgent, voice rising and quickening, then a sharp stop'],
  [/whisper|silence|quiet|dark|breath|फुसफुस|चुप|सन्नाटा|अंधेर|साँस/i, 'a hushed trembling whisper, very slow'],
  [/died|dead|cry|wept|grief|alone|मर|रोने|रोती|अकेल/i, 'soft and sorrowful, voice breaking'],
  [/["“?]/, 'acting out each character in a clearly different voice, lively, then hushed']
];
const moodOf = (s, i, n) => i === 0 ? 'drawing the children close, low and mysterious' : i === n - 1 ? 'a slow chilling whisper with long dramatic pauses' : MOODS.find(m => m[0].test(s))?.[1] || 'warm storytelling that slowly grows uneasy';

async function tell(w, lines, mp3) {
  w.voice ||= await voiceOf(w);
  const chunks = lines.filter(Boolean).reduce((a, text, i, all) => {
    const part = { text: `${text} <long pause>`, speech_metadata: { style: `${STYLE}; ${moodOf(text, i, all.length)}` } };
    const last = a.at(-1);
    if (last && last.size + text.length < 4500) { last.parts.push(part); last.size += text.length; } else a.push({ parts: [part], size: text.length });
    return a;
  }, []);
  const pcm = [];
  for (const chunk of chunks) {
    for (;;) {
      try {
        const r = await call(w, `models/${MODELS[w.model]}:generateContent`, { contents: [{ role: 'user', parts: chunk.parts }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { voice: w.voice } } } });
        const wav = Buffer.from(r.candidates[0].content.parts[0].inlineData.data, 'base64');
        pcm.push(wav.subarray(wav.indexOf('data') + 8));
        break;
      } catch (e) {
        // a voice designed with an older key is unknown to a new one: design it again once
        if ([400, 403, 404].includes(e.status) && !w.redone) { w.redone = true; w.voice = await voiceOf(w, true); continue; }
        if (e.busy) { const other = (w.model + 1) % MODELS.length; if (!w.spent.has(MODELS[other])) w.model = other; continue; }
        if (e.status === 429) { // today's limit for this model is used up
          w.spent.add(MODELS[w.model]);
          const left = MODELS.findIndex(m => !w.spent.has(m));
          if (left >= 0) { w.model = left; continue; }
        }
        throw e;
      }
    }
    if (!FAKE) await sleep(31);
  }
  fs.mkdirSync(path.dirname(mp3), { recursive: true });
  const part = `${mp3}.part.mp3`; // a half-written file must never look finished
  try {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', 'pipe:0', '-af', 'aecho=0.8:0.85:70:0.18', '-b:a', '64k', part], { input: Buffer.concat(pcm) });
    fs.renameSync(part, mp3);
  } finally { fs.rmSync(part, { force: true }); }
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
  if (fs.existsSync(en) && fs.existsSync(hi) && !stale(`${e.slug}/en`) && !stale(`${e.slug}/hi`)) return tidy(e.slug);
  const file = path.join(EPISODES, `${e.slug}.json`);
  if (!fs.existsSync(file)) {
    const source = [e.sensitivity?.note, ...buildEpisodes(e, { sections: e.sections, cases, entityBySlug, stubBy, srcLabel: x => x }).flatMap(p => p.beats.map(b => b.say))].filter(Boolean).join('\n').slice(0, 30000);
    const out = await ask(w, `You are a very old Indian grandmother telling one long, frightening bedtime story about ${e.name}. Write ONE continuous episode: open with a chilling hook; tell two realistic stories of ordinary people today (invented people and places, such as a night nurse or a hostel student) woven with the old telling; along the way explain where the belief comes from, how people describe it, how they protect themselves and what was actually recorded, using only facts from the source and saying when something is only legend; end on a chilling last line. Never say the invented stories really happened. Be respectful of living traditions. About 1100 words in short spoken paragraphs. Then the same episode in simple spoken Hindi (Devanagari). Reply as JSON {"title":"","hi_title":"","en":[""],"hi":[""]}.\nSOURCE:\n${source}`);
    if (!out.en?.length || !out.hi?.length) throw new Error('incomplete episode');
    write(file, out);
  }
  const ep = read(file);
  for (const [lang, mp3] of [['en', en], ['hi', hi]]) {
    const key = `${e.slug}/${lang}`;
    if (fs.existsSync(mp3) && !stale(key)) continue;
    await tell(w, ep[lang], mp3);
    if (stale(key)) write(REDO, read(REDO).filter(x => x !== key));
  }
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

// asked-for re-recordings are listed here until done, so the old audio keeps playing meanwhile
const REDO = path.join(AUDIO, 'redo.json');
const stale = key => fs.existsSync(REDO) && read(REDO).includes(key);
if (process.env.REDO) write(REDO, entities.filter(e => e.story && ['all', e.slug].includes(process.env.REDO)).flatMap(e => [`${e.slug}/en`, `${e.slug}/hi`]));
const jobs = [...loadTales(ROOT).map(t => w => tale(w, t)), ...entities.filter(e => e.story).map(e => w => entity(w, e))];
// each finished piece is saved at once, so it reaches the site without waiting for the rest
function save() {
  if (!process.env.GITHUB_ACTIONS) return;
  const git = (...a) => execFileSync('git', a, { cwd: ROOT, stdio: 'inherit' });
  try {
    git('add', '-A', ...['content/audio', 'content/hindi', 'content/episodes'].filter(d => fs.existsSync(path.join(ROOT, d))));
    git('commit', '-qm', 'Add narration');
    git('pull', '-q', '--rebase', '--autostash');
    git('push', '-q');
  } catch (e) { console.warn('Will save later:', e.message); }
}
let trouble = '';
await Promise.all(KEYS.map(async k => { // one worker per key, all at the same time
  const w = { ...k, model: 0, spent: new Set() };
  while (jobs.length && Date.now() < END) {
    const job = jobs.shift();
    try { await job(w); health[w.name] = 'working'; save(); }
    catch (e) {
      console.warn(`${w.name}: ${e.message}`);
      health[w.name] = `stopped: ${e.message.replace(/\d{6,}/g, '…').slice(0, 160)}`;
      trouble = 'Some work is waiting for the next run.';
      if (e.status) { jobs.unshift(job); return; } // this key stops; the others carry on
    }
  }
}));
console.log(health);
report(trouble || 'All episodes are up to date.');
