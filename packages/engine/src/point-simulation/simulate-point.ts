/**
 * Plays one point from the serve to its end, shot by shot.
 * See docs/design/02-punktsimulation.md ("Schlagauflösung", "Aufschlagablauf", "Punktende").
 */
import type { Balancing, ServeTactics } from "../balancing/balancing";
import {
  bounceResult,
  namedArea,
  OPPONENT_FIELD,
  serviceBox,
  toCourtPoint,
  toPlayerView,
  type Coordinate,
  type CourtHalf,
  type ServiceSide,
  type TargetField,
} from "../court/court";
import { isPlayerId, otherPlayer, type PlayerId } from "../match/match-state";
import { assertValidPlayer, type Player } from "../player/player";
import type { RngStream, RngStreams } from "../rng/rng";
import { arrivalBand, MAX_ARRIVAL_QUALITY, resolveArrival, type Arrival } from "./arrival";
import { flightTime, optimalHitPoint } from "./ball-flight";
import { executeShot, type BallEnd, type ExecutionInput } from "./execution";
import { movementOfRun, movementAfterShot, standingStill } from "./movement";
import { drawNetAttack } from "./net-attack";
import {
  chooseAirShot,
  chooseRallyShot,
  chooseServe,
  type AirShotChoice,
  type AirShotType,
  type RallyShotChoice,
  type ServeChoice,
} from "./shot-choice";
import {
  SECOND_SERVE,
  type HitShot,
  type PointEnding,
  type ServeNumber,
  type ShotEvent,
  type ShotIntermediateValues,
} from "./shot-event";
import { rallySkill, serveSkill } from "./shot-skill";
import { airShotInsteadOf, type Runner } from "./air-shot";

/** Everything a point starts with. */
export type PointSituation = {
  readonly players: { readonly [P in PlayerId]: Player };
  readonly server: PlayerId;
  /** Half on which the server stands. */
  readonly serverHalf: CourtHalf;
  readonly serviceSide: ServiceSide;
  readonly rngStreams: RngStreams;
  /** Adds the intermediate values to every event; the course of the point stays the same. */
  readonly withIntermediateValues?: boolean;
};

/** A played point: who won it and how, all shots in order, and the advanced streams. */
export type SimulatedPoint = {
  readonly winningPlayer: PlayerId;
  readonly pointEnding: PointEnding;
  readonly shotEvents: readonly ShotEvent[];
  /** Shots from the serve that comes into play; a faulty serve does not count. */
  readonly shotCount: number;
  readonly rngStreams: RngStreams;
};

type Positions = { readonly [P in PlayerId]: Coordinate };

/** What stays the same during the whole point. */
type PointContext = Omit<PointSituation, "rngStreams"> & { readonly balancing: Balancing };

/** A chosen shot with everything needed to hit it. */
type PreparedShot = {
  readonly hittingPlayer: PlayerId;
  readonly shot: HitShot;
  readonly choice: RallyShotChoice | ServeChoice | AirShotChoice;
  readonly executionInput: ExecutionInput;
  readonly contactPoint: Coordinate;
  readonly field: TargetField;
};

/** The opponent's race to a ball that landed in the field, and where he plays it. */
type Approach = {
  readonly arrival: Arrival;
  readonly contactPoint: Coordinate;
  /** Seconds until the ball is there. */
  readonly flightTime: number;
  /** `null` if he plays the ball after its bounce. */
  readonly airShotType: AirShotType | null;
};

/** The situation after a shot. `approach` is `null` if the ball did not land in the field. */
type ShotOutcome = {
  readonly event: ShotEvent;
  readonly approach: Approach | null;
  readonly rngStreams: RngStreams;
};

/** A shot after which the point goes on, unless the opponent misses the ball. */
type LandedShot = ShotOutcome & { readonly approach: Approach };

/** The part of a shot event that depends on where the ball ended up. */
type BallPath = Pick<
  ShotEvent,
  | "bouncePoint"
  | "flightTime"
  | "hasBounced"
  | "movements"
  | "namedArea"
  | "netSpot"
  | "opponentArrival"
  | "result"
>;

function halfOf(player: PlayerId, { server, serverHalf }: PointContext): CourtHalf {
  if (player === server) {
    return serverHalf;
  }
  return serverHalf === "lower" ? "upper" : "lower";
}

/** Server and receiver stand diagonally: each on the same side in his own view. */
function startingPositions(context: PointContext): Positions {
  const { server, serviceSide, balancing } = context;
  const positionOf = (player: PlayerId): Coordinate => {
    const { distanceFromCenter, distanceFromNet } =
      balancing.positions[player === server ? "server" : "receiver"];
    const x = serviceSide === "deuce" ? distanceFromCenter : -distanceFromCenter;
    return toCourtPoint(toPlayerView({ x, y: -distanceFromNet }, halfOf(player, context)));
  };
  return { playerA: positionOf("playerA"), playerB: positionOf("playerB") };
}

/** The opponent runs to a ball in the field while the hitting player recovers or attacks. */
function moveBoth(
  prepared: PreparedShot,
  { arrival, flightTime: time }: Approach,
  positions: Positions,
  rngStream: RngStream,
  context: PointContext,
): {
  readonly movements: ShotEvent["movements"];
  readonly rngStream: RngStream;
} {
  const { hittingPlayer, shot, executionInput } = prepared;
  const { players, balancing } = context;
  const opponent = otherPlayer(hittingPlayer);
  const run = movementOfRun({
    from: positions[opponent],
    to: arrival.endPosition,
    startTime: arrival.reactionTime,
    distance: arrival.distanceCovered,
    speed: arrival.runningSpeed,
    flightTime: time,
  });
  // After a serve he always recovers: serve and volley follows with M6 (issue #106).
  const decision =
    shot.kind === "serve"
      ? { isNetAttack: false, rngStream }
      : drawNetAttack(
          {
            netAttackPercentage: balancing.defaultTactics.rally.netAttackPercentage,
            arrivalQuality: executionInput.arrivalQuality,
            distanceFromNet: Math.abs(positions[hittingPlayer].y),
          },
          rngStream,
          balancing,
        );
  const ownWay = movementAfterShot(
    {
      player: players[hittingPlayer],
      courtHalf: halfOf(hittingPlayer, context),
      position: positions[hittingPlayer],
      ownShot: shot.kind,
      isNetAttack: decision.isNetAttack,
      timeUntilOpponentHits: time,
    },
    balancing,
  );
  return {
    movements:
      hittingPlayer === "playerA"
        ? { playerA: ownWay, playerB: run }
        : { playerA: run, playerB: ownWay },
    rngStream: decision.rngStream,
  };
}

/** Follows the ball into the net, out, or to the opponent. */
function followBall(
  prepared: PreparedShot,
  ballEnd: BallEnd,
  ballSpeed: number,
  positions: Positions,
  rngStream: RngStream,
  context: PointContext,
): Pick<ShotOutcome, "approach"> & { readonly path: BallPath; readonly rngStream: RngStream } {
  const { hittingPlayer, shot, contactPoint, field } = prepared;
  const { balancing } = context;
  const flightKind = shot.kind === "serve" ? "serve" : shot.shotType;
  const timeTo = (end: Coordinate): number =>
    flightTime(contactPoint, end, ballSpeed, flightKind, balancing);
  // Both players stay where they are if there is nothing to reach.
  const unplayed = {
    opponentArrival: null,
    movements: {
      playerA: standingStill(positions.playerA),
      playerB: standingStill(positions.playerB),
    },
  };

  if (ballEnd.kind === "net") {
    const { netSpot } = ballEnd;
    return {
      path: {
        ...unplayed,
        result: "net",
        namedArea: "net",
        bouncePoint: null,
        hasBounced: false,
        netSpot,
        flightTime: timeTo(netSpot),
      },
      approach: null,
      rngStream,
    };
  }

  const { bouncePoint } = ballEnd;
  const hitterHalf = halfOf(hittingPlayer, context);
  const landing = {
    result: bounceResult(bouncePoint, hitterHalf, field),
    namedArea: namedArea(bouncePoint, hitterHalf, field),
    bouncePoint,
    netSpot: null,
  };
  if (landing.result !== "in" && landing.result !== "lineBall") {
    const path = {
      ...landing,
      ...unplayed,
      hasBounced: true,
      flightTime: timeTo(bouncePoint),
    };
    return { path, approach: null, rngStream };
  }

  const hitPoint = optimalHitPoint(contactPoint, bouncePoint, flightKind, balancing);
  const opponent = otherPlayer(hittingPlayer);
  const runner: Runner = {
    player: context.players[opponent],
    courtHalf: halfOf(opponent, context),
    position: positions[opponent],
  };
  const timeAfterBounce = timeTo(hitPoint);
  const afterBounce = resolveArrival(
    { ...runner, contactPoint: hitPoint, flightTime: timeAfterBounce },
    balancing,
  );
  // By the rules of tennis a serve has to bounce, so the return never comes out of the air.
  const airShot =
    shot.kind === "serve"
      ? null
      : airShotInsteadOf(
          afterBounce,
          { shotType: shot.shotType, start: contactPoint, bouncePoint, ballSpeed },
          runner,
          balancing,
        );
  const approach: Approach = {
    arrival: airShot?.arrival ?? afterBounce,
    contactPoint: airShot?.volleyPoint ?? hitPoint,
    flightTime: airShot?.flightTime ?? timeAfterBounce,
    airShotType: airShot === null ? null : flightKind === "lob" ? "smash" : "volley",
  };
  const { movements, rngStream: nextStream } = moveBoth(
    prepared,
    approach,
    positions,
    rngStream,
    context,
  );
  return {
    approach,
    rngStream: nextStream,
    path: {
      ...landing,
      hasBounced: approach.airShotType === null,
      flightTime: approach.flightTime,
      opponentArrival: {
        optimalHitPoint: hitPoint,
        volleyPoint: airShot?.volleyPoint ?? null,
        arrivalBand: arrivalBand(approach.arrival.arrivalQuality, balancing),
      },
      movements,
    },
  };
}

/** Hits a prepared shot and turns everything that follows into its event. */
function resolveShot(
  prepared: PreparedShot,
  positions: Positions,
  rngStreams: RngStreams,
  context: PointContext,
): ShotOutcome {
  const { hittingPlayer, shot, choice, executionInput, contactPoint } = prepared;
  const execution = executeShot(
    {
      ...executionInput,
      hitterHalf: halfOf(hittingPlayer, context),
      start: contactPoint,
      targetPoint: choice.targetPoint,
    },
    { ...rngStreams, pointSimulation: choice.rngStream },
    context.balancing,
  );
  const { ballEnd, model } = execution;
  const ballSpeed = model.ballSpeed.result;
  const followed = followBall(
    prepared,
    ballEnd,
    ballSpeed,
    positions,
    execution.rngStreams.pointSimulation,
    context,
  );
  const intermediateValues: ShotIntermediateValues = {
    shotChoice: "valuesPerShotType" in choice ? choice.valuesPerShotType : null,
    targetChoice: {
      lineMargin: choice.lineMargin,
      targetPoint: choice.targetPoint,
      targetSide: choice.targetSide,
      targetSideProbabilities: choice.targetSideProbabilities,
    },
    execution: model,
    opponentArrival: followed.approach?.arrival ?? null,
  };
  return {
    event: {
      kind: "shot",
      hittingPlayer,
      shot,
      contactPoint,
      ballSpeed,
      ...followed.path,
      intermediateValues: context.withIntermediateValues === true ? intermediateValues : null,
    },
    approach: followed.approach,
    rngStreams: { ...execution.rngStreams, pointSimulation: followed.rngStream },
  };
}

function hasLanded(outcome: ShotOutcome): outcome is LandedShot {
  return outcome.approach !== null;
}

function prepareServe(
  serveNumber: ServeNumber,
  tactics: ServeTactics,
  position: Coordinate,
  rngStreams: RngStreams,
  context: PointContext,
): PreparedShot {
  const { players, server, serverHalf, serviceSide, balancing } = context;
  const choice = chooseServe(
    {
      courtHalf: serverHalf,
      serviceSide,
      receiverHandedness: players[otherPlayer(server)].innate.handedness,
      tactics,
    },
    rngStreams.pointSimulation,
    balancing,
  );
  return {
    hittingPlayer: server,
    shot: { kind: "serve", serveType: choice.serveType, serveNumber },
    choice,
    executionInput: {
      skill: serveSkill(players[server], choice.serveType, balancing),
      risk: tactics.risk,
      arrivalQuality: MAX_ARRIVAL_QUALITY,
      ballSpeedSpan: balancing.ballSpeed.serve[choice.serveType],
      lowestSpeedShare: 1,
    },
    contactPoint: position,
    field: serviceBox(serviceSide),
  };
}

/** The opponent of the previous shot has reached the ball and plays it back. */
function prepareRallyShot(
  previous: LandedShot,
  isReturn: boolean,
  context: PointContext,
): PreparedShot {
  const { players, balancing } = context;
  const opponent = previous.event.hittingPlayer;
  const hittingPlayer = otherPlayer(opponent);
  const player = players[hittingPlayer];
  const { arrival, contactPoint, airShotType } = previous.approach;
  const { shotSide, arrivalQuality } = arrival;
  const { rally, return: returnTactics } = balancing.defaultTactics;
  const risk = isReturn ? returnTactics.risk : rally.risk;
  const situation = {
    courtHalf: halfOf(hittingPlayer, context),
    arrivalQuality,
    opponentHandedness: players[opponent].innate.handedness,
    opponentPosition: previous.event.movements[opponent].to,
    tactics: { ...rally, risk },
  };
  const { pointSimulation } = previous.rngStreams;
  const choice =
    airShotType === null
      ? chooseRallyShot({ ...situation, player, shotSide }, pointSimulation, balancing)
      : chooseAirShot(airShotType, situation, pointSimulation, balancing);
  return {
    hittingPlayer,
    shot: { kind: "rally", shotType: choice.shotType, shotSide },
    choice,
    executionInput: {
      skill: rallySkill(player, shotSide, choice.shotType, balancing),
      risk,
      arrivalQuality,
      ballSpeedSpan: balancing.ballSpeed.rally[choice.shotType],
      lowestSpeedShare: balancing.ballSpeed.speedShare.atArrivalQuality0[choice.shotType],
    },
    contactPoint,
    field: OPPONENT_FIELD,
  };
}

/**
 * Plays one point. Throws on an invalid player or server, and if the rally reaches the
 * highest number of shots without an end: then the balancing values are wrong (ADR 0015).
 */
export function simulatePoint(situation: PointSituation, balancing: Balancing): SimulatedPoint {
  const { players, server, rngStreams } = situation;
  if (!isPlayerId(server)) {
    throw new Error(`Invalid server ${String(server)}: expected a known player.`);
  }
  assertValidPlayer(players.playerA);
  assertValidPlayer(players.playerB);
  const context: PointContext = { ...situation, balancing };
  const start = startingPositions(context);
  const { firstServe, secondServe } = balancing.defaultTactics;
  const serve = (
    serveNumber: ServeNumber,
    tactics: ServeTactics,
    streams: RngStreams,
  ): ShotOutcome =>
    resolveShot(
      prepareServe(serveNumber, tactics, start[server], streams, context),
      start,
      streams,
      context,
    );

  let last = serve(1, firstServe, rngStreams);
  const shotEvents: ShotEvent[] = [last.event];
  const endWith = (
    winningPlayer: PlayerId,
    pointEnding: PointEnding,
    shotCount: number,
  ): SimulatedPoint => ({
    winningPlayer,
    pointEnding,
    shotEvents,
    shotCount,
    rngStreams: last.rngStreams,
  });
  if (!hasLanded(last)) {
    last = serve(SECOND_SERVE, secondServe, last.rngStreams);
    shotEvents.push(last.event);
  }
  if (!hasLanded(last)) {
    return endWith(otherPlayer(server), "doubleFault", 0);
  }

  // The serve in the box is shot 1; a fault before it does not count (issue #149).
  let landed: LandedShot = last;
  for (let shotCount = 1; shotCount <= balancing.maxShotsPerPoint; shotCount += 1) {
    const isServe = shotCount === 1;
    const { hittingPlayer } = landed.event;
    const { arrivalQuality } = landed.approach.arrival;
    if (arrivalQuality === 0) {
      return endWith(hittingPlayer, isServe ? "ace" : "winner", shotCount);
    }
    if (shotCount === balancing.maxShotsPerPoint) {
      break;
    }
    const prepared = prepareRallyShot(landed, isServe, context);
    const { playerA, playerB } = landed.event.movements;
    const positions = { playerA: playerA.to, playerB: playerB.to };
    last = resolveShot(prepared, positions, landed.rngStreams, context);
    shotEvents.push(last.event);
    if (!hasLanded(last)) {
      // The kind of error depends on how the player had reached the ball he then missed.
      const isUnforced = arrivalBand(arrivalQuality, balancing) === "comfortable";
      // The missed ball counts as a shot too.
      return endWith(hittingPlayer, isUnforced ? "unforcedError" : "forcedError", shotCount + 1);
    }
    landed = last;
  }
  throw new Error(
    `The rally did not end within ${String(balancing.maxShotsPerPoint)} shots; ` +
      "expected an earlier end, so the balancing values must be wrong.",
  );
}
