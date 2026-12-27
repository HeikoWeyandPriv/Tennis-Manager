/** A random seed of 32 bits; the user interface creates the seed of a match (ADR 0016). */
export function randomSeed(): number {
  const [seed = 0] = crypto.getRandomValues(new Uint32Array(1));
  return seed;
}
