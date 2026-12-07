// Seeded randomness. mulberry32: the same seed always gives the same sequence, which is what
// the screenshot staging and the deterministic replays rely on.

export function createRandom(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** A float in [from, to) drawn from a seeded generator. */
export function between(next, from, to) {
  return from + (to - from) * next();
}

/** An integer in [from, to] drawn from a seeded generator. */
export function pick(next, from, to) {
  return from + Math.floor(next() * (to - from + 1));
}
