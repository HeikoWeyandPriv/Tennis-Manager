/**
 * Ball out of the air (Ball aus der Luft): a player hits a volley or a smash if he reaches the
 * ball better than after its bounce. See docs/design/02-punktsimulation.md ("Volleypunkt"). No
 * randomness in here.
 */
import type { Balancing, ShotType } from "../balancing/balancing";
import { distanceBetween, toCourtPoint, type Coordinate } from "../court/court";
import {
  MAX_ARRIVAL_QUALITY,
  resolveArrival,
  type Arrival,
  type ArrivalSituation,
} from "./arrival";
import { flightTime } from "./ball-flight";

/** The ball of a rally shot that lands in the field. */
export type RallyBall = {
  readonly shotType: ShotType;
  readonly start: Coordinate;
  readonly bouncePoint: Coordinate;
  /** Meters per second. */
  readonly ballSpeed: number;
};

/** The player who races to the ball. */
export type Runner = Pick<ArrivalSituation, "player" | "courtHalf" | "position">;

/** A ball out of the air: where he meets it, after how many seconds, and how well. */
export type AirShot = {
  readonly volleyPoint: Coordinate;
  readonly flightTime: number;
  readonly arrival: Arrival;
};

type AirShotBalancing = Pick<
  Balancing,
  "arrival" | "ballSpeed" | "movement" | "tallPlayer" | "volley"
>;

/** The player reaches the ball better, or just as well but with more time. */
function isBetter(arrival: Arrival, other: Arrival): boolean {
  return arrival.arrivalQuality === other.arrivalQuality
    ? arrival.timeReserve > other.timeReserve
    : arrival.arrivalQuality > other.arrivalQuality;
}

/**
 * Volley point (Volleypunkt): the place between net and bounce point where this player reaches
 * the ball best. The engine knows no height, so the end of the flight is left out, where the
 * ball is too low, and for a lob also everything before its last piece, where it is too high.
 * `null` if no such place lies on his half.
 */
export function bestAirShot(
  ball: RallyBall,
  runner: Runner,
  balancing: AirShotBalancing,
): AirShot | null {
  const { shotType, start, bouncePoint, ballSpeed } = ball;
  const { minDistanceBeforeBounce, maxLobDistanceBeforeBounce } = balancing.volley;
  const wholeWay = distanceBetween(start, bouncePoint);
  const maxDistance = shotType === "lob" ? maxLobDistanceBeforeBounce : wholeWay;

  let best: AirShot | null = null;
  // Whole decimeters are as fine as the coordinates.
  for (let distance = minDistanceBeforeBounce; distance <= maxDistance; distance += 1) {
    const share = distance / wholeWay;
    const volleyPoint = toCourtPoint({
      x: bouncePoint.x + (start.x - bouncePoint.x) * share,
      y: bouncePoint.y + (start.y - bouncePoint.y) * share,
    });
    if (Math.sign(volleyPoint.y) !== Math.sign(bouncePoint.y)) {
      break;
    }
    const time = flightTime(start, volleyPoint, ballSpeed, shotType, balancing);
    const arrival = resolveArrival(
      { ...runner, contactPoint: volleyPoint, flightTime: time },
      balancing,
    );
    if (best === null || isBetter(arrival, best.arrival)) {
      best = { volleyPoint, flightTime: time, arrival };
    }
  }
  return best;
}

/** The ball out of the air if the player reaches the ball better there; otherwise he lets it bounce. */
export function airShotInsteadOf(
  afterBounce: Arrival,
  ball: RallyBall,
  runner: Runner,
  balancing: AirShotBalancing,
): AirShot | null {
  // Nothing can be better, so the search is saved; it takes most of the time of a match.
  if (afterBounce.arrivalQuality === MAX_ARRIVAL_QUALITY) {
    return null;
  }
  const airShot = bestAirShot(ball, runner, balancing);
  return airShot !== null && airShot.arrival.arrivalQuality > afterBounce.arrivalQuality
    ? airShot
    : null;
}
