import type { MatchState } from "@tennis-manager/engine";
import { describe, expect, it } from "vitest";
import { playNextPoint, startNeutralMatch, type PlayedPoint } from "./played-point";
import { sceneAt } from "./point-timeline";

function playMatch(seed: number): { point: PlayedPoint; before: MatchState }[] {
  const points = [];
  let before = startNeutralMatch(seed);
  for (;;) {
    const point = playNextPoint(before);
    points.push({ point, before });
    if (point.matchWinner !== null) {
      return points;
    }
    before = point.state;
  }
}

describe("playNextPoint", () => {
  const match = playMatch(1);

  it("plays a whole match to its end", () => {
    const { sets } = match.at(-1)!.point.state.score;
    expect(Math.max(sets.playerA, sets.playerB)).toBe(2);
  });

  it("shows the players on the halves on which the point was played", () => {
    for (const { point, before } of match) {
      expect(point.timeline.point.courtHalves).toEqual(before.courtHalves);
    }
    expect(new Set(match.map(({ before }) => before.courtHalves.playerA)).size).toBe(2);
  });

  it("moves ball and players without jumps from shot to shot", () => {
    const MOMENT = 1e-6;
    for (const { point } of match) {
      const { timeline } = point;
      for (const [index, shot] of timeline.shots.entries()) {
        const next = timeline.shots[index + 1];
        if (next === undefined) {
          continue;
        }
        const before = sceneAt(timeline, shot.endTime - MOMENT);
        const after = sceneAt(timeline, shot.endTime + MOMENT);
        for (const player of ["playerA", "playerB"] as const) {
          const [a, b] = [before.players[player].position, after.players[player].position];
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(0.01);
        }
        if (next.event.shot.kind === "rally") {
          const [a, b] = [before.ball.position, after.ball.position];
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(0.01);
        }
      }
    }
  });
});
