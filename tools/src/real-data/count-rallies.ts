/**
 * Counts the rallies (Ballwechsel) of the Match Charting Project (docs/design/balancing.md,
 * "Ballwechsel"; issue #204). Every point is a short code, e.g. `6f28b1*`: serve down the
 * middle, forehand return to the middle and deep, backhand winner. The codes are explained in
 * the sheet "Instructions" of the spreadsheet in the source.
 */
import { MAX_SHORT_POINT_SHOTS } from "../mass-test/tally.ts";
import type { Row } from "./csv.ts";
import { count, countIf, emptyShare } from "./share.ts";
import type { Share } from "./share.ts";

export const CHARTED_MATCH_COLUMNS = ["match_id", "Date", "Surface"] as const;
export const CHARTED_POINT_COLUMNS = ["match_id", "1st", "2nd"] as const;
export type ChartedMatchRow = Row<(typeof CHARTED_MATCH_COLUMNS)[number]>;
export type ChartedPointRow = Row<(typeof CHARTED_POINT_COLUMNS)[number]>;

export type RallyCounts = {
  readonly length: Share;
  readonly shortPoints: Share;
  readonly winnersWithAces: Share;
  readonly forcedErrors: Share;
  readonly unforcedErrors: Share;
  readonly netAttackPoints: Share;
  readonly dropShotWinners: Share;
  readonly returnDepth: {
    readonly serviceBox: Share;
    readonly middle: Share;
    readonly deep: Share;
  };
  /** Points without a readable code, e.g. a penalty or a gap in the recording. */
  skipped: number;
};

export const emptyRallyCounts = (): RallyCounts => ({
  length: emptyShare(),
  shortPoints: emptyShare(),
  winnersWithAces: emptyShare(),
  forcedErrors: emptyShare(),
  unforcedErrors: emptyShare(),
  netAttackPoints: emptyShare(),
  dropShotWinners: emptyShare(),
  returnDepth: { serviceBox: emptyShare(), middle: emptyShare(), deep: emptyShare() },
  skipped: 0,
});

/** Repeated serves (let) stand as `c` in front; 4, 5, 6 are directions and 0 is unknown. */
const SERVE = /^c*[0456](\+?)/;
/** One letter per type of shot, followed by everything noted about this shot. */
const SHOTS = /[fbrsvzopuylmhijktq][^fbrsvzopuylmhijktq]*/g;
/** Volley, smash, half-volley and swinging volley; `=` marks one from the baseline. */
const NET_SHOT = /^[vzophijk](?!.*=)/;
/** `+` is an approach shot, `-` any other shot hit at the net. */
const AT_NET = /[+-]/;
const DROP_SHOT = /^[uy]/;
/** Depth of a return: 7 in the service box, 8 in the front and 9 in the rear half behind it. */
const RETURN_DEPTH = /^[^789]*([789])/;
const ERROR = /[@#]/;

/** The serve that started the rally: the second one if there was a second one. */
const playedCode = (row: ChartedPointRow): string => (row["2nd"] === "" ? row["1st"] : row["2nd"]);

function countReturnDepth({ returnDepth }: RallyCounts, shot: string | undefined): void {
  const depth = shot === undefined || ERROR.test(shot) ? undefined : RETURN_DEPTH.exec(shot)?.[1];
  if (depth === undefined) {
    return;
  }
  countIf(returnDepth.serviceBox, depth === "7");
  countIf(returnDepth.middle, depth === "8");
  countIf(returnDepth.deep, depth === "9");
}

/** Adds one point. */
export function countChartedPoint(counts: RallyCounts, row: ChartedPointRow): void {
  const code = playedCode(row);
  const serve = SERVE.exec(code);
  if (serve === null) {
    counts.skipped += 1;
    return;
  }
  const rally = code.slice(serve[0].length).match(SHOTS) ?? [];
  const isServeAndVolley = serve[1] === "+" && rally.length > 0;
  // With the serve and the last error, like the engine; a double fault is 1 shot.
  const shots = 1 + rally.length;
  count(counts.length, shots, 1);
  countIf(counts.shortPoints, shots <= MAX_SHORT_POINT_SHOTS);
  countIf(counts.winnersWithAces, code.includes("*"));
  countIf(counts.forcedErrors, code.includes("#"));
  countIf(counts.unforcedErrors, code.includes("@"));
  // Once per point, even if both players were at the net, like the mass test.
  countIf(
    counts.netAttackPoints,
    isServeAndVolley || rally.some((shot) => NET_SHOT.test(shot) || AT_NET.test(shot)),
  );
  for (const shot of rally.filter((candidate) => DROP_SHOT.test(candidate))) {
    countIf(counts.dropShotWinners, shot.includes("*"));
  }
  countReturnDepth(counts, rally[0]);
}

/** Matches on hard court from this year on. */
export function isChartedMatchCounted(row: ChartedMatchRow, firstYear: number): boolean {
  return row.Surface === "Hard" && Number(row.Date.slice(0, 4)) >= firstYear;
}
