/**
 * Match start and step function.
 * See docs/design/01-match-loop.md (counting, serve), ADR 0015 and ADR 0016.
 */
import { createRngStreams, nextInt } from "../rng/rng";
import type { MatchConfig } from "./match-config";
import type { MatchEvent } from "./match-event";
import type { MatchInput } from "./match-input";
import type {
  MatchScore,
  MatchState,
  PerPlayer,
  PlayerId,
  SetResult,
  TiebreakScore,
} from "./match-state";
import { isPlayerId, otherPlayer, PLAYER_IDS, zeroPerPlayer } from "./match-state";
import { assertValidScoringFormat } from "./scoring-format";

// Fixed tennis rules, not balancing values (code-conventions.md, §4), see
// docs/design/01-match-loop.md ("Zählung"):
// a game is won with 4 points and a two-point lead; 3 points (40) each is deuce.
const POINTS_TO_WIN_GAME = 4;
const GAME_LEAD = 2;
const DEUCE_POINTS = 3;
// A set needs a two-game lead, a tiebreak a two-point lead.
const SET_LEAD = 2;
const TIEBREAK_LEAD = 2;
// In a tiebreak the first server serves one point, then each player serves two points.
const TIEBREAK_POINTS_PER_SERVE = 2;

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
      setResults: [],
    },
    server,
    rngStreams: { ...rngStreams, matchStart },
  };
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
 * Points after `winningPlayer` wins a point, or `null` if the point wins the game.
 * Points stay within 0 to 4: losing the advantage at 4:3 goes back to deuce 3:3.
 */
function pointsAfterPoint(points: PerPlayer, winningPlayer: PlayerId): PerPlayer | null {
  const counted = increment(points, winningPlayer);
  if (hasWon(counted, winningPlayer, POINTS_TO_WIN_GAME, GAME_LEAD)) {
    return null;
  }
  const opponent = otherPlayer(winningPlayer);
  if (counted[winningPlayer] === POINTS_TO_WIN_GAME && counted[opponent] === POINTS_TO_WIN_GAME) {
    return { ...counted, [winningPlayer]: DEUCE_POINTS, [opponent]: DEUCE_POINTS };
  }
  return counted;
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

/** Server of the next point in the running tiebreak. */
function nextTiebreakServer(tiebreak: TiebreakScore): PlayerId {
  const played = tiebreak.points.playerA + tiebreak.points.playerB;
  // Serve turns: point 0 is turn 0, points 1-2 turn 1, points 3-4 turn 2, ...
  const turn = Math.floor((played + 1) / TIEBREAK_POINTS_PER_SERVE);
  return turn % PLAYER_IDS.length === 0 ? tiebreak.firstServer : otherPlayer(tiebreak.firstServer);
}

/** A point that did not end the game: one point event with the new score. */
function pointOnly(
  state: MatchState,
  winningPlayer: PlayerId,
  score: MatchScore,
  server: PlayerId,
): StepResult {
  return { state: { ...state, score, server }, events: [{ kind: "point", winningPlayer, score }] };
}

/**
 * Ends a game won by `winningPlayer` (a tiebreak counts as one game). Starts a tiebreak
 * when the games are level at the games per set, and ends the set and the match when
 * the scoring format says so. `tiebreakPoints` are the final tiebreak points if the game
 * was a tiebreak, which always ends the set. All events carry the score of the new state.
 */
function finishGame(
  state: MatchState,
  winningPlayer: PlayerId,
  nextServer: PlayerId,
  tiebreakPoints: PerPlayer | null,
): StepResult {
  const { gamesPerSet, setsToWin } = state.scoringFormat;
  const games = increment(state.score.games, winningPlayer);
  const setWon = tiebreakPoints !== null || hasWon(games, winningPlayer, gamesPerSet, SET_LEAD);

  if (!setWon) {
    const startsTiebreak = games.playerA === gamesPerSet && games.playerB === gamesPerSet;
    const score: MatchScore = {
      ...state.score,
      points: zeroPerPlayer(),
      games,
      tiebreak: startsTiebreak ? { points: zeroPerPlayer(), firstServer: nextServer } : null,
    };
    return {
      state: { ...state, score, server: nextServer },
      events: [
        { kind: "point", winningPlayer, score },
        { kind: "game", winningPlayer, score },
      ],
    };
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
  const events: MatchEvent[] = [
    { kind: "point", winningPlayer, score },
    { kind: "game", winningPlayer, score },
    { kind: "set", winningPlayer, score, setResult },
  ];
  if (sets[winningPlayer] >= setsToWin) {
    events.push({ kind: "match", winningPlayer, score });
  }
  return { state: { ...state, score, server: nextServer }, events };
}

/** Counts a point in a normal game. */
function stepGame(state: MatchState, winningPlayer: PlayerId): StepResult {
  const points = pointsAfterPoint(state.score.points, winningPlayer);
  if (points !== null) {
    return pointOnly(state, winningPlayer, { ...state.score, points }, state.server);
  }
  return finishGame(state, winningPlayer, otherPlayer(state.server), null);
}

/** Counts a point in the running tiebreak (ADR 0015, supplement from #98). */
function stepTiebreak(
  state: MatchState,
  tiebreak: TiebreakScore,
  winningPlayer: PlayerId,
): StepResult {
  const points = increment(tiebreak.points, winningPlayer);
  if (!hasWon(points, winningPlayer, state.scoringFormat.tiebreakPoints, TIEBREAK_LEAD)) {
    const running: TiebreakScore = { ...tiebreak, points };
    const score: MatchScore = { ...state.score, tiebreak: running };
    return pointOnly(state, winningPlayer, score, nextTiebreakServer(running));
  }
  // The player who received first in the tiebreak serves first in the next set.
  return finishGame(state, winningPlayer, otherPlayer(tiebreak.firstServer), points);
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
    const { sets } = state.score;
    throw new Error(
      `Invalid input: the match is over at sets ${String(sets.playerA)}:${String(sets.playerB)} ` +
        `(sets to win: ${String(state.scoringFormat.setsToWin)}); no further input is accepted.`,
    );
  }
  const { tiebreak } = state.score;
  return tiebreak === null
    ? stepGame(state, winningPlayer)
    : stepTiebreak(state, tiebreak, winningPlayer);
}
