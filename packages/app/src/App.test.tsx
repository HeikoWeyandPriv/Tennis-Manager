import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { App } from "./App";

// jsdom has no WebGL.
vi.mock("./match-display/court-view", () => ({
  createCourtView: () => new Promise(() => undefined),
}));

describe("App", () => {
  it("shows the match", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: "Tennis Manager" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nächster Punkt" })).toBeInTheDocument();
  });
});
