import { describe, expect, it } from "vitest";
import { INVALID_SEED_TEXT, parseSeed } from "./seed-text";

describe("parseSeed", () => {
  it.each([
    ["0", 0],
    [" 279 ", 279],
    ["4294967295", 4294967295],
  ])("reads %j", (text, seed) => {
    expect(parseSeed(text)).toBe(seed);
  });

  it.each(["", " ", "-1", "1.5", "1e3", "0x10", "abc", "4294967296"])("rejects %j", (text) => {
    expect(parseSeed(text)).toBeNull();
  });

  it("names the limits in the text for an invalid seed", () => {
    expect(INVALID_SEED_TEXT).toBe("Ein Seed muss eine ganze Zahl von 0 bis 4294967295 sein.");
  });
});
