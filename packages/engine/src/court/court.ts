/**
 * Court (Platz): dimensions, in and out, named areas.
 * See docs/design/02-punktsimulation.md ("Koordinatenmodell") and
 * docs/design/balancing.md ("Platz und Koordinaten").
 */

/**
 * A place on the court in whole decimeters. The origin is the middle of the net,
 * `y` grows upwards and `x` to the right as seen in the picture.
 */
export type Coordinate = { readonly x: number; readonly y: number };

/** Fixed half of the court: `lower` is `y < 0`, `upper` is `y > 0`. */
export type CourtHalf = "lower" | "upper";

/** Side from which a point is served: right (deuce) or left (advantage) of the server. */
export type ServiceSide = "deuce" | "advantage";

/** Where a ball ended up relative to the field it had to hit. A line ball counts as in. */
export type BounceResult = "in" | "lineBall" | "outClose" | "outFar" | "net";

/** Name of a bounce point as seen by the player who hit the ball, e.g. `deepLeft`. */
export type NamedArea =
  | `${"short" | "middle" | "deep"}${"Left" | "Center" | "Right"}`
  | Extract<BounceResult, "outClose" | "outFar" | "net">;

/**
 * Field a ball has to hit, as seen by the hitting player: `x` grows to his right,
 * `depth` is the distance from the net. That makes it the same for both halves.
 */
export type TargetField = {
  readonly minX: number;
  readonly maxX: number;
  readonly maxDepth: number;
};

// All values below are decided in the design and not balanced, so they are constants and
// not configuration (docs/architecture/code-conventions.md, §4). Unit: decimeters.

/** Speeds are in meters per second, coordinates in decimeters. */
export const DECIMETERS_PER_METER = 10;

/** Distances of the lines and of the run-off edge from the center line and the net. */
export const COURT = {
  sidelineX: 41,
  /** Only drawn: in singles the ball is out beyond `sidelineX` (issue #189). */
  doublesSidelineX: 55,
  serviceLineY: 64,
  baselineY: 119,
  runOffX: 78,
  runOffY: 183,
} as const;

const MAX_OUT_CLOSE = 5;
const MAX_SHORT_DEPTH = 40;
const MAX_MIDDLE_DEPTH = 85;
const MAX_CENTER_X = 14;

/** The singles field on the opponent's half: target of every rally shot. */
export const OPPONENT_FIELD: TargetField = {
  minX: -COURT.sidelineX,
  maxX: COURT.sidelineX,
  maxDepth: COURT.baselineY,
};

/** The service box diagonally opposite the server. */
export function serviceBox(side: ServiceSide): TargetField {
  return side === "deuce"
    ? { minX: -COURT.sidelineX, maxX: 0, maxDepth: COURT.serviceLineY }
    : { minX: 0, maxX: COURT.sidelineX, maxDepth: COURT.serviceLineY };
}

/**
 * Converts between the court and the view of a player who looks at the net from below:
 * `x` grows to his right, his own half is `y < 0`. The conversion is its own inverse.
 */
export function toPlayerView(point: Coordinate, playerHalf: CourtHalf): Coordinate {
  return playerHalf === "lower" ? point : { x: -point.x, y: -point.y };
}

/** Straight distance between two points in decimeters. */
export function distanceBetween(a: Coordinate, b: Coordinate): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function toCourtValue(value: number, limit: number): number {
  // Rounding by amount keeps both halves symmetric: Math.round alone turns 2.5 into 3
  // but -2.5 into -2. Adding 0 turns -0 into 0.
  return Math.sign(value) * Math.min(Math.round(Math.abs(value)), limit) + 0;
}

/** Rounds a calculated point to whole decimeters and keeps it within the run-off. */
export function toCourtPoint(point: Coordinate): Coordinate {
  return {
    x: toCourtValue(point.x, COURT.runOffX),
    y: toCourtValue(point.y, COURT.runOffY),
  };
}

/**
 * Whether a ball hit from `hitterHalf` got over the net. A bounce point on the own half or
 * on the net line counts as a net ball (issue #161).
 */
export function crossedNet(bouncePoint: Coordinate, hitterHalf: CourtHalf): boolean {
  return toPlayerView(bouncePoint, hitterHalf).y > 0;
}

/** Tells whether a ball hit from `hitterHalf` landed in `field`. */
export function bounceResult(
  bouncePoint: Coordinate,
  hitterHalf: CourtHalf,
  field: TargetField,
): BounceResult {
  if (!crossedNet(bouncePoint, hitterHalf)) {
    return "net";
  }
  const { x, y } = toPlayerView(bouncePoint, hitterHalf);
  // Beyond two lines at once (at a corner) the larger distance counts (issue #163).
  const distanceOut = Math.max(field.minX - x, x - field.maxX, y - field.maxDepth);
  if (distanceOut > MAX_OUT_CLOSE) {
    return "outFar";
  }
  if (distanceOut > 0) {
    return "outClose";
  }
  return distanceOut === 0 ? "lineBall" : "in";
}

/** Names a bounce point for logs and statistics; calculations do not use the names. */
export function namedArea(
  bouncePoint: Coordinate,
  hitterHalf: CourtHalf,
  field: TargetField,
): NamedArea {
  const result = bounceResult(bouncePoint, hitterHalf, field);
  if (result !== "in" && result !== "lineBall") {
    return result;
  }
  const { x, y } = toPlayerView(bouncePoint, hitterHalf);
  const depth = y <= MAX_SHORT_DEPTH ? "short" : y <= MAX_MIDDLE_DEPTH ? "middle" : "deep";
  const side = Math.abs(x) <= MAX_CENTER_X ? "Center" : x < 0 ? "Left" : "Right";
  return `${depth}${side}`;
}
