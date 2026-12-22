export type Rng = () => number;

const increment = 0x6D2B79F5;

export function createSeededRng(seed: number, draws = 0): Rng {
  // Only the additive state carries between draws. Math.imul preserves its
  // low 32 bits exactly, including when resuming millions of draws into a career.
  let state = ((seed >>> 0) + Math.imul(increment, draws)) >>> 0;

  return () => {
    state = (state + increment) >>> 0;
    let output = Math.imul(state ^ (state >>> 15), 1 | state);
    output ^= output + Math.imul(output ^ (output >>> 7), 61 | output);
    return ((output ^ (output >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateSeed() {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const values = new Uint32Array(1);
    crypto.getRandomValues(values);
    return values[0];
  }

  return Math.floor(Math.random() * 0xFFFFFFFF);
}
