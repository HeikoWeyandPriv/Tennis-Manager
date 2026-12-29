import type { MatchState } from "@tennis-manager/engine";
import {
  finalScoreText,
  markerLines,
  matchLogHeader,
  playerPointsText,
  playerSetGamesText,
  pointLines,
  type MatchLogDetail,
} from "@tennis-manager/match-text";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PLAYER_COLORS, TRAIL_COLORS } from "./colors";
import { createCourtView, type CourtView } from "./court-view";
import { MatchDisplay } from "./MatchDisplay";
import type * as PlayedPointModule from "./played-point";
import { playNextPoint } from "./played-point";
import { trailShotType, type Scene } from "./point-timeline";
import { playMatch } from "./test-match";

// jsdom has no WebGL; the scenes handed to the picture are what counts here.
vi.mock("./court-view", () => ({ createCourtView: vi.fn() }));
// The real engine, but single calls can be made to fail.
vi.mock("./played-point", async (importOriginal) => {
  const original = await importOriginal<typeof PlayedPointModule>();
  return { ...original, playNextPoint: vi.fn(original.playNextPoint) };
});

const SEED = 1;
const LONGER_THAN_A_POINT = 60_000;
const scenes: Scene[] = [];
const destroy = vi.fn();

function fakeView(): CourtView {
  return {
    canvas: document.createElement("canvas"),
    show: (scene) => {
      scenes.push(scene);
    },
    destroy,
  };
}

let testRun = 0;
let latestPass: Promise<void> = Promise.resolve();

async function advance(milliseconds: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(milliseconds);
  });
}

/**
 * Vitest does not stop a test that runs into the time limit. Without the check it would go on
 * fast-forwarding in the background and make the following tests fail as well (issue #217).
 */
async function pass(milliseconds: number): Promise<void> {
  const ownRun = testRun;
  // Awaited here and after the test. The result of `act` itself may be awaited only once.
  latestPass = advance(milliseconds);
  await latestPass;
  if (testRun !== ownRun) {
    throw new Error("The test is already over.");
  }
}

async function renderMatch(): Promise<ReturnType<typeof render>> {
  const rendered = render(<MatchDisplay />);
  // First the picture is created, then its first frame is drawn.
  await pass(0);
  await pass(100);
  return rendered;
}

const button = (name: string): HTMLElement => screen.getByRole("button", { name });
const click = (name: string): void => {
  fireEvent.click(button(name));
};
const scoreRow = (player: string): (string | null)[] =>
  within(screen.getByRole("table", { name: "Spielstand" }))
    .getAllByRole("row")
    .filter((row) => row.textContent.includes(player))
    .flatMap((row) => within(row).getAllByRole("cell"))
    .map((cell) => cell.textContent);

const PLAYERS = [
  ["playerA", "Spieler A"],
  ["playerB", "Spieler B"],
] as const;

const columns = (): (string | null)[] =>
  screen.getAllByRole("columnheader").map((header) => header.textContent);

/** State of the match after its first set. */
const setEnd = (seed: number): MatchState =>
  playMatch(seed).find(({ state }) => state.score.setResults.length === 1)!.state;

const finalText = (seed: number): string => {
  const { state, matchWinningPlayer } = playMatch(seed).at(-1)!;
  return finalScoreText(matchWinningPlayer!, state.score);
};

const chooseSeed = (seed: number): void => {
  fireEvent.change(screen.getByRole("textbox", { name: "Seed" }), {
    target: { value: String(seed) },
  });
};

const SHOW_LOG = "Textprotokoll einblenden";
const HIDE_LOG = "Textprotokoll ausblenden";
const log = (): HTMLElement => screen.getByRole("region", { name: "Textprotokoll" });
const linesIn = (element: HTMLElement): (string | null)[] =>
  [...element.querySelectorAll(".log-line")].map((line) => line.textContent);
/** The lines of every shown entry, from top to bottom. */
const logEntries = (): (string | null)[][] => within(log()).queryAllByRole("listitem").map(linesIn);

/** The title of a point, then its other lines, the latest one first. */
const latestFirst = ([title = "", ...others]: readonly string[]): string[] => [
  title,
  ...others.reverse(),
];

/** The entries that belong to the first points of a match, the latest one first. */
const expectedEntries = (
  seed: number,
  count = Infinity,
  detail: MatchLogDetail = "short",
): string[][] =>
  playMatch(seed)
    .slice(0, count)
    .map((point, index) => {
      const loggedPoint = { ...point, number: index + 1 };
      return [
        ...markerLines(loggedPoint, false),
        ...latestFirst(pointLines(loggedPoint, detail, null)),
      ];
    })
    .reverse();

const chooseDetail = (name: string): void => {
  fireEvent.click(screen.getByRole("radio", { name }));
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] });
  scenes.length = 0;
  destroy.mockClear();
  vi.mocked(createCourtView).mockImplementation(() => Promise.resolve(fakeView()));
  vi.spyOn(crypto, "getRandomValues").mockImplementation((array) => {
    if (array instanceof Uint32Array) {
      array[0] = SEED;
    }
    return array;
  });
});

afterEach(async () => {
  testRun++;
  // The pass of a test that ran into the time limit needs the fake timers to finish. React
  // renders nothing in the following tests while it is unfinished.
  await Promise.allSettled([latestPass]);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("MatchDisplay", () => {
  it("waits with both players ready until the match is started", async () => {
    await renderMatch();
    await pass(LONGER_THAN_A_POINT);
    expect(scenes).toHaveLength(1);
    expect(button("Durchlaufen")).toBeEnabled();
    expect(button("Punkt für Punkt")).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Pause" })).toBeNull();
    for (const [player, name] of PLAYERS) {
      expect(scoreRow(name)).toEqual(["0", "0"]);
      const header = screen.getByRole("rowheader", { name: new RegExp(name) });
      expect(header.querySelector(".shirt")).toHaveStyle({
        backgroundColor: PLAYER_COLORS[player].shirt,
      });
    }
    expect(columns()).toEqual(["Spieler", "Punkte", "Satz 1"]);
  });

  it("plays in real time and waits after each point in the mode point by point", async () => {
    await renderMatch();
    click("Punkt für Punkt");
    // The first serve is hit after about 1 s.
    await pass(900);
    expect(scenes.at(-1)?.trails).toHaveLength(0);
    await pass(300);
    expect(scenes.at(-1)?.trails).toHaveLength(1);
    expect(button("Nächster Punkt")).toBeDisabled();
    expect([scoreRow("Spieler A"), scoreRow("Spieler B")].flat()).not.toContain("15");

    await pass(LONGER_THAN_A_POINT);
    expect(button("Nächster Punkt")).toBeEnabled();
    expect(button("Pause")).toBeDisabled();
    const { score } = playMatch(SEED)[0].state;
    expect(score.points.playerA).not.toBe(score.points.playerB);
    for (const [player, name] of PLAYERS) {
      expect(scoreRow(name)).toEqual([playerPointsText(score, player), "0"]);
    }
    const shown = scenes.length;
    await pass(LONGER_THAN_A_POINT);
    expect(scenes).toHaveLength(shown);

    click("Nächster Punkt");
    await pass(100);
    expect(scenes.at(-1)?.trails).toHaveLength(0);
    expect(button("Nächster Punkt")).toBeDisabled();
  });

  it("goes on by itself in the mode continuous, and the mode can be changed", async () => {
    await renderMatch();
    click("Durchlaufen");
    expect(screen.queryByRole("button", { name: "Nächster Punkt" })).toBeNull();
    await pass(LONGER_THAN_A_POINT);
    const shown = scenes.length;
    await pass(LONGER_THAN_A_POINT);
    expect(scenes.length).toBeGreaterThan(shown);
    fireEvent.click(screen.getByRole("radio", { name: "Punkt für Punkt" }));
    await pass(LONGER_THAN_A_POINT);
    expect(button("Nächster Punkt")).toBeEnabled();
  });

  it("freezes the picture while paused", async () => {
    await renderMatch();
    click("Durchlaufen");
    await pass(1500);
    click("Pause");
    await pass(100);
    const shown = scenes.length;
    await pass(LONGER_THAN_A_POINT);
    expect(scenes).toHaveLength(shown);
    click("Weiter");
    await pass(100);
    expect(scenes.length).toBeGreaterThan(shown);
  });

  it("fast-forwards to the end of a set, shows its result and the server", async () => {
    await renderMatch();
    click("Punkt für Punkt");
    expect(button("Vorspulen abbrechen")).toBeDisabled();
    click("Satz");
    expect(button("Satz")).toHaveAttribute("aria-pressed", "true");
    expect(button("Vorspulen abbrechen")).toBeEnabled();
    while (button("Satz").getAttribute("aria-pressed") === "true") {
      await pass(1000);
    }
    expect(columns()).toEqual(["Spieler", "Punkte", "Satz 1", "Satz 2"]);
    const { score, server } = setEnd(SEED);
    for (const [player, name] of PLAYERS) {
      const [result] = score.setResults;
      expect(scoreRow(name)).toEqual(["0", playerSetGamesText(result!, player), "0"]);
      const header = within(screen.getByRole("rowheader", { name: new RegExp(name) }));
      expect(header.queryAllByRole("img", { name: "Aufschlag" })).toHaveLength(
        player === server ? 1 : 0,
      );
    }
    expect(button("Nächster Punkt")).toBeEnabled();
  });

  it("announces the change of ends, which can be skipped", async () => {
    await renderMatch();
    click("Durchlaufen");
    while (screen.queryByText("Seitenwechsel") === null) {
      await pass(500);
    }
    expect(screen.queryByText("Satzpause")).toBeNull();
    // The first change of ends follows the first game, so the two players differ.
    const { games } = playMatch(SEED).find(({ endsGame }) => endsGame)!.state.score;
    expect(games.playerA).not.toBe(games.playerB);
    for (const [player, name] of PLAYERS) {
      expect(scoreRow(name)).toEqual(["0", String(games[player])]);
    }
    const shown = scenes.length;
    const halves = scenes.at(-1)?.players.playerA.courtHalf;
    click("Überspringen");
    await pass(100);
    expect(screen.queryByText("Seitenwechsel")).toBeNull();
    expect(scenes.length).toBeGreaterThan(shown);
    expect(scenes.at(-1)?.players.playerA.courtHalf).not.toBe(halves);
  });

  it("announces a set break, here without a change of ends", async () => {
    // Its first set ends after 10 games; changes with the balancing values.
    const EVEN_SET_SEED = 8;
    await renderMatch();
    chooseSeed(EVEN_SET_SEED);
    click("Durchlaufen");
    click("Satz");
    while (screen.queryByText("Satzpause") === null) {
      await pass(500);
    }
    expect(columns()).toContain("Satz 2");
    expect(screen.queryByText("Seitenwechsel")).toBeNull();
  });

  it("shows the last final picture freely before the final score covers it", async () => {
    await renderMatch();
    click("Durchlaufen");
    click("Match");
    // Checked thousands of times. Queries of the Testing Library search the whole page and
    // would take most of the time limit (issue #217).
    const scoreboard = screen.getByRole("table", { name: "Spielstand" });
    while (scoreboard.textContent.includes("Punkte")) {
      await pass(100);
    }
    expect(screen.queryByRole("region", { name: "Endstand" })).toBeNull();
    for (const target of ["Aufschlagspiel", "Satz", "Match"]) {
      expect(button(target)).toBeDisabled();
    }
    expect(button("Pause")).toBeEnabled();
    expect(button("Sofort zum Ergebnis")).toBeEnabled();
    expect(columns()).toHaveLength(1 + playMatch(SEED).at(-1)!.state.score.setResults.length);
    await pass(1000);
    expect(screen.getByRole("region", { name: "Endstand" })).toBeInTheDocument();
  });

  it("jumps to the final score and back to the start of the same or a new match", async () => {
    await renderMatch();
    const first = scenes.at(-1);
    click("Durchlaufen");
    await pass(1500);
    const shown = scenes.length;
    click("Sofort zum Ergebnis");
    await pass(LONGER_THAN_A_POINT);
    expect(scenes).toHaveLength(shown + 1);

    const { score } = playMatch(SEED).at(-1)!.state;
    const result = screen.getByRole("region", { name: "Endstand" });
    expect(result).toHaveTextContent(finalText(SEED));
    expect(result).toHaveTextContent(`Seed ${String(SEED)}`);
    expect(columns()).toEqual([
      "Spieler",
      ...score.setResults.map((_, n) => `Satz ${String(n + 1)}`),
    ]);
    expect(screen.queryByRole("button", { name: "Pause" })).toBeNull();

    click("Gleiches Match");
    await pass(100);
    expect(button("Durchlaufen")).toBeEnabled();
    expect(scenes.at(-1)).toEqual(first);

    click("Durchlaufen");
    click("Sofort zum Ergebnis");
    vi.mocked(crypto.getRandomValues).mockImplementation((array) => {
      if (array instanceof Uint32Array) {
        array[0] = SEED + 1;
      }
      return array;
    });
    click("Neues Match");
    await pass(100);
    click("Punkt für Punkt");
    click("Sofort zum Ergebnis");
    expect(screen.getByRole("region", { name: "Endstand" })).toHaveTextContent(
      `Seed ${String(SEED + 1)}`,
    );
  });

  it("shows a random seed that can be replaced before the start", async () => {
    await renderMatch();
    const field = screen.getByRole("textbox", { name: "Seed" });
    expect(field).toHaveValue(String(SEED));

    fireEvent.change(field, { target: { value: "abc" } });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Ein Seed muss eine ganze Zahl von 0 bis 4294967295 sein.",
    );
    expect(button("Durchlaufen")).toBeDisabled();

    const OTHER_SEED = 279;
    chooseSeed(OTHER_SEED);
    expect(screen.queryByRole("alert")).toBeNull();
    click("Durchlaufen");
    expect(screen.queryByRole("textbox", { name: "Seed" })).toBeNull();
    click("Sofort zum Ergebnis");
    const result = screen.getByRole("region", { name: "Endstand" });
    expect(result).toHaveTextContent(finalText(OTHER_SEED));
    expect(result).toHaveTextContent(`Seed ${String(OTHER_SEED)}`);

    click("Gleiches Match");
    expect(screen.getByRole("textbox", { name: "Seed" })).toHaveValue(String(OTHER_SEED));
  });

  it("explains the color of every shot type", async () => {
    await renderMatch();
    const items = screen.getAllByRole("listitem");
    const expected = [
      ["Power", TRAIL_COLORS.power],
      ["Topspin, Kick-Aufschlag", TRAIL_COLORS.topspin],
      ["Slice", TRAIL_COLORS.slice],
      ["Stop", TRAIL_COLORS.dropShot],
      ["Lob", TRAIL_COLORS.lob],
      ["Volley", TRAIL_COLORS.volley],
      ["Schmetterball", TRAIL_COLORS.smash],
    ] as const;
    expect(items).toHaveLength(expected.length);
    expect(new Set(expected.map(([, color]) => color)).size).toBe(expected.length);
    for (const [index, [label, color]] of expected.entries()) {
      expect(items[index]).toHaveTextContent(label);
      expect(items[index]?.querySelector(".trail-sample")).toHaveStyle({ backgroundColor: color });
    }
  });

  it("shows the match log only on request, instead of the colors of the trail", async () => {
    await renderMatch();
    expect(screen.queryByRole("region", { name: "Textprotokoll" })).toBeNull();
    click(SHOW_LOG);
    expect(log()).toHaveTextContent(matchLogHeader(SEED, playMatch(SEED)[0].before.server));
    expect(logEntries()).toEqual([]);
    // Only an element with the focus can be scrolled with the keyboard.
    const list = within(log()).getByRole("list");
    list.focus();
    expect(list).toHaveFocus();
    expect(screen.queryByRole("region", { name: "Farben der Ballspur" })).toBeNull();
    click(HIDE_LOG);
    expect(screen.queryByRole("region", { name: "Textprotokoll" })).toBeNull();
    expect(screen.getByRole("region", { name: "Farben der Ballspur" })).toBeInTheDocument();
  });

  it("lets the running point grow with the picture and ends it with the score", async () => {
    await renderMatch();
    click(SHOW_LOG);
    click("Punkt für Punkt");
    const [first] = playMatch(SEED);
    const hasNewScore = (): boolean =>
      [scoreRow("Spieler A"), scoreRow("Spieler B")].flat().includes("15");
    const seen = new Set<number>();
    while (!hasNewScore()) {
      const [entry = [], ...others] = logEntries();
      expect(others).toEqual([]);
      // As many shots as the picture has shown, and never the last line of the point.
      // Both serves start at the same place, but their trails have different colors.
      const trail = scenes.at(-1)?.trails.at(-1);
      const numberOfHits =
        first.timeline.shots.findIndex(
          ({ event }) =>
            trailShotType(event) === trail?.shotType &&
            JSON.stringify(event.contactPoint) === JSON.stringify(trail.points[0]),
        ) + 1;
      expect(entry).toHaveLength(1 + numberOfHits);
      expect(entry.join()).not.toContain("Punkt für");
      // The latest shot stands directly below the title.
      const hitters = first.timeline.shots.slice(0, numberOfHits).map(({ event }) => event);
      expect(entry.slice(1).map((line) => /([AB]): /.exec(line ?? "")?.[1])).toEqual(
        hitters.reverse().map(({ hittingPlayer }) => (hittingPlayer === "playerA" ? "A" : "B")),
      );
      seen.add(numberOfHits);
      await pass(50);
    }
    expect(seen.size).toBe(first.timeline.shots.length + 1);
    expect(logEntries()).toEqual(expectedEntries(SEED, 1));
  });

  it("shows what ended with a point only with the final picture", async () => {
    await renderMatch();
    click(SHOW_LOG);
    click("Durchlaufen");
    click("Aufschlagspiel");
    const gameEnd = playMatch(SEED).findIndex(({ endsGame }) => endsGame) + 1;
    const games = (): (string | null | undefined)[] => PLAYERS.map(([, name]) => scoreRow(name)[1]);
    const region = log();
    while (region.querySelectorAll("li").length < gameEnd) {
      expect(region.querySelector(".markers")).toBeNull();
      await pass(100);
    }
    // The last point of the game is running now; neither log nor score tell how it ends.
    let steps = 0;
    while (!region.textContent.includes("GAME")) {
      expect(region.querySelector(".markers")).toBeNull();
      expect(games()).toEqual(["0", "0"]);
      await pass(100);
      steps += 1;
    }
    expect(steps).toBeGreaterThan(3);
    expect(games()).toContain("1");
    expect(logEntries()).toEqual(expectedEntries(SEED, gameEnd));
    expect(logEntries()[0]?.slice(0, 2)).toEqual([
      expect.stringMatching(/^>>> GAME/),
      expect.stringMatching(/^--- CHANGEOVER/),
    ]);
  });

  it("shows the running point also if the log is opened during it", async () => {
    await renderMatch();
    click("Punkt für Punkt");
    await pass(LONGER_THAN_A_POINT);
    click("Nächster Punkt");
    await pass(1500);
    expect(scenes.at(-1)?.trails).toHaveLength(1);
    click(SHOW_LOG);
    const [running, ...others] = logEntries();
    expect(others).toEqual(expectedEntries(SEED, 1));
    expect(running).toHaveLength(2);
    // Hidden and shown again during the rally, which goes on meanwhile.
    click(HIDE_LOG);
    expect(screen.queryByRole("region", { name: "Textprotokoll" })).toBeNull();
    const shown = scenes.length;
    await pass(100);
    expect(scenes.length).toBeGreaterThan(shown);
    click(SHOW_LOG);
    expect(logEntries()).toHaveLength(2);
    await pass(LONGER_THAN_A_POINT);
    expect(logEntries()).toEqual(expectedEntries(SEED, 2));
  });

  it("switches the detail of the whole log at any time and keeps it for the next match", async () => {
    await renderMatch();
    click(SHOW_LOG);
    expect(screen.getByRole("radio", { name: "Kurz" })).toBeChecked();
    // On the start screen it already counts for the match to come.
    chooseDetail("Voll");
    click("Punkt für Punkt");
    await pass(1500);
    expect(logEntries()[0]?.[1]).toContain(" km/h");
    await pass(LONGER_THAN_A_POINT);
    expect(logEntries()).toEqual(expectedEntries(SEED, 1, "full"));
    chooseDetail("Kurz");
    expect(logEntries()).toEqual(expectedEntries(SEED, 1));

    // During the rally, which goes on meanwhile, and while paused.
    click("Nächster Punkt");
    await pass(1500);
    for (const isPaused of [false, true]) {
      if (isPaused) {
        click("Pause");
      }
      expect(logEntries()[0]?.[1]).not.toContain("km/h");
      chooseDetail("Voll");
      const [running, ...others] = logEntries();
      expect(running?.[1]).toContain(" km/h");
      expect(others).toEqual(expectedEntries(SEED, 1, "full"));
      chooseDetail("Kurz");
      expect(logEntries()[1]).toEqual(expectedEntries(SEED, 1)[0]);
    }

    chooseDetail("Voll");
    click("Sofort zum Ergebnis");
    expect(logEntries()).toEqual(expectedEntries(SEED, Infinity, "full"));
    chooseDetail("Kurz");
    expect(logEntries()).toEqual(expectedEntries(SEED));
    chooseDetail("Voll");
    click(HIDE_LOG);
    click("Neues Match");
    click(SHOW_LOG);
    expect(screen.getByRole("radio", { name: "Voll" })).toBeChecked();
    click("Durchlaufen");
    click("Sofort zum Ergebnis");
    expect(logEntries()).toEqual(expectedEntries(SEED, Infinity, "full"));
  });

  it("shows all earlier points in the log if it is opened late, also while paused", async () => {
    await renderMatch();
    click("Durchlaufen");
    while (screen.queryByText("Seitenwechsel") === null) {
      await pass(500);
    }
    click("Pause");
    click(SHOW_LOG);
    const numberOfPoints = playMatch(SEED).findIndex(({ endsGame }) => endsGame) + 1;
    const entries = logEntries();
    expect(entries).toEqual(expectedEntries(SEED, numberOfPoints));
    // What ended with the point stands above it.
    expect(entries[0]?.[0]).toMatch(/^>>> GAME/);
    expect(entries[0]?.[1]).toMatch(/^--- CHANGEOVER/);
    expect(entries[0]?.[2]).toMatch(/^Punkt \d+ \|/);
    click(HIDE_LOG);
    expect(button("Weiter")).toBeEnabled();
  });

  it("completes the log at once with the result and starts anew with the next match", async () => {
    const OTHER_SEED = 3;
    await renderMatch();
    click("Durchlaufen");
    click("Sofort zum Ergebnis");
    click(SHOW_LOG);
    expect(logEntries()).toEqual(expectedEntries(SEED));
    click(HIDE_LOG);
    expect(screen.queryByRole("region", { name: "Textprotokoll" })).toBeNull();
    expect(screen.getByRole("region", { name: "Endstand" })).toBeInTheDocument();
    click(SHOW_LOG);
    expect(logEntries()).toEqual(expectedEntries(SEED));

    click("Gleiches Match");
    expect(logEntries()).toEqual([]);
    chooseSeed(OTHER_SEED);
    expect(log()).toHaveTextContent(
      matchLogHeader(OTHER_SEED, playMatch(OTHER_SEED)[0].before.server),
    );
    click("Durchlaufen");
    click("Sofort zum Ergebnis");
    expect(logEntries()).toEqual(expectedEntries(OTHER_SEED));
    click("Neues Match");
    expect(logEntries()).toEqual([]);
  });

  it("says so if not even the first point can be played, and offers a new match", async () => {
    vi.mocked(playNextPoint).mockImplementationOnce(() => {
      throw new Error("engine error");
    });
    await renderMatch();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Der nächste Punkt konnte nicht berechnet werden.",
    );
    click("Neues Match");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(button("Durchlaufen")).toBeEnabled();
  });

  it("keeps the last picture and says so if a later point cannot be played", async () => {
    await renderMatch();
    click("Punkt für Punkt");
    await pass(LONGER_THAN_A_POINT);
    const lastPicture = scenes.at(-1);
    vi.mocked(playNextPoint).mockImplementationOnce(() => {
      throw new Error("engine error");
    });
    click(SHOW_LOG);
    click("Nächster Punkt");
    await pass(LONGER_THAN_A_POINT);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Der nächste Punkt konnte nicht berechnet werden.",
    );
    expect(scenes.at(-1)).toEqual(lastPicture);
    expect(logEntries()).toEqual(expectedEntries(SEED, 1));
    expect(screen.queryByRole("button", { name: "Nächster Punkt" })).toBeNull();
    expect(button("Neues Match")).toBeEnabled();
  });

  it("takes the notice away if the point after it cannot be played", async () => {
    await renderMatch();
    click("Durchlaufen");
    while (screen.queryByText("Seitenwechsel") === null) {
      await pass(500);
    }
    vi.mocked(playNextPoint).mockImplementationOnce(() => {
      throw new Error("engine error");
    });
    click("Überspringen");
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.queryByText("Seitenwechsel")).toBeNull();
    expect(screen.queryByRole("button", { name: "Überspringen" })).toBeNull();
    expect(button("Neues Match")).toBeEnabled();
  });

  it("says so if the browser cannot draw the court", async () => {
    vi.mocked(createCourtView).mockRejectedValue(new Error("no WebGL"));
    await renderMatch();
    expect(screen.getByRole("alert")).toHaveTextContent("Der Platz kann nicht angezeigt werden.");
    expect(button("Durchlaufen")).toBeDisabled();
    expect(button("Punkt für Punkt")).toBeDisabled();
  });

  it("removes the picture when it is closed", async () => {
    const { unmount } = await renderMatch();
    unmount();
    expect(destroy).toHaveBeenCalledOnce();
  });
});
