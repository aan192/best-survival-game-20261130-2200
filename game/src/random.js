/**
 * Deterministic random source for Emberfall.
 *
 * This file implements a tiny seeded PRNG (mulberry32) used for island generation
 * and other repeatable randomness. Given the same seed, it produces the same number
 * sequence, which makes gameplay setups, debugging, and screenshot staging
 * reproducible across runs and machines.
 *
 * The generator returns floats in [0, 1), matching common Math.random() usage while
 * keeping control in application code rather than global browser randomness.
 */
/**
 * Usage notes
 * -----------
 * The returned function is stateful: each call advances the stream, and the
 * closure holds the only copy of that state. Two consequences follow, and both
 * are relied on elsewhere:
 *
 * - Ask for a fresh generator whenever you want a known sequence. The world uses
 *   its own instance seeded from `?seed=N`, while purely decorative variation
 *   (star placement, ground tufts) spins up separate instances with its own
 *   constants — that way adding a visual flourish cannot shift the island layout
 *   or the wolf spawn order.
 * - Never share one instance between gameplay and presentation. Drawing must not
 *   consume the numbers a replay depends on, or the same seed would paint two
 *   different frames.
 *
 * The seed is coerced with `| 0`, so callers may pass any integer — including
 * values outside 32-bit range — and equality of behaviour is decided modulo
 * 2^32. Output is strictly below 1, so `Math.floor(r() * n)` is safe for an
 * index in [0, n).
 */
export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
