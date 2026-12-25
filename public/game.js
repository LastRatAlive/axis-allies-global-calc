// The game tracker's rules. A game is a list of events; replaying them gives the current state,
// so undo is just replaying without one. The server and the phones both run this file.
// Turn order, objectives, income and capture rules: Europe rulebook, PDF pages 22 to 26 and 36 to 40.
import { UNITS } from './engine.js';
import { BUYERS, FACILITIES } from './buy.js';
import { SETUP } from './setup.js';

export const NAMES = Object.fromEntries(BUYERS.map(b => [b.id, b.name]));
const AXIS = new Set(['germany', 'japan', 'italy']);
export const sideOf = id => AXIS.has(id) ? 'axis' : NAMES[id] ? 'allies' : null;
const NEUTRAL = { dutch: 'Dutch', 'pro-allies': 'Pro-Allies neutral', 'pro-axis': 'Pro-Axis neutral', strict: 'Strict neutral' };
export const ownerName = id => NAMES[id] || NEUTRAL[id];

// ---- The map: "name value", by who controls it at the start. ^ marks the Pacific map. ----
const MAP = {
  germany: 'Germany 5, Western Germany 5, Greater Southern Germany 4, Holland/Belgium 3, Norway 3, Romania 3, Slovakia/Hungary 3, Denmark 2, Poland 2',
  italy: 'Northern Italy 4, Southern Italy 3, Albania 1, Ethiopia 1, Libya 1, Italian Somaliland 0, Sardinia 0, Sicily 0, Tobruk 0',
  japan: '^Japan 8, ^Korea 3, ^Manchuria 3, ^Kiangsu 3, ^Shantung 2, ^Jehol 1, ^Kiangsi 1, ^Kwangsi 1, ^Siam 1, ^Formosa 1, ^Iwo Jima 1, ^Okinawa 1, ^Hainan 0, ^Caroline Islands 0, ^Marianas 0, ^Marshall Islands 0, ^Palau Island 0',
  'soviet-union': 'Russia 3, Caucasus 2, Novgorod 2, Rostov 2, Ukraine 2, Volgograd 2, Western Ukraine 2, Archangel 1, Baltic States 1, Belarus 1, Bryansk 1, Eastern Poland 1, Karelia 1, Kazakhstan 1, Novosibirsk 1, Samara 1, Smolensk 1, Tambov 1, Urals 1, Vologda 1, Bessarabia 0, Nenetsia 0, Turkmenistan 0, Vyborg 0, ^Amur 1, ^Buryatia 1, ^Evenkiyskiy 1, ^Sakha 1, ^Siberia 1, ^Soviet Far East 1, ^Timguska 1, ^Yakut S.S.R. 1, ^Yenisey 1',
  'united-states': 'Eastern United States 20, Central United States 12, Central America 1, Southeastern Mexico 1, West Indies 1, Greenland 0, ^Western United States 10, ^Alaska 2, ^Mexico 2, ^Philippines 2, ^Hawaiian Islands 1, ^Aleutian Islands 0, ^Guam 0, ^Johnston Island 0, ^Line Islands 0, ^Midway 0, ^Wake Island 0',
  china: '^Anhwe 1, ^Chahar 1, ^Hopei 1, ^Hunan 1, ^Kansu 1, ^Kweichow 1, ^Shensi 1, ^Sikang 1, ^Suiyuan 1, ^Szechwan 1, ^Tsinghai 1, ^Yunnan 1',
  'uk-europe': 'United Kingdom 6, Egypt 2, Ontario 2, Quebec 2, Scotland 2, Union of South Africa 2, Alberta/Saskatchewan/Manitoba 1, Anglo-Egyptian Sudan 1, Belgian Congo 1, Gold Coast 1, Kenya 1, New Brunswick/Nova Scotia 1, Nigeria 1, Rhodesia 1, South West Africa 1, Tanganyika Territory 1, Trans-Jordan 1, Alexandria 0, British Guiana 0, British Somaliland 0, Cyprus 0, Gibraltar 0, Iceland 0, Malta 0, Newfoundland/Labrador 0, ^Western Canada 1',
  'uk-pacific': 'West India 2, ^Borneo 4, ^India 3, ^Kwangtung 3, ^Malaya 3, ^Burma 1, ^Shan State 1, ^Ceylon 0, ^Fiji 0, ^Gilbert Islands 0, ^Samoa 0',
  anzac: '^New South Wales 2, ^New Zealand 2, ^Queensland 2, ^Northern Territory 1, ^South Australia 1, ^Victoria 1, ^Western Australia 1, ^New Britain 0, ^New Guinea 0, ^Solomon Islands 0',
  france: 'France 4, Southern France 3, Normandy/Bordeaux 2, Algeria 1, French Central Africa 1, French Equatorial Africa 1, French Madagascar 1, French West Africa 1, Morocco 1, Syria 1, Tunisia 1, French Guiana 0, ^French Indo-China 2, ^New Hebrides 0',
  dutch: '^Java 4, ^Sumatra 4, ^Celebes 3, ^Dutch New Guinea 0, Suriname 0',
  'pro-allies': 'Brazil 2, Greece 2, Persia 2, Yugoslavia 2, Crete 0, Eastern Persia 0, Eire 0, Northwest Persia 0',
  'pro-axis': 'Finland 2, Iraq 2, Bulgaria 1',
  strict: 'Sweden 3, Argentina 2, Chile 2, Saudi Arabia 2, Spain 2, Turkey 2, Venezuela 2, Angola 1, Mozambique 1, Portugal 1, Afghanistan 0, Bolivia 0, Colombia 0, Ecuador 0, Liberia 0, Paraguay 0, Peru 0, Portuguese Guinea 0, Rio de Oro 0, Sierra Leone 0, Switzerland 0, Uruguay 0, ^Buyant-Uhaa 0, ^Central Mongolia 0, ^Dzavhan 0, ^Olgiy 0, ^Tsagaan-Olom 0, ^Ulaanbaatar 0',
};
const CHINESE = ['Manchuria', 'Kiangsu', 'Shantung', 'Jehol', 'Kiangsi', 'Kwangsi']; // Japanese-held at the start
export const LAND = new Map(Object.entries(MAP).flatMap(([owner, list]) => list.split(', ').map(s => {
  const [, sea, name, value] = /^(\^?)(.+) (\d+)$/.exec(s);
  return [name, { name, value: Number(value), map: sea ? 'pacific' : 'europe', owner, original: CHINESE.includes(name) ? 'china' : owner }];
})));
export const CAPITAL = { germany: 'Germany', 'soviet-union': 'Russia', japan: 'Japan', 'united-states': 'Eastern United States', 'uk-europe': 'United Kingdom', 'uk-pacific': 'India', italy: 'Southern Italy', anzac: 'New South Wales', france: 'France' };
const CITIES = {
  europe: ['Germany', 'Southern Italy', 'Poland', 'France', 'United Kingdom', 'Novgorod', 'Volgograd', 'Russia', 'Egypt', 'Ontario', 'Eastern United States'],
  pacific: ['Japan', 'Kiangsu', 'Kwangtung', 'Philippines', 'Hawaiian Islands', 'Western United States', 'India', 'New South Wales'],
};

// ---- Factories and bases ----
export const KINDS = { factory: 'factory', air: 'air base', naval: 'naval base' };
const BUILDS = { minor: 'factory', major: 'factory', upgrade: 'factory', air: 'air', naval: 'naval' };
function startingFacilities() {
  const out = Object.fromEntries([...LAND.keys()].map(n => [n, { factory: null, air: false, naval: false, damage: { factory: 0, air: 0, naval: 0 } }]));
  for (const p of SETUP) for (const m of p.maps) for (const x of m.spots) {
    const f = out[x.place]; if (!f) continue;
    f.factory = /(major|minor) factory/.exec(x.units)?.[1] || f.factory;
    f.air ||= /air base/.test(x.units); f.naval ||= /naval base/.test(x.units);
  }
  return out;
}
export const maxDamage = (f, what) => what === 'factory' && f.factory === 'major' ? 20 : 6;
export const label = (f, what) => what === 'factory' ? `${f.factory} factory` : KINDS[what];
// Every facility on ground that passes the test.
export const facilities = (s, test) => Object.entries(s.fac).filter(([place]) => test(s.control[place])).flatMap(([place, f]) => Object.keys(KINDS).filter(k => f[k]).map(what => ({ place, what, name: label(f, what), damage: f.damage[what], max: maxDamage(f, what) })));
// What the Buy tab needs. Damage past a factory's own capacity can't eat into another factory's.
export function factoriesOf(s, id) {
  const r = { major: 0, minor: 0, damage: 0 };
  for (const x of facilities(s, o => o === id)) if (x.what === 'factory') { const k = s.fac[x.place].factory; r[k]++; r.damage += Math.min(x.damage, k === 'major' ? 10 : 3); }
  return r;
}
// Where a purchased facility may go: ground held since before this turn. Islands and coastlines are left to the players.
export function canBuild(s, id, item, place) {
  const t = LAND.get(place), f = s.fac[place];
  if (!t || s.control[place] !== id) return false;
  if (item === 'air' || item === 'naval') return !f[item];
  if (item === 'minor') return !f.factory && t.value >= 2;
  if (t.original !== id || t.value < 3) return false;
  return item === 'major' ? !f.factory : f.factory === 'minor' && !f.damage.factory;
}

// ---- Reading the state ----
export const holds = (s, id, ...places) => places.every(p => s.control[p] === id);
export const sideHolds = (s, side, ...places) => places.every(p => sideOf(s.control[p]) === side);
export const capitalLost = (s, id) => !!CAPITAL[id] && sideOf(s.control[CAPITAL[id]]) !== sideOf(id);
export const production = (s, id) => { let n = 0; for (const t of LAND.values()) if (s.control[t.name] === id) n += t.value; return n; };
export const axisCities = (s, map) => CITIES[map].filter(p => sideOf(s.control[p]) === 'axis').length;
export const burmaRoad = s => sideHolds(s, 'allies', 'India', 'Burma', 'Yunnan', 'Szechwan');
const usAtWar = s => s.war.usJapan || s.war.usEurope;

export const WARS = { sovietEurope: 'Soviet Union at war with Germany or Italy', japanUk: 'Japan at war with the UK and ANZAC', usJapan: 'US at war with Japan', usEurope: 'US at war with Germany or Italy' };

// The wars each power can start or be drawn into, as shown on its turn card. Only wars that change a bonus,
// a restriction or the US factories are tracked.
const EURO = 'Germany or Italy';
export const WAR_CHOICES = {
  germany: [['sovietEurope', 'the Soviet Union'], ['usEurope', 'the US']], italy: [['sovietEurope', 'the Soviet Union'], ['usEurope', 'the US']],
  'soviet-union': [['sovietEurope', EURO]], japan: [['japanUk', 'the UK and ANZAC'], ['usJapan', 'the US']],
  'united-states': [['usJapan', 'Japan'], ['usEurope', EURO]], 'uk-pacific': [['japanUk', 'Japan']], uk: [['japanUk', 'Japan']], anzac: [['japanUk', 'Japan']],
};

// National objectives. due(s) is what the map and the war switches say; ask = something only the board can show
// (ships, land units), so it is offered when possible but never ticked for the players. Every one can be overruled when collecting.
const each = (places, ipcs, id, due) => places.map(p => ({ id: `${id}-${p}`, ipcs, text: p, due: s => due(s, p) }));
const OIL = ['Iraq', 'Persia', 'Northwest Persia'];
const westernWar = s => s.war.japanUk || s.war.usJapan;
const originals = id => [...LAND.values()].filter(t => t.original === id).map(t => t.name);
export const BONUSES = {
  germany: [
    { id: 'trade', ipcs: 5, text: 'Not at war with the Soviet Union', due: s => !s.war.sovietEurope },
    ...each(['Novgorod', 'Volgograd', 'Russia'], 5, 'city', (s, p) => s.war.sovietEurope && holds(s, 'germany', p)),
    { id: 'caucasus', ipcs: 5, text: 'Axis controls Caucasus', due: s => s.war.sovietEurope && sideHolds(s, 'axis', 'Caucasus') },
    { id: 'egypt', ipcs: 5, text: 'A German land unit is in Axis-controlled Egypt', ask: true, due: s => sideHolds(s, 'axis', 'Egypt') },
    { id: 'iron', ipcs: 5, text: 'Germany controls Denmark and Norway, and Sweden isn’t pro-Allies or Allied', due: s => holds(s, 'germany', 'Denmark', 'Norway') && sideOf(s.control.Sweden) !== 'allies' && s.control.Sweden !== 'pro-allies' },
    ...each(OIL, 2, 'oil', (s, p) => holds(s, 'germany', p)),
  ],
  'soviet-union': [
    { id: 'lend-lease', ipcs: 5, text: 'No Axis warships in sea zone 125, Soviets hold Archangel, and no Allied units in original Soviet territory', ask: true, due: s => s.war.sovietEurope && holds(s, 'soviet-union', 'Archangel') },
    { id: 'spread', text: '3 for each Soviet-held territory that was German, Italian or pro-Axis', ipcs: s => 3 * spread(s), due: s => s.war.sovietEurope && spread(s) > 0 },
    { id: 'berlin', ipcs: 10, text: 'First time holding Berlin (once per game)', due: s => s.war.sovietEurope && !s.once.berlin && holds(s, 'soviet-union', 'Germany') },
  ],
  japan: [
    { id: 'trade', ipcs: 10, text: 'Not at war with the US, hasn’t attacked French Indo-China, and made no unprovoked declaration on the UK and ANZAC', due: s => !s.war.usJapan && !s.war.japanUk && !holds(s, 'japan', 'French Indo-China') },
    { id: 'perimeter', ipcs: 5, text: 'Axis controls Guam, Midway, Wake, Gilbert and Solomon Islands', due: s => westernWar(s) && sideHolds(s, 'axis', 'Guam', 'Midway', 'Wake Island', 'Gilbert Islands', 'Solomon Islands') },
    ...each(['India', 'New South Wales', 'Hawaiian Islands', 'Western United States'], 5, 'city', (s, p) => westernWar(s) && sideHolds(s, 'axis', p)),
    { id: 'islands', ipcs: 5, text: 'Axis controls Sumatra, Java, Borneo and Celebes', due: s => westernWar(s) && sideHolds(s, 'axis', 'Sumatra', 'Java', 'Borneo', 'Celebes') },
  ],
  'united-states': [
    { id: 'home', ipcs: 10, text: 'At war, and holds Eastern, Central and Western United States', due: s => usAtWar(s) && holds(s, 'united-states', 'Eastern United States', 'Central United States', 'Western United States') },
    { id: 'pacific', ipcs: 5, text: 'At war, and holds Alaska, Aleutian, Hawaiian, Johnston and Line Islands', due: s => usAtWar(s) && holds(s, 'united-states', 'Alaska', 'Aleutian Islands', 'Hawaiian Islands', 'Johnston Island', 'Line Islands') },
    { id: 'americas', ipcs: 5, text: 'At war, and holds Mexico, Southeastern Mexico, Central America and West Indies', due: s => usAtWar(s) && holds(s, 'united-states', 'Mexico', 'Southeastern Mexico', 'Central America', 'West Indies') },
    { id: 'philippines', ipcs: 5, text: 'At war, and holds the Philippines', due: s => usAtWar(s) && holds(s, 'united-states', 'Philippines') },
    { id: 'france', ipcs: 5, text: 'At war, and a US land unit is in France', ask: true, due: usAtWar },
  ],
  china: [{ id: 'burma', ipcs: 6, text: 'Burma Road open: Allies hold India, Burma, Yunnan and Szechwan', due: burmaRoad }],
  'uk-europe': [{ id: 'empire', ipcs: 5, text: 'Holds every original territory in its European economy', due: s => holds(s, 'uk-europe', ...originals('uk-europe')) }],
  'uk-pacific': [{ id: 'malaya', ipcs: 5, text: 'At war with Japan, and holds Kwangtung and Malaya', due: s => s.war.japanUk && holds(s, 'uk-pacific', 'Kwangtung', 'Malaya') }],
  italy: [
    { id: 'sea', ipcs: 5, text: 'No Allied surface warships in sea zones 92 to 99', ask: true, due: () => true },
    { id: 'empire', ipcs: 5, text: 'Axis holds 3 of Gibraltar, Southern France, Greece and Egypt', due: s => ['Gibraltar', 'Southern France', 'Greece', 'Egypt'].filter(p => sideHolds(s, 'axis', p)).length >= 3 },
    { id: 'africa', ipcs: 5, text: 'Axis holds Morocco, Algeria, Tunisia, Libya, Tobruk and Alexandria', due: s => sideHolds(s, 'axis', 'Morocco', 'Algeria', 'Tunisia', 'Libya', 'Tobruk', 'Alexandria') },
    ...each(OIL, 2, 'oil', (s, p) => holds(s, 'italy', p)),
  ],
  anzac: [
    { id: 'home', ipcs: 5, text: 'At war with Japan, Allies hold Malaya, and ANZAC holds all its original territories', due: s => s.war.japanUk && sideHolds(s, 'allies', 'Malaya') && holds(s, 'anzac', ...originals('anzac')) },
    { id: 'islands', ipcs: 5, text: 'At war with Japan, and Allies hold Dutch New Guinea, New Guinea, New Britain and the Solomons', due: s => s.war.japanUk && sideHolds(s, 'allies', 'Dutch New Guinea', 'New Guinea', 'New Britain', 'Solomon Islands') },
  ],
  france: [],
};
function spread(s) { return [...LAND.values()].filter(t => ['germany', 'italy', 'pro-axis'].includes(t.original) && holds(s, 'soviet-union', t.name)).length; }
// Ticked without asking: the map and the war switches settle it.
export const automatic = (s, b) => !b.ask && !!b.due(s);
export const bonusValue = (s, b) => typeof b.ipcs === 'function' ? b.ipcs(s) : b.ipcs;

// ---- Turn order ----
const slot = (id, extra) => ({ id, name: NAMES[id], econs: [id], ...extra });
const FAR_EAST = () => slot('soviet-union', { id: 'far-east', note: 'Far East forces only', partial: true });
const ORDER = {
  opening: () => [FAR_EAST()],
  europe: () => ['germany', 'soviet-union', 'united-states', 'uk-europe', 'italy', 'france'].map(id => slot(id)),
  pacific: () => ['japan', 'united-states', 'china', 'uk-pacific', 'anzac'].map(id => slot(id)),
  all: () => ['germany', 'soviet-union', 'japan', 'united-states', 'china', 'uk', 'italy', 'anzac', 'france']
    .map(id => id === 'uk' ? { id, name: 'United Kingdom', econs: ['uk-europe', 'uk-pacific'] } : slot(id)),
};
export const LANE_NAMES = { opening: 'Before both boards start', europe: 'Europe board', pacific: 'Pacific board', all: 'Both boards' };
const lane = (id, t) => ({ slots: ORDER[id](), i: 0, since: t });
function startRound(s, t) {
  s.split = s.splitNext;
  s.lanes = s.split ? { opening: lane('opening', t), europe: lane('europe', null), pacific: lane('pacific', null) } : { all: lane('all', t) };
  s.times[s.round] ||= { start: t - s.breaks, both: null, end: null, boards: {}, turns: [] };
}
// ---- Time ----
// Two boards run side by side, so a round lasts from its start to its last turn, less breaks: never the sum of its turns.
export function roundTimes(s, at) {
  return Object.entries(s.times).map(([n, r]) => ({ n: Number(n), done: r.end !== null, ms: Math.max(0, (r.end ?? (s.pausedAt ?? at) - s.breaks) - r.start), boards: r.boards }));
}
export const average = list => list.length ? list.reduce((n, x) => n + x, 0) / list.length : null;
// One row per kind of turn. A power that plays on each board gets a row for each, because those turns overlap.
const TWO_BOARDS = ['united-states', 'uk'], BOARD = { opening: 'Far East', europe: 'Europe', pacific: 'Pacific', all: 'both boards' };
export function turnTimes(s) {
  const rows = new Map(), split = new Set(Object.values(s.times).flatMap(r => r.turns).filter(x => x.lane === 'europe' || x.lane === 'pacific').map(x => x.power));
  for (const [n, r] of Object.entries(s.times)) for (const x of r.turns) {
    const apart = x.lane === 'opening' || TWO_BOARDS.includes(x.power) && split.has(x.power), key = `${x.power}${apart ? `:${x.lane}` : ''}`;
    if (!rows.has(key)) rows.set(key, { key, name: `${powerName(x.power)}${apart ? ` (${BOARD[x.lane]})` : ''}`, rounds: {} });
    rows.get(key).rounds[n] = x.ms;
  }
  return [...rows.values()].map(x => ({ ...x, avg: average(Object.values(x.rounds)) })).sort((a, b) => b.avg - a.avg);
}
export const lastTurns = (s, laneId, n) => Object.values(s.times).flatMap(r => r.turns).filter(x => x.lane === laneId).slice(-n);
export const current = (s, id) => { const l = s.lanes[id]; return l && l.since !== null ? l.slots[l.i] : undefined; };
export const roundDone = s => Object.values(s.lanes).every(l => l.i >= l.slots.length);
export const turnKey = (s, id) => `${s.round}:${id}:${current(s, id)?.id}`;
// The US plays on both boards but has one treasury, so it collects when its second board finishes.
export function collects(s, laneId) {
  const c = current(s, laneId);
  if (!c || c.partial) return [];
  if (c.id === 'united-states' && s.split) {
    const other = s.lanes[laneId === 'europe' ? 'pacific' : 'europe'];
    if (other.slots.findIndex(x => x.id === c.id) >= other.i) return [];
  }
  return c.econs;
}

// ---- Captures ----
const seat = (c, place) => c.econs.length === 1 && !c.econs[0].startsWith('uk') ? c.econs[0] : economyFor('uk-europe', place);
// The UK is one power: what it takes goes to the economy of the map it is on. Western Canada and West India are the exceptions.
export function economyFor(id, place) {
  if (!id.startsWith('uk')) return id;
  const t = LAND.get(place);
  return t.original.startsWith('uk') ? t.original : t.map === 'pacific' ? 'uk-pacific' : 'uk-europe';
}
export function canTake(s, c, place) {
  const t = LAND.get(place), by = c.econs[0], now = s.control[place];
  if (sideOf(now) === sideOf(by)) return false;
  if (by === 'china') return t.original === 'china' || place === 'Kwangtung' || place === 'Burma';
  if (now === 'dutch') return sideOf(by) === 'axis' || by === 'anzac' || by.startsWith('uk');
  return true;
}
// A strict neutral, or a power the switches say you aren't at war with: possible, but not the likely pick.
export function unlikely(s, c, place) {
  const a = c.econs[0], b = s.control[place], pair = (x, y) => (x.includes(a) && y.includes(b)) || (y.includes(a) && x.includes(b));
  const euro = ['germany', 'italy'];
  return b === 'strict' || (!s.war.sovietEurope && pair(['soviet-union'], euro)) || (!s.war.usEurope && pair(['united-states'], euro)) || (!s.war.usJapan && pair(['united-states'], ['japan']))
    || (!s.war.japanUk && pair(['japan'], ['uk-europe', 'uk-pacific', 'anzac', 'dutch']) && b !== 'japan');
}
function take(s, c, places) {
  const notes = [];
  const capitals = new Map(Object.entries(CAPITAL).map(([id, p]) => [p, id]));
  for (const place of places) if (!canTake(s, c, place)) fail(`${place} can’t be captured by ${c.name}.`);
  const taken = places.map(place => ({ place, by: seat(c, place), home: LAND.get(place).original, from: s.control[place] }));
  for (const t of taken) s.control[t.place] = t.by;
  // Capitals first: who holds them decides whether everything else is captured or liberated.
  for (const t of taken) {
    const lost = capitals.get(t.place);
    if (!lost) continue;
    if (sideOf(lost) !== sideOf(t.by)) {
      const loot = s.money[lost];
      s.money[lost] = 0; s.money[t.by] += loot;
      notes.push(`${NAMES[t.by]} captured ${t.place} and took ${loot} IPCs from ${NAMES[lost]}`);
    } else {
      for (const x of LAND.values()) if (x.original === lost && sideOf(s.control[x.name]) === sideOf(lost)) s.control[x.name] = lost;
      notes.push(`${t.place} liberated: ${NAMES[lost]} is back in business`);
      if (lost === 'france' && !s.once.freeFrance) { s.once.freeFrance = true; notes.push('France now places up to 12 IPCs of free French units in France (once per game)'); }
    }
  }
  for (const t of taken) {
    if (capitals.has(t.place)) continue;
    if (sideOf(t.home) === sideOf(t.by) && !capitalLost(s, t.home)) s.control[t.place] = t.home;
    notes.push(s.control[t.place] === t.by ? `${NAMES[t.by]} captured ${t.place}` : `${t.place} liberated for ${NAMES[s.control[t.place]]}`);
  }
  for (const t of taken) {
    const f = s.fac[t.place];
    if (t.home === 'china' && f.factory && sideOf(t.by) === 'allies') { f.factory = null; f.damage.factory = 0; notes.push(`The factory in ${t.place} is removed`); }
    else if (f.factory === 'major' && s.control[t.place] !== t.home) { f.factory = 'minor'; f.damage.factory = Math.min(6, f.damage.factory); notes.push(`The factory in ${t.place} is now minor`); }
  }
  return notes;
}

// ---- Events ----
export class GameError extends Error {}
function fail(message) { throw new GameError(message); }
const has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
const whole = (n, max = 999) => Number.isInteger(n) && n >= 0 && n <= max ? n : fail('That number isn’t valid.');
const obj = o => o === undefined ? {} : o && typeof o === 'object' && !Array.isArray(o) ? o : fail('That entry isn’t valid.');
const list = a => a === undefined ? [] : Array.isArray(a) && a.length <= 200 && new Set(a).size === a.length ? a : fail('That entry isn’t valid.');

const RUN = {
  buy(s, e) {
    if (!has(NAMES, e.who)) fail('Unknown power.');
    if (capitalLost(s, e.who)) fail(`${NAMES[e.who]} can’t buy while its capital is held by the enemy.`);
    const cost = whole(e.cost), items = obj(e.items);
    for (const [k, n] of Object.entries(items)) { if (!has(UNITS, k) && !has(FACILITIES, k)) fail('Unknown unit.'); whole(n, 99); }
    if (cost > s.money[e.who]) fail(`${NAMES[e.who]} has only ${s.money[e.who]} IPCs.`);
    s.money[e.who] -= cost;
    row(s, e.who).spent += cost;
    for (const k of Object.keys(BUILDS)) if (items[k]) { const p = s.pending[e.who] ||= {}; p[k] = (p[k] || 0) + items[k]; }
    const bought = Object.entries(items).filter(([, n]) => n).map(([k, n]) => `${n} ${(UNITS[k] || FACILITIES[k]).name}`).join(', ');
    return [`${NAMES[e.who]} spent ${cost} IPCs${bought ? `: ${bought}` : ''}`];
  },
  end(s, e, t) {
    const l = has(s.lanes, e.lane) && s.lanes[e.lane], c = l && current(s, e.lane);
    if (!c || e.turn !== turnKey(s, e.lane)) fail('Someone already ended that turn.');
    const places = list(e.captures);
    if (!places.every(p => LAND.has(p))) fail('Unknown territory.');
    // New facilities can't go on ground captured this turn, so they are placed first.
    const built = list(e.built).map(b => {
      const { item, place } = obj(b), id = c.econs.find(x => s.pending[x]?.[item] > 0 && canBuild(s, x, item, place));
      if (!has(BUILDS, item) || !id) fail(`That ${has(FACILITIES, item) ? FACILITIES[item].name.toLowerCase() : 'facility'} can’t go there.`);
      const f = s.fac[place];
      if (BUILDS[item] === 'factory') f.factory = item === 'minor' ? 'minor' : 'major'; else f[item] = true;
      s.pending[id][item]--;
      return `${NAMES[id]} built a ${label(f, BUILDS[item])} in ${place}`;
    });
    const pays = collects(s, e.lane), notes = [...built, ...take(s, c, places)];
    const chosen = obj(e.bonus), convoy = obj(e.convoy);
    for (const id of pays) {
      if (capitalLost(s, id)) { row(s, id).income = 0; notes.push(`${NAMES[id]} collects nothing: its capital is held by the enemy`); continue; }
      const picks = list(chosen[id]).map(b => BONUSES[id].find(x => x.id === b) || fail('Unknown bonus.'));
      const base = production(s, id), extra = picks.reduce((n, b) => n + bonusValue(s, b), 0), sunk = whole(convoy[id] ?? 0);
      const got = Math.max(0, base + extra - sunk);
      if (id === 'soviet-union' && picks.some(b => b.id === 'berlin')) s.once.berlin = true;
      s.money[id] += got;
      row(s, id).income += got;
      notes.push(`${NAMES[id]} collected ${got} IPCs (${base} territory${extra ? `, ${extra} bonus` : ''}${sunk ? `, −${sunk} convoys` : ''})`);
    }
    const ms = Math.max(0, t - l.since);
    l.i++; l.since = t;
    const time = s.times[s.round], done = t - s.breaks;
    time.turns.push({ power: powerOf(c.econs[0]), name: c.name, lane: e.lane, ms });
    if (e.lane === 'opening') time.both = done;
    else if (s.split && l.i >= l.slots.length) time.boards[e.lane] = Math.max(0, done - time.both);
    if (roundDone(s)) time.end = done;
    if (e.lane === 'opening') { s.lanes.europe.since = t; s.lanes.pacific.since = t; }
    return [`${c.name}${c.partial ? ' (Far East)' : s.split ? ` (${e.lane === 'europe' ? 'Europe' : 'Pacific'})` : ''} finished in ${span(ms)}`, ...notes];
  },
  // Bring a power that hasn't played yet to the front, e.g. the US out of turn.
  jump(s, e, t) {
    const l = has(s.lanes, e.lane) && s.lanes[e.lane], c = l && current(s, e.lane);
    if (!c || e.turn !== turnKey(s, e.lane)) fail('The turn has already moved on.');
    const at = l.slots.findIndex((x, i) => i > l.i && x.id === e.to);
    if (at < 0) fail('That power has already played.');
    const [x] = l.slots.splice(at, 1);
    l.slots.splice(l.i, 0, x);
    l.since = t;
    return [`${x.name} plays now, before ${c.name}`];
  },
  round(s, e, t) {
    if (!roundDone(s) || e.round !== s.round) fail('That round isn’t finished yet.');
    s.round++;
    startRound(s, t);
    return [`Round ${s.round} started`];
  },
  split(s, e, t) {
    if (typeof e.on !== 'boolean') fail('That entry isn’t valid.');
    s.splitNext = e.on;
    const untouched = Object.values(s.lanes).every(l => l.i === 0) && s.split !== e.on;
    if (untouched) startRound(s, t);
    return [`Boards ${e.on ? 'split: two turns at once' : 'merged: one turn at a time'}${untouched || s.split === e.on ? '' : ', from next round'}`];
  },
  war(s, e) {
    if (!has(WARS, e.war) || typeof e.on !== 'boolean') fail('That entry isn’t valid.');
    const before = usAtWar(s);
    s.war[e.war] = e.on;
    if (!before && usAtWar(s)) for (const p of ['Eastern United States', 'Central United States', 'Western United States']) if (s.control[p] === 'united-states' && s.fac[p].factory) s.fac[p].factory = 'major';
    return [`${WARS[e.war]}: ${e.on ? 'yes' : 'no'}`, ...(!before && usAtWar(s) ? ['The three US factories become major for free'] : [])];
  },
  raid(s, e) {
    const f = has(s.fac, e.place) && s.fac[e.place];
    if (!has(NAMES, e.by) || !f || !has(KINDS, e.what) || !f[e.what]) fail('There’s nothing there to bomb.');
    if (sideOf(s.control[e.place]) === sideOf(e.by)) fail('That belongs to your own side.');
    const max = maxDamage(f, e.what), was = f.damage[e.what];
    f.damage[e.what] = Math.min(max, was + whole(e.hits, 200));
    const now = f.damage[e.what];
    return [`${NAMES[e.by]} bombed the ${label(f, e.what)} in ${e.place}: ${now - was} damage, now ${now} of ${max}`, ...(e.what !== 'factory' && was < 3 && now >= 3 ? [`The ${KINDS[e.what]} in ${e.place} is out of action`] : [])];
  },
  repair(s, e) {
    const f = has(s.fac, e.place) && s.fac[e.place];
    if (!f || !has(KINDS, e.what) || !has(NAMES, e.who) || s.control[e.place] !== e.who) fail('That can’t be repaired.');
    if (capitalLost(s, e.who)) fail(`${NAMES[e.who]} can’t repair while its capital is held by the enemy.`);
    const n = whole(e.n);
    if (!n || n > f.damage[e.what]) fail(`It has ${f.damage[e.what]} damage.`);
    if (n > s.money[e.who]) fail(`${NAMES[e.who]} has only ${s.money[e.who]} IPCs.`);
    f.damage[e.what] -= n; s.money[e.who] -= n;
    return [`${NAMES[e.who]} repaired ${n} damage to the ${label(f, e.what)} in ${e.place} for ${n} IPCs`];
  },
  facility(s, e) {
    const f = has(s.fac, e.place) && s.fac[e.place];
    if (!f || !has(KINDS, e.what) || (e.what === 'factory' ? ![null, 'minor', 'major'].includes(e.to) : typeof e.to !== 'boolean')) fail('That entry isn’t valid.');
    f[e.what] = e.to;
    f.damage[e.what] = e.to ? Math.min(f.damage[e.what], maxDamage(f, e.what)) : 0;
    return [`Correction: ${e.place} has ${e.to ? `a ${label(f, e.what)}` : `no ${KINDS[e.what]}`}`];
  },
  fix(s, e) {
    const t = LAND.get(e.place);
    if (!t || !(has(NAMES, e.to) || has(NEUTRAL, e.to))) fail('That entry isn’t valid.');
    s.control[t.name] = e.to;
    return [`Correction: ${t.name} belongs to ${ownerName(e.to)}`];
  },
  money(s, e) {
    if (!has(NAMES, e.who)) fail('Unknown power.');
    const was = s.money[e.who]; s.money[e.who] = whole(e.ipcs);
    return [`Correction: ${NAMES[e.who]} has ${e.ipcs} IPCs (was ${was})`];
  },
  pause(s, e, t) { s.pausedAt = t; return ['Clock paused']; },
  resume(s) { fail('The clock is already running.'); },
};
export const span = ms => { const m = Math.round(ms / 60000); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`; };
export const spentThisRound = (s, id) => s.rounds[s.round]?.[id]?.spent || 0;
const row = (s, id) => { const r = s.rounds[s.round] ||= {}; return r[id] ||= { income: 0, spent: 0 }; };

export function begin(e) {
  const s = { round: 1, split: e.split !== false, splitNext: e.split !== false, pausedAt: null, lanes: {}, war: {}, once: {}, breaks: 0, times: {}, rounds: {}, pending: {}, hold: {}, won: null, fac: startingFacilities(),
    money: Object.fromEntries(BUYERS.map(b => [b.id, b.ipcs])), control: Object.fromEntries([...LAND.values()].map(t => [t.name, t.owner])) };
  startRound(s, e.at);
  return s;
}
// ---- Winning (Europe rulebook, PDF pages 27 and 35) ----
// Reach a goal, keep it until the power that reached it starts its next turn, and hold one of your own capitals.
export const GOALS = {
  europe: { side: 'axis', need: 8, label: 'Axis cities, Europe', what: 'Europe victory cities', count: s => axisCities(s, 'europe') },
  pacific: { side: 'axis', need: 6, label: 'Axis cities, Pacific', what: 'Pacific victory cities', count: s => axisCities(s, 'pacific') },
  allies: { side: 'allies', need: 3, label: 'Axis capitals taken', what: 'Axis capitals (Berlin, Rome and Tokyo)', count: s => ['Germany', 'Southern Italy', 'Japan'].filter(p => sideOf(s.control[p]) === 'allies').length },
};
const HOME = { axis: ['Germany', 'Southern Italy', 'Japan'], allies: ['Eastern United States', 'United Kingdom', 'France', 'Russia'] };
const HOME_NAMES = { axis: 'Berlin, Rome or Tokyo', allies: 'Washington, London, Paris or Moscow' };
const powerOf = id => id.startsWith('uk') ? 'uk' : id;
export const powerName = id => id === 'uk' ? 'United Kingdom' : NAMES[id];
const SIDE = { axis: 'The Axis', allies: 'The Allies' };
function judge(s, actor) {
  const lines = [];
  for (const [k, g] of Object.entries(GOALS)) {
    const n = g.count(s), hold = s.hold[k], home = HOME[g.side].some(p => sideOf(s.control[p]) === g.side);
    if (n < g.need) {
      if (hold) { delete s.hold[k]; if (!s.won) lines.push(`${SIDE[g.side]} no longer hold${g.side === 'axis' ? 's' : ''} ${g.need} ${g.what}`); }
      continue;
    }
    if (!hold) {
      // If the last city came from a correction, the round runs from whoever is recorded as its owner.
      s.hold[k] = { by: actor && sideOf(actor === 'uk' ? 'uk-europe' : actor) === g.side ? actor : g.side === 'axis' ? 'germany' : 'united-states', round: s.round, full: false };
      lines.push(`${SIDE[g.side]} now hold${g.side === 'axis' ? 's' : ''} ${n} ${g.what}. It’s a win if that’s still true when ${powerName(s.hold[k].by)} starts its next turn`);
      continue;
    }
    if (!hold.full && s.round > hold.round) hold.full = Object.keys(s.lanes).some(id => { const c = current(s, id); return c && !c.partial && powerOf(c.econs[0]) === hold.by; });
    if (hold.full && home && !s.won) { s.won = { side: g.side, goal: k, round: s.round }; lines.push(`${SIDE[g.side]} win${g.side === 'axis' ? 's' : ''} the game, having held ${g.need} ${g.what} for a full round`); }
  }
  return lines;
}
export const standing = s => Object.entries(s.hold).filter(() => !s.won).map(([k, h]) => { const g = GOALS[k];
  return h.full ? `${SIDE[g.side]} held ${g.need} ${g.what} for a full round, but need${g.side === 'axis' ? 's' : ''} ${HOME_NAMES[g.side]} to win.` : `${SIDE[g.side]} hold${g.side === 'axis' ? 's' : ''} ${g.count(s)} ${g.what}. It’s a win if that’s still true when ${powerName(h.by)} starts its next turn.`; });
export const winner = s => s.won ? `${SIDE[s.won.side]} win${s.won.side === 'axis' ? 's' : ''}!` : '';

// Changes the state it is given. Returns the lines for the log.
export function apply(s, e) {
  const c = e.type === 'end' && has(s.lanes, e.lane) ? current(s, e.lane) : null;
  const actor = c ? powerOf(c.econs[0]) : e.type === 'fix' && has(NAMES, e.to) ? powerOf(e.to) : null;
  return [...run(s, e), ...judge(s, actor)];
}
function run(s, e) {
  if (!has(RUN, e.type)) fail('Unknown entry.');
  if (s.pausedAt !== null) {
    // Clocks stop while paused: resuming moves every start time along by the length of the break.
    if (e.type === 'pause') fail('The clock is already paused.');
    if (e.type === 'resume') {
      const gap = e.at - s.pausedAt;
      for (const l of Object.values(s.lanes)) if (l.since !== null) l.since += gap;
      s.breaks += gap;
      s.pausedAt = null;
      return [`Clock restarted after ${span(gap)}`];
    }
    return RUN[e.type](s, e, s.pausedAt);
  }
  return RUN[e.type](s, e, e.at);
}
// events[0] is always the start. Undone events stay in the list, marked void.
export function replay(events) {
  const s = begin(events[0]), log = [{ id: events[0].id, at: events[0].at, type: 'start', round: 1, lines: ['Game started'] }];
  for (const e of events.slice(1)) {
    const x = { id: e.id, at: e.at, type: e.type, lane: e.lane, who: e.who, round: s.round, edited: !!e.edited, void: !!e.void };
    log.push({ ...x, lines: e.void ? e.lines : apply(s, e) });
  }
  return { state: s, log };
}
