/** Reading a typed seed, the same way in the app and in the tools (ADR 0016). */

/** Seeds are whole numbers of 32 bits. */
const MAX_SEED = 0xffffffff;

export const INVALID_SEED_TEXT = `Ein Seed muss eine ganze Zahl von 0 bis ${String(MAX_SEED)} sein.`;

/** Reads a seed typed as a decimal number, or returns `null` if it is none. */
export function parseSeed(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const seed = Number(trimmed);
  return seed <= MAX_SEED ? seed : null;
}
