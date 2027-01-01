import { describe, expect, it } from "vitest";
import { BALANCING, createPlayer, PLAYER_TEMPLATES } from "@tennis-manager/config";
import { STANDARD_SCORING_FORMAT, startMatch, step } from "@tennis-manager/engine";
import type {
  BounceResult,
  HitShot,
  MatchEvent,
  MatchState,
  PlayerId,
  PointEnding,
  ShotEvent,
  ShotType,
} from "@tennis-manager/engine";
import { addTally, countEvents, emptyTally, tallyMatch } from "./tally.ts";
import type { Tally } from "./tally.ts";

const NEUTRAL = createPlayer(PLAYER_TEMPLATES.neutral, "right");
const newMatch = (seed: number, balancing = BALANCING): MatchState =>
  startMatch({
    scoringFormat: STANDARD_SCORING_FORMAT,
    players: { playerA: NEUTRAL, playerB: NEUTRAL },
    balancing,
    seed,
  });

const SCORE = newMatch(1).score;
const STANDING = { from: { x: 0, y: -119 }, to: { x: 0, y: -119 }, startTime: 0, endTime: 0 };

type ShotOptions = { result?: BounceResult; depth?: number; runs?: readonly [number, number] };

function shotEvent(hittingPlayer: PlayerId, shot: HitShot, options: ShotOptions = {}): ShotEvent {
  const { result = "in", depth = 100, runs } = options;
  const movement =
    runs === undefined
      ? STANDING
      : { ...STANDING, from: { x: 5, y: runs[0] }, to: { x: 0, y: runs[1] } };
  return {
    kind: "shot",
    hittingPlayer,
    shot,
    contactPoint: { x: 0, y: 0 },
    ballSpeed: 30,
    flightTime: 1,
    result,
    namedArea: "deepCenter",
    bouncePoint: result === "net" ? null : { x: 0, y: -depth },
    hasBounced: result !== "net",
    netSpot: null,
    opponentArrival: null,
    movements: { playerA: STANDING, playerB: STANDING, [hittingPlayer]: movement },
    intermediateValues: null,
  };
}
const serve = (serveNumber: 1 | 2, result: BounceResult = "in"): ShotEvent =>
  shotEvent("playerA", { kind: "serve", serveType: "power", serveNumber }, { result });
const rally = (player: PlayerId, shotType: ShotType, options?: ShotOptions): ShotEvent =>
  shotEvent(player, { kind: "rally", shotType, shotSide: "forehand" }, options);
const point = (
  winningPlayer: PlayerId,
  pointEnding: PointEnding,
  shotCount: number,
): MatchEvent => ({
  kind: "point",
  winningPlayer,
  score: SCORE,
  importance: 0,
  pointEnding,
  shotCount,
});

/** Counts points with player A as server. */
function count(...points: readonly (readonly MatchEvent[])[]): Tally {
  const tally = emptyTally();
  for (const events of points) {
    countEvents(tally, { server: "playerA", score: { tiebreak: null } }, events);
  }
  return tally;
}

describe("serve", () => {
  it("counts first serves, second serves, aces and double faults for the server only", () => {
    const { players } = count(
      [serve(1), point("playerA", "ace", 1)],
      [serve(1), rally("playerB", "slice"), point("playerB", "winner", 2)],
      [serve(1, "net"), serve(2), point("playerA", "ace", 1)],
      [serve(1, "outClose"), serve(2, "net"), point("playerB", "doubleFault", 0)],
    );
    expect(players.playerA).toEqual({
      pointsWon: 2,
      servePoints: 4,
      servePointsWon: 2,
      firstServesIn: 2,
      firstServePointsWon: 1,
      secondServePoints: 2,
      secondServePointsWon: 1,
      aces: 2,
      doubleFaults: 1,
      serviceGames: 0,
      serviceGamesHeld: 0,
    });
    expect(players.playerB).toEqual({ ...emptyTally().players.playerB, pointsWon: 2 });
  });

  it("counts held service games, but no tiebreaks", () => {
    const tally = emptyTally();
    const game = (winningPlayer: PlayerId): MatchEvent[] => [
      { kind: "game", winningPlayer, score: SCORE },
    ];
    const tiebreak = { points: { playerA: 6, playerB: 0 }, firstServer: "playerA" } as const;
    countEvents(tally, { server: "playerA", score: { tiebreak: null } }, game("playerA"));
    countEvents(tally, { server: "playerA", score: { tiebreak: null } }, game("playerB"));
    countEvents(tally, { server: "playerA", score: { tiebreak } }, game("playerA"));
    countEvents(tally, { server: "playerB", score: { tiebreak: null } }, game("playerB"));
    countEvents(tally, { server: "playerB", score: { tiebreak: null } }, game("playerB"));
    countEvents(tally, { server: "playerB", score: { tiebreak: null } }, game("playerA"));
    expect(tally.players.playerA).toMatchObject({ serviceGames: 2, serviceGamesHeld: 1 });
    expect(tally.players.playerB).toMatchObject({ serviceGames: 3, serviceGamesHeld: 2 });
  });
});

describe("rally", () => {
  it("counts a double fault as one shot and points of up to 4 shots as short", () => {
    const tally = count(
      [serve(1, "net"), serve(2, "net"), point("playerB", "doubleFault", 0)],
      [serve(1), point("playerA", "forcedError", 4)],
      [serve(1), point("playerA", "unforcedError", 5)],
    );
    expect(tally).toMatchObject({ points: 3, shots: 10, shortPoints: 2 });
    expect(tally.pointEndings).toEqual({
      ace: 0,
      doubleFault: 1,
      winner: 0,
      forcedError: 1,
      unforcedError: 1,
    });
  });

  it("tells winners and errors by shot type; only the last shot can be a winner", () => {
    const { shotTypes } = count(
      [
        serve(1),
        rally("playerB", "topspin"),
        rally("playerA", "topspin"),
        rally("playerB", "dropShot"),
        point("playerB", "winner", 4),
      ],
      [
        serve(1),
        rally("playerB", "topspin", { result: "net" }),
        point("playerA", "forcedError", 2),
      ],
      // An unreturned serve is an ace and no winner of a rally shot.
      [serve(1), point("playerA", "ace", 1)],
    );
    expect(shotTypes.topspin).toEqual({ hit: 3, winners: 0, errors: 1 });
    expect(shotTypes.dropShot).toEqual({ hit: 1, winners: 1, errors: 0 });
    expect(shotTypes.power).toEqual({ hit: 0, winners: 0, errors: 0 });
  });

  it("sorts the depth of returns and of the other shots in the field", () => {
    const { returnDepth, rallyDepth } = count(
      ...[64, 65, 91, 92].map((depth) => [
        serve(1),
        rally("playerB", "slice", { depth, result: "lineBall" }),
        rally("playerA", "slice", { depth: 119 }),
        point("playerA", "winner", 3),
      ]),
      [
        serve(1),
        rally("playerB", "slice", { result: "outClose", depth: 122 }),
        point("playerA", "forcedError", 2),
      ],
    );
    expect(returnDepth).toEqual({ serviceBox: 1, middle: 2, deep: 1 });
    expect(rallyDepth).toEqual({ serviceBox: 0, middle: 0, deep: 4 });
  });

  it.each([
    ["runs from the baseline to the net", [-119, -80], 1],
    ["runs on towards the net", [-60, -30], 1],
    ["recovers from behind to the baseline", [-140, -119], 0],
    ["runs back from the net", [-60, -90], 0],
    ["stays", [-100, -100], 0],
  ] as const)("a player who %s", (_name, runs, expected) => {
    const events = [
      serve(1),
      rally("playerB", "slice"),
      rally("playerA", "topspin", { runs }),
      rally("playerB", "slice"),
      rally("playerA", "topspin", { runs }),
      point("playerA", "winner", 5),
    ];
    expect(count(events).netAttackPoints).toBe(expected);
  });

  it("a net attack of the receiver counts as well", () => {
    // He plays in the upper half, where y is positive.
    const attack = rally("playerB", "topspin", { runs: [119, 80] });
    expect(count([serve(1), attack, point("playerB", "winner", 2)]).netAttackPoints).toBe(1);
  });
});

describe("whole matches", () => {
  // One test per match, so that each has its own time limit (issue #225).
  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])(
    "agrees with the final score and with the points played, seed %i",
    (seed) => {
      const tally = tallyMatch(newMatch(seed));
      let state = newMatch(seed);
      let points = 0;
      for (;;) {
        const result = step(state, { kind: "playPoint" });
        state = result.state;
        points += 1;
        if (result.events.some(({ kind }) => kind === "match")) {
          break;
        }
      }
      const { playerA, playerB } = tally.players;
      expect(tally).toMatchObject({ matches: 1, points });
      expect(tally.matchesWon).toBe(state.score.sets.playerA === 2 ? 1 : 0);
      expect(playerA.pointsWon + playerB.pointsWon).toBe(points);
      expect(playerA.servePoints + playerB.servePoints).toBe(points);
      expect(Object.values(tally.pointEndings).reduce((sum, value) => sum + value)).toBe(points);
      const games = state.score.setResults.reduce(
        (sum, { games: { playerA: a, playerB: b }, tiebreak }) => sum + a + b - (tiebreak ? 1 : 0),
        0,
      );
      expect(playerA.serviceGames + playerB.serviceGames).toBe(games);
    },
  );

  it("passes the error of the engine on if a rally does not end", () => {
    expect(() => tallyMatch(newMatch(1, { ...BALANCING, maxShotsPerPoint: 1 }))).toThrow();
  });
});

describe("addTally", () => {
  it("adds every counter", () => {
    const one = tallyMatch(newMatch(3));
    const sum = emptyTally();
    addTally(sum, one);
    expect(sum).toEqual(one);
    addTally(sum, one);
    const double = JSON.parse(JSON.stringify(one), (_key, value: unknown) =>
      typeof value === "number" ? value * 2 : value,
    ) as Tally;
    expect(sum).toEqual(double);
  });
});
