import { describe, expect, it } from "vitest";
import { SESSION_TTL_MS, readCookie, safeEqual, signSession, verifySession } from "./session.js";

const NOW = Date.parse("2026-11-06T12:00:00Z");

describe("signSession / verifySession", () => {
  it("round-trips the username, including dots and unicode", () => {
    for (const name of ["paul", "a.b.c", "ünïcode"]) {
      expect(verifySession("k", signSession("k", name, NOW), NOW)).toBe(name);
    }
  });

  it("rejects tampered, wrongly signed, malformed and expired tokens", () => {
    const token = signSession("k", "paul", NOW);
    const [user, exp, sig] = token.split(".");
    expect(verifySession("other", token, NOW)).toBeNull();
    expect(verifySession("k", `${user}.${Number(exp) + 1}.${sig}`, NOW)).toBeNull();
    expect(verifySession("k", `${Buffer.from("admin").toString("base64url")}.${exp}.${sig}`, NOW)).toBeNull();
    expect(verifySession("k", "a.b", NOW)).toBeNull();
    expect(verifySession("k", undefined, NOW)).toBeNull();
    expect(verifySession("k", token, NOW + SESSION_TTL_MS)).toBeNull();
    expect(verifySession("k", token, NOW + SESSION_TTL_MS - 1)).toBe("paul");
  });
});

describe("readCookie", () => {
  it("finds a cookie among others and decodes it", () => {
    expect(readCookie("a=1; spinner_session=x%3Dy; b=2", "spinner_session")).toBe("x=y");
    expect(readCookie("a=1", "spinner_session")).toBeUndefined();
    expect(readCookie("broken; spinner_session=v", "spinner_session")).toBe("v");
    expect(readCookie(undefined, "spinner_session")).toBeUndefined();
  });
});

describe("safeEqual", () => {
  it("compares strings of any length", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("short", "much longer")).toBe(false);
  });
});
