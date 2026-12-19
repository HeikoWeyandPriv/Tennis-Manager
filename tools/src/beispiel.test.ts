import { describe, expect, it } from "vitest";
import { gruss } from "./beispiel.ts";

describe("beispiel", () => {
  it("grüßt mit dem übergebenen Namen", () => {
    expect(gruss("Tennis")).toBe("Hallo Tennis – tools/ funktioniert.");
  });
});
