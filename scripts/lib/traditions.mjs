// Matches an entity's tradition text against content/traditions.json and merges the matching research profiles.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../../src/lib/schema.mjs';

export function profileFor(traditionText, file = path.join(ROOT, 'content/traditions.json')) {
  const empty = { keys: [], wikisource_langs: [], native_langs: [], ia_collections: [], libraries: [], text_leads: [], cautions: [] };
  if (!fs.existsSync(file) || !traditionText) return empty;
  const t = String(traditionText).toLowerCase();
  const hits = JSON.parse(fs.readFileSync(file, 'utf8')).profiles.filter(p => p.keywords.some(k => t.includes(k)));
  const u = k => [...new Set(hits.flatMap(h => h[k] || []))];
  return { keys: hits.map(h => h.key), wikisource_langs: u('wikisource_langs'), native_langs: u('native_langs'), ia_collections: u('ia_collections'), libraries: hits.flatMap(h => h.libraries || []), text_leads: u('text_leads'), cautions: hits.map(h => h.caution).filter(Boolean) };
}
