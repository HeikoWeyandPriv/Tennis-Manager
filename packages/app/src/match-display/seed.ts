/** Seeds of matches: random ones and those typed in (ADR 0016: 32-bit whole numbers). */

const MAX_SEED = 0xffffffff;

/** A random seed; the user interface creates the seed of a match (ADR 0016). */
export function randomSeed(): number {
  const [seed = 0] = crypto.getRandomValues(new Uint32Array(1));
  return seed;
}

/** Reads a typed seed, or returns `null` if it is none. */
export function parseSeed(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const seed = Number(trimmed);
  return seed <= MAX_SEED ? seed : null;
}
