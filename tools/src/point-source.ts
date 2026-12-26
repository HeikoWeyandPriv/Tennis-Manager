// Test point source (Test-Punktquelle) for M1: a stand-in that gives the engine the input
// "point result" from outside. It is a helper in tools/, not part of the engine, and goes
// away with issue #172 (docs/design/README.md, "M1-Präzisierungen (Issue #94)").
import { createRngStreams, nextFloat } from "@tennis-manager/engine";
import type { PlayerId, RngStream } from "@tennis-manager/engine";

/** The opponent of the given player (the engine keeps its own copy internal). */
export function otherPlayer(player: PlayerId): PlayerId {
  return player === "playerA" ? "playerB" : "playerA";
}

/**
 * Default probability that the server wins a point. A parameter of the script, not a
 * balancing value, so it does not belong into config/ (docs/design/README.md, Issue #94).
 */
export const DEFAULT_SERVER_WIN_PROBABILITY = 0.65;

/** Gives the winner of the next point, drawn with its own seed. */
export type PointSource = {
  /** Draws the winner of the next point for the given server. */
  readonly next: (server: PlayerId) => PlayerId;
};

/**
 * Creates a point source with its own seed. It uses the point simulation stream of the
 * engine's random number generator (ADR 0016), so the same seed gives the same points.
 * The server wins a point with `serverWinProbability` (0 to 1).
 */
export function createPointSource(
  seed: number,
  serverWinProbability: number = DEFAULT_SERVER_WIN_PROBABILITY,
): PointSource {
  if (!(serverWinProbability >= 0 && serverWinProbability <= 1)) {
    throw new Error(
      `Invalid server win probability ${String(serverWinProbability)}: expected a number from 0 to 1.`,
    );
  }
  // The source owns its stream state on purpose: it lives outside the engine and the
  // engine's determinism rules (ADR 0003) do not apply to it.
  let stream: RngStream = createRngStreams(seed).pointSimulation;
  return {
    next: (server) => {
      const draw = nextFloat(stream);
      stream = draw.rngStream;
      return draw.value < serverWinProbability ? server : otherPlayer(server);
    },
  };
}
