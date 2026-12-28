import type { ShotEvent } from "@tennis-manager/engine";
import { describe, expect, it } from "vitest";
import { READY_TIME, ROLL_OUT, TRAIL_FADE_TIME } from "./display-values";
import {
  createPointTimeline,
  sceneAt,
  pointProgressAt,
  trailShotType,
  type PointTimeline,
} from "./point-timeline";
import { playMatch } from "./test-match";
import {
  RECEIVER_POSITION,
  SERVER_POSITION,
  serveIn,
  serveIntoNet,
  serveOut,
  volleyed,
} from "./test-shots";

function timelineOf(...shotEvents: ShotEvent[]): PointTimeline {
  return createPointTimeline({
    shotEvents,
    courtHalves: { playerA: "lower", playerB: "upper" },
    handedness: { playerA: "right", playerB: "left" },
  });
}

const SECOND_SERVE = { kind: "serve", serveType: "kick", serveNumber: 2 } as const;
/** Player B returns a ball that A does not reach. */
const RETURN_WINNER = serveIn({
  hittingPlayer: "playerB",
  shot: { kind: "rally", shotType: "slice", shotSide: "backhand" },
  contactPoint: { x: 0, y: 120 },
  flightTime: 1,
  bouncePoint: { x: 0, y: -90 },
  opponentArrival: { optimalHitPoint: { x: 0, y: -110 }, volleyPoint: null, arrivalBand: "missed" },
  movements: {
    playerA: { from: SERVER_POSITION, to: { x: 20, y: -120 }, startTime: 0.2, endTime: 1 },
    playerB: { from: { x: 10, y: 120 }, to: { x: 5, y: 120 }, startTime: 0.5, endTime: 1 },
  },
});

describe("createPointTimeline", () => {
  it("waits before the serve and then takes exactly the flight times of the engine", () => {
    const { shots, duration } = timelineOf(serveIn(), RETURN_WINNER);
    expect(shots.map(({ startTime, endTime }) => [startTime, endTime])).toEqual([
      [READY_TIME, READY_TIME + 2],
      [READY_TIME + 2, READY_TIME + 3],
    ]);
    expect(duration).toBe(READY_TIME + 3 + ROLL_OUT.duration);
  });

  it("waits again before the second serve", () => {
    const { shots } = timelineOf(serveOut(), serveIn({ shot: SECOND_SERVE }));
    expect(shots[1]?.startTime).toBe(READY_TIME + 2 + READY_TIME);
  });

  it("does not add a roll-out after a net ball", () => {
    expect(timelineOf(serveIntoNet()).duration).toBe(READY_TIME + 2);
  });

  it("goes on after a net ball until swing and earlier trails are over", () => {
    const shortSwing = timelineOf(serveIntoNet({ flightTime: 0.1 }));
    const playersOf = (timeline: PointTimeline) => sceneAt(timeline, timeline.duration).players;
    expect(playersOf(shortSwing).playerA.swing).toBeNull();

    const netReturn = serveIntoNet({
      hittingPlayer: "playerB",
      shot: RETURN_WINNER.shot,
      contactPoint: RETURN_WINNER.contactPoint,
      flightTime: 0.5,
    });
    const rally = timelineOf(serveIn(), netReturn);
    const final = sceneAt(rally, rally.duration);
    expect(final.trails.map(({ shotType }) => shotType)).toEqual(["slice"]);
    expect(final.bounceMarks).toEqual([]);
    expect(final.ball.position).toEqual({ x: 0, y: 0 });
  });

  it("rejects a point without shots", () => {
    expect(() => timelineOf()).toThrow(/^Invalid point/);
  });
});

describe("sceneAt", () => {
  it("shows both players ready and the ball with the server before the serve", () => {
    const scene = sceneAt(timelineOf(serveIn()), 0);
    expect(scene.players.playerA).toEqual({
      position: SERVER_POSITION,
      courtHalf: "lower",
      handedness: "right",
      swing: null,
    });
    expect(scene.players.playerB).toMatchObject({
      position: RECEIVER_POSITION,
      courtHalf: "upper",
      handedness: "left",
    });
    expect(scene.ball.position).toEqual(SERVER_POSITION);
    expect(scene.trails).toEqual([]);
    expect(scene.bounceMarks).toEqual([]);
  });

  it("moves a player only between the times of the engine", () => {
    const timeline = timelineOf(serveIn());
    const receiverAt = (time: number) =>
      sceneAt(timeline, READY_TIME + time).players.playerB.position;
    expect(receiverAt(0.5)).toEqual(RECEIVER_POSITION);
    expect(receiverAt(1)).toEqual({ x: 5, y: 125 });
    expect(receiverAt(1.5)).toEqual({ x: 10, y: 120 });
    expect(receiverAt(1.9)).toEqual({ x: 10, y: 120 });
  });

  it("swings around the moment of the hit, only the hitting player", () => {
    const timeline = timelineOf(serveIn(), RETURN_WINNER);
    const serve = sceneAt(timeline, READY_TIME).players;
    expect(serve.playerA.swing).toEqual({ kind: "serve", time: 0 });
    expect(serve.playerB.swing).toBeNull();
    const justBefore = sceneAt(timeline, READY_TIME + 2 - 0.1).players;
    expect(justBefore.playerB.swing?.kind).toBe("backhand");
    expect(justBefore.playerB.swing?.time).toBeCloseTo(-0.1, 10);
    expect(justBefore.playerA.swing).toBeNull();
    // A does not reach the return, so he does not swing at it.
    expect(sceneAt(timeline, READY_TIME + 3).players.playerA.swing).toBeNull();
  });

  it("draws the trail behind the ball and the mark from the bounce on", () => {
    const timeline = timelineOf(serveIn());
    const flying = sceneAt(timeline, READY_TIME + 1);
    expect(flying.trails).toEqual([
      { shotType: "power", points: [SERVER_POSITION, { x: 0, y: 0 }], opacity: 1 },
    ]);
    expect(flying.bounceMarks).toEqual([]);
    const bounced = sceneAt(timeline, READY_TIME + 2);
    expect(bounced.trails[0]?.points).toEqual([SERVER_POSITION, { x: 0, y: 60 }, { x: 0, y: 120 }]);
    expect(bounced.bounceMarks).toEqual([{ position: { x: 0, y: 60 }, opacity: 1 }]);
  });

  it("draws no mark for a lob that is smashed, and its trail only to the volley point", () => {
    const lob = volleyed({ shot: { kind: "rally", shotType: "lob", shotSide: "forehand" } });
    const smash = {
      ...RETURN_WINNER,
      shot: { kind: "rally", shotType: "smash", shotSide: "backhand" },
      contactPoint: { x: 0, y: 40 },
    } as const;
    const timeline = timelineOf(lob, smash);
    for (const time of [1, 1.9, 2.1]) {
      expect(sceneAt(timeline, time).bounceMarks).toEqual([]);
    }
    expect(sceneAt(timeline, 2.1).trails).toMatchObject([
      { shotType: "lob", points: [SERVER_POSITION, { x: 0, y: 40 }] },
      { shotType: "smash" },
    ]);
  });

  it("lets earlier trails fade, but not the last one", () => {
    const longReturn = { ...RETURN_WINNER, flightTime: 3 };
    const timeline = timelineOf(serveIn(), longReturn);
    const half = sceneAt(timeline, READY_TIME + 2 + TRAIL_FADE_TIME / 2);
    expect(half.trails.map(({ opacity }) => opacity)).toEqual([0.5, 1]);
    const final = sceneAt(timeline, timeline.duration);
    expect(final.trails.map(({ shotType, opacity }) => [shotType, opacity])).toEqual([
      ["slice", 1],
    ]);
  });

  it("has removed the trail and the mark of a fault when the second serve is hit", () => {
    const timeline = timelineOf(serveOut(), serveIn({ shot: SECOND_SERVE }));
    const scene = sceneAt(timeline, READY_TIME + 2 + READY_TIME);
    expect(scene.trails.map(({ shotType }) => shotType)).toEqual(["topspin"]);
    expect(scene.bounceMarks).toEqual([]);
  });

  it("gives the ball back to the server after a fault and keeps the mark visible", () => {
    const timeline = timelineOf(serveOut(), serveIn({ shot: SECOND_SERVE }));
    const scene = sceneAt(timeline, READY_TIME + 2 + READY_TIME / 2);
    expect(scene.ball.position).toEqual(SERVER_POSITION);
    expect(scene.bounceMarks).toHaveLength(1);
    expect(scene.players.playerB.position).toEqual(RECEIVER_POSITION);
  });

  it("rolls the ball out only after the end of the point and leaves the mark alone", () => {
    const timeline = timelineOf(serveIn(), RETURN_WINNER);
    expect(sceneAt(timeline, READY_TIME + 3).ball.position).toEqual({ x: 0, y: -110 });
    const final = sceneAt(timeline, timeline.duration);
    expect(final.ball.position).toEqual({ x: 0, y: -110 - ROLL_OUT.distance });
    expect(final.ball.height).toBeCloseTo(0, 10);
    expect(final.bounceMarks.at(-1)?.position).toEqual({ x: 0, y: -90 });
    expect(final.trails.at(-1)?.points.at(-1)).toEqual({ x: 0, y: -110 });
  });

  it("keeps a net ball in the net", () => {
    const timeline = timelineOf(serveIntoNet());
    expect(sceneAt(timeline, timeline.duration).ball.position).toEqual({ x: 0, y: 0 });
  });

  it("stands still after the end", () => {
    const timeline = timelineOf(serveIn(), RETURN_WINNER);
    expect(sceneAt(timeline, 1000)).toEqual(sceneAt(timeline, timeline.duration));
  });
});

describe("trailShotType", () => {
  it.each([
    ["power", "power"],
    ["kick", "topspin"],
    ["slice", "slice"],
  ] as const)("shows a %s serve like %s", (serveType, expected) => {
    expect(trailShotType(serveIn({ shot: { kind: "serve", serveType, serveNumber: 1 } }))).toBe(
      expected,
    );
  });
});

describe("pointProgressAt", () => {
  it("changes when a ball is hit and when it arrives", () => {
    const timeline = timelineOf(serveOut(), serveIn({ shot: SECOND_SERVE }), RETURN_WINNER);
    const MOMENT = 1e-6;
    const [fault, serve, last] = timeline.shots;
    const steps = [fault.startTime, fault.endTime, serve!.startTime, serve!.endTime, last!.endTime];
    const around = steps.map((time) =>
      [time - MOMENT, time].map((moment) => Object.values(pointProgressAt(timeline, moment))),
    );
    expect(around).toEqual([
      [
        [0, 0],
        [1, 0],
      ],
      [
        [1, 0],
        [1, 1],
      ],
      [
        [1, 1],
        [2, 1],
      ],
      // The return is hit at the moment in which the serve arrives.
      [
        [2, 1],
        [3, 2],
      ],
      [
        [3, 2],
        [3, 3],
      ],
    ]);
  });

  it("agrees with the picture at every moment of a match", () => {
    for (const { timeline } of playMatch(1)) {
      for (let time = 0; time <= timeline.duration; time += 0.05) {
        const { hitShots, arrivedShots } = pointProgressAt(timeline, time);
        const { trails } = sceneAt(timeline, time);
        const latest = timeline.shots[hitShots - 1];
        const latestTrail = trails.at(-1);
        if (latest === undefined) {
          expect(trails).toEqual([]);
          continue;
        }
        const hasArrived = arrivedShots === hitShots;
        if (latestTrail === undefined) {
          // The trail of a faulty serve is gone just before the second serve.
          expect(hasArrived).toBe(true);
          continue;
        }
        expect(latestTrail.points[0]).toEqual(latest.event.contactPoint);
        const isAtTheEnd =
          JSON.stringify(latestTrail.points.at(-1)) ===
          JSON.stringify(latest.path.positionAt(1).position);
        expect(isAtTheEnd).toBe(hasArrived);
      }
    }
  });
});
