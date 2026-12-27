import { describe, expect, it } from "vitest";
import { BREAK_NOTICE_TIME, FAST_FORWARD_SPEED, FINAL_PICTURE_TIME } from "./display-values";
import * as playback from "./match-playback";
import type { FastForwardTarget, MatchPlayback, PlaybackMode } from "./match-playback";
import { playNextPoint, startNeutralMatch, type PlayedPoint } from "./played-point";

const FRAME = 1 / 60;
const MODES: readonly PlaybackMode[] = ["continuous", "pointByPoint"];

/** The points of a match as the engine plays them, without any display. */
function playMatch(seed: number): PlayedPoint[] {
  const points = [playNextPoint(startNeutralMatch(seed))];
  while (points.at(-1)!.matchWinner === null) {
    points.push(playNextPoint(points.at(-1)!.state));
  }
  return points;
}

const started = (seed: number, mode: PlaybackMode = "continuous"): MatchPlayback =>
  playback.start(playback.createPlayback(seed), mode);

function advanceUntil(
  from: MatchPlayback,
  isReached: (current: MatchPlayback) => boolean,
  seconds = FRAME,
): MatchPlayback {
  let current = from;
  for (let frame = 0; frame < 1_000_000; frame++) {
    if (isReached(current)) {
      return current;
    }
    current = playback.advance(current, seconds);
  }
  throw new Error("never reached");
}

const isIn =
  (kind: MatchPlayback["stage"]["kind"]) =>
  ({ stage }: MatchPlayback): boolean =>
    stage.kind === kind;

/** Real seconds until something is reached, to the precision of a hundredth. */
function secondsUntil(from: MatchPlayback, isReached: (current: MatchPlayback) => boolean): number {
  let seconds = 0;
  advanceUntil(
    from,
    (current) => {
      if (isReached(current)) {
        return true;
      }
      seconds += 0.01;
      return false;
    },
    0.01,
  );
  return seconds;
}

/** The first final picture that is followed by a break or not. */
const finalPicture = (seed: number, mode: PlaybackMode, hasBreak: boolean): MatchPlayback => {
  let current = started(seed, mode);
  for (;;) {
    current = advanceUntil(current, isIn("finalPicture"));
    if ((current.point?.matchBreak !== null) === hasBreak) {
      return current;
    }
    current = playback.requestNextPoint(current);
    current = advanceUntil(current, ({ stage }) => stage.kind !== "finalPicture");
  }
};

describe("start", () => {
  it("shows the first point and waits, however long it takes", () => {
    const ready = playback.createPlayback(1);
    expect(ready.stage).toEqual({ kind: "ready" });
    expect(playback.advance(ready, 1000)).toBe(ready);
    expect(ready.point?.before).toEqual(startNeutralMatch(1));
  });

  it("can switch to the match of another seed, but not after the start", () => {
    const chosen = playback.chooseSeed(playback.createPlayback(1), 3);
    expect(chosen.seed).toBe(3);
    expect(chosen.point?.before).toEqual(startNeutralMatch(3));
    const running = started(1);
    expect(playback.chooseSeed(running, 3)).toBe(running);
  });

  it("ignores every other request before the start", () => {
    const ready = playback.createPlayback(1);
    expect(playback.fastForwardTo(ready, "match")).toBe(ready);
    expect(playback.skipToResult(ready)).toBe(ready);
    expect(playback.setPaused(ready, true)).toBe(ready);
    expect(playback.requestNextPoint(ready)).toBe(ready);
  });
});

describe("playback modes", () => {
  it("plays on by itself up to the end of the match", () => {
    const end = advanceUntil(started(1), isIn("matchEnd"), 0.1);
    expect(end.point?.state).toEqual(playMatch(1).at(-1)?.state);
  });

  it("waits on every final picture in the mode point by point", () => {
    const waiting = advanceUntil(started(1, "pointByPoint"), isIn("finalPicture"));
    expect(playback.isWaitingForNextPoint(waiting)).toBe(true);
    expect(playback.advance(waiting, 1000)).toBe(waiting);
    const next = playback.requestNextPoint(waiting);
    expect(next.stage).toEqual({ kind: "rally", time: 0 });
    expect(next.point?.state).toEqual(playMatch(1)[1]?.state);
  });

  it("goes on at once when the mode changes to continuous on a final picture", () => {
    const waiting = finalPicture(1, "pointByPoint", false);
    const next = playback.advance(playback.setMode(waiting, "continuous"), FRAME);
    expect(next.stage.kind).toBe("rally");
    expect(next.point).not.toBe(waiting.point);
  });

  it("stops at the next final picture when the mode changes to point by point", () => {
    const rally = playback.advance(started(1), 1.5);
    const changed = playback.setMode(rally, "pointByPoint");
    expect(changed.stage).toEqual(rally.stage);
    const final = advanceUntil(changed, isIn("finalPicture"));
    expect(playback.advance(final, 1000)).toBe(final);
  });
});

describe("times", () => {
  it("shows a rally in real time, then the final picture, then the next point", () => {
    const first = started(1);
    expect(secondsUntil(first, isIn("finalPicture"))).toBeCloseTo(
      first.point!.timeline.duration,
      1,
    );
    const final = finalPicture(1, "continuous", false);
    expect(secondsUntil(final, isIn("rally"))).toBeCloseTo(FINAL_PICTURE_TIME, 1);
  });

  it("announces a break after the final picture and goes on by itself", () => {
    const final = finalPicture(1, "continuous", true);
    expect(secondsUntil(final, isIn("breakNotice"))).toBeCloseTo(FINAL_PICTURE_TIME, 1);
    const notice = advanceUntil(final, isIn("breakNotice"));
    expect(secondsUntil(notice, isIn("rally"))).toBeCloseTo(BREAK_NOTICE_TIME, 1);
  });

  it("announces a break after the click in the mode point by point and does not wait again", () => {
    const final = finalPicture(1, "pointByPoint", true);
    const notice = playback.requestNextPoint(final);
    expect(notice.stage).toEqual({ kind: "breakNotice", time: 0 });
    expect(advanceUntil(notice, isIn("rally")).point).not.toBe(final.point);
  });

  it("skips the notice on request", () => {
    const notice = advanceUntil(finalPicture(1, "continuous", true), isIn("breakNotice"));
    const next = playback.skipBreakNotice(notice);
    expect(next.stage).toEqual({ kind: "rally", time: 0 });
    expect(next.point?.before).toEqual(notice.point!.state);
  });

  it("does all of it faster while fast-forwarding", () => {
    const first = playback.fastForwardTo(started(1), "match");
    expect(secondsUntil(first, isIn("finalPicture"))).toBeCloseTo(
      first.point!.timeline.duration / FAST_FORWARD_SPEED,
      1,
    );
    const final = playback.fastForwardTo(finalPicture(1, "continuous", true), "match");
    expect(secondsUntil(final, isIn("breakNotice"))).toBeCloseTo(
      FINAL_PICTURE_TIME / FAST_FORWARD_SPEED,
      1,
    );
    const notice = advanceUntil(final, isIn("breakNotice"));
    expect(secondsUntil(notice, isIn("rally"))).toBeCloseTo(
      BREAK_NOTICE_TIME / FAST_FORWARD_SPEED,
      1,
    );
  });
});

describe("fast-forward", () => {
  // Needs a tiebreak; changes with the balancing values.
  const TIEBREAK_SEED = 2;
  const points = playMatch(TIEBREAK_SEED);

  it("has a match with a tiebreak to test with", () => {
    expect(points.some(({ before }) => before.score.tiebreak !== null)).toBe(true);
  });

  it.each(
    MODES.flatMap((mode) =>
      (["game", "set"] as const).map((target): [PlaybackMode, FastForwardTarget] => [mode, target]),
    ),
  )("in the mode %s stops at the end of every %s and goes back to the mode", (mode, target) => {
    const expected = points.filter(
      ({ endsGame, endsSet, matchWinner }) =>
        matchWinner === null && (target === "game" ? endsGame : endsSet),
    );
    let current = started(TIEBREAK_SEED, mode);
    for (const point of expected) {
      current = playback.fastForwardTo(current, target);
      current = advanceUntil(current, ({ fastForward }) => fastForward === null);
      expect(current.point?.state).toEqual(point.state);
      expect(current.stage.kind).toBe("finalPicture");
      expect(current.mode).toBe(mode);
      expect(playback.isWaitingForNextPoint(current)).toBe(mode === "pointByPoint");
    }
    current = playback.fastForwardTo(current, target);
    expect(advanceUntil(current, isIn("matchEnd")).fastForward).toBeNull();
  });

  it("shows every point on the way", () => {
    const seen = new Set<PlayedPoint | null>();
    advanceUntil(playback.fastForwardTo(started(TIEBREAK_SEED), "match"), (current) => {
      seen.add(current.point);
      return current.stage.kind === "matchEnd";
    });
    expect(seen.size).toBe(points.length);
  });

  it("can be cancelled in the middle of a rally", () => {
    const fast = playback.advance(
      playback.fastForwardTo(started(TIEBREAK_SEED, "pointByPoint"), "set"),
      0.4,
    );
    const cancelled = playback.cancelFastForward(fast);
    expect(cancelled.stage).toEqual({ kind: "rally", time: 0.4 * FAST_FORWARD_SPEED });
    const next = playback.advance(cancelled, 0.1);
    expect(next.stage).toEqual({ kind: "rally", time: 0.4 * FAST_FORWARD_SPEED + 0.1 });
    expect(playback.isWaitingForNextPoint(advanceUntil(next, isIn("finalPicture")))).toBe(true);
  });

  it("can change its target", () => {
    const toMatch = playback.fastForwardTo(started(TIEBREAK_SEED), "match");
    const toGame = playback.fastForwardTo(playback.advance(toMatch, 1), "game");
    const reached = advanceUntil(toGame, ({ fastForward }) => fastForward === null);
    expect(reached.point?.state).toEqual(points.find(({ endsGame }) => endsGame)?.state);
  });
});

describe("pause", () => {
  const rally = playback.advance(started(1), 1.5);
  it.each([
    ["rally", rally],
    ["fast-forward", playback.fastForwardTo(rally, "set")],
    ["final picture", finalPicture(1, "continuous", false)],
    ["notice", advanceUntil(finalPicture(1, "continuous", true), isIn("breakNotice"))],
  ])("freezes the %s and continues it unchanged", (_name, current) => {
    const paused = playback.setPaused(current, true);
    expect(playback.advance(paused, 1000)).toBe(paused);
    expect(playback.setPaused(paused, false)).toEqual(current);
  });

  it("does not exist while the match waits for the next point anyway", () => {
    const waiting = finalPicture(1, "pointByPoint", false);
    expect(playback.setPaused(waiting, true)).toBe(waiting);
  });

  it("ends with the request for the next point", () => {
    const paused = playback.setPaused(finalPicture(1, "continuous", false), true);
    const next = playback.requestNextPoint(playback.setMode(paused, "pointByPoint"));
    expect(next).toMatchObject({ isPaused: false, stage: { kind: "rally" } });
  });
});

describe("shownScore", () => {
  it("counts a point only when it is over", () => {
    const ready = playback.createPlayback(1);
    const [first] = playMatch(1);
    expect(playback.shownScore(ready)?.score).toEqual(first!.before.score);
    const almost = playback.advance(started(1), first!.timeline.duration - 0.01);
    expect(playback.shownScore(almost)?.score).toEqual(first!.before.score);
    const over = playback.advance(almost, 0.02);
    expect(playback.shownScore(over)?.score).toEqual(first!.state.score);
    expect(first!.state.score).not.toEqual(first!.before.score);
  });
});

describe("result", () => {
  it.each([1, 2, 279])("is the same however match %i is watched", (seed) => {
    const expected = playMatch(seed).at(-1)!.state;
    const normal = advanceUntil(started(seed), isIn("matchEnd"), 0.1);
    const fast = advanceUntil(playback.fastForwardTo(started(seed), "match"), isIn("matchEnd"));
    const skipped = playback.skipToResult(playback.advance(started(seed), 5));
    let steps = started(seed, "pointByPoint");
    while (steps.stage.kind !== "matchEnd") {
      steps = playback.requestNextPoint(steps);
      steps = playback.setPaused(playback.setPaused(steps, true), false);
      steps = playback.advance(steps, 0.5);
    }
    for (const end of [normal, fast, skipped, steps]) {
      expect(end.stage).toEqual({ kind: "matchEnd" });
      expect(end.point?.state).toEqual(expected);
    }
  });

  it("ends everything: nothing goes on after the match", () => {
    const end = playback.skipToResult(started(1));
    expect(playback.advance(end, 1000)).toBe(end);
    expect(playback.fastForwardTo(end, "set")).toBe(end);
    expect(playback.setMode(end, "pointByPoint")).toBe(end);
  });
});
