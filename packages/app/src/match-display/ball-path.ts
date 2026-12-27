/**
 * Way of the ball during one shot and while it rolls out: position on the court and height.
 * Derived only from the points and the flight time of the shot event (ADR 0006, ADR 0012).
 */
import { COURT } from "@tennis-manager/engine";
import type { Coordinate, ShotEvent } from "@tennis-manager/engine";
import { BALL_HEIGHT, ROLL_OUT } from "./display-values";

/** Where the ball is; `height` 0 is the ground. */
export type BallPosition = { readonly position: Coordinate; readonly height: number };

/** Way of the ball in the order it takes: start, bounce if any, end. */
export type BallPath = {
  readonly points: readonly [Coordinate, ...Coordinate[]];
  /** Share of the flight time at which the ball bounces, or `null` for a ball that does not bounce. */
  readonly bounceShare: number | null;
  positionAt(share: number): BallPosition;
};

export function pointBetween(from: Coordinate, to: Coordinate, share: number): Coordinate {
  return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share };
}

function distance(from: Coordinate, to: Coordinate): number {
  return Math.hypot(to.x - from.x, to.y - from.y);
}

/** Scales `share * (1 - share)`, which is a quarter in the middle, to 1. */
const PEAK_FACTOR = 4;

/** Height on the way down to the bounce: a parabola on top of the straight line. */
function arcHeight(start: number, end: number, arc: number, share: number): number {
  return start + (end - start) * share + PEAK_FACTOR * arc * share * (1 - share);
}

/** Turns an even course from 0 to 1 into one that starts fast and gets slower. */
function slowingDown(share: number): number {
  return 1 - (1 - share) * (1 - share);
}

/** Rises quickly after the bounce and is level when the ball is hit. */
function heightAfterBounce(share: number): number {
  return BALL_HEIGHT.contact * slowingDown(share);
}

export function ballPath(event: ShotEvent): BallPath {
  const { shot, contactPoint, bouncePoint, netSpot, opponentArrival } = event;
  const start = shot.kind === "serve" ? BALL_HEIGHT.serveContact : BALL_HEIGHT.contact;
  const arc = shot.kind === "serve" ? BALL_HEIGHT.serveArc : BALL_HEIGHT.arc[shot.shotType];

  const withoutBounce = (end: Coordinate, endHeight: number): BallPath => ({
    points: [contactPoint, end],
    bounceShare: null,
    positionAt: (share) => ({
      position: pointBetween(contactPoint, end, share),
      height: arcHeight(start, endHeight, arc, share),
    }),
  });
  const volleyPoint = opponentArrival?.volleyPoint ?? null;
  if (volleyPoint !== null) {
    return withoutBounce(volleyPoint, BALL_HEIGHT.contact);
  }
  if (bouncePoint === null) {
    if (netSpot === null) {
      throw new Error("Invalid shot event: expected a bounce point or a net spot.");
    }
    return withoutBounce(netSpot, BALL_HEIGHT.net);
  }

  const end = opponentArrival?.optimalHitPoint ?? bouncePoint;
  const toBounce = distance(contactPoint, bouncePoint);
  const bounceShare = toBounce / (toBounce + distance(bouncePoint, end));
  return {
    points:
      opponentArrival === null ? [contactPoint, bouncePoint] : [contactPoint, bouncePoint, end],
    bounceShare,
    positionAt: (share) => {
      if (share <= bounceShare) {
        const flown = share / bounceShare;
        return {
          position: pointBetween(contactPoint, bouncePoint, flown),
          height: arcHeight(start, 0, arc, flown),
        };
      }
      const flown = (share - bounceShare) / (1 - bounceShare);
      return { position: pointBetween(bouncePoint, end, flown), height: heightAfterBounce(flown) };
    },
  };
}

/** Longest way from `from` in `direction` that stays within the run-off. */
function wayToEdge(from: Coordinate, direction: Coordinate): number {
  const along = (value: number, step: number, limit: number): number =>
    step === 0 ? Infinity : (Math.sign(step) * limit - value) / step;
  return Math.max(
    0,
    Math.min(along(from.x, direction.x, COURT.runOffX), along(from.y, direction.y, COURT.runOffY)),
  );
}

/**
 * The ball after the end of the point (docs/design/06-darstellung.md, "Ausrollen des Balls"):
 * straight on in its flight direction, getting slower and lower. `share` runs from 0 to 1.
 */
export function rollOut(event: ShotEvent, share: number): BallPosition {
  const { points, positionAt } = ballPath(event);
  const start = positionAt(1);
  if (event.result === "net") {
    return start;
  }
  const end = start.position;
  const way = distance(points[0], end);
  // The ball keeps its direction after the bounce, so the whole way gives the direction.
  const direction = { x: (end.x - points[0].x) / way, y: (end.y - points[0].y) / way };
  const rolled = Math.min(ROLL_OUT.distance, wayToEdge(end, direction)) * slowingDown(share);
  return {
    position: { x: end.x + direction.x * rolled, y: end.y + direction.y * rolled },
    height: start.height * (1 - share) * (1 - share),
  };
}
