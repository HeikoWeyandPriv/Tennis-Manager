/**
 * Balancing values, player templates and test players (ADR 0013). Fixed at build time; the caller passes
 * them to the engine as data. Source of all values: docs/design/balancing.md.
 */
export { BALANCING } from "./balancing";
export { createPlayer, PLAYER_TEMPLATES } from "./player-templates";
export type { PlayerTemplate } from "./player-templates";
export {
  attributeNames,
  createEvenPlayer,
  createVariedPlayer,
  EFFECTIVE_ATTRIBUTES,
  TEST_PLAYER_STRENGTHS,
  TEST_PLAYER_VARIATION,
  withAttribute,
} from "./test-players";
export type { AttributeName, RandomSource, RankRange } from "./test-players";
