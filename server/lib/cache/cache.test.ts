import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cached } from "./cache.js";

describe("cached", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns the cached value within the TTL", async () => {
    const fn = vi.fn(async (k: string) => `${k}-value`);
    const get = cached(1000, fn);

    await expect(get("a")).resolves.toBe("a-value");
    await expect(get("a")).resolves.toBe("a-value");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("caches per key", async () => {
    const fn = vi.fn(async (k: string) => k);
    const get = cached(1000, fn);
    await get("a");
    await get("b");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("refetches after the TTL", async () => {
    const fn = vi.fn(async () => "v");
    const get = cached(1000, fn);
    await get("a");
    vi.advanceTimersByTime(1001);
    await get("a");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("shares one in-flight promise between concurrent callers", async () => {
    let resolve!: (v: string) => void;
    const fn = vi.fn(() => new Promise<string>((r) => (resolve = r)));
    const get = cached(1000, fn);

    const a = get("k");
    const b = get("k");
    resolve("done");
    await expect(Promise.all([a, b])).resolves.toEqual(["done", "done"]);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("does not cache failures", async () => {
    const fn = vi.fn().mockRejectedValueOnce(new Error("boom")).mockResolvedValueOnce("ok");
    const get = cached(1000, fn);

    await expect(get("k")).rejects.toThrow("boom");
    await expect(get("k")).resolves.toBe("ok");
  });

  it("caches failures for errorTtlMs when set", async () => {
    const fn = vi.fn().mockRejectedValueOnce(new Error("boom")).mockResolvedValueOnce("ok");
    const get = cached(1000, fn, { errorTtlMs: 500 });

    await expect(get("k")).rejects.toThrow("boom");
    await expect(get("k")).rejects.toThrow("boom");
    expect(fn).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(501);
    await expect(get("k")).resolves.toBe("ok");
  });

  it("ignores a late failure of an entry that was already replaced", async () => {
    let reject!: (e: Error) => void;
    const fn = vi
      .fn()
      .mockReturnValueOnce(new Promise((_, r) => (reject = r)))
      .mockResolvedValue("fresh");
    const get = cached(1000, fn, { errorTtlMs: 500 });

    const first = get("k");
    get.clear();
    await expect(get("k")).resolves.toBe("fresh");
    reject(new Error("late"));
    await expect(first).rejects.toThrow("late");
    await expect(get("k")).resolves.toBe("fresh");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("clear() drops every entry", async () => {
    const fn = vi.fn(async () => "v");
    const get = cached(1000, fn);
    await get("k");
    get.clear();
    await get("k");
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
