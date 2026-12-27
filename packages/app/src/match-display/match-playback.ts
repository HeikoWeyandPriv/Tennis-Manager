/**
 * Decides when which part of a match is shown: playback mode, fast-forward, pause, breaks and
 * end (docs/design/01-match-loop.md, "Ablaufmodus und Vorspulen"). Pure functions from one
 * playback to the next, so everything can be tested without a picture and a clock. What
 * happens on the court comes from the engine only; nothing here changes it (ADR 0003).
 */
import type { MatchScore, PlayerId } from "@tennis-manager/engine";
import type { PointProgress } from "@tennis-manager/match-text";
import {
  BREAK_NOTICE_TIME,
  FAST_FORWARD_SPEED,
  FINAL_PICTURE_TIME,
  LAST_FINAL_PICTURE_TIME,
} from "./display-values";
import { playNextPoint, startNeutralMatch, type PlayedPoint } from "./played-point";
import { pointProgressAt } from "./point-timeline";

/** Whether the next point follows by itself (Durchlaufen) or on request (Punkt für Punkt). */
export type PlaybackMode = "continuous" | "pointByPoint";

/** Up to which end the match is fast-forwarded; a tiebreak counts as a game. */
export type FastForwardTarget = "game" | "set" | "match";

/**
 * What is shown right now; `time` is in seconds at normal speed since it began.
 * `startScreen`: both players wait for the start of the match (Startbild). `rally`: the point
 * is played. `finalPicture`: the point is over (Schlussbild). `breakNotice`: changeover or set
 * break. `matchEnd`: the final score is shown (Endstand).
 */
export type PlaybackStage =
  | { readonly kind: "startScreen" }
  | { readonly kind: "rally"; readonly time: number }
  | { readonly kind: "finalPicture"; readonly time: number }
  | { readonly kind: "breakNotice"; readonly time: number }
  | { readonly kind: "matchEnd" };

export type MatchPlayback = {
  readonly seed: number;
  /** The point on the court, or `null` if not even the first one could be played. */
  readonly point: PlayedPoint | null;
  /** All points that are over on the court, in the order played; the match log shows them. */
  readonly finishedPoints: readonly PlayedPoint[];
  readonly stage: PlaybackStage;
  readonly mode: PlaybackMode;
  readonly fastForward: FastForwardTarget | null;
  readonly isPaused: boolean;
  /** Set when the engine failed; the match cannot go on then. */
  readonly error: Error | null;
};

const RALLY_START: PlaybackStage = { kind: "rally", time: 0 };

/** Errors of the engine end here and become a message (code-conventions.md, §3). */
function withEngineError(playback: MatchPlayback, play: () => MatchPlayback): MatchPlayback {
  try {
    return play();
  } catch (cause) {
    const error = new Error("The next point could not be played.", { cause });
    return { ...playback, fastForward: null, isPaused: false, error };
  }
}

/** A new match that waits for its start. */
export function createPlayback(seed: number): MatchPlayback {
  const empty: MatchPlayback = {
    seed,
    point: null,
    finishedPoints: [],
    stage: { kind: "startScreen" },
    mode: "continuous",
    fastForward: null,
    isPaused: false,
    error: null,
  };
  return withEngineError(empty, () => ({
    ...empty,
    point: playNextPoint(startNeutralMatch(seed)),
  }));
}

/**
 * There is something left to watch: the match is started, its final score is not shown yet and
 * no error stopped it. This includes the last final picture, when `isMatchOver` is already true.
 */
export function isRunning({ stage, error }: MatchPlayback): boolean {
  return stage.kind !== "startScreen" && stage.kind !== "matchEnd" && error === null;
}

/** The last point has been played and counted; the final score follows or is shown. */
export function isMatchOver({ point, stage }: MatchPlayback): boolean {
  return (
    point !== null &&
    point.matchWinningPlayer !== null &&
    (stage.kind === "finalPicture" || stage.kind === "matchEnd")
  );
}

/** The final picture stays until the next point is requested; after the last one there is none. */
export function isWaitingForNextPoint(playback: MatchPlayback): boolean {
  return (
    isRunning(playback) &&
    playback.stage.kind === "finalPicture" &&
    !isMatchOver(playback) &&
    playback.mode === "pointByPoint" &&
    playback.fastForward === null
  );
}

/** The score to show: a point counts only when it is over, or the scoreboard would tell. */
export function shownScore({ point, stage }: MatchPlayback): {
  readonly score: MatchScore;
  readonly server: PlayerId;
} | null {
  if (point === null) {
    return null;
  }
  return stage.kind === "startScreen" || stage.kind === "rally" ? point.before : point.state;
}

/** Who serves first in the match, or `null` if not even its first point could be played. */
export function firstServer({ finishedPoints, point }: MatchPlayback): PlayerId | null {
  return (finishedPoints[0] ?? point)?.before.server ?? null;
}

/** The point that is being played, or `null` before, between and after the points. */
export function runningPoint({ point, stage }: MatchPlayback): PlayedPoint | null {
  return stage.kind === "rally" ? point : null;
}

/** How far the running point has been shown, or `null` if there is none. */
export function runningProgress({ point, stage }: MatchPlayback): PointProgress | null {
  return stage.kind === "rally" && point !== null
    ? pointProgressAt(point.timeline, stage.time)
    : null;
}

/** Another match, as long as this one has not been started. */
export function chooseSeed(playback: MatchPlayback, seed: number): MatchPlayback {
  return playback.stage.kind === "startScreen" && seed !== playback.seed
    ? createPlayback(seed)
    : playback;
}

export function start(playback: MatchPlayback, mode: PlaybackMode): MatchPlayback {
  return playback.stage.kind === "startScreen" && playback.error === null
    ? { ...playback, mode, stage: RALLY_START }
    : playback;
}

function playPoint(playback: MatchPlayback, { state }: PlayedPoint): MatchPlayback {
  return withEngineError(playback, () => ({
    ...playback,
    point: playNextPoint(state),
    stage: RALLY_START,
  }));
}

function reachesTarget(target: FastForwardTarget | null, point: PlayedPoint): boolean {
  return (
    point.matchWinningPlayer !== null ||
    (target === "game" && point.endsGame) ||
    (target === "set" && point.endsSet)
  );
}

/** The rally is over: final picture, and maybe the end of fast-forward. */
function finishRally(playback: MatchPlayback, point: PlayedPoint): MatchPlayback {
  const fastForward = reachesTarget(playback.fastForward, point) ? null : playback.fastForward;
  return {
    ...playback,
    finishedPoints: [...playback.finishedPoints, point],
    stage: { kind: "finalPicture", time: 0 },
    fastForward,
  };
}

/** After the final picture: the final score, the notice of a break, or the next point. */
function leaveFinalPicture(playback: MatchPlayback, point: PlayedPoint): MatchPlayback {
  if (point.matchWinningPlayer !== null) {
    return { ...playback, stage: { kind: "matchEnd" }, fastForward: null };
  }
  return point.matchBreak === null
    ? playPoint(playback, point)
    : { ...playback, stage: { kind: "breakNotice", time: 0 } };
}

/** How long the current stage takes and what follows, or `null` if it does not end by itself. */
function stageEnd(
  playback: MatchPlayback,
  point: PlayedPoint,
): { readonly duration: number; readonly next: () => MatchPlayback } | null {
  switch (playback.stage.kind) {
    case "startScreen":
    case "matchEnd":
      return null;
    case "rally":
      return { duration: point.timeline.duration, next: () => finishRally(playback, point) };
    case "finalPicture":
      return isWaitingForNextPoint(playback)
        ? null
        : {
            duration: isMatchOver(playback) ? LAST_FINAL_PICTURE_TIME : FINAL_PICTURE_TIME,
            next: () => leaveFinalPicture(playback, point),
          };
    case "breakNotice":
      return { duration: BREAK_NOTICE_TIME, next: () => playPoint(playback, point) };
  }
}

/** Lets real time pass. Returns the same playback if nothing moves. */
export function advance(playback: MatchPlayback, seconds: number): MatchPlayback {
  const { point, stage, isPaused, fastForward } = playback;
  if (isPaused || point === null || !isRunning(playback) || !("time" in stage)) {
    return playback;
  }
  const end = stageEnd(playback, point);
  if (end === null) {
    return playback;
  }
  const speed = fastForward === null ? 1 : FAST_FORWARD_SPEED;
  const time = stage.time + seconds * speed;
  if (time < end.duration) {
    return { ...playback, stage: { ...stage, time } };
  }
  // The rest of the time belongs to the next stage, which may have another speed.
  return advance(end.next(), (time - end.duration) / speed);
}

/** The final picture has been seen long enough: whoever moves on does not wait again. */
function withoutWaiting(playback: MatchPlayback): MatchPlayback {
  return isWaitingForNextPoint(playback)
    ? { ...playback, stage: { kind: "finalPicture", time: FINAL_PICTURE_TIME } }
    : playback;
}

/** There is no pause while the match waits for the next point anyway. */
function withoutIdlePause(playback: MatchPlayback): MatchPlayback {
  return playback.isPaused && isWaitingForNextPoint(playback)
    ? { ...playback, isPaused: false }
    : playback;
}

/** Plays the next point in the mode "pointByPoint"; a break is announced first. */
export function requestNextPoint(playback: MatchPlayback): MatchPlayback {
  return playback.point !== null && isWaitingForNextPoint(playback)
    ? leaveFinalPicture(playback, playback.point)
    : playback;
}

export function setMode(playback: MatchPlayback, mode: PlaybackMode): MatchPlayback {
  if (!isRunning(playback) || mode === playback.mode) {
    return playback;
  }
  return withoutIdlePause({ ...withoutWaiting(playback), mode });
}

/** Whether there is still a target ahead; after the last point there is none. */
export function canFastForward(playback: MatchPlayback): boolean {
  return isRunning(playback) && !isMatchOver(playback);
}

/** Starts fast-forward or changes its target; also ends a pause. */
export function fastForwardTo(playback: MatchPlayback, target: FastForwardTarget): MatchPlayback {
  return canFastForward(playback)
    ? { ...withoutWaiting(playback), fastForward: target, isPaused: false }
    : playback;
}

export function cancelFastForward(playback: MatchPlayback): MatchPlayback {
  return playback.fastForward === null
    ? playback
    : withoutIdlePause({ ...playback, fastForward: null });
}

export function setPaused(playback: MatchPlayback, isPaused: boolean): MatchPlayback {
  return isRunning(playback) && !isWaitingForNextPoint(playback)
    ? { ...playback, isPaused }
    : playback;
}

export function skipBreakNotice(playback: MatchPlayback): MatchPlayback {
  return playback.point !== null && playback.stage.kind === "breakNotice" && isRunning(playback)
    ? playPoint({ ...playback, isPaused: false }, playback.point)
    : playback;
}

/** Plays the rest of the match without showing it (Sofort zum Ergebnis). */
export function skipToResult(playback: MatchPlayback): MatchPlayback {
  const { point } = playback;
  if (point === null || !isRunning(playback)) {
    return playback;
  }
  return withEngineError(playback, () => {
    const finishedPoints = [...playback.finishedPoints];
    if (playback.stage.kind === "rally") {
      finishedPoints.push(point);
    }
    let last = point;
    while (last.matchWinningPlayer === null) {
      last = playNextPoint(last.state);
      finishedPoints.push(last);
    }
    return {
      ...playback,
      point: last,
      finishedPoints,
      stage: { kind: "matchEnd" },
      fastForward: null,
      isPaused: false,
    };
  });
}
