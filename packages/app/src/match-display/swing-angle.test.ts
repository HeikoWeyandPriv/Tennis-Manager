import { describe, expect, it } from "vitest";
import { SWING, SWING_DEGREES } from "./display-values";
import { racketAngle } from "./swing-angle";

const radians = (degrees: number): number => (degrees / 180) * Math.PI;

describe("racketAngle", () => {
  it("rests without a swing, before it and after it", () => {
    const resting = radians(SWING_DEGREES.resting);
    expect(racketAngle(null)).toBe(resting);
    expect(racketAngle({ kind: "forehand", time: SWING.startAt })).toBe(resting);
    expect(racketAngle({ kind: "forehand", time: SWING.endAt })).toBe(resting);
  });

  it.each(["forehand", "backhand", "serve"] as const)("meets the ball at time 0 (%s)", (kind) => {
    const { back, hit, forward } = SWING_DEGREES[kind];
    expect(racketAngle({ kind, time: SWING.backAt })).toBeCloseTo(radians(back), 10);
    expect(racketAngle({ kind, time: 0 })).toBeCloseTo(radians(hit), 10);
    expect(racketAngle({ kind, time: SWING.forwardAt })).toBeCloseTo(radians(forward), 10);
  });

  it("hits a forehand on the right and a backhand on the left", () => {
    expect(Math.cos(racketAngle({ kind: "forehand", time: 0 }))).toBeCloseTo(1, 10);
    expect(Math.cos(racketAngle({ kind: "backhand", time: 0 }))).toBeCloseTo(-1, 10);
  });
});
