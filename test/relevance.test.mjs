// Regression tests built from the REAL bad output of the live research and image bots (December 2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { profileFor } from '../scripts/lib/traditions.mjs';
import { rankContext, nameVariants, rank, pickWikipediaHit, summaryIsAbout, wikidataMatches, cleanAliases, absUrl, imageIsRelevant, mentions } from '../scripts/lib/relevance.mjs';

const real = JSON.parse(fs.readFileSync(new URL('./fixtures/lamashtu-real-run.json', import.meta.url), 'utf8'));
const v = nameVariants('Lamashtu');

test('Wikipedia: "Alû" is rejected for Lamashtu, the real article is accepted', () => {
  assert.equal(summaryIsAbout({ title: real.research.wikipedia.title, extract: real.research.wikipedia.extract, type: 'standard' }, v), false);
  assert.equal(pickWikipediaHit([{ title: 'Alû', snippet: 'a demon related to Lamashtu' }, { title: 'Lamashtu' }], v).title, 'Lamashtu');
  assert.equal(pickWikipediaHit([{ title: 'Alû', snippet: 'mentions Lamashtu' }], v), null, 'a snippet mention alone must not be enough');
  assert.equal(summaryIsAbout({ title: 'Lamashtu', extract: 'Lamashtu was a female demon...', type: 'standard' }, v), true);
  assert.equal(summaryIsAbout({ title: 'Mercury', type: 'disambiguation', extract: '' }, nameVariants('Mercury')), false);
});

test('Wikidata: keeps the mythological item, drops the D&D character and the museum plaque', () => {
  const kept = wikidataMatches(real.research.wikidata, v);
  assert.deepEqual(kept.map(e => e.id), ['Q767219']);
});

test('Candidates: generic Crossref noise and unrelated full-text hits are not strong matches', () => {
  for (const k of ['crossref', 'internet_archive', 'library_of_congress']) assert.equal(rank(real.research.candidates[k], v).strong.length, 0, k);
  assert.equal(rank(real.research.candidates.crossref, v, undefined, 0).weak.length, 0, 'weakCap 0 drops them entirely');
  const good = rank([{ title: 'Lamashtu plaque in the Louvre' }, { title: 'Mythology and Pseudo-Mythology' }], v);
  assert.equal(good.strong.length, 1);
});

test('Aliases: museum objects, catalogue numbers and sentences are dropped; real names survive', () => {
  const out = cleanAliases(real.names.map(n => ({ name: n.name })), 'Lamashtu').map(a => a.name);
  assert.ok(out.includes('Labartu') && out.includes('Ламашту') && out.includes('ラマシュトゥ'));
  assert.ok(!out.some(n => /plaque|tablette|AO 7088/i.test(n)));
  assert.ok(!out.includes('Lamashtu'), 'primary name is not repeated');
});

test('LOC protocol-relative URLs become absolute', () => {
  assert.equal(absUrl('//www.loc.gov/aba/x.html'), 'https://www.loc.gov/aba/x.html');
  assert.equal(absUrl('/item/1/'), 'https://www.loc.gov/item/1/');
});

test('Images: every wrong pick the bot made on 2026-12-06 is rejected', () => {
  const bad = [
    ['Aka Manto', { title: 'File:Red-mantled dragonlet (Erythrodiplax fervida) female.JPG', description: 'A female red-mantled dragonlet' }],
    ['The Krasue', { title: "File:Keep Calm and I'm Not Krasue.png", description: 'Keep calm meme about Krasue folklore' }],
    ['The Wendigo', { title: 'File:San Diego Comic-Con 2014 - Wendigo (14769206244).jpg', description: 'A cosplayer dressed as the Wendigo' }],
    ['The Pontianak', { title: 'File:Betang Pontianak.jpg', description: 'Traditional longhouse in the city of Pontianak' }],
  ];
  for (const [name, f] of bad) assert.equal(imageIsRelevant(f, name), false, f.title);
});

test('Images: genuine art of the entity is accepted', () => {
  assert.equal(imageIsRelevant({ title: 'File:Pazuzu heads BM.jpg', description: 'Bronze head of the Mesopotamian demon Pazuzu, British Museum' }, 'Pazuzu'), true);
  assert.equal(imageIsRelevant({ title: 'File:Lamashtu plaque Louvre.jpg', description: 'Amulet plaque against Lamashtu', categories: 'Lamashtu|Mesopotamian demons' }, 'Lamashtu'), true);
  assert.equal(imageIsRelevant({ title: 'File:Pazuzu heads BM.jpg', description: 'bronze head' }, 'Lamashtu'), false, 'name must be present');
});

test('mentions() is whole-word, accent-insensitive', () => {
  assert.equal(mentions('The Lámashtu amulet', v), true);
  assert.equal(mentions('Lamashtuesque', v), false);
});

test('Homonym: Indonesian "penanggalan" (calendar/dating) papers are not treated as vampire sources', () => {
  const v = nameVariants('Penanggalan');
  const noise = ['Studi Komparatif Sistem Penanggalan Istirhamiah dan Sistem Penanggalan Masehi', 'Penanggalan Radioaktif: Mengungkap Sejarah dan Peradaban Bumi', 'HISTORISITAS PENANGGALAN JAWA ISLAM', 'Sejarah Penanggalan India'].map(title => ({ title }));
  const r = rankContext(noise, v);
  assert.equal(r.strong.length, 3, 'with no folklore context at most 3 name-only hits are kept, flagged as low confidence');
  const mixed = rankContext([...noise, { title: 'The Penanggalan vampire in Malay folklore' }], v, undefined, 0);
  assert.deepEqual(mixed.strong.map(x => x.title), ['The Penanggalan vampire in Malay folklore']);
  assert.equal(mixed.weak.length, 0);
});

test('Tradition profiles: Indian entities get Indian libraries, languages and the DLI collection', () => {
  const p = profileFor('Indian Hindu');
  assert.ok(p.keys.includes('indian') && p.wikisource_langs.includes('hi') && p.ia_collections.includes('digitallibraryindia'));
  assert.ok(p.libraries.some(l => /GRETIL/.test(l.name)));
  assert.equal(profileFor('Moldovan').keys.length, 0);
  assert.ok(profileFor('Malay / Indonesian').keys.includes('malay'));
});

test('Native scripts survive normalisation (Devanagari is not shredded) and match whole words', () => {
  const v = nameVariants('Vetala', ['वेताल']);
  assert.equal(mentions('वेताल पचीसी की कहानियाँ', v), true);
  assert.equal(mentions('बेताल', v), false);
});
