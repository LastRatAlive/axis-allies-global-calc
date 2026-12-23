import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { begin, apply, replay, LAND, BONUSES, automatic, production, current, turnKey, collects, roundDone, axisCities, canTake, GameError } from '../public/game.js';
import { SETUP } from '../public/setup.js';
import { BUYERS } from '../public/buy.js';
import { Store } from '../store.js';

const MIN = 60000;
const start = split => begin({ at: 0, split });
const end = (s, lane, more = {}, at = 0) => apply(s, { type: 'end', lane, turn: turnKey(s, lane), at, ...more });
const due = (s, id) => BONUSES[id].filter(b => automatic(s, b)).map(b => b.id);
const until = (s, lane, id) => { while (current(s, lane).id !== id) end(s, lane); };

test('territory values add up to every starting income in the rulebook', () => {
  const s = start();
  for (const b of BUYERS) assert.equal(production(s, b.id), b.ipcs, b.id);
  assert.equal(axisCities(s, 'europe'), 3); assert.equal(axisCities(s, 'pacific'), 2);
});
test('territory names match the setup charts, and objectives name real territories', () => {
  for (const p of SETUP) for (const m of p.maps) for (const x of m.spots) if (!x.sea) assert.ok(LAND.has(x.place), x.place);
  const s = start(), strict = new Proxy(s.control, { get: (o, k) => { assert.ok(k in o, `no territory ${String(k)}`); return o[k]; } });
  for (const war of [{}, { sovietEurope: true, japanUk: true, usJapan: true, usEurope: true }]) for (const l of Object.values(BONUSES)) for (const b of l) b.due({ ...s, war, control: strict });
});
test('Soviet Far East goes first, then both boards run at once and meet at the end', () => {
  const s = start();
  assert.equal(current(s, 'europe'), undefined);
  end(s, 'opening', {}, 5 * MIN);
  assert.equal(current(s, 'europe').id, 'germany'); assert.equal(current(s, 'pacific').id, 'japan');
  while (current(s, 'pacific')) end(s, 'pacific');
  assert.equal(roundDone(s), false);
  assert.throws(() => apply(s, { type: 'round', round: 1, at: 0 }), GameError);
  while (current(s, 'europe')) end(s, 'europe');
  apply(s, { type: 'round', round: 1, at: 0 });
  assert.equal(s.round, 2); assert.equal(current(s, 'opening').id, 'far-east');
});
test('the US plays on both boards, in either order, and collects exactly once', () => {
  for (const [a, b] of [['europe', 'pacific'], ['pacific', 'europe']]) {
    const s = start(); end(s, 'opening');
    until(s, a, 'united-states'); assert.deepEqual(collects(s, a), []); end(s, a);
    assert.equal(s.money['united-states'], 52);
    until(s, b, 'united-states'); assert.deepEqual(collects(s, b), ['united-states']); end(s, b);
    assert.equal(s.money['united-states'], 104);
  }
});
test('the US can go early or late', () => {
  const s = start(); end(s, 'opening');
  apply(s, { type: 'jump', lane: 'europe', turn: turnKey(s, 'europe'), to: 'united-states', at: 0 });
  assert.equal(current(s, 'europe').id, 'united-states');
  apply(s, { type: 'jump', lane: 'europe', turn: turnKey(s, 'europe'), to: 'germany', at: 0 });
  assert.equal(current(s, 'europe').id, 'germany');
  assert.equal(s.lanes.europe.slots.length, 6);
});
test('the same turn can’t be ended twice', () => {
  const s = start(), turn = turnKey(s, 'opening');
  apply(s, { type: 'end', lane: 'opening', turn, at: 0 });
  assert.throws(() => apply(s, { type: 'end', lane: 'opening', turn, at: 0 }), /already ended/);
});
test('capturing Paris moves the income and takes the French treasury', () => {
  const s = start(); end(s, 'opening');
  end(s, 'europe', { captures: ['Normandy/Bordeaux', 'France'], bonus: { germany: ['trade', 'iron'] }, convoy: { germany: 1 } });
  assert.equal(s.money.france, 0);
  assert.equal(s.money.germany, 30 + 19 + 30 + 6 + 10 - 1);
  until(s, 'europe', 'france'); end(s, 'europe');
  assert.equal(s.money.france, 0);
});
test('liberation depends on the original owner’s capital', () => {
  const s = start(false);
  s.control['Normandy/Bordeaux'] = s.control.France = s.control['Southern France'] = 'germany';
  until(s, 'all', 'united-states');
  end(s, 'all', { captures: ['Normandy/Bordeaux'] });
  assert.equal(s.control['Normandy/Bordeaux'], 'united-states');
  until(s, 'all', 'uk');
  end(s, 'all', { captures: ['France', 'Southern France'] });
  for (const p of ['France', 'Southern France', 'Normandy/Bordeaux']) assert.equal(s.control[p], 'france', p);
});
test('UK gains go to the right economy, and Chinese and Dutch limits hold', () => {
  const s = start(false), uk = { econs: ['uk-europe', 'uk-pacific'] };
  until(s, 'all', 'uk');
  assert.ok(canTake(s, uk, 'Java')); assert.ok(!canTake(s, { econs: ['united-states'] }, 'Java')); assert.ok(!canTake(s, { econs: ['china'] }, 'Korea'));
  end(s, 'all', { captures: ['Java', 'Persia', 'Kiangsu', 'Korea'] });
  assert.equal(s.control.Java, 'uk-pacific'); assert.equal(s.control.Persia, 'uk-europe');
  assert.equal(s.control.Kiangsu, 'china'); assert.equal(s.control.Korea, 'uk-pacific');
  assert.equal(s.money['uk-pacific'], 17 + 17 + 4 + 3);
});
test('objectives follow the map and the war switches', () => {
  const s = start();
  assert.deepEqual(due(s, 'germany'), ['trade', 'iron']); assert.deepEqual(due(s, 'japan'), ['trade']);
  assert.deepEqual(due(s, 'united-states'), []); assert.deepEqual(due(s, 'china'), ['burma']); assert.deepEqual(due(s, 'anzac'), []);
  s.war = { sovietEurope: true, japanUk: true, usJapan: true };
  s.control.Novgorod = 'germany'; s.control['Dutch New Guinea'] = 'anzac'; s.control.Burma = 'japan'; s.control.Finland = 'soviet-union';
  assert.deepEqual(due(s, 'germany'), ['city-Novgorod', 'iron']); assert.deepEqual(due(s, 'united-states'), ['home', 'pacific', 'americas', 'philippines']);
  assert.deepEqual(due(s, 'anzac'), ['home', 'islands']); assert.deepEqual(due(s, 'china'), []); assert.deepEqual(due(s, 'uk-pacific'), ['malaya']);
  assert.deepEqual(due(s, 'soviet-union'), ['spread']); // sea zone 125 is for the players to check
  assert.deepEqual(due(s, 'italy'), []);
  assert.deepEqual(Object.values(BONUSES).flat().filter(b => b.ask).map(b => b.id), ['egypt', 'lend-lease', 'france', 'sea']);
});
test('merging waits for the next round, and the UK collects for both economies in one turn', () => {
  const s = start(); end(s, 'opening');
  apply(s, { type: 'split', on: false, at: 0 }); assert.equal(s.split, true);
  for (const l of ['europe', 'pacific']) while (current(s, l)) end(s, l);
  apply(s, { type: 'round', round: 1, at: 0 });
  assert.equal(s.split, false); until(s, 'all', 'uk'); assert.deepEqual(collects(s, 'all'), ['uk-europe', 'uk-pacific']);
});
test('a break doesn’t count toward anyone’s clock', () => {
  const s = start();
  apply(s, { type: 'pause', at: 10 * MIN }); apply(s, { type: 'resume', at: 70 * MIN });
  end(s, 'opening', {}, 75 * MIN);
  assert.equal(s.clock['soviet-union'], 15 * MIN);
});
test('the store saves, undoes, refuses bad entries and reloads', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'game-')), g = new Store(dir), now = () => replay(g.game.events).state;
  assert.throws(() => g.add({ type: 'buy' }), GameError);
  g.add({ type: 'start' });
  g.add({ type: 'buy', who: 'germany', cost: 30, items: { inf: 10 } });
  assert.equal(now().money.germany, 0);
  assert.throws(() => g.add({ type: 'buy', who: 'germany', cost: 1 }), GameError);
  for (const bad of [null, [], { type: '__proto__' }, { type: 'constructor' }, { type: 'buy', who: 'toString', cost: 0 }, { type: 'buy', who: 'japan', cost: -5 }, { type: 'buy', who: 'japan', cost: 1, items: { nope: 1 } }, { type: 'end', lane: '__proto__' }, { type: 'fix', place: 'Atlantis', to: 'japan' }, { type: 'undo', id: 1 }]) assert.throws(() => g.add(bad), GameError);
  g.add({ type: 'end', lane: 'opening', turn: '1:opening:far-east' });
  g.add({ type: 'end', lane: 'europe', turn: '1:europe:germany' });
  assert.throws(() => g.add({ type: 'undo', id: 3 }), /later/);
  g.add({ type: 'undo', id: 2 });
  assert.equal(now().money.germany, 60);
  const again = new Store(dir);
  assert.deepEqual(again.game, g.game);
  again.add({ type: 'finish', rev: again.game.rev });
  assert.equal(again.game.events.length, 0); assert.equal(readdirSync(dir).length, 1);
  writeFileSync(path.join(dir, 'game.json'), '{oops');
  assert.equal(new Store(dir).game.events.length, 0); assert.ok(readdirSync(dir).some(f => f.startsWith('unreadable-')));
});
test('a forgotten capture can be added to an old turn, and later income follows', () => {
  const g = new Store(mkdtempSync(path.join(tmpdir(), 'game-'))), now = () => replay(g.game.events).state;
  g.add({ type: 'start' }); g.add({ type: 'end', lane: 'opening', turn: '1:opening:far-east' });
  g.add({ type: 'end', lane: 'europe', turn: '1:europe:germany', bonus: { germany: ['trade'] } });
  for (const p of ['soviet-union', 'united-states', 'uk-europe', 'italy', 'france']) g.add({ type: 'end', lane: 'europe', turn: `1:europe:${p}` });
  assert.equal(now().money.france, 38);
  g.add({ type: 'edit', id: 3, captures: ['France'], bonus: { germany: ['trade'] }, convoy: {} });
  assert.equal(now().money.france, 0); assert.equal(now().money.germany, 30 + 34 + 5 + 19);
  assert.throws(() => g.add({ type: 'edit', id: 3, captures: ['Atlantis'] }), /Unknown territory/);
  assert.throws(() => g.add({ type: 'edit', id: 1, captures: [] }), GameError);
});
