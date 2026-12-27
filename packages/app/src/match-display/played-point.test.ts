import type { PerPlayer } from "@tennis-manager/engine";
import { describe, expect, it } from "vitest";
import { sceneAt } from "./point-timeline";
import { playMatch } from "./test-match";

describe("playNextPoint", () => {
  const match = playMatch(1);

  it("plays a whole match to its end", () => {
    const { sets } = match.at(-1)!.state.score;
    expect(Math.max(sets.playerA, sets.playerB)).toBe(2);
  });

  it("shows the players on the halves on which the point was played", () => {
    for (const { timeline, before } of match) {
      expect(timeline.point.courtHalves).toEqual(before.courtHalves);
    }
    expect(new Set(match.map(({ before }) => before.courtHalves.playerA)).size).toBe(2);
  });

  it("knows from the score when a set break or a changeover follows", () => {
    const total = ({ playerA, playerB }: PerPlayer): number => playerA + playerB;
    // Seed 3 ends its first set after 10 games, seed 1 after 9; seed 1 also has a tiebreak.
    const points = [...playMatch(1), ...playMatch(3)];
    for (const { before, state, matchBreak, matchWinningPlayer } of points) {
      const { games, tiebreak, setResults } = state.score;
      const lastSet = setResults.at(-1);
      const endsGame = tiebreak === null && total(state.score.points) === 0;
      const isTiebreakChangeover = tiebreak !== null && total(tiebreak.points) % 6 === 0;
      let expected = null;
      if (matchWinningPlayer === null && setResults.length > before.score.setResults.length) {
        expected = { kind: "setBreak", switchesHalves: total(lastSet!.games) % 2 === 1 };
      } else if (
        matchWinningPlayer === null &&
        (endsGame ? total(games) % 2 === 1 : isTiebreakChangeover && total(tiebreak.points) > 0)
      ) {
        expected = { kind: "changeover", switchesHalves: true };
      }
      expect(matchBreak).toEqual(expected);
    }
    const setBreaks = points.flatMap(({ matchBreak }) =>
      matchBreak?.kind === "setBreak" ? [matchBreak.switchesHalves] : [],
    );
    expect(new Set(setBreaks)).toEqual(new Set([true, false]));
  });

  it("moves ball and players without jumps from shot to shot", () => {
    const MOMENT = 1e-6;
    for (const { timeline } of match) {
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
