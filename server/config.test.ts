import { describe, expect, it, vi } from "vitest";
import { appPassword, guardrails, railwayConfig } from "./config.js";

describe("config", () => {
  it("guardrails default to 3 containers / 60 min", () => {
    vi.stubEnv("MAX_CONTAINERS", "");
    vi.stubEnv("CONTAINER_TTL_MINUTES", "");
    expect(guardrails()).toEqual({ maxContainers: 3, ttlMinutes: 60 });
  });

  it("guardrails read env, ignoring invalid values and keeping at least one container", () => {
    vi.stubEnv("MAX_CONTAINERS", "0");
    vi.stubEnv("CONTAINER_TTL_MINUTES", "0");
    expect(guardrails()).toEqual({ maxContainers: 1, ttlMinutes: 0 });

    vi.stubEnv("MAX_CONTAINERS", "-4");
    vi.stubEnv("CONTAINER_TTL_MINUTES", "abc");
    expect(guardrails()).toEqual({ maxContainers: 3, ttlMinutes: 60 });
  });

  it("railwayConfig requires a token and project", () => {
    vi.stubEnv("RAILWAY_TOKEN", "t");
    vi.stubEnv("RAILWAY_PROJECT_ID", "p");
    vi.stubEnv("RAILWAY_ENVIRONMENT_ID", "");
    expect(railwayConfig()).toEqual({ token: "t", projectId: "p", environmentId: undefined });

    vi.stubEnv("RAILWAY_PROJECT_ID", "");
    expect(() => railwayConfig()).toThrow(/must be set/);
  });

  it("appPassword is undefined when empty", () => {
    vi.stubEnv("APP_PASSWORD", "");
    expect(appPassword()).toBeUndefined();
    vi.stubEnv("APP_PASSWORD", "x");
    expect(appPassword()).toBe("x");
  });
});
