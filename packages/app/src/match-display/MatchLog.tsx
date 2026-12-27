import {
  formatPoint,
  markerLines,
  matchLogHeader,
  type PointLogOptions,
} from "@tennis-manager/match-text";
import { memo } from "react";
import { useStore } from "zustand";
import { firstServer } from "./match-playback";
import type { MatchStore } from "./match-store";
import type { PlayedPoint } from "./played-point";

/** The same form as `match-log` without options (docs/design/06-darstellung.md). */
const FORM: PointLogOptions = { withShots: true, withCoordinates: false };

/**
 * The match log (Textprotokoll): every point that is over, the latest one on top. The browser
 * keeps the place of a reader who scrolled down when a point is added above.
 */
export function MatchLog({ store }: { readonly store: MatchStore }) {
  const seed = useStore(store, (playback) => playback.seed);
  const server = useStore(store, firstServer);
  const points = useStore(store, (playback) => playback.finishedPoints);
  return (
    <section className="match-log" aria-label="Textprotokoll">
      {server !== null && <p>{matchLogHeader(seed, server)}</p>}
      {/* Can be focused, so that it can be scrolled with the keyboard. */}
      <ol tabIndex={0} aria-label="Gespielte Punkte">
        {points
          .map((point, index) => <LogEntry key={index} point={point} number={index + 1} />)
          .reverse()}
      </ol>
    </section>
  );
}

/** One point; what ended with it or follows it stands above, as it is newer. */
const LogEntry = memo(function LogEntry({
  point,
  number,
}: {
  readonly point: PlayedPoint;
  readonly number: number;
}) {
  const loggedPoint = { ...point, number };
  // The match goes on after every point but the last one, which has no break anyway.
  const markers = markerLines(loggedPoint, point.matchWinningPlayer !== null);
  return (
    <li>
      {markers.length > 0 && <LogLines className="markers" lines={markers} />}
      <LogLines lines={formatPoint(loggedPoint, FORM).split("\n")} />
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
