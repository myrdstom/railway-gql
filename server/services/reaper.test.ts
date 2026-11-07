import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Container } from "../types.js";
import { deleteContainer, listContainers } from "./containers.js";
import { reapExpired, startReaper } from "./reaper.js";

vi.mock("./containers.js", () => ({ listContainers: vi.fn(), deleteContainer: vi.fn() }));

const NOW = Date.parse("2026-11-06T12:00:00Z");
const c = (id: string, expiresAt: string | null) => ({ id, name: `spin-${id}`, expiresAt }) as Container;

describe("reapExpired", () => {
  beforeEach(() => {
    vi.mocked(listContainers).mockReset();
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

  it("keeps going when one delete fails", async () => {
    vi.mocked(listContainers).mockResolvedValue([c("a", "2026-11-06T11:00:00Z"), c("b", "2026-11-06T11:00:00Z")]);
    vi.mocked(deleteContainer).mockRejectedValueOnce(new Error("429"));

    await expect(reapExpired(NOW)).resolves.toEqual(["b"]);
  });

  it("does nothing when auto-delete is off", async () => {
    vi.stubEnv("CONTAINER_TTL_MINUTES", "0");
    await expect(reapExpired(NOW)).resolves.toEqual([]);
    expect(listContainers).not.toHaveBeenCalled();
  });
});

describe("startReaper", () => {
  beforeEach(() => {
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
