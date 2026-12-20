import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { computeImportance } from "./importance";
import type { Importance } from "./importance";
import { startMatch, step } from "./match";
import type { MatchEvent } from "./match-event";
import type { MatchState, PerPlayer, PlayerId, SetResult } from "./match-state";
import type { ScoringFormat } from "./scoring-format";
import { STANDARD_SCORING_FORMAT } from "./scoring-format";

const A: PlayerId = "playerA";
const B: PlayerId = "playerB";

const pair = (a: number, b: number): PerPlayer => ({ playerA: a, playerB: b });

type Position = {
  points?: [number, number];
  games?: [number, number];
  sets?: [number, number];
  tiebreak?: [number, number];
  server?: PlayerId;
  scoringFormat?: ScoringFormat;
};

/** A state at the given score; the state is plain data, so tests can set it directly. */
function stateAt(position: Position): MatchState {
  const server = position.server ?? A;
  const base = startMatch({
    scoringFormat: position.scoringFormat ?? STANDARD_SCORING_FORMAT,
    seed: 1,
    firstServer: server,
  });
  const [pointsA, pointsB] = position.points ?? [0, 0];
  const [gamesA, gamesB] = position.games ?? [0, 0];
  const [setsA, setsB] = position.sets ?? [0, 0];
  const setResults: SetResult[] = [];
  return {
    ...base,
    server,
    score: {
      ...base.score,
      points: pair(pointsA, pointsB),
      games: pair(gamesA, gamesB),
      sets: pair(setsA, setsB),
      tiebreak:
        position.tiebreak === undefined
          ? null
          : { points: pair(...position.tiebreak), firstServer: server },
      setResults,
    },
  };
}

describe("importance", () => {
  it.each<{ name: string; position: Position; expected: Importance }>([
    { name: "15:0", position: { points: [1, 0] }, expected: 0 },
    { name: "0:0", position: {}, expected: 0 },
    { name: "30:30", position: { points: [2, 2] }, expected: 1 },
    { name: "deuce", position: { points: [3, 3] }, expected: 1 },
    {
      name: "40:15 for the server at 2:2 (game point)",
      position: { points: [3, 1], games: [2, 2] },
      expected: 2,
    },
    {
      name: "advantage for the server (game point)",
      position: { points: [4, 3], games: [2, 2] },
      expected: 2,
    },
    {
      name: "15:40 at 2:2 (break point)",
      position: { points: [1, 3], games: [2, 2] },
      expected: 3,
    },
    {
      name: "advantage for the receiver (break point)",
      position: { points: [3, 4], games: [2, 2] },
      expected: 3,
    },
    {
      name: "40:30 for the server at 5:4 in the 1st set (set point)",
      position: { points: [3, 2], games: [5, 4] },
      expected: 4,
    },
    {
      name: "set point for the receiver at 4:5",
      position: { points: [1, 3], games: [4, 5] },
      expected: 4,
    },
    {
      name: "break point that also ends the match",
      position: { points: [1, 3], games: [4, 5], sets: [0, 1] },
      expected: 5,
    },
    {
      name: "game point that also ends the match",
      position: { points: [3, 0], games: [5, 3], sets: [1, 0] },
      expected: 5,
    },
    { name: "tiebreak 1:1", position: { games: [6, 6], tiebreak: [1, 1] }, expected: 2 },
    { name: "tiebreak 0:0", position: { games: [6, 6], tiebreak: [0, 0] }, expected: 2 },
    { name: "tiebreak 5:5", position: { games: [6, 6], tiebreak: [5, 5] }, expected: 3 },
    { name: "tiebreak 6:6", position: { games: [6, 6], tiebreak: [6, 6] }, expected: 3 },
    {
      name: "tiebreak 6:5 in the 1st set",
      position: { games: [6, 6], tiebreak: [6, 5] },
      expected: 4,
    },
    {
      name: "tiebreak 6:5 in the deciding set",
      position: { games: [6, 6], sets: [1, 1], tiebreak: [6, 5] },
      expected: 5,
    },
  ])("$name -> $expected", ({ position, expected }) => {
    expect(computeImportance(stateAt(position))).toBe(expected);
  });

  it("takes the tiebreak threshold from the scoring format", () => {
    const scoringFormat: ScoringFormat = { setsToWin: 2, gamesPerSet: 6, tiebreakPoints: 10 };
    const level = (points: [number, number]) =>
      computeImportance(stateAt({ games: [6, 6], tiebreak: points, scoringFormat }));
    expect(level([5, 5])).toBe(2);
    expect(level([8, 8])).toBe(3);
  });
});

const playerArbitrary = fc.constantFrom(A, B);
const sequenceArbitrary = fc.array(playerArbitrary, { minLength: 0, maxLength: 400, size: "max" });
const formatArbitrary = fc.record({
  setsToWin: fc.integer({ min: 1, max: 3 }),
  gamesPerSet: fc.integer({ min: 1, max: 6 }),
  tiebreakPoints: fc.integer({ min: 3, max: 9 }),
});

describe("importance in the state", () => {
  it("is always the importance of the point just played, also in the point event", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 2 ** 32 - 1 }),
        formatArbitrary,
        sequenceArbitrary,
        (seed, scoringFormat, winners) => {
          let state = startMatch({ scoringFormat, seed });
          expect(state.importance).toBeNull();
          for (const winningPlayer of winners) {
            const expected = computeImportance(state);
            let result;
            try {
              result = step(state, { kind: "pointResult", winningPlayer });
            } catch {
              break; // the match is over
            }
            expect(result.state.importance).toBe(expected);
            const pointEvent = result.events[0];
            expect(pointEvent).toMatchObject({ kind: "point", importance: expected });
            state = result.state;
          }
        },
      ),
      { seed: 20261220, numRuns: 200 },
    );
  });
});

function eventsOf(state: MatchState, winners: readonly PlayerId[]): MatchEvent[][] {
  const perStep: MatchEvent[][] = [];
  let current = state;
  for (const winningPlayer of winners) {
    const result = step(current, { kind: "pointResult", winningPlayer });
    perStep.push([...result.events]);
    current = result.state;
  }
  return perStep;
}

const kinds = (events: readonly MatchEvent[]): string[] => events.map((event) => event.kind);
const gameFor = (player: PlayerId): PlayerId[] => [player, player, player, player];

describe("changeover and set break", () => {
  const newMatch = (): MatchState =>
    startMatch({ scoringFormat: STANDARD_SCORING_FORMAT, seed: 1, firstServer: A });

  it("changes over after the 1st game, then every two games", () => {
    const games = [A, B, A, B, A, B];
    let state = newMatch();
    const changeoverAfterGame: boolean[] = [];
    for (const winner of games) {
      const steps = eventsOf(state, gameFor(winner));
      for (const winningPlayer of gameFor(winner)) {
        state = step(state, { kind: "pointResult", winningPlayer }).state;
      }
      changeoverAfterGame.push(kinds(steps[steps.length - 1] ?? []).includes("changeover"));
    }
    expect(changeoverAfterGame).toEqual([true, false, true, false, true, false]);
  });

  it("changes over every 6 tiebreak points", () => {
    let state = stateAt({ games: [6, 6], tiebreak: [0, 0] });
    const alternating = Array.from({ length: 12 }, (_, index) => (index % 2 === 0 ? A : B));
    const changeovers: number[] = [];
    alternating.forEach((winningPlayer, index) => {
      const result = step(state, { kind: "pointResult", winningPlayer });
      if (kinds(result.events).includes("changeover")) {
        changeovers.push(index + 1);
      }
      state = result.state;
    });
    expect(changeovers).toEqual([6, 12]);
  });

  it("gives only the set break at the set end with an odd number of games (6:3)", () => {
    const state = stateAt({ games: [5, 3], points: [3, 0] });
    const result = step(state, { kind: "pointResult", winningPlayer: A });
    expect(kinds(result.events)).toEqual(["point", "game", "set", "setBreak"]);
  });

  it("gives only the set break after a tiebreak, even at a multiple of 6 points", () => {
    const state = stateAt({ games: [6, 6], tiebreak: [6, 5] });
    const result = step(state, { kind: "pointResult", winningPlayer: A });
    expect(result.state.score.tiebreak).toBeNull();
    expect(kinds(result.events)).toEqual(["point", "game", "set", "setBreak"]);
  });

  it("gives no set break and no changeover after the last set, only the match", () => {
    const state = stateAt({ games: [5, 3], points: [3, 0], sets: [1, 0] });
    const result = step(state, { kind: "pointResult", winningPlayer: A });
    expect(kinds(result.events)).toEqual(["point", "game", "set", "match"]);
  });

  it("starts the rhythm again after the 1st game of the new set", () => {
    const state = stateAt({ games: [5, 3], points: [3, 0] });
    const afterSet = step(state, { kind: "pointResult", winningPlayer: A }).state;
    const steps = eventsOf(afterSet, gameFor(B));
    expect(kinds(steps[3] ?? [])).toEqual(["point", "game", "changeover"]);
  });

  it("carries the score after the step and the winner in every event, in the fixed order", () => {
    const state = stateAt({ games: [5, 3], points: [3, 0] });
    const result = step(state, { kind: "pointResult", winningPlayer: A });
    for (const event of result.events) {
      expect(event.score).toEqual(result.state.score);
      if (event.kind !== "changeover" && event.kind !== "setBreak") {
        expect(event.winningPlayer).toBe(A);
      }
    }
    const mid = step(stateAt({ games: [0, 0], points: [3, 0] }), {
      kind: "pointResult",
      winningPlayer: A,
    });
    expect(mid.events.map((event) => event.score)).toEqual(mid.events.map(() => mid.state.score));
    expect(kinds(mid.events)).toEqual(["point", "game", "changeover"]);
  });
});
