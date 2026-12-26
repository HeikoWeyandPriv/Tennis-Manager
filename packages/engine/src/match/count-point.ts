/**
 * Counting of a played point: score, server, importance and the events of the step.
 * See docs/design/01-match-loop.md (counting, serve, changeover) and ADR 0015.
 * Internal: `step` plays the point and hands it over; tests hand over given points (#172).
 */
import type { SimulatedPoint } from "../point-simulation/simulate-point";
import {
  hasWon,
  increment,
  pointsAfterPoint,
  SET_LEAD,
  TIEBREAK_LEAD,
  TIEBREAK_POINTS_PER_SERVE,
  total,
} from "./counting";
import { computeImportance } from "./importance";
import type { MatchEvent, StepResult } from "./match-event";
import type {
  MatchScore,
  MatchState,
  PerPlayer,
  PlayerId,
  SetResult,
  TiebreakScore,
} from "./match-state";
import { otherPlayer, PLAYER_IDS, zeroPerPlayer } from "./match-state";

// Changeover rhythm, fixed tennis rule (docs/design/01-match-loop.md, "Changeover-Rhythmus"):
// after the 1st game of a set, then every two games; in a tiebreak every 6 points.
const GAMES_PER_CHANGEOVER = 2;
const TIEBREAK_POINTS_PER_CHANGEOVER = 6;

/**
 * A resolved point without its point event: the new state (importance not yet set)
 * and the events that follow the point event. `countPoint` adds the shots and the point event.
 */
type Resolution = { readonly state: MatchState; readonly laterEvents: readonly MatchEvent[] };

/** Server of the next point in the running tiebreak. */
function nextTiebreakServer(tiebreak: TiebreakScore): PlayerId {
  const played = tiebreak.points.playerA + tiebreak.points.playerB;
  // Serve turns: point 0 is turn 0, points 1-2 turn 1, points 3-4 turn 2, ...
  const turn = Math.floor((played + 1) / TIEBREAK_POINTS_PER_SERVE);
  return turn % PLAYER_IDS.length === 0 ? tiebreak.firstServer : otherPlayer(tiebreak.firstServer);
}

/** Both players move to the other court half (docs/design/01-match-loop.md, "Changeover-Rhythmus"). */
function withSwitchedCourtHalves(state: MatchState): MatchState {
  const { playerA, playerB } = state.courtHalves;
  return { ...state, courtHalves: { playerA: playerB, playerB: playerA } };
}

/** A point that did not end the game; in a tiebreak a changeover follows every 6 points. */
function pointOnly(state: MatchState, score: MatchScore, server: PlayerId): Resolution {
  const changeover =
    score.tiebreak !== null && total(score.tiebreak.points) % TIEBREAK_POINTS_PER_CHANGEOVER === 0;
  const next: MatchState = { ...state, score, server };
  return changeover
    ? { state: withSwitchedCourtHalves(next), laterEvents: [{ kind: "changeover", score }] }
    : { state: next, laterEvents: [] };
}

/**
 * Ends a game won by `winningPlayer` (a tiebreak counts as one game). Starts a tiebreak
 * when the games are level at the games per set, and ends the set and the match when
 * the scoring format says so. `tiebreakPoints` are the final tiebreak points if the game
 * was a tiebreak, which always ends the set. All events carry the score of the new state.
 * Events after the point follow game, set, then changeover or set break, or match (ADR 0015).
 */
function finishGame(
  state: MatchState,
  winningPlayer: PlayerId,
  nextServer: PlayerId,
  tiebreakPoints: PerPlayer | null,
): Resolution {
  const { gamesPerSet, setsToWin } = state.scoringFormat;
  const games = increment(state.score.games, winningPlayer);
  const setWon = tiebreakPoints !== null || hasWon(games, winningPlayer, gamesPerSet, SET_LEAD);
  // The players switch court halves after the 1st game of a set, then every two games. At the set end
  // the same rhythm decides whether they switch in the set break (issue #174).
  const switchesCourtHalves = (total(games) - 1) % GAMES_PER_CHANGEOVER === 0;

  if (!setWon) {
    const startsTiebreak = games.playerA === gamesPerSet && games.playerB === gamesPerSet;
    const score: MatchScore = {
      ...state.score,
      points: zeroPerPlayer(),
      games,
      tiebreak: startsTiebreak ? { points: zeroPerPlayer(), firstServer: nextServer } : null,
    };
    const next: MatchState = { ...state, score, server: nextServer };
    const gameEvent: MatchEvent = { kind: "game", winningPlayer, score };
    return switchesCourtHalves
      ? {
          state: withSwitchedCourtHalves(next),
          laterEvents: [gameEvent, { kind: "changeover", score }],
        }
      : { state: next, laterEvents: [gameEvent] };
  }

  const setResult: SetResult = { winningPlayer, games, tiebreak: tiebreakPoints };
  const sets = increment(state.score.sets, winningPlayer);
  const score: MatchScore = {
    points: zeroPerPlayer(),
    games: zeroPerPlayer(),
    sets,
    tiebreak: null,
    setResults: [...state.score.setResults, setResult],
  };
  // The set break replaces the changeover at the set end; after the last set only the match ends.
  const matchOver = sets[winningPlayer] >= setsToWin;
  const next: MatchState = { ...state, score, server: nextServer };
  return {
    state: switchesCourtHalves && !matchOver ? withSwitchedCourtHalves(next) : next,
    laterEvents: [
      { kind: "game", winningPlayer, score },
      { kind: "set", winningPlayer, score, setResult },
      matchOver ? { kind: "match", winningPlayer, score } : { kind: "setBreak", score },
    ],
  };
}

/** Counts a point in a normal game. */
function resolveGamePoint(state: MatchState, winningPlayer: PlayerId): Resolution {
  const points = pointsAfterPoint(state.score.points, winningPlayer);
  if (points !== null) {
    return pointOnly(state, { ...state.score, points }, state.server);
  }
  return finishGame(state, winningPlayer, otherPlayer(state.server), null);
}

/** Counts a point in the running tiebreak (ADR 0015, supplement from #98). */
function resolveTiebreakPoint(
  state: MatchState,
  tiebreak: TiebreakScore,
  winningPlayer: PlayerId,
): Resolution {
  const points = increment(tiebreak.points, winningPlayer);
  if (!hasWon(points, winningPlayer, state.scoringFormat.tiebreakPoints, TIEBREAK_LEAD)) {
    const running: TiebreakScore = { ...tiebreak, points };
    return pointOnly(state, { ...state.score, tiebreak: running }, nextTiebreakServer(running));
  }
  // The player who received first in the tiebreak serves first in the next set.
  return finishGame(state, winningPlayer, otherPlayer(tiebreak.firstServer), points);
}

/**
 * Counts a played point. Returns the new state and the events in the order shots, point,
 * game, set, changeover or set break, or match; the old state stays unchanged.
 */
export function countPoint(state: MatchState, point: SimulatedPoint): StepResult {
  const { winningPlayer, pointEnding, shotCount, shotEvents, rngStreams } = point;
  // The importance belongs to the point just played, so it is taken from the score before it.
  const importance = computeImportance(state);
  const { tiebreak } = state.score;
  const resolution =
    tiebreak === null
      ? resolveGamePoint(state, winningPlayer)
      : resolveTiebreakPoint(state, tiebreak, winningPlayer);
  const next: MatchState = { ...resolution.state, rngStreams, importance };
  return {
    state: next,
    events: [
      ...shotEvents,
      { kind: "point", winningPlayer, score: next.score, importance, pointEnding, shotCount },
      ...resolution.laterEvents,
    ],
  };
}
