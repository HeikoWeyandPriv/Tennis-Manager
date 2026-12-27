/**
 * Arrival (Ankunft): the race between ball and player, first step of the shot resolution.
 * See docs/design/02-punktsimulation.md ("Ankunft").
 */
import type { Balancing } from "../balancing/balancing";
import {
  distanceBetween,
  toCourtPoint,
  toPlayerView,
  type Coordinate,
  type CourtHalf,
} from "../court/court";
import type { Handedness, Player } from "../player/player";
import { moveTowards, reactionTime, runningDistance, runningSpeed } from "./movement";

const CENTIMETERS_PER_DECIMETER = 10;
/**
 * Best arrival quality: the ball is hit in the middle of the racket; 0 means it is missed.
 * A fixed scale, not balanced (docs/design/02-punktsimulation.md, "Ankunft").
 */
export const MAX_ARRIVAL_QUALITY = 100;

/** Arrival quality in words, for logs, statistics and events only (docs/design/02-punktsimulation.md). */
export type ArrivalBand = "comfortable" | "underPressure" | "barely" | "missed";

/** Side on which a player hits the ball. */
export type ShotSide = "forehand" | "backhand";

/** A player at the moment the opponent hits the ball. */
export type ArrivalSituation = {
  readonly player: Player;
  readonly courtHalf: CourtHalf;
  readonly position: Coordinate;
  /** Contact point he runs for: after the bounce, or the volley point. */
  readonly optimalHitPoint: Coordinate;
  /** Seconds until the ball reaches it. */
  readonly flightTime: number;
};

/**
 * Result of the race with its intermediate values (issue #108). Distances are in
 * decimeters, times in seconds; only `endPosition` is rounded.
 */
export type Arrival = {
  readonly shotSide: ShotSide;
  /** Where the player stands when the ball arrives. */
  readonly endPosition: Coordinate;
  readonly reactionTime: number;
  /** Meters per second. */
  readonly runningSpeed: number;
  readonly distanceCovered: number;
  readonly optimalDistance: number;
  /** Time left after reaching the target position; 0 if the player is late. */
  readonly timeReserve: number;
  /** Way still missing to the target position when the ball arrives. */
  readonly remainingDeviation: number;
  /** From 100 (hit in the middle of the racket) to 0 (missed). */
  readonly arrivalQuality: number;
};

/**
 * Forehand or backhand, decided by where the ball will be when the opponent hits it. A ball
 * exactly level with the player is a forehand; nobody runs around the backhand (issue #161).
 */
export function shotSide(
  position: Coordinate,
  optimalHitPoint: Coordinate,
  courtHalf: CourtHalf,
  handedness: Handedness,
): ShotSide {
  const toTheRight =
    toPlayerView(optimalHitPoint, courtHalf).x - toPlayerView(position, courtHalf).x;
  const toForehandSide = handedness === "right" ? toTheRight : -toTheRight;
  return toForehandSide >= 0 ? "forehand" : "backhand";
}

/** Sideways distance to the contact point at which the player hits best, in decimeters. */
export function optimalDistance(
  player: Player,
  side: ShotSide,
  balancing: Pick<Balancing, "arrival">,
): number {
  const { forehand, oneHandedBackhand, twoHandedBackhand } =
    balancing.arrival.optimalDistancePerHeight;
  const backhand =
    player.innate.backhandType === "oneHanded" ? oneHandedBackhand : twoHandedBackhand;
  const perHeight = side === "forehand" ? forehand : backhand;
  return (player.innate.height * perHeight) / CENTIMETERS_PER_DECIMETER;
}

/** Position next to the contact point, with the ball on the side the player hits on. */
function targetPosition(
  { player, courtHalf, optimalHitPoint }: ArrivalSituation,
  side: ShotSide,
  distance: number,
): Coordinate {
  const ballOnTheRight = (side === "forehand") === (player.innate.handedness === "right");
  const contact = toPlayerView(optimalHitPoint, courtHalf);
  const x = ballOnTheRight ? contact.x - distance : contact.x + distance;
  return toPlayerView({ x, y: contact.y }, courtHalf);
}

function arrivalQuality(
  timeReserve: number,
  remainingDeviation: number,
  balancing: Pick<Balancing, "arrival">,
): number {
  const { fullQualityTimeReserve, justInTimeQuality, missedDeviationCm } = balancing.arrival;
  if (remainingDeviation > 0) {
    const missedDeviation = missedDeviationCm / CENTIMETERS_PER_DECIMETER;
    return justInTimeQuality * Math.max(0, 1 - remainingDeviation / missedDeviation);
  }
  const share = Math.min(1, timeReserve / fullQualityTimeReserve);
  return justInTimeQuality + (MAX_ARRIVAL_QUALITY - justInTimeQuality) * share;
}

/** Translates an arrival quality into its band. */
export function arrivalBand(quality: number, balancing: Pick<Balancing, "arrival">): ArrivalBand {
  const { comfortable, underPressure } = balancing.arrival.bands;
  if (quality >= comfortable) {
    return "comfortable";
  }
  if (quality >= underPressure) {
    return "underPressure";
  }
  return quality > 0 ? "barely" : "missed";
}

/** Resolves the race to the ball: the player reacts, then runs straight to his position. */
export function resolveArrival(
  situation: ArrivalSituation,
  balancing: Pick<Balancing, "arrival" | "movement" | "tallPlayer">,
): Arrival {
  const { player, courtHalf, position, optimalHitPoint, flightTime } = situation;
  const side = shotSide(position, optimalHitPoint, courtHalf, player.innate.handedness);
  const sideDistance = optimalDistance(player, side, balancing);
  const target = targetPosition(situation, side, sideDistance);

  const reaction = reactionTime(player, balancing);
  const speed = runningSpeed(player, balancing);
  const timeToRun = Math.max(0, flightTime - reaction);
  const way = distanceBetween(position, target);
  const distanceCovered = Math.min(way, runningDistance(speed, timeToRun));
  const remainingDeviation = way - distanceCovered;
  const timeNeeded = way / runningDistance(speed, 1);
  const timeReserve = Math.max(0, timeToRun - timeNeeded);

  return {
    shotSide: side,
    endPosition: toCourtPoint(moveTowards(position, target, distanceCovered)),
    reactionTime: reaction,
    runningSpeed: speed,
    distanceCovered,
    optimalDistance: sideDistance,
    timeReserve,
    remainingDeviation,
    arrivalQuality: arrivalQuality(timeReserve, remainingDeviation, balancing),
  };
}
