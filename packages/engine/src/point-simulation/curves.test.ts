import { describe, expect, it } from "vitest";
import { logistic, smoothTransition, valueAtShare, valueAtShareWithMiddle } from "./curves";

describe("valueAtShare", () => {
  it.each([
    [0, 30],
    [0.25, 32],
    [1, 38],
  ])("at a share of %s is %s", (share, expected) => {
    expect(valueAtShare({ atLowest: 30, atHighest: 38 }, share)).toBeCloseTo(expected, 10);
  });

  it("falls if the highest input has the lower value", () => {
    expect(valueAtShare({ atLowest: 15, atHighest: 2 }, 0.5)).toBeCloseTo(8.5, 10);
  });
});

describe("valueAtShareWithMiddle", () => {
  it.each([
    [0, 22],
    [0.25, 17],
    [0.5, 12],
    [0.75, 6],
    [1, 0],
  ])("at a share of %s is %s", (share, expected) => {
    const span = { atLowest: 22, atMiddle: 12, atHighest: 0 };
    expect(valueAtShareWithMiddle(span, share)).toBeCloseTo(expected, 10);
  });
});

describe("logistic", () => {
  it.each([
    [50, 0.5],
    // One and two widths away from the center: 1 / (1 + e^-1) and 1 / (1 + e^2).
    [64, 0.731059],
    [22, 0.119203],
  ])("of %s is %s", (input, expected) => {
    expect(logistic(input, { center: 50, width: 14 })).toBeCloseTo(expected, 5);
  });
});

describe("smoothTransition", () => {
  it.each([
    [0, 0],
    [40, 0],
    [52.5, 0.15625],
    [65, 0.5],
    [77.5, 0.84375],
    [90, 1],
    [100, 1],
  ])("from 40 to 90 is at %s: %s", (input, expected) => {
    expect(smoothTransition(input, { from: 40, to: 90 })).toBeCloseTo(expected, 10);
  });
});
