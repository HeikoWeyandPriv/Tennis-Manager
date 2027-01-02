/**
 * Raw counts (Rohzählungen) of a run: everything that was counted, so that new figures can later
 * be calculated for old runs. After a change of the engine they could not be played again
 * (docs/design/balancing.md, "Historie"; issue #223).
 */
import type { CountedPairing } from "./figures.ts";
import { PAIRINGS } from "./pairings.ts";
import { emptyTally } from "./tally.ts";
import type { Tally } from "./tally.ts";

/**
 * The counters of `Tally`, each with a list of its values in all batches. One object per batch
 * would repeat every name 20 times and make the files several times as large.
 */
type CountsOfBatches<T> = {
  readonly [K in keyof T]: T[K] extends number ? readonly number[] : CountsOfBatches<T[K]>;
};
/** By the id of the pairing. */
export type RawCounts = { readonly [pairingId: string]: CountsOfBatches<Tally> };

type Counters = { readonly [key: string]: number | Counters };
type CounterLists = { readonly [key: string]: readonly number[] | CounterLists };

/** `batches` are the same part of every tally; `shape` names its counters. */
function toLists(shape: Counters, batches: readonly Counters[]): CounterLists {
  return Object.fromEntries(
    Object.entries(shape).map(([key, value]) => {
      const parts = batches.map((batch) => batch[key]);
      return [
        key,
        typeof value === "number"
          ? parts.filter((part) => typeof part === "number")
          : toLists(
              value,
              parts.filter((part) => typeof part === "object"),
            ),
      ];
    }),
  );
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

const isList = (value: CounterLists[string] | undefined): value is readonly number[] =>
  Array.isArray(value);

/** The counters of one batch. A missing one must not become a wrong figure. */
function readBatch(
  shape: Counters,
  lists: CounterLists,
  batch: number,
  place: string,
): { [key: string]: number | Counters } {
  return Object.fromEntries(
    Object.entries(shape).map(([key, value]) => {
      const name = `${place}.${key}`;
      const list = lists[key];
      if (typeof value === "object") {
        if (list === undefined || isList(list)) {
          throw new Error(`Invalid raw counts: expected counters in ${name}.`);
        }
        return [key, readBatch(value, list, batch, name)];
      }
      const count = isList(list) ? list[batch] : undefined;
      if (typeof count !== "number") {
        throw new Error(
          `Invalid raw counts: expected a number in ${name}, batch ${String(batch)}.`,
        );
      }
      return [key, count];
    }),
  );
}

/** The results the raw counts came from; `measureAll` calculates the same figures from them. */
export function fromRawCounts(rawCounts: RawCounts): CountedPairing[] {
  return Object.entries(rawCounts).map(([id, lists]) => {
    const pairing = PAIRINGS.find((candidate) => candidate.id === id);
    if (pairing === undefined) {
      throw new Error(`Invalid raw counts: unknown pairing ${id}.`);
    }
    return {
      pairing,
      // `readBatch` has checked every counter of a tally.
      batches: lists.matches.map((_, batch) => readBatch(emptyTally(), lists, batch, id) as Tally),
    };
  });
}
