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
import { airShotInsteadOf } from "./air-shot";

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
        const { volleyPoint, optimalHitPoint } = previous.opponentArrival ?? {};
        expect(event.contactPoint).toEqual(volleyPoint ?? optimalHitPoint);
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
        const isTakenOutOfTheAir = (event.opponentArrival?.volleyPoint ?? null) !== null;
        expect(event.hasBounced).toBe(result !== "net" && !isTakenOutOfTheAir);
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
      defaultTactics: { ...defaultTactics, return: { risk: 75 } },
    };
    let laterShots = 0;
    for (const seed of SEEDS) {
      const situation = situationWith(seed, { withIntermediateValues: true });
      const rally = simulatePoint(situation, balancing).shotEvents.filter(
        ({ shot }) => shot.kind === "rally",
      );
      rally.forEach((event, i) => {
        // Line margins of risk 75 and 50.
        expect(event.intermediateValues?.targetChoice.lineMargin).toBe(i === 0 ? 6 : 12);
      });
      laterShots += Math.max(0, rally.length - 1);
    }
    expect(laterShots).toBeGreaterThan(0);
  });
});

/** Differ in everything that the calculation distinguishes. */
const DIFFERENT_PLAYERS: PointSituation["players"] = {
  playerA: createTestPlayer({
    technical: {
      netPlay: 85,
      forehand: 90,
      backhand: 30,
      powerServe: 95,
      sliceServe: 85,
      kickServe: 75,
    },
    physical: { quickness: 30 },
    innate: { handedness: "left", height: 205, gameIntelligence: 20 },
  }),
  playerB: createTestPlayer({
    technical: {
      netPlay: 15,
      forehand: 40,
      backhand: 80,
      powerServe: 20,
      sliceServe: 30,
      kickServe: 40,
    },
    physical: { quickness: 90 },
    innate: { handedness: "right", height: 170, gameIntelligence: 85 },
  }),
};

/** A different share for every shot type, so that a mixed-up shot type shows. */
const SLOWED_SPEED: Balancing["ballSpeed"] = {
  ...TEST_BALANCING.ballSpeed,
  speedShare: {
    belowArrivalQuality: 75,
    atArrivalQuality0: {
      power: 0.55,
      topspin: 0.6,
      slice: 0.9,
      dropShot: 0.95,
      lob: 0.85,
      volley: 0.8,
      smash: 0.5,
    },
  },
};

describe("simulatePoint: calculation of every shot", () => {
  const B: Balancing = {
    ...TEST_BALANCING,
    ballSpeed: SLOWED_SPEED,
    defaultTactics: {
      ...TEST_BALANCING.defaultTactics,
      // Often at the net and many lobs, so that there are enough volleys and smashes.
      rally: {
        ...TEST_BALANCING.defaultTactics.rally,
        netAttackPercentage: 60,
        shotMix: { power: 15, topspin: 35, slice: 17, dropShot: 3, lob: 30 },
      },
      return: { risk: 90 },
    },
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
    let airShots = 0;
    let smashes = 0;
    for (const seed of SEEDS) {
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
                lowestSpeedShare: 1,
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
                lowestSpeedShare: B.ballSpeed.speedShare.atArrivalQuality0[shot.shotType],
              },
              B,
            ),
          );
          const isAirShot = (previous.opponentArrival?.volleyPoint ?? null) !== null;
          airShots += isAirShot ? 1 : 0;
          const isLob = previous.shot.kind === "rally" && previous.shot.shotType === "lob";
          smashes += isAirShot && isLob ? 1 : 0;
          expect(shot.shotType === "volley").toBe(isAirShot && !isLob);
          expect(shot.shotType === "smash").toBe(isAirShot && isLob);
          const shotChoice = filterShotTypes(
            {
              player,
              shotSide,
              arrivalQuality,
              opponentDistanceFromNet: Math.abs(opponentPosition.y),
              shotMix: rally.shotMix,
            },
            B,
          );
          expect(values.shotChoice).toEqual(isAirShot ? null : shotChoice);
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
        const { volleyPoint, optimalHitPoint } = event.opponentArrival ?? {};
        const ballEnd = volleyPoint ?? optimalHitPoint ?? event.bouncePoint ?? event.netSpot;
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
          const runner = {
            player: opponent,
            courtHalf: opponentHalf,
            position: opponentPosition,
          };
          const arrivalAt = (place: Coordinate) =>
            resolveArrival(
              {
                ...runner,
                contactPoint: place,
                flightTime: flightTime(contactPoint, place, event.ballSpeed, kind, B),
              },
              B,
            );
          expect(values.opponentArrival).toEqual(arrivalAt(ballEnd));
          const { bouncePoint } = event;
          if (bouncePoint === null) {
            throw new Error("Expected a bounce point.");
          }
          // He takes the better place; a serve has to bounce.
          const volley =
            kind === "serve"
              ? null
              : airShotInsteadOf(
                  arrivalAt(event.opponentArrival.optimalHitPoint),
                  {
                    shotType: kind,
                    start: contactPoint,
                    bouncePoint,
                    ballSpeed: event.ballSpeed,
                  },
                  runner,
                  B,
                );
          expect(event.opponentArrival.volleyPoint).toEqual(volley?.volleyPoint ?? null);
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
    expect(airShots - smashes).toBeGreaterThan(10);
    expect(smashes).toBeGreaterThan(5);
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

describe("simulatePoint: speed after a poor arrival", () => {
  it("slows down the first shot after a poor arrival, but never a serve", () => {
    const slowed: Balancing = { ...TEST_BALANCING, ballSpeed: SLOWED_SPEED };
    const shotTypes = new Set<string>();
    for (const seed of SEEDS) {
      const situation = situationWith(seed, { withIntermediateValues: true });
      const full = simulatePoint(situation, TEST_BALANCING).shotEvents;
      const slow = simulatePoint(situation, slowed).shotEvents;
      // Both points are the same until the first shot that is hit after a poor arrival.
      const index = full.findIndex(
        (_event, shotIndex) =>
          (full[shotIndex - 1]?.intermediateValues?.opponentArrival?.arrivalQuality ?? 100) < 75,
      );
      const serves = (events: typeof full) => events.filter(({ shot }) => shot.kind === "serve");
      expect(serves(slow)).toEqual(serves(full));
      const [fullShot, slowShot] = [full[index], slow[index]];
      if (!fullShot || !slowShot) {
        expect(slow).toEqual(full);
        continue;
      }
      expect(slow.slice(0, index)).toEqual(full.slice(0, index));
      expect(slowShot.shot).toEqual(fullShot.shot);
      expect(slowShot.ballSpeed).toBeLessThan(fullShot.ballSpeed);
      if (fullShot.opponentArrival === null) {
        // Nobody plays the ball, so it flies the same way and only takes longer.
        expect(slowShot.flightTime / fullShot.flightTime).toBeCloseTo(
          fullShot.ballSpeed / slowShot.ballSpeed,
          10,
        );
      }
      shotTypes.add(fullShot.shot.kind === "rally" ? fullShot.shot.shotType : "serve");
    }
    expect(shotTypes.has("serve")).toBe(false);
    expect(shotTypes.size).toBeGreaterThan(2);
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
    const seen = { attack: 0, recovery: 0, failed: 0, airShot: 0 };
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
        // Shot or serve type and target side, then the net. Volley and smash have no type to draw.
        const isAirShot = (shotEvents[i - 1]?.opponentArrival?.volleyPoint ?? null) !== null;
        if (!isAirShot) {
          nextValue();
        }
        nextValue();
        seen.airShot += isAirShot ? 1 : 0;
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

describe("simulatePoint: volley and smash", () => {
  /** Everybody runs to the net after every rally shot. */
  const AT_NET: Balancing = {
    ...TEST_BALANCING,
    netAttack: { ...TEST_BALANCING.netAttack, closeness: { from: 1000, to: 999 } },
  };
  const airShotsOf = ({ shotEvents }: SimulatedPoint): readonly ShotEvent[] =>
    shotEvents.filter(
      ({ shot }) => shot.kind === "rally" && ["volley", "smash"].includes(shot.shotType),
    );

  it("takes a ball out of the air only between net and bounce, and never a return", () => {
    let volleys = 0;
    for (const seed of SEEDS) {
      for (const { shot, contactPoint, bouncePoint, opponentArrival } of play(seed, AT_NET)
        .shotEvents) {
        const volleyPoint = opponentArrival?.volleyPoint ?? null;
        if (shot.kind === "serve") {
          expect(volleyPoint).toBeNull();
        }
        if (volleyPoint === null || bouncePoint === null) {
          continue;
        }
        volleys += 1;
        expect(Math.sign(volleyPoint.y)).toBe(Math.sign(bouncePoint.y));
        // Rounding to whole decimeters may take a little of the 20 dm.
        const way = Math.hypot(volleyPoint.x - bouncePoint.x, volleyPoint.y - bouncePoint.y);
        expect(way).toBeGreaterThan(19);
        expect(Math.abs(volleyPoint.y)).toBeLessThan(Math.abs(bouncePoint.y));
        expect(contactPoint.y * volleyPoint.y).toBeLessThan(0);
      }
    }
    expect(volleys).toBeGreaterThan(50);
  });

  it("lets the serve bounce even if the receiver would reach it better in the air", () => {
    // He stands in the service box, so a serve is far behind him after its bounce.
    const receiver = { distanceFromCenter: 20, distanceFromNet: 35 };
    const balancing = {
      ...withRunning(FLAWLESS, 6),
      positions: { ...FLAWLESS.positions, receiver },
    };
    for (const seed of SEEDS.slice(0, 50)) {
      const [serve] = play(seed, balancing).shotEvents;
      expect(serve?.result).toBe("in");
      expect(serve?.hasBounced).toBe(true);
      expect(serve?.opponentArrival?.volleyPoint).toBeNull();
    }
  });

  it("lets every ball out", () => {
    for (const seed of SEEDS) {
      const { shotEvents, pointEnding } = play(seed, AT_NET);
      const out = shotEvents.findIndex(
        ({ shot, result }) =>
          shot.kind === "rally" && (result === "outClose" || result === "outFar"),
      );
      if (out !== -1) {
        expect(out).toBe(shotEvents.length - 1);
        expect(["forcedError", "unforcedError"]).toContain(pointEnding);
      }
    }
  });

  it("is safer, more accurate and faster with a higher net play", () => {
    const withNetPlay = (netPlay: number): PointSituation["players"] => {
      const player = createTestPlayer({ technical: { netPlay } });
      return { playerA: player, playerB: player };
    };
    let compared = 0;
    for (const seed of SEEDS) {
      // The first volley or smash is hit in the same situation, only its execution differs.
      const [weak, strong] = [20, 80].map((netPlay) => {
        const players = withNetPlay(netPlay);
        const situation = situationWith(seed, { players, withIntermediateValues: true });
        return airShotsOf(simulatePoint(situation, AT_NET))[0];
      });
      expect(weak?.contactPoint).toEqual(strong?.contactPoint);
      const [a, b] = [weak, strong].map((event) => event?.intermediateValues?.execution);
      if (!a || !b) {
        continue;
      }
      compared += 1;
      expect(b.net.result).toBeLessThan(a.net.result);
      expect(b.scatter.result).toBeLessThan(a.scatter.result);
      expect(b.ballSpeed.result).toBeGreaterThan(a.ballSpeed.result);
    }
    expect(compared).toBeGreaterThan(50);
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
        const { shot } = event;
        const isChosenFromMix =
          shot.kind === "rally" && !["volley", "smash"].includes(shot.shotType);
        expect(values?.shotChoice !== null).toBe(isChosenFromMix);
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
