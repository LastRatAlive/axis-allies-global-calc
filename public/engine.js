// Battle engine for Axis & Allies Global 1940 Second Edition.
// Rule references are to the Europe 1940 2nd Edition rulebook ("p.") and its 2021 FAQ.
// Pure functions with no DOM access: shared by the browser worker and the tests.

export const UNITS = {
  inf:  { name: 'Infantry',         plural: 'infantry',             cost: 3,  a: 1, d: 2, m: 1, kind: 'land' },
  art:  { name: 'Artillery',        plural: 'artillery',            cost: 4,  a: 2, d: 2, m: 1, kind: 'land' },
  mech: { name: 'Mech. infantry',   plural: 'mech. infantry',       cost: 4,  a: 1, d: 2, m: 2, kind: 'land' },
  tank: { name: 'Tank',             plural: 'tanks',                cost: 6,  a: 3, d: 3, m: 2, kind: 'land' },
  aaa:  { name: 'AAA',              plural: 'AAA',                  cost: 5,  a: 0, d: 0, m: 1, kind: 'land' },
  ftr:  { name: 'Fighter',          plural: 'fighters',             cost: 10, a: 3, d: 4, m: 4, kind: 'air' },
  tac:  { name: 'Tactical bomber',  plural: 'tactical bombers',     cost: 11, a: 3, d: 3, m: 4, kind: 'air' },
  bmr:  { name: 'Strategic bomber', plural: 'strategic bombers',    cost: 12, a: 4, d: 1, m: 6, kind: 'air' },
  sub:  { name: 'Submarine',        plural: 'submarines',           cost: 6,  a: 2, d: 1, m: 2, kind: 'sea' },
  dd:   { name: 'Destroyer',        plural: 'destroyers',           cost: 8,  a: 2, d: 2, m: 2, kind: 'sea' },
  ca:   { name: 'Cruiser',          plural: 'cruisers',             cost: 12, a: 3, d: 3, m: 2, kind: 'sea' },
  cv:   { name: 'Aircraft carrier', plural: 'carriers',             cost: 16, a: 0, d: 2, m: 2, kind: 'sea' },
  cvd:  { name: 'Damaged carrier',  plural: 'damaged carriers',     cost: 16, a: 0, d: 2, m: 2, kind: 'sea' },
  bb:   { name: 'Battleship',       plural: 'battleships',          cost: 20, a: 4, d: 4, m: 2, kind: 'sea' },
  bbd:  { name: 'Damaged battleship', plural: 'damaged battleships', cost: 20, a: 4, d: 4, m: 2, kind: 'sea' },
  trn:  { name: 'Transport',        plural: 'transports',           cost: 7,  a: 0, d: 0, m: 2, kind: 'sea' },
};
export const KEYS = Object.keys(UNITS);

// Which units each side may bring. Strategic bombers can't defend at sea, AAA never attack.
export const ROSTER = {
  land: { att: ['inf', 'art', 'mech', 'tank', 'ftr', 'tac', 'bmr'],
          def: ['inf', 'art', 'mech', 'tank', 'aaa', 'ftr', 'tac', 'bmr'] },
  sea:  { att: ['sub', 'dd', 'ca', 'cv', 'cvd', 'bb', 'bbd', 'trn', 'ftr', 'tac', 'bmr'],
          def: ['sub', 'dd', 'ca', 'cv', 'cvd', 'bb', 'bbd', 'trn', 'ftr', 'tac'] },
};

// Order of loss. bbHit/cvHit = absorb a first hit on an undamaged capital ship.
// A damaged carrier can't land planes (p.31), so by default it is not the first thing hit.
// Transports are not listed: the rules force them last.
export const DEFAULT_ORDER = {
  land: { att: ['inf', 'mech', 'art', 'tank', 'ftr', 'tac', 'bmr'],
          def: ['aaa', 'inf', 'art', 'mech', 'tank', 'bmr', 'tac', 'ftr'] },
  sea:  { att: ['bbHit', 'sub', 'dd', 'cvHit', 'ca', 'ftr', 'tac', 'bmr', 'cv', 'bb'],
          def: ['bbHit', 'sub', 'dd', 'cvHit', 'ca', 'tac', 'ftr', 'cv', 'bb'] },
};

const AIR = new Set(['ftr', 'tac', 'bmr']);
const LAND = new Set(['inf', 'art', 'mech', 'tank']);
const air = u => u.ftr + u.tac + u.bmr;
const land = u => u.inf + u.art + u.mech + u.tank;
const warships = u => u.dd + u.ca + u.cv + u.cvd + u.bb + u.bbd; // surface warships
const total = u => { let n = 0; for (const k of KEYS) n += u[k]; return n; };
const value = u => { let n = 0; for (const k of KEYS) n += u[k] * UNITS[k].cost; return n; };

export function units(counts = {}) {
  const u = {};
  for (const k of KEYS) u[k] = Math.max(0, Math.floor(Number(counts[k]) || 0));
  return u;
}

function roll(n, hitOn, rng) {
  let hits = 0;
  for (let i = 0; i < n; i++) if (rng() * 6 < hitOn) hits++;
  return hits;
}

// One volley, excluding submarines. Hits by aircraft are kept apart: they can't be
// assigned to submarines unless the firing side has a destroyer (p.32).
function volley(u, attacking, rng) {
  let a, o;
  if (attacking) {
    const foot = u.inf + u.mech;
    const supported = Math.min(foot, u.art);             // one artillery per infantry (p.28)
    const paired = Math.min(u.tac, u.ftr + u.tank);      // one fighter or tank per tac (p.30)
    o = roll(supported, 2, rng) + roll(foot - supported, 1, rng) + roll(u.art, 2, rng)
      + roll(u.tank, 3, rng) + roll(u.dd, 2, rng) + roll(u.ca, 3, rng) + roll(u.bb + u.bbd, 4, rng);
    a = roll(u.ftr, 3, rng) + roll(paired, 4, rng) + roll(u.tac - paired, 3, rng) + roll(u.bmr, 4, rng);
  } else {
    o = roll(u.inf + u.art + u.mech, 2, rng) + roll(u.tank, 3, rng) + roll(u.dd, 2, rng)
      + roll(u.ca, 3, rng) + roll(u.cv + u.cvd, 2, rng) + roll(u.bb + u.bbd, 4, rng);
    a = roll(u.ftr, 4, rng) + roll(u.tac, 3, rng) + roll(u.bmr, 1, rng);
  }
  return u.dd > 0 ? { s: 0, a: 0, o: o + a } : { s: 0, a, o };
}

// Most hits that can legally be assigned: s can't hit aircraft, a can't hit submarines.
function assignable(u, s, a, o) {
  const S = u.sub, P = air(u);
  const C = land(u) + u.aaa + u.trn + u.dd + u.ca + u.cvd + u.bbd + 2 * (u.cv + u.bb);
  return Math.min(s + a + o, S + C + a + o, P + C + s + o, S + P + C);
}

function take(u, token) {
  switch (token) {
    case 'bbHit': if (!u.bb) return false; u.bb--; u.bbd++; return true;
    case 'cvHit': if (!u.cv) return false; u.cv--; u.cvd++; return true;
    case 'bb': if (u.bbd) u.bbd--; else if (u.bb) { u.bb--; u.bbd++; } else return false; return true;
    case 'cv': if (u.cvd) u.cvd--; else if (u.cv) { u.cv--; u.cvd++; } else return false; return true;
    default: if (!u[token]) return false; u[token]--; return true;
  }
}

// Remove casualties. "As many hits as possible must be assigned" (p.19), so a choice that
// would waste a later hit is skipped.
export function applyHits(u, hits, order, keepLand = false) {
  let { s, a, o } = hits;
  const tokens = [...order, 'trn'];
  for (const type of ['s', 'a', 'o']) {
    const n = hits[type];
    for (let i = 0; i < n; i++) {
      const before = assignable(u, s, a, o);
      if (type === 's') s--; else if (type === 'a') a--; else o--;
      for (const t of tokens) {
        if (type === 's' && AIR.has(t)) continue;
        if (type === 'a' && t === 'sub') continue;
        if (keepLand && LAND.has(t) && land(u) === 1 && air(u) > 0) continue;
        const saved = { ...u };
        if (!take(u, t)) continue;
        if (assignable(u, s, a, o) >= before - 1) break;
        Object.assign(u, saved);
      }
    }
  }
}

// Can side u score a hit on side v at sea?
function canHit(u, v, attacking) {
  const nonAir = v.sub + warships(v) + v.trn;
  const nonSub = air(v) + warships(v) + v.trn;
  const guns = u.dd + u.ca + u.bb + u.bbd + (attacking ? 0 : u.cv + u.cvd);
  if (guns && nonAir + air(v)) return true;
  if (u.sub && nonAir) return true;
  return air(u) > 0 && (nonSub > 0 || (u.dd > 0 && v.sub > 0));
}

/**
 * Fight one battle.
 * cfg: { type:'land'|'sea', att, def, order:{att,def}, rounds (0 = to the end),
 *        keepLand, attSubmerge, defSubmerge, bombard:{bb,ca,landed} }
 * Returns { result, captured, rounds, att, def }, result being
 *   'att' defender eliminated | 'def' attacker eliminated | 'none' both eliminated
 *   'retreat' attacker withdrew | 'stand' neither side can hit the other
 */
export function fight(cfg, rng = Math.random) {
  const a = units(cfg.att), d = units(cfg.def);
  const sea = cfg.type === 'sea';
  const oa = cfg.order?.att ?? DEFAULT_ORDER[cfg.type].att;
  const od = cfg.order?.def ?? DEFAULT_ORDER[cfg.type].def;
  let aDown = 0, dDown = 0, rounds = 0, result = null, shore = 0;

  if (!sea) {
    if (d.aaa && air(a)) {                               // AAA: once, max 3 shots each (p.29)
      let h = roll(Math.min(3 * d.aaa, air(a)), 1, rng);
      const airOrder = oa.filter(t => AIR.has(t));
      while (h-- > 0) for (const t of airOrder) if (take(a, t)) break;
    }
    const b = cfg.bombard;
    if (b) {                                             // one ship per unit landed (p.18)
      const bb = Math.min(b.bb || 0, b.landed || 0);
      const ca = Math.min(b.ca || 0, (b.landed || 0) - bb);
      shore = roll(bb, 4, rng) + roll(ca, 3, rng);       // casualties still defend in round 1
    }
  }

  while (true) {
    if (sea) {
      const aMay = cfg.attSubmerge && !d.dd, dMay = cfg.defSubmerge && !a.dd;
      if (aMay) { aDown += a.sub; a.sub = 0; }
      if (dMay) { dDown += d.sub; d.sub = 0; }
    }
    const an = total(a), dn = total(d);
    if (!an || !dn) {
      if (an) result = 'att';
      else if (dn) result = 'def';
      else if (aDown && dDown) result = 'stand';
      else result = aDown ? 'att' : dDown ? 'def' : 'none';
      break;
    }
    if (!sea && dn === d.aaa) { d.aaa = 0; result = 'att'; break; }  // FAQ, p.29 erratum
    if (sea) {
      const aCan = canHit(a, d, true), dCan = canHit(d, a, false);
      if (!aCan) { result = dCan ? 'retreat' : 'stand'; break; }
      if (!dCan) { d.trn = 0; if (total(d)) { result = 'stand'; break; } continue; } // p.20
    }
    if (cfg.rounds && rounds >= cfg.rounds) { result = 'retreat'; break; }
    rounds++;

    // Submarine surprise strike, cancelled by an enemy destroyer (p.19).
    const aStrike = a.sub > 0 && !d.dd, dStrike = d.sub > 0 && !a.dd;
    if (aStrike || dStrike) {
      const ah = aStrike ? roll(a.sub, 2, rng) : 0, dh = dStrike ? roll(d.sub, 1, rng) : 0;
      if (ah) applyHits(d, { s: ah, a: 0, o: 0 }, od);
      if (dh) applyHits(a, { s: dh, a: 0, o: 0 }, oa);
    }
    // General fire is simultaneous: roll both volleys before removing anything.
    const ah = volley(a, true, rng), dh = volley(d, false, rng);
    if (!aStrike) ah.s = roll(a.sub, 2, rng);
    if (!dStrike) dh.s = roll(d.sub, 1, rng);
    ah.o += shore; shore = 0;
    applyHits(d, ah, od);
    applyHits(a, dh, oa, !sea && cfg.keepLand);
  }
  const captured = !sea && result === 'att' && land(a) > 0;
  a.sub += aDown; d.sub += dDown;
  return { result, captured, rounds, att: a, def: d };
}

export function newTally() {
  return { n: 0, att: 0, def: 0, none: 0, retreat: 0, stand: 0, captured: 0, rounds: 0,
           attLost: 0, defLost: 0, attLeft: units(), defLeft: units(), ends: new Map() };
}

const listing = u => KEYS.filter(k => u[k]).map(k => k + u[k]).join(',');

export function runBattles(cfg, trials, tally = newTally(), rng = Math.random) {
  const a0 = value(units(cfg.att)), d0 = value(units(cfg.def));
  for (let i = 0; i < trials; i++) {
    const r = fight(cfg, rng);
    tally.n++; tally[r.result]++; tally.rounds += r.rounds;
    if (r.captured) tally.captured++;
    tally.attLost += a0 - value(r.att); tally.defLost += d0 - value(r.def);
    for (const k of KEYS) { tally.attLeft[k] += r.att[k]; tally.defLeft[k] += r.def[k]; }
    const key = `${r.result}|${listing(r.att)}|${listing(r.def)}`;
    tally.ends.set(key, (tally.ends.get(key) || 0) + 1);
  }
  return tally;
}

export function summarize(t) {
  const avg = u => Object.fromEntries(KEYS.map(k => [k, u[k] / t.n]));
  return {
    n: t.n, att: t.att / t.n, def: t.def / t.n, none: t.none / t.n, retreat: t.retreat / t.n,
    stand: t.stand / t.n, captured: t.captured / t.n, rounds: t.rounds / t.n,
    attLost: t.attLost / t.n, defLost: t.defLost / t.n, attLeft: avg(t.attLeft), defLeft: avg(t.defLeft),
    ends: [...t.ends].sort((x, y) => y[1] - x[1]).slice(0, 6).map(([key, c]) => {
      const [result, att, def] = key.split('|');
      return { result, att, def, p: c / t.n };
    }),
  };
}

// ---- Strategic and tactical bombing raids (p.16-17) ----

export const TARGETS = {
  major: { name: 'Major complex', max: 20, tac: false },
  minor: { name: 'Minor complex', max: 6, tac: false },
  base:  { name: 'Air or naval base', max: 6, tac: true },
};

export function raid(cfg, rng = Math.random) {
  const t = TARGETS[cfg.target];
  let bmr = cfg.bmr | 0, tac = t.tac ? cfg.tac | 0 : 0, esc = cfg.escorts | 0, int = cfg.interceptors | 0;
  const start = { bmr, tac, esc, int };
  const loseBomber = () => { if (tac) tac--; else if (bmr) bmr--; };
  if (int) {                                             // one round, everything hits on 1
    const ah = roll(bmr + tac + esc, 1, rng), dh = roll(int, 1, rng);
    int = Math.max(0, int - ah);
    for (let i = 0; i < dh; i++) if (esc) esc--; else loseBomber();
  }
  for (let h = roll(bmr + tac, 1, rng); h > 0; h--) loseBomber(); // facility's own AA
  let dmg = 0;
  for (let i = 0; i < bmr; i++) dmg += Math.floor(rng() * 6) + 3; // die + 2
  for (let i = 0; i < tac; i++) dmg += Math.floor(rng() * 6) + 1;
  const room = Math.max(0, t.max - (cfg.existing | 0));
  dmg = Math.min(dmg, room);
  return {
    dmg, maxed: dmg === room,
    attLost: (start.bmr - bmr) * 12 + (start.tac - tac) * 11 + (start.esc - esc) * 10,
    defLost: (start.int - int) * 10,
    bombersLost: start.bmr - bmr + start.tac - tac,
  };
}

export function runRaids(cfg, trials, rng = Math.random) {
  const s = { n: trials, dmg: 0, maxed: 0, attLost: 0, defLost: 0, bombersLost: 0, hist: {} };
  for (let i = 0; i < trials; i++) {
    const r = raid(cfg, rng);
    for (const k of ['dmg', 'maxed', 'attLost', 'defLost', 'bombersLost']) s[k] += Number(r[k]);
    s.hist[r.dmg] = (s.hist[r.dmg] || 0) + 1;
  }
  for (const k of ['dmg', 'maxed', 'attLost', 'defLost', 'bombersLost']) s[k] /= trials;
  for (const k in s.hist) s.hist[k] /= trials;
  return s;
}
