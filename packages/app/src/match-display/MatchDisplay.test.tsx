import type { MatchState, PlayerId } from "@tennis-manager/engine";
import { finalScoreText, playerSetGamesText } from "@tennis-manager/match-text";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TRAIL_COLORS } from "./colors";
import { createCourtView, type CourtView } from "./court-view";
import { MatchDisplay } from "./MatchDisplay";
import type * as PlayedPointModule from "./played-point";
import { playNextPoint, startNeutralMatch } from "./played-point";
import type { Scene } from "./point-timeline";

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

async function pass(milliseconds: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(milliseconds);
  });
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

const columns = (): (string | null)[] =>
  screen.getAllByRole("columnheader").map((header) => header.textContent);

/** State of the match after its first set. */
function setEnd(seed: number): MatchState {
  let point = playNextPoint(startNeutralMatch(seed));
  while (!point.endsSet) {
    point = playNextPoint(point.state);
  }
  return point.state;
}

function finalState(seed: number): { state: MatchState; winner: PlayerId } {
  let point = playNextPoint(startNeutralMatch(seed));
  while (point.matchWinner === null) {
    point = playNextPoint(point.state);
  }
  return { state: point.state, winner: point.matchWinner };
}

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

afterEach(() => {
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
    expect(scoreRow("Spieler A")).toEqual(["0", "0"]);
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
    expect([scoreRow("Spieler A"), scoreRow("Spieler B")].flat()).toContain("15");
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
    const { score } = setEnd(SEED);
    expect(scoreRow("Spieler A")).toEqual([
      "0",
      playerSetGamesText(score.setResults[0]!, "playerA"),
      "0",
    ]);
    expect(screen.getAllByRole("img", { name: "Aufschlag" })).toHaveLength(1);
    expect(button("Nächster Punkt")).toBeEnabled();
  });

  it("announces the change of ends, which can be skipped", async () => {
    await renderMatch();
    click("Durchlaufen");
    while (screen.queryByText("Seitenwechsel") === null) {
      await pass(500);
    }
    const shown = scenes.length;
    const halves = scenes.at(-1)?.players.playerA.courtHalf;
    click("Überspringen");
    await pass(100);
    expect(screen.queryByText("Seitenwechsel")).toBeNull();
    expect(scenes.length).toBeGreaterThan(shown);
    expect(scenes.at(-1)?.players.playerA.courtHalf).not.toBe(halves);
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

    const { state, winner } = finalState(SEED);
    const result = screen.getByRole("region", { name: "Endstand" });
    expect(result).toHaveTextContent(finalScoreText(winner, state.score));
    expect(result).toHaveTextContent(`Seed ${String(SEED)}`);
    expect(columns()).toEqual([
      "Spieler",
      ...state.score.setResults.map((_, n) => `Satz ${String(n + 1)}`),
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
    fireEvent.change(field, { target: { value: String(OTHER_SEED) } });
    expect(screen.queryByRole("alert")).toBeNull();
    click("Durchlaufen");
    expect(screen.queryByRole("textbox", { name: "Seed" })).toBeNull();
    click("Sofort zum Ergebnis");
    const { state, winner } = finalState(OTHER_SEED);
    const result = screen.getByRole("region", { name: "Endstand" });
    expect(result).toHaveTextContent(finalScoreText(winner, state.score));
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
    ] as const;
    expect(items).toHaveLength(expected.length);
    for (const [index, [label, color]] of expected.entries()) {
      expect(items[index]).toHaveTextContent(label);
      expect(items[index]?.querySelector(".trail-sample")).toHaveStyle({ backgroundColor: color });
    }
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
    click("Nächster Punkt");
    await pass(LONGER_THAN_A_POINT);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Der nächste Punkt konnte nicht berechnet werden.",
    );
    expect(scenes.at(-1)).toEqual(lastPicture);
    expect(screen.queryByRole("button", { name: "Nächster Punkt" })).toBeNull();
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
