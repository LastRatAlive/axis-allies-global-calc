// Keeps the shared game in one JSON file, written whole each time so a crash can't leave half a game.
import { mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import path from 'node:path';
import { apply, begin, replay, spentThisRound, GameError } from './public/game.js';

const FIELDS = ['type', 'who', 'cost', 'items', 'lane', 'turn', 'captures', 'bonus', 'convoy', 'to', 'round', 'on', 'war', 'place', 'ipcs', 'split', 'built', 'by', 'what', 'hits', 'n'];

export class Store {
  constructor(dir) {
    this.file = path.join(dir, 'game.json');
    this.dir = dir;
    this.game = { rev: 0, events: [] };
    try { this.game = JSON.parse(readFileSync(this.file, 'utf8')); replay(this.game.events); }
    catch (e) {
      if (e.code === 'ENOENT') return;
      if (this.game.events.length || e instanceof SyntaxError) {
        // Keep the unreadable file for a person to look at; never overwrite it.
        renameSync(this.file, path.join(dir, `unreadable-${Date.now()}.json`));
        console.error('The saved game could not be read, so it was set aside:', e.message);
        this.game = { rev: 0, events: [] };
      } else throw e;
    }
  }
  view(now = Date.now()) { return { rev: this.game.rev, now, events: this.game.events }; }
  save(events) {
    const next = { rev: this.game.rev + 1, events };
    mkdirSync(this.dir, { recursive: true });
    writeFileSync(this.file + '.tmp', JSON.stringify(next));
    renameSync(this.file + '.tmp', this.file);
    this.game = next;
  }
  add(input, now = Date.now()) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new GameError('That entry isn’t valid.');
    const { events } = this.game, e = { id: (events.at(-1)?.id || 0) + 1, at: now };
    for (const k of FIELDS) if (Object.hasOwn(input, k)) e[k] = input[k];
    if (e.type === 'start') {
      if (events.length) throw new GameError('A game is already running.');
      begin(e);
      return this.save([e]);
    }
    if (!events.length) throw new GameError('No game has been started.');
    if (e.type === 'undo') {
      const i = events.findIndex(x => x.id === input.id);
      if (i < 1 || events[i].void) throw new GameError('That entry can’t be undone.');
      const { log } = replay(events);
      const next = events.with(i, { ...events[i], void: true, lines: log[i].lines });
      try { replay(next); } catch (err) {
        if (err instanceof GameError) throw new GameError('Something later depends on that entry. Undo the later one first.');
        throw err;
      }
      return this.save(next);
    }
    if (e.type === 'edit') {
      // Change what a finished turn captured or collected, then replay everything after it.
      const i = events.findIndex(x => x.id === input.id);
      if (i < 1 || events[i].type !== 'end' || events[i].void) throw new GameError('Only a finished turn can be changed.');
      const next = events.with(i, { ...events[i], captures: input.captures, bonus: input.bonus, convoy: input.convoy, built: input.built, edited: now });
      replay(events.slice(0, i).concat(next[i])); // a mistake in the change itself gets its own message
      try { replay(next); } catch (err) {
        if (err instanceof GameError) throw new GameError(`That change clashes with a later entry: ${err.message} Use a correction instead.`);
        throw err;
      }
      return this.save(next);
    }
    if (e.type === 'finish') {
      // Old games are kept beside the new one.
      if (input.rev !== this.game.rev) throw new GameError('The game has moved on. Try again.');
      renameSync(this.file, path.join(this.dir, `game-${new Date(now).toISOString().replace(/[:.]/g, '-')}.json`));
      this.game = { rev: this.game.rev + 1, events: [] };
      return;
    }
    const { state } = replay(events);
    // The phone says how much it thinks this power has spent; if that's out of date, someone else just bought.
    if (e.type === 'buy' && Object.hasOwn(input, 'seen') && input.seen !== spentThisRound(state, input.who)) throw new GameError('Someone else just confirmed a purchase for this power. Check what was bought before adding more.');
    apply(state, e);
    this.save([...events, e]);
  }
}
