/** Shot events for tests, with simple numbers. */
import type { Coordinate, PlayerMovement, ShotEvent } from "@tennis-manager/engine";

export function standingAt(position: Coordinate): PlayerMovement {
  return { from: position, to: position, startTime: 0, endTime: 0 };
}

export const SERVER_POSITION = { x: 0, y: -120 };
export const RECEIVER_POSITION = { x: 0, y: 130 };

/** Player A hits a serve that bounces after 180 of 240 decimeters and takes 2 s. */
export function serveIn(changes: Partial<ShotEvent> = {}): ShotEvent {
  return {
    kind: "shot",
    hittingPlayer: "playerA",
    shot: { kind: "serve", serveType: "power", serveNumber: 1 },
    contactPoint: SERVER_POSITION,
    ballSpeed: 12,
    flightTime: 2,
    result: "in",
    namedArea: "middleCenter",
    bouncePoint: { x: 0, y: 60 },
    hasBounced: true,
    netSpot: null,
    opponentArrival: {
      optimalHitPoint: { x: 0, y: 120 },
      volleyPoint: null,
      arrivalBand: "comfortable",
    },
    movements: {
      playerA: standingAt(SERVER_POSITION),
      playerB: { from: RECEIVER_POSITION, to: { x: 10, y: 120 }, startTime: 0.5, endTime: 1.5 },
    },
    intermediateValues: null,
    ...changes,
  };
}

/** The ball of `serveIn` as a rally shot that B takes out of the air after 160 decimeters. */
export function volleyed(changes: Partial<ShotEvent> = {}): ShotEvent {
  return serveIn({
    shot: { kind: "rally", shotType: "topspin", shotSide: "forehand" },
    hasBounced: false,
    opponentArrival: {
      optimalHitPoint: { x: 0, y: 120 },
      volleyPoint: { x: 0, y: 40 },
      arrivalBand: "comfortable",
    },
    ...changes,
  });
}

const STANDING = {
  playerA: standingAt(SERVER_POSITION),
  playerB: standingAt(RECEIVER_POSITION),
};

export function serveOut(changes: Partial<ShotEvent> = {}): ShotEvent {
  return serveIn({
    result: "outClose",
    namedArea: "outClose",
    bouncePoint: { x: 0, y: 70 },
    opponentArrival: null,
    movements: STANDING,
    ...changes,
  });
}

export function serveIntoNet(changes: Partial<ShotEvent> = {}): ShotEvent {
  return serveIn({
    result: "net",
    namedArea: "net",
    bouncePoint: null,
    hasBounced: false,
    netSpot: { x: 0, y: 0 },
    opponentArrival: null,
    movements: STANDING,
    ...changes,
  });
}
