import { beforeEach, describe, expect, it } from "vitest";
import {
  MAX_FAILURES,
  WINDOW_MS,
  clearLoginFailures,
  loginBlockedFor,
  recordLoginFailure,
  resetLoginThrottle,
} from "./loginThrottle.js";

const NOW = 1_000_000;

describe("login throttle", () => {
  beforeEach(() => {
    resetLoginThrottle();
  });

  it("blocks an IP after MAX_FAILURES failures until the window ends", () => {
    for (let i = 0; i < MAX_FAILURES - 1; i++) recordLoginFailure("ip", NOW);
    expect(loginBlockedFor("ip", NOW)).toBe(0);

    recordLoginFailure("ip", NOW);
    expect(loginBlockedFor("ip", NOW)).toBe(WINDOW_MS / 1000);
    expect(loginBlockedFor("other", NOW)).toBe(0);
    expect(loginBlockedFor("ip", NOW + WINDOW_MS)).toBe(0);
  });

  it("starts a fresh window after the old one expires", () => {
    for (let i = 0; i < MAX_FAILURES; i++) recordLoginFailure("ip", NOW);
    recordLoginFailure("ip", NOW + WINDOW_MS);
    expect(loginBlockedFor("ip", NOW + WINDOW_MS)).toBe(0);
  });

  it("clears an IP's failures after a successful sign-in", () => {
    for (let i = 0; i < MAX_FAILURES; i++) recordLoginFailure("ip", NOW);
    clearLoginFailures("ip");
    expect(loginBlockedFor("ip", NOW)).toBe(0);
  });

  it("keeps memory bounded under a flood of IPs", () => {
    for (let i = 0; i < 10_001; i++) recordLoginFailure(`ip${i}`, NOW);
    for (let i = 0; i < MAX_FAILURES; i++) recordLoginFailure("ip0", NOW);
    expect(loginBlockedFor("ip0", NOW)).toBeGreaterThan(0);
  });
});
