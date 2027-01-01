// Admin panel on /secretspace. Changes are written to your GitHub repository with your own token, kept in this browser.
(() => {
  const box = document.getElementById('studio'), repo = box.dataset.repo, base = document.body.dataset.base || '';
  let token = localStorage.getItem('kz:token') || '', settings = {};
  const h = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const el = s => box.querySelector(s), say = t => { el('#msg').textContent = t; };
  const gh = async (url, opts = {}) => {
    const r = await fetch(`https://api.github.com/repos/${repo}${url}`, { cache: 'no-store', ...opts, headers: { Authorization: `Bearer ${token}` } });
    if (r.status === 404 && !opts.method) return null;
    if (!r.ok) throw new Error(`GitHub ${r.status}: ${(await r.json()).message}`);
    return r.json();
  };
  const b64 = bytes => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
  const text = s => b64(new TextEncoder().encode(s));
  const save = async (path, content, message) => {
    const old = await gh(`/contents/${path}`);
    await gh(`/contents/${path}`, { method: 'PUT', body: JSON.stringify({ message, content, sha: old?.sha }) });
  };
  const write = () => save('content/settings.json', text(JSON.stringify(settings, null, 1)), 'Update site settings');
  const options = (list, now) => list.map(n => `<option${n == now ? ' selected' : ''}>${n}</option>`).join('');

  box.innerHTML = `<h2>Studio</h2><input id="tok" type="password" placeholder="GitHub token" value="${h(token)}"><button id="go">Connect</button><p id="msg" role="status"></p><div id="panel"></div>`;

  async function connect() {
    try {
      token = el('#tok').value.trim();
      const info = await gh('');
      if (!info?.permissions?.push) throw new Error('This token cannot write to the repository.');
      localStorage.setItem('kz:token', token);
      const old = await gh('/contents/content/settings.json');
      settings = old ? JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(old.content.replace(/\n/g, '')), c => c.charCodeAt(0)))) : {};
      const list = await (await fetch(`${base}/data/watch.json`, { cache: 'no-store' })).json();
      const gb = info.size / 1048576, rank = x => { const i = (settings.order || []).indexOf(x.id); return i < 0 ? 99 : i; };
      list.forEach(x => { x.id = x.url.split('/').filter(Boolean).pop(); });
      el('#panel').innerHTML = `<h3>Storage</h3><progress max="10" value="${gb}"></progress><p>${gb.toFixed(2)} GB of 10 GB used. ${gb < 7 ? 'No new repository needed yet.' : 'Time to plan a second repository for audio.'}</p>
<h3>Grid, ratings, pictures, podcasts</h3><label>Cards per row <select id="cols">${options([2, 3, 4, 5], settings.columns || 3)}</select></label> <label>Regional language <input id="lang" value="${h(settings.regional || 'Marathi')}"></label>
<ol id="rows">${list.sort((a, b) => rank(a) - rank(b)).map(x => `<li data-id="${x.id}" data-name="${h(x.name)}"><img src="${h(x.img)}" alt=""><b>${h(x.name)}</b><button data-a="up">↑</button><button data-a="down">↓</button><label>☠ <select>${options([0, 1, 2, 3, 4, 5], settings.ratings?.[x.id] || 0)}</select></label><button data-a="img">Change picture</button><textarea rows="2" placeholder="Your podcast links, one per line: Title | https://…">${h((settings.podcasts?.[x.id] || []).map(p => `${p.title} | ${p.url}`).join('\n'))}</textarea></li>`).join('')}</ol><button id="save">Save changes</button><div id="pick"></div>
<h3>Add a story</h3><input id="name" placeholder="Name"><input id="hook" placeholder="One chilling line"><textarea id="tale" rows="8" placeholder="The story, with a blank line between paragraphs"></textarea><button id="add">Publish story</button>
<p><a href="https://github.com/${repo}/actions/workflows/research.yml">Start a full dossier</a> | <a href="https://github.com/${repo}/settings/secrets/actions/new">Add an API key</a></p>`;
      say('Connected.');
    } catch (e) { say(e.message); }
  }

  async function search(id, name) {
    say('Searching Wikimedia Commons…');
    const data = await (await fetch(`https://commons.wikimedia.org/w/api.php?origin=*&format=json&action=query&generator=search&gsrnamespace=6&gsrlimit=12&gsrsearch=${encodeURIComponent(`${name} filetype:bitmap`)}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=900`)).json();
    el('#pick').innerHTML = `<h3>Pictures for ${h(name)}</h3>` + (Object.values(data.query?.pages || {}).map(p => {
      const i = p.imageinfo[0], m = i.extmetadata, credit = `${(m.Artist?.value || 'Unknown').replace(/<[^>]+>/g, '')} · ${m.LicenseShortName?.value || ''}`;
      return `<button data-pick="${id}" data-src="${h(i.thumburl)}" data-page="${h(i.descriptionurl)}" data-credit="${h(credit)}"><img src="${h(i.thumburl)}" alt=""><span>${h(credit)}</span></button>`;
    }).join('') || '<p>Nothing found.</p>');
    el('#pick').scrollIntoView(); say('Tap a picture to use it.');
  }

  box.addEventListener('click', async ev => {
    const b = ev.target.closest('button');
    if (!b) return;
    const li = b.closest('li');
    try {
      if (b.id === 'go') await connect();
      else if (b.dataset.a === 'up') li.previousElementSibling?.before(li);
      else if (b.dataset.a === 'down') li.nextElementSibling?.after(li);
      else if (b.dataset.a === 'img') await search(li.dataset.id, li.dataset.name);
      else if (b.dataset.pick) {
        say('Saving picture…');
        const id = b.dataset.pick, bytes = new Uint8Array(await (await fetch(b.dataset.src)).arrayBuffer());
        const file = `${id}-${Date.now()}.${b.dataset.src.split('?')[0].split('.').pop().toLowerCase()}`;
        await save(`content/custom/${file}`, b64(bytes), `New picture for ${id}`);
        (settings.images ||= {})[id] = { file, credit: b.dataset.credit, source: b.dataset.page };
        await write(); say('Picture saved. The site updates in a few minutes.');
      } else if (b.id === 'save') {
        const rows = [...box.querySelectorAll('#rows li')];
        settings.order = rows.map(l => l.dataset.id);
        settings.columns = +el('#cols').value;
        settings.regional = el('#lang').value.trim();
        settings.ratings = Object.fromEntries(rows.map(l => [l.dataset.id, +l.querySelector('select').value]));
        settings.podcasts = Object.fromEntries(rows.map(l => [l.dataset.id, l.querySelector('textarea').value.split('\n').map(s => s.split('|').map(t => t.trim())).filter(([t, u]) => t && /^https:\/\//.test(u)).map(([title, url]) => ({ title, url }))]));
        await write(); say('Saved. The site updates in a few minutes.');
      } else if (b.id === 'add') {
        const name = el('#name').value.trim(), story = el('#tale').value.trim();
        if (!name || !story) throw new Error('A name and a story are needed.');
        await save(`content/tales/${new Date().toISOString().slice(0, 10)}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.txt`, text(`${name}\n${el('#hook').value.trim()}\n\n${story}\n`), `Add story: ${name}`);
        say('Sent. It appears once its voice is recorded.');
      }
    } catch (e) { say(e.message); }
  });
  if (token) connect();
})();
