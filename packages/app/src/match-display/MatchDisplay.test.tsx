import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TRAIL_COLORS } from "./colors";
import { createCourtView, type CourtView } from "./court-view";
import { MatchDisplay } from "./MatchDisplay";
import type * as PlayedPointModule from "./played-point";
import { playNextPoint } from "./played-point";
import type { Scene } from "./point-timeline";

// jsdom has no WebGL; the scenes handed to the picture are what counts here.
vi.mock("./court-view", () => ({ createCourtView: vi.fn() }));
// The real engine, but single calls can be made to fail.
vi.mock("./played-point", async (importOriginal) => {
  const original = await importOriginal<typeof PlayedPointModule>();
  return { ...original, playNextPoint: vi.fn(original.playNextPoint) };
});

const scenes: Scene[] = [];
const destroy = vi.fn();
const LONGER_THAN_A_POINT = 60_000;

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

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] });
  scenes.length = 0;
  destroy.mockClear();
  vi.mocked(createCourtView).mockImplementation(() => Promise.resolve(fakeView()));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("MatchDisplay", () => {
  it("waits with both players ready until the first click", async () => {
    render(<MatchDisplay />);
    await pass(LONGER_THAN_A_POINT);
    expect(screen.getByRole("button", { name: "Nächster Punkt" })).toBeEnabled();
    expect(scenes).toHaveLength(1);
  });

  it("plays one point per click in real time and keeps its final picture", async () => {
    render(<MatchDisplay />);
    await pass(0);
    const button = screen.getByRole("button", { name: "Nächster Punkt" });
    fireEvent.click(button);
    expect(button).toBeDisabled();
    // The first serve is hit after about 1 s.
    await pass(900);
    expect(scenes.at(-1)?.trails).toHaveLength(0);
    await pass(300);
    expect(scenes.at(-1)?.trails).toHaveLength(1);

    await pass(LONGER_THAN_A_POINT);
    expect(button).toBeEnabled();
    const shown = scenes.length;
    const final = scenes.at(-1);
    await pass(LONGER_THAN_A_POINT);
    expect(scenes).toHaveLength(shown);

    fireEvent.click(button);
    expect(button).toBeDisabled();
    expect(scenes.at(-1)).not.toEqual(final);
  });

  it("explains the color of every shot type", () => {
    render(<MatchDisplay />);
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

  it("says so if not even the first point can be played", () => {
    vi.mocked(playNextPoint).mockImplementationOnce(() => {
      throw new Error("engine error");
    });
    render(<MatchDisplay />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Der nächste Punkt konnte nicht berechnet werden.",
    );
    expect(screen.getByRole("button", { name: "Nächster Punkt" })).toBeDisabled();
  });

  it("keeps the last picture and says so if a later point cannot be played", async () => {
    const { container } = render(<MatchDisplay />);
    await pass(0);
    const button = screen.getByRole("button", { name: "Nächster Punkt" });
    fireEvent.click(button);
    await pass(LONGER_THAN_A_POINT);
    const lastPicture = scenes.at(-1);
    vi.mocked(playNextPoint).mockImplementationOnce(() => {
      throw new Error("engine error");
    });
    fireEvent.click(button);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Der nächste Punkt konnte nicht berechnet werden.",
    );
    expect(button).toBeDisabled();
    expect(container.querySelector("canvas")).toBeInTheDocument();
    await pass(LONGER_THAN_A_POINT);
    expect(scenes.at(-1)).toEqual(lastPicture);
  });

  it("says so if the browser cannot draw the court", async () => {
    vi.mocked(createCourtView).mockRejectedValue(new Error("no WebGL"));
    render(<MatchDisplay />);
    await pass(0);
    expect(screen.getByRole("alert")).toHaveTextContent("Der Platz kann nicht angezeigt werden.");
    expect(screen.getByRole("button", { name: "Nächster Punkt" })).toBeDisabled();
  });

  it("removes the picture when it is closed", async () => {
    const { unmount } = render(<MatchDisplay />);
    await pass(0);
    unmount();
    expect(destroy).toHaveBeenCalledOnce();
  });
});
