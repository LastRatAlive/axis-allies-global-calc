// Purchase maths. Prices and limits: Europe rulebook, PDF pages 13, 24, 28 and 29;
// China: Global rules and the Pacific rulebook; optional technologies: Europe PDF pages 41 and 42.
import { UNITS } from './engine.js';
import { SETUP } from './setup.js';

const START = { germany: 30, 'soviet-union': 37, japan: 26, 'united-states': 52, china: 12, 'uk-europe': 28, 'uk-pacific': 17, italy: 10, anzac: 10, france: 19 };

function factories(power, map) {
  const n = { major: 0, minor: 0 };
  for (const m of SETUP.find(p => p.id === power).maps) if (!map || m.map === map) for (const s of m.spots) {
    const f = /(major|minor) factory/.exec(s.units); if (f) n[f[1]]++;
  }
  return n;
}
// The UK runs two economies that can't share money, so it is two buyers here.
export const BUYERS = SETUP.flatMap(p => p.id === 'united-kingdom'
  ? [{ id: 'uk-europe', name: 'UK (Europe)', ...factories(p.id, 'europe') }, { id: 'uk-pacific', name: 'UK (Pacific)', ...factories(p.id, 'pacific') }]
  : [{ id: p.id, name: p.name, ...factories(p.id) }]).map(b => ({ ...b, ipcs: START[b.id] }));

export const FACILITIES = {
  minor: { name: 'Minor factory', cost: 12, note: 'Territory worth 2 or more, not an island. Usable next turn.' },
  upgrade: { name: 'Upgrade minor to major', cost: 20, note: 'Your own original territory worth 3 or more. Still builds only 3 this turn.' },
  major: { name: 'Major factory', cost: 30, note: 'Your own original territory worth 3 or more, not an island. Usable next turn.' },
  air: { name: 'Air base', cost: 15, note: 'Any territory you control.' },
  naval: { name: 'Naval base', cost: 15, note: 'Any coastal territory or island you control.' },
};
export const GROUPS = { Land: ['inf', 'art', 'mech', 'tank', 'aaa'], Air: ['ftr', 'tac', 'bmr'], Sea: ['trn', 'sub', 'dd', 'ca', 'cv', 'bb'] };

// Improved Shipyards prices
const SHIPYARD = { bb: 17, cv: 13, ca: 9, dd: 7, trn: 6, sub: 5 };
export const priceOf = (k, b) => (b.shipyards && SHIPYARD[k]) || (FACILITIES[k] || UNITS[k]).cost;
export const breakthrough = dice => 1 - (5 / 6) ** dice;
export const freshBasket = buyer => ({ ipcs: buyer.ipcs, major: buyer.major, minor: buyer.minor, damage: 0, repair: 0, items: {}, dice: 0, shipyards: false, production: false });

export function total(buyer, b) {
  const china = buyer.id === 'china', n = k => b.items[k] || 0;
  let units = 0, spent = 0, attack = 0, defense = 0;
  for (const k of Object.keys(b.items)) {
    spent += n(k) * priceOf(k, b);
    if (UNITS[k]) { units += n(k); attack += n(k) * UNITS[k].a; defense += n(k) * UNITS[k].d; }
  }
  // Best case for the attack: everything bought goes in together and pairs up.
  attack += Math.min(n('art'), n('inf') + n('mech')) + Math.min(n('tac'), n('ftr') + n('tank'));
  const repair = Math.min(b.repair, b.damage);
  spent += (b.production ? Math.ceil(repair / 2) : repair) + (b.dice || 0) * 5;
  const full = b.major * (b.production ? 12 : 10) + b.minor * (b.production ? 4 : 3);
  const slots = china ? Infinity : Math.max(0, full - (b.damage - repair));
  return { spent, left: b.ipcs - spent, units, slots, room: slots - units, attack, defense };
}
// How many more of one unit fit in both the money and the factory space.
export function canAdd(buyer, b, k) {
  const t = total(buyer, b);
  return Math.max(0, Math.min(Math.floor(t.left / priceOf(k, b)), UNITS[k] ? t.room : 99));
}

// Recommended buys: opinion, in line with the guides. Turn 1 buys fit the starting IPCs and factories.
// mix = proportions for later turns, sized to whatever the player has.
export const ADVICE = {
  germany: { buys: [
    ['Russia', { inf: 6, art: 3 }, 'They walk, so they have to start now. Add tanks and mechs on turns 2 and 3 so everything arrives together.'],
    ['Sea Lion threat', { cv: 1, trn: 2 }, 'Makes the UK spend on London. Only worth it if you mean to follow through or keep them guessing.']],
    mix: { inf: 3, art: 1, mech: 1, tank: 1 }, later: 'Infantry and artillery with fast units behind them.' },
  'soviet-union': { buys: [
    ['Standard', { inf: 7, art: 4 }, 'Bodies to hold Moscow, with artillery to punish weak stacks.'],
    ['Germany attacked you on turn 1', { inf: 11, art: 1 }, 'As many bodies as possible, as soon as possible.'],
    ['Germany bought transports', { inf: 3, art: 4, tank: 2 }, 'Its money isn’t on your front, so buy attackers to hit a thin east. You still can’t declare war before turn 4 unless London falls.']],
    mix: { inf: 6, art: 2, mech: 1 }, later: 'Mostly infantry, some artillery and a few mechs. Use the outer factories while you still hold them.' },
  japan: { buys: [
    ['Transports first', { trn: 3, art: 1 }, 'Everything you want is across water. Best if you plan to strike the islands on turn 2 or 3.'],
    ['Transports with troops', { trn: 2, inf: 4 }, 'Has the next load waiting in Japan for when the transports return.']],
    mix: { trn: 1, inf: 2, art: 1 }, later: 'Keep transports full. Switch to destroyers, carriers and fighters if the US fleet is closing in.' },
  'united-states': { buys: [
    ['Mostly Pacific', { cv: 1, ftr: 1, dd: 1, trn: 1, tank: 1, art: 1 }, 'West: carrier, fighter, destroyer. East: transport, tank, artillery. Your factories build only 3 units each for now.'],
    ['Mostly Atlantic', { cv: 1, trn: 3, dd: 1, inf: 1, art: 1 }, 'East: carrier and 2 transports. Central: infantry and artillery. West: destroyer and a transport.']],
    mix: { trn: 1, inf: 1, art: 1, dd: 1, ftr: 1 }, later: 'Full transports with escorts. Once you have enough transports, buy only what they can carry next turn.' },
  china: { buys: [
    ['Standard', { inf: 4 }, 'The only choice once Japan has cut the Burma Road, which it usually does first.'],
    ['Burma Road still open', { inf: 2, art: 1 }, 'Artillery makes it possible to retake a lightly held territory.']],
    mix: { inf: 1 }, later: 'Infantry, plus artillery whenever the Burma Road is open.' },
  'uk-europe': { buys: [
    ['Standard', { inf: 2, ftr: 1, minor: 1 }, 'London: 2 infantry and a fighter. The factory goes in Egypt; it suits a Taranto raid, and can’t build until turn 2.'],
    ['London in danger', { inf: 6, ftr: 1 }, 'All in London. Use it if Germany bought transports or sank your fleets cheaply.']],
    mix: { inf: 2, mech: 1, art: 1, ftr: 1 }, later: 'Fighters for London and Moscow, land units for Egypt and Persia. Check London first.' },
  'uk-pacific': { buys: [
    ['Hold India', { inf: 3, art: 2 }, 'Use it if Japan has attacked, or looks ready to.'],
    ['Japan still at peace', { trn: 1, inf: 2, art: 1 }, 'The transport helps you collect the Dutch islands and their income.']],
    mix: { inf: 3, art: 1 }, later: 'India usually falls between turns 3 and 6 or not at all, so keep adding infantry.' },
  italy: { buys: [
    ['Land units', { inf: 2, art: 1 }, 'Your fleet has usually just been hit, and ships are hard to keep afloat on 10 IPCs.'],
    ['Can opener', { mech: 1, tank: 1 }, 'Fast units that clear blockers for Germany’s tanks in Russia.']],
    mix: { inf: 2, mech: 1, tank: 1 }, later: 'Fast units while you help in Russia. All infantry once the Allies can land in Italy.' },
  anzac: { buys: [
    ['Japan still at peace', { trn: 1, inf: 1 }, 'Take Java with the transport you have, then Dutch New Guinea on turn 2 with the new one.'],
    ['Japan has attacked', { inf: 2, art: 1 }, 'Sydney is a victory city. Don’t leave it empty.']],
    mix: { inf: 2, sub: 1 }, later: 'Infantry for Sydney and subs to cut Japan’s income. A fighter in Queensland is the other good buy.' },
  france: { buys: [
    ['If Paris holds', { inf: 5, art: 1 }, 'Usually Germany takes Paris before your first turn, and you can’t buy anything while it holds it.']],
    mix: { inf: 1 }, later: 'Infantry, for as long as you hold Paris.' },
};
// Buys the mix in proportion until the money or the factory space runs out.
export function fill(buyer, b) {
  const mix = ADVICE[buyer.id].mix, items = {};
  for (;;) {
    const k = Object.keys(mix).filter(x => canAdd(buyer, { ...b, items }, x) > 0).sort((x, y) => ((items[x] || 0) + 1) / mix[x] - ((items[y] || 0) + 1) / mix[y])[0];
    if (!k) return items;
    items[k] = (items[k] || 0) + 1;
  }
}
