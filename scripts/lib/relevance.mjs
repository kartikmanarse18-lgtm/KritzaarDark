// Relevance helpers shared by the research engine and the image fetcher.
// Everything here is pure (no network) so it can be unit-tested against recorded real runs.

/** lower-case, strip diacritics, keep letters/digits only (any script), single spaces */
export const norm = s => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Normalised spellings of the entity (name, aliases, and each without a leading "the"). */
export function nameVariants(name, aliases = []) {
  const out = new Set();
  for (const raw of [name, ...aliases]) {
    const n = norm(raw); if (!n) continue;
    out.add(n); out.add(n.replace(/^(the|a|an|la|le|el|al) /, ''));
  }
  return [...out].filter(v => v.length >= 3);
}

/** Whole-word / whole-phrase mention of any variant inside text. */
export function mentions(text, variants) {
  const t = ` ${norm(text)} `;
  return variants.some(v => t.includes(` ${v} `));
}

/** True when a title IS the entity (exact variant, ignoring a trailing "(disambiguation)"-style suffix). */
export const titleIs = (title, variants) => variants.includes(norm(String(title).replace(/\(.*?\)/g, '')));

/**
 * Split candidate records into strong (name appears in the title) and weak (only matched elsewhere,
 * e.g. full-text hits). Weak ones are capped so a draft is never buried in noise.
 */
export function rank(items, variants, titleOf = x => x.title, weakCap = 5) {
  const strong = [], weak = [];
  for (const it of items || []) (mentions(titleOf(it), variants) ? strong : weak).push(it);
  return { strong, weak: weak.slice(0, weakCap), droppedWeak: Math.max(0, weak.length - weakCap) };
}

/** Pick the Wikipedia search hit that is really about the entity; null if none is convincing. */
export function pickWikipediaHit(hits, variants) {
  const hs = hits || [];
  const exact = hs.find(h => titleIs(h.title, variants));
  if (exact) return exact;
  // otherwise the TITLE must mention the entity; a snippet mention alone is how "Alû" beat "Lamashtu"
  return hs.find(h => mentions(h.title, variants)) || null;
}

/** A page summary is acceptable only if it is not a disambiguation and is about the entity. */
export function summaryIsAbout(sum, variants) {
  if (!sum || sum.type === 'disambiguation') return false;
  return titleIs(sum.title, variants) || mentions(sum.title, variants) || mentions((sum.extract || '').slice(0, 400), variants);
}

/** Keep only the Wikidata entities that ARE the entity (label or alias equals a variant). */
const WD_DENY = /\b(fictional|video game|dungeons|role[- ]playing|film|movie|album|song|band|novel|comic|software|taxon|species|genus|museum|plaque|fragment|tablet|surname|given name|disambiguation|company|brand|character from)\b/i;
export function wikidataMatches(entities, variants) {
  return (entities || []).filter(e => {
    if (WD_DENY.test(e.description || '')) return false;
    const spellings = [e.label, ...(e.aliases || []).map(a => a.name)].map(norm);
    return spellings.some(s => variants.includes(s) || variants.includes(s.replace(/^(the|a|an|la|le|el|al) /, '')));
  });
}

const ALIAS_JUNK = /\b(plaque|fragment|tablet|tablette|file|category|disambiguation|list of|museum|exhibition|inv|ao)\b|[()\[\]{}:\/\\@#]|\d/i;
/** Plausible alternative NAMES only (no museum objects, no sentences, no catalogue numbers). */
export function cleanAliases(candidates, primaryName, cap = 25) {
  const seen = new Set([norm(primaryName)]); const out = [];
  for (const c of candidates) {
    const n = String(c.name || '').trim(); const k = norm(n);
    if (!k || seen.has(k) || n.length > 36 || n.split(/\s+/).length > 4 || ALIAS_JUNK.test(n)) continue;
    seen.add(k); out.push(c); if (out.length >= cap) break;
  }
  return out;
}

/** Library of Congress returns protocol-relative and relative URLs; make them absolute. */
export function absUrl(u, base = 'https://www.loc.gov') {
  if (!u) return u; if (u.startsWith('//')) return 'https:' + u; if (u.startsWith('/')) return base + u; return u;
}

// ---------------- images ----------------
export const IMG_DENY = /\b(cosplay\w*|comic[- ]?con|keep calm|meme|logo|icon|flag|map|stamp|coa|poster|screenshot|album|cover|fan ?art|costume|convention|festival|signage|billboard|cat|dog|bird|insect|dragonfl\w*|beetle|butterfl\w*|species|plant|flower|fish|moth|spider)\b/i;
const IMG_CONTEXT = /\b(folklore|myth\w*|legend\w*|ghost\w*|spirit\w*|demon\w*|deity|deities|god|goddess|monster\w*|supernatural|haunt\w*|statue|statuette|relief|amulet|talisman|plaque|bronze|sculpture|figurine|manuscript|woodcut|engraving|illustration|painting|drawing|artwork|etching|exorcis\w*|ritual|folk ?tale\w*|mask|effigy|grimoire|codex)\b/i;

/**
 * Decide whether a Wikimedia Commons file is plausibly a picture OF this entity.
 * Requires: every significant name token present, a folklore/art context word, and no denylisted theme.
 */
export function imageIsRelevant({ title = '', description = '', categories = '' }, name, aliases = []) {
  const variants = nameVariants(name, aliases);
  const bag = `${title} ${description} ${categories}`;
  if (IMG_DENY.test(title) || IMG_DENY.test(categories)) return false;
  const nameHit = variants.some(v => { const toks = v.split(' ').filter(t => t.length > 2); return toks.length && toks.every(t => ` ${norm(title + ' ' + description + ' ' + categories)} `.includes(` ${t} `)); });
  if (!nameHit) return false;
  return IMG_CONTEXT.test(bag);
}

// ---------- homonyms ----------
// Some entity names are also ordinary words ("penanggalan" = "dating/calendar" in Indonesian). For scholarly
// indexes, a title that merely contains the name is not enough: prefer titles that also carry folklore context.
export const FOLK_CTX = /\b(folklore|folk|myth\w*|legend\w*|ghost\w*|spirit\w*|demon\w*|vampir\w*|monster\w*|supernatural|witch\w*|haunt\w*|revenant|undead|beliefs?|superstition\w*|occult|magic|hantu|mitos|legenda|cerita rakyat|roh|jin|setan|folkloric|exorcis\w*|apparition\w*|banshee|goddess|deity)\b/i;
export function rankContext(items, variants, titleOf = x => x.title, weakCap = 5) {
  const named = (items || []).filter(it => mentions(titleOf(it), variants));
  const withCtx = named.filter(it => FOLK_CTX.test(titleOf(it)));
  // if any title carries folklore context, the name-only ones are probably homonyms: demote them
  const strong = withCtx.length ? withCtx : named.slice(0, 3);
  const weak = (withCtx.length ? named.filter(it => !withCtx.includes(it)) : named.slice(3)).slice(0, weakCap);
  return { strong, weak, droppedWeak: Math.max(0, named.length - strong.length - weak.length) };
}
