import { describe, expect, it, vi } from "vitest";
import * as playedPoint from "./played-point";
import { createMatchStore, randomSeed } from "./match-store";

// The real engine, but single calls can be made to fail.
vi.mock("./played-point", async (importOriginal) => {
  const original = await importOriginal<typeof playedPoint>();
  return { ...original, playNextPoint: vi.fn(original.playNextPoint) };
});

function failNextPoint(): void {
  vi.mocked(playedPoint.playNextPoint).mockImplementationOnce(() => {
    throw new Error("engine error");
  });
}

describe("createMatchStore", () => {
  it("prepares a new match with a new seed and the same match with the same one", () => {
    const seeds = [7, 8];
    const store = createMatchStore(() => seeds.shift()!);
    const first = store.getState();
    expect(first.seed).toBe(7);
    store.actions.start("continuous");
    store.actions.skipToResult();
    expect(store.getState().stage.kind).toBe("matchEnd");
    store.actions.prepareSameMatch();
    expect(store.getState()).toMatchObject({ seed: 7, stage: { kind: "ready" } });
    expect(store.getState().point?.state).toEqual(first.point?.state);
    store.actions.prepareNewMatch();
    expect(store.getState()).toMatchObject({ seed: 8, stage: { kind: "ready" } });
  });

  it.each([
    ["the first point", 0],
    ["a later point", 1],
    ["the skipped rest", 2],
  ])("keeps the cause if the engine fails at %s, and a new match is possible", (_name, step) => {
    if (step === 0) {
      failNextPoint();
    }
    const store = createMatchStore(() => 1);
    store.actions.start("continuous");
    if (step > 0) {
      failNextPoint();
    }
    if (step === 1) {
      store.actions.advance(60);
    } else {
      store.actions.skipToResult();
    }
    const { error, stage } = store.getState();
    expect(error?.cause).toEqual(new Error("engine error"));
    expect(stage.kind).not.toBe("matchEnd");
    const failed = store.getState();
    store.actions.advance(60);
    expect(store.getState()).toBe(failed);
    store.actions.prepareNewMatch();
    expect(store.getState().error).toBeNull();
  });
});

describe("randomSeed", () => {
  it("is a different whole number of 32 bits each time", () => {
    const seeds = Array.from({ length: 20 }, randomSeed);
    expect(new Set(seeds).size).toBeGreaterThan(1);
    for (const seed of seeds) {
      expect(Number.isInteger(seed) && seed >= 0 && seed < 2 ** 32).toBe(true);
    }
  });
});
