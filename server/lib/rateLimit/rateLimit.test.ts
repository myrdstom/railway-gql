import { beforeEach, describe, expect, it } from "vitest";
import {
  blockedForSeconds,
  parseResetTime,
  rateLimitState,
  recordResponse,
  resetRateLimitState,
} from "./rateLimit.js";

const NOW = Date.parse("2026-11-06T12:00:00.000Z");
const res = (status: number, headers: Record<string, string> = {}) => new Response(null, { status, headers });

describe("parseResetTime", () => {
  it("handles epoch seconds, epoch ms, deltas and dates", () => {
    expect(parseResetTime(String(NOW / 1000), NOW)?.getTime()).toBe(NOW);
    expect(parseResetTime(String(NOW), NOW)?.getTime()).toBe(NOW);
    expect(parseResetTime("30", NOW)?.getTime()).toBe(NOW + 30_000);
    expect(parseResetTime("2026-11-06T13:00:00Z", NOW)?.toISOString()).toBe("2026-11-06T13:00:00.000Z");
  });

  it("returns null for missing or garbage values", () => {
    expect(parseResetTime(null)).toBeNull();
    expect(parseResetTime("")).toBeNull();
    expect(parseResetTime("not a date")).toBeNull();
  });
});

describe("recordResponse", () => {
  beforeEach(() => {
    resetRateLimitState();
  });

  it("records quota headers on success", () => {
    const retry = recordResponse(
      res(200, { "x-ratelimit-limit": "1000", "x-ratelimit-remaining": "998", "x-ratelimit-reset": "600" }),
      NOW,
    );
    expect(retry).toBeNull();
    expect(rateLimitState()).toEqual({
      limit: 1000,
      remaining: 998,
      resetAt: new Date(NOW + 600_000).toISOString(),
      blockedUntil: null,
    });
  });

  it("ignores missing headers", () => {
    recordResponse(res(200), NOW);
    expect(rateLimitState().limit).toBeNull();
  });

  it("blocks until Retry-After on a 429", () => {
    expect(recordResponse(res(429, { "retry-after": "120" }), NOW)).toBe(120);
    expect(rateLimitState().remaining).toBe(0);
    expect(blockedForSeconds(NOW)).toBe(120);
    expect(blockedForSeconds(NOW + 60_000)).toBe(60);
    expect(blockedForSeconds(NOW + 121_000)).toBe(0);
  });

  it("falls back to the reset header, then to 60s", () => {
    expect(recordResponse(res(429, { "x-ratelimit-reset": "45" }), NOW)).toBe(45);
    resetRateLimitState();
    expect(recordResponse(res(429), NOW)).toBe(60);
  });

  it("is not blocked initially", () => {
    expect(blockedForSeconds(NOW)).toBe(0);
  });
});
