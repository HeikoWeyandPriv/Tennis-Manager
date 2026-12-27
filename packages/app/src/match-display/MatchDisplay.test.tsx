import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TRAIL_COLORS } from "./colors";
import { createCourtView, type CourtView } from "./court-view";
import { MatchDisplay } from "./MatchDisplay";
import type { Scene } from "./point-timeline";

// jsdom has no WebGL; the scenes handed to the picture are what counts here.
vi.mock("./court-view", () => ({ createCourtView: vi.fn() }));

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
    const { container } = render(<MatchDisplay />);
    const labels = screen.getAllByRole("listitem").map((item) => item.textContent);
    expect(labels).toEqual(["Power", "Topspin, Kick-Aufschlag", "Slice", "Stop", "Lob"]);
    const samples = [...container.querySelectorAll<HTMLElement>(".trail-sample")];
    expect(samples).toHaveLength(Object.keys(TRAIL_COLORS).length);
    expect(samples[0]).toHaveStyle({ backgroundColor: TRAIL_COLORS.power });
  });

  it("says so if the browser cannot draw the court", async () => {
    vi.mocked(createCourtView).mockRejectedValue(new Error("no WebGL"));
    render(<MatchDisplay />);
    await pass(0);
    expect(screen.getByRole("alert")).toHaveTextContent("Der Platz kann nicht angezeigt werden.");
  });

  it("removes the picture when it is closed", async () => {
    const { unmount } = render(<MatchDisplay />);
    await pass(0);
    unmount();
    expect(destroy).toHaveBeenCalledOnce();
  });
});
