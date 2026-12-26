import { describe, expect, it } from "vitest";
import { serviceSideOf } from "./counting";
import { step } from "./match";
import type { MatchState, PlayerId } from "./match-state";
import { STANDARD_SCORING_FORMAT } from "./scoring-format";
import { startTestMatch } from "./test-match";

const A: PlayerId = "playerA";
const B: PlayerId = "playerB";

function newMatch(): MatchState {
  return startTestMatch({ scoringFormat: STANDARD_SCORING_FORMAT, seed: 1, firstServer: A });
}

/** Service side before each point and after the last one. */
function serviceSides(start: MatchState, winningPlayers: readonly PlayerId[]): string[] {
  let state = start;
  const sides: string[] = [serviceSideOf(state.score)];
  for (const winningPlayer of winningPlayers) {
    state = step(state, { kind: "pointResult", winningPlayer }).state;
    sides.push(serviceSideOf(state.score));
  }
  return sides;
}

/** Every score within a game (4 is the advantage), written out by service side. */
const GAME_SCORES = {
  deuce: ["0:0", "1:1", "2:0", "0:2", "2:2", "3:1", "1:3", "3:3"],
  advantage: ["1:0", "0:1", "2:1", "1:2", "3:0", "0:3", "3:2", "2:3", "4:3", "3:4"],
} as const;

describe("serviceSideOf", () => {
  it.each([
    ...GAME_SCORES.deuce.map((points) => ({ points, side: "deuce" })),
    ...GAME_SCORES.advantage.map((points) => ({ points, side: "advantage" })),
  ])("is the $side side at $points", ({ points, side }) => {
    const [playerA, playerB] = points.split(":").map(Number);
    const { score } = newMatch();
    const at = { ...score, points: { playerA: playerA!, playerB: playerB! } };
    expect(serviceSideOf(at)).toBe(side);
  });

  it("starts on the deuce side and changes after every point, also at deuce and advantage", () => {
    // 3:3, advantage A, deuce, advantage B, deuce, advantage A.
    const sides = serviceSides(newMatch(), [A, A, A, B, B, B, A, B, B, A, A]);
    expect(sides).toEqual(sides.map((_, point) => (point % 2 === 0 ? "deuce" : "advantage")));
  });

  it.each([
    { name: "even", winningPlayers: [A, A, A, A] },
    { name: "odd", winningPlayers: [A, B, A, A, A] },
  ])("starts the next game on the deuce side after an $name number of points", (game) => {
    expect(serviceSides(newMatch(), game.winningPlayers).at(-1)).toBe("deuce");
  });

  it("counts the tiebreak points in a tiebreak", () => {
    let state = newMatch();
    for (const winningPlayer of Array.from({ length: 12 }, (_, game) => (game % 2 === 0 ? A : B))) {
      for (let point = 0; point < 4; point += 1) {
        state = step(state, { kind: "pointResult", winningPlayer }).state;
      }
    }
    expect(state.score.tiebreak).not.toBeNull();
    expect(serviceSides(state, [A, B, B])).toEqual(["deuce", "advantage", "deuce", "advantage"]);
  });
});
