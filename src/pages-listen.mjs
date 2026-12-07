// The narrated "listen" experience: /listen/ and /entity/<slug>/listen/. Server-rendered transcript, enhanced by app.js.
import fs from 'node:fs';
import path from 'node:path';
import { esc, TAGS } from './lib/schema.mjs';
import { sceneSvg, SCENE_BY_SLUG, eyeMark, sigil, tagBadge, levelBadge, relBadge, jsonScript, nameInitial, fmtYear } from './lib/render.mjs';
const ICON = {
  play: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>', pause: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>',
  prev: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h2v14H6zM20 5v14L9 12z"/></svg>', next: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M16 5h2v14h-2zM4 5l11 7L4 19z"/></svg>',
  back: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4"/></svg>', fwd: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 12a8 8 0 1 1-3-6.2M20 4v4h-4"/></svg>'
};
export const ICONS = ICON;
import { buildEpisodes } from './lib/episodes.mjs';

// Optional real artwork: drop content/images/<slug>.jpg|webp|png and it is used behind the scene.
export function photoOf(e, env) {
  const g = env.gallery?.[e.slug]?.[0]; if (g) return g.src;
  for (const ext of ['jpg', 'jpeg', 'webp', 'png']) {
    const f = path.join(env.ROOT, 'content/images', `${e.slug}.${ext}`);
    if (fs.existsSync(f)) { fs.mkdirSync(path.join(env.DIST, 'images'), { recursive: true }); fs.copyFileSync(f, path.join(env.DIST, 'images', `${e.slug}.${ext}`)); return env.u(`/images/${e.slug}.${ext}`); }
  }
  return null;
}
export const artOf = e => { const ph = e.photo; return ph ? `<div class="photo" style="background-image:url('${ph}')"></div>` : sceneSvg(e.id, sceneOf(e)); };
export function sceneOf(e) { return SCENE_BY_SLUG[e.slug] || 'forest'; }
export function episodesOf(e, env) { return buildEpisodes(e, { sections: e.sections, cases: env.cases, entityBySlug: env.entityBySlug, stubBy: env.stubBy, srcLabel: env.srcLabel }); }
export const storyList = list => list.filter(e => e.story);

export function tellingCard(e, env) {
  const { u } = env, st = e.story, eps = e.eps;
  const mins = eps.reduce((a, x) => a + x.minutes, 0);
  return `<article class="tcard" data-slug="${e.slug}"><a class="tcard-art" href="${u(`/entity/${e.slug}/listen/`)}" tabindex="-1" aria-hidden="true">${artOf(e)}<span class="tcard-eye">${eyeMark()}</span></a>
<div class="tcard-body"><p class="mono id">${esc(e.traditions.join(' / ').toUpperCase())} · ${e.eps[0].minutes} min telling · ${eps.length} episodes · ~${mins} min in all</p>
<h3><a href="${u(`/entity/${e.slug}/listen/`)}">${esc(st.title)}</a></h3><p class="tname">${esc(e.name)}</p><p class="thook">${esc(st.hook)}</p>
<p><a class="btn primary" href="${u(`/entity/${e.slug}/listen/`)}">▶ Listen</a> <a class="btn" href="${u(`/entity/${e.slug}/`)}">Open the file</a></p></div></article>`;
}

export function listenPages(env) {
  const { entities, u, page, A, sourceById, cfg } = env;
  const tellings = storyList(entities);
  tellings.forEach(e => { e.eps = episodesOf(e, env); e.photo = photoOf(e, env); e.credit = env.credits?.[e.slug]; });
  for (const e of tellings) {
    const st = e.story, eps = e.eps, scene = sceneOf(e);
    const mins = eps.reduce((a, x) => a + x.minutes, 0);
    const srcSeen = new Set();
    const chip = id => { srcSeen.add(id); return `<a class="bs" href="${u(`/library/${id}/`)}" target="_blank" rel="noopener" title="${esc(sourceById[id]?.title || id)}">${esc((sourceById[id]?.author || id).split(/[;(,]/)[0])}</a>`; };
    const beatHtml = (b, i) => `<li data-i="${i}" data-d="${b.d}" data-say="${esc(b.say)}"${b.tag ? ` data-tag="${b.tag}"` : ''}${b.src?.length ? ` data-src="${b.src.filter(s => sourceById[s]).join(',')}"` : ''} class="beat${b.card ? ' b-card' : ''}${b.era ? ' b-era' : ''}${b.gap ? ' b-gap' : ''}${b.note ? ' b-note' : ''}${b.story ? ' b-story' : ''}">
<button class="bj" type="button" aria-label="Play from here">▶</button><span class="bt">${b.tag ? tagBadge(b.tag) + ' ' : ''}${esc(b.text)}${b.sub ? ` <em class="bsub">${esc(b.sub)}</em>` : ''}${b.need ? ' <span class="needs">source needed</span>' : ''}${b.note && !b.say.startsWith(b.note) ? ` <em class="cnote">— ${esc(b.note)}</em>` : ''} ${(b.src || []).filter(s => sourceById[s]).map(chip).join('')}${b.href ? ` <a class="bhref" href="${u(b.href)}">${esc(b.hlabel)} →</a>` : ''}</span></li>`;
    const epHtml = eps.map(ep => `<section class="ep" id="ep-${ep.n}" data-n="${ep.n}"><header class="ep-h"><span class="ep-n mono">${String(ep.n).padStart(2, '0')}</span><div><h3>${esc(ep.title)}</h3><p class="small muted">${esc(ep.kicker)} · ${ep.beats.length} beats · ~${ep.minutes} min</p></div><button class="btn ep-play" type="button" data-n="${ep.n}">▶ Play</button></header>
<details class="ep-tr"><summary>Transcript</summary><ol class="beats">${ep.beats.map(beatHtml).join('')}</ol></details></section>`).join('');
    const smap = {};
    for (const id of srcSeen) { const s = sourceById[id]; smap[id] = { t: s.title, a: s.author, d: s.date, l: s.level, r: s.reliability, u: u(`/library/${id}/`), lv: levelBadge(s.level), rb: relBadge(s.reliability) }; }
    const rules = st.rules.map((r, i) => `<li><span class="rn mono">${i + 1}</span>${esc(r)}</li>`).join('');
    const ids = tellings.map(x => x.slug), nx = tellings[(ids.indexOf(e.slug) + 1) % tellings.length], pv = tellings[(ids.indexOf(e.slug) + tellings.length - 1) % tellings.length];
    const related = e.relationships.map(r => entities.find(x => x.slug === r.to)).filter(x => x?.story && x.slug !== e.slug);
    const more = [...new Set([...related, nx, pv].filter(x => x && x.slug !== e.slug))].slice(0, 3);
    const audio = e.audio ? { narrator: e.audio.narrator, base: u(`/audio/${e.slug}/`), episodes: e.audio.episodes } : null;
    const sens = e.sensitivity?.level === 'living-tradition' ? `<p class="sens"><b>Living tradition.</b> ${esc(e.sensitivity.note)}</p>` : '';
    page(`/entity/${e.slug}/listen/`, {
      title: `${st.title} — a telling of ${e.name}`, desc: st.hook, cls: 'listen',
      body: `<section class="stage" id="stage" data-slug="${e.slug}" data-title="${esc(st.title)}" data-name="${esc(e.name)}" data-scene="${scene}">
${artOf(e)}<div class="fog fog1"></div><div class="fog fog2"></div><div class="fog fog3"></div><div class="vignette" id="vig"></div><div class="eyes" id="eyes" aria-hidden="true"></div><div class="flash" id="flash"></div>
<div class="stage-in"><div id="splash"><p class="eyebrow">The Forbidden Archive <i>/</i> ${esc(e.id)}</p><h1>${esc(st.title)}</h1><p class="hook">${esc(st.hook)}</p><p class="subt">${esc(st.subtitle)}</p>
<ul class="meta"><li>${esc(e.traditions.join(' · '))}</li><li>${eps[0].minutes} min telling</li><li>${eps.length} chapters · about ${mins} min</li></ul>
<p class="cta"><button class="btn primary" id="begin" type="button">${ICON.play}Begin the story</button> <a class="btn" href="#chapters">The chapters</a> <a class="btn ghost" href="${u(`/entity/${e.slug}/`)}">Read the file</a></p>
${e.credit ? `<p class="credit">Image: ${esc(e.credit.title.replace(/^File:/, ''))} · ${esc(e.credit.author)} · <a href="${esc(e.credit.source)}" rel="noopener">${esc(e.credit.license)}</a></p>` : ''}<p class="small muted warn">Headphones recommended. Contains disturbing themes. Sound starts only when you press play.</p>${sens}</div>
<div id="live" hidden><p class="chap mono" id="chap"></p><p class="subline" id="sub" aria-live="polite"></p><div class="evid" id="evid" hidden></div></div></div></section>
<div class="player" id="player" role="region" aria-label="Narration player"><div class="pbar" id="pbar" role="progressbar" aria-label="Episode progress"><i id="pfill"></i></div>
<div class="pin"><div class="pmeta"><b id="ptitle">${esc(st.title)}</b><small id="pep">${esc(e.name)} · ${eps.length} chapters</small></div>
<div class="pctl"><button id="pprev" aria-label="Previous chapter" title="Previous chapter">${ICON.prev}</button><button id="pback" aria-label="Back" title="Back">${ICON.back}</button><button id="pplay" class="pp" aria-label="Play or pause">${ICON.play}</button><button id="pfwd" aria-label="Forward" title="Forward">${ICON.fwd}</button><button id="pnext" aria-label="Next chapter" title="Next chapter">${ICON.next}</button></div>
<div class="popt"><label class="sel"><span>Speed</span><select id="pspeed" aria-label="Playback speed"><option value="0.85">0.85×</option><option value="1" selected>1×</option><option value="1.15">1.15×</option><option value="1.3">1.3×</option></select></label>
<label class="sel"><span>Voice</span><select id="pvoice" aria-label="Narrator voice"><option value="">Auto</option></select></label>
<button id="pamb" aria-pressed="false" title="Ambient sound">Ambience</button><button id="pcc" aria-pressed="true" title="Subtitles">CC</button></div></div></div>
<main class="lmain">
<section class="lsec" id="encounter"><div class="lhead"><div><p class="eyebrow">01 / The encounter</p><h2>Enter the story.</h2></div><p>${esc(st.intro_note)}</p></div>
<div class="story-layout"><article class="feature-card">${artOf(e)}<div class="feature-copy"><p class="eyebrow">Chapter 01 · The telling</p><h3>${esc(st.title)}</h3><p>${esc(st.hook)}</p><button class="btn primary ep-play" type="button" data-n="1">${ICON.play}Listen to this chapter</button></div></article>
<div class="side-stack"><div class="mini"><div class="thumb">${sigil(e.id, { label: e.name, glyph: nameInitial(e.name) })}</div><div><p class="eyebrow">The entity</p><h4>${esc(e.name)}</h4><p>${esc(env.classBy?.[e.primary_classification]?.name || e.entity_type)} · ${esc(e.region_label)}</p></div></div>
<div class="mini"><div class="thumb">${sceneSvg(e.id, scene)}</div><div><p class="eyebrow">The setting</p><h4>${esc(st.subtitle.split('.')[0])}</h4><p>${esc(st.subtitle.split('.').slice(1).join('.').trim() || e.region_label)}</p></div></div>
<div class="mini"><div class="thumb rulesthumb">${eyeMark()}</div><div><p class="eyebrow">The rules</p><h4>${esc(st.rules[0])}</h4><p><a href="#rules">${st.rules.length} rules to know before listening</a></p></div></div></div></div>
<details class="rules" id="rules"><summary>The rules (read before you listen)</summary><ol>${rules}</ol></details></section>
<section class="lsec" id="chapters"><div class="lhead"><div><p class="eyebrow">02 / The narration</p><h2>Follow every thread.</h2></div><p>${eps.length} chapters. The telling first; then the origins, the witnesses, the versions and the paper trail. <span id="resume-note"></span></p></div>
<div class="chapters">${eps.map(ep => `<button type="button" class="chapter ep-play" data-n="${ep.n}"><b>Chapter ${String(ep.n).padStart(2, '0')} · ~${ep.minutes} min</b><h3>${esc(ep.title)}</h3><p>${esc(ep.kicker)}</p></button>`).join('')}</div></section>
<section class="lsec" id="investigation"><div class="lhead"><div><p class="eyebrow">03 / The investigation</p><h2>Witness the evidence.</h2></div><p>Pause the narration. Every line is tagged. The ledger shows how much of this file is documented, how much is folklore, and how much is fiction.</p></div>
<div class="investigation"><div class="ledger"><p class="eyebrow">The ledger · ${e.counts.claims} tagged claims · ${e.counts.sources} sources</p>${Object.values(TAGS).map(tg => { const n = e.counts.tags[tg.key] || 0; return `<div class="lrow"><span>${tagBadge(tg.key)}</span><i><b style="width:${Math.round(n / Math.max(1, e.counts.claims) * 100)}%"></b></i><em>${n}</em></div>`; }).join('')}
<p class="small muted">${e.counts.needs_source} claims still need a source. ${esc(e.verification.note)}</p>
<p class="eyebrow ltop">Strongest records on file</p><ul class="srcs">${[...e.source_ids].map(id => sourceById[id]).sort((a, b) => String(a.level).localeCompare(String(b.level))).slice(0, 4).map(x => `<li><a href="${u(`/library/${x.id}/`)}">${esc(x.title)}</a><span>${esc(x.author.split(/[;(]/)[0])} · ${esc(x.date.split(/[;(]/)[0])}</span> ${levelBadge(x.level)} ${relBadge(x.reliability)}</li>`).join('')}</ul>
<p>${A(`/entity/${e.slug}/`, 'Open the full dossier', 'class="btn"')}</p></div>
<div><p class="eyebrow">A timeline of the legend</p><ol class="tline">${[...e.timeline].sort((x, y) => x.year - y.year).slice(0, 7).map(t => `<li><small>${esc(fmtYear(t.year, t.precision))}</small><h4>${esc(t.label)}</h4><p>${esc(t.text)}</p></li>`).join('')}</ol></div></div></section>
<section class="lsec" id="related"><div class="lhead"><div><p class="eyebrow">04 / The stories continue</p><h2>There are others.</h2></div><p>One legend is rarely alone. Follow the connections.</p></div><div class="tgrid">${more.map(x => tellingCard(x, env)).join('')}</div><p class="small muted">${A('/listen/', 'All tellings →')}</p></section>
<section class="lsec" id="transcript"><details class="alltr"><summary>Full written transcript, all ${eps.length} chapters</summary>${epHtml}</details></section></main>
${jsonScript('srcmap', smap)}${jsonScript('audio-cfg', audio)}`
    });
    if (e.audio) { const from = path.join(env.ROOT, 'content/audio', e.slug); if (fs.existsSync(from)) fs.cpSync(from, path.join(env.DIST, 'audio', e.slug), { recursive: true }); }
  }
  page('/listen/', {
    title: 'Listen — the tellings', desc: 'Horror told as narrated episodes. Listen first; then see what was real.', cls: 'listen-index',
    body: `<section class="listen-hero"><div class="fog fog1"></div><div class="fog fog2"></div><div class="vignette"></div><div class="wrap"><p class="kicker">Listen · Witness the evidence · Discover the truth</p><h1>Some stories are better heard in the dark.</h1><p class="lead">Each entity is a narrated series: an eight-part telling, then the documents behind it. Every line says whether it is documented, folklore, an eyewitness account, or fiction. Headphones. Lights off.</p>
<p class="small muted">Contains disturbing themes. Tellings are dramatisations; the invented parts are labelled.</p><p id="continue-slot"></p></div></section>
<section class="wrap block"><div class="tgrid">${tellings.map(e => tellingCard(e, env)).join('')}</div></section>
<section class="wrap block three"><div><h3>1 · Listen</h3><p>A four-to-five-minute telling, written to be heard: short lines, silences, a rising dread.</p></div><div><h3>2 · Witness</h3><p>Seven more episodes: origins, appearance, behaviour, sightings, versions, kin, and the evidence. Sources appear as they are spoken.</p></div><div><h3>3 · Discover the truth</h3><p>The telling ends by separating what is documented, what is folklore, and what the archive invented.</p></div></section>`
  });
  return tellings;
}
