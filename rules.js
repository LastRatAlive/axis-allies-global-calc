// Turns rulebook PDFs into searchable passages. Uses poppler's pdftotext, pdfinfo and pdftoppm.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const run = promisify(execFile);
const MAX_WORDS = 170;

// What players say -> what the rulebook says.
const SYNONYMS = {
  aa: ['aaa', 'antiaircraft'], antiair: ['aaa', 'antiaircraft'], flak: ['aaa', 'antiaircraft'],
  sub: ['submarine'], bb: ['battleship'], dd: ['destroyer'], cv: ['carrier'], ca: ['cruiser'],
  tac: ['tactical'], strat: ['strategic'], mech: ['mechanized'], armor: ['tank'], armour: ['tank'],
  factory: ['complex'], ic: ['complex'], airbase: ['base'], airfield: ['base'], port: ['naval'],
  sbr: ['raid'], bombard: ['bombardment'], shore: ['offshore', 'bombardment'], dow: ['declaring'],
  no: ['objective'], money: ['ipc'], russia: ['soviet'], ussr: ['soviet'], uk: ['kingdom'],
  usa: ['states'], anzac: ['australia'], sz: ['zone'], plane: ['air', 'fighter'],
  intercept: ['interceptor'], retreat: ['withdraw'],
};
const STOP = new Set(('a an the of to in on at is are be by or and for if it its as with that this can do does i my we ' +
  'you your what when how where which who will from have has').split(' '));

export const stem = w => {
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.length > 4 && /(ch|sh|ss|x)es$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
};
const words = s => s.toLowerCase().replace(/[’']/g, '').match(/[a-z0-9]+/g) || [];
export const tokenize = s => words(s).map(stem);

function isHeading(line) {
  if (line === 'Unit Characteristics') return false; // repeated under every unit; keep the unit's name
  if (line.length > 80 || line.length < 4 || !/^[A-Z]/.test(line) || /[.,;:]$/.test(line)) return false;
  const w = line.split(/\s+/);
  if (/_|: \d/.test(line) || /\b(the United|the|of|and)$/.test(line) || w.some(x => x.length > 24)) return false;
  if (w.length > 11 || /\d$/.test(line)) return false;
  const big = w.filter(x => x.replace(/\W/g, '').length > 3);
  return big.length > 0 && big.every(x => /^\W*[A-Z0-9]/.test(x));
}

const isChapter = h => h === h.toUpperCase() && /[A-Z]{4}/.test(h) && !/^(ANZAC|USSR)$/.test(h);

// pages: array of page texts. Returns passages {page, chapter, heading, text}.
// Chapters are the all-capitals banners, such as ORDER OF PLAY or GLOBAL RULES.
export function toPassages(pages) {
  const out = [];
  let heading = '', chapter = '';
  pages.forEach((raw, i) => {
    let buf = [];
    const flush = () => {
      const text = buf.join('\n').trim();
      if (words(text).length >= 6) out.push({ page: i + 1, chapter, heading, text });
      buf = [];
    };
    for (const block of raw.replace(/\u00ad/g, '').split(/\n\s*\n/)) {
      const lines = block.replace(/^(Step \d[^\n]*\([^)\n]*)\n([^)\n]*\))/gm, '$1 $2').split('\n').map(l => l.trim()).filter(l => l && !/^\d{1,3}$/.test(l));
      if (!lines.length) continue;
      // Page banners sit above the real title, so the last heading in a run wins.
      while (lines.length && (/\(CONTINUED\)$/i.test(lines[0]) || isHeading(lines[0]))) {
        const h = lines.shift();
        if (/\(CONTINUED\)$/i.test(h) || h === chapter) continue; // the same banner on a later page
        flush(); heading = h;
        if (isChapter(h)) chapter = h;
      }
      if (!lines.length) continue;
      let para = '';
      for (const l of lines) {
        if (/^(Step \d|Condition [A-Z])/.test(l) && isHeading(l)) {
          if (para) buf.push(para);
          para = ''; flush(); heading = l; continue;
        }
        const fresh = /^[•●–]|^(Q|A)\.\s|^(Cost|Attack|Defense|Move):/.test(l);
        if (fresh && para) { buf.push(para); para = l; }
        else para = para ? (/[a-z]-$/.test(para) ? para + l : `${para} ${l}`) : l;
        if (words(buf.join(' ')).length + words(para).length > MAX_WORDS && /[.!?)]$/.test(l)) {
          buf.push(para); para = ''; flush();
        }
      }
      if (para) buf.push(para);
    }
    flush();
  });
  return out;
}

// Groups a book's passages into readable sections and stamps each passage with its section number.
export function toSections(passages) {
  const toc = passages.find(p => p.chapter === 'TABLE OF CONTENTS')?.page ?? 0;
  const out = [];
  let cur = null;
  for (const p of passages) {
    p.global = p.chapter === 'GLOBAL RULES';
    if (!cur || cur.heading !== p.heading || cur.chapter !== p.chapter) {
      cur = { chapter: p.chapter, heading: p.heading, page: p.page, global: p.global, parts: [] };
      out.push(cur);
    }
    cur.parts.push(p);
  }
  // Leave out the credits page and stray captions; they stay searchable.
  const kept = out.filter(s => s.page > toc && s.heading && words(s.parts.map(p => p.text).join(' ')).length >= 20);
  return kept.map((s, i) => {
    for (const p of s.parts) p.section = i;
    return { chapter: s.chapter, heading: s.heading, page: s.page, global: s.global,
             parts: s.parts.map(p => ({ page: p.page, text: p.text })) };
  });
}

export function buildIndex(passages) {
  const df = new Map();
  let sum = 0;
  const docs = passages.map(p => {
    const tf = new Map(), toks = tokenize(p.text), head = new Set(tokenize(p.heading));
    for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
    for (const t of new Set([...tf.keys(), ...head])) df.set(t, (df.get(t) || 0) + 1);
    sum += toks.length;
    return { p, tf, head, len: toks.length, flat: ` ${toks.join(' ')} ` };
  });
  return { docs, df, avg: sum / (docs.length || 1) };
}

export function search(index, query, limit = 25) {
  const typed = words(query).slice(0, 12);
  let terms = typed.filter(w => !STOP.has(w) && !(w === 'no' && typed.length > 1));
  if (!terms.length) terms = typed;
  if (!terms.length) return { terms: [], results: [] };
  const vocab = [...index.df.keys()];
  const groups = terms.map((w, i) => {
    const m = new Map([[stem(w), 1]]);
    for (const s of SYNONYMS[w] || SYNONYMS[stem(w)] || []) m.set(stem(s), 0.8);
    // The last word may still be being typed, so match it as a prefix.
    if (w.length >= 3 && i === terms.length - 1) for (const v of vocab) if (v.startsWith(w) && !m.has(v)) m.set(v, 0.7);
    return m;
  });
  const N = index.docs.length, phrase = ` ${terms.map(stem).join(' ')} `;
  const scored = [];
  for (const d of index.docs) {
    let score = 0, matched = 0;
    for (const g of groups) {
      let best = 0;
      for (const [t, w] of g) {
        const tf = d.tf.get(t) || 0, inHead = d.head.has(t);
        if (!tf && !inHead) continue;
        const idf = Math.log(1 + (N - index.df.get(t) + 0.5) / (index.df.get(t) + 0.5));
        best = Math.max(best, w * idf * (tf * 2.2 / (tf + 1.2 * (0.25 + 0.75 * d.len / index.avg)) + (inHead ? 1.6 : 0)));
      }
      if (best) matched++;
      score += best;
    }
    if (!matched) continue;
    score *= (matched / groups.length) ** 2;
    if (groups.length > 1 && d.flat.includes(phrase)) score *= 1.5;
    scored.push({ score, p: d.p, d, all: matched === groups.length });
  }
  scored.sort((x, y) => y.score - x.score);
  const top = scored[0]?.score || 0, cut = top * 0.2;
  // Global rules replace their counterparts in each book, so good Global matches lead.
  const leads = s => s.p.global && s.all && s.score >= top * 0.45;
  const ranked = [...scored.filter(leads), ...scored.filter(s => !leads(s))].filter(s => s.score >= cut);
  // Both books print many of the same rules: show each once and point to the other copy.
  const unique = [];
  for (const s of ranked) {
    const twin = unique.find(u => u.p.doc !== s.p.doc && sameText(u.d, s.d));
    if (twin) twin.also.push({ doc: s.p.doc, title: s.p.title, page: s.p.page });
    else if (unique.length < limit) unique.push({ ...s, also: [] });
  }
  return { terms: [...new Set(groups.flatMap(g => [...g.keys()]))],
           results: unique.map(s => ({ ...s.p, also: s.also })) };
}

function sameText(a, b) {
  let shared = 0;
  for (const t of a.tf.keys()) if (b.tf.has(t)) shared++;
  return shared / (a.tf.size + b.tf.size - shared) > 0.8;
}

const slug = f => f.replace(/\.pdf$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'doc';
const title = f => f.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();

export class Library {
  constructor(dir) { this.dir = dir; this.docs = []; this.index = buildIndex([]); this.sig = null; this.images = new Map(); }

  // Re-reads the folder when its files changed, so PDFs can be added without a restart.
  refresh() { return this.busy ??= this.#scan().finally(() => { this.busy = null; }); }

  async #scan() {
    let names = [];
    try { names = (await readdir(this.dir)).filter(f => /\.pdf$/i.test(f) && !f.startsWith('.')).sort(); }
    catch (e) { if (e.code !== 'ENOENT') console.error(`Cannot read ${this.dir}: ${e.message}`); }
    const files = await Promise.all(names.map(async f => { const s = await stat(path.join(this.dir, f)); return { f, key: `${f}:${s.size}:${s.mtimeMs}` }; }));
    const sig = files.map(x => x.key).join('|');
    if (sig === this.sig) return;
    const docs = [], ids = new Set();
    for (const { f, key } of files) {
      const old = this.docs.find(d => d.key === key);
      let id = slug(f); while (ids.has(id)) id += '-2'; ids.add(id);
      if (old && !old.error) { docs.push({ ...old, id }); continue; }
      const file = path.join(this.dir, f), doc = { id, key, file, title: title(f), pages: 0, passages: [], sections: [] };
      try {
        const info = await run('pdfinfo', [file]);
        doc.pages = Number(/^Pages:\s+(\d+)/m.exec(info.stdout)?.[1] || 0);
        const { stdout } = await run('pdftotext', ['-enc', 'UTF-8', file, '-'], { maxBuffer: 64 << 20 });
        doc.passages = toPassages(stdout.split('\f'));
        doc.sections = toSections(doc.passages);
        console.log(`Indexed ${f}: ${doc.pages} pages, ${doc.passages.length} passages`);
      } catch (e) { doc.error = 'Could not read this PDF'; console.error(`${f}: ${e.message}`); }
      docs.push(doc);
    }
    this.images.clear();
    this.docs = docs;
    this.index = buildIndex(docs.flatMap(d => d.passages.map(p => ({ ...p, doc: d.id, title: d.title }))));
    this.sig = sig;
  }

  list() { return this.docs.map(d => ({ id: d.id, title: d.title, pages: d.pages, searchable: d.passages.length > 0, error: d.error })); }

  contents(id) { return this.docs.find(d => d.id === id)?.sections ?? null; }

  // JPEG of one page. The 60 most recent stay in memory.
  page(id, n) {
    const doc = this.docs.find(d => d.id === id);
    if (!doc || !Number.isInteger(n) || n < 1 || n > doc.pages) return null;
    const key = `${id}/${n}`;
    let img = this.images.get(key);
    if (!img) img = this.#render(doc.file, n).catch(e => { this.images.delete(key); throw e; });
    this.images.delete(key); this.images.set(key, img);
    if (this.images.size > 60) this.images.delete(this.images.keys().next().value);
    return img;
  }

  async #render(file, n) {
    const tmp = await mkdtemp(path.join(tmpdir(), 'page-'));
    try {
      await run('pdftoppm', ['-jpeg', '-r', '150', '-f', String(n), '-l', String(n), '-singlefile', file, path.join(tmp, 'p')]);
      return await readFile(path.join(tmp, 'p.jpg'));
    } finally { await rm(tmp, { recursive: true, force: true }); }
  }
}
