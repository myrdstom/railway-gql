import { describe, expect, it } from "vitest";
import { HttpError } from "../../lib/errors/errors.js";
import { parseImage, parseName, parsePort, parseServiceId } from "./validation.js";

const expect400 = (fn: () => unknown) => {
  try {
    fn();
  } catch (err) {
    expect(err).toBeInstanceOf(HttpError);
    expect((err as HttpError).status).toBe(400);
    return;
  }
  throw new Error("expected a 400");
};

describe("parseImage", () => {
  it.each(["nginx:alpine", "ghcr.io/owner/app:1.2", "quay.io/a/b@sha256:abc"])("accepts %s", (img) => {
    expect(parseImage(img)).toBe(img);
  });

  it("trims and falls back to the default", () => {
    expect(parseImage("  nginx  ")).toBe("nginx");
    expect(parseImage(undefined, "nginx:alpine")).toBe("nginx:alpine");
  });

  it.each(["", "bad image!", "UPPER", "nginx;rm -rf /", "a".repeat(201)])("rejects %j", (img) => {
    expect400(() => parseImage(img));
  });
});

describe("parseName", () => {
  it("returns undefined when empty", () => {
    expect(parseName("")).toBeUndefined();
    expect(parseName(undefined)).toBeUndefined();
  });

  it("lowercases valid names", () => {
    expect(parseName("My-App")).toBe("my-app");
  });

  it.each(["-lead", "trail-", "under_score", "a".repeat(31)])("rejects %j", (name) => {
    expect400(() => parseName(name));
  });
});

describe("parsePort", () => {
  it("is optional by default", () => {
    expect(parsePort(undefined)).toBeUndefined();
    expect(parsePort("")).toBeUndefined();
    expect(parsePort(null)).toBeUndefined();
  });

  it("can be required", () => {
    expect400(() => parsePort(undefined, { required: true }));
  });

  it("parses numbers and numeric strings", () => {
    expect(parsePort(80)).toBe(80);
    expect(parsePort("8080")).toBe(8080);
  });

  it.each([0, 65536, 1.5, "abc", -1])("rejects %j", (port) => {
    expect400(() => parsePort(port));
  });
});

describe("parseServiceId", () => {
  it("accepts a UUID", () => {
    expect(parseServiceId("11111111-1111-1111-1111-111111111111")).toBe("11111111-1111-1111-1111-111111111111");
  });

  it.each(["", "abc", "../../etc"])("rejects %j", (id) => {
    expect400(() => parseServiceId(id));
  });
});
