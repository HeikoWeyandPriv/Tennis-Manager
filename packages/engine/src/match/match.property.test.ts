import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { PROPERTY_TEST_PARAMETERS } from "../property-test-config";
import { startMatch, step } from "./match";
import type { MatchState, PlayerId } from "./match-state";
import { STANDARD_SCORING_FORMAT } from "./scoring-format";

const playerArbitrary = fc.constantFrom<PlayerId>("playerA", "playerB");
const pointSequenceArbitrary = fc.array(playerArbitrary, { maxLength: 300 });
const seedArbitrary = fc.integer({ min: 0, max: 2 ** 32 - 1 });

/** Plays the winning players in order and returns every state, including the start. */
function playAll(start: MatchState, winningPlayers: readonly PlayerId[]): MatchState[] {
  const states = [start];
  let current = start;
  for (const winningPlayer of winningPlayers) {
    current = step(current, { kind: "pointResult", winningPlayer }).state;
    states.push(current);
  }
  return states;
}

describe("scoring properties", () => {
  it("points in the game stay between 0 and 4 and advantage only exists against 3", () => {
    fc.assert(
      fc.property(seedArbitrary, pointSequenceArbitrary, (seed, winningPlayers) => {
        const start = startMatch({ scoringFormat: STANDARD_SCORING_FORMAT, seed });
        for (const { score } of playAll(start, winningPlayers)) {
          const { playerA, playerB } = score.points;
          for (const [own, other] of [
            [playerA, playerB],
            [playerB, playerA],
          ] as const) {
            if (!Number.isInteger(own) || own < 0 || own > 4) {
              return false;
            }
            if (own === 4 && other !== 3) {
              return false;
            }
          }
        }
        return true;
      }),
      PROPERTY_TEST_PARAMETERS,
    );
  });

  it("step leaves the old state unchanged", () => {
    fc.assert(
      fc.property(
        seedArbitrary,
        pointSequenceArbitrary,
        playerArbitrary,
        (seed, winningPlayers, next) => {
          const state = playAll(
            startMatch({ scoringFormat: STANDARD_SCORING_FORMAT, seed }),
            winningPlayers,
          ).at(-1);
          if (state === undefined) {
            return false;
          }
          const before = JSON.stringify(state);
          step(state, { kind: "pointResult", winningPlayer: next });
          return JSON.stringify(state) === before;
        },
      ),
      PROPERTY_TEST_PARAMETERS,
    );
  });

  it("the same seed and inputs give the same state", () => {
    fc.assert(
      fc.property(seedArbitrary, pointSequenceArbitrary, (seed, winningPlayers) => {
        const run = (): MatchState | undefined =>
          playAll(startMatch({ scoringFormat: STANDARD_SCORING_FORMAT, seed }), winningPlayers).at(
            -1,
          );
        expect(run()).toEqual(run());
      }),
      PROPERTY_TEST_PARAMETERS,
    );
  });
});
