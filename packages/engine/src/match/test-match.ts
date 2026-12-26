/**
 * Match start for the tests of the engine; not exported from the package (issue #175).
 * Tests set only the parts of the configuration they are about.
 */
import { TEST_BALANCING } from "../balancing/test-balancing";
import { createTestPlayer } from "../player/test-player";
import { startMatch } from "./match";
import type { MatchConfig } from "./match-config";
import type { MatchState } from "./match-state";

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
