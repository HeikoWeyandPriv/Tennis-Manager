import {
  markerLines,
  matchLogHeader,
  pointLines,
  type MatchLogDetail,
  type PointProgress,
} from "@tennis-manager/match-text";
import { memo, useLayoutEffect, useRef } from "react";
import { useStore } from "zustand";
import { useShallow } from "zustand/react/shallow";
import { firstServer, runningPoint, runningProgress } from "./match-playback";
import type { MatchStore } from "./match-store";
import type { PlayedPoint } from "./played-point";

const DETAILS: readonly { readonly detail: MatchLogDetail; readonly label: string }[] = [
  { detail: "short", label: "Kurz" },
  { detail: "full", label: "Voll" },
];

/** Pixels by which a place may be missed, because browsers round when they scroll. */
const SCROLL_TOLERANCE = 2;

/**
 * The match log (Textprotokoll): every point, the latest one on top. The running point grows
 * together with the picture (docs/design/06-darstellung.md, "Textprotokoll neben dem Platz").
 */
export function MatchLog({
  store,
  detail,
  onDetailChange,
}: {
  readonly store: MatchStore;
  readonly detail: MatchLogDetail;
  readonly onDetailChange: (detail: MatchLogDetail) => void;
}) {
  const seed = useStore(store, (playback) => playback.seed);
  const server = useStore(store, firstServer);
  const finishedPoints = useStore(store, (playback) => playback.finishedPoints);
  const running = useStore(store, runningPoint);
  // Changes only with a shot and not with every frame.
  const progress = useStore(store, useShallow(runningProgress));
  const points = running === null ? finishedPoints : [...finishedPoints, running];
  const { listRef, updateFollowing } = useFollowedList(points.length, progress, detail);
  return (
    <section className="match-log" aria-label="Textprotokoll">
      <div className="detail" role="radiogroup" aria-labelledby="match-log-detail">
        <span id="match-log-detail">Detailtiefe</span>
        {DETAILS.map(({ detail: option, label }) => (
          <label key={option}>
            <input
              type="radio"
              name="match-log-detail"
              checked={detail === option}
              onChange={() => {
                onDetailChange(option);
              }}
            />
            {label}
          </label>
        ))}
      </div>
      {server !== null && <p>{matchLogHeader(seed, server)}</p>}
      {/* Can be focused, so that it can be scrolled with the keyboard. */}
      <ol ref={listRef} onScroll={updateFollowing} tabIndex={0} aria-label="Gespielte Punkte">
        {points
          .map((point, index) => (
            <LogEntry
              key={index}
              point={point}
              number={index + 1}
              detail={detail}
              progress={point === running ? progress : null}
            />
          ))
          .reverse()}
      </ol>
    </section>
  );
}

/** The latest line of the running point; after the point its last line. */
function latestLine(list: HTMLElement): Element | null {
  return list.querySelector("li:first-child > :last-child > :last-child");
}

/** How far the latest line reaches below the visible part of the list. */
function hiddenBelow(list: HTMLElement): number {
  const line = latestLine(list);
  return line === null
    ? 0
    : line.getBoundingClientRect().bottom - list.getBoundingClientRect().bottom;
}

function isLatestLineVisible(list: HTMLElement): boolean {
  const line = latestLine(list);
  return (
    line !== null &&
    hiddenBelow(list) <= SCROLL_TOLERANCE &&
    line.getBoundingClientRect().top >= list.getBoundingClientRect().top - SCROLL_TOLERANCE
  );
}

/**
 * Keeps the latest shot visible and goes back to the top with every new point, unless the
 * reader has scrolled away. For him the browser keeps the place when lines are added above.
 */
function useFollowedList(
  numberOfPoints: number,
  progress: PointProgress | null,
  detail: MatchLogDetail,
) {
  const listRef = useRef<HTMLOListElement>(null);
  const isFollowing = useRef(true);
  const shownNumber = useRef(0);
  /** The last point that was seen running here; its end stays visible until the next one. */
  const watchedNumber = useRef(0);

  useLayoutEffect(() => {
    const list = listRef.current;
    const isNewPoint = numberOfPoints !== shownNumber.current;
    shownNumber.current = numberOfPoints;
    if (progress !== null) {
      watchedNumber.current = numberOfPoints;
    }
    if (list === null || !isFollowing.current) {
      return;
    }
    if (isNewPoint) {
      list.scrollTop = 0;
    }
    if (watchedNumber.current === numberOfPoints) {
      list.scrollTop += Math.max(0, Math.ceil(hiddenBelow(list)));
    }
  }, [numberOfPoints, progress, detail]);

  const updateFollowing = (): void => {
    const list = listRef.current;
    if (list !== null) {
      isFollowing.current = list.scrollTop <= SCROLL_TOLERANCE || isLatestLineVisible(list);
    }
  };
  return { listRef, updateFollowing };
}

/** One point; what ended with it or follows it stands above, as it is newer. */
const LogEntry = memo(function LogEntry({
  point,
  number,
  detail,
  progress,
}: {
  readonly point: PlayedPoint;
  readonly number: number;
  readonly detail: MatchLogDetail;
  /** `null` when the point is over. */
  readonly progress: PointProgress | null;
}) {
  const loggedPoint = { ...point, number };
  // The log never stops within a match, so no break after its last point has to be left out.
  const markers = progress === null ? markerLines(loggedPoint, false) : [];
  return (
    <li>
      {markers.length > 0 && <LogLines className="markers" lines={markers} />}
      <LogLines lines={pointLines(loggedPoint, detail, progress)} />
    </li>
  );
});

/** Every line is its own block, so that the rest of a long line can be indented. */
function LogLines({
  lines,
  className,
}: {
  readonly lines: readonly string[];
  readonly className?: string;
}) {
  return (
    <div className={className}>
      {lines.map((line, index) => (
        <div key={index} className="log-line">
          {line}
        </div>
      ))}
    </div>
  );
}
