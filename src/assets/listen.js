/* Kritzaar — narrated listening experience. Progressive enhancement: the transcript works without JavaScript.
   Narration: a recorded file per episode if one is configured (content/audio/<slug>.json), otherwise the browser's own voice,
   otherwise a silent timed "reading" mode. Nothing starts until the visitor presses a button. */
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const base = document.body.dataset.base || '';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } } };
  const jsonOf = id => { try { return JSON.parse(document.getElementById(id).textContent); } catch { return null; } };

  // ---- eyes in the dark (cosmetic) ----
  const eyesBox = $('#eyes');
  const spawnEye = () => { if (!eyesBox || reduce) return; const e = document.createElement('i'); e.className = 'eye'; e.style.left = (8 + Math.random() * 84) + '%'; e.style.top = (38 + Math.random() * 50) + '%'; e.style.transform = `scale(${0.6 + Math.random() * 0.9})`; eyesBox.appendChild(e); setTimeout(() => e.remove(), 6200); };
  if (eyesBox && !$('#stage')) { setInterval(spawnEye, 5000); setTimeout(spawnEye, 1800); }

  // ---- "continue listening" ----
  const slot = $('#continue-slot'), last = store.get('ktz:last');
  if (slot && last?.slug) slot.innerHTML = `<a href="${base}/entity/${last.slug}/listen/?ep=${last.ep}">▶ Continue: ${last.title.replace(/</g, '&lt;')} — episode ${last.ep}</a>`;

  const stage = $('#stage'); if (!stage) return;
  const slug = stage.dataset.slug, title = stage.dataset.title;
  const eps = $$('.ep'), srcmap = jsonOf('srcmap') || {}, acfg = jsonOf('audio-cfg');
  const live = $('#live'), splash = $('#splash'), player = $('#player'), sub = $('#sub'), chap = $('#chap'), evid = $('#evid');
  const state = { ep: 1, i: 0, playing: false, speed: 1, cc: true, token: 0, mode: 'tts', started: false };
  const prog = store.get('ktz:p:' + slug) || {}; const done = new Set(store.get('ktz:done:' + slug) || []);
  const beatsOf = n => $$('.beat', eps[n - 1]);
  const cleanText = li => { const c = $('.bt', li).cloneNode(true); $$('.tag,.bs,.needs,.bhref,.bsub,.cnote', c).forEach(x => x.remove()); return c.textContent.replace(/\s+/g, ' ').trim(); };
  eps.forEach(e => { if (done.has(+e.dataset.n)) { e.classList.add('done'); $$('.chapter')[+e.dataset.n - 1]?.classList.add('done'); } });
  if (prog.ep && prog.ep > 1 && $('#resume-note')) $('#resume-note').textContent = `You stopped at chapter ${prog.ep}.`;

  // ---- ambience: drone + heartbeat that follow the dread level ----
  let ac, master, droneG, beatTimer, amb = store.get('ktz:amb') !== false;
  const ambBtn = $('#pamb'); const setAmbBtn = () => { ambBtn.setAttribute('aria-pressed', amb); ambBtn.textContent = amb ? 'Ambience on' : 'Ambience off'; }; setAmbBtn();
  function initAudio() {
    if (ac || !(window.AudioContext || window.webkitAudioContext)) return;
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination);
      const len = ac.sampleRate * 4, buf = ac.createBuffer(1, len, ac.sampleRate), ch = buf.getChannelData(0); let l = 0;
      for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; l = (l + 0.02 * w) / 1.02; ch[i] = l * 3.5; }
      const src = ac.createBufferSource(); src.buffer = buf; src.loop = true; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220; droneG = ac.createGain(); droneG.gain.value = .3; src.connect(lp).connect(droneG).connect(master); src.start();
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = 46; const og = ac.createGain(); og.gain.value = .12; o.connect(og).connect(master); o.start();
    } catch { ac = null; }
  }
  function thump(t, f = 52, v = .5) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(30, t + .18); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + .22); o.connect(g).connect(master); o.start(t); o.stop(t + .3); }
  function ambience(d) {
    if (!ac) return; const on = amb && state.playing;
    master.gain.setTargetAtTime(on ? 0.5 : 0, ac.currentTime, .6); droneG.gain.setTargetAtTime(.25 + d * .12, ac.currentTime, 1.2);
    clearInterval(beatTimer); if (on && d >= 4) { const ms = 60000 / (46 + d * 13); const go = () => { if (!ac) return; const t = ac.currentTime; thump(t, 54, .5); thump(t + .22, 46, .35); }; go(); beatTimer = setInterval(go, ms); }
  }
  ambBtn.addEventListener('click', () => { amb = !amb; store.set('ktz:amb', amb); setAmbBtn(); initAudio(); ambience(+stage.dataset.d || 1); });

  // ---- voices ----
  const vsel = $('#pvoice'); let voices = [];
  const loadVoices = () => { if (!('speechSynthesis' in window)) { vsel.parentElement.hidden = true; return; } voices = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang)); const cur = vsel.value; vsel.innerHTML = '<option value="">Auto (best available)</option>' + voices.map((v, i) => `<option value="${i}">${v.name.replace(/</g, '')}</option>`).join(''); vsel.value = cur || store.get('ktz:voice') || ''; };
  if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; } else vsel.parentElement.hidden = true;
  const pickVoice = () => { if (vsel.value !== '' && voices[+vsel.value]) return voices[+vsel.value]; const pref = voices.find(v => /(male|daniel|google uk english male|alex|fred|aaron|guy)/i.test(v.name)) || voices.find(v => /^en-(GB|US)/i.test(v.lang)) || voices[0]; return pref; };
  vsel.addEventListener('change', () => { store.set('ktz:voice', vsel.value); if (state.playing && state.mode === 'tts') playBeat(state.ep, state.i); });

  // ---- showing a beat ----
  let ended = false;
  function show(n, i) {
    const li = beatsOf(n)[i]; if (!li) return;
    const d = +li.dataset.d || 1, text = cleanText(li), isStory = li.classList.contains('b-story'), isCard = li.classList.contains('b-card');
    stage.dataset.d = d; stage.style.setProperty('--dread', d);
    sub.className = 'subline' + (isStory ? '' : isCard ? '' : ' fact') + ' d' + d + (state.cc ? '' : ' cc-off'); sub.style.animation = 'none'; void sub.offsetWidth; sub.style.animation = '';
    const subEl = $('.bsub', li); sub.innerHTML = '';
    sub.append(document.createTextNode(text)); if (subEl) { const s = document.createElement('small'); s.textContent = subEl.textContent; sub.append(s); }
    const nm = (eps[n - 1].querySelector('h3')?.textContent) || ''; chap.textContent = `Episode ${n} · ${nm}`; $('#pep').textContent = `Episode ${n} of ${eps.length} · ${nm}`;
    // evidence drawer
    const tag = $('.tag', li), ids = (li.dataset.src || '').split(',').filter(Boolean);
    if (tag || ids.length || $('.needs', li)) {
      evid.hidden = false; evid.innerHTML = `<div class="eh">${tag ? tag.outerHTML : ''}${$('.needs', li) ? '<span class="needs">source still needed</span>' : ''}${$('.cnote', li) ? `<span class="small muted">${$('.cnote', li).textContent.replace(/^\s*—\s*/, '')}</span>` : ''}</div>` +
        ids.map(id => srcmap[id] ? `<div class="src"><p><b>${srcmap[id].t.replace(/</g, '&lt;')}</b><br><span class="small muted">${srcmap[id].a.replace(/</g, '&lt;')} · ${srcmap[id].d}</span></p><p>${srcmap[id].lv} ${srcmap[id].rb} <a class="small" href="${srcmap[id].u}" target="_blank" rel="noopener">source record ↗</a></p></div>` : '').join('');
    } else evid.hidden = true;
    $$('.beat.now').forEach(x => x.classList.remove('now')); li.classList.add('now');
    eps.forEach((e, k) => e.classList.toggle('playing', k + 1 === n && state.started)); $$('.chapter').forEach((c, k) => c.classList.toggle('playing', k + 1 === n && state.started));
    const total = beatsOf(n).length; $('#pfill').style.width = ((i + 1) / total * 100) + '%';
    store.set('ktz:p:' + slug, { ep: n, i }); store.set('ktz:last', { slug, title, ep: n, name: stage.dataset.name });
    if (!reduce) { if (d >= 4 && Math.random() < .7) spawnEye(); const fl = $('#flash'); if (d === 5 && i % 3 === 0) { fl.classList.add('on'); setTimeout(() => fl.classList.remove('on'), 420); } }
    ambience(d);
  }

  // ---- playback engine ----
  const wait = (ms, tok, fn) => setTimeout(() => { if (tok === state.token && state.playing) fn(); }, ms);
  function next() { const total = beatsOf(state.ep).length; if (state.i + 1 < total) playBeat(state.ep, state.i + 1); else epEnd(); }
  function epEnd() {
    done.add(state.ep); store.set('ktz:done:' + slug, [...done]); eps[state.ep - 1].classList.add('done'); $$('.chapter')[state.ep - 1]?.classList.add('done');
    if (state.ep < eps.length) { const t = ++state.token; wait(1800, t, () => startEp(state.ep + 1)); }
    else { state.playing = false; state.token++; setPlayIcon(); ambience(1); sub.className = 'subline'; sub.textContent = 'The file is closed. Some stories do not close with it.'; chap.textContent = 'End'; evid.hidden = true; stage.dataset.d = 1; stage.style.setProperty('--dread', 1); store.set('ktz:p:' + slug, {}); $('.eps + .block, .block:last-of-type')?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); }
  }
  function playBeat(n, i) {
    state.ep = n; state.i = i; const tok = ++state.token; speechSynthesis?.cancel(); stopAudioEl();
    show(n, i); if (!state.playing) return;
    const li = beatsOf(n)[i], say = li.dataset.say || cleanText(li), d = +li.dataset.d || 1, words = say.split(/\s+/).length;
    const pause = (li.classList.contains('b-card') ? 500 : 500 + d * 260) / state.speed;
    const timer = () => wait(Math.max(2200, words * 400 / state.speed) + pause, tok, next);
    if (state.mode === 'tts' && 'speechSynthesis' in window && voices.length) {
      const u = new SpeechSynthesisUtterance(say); const v = pickVoice(); if (v) u.voice = v; u.lang = v?.lang || 'en-GB'; u.rate = state.speed * (d >= 4 ? .92 : .98); u.pitch = d >= 4 ? .8 : .9; u.volume = 1;
      let started = false; u.onstart = () => { started = true; }; u.onend = () => { if (tok === state.token && state.playing && started) wait(pause, tok, next); }; u.onerror = e => { if (tok === state.token && e.error !== 'interrupted' && e.error !== 'canceled') timer(); };
      speechSynthesis.speak(u); wait(3000, tok, () => { if (!started) { speechSynthesis.cancel(); timer(); } });
    } else timer();
  }
  // recorded narration (optional): content/audio/<slug>.json + content/audio/<slug>/epN.mp3
  let el = null;
  function stopAudioEl() { if (el) { el.pause(); el.onended = el.ontimeupdate = null; el = null; } }
  function startRecorded(n) {
    const c = acfg?.episodes?.[n]; if (!c) return false; stopAudioEl(); speechSynthesis?.cancel(); state.mode = 'file'; state.ep = n; const tok = ++state.token;
    el = new Audio(acfg.base + c.file); const total = beatsOf(n).length;
    const starts = c.beats?.length === total ? c.beats : null; let w = beatsOf(n).map(li => (li.dataset.say || '').split(/\s+/).length), sum = w.reduce((a, b) => a + b, 0), cum = 0; const est = w.map(x => { const r = cum / sum; cum += x; return r; });
    let cur = -1; el.ontimeupdate = () => { if (tok !== state.token) return; const t = el.currentTime, dur = el.duration || 1; let k = 0; for (let j = 0; j < total; j++) if ((starts ? starts[j] : est[j] * dur) <= t) k = j; if (k !== cur) { cur = k; state.i = k; show(n, k); } $('#pfill').style.width = (t / dur * 100) + '%'; };
    el.onended = () => { if (tok === state.token) epEnd(); }; el.playbackRate = state.speed; el.onerror = () => { state.mode = 'tts'; playBeat(n, state.i); };
    if (prog.ep === n && state.i) el.addEventListener('loadedmetadata', () => { }); show(n, 0); if (state.playing) el.play().catch(() => { state.mode = 'tts'; playBeat(n, 0); }); return true;
  }
  function startEp(n, i = 0) { state.started = true; if (acfg?.episodes?.[n]) { state.mode = 'file'; state.i = 0; if (startRecorded(n)) return; } state.mode = 'tts'; playBeat(n, i); }
  const PLAY = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>', PAUSE = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';
  const setPlayIcon = () => { $('#pplay').innerHTML = state.playing ? PAUSE : PLAY; };
  function toggle() {
    if (!state.started) return begin();
    state.playing = !state.playing; setPlayIcon();
    if (state.mode === 'file' && el) { state.playing ? el.play() : el.pause(); ambience(+stage.dataset.d || 1); return; }
    if (state.playing) playBeat(state.ep, state.i); else { state.token++; speechSynthesis?.cancel(); ambience(1); }
  }
  function begin(n, i) {
    initAudio(); if (ac?.state === 'suspended') ac.resume(); splash.hidden = true; live.hidden = false; player.hidden = false; state.playing = true; setPlayIcon(); window.scrollTo({ top: 0 });
    const q = +new URLSearchParams(location.search).get('ep'); const resume = !n && !q && prog.ep && prog.ep > 1 ? prog : null;
    const e0 = n || q || resume?.ep || 1; state.speed = +$('#pspeed').value; startEp(Math.min(e0, eps.length), i ?? (resume ? resume.i : 0));
  }
  $('#begin').addEventListener('click', () => begin());
  $('#pplay').addEventListener('click', toggle);
  const jump = (d) => { if (!state.started) return; if (state.mode === 'file' && el) { el.currentTime = Math.max(0, el.currentTime + d * 15); return; } const total = beatsOf(state.ep).length; playBeat(state.ep, Math.max(0, Math.min(total - 1, state.i + d * 2))); };
  $('#pback').addEventListener('click', () => jump(-1)); $('#pfwd').addEventListener('click', () => jump(1));
  $('#pprev').addEventListener('click', () => { state.started ? startEp(Math.max(1, state.ep - 1)) : begin(1); });
  $('#pnext').addEventListener('click', () => { state.started ? startEp(Math.min(eps.length, state.ep + 1)) : begin(2); });
  $('#pspeed').addEventListener('change', e => { state.speed = +e.target.value; if (el) el.playbackRate = state.speed; });
  $('#pcc').addEventListener('click', e => { state.cc = !state.cc; e.currentTarget.setAttribute('aria-pressed', state.cc); sub.classList.toggle('cc-off', !state.cc); });
  $('#pbar').addEventListener('click', e => { if (!state.started) return; const r = e.currentTarget.getBoundingClientRect(), f = (e.clientX - r.left) / r.width; if (state.mode === 'file' && el) el.currentTime = (el.duration || 0) * f; else playBeat(state.ep, Math.min(beatsOf(state.ep).length - 1, Math.floor(f * beatsOf(state.ep).length))); });
  $$('.ep-play').forEach(b => b.addEventListener('click', () => { if (!state.started) { begin(+b.dataset.n); } else { state.playing = true; setPlayIcon(); startEp(+b.dataset.n); } window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); }));
  $$('.bj').forEach(b => b.addEventListener('click', () => { const li = b.closest('.beat'), n = +b.closest('.ep').dataset.n, i = +li.dataset.i; if (!state.started) { begin(n, i); } else { state.playing = true; setPlayIcon(); state.mode = 'tts'; playBeat(n, i); } window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); }));
  document.addEventListener('keydown', e => { if (!state.started || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; if (e.key === ' ' ) { e.preventDefault(); toggle(); } if (e.key === 'ArrowRight') jump(1); if (e.key === 'ArrowLeft') jump(-1); });
  // eyes while the stage is open
  setInterval(() => { if (state.playing && +stage.dataset.d >= 4) spawnEye(); }, 4500);
  window.__ktz = { state, begin, show };
})();
