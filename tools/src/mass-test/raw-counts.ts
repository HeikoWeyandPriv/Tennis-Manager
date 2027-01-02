/**
 * Raw counts (Rohzählungen) of a run: everything that was counted, so that new figures can later
 * be calculated for old runs. After a change of the engine they could not be played again
 * (docs/design/balancing.md, "Historie"; issue #223).
 */
import type { CountedPairing } from "./figures.ts";
import { PAIRINGS } from "./pairings.ts";
import { emptyTally } from "./tally.ts";
import type { Counters, Tally } from "./tally.ts";

/**
 * The counters of `Tally`, each with a list of its values in all batches. One object per batch
 * would repeat every name 20 times and make the files several times as large.
 */
type CountsOfBatches<T> = {
  readonly [K in keyof T]: T[K] extends number ? readonly number[] : CountsOfBatches<T[K]>;
};
/** By the id of the pairing. */
export type RawCounts = { readonly [pairingId: string]: CountsOfBatches<Tally> };

type CounterLists = { readonly [key: string]: readonly number[] | CounterLists };

const isNumber = (value: unknown): value is number => typeof value === "number";
const isList = (value: unknown): value is readonly number[] => Array.isArray(value);

/** `batches` are the same part of every tally; `shape` names its counters. */
function toLists(shape: Counters, batches: readonly Counters[]): CounterLists {
  const lists: { [key: string]: readonly number[] | CounterLists } = {};
  for (const [key, value] of Object.entries(shape)) {
    const parts = batches.map((batch) => batch[key]);
    // All tallies have the same shape: the filters drop nothing, they only tell the type.
    lists[key] =
      typeof value === "number"
        ? parts.filter(isNumber)
        : toLists(
            value,
            parts.filter((part) => typeof part === "object"),
          );
  }
  return lists;
}

export function toRawCounts(results: readonly CountedPairing[]): RawCounts {
  return Object.fromEntries(
    results.map(({ pairing, batches }) => [
      pairing.id,
      // `emptyTally` gives the lists exactly the shape of a tally.
      toLists(emptyTally(), batches) as CountsOfBatches<Tally>,
    ]),
  );
}

/**
 * Checks that every counter of `shape` has as many numbers as `matches`. Otherwise a damaged file,
 * or one from before a new counter, would lead to wrong figures without notice.
 */
function checkLists(
  shape: Counters,
  lists: CounterLists,
  matches: readonly number[],
  place: string,
): void {
  for (const [key, value] of Object.entries(shape)) {
    const list = lists[key];
    const name = `${place}.${key}`;
    if (typeof value === "object") {
      if (typeof list !== "object" || isList(list)) {
        throw new Error(`Invalid raw counts: expected a group of counters in ${name}.`);
      }
      checkLists(value, list, matches, name);
    } else if (!isList(list) || list.length !== matches.length || !list.every(isNumber)) {
      throw new Error(
        `Invalid raw counts: expected one number per batch in ${name}, as many as in "matches".`,
      );
    }
  }
}

/** The counters of one batch; the lists must have passed `checkLists`. */
function readBatch(lists: CounterLists, batch: number): Counters {
  const counters: Counters = {};
  for (const [key, list] of Object.entries(lists)) {
    // `checkLists` has made sure that there is a number; the 0 is only for the type.
    counters[key] = isList(list) ? (list[batch] ?? 0) : readBatch(list, batch);
  }
  return counters;
}

/** The results the raw counts came from; `measureAll` calculates the same figures from them. */
export function fromRawCounts(rawCounts: RawCounts): CountedPairing[] {
  return Object.entries(rawCounts).map(([id, lists]) => {
    const pairing = PAIRINGS.find((candidate) => candidate.id === id);
    if (pairing === undefined) {
      throw new Error(`Invalid raw counts: unknown pairing ${id}.`);
    }
    // Not as the type says: the file may be damaged.
    const matches: unknown = lists.matches;
    if (!isList(matches) || matches.length === 0) {
      throw new Error(`Invalid raw counts: expected the matches of every batch in ${id}.matches.`);
    }
    checkLists(emptyTally(), lists, matches, id);
    return {
      pairing,
      // `checkLists` has found every counter of a tally.
      batches: matches.map((_, batch) => readBatch(lists, batch) as Tally),
    };
  });
}
