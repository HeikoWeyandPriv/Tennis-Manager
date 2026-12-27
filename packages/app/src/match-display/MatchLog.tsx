import {
  markerLines,
  matchLogHeader,
  pointLines,
  type MatchLogDetail,
  type PointProgress,
} from "@tennis-manager/match-text";
import { memo } from "react";
import { useStore } from "zustand";
import { useShallow } from "zustand/react/shallow";
import { firstServer, runningPoint, runningProgress } from "./match-playback";
import type { MatchStore } from "./match-store";
import type { PlayedPoint } from "./played-point";

const DETAILS: readonly { readonly detail: MatchLogDetail; readonly label: string }[] = [
  { detail: "short", label: "Kurz" },
  { detail: "full", label: "Voll" },
];

/**
 * The match log (Textprotokoll): every point, the latest one on top. The running point grows
 * together with the picture (docs/design/06-darstellung.md, "Textprotokoll neben dem Platz").
 * What is new appears on top, so at the top the list shows it without scrolling. The browser
 * keeps the place of a reader who has scrolled down.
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
      <ol tabIndex={0} aria-label="Gespielte Punkte">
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

/**
 * One point: its first line is the title, below it stands the latest line first. What ended
 * with the point or follows it stands above, as it is newer.
 */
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
  const [header, ...others] = pointLines(loggedPoint, detail, progress).map((line, index) => (
    // The key stays with the line when newer ones appear above it; so does a reader's place.
    <LogLine key={index} line={line} />
  ));
  return (
    <li>
      {markers.length > 0 && (
        <div className="markers">
          {markers.map((line, index) => (
            <LogLine key={index} line={line} />
          ))}
        </div>
      )}
      <div>
        {header}
        {others.reverse()}
      </div>
    </li>
  );
});

/** Every line is its own block, so that the rest of a long line can be indented. */
function LogLine({ line }: { readonly line: string }) {
  return <div className="log-line">{line}</div>;
}
