import { describe, expect, it, vi } from "vitest";
import { authSettings, guardrails, onRailway, railwayConfig } from "./config.js";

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

  it("railwayConfig requires a token and target project", () => {
    vi.stubEnv("RAILWAY_TOKEN", "t");
    vi.stubEnv("SPINNER_PROJECT_ID", "p");
    vi.stubEnv("SPINNER_ENVIRONMENT_ID", "");
    expect(railwayConfig()).toEqual({ token: "t", projectId: "p", environmentId: undefined });

    vi.stubEnv("SPINNER_PROJECT_ID", "");
    expect(() => railwayConfig()).toThrow(/must be set/);
  });

  it("ignores the RAILWAY_PROJECT_ID that Railway injects into the hosting service", () => {
    vi.stubEnv("RAILWAY_TOKEN", "t");
    vi.stubEnv("SPINNER_PROJECT_ID", "target");
    vi.stubEnv("RAILWAY_PROJECT_ID", "hosting");
    expect(railwayConfig().projectId).toBe("target");
  });

  it("onRailway detects Railway's injected variables", () => {
    vi.stubEnv("RAILWAY_ENVIRONMENT_NAME", "");
    vi.stubEnv("RAILWAY_SERVICE_ID", "");
    expect(onRailway()).toBe(false);
    vi.stubEnv("RAILWAY_SERVICE_ID", "svc");
    expect(onRailway()).toBe(true);
  });

  describe("authSettings", () => {
    it("is off locally without a password, locked on Railway", () => {
      vi.stubEnv("APP_PASSWORD", "");
      vi.stubEnv("RAILWAY_ENVIRONMENT_NAME", "");
      vi.stubEnv("RAILWAY_SERVICE_ID", "");
      expect(authSettings()).toEqual({ mode: "off" });

      vi.stubEnv("RAILWAY_ENVIRONMENT_NAME", "production");
      expect(authSettings()).toEqual({ mode: "locked" });
    });

    it("uses APP_USERNAME (default admin) and derives the signing key from the credentials", () => {
      vi.stubEnv("APP_PASSWORD", "pw");
      vi.stubEnv("APP_USERNAME", "");
      expect(authSettings()).toEqual({ mode: "on", username: "admin", password: "pw", secret: "spinner:admin:pw" });

      vi.stubEnv("APP_USERNAME", "paul");
      expect(authSettings()).toMatchObject({ username: "paul", secret: "spinner:paul:pw" });
    });
  });
});
