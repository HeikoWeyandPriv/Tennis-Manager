import type { ShotType } from "@tennis-manager/engine";
import { describe, expect, it } from "vitest";
import { ballPath, rollOut } from "./ball-path";
import { ROLL_OUT } from "./display-values";
import { serveIn, serveIntoNet, serveOut } from "./test-shots";

describe("ballPath", () => {
  it("flies over the bounce point to the optimal hit point with an even speed", () => {
    const { bounceShare, positionAt } = ballPath(serveIn());
    expect(bounceShare).toBe(0.75);
    expect(positionAt(0).position).toEqual({ x: 0, y: -120 });
    expect(positionAt(0.5).position).toEqual({ x: 0, y: 0 });
    expect(positionAt(0.75)).toEqual({ position: { x: 0, y: 60 }, height: 0 });
    expect(positionAt(1).position).toEqual({ x: 0, y: 120 });
    expect(positionAt(1).height).toBeGreaterThan(0);
  });

  it("ends an out ball on the ground at the bounce point", () => {
    expect(ballPath(serveOut()).positionAt(1)).toEqual({ position: { x: 0, y: 70 }, height: 0 });
  });

  it("ends a net ball at the net spot without a bounce", () => {
    const { bounceShare, positionAt } = ballPath(serveIntoNet());
    expect(bounceShare).toBeNull();
    expect(positionAt(1).position).toEqual({ x: 0, y: 0 });
  });

  it("shows a lob much higher than every other shot", () => {
    const highest = (shotType: ShotType): number =>
      ballPath(serveIn({ shot: { kind: "rally", shotType, shotSide: "forehand" } })).positionAt(
        0.375,
      ).height;
    for (const other of ["power", "topspin", "slice", "dropShot"] as const) {
      expect(highest("lob")).toBeGreaterThan(1.5 * highest(other));
    }
    expect(highest("topspin")).toBeGreaterThan(highest("power"));
  });
});

describe("rollOut", () => {
  it("goes straight on in the flight direction, gets slower and ends on the ground", () => {
    const event = serveOut({ bouncePoint: { x: 30, y: 120 }, contactPoint: { x: 0, y: -120 } });
    const [start, middle, end] = [0, 0.5, 1].map((share) => rollOut(event, share));
    expect(start?.position).toEqual({ x: 30, y: 120 });
    const way = { x: end!.position.x - 30, y: end!.position.y - 120 };
    expect(Math.hypot(way.x, way.y)).toBeCloseTo(ROLL_OUT.distance, 10);
    expect(way.x / way.y).toBeCloseTo(30 / 240, 10);
    expect(middle!.position.y - 120).toBeGreaterThan(way.y / 2);
    expect(end?.height).toBe(0);
  });

  it.each([
    [
      { x: 0, y: 170 },
      { x: 0, y: 183 },
    ],
    [
      { x: 0, y: 183 },
      { x: 0, y: 183 },
    ],
  ])("stops at the edge of the run-off if it lands at %j", (bouncePoint, expected) => {
    expect(rollOut(serveOut({ bouncePoint }), 1).position).toEqual(expected);
  });

  it("leaves a net ball where it is", () => {
    const event = serveIntoNet();
    expect(rollOut(event, 1)).toEqual(ballPath(event).positionAt(1));
  });
});
