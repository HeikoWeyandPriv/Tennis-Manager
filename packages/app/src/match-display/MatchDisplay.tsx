import { useCallback, useState } from "react";
import { COLORS } from "./colors";
import { MatchCanvas } from "./MatchCanvas";
import "./match-display.css";
import { playNextPoint, startNeutralMatch } from "./played-point";
import { TrailLegend } from "./TrailLegend";

/**
 * Fixed until matches can be started (issue #190): the first five points of this match show
 * a fault, a double fault, a net ball, an out ball, a winner and an ace.
 */
const SEED = 279;

/** Hands the central colors to the style sheet. */
const PAGE_STYLE = {
  color: COLORS.outline,
  backgroundColor: COLORS.page,
  "--button-color": COLORS.button,
} as const;

/** Waiting for the start, playing a point, or showing its final picture. */
type Phase = "ready" | "playing" | "finished";

/** Shows a match from above, one point per click. */
export function MatchDisplay() {
  const [point, setPoint] = useState(() => playNextPoint(startNeutralMatch(SEED)));
  const [phase, setPhase] = useState<Phase>("ready");
  const [hasFailed, setHasFailed] = useState(false);
  const finishPoint = useCallback(() => {
    setPhase("finished");
  }, []);

  const showNextPoint = (): void => {
    if (phase === "finished") {
      try {
        setPoint(playNextPoint(point.state));
      } catch {
        setHasFailed(true);
        return;
      }
    }
    setPhase("playing");
  };
  const isMatchOver = phase === "finished" && point.isMatchOver;

  return (
    <main className="match-display" style={PAGE_STYLE}>
      <MatchCanvas
        timeline={point.timeline}
        isPlaying={phase !== "ready"}
        onFinished={finishPoint}
      />
      <aside>
        <h1>Tennis Manager</h1>
        <button
          type="button"
          onClick={showNextPoint}
          disabled={phase === "playing" || isMatchOver || hasFailed}
        >
          Nächster Punkt
        </button>
        {isMatchOver && <p>Das Match ist zu Ende.</p>}
        {hasFailed && <p role="alert">Der nächste Punkt konnte nicht berechnet werden.</p>}
        <TrailLegend />
      </aside>
    </main>
  );
}
