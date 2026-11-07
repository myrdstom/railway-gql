import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { REAPER_RESCAN_MS } from "../../config.js";
import type { Container } from "../../types.js";
import { deleteContainer, listContainers } from "../containers/containers.js";
import { isCheckDue, nextCheck, noteExpiry, resetExpirySchedule } from "../expirySchedule/expirySchedule.js";
import { reapExpired, startReaper } from "./reaper.js";

vi.mock("../containers/containers.js", () => ({ listContainers: vi.fn(), deleteContainer: vi.fn() }));

const NOW = Date.parse("2026-11-06T12:00:00Z");
const c = (id: string, expiresAt: string | null) => ({ id, name: `spin-${id}`, expiresAt }) as Container;

describe("reapExpired", () => {
  beforeEach(() => {
    resetExpirySchedule();
    vi.mocked(listContainers).mockReset().mockResolvedValue([]);
    vi.mocked(deleteContainer).mockReset().mockResolvedValue();
    vi.stubEnv("CONTAINER_TTL_MINUTES", "60");
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("deletes only containers past their expiry", async () => {
    vi.mocked(listContainers).mockResolvedValue([
      c("old", "2026-11-06T11:59:00Z"),
      c("exact", "2026-11-06T12:00:00Z"),
      c("fresh", "2026-11-06T12:30:00Z"),
      c("forever", null),
    ]);

    await expect(reapExpired(NOW)).resolves.toEqual(["old", "exact"]);
    expect(vi.mocked(deleteContainer).mock.calls).toEqual([["old"], ["exact"]]);
  });

  it("then sleeps until the next expiry, without calling Railway", async () => {
    vi.mocked(listContainers).mockResolvedValue([c("fresh", "2026-11-06T12:30:00Z")]);
    await reapExpired(NOW);
    expect(nextCheck()).toBe(Date.parse("2026-11-06T12:30:00Z"));

    await reapExpired(NOW + 10 * 60_000);
    expect(listContainers).toHaveBeenCalledTimes(1);

    await reapExpired(Date.parse("2026-11-06T12:30:00Z"));
    expect(listContainers).toHaveBeenCalledTimes(2);
  });

  it("re-scans after REAPER_RESCAN_MS when nothing is due", async () => {
    await reapExpired(NOW);
    expect(nextCheck()).toBe(NOW + REAPER_RESCAN_MS);
    expect(isCheckDue(NOW + REAPER_RESCAN_MS - 1)).toBe(false);
  });

  it("wakes early for a newly noted expiry", async () => {
    await reapExpired(NOW);
    noteExpiry("2026-11-06T12:05:00Z");
    expect(nextCheck()).toBe(Date.parse("2026-11-06T12:05:00Z"));
    noteExpiry(null);
    expect(nextCheck()).toBe(Date.parse("2026-11-06T12:05:00Z"));
  });

  it("keeps going when one delete fails, and retries it on the next tick", async () => {
    vi.mocked(listContainers).mockResolvedValue([c("a", "2026-11-06T11:00:00Z"), c("b", "2026-11-06T11:00:00Z")]);
    vi.mocked(deleteContainer).mockRejectedValueOnce(new Error("429"));

    await expect(reapExpired(NOW)).resolves.toEqual(["b"]);
    expect(isCheckDue(NOW + 1)).toBe(true);
  });

  it("does nothing when auto-delete is off", async () => {
    vi.stubEnv("CONTAINER_TTL_MINUTES", "0");
    await expect(reapExpired(NOW)).resolves.toEqual([]);
    expect(listContainers).not.toHaveBeenCalled();
  });
});

describe("startReaper", () => {
  beforeEach(() => {
    resetExpirySchedule();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("runs on an interval until stopped, surviving failures", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("CONTAINER_TTL_MINUTES", "60");
    vi.mocked(listContainers).mockReset().mockRejectedValue(new Error("down"));

    const stop = startReaper(1000);
    await vi.advanceTimersByTimeAsync(2500);
    expect(listContainers).toHaveBeenCalledTimes(2);

    stop();
    await vi.advanceTimersByTimeAsync(5000);
    expect(listContainers).toHaveBeenCalledTimes(2);
  });
});
