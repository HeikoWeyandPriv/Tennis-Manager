// Mass test (Massentest): plays many matches with the real engine and compares the figures with
// the targets in docs/design/balancing.md (issue #205). It only runs when it is called, never
// in `pnpm test` or the CI (ADR 0008).
//   pnpm tool mass-test [--seed N] [--matches N] [--bereich <Name>] [--notiz "<Text>"] ...
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import {
  BALANCING,
  PLAYER_TEMPLATES,
  TEST_PLAYER_STRENGTHS,
  TEST_PLAYER_VARIATION,
} from "@tennis-manager/config";
import type { Balancing } from "@tennis-manager/engine";
import { INVALID_SEED_TEXT, parseSeed } from "@tennis-manager/match-text";
import { measureAll } from "./mass-test/figures.ts";
import { lastAdoptedRun, loadRun, saveRun } from "./mass-test/history.ts";
import type { CodeState, Run } from "./mass-test/history.ts";
import { PAIRINGS } from "./mass-test/pairings.ts";
import type { Pairing, Section } from "./mass-test/pairings.ts";
import { playPairing } from "./mass-test/play.ts";
import { formatOverview, formatReport } from "./mass-test/report.ts";

const RESULTS_FOLDER = resolve(import.meta.dirname, "../mass-test-results");
const DEFAULT_SEED = 1;
const DEFAULT_MATCHES = 1000;

const SECTION_NAMES = new Map<string, Section>([
  ["raenge", "ranks"],
  ["archetypen", "archetypes"],
  ["attribute", "attributes"],
]);
const sectionNames = [...SECTION_NAMES.keys()].join(", ");

const ADOPT_FLAG = "--uebernehmen";
const NO_SAVE_FLAG = "--ohne-speichern";
const FLAGS = [ADOPT_FLAG, NO_SAVE_FLAG];
const SECTION_OPTION = "--bereich";
const OPTIONS = ["--seed", "--matches", SECTION_OPTION, "--notiz", "--vergleich"];

const USAGE = [
  "Aufruf: pnpm tool mass-test [Optionen]",
  `  --seed <Zahl>         Seed des Laufs (Standard ${String(DEFAULT_SEED)})`,
  `  --matches <Zahl>      Matches je Paarung (Standard ${String(DEFAULT_MATCHES)})`,
  `  --bereich <Name>      nur einen Teil spielen, ohne zu speichern: ${sectionNames}`,
  '  --notiz "<Text>"      was an diesem Lauf anders ist; steht im Bericht',
  "  --vergleich <Datei>   gespeicherter Lauf zum Vergleich (Standard: der letzte übernommene)",
  "  --uebernehmen         den Lauf als übernommen speichern statt als Versuch",
  "  --ohne-speichern      den Lauf nicht in die Historie aufnehmen",
].join("\n");

export type MassTestOptions = {
  readonly seed: number;
  readonly matches: number;
  /** `null`: the whole mass test. */
  readonly section: Section | null;
  readonly note: string | null;
  readonly comparison: string | null;
  readonly isAdopted: boolean;
  readonly isSaved: boolean;
};

/** Reads the arguments; returns an error text in German if they are invalid. */
export function parseArgs(args: readonly string[]): MassTestOptions | string {
  const flags = new Set<string>();
  const values = new Map<string, string>();
  for (let index = 0; index < args.length; index += 1) {
    const name = args[index] ?? "";
    if (flags.has(name) || values.has(name)) {
      return `„${name}“ ist doppelt angegeben.`;
    }
    if (FLAGS.includes(name)) {
      flags.add(name);
      continue;
    }
    if (!OPTIONS.includes(name)) {
      return `Unbekannte Option „${name}“.`;
    }
    const value = args[index + 1];
    if (value === undefined || value.startsWith("--")) {
      return `Für „${name}“ fehlt der Wert.`;
    }
    values.set(name, value);
    index += 1;
  }

  const seed = parseSeed(values.get("--seed") ?? String(DEFAULT_SEED));
  if (seed === null) {
    return INVALID_SEED_TEXT;
  }
  const matchesText = values.get("--matches") ?? String(DEFAULT_MATCHES);
  if (!/^[1-9]\d{0,5}$/.test(matchesText)) {
    return `Ungültige Zahl der Matches „${matchesText}“, erwartet wird 1 bis 999999.`;
  }
  const sectionText = values.get(SECTION_OPTION);
  const section = sectionText === undefined ? null : SECTION_NAMES.get(sectionText);
  if (section === undefined) {
    return `Unbekannter Bereich „${sectionText ?? ""}“. Möglich: ${sectionNames}.`;
  }
  const isAdopted = flags.has(ADOPT_FLAG);
  if (isAdopted && (section !== null || flags.has(NO_SAVE_FLAG))) {
    const other = section === null ? NO_SAVE_FLAG : SECTION_OPTION;
    return `„${ADOPT_FLAG}“ speichert den ganzen Lauf und geht nicht zusammen mit „${other}“.`;
  }
  return {
    seed,
    matches: Number(matchesText),
    section,
    note: values.get("--notiz") ?? null,
    comparison: values.get("--vergleich") ?? null,
    isAdopted,
    isSaved: section === null && !flags.has(NO_SAVE_FLAG),
  };
}

function readCodeState(): CodeState {
  const git = (...args: string[]): string =>
    execFileSync("git", args, {
      cwd: import.meta.dirname,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  try {
    const commit = git("rev-parse", "HEAD");
    // Results of earlier runs do not change what is measured.
    const changes = git(
      "status",
      "--porcelain",
      "--",
      ":/",
      ":(top,exclude)tools/mass-test-results",
    );
    return { commit, hasUncommittedChanges: changes !== "" };
  } catch {
    // Without git, e.g. in an unpacked archive, the run is still useful; the report says so.
    return null;
  }
}

/** What a run takes from its surroundings; replaced in tests. */
export type Surroundings = {
  readonly folder: string;
  readonly allPairings: readonly Pairing[];
  readonly balancing: Balancing;
  readonly now: () => Date;
  readonly codeState: () => CodeState;
  readonly showProgress: (text: string) => void;
};

/** Plays the mass test, saves it if wanted and returns the text for the console. */
export function runMassTest(options: MassTestOptions, surroundings: Surroundings): string {
  const { seed, matches, section, note, isAdopted, isSaved } = options;
  const { folder, allPairings, balancing, showProgress } = surroundings;
  // Before the matches: a wrong name should not show only after minutes.
  const comparison =
    options.comparison === null ? lastAdoptedRun(folder) : loadRun(folder, options.comparison);
  // Also before: files changed during the run have no influence on it.
  const date = surroundings.now().toISOString();
  const codeState = surroundings.codeState();
  const pairings = allPairings.filter((pairing) => section === null || pairing.section === section);
  const results = pairings.map((pairing, index) => {
    showProgress(`Paarung ${String(index + 1)} von ${String(pairings.length)}: ${pairing.id}`);
    return playPairing(pairing, { seed, matches, balancing });
  });
  const run: Run = {
    formatVersion: 1,
    kind: isAdopted ? "adopted" : "trial",
    date,
    codeState,
    seed,
    matchesPerPairing: matches,
    note,
    measurements: measureAll(results),
    brokenOff: results.flatMap(({ brokenOff }) => brokenOff),
    balancing,
    players: {
      strengths: TEST_PLAYER_STRENGTHS,
      variation: TEST_PLAYER_VARIATION,
      templates: PLAYER_TEMPLATES,
    },
  };
  if (!isSaved) {
    return formatReport({ ...run, kind: null }, comparison);
  }
  const { name } = saveRun(folder, run, formatReport(run, comparison));
  return `${formatOverview(run, comparison)}\nGespeichert: tools/mass-test-results/${name}.md und .json`;
}

export function main(args: string[]): void {
  const options = parseArgs(args);
  if (typeof options === "string") {
    console.error(`${options}\n${USAGE}`);
    process.exitCode = 1;
    return;
  }
  try {
    const text = runMassTest(options, {
      folder: RESULTS_FOLDER,
      allPairings: PAIRINGS,
      balancing: BALANCING,
      now: () => new Date(),
      codeState: readCodeState,
      // Not on the standard output, so that the report can be redirected into a file.
      showProgress: (progress) => {
        console.error(progress);
      },
    });
    console.log(text);
  } catch (error) {
    console.error(`Fehler: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
