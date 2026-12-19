import { describe, expect, it } from "vitest";
import { greet } from "./example.ts";

describe("example", () => {
  it("greets with the given name", () => {
    expect(greet("Tennis")).toBe("Hallo Tennis – tools/ funktioniert.");
  });
});
