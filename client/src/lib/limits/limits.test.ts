import { describe, expect, it } from "vitest";
import { levelFor, worstLevel } from "./limits";

describe("levelFor", () => {
  it.each([
    [null, "unknown"],
    [undefined, "unknown"],
    [0, "ok"],
    [0.79, "ok"],
    [0.8, "warn"],
    [0.99, "warn"],
    [1, "over"],
    [2, "over"],
  ] as const)("%s of 1 → %s", (value, level) => {
    expect(levelFor(value, 1)).toBe(level);
  });
});

describe("worstLevel", () => {
  it("picks the most severe", () => {
    expect(worstLevel([])).toBe("unknown");
    expect(worstLevel(["ok", "unknown"])).toBe("ok");
    expect(worstLevel(["ok", "warn", "ok"])).toBe("warn");
    expect(worstLevel(["warn", "over", "ok"])).toBe("over");
  });
});
