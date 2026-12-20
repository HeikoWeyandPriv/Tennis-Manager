import { describe, expect, it } from "vitest";
import { computeImportance, IMPORTANCE } from "./importance";
import type { Importance } from "./importance";
import { startMatch } from "./match";
import type { MatchState, PerPlayer, PlayerId } from "./match-state";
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
      setResults: [],
    },
  };
}

describe("importance", () => {
  it.each<{ name: string; position: Position; expected: Importance }>([
    { name: "15:0", position: { points: [1, 0] }, expected: IMPORTANCE.normal },
    { name: "0:0", position: {}, expected: IMPORTANCE.normal },
    { name: "30:30", position: { points: [2, 2] }, expected: IMPORTANCE.deuce },
    { name: "deuce", position: { points: [3, 3] }, expected: IMPORTANCE.deuce },
    {
      name: "40:15 for the server at 2:2 (game point)",
      position: { points: [3, 1], games: [2, 2] },
      expected: IMPORTANCE.gamePoint,
    },
    {
      name: "advantage for the server (game point)",
      position: { points: [4, 3], games: [2, 2] },
      expected: IMPORTANCE.gamePoint,
    },
    {
      name: "15:40 at 2:2 (break point)",
      position: { points: [1, 3], games: [2, 2] },
      expected: IMPORTANCE.breakPoint,
    },
    {
      name: "advantage for the receiver (break point)",
      position: { points: [3, 4], games: [2, 2] },
      expected: IMPORTANCE.breakPoint,
    },
    {
      name: "40:30 for the server at 5:4 in the 1st set (set point)",
      position: { points: [3, 2], games: [5, 4] },
      expected: IMPORTANCE.setPoint,
    },
    {
      name: "set point for the receiver at 4:5",
      position: { points: [1, 3], games: [4, 5] },
      expected: IMPORTANCE.setPoint,
    },
    {
      name: "break point that also ends the match",
      position: { points: [1, 3], games: [4, 5], sets: [0, 1] },
      expected: IMPORTANCE.matchPoint,
    },
    {
      name: "game point that also ends the match",
      position: { points: [3, 0], games: [5, 3], sets: [1, 0] },
      expected: IMPORTANCE.matchPoint,
    },
    {
      name: "tiebreak 1:1",
      position: { games: [6, 6], tiebreak: [1, 1] },
      expected: IMPORTANCE.gamePoint,
    },
    {
      name: "tiebreak 0:0",
      position: { games: [6, 6], tiebreak: [0, 0] },
      expected: IMPORTANCE.gamePoint,
    },
    {
      name: "tiebreak 5:5",
      position: { games: [6, 6], tiebreak: [5, 5] },
      expected: IMPORTANCE.breakPoint,
    },
    {
      name: "tiebreak 6:6",
      position: { games: [6, 6], tiebreak: [6, 6] },
      expected: IMPORTANCE.breakPoint,
    },
    {
      name: "tiebreak 6:5 in the 1st set",
      position: { games: [6, 6], tiebreak: [6, 5] },
      expected: IMPORTANCE.setPoint,
    },
    {
      name: "tiebreak 6:5 in the deciding set",
      position: { games: [6, 6], sets: [1, 1], tiebreak: [6, 5] },
      expected: IMPORTANCE.matchPoint,
    },
  ])("$name -> $expected", ({ position, expected }) => {
    expect(computeImportance(stateAt(position))).toBe(expected);
  });

  it("takes the tiebreak threshold from the scoring format", () => {
    const scoringFormat: ScoringFormat = { setsToWin: 2, gamesPerSet: 6, tiebreakPoints: 10 };
    const importanceAt = (tiebreak: [number, number]): Importance =>
      computeImportance(stateAt({ games: [6, 6], tiebreak, scoringFormat }));
    expect(importanceAt([5, 5])).toBe(IMPORTANCE.gamePoint);
    expect(importanceAt([8, 8])).toBe(IMPORTANCE.breakPoint);
  });
});
