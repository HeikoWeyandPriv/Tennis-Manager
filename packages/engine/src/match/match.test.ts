import { describe, expect, it } from "vitest";
import { TEST_BALANCING } from "../balancing/test-balancing";
import type { Player } from "../player/player";
import { createTestPlayer } from "../player/test-player";
import { simulatePoint } from "../point-simulation/simulate-point";
import { createRngStreams, nextInt } from "../rng/rng";
import { step } from "./match";
import type { StepResult } from "./match-event";
import type { MatchState, PlayerId } from "./match-state";
import { STANDARD_SCORING_FORMAT } from "./scoring-format";
import { countPointFor, countPointsFor, startTestMatch } from "./test-match";

const A: PlayerId = "playerA";
const B: PlayerId = "playerB";

function newMatch(firstServer: PlayerId = A): MatchState {
  return startTestMatch({ scoringFormat: STANDARD_SCORING_FORMAT, seed: 1, firstServer });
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
    expect(() => startTestMatch({ scoringFormat, seed: 1 })).toThrow(/Invalid scoring format/);
  });

  it("rejects a missing parameter or a missing format", () => {
    const incomplete = { setsToWin: 2, gamesPerSet: 6 };
    // @ts-expect-error -- tiebreakPoints is missing on purpose (configuration from JSON)
    expect(() => startTestMatch({ scoringFormat: incomplete, seed: 1 })).toThrow(/tiebreakPoints/);
    // @ts-expect-error -- null on purpose (configuration from JSON)
    expect(() => startTestMatch({ scoringFormat: null, seed: 1 })).toThrow(
      /Invalid scoring format/,
    );
  });

  it("accepts the minimum values", () => {
    const scoringFormat = { setsToWin: 1, gamesPerSet: 1, tiebreakPoints: 3 };
    expect(() => startTestMatch({ scoringFormat, seed: 1 })).not.toThrow();
  });
});

describe("match start", () => {
  it("draws the first server once from the match-start stream", () => {
    const seed = 42;
    const streams = createRngStreams(seed);
    const coinToss = nextInt(streams.matchStart, 0, 1);
    const state = startTestMatch({ scoringFormat: STANDARD_SCORING_FORMAT, seed });
    expect(state.server).toBe(coinToss.value === 0 ? A : B);
    expect(state.rngStreams).toEqual({ ...streams, matchStart: coinToss.rngStream });
  });

  it("covers both players as first server across seeds", () => {
    const servers = new Set<PlayerId>();
    for (let seed = 0; seed < 50; seed += 1) {
      servers.add(startTestMatch({ scoringFormat: STANDARD_SCORING_FORMAT, seed }).server);
    }
    expect(servers).toEqual(new Set([A, B]));
  });

  it("does not draw when the first server is given", () => {
    const seed = 7;
    for (const firstServer of [A, B]) {
      const state = startTestMatch({ scoringFormat: STANDARD_SCORING_FORMAT, seed, firstServer });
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
    expect(() => startTestMatch(unknownServer)).toThrow(/first server/);
    expect(() => startTestMatch({ scoringFormat: STANDARD_SCORING_FORMAT, seed: -1 })).toThrow(
      /seed/,
    );
  });

  it("starts at 0:0 and keeps the state JSON-serializable", () => {
    const state = newMatch();
    const zero = { playerA: 0, playerB: 0 };
    expect(state.score).toEqual({
      points: zero,
      games: zero,
      sets: zero,
      tiebreak: null,
      setResults: [],
    });
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });

  it("shares no objects between states or with the configuration", () => {
    const scoringFormat = { setsToWin: 2, gamesPerSet: 6, tiebreakPoints: 7 };
    const first = startTestMatch({ scoringFormat, seed: 3 });
    const second = startTestMatch({ scoringFormat, seed: 3 });
    expect(first.score.points).not.toBe(first.score.games);
    expect(first.score.points).not.toBe(second.score.points);
    expect(first.scoringFormat).not.toBe(scoringFormat);
  });
});

describe("match start: players, balancing values and court halves", () => {
  const PLAYER_A = createTestPlayer({ technical: { forehand: 80 } });
  const PLAYER_B = createTestPlayer({ innate: { handedness: "left" } });
  const PLAYERS = { playerA: PLAYER_A, playerB: PLAYER_B };
  const start = (changes: Partial<Parameters<typeof startTestMatch>[0]> = {}): MatchState =>
    startTestMatch({ scoringFormat: STANDARD_SCORING_FORMAT, seed: 1, ...changes });

  it("holds copies of the balancing values", () => {
    const { balancing } = start();
    expect(balancing).toEqual(TEST_BALANCING);
    expect(balancing).not.toBe(TEST_BALANCING);
    expect(balancing.net).not.toBe(TEST_BALANCING.net);
  });

  // Every value differs from all others, so that a mixed-up attribute is noticed.
  const DISTINCT_PLAYER: Player = {
    technical: {
      forehand: 11,
      backhand: 12,
      power: 13,
      topspin: 14,
      slice: 15,
      dropShot: 16,
      lob: 17,
      netPlay: 18,
      powerServe: 19,
      kickServe: 20,
      sliceServe: 21,
    },
    physical: { stamina: 22, quickness: 23, regeneration: 24 },
    innate: { handedness: "left", height: 201, backhandType: "oneHanded", gameIntelligence: 25 },
    mental: { mentalStrength: 26, confidence: 27 },
  };

  it.each([A, B])("holds a copy of player %s without unknown fields", (id) => {
    const player = DISTINCT_PLAYER;
    const extended = {
      name: "Someone",
      technical: { ...player.technical, volley: 70 },
      physical: { ...player.physical, weight: 80 },
      innate: { ...player.innate, birthplace: "Somewhere" },
      mental: { ...player.mental, mood: 60 },
    };
    const copy = start({ players: { ...PLAYERS, [id]: extended } }).players[id];
    expect(copy).toEqual(player);
    // Also without unknown fields nothing may be shared with the caller.
    const plainCopy = start({ players: { ...PLAYERS, [id]: player } }).players[id];
    expect(plainCopy).not.toBe(player);
    for (const group of ["technical", "physical", "innate", "mental"] as const) {
      expect(plainCopy[group]).not.toBe(player[group]);
    }
  });

  it.each([A, B])("rejects a missing or invalid player %s", (id) => {
    const missing = { ...PLAYERS, [id]: undefined };
    expect(() => start({ players: missing })).toThrow(/Invalid player undefined/);
    const invalid = { ...PLAYERS, [id]: createTestPlayer({ technical: { slice: 101 } }) };
    expect(() => start({ players: invalid })).toThrow(/technical\.slice is 101/);
  });

  it.each([undefined, null])("rejects %s instead of players or balancing values", (value) => {
    // @ts-expect-error -- missing on purpose (configuration from JSON)
    expect(() => start({ players: value })).toThrow(/Invalid players/);
    // @ts-expect-error -- missing on purpose (configuration from JSON)
    expect(() => start({ balancing: value })).toThrow(/Invalid balancing values/);
  });

  it.each([A, B])("starts with player A below, also if %s serves first", (firstServer) => {
    expect(start({ firstServer }).courtHalves).toEqual({ playerA: "lower", playerB: "upper" });
  });
});

describe("playing the next point", () => {
  const PLAYERS = {
    playerA: createTestPlayer({ technical: { powerServe: 90 } }),
    playerB: createTestPlayer({ innate: { handedness: "left" } }),
  };
  const start = (seed: number, firstServer: PlayerId = A): MatchState =>
    startTestMatch({
      scoringFormat: STANDARD_SCORING_FORMAT,
      players: PLAYERS,
      seed,
      firstServer,
    });
  const SEEDS = Array.from({ length: 20 }, (_, seed) => seed);

  /** Plays points with "playPoint" until the first game is over. */
  function playGame(seed: number): StepResult[] {
    const results: StepResult[] = [];
    let state = start(seed);
    while (state.score.games.playerA + state.score.games.playerB === 0) {
      const result = step(state, { kind: "playPoint" });
      results.push(result);
      state = result.state;
    }
    return results;
  }

  const A_BELOW = { playerA: "lower", playerB: "upper" } as const;
  const A_ABOVE = { playerA: "upper", playerB: "lower" } as const;

  it.each([
    { server: A, courtHalves: A_BELOW, serverHalf: "lower" as const },
    { server: B, courtHalves: A_BELOW, serverHalf: "upper" as const },
    { server: A, courtHalves: A_ABOVE, serverHalf: "upper" as const },
    { server: B, courtHalves: A_ABOVE, serverHalf: "lower" as const },
  ])(
    "plays and counts the simulated points of a game: $server serves from the $serverHalf half",
    ({ server, courtHalves, serverHalf }) => {
      for (const seed of SEEDS) {
        // The halves are set directly, so that one game covers every combination.
        let state: MatchState = { ...start(seed, server), courtHalves };
        for (let point = 0; state.server === server; point += 1) {
          const expected = simulatePoint(
            {
              players: PLAYERS,
              server,
              serverHalf,
              serviceSide: point % 2 === 0 ? "deuce" : "advantage",
              rngStreams: state.rngStreams,
            },
            TEST_BALANCING,
          );
          const { winningPlayer, pointEnding, shotCount, shotEvents, rngStreams } = expected;
          const counted = countPointFor(state, winningPlayer);
          const [pointEvent, ...laterEvents] = counted.events;
          const result = step(state, { kind: "playPoint" });
          expect(result.events).toEqual([
            ...shotEvents,
            { ...pointEvent, pointEnding, shotCount },
            ...laterEvents,
          ]);
          expect(result.state).toEqual({ ...counted.state, rngStreams });
          expect(rngStreams.pointSimulation).not.toEqual(state.rngStreams.pointSimulation);
          state = result.state;
        }
      }
    },
  );

  it("lets the right player serve from the right place over whole matches", () => {
    // Everything expected is counted here from the number of games and tiebreak points alone.
    const seen = new Set<string>();
    for (const seed of SEEDS) {
      const firstServer = seed % 2 === 0 ? A : B;
      let state = start(seed, firstServer);
      let gamesInMatch = 0;
      let gamesInSet = 0;
      let pointsInGame = 0;
      let isABelowAtSetStart = true;
      for (let isOver = false; !isOver;) {
        const isTiebreak = gamesInSet === 12;
        const serveTurns = gamesInMatch + (isTiebreak ? Math.floor((pointsInGame + 1) / 2) : 0);
        const server = (serveTurns % 2 === 0) === (firstServer === A) ? A : B;
        const switches =
          Math.ceil(gamesInSet / 2) + (isTiebreak ? Math.floor(pointsInGame / 6) : 0);
        const isABelow: boolean = isABelowAtSetStart === (switches % 2 === 0);
        const isServerBelow = isABelow === (server === A);
        // Seen by the server the deuce side is on the right; above the net that is x < 0.
        const isDeuceSide = pointsInGame % 2 === 0;

        const { events, state: next } = step(state, { kind: "playPoint" });
        const [serve] = events;
        if (serve?.kind !== "shot") {
          throw new Error("Expected the serve as first event.");
        }
        expect(serve.hittingPlayer).toBe(server);
        expect(serve.contactPoint.y < 0).toBe(isServerBelow);
        expect(serve.contactPoint.x > 0).toBe(isServerBelow === isDeuceSide);
        seen.add([isTiebreak, server, isServerBelow, isDeuceSide].join());

        const kinds = events.map((event) => event.kind);
        pointsInGame += 1;
        if (kinds.includes("game")) {
          gamesInMatch += 1;
          gamesInSet += 1;
          pointsInGame = 0;
        }
        if (kinds.includes("set")) {
          // After an odd number of games the players switch in the set break.
          isABelowAtSetStart = isTiebreak ? !isABelow : isABelow === (gamesInSet % 2 === 0);
          gamesInSet = 0;
        }
        isOver = kinds.includes("match");
        state = next;
      }
    }
    // Every combination occurred, in normal games and in tiebreaks.
    expect(seen.size).toBe(16);
  });

  it("plays a service game to its end, the same for the same seed", () => {
    for (const seed of SEEDS) {
      const game = playGame(seed);
      expect(game.length).toBeGreaterThanOrEqual(4);
      const last = game.at(-1)!;
      const afterShots = last.events.filter((event) => event.kind !== "shot");
      expect(afterShots.map((event) => event.kind)).toEqual(["point", "game", "changeover"]);
      expect(last.events[0]?.kind).toBe("shot");
      expect(last.state.server).toBe(B);
      expect(playGame(seed)).toEqual(game);
    }
    expect(playGame(1)).not.toEqual(playGame(2));
  });

  it("keeps the state JSON-serializable and plays on from a reloaded state", () => {
    const { state } = step(start(5), { kind: "playPoint" });
    const reloaded: MatchState = JSON.parse(JSON.stringify(state));
    expect(reloaded).toEqual(state);
    expect(step(reloaded, { kind: "playPoint" })).toEqual(step(state, { kind: "playPoint" }));
  });

  it("adds the intermediate values only on request, with the same course", () => {
    const plain = step(start(5), { kind: "playPoint" });
    const detailed = step(start(5), { kind: "playPoint", withIntermediateValues: true });
    const valuesOf = (result: StepResult): boolean[] =>
      result.events.flatMap((event) =>
        event.kind === "shot" ? [event.intermediateValues !== null] : [],
      );
    expect(valuesOf(plain).some(Boolean)).toBe(false);
    expect(valuesOf(detailed).every(Boolean)).toBe(true);
    expect(detailed.state).toEqual(plain.state);
  });

  it("rejects a value for the intermediate values that is not a boolean", () => {
    // @ts-expect-error -- string on purpose (input from JSON)
    expect(() => step(start(1), { kind: "playPoint", withIntermediateValues: "true" })).toThrow(
      /withIntermediateValues true: expected a boolean/,
    );
  });

  it("throws after the match end and at the highest number of shots; the state stays", () => {
    const over = countPointsFor(start(1), Array<PlayerId>(48).fill(A));
    // One shot is never enough for a rally, so some point must reach the limit.
    const endless = startTestMatch({
      scoringFormat: STANDARD_SCORING_FORMAT,
      seed: 1,
      balancing: { ...TEST_BALANCING, maxShotsPerPoint: 1 },
    });
    const playOn = (state: MatchState): void => {
      let current = state;
      for (let point = 0; point < 20; point += 1) {
        const before = JSON.stringify(current);
        try {
          current = step(current, { kind: "playPoint" }).state;
        } catch (error) {
          expect(JSON.stringify(current)).toBe(before);
          throw error;
        }
      }
    };
    expect(() => playOn(over)).toThrow(/match is over at sets 2:0/);
    expect(() => playOn(endless)).toThrow(/did not end within 1 shots/);
  });
});

describe("step function", () => {
  it("leaves the old state unchanged", () => {
    const state = countPointsFor(newMatch(), [A, A, A]);
    const snapshot = JSON.stringify(state);
    step(state, { kind: "playPoint" });
    expect(JSON.stringify(state)).toBe(snapshot);
  });

  // "pointResult" was the input of M1 for a given winner; it must not work any more (#172).
  it.each(["unknown", "pointResult"])("rejects the kind %s, the state stays", (kind) => {
    const state = countPointsFor(newMatch(), [A, B]);
    const snapshot = JSON.stringify(state);
    // @ts-expect-error -- unknown kind on purpose (input from JSON)
    expect(() => step(state, { kind, winningPlayer: A })).toThrow(/Unknown input kind/);
    expect(JSON.stringify(state)).toBe(snapshot);
  });

  it("rejects an input without kind", () => {
    // @ts-expect-error -- missing kind on purpose (input from JSON)
    expect(() => step(newMatch(), { winningPlayer: A })).toThrow(/field 'kind'/);
  });
});
