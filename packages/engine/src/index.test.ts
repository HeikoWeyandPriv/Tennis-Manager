import { describe, expect, it } from "vitest";
import * as engine from "./index";

describe("engine interface", () => {
  // Snapshot of the public interface (code conventions §2, "Öffentliche Schnittstelle";
  // ADR 0003): every added, renamed or removed runtime export must be reflected here
  // on purpose. Exported types are not covered.
  it("exports exactly the documented runtime names", () => {
    expect(Object.keys(engine).sort()).toEqual([
      "STANDARD_SCORING_FORMAT",
      "createRngStreams",
      "nextFloat",
      "nextInt",
      "simulatePoint",
      "startMatch",
      "step",
    ]);
  });
});
