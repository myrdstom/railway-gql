import { describe, expect, it, vi } from "vitest";
import { metricsField, parseUsage, usageVariables } from "./usage.js";

describe("parseUsage", () => {
  it("takes the latest sample per service and measurement, plus volumes", () => {
    const usage = parseUsage(
      [
        { measurement: "MEMORY_USAGE_GB", tags: { serviceId: "s1" }, values: [{ ts: 1, value: 0.1 }, { ts: 2, value: 0.2 }] },
        { measurement: "CPU_USAGE", tags: { serviceId: "s1" }, values: [{ ts: 2, value: 0.05 }] },
        { measurement: "EPHEMERAL_DISK_USAGE_GB", tags: { serviceId: "s2" }, values: [{ ts: 2, value: 0.3 }] },
        { measurement: "CPU_USAGE", tags: { serviceId: "s3" }, values: [] },
        { measurement: "CPU_USAGE", tags: { serviceId: null }, values: [{ ts: 2, value: 9 }] },
      ],
      {
        edges: [
          { node: { serviceId: "s2", currentSizeMB: 100, sizeMB: 500, mountPath: "/data" } },
          { node: { serviceId: null, currentSizeMB: 1, sizeMB: 1, mountPath: "/x" } },
        ],
      },
    );

    expect(usage.get("s1")).toEqual({ memoryGb: 0.2, cpuVcpu: 0.05, ephemeralDiskGb: null, volume: null });
    expect(usage.get("s2")).toEqual({
      memoryGb: null,
      cpuVcpu: null,
      ephemeralDiskGb: 0.3,
      volume: { usedGb: 0.1, sizeGb: 0.5, mountPath: "/data" },
    });
    expect(usage.has("s3")).toBe(false);
  });
});

describe("metricsField", () => {
  it("filters by service only when asked", () => {
    expect(metricsField()).not.toContain("$serviceId");
    expect(metricsField(true)).toContain("serviceId: $serviceId");
  });
});

describe("usageVariables", () => {
  it("covers the last 15 minutes of the target project", () => {
    vi.stubEnv("RAILWAY_TOKEN", "tok");
    vi.stubEnv("SPINNER_PROJECT_ID", "proj");
    expect(usageVariables(Date.parse("2026-11-06T12:00:00Z"))).toEqual({
      projectId: "proj",
      startDate: "2026-11-06T11:45:00.000Z",
    });
  });
});
