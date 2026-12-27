import { describe, expect, it } from "vitest";
import type { Balancing } from "../balancing/balancing";
import { TEST_BALANCING } from "../balancing/test-balancing";
import { toCourtPoint, toPlayerView, type Coordinate } from "../court/court";
import { createTestPlayer } from "../player/test-player";
import { createRngStreams, nextFloat } from "../rng/rng";
import { resolveArrival } from "./arrival";
import { flightTime } from "./ball-flight";
import { executionModel } from "./execution";
import { movementAfterShot, type PlayerMovement } from "./movement";
import { netAttackProbability } from "./net-attack";
import type { ShotEvent } from "./shot-event";
import { rallySkill, serveSkill } from "./shot-skill";
import { simulatePoint, type PointSituation, type SimulatedPoint } from "./simulate-point";
import { filterShotTypes } from "./situation-filter";
import { rallyTarget, serveTarget, targetSideProbabilities } from "./target-choice";

const PLAYERS = { playerA: createTestPlayer(), playerB: createTestPlayer() };

function situationWith(seed: number, changes: Partial<PointSituation> = {}): PointSituation {
  return {
    players: PLAYERS,
    server: "playerA",
    serverHalf: "lower",
    serviceSide: "deuce",
    rngStreams: createRngStreams(seed),
    ...changes,
  };
}

function play(seed: number, balancing: Balancing = TEST_BALANCING): SimulatedPoint {
  return simulatePoint(situationWith(seed), balancing);
}

const SEEDS = Array.from({ length: 300 }, (_, seed) => seed);

// Variants of the test values that force a certain course.
const SURE_NET = { ...TEST_BALANCING.net, probability: { atLowest: 1, atHighest: 1 } };
const NO_NET = { ...TEST_BALANCING.net, probability: { atLowest: 0, atHighest: 0 } };
const NO_SCATTER = { ...TEST_BALANCING.scatter, deviation: { atLowest: 0, atHighest: 0 } };
const NO_SURCHARGE = {
  ...TEST_BALANCING.poorArrival,
  maxScatterFactor: 1,
  maxNetProbabilityIncrease: 0,
};
/** Every ball lands exactly on its target, so nobody makes an error. */
const FLAWLESS: Balancing = {
  ...TEST_BALANCING,
  net: NO_NET,
  scatter: NO_SCATTER,
  poorArrival: NO_SURCHARGE,
};
const withRunning = (balancing: Balancing, speed: number): Balancing => ({
  ...balancing,
  movement: {
    ...balancing.movement,
    runningSpeed: { atLowest: speed, atHighest: speed },
    reactionTime: { atLowest: 0, atHighest: 0 },
  },
});

function standingAt(position: Coordinate): PlayerMovement {
  return { from: position, to: position, startTime: 0, endTime: 0 };
}

function isIn(event: ShotEvent): boolean {
  return event.result === "in" || event.result === "lineBall";
}

describe("simulatePoint: point endings", () => {
  it("is a double fault if both serves end in the net", () => {
    const point = play(1, { ...TEST_BALANCING, net: SURE_NET });
    expect(point).toMatchObject({
      winningPlayer: "playerB",
      pointEnding: "doubleFault",
      shotCount: 0,
    });
    expect(point.shotEvents.map(({ shot }) => shot)).toMatchObject([
      { kind: "serve", serveNumber: 1 },
      { kind: "serve", serveNumber: 2 },
    ]);
  });

  it("is an ace if the receiver does not reach the serve", () => {
    const point = play(1, withRunning(FLAWLESS, 0.01));
    expect(point).toMatchObject({ winningPlayer: "playerA", pointEnding: "ace", shotCount: 1 });
    expect(point.shotEvents).toHaveLength(1);
    expect(point.shotEvents[0]?.opponentArrival?.arrivalBand).toBe("missed");
  });

  it("matches the last shots of the point for all endings", () => {
    const endings = new Set<string>();
    for (const seed of SEEDS) {
      const { shotEvents, pointEnding, winningPlayer } = play(seed);
      const last = shotEvents.at(-1);
      const reachedBefore = shotEvents.at(-2)?.opponentArrival?.arrivalBand;
      endings.add(pointEnding);
      switch (pointEnding) {
        case "ace":
          expect(last?.shot.kind).toBe("serve");
          expect(last?.opponentArrival?.arrivalBand).toBe("missed");
          expect(last?.hittingPlayer).toBe(winningPlayer);
          break;
        case "winner":
          expect(last?.shot.kind).toBe("rally");
          expect(last?.opponentArrival?.arrivalBand).toBe("missed");
          expect(last?.hittingPlayer).toBe(winningPlayer);
          break;
        case "unforcedError":
          expect(last && isIn(last)).toBe(false);
          expect(last?.hittingPlayer).not.toBe(winningPlayer);
          expect(reachedBefore).toBe("comfortable");
          break;
        case "forcedError":
          expect(last && isIn(last)).toBe(false);
          expect(last?.hittingPlayer).not.toBe(winningPlayer);
          expect(["underPressure", "barely"]).toContain(reachedBefore);
          break;
        case "doubleFault":
          expect(shotEvents).toHaveLength(2);
          expect(shotEvents.some(isIn)).toBe(false);
          expect(winningPlayer).toBe("playerB");
          break;
      }
    }
    expect([...endings].sort()).toEqual([
      "ace",
      "doubleFault",
      "forcedError",
      "unforcedError",
      "winner",
    ]);
  });
});

describe("simulatePoint: shot count", () => {
  it("counts from the serve that comes into play, including the last error", () => {
    const seen = new Set<string>();
    for (const seed of SEEDS) {
      const { shotEvents, pointEnding, shotCount } = play(seed);
      const first = shotEvents[0];
      const firstServeIsIn = first !== undefined && isIn(first);
      if (pointEnding === "doubleFault") {
        expect(shotCount).toBe(0);
        continue;
      }
      expect(shotCount).toBe(firstServeIsIn ? shotEvents.length : shotEvents.length - 1);
      seen.add(`${pointEnding} after the ${firstServeIsIn ? "1st" : "2nd"} serve`);
    }
    for (const ending of ["winner", "forcedError", "unforcedError"]) {
      expect(seen).toContain(`${ending} after the 1st serve`);
      expect(seen).toContain(`${ending} after the 2nd serve`);
    }
  });
});

describe("simulatePoint: course", () => {
  it("serves a second time after a fault only, from the same position", () => {
    let secondServes = 0;
    for (const seed of SEEDS) {
      const [first, second] = play(seed).shotEvents;
      expect(first?.shot).toMatchObject({ kind: "serve", serveNumber: 1 });
      const isSecondServe = second?.shot.kind === "serve";
      expect(isSecondServe).toBe(first !== undefined && !isIn(first));
      if (second?.shot.kind === "serve") {
        secondServes += 1;
        expect(second.shot.serveNumber).toBe(2);
        // The mix of the second serve has no power serve.
        expect(second.shot.serveType).not.toBe("power");
        expect(second.contactPoint).toEqual(first?.contactPoint);
      }
    }
    expect(secondServes).toBeGreaterThan(0);
  });

  it("starts every shot where the previous ball was met, by turns", () => {
    for (const seed of SEEDS) {
      const { shotEvents } = play(seed);
      shotEvents.forEach((event, i) => {
        const previous = shotEvents[i - 1];
        if (previous === undefined || event.shot.kind === "serve") {
          return;
        }
        expect(event.hittingPlayer).not.toBe(previous.hittingPlayer);
        expect(event.contactPoint).toEqual(previous.opponentArrival?.optimalHitPoint);
      });
    }
  });

  it("fills the event fields that belong to the result", () => {
    const results = new Set<string>();
    for (const seed of SEEDS) {
      for (const event of play(seed).shotEvents) {
        results.add(event.result);
        const { result } = event;
        expect(event.flightTime).toBeGreaterThan(0);
        expect(event.netSpot === null).toBe(result !== "net");
        expect(event.bouncePoint === null).toBe(result === "net");
        expect(event.hasBounced).toBe(result !== "net");
        expect(event.opponentArrival === null).toBe(!isIn(event));
        if (!isIn(event)) {
          expect(event.namedArea).toBe(result);
        } else {
          expect(event.namedArea).toMatch(/^(short|middle|deep)(Left|Center|Right)$/);
        }
      }
    }
    expect([...results].sort()).toEqual(["in", "lineBall", "net", "outClose", "outFar"]);
  });

  it("leaves both players where they are if the ball does not come", () => {
    const [first, second] = play(1, { ...TEST_BALANCING, net: SURE_NET }).shotEvents;
    // Return position on the deuce side of the upper half.
    for (const event of [first, second]) {
      expect(event?.movements).toEqual({
        playerA: standingAt({ x: 5, y: -119 }),
        playerB: standingAt({ x: -28, y: 130 }),
      });
    }
    expect(first?.netSpot?.y).toBe(0);
  });

  it("tells the ways of both players without gaps and within the flight time", () => {
    const [server, receiver] = [
      { x: 5, y: -119 },
      { x: -28, y: 130 },
    ];
    for (const seed of SEEDS) {
      let positions = { playerA: server, playerB: receiver };
      for (const { movements, flightTime: time, hittingPlayer, ...event } of play(seed)
        .shotEvents) {
        for (const player of ["playerA", "playerB"] as const) {
          const { from, to, startTime, endTime } = movements[player];
          expect(from).toEqual(positions[player]);
          expect(startTime).toBeGreaterThanOrEqual(0);
          expect(endTime).toBeGreaterThanOrEqual(startTime);
          expect(endTime).toBeLessThanOrEqual(time);
          if (event.opponentArrival === null) {
            expect(to).toEqual(from);
          }
        }
        // A player who misses the ball ran until it arrived.
        if (event.opponentArrival?.arrivalBand === "missed") {
          const loser = movements[hittingPlayer === "playerA" ? "playerB" : "playerA"];
          expect(loser.endTime).toBeCloseTo(time, 10);
        }
        positions = { playerA: movements.playerA.to, playerB: movements.playerB.to };
      }
    }
  });

  it.each([
    ["lower", "deuce", { x: 5, y: -119 }, { x: -28, y: 130 }],
    ["lower", "advantage", { x: -5, y: -119 }, { x: 28, y: 130 }],
    ["upper", "deuce", { x: -5, y: 119 }, { x: 28, y: -130 }],
    ["upper", "advantage", { x: 5, y: 119 }, { x: -28, y: -130 }],
  ] as const)(
    "serves from the %s half on the %s side diagonally into the box",
    (serverHalf, serviceSide, server, receiver) => {
      const situation = situationWith(1, { serverHalf, serviceSide });
      const fault = simulatePoint(situation, { ...TEST_BALANCING, net: SURE_NET }).shotEvents[0];
      expect(fault?.contactPoint).toEqual(server);
      expect(fault?.movements.playerB.to).toEqual(receiver);

      const serve = simulatePoint(situation, FLAWLESS).shotEvents[0];
      expect(serve?.result).toBe("in");
      expect(Math.sign(serve?.bouncePoint?.x ?? 0)).toBe(-Math.sign(server.x));
      expect(Math.sign(serve?.bouncePoint?.y ?? 0)).toBe(-Math.sign(server.y));
    },
  );

  it("plays the same point when both players swap roles or the court is turned", () => {
    const swap = { playerA: "playerB", playerB: "playerA" } as const;
    for (const seed of SEEDS.slice(0, 50)) {
      const point = play(seed);
      const swapped = simulatePoint(situationWith(seed, { server: "playerB" }), TEST_BALANCING);
      expect(swapped.pointEnding).toBe(point.pointEnding);
      expect(swapped.winningPlayer).toBe(swap[point.winningPlayer]);
      expect(swapped.shotEvents.map((event) => event.bouncePoint)).toEqual(
        point.shotEvents.map((event) => event.bouncePoint),
      );
      const turned = simulatePoint(situationWith(seed, { serverHalf: "upper" }), TEST_BALANCING);
      expect(turned.shotEvents.map((event) => event.namedArea)).toEqual(
        point.shotEvents.map((event) => event.namedArea),
      );
    }
  });

  it("uses the attributes of the player who acts", () => {
    // B races for the serve of A, so only the attributes of B matter for its arrival.
    const weak = createTestPlayer({ physical: { quickness: 1 }, innate: { gameIntelligence: 1 } });
    const quality = (players: PointSituation["players"]): number => {
      const situation = situationWith(3, { players, withIntermediateValues: true });
      const [serve] = simulatePoint(situation, FLAWLESS).shotEvents;
      return serve?.intermediateValues?.opponentArrival?.arrivalQuality ?? NaN;
    };
    expect(quality({ playerA: createTestPlayer(), playerB: weak })).toBeLessThan(quality(PLAYERS));
    expect(quality({ playerA: weak, playerB: createTestPlayer() })).toBe(quality(PLAYERS));
  });

  it("plays only the return with the risk of the return", () => {
    const { defaultTactics } = TEST_BALANCING;
    const balancing: Balancing = {
      ...TEST_BALANCING,
      defaultTactics: { ...defaultTactics, return: { risk: "aggressive" } },
    };
    let laterShots = 0;
    for (const seed of SEEDS) {
      const situation = situationWith(seed, { withIntermediateValues: true });
      const rally = simulatePoint(situation, balancing).shotEvents.filter(
        ({ shot }) => shot.kind === "rally",
      );
      rally.forEach((event, i) => {
        // Line margins of aggressive and medium risk.
        expect(event.intermediateValues?.targetChoice.lineMargin).toBe(i === 0 ? 5 : 12);
      });
      laterShots += Math.max(0, rally.length - 1);
    }
    expect(laterShots).toBeGreaterThan(0);
  });
});

/** Differ in everything that the calculation distinguishes. */
const DIFFERENT_PLAYERS: PointSituation["players"] = {
  playerA: createTestPlayer({
    technical: { forehand: 90, backhand: 30, powerServe: 95, sliceServe: 85, kickServe: 75 },
    physical: { quickness: 30 },
    innate: { handedness: "left", height: 205, gameIntelligence: 20 },
  }),
  playerB: createTestPlayer({
    technical: { forehand: 40, backhand: 80, powerServe: 20, sliceServe: 30, kickServe: 40 },
    physical: { quickness: 90 },
    innate: { handedness: "right", height: 170, gameIntelligence: 85 },
  }),
};

describe("simulatePoint: calculation of every shot", () => {
  const B: Balancing = {
    ...TEST_BALANCING,
    defaultTactics: { ...TEST_BALANCING.defaultTactics, return: { risk: "aggressive" } },
  };

  // Recalculates each event from the events before it, with the players by role. This
  // detects a mixed-up player, position, court half or risk.
  it.each([
    ["playerA", "lower"],
    ["playerA", "upper"],
    ["playerB", "lower"],
    ["playerB", "upper"],
  ] as const)("follows from the events before it, with %s serving from the %s half", (...start) => {
    const [server, serverHalf] = start;
    const receiverHalf = serverHalf === "lower" ? "upper" : "lower";
    let rallyShots = 0;
    for (const seed of SEEDS.slice(0, 100)) {
      const { shotEvents } = simulatePoint(
        situationWith(seed, {
          players: DIFFERENT_PLAYERS,
          server,
          serverHalf,
          withIntermediateValues: true,
        }),
        B,
      );
      let previous: ShotEvent | undefined;
      // Where the player who hit the previous ball has got to since then.
      let recovery: PlayerMovement | undefined;
      for (const event of shotEvents) {
        const { hittingPlayer, shot, contactPoint, intermediateValues: values } = event;
        const isServer = hittingPlayer === server;
        const player = DIFFERENT_PLAYERS[hittingPlayer];
        const opponent = DIFFERENT_PLAYERS[hittingPlayer === "playerA" ? "playerB" : "playerA"];
        const hitterHalf = isServer ? serverHalf : receiverHalf;
        const opponentHalf = isServer ? receiverHalf : serverHalf;
        if (values === null) {
          throw new Error("Expected intermediate values.");
        }
        let ownPosition = contactPoint;
        let opponentPosition = toCourtPoint(toPlayerView({ x: 28, y: -130 }, opponentHalf));

        if (shot.kind === "serve") {
          const { risk } =
            shot.serveNumber === 1 ? B.defaultTactics.firstServe : B.defaultTactics.secondServe;
          expect(values.execution).toEqual(
            executionModel(
              {
                skill: serveSkill(player, shot.serveType, B),
                risk,
                arrivalQuality: 100,
                ballSpeedSpan: B.ballSpeed.serve[shot.serveType],
              },
              B,
            ),
          );
          const { lineMargin, targetPoint, targetSide } = values.targetChoice;
          expect({ lineMargin, targetPoint }).toEqual(
            serveTarget(
              {
                risk,
                serviceSide: "deuce",
                targetSide,
                serverHalf,
                receiverHandedness: opponent.innate.handedness,
              },
              B,
            ),
          );
        } else {
          rallyShots += 1;
          const arrival = previous?.intermediateValues?.opponentArrival;
          if (!previous || !arrival || !recovery) {
            throw new Error("Expected an arrival before a rally shot.");
          }
          ownPosition = previous.movements[hittingPlayer].to;
          opponentPosition = recovery.to;
          const { shotSide, arrivalQuality } = arrival;
          const { rally, return: returnTactics } = B.defaultTactics;
          const risk = previous.shot.kind === "serve" ? returnTactics.risk : rally.risk;
          expect(shot.shotSide).toBe(shotSide);
          expect(values.execution).toEqual(
            executionModel(
              {
                skill: rallySkill(player, shotSide, shot.shotType, B),
                risk,
                arrivalQuality,
                ballSpeedSpan: B.ballSpeed.rally[shot.shotType],
              },
              B,
            ),
          );
          expect(values.shotChoice).toEqual(
            filterShotTypes(
              {
                player,
                shotSide,
                arrivalQuality,
                opponentDistanceFromNet: Math.abs(opponentPosition.y),
                shotMix: rally.shotMix,
              },
              B,
            ),
          );
          const opponentHandedness = opponent.innate.handedness;
          const { lineMargin, targetPoint, targetSide } = values.targetChoice;
          expect(values.targetChoice.targetSideProbabilities).toEqual(
            targetSideProbabilities(
              {
                targetSideMix: rally.targetSide,
                opponentHalf,
                opponentHandedness,
                opponentPosition,
              },
              B,
            ),
          );
          expect({ lineMargin, targetPoint }).toEqual(
            rallyTarget(
              {
                shotType: shot.shotType,
                risk,
                arrivalQuality,
                targetSide,
                hitterHalf,
                opponentHandedness,
              },
              B,
            ),
          );
        }

        const kind = shot.kind === "serve" ? "serve" : shot.shotType;
        const ballEnd =
          event.opponentArrival?.optimalHitPoint ?? event.bouncePoint ?? event.netSpot;
        if (ballEnd === null) {
          throw new Error("Expected an end of the ball.");
        }
        expect(event.flightTime).toBe(flightTime(contactPoint, ballEnd, event.ballSpeed, kind, B));
        if (event.opponentArrival === null) {
          expect(event.movements).toEqual({
            playerA: standingAt(hittingPlayer === "playerA" ? ownPosition : opponentPosition),
            playerB: standingAt(hittingPlayer === "playerA" ? opponentPosition : ownPosition),
          });
        } else {
          expect(values.opponentArrival).toEqual(
            resolveArrival(
              {
                player: opponent,
                courtHalf: opponentHalf,
                position: opponentPosition,
                optimalHitPoint: ballEnd,
                flightTime: event.flightTime,
              },
              B,
            ),
          );
        }
        const wayWith = (isNetAttack: boolean): PlayerMovement =>
          movementAfterShot(
            {
              player,
              courtHalf: hitterHalf,
              position: ownPosition,
              ownShot: shot.kind,
              isNetAttack,
              timeUntilOpponentHits: event.flightTime,
            },
            B,
          );
        recovery = event.movements[hittingPlayer];
        if (event.opponentArrival !== null) {
          // Which of the two ways he takes is drawn; after a serve there is only one.
          const ways = shot.kind === "serve" ? [wayWith(false)] : [wayWith(false), wayWith(true)];
          expect(ways).toContainEqual(recovery);
        }
        previous = event;
      }
    }
    expect(rallyShots).toBeGreaterThan(100);
  });

  it("draws the second serve anew", () => {
    // With the same tactics for both serves, reused random numbers would repeat the fault.
    const { firstServe } = TEST_BALANCING.defaultTactics;
    const balancing: Balancing = {
      ...TEST_BALANCING,
      defaultTactics: { ...TEST_BALANCING.defaultTactics, secondServe: firstServe },
    };
    const landedSecondServes = SEEDS.filter((seed) => {
      const second = play(seed, balancing).shotEvents[1];
      return second?.shot.kind === "serve" && isIn(second);
    });
    expect(landedSecondServes.length).toBeGreaterThan(0);
  });
});

describe("simulatePoint: net attack", () => {
  /** Certain after every rally shot, or impossible wherever the player stands. */
  const withNetAttack = (balancing: Balancing, isCertain: boolean): Balancing => ({
    ...balancing,
    netAttack: {
      ...balancing.netAttack,
      closeness: isCertain ? { from: 1000, to: 999 } : { from: 1, to: 0 },
    },
    defaultTactics: {
      ...balancing.defaultTactics,
      rally: { ...balancing.defaultTactics.rally, netAttackPercentage: 0 },
    },
  });
  const depthsAfter = (event: ShotEvent): readonly [from: number, to: number] => {
    const { from, to } = event.movements[event.hittingPlayer];
    return [Math.abs(from.y), Math.abs(to.y)];
  };

  it("runs forward after every rally shot, but never after a serve", () => {
    // Without a follow-through a server who attacks would leave the baseline at once.
    const { movement } = FLAWLESS;
    const balancing = withNetAttack(
      {
        ...FLAWLESS,
        movement: { ...movement, followThrough: { ...movement.followThrough, serve: 0 } },
      },
      true,
    );
    let forward = 0;
    for (const seed of SEEDS) {
      const { shotEvents } = play(seed, balancing);
      for (const event of shotEvents) {
        const [from, to] = depthsAfter(event);
        if (event.shot.kind === "serve") {
          expect(to).toBe(119);
        } else if (from > 30) {
          expect(to).toBeLessThanOrEqual(from);
          // In front of the baseline a recovery would lead backwards.
          forward += to < Math.min(from, 119) ? 1 : 0;
        }
      }
    }
    expect(forward).toBeGreaterThan(100);
  });

  it("stays at the baseline without net attacks", () => {
    for (const seed of SEEDS) {
      for (const event of play(seed, withNetAttack(TEST_BALANCING, false)).shotEvents) {
        const [from, to] = depthsAfter(event);
        expect(to).toBeGreaterThanOrEqual(Math.min(from, 119));
      }
    }
  });

  it("uses frequency, arrival quality and position of the player who hits", () => {
    // Steps instead of curves make every decision certain: he attacks if he reached his ball
    // with more than 75, or if he stands less than 135 dm from the net. With
    // a long reach many players stand far from their ball, so a mix-up of both would show.
    const balancing: Balancing = {
      ...TEST_BALANCING,
      arrival: { ...TEST_BALANCING.arrival, missedDeviationCm: 300 },
      netAttack: {
        arrivalQualityCurve: { center: 75, width: 0.0001 },
        closeness: { from: 135, to: 134.999 },
      },
      defaultTactics: {
        ...TEST_BALANCING.defaultTactics,
        rally: { ...TEST_BALANCING.defaultTactics.rally, netAttackPercentage: 100 },
      },
    };
    const seen = { byQuality: 0, byPosition: 0, recovery: 0 };
    for (const seed of SEEDS) {
      const situation = situationWith(seed, { withIntermediateValues: true });
      const { shotEvents } = simulatePoint(situation, balancing);
      shotEvents.forEach((event, i) => {
        const arrival = shotEvents[i - 1]?.intermediateValues?.opponentArrival;
        if (event.shot.kind === "serve" || !arrival || event.opponentArrival === null) {
          return;
        }
        const { from } = event.movements[event.hittingPlayer];
        const isWellReached = arrival.arrivalQuality > 75;
        const isNetAttack = isWellReached || Math.abs(from.y) < 135;
        seen[isWellReached ? "byQuality" : isNetAttack ? "byPosition" : "recovery"] += 1;
        const way = movementAfterShot(
          {
            player: PLAYERS[event.hittingPlayer],
            courtHalf: event.hittingPlayer === "playerA" ? "lower" : "upper",
            position: from,
            ownShot: "rally",
            isNetAttack,
            timeUntilOpponentHits: event.flightTime,
          },
          balancing,
        );
        expect(event.movements[event.hittingPlayer]).toEqual(way);
      });
    }
    expect(Math.min(...Object.values(seen))).toBeGreaterThan(5);
  });

  it("decides after the shot: the first rally shot itself stays the same", () => {
    for (const seed of SEEDS) {
      const [first, second] = [true, false].map((isCertain) =>
        play(seed, withNetAttack(TEST_BALANCING, isCertain)).shotEvents.find(
          ({ shot }) => shot.kind === "rally",
        ),
      );
      expect(first && { ...first, movements: null }).toEqual(
        second && { ...second, movements: null },
      );
    }
  });

  it("draws once per rally shot in the field, after shot type, side and net (ADR 0016)", () => {
    const balancing: Balancing = {
      ...TEST_BALANCING,
      defaultTactics: {
        ...TEST_BALANCING.defaultTactics,
        rally: { ...TEST_BALANCING.defaultTactics.rally, netAttackPercentage: 50 },
      },
    };
    const seen = { attack: 0, recovery: 0, failed: 0 };
    for (const seed of SEEDS) {
      const { shotEvents, rngStreams } = simulatePoint(
        situationWith(seed, { withIntermediateValues: true }),
        balancing,
      );
      let rngStream = createRngStreams(seed).pointSimulation;
      const nextValue = (): number => {
        const draw = nextFloat(rngStream);
        rngStream = draw.rngStream;
        return draw.value;
      };
      shotEvents.forEach((event, i) => {
        // Shot or serve type and target side, then the net.
        nextValue();
        nextValue();
        const netProbability = event.intermediateValues?.execution.net.result ?? NaN;
        const isDrawnIntoNet = nextValue() < netProbability;
        expect(isDrawnIntoNet && event.result !== "net").toBe(false);
        if (event.shot.kind === "serve") {
          return;
        }
        if (!isIn(event)) {
          seen.failed += 1;
          return;
        }
        const way = event.movements[event.hittingPlayer];
        const arrival = shotEvents[i - 1]?.intermediateValues?.opponentArrival;
        const probability = netAttackProbability(
          {
            netAttackPercentage: 50,
            arrivalQuality: arrival?.arrivalQuality ?? NaN,
            distanceFromNet: Math.abs(way.from.y),
          },
          balancing,
        );
        const isNetAttack = nextValue() < probability;
        seen[isNetAttack ? "attack" : "recovery"] += 1;
        expect(way).toEqual(
          movementAfterShot(
            {
              player: PLAYERS[event.hittingPlayer],
              courtHalf: event.hittingPlayer === "playerA" ? "lower" : "upper",
              position: way.from,
              ownShot: "rally",
              isNetAttack,
              timeUntilOpponentHits: event.flightTime,
            },
            balancing,
          ),
        );
      });
      expect(rngStreams.pointSimulation).toEqual(rngStream);
    }
    expect(Math.min(...Object.values(seen))).toBeGreaterThan(20);
  });
});

describe("simulatePoint: interface", () => {
  it("gives the same point for the same streams and advances them", () => {
    for (const seed of SEEDS.slice(0, 50)) {
      expect(play(seed)).toEqual(play(seed));
      const { rngStreams } = play(seed);
      expect(rngStreams.pointSimulation).not.toEqual(createRngStreams(seed).pointSimulation);
      expect(rngStreams.matchStart).toEqual(createRngStreams(seed).matchStart);
    }
  });

  it("returns plain data", () => {
    const point = simulatePoint(situationWith(5, { withIntermediateValues: true }), TEST_BALANCING);
    expect(JSON.parse(JSON.stringify(point))).toEqual(point);
  });

  it("adds intermediate values only on request and without changing the point", () => {
    for (const seed of SEEDS.slice(0, 50)) {
      const plain = play(seed);
      const detailed = simulatePoint(
        situationWith(seed, { withIntermediateValues: true }),
        TEST_BALANCING,
      );
      expect(plain.shotEvents.every((event) => event.intermediateValues === null)).toBe(true);
      expect({
        ...detailed,
        shotEvents: detailed.shotEvents.map((event) => ({ ...event, intermediateValues: null })),
      }).toEqual(plain);
      for (const { intermediateValues: values, ...event } of detailed.shotEvents) {
        expect(values?.shotChoice === null).toBe(event.shot.kind === "serve");
        expect(values?.execution.ballSpeed.result).toBe(event.ballSpeed);
        expect(values?.opponentArrival === null).toBe(event.opponentArrival === null);
        const opponent = event.hittingPlayer === "playerA" ? "playerB" : "playerA";
        const { to } = event.movements[opponent];
        expect(values?.opponentArrival?.endPosition ?? to).toEqual(to);
      }
    }
  });

  it("throws if a rally does not end within the highest number of shots", () => {
    // Flawless players who are everywhere at once.
    const endless = { ...withRunning(FLAWLESS, 1000), maxShotsPerPoint: 7 };
    expect(() => play(1, endless)).toThrow(/^The rally did not end within 7 shots;/);
  });

  it("accepts an end with exactly the highest number of shots", () => {
    const seed = SEEDS.find((candidate) => {
      const { shotEvents, pointEnding } = play(candidate);
      return pointEnding === "winner" && shotEvents.length === 3 && shotEvents.every(isIn);
    });
    expect(seed).toBeDefined();
    const point = play(seed ?? 0);
    expect(play(seed ?? 0, { ...TEST_BALANCING, maxShotsPerPoint: 3 })).toEqual(point);
    expect(() => play(seed ?? 0, { ...TEST_BALANCING, maxShotsPerPoint: 2 })).toThrow();
  });

  it("does not play a shot beyond the highest number, even if it would end the point", () => {
    const seed = SEEDS.find((candidate) => {
      const { shotEvents, pointEnding } = play(candidate);
      return pointEnding.endsWith("Error") && shotEvents.filter(isIn).length === 2;
    });
    expect(seed).toBeDefined();
    expect(() => play(seed ?? 0, { ...TEST_BALANCING, maxShotsPerPoint: 2 })).toThrow();
  });

  it("rejects an invalid player and an unknown server", () => {
    const broken = createTestPlayer({ technical: { forehand: 0 } });
    for (const players of [
      { ...PLAYERS, playerA: broken },
      { ...PLAYERS, playerB: broken },
    ]) {
      expect(() => simulatePoint(situationWith(1, { players }), TEST_BALANCING)).toThrow(
        "Invalid player: technical.forehand is 0",
      );
    }
    const situation: unknown = { ...situationWith(1), server: "playerC" };
    expect(() => simulatePoint(situation as PointSituation, TEST_BALANCING)).toThrow(
      "Invalid server playerC: expected a known player.",
    );
  });
});
