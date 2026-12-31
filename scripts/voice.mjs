// Natural narration with Kokoro, the free voice used in KritzaarConflict. Speaks only new or changed text and deletes nothing.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { ROOT, loadContent } from '../src/lib/schema.mjs';
import { buildEpisodes } from '../src/lib/episodes.mjs';
import { loadTales } from '../src/lib/tales.mjs';

const VOICE = process.env.VOICE || 'bm_george', RATE = 24000, started = Date.now();
const AUDIO = path.join(ROOT, 'content/audio');
const outOfTime = () => Date.now() - started > (+process.env.MINUTES || 300) * 60000;
const hashOf = beats => crypto.createHash('sha1').update(VOICE + JSON.stringify(beats.map(b => [b.say, b.d]))).digest('hex').slice(0, 12);
let tts;
async function speak(text, speed) {
  if (process.env.FAKE) return new Float32Array(RATE / 4);
  if (!tts) {
    const { KokoroTTS } = await import('kokoro-js');
    tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' });
  }
  return (await tts.generate(text, { voice: VOICE, speed })).audio;
}
// long passages are spoken a few sentences at a time, so the voice never cuts them off
const chunks = text => (text.match(/[^.!?]+[.!?]*["'”’)]*\s*/g) || [text]).reduce((a, s) => {
  if (a.length && (a.at(-1) + s).length < 300) a[a.length - 1] += s; else a.push(s);
  return a;
}, []);
// writes one mp3 and returns when each beat starts; the voice slows and pauses longer as dread (d) rises
async function record(beats, mp3) {
  const parts = [], starts = [];
  let n = 0;
  const add = a => { parts.push(Buffer.from(a.buffer, a.byteOffset, a.byteLength)); n += a.length; };
  for (const b of beats) {
    const d = b.d || 1;
    starts.push(+(n / RATE).toFixed(2));
    for (const c of chunks(b.say)) add(await speak(c.trim(), 0.95 - (d - 1) * 0.03));
    add(new Float32Array(Math.round(RATE * (d >= 4 ? 1.1 : 0.5))));
  }
  fs.mkdirSync(path.dirname(mp3), { recursive: true });
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', 'pipe:0', '-b:a', '48k', mp3], { input: Buffer.concat(parts) });
  return starts;
}

// uploaded tales first
for (const t of loadTales(ROOT)) {
  const beats = [t.title, t.hook, ...t.paras].filter(Boolean).map(say => ({ say, d: 2 }));
  const mp3 = path.join(AUDIO, 'tales', `${t.slug}.mp3`), mark = `${mp3}.sha`, hash = hashOf(beats);
  if (fs.existsSync(mark) && fs.readFileSync(mark, 'utf8') === hash) continue;
  if (fs.existsSync(`${mp3}.granny`) || outOfTime()) continue;
  await record(beats, mp3);
  fs.writeFileSync(mark, hash);
  console.log(`voiced tale ${t.slug}`);
}

const { entities, entityBySlug, cases, stubs } = loadContent();
const stubBy = Object.fromEntries(stubs.map(s => [s.slug, s]));
const jobs = entities.filter(e => e.story && (!process.argv[2] || e.slug === process.argv[2]))
  .flatMap(e => buildEpisodes(e, { sections: e.sections, cases, entityBySlug, stubBy, srcLabel: x => x }).map(ep => ({ e, ep })))
  .sort((a, b) => a.ep.n - b.ep.n); // every story's telling gets a voice first
for (const { e, ep } of jobs) {
  const file = path.join(AUDIO, `${e.slug}.json`);
  const cfg = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { narrator: 'Synthetic voice (Kokoro)', episodes: {} };
  const name = `ep${ep.n}.mp3`, mp3 = path.join(AUDIO, e.slug, name), hash = hashOf(ep.beats), old = cfg.episodes[ep.n];
  if (old && fs.existsSync(mp3) && (!old.hash || old.hash === hash)) continue; // a human recording (no hash) is never replaced
  if (old?.granny) continue;
  if (outOfTime()) break;
  cfg.episodes[ep.n] = { file: name, hash, beats: await record(ep.beats, mp3) };
  fs.writeFileSync(file, JSON.stringify(cfg, null, 1) + '\n');
  console.log(`voiced ${e.slug} episode ${ep.n}`);
}
