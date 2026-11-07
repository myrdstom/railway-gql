import { describe, expect, it } from "vitest";
import { makeContainer } from "../../test/render";
import { containerMetrics, monthlyCost } from "./metrics";

const byKey = (c: ReturnType<typeof makeContainer>) =>
  Object.fromEntries(containerMetrics(c).map((m) => [m.key, m]));

describe("containerMetrics", () => {
  it("reports every free-plan limit for a healthy container", () => {
    const m = byKey(makeContainer());
    expect(Object.keys(m)).toEqual(["image", "memory", "cpu", "volume", "ephemeral"]);
    expect(m.image).toMatchObject({ value: 0.026, valueText: "26 MB", level: "ok" });
    expect(m.memory).toMatchObject({ valueText: "10 MB", limitText: "500 MB", level: "ok" });
    expect(m.cpu.valueText).toBe("0.001 vCPU");
    expect(m.volume).toMatchObject({ value: null, valueText: "None attached", level: "unknown" });
  });

  it("flags values over the limits", () => {
    const m = byKey(
      makeContainer({
        imageSizeBytes: 4.66e9,
        usage: { memoryGb: 0.5, cpuVcpu: 0.9, ephemeralDiskGb: 1.1, volume: null },
      }),
    );
    expect(m.image.level).toBe("over");
    expect(m.memory.level).toBe("over");
    expect(m.cpu.level).toBe("warn");
    expect(m.ephemeral.level).toBe("over");
  });

  it("handles unknown image size and missing usage", () => {
    const m = byKey(makeContainer({ imageSizeBytes: null, usage: null }));
    expect(m.image).toMatchObject({ valueText: "Unknown", level: "unknown" });
    expect(m.image.hint).toMatch(/Couldn't read/);
    expect(m.memory).toMatchObject({ valueText: "No data yet", level: "unknown" });
  });

  it("judges a volume by usage, but flags one provisioned above the allowance", () => {
    const full = byKey(
      makeContainer({
        usage: { memoryGb: 0, cpuVcpu: 0, ephemeralDiskGb: 0, volume: { usedGb: 0.1, sizeGb: 0.5, mountPath: "/d" } },
      }),
    );
    expect(full.volume).toMatchObject({ value: 0.1, valueText: "100 MB used of 500 MB", level: "ok" });
    expect(full.volume.hint).toContain("/d");

    const big = byKey(
      makeContainer({
        usage: { memoryGb: 0, cpuVcpu: 0, ephemeralDiskGb: 0, volume: { usedGb: 0.1, sizeGb: 5, mountPath: "/d" } },
      }),
    );
    expect(big.volume.level).toBe("over");
  });
});

describe("monthlyCost", () => {
  it("prices RAM, CPU and volume", () => {
    const c = makeContainer({
      usage: { memoryGb: 0.5, cpuVcpu: 0.1, ephemeralDiskGb: 0, volume: { usedGb: 0, sizeGb: 1, mountPath: "/" } },
    });
    expect(monthlyCost(c)).toBeCloseTo(0.5 * 10 + 0.1 * 20 + 1 * 0.15);
  });

  it("is zero without usage data", () => {
    expect(monthlyCost(makeContainer({ usage: null }))).toBe(0);
    expect(
      monthlyCost(makeContainer({ usage: { memoryGb: null, cpuVcpu: null, ephemeralDiskGb: null, volume: null } })),
    ).toBe(0);
  });
});
