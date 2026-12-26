/**
 * Match start and given points for the tests of the engine; not exported from the package
 * (issues #175 and #172). Tests set only the parts they are about.
 */
import { TEST_BALANCING } from "../balancing/test-balancing";
import { createTestPlayer } from "../player/test-player";
import { countPoint } from "./count-point";
import { startMatch } from "./match";
import type { MatchConfig } from "./match-config";
import type { StepResult } from "./match-event";
import type { MatchState, PlayerId } from "./match-state";

type TestMatchConfig = Omit<MatchConfig, "players" | "balancing"> &
  Partial<Pick<MatchConfig, "players" | "balancing">>;

/** Starts a match, by default between two average players with the test balancing values. */
export function startTestMatch(config: TestMatchConfig): MatchState {
  return startMatch({
    players: { playerA: createTestPlayer(), playerB: createTestPlayer() },
    balancing: TEST_BALANCING,
    ...config,
  });
}

/** How a given point ended; the counting only passes it on to the point event. */
export const GIVEN_POINT = { pointEnding: "winner", shotCount: 3 } as const;

/** Counts a point with a given winner, without playing a rally. */
export function countPointFor(state: MatchState, winningPlayer: PlayerId): StepResult {
  const { rngStreams } = state;
  return countPoint(state, { ...GIVEN_POINT, winningPlayer, shotEvents: [], rngStreams });
}

/** Counts points with the given winners in order and returns the final state. */
export function countPointsFor(state: MatchState, winningPlayers: readonly PlayerId[]): MatchState {
  return winningPlayers.reduce(
    (current, winningPlayer) => countPointFor(current, winningPlayer).state,
    state,
  );
}
