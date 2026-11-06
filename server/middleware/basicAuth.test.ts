import { describe, expect, it } from "vitest";
import { basicPassword, safeEqual } from "./basicAuth.js";

const header = (s: string) => `Basic ${Buffer.from(s).toString("base64")}`;

describe("basicPassword", () => {
  it("extracts the password, allowing colons in it", () => {
    expect(basicPassword(header("user:pass"))).toBe("pass");
    expect(basicPassword(header(":pa:ss"))).toBe("pa:ss");
  });

  it("returns null for missing or malformed headers", () => {
    expect(basicPassword(undefined)).toBeNull();
    expect(basicPassword("Bearer x")).toBeNull();
    expect(basicPassword(header("no-colon"))).toBeNull();
  });
});

describe("safeEqual", () => {
  it("compares strings of any length", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("short", "much longer")).toBe(false);
  });
});
