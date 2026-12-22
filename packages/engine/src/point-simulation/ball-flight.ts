/**
 * Ball flight: where the opponent meets the ball best and how long it takes to get there.
 * See docs/design/02-punktsimulation.md ("Ankunft", "Flugprofil"). Geometry, no physics.
 */
import type { Balancing, ShotType } from "../balancing/balancing";
import {
  DECIMETERS_PER_METER,
  distanceBetween,
  toCourtPoint,
  type Coordinate,
} from "../court/court";

/** A shot type of the rally or the serve; all serve types share one flight profile. */
export type FlightKind = ShotType | "serve";

/**
 * Optimal hit point (contact point) for the opponent: the ball keeps its direction after
 * the bounce and travels the distance of its flight profile. Start and bounce point lie on
 * different halves, so the direction is always defined.
 */
export function optimalHitPoint(
  start: Coordinate,
  bouncePoint: Coordinate,
  kind: FlightKind,
  balancing: Pick<Balancing, "flightProfile">,
): Coordinate {
  const { rally, serve } = balancing.flightProfile;
  const afterBounce = kind === "serve" ? serve : rally[kind];
  const share = afterBounce / distanceBetween(start, bouncePoint);
  return toCourtPoint({
    x: bouncePoint.x + (bouncePoint.x - start.x) * share,
    y: bouncePoint.y + (bouncePoint.y - start.y) * share,
  });
}

/** Flight time in seconds from the start of the ball straight to `end`. */
export function flightTime(
  start: Coordinate,
  end: Coordinate,
  ballSpeed: number,
  kind: FlightKind,
  balancing: Pick<Balancing, "ballSpeed">,
): number {
  // The speed of a serve is its initial speed; rally speeds are averages (issue #155).
  const averageSpeed =
    kind === "serve" ? ballSpeed * balancing.ballSpeed.serveFlightTimeFactor : ballSpeed;
  return distanceBetween(start, end) / DECIMETERS_PER_METER / averageSpeed;
}
