// Turns an entity dossier + its telling into a narrated, 8-episode "listen" experience.
// Nothing here is invented: episodes 2-8 are the dossier's own tagged claims, spoken with an honest lead-in
// that says whether a line is documented, historical, folklore, an encounter, modern, fiction or disputed.
import { TAGS } from './schema.mjs';
export const LEAD = {
  documented: 'This part is documented.', 'historical-text': 'The old texts say:', folklore: 'The folklore says:', encounter: 'Witnesses reported:',
  modern: 'In modern times:', fiction: 'In fiction:', disputed: 'This is disputed.'
};
const K = t => TAGS[t]?.key || t;
const DREAD_BASE = { 2: 2, 3: 3, 4: 3, 5: 4, 6: 2, 7: 3, 8: 1 };
export const EPISODES = [
  { n: 1, key: 'telling', title: 'The Telling', kicker: 'Listen. Then learn what was real.' },
  { n: 2, key: 'origins', title: 'Where It Came From', kicker: 'Names, origins and the oldest records.', secs: ['etymology', 'origin', 'history'], timeline: true },
  { n: 3, key: 'appearance', title: 'What It Looks Like', kicker: 'Faces, signs, smells and sounds.', secs: ['identity', 'appearance', 'manifestations'] },
  { n: 4, key: 'behaviour', title: 'What It Does', kicker: 'Habits, powers, victims, and what is said to stop it.', secs: ['nature', 'behaviour', 'powers', 'victims', 'habitat', 'weaknesses', 'protection', 'rituals'] },
  { n: 5, key: 'sightings', title: 'Those Who Met It', kicker: 'Reported encounters and the cases on file.', secs: ['encounters', 'famous-cases'], cases: true },
  { n: 6, key: 'versions', title: 'Every Version', kicker: 'Where the legend changes, and who changed it.', secs: ['variations', 'geography', 'religious-context'], versions: true },
  { n: 7, key: 'kin', title: 'Its Kin, and Its Afterlife', kicker: 'Related beings, and what fiction made of it.', secs: ['related-entities', 'modern-culture'], rel: true },
  { n: 8, key: 'evidence', title: 'The Evidence and the Truth', kicker: 'What survives on paper. What does not.', secs: ['literature', 'historical-records', 'academic-research'], leads: true }
];
const words = s => s.trim().split(/\s+/).length;

export function buildEpisodes(e, { sections, cases, entityBySlug, stubBy, srcLabel }) {
  const eps = [];
  const claimBeat = (c, d) => ({ say: `${LEAD[c.tag] || ''} ${c.text}`.trim(), text: c.text, tag: c.tag, src: c.src || [], need: !!c.needs_source, d: Math.min(5, d + (c.tag === 'encounter' ? 1 : 0)) });
  const card = (title, kicker, d = 1) => ({ say: `${title}. ${kicker}`, text: title, sub: kicker, card: true, d });
  for (const def of EPISODES) {
    const base = DREAD_BASE[def.n]; const beats = [];
    if (def.n === 1) {
      const st = e.story;
      if (st) {
        beats.push({ say: st.title, text: st.title, sub: st.subtitle, card: true, d: 1 });
        beats.push({ say: st.intro_note, text: st.intro_note, note: true, d: 1 });
        st.paragraphs.forEach(([t, d]) => beats.push({ say: t, text: t, d, story: true }));
        beats.push({ say: 'The telling ends here. Now: what in it was real?', text: 'The telling ends here. Now — what in it was real?', card: true, d: 1 });
        st.anchors.forEach(([code, text, src, note]) => { const tag = K(code); beats.push({ say: `${LEAD[tag] || ''} ${text}`.trim(), text, tag, src: src || [], need: !src?.length && tag !== 'fiction', note: note || undefined, d: 1 }); });
      }
    } else {
      beats.push(card(`Episode ${def.n}. ${def.title}`, def.kicker, 1));
      if (def.timeline) for (const o of e.origin_timeline) {
        if (!o.claims.length) continue;
        beats.push({ say: `Era: ${o.era}.`, text: `Era — ${o.era}`, era: true, d: base });
        o.claims.forEach(c => beats.push(claimBeat(c, base)));
      }
      for (const k of def.secs || []) {
        const sec = sections[k]; if (!sec) continue;
        if (sec.intro) beats.push({ say: sec.intro, text: sec.intro, note: true, d: base });
        sec.claims.forEach(c => beats.push(claimBeat(c, base)));
        if (sec.gap) beats.push({ say: `There is a gap in the record. ${sec.gap}`, text: `Gap in the record. ${sec.gap}`, gap: true, d: base });
      }
      if (def.cases) for (const c of cases.filter(c => c.entities.includes(e.slug))) {
        beats.push({ say: `Case file: ${c.title}. ${c.summary}`, text: `Case file — ${c.title}. ${c.summary}`, tag: 'encounter', src: c.source_ids.slice(0, 3), href: `/cases/${c.slug}/`, hlabel: 'Open the case file', d: base + 1 });
        (c.explanations || []).slice(0, 2).forEach(x => beats.push({ say: `One explanation: ${x.label}. ${x.argument}`, text: `One explanation — ${x.label}. ${x.argument}`, tag: 'disputed', src: x.src || [], d: base }));
      }
      if (def.versions) for (const v of e.versions) beats.push({ say: `A version: ${v.label}, from ${v.era}. ${v.summary}`, text: `${v.label} (${v.era}). ${v.summary}`, tag: 'folklore', src: v.src || [], d: base });
      if (def.rel) for (const r of e.relationships) {
        const nm = entityBySlug[r.to]?.name || stubBy[r.to]?.name || r.to;
        beats.push({ say: `Related: ${nm}. ${r.note || ''}`, text: `Related — ${nm}. ${r.note || ''}`, d: base, href: entityBySlug[r.to]?.story ? `/entity/${r.to}/listen/` : entityBySlug[r.to] ? `/entity/${r.to}/` : undefined, hlabel: entityBySlug[r.to]?.story ? 'Listen to its telling' : 'Open the dossier' });
      }
      if (def.leads) {
        beats.push({ say: 'What the archive has not yet found or confirmed:', text: 'Open research leads', era: true, d: base });
        e.leads.forEach(l => beats.push({ say: l.text, text: l.text, d: base, gap: true }));
        beats.push({ say: `This dossier is currently marked: ${e.verification.status === 'verified' ? 'verified' : 'editorial draft. It has not yet been verified by a human editor.'}`, text: `Status: ${e.verification.status === 'verified' ? 'Verified' : 'Editorial draft — awaiting human verification.'}`, card: true, d: 1 });
      }
    }
    const w = beats.reduce((a, b) => a + words(b.say), 0);
    eps.push({ ...def, beats, words: w, minutes: Math.max(1, Math.round(w / 150)) });
  }
  return eps;
}
