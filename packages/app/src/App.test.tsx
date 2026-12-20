import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "./App";

describe("App", () => {
  it("shows the title and the standard scoring format from the engine", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: "Tennis Manager" })).toBeInTheDocument();
    expect(
      screen.getByText(
        "Zählformat Standard: 2 Gewinnsätze, 6 Games pro Satz, Tiebreak bis 7 Punkte",
      ),
    ).toBeInTheDocument();
  });
});
