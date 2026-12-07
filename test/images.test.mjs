import test from 'node:test';
import assert from 'node:assert/strict';
import { collectImages, toCandidate, cleanTitle } from '../scripts/lib/images.mjs';

const ii = (title, o = {}) => ({ title, imageinfo: [{ mime: 'image/jpeg', width: 1600, url: 'u/' + title, thumburl: 't/' + title, descriptionurl: 'd/' + title, extmetadata: { LicenseShortName: { value: o.lic || 'CC BY-SA 4.0' }, Artist: { value: '<a>Someone</a>' }, ImageDescription: { value: o.desc || '' }, Categories: { value: o.cats || '' } } }] });
const fakeGet = routes => async url => { const k = Object.keys(routes).find(k => url.includes(k)); if (!k) throw new Error('404 ' + url); return routes[k]; };
const pagesOf = (...p) => ({ query: { pages: Object.fromEntries(p.map((x, i) => [i + 1, x])) } });

test('Wikipedia article images are collected, junk and non-free files are dropped', async () => {
  const get = fakeGet({
    'prop=pageprops': { query: { pages: { 1: { pageprops: { wikibase_item: 'Q1' } } } } },
    'wbgetclaims': { claims: { P18: [{ mainsnak: { datavalue: { value: 'Lamashtu head.jpg' } } }] } },
    'prop=images': { query: { pages: { 1: { images: [{ title: 'File:Lamashtu plaque Louvre.jpg' }, { title: 'File:Commons-logo.svg' }, { title: 'File:Nonfree thing.jpg' }, { title: 'File:Lamashtu head.jpg' }, { title: 'File:Cosplay at Comic-Con.jpg' }, { title: 'File:Symbol.png' }] } } } },
    'list=categorymembers': { query: { categorymembers: [] } },
    'generator=search': { query: { pages: {} } },
    'prop=imageinfo': pagesOf(ii('File:Lamashtu head.jpg'), ii('File:Lamashtu plaque Louvre.jpg'), { title: 'File:Nonfree thing.jpg' }, ii('File:Cosplay at Comic-Con.jpg'), ii('File:Lamashtu tablet.jpg', { lic: 'CC BY-NC 4.0' })),
  });
  const r = await collectImages({ get, name: 'Lamashtu', wikiTitle: 'Lamashtu', max: 8 });
  assert.deepEqual(r.map(x => x.title).sort(), ['File:Lamashtu head.jpg', 'File:Lamashtu plaque Louvre.jpg']);
  assert.ok(r.every(x => x.license && x.author && x.page));
});

test('max is respected and duplicates are removed', async () => {
  const many = Array.from({ length: 12 }, (_, i) => ii(`File:Pazuzu ${i}.jpg`));
  const get = fakeGet({ 'prop=pageprops': { query: { pages: {} } }, 'prop=images': { query: { pages: { 1: { images: many.map(m => ({ title: m.title })) } } } }, 'list=categorymembers': { query: { categorymembers: many.map(m => ({ title: m.title })) } }, 'prop=imageinfo': pagesOf(...many) });
  const r = await collectImages({ get, name: 'Pazuzu', wikiTitle: 'Pazuzu', max: 5 });
  assert.equal(r.length, 5); assert.equal(new Set(r.map(x => x.title)).size, 5);
});

test('API failures never throw; search results must still pass the relevance test', async () => {
  const get = fakeGet({ 'generator=search': pagesOf(ii('File:Red-mantled dragonlet.jpg', { desc: 'a dragonfly' }), ii('File:Aka Manto illustration.jpg', { desc: 'Illustration of the Aka Manto ghost legend' })) });
  const r = await collectImages({ get, name: 'Aka Manto', wikiTitle: null, max: 8 });
  assert.deepEqual(r.map(x => x.title), ['File:Aka Manto illustration.jpg']);
});

test('licence and size gates', () => {
  const base = { trusted: true, name: 'X' };
  assert.equal(toCandidate(ii('File:A.jpg', { lic: 'CC BY-NC-SA 4.0' }), base), null);
  assert.equal(toCandidate(ii('File:A.jpg', { lic: 'Public domain' }), base)?.license, 'Public domain');
  const small = ii('File:B.jpg'); small.imageinfo[0].width = 300; assert.equal(toCandidate(small, base), null);
  assert.equal(cleanTitle('File:Lamashtu_plaque (12345678).jpg'), 'Lamashtu plaque');
});
