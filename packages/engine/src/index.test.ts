import { describe, expect, it } from "vitest";
import * as engine from "./index";
import { ENGINE_NAME } from "./index";

describe("engine interface", () => {
  it("exports the placeholder", () => {
    expect(ENGINE_NAME).toBe("Tennis Manager Engine");
  });

  // Snapshot of the public interface (code conventions §2, "Öffentliche Schnittstelle";
  // ADR 0003): every added, renamed or removed runtime export must be reflected here
  // on purpose. Exported types are not covered.
  it("exports exactly the documented runtime names", () => {
    expect(Object.keys(engine).sort()).toEqual([
      "ENGINE_NAME",
      "STANDARD_SCORING_FORMAT",
      "createRngStreams",
      "nextFloat",
      "nextInt",
      "startMatch",
      "step",
    ]);
  });
});
