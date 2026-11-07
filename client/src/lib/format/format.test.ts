import { describe, expect, it } from "vitest";
import { formatBytes, formatDuration, formatGb, formatMb, formatTime, formatUsd, formatVcpu } from "./format";

describe("format", () => {
  it("formatGb switches between GB and MB", () => {
    expect(formatGb(4)).toBe("4.00 GB");
    expect(formatGb(0.5)).toBe("500 MB");
    expect(formatGb(0.0052)).toBe("5.2 MB");
  });

  it("formatBytes / formatMb", () => {
    expect(formatBytes(26.3e6)).toBe("26 MB");
    expect(formatMb(1500)).toBe("1.50 GB");
  });

  it("formatUsd shows tiny amounts as <$0.01", () => {
    expect(formatUsd(0)).toBe("$0.00");
    expect(formatUsd(0.004)).toBe("<$0.01");
    expect(formatUsd(27.912)).toBe("$27.91");
  });

  it("formatVcpu adds precision for tiny values", () => {
    expect(formatVcpu(0.001)).toBe("0.001 vCPU");
    expect(formatVcpu(0.25)).toBe("0.25 vCPU");
  });

  it("formatDuration", () => {
    expect(formatDuration(-5)).toBe("0s");
    expect(formatDuration(45_000)).toBe("45s");
    expect(formatDuration(12 * 60_000)).toBe("12 min");
    expect(formatDuration(60 * 60_000)).toBe("1 h");
    expect(formatDuration(65 * 60_000)).toBe("1 h 5 min");
  });

  it("formatTime falls back to the raw string", () => {
    expect(formatTime("garbage")).toBe("garbage");
    expect(formatTime("2026-11-06T10:00:00Z")).toMatch(/\d{2}:\d{2}:\d{2}/);
  });
});
