// Kritzaar horror layer: verse strip, changing entity, idle dread. Appended to app.js at build time.
(() => {
  if (/\/entity\/[^/]+\/listen|\/admin|\/secretspace/.test(location.pathname)) return; // keep these pages undisturbed
  const d = document, root = d.documentElement, base = d.body.dataset.base || '';
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let calm = false;
  try { calm = localStorage.getItem('kz:calm') === '1'; } catch {}
  root.classList.add('kz-on');
  root.classList.toggle('calm', calm);

  const verses = 'ॐ त्र्यम्बकं यजामहे सुगन्धिं पुष्टिवर्धनम्। उर्वारुकमिव बन्धनान्मृत्योर्मुक्षीय माऽमृतात्॥ ❖ ॐ असतो मा सद्गमय। तमसो मा ज्योतिर्गमय। मृत्योर्मा अमृतं गमय॥ ❖ भूत पिसाच निकट नहिं आवै। महाबीर जब नाम सुनावै॥ ❖ ॐ भूर्भुवः स्वः। तत्सवितुर्वरेण्यं भर्गो देवस्य धीमहि। धियो यो नः प्रचोदयात्॥ ❖ ';
  d.body.insertAdjacentHTML('beforeend', `<div class="kz-ring" lang="sa" aria-hidden="true"><span>${verses.repeat(4)}</span></div>`);

  const tools = d.querySelector('.hdr-tools');
  if (tools) {
    const b = d.createElement('button');
    b.className = 'icon-btn';
    b.textContent = '✦';
    const paint = () => { b.title = calm ? 'Horror effects: off' : 'Horror effects: on'; b.setAttribute('aria-label', b.title); b.style.opacity = calm ? .45 : 1; };
    b.onclick = () => { calm = !calm; try { localStorage.setItem('kz:calm', calm ? '1' : '0'); } catch {} root.classList.toggle('calm', calm); paint(); };
    paint();
    tools.append(b);
  }

  // one episode, two languages: play, stop, speed, and words and pictures that follow the voice
  d.querySelectorAll('.lang-bar').forEach(bar => {
    const audio = bar.querySelector('audio'), art = bar.closest('article'), speeds = [1, 1.25, 1.5, 0.75];
    audio.removeAttribute('controls');
    bar.insertAdjacentHTML('beforeend', '<button type="button" data-a="play">▶ Play</button><button type="button" data-a="stop">■ Stop</button><button type="button" data-a="speed">1×</button><input type="range" min="0" max="1" step="0.001" value="0" aria-label="Seek">');
    const play = bar.querySelector('[data-a=play]'), seek = bar.querySelector('input');
    let s = 0, marks = [], total = 0, at = null;
    const collect = () => { total = 0; marks = [...art.querySelectorAll('.kz-ep:not([hidden]) > *')].map(el => ({ el, end: (total += el.tagName === 'P' ? el.textContent.length + 30 : 1) })); at = null; };
    const follow = () => {
      const pos = audio.currentTime / audio.duration * total, now = marks.find(m => m.end > pos && m.el.tagName === 'P');
      if (!now || now === at) return;
      at = now;
      marks.forEach(m => { m.el.classList.toggle('read', m.end < now.end); m.el.classList.toggle('now', m === now); });
      now.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    const rest = () => { art.classList.remove('following'); at = null; };
    const show = l => {
      audio.pause(); rest(); seek.value = 0;
      bar.querySelectorAll('[data-l]').forEach(b => b.classList.toggle('on', b.dataset.l === l));
      art.querySelectorAll('.kz-ep').forEach(x => { x.hidden = x.dataset.l !== l; });
      const src = audio.dataset[l];
      bar.querySelector('.none').hidden = !!src;
      bar.querySelectorAll('[data-a], input').forEach(x => { x.hidden = !src; });
      if (src) { audio.src = src; audio.playbackRate = speeds[s]; } else audio.removeAttribute('src');
      try { localStorage.setItem('kz:lang', l); } catch {}
    };
    bar.addEventListener('click', ev => {
      const b = ev.target.closest('button');
      if (!b) return;
      if (b.dataset.l) show(b.dataset.l);
      else if (b.dataset.a === 'play') { if (audio.paused) audio.play().catch(() => {}); else audio.pause(); }
      else if (b.dataset.a === 'stop') { audio.pause(); audio.currentTime = 0; seek.value = 0; rest(); }
      else { s = (s + 1) % speeds.length; audio.playbackRate = audio.defaultPlaybackRate = speeds[s]; b.textContent = speeds[s] + '×'; }
    });
    audio.onplay = () => { play.textContent = '❚❚ Pause'; art.classList.add('following'); collect(); };
    audio.onpause = () => { play.textContent = '▶ Play'; };
    audio.onended = rest;
    audio.ontimeupdate = () => { if (!audio.duration) return; seek.value = audio.currentTime / audio.duration; if (art.classList.contains('following')) follow(); };
    seek.oninput = () => { if (audio.duration) audio.currentTime = seek.value * audio.duration; };
    let saved = 'en';
    try { saved = localStorage.getItem('kz:lang') || 'en'; } catch {}
    show(saved);
  });
  // the moving background on the home page
  const hero = location.pathname === base + '/' && d.querySelector('.hero');
  if (hero && !still) {
    hero.insertAdjacentHTML('afterbegin', `<video class="kz-bg" src="${base}/assets/bg.mp4" loop playsinline aria-hidden="true"></video>`);
    const v = hero.querySelector('.kz-bg'); v.muted = true; v.play().catch(() => {});
  }
  // open the case file when a link points inside it
  const openTarget = () => {
    const t = location.hash.length > 1 && d.getElementById(location.hash.slice(1)), box = t && t.closest('details.casefile');
    if (box && !box.open) { box.open = true; t.scrollIntoView(); }
  };
  addEventListener('hashchange', openTarget);
  openTarget();
  // remember which stories were read to the end
  const end = d.querySelector('[data-seen]');
  if (end) new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { try { localStorage.setItem('kz:seen:' + end.dataset.seen, '1'); } catch {} o.disconnect(); } }).observe(end);
  d.querySelectorAll('.thread a[data-slug]').forEach(a => { try { if (localStorage.getItem('kz:seen:' + a.dataset.slug)) a.classList.add('seen'); } catch {} });

  fetch(base + '/data/watch.json').then(r => r.ok ? r.json() : []).then(list => {
    if (!list.length) return;
    list.forEach(x => x.rating && d.querySelectorAll(`a[href="${x.url}"]`).forEach(a => { const c = a.closest('.card'); if (c && !c.querySelector('.kz-rate')) c.insertAdjacentHTML('afterbegin', `<span class="kz-rate" title="Horror rating">${'☠'.repeat(x.rating)}</span>`); }));
    root.classList.add('kz-rail');
    d.body.insertAdjacentHTML('beforeend', '<a class="kz-watch"><small>Now watching</small><span class="f"><img alt=""></span><b></b><em></em></a>');
    const box = d.querySelector('.kz-watch'), img = box.querySelector('img');
    let n = Math.random() * list.length | 0;
    const next = () => {
      const x = list[n++ % list.length];
      img.src = x.img; box.href = x.url; box.setAttribute('aria-label', 'Open ' + x.name);
      box.querySelector('b').textContent = x.name; box.querySelector('em').textContent = x.credit;
    };
    next();
    setInterval(() => {
      if (calm || d.hidden || box.matches(':hover,:focus-visible')) return;
      box.classList.add('fade');
      setTimeout(() => { next(); box.classList.remove('fade'); }, 600);
    }, 6000);
  }).catch(() => {});

  if (location.pathname !== base + '/') return; // the creeping dark is for the home page only
  d.body.insertAdjacentHTML('beforeend', '<div class="kz-dread"></div><div class="kz-whisper" aria-hidden="true"></div>');
  const lines = ['Are you still there?', 'Something is reading with you.', 'You stopped moving. It did not.'];
  let last = Date.now(), i = 0;
  for (const ev of ['pointermove', 'pointerdown', 'keydown', 'scroll', 'touchstart'])
    addEventListener(ev, () => { last = Date.now(); root.classList.remove('stalked'); }, { passive: true });
  setInterval(() => {
    if (calm || still || d.hidden || Date.now() - last < 30000 || root.classList.contains('stalked')) return;
    d.querySelector('.kz-whisper').textContent = lines[i++ % lines.length];
    root.classList.add('stalked');
  }, 1000);
})();
