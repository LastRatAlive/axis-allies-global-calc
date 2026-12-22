import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toPassages, toSections, buildIndex, search } from '../rules.js';

const pages = [
  'Harbor Units\nHarbor units move and fight only at sea unless noted.\n\nSubmarines\nCost: 6\nAttack: 2\n\nA submarine may dive before the dice are rolled, unless an enemy destroyer is there.\n\n28',
  'more about diving, which carries on from the page before this one.\n\nIndustrial Complexes\nA complex builds new units for the player who owns it at the start.',
];
const idx = buildIndex(toPassages(pages));

test('splits on headings, drops page numbers and carries headings across pages', () => {
  const p = toPassages(pages);
  assert.deepEqual(p.map(x => [x.page, x.heading]), [[1, 'Harbor Units'], [1, 'Submarines'], [2, 'Submarines'], [2, 'Industrial Complexes']]);
  assert.ok(!p.some(x => /28/.test(x.text)));
});
test('player slang finds the rulebook term', () => {
  assert.equal(search(idx, 'subs').results[0].heading, 'Submarines');
  assert.equal(search(idx, 'factory').results[0].heading, 'Industrial Complexes');
});
test('half-typed words, empty and unknown queries', () => {
  assert.equal(search(idx, 'destr').results[0].heading, 'Submarines');
  assert.deepEqual(search(idx, '  ').results, []);
  assert.deepEqual(search(idx, 'zeppelin').results, []);
});
test('page banners do not hide the section title', () => {
  const p = toPassages(['ORDER OF PLAY\nCoastal Raids\nA raid may be declared once in each round of the game.\n\nORDER OF PLAY (CONTINUED)\nmore about raids that began on the page before this one']);
  assert.deepEqual([...new Set(p.map(x => x.heading))], ['Coastal Raids']);
});

const filler = 'words that pad this section out so that it is long enough to be listed in the contents of the book by itself';
const book = doc => {
  const p = toPassages([`GAME BASICS\nMoney\nEach player collects coins at the end of a turn. ${filler}`,
    `GLOBAL RULES\nANZAC\nThis player collects coins twice in the joined game. ${filler}`,
    `GLOBAL RULES (CONTINUED)\nMoney\nEvery player collects coins in a fixed order. ${filler}`]);
  const sections = toSections(p);
  return { sections, passages: p.map(x => ({ ...x, doc, title: doc })) };
};
test('contents keep chapter order, and ANZAC is a section rather than a chapter', () => {
  assert.deepEqual(book('a').sections.map(s => [s.chapter, s.heading, s.page, s.global]),
    [['GAME BASICS', 'Money', 1, false], ['GLOBAL RULES', 'ANZAC', 2, true], ['GLOBAL RULES', 'Money', 3, true]]);
});
test('Global rules lead the results, and the same rule in two books appears once', () => {
  const { results } = search(buildIndex([...book('a').passages, ...book('b').passages]), 'collects coins');
  assert.ok(results[0].global && results[1].global && !results.at(-1).global);
  assert.equal(results.length, 3);
  assert.equal(results[0].also[0].doc, 'b');
});
