import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { CourtHalf } from "../court/court";
import { computeImportance, IMPORTANCE } from "./importance";
import type { Importance } from "./importance";
import { step } from "./match";
import type { MatchEvent, StepResult } from "./match-event";
import type { MatchScore, MatchState, PerPlayer, PlayerId, SetResult } from "./match-state";
import type { ScoringFormat } from "./scoring-format";
import { STANDARD_SCORING_FORMAT } from "./scoring-format";
import { countPointFor, countPointsFor, GIVEN_POINT, startTestMatch } from "./test-match";

const A: PlayerId = "playerA";
const B: PlayerId = "playerB";

function newMatch(firstServer: PlayerId = A): MatchState {
  return startTestMatch({ scoringFormat: STANDARD_SCORING_FORMAT, seed: 1, firstServer });
}

function isOver(state: MatchState): boolean {
  return Object.values(state.score.sets).some((won) => won >= state.scoringFormat.setsToWin);
}

/** Plays the given winning players in order and returns every state, start included.
 * Stops quietly once the match is over (for random sequences). */
function playAll(start: MatchState, winningPlayers: readonly PlayerId[]): MatchState[] {
  const states = [start];
  let current = start;
  for (const winningPlayer of winningPlayers) {
    if (isOver(current)) {
      break;
    }
    current = countPointFor(current, winningPlayer).state;
    states.push(current);
  }
  return states;
}

/** Like `countPointsFor`, but stops quietly once the match is over. */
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
  return countPointsFor(state, Array<PlayerId>(4 * count).fill(player));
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
  return countPointsFor(state, alternatingWinners(a, b));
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

describe("game counting", () => {
  it("server wins the game from 40:30", () => {
    const state = countPointsFor(newMatch(A), [A, A, A, B, B]);
    expect(state.score.points).toEqual(points(3, 2));
    const result = countPointFor(state, A);
    expect(result.state.score).toEqual(scoreOf([1, 0]));
  });

  it("keeps points within 0 to 4 and returns to deuce 3:3 after an advantage", () => {
    const deuce = countPointsFor(newMatch(A), [A, A, A, B, B, B]);
    expect(deuce.score.points).toEqual(points(3, 3));
    const advantageReceiver = countPointsFor(deuce, [B]);
    expect(advantageReceiver.score.points).toEqual(points(3, 4));
    const backToDeuce = countPointFor(advantageReceiver, A);
    expect(backToDeuce.events.map((event) => event.kind)).toEqual(["point"]);
    expect(backToDeuce.state.score.points).toEqual(points(3, 3));
    const advantageServer = countPointsFor(backToDeuce.state, [A]);
    expect(advantageServer.score.points).toEqual(points(4, 3));
    const won = countPointFor(advantageServer, A);
    expect(won.events.map((event) => event.kind)).toEqual(["point", "game", "changeover"]);
    expect(won.state.score).toEqual(scoreOf([1, 0]));
  });

  it("never lets points exceed 4 over a long deuce", () => {
    let state = countPointsFor(newMatch(A), [A, A, A, B, B, B]);
    for (let round = 0; round < 20; round += 1) {
      state = countPointsFor(state, [A, B]);
      expect(state.score.points).toEqual(points(3, 3));
    }
  });

  it("gives the game to the receiver at 0:40 (break)", () => {
    const state = countPointsFor(newMatch(A), [B, B, B]);
    const result = countPointFor(state, B);
    expect(result.state.score.games).toEqual(points(0, 1));
    expect(result.state.server).toBe(B);
    expect(result.events).toEqual([
      {
        kind: "point",
        winningPlayer: B,
        score: result.state.score,
        importance: IMPORTANCE.breakPoint,
        ...GIVEN_POINT,
      },
      { kind: "game", winningPlayer: B, score: result.state.score },
      { kind: "changeover", score: result.state.score },
    ]);
  });

  it("alternates the server after every game", () => {
    let state = newMatch(A);
    const servers: PlayerId[] = [];
    for (let game = 0; game < 4; game += 1) {
      state = countPointsFor(state, [A, A, A, A]);
      servers.push(state.server);
    }
    expect(servers).toEqual([B, A, B, A]);
  });

  it("keeps the server within a game", () => {
    expect(countPointsFor(newMatch(A), [A, B, A]).server).toBe(A);
  });
});

describe("events", () => {
  it("emits the point event with the score after the point", () => {
    const { events } = countPointFor(newMatch(), B);
    expect(events).toEqual([
      {
        kind: "point",
        winningPlayer: B,
        score: { ...scoreOf([0, 0]), points: points(0, 1) },
        importance: IMPORTANCE.normal,
        ...GIVEN_POINT,
      },
    ]);
  });

  it("emits point, then game; both carry the score after the game", () => {
    const state = countPointsFor(newMatch(), [A, A, A]);
    const { events } = countPointFor(state, A);
    const scoreAfterGame = scoreOf([1, 0]);
    expect(events).toEqual([
      {
        kind: "point",
        winningPlayer: A,
        score: scoreAfterGame,
        importance: IMPORTANCE.gamePoint,
        ...GIVEN_POINT,
      },
      { kind: "game", winningPlayer: A, score: scoreAfterGame },
      { kind: "changeover", score: scoreAfterGame },
    ]);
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
    const result = countPointFor(countPointsFor(before, [A, A, A]), A);
    const scoreAfterSet = scoreOf([0, 0], [1, 0], [setResult(A, [6, 4])]);
    expect(result.state.score).toEqual(scoreAfterSet);
    expect(result.events).toEqual([
      {
        kind: "point",
        winningPlayer: A,
        score: scoreAfterSet,
        importance: IMPORTANCE.setPoint,
        ...GIVEN_POINT,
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
    const lastGame = countPointFor(countPointsFor(before, [B, B, B]), B);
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
    const result = countPointFor(before, A);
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
    const state = countPointsFor(tiebreakUntil(level(), 6, 6), alternatingWinners(10, 10));
    expect(state.score.tiebreak?.points).toEqual(points(16, 16));
    expect(state.score.points).toEqual(points(0, 0));
  });

  it("serves: game-rhythm player first, then changing every two points", () => {
    let state = level();
    const servers: PlayerId[] = [state.server];
    for (let point = 0; point < 8; point += 1) {
      state = countPointsFor(state, [point % 2 === 0 ? A : B]);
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
      const next = countPointFor(before, lastWinner).state;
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
    const result = countPointFor(countPointsFor(beforeEnd, [A, A, A]), A);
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
    const result = countPointFor(tiebreakUntil(state, 5, 6), B);
    const finalScore = scoreOf(
      [0, 0],
      [1, 2],
      [setResult(A, [6, 0]), setResult(B, [0, 6]), setResult(B, [6, 7], [5, 7])],
    );
    expect(eventKinds(result)).toEqual(["point", "game", "set", "match"]);
    expect(result.events[3]).toEqual({ kind: "match", winningPlayer: B, score: finalScore });
  });
});

describe("another scoring format", () => {
  const start = (): MatchState =>
    startTestMatch({ scoringFormat: ONE_SET_FOUR_GAMES_FORMAT, seed: 1, firstServer: A });

  it("wins a set with 4 games and a two-game lead, the match with 1 set", () => {
    const state = playGames(start(), alternatingWinners(3, 0));
    expect(state.score.games).toEqual(points(3, 0));
    const result = countPointFor(countPointsFor(state, [A, A, A]), A);
    expect(eventKinds(result)).toEqual(["point", "game", "set", "match"]);
  });

  it("starts the tiebreak at 4:4 and ends it at 5 points with two ahead", () => {
    const level = playGames(start(), alternatingWinners(4, 4));
    expect(level.score.tiebreak?.points).toEqual(points(0, 0));
    const notYet = tiebreakUntil(level, 5, 4);
    expect(notYet.score.tiebreak?.points).toEqual(points(5, 4));
    const won = countPointsFor(tiebreakUntil(level, 4, 4), [A, A]);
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
    return eventKinds(countPointFor(countPointsFor(state, [winner, winner, winner]), winner));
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
      const result = countPointFor(state, winningPlayer);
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
    const result = countPointFor(tiebreakUntil(level, 6, 5), A);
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
    const result = countPointFor(countPointsFor(newMatch(A), [A, A, A]), A);
    expect(result.events).toEqual([
      {
        kind: "point",
        winningPlayer: A,
        score: result.state.score,
        importance: IMPORTANCE.gamePoint,
        ...GIVEN_POINT,
      },
      { kind: "game", winningPlayer: A, score: result.state.score },
      { kind: "changeover", score: result.state.score },
    ]);
  });
});

describe("court halves", () => {
  const LOWER: CourtHalf = "lower";
  const UPPER: CourtHalf = "upper";

  /** Half of A; fails if both players stand on the same half. */
  function halfOfA({ courtHalves }: MatchState): CourtHalf {
    expect(new Set(Object.values(courtHalves))).toEqual(new Set([LOWER, UPPER]));
    return courtHalves.playerA;
  }

  it.each([A, B])("switch after games 1, 3, 5, ... of a set, first server %s", (firstServer) => {
    let state = newMatch(firstServer);
    const halves = [halfOfA(state)];
    for (const winner of alternatingWinners(6, 6)) {
      state = winGames(state, winner, 1);
      halves.push(halfOfA(state));
    }
    // Before game 1, 2, 3, ... and before the tiebreak.
    expect(halves).toEqual([
      ...[LOWER, UPPER, UPPER, LOWER, LOWER, UPPER, UPPER],
      ...[LOWER, LOWER, UPPER, UPPER, LOWER, LOWER],
    ]);
  });

  it("stay the same within a game", () => {
    const state = winGames(newMatch(), B, 1);
    for (const { courtHalves } of playAll(state, [A, B, A, B, A, B, A, B])) {
      expect(courtHalves).toEqual({ playerA: UPPER, playerB: LOWER });
    }
  });

  it("switch after every 6 tiebreak points", () => {
    const level = playGames(newMatch(), alternatingWinners(6, 6));
    const halves = playAll(level, alternatingWinners(7, 6)).map(halfOfA);
    expect(halves).toEqual([
      ...Array<CourtHalf>(6).fill(LOWER),
      ...Array<CourtHalf>(6).fill(UPPER),
      ...[LOWER, LOWER],
    ]);
  });

  it.each<{ games: [number, number]; before: CourtHalf; after: CourtHalf }>([
    { games: [6, 0], before: UPPER, after: UPPER },
    { games: [6, 1], before: UPPER, after: LOWER },
    { games: [0, 6], before: UPPER, after: UPPER },
    { games: [6, 2], before: LOWER, after: LOWER },
    { games: [3, 6], before: LOWER, after: UPPER },
    { games: [6, 4], before: UPPER, after: UPPER },
    { games: [7, 5], before: LOWER, after: LOWER },
  ])(
    "switch in the set break only after an odd number of games: $games",
    ({ games: [a, b], before, after }) => {
      const winner = a > b ? A : B;
      const shared = Math.min(a, b);
      const lead = Array<PlayerId>(Math.abs(a - b) - 1).fill(winner);
      const lastGame = playGames(newMatch(), [...alternatingWinners(shared, shared), ...lead]);
      expect(halfOfA(lastGame)).toBe(before);
      const newSet = winGames(lastGame, winner, 1);
      expect(newSet.score.setResults).toEqual([setResult(winner, [a, b])]);
      expect(halfOfA(newSet)).toBe(after);
      // The rhythm starts again: in any case they switch after the 1st game of the new set.
      expect(halfOfA(winGames(newSet, winner, 1))).not.toBe(after);
    },
  );

  it.each<{ tiebreak: [number, number]; before: CourtHalf }>([
    { tiebreak: [7, 3], before: UPPER },
    { tiebreak: [7, 5], before: UPPER },
    { tiebreak: [8, 6], before: LOWER },
  ])("switch once after a tiebreak set, tiebreak $tiebreak", ({ tiebreak: [a, b], before }) => {
    const level = playGames(newMatch(), alternatingWinners(6, 6));
    const lastPoint = tiebreakUntil(level, a - 1, b);
    expect(halfOfA(lastPoint)).toBe(before);
    const newSet = countPointFor(lastPoint, A).state;
    expect(newSet.score.setResults).toEqual([setResult(A, [7, 6], [a, b])]);
    expect(halfOfA(newSet)).not.toBe(before);
  });

  it("stay the same at the match end, also after an odd number of games", () => {
    const lastGame = playGames(winGames(newMatch(), A, 6), alternatingWinners(5, 3));
    const matchPoint = countPointsFor(lastGame, [A, A, A]);
    const over = countPointFor(matchPoint, A);
    expect(eventKinds(over)).toContain("match");
    expect(over.state.courtHalves).toEqual(matchPoint.courtHalves);
  });
});

describe("importance in the state", () => {
  it("is 0 (normal) at the match start", () => {
    expect(newMatch(A).importance).toBe(IMPORTANCE.normal);
  });

  it("is the importance of the point just played, not of the next one", () => {
    // 40:30 at 5:4: the next point is a set point; the last one (30:30) was stage 1.
    const state = countPointsFor(playGames(newMatch(A), alternatingWinners(5, 4)), [A, B, A, B, A]);
    expect(state.importance).toBe(IMPORTANCE.deuce);
    expect(computeImportance(state)).toBe(IMPORTANCE.setPoint);
  });
});

// The four fixed point sequences ("Drehbücher") for the counting with their expected values.
// Source: docs/design/README.md, issues #94 and #172.

/** A count per player as `[playerA, playerB]`. */
type Pair = readonly [number, number];

/** Expected values after one point; fields left out are not checked. */
type PointCheck = {
  /** Number of the point in the scenario, starting at 1. */
  readonly point: number;
  /** Importance of the played point. */
  readonly importance?: Importance;
  /** Kinds of the events of the step, in order. */
  readonly events?: readonly MatchEvent["kind"][];
  /** Score after the point. */
  readonly points?: Pair;
  readonly games?: Pair;
  readonly sets?: Pair;
  /** Tiebreak points after the point, `null` if no tiebreak runs. */
  readonly tiebreak?: Pair | null;
  /** Server of the next point. */
  readonly server?: PlayerId;
  /** Result of the set that ended with this point. */
  readonly setResult?: { readonly games: Pair; readonly tiebreak: Pair | null };
};

/** A scenario (Drehbuch): its point winners and what must hold afterwards. */
type Scenario = {
  /** Name of the scenario in German, for the test output. */
  readonly name: string;
  readonly scoringFormat: ScoringFormat;
  readonly firstServer: PlayerId;
  readonly winners: readonly PlayerId[];
  readonly checks: readonly PointCheck[];
  /** Number of events per kind over the whole scenario. */
  readonly eventCounts: { readonly [kind in MatchEvent["kind"]]?: number } & {
    readonly match: number;
  };
};

/** Turns a pattern like "AAAB" into point winners; A is playerA, B is playerB. */
function winnersOf(...patterns: readonly string[]): PlayerId[] {
  return patterns
    .join("")
    .split("")
    .map((letter) => {
      if (letter === "A") {
        return "playerA";
      }
      if (letter === "B") {
        return "playerB";
      }
      throw new Error(`Invalid letter ${letter} in a point pattern: expected A or B.`);
    });
}

// A game held without a lost point.
const A_HOLDS = "AAAA";
const B_HOLDS = "BBBB";

// Deuce and advantage go back and forth, A wins game 2 with a break. The set goes 7:5 to A,
// who has the set point as receiver in game 12.
const GAME_AND_SET: Scenario = {
  name: "Game und Satz",
  scoringFormat: STANDARD_SCORING_FORMAT,
  firstServer: "playerA",
  winners: winnersOf(
    A_HOLDS, // game 1: A serves
    "ABABAB", // game 2: B serves, deuce after six points
    "ABBAAA", // advantage A, deuce, advantage B, deuce, advantage A, game A (break)
    B_HOLDS, // game 3: A serves, B breaks back
    B_HOLDS,
    A_HOLDS,
    B_HOLDS,
    A_HOLDS,
    B_HOLDS,
    A_HOLDS,
    B_HOLDS,
    A_HOLDS, // game 11: 6:5 for A
    "ABAAA", // game 12: B serves, A wins the set with a break at 7:5
  ),
  checks: [
    {
      point: 4,
      importance: 2,
      events: ["point", "game", "changeover"],
      games: [1, 0],
      server: "playerB",
    },
    { point: 5, importance: 0, points: [1, 0] },
    { point: 10, importance: 3, points: [3, 3] },
    { point: 11, importance: 1, points: [4, 3] },
    { point: 12, importance: 3, points: [3, 3] },
    { point: 13, importance: 1, points: [3, 4] },
    { point: 14, importance: 2, points: [3, 3] },
    { point: 15, importance: 1, points: [4, 3] },
    {
      point: 16,
      importance: 3,
      events: ["point", "game"],
      games: [2, 0],
      points: [0, 0],
      server: "playerA",
    },
    {
      point: 20,
      importance: 3,
      events: ["point", "game", "changeover"],
      games: [2, 1],
      server: "playerB",
    },
    { point: 52, importance: 2, events: ["point", "game", "changeover"], games: [6, 5] },
    // B serves the set point, so A has it as receiver.
    { point: 56, importance: 0, points: [3, 1], server: "playerB" },
    {
      point: 57,
      importance: 4,
      events: ["point", "game", "set", "setBreak"],
      games: [0, 0],
      sets: [1, 0],
      server: "playerA",
      setResult: { games: [7, 5], tiebreak: null },
    },
  ],
  eventCounts: { set: 1, setBreak: 1, match: 0 },
};

// Twelve held games lead to 6:6 and the tiebreak; A serves first in it.
const TIEBREAK_LEAD_IN = `${A_HOLDS}${B_HOLDS}`.repeat(6);

// Everybody holds serve to 6:6, the tiebreak ends 11:9 and B serves first in the next set.
// Changeovers: after games 1, 3, 5, 7, 9 and 11, then after 6, 12 and 18 tiebreak points.
const TIEBREAK: Scenario = {
  name: "Tiebreak",
  scoringFormat: STANDARD_SCORING_FORMAT,
  firstServer: "playerA",
  winners: winnersOf(
    TIEBREAK_LEAD_IN,
    "ABABABABABAB", // tiebreak points 1 to 12: 6:6 (changeovers after 6 and 12 points)
    "ABABAB", // 7:6, 7:7, 8:7, 8:8, 9:8, 9:9 (changeover after 18 points)
    "AA", // 10:9, 11:9
  ),
  checks: [
    { point: 44, events: ["point", "game", "changeover"], games: [6, 5] },
    { point: 48, events: ["point", "game"], games: [6, 6], tiebreak: [0, 0], server: "playerA" },
    { point: 49, importance: 2, events: ["point"], tiebreak: [1, 0], server: "playerB" },
    { point: 50, tiebreak: [1, 1], server: "playerB" },
    { point: 51, tiebreak: [2, 1], server: "playerA" },
    { point: 52, tiebreak: [2, 2], server: "playerA" },
    { point: 53, tiebreak: [3, 2], server: "playerB" },
    {
      point: 54,
      importance: 2,
      events: ["point", "changeover"],
      tiebreak: [3, 3],
      server: "playerB",
    },
    { point: 55, tiebreak: [4, 3], server: "playerA" },
    { point: 60, importance: 4, events: ["point", "changeover"], tiebreak: [6, 6] },
    { point: 61, importance: 3, tiebreak: [7, 6] },
    { point: 62, importance: 4, tiebreak: [7, 7] },
    { point: 66, importance: 4, events: ["point", "changeover"], tiebreak: [9, 9] },
    { point: 67, importance: 3, tiebreak: [10, 9] },
    {
      point: 68,
      importance: 4,
      events: ["point", "game", "set", "setBreak"],
      tiebreak: null,
      games: [0, 0],
      sets: [1, 0],
      server: "playerB",
      setResult: { games: [7, 6], tiebreak: [11, 9] },
    },
  ],
  eventCounts: { changeover: 9, set: 1, setBreak: 1, match: 0 },
};

/** A set won 6:1 by the given letter: the loser holds only game 4. */
function setWonSixOne(winner: "A" | "B"): string {
  const loser = winner === "A" ? "B" : "A";
  const won = winner.repeat(4);
  const lost = loser.repeat(4);
  return [won, won, won, lost, won, won, won].join("");
}

/** Checks of one 6:1 set that starts after `offset` points (rhythm: 1st game, then every two). */
function rhythmChecks(offset: number, ending: "setBreak" | "match"): PointCheck[] {
  const gameEnds: readonly (readonly [number, boolean])[] = [
    [4, true],
    [8, false],
    [12, true],
    [16, false],
    [20, true],
    [24, false],
  ];
  const checks: PointCheck[] = gameEnds.map(([point, changeover]) => ({
    point: offset + point,
    events: changeover ? ["point", "game", "changeover"] : ["point", "game"],
  }));
  checks.push({
    point: offset + 28,
    events: ["point", "game", "set", ending],
  });
  return checks;
}

// Three sets, 6:1 each (A, B, A): a set break instead of a changeover at the set end, and
// after the last set only the match end.
const CHANGEOVER_RHYTHM: Scenario = {
  name: "Changeover-Rhythmus",
  scoringFormat: STANDARD_SCORING_FORMAT,
  firstServer: "playerA",
  winners: winnersOf(setWonSixOne("A"), setWonSixOne("B"), setWonSixOne("A")),
  checks: [
    ...rhythmChecks(0, "setBreak"),
    ...rhythmChecks(28, "setBreak"),
    ...rhythmChecks(56, "match"),
    { point: 28, games: [0, 0], sets: [1, 0] },
    { point: 56, games: [0, 0], sets: [1, 1] },
    { point: 84, sets: [2, 1] },
  ],
  // Per set: changeovers after games 1, 3 and 5; two set breaks and one match end.
  eventCounts: { changeover: 9, setBreak: 2, set: 3, game: 21, match: 1 },
};

// A wins set 1 6:0. In set 2 B saves three match points in game 10 and one in the tiebreak,
// then A wins 2:0. No further input is accepted.
const MATCH_END: Scenario = {
  name: "Matchende",
  scoringFormat: STANDARD_SCORING_FORMAT,
  firstServer: "playerA",
  winners: winnersOf(
    "A".repeat(24), // set 1: 6:0 for A
    `${A_HOLDS}${B_HOLDS}`.repeat(4), // set 2, games 1 to 8: 4:4
    A_HOLDS, // game 9: 5:4 for A
    "AAABBBBB", // game 10: match points for A saved, B holds: 5:5
    A_HOLDS, // game 11: 6:5
    B_HOLDS, // game 12: 6:6, tiebreak
    "ABABABABABAB", // tiebreak points 1 to 12: 6:6
    "AA", // 7:6 and 8:6 ends the match
  ),
  checks: [
    { point: 24, events: ["point", "game", "set", "setBreak"], sets: [1, 0] },
    { point: 63, importance: 0, points: [3, 0] },
    { point: 64, importance: 5, points: [3, 1] },
    { point: 65, importance: 5, points: [3, 2] },
    { point: 66, importance: 5, points: [3, 3] },
    { point: 67, importance: 1, points: [3, 4] },
    { point: 68, importance: 2, events: ["point", "game"], games: [5, 5] },
    { point: 72, events: ["point", "game", "changeover"], games: [6, 5] },
    { point: 76, events: ["point", "game"], games: [6, 6], tiebreak: [0, 0] },
    { point: 82, events: ["point", "changeover"], tiebreak: [3, 3] },
    { point: 87, importance: 3, tiebreak: [6, 5] },
    { point: 88, importance: 5, tiebreak: [6, 6] },
    { point: 89, importance: 3, tiebreak: [7, 6] },
    {
      point: 90,
      importance: 5,
      events: ["point", "game", "set", "match"],
      sets: [2, 0],
      setResult: { games: [7, 6], tiebreak: [8, 6] },
    },
  ],
  eventCounts: { match: 1, setBreak: 1, set: 2 },
};

/** The four scenarios, in the order of issue #94. */
const SCENARIOS: readonly Scenario[] = [GAME_AND_SET, TIEBREAK, CHANGEOVER_RHYTHM, MATCH_END];

describe.each(SCENARIOS)("Drehbuch $name", (scenario) => {
  const pairOf = ({ playerA, playerB }: PerPlayer): Pair => [playerA, playerB];
  const { scoringFormat, firstServer, winners } = scenario;
  const start = startTestMatch({ scoringFormat, seed: 1, firstServer });
  const results: StepResult[] = [];
  let last = start;
  for (const winner of winners) {
    const result = countPointFor(last, winner);
    results.push(result);
    last = result.state;
  }

  it.each(scenario.checks)("meets the expectations after point $point", (check) => {
    const { state, events } = results[check.point - 1]!;
    const setEvent = events.find((event) => event.kind === "set");
    const { points: gamePoints, games, sets, tiebreak } = state.score;
    const actual = {
      point: check.point,
      importance: state.importance,
      events: events.map((event) => event.kind),
      points: pairOf(gamePoints),
      games: pairOf(games),
      sets: pairOf(sets),
      tiebreak: tiebreak === null ? null : pairOf(tiebreak.points),
      server: state.server,
      setResult:
        setEvent === undefined
          ? undefined
          : {
              games: pairOf(setEvent.setResult.games),
              tiebreak:
                setEvent.setResult.tiebreak === null ? null : pairOf(setEvent.setResult.tiebreak),
            },
    };
    // Fields left out of the check are not compared.
    expect(actual).toMatchObject(check);
  });

  it("has the expected number of events per kind", () => {
    const kinds = results.flatMap(({ events }) => events.map((event) => event.kind));
    for (const [kind, count] of Object.entries(scenario.eventCounts)) {
      expect(kinds.filter((candidate) => candidate === kind)).toHaveLength(count);
    }
  });

  it("can be played on by the step function exactly until the match is over", () => {
    const playOn = (): unknown => step(last, { kind: "playPoint" });
    if (scenario.eventCounts.match > 0) {
      expect(playOn).toThrow(/match is over/);
    } else {
      expect(playOn).not.toThrow();
    }
  });
});

// Property tests with fast-check (ADR 0008). A fixed fast-check seed and a bounded
// number of runs keep them fast and reproducible in CI; a failure prints the
// counterexample, which can be replayed with this seed. The seed value is arbitrary.
const PROPERTY_TEST_PARAMETERS = { seed: 42, numRuns: 200 } as const;
// ADR 0016: a seed is an unsigned 32-bit integer.
const seedArbitrary = fc.integer({ min: 0, max: 2 ** 32 - 1 });
const playerArbitrary = fc.constantFrom(A, B);
// Long enough for several games with long deuces. The Standard match may end within the
// sequence; the helpers above stop then, since only `step` checks for the match end and
// `countPoint` would count on.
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
            const result = countPointFor(state, winningPlayer);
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
          expect(() => step(last, { kind: "playPoint" })).toThrow(/match is over/);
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
        const running = countPointsFor(levelPoints, alternatingWinners(extraRounds, extraRounds));
        const afterFirst = countPointFor(running, winner);
        const afterSecond = countPointFor(afterFirst.state, winner);
        return (
          afterFirst.state.score.tiebreak !== null &&
          afterSecond.events.some((event) => event.kind === "set")
        );
      }),
      PROPERTY_TEST_PARAMETERS,
    );
  });

  it("counting leaves the old state unchanged", () => {
    fc.assert(
      fc.property(
        seedArbitrary,
        pointSequenceArbitrary,
        playerArbitrary,
        (seed, winningPlayers, nextWinningPlayer) => {
          const state = playUntilEnd(startWithSeed(seed), winningPlayers);
          const before = JSON.stringify(state);
          countPointFor(state, nextWinningPlayer);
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
