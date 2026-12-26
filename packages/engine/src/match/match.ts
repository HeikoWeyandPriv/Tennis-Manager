/**
 * Match start and step function.
 * See docs/design/01-match-loop.md (counting, serve), ADR 0015 and ADR 0016.
 */
import type { Balancing } from "../balancing/balancing";
import { assertValidPlayer, copyPlayer } from "../player/player";
import type { PointEnding, ShotEvent } from "../point-simulation/shot-event";
import { simulatePoint } from "../point-simulation/simulate-point";
import { createRngStreams, nextInt, type RngStreams } from "../rng/rng";
import {
  hasWon,
  increment,
  pointsAfterPoint,
  serviceSideOf,
  SET_LEAD,
  TIEBREAK_LEAD,
  TIEBREAK_POINTS_PER_SERVE,
  total,
} from "./counting";
import { computeImportance, IMPORTANCE } from "./importance";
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

/** Result of one step: the new state and the events in order (ADR 0015). */
export type StepResult = { readonly state: MatchState; readonly events: readonly MatchEvent[] };

// Changeover rhythm, fixed tennis rule (docs/design/01-match-loop.md, "Changeover-Rhythmus"):
// after the 1st game of a set, then every two games; in a tiebreak every 6 points.
const GAMES_PER_CHANGEOVER = 2;
const TIEBREAK_POINTS_PER_CHANGEOVER = 6;

/**
 * A resolved point without its point event: the new state (importance not yet set)
 * and the events that follow the point event. `step` adds the point event.
 */
type Resolution = { readonly state: MatchState; readonly laterEvents: readonly MatchEvent[] };

/** A point before it is counted, played by the engine or given from outside. */
type UncountedPoint = {
  readonly winningPlayer: PlayerId;
  readonly pointEnding: PointEnding | null;
  readonly shotEvents: readonly ShotEvent[];
  readonly rngStreams: RngStreams;
};

/** Checks both players and copies them for the match state. */
function readPlayers(players: MatchConfig["players"]): MatchState["players"] {
  const raw: unknown = players;
  if (typeof raw !== "object" || raw === null) {
    throw new Error(`Invalid players ${String(raw)}: expected an object with both players.`);
  }
  for (const id of PLAYER_IDS) {
    assertValidPlayer(players[id]);
  }
  return { playerA: copyPlayer(players.playerA), playerB: copyPlayer(players.playerB) };
}

/**
 * Copies the balancing values for the match state. Only a missing object is rejected: the
 * compiler ensures completeness, the tests of the configuration check ranges (ADR 0013).
 */
function readBalancing(balancing: Balancing): Balancing {
  const raw: unknown = balancing;
  if (typeof raw !== "object" || raw === null) {
    throw new Error(`Invalid balancing values ${String(raw)}: expected an object.`);
  }
  // Plain data like the whole state (ADR 0003), so JSON copies it completely.
  const copy: Balancing = JSON.parse(JSON.stringify(balancing));
  return copy;
}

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
  const players = readPlayers(config.players);
  const balancing = readBalancing(config.balancing);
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
    players,
    balancing,
    score: {
      points: zeroPerPlayer(),
      games: zeroPerPlayer(),
      sets: zeroPerPlayer(),
      tiebreak: null,
      setResults: [],
    },
    server,
    // Fixed start, independent of the coin toss (docs/design/01-match-loop.md, "Match-Konfiguration").
    courtHalves: { playerA: "lower", playerB: "upper" },
    importance: IMPORTANCE.normal,
    rngStreams: { ...rngStreams, matchStart },
  };
}

/** Throws unless the input is valid; takes `unknown` because it may come from JSON. */
function assertValidInput(input: unknown): void {
  if (typeof input !== "object" || input === null || !("kind" in input)) {
    throw new Error("Invalid input: expected an object with the field 'kind'.");
  }
  if (input.kind === "playPoint") {
    const flag: unknown =
      "withIntermediateValues" in input ? input.withIntermediateValues : undefined;
    if (flag !== undefined && typeof flag !== "boolean") {
      throw new Error(`Invalid withIntermediateValues ${String(flag)}: expected a boolean.`);
    }
    return;
  }
  if (input.kind !== "pointResult") {
    throw new Error(
      `Unknown input kind ${String(input.kind)}: expected 'playPoint' or 'pointResult'.`,
    );
  }
  const winningPlayer: unknown = "winningPlayer" in input ? input.winningPlayer : undefined;
  if (!isPlayerId(winningPlayer)) {
    throw new Error(
      `Unknown player ${String(winningPlayer)}: expected one of ${PLAYER_IDS.join(", ")}.`,
    );
  }
}

/** Plays the next point, or takes its given winner; nothing is counted yet. */
function resolveInput(state: MatchState, input: MatchInput): UncountedPoint {
  if (input.kind === "pointResult") {
    return {
      winningPlayer: input.winningPlayer,
      pointEnding: null,
      shotEvents: [],
      rngStreams: state.rngStreams,
    };
  }
  return simulatePoint(
    {
      players: state.players,
      server: state.server,
      serverHalf: state.courtHalves[state.server],
      serviceSide: serviceSideOf(state.score),
      rngStreams: state.rngStreams,
      withIntermediateValues: input.withIntermediateValues === true,
    },
    state.balancing,
  );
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

/** A point that did not end the game; in a tiebreak a changeover follows every 6 points. */
function pointOnly(state: MatchState, score: MatchScore, server: PlayerId): Resolution {
  const changeover =
    score.tiebreak !== null && total(score.tiebreak.points) % TIEBREAK_POINTS_PER_CHANGEOVER === 0;
  return {
    state: { ...state, score, server },
    laterEvents: changeover ? [{ kind: "changeover", score }] : [],
  };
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

  if (!setWon) {
    const startsTiebreak = games.playerA === gamesPerSet && games.playerB === gamesPerSet;
    const score: MatchScore = {
      ...state.score,
      points: zeroPerPlayer(),
      games,
      tiebreak: startsTiebreak ? { points: zeroPerPlayer(), firstServer: nextServer } : null,
    };
    // After the 1st game of a set, then every two games (the tiebreak start is game 12: none).
    const laterEvents: MatchEvent[] = [{ kind: "game", winningPlayer, score }];
    if ((total(games) - 1) % GAMES_PER_CHANGEOVER === 0) {
      laterEvents.push({ kind: "changeover", score });
    }
    return { state: { ...state, score, server: nextServer }, laterEvents };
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
  return {
    state: { ...state, score, server: nextServer },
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
 * Applies one input. Returns the new state and the events in the order shots,
 * point, game, set, changeover or set break, or match; the old state stays unchanged.
 * Throws on an invalid input, also any input after the match end: it is a programming error
 * of the caller (ADR 0015, code-conventions.md §3). Also throws if the rally does not end
 * (see `simulatePoint`).
 */
export function step(state: MatchState, input: MatchInput): StepResult {
  assertValidInput(input);
  if (isMatchOver(state)) {
    const { sets } = state.score;
    throw new Error(
      `Invalid input: the match is over at sets ${String(sets.playerA)}:${String(sets.playerB)} ` +
        `(sets to win: ${String(state.scoringFormat.setsToWin)}); no further input is accepted.`,
    );
  }
  const { winningPlayer, pointEnding, shotEvents, rngStreams } = resolveInput(state, input);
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
      { kind: "point", winningPlayer, score: next.score, importance, pointEnding },
      ...resolution.laterEvents,
    ],
  };
}
