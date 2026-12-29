/**
 * Public interface: German texts about a match (score, final score, match log) and reading a
 * typed seed, shared by app and tools (ADR 0020).
 */
export {
  formatPoint,
  markerLines,
  matchLogHeader,
  pointLines,
  SHOT_TYPE_LABEL,
  type LoggedPoint,
  type MatchLogDetail,
  type PointLogOptions,
  type PointProgress,
} from "./match-log";
export {
  countPairText,
  finalScoreText,
  PLAYER_LABEL,
  playerPointsText,
  playerSetGamesText,
  pointsText,
  setResultText,
} from "./score-text";
export { INVALID_SEED_TEXT, parseSeed } from "./seed-text";
