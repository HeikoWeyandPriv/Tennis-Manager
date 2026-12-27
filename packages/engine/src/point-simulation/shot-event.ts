/**
 * Shot event (Schlag-Ereignis) and point ending. See ADR 0012 and
 * docs/design/02-punktsimulation.md ("Ereignisse für die Darstellung", "Punktende").
 * Plain, serializable data; coordinates are absolute to the court, in whole decimeters.
 */
import type { ServeType, ShotType } from "../balancing/balancing";
import type { BounceResult, Coordinate, NamedArea } from "../court/court";
import type { PlayerId } from "../match/match-state";
import type { Arrival, ArrivalBand, ShotSide } from "./arrival";
import type { ExecutionModel } from "./execution";
import type { PlayerMovement } from "./movement";
import type { ValuesPerShotType } from "./situation-filter";
import type { Target, TargetSide, TargetSideProbabilities } from "./target-choice";

/** How a point ended. */
export type PointEnding = "ace" | "doubleFault" | "winner" | "forcedError" | "unforcedError";

export const SECOND_SERVE = 2;

/** Number of the serve within a point. */
export type ServeNumber = 1 | typeof SECOND_SERVE;

/** What was hit: one of the two serves or a rally shot. */
export type HitShot =
  | { readonly kind: "serve"; readonly serveType: ServeType; readonly serveNumber: ServeNumber }
  | { readonly kind: "rally"; readonly shotType: ShotType; readonly shotSide: ShotSide };

/** How the opponent reaches a ball that landed in the field. */
export type OpponentArrival = {
  /** Contact point at which he would hit the ball best after its bounce. */
  readonly optimalHitPoint: Coordinate;
  /** Where he takes the ball out of the air, or `null` if he lets it bounce (issue #201). */
  readonly volleyPoint: Coordinate | null;
  /** At the place where he plays the ball; the next shot starts there. */
  readonly arrivalBand: ArrivalBand;
};

/** Everything behind a shot, to see why it went that way (issue #108). */
export type ShotIntermediateValues = {
  /** Values per shot type; `null` for serve, volley and smash: the shot mix does not decide. */
  readonly shotChoice: ValuesPerShotType | null;
  readonly targetChoice: Target & {
    readonly targetSide: TargetSide;
    readonly targetSideProbabilities: TargetSideProbabilities;
  };
  readonly execution: ExecutionModel;
  /** The race of the opponent to this ball; `null` if it did not land in the field. */
  readonly opponentArrival: Arrival | null;
};

/** Event: a shot was hit. It tells the whole way of the ball up to the opponent (ADR 0012). */
export type ShotEvent = {
  readonly kind: "shot";
  readonly hittingPlayer: PlayerId;
  readonly shot: HitShot;
  /** Where the ball starts: the contact point, or the position of the server. */
  readonly contactPoint: Coordinate;
  /** Meters per second, for display; the initial speed for a serve. */
  readonly ballSpeed: number;
  /** Seconds until the opponent plays the ball, the bounce point (out) or the net spot. */
  readonly flightTime: number;
  readonly result: BounceResult;
  readonly namedArea: NamedArea;
  /** `null` for a net ball. If the opponent takes the ball out of the air, where it would have bounced. */
  readonly bouncePoint: Coordinate | null;
  /** False for a net ball and for a ball that the opponent takes out of the air. */
  readonly hasBounced: boolean;
  /** Where a net ball gets stuck, otherwise `null`. */
  readonly netSpot: Coordinate | null;
  /** `null` if the ball did not land in the field. */
  readonly opponentArrival: OpponentArrival | null;
  /**
   * How both players move until the ball arrives: the hitting player recovers or runs
   * to the net, the opponent runs to the ball. Both stay put if the ball did not land in the field.
   */
  readonly movements: { readonly [P in PlayerId]: PlayerMovement };
  /** `null` unless requested. */
  readonly intermediateValues: ShotIntermediateValues | null;
};
