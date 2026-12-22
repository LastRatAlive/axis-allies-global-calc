import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fight, applyHits, units, runBattles, summarize, runRaids, raid, KEYS } from '../public/engine.js';

function seeded(seed) { // mulberry32
  return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const dice = (...faces) => { let i = 0; return () => { assert.ok(i < faces.length, 'too many dice rolled'); return (faces[i++] - 0.5) / 6; }; };
const odds = (cfg, n = 40000) => summarize(runBattles(cfg, n, undefined, seeded(7)));
const near = (x, y, tol = 0.012) => assert.ok(Math.abs(x - y) < tol, `${x} is not within ${tol} of ${y}`);

// Independent exact solver: each side is a list of hit values, lowest value lost first.
function exact(att, def) {
  const memo = new Map();
  const dist = vals => vals.reduce((p, v) => { const q = Array(p.length + 1).fill(0);
    p.forEach((x, i) => { q[i] += x * (1 - v / 6); q[i + 1] += x * v / 6; }); return q; }, [1]);
  const solve = (i, j) => {
    const A = att.slice(i), D = def.slice(j);
    if (!A.length && !D.length) return [0, 0, 1];
    if (!D.length) return [1, 0, 0];
    if (!A.length) return [0, 1, 0];
    const key = i + ',' + j; if (memo.has(key)) return memo.get(key);
    const pa = dist(A), pd = dist(D), out = [0, 0, 0];
    pa.forEach((x, h) => pd.forEach((y, g) => { if (h + g === 0) return;
      const r = solve(Math.min(att.length, i + g), Math.min(def.length, j + h));
      r.forEach((v, k) => out[k] += x * y * v); }));
    const res = out.map(v => v / (1 - pa[0] * pd[0])); memo.set(key, res); return res;
  };
  return solve(0, 0);
}

test('matches exact odds: infantry and tanks', () => {
  for (const [ai, at, di, dt] of [[1, 0, 1, 0], [3, 3, 4, 0], [6, 4, 5, 2], [10, 6, 12, 1]]) {
    const [w, l, n] = exact([...Array(ai).fill(1), ...Array(at).fill(3)], [...Array(di).fill(2), ...Array(dt).fill(3)]);
    const r = odds({ type: 'land', att: { inf: ai, tank: at }, def: { inf: di, tank: dt } });
    near(r.att, w); near(r.def, l); near(r.none, n);
  }
});

test('matches exact odds: destroyers and cruisers at sea', () => {
  const [w, l] = exact([2, 2, 3], [2, 3, 3]);
  const r = odds({ type: 'sea', att: { dd: 2, ca: 1 }, def: { dd: 1, ca: 2 } });
  near(r.att, w); near(r.def, l);
});

test('artillery supports one infantry or mech each', () => {
  // 2 inf + 1 mech + 1 art: attack at 2,1,1,2. A die of 2 hits for exactly two units.
  const r = fight({ type: 'land', att: { inf: 2, mech: 1, art: 1 }, def: { inf: 2 } }, dice(2, 2, 2, 2, 6, 6));
  assert.equal(r.result, 'att');
  const s = fight({ type: 'land', att: { inf: 2, mech: 1, art: 1 }, def: { inf: 3 }, rounds: 1 }, dice(2, 2, 2, 2, 6, 6, 6));
  assert.equal(s.def.inf, 1);
});

test('tactical bomber hits on 4 only when paired', () => {
  assert.equal(fight({ type: 'land', att: { tac: 1, tank: 1 }, def: { inf: 1 }, rounds: 1 }, dice(6, 4, 6)).result, 'att');
  assert.equal(fight({ type: 'land', att: { tac: 1 }, def: { inf: 1 }, rounds: 1 }, dice(4, 6)).result, 'retreat');
});

test('every mix of tactical bombers, fighters and tanks pairs one to one', () => {
  // With every die showing the same face, hits = the number of units that hit on that face.
  const hits = (type, att, face) => {
    const wall = type === 'land' ? 'inf' : 'dd';
    return 60 - fight({ type, att, def: { [wall]: 60 }, rounds: 1 }, () => (face - 0.5) / 6).def[wall];
  };
  for (let tac = 0; tac <= 5; tac++) for (let ftr = 0; ftr <= 3; ftr++) for (let tank = 0; tank <= 3; tank++) {
    if (tac + ftr + tank === 0) continue;
    assert.equal(hits('land', { tac, ftr, tank }, 4), Math.min(tac, ftr + tank));
    assert.equal(hits('land', { tac, ftr, tank }, 3), tac + ftr + tank);
    if (!tank) assert.equal(hits('sea', { tac, ftr }, 4), Math.min(tac, ftr));
  }
});

test('a tactical bomber drops back to 3 when its partner is lost, and defends at 3 regardless', () => {
  const att = { tac: 1, ftr: 1 };
  // AAA shoots down the fighter before round one; then the bomber rolls a 4 and misses.
  assert.equal(fight({ type: 'land', att, def: { aaa: 1, inf: 1 }, rounds: 1 }, dice(1, 6, 4, 6)).def.inf, 1);
  // The fighter is lost in round one; the bomber's 4 in round two misses.
  assert.equal(fight({ type: 'land', att, def: { inf: 2 }, rounds: 2 }, dice(6, 6, 2, 6, 4, 6, 6)).def.inf, 2);
  assert.equal(fight({ type: 'land', att: { inf: 1 }, def: att, rounds: 1 }, dice(6, 6, 4)).att.inf, 1);
});

test('every mix of infantry, mech. infantry and artillery pairs one to one', () => {
  const hits = (att, face) => 60 - fight({ type: 'land', att, def: { inf: 60 }, rounds: 1 }, () => (face - 0.5) / 6).def.inf;
  for (let inf = 0; inf <= 5; inf++) for (let mech = 0; mech <= 4; mech++) for (let art = 0; art <= 5; art++) {
    if (inf + mech + art === 0) continue;
    // Hand out artillery one at a time; each supports a single infantry or mech.
    let foot = inf + mech, supported = 0;
    for (let g = 0; g < art && foot > 0; g++) { foot--; supported++; }
    assert.equal(hits({ inf, mech, art }, 1), inf + mech + art);
    assert.equal(hits({ inf, mech, art }, 2), art + supported);
    assert.equal(hits({ inf, mech, art }, 3), 0);
  }
});

test('infantry drops back to 1 when its artillery is lost, and defends at 2 regardless', () => {
  // The artillery is chosen as the round one casualty; the infantry's 2 in round two misses.
  const cfg = { type: 'land', att: { inf: 1, art: 1 }, def: { inf: 2 }, rounds: 2, order: { att: ['art', 'inf'] } };
  const r = fight(cfg, dice(6, 6, 2, 6, 2, 6, 6));
  assert.deepEqual([r.att.inf, r.att.art, r.def.inf], [1, 0, 2]);
  // Defending infantry beside artillery: a 3 misses, a 2 hits.
  const def = { inf: 1, art: 1 };
  assert.equal(fight({ type: 'land', att: { tank: 2 }, def, rounds: 1 }, dice(6, 6, 3, 3)).att.tank, 2);
  assert.equal(fight({ type: 'land', att: { tank: 2 }, def, rounds: 1 }, dice(6, 6, 2, 2)).att.tank, 0);
});

test('AAA fires min(3 x guns, planes) dice, once', () => {
  // 5 fighters against 1 AAA + 1 inf: 3 AA dice, all 1s; then 2 fighters and 1 infantry fire.
  const r = fight({ type: 'land', att: { ftr: 5 }, def: { aaa: 1, inf: 1 }, rounds: 1 }, dice(1, 1, 1, 6, 6, 6));
  assert.equal(r.att.ftr, 2);
});

test('AAA alone still fires, then is destroyed (FAQ)', () => {
  assert.equal(fight({ type: 'land', att: { ftr: 1 }, def: { aaa: 2 } }, dice(1)).result, 'def');
  const r = fight({ type: 'land', att: { ftr: 1 }, def: { aaa: 2 } }, dice(2));
  assert.equal(r.result, 'att'); assert.equal(r.captured, false);
  assert.equal(fight({ type: 'land', att: { inf: 1 }, def: { aaa: 1 } }, dice()).captured, true);
});

test('bombardment is capped by units landed and casualties fire back', () => {
  const r = fight({ type: 'land', att: { inf: 1 }, def: { inf: 1 }, bombard: { bb: 3, ca: 2, landed: 1 } }, dice(4, 6, 2));
  assert.equal(r.result, 'none');
});

test('keepLand sacrifices a plane before the last land unit', () => {
  const cfg = { type: 'land', att: { inf: 1, ftr: 1 }, def: { inf: 1 } };
  assert.equal(fight(cfg, dice(6, 3, 2)).captured, false);
  assert.equal(fight({ ...cfg, keepLand: true }, dice(6, 3, 2)).captured, true);
});

test('submarine surprise strike, and a destroyer cancelling it', () => {
  assert.equal(fight({ type: 'sea', att: { sub: 1 }, def: { ca: 1 } }, dice(2)).result, 'att');
  assert.equal(fight({ type: 'sea', att: { sub: 1 }, def: { dd: 1 } }, dice(2, 2)).result, 'none');
});

test('planes cannot hit submarines without a destroyer, or be hit by them', () => {
  const r = fight({ type: 'sea', att: { ftr: 2 }, def: { sub: 1, trn: 2 } }, dice());
  assert.equal(r.result, 'stand'); assert.equal(r.def.trn, 0); assert.equal(r.def.sub, 1);
  assert.equal(fight({ type: 'sea', att: { ftr: 1, dd: 1 }, def: { sub: 1 } }, dice(6, 3, 6)).result, 'att');
});

test('rulebook p.19: cruiser hit goes to the fighter, sub hits to the carrier', () => {
  const u = units({ cv: 1, ftr: 1 });
  applyHits(u, { s: 2, a: 0, o: 1 }, ['bbHit', 'cvHit', 'ftr', 'cv']);
  assert.ok(KEYS.every(k => u[k] === 0));
});

test('rulebook p.19: sub hit to destroyer, cruiser hit to fighter', () => {
  const u = units({ dd: 1, ftr: 1 });
  applyHits(u, { s: 1, a: 0, o: 1 }, ['dd', 'ftr']);
  assert.equal(u.dd + u.ftr, 0);
});

test('FAQ example: transport hit only when nothing else is eligible, then attacker withdraws', () => {
  const r = fight({ type: 'sea', att: { bmr: 2, dd: 1, trn: 2 }, def: { dd: 1, sub: 2 },
    order: { def: ['dd', 'sub'] } }, // the FAQ's defender gives up the destroyer first
    // attacker dd, bombers; defender dd; defender subs
    dice(2, 6, 6, 6, 1, 1));
  assert.equal(r.result, 'retreat');
  assert.deepEqual([r.att.bmr, r.att.dd, r.att.trn, r.def.sub], [2, 0, 1, 2]);
});

test('capital ships take two hits; lone transports are destroyed without dice', () => {
  const r = fight({ type: 'sea', att: { ca: 1 }, def: { bb: 1 }, rounds: 1 }, dice(3, 6));
  assert.equal(r.def.bbd, 1);
  assert.equal(fight({ type: 'sea', att: { ftr: 1 }, def: { trn: 3 } }, dice()).result, 'att');
});

test('submerged submarines survive', () => {
  const r = fight({ type: 'sea', att: { ca: 1 }, def: { sub: 2, trn: 1 }, defSubmerge: true }, dice());
  assert.equal(r.result, 'att'); assert.equal(r.def.sub, 2);
});

test('every kind of battle terminates', () => {
  const rng = seeded(3), pick = n => Math.floor(rng() * n);
  for (let i = 0; i < 20000; i++) {
    const type = pick(2) ? 'land' : 'sea', keys = type === 'land' ? ['inf', 'art', 'mech', 'tank', 'ftr', 'tac', 'bmr'] : ['sub', 'dd', 'ca', 'cv', 'bb', 'trn', 'ftr', 'tac'];
    const side = () => Object.fromEntries(keys.map(k => [k, pick(3)]));
    const r = fight({ type, att: side(), def: side(), attSubmerge: !pick(4), defSubmerge: !pick(4), keepLand: !pick(2) }, rng);
    assert.ok(r.result);
    for (const k of KEYS) assert.ok(r.att[k] >= 0 && r.def[k] >= 0);
  }
});

test('raids: expected damage, caps, and tactical bombers barred from complexes', () => {
  near(runRaids({ target: 'major', bmr: 1 }, 60000, seeded(1)).dmg, 5 / 6 * 5.5, 0.05);
  near(runRaids({ target: 'base', tac: 1 }, 60000, seeded(1)).dmg, 5 / 6 * 3.5, 0.05);
  assert.equal(raid({ target: 'minor', bmr: 2, existing: 2 }, dice(6, 6, 6, 6)).dmg, 4);
  assert.equal(raid({ target: 'major', tac: 3 }, dice()).dmg, 0);
  assert.equal(raid({ target: 'major', bmr: 1, escorts: 1, interceptors: 1 }, dice(6, 6, 1, 6, 6)).attLost, 10);
});
