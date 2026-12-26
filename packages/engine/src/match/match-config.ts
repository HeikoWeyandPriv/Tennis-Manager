/**
 * Match configuration (docs/design/01-match-loop.md, "Match-Konfiguration").
 */
import type { Balancing } from "../balancing/balancing";
import type { Player } from "../player/player";
import type { PlayerId } from "./match-state";
import type { ScoringFormat } from "./scoring-format";

/** Complete input to start a match. The match keeps its own copy of everything. */
export type MatchConfig = {
  readonly scoringFormat: ScoringFormat;
  /** The engine knows no names; the caller maps the ids to them (ADR 0015). */
  readonly players: { readonly [P in PlayerId]: Player };
  readonly balancing: Balancing;
  readonly seed: number;
  /** For tests and mass tests only; without it the coin toss decides. */
  readonly firstServer?: PlayerId;
};
