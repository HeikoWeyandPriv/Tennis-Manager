import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createRngStreams, nextInt } from "../rng/rng";
import type { StepResult } from "./match";
import { startMatch, step } from "./match";
import type { MatchScore, MatchState, PlayerId } from "./match-state";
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

/** Like `play`, but stops quietly once the match is over (for random sequences). */
function playUntilEnd(state: MatchState, winningPlayers: readonly PlayerId[]): MatchState {
  let current = state;
  for (const winningPlayer of winningPlayers) {
    if (isOver(current)) {
      break;
    }
    current = step(current, { kind: "pointResult", winningPlayer }).state;
  }
  return current;
}

function isOver(state: MatchState): boolean {
  return Object.values(state.score.sets).some((won) => won >= state.scoringFormat.setsToWin);
}

function points(a: number, b: number): { playerA: number; playerB: number } {
  return { playerA: a, playerB: b };
}

/** Score with the given games and sets, no points and no tiebreak. */
function scoreOf(games: [number, number], sets: [number, number] = [0, 0]): MatchScore {
  return {
    points: points(0, 0),
    games: points(...games),
    sets: points(...sets),
    tiebreak: null,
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

/** Game winners that lead to `a`:`b` games without anyone reaching a set win early. */
function gamesSequence(a: number, b: number): PlayerId[] {
  const sequence: PlayerId[] = [];
  for (let game = 0; game < Math.max(a, b); game += 1) {
    if (game < a) {
      sequence.push(A);
    }
    if (game < b) {
      sequence.push(B);
    }
  }
  return sequence;
}

/** Plays the tiebreak points in order from a state that is level at gamesPerSet games. */
function tiebreakUntil(state: MatchState, a: number, b: number): MatchState {
  const winners: PlayerId[] = [];
  for (let point = 0; point < Math.max(a, b); point += 1) {
    if (point < a) {
      winners.push(A);
    }
    if (point < b) {
      winners.push(B);
    }
  }
  return play(state, winners);
}

const OTHER_FORMAT = { setsToWin: 1, gamesPerSet: 4, tiebreakPoints: 5 };

function eventKinds(result: StepResult): string[] {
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
    expect(state.score).toEqual(scoreOf([0, 0]));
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
    expect(won.events.map((event) => event.kind)).toEqual(["point", "game"]);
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
});

describe("events", () => {
  it("emits the point event with the score after the point", () => {
    const { events } = step(newMatch(), { kind: "pointResult", winningPlayer: B });
    expect(events).toEqual([
      {
        kind: "point",
        winningPlayer: B,
        score: { ...scoreOf([0, 0]), points: points(0, 1) },
      },
    ]);
  });

  it("emits point, then game; both carry the score after the game", () => {
    const state = play(newMatch(), [A, A, A]);
    const { events } = step(state, { kind: "pointResult", winningPlayer: A });
    const scoreAfterGame = scoreOf([1, 0]);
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

describe("set counting", () => {
  it.each([
    { games: [6, 4], ends: true },
    { games: [6, 5], ends: false },
    { games: [7, 5], ends: true },
  ])("games $games: set ends = $ends", ({ games, ends }) => {
    const [a = 0, b = 0] = games;
    // The last game is won by A; everything before it leads to a-1 : b.
    const before = playGames(newMatch(A), gamesSequence(a - 1, b));
    expect(before.score.sets).toEqual(points(0, 0));
    const final = winGames(before, A, 1);
    expect(final.score.sets).toEqual(ends ? points(1, 0) : points(0, 0));
    expect(final.score.games).toEqual(ends ? points(0, 0) : points(a, b));
  });

  it("emits point, game, set in order with the games of the finished set", () => {
    const before = playGames(newMatch(A), gamesSequence(5, 4));
    const result = step(play(before, [A, A, A]), { kind: "pointResult", winningPlayer: A });
    expect(eventKinds(result)).toEqual(["point", "game", "set"]);
    const setEvent = result.events[2];
    expect(setEvent).toEqual({
      kind: "set",
      winningPlayer: A,
      score: scoreOf([0, 0], [1, 0]),
      games: points(6, 4),
    });
  });

  it("keeps the game rhythm across the set boundary without a tiebreak", () => {
    // Six games from A serving first: servers A, B, A, B, A, B; the 7th game is served by A.
    const state = playGames(newMatch(A), gamesSequence(6, 0));
    expect(state.score.sets).toEqual(points(1, 0));
    expect(state.server).toBe(A);
  });
});

describe("tiebreak", () => {
  const level = (): MatchState => playGames(newMatch(A), gamesSequence(6, 6));

  it("starts at 6:6 and counts its points separately from the game points", () => {
    const state = level();
    expect(state.score.games).toEqual(points(6, 6));
    expect(state.score.tiebreak).toEqual(points(0, 0));
    const inside = tiebreakUntil(state, 3, 2);
    expect(inside.score.tiebreak).toEqual(points(3, 2));
    expect(inside.score.points).toEqual(points(0, 0));
  });

  it.each([
    { tiebreak: [7, 5], ends: true },
    { tiebreak: [7, 6], ends: false },
    { tiebreak: [9, 7], ends: true },
  ])("tiebreak $tiebreak: ends = $ends", ({ tiebreak, ends }) => {
    const [a = 0, b = 0] = tiebreak;
    // Play to a-1 : b, then the last point for A.
    const before = tiebreakUntil(level(), a - 1, b);
    const result = step(before, { kind: "pointResult", winningPlayer: A });
    if (ends) {
      expect(eventKinds(result)).toEqual(["point", "game", "set"]);
      expect(result.state.score).toEqual(scoreOf([0, 0], [1, 0]));
      expect(result.events[2]).toMatchObject({ games: points(7, 6) });
    } else {
      expect(eventKinds(result)).toEqual(["point"]);
      expect(result.state.score.tiebreak).toEqual(points(a, b));
    }
  });

  it("counts the tiebreak as one game: the game event shows 7:6", () => {
    const before = tiebreakUntil(level(), 6, 0);
    const result = step(before, { kind: "pointResult", winningPlayer: A });
    expect(result.events[1]).toMatchObject({ kind: "game", score: { games: points(7, 6) } });
  });

  it("lets the tiebreak run beyond the tiebreak points with a two-point lead", () => {
    let state = tiebreakUntil(level(), 6, 6);
    state = play(
      state,
      Array.from({ length: 20 }, (_, i): PlayerId => (i % 2 === 0 ? A : B)),
    );
    expect(state.score.tiebreak).toEqual(points(16, 16));
    expect(state.score.points).toEqual(points(0, 0));
  });

  it("serves: game-rhythm player first, then changing every two points", () => {
    // A serves games 1, 3, ..., so after 12 games A serves first in the tiebreak.
    let state = level();
    expect(state.server).toBe(A);
    const servers: PlayerId[] = [state.server];
    for (let point = 0; point < 8; point += 1) {
      state = play(state, [point % 2 === 0 ? A : B]);
      servers.push(state.server);
    }
    expect(servers).toEqual([A, B, B, A, A, B, B, A, A]);
  });

  it("lets the first receiver of the tiebreak serve the next set, whoever wins it", () => {
    // A served the first tiebreak point, so B serves first in the next set.
    for (const winner of [A, B]) {
      const next = play(level(), Array<PlayerId>(7).fill(winner));
      expect(next.score.sets).toEqual(winner === A ? points(1, 0) : points(0, 1));
      expect(next.server).toBe(B);
    }
  });

  it("gives the next set to the other player after a tiebreak started by B", () => {
    // Odd number of games before: B serves first in the tiebreak after 12 games when B opened.
    const state = playGames(newMatch(B), gamesSequence(6, 6));
    expect(state.server).toBe(B);
    const next = play(state, Array<PlayerId>(7).fill(B));
    expect(next.server).toBe(A);
  });
});

describe("match end", () => {
  const wonSet = (state: MatchState, winner: PlayerId): MatchState =>
    playGames(state, Array<PlayerId>(6).fill(winner));

  it("ends 2:0 with set and match events after the last point", () => {
    const firstSet = wonSet(newMatch(A), A);
    const beforeEnd = playGames(firstSet, Array<PlayerId>(5).fill(A));
    const result = step(play(beforeEnd, [A, A, A]), { kind: "pointResult", winningPlayer: A });
    expect(eventKinds(result)).toEqual(["point", "game", "set", "match"]);
    expect(result.events[3]).toEqual({
      kind: "match",
      winningPlayer: A,
      score: scoreOf([0, 0], [2, 0]),
    });
  });

  it("does not end the match at 1:1 and ends it 2:1", () => {
    let state = wonSet(wonSet(newMatch(A), A), B);
    expect(state.score.sets).toEqual(points(1, 1));
    state = wonSet(state, B);
    expect(state.score.sets).toEqual(points(1, 2));
    expect(isOver(state)).toBe(true);
  });

  it("rejects every input after the match end and keeps the state unchanged", () => {
    const state = wonSet(wonSet(newMatch(A), A), A);
    const snapshot = JSON.stringify(state);
    for (const winningPlayer of [A, B]) {
      expect(() => step(state, { kind: "pointResult", winningPlayer })).toThrow(/match is over/);
    }
    expect(JSON.stringify(state)).toBe(snapshot);
  });
});

describe("another scoring format", () => {
  const start = (): MatchState =>
    startMatch({ scoringFormat: OTHER_FORMAT, seed: 1, firstServer: A });

  it("wins a set with 4 games and a two-game lead, the match with 1 set", () => {
    const state = playGames(start(), gamesSequence(3, 0));
    expect(state.score.games).toEqual(points(3, 0));
    const result = step(play(state, [A, A, A]), { kind: "pointResult", winningPlayer: A });
    expect(eventKinds(result)).toEqual(["point", "game", "set", "match"]);
  });

  it("starts the tiebreak at 4:4 and ends it at 5 points with two ahead", () => {
    const level = playGames(start(), gamesSequence(4, 4));
    expect(level.score.tiebreak).toEqual(points(0, 0));
    const notYet = tiebreakUntil(level, 5, 4);
    expect(notYet.score.tiebreak).toEqual(points(5, 4));
    const won = play(tiebreakUntil(level, 4, 4), [A, A]);
    expect(isOver(won)).toBe(true);
    expect(won.score.sets).toEqual(points(1, 0));
  });

  it("does not start a tiebreak at 6:6-style levels of the Standard format", () => {
    const state = playGames(start(), gamesSequence(3, 3));
    expect(state.score.tiebreak).toBeNull();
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
const pointSequenceArbitrary = fc.array(playerArbitrary, { maxLength: MAX_POINTS_PER_SEQUENCE });
// ADR 0015 (supplement from #97): points 0 to 4, 4 is advantage, deuce is 3:3.
const ADVANTAGE_POINTS = 4;
const DEUCE_POINTS = 3;

/** Plays the given winning players in order and returns every state, start included. */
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

  it("tiebreak runs only at level games; the match ends exactly at the winning sets", () => {
    // A small format makes tiebreaks and set ends frequent in random sequences.
    const smallFormat = { setsToWin: 3, gamesPerSet: 1, tiebreakPoints: 3 };
    let runsWithTiebreak = 0;
    fc.assert(
      fc.property(seedArbitrary, pointSequenceArbitrary, (seed, winningPlayers) => {
        const start = startMatch({ scoringFormat: smallFormat, seed });
        const states = playAll(start, winningPlayers);
        if (states.some(({ score }) => score.tiebreak !== null)) {
          runsWithTiebreak += 1;
        }
        return states.every(({ score }) => {
          const setsValid = [score.sets.playerA, score.sets.playerB].every(
            (won) => won <= smallFormat.setsToWin,
          );
          const tiebreakValid =
            score.tiebreak === null ||
            (score.games.playerA === smallFormat.gamesPerSet &&
              score.games.playerB === smallFormat.gamesPerSet &&
              score.points.playerA === 0 &&
              score.points.playerB === 0);
          return setsValid && tiebreakValid;
        });
      }),
      PROPERTY_TEST_PARAMETERS,
    );
    expect(runsWithTiebreak).toBeGreaterThan(0);
  });

  it("a tiebreak is won with a two-point lead, however long it lasts", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 30 }), fc.boolean(), (extraRounds, winnerIsA) => {
        const level = playGames(newMatch(A), gamesSequence(6, 6));
        const levelPoints = tiebreakUntil(level, 6, 6);
        const winner = winnerIsA ? A : B;
        const loser = winnerIsA ? B : A;
        const alternating = Array.from({ length: extraRounds }, () => [A, B]).flat();
        const running = play(levelPoints, alternating);
        const afterFirst = step(running, { kind: "pointResult", winningPlayer: winner });
        const afterSecond = step(afterFirst.state, { kind: "pointResult", winningPlayer: winner });
        return (
          loser !== winner &&
          afterFirst.state.score.tiebreak !== null &&
          afterSecond.events.some((event) => event.kind === "set")
        );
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
        (seed, winningPlayers, nextWinningPlayer) => {
          const state = playUntilEnd(startWithSeed(seed), winningPlayers);
          if (isOver(state)) {
            return true;
          }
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
        const first = playUntilEnd(startWithSeed(seed), winningPlayers);
        const second = playUntilEnd(startWithSeed(seed), winningPlayers);
        return JSON.stringify(first) === JSON.stringify(second);
      }),
      PROPERTY_TEST_PARAMETERS,
    );
  });
});
