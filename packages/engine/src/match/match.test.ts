import { describe, expect, it } from "vitest";
import { STANDARD_SCORING_FORMAT, startMatch, step } from "../index";
import type { MatchState, PlayerId } from "../index";

function newMatch(firstServer: PlayerId = "playerA"): MatchState {
  return startMatch({ scoringFormat: STANDARD_SCORING_FORMAT, seed: 1, firstServer });
}

/** Plays the given winners in order and returns the final state. */
function play(state: MatchState, winners: readonly PlayerId[]): MatchState {
  return winners.reduce((s, winner) => step(s, { art: "pointResult", winner }).state, state);
}

const A: PlayerId = "playerA";
const B: PlayerId = "playerB";

describe("scoring format", () => {
  it("defines the Standard variant as 2 / 6 / 7", () => {
    expect(STANDARD_SCORING_FORMAT).toEqual({ setsToWin: 2, gamesPerSet: 6, tiebreakPoints: 7 });
  });

  it.each([
    { setsToWin: 0, gamesPerSet: 6, tiebreakPoints: 7 },
    { setsToWin: 2, gamesPerSet: 0, tiebreakPoints: 7 },
    { setsToWin: 2, gamesPerSet: 6, tiebreakPoints: 2 },
  ])("rejects an invalid format at match start: %o", (scoringFormat) => {
    expect(() => startMatch({ scoringFormat, seed: 1 })).toThrow(Error);
  });

  it("accepts the minimum values", () => {
    const scoringFormat = { setsToWin: 1, gamesPerSet: 1, tiebreakPoints: 3 };
    expect(() => startMatch({ scoringFormat, seed: 1 })).not.toThrow();
  });
});

describe("match start", () => {
  it("draws the same first server for the same seed", () => {
    const first = startMatch({ scoringFormat: STANDARD_SCORING_FORMAT, seed: 42 });
    const second = startMatch({ scoringFormat: STANDARD_SCORING_FORMAT, seed: 42 });
    expect(second).toEqual(first);
  });

  it("covers both players as first server across seeds", () => {
    const servers = new Set<PlayerId>();
    for (let seed = 0; seed < 50; seed += 1) {
      servers.add(startMatch({ scoringFormat: STANDARD_SCORING_FORMAT, seed }).server);
    }
    expect(servers).toEqual(new Set([A, B]));
  });

  it("does not draw when the first server is given", () => {
    const config = { scoringFormat: STANDARD_SCORING_FORMAT, seed: 7 };
    const given = startMatch({ ...config, firstServer: B });
    expect(given.server).toBe(B);
    expect(given.rngStreams.matchStart).toEqual(
      startMatch({ ...config, firstServer: A }).rngStreams.matchStart,
    );
  });

  it("starts at 0:0 and keeps the state JSON-serializable", () => {
    const state = newMatch();
    expect(state.score).toEqual({
      points: { playerA: 0, playerB: 0 },
      games: { playerA: 0, playerB: 0 },
    });
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
    expect(state.rngStreams).toHaveProperty("matchStart");
  });
});

describe("game counting", () => {
  it("server wins the game from 40:30", () => {
    const state = play(newMatch(A), [A, A, A, B, B]);
    expect(state.score.points).toEqual({ playerA: 3, playerB: 2 });
    const result = step(state, { art: "pointResult", winner: A });
    expect(result.state.score.games).toEqual({ playerA: 1, playerB: 0 });
    expect(result.state.score.points).toEqual({ playerA: 0, playerB: 0 });
  });

  it("handles deuce and advantage", () => {
    const deuce = play(newMatch(A), [A, A, A, B, B, B]);
    const advantageReceiver = play(deuce, [B]);
    const backToDeuce = step(advantageReceiver, { art: "pointResult", winner: A });
    expect(backToDeuce.events.map((e) => e.art)).toEqual(["point"]);
    expect(backToDeuce.state.score.points).toEqual({ playerA: 4, playerB: 4 });
    const advantageServer = play(backToDeuce.state, [A]);
    const won = step(advantageServer, { art: "pointResult", winner: A });
    expect(won.events.map((e) => e.art)).toEqual(["point", "game"]);
    expect(won.state.score.games).toEqual({ playerA: 1, playerB: 0 });
  });

  it("gives the game to the receiver at 0:40 (break)", () => {
    const state = play(newMatch(A), [B, B, B]);
    const result = step(state, { art: "pointResult", winner: B });
    expect(result.state.score.games).toEqual({ playerA: 0, playerB: 1 });
  });

  it("alternates the server after every game", () => {
    let state = newMatch(A);
    const servers: PlayerId[] = [];
    for (let game = 0; game < 4; game += 1) {
      state = play(state, [A, A, A, A]);
      servers.push(state.server);
    }
    expect(servers).toEqual([B, A, B, A]);
  });

  it("keeps the server within a game", () => {
    expect(play(newMatch(A), [A, B, A]).server).toBe(A);
  });

  it("keeps counting games without ending a set", () => {
    const state = play(newMatch(A), Array<PlayerId>(4 * 8).fill(A));
    expect(state.score.games).toEqual({ playerA: 8, playerB: 0 });
  });
});

describe("events", () => {
  it("emits the point event with the score after the point", () => {
    const { events } = step(newMatch(), { art: "pointResult", winner: B });
    expect(events).toEqual([
      {
        art: "point",
        winner: B,
        score: { points: { playerA: 0, playerB: 1 }, games: { playerA: 0, playerB: 0 } },
      },
    ]);
  });

  it("emits point, then game, with the score after the game", () => {
    const state = play(newMatch(), [A, A, A]);
    const { events } = step(state, { art: "pointResult", winner: A });
    expect(events).toEqual([
      {
        art: "point",
        winner: A,
        score: { points: { playerA: 4, playerB: 0 }, games: { playerA: 0, playerB: 0 } },
      },
      {
        art: "game",
        winner: A,
        score: { points: { playerA: 0, playerB: 0 }, games: { playerA: 1, playerB: 0 } },
      },
    ]);
  });
});

describe("step function", () => {
  it("leaves the old state unchanged", () => {
    const state = play(newMatch(), [A, A, A]);
    const snapshot = JSON.stringify(state);
    step(state, { art: "pointResult", winner: A });
    expect(JSON.stringify(state)).toBe(snapshot);
  });

  it("is deterministic for the same seed and inputs", () => {
    const winners: PlayerId[] = [A, B, B, A, A, A, B, A, B, B, B, B];
    const run = (): MatchState =>
      play(startMatch({ scoringFormat: STANDARD_SCORING_FORMAT, seed: 99 }), winners);
    expect(run()).toEqual(run());
  });

  it("rejects an unknown art", () => {
    const state = newMatch();
    const input = JSON.parse('{"art":"unknown"}') as never;
    expect(() => step(state, input)).toThrow(Error);
  });

  it("rejects an unknown player", () => {
    const state = newMatch();
    const input = JSON.parse('{"art":"pointResult","winner":"playerC"}') as never;
    expect(() => step(state, input)).toThrow(Error);
    expect(state.score.points).toEqual({ playerA: 0, playerB: 0 });
  });
});
