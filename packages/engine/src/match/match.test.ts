import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { TEST_BALANCING } from "../balancing/test-balancing";
import type { Player } from "../player/player";
import { createTestPlayer } from "../player/test-player";
import { simulatePoint } from "../point-simulation/simulate-point";
import { createRngStreams, nextInt } from "../rng/rng";
import type { StepResult } from "./match";
import type { MatchEvent } from "./match-event";
import { computeImportance, IMPORTANCE } from "./importance";
import { step } from "./match";
import type { MatchScore, MatchState, PlayerId, SetResult } from "./match-state";
import type { ScoringFormat } from "./scoring-format";
import { STANDARD_SCORING_FORMAT } from "./scoring-format";
import { startTestMatch } from "./test-match";

const A: PlayerId = "playerA";
const B: PlayerId = "playerB";

function newMatch(firstServer: PlayerId = A): MatchState {
  return startTestMatch({ scoringFormat: STANDARD_SCORING_FORMAT, seed: 1, firstServer });
}

/** Plays the given winning players in order and returns the final state. */
function play(state: MatchState, winningPlayers: readonly PlayerId[]): MatchState {
  return winningPlayers.reduce(
    (current, winningPlayer) => step(current, { kind: "pointResult", winningPlayer }).state,
    state,
  );
}

function isOver(state: MatchState): boolean {
  return Object.values(state.score.sets).some((won) => won >= state.scoringFormat.setsToWin);
}

/** Plays the given winning players in order and returns every state, start included.
 * Stops quietly once the match is over (for random sequences); step throws after the end. */
function playAll(start: MatchState, winningPlayers: readonly PlayerId[]): MatchState[] {
  const states = [start];
  let current = start;
  for (const winningPlayer of winningPlayers) {
    if (isOver(current)) {
      break;
    }
    current = step(current, { kind: "pointResult", winningPlayer }).state;
    states.push(current);
  }
  return states;
}

/** Like `play`, but stops quietly once the match is over. */
function playUntilEnd(state: MatchState, winningPlayers: readonly PlayerId[]): MatchState {
  const states = playAll(state, winningPlayers);
  return states[states.length - 1]!;
}

function points(a: number, b: number): { playerA: number; playerB: number } {
  return { playerA: a, playerB: b };
}

/** Score with the given games, sets and finished sets, no points and no tiebreak. */
function scoreOf(
  games: [number, number],
  sets: [number, number] = [0, 0],
  setResults: readonly SetResult[] = [],
): MatchScore {
  return {
    points: points(0, 0),
    games: points(...games),
    sets: points(...sets),
    tiebreak: null,
    setResults,
  };
}

function setResult(
  winningPlayer: PlayerId,
  games: [number, number],
  tiebreak: [number, number] | null = null,
): SetResult {
  return {
    winningPlayer,
    games: points(...games),
    tiebreak: tiebreak === null ? null : points(...tiebreak),
  };
}

/** Plays `count` games won by `player` (4 straight points each). */
function winGames(state: MatchState, player: PlayerId, count: number): MatchState {
  return play(state, Array<PlayerId>(4 * count).fill(player));
}

/** Plays one game per entry, won by the given player. */
function playGames(state: MatchState, gameWinners: readonly PlayerId[]): MatchState {
  return gameWinners.reduce((current, winner) => winGames(current, winner, 1), state);
}

/** A, B alternating until A has `a` and B has `b` wins, so nobody pulls away early. */
function alternatingWinners(a: number, b: number): PlayerId[] {
  const sequence: PlayerId[] = [];
  for (let round = 0; round < Math.max(a, b); round += 1) {
    if (round < a) {
      sequence.push(A);
    }
    if (round < b) {
      sequence.push(B);
    }
  }
  return sequence;
}

/** Plays the tiebreak points from a state that is level at the games per set. */
function tiebreakUntil(state: MatchState, a: number, b: number): MatchState {
  return play(state, alternatingWinners(a, b));
}

const ONE_SET_FOUR_GAMES_FORMAT: ScoringFormat = {
  setsToWin: 1,
  gamesPerSet: 4,
  tiebreakPoints: 5,
};

/** Score of an event; shots carry none. */
function eventScore(event: MatchEvent | undefined): MatchScore | null {
  return event === undefined || event.kind === "shot" ? null : event.score;
}

function eventKinds(result: StepResult): MatchEvent["kind"][] {
  return result.events.map((event) => event.kind);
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
    expect(state.score).toEqual(scoreOf([0, 0]));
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
        // The halves are set directly, as they will be after a changeover (issue #174).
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
          const { winningPlayer, pointEnding, shotEvents, rngStreams } = expected;
          const counted = step(state, { kind: "pointResult", winningPlayer });
          const [pointEvent, ...laterEvents] = counted.events;
          const result = step(state, { kind: "playPoint" });
          expect(result.events).toEqual([
            ...shotEvents,
            { ...pointEvent, pointEnding },
            ...laterEvents,
          ]);
          expect(result.state).toEqual({ ...counted.state, rngStreams });
          expect(rngStreams.pointSimulation).not.toEqual(state.rngStreams.pointSimulation);
          state = result.state;
        }
      }
    },
  );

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
    const over = play(start(1), Array<PlayerId>(48).fill(A));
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

describe("game counting", () => {
  it("server wins the game from 40:30", () => {
    const state = play(newMatch(A), [A, A, A, B, B]);
    expect(state.score.points).toEqual(points(3, 2));
    const result = step(state, { kind: "pointResult", winningPlayer: A });
    expect(result.state.score).toEqual(scoreOf([1, 0]));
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
    expect(won.events.map((event) => event.kind)).toEqual(["point", "game", "changeover"]);
    expect(won.state.score).toEqual(scoreOf([1, 0]));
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
      {
        kind: "point",
        winningPlayer: B,
        score: result.state.score,
        importance: IMPORTANCE.breakPoint,
        pointEnding: null,
      },
      { kind: "game", winningPlayer: B, score: result.state.score },
      { kind: "changeover", score: result.state.score },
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
});

describe("events", () => {
  it("emits the point event with the score after the point", () => {
    const { events } = step(newMatch(), { kind: "pointResult", winningPlayer: B });
    expect(events).toEqual([
      {
        kind: "point",
        winningPlayer: B,
        score: { ...scoreOf([0, 0]), points: points(0, 1) },
        importance: IMPORTANCE.normal,
        pointEnding: null,
      },
    ]);
  });

  it("emits point, then game; both carry the score after the game", () => {
    const state = play(newMatch(), [A, A, A]);
    const { events } = step(state, { kind: "pointResult", winningPlayer: A });
    const scoreAfterGame = scoreOf([1, 0]);
    expect(events).toEqual([
      {
        kind: "point",
        winningPlayer: A,
        score: scoreAfterGame,
        importance: IMPORTANCE.gamePoint,
        pointEnding: null,
      },
      { kind: "game", winningPlayer: A, score: scoreAfterGame },
      { kind: "changeover", score: scoreAfterGame },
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
      play(startTestMatch({ scoringFormat: STANDARD_SCORING_FORMAT, seed }), winningPlayers);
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

describe("set counting", () => {
  it.each<{ games: [number, number]; ends: boolean }>([
    { games: [6, 4], ends: true },
    { games: [6, 5], ends: false },
    { games: [7, 5], ends: true },
  ])("games $games: set ends = $ends", ({ games: [a, b], ends }) => {
    // The last game is won by A; everything before it leads to a-1 : b.
    const before = playGames(newMatch(A), alternatingWinners(a - 1, b));
    expect(before.score.sets).toEqual(points(0, 0));
    const final = winGames(before, A, 1);
    expect(final.score.sets).toEqual(ends ? points(1, 0) : points(0, 0));
    expect(final.score.games).toEqual(ends ? points(0, 0) : points(a, b));
  });

  it("emits point, game, set, set break; all carry the score after the set, the set event its result", () => {
    const before = playGames(newMatch(A), alternatingWinners(5, 4));
    const result = step(play(before, [A, A, A]), { kind: "pointResult", winningPlayer: A });
    const scoreAfterSet = scoreOf([0, 0], [1, 0], [setResult(A, [6, 4])]);
    expect(result.state.score).toEqual(scoreAfterSet);
    expect(result.events).toEqual([
      {
        kind: "point",
        winningPlayer: A,
        score: scoreAfterSet,
        importance: IMPORTANCE.setPoint,
        pointEnding: null,
      },
      { kind: "game", winningPlayer: A, score: scoreAfterSet },
      { kind: "set", winningPlayer: A, score: scoreAfterSet, setResult: setResult(A, [6, 4]) },
      { kind: "setBreak", score: scoreAfterSet },
    ]);
  });

  it.each<{ games: [number, number]; nextServer: PlayerId }>([
    { games: [6, 0], nextServer: A },
    { games: [6, 1], nextServer: B },
    { games: [6, 3], nextServer: B },
  ])("keeps the game rhythm across the set boundary: $games", ({ games, nextServer }) => {
    // A serves the odd games; after an odd number of games B serves next, also in the new set.
    const state = playGames(newMatch(A), alternatingWinners(games[0], games[1]));
    expect(state.score.sets).toEqual(points(1, 0));
    expect(state.server).toBe(nextServer);
  });
});

describe("tiebreak", () => {
  const level = (opener: PlayerId = A): MatchState =>
    playGames(newMatch(opener), alternatingWinners(6, 6));

  it("starts at 6:6 with the game-rhythm server; the events already show it", () => {
    // A opened and served the odd games; B wins game 12 to 6:6, so A serves next.
    const before = playGames(newMatch(A), alternatingWinners(6, 5));
    const lastGame = step(play(before, [B, B, B]), { kind: "pointResult", winningPlayer: B });
    const tiebreak = { points: points(0, 0), firstServer: A };
    expect(lastGame.state.score.games).toEqual(points(6, 6));
    expect(lastGame.state.score.tiebreak).toEqual(tiebreak);
    expect(lastGame.state.server).toBe(A);
    for (const event of lastGame.events) {
      expect(eventScore(event)?.tiebreak).toEqual(tiebreak);
    }
  });

  it("counts its points separately from the game points", () => {
    const inside = tiebreakUntil(level(), 3, 2);
    expect(inside.score.tiebreak?.points).toEqual(points(3, 2));
    expect(inside.score.points).toEqual(points(0, 0));
  });

  it.each<{ tiebreak: [number, number]; ends: boolean }>([
    { tiebreak: [7, 5], ends: true },
    { tiebreak: [7, 6], ends: false },
    { tiebreak: [8, 6], ends: true },
    { tiebreak: [9, 7], ends: true },
  ])("tiebreak $tiebreak: ends = $ends", ({ tiebreak: [a, b], ends }) => {
    // Play to a-1 : b, then the last point for A.
    const before = tiebreakUntil(level(), a - 1, b);
    const result = step(before, { kind: "pointResult", winningPlayer: A });
    if (ends) {
      const result7to6 = setResult(A, [7, 6], [a, b]);
      expect(eventKinds(result)).toEqual(["point", "game", "set", "setBreak"]);
      expect(result.state.score).toEqual(scoreOf([0, 0], [1, 0], [result7to6]));
      expect(result.events[2]).toMatchObject({ kind: "set", setResult: result7to6 });
    } else {
      expect(eventKinds(result)).toEqual(["point"]);
      expect(result.state.score.tiebreak?.points).toEqual(points(a, b));
    }
  });

  it("lets the tiebreak run beyond the tiebreak points with a two-point lead", () => {
    const state = play(tiebreakUntil(level(), 6, 6), alternatingWinners(10, 10));
    expect(state.score.tiebreak?.points).toEqual(points(16, 16));
    expect(state.score.points).toEqual(points(0, 0));
  });

  it("serves: game-rhythm player first, then changing every two points", () => {
    let state = level();
    const servers: PlayerId[] = [state.server];
    for (let point = 0; point < 8; point += 1) {
      state = play(state, [point % 2 === 0 ? A : B]);
      servers.push(state.server);
    }
    expect(servers).toEqual([A, B, B, A, A, B, B, A, A]);
  });

  it.each<{ opener: PlayerId; tiebreak: [number, number] }>([
    { opener: A, tiebreak: [7, 0] },
    { opener: A, tiebreak: [7, 5] },
    { opener: A, tiebreak: [8, 6] },
    { opener: A, tiebreak: [9, 7] },
    { opener: B, tiebreak: [0, 7] },
    { opener: B, tiebreak: [6, 8] },
  ])(
    "opener $opener, tiebreak $tiebreak: the first receiver serves the next set",
    ({ opener, tiebreak: [a, b] }) => {
      // After 12 games the match opener serves first in the tiebreak.
      const start = level(opener);
      expect(start.score.tiebreak?.firstServer).toBe(opener);
      const lastWinner = a > b ? A : B;
      const before = tiebreakUntil(start, a > b ? a - 1 : a, a > b ? b : b - 1);
      const next = step(before, { kind: "pointResult", winningPlayer: lastWinner }).state;
      expect(next.score.setResults).toEqual([
        setResult(lastWinner, a > b ? [7, 6] : [6, 7], [a, b]),
      ]);
      expect(next.server).toBe(opener === A ? B : A);
    },
  );
});

describe("match end", () => {
  const wonSet = (state: MatchState, winner: PlayerId): MatchState =>
    playGames(state, Array<PlayerId>(6).fill(winner));

  it("ends 2:0; point, game, set and match carry the final score with all set results", () => {
    const firstSet = wonSet(newMatch(A), A);
    const beforeEnd = playGames(firstSet, Array<PlayerId>(5).fill(A));
    const result = step(play(beforeEnd, [A, A, A]), { kind: "pointResult", winningPlayer: A });
    const finalScore = scoreOf([0, 0], [2, 0], [setResult(A, [6, 0]), setResult(A, [6, 0])]);
    expect(eventKinds(result)).toEqual(["point", "game", "set", "match"]);
    expect(result.events.map(eventScore)).toEqual(Array(4).fill(finalScore));
    expect(result.events[3]).toEqual({ kind: "match", winningPlayer: A, score: finalScore });
  });

  it("does not end the match at 1:1 and ends it 2:1 with a tiebreak set in the history", () => {
    let state = wonSet(newMatch(A), A);
    state = wonSet(state, B);
    expect(state.score.sets).toEqual(points(1, 1));
    state = playGames(state, alternatingWinners(6, 6));
    const result = step(tiebreakUntil(state, 5, 6), { kind: "pointResult", winningPlayer: B });
    const finalScore = scoreOf(
      [0, 0],
      [1, 2],
      [setResult(A, [6, 0]), setResult(B, [0, 6]), setResult(B, [6, 7], [5, 7])],
    );
    expect(eventKinds(result)).toEqual(["point", "game", "set", "match"]);
    expect(result.events[3]).toEqual({ kind: "match", winningPlayer: B, score: finalScore });
  });

  it("rejects every input after the match end and keeps the state unchanged", () => {
    const state = wonSet(wonSet(newMatch(A), A), A);
    const snapshot = JSON.stringify(state);
    for (const winningPlayer of [A, B]) {
      expect(() => step(state, { kind: "pointResult", winningPlayer })).toThrow(
        /match is over at sets 2:0/,
      );
    }
    expect(JSON.stringify(state)).toBe(snapshot);
  });
});

describe("another scoring format", () => {
  const start = (): MatchState =>
    startTestMatch({ scoringFormat: ONE_SET_FOUR_GAMES_FORMAT, seed: 1, firstServer: A });

  it("wins a set with 4 games and a two-game lead, the match with 1 set", () => {
    const state = playGames(start(), alternatingWinners(3, 0));
    expect(state.score.games).toEqual(points(3, 0));
    const result = step(play(state, [A, A, A]), { kind: "pointResult", winningPlayer: A });
    expect(eventKinds(result)).toEqual(["point", "game", "set", "match"]);
  });

  it("starts the tiebreak at 4:4 and ends it at 5 points with two ahead", () => {
    const level = playGames(start(), alternatingWinners(4, 4));
    expect(level.score.tiebreak?.points).toEqual(points(0, 0));
    const notYet = tiebreakUntil(level, 5, 4);
    expect(notYet.score.tiebreak?.points).toEqual(points(5, 4));
    const won = play(tiebreakUntil(level, 4, 4), [A, A]);
    expect(isOver(won)).toBe(true);
    expect(won.score.setResults).toEqual([setResult(A, [5, 4], [6, 4])]);
  });

  it("starts no tiebreak before the games are level at the games per set (3:3)", () => {
    const state = playGames(start(), alternatingWinners(3, 3));
    expect(state.score.tiebreak).toBeNull();
  });
});

describe("changeover and set break", () => {
  /** Event kinds of the step that wins the next game for `winner` (4 straight points). */
  function kindsOfGameWin(state: MatchState, winner: PlayerId): MatchEvent["kind"][] {
    return eventKinds(
      step(play(state, [winner, winner, winner]), { kind: "pointResult", winningPlayer: winner }),
    );
  }

  it("changes over after games 1, 3, 5, 7, 9, 11 of a set, and not at the tiebreak start", () => {
    let state = newMatch(A);
    const changeoverAfterGame: boolean[] = [];
    for (const winner of alternatingWinners(6, 6)) {
      changeoverAfterGame.push(kindsOfGameWin(state, winner).includes("changeover"));
      state = winGames(state, winner, 1);
    }
    expect(changeoverAfterGame).toEqual(
      Array.from({ length: 12 }, (_, game) => game % 2 === 0 && game < 11),
    );
    expect(state.score.tiebreak).not.toBeNull();
  });

  it("changes over every 6 tiebreak points", () => {
    let state = playGames(newMatch(A), alternatingWinners(6, 6));
    const changeovers: number[] = [];
    alternatingWinners(6, 6).forEach((winningPlayer, index) => {
      const result = step(state, { kind: "pointResult", winningPlayer });
      if (eventKinds(result).includes("changeover")) {
        changeovers.push(index + 1);
      }
      state = result.state;
    });
    expect(changeovers).toEqual([6, 12]);
  });

  it("gives only the set break at the set end with an odd number of games (6:3)", () => {
    const state = playGames(newMatch(A), alternatingWinners(5, 3));
    expect(kindsOfGameWin(state, A)).toEqual(["point", "game", "set", "setBreak"]);
  });

  it("gives only the set break after a tiebreak ending after exactly 12 points (7:5)", () => {
    const level = playGames(newMatch(A), alternatingWinners(6, 6));
    const result = step(tiebreakUntil(level, 6, 5), { kind: "pointResult", winningPlayer: A });
    expect(result.state.score.setResults).toEqual([setResult(A, [7, 6], [7, 5])]);
    expect(eventKinds(result)).toEqual(["point", "game", "set", "setBreak"]);
  });

  it("gives no set break and no changeover after the last set, only the match", () => {
    const state = playGames(winGames(newMatch(A), A, 6), alternatingWinners(5, 3));
    expect(kindsOfGameWin(state, A)).toEqual(["point", "game", "set", "match"]);
  });

  it("starts the rhythm again after the 1st game of the new set", () => {
    const afterSet = playGames(newMatch(A), alternatingWinners(6, 3));
    expect(afterSet.score.sets).toEqual(points(1, 0));
    expect(kindsOfGameWin(afterSet, B)).toEqual(["point", "game", "changeover"]);
  });

  it("carries the score of the new state in every event, the winner where it applies", () => {
    const result = step(play(newMatch(A), [A, A, A]), { kind: "pointResult", winningPlayer: A });
    expect(result.events).toEqual([
      {
        kind: "point",
        winningPlayer: A,
        score: result.state.score,
        importance: IMPORTANCE.gamePoint,
        pointEnding: null,
      },
      { kind: "game", winningPlayer: A, score: result.state.score },
      { kind: "changeover", score: result.state.score },
    ]);
  });
});

describe("importance in the state", () => {
  it("is 0 (normal) at the match start", () => {
    expect(newMatch(A).importance).toBe(IMPORTANCE.normal);
  });

  it("is the importance of the point just played, not of the next one", () => {
    // 40:30 at 5:4: the next point is a set point; the last one (30:30) was stage 1.
    const state = play(playGames(newMatch(A), alternatingWinners(5, 4)), [A, B, A, B, A]);
    expect(state.importance).toBe(IMPORTANCE.deuce);
    expect(computeImportance(state)).toBe(IMPORTANCE.setPoint);
  });
});

// Property tests with fast-check (ADR 0008). A fixed fast-check seed and a bounded
// number of runs keep them fast and reproducible in CI; a failure prints the
// counterexample, which can be replayed with this seed. The seed value is arbitrary.
const PROPERTY_TEST_PARAMETERS = { seed: 42, numRuns: 200 } as const;
// ADR 0016: a seed is an unsigned 32-bit integer.
const seedArbitrary = fc.integer({ min: 0, max: 2 ** 32 - 1 });
const playerArbitrary = fc.constantFrom(A, B);
// Long enough for several games with long deuces. The Standard match may end within
// the sequence; the helpers below stop playing then, since step throws after the end.
const MAX_POINTS_PER_SEQUENCE = 300;
// `size: "max"` lets fast-check use the whole length range; by default it keeps
// generated arrays short, which would rarely reach several games.
const pointSequenceArbitrary = fc.array(playerArbitrary, {
  maxLength: MAX_POINTS_PER_SEQUENCE,
  size: "max",
});
// ADR 0015 (supplement from #97): points 0 to 4, 4 is advantage, deuce is 3:3.
const ADVANTAGE_POINTS = 4;
const DEUCE_POINTS = 3;

function startWithSeed(seed: number): MatchState {
  return startTestMatch({ scoringFormat: STANDARD_SCORING_FORMAT, seed });
}

describe("properties", () => {
  it("the importance in the state and the point event is the one of the point just played", () => {
    const formatArbitrary = fc.record({
      setsToWin: fc.integer({ min: 1, max: 3 }),
      gamesPerSet: fc.integer({ min: 1, max: 6 }),
      tiebreakPoints: fc.integer({ min: 3, max: 9 }),
    });
    fc.assert(
      fc.property(
        seedArbitrary,
        formatArbitrary,
        pointSequenceArbitrary,
        (seed, scoringFormat, winningPlayers) => {
          let state = startTestMatch({ scoringFormat, seed });
          for (const winningPlayer of winningPlayers) {
            if (isOver(state)) {
              break;
            }
            const expected = computeImportance(state);
            const result = step(state, { kind: "pointResult", winningPlayer });
            const [pointEvent] = result.events;
            if (
              pointEvent?.kind !== "point" ||
              pointEvent.importance !== expected ||
              result.state.importance !== expected
            ) {
              return false;
            }
            state = result.state;
          }
          return true;
        },
      ),
      PROPERTY_TEST_PARAMETERS,
    );
  });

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

  it("tiebreak runs only at level games; set results match the sets; the engine ends the match", () => {
    // A small format makes tiebreaks and set ends frequent in random sequences.
    const smallFormat: ScoringFormat = { setsToWin: 3, gamesPerSet: 1, tiebreakPoints: 3 };
    // At least 100 points, so that most sequences play the small match to its end.
    const longSequenceArbitrary = fc.array(playerArbitrary, {
      minLength: 100,
      maxLength: MAX_POINTS_PER_SEQUENCE,
    });
    let runsWithTiebreak = 0;
    let runsWithMatchEnd = 0;
    fc.assert(
      fc.property(seedArbitrary, longSequenceArbitrary, (seed, winningPlayers) => {
        const states = playAll(
          startTestMatch({ scoringFormat: smallFormat, seed }),
          winningPlayers,
        );
        if (states.some(({ score }) => score.tiebreak !== null)) {
          runsWithTiebreak += 1;
        }
        const scoresValid = states.every(({ score }) => {
          const tiebreakValid =
            score.tiebreak === null ||
            (score.games.playerA === smallFormat.gamesPerSet &&
              score.games.playerB === smallFormat.gamesPerSet &&
              score.points.playerA === 0 &&
              score.points.playerB === 0);
          const historyValid =
            score.setResults.length === score.sets.playerA + score.sets.playerB &&
            score.setResults.filter((result) => result.winningPlayer === A).length ===
              score.sets.playerA;
          return tiebreakValid && historyValid;
        });
        // Only the last state may be over, and then the engine itself refuses further input.
        const last = states[states.length - 1]!;
        const onlyLastOver = states.slice(0, -1).every((state) => !isOver(state));
        if (isOver(last)) {
          runsWithMatchEnd += 1;
          expect(() => step(last, { kind: "pointResult", winningPlayer: A })).toThrow(
            /match is over/,
          );
        }
        return scoresValid && onlyLastOver;
      }),
      PROPERTY_TEST_PARAMETERS,
    );
    expect(runsWithTiebreak).toBeGreaterThan(0);
    expect(runsWithMatchEnd).toBeGreaterThan(0);
  });

  it("a tiebreak is won with a two-point lead, however long it lasts", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 30 }), playerArbitrary, (extraRounds, winner) => {
        const levelPoints = tiebreakUntil(playGames(newMatch(A), alternatingWinners(6, 6)), 6, 6);
        const running = play(levelPoints, alternatingWinners(extraRounds, extraRounds));
        const afterFirst = step(running, { kind: "pointResult", winningPlayer: winner });
        const afterSecond = step(afterFirst.state, { kind: "pointResult", winningPlayer: winner });
        return (
          afterFirst.state.score.tiebreak !== null &&
          afterSecond.events.some((event) => event.kind === "set")
        );
      }),
      PROPERTY_TEST_PARAMETERS,
    );
  });

  it("step leaves the old state unchanged, also when it rejects an input after the end", () => {
    fc.assert(
      fc.property(
        seedArbitrary,
        pointSequenceArbitrary,
        playerArbitrary,
        (seed, winningPlayers, nextWinningPlayer) => {
          const state = playUntilEnd(startWithSeed(seed), winningPlayers);
          const before = JSON.stringify(state);
          try {
            step(state, { kind: "pointResult", winningPlayer: nextWinningPlayer });
          } catch {
            // After the match end step throws; the state must stay unchanged anyway.
          }
          return JSON.stringify(state) === before;
        },
      ),
      PROPERTY_TEST_PARAMETERS,
    );
  });

  it("the same seed and inputs give the same state", () => {
    fc.assert(
      fc.property(seedArbitrary, pointSequenceArbitrary, (seed, winningPlayers) => {
        const first = playUntilEnd(startWithSeed(seed), winningPlayers);
        const second = playUntilEnd(startWithSeed(seed), winningPlayers);
        return JSON.stringify(first) === JSON.stringify(second);
      }),
      PROPERTY_TEST_PARAMETERS,
    );
  });
});
