// Deterministic PRNG (mulberry32). The state is a single uint32 stored in the save, so a reloaded
// game continues the exact same sequence.

export function nextRandom(seed: number): [value: number, nextSeed: number] {
  let s = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, s >>> 0];
}

export function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    const [v, n] = nextRandom(s);
    s = n;
    return v;
  };
}
