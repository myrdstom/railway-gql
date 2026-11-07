import { describe, expect, it } from "vitest";
import { FREE_PLAN } from "../limits/limits";
import { PRESETS, findPreset } from "./presets";

describe("presets", () => {
  it("all fit the Free plan per-container limits", () => {
    for (const p of PRESETS) {
      expect(p.imageMb / 1000, p.image).toBeLessThan(FREE_PLAN.imageGb);
      expect(p.typicalRamMb / 1000, p.image).toBeLessThan(FREE_PLAN.memoryGb);
    }
  });

  it("have unique images", () => {
    expect(new Set(PRESETS.map((p) => p.image)).size).toBe(PRESETS.length);
  });

  it("findPreset matches trimmed image names", () => {
    expect(findPreset(" nginx:alpine ")?.label).toBe("Nginx");
    expect(findPreset("unknown")).toBeUndefined();
  });
});
