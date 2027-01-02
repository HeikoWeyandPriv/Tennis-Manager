/**
 * Counts what happens in the matches of the mass test, from the events of the engine only.
 * Plain counters that can be added up; the figures follow in `figures.ts`.
 */
import { COURT, step } from "@tennis-manager/engine";
import type {
  MatchEvent,
  MatchState,
  PlayerId,
  PointEnding,
  ShotEvent,
  ShotType,
} from "@tennis-manager/engine";

/** Serve and points of one player. */
export type PlayerTally = {
  pointsWon: number;
  servePoints: number;
  servePointsWon: number;
  firstServesIn: number;
  /** Points won with a first serve in the field. */
  firstServePointsWon: number;
  /** Points with a second serve; double faults count as lost, as in the real data. */
  secondServePoints: number;
  secondServePointsWon: number;
  aces: number;
  doubleFaults: number;
  /** Without tiebreaks. */
  serviceGames: number;
  serviceGamesHeld: number;
};

export type DepthTally = { serviceBox: number; middle: number; deep: number };
export type ShotTypeTally = { hit: number; winners: number; errors: number };

export type Tally = {
  matches: number;
  /** Matches won by player A. */
  matchesWon: number;
  points: number;
  /** A double fault counts as 1 shot, as in the real data. */
  shots: number;
  shortPoints: number;
  netAttackPoints: number;
  pointEndings: { [E in PointEnding]: number };
  returnDepth: DepthTally;
  /** All rally shots in the field except returns. */
  rallyDepth: DepthTally;
  shotTypes: { [T in ShotType]: ShotTypeTally };
  players: { [P in PlayerId]: PlayerTally };
};

export const MAX_SHORT_POINT_SHOTS = 4;
/** Middle of the area between service line and baseline (docs/design/balancing.md). */
const MIDDLE_DEPTH = (COURT.serviceLineY + COURT.baselineY) / 2;

const emptyPlayer = (): PlayerTally => ({
  pointsWon: 0,
  servePoints: 0,
  servePointsWon: 0,
  firstServesIn: 0,
  firstServePointsWon: 0,
  secondServePoints: 0,
  secondServePointsWon: 0,
  aces: 0,
  doubleFaults: 0,
  serviceGames: 0,
  serviceGamesHeld: 0,
});
const emptyDepth = (): DepthTally => ({ serviceBox: 0, middle: 0, deep: 0 });
const emptyShotType = (): ShotTypeTally => ({ hit: 0, winners: 0, errors: 0 });

export function emptyTally(): Tally {
  return {
    matches: 0,
    matchesWon: 0,
    points: 0,
    shots: 0,
    shortPoints: 0,
    netAttackPoints: 0,
    pointEndings: { ace: 0, doubleFault: 0, winner: 0, forcedError: 0, unforcedError: 0 },
    returnDepth: emptyDepth(),
    rallyDepth: emptyDepth(),
    shotTypes: {
      power: emptyShotType(),
      topspin: emptyShotType(),
      slice: emptyShotType(),
      dropShot: emptyShotType(),
      lob: emptyShotType(),
      volley: emptyShotType(),
      smash: emptyShotType(),
    },
    players: { playerA: emptyPlayer(), playerB: emptyPlayer() },
  };
}

const isInField = ({ result }: ShotEvent): boolean => result === "in" || result === "lineBall";

/**
 * The hitting player runs forward beyond the recovery position. That is the visible part of a
 * net attack; one that ends behind the baseline looks like a normal recovery.
 */
function isNetAttack({ hittingPlayer, movements }: ShotEvent): boolean {
  const { from, to } = movements[hittingPlayer];
  const distance = Math.abs(to.y);
  return distance < COURT.baselineY && distance < Math.abs(from.y);
}

function countDepth(tally: DepthTally, shot: ShotEvent): void {
  if (!isInField(shot) || shot.bouncePoint === null) {
    return;
  }
  const depth = Math.abs(shot.bouncePoint.y);
  if (depth <= COURT.serviceLineY) {
    tally.serviceBox += 1;
  } else if (depth <= MIDDLE_DEPTH) {
    tally.middle += 1;
  } else {
    tally.deep += 1;
  }
}

function countServe(
  player: PlayerTally,
  serves: readonly ShotEvent[],
  ending: PointEnding,
  isWon: boolean,
): void {
  const won = isWon ? 1 : 0;
  player.servePoints += 1;
  player.servePointsWon += won;
  // A second serve is only hit after a fault.
  if (serves.length === 1) {
    player.firstServesIn += 1;
    player.firstServePointsWon += won;
  } else {
    player.secondServePoints += 1;
    player.secondServePointsWon += won;
  }
  player.aces += ending === "ace" ? 1 : 0;
  player.doubleFaults += ending === "doubleFault" ? 1 : 0;
}

function countRally(tally: Tally, rally: readonly ShotEvent[], ending: PointEnding): void {
  for (const [index, event] of rally.entries()) {
    if (event.shot.kind !== "rally") {
      continue;
    }
    const shotType = tally.shotTypes[event.shot.shotType];
    shotType.hit += 1;
    shotType.errors += isInField(event) ? 0 : 1;
    shotType.winners += ending === "winner" && index === rally.length - 1 ? 1 : 0;
    countDepth(index === 0 ? tally.returnDepth : tally.rallyDepth, event);
  }
  tally.netAttackPoints += rally.some(isNetAttack) ? 1 : 0;
}

/** What the counting needs to know of the state before the point. */
export type BeforePoint = {
  readonly server: PlayerId;
  readonly score: Pick<MatchState["score"], "tiebreak">;
};

/** Counts the events of one point. */
export function countEvents(
  tally: Tally,
  { server, score }: BeforePoint,
  events: readonly MatchEvent[],
): void {
  const shots = events.filter((event) => event.kind === "shot");
  for (const event of events) {
    if (event.kind === "point") {
      const { winningPlayer, pointEnding, shotCount } = event;
      const countedShots = Math.max(1, shotCount);
      tally.points += 1;
      tally.shots += countedShots;
      tally.shortPoints += countedShots <= MAX_SHORT_POINT_SHOTS ? 1 : 0;
      tally.pointEndings[pointEnding] += 1;
      tally.players[winningPlayer].pointsWon += 1;
      const serves = shots.filter(({ shot }) => shot.kind === "serve");
      countServe(tally.players[server], serves, pointEnding, winningPlayer === server);
      countRally(tally, shots.slice(serves.length), pointEnding);
    } else if (event.kind === "game" && score.tiebreak === null) {
      tally.players[server].serviceGames += 1;
      tally.players[server].serviceGamesHeld += event.winningPlayer === server ? 1 : 0;
    } else if (event.kind === "match") {
      tally.matches += 1;
      tally.matchesWon += event.winningPlayer === "playerA" ? 1 : 0;
    }
  }
}

/**
 * Plays a match to its end and returns its counts. An error of the engine passes through, so
 * that a broken-off match never leaves half of its points in a sum.
 */
export function tallyMatch(initialState: MatchState): Tally {
  const tally = emptyTally();
  let state = initialState;
  while (tally.matches === 0) {
    const { state: newState, events } = step(state, { kind: "playPoint" });
    countEvents(tally, state, events);
    state = newState;
  }
  return tally;
}

/** Any part of a tally. */
export type Counters = { [key: string]: number | Counters };

function addCounters(sum: Counters, added: Counters): void {
  for (const [key, value] of Object.entries(added)) {
    const current = sum[key];
    if (typeof value === "number") {
      sum[key] = (typeof current === "number" ? current : 0) + value;
    } else if (typeof current === "object") {
      addCounters(current, value);
    }
  }
}

/** Adds all counters of `added` to `sum`. */
export function addTally(sum: Tally, added: Tally): void {
  addCounters(sum, added);
}
