import test from 'node:test';
import assert from 'node:assert/strict';
import { SETUP, pieces } from '../public/setup.js';
const at = (id, place) => SETUP.find(p => p.id === id).maps.flatMap(m => m.spots).filter(s => s.place === place);

test('nine powers in turn order, every line parsed, no duplicate spaces', () => {
  assert.deepEqual(SETUP.map(p => p.id), ['germany', 'soviet-union', 'japan', 'united-states', 'china', 'united-kingdom', 'italy', 'anzac', 'france']);
  const keys = SETUP.flatMap(p => p.maps.flatMap(m => m.spots.map(s => s.key)));
  assert.equal(new Set(keys).size, keys.length);
  const known = new Set(['infantry', 'mech. infantry', 'artillery', 'tank', 'AAA', 'fighter', 'tactical bomber', 'strategic bomber', 'submarine', 'destroyer', 'cruiser', 'battleship', 'aircraft carrier', 'transport', 'air base', 'naval base', 'minor factory', 'major factory']);
  for (const p of SETUP) for (const k of Object.keys(pieces(p))) assert.ok(known.has(k), `${p.id}: ${k}`);
});
test('Global changes to the box charts are applied', () => {
  assert.match(at('united-kingdom', 'Egypt')[0].units, /^1 infantry,/);
  assert.equal(at('anzac', 'Egypt')[0].units, '2 infantry');
  assert.equal(at('soviet-union', 'Sakha')[0].units, '6 infantry, 2 AAA');
  assert.equal(pieces(SETUP[3])['minor factory'], 3); assert.equal(pieces(SETUP[3])['major factory'], undefined);
});
test('planes on carriers are counted', () => {
  const j = pieces(SETUP[2]);
  assert.equal(j['aircraft carrier'], 3); assert.equal(j.fighter, 2 + 1 + 1 + 2 + 1 + 1 + 3); assert.equal(j['tactical bomber'], 2 + 2 + 1 + 3);
});
