/** Plays a match point by point with the engine and prepares each point for the display. */
import { BALANCING, createPlayer, PLAYER_TEMPLATES } from "@tennis-manager/config";
import { STANDARD_SCORING_FORMAT, startMatch, step, type MatchState } from "@tennis-manager/engine";
import { createPointTimeline, type PointTimeline } from "./point-timeline";

/** A played point: what to show and the state from which the match goes on. */
export type PlayedPoint = {
  readonly timeline: PointTimeline;
  readonly state: MatchState;
  readonly isMatchOver: boolean;
};

/** Two equal neutral players (docs/design/README.md, "M3 im Detail"). */
export function startNeutralMatch(seed: number): MatchState {
  const player = createPlayer(PLAYER_TEMPLATES.neutral, "right");
  return startMatch({
    scoringFormat: STANDARD_SCORING_FORMAT,
    players: { playerA: player, playerB: player },
    balancing: BALANCING,
    seed,
  });
}

export function playNextPoint(before: MatchState): PlayedPoint {
  const { state, events } = step(before, { kind: "playPoint" });
  return {
    timeline: createPointTimeline({
      shotEvents: events.filter((event) => event.kind === "shot"),
      // The new state may already hold the halves after a changeover.
      courtHalves: before.courtHalves,
      handedness: {
        playerA: before.players.playerA.innate.handedness,
        playerB: before.players.playerB.innate.handedness,
      },
    }),
    state,
    isMatchOver: events.some((event) => event.kind === "match"),
  };
}
