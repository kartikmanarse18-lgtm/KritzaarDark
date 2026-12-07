// Rendering helpers: layout, sigils, badges, formatting.
import { esc, TAGS, TAG_BY_KEY, LEVELS, RELIABILITY, SOURCE_TYPES } from './schema.mjs';

export function makeCtx({ cfg, base, repo }) {
  const ctx = { cfg, base, repo, repoUrl: `https://github.com/${repo}` };
  ctx.u = p => (base + p).replace(/\/{2,}/g, '/').replace(/^(?!\/)/, '/');
  ctx.requestUrl = `${ctx.repoUrl}/issues/new?template=research-request.yml`;
  ctx.correctionUrl = `${ctx.repoUrl}/issues/new?template=correction.yml`;
  ctx.actionsUrl = `${ctx.repoUrl}/actions/workflows/research.yml`;
  return ctx;
}

// ---------- deterministic generative "seal" artwork ----------
function hash(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { let s = seed || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x6D2B79F5 | 0), ((s ^ (s >>> 13)) >>> 0) / 4294967296); }
export function sigil(seedStr, { glyph = '', label = '', size = 'card' } = {}) {
  const r = rng(hash(seedStr)); const W = 300, H = size === 'hero' ? 380 : 300, cx = W / 2, cy = H / 2;
  const parts = [];
  const rings = 3 + Math.floor(r() * 3);
  for (let i = 0; i < rings; i++) parts.push(`<circle cx="${cx}" cy="${cy}" r="${(30 + i * 26 + r() * 8).toFixed(1)}" fill="none" stroke="#A68C6D" stroke-opacity="${(0.18 + r() * 0.35).toFixed(2)}" stroke-width="${(0.6 + r()).toFixed(2)}" ${r() > 0.6 ? `stroke-dasharray="${(2 + r() * 10).toFixed(0)} ${(3 + r() * 8).toFixed(0)}"` : ''}/>`);
  const n = 5 + Math.floor(r() * 5), step = 2 + Math.floor(r() * (n / 2 - 1) || 1), R = 105, rot = r() * Math.PI;
  const pts = Array.from({ length: n }, (_, i) => [cx + R * Math.cos(rot + i * 2 * Math.PI / n), cy + R * Math.sin(rot + i * 2 * Math.PI / n)]);
  let d = ''; for (let i = 0, k = 0; i <= n; i++, k = (k + step) % n) d += `${i ? 'L' : 'M'}${pts[k][0].toFixed(1)} ${pts[k][1].toFixed(1)}`;
  parts.push(`<path d="${d}Z" fill="none" stroke="#722F35" stroke-opacity=".8" stroke-width="1.2"/>`);
  const ticks = 24 + Math.floor(r() * 36);
  for (let i = 0; i < ticks; i++) { const a = i * 2 * Math.PI / ticks, l = i % 4 === 0 ? 12 : 5; parts.push(`<line x1="${(cx + 128 * Math.cos(a)).toFixed(1)}" y1="${(cy + 128 * Math.sin(a)).toFixed(1)}" x2="${(cx + (128 + l) * Math.cos(a)).toFixed(1)}" y2="${(cy + (128 + l) * Math.sin(a)).toFixed(1)}" stroke="#E1D9CF" stroke-opacity="${i % 4 === 0 ? .35 : .15}"/>`); }
  for (let i = 0; i < 3; i++) { const a0 = r() * 6.28, a1 = a0 + 0.8 + r() * 2, rr = 60 + r() * 60; parts.push(`<path d="M${(cx + rr * Math.cos(a0)).toFixed(1)} ${(cy + rr * Math.sin(a0)).toFixed(1)}A${rr.toFixed(0)} ${rr.toFixed(0)} 0 0 1 ${(cx + rr * Math.cos(a1)).toFixed(1)} ${(cy + rr * Math.sin(a1)).toFixed(1)}" fill="none" stroke="#722F35" stroke-width="2" stroke-opacity=".7"/>`); }
  const id = 'g' + hash(seedStr).toString(36);
  return `<svg class="sigil" viewBox="0 0 ${W} ${H}" role="img" aria-label="Generated seal for ${esc(label)}" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="${id}" cx="50%" cy="45%" r="70%"><stop offset="0" stop-color="#2a1216"/><stop offset=".55" stop-color="#120b0d"/><stop offset="1" stop-color="#09090B"/></radialGradient></defs><rect width="${W}" height="${H}" fill="url(#${id})"/>${parts.join('')}<text x="${cx}" y="${cy + 14}" text-anchor="middle" font-family="Cinzel,serif" font-size="${size === 'hero' ? 56 : 48}" fill="#E1D9CF" fill-opacity=".85">${esc(glyph || label.replace(/^(The )/, '')[0] || '')}</text></svg>`;
}


// ---------- procedural horror "scene" backdrops (no images, no licences) ----------
export const SCENE_BY_SLUG = { pontianak: 'forest', banshee: 'house', wendigo: 'snow', pazuzu: 'ruins', 'la-llorona': 'water', krasue: 'water', dybbuk: 'house', 'aka-manto': 'corridor' };
export function sceneSvg(seedStr, type = 'forest') {
  const r = rng(hash(seedStr + type)); const W = 1200, H = 600, P = [];
  const moon = type === 'corridor' ? '' : `<circle cx="${(180 + r() * 840).toFixed(0)}" cy="${(90 + r() * 80).toFixed(0)}" r="${(34 + r() * 20).toFixed(0)}" fill="#d9cfc0" opacity=".09"/><circle cx="${(180 + r() * 840).toFixed(0)}" cy="${(90 + r() * 80).toFixed(0)}" r="120" fill="url(#mg)" opacity=".5"/>`;
  const tree = (x, base, h, c, o) => { let d = `M${x} ${base}L${x - 3} ${base - h}`; let y = base - h * .25; for (let i = 0; i < 6; i++) { const dir = i % 2 ? 1 : -1, L = (h * .35) * (1 - i / 7) + 10 * r(); d += `M${x} ${y.toFixed(0)}l${(dir * L).toFixed(0)} ${(-L * .45).toFixed(0)}l${(dir * L * .3).toFixed(0)} ${(-L * .3).toFixed(0)}`; y -= h * .13; } return `<path d="${d}" stroke="${c}" stroke-width="${(2 + h / 70).toFixed(1)}" fill="none" opacity="${o}" stroke-linecap="round"/>`; };
  const roof = (x, base, w, h, c, o, tilt) => `<path d="M${x} ${base}l${tilt} ${-h}l${w / 2} ${-h * .5}l${w / 2} ${h * .5}l${-tilt * .4} ${h}z" fill="${c}" opacity="${o}"/>`;
  if (type === 'forest' || type === 'snow') {
    for (let layer = 0; layer < 3; layer++) { const c = ['#15110f', '#0d0b0b', '#050404'][layer]; for (let i = 0; i < 14 - layer * 3; i++) P.push(tree(r() * W, 470 + layer * 40, 220 + layer * 90 + r() * 80, c, (0.55 + layer * .2).toFixed(2))); }
  } else if (type === 'ruins' || type === 'house') {
    for (let layer = 0; layer < 2; layer++) for (let i = 0; i < 6 - layer; i++) P.push(roof(60 + i * (190 + layer * 20) + r() * 40, 500 + layer * 30, 130 + r() * 50, 90 + r() * 70, layer ? '#050404' : '#100c0c', layer ? .95 : .8, (r() - .5) * 40));
    for (let i = 0; i < 6; i++) P.push(tree(r() * W, 520, 160 + r() * 110, '#050404', .9));
    if (type === 'house') P.push(`<rect x="${(520 + r() * 100).toFixed(0)}" y="380" width="30" height="42" fill="#c9a14a" opacity=".5"/>`);
  } else if (type === 'water') {
    P.push(`<rect y="430" width="${W}" height="170" fill="#07090c"/>`);
    for (let i = 0; i < 40; i++) { const x = r() * W; P.push(`<path d="M${x.toFixed(0)} 450q${(r() * 12 - 6).toFixed(0)} -${(60 + r() * 80).toFixed(0)} ${(r() * 20 - 10).toFixed(0)} -${(110 + r() * 80).toFixed(0)}" stroke="#050404" stroke-width="2.4" fill="none"/>`); }
    for (let i = 0; i < 12; i++) P.push(`<line x1="${(r() * W).toFixed(0)}" y1="${(460 + r() * 120).toFixed(0)}" x2="${(r() * W).toFixed(0)}" y2="${(460 + r() * 120).toFixed(0)}" stroke="#a8a8b0" stroke-opacity=".08"/>`);
  } else if (type === 'corridor') {
    const vx = 600, vy = 290; P.push(`<polygon points="0,0 ${W},0 ${vx + 90},${vy - 60} ${vx - 90},${vy - 60}" fill="#0a0808"/><polygon points="0,${H} ${W},${H} ${vx + 90},${vy + 70} ${vx - 90},${vy + 70}" fill="#0c0a0a"/><polygon points="0,0 0,${H} ${vx - 90},${vy + 70} ${vx - 90},${vy - 60}" fill="#080607"/><polygon points="${W},0 ${W},${H} ${vx + 90},${vy + 70} ${vx + 90},${vy - 60}" fill="#080607"/>`);
    for (let i = 0; i < 6; i++) { const t = i / 6, x1 = vx - 90 - (1 - t) * 520 * (1 - t), w = 40 + (1 - t) * 120; P.push(`<rect x="${(x1 - w / 2 + 10).toFixed(0)}" y="${(vy - 40 - (1 - t) * 160).toFixed(0)}" width="${w.toFixed(0)}" height="${(120 + (1 - t) * 330).toFixed(0)}" fill="#030202" opacity=".85"/>`); }
    P.push(`<rect x="${vx - 28}" y="${vy - 30}" width="56" height="100" fill="#722F35" opacity=".55"/>`);
  }
  const fig = `<g class="scene-fig"><path d="M0 0c-5 0-8 6-8 14 0 9-6 26-10 52h36c-4-26-10-43-10-52 0-8-3-14-8-14z" fill="#000"/><circle cx="0" cy="-8" r="9" fill="#000"/><circle cx="-3" cy="-9" r="1.2" fill="#b3383f"/><circle cx="3" cy="-9" r="1.2" fill="#b3383f"/></g>`;
  const fx = 300 + r() * 600, fy = type === 'corridor' ? 360 : type === 'water' ? 440 : 450;
  return `<svg class="scene" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="mg"><stop offset="0" stop-color="#cfc7b8" stop-opacity=".5"/><stop offset="1" stop-color="#cfc7b8" stop-opacity="0"/></radialGradient><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050506"/><stop offset=".7" stop-color="${type === 'snow' ? '#1b2128' : '#1a1012'}"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#sk)"/>${moon}${P.join('')}<g transform="translate(${fx.toFixed(0)} ${fy}) scale(2.3)" class="fig-wrap" data-s="1">${fig}</g></svg>`;
}
export function eyeMark() { return `<svg class="eyemark" viewBox="0 0 120 60" aria-hidden="true"><path d="M4 30C28 4 92 4 116 30 92 56 28 56 4 30z" fill="none" stroke="#c4747d" stroke-width="2"/><circle cx="60" cy="30" r="15" fill="#722F35"/><ellipse cx="60" cy="30" rx="3" ry="13" fill="#000"/></svg>`; }

export const tagBadge = (key, { long = false } = {}) => { const t = TAG_BY_KEY[key]; return t ? `<span class="tag tag-${key}" title="${esc(t.help)}"><i></i>${esc(long ? t.label : t.short)}</span>` : ''; };
export const levelBadge = l => `<span class="lvl lvl-${l}" title="${esc(LEVELS[l]?.title)}">${l === 'F' ? 'Fiction & media' : 'Level ' + l}</span>`;
export const relBadge = r => `<span class="rel rel-${r}" title="${esc(RELIABILITY[r]?.info)}">${esc(RELIABILITY[r]?.label)}</span>`;
export const verifBadge = v => `<span class="verif verif-${v.status}" title="${esc(v.note || '')}">${v.status === 'verified' ? 'Verified' : v.status === 'in-review' ? 'In review' : 'Editorial draft'}</span>`;
export const sourceTypeLabel = t => SOURCE_TYPES[t] || t;

export function ordinal(n) { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
export function fmtYear(y, precision) {
  if (y == null) return 'Unknown';
  const bce = y < 0, a = Math.abs(y);
  if (precision === 'century') return bce ? `${ordinal(Math.floor(a / 100) + 1)} century BCE` : `${ordinal(Math.floor(y / 100) + 1)} century`;
  const base = bce ? `${a} BCE` : a < 1000 ? `${a} CE` : `${a}`;
  return precision === 'circa' ? `c. ${base}` : base;
}
export const nameInitial = n => n.replace(/^(The |La |Le )/, '')[0];
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const jsonScript = (id, obj) => `<script type="application/json" id="${id}">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;

export const NAV = [['Listen', '/listen/'], ['Archive', '/archive/'], ['Map', '/map/'], ['Library', '/library/'], ['Cases', '/cases/'], ['Timeline', '/timeline/'], ['About', '/about/']];
export const FOOT_NAV = [...NAV, ['Classifications', '/classifications/'], ['Relationship network', '/network/'], ['Research & sources', '/research/']];

export function layout(ctx, { title, desc, path: pagePath, body, cls = '', extraHead = '', noindex = false, script = '' }) {
  const { cfg, u } = ctx;
  const full = title ? `${title} — ${cfg.name}` : `${cfg.name} — ${cfg.subtitle}`;
  const canon = ctx.siteUrl ? ctx.siteUrl.replace(/\/$/, '') + u(pagePath) : '';
  const nav = NAV.map(([label, href]) => `<a href="${u(href)}" ${pagePath === href || pagePath.startsWith(href) || (href === '/listen/' && /\/listen\/$/.test(pagePath)) ? 'aria-current="page"' : ''}>${esc(label)}</a>`).join('');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(full)}</title><meta name="description" content="${esc(desc || cfg.description)}">
<meta name="theme-color" content="#09090B"><meta property="og:title" content="${esc(full)}"><meta property="og:description" content="${esc(desc || cfg.description)}"><meta property="og:type" content="website"><meta property="og:site_name" content="${esc(cfg.name)}">
<link rel="icon" type="image/svg+xml" href="${u('/assets/favicon.svg')}">${ctx.siteUrl ? `<meta property="og:image" content="${ctx.siteUrl.replace(/\/$/, '') + u('/assets/og.png')}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">${canon ? `<meta property="og:url" content="${canon}">` : ''}` : ''}
${canon ? `<link rel="canonical" href="${canon}">` : ''}${noindex ? '<meta name="robots" content="noindex,nofollow">' : ''}
<link rel="preload" href="${u('/assets/fonts/cinzel-latin-500-normal.woff2')}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${u('/assets/style.css')}?v=${globalThis.__ASSET_V?.['style.css'] || ''}">${extraHead}
</head><body class="${cls}" data-base="${esc(ctx.base)}">
<a class="skip" href="#main">Skip to content</a>
<div class="grain" aria-hidden="true"></div>
<header class="site-header"><div class="wrap hdr">
<a class="brand" href="${u('/')}"><span class="brand-mark">⌖</span><span><small>Kritzaar</small>The Forbidden Archive</span></a>
<button class="nav-toggle" aria-expanded="false" aria-controls="nav" aria-label="Menu">☰</button>
<nav id="nav" class="nav" aria-label="Primary">${nav}</nav>
<div class="hdr-tools"><button class="icon-btn" id="search-open" aria-label="Search the archive" title="Search ( / )">⌕</button><a class="icon-btn" href="${u('/descent/')}" id="descent" title="Random Descent" aria-label="Random Descent">⟁</a></div>
</div></header>
<div class="search-modal" id="search-modal" hidden role="dialog" aria-modal="true" aria-label="Search the archive"><div class="search-box"><input id="search-input" type="search" placeholder="Search every known entity, name, place, source…" autocomplete="off" aria-label="Search"><ul id="search-results" role="listbox"></ul><p class="muted small">Esc to close · ↑ ↓ to move · Enter to open</p></div></div>
<main id="main">${body}</main>
<footer class="site-footer"><div class="wrap">
<div class="foot-grid"><div><p class="brand-line">KRITZAAR — THE FORBIDDEN ARCHIVE</p><p class="muted">${esc(cfg.subtitle)}</p><p class="epi">${esc(cfg.epigraph)}</p></div>
<div><h4>The archive</h4><ul>${FOOT_NAV.map(([l, h]) => `<li><a href="${u(h)}">${esc(l)}</a></li>`).join('')}</ul></div>
<div><h4>Contribute</h4><ul><li><a href="${ctx.requestUrl}">Request a dossier</a></li><li><a href="${ctx.correctionUrl}">Report a correction</a></li><li><a href="${ctx.repoUrl}">Source on GitHub</a></li><li><a href="${u('/admin/')}">Editorial dashboard</a></li></ul></div></div>
<p class="legal small muted">Kritzaar documents supernatural <em>beliefs</em>, accounts and traditions. It does not claim that supernatural beings have been scientifically proven to exist. Every statement is tagged and sourced; contradictions are preserved. <button class="link-btn" id="sound-toggle" aria-pressed="false">Ambient sound: off</button></p>
</div></footer>
<script src="${u('/assets/app.js')}?v=${globalThis.__ASSET_V?.['app.js'] || ''}" defer></script><script src="${u('/assets/listen.js')}?v=${globalThis.__ASSET_V?.['listen.js'] || ''}" defer></script>${script}
</body></html>`;
}
