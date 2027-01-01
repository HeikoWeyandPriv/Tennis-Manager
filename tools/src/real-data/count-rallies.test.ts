import { describe, expect, it } from "vitest";
import { countChartedPoint, emptyRallyCounts, isChartedMatchCounted } from "./count-rallies.ts";
import type { RallyCounts } from "./count-rallies.ts";

/** Invented points, as first serve or as [first serve, second serve]. */
function countAll(...points: readonly (string | readonly [string, string])[]): RallyCounts {
  const counts = emptyRallyCounts();
  for (const point of points) {
    const [first, second] = typeof point === "string" ? [point, ""] : point;
    countChartedPoint(counts, { match_id: "m", "1st": first, "2nd": second });
  }
  return counts;
}

describe("countChartedPoint", () => {
  it("counts the serve and the last error as shots", () => {
    // Ace, return error, 4 shots, 5 shots.
    const { length, shortPoints } = countAll("6*", "4f2n#", "5b28f1b3w@", "5b28f1b3f2*");
    expect(length).toEqual({ part: 1 + 2 + 4 + 5, whole: 4 });
    expect(shortPoints).toEqual({ part: 3, whole: 4 });
  });

  it("knows every type of shot", () => {
    const types = [..."fbrsvzopuylmhijktq"];
    expect(countAll(`6${types.map((type) => `${type}1`).join("")}*`).length.part).toBe(19);
  });

  it("counts a serve without a known direction", () => {
    expect(countAll("0*")).toMatchObject({ length: { part: 1, whole: 1 }, skipped: 0 });
  });

  it("counts a double fault as 1 shot without any other ending", () => {
    const counts = countAll(["6n", "5d"]);
    expect(counts.length).toEqual({ part: 1, whole: 1 });
    expect(counts.winnersWithAces.part + counts.forcedErrors.part).toBe(0);
    expect(counts.unforcedErrors).toEqual({ part: 0, whole: 1 });
  });

  it("tells winners, forced and unforced errors apart", () => {
    // A serve that is touched but not returned (`6#`) is a forced error.
    const counts = countAll("6*", "6f27b1*", "6#", "6f27b1d@");
    expect(counts.winnersWithAces.part).toBe(2);
    expect(counts.forcedErrors.part).toBe(1);
    expect(counts.unforcedErrors.part).toBe(1);
  });

  it("uses the second serve if there was one, and ignores lets", () => {
    const counts = countAll(["4n", "c5f27b1*"], "cc6*");
    expect(counts.length).toEqual({ part: 3 + 1, whole: 2 });
    expect(counts.skipped).toBe(0);
  });

  it.each([
    ["volley", "6f27v1*"],
    ["smash", "6f27o1*"],
    ["backhand volley", "6f27z1*"],
    ["backhand smash", "6f27p1*"],
    ["forehand half-volley", "6f27h1*"],
    ["backhand half-volley", "6f27i1*"],
    ["forehand swinging volley", "6f27j1*"],
    ["backhand swinging volley", "6f27k1*"],
    ["approach shot", "6f27f+1b2n#"],
    ["groundstroke at the net", "6f27f-1*"],
    ["serve and volley", "6+f27f1*"],
  ])("finds a net attack: %s", (_, code) => {
    expect(countAll(code).netAttackPoints).toEqual({ part: 1, whole: 1 });
  });

  it.each([
    ["rally from the baseline", "6f27b1*"],
    ["smash from the baseline", "6f27o=1*"],
    ["lob and drop shot", "6f27u1l2*"],
    ["ace with a run to the net", "6+*"],
  ])("finds no net attack: %s", (_, code) => {
    expect(countAll(code).netAttackPoints).toEqual({ part: 0, whole: 1 });
  });

  it("counts a point once if both players are at the net", () => {
    expect(countAll("6+f27v1v2z3*").netAttackPoints).toEqual({ part: 1, whole: 1 });
  });

  it("counts every drop shot and those that win the point directly", () => {
    expect(countAll("6f27u1*", "6f27y3f1*", "6f27u2n@", "6r27s1*").dropShotWinners).toEqual({
      part: 1,
      whole: 3,
    });
  });

  it("sorts returns in the field by depth", () => {
    // The last four: two errors, no depth noted, and a digit that belongs to a later shot.
    const { returnDepth } = countAll(
      "6f27b1*",
      "6f38b1*",
      "6b+19*",
      "6f29@",
      "6f28#",
      "6f2b1*",
      "6f2b19*",
    );
    expect(returnDepth).toEqual({
      serviceBox: { part: 1, whole: 3 },
      middle: { part: 1, whole: 3 },
      deep: { part: 1, whole: 3 },
    });
  });

  it("only counts how many points have no readable code", () => {
    expect(countAll("S", "", "R")).toEqual({ ...emptyRallyCounts(), skipped: 3 });
  });
});

describe("isChartedMatchCounted", () => {
  const match = { match_id: "m", Date: "20150101", Surface: "Hard" };
  it("takes hard court from the first year on", () => {
    expect(isChartedMatchCounted(match, 2015)).toBe(true);
    expect(isChartedMatchCounted({ ...match, Date: "20141231" }, 2015)).toBe(false);
    expect(isChartedMatchCounted({ ...match, Date: "" }, 2015)).toBe(false);
    expect(isChartedMatchCounted({ ...match, Surface: "Clay" }, 2015)).toBe(false);
  });
});
