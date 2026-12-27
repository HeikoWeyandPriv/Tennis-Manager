import type { MatchScore, PerPlayer, SetResult } from "@tennis-manager/engine";
import { describe, expect, it } from "vitest";
import {
  countPairText,
  finalScoreText,
  playerPointsText,
  playerSetGamesText,
  pointsText,
  setResultText,
} from "./score-text";

const ZERO = { playerA: 0, playerB: 0 };
const counts = (playerA: number, playerB: number): PerPlayer => ({ playerA, playerB });
const scoreWith = (changes: Partial<MatchScore>): MatchScore => ({
  points: ZERO,
  games: ZERO,
  sets: ZERO,
  tiebreak: null,
  setResults: [],
  ...changes,
});

const SET_A: SetResult = { winningPlayer: "playerA", games: counts(6, 4), tiebreak: null };
const TIEBREAK_B: SetResult = {
  winningPlayer: "playerB",
  games: counts(6, 7),
  tiebreak: counts(5, 7),
};

describe("points", () => {
  it.each([
    [0, 0, "0:0", "0", "0"],
    [1, 2, "15:30", "15", "30"],
    [3, 0, "40:0", "40", "0"],
    [3, 3, "Einstand", "40", "40"],
    [4, 3, "Vorteil A", "Vorteil", "40"],
    [3, 4, "Vorteil B", "40", "Vorteil"],
  ])("shows %i and %i points as %s", (a, b, text, textA, textB) => {
    const score = scoreWith({ points: counts(a, b) });
    expect(pointsText(score)).toBe(text);
    expect(playerPointsText(score, "playerA")).toBe(textA);
    expect(playerPointsText(score, "playerB")).toBe(textB);
  });

  it("counts a tiebreak in plain numbers", () => {
    const score = scoreWith({ tiebreak: { points: counts(5, 4), firstServer: "playerA" } });
    expect(pointsText(score)).toBe("Tiebreak 5:4");
    expect(playerPointsText(score, "playerA")).toBe("5");
    expect(playerPointsText(score, "playerB")).toBe("4");
  });
});

describe("sets", () => {
  it("shows a result in the order A:B or with the given player first", () => {
    expect(countPairText(counts(2, 1))).toBe("2:1");
    expect(setResultText(SET_A)).toBe("6:4");
    expect(setResultText(SET_A, "playerB")).toBe("4:6");
    expect(setResultText(TIEBREAK_B)).toBe("6:7 (5)");
    expect(setResultText(TIEBREAK_B, "playerB")).toBe("7:6 (5)");
  });

  it("gives the tiebreak points only to the loser of the set", () => {
    expect(playerSetGamesText(TIEBREAK_B, "playerA")).toBe("6 (5)");
    expect(playerSetGamesText(TIEBREAK_B, "playerB")).toBe("7");
    expect(playerSetGamesText(SET_A, "playerB")).toBe("4");
  });
});

describe("finalScoreText", () => {
  it("puts the winner first", () => {
    const score = scoreWith({
      sets: counts(1, 2),
      setResults: [SET_A, TIEBREAK_B, { ...SET_A, winningPlayer: "playerB", games: counts(3, 6) }],
    });
    expect(finalScoreText("playerB", score)).toBe("B gewinnt 2:1 (4:6, 7:6 (5), 6:3)");
  });
});
