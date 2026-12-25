import { BUYERS, FACILITIES, GROUPS, ADVICE, priceOf, freshBasket, total, canAdd, fill, breakthrough } from './buy.js';
import { SETUP, pieces } from './setup.js';
import { gameTab } from './track.js';
import { UNITS, ROSTER, DEFAULT_ORDER, TARGETS, runRaids } from './engine.js';

const $ = s => document.querySelector(s);
function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k in e && !k.startsWith('aria')) e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...kids.filter(k => k != null));
  return e;
}
const pct = p => p > 0 && p < 0.001 ? '<0.1%' : p < 1 && p > 0.999 ? '>99.9%' : (p * 100).toFixed(p > 0 && p < 1 ? 1 : 0) + '%';
const ipc = n => n.toFixed(1);
const clamp = v => Math.min(99, Math.max(0, Math.floor(Number(v) || 0)));

// ---- State: kept in localStorage, so a phone that locks mid-battle loses nothing ----
const fresh = () => ({
  type: 'land',
  land: { att: {}, def: {}, order: structuredClone(DEFAULT_ORDER.land), rounds: 0, keepLand: true, shore: { bb: 0, ca: 0, landed: 0 } },
  sea: { att: {}, def: {}, order: structuredClone(DEFAULT_ORDER.sea), rounds: 0, attSubmerge: false, defSubmerge: false },
  raid: { target: 'major', bmr: 0, tac: 0, escorts: 0, interceptors: 0, existing: 0 },
});
let state = fresh();
try {
  const s = JSON.parse(localStorage.getItem('aa-global-calc-1'));
  if (s?.land?.order && s?.sea?.order && s?.raid) state = s;
} catch { /* start clean */ }
const save = () => { try { localStorage.setItem('aa-global-calc-1', JSON.stringify(state)); } catch { /* private mode */ } };
const battle = () => state[state.type];

function stepper(label, get, set, cls = '') {
  const input = el('input', { type: 'number', inputMode: 'numeric', min: 0, max: 99, 'aria-label': label });
  const box = el('div', { className: `step ${cls}` });
  const show = () => { input.value = get(); box.classList.toggle('some', get() > 0); };
  const change = v => { set(clamp(v)); show(); };
  input.addEventListener('focus', () => input.select());
  input.addEventListener('input', () => { set(clamp(input.value)); box.classList.toggle('some', get() > 0); });
  input.addEventListener('blur', show);
  box.append(
    el('button', { type: 'button', textContent: '−', 'aria-label': `One fewer: ${label}`, onclick: () => change(get() - 1) }), input,
    el('button', { type: 'button', textContent: '+', 'aria-label': `One more: ${label}`, onclick: () => change(get() + 1) }));
  show();
  return box;
}
const field = (label, control) => el('div', { className: 'field' }, el('span', { textContent: label }), control);
const check = (label, get, set) => el('label', { className: 'check' },
  el('input', { type: 'checkbox', checked: get(), onchange: e => set(e.target.checked) }), el('span', { textContent: label }));

// ---- Battle tab ----
const ATTACK = { inf: '1–2', mech: '1–2', tac: '3–4' }; // the higher value needs a partner
const TOKEN_NAMES = { bbHit: 'First hit on a battleship', cvHit: 'First hit on a carrier' };

function drawBattle() {
  const b = battle(), r = ROSTER[state.type], sea = state.type === 'sea';
  document.querySelectorAll('[data-type]').forEach(x => x.setAttribute('aria-pressed', x.dataset.type === state.type));
  const keys = sea ? r.att : r.def; // the longer list of the two
  const cell = (side, k) => r[side].includes(k)
    ? stepper(`${side === 'att' ? 'attacking' : 'defending'} ${UNITS[k].plural}`, () => b[side][k] || 0, v => { b[side][k] = v; changed(); }, side[0])
    : el('span');
  $('#rows').replaceChildren(...keys.map(k => el('div', { className: 'row' }, cell('att', k),
    el('div', { className: 'unit' }, UNITS[k].name, el('small', { textContent: k === 'aaa' ? '3 shots at planes' : `${ATTACK[k] || UNITS[k].a} / ${UNITS[k].d}` })),
    cell('def', k))));

  $('#shore').hidden = sea;
  if (!sea) {
    const s = b.shore, f = (label, k) => field(label, stepper(label, () => s[k], v => { s[k] = v; changed(); }, 'a'));
    $('#shore-fields').replaceChildren(f('Land units off transports', 'landed'), f('Battleships (hit on 4)', 'bb'), f('Cruisers (hit on 3)', 'ca'));
  }
  const opt = (label, k) => check(label, () => b[k], v => { b[k] = v; changed(); });
  $('#opt-fields').replaceChildren(
    field('Retreat after this many rounds (0 = fight on)', stepper('retreat after rounds', () => b.rounds, v => { b.rounds = v; changed(); })),
    ...(sea ? [opt('Attacking subs submerge when they can', 'attSubmerge'), opt('Defending subs submerge when they can', 'defSubmerge'),
        el('p', { className: 'note', textContent: 'A damaged carrier can’t land planes, so check where it sits in the order below.' })]
            : [opt('Lose planes before the last land unit, to capture', 'keepLand')]));
  drawOrder('att'); drawOrder('def');
  changed();
}

function drawOrder(side) {
  const list = battle().order[side];
  $(`#order-${side}`).replaceChildren(...list.map((t, i) => {
    const name = TOKEN_NAMES[t] || UNITS[t].name;
    return el('li', {}, el('span', { textContent: name }), el('button', {
      type: 'button', textContent: '↑', disabled: i === 0, 'aria-label': `Lose ${name} sooner`,
      onclick: () => { [list[i - 1], list[i]] = [list[i], list[i - 1]]; drawOrder(side); changed(); },
    }));
  }));
}

const worker = new Worker('/worker.js', { type: 'module' });
let job = 0, timer;
worker.onmessage = ({ data }) => { if (data.id === job) drawResult(data); };
worker.onerror = () => $('#result').replaceChildren(el('p', { textContent: 'The calculator could not start. Reload the page, or try a newer browser.' }));

const worth = side => Object.entries(side).reduce((n, [k, c]) => n + c * UNITS[k].cost, 0);
const some = side => Object.values(side).some(c => c > 0);

function changed() {
  save();
  const b = battle();
  $('#att-tuv').textContent = worth(b.att); $('#def-tuv').textContent = worth(b.def);
  clearTimeout(timer); job++;
  if (!some(b.att) || !some(b.def)) {
    $('#result').replaceChildren(el('p', { textContent: some(b.att) ? 'Now add the defenders.' : some(b.def) ? 'Now add the attackers.' : 'Add units to both sides to see the odds.' }));
    return;
  }
  const cfg = { ...b, type: state.type, bombard: state.type === 'land' ? b.shore : null };
  timer = setTimeout(() => worker.postMessage({ id: job, cfg }), 120);
}

function force(text) {
  if (!text) return 'nothing';
  return text.split(',').map(x => { const [, k, n] = /^([a-z]+)(\d+)$/.exec(x); return `${n} ${n === '1' ? UNITS[k].name.replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase()) : UNITS[k].plural}`; }).join(', ');
}
const ENDS = { att: 'Attacker wins with', def: 'Defender holds with', none: 'Both sides wiped out', retreat: 'Attacker withdraws', stand: 'Neither can hit the other' };

function drawResult(r) {
  const land = state.type === 'land', b = battle(), other = r.none + r.retreat + r.stand;
  const box = $('#result');
  const fact = (k, v) => [el('dt', { textContent: k }), el('dd', { textContent: v })];
  const bar = (cls, p) => { const i = el('i', { className: cls }); i.style.width = p * 100 + '%'; return i; };
  const swing = r.defLost - r.attLost;
  const more = el('div', { className: 'more' });
  more.append(el('dl', { className: 'facts' },
    ...(land ? fact('Attacker captures the territory', pct(r.captured)) : []),
    ...(r.none ? fact('Both sides wiped out', pct(r.none)) : []),
    ...(r.retreat ? fact('Attacker withdraws', pct(r.retreat)) : []),
    ...(r.stand ? fact('Neither can hit the other', pct(r.stand)) : []),
    ...fact('Attacker loses, on average', `${ipc(r.attLost)} IPCs`),
    ...fact('Defender loses, on average', `${ipc(r.defLost)} IPCs`),
    ...fact(`Trade favors the ${swing >= 0 ? 'attacker' : 'defender'} by`, `${ipc(Math.abs(swing))} IPCs`),
    ...fact('Rounds, on average', r.rounds.toFixed(1))));
  if (land && b.rounds && b.shore.landed) more.append(el('p', { className: 'warn', textContent: 'Units that came off transports can’t retreat. Only planes and overland units can.' }));
  if (!land && r.retreat && !b.rounds) more.append(el('p', { className: 'warn', textContent: 'Assumes attackers withdraw once they can no longer score a hit. They need a space to retreat to.' }));
  more.append(el('h2', { textContent: 'Most likely endings' }), el('ul', { className: 'ends' }, ...r.ends.map(e => el('li', {},
    el('b', { textContent: pct(e.p) }), el('span', { textContent: e.result === 'att' ? `${ENDS.att} ${force(e.att)}`
      : e.result === 'def' ? `${ENDS.def} ${force(e.def)}`
      : e.result === 'none' ? ENDS.none : `${ENDS[e.result]}: ${force(e.att)} against ${force(e.def)}` })))));
  more.append(el('p', { className: 'note', textContent: `From ${r.n.toLocaleString('en-US')} simulated battles, accurate to about ${r.n >= 20000 ? 'one point' : 'three points'}.` }));
  const toggle = el('button', { type: 'button', className: 'toggle', textContent: box.classList.contains('open') ? 'Hide details' : 'Show details',
    onclick: () => { toggle.textContent = box.classList.toggle('open') ? 'Hide details' : 'Show details'; } });
  box.replaceChildren(
    el('div', { className: 'big' }, el('div', { className: 'att' }, el('b', { textContent: pct(r.att) }), 'Attacker wins'),
      el('div', { className: 'def' }, el('b', { textContent: pct(r.def) }), 'Defender wins')),
    el('div', { className: 'odds', role: 'img', 'aria-label': `Attacker ${pct(r.att)}, neither ${pct(other)}, defender ${pct(r.def)}` },
      bar('a', r.att), bar('e', other), bar('d', r.def)),
    more, toggle);
}

document.querySelectorAll('[data-type]').forEach(x => x.onclick = () => { state.type = x.dataset.type; drawBattle(); });
$('#clear').onclick = () => {
  const b = battle(); b.att = {}; b.def = {}; b.rounds = 0;
  if (b.shore) b.shore = { bb: 0, ca: 0, landed: 0 };
  drawBattle();
};
$('#swap').onclick = () => {
  const b = battle(), r = ROSTER[state.type], only = (side, u) => Object.fromEntries(Object.entries(u).filter(([k]) => r[side].includes(k)));
  [b.att, b.def] = [only('att', b.def), only('def', b.att)];
  drawBattle();
};
$('#order-reset').onclick = () => { battle().order = structuredClone(DEFAULT_ORDER[state.type]); drawBattle(); };

// ---- Raid tab ----
function drawRaid() {
  const s = state.raid, t = TARGETS[s.target];
  $('#targets').replaceChildren(...Object.entries(TARGETS).map(([k, v]) => el('button', { type: 'button', textContent: v.name,
    'aria-pressed': k === s.target, onclick: () => { s.target = k; drawRaid(); } })));
  const f = (label, k, cls) => field(label, stepper(label, () => s[k], v => { s[k] = v; raidOdds(); }, cls));
  $('#raid-fields').replaceChildren(f('Strategic bombers', 'bmr', 'a'),
    t.tac ? f('Tactical bombers', 'tac', 'a') : el('p', { className: 'note', textContent: 'Tactical bombers can only raid bases.' }),
    f('Escort fighters', 'escorts', 'a'), f('Intercepting fighters', 'interceptors', 'd'), f('Damage already there', 'existing'));
  raidOdds();
}
function raidOdds() {
  save();
  const s = state.raid, t = TARGETS[s.target], box = $('#raid-result');
  if (!s.bmr && !(t.tac && s.tac)) return box.replaceChildren(el('p', { textContent: 'Add bombers to see the expected damage.' }));
  if (s.existing >= t.max) return box.replaceChildren(el('p', { textContent: `This target already has its maximum ${t.max} damage.` }));
  const r = runRaids(s, 20000), fact = (k, v) => [el('dt', { textContent: k }), el('dd', { textContent: v })];
  const net = r.dmg + r.defLost - r.attLost, top = Math.max(...Object.values(r.hist)), hi = Math.max(...Object.keys(r.hist).map(Number));
  const broken = s.target === 'base' ? Object.entries(r.hist).reduce((p, [d, q]) => p + (Number(d) + s.existing >= 3 ? q : 0), 0) : null;
  box.replaceChildren(el('div', { className: 'big' }, el('div', { className: 'att' }, el('b', { textContent: ipc(r.dmg) }), 'Average damage'),
      el('div', {}, el('b', { textContent: (net >= 0 ? '+' : '−') + ipc(Math.abs(net)) }), 'IPC swing to attacker')),
    el('dl', { className: 'facts' }, ...fact('Attacker loses, on average', `${ipc(r.attLost)} IPCs`),
      ...(s.interceptors ? fact('Defender loses in fighters', `${ipc(r.defLost)} IPCs`) : []),
      ...(broken != null ? fact('Base knocked out (3+ damage)', pct(broken)) : []),
      ...fact(`Reaches the ${t.max} damage limit`, pct(r.maxed))),
    el('h2', { textContent: 'Chance of each damage total' }),
    el('div', { className: 'hist', role: 'img', 'aria-label': `Damage from 0 to ${hi}` }, ...Array.from({ length: hi + 1 }, (_, d) => {
      const i = el('i'); i.style.height = (r.hist[d] || 0) / top * 80 + '%'; return el('div', { title: `${d} damage: ${pct(r.hist[d] || 0)}` }, i, String(d)); })));
}

// ---- Buy tab: one basket per economy, kept on this device ----
let buy = { who: 'germany', baskets: {} };
try { const s = JSON.parse(localStorage.getItem('aa-global-buy-1')); if (s?.baskets && BUYERS.some(b => b.id === s.who)) buy = s; } catch { /* start clean */ }
const basketText = items => [...Object.values(GROUPS).flat(), ...Object.keys(FACILITIES)].filter(k => items[k]).map(k => `${items[k]} ${UNITS[k] ? (items[k] === 1 ? UNITS[k].name : UNITS[k].plural).replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase()) : FACILITIES[k].name.toLowerCase()}`).join(', ');
function drawBuy() {
  const buyer = BUYERS.find(b => b.id === buy.who), china = buyer.id === 'china';
  const b = buy.baskets[buyer.id] ||= freshBasket(buyer);
  const saveBuy = () => { try { localStorage.setItem('aa-global-buy-1', JSON.stringify(buy)); } catch { /* private mode */ } };
  const num = (label, k) => field(label, stepper(label, () => b[k], v => { b[k] = v; sums(); }));
  const line = (k, name, note) => el('div', { className: 'field buy' }, el('span', {}, name, el('small', { textContent: `${priceOf(k, b)} IPCs${note ? `. ${note}` : ''}` })),
    stepper(name, () => b.items[k] || 0, v => { b.items[k] = v; sums(); }, 'd'));
  const unit = k => line(k, UNITS[k].name, china && k === 'art' ? 'Only while the Burma Road is open' : '');
  const panel = (title, ...kids) => el('div', { className: 'panel' }, el('h2', { textContent: title }), el('div', { className: 'fields' }, ...kids));

  const tech = (label, k) => check(label, () => b[k], v => { b[k] = v; drawBuy(); });
  const advice = ADVICE[buyer.id];
  const idea = (title, sub, why, items) => el('li', {}, el('div', {}, el('strong', { textContent: title }), sub ? el('span', { textContent: sub }) : null, el('small', { textContent: why })),
    el('button', { type: 'button', textContent: 'Use', 'aria-label': `Use this buy: ${title}`, onclick: () => { b.items = items(); drawBuy(); } }));

  const money = el('input', { id: 'ipcs', type: 'number', inputMode: 'numeric', min: 0, max: 999, value: b.ipcs });
  money.addEventListener('focus', () => money.select());
  money.addEventListener('input', () => { b.ipcs = Math.min(999, Math.max(0, Math.floor(Number(money.value) || 0))); sums(); });
  money.addEventListener('blur', () => { money.value = b.ipcs; });
  const who = el('select', { id: 'buyer', onchange: e => { buy.who = e.target.value; drawBuy(); } }, ...BUYERS.map(x => el('option', { value: x.id, textContent: x.name, selected: x.id === buyer.id })));
  $('#buy-fields').replaceChildren(
    el('div', { className: 'panel' }, el('div', { className: 'fields' }, el('label', { className: 'field' }, el('span', { textContent: 'Power' }), who),
      el('label', { className: 'field' }, el('span', { textContent: 'IPCs to spend' }), money))),
    el('div', { className: 'panel ideas' }, el('h2', { textContent: 'Recommended buys' }), el('p', { className: 'note', textContent: 'Opinion, not rules. “Use” replaces what’s in the basket.' }),
      el('h3', { textContent: `Turn 1, with ${buyer.ipcs} IPCs` }), el('ul', {}, ...advice.buys.map(([t, items, why]) => idea(t, `${basketText(items)} (${total(buyer, { ...freshBasket(buyer), items }).spent} IPCs)`, why, () => ({ ...items })))),
      el('h3', { textContent: 'Later turns' }), el('ul', {}, idea('Sized to your IPCs', '', `${advice.later} Set your IPCs and factories first.`, () => fill(buyer, b)))),
    ...(china ? [panel('Land', unit('inf'), unit('art'), el('p', { className: 'note', textContent: 'China can’t buy anything else, and needs no factory. New units can go in any Chinese territory you control, including ones captured this turn.' }))]
      : [...Object.entries(GROUPS).map(([t, keys]) => panel(t, ...keys.map(unit))),
        panel('Factories and bases', ...Object.entries(FACILITIES).map(([k, f]) => line(k, f.name, f.note))),
        panel('Factory space', el('p', { className: 'note', textContent: 'Count only factories you have held since the start of this turn.' }), num('Major factories', 'major'), num('Minor factories', 'minor'), num('Damage on them', 'damage'), game.running() ? el('p', { className: 'note', textContent: 'A game is running: repair on the power’s turn card first, then tap Buy there to update these numbers.' }) : num('Damage to repair now', 'repair')),
        el('details', { className: 'panel', open: !!(b.dice || b.shipyards || b.production) }, el('summary', { textContent: 'Technology (optional rule)' }),
          el('div', { className: 'fields' }, el('div', { className: 'field buy' }, el('span', {}, 'Research dice', el('small', { textContent: '5 IPCs each. Any 6 is a breakthrough.' })), stepper('Research dice', () => b.dice || 0, v => { b.dice = v; sums(); }, 'd'))),
          el('p', { className: 'note', textContent: 'Tick these once you have them:' }),
          tech('Improved Shipyards: cheaper ships', 'shipyards'), tech('Increased Factory Production: 12 and 4 units, half-price repairs', 'production'))]));

  function sums() {
    saveBuy();
    const t = total(buyer, b), fits = canAdd(buyer, b, 'inf'), over = t.left < 0;
    const fact = (k, v) => [el('dt', { textContent: k }), el('dd', { textContent: v })];
    const warn = text => el('p', { className: 'warn', textContent: text });
    const list = basketText(b.items);
    $('#buy-result').replaceChildren(...[
      el('div', { className: 'big' }, el('div', { className: over ? 'att' : '' }, el('b', { textContent: Math.abs(t.left) }), over ? 'IPCs over budget' : 'IPCs left'),
        el('div', {}, el('b', { textContent: china ? t.units : `${t.units} / ${t.slots}` }), china ? 'Units bought' : 'Units / factory space')),
      t.room < 0 ? warn(`${-t.room} more ${t.room === -1 ? 'unit' : 'units'} than your factories can build this turn.`) : null,
      b.repair > b.damage ? warn('You can’t repair more damage than there is.') : null,
      b.items.upgrade > b.minor ? warn('You have fewer minor factories than upgrades.') : null,
      b.items.upgrade && b.damage > b.repair ? warn('A damaged minor factory must be fully repaired when you upgrade it.') : null,
      el('p', { className: 'basket', textContent: [list, b.dice ? `${b.dice} research ${b.dice === 1 ? 'die' : 'dice'} (${pct(breakthrough(b.dice))} chance of a breakthrough)` : ''].filter(Boolean).join(', ') || 'Nothing bought yet.' }),
      el('dl', { className: 'facts' }, ...fact('Spent', `${t.spent} IPCs`), ...fact('Attack strength added', t.attack), ...fact('Defense strength added', t.defense)),
      game.running() && t.spent ? el('button', { type: 'button', className: 'go', disabled: over || t.room < 0, textContent: `Confirm for ${buyer.name}: ${t.spent} IPCs`, onclick: async () => {
        const items = Object.fromEntries(Object.entries(b.items).filter(([, n]) => n));
        if (await game.purchase(buyer.id, t.spent, items)) { b.items = {}; b.repair = 0; b.dice = 0; b.ipcs = t.left; saveBuy(); location.hash = 'game'; }
      } }) : null,
      el('div', { className: 'bar' }, el('button', { type: 'button', disabled: !fits, textContent: fits ? `Add ${fits} infantry` : 'Can’t add infantry', onclick: () => { b.items.inf = (b.items.inf || 0) + fits; drawBuy(); } }),
        el('button', { type: 'button', textContent: 'Clear', onclick: () => { b.items = {}; b.repair = 0; b.dice = 0; drawBuy(); } }),
        el('button', { type: 'button', textContent: 'Reset to turn 1', onclick: () => { buy.baskets[buyer.id] = freshBasket(buyer); drawBuy(); } })),
      el('p', { className: 'note', textContent: 'Strength is the dice values added up, with everything attacking together and paired where it can be. Unspent IPCs carry over.' }),
    ].filter(Boolean));
  }
  sums();
}

// ---- Rules tab ----
let docs = [], asked = 0, wait, view = { doc: null, n: 1 };
async function getJSON(u) { const r = await fetch(u); if (!r.ok) throw new Error(r.status); return r.json(); }

async function loadDocs() {
  try { docs = await getJSON('/api/docs'); } catch { $('#books').replaceChildren(el('p', { textContent: 'Can’t reach the server. Check that you’re on the house Wi-Fi.' })); return; }
  $('#books').replaceChildren(...(docs.length ? docs.map(d => d.error
      ? el('span', { textContent: `${d.title}: ${d.error}` })
      : el('a', { className: 'btn', href: `#rules/${d.id}`, textContent: d.title }))
    : [el('p', { textContent: 'No rulebooks yet. Put the PDFs in the “rules” folder on the server, then reload this page.' })]),
    ...docs.filter(d => !d.searchable && !d.error).map(d => el('p', { className: 'note', textContent: `${d.title} is a scan with no text, so it can be read but not searched.` })));
}

function marked(text, terms) {
  const p = el('p'), hit = new Set(terms);
  for (const part of text.split(/([A-Za-z0-9’']+)/)) {
    const w = part.toLowerCase().replace(/[’']/g, '');
    const s = [w, w.replace(/s$/, ''), w.replace(/es$/, ''), w.replace(/ies$/, 'y')];
    p.append(s.some(x => x && hit.has(x)) ? el('mark', { textContent: part }) : part);
  }
  return p;
}

async function find() {
  const q = $('#q').value.trim(), id = ++asked, box = $('#hits');
  if (!q) return box.replaceChildren();
  try {
    const { terms, results } = await getJSON('/api/search?q=' + encodeURIComponent(q));
    if (id !== asked) return;
    box.replaceChildren(...(results.length ? results.map(r => el('article', { className: 'hit' }, el('h2', {}, r.global ? el('span', { className: 'tag', textContent: 'Global' }) : null, label(r.heading) || r.title),
        ...r.text.split('\n').map(t => marked(t, terms)),
        el('footer', {}, el('button', { type: 'button', textContent: `Open page ${r.page}`, onclick: () => open(r.doc, r.page) }),
          r.section != null ? el('a', { className: 'btn', href: `#rules/${r.doc}/${r.section}`, textContent: 'Whole section' }) : null,
          el('span', { textContent: r.title + r.also.map(a => `. Also in ${a.title}, page ${a.page}`).join('') }))))
      : [el('p', { textContent: docs.length ? `Nothing found for “${q}”. Try a single word from the rule.` : 'There are no rulebooks to search yet.' })]));
  } catch { if (id === asked) box.replaceChildren(el('p', { textContent: 'Search failed. Check your connection and try again.' })); }
}
$('#q').addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(find, 180); });
$('#search').addEventListener('submit', e => { e.preventDefault(); clearTimeout(wait); find(); $('#q').blur(); });

// Contents and section reader. The address holds the place, so the phone's back button works.
const label = h => h && h === h.toUpperCase() && h !== 'ANZAC' ? h[0] + h.slice(1).toLowerCase() : h;
const cache = new Map();
async function read(id, n) {
  const box = $('#reader'), here = location.hash;
  $('#finder').hidden = !!id; box.hidden = !id;
  if (!id) return;
  if (!docs.length) await loadDocs();
  const d = docs.find(x => x.id === id), back = (href, text) => el('a', { className: 'btn', href, textContent: text });
  try {
    if (!d) throw new Error('missing');
    if (!cache.has(id)) cache.set(id, await getJSON(`/api/contents/${id}`));
  } catch {
    if (location.hash === here) box.replaceChildren(back('#rules', 'All rules'), el('p', { textContent: 'That rulebook could not be loaded.' }));
    return;
  }
  if (location.hash !== here) return;
  const list = cache.get(id), s = list[n];
  if (!s) {
    const chapters = [];
    list.forEach((x, i) => {
      if (chapters.at(-1)?.name !== x.chapter) chapters.push({ name: x.chapter, global: x.global, items: [] });
      chapters.at(-1).items.push(el('li', {}, el('a', { href: `#rules/${id}/${i}` },
        el('span', { textContent: x.heading === x.chapter ? 'Introduction' : x.heading }), el('span', { className: 'num', textContent: x.page }))));
    });
    box.replaceChildren(el('div', { className: 'bar' }, back('#rules', 'Back to search'), el('button', { type: 'button', textContent: 'Flip through pages', onclick: () => open(id, 1) })),
      el('h2', { textContent: d.title }),
      ...(list.length ? [] : [el('p', { textContent: 'No sections were found in this PDF. You can still flip through its pages.' })]),
      ...chapters.map(c => el('details', { className: 'chapter', open: c.global || chapters.length === 1 },
        el('summary', { textContent: label(c.name) || 'Contents' }),
        c.global ? el('p', { className: 'note', textContent: 'These replace the matching rules elsewhere in both books.' }) : null, el('ol', {}, ...c.items))));
  } else {
    const step = (i, text) => list[i] ? back(`#rules/${id}/${i}`, `${text}: ${label(list[i].heading)}`) : null;
    box.replaceChildren(el('div', { className: 'bar' }, back(`#rules/${id}`, 'Contents'), el('button', { type: 'button', textContent: `Open page ${s.page}`, onclick: () => open(id, s.page) })),
      el('article', { className: 'hit' }, el('h2', {}, s.global ? el('span', { className: 'tag', textContent: 'Global' }) : null, label(s.heading)),
        el('p', { className: 'note', textContent: `${d.title}, page ${s.page}` }),
        ...s.parts.flatMap(p => p.text.split('\n')).map(t => el('p', { textContent: t }))),
      el('div', { className: 'bar' }, step(n - 1, 'Previous'), step(n + 1, 'Next')));
  }
  scrollTo(0, 0);
}

function open(doc, n) {
  const d = docs.find(x => x.id === doc); if (!d) return;
  view = { doc: d, n: Math.min(d.pages, Math.max(1, n)) };
  $('#page').src = `/api/page/${d.id}/${view.n}`;
  $('#page').alt = `${d.title}, page ${view.n}`;
  $('#where').textContent = `${d.title}, page ${view.n} of ${d.pages}`;
  $('#prev').disabled = view.n === 1; $('#next').disabled = view.n === d.pages;
  $('#sheet').scrollTo(0, 0);
  if (!$('#viewer').open) $('#viewer').showModal();
}
$('#prev').onclick = () => open(view.doc.id, view.n - 1);
$('#next').onclick = () => open(view.doc.id, view.n + 1);
$('#zoom').onclick = () => { $('#zoom').textContent = $('#sheet').classList.toggle('zoomed') ? 'Fit' : 'Zoom'; };
$('#close').onclick = () => $('#viewer').close();
$('#viewer').addEventListener('keydown', e => {
  if (e.key === 'ArrowLeft' && !$('#prev').disabled) $('#prev').click();
  if (e.key === 'ArrowRight' && !$('#next').disabled) $('#next').click();
});

// ---- Guides tab: text files from the server's guides folder ----
function rich(spans) {
  return spans.map(s => {
    if (typeof s === 'string') return s;
    if (s.b) return el('strong', { textContent: s.b });
    if (s.href) return el('a', { href: s.href, target: '_blank', rel: 'noopener noreferrer', textContent: s.text });
    const d = docs.find(x => x.pages && x.title.toLowerCase().startsWith(s.book.toLowerCase()));
    return d ? el('button', { type: 'button', className: 'cite', textContent: `${s.book} p. ${s.page}`, 'aria-label': `Open the ${s.book} rulebook at page ${s.page}`, onclick: () => open(d.id, s.page) })
      : el('span', { className: 'num', textContent: `(${s.book} book, PDF page ${s.page})` });
  });
}
async function guides(id) {
  const box = $('#tab-guides'), here = location.hash;
  let list;
  try { if (!docs.length) await loadDocs(); list = await getJSON('/api/guides'); }
  catch { if (location.hash === here) box.replaceChildren(el('p', { textContent: 'The guides could not be loaded. Check that you’re on the house Wi-Fi.' })); return; }
  if (location.hash !== here) return;
  const g = list.find(x => x.id === id), link = (href, text) => el('a', { className: 'btn', href, textContent: text });
  if (!g) {
    box.replaceChildren(...(id ? [el('p', { textContent: 'That guide isn’t here any more. Pick another.' })] : []),
      ...(list.length ? [el('ul', { className: 'powers' }, ...list.map(x => el('li', {}, el('a', { href: `#guides/${x.id}` }, el('strong', { textContent: x.title }), el('span', { textContent: x.sub })))))]
        : [el('p', { textContent: 'No guides yet. Add text files to the “guides” folder on the server.' })]));
  } else {
    const i = list.indexOf(g), step = (x, t) => x ? link(`#guides/${x.id}`, `${t}: ${x.title}`) : null;
    const draw = b => b.type === 'h' ? el('h3', { textContent: b.text }) : b.type === 'ul' ? el('ul', {}, ...b.items.map(x => el('li', {}, ...rich(x)))) : el('p', {}, ...rich(b.spans));
    const cut = g.blocks.findIndex(b => b.type === 'cut'), facts = cut < 0 ? [] : g.blocks.slice(0, cut), advice = g.blocks.slice(cut + 1);
    box.replaceChildren(...[el('div', { className: 'bar' }, link('#guides', 'All guides')), el('h2', { className: 'power', textContent: g.title }), el('p', { className: 'note', textContent: g.sub }),
      facts.length ? el('article', { className: 'hit guide' }, el('p', {}, el('span', { className: 'tag', textContent: 'From the rulebooks' })), ...facts.map(draw)) : null,
      el('article', { className: 'hit guide advice' }, el('p', {}, el('span', { className: 'tag', textContent: 'Strategy: opinion, not rules' })), ...advice.map(draw)),
      el('div', { className: 'bar' }, step(list[i - 1], 'Previous'), step(list[i + 1], 'Next'))].filter(Boolean));
  }
  scrollTo(0, 0);
}

// ---- Units tab ----
const NOTES = {
  inf: 'Attacks at 2 when paired with an artillery.', art: 'Supports one infantry or mech. infantry on attack.',
  mech: 'Attacks at 2 when paired with an artillery. Blitzes when paired with a tank.', tank: 'Blitzes. Pairs with a tactical bomber.',
  aaa: 'Before round one, up to 3 shots each, one per plane, hitting on 1. Moves in noncombat only.',
  ftr: 'Lands on carriers. Escorts and intercepts raids. Scrambles from air bases.',
  tac: 'Attacks at 4 when paired with a fighter or tank. Raids bases for one die. Lands on carriers.',
  bmr: 'Raids complexes and bases for one die plus 2.', sub: 'Surprise strike and submerge unless an enemy destroyer is present. Can’t hit planes.',
  dd: 'Cancels enemy sub abilities. Lets friendly planes hit subs.', ca: 'Bombards at 3.',
  cv: 'Two hits. Carries 2 fighters or tactical bombers, but none once damaged.', bb: 'Two hits. Bombards at 4.',
  trn: 'Always the last casualty. Destroyed if left undefended.',
};
$('#unit-table').append(el('thead', {}, el('tr', {}, ...['Unit', 'Cost', 'Attack', 'Defense', 'Move', 'Notes'].map(t => el('th', { textContent: t, scope: 'col' })))),
  el('tbody', {}, ...Object.entries(UNITS).filter(([k]) => NOTES[k]).map(([k, u]) => el('tr', {}, ...[u.name, u.cost, k === 'aaa' ? '–' : ATTACK[k] || u.a, k === 'aaa' ? '–' : u.d, u.m, NOTES[k]].map(t => el('td', { textContent: String(t) }))))));

// ---- Setup tab: a checklist, ticked off on each player's own phone ----
let placed = new Set();
try { placed = new Set(JSON.parse(localStorage.getItem('aa-global-setup-1')) || []); } catch { /* start clean */ }
const savePlaced = () => { try { localStorage.setItem('aa-global-setup-1', JSON.stringify([...placed])); } catch { /* private mode */ } };
const spotsOf = p => p.maps.flatMap(m => m.spots);
const progress = p => { const s = spotsOf(p), n = s.filter(x => placed.has(x.key)).length; return n === s.length ? 'All placed' : `${n} of ${s.length} spaces placed`; };
function clearTicks(list, what) {
  if (!confirm(`Clear the ticks for ${what} on this device?`)) return;
  list.forEach(s => placed.delete(s.key)); savePlaced(); setup(location.hash.split('/')[1]);
}
function setup(id) {
  const box = $('#tab-setup'), p = SETUP.find(x => x.id === id);
  if (!p) {
    box.replaceChildren(el('p', { className: 'note', textContent: 'Pick a power and tick off each space as you place it. Ticks are saved on this device only.' }),
      el('ul', { className: 'powers' }, ...SETUP.map(x => el('li', {}, el('a', { href: `#setup/${x.id}` }, el('strong', { textContent: x.name }), el('span', { textContent: `Starts with ${x.income}` }), el('span', { textContent: progress(x) }))))),
      el('div', { className: 'bar after' }, el('button', { type: 'button', textContent: 'Clear all ticks', onclick: () => clearTicks(SETUP.flatMap(spotsOf), 'every power') })));
  } else {
    const count = el('p', { className: 'note', role: 'status', textContent: progress(p) }), i = SETUP.indexOf(p);
    const link = (x, t) => x ? el('a', { className: 'btn', href: `#setup/${x.id}`, textContent: `${t}: ${x.name}` }) : null;
    const spot = s => el('li', {}, el('label', {}, el('input', { type: 'checkbox', checked: placed.has(s.key), onchange: e => { placed[e.target.checked ? 'add' : 'delete'](s.key); savePlaced(); count.textContent = progress(p); } }),
      el('span', {}, el('strong', { textContent: s.place }), el('span', { textContent: s.units }), s.note ? el('em', { textContent: s.note }) : null)));
    const group = (title, list) => list.length ? [el('h3', { textContent: title }), el('ul', { className: 'spots' }, ...list.map(spot))] : [];
    box.replaceChildren(el('div', { className: 'bar' }, el('a', { className: 'btn', href: '#setup', textContent: 'All powers' }), el('button', { type: 'button', textContent: 'Clear ticks', onclick: () => clearTicks(spotsOf(p), p.name) })),
      el('h2', { className: 'power', textContent: p.name }), el('p', { className: 'note', textContent: `Starts with ${p.income}.` }), count,
      ...p.maps.map(m => el('article', { className: 'hit' }, el('h2', { textContent: m.map === 'europe' ? 'Europe map' : 'Pacific map' }),
        ...group('Land', m.spots.filter(s => !s.sea)), ...group('Sea', m.spots.filter(s => s.sea)))),
      el('details', { className: 'panel tally' }, el('summary', { textContent: 'Pieces needed in total' }),
        el('dl', { className: 'facts' }, ...Object.entries(pieces(p)).flatMap(([k, n]) => [el('dt', { textContent: k[0].toUpperCase() + k.slice(1) }), el('dd', { textContent: n })]))),
      el('div', { className: 'bar after' }, ...[link(SETUP[i - 1], 'Previous'), link(SETUP[i + 1], 'Next')].filter(Boolean)));
  }
  scrollTo(0, 0);
}

// ---- Game tab: shared by everyone, see track.js ----
const game = gameTab({ $, el, stepper, check, onBuy(id, ipcs, factories) {
  const buyer = BUYERS.find(b => b.id === id), b = buy.baskets[id] ||= freshBasket(buyer);
  Object.assign(b, factories, { ipcs, repair: 0 }); // the game knows the factories and the damage on them
  buy.who = id; location.hash = 'buy';
} });

// ---- Tabs ----
function route() {
  const [name, doc, section] = location.hash.slice(1).split('/');
  const tab = ['game', 'tv', 'stats', 'battle', 'raid', 'buy', 'rules', 'guides', 'units', 'setup'].includes(name) ? name : 'battle';
  if ($('#viewer').open) $('#viewer').close();
  document.querySelectorAll('main > section').forEach(s => { s.hidden = s.id !== 'tab-' + tab; });
  document.querySelectorAll('nav a').forEach(a => a.dataset.tab === (tab === 'stats' ? 'game' : tab) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  document.body.classList.toggle('tv', tab === 'tv');
  game.show(tab);
  if (tab === 'guides') guides(doc);
  if (tab === 'buy') drawBuy();
  if (tab === 'setup') setup(doc);
  if (tab === 'rules') { read(doc, section === undefined ? -1 : Number(section)); if (doc) return; loadDocs(); if (matchMedia('(pointer: fine)').matches) $('#q').focus(); }
}
addEventListener('hashchange', route);
drawBattle(); drawRaid(); route(); drawBuy();
