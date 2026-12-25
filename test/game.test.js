import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { begin, apply, replay, factoriesOf, WARS, WAR_CHOICES, LAND, BONUSES, automatic, production, current, turnKey, collects, roundDone, roundTimes, turnTimes, average, axisCities, canTake, unlikely, sideOf, GameError } from '../public/game.js';
import { SETUP } from '../public/setup.js';
import { BUYERS } from '../public/buy.js';
import { POSITION, nearest, matches } from '../public/places.js';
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
  assert.equal(turnTimes(s)[0].avg, 15 * MIN); assert.equal(roundTimes(s, 80 * MIN)[0].ms, 20 * MIN);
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
test('captures are offered nearest first, and search knows city names', () => {
  assert.deepEqual([...POSITION.keys()].sort(), [...LAND.keys()].sort());
  const s = start(), first = (id, n) => { const c = { econs: [id] }, all = [...LAND.keys()], held = x => s.control[x];
    return nearest(all.filter(x => canTake(s, c, x)), all.filter(x => held(x) === id), all.filter(x => held(x) !== id && sideOf(held(x)) === sideOf(id)), x => unlikely(s, c, x)).slice(0, n); };
  assert.ok(first('germany', 3).includes('France')); assert.ok(first('germany', 8).includes('Yugoslavia'));
  assert.ok(first('germany', 8).includes('Normandy/Bordeaux')); assert.ok(!first('germany', 8).includes('Eastern Poland'));
  assert.ok(first('japan', 8).includes('Anhwe')); assert.ok(first('anzac', 3).includes('Dutch New Guinea'));
  s.war.japanUk = true; assert.ok(!first('anzac', 12).includes('Finland')); assert.ok(first('japan', 8).includes('Kwangtung'));
  s.war.sovietEurope = true; assert.ok(first('germany', 8).includes('Eastern Poland'));
  const find = q => [...LAND.keys()].filter(n => matches(n, q));
  assert.deepEqual(find('paris'), ['France']); assert.deepEqual(find('hong k'), ['Kwangtung']); assert.deepEqual(find('new gui'), ['New Guinea', 'Dutch New Guinea']);
});
test('two phones can’t both confirm the same purchase', () => {
  const g = new Store(mkdtempSync(path.join(tmpdir(), 'game-'))), us = { type: 'buy', who: 'united-states', cost: 26, items: { inf: 2, ftr: 2 }, seen: 0 };
  g.add({ type: 'start' }); g.add(us);
  assert.throws(() => g.add(us), /already|just confirmed/);
  g.add({ ...us, cost: 20, items: {}, seen: 26 }); // a deliberate extra buy is allowed
  g.add({ type: 'undo', id: 2 }); // and undoing the first one still works
  assert.equal(replay(g.game.events).state.money['united-states'], 32);
});
test('marking the US at war turns on its bonuses, and every war on a turn card is a real switch', () => {
  for (const list of Object.values(WAR_CHOICES)) for (const [k] of list) assert.ok(k in WARS, k);
  const s = start(); assert.deepEqual(due(s, 'united-states'), []);
  const lines = apply(s, { type: 'war', war: 'usJapan', on: true, at: 0 });
  assert.ok(lines.some(l => /factories become major/.test(l)));
  assert.deepEqual(due(s, 'united-states'), ['home', 'pacific', 'americas', 'philippines']); assert.deepEqual(due(s, 'japan'), []);
});
test('starting factories match the Buy tab, and the US upgrade follows the war switch', () => {
  const s = start();
  for (const b of BUYERS) assert.deepEqual(factoriesOf(s, b.id), { major: b.major, minor: b.minor, damage: 0 }, b.id);
  apply(s, { type: 'war', war: 'usEurope', on: true, at: 0 });
  assert.deepEqual(factoriesOf(s, 'united-states'), { major: 3, minor: 0, damage: 0 });
});
test('bombing cuts production, is capped, and can be repaired by the owner', () => {
  const s = start(), hit = (place, what, hits, by = 'uk-europe') => apply(s, { type: 'raid', by, place, what, hits, at: 0 });
  hit('Western Germany', 'factory', 14); assert.equal(s.fac['Western Germany'].damage.factory, 14);
  assert.deepEqual(factoriesOf(s, 'germany'), { major: 2, minor: 0, damage: 10 }); // the other factory still builds 10
  hit('Western Germany', 'factory', 14); assert.equal(s.fac['Western Germany'].damage.factory, 20);
  assert.ok(hit('Western Germany', 'naval', 9).some(l => /out of action/.test(l))); assert.equal(s.fac['Western Germany'].damage.naval, 6);
  assert.throws(() => hit('Poland', 'factory', 3), GameError); assert.throws(() => hit('United Kingdom', 'factory', 3), /own side/);
  apply(s, { type: 'repair', who: 'germany', place: 'Western Germany', what: 'factory', n: 12, at: 0 });
  assert.equal(s.money.germany, 18); assert.equal(s.fac['Western Germany'].damage.factory, 8);
  assert.throws(() => apply(s, { type: 'repair', who: 'germany', place: 'Western Germany', what: 'factory', n: 9, at: 0 }), GameError);
  assert.throws(() => apply(s, { type: 'repair', who: 'italy', place: 'Western Germany', what: 'factory', n: 1, at: 0 }), GameError);
});
test('captured factories shrink, and Japanese ones on Chinese ground disappear', () => {
  const s = start(false);
  apply(s, { type: 'raid', by: 'germany', place: 'France', what: 'factory', hits: 9, at: 0 });
  end(s, 'all', { captures: ['France'] });
  assert.equal(s.fac.France.factory, 'minor'); assert.equal(s.fac.France.damage.factory, 6);
  s.fac.Kiangsu.factory = 'minor'; until(s, 'all', 'china'); end(s, 'all', { captures: ['Kiangsu'] });
  assert.equal(s.fac.Kiangsu.factory, null);
});
test('bought facilities are placed once, where the rules allow', () => {
  const s = start(false);
  apply(s, { type: 'buy', who: 'germany', cost: 27, items: { minor: 1, naval: 1 }, at: 0 });
  const t = turnKey(s, 'all'), go = built => apply(structuredClone(s), { type: 'end', lane: 'all', turn: t, at: 0, captures: ['France'], built });
  assert.throws(() => go([{ item: 'minor', place: 'France' }]), GameError); assert.throws(() => go([{ item: 'air', place: 'Norway' }]), GameError);
  assert.throws(() => go([{ item: 'naval', place: 'Norway' }, { item: 'naval', place: 'Denmark' }]), GameError);
  apply(s, { type: 'end', lane: 'all', turn: t, at: 0, built: [{ item: 'minor', place: 'Romania' }] });
  assert.equal(s.fac.Romania.factory, 'minor'); assert.deepEqual(s.pending.germany, { minor: 0, naval: 1 });
});
const EIGHT = ['France', 'Novgorod', 'Volgograd', 'Egypt', 'Russia']; // with Berlin, Rome and Warsaw
const round = s => { for (const l of Object.keys(s.lanes)) while (current(s, l)) end(s, l); return apply(s, { type: 'round', round: s.round, at: 0 }); };
test('the Axis wins when the power that took the last city starts its next turn', () => {
  for (const split of [true, false]) {
    const s = start(split), lane = split ? 'europe' : 'all'; if (split) end(s, 'opening');
    until(s, lane, 'italy'); end(s, lane, { captures: EIGHT });
    assert.deepEqual([s.hold.europe.by, s.won], ['italy', null]);
    round(s); if (split) end(s, 'opening');
    until(s, lane, split ? 'uk-europe' : 'uk'); assert.equal(s.won, null); // Germany's turn came and went: not enough
    end(s, lane); assert.equal(s.won.side, 'axis');
  }
});
test('losing a city in between resets the count', () => {
  const s = start(false); end(s, 'all', { captures: EIGHT });
  until(s, 'all', 'uk'); assert.ok(end(s, 'all', { captures: ['Egypt'] }).some(l => /no longer/.test(l)));
  round(s); assert.equal(s.won, null); assert.deepEqual(s.hold, {});
  end(s, 'all', { captures: ['Egypt'] }); assert.equal(s.hold.europe.round, 2);
  round(s); assert.equal(s.won.goal, 'europe');
});
test('the Axis needs a capital of its own, and may free one to win', () => {
  const s = start(false); s.control.Germany = s.control['Southern Italy'] = s.control.Japan = 'united-states';
  for (const p of ['Novgorod', 'Volgograd', 'Egypt', 'Russia', 'United Kingdom', 'Ontario']) s.control[p] = 'germany';
  s.hold = {}; end(s, 'all', { captures: ['France'] }); assert.ok(s.hold.europe);
  round(s); assert.equal(s.won, null); assert.equal(s.hold.europe.full, true);
  end(s, 'all', { captures: ['Germany'] }); assert.equal(s.won.side, 'axis');
});
test('the Allies win with Berlin, Rome and Tokyo held for a round, and the Pacific counts on its own', () => {
  const s = start(false); s.control.Germany = 'soviet-union'; s.control['Southern Italy'] = 'uk-europe';
  until(s, 'all', 'united-states'); end(s, 'all', { captures: ['Japan'] }); assert.equal(s.hold.allies.by, 'united-states');
  round(s); until(s, 'all', 'japan'); assert.equal(s.won, null); end(s, 'all'); assert.equal(s.won.side, 'allies');
  const p = start(); end(p, 'opening'); end(p, 'pacific', { captures: ['Kwangtung', 'Philippines', 'Hawaiian Islands', 'India'] });
  assert.equal(p.hold.pacific.by, 'japan'); round(p); assert.equal(p.won, null); end(p, 'opening'); assert.equal(p.won.goal, 'pacific');
});
test('split boards: a round is as long as it really took, not the sum of its turns', () => {
  const s = start(); let t = 5 * MIN; end(s, 'opening', {}, t);
  const play = (lane, each) => { let at = t; while (current(s, lane)) end(s, lane, {}, at += each * MIN); return at; };
  play('pacific', 6); assert.equal(roundTimes(s, 100 * MIN)[0].done, false);
  play('europe', 10); // Europe 60 minutes, Pacific 30, at the same time
  const [r] = roundTimes(s, 999 * MIN);
  assert.deepEqual([r.ms, r.done, r.boards], [65 * MIN, true, { europe: 60 * MIN, pacific: 30 * MIN }]);
  const avg = Object.fromEntries(turnTimes(s).map(x => [x.name, x.avg / MIN]));
  assert.equal(avg['United States (Europe)'], 10); assert.equal(avg['United States (Pacific)'], 6);
  assert.equal(avg['Soviet Union (Far East)'], 5); assert.equal(avg['Soviet Union'], 10); assert.equal(avg['United Kingdom (Pacific)'], 6);
  // The wait between rounds belongs to neither, and a merged round is timed in one line.
  apply(s, { type: 'split', on: false, at: 0 }); apply(s, { type: 'round', round: 1, at: 80 * MIN });
  t = 80 * MIN; play('all', 4);
  assert.deepEqual(roundTimes(s, 0).map(x => x.ms / MIN), [65, 36]);
  assert.equal(average(roundTimes(s, 0).map(x => x.ms)), 50.5 * MIN);
  const g = turnTimes(s).find(x => x.name === 'Germany'); assert.deepEqual([g.rounds, g.avg], [{ 1: 10 * MIN, 2: 4 * MIN }, 7 * MIN]);
  assert.ok(turnTimes(s).some(x => x.name === 'United States (both boards)'));
});
