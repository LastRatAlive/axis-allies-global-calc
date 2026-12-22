// Starting units for the combined Global game: the two games' setup charts, plus the
// changes the Global rules make to them (Europe rulebook, PDF pages 36 and 40).
export const CHARTS = {
  europe: {
    italy: `Southern Italy: 6 infantry, 2 AAA, 2 fighter, air base, naval base, minor IC
Northern Italy: 2 infantry, 2 artillery, 1 tank, 2 AAA, 1 strategic bomber, major IC
Albania: 2 infantry, 1 tank
Libya: 1 infantry, 1 artillery
Tobruk: 3 infantry, 1 mechanized infantry, 1 artillery, 1 tank
Italian Somaliland: 1 infantry
Ethiopia: 2 infantry, 1 artillery
SZ 95: 1 transport, 1 submarine, 1 destroyer, 1 cruiser
SZ 96: 1 transport, 1 destroyer
SZ 97: 1 transport, 1 cruiser, 1 battleship`,
    germany: `Germany: 11 infantry, 3 artillery, 3 AAA, 1 tactical bomber, 2 strategic bombers, major IC
Western Germany: 3 infantry, 4 mechanized infantry, 1 artillery, 3 AAA, 2 fighters, 3 tactical bombers, air base, naval base, major IC
Denmark: 2 infantry
Norway: 3 infantry, 1 fighter
Holland/Belgium: 4 infantry, 2 artillery, 3 tanks, 1 fighter
Greater Southern Germany: 6 infantry, 2 artillery, 3 tanks
Slovakia/Hungary: 2 infantry, 1 tank, 1 fighter
Romania: 2 infantry, 1 tank
Poland: 3 infantry, 1 tank, 1 tactical bomber
SZ 103: 1 submarine
SZ 108: 1 submarine
SZ 113: 1 battleship
SZ 114: 1 transport, 1 cruiser
SZ 117: 1 submarine
SZ 118: 1 submarine
SZ 124: 1 submarine`,
    'soviet-union': `Russia: 1 infantry, 1 mechanized infantry, 1 artillery, 1 tank, 2 AAA, 1 fighter, 1 tactical bomber, air base, major IC
Archangel: 1 infantry
Karelia: 2 infantry
Novgorod: 6 infantry, 1 artillery, 2 AAA, 1 fighter, air base, naval base, minor IC
Vyborg: 3 infantry
Baltic States: 3 infantry
Eastern Poland: 2 infantry
Belarus: 1 infantry
Western Ukraine: 1 infantry, 1 artillery
Bessarabia: 2 infantry
Ukraine: 3 infantry, minor IC
Caucasus: 2 infantry
Volgograd: 1 mechanized infantry, 1 tank, minor IC
SZ 115: 1 submarine, 1 cruiser
SZ 127: 1 submarine`,
    'united-kingdom': `United Kingdom: 2 infantry, 1 mechanized infantry, 4 AAA, 2 fighters, 1 strategic bomber, air base, naval base, major IC
France: 1 artillery, 1 tank
Scotland: 2 infantry, 1 AAA, 1 fighter, air base
Iceland: air base
Quebec: 1 infantry, 1 tank, minor IC
Ontario: 1 infantry, 1 artillery
New Brunswick/Nova Scotia: naval base
Gibraltar: 1 fighter, naval base
Malta: 1 infantry, 1 AAA, 1 fighter
Alexandria: 2 infantry, 1 artillery, 1 tank
Egypt: 2 infantry, 1 mechanized infantry, 1 artillery, naval base
Anglo-Egyptian Sudan: 1 infantry
Union of South Africa: 2 infantry, naval base, minor IC
West India: 1 infantry
SZ 71: 1 destroyer
SZ 91: 1 cruiser
SZ 98: 1 transport, 1 destroyer, 1 cruiser, 1 aircraft carrier (carrying 1 tactical bomber)
SZ 106: 1 transport, 1 destroyer
SZ 109: 1 transport, 1 destroyer
SZ 110: 1 cruiser, 1 battleship
SZ 111: 1 destroyer, 1 cruiser, 1 battleship`,
    'united-states': `Eastern United States: 1 infantry, 1 artillery, 1 fighter, 2 AAA, air base, naval base, major IC
Central United States: 1 infantry, 3 mechanized infantry, 1 tank, 1 strategic bomber, major IC
SZ 101: 1 transport, 1 cruiser`,
    france: `France: 6 infantry, 1 artillery, 1 tank, 1 AAA, 1 fighter, air base, major IC
United Kingdom: 2 infantry, 1 fighter
Normandy/Bordeaux: 1 infantry, 1 artillery, naval base, minor IC
Southern France: 1 infantry, 1 artillery, naval base, minor IC
French West Africa: 1 infantry
Morocco: 1 infantry
Algeria: 1 infantry
Tunisia: 1 infantry
Syria: 1 infantry
SZ 72: 1 destroyer
SZ 93: 1 destroyer, 1 cruiser
SZ 110: 1 cruiser`,
  },
  pacific: {
    anzac: `New South Wales: 2 infantry, 2 AAA, naval base, minor IC
Queensland: 2 infantry, 1 artillery, 1 fighter, air base, naval base
New Zealand: 1 infantry, 2 fighters, air base, naval base
Malaya: 1 infantry
SZ 62: 1 transport, 1 destroyer
SZ 63: 1 cruiser`,
    china: `Szechwan: 6 infantry, 1 fighter
Yunnan: 4 infantry
Hunan: 2 infantry
Kweichow: 2 infantry
Shensi: 1 infantry
Suiyuan: 2 infantry`,
    'united-kingdom': `India: 6 infantry, 1 artillery, 3 AAA, 1 fighter, 1 tactical bomber, air base, naval base, major IC
Burma: 2 infantry, 1 fighter
Malaya: 3 infantry, naval base
Kwangtung: 2 infantry, naval base
SZ 37: 1 Battleship
SZ 39: 1 transport, 1 destroyer, 1 cruiser`,
    'united-states': `Western United States: 2 infantry, 1 mechanized infantry, 1 artillery, 2 AAA, 1 fighter, air base, naval base, major IC
Hawaiian Islands: 2 infantry, 2 fighters, air base, naval base
Midway: air base
Wake Island: air base
Guam: air base
Philippines: 2 infantry, 1 fighter, air base, naval base
SZ 10: 1 transport, 1 destroyer, 1 cruiser, 1 aircraft carrier (carrying 1 fighter and 1 tactical bomber), 1 battleship
SZ 26: 1 transport, 1 submarine, 1 destroyer, 1 cruiser
SZ 35: 1 submarine, 1 destroyer`,
    japan: `Japan: 6 infantry, 2 artillery, 1 tank, 3 AAA, 2 fighters, 2 tactical bombers, 2 strategic bombers, air base, naval base, major industrial complex
Iwo Jima: 1 infantry
Okinawa: 1 infantry, 1 fighter
Korea: 4 infantry, 1 fighter
Manchuria: 6 infantry, 1 mechanized infantry, 1 artillery, 1 AAA, 2 fighters, 2 tactical bombers
Jehol: 2 infantry, 1 artillery
Shantung: 3 infantry, 1 artillery
Kiangsu: 3 infantry, 1 artillery, 1 fighter, 1 tactical bomber
Kiangsi: 3 infantry, 1 artillery
Kwangsi: 3 infantry, 1 artillery
Siam: 2 infantry
Formosa: 1 fighter
Palau Island: 1 infantry
Caroline Islands: 2 infantry, 1 AAA, air base, naval base
SZ 6: 1 transport, 1 submarine, 2 destroyers, 1 cruiser, 2 aircraft carriers (each carrying 1 fighter and 1 tactical bomber), 1 battleship
SZ 19: 1 transport, 1 submarine, 1 destroyer, 1 battleship
SZ 20: 1 transport, 1 cruiser
SZ 33: 1 destroyer, 1 aircraft carrier (carrying 1 fighter and 1 tactical bomber)`,
  },
};

// [map, power, place, units, note]. Replaces that place on the chart, or adds it.
const MINOR = 'The box chart says major. In Global it starts minor.';
export const GLOBAL = [
  ['pacific', 'soviet-union', 'Amur', '6 infantry', 'Global game only. Not on the box chart.'],
  ['pacific', 'soviet-union', 'Sakha', '6 infantry, 2 AAA', 'Global game only. Not on the box chart.'],
  ['pacific', 'soviet-union', 'Buryatia', '6 infantry', 'Global game only. Not on the box chart.'],
  ['europe', 'anzac', 'Egypt', '2 infantry', 'Global game only. Not on the box chart.'],
  ['europe', 'united-kingdom', 'Egypt', '1 infantry, 1 mechanized infantry, 1 artillery, naval base', 'One infantry fewer than the box chart. Two ANZAC infantry go here too.'],
  ['europe', 'united-states', 'Eastern United States', '1 infantry, 1 artillery, 1 fighter, 2 AAA, air base, naval base, minor IC', MINOR],
  ['europe', 'united-states', 'Central United States', '1 infantry, 3 mechanized infantry, 1 tank, 1 strategic bomber, minor IC', MINOR],
  ['pacific', 'united-states', 'Western United States', '2 infantry, 1 mechanized infantry, 1 artillery, 2 AAA, 1 fighter, air base, naval base, minor IC', MINOR],
];

const POWERS = [
  ['germany', 'Germany', '30 IPCs'], ['soviet-union', 'Soviet Union', '37 IPCs'], ['japan', 'Japan', '26 IPCs'],
  ['united-states', 'United States', '52 IPCs'], ['china', 'China', '12 IPCs'],
  ['united-kingdom', 'United Kingdom', '28 IPCs in Europe and 17 in the Pacific, kept separate'],
  ['italy', 'Italy', '10 IPCs'], ['anzac', 'ANZAC', '10 IPCs'], ['france', 'France', '19 IPCs'],
];

const lines = text => (text || '').split('\n').filter(Boolean).map(l => { const i = l.indexOf(': '); return { place: l.slice(0, i), units: l.slice(i + 2) }; });
const tidy = u => u.replace(/\b(major|minor) (IC|industrial complex)\b/, '$1 factory').replace('2 fighter,', '2 fighters,').replace('Battleship', 'battleship').replaceAll('mechanized infantry', 'mech. infantry');

export const SETUP = POWERS.map(([id, name, income]) => ({ id, name, income, maps: ['europe', 'pacific'].map(map => {
  const spots = lines(CHARTS[map][id]);
  for (const [m, p, place, units, note] of GLOBAL) {
    if (m !== map || p !== id) continue;
    const old = spots.find(s => s.place === place);
    if (old) Object.assign(old, { units, note }); else spots.push({ place, units, note });
  }
  return { map, spots: spots.map(s => ({ ...s, place: s.place.replace(/^SZ /, 'Sea zone '), units: tidy(s.units), sea: s.place.startsWith('SZ '), key: `${id}/${map}/${s.place}` })) };
}).filter(m => m.spots.length) }));

// Piece counts, so a player can check the pile before placing it.
export function pieces(power) {
  const n = {};
  const add = (k, c) => { k = k.replace(/(infantry|artillery|AAA)$|s$/, '$1').trim(); n[k] = (n[k] || 0) + c; };
  for (const { units } of power.maps.flatMap(m => m.spots)) {
    for (const m of units.matchAll(/(\d+) ([a-z. ]+?)s? \((?:each )?carrying ([^)]+)\)/gi)) {
      for (const c of m[3].split(' and ')) { const [, q, k] = /^(\d+) (.+)$/.exec(c); add(k, Number(q) * Number(m[1])); }
    }
    for (const part of units.replace(/ \([^)]*\)/g, '').split(', ')) {
      const m = /^(\d+) (.+)$/.exec(part); add(m ? m[2] : part, m ? Number(m[1]) : 1);
    }
  }
  return n;
}
