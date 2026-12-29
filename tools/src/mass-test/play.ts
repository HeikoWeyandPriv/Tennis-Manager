/** Plays the matches of the pairings and collects their counts. */
import { STANDARD_SCORING_FORMAT, startMatch } from "@tennis-manager/engine";
import type { Balancing } from "@tennis-manager/engine";
import { PAIRINGS } from "./pairings.ts";
import type { Pairing } from "./pairings.ts";
import { randomSource, SEED_RANGE } from "./random.ts";
import { addTally, emptyTally, tallyMatch } from "./tally.ts";
import type { Tally } from "./tally.ts";

/** Match that the engine broke off; it does not count. */
export type BrokenOffMatch = {
  readonly pairing: string;
  readonly seed: number;
  readonly message: string;
};

export type PairingResult = {
  readonly pairing: Pairing;
  /** The matches in several groups; how much these differ shows the influence of chance. */
  readonly batches: readonly Tally[];
  readonly brokenOff: readonly BrokenOffMatch[];
};

const NUMBER_OF_BATCHES = 20;

/**
 * Every match of a run has its own seed. The start is drawn from the seed of the run: if it was
 * the seed itself, runs with neighboring seeds would play almost the same matches.
 */
export function matchSeed(
  seed: number,
  pairingIndex: number,
  matches: number,
  match: number,
): number {
  const start = Math.floor(randomSource(seed)() * SEED_RANGE);
  return (start + pairingIndex * matches + match) % SEED_RANGE;
}

export type PlayOptions = {
  readonly seed: number;
  /** Matches per pairing. */
  readonly matches: number;
  readonly balancing: Balancing;
};

export function playPairing(pairing: Pairing, options: PlayOptions): PairingResult {
  const { seed, matches, balancing } = options;
  const batches = Array.from({ length: Math.min(NUMBER_OF_BATCHES, matches) }, emptyTally);
  const brokenOff: BrokenOffMatch[] = [];
  // The place in the whole list, so that a section alone plays the same matches.
  const pairingIndex = PAIRINGS.findIndex(({ id }) => id === pairing.id);
  for (let match = 0; match < matches; match += 1) {
    const ownSeed = matchSeed(seed, pairingIndex, matches, match);
    // An invalid player or seed is a mistake of this tool and must not count as broken off.
    const state = startMatch({
      scoringFormat: STANDARD_SCORING_FORMAT,
      players: pairing.createPlayers(randomSource(ownSeed)),
      balancing,
      seed: ownSeed,
    });
    try {
      const batch = batches[match % batches.length];
      const tally = tallyMatch(state);
      if (batch !== undefined) {
        addTally(batch, tally);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      brokenOff.push({ pairing: pairing.id, seed: ownSeed, message });
    }
  }
  return { pairing, batches, brokenOff };
}
