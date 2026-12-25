// The Game tab and the TV view. The server holds the game; this polls it and sends entries.
import { apply, replay, current, turnKey, collects, roundDone, canTake, unlikely, production, capitalLost, GOALS, standing, winner, burmaRoad, automatic, bonusValue, span, roundTimes, turnTimes, lastTurns, average, sideOf, ownerName, spentThisRound,
  LAND, NAMES, WARS, WAR_CHOICES, facilities, factoriesOf, canBuild, BONUSES, LANE_NAMES } from './game.js';
import { nearest, matches } from './places.js';
import { FACILITIES } from './buy.js';

const cap = s => s[0].toUpperCase() + s.slice(1);
const clock = ms => { const m = Math.max(0, Math.floor(ms / 60000)); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
const LAST = { europe: 'pacific', pacific: 'europe' };

export function gameTab({ $, el, stepper, check, onBuy }) {
  let rev = -1, events = [], state = null, log = [], offset = 0, tab = '', offline = false, dirty = false, editing = null, busy = false;
  const drafts = new Map(), openPanels = new Set(), openForms = new Set();
  const now = () => Date.now() + offset;
  const button = (textContent, onclick, more) => el('button', { type: 'button', textContent, onclick, ...more });
  const note = textContent => el('p', { className: 'note', textContent });

  function accept(v) {
    offset = v.now - Date.now();
    if (!v.events || v.rev === rev) return false;
    rev = v.rev; events = v.events;
    ({ state, log } = events.length ? replay(events) : { state: null, log: [] });
    if (editing && !log.some(x => x.id === editing && !x.void)) editing = null;
    return true;
  }
  async function poll() {
    let changed = false;
    try {
      const r = await fetch(`/api/game?rev=${rev}`);
      if (!r.ok) throw new Error(r.status);
      changed = accept(await r.json());
      if (offline) { offline = false; changed = true; }
    } catch { if (!offline) { offline = true; changed = true; } }
    if (changed) dirty = true;
    // Don't redraw under someone who is typing.
    if (dirty && !document.activeElement?.matches('#tab-game input:not([type=checkbox]), #tab-game select')) draw();
  }
  async function send(entry) {
    if (busy) return false;
    busy = true;
    try {
      const r = await fetch('/api/game', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(entry) });
      const v = await r.json();
      if (!r.ok) { alert(v.error); await poll(); return false; }
      accept(v); draw();
      return true;
    } catch { alert('Couldn’t reach the server. Nothing was saved. Check the Wi-Fi and try again.'); return false; }
    finally { busy = false; }
  }

  // A power buys once a round. That matters most for the US, which has a turn on each board but one treasury.
  async function purchase(who, cost, items) {
    const seen = spentThisRound(state, who);
    if (seen && !confirm(`${NAMES[who]} already spent ${seen} IPCs this round${bought(who)}.\n\nIs this an extra purchase of ${cost} more?`)) return false;
    return send({ type: 'buy', who, cost, items, seen });
  }
  const bought = who => { const l = log.filter(x => x.type === 'buy' && !x.void && x.who === who && x.round === state.round).map(x => x.lines[0].split(': ')[1]).filter(Boolean); return l.length ? ` (${l.join('; ')})` : ''; };

  // ---- Ending a turn ----
  const draftFor = key => { if (!drafts.has(key)) drafts.set(key, { captures: [], bonus: {}, convoy: {}, built: {} }); return drafts.get(key); };
  const placed = d => Object.entries(d.built).filter(([, place]) => place).map(([k, place]) => ({ item: k.split('-')[0], place }));
  function sums(before, laneId, d) {
    const turn = turnKey(before, laneId), at = before.pausedAt ?? now(), pays = collects(before, laneId);
    const after = structuredClone(before);
    apply(after, { type: 'end', lane: laneId, turn, at, captures: d.captures, built: placed(d) });
    const lines = pays.map(id => {
      if (capitalLost(after, id)) return { id, lost: true, total: 0, chosen: [] };
      const list = BONUSES[id].map(b => { const auto = automatic(after, b), possible = !!b.due(after); return { b, auto, possible, on: d.bonus[id]?.[b.id] ?? auto, ipcs: bonusValue(after, b) }; });
      const chosen = list.filter(x => x.on), base = production(after, id), extra = chosen.reduce((n, x) => n + x.ipcs, 0);
      return { id, base, list, chosen: chosen.map(x => x.b.id), extra, total: Math.max(0, base + extra - (d.convoy[id] || 0)) };
    });
    return { turn, lines };
  }
  // Territories this power could have taken: nearest first, or by name.
  function finder(before, c, d, choose) {
    const side = sideOf(c.econs[0]), names = [...LAND.keys()], held = n => before.control[n];
    const own = [...names.filter(n => c.econs.includes(held(n))), ...d.captures];
    const allied = names.filter(n => sideOf(held(n)) === side && !c.econs.includes(held(n)));
    const all = nearest(names.filter(n => canTake(before, c, n) && !d.captures.includes(n)), own, allied, n => unlikely(before, c, n));
    const box = el('div', { className: 'finds' });
    let more = false;
    const input = el('input', { type: 'search', placeholder: 'Search, e.g. France or Paris', autocomplete: 'off', 'aria-label': 'Search territories', enterKeyHint: 'done' });
    const show = () => {
      const q = input.value.trim(), list = q ? all.filter(n => matches(n, q)) : all, few = more || q ? list : list.slice(0, 12);
      box.replaceChildren(...few.map(n => el('button', { type: 'button', onclick: () => choose(n) }, n, el('small', { textContent: `${LAND.get(n).value} · ${ownerName(held(n))}` }))),
        ...(few.length < list.length ? [button(`Show all ${list.length}`, () => { more = true; show(); }, { className: 'plain' })] : []),
        ...(list.length ? [] : [note(q && names.some(n => matches(n, q)) ? `${c.name} can’t capture that: your side already holds it, or the rules don’t allow it.` : 'No territory by that name.')]));
      return list;
    };
    input.addEventListener('input', show);
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const l = input.value.trim() ? show() : []; if (l.length) choose(l[0]); } });
    show();
    return [input, box];
  }
  function turnForm(before, laneId, key, submit, extra) {
    const c = current(before, laneId), d = draftFor(key), box = el('div', { className: 'turn-form' });
    const redraw = () => {
      let r; try { r = sums(before, laneId, d); } catch (e) { d.captures = []; d.built = {}; r = sums(before, laneId, d); }
      const pick = finder(before, c, d, name => { d.captures.push(name); redraw(); });
      // One place to choose for each factory or base this power has bought and not put down yet.
      const sites = c.econs.flatMap(id => Object.entries(before.pending[id] || {}).flatMap(([item, n]) => Array.from({ length: n }, (_, i) => {
        const k = `${item}-${id}-${i}`, ok = [...LAND.keys()].filter(p => canBuild(before, id, item, p)).sort();
        return el('label', { className: 'site' }, el('span', { textContent: FACILITIES[item].name }), el('select', { onchange: e => { d.built[k] = e.target.value; e.target.blur(); redraw(); } },
          el('option', { value: '', textContent: 'Where does it go?' }), ...ok.map(p => el('option', { value: p, textContent: p, selected: d.built[k] === p }))));
      })));
      const tick = (id, x) => el('label', { className: 'check bonus' }, el('input', { type: 'checkbox', checked: x.on, onchange: e => { (d.bonus[id] ||= {})[x.b.id] = e.target.checked; redraw(); } }),
        el('span', {}, `${x.ipcs ? `+${x.ipcs}  ` : ''}${x.b.text}`, x.b.ask ? el('small', { textContent: 'Check the board and tick it if true' }) : null));
      box.replaceChildren(
        ...(sites.length ? [el('h3', { textContent: 'Place new factories and bases' }), ...sites, note('Not on islands for factories, and naval bases need a coast.')] : []),
        el('h3', { textContent: 'Captured or liberated this turn' }),
        el('div', { className: 'chips' }, ...d.captures.map(p => button(`${p} ✕`, () => { d.captures = d.captures.filter(x => x !== p); redraw(); }, { 'aria-label': `Remove ${p}` }))), ...pick,
        ...r.lines.flatMap(x => {
          const title = r.lines.length > 1 ? `${NAMES[x.id]}: ` : '';
          if (x.lost) return [el('p', { className: 'warn', textContent: `${title}The capital is held by the enemy, so there’s nothing to collect.` })];
          const shown = x.list.filter(y => y.on || y.possible), rest = x.list.filter(y => !shown.includes(y));
          return [el('h3', { textContent: `${title}Bonus income` }), ...(x.list.length ? [] : [note('None for this power.')]), ...shown.map(y => tick(x.id, y)),
            rest.length ? el('details', { open: openPanels.has('rest' + x.id), ontoggle: e => openPanels[e.target.open ? 'add' : 'delete']('rest' + x.id) }, el('summary', { textContent: `Not earned, going by the map (${rest.length})` }), ...rest.map(y => tick(x.id, y))) : null,
            x.id === 'china' ? null : el('div', { className: 'field' }, el('span', { textContent: `${title}IPCs lost to convoys` }), stepper(`${title}IPCs lost to convoys`, () => d.convoy[x.id] || 0, v => { d.convoy[x.id] = v; total(); })),
            el('p', { className: 'collect', id: `collect-${key}-${x.id}` })].filter(Boolean);
        }),
        c.id === 'united-states' && !r.lines.length ? note('The US collects its income when its turn on the other board is done.') : '',
        el('div', { className: 'bar after' }, button(submit.label, async () => {
          const f = sums(before, laneId, d);
          if (await send(submit.entry({ captures: d.captures, built: placed(d), bonus: Object.fromEntries(f.lines.map(x => [x.id, x.chosen])), convoy: Object.fromEntries(f.lines.filter(x => !x.lost).map(x => [x.id, d.convoy[x.id] || 0])) }, f.turn))) { drafts.delete(key); openForms.delete(key); submit.done?.(); draw(); }
        }, { className: 'go' }), ...(extra || [])));
      total();
    };
    const total = () => {
      for (const x of sums(before, laneId, d).lines) { const p = box.querySelector(`[id="collect-${key}-${x.id}"]`); if (p) p.replaceChildren(x.id.startsWith('uk') ? `${NAMES[x.id]} collects ` : 'Collect ', el('b', { textContent: `${x.total} IPCs` }), ` (${x.base} territory${x.extra ? ` + ${x.extra} bonus` : ''}${d.convoy[x.id] ? ` − ${d.convoy[x.id]} convoys` : ''})`); }
    };
    redraw();
    return box;
  }

  function reminders(c) {
    const s = state, war = s.war.usJapan || s.war.usEurope, r = [];
    for (const id of c.econs) if (capitalLost(s, id)) r.push(`${NAMES[id]} can’t buy or collect while its capital is held by the enemy. It can still move and fight.`);
    if (c.partial) r.push('Move only the Soviet forces on the Pacific side.');
    if (c.id === 'soviet-union' && !s.war.sovietEurope) r.push(s.round >= 4 ? 'You may now declare war on Germany and Italy.' : 'You can’t declare war on Germany or Italy before round 4, unless one declares war on you or London falls.');
    if (c.id === 'united-states') r.push(war ? 'At war: your three mainland factories are major.' : s.round < 3 ? 'You can’t declare war unless the Axis declares war on you, takes London or North American territory, or Japan attacks the UK or ANZAC unprovoked.'
      : s.round === 3 ? 'You may declare war at the start of Collect Income this turn. Mark it here before collecting.' : 'You may declare war this turn.');
    if (c.id === 'china') r.push(burmaRoad(s) ? 'The Burma Road is open, so you can buy artillery.' : 'The Burma Road is closed: infantry only.');
    return r;
  }
  function raidForm(c, key) {
    const id = `raid-${key}`, own = [...LAND.keys()].filter(n => c.econs.includes(state.control[n])), foes = facilities(state, o => sideOf(o) && sideOf(o) !== sideOf(c.econs[0]));
    const order = nearest([...new Set(foes.map(x => x.place))], own, [], n => unlikely(state, c, n));
    const sorted = foes.sort((a, b) => order.indexOf(a.place) - order.indexOf(b.place));
    const target = el('select', { 'aria-label': 'Target' }, ...sorted.map((x, i) => el('option', { value: i, textContent: `${x.place}: ${x.name} (${x.damage} of ${x.max})` })));
    const hits = el('input', { type: 'number', inputMode: 'numeric', min: 0, max: 200, placeholder: 'Damage', 'aria-label': 'Damage rolled' });
    return el('details', { className: 'raid', open: openPanels.has(id), ontoggle: e => openPanels[e.target.open ? 'add' : 'delete'](id) }, el('summary', { textContent: 'Record a bombing raid' }),
      el('div', { className: 'fix' }, target, hits, button('Record damage', async () => { const x = sorted[target.value]; if (!x || hits.value === '') return; openPanels.delete(id); if (!await send({ type: 'raid', by: c.econs[0], place: x.place, what: x.what, hits: Number(hits.value) })) openPanels.add(id); })),
      note('Enter the total damage, with 2 added for each strategic bomber that got through. Anything over the limit is ignored.'));
  }
  const elapsed = l => (state.pausedAt ?? now()) - l.since;

  function laneCard(id) {
    const l = state.lanes[id], c = current(state, id), card = el('article', { className: 'panel lane' });
    const lastTurn = log.findLast(x => x.type === 'end' && x.lane === id && !x.void);
    const change = lastTurn ? button('Forgot something last turn?', () => { editing = lastTurn.id; draw(); $('#edit-turn')?.scrollIntoView(); }, { className: 'plain' }) : null;
    card.append(el('h2', { textContent: LANE_NAMES[id] }));
    if (!c) {
      const wait = l.since === null ? 'Waiting for the Soviet Far East moves.' : LAST[id] && current(state, LAST[id]) ? `Done for this round. Waiting for ${current(state, LAST[id]).name} on the other board.` : 'Done for this round.';
      card.append(el('p', { className: 'wait', textContent: wait }), ...(change ? [change] : []));
      return card;
    }
    const key = turnKey(state, id), next = l.slots[l.i + 1];
    card.append(el('div', { className: `now ${sideOf(c.econs[0])}` }, el('strong', { textContent: c.name }), el('span', { className: 'tick', 'data-lane': id, textContent: clock(elapsed(l)) })));
    if (c.note) card.append(note(c.note));
    if (next) card.append(el('p', { className: 'next' }, 'Next: ', el('b', { textContent: next.name }), '. Plan your buy now.'));
    card.append(...reminders(c).map(t => el('p', { className: 'remind', textContent: t })));
    const wars = c.partial ? [] : WAR_CHOICES[c.id] || [];
    if (wars.length) card.append(el('div', { className: 'wars' }, ...wars.map(([k, who]) => state.war[k] ? el('span', { className: 'at-war', textContent: `At war with ${who}` })
      : button(`Now at war with ${who}`, () => { if (confirm(`${WARS[k]}?\n\nThis changes bonus income for everyone involved. You can undo it in the history.`)) send({ type: 'war', war: k, on: true }); }))));
    if (!c.partial) for (const e of c.econs) {
      const done = spentThisRound(state, e);
      if (!capitalLost(state, e)) card.append(el('div', { className: 'field' }, el('span', {}, el('b', { textContent: `${state.money[e]} IPCs` }), c.econs.length > 1 ? ` ${NAMES[e]}` : ' to spend', done ? el('small', { textContent: `Already bought this round: ${done} IPCs${bought(e)}` }) : null),
        el('span', { className: 'pair' }, button(done ? 'Buy more' : 'Buy', () => onBuy(e, state.money[e], factoriesOf(state, e)), { 'aria-label': `Buy units for ${NAMES[e]}` }), button('Spent…', () => {
          const v = prompt(`How many IPCs did ${NAMES[e]} spend? (It has ${state.money[e]}.)`);
          if (v !== null && v.trim() !== '') purchase(e, Number(v), {});
        }, { 'aria-label': `Enter an amount spent by ${NAMES[e]}` }))));
    }
    if (!c.partial) {
      const hurt = facilities(state, o => c.econs.includes(o)).filter(x => x.damage);
      for (const x of hurt) { const who = state.control[x.place]; card.append(el('div', { className: 'field' }, el('span', {}, `${x.place}: ${x.name}`, el('small', { textContent: `${x.damage} of ${x.max} damage${x.what !== 'factory' && x.damage >= 3 ? ', out of action' : ''}` })),
        capitalLost(state, who) ? null : button('Repair…', () => { const v = prompt(`Repair how much? 1 IPC each. It has ${x.damage} damage, and ${NAMES[who]} has ${state.money[who]} IPCs.`, Math.min(x.damage, state.money[who])); if (v !== null && v.trim() !== '') send({ type: 'repair', who, place: x.place, what: x.what, n: Number(v) }); }))); }
      if (c.id !== 'china') card.append(raidForm(c, key));
    }
    if (openForms.has(key)) card.append(turnForm(state, id, key, { label: `End ${c.name}’s turn`, entry: (f, turn) => ({ type: 'end', lane: id, turn, ...f }) }, [button('Not yet', () => { openForms.delete(key); draw(); })]));
    else {
      const us = l.slots.findIndex((x, i) => i > l.i && x.id === 'united-states');
      card.append(el('div', { className: 'bar after' }, button('End turn…', () => { openForms.add(key); draw(); }, { className: 'go' }),
        ...(c.id === 'united-states' && next ? [button(`US later: ${next.name} first`, () => send({ type: 'jump', lane: id, turn: key, to: next.id }))] : []),
        ...(us > 0 ? [button('US goes now', () => send({ type: 'jump', lane: id, turn: key, to: 'united-states' }))] : [])));
    }
    if (change) card.append(change);
    card.append(el('ol', { className: 'order' }, ...l.slots.map((x, i) => el('li', { className: i < l.i ? 'done' : i === l.i ? 'on' : '', textContent: x.name }))));
    return card;
  }

  // ---- Everything below the turn cards ----
  const panel = (id, title, ...kids) => el('details', { className: 'panel', open: openPanels.has(id), ontoggle: e => openPanels[e.target.open ? 'add' : 'delete'](id) }, el('summary', { textContent: title }), ...kids);
  const cities = () => Object.values(GOALS).map(g => ({ ...g, n: g.count(state) }));
  function standings() {
    const rows = side => { const ids = Object.keys(NAMES).filter(id => sideOf(id) === side), sum = f => ids.reduce((n, id) => n + f(id), 0), inc = id => capitalLost(state, id) ? 0 : production(state, id);
      return [...ids.map(id => el('tr', { className: capitalLost(state, id) ? 'out' : '' }, el('th', { scope: 'row', textContent: NAMES[id] }), el('td', { textContent: inc(id) }), el('td', { textContent: state.money[id] }))),
        el('tr', { className: `sum ${side}` }, el('th', { scope: 'row', textContent: cap(side) }), el('td', { textContent: sum(inc) }), el('td', { textContent: sum(id => state.money[id]) }))]; };
    return el('table', { className: 'money' }, el('thead', {}, el('tr', {}, ...['Power', 'Income', 'In hand'].map(t => el('th', { scope: 'col', textContent: t })))), el('tbody', {}, ...rows('axis')), el('tbody', {}, ...rows('allies')));
  }
  function facilityPanel() {
    const rows = facilities(state, () => true);
    return panel('fac', 'Factories, bases and damage', ...Object.keys(NAMES).flatMap(id => { const mine = rows.filter(x => state.control[x.place] === id); return mine.length ? [el('h3', { textContent: NAMES[id] }),
      el('ul', { className: 'log' }, ...[...new Set(mine.map(x => x.place))].map(p => el('li', {}, el('span', { textContent: p }), el('span', { className: 'fac' }, ...mine.filter(x => x.place === p).map(x => el('span', { className: x.damage ? 'hurt' : '', textContent: x.damage ? `${cap(x.name)} ${x.damage}/${x.max}` : cap(x.name) }))))))] : []; }));
  }
  function corrections() {
    const place = el('select', { 'aria-label': 'Territory' }, ...[...LAND.values()].sort((a, b) => a.name.localeCompare(b.name)).map(t => el('option', { value: t.name, textContent: `${t.name}: ${ownerName(state.control[t.name])}` })));
    const to = el('select', { 'aria-label': 'Belongs to' }, ...[...Object.keys(NAMES), 'dutch', 'pro-allies', 'pro-axis', 'strict'].map(id => el('option', { value: id, textContent: ownerName(id) })));
    const who = el('select', { 'aria-label': 'Power' }, ...Object.keys(NAMES).map(id => el('option', { value: id, textContent: `${NAMES[id]}: ${state.money[id]}` })));
    const ipcs = el('input', { type: 'number', inputMode: 'numeric', min: 0, max: 999, 'aria-label': 'IPCs in hand' });
    const site = el('select', { 'aria-label': 'Territory' }, ...[...LAND.keys()].sort().map(n => el('option', { value: n, textContent: n })));
    const set = { 'Major factory': ['factory', 'major'], 'Minor factory': ['factory', 'minor'], 'No factory': ['factory', null], 'Air base': ['air', true], 'No air base': ['air', false], 'Naval base': ['naval', true], 'No naval base': ['naval', false] };
    const has = el('select', { 'aria-label': 'Has' }, ...Object.keys(set).map(t => el('option', { value: t, textContent: t })));
    return panel('fix', 'Make a correction', note('Forgot a capture? Use Change on that turn in the history, so the income is put right too. These just set what the board or the bank says now.'),
      el('div', { className: 'fix' }, place, to, button('Set owner', () => { document.activeElement.blur(); send({ type: 'fix', place: place.value, to: to.value }); })),
      el('div', { className: 'fix' }, site, has, button('Set factory or base', () => { document.activeElement.blur(); const [what, to] = set[has.value]; send({ type: 'facility', place: site.value, what, to }); })),
      el('div', { className: 'fix' }, who, ipcs, button('Set IPCs', () => { if (ipcs.value !== '') send({ type: 'money', who: who.value, ipcs: Number(ipcs.value) }); })));
  }
  function history() {
    const time = at => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    return panel('log', 'History and undo', el('ul', { className: 'log' }, ...log.toReversed().map(x => el('li', { className: x.void ? 'void' : '' },
      el('div', {}, el('small', { textContent: `Round ${x.round}, ${time(x.at)}${x.void ? ', undone' : x.edited ? ', changed' : ''}` }), ...x.lines.map(t => el('span', { textContent: t }))),
      x.void || x.type === 'start' ? '' : el('span', { className: 'pair' }, x.type === 'end' ? button('Change', () => { editing = x.id; draw(); $('#edit-turn')?.scrollIntoView(); }) : null,
        button('Undo', () => { if (confirm(`Undo this entry?\n\n${x.lines[0]}`)) send({ type: 'undo', id: x.id }); }))))));
  }
  function purchases() {
    const buys = log.filter(x => x.type === 'buy' && !x.void);
    return panel('buys', `Purchases (${buys.length})`, buys.length ? el('ul', { className: 'log' }, ...buys.toReversed().map(x => el('li', {}, el('div', {}, el('small', { textContent: `Round ${x.round}` }), el('span', { textContent: x.lines[0] }))))) : note('Nothing yet. Use Buy on a power’s turn, then confirm.'));
  }
  // Match an old turn's placements back to the choices on its form.
  function rebuilt(before, e) {
    const out = {}, used = {};
    for (const b of e.built || []) for (const id of current(before, e.lane).econs) { const n = used[b.item + id] || 0; if ((before.pending[id]?.[b.item] || 0) > n && canBuild(before, id, b.item, b.place)) { out[`${b.item}-${id}-${n}`] = b.place; used[b.item + id] = n + 1; break; } }
    return out;
  }
  function editPanel() {
    const i = events.findIndex(e => e.id === editing), e = events[i], key = `edit-${e.id}`;
    const before = replay(events.slice(0, i)).state;
    if (!drafts.has(key)) {
      const ids = collects(before, e.lane);
      drafts.set(key, { captures: [...(e.captures || [])], convoy: { ...e.convoy }, built: rebuilt(before, e), bonus: Object.fromEntries(ids.map(id => [id, {}])) });
      // Keep any choice that went against the map; the rest follows the corrected captures.
      const d = drafts.get(key);
      for (const x of sums(before, e.lane, d).lines) for (const y of x.list || []) { const was = (e.bonus?.[x.id] || []).includes(y.b.id); if (was !== y.auto) d.bonus[x.id][y.b.id] = was; }
    }
    const stop = () => { drafts.delete(key); editing = null; draw(); };
    return el('article', { className: 'panel edit', id: 'edit-turn' }, el('h2', { textContent: `Change ${current(before, e.lane).name}, round ${before.round}` }), note('Everything after this turn is recalculated.'),
      turnForm(before, e.lane, key, { label: 'Save the change', entry: f => ({ type: 'edit', id: e.id, ...f }), done: () => { editing = null; } }, [button('Cancel', stop)]));
  }

  const lost = () => offline ? el('p', { className: 'warn', role: 'status', textContent: 'Can’t reach the server. This may be out of date.' }) : null;
  const laneIds = () => state.split ? ['europe', 'pacific'] : ['all'];
  const winning = () => state.won ? [el('div', { className: `won ${state.won.side}` }, el('strong', { textContent: winner(state) }), el('span', { textContent: 'You can play on. If something was entered wrong, fix it in the history and this goes away.' }))] : standing(state).map(t => el('p', { className: 'warn', textContent: t }));
  function drawGame() {
    const box = $('#tab-game');
    if (!state) {
      box.replaceChildren(...[lost(), rev < 0 ? note(offline ? '' : 'Loading…') : el('div', { className: 'panel lane' }, el('h2', { textContent: 'Start a shared game' }),
        note('Everyone who opens this app sees the same game. It keeps turn order on both boards, clocks, captures, income and bonuses.'),
        el('div', { className: 'bar after' }, button('Start: both boards at once', () => send({ type: 'start', split: true }), { className: 'go' }), button('Start: one turn at a time', () => send({ type: 'start', split: false }))))].filter(Boolean));
      return;
    }
    const opening = state.split && current(state, 'opening');
    box.replaceChildren(...[lost(), el('div', { className: 'bar top' }, el('strong', { textContent: `Round ${state.round}` }),
      state.pausedAt === null ? button('Pause clock', () => send({ type: 'pause' })) : button('Restart clock', () => send({ type: 'resume' }), { className: 'go' }), el('a', { className: 'btn', href: '#stats', textContent: 'Game stats' }), el('a', { className: 'btn', href: '#tv', textContent: 'Monitor view' })),
      ...winning(), editing ? editPanel() : null,
      roundDone(state) ? el('div', { className: 'panel lane sync' }, el('h2', { textContent: `Round ${state.round} is done on both boards` }), note('Sync up, then start the next round together.'), button(`Start round ${state.round + 1}`, () => send({ type: 'round', round: state.round }), { className: 'go' })) : null,
      opening ? laneCard('opening') : el('div', { className: 'lanes' }, ...laneIds().map(laneCard)),
      el('div', { className: 'panel' }, el('h2', { textContent: 'Standings' }), el('p', { className: 'cities' }, ...cities().map(x => el('span', {}, `${x.label}: `, el('b', { textContent: `${x.n} of ${x.need}` })))), standings()),
      panel('war', 'Who’s at war', note('These decide which bonuses count.'), ...Object.entries(WARS).map(([k, t]) => check(t, () => !!state.war[k], on => send({ type: 'war', war: k, on })))),
      facilityPanel(), purchases(), history(), corrections(),
      panel('settings', 'Game settings', check('Play both boards at once', () => state.splitNext, on => send({ type: 'split', on })), note(state.split === state.splitNext ? 'Changes take effect at the start of a round.' : `From next round: ${state.splitNext ? 'both boards at once' : 'one turn at a time'}.`),
        button('Finish this game…', () => { if (confirm('Finish this game for everyone? It is kept on the server, but the tracker starts empty.')) send({ type: 'finish', rev }); }))].filter(Boolean));
  }
  const live = () => roundTimes(state, now()).at(-1);
  function drawStats() {
    const box = $('#tab-stats'), top = el('div', { className: 'bar top' }, el('strong', { textContent: 'Game stats' }), el('a', { className: 'btn', href: '#game', textContent: 'Back to the game' }));
    if (!state) { box.replaceChildren(...[lost(), top, note('No game is running. Round and turn times appear here once one starts.')].filter(Boolean)); return; }
    const rows = roundTimes(state, now()), turns = turnTimes(state), avg = average(rows.filter(r => r.done).map(r => r.ms)), split = rows.some(r => Object.keys(r.boards).length);
    const table = (heads, body, foot) => el('div', { className: 'scroll' }, el('table', { className: 'money stats' }, el('thead', {}, el('tr', {}, ...heads.map(t => el('th', { scope: 'col', textContent: t })))), el('tbody', {}, ...body, ...(foot ? [foot] : []))));
    const row = (head, cells, more) => el('tr', { ...more }, el('th', { scope: 'row', textContent: head }), ...cells.map(c => c instanceof Node ? el('td', {}, c) : el('td', { textContent: c ?? '–' })));
    const time = ms => ms == null ? null : span(ms), ns = rows.map(r => r.n), rs = ns.map(n => `R${n}`);
    box.replaceChildren(...[lost(), top,
      el('h2', { textContent: 'Round times' }),
      table(['Round', 'Time', ...(split ? ['Europe', 'Pacific'] : [])], rows.map(r => row(r.done ? `Round ${r.n}` : `Round ${r.n}, so far`, [r.done ? span(r.ms) : el('span', { className: 'tick', 'data-lane': 'round', textContent: clock(r.ms) }), ...(split ? [time(r.boards.europe), time(r.boards.pacific)] : [])])),
        avg === null ? null : row('Average round', [span(avg), ...(split ? ['', ''] : [])], { className: 'sum' })),
      note(`From the start of the round to its last turn, without paused time.${split ? ' The two boards run at the same time, so they are not added together. Board times start after the Soviet Far East turn.' : ''}`),
      el('h2', { textContent: 'Average turn, slowest first' }),
      turns.length ? table(['Power', 'Average', ...rs], turns.map(t => row(t.name, [el('b', { textContent: span(t.avg) }), ...ns.map(n => time(t.rounds[n]))]))) : note('Nothing yet. Times appear as turns end.'),
      el('h2', { textContent: 'IPCs collected' }),
      table(['Power', ...rs], Object.keys(NAMES).map(id => row(NAMES[id], ns.map(n => state.rounds[n]?.[id]?.income))))].filter(Boolean));
  }
  function drawTV() {
    const box = $('#tab-tv');
    if (!state) { box.replaceChildren(lost() || el('p', { className: 'tv-empty', textContent: 'No game is running. Start one in the Game tab.' })); return; }
    const opening = state.split && current(state, 'opening'), done = roundDone(state), hurt = facilities(state, () => true).filter(x => x.damage), past = roundTimes(state, now()).filter(r => r.done);
    const laneBox = id => {
      const l = state.lanes[id], c = current(state, id), next = c && l.slots[l.i + 1], past = state.won || standing(state).length > 1 ? [] : lastTurns(state, id, 3).reverse(); // banners need the room
      return el('section', { className: `tv-lane ${c ? sideOf(c.econs[0]) : 'idle'}` }, el('h2', { textContent: LANE_NAMES[id] }),
        el('strong', { textContent: c ? c.name : 'Done' }), c?.note ? el('p', { textContent: c.note }) : null,
        c ? el('span', { className: 'tick', 'data-lane': id, textContent: clock(elapsed(l)) }) : null,
        el('p', { className: 'tv-next' }, ...(c ? next ? ['Next: ', el('b', { textContent: next.name })] : ['Last turn this round'] : ['Waiting for the other board'])),
        past.length ? el('p', { className: 'tv-past' }, 'Last turns: ', ...past.map(x => el('span', {}, `${x.name} `, el('b', { textContent: span(x.ms) })))) : null);
    };
    const total = side => { const ids = Object.keys(NAMES).filter(id => sideOf(id) === side); return el('div', { className: 'tv-total' }, el('span', { textContent: `${cap(side)} total` }), el('b', { textContent: ids.reduce((n, id) => n + state.money[id], 0) }),
      el('small', { textContent: `+${ids.reduce((n, id) => n + (capitalLost(state, id) ? 0 : production(state, id)), 0)}` })); };
    const powers = side => el('div', { className: `tv-side ${side}` }, total(side), ...Object.keys(NAMES).filter(id => sideOf(id) === side).map(id => el('div', { className: capitalLost(state, id) ? 'out' : '' },
      el('span', { textContent: NAMES[id] }), el('b', { textContent: state.money[id] }), el('small', { textContent: capitalLost(state, id) ? 'capital lost' : `+${production(state, id)}` }))));
    box.replaceChildren(...[lost(), el('div', { className: 'tv-top' }, el('h1', { textContent: `Round ${state.round}${state.pausedAt !== null ? ' (paused)' : ''}` }),
      ...cities().map(x => el('div', { className: `tv-city ${x.side} ${x.n >= x.need ? 'full' : ''}` }, el('span', { textContent: x.label }), el('b', { textContent: `${x.n} / ${x.need}` }), el('i', {}, ...Array.from({ length: x.need }, (_, i) => el('u', { className: i < x.n ? 'on' : '' }))))),
      el('a', { className: 'btn', href: '#game', textContent: 'Exit' })),
      el('p', { className: 'tv-times' }, ...(done ? [] : [el('span', {}, 'This round ', el('b', { className: 'tick', 'data-lane': 'round', textContent: clock(live().ms) }))]),
        ...past.slice(-5).map(r => el('span', {}, `Round ${r.n} `, el('b', { textContent: span(r.ms) }))), past.length > 1 ? el('span', {}, 'Average ', el('b', { textContent: span(average(past.map(r => r.ms))) })) : null),
      state.won ? el('p', { className: `tv-win ${state.won.side}`, textContent: winner(state) }) : null, ...standing(state).map(t => el('p', { className: 'tv-warn', textContent: t })),
      done ? el('p', { className: 'tv-empty', textContent: `Round ${state.round} is done. Sync up!` }) : el('div', { className: 'tv-lanes' }, ...(opening ? ['opening'] : laneIds()).map(laneBox)),
      hurt.length ? el('p', { className: 'tv-damage' }, 'Bomb damage: ', ...hurt.map(x => el('span', { textContent: `${x.place} ${x.name} ${x.damage}/${x.max}` }))) : null,
      el('div', { className: 'tv-money' }, el('p', { textContent: 'IPCs in hand, and income per turn' }), powers('axis'), powers('allies'))].filter(Boolean));
  }
  function draw() { dirty = false; if (tab === 'game') drawGame(); if (tab === 'tv') drawTV(); if (tab === 'stats') drawStats(); }

  poll();
  setInterval(() => { if (!document.hidden) poll(); }, 2500);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
  setInterval(() => { if (state) document.querySelectorAll('.tick').forEach(t => { if (t.dataset.lane === 'round') { t.textContent = clock(live().ms); return; } const l = state.lanes[t.dataset.lane]; if (l?.since != null) t.textContent = clock(elapsed(l)); }); }, 1000);
  return { show(t) { tab = t; if (['game', 'tv', 'stats'].includes(t)) { draw(); poll(); } }, purchase, running: () => !!state };
}
