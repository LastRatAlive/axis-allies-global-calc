import http from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { Library, search } from './rules.js';
import { loadGuides } from './guides.js';
import { Store } from './store.js';
import { GameError } from './public/game.js';

const PORT = Number(process.env.PORT || 8080);
const RULES_DIR = process.env.RULES_DIR || path.join(import.meta.dirname, 'rules');
const GUIDES_DIR = process.env.GUIDES_DIR || path.join(import.meta.dirname, 'guides');
const DATA_DIR = process.env.DATA_DIR || path.join(import.meta.dirname, 'data');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };

const pub = path.join(import.meta.dirname, 'public');
const assets = new Map();
for (const f of await readdir(pub)) assets.set('/' + f, { body: await readFile(path.join(pub, f)), type: TYPES[path.extname(f)] });
assets.set('/', assets.get('/index.html'));

const library = new Library(RULES_DIR);
await library.refresh();
if (!library.docs.length) console.log(`No PDFs in ${RULES_DIR} yet. Add some and reload the page.`);

const store = new Store(DATA_DIR);
async function readBody(req) {
  let size = 0; const parts = [];
  for await (const c of req) { if ((size += c.length) > 20000) throw new GameError('That entry is too big.'); parts.push(c); }
  try { return JSON.parse(Buffer.concat(parts).toString()); } catch { throw new GameError('That entry isn’t valid.'); }
}

const server = http.createServer(async (req, res) => {
  const send = (code, body, type = 'application/json', cache = 'no-cache') => {
    res.writeHead(code, { 'content-type': type, 'cache-control': cache, 'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'self'; frame-ancestors 'none'" });
    res.end(req.method === 'HEAD' ? undefined : body);
  };
  try {
    if (req.method === 'POST' && req.url === '/api/game') {
      // Asking for JSON makes browsers refuse posts from other websites.
      if (!/^application\/json\b/.test(req.headers['content-type'] || '')) return send(415, '{"error":"JSON only"}');
      try { store.add(await readBody(req)); } catch (e) {
        if (!(e instanceof GameError)) throw e;
        return send(409, JSON.stringify({ error: e.message }));
      }
      return send(200, JSON.stringify(store.view()));
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, '{"error":"GET only"}');
    const url = URL.parse(req.url, 'http://localhost');
    if (!url) return send(400, '{"error":"Bad request"}');
    const asset = assets.get(url.pathname);
    if (asset) return send(200, asset.body, asset.type);
    if (url.pathname === '/healthz') return send(200, '{"ok":true}');
    if (url.pathname === '/api/docs') { await library.refresh(); return send(200, JSON.stringify(library.list())); }
    if (url.pathname === '/api/game') {
      const v = store.view();
      return send(200, JSON.stringify(url.searchParams.get('rev') === String(v.rev) ? { rev: v.rev, now: v.now } : v));
    }
    if (url.pathname === '/api/guides') return send(200, JSON.stringify(await loadGuides(GUIDES_DIR)));
    if (url.pathname === '/api/search') {
      return send(200, JSON.stringify(search(library.index, (url.searchParams.get('q') || '').slice(0, 200))));
    }
    const toc = /^\/api\/contents\/([a-z0-9-]+)$/.exec(url.pathname);
    const sections = toc && library.contents(toc[1]);
    if (sections) return send(200, JSON.stringify(sections));
    const m = /^\/api\/page\/([a-z0-9-]+)\/(\d{1,4})$/.exec(url.pathname);
    const img = m && library.page(m[1], Number(m[2]));
    if (img) return send(200, await img, 'image/jpeg', 'private, max-age=3600');
    send(404, '{"error":"Not found"}');
  } catch (e) { console.error(e); send(500, '{"error":"Server error"}'); }
});
server.listen(PORT, () => console.log(`Axis & Allies Global Calc & Rules is up on port ${PORT}`));
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { server.close(); server.closeAllConnections(); });
