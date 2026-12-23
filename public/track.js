// The Game tab and the TV view. The server holds the game; this polls it and sends entries.
import { apply, replay, current, turnKey, collects, roundDone, canTake, production, capitalLost, axisCities, burmaRoad, automatic, bonusValue, span, sideOf, ownerName,
  LAND, NAMES, WARS, BONUSES, LANE_NAMES, CITIES_TO_WIN } from './game.js';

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
    if (dirty && !document.activeElement?.matches('#tab-game input[type=number], #tab-game select')) draw();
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

  // ---- Ending a turn ----
  const draftFor = key => { if (!drafts.has(key)) drafts.set(key, { captures: [], bonus: {}, convoy: {} }); return drafts.get(key); };
  function sums(before, laneId, d) {
    const turn = turnKey(before, laneId), at = before.pausedAt ?? now(), pays = collects(before, laneId);
    const after = structuredClone(before);
    apply(after, { type: 'end', lane: laneId, turn, at, captures: d.captures });
    const lines = pays.map(id => {
      if (capitalLost(after, id)) return { id, lost: true, total: 0, chosen: [] };
      const list = BONUSES[id].map(b => { const auto = automatic(after, b), possible = !!b.due(after); return { b, auto, possible, on: d.bonus[id]?.[b.id] ?? auto, ipcs: bonusValue(after, b) }; });
      const chosen = list.filter(x => x.on), base = production(after, id), extra = chosen.reduce((n, x) => n + x.ipcs, 0);
      return { id, base, list, chosen: chosen.map(x => x.b.id), extra, total: Math.max(0, base + extra - (d.convoy[id] || 0)) };
    });
    return { turn, lines };
  }
  function turnForm(before, laneId, key, submit, extra) {
    const c = current(before, laneId), d = draftFor(key), box = el('div', { className: 'turn-form' });
    const redraw = () => {
      let r; try { r = sums(before, laneId, d); } catch (e) { d.captures = []; r = sums(before, laneId, d); }
      const groups = new Map();
      for (const t of LAND.values()) if (canTake(before, c, t.name) && !d.captures.includes(t.name)) {
        const here = laneId === 'all' || t.map === laneId || (laneId === 'opening' && t.map === 'pacific');
        const g = `${here ? '' : 'Other board: '}${ownerName(before.control[t.name])}`;
        groups.has(g) || groups.set(g, []); groups.get(g).push(t);
      }
      const sorted = [...groups].sort((a, b) => a[0].startsWith('Other') - b[0].startsWith('Other'));
      const pick = el('select', { 'aria-label': 'Add a territory you captured', onchange: e => { d.captures.push(e.target.value); redraw(); } },
        el('option', { value: '', textContent: 'Add a territory…', selected: true, disabled: true }),
        ...sorted.map(([label, ts]) => el('optgroup', { label }, ...ts.sort((a, b) => a.name.localeCompare(b.name)).map(t => el('option', { value: t.name, textContent: `${t.name} (${t.value})` })))));
      const tick = (id, x) => el('label', { className: 'check bonus' }, el('input', { type: 'checkbox', checked: x.on, onchange: e => { (d.bonus[id] ||= {})[x.b.id] = e.target.checked; redraw(); } }),
        el('span', {}, `${x.ipcs ? `+${x.ipcs}  ` : ''}${x.b.text}`, x.b.ask ? el('small', { textContent: 'Check the board and tick it if true' }) : null));
      box.replaceChildren(
        el('h3', { textContent: 'Captured or liberated this turn' }),
        el('div', { className: 'chips' }, ...d.captures.map(p => button(`${p} ✕`, () => { d.captures = d.captures.filter(x => x !== p); redraw(); }, { 'aria-label': `Remove ${p}` }))), pick,
        ...r.lines.flatMap(x => {
          const title = r.lines.length > 1 ? `${NAMES[x.id]}: ` : '';
          if (x.lost) return [el('p', { className: 'warn', textContent: `${title}The capital is held by the enemy, so there’s nothing to collect.` })];
          const shown = x.list.filter(y => y.on || y.possible), rest = x.list.filter(y => !shown.includes(y));
          return [el('h3', { textContent: `${title}Bonus income` }), ...(x.list.length ? [] : [note('None for this power.')]), ...shown.map(y => tick(x.id, y)),
            rest.length ? el('details', { open: openPanels.has('rest' + x.id), ontoggle: e => openPanels[e.target.open ? 'add' : 'delete']('rest' + x.id) }, el('summary', { textContent: `Not earned, going by the map (${rest.length})` }), ...rest.map(y => tick(x.id, y))) : null,
            el('div', { className: 'field' }, el('span', { textContent: `${title}IPCs lost to convoys` }), stepper(`${title}IPCs lost to convoys`, () => d.convoy[x.id] || 0, v => { d.convoy[x.id] = v; total(); })),
            el('p', { className: 'collect', id: `collect-${key}-${x.id}` })].filter(Boolean);
        }),
        c.id === 'united-states' && !r.lines.length ? note('The US collects its income when its turn on the other board is done.') : '',
        el('div', { className: 'bar after' }, button(submit.label, async () => {
          const f = sums(before, laneId, d);
          if (await send(submit.entry({ captures: d.captures, bonus: Object.fromEntries(f.lines.map(x => [x.id, x.chosen])), convoy: Object.fromEntries(f.lines.filter(x => !x.lost).map(x => [x.id, d.convoy[x.id] || 0])) }, f.turn))) { drafts.delete(key); openForms.delete(key); submit.done?.(); draw(); }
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
      : s.round === 3 ? 'You may declare war at the start of Collect Income this turn. Switch it on below before collecting.' : 'You may declare war this turn.');
    if (c.id === 'china') r.push(burmaRoad(s) ? 'The Burma Road is open, so you can buy artillery.' : 'The Burma Road is closed: infantry only.');
    return r;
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
    if (!c.partial) for (const e of c.econs) {
      const done = state.last[e]?.round === state.round ? state.rounds[state.round]?.[e]?.spent : 0;
      if (!capitalLost(state, e)) card.append(el('div', { className: 'field' }, el('span', {}, el('b', { textContent: `${state.money[e]} IPCs` }), c.econs.length > 1 ? ` ${NAMES[e]}` : ' to spend', done ? el('small', { textContent: `${done} spent this round` }) : null),
        el('span', { className: 'pair' }, button('Buy', () => onBuy(e, state.money[e]), { 'aria-label': `Buy units for ${NAMES[e]}` }), button('Spent…', () => {
          const v = prompt(`How many IPCs did ${NAMES[e]} spend? (It has ${state.money[e]}.)`);
          if (v !== null && v.trim() !== '') send({ type: 'buy', who: e, cost: Number(v) });
        }, { 'aria-label': `Enter an amount spent by ${NAMES[e]}` }))));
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
  const cities = () => ['europe', 'pacific'].map(m => ({ m, n: axisCities(state, m), need: CITIES_TO_WIN[m] }));
  function standings() {
    const rows = side => { const ids = Object.keys(NAMES).filter(id => sideOf(id) === side), sum = f => ids.reduce((n, id) => n + f(id), 0), inc = id => capitalLost(state, id) ? 0 : production(state, id);
      return [...ids.map(id => el('tr', { className: capitalLost(state, id) ? 'out' : '' }, el('th', { scope: 'row', textContent: NAMES[id] }), el('td', { textContent: inc(id) }), el('td', { textContent: state.money[id] }))),
        el('tr', { className: `sum ${side}` }, el('th', { scope: 'row', textContent: cap(side) }), el('td', { textContent: sum(inc) }), el('td', { textContent: sum(id => state.money[id]) }))]; };
    return el('table', { className: 'money' }, el('thead', {}, el('tr', {}, ...['Power', 'Income', 'In hand'].map(t => el('th', { scope: 'col', textContent: t })))), el('tbody', {}, ...rows('axis')), el('tbody', {}, ...rows('allies')));
  }
  function corrections() {
    const place = el('select', { 'aria-label': 'Territory' }, ...[...LAND.values()].sort((a, b) => a.name.localeCompare(b.name)).map(t => el('option', { value: t.name, textContent: `${t.name}: ${ownerName(state.control[t.name])}` })));
    const to = el('select', { 'aria-label': 'Belongs to' }, ...[...Object.keys(NAMES), 'dutch', 'pro-allies', 'pro-axis', 'strict'].map(id => el('option', { value: id, textContent: ownerName(id) })));
    const who = el('select', { 'aria-label': 'Power' }, ...Object.keys(NAMES).map(id => el('option', { value: id, textContent: `${NAMES[id]}: ${state.money[id]}` })));
    const ipcs = el('input', { type: 'number', inputMode: 'numeric', min: 0, max: 999, 'aria-label': 'IPCs in hand' });
    return panel('fix', 'Make a correction', note('Forgot a capture? Use Change on that turn in the history, so the income is put right too. These just set what the board or the bank says now.'),
      el('div', { className: 'fix' }, place, to, button('Set owner', () => { document.activeElement.blur(); send({ type: 'fix', place: place.value, to: to.value }); })),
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
  function rounds() {
    const ns = Object.keys(state.rounds), time = Object.entries(state.clock);
    if (!ns.length && !time.length) return null;
    return panel('rounds', 'Income and time so far', el('div', { className: 'scroll' }, el('table', { className: 'money' }, el('thead', {}, el('tr', {}, el('th', { textContent: 'Collected' }), ...ns.map(n => el('th', { textContent: `R${n}` })))),
      el('tbody', {}, ...Object.keys(NAMES).map(id => el('tr', {}, el('th', { scope: 'row', textContent: NAMES[id] }), ...ns.map(n => el('td', { textContent: state.rounds[n][id]?.income ?? '–' }))))))),
      el('dl', { className: 'facts' }, ...time.sort((a, b) => b[1] - a[1]).flatMap(([id, ms]) => [el('dt', { textContent: `${id === 'uk' ? 'United Kingdom' : NAMES[id]}: total turn time` }), el('dd', { textContent: span(ms) })])));
  }
  function editPanel() {
    const i = events.findIndex(e => e.id === editing), e = events[i], key = `edit-${e.id}`;
    const before = replay(events.slice(0, i)).state;
    if (!drafts.has(key)) {
      const ids = collects(before, e.lane);
      drafts.set(key, { captures: [...(e.captures || [])], convoy: { ...e.convoy }, bonus: Object.fromEntries(ids.map(id => [id, {}])) });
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
  const winning = () => cities().filter(x => x.n >= x.need).map(x => el('p', { className: 'warn', textContent: `The Axis holds ${x.n} ${cap(x.m)} victory cities. If it keeps ${x.need} for a full round, and still holds an Axis capital, it wins.` }));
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
      state.pausedAt === null ? button('Pause clock', () => send({ type: 'pause' })) : button('Restart clock', () => send({ type: 'resume' }), { className: 'go' }), el('a', { className: 'btn', href: '#tv', textContent: 'Monitor view' })),
      ...winning(), editing ? editPanel() : null,
      roundDone(state) ? el('div', { className: 'panel lane sync' }, el('h2', { textContent: `Round ${state.round} is done on both boards` }), note('Sync up, then start the next round together.'), button(`Start round ${state.round + 1}`, () => send({ type: 'round', round: state.round }), { className: 'go' })) : null,
      opening ? laneCard('opening') : el('div', { className: 'lanes' }, ...laneIds().map(laneCard)),
      el('div', { className: 'panel' }, el('h2', { textContent: 'Standings' }), el('p', { className: 'cities' }, ...cities().map(x => el('span', {}, `Axis cities, ${cap(x.m)}: `, el('b', { textContent: `${x.n} of ${x.need}` })))), standings()),
      panel('war', 'Who’s at war', note('These decide which bonuses count.'), ...Object.entries(WARS).map(([k, t]) => check(t, () => !!state.war[k], on => send({ type: 'war', war: k, on })))),
      purchases(), history(), corrections(), rounds(),
      panel('settings', 'Game settings', check('Play both boards at once', () => state.splitNext, on => send({ type: 'split', on })), note(state.split === state.splitNext ? 'Changes take effect at the start of a round.' : `From next round: ${state.splitNext ? 'both boards at once' : 'one turn at a time'}.`),
        button('Finish this game…', () => { if (confirm('Finish this game for everyone? It is kept on the server, but the tracker starts empty.')) send({ type: 'finish', rev }); }))].filter(Boolean));
  }
  function drawTV() {
    const box = $('#tab-tv');
    if (!state) { box.replaceChildren(lost() || el('p', { className: 'tv-empty', textContent: 'No game is running. Start one in the Game tab.' })); return; }
    const opening = state.split && current(state, 'opening'), done = roundDone(state);
    const laneBox = id => {
      const l = state.lanes[id], c = current(state, id), next = c && l.slots[l.i + 1];
      return el('section', { className: `tv-lane ${c ? sideOf(c.econs[0]) : 'idle'}` }, el('h2', { textContent: LANE_NAMES[id] }),
        el('strong', { textContent: c ? c.name : 'Done' }), c?.note ? el('p', { textContent: c.note }) : null,
        c ? el('span', { className: 'tick', 'data-lane': id, textContent: clock(elapsed(l)) }) : null,
        el('p', { className: 'tv-next' }, ...(c ? next ? ['Next: ', el('b', { textContent: next.name })] : ['Last turn this round'] : ['Waiting for the other board'])));
    };
    const total = side => { const ids = Object.keys(NAMES).filter(id => sideOf(id) === side); return el('div', { className: 'tv-total' }, el('span', { textContent: `${cap(side)} total` }), el('b', { textContent: ids.reduce((n, id) => n + state.money[id], 0) }),
      el('small', { textContent: `+${ids.reduce((n, id) => n + (capitalLost(state, id) ? 0 : production(state, id)), 0)}` })); };
    const powers = side => el('div', { className: `tv-side ${side}` }, total(side), ...Object.keys(NAMES).filter(id => sideOf(id) === side).map(id => el('div', { className: capitalLost(state, id) ? 'out' : '' },
      el('span', { textContent: NAMES[id] }), el('b', { textContent: state.money[id] }), el('small', { textContent: capitalLost(state, id) ? 'capital lost' : `+${production(state, id)}` }))));
    box.replaceChildren(...[lost(), el('div', { className: 'tv-top' }, el('h1', { textContent: `Round ${state.round}${state.pausedAt !== null ? ' (paused)' : ''}` }),
      ...cities().map(x => el('div', { className: `tv-city ${x.n >= x.need ? 'won' : ''}`, 'aria-label': `Axis holds ${x.n} of the ${x.need} ${cap(x.m)} victory cities it needs` }, el('span', { textContent: `Axis cities, ${cap(x.m)}` }), el('b', { textContent: `${x.n} / ${x.need}` }), el('i', {}, ...Array.from({ length: x.need }, (_, i) => el('u', { className: i < x.n ? 'on' : '' }))))),
      el('a', { className: 'btn', href: '#game', textContent: 'Exit' })),
      done ? el('p', { className: 'tv-empty', textContent: `Round ${state.round} is done. Sync up!` }) : el('div', { className: 'tv-lanes' }, ...(opening ? ['opening'] : laneIds()).map(laneBox)),
      el('div', { className: 'tv-money' }, el('p', { textContent: 'IPCs in hand, and income per turn' }), powers('axis'), powers('allies'))].filter(Boolean));
  }
  function draw() { dirty = false; if (tab === 'game') drawGame(); if (tab === 'tv') drawTV(); }

  poll();
  setInterval(() => { if (!document.hidden) poll(); }, 2500);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
  setInterval(() => { if (state) document.querySelectorAll('.tick').forEach(t => { const l = state.lanes[t.dataset.lane]; if (l?.since != null) t.textContent = clock(elapsed(l)); }); }, 1000);
  return { show(t) { tab = t; if (t === 'game' || t === 'tv') { draw(); poll(); } }, send, running: () => !!state };
}
