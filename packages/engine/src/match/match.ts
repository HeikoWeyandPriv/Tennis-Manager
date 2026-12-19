/**
 * Match start and step function.
 * See docs/design/01-match-loop.md (counting, serve), ADR 0015 and ADR 0016.
 */
import { createRngStreams, nextInt } from "../rng/rng";
import type {
  MatchConfig,
  MatchEvent,
  MatchInput,
  MatchScore,
  MatchState,
  PerPlayer,
  PlayerId,
  StepResult,
} from "./match-state";
import { assertValidScoringFormat } from "./scoring-format";

const ZERO: PerPlayer = { playerA: 0, playerB: 0 };

// Game rule: first to 4 points with a two-point lead (0/15/30/40, deuce, advantage).
const POINTS_TO_WIN_GAME = 4;
const GAME_LEAD = 2;

function isPlayerId(value: unknown): value is PlayerId {
  return value === "playerA" || value === "playerB";
}

function otherPlayer(player: PlayerId): PlayerId {
  return player === "playerA" ? "playerB" : "playerA";
}

function increment(counts: PerPlayer, player: PlayerId): PerPlayer {
  return { ...counts, [player]: counts[player] + 1 };
}

/**
 * Starts a match. Throws on an invalid scoring format, then no state exists.
 * Without a given first server, the coin toss is drawn once from the match-start stream.
 */
export function startMatch(config: MatchConfig): MatchState {
  assertValidScoringFormat(config.scoringFormat);
  if (config.firstServer !== undefined && !isPlayerId(config.firstServer)) {
    throw new Error(`Invalid first server ${String(config.firstServer)}: expected a known player.`);
  }
  const rngStreams = createRngStreams(config.seed);
  let server: PlayerId;
  let matchStart = rngStreams.matchStart;
  if (config.firstServer === undefined) {
    const draw = nextInt(matchStart, 0, 1);
    server = draw.value === 0 ? "playerA" : "playerB";
    matchStart = draw.rngStream;
  } else {
    server = config.firstServer;
  }
  return {
    scoringFormat: config.scoringFormat,
    score: { points: ZERO, games: ZERO },
    server,
    rngStreams: { ...rngStreams, matchStart },
  };
}

/** Whether `player` has won the game with the given point counts. */
function hasWonGame(points: PerPlayer, player: PlayerId): boolean {
  const own = points[player];
  return own >= POINTS_TO_WIN_GAME && own - points[otherPlayer(player)] >= GAME_LEAD;
}

/**
 * Applies one input. Returns the new state and the events (point, then game);
 * the old state stays unchanged. Throws on an invalid input (caller bug).
 */
export function step(state: MatchState, input: MatchInput): StepResult {
  const raw: unknown = input;
  if (typeof raw !== "object" || raw === null || !("art" in raw)) {
    throw new Error("Invalid input: expected an object with the field 'art'.");
  }
  if (raw.art !== "pointResult") {
    throw new Error(`Unknown input art ${String(raw.art)}: expected 'pointResult'.`);
  }
  const winner: unknown = "winner" in raw ? raw.winner : undefined;
  if (!isPlayerId(winner)) {
    throw new Error(`Unknown player ${String(winner)}: expected 'playerA' or 'playerB'.`);
  }

  const scoreAfterPoint: MatchScore = {
    points: increment(state.score.points, winner),
    games: state.score.games,
  };
  const events: MatchEvent[] = [{ art: "point", winner, score: scoreAfterPoint }];

  if (!hasWonGame(scoreAfterPoint.points, winner)) {
    return { state: { ...state, score: scoreAfterPoint }, events };
  }
  const scoreAfterGame: MatchScore = {
    points: ZERO,
    games: increment(scoreAfterPoint.games, winner),
  };
  events.push({ art: "game", winner, score: scoreAfterGame });
  return {
    state: { ...state, score: scoreAfterGame, server: otherPlayer(state.server) },
    events,
  };
}
