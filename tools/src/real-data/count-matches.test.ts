import { describe, expect, it } from "vitest";
import type { Level } from "../mass-test/benchmarks.ts";
import {
  countMatch,
  emptyMatchCounts,
  MATCH_COLUMNS,
  rankRangeOf,
  setsToWinOf,
} from "./count-matches.ts";
import type { MatchCounts, MatchRow } from "./count-matches.ts";

/** Invented match: 100 serve points each; the winner wins 70 of his own, the loser 60. */
const MATCH: MatchRow = {
  surface: "Hard",
  tourney_level: "A",
  score: "6-4 6-4",
  best_of: "3",
  winner_rank: "5",
  loser_rank: "40",
  w_ace: "10",
  w_df: "4",
  w_svpt: "100",
  w_1stIn: "60",
  w_1stWon: "48",
  w_2ndWon: "22",
  w_SvGms: "10",
  w_bpSaved: "3",
  w_bpFaced: "4",
  l_ace: "2",
  l_df: "8",
  l_svpt: "100",
  l_1stIn: "50",
  l_1stWon: "36",
  l_2ndWon: "24",
  l_SvGms: "10",
  l_bpSaved: "2",
  l_bpFaced: "5",
};
const WITHOUT_SERVE = Object.fromEntries(
  MATCH_COLUMNS.filter((column) => /^[wl]_/.test(column)).map((column) => [column, ""]),
);

function countAll(rows: readonly Partial<MatchRow>[], level: Level | null = "atp"): MatchCounts {
  const counts = emptyMatchCounts();
  for (const row of rows) {
    countMatch(counts, { ...MATCH, ...row }, level);
  }
  return counts;
}

describe("rankRangeOf", () => {
  it("knows the limits of the ranges", () => {
    expect(["1", "10", "11", "1000", "1001"].map(rankRangeOf)).toEqual([
      "1-10",
      "1-10",
      "11-50",
      "501-1000",
      "over1000",
    ]);
  });
  it("has no range for a player without a rank", () => {
    expect(["", "0", "x"].map(rankRangeOf)).toEqual([null, null, null]);
  });
});

describe("setsToWinOf", () => {
  it.each([
    ["6-4 6-4", "3", 2],
    ["7-6(4) 3-6 7-5", "3", 2],
    ["6-3 4-6 [10-7]", "3", 2],
    ["6-4 3-6 6-3 7-6(2)", "5", 3],
    ["6-4 3-6 9-7", "3", 2],
    // NextGen Finals: short sets, and sometimes listed with two sets to win.
    ["4-1 3-4(5) 4-3(2) 4-2", "3", 3],
  ])("%s (best of %s) has %i sets to win", (score, bestOf, sets) => {
    expect(setsToWinOf(score, bestOf)).toBe(sets);
  });

  it.each([
    ["retired", "6-4 2-1 RET", "3"],
    ["default", "6-4 2-1 DEF", "3"],
    ["not played", "W/O", "3"],
    ["empty", "", "3"],
    ["unreadable", "&nbsp;", "3"],
    ["second set without a game", "6-4 0-0", "3"],
    ["broken off in a set like a short one", "6-4 4-2", "3"],
    ["broken off in the last set", "6-4 2-6 5-3", "3"],
    ["broken off before the end of a set", "6-4 6-5", "3"],
    ["broken off at the start of a set", "6-4 3-0", "3"],
    ["only one set", "6-4", "3"],
    ["no winner", "6-4 4-6", "3"],
    ["two sets of five", "6-4 6-4", "5"],
  ])("leaves out: %s", (_, score, bestOf) => {
    expect(setsToWinOf(score, bestOf)).toBeNull();
  });
});

describe("countMatch", () => {
  it("counts wins and points of the better player, whoever won", () => {
    const upset = { winner_rank: "40", loser_rank: "5" };
    const pairing = countAll([{}, {}, upset]).pairings.get("1-10.11-50");
    // 110 of 200 points for the winner; in the upset the better one has the other 90.
    expect(pairing).toEqual({
      winRate: { part: 2, whole: 3 },
      pointShare: { part: 310, whole: 600 },
      matches: 3,
    });
  });

  it("counts the win but no points without serve numbers", () => {
    const counts = countAll([WITHOUT_SERVE]);
    expect(counts.pairings.get("1-10.11-50")).toEqual({
      winRate: { part: 1, whole: 1 },
      pointShare: { part: 0, whole: 0 },
      matches: 0,
    });
    expect(counts.levels.atp.matches).toBe(0);
  });

  it("counts the serve for the rank of the server", () => {
    const { serve } = countAll([{}]);
    expect(serve.get("1-10")).toEqual({
      matches: 1,
      firstServesIn: { part: 60, whole: 100 },
      secondServesIn: { part: 36, whole: 40 },
      firstServePointsWon: { part: 48, whole: 60 },
      secondServePointsWon: { part: 22, whole: 40 },
    });
    expect(serve.get("11-50")?.secondServesIn).toEqual({ part: 42, whole: 50 });
  });

  it("counts both players for the level", () => {
    const { levels } = countAll([{}], "challenger");
    expect(levels.challenger).toEqual({
      matches: 1,
      servePointsWon: { part: 130, whole: 200 },
      serviceGamesHeld: { part: 16, whole: 20 },
      aces: { part: 12, whole: 200 },
      doubleFaults: { part: 12, whole: 200 },
      pointsPerMatch: { part: 200, whole: 1 },
    });
    expect(levels.atp.matches).toBe(0);
  });

  it("counts a match without a level only for the ranks", () => {
    const { levels, serve } = countAll([{}], null);
    expect(Object.values(levels).map(({ matches }) => matches)).toEqual([0, 0, 0]);
    expect(serve.get("1-10")?.matches).toBe(1);
  });

  it("uses matches with three sets to win only for serve and level", () => {
    const { pairings, serve, levels } = countAll([{ best_of: "5", score: "6-4 6-4 6-4" }]);
    expect(pairings.get("1-10.11-50")?.winRate.whole).toBe(0);
    expect(serve.get("1-10")?.matches).toBe(1);
    expect(levels.atp).toMatchObject({ matches: 1, pointsPerMatch: { whole: 0 } });
  });

  it.each([
    ["clay", { surface: "Clay" }],
    ["not played to its end", { score: "6-4 0-0" }],
    ["Davis Cup", { tourney_level: "D" }],
  ])("leaves out: %s", (_, row) => {
    expect(countAll([row])).toEqual(emptyMatchCounts());
  });
});
