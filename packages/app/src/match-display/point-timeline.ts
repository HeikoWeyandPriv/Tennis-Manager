/**
 * Turns the shot events of a point into a timeline and tells what the picture shows at any
 * moment. Free of graphics, so it can be tested without a browser. The display invents
 * nothing: times and places come from the engine (ADR 0003, ADR 0012), only the pause
 * before a serve and the roll-out are added (docs/design/06-darstellung.md, "Umfang in M3").
 */
import type {
  Coordinate,
  CourtHalf,
  Handedness,
  PlayerId,
  PlayerMovement,
  ShotEvent,
  ShotSide,
  ShotType,
} from "@tennis-manager/engine";
import type { PointProgress } from "@tennis-manager/match-text";
import { ballPath, pointBetween, rollOut, type BallPath, type BallPosition } from "./ball-path";
import { BALL_HEIGHT, READY_TIME, ROLL_OUT, SWING, TRAIL_FADE_TIME } from "./display-values";

type PerPlayer<T> = { readonly [P in PlayerId]: T };

/** What the display needs to know about a played point. */
export type DisplayedPoint = {
  readonly shotEvents: readonly ShotEvent[];
  readonly courtHalves: PerPlayer<CourtHalf>;
  readonly handedness: PerPlayer<Handedness>;
};

type TimedShot = {
  readonly event: ShotEvent;
  readonly path: BallPath;
  /** Seconds from the start of the timeline. */
  readonly startTime: number;
  readonly endTime: number;
  /** Seconds in which trail and bounce mark fade; `null` for the last shot, which stays. */
  readonly fadeTime: number | null;
};

export type PointTimeline = {
  readonly point: DisplayedPoint;
  readonly shots: readonly [TimedShot, ...TimedShot[]];
  /** Seconds until the final picture; it stays until the next point. */
  readonly duration: number;
};

/** A swing; `time` is in seconds before (negative) or after the ball is hit. */
export type Swing = { readonly kind: "serve" | ShotSide; readonly time: number };

export type PlayerScene = {
  readonly position: Coordinate;
  readonly courtHalf: CourtHalf;
  readonly handedness: Handedness;
  readonly swing: Swing | null;
};

/** Visible way of the ball of one shot. */
export type TrailScene = {
  readonly shotType: ShotType;
  readonly points: readonly Coordinate[];
  /** 1 for the latest shot, less for earlier ones. */
  readonly opacity: number;
};

export type BounceMarkScene = { readonly position: Coordinate; readonly opacity: number };

/** Everything the picture shows at one moment. */
export type Scene = {
  readonly players: PerPlayer<PlayerScene>;
  readonly ball: BallPosition;
  readonly trails: readonly TrailScene[];
  readonly bounceMarks: readonly BounceMarkScene[];
};

/** A serve has the color of the related shot type (docs/design/06-darstellung.md). */
const SHOT_TYPE_OF_SERVE = { power: "power", kick: "topspin", slice: "slice" } as const;

export function trailShotType({ shot }: ShotEvent): ShotType {
  return shot.kind === "serve" ? SHOT_TYPE_OF_SERVE[shot.serveType] : shot.shotType;
}

export function createPointTimeline(point: DisplayedPoint): PointTimeline {
  const { shotEvents } = point;
  let time = 0;
  const [first, ...rest] = shotEvents.map((event, index): TimedShot => {
    const startTime = time + (event.shot.kind === "serve" ? READY_TIME : 0);
    time = startTime + event.flightTime;
    const next = shotEvents[index + 1];
    return {
      event,
      path: ballPath(event),
      startTime,
      endTime: time,
      fadeTime:
        next === undefined ? null : next.shot.kind === "serve" ? READY_TIME : TRAIL_FADE_TIME,
    };
  });
  if (first === undefined) {
    throw new Error("Invalid point: expected at least one shot event.");
  }
  const shots = [first, ...rest] as const;
  return { point, shots, duration: settledAt(shots) };
}

/** When the ball has rolled out, earlier trails are gone and nobody swings any more. */
function settledAt(shots: PointTimeline["shots"]): number {
  return Math.max(
    ...shots.map(({ event, startTime, endTime, fadeTime }) => {
      // A net ball stays where it is.
      const rollOutTime = event.result === "net" ? 0 : ROLL_OUT.duration;
      return Math.max(startTime + SWING.endAt, endTime + (fadeTime ?? rollOutTime));
    }),
  );
}

/** Limits a share to the range from 0 to 1. */
function limitedShare(share: number): number {
  return Math.min(1, Math.max(0, share));
}

/** Place of a player `time` seconds after the shot. */
function movedPosition({ from, to, startTime, endTime }: PlayerMovement, time: number): Coordinate {
  if (time >= endTime) {
    return to;
  }
  return time <= startTime
    ? from
    : pointBetween(from, to, (time - startTime) / (endTime - startTime));
}

function swingAt(shots: readonly TimedShot[], player: PlayerId, time: number): Swing | null {
  // In a fast rally the next swing can start before the last one is over; then it counts.
  const swinging = shots
    .filter(
      ({ event, startTime }) =>
        event.hittingPlayer === player &&
        time >= startTime + SWING.startAt &&
        time < startTime + SWING.endAt,
    )
    .at(-1);
  if (swinging === undefined) {
    return null;
  }
  const { shot } = swinging.event;
  return {
    kind: shot.kind === "serve" ? "serve" : shot.shotSide,
    time: time - swinging.startTime,
  };
}

/** The way flown so far: all points passed and the place of the ball. */
function trailPoints({ path, startTime, event }: TimedShot, time: number): Coordinate[] {
  const share = limitedShare((time - startTime) / event.flightTime);
  const [start, ...others] = path.points;
  const hasBounced = path.bounceShare !== null && share > path.bounceShare;
  const passed = hasBounced ? others.slice(0, 1) : [];
  return [start, ...passed, path.positionAt(share).position];
}

/** Which shots the picture shows as hit and as arrived at `time` seconds. */
export function pointProgressAt({ shots }: PointTimeline, time: number): PointProgress {
  return {
    hitShots: shots.filter(({ startTime }) => startTime <= time).length,
    arrivedShots: shots.filter(({ endTime }) => endTime <= time).length,
  };
}

/** The picture at `time` seconds; before 0 and after the duration it stands still. */
export function sceneAt({ point, shots, duration }: PointTimeline, time: number): Scene {
  const now = Math.min(duration, Math.max(0, time));
  const hit = shots.filter(({ startTime }) => startTime <= now);
  const latest = hit.at(-1);
  const isLastShot = latest === shots.at(-1);
  // Between a fault and the second serve everybody is ready again for the next shot.
  const isReady = latest === undefined || (now >= latest.endTime && !isLastShot);
  const next = shots[hit.length];

  const playerScene = (player: PlayerId): PlayerScene => {
    const movedIn = latest ?? shots[0];
    return {
      position: movedPosition(movedIn.event.movements[player], now - movedIn.startTime),
      courtHalf: point.courtHalves[player],
      handedness: point.handedness[player],
      swing: swingAt(shots, player, now),
    };
  };

  const ballScene = (): BallPosition => {
    if (isReady && next !== undefined) {
      return { position: next.event.contactPoint, height: BALL_HEIGHT.contact };
    }
    const { event, path, startTime, endTime } = latest ?? shots[0];
    return now < endTime
      ? path.positionAt(limitedShare((now - startTime) / event.flightTime))
      : rollOut(event, limitedShare((now - endTime) / ROLL_OUT.duration));
  };

  const fading = hit
    .map((shot) => ({
      shot,
      opacity: shot.fadeTime === null ? 1 : limitedShare(1 - (now - shot.endTime) / shot.fadeTime),
    }))
    .filter(({ opacity }) => opacity > 0);

  return {
    players: { playerA: playerScene("playerA"), playerB: playerScene("playerB") },
    ball: ballScene(),
    trails: fading.map(({ shot, opacity }) => ({
      shotType: trailShotType(shot.event),
      points: trailPoints(shot, now),
      opacity,
    })),
    bounceMarks: fading.flatMap(({ shot: { event, path, startTime }, opacity }) => {
      const { bouncePoint, flightTime } = event;
      const hasBounced =
        path.bounceShare !== null && now >= startTime + flightTime * path.bounceShare;
      return bouncePoint !== null && hasBounced ? [{ position: bouncePoint, opacity }] : [];
    }),
  };
}
