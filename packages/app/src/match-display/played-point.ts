/** Plays a match point by point with the engine and prepares each point for the display. */
import { BALANCING, createPlayer, PLAYER_TEMPLATES } from "@tennis-manager/config";
import {
  STANDARD_SCORING_FORMAT,
  startMatch,
  step,
  type MatchEvent,
  type MatchState,
  type PlayerId,
} from "@tennis-manager/engine";
import { createPointTimeline, type PointTimeline } from "./point-timeline";

/** Why the match rests after a point and whether the players switch court halves. */
export type MatchBreak = {
  readonly kind: "changeover" | "setBreak";
  readonly switchesHalves: boolean;
};

/** A played point: what to show and the states of the match around it. */
export type PlayedPoint = {
  readonly timeline: PointTimeline;
  /** State in which the point was played; its score is shown until the point is over. */
  readonly before: MatchState;
  /** State from which the match goes on. */
  readonly state: MatchState;
  /** Everything that happened, as the engine tells it. */
  readonly events: readonly MatchEvent[];
  readonly endsGame: boolean;
  readonly endsSet: boolean;
  /** `null` while the match goes on. */
  readonly matchWinningPlayer: PlayerId | null;
  /** `null` if the next point follows directly. */
  readonly matchBreak: MatchBreak | null;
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
  const rest = events.find(({ kind }) => kind === "changeover" || kind === "setBreak");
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
    before,
    state,
    events,
    endsGame: events.some(({ kind }) => kind === "game"),
    endsSet: events.some(({ kind }) => kind === "set"),
    matchWinningPlayer: events.find((event) => event.kind === "match")?.winningPlayer ?? null,
    matchBreak:
      rest === undefined
        ? null
        : {
            kind: rest.kind === "setBreak" ? "setBreak" : "changeover",
            switchesHalves: state.courtHalves.playerA !== before.courtHalves.playerA,
          },
  };
}
