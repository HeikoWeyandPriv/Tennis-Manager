import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createRngStreams, nextInt } from "../rng/rng";
import { startMatch, step } from "./match";
import type { MatchState, PlayerId } from "./match-state";
import { STANDARD_SCORING_FORMAT } from "./scoring-format";

const A: PlayerId = "playerA";
const B: PlayerId = "playerB";

function newMatch(firstServer: PlayerId = A): MatchState {
  return startMatch({ scoringFormat: STANDARD_SCORING_FORMAT, seed: 1, firstServer });
}

/** Plays the given winning players in order and returns the final state. */
function play(state: MatchState, winningPlayers: readonly PlayerId[]): MatchState {
  return winningPlayers.reduce(
    (current, winningPlayer) => step(current, { kind: "pointResult", winningPlayer }).state,
    state,
  );
}

function points(a: number, b: number): { playerA: number; playerB: number } {
  return { playerA: a, playerB: b };
}

describe("scoring format", () => {
  it("defines the Standard variant as 2 / 6 / 7", () => {
    expect(STANDARD_SCORING_FORMAT).toEqual({ setsToWin: 2, gamesPerSet: 6, tiebreakPoints: 7 });
  });

  it.each([
    { setsToWin: 0, gamesPerSet: 6, tiebreakPoints: 7 },
    { setsToWin: 2, gamesPerSet: 0, tiebreakPoints: 7 },
    { setsToWin: 2, gamesPerSet: 6, tiebreakPoints: 2 },
    { setsToWin: 1.5, gamesPerSet: 6, tiebreakPoints: 7 },
    { setsToWin: 2, gamesPerSet: Number.NaN, tiebreakPoints: 7 },
    { setsToWin: 2, gamesPerSet: 6, tiebreakPoints: Number.POSITIVE_INFINITY },
    { setsToWin: -1, gamesPerSet: 6, tiebreakPoints: 7 },
  ])("rejects an invalid format at match start: %o", (scoringFormat) => {
    expect(() => startMatch({ scoringFormat, seed: 1 })).toThrow(/Invalid scoring format/);
  });

  it("rejects a missing parameter or a missing format", () => {
    // @ts-expect-error -- tiebreakPoints is missing on purpose (configuration from JSON)
    expect(() => startMatch({ scoringFormat: { setsToWin: 2, gamesPerSet: 6 }, seed: 1 })).toThrow(
      /tiebreakPoints/,
    );
    // @ts-expect-error -- null on purpose (configuration from JSON)
    expect(() => startMatch({ scoringFormat: null, seed: 1 })).toThrow(/Invalid scoring format/);
  });

  it("accepts the minimum values", () => {
    const scoringFormat = { setsToWin: 1, gamesPerSet: 1, tiebreakPoints: 3 };
    expect(() => startMatch({ scoringFormat, seed: 1 })).not.toThrow();
  });
});

describe("match start", () => {
  it("draws the first server once from the match-start stream", () => {
    const seed = 42;
    const streams = createRngStreams(seed);
    const coinToss = nextInt(streams.matchStart, 0, 1);
    const state = startMatch({ scoringFormat: STANDARD_SCORING_FORMAT, seed });
    expect(state.server).toBe(coinToss.value === 0 ? A : B);
    expect(state.rngStreams).toEqual({ ...streams, matchStart: coinToss.rngStream });
  });

  it("covers both players as first server across seeds", () => {
    const servers = new Set<PlayerId>();
    for (let seed = 0; seed < 50; seed += 1) {
      servers.add(startMatch({ scoringFormat: STANDARD_SCORING_FORMAT, seed }).server);
    }
    expect(servers).toEqual(new Set([A, B]));
  });

  it("does not draw when the first server is given", () => {
    const seed = 7;
    for (const firstServer of [A, B]) {
      const state = startMatch({ scoringFormat: STANDARD_SCORING_FORMAT, seed, firstServer });
      expect(state.server).toBe(firstServer);
      expect(state.rngStreams).toEqual(createRngStreams(seed));
    }
  });

  it("rejects an unknown first server and an invalid seed", () => {
    const unknownServer = {
      scoringFormat: STANDARD_SCORING_FORMAT,
      seed: 1,
      firstServer: "playerC",
    };
    // @ts-expect-error -- unknown player on purpose (configuration from JSON)
    expect(() => startMatch(unknownServer)).toThrow(/first server/);
    expect(() => startMatch({ scoringFormat: STANDARD_SCORING_FORMAT, seed: -1 })).toThrow(/seed/);
  });

  it("starts at 0:0 and keeps the state JSON-serializable", () => {
    const state = newMatch();
    expect(state.score).toEqual({ points: points(0, 0), games: points(0, 0) });
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });

  it("shares no objects between states or with the configuration", () => {
    const scoringFormat = { setsToWin: 2, gamesPerSet: 6, tiebreakPoints: 7 };
    const first = startMatch({ scoringFormat, seed: 3 });
    const second = startMatch({ scoringFormat, seed: 3 });
    expect(first.score.points).not.toBe(first.score.games);
    expect(first.score.points).not.toBe(second.score.points);
    expect(first.scoringFormat).not.toBe(scoringFormat);
  });
});

describe("game counting", () => {
  it("server wins the game from 40:30", () => {
    const state = play(newMatch(A), [A, A, A, B, B]);
    expect(state.score.points).toEqual(points(3, 2));
    const result = step(state, { kind: "pointResult", winningPlayer: A });
    expect(result.state.score).toEqual({ points: points(0, 0), games: points(1, 0) });
  });

  it("keeps points within 0 to 4 and returns to deuce 3:3 after an advantage", () => {
    const deuce = play(newMatch(A), [A, A, A, B, B, B]);
    expect(deuce.score.points).toEqual(points(3, 3));
    const advantageReceiver = play(deuce, [B]);
    expect(advantageReceiver.score.points).toEqual(points(3, 4));
    const backToDeuce = step(advantageReceiver, { kind: "pointResult", winningPlayer: A });
    expect(backToDeuce.events.map((event) => event.kind)).toEqual(["point"]);
    expect(backToDeuce.state.score.points).toEqual(points(3, 3));
    const advantageServer = play(backToDeuce.state, [A]);
    expect(advantageServer.score.points).toEqual(points(4, 3));
    const won = step(advantageServer, { kind: "pointResult", winningPlayer: A });
    expect(won.events.map((event) => event.kind)).toEqual(["point", "game"]);
    expect(won.state.score).toEqual({ points: points(0, 0), games: points(1, 0) });
  });

  it("never lets points exceed 4 over a long deuce", () => {
    let state = play(newMatch(A), [A, A, A, B, B, B]);
    for (let round = 0; round < 20; round += 1) {
      state = play(state, [A, B]);
      expect(state.score.points).toEqual(points(3, 3));
    }
  });

  it("gives the game to the receiver at 0:40 (break)", () => {
    const state = play(newMatch(A), [B, B, B]);
    const result = step(state, { kind: "pointResult", winningPlayer: B });
    expect(result.state.score.games).toEqual(points(0, 1));
    expect(result.state.server).toBe(B);
    expect(result.events).toEqual([
      { kind: "point", winningPlayer: B, score: result.state.score },
      { kind: "game", winningPlayer: B, score: result.state.score },
    ]);
  });

  it("alternates the server after every game", () => {
    let state = newMatch(A);
    const servers: PlayerId[] = [];
    for (let game = 0; game < 4; game += 1) {
      state = play(state, [A, A, A, A]);
      servers.push(state.server);
    }
    expect(servers).toEqual([B, A, B, A]);
  });

  it("keeps the server within a game", () => {
    expect(play(newMatch(A), [A, B, A]).server).toBe(A);
  });

  it("keeps counting games without ending a set (sets follow in #98)", () => {
    const state = play(newMatch(A), Array<PlayerId>(4 * 8).fill(A));
    expect(state.score.games).toEqual(points(8, 0));
  });
});

describe("events", () => {
  it("emits the point event with the score after the point", () => {
    const { events } = step(newMatch(), { kind: "pointResult", winningPlayer: B });
    expect(events).toEqual([
      { kind: "point", winningPlayer: B, score: { points: points(0, 1), games: points(0, 0) } },
    ]);
  });

  it("emits point, then game; both carry the score after the game", () => {
    const state = play(newMatch(), [A, A, A]);
    const { events } = step(state, { kind: "pointResult", winningPlayer: A });
    const scoreAfterGame = { points: points(0, 0), games: points(1, 0) };
    expect(events).toEqual([
      { kind: "point", winningPlayer: A, score: scoreAfterGame },
      { kind: "game", winningPlayer: A, score: scoreAfterGame },
    ]);
  });
});

describe("step function", () => {
  it("leaves the old state unchanged", () => {
    const state = play(newMatch(), [A, A, A]);
    const snapshot = JSON.stringify(state);
    step(state, { kind: "pointResult", winningPlayer: A });
    expect(JSON.stringify(state)).toBe(snapshot);
  });

  it("gives identical results for the same seed and inputs, different for another seed", () => {
    const winningPlayers: PlayerId[] = [A, B, B, A, A, A, B, A, B, B, B, B];
    const run = (seed: number): MatchState =>
      play(startMatch({ scoringFormat: STANDARD_SCORING_FORMAT, seed }), winningPlayers);
    expect(run(99)).toEqual(run(99));
    expect(run(99).rngStreams).not.toEqual(run(100).rngStreams);
  });

  it("rejects an unknown kind and leaves the state unchanged", () => {
    const state = play(newMatch(), [A, B]);
    const snapshot = JSON.stringify(state);
    // @ts-expect-error -- unknown kind on purpose (input from JSON)
    expect(() => step(state, { kind: "unknown" })).toThrow(/Unknown input kind/);
    expect(JSON.stringify(state)).toBe(snapshot);
  });

  it("rejects an unknown player and leaves the state unchanged", () => {
    const state = play(newMatch(), [A, B]);
    const snapshot = JSON.stringify(state);
    // @ts-expect-error -- unknown player on purpose (input from JSON)
    expect(() => step(state, { kind: "pointResult", winningPlayer: "playerC" })).toThrow(
      /Unknown player/,
    );
    expect(JSON.stringify(state)).toBe(snapshot);
  });

  it("rejects an input without kind", () => {
    // @ts-expect-error -- missing kind on purpose (input from JSON)
    expect(() => step(newMatch(), { winningPlayer: A })).toThrow(/field 'kind'/);
  });
});

// Property tests with fast-check (ADR 0008). A fixed fast-check seed and a bounded
// number of runs keep them fast and reproducible in CI; a failure prints the
// counterexample, which can be replayed with this seed. The seed value is arbitrary.
const PROPERTY_TEST_PARAMETERS = { seed: 42, numRuns: 200 } as const;
// ADR 0016: a seed is an unsigned 32-bit integer.
const seedArbitrary = fc.integer({ min: 0, max: 2 ** 32 - 1 });
const playerArbitrary = fc.constantFrom(A, B);
// Long enough for several games with long deuces. TODO(#98): once sets and the match
// end exist, long sequences can end the match; step then throws on further inputs.
const MAX_POINTS_PER_SEQUENCE = 300;
const pointSequenceArbitrary = fc.array(playerArbitrary, { maxLength: MAX_POINTS_PER_SEQUENCE });
// ADR 0015 (supplement from #97): points 0 to 4, 4 is advantage, deuce is 3:3.
const ADVANTAGE_POINTS = 4;
const DEUCE_POINTS = 3;

/** Plays the given winning players in order and returns every state, start included. */
function playAll(start: MatchState, winningPlayers: readonly PlayerId[]): MatchState[] {
  const states = [start];
  let current = start;
  for (const winningPlayer of winningPlayers) {
    current = step(current, { kind: "pointResult", winningPlayer }).state;
    states.push(current);
  }
  return states;
}

function startWithSeed(seed: number): MatchState {
  return startMatch({ scoringFormat: STANDARD_SCORING_FORMAT, seed });
}

describe("properties", () => {
  it("points in the game always stay between 0 and 4", () => {
    fc.assert(
      fc.property(seedArbitrary, pointSequenceArbitrary, (seed, winningPlayers) =>
        playAll(startWithSeed(seed), winningPlayers).every(({ score }) =>
          [score.points.playerA, score.points.playerB].every(
            (value) => Number.isInteger(value) && value >= 0 && value <= ADVANTAGE_POINTS,
          ),
        ),
      ),
      PROPERTY_TEST_PARAMETERS,
    );
  });

  it("advantage (4) only exists against exactly 3, and the runs do reach it", () => {
    let runsWithAdvantage = 0;
    fc.assert(
      fc.property(seedArbitrary, pointSequenceArbitrary, (seed, winningPlayers) => {
        let sawAdvantage = false;
        const valid = playAll(startWithSeed(seed), winningPlayers).every(({ score }) => {
          const { playerA, playerB } = score.points;
          const advantage = playerA === ADVANTAGE_POINTS || playerB === ADVANTAGE_POINTS;
          sawAdvantage ||= advantage;
          return !advantage || Math.min(playerA, playerB) === DEUCE_POINTS;
        });
        if (sawAdvantage) {
          runsWithAdvantage += 1;
        }
        return valid;
      }),
      PROPERTY_TEST_PARAMETERS,
    );
    expect(runsWithAdvantage).toBeGreaterThan(0);
  });

  it("step leaves the old state unchanged", () => {
    fc.assert(
      fc.property(
        seedArbitrary,
        pointSequenceArbitrary,
        playerArbitrary,
        (seed, winningPlayers, nextWinningPlayer) => {
          const state = play(startWithSeed(seed), winningPlayers);
          const before = JSON.stringify(state);
          step(state, { kind: "pointResult", winningPlayer: nextWinningPlayer });
          return JSON.stringify(state) === before;
        },
      ),
      PROPERTY_TEST_PARAMETERS,
    );
  });

  it("the same seed and inputs give the same state", () => {
    fc.assert(
      fc.property(seedArbitrary, pointSequenceArbitrary, (seed, winningPlayers) => {
        const first = play(startWithSeed(seed), winningPlayers);
        const second = play(startWithSeed(seed), winningPlayers);
        return JSON.stringify(first) === JSON.stringify(second);
      }),
      PROPERTY_TEST_PARAMETERS,
    );
  });
});
