// Plays a match through the engine's step function with points from outside.
// Shared by the score log script and the tests (docs/design/README.md, Issue #94).
import { BALANCING, createPlayer, PLAYER_TEMPLATES } from "@tennis-manager/config";
import { startMatch, step } from "@tennis-manager/engine";
import type { MatchConfig, MatchState, PlayerId, StepResult } from "@tennis-manager/engine";

/** One played point: its number, the server before it and the step result. */
export type PlayedPoint = {
  /** Number of the point in the match, starting at 1. */
  readonly number: number;
  /** Server of this point (the server of the state before the step). */
  readonly server: PlayerId;
  /** Whether this point was played in a tiebreak (state before the step). */
  readonly inTiebreak: boolean;
  readonly winningPlayer: PlayerId;
  readonly result: StepResult;
};

/**
 * Configuration of a match whose points come from outside. The players and the balancing
 * values have no effect then, so neutral players are added here (until issue #172).
 */
export type GivenPointsConfig = Omit<MatchConfig, "players" | "balancing">;

/** A match played through the step function. */
export type PlayedMatch = {
  readonly config: GivenPointsConfig;
  readonly initialState: MatchState;
  readonly points: readonly PlayedPoint[];
  readonly finalState: MatchState;
};

/** Upper bound of points per match; stops a point source that can never end a match. */
const MAX_POINTS = 10_000;

/**
 * Plays a match. `chooseWinner` gives the winner of each point or `null` to stop.
 * Playing also stops after the match end event, so no input after the end is sent.
 */
export function playMatch(
  config: GivenPointsConfig,
  chooseWinner: (state: MatchState, number: number) => PlayerId | null,
): PlayedMatch {
  const neutral = createPlayer(PLAYER_TEMPLATES.neutral, "right");
  const initialState = startMatch({
    ...config,
    players: { playerA: neutral, playerB: neutral },
    balancing: BALANCING,
  });
  const points: PlayedPoint[] = [];
  let state = initialState;
  for (let number = 1; number <= MAX_POINTS; number += 1) {
    const winningPlayer = chooseWinner(state, number);
    if (winningPlayer === null) {
      return { config, initialState, points, finalState: state };
    }
    const result = step(state, { kind: "pointResult", winningPlayer });
    points.push({
      number,
      server: state.server,
      inTiebreak: state.score.tiebreak !== null,
      winningPlayer,
      result,
    });
    state = result.state;
    if (result.events.some((event) => event.kind === "match")) {
      return { config, initialState, points, finalState: state };
    }
  }
  throw new Error(`The match did not end within ${String(MAX_POINTS)} points.`);
}

/** Plays a fixed sequence of point winners (a scenario, "Drehbuch"). */
export function playPoints(config: GivenPointsConfig, winners: readonly PlayerId[]): PlayedMatch {
  return playMatch(config, (_state, number) => winners[number - 1] ?? null);
}

/**
 * Sends one more point to a finished match. The engine must reject it with an error;
 * returns its message, or `null` if the engine wrongly accepted the input.
 */
export function inputAfterMatchEnd(finalState: MatchState): string | null {
  try {
    step(finalState, { kind: "pointResult", winningPlayer: "playerA" });
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  return null;
}
