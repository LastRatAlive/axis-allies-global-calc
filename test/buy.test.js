import test from 'node:test';
import assert from 'node:assert/strict';
import { BUYERS, freshBasket, total, canAdd, fill, ADVICE, breakthrough } from '../public/buy.js';
const who = id => BUYERS.find(b => b.id === id);
const basket = (id, over) => ({ ...freshBasket(who(id)), ...over });

test('ten economies start with the Global incomes and factories', () => {
  assert.deepEqual(BUYERS.map(b => [b.id, b.ipcs, b.major, b.minor]), [['germany', 30, 2, 0], ['soviet-union', 37, 1, 3], ['japan', 26, 1, 0],
    ['united-states', 52, 0, 3], ['china', 12, 0, 0], ['uk-europe', 28, 1, 2], ['uk-pacific', 17, 1, 0], ['italy', 10, 1, 1], ['anzac', 10, 0, 1], ['france', 19, 1, 2]]);
});
test('money, factory space and facilities', () => {
  const t = total(who('germany'), basket('germany', { items: { inf: 4, art: 2, air: 1 } }));
  assert.equal(t.spent, 35); assert.equal(t.left, -5); assert.equal(t.units, 6); assert.equal(t.slots, 20);
  assert.equal(t.attack, 4 + 4 + 2); assert.equal(t.defense, 12);
});
test('infantry fill stops at the money or at the factory limit', () => {
  assert.equal(canAdd(who('germany'), basket('germany'), 'inf'), 10);
  assert.equal(canAdd(who('anzac'), basket('anzac', { ipcs: 40 }), 'inf'), 3);
  assert.equal(canAdd(who('china'), basket('china', { ipcs: 40 }), 'inf'), 13);
});
test('damage takes slots, repairs cost 1 IPC each and give them back', () => {
  const j = who('japan');
  assert.equal(total(j, basket('japan', { damage: 12 })).slots, 0);
  const r = total(j, basket('japan', { damage: 6, repair: 4 }));
  assert.equal(r.slots, 8); assert.equal(r.spent, 4);
});
test('every recommended turn 1 buy is affordable, fits the factories and wastes at most 2 IPCs', () => {
  for (const b of BUYERS) for (const [name, items] of ADVICE[b.id].buys) {
    const t = total(b, { ...freshBasket(b), items });
    assert.ok(t.left >= 0 && t.left <= 2 && t.room >= 0, `${b.id} ${name}: ${t.left} left, ${t.room} room`);
  }
});
test('the later-turns mix never overspends, overbuilds or gives China a tank', () => {
  for (const b of BUYERS) for (const ipcs of [0, 2, 7, 23, 41, 70]) for (const damage of [0, 5]) {
    const basket = { ...freshBasket(b), ipcs, damage }, items = fill(b, basket), t = total(b, { ...basket, items });
    assert.ok(t.left >= 0 && t.room >= 0, `${b.id} at ${ipcs}`);
    if (b.id === 'china') assert.ok(Object.keys(items).every(k => k === 'inf'));
  }
});
test('optional technology: research dice, ship prices, factory output and repair cost', () => {
  const b = basket('japan', { shipyards: true, production: true, damage: 3, repair: 3, dice: 2, items: { cv: 1, trn: 1, tank: 1 } });
  const t = total(who('japan'), b);
  assert.equal(t.spent, 13 + 6 + 6 + 2 + 10); assert.equal(t.slots, 12);
  assert.ok(Math.abs(breakthrough(2) - 11 / 36) < 1e-9);
});
