import { beforeEach, describe, expect, it, vi } from "vitest";
import { gql } from "../lib/graphql.js";
import { fetchUsage } from "./usage.js";

vi.mock("../lib/graphql.js", () => ({ gql: vi.fn() }));
const gqlMock = vi.mocked(gql);

describe("fetchUsage", () => {
  beforeEach(() => {
    gqlMock.mockReset();
    vi.stubEnv("RAILWAY_TOKEN", "tok");
    vi.stubEnv("RAILWAY_PROJECT_ID", "proj");
  });

  it("takes the latest sample per service and measurement, plus volumes", async () => {
    gqlMock.mockResolvedValue({
      metrics: [
        { measurement: "MEMORY_USAGE_GB", tags: { serviceId: "s1" }, values: [{ ts: 1, value: 0.1 }, { ts: 2, value: 0.2 }] },
        { measurement: "CPU_USAGE", tags: { serviceId: "s1" }, values: [{ ts: 2, value: 0.05 }] },
        { measurement: "EPHEMERAL_DISK_USAGE_GB", tags: { serviceId: "s2" }, values: [{ ts: 2, value: 0.3 }] },
        { measurement: "CPU_USAGE", tags: { serviceId: "s3" }, values: [] },
        { measurement: "CPU_USAGE", tags: { serviceId: null }, values: [{ ts: 2, value: 9 }] },
      ],
      environment: {
        volumeInstances: {
          edges: [
            { node: { serviceId: "s2", currentSizeMB: 100, sizeMB: 500, mountPath: "/data" } },
            { node: { serviceId: null, currentSizeMB: 1, sizeMB: 1, mountPath: "/x" } },
          ],
        },
      },
    });

    const usage = await fetchUsage("env-1", "s1");

    expect(usage.get("s1")).toEqual({ memoryGb: 0.2, cpuVcpu: 0.05, ephemeralDiskGb: null, volume: null });
    expect(usage.get("s2")).toEqual({
      memoryGb: null,
      cpuVcpu: null,
      ephemeralDiskGb: 0.3,
      volume: { usedGb: 0.1, sizeGb: 0.5, mountPath: "/data" },
    });
    expect(usage.has("s3")).toBe(false);
    expect(gqlMock.mock.calls[0][1]).toMatchObject({ projectId: "proj", environmentId: "env-1", serviceId: "s1" });
  });

  it("returns an empty map when metrics fail", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    gqlMock.mockRejectedValue(new Error("Not Authorized"));
    await expect(fetchUsage("env-1")).resolves.toEqual(new Map());
  });
});
