// Seeded random source (mulberry32). Shared by physics callers and rules; imports nothing.

/** @typedef {import('./contracts').Rng} Rng */

/** @param {number} seed @returns {Rng} */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A fresh seed for a new match. @returns {number} */
export const newSeed = () => (Math.random() * 2 ** 32) >>> 0;
