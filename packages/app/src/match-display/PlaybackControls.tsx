import { INVALID_SEED_TEXT, parseSeed } from "@tennis-manager/match-text";
import { useState } from "react";
import { useStore } from "zustand";
import {
  canFastForward,
  isRunning,
  isWaitingForNextPoint,
  type FastForwardTarget,
  type PlaybackMode,
} from "./match-playback";
import type { MatchStore } from "./match-store";

const MODES: readonly { readonly mode: PlaybackMode; readonly label: string }[] = [
  { mode: "continuous", label: "Durchlaufen" },
  { mode: "pointByPoint", label: "Punkt für Punkt" },
];
const TARGETS: readonly { readonly target: FastForwardTarget; readonly label: string }[] = [
  { target: "game", label: "Aufschlagspiel" },
  { target: "set", label: "Satz" },
  { target: "match", label: "Match" },
];

type PlaybackControlsProps = {
  readonly store: MatchStore;
  /** `false` if there is no picture to watch. */
  readonly canStart: boolean;
};

/** The buttons for the current stage: start, watch, fast-forward (docs/design/01-match-loop.md). */
export function PlaybackControls({ store, canStart }: PlaybackControlsProps) {
  const isOnStartScreen = useStore(store, ({ stage }) => stage.kind === "startScreen");
  const hasFailed = useStore(store, ({ error }) => error !== null);
  const isMatchRunning = useStore(store, isRunning);
  const { actions } = store;

  if (hasFailed) {
    return (
      <div>
        <p role="alert">Der nächste Punkt konnte nicht berechnet werden.</p>
        <button type="button" onClick={actions.prepareNewMatch}>
          Neues Match
        </button>
      </div>
    );
  }
  if (isOnStartScreen) {
    return <StartControls store={store} canStart={canStart} />;
  }
  return isMatchRunning ? <RunningControls store={store} /> : null;
}

/** Seed and mode of the next match. A random seed is filled in and can be replaced. */
function StartControls({ store, canStart }: PlaybackControlsProps) {
  const [seedText, setSeedText] = useState(() => String(store.getState().seed));
  const isValidSeed = parseSeed(seedText) !== null;
  const { actions } = store;
  return (
    <section aria-labelledby="start-title">
      <h2 id="start-title">Match starten</h2>
      <label className="seed">
        Seed
        <input
          type="text"
          inputMode="numeric"
          value={seedText}
          aria-invalid={!isValidSeed}
          aria-describedby={isValidSeed ? undefined : "seed-problem"}
          onChange={({ target }) => {
            setSeedText(target.value);
            const seed = parseSeed(target.value);
            if (seed !== null) {
              actions.chooseSeed(seed);
            }
          }}
        />
      </label>
      {!isValidSeed && (
        <p id="seed-problem" role="alert">
          {INVALID_SEED_TEXT}
        </p>
      )}
      <div className="buttons">
        {MODES.map(({ mode, label }) => (
          <button
            key={mode}
            type="button"
            disabled={!canStart || !isValidSeed}
            onClick={() => {
              actions.start(mode);
            }}
          >
            {label}
          </button>
        ))}
      </div>
    </section>
  );
}

function RunningControls({ store }: { readonly store: MatchStore }) {
  const mode = useStore(store, (playback) => playback.mode);
  const fastForward = useStore(store, (playback) => playback.fastForward);
  const isPaused = useStore(store, (playback) => playback.isPaused);
  const isWaiting = useStore(store, isWaitingForNextPoint);
  const hasTarget = useStore(store, canFastForward);
  const { actions } = store;
  return (
    <>
      <div className="buttons">
        <button
          type="button"
          disabled={isWaiting}
          onClick={() => {
            actions.setPaused(!isPaused);
          }}
        >
          {isPaused ? "Weiter" : "Pause"}
        </button>
        {mode === "pointByPoint" && (
          <button type="button" disabled={!isWaiting} onClick={actions.requestNextPoint}>
            Nächster Punkt
          </button>
        )}
      </div>
      <fieldset>
        <legend>Ablauf</legend>
        {MODES.map(({ mode: option, label }) => (
          <label key={option}>
            <input
              type="radio"
              name="playback-mode"
              checked={mode === option}
              onChange={() => {
                actions.setMode(option);
              }}
            />
            {label}
          </label>
        ))}
      </fieldset>
      <section aria-labelledby="fast-forward-title">
        <h2 id="fast-forward-title">Vorspulen bis Ende von</h2>
        <div className="buttons">
          {TARGETS.map(({ target, label }) => (
            <button
              key={target}
              type="button"
              disabled={!hasTarget}
              aria-pressed={fastForward === target}
              onClick={() => {
                actions.fastForwardTo(target);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="buttons">
          <button type="button" disabled={fastForward === null} onClick={actions.cancelFastForward}>
            Vorspulen abbrechen
          </button>
          <button type="button" onClick={actions.skipToResult}>
            Sofort zum Ergebnis
          </button>
        </div>
      </section>
    </>
  );
}
