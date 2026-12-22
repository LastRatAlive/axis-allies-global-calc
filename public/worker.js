import { runBattles, summarize, newTally } from './engine.js';
const TRIALS = 20000, CHUNK = 1000;
let current = 0;
onmessage = ({ data }) => {
  const id = current = data.id, tally = newTally();
  const step = () => {
    if (id !== current) return;            // a newer battle replaced this one
    runBattles(data.cfg, CHUNK, tally);
    const done = tally.n >= TRIALS;
    if (tally.n === CHUNK || done) postMessage({ id, done, ...summarize(tally) });
    if (!done) setTimeout(step, 0);
  };
  step();
};
