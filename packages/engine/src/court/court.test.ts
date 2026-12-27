import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  bounceResult,
  COURT,
  namedArea,
  OPPONENT_FIELD,
  serviceBox,
  toCourtPoint,
  type BounceResult,
  type NamedArea,
} from "./court";

describe("court dimensions", () => {
  it("match docs/design/balancing.md", () => {
    expect(COURT).toEqual({
      sidelineX: 41,
      doublesSidelineX: 55,
      serviceLineY: 64,
      baselineY: 119,
      runOffX: 78,
      runOffY: 183,
    });
  });
});

describe("bounceResult", () => {
  const RALLY: readonly (readonly [number, number, BounceResult])[] = [
    [0, 60, "in"],
    [40, 118, "in"],
    [0, 1, "in"],
    [41, 60, "lineBall"],
    [-41, 60, "lineBall"],
    [0, 119, "lineBall"],
    [41, 119, "lineBall"],
    [42, 60, "outClose"],
    [-46, 60, "outClose"],
    [0, 120, "outClose"],
    [0, 124, "outClose"],
    [47, 60, "outFar"],
    [-47, 60, "outFar"],
    [0, 125, "outFar"],
    // Corner: the larger of both distances counts.
    [46, 124, "outClose"],
    [42, 125, "outFar"],
    [47, 120, "outFar"],
    [0, 0, "net"],
    [0, -1, "net"],
    [60, -30, "net"],
  ];

  it.each(RALLY)("rally from the lower half to (%i, %i): %s", (x, y, expected) => {
    expect(bounceResult({ x, y }, "lower", OPPONENT_FIELD)).toBe(expected);
  });

  it.each(RALLY)("rally from the upper half, mirrored (%i, %i): %s", (x, y, expected) => {
    expect(bounceResult({ x: -x, y: -y }, "upper", OPPONENT_FIELD)).toBe(expected);
  });

  it.each([
    // The deuce server stands on his right and serves to his left.
    ["deuce", -20, 30, "in"],
    ["deuce", 0, 30, "lineBall"],
    ["deuce", -41, 30, "lineBall"],
    ["deuce", -20, 64, "lineBall"],
    ["deuce", -42, 30, "outClose"],
    ["deuce", 1, 30, "outClose"],
    ["deuce", 6, 30, "outFar"],
    ["deuce", -20, 69, "outClose"],
    ["deuce", -20, 70, "outFar"],
    ["advantage", 20, 30, "in"],
    ["advantage", 0, 30, "lineBall"],
    ["advantage", 41, 30, "lineBall"],
    ["advantage", 20, 64, "lineBall"],
    ["advantage", 41, 64, "lineBall"],
    ["advantage", 42, 30, "outClose"],
    ["advantage", 20, 69, "outClose"],
    ["advantage", 20, 70, "outFar"],
    ["advantage", -1, 30, "outClose"],
    ["advantage", -6, 30, "outFar"],
    ["advantage", 20, 0, "net"],
  ] as const)("%s serve to (%i, %i): %s", (side, x, y, expected) => {
    expect(bounceResult({ x, y }, "lower", serviceBox(side))).toBe(expected);
    expect(bounceResult({ x: -x, y: -y }, "upper", serviceBox(side))).toBe(expected);
  });
});

describe("namedArea", () => {
  const AREAS: readonly (readonly [number, number, NamedArea])[] = [
    [-15, 40, "shortLeft"],
    [-14, 40, "shortCenter"],
    [14, 40, "shortCenter"],
    [15, 40, "shortRight"],
    [-15, 41, "middleLeft"],
    [0, 85, "middleCenter"],
    [15, 85, "middleRight"],
    [-15, 86, "deepLeft"],
    [0, 86, "deepCenter"],
    [15, 86, "deepRight"],
    // A line ball counts as in and gets the name of its area.
    [-41, 119, "deepLeft"],
    [42, 60, "outClose"],
    [0, 130, "outFar"],
    [0, 0, "net"],
  ];

  it.each(AREAS)("from the lower half to (%i, %i): %s", (x, y, expected) => {
    expect(namedArea({ x, y }, "lower", OPPONENT_FIELD)).toBe(expected);
  });

  it("names areas as seen by the hitting player on both halves", () => {
    // Bottom right of the picture is on the left of a player hitting from above.
    expect(namedArea({ x: 30, y: -100 }, "upper", OPPONENT_FIELD)).toBe("deepLeft");
    expect(namedArea({ x: 30, y: 100 }, "lower", OPPONENT_FIELD)).toBe("deepRight");
  });

  it("gives the same name for the point turned to the other half", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -COURT.runOffX, max: COURT.runOffX }),
        fc.integer({ min: -COURT.runOffY, max: COURT.runOffY }),
        (x, y) => {
          expect(namedArea({ x: -x, y: -y }, "upper", OPPONENT_FIELD)).toBe(
            namedArea({ x, y }, "lower", OPPONENT_FIELD),
          );
        },
      ),
    );
  });

  it("names a serve outside the service box as out", () => {
    expect(namedArea({ x: -20, y: 68 }, "lower", serviceBox("deuce"))).toBe("outClose");
    expect(namedArea({ x: -20, y: 60 }, "lower", serviceBox("deuce"))).toBe("middleLeft");
  });
});

describe("toCourtPoint", () => {
  it.each([
    [1.4, 1.6, 1, 2],
    // Halves are rounded away from 0 on both sides, so that both court halves are equal.
    [2.5, -2.5, 3, -3],
    [-0.4, 0.4, 0, 0],
    [78.4, 183.4, 78, 183],
    [90, -200, 78, -183],
    [-78.6, 200, -78, 183],
  ])("(%s, %s) becomes (%i, %i)", (x, y, expectedX, expectedY) => {
    expect(toCourtPoint({ x, y })).toEqual({ x: expectedX, y: expectedY });
  });
});
