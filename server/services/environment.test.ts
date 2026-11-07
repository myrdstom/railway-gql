import { beforeEach, describe, expect, it, vi } from "vitest";
import { gql } from "../lib/graphql.js";
import { environmentId, resetEnvironmentCache } from "./environment.js";

vi.mock("../lib/graphql.js", () => ({ gql: vi.fn() }));
const gqlMock = vi.mocked(gql);

describe("environmentId", () => {
  beforeEach(() => {
    resetEnvironmentCache();
    gqlMock.mockReset();
    vi.stubEnv("RAILWAY_TOKEN", "tok");
    vi.stubEnv("RAILWAY_PROJECT_ID", "proj");
    vi.stubEnv("RAILWAY_ENVIRONMENT_ID", "");
  });

  it("uses RAILWAY_ENVIRONMENT_ID when set", async () => {
    vi.stubEnv("RAILWAY_ENVIRONMENT_ID", "env-explicit");
    await expect(environmentId()).resolves.toBe("env-explicit");
    expect(gqlMock).not.toHaveBeenCalled();
  });

  it("falls back to the project's primary environment, once", async () => {
    gqlMock.mockResolvedValue({ project: { primaryEnvironmentId: "env-primary" } });
    await expect(environmentId()).resolves.toBe("env-primary");
    await expect(environmentId()).resolves.toBe("env-primary");
    expect(gqlMock).toHaveBeenCalledTimes(1);
    expect(gqlMock.mock.calls[0][1]).toEqual({ id: "proj" });
  });

  it("errors when the project has no primary environment", async () => {
    gqlMock.mockResolvedValue({ project: { primaryEnvironmentId: null } });
    await expect(environmentId()).rejects.toMatchObject({ status: 500 });
  });
});
