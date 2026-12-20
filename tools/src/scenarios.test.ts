import { describe, expect, it } from "vitest";
import { inputAfterMatchEnd, playPoints } from "./match-play.ts";
import type { PlayedPoint } from "./match-play.ts";
import { SCENARIOS } from "./scenarios.ts";
import type { Pair } from "./scenarios.ts";

function pairOf(counts: { readonly playerA: number; readonly playerB: number }): Pair {
  return [counts.playerA, counts.playerB];
}

describe.each(SCENARIOS)("Drehbuch $name", (scenario) => {
  const played = playPoints(
    { scoringFormat: scenario.scoringFormat, seed: 1, firstServer: scenario.firstServer },
    scenario.winners,
  );

  it("plays every point of the scenario", () => {
    expect(played.points).toHaveLength(scenario.winners.length);
  });

  it.each(scenario.checks)("meets the expectations after point $point", (check) => {
    const point: PlayedPoint | undefined = played.points[check.point - 1];
    expect(point).toBeDefined();
    const events = point?.result.events ?? [];
    const pointEvent = events.find((event) => event.kind === "point");
    const { state } = point?.result ?? {};
    if (check.importance !== undefined) {
      expect(pointEvent?.kind === "point" ? pointEvent.importance : undefined).toBe(
        check.importance,
      );
    }
    if (check.events !== undefined) {
      expect(events.map((event) => event.kind)).toEqual(check.events);
    }
    if (check.points !== undefined) {
      expect(state && pairOf(state.score.points)).toEqual(check.points);
    }
    if (check.games !== undefined) {
      expect(state && pairOf(state.score.games)).toEqual(check.games);
    }
    if (check.sets !== undefined) {
      expect(state && pairOf(state.score.sets)).toEqual(check.sets);
    }
    if (check.tiebreak !== undefined) {
      expect(state?.score.tiebreak ? pairOf(state.score.tiebreak.points) : null).toEqual(
        check.tiebreak,
      );
    }
    if (check.server !== undefined) {
      expect(state?.server).toBe(check.server);
    }
    if (check.setResult !== undefined) {
      const setEvent = events.find((event) => event.kind === "set");
      expect(setEvent?.kind === "set" ? pairOf(setEvent.setResult.games) : undefined).toEqual(
        check.setResult.games,
      );
      expect(
        setEvent?.kind === "set" && setEvent.setResult.tiebreak
          ? pairOf(setEvent.setResult.tiebreak)
          : null,
      ).toEqual(check.setResult.tiebreak);
    }
  });

  it("has the expected number of events per kind", () => {
    const kinds = played.points.flatMap((point) => point.result.events.map((event) => event.kind));
    for (const [kind, count] of Object.entries(scenario.eventCounts ?? {})) {
      expect(kinds.filter((candidate) => candidate === kind)).toHaveLength(count);
    }
  });
});

const REJECTING_SCENARIOS = SCENARIOS.filter(
  (scenario) => scenario.rejectsInputAfterMatchEnd === true,
);

describe.each(REJECTING_SCENARIOS)("Drehbuch $name after the match end", (scenario) => {
  it("rejects one more input", () => {
    const played = playPoints(
      { scoringFormat: scenario.scoringFormat, seed: 1, firstServer: scenario.firstServer },
      scenario.winners,
    );
    expect(inputAfterMatchEnd(played.finalState)).toMatch(/match is over/);
  });
});
