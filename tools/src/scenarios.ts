// The four fixed point sequences ("Drehbücher") for the acceptance of M1, defined once as
// data and used twice: as automatic test with expected values (scenarios.test.ts) and as
// readable output of the score log script. Source: docs/design/README.md, Issue #94.
import { STANDARD_SCORING_FORMAT } from "@tennis-manager/engine";
import type { Importance, MatchEvent, PlayerId, ScoringFormat } from "@tennis-manager/engine";

/** A count per player as `[playerA, playerB]`. */
export type Pair = readonly [number, number];

/** Expected values after one point; fields left out are not checked. */
export type PointCheck = {
  /** Number of the point in the scenario, starting at 1. */
  readonly point: number;
  /** Importance of the played point. */
  readonly importance?: Importance;
  /** Kinds of the events of the step, in order. */
  readonly events?: readonly MatchEvent["kind"][];
  /** Score after the point. */
  readonly points?: Pair;
  readonly games?: Pair;
  readonly sets?: Pair;
  /** Tiebreak points after the point, `null` if no tiebreak runs. */
  readonly tiebreak?: Pair | null;
  /** Server of the next point. */
  readonly server?: PlayerId;
  /** Result of the set that ended with this point. */
  readonly setResult?: { readonly games: Pair; readonly tiebreak: Pair | null };
};

/** A scenario (Drehbuch): its point winners and what must hold afterwards. */
export type Scenario = {
  /** Name for `--drehbuch`, kebab-case. */
  readonly name: string;
  /** Title in German, for the output. */
  readonly title: string;
  /** What the scenario shows, in German, for the output. */
  readonly description: string;
  readonly scoringFormat: ScoringFormat;
  readonly firstServer: PlayerId;
  readonly winners: readonly PlayerId[];
  readonly checks: readonly PointCheck[];
  /** Number of events per kind over the whole scenario. */
  readonly eventCounts?: { readonly [kind in MatchEvent["kind"]]?: number };
  /** The match is over at the end and one more input must be rejected. */
  readonly rejectsInputAfterMatchEnd?: boolean;
};

/** Turns a pattern like "AAAB" into point winners; A is playerA, B is playerB. */
function winnersOf(...patterns: readonly string[]): PlayerId[] {
  return patterns
    .join("")
    .split("")
    .map((letter) => {
      if (letter === "A") {
        return "playerA";
      }
      if (letter === "B") {
        return "playerB";
      }
      throw new Error(`Invalid letter ${letter} in a point pattern: expected A or B.`);
    });
}

// A game held without a lost point.
const A_HOLDS = "AAAA";
const B_HOLDS = "BBBB";

const GAME_AND_SET: Scenario = {
  name: "game-und-satz",
  title: "Game und Satz",
  description:
    "Einstand und Vorteil wechseln mehrfach, Spieler A gewinnt das 2. Game mit Break. " +
    "Der Satz geht 7:5 an A; im 12. Game hat A als Rückschläger den Satzball.",
  scoringFormat: STANDARD_SCORING_FORMAT,
  firstServer: "playerA",
  winners: winnersOf(
    A_HOLDS, // game 1: A serves
    "ABABAB", // game 2: B serves, deuce after six points
    "ABBAAA", // advantage A, deuce, advantage B, deuce, advantage A, game A (break)
    B_HOLDS, // game 3: A serves, B breaks back
    B_HOLDS,
    A_HOLDS,
    B_HOLDS,
    A_HOLDS,
    B_HOLDS,
    A_HOLDS,
    B_HOLDS,
    A_HOLDS, // game 11: 6:5 for A
    "ABAAA", // game 12: B serves, A wins the set with a break at 7:5
  ),
  checks: [
    {
      point: 4,
      importance: 2,
      events: ["point", "game", "changeover"],
      games: [1, 0],
      server: "playerB",
    },
    { point: 5, importance: 0, points: [1, 0] },
    { point: 10, importance: 3, points: [3, 3] },
    { point: 11, importance: 1, points: [4, 3] },
    { point: 12, importance: 3, points: [3, 3] },
    { point: 13, importance: 1, points: [3, 4] },
    { point: 14, importance: 2, points: [3, 3] },
    { point: 15, importance: 1, points: [4, 3] },
    {
      point: 16,
      importance: 3,
      events: ["point", "game"],
      games: [2, 0],
      points: [0, 0],
      server: "playerA",
    },
    {
      point: 20,
      importance: 3,
      events: ["point", "game", "changeover"],
      games: [2, 1],
      server: "playerB",
    },
    { point: 52, importance: 2, events: ["point", "game", "changeover"], games: [6, 5] },
    // B serves the set point, so A has it as receiver.
    { point: 56, importance: 0, points: [3, 1], server: "playerB" },
    {
      point: 57,
      importance: 4,
      events: ["point", "game", "set", "setBreak"],
      games: [0, 0],
      sets: [1, 0],
      server: "playerA",
      setResult: { games: [7, 5], tiebreak: null },
    },
  ],
  eventCounts: { set: 1, setBreak: 1, match: 0 },
};

// Twelve held games lead to 6:6 and the tiebreak; A serves first in it.
const TIEBREAK_LEAD_IN = `${A_HOLDS}${B_HOLDS}`.repeat(6);

// Changeovers: after games 1, 3, 5, 7, 9 and 11, then after 6, 12 and 18 tiebreak points.
const TIEBREAK: Scenario = {
  name: "tiebreak",
  title: "Tiebreak",
  description:
    "Jeder hält seinen Aufschlag bis 6:6. Im Tiebreak wechselt der Aufschlag nach dem 1. Punkt " +
    "und danach alle zwei Punkte, das Changeover kommt nach jeweils 6 Punkten. " +
    "Der Tiebreak geht über 7:7 hinaus und endet 11:9. Im folgenden Satz schlägt zuerst, " +
    "wer im Tiebreak zuerst zurückschlug (Spieler B).",
  scoringFormat: STANDARD_SCORING_FORMAT,
  firstServer: "playerA",
  winners: winnersOf(
    TIEBREAK_LEAD_IN,
    "ABABABABABAB", // tiebreak points 1 to 12: 6:6 (changeovers after 6 and 12 points)
    "ABABAB", // 7:6, 7:7, 8:7, 8:8, 9:8, 9:9 (changeover after 18 points)
    "AA", // 10:9, 11:9
  ),
  checks: [
    { point: 44, events: ["point", "game", "changeover"], games: [6, 5] },
    { point: 48, events: ["point", "game"], games: [6, 6], tiebreak: [0, 0], server: "playerA" },
    { point: 49, importance: 2, events: ["point"], tiebreak: [1, 0], server: "playerB" },
    { point: 50, tiebreak: [1, 1], server: "playerB" },
    { point: 51, tiebreak: [2, 1], server: "playerA" },
    { point: 52, tiebreak: [2, 2], server: "playerA" },
    { point: 53, tiebreak: [3, 2], server: "playerB" },
    {
      point: 54,
      importance: 2,
      events: ["point", "changeover"],
      tiebreak: [3, 3],
      server: "playerB",
    },
    { point: 55, tiebreak: [4, 3], server: "playerA" },
    { point: 60, importance: 4, events: ["point", "changeover"], tiebreak: [6, 6] },
    { point: 61, importance: 3, tiebreak: [7, 6] },
    { point: 62, importance: 4, tiebreak: [7, 7] },
    { point: 66, importance: 4, events: ["point", "changeover"], tiebreak: [9, 9] },
    { point: 67, importance: 3, tiebreak: [10, 9] },
    {
      point: 68,
      importance: 4,
      events: ["point", "game", "set", "setBreak"],
      tiebreak: null,
      games: [0, 0],
      sets: [1, 0],
      server: "playerB",
      setResult: { games: [7, 6], tiebreak: [11, 9] },
    },
  ],
  eventCounts: { changeover: 9, set: 1, setBreak: 1, match: 0 },
};

/** A set won 6:1 by the given letter: the loser holds only game 4. */
function setWonSixOne(winner: "A" | "B"): string {
  const loser = winner === "A" ? "B" : "A";
  const won = winner.repeat(4);
  const lost = loser.repeat(4);
  return [won, won, won, lost, won, won, won].join("");
}

/** Checks of one 6:1 set that starts after `offset` points (rhythm: 1st game, then every two). */
function rhythmChecks(offset: number, ending: "setBreak" | "match"): PointCheck[] {
  const gameEnds: readonly (readonly [number, boolean])[] = [
    [4, true],
    [8, false],
    [12, true],
    [16, false],
    [20, true],
    [24, false],
  ];
  const checks: PointCheck[] = gameEnds.map(([point, changeover]) => ({
    point: offset + point,
    events: changeover ? ["point", "game", "changeover"] : ["point", "game"],
  }));
  checks.push({
    point: offset + 28,
    events: ["point", "game", "set", ending],
  });
  return checks;
}

const CHANGEOVER_RHYTHM: Scenario = {
  name: "changeover-rhythmus",
  title: "Changeover-Rhythmus",
  description:
    "Drei Sätze, jeweils 6:1 (A, B, A). Das Changeover kommt nach dem 1. Game und danach alle " +
    "zwei Games. Am Satzende folgt eine Satzpause statt eines Changeovers (7 Games). " +
    "Nach dem letzten Satz gibt es keine Satzpause, nur das Matchende.",
  scoringFormat: STANDARD_SCORING_FORMAT,
  firstServer: "playerA",
  winners: winnersOf(setWonSixOne("A"), setWonSixOne("B"), setWonSixOne("A")),
  checks: [
    ...rhythmChecks(0, "setBreak"),
    ...rhythmChecks(28, "setBreak"),
    ...rhythmChecks(56, "match"),
    { point: 28, games: [0, 0], sets: [1, 0] },
    { point: 56, games: [0, 0], sets: [1, 1] },
    { point: 84, sets: [2, 1] },
  ],
  // Per set: changeovers after games 1, 3 and 5; two set breaks and one match end.
  eventCounts: { changeover: 9, setBreak: 2, set: 3, game: 21, match: 1 },
};

const MATCH_END: Scenario = {
  name: "matchende",
  title: "Matchende",
  description:
    "A gewinnt den 1. Satz 6:0. Im 2. Satz wehrt B im 10. Game drei Matchbälle ab " +
    "(Matchball im normalen Game). Im Tiebreak wehrt B einen weiteren Matchball ab, bevor A ihn " +
    "nutzt und das Match 2:0 gewinnt. Danach wird eine weitere Eingabe abgelehnt.",
  scoringFormat: STANDARD_SCORING_FORMAT,
  firstServer: "playerA",
  winners: winnersOf(
    "A".repeat(24), // set 1: 6:0 for A
    `${A_HOLDS}${B_HOLDS}`.repeat(4), // set 2, games 1 to 8: 4:4
    A_HOLDS, // game 9: 5:4 for A
    "AAABBBBB", // game 10: match points for A saved, B holds: 5:5
    A_HOLDS, // game 11: 6:5
    B_HOLDS, // game 12: 6:6, tiebreak
    "ABABABABABAB", // tiebreak points 1 to 12: 6:6
    "AA", // 7:6 and 8:6 ends the match
  ),
  checks: [
    { point: 24, events: ["point", "game", "set", "setBreak"], sets: [1, 0] },
    { point: 63, importance: 0, points: [3, 0] },
    { point: 64, importance: 5, points: [3, 1] },
    { point: 65, importance: 5, points: [3, 2] },
    { point: 66, importance: 5, points: [3, 3] },
    { point: 67, importance: 1, points: [3, 4] },
    { point: 68, importance: 2, events: ["point", "game"], games: [5, 5] },
    { point: 72, events: ["point", "game", "changeover"], games: [6, 5] },
    { point: 76, events: ["point", "game"], games: [6, 6], tiebreak: [0, 0] },
    { point: 82, events: ["point", "changeover"], tiebreak: [3, 3] },
    { point: 87, importance: 3, tiebreak: [6, 5] },
    { point: 88, importance: 5, tiebreak: [6, 6] },
    { point: 89, importance: 3, tiebreak: [7, 6] },
    {
      point: 90,
      importance: 5,
      events: ["point", "game", "set", "match"],
      sets: [2, 0],
      setResult: { games: [7, 6], tiebreak: [8, 6] },
    },
  ],
  eventCounts: { match: 1, setBreak: 1, set: 2 },
  rejectsInputAfterMatchEnd: true,
};

/** The four scenarios for the acceptance of M1, in the order of the issue. */
export const SCENARIOS: readonly Scenario[] = [
  GAME_AND_SET,
  TIEBREAK,
  CHANGEOVER_RHYTHM,
  MATCH_END,
];
