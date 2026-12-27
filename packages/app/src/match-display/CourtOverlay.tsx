import { finalScoreText } from "@tennis-manager/match-text";
import { useStore } from "zustand";
import { isRunning } from "./match-playback";
import type { MatchBreak, PlayedPoint } from "./played-point";
import type { MatchStore } from "./match-store";

/** What lies over the court: the notice of a break, or the final score. */
export function CourtOverlay({ store }: { readonly store: MatchStore }) {
  const stage = useStore(store, (playback) => playback.stage.kind);
  const point = useStore(store, (playback) => playback.point);
  // After an error of the engine the notice could not be left any more.
  const isMatchRunning = useStore(store, isRunning);
  if (stage === "breakNotice" && isMatchRunning && point?.matchBreak) {
    return <BreakNotice store={store} matchBreak={point.matchBreak} />;
  }
  return stage === "matchEnd" && point !== null ? <FinalScore store={store} point={point} /> : null;
}

function BreakNotice({
  store,
  matchBreak: { kind, switchesHalves },
}: {
  readonly store: MatchStore;
  readonly matchBreak: MatchBreak;
}) {
  return (
    <div className="court-overlay" role="status">
      {kind === "setBreak" && <p className="headline">Satzpause</p>}
      {switchesHalves && <p className="headline">Seitenwechsel</p>}
      <button type="button" onClick={store.actions.skipBreakNotice}>
        Überspringen
      </button>
    </div>
  );
}

function FinalScore({
  store,
  point: { state, matchWinningPlayer },
}: {
  readonly store: MatchStore;
  readonly point: PlayedPoint;
}) {
  const seed = useStore(store, (playback) => playback.seed);
  if (matchWinningPlayer === null) {
    return null;
  }
  return (
    <section className="court-overlay" aria-label="Endstand">
      <p className="headline">{finalScoreText(matchWinningPlayer, state.score)}</p>
      <p>{`Seed ${String(seed)}`}</p>
      <div className="buttons">
        <button type="button" onClick={store.actions.prepareNewMatch}>
          Neues Match
        </button>
        <button type="button" onClick={store.actions.prepareSameMatch}>
          Gleiches Match
        </button>
      </div>
    </section>
  );
}
