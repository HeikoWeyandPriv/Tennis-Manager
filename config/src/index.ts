/**
 * Balancing values and player templates (ADR 0013). Fixed at build time; the caller passes
 * them to the engine as data. Source of all values: docs/design/balancing.md.
 */
export { BALANCING } from "./balancing";
export { createPlayer, PLAYER_TEMPLATES } from "./player-templates";
export type { PlayerTemplate } from "./player-templates";
