import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { inline, parseGuide, loadGuides } from '../guides.js';

test('inline marks: bold, rulebook pages and web links only', () => {
  assert.deepEqual(inline('a **b** [[Europe 37]] [c](https://x.org/y)'), ['a ', { b: 'b' }, ' ', { book: 'Europe', page: 37 }, ' ', { text: 'c', href: 'https://x.org/y' }]);
  assert.deepEqual(inline('[x](javascript:alert(1)) <b>'), ['[x](javascript:alert(1)) <b>']);
});
test('blocks: title, subtitle, headings, bullets, wrapped paragraphs and the divider', () => {
  const g = parseGuide('x', '# T\nSub\n\n## H\n- one\n- two\n\npara\nmore\n\n---\n\n## P\nz');
  assert.equal(g.title, 'T'); assert.equal(g.sub, 'Sub');
  assert.deepEqual(g.blocks.map(b => b.type), ['h', 'ul', 'p', 'cut', 'h', 'p']);
  assert.deepEqual(g.blocks[2].spans, ['para more']);
});
test('all nine powers have a guide with rules, advice, sources and valid page numbers', async () => {
  const all = await loadGuides(path.join(import.meta.dirname, '..', 'guides'));
  assert.deepEqual(all.map(g => g.id), ['fundamentals', 'germany', 'soviet-union', 'japan', 'united-states', 'china', 'united-kingdom', 'italy', 'anzac', 'france']);
  for (const g of all) {
    assert.equal(g.blocks.filter(b => b.type === 'cut').length, 1, g.id);
    assert.equal(g.blocks.findLast(b => b.type === 'h').text, 'Sources', g.id);
    const text = g.blocks.flatMap(b => b.items?.flat() || b.spans || [b.text || '']).map(s => s.b || s.text || s);
    assert.ok(!text.some(t => /\*\*|\[\[|\{\{/.test(t)), `${g.id} has unparsed marks`);
    const pages = g.blocks.flatMap(b => b.items?.flat() || b.spans || []).filter(s => s.page);
    assert.ok(pages.length, g.id);
    for (const p of pages) assert.ok(['Europe', 'Pacific'].includes(p.book) && p.page >= 1 && p.page <= 44, `${g.id} ${p.book} ${p.page}`);
  }
});
test('a missing folder gives no guides', async () => assert.deepEqual(await loadGuides('/nonexistent-guides'), []));
