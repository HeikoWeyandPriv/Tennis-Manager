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
    score: { points: zeroPerPlayer(), games: zeroPerPlayer() },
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

/**
 * Applies one input. Returns the new state and the events (point, then game);
 * the old state stays unchanged. Throws on an invalid input: it is a programming
 * error of the caller (ADR 0015, code-conventions.md §3).
 */
export function step(state: MatchState, input: MatchInput): StepResult {
  const winningPlayer = readPointResult(input);
  const points = pointsAfterPoint(state.score.points, winningPlayer);

  if (points !== null) {
    const score: MatchScore = { points, games: state.score.games };
    return {
      state: { ...state, score },
      events: [{ kind: "point", winningPlayer, score }],
    };
  }
  const score: MatchScore = {
    points: zeroPerPlayer(),
    games: { ...state.score.games, [winningPlayer]: state.score.games[winningPlayer] + 1 },
  };
  return {
    state: { ...state, score, server: otherPlayer(state.server) },
    events: [
      { kind: "point", winningPlayer, score },
      { kind: "game", winningPlayer, score },
    ],
  };
}
