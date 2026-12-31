// New stories you upload: content/tales/2027-01-05-name.txt (line 1 title, line 2 hook, blank line between paragraphs).
import fs from 'node:fs';
import path from 'node:path';
export function loadTales(root) {
  const dir = path.join(root, 'content/tales');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(f => f.endsWith('.txt') && !f.startsWith('_')).sort().reverse().map(f => {
    const [head, ...paras] = fs.readFileSync(path.join(dir, f), 'utf8').replace(/\r/g, '').trim().split(/\n\s*\n/);
    const [title, hook = ''] = head.split('\n');
    return { slug: f.slice(0, -4).toLowerCase().replace(/[^a-z0-9]+/g, '-'), title, hook, paras };
  });
}
