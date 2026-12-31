// An old grandmother tells every story in English and Hindi (Gemini TTS). Needs the GEMINI_API_KEY secret.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { ROOT, loadContent } from '../src/lib/schema.mjs';
import { buildEpisodes } from '../src/lib/episodes.mjs';
import { loadTales } from '../src/lib/tales.mjs';

const KEY = process.env.GEMINI_API_KEY, FAKE = process.env.FAKE;
const report = note => { fs.mkdirSync('content/audio', { recursive: true }); fs.writeFileSync('content/audio/status.json', JSON.stringify({ note }) + '\n'); };
if (!KEY) { report('Waiting for the GEMINI_API_KEY secret.'); process.exit(0); }
const MODELS = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts']; // each has its own free daily quota
const TEXT_MODEL = 'gemini-3.8-flash';
const STYLE = 'telling a frightening story to children late at night: hushed, slow, full of dread and feeling, sometimes almost a whisper';
const PERSONA = 'A very old Indian grandmother, about 85, with a thin, cracked, breathy voice and a slight tremor, an expressive and eerie storyteller.';
const AUDIO = path.join(ROOT, 'content/audio'), HINDI = path.join(ROOT, 'content/hindi');
const sha = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12);
const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const write = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof v === 'string' ? v : JSON.stringify(v, null, 1) + '\n'); };

async function call(url, body) {
  if (FAKE) return url === 'voices' ? { id: 'voice_test' } : { candidates: [{ content: { parts: [url.includes('tts')
    ? { inlineData: { data: Buffer.concat([Buffer.from('data0000'), Buffer.alloc(4800)]).toString('base64') } }
    : { text: '{"title":"शीर्षक","hook":"पंक्ति","paragraphs":["कहानी"]}' }] } }] };
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/${url}`, { method: 'POST', headers: { 'x-goog-api-key': KEY, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw Object.assign(new Error(`${r.status} ${(await r.text()).slice(0, 300)}`), { status: r.status });
  return r.json();
}

// designed once and reused; a prebuilt mature voice if design is unavailable
async function grannyVoice() {
  const file = path.join(AUDIO, 'granny-voice.json');
  if (fs.existsSync(file)) return read(file).id;
  try {
    const v = await call('voices', { store: true, voice: { model: MODELS[0], type: 'prompted', display_name: 'Dadi', gender: 'female', language_code: 'hi-IN', prompted: { input: PERSONA } } });
    write(file, { id: v.id });
    return v.id;
  } catch (e) { console.warn('Voice design failed, using Gacrux:', e.message); return 'Gacrux'; }
}

let model = 0;
async function tell(lines, voice, mp3) {
  const chunks = lines.filter(Boolean).reduce((a, s) => { if (a.length && (a.at(-1) + s).length < 4500) a[a.length - 1] += ` <long pause> ${s}`; else a.push(s); return a; }, []);
  const pcm = [];
  for (const text of chunks) {
    for (;;) {
      try {
        const r = await call(`models/${MODELS[model]}:generateContent`, { contents: [{ role: 'user', parts: [{ text, speech_metadata: { style: STYLE } }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { voice } } } });
        const wav = Buffer.from(r.candidates[0].content.parts[0].inlineData.data, 'base64');
        pcm.push(wav.subarray(wav.indexOf('data') + 8));
        break;
      } catch (e) { if (e.status !== 429 || ++model >= MODELS.length) throw e; }
    }
    if (!FAKE) await new Promise(r => setTimeout(r, 31000)); // stay under the free per-minute limit
  }
  fs.mkdirSync(path.dirname(mp3), { recursive: true });
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', 'pipe:0', '-af', 'aecho=0.8:0.85:70:0.18', '-b:a', '64k', mp3], { input: Buffer.concat(pcm) });
}

// translated once; edit content/hindi/*.json to correct wording and it is voiced again
async function toHindi(id, lines) {
  const file = path.join(HINDI, `${id}.json`);
  if (fs.existsSync(file)) return read(file);
  const [title, hook, ...paragraphs] = lines;
  const r = await call(`models/${TEXT_MODEL}:generateContent`, { contents: [{ parts: [{ text: `Retell this scary story in simple spoken Hindi (Devanagari), the way a dadi tells it at night. Keep every fact and name and add nothing. Reply as JSON {"title":"","hook":"","paragraphs":[""]}.\n${JSON.stringify({ title, hook, paragraphs })}` }] }], generationConfig: { responseMimeType: 'application/json' } });
  const out = JSON.parse(r.candidates[0].content.parts.filter(p => p.text && !p.thought).map(p => p.text).join(''));
  if (!out.paragraphs?.length) throw new Error('empty translation');
  write(file, out);
  return out;
}

const { entities, entityBySlug, cases, stubs } = loadContent();
const stubBy = Object.fromEntries(stubs.map(s => [s.slug, s]));
const jobs = [
  ...loadTales(ROOT).map(t => ({ id: `tale-${t.slug}`, lines: [t.title, t.hook, ...t.paras], mp3: path.join(AUDIO, 'tales', `${t.slug}.mp3`) })),
  ...entities.filter(e => e.story).map(e => ({ id: e.slug, e, lines: [e.story.title, e.story.hook, ...e.story.paragraphs.map(p => p[0])] })),
];
try {
  const voice = await grannyVoice();
  for (const j of jobs) {
    if (j.e) {
      const file = path.join(AUDIO, `${j.id}.json`), mp3 = path.join(AUDIO, j.id, 'ep1.mp3');
      const cfg = fs.existsSync(file) ? read(file) : { narrator: 'Dadi (synthetic voice)', episodes: {} };
      const beats = buildEpisodes(j.e, { sections: j.e.sections, cases, entityBySlug, stubBy, srcLabel: x => x })[0].beats.map(b => b.say);
      const old = cfg.episodes[1], hash = sha(voice + beats.join());
      if (old?.granny !== hash && !(old && !old.hash && fs.existsSync(mp3))) { // never replace a human recording
        await tell(beats, voice, mp3);
        cfg.episodes[1] = { file: 'ep1.mp3', hash, granny: hash, beats: [] };
        write(file, cfg);
        console.log(`told ${j.id} in English`);
      }
    } else if (!fs.existsSync(`${j.mp3}.granny`)) {
      await tell(j.lines, voice, j.mp3);
      write(`${j.mp3}.granny`, 'yes');
    }
    const hi = await toHindi(j.id, j.lines);
    const lines = [hi.title, hi.hook, ...hi.paragraphs], mp3 = path.join(AUDIO, 'hindi', `${j.id}.mp3`), mark = `${mp3}.sha`, hash = sha(voice + lines.join());
    if (!fs.existsSync(mark) || fs.readFileSync(mark, 'utf8') !== hash) {
      await tell(lines, voice, mp3);
      write(mark, hash);
      console.log(`told ${j.id} in Hindi`);
    }
  }
  report('All stories are up to date.');
} catch (e) {
  report(e.status === 429 ? 'Daily free limit reached. It continues on the next run.' : `Paused by an error (${e.status || 'see the Actions log'}).`);
  console.warn(e.message);
}
