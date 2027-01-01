// Static site generator for The Forbidden Archive. No runtime dependencies; map/fonts are build-time only.
import { loadTales } from './lib/tales.mjs';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { listenPages, tellingCard } from './pages-listen.mjs';
import { createRequire } from 'node:module';
import {
  ROOT, loadContent, readJSON, esc, TAGS, TAG_BY_KEY, SECTIONS, GROUPS, ERAS, LEVELS, RELIABILITY, LIBRARY_GROUPS, REL_TYPES, PERIODS, SOURCE_TYPES
} from './lib/schema.mjs';
import {
  makeCtx, layout, SCENE_BY_SLUG, sceneSvg, eyeMark, sigil, tagBadge, levelBadge, relBadge, verifBadge, sourceTypeLabel, fmtYear, plural, jsonScript, nameInitial
} from './lib/render.mjs';

const require = createRequire(import.meta.url);
const cfg = readJSON(path.join(ROOT, 'site.config.json'));
const DIST = path.join(ROOT, 'dist');
const domain = (process.env.CUSTOM_DOMAIN || cfg.domain || '').trim();
const repo = process.env.GITHUB_REPOSITORY || cfg.repo;
let base = (process.env.BASE_PATH ?? '').replace(/\/$/, '');
import { loadGallery, creditHtml } from './lib/gallery.mjs';
const ctx = makeCtx({ cfg, base, repo });
ctx.siteUrl = process.env.SITE_URL || (domain ? `https://${domain}` : '');
if (process.env.CF_PAGES && !process.env.BASE_PATH) base = '';
const { u } = ctx;

const D = loadContent({ includeDrafts: true });
const { classifications, sources, sourceById, entities, entityBySlug, cases, stubs, queue, drafts } = D;
const classBy = Object.fromEntries(classifications.map(c => [c.slug, c]));
const stubBy = Object.fromEntries(stubs.map(s => [s.slug, s]));
const caseBy = Object.fromEntries(cases.map(c => [c.slug, c]));
// Real build date (UTC) so "tonight's telling" and "entity of the day" rotate on every rebuild.
// Set BUILD_DATE=YYYY-MM-DD for reproducible builds.
const buildDate = /^\d{4}-\d{2}-\d{2}$/.test(process.env.BUILD_DATE || '') ? process.env.BUILD_DATE : new Date().toISOString().slice(0, 10);

const out = (p, html) => { const f = path.join(DIST, p.endsWith('/') ? p + 'index.html' : p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, html); };
const page = (p, opts) => out(p, layout(ctx, { path: p, ...opts }));
const A = (href, text, attrs = '') => `<a href="${u(href)}" ${attrs}>${text}</a>`;
const entLink = slug => entityBySlug[slug] ? A(`/entity/${slug}/`, esc(entityBySlug[slug].name)) : stubBy[slug] ? `<span class="stub-name" title="Dossier not yet written">${esc(stubBy[slug].name)}</span>` : esc(slug);
const classChip = slug => `<a class="chip" href="${u(`/classifications/${slug}/`)}"><span class="glyph">${esc(classBy[slug]?.glyph)}</span>${esc(classBy[slug]?.name)}</a>`;
const srcLabel = id => { const s = sourceById[id]; return s ? `${s.author.split(/[;(]/)[0].trim()}, ${s.title.replace(/\s*\(.*?\)$/, '').slice(0, 70)} (${s.date.split(/[;(]/)[0].trim()})` : id; };

// ============ assets ============
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(path.join(DIST, 'assets/fonts'), { recursive: true });
const settings = fs.existsSync(path.join(ROOT, 'content/settings.json')) ? JSON.parse(fs.readFileSync(path.join(ROOT, 'content/settings.json'), 'utf8')) : {};
for (const f of ['studio.js', 'bg.mp4']) fs.copyFileSync(path.join(ROOT, 'src/assets', f), path.join(DIST, 'assets', f));
const asset = f => fs.readFileSync(path.join(ROOT, 'src/assets', f), 'utf8');
fs.writeFileSync(path.join(DIST, 'assets/app.js'), asset('app.js') + '\n;' + asset('theme.js'));
fs.copyFileSync(path.join(ROOT, 'src/assets/listen.js'), path.join(DIST, 'assets/listen.js'));
for (const f of ['favicon.svg', 'og.png']) fs.copyFileSync(path.join(ROOT, 'src/assets', f), path.join(DIST, 'assets', f));
const FONTS = [['grenze-gotisch', 'Grenze Gotisch', [700]], ['cinzel', 'Cinzel', [500, 700]], ['cormorant-garamond', 'Cormorant Garamond', [400, 500, 600], true], ['inter', 'Inter', [400, 500, 600]], ['libre-baskerville', 'Libre Baskerville', [400], true], ['ibm-plex-mono', 'IBM Plex Mono', [400, 500]]];
let fontCss = '', fontsFound = 0;
for (const [pkg, family, weights, italic] of FONTS) for (const style of italic ? ['normal', 'italic'] : ['normal']) for (const w of weights) {
  const file = `${pkg}-latin-${w}-${style}.woff2`, src = path.join(ROOT, 'node_modules/@fontsource', pkg, 'files', file);
  if (!fs.existsSync(src)) continue;
  fs.copyFileSync(src, path.join(DIST, 'assets/fonts', file)); fontsFound++;
  fontCss += `@font-face{font-family:'${family}';font-style:${style};font-weight:${w};font-display:swap;src:url(fonts/${file}) format('woff2')}\n`;
}
fs.writeFileSync(path.join(DIST, 'assets/style.css'), fontCss + asset('style.css') + asset('theme.css') + (settings.columns ? `@media(min-width:900px){:has(>.card){grid-template-columns:repeat(${Number(settings.columns)},minmax(0,1fr))!important}}` : ''));
// Content-hash cache-busting: browsers/CDN can never serve a stale stylesheet or script against new HTML.
globalThis.__ASSET_V = Object.fromEntries(['style.css', 'app.js', 'listen.js'].map(f => [f, crypto.createHash('sha1').update(fs.readFileSync(path.join(DIST, 'assets', f))).digest('hex').slice(0, 10)]));
if (!fontsFound) console.warn('! No @fontsource fonts found (run npm ci). Falling back to system serif/sans.');

// ============ derived data ============
const byClass = Object.fromEntries(classifications.map(c => [c.slug, entities.filter(e => e.classifications.includes(c.slug))]));
const totals = { entities: entities.length, claims: entities.reduce((a, e) => a + e.counts.claims, 0), sources: sources.length, cases: cases.length, classes: classifications.length };
const recent = [...entities].sort((a, b) => (b.added || '').localeCompare(a.added || '') || b.id.localeCompare(a.id));
const pendingPassages = e => e.passages.filter(p => !p.original).length;

// ============ entity card ============
// Reading order of the stories, each with the line that hands the reader to the next one.
const THREAD = [
  ['banshee', 'You heard her before you saw anything. The next one weeps too.'],
  ['la-llorona', 'La Llorona cries for her children. The next woman never got to hold hers.'],
  ['pontianak', 'Stay in Southeast Asia, after dark. The next one leaves her body behind.'],
  ['krasue', 'One spirit leaves its body. The next goes looking for one.'],
  ['dybbuk', 'A dybbuk is driven out by ritual. The next was invited in, as protection.'],
  ['pazuzu', 'Pazuzu rides the wind. Something else walks in winter, and it is always hungry.'],
  ['wendigo', 'The wendigo takes and takes. The next one only asks a question.'],
  ['aka-manto', 'He asks you to choose. The first voice gives you no choice at all.']
];
const findEntity = slug => entities.find(x => x.slug === slug);
// A hooded figure in fog, for entities with no photograph yet.
function artSvg(e) {
  const h = [...e.slug].reduce((a, c) => a + c.charCodeAt(0), 0), x = 160 + h % 41;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 450"><defs><radialGradient id="g" cx="${30 + h % 40}%" cy="28%" r="80%"><stop offset="0" stop-color="${h % 2 ? '#6a0f1c' : '#163f5e'}"/><stop offset="1" stop-color="#050306"/></radialGradient><filter id="b"><feGaussianBlur stdDeviation="14"/></filter></defs><rect width="360" height="450" fill="url(#g)"/><circle cx="${x}" cy="150" r="96" fill="#e8d9c8" opacity=".16" filter="url(#b)"/><path d="M${x} 110c-42 0-58 40-58 78 0 22 6 34-4 54-20 42-44 120-52 208h228c-8-88-32-166-52-208-10-20-4-32-4-54 0-38-16-78-58-78z" fill="#040205"/><circle cx="${x - 13}" cy="172" r="3.5" fill="#ff2a2a"/><circle cx="${x + 13}" cy="172" r="3.5" fill="#ff2a2a"/><ellipse cx="180" cy="430" rx="230" ry="46" fill="#9fb6d0" opacity=".16" filter="url(#b)"/></svg>`;
}
// Illustrations between the parts of a story: more photos when there are any, drawn scenes otherwise.
const SCENES = [
  '<circle cx="540" cy="70" r="38" fill="#e8d9c8" opacity=".8"/><path d="M0 220 120 180 240 210 330 150h40l100 65 130-40 100 35v90H410l-55-145h-10L290 300H0z" fill="#040205"/><path d="M342 170c0-24 16-24 16 0l7 42h-30z" fill="#000"/>',
  '<rect x="250" y="40" width="200" height="220" fill="#9fb6d0" opacity=".22"/><path d="M250 150h200M350 40v220M250 40h200v220H250z" stroke="#040205" stroke-width="12" fill="none"/><g stroke="#e8d9c8" stroke-width="7" stroke-linecap="round" opacity=".6"><path d="M382 205l-10-25M393 196l-3-32M405 196l4-32M415 205l12-22"/><ellipse cx="398" cy="215" rx="13" ry="16" fill="#e8d9c8"/></g>',
  '<ellipse cx="350" cy="190" rx="120" ry="34" fill="#040205" stroke="#6a3038" stroke-width="10"/><path d="M235 195v105h230V195c-30 45-200 45-230 0z" fill="#12070b"/><circle cx="332" cy="186" r="4" fill="#ff2a2a"/><circle cx="368" cy="186" r="4" fill="#ff2a2a"/>'
];
function scene(e, k) {
  const p = (gallery[e.slug] || [])[k];
  return p ? `<figure class="kz-scene"><img src="${p.src}" alt="${esc(p.alt || p.caption || e.name)}" loading="lazy"><figcaption>${esc([p.author, p.license].filter(Boolean).join(' · '))}</figcaption></figure>`
    : `<figure class="kz-scene" aria-hidden="true"><svg viewBox="0 0 700 300">${SCENES[(k - 1) % SCENES.length]}</svg></figure>`;
}
// One episode per entity: one player, English or Hindi, the words and the voice together.
function episodeOf(e) {
  const load = f => fs.existsSync(path.join(ROOT, 'content', f)) ? JSON.parse(fs.readFileSync(path.join(ROOT, 'content', f), 'utf8')) : null;
  const ep = load(`episodes/${e.slug}.json`);
  if (ep) return ep;
  const h = load(`hindi/${e.slug}.json`);
  return { title: e.story.title, en: e.story.paragraphs.map(p => p[0]), hi: h ? [h.hook, ...h.paragraphs] : [] };
}
function audioOf(e, lang) {
  const found = [`${e.slug}/episode-${lang}.mp3`, lang === 'en' ? `${e.slug}/ep1.mp3` : `hindi/${e.slug}.mp3`].find(f => fs.existsSync(path.join(ROOT, 'content/audio', f)));
  return found ? u(`/audio/${found}`) : '';
}
function player(en, hi) {
  return `<div class="lang-bar"><button type="button" data-l="en" class="on">English</button><button type="button" data-l="hi">हिन्दी</button><audio controls preload="none" data-en="${en}" data-hi="${hi}"${en ? ` src="${en}"` : ' hidden'}></audio><span class="none"${en ? ' hidden' : ''}>Audio is still being recorded.</span></div>`;
}
function words(lang, paras, e) {
  let shot = 0;
  const list = paras.length ? paras : ['हिन्दी कहानी रिकॉर्ड हो रही है।'];
  return `<div class="kz-ep" data-l="${lang}" lang="${lang}"${lang === 'hi' ? ' hidden' : ''}>${list.map((x, i) => `${e && i && i % 5 === 0 ? scene(e, ++shot) : ''}<p class="t">${esc(x)}</p>`).join('')}</div>`;
}
function podcasts(e) {
  const q = s => encodeURIComponent(s), lang = settings.regional || 'Marathi', yt = 'https://www.youtube.com/results?search_query=', sp = 'https://open.spotify.com/search/';
  const list = settings.podcasts?.[e.slug]?.length ? settings.podcasts[e.slug] : [
    { title: 'English podcasts', url: `${sp}${q(`${e.name} horror`)}/podcasts` }, { title: 'Hindi podcasts', url: `${sp}${q(`${e.name} hindi horror`)}/podcasts` },
    { title: 'Hindi on YouTube', url: `${yt}${q(`${e.name} hindi horror story podcast`)}` }, { title: `${lang} on YouTube`, url: `${yt}${q(`${e.name} ${lang} horror story podcast`)}` }];
  return `<nav class="kz-pods" aria-label="Podcasts"><b>Hear more:</b>${list.map(p => `<a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.title)}</a>`).join('')}</nav>`;
}
function taleHtml(e) {
  const s = e.story;
  if (!s) return '';
  const at = THREAD.findIndex(t => t[0] === e.slug);
  const next = at >= 0 ? findEntity(THREAD[(at + 1) % THREAD.length][0]) : null;
  const photo = picture(e), ep = episodeOf(e);
  return `<article class="tale"><header class="tale-open"><figure><img src="${photo.src}" alt="${esc(photo.alt || photo.caption || e.name)}"><figcaption>${esc([photo.author, photo.license].filter(Boolean).join(' · '))}</figcaption></figure>${settings.ratings?.[e.slug] ? `<p class="kz-rate" title="Horror rating">${'☠'.repeat(settings.ratings[e.slug])}</p>` : ''}<p class="kicker">${esc(e.name)} · ${esc(e.traditions.join(' / '))}</p><h1>${esc(ep.title || s.title)}</h1><p class="kz-hook">${esc(s.hook)}</p></header>
${player(audioOf(e, 'en'), audioOf(e, 'hi'))}${podcasts(e)}
${e.sensitivity?.level === 'living-tradition' ? `<div class="sens"><b>Living tradition.</b> ${esc(e.sensitivity.note)}</div>` : ''}<p class="small muted">A dramatised telling. The people in these stories are invented; the facts and sources are in the case file below.</p>${words('en', ep.en, e)}${words('hi', ep.hi, e)}
<section class="kz-rules"><h2>The rules</h2><ol>${s.rules.map(r => `<li>${esc(r)}</li>`).join('')}</ol></section>
${next ? `<aside class="next" data-seen="${e.slug}"><p>${esc(THREAD[at][1])}</p><a class="btn primary big" href="${u(`/entity/${next.slug}/`)}">Next story: ${esc(next.name)}</a></aside>` : ''}</article>`;
}

const allTales = loadTales(ROOT);
// a tale goes live only once it has audio, so words and voice arrive together
const tales = allTales.filter(t => fs.existsSync(path.join(ROOT, 'content/audio/tales', `${t.slug}.mp3`)));
function talesHtml() {
  return tales.length ? `<section class="wrap block"><h2 class="sec">New tales</h2><ul class="newtales">${tales.map(t => `<li><a href="${u(`/tales/${t.slug}/`)}"><b>${esc(t.title)}</b><span>${esc(t.hook)}</span></a></li>`).join('')}</ul></section>` : '';
}
function threadHtml() {
  const stops = THREAD.filter(t => findEntity(t[0]));
  return `<section class="wrap block thread"><h2 class="sec">One night, ${stops.length} stories</h2><p class="muted">Begin anywhere. Each story leads you to the next.</p><ol>${stops.map(([slug, bridge]) => { const e = findEntity(slug); return `<li><a data-slug="${slug}" href="${u(`/entity/${slug}/`)}"><b>${esc(e.story?.title || e.name)}</b><span>${esc(e.name)}</span></a><p>${esc(bridge)}</p></li>`; }).join('')}</ol></section>`;
}

function entityCard(e) {
  const aka = e.names.filter(n => n.kind !== 'primary' && n.script !== 'Jawi' && !/^native/.test(n.kind)).slice(0, 3).map(n => n.name).join(' · ');
  const countries = e.regions.map(r => r.iso).join(' ');
  return `<article class="card ecard" data-class="${e.classifications.join(' ')}" data-country="${countries}" data-period="${e.earliest_period}" data-type="${esc(e.entity_type)}" data-trad="${esc(e.traditions.join('|'))}" data-prim="${e.counts.primary_sources}" data-acad="${e.counts.academic_sources}" data-pass="${e.counts.passages}" data-src="${e.counts.sources}" data-name="${esc((e.name + ' ' + e.names.map(n => n.name).join(' ')).toLowerCase())}">
<a class="card-art" href="${u(`/entity/${e.slug}/`)}" tabindex="-1" aria-hidden="true">${gallery[e.slug]?.[0] ? `<img class="card-photo" src="${gallery[e.slug][0].src}" alt="" loading="lazy" decoding="async">` : sigil(e.id, { label: e.name, glyph: nameInitial(e.name) })}</a>
<div class="card-body"><p class="mono id">${e.id}</p><h3><a href="${u(`/entity/${e.slug}/`)}">${esc(e.name)}</a></h3>
${aka ? `<p class="aka">${esc(aka)}</p>` : ''}
<p class="meta">${esc(classBy[e.primary_classification].name)} · ${esc(e.region_label)}</p>
<p class="desc">${esc(e.summary)}</p>
<p class="foot"><span>${plural(e.counts.sources, 'source')}</span><span>${plural(e.counts.claims, 'tagged claim')}</span>${verifBadge(e.verification)}</p></div></article>`;
}

// ============ LISTEN (narrated tellings) ============
const credits = fs.existsSync(path.join(ROOT, 'content/images/credits.json')) ? readJSON(path.join(ROOT, 'content/images/credits.json')) : {};
const gallery = loadGallery({ ROOT, DIST, u, credits });
// pictures chosen in the studio come first
for (const [slug, i] of Object.entries(settings.images || {})) if (fs.existsSync(path.join(ROOT, 'content/custom', i.file))) gallery[slug] = [{ ...(gallery[slug]?.[0] || {}), src: u(`/assets/custom/${i.file}`), alt: i.credit, caption: i.credit, author: i.credit, license: '', licenseUrl: i.source, source: i.source }, ...(gallery[slug] || [])];
if (fs.existsSync(path.join(ROOT, 'content/custom'))) fs.cpSync(path.join(ROOT, 'content/custom'), path.join(DIST, 'assets/custom'), { recursive: true });
const rank = e => { const i = (settings.order || []).indexOf(e.slug); return i < 0 ? 99 : i; };
if (settings.order) entities.sort((a, b) => rank(a) - rank(b));
// Entities with no photograph get artwork, so no space is left empty.
fs.mkdirSync(path.join(DIST, 'assets/art'), { recursive: true });
for (const e of entities.filter(e => !gallery[e.slug]?.[0])) fs.writeFileSync(path.join(DIST, 'assets/art', `${e.slug}.svg`), artSvg(e));
const picture = e => gallery[e.slug]?.[0] || { src: u(`/assets/art/${e.slug}.svg`), alt: `Artwork for ${e.name}`, author: 'Artwork, not a photograph' };
for (const e of entities) { const d = path.join(ROOT, 'content/audio', e.slug); if (fs.existsSync(d)) fs.cpSync(d, path.join(DIST, 'audio', e.slug), { recursive: true }); }
if (fs.existsSync(path.join(ROOT, 'content/audio/hindi'))) fs.cpSync(path.join(ROOT, 'content/audio/hindi'), path.join(DIST, 'audio/hindi'), { recursive: true });
// Pictures for the "Now watching" panel (theme.js).
fs.mkdirSync(path.join(DIST, 'data'), { recursive: true });
fs.writeFileSync(path.join(DIST, 'data/watch.json'), JSON.stringify(entities.map(e => { const g = picture(e); return { name: e.name, url: u(`/entity/${e.slug}/`), img: g.src, credit: [g.author, g.license].filter(Boolean).join(' · '), rating: settings.ratings?.[e.slug] || 0 }; })));
const tellings = listenPages({ gallery, credits, classBy, entities, entityBySlug, cases, stubBy, srcLabel, sourceById, u, page, A, cfg, ROOT, DIST });

// ============ HOME ============
{
  const feat = entities.map((e, i) => `<article class="feat" data-i="${i}" ${i === (new Date(buildDate).getTime() / 864e5 | 0) % entities.length ? '' : 'hidden'}>
<div class="feat-art">${sigil(e.id, { label: e.name, glyph: nameInitial(e.name), size: 'hero' })}</div>
<div><p class="kicker">Entity of the day</p><p class="mono id">${e.id} • ${esc(e.traditions.join(' / ').toUpperCase())}</p><h3>${esc(e.name)}</h3><blockquote>${esc(e.tagline)}</blockquote><p>${esc(e.summary)}</p><p>${A(`/entity/${e.slug}/`, 'Open the dossier →', 'class="btn"')}</p></div></article>`).join('');
  const docs = [...sources].filter(s => s.level !== 'F').sort((a, b) => (a.level - b.level)).slice(0, 6);
  const tonight = tellings[(new Date(buildDate).getTime() / 864e5 | 0) % tellings.length]; const tonightScene = SCENE_BY_SLUG[tonight.slug] || 'forest';
  page('/', {
    cls: 'home',
    body: `<section class="hero cinema">${sceneSvg('kritzaar-home', 'forest')}<div class="fog fog1"></div><div class="fog fog2"></div><div class="fog fog3"></div><div class="vignette"></div><div class="eyes" id="eyes" aria-hidden="true"></div>
<div class="wrap hero-in"><p class="kicker">${esc(cfg.kicker)}</p><h1>THE FORBIDDEN<br>ARCHIVE</h1><p class="sub">Some stories are better heard in the dark.</p>
<p class="cta"><a class="btn primary big" href="${u(`/entity/${tonight.slug}/listen/`)}" id="tonight-btn">▶ Begin tonight’s telling</a> ${A('/listen/', 'All tellings', 'class="btn"')}</p>
<p class="small muted">Headphones recommended · contains disturbing themes · narrated horror, then the evidence behind it</p><p id="continue-slot"></p>
<p class="taglines" id="taglines" data-lines='${esc(JSON.stringify(cfg.taglines))}'>${esc(cfg.taglines[0])}</p></div></section>
${talesHtml()}${threadHtml()}
<section class="wrap block tonight"><p class="kicker">Tonight’s telling · ${esc(tonight.name)}</p><div class="tonight-in"><div class="tn-art">${sceneSvg(tonight.id, tonightScene)}</div><div><h2>${esc(tonight.story.title)}</h2><p class="thook big">${esc(tonight.story.hook)}</p><ol class="mini-rules">${tonight.story.rules.slice(0, 3).map(r => `<li>${esc(r)}</li>`).join('')}</ol><p>${A(`/entity/${tonight.slug}/listen/`, '▶ Listen — ' + tonight.eps[0].minutes + ' min', 'class="btn primary"')} ${A(`/entity/${tonight.slug}/`, 'Open the file', 'class="btn"')}</p></div></div></section>
<section class="wrap block"><div class="sec-head"><h2 class="sec">The listening room</h2>${A('/listen/', 'All tellings →', 'class="more"')}</div><div class="tgrid">${tellings.map(e => tellingCard(e, { u })).join('')}</div></section>
<section class="wrap block three"><div><h3>1 · Listen</h3><p>Every entity begins as a story written to be heard. No page of text. Press play.</p></div><div><h3>2 · Witness the evidence</h3><p>Seven more episodes bring the documents, witnesses and variations in as you listen.</p></div><div><h3>3 · Discover the truth</h3><p>Each telling ends by separating what is documented, what is folklore, and what the archive invented.</p></div></section>
<section class="wrap block"><h2 class="sec">Entity of the day</h2>${feat}</section>
<section class="wrap block"><div class="sec-head"><h2 class="sec">Explore the classifications</h2>${A('/classifications/', 'All twelve →', 'class="more"')}</div>
<div class="grid cls">${classifications.map(c => `<a class="card cls-card" href="${u(`/classifications/${c.slug}/`)}"><span class="num mono">${String(c.n).padStart(2, '0')}</span><span class="glyph big">${esc(c.glyph)}</span><h3>${esc(c.name)}</h3><p class="muted">${plural(byClass[c.slug].length, 'dossier')} · ${queue.filter(q => q.classification === c.slug).length} queued</p></a>`).join('')}</div></section>
<section class="wrap block"><div class="sec-head"><h2 class="sec">The files behind the stories</h2>${A('/archive/', 'Entity archive →', 'class="more"')}</div><div class="grid ents">${recent.slice(0, 4).map(entityCard).join('')}</div></section>
<section class="wrap block"><div class="sec-head"><h2 class="sec">Historical documents &amp; discoveries</h2>${A('/library/', 'Historical library →', 'class="more"')}</div>
<div class="parch-list">${docs.map(s => `<a class="parch-row" href="${u(`/library/${s.id}/`)}"><span class="mono">${levelBadge(s.level)}</span><span><b>${esc(s.title)}</b><br><small>${esc(s.author)} · ${esc(s.date)}</small></span><span class="small">${esc(sourceTypeLabel(s.type))}</span></a>`).join('')}</div></section>
<section class="wrap block"><div class="sec-head"><h2 class="sec">Case files</h2>${A('/cases/', 'All cases →', 'class="more"')}</div><div class="grid cases">${cases.slice(0, 3).map(caseCard).join('')}</div></section>
<section class="wrap block three"><div><h3>Depth over quantity</h3><p>Fifty exceptionally researched dossiers are better than five thousand shallow ones.</p></div><div><h3>Research over sensationalism</h3><p>Every claim carries a tag and a source. Contradictions are preserved, not smoothed away.</p></div><div><h3>Atmosphere over clutter</h3><p>Dark by design, easy to navigate. The darkness comes from contrast, typography and restraint.</p></div></section>`,
    script: jsonScript('descent-data', descentList())
  });
}

function caseCard(c) {
  return `<a class="card case-card" href="${u(`/cases/${c.slug}/`)}"><p class="mono id">${c.id}</p><h3>${esc(c.title)}</h3><p class="meta">${esc(c.date_label)} · ${esc(c.location.country)}</p><p class="desc">${esc(c.summary)}</p><p class="foot">${c.entities.map(s => `<span>${esc(entityBySlug[s]?.name || s)}</span>`).join('')}</p></a>`;
}
function descentList() {
  return [
    ...entities.map(e => ({ t: 'Dossier', n: e.name, u: u(`/entity/${e.slug}/`) })),
    ...cases.map(c => ({ t: 'Case file', n: c.title, u: u(`/cases/${c.slug}/`) })),
    ...sources.map(s => ({ t: 'Forgotten document', n: s.title, u: u(`/library/${s.id}/`) }))
  ];
}

// ============ ARCHIVE (catalogue) ============
{
  const countries = new Map(); entities.forEach(e => e.regions.forEach(r => countries.set(r.iso, r.country)));
  const types = [...new Set(entities.map(e => e.entity_type))].sort();
  const trads = [...new Set(entities.flatMap(e => e.traditions))].sort();
  const opt = (arr) => arr.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('');
  page('/archive/', {
    title: 'Entity Archive', desc: 'A searchable directory of every entity in the Forbidden Archive.', cls: 'catalogue',
    body: `<section class="page-head"><div class="wrap"><p class="kicker">02 — The Entity Catalogue</p><h1>Entity Archive</h1><p class="lead">A searchable directory of all entities. Every card links to a complete dossier.</p>
<p class="subnav">${A('/archive/', 'Catalogue', 'aria-current="page"')} ${A('/network/', 'Relationship network')} ${A('/map/', 'World of entities')}</p></div></section>
<section class="wrap"><form class="filters" id="filters" onsubmit="return false"><label class="f-wide">Search<input type="search" id="f-q" placeholder="Name or alias…"></label>
<label>Classification<select id="f-class"><option value="">All</option>${opt(classifications.map(c => [c.slug, c.name]))}</select></label>
<label>Region / country<select id="f-country"><option value="">All</option>${opt([...countries].sort((a, b) => a[1].localeCompare(b[1])))}</select></label>
<label>Earliest evidence<select id="f-period"><option value="">Any period</option>${opt(Object.entries(PERIODS))}</select></label>
<label>Entity type<select id="f-type"><option value="">All</option>${opt(types.map(t => [t, t]))}</select></label>
<label>Source availability<select id="f-src"><option value="">Any</option><option value="prim">Has primary sources</option><option value="acad">Has academic sources</option><option value="pass">Has catalogued passages</option><option value="many">5 or more sources</option></select></label>
<label>Tradition<select id="f-trad"><option value="">All</option>${opt(trads.map(t => [t, t]))}</select></label>
<button type="reset" class="btn" id="f-reset">Reset</button></form>
<p class="muted" id="f-count" aria-live="polite">${totals.entities} dossiers</p>
<div class="grid ents" id="ent-grid">${[...entities].sort((a, b) => a.name.localeCompare(b.name)).map(entityCard).join('')}</div><p class="empty" id="f-empty" hidden>The archive holds nothing that matches. Yet.</p>
<h2 class="sec mt">Uncharted — awaiting a dossier</h2><p class="muted">Related beings that appear in existing dossiers and in the 50-dossier research queue. <a href="${ctx.requestUrl}">Request one →</a></p>
<ul class="uncharted">${[...stubs.map(s => ({ n: s.name, t: s.tradition })), ...queue.filter(q => !stubBy[q.slug]).map(q => ({ n: q.name, t: q.tradition }))].map(x => `<li><b>${esc(x.n)}</b> <small>${esc(x.t)}</small></li>`).join('')}</ul></section>`
  });
}

// ============ ENTITY PAGE ============
function entityPage(e) {
  const gal = gallery[e.slug] || [];
  const cite = new Map(); let n = 0;
  const num = id => { if (!cite.has(id)) cite.set(id, ++n); return cite.get(id); };
  const chips = ids => (ids || []).filter(i => sourceById[i]).map(i => `<a class="cite" href="#ref-${i}" title="${esc(srcLabel(i))}">${num(i)}</a>`).join('');
  const claim = c => `<li class="claim" data-tag="${c.tag}">${tagBadge(c.tag)}<span class="ctext">${esc(c.text)} ${chips(c.src)}${c.needs_source ? ' <span class="needs" title="A source is still to be added">source needed</span>' : ''}${c.note ? `<em class="cnote"> — ${esc(c.note)}</em>` : ''}${c.case && caseBy[c.case] ? ` <a class="case-link" href="${u(`/cases/${c.case}/`)}">Case file →</a>` : ''}</span></li>`;
  const secHtml = (s) => {
    const sec = e.sections[s.key];
    let inner = '';
    if (s.key === 'bibliography') {
      inner = `<p class="muted">Every source cited in this dossier, in order of first citation. See <a href="#references">References &amp; source reliability</a> for the evaluation of each.</p>`;
    } else if (s.key === 'related-entities') {
      inner = `<ul class="claims">${sec.claims.map(claim).join('')}</ul><div class="rel-grid">${e.relationships.map(r => `<div class="rel-card"><span class="rel-type">${esc(REL_TYPES[r.type])}</span><b>${entLink(r.to)}</b><p class="small muted">${esc(r.note || '')}</p></div>`).join('')}</div>`;
    } else if (s.key === 'famous-cases') {
      const cs = cases.filter(c => c.entities.includes(e.slug));
      inner = `<ul class="claims">${sec.claims.map(claim).join('')}</ul>${cs.length ? `<div class="grid cases">${cs.map(caseCard).join('')}</div>` : ''}`;
    } else {
      inner = (sec.intro ? `<p class="archnote">${esc(sec.intro)}</p>` : '') + (sec.claims.length ? `<ul class="claims">${sec.claims.map(claim).join('')}</ul>` : '') + (sec.gap ? `<p class="gap"><b>Gap in the record.</b> ${esc(sec.gap)}</p>` : '');
    }
    return `<section class="dsec" id="s-${s.key}" data-group="${s.group}"><h2><span class="mono">${String(s.n).padStart(2, '0')}</span> ${esc(s.title)}</h2><p class="dinfo">${esc(s.info)}</p>${inner}</section>`;
  };
  const eraHtml = `<section class="dsec" id="origin-timeline"><h2><span class="mono">⌛</span> The origin timeline</h2><p class="dinfo">How the description changed over time. If the earliest evidence is unknown, the archive says so.</p><ol class="era-list">${e.origin_timeline.map((o, i) => `<li class="era era-${o.status}"><div class="era-dot"></div><div><h3>${esc(ERAS[i].title)} <span class="era-status">${o.status === 'unknown' ? 'Unknown' : o.status === 'disputed' ? 'Disputed' : 'Documented'}</span></h3><p class="small muted">${esc(ERAS[i].info)}</p><ul class="claims">${o.claims.map(claim).join('')}</ul></div></li>`).join('')}</ol></section>`;
  const verHtml = `<section class="dsec" id="versions"><h2><span class="mono">≠</span> Preserved versions</h2><p class="dinfo">Different versions are kept separate and attributed to their sources. Kritzaar never merges them into one definitive story.</p><div class="ver-grid">${e.versions.map(v => `<div class="ver ver-${v.kind}"><p class="mono small">${esc(v.era)}</p><h3>${esc(v.label)}</h3><p>${esc(v.summary)}</p><p>${chips(v.src)}</p></div>`).join('')}</div></section>`;
  const featHtml = e.features.length ? `<section class="dsec" id="features"><h2><span class="mono">◷</span> First appearances in the surviving record</h2><p class="dinfo">When each feature first appears in the sources located so far. “Not yet traced” means the archive has not found it, not that it does not exist.</p><table class="tbl"><thead><tr><th>Feature</th><th>First seen</th><th>Sources</th></tr></thead><tbody>${e.features.map(f => `<tr><td>${esc(f.feature)}${f.note ? `<br><small class="muted">${esc(f.note)}</small>` : ''}</td><td>${esc(f.label)}</td><td>${chips(f.src)}</td></tr>`).join('')}</tbody></table></section>` : '';
  const passHtml = `<section class="dsec" id="documents"><h2><span class="mono">❦</span> Original historical documents</h2><p class="dinfo">Passages catalogued for the Ancient Manuscript Room. Transcriptions are added only from verified, rights-cleared text.</p>${e.passages.map(p => `<div class="parch pass"><p class="mono small">${esc(sourceById[p.source].title)} — ${esc(p.locator)}</p><p>${esc(p.note)}</p><p class="small">${p.original ? 'Transcribed' : '<b>Awaiting verified transcription.</b>'} ${A(`/library/${p.source}/`, 'Open in the Source Explorer →')}</p></div>`).join('') || '<p class="gap">No passages catalogued yet.</p>'}</section>`;
  const encHtml = '';
  const leadsHtml = `<section class="dsec" id="leads"><h2><span class="mono">?</span> Open research leads</h2><p class="dinfo">What the archive has not yet found or confirmed.</p><ul class="leads">${e.leads.map(l => `<li>${esc(l.text)}${l.url ? ` <a href="${esc(l.url)}" rel="noopener">link ↗</a>` : ''}</li>`).join('')}</ul><p><a class="btn" href="${ctx.correctionUrl}">Report a correction or add a source</a></p></section>`;
  // render sections first (so cite numbers assigned in reading order), then references
  const sectionsHtml = SECTIONS.slice(0, 3).map(secHtml).join('') + eraHtml + SECTIONS.slice(3, 14).map(secHtml).join('') + SECTIONS.slice(14).filter(s => s.key !== 'bibliography').map(secHtml).join('') + verHtml + featHtml + passHtml;
  e.source_ids.forEach(num);
  const refs = [...cite.entries()].sort((a, b) => a[1] - b[1]).map(([id, k]) => {
    const s = sourceById[id];
    return `<li id="ref-${id}"><span class="refn">${k}</span><div><p><b><a href="${u(`/library/${id}/`)}">${esc(s.title)}</a></b><br>${esc(s.author)} · ${esc(s.date)} · ${esc(s.language)}</p><p class="rbadges">${levelBadge(s.level)} ${relBadge(s.reliability)} <span class="small muted">${esc(sourceTypeLabel(s.type))}</span>${s.citation_status === 'needs-check' ? ' <span class="needs">citation to be checked</span>' : ''}</p><p class="small"><b>Reliability of the document:</b> ${esc(s.doc_note)}</p>${s.page_ref ? `<p class="small muted">Page reference: ${esc(s.page_ref)}</p>` : ''}${s.link.url ? `<p class="small"><a href="${esc(s.link.url)}" rel="noopener">${s.link.kind === 'search' ? 'Search for this work ↗' : 'Original document ↗'}</a></p>` : ''}</div></li>`;
  }).join('');
  const bib = `<section class="dsec" id="references"><h2><span class="mono">25</span> References &amp; source reliability</h2><p class="dinfo">Bibliography, original sources and further reading.</p><div class="relnote"><b>Read this first.</b> The reliability grade measures the <em>document</em> as evidence of what it records — a belief, a practice, an object. It does not measure whether any supernatural claim is true. A genuine historical book can reliably show that a belief existed without proving that the entity does.</div><ol class="refs">${refs}</ol></section>`;
  const tocGroups = GROUPS.map(g => {
    const secs = SECTIONS.filter(s => s.group === g.n && s.key !== 'bibliography');
    const extra = g.n === 2 ? [['origin-timeline', 'Origin timeline']] : g.n === 8 ? [['versions', 'Preserved versions'], ['features', 'First appearances']] : g.n === 9 ? [['documents', 'Original documents']] : g.n === 11 ? [['references', 'References']] : [];
    const links = [...secs.map(s => [`s-${s.key}`, `${String(s.n).padStart(2, '0')} ${s.title}`]), ...extra];
    return links.length ? `<li><b>${String(g.n).padStart(2, '0')} — ${esc(g.title)}</b><ul>${links.map(([id, t]) => `<li><a href="#${id}">${esc(t)}</a></li>`).join('')}</ul></li>` : '';
  }).join('');
  const t = e.counts.tags;
  const legend = Object.entries(TAGS).map(([c, tg]) => `<button class="tagf" data-tag="${tg.key}" aria-pressed="false">${tagBadge(tg.key)}<span class="n">${t[tg.key] || 0}</span></button>`).join('');
  const idTable = [['Classification', e.classifications.map(classChip).join(' ')], ['Entity type', esc(e.entity_type)], ['Tradition', esc(e.traditions.join(' / '))], ['Region', esc(e.region_label)], ['Earliest evidence', esc(e.earliest_documented.label)], ['Source records', `${e.counts.sources} (${e.counts.primary_sources} primary · ${e.counts.academic_sources} academic)`], ['Tagged claims', String(e.counts.claims)], ['Names', e.names.map(n => `<span title="${esc(n.kind)}">${esc(n.name)}</span>`).join(' · ')]].map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('');
  const galHtml = gal.length ? `<section class="dsec" id="gallery"><h2><span class="mono">▣</span> Images &amp; artefacts</h2><p class="dinfo">Openly licensed images connected to this subject. Credits are listed under each one. Where the image shows an artefact or a modern depiction rather than a historical record, that is not evidence of the claim.</p><div class="gallery">${gal.map(g => `<figure><a href="${g.src}" target="_blank" rel="noopener"><img src="${g.src}" alt="${esc(g.alt || g.caption || e.name)}" loading="lazy" decoding="async"></a><figcaption><b>${esc(g.caption || g.title)}</b><br>${creditHtml(g, esc)}</figcaption></figure>`).join('')}</div></section>` : '';
  const sens = e.sensitivity?.level === 'living-tradition' ? `<div class="sens"><b>Living tradition.</b> ${esc(e.sensitivity.note)}</div>` : '';
  const ld = { '@context': 'https://schema.org', '@type': 'Article', headline: `${e.name} — dossier ${e.id}`, description: e.summary, about: e.name, publisher: { '@type': 'Organization', name: 'Kritzaar' } };
  page(`/entity/${e.slug}/`, {
    title: `${e.name} — Dossier ${e.id}`, desc: e.summary, cls: 'entity',
    extraHead: `<script type="application/ld+json">${JSON.stringify(ld)}</script>`,
    body: `${taleHtml(e, gal)}${e.story ? '<details class="casefile"><summary>Was any of it real? Open the case file</summary>' : ''}<section class="dossier-head"><div class="glow"></div><div class="wrap dh-grid">
<div class="portrait">${gal[0] ? `<a href="#gallery"><img class="portrait-photo" src="${gal[0].src}" alt="${esc(gal[0].alt || gal[0].caption || e.name)}" decoding="async"></a>` : sigil(e.id, { label: e.name, glyph: nameInitial(e.name), size: 'hero' })}<p class="stamp">CLASSIFIED FILE · ${e.id}</p></div>
<div><p class="mono id">ENTITY ID: ${e.id} • ${esc(e.traditions.join(' / ').toUpperCase())}</p><h${e.story ? 2 : 1}>${esc(e.name.toUpperCase())}</h${e.story ? 2 : 1}><blockquote class="tagline">${esc(e.tagline)}</blockquote><p class="lead">${esc(e.summary)}</p>
<p>${verifBadge(e.verification)} <span class="small muted">${esc(e.verification.note)}</span></p>${sens}
<table class="idtable"><tbody>${idTable}</tbody></table></div></div></section>
<div class="wrap dossier"><aside class="toc" aria-label="Dossier contents"><p class="mono small">DOSSIER CONTENTS</p><ul>${tocGroups}</ul>${gal.length ? `<p class="small"><a href="#gallery">Images (${gal.length})</a></p>` : ''}<p class="small"><a href="#leads">Open research leads</a></p></aside>
<div class="dbody"><div class="tagbar" role="group" aria-label="Filter claims by tag"><span class="small muted">Show only:</span>${legend}<button class="tagf clear" id="tag-clear" hidden>Clear</button></div>
${galHtml}${sectionsHtml}${bib}${leadsHtml}</div></div>${e.story ? '</details>' : ''}`
  });
}
for (const t of tales) {
  const copy = f => {
    const from = path.join(ROOT, 'content/audio', f), to = path.join(DIST, 'audio', f);
    if (!fs.existsSync(from)) return '';
    fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to);
    return u(`/audio/${f}`);
  };
  const hf = path.join(ROOT, 'content/hindi', `tale-${t.slug}.json`), h = fs.existsSync(hf) ? JSON.parse(fs.readFileSync(hf, 'utf8')) : null;
  page(`/tales/${t.slug}/`, { title: t.title, desc: t.hook || t.title, cls: 'tale-page', body: `<article class="tale"><header class="tale-open"><h1>${esc(t.title)}</h1><p class="kz-hook">${esc(t.hook)}</p></header>${player(copy(`tales/${t.slug}.mp3`), copy(`hindi/tale-${t.slug}.mp3`))}${words('en', t.paras)}${words('hi', h ? h.paragraphs : [])}</article>` });
}
// Unlinked status page: voice progress, held tales and storage. Lock it with Cloudflare Access.
const has = (...p) => fs.existsSync(path.join(ROOT, 'content/audio', ...p));
const dirSize = p => !fs.existsSync(p) ? 0 : fs.statSync(p).isFile() ? fs.statSync(p).size : fs.readdirSync(p).filter(n => !['node_modules', 'dist', '.git'].includes(n)).reduce((a, n) => a + dirSize(path.join(p, n)), 0);
const mb = p => (dirSize(path.join(ROOT, p)) / 1048576).toFixed(1) + ' MB';
const rows = [
  ...entities.filter(e => e.story).map(e => ({ name: e.story.title, en: has(e.slug, 'episode-en.mp3') ? 'Grandmother' : e.audio ? 'Old audio' : 'Pending', hi: has(e.slug, 'episode-hi.mp3') ? 'Grandmother' : 'Pending' })),
  ...allTales.map(t => ({ name: t.title, en: has('tales', `${t.slug}.mp3.granny`) ? 'Grandmother' : has('tales', `${t.slug}.mp3`) ? 'Old voice' : 'Held, no audio yet', hi: has('hindi', `tale-${t.slug}.mp3`) ? 'Grandmother' : 'Pending' }))
];
const done = k => rows.filter(r => r[k] === 'Grandmother').length;
const cell = v => `<td class="${v === 'Grandmother' ? 'ok' : 'wait'}">${v}</td>`;
const voiceReport = has('status.json') ? JSON.parse(fs.readFileSync(path.join(ROOT, 'content/audio/status.json'), 'utf8')) : { note: 'The narration job has not reported yet.' };
page('/secretspace/', { title: 'Secret space', desc: 'Private status.', noindex: true, body: `<section class="wrap block secret"><h1>Secret space</h1><p>Grandmother voice: ${done('en')} of ${rows.length} stories in English, ${done('hi')} of ${rows.length} in Hindi. Tales waiting for audio: ${allTales.length - tales.length}.</p><p class="muted">${esc(voiceReport.note)}</p>${Object.entries(voiceReport.keys || {}).map(([k, v]) => `<p class="small">${esc(k)}: ${esc(v)}</p>`).join('')}<table><tr><th>Story</th><th>English</th><th>Hindi</th></tr>${rows.map(r => `<tr><td>${esc(r.name)}</td>${cell(r.en)}${cell(r.hi)}</tr>`).join('')}</table><h2 class="sec">Storage</h2><p>Project files: ${mb('.')} (audio ${mb('content/audio')}, pictures ${mb('content/images')}).</p><p id="gh">Checking GitHub…</p><p id="run"></p><div id="studio" data-repo="${esc(cfg.repo)}"></div></section>
<script src="${u('/assets/studio.js')}" defer></script>
<script>
const api = 'https://api.github.com/repos/' + ${JSON.stringify(cfg.repo)}, put = (id, t) => document.getElementById(id).textContent = t;
fetch(api).then(r => r.json()).then(d => { const g = d.size / 1048576; put('gh', d.size >= 0 ? 'GitHub repository with history: ' + g.toFixed(2) + ' GB used, ' + (10 - g).toFixed(2) + ' GB left of the 10 GB recommended maximum.' : 'GitHub size unavailable (private repository or rate limit).'); }).catch(() => put('gh', 'Could not reach GitHub.'));
fetch(api + '/actions/workflows/voice.yml/runs?per_page=1').then(r => r.json()).then(d => { const x = d.workflow_runs && d.workflow_runs[0]; if (x) put('run', 'Last narration run: ' + new Date(x.created_at).toLocaleString() + ' (' + (x.conclusion || x.status) + ').'); }).catch(() => {});
</script>` });
entities.forEach(entityPage);

// ============ CLASSIFICATIONS ============
page('/classifications/', {
  title: 'Classifications', desc: 'The twelve major classifications of the Forbidden Archive.',
  body: `<section class="page-head"><div class="wrap"><p class="kicker">03 — Classifications</p><h1>Twelve classifications</h1><p class="lead">Classifications overlap: an entity may belong to several categories, cultures and historical traditions. They are the archive's organising lens, not the traditions' own.</p></div></section>
<section class="wrap"><div class="grid cls big">${classifications.map(c => `<a class="card cls-card" href="${u(`/classifications/${c.slug}/`)}"><span class="num mono">${String(c.n).padStart(2, '0')}</span><span class="glyph big">${esc(c.glyph)}</span><h3>${esc(c.name)}</h3><p>${esc(c.description)}</p>${c.examples.length ? `<p class="small muted">Examples: ${esc(c.examples.join(', '))}</p>` : ''}<p class="small"><b>${plural(byClass[c.slug].length, 'dossier')}</b> · ${plural(queue.filter(q => q.classification === c.slug).length, 'queued')}</p></a>`).join('')}</div></section>`
});
for (const c of classifications) {
  const q = queue.filter(x => x.classification === c.slug), cs = cases.filter(x => x.classification === c.slug);
  page(`/classifications/${c.slug}/`, {
    title: c.name, desc: c.description,
    body: `<section class="page-head"><div class="wrap"><p class="kicker">Classification ${String(c.n).padStart(2, '0')}</p><h1><span class="glyph">${esc(c.glyph)}</span> ${esc(c.name)}</h1><p class="lead">${esc(c.description)}</p>${c.examples.length ? `<p class="muted">Examples: ${esc(c.examples.join(', '))}</p>` : ''}</div></section>
<section class="wrap">${byClass[c.slug].length ? `<h2 class="sec">Dossiers</h2><div class="grid ents">${byClass[c.slug].map(entityCard).join('')}</div>` : '<p class="gap">No dossier has been published in this classification yet.</p>'}
${cs.length ? `<h2 class="sec mt">Case files</h2><div class="grid cases">${cs.map(caseCard).join('')}</div>` : ''}
${q.length ? `<h2 class="sec mt">In the research queue</h2><ul class="uncharted">${q.map(x => `<li><b>${esc(x.name)}</b> <small>${esc(x.tradition)} · ${esc(x.status)}</small></li>`).join('')}</ul>` : ''}
<p class="mt">${A('/classifications/', '← All classifications')}</p></section>`
  });
}

// ============ WORLD MAP ============
{
  let mapSvg = '', projectPt = () => null;
  try {
    const { geoNaturalEarth1, geoPath } = await import('d3-geo');
    const { feature } = await import('topojson-client');
    const topo = require('world-atlas/countries-110m.json');
    const fc = feature(topo, topo.objects.countries);
    const proj = geoNaturalEarth1().fitExtent([[8, 8], [952, 492]], { type: 'Sphere' });
    const gp = geoPath(proj);
    projectPt = (lon, lat) => proj([lon, lat]);
    const has = {}; const add = (iso, kind) => { (has[iso] ||= new Set()).add(kind); };
    entities.forEach(e => e.regions.forEach(r => add(r.iso, 'e')));
    stubs.forEach(s => add(s.iso, 's')); queue.forEach(q => add(q.iso, 's')); cases.forEach(c => add(c.location.iso, 'c'));
    const paths = fc.features.map(f => { const id = String(f.id).padStart(3, '0'); const k = has[id]; return `<path d="${gp(f) || ''}" data-iso="${id}" data-name="${esc(f.properties.name)}" class="ctry ${k?.has('e') ? 'has' : k ? 'has-s' : ''}" ${k ? 'tabindex="0" role="button"' : ''} aria-label="${esc(f.properties.name)}"/>`; }).join('');
    const pins = entities.flatMap(e => e.regions.filter(r => r.lat != null).map(r => { const p = proj([r.lon, r.lat]); return p ? `<g class="pin" data-iso="${r.iso}" transform="translate(${p[0].toFixed(1)} ${p[1].toFixed(1)})"><circle r="9" class="pulse"/><circle r="3.2"/></g>` : ''; })).join('');
    mapSvg = `<svg id="worldmap" viewBox="0 0 960 500" role="group" aria-label="World map of supernatural traditions"><path class="sphere" d="${gp({ type: 'Sphere' })}"/>${paths}${pins}</svg>`;
    // names for iso without polygons
    var isoNames = Object.fromEntries(fc.features.map(f => [String(f.id).padStart(3, '0'), f.properties.name]));
  } catch (err) { console.warn('! Map build skipped:', err.message); mapSvg = '<p class="gap">The map could not be generated (run npm ci).</p>'; var isoNames = {}; }
  const reg = {};
  const R = iso => (reg[iso] ||= { name: isoNames[iso] || iso, entities: [], cases: [], stubs: [] });
  entities.forEach(e => e.regions.forEach(r => { const x = R(r.iso); if (!isoNames[r.iso]) x.name = r.country; x.entities.push({ slug: e.slug, name: e.name, tagline: e.tagline, summary: e.summary, note: r.note || '', url: u(`/entity/${e.slug}/`) }); }));
  cases.forEach(c => R(c.location.iso).cases.push({ title: c.title, where: c.location.name, date: c.date_label, url: u(`/cases/${c.slug}/`) }));
  const stubSeen = new Set();
  [...stubs.map(s => ({ n: s.name, t: s.tradition, iso: s.iso })), ...queue.map(q => ({ n: q.name, t: q.tradition, iso: q.iso }))].forEach(s => { if (!stubSeen.has(s.n + s.iso)) { stubSeen.add(s.n + s.iso); R(s.iso).stubs.push({ name: s.n, tradition: s.t }); } });
  const noteIso = { '368': 'Modern territory of ancient Mesopotamia.' };
  page('/map/', {
    title: 'World Map', desc: 'Interactive world map showing where supernatural traditions in the archive originated.', cls: 'mappage',
    body: `<section class="page-head"><div class="wrap"><p class="kicker">04 — The World of Entities</p><h1>World map</h1><p class="lead">Click a highlighted country or pin to discover its entities, local legends and historical accounts. Locations show where a tradition is attested, and use modern borders for ancient traditions.</p></div></section>
<section class="wrap map-wrap"><div class="mapbox">${mapSvg}<p class="legend small"><span class="sw has"></span> Dossier published <span class="sw has-s"></span> In the queue <span class="sw pin"></span> Attestation point</p></div>
<aside class="mappanel" id="mappanel" aria-live="polite"><h2>Select a country</h2><p class="muted">The archive's records are listed here.</p></aside></section>
<section class="wrap"><h2 class="sec">Records by country</h2><div class="country-list">${Object.entries(reg).sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([iso, r]) => `<div class="card"><h3>${esc(r.name)}</h3>${noteIso[iso] ? `<p class="small muted">${noteIso[iso]}</p>` : ''}${r.entities.length ? `<p>${r.entities.map(x => `<a href="${x.url}">${esc(x.name)}</a>`).join(', ')}</p>` : ''}${r.cases.length ? `<p class="small">Cases: ${r.cases.map(x => `<a href="${x.url}">${esc(x.title)}</a>`).join('; ')}</p>` : ''}${r.stubs.length ? `<p class="small muted">Awaiting a dossier: ${r.stubs.map(x => esc(x.name)).join(', ')}</p>` : ''}</div>`).join('')}</div></section>`,
    script: jsonScript('map-data', reg)
  });
}

// ============ LIBRARY (Manuscript Room + Source Explorer) ============
{
  const row = s => `<article class="rec" data-type="${s.type}" data-level="${s.level}" data-rel="${s.reliability}" data-q="${esc((s.title + ' ' + s.author + ' ' + s.language + ' ' + s.repository).toLowerCase())}"><div class="rec-main"><h3><a href="${u(`/library/${s.id}/`)}">${esc(s.title)}</a></h3><p class="small">${esc(s.author)}</p>
<dl class="rec-meta"><div><dt>Date</dt><dd>${esc(s.date)}${s.date_status === 'unknown' ? ' (unknown)' : ''}</dd></div><div><dt>Language</dt><dd>${esc(s.language)}</dd></div><div><dt>Repository</dt><dd>${esc(s.repository || '—')}</dd></div><div><dt>Page</dt><dd>${esc(s.page_ref || '—')}</dd></div><div><dt>Copyright</dt><dd>${esc(s.copyright)}</dd></div></dl></div>
<div class="rec-side">${levelBadge(s.level)}${relBadge(s.reliability)}<span class="small muted">${plural(s.cited_by.length + s.cited_in_cases.length, 'citation')}</span>${s.link.url ? `<a class="small" href="${esc(s.link.url)}" rel="noopener">${s.link.kind === 'search' ? 'Search repository ↗' : 'Original ↗'}</a>` : ''}</div></article>`;
  page('/library/', {
    title: 'Historical Library', desc: 'The Ancient Manuscript Room: manuscripts, historical books, newspapers, illustrations, folklore collections, translations and academic publications.', cls: 'library',
    body: `<section class="page-head parchment-head"><div class="wrap"><p class="kicker">05 — The Ancient Manuscript Room</p><h1>Historical Library</h1><p class="lead">Original source material, with a record for every document: author, title, date, language, repository, page, original link and copyright status. Each source is graded for reliability as a <em>document</em>, never as proof of the supernatural.</p></div></section>
<section class="wrap"><form class="filters" onsubmit="return false"><label class="f-wide">Search<input type="search" id="l-q" placeholder="Title, author, language…"></label><label>Type<select id="l-type"><option value="">All types</option>${Object.entries(SOURCE_TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label><label>Evidence level<select id="l-level"><option value="">All</option>${Object.entries(LEVELS).map(([k, v]) => `<option value="${k}">${k === 'F' ? 'Fiction & media' : 'Level ' + k + ' — ' + v.title}</option>`).join('')}</select></label><label>Reliability<select id="l-rel"><option value="">All</option>${Object.entries(RELIABILITY).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('')}</select></label></form>
<div class="parch-wrap" id="lib">${LIBRARY_GROUPS.map(g => { const list = sources.filter(s => g.types.includes(s.type)); return `<section class="lib-group" data-group>
<h2 class="sec">${esc(g.title)} <small>${list.length}</small></h2>${list.length ? list.map(row).join('') : `<p class="gap">No records yet in this shelf. Contributions welcome via ${`<a href="${ctx.requestUrl}">a research request</a>`}.</p>`}</section>`; }).join('')}</div></section>`
  });
  for (const s of sources) {
    const hl = (text, words) => { let h = esc(text); (words || []).forEach(w => { const re = new RegExp(esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig'); h = h.replace(re, m => `<mark>${m}</mark>`); }); return h; };
    const pass = s.passages.map(p => `<div class="explorer"><div class="exp-pane parch"><p class="mono small">ORIGINAL PASSAGE · ${esc(p.locator)}</p>${p.original ? `<blockquote class="orig" lang="${esc(p.original_lang || '')}">${hl(p.original, p.highlights)}</blockquote>` : `<p class="pending"><b>Awaiting verified transcription.</b><br>The original text has not been added yet. It will be transcribed only from a named, rights-cleared scan, with page reference.</p>`}</div>
<div class="exp-pane"><p class="mono small">TRANSLATION &amp; KRITZAAR INTERPRETATION</p>${p.translation ? `<blockquote>${hl(p.translation, p.highlights)}</blockquote>` : ''}<p>${hl(p.note, p.highlights)}</p><p class="small muted">Dossier: ${entLink(p.entity)} · Status: ${esc(p.status)}</p></div></div>`).join('');
    page(`/library/${s.id}/`, {
      title: s.title, desc: `${s.author}, ${s.date}. Source record and reliability assessment.`, cls: 'library source',
      body: `<section class="page-head parchment-head"><div class="wrap"><p class="kicker">Source Explorer · ${esc(sourceTypeLabel(s.type))}</p><h1 class="smaller">${esc(s.title)}</h1><p class="lead">${esc(s.author)} · ${esc(s.date)}</p><p>${levelBadge(s.level)} ${relBadge(s.reliability)}${s.citation_status === 'needs-check' ? ' <span class="needs">citation to be checked against a catalogue</span>' : ''}</p></div></section>
<section class="wrap src-grid"><div class="parch record"><h2>Source record</h2><dl>
<dt>Title</dt><dd>${esc(s.title)}</dd><dt>Author</dt><dd>${esc(s.author)}</dd><dt>Document type</dt><dd>${esc(sourceTypeLabel(s.type))}</dd><dt>Publication date</dt><dd>${esc(s.date)} <small>(${s.date_status === 'verified' ? 'verified' : s.date_status === 'approx' ? 'approximate' : 'unknown'})</small></dd><dt>Language &amp; translation</dt><dd>${esc(s.language)}. ${esc(s.translation || '')}</dd><dt>Repository</dt><dd>${esc(s.repository || '—')}</dd><dt>Page reference</dt><dd>${esc(s.page_ref || '—')}</dd><dt>Original link</dt><dd>${s.link.url ? `<a href="${esc(s.link.url)}" rel="noopener">${s.link.kind === 'search' ? 'Repository search for this work ↗' : esc(s.link.url) + ' ↗'}</a>${s.link.kind === 'search' ? '<br><small>A direct link will be added when the exact scan is verified.</small>' : ''}` : 'None recorded'}</dd><dt>Copyright status</dt><dd>${esc(s.copyright)}</dd></dl></div>
<div><h2>Reliability assessment</h2><div class="twin"><div><h3>Reliability of the document</h3><p>${relBadge(s.reliability)}</p><p>${esc(s.doc_note)}</p></div><div><h3>Truth of the supernatural claim</h3><p><span class="rel rel-na">Not assessed</span></p><p>Kritzaar documents beliefs and accounts. This archive does not rate whether any supernatural claim is true.</p></div></div>
<h3>Kritzaar interpretation &amp; historical context</h3><p>${esc(s.context)}</p><p class="small muted">Hierarchy: ${esc(LEVELS[s.level].title)} — ${esc(LEVELS[s.level].info)}</p></div></section>
<section class="wrap"><h2 class="sec">Passages</h2>${pass || '<p class="gap">No passages catalogued yet for this source. This is a research task, not a finding that none exist.</p>'}
<h2 class="sec mt">Cited in</h2><ul class="uncharted">${s.cited_by.map(x => `<li>${entLink(x)}</li>`).join('')}${s.cited_in_cases.map(x => `<li>${A(`/cases/${x}/`, esc(caseBy[x].title))}</li>`).join('')}</ul><p class="mt">${A('/library/', '← Historical library')}</p></section>`
    });
  }
}

// ============ CASES ============
page('/cases/', {
  title: 'Case Files', desc: 'Famous encounters and historical accounts with witness accounts, dates, locations, historical context and competing explanations.',
  body: `<section class="page-head"><div class="wrap"><p class="kicker">06 — Case Files</p><h1>Case files</h1><p class="lead">Dedicated pages for famous encounters and accounts — witnesses, dates, locations, historical context and competing explanations. The archive documents what is claimed and does not rule on what is true.</p></div></section><section class="wrap"><div class="grid cases">${cases.map(caseCard).join('')}</div></section>`
});
for (const c of cases) {
  page(`/cases/${c.slug}/`, {
    title: c.title, desc: c.summary, cls: 'case',
    body: `<section class="dossier-head"><div class="glow"></div><div class="wrap"><p class="mono id">CASE FILE: ${c.id} • ${esc(c.location.country.toUpperCase())}</p><h1>${esc(c.title)}</h1><p class="lead">${esc(c.summary)}</p>
<table class="idtable"><tbody><tr><th>Date</th><td>${esc(c.date_label)}</td></tr><tr><th>Location</th><td>${esc(c.location.name)}, ${esc(c.location.country)}</td></tr><tr><th>Entities</th><td>${c.entities.map(entLink).join(', ')}</td></tr><tr><th>Classification</th><td>${classChip(c.classification)}</td></tr><tr><th>Status</th><td>${verifBadge(c.verification)} <span class="small muted">${esc(c.verification.note)}</span></td></tr></tbody></table></div></section>
<div class="wrap case-body"><section class="dsec"><h2>Historical context</h2><p>${esc(c.context)}</p></section>
<section class="dsec"><h2>Witness accounts</h2>${c.witnesses.map(w => `<div class="witness">${tagBadge(w.tag)}<div><b>${esc(w.who)}</b><p>${esc(w.account)}</p>${(w.src || []).map(i => `<a class="cite" href="${u(`/library/${i}/`)}" title="${esc(srcLabel(i))}">${esc(sourceById[i].id)}</a>`).join(' ')}</div></div>`).join('')}</section>
<section class="dsec"><h2>Timeline</h2><ol class="mini-tl">${c.timeline.map(t => `<li><b>${fmtYear(t.year)}</b> ${esc(t.text)}</li>`).join('')}</ol></section>
<section class="dsec"><h2>Competing explanations</h2><div class="ver-grid">${c.explanations.map(x => `<div class="ver"><h3>${esc(x.label)}</h3><p>${esc(x.argument)}</p><p class="small"><b>For:</b> ${esc(x.for)}</p><p class="small"><b>Against:</b> ${esc(x.against)}</p><p>${(x.src || []).map(i => `<a class="cite" href="${u(`/library/${i}/`)}" title="${esc(srcLabel(i))}">${esc(i)}</a>`).join(' ')}</p></div>`).join('')}</div><p class="muted small">Explanations are listed without ranking. Kritzaar documents beliefs and does not claim any supernatural explanation has been scientifically proven.</p></section>
<section class="dsec"><h2>Open research leads</h2><ul class="leads">${c.leads.map(l => `<li>${esc(l.text)}${l.url ? ` <a href="${esc(l.url)}" rel="noopener">link ↗</a>` : ''}</li>`).join('')}</ul></section><p>${A('/cases/', '← All case files')}</p></div>`
  });
}

// ============ TIMELINE ============
{
  const events = entities.flatMap(e => e.timeline.map(t => ({ ...t, entity: e.slug, ename: e.name }))).sort((a, b) => a.year - b.year);
  const ledger = entities.flatMap(e => e.features.map(f => ({ ...f, entity: e.slug, ename: e.name })));
  page('/timeline/', {
    title: 'Timeline', desc: 'Compare how each entity was described across centuries, and when each feature first appears in the surviving record.', cls: 'timeline',
    body: `<section class="page-head"><div class="wrap"><p class="kicker">07 — Historical Timeline</p><h1>Timeline</h1><p class="lead">Compare how an entity was described in different centuries, including when a feature first appears in the surviving record. “First surviving record” means the earliest located so far.</p></div></section>
<section class="wrap"><div class="filters"><label>Entity<select id="t-ent"><option value="">All</option>${entities.map(e => `<option value="${e.slug}">${esc(e.name)}</option>`).join('')}</select></label><label>Claim type<select id="t-tag"><option value="">All</option>${Object.values(TAGS).map(t => `<option value="${t.key}">${t.label}</option>`).join('')}</select></label></div>
<ol class="tl" id="tl">${events.map(t => `<li class="tl-item" data-ent="${t.entity}" data-tag="${TAGS[t.tag]?.key || t.tag}"><div class="tl-year mono">${fmtYear(t.year, t.precision)}</div><div class="tl-card"><p class="small">${entLink(t.entity)} ${tagBadge(TAGS[t.tag]?.key || t.tag)} ${t.first_appearance ? '<span class="first">First surviving record</span>' : ''}</p><h3>${esc(t.label)}</h3><p>${esc(t.text)}</p>${(t.src || []).map(i => `<a class="cite" href="${u(`/library/${i}/`)}" title="${esc(srcLabel(i))}">${esc(i)}</a>`).join(' ')} ${t.case && caseBy[t.case] ? A(`/cases/${t.case}/`, 'Case file →', 'class="case-link"') : ''}</div></li>`).join('')}</ol>
<h2 class="sec mt">First appearance of features</h2><div class="tblwrap"><table class="tbl"><thead><tr><th>Entity</th><th>Feature</th><th>First seen in the surviving record</th></tr></thead><tbody>${ledger.map(f => `<tr><td>${entLink(f.entity)}</td><td>${esc(f.feature)}</td><td>${esc(f.label)}</td></tr>`).join('')}</tbody></table></div>
<h2 class="sec mt">How each era describes the entity</h2>${entities.map(e => `<details class="era-compare"><summary>${esc(e.name)}</summary><div class="era-cols">${e.origin_timeline.map((o, i) => `<div class="era-col era-${o.status}"><h4>${esc(ERAS[i].title)}</h4><p class="small era-status">${o.status === 'unknown' ? 'Unknown' : o.status === 'disputed' ? 'Disputed' : 'Documented'}</p>${o.claims.map(c => `<p class="small">${tagBadge(c.tag)} ${esc(c.text)}</p>`).join('')}</div>`).join('')}</div></details>`).join('')}</section>`
  });
}

// ============ NETWORK ============
{
  const nodes = new Map();
  entities.forEach(e => nodes.set(e.slug, { id: e.slug, name: e.name, kind: 'entity', cls: e.primary_classification, url: u(`/entity/${e.slug}/`) }));
  const edges = [];
  entities.forEach(e => e.relationships.forEach(r => {
    if (!nodes.has(r.to)) nodes.set(r.to, { id: r.to, name: stubBy[r.to]?.name || r.to, kind: 'stub', cls: stubBy[r.to]?.classification, url: '' });
    edges.push({ s: e.slug, t: r.to, type: r.type, note: r.note || '' });
  }));
  page('/network/', {
    title: 'Entity Relationship Network', desc: 'Relationships between entities, alternative names, related myths, cultural variants and shared origins.', cls: 'network',
    body: `<section class="page-head"><div class="wrap"><p class="kicker">Relationship Network</p><h1>Entity relationship network</h1><p class="lead">Relationships between entities, alternative names, related myths and cultural variants. Dashed nodes have no dossier yet. A link means the sources discuss a relationship — it does not mean one entity descends from another unless stated.</p><p class="subnav">${A('/archive/', 'Catalogue')} ${A('/network/', 'Relationship network', 'aria-current="page"')} ${A('/map/', 'World of entities')}</p></div></section>
<section class="wrap"><div class="net-tools" id="net-tools">${Object.entries(REL_TYPES).filter(([k]) => edges.some(e => e.type === k)).map(([k, v]) => `<label><input type="checkbox" checked data-rel="${k}"> <span class="rl rl-${k}"></span>${esc(v)}</label>`).join('')}</div>
<div class="netbox"><svg id="netsvg" viewBox="0 0 960 620" role="img" aria-label="Relationship network of entities"></svg><div class="netinfo" id="netinfo" aria-live="polite"><p class="muted">Hover or focus a node.</p></div></div>
<details class="mt"><summary>Relationship list (text version)</summary><ul class="leads">${edges.map(e => `<li>${entLink(e.s)} — <b>${esc(REL_TYPES[e.type])}</b> — ${entLink(e.t)}. ${esc(e.note)}</li>`).join('')}</ul></details></section>`,
    script: jsonScript('net-data', { nodes: [...nodes.values()], edges })
  });
}

// ============ RESEARCH & SOURCES ============
{
  const RES = [['Library of Congress', 'https://www.loc.gov/', 'Historical documents, oral histories, photographs and folklore'], ['Internet Sacred Text Archive', 'https://www.sacred-texts.com/', 'Historical religious, mythological and esoteric texts'], ['Project Gutenberg', 'https://www.gutenberg.org/', 'Digitised public-domain books'], ['JSTOR', 'https://www.jstor.org/', 'Scholarly publications and historical research'], ['Open Folklore', 'https://openfolklore.org/', 'Folklore publications and research'], ['Internet Archive', 'https://archive.org/', 'Digitised books and historical material'], ['HathiTrust', 'https://www.hathitrust.org/', 'Digitised research and historical books'], ['Digital Scriptorium', 'https://www.digital-scriptorium.org/', 'Medieval and early manuscript collections']];
  const levelCount = l => sources.filter(s => s.level === l).length;
  page('/research/', {
    title: 'Research & Sources', desc: 'How the Kritzaar Research Engine works: source hierarchy, claim tags, reliability grading and content rights.',
    body: `<section class="page-head"><div class="wrap"><p class="kicker">08 — Research &amp; Sources</p><h1>Research &amp; sources</h1><p class="lead">Kritzaar is a deeply researched supernatural knowledge database, built on a dedicated research workflow rather than ordinary generated articles. References are a major part of the experience.</p></div></section>
<section class="wrap prose"><h2 class="sec">Every statement is tagged</h2><p>Each statement in a dossier carries exactly one of seven tags. Kritzaar documents supernatural beliefs. It does not claim that supernatural beings have been scientifically proven to exist.</p><div class="taglegend">${Object.values(TAGS).map(t => `<div>${tagBadge(t.key, { long: true })}<p class="small">${esc(t.help)}</p></div>`).join('')}</div>
<h2 class="sec mt">The critical research rule</h2><div class="relnote">Never turn different versions of folklore into one supposedly definitive story. An entity may have an older regional description, a later religious interpretation, a 19th-century literary interpretation and a modern horror-film interpretation. All are preserved separately and attributed to their sources. If the earliest evidence is unknown, the dossier says so, and never invents an ancient date.</div>
<h2 class="sec mt">Source hierarchy</h2><div class="levels">${Object.entries(LEVELS).map(([k, v]) => `<div class="level"><span class="lvl lvl-${k}">${k === 'F' ? 'Extra' : 'Level ' + k}</span><div><h3>${esc(v.title)}</h3><p>${esc(v.info)}</p><p class="small muted">${plural(levelCount(k === 'F' ? 'F' : Number(k)), 'record')} in the library</p></div></div>`).join('')}</div>
<h2 class="sec mt">Reliability: documents versus claims</h2><p>Every source gets a reliability assessment, and the archive keeps two questions apart: <b>how reliable is this document</b> as evidence of what it records, and <b>is the supernatural claim true</b>. Only the first is graded. A genuine historical book can reliably demonstrate that a belief existed without proving that the entity exists.</p><div class="taglegend">${Object.entries(RELIABILITY).map(([k, v]) => `<div>${relBadge(k)}<p class="small">${esc(v.info)}</p></div>`).join('')}</div>
<h2 class="sec mt">Source record fields</h2><p>Each record shows: identifier and title; document type; publication date (verified, approximate or unknown); language and translation details; page reference; original passage or properly attributed short excerpt; Kritzaar interpretation and historical context; and a link to the original document.</p>
<h2 class="sec mt">Actual research resources</h2><div class="tblwrap"><table class="tbl"><thead><tr><th>Resource</th><th>Link</th><th>Use</th></tr></thead><tbody>${RES.map(r => `<tr><td>${esc(r[0])}</td><td><a href="${r[1]}" rel="noopener">${r[1]} ↗</a></td><td>${esc(r[2])}</td></tr>`).join('')}</tbody></table></div><p class="small muted">The Library of Congress holds dedicated folklore collections of supernatural narratives, recordings and manuscripts. The Internet Sacred Text Archive's reuse terms must be checked separately for each intended use.</p>
<h2 class="sec mt">How the research engine works</h2><ol class="steps"><li><b>Entity discovery.</b> Discover names, aliases, regional variants and related entities.</li><li><b>Multi-source research.</b> Search archives, digitised books, journals, newspapers and databases.</li><li><b>Source extraction.</b> Extract text, dates, quotations, translations, page numbers and metadata.</li><li><b>Research synthesis.</b> Compare descriptions, identify contradictions, detect duplicates and prepare sections.</li><li><b>Human verification.</b> Review source quality, attribution, copyright and cultural accuracy.</li><li><b>Published dossier.</b> A comprehensive, referenced and searchable archive entry.</li></ol>
<p>In this repository the first four steps are done by a <b>GitHub Actions workflow</b> that queries free public archives (no API keys, no AI tokens) and opens a pull request containing a research draft. Step five is the pull-request review. Nothing is published until a person has verified it. See ${A('/about/', 'About the Archive')} for details.</p>
<h2 class="sec mt">Content rights</h2><ul><li>Public-domain text can often be republished subject to applicable terms.</li><li>Modern translations may still be copyrighted.</li><li>Manuscript scans and photographs can have separate image rights.</li><li>Academic papers may require permission or subscriptions.</li><li>Religious and indigenous traditions deserve careful cultural attribution. For living traditions the archive researches the community's own descriptions and does not rely only on horror adaptations.</li></ul><p>The archive prefers original links, bibliographic information and its own contextual analysis over copying entire books.</p>
<h2 class="sec mt">Contribute</h2><p><a class="btn primary" href="${ctx.requestUrl}">Request a dossier</a> <a class="btn" href="${ctx.correctionUrl}">Report a correction</a></p></section>`
  });
}

// ============ ABOUT ============
{
  const phases = [['Phase 1 — Foundation', 'done', 'Homepage; twelve classifications; searchable entity catalogue; individual dossier template; source citation system; editorial dashboard.'], ['Phase 2 — Deep research', 'done', 'Historical library; timeline; cultural variations; related-entity network; source viewer; source comparison.'], ['Phase 3 — Advanced discovery', 'done', 'Interactive world map; random descent; case files; advanced filters; multilingual names; automated research pipeline (GitHub Actions).'], ['Phase 4 — Global archive', 'started', 'Community submissions (issue forms) are open. Expert contributions, original-language material, audio recordings and archival imagery are still to come, with rights cleared item by item.']];
  page('/about/', {
    title: 'About the Archive', desc: 'What the Forbidden Archive is, how it works and where it is going.',
    body: `<section class="page-head"><div class="wrap"><p class="kicker">09 — About the Archive</p><h1>About the archive</h1><p class="lead">${esc(cfg.subtitle)}</p></div></section>
<section class="wrap prose"><p>An underground archive of everything humanity has feared: ghosts, demons, spirits, cursed objects, haunted places, supernatural creatures, ancient entities, death rituals, possession accounts, forgotten mythology and unexplained phenomena. It is not a collection of scary stories. It is a deeply researched supernatural knowledge database, where each entity has its own dossier with references to historical texts, cultural traditions, manuscripts and documented accounts.</p><blockquote class="big">“${esc(cfg.epigraph)}”</blockquote><ul class="taglist">${cfg.taglines.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
<h2 class="sec">Three decisions</h2><div class="three"><div><h3>1. Depth over quantity</h3><p>Fifty exceptionally researched dossiers are better than five thousand shallow, generated entries.</p></div><div><h3>2. Research over sensationalism</h3><p>Every historical claim should have a traceable source, and contradictions are preserved.</p></div><div><h3>3. Atmosphere over clutter</h3><p>Terrifying, immersive and premium, while remaining easy to navigate.</p></div></div>
<h2 class="sec mt">Roadmap</h2><div class="phases">${phases.map(p => `<div class="phase phase-${p[1]}"><h3>${p[0]} <span class="verif">${p[1] === 'done' ? 'Built' : 'Started'}</span></h3><p>${p[2]}</p></div>`).join('')}</div>
<h2 class="sec mt">How this site is made</h2><p>The site is static HTML generated from structured data files in a GitHub repository, and hosted on GitHub Pages under a custom domain. Content is data: dossiers, source records, cases and relationships are JSON files that map onto the plan's entities, claims, claim–source links, encounters, locations, relationships, timeline events and translations. Claims and sources are separate so one claim can have several references and sources can disagree.</p>
<p>New research is done by GitHub Actions workflows that need no API keys and use no AI tokens. They query free public archives, assemble a research draft with candidate sources and public-domain passages, and open a pull request for human verification.</p>
<h2 class="sec mt">Cultural care</h2><p>For living indigenous and religious traditions, such as the Anishinaabe and Cree wiindigoo or the Jewish dybbuk, the archive gives priority to the community's own descriptions over horror adaptations, avoids restricted or sacred material and marks those dossiers accordingly.</p>
<h2 class="sec mt">Status of this edition</h2><p>All ${entities.length} launch dossiers are <b>editorial drafts</b>: written with real sources in mind but with bibliographic details and page references still to be confirmed against named scans. Citations are marked “to be checked” and unsourced statements are flagged “source needed” until a person has verified them.</p></section>`
  });
}

// ============ ADMIN DASHBOARD ============
{
  const tagTotals = Object.fromEntries(Object.values(TAGS).map(t => [t.key, entities.reduce((a, e) => a + (e.counts.tags[t.key] || 0), 0)]));
  const maxTag = Math.max(...Object.values(tagTotals), 1);
  const qStat = s => queue.filter(q => q.status === s).length;
  page('/admin/', {
    title: 'Editorial dashboard', noindex: true, desc: 'Research and publishing dashboard.',
    body: `<section class="page-head"><div class="wrap"><p class="kicker">Admin</p><h1>Research &amp; publishing dashboard</h1><p class="lead">Generated at build time from the repository. Use it to see what needs verifying and what to research next. Built ${esc(buildDate)}.</p><p><a class="btn primary" href="${ctx.actionsUrl}">Run research workflow ↗</a> <a class="btn" href="${ctx.requestUrl}">New research request ↗</a> <a class="btn" href="${ctx.repoUrl}/pulls?q=label%3Aresearch-draft">Open research drafts ↗</a></p></div></section>
<section class="wrap"><div class="stat-row"><div><b>${entities.length}</b><span>published dossiers</span></div><div><b>${entities.filter(e => e.verification.status === 'verified').length}</b><span>verified</span></div><div><b>${totals.claims}</b><span>tagged claims</span></div><div><b>${entities.reduce((a, e) => a + e.counts.needs_source, 0)}</b><span>claims needing a source</span></div><div><b>${sources.filter(s => s.citation_status === 'needs-check').length}/${sources.length}</b><span>citations to check</span></div><div><b>${drafts.length}</b><span>research drafts</span></div><div><b>${qStat('queued')}</b><span>queued</span></div></div>
<h2 class="sec">Claim tags across the archive</h2><div class="bars">${Object.values(TAGS).map(t => `<div class="bar"><span>${tagBadge(t.key, { long: true })}</span><i style="width:${(tagTotals[t.key] / maxTag * 100).toFixed(0)}%"></i><b>${tagTotals[t.key]}</b></div>`).join('')}</div>
<h2 class="sec mt">Dossier completeness</h2><div class="tblwrap"><table class="tbl"><thead><tr><th>Dossier</th><th>Status</th><th>Sections</th><th>Claims</th><th>Needs source</th><th>Sources (L1 / L2)</th><th>Passages pending</th><th>Leads</th></tr></thead><tbody>${entities.map(e => `<tr><td>${A(`/entity/${e.slug}/`, esc(e.name))}</td><td>${verifBadge(e.verification)}</td><td>${e.counts.sections_filled}/25</td><td>${e.counts.claims}</td><td>${e.counts.needs_source}</td><td>${e.counts.sources} (${e.counts.primary_sources} / ${e.counts.academic_sources})</td><td>${pendingPassages(e)}/${e.passages.length}</td><td>${e.leads.length}</td></tr>`).join('')}</tbody></table></div>
<h2 class="sec mt">Research drafts awaiting review</h2>${drafts.length ? `<ul class="leads">${drafts.map(d => `<li><b>${esc(d.name)}</b> — <code>content/drafts/${esc(d._file)}</code> (${esc(d.research?.generated_at || '')})</li>`).join('')}</ul>` : '<p class="muted">No drafts. Run the research workflow or wait for the weekly queue run.</p>'}
<h2 class="sec mt">Research queue (${queue.length} of the 50-dossier plan)</h2><div class="tblwrap"><table class="tbl"><thead><tr><th>#</th><th>Entity</th><th>Tradition</th><th>Classification</th><th>Status</th></tr></thead><tbody>${queue.map(q => `<tr><td>${q.priority}</td><td>${esc(q.name)}${q.indian_focus ? ' <small class="muted">· India focus</small>' : ''}</td><td>${esc(q.tradition)}</td><td>${esc(classBy[q.classification]?.name || '')}</td><td>${esc(q.status)}</td></tr>`).join('')}</tbody></table></div></section>`
  });
}

// ============ DESCENT + 404 ============
page('/descent/', {
  title: 'Random Descent', desc: 'Open an unexpected entity, obscure case or forgotten manuscript.',
  body: `<section class="page-head"><div class="wrap"><p class="kicker">Random Descent</p><h1>Descending…</h1><p class="lead" id="descent-msg">Choosing something from the archive.</p><noscript><p>Pick one: ${descentList().map(x => `<a href="${x.u}">${esc(x.n)}</a>`).join(' · ')}</p></noscript></div></section>`,
  script: jsonScript('descent-data', descentList())
});
page('/404.html', { title: 'Lost', body: `<section class="page-head"><div class="wrap"><p class="kicker">404</p><h1>This page was never in the archive.</h1><p class="lead">Or it was removed for a reason.</p><p>${A('/', 'Return to the surface', 'class="btn primary"')} ${A('/descent/', 'Random descent', 'class="btn"')}</p></div></section>` });

// ============ DATA, SEO, DEPLOY FILES ============
const searchIdx = [
  ...entities.map(e => ({ t: 'Dossier', n: e.name, u: u(`/entity/${e.slug}/`), s: `${e.region_label} · ${e.entity_type}`, k: [e.names.map(n => n.name).join(' '), e.traditions.join(' '), e.summary, e.regions.map(r => r.country).join(' ')].join(' ') })),
  ...cases.map(c => ({ t: 'Case file', n: c.title, u: u(`/cases/${c.slug}/`), s: `${c.date_label} · ${c.location.country}`, k: c.summary })),
  ...sources.map(s => ({ t: 'Source', n: s.title, u: u(`/library/${s.id}/`), s: `${s.author} · ${s.date}`, k: `${s.language} ${s.repository || ''}` })),
  ...classifications.map(c => ({ t: 'Classification', n: c.name, u: u(`/classifications/${c.slug}/`), s: `Classification ${c.n}`, k: c.description + ' ' + c.examples.join(' ') })),
  ...[...stubs.map(s => ({ n: s.name, tr: s.tradition, d: s.note })), ...queue.map(q => ({ n: q.name, tr: q.tradition, d: 'In the research queue' }))].map(s => ({ t: 'Awaiting dossier', n: s.n, u: ctx.requestUrl, s: s.tr, k: s.d }))
];
fs.mkdirSync(path.join(DIST, 'data'), { recursive: true });
fs.writeFileSync(path.join(DIST, 'data/search.json'), JSON.stringify(searchIdx));
fs.writeFileSync(path.join(DIST, 'data/entities.json'), JSON.stringify(entities.map(e => ({ id: e.id, slug: e.slug, name: e.name, names: e.names, classifications: e.classifications, traditions: e.traditions, regions: e.regions, claims: e.counts.claims, sources: e.counts.sources, verification: e.verification.status }))));
const urls = ['/', '/listen/', '/archive/', '/classifications/', '/map/', '/library/', '/cases/', '/timeline/', '/network/', '/research/', '/about/', ...classifications.map(c => `/classifications/${c.slug}/`), ...entities.map(e => `/entity/${e.slug}/`), ...entities.filter(e => e.story).map(e => `/entity/${e.slug}/listen/`), ...cases.map(c => `/cases/${c.slug}/`), ...sources.map(s => `/library/${s.id}/`)];
if (ctx.siteUrl) fs.writeFileSync(path.join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(p => `<url><loc>${ctx.siteUrl.replace(/\/$/, '') + u(p)}</loc><lastmod>${buildDate}</lastmod></url>`).join('\n')}\n</urlset>\n`);
fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: ${u('/admin/')}\n${ctx.siteUrl ? `Sitemap: ${ctx.siteUrl.replace(/\/$/, '')}${u('/sitemap.xml')}\n` : ''}`);
fs.writeFileSync(path.join(DIST, '.nojekyll'), '');
fs.writeFileSync(path.join(DIST, '_headers'), `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: SAMEORIGIN
  Permissions-Policy: camera=(), microphone=(), geolocation=()
/assets/fonts/*
  Cache-Control: public, max-age=31536000, immutable
/assets/style.css
  Cache-Control: public, max-age=0, must-revalidate
/assets/app.js
  Cache-Control: public, max-age=0, must-revalidate
/assets/listen.js
  Cache-Control: public, max-age=0, must-revalidate
/assets/og.png
  Cache-Control: public, max-age=86400
/assets/favicon.svg
  Cache-Control: public, max-age=86400
/data/*
  Cache-Control: public, max-age=3600
/admin/*
  X-Robots-Tag: noindex
`);
if (domain) fs.writeFileSync(path.join(DIST, 'CNAME'), domain + '\n');
console.log(`Built ${urls.length + 4} pages → dist/ ${domain ? `(domain: ${domain})` : '(no custom domain set)'}`);

// The old multi-episode listening pages now lead to the single episode on the story page.
for (const e of entities.filter(e => e.story)) {
  const to = u(`/entity/${e.slug}/`);
  fs.mkdirSync(path.join(DIST, 'entity', e.slug, 'listen'), { recursive: true });
  fs.writeFileSync(path.join(DIST, 'entity', e.slug, 'listen', 'index.html'), `<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=${to}"><meta name="robots" content="noindex"><link rel="canonical" href="${to}"><a href="${to}">Go to the story</a>`);
}
