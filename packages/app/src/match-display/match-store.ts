/**
 * State of the match screen (ADR 0005). It only holds the playback, which refers to the match
 * state of the engine; every rule is in `match-playback.ts`.
 */
import { createStore, type StoreApi } from "zustand";
import * as playback from "./match-playback";
import type { FastForwardTarget, MatchPlayback, PlaybackMode } from "./match-playback";
import { randomSeed } from "./seed";

/** What the match screen can do with a match. */
export type MatchActions = {
  /** Chooses the match before it starts. */
  chooseSeed(seed: number): void;
  start(mode: PlaybackMode): void;
  advance(seconds: number): void;
  requestNextPoint(): void;
  setMode(mode: PlaybackMode): void;
  fastForwardTo(target: FastForwardTarget): void;
  cancelFastForward(): void;
  setPaused(isPaused: boolean): void;
  skipBreakNotice(): void;
  skipToResult(): void;
  /** Goes back to the start with another random match. */
  prepareNewMatch(): void;
  /** Goes back to the start of the same match. */
  prepareSameMatch(): void;
};

export type MatchStore = StoreApi<MatchPlayback> & { readonly actions: MatchActions };

export function createMatchStore(createSeed: () => number = randomSeed): MatchStore {
  const store = createStore<MatchPlayback>(() => playback.createPlayback(createSeed()));
  const change = (next: (current: MatchPlayback) => MatchPlayback): void => {
    store.setState(next, true);
  };
  return Object.assign(store, {
    actions: {
      chooseSeed: (seed: number) => {
        change((current) => playback.chooseSeed(current, seed));
      },
      start: (mode: PlaybackMode) => {
        change((current) => playback.start(current, mode));
      },
      advance: (seconds: number) => {
        change((current) => playback.advance(current, seconds));
      },
      requestNextPoint: () => {
        change(playback.requestNextPoint);
      },
      setMode: (mode: PlaybackMode) => {
        change((current) => playback.setMode(current, mode));
      },
      fastForwardTo: (target: FastForwardTarget) => {
        change((current) => playback.fastForwardTo(current, target));
      },
      cancelFastForward: () => {
        change(playback.cancelFastForward);
      },
      setPaused: (isPaused: boolean) => {
        change((current) => playback.setPaused(current, isPaused));
      },
      skipBreakNotice: () => {
        change(playback.skipBreakNotice);
      },
      skipToResult: () => {
        change(playback.skipToResult);
      },
      prepareNewMatch: () => {
        change(() => playback.createPlayback(createSeed()));
      },
      prepareSameMatch: () => {
        change(({ seed }) => playback.createPlayback(seed));
      },
    },
  });
}
