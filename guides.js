// Strategy guides: small text files, parsed into blocks that the page can draw safely.
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const INLINE = /\*\*(.+?)\*\*|\[\[([A-Za-z]+) (\d{1,3})\]\]|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;

export function inline(text) {
  const out = []; let at = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > at) out.push(text.slice(at, m.index));
    out.push(m[1] ? { b: m[1] } : m[2] ? { book: m[2], page: Number(m[3]) } : { text: m[4], href: m[5] });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

export function parseGuide(id, source) {
  const g = { id, title: id, sub: '', blocks: [] };
  let para = null, started = false;
  for (const line of source.split(/\r?\n/).map(l => l.trim())) {
    const last = g.blocks.at(-1);
    if (!line) { para = null; continue; }
    if (line.startsWith('# ')) { g.title = line.slice(2); continue; }
    if (line.startsWith('## ')) { g.blocks.push({ type: 'h', text: line.slice(3) }); started = true; para = null; }
    else if (/^-{3,}$/.test(line)) { g.blocks.push({ type: 'cut' }); started = true; para = null; }
    else if (/^[-*] /.test(line)) {
      if (last?.type === 'ul') last.items.push(inline(line.slice(2))); else g.blocks.push({ type: 'ul', items: [inline(line.slice(2))] });
      started = true; para = null;
    } else if (!started) g.sub = g.sub ? `${g.sub} ${line}` : line;
    else if (para) { para.raw += ' ' + line; para.spans = inline(para.raw); }
    else { para = { type: 'p', raw: line, spans: inline(line) }; g.blocks.push(para); }
  }
  for (const b of g.blocks) delete b.raw;
  return g;
}

// Read on every request: the files are tiny, and edits show up on reload.
export async function loadGuides(dir) {
  let names;
  try { names = (await readdir(dir)).filter(n => /^[\w-]+\.(md|txt)$/.test(n)).sort(); } catch { return []; }
  const all = await Promise.all(names.map(async n => {
    try { return parseGuide(n.replace(/^\d+-/, '').replace(/\.\w+$/, '').toLowerCase(), await readFile(path.join(dir, n), 'utf8')); }
    catch (e) { console.error(`Could not read guide ${n}: ${e.message}`); return null; }
  }));
  return all.filter(Boolean);
}
