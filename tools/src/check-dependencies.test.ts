import { describe, expect, it } from "vitest";
import {
  APPROVED_DEPENDENCIES,
  compareDependencies,
  readDeclaredDependencies,
  REPOSITORY_ROOT,
} from "./check-dependencies.ts";

const approved = [{ name: "react", reason: "checked" }];

describe("compareDependencies", () => {
  it("accepts exactly the approved dependencies", () => {
    expect(compareDependencies("packages/app", ["react"], approved)).toEqual([]);
  });

  it("reports a dependency that is not approved", () => {
    expect(compareDependencies("packages/app", ["react", "axios"], approved)).toEqual([
      "packages/app: Abhängigkeit axios ist nicht freigegeben",
    ]);
  });

  it("reports an approved dependency that is no longer used", () => {
    expect(compareDependencies("packages/app", [], approved)).toEqual([
      "packages/app: freigegebene Abhängigkeit react wird nicht mehr verwendet",
    ]);
  });
});

describe("readDeclaredDependencies", () => {
  it("reads the runtime dependencies of the real packages, not the dev dependencies", () => {
    const app = readDeclaredDependencies(REPOSITORY_ROOT, "packages/app");
    expect(app).toContain("react");
    expect(app).not.toContain("vitest");
    expect(readDeclaredDependencies(REPOSITORY_ROOT, "packages/engine")).toEqual([]);
  });

  it("matches the approved list for every checked package", () => {
    for (const [packageDir, entries] of Object.entries(APPROVED_DEPENDENCIES)) {
      const declared = readDeclaredDependencies(REPOSITORY_ROOT, packageDir);
      expect(compareDependencies(packageDir, declared, entries)).toEqual([]);
    }
  });
});
