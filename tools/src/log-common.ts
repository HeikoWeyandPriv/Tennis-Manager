// Shared by the log scripts (`score-log`, `point-log`), so that both name players and check
// seeds in the same way (issue #149).
import type { PlayerId } from "@tennis-manager/engine";

/** Short names of the players in all logs. */
export const PLAYER_LABEL: { readonly [P in PlayerId]: string } = { playerA: "A", playerB: "B" };

export const INVALID_SEED = "Ein Seed muss eine ganze Zahl von 0 bis 4294967295 sein.";

/** Whether a number is a 32-bit seed (ADR 0016). */
export function isValidSeed(seed: number): boolean {
  return Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff;
}
