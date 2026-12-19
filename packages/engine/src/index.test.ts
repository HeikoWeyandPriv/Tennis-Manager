import { describe, expect, it } from "vitest";
import { ENGINE_NAME } from "./index";

describe("engine interface", () => {
  it("exports the placeholder", () => {
    expect(ENGINE_NAME).toBe("Tennis Manager Engine");
  });
});
