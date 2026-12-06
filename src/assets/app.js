/* The Forbidden Archive — progressive enhancement. Every page works without JavaScript. */
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const base = document.body.dataset.base || '';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const jsonOf = id => { const el = document.getElementById(id); try { return el ? JSON.parse(el.textContent) : null; } catch { return null; } };

  // ---- nav ----
  const tog = $('.nav-toggle'), nav = $('#nav');
  tog?.addEventListener('click', () => { const o = nav.classList.toggle('open'); tog.setAttribute('aria-expanded', o); });

  // ---- search ----
  let index = null, sel = 0, hits = [];
  const load = async () => index || (index = fetch(`${base}/data/search.json`).then(r => r.json()).catch(() => []));
  const norm = s => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
  const score = (e, q) => { const n = norm(e.n), k = norm(e.k || ''), s = norm(e.s || ''); let sc = 0; for (const w of q.split(/\s+/).filter(Boolean)) { if (n === w) sc += 12; else if (n.startsWith(w)) sc += 8; else if (n.includes(w)) sc += 5; else if (k.includes(w)) sc += 2; else if (s.includes(w)) sc += 1; else return 0; } return sc; };
  async function run(q, ul) { const all = await load(); q = norm(q.trim()); hits = q ? all.map(e => [score(e, q), e]).filter(x => x[0]).sort((a, b) => b[0] - a[0]).slice(0, 12).map(x => x[1]) : []; sel = 0; ul.innerHTML = hits.map((e, i) => `<li role="option" aria-selected="${i === 0}"><a href="${e.u}"><span class="rt">${e.t}</span><span>${e.n}<br><small>${e.s || ''}</small></span></a></li>`).join('') || (q ? '<li class="muted" style="padding:10px">Nothing in the archive matches. Yet.</li>' : ''); }
  const modal = $('#search-modal'), sin = $('#search-input'), sul = $('#search-results');
  const open = (v = '') => { modal.hidden = false; sin.value = v; sin.focus(); run(v, sul); };
  const close = () => { modal.hidden = true; };
  $('#search-open')?.addEventListener('click', () => open());
  modal?.addEventListener('click', e => { if (e.target === modal) close(); });
  sin?.addEventListener('input', () => run(sin.value, sul));
  const moveSel = d => { const li = $$('li[role=option]', sul); if (!li.length) return; li[sel]?.setAttribute('aria-selected', 'false'); sel = (sel + d + li.length) % li.length; li[sel].setAttribute('aria-selected', 'true'); li[sel].scrollIntoView({ block: 'nearest' }); };
  document.addEventListener('keydown', e => {
    if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); open(); }
    if (modal && !modal.hidden) { if (e.key === 'Escape') close(); if (e.key === 'ArrowDown') { e.preventDefault(); moveSel(1); } if (e.key === 'ArrowUp') { e.preventDefault(); moveSel(-1); } if (e.key === 'Enter' && hits[sel]) location.href = hits[sel].u; }
  });
  const hs = $('#hero-search'); hs?.addEventListener('focus', () => open(hs.value)); $('#hero-search-btn')?.addEventListener('click', () => open(hs.value));

  // ---- home: rotating taglines + entity of the day ----
  const tl = $('#taglines');
  if (tl && !reduce) { let lines = []; try { lines = JSON.parse(tl.dataset.lines); } catch {} let i = 0; setInterval(() => { tl.style.opacity = 0; setTimeout(() => { i = (i + 1) % lines.length; tl.textContent = lines[i]; tl.style.opacity = 1; }, 600); }, 5200); }
  const feats = $$('.feat'); if (feats.length) { const d = new Date(), day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); feats.forEach((f, i) => f.hidden = i !== day % feats.length); }

  // ---- random descent ----
  const dd = jsonOf('descent-data');
  if (dd && $('#descent-msg')) { const pick = dd[Math.floor(Math.random() * dd.length)]; $('#descent-msg').textContent = `${pick.t}: ${pick.n}`; setTimeout(() => location.replace(pick.u), reduce ? 300 : 1400); }
  $('#descent')?.addEventListener('click', e => { if (dd) { e.preventDefault(); location.href = dd[Math.floor(Math.random() * dd.length)].u; } });

  // ---- catalogue filters ----
  const grid = $('#ent-grid');
  if (grid) {
    const cards = $$('.ecard', grid), ids = ['q', 'class', 'country', 'period', 'type', 'src', 'trad'], el = Object.fromEntries(ids.map(i => [i, $('#f-' + i)]));
    const apply = () => {
      const q = norm(el.q.value.trim()); let n = 0;
      cards.forEach(c => { const d = c.dataset; const ok = (!q || norm(d.name).includes(q)) && (!el.class.value || d.class.split(' ').includes(el.class.value)) && (!el.country.value || d.country.split(' ').includes(el.country.value)) && (!el.period.value || d.period === el.period.value) && (!el.type.value || d.type === el.type.value) && (!el.trad.value || d.trad.split('|').includes(el.trad.value)) && (!el.src.value || (el.src.value === 'prim' && +d.prim > 0) || (el.src.value === 'acad' && +d.acad > 0) || (el.src.value === 'pass' && +d.pass > 0) || (el.src.value === 'many' && +d.src >= 5)); c.hidden = !ok; if (ok) n++; });
      $('#f-count').textContent = `${n} of ${cards.length} dossiers`; $('#f-empty').hidden = n > 0;
    };
    ids.forEach(i => el[i].addEventListener('input', apply)); $('#f-reset').addEventListener('click', () => setTimeout(apply));
    const p = new URLSearchParams(location.search); ids.forEach(i => p.get(i) && (el[i].value = p.get(i))); apply();
  }

  // ---- library filters ----
  const lq = $('#l-q');
  if (lq) {
    const recs = $$('.rec'), f = { t: $('#l-type'), l: $('#l-level'), r: $('#l-rel') };
    const apply = () => { const q = norm(lq.value.trim()); recs.forEach(r => { const d = r.dataset; r.hidden = !((!q || norm(d.q).includes(q)) && (!f.t.value || d.type === f.t.value) && (!f.l.value || d.level === f.l.value) && (!f.r.value || d.rel === f.r.value)); }); $$('.lib-group').forEach(g => g.hidden = recs.length && !$$('.rec:not([hidden])', g).length && !!$('.rec', g)); };
    [lq, f.t, f.l, f.r].forEach(x => x.addEventListener('input', apply));
  }

  // ---- timeline filters ----
  const te = $('#t-ent');
  if (te) { const tt = $('#t-tag'), items = $$('.tl-item'); const apply = () => items.forEach(i => i.hidden = !((!te.value || i.dataset.ent === te.value) && (!tt.value || i.dataset.tag === tt.value))); te.addEventListener('input', apply); tt.addEventListener('input', apply); }

  // ---- dossier: tag filter + scrollspy ----
  const tagbar = $('.tagbar');
  if (tagbar) {
    const active = new Set(), clear = $('#tag-clear');
    const apply = () => { $$('.claim').forEach(c => c.hidden = active.size > 0 && !active.has(c.dataset.tag)); $$('.tagf[data-tag]').forEach(b => b.setAttribute('aria-pressed', active.has(b.dataset.tag))); clear.hidden = !active.size; };
    $$('.tagf[data-tag]').forEach(b => b.addEventListener('click', () => { active.has(b.dataset.tag) ? active.delete(b.dataset.tag) : active.add(b.dataset.tag); apply(); }));
    clear.addEventListener('click', () => { active.clear(); apply(); });
    const links = new Map($$('.toc a[href^="#"]').map(a => [a.getAttribute('href').slice(1), a]));
    if ('IntersectionObserver' in window) { const io = new IntersectionObserver(es => es.forEach(e => { const a = links.get(e.target.id); if (a && e.isIntersecting) { links.forEach(x => x.classList.remove('active')); a.classList.add('active'); } }), { rootMargin: '-20% 0px -70% 0px' }); links.forEach((_, id) => { const s = document.getElementById(id); s && io.observe(s); }); }
  }

  // ---- world map ----
  const map = $('#worldmap'), md = jsonOf('map-data');
  if (map && md) {
    const panel = $('#mappanel'), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const show = iso => {
      const r = md[iso]; $$('.ctry.sel').forEach(x => x.classList.remove('sel')); map.querySelector(`.ctry[data-iso="${iso}"]`)?.classList.add('sel');
      if (!r) { panel.innerHTML = '<h2>No records yet</h2><p class="muted">The archive has nothing here. Yet. <a href="#">Request research</a>.</p>'; return; }
      panel.innerHTML = `<h2>${esc(r.name)}</h2>` + (r.entities.length ? '<h3 class="small mono">ENTITIES</h3>' + r.entities.map(e => `<div class="ent"><b><a href="${e.url}">${esc(e.name)}</a></b><br><em class="muted">${esc(e.tagline)}</em>${e.note ? `<br><small class="muted">${esc(e.note)}</small>` : ''}</div>`).join('') : '') + (r.cases.length ? '<h3 class="small mono">CASE FILES</h3>' + r.cases.map(c => `<div class="ent"><a href="${c.url}">${esc(c.title)}</a><br><small class="muted">${esc(c.date)}</small></div>`).join('') : '') + (r.stubs.length ? '<h3 class="small mono">AWAITING A DOSSIER</h3><p class="small muted">' + r.stubs.map(s => esc(s.name) + ' (' + esc(s.tradition) + ')').join(', ') + '</p>' : '');
    };
    map.addEventListener('click', e => { const t = e.target.closest('[data-iso]'); if (t) show(t.dataset.iso); });
    map.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset?.iso) { e.preventDefault(); show(e.target.dataset.iso); } });
  }

  // ---- relationship network (small force simulation, no libraries) ----
  const net = $('#netsvg'), nd = jsonOf('net-data');
  if (net && nd) {
    const W = 960, H = 620, NS = 'http://www.w3.org/2000/svg', mk = (t, a = {}) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
    const COL = { 'ghosts-human-spirits': '#a99bd0', 'demons-infernal': '#d57b86', 'mythological-monsters': '#d29a6f', 'nature-forest-spirits': '#93b48f', 'cursed-objects': '#c0a37d', 'undead-death': '#86b0c4', 'unexplained-cases': '#E1D9CF', 'angels-guardians': '#e0c48f', 'cosmic-unknown': '#c38bb3', 'rituals-curses-occult': '#c0a37d' };
    const RC = { opposed: '#d57b86', variant: '#93b48f', 'shared-origin': '#86b0c4', adapted: '#c38bb3', related: '#a99bd0', influenced: '#d29a6f', 'alt-name': '#A68C6D' };
    const N = nd.nodes.map((n, i) => ({ ...n, x: W / 2 + Math.cos(i * 2.4) * 200, y: H / 2 + Math.sin(i * 2.4) * 160, vx: 0, vy: 0 })), byId = Object.fromEntries(N.map(n => [n.id, n]));
    const E = nd.edges.map(e => ({ ...e, a: byId[e.s], b: byId[e.t] })).filter(e => e.a && e.b);
    const eg = mk('g'), ng = mk('g'); net.append(eg, ng);
    E.forEach(e => { e.el = mk('line', { class: 'edge', stroke: RC[e.type] || '#888', 'data-rel': e.type }); eg.append(e.el); });
    const info = $('#netinfo');
    N.forEach(n => {
      const g = mk('g', { class: 'node ' + n.kind, tabindex: 0, role: n.url ? 'link' : 'img', 'aria-label': n.name + (n.kind === 'stub' ? ' (no dossier yet)' : '') });
      const c = mk('circle', { r: n.kind === 'entity' ? 14 : 9, fill: COL[n.cls] || '#A68C6D', stroke: COL[n.cls] || '#A68C6D' }); const t = mk('text', { class: 'nlabel', y: n.kind === 'entity' ? 28 : 22, 'text-anchor': 'middle' }); t.textContent = n.name; g.append(c, t); ng.append(g); n.el = g;
      const focus = () => { const nb = new Set([n.id]); E.forEach(e => { if (e.a === n || e.b === n) { nb.add(e.a.id); nb.add(e.b.id); } }); N.forEach(m => m.el.classList.toggle('dim', !nb.has(m.id))); E.forEach(e => e.el.classList.toggle('dim', e.a !== n && e.b !== n)); const rel = E.filter(e => e.a === n || e.b === n).map(e => `<li>${(e.a === n ? e.b : e.a).name} — <small>${e.type}</small><br><small class="muted">${e.note}</small></li>`).join(''); info.innerHTML = `<h3>${n.name}</h3><p class="small muted">${n.kind === 'stub' ? 'No dossier yet' : '<a href="' + n.url + '">Open dossier →</a>'}</p><ul class="leads">${rel}</ul>`; };
      const blur = () => { N.forEach(m => m.el.classList.remove('dim')); E.forEach(e => e.el.classList.remove('dim')); };
      g.addEventListener('mouseenter', focus); g.addEventListener('focus', focus); g.addEventListener('mouseleave', blur); g.addEventListener('blur', blur);
      g.addEventListener('click', () => n.url && (location.href = n.url)); g.addEventListener('keydown', e => e.key === 'Enter' && n.url && (location.href = n.url));
      let drag = false; g.addEventListener('pointerdown', ev => { drag = true; g.setPointerCapture(ev.pointerId); alpha = 0.6; }); g.addEventListener('pointerup', () => drag = false);
      g.addEventListener('pointermove', ev => { if (!drag) return; const r = net.getBoundingClientRect(); n.x = (ev.clientX - r.left) * W / r.width; n.y = (ev.clientY - r.top) * H / r.height; n.vx = n.vy = 0; alpha = 0.6; });
    });
    let alpha = 1;
    const step = () => {
      for (const a of N) for (const b of N) if (a !== b) { let dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy + 40, f = 5200 / d2; a.vx += dx / Math.sqrt(d2) * f * alpha; a.vy += dy / Math.sqrt(d2) * f * alpha; }
      E.forEach(e => { if (e.el.style.display === 'none') return; const dx = e.b.x - e.a.x, dy = e.b.y - e.a.y, d = Math.sqrt(dx * dx + dy * dy) || 1, f = (d - 150) * 0.02 * alpha; e.a.vx += dx / d * f; e.a.vy += dy / d * f; e.b.vx -= dx / d * f; e.b.vy -= dy / d * f; });
      N.forEach(n => { n.vx += (W / 2 - n.x) * 0.004 * alpha; n.vy += (H / 2 - n.y) * 0.004 * alpha; n.vx *= .82; n.vy *= .82; n.x = Math.max(40, Math.min(W - 40, n.x + n.vx)); n.y = Math.max(30, Math.min(H - 40, n.y + n.vy)); });
    };
    const draw = () => { N.forEach(n => n.el.setAttribute('transform', `translate(${n.x.toFixed(1)} ${n.y.toFixed(1)})`)); E.forEach(e => { e.el.setAttribute('x1', e.a.x); e.el.setAttribute('y1', e.a.y); e.el.setAttribute('x2', e.b.x); e.el.setAttribute('y2', e.b.y); }); };
    if (reduce) { for (let i = 0; i < 300; i++) { step(); alpha *= .985; } draw(); } else { const loop = () => { step(); draw(); alpha = Math.max(alpha * .992, 0.02); requestAnimationFrame(loop); }; loop(); }
    $$('#net-tools input').forEach(cb => cb.addEventListener('change', () => { E.forEach(e => { if (e.type === cb.dataset.rel) e.el.style.display = cb.checked ? '' : 'none'; }); alpha = .5; }));
  }

  // ---- optional ambient sound (generated with WebAudio; off by default, never auto-plays) ----
  const sb = $('#sound-toggle');
  if (sb) {
    let ctx, nodes; const on = () => { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); const len = ctx.sampleRate * 4, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0); let last = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; } const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; const g = ctx.createGain(); g.gain.value = 0; g.gain.linearRampToValueAtTime(.16, ctx.currentTime + 3); const o = ctx.createOscillator(); o.frequency.value = 55; const og = ctx.createGain(); og.gain.value = .02; o.connect(og).connect(ctx.destination); src.connect(lp).connect(g).connect(ctx.destination); src.start(); o.start(); nodes = { src, o, g }; };
    const off = () => { nodes?.src.stop(); nodes?.o.stop(); nodes = null; };
    sb.addEventListener('click', () => { const p = sb.getAttribute('aria-pressed') === 'true'; p ? off() : on(); sb.setAttribute('aria-pressed', !p); sb.textContent = 'Ambient sound: ' + (p ? 'off' : 'on'); });
  }
})();
