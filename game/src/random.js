// Ashen Ward Tactics — random.js
// One job: a small seeded RNG so battles and screenshot staging are
// deterministic from a seed, and never depend on Math.random.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Roll 1..100 from the RNG.
export function roll100(rng) {
  return Math.floor(rng() * 100) + 1;
}

// Pick an element from an array with the RNG.
export function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}
