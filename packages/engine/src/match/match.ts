/**
 * Match start and step function.
 * See docs/design/01-match-loop.md (counting, serve), ADR 0015 and ADR 0016.
 */
import { createRngStreams, nextInt } from "../rng/rng";
import type { MatchConfig } from "./match-config";
import type { MatchEvent } from "./match-event";
import type { MatchInput } from "./match-input";
import type { MatchScore, MatchState, PerPlayer, PlayerId } from "./match-state";
import { isPlayerId, otherPlayer, PLAYER_IDS, zeroPerPlayer } from "./match-state";
import { assertValidScoringFormat } from "./scoring-format";

// Fixed tennis rules for a game, not balancing values (code-conventions.md, §4):
// first to 4 points with a two-point lead; 3 points (40) each is deuce.
const POINTS_TO_WIN_GAME = 4;
const GAME_LEAD = 2;
const DEUCE_POINTS = 3;
// Fixed tennis rules for sets and tiebreaks: a two-lead is needed for a set and
// a tiebreak; the server changes after the first and then after every two tiebreak points.
const SET_LEAD = 2;
const TIEBREAK_LEAD = 2;
const TIEBREAK_SERVE_CHANGE_INTERVAL = 2;

/** Result of one step: the new state and the events in order (ADR 0015). */
export type StepResult = { readonly state: MatchState; readonly events: readonly MatchEvent[] };

/**
 * Starts a match. Throws on an invalid configuration, then no state exists.
 * Without a given first server, the coin toss is drawn once from the match-start stream.
 */
export function startMatch(config: MatchConfig): MatchState {
  const raw: unknown = config;
  if (typeof raw !== "object" || raw === null) {
    throw new Error(`Invalid match configuration ${String(raw)}: expected an object.`);
  }
  assertValidScoringFormat(config.scoringFormat);
  if (config.firstServer !== undefined && !isPlayerId(config.firstServer)) {
    throw new Error(`Invalid first server ${String(config.firstServer)}: expected a known player.`);
  }
  const rngStreams = createRngStreams(config.seed);
  let server: PlayerId;
  let matchStart = rngStreams.matchStart;
  if (config.firstServer === undefined) {
    const coinToss = nextInt(matchStart, 0, PLAYER_IDS.length - 1);
    server = coinToss.value === 0 ? PLAYER_IDS[0] : PLAYER_IDS[1];
    matchStart = coinToss.rngStream;
  } else {
    server = config.firstServer;
  }
  return {
    // Copied so that the state never shares objects with the caller.
    scoringFormat: { ...config.scoringFormat },
    score: {
      points: zeroPerPlayer(),
      games: zeroPerPlayer(),
      sets: zeroPerPlayer(),
      tiebreak: null,
    },
    server,
    rngStreams: { ...rngStreams, matchStart },
  };
}

/**
 * Points after `winningPlayer` wins a point, or `null` if the point wins the game.
 * Points stay within 0 to 4: losing the advantage at 4:3 goes back to deuce 3:3.
 */
function pointsAfterPoint(points: PerPlayer, winningPlayer: PlayerId): PerPlayer | null {
  const opponent = otherPlayer(winningPlayer);
  const own = points[winningPlayer] + 1;
  const other = points[opponent];
  if (own >= POINTS_TO_WIN_GAME && own - other >= GAME_LEAD) {
    return null;
  }
  if (own === POINTS_TO_WIN_GAME && other === POINTS_TO_WIN_GAME) {
    return { ...points, [winningPlayer]: DEUCE_POINTS, [opponent]: DEUCE_POINTS };
  }
  return { ...points, [winningPlayer]: own };
}

/** Validates an input that may come from JSON and returns the winning player. */
function readPointResult(input: unknown): PlayerId {
  if (typeof input !== "object" || input === null || !("kind" in input)) {
    throw new Error("Invalid input: expected an object with the field 'kind'.");
  }
  if (input.kind !== "pointResult") {
    throw new Error(`Unknown input kind ${String(input.kind)}: expected 'pointResult'.`);
  }
  const winningPlayer: unknown = "winningPlayer" in input ? input.winningPlayer : undefined;
  if (!isPlayerId(winningPlayer)) {
    throw new Error(
      `Unknown player ${String(winningPlayer)}: expected one of ${PLAYER_IDS.join(", ")}.`,
    );
  }
  return winningPlayer;
}

/** True once a player has won the sets needed for the match (docs/design/01-match-loop.md). */
function isMatchOver(state: MatchState): boolean {
  return PLAYER_IDS.some((player) => state.score.sets[player] >= state.scoringFormat.setsToWin);
}

/** True if `winningPlayer` has at least `target` and a lead of `lead` over the opponent. */
function hasWon(counts: PerPlayer, winningPlayer: PlayerId, target: number, lead: number): boolean {
  const own = counts[winningPlayer];
  return own >= target && own - counts[otherPlayer(winningPlayer)] >= lead;
}

/** Adds one to the count of `player`. */
function increment(counts: PerPlayer, player: PlayerId): PerPlayer {
  return { ...counts, [player]: counts[player] + 1 };
}

/**
 * Server of the next tiebreak point: it changes after the first point and then after
 * every two points, i.e. after an odd number of played tiebreak points.
 */
function tiebreakServerAfter(server: PlayerId, tiebreak: PerPlayer): PlayerId {
  const played = tiebreak.playerA + tiebreak.playerB;
  return played % TIEBREAK_SERVE_CHANGE_INTERVAL === 1 ? otherPlayer(server) : server;
}

/**
 * Server of the set after a tiebreak: the player who received first in the tiebreak.
 * `server` serves the last tiebreak point, which was the point with index `played - 1`
 * before it was counted; the first server serves at indices 0, 3, 4, 7, 8 ...
 */
function serverAfterTiebreak(server: PlayerId, playedBefore: number): PlayerId {
  const firstServerServes = [0, 3].includes(playedBefore % (2 * TIEBREAK_SERVE_CHANGE_INTERVAL));
  const firstServer = firstServerServes ? server : otherPlayer(server);
  return otherPlayer(firstServer);
}

/** Result of a point that did not end the game. */
function continueGame(
  state: MatchState,
  score: MatchScore,
  winningPlayer: PlayerId,
  server: PlayerId = state.server,
): StepResult {
  return {
    state: { ...state, score, server },
    events: [{ kind: "point", winningPlayer, score }],
  };
}

/**
 * Ends a game (a tiebreak counts as one): counts it, starts a tiebreak at games level,
 * ends the set and the match when the format says so. Events: point, game, set, match.
 */
function endGame(
  state: MatchState,
  winningPlayer: PlayerId,
  server: PlayerId,
  endedByTiebreak: boolean,
): StepResult {
  const { gamesPerSet } = state.scoringFormat;
  const games = increment(state.score.games, winningPlayer);
  const scoreAfterGame: MatchScore = {
    ...state.score,
    points: zeroPerPlayer(),
    games,
    tiebreak: null,
  };
  const events: MatchEvent[] = [
    { kind: "point", winningPlayer, score: scoreAfterGame },
    { kind: "game", winningPlayer, score: scoreAfterGame },
  ];
  const setWon = endedByTiebreak || hasWon(games, winningPlayer, gamesPerSet, SET_LEAD);
  if (!setWon) {
    const startsTiebreak = games.playerA === gamesPerSet && games.playerB === gamesPerSet;
    const score = startsTiebreak
      ? { ...scoreAfterGame, tiebreak: zeroPerPlayer() }
      : scoreAfterGame;
    return { state: { ...state, score, server }, events };
  }
  const sets = increment(state.score.sets, winningPlayer);
  const scoreAfterSet: MatchScore = { ...scoreAfterGame, games: zeroPerPlayer(), sets };
  events.push({ kind: "set", winningPlayer, score: scoreAfterSet, games });
  if (sets[winningPlayer] >= state.scoringFormat.setsToWin) {
    events.push({ kind: "match", winningPlayer, score: scoreAfterSet });
  }
  return { state: { ...state, score: scoreAfterSet, server }, events };
}

/** Counts a point in a normal game. */
function stepGame(state: MatchState, winningPlayer: PlayerId): StepResult {
  const points = pointsAfterPoint(state.score.points, winningPlayer);
  if (points !== null) {
    return continueGame(state, { ...state.score, points }, winningPlayer);
  }
  return endGame(state, winningPlayer, otherPlayer(state.server), false);
}

/** Counts a point in the running tiebreak (ADR 0015, supplement from #98). */
function stepTiebreak(state: MatchState, tiebreak: PerPlayer, winningPlayer: PlayerId): StepResult {
  const counted = increment(tiebreak, winningPlayer);
  if (!hasWon(counted, winningPlayer, state.scoringFormat.tiebreakPoints, TIEBREAK_LEAD)) {
    const server = tiebreakServerAfter(state.server, counted);
    const score = { ...state.score, tiebreak: counted };
    return continueGame(state, score, winningPlayer, server);
  }
  const playedBefore = tiebreak.playerA + tiebreak.playerB;
  return endGame(state, winningPlayer, serverAfterTiebreak(state.server, playedBefore), true);
}

/**
 * Applies one input. Returns the new state and the events in the order
 * point, game, set, match; the old state stays unchanged. Throws on an invalid
 * input, also any input after the match end: it is a programming error of the
 * caller (ADR 0015, code-conventions.md §3).
 */
export function step(state: MatchState, input: MatchInput): StepResult {
  const winningPlayer = readPointResult(input);
  if (isMatchOver(state)) {
    throw new Error("Invalid input: the match is over, no further input is accepted.");
  }
  const { tiebreak } = state.score;
  return tiebreak === null
    ? stepGame(state, winningPlayer)
    : stepTiebreak(state, tiebreak, winningPlayer);
}
