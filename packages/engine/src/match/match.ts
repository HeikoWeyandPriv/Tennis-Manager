/**
 * Match start and step function.
 * See docs/design/01-match-loop.md (counting, serve), ADR 0015 and ADR 0016.
 */
import type { Balancing } from "../balancing/balancing";
import { assertValidPlayer, copyPlayer } from "../player/player";
import { simulatePoint } from "../point-simulation/simulate-point";
import { createRngStreams, nextInt } from "../rng/rng";
import { countPoint } from "./count-point";
import { serviceSideOf } from "./counting";
import { IMPORTANCE } from "./importance";
import type { MatchConfig } from "./match-config";
import type { StepResult } from "./match-event";
import type { MatchInput } from "./match-input";
import type { MatchState, PlayerId } from "./match-state";
import { isPlayerId, PLAYER_IDS, zeroPerPlayer } from "./match-state";
import { assertValidScoringFormat } from "./scoring-format";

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
  if (input.kind !== "playPoint") {
    throw new Error(`Unknown input kind ${String(input.kind)}: expected 'playPoint'.`);
  }
  const flag: unknown =
    "withIntermediateValues" in input ? input.withIntermediateValues : undefined;
  if (flag !== undefined && typeof flag !== "boolean") {
    throw new Error(`Invalid withIntermediateValues ${String(flag)}: expected a boolean.`);
  }
}

/** True once a player has won the sets needed for the match (docs/design/01-match-loop.md). */
function isMatchOver(state: MatchState): boolean {
  return PLAYER_IDS.some((player) => state.score.sets[player] >= state.scoringFormat.setsToWin);
}

/**
 * Applies one input: plays the next point and counts it. Returns the new state and the
 * events in the order shots, point, game, set, changeover or set break, or match; the old
 * state stays unchanged. Throws on an invalid input, also any input after the match end: it
 * is a programming error of the caller (ADR 0015, code-conventions.md §3). Also throws if
 * the rally does not end (see `simulatePoint`).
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
  const point = simulatePoint(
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
  return countPoint(state, point);
}
